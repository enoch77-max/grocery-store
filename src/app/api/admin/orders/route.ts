import { desc, eq, inArray, sql } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders, products } from "@/db/schema";
import { audit, withAdmin } from "@/lib/admin";
import { normaliseOrderStatus } from "@/lib/order-types";
import { HttpError } from "@/lib/api-errors";

export const dynamic = "force-dynamic";
const FLOW = ["confirmed", "packing", "on_the_way", "delivered"] as const;
const ALIASES: Record<string, string[]> = { packing: ["packing", "packed"], on_the_way: ["on_the_way", "out-for-delivery"] };

export const GET = withAdmin(async (_admin, request) => {
  const status = new URL(request.url).searchParams.get("status");
  const rows =
    status && status !== "all"
      ? await db
          .select()
          .from(orders)
          .where(inArray(orders.status, ALIASES[status] ?? [status]))
          .orderBy(desc(orders.createdAt))
          .limit(100)
      : await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
  // Rows written by older builds can still carry `packed` / `out-for-delivery`.
  // Normalise here so the dashboard and the customer tracker share one vocabulary.
  return { orders: rows.map((row) => ({ ...row, status: normaliseOrderStatus(row.status) })), flow: FLOW };
});

export const PATCH = withAdmin(async (admin, request) => {
  const body = (await request.json().catch(() => ({}))) as { orderNumber?: string; status?: string };
  const status = String(body.status ?? "");
  if (![...FLOW, "cancelled"].includes(status as (typeof FLOW)[number] | "cancelled")) {
    throw new HttpError(400, "Unknown order status");
  }
  const [existing] = await db
    .select()
    .from(orders)
    .where(eq(orders.orderNumber, String(body.orderNumber ?? "")))
    .limit(1);
  if (!existing) throw new HttpError(404, "Order not found");
  if (existing.status === "cancelled" && status !== "cancelled") {
    throw new HttpError(400, "A cancelled order cannot be reactivated");
  }

  const order = await db.transaction(async (tx) => {
    const [updated] = await tx
      .update(orders)
      .set({ status, cancelledAt: status === "cancelled" ? new Date() : existing.cancelledAt })
      .where(eq(orders.id, existing.id))
      .returning();

    // Restore stock when cancelling an order that hasn't left the store.
    if (
      status === "cancelled" &&
      existing.status !== "cancelled" &&
      existing.status !== "delivered"
    ) {
      const lines = await tx.select().from(orderItems).where(eq(orderItems.orderId, existing.id));
      for (const line of lines) {
        await tx
          .update(products)
          .set({ stock: sql`${products.stock} + ${line.quantity}` })
          .where(eq(products.slug, line.productSlug));
      }
    }
    return updated;
  });

  await audit(admin, "order.status", "order", existing.orderNumber, `${existing.status} → ${status}`);
  return { order: { ...order, status: normaliseOrderStatus(order.status) } };
});
