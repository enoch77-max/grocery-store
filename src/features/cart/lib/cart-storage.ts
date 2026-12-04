/** Multi-store cart identity for iframes that block cookies and browser storage. */
const TOKEN_KEY = "fresco:cart-token";
const SNAPSHOT_KEY = "fresco:cart-snapshot";
const JS_COOKIE = "fresco_cart_js";
const PREFIX = "__fresco:";
export type SnapshotItem = { productId: number; quantity: number };
let memoryToken: string | null = null;
let memorySnapshot: SnapshotItem[] | null = null;
const validToken = (v: unknown): v is string => typeof v === "string" && v.length >= 6 && v.length <= 128 && /^[A-Za-z0-9._:-]+$/.test(v);
function uuid() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16)); b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128; const h = Array.from(b, (x) => x.toString(16).padStart(2,"0")).join(""); return `${h.slice(0,8)}-${h.slice(8,12)}-${h.slice(12,16)}-${h.slice(16,20)}-${h.slice(20)}`;
}
function nameData(): { cartToken?: string; snapshot?: SnapshotItem[] } {
  try { const n = window.name; return n.startsWith(PREFIX) ? JSON.parse(n.slice(PREFIX.length)) : {}; } catch { return {}; }
}
function saveName(patch: object) { try { const n = window.name; if (n && !n.startsWith(PREFIX)) return; window.name = PREFIX + JSON.stringify({ ...nameData(), ...patch }); } catch { /* ignore */ } }
function cookieRead() { try { for (const p of document.cookie.split(";")) { const [k,...v] = p.trim().split("="); if (k === JS_COOKIE) { const t = decodeURIComponent(v.join("=")); if (validToken(t)) return t; } } } catch { /* ignore */ } return null; }
function cookieWrite(t: string) { try { document.cookie = `${JS_COOKIE}=${encodeURIComponent(t)};path=/;max-age=5184000;${location.protocol === "https:" ? "SameSite=None;Secure;Partitioned" : "SameSite=Lax"}`; } catch { /* ignore */ } }
export function readToken(): string | null {
  if (validToken(memoryToken)) return memoryToken;
  if (typeof window === "undefined") return null;
  for (const get of [() => { try { return localStorage.getItem(TOKEN_KEY); } catch { return null; } }, () => { try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; } }, () => nameData().cartToken, cookieRead]) { const t = get(); if (validToken(t)) { memoryToken = t; return t; } }
  return null;
}
export function storeToken(t: string | null) {
  if (!validToken(t)) return; memoryToken = t; if (typeof window === "undefined") return;
  for (const set of [(v: string) => { try { localStorage.setItem(TOKEN_KEY,v); } catch { /* ignore */ } }, (v: string) => { try { sessionStorage.setItem(TOKEN_KEY,v); } catch { /* ignore */ } }]) set(t);
  saveName({ cartToken: t }); cookieWrite(t);
}
export function ensureClientToken() { const t = readToken(); if (t) { storeToken(t); return t; } const n = uuid(); storeToken(n); return n; }
export function withCartTokenUrl(path: string, t?: string | null) { const token = validToken(t) ? t : readToken(); return token ? `${path}${path.includes("?") ? "&" : "?"}cartToken=${encodeURIComponent(token)}` : path; }
export function writeSnapshot(lines: SnapshotItem[]) {
  const clean = lines.filter((l) => Number.isFinite(l.productId) && Number.isFinite(l.quantity) && l.quantity > 0); memorySnapshot = clean; if (typeof window === "undefined") return;
  if (clean.length) for (const set of [(v: string) => { try { localStorage.setItem(SNAPSHOT_KEY,v); } catch { /* ignore */ } }, (v: string) => { try { sessionStorage.setItem(SNAPSHOT_KEY,v); } catch { /* ignore */ } }]) set(JSON.stringify(clean));
  saveName({ snapshot: clean });
}
export function clearSnapshot() { memorySnapshot = []; if (typeof window === "undefined") return; for (const remove of [() => { try { localStorage.removeItem(SNAPSHOT_KEY); } catch { /* ignore */ } }, () => { try { sessionStorage.removeItem(SNAPSHOT_KEY); } catch { /* ignore */ } }]) remove(); saveName({ snapshot: [] }); }
export function readSnapshot(): SnapshotItem[] {
  if (memorySnapshot?.length) return memorySnapshot; if (typeof window === "undefined") return [];
  for (const get of [() => { try { return localStorage.getItem(SNAPSHOT_KEY); } catch { return null; } }, () => { try { return sessionStorage.getItem(SNAPSHOT_KEY); } catch { return null; } }]) { try { const p = JSON.parse(get() ?? "[]"); if (Array.isArray(p)) { const v = p.filter((x) => Number.isFinite(x.productId)); if (v.length) { memorySnapshot = v; return v; } } } catch { /* ignore */ } }
  const p = nameData().snapshot; if (Array.isArray(p)) { const v = p.filter((x) => Number.isFinite(x.productId)); memorySnapshot = v; return v; } return [];
}
