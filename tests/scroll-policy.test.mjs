import { test } from "node:test";
import assert from "node:assert/strict";

// Node strips TypeScript types on import, so the real policy module is tested
// directly — no duplicated logic, no browser required.
const {
  MAX_SCROLL_ENTRIES,
  clampScroll,
  offsetForHeader,
  parsePositions,
  parsePx,
  rememberPosition,
  resolveNavigationAction,
  scrollKey,
  shouldRestoreOnNavigation,
} = await import("../src/lib/scroll-policy.ts");

test("scrollKey ignores hash, keeps path + query", () => {
  assert.equal(scrollKey("/checkout", ""), "/checkout");
  assert.equal(scrollKey("/search", "?q=milk"), "/search?q=milk");
  assert.equal(scrollKey("/search", "q=milk"), "/search?q=milk");
  assert.equal(scrollKey("", ""), "/");
});

test("a fresh navigation always opens at the very top", () => {
  // Even with a remembered position, a push must reset to the top.
  const action = resolveNavigationAction({
    kind: "push",
    key: "/checkout",
    hash: "",
    positions: { "/checkout": 2400 },
  });
  assert.deepEqual(action, { type: "top" });
  assert.equal(shouldRestoreOnNavigation("push"), false);
});

test("back/forward restores the previous scroll position", () => {
  const action = resolveNavigationAction({
    kind: "pop",
    key: "/",
    hash: "",
    positions: { "/": 1840 },
  });
  assert.deepEqual(action, { type: "restore", y: 1840 });
  assert.equal(shouldRestoreOnNavigation("pop"), true);
});

test("cross-page hash lands on the anchor, same-page hash never resets to top", () => {
  assert.deepEqual(
    resolveNavigationAction({
      kind: "push",
      key: "/offers",
      hash: "#bundles",
      positions: {},
    }),
    { type: "anchor", hash: "#bundles" },
  );
  // A history entry with a hash but no remembered position still resolves to
  // the anchor rather than snapping the shopper to the top.
  assert.deepEqual(
    resolveNavigationAction({ kind: "pop", key: "/offers", hash: "#coupons", positions: {} }),
    { type: "anchor", hash: "#coupons" },
  );
});

test("ten back/forward cycles restore every time", () => {
  const positions = rememberPosition(
    rememberPosition({}, "/", 1200),
    "/category/bakery",
    480,
  );

  for (let cycle = 1; cycle <= 10; cycle += 1) {
    const forward = resolveNavigationAction({
      kind: "push",
      key: "/category/bakery",
      hash: "",
      positions,
    });
    assert.deepEqual(forward, { type: "top" }, `cycle ${cycle}: forward should open at top`);

    const back = resolveNavigationAction({ kind: "pop", key: "/", hash: "", positions });
    assert.deepEqual(back, { type: "restore", y: 1200 }, `cycle ${cycle}: back should restore`);

    const forwardAgain = resolveNavigationAction({
      kind: "pop",
      key: "/category/bakery",
      hash: "",
      positions,
    });
    assert.deepEqual(
      forwardAgain,
      { type: "restore", y: 480 },
      `cycle ${cycle}: forward should restore`,
    );
  }
});

test("rememberPosition keeps the newest entries and stays bounded", () => {
  let store = {};
  for (let i = 0; i < MAX_SCROLL_ENTRIES + 15; i += 1) {
    store = rememberPosition(store, `/product/${i}`, i * 10);
  }
  const keys = Object.keys(store);
  assert.equal(keys.length, MAX_SCROLL_ENTRIES);
  assert.equal(store[`/product/${MAX_SCROLL_ENTRIES + 14}`], (MAX_SCROLL_ENTRIES + 14) * 10);
  assert.equal(store["/product/0"], undefined);

  // Immutable + sanitising.
  const before = { "/": 100 };
  const after = rememberPosition(before, "/a", Number.NaN);
  assert.equal(before["/a"], undefined);
  assert.equal(after["/a"], 0);
});

test("stored positions tolerate corrupt data", () => {
  assert.deepEqual(parsePositions(null), {});
  assert.deepEqual(parsePositions("not json"), {});
  assert.deepEqual(parsePositions("[1,2,3]"), {});
  assert.deepEqual(parsePositions('{"\\/":120,"\\/a":-5,"\\/b":"x"}'), { "/": 120 });
});

test("anchor offsets clear the sticky header and never go negative", () => {
  assert.equal(offsetForHeader(1000, 112), 880);
  assert.equal(offsetForHeader(40, 112), 0);
  assert.equal(offsetForHeader(Number.NaN, 112), 0);
});

test("saved scroll positions are clamped to the current document", () => {
  assert.equal(clampScroll(500, 2000), 500);
  assert.equal(clampScroll(5000, 2000), 2000);
  assert.equal(clampScroll(-20, 2000), 0);
  assert.equal(clampScroll(300, -1), 0);
});

test("header height parses from computed CSS with a fallback", () => {
  assert.equal(parsePx("104px", 0), 104);
  assert.equal(parsePx(" 112px ", 0), 112);
  assert.equal(parsePx("", 104), 104);
  assert.equal(parsePx("auto", 104), 104);
});
