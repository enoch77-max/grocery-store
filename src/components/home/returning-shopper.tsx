import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { getOrdersForUser } from "@/lib/orders";
import { isActiveOrder, normaliseOrderStatus, ORDER_STATUS_LABELS } from "@/lib/order-types";
import { ArrowRightIcon } from "@/components/icons";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

/**
 * Compact returning-shopper banner matching the storefront preview:
 * shows shopper initials, greeting, live active order status or weekly-shop nudge,
 * and a quick Track order / Your account pill button.
 */
export async function ReturningShopper() {
  let content: {
    firstName: string;
    initialsText: string;
    active: { orderNumber: string; status: string } | null;
    latest: { orderNumber: string; status: string } | null;
  } | null = null;

  try {
    const user = await getCurrentUser();
    if (!user) return null;

    const orders = await getOrdersForUser(user.id);
    const activeOrder = orders.find((order) => isActiveOrder(order.status));
    const latestOrder = activeOrder ?? orders[0] ?? null;

    content = {
      firstName: user.name.split(" ")[0] || "there",
      initialsText: initials(user.name) || "FR",
      active: activeOrder
        ? {
            orderNumber: activeOrder.orderNumber,
            status: normaliseOrderStatus(activeOrder.status),
          }
        : null,
      latest: latestOrder
        ? {
            orderNumber: latestOrder.orderNumber,
            status: normaliseOrderStatus(latestOrder.status),
          }
        : null,
    };
  } catch (error) {
    console.error("returning shopper strip skipped", error);
    return null;
  }

  const latestStatus = content.latest ? ORDER_STATUS_LABELS[content.latest.status] : null;
  const subline = content.latest
    ? `Order ${content.latest.orderNumber} · ${
        content.latest.status === "on_the_way"
          ? "Out for delivery now"
          : content.latest.status === "delivered"
            ? "Delivered"
            : latestStatus?.label ?? "Being packed"
      }`
    : "Your weekly shop is a two-tap job — favourites are waiting.";

  return (
    <div
      className="flex flex-wrap items-center gap-3 rounded-2xl border border-brand/20 bg-brand-soft/60 px-3.5 py-2.5"
      aria-label={`Welcome back, ${content.firstName}`}
    >
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-deep text-[11px] font-extrabold text-lime">
        {content.initialsText}
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[12px] font-bold text-ink">Welcome back, {content.firstName}.</p>
        <p className="truncate text-[10px] text-ink-soft">{subline}</p>
      </div>
      <Link
        href={content.latest ? `/order/${content.latest.orderNumber}` : "/account"}
        className="press inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-3 py-1.5 text-[10.5px] font-bold text-brand-deep transition hover:bg-cream"
      >
        {content.latest?.status === "on_the_way" || content.active ? "Track order" : "Your account"}{" "}
        <ArrowRightIcon className="h-3 w-3" />
      </Link>
    </div>
  );
}
