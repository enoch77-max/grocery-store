import { eq } from "drizzle-orm";
import { db } from "@/db";
import { orders, orderItems, products } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { addToCart, resolveCartToken, linkCartToUser } from "@/lib/cart-server";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const [order] = await db.select().from(orders).where(eq(orders.orderNumber, number)).limit(1);
  if (!order) return Response.json({ error: "Order not found" }, { status: 404 });
  const user = await getCurrentUser(request);
  if (order.userId && user?.id !== order.userId) return Response.json({ error: "Sign in with the account that placed this order." }, { status: 403 });

  const lines = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
  const catalogue = await db.select().from(products);
  const entries = lines.flatMap((line) => {
    const product = catalogue.find((p) => p.slug === line.productSlug);
    return product && product.stock > 0 ? [{ productId: product.id, quantity: line.quantity }] : [];
  });
  if (!entries.length) return Response.json({ error: "None of those items are in stock right now." }, { status: 409 });

  const token = await resolveCartToken(request);
  if (user) await linkCartToUser(token, user.id);
  const cart = await addToCart(token, entries);
  const availableSlugs = new Set(entries.map((entry) => catalogue.find((p) => p.id === entry.productId)?.slug));
  const unavailable = lines.filter((line) => !availableSlugs.has(line.productSlug)).map((line) => line.name);
  return Response.json({ cart, cartToken: token, added: entries.length, unavailable });
}

export const POST = guardMutation(handlePOST);
