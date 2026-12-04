import { eq } from "drizzle-orm";
import { db } from "@/db";
import { addresses, savedItems, sessions, users, orders, paymentMethods, recurringLists } from "@/db/schema";
import { getCurrentUser, verifyPassword, rateLimit, clientIp } from "@/lib/auth";
import { readJson, schemas, type InputFor } from "@/lib/request-schemas";
import { invalidateConfiguredAccounts } from "@/lib/configured-accounts";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: "Please sign in" }, { status: 401 });
  const body = await readJson(request, "deleteAccount");
  if (body.confirm !== "DELETE") return Response.json({ error: "Type DELETE to confirm", field: "confirm" }, { status: 422 });
  if (!await rateLimit(`account-delete:${user.id}:ip:${clientIp(request)}`, 5, 60000)) return Response.json({ error: "Wait a minute and try again." }, { status: 429 });
  const [record] = await db.select().from(users).where(eq(users.id, user.id)).limit(1);
  if (!record || !verifyPassword(body.password, record.passwordHash)) return Response.json({ error: "That password is not correct", field: "password" }, { status: 401 });
  try {
    await db.transaction(async (tx) => {
      await tx.delete(addresses).where(eq(addresses.userId, user.id));
      await tx.delete(savedItems).where(eq(savedItems.userId, user.id));
      await tx.delete(sessions).where(eq(sessions.userId, user.id));
      await tx.delete(paymentMethods).where(eq(paymentMethods.userId, user.id));
      await tx.update(recurringLists).set({ status: "cancelled", name: "Deleted list" }).where(eq(recurringLists.userId, user.id));
      await tx.update(orders).set({ customerName: "Deleted customer", email: `deleted-${user.id}@invalid`, phone: "", address: "", city: "", postcode: "", notes: "" }).where(eq(orders.userId, user.id));
      await tx.update(users).set({ isActive: false, name: "Deleted customer", email: `deleted-${user.id}@invalid`, phone: "", passwordHash: "deleted", marketingOptIn: false, orderUpdatesEmail: false, orderUpdatesSms: false, notifyEmail: false, notifyWhatsapp: false }).where(eq(users.id, user.id));
    });
    invalidateConfiguredAccounts();
    return Response.json({ ok: true, message: "Your account and personal data have been deleted." });
  } catch {
    return Response.json({ error: "We couldn't delete the account. Please contact support." }, { status: 500 });
  }
}
export const POST = guardMutation(handlePOST);
