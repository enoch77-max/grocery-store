import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { claimGuestOrders, clientKey, createSession, rateLimit } from "@/lib/auth";
import { resolveCartToken, linkCartToUser } from "@/lib/cart-server";
import { ensureDemoAccount } from "@/lib/demo-account";
import { persistDemoIdentity, resolveDemoAccount } from "@/lib/demo";
import { ensureConfiguredAccounts } from "@/lib/configured-accounts";
import { demoDataEnabled } from "@/lib/seed";
import { publicUser } from "@/lib/public-id";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  if (!demoDataEnabled(request)) return Response.json({ error: "Demo sign-in is disabled on this store." }, { status: 404 });
  if (!await rateLimit(clientKey(request, "demo-login"), 30, 60000)) return Response.json({ error: "Give it a minute and try again." }, { status: 429 });
  const account = await resolveDemoAccount();
  try {
    await ensureConfiguredAccounts();
    await persistDemoIdentity(account);
    const id = await ensureDemoAccount();
    if (!id) return Response.json({ error: "Demo account unavailable" }, { status: 503 });
    const [user] = await db.select().from(users).where(eq(users.id, id)).limit(1);
    if (!user || user.email !== account.email || !user.isActive) return Response.json({ error: "Please use the email and password fields." }, { status: 503 });
    await claimGuestOrders(user.id, user.email);
    const cartToken = await resolveCartToken(request);
    await linkCartToUser(cartToken, user.id);
    const token = await createSession(user.id, request.headers.get("user-agent") ?? "", request);
    return Response.json({ user: publicUser(user), token, demo: account.email });
  } catch {
    return Response.json({ error: "We couldn't start the demo session." }, { status: 500 });
  }
}
export const POST = guardMutation(handlePOST);
