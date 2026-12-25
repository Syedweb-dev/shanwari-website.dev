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
  /** Layer-relative progress 0 -> 1 inside its DYNAMIC weighted height */
  localProgress: number;
  /** Share of this layer dedicated to the centered heading splash (computed dynamically) */
  headingFrac: number;
  /** Share of this layer dedicated to holding the final dish cleanly (computed dynamically) */
  holdFrac: number;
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
  headingFrac,
  holdFrac,
}: DishLayerProps) {
  const [idx, setIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const [query, setQuery] = useState("");
  const manualRef = useRef(false);

  // Reset cleanly to #01 whenever re-entering this layer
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

  // Dynamic beats inside this section:
  // 1) Centered Heading Splash: [0, headingFrac]
  // 2) Sequential Dishes #01..#N: [headingFrac, 1 - holdFrac]
  // 3) Crisp Hold Beat on Final Dish: [1 - holdFrac, 1]
  const fadeOutEnd = Math.max(0.08, headingFrac);
  const introTitleOnly = 1 - clamp01((localProgress - fadeOutEnd * 0.65) / (fadeOutEnd * 0.35));
  const itemsReveal = clamp01((localProgress - fadeOutEnd * 0.78) / 0.08);
  const itemsSpan = Math.max(0.15, 1 - headingFrac - holdFrac);
  const itemScrollProgress = clamp01((localProgress - headingFrac) / itemsSpan);

  // Smooth step index + intra-step fill (0 -> 1) so users FEEL when the next dish is coming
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

      {/* Beat 1: Dedicated Centered Title Splash (alone before items appear) */}
      <div
        className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-center px-6 text-center will-change-[opacity,transform]"
        style={{
          opacity: introTitleOnly,
          transform: `scale(${0.95 + introTitleOnly * 0.05})`,
          visibility: introTitleOnly > 0.01 ? "visible" : "hidden",
        }}
      >
        <h2 className="font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl">
          {heading}
        </h2>
        <p className="mt-3 max-w-xl text-sm sm:text-base text-white/85">
          {subtitle}
        </p>
      </div>

      {/* Beat 2–3: Sequential Dish Showcase with live step progress pills */}
      <div
        className="relative z-10 mx-auto w-full max-w-6xl px-5 sm:px-8 pt-16 sm:pt-20 pb-8 flex flex-col justify-center will-change-[opacity,transform]"
        style={{
          opacity: itemsReveal,
          transform: `translate3d(0, ${(1 - itemsReveal) * 22}px, 0)`,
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
              {/* Visual Step Progress Bar so users ALWAYS see which dish is active & what's next */}
              <div className="flex flex-col items-center lg:items-start gap-1.5">
                <div className="inline-flex items-center gap-2 rounded-full bg-black/55 border border-white/15 px-3 py-0.5 text-[10px] font-bold uppercase tracking-[0.2em] text-amber-200">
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
                          className="relative h-1.5 flex-1 rounded-full bg-white/20 overflow-hidden transition-all"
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
                  initial={{ opacity: 0, y: 12, x: dir * 16 }}
                  animate={{ opacity: 1, y: 0, x: 0 }}
                  exit={{ opacity: 0, y: -10, x: dir * -16 }}
                  transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                  className="space-y-2"
                >
                  <h3 className="font-display text-2xl sm:text-4xl font-extrabold text-white leading-tight drop-shadow">
                    {current.name}
                  </h3>

                  {current.description && (
                    <div className="max-h-20 sm:max-h-24 overflow-y-auto pr-1 text-xs sm:text-sm text-white/85 leading-relaxed max-w-md mx-auto lg:mx-0">
                      {current.description}
                    </div>
                  )}

                  {(variations.length > 0 || addons.length > 0) && (
                    <div className="flex flex-wrap items-center justify-center lg:justify-start gap-1.5 pt-0.5">
                      {variations.slice(0, 4).map((v) => (
                        <span
                          key={v.label}
                          className="rounded-full bg-black/45 border border-white/15 px-2.5 py-0.5 text-[10px] font-semibold text-amber-100"
                        >
                          {v.label}
                        </span>
                      ))}
                      {addons.length > 0 && (
                        <span className="rounded-full bg-amber-500/20 border border-amber-400/30 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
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
                  initial={{ opacity: 0, x: dir * 56, scale: 0.92 }}
                  animate={{ opacity: 1, x: 0, scale: 1 }}
                  exit={{ opacity: 0, x: dir * -56, scale: 0.92 }}
                  transition={{ duration: 0.36, ease: [0.22, 1, 0.36, 1] }}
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
 * Dynamic item-count weighted Stage Deck:
 *  - Every section gets height proportional to its REAL product count (NO dead empty scroll on 1-item sections,
 *    NO rushed skipping on multi-item sections!).
 *  - Hero video uses a silent WebView/iOS/Android primer + native play-button suppression + poster layer
 *    so mobile APK/WebView NEVER displays a blank box or play button icon.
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
  const primedRef = useRef(false);
  const [videoReady, setVideoReady] = useState(false);
  const [hasFrame, setHasFrame] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const check = () => setIsMobile(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  // Dynamic timeline weights (ZERO black gap — layers blend seamlessly inside each other)
  const timeline = useMemo(() => {
    const heroVh = 105;
    const headVh = 44;
    const perItemVh = 66;
    const holdVh = 22;

    const menuCount = Math.max(1, menuProducts.length);
    const dealCount = Math.max(1, dealProducts.length);
    const specCount = Math.max(1, specialProducts.length);

    const menuVh = headVh + menuCount * perItemVh + holdVh;
    const dealVh = headVh + dealCount * perItemVh + holdVh;
    const specVh = headVh + specCount * perItemVh + holdVh;

    const totalVh = heroVh + menuVh + dealVh + specVh;

    const heroEnd = heroVh / totalVh;
    const menuStart = heroEnd;
    const menuEnd = (heroVh + menuVh) / totalVh;
    const dealStart = menuEnd;
    const dealEnd = (heroVh + menuVh + dealVh) / totalVh;
    const specStart = dealEnd;

    return {
      totalVh,
      heroEnd,
      menuStart,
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

  // One-shot silent primer unlocks frame decoding on iOS Safari, Android Chrome & Android APK WebView
  const primeVideo = useCallback(() => {
    if (primedRef.current || videoFailed) return;
    const vid = videoRef.current;
    if (!vid) return;
    primedRef.current = true;
    try {
      vid.muted = true;
      const p = vid.play();
      if (p && typeof p.then === "function") {
        p.then(() => {
          vid.pause();
          setHasFrame(true);
        }).catch(() => {
          primedRef.current = false;
        });
      }
    } catch {
      primedRef.current = false;
    }
  }, [videoFailed]);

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
      if (!primedRef.current && targetP > 0.002) {
        primeVideo();
      }
      if (rafId === null) rafId = requestAnimationFrame(tick);
    };

    const tick = () => {
      const diff = targetP - smoothP;
      smoothP = Math.abs(diff) < 0.0012 ? targetP : smoothP + diff * 0.14;

      if (Math.abs(smoothP - lastCommittedP) >= 0.0015 || smoothP === targetP) {
        lastCommittedP = smoothP;
        setProgress(smoothP);
      }

      // Smooth scroll-scrubbing on desktop (mobile/APK uses zero-lag local scroll-linked cinematic frames)
      const vid = videoRef.current;
      if (
        !isMobile &&
        vid &&
        videoReady &&
        vid.duration &&
        Number.isFinite(vid.duration) &&
        !vid.seeking
      ) {
        const vp = clamp01(smoothP / Math.max(0.08, timeline.heroEnd));
        const targetTime = vp * Math.max(0, vid.duration - 0.06);
        if (Math.abs(vid.currentTime - targetTime) > 0.04) {
          try {
            vid.currentTime = targetTime;
            if (!hasFrame && vid.readyState >= 2) setHasFrame(true);
          } catch {
            // ignore seek contention
          }
        }
      }

      if (Math.abs(targetP - smoothP) >= 0.0012) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const onFirstGesture = () => primeVideo();

    readScroll();
    window.addEventListener("scroll", readScroll, { passive: true });
    window.addEventListener("resize", readScroll, { passive: true });
    window.addEventListener("touchstart", onFirstGesture, { passive: true, once: true });
    window.addEventListener("pointerdown", onFirstGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener("scroll", readScroll);
      window.removeEventListener("resize", readScroll);
      window.removeEventListener("touchstart", onFirstGesture);
      window.removeEventListener("pointerdown", onFirstGesture);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [videoReady, hasFrame, isMobile, primeVideo, timeline.heroEnd]);

  // Seamless overlapping dissolve — new layer emerges directly OVER previous layer (ZERO black gap!)
  const fadeW = 0.032;
  const heroOpacity = 1;

  const menuIn = clamp01((progress - (timeline.menuStart - fadeW * 0.5)) / fadeW);
  const menuOpacity = menuIn;

  const dealIn = clamp01((progress - (timeline.dealStart - fadeW * 0.5)) / fadeW);
  const dealOpacity = dealIn;

  const specIn = clamp01((progress - (timeline.specStart - fadeW * 0.5)) / fadeW);
  const specOpacity = specIn;

  const activeStage =
    progress >= timeline.specStart
      ? 3
      : progress >= timeline.dealStart
      ? 2
      : progress >= timeline.menuStart
      ? 1
      : 0;

  const jumpTo = (targetP: number) => {
    const outer = outerRef.current;
    if (!outer) return;
    const scrollable = outer.offsetHeight - window.innerHeight;
    window.scrollTo({
      top: outer.offsetTop + targetP * scrollable,
      behavior: "smooth",
    });
  };

  return (
    <section
      id="hero-stage"
      ref={outerRef}
      style={{ height: `${timeline.totalVh}vh` }}
      className="relative w-full"
      aria-label="Interactive showcase"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#120d09]">
        {/* LAYER 0: Hero Waiter-Menu Video (scroll-scrubbed, zero native play button on APK/mobile) */}
        <div
          className="absolute inset-0 z-0 will-change-[opacity,transform]"
          style={{
            opacity: heroOpacity,
            visibility: menuIn < 0.99 ? "visible" : "hidden",
            transform: `scale(${1 + clamp01(progress / Math.max(0.08, timeline.heroEnd)) * 0.06})`,
          }}
        >
          {/* Instant 60fps scroll-driven hero backdrop for mobile/APK (zero buffering, zero play button) */}
          <img
            src="/images/bg-charcoal-stage.jpg"
            alt={hotelName}
            className="absolute inset-0 h-full w-full object-cover will-change-transform"
            style={{
              opacity: isMobile ? 1 - clamp01((progress / Math.max(0.08, timeline.heroEnd)) * 1.15) : 0,
              transform: `scale(${1.02 + clamp01(progress / Math.max(0.08, timeline.heroEnd)) * 0.1})`,
            }}
          />
          <img
            src="/images/dastarkhwan-table.jpg"
            alt={hotelName}
            className="absolute inset-0 h-full w-full object-cover will-change-transform"
            style={{
              opacity: isMobile ? clamp01((progress / Math.max(0.08, timeline.heroEnd)) * 1.15) : 1,
              transform: `scale(${1.0 + clamp01(progress / Math.max(0.08, timeline.heroEnd)) * 0.08})`,
            }}
          />

          {!isMobile && !videoFailed && (
            <video
              ref={videoRef}
              src={videoSrc}
              poster="/images/dastarkhwan-table.jpg"
              muted
              playsInline
              controls={false}
              disablePictureInPicture
              disableRemotePlayback
              preload="auto"
              onLoadedMetadata={() => {
                setVideoReady(true);
                primeVideo();
              }}
              onLoadedData={() => setHasFrame(true)}
              onError={() => setVideoFailed(true)}
              className={`hero-scrub-video absolute inset-0 h-full w-full object-cover transition-opacity duration-300 ${
                hasFrame ? "opacity-100" : "opacity-0"
              }`}
              {...({
                "webkit-playsinline": "true",
                "x5-playsinline": "true",
                "x5-video-player-type": "h5",
              } as Record<string, string>)}
            />
          )}

          <div className="absolute inset-0 bg-gradient-to-b from-black/50 via-black/25 to-black/70" />

          <div
            className="absolute inset-0 flex flex-col items-center justify-center px-5 text-center will-change-[opacity,transform]"
            style={{
              opacity: clamp01(1 - (progress / Math.max(0.06, timeline.heroEnd)) * 2.2),
              transform: `translate3d(0, ${-progress * 140}px, 0)`,
              pointerEvents: activeStage === 0 && progress < timeline.heroEnd * 0.35 ? "auto" : "none",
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
              Scroll slowly to step inside {hotelName}.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => jumpTo(timeline.menuStart + (timeline.menuEnd - timeline.menuStart) * (timeline.menuHeadFrac + 0.04))}
                className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-7 py-3.5 text-sm font-extrabold text-zinc-950 shadow-2xl transition hover:scale-105"
              >
                Explore Menu <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() =>
                  onOpenDealsDrawer
                    ? onOpenDealsDrawer()
                    : jumpTo(timeline.dealStart + (timeline.dealEnd - timeline.dealStart) * (timeline.dealHeadFrac + 0.04))
                }
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition hover:scale-105"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                Our Deals
              </button>
            </div>
          </div>
        </div>

        {/* LAYER 1: Full Kitchen Menu */}
        <div
          id="menu"
          className="absolute inset-0 z-10 will-change-[opacity,transform]"
          style={{
            opacity: menuOpacity,
            transform: `scale(${1.02 - menuIn * 0.02})`,
            visibility: menuOpacity > 0.01 && dealIn < 0.99 ? "visible" : "hidden",
            pointerEvents: activeStage === 1 && menuOpacity > 0.5 ? "auto" : "none",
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
            localProgress={clamp01((progress - timeline.menuStart) / Math.max(0.01, timeline.menuEnd - timeline.menuStart))}
            headingFrac={timeline.menuHeadFrac}
            holdFrac={timeline.menuHoldFrac}
          />
        </div>

        {/* LAYER 2: Our Deals */}
        <div
          id="deals"
          className="absolute inset-0 z-20 will-change-[opacity,transform]"
          style={{
            opacity: dealOpacity,
            transform: `scale(${1.02 - dealIn * 0.02})`,
            visibility: dealOpacity > 0.01 && specIn < 0.99 ? "visible" : "hidden",
            pointerEvents: activeStage === 2 && dealOpacity > 0.5 ? "auto" : "none",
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
            localProgress={clamp01((progress - timeline.dealStart) / Math.max(0.01, timeline.dealEnd - timeline.dealStart))}
            headingFrac={timeline.dealHeadFrac}
            holdFrac={timeline.dealHoldFrac}
          />
        </div>

        {/* LAYER 3: Chef's Signature Cuts */}
        <div
          id="specialties"
          className="absolute inset-0 z-30 will-change-[opacity,transform]"
          style={{
            opacity: specOpacity,
            transform: `scale(${1.02 - specIn * 0.02})`,
            visibility: specOpacity > 0.01 ? "visible" : "hidden",
            pointerEvents: activeStage === 3 && specOpacity > 0.5 ? "auto" : "none",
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
            localProgress={clamp01((progress - timeline.specStart) / Math.max(0.01, 1 - timeline.specStart))}
            headingFrac={timeline.specHeadFrac}
            holdFrac={timeline.specHoldFrac}
          />
        </div>

        {/* Stage Switcher Dots */}
        <div className="hidden sm:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5">
          {[
            { label: "Home", p: 0, s: 0 },
            { label: "Menu", p: timeline.menuStart + 0.02, s: 1 },
            { label: "Our Deals", p: timeline.dealStart + 0.02, s: 2 },
            { label: "Specials", p: timeline.specStart + 0.02, s: 3 },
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
