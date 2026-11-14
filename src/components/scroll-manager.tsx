"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import {
  SCROLL_STORE_KEY,
  clampScroll,
  offsetForHeader,
  parsePositions,
  parsePx,
  rememberPosition,
  resolveNavigationAction,
  scrollKey,
  type NavigationKind,
} from "@/lib/scroll-policy";

const DEFAULT_HEADER_PX = 104;
const MAX_RESTORE_FRAMES = 30;
const SMOOTH_ANCHOR_MS = 900;

function readHeaderPx(): number {
  try {
    const raw = getComputedStyle(document.documentElement).getPropertyValue("--header-h");
    return parsePx(raw, DEFAULT_HEADER_PX);
  } catch {
    return DEFAULT_HEADER_PX;
  }
}

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

/** True when this document was opened by a reload / back-forward cache restore. */
function isReloadNavigation(): boolean {
  try {
    const [entry] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
    return entry?.type === "reload" || entry?.type === "back_forward";
  } catch {
    return false;
  }
}

/**
 * Owns all window scrolling for the app.
 *
 * Policy (enforced here, not left to the browser defaults):
 *  • fresh navigation  → new page starts at the very top, instantly
 *  • back / forward    → previous scroll position is restored
 *  • same-page anchor  → smooth scroll, offset under the sticky header
 *
 * It also forces `history.scrollRestoration = "manual"` so the browser's own
 * restoration cannot fight the router, and it clears any transient smooth-scroll
 * window before a route reset so a reset can never animate.
 */
export function ScrollManager() {
  const pathname = usePathname();

  const positionsRef = useRef<Record<string, number>>({});
  const keyRef = useRef<string>("");
  const firstRunRef = useRef(true);
  const popKeyRef = useRef<string | null>(null);
  const popTimerRef = useRef<number | null>(null);
  const smoothTimerRef = useRef<number | null>(null);
  const frameRef = useRef<number | null>(null);

  const persist = () => {
    try {
      sessionStorage.setItem(SCROLL_STORE_KEY, JSON.stringify(positionsRef.current));
    } catch {
      // storage unavailable — in-memory positions still work for this session
    }
  };

  const maxScroll = () =>
    Math.max(0, document.documentElement.scrollHeight - window.innerHeight);

  /** Instant, animation-proof scroll (inline style beats any stylesheet). */
  const scrollNow = (top: number) => {
    const root = document.documentElement;
    const previous = root.style.scrollBehavior;
    root.style.scrollBehavior = "auto";
    try {
      window.scrollTo({ top, left: 0, behavior: "auto" });
    } catch {
      window.scrollTo(0, top);
    }
    window.requestAnimationFrame(() => {
      root.style.scrollBehavior = previous;
    });
  };

  const scrollToHash = (hash: string): boolean => {
    const id = decodeURIComponent(hash.replace(/^#/, ""));
    if (!id) return false;
    const element = document.getElementById(id);
    if (!element) return false;
    const raw = element.getBoundingClientRect().top + window.scrollY;
    scrollNow(clampScroll(offsetForHeader(raw, readHeaderPx()), maxScroll()));
    return true;
  };

  /** Applies the navigation policy, retrying while the new page paints. */
  const apply = (kind: NavigationKind, key: string, hash: string) => {
    const action = resolveNavigationAction({
      kind,
      key,
      hash,
      positions: positionsRef.current,
    });

    if (action.type === "restore") {
      let attempts = 0;
      const tick = () => {
        attempts += 1;
        const target = clampScroll(action.y, maxScroll());
        scrollNow(target);
        const settled = Math.abs(window.scrollY - target) <= 2;
        const exhausted = attempts >= MAX_RESTORE_FRAMES;
        if (!settled && !exhausted) window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
      return;
    }

    if (action.type === "anchor") {
      const { hash } = action;
      let attempts = 0;
      const tick = () => {
        attempts += 1;
        const found = scrollToHash(hash);
        if (!found && attempts < MAX_RESTORE_FRAMES) window.requestAnimationFrame(tick);
      };
      window.requestAnimationFrame(tick);
      return;
    }

    // Instant top, asserted for three frames to beat the router's own reset.
    let attempts = 0;
    const toTop = () => {
      attempts += 1;
      scrollNow(0);
      if (attempts < 3) window.requestAnimationFrame(toTop);
    };
    window.requestAnimationFrame(toTop);
  };

  // ── mount: manual restoration + continuous position tracking + popstate ──
  useEffect(() => {
    try {
      if ("scrollRestoration" in window.history) {
        window.history.scrollRestoration = "manual";
      }
    } catch {
      // ignore
    }

    try {
      positionsRef.current = parsePositions(sessionStorage.getItem(SCROLL_STORE_KEY));
    } catch {
      positionsRef.current = {};
    }

    keyRef.current = scrollKey(window.location.pathname, window.location.search);

    let scheduled = false;
    const onScroll = () => {
      if (scheduled) return;
      scheduled = true;
      frameRef.current = window.requestAnimationFrame(() => {
        scheduled = false;
        const key = keyRef.current || scrollKey(window.location.pathname, window.location.search);
        positionsRef.current = rememberPosition(positionsRef.current, key, window.scrollY);
        persist();
      });
    };

    const onPopState = () => {
      const key = scrollKey(window.location.pathname, window.location.search);
      popKeyRef.current = key;
      if (popTimerRef.current) window.clearTimeout(popTimerRef.current);
      // If the router never re-renders (hash-only history entry), this clears
      // the marker so a later push cannot be mistaken for a back/forward.
      popTimerRef.current = window.setTimeout(() => {
        if (popKeyRef.current === key) popKeyRef.current = null;
      }, 600);

      // Same document (path + search unchanged): apply straight away.
      if (key === keyRef.current) {
        window.requestAnimationFrame(() => {
          keyRef.current = key;
          apply("pop", key, window.location.hash);
        });
      }
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("popstate", onPopState);
      if (frameRef.current) window.cancelAnimationFrame(frameRef.current);
      if (popTimerRef.current) window.clearTimeout(popTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── route change: instant top (or restore for back/forward & reload) ──
  useEffect(() => {
    const key = scrollKey(window.location.pathname, window.location.search);
    const previousKey = keyRef.current;
    const isFirstRun = firstRunRef.current;
    firstRunRef.current = false;

    if (previousKey && previousKey !== key) {
      positionsRef.current = rememberPosition(positionsRef.current, previousKey, window.scrollY);
      persist();
    }

    const wasPop = popKeyRef.current === key;
    if (wasPop) popKeyRef.current = null;
    if (popTimerRef.current) {
      window.clearTimeout(popTimerRef.current);
      popTimerRef.current = null;
    }

    keyRef.current = key;

    // A lingering smooth-anchor window must never animate a route reset.
    document.documentElement.removeAttribute("data-smooth-scroll");
    if (smoothTimerRef.current) {
      window.clearTimeout(smoothTimerRef.current);
      smoothTimerRef.current = null;
    }

    // A full reload keeps the shopper where they were; a route change does not.
    const restoring = wasPop || (isFirstRun && isReloadNavigation());
    apply(restoring ? "pop" : "push", key, window.location.hash);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname]);

  // ── same-page anchors scroll smoothly, and only on the gesture ──
  useEffect(() => {
    const settle = () => {
      document.documentElement.removeAttribute("data-smooth-scroll");
      if (smoothTimerRef.current) {
        window.clearTimeout(smoothTimerRef.current);
        smoothTimerRef.current = null;
      }
    };

    const onClick = (event: MouseEvent) => {
      if (event.defaultPrevented || event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

      const element = event.target as Element | null;
      const anchor = element?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;

      const targetAttr = anchor.getAttribute("target");
      if (targetAttr && targetAttr !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href || !href.includes("#")) return;

      let url: URL;
      try {
        url = new URL(anchor.href, window.location.href);
      } catch {
        return;
      }
      if (url.origin !== window.location.origin) return;
      // Cross-page hashes are a navigation, not a same-page anchor gesture.
      if (url.pathname !== window.location.pathname) return;
      if (url.search !== window.location.search) return;
      if (prefersReducedMotion()) return;

      // Let the browser perform its native anchor scroll/history handling, but
      // grant smooth behaviour for this gesture only.
      document.documentElement.setAttribute("data-smooth-scroll", "true");
      if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
      smoothTimerRef.current = window.setTimeout(settle, SMOOTH_ANCHOR_MS);
      window.addEventListener("scrollend", settle, { once: true });
    };

    document.addEventListener("click", onClick, true);
    return () => {
      document.removeEventListener("click", onClick, true);
      if (smoothTimerRef.current) window.clearTimeout(smoothTimerRef.current);
    };
  }, []);

  return null;
}
