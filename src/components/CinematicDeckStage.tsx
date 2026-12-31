"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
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
  speedSec?: number;
  reverse?: boolean;
  entranceVariant: "rise" | "slide" | "zoom";
  onOrder: (p: Product) => void;
}

/**
 * v125 Editorial 3-Card Ambient Marquee Section:
 * - Only 3 large dishes visible at a time on desktop
 * - Borderless dish image floating over its section's own dark ambient backdrop
 * - Centered bold heading + live inline Search Bar right above every marquee
 * - Pure white "Order Now" button below every dish
 * - Hover pauses marquee, lifts the dish high upward, and reveals description & prep time
 * - Distinct smooth scroll-reveal entrance per section (no sticky card-on-card stacking)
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
  speedSec = 36,
  reverse = false,
  entranceVariant,
  onOrder,
}: MarqueeSectionProps) {
  const [paused, setPaused] = useState(false);
  const [activeIdx, setActiveIdx] = useState<number | null>(null);
  const [keyboardFocused, setKeyboardFocused] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const sectionRef = useRef<HTMLElement>(null);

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
      // Repeat only when NOT actively filtering so marquee stays seamless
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

  // Keyboard ArrowLeft / ArrowRight support while hovered or focused
  useEffect(() => {
    if ((!paused && !keyboardFocused) || count === 0) return;
    const onKey = (e: KeyboardEvent) => {
      if (
        document.activeElement?.tagName === "INPUT" ||
        document.activeElement?.tagName === "TEXTAREA"
      ) {
        return;
      }
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setActiveIdx((prev) => (prev === null ? 0 : (prev + 1) % count));
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setActiveIdx((prev) =>
          prev === null ? count - 1 : (prev - 1 + count) % count
        );
      } else if (e.key === "Enter" && activeIdx !== null) {
        const chosen = items[activeIdx];
        if (chosen?.product) onOrder(chosen.product);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paused, keyboardFocused, count, activeIdx, items, onOrder]);

  const stepManual = (delta: 1 | -1) => {
    if (count === 0) return;
    setPaused(true);
    setActiveIdx((prev) =>
      prev === null ? 0 : (prev + delta + count) % count
    );
  };

  // Distinct scroll-reveal entrance animation per section
  const headerMotion =
    entranceVariant === "rise"
      ? { initial: { opacity: 0, y: 42 }, whileInView: { opacity: 1, y: 0 } }
      : entranceVariant === "slide"
      ? { initial: { opacity: 0, x: -48 }, whileInView: { opacity: 1, x: 0 } }
      : {
          initial: { opacity: 0, scale: 0.92, y: 24 },
          whileInView: { opacity: 1, scale: 1, y: 0 },
        };

  const trackMotion =
    entranceVariant === "rise"
      ? { initial: { opacity: 0, y: 36 }, whileInView: { opacity: 1, y: 0 } }
      : entranceVariant === "slide"
      ? { initial: { opacity: 0, x: 48 }, whileInView: { opacity: 1, x: 0 } }
      : {
          initial: { opacity: 0, scale: 0.95 },
          whileInView: { opacity: 1, scale: 1 },
        };

  const renderCard = (
    item: (typeof items)[number],
    idx: number,
    logicalIdx: number
  ) => {
    const isHighlighted = activeIdx === logicalIdx;
    return (
      <div
        key={`${item.key}-${idx}`}
        onMouseEnter={() => {
          setPaused(true);
          setActiveIdx(logicalIdx);
        }}
        onMouseLeave={() => {
          setActiveIdx((prev) => (prev === logicalIdx ? null : prev));
        }}
        onClick={() => {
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
        className={`group relative flex flex-col items-center shrink-0 w-[78vw] max-w-[330px] sm:w-[44vw] sm:max-w-[340px] lg:w-[28.5vw] lg:max-w-[390px] cursor-pointer focus:outline-none transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
          isHighlighted
            ? "-translate-y-6 scale-[1.04] z-30"
            : "hover:-translate-y-6 hover:scale-[1.04] z-10 hover:z-30"
        }`}
      >
        {/* Big Borderless Dish Image */}
        <div
          className={`relative h-56 w-56 sm:h-64 sm:w-64 lg:h-72 lg:w-72 overflow-hidden bg-zinc-950/90 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${imgShapeClass} ${
            isHighlighted
              ? "ring-2 ring-white shadow-[0_32px_70px_rgba(0,0,0,0.9),0_0_45px_rgba(255,255,255,0.16)]"
              : "ring-1 ring-white/20 shadow-[0_24px_55px_rgba(0,0,0,0.82)] group-hover:ring-2 group-hover:ring-white/90 group-hover:shadow-[0_32px_70px_rgba(0,0,0,0.92),0_0_40px_rgba(255,255,255,0.14)]"
          }`}
        >
          <img
            src={item.img}
            alt={item.name}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-110"
          />
          {item.badge && (
            <span className="absolute top-4 left-1/2 -translate-x-1/2 rounded-full bg-white text-zinc-950 px-3 py-1 text-[10px] font-extrabold uppercase tracking-wider shadow-lg whitespace-nowrap">
              {item.badge}
            </span>
          )}
        </div>

        {/* Title, Price & Hover-Reveal Details */}
        <div className="mt-5 w-full max-w-[300px] sm:max-w-[320px] text-center flex flex-col items-center">
          <h3 className="font-display text-xl sm:text-2xl font-black tracking-tight text-white truncate max-w-full drop-shadow">
            {item.name}
          </h3>
          {item.price > 0 && (
            <div className="mt-1 font-mono text-sm sm:text-base font-bold text-zinc-200">
              {formatRs(item.price)}
            </div>
          )}

          {/* Smooth Hover Details Drawer */}
          <div
            className={`w-full overflow-hidden transition-all duration-400 ease-out ${
              isHighlighted
                ? "max-h-24 opacity-100 mt-2.5"
                : "max-h-0 opacity-0 mt-0 group-hover:max-h-24 group-hover:opacity-100 group-hover:mt-2.5"
            }`}
          >
            <p className="text-xs text-zinc-300/95 leading-relaxed line-clamp-2 px-1">
              {item.desc}
            </p>
            <div className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <Clock className="h-3 w-3" />
              <span>Ready in ~{item.prepMinutes} min</span>
            </div>
          </div>

          {/* Crisp Order Now Button */}
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              if (item.product) onOrder(item.product);
            }}
            className="mt-4 inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-200 text-zinc-950 px-6 py-2.5 text-xs sm:text-sm font-extrabold tracking-tight shadow-[0_10px_28px_rgba(0,0,0,0.55)] transition-all duration-200 hover:scale-105 active:scale-95"
          >
            <span>Order Now</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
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
      className="relative w-full overflow-hidden bg-[#0a0a0b] border-t border-white/[0.08] py-16 sm:py-24 focus:outline-none"
    >
      {/* Authentic Ambient Section Background Image */}
      <img
        src={bgImage}
        alt=""
        aria-hidden="true"
        loading="lazy"
        decoding="async"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-[0.28] scale-105"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-[#0a0a0b]/92 via-[#0a0a0b]/68 to-[#0a0a0b]/94"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_0%,#0a0a0b_82%)]"
      />

      {/* Big Centered Editorial Heading + Search Bar */}
      <motion.div
        initial={headerMotion.initial}
        whileInView={headerMotion.whileInView}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 mx-auto max-w-4xl px-4 sm:px-6 text-center space-y-4 mb-10 sm:mb-14"
      >
        <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/40 backdrop-blur-md px-3.5 py-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.26em] text-zinc-300">
          <span>{stepNumber}</span>
          <span className="h-1 w-1 rounded-full bg-white/50" />
          <span>Shinwari</span>
        </div>

        <h2 className="font-display text-4xl sm:text-6xl lg:text-[64px] font-black tracking-tight text-white leading-[1.04] drop-shadow-2xl">
          {heading}
        </h2>

        <p className="max-w-xl mx-auto text-xs sm:text-base text-zinc-300/90 leading-relaxed">
          {subtitle}
        </p>

        {/* Centered Live Search Bar */}
        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <div className="relative w-full max-w-md">
            <Search className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 h-4 w-4 text-zinc-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setActiveIdx(null);
              }}
              placeholder={searchPlaceholder}
              className="w-full rounded-full border border-white/20 bg-black/55 backdrop-blur-md pl-11 pr-10 py-3 text-xs sm:text-sm text-white placeholder:text-zinc-400 focus:outline-none focus:border-white/70 focus:ring-2 focus:ring-white/20 transition"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-3 top-1/2 -translate-y-1/2 h-6 w-6 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white hover:text-zinc-950 transition"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => stepManual(-1)}
              aria-label={`Previous ${heading} item`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-zinc-100 hover:bg-white hover:text-zinc-950 transition"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => stepManual(1)}
              aria-label={`Next ${heading} item`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/45 backdrop-blur-md text-zinc-100 hover:bg-white hover:text-zinc-950 transition"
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

      {/* Big 3-Visible Continuous Looping Marquee Track */}
      <motion.div
        initial={trackMotion.initial}
        whileInView={trackMotion.whileInView}
        viewport={{ once: true, amount: 0.15 }}
        transition={{ duration: 0.75, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full overflow-hidden"
      >
        {count === 0 ? (
          <div className="mx-auto max-w-md px-4 py-12 text-center">
            <p className="text-sm text-zinc-300">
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
              className="pointer-events-none absolute inset-y-0 left-0 w-10 sm:w-24 z-20 bg-gradient-to-r from-[#0a0a0b] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 right-0 w-10 sm:w-24 z-20 bg-gradient-to-l from-[#0a0a0b] to-transparent"
            />
            <div
              className="flex w-max items-start gap-8 sm:gap-12 lg:gap-14 pt-10 pb-8 px-6"
              style={{
                animation: `${
                  reverse ? "shinwari-marquee-rev" : "shinwari-marquee"
                } ${speedSec}s linear infinite`,
                animationPlayState: paused ? "paused" : "running",
              }}
            >
              {[...items, ...items].map((item, idx) =>
                renderCard(item, idx, idx % count)
              )}
            </div>
          </>
        ) : (
          <div className="mx-auto max-w-7xl px-6 pt-10 pb-8 flex flex-wrap justify-center gap-8 sm:gap-12">
            {items.map((item, idx) => renderCard(item, idx, idx))}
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

      {/* 2. Section 01: Full Kitchen Menu */}
      <ProductMarqueeSection
        id="menu"
        stepNumber="01"
        heading="Full Kitchen Menu"
        subtitle="Hover any dish to lift & preview details — click Order Now to customize."
        bgImage="/images/bg-charcoal-stage.jpg"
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
        speedSec={40}
        entranceVariant="rise"
        onOrder={onOrder}
      />

      {/* 3. Section 02: Our Deals */}
      <ProductMarqueeSection
        id="deals"
        stepNumber="02"
        heading="Our Deals"
        subtitle="Family feasts, sizzling BBQ platters & value karahi combos."
        bgImage="/images/bg-deals-stage.jpg"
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
        speedSec={44}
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
        bgImage="/images/dastarkhwan-table.jpg"
        searchPlaceholder="Search chef specials & signature cuts..."
        products={specialProducts}
        fallbackItems={[
          { name: "Dumba Karahi", img: "/images/cat-chef-dumba.jpg" },
          { name: "Lamb Ribs", img: "/images/cat-chef-tikka.jpg" },
          { name: "Mutton Special", img: "/images/dish-mutton-karahi.jpg" },
          { name: "Chef Platter", img: "/images/cat-deals-platter.jpg" },
        ]}
        dishShape="circle"
        speedSec={38}
        entranceVariant="zoom"
        onOrder={onOrder}
      />
    </>
  );
}
