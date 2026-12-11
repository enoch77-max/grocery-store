"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { formatMoney } from "@/lib/format";
import { useCart } from "@/components/cart-provider";
import { useSession } from "@/components/session-provider";
import { useMobileUi } from "@/components/mobile-ui-provider";
import { AisleIcon, CartIcon, GiftIcon, HomeIcon, UserIcon } from "@/components/icons";

/**
 * Mobile bottom tab navigation matching the 5-slot thumb bar:
 * Home, Shop, centered round Cart button, Offers, Account.
 */
export function MobileTabBar() {
  const pathname = usePathname();
  const { menuOpen, searchOpen } = useMobileUi();
  const { cart, openCart, isOpen } = useCart();
  const { user } = useSession();

  const count = cart?.itemCount ?? 0;
  const subtotal = cart?.subtotalCents ?? 0;

  const isHome = pathname === "/";
  const isShop = pathname === "/search" || pathname.startsWith("/category/");
  const isOffers = pathname === "/offers";
  const isAccount = pathname.startsWith("/account") || pathname.startsWith("/login");

  const linkClass = (active: boolean) =>
    `press flex flex-col items-center gap-1 text-[9.5px] font-bold transition ${
      active ? "text-brand" : "text-ink-soft"
    }`;

  return (
    <nav
      aria-label="Primary"
      className={`fixed inset-x-0 bottom-0 z-[70] border-t border-line/80 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden ${
        isOpen || menuOpen || searchOpen ? "pointer-events-none" : ""
      }`}
    >
      <div className="mx-auto grid h-[64px] max-w-md grid-cols-5 items-center px-2">
        <Link href="/" className={linkClass(isHome)} aria-current={isHome ? "page" : undefined}>
          <HomeIcon className="h-5 w-5" strokeWidth={isHome ? 2.2 : 1.8} />
          Home
        </Link>

        <Link href="/search" className={linkClass(isShop)} aria-current={isShop ? "page" : undefined}>
          <AisleIcon className="h-5 w-5" strokeWidth={isShop ? 2.2 : 1.8} />
          Shop
        </Link>

        <button
          type="button"
          onClick={openCart}
          className="press relative mx-auto grid h-11 w-11 place-items-center rounded-full bg-brand-deep text-cream shadow-[0_10px_20px_-12px_rgba(10,86,55,0.9)]"
          aria-label={count > 0 ? `Open cart, ${count} items, ${formatMoney(subtotal)}` : "Open cart"}
        >
          <CartIcon className="h-5 w-5" />
          {count > 0 ? (
            <span className="absolute -right-1 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-lime px-1 text-[9px] font-extrabold text-ink">
              {count > 99 ? "99+" : count}
            </span>
          ) : null}
        </button>

        <Link href="/offers" className={linkClass(isOffers)} aria-current={isOffers ? "page" : undefined}>
          <GiftIcon className="h-5 w-5" strokeWidth={isOffers ? 2.2 : 1.8} />
          Offers
        </Link>

        <Link
          href={user ? "/account" : "/login"}
          className={linkClass(isAccount)}
          aria-current={isAccount ? "page" : undefined}
        >
          <UserIcon className="h-5 w-5" strokeWidth={isAccount ? 2.2 : 1.8} />
          Account
        </Link>
      </div>
    </nav>
  );
}
