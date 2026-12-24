"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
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
import { Product } from "@/lib/types";
import { formatRs } from "@/lib/utils";

interface CinematicDeckStageProps {
  hotelName: string;
  promisedMinutes?: number;
  videoSrc?: string;
  menuProducts: Product[];
  dealProducts: Product[];
  specialProducts: Product[];
  specialTitle?: string;
  specialSubtitle?: string;
  onViewDetails: (product: Product) => void;
  onOrder: (product: Product) => void;
  onOpenDealsDrawer?: () => void;
}

interface DishLayerProps {
  active: boolean;
  heading: string;
  subtitle: string;
  bgImageSrc: string;
  tint: string;
  accent: string;
  products: Product[];
  dishShape: "circle" | "rounded";
  actionHref?: string;
  actionLabel?: string;
  onViewDetails: (p: Product) => void;
  onOrder: (p: Product) => void;
  /** Progress inside this layer (0 -> 1) used for subtle title dissolve */
  localProgress: number;
}

function DeckDishLayer({
  active,
  heading,
  subtitle,
  bgImageSrc,
  tint,
  accent,
  products,
  dishShape,
  actionHref,
  actionLabel,
  onViewDetails,
  onOrder,
  localProgress,
}: DishLayerProps) {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const visibleProducts = query.trim()
    ? products.filter(
        (p) =>
          p.name.toLowerCase().includes(query.toLowerCase()) ||
          (p.description || "").toLowerCase().includes(query.toLowerCase())
      )
    : products;
  const count = visibleProducts.length;

  useEffect(() => {
    if (idx >= count && count > 0) setIdx(0);
  }, [count, idx]);

  // Advance displayed dish gently as user scrolls through this layer
  const manualRef = useRef(false);
  useEffect(() => {
    if (!active || count <= 1 || query.trim() || manualRef.current) return;
    const mapped = Math.min(count - 1, Math.floor(Math.max(0, Math.min(0.999, localProgress)) * count));
    if (mapped !== idx) {
      setDir(mapped > idx ? 1 : -1);
      setIdx(mapped);
    }
  }, [active, localProgress, count, query, idx]);

  const go = useCallback(
    (d: 1 | -1) => {
      if (count <= 1) return;
      manualRef.current = true;
      setDir(d);
      setIdx((p) => (p + d + count) % count);
    },
    [count]
  );

  // Keyboard ArrowLeft / ArrowRight controls the currently active layer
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

  const current = visibleProducts[Math.min(idx, Math.max(0, count - 1))] || null;
  const shapeClass =
    dishShape === "circle"
      ? "rounded-full h-56 w-56 sm:h-72 sm:w-72 lg:h-[340px] lg:w-[340px]"
      : "rounded-3xl aspect-[4/3] w-64 sm:w-[340px] lg:w-[400px]";

  return (
    <div className="relative h-full w-full flex flex-col justify-center overflow-hidden">
      {/* Crisp Real Background Image */}
      <img
        src={bgImageSrc}
        alt=""
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover opacity-90"
      />
      {/* Subtle Moody Color Tint */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{ background: tint }}
      />

      {!current ? (
        <div className="relative z-10 mx-auto max-w-md px-6 text-center space-y-4">
          <h2 className="font-display text-3xl sm:text-4xl font-black text-white">{heading}</h2>
          <p className="text-sm text-white/75">No dish matched &ldquo;{query}&rdquo;.</p>
          <button
            type="button"
            onClick={() => setQuery("")}
            className="rounded-full bg-gold px-5 py-2 text-xs font-extrabold text-zinc-950"
          >
            Clear Search
          </button>
        </div>
      ) : (
      <div className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 pt-16 sm:pt-20 pb-8 flex flex-col justify-center">
        {/* Bold Centered Section Heading */}
        <div className="text-center mb-6 sm:mb-8">
          <h2 className="font-display text-3xl sm:text-5xl font-black tracking-tight text-white drop-shadow-lg">
            {heading}
          </h2>
          <p className="mt-1.5 mx-auto max-w-xl text-xs sm:text-sm text-white/80">
            {subtitle}
          </p>
        </div>

        {/* Single-Frame Dish Showcase */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-10 items-center">
          <div className="lg:col-span-5 order-2 lg:order-1 text-center lg:text-left space-y-3.5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.id}-meta`}
                initial={{ opacity: 0, x: dir * 20 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: dir * -20 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-3"
              >
                <div className="inline-flex items-center gap-1.5 rounded-full bg-black/45 border border-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
                  {String(idx + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
                </div>
                <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow">
                  {current.name}
                </h3>
                {current.description && (
                  <p className="text-xs sm:text-sm text-white/80 line-clamp-2 max-w-md mx-auto lg:mx-0">
                    {current.description}
                  </p>
                )}
                <div
                  className="text-2xl sm:text-3xl font-black"
                  style={{ color: accent }}
                >
                  {formatRs(current.base_price)}
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => onOrder(current)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-5 py-2.5 text-xs sm:text-sm font-extrabold text-zinc-950 shadow-lg transition hover:scale-105 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    Order Now
                  </button>

                </div>
              </motion.div>
            </AnimatePresence>

            {count > 1 && (
              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-2.5">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Previous dish"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 hover:bg-black/85 border border-white/25 text-white shadow transition hover:scale-105 active:scale-95"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="Next dish"
                  className="flex h-10 w-10 items-center justify-center rounded-full bg-black/55 hover:bg-black/85 border border-white/25 text-white shadow transition hover:scale-105 active:scale-95"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <div className="relative flex-1 min-w-[140px] max-w-[200px]">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-white/50 pointer-events-none" />
                  <input
                    type="text"
                    value={query}
                    onChange={(e) => {
                      setQuery(e.target.value);
                      setIdx(0);
                    }}
                    placeholder="Search..."
                    className="w-full rounded-full bg-black/50 border border-white/20 pl-8 pr-7 py-2 text-xs text-white placeholder-white/50 focus:outline-none focus:border-amber-400/60"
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
            )}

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
                initial={{ opacity: 0, x: dir * 60, scale: 0.92 }}
                animate={{ opacity: 1, x: 0, scale: 1 }}
                exit={{ opacity: 0, x: dir * -60, scale: 0.92 }}
                transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => onViewDetails(current)}
                className={`relative cursor-pointer overflow-hidden shadow-[0_32px_70px_-14px_rgba(0,0,0,0.88)] ring-4 ring-white/15 transition-transform duration-300 hover:scale-[1.03] ${shapeClass}`}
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
      </div>
      )}
    </div>
  );
}

/**
 * Single Locked 100vh Frame holding 4 layered stages:
 *   0: Hero Video (still in place, scrubs on scroll)
 *   1: Full Kitchen Menu (water-fade layer sweeps OVER hero video)
 *   2: Our Deals (water-fade bronze layer sweeps OVER menu)
 *   3: Chef's Signature Cuts (center door-open charcoal layer sweeps OVER deals)
 * Zero vertical jumping between these 4 scenes — one serene locked frame.
 */
export default function CinematicDeckStage({
  hotelName,
  promisedMinutes = 35,
  videoSrc = "/videos/hero-walkin.mp4",
  menuProducts,
  dealProducts,
  specialProducts,
  specialTitle = "Chef's Signature Cuts",
  specialSubtitle = "Traditional namkeen dumba karahi & smoky seekh kebab.",
  onViewDetails,
  onOrder,
  onOpenDealsDrawer,
}: CinematicDeckStageProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let targetP = 0;
    let smoothP = 0;
    let rafId: number | null = null;

    const readScroll = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      targetP = Math.max(0, Math.min(1, -rect.top / scrollable));
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    const tick = () => {
      // Smooth spring lerp eliminates harsh scroll stepiness
      const diff = targetP - smoothP;
      smoothP = Math.abs(diff) < 0.004 ? targetP : smoothP + diff * 0.18;
      setProgress(smoothP);

      // Throttled seek (!vid.seeking) keeps decoder butter-smooth with zero lag
      const vid = videoRef.current;
      if (vid && videoReady && vid.duration && Number.isFinite(vid.duration) && !vid.seeking) {
        const vp = Math.min(1, smoothP / 0.28);
        const targetTime = vp * Math.max(0, vid.duration - 0.06);
        if (Math.abs(vid.currentTime - targetTime) > 0.06) {
          try {
            vid.currentTime = targetTime;
          } catch {
            // ignore seek contention
          }
        }
      }

      if (Math.abs(targetP - smoothP) >= 0.004) {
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
  }, [videoReady]);

  // Smooth layer reveal progress (0 -> 1)
  const clamp = (v: number) => Math.max(0, Math.min(1, v));
  const menuLayer = clamp((progress - 0.14) / 0.14); // Water-fade OVER hero
  const dealsLayer = clamp((progress - 0.42) / 0.14); // Water-fade OVER menu
  const specLayer = clamp((progress - 0.70) / 0.14); // Door-open OVER deals

  const activeStage =
    specLayer > 0.55 ? 3 : dealsLayer > 0.55 ? 2 : menuLayer > 0.55 ? 1 : 0;

  const jumpToProgress = (targetP: number) => {
    const outer = outerRef.current;
    if (!outer) return;
    const scrollable = outer.offsetHeight - window.innerHeight;
    const top = outer.offsetTop + targetP * scrollable;
    window.scrollTo({ top, behavior: "smooth" });
  };

  return (
    <section
      id="hero-stage"
      ref={outerRef}
      className="relative w-full h-[360vh]"
      aria-label="Interactive showcase"
    >
      {/* LOCKED STATIC 100vh FRAME — Layers morph OVER each other here */}
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0e0a07]">
        {/* LAYER 0: Hero Waiter-Menu Video (Stays locked in place!) */}
        <div
          className="absolute inset-0 z-0"
          style={{
            opacity: 1 - Math.min(1, menuLayer * 1.25),
            transform: `scale(${1 + clamp(progress / 0.34) * 0.08})`,
            willChange: "transform",
          }}
        >
          {!videoFailed ? (
            <video
              ref={videoRef}
              src={videoSrc}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src="/images/dastarkhwan-table.jpg"
              alt={`${hotelName} dining table`}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/55 via-black/30 to-black/75" />

          {/* Opening Headline (fades out gently as scroll starts) */}
          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center"
            style={{
              opacity: clamp(1 - progress * 12),
              transform: `translate3d(0, ${-progress * 110}px, 0)`,
              pointerEvents: activeStage === 0 ? "auto" : "none",
            }}
          >
            <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-amber-400/30 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
              <Flame className="h-3.5 w-3.5" />
              {promisedMinutes}m On-Time Guarantee · Live Charcoal
            </span>
            <h1 className="mt-5 font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl max-w-4xl leading-[1.06]">
              Authentic Peshawari Karahi, Served Hot.
            </h1>
            <p className="mt-4 max-w-xl text-sm sm:text-lg text-amber-50/85">
              Scroll to wash straight into our live kitchen menu — no page jumping.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => jumpToProgress(0.38)}
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-7 py-3.5 text-sm font-extrabold text-zinc-950 shadow-2xl transition hover:scale-105"
              >
                Explore Menu <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDealsDrawer ? onOpenDealsDrawer() : jumpToProgress(0.66)
                }
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition hover:scale-105"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                Our Deals
              </button>
            </div>
          </div>
        </div>

        {/* LAYER 1: Full Kitchen Menu — Silky Liquid Blend (Zero Ghosting) */}
        <div
          id="menu"
          className="absolute inset-0 z-10 will-change-[opacity,transform]"
          style={{
            opacity: menuLayer * (1 - Math.min(1, dealsLayer * 1.4)),
            transform: `scale(${1.04 - menuLayer * 0.04})`,
            visibility: activeStage === 1 || (menuLayer > 0.02 && dealsLayer < 0.85) ? "visible" : "hidden",
            pointerEvents: activeStage === 1 ? "auto" : "none",
          }}
        >
          <DeckDishLayer
            active={activeStage === 1}
            heading="Full Kitchen Menu"
            subtitle="Fresh mutton karahi, charcoal tikka & hand-beaten naan straight from our iron wok."
            bgImageSrc="/images/dastarkhwan-table.jpg"
            tint="linear-gradient(135deg, rgba(16,10,6,0.52) 0%, rgba(22,14,8,0.34) 55%, rgba(12,8,5,0.58) 100%)"
            accent="#fbbf24"
            products={menuProducts}
            dishShape="circle"
            actionHref="/menu"
            actionLabel="Browse Full Menu Grid"
            onViewDetails={onViewDetails}
            onOrder={onOrder}
            localProgress={clamp((progress - 0.14) / 0.28)}
          />
        </div>

        {/* LAYER 2: Our Deals — Silky Liquid Blend (Zero Ghosting) */}
        <div
          id="deals"
          className="absolute inset-0 z-20 will-change-[opacity,transform]"
          style={{
            opacity: dealsLayer * (1 - Math.min(1, specLayer * 1.4)),
            transform: `scale(${1.04 - dealsLayer * 0.04})`,
            visibility: activeStage === 2 || (dealsLayer > 0.02 && specLayer < 0.85) ? "visible" : "hidden",
            pointerEvents: activeStage === 2 ? "auto" : "none",
          }}
        >
          <DeckDishLayer
            active={activeStage === 2}
            heading="Our Deals"
            subtitle="Complete Shinwari combo platters, karahi packages & cold drink bundles."
            bgImageSrc="/images/bg-deals-stage.jpg"
            tint="linear-gradient(135deg, rgba(20,10,6,0.50) 0%, rgba(30,14,8,0.32) 55%, rgba(14,8,5,0.58) 100%)"
            accent="#fb923c"
            products={dealProducts}
            dishShape="rounded"
            actionHref="/deals"
            actionLabel="View All Deals"
            onViewDetails={onViewDetails}
            onOrder={onOrder}
            localProgress={clamp((progress - 0.42) / 0.28)}
          />
        </div>

        {/* LAYER 3: Chef's Signature Cuts — Silky Liquid Blend (Zero Ghosting) */}
        <div
          id="specialties"
          className="absolute inset-0 z-30 will-change-[opacity,transform]"
          style={{
            opacity: specLayer,
            transform: `scale(${1.04 - specLayer * 0.04})`,
            visibility: specLayer > 0.02 ? "visible" : "hidden",
            pointerEvents: activeStage === 3 ? "auto" : "none",
          }}
        >
          <DeckDishLayer
            active={activeStage === 3}
            heading={specialTitle}
            subtitle={specialSubtitle}
            bgImageSrc="/images/bg-charcoal-stage.jpg"
            tint="linear-gradient(135deg, rgba(16,8,6,0.52) 0%, rgba(28,12,8,0.34) 55%, rgba(12,6,5,0.58) 100%)"
            accent="#f87171"
            products={specialProducts}
            dishShape="rounded"
            onViewDetails={onViewDetails}
            onOrder={onOrder}
            localProgress={clamp((progress - 0.70) / 0.28)}
          />
        </div>

        {/* Minimal Stage Switcher Dots (Right Edge) */}
        <div className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5">
          {[
            { label: "Home", p: 0, s: 0 },
            { label: "Menu", p: 0.38, s: 1 },
            { label: "Our Deals", p: 0.66, s: 2 },
            { label: "Specials", p: 0.96, s: 3 },
          ].map((item) => {
            const isAct = activeStage === item.s;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => jumpToProgress(item.p)}
                className="group flex items-center gap-2 focus:outline-none"
                aria-label={`Jump to ${item.label}`}
              >
                <span
                  className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-black/75 border border-white/15 transition ${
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
  );
}
