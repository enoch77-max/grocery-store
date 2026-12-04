import { getCurrentUser } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const user = await getCurrentUser(request);
  if (!user) return Response.json({ user: null }, { headers: { "Cache-Control": "no-store" } });
  // Expose the random public ID, never the sequential internal key (audit 4.2).
  const { id: _internalId, ...rest } = user;
  return Response.json({ user: { ...rest, id: user.publicId } }, { headers: { "Cache-Control": "no-store" } });
}
