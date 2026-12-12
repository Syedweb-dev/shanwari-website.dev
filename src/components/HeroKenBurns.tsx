"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Sparkles, Bike } from "lucide-react";
import { SiteSettings, SlaSettings } from "@/lib/types";

interface HeroKenBurnsProps {
  settings: SiteSettings;
  sla: SlaSettings;
  onOpenDealsDrawer: () => void;
}

export default function HeroKenBurns({
  settings,
  sla,
  onOpenDealsDrawer,
}: HeroKenBurnsProps) {
  const hero = settings.sections.hero;
  const images =
    hero.images && hero.images.length > 0
      ? hero.images
      : [
          "/images/hero-karahi.jpg",
          "/images/hero-bbq.jpg",
          "/images/hero-spread.jpg",
          "/images/hero-chicken-karahi.jpg",
        ];

  const isVideoMode = hero.media_mode === "video" && Boolean(hero.video_url?.trim());
  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (isVideoMode || images.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, 5200);
    return () => clearInterval(timer);
  }, [images.length, isVideoMode]);

  // Alternate smooth Zoom-In and Zoom-Out per slide for dynamic Ken Burns motion
  const isZoomIn = index % 2 === 0;

  return (
    <section className="relative min-h-[92vh] flex items-center overflow-hidden pt-28 pb-16">
      {/* Bright Full-Bleed Animated Slideshow OR Video Background */}
      <div className="absolute inset-0 z-0">
        {isVideoMode ? (
          <video
            key={hero.video_url}
            src={hero.video_url}
            autoPlay
            muted
            loop
            playsInline
            className="absolute inset-0 h-full w-full object-cover opacity-95"
          />
        ) : (
          <AnimatePresence mode="sync">
            <motion.img
              key={`${images[index]}-${index}`}
              src={images[index]}
              alt={settings.hotel_name}
              initial={{ opacity: 0, scale: isZoomIn ? 1.0 : 1.1 }}
              animate={{ opacity: 0.94, scale: isZoomIn ? 1.1 : 1.0 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 1.3, ease: "easeInOut" },
                scale: { duration: 6.2, ease: "easeOut" },
              }}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </AnimatePresence>
        )}

        {/* Localized Left-Side Contrast Scrim — Keeps Right Food Photography Bright & Crystal Clear */}
        <div className="absolute inset-0 bg-gradient-to-r from-black/75 via-black/35 to-transparent" />
        <div className="absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-obsidian to-transparent" />
      </div>

      {/* Left-Aligned Gen Z Editorial + Apple Liquid Glass Foreground */}
      <div className="relative z-10 mx-auto w-full max-w-7xl px-4 sm:px-6">
        <div className="max-w-2xl space-y-6">
          {/* Minimal Live Guarantee Status Pill */}
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="inline-flex items-center gap-2.5 rounded-full bg-black/55 backdrop-blur-xl border border-white/20 px-4 py-1.5 text-xs font-medium text-white shadow-lg"
          >
            <span
              className={`h-2 w-2 rounded-full ${
                sla.guarantee_enabled
                  ? "bg-emerald-400 shadow-[0_0_8px_#34d399]"
                  : "bg-amber-400"
              }`}
            />
            <span>
              {sla.guarantee_enabled
                ? `${sla.promised_minutes}m Guarantee • ${settings.location_label}`
                : sla.off_banner_message}
            </span>
          </motion.div>

          {/* Bold Tight-Tracked Headline */}
          <motion.h1
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.08 }}
            className="font-display text-4xl sm:text-6xl lg:text-[4.25rem] font-extrabold tracking-tight text-white leading-[1.04] drop-shadow-[0_4px_24px_rgba(0,0,0,0.55)]"
          >
            {hero.headline}
          </motion.h1>

          {/* Clean Readable Subheadline */}
          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.65, delay: 0.16 }}
            className="max-w-xl text-base sm:text-lg text-zinc-100/95 leading-relaxed drop-shadow-[0_2px_12px_rgba(0,0,0,0.75)]"
          >
            {hero.subheadline}
          </motion.p>

          {/* Formal Luxury Obsidian + Gold Hairline Buttons with 3D Hover Lift */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.24 }}
            className="pt-2 flex flex-wrap items-center gap-3.5"
          >
            <a
              href={hero.primary_cta_url || "#menu"}
              className="group inline-flex items-center gap-2.5 rounded-full bg-[#0B0E13]/95 hover:bg-black border border-gold/60 hover:border-gold text-white font-semibold px-6 py-3.5 text-sm sm:text-base transition-all duration-200 hover:-translate-y-1 shadow-[0_10px_28px_rgba(0,0,0,0.5)] hover:shadow-[0_14px_34px_rgba(212,175,55,0.28)] active:scale-95"
            >
              <Bike className="h-4 w-4 text-goldSoft transition-transform group-hover:translate-x-0.5" />
              <span>{hero.primary_cta_label}</span>
              <ArrowRight className="h-4 w-4 text-goldSoft transition-transform group-hover:translate-x-1" />
            </a>

            <button
              type="button"
              onClick={onOpenDealsDrawer}
              className="inline-flex items-center gap-2 rounded-full bg-white/12 hover:bg-black/85 backdrop-blur-xl border border-white/30 hover:border-white/50 text-white font-semibold px-6 py-3.5 text-sm sm:text-base transition-all duration-200 hover:-translate-y-1 shadow-lg active:scale-95"
            >
              <Sparkles className="h-4 w-4 text-goldSoft" />
              <span>{hero.secondary_cta_label || "Live Deals"}</span>
            </button>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
