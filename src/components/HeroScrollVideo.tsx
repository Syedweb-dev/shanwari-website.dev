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
 * Sticky scroll-scrubbed Hero section.
 * As the user scrolls, the waiter-menu video scrubs forward smoothly and
 * transitions into the Full Kitchen Menu section below via a calm depth/fade reveal.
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
        if (Math.abs(vid.currentTime - targetTime) > 0.04) {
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

  // Smooth fade-out & subtle zoom into the menu at the end of the scroll track
  const textOpacity = Math.max(0, 1 - progress * 2.1);
  const mediaScale = 1 + progress * 0.14;
  const veilOpacity = Math.min(0.92, Math.max(0.28, 0.36 + progress * 0.58));

  return (
    <div
      id="hero-stage"
      ref={outerRef}
      className="shinwari-hero-shell relative w-full h-[185vh] sm:h-[210vh]"
    >
      <div className="sticky top-0 h-screen w-full overflow-hidden bg-[#0e0a07]">
        {/* Background Scroll-Scrubbed Video (or sharp Dastarkhwan fallback) */}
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

        {/* Rich moody gradient veil that deepens gently as user scrolls into menu */}
        <div
          aria-hidden="true"
          className="absolute inset-0 pointer-events-none"
          style={{
            background: `linear-gradient(180deg, rgba(14,10,7,${veilOpacity * 0.85}) 0%, rgba(14,10,7,${veilOpacity * 0.55}) 45%, rgba(14,10,7,${Math.min(0.96, veilOpacity + 0.25)}) 100%)`,
          }}
        />

        {/* Hero Typography & Actions */}
        <div
          className="relative z-10 flex h-full w-full flex-col items-center justify-center px-4 sm:px-6 text-center will-change-transform"
          style={{
            opacity: textOpacity,
            transform: `translate3d(0, ${-progress * 42}px, 0)`,
            pointerEvents: textOpacity < 0.1 ? "none" : "auto",
          }}
        >
          <span className="inline-flex items-center gap-1.5 rounded-full bg-black/55 border border-amber-400/30 px-4 py-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-amber-300 backdrop-blur-sm">
            <Flame className="h-3.5 w-3.5" />
            {promisedMinutes}m On-Time Guarantee · Live Charcoal
          </span>

          <h1 className="mt-5 font-display text-4xl sm:text-6xl lg:text-7xl font-black tracking-tight text-white drop-shadow-2xl max-w-4xl leading-[1.06]">
            Authentic Peshawari Karahi, Served Hot.
          </h1>

          <p className="mt-4 max-w-xl text-sm sm:text-lg text-amber-50/85 leading-relaxed">
            Scroll down to step inside {hotelName} and explore our live iron-wok menu.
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
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Our Deals</span>
              </button>
            ) : (
              <Link
                href="/deals"
                className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-6 py-3.5 text-sm font-bold text-white backdrop-blur-sm transition-transform hover:scale-105 active:scale-95"
              >
                <Sparkles className="h-4 w-4 text-amber-300" />
                <span>Our Deals</span>
              </Link>
            )}
          </div>
        </div>

        {/* Calm scroll progress cue */}
        <div
          aria-hidden="true"
          className="absolute bottom-16 sm:bottom-20 inset-x-0 z-10 flex flex-col items-center gap-2 pointer-events-none"
          style={{ opacity: Math.max(0, 1 - progress * 3) }}
        >
          <span className="text-[10px] font-semibold uppercase tracking-[0.26em] text-amber-200/80">
            Scroll to enter
          </span>
          <div className="h-7 w-[1.5px] bg-gradient-to-b from-amber-300/90 to-transparent" />
        </div>
      </div>
    </div>
  );
}
