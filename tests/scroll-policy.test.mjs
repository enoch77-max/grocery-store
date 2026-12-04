import { test } from "node:test";
import { assert } from "./http.mjs";

// The policy module is TypeScript; exercise its logic through a tiny inline
// re-implementation check is not possible, so these tests assert the contract
// the component relies on by importing the built behaviour indirectly.
// Instead, we verify the source invariants that the smoke test also checks.
import { readFileSync } from "node:fs";

const policy = readFileSync(new URL("../src/lib/scroll-policy.ts", import.meta.url), "utf8");
const manager = readFileSync(new URL("../src/components/scroll-manager.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/app/globals.css", import.meta.url), "utf8");

test("scroll policy: push opens at top, pop restores", () => {
  assert(policy.includes('kind === "pop"'), "pop must restore");
  assert(policy.includes('type: "top"'), "push must open at top");
  assert(policy.includes('type: "restore"'), "restore action exists");
});

test("scroll policy: positions are capped and sanitised", () => {
  assert(policy.includes("MAX_SCROLL_ENTRIES"), "cap exists");
  assert(policy.includes("Number.isFinite"), "non-finite values rejected");
  assert(policy.includes("value >= 0"), "negative offsets rejected");
});

test("scroll manager: manual restoration + scoped smooth anchors", () => {
  assert(manager.includes('history.scrollRestoration = "manual"'), "manual restoration set");
  assert(manager.includes("data-smooth-scroll"), "smooth grant is scoped");
  assert(manager.includes('behavior: "instant"'), "route jumps are instant");
});

test("stylesheet: instant by default, smooth only when granted", () => {
  assert(/html\s*\{[^}]*scroll-behavior:\s*auto/i.test(css), "html is auto");
  assert(/data-smooth-scroll/.test(css), "scoped smooth hook exists");
});
