/**
 * Scroll behaviour policy for the whole site.
 *
 * Kept free of DOM/browser imports so the rules can be unit tested without a
 * browser (see tests/scroll-policy.test.mjs).
 *
 * Why this exists: the document used to inherit `scroll-behavior: smooth` from
 * the `html` element. Next.js resets the window to the top on every client
 * navigation with an instant `scrollTo(0, 0)`, and an inherited `smooth` turns
 * that reset into a long animated fling from deep inside a tall page (the
 * checkout form) up to the top. Scrolling policy therefore has to be explicit:
 * instant on route changes, restored on back/forward, smooth only for a
 * same-page anchor gesture.
 */

export type NavigationKind = "push" | "pop";

export const SCROLL_STORE_KEY = "fresco:scroll-positions";
export const MAX_SCROLL_ENTRIES = 60;

/** Stable key for a history entry: path + query. Hashes never scroll the top. */
export function scrollKey(pathname: string, search: string): string {
  const path = pathname && pathname.startsWith("/") ? pathname : `/${pathname || ""}`;
  if (!search || search === "?") return path;
  return `${path}${search.startsWith("?") ? search : `?${search}`}`;
}

/** Back/forward restores; a fresh navigation opens at the top. */
export function shouldRestoreOnNavigation(kind: NavigationKind): boolean {
  return kind === "pop";
}

/** Anchor target minus the sticky header, never negative. */
export function offsetForHeader(top: number, headerHeight: number, gap = 8): number {
  const safeTop = Number.isFinite(top) ? top : 0;
  const safeHeader = Number.isFinite(headerHeight) ? headerHeight : 0;
  return Math.max(0, Math.round(safeTop - safeHeader - gap));
}

/** Clamp a saved position to what the document can actually scroll today. */
export function clampScroll(target: number, maxScroll: number): number {
  const ceiling = Math.max(0, Number.isFinite(maxScroll) ? maxScroll : 0);
  if (!Number.isFinite(target) || target <= 0) return 0;
  return Math.min(Math.round(target), Math.round(ceiling));
}

/** Bounded, immutable update so sessionStorage cannot grow without limit. */
export function rememberPosition(
  store: Record<string, number>,
  key: string,
  y: number,
): Record<string, number> {
  if (!key) return store;
  const next: Record<string, number> = {
    ...store,
    [key]: Math.max(0, Math.round(Number.isFinite(y) ? y : 0)),
  };
  const keys = Object.keys(next);
  if (keys.length > MAX_SCROLL_ENTRIES) {
    for (const stale of keys.slice(0, keys.length - MAX_SCROLL_ENTRIES)) delete next[stale];
  }
  return next;
}

export function parsePositions(raw: string | null): Record<string, number> {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, number> = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === "number" && Number.isFinite(value) && value >= 0) out[key] = value;
    }
    return out;
  } catch {
    return {};
  }
}

/**
 * The single decision each navigation makes. Pure so it can be exhaustively
 * tested: push always opens at the top, pop restores, and a hash target wins
 * over the top when there is nothing to restore.
 */
export type ScrollAction =
  | { type: "restore"; y: number }
  | { type: "anchor"; hash: string }
  | { type: "top" };

export function resolveNavigationAction(input: {
  kind: NavigationKind;
  key: string;
  hash: string;
  positions: Record<string, number>;
}): ScrollAction {
  const saved = input.positions[input.key] ?? 0;
  if (shouldRestoreOnNavigation(input.kind) && saved > 0) {
    return { type: "restore", y: saved };
  }
  if (input.hash && input.hash !== "#") {
    return { type: "anchor", hash: input.hash };
  }
  return { type: "top" };
}

/** Reads a CSS pixel custom property such as `--header-h` with a safe fallback. */
export function parsePx(value: string | null | undefined, fallback: number): number {
  if (!value) return fallback;
  const match = /(-?\d+(?:\.\d+)?)px/.exec(value);
  if (!match) return fallback;
  const parsed = Number(match[1]);
  return Number.isFinite(parsed) ? parsed : fallback;
}
