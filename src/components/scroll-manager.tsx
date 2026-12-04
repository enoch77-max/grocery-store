"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import {
  parsePositions,
  recordPosition,
  resolveNavigationAction,
  type NavigationKind,
} from "@/lib/scroll-policy";

const STORAGE_KEY = "fresco:scroll-positions";

/**
 * Owns scroll restoration for the whole site.
 *
 * - `history.scrollRestoration = "manual"` so the browser never animates or
 *   guesses a position; this component decides, instantly.
 * - Push navigations open at the top; back/forward restore the exact offset.
 * - Same-page anchor clicks (`#coupons`, `#bundles`) get one smooth gesture via
 *   `html[data-smooth-scroll="true"]` (globals.css), then the attribute is removed.
 */
export function ScrollManager() {
  const pathname = usePathname();
  const positionsRef = useRef<Record<string, number>>({});
  const keyRef = useRef<string>("");
  const kindRef = useRef<NavigationKind>("push");
  const firstRef = useRef(true);

  // Take over restoration and load any positions saved by a previous session.
  useEffect(() => {
    if ("scrollRestoration" in history) history.scrollRestoration = "manual";
    try {
      positionsRef.current = parsePositions(window.sessionStorage.getItem(STORAGE_KEY));
    } catch {
      positionsRef.current = {};
    }
    keyRef.current = history.state?.key ?? "initial";
    firstRef.current = true;
  }, []);

  // Remember where the shopper is before leaving, and persist it.
  useEffect(() => {
    const save = () => {
      positionsRef.current = recordPosition(positionsRef.current, keyRef.current, window.scrollY);
      try {
        window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(positionsRef.current));
      } catch {
        // storage unavailable — restoration still works within this session
      }
    };
    window.addEventListener("scroll", save, { passive: true });
    window.addEventListener("pagehide", save);
    return () => {
      window.removeEventListener("scroll", save);
      window.removeEventListener("pagehide", save);
    };
  }, []);

  // Back/forward: the browser fires popstate with the destination entry's key.
  useEffect(() => {
    const onPop = () => {
      kindRef.current = "pop";
      keyRef.current = history.state?.key ?? `pop-${Date.now()}`;
      const action = resolveNavigationAction({
        kind: "pop",
        key: keyRef.current,
        hash: window.location.hash,
        positions: positionsRef.current,
      });
      if (action.type === "restore") {
        window.scrollTo({ top: action.y, behavior: "instant" });
      } else if (action.type === "anchor") {
        scrollToHash(action.hash);
      } else {
        window.scrollTo({ top: 0, behavior: "instant" });
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  // Push navigations (Link clicks, router.push): open at the top instantly.
  useEffect(() => {
    if (firstRef.current) {
      firstRef.current = false;
      return;
    }
    if (kindRef.current === "pop") {
      kindRef.current = "push";
      return;
    }
    keyRef.current = history.state?.key ?? `push-${Date.now()}`;
    const action = resolveNavigationAction({
      kind: "push",
      key: keyRef.current,
      hash: window.location.hash,
      positions: positionsRef.current,
    });
    if (action.type === "anchor") {
      scrollToHash(action.hash);
    } else {
      window.scrollTo({ top: 0, behavior: "instant" });
    }
  }, [pathname]);

  // Same-page anchor clicks: one smooth gesture, scoped by the attribute.
  useEffect(() => {
    const onClick = (event: MouseEvent) => {
      const link = (event.target as HTMLElement | null)?.closest?.("a[href^='#']");
      if (!link) return;
      const hash = link.getAttribute("href");
      if (!hash || hash === "#") return;
      event.preventDefault();
      history.pushState(null, "", hash);
      scrollToHash(hash);
    };
    document.addEventListener("click", onClick);
    return () => document.removeEventListener("click", onClick);
  }, []);

  return null;
}

function scrollToHash(hash: string) {
  const id = decodeURIComponent(hash.slice(1));
  const el = document.getElementById(id);
  if (!el) return;
  const root = document.documentElement;
  root.setAttribute("data-smooth-scroll", "true");
  el.scrollIntoView({ behavior: "smooth", block: "start" });
  // Remove the grant once the gesture has had time to run.
  window.setTimeout(() => root.removeAttribute("data-smooth-scroll"), 600);
}
