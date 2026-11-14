import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { carts } from "@/db/schema";

export const CART_COOKIE = "fresco_cart";
export const CLIENT_CART_COOKIE = "fresco_cart_js";
export const CART_HEADER = "x-cart-token";
export const MAX_QTY = 20;

export function sanitiseCartToken(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed.length < 6 || trimmed.length > 128) return null;
  if (!/^[A-Za-z0-9._:-]+$/.test(trimmed)) return null;
  return trimmed;
}

export async function cookieToken() {
  try {
    const store = await cookies();
    return (
      sanitiseCartToken(store.get(CART_COOKIE)?.value) ??
      sanitiseCartToken(store.get(CLIENT_CART_COOKIE)?.value) ??
      null
    );
  } catch {
    return null;
  }
}

export async function cookieTokens(): Promise<string[]> {
  try {
    const store = await cookies();
    const out: string[] = [];
    const primary = sanitiseCartToken(store.get(CART_COOKIE)?.value);
    if (primary) out.push(primary);
    const secondary = sanitiseCartToken(store.get(CLIENT_CART_COOKIE)?.value);
    if (secondary) out.push(secondary);
    return out;
  } catch {
    return [];
  }
}

export async function writeCartCookie(token: string) {
  try {
    const store = await cookies();
    if (store.get(CART_COOKIE)?.value !== token) {
      const embedded = process.env.NODE_ENV === "production";
      store.set(CART_COOKIE, token, {
        httpOnly: true,
        sameSite: embedded ? "none" : "lax",
        partitioned: embedded,
        secure: embedded,
        path: "/",
        maxAge: 60 * 60 * 24 * 60,
      });
    }
  } catch {
    // cookie writing is best-effort; query/body/header paths still work
  }
}

/**
 * Every token that could identify this shopper's cart.
 *
 * Preview proxies (arena.ai / e2b edge) can strip custom `x-*` headers and
 * cross-origin iframes can block third-party cookies. Reading from URL query
 * params (`?cartToken=...`) and JSON bodies (`{ cartToken }`) in addition to
 * headers and cookies guarantees the cart token always reaches the server.
 */
export async function getCartCandidates(
  request?: Request,
  extraTokens: Array<unknown> = [],
): Promise<string[]> {
  const candidates: string[] = [];
  const push = (raw: unknown) => {
    const clean = sanitiseCartToken(raw);
    if (clean && !candidates.includes(clean)) candidates.push(clean);
  };

  for (const extra of extraTokens) push(extra);

  if (request) {
    try {
      const url = new URL(request.url, "http://localhost");
      push(url.searchParams.get("cartToken"));
    } catch {
      // ignore malformed URL
    }

    push(request.headers.get(CART_HEADER));

    // Non-destructively inspect unread JSON bodies so callers that resolve the
    // token before reading `request.json()` still see `body.cartToken`.
    const method = request.method?.toUpperCase();
    const contentType = request.headers.get("content-type") ?? "";
    if (
      !request.bodyUsed &&
      (method === "POST" || method === "PATCH" || method === "DELETE") &&
      contentType.includes("application/json")
    ) {
      const parsed = (await request
        .clone()
        .json()
        .catch(() => null)) as { cartToken?: unknown } | null;
      push(parsed?.cartToken);
    }
  }

  for (const fromCookie of await cookieTokens()) push(fromCookie);

  return candidates;
}

/** Backwards-compatible single-token read. */
export async function readCartToken(request?: Request) {
  const candidates = await getCartCandidates(request);
  return candidates[0] ?? null;
}

export async function getOrCreateCartToken(request?: Request, extraTokens: Array<unknown> = []) {
  const candidates = await getCartCandidates(request, extraTokens);
  const token = candidates[0] ?? crypto.randomUUID();
  await writeCartCookie(token);
  return token;
}

export async function findCart(token: string) {
  const rows = await db.select().from(carts).where(eq(carts.token, token)).limit(1);
  return rows[0] ?? null;
}

export async function ensureCart(token: string) {
  const existing = await findCart(token);
  if (existing) return existing;
  await db.insert(carts).values({ token }).onConflictDoNothing();
  const created = await findCart(token);
  if (!created) throw new Error("Unable to create cart");
  return created;
}
