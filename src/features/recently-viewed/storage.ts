/**
 * Recently-viewed memory (client-only).
 *
 * Grocery shopping is a browse-then-return behaviour: people open a product,
 * compare it, wander off to another aisle, and want to come back. Keeping the
 * last few slugs in localStorage makes that free — no account needed, no
 * server round-trip, nothing to leak. Every read/write is wrapped so Safari
 * private mode or a blocked storage partition can never break a page.
 */
export const RECENT_KEY = "fresco:recently-viewed";
const LIMIT = 12;

export function readRecentlyViewed(): string[] {
  try {
    const raw = window.localStorage.getItem(RECENT_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((value): value is string => typeof value === "string" && value.length > 0);
  } catch {
    return [];
  }
}

/** Records a view at the front of the list, de-duplicating and capping length. */
export function recordRecentlyViewed(slug: string): string[] {
  if (!slug) return [];
  const current = readRecentlyViewed();
  const next = [slug, ...current.filter((value) => value !== slug)].slice(0, LIMIT);
  try {
    window.localStorage.setItem(RECENT_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable — the rail simply stays empty.
  }
  return next;
}
