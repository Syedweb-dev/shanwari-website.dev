"use client";

import React, { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, Flame, Sparkles } from "lucide-react";

interface HeroScrollVideoProps {
  hotelName: string;
  promisedMinutes?: number;
  videoSrc?: string;
  posterSrc?: string;
  onScrollToMenu?: () => void;
  onOpenDeals?: () => void;
}

/**
 * Sticky scroll-scrubbed Hero section (3-beat cinematic storytelling):
 *  - 0–32%: Main center headline fades out smoothly as scrolling begins
 *  - 28–66%: Subtle left-side charcoal craft intro glides in
 *  - 62–98%: Subtle right-side table menu cue glides in before handing off to Menu
 */
export default function HeroScrollVideo({
  hotelName,
  promisedMinutes = 35,
  videoSrc = "/videos/hero-walkin.mp4",
  posterSrc = "/images/dastarkhwan-table.jpg",
  onScrollToMenu,
  onOpenDeals,
}: HeroScrollVideoProps) {
  const outerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [videoReady, setVideoReady] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let rafId: number | null = null;

    const update = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      const raw = -rect.top / scrollable;
      const p = Math.max(0, Math.min(1, raw));
      setProgress(p);

      const vid = videoRef.current;
      if (vid && videoReady && vid.duration && Number.isFinite(vid.duration)) {
        const targetTime = p * Math.max(0, vid.duration - 0.05);
        if (Math.abs(vid.currentTime - targetTime) > 0.035) {
          try {
            vid.currentTime = targetTime;
          } catch {
            // ignore seek contention
          }
        }
      }
      rafId = null;
    };

    const onScroll = () => {
      if (rafId === null) {
        rafId = requestAnimationFrame(update);
      }
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [videoReady]);

  // Beat 1: Center Headline fades out cleanly
  const heroOpacity = Math.max(0, 1 - progress * 3.4);
  // Beat 2: Left-side intro fades in around 0.25–0.65
  const leftOpacity =
    progress < 0.22
      ? 0
      : progress < 0.42
        ? (progress - 0.22) / 0.2
        : progress < 0.6
          ? 1
          : Math.max(0, 1 - (progress - 0.6) / 0.16);
  // Beat 3: Right-side table cue fades in around 0.6–0.98
  const rightOpacity =
    progress < 0.56
      ? 0
      : progress < 0.74
        ? (progress - 0.56) / 0.18
        : Math.max(0, 1 - Math.max(0, progress - 0.9) / 0.12);

  const mediaScale = 1 + progress * 0.16;
  const veilOpacity = Math.min(0.76, 0.34 + progress * 0.38);

  return (
    <div
      id="hero-stage"
      ref={outerRef}
      className="shinwari-hero-shell relative w-full h-[155vh] sm:h-[170vh]"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0e0a07]">
        {/* Background Scroll-Scrubbed Video */}
        <div
          className="absolute inset-0 will-change-transform"
          style={{ transform: `scale(${mediaScale})` }}
        >
          {!videoFailed ? (
            <video
              ref={videoRef}
              src={videoSrc}
              poster={posterSrc}
              muted
              playsInline
              preload="auto"
              onLoadedMetadata={() => setVideoReady(true)}
              onError={() => setVideoFailed(true)}
              className="h-full w-full object-cover"
            />
          ) : (
            <img
              src={posterSrc}
              alt={`${hotelName} dining table`}
              className="h-full w-full object-cover"
            />
          )}
        </div>

        {/* Soft cinematic vignette */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, rgba(12,9,6,${veilOpacity * 0.78}) 0%, rgba(12,9,6,${veilOpacity * 0.32}) 48%, rgba(12,9,6,${Math.min(0.92, veilOpacity + 0.25)}) 100%)`,
          }}
        />

        {/* Beat 1: Center Opening Headline */}
        <div
          className="absolute inset-0 z-10 flex flex-col items-center justify-center px-4 sm:px-6 text-center will-change-transform"
          style={{
            opacity: heroOpacity,
            transform: `translate3d(0, ${-progress * 60}px, 0)`,
            pointerEvents: heroOpacity < 0.15 ? "none" : "auto",
          }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-amber-400/30 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300">
            <Flame className="h-3.5 w-3.5" />
            {promisedMinutes}m On-Time Guarantee · Live Charcoal
          </span>

          <h1 className="mt-5 font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl max-w-4xl leading-[1.06]">
            Authentic Peshawari Karahi, Served Hot.
          </h1>

          <p className="mt-4 max-w-xl text-sm sm:text-lg text-amber-50/85 leading-relaxed">
            Scroll down to step inside {hotelName} and bring the menu to your table.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={onScrollToMenu}
              className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-7 py-3.5 text-sm font-extrabold text-zinc-950 shadow-2xl transition-transform hover:scale-105 active:scale-95"
            >
              <span>Explore Menu</span>
              <ArrowRight className="h-4 w-4" />
            </button>
            {onOpenDeals ? (
              <button
                type="button"
                onClick={onOpenDeals}
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition-transform hover:scale-105 active:scale-95"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Our Deals</span>
              </button>
            ) : (
              <Link
                href="/deals"
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white transition-transform hover:scale-105 active:scale-95"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Our Deals</span>
              </Link>
            )}
          </div>
        </div>

        {/* Beat 2: Left-Side Subtle Editorial Caption */}
        <div
          className="absolute inset-y-0 left-6 sm:left-14 z-10 flex items-center max-w-sm pointer-events-none will-change-transform"
          style={{
            opacity: leftOpacity,
            transform: `translate3d(${(1 - leftOpacity) * -28}px, 0, 0)`,
          }}
        >
          <div className="space-y-2 border-l-2 border-amber-400/70 pl-5">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              Live Charcoal Kitchen
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-white drop-shadow-lg leading-tight">
              Hand-beaten iron woks, fresh cuts, zero shortcuts.
            </h2>
          </div>
        </div>

        {/* Beat 3: Right-Side Subtle Editorial Caption */}
        <div
          className="absolute inset-y-0 right-6 sm:right-14 z-10 flex items-center max-w-sm text-right pointer-events-none will-change-transform"
          style={{
            opacity: rightOpacity,
            transform: `translate3d(${(1 - rightOpacity) * 28}px, 0, 0)`,
          }}
        >
          <div className="space-y-2 border-r-2 border-amber-400/70 pr-5">
            <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
              Your Table Awaits
            </span>
            <h2 className="font-display text-2xl sm:text-4xl font-bold text-white drop-shadow-lg leading-tight">
              Opening the full kitchen menu right below.
            </h2>
          </div>
        </div>

        {/* Scroll Cue */}
        <div
          aria-hidden="true"
          className="absolute bottom-14 sm:bottom-16 inset-x-0 z-10 flex flex-col items-center gap-2 pointer-events-none"
          style={{ opacity: Math.max(0, 1 - progress * 4.5) }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-amber-200/85">
            Scroll to enter
          </span>
          <div className="h-7 w-[1.5px] bg-gradient-to-b from-amber-300/90 to-transparent" />
        </div>
      </div>
    </div>
  );
}
