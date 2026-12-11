"use client";

import Link from "next/link";
import { useState } from "react";
import { ClockIcon, CloseIcon, SparkleIcon, TruckIcon } from "@/components/icons";

type Props = { announcement: string; storeOpen: boolean };

/** Top strip: promotional announcement bar, delivery marks, and paused-store banner. */
export function AnnouncementBar({ announcement, storeOpen }: Props) {
  const [visible, setVisible] = useState(true);
  const isDefaultHoliday =
    !announcement || announcement.startsWith("Holiday Table Week");

  return (
    <>
      {visible ? (
        <div className="hide-in-landscape relative bg-ink text-cream">
          <div className="mx-auto flex h-9 max-w-[1340px] items-center justify-between gap-3 px-4 sm:h-10 sm:px-6 2xl:max-w-[1600px]">
            <p className="flex min-w-0 items-center gap-2 truncate text-[10.5px] font-medium sm:text-[11.5px]">
              <SparkleIcon className="h-3.5 w-3.5 shrink-0 text-lime" />
              {isDefaultHoliday ? (
                <span className="truncate">
                  <strong className="font-extrabold text-lime">Holiday Table Week</strong>
                  <span className="mx-1.5 text-cream/35">·</span>
                  15% off carts over $50 with code <strong className="font-extrabold">HARVEST15</strong>
                </span>
              ) : (
                <span className="truncate">{announcement}</span>
              )}
            </p>
            <div className="hidden shrink-0 items-center gap-4 text-[10.5px] text-cream/75 md:flex">
              <span className="inline-flex items-center gap-1.5">
                <TruckIcon className="h-3.5 w-3.5 text-lime" /> Free delivery over $35
              </span>
              <span className="inline-flex items-center gap-1.5">
                <ClockIcon className="h-3.5 w-3.5 text-lime" /> 30-min delivery
              </span>
              <Link href="/offers" className="font-bold text-lime hover:underline">
                Shop offers
              </Link>
            </div>
            <button
              type="button"
              onClick={() => setVisible(false)}
              className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-cream/60 transition hover:bg-white/10 hover:text-cream"
              aria-label="Dismiss announcement"
            >
              <CloseIcon className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      ) : null}
      {!storeOpen ? (
        <div className="bg-rose-soft px-4 py-2 text-center text-[11.5px] font-bold text-clay">
          We are paused for a short restock — ordering reopens very soon.
        </div>
      ) : null}
    </>
  );
}
