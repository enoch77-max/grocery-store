"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { useSession } from "@/components/session-provider";
import {
  ArrowRightIcon,
  HeartIcon,
  PackageIcon,
  PinIcon,
  RepeatIcon,
  SettingsIcon,
  UserIcon,
} from "@/components/icons";

export const ACCOUNT_NAV = [
  {
    href: "/account",
    label: "Overview",
    title: "Overview",
    note: "Your orders, plans and shortcuts.",
    icon: UserIcon,
  },
  {
    href: "/account/orders",
    label: "Orders",
    title: "Orders",
    note: "Track deliveries, view receipts and reorder.",
    icon: PackageIcon,
  },
  {
    href: "/account/recurring",
    label: "Grocery rhythm",
    title: "Grocery rhythm",
    note: "Recurring baskets and delivery schedules.",
    icon: RepeatIcon,
  },
  {
    href: "/account/saved",
    label: "Saved",
    title: "Saved products",
    note: "Your usuals, ready to add to a cart.",
    icon: HeartIcon,
  },
  {
    href: "/account/addresses",
    label: "Addresses",
    title: "Addresses",
    note: "Delivery places and driver notes.",
    icon: PinIcon,
  },
  {
    href: "/account/settings",
    label: "Settings",
    title: "Settings",
    note: "Profile, reminders and shopping preferences.",
    icon: SettingsIcon,
  },
];

export function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

export function AccountGate({ children }: { children: ReactNode }) {
  const { user, loading, token } = useSession();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    // `token && !user` means "still verifying", not "signed out".
    if (!loading && !user && !token) {
      router.replace(`/login?next=${encodeURIComponent(pathname)}`);
    }
  }, [loading, pathname, router, token, user]);

  if (loading) {
    return (
      <div className="mx-auto max-w-[1240px] px-3 py-6 sm:px-6">
        <div className="shimmer h-14 rounded-2xl" />
        <div className="mt-3 shimmer h-40 rounded-2xl" />
        <div className="mt-3 shimmer h-32 rounded-2xl" />
      </div>
    );
  }

  if (!user) {
    return (
      <div className="mx-auto max-w-md px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold">Sign in to view your account</h1>
        <p className="mt-1.5 text-[12.5px] text-ink-soft">Taking you to the sign-in page…</p>
        <Link
          href={`/login?next=${encodeURIComponent(pathname)}`}
          className="press mt-4 inline-flex items-center gap-2 rounded-full bg-brand-deep px-4 py-2.5 text-[12px] font-bold text-cream"
        >
          Go to sign in <ArrowRightIcon className="h-3.5 w-3.5" />
        </Link>
      </div>
    );
  }

  return <>{children}</>;
}

function isNavActive(pathname: string, href: string) {
  return pathname === href || (href !== "/account" && pathname.startsWith(`${href}/`));
}

export function AccountShell({ children }: { children: ReactNode }) {
  const { user, logout } = useSession();
  const pathname = usePathname();
  const isOverview = pathname === "/account";
  const isRecurring = pathname === "/account/recurring" || pathname.startsWith("/account/recurring/");
  const isOrdersList = pathname === "/account/orders";
  const current = ACCOUNT_NAV.find((item) => isNavActive(pathname, item.href)) ?? ACCOUNT_NAV[0];

  return (
    <div className="mx-auto max-w-[1240px] px-3 pb-12 pt-4 sm:px-6 sm:pt-5">
      <div className="mb-3 flex items-center justify-between gap-3 px-0.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-brand-deep text-[10px] font-extrabold text-lime">
            {initials(user?.name ?? "")}
          </span>
          <div className="min-w-0">
            <p className="truncate text-[12px] font-extrabold text-ink">{user?.name}</p>
            <p className="truncate text-[10px] text-ink-soft">{user?.email}</p>
          </div>
        </div>
        <Link
          href="/search"
          className="press inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full border border-line bg-white px-3 text-[10px] font-bold text-brand-deep hover:border-brand"
        >
          Shop groceries <ArrowRightIcon className="h-3 w-3" />
        </Link>
      </div>

      <div className="grid gap-4 lg:grid-cols-[196px_minmax(0,1fr)] lg:items-start">
        <aside className="hidden rounded-2xl border border-line/80 bg-white p-1.5 lg:sticky lg:top-[148px] lg:block">
          <nav aria-label="Account sections" className="space-y-0.5">
            {ACCOUNT_NAV.map((item) => {
              const selected = isNavActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={selected ? "page" : undefined}
                  className={`flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-[11.5px] font-bold transition ${
                    selected
                      ? "bg-brand-soft text-brand-deep"
                      : "text-ink-soft hover:bg-cream hover:text-ink"
                  }`}
                >
                  <Icon className={`h-4 w-4 ${selected ? "text-brand" : "text-ink-soft"}`} />
                  <span className="min-w-0 flex-1">{item.label}</span>
                </Link>
              );
            })}
          </nav>
          <div className="mt-1 space-y-1 border-t border-line/60 px-3 pb-1 pt-2">
            <Link
              href="/info/contact"
              className="block text-[10px] font-semibold text-ink-soft hover:text-brand"
            >
              Help &amp; support
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="block text-[10px] font-semibold text-clay hover:underline"
            >
              Sign out
            </button>
          </div>
        </aside>

        <div className="min-w-0">
          <nav
            className="no-scrollbar -mx-3 mb-3 flex gap-1.5 overflow-x-auto px-3 pb-1 lg:hidden"
            aria-label="Account sections"
          >
            {ACCOUNT_NAV.map((item) => {
              const selected = isNavActive(pathname, item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={selected ? "page" : undefined}
                  className={`press inline-flex h-9 shrink-0 items-center gap-1.5 rounded-full border px-3 text-[10.5px] font-bold transition ${
                    selected
                      ? "border-brand bg-brand-soft text-brand-deep"
                      : "border-line bg-white text-ink-soft"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {!isOverview && !isRecurring ? (
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2 px-0.5">
              <div>
                <h1 className="font-display text-[26px] font-semibold tracking-[-0.025em] text-ink">
                  {current.title}
                </h1>
                <p className="mt-1 text-[12px] text-ink-soft">{current.note}</p>
              </div>
              {isOrdersList ? (
                <Link
                  href="/track"
                  className="inline-flex items-center gap-1 text-[10px] font-bold text-brand"
                >
                  Track guest order <ArrowRightIcon className="h-3 w-3" />
                </Link>
              ) : null}
            </div>
          ) : null}

          <div className="space-y-3">{children}</div>
        </div>
      </div>
    </div>
  );
}
