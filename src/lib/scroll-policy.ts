/**
 * Pure scroll-restoration policy. Kept free of the DOM so it can be exhaustively
 * tested (see tests/scroll-policy.test.mjs).
 *
 * The document is `scroll-behavior: auto` by default (globals.css). Smooth
 * scrolling is granted for exactly one same-page anchor gesture via
 * `html[data-smooth-scroll="true"]`, never globally — a global smooth policy
 * turns Next.js's instant `scrollTo(0, 0)` route reset into a long animated
 * fling from deep inside a tall page (the checkout form).
 */

export type NavigationKind = "push" | "pop" | "replace";

export const MAX_SCROLL_ENTRIES = 50;

/** Back/forward ("pop") restores; a fresh push always opens at the top. */
export function shouldRestoreOnNavigation(kind: NavigationKind): boolean {
  return kind === "pop";
}

/** Records where the shopper was, keyed by history entry, capped so the map can't grow forever. */
export function recordPosition(
  positions: Record<string, number>,
  key: string,
  y: number,
): Record<string, number> {
  const next = { ...positions, [key]: Math.max(0, Math.round(y)) };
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
  if (input.hash) {
    return { type: "anchor", hash: input.hash };
  }
  return { type: "top" };
}
