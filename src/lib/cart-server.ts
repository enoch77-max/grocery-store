import { cookies } from "next/headers";
import { and, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { cartItems, carts } from "@/db/schema";
import { getCategories, getCoupons, getProducts } from "@/lib/store";
import { DELIVERY_FEE_CENTS, FREE_DELIVERY_THRESHOLD_CENTS, formatMoney } from "@/lib/format";
import { getStoreSettings } from "@/lib/admin";
import { buildUpsells, computeCoupon, emptyState } from "@/lib/cart-pricing";
import type { CartLine, CartState, CartUpsell, Coupon, Product } from "@/lib/types";

import {
  CART_COOKIE,
  CART_HEADER,
  MAX_QTY,
  ensureCart,
  findCart,
  getCartCandidates,
  getOrCreateCartToken,
  readCartToken,
  writeCartCookie,
} from "@/lib/cart-identity";

// Re-exported so existing route imports keep working.
export { CART_COOKIE, CART_HEADER, getCartCandidates, getOrCreateCartToken, readCartToken };
async function cartScore(token: string) {
  const cart = await findCart(token).catch(() => null);
  if (!cart) return { token, cart: null, units: 0, updated: 0 };
  const rows = await db
    .select()
    .from(cartItems)
    .where(eq(cartItems.cartId, cart.id))
    .catch(() => []);
  return {
    token,
    cart,
    units: rows.reduce((sum, row) => sum + row.quantity, 0),
    updated: cart.updatedAt ? new Date(cart.updatedAt).getTime() : 0,
  };
}

/**
 * Resolves the cart for a browser holding one or more candidate tokens and
 * returns the token that should be used from now on. A non-empty cart always
 * wins over an empty one; ties break on most recently updated.
 */
async function mergeCartInto(targetId: number, sourceId: number) {
  if (targetId === sourceId) return;
  const [source] = await db.select({ couponCode: carts.couponCode }).from(carts).where(eq(carts.id, sourceId)).limit(1);
  if (source?.couponCode) await db.update(carts).set({ couponCode: source.couponCode }).where(and(eq(carts.id, targetId), isNull(carts.couponCode)));
  await db.execute(sql`with removed as (delete from cart_items where cart_id = ${sourceId} returning product_id, quantity) insert into cart_items (cart_id, product_id, quantity) select ${targetId}, product_id, quantity from removed on conflict (cart_id, product_id) do update set quantity = least(cart_items.quantity + excluded.quantity, ${MAX_QTY})`);
  await db.execute(sql`delete from carts where id = ${sourceId} and not exists (select 1 from cart_items where cart_id = ${sourceId})`);
}
export async function resolveCartForRequest(request?: Request, couponError: string | null = null, extra: unknown[] = []) {
  const candidates = await getCartCandidates(request, extra);
  if (!candidates.length) return { cart: await resolveCart(null, couponError), token: null as string | null };
  const scored = await Promise.all(candidates.map((t) => cartScore(t)));
  scored.sort((a,b) => b.units - a.units || b.updated - a.updated);
  const winner = scored[0]; const target = winner.cart ?? await ensureCart(winner.token);
  for (const other of scored.slice(1)) if (other.cart) await mergeCartInto(target.id, other.cart.id);
  await writeCartCookie(winner.token);
  return { cart: await resolveCart(winner.token, couponError), token: winner.token };
}
export async function resolveCartToken(request?: Request, extra: unknown[] = []): Promise<string> {
  const { token } = await resolveCartForRequest(request, null, extra); return token ?? getOrCreateCartToken(request, extra);
}
export async function seedBaselineIfEmpty(token: string, baseline?: Array<{ productId?: unknown; quantity?: unknown }>) {
  if (!Array.isArray(baseline) || !baseline.length) return;
  const cart = await ensureCart(token);
  const e = await db.select({ id: cartItems.id }).from(cartItems).where(eq(cartItems.cartId, cart.id)).limit(1); if (e.length) return;
  const products = await getProducts();
  for (const raw of baseline) { const id = Number(raw?.productId); const q = Number(raw?.quantity ?? 1); const p = products.find((p) => p.id === id); if (!p || !Number.isFinite(q) || q <= 0) continue; const n = Math.max(1, Math.min(MAX_QTY, Math.round(q), Math.max(1,p.stock))); await db.insert(cartItems).values({ cartId: cart.id, productId: id, quantity: n }).onConflictDoUpdate({ target: [cartItems.cartId, cartItems.productId], set: { quantity: n } }); }
}
export async function resolveCart(
  token: string | null,
  couponError: string | null = null,
): Promise<CartState> {
  const products = await getProducts();

  const pricing = await getStoreSettings();
  const freeThreshold = pricing.freeDeliveryThresholdCents ?? FREE_DELIVERY_THRESHOLD_CENTS;
  if (!token) return emptyState(products, couponError, freeThreshold);

  try {
    const cart = await findCart(token);
    if (!cart) return emptyState(products, couponError, freeThreshold);

    const [categories, itemRows] = await Promise.all([
      getCategories(),
      db.select().from(cartItems).where(eq(cartItems.cartId, cart.id)),
    ]);

    const categoryNames = new Map(categories.map((category) => [category.slug, category.name]));
    const productMap = new Map(products.map((product) => [product.id, product]));

    const lines: CartLine[] = itemRows
      .map((row) => {
        const product = productMap.get(row.productId);
        if (!product) return null;
        const compare =
          product.compareAtCents && product.compareAtCents > product.priceCents
            ? product.compareAtCents
            : null;
        return {
          id: row.id,
          productId: product.id,
          slug: product.slug,
          name: product.name,
          brand: product.brand,
          unit: product.unit,
          imageUrl: product.imageUrl,
          priceCents: product.priceCents,
          compareAtCents: compare,
          quantity: row.quantity,
          stock: product.stock,
          categorySlug: product.categorySlug,
          lineTotalCents: product.priceCents * row.quantity,
          lineSavingsCents: compare ? (compare - product.priceCents) * row.quantity : 0,
        } satisfies CartLine;
      })
      .filter((line): line is CartLine => Boolean(line));

    const subtotalCents = lines.reduce((sum, line) => sum + line.lineTotalCents, 0);
    const itemCount = lines.reduce((sum, line) => sum + line.quantity, 0);
    const compareTotalCents = lines.reduce(
      (sum, line) => sum + (line.compareAtCents ?? line.priceCents) * line.quantity,
      0,
    );
    // Delivery pricing is owner-controlled (see /admin/settings).
    const deliveryFee = pricing.deliveryFeeCents ?? DELIVERY_FEE_CENTS;
    const baseDelivery = subtotalCents >= freeThreshold || subtotalCents === 0 ? 0 : deliveryFee;

    let coupon: Coupon | null = null;
    let effectiveCouponError = couponError;
    if (cart.couponCode) {
      const coupons = await getCoupons();
      const found =
        coupons.find((item) => item.code.toUpperCase() === cart.couponCode?.toUpperCase()) ?? null;
      if (!found) {
        effectiveCouponError = "That code is no longer available";
        await db.update(carts).set({ couponCode: null }).where(eq(carts.id, cart.id));
      } else if (subtotalCents >= found.minSubtotalCents) {
        if (found.kind === "delivery" && baseDelivery === 0) {
          // Delivery is already free — keep the saved code for a smaller shop
          // instead of pretending it saved money.
          effectiveCouponError = `${found.code} is saved to your cart — delivery is already free on this order.`;
        } else {
          coupon = found;
        }
      } else if (subtotalCents > 0) {
        effectiveCouponError = `Add ${formatMoney(
          found.minSubtotalCents - subtotalCents,
        )} more to unlock ${found.code} — it's saved to your cart.`;
      }
    }

    const { discountCents, deliveryOverride } = computeCoupon(coupon, subtotalCents, baseDelivery);
    const deliveryCents = deliveryOverride !== null ? deliveryOverride : baseDelivery;
    const discountLabel =
      coupon?.kind === "percent"
        ? `${coupon.percentOff}% off`
        : coupon?.kind === "delivery"
          ? "Free delivery"
          : coupon?.valueCents
            ? `${formatMoney(coupon.valueCents)} off`
            : "";

    return {
      lines,
      itemCount,
      distinctCount: lines.length,
      subtotalCents,
      savingsCents: compareTotalCents - subtotalCents,
      discountCents,
      deliveryCents,
      totalCents: Math.max(0, subtotalCents - discountCents + deliveryCents),
      compareTotalCents,
      coupon: coupon
        ? { code: coupon.code, description: coupon.description, discountCents, label: discountLabel }
        : null,
      couponError: effectiveCouponError,
      freeDeliveryThresholdCents: freeThreshold,
      freeDeliveryRemainingCents: Math.max(0, freeThreshold - subtotalCents),
      upsells: buildUpsells(lines, products, categoryNames),
    };
  } catch (error) {
    console.error("resolveCart failed", error);
    return emptyState(products, couponError, freeThreshold);
  }
}

export async function getCart(request?: Request) {
  return resolveCart(await readCartToken(request));
}

export async function addToCart(token: string, entries: Array<{ productId: number; quantity: number }>) {
  const products = await getProducts();
  const valid = entries.filter((entry) => {
    const product = Number.isFinite(entry.productId)
      ? products.find((candidate) => candidate.id === entry.productId)
      : undefined;
    return Boolean(product && product.stock > 0);
  });
  if (!valid.length) return resolveCart(token);

  const cart = await ensureCart(token);
  for (const entry of valid) {
    const product = products.find((candidate) => candidate.id === entry.productId)!;
    const maxAllowed = Math.min(MAX_QTY, product.stock);
    const quantity = Math.max(1, Math.min(maxAllowed, Math.round(entry.quantity || 1)));
    await db
      .insert(cartItems)
      .values({ cartId: cart.id, productId: entry.productId, quantity })
      .onConflictDoUpdate({
        target: [cartItems.cartId, cartItems.productId],
        set: { quantity: sql`least(${cartItems.quantity} + ${quantity}, ${maxAllowed})` },
      });
  }
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, cart.id));
  return resolveCart(token);
}

export async function updateCartQuantity(token: string, productId: number, quantity: number) {
  if (quantity <= 0) {
    const c = await findCart(token);
    if (!c) return resolveCart(token);
    await db.delete(cartItems).where(and(eq(cartItems.cartId, c.id), eq(cartItems.productId, productId)));
    await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, c.id));
    return resolveCart(token);
  }
  const p = (await getProducts()).find((item) => item.id === productId);
  if (!p || p.stock <= 0) return resolveCart(token);
  const c = await ensureCart(token);
  const n = Math.max(1, Math.min(MAX_QTY, Math.round(quantity), p.stock));
  await db
    .insert(cartItems)
    .values({ cartId: c.id, productId, quantity: n })
    .onConflictDoUpdate({ target: [cartItems.cartId, cartItems.productId], set: { quantity: n } });
  await db.update(carts).set({ updatedAt: new Date() }).where(eq(carts.id, c.id));
  return resolveCart(token);
}
export async function removeFromCart(token: string, productId: number) {
  return updateCartQuantity(token, productId, 0);
}

export async function clearCart(token: string) {
  const cart = await findCart(token);
  if (!cart) return;
  await db.delete(cartItems).where(eq(cartItems.cartId, cart.id));
  await db.update(carts).set({ couponCode: null }).where(eq(carts.id, cart.id));
}

export async function linkCartToUser(token: string, userId: number) {
  try {
    const cart = await findCart(token);
    if (!cart) return;
    await db.update(carts).set({ userId }).where(eq(carts.id, cart.id));
  } catch (error) {
    console.error("linkCartToUser failed", error);
  }
}

export async function setCartCoupon(token: string, rawCode: string) {
  const code = rawCode.trim().toUpperCase();
  const coupons = await getCoupons();
  const coupon = coupons.find((item) => item.code.toUpperCase() === code);
  if (!coupon) return resolveCart(token, "That code isn't valid — check the spelling and try again");

  // Save the code even before the minimum spend is met, so it applies
  // automatically the moment the cart qualifies.
  const cart = await ensureCart(token);
  await db.update(carts).set({ couponCode: coupon.code }).where(eq(carts.id, cart.id));
  return resolveCart(token);
}

export async function clearCartCoupon(token: string) {
  const cart = await findCart(token);
  if (!cart) return resolveCart(token);
  await db.update(carts).set({ couponCode: null }).where(eq(carts.id, cart.id));
  return resolveCart(token);
}
