import Link from "next/link";
import Image from "next/image";
import { Suspense } from "react";
import { getBundles, getCategories, getOffers, getProducts } from "@/lib/store";
import { getStoreSettings } from "@/lib/admin";
import { discountPercent, formatMoney } from "@/lib/format";
import { MiniOfferCard, OfferHero } from "@/components/offer-carousel";
import { ProductRail } from "@/components/product-rail";
import { ProductCard } from "@/components/product-card";
import { BundleCard } from "@/components/bundle-card";
import { SavingsLadder } from "@/components/savings-ladder";
import { NextSlotCard } from "@/components/next-slot-card";
import { DealCountdown } from "@/components/deal-countdown";
import { SectionHeading } from "@/components/section-heading";
import { ClosedAccountNotice } from "@/components/closed-account-notice";
import { ReturningShopper } from "@/components/home/returning-shopper";
import { RecentlyViewedRail } from "@/components/recently-viewed-rail";
import { ArrowRightIcon, BoltIcon, GiftIcon, LeafIcon, ShieldIcon, StarIcon, TruckIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

const seasonalCollections = [
  { label: "🍂 Holiday Hosting", href: "/offers#bundles" },
  { label: "🍗 Roast Essentials", href: "/search?q=roast+chicken" },
  { label: "🥖 4am Bakery", href: "/category/bakery" },
  { label: "🧀 Cheese & Boards", href: "/search?q=cheddar" },
  { label: "🫙 Winter Pantry", href: "/category/pantry" },
  { label: "💰 Under $5", href: "/search?q=under+%245" },
];

const reviews = [
  {
    name: "Maya R.",
    area: "Park Slope",
    quote:
      "The produce actually tastes like produce. I ordered at 6:40pm and the avocados were on my counter before bath time.",
  },
  {
    name: "Daniel K.",
    area: "Carroll Gardens",
    quote:
      "The breakfast bundle plus a coffee subscription replaced two separate shops for us. Cart savings are real, not theatre.",
  },
  {
    name: "Priya S.",
    area: "Windsor Terrace",
    quote:
      "I asked search for “dinner for four under $25” and it built half my cart. Genuinely the smartest grocery search I've used.",
  },
];

export default async function HomePage() {
  const [categories, products, offers, bundles, settings] = await Promise.all([
    getCategories(),
    getProducts(),
    getOffers(),
    getBundles(),
    getStoreSettings(),
  ]);
  const freeLabel = formatMoney(settings.freeDeliveryThresholdCents, false);
  const services = [
    { icon: BoltIcon, title: "30-minute delivery", note: "7 days · 7am–10pm" },
    { icon: LeafIcon, title: "Farm-fresh, always", note: "Harvested within 48h" },
    { icon: TruckIcon, title: `Free delivery over ${freeLabel}`, note: "No membership needed" },
    { icon: ShieldIcon, title: "Freshness guarantee", note: "Not happy? We refund it" },
  ];

  const deals = [...products]
    .filter((product) => product.compareAtCents && product.compareAtCents > product.priceCents)
    .sort(
      (a, b) =>
        discountPercent(b.priceCents, b.compareAtCents) - discountPercent(a.priceCents, a.compareAtCents),
    )
    .slice(0, 8);

  const bestsellers = [...products]
    .sort((a, b) => Number(b.isBestseller) - Number(a.isBestseller) || b.popularity - a.popularity)
    .slice(0, 10);

  const underFive = [...products]
    .filter((product) => product.priceCents <= 500)
    .sort((a, b) => b.popularity - a.popularity)
    .slice(0, 8);

  const featuredBundle = bundles[0];

  // Social proof must come from the catalogue we actually sell, not from a
  // number someone typed once. Average of the real product ratings, sum of the
  // real review counts in the database.
  const reviewTotal = products.reduce((sum, product) => sum + product.reviewCount, 0);
  const ratingAverage = products.length
    ? (products.reduce((sum, product) => sum + product.rating, 0) / products.length).toFixed(1)
    : "4.8";

  const siteUrl = (process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000").replace(/\/$/, "");
  const storeJsonLd = {
    "@context": "https://schema.org",
    "@type": "GroceryStore",
    name: "Fresco",
    url: siteUrl,
    description:
      `Fresh groceries delivered in 30 minutes. Farm-fresh produce, bakery, dairy and pantry staples with free delivery over ${freeLabel}.`,
    priceRange: "$$",
    areaServed: { "@type": "City", name: "Brooklyn" },
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/search?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
    department: categories.map((category) => ({
      "@type": "Store",
      name: category.name,
      url: `${siteUrl}/category/${category.slug}`,
    })),
    makesOffer: deals.slice(0, 6).map((product) => ({
      "@type": "Offer",
      name: product.name,
      url: `${siteUrl}/product/${product.slug}`,
      price: (product.priceCents / 100).toFixed(2),
      priceCurrency: "USD",
      availability:
        product.stock > 0 ? "https://schema.org/InStock" : "https://schema.org/OutOfStock",
    })),
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(storeJsonLd) }}
      />
      <Suspense fallback={null}>
        <ClosedAccountNotice />
      </Suspense>
      <div className="mx-auto max-w-[1340px] 2xl:max-w-[1600px] px-4 pb-4 pt-4 sm:px-6 sm:pt-5">
        {/* Phones: one swipeable strip of promise chips (~56px tall) instead of a
          300px stack of cards. Tablets/desktop keep the four-up card grid. */}
        <div className="rail no-scrollbar -mx-4 flex scroll-pl-4 items-stretch gap-2 overflow-x-auto px-4 sm:mx-0 sm:grid sm:grid-cols-2 sm:overflow-visible sm:scroll-pl-0 sm:px-0 lg:grid-cols-4 lg:gap-3">
          {services.map((service) => (
            <div
              key={service.title}
              className="flex w-[190px] shrink-0 items-center gap-2.5 rounded-2xl border border-line/70 bg-white/70 px-3 py-2 sm:w-auto sm:px-3.5 sm:py-2.5"
            >
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-soft text-brand-deep sm:h-9 sm:w-9">
                <service.icon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-[11.5px] font-bold text-ink sm:text-[12px]">{service.title}</p>
                <p className="truncate text-[10px] text-ink-soft sm:text-[10.5px]">{service.note}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="mt-4 grid gap-5 sm:mt-5 lg:grid-cols-[220px_1fr]">
          <aside className="hidden lg:block">
            <div className="sticky top-[152px] space-y-3">
              <nav className="overflow-hidden rounded-2xl border border-line/80 bg-white">
                <p className="border-b border-line/70 px-3.5 py-2.5 text-[10px] font-extrabold uppercase tracking-[0.14em] text-ink-soft">
                  Shop by aisle
                </p>
                <div className="p-1.5">
                  {categories.map((category) => {
                    const count = products.filter((product) => product.categorySlug === category.slug).length;
                    return (
                      <Link
                        key={category.slug}
                        href={`/category/${category.slug}`}
                        className="group flex items-center gap-2.5 rounded-xl px-2 py-2 transition hover:bg-cream"
                      >
                        <span className="grid h-8 w-8 place-items-center rounded-lg bg-cream-deep/70 text-[15px] transition group-hover:bg-brand-soft">
                          {category.emoji}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-[12px] font-bold text-ink">
                            {category.name}
                          </span>
                          <span className="block text-[10px] text-ink-soft">{count} products</span>
                        </span>
                        <ArrowRightIcon className="h-3.5 w-3.5 text-ink-soft/50 transition group-hover:translate-x-0.5 group-hover:text-brand" />
                      </Link>
                    );
                  })}
                </div>
                <Link
                  href="/offers"
                  className="flex items-center justify-between border-t border-line/70 bg-brand-soft/40 px-3.5 py-2.5 text-[11.5px] font-bold text-brand-deep hover:bg-brand-soft"
                >
                  All offers & coupons <ArrowRightIcon className="h-3.5 w-3.5" />
                </Link>
              </nav>

              <NextSlotCard />

              <div className="rounded-2xl border border-line/80 bg-white p-3.5">
                <p className="flex items-center gap-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.13em] text-clay">
                  <GiftIcon className="h-3.5 w-3.5" /> Welcome gift
                </p>
                <p className="mt-1.5 font-display text-[17px] font-semibold leading-tight text-ink">
                  15% off your holiday cart
                </p>
                <p className="mt-1 text-[10px] leading-relaxed text-ink-soft">
                  Use HARVEST15 on carts over $50. Stacks with free delivery.
                </p>
                <Link
                  href="/offers#coupons"
                  className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-brand hover:underline"
                >
                  See all coupons <ArrowRightIcon className="h-3 w-3" />
                </Link>
              </div>

              <div className="overflow-hidden rounded-2xl border border-line/70 bg-cream-deep/60">
                <div className="flex h-24 items-end bg-gradient-to-br from-[#dbe9c4] to-[#f3e6c8] p-3">
                  <span className="text-3xl">🍐</span>
                </div>
                <div className="p-3">
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-brand">Seasonal pick</p>
                  <p className="mt-0.5 text-[11.5px] font-bold leading-tight text-ink">
                    Comice pears are here for a short window.
                  </p>
                  <Link
                    href="/search?q=fruit"
                    className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold text-brand"
                  >
                    Shop seasonal fruit <ArrowRightIcon className="h-3 w-3" />
                  </Link>
                </div>
              </div>
            </div>
          </aside>

          <div className="min-w-0 space-y-7 sm:space-y-12">
            <Suspense fallback={null}>
              <ReturningShopper />
            </Suspense>
            <section className="grid gap-3 lg:grid-cols-[1.72fr_1fr]">
              <OfferHero offers={offers} />
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
                {offers.slice(3, 5).map((offer) => (
                  <MiniOfferCard key={offer.slug} offer={offer} />
                ))}
              </div>
            </section>

            <div className="no-scrollbar -mx-4 flex items-center gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0">
              <span className="shrink-0 text-[10px] font-extrabold uppercase tracking-[0.14em] text-brand">
                Late Nov edit
              </span>
              {seasonalCollections.map((item) => (
                <Link
                  key={item.label}
                  href={item.href}
                  className="press shrink-0 rounded-full border border-line bg-white px-3 py-1.5 text-[11.5px] font-bold text-ink hover:border-brand hover:bg-brand-soft/40 hover:text-brand-deep"
                >
                  {item.label}
                </Link>
              ))}
            </div>

            <section>
              <SectionHeading
                eyebrow="Holiday week markdowns"
                title="Price drops worth a detour"
                subtitle="Updated every morning. When they're gone, they're gone."
                href="/offers#flash"
                actionLabel="Shop all deals"
                trailing={<DealCountdown />}
              />
              <ProductRail products={deals} />
            </section>

            <section>
              <SectionHeading
                eyebrow="Shop by aisle"
                title="Everything for the week ahead"
                subtitle={`${categories.length} aisles, ${products.length} essentials, one cart.`}
                href="/search"
                actionLabel="Browse everything"
              />
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {categories.map((category) => (
                  <Link
                    key={category.slug}
                    href={`/category/${category.slug}`}
                    className="group flex items-center gap-2 rounded-2xl border border-line/80 bg-white p-2 transition hover:-translate-y-0.5 hover:border-brand/30 hover:shadow-card sm:gap-3 sm:p-2.5"
                  >
                    <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border border-line/60 bg-cream sm:h-12 sm:w-12">
                      <Image
                        src={category.imageUrl}
                        alt={category.name}
                        fill
                        sizes="48px"
                        className="object-cover transition duration-500 group-hover:scale-105"
                      />
                    </span>
                    <span className="min-w-0">
                      <span className="line-clamp-2 block text-[11.5px] font-bold leading-tight text-ink sm:line-clamp-1 sm:text-[12.5px]">
                        {category.name}
                      </span>
                      <span className="hidden truncate text-[10px] text-ink-soft min-[420px]:block">
                        {category.tagline}
                      </span>
                    </span>
                  </Link>
                ))}
              </div>
            </section>

            <section>
              <SectionHeading
                eyebrow={`${ratingAverage}/5 from ${reviewTotal.toLocaleString()} reviews`}
                title="Bestsellers this week"
                subtitle="The items that keep reappearing in carts across the neighbourhood."
                href="/search?q=bestsellers"
                actionLabel="See bestsellers"
              />
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-5 2xl:grid-cols-6">
                {bestsellers.slice(0, 10).map((product) => (
                  <ProductCard key={product.id} product={product} />
                ))}
              </div>
            </section>

            <RecentlyViewedRail
              eyebrow="Recently viewed"
              title="Pick up where you left off"
              subtitle="The products you opened last, saved on this device."
            />

            <SavingsLadder
              bundle={featuredBundle}
              freeThresholdCents={settings.freeDeliveryThresholdCents}
              deliveryFeeCents={settings.deliveryFeeCents}
            />

            <section>
              <SectionHeading
                eyebrow="November Hosting & Meal Boxes"
                title="One tap. The whole table sorted."
                subtitle="Holiday roast boxes, cheese boards and weekday staples — bundle savings built in."
                href="/offers#bundles"
                actionLabel="All bundles"
              />
              <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                {bundles.slice(0, 4).map((bundle) => (
                  <BundleCard key={bundle.slug} bundle={bundle} />
                ))}
              </div>
            </section>

            <section>
              <SectionHeading
                eyebrow="Small prices, big cart"
                title="Everyday essentials under $5"
                subtitle="Good food shouldn't need a budget meeting."
                href="/search?q=under+%245"
                actionLabel="Shop under $5"
              />
              <ProductRail products={underFive} />
            </section>

            {/* Trust block: the promise panel sits beside the delivery/coupon
                facts, and the testimonials get a full row of their own so three
                quotes no longer squeeze into a lopsided two-column grid. */}
            <section className="space-y-3">
              <div className="grid gap-3 lg:grid-cols-[1.15fr_1fr]">
                <div className="rounded-3xl border border-line/80 bg-white p-4 sm:p-6">
                  <p className="text-[10.5px] font-extrabold uppercase tracking-[0.16em] text-brand">
                    Why Fresco
                  </p>
                  <h2 className="mt-1.5 font-display text-[22px] font-semibold leading-tight tracking-tight sm:text-[28px]">
                    Groceries without the
                    <br className="hidden sm:block" /> admin.
                  </h2>
                  <div className="mt-3 space-y-2.5 sm:mt-4 sm:space-y-3">
                    {[
                      {
                        title: "Pick a slot, not a queue",
                        note: "Same-day 30-minute delivery or a 2-hour window you choose.",
                      },
                      {
                        title: "Honest prices, real markdowns",
                        note: `Every saving is measured against our own usual price — ${deals.length} live price drops today.`,
                      },
                      {
                        title: "One-tap reordering",
                        note: "Your cart and past orders are saved, so next week's shop is a two-tap job.",
                      },
                    ].map((step, index) => (
                      <div key={step.title} className="flex items-start gap-3">
                        <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-[11px] font-extrabold text-lime">
                          {index + 1}
                        </span>
                        <div>
                          <p className="text-[12.5px] font-bold text-ink">{step.title}</p>
                          <p className="text-[11px] leading-relaxed text-ink-soft">{step.note}</p>
                        </div>
                      </div>
                    ))}
                  </div>
                  <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line/70 pt-3 sm:mt-5 sm:pt-4">
                    <div className="flex items-center gap-1 text-amber">
                      {[0, 1, 2, 3, 4].map((star) => (
                        <StarIcon key={star} className="h-3.5 w-3.5" />
                      ))}
                    </div>
                    <p className="text-[11px] font-semibold text-ink">
                      {ratingAverage}/5 average{" "}
                      <span className="font-medium text-ink-soft">
                        · {reviewTotal.toLocaleString()} shopper reviews
                      </span>
                    </p>
                  </div>
                </div>

                <div className="grid gap-2.5 sm:grid-cols-2 sm:gap-3 lg:grid-cols-1">
                  <div className="rounded-2xl border border-line/80 bg-cream-deep/60 p-4">
                    <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-ink-soft">
                      Free delivery threshold
                    </p>
                    <p className="mt-1 font-display text-[22px] font-semibold leading-none">{freeLabel}</p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">
                      Most carts hit it with a hosting box. Or use code{" "}
                      <span className="font-bold text-ink">FREEDEL</span> on $25+.
                    </p>
                    <Link
                      href="/offers#coupons"
                      className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-brand hover:underline"
                    >
                      See all coupons <ArrowRightIcon className="h-3 w-3" />
                    </Link>
                  </div>
                  <Link
                    href="/account/recurring/new"
                    className="group rounded-2xl border border-brand/25 bg-brand-soft/50 p-4 transition hover:border-brand hover:bg-brand-soft"
                  >
                    <p className="text-[10.5px] font-extrabold uppercase tracking-[0.14em] text-brand-deep">
                      Weekly shop, automated
                    </p>
                    <p className="mt-1 font-display text-[18px] font-semibold leading-tight text-ink">
                      Repeat deliveries on your schedule
                    </p>
                    <p className="mt-1 text-[11px] leading-relaxed text-ink-soft">
                      Skip, delay or pause any week. You approve every cart before it is placed.
                    </p>
                    <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-brand">
                      Build a recurring list
                      <ArrowRightIcon className="h-3 w-3 transition group-hover:translate-x-0.5" />
                    </span>
                  </Link>
                </div>
              </div>

              <div>
                <p className="mb-2 text-[10px] font-extrabold uppercase tracking-[0.16em] text-ink-soft">
                  What shoppers say
                </p>
                <div className="grid gap-2.5 sm:grid-cols-3 sm:gap-3">
                  {reviews.map((review) => (
                    <div
                      key={review.name}
                      className="rounded-2xl border border-line/80 bg-white p-3.5 sm:p-4"
                    >
                      <div className="flex items-center gap-0.5 text-amber">
                        {[0, 1, 2, 3, 4].map((star) => (
                          <StarIcon key={star} className="h-3 w-3" />
                        ))}
                      </div>
                      <p className="mt-2 text-[12px] leading-relaxed text-ink">
                        &ldquo;{review.quote}&rdquo;
                      </p>
                      <p className="mt-2 text-[10.5px] font-bold text-ink-soft">
                        {review.name} · {review.area}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <Link
              href="/offers"
              className="group flex flex-col items-start justify-between gap-3 overflow-hidden rounded-3xl bg-gradient-to-r from-[#0e5c3d] via-[#136b47] to-[#1b8055] p-4 text-cream sm:flex-row sm:items-center sm:gap-4 sm:p-6"
            >
              <div className="flex items-center gap-3 sm:gap-4">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/15 text-xl sm:h-12 sm:w-12 sm:text-2xl">
                  🍂
                </span>
                <div>
                  <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-lime">
                    Late November · Holiday Hosting
                  </p>
                  <h2 className="font-display text-[19px] font-semibold leading-tight sm:text-[26px]">
                    15% off holiday carts $50+ — plus free delivery.
                  </h2>
                  <p className="mt-0.5 text-[11px] text-cream/70 sm:text-[11.5px]">
                    Code HARVEST15 stacks with {freeLabel}+ free delivery and every weekly markdown.
                  </p>
                </div>
              </div>
              <span className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-lime px-4 text-[12.5px] font-bold text-brand-deep transition group-hover:bg-white sm:h-auto sm:w-auto sm:py-2.5 sm:text-[12px]">
                Browse holiday offers <ArrowRightIcon className="h-3.5 w-3.5" />
              </span>
            </Link>
          </div>
        </div>
      </div>
    </>
  );
}
