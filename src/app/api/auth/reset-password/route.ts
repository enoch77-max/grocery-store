import { and, eq, gt, isNull } from "drizzle-orm";
import { db } from "@/db";
import { passwordResets, sessions, users } from "@/db/schema";
import { hashPassword, hashSessionToken, rateLimit, clientIp } from "@/lib/auth";
import { readJson, schemas } from "@/lib/request-schemas";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  if (!await rateLimit(`reset-password:ip:${clientIp(request)}`, 10, 60000)) return Response.json({ error: "Too many attempts — wait a minute." }, { status: 429 });
  const body = await readJson(request, "reset");
  const { token, password } = body;
  if (!await rateLimit(`reset-password:token:${token}`, 5, 60000)) return Response.json({ error: "Too many attempts — request a new link." }, { status: 429 });
  try {
    const updated = await db.transaction(async (tx) => {
      const [record] = await tx.select().from(passwordResets).where(and(eq(passwordResets.tokenHash, hashSessionToken(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date()))).limit(1).for("update");
      if (!record) return false;
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(eq(passwordResets.id, record.id));
      await tx.update(users).set({ passwordHash: hashPassword(password) }).where(eq(users.id, record.userId));
      await tx.delete(sessions).where(eq(sessions.userId, record.userId));
      await tx.update(passwordResets).set({ usedAt: new Date() }).where(and(eq(passwordResets.userId, record.userId), isNull(passwordResets.usedAt)));
      return true;
    });
    if (!updated) return Response.json({ error: "That link has expired or was already used." }, { status: 400 });
    return Response.json({ ok: true, message: "Password updated — sign in with your new password." });
  } catch {
    return Response.json({ error: "We couldn't reset the password. Please try again." }, { status: 500 });
  }
}
export const POST = guardMutation(handlePOST);
