import { and, eq, ne } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser, rateLimit, clientIp } from "@/lib/auth";
import { readJson, schemas, type InputFor } from "@/lib/request-schemas";
import { publicUser } from "@/lib/public-id";
import { guardMutation } from "@/lib/guard-mutation";
import { logFailure } from "@/lib/safe-log";

export const dynamic = "force-dynamic";
const fields = { id: users.id, publicId: users.publicId, name: users.name, email: users.email, phone: users.phone, role: users.role, marketingOptIn: users.marketingOptIn, orderUpdatesEmail: users.orderUpdatesEmail, orderUpdatesSms: users.orderUpdatesSms, notifyEmail: users.notifyEmail, notifyWhatsapp: users.notifyWhatsapp, whatsappNumber: users.whatsappNumber, createdAt: users.createdAt };

export async function GET(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: "Please sign in" }, { status: 401 });
  const [row] = await db.select(fields).from(users).where(eq(users.id, user.id)).limit(1);
  return Response.json({ user: row ? publicUser(row) : null });
}
async function handlePATCH(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ error: "Please sign in" }, { status: 401 });
  const body = await readJson(request, "account");
  if (!await rateLimit(`account-update:${user.id}:ip:${clientIp(request)}`, 30, 60000)) return Response.json({ error: "Slow down and try again." }, { status: 429 });
  try {
    if (body.email) {
      const [clash] = await db.select({ id: users.id }).from(users).where(and(eq(users.email, body.email), ne(users.id, user.id))).limit(1);
      if (clash) return Response.json({ error: "That email is already in use", field: "email" }, { status: 409 });
    }
    const [row] = await db.update(users).set({ ...body, email: body.email ?? user.email }).where(eq(users.id, user.id)).returning(fields);
    return Response.json({ user: publicUser(row) });
  } catch {
    logFailure("profile update failed", new Error("request failed"));
    return Response.json({ error: "We couldn't save your details." }, { status: 500 });
  }
}
export const PATCH = guardMutation(handlePATCH);
