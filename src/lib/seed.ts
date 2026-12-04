import { sql } from "drizzle-orm";
import { db } from "@/db";
import { isPreviewHost } from "@/lib/request-context";
import { bundles, categories, coupons, offers, products } from "@/db/schema";
import { seedBundles, seedCategories, seedCoupons, seedOffers, seedProducts } from "@/lib/catalog-data";
import { ensureDemoAccount } from "@/lib/demo-account";
import { ensureConfiguredAccounts } from "@/lib/configured-accounts";

let seedPromise: Promise<void> | null = null;

/**
 * Whether the public demo shopper may be used. The one-click demo login and the
 * demo credentials are public knowledge, so they are only offered on preview /
 * local hosts — never on a real storefront domain.
 *
 * Pass the current request so the decision uses the real Host header. Without a
 * request (server bootstrap), the configured site URL is used; if neither is
 * available we assume a preview-like environment so seeding still works locally.
 * Set ALLOW_DEMO_LOGIN=0 (or SEED_DEMO_DATA=0) to force it off, =1 to force on.
 */
export function demoDataEnabled(request?: Request) {
  if (process.env.SEED_DEMO_DATA === "0" || process.env.ALLOW_DEMO_LOGIN === "0") return false;
  if (process.env.ALLOW_DEMO_LOGIN === "1") return true;
  const host =
    request?.headers.get("host") ??
    (process.env.NEXT_PUBLIC_SITE_URL
      ? new URL(process.env.NEXT_PUBLIC_SITE_URL).host
      : "localhost");
  return isPreviewHost(host);
}

async function runSeed() {
  // Owner/demo accounts come from env (ADMIN_*, DEMO_*); the demo shopper also
  // gets addresses, saved items and sample orders for a usable first visit.
  await ensureConfiguredAccounts();
  if (demoDataEnabled()) await ensureDemoAccount();
  const existing = await db.execute<{ count: string }>(sql`select count(*)::text as count from categories`);
  const count = Number(existing.rows[0]?.count ?? "0");

  if (count === 0) {
    await db.execute(sql`select pg_advisory_lock(918273645)`);
    try {
      const recheck = await db.execute<{ count: string }>(
        sql`select count(*)::text as count from categories`,
      );
      if (Number(recheck.rows[0]?.count ?? "0") === 0) {
        await db.insert(categories).values(seedCategories).onConflictDoNothing();
        await db
          .insert(products)
          .values(
            seedProducts.map((product) => ({
              slug: product.slug,
              name: product.name,
              brand: product.brand,
              categorySlug: product.categorySlug,
              unit: product.unit,
              priceCents: product.priceCents,
              compareAtCents: product.compareAtCents,
              imageUrl: product.imageUrl,
              description: product.description,
              tags: product.tags,
              highlights: product.highlights,
              ratingBp: Math.round(product.rating * 100),
              reviewCount: product.reviewCount,
              stock: product.stock,
              badge: product.badge,
              isOrganic: product.isOrganic,
              isVegan: product.isVegan,
              isBestseller: product.isBestseller,
              isNew: product.isNew,
              popularity: product.popularity,
              origin: product.origin,
              storage: product.storage,
              sortOrder: product.id,
            })),
          )
          .onConflictDoNothing();
        await db.insert(offers).values(seedOffers).onConflictDoNothing();
        await db
          .insert(bundles)
          .values(
            seedBundles.map((bundle) => ({
              slug: bundle.slug,
              title: bundle.title,
              subtitle: bundle.subtitle,
              itemSlugs: bundle.itemSlugs,
              priceCents: bundle.priceCents,
              compareAtCents: bundle.compareAtCents,
              badge: bundle.badge,
              theme: bundle.theme,
              emoji: bundle.emoji,
              imageUrl: bundle.imageUrl,
              sortOrder: bundle.sortOrder,
            })),
          )
          .onConflictDoNothing();
        await db.insert(coupons).values(seedCoupons).onConflictDoNothing();
      }
    } finally {
      await db.execute(sql`select pg_advisory_unlock(918273645)`);
    }
  }
}

export function ensureSeeded() {
  if (!seedPromise) {
    seedPromise = runSeed().catch((error) => {
      seedPromise = null;
      console.error("seed failed", error);
    });
  }
  return seedPromise;
}
