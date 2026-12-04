import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getOrdersForUser } from "@/lib/orders";
import { isActiveOrder, normaliseOrderStatus, ORDER_STATUS_LABELS } from "@/lib/order-types";
import { getProducts } from "@/lib/store";
import { formatMoney } from "@/lib/format";
import { ProductRail } from "@/components/product-rail";
import { ArrowRightIcon, ClockIcon, RefreshIcon } from "@/components/icons";

/**
 * Returning-shopper strip.
 *
 * A signed-in customer with history is the most valuable visitor on the
 * homepage, yet the storefront used to show them exactly the same page as a
 * first-time guest: no sign that an order is on its way, and no shortcut back
 * to the things they actually buy. This server component fills that gap with
 * real data (their live order + the items from their last baskets).
 *
 * Renders nothing for guests, for shoppers with no orders, or if the lookup
 * fails — the landing page must never break because of personalisation.
 */
export async function ReturningShopper() {
  let content: {
    firstName: string;
    active: { orderNumber: string; status: string; totalCents: number } | null;
    buyAgain: Awaited<ReturnType<typeof getProducts>>;
  } | null = null;

  try {
    const user = await getCurrentUser();
    if (!user) return null;

    const orders = await getOrdersForUser(user.id);
    if (!orders.length) return null;

    const activeOrder = orders.find((order) => isActiveOrder(order.status));
    const products = await getProducts();
    const bySlug = new Map(products.map((product) => [product.slug, product]));

    const seen = new Set<string>();
    const buyAgain: typeof products = [];
    for (const order of orders) {
      for (const item of order.items) {
        if (seen.has(item.productSlug)) continue;
        const product = bySlug.get(item.productSlug);
        if (!product || product.stock <= 0) continue;
        seen.add(item.productSlug);
        buyAgain.push(product);
        if (buyAgain.length >= 8) break;
      }
      if (buyAgain.length >= 8) break;
    }

    content = {
      firstName: user.name.split(" ")[0],
      active: activeOrder
        ? {
            orderNumber: activeOrder.orderNumber,
            status: normaliseOrderStatus(activeOrder.status),
            totalCents: activeOrder.totalCents,
          }
        : null,
      buyAgain,
    };
  } catch (error) {
    console.error("returning shopper strip skipped", error);
    return null;
  }

  const status = content.active ? ORDER_STATUS_LABELS[content.active.status] : null;

  return (
    <section className="space-y-3" aria-label={`Welcome back, ${content.firstName}`}>
      <div className="flex flex-col gap-2 rounded-2xl border border-line/80 bg-white p-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3 sm:p-3.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-soft text-[13px] font-extrabold text-brand-deep">
            {content.firstName.slice(0, 1).toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12.5px] font-bold text-ink">
              Welcome back, {content.firstName}
            </p>
            <p className="truncate text-[10.5px] text-ink-soft">
              {content.active && status
                ? `${status.label} · ${content.active.orderNumber} · ${formatMoney(content.active.totalCents)}`
                : "Your last basket is saved — start with the items you buy most."}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          {content.active ? (
            <Link
              href={`/order/${content.active.orderNumber}`}
              className="press inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg bg-ink px-3 text-[11px] font-bold text-cream hover:bg-brand-deep sm:flex-none"
            >
              <ClockIcon className="h-3.5 w-3.5" /> Track order
            </Link>
          ) : null}
          <Link
            href="/account/orders"
            className="press inline-flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border border-line px-3 text-[11px] font-bold text-ink hover:border-brand hover:text-brand sm:flex-none"
          >
            <RefreshIcon className="h-3.5 w-3.5" /> Order history
          </Link>
        </div>
      </div>

      {content.buyAgain.length ? (
        <div>
          <div className="mb-2 flex items-end justify-between gap-2">
            <div>
              <p className="text-[10px] font-extrabold uppercase tracking-[0.16em] text-brand">
                Buy it again
              </p>
              <h2 className="font-display text-[19px] font-semibold leading-tight tracking-[-0.02em] text-ink sm:text-[22px]">
                Your usual basket
              </h2>
            </div>
            <Link
              href="/account/orders"
              className="press group inline-flex shrink-0 items-center gap-1 text-[11.5px] font-bold text-brand hover:underline"
            >
              All orders <ArrowRightIcon className="h-3 w-3 transition group-hover:translate-x-0.5" />
            </Link>
          </div>
          <ProductRail products={content.buyAgain} />
        </div>
      ) : null}
    </section>
  );
}
