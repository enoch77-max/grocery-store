"use client";

import { useEffect, useState } from "react";
import type { Product } from "@/lib/types";
import { readRecentlyViewed } from "@/features/recently-viewed/storage";
import { ProductRail } from "@/components/product-rail";
import { SectionHeading } from "@/components/section-heading";

type Props = {
  /** Hide the product currently being viewed. */
  excludeSlug?: string;
  eyebrow?: string;
  title?: string;
  subtitle?: string;
  /** How many items to show (the store keeps up to 12). */
  limit?: number;
  actionHref?: string;
  actionLabel?: string;
};

/**
 * "Pick up where you left off" rail.
 *
 * Renders nothing until it knows there is something worth showing, so it never
 * leaves an empty heading or a reserved gap on a first visit. Products are
 * fetched by slug from `/api/products` — a small payload that stays correct as
 * the catalogue changes.
 */
export function RecentlyViewedRail({
  excludeSlug,
  eyebrow = "Recently viewed",
  title = "Pick up where you left off",
  subtitle,
  limit = 8,
  actionHref = "/search",
  actionLabel = "Keep browsing",
}: Props) {
  const [products, setProducts] = useState<Product[] | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const slugs = readRecentlyViewed()
      .filter((slug) => slug !== excludeSlug)
      .slice(0, limit);
    if (slugs.length < 2) {
      setProducts([]);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const response = await fetch(`/api/products?slugs=${encodeURIComponent(slugs.join(","))}`, {
          cache: "no-store",
        });
        const data = (await response.json()) as { products?: Product[] };
        if (cancelled) return;
        setProducts(data.products ?? []);
        // Delay the reveal by a frame so the rail fades in rather than pops.
        requestAnimationFrame(() => setShown(true));
      } catch {
        if (!cancelled) setProducts([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [excludeSlug, limit]);

  if (!products || products.length < 2) return null;

  return (
    <section className={`transition duration-500 ${shown ? "opacity-100" : "opacity-0"}`}>
      <SectionHeading
        eyebrow={eyebrow}
        title={title}
        subtitle={subtitle}
        href={actionHref}
        actionLabel={actionLabel}
      />
      <ProductRail products={products} />
    </section>
  );
}
