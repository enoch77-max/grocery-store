import { and, desc, eq, ne, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, productReviews, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { guardMutation } from "@/lib/guard-mutation";
import { getProductBySlug } from "@/lib/store";

export const dynamic = "force-dynamic";

/** Only buyers of the product may review it. Checked server-side, never trusted. */
async function hasPurchased(userId: number, productSlug: string) {
  const rows = await db
    .select({ id: orderItems.id })
    .from(orderItems)
    .innerJoin(orders, eq(orders.id, orderItems.orderId))
    .where(
      and(
        eq(orders.userId, userId),
        eq(orderItems.productSlug, productSlug),
        ne(orders.status, "cancelled"),
      ),
    )
    .limit(1);
  return Boolean(rows[0]);
}

/** Public: reviews + the viewer's own review state. */
export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const rows = await db
    .select({
      id: productReviews.id,
      rating: productReviews.rating,
      title: productReviews.title,
      body: productReviews.body,
      verifiedPurchase: productReviews.verifiedPurchase,
      createdAt: productReviews.createdAt,
      name: users.name,
    })
    .from(productReviews)
    .leftJoin(users, eq(users.id, productReviews.userId))
    .where(eq(productReviews.productSlug, slug))
    .orderBy(desc(productReviews.createdAt))
    .limit(50);

  const average = rows.length
    ? rows.reduce((sum, row) => sum + row.rating, 0) / rows.length
    : null;

  const user = await getCurrentUser(request);
  let canReview = false;
  let mine: (typeof rows)[number] | null = null;

  if (user) {
    const own = await db
      .select({
        id: productReviews.id,
        rating: productReviews.rating,
        title: productReviews.title,
        body: productReviews.body,
        verifiedPurchase: productReviews.verifiedPurchase,
        createdAt: productReviews.createdAt,
        name: users.name,
      })
      .from(productReviews)
      .leftJoin(users, eq(users.id, productReviews.userId))
      .where(and(eq(productReviews.productSlug, slug), eq(productReviews.userId, user.id)))
      .limit(1);
    mine = own[0] ?? null;
    if (!mine) canReview = await hasPurchased(user.id, slug);
  }

  return Response.json(
    {
      reviews: rows.map((row) => ({
        id: row.id,
        rating: row.rating,
        title: row.title,
        body: row.body,
        verifiedPurchase: row.verifiedPurchase,
        createdAt: row.createdAt,
        // First name + initial only; full names stay private.
        author: (row.name ?? "Fresco shopper").trim().split(/\s+/).slice(0, 2).join(" "),
      })),
      total: rows.length,
      average,
      signedIn: Boolean(user),
      canReview,
      mine,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** Create or update the signed-in shopper's review. */
async function handlePOST(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const user = await getCurrentUser(request);
  if (!user) {
    return Response.json({ error: "Sign in to leave a review.", code: "AUTH" }, { status: 401 });
  }

  const product = await getProductBySlug(slug);
  if (!product) return Response.json({ error: "Product not found." }, { status: 404 });

  if (!(await hasPurchased(user.id, slug))) {
    return Response.json(
      {
        error: "Reviews are open to customers who have bought this product.",
        code: "NOT_PURCHASED",
      },
      { status: 403 },
    );
  }

  const body = (await request.json().catch(() => ({}))) as {
    rating?: unknown;
    title?: unknown;
    body?: unknown;
  };
  const rating = Math.round(Number(body.rating));
  const title = String(body.title ?? "").trim().slice(0, 80);
  const text = String(body.body ?? "").trim().slice(0, 1200);

  if (!Number.isFinite(rating) || rating < 1 || rating > 5) {
    return Response.json({ error: "Choose a rating from 1 to 5 stars." }, { status: 422 });
  }
  if (text.length < 10) {
    return Response.json({ error: "Tell us a little more — at least 10 characters." }, { status: 422 });
  }

  await db.execute(sql`
    insert into product_reviews (product_slug, user_id, rating, title, body, verified_purchase)
    values (${slug}, ${user.id}, ${rating}, ${title}, ${text}, true)
    on conflict (user_id, product_slug) do update set
      rating = excluded.rating,
      title = excluded.title,
      body = excluded.body,
      updated_at = now()
  `);

  return Response.json({ ok: true, rating, title, body: text });
}

export const POST = guardMutation(handlePOST, "product.review");
