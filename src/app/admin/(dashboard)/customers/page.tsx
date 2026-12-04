import { desc, eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { orders, users } from "@/db/schema";
import { CustomerDirectory } from "@/components/admin/customer-directory";

export const dynamic = "force-dynamic";

export default async function AdminCustomersPage() {
  const rows = await db
    .select({
      id: users.id,
      name: users.name,
      email: users.email,
      role: users.role,
      marketingOptIn: users.marketingOptIn,
      createdAt: users.createdAt,
      orderCount: sql<number>`count(${orders.id}) filter (where ${orders.status} <> 'cancelled')::int`,
      lifetimeCents: sql<number>`coalesce(sum(${orders.totalCents}) filter (where ${orders.status} <> 'cancelled'),0)::int`,
    })
    .from(users)
    .leftJoin(orders, eq(orders.userId, users.id))
    .where(eq(users.isActive, true))
    .groupBy(users.id)
    .orderBy(desc(users.createdAt))
    .limit(200);

  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Customers</h1>
        <p className="text-[11.5px] text-ink-soft">
          {rows.length} active accounts · net lifetime spend, marketing consent and CSV export.
        </p>
      </div>
      <CustomerDirectory
        rows={rows.map((row) => ({
          ...row,
          createdAt: row.createdAt.toISOString(),
        }))}
      />
    </div>
  );
}
