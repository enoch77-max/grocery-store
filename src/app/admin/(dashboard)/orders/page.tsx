import { desc, inArray } from "drizzle-orm";
import { db } from "@/db";
import { orderItems, orders } from "@/db/schema";
import { OrderManager } from "@/components/admin/order-manager";
import { normaliseOrderStatus } from "@/lib/order-types";

export const dynamic = "force-dynamic";

export default async function AdminOrdersPage() {
  const rows = await db.select().from(orders).orderBy(desc(orders.createdAt)).limit(100);
  const ids = rows.map((row) => row.id);
  const lineRows = ids.length
    ? await db.select().from(orderItems).where(inArray(orderItems.orderId, ids))
    : [];
  const itemsByOrder = new Map<number, Array<{ name: string; unit: string; quantity: number; priceCents: number }>>();
  for (const line of lineRows) {
    const list = itemsByOrder.get(line.orderId) ?? [];
    list.push({ name: line.name, unit: line.unit, quantity: line.quantity, priceCents: line.priceCents });
    itemsByOrder.set(line.orderId, list);
  }

  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Orders & fulfilment</h1>
        <p className="text-[11.5px] text-ink-soft">
          Expand any order for its pick list and delivery notes, advance status, or cancel to restock.
        </p>
      </div>
      <OrderManager
        initialOrders={rows.map((order) => ({
          id: order.id,
          orderNumber: order.orderNumber,
          customerName: order.customerName,
          email: order.email,
          phone: order.phone,
          address: order.address,
          city: order.city,
          postcode: order.postcode,
          notes: order.notes,
          totalCents: order.totalCents,
          itemCount: order.itemCount,
          status: normaliseOrderStatus(order.status),
          createdAt: order.createdAt.toISOString(),
          deliverySlot: order.deliverySlot,
          paymentMethod: order.paymentMethod,
          items: itemsByOrder.get(order.id) ?? [],
        }))}
      />
    </div>
  );
}
