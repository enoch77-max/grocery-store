import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { claimGuestOrders, createSession, rateLimit, verifyPassword, clientIp } from "@/lib/auth";
import { resolveCartToken, linkCartToUser } from "@/lib/cart-server";
import { ensureConfiguredAccounts } from "@/lib/configured-accounts";
import { ensureDemoAccount } from "@/lib/demo-account";
import { resolveDemoAccount } from "@/lib/demo";
import { demoDataEnabled } from "@/lib/seed";
import { readJson, schemas } from "@/lib/request-schemas";
import { publicUser } from "@/lib/public-id";
import { logFailure } from "@/lib/safe-log";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  const body = await readJson(request, "login");
  const { email, password } = body;
  const ip = clientIp(request);
  if (!await rateLimit(`login:${email}:ip:${ip}`, 60, 60000) || !await rateLimit(`login:${email}:account`, 10, 60000)) {
    return Response.json({ error: "Too many attempts — please wait a minute." }, { status: 429 });
  }
  try {
    await ensureConfiguredAccounts();
    const demo = await resolveDemoAccount();
    if (email === demo.email) {
      if (!demoDataEnabled(request)) return Response.json({ error: "This account is closed.", code: "ACCOUNT_CLOSED" }, { status: 403 });
      await ensureDemoAccount();
    }
    const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
    if (!user || !verifyPassword(password, user.passwordHash)) return Response.json({ error: "That email and password don't match our records." }, { status: 401 });
    if (!user.isActive) return Response.json({ error: "This account has been closed.", code: "ACCOUNT_CLOSED" }, { status: 403 });
    await claimGuestOrders(user.id, user.email);
    const cartToken = await resolveCartToken(request);
    await linkCartToUser(cartToken, user.id);
    const token = await createSession(user.id, request.headers.get("user-agent") ?? "", request);
    return Response.json({ user: publicUser(user), token });
  } catch {
    logFailure("login failed", new Error("request failed"));
    return Response.json({ error: "We couldn't sign you in. Please try again." }, { status: 500 });
  }
}
export const POST = guardMutation(handlePOST);
