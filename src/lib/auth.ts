import { createHash, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { rateLimit } from "@/lib/rate-limit";
import { embeddedCookies } from "@/lib/request-context";
export { rateLimit };
import { and, eq, gt, isNull, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, sessions, users } from "@/db/schema";

export const SESSION_COOKIE = "fresco_session";
const SESSION_DAYS = 30;

export type AccountUser = {
  id: number;
  publicId: string;
  email: string;
  name: string;
  role: string;
  phone: string;
  marketingOptIn: boolean;
  orderUpdatesEmail: boolean;
  orderUpdatesSms: boolean;
  notifyEmail: boolean;
  notifyWhatsapp: boolean;
  whatsappNumber: string;
  createdAt: string;
};

export function hashPassword(password: string) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string) {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const candidate = scryptSync(password, salt, 64);
  const expected = Buffer.from(hash, "hex");
  if (candidate.length !== expected.length) return false;
  return timingSafeEqual(candidate, expected);
}

/**
 * Session tokens are stored as SHA-256 digests. A stolen database dump therefore
 * cannot be replayed as a live session — the raw token only ever exists in the
 * shopper's httpOnly cookie.
 */
export function hashSessionToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

export function normaliseEmail(email: string) {
  return email.trim().toLowerCase();
}

export function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

async function readTokenFrom(request?: Request) {
  if (request) {
    const headerToken = request.headers.get("x-session-token");
    if (headerToken) return headerToken;
  }
  try {
    const cookieStore = await cookies();
    const cookieToken = cookieStore.get(SESSION_COOKIE)?.value;
    if (cookieToken) return cookieToken;
  } catch {
    // cookies unavailable (e.g. static rendering) — fall through to headers
  }
  try {
    const headerStore = await headers();
    return headerStore.get("x-session-token");
  } catch {
    return null;
  }
}

export async function createSession(userId: number, userAgent = "", request?: Request) {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000);
  await db.insert(sessions).values({
    token: hashSessionToken(token),
    userId,
    userAgent: userAgent.slice(0, 200),
    expiresAt,
  });
  try {
    const store = await cookies();
    // Embedded previews (arena's iframe) are a third-party context: browsers drop
    // lax cookies and localStorage there. CHIPS partitioned cookies are the
    // standard way to keep a session inside an iframe, with lax as the fallback
    // for normal top-level browsing.
    const embedded = process.env.NODE_ENV === "production";
    store.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: embedded ? "none" : "lax",
      partitioned: embedded && process.env.NODE_ENV === "production",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_DAYS * 24 * 60 * 60,
    });
  } catch {
    // header token still works if cookie writing is unavailable
  }
  return token;
}

export async function destroySession(token: string | null) {
  if (token) await db.delete(sessions).where(eq(sessions.token, hashSessionToken(token)));
  try {
    const store = await cookies();
    store.delete(SESSION_COOKIE);
  } catch {
    // ignore
  }
}

export async function getCurrentUser(request?: Request): Promise<AccountUser | null> {
  const token = await readTokenFrom(request);
  if (!token) return null;
  try {
    const rows = await db
      .select({
        id: users.id,
        publicId: users.publicId,
        email: users.email,
        name: users.name,
        role: users.role,
        phone: users.phone,
        marketingOptIn: users.marketingOptIn,
        orderUpdatesEmail: users.orderUpdatesEmail,
        orderUpdatesSms: users.orderUpdatesSms,
        notifyEmail: users.notifyEmail,
        notifyWhatsapp: users.notifyWhatsapp,
        whatsappNumber: users.whatsappNumber,
        createdAt: users.createdAt,
      })
      .from(sessions)
      .innerJoin(users, eq(users.id, sessions.userId))
      .where(and(eq(sessions.token, hashSessionToken(token)), gt(sessions.expiresAt, new Date())))
      .limit(1);
    const row = rows[0];
    if (!row) return null;
    return {
      id: row.id,
      publicId: row.publicId,
      email: row.email,
      name: row.name,
      role: row.role,
      phone: row.phone,
      marketingOptIn: row.marketingOptIn,
      orderUpdatesEmail: row.orderUpdatesEmail,
      orderUpdatesSms: row.orderUpdatesSms,
      notifyEmail: row.notifyEmail,
      notifyWhatsapp: row.notifyWhatsapp,
      whatsappNumber: row.whatsappNumber,
      createdAt: row.createdAt.toISOString(),
    };
  } catch (error) {
    console.error("getCurrentUser failed", error);
    return null;
  }
}

/**
 * When someone signs in we attach any guest orders placed with the same email
 * address, so order history is never lost by shopping before registering.
 */
export async function claimGuestOrders(userId: number, email: string) {
  try {
    await db
      .update(orders)
      .set({ userId })
      .where(and(isNull(orders.userId), sql`lower(${orders.email}) = ${normaliseEmail(email)}`));
  } catch (error) {
    console.error("claimGuestOrders failed", error);
  }
}

/**
 * The client IP to rate-limit on.
 *
 * Only a configured trusted reverse proxy may supply it. The FIRST
 * X-Forwarded-For value is attacker-controlled and is never used; we walk
 * leftwards from the trusted hop. When no trusted proxy is configured every
 * caller collapses into one "shared" bucket, which fails safe (too strict)
 * rather than letting a spoofed header buy unlimited attempts.
 */
export function clientIp(request: Request): string {
  const trusted = new Set(
    ["127.0.0.1", "::1", ...(process.env.TRUSTED_PROXY_IPS ?? "").split(",").map((v) => v.trim())].filter(Boolean),
  );
  const hops = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((v) => v.trim())
    .filter(Boolean);
  if (hops.length && trusted.has(hops[hops.length - 1])) {
    for (let i = hops.length - 1; i >= 0; i -= 1) {
      if (!trusted.has(hops[i])) return hops[i];
    }
  }
  return "shared";
}

/** Back-compatible scoped key. */
export function clientKey(request: Request, scope: string) {
  return `${scope}:ip:${clientIp(request)}`;
}
export async function getSessionToken(request?: Request) { return readTokenFrom(request); }
export async function revokeUserSessions(userId: number, exceptToken?: string | null) {
  if (exceptToken) await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.token, hashSessionToken(exceptToken))));
  else await db.delete(sessions).where(eq(sessions.userId, userId));
}
