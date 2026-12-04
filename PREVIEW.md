# Fresco — arena.ai preview notes

This project is a complete clone of
[`enoch77-max/premium-grocery-e-commerce-app`](https://github.com/enoch77-max/premium-grocery-e-commerce-app)
at commit `4bf371f` (the full folder structure — storefront, admin dashboard,
recurring-orders backend, deploy assets, docs and the automated test suite — is intact).

## What was added/changed to make the preview run

| Change | Why |
| --- | --- |
| `src/fonts/jakarta-latin.woff2`, `src/fonts/fraunces-latin.woff2` | The upstream repo's `layout.tsx` imports two self-hosted variable fonts that were **not committed**. Without them `next build` fails. Both are the official Google Fonts latin subsets. |
| `.env` (preview values) | Provides `DATABASE_URL`, demo/owner credentials and seed switches for this sandbox. `DATABASE_URL` still reads from the environment. |
| `next.config.ts` — `output: "standalone"` is now opt-in via `NEXT_STANDALONE=1` | `next start` (what the preview runtime and most PaaS hosts run) warns that it is incompatible with a standalone build. Docker still sets `NEXT_STANDALONE=1`, so the container path is unchanged. |
| `Dockerfile` — `ENV NEXT_STANDALONE=1` | Keeps the documented Docker image producing `.next/standalone/server.js`. |
| `public/` directory | The Dockerfile copies `/app/public`; the upstream repo has no such folder, which would break `docker build`. |
| `src/lib/demo-account.ts` — sample order status `on_the_way` | The seeded demo order used the legacy `out-for-delivery` value. Migrated rows still normalise correctly. |
| `src/app/api/admin/orders/route.ts` — normalise statuses | The repo's own test `order status transitions stay in the shared vocabulary` failed because legacy statuses were returned raw. The endpoint now returns the shared vocabulary (`confirmed → packing → on_the_way → delivered`) while old database rows remain readable. |

Database: all 24 Drizzle tables were pushed with `npx drizzle-kit push`. The catalogue,
demo shopper and sample orders seed themselves lazily on the first storefront request
(`ensureSeeded`), so a fresh database (including a platform reset) repopulates itself.

## Sign-in credentials

| Role | Email | Password |
| --- | --- | --- |
| Demo shopper (also the one-click button on `/login`) | `jordan@fresco.demo` | `frescodemo` |
| Store owner (`/admin/login`) | `owner@fresco.store` | `FrescoOwner!2026` |

> Upstream deactivates the legacy `owner@fresco.demo` account whenever `ADMIN_EMAIL` is
> set — including to `owner@fresco.demo` itself — which made the owner account
> immediately "closed". The preview therefore configures a distinct owner address.
> Change `ADMIN_EMAIL` / `ADMIN_PASSWORD` in `.env` (12+ characters) to rotate it; the
> account is created/updated automatically on the next sign-in attempt.

## Feature status

Verified against the running production build:

- Home, offers, category, product, search, checkout, order tracking and info pages render (HTTP 200).
- Catalogue: 41 products / 9 categories / offers / bundles / coupons seeded, remote product
  photography served through Next's image optimiser (AVIF/WebP).
- Cart: add, update, remove, coupon codes (`SAVE15`, `FRESH10`, `FREEDEL`), delivery pricing.
- Auth: register, login, logout, demo sign-in, sessions, forgot/reset password
  (`RESET_LINK_INLINE=1` returns the reset link because no mail provider is configured),
  password change, account closure.
- Checkout: validation, serviceable postcodes, idempotent order placement, order cancel/reorder, tracking.
- Account area: orders, addresses CRUD, saved items, settings/notifications, recurring lists.
- Admin: overview KPIs, order fulfilment transitions, catalogue create/edit/publish/stock,
  customers, store settings, audit log, recurring console (allocation, demand, audit, outbox, settings).
- Security: scrypt password hashing, httpOnly session cookies, rate limiting, CSP/security
  headers with arena preview framing allow-list, owner-only admin guards, audit trail.
- Repository test suites: **31/31 passing** (19 core + 12 recurring-order tests) against this build.

## Intentionally not "live" without credentials

These are honest, explicit unconfigured states in the upstream design — never faked:

- **Card payments**: checkout records a payment method label only; no gateway is charged.
- **Recurring orders**: saved-card setup requires `STRIPE_SECRET_KEY` +
  `NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY`. Without them the UI says the provider isn't
  connected (`gateway_unavailable`) and nothing is charged; the scheduler holds runs and
  pauses lists with a reason instead of pretending money moved.
- **Email / WhatsApp notifications**: require `RESEND_API_KEY` / `WHATSAPP_*`. Without
  them messages are written to the notification outbox with status `failed`/`no_transport`.
- **Scheduler cron**: `/api/recurring/cron` needs `CRON_SECRET` as a Bearer token, or an
  admin session (use the admin recurring console to trigger a run).

## Commands

```bash
npm run dev        # development
npm run build      # production build
npm run start      # production server (port 3000)
npm test           # HTTP test suites (needs a running server on :3100)
```

---

## Round 2 — landing-page audit & consumer-readiness fixes

### Bugs found and fixed

| Where | Problem | Fix |
| --- | --- | --- |
| `/search?q=bestsellers` (the homepage "See bestsellers" CTA) | Returned **0 products**. The bestseller keyword was detected as a filter but never removed from the text query, and the regexes only matched the singular, so the literal word "bestsellers" was searched for. | Plural-aware intent filters + keyword stripping in `src/lib/search.ts` and `src/lib/search/config.ts`. Now returns the 11 real bestsellers; "new", "deals", "popular" behave too. |
| Household aisle | `Laundry Detergent Sheets` and `Kitchen Roll` pointed at `/images/*.jpg`, files that were never in the repo → broken images on the landing page, category grid and product pages. | Replaced with real catalogue photography; database rows updated. All 53 catalogue/offer/category images now return HTTP 200. |
| Offer hero carousel | The full-slide link overlay used the same `z-index` as the pagination dots and prev/next buttons but came later in the DOM, so **the controls were unclickable**. | Controls raised above the overlay (`z-30`), overlay removed from the tab order, carousel announces slide changes and pauses on keyboard focus. |
| Homepage "Shop deals" CTA | Sent shoppers to `/category/fresh-produce` instead of the deals list. | Points to `/offers#flash`; the flash-deals section now has that anchor. |
| Homepage "Browse all" (aisles) | Ran an organic search instead of browsing everything. | Links to `/search`, labelled with the live catalogue count. |

### Offer & banner copy now matches real mechanics

The store advertised buy-one-get-one, "Buy 2, save 20%" and automatic multi-buy pricing — **no such pricing rule existed in the cart**. Rather than fake it, every banner now promises something the code actually does:

- Bakery banner → “Today's bake, up to 22% off” (the real ceiling across bakery markdowns).
- Produce banner → “Up to 27% off” (the real ceiling, measured from the catalogue).
- Pantry banner → “Pantry staples, 15% lighter” + `SAVE15` (an implemented coupon, 15% over $40).
- Savings ladder, pricing policy, product page and footer promos reworded to free delivery / price drops / coupons / bundle pricing. No "multi-buy" or "BOGO" claims remain anywhere.

### Additions

- **Returning-shopper strip** (`src/components/home/returning-shopper.tsx`): signed-in shoppers now see a greeting, their live order with a *Track order* button, and a *Buy it again* rail built from the products in their real order history. Guests see nothing; failures degrade silently.
- **Real social proof**: the homepage rating line and bestseller eyebrow are computed from the catalogue (currently 4.7/5 from 7,560 product reviews) instead of invented numbers. The fake “12,000+ households” and “2,180 verified reviews” claims are gone.
- **Rebalanced trust section**: promise panel beside the delivery + recurring-delivery cards, with all three testimonials in their own row (previously two of three, in a lopsided column).
- **Structured data**: JSON-LD `GroceryStore` with departments, search action and priced offers for rich results.
- **Performance/accessibility**: category tiles now go through Next's image optimiser (AVIF/WebP, sized), skip-to-content link added, carousel controls are proper buttons with larger hit areas.

### Configuration durability

The platform rewrites `.env` (it only holds `DATABASE_URL`). All preview configuration now lives in **`.env.local`**, which Next.js loads with higher priority: demo/owner credentials, `SEED_DEMO_DATA`, `RESET_LINK_INLINE` and `CRON_SECRET`. This means a rebuilt preview or a reset database still bootstraps the owner account (no admin lock-out) and the demo shopper.

Verified on a **completely empty database**: schema push → first request seeds 41 products / 8 categories / 5 offers / 4 bundles / demo shopper with 2 sample orders; `/api/ready` returns `ok`, both logins return 200, and all 31 automated tests pass.

---

## Round 3 — customer-experience improvements

Audited the full journey (browse → product → basket → checkout → post-purchase) before changing
anything. Checkout was already strong (profile + saved-address prefill, slot picker, coupons,
idempotent submit), so the work focused on the three places a shopper actually loses time or trust.

### 1. Browsing memory — “Pick up where you left off”
Grocery shopping is a browse-compare-return behaviour and the store had no memory of it.

- `src/features/recently-viewed/{storage,tracker}.tsx` — last 12 viewed products kept in
  `localStorage` (deduped, capped, every read/write guarded so private mode can never break a page).
- `src/app/api/products?slugs=…` — returns only the remembered products, in the shopper's order,
  dropping items that have since been unpublished.
- `src/components/recently-viewed-rail.tsx` — shown on every product page ("Back to what you were
  browsing", excluding the current item) and on the homepage ("Pick up where you left off"). It
  renders **nothing** until there are at least two products, so no empty headings or layout gaps
  on a first visit.

### 2. Guest → account bridge after checkout
Guest orders ended at the confirmation page with no path to the benefits of an account.

- Confirmation page now shows a single “Save my details” card for **guest orders only** (owner
  accounts and signed-in orders never see it), explaining the concrete benefit: track this order,
  keep the address, reorder in two taps, and past guest orders link automatically.
- The CTA carries the order email into `/login?mode=create&email=…&next=/account/orders`; the login
  page now prefills the email field from the query string, so nothing is retyped.

### 3. Real reviews instead of invented ones
The product page displayed two fabricated named reviews (“Nadia P.”, “Marcus D.”) marked
“verified purchase” on every product. That is exactly the kind of thing that destroys trust.

- New `product_reviews` table (one review per customer per product, editable) and
  `/api/products/[slug]/reviews` (GET public, POST signed-in).
- **Verified-purchase is enforced server-side**: the API checks for a non-cancelled order containing
  the product before accepting a review, then returns 403 otherwise. Ratings are validated 1–5 and
  bodies 10–1200 characters.
- The product page now shows the real average, count, authority-masked author names, dates and a
  verified badge — or an honest empty state explaining when reviews open. Buyers get an inline
  star + headline + body form; everyone else is told why they cannot post yet.
- The headline no longer claims “verified reviews” for the catalogue aggregate; it reads
  “N ratings · read reviews”.

### 4. Robustness fix found during the audit
The hosting panel rewrites `.env` and removes `.env.local`, which previously could leave a rebuilt
preview with no owner account. `ensureConfiguredAccounts()` now bootstraps the documented demo owner
when a demo-enabled deployment has **no active admin at all** (real stores set `SEED_DEMO_DATA=0`),
and the legacy-account retirement only runs when an owner is actually configured. Verified by
deactivating the only admin and signing in: the account self-heals.

Full regression suite: **31/31 passing**. Typegen, `tsc --noEmit`, production build and platform
`build_and_start` all green.
