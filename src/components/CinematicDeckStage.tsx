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

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

interface StickyDishSectionProps {
  id: string;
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
}

/**
 * Independent vertical-scroll-in -> sticky-lock -> in-place dish stepping -> vertical-scroll-out section.
 * Because every section is its own DOM block, ZERO ghost/blurred text from previous sections can ever appear!
 */
function StickyDishSection({
  id,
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
}: StickyDishSectionProps) {
  const outerRef = useRef<HTMLElement>(null);
  const [progress, setProgress] = useState(0);
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);
  const manualRef = useRef(false);

  const visibleProducts = query.trim()
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(query.toLowerCase()) ||
          (p.description || "").toLowerCase().includes(query.toLowerCase())
      )
    : products;
  const count = Math.max(1, visibleProducts.length);

  // Dynamic height based strictly on actual item count inside this section
  const headVh = 48;
  const perItemVh = 66;
  const holdVh = 22;
  const effHeadVh = isMobile ? Math.round(headVh * 0.58) : headVh;
  const effPerItemVh = isMobile ? Math.round(perItemVh * 0.56) : perItemVh;
  const effHoldVh = isMobile ? Math.round(holdVh * 0.45) : holdVh;
  const totalVh = effHeadVh + count * effPerItemVh + effHoldVh;
  const headFrac = effHeadVh / totalVh;
  const holdFrac = effHoldVh / totalVh;

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let rafId: number | null = null;
    const update = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      const p = clamp01(-rect.top / scrollable);
      setProgress(p);
      if (p < 0.02 || p > 0.98) {
        manualRef.current = false;
      }
      rafId = null;
    };

    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, []);

  // Beat 1: Smooth editorial heading splash that glides clearly UP and away
  // Beat 2: Dish showcase slides cleanly UP into place with zero abrupt cut
  const rawIntroOut = clamp01((progress - headFrac * 0.45) / (headFrac * 0.55));
  const easedIntroOut = rawIntroOut * rawIntroOut * (3 - 2 * rawIntroOut);
  const introOnly = 1 - easedIntroOut;

  const rawItemsIn = clamp01((progress - headFrac * 0.58) / Math.max(0.16, headFrac * 0.52));
  const itemsReveal = rawItemsIn * rawItemsIn * (3 - 2 * rawItemsIn);
  const itemsSpan = Math.max(0.15, 1 - headFrac - holdFrac);
  const itemScrollProgress = clamp01((progress - headFrac) / itemsSpan);

  const exactStep = visibleProducts.length > 1 ? itemScrollProgress * visibleProducts.length : 0;
  const scrollIdx =
    visibleProducts.length > 1
      ? Math.min(visibleProducts.length - 1, Math.max(0, Math.floor(exactStep)))
      : 0;
  const stepFill = visibleProducts.length > 1 ? clamp01(exactStep - scrollIdx) : 1;

  useEffect(() => {
    if (visibleProducts.length <= 1 || query.trim() || manualRef.current) return;
    if (scrollIdx !== idx) {
      setDir(scrollIdx > idx ? 1 : -1);
      setIdx(scrollIdx);
    }
  }, [scrollIdx, visibleProducts.length, query, idx]);

  const go = useCallback(
    (d: 1 | -1) => {
      if (visibleProducts.length <= 1) return;
      manualRef.current = true;
      setDir(d);
      setIdx((p) => (p + d + visibleProducts.length) % visibleProducts.length);
    },
    [visibleProducts.length]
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

  const safeIdx = Math.min(idx, Math.max(0, visibleProducts.length - 1));
  const current = visibleProducts[safeIdx] || null;
  const shapeClass =
    dishShape === "circle"
      ? "rounded-full h-44 w-44 sm:h-72 sm:w-72 lg:h-[340px] lg:w-[340px]"
      : "rounded-3xl aspect-[4/3] w-56 sm:w-[350px] lg:w-[420px]";

  const variations = Array.isArray(current?.variations) ? current.variations : [];
  const addons = Array.isArray(current?.addons) ? current.addons : [];

  return (
    <section
      id={id}
      ref={outerRef}
      style={{ height: `${totalVh}vh` }}
      className="relative w-full bg-[#0d0d0f]"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0d0d0f] flex flex-col justify-center">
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

        {/* Beat 1: Centered Editorial Section Announcement */}
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center will-change-[opacity,transform]"
          style={{
            opacity: introOnly,
            transform: `translate3d(0, ${(1 - introOnly) * -96}px, 0) scale(${0.90 + introOnly * 0.10})`,
            visibility: introOnly > 0.01 ? "visible" : "hidden",
          }}
        >
          <div
            className="inline-flex items-center gap-2 rounded-full border border-white/25 bg-[#1b120c]/75 px-4 py-1 text-[11px] font-bold uppercase tracking-[0.26em]"
            style={{ color: accent }}
          >
            <span>{stepNumber}</span>
            <span className="h-1 w-1 rounded-full bg-white/45" />
            <span>Section</span>
          </div>
          <h2 className="mt-4 font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl">
            {heading}
          </h2>
          <div
            className="mt-4 h-[2px] w-20 rounded-full opacity-95"
            style={{ backgroundColor: accent }}
          />
          <p className="mt-4 max-w-xl text-sm sm:text-base text-zinc-100/90 leading-relaxed">
            {subtitle}
          </p>

          {id === "deals" && (
            <>
              {/* Desktop: Balanced 2D floating food frames & combo tags around edges (auto-exit with Beat 1) */}
              <div className="hidden lg:block pointer-events-none absolute inset-0 overflow-hidden">
                {/* Left Top: Dumba Karahi */}
                <div className="absolute left-[5%] top-[18%] flex items-center gap-3 rounded-2xl border border-white/20 bg-[#0d0d0f]/80 p-2 pr-4 backdrop-blur-md shadow-2xl -rotate-6">
                  <img
                    src="/images/dish-dumba-karahi.jpg"
                    alt=""
                    className="h-16 w-16 rounded-xl object-cover ring-1 ring-white/20"
                  />
                  <div className="text-left">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                      Iron Wok
                    </div>
                    <div className="text-xs font-extrabold text-white">
                      Karahi Combos
                    </div>
                  </div>
                </div>

                {/* Left Bottom: BBQ Platter */}
                <div className="absolute left-[8%] bottom-[16%] flex items-center gap-3 rounded-2xl border border-white/20 bg-[#0d0d0f]/80 p-2 pr-4 backdrop-blur-md shadow-2xl rotate-3">
                  <img
                    src="/images/dish-bbq-platter.jpg"
                    alt=""
                    className="h-20 w-20 rounded-xl object-cover ring-1 ring-white/20"
                  />
                  <div className="text-left">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                      Live Charcoal
                    </div>
                    <div className="text-xs font-extrabold text-white">
                      BBQ Platters
                    </div>
                  </div>
                </div>

                {/* Right Top: Family Deal */}
                <div className="absolute right-[5%] top-[19%] flex items-center gap-3 rounded-2xl border border-white/20 bg-[#0d0d0f]/80 p-2 pl-4 backdrop-blur-md shadow-2xl rotate-6">
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                      Value Pack
                    </div>
                    <div className="text-xs font-extrabold text-white">
                      Family Deals
                    </div>
                  </div>
                  <img
                    src="/images/dish-family-deal.jpg"
                    alt=""
                    className="h-16 w-16 rounded-xl object-cover ring-1 ring-white/20"
                  />
                </div>

                {/* Right Bottom: Mutton Karahi */}
                <div className="absolute right-[8%] bottom-[16%] flex items-center gap-3 rounded-2xl border border-white/20 bg-[#0d0d0f]/80 p-2 pl-4 backdrop-blur-md shadow-2xl -rotate-3">
                  <div className="text-right">
                    <div className="text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-400">
                      Hot &amp; Fresh
                    </div>
                    <div className="text-xs font-extrabold text-white">
                      Mutton Specials
                    </div>
                  </div>
                  <img
                    src="/images/dish-mutton-karahi.jpg"
                    alt=""
                    className="h-20 w-20 rounded-xl object-cover ring-1 ring-white/20"
                  />
                </div>

                {/* Subtle monochrome rings */}
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[420px] w-[420px] rounded-full border border-white/[0.08]" />
                <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-[560px] w-[560px] rounded-full border border-dashed border-white/[0.06]" />
              </div>

              {/* Mobile / Tablet: Compact 3-card fan right below subtitle (auto-exits with Beat 1) */}
              <div className="mt-8 flex lg:hidden items-center justify-center gap-3">
                <div className="w-24 rounded-2xl border border-white/20 bg-[#0d0d0f]/85 p-1.5 backdrop-blur-md shadow-xl -rotate-6">
                  <img
                    src="/images/dish-dumba-karahi.jpg"
                    alt=""
                    className="h-20 w-full rounded-xl object-cover"
                  />
                  <div className="mt-1 text-[9px] font-bold uppercase tracking-wider text-zinc-200">
                    Karahi
                  </div>
                </div>
                <div className="w-28 -mt-4 rounded-2xl border border-white/30 bg-[#141416]/95 p-1.5 backdrop-blur-md shadow-2xl z-10">
                  <img
                    src="/images/dish-family-deal.jpg"
                    alt=""
                    className="h-24 w-full rounded-xl object-cover"
                  />
                  <div className="mt-1 text-[10px] font-extrabold uppercase tracking-wider text-white">
                    Combos
                  </div>
                </div>
                <div className="w-24 rounded-2xl border border-white/20 bg-[#0d0d0f]/85 p-1.5 backdrop-blur-md shadow-xl rotate-6">
                  <img
                    src="/images/dish-bbq-platter.jpg"
                    alt=""
                    className="h-20 w-full rounded-xl object-cover"
                  />
                  <div className="mt-1 text-[9px] font-bold uppercase tracking-wider text-zinc-200">
                    Platters
                  </div>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Beat 2: Sticky Dish Showcase */}
        <div
          className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 pt-14 sm:pt-20 pb-20 sm:pb-12 flex flex-col justify-center will-change-[opacity,transform]"
          style={{
            opacity: itemsReveal,
            transform: `translate3d(0, ${(1 - itemsReveal) * 72}px, 0) scale(${0.94 + itemsReveal * 0.06})`,
            visibility: itemsReveal > 0.01 ? "visible" : "hidden",
            pointerEvents: itemsReveal > 0.5 ? "auto" : "none",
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
                  <div className="inline-flex items-center gap-2 rounded-full bg-[#1a110b]/70 border border-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-zinc-200">
                    <span>
                      {String(safeIdx + 1).padStart(2, "0")} /{" "}
                      {String(visibleProducts.length).padStart(2, "0")}
                    </span>
                    {current.deal_badge ? (
                      <span className="text-white">· {current.deal_badge}</span>
                    ) : null}
                  </div>

                  {visibleProducts.length > 1 && (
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
                    initial={{ opacity: 0, x: dir * 68 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: dir * -68 }}
                    transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
                    className="space-y-2"
                  >
                    <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow">
                      {current.name}
                    </h3>

                    {current.description && (
                      <div className="max-h-20 sm:max-h-24 overflow-y-auto pr-1 text-xs sm:text-sm text-zinc-100/90 leading-relaxed max-w-md mx-auto lg:mx-0">
                        {current.description}
                      </div>
                    )}

                    {(variations.length > 0 || addons.length > 0) && (
                      <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 pt-0.5">
                        {variations.slice(0, 4).map((v) => (
                          <span
                            key={v.label}
                            className="rounded-full bg-[#1a110b]/60 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300"
                          >
                            {v.label}
                          </span>
                        ))}
                        {addons.length > 0 && (
                          <span className="rounded-full bg-white/15 border border-white/20 px-2.5 py-0.5 text-[10px] font-bold text-zinc-200">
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
                        className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-zinc-200 px-6 py-2.5 text-xs sm:text-sm font-extrabold text-zinc-950 shadow-lg transition hover:scale-105 active:scale-95"
                      >
                        <Plus className="h-4 w-4" />
                        Order Now
                      </button>
                    </div>
                  </motion.div>
                </AnimatePresence>

                <div className="pt-1.5 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                  {visibleProducts.length > 1 && (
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
                      className="w-full rounded-full bg-[#1a110b]/70 border border-white/20 pl-8 pr-7 py-2 text-xs text-white placeholder-white/55 focus:outline-none focus:border-white/45"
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
                      className="inline-flex items-center gap-1 text-xs font-bold uppercase tracking-[0.14em] text-white hover:text-zinc-200 underline underline-offset-4"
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
                    initial={{ opacity: 0, x: dir * 110, rotate: dir * 6, scale: 0.90 }}
                    animate={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, x: dir * -110, rotate: dir * -6, scale: 0.90 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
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
    </section>
  );
}

/**
 * Brand-new normal-flow editorial section for Chef's Signature Cuts.
 * Built from zero — zero sticky scroll delay, full search bar visible, crisp monochrome luxury cards.
 */
/**
 * Chef's Signature Cuts — Luxury Monochrome Editorial Spotlight Stage
 * Matches the homepage side-by-side image + text style, works flawlessly for 1 or many dishes,
 * with zero sticky scroll lag, zero clipping, touch swipe + arrow navigation, and clean search.
 */
function ChefSignatureSection({
  heading,
  subtitle,
  products,
  onOrder,
}: {
  heading: string;
  subtitle: string;
  products: Product[];
  onOrder: (product: Product) => void;
}) {
  const [query, setQuery] = useState("");
  const [activeIdx, setActiveIdx] = useState(0);
  const [direction, setDirection] = useState(1);
  const touchStartX = useRef<number | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        (p.description || "").toLowerCase().includes(q)
    );
  }, [products, query]);

  useEffect(() => {
    setActiveIdx(0);
  }, [query]);

  if (!products || products.length === 0) return null;

  const safeIdx = visible.length > 0 ? activeIdx % visible.length : 0;
  const current = visible[safeIdx];
  const vars = current && Array.isArray(current.variations) ? current.variations : [];
  const adds = current && Array.isArray(current.addons) ? current.addons : [];

  const goNext = () => {
    if (visible.length <= 1) return;
    setDirection(1);
    setActiveIdx((prev) => (prev + 1) % visible.length);
  };

  const goPrev = () => {
    if (visible.length <= 1) return;
    setDirection(-1);
    setActiveIdx((prev) => (prev - 1 + visible.length) % visible.length);
  };

  const jumpTo = (idx: number) => {
    if (idx === safeIdx) return;
    setDirection(idx > safeIdx ? 1 : -1);
    setActiveIdx(idx);
  };

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null;
  };

  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null || visible.length <= 1) return;
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current;
    const dx = endX - touchStartX.current;
    touchStartX.current = null;
    if (Math.abs(dx) > 42) {
      if (dx < 0) goNext();
      else goPrev();
    }
  };

  return (
    <section
      id="specialties"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className="relative w-full min-h-[82vh] sm:min-h-[86vh] flex flex-col justify-center overflow-hidden bg-[#0a0a0b] border-t border-white/10 py-16 sm:py-24 px-5 sm:px-8"
    >
      {/* Subtle monochrome studio backdrop + ambient spotlight behind dish */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_70%_50%,rgba(255,255,255,0.09),transparent_55%),radial-gradient(ellipse_at_20%_20%,rgba(255,255,255,0.04),transparent_50%),linear-gradient(180deg,#09090b_0%,#111114_50%,#09090b_100%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-[0.06]"
        style={{
          backgroundImage:
            "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.6) 1px, transparent 0)",
          backgroundSize: "34px 34px",
        }}
      />

      <div className="relative z-10 mx-auto w-full max-w-6xl space-y-8 sm:space-y-12">
        {/* Clean Editorial Section Heading + Optional Search (2+ items) */}
        <div className="text-center space-y-2.5">
          <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/[0.06] px-4 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.24em] text-zinc-200">
            <span>03</span>
            <span className="h-1 w-1 rounded-full bg-white/50" />
            <span>Signature</span>
          </div>
          <h2 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-white">
            {heading}
          </h2>
          <p className="mx-auto max-w-xl text-xs sm:text-sm text-zinc-400 leading-relaxed">
            {subtitle}
          </p>

          {products.length > 1 && (
            <div className="mx-auto max-w-sm pt-2 relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 mt-1 h-4 w-4 text-zinc-400 pointer-events-none" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search signature cuts..."
                className="w-full rounded-full bg-white/[0.07] border border-white/15 pl-11 pr-9 py-2.5 text-sm text-white placeholder-zinc-400 focus:outline-none focus:border-white/45 transition-colors"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  aria-label="Clear search"
                  className="absolute right-3.5 top-1/2 -translate-y-1/2 mt-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Empty search state */}
        {!current ? (
          <div className="text-center py-12 space-y-3">
            <p className="text-sm text-zinc-400">
              No signature dish matched &ldquo;{query}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded-full bg-white hover:bg-zinc-200 px-5 py-2 text-xs font-extrabold text-zinc-950"
            >
              Clear Search
            </button>
          </div>
        ) : (
          /* Luxury Side-by-Side Spotlight Stage (Swipeable on Mobile & Desktop) */
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Dish Metadata, Chips, Price & CTA */}
            <div className="lg:col-span-6 order-2 lg:order-1 text-center lg:text-left space-y-4">
              {/* Index & Progress Pills */}
              <div className="flex flex-col items-center lg:items-start gap-2.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/[0.07] border border-white/15 px-3.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-zinc-200">
                  <span>
                    {String(safeIdx + 1).padStart(2, "0")} /{" "}
                    {String(visible.length).padStart(2, "0")}
                  </span>
                  <span className="h-1 w-1 rounded-full bg-white/40" />
                  <span className="text-white">Chef&apos;s Pick</span>
                </div>

                {visible.length > 1 && (
                  <div className="flex items-center gap-1.5 w-full max-w-[240px]">
                    {visible.slice(0, 12).map((p, i) => (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => jumpTo(i)}
                        aria-label={`Signature dish ${i + 1}: ${p.name}`}
                        className={`h-1.5 rounded-full transition-all duration-300 ${
                          i === safeIdx
                            ? "flex-[2.2] bg-white"
                            : "flex-1 bg-white/25 hover:bg-white/50"
                        }`}
                      />
                    ))}
                  </div>
                )}
              </div>

              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current.id}
                  initial={{ opacity: 0, x: direction * 52 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: direction * -52 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-4"
                >
                  <h3 className="font-display text-3xl sm:text-5xl lg:text-6xl font-black tracking-tight text-white leading-[1.06] capitalize">
                    {current.name}
                  </h3>

                  {current.description && (
                    <p className="max-w-lg mx-auto lg:mx-0 text-xs sm:text-base text-zinc-300/90 leading-relaxed">
                      {current.description}
                    </p>
                  )}

                  {(vars.length > 0 || adds.length > 0) && (
                    <div className="flex flex-wrap justify-center lg:justify-start gap-2 pt-1">
                      {vars.slice(0, 5).map((v) => (
                        <span
                          key={v.label}
                          className="rounded-full bg-white/[0.06] border border-white/15 px-3 py-1 text-[11px] font-semibold text-zinc-200"
                        >
                          {v.label}
                        </span>
                      ))}
                      {adds.length > 0 && (
                        <span className="rounded-full bg-white/15 border border-white/25 px-3 py-1 text-[11px] font-bold text-white">
                          +{adds.length} Add-on{adds.length > 1 ? "s" : ""}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="pt-3 flex flex-wrap items-center justify-center lg:justify-start gap-5">
                    <div className="font-mono text-2xl sm:text-4xl font-black text-white">
                      {formatRs(current.base_price)}
                    </div>
                    <button
                      type="button"
                      onClick={() => onOrder(current)}
                      className="btn-super inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 px-7 py-3 text-xs sm:text-sm font-black text-zinc-950 shadow-[0_14px_34px_rgba(255,255,255,0.18)]"
                    >
                      <Plus className="h-4 w-4" />
                      Order Now
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>

              {/* Prev / Next Navigation Controls (only when 2+ items) */}
              {visible.length > 1 && (
                <div className="pt-2 flex items-center justify-center lg:justify-start gap-2.5">
                  <button
                    type="button"
                    onClick={goPrev}
                    aria-label="Previous signature dish"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white hover:bg-white hover:text-zinc-950 transition"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={goNext}
                    aria-label="Next signature dish"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-white/[0.06] text-white hover:bg-white hover:text-zinc-950 transition"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                  <span className="ml-1 text-[11px] font-medium text-zinc-400">
                    Swipe or tap arrows
                  </span>
                </div>
              )}
            </div>

            {/* Right Column: Large Circular Studio Dish Spotlight */}
            <div className="lg:col-span-6 order-1 lg:order-2 flex items-center justify-center">
              <div className="relative flex items-center justify-center">
                {/* Soft monochrome studio halo */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-64 w-64 sm:h-[340px] sm:w-[340px] lg:h-[420px] lg:w-[420px] rounded-full bg-white/[0.07] blur-3xl"
                />
                {/* Outer precision ring */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute h-64 w-64 sm:h-[340px] sm:w-[340px] lg:h-[420px] lg:w-[420px] rounded-full border border-white/10"
                />

                <AnimatePresence mode="wait" initial={false}>
                  <motion.button
                    key={current.id}
                    type="button"
                    onClick={() => onOrder(current)}
                    initial={{ opacity: 0, x: direction * 96, rotate: direction * 5, scale: 0.92 }}
                    animate={{ opacity: 1, x: 0, rotate: 0, scale: 1 }}
                    exit={{ opacity: 0, x: direction * -96, rotate: direction * -5, scale: 0.92 }}
                    transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                    aria-label={`Order ${current.name}`}
                    className="group relative h-56 w-56 sm:h-80 sm:w-80 lg:h-[380px] lg:w-[380px] rounded-full overflow-hidden ring-4 ring-white/15 shadow-[0_36px_90px_-14px_rgba(0,0,0,0.9)] focus:outline-none"
                  >
                    <img
                      src={current.image_url || "/images/dish-dumba-karahi.jpg"}
                      alt={current.name}
                      className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                    <div className="pointer-events-none absolute inset-0 rounded-full ring-1 ring-inset ring-white/20" />
                  </motion.button>
                </AnimatePresence>
              </div>
            </div>
          </div>
        )}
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
  specialSubtitle = "Traditional namkeen dumba karahi & smoky seekh kebab.",
  onOrder,
  onOpenDealsDrawer,
}: CinematicDeckStageProps) {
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

  const scrollToId = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      {/* 1. Hero Section + Full Glowing Fire Base (flush at bottom edge, visible on mobile & desktop!) */}
      <section className="relative w-full bg-[#0d0d0f]">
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
              className="absolute inset-0 h-full w-full object-cover"
            />
          </AnimatePresence>

          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a0b]/70 via-[#0a0a0b]/25 to-[#0a0a0b]/72" />

          {/* Hero Text Content (cleanly anchored higher on mobile with single-line badge) */}
          <div className="relative z-20 flex-1 flex flex-col items-center justify-start sm:justify-center mx-auto max-w-4xl px-4 sm:px-6 pt-24 sm:pt-24 pb-10 sm:pb-6 text-center">
            <span className="inline-flex w-fit max-w-[92vw] items-center gap-1.5 whitespace-nowrap rounded-full bg-[#1a110b]/80 border border-white/25 px-3.5 py-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.13em] sm:tracking-[0.2em] text-white backdrop-blur-md shadow-lg">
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

          {/* Full Glowing WebGL Fire Base sitting cleanly right at the BOTTOM EDGE of the Hero */}
          <div className="relative z-10 w-full -mt-20 sm:-mt-28 lg:-mt-32">
            <HeroFireBase />
          </div>
        </div>

        {/* 2. Stats Strip cleanly right below the Fire Base */}
        {settings && sla && (
          <div className="relative z-20 w-full">
            <StatsStrip settings={settings} sla={sla} />
          </div>
        )}
      </section>

      {/* 3. Independent Sticky Section: Full Kitchen Menu */}
      <StickyDishSection
        id="menu"
        stepNumber="01"
        heading="Full Kitchen Menu"
        subtitle="Fresh mutton karahi, charcoal tikka & hand-beaten naan straight from our iron wok."
        bgImageSrc="/images/dastarkhwan-table.jpg"
        tint="linear-gradient(180deg, rgba(10,10,12,0.76) 0%, rgba(10,10,12,0.48) 50%, rgba(10,10,12,0.82) 100%)"
        accent="#ffffff"
        products={menuProducts}
        dishShape="circle"
        actionHref="/menu"
        actionLabel="Browse Full Menu Grid"
        onOrder={onOrder}
      />

      {/* 4. Independent Sticky Section: Our Deals */}
      <StickyDishSection
        id="deals"
        stepNumber="02"
        heading="Our Deals"
        subtitle="Complete Shinwari combo platters, karahi packages & cold drink bundles."
        bgImageSrc="/images/bg-deals-stage.jpg"
        tint="linear-gradient(180deg, rgba(12,12,14,0.76) 0%, rgba(12,12,14,0.48) 50%, rgba(12,12,14,0.82) 100%)"
        accent="#e4e4e7"
        products={dealProducts}
        dishShape="rounded"
        actionHref="/deals"
        actionLabel="View All Deals"
        onOrder={onOrder}
      />

      {/* 5. Brand-New Editorial Section: Chef's Signature Cuts (zero scroll-lag!) */}
      <ChefSignatureSection
        heading={specialTitle}
        subtitle={specialSubtitle}
        products={specialProducts}
        onOrder={onOrder}
      />
    </>
  );
}
