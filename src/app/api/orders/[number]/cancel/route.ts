import { and, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: "Please sign in" }, { status: 401 });

  try {
    const outcome = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(orders)
        .where(and(eq(orders.orderNumber, number), eq(orders.userId, user.id)))
        .limit(1);
      const order = rows[0];
      if (!order) return { status: 404, error: "Order not found" as const };
      if (order.status === "cancelled") {
        return { status: 409, error: "This order is already cancelled" as const };
      }
      if (order.status !== "confirmed" && order.status !== "packing") {
        return {
          status: 409,
          error: "This order is already on its way — contact us and we'll refund any issue instead." as const,
        };
      }

      const updated = await tx
        .update(orders)
        .set({ status: "cancelled", cancelledAt: new Date() })
        .where(and(eq(orders.id, order.id), sql`${orders.status} in ('confirmed','packing')`))
        .returning({ id: orders.id });

      if (!updated.length) {
        return { status: 409, error: "This order can no longer be cancelled" as const };
      }

      // Return unshipped stock back to the shelf immediately.
      const lines = await tx.select().from(orderItems).where(eq(orderItems.orderId, order.id));
      for (const line of lines) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${line.quantity}` })
          .where(eq(products.slug, line.productSlug));
      }
      return { status: 200 as const };
    });

    if (outcome.status !== 200) {
      return Response.json({ error: outcome.error }, { status: outcome.status });
    }
    return Response.json({ ok: true, status: "cancelled" });
  } catch (error) {
    console.error("cancel order failed", error instanceof Error ? error.name : "UnknownError");
    return Response.json({ error: "We couldn't cancel that order. Please try again." }, { status: 500 });
  }
}

export const POST = guardMutation(handlePOST);
