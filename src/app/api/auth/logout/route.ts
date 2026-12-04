import { destroySession, getSessionToken } from "@/lib/auth";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";

async function handlePOST(request: Request) {
  const token = await getSessionToken(request);
  await destroySession(token ?? null);
  return Response.json({ ok: true });
}

export const POST = guardMutation(handlePOST);
