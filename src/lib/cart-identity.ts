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
  const t = value.trim();
  return t.length >= 6 && t.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(t) ? t : null;
}
export async function cookieToken() {
  try { const s = await cookies(); return sanitiseCartToken(s.get(CART_COOKIE)?.value) ?? sanitiseCartToken(s.get(CLIENT_CART_COOKIE)?.value) ?? null; } catch { return null; }
}
export async function cookieTokens(): Promise<string[]> {
  try { const s = await cookies(); const a = [sanitiseCartToken(s.get(CART_COOKIE)?.value), sanitiseCartToken(s.get(CLIENT_CART_COOKIE)?.value)]; return a.filter((x): x is string => Boolean(x)); } catch { return []; }
}
export async function writeCartCookie(token: string) {
  try { const s = await cookies(); if (s.get(CART_COOKIE)?.value !== token) { const embedded = process.env.NODE_ENV === "production"; s.set(CART_COOKIE, token, { httpOnly: true, sameSite: embedded ? "none" : "lax", partitioned: embedded, secure: embedded, path: "/", maxAge: 5184000 }); } } catch { /* query/body/header still work */ }
}
export async function getCartCandidates(request?: Request, extra: unknown[] = []): Promise<string[]> {
  const a: string[] = [];
  const push = (v: unknown) => { const t = sanitiseCartToken(v); if (t && !a.includes(t)) a.push(t); };
  extra.forEach(push);
  if (request) {
    try { push(new URL(request.url, "http://localhost").searchParams.get("cartToken")); } catch { /* ignore */ }
    push(request.headers.get(CART_HEADER));
    if (!request.bodyUsed && ["POST", "PATCH", "DELETE"].includes(request.method) && request.headers.get("content-type")?.includes("application/json")) {
      const b = await request.clone().json().catch(() => null) as { cartToken?: unknown } | null; push(b?.cartToken);
    }
  }
  (await cookieTokens()).forEach(push); return a;
}
export async function readCartToken(request?: Request) { return (await getCartCandidates(request))[0] ?? null; }
export async function getOrCreateCartToken(request?: Request, extra: unknown[] = []) { const t = (await getCartCandidates(request, extra))[0] ?? crypto.randomUUID(); await writeCartCookie(t); return t; }
export async function findCart(token: string) { const r = await db.select().from(carts).where(eq(carts.token, token)).limit(1); return r[0] ?? null; }
export async function ensureCart(token: string) { const e = await findCart(token); if (e) return e; await db.insert(carts).values({ token }).onConflictDoNothing(); const r = await findCart(token); if (!r) throw new Error("Unable to create cart"); return r; }
