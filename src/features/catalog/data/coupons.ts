import type { Coupon } from "@/lib/types";

export const seedCoupons: Coupon[] = [
  {
    code: "HARVEST15",
    description: "15% off holiday carts over $50",
    kind: "percent",
    percentOff: 15,
    valueCents: null,
    minSubtotalCents: 5000,
  },
  {
    code: "FRESH10",
    description: "$10 off carts over $60",
    kind: "fixed",
    percentOff: null,
    valueCents: 1000,
    minSubtotalCents: 6000,
  },
  {
    code: "SAVE15",
    description: "15% off carts over $40",
    kind: "percent",
    percentOff: 15,
    valueCents: null,
    minSubtotalCents: 4000,
  },
  {
    code: "FREEDEL",
    description: "Free delivery on carts over $25",
    kind: "delivery",
    percentOff: null,
    valueCents: null,
    minSubtotalCents: 2500,
  },
];

export const trendingSearches = [
  "roast chicken",
  "sourdough bread",
  "salted butter",
  "mature cheddar",
  "free range eggs",
  "coffee beans",
  "dinner under $20",
  "organic produce",
];
