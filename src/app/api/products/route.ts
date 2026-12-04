import { getProducts } from "@/lib/store";

export const dynamic = "force-dynamic";

/**
 * Look up products by slug, preserving the caller's order.
 *
 * Used by the recently-viewed rail: the browser only sends the handful of
 * slugs it remembers, so the page never has to ship the whole catalogue to the
 * client. Unknown or unpublished slugs are silently dropped — a product that
 * has since been removed must not leave a hole in the rail.
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const slugs = (searchParams.get("slugs") ?? "")
    .split(",")
    .map((slug) => slug.trim())
    .filter(Boolean)
    .slice(0, 12);

  if (!slugs.length) {
    return Response.json({ products: [] }, { headers: { "Cache-Control": "no-store" } });
  }

  const products = await getProducts();
  const bySlug = new Map(products.map((product) => [product.slug, product]));
  const ordered = slugs
    .map((slug) => bySlug.get(slug))
    .filter((product): product is NonNullable<typeof product> => Boolean(product));

  return Response.json(
    { products: ordered },
    { headers: { "Cache-Control": "no-store" } },
  );
}
