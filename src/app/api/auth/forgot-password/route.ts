import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { passwordResets, users } from "@/db/schema";
import { hashSessionToken, rateLimit, clientIp } from "@/lib/auth";
import { readJson, schemas } from "@/lib/request-schemas";
import { sendEmail } from "@/features/notifications/providers/email";
import { logFailure } from "@/lib/safe-log";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  const body = await readJson(request, "forgot");
  const email = body.email;
  if (!await rateLimit(`forgot:${email}:ip:${clientIp(request)}`, 5, 60000) || !await rateLimit(`forgot:${email}:account`, 5, 60000)) return Response.json({ error: "Too many attempts — please wait a minute." }, { status: 429 });
  const generic = { ok: true, message: "If that email has an account, a reset link is on its way." };
  try {
    const [user] = await db.select({ id: users.id, isActive: users.isActive }).from(users).where(eq(users.email, email)).limit(1);
    if (!user || !user.isActive) return Response.json(generic);
    const token = randomBytes(32).toString("hex");
    await db.insert(passwordResets).values({ userId: user.id, tokenHash: hashSessionToken(token), expiresAt: new Date(Date.now() + 3600000) });
    // Never return or log the raw reset token.
    if (process.env.RESEND_API_KEY) {
      const base = (process.env.NEXT_PUBLIC_SITE_URL ?? new URL(request.url).origin).replace(/\/$/, "");
      const result = await sendEmail({ to: email, subject: "Reset your Fresco password", body: `Reset your Fresco password (valid for 60 minutes):\n${base}/reset-password?token=${token}\n\nIf this wasn't you, ignore this email.` });
      if (!result.ok) logFailure("password-reset email failed", new Error(result.code));
    }
    return Response.json({ ...generic, ...(process.env.RESEND_API_KEY ? {} : { message: "If that email has an account, a reset link can be sent once email delivery is configured." }) });
  } catch {
    logFailure("password-reset request failed", new Error("request failed"));
    return Response.json(generic);
  }
}
export const POST = guardMutation(handlePOST);
