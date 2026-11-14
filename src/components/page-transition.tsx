"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/**
 * One consistent page transition for every route: a 160ms opacity fade.
 *
 * Deliberately opacity-only. A `transform`, `filter` or `will-change` on this
 * wrapper would create a containing block and make `position: fixed` children
 * (the checkout total bar, the product sticky buy bar) jump — that is the layout
 * shift this exists to avoid. Keying on the pathname restarts the fade on each
 * navigation without remounting on query-string updates such as search results.
 */
export function PageTransition({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  return (
    <div key={pathname} className="page-fade">
      {children}
    </div>
  );
}
