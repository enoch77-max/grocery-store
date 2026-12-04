import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { claimGuestOrders, createSession, hashPassword, rateLimit, clientIp } from "@/lib/auth";
import { resolveCartToken, linkCartToUser } from "@/lib/cart-server";
import { readJson, schemas } from "@/lib/request-schemas";
import { publicUser } from "@/lib/public-id";
import { logFailure } from "@/lib/safe-log";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  const body = await readJson(request, "register");
  const { name, email, password } = body;
  const phone = (body.phone ?? "").trim().slice(0, 30);
  if (!await rateLimit(`register:${email}:ip:${clientIp(request)}`, 6, 60000) || !await rateLimit(`register:${email}:account`, 6, 60000)) return Response.json({ error: "Too many attempts — please wait a minute." }, { status: 429 });
  try {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) return Response.json({ error: "An account with that email already exists. Please sign in.", field: "email" }, { status: 409 });
    const [created] = await db.insert(users).values({ name, email, phone, passwordHash: hashPassword(password), marketingOptIn: body.marketingOptIn ?? true }).returning();
    await claimGuestOrders(created.id, email);
    const cartToken = await resolveCartToken(request);
    await linkCartToUser(cartToken, created.id);
    const token = await createSession(created.id, request.headers.get("user-agent") ?? "", request);
    return Response.json({ user: publicUser(created), token });
  } catch {
    logFailure("register failed", new Error("request failed"));
    return Response.json({ error: "We couldn't create your account. Please try again." }, { status: 500 });
  }
}
export const POST = guardMutation(handlePOST);
