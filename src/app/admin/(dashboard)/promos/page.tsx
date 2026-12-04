import { asc } from "drizzle-orm";
import { db } from "@/db";
import { coupons } from "@/db/schema";
import { PromoManager } from "@/components/admin/promo-manager";

export const dynamic = "force-dynamic";

export default async function AdminPromosPage() {
  const rows = await db.select().from(coupons).orderBy(asc(coupons.id));
  return (
    <div className="space-y-3">
      <div>
        <h1 className="font-display text-[22px] font-semibold tracking-tight">Promos & coupons</h1>
        <p className="text-[11.5px] text-ink-soft">
          Launch holiday codes, pause expired promos, or adjust minimum spend without a deploy.
        </p>
      </div>
      <PromoManager initialPromos={rows} />
    </div>
  );
}
