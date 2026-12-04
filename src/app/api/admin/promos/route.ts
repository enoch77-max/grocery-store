import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { coupons } from "@/db/schema";
import { audit, withAdmin } from "@/lib/admin";
import { HttpError } from "@/lib/api-errors";
import { readJson } from "@/lib/request-schemas";

export const dynamic = "force-dynamic";

export const GET = withAdmin(async () => {
  const rows = await db.select().from(coupons).orderBy(asc(coupons.id));
  return { promos: rows };
});

export const POST = withAdmin(async (admin, request) => {
  const body = await readJson<{
    code: string;
    description: string;
    kind: "percent" | "fixed" | "delivery";
    percentOff?: number | null;
    valueCents?: number | null;
    minSubtotalCents: number;
    active?: boolean;
  }>(request, "promo");

  const code = body.code.toUpperCase();
  if (body.kind === "percent" && (!body.percentOff || body.percentOff < 1 || body.percentOff > 80)) {
    throw new HttpError(400, "Percentage promos need a discount between 1% and 80%.");
  }
  if (body.kind === "fixed" && (!body.valueCents || body.valueCents < 100)) {
    throw new HttpError(400, "Fixed promos need a discount of at least $1.00.");
  }

  const [existing] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (existing) throw new HttpError(409, `Promo code ${code} already exists.`);

  const [promo] = await db
    .insert(coupons)
    .values({
      code,
      description: body.description,
      kind: body.kind,
      percentOff: body.kind === "percent" ? (body.percentOff ?? null) : null,
      valueCents: body.kind === "fixed" ? (body.valueCents ?? null) : null,
      minSubtotalCents: body.minSubtotalCents,
      active: body.active ?? true,
    })
    .returning();

  await audit(admin, "promo.create", "coupon", code, body.description);
  return { promo };
});

export const PATCH = withAdmin(async (admin, request) => {
  const body = await readJson<{
    id: number;
    active?: boolean;
    description?: string;
    minSubtotalCents?: number;
  }>(request, "promoPatch");

  const [existing] = await db.select().from(coupons).where(eq(coupons.id, body.id)).limit(1);
  if (!existing) throw new HttpError(404, "Promo code not found");

  const patch: Partial<typeof coupons.$inferInsert> = {};
  if (body.active !== undefined) patch.active = body.active;
  if (body.description !== undefined) patch.description = body.description;
  if (body.minSubtotalCents !== undefined) patch.minSubtotalCents = body.minSubtotalCents;
  if (!Object.keys(patch).length) throw new HttpError(400, "Nothing to update");

  const [promo] = await db.update(coupons).set(patch).where(eq(coupons.id, existing.id)).returning();
  await audit(admin, "promo.update", "coupon", existing.code, JSON.stringify(patch));
  return { promo };
});

export const DELETE = withAdmin(async (admin, request) => {
  const id = Number(new URL(request.url).searchParams.get("id"));
  if (!Number.isInteger(id) || id < 1) throw new HttpError(400, "Promo id is required");

  const [deleted] = await db.delete(coupons).where(eq(coupons.id, id)).returning();
  if (!deleted) throw new HttpError(404, "Promo code not found");
  await audit(admin, "promo.delete", "coupon", deleted.code, deleted.description);
  return { deletedId: deleted.id };
});
