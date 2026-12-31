"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Sparkles,
} from "lucide-react";
import { Product, SiteSettings, SlaSettings } from "@/lib/types";
import { formatRs } from "@/lib/utils";
import HeroFireBase from "./HeroFireBase";
import StatsStrip from "./StatsStrip";

interface CinematicDeckStageProps {
  hotelName: string;
  promisedMinutes?: number;
  heroHeadline?: string;
  heroSubheadline?: string;
  heroImages?: string[];
  settings?: SiteSettings;
  sla?: SlaSettings;
  menuProducts: Product[];
  dealProducts: Product[];
  specialProducts: Product[];
  specialTitle?: string;
  specialSubtitle?: string;
  onViewDetails: (product: Product) => void;
  onOrder: (product: Product) => void;
  onOpenDealsDrawer?: () => void;
}

const DEFAULT_HERO_IMAGES = [
  "/images/bg-charcoal-stage.jpg",
  "/images/dastarkhwan-table.jpg",
  "/images/bg-deals-stage.jpg",
];

interface MarqueeSectionProps {
  id: string;
  stepNumber: string;
  heading: string;
  subtitle: string;
  products: Product[];
  fallbackItems: Array<{ name: string; img: string; price?: number }>;
  dishShape: "circle" | "rounded";
  actionHref?: string;
  actionLabel?: string;
  speedSec?: number;
  reverse?: boolean;
  onOrder: (p: Product) => void;
}

/**
 * Zero-lag continuous horizontal looping marquee section.
 * - Pure borderless image + tiny clean dish name + compact price (NO bulky card boxes!)
 * - Hovering pauses the marquee and lifts the hovered dish upward
 * - ArrowLeft / ArrowRight keys step the focused/highlighted dish while hovered or focused
 * - Compact vertical height on mobile & desktop — ZERO empty scroll traps!
 */
function ProductMarqueeSection({
  id,
  stepNumber,
  heading,
  subtitle,
  products,
  fallbackItems,
  dishShape,
  actionHref,
  actionLabel,
  speedSec = 34,
  reverse = false,
  onOrder,
}: MarqueeSectionProps) {
  const [paused, setPaused] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const sectionRef = useRef<HTMLElement>(null);

  const items = useMemo(() => {
    if (products && products.length > 0) {
      // Ensure smooth continuous marquee even when only 1-3 items exist
      let base = [...products];
      while (base.length < 6) {
        base = [...base, ...products];
      }
      return base.map((p, i) => ({
        key: `${p.id}-${i}`,
        product: p,
        name: p.name,
        img: p.image_url || fallbackItems[i % fallbackItems.length]?.img || "/images/dish-dumba-karahi.jpg",
        price: p.base_price,
      }));
    }
    let fb = [...fallbackItems];
    while (fb.length < 6) {
      fb = [...fb, ...fallbackItems];
    }
    return fb.map((f, i) => ({
      key: `fb-${id}-${i}`,
      product: null as Product | null,
      name: f.name,
      img: f.img,
      price: f.price ?? 0,
    }));
  }, [products, fallbackItems, id]);

  const count = items.length;
  const imgShapeClass = dishShape === "circle" ? "rounded-full" : "rounded-2xl";

  // Keyboard ArrowLeft / ArrowRight support whenever user hovers OR focuses this marquee
  useEffect(() => {
    if (!paused && !keyboardFocused) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIdx((prev) => (prev === null ? 0 : (prev + 1) % count));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIdx((prev) => (prev === null ? count - 1 : (prev - 1 + count) % count));
      } else if (e.key === "Enter" && activeIdx !== null) {
        const chosen = items[activeIdx];
        if (chosen?.product) onOrder(chosen.product);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, keyboardFocused, count, activeIdx, items, onOrder]);

  const stepManual = (delta: 1 | -1) => {
    setPaused(true);
    setActiveIdx((prev) =>
      prev === null ? 0 : (prev + delta + count) % count
    );
  };

  return (
    <section
      ref={sectionRef}
      id={id}
      tabIndex={0}
      onFocus={() => setKeyboardFocused(true)}
      onBlur={() => setKeyboardFocused(false)}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        setPaused(false);
        setActiveIdx(null);
      }}
      className="relative w-full overflow-hidden bg-[#0a0a0b] border-t border-white/[0.08] py-12 sm:py-16 focus:outline-none"
    >
      {/* Subtle monochrome top glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top,rgba(255,255,255,0.06),transparent_60%)]"
      />

      {/* Compact Editorial Heading */}
      <div className="relative z-10 mx-auto max-w-6xl px-4 sm:px-6 mb-7 sm:mb-9 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="text-center sm:text-left space-y-1.5">
          <div className="inline-flex items-center gap-2 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-400">
            <span>{stepNumber}</span>
            <span className="h-1 w-1 rounded-full bg-white/40" />
            <span>Shinwari</span>
          </div>
          <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white">
            {heading}
          </h2>
          <p className="max-w-lg mx-auto sm:mx-0 text-xs sm:text-sm text-zinc-400">
            {subtitle}
          </p>
        </div>

        <div className="flex items-center justify-center sm:justify-end gap-2">
          <button
            type="button"
            onClick={() => stepManual(-1)}
            aria-label={`Previous ${heading} item`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white hover:text-zinc-950 transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => stepManual(1)}
            aria-label={`Next ${heading} item`}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-zinc-200 hover:bg-white hover:text-zinc-950 transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
          {actionHref && actionLabel && (
            <Link
              href={actionHref}
              className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 px-4 py-2 text-xs font-extrabold text-zinc-950 transition"
            >
              <span>{actionLabel}</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          )}
        </div>
      </div>

      {/* Continuous Looping Marquee Track (pure borderless image + tiny name) */}
      <div className="relative z-10 w-full overflow-hidden">
        {/* Soft left/right edge fade masks */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-20 z-20 bg-gradient-to-r from-[#0a0a0b] to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-20 z-20 bg-gradient-to-l from-[#0a0a0b] to-transparent"
        />

        <div
          className="flex w-max items-start gap-6 sm:gap-9 py-4 px-4"
          style={{
            animation: `${reverse ? "shinwari-marquee-rev" : "shinwari-marquee"} ${speedSec}s linear infinite`,
            animationPlayState: paused ? "paused" : "running",
          }}
        >
          {[...items, ...items].map((item, idx) => {
            const logicalIdx = idx % count;
            const isHighlighted = activeIdx === logicalIdx;
            return (
              <button
                key={`${item.key}-${idx}`}
                type="button"
                onMouseEnter={() => {
                  setPaused(true);
                  setActiveIdx(logicalIdx);
                }}
                onClick={() => {
                  if (item.product) onOrder(item.product);
                }}
                aria-label={item.name}
                className={`group flex flex-col items-center gap-2.5 shrink-0 bg-transparent border-0 p-0 focus:outline-none transition-transform duration-300 ease-out cursor-pointer ${
                  isHighlighted
                    ? "-translate-y-3 scale-105"
                    : "hover:-translate-y-3 hover:scale-105"
                }`}
              >
                <div
                  className={`relative h-32 w-32 sm:h-40 sm:w-40 lg:h-48 lg:w-48 overflow-hidden bg-zinc-900 shadow-[0_18px_40px_rgba(0,0,0,0.72)] transition-all duration-300 ${imgShapeClass} ${
                    isHighlighted
                      ? "ring-2 ring-white shadow-[0_26px_55px_rgba(255,255,255,0.16)]"
                      : "ring-1 ring-white/15 group-hover:ring-2 group-hover:ring-white/80"
                  }`}
                >
                  <img
                    src={item.img}
                    alt={item.name}
                    loading="lazy"
                    decoding="async"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                </div>
                <div className="max-w-[136px] sm:max-w-[168px] text-center space-y-0.5">
                  <div
                    className={`truncate text-xs sm:text-sm font-bold transition-colors ${
                      isHighlighted ? "text-white" : "text-zinc-200 group-hover:text-white"
                    }`}
                  >
                    {item.name}
                  </div>
                  {item.price > 0 && (
                    <div className="font-mono text-[11px] font-semibold text-zinc-400 group-hover:text-zinc-200">
                      {formatRs(item.price)}
                    </div>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default function CinematicDeckStage({
  hotelName,
  promisedMinutes = 35,
  heroHeadline = "Authentic Peshawari Karahi, Delivered Piping Hot.",
  heroSubheadline = "Fresh mutton, live charcoal tikka, and blistering roghni naan — backed by our 35-minute On-Time Guarantee.",
  heroImages,
  settings,
  sla,
  menuProducts,
  dealProducts,
  specialProducts,
  specialTitle = "Chef's Signature Cuts",
  specialSubtitle = "Rare iron-wok specialties & charcoal-seared cuts prepared fresh to order.",
  onOrder,
  onOpenDealsDrawer,
}: CinematicDeckStageProps) {
  const slides = useMemo(() => {
    const clean = (heroImages || []).filter(Boolean);
    return clean.length > 0 ? clean : DEFAULT_HERO_IMAGES;
  }, [heroImages]);

  const [slideIdx, setSlideIdx] = useState(0);

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => {
      setSlideIdx((prev) => (prev + 1) % slides.length);
    }, 5200);
    return () => clearInterval(t);
  }, [slides.length]);

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      {/* 1. Hero Section + Full Glowing Fire Base */}
      <section className="relative w-full bg-[#0a0a0b]">
        <div className="relative min-h-[78svh] sm:h-[90vh] sm:min-h-[580px] sm:max-h-[820px] w-full flex flex-col justify-between overflow-hidden">
          <AnimatePresence mode="sync">
            <motion.img
              key={`${slides[slideIdx]}-${slideIdx}`}
              src={slides[slideIdx]}
              alt={hotelName}
              initial={{ opacity: 0, scale: 1.05 }}
              animate={{ opacity: 0.78, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeInOut" }}
              loading="eager"
              decoding="async"
              fetchPriority={slideIdx === 0 ? "high" : "auto"}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </AnimatePresence>

          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a0b]/70 via-[#0a0a0b]/25 to-[#0a0a0b]/72" />

          {/* Hero Text Content */}
          <div className="relative z-20 flex-1 flex flex-col items-center justify-start sm:justify-center mx-auto max-w-4xl px-4 sm:px-6 pt-24 sm:pt-24 pb-10 sm:pb-6 text-center">
            <span className="inline-flex w-fit max-w-[92vw] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#0d0d0f]/80 border border-white/25 px-3.5 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.13em] sm:tracking-[0.2em] text-white backdrop-blur-md shadow-lg">
              <Flame className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
              <span>{promisedMinutes}m Guarantee · Live Charcoal</span>
            </span>
            <h1 className="mt-3 sm:mt-4 font-display text-[33px] sm:text-5xl lg:text-[62px] xl:text-[68px] font-black tracking-tight text-white drop-shadow-2xl leading-[1.06]">
              {heroHeadline}
            </h1>
            <p className="mt-3 sm:mt-4 max-w-md sm:max-w-xl mx-auto text-xs sm:text-base text-zinc-100/90 leading-relaxed">
              {heroSubheadline}
            </p>
            <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => scrollToId("menu")}
                className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-7 py-3 text-sm font-extrabold text-zinc-950 shadow-2xl transition hover:scale-105"
              >
                Explore Menu <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDealsDrawer ? onOpenDealsDrawer() : scrollToId("deals")
                }
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:scale-105"
              >
                <Sparkles className="h-4 w-4 text-white" />
                Our Deals
              </button>
            </div>

            {slides.length > 1 && (
              <div className="mt-6 flex items-center justify-center gap-2">
                {slides.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSlideIdx(i)}
                    aria-label={`Slide ${i + 1}`}
                    className={`h-1.5 rounded-full transition-all ${
                      i === slideIdx
                        ? "w-7 bg-white"
                        : "w-1.5 bg-white/40 hover:bg-white/75"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          <div className="relative z-10 w-full -mt-20 sm:-mt-28 lg:-mt-32">
            <HeroFireBase />
          </div>
        </div>

        {settings && sla && (
          <div className="relative z-20 w-full">
            <StatsStrip settings={settings} sla={sla} />
          </div>
        )}
      </section>

      {/* 2. Continuous Looping Marquee: Full Kitchen Menu */}
      <ProductMarqueeSection
        id="menu"
        stepNumber="01"
        heading="Full Kitchen Menu"
        subtitle="Hover to pause & use arrow keys to browse — click any dish to order."
        products={menuProducts}
        fallbackItems={[
          { name: "Mutton Karahi", img: "/images/hero-karahi.jpg" },
          { name: "Live Charcoal BBQ", img: "/images/hero-bbq.jpg" },
          { name: "Chicken Karahi", img: "/images/hero-chicken-karahi.jpg" },
          { name: "Hot Spread", img: "/images/hero-spread.jpg" },
        ]}
        dishShape="circle"
        actionHref="/menu"
        actionLabel="Browse Full Menu"
        speedSec={32}
        onOrder={onOrder}
      />

      {/* 3. Continuous Looping Marquee: Our Deals */}
      <ProductMarqueeSection
        id="deals"
        stepNumber="02"
        heading="Our Deals"
        subtitle="Family feasts, sizzling BBQ platters & value karahi combos."
        products={dealProducts}
        fallbackItems={[
          { name: "Family Feast", img: "/images/cat-deals-feast.jpg" },
          { name: "BBQ Platter", img: "/images/cat-deals-platter.jpg" },
          { name: "Karahi Combo", img: "/images/cat-chef-dumba.jpg" },
          { name: "Group Deal", img: "/images/dish-family-deal.jpg" },
        ]}
        dishShape="rounded"
        actionHref="/deals"
        actionLabel="View All Deals"
        speedSec={36}
        reverse
        onOrder={onOrder}
      />

      {/* 4. Continuous Looping Marquee: Chef's Signature Cuts */}
      <ProductMarqueeSection
        id="specialties"
        stepNumber="03"
        heading={specialTitle}
        subtitle={specialSubtitle}
        products={specialProducts}
        fallbackItems={[
          { name: "Dumba Karahi", img: "/images/cat-chef-dumba.jpg" },
          { name: "Lamb Ribs", img: "/images/cat-chef-tikka.jpg" },
          { name: "Mutton Special", img: "/images/dish-mutton-karahi.jpg" },
          { name: "Chef Platter", img: "/images/cat-deals-platter.jpg" },
        ]}
        dishShape="circle"
        speedSec={30}
        onOrder={onOrder}
      />
    </>
  );
}
