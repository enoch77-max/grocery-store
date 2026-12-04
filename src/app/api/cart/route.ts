import { addToCart, clearCart, linkCartToUser, resolveCart, resolveCartForRequest, resolveCartToken, seedBaselineIfEmpty, updateCartQuantity } from "@/lib/cart-server";
import { getCurrentUser } from "@/lib/auth";
import { readJson, schemas } from "@/lib/request-schemas";
import { guardMutation } from "@/lib/guard-mutation";

export const dynamic = "force-dynamic";
const respond = (cart: Awaited<ReturnType<typeof resolveCart>>, token: string | null) => Response.json({ cart, cartToken: token }, { headers: { "Cache-Control": "no-store" } });

export async function GET(request: Request) {
  const { cart, token } = await resolveCartForRequest(request);
  return respond(cart, token);
}
async function handlePOST(request: Request) {
  const body = await readJson(request, "cart");
  const entries = body.items ?? [{ productId: body.productId!, quantity: body.quantity }];
  const token = await resolveCartToken(request, [body.cartToken]);
  await seedBaselineIfEmpty(token, body.baseline);
  const cart = await addToCart(token, entries);
  const user = await getCurrentUser(request);
  if (user) await linkCartToUser(token, user.id);
  return respond(cart, token);
}
async function handlePATCH(request: Request) {
  const body = await readJson(request, "cart");
  if (body.productId === undefined || body.quantity === undefined) return Response.json({ error: "productId and quantity are required" }, { status: 422 });
  const token = await resolveCartToken(request, [body.cartToken]);
  await seedBaselineIfEmpty(token, body.baseline);
  return respond(await updateCartQuantity(token, body.productId, body.quantity), token);
}
async function handleDELETE(request: Request) {
  const token = await resolveCartToken(request);
  const params = new URL(request.url).searchParams;
  if (params.get("all") === "1") { await clearCart(token); return respond(await resolveCart(token), token); }
  const raw = params.get("productId");
  const productId = Number(raw);
  if (!raw || !Number.isInteger(productId) || productId < 1) return Response.json({ error: "productId is required" }, { status: 422 });
  return respond(await updateCartQuantity(token, productId, 0), token);
}
export const POST = guardMutation(handlePOST);
export const PATCH = guardMutation(handlePATCH);
export const DELETE = guardMutation(handleDELETE);
