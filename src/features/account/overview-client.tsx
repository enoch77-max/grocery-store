"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import type { Product } from "@/lib/types";
import { AccountGate, AccountShell } from "@/components/account-shell";
import { useAccountAddresses, useAccountOrders } from "@/components/account/data";
import { useRecurring } from "@/features/recurring/hooks/use-recurring";
import { CADENCE_COPY, friendlyDate, friendlyTime } from "@/features/recurring/ui/copy";
import { useSession } from "@/components/session-provider";
import { useSaved } from "@/components/saved-provider";
import { useCart } from "@/components/cart-provider";
import { ProductCard } from "@/components/product-card";
import { formatMoney } from "@/lib/format";
import { isActiveOrder, normaliseOrderStatus, ORDER_STATUS_LABELS } from "@/lib/order-types";
import {
  ArrowRightIcon,
  CalendarIcon,
  ChevronRightIcon,
  PackageIcon,
  TruckIcon,
} from "@/components/icons";

export function AccountOverviewClient({ popularProducts }: { popularProducts: Product[] }) {
  return (
    <AccountGate>
      <AccountShell>
        <CompactOverview popularProducts={popularProducts} />
      </AccountShell>
    </AccountGate>
  );
}

function relativeNextPlanLabel(isoDate: string | null | undefined, cadenceLabel: string) {
  if (!isoDate) return cadenceLabel;
  const target = new Date(isoDate);
  if (Number.isNaN(target.getTime())) return cadenceLabel;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const due = new Date(target);
  due.setHours(0, 0, 0, 0);
  const diffDays = Math.round((due.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays <= 0) return "Today";
  if (diffDays === 1) return "Tomorrow";
  if (diffDays < 14) return `In ${diffDays} days`;
  return cadenceLabel;
}

function CompactOverview({ popularProducts }: { popularProducts: Product[] }) {
  const { user, authFetch } = useSession();
  const { orders, loading: ordersLoading, reload } = useAccountOrders();
  const { addresses } = useAccountAddresses();
  const { data: recurringData, itemsFor } = useRecurring();
  const { items: savedItems } = useSaved();
  const { refresh: refreshCart, openCart } = useCart();
  const router = useRouter();
  const [busyOrder, setBusyOrder] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const firstName = user?.name.split(" ")[0] || "there";

  const sortedOrders = useMemo(
    () => [...orders].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()),
    [orders],
  );
  const activeOrders = sortedOrders.filter((order) => isActiveOrder(order.status));
  const activeOrder = activeOrders[0] ?? null;
  const latestOrder = activeOrder ?? sortedOrders[0] ?? null;

  const activePlans = useMemo(
    () =>
      recurringData.lists
        .filter((list) => list.status === "active")
        .sort((a, b) => {
          const at = a.nextRunAt ? new Date(a.nextRunAt).getTime() : Number.MAX_SAFE_INTEGER;
          const bt = b.nextRunAt ? new Date(b.nextRunAt).getTime() : Number.MAX_SAFE_INTEGER;
          return at - bt;
        }),
    [recurringData.lists],
  );
  const nextPlan = activePlans[0] ?? null;
  const nextPlanItems = nextPlan ? itemsFor(nextPlan.id) : [];
  const nextPlanEstimate = nextPlanItems.reduce(
    (sum, item) => sum + (item.priceCents ?? item.priceAtCreationCents) * item.quantity,
    0,
  );

  const savedProducts = savedItems
    .map((entry) => entry.product)
    .filter((product): product is Product => Boolean(product));
  const showcaseProducts = (savedProducts.length ? savedProducts : popularProducts).slice(0, 4);

  async function reorder(orderNumber: string) {
    setBusyOrder(orderNumber);
    setNotice(null);
    try {
      const response = await authFetch(`/api/orders/${orderNumber}/reorder`, { method: "POST" });
      const data = (await response.json().catch(() => null)) as {
        error?: string;
        cartToken?: string;
      } | null;
      if (!response.ok) throw new Error(data?.error ?? "Could not add those items");
      if (data?.cartToken) window.localStorage.setItem("fresco:cart-token", data.cartToken);
      await refreshCart();
      setNotice("Added to your cart");
      await reload();
      openCart();
      router.refresh();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "Could not add those items");
    } finally {
      setBusyOrder(null);
    }
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2 px-0.5">
        <div>
          <h1 className="font-display text-[26px] font-semibold tracking-[-0.025em] text-ink">
            Hello, {firstName}.
          </h1>
          <p className="mt-1 text-[12px] text-ink-soft">Here’s what needs your attention.</p>
        </div>
        <Link
          href="/search"
          className="press inline-flex h-9 items-center gap-1.5 rounded-full bg-brand-deep px-4 text-[11px] font-bold text-cream hover:bg-brand"
        >
          Shop groceries <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>

      {notice ? (
        <p role="status" className="rounded-xl bg-brand-soft/70 px-3 py-2 text-[11.5px] font-semibold text-brand-deep">
          {notice}
        </p>
      ) : null}

      <section className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {[
          { label: "Active orders", value: String(activeOrders.length), href: "/account/orders" },
          { label: "Active plans", value: String(activePlans.length), href: "/account/recurring" },
          { label: "Saved products", value: String(savedItems.length), href: "/account/saved" },
          { label: "Saved places", value: String(addresses.length), href: "/account/addresses" },
        ].map((stat) => (
          <Link
            key={stat.label}
            href={stat.href}
            className="rounded-xl border border-line/80 bg-white px-3 py-2.5 transition hover:border-brand/30"
          >
            <p className="font-display text-[20px] font-semibold leading-none text-ink">{stat.value}</p>
            <p className="mt-1 text-[10px] text-ink-soft">{stat.label}</p>
          </Link>
        ))}
      </section>

      <section className="grid gap-2.5 lg:grid-cols-2">
        <div className="rounded-2xl border border-line/80 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink-soft">
              {activeOrder ? "Active delivery" : "Latest order"}
            </p>
            {latestOrder ? (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-brand">
                <span
                  className={`h-1.5 w-1.5 rounded-full bg-brand ${activeOrder ? "animate-pulse" : ""}`}
                />
                {(ORDER_STATUS_LABELS[normaliseOrderStatus(latestOrder.status)] ?? ORDER_STATUS_LABELS.confirmed).label}
              </span>
            ) : null}
          </div>
          {ordersLoading ? (
            <div className="shimmer mt-2 h-16 rounded-lg" />
          ) : latestOrder ? (
            <>
              <div className="mt-2 flex items-start justify-between gap-2">
                <div>
                  <Link
                    href={`/account/orders/${latestOrder.orderNumber}`}
                    className="text-[14px] font-extrabold text-ink hover:text-brand"
                  >
                    {latestOrder.orderNumber}
                  </Link>
                  <p className="mt-0.5 text-[11px] text-ink-soft">
                    {latestOrder.deliverySlot || "Express · 25–40 min"}
                  </p>
                </div>
                <p className="text-[13px] font-extrabold text-ink">{formatMoney(latestOrder.totalCents)}</p>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex -space-x-1.5">
                  {latestOrder.items.slice(0, 4).map((item) => (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      key={item.id}
                      src={item.imageUrl}
                      alt=""
                      className="h-8 w-8 rounded-lg border-2 border-white object-cover"
                    />
                  ))}
                </div>
                <div className="flex gap-1.5">
                  <Link
                    href={`/account/orders/${latestOrder.orderNumber}`}
                    className="press inline-flex h-8 items-center gap-1 rounded-full bg-brand-deep px-3 text-[10px] font-bold text-cream"
                  >
                    {activeOrder ? <TruckIcon className="h-3 w-3" /> : null}
                    {activeOrder ? "Track" : "Receipt"}
                  </Link>
                  <button
                    type="button"
                    onClick={() => void reorder(latestOrder.orderNumber)}
                    disabled={busyOrder === latestOrder.orderNumber}
                    className="press h-8 rounded-full border border-line px-3 text-[10px] font-bold text-ink hover:border-brand disabled:opacity-60"
                  >
                    {busyOrder === latestOrder.orderNumber ? "Adding…" : "Reorder"}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <p className="mt-2 text-[11px] text-ink-soft">Your orders will appear here.</p>
          )}
        </div>

        <div className="rounded-2xl border border-line/80 bg-white p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="text-[10px] font-extrabold uppercase tracking-[0.1em] text-ink-soft">
              Next grocery plan
            </p>
            {nextPlan ? (
              <span className="text-[10px] font-bold text-brand">
                {relativeNextPlanLabel(nextPlan.nextRunAt, CADENCE_COPY[nextPlan.cadence].label)}
              </span>
            ) : null}
          </div>
          {nextPlan ? (
            <>
              <div className="mt-2 flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[14px] font-extrabold text-ink">{nextPlan.name}</p>
                  <p className="mt-0.5 text-[11px] text-ink-soft">
                    {nextPlan.nextRunAt ? `${friendlyDate(nextPlan.nextRunAt)} · ` : ""}
                    {friendlyTime(nextPlan.localTime)}
                  </p>
                </div>
                <p className="text-[13px] font-extrabold text-ink">{formatMoney(nextPlanEstimate)}</p>
              </div>
              <div className="mt-2.5 flex items-center justify-between gap-2">
                <div className="flex -space-x-1.5">
                  {nextPlanItems.slice(0, 4).map((item) =>
                    item.imageUrl ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        key={item.id}
                        src={item.imageUrl}
                        alt=""
                        className="h-8 w-8 rounded-lg border-2 border-white object-cover"
                      />
                    ) : null,
                  )}
                </div>
                <div className="flex gap-1.5">
                  <Link
                    href={`/account/recurring/${nextPlan.id}`}
                    className="press inline-flex h-8 items-center gap-1 rounded-full bg-brand-deep px-3 text-[10px] font-bold text-cream"
                  >
                    Review
                  </Link>
                  <Link
                    href="/account/recurring"
                    className="press inline-flex h-8 items-center rounded-full border border-line px-3 text-[10px] font-bold text-ink hover:border-brand"
                  >
                    Manage
                  </Link>
                </div>
              </div>
            </>
          ) : (
            <div className="mt-2">
              <p className="text-[11px] text-ink-soft">No active plan. Create one when you’re ready.</p>
              <Link
                href="/account/recurring/new"
                className="mt-2 inline-flex items-center gap-1 text-[10px] font-bold text-brand hover:underline"
              >
                <CalendarIcon className="h-3 w-3" /> Plan groceries
              </Link>
            </div>
          )}
        </div>
      </section>

      <section className="overflow-hidden rounded-2xl border border-line/80 bg-white">
        <div className="flex items-center justify-between border-b border-line/70 px-3.5 py-2.5">
          <p className="text-[12px] font-extrabold text-ink">Recent orders</p>
          <Link href="/account/orders" className="text-[10px] font-bold text-brand hover:underline">
            View all
          </Link>
        </div>
        {ordersLoading ? (
          <div className="space-y-2 p-3.5">
            <div className="shimmer h-10 rounded-lg" />
            <div className="shimmer h-10 rounded-lg" />
          </div>
        ) : sortedOrders.length ? (
          sortedOrders.slice(0, 3).map((order) => {
            const status =
              ORDER_STATUS_LABELS[normaliseOrderStatus(order.status)] ?? ORDER_STATUS_LABELS.confirmed;
            return (
              <div
                key={order.id}
                className="flex items-center gap-3 border-b border-line/50 px-3.5 py-2.5 last:border-0"
              >
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-cream text-brand">
                  <PackageIcon className="h-3.5 w-3.5" />
                </span>
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/account/orders/${order.orderNumber}`}
                    className="block truncate text-[11.5px] font-extrabold text-ink hover:text-brand"
                  >
                    {order.orderNumber}
                  </Link>
                  <p className="truncate text-[10px] text-ink-soft">
                    {new Date(order.createdAt).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                    })}{" "}
                    · {status.label}
                  </p>
                </div>
                <p className="text-[11px] font-extrabold text-ink">{formatMoney(order.totalCents)}</p>
                <Link
                  href={`/account/orders/${order.orderNumber}`}
                  aria-label={`View ${order.orderNumber}`}
                  className="text-ink-soft hover:text-brand"
                >
                  <ChevronRightIcon className="h-3.5 w-3.5" />
                </Link>
              </div>
            );
          })
        ) : (
          <p className="px-3.5 py-4 text-[11px] text-ink-soft">
            Your recent orders will appear here after checkout.
          </p>
        )}
      </section>

      {showcaseProducts.length ? (
        <section>
          <div className="mb-2 flex items-end justify-between px-0.5">
            <div>
              <h2 className="text-[13px] font-extrabold text-ink">
                {savedProducts.length ? "Saved products" : "Popular this week"}
              </h2>
              <p className="mt-0.5 text-[10.5px] text-ink-soft">
                {savedProducts.length
                  ? `${savedProducts.length} items on your saved shelf`
                  : "A quick place to start your next cart"}
              </p>
            </div>
            <Link
              href={savedProducts.length ? "/account/saved" : "/search?q=bestsellers"}
              className="text-[10px] font-bold text-brand hover:underline"
            >
              {savedProducts.length ? "Manage" : "Browse"}
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {showcaseProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
