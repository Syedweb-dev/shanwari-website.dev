"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Flame,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Product, SiteSettings, SlaSettings } from "@/lib/types";
import { formatRs } from "@/lib/utils";
import { handleSmartImageError, optimizeCdnImageUrl } from "@/lib/loadBalancerEngine";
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
  bgImage: string;
  searchPlaceholder: string;
  products: Product[];
  fallbackItems: Array<{ name: string; img: string; price?: number; desc?: string }>;
  dishShape: "circle" | "rounded";
  actionHref?: string;
  actionLabel?: string;
  speedPxPerSec?: number;
  reverse?: boolean;
  entranceVariant: "rise" | "slide" | "zoom";
  onOrder: (p: Product) => void;
}

/**
 * v131 Pure Continuous 60fps Marquee (NO separate select/focus mode, NO Resume button):
 * - Runs inside ONE continuous requestAnimationFrame loop directly on GPU translate3d
 * - Desktop: pauses ONLY while hovering directly on a dish card / image / Order Now button
 *   and smoothly shows that dish's details underneath; moving away resumes instantly
 * - Mobile: drag left/right freely to scrub the marquee directly; press-and-hold pauses
 *   to inspect details, releasing immediately continues looping
 * - Arrow buttons & keyboard Left/Right smoothly glide the marquee track itself by 1 card
 */
function ProductMarqueeSection({
  id,
  stepNumber,
  heading,
  subtitle,
  bgImage,
  searchPlaceholder,
  products,
  fallbackItems,
  dishShape,
  actionHref,
  actionLabel,
  speedPxPerSec = 42,
  reverse = false,
  entranceVariant,
  onOrder,
}: MarqueeSectionProps) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [holdingKey, setHoldingKey] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const trackRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const targetOffsetRef = useRef<number | null>(null);
  const pausedRef = useRef(false);
  const draggingRef = useRef(false);
  const dragLastXRef = useRef(0);
  const activeDragMovedRef = useRef(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const items = useMemo(() => {
    const rawProducts = products || [];
    const filteredProducts = normalizedQuery
      ? rawProducts.filter(
          (p) =>
            p.name.toLowerCase().includes(normalizedQuery) ||
            (p.description || "").toLowerCase().includes(normalizedQuery)
        )
      : rawProducts;

    if (rawProducts.length > 0) {
      if (filteredProducts.length === 0) return [];
      let base = [...filteredProducts];
      if (!normalizedQuery) {
        while (base.length < 4) {
          base = [...base, ...filteredProducts];
        }
      }
      return base.map((p, i) => ({
        key: `${p.id}-${i}`,
        product: p,
        name: p.name,
        img:
          p.image_url ||
          fallbackItems[i % fallbackItems.length]?.img ||
          "/images/dish-dumba-karahi.jpg",
        price: p.base_price,
        desc:
          p.description?.trim() ||
          "Freshly prepared over live charcoal with authentic Shinwari spices.",
        prepMinutes: p.prep_minutes || 25,
        badge: p.deal_badge || "",
      }));
    }

    const filteredFb = normalizedQuery
      ? fallbackItems.filter((f) => f.name.toLowerCase().includes(normalizedQuery))
      : fallbackItems;
    if (filteredFb.length === 0) return [];
    let fb = [...filteredFb];
    if (!normalizedQuery) {
      while (fb.length < 4) {
        fb = [...fb, ...filteredFb];
      }
    }
    return fb.map((f, i) => ({
      key: `fb-${id}-${i}`,
      product: null as Product | null,
      name: f.name,
      img: f.img,
      price: f.price ?? 0,
      desc:
        f.desc ||
        "Slow-cooked in traditional iron wok with signature Peshawari seasoning.",
      prepMinutes: 25,
      badge: "",
    }));
  }, [products, fallbackItems, id, normalizedQuery]);

  const count = items.length;
  const shouldLoop = !normalizedQuery && count > 0;
  const imgShapeClass = dishShape === "circle" ? "rounded-full" : "rounded-[28px]";

  useEffect(() => {
    pausedRef.current = hoveredKey !== null || holdingKey !== null;
  }, [hoveredKey, holdingKey]);

  // Smooth 60fps requestAnimationFrame continuous marquee + arrow glide engine
  useEffect(() => {
    if (!shouldLoop) {
      offsetRef.current = 0;
      targetOffsetRef.current = null;
      if (trackRef.current) {
        trackRef.current.style.transform = "translate3d(0px, 0, 0)";
      }
      return;
    }

    let rafId = 0;
    let lastTs = performance.now();

    const wrapOffset = (val: number, halfWidth: number) => {
      if (halfWidth <= 0) return 0;
      let next = val % halfWidth;
      if (next > 0) next -= halfWidth;
      return next;
    };

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      const el = trackRef.current;
      if (el) {
        const halfWidth = el.scrollWidth / 2;

        if (targetOffsetRef.current !== null) {
          // Smoothly glide marquee track by 1 card when arrow button/key is pressed
          const diff = targetOffsetRef.current - offsetRef.current;
          if (Math.abs(diff) < 0.8) {
            offsetRef.current = wrapOffset(targetOffsetRef.current, halfWidth);
            targetOffsetRef.current = null;
          } else {
            offsetRef.current += diff * Math.min(1, dt * 10);
          }
        } else if (!pausedRef.current && !draggingRef.current) {
          const dir = reverse ? 1 : -1;
          offsetRef.current += dir * speedPxPerSec * dt;
        }

        if (targetOffsetRef.current === null) {
          offsetRef.current = wrapOffset(offsetRef.current, halfWidth);
        }
        el.style.transform = `translate3d(${offsetRef.current.toFixed(2)}px, 0, 0)`;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [shouldLoop, reverse, speedPxPerSec, count]);

  const nudgeByOneCard = (delta: 1 | -1) => {
    const el = trackRef.current;
    if (!el || !shouldLoop) return;
    const firstCard = el.firstElementChild as HTMLElement | null;
    const cardStep = firstCard ? firstCard.offsetWidth + 48 : 340;
    const current =
      targetOffsetRef.current !== null ? targetOffsetRef.current : offsetRef.current;
    // delta +1 = next card glides in from right (shift track left)
    targetOffsetRef.current = current - delta * cardStep;
  };

  // Keyboard ArrowLeft / ArrowRight nudges the marquee track directly while hovering a card
  useEffect(() => {
    if (hoveredKey === null || !shouldLoop) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        nudgeByOneCard(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        nudgeByOneCard(-1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hoveredKey, shouldLoop]);

  // Direct mobile finger drag scrubbing on the marquee track
  const onTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length !== 1 || !shouldLoop) return;
    draggingRef.current = true;
    activeDragMovedRef.current = false;
    targetOffsetRef.current = null;
    dragLastXRef.current = e.touches[0].clientX;
  };

  const onTouchMove = (e: React.TouchEvent) => {
    if (!draggingRef.current || e.touches.length !== 1) return;
    const x = e.touches[0].clientX;
    const dx = x - dragLastXRef.current;
    if (Math.abs(dx) > 4) activeDragMovedRef.current = true;
    dragLastXRef.current = x;
    offsetRef.current += dx;
  };

  const onTouchEnd = () => {
    draggingRef.current = false;
    setHoldingKey(null);
  };

  const headerMotion =
    entranceVariant === "rise"
      ? { initial: { opacity: 0, y: 36 }, whileInView: { opacity: 1, y: 0 } }
      : entranceVariant === "slide"
      ? { initial: { opacity: 0, x: -40 }, whileInView: { opacity: 1, x: 0 } }
      : {
          initial: { opacity: 0, scale: 0.94, y: 20 },
          whileInView: { opacity: 1, scale: 1, y: 0 },
        };

  const trackMotion =
    entranceVariant === "rise"
      ? { initial: { opacity: 0, y: 30 }, whileInView: { opacity: 1, y: 0 } }
      : entranceVariant === "slide"
      ? { initial: { opacity: 0, x: 40 }, whileInView: { opacity: 1, x: 0 } }
      : {
          initial: { opacity: 0, scale: 0.96 },
          whileInView: { opacity: 1, scale: 1 },
        };

  const renderCard = (item: (typeof items)[number], cardUniqueKey: string) => {
    const isActive = hoveredKey === cardUniqueKey || holdingKey === cardUniqueKey;
    return (
      <div
        key={cardUniqueKey}
        onMouseEnter={() => setHoveredKey(cardUniqueKey)}
        onMouseLeave={() =>
          setHoveredKey((prev) => (prev === cardUniqueKey ? null : prev))
        }
        onTouchStart={() => setHoldingKey(cardUniqueKey)}
        onTouchEnd={() => setHoldingKey(null)}
        onTouchCancel={() => setHoldingKey(null)}
        onClick={() => {
          if (activeDragMovedRef.current) return;
          if (item.product) onOrder(item.product);
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            if (item.product) onOrder(item.product);
          }
        }}
        className={`group relative flex flex-col items-center shrink-0 w-[78vw] max-w-[330px] sm:w-[44vw] sm:max-w-[340px] lg:w-[28.5vw] lg:max-w-[380px] cursor-pointer focus:outline-none transition-transform duration-300 ease-out ${
          isActive ? "-translate-y-4 scale-[1.03] z-20" : "z-10"
        }`}
      >
        {/* Big Borderless Dish Image */}
        <div
          className={`relative h-56 w-56 sm:h-64 sm:w-64 lg:h-72 lg:w-72 overflow-hidden bg-zinc-950/90 transition-all duration-300 ${imgShapeClass} ${
            isActive
              ? "ring-2 ring-white shadow-[0_32px_70px_rgba(0,0,0,0.92),0_0_42px_rgba(255,255,255,0.16)]"
              : "ring-1 ring-white/25 shadow-[0_24px_55px_rgba(0,0,0,0.85)]"
          }`}
        >
          <img
            src={item.img}
            alt={item.name}
            loading="lazy"
            decoding="async"
            draggable={false}
            onError={(e) => handleSmartImageError(e, "/images/dish-dumba-karahi.jpg")}
            className={`h-full w-full object-cover transition-transform duration-500 ease-out select-none ${
              isActive ? "scale-108" : "scale-100"
            }`}
          />
          {item.badge && (
            <span className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-white text-zinc-950 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider shadow-lg whitespace-nowrap">
              {item.badge}
            </span>
          )}
        </div>

        {/* Title, Price & Hover/Hold Details */}
        <div className="mt-5 w-full max-w-[300px] sm:max-w-[320px] text-center flex flex-col items-center">
          <h3 className="font-display text-xl sm:text-2xl font-black tracking-tight text-white truncate max-w-full drop-shadow-lg">
            {item.name}
          </h3>
          {item.price > 0 && (
            <div className="mt-1 font-mono text-sm sm:text-base font-bold text-zinc-100 drop-shadow">
              {formatRs(item.price)}
            </div>
          )}

          <div className="mt-4 flex items-center justify-center gap-4">
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (item.product) onOrder(item.product);
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 px-5 py-2.5 text-xs sm:text-sm font-extrabold tracking-tight shadow-[0_10px_28px_rgba(0,0,0,0.62)] transition-transform duration-200 hover:scale-105 active:scale-95"
            >
              <span>Book Now</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (item.product) onOrder(item.product);
              }}
              className="text-xs sm:text-[13px] font-semibold text-white/90 hover:text-white underline underline-offset-4 decoration-white/60 hover:decoration-white transition drop-shadow"
            >
              View Details
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <section
      id={id}
      className="relative w-full overflow-hidden bg-[#0a0a0b] border-t border-white/[0.08] py-16 sm:py-24"
    >
      {/* Bright Clear Ambient Background Image with Soft Warm Lighting */}
      <img
        src={bgImage}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.78] sm:opacity-[0.86] scale-[1.02] brightness-110 contrast-105"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0a0b]/58 via-[#0a0a0b]/22 to-[#0a0a0b]/60"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgba(255,214,150,0.06)_0%,rgba(10,10,11,0.45)_88%)]"
      />

      {/* Big Centered Heading + Live Search Bar + Arrow Controls */}
      <motion.div
        initial={headerMotion.initial}
        whileInView={headerMotion.whileInView}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 text-center space-y-4 mb-10 sm:mb-14"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-black/50 backdrop-blur-md px-3.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.26em] text-zinc-200">
          <span>{stepNumber}</span>
          <span className="h-1 w-1 rounded-full bg-white/60" />
          <span>Shinwari</span>
        </div>

        <h2 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-black tracking-tight text-white leading-[1.04] drop-shadow-[0_6px_28px_rgba(0,0,0,0.85)]">
          {heading}
        </h2>

        <p className="max-w-xl mx-auto text-xs sm:text-base text-zinc-200 leading-relaxed drop-shadow">
          {subtitle}
        </p>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-300" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setHoveredKey(null);
                setHoldingKey(null);
              }}
              placeholder={searchPlaceholder}
              className="w-full rounded-full border border-white/25 bg-black/60 backdrop-blur-md pl-11 pr-10 py-3 text-xs sm:text-sm text-white placeholder:text-zinc-300/80 shadow-[0_8px_28px_rgba(0,0,0,0.45)] focus:outline-none focus:border-white/80 focus:ring-2 focus:ring-white/25 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white hover:text-zinc-950 transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => nudgeByOneCard(-1)}
              aria-label={`Previous ${heading} item`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/55 backdrop-blur-md text-white hover:bg-white hover:text-zinc-950 transition shadow-lg"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => nudgeByOneCard(1)}
              aria-label={`Next ${heading} item`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/25 bg-black/55 backdrop-blur-md text-white hover:bg-white hover:text-zinc-950 transition shadow-lg"
            >
              <ChevronRight className="h-4 w-4" />
            </button>

            {actionHref && actionLabel && (
              <Link
                href={actionHref}
                className="ml-1 inline-flex items-center gap-1.5 rounded-full bg-white hover:bg-zinc-200 px-5 py-2.5 text-xs font-extrabold text-zinc-950 shadow-lg transition hover:scale-105"
              >
                <span>{actionLabel}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
          </div>
        </div>
      </motion.div>

      {/* Pure Continuous Looping Marquee Track */}
      <motion.div
        initial={trackMotion.initial}
        whileInView={trackMotion.whileInView}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.75, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full overflow-hidden"
      >
        {count === 0 ? (
          <div className="mx-auto max-w-md px-4 py-12 text-center">
            <p className="text-sm text-zinc-200">
              No dishes matched &ldquo;{searchQuery}&rdquo;.
            </p>
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="mt-3 rounded-full bg-white text-zinc-950 px-5 py-2 text-xs font-extrabold hover:bg-zinc-200 transition"
            >
              Reset Search
            </button>
          </div>
        ) : shouldLoop ? (
          <>
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-0 w-8 sm:w-20 z-20 bg-gradient-to-r from-[#0a0a0b] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-8 sm:w-20 z-20 bg-gradient-to-l from-[#0a0a0b] to-transparent"
            />
            <div
              ref={trackRef}
              onTouchStart={onTouchStart}
              onTouchMove={onTouchMove}
              onTouchEnd={onTouchEnd}
              onTouchCancel={onTouchEnd}
              className="flex w-max items-start gap-8 sm:gap-12 pt-10 pb-8 px-6 touch-pan-y select-none will-change-transform"
            >
              {[...items, ...items].map((item, idx) =>
                renderCard(item, `${item.key}-loop-${idx}`)
              )}
            </div>
          </>
        ) : (
          <div className="mx-auto max-w-7xl px-6 pt-10 pb-8 flex flex-wrap justify-center gap-8 sm:gap-12">
            {items.map((item, idx) => renderCard(item, `${item.key}-s-${idx}`))}
          </div>
        )}
      </motion.div>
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
  const [hasSlid, setHasSlid] = useState(false);
  const [marqueesReady, setMarqueesReady] = useState(false);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | null = null;
    const raf = requestAnimationFrame(() => {
      t = setTimeout(() => setMarqueesReady(true), 120);
    });
    return () => {
      cancelAnimationFrame(raf);
      if (t) clearTimeout(t);
    };
  }, []);

  useEffect(() => {
    if (slides.length <= 1) return;
    const t = setInterval(() => {
      setHasSlid(true);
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
        <div className="relative min-h-[84svh] sm:h-[92vh] sm:min-h-[620px] sm:max-h-[880px] w-full flex flex-col justify-center overflow-hidden">
          <AnimatePresence initial={false} mode="sync">
            <motion.img
              key={`${slides[slideIdx]}-${slideIdx}`}
              src={optimizeCdnImageUrl(slides[slideIdx], 1280)}
              alt={hotelName}
              initial={hasSlid ? { opacity: 0, scale: 1.04 } : false}
              animate={{ opacity: 0.82, scale: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: hasSlid ? 0.95 : 0, ease: "easeInOut" }}
              loading="eager"
              decoding="async"
              fetchPriority={slideIdx === 0 ? "high" : "auto"}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          </AnimatePresence>

          <div className="absolute inset-0 bg-gradient-to-b from-[#0a0a0b]/70 via-[#0a0a0b]/25 to-[#0a0a0b]/72" />

          <div className="relative z-20 flex flex-col items-center justify-center mx-auto max-w-4xl px-4 sm:px-6 pt-20 sm:pt-24 pb-14 sm:pb-16 text-center">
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
                    onClick={() => { setHasSlid(true); setSlideIdx(i); }}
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

          <div className="absolute inset-x-0 bottom-0 z-10 w-full pointer-events-none">
            <HeroFireBase />
          </div>
        </div>

        {settings && sla && (
          <div className="relative z-20 w-full">
            <StatsStrip settings={settings} sla={sla} />
          </div>
        )}
      </section>

      {marqueesReady ? (<>
      {/* 2. Section 01: Full Kitchen Menu */}
      <ProductMarqueeSection
        id="menu"
        stepNumber="01"
        heading="Full Kitchen Menu"
        subtitle="Drag or use arrows to browse — tap Book Now or View Details on any dish."
        bgImage="/images/bg-marquee-menu.jpg"
        searchPlaceholder="Search karahi, tikka, korma..."
        products={menuProducts}
        fallbackItems={[
          { name: "Mutton Karahi", img: "/images/hero-karahi.jpg" },
          { name: "Live Charcoal BBQ", img: "/images/hero-bbq.jpg" },
          { name: "Chicken Karahi", img: "/images/hero-chicken-karahi.jpg" },
          { name: "Hot Spread", img: "/images/hero-spread.jpg" },
        ]}
        dishShape="circle"
        actionHref="/menu"
        actionLabel="View All"
        speedPxPerSec={42}
        entranceVariant="rise"
        onOrder={onOrder}
      />

      {/* 3. Section 02: Our Deals */}
      <ProductMarqueeSection
        id="deals"
        stepNumber="02"
        heading="Our Deals"
        subtitle="Family feasts, sizzling BBQ platters & value karahi combos."
        bgImage="/images/bg-marquee-deals.jpg"
        searchPlaceholder="Search deals, platters, family combos..."
        products={dealProducts}
        fallbackItems={[
          { name: "Family Feast", img: "/images/cat-deals-feast.jpg" },
          { name: "BBQ Platter", img: "/images/cat-deals-platter.jpg" },
          { name: "Karahi Combo", img: "/images/cat-chef-dumba.jpg" },
          { name: "Group Deal", img: "/images/dish-family-deal.jpg" },
        ]}
        dishShape="rounded"
        actionHref="/deals"
        actionLabel="All Deals"
        speedPxPerSec={38}
        reverse
        entranceVariant="slide"
        onOrder={onOrder}
      />

      {/* 4. Section 03: Chef's Signature Cuts */}
      <ProductMarqueeSection
        id="specialties"
        stepNumber="03"
        heading={specialTitle}
        subtitle={specialSubtitle}
        bgImage="/images/bg-marquee-specials.jpg"
        searchPlaceholder="Search chef specials & signature cuts..."
        products={specialProducts}
        fallbackItems={[
          { name: "Dumba Karahi", img: "/images/cat-chef-dumba.jpg" },
          { name: "Lamb Ribs", img: "/images/cat-chef-tikka.jpg" },
          { name: "Mutton Special", img: "/images/dish-mutton-karahi.jpg" },
          { name: "Chef Platter", img: "/images/cat-deals-platter.jpg" },
        ]}
        dishShape="circle"
        speedPxPerSec={44}
        entranceVariant="zoom"
        onOrder={onOrder}
      />
      </>) : null}
    </>
  );
}
