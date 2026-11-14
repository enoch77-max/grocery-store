/**
 * Cart persistence helpers: the token that identifies the cart and a local
 * snapshot used to restore an abandoned cart.
 *
 * Embedded preview iframes (arena.ai, Safari ITP, partitioned/blocked third-party
 * storage) can drop cookies, throw on localStorage, or strip custom `x-*` headers
 * at the proxy edge. We therefore:
 *   1. Mint a stable UUID on the client immediately (`ensureClientToken`)
 *   2. Mirror it across module memory, localStorage, sessionStorage, window.name
 *      and a first-party/partitioned JS cookie
 *   3. Attach it to URLs (`?cartToken=...`) and JSON bodies as well as headers
 */
const CART_TOKEN_KEY = "fresco:cart-token";
const SNAPSHOT_KEY = "fresco:cart-snapshot";
const CLIENT_COOKIE_KEY = "fresco_cart_js";
const WINDOW_NAME_PREFIX = "__fresco:";

export type SnapshotItem = { productId: number; quantity: number };

type WindowNamePayload = {
  cartToken?: string;
  snapshot?: SnapshotItem[];
};

let memoryToken: string | null = null;
let memorySnapshot: SnapshotItem[] | null = null;

function isValidToken(value: unknown): value is string {
  return (
    typeof value === "string" &&
    value.trim().length >= 6 &&
    value.trim().length <= 128 &&
    /^[A-Za-z0-9._:-]+$/.test(value.trim())
  );
}

function generateUuid(): string {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) bytes[i] = Math.floor(Math.random() * 256);
  }
  bytes[6] = (bytes[6]! & 0x0f) | 0x40;
  bytes[8] = (bytes[8]! & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

function readWindowName(): WindowNamePayload {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.name || "";
    if (!raw.startsWith(WINDOW_NAME_PREFIX)) return {};
    const parsed = JSON.parse(raw.slice(WINDOW_NAME_PREFIX.length)) as WindowNamePayload;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeWindowName(patch: Partial<WindowNamePayload>) {
  if (typeof window === "undefined") return;
  try {
    const raw = window.name || "";
    // Respect non-empty frame names set by an embedding host; only use window.name
    // when it is unclaimed or already managed by us.
    if (raw && !raw.startsWith(WINDOW_NAME_PREFIX)) return;
    const current = readWindowName();
    const next: WindowNamePayload = { ...current, ...patch };
    window.name = `${WINDOW_NAME_PREFIX}${JSON.stringify(next)}`;
  } catch {
    // ignore
  }
}

function readClientCookie(): string | null {
  if (typeof document === "undefined") return null;
  try {
    const parts = document.cookie ? document.cookie.split(";") : [];
    for (const part of parts) {
      const [rawKey, ...rest] = part.trim().split("=");
      if (rawKey === CLIENT_COOKIE_KEY) {
        const value = decodeURIComponent(rest.join("="));
        if (isValidToken(value)) return value.trim();
      }
    }
  } catch {
    // ignore
  }
  return null;
}

function writeClientCookie(token: string) {
  if (typeof document === "undefined") return;
  try {
    const encoded = encodeURIComponent(token);
    const maxAge = 60 * 60 * 24 * 60;
    if (typeof window !== "undefined" && window.location?.protocol === "https:") {
      document.cookie = `${CLIENT_COOKIE_KEY}=${encoded}; path=/; max-age=${maxAge}; SameSite=None; Secure; Partitioned`;
    } else {
      document.cookie = `${CLIENT_COOKIE_KEY}=${encoded}; path=/; max-age=${maxAge}; SameSite=Lax`;
    }
  } catch {
    // ignore
  }
}

export function readToken(): string | null {
  if (isValidToken(memoryToken)) return memoryToken;
  if (typeof window === "undefined") return null;

  try {
    const fromLocal = window.localStorage.getItem(CART_TOKEN_KEY);
    if (isValidToken(fromLocal)) {
      memoryToken = fromLocal.trim();
      return memoryToken;
    }
  } catch {
    // ignore
  }

  try {
    const fromSession = window.sessionStorage.getItem(CART_TOKEN_KEY);
    if (isValidToken(fromSession)) {
      memoryToken = fromSession.trim();
      return memoryToken;
    }
  } catch {
    // ignore
  }

  const fromName = readWindowName().cartToken;
  if (isValidToken(fromName)) {
    memoryToken = fromName.trim();
    return memoryToken;
  }

  const fromCookie = readClientCookie();
  if (isValidToken(fromCookie)) {
    memoryToken = fromCookie;
    return memoryToken;
  }

  return null;
}

export function storeToken(token: string | null) {
  if (!isValidToken(token)) return;
  const clean = token.trim();
  memoryToken = clean;
  if (typeof window === "undefined") return;

  try {
    window.localStorage.setItem(CART_TOKEN_KEY, clean);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.setItem(CART_TOKEN_KEY, clean);
  } catch {
    // ignore
  }
  writeWindowName({ cartToken: clean });
  writeClientCookie(clean);
}

/**
 * Guarantees the browser owns a stable cart token before the very first network
 * call leaves the tab, so even when cookies and custom headers are stripped by
 * an embedding proxy, every request carries the same cartToken.
 */
export function ensureClientToken(): string {
  const existing = readToken();
  if (existing) {
    // Re-mirror across all backing stores in case one was cleared.
    storeToken(existing);
    return existing;
  }
  const fresh = generateUuid();
  storeToken(fresh);
  return fresh;
}

/**
 * Appends `cartToken` as a query parameter so reverse proxies that strip custom
 * `x-*` headers and cross-site iframes that drop cookies still deliver the token.
 */
export function withCartTokenUrl(path: string, token?: string | null): string {
  const active = isValidToken(token) ? token.trim() : readToken();
  if (!active) return path;
  const separator = path.includes("?") ? "&" : "?";
  return `${path}${separator}cartToken=${encodeURIComponent(active)}`;
}

export function writeSnapshot(lines: SnapshotItem[]) {
  const clean = lines.filter(
    (item) => Number.isFinite(item.productId) && Number.isFinite(item.quantity) && item.quantity > 0,
  );
  memorySnapshot = clean;
  if (typeof window === "undefined") return;
  if (clean.length) {
    try {
      window.localStorage.setItem(SNAPSHOT_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
    try {
      window.sessionStorage.setItem(SNAPSHOT_KEY, JSON.stringify(clean));
    } catch {
      // ignore
    }
    writeWindowName({ snapshot: clean });
  }
}

export function clearSnapshot() {
  memorySnapshot = [];
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // ignore
  }
  try {
    window.sessionStorage.removeItem(SNAPSHOT_KEY);
  } catch {
    // ignore
  }
  writeWindowName({ snapshot: [] });
}

export function readSnapshot(): SnapshotItem[] {
  if (memorySnapshot && memorySnapshot.length) return memorySnapshot;
  if (typeof window === "undefined") return [];

  for (const storage of ["localStorage", "sessionStorage"] as const) {
    try {
      const raw = window[storage].getItem(SNAPSHOT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SnapshotItem[];
        if (Array.isArray(parsed)) {
          const valid = parsed.filter((item) => Number.isFinite(item.productId));
          if (valid.length) {
            memorySnapshot = valid;
            return valid;
          }
        }
      }
    } catch {
      // ignore
    }
  }

  const fromName = readWindowName().snapshot;
  if (Array.isArray(fromName)) {
    const valid = fromName.filter((item) => Number.isFinite(item.productId));
    memorySnapshot = valid;
    return valid;
  }

  return [];
}
