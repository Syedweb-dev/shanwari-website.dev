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
  onOrder: (p: Product) => void;
  /** 0 -> 1 progress inside this layer: 0..0.24 shows centered heading ONLY, 0.24..1 shows items starting at #01 */
  localProgress: number;
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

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
  onOrder,
  localProgress,
}: DishLayerProps) {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const manualRef = useRef(false);

  // Reset to Item #01 cleanly whenever user enters this layer from outside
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

  // Beat 1: Centered Heading ONLY (0 -> 0.22)
  // Beat 2: Items appear starting strictly at #01 (0.22 -> 1.0)
  const itemsReveal = clamp01((localProgress - 0.2) / 0.12);
  const introTitleOnly = 1 - itemsReveal;
  const itemScrollProgress = clamp01((localProgress - 0.3) / 0.68);

  useEffect(() => {
    if (!active || count <= 1 || query.trim() || manualRef.current) return;
    const mapped = Math.min(
      count - 1,
      Math.max(0, Math.floor(itemScrollProgress * count))
    );
    if (mapped !== idx) {
      setDir(mapped > idx ? 1 : -1);
      setIdx(mapped);
    }
  }, [active, itemScrollProgress, count, query, idx]);

  const go = useCallback(
    (d: 1 | -1) => {
      if (count <= 1) return;
      manualRef.current = true;
      setDir(d);
      setIdx((p) => (p + d + count) % count);
    },
    [count]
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
      ? "rounded-full h-52 w-52 sm:h-72 sm:w-72 lg:h-[330px] lg:w-[330px]"
      : "rounded-3xl aspect-[4/3] w-64 sm:w-[340px] lg:w-[400px]";

  return (
    <div className="relative h-full w-full flex flex-col justify-center overflow-hidden">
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

      {/* Beat 1: Dedicated Centered Title Splash before dishes appear */}
      <div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center will-change-[opacity,transform]"
        style={{
          opacity: introTitleOnly,
          transform: `scale(${0.96 + introTitleOnly * 0.04})`,
          visibility: introTitleOnly > 0.02 ? "visible" : "hidden",
        }}
      >
        <h2 className="font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl">
          {heading}
        </h2>
        <p className="mt-3 max-w-xl text-sm sm:text-base text-white/85">
          {subtitle}
        </p>
      </div>

      {/* Beat 2: Actual Dish Showcase (starts cleanly at #01) */}
      <div
        className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 pt-16 sm:pt-20 pb-8 flex flex-col justify-center will-change-[opacity,transform]"
        style={{
          opacity: itemsReveal,
          transform: `translate3d(0, ${(1 - itemsReveal) * 26}px, 0)`,
          pointerEvents: itemsReveal > 0.45 && active ? "auto" : "none",
        }}
      >
        <div className="text-center mb-4 sm:mb-6">
          <h2 className="font-display text-2xl sm:text-4xl font-black tracking-tight text-white drop-shadow-lg">
            {heading}
          </h2>
        </div>

        {!current ? (
          <div className="mx-auto max-w-md text-center space-y-3">
            <p className="text-sm text-white/80">No dish matched &ldquo;{query}&rdquo;.</p>
            <button
              type="button"
              onClick={() => setQuery("")}
              className="rounded-full bg-gold px-5 py-2 text-xs font-extrabold text-zinc-950"
            >
              Clear Search
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-10 items-center">
            <div className="lg:col-span-5 order-2 lg:order-1 text-center lg:text-left space-y-3">
              <AnimatePresence mode="wait">
                <motion.div
                  key={`${current.id}-meta`}
                  initial={{ opacity: 0, x: dir * 18 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: dir * -18 }}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2.5"
                >
                  <div className="inline-flex items-center gap-1.5 rounded-full bg-black/50 border border-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
                    {String(safeIdx + 1).padStart(2, "0")} / {String(count).padStart(2, "0")}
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
                      className="inline-flex items-center gap-1.5 rounded-full bg-gold hover:bg-amber-300 px-6 py-2.5 text-xs sm:text-sm font-extrabold text-zinc-950 shadow-lg transition hover:scale-105 active:scale-95"
                    >
                      <Plus className="h-4 w-4" />
                      Order Now
                    </button>
                  </div>
                </motion.div>
              </AnimatePresence>

              <div className="pt-2 flex flex-wrap items-center justify-center lg:justify-start gap-2">
                {count > 1 && (
                  <>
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
                  </>
                )}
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
                    className="w-full rounded-full bg-black/55 border border-white/20 pl-8 pr-7 py-2 text-xs text-white placeholder-white/50 focus:outline-none focus:border-amber-400/60"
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
                  initial={{ opacity: 0, x: dir * 50, scale: 0.94 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: dir * -50, scale: 0.94 }}
                  transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => onOrder(current)}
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
        )}
      </div>
    </div>
  );
}

/**
 * Locked 100vh Stage Deck with generous scroll pacing:
 *  - 0.00 -> 0.22: Hero Video (autoplay loop on mobile for smooth speed; scroll-scrubbed on desktop)
 *  - 0.22 -> 0.48: Full Kitchen Menu (Heading first -> #01 -> #02 -> ...)
 *  - 0.48 -> 0.74: Our Deals (Heading first -> #01 -> #02 -> ...)
 *  - 0.74 -> 1.00: Chef's Signature Cuts (Heading first -> #01 -> #02 -> ...)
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
  onOrder,
  onOpenDealsDrawer,
}: CinematicDeckStageProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let targetP = 0;
    let smoothP = 0;
    let rafId: number | null = null;

    const readScroll = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      targetP = clamp01(-rect.top / scrollable);
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    const tick = () => {
      const diff = targetP - smoothP;
      smoothP = Math.abs(diff) < 0.003 ? targetP : smoothP + diff * 0.16;
      setProgress(smoothP);

      // Scroll-scrub video on desktop; mobile uses smooth native muted autoPlay loop
      const vid = videoRef.current;
      if (
        !isMobile &&
        vid &&
        videoReady &&
        vid.duration &&
        Number.isFinite(vid.duration) &&
        !vid.seeking
      ) {
        const vp = Math.min(1, smoothP / 0.22);
        const targetTime = vp * Math.max(0, vid.duration - 0.06);
        if (Math.abs(vid.currentTime - targetTime) > 0.05) {
          try {
            vid.currentTime = targetTime;
          } catch {
            // ignore seek contention
          }
        }
      }

      if (Math.abs(targetP - smoothP) >= 0.003) {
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
  }, [videoReady, isMobile]);

  // Smooth non-ghosting crossfade windows
  const menuBlend = clamp01((progress - 0.18) / 0.06);
  const dealsBlend = clamp01((progress - 0.44) / 0.06);
  const specBlend = clamp01((progress - 0.70) / 0.06);

  const activeStage =
    progress >= 0.72 ? 3 : progress >= 0.46 ? 2 : progress >= 0.20 ? 1 : 0;

  const jumpTo = (targetP: number) => {
    const outer = outerRef.current;
    if (!outer) return;
    const scrollable = outer.offsetHeight - window.innerHeight;
    window.scrollTo({ top: outer.offsetTop + targetP * scrollable, behavior: "smooth" });
  };

  return (
    <section
      id="hero-stage"
      ref={outerRef}
      className="relative w-full h-[520vh]"
      aria-label="Interactive showcase"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#120d09]">
        {/* LAYER 0: Hero Waiter-Menu Video */}
        <div
          className="absolute inset-0 z-0"
          style={{
            opacity: 1 - Math.min(1, menuBlend * 1.25),
            visibility: menuBlend < 0.95 ? "visible" : "hidden",
            transform: `scale(${1 + clamp01(progress / 0.22) * 0.06})`,
          }}
        >
          {!videoFailed ? (
            <video
              ref={videoRef}
              src={videoSrc}
              muted
              playsInline
              autoPlay={isMobile}
              loop={isMobile}
              preload={isMobile ? "metadata" : "auto"}
              onLoadedMetadata={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src="/images/dastarkhwan-table.jpg"
              alt={`${hotelName}`}
              className="h-full w-full object-cover"
            />
          )}
          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/70" />

          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center"
            style={{
              opacity: clamp01(1 - progress * 14),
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
              Scroll smoothly to enter {hotelName}.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => jumpTo(0.28)}
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-7 py-3.5 text-sm font-extrabold text-zinc-950 shadow-2xl transition hover:scale-105"
              >
                Explore Menu <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDealsDrawer ? onOpenDealsDrawer() : jumpTo(0.54)
                }
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition hover:scale-105"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                Our Deals
              </button>
            </div>
          </div>
        </div>

        {/* LAYER 1: Full Kitchen Menu (0.20 -> 0.46) */}
        <div
          id="menu"
          className="absolute inset-0 z-10 will-change-[opacity,transform]"
          style={{
            opacity: menuBlend * (1 - Math.min(1, dealsBlend * 1.4)),
            transform: `scale(${1.03 - menuBlend * 0.03})`,
            visibility: activeStage === 1 || (menuBlend > 0.02 && dealsBlend < 0.85) ? "visible" : "hidden",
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
            onOrder={onOrder}
            localProgress={clamp01((progress - 0.18) / 0.28)}
          />
        </div>

        {/* LAYER 2: Our Deals (0.46 -> 0.72) */}
        <div
          id="deals"
          className="absolute inset-0 z-20 will-change-[opacity,transform]"
          style={{
            opacity: dealsBlend * (1 - Math.min(1, specBlend * 1.4)),
            transform: `scale(${1.03 - dealsBlend * 0.03})`,
            visibility: activeStage === 2 || (dealsBlend > 0.02 && specBlend < 0.85) ? "visible" : "hidden",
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
            onOrder={onOrder}
            localProgress={clamp01((progress - 0.44) / 0.28)}
          />
        </div>

        {/* LAYER 3: Chef's Signature Cuts (0.72 -> 1.00) */}
        <div
          id="specialties"
          className="absolute inset-0 z-30 will-change-[opacity,transform]"
          style={{
            opacity: specBlend,
            transform: `scale(${1.03 - specBlend * 0.03})`,
            visibility: specBlend > 0.02 ? "visible" : "hidden",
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
            onOrder={onOrder}
            localProgress={clamp01((progress - 0.70) / 0.30)}
          />
        </div>

        {/* Stage Switcher Dots */}
        <div className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5">
          {[
            { label: "Home", p: 0, s: 0 },
            { label: "Menu", p: 0.28, s: 1 },
            { label: "Our Deals", p: 0.54, s: 2 },
            { label: "Specials", p: 0.80, s: 3 },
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
