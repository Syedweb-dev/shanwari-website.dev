"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Plus,
  Search,
  Sparkles,
  X,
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

interface DishLayerProps {
  active: boolean;
  stepNumber: string;
  heading: string;
  subtitle: string;
  bgImageSrc: string;
  tint: string;
  accent: string;
  products: Product[];
  dishShape: "circle" | "rounded";
  actionHref?: string;
  actionLabel?: string;
  onOrder: (p: Product) => void;
  localProgress: number;
  headingFrac: number;
  holdFrac: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

function DeckDishLayer({
  active,
  stepNumber,
  heading,
  subtitle,
  bgImageSrc,
  tint,
  accent,
  products,
  dishShape,
  actionHref,
  actionLabel,
  onOrder,
  localProgress,
  headingFrac,
  holdFrac,
}: DishLayerProps) {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const manualRef = useRef(false);

  useEffect(() => {
    if (!active) {
      manualRef.current = false;
      setIdx(0);
    }
  }, [active]);

  const visibleProducts = query.trim()
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(query.toLowerCase()) ||
          (p.description || "").toLowerCase().includes(query.toLowerCase())
      )
    : products;
  const count = visibleProducts.length;

  const fadeOutEnd = Math.max(0.08, headingFrac);
  const introOnly = 1 - clamp01((localProgress - fadeOutEnd * 0.6) / (fadeOutEnd * 0.4));
  const itemsReveal = clamp01((localProgress - fadeOutEnd * 0.72) / 0.08);
  const itemsSpan = Math.max(0.15, 1 - headingFrac - holdFrac);
  const itemScrollProgress = clamp01((localProgress - headingFrac) / itemsSpan);

  const exactStep = count > 1 ? itemScrollProgress * count : 0;
  const scrollIdx = count > 1 ? Math.min(count - 1, Math.max(0, Math.floor(exactStep))) : 0;
  const stepFill = count > 1 ? clamp01(exactStep - scrollIdx) : 1;

  useEffect(() => {
    if (!active || count <= 1 || query.trim() || manualRef.current) return;
    if (scrollIdx !== idx) {
      setDir(scrollIdx > idx ? 1 : -1);
      setIdx(scrollIdx);
    }
  }, [active, scrollIdx, count, query, idx]);

  const go = useCallback(
    (d: 1 | -1) => {
      if (count <= 1) return;
      manualRef.current = true;
      setDir(d);
      setIdx((p) => (p + d + count) % count);
    },
    [count]
  );

  const jumpItem = useCallback(
    (targetIdx: number) => {
      if (targetIdx === idx) return;
      manualRef.current = true;
      setDir(targetIdx > idx ? 1 : -1);
      setIdx(targetIdx);
    },
    [idx]
  );

  useEffect(() => {
    if (!active || count <= 1) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        go(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active, count, go]);

  const safeIdx = Math.min(idx, Math.max(0, count - 1));
  const current = visibleProducts[safeIdx] || null;
  const shapeClass =
    dishShape === "circle"
      ? "rounded-full h-52 w-52 sm:h-72 sm:w-72 lg:h-[340px] lg:w-[340px]"
      : "rounded-3xl aspect-[4/3] w-64 sm:w-[350px] lg:w-[420px]";

  const variations = Array.isArray(current?.variations) ? current.variations : [];
  const addons = Array.isArray(current?.addons) ? current.addons : [];

  return (
    /* 100% opaque warm roasted-walnut base prevents ANY text bleed/ghosting from previous section */
    <div className="relative h-full w-full flex flex-col justify-center overflow-hidden bg-[#221811]">
      <img
        src={bgImageSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover opacity-90"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: tint }}
      />

      {/* Beat 1: Simple, clear Editorial Section Announcement */}
      <div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center will-change-[opacity,transform]"
        style={{
          opacity: introOnly,
          transform: `translate3d(0, ${(1 - introOnly) * -16}px, 0) scale(${0.97 + introOnly * 0.03})`,
          visibility: introOnly > 0.01 ? "visible" : "hidden",
        }}
      >
        <div
          className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#1b120c]/75 px-4 py-1 text-[11px] font-bold uppercase tracking-[0.26em]"
          style={{ color: accent }}
        >
          <span>{stepNumber}</span>
          <span className="h-1 w-1 rounded-full bg-white/45" />
          <span>Next Section</span>
        </div>
        <h2 className="mt-4 font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl">
          {heading}
        </h2>
        <div
          className="mt-4 h-[2px] w-20 rounded-full opacity-95"
          style={{ backgroundColor: accent }}
        />
        <p className="mt-4 max-w-xl text-sm sm:text-base text-amber-50/90 leading-relaxed">
          {subtitle}
        </p>
      </div>

      {/* Beat 2–3: Dish Showcase */}
      <div
        className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 pt-16 sm:pt-20 pb-8 flex flex-col justify-center will-change-[opacity,transform]"
        style={{
          opacity: itemsReveal,
          transform: `translate3d(0, ${(1 - itemsReveal) * 20}px, 0)`,
          visibility: itemsReveal > 0.01 ? "visible" : "hidden",
          pointerEvents: itemsReveal > 0.5 && active ? "auto" : "none",
        }}
      >
        <div className="text-center mb-3 sm:mb-5">
          <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white drop-shadow-lg">
            {heading}
          </h2>
        </div>

        {!current ? (
          <div className="mx-auto max-w-md text-center space-y-3">
            <p className="text-sm text-white/80">
              No dish matched &ldquo;{query}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded-full bg-gold px-5 py-2 text-xs font-extrabold text-zinc-950"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-10 items-center">
            <div className="lg:col-span-5 order-2 lg:order-1 text-center lg:text-left space-y-2.5">
              <div className="flex flex-col items-center lg:items-start gap-1.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-[#1a110b]/70 border border-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
                  <span>
                    {String(safeIdx + 1).padStart(2, "0")} /{" "}
                    {String(count).padStart(2, "0")}
                  </span>
                  {current.deal_badge ? (
                    <span className="text-amber-300">· {current.deal_badge}</span>
                  ) : null}
                </div>

                {count > 1 && (
                  <div className="flex items-center gap-1.5 w-full max-w-[240px] justify-center lg:justify-start">
                    {visibleProducts.slice(0, 12).map((p, i) => {
                      const isDone = i < safeIdx;
                      const isCurr = i === safeIdx;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => jumpItem(i)}
                          aria-label={`Dish ${i + 1}: ${p.name}`}
                          className="relative h-1.5 flex-1 rounded-full bg-white/25 overflow-hidden"
                        >
                          <span
                            className="absolute inset-y-0 left-0 rounded-full transition-[width] duration-150"
                            style={{
                              backgroundColor: accent,
                              width: isDone
                                ? "100%"
                                : isCurr
                                ? `${manualRef.current ? 100 : Math.max(18, stepFill * 100)}%`
                                : "0%",
                            }}
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait">
                <motion.div
                  key={`${current.id}-meta`}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2"
                >
                  <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow">
                    {current.name}
                  </h3>

                  {current.description && (
                    <div className="max-h-20 sm:max-h-24 overflow-y-auto pr-1 text-xs sm:text-sm text-amber-50/90 leading-relaxed max-w-md mx-auto lg:mx-0">
                      {current.description}
                    </div>
                  )}

                  {(variations.length > 0 || addons.length > 0) && (
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 pt-0.5">
                      {variations.slice(0, 4).map((v) => (
                        <span
                          key={v.label}
                          className="rounded-full bg-[#1a110b]/60 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100"
                        >
                          {v.label}
                        </span>
                      ))}
                      {addons.length > 0 && (
                        <span className="rounded-full bg-amber-500/25 border border-amber-400/35 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                          +{addons.length} Extra Add-on{addons.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  )}

                  <div
                    className="text-2xl sm:text-3xl font-black pt-0.5"
                    style={{ color: accent }}
                  >
                    {formatRs(current.base_price)}
                  </div>

                  <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
                    <button
                      type="button"
                      onClick={() => onOrder(current)}
                      className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-6 py-2.5 text-xs sm:text-sm font-extrabold text-zinc-950 shadow-lg transition hover:scale-105 active:scale-95"
                    >
                      <Plus className="h-4 w-4" />
                      Order Now
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="pt-1.5 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                {count > 1 && (
                  <>
                    <button
                      type="button"
                      onClick={() => go(-1)}
                      aria-label="Previous dish"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1a110b]/70 hover:bg-[#1a110b] border border-white/25 text-white shadow transition hover:scale-105 active:scale-95"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => go(1)}
                      aria-label="Next dish"
                      className="flex h-10 w-10 items-center justify-center rounded-full bg-[#1a110b]/70 hover:bg-[#1a110b] border border-white/25 text-white shadow transition hover:scale-105 active:scale-95"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </>
                )}
                <div className="relative flex-1 min-w-[140px] max-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/55 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setIdx(0);
                    }}
                    placeholder="Search..."
                    className="w-full rounded-full bg-[#1a110b]/70 border border-white/20 pl-8 pr-7 py-2 text-xs text-white placeholder-white/55 focus:outline-none focus:border-amber-400/60"
                  />
                  {query && (
                    <button
                      type="button"
                      onClick={() => setQuery("")}
                      aria-label="Clear search"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-white/60 hover:text-white"
                    >
                      <X className="h-3 w-3" />
                    </button>
                  )}
                </div>
              </div>

              {actionHref && actionLabel && (
                <div>
                  <Link
                    href={actionHref}
                    className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.14em] text-amber-300 hover:text-amber-200 underline underline-offset-4"
                  >
                    {actionLabel} →
                  </Link>
                </div>
              )}
            </div>

            <div className="lg:col-span-7 order-1 lg:order-2 flex items-center justify-center">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${current.id}-dish`}
                  initial={{ opacity: 0, x: dir * 44, scale: 0.94 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: dir * -44, scale: 0.94 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => onOrder(current)}
                  className={`relative cursor-pointer overflow-hidden shadow-[0_32px_70px_-14px_rgba(0,0,0,0.75)] ring-4 ring-amber-200/20 transition-transform duration-300 hover:scale-[1.03] ${shapeClass}`}
                >
                  <img
                    src={current.image_url}
                    alt={current.name}
                    className="h-full w-full object-cover"
                  />
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/**
 * Clean 2-part Homepage Showcase:
 *  Part A (Normal Vertical Flow):
 *    - Hero Slideshow with Headline & CTA
 *    - Live WebGL Fire Base anchored strictly along the BOTTOM border (never cuts across headline!)
 *    - StatsStrip cleanly BELOW the fire seam (100% visible, zero cutoff!)
 *  Part B (Locked Static 100vh In-Place Deck):
 *    - 01 · Full Kitchen Menu -> 02 · Our Deals -> 03 · Chef's Signature Cuts
 *    - Each layer uses an opaque roasted-walnut base so ZERO text bleeds/ghosts from previous layer!
 */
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
  specialSubtitle = "Traditional namkeen dumba karahi & smoky seekh kebab.",
  onOrder,
  onOpenDealsDrawer,
}: CinematicDeckStageProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const [progress, setProgress] = useState(0);
  const [slideIdx, setSlideIdx] = useState(0);

  const slides = useMemo(() => {
    const cleaned = (heroImages || []).filter(
      (u) => typeof u === "string" && u.trim().length > 0
    );
    return cleaned.length > 0 ? cleaned : DEFAULT_HERO_IMAGES;
  }, [heroImages]);

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => {
      setSlideIdx((p) => (p + 1) % slides.length);
    }, 5200);
    return () => clearInterval(t);
  }, [slides.length]);

  const timeline = useMemo(() => {
    const headVh = 44;
    const perItemVh = 66;
    const holdVh = 22;

    const menuCount = Math.max(1, menuProducts.length);
    const dealCount = Math.max(1, dealProducts.length);
    const specCount = Math.max(1, specialProducts.length);

    const menuVh = headVh + menuCount * perItemVh + holdVh;
    const dealVh = headVh + dealCount * perItemVh + holdVh;
    const specVh = headVh + specCount * perItemVh + holdVh;

    const totalVh = menuVh + dealVh + specVh;
    const menuEnd = menuVh / totalVh;
    const dealStart = menuEnd;
    const dealEnd = (menuVh + dealVh) / totalVh;
    const specStart = dealEnd;

    return {
      totalVh,
      menuEnd,
      menuHeadFrac: headVh / menuVh,
      menuHoldFrac: holdVh / menuVh,
      dealStart,
      dealEnd,
      dealHeadFrac: headVh / dealVh,
      dealHoldFrac: holdVh / dealVh,
      specStart,
      specHeadFrac: headVh / specVh,
      specHoldFrac: holdVh / specVh,
    };
  }, [menuProducts.length, dealProducts.length, specialProducts.length]);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let targetP = 0;
    let smoothP = 0;
    let lastCommittedP = -1;
    let rafId: number | null = null;

    const readScroll = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      targetP = clamp01(-rect.top / scrollable);
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    const tick = () => {
      const diff = targetP - smoothP;
      smoothP = Math.abs(diff) < 0.0012 ? targetP : smoothP + diff * 0.16;

      if (Math.abs(smoothP - lastCommittedP) >= 0.0015 || smoothP === targetP) {
        lastCommittedP = smoothP;
        setProgress(smoothP);
      }

      if (Math.abs(targetP - smoothP) >= 0.0012) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    readScroll();
    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", readScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", readScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Crisp opaque swap: outgoing layer fades out immediately so NO ghost text shows behind incoming layer
  const fadeW = 0.036;
  const dealIn = clamp01((progress - (timeline.dealStart - fadeW * 0.5)) / fadeW);
  const specIn = clamp01((progress - (timeline.specStart - fadeW * 0.5)) / fadeW);

  const activeStage =
    progress >= timeline.specStart ? 2 : progress >= timeline.dealStart ? 1 : 0;

  const jumpTo = (targetP: number) => {
    const outer = outerRef.current;
    if (!outer) return;
    const scrollable = outer.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: outer.offsetTop + targetP * scrollable,
      behavior: "smooth",
    });
  };

  const scrollToDeck = (offsetP = 0) => {
    const outer = outerRef.current;
    if (!outer) return;
    const scrollable = Math.max(0, outer.offsetHeight - window.innerHeight);
    window.scrollTo({
      top: outer.offsetTop + offsetP * scrollable,
      behavior: "smooth",
    });
  };

  return (
    <>
      {/* PART A: Hero Image Slideshow + Properly Placed Fire Border + StatsStrip */}
      <section className="relative w-full overflow-hidden bg-[#1f1610]">
        <div className="relative min-h-[76vh] sm:min-h-[82vh] w-full flex flex-col items-center justify-center overflow-hidden">
          <AnimatePresence mode="sync">
            <motion.img
              key={`${slides[slideIdx]}-${slideIdx}`}
              src={slides[slideIdx]}
              alt={hotelName}
              initial={{ opacity: 0, scale: 1.05 }}
              animate={{ opacity: 0.78, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 1.1, ease: "easeInOut" }}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </AnimatePresence>

          {/* Warm balanced scrim so text pops without turning screen gloomy black */}
          <div className="absolute inset-0 bg-gradient-to-b from-[#1f1610]/70 via-[#1f1610]/35 to-[#1f1610]/85" />

          {/* Hero Copy */}
          <div className="relative z-20 mx-auto max-w-4xl px-5 pt-24 pb-28 text-center">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#1a110b]/70 border border-amber-400/35 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300 backdrop-blur-sm">
              <Flame className="h-3.5 w-3.5" />
              {promisedMinutes}m On-Time Guarantee · Live Charcoal
            </span>
            <h1 className="mt-5 font-display text-3xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl leading-[1.06]">
              {heroHeadline}
            </h1>
            <p className="mt-4 max-w-xl mx-auto text-sm sm:text-base text-amber-50/90 leading-relaxed">
              {heroSubheadline}
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => scrollToDeck(0.01)}
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-7 py-3 text-sm font-extrabold text-zinc-950 shadow-2xl transition hover:scale-105"
              >
                Explore Menu <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDealsDrawer
                    ? onOpenDealsDrawer()
                    : scrollToDeck(timeline.dealStart + 0.01)
                }
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3 text-sm font-bold text-white backdrop-blur-sm transition hover:scale-105"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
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
                        ? "w-7 bg-amber-400"
                        : "w-1.5 bg-white/40 hover:bg-white/75"
                    }`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Live WebGL Fire Base anchored strictly to the BOTTOM EDGE (never crosses the headline!) */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 h-28 sm:h-36 overflow-hidden">
            <HeroFireBase />
          </div>
        </div>

        {/* Stats Strip sitting cleanly BELOW the Fire Seam in normal vertical flow */}
        {settings && sla && (
          <div className="relative z-20 w-full">
            <StatsStrip settings={settings} sla={sla} />
          </div>
        )}
      </section>

      {/* PART B: Locked Static 100vh Showcase Deck (Menu -> Our Deals -> Chef's Signature Cuts) */}
      <section
        id="hero-stage"
        ref={outerRef}
        style={{ height: `${timeline.totalVh}vh` }}
        className="relative w-full bg-[#221811]"
        aria-label="Menu and deals showcase"
      >
        <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#221811]">
          {/* LAYER 1: 01 · Full Kitchen Menu */}
          <div
            id="menu"
            className="absolute inset-0 z-10 will-change-[opacity,transform]"
            style={{
              opacity: dealIn > 0.02 ? Math.max(0, 1 - dealIn * 1.6) : 1,
              visibility: dealIn < 0.92 ? "visible" : "hidden",
              pointerEvents: activeStage === 0 && dealIn < 0.25 ? "auto" : "none",
            }}
          >
            <DeckDishLayer
              active={activeStage === 0}
              stepNumber="01"
              heading="Full Kitchen Menu"
              subtitle="Fresh mutton karahi, charcoal tikka & hand-beaten naan straight from our iron wok."
              bgImageSrc="/images/dastarkhwan-table.jpg"
              tint="linear-gradient(135deg, rgba(34,22,14,0.62) 0%, rgba(44,28,18,0.42) 55%, rgba(28,18,12,0.66) 100%)"
              accent="#fbbf24"
              products={menuProducts}
              dishShape="circle"
              actionHref="/menu"
              actionLabel="Browse Full Menu Grid"
              onOrder={onOrder}
              localProgress={clamp01(progress / Math.max(0.01, timeline.menuEnd))}
              headingFrac={timeline.menuHeadFrac}
              holdFrac={timeline.menuHoldFrac}
            />
          </div>

          {/* LAYER 2: 02 · Our Deals */}
          <div
            id="deals"
            className="absolute inset-0 z-20 will-change-[opacity,transform]"
            style={{
              opacity: dealIn * (specIn > 0.02 ? Math.max(0, 1 - specIn * 1.6) : 1),
              transform: `translate3d(0, ${(1 - dealIn) * 20}px, 0)`,
              visibility: dealIn > 0.01 && specIn < 0.92 ? "visible" : "hidden",
              pointerEvents: activeStage === 1 && dealIn > 0.5 && specIn < 0.25 ? "auto" : "none",
            }}
          >
            <DeckDishLayer
              active={activeStage === 1}
              stepNumber="02"
              heading="Our Deals"
              subtitle="Complete Shinwari combo platters, karahi packages & cold drink bundles."
              bgImageSrc="/images/bg-deals-stage.jpg"
              tint="linear-gradient(135deg, rgba(38,22,14,0.60) 0%, rgba(50,28,16,0.40) 55%, rgba(30,18,11,0.66) 100%)"
              accent="#fb923c"
              products={dealProducts}
              dishShape="rounded"
              actionHref="/deals"
              actionLabel="View All Deals"
              onOrder={onOrder}
              localProgress={clamp01((progress - timeline.dealStart) / Math.max(0.01, timeline.dealEnd - timeline.dealStart))}
              headingFrac={timeline.dealHeadFrac}
              holdFrac={timeline.dealHoldFrac}
            />
          </div>

          {/* LAYER 3: 03 · Chef's Signature Cuts */}
          <div
            id="specialties"
            className="absolute inset-0 z-30 will-change-[opacity,transform]"
            style={{
              opacity: specIn,
              transform: `translate3d(0, ${(1 - specIn) * 20}px, 0)`,
              visibility: specIn > 0.01 ? "visible" : "hidden",
              pointerEvents: activeStage === 2 && specIn > 0.5 ? "auto" : "none",
            }}
          >
            <DeckDishLayer
              active={activeStage === 2}
              stepNumber="03"
              heading={specialTitle}
              subtitle={specialSubtitle}
              bgImageSrc="/images/bg-charcoal-stage.jpg"
              tint="linear-gradient(135deg, rgba(36,20,13,0.62) 0%, rgba(48,24,16,0.42) 55%, rgba(28,16,10,0.66) 100%)"
              accent="#f87171"
              products={specialProducts}
              dishShape="rounded"
              onOrder={onOrder}
              localProgress={clamp01((progress - timeline.specStart) / Math.max(0.01, 1 - timeline.specStart))}
              headingFrac={timeline.specHeadFrac}
              holdFrac={timeline.specHoldFrac}
            />
          </div>

          {/* Right-edge Stage Switcher Dots */}
          <div className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5">
            {[
              { label: "Menu", p: 0.01, s: 0 },
              { label: "Our Deals", p: timeline.dealStart + 0.015, s: 1 },
              { label: "Specials", p: timeline.specStart + 0.015, s: 2 },
            ].map((item) => {
              const isAct = activeStage === item.s;
              return (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => jumpTo(item.p)}
                  className="group flex items-center gap-2 focus:outline-none"
                  aria-label={`Jump to ${item.label}`}
                >
                  <span
                    className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#1a110b]/85 border border-white/15 transition ${
                      isAct
                        ? "opacity-100 text-amber-300"
                        : "opacity-0 group-hover:opacity-100 text-white"
                    }`}
                  >
                    {item.label}
                  </span>
                  <span
                    className={`block rounded-full transition-all duration-200 ${
                      isAct
                        ? "w-2 h-6 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.75)]"
                        : "w-1.5 h-1.5 bg-white/40 group-hover:bg-white/80"
                    }`}
                  />
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </>
  );
}
