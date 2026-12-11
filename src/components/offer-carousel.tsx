"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Offer } from "@/lib/types";
import { ArrowRightIcon, ChevronLeftIcon, ChevronRightIcon, SparkleIcon, TruckIcon } from "@/components/icons";

const previewOfferThemes: Record<string, { panel: string; accent: string }> = {
  emerald: {
    panel: "from-[#0c5138] via-[#116845] to-[#1b8055]",
    accent: "bg-lime text-brand-deep",
  },
  amber: {
    panel: "from-[#8a5310] via-[#a96811] to-[#c08419]",
    accent: "bg-white text-[#8a5310]",
  },
  rose: {
    panel: "from-[#7d3a3f] via-[#9e4a4c] to-[#b95f55]",
    accent: "bg-lime text-brand-deep",
  },
  indigo: {
    panel: "from-[#253c5f] via-[#304b73] to-[#3c5c86]",
    accent: "bg-lime text-brand-deep",
  },
  forest: {
    panel: "from-[#103f2d] via-[#165138] to-[#1d6748]",
    accent: "bg-lime text-brand-deep",
  },
};

export function OfferHero({ offers }: { offers: Offer[] }) {
  const [slide, setSlide] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused || offers.length < 2) return;
    const timer = setInterval(() => setSlide((value) => (value + 1) % offers.length), 6500);
    return () => clearInterval(timer);
  }, [paused, offers.length]);

  if (!offers.length) return null;
  const offer = offers[slide % offers.length];
  const style = previewOfferThemes[offer.theme] ?? previewOfferThemes.emerald;

  return (
    <section
      className="relative min-h-[330px] overflow-hidden rounded-[26px] bg-ink sm:min-h-[370px] lg:min-h-[410px]"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocusCapture={() => setPaused(true)}
      onBlurCapture={() => setPaused(false)}
      aria-roledescription="carousel"
      aria-label="Seasonal offers"
    >
      {offers.map((item, index) => (
        <Image
          key={item.slug}
          src={item.imageUrl ?? "/images/produce.jpg"}
          alt={index === slide ? item.title : ""}
          fill
          sizes="(max-width: 1024px) 100vw, 820px"
          priority={index === 0}
          aria-hidden={index !== slide}
          className={`object-cover transition-opacity duration-700 ${
            index === slide ? "opacity-100" : "opacity-0"
          }`}
        />
      ))}
      <div className="absolute inset-0 bg-gradient-to-r from-[#08241a]/92 via-[#08241a]/72 to-[#08241a]/10" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#08241a]/65 via-transparent to-transparent" />

      <div className="relative z-10 flex h-full min-h-[330px] flex-col justify-between p-5 sm:min-h-[370px] sm:p-7 lg:min-h-[410px] lg:p-8">
        <div className="flex items-start justify-between gap-3">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[9.5px] font-extrabold uppercase tracking-[0.12em] ${style.accent}`}
          >
            <SparkleIcon className="h-3 w-3" /> {offer.badge}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-2.5 py-1.5 text-[9.5px] font-semibold text-cream backdrop-blur">
            <span className="h-1.5 w-1.5 rounded-full bg-lime" /> Live now
          </span>
        </div>

        <div key={offer.slug} className="max-w-[440px] animate-fade-up">
          <p className="text-[9.5px] font-extrabold uppercase tracking-[0.17em] text-lime">
            {offer.eyebrow}
          </p>
          <h1
            aria-live="polite"
            className="mt-2 font-display text-[30px] font-semibold leading-[1.02] tracking-[-0.03em] text-cream text-shadow-hero sm:text-[38px] lg:text-[44px]"
          >
            {offer.title}
          </h1>
          <p className="mt-2.5 max-w-[390px] text-[11.5px] leading-relaxed text-cream/80 sm:text-[12.5px]">
            {offer.subtitle}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href={offer.href ?? "/offers"}
              className="press relative z-30 inline-flex h-10 items-center gap-2 rounded-full bg-lime px-4 text-[12px] font-extrabold text-brand-deep transition hover:bg-cream"
            >
              {offer.ctaLabel} <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
            <span className="hidden items-center gap-1 rounded-full border border-white/20 bg-white/10 px-3 py-2 text-[10px] font-bold text-cream backdrop-blur sm:inline-flex">
              <TruckIcon className="h-3.5 w-3.5 text-lime" /> 30-min delivery
            </span>
          </div>
        </div>

        <div className="relative z-30 mt-6 flex items-center justify-between">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Choose offer">
            {offers.map((item, index) => (
              <button
                key={item.slug}
                type="button"
                role="tab"
                aria-selected={index === slide}
                aria-label={`Show offer ${index + 1}: ${item.title}`}
                onClick={() => setSlide(index)}
                className={`h-1.5 rounded-full transition-all ${
                  index === slide ? "w-6 bg-lime" : "w-1.5 bg-cream/40 hover:bg-cream/70"
                }`}
              />
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSlide((value) => (value - 1 + offers.length) % offers.length)}
              className="press grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-white/10 text-cream backdrop-blur transition hover:bg-white/20"
              aria-label="Previous offer"
            >
              <ChevronLeftIcon className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setSlide((value) => (value + 1) % offers.length)}
              className="press grid h-8 w-8 place-items-center rounded-full border border-white/20 bg-white/10 text-cream backdrop-blur transition hover:bg-white/20"
              aria-label="Next offer"
            >
              <ChevronRightIcon className="h-4 w-4" />
            </button>
          </div>
        </div>

        <Link
          href={offer.href ?? "/offers"}
          tabIndex={-1}
          className="absolute inset-0 z-10 rounded-[26px]"
          aria-label={`${offer.title} — ${offer.ctaLabel}`}
        />
      </div>
    </section>
  );
}

export function MiniOfferCard({ offer }: { offer: Offer }) {
  const style = previewOfferThemes[offer.theme] ?? previewOfferThemes.indigo;
  return (
    <Link
      href={offer.href ?? "/offers"}
      className={`press group relative flex min-h-[150px] overflow-hidden rounded-[22px] bg-gradient-to-br ${style.panel} p-4 transition hover:-translate-y-0.5 hover:shadow-lift lg:min-h-0 lg:flex-1`}
    >
      {offer.imageUrl ? (
        <Image
          src={offer.imageUrl}
          alt=""
          width={360}
          height={360}
          className="absolute inset-y-0 right-0 h-full w-[46%] object-cover opacity-90 transition duration-700 group-hover:scale-105"
        />
      ) : null}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0a2319]/80 via-[#0a2319]/35 to-transparent" />
      <div className="relative z-10 flex max-w-[72%] flex-col">
        <span className="inline-flex w-fit items-center gap-1 rounded-full bg-white/15 px-2 py-1 text-[8.5px] font-extrabold uppercase tracking-[0.1em] text-cream backdrop-blur">
          {offer.badge}
        </span>
        <h3 className="mt-2 font-display text-[18px] font-semibold leading-[1.08] text-cream">
          {offer.title}
        </h3>
        <p className="mt-1 line-clamp-2 text-[10px] leading-relaxed text-cream/75">{offer.subtitle}</p>
        <span className="mt-auto inline-flex items-center gap-1 pt-2 text-[10px] font-extrabold text-lime">
          {offer.ctaLabel} <ArrowRightIcon className="h-3 w-3 transition group-hover:translate-x-0.5" />
        </span>
      </div>
    </Link>
  );
}
