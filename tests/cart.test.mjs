import { test } from "node:test";
import { assert, json } from "./http.mjs";

/**
 * Cart tests pick products by position in a search result. Other suites (the
 * recurring-orders tests) deliberately zero out real catalogue stock, and a
 * quantity above stock is clamped by design — so only genuinely stocked products
 * are used here, keeping these tests independent of whatever ran before them.
 */
const inStock = (list) => list.filter((product) => product.stock >= 5);

const token = `test-cart-${Date.now()}`;
const headers = { "x-cart-token": token };

test("empty cart is well formed", async () => {
  const { status, body } = await json("/api/cart", { headers });
  assert(status === 200, `status ${status}`);
  assert(body.cart.itemCount === 0, "expected empty cart");
  assert(typeof body.cart.freeDeliveryThresholdCents === "number", "missing threshold");
});

test("adding a product updates totals", async () => {
  const products = await json("/api/search?q=milk");
  const product = products.body.products[0];
  const { body } = await json("/api/cart", {
    method: "POST",
    headers,
    body: JSON.stringify({ productId: product.id, quantity: 2 }),
  });
  assert(body.cart.itemCount === 2, `itemCount ${body.cart.itemCount}`);
  assert(body.cart.subtotalCents === product.priceCents * 2, "subtotal mismatch");
});

test("quantity updates and removals work", async () => {
  const products = await json("/api/search?q=milk");
  const product = products.body.products[0];
  const updated = await json("/api/cart", {
    method: "PATCH",
    headers,
    body: JSON.stringify({ productId: product.id, quantity: 3 }),
  });
  assert(updated.body.cart.itemCount === 3, `itemCount ${updated.body.cart.itemCount}`);
  const removed = await json(`/api/cart?productId=${product.id}`, { method: "DELETE", headers });
  assert(removed.body.cart.itemCount === 0, "product not removed");
});

test("invalid coupon is reported, not applied", async () => {
  const { body } = await json("/api/cart/coupon", {
    method: "POST",
    headers,
    body: JSON.stringify({ code: "NOTAREALCODE" }),
  });
  assert(body.cart.coupon === null, "invalid coupon applied");
});

/*
 * Regression: adding a second product used to wipe the first. Two mechanisms
 * caused it — concurrent first-ever writes minting separate carts, and
 * cookie/localStorage token drift where the write landed in a different cart
 * than the one displayed. Both are now impossible: writes serialise on the
 * client and the server merges every candidate cart into one.
 */
test("adding several products keeps every earlier line", async () => {
  const unique = `multi-${Date.now()}`;
  const headers = { "x-cart-token": unique };
  const catalogue = await json("/api/search?q=a");
  const [first, second, third] = inStock(catalogue.body.products).slice(0, 3);

  for (const product of [first, second, third]) {
    await json("/api/cart", {
      method: "POST",
      headers,
      body: JSON.stringify({ productId: product.id, quantity: 1 }),
    });
  }

  const { body } = await json("/api/cart", { headers });
  const ids = body.cart.lines.map((line) => line.productId).sort((a, b) => a - b);
  const expected = [first.id, second.id, third.id].sort((a, b) => a - b);
  assert(JSON.stringify(ids) === JSON.stringify(expected), `lines ${JSON.stringify(ids)}`);
  assert(body.cart.itemCount === 3, `itemCount ${body.cart.itemCount}`);
});

test("drifted cookie and header tokens merge instead of dropping a cart", async () => {
  const catalogue = await json("/api/search?q=a");
  const [kept, added] = inStock(catalogue.body.products).slice(3, 5);

  // A cart that already holds one line, identified by the httpOnly cookie.
  const seededToken = `drift-cookie-${Date.now()}`;
  const seeded = await json("/api/cart", {
    method: "POST",
    headers: { "x-cart-token": seededToken },
    body: JSON.stringify({ productId: kept.id }),
  });
  assert(seeded.body.cart.itemCount === 1, "seed failed");

  // The browser also holds a newer, empty token in localStorage. Adding through
  // it must not orphan the cookie cart.
  const staleToken = `drift-header-${Date.now()}`;
  const { body } = await json("/api/cart", {
    method: "POST",
    headers: { "x-cart-token": staleToken, cookie: `fresco_cart=${seededToken}` },
    body: JSON.stringify({ productId: added.id }),
  });

  const ids = body.cart.lines.map((line) => line.productId).sort((a, b) => a - b);
  const expected = [kept.id, added.id].sort((a, b) => a - b);
  assert(JSON.stringify(ids) === JSON.stringify(expected), `merged lines ${JSON.stringify(ids)}`);
  assert(body.cartToken === seededToken, "did not keep the stocked cart's token");

  // The returned token must be the one holding everything.
  const followUp = await json("/api/cart", { headers: { "x-cart-token": body.cartToken } });
  assert(followUp.body.cart.itemCount === 2, `itemCount after adopt ${followUp.body.cart.itemCount}`);
});

test("cart keeps every product when custom x-* headers and cookies are stripped by a preview proxy", async () => {
  const clientToken = `iframe-proxy-${Date.now()}`;
  const catalogue = await json("/api/search?q=a");
  const [first, second, third] = inStock(catalogue.body.products).slice(5, 8);

  // Zero x-cart-token headers and zero Cookie headers on every request:
  for (const product of [first, second, third]) {
    const res = await json(`/api/cart?cartToken=${encodeURIComponent(clientToken)}`, {
      method: "POST",
      body: JSON.stringify({ productId: product.id, quantity: 1, cartToken: clientToken }),
    });
    assert(res.status === 200, `POST status ${res.status}`);
    assert(res.body.cartToken === clientToken, `token changed to ${res.body.cartToken}`);
  }

  // Quantity update via PATCH without custom headers or cookies:
  const patched = await json(`/api/cart?cartToken=${encodeURIComponent(clientToken)}`, {
    method: "PATCH",
    body: JSON.stringify({ productId: first.id, quantity: 2, cartToken: clientToken }),
  });
  assert(patched.body.cart.itemCount === 4, `patched itemCount ${patched.body.cart.itemCount}`);

  // Passive GET (focus/visibility revalidation) without custom headers or cookies:
  const fetched = await json(`/api/cart?cartToken=${encodeURIComponent(clientToken)}`);
  assert(fetched.body.cart.distinctCount === 3, `distinctCount ${fetched.body.cart.distinctCount}`);
  assert(fetched.body.cart.itemCount === 4, `fetched itemCount ${fetched.body.cart.itemCount}`);

  // Single-item DELETE without custom headers or cookies:
  const afterDelete = await json(
    `/api/cart?productId=${second.id}&cartToken=${encodeURIComponent(clientToken)}`,
    { method: "DELETE" },
  );
  assert(afterDelete.body.cart.distinctCount === 2, `afterDelete distinctCount ${afterDelete.body.cart.distinctCount}`);
});

test("baseline self-heals prior cart lines if a cart row is ever reset mid-session", async () => {
  const freshToken = `baseline-heal-${Date.now()}`;
  const catalogue = await json("/api/search?q=a");
  const [prior, newlyAdded] = inStock(catalogue.body.products).slice(8, 10);

  const { body } = await json(`/api/cart?cartToken=${encodeURIComponent(freshToken)}`, {
    method: "POST",
    body: JSON.stringify({
      productId: newlyAdded.id,
      quantity: 1,
      cartToken: freshToken,
      baseline: [{ productId: prior.id, quantity: 2 }],
    }),
  });

  const ids = body.cart.lines.map((line) => line.productId).sort((a, b) => a - b);
  const expected = [prior.id, newlyAdded.id].sort((a, b) => a - b);
  assert(JSON.stringify(ids) === JSON.stringify(expected), `healed lines ${JSON.stringify(ids)}`);
  assert(body.cart.itemCount === 3, `healed itemCount ${body.cart.itemCount}`);
});
