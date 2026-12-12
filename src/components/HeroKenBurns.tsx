"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight, Clock, ShieldCheck, AlertTriangle, Sparkles } from "lucide-react";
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
  const images =
    settings.sections.hero.images && settings.sections.hero.images.length > 0
      ? settings.sections.hero.images
      : ["/images/hero-karahi.jpg", "/images/hero-bbq.jpg", "/images/hero-spread.jpg"];

  const [index, setIndex] = useState(0);

  useEffect(() => {
    if (images.length <= 1) return;
    const timer = setInterval(() => {
      setIndex((prev) => (prev + 1) % images.length);
    }, 5500);
    return () => clearInterval(timer);
  }, [images.length]);

  return (
    <section className="relative min-h-[94vh] flex items-center justify-center overflow-hidden pt-24 pb-16">
      {/* Ken Burns Animated Multi-Image Background */}
      <div className="absolute inset-0 z-0">
        <AnimatePresence mode="sync">
          <motion.img
            key={images[index]}
            src={images[index]}
            alt={settings.hotel_name}
            initial={{ opacity: 0, scale: 1.08 }}
            animate={{ opacity: 0.62, scale: 1.0 }}
            exit={{ opacity: 0 }}
            transition={{
              opacity: { duration: 1.4, ease: "easeInOut" },
              scale: { duration: 6.5, ease: "easeOut" },
            }}
            className="absolute inset-0 h-full w-full object-cover"
          />
        </AnimatePresence>
        <div className="absolute inset-0 bg-gradient-to-b from-obsidian/80 via-obsidian/55 to-obsidian" />
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_0%,#090B0E_85%)]" />
      </div>

      {/* Hero Foreground Content */}
      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 text-center">
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="inline-flex items-center gap-2 rounded-full glass-pill px-4 py-1.5 text-xs font-semibold tracking-[0.2em] text-goldSoft uppercase mb-6"
        >
          <Sparkles className="h-3.5 w-3.5 text-ember" />
          <span>{settings.sections.hero.badge}</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1 }}
          className="font-display text-4xl sm:text-6xl lg:text-7xl font-bold tracking-tight text-white leading-[1.08]"
        >
          {settings.sections.hero.headline}
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 22 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.2 }}
          className="mx-auto mt-6 max-w-2xl text-base sm:text-lg text-zinc-300 leading-relaxed"
        >
          {settings.sections.hero.subheadline}
        </motion.p>

        {/* Live SLA Guarantee Pill or Admin Custom Off-Banner */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-7 flex justify-center"
        >
          {sla.guarantee_enabled ? (
            <div className="glass-panel rounded-2xl px-5 py-3 inline-flex items-center gap-3 text-left border border-emerald-500/30">
              <ShieldCheck className="h-5 w-5 text-emerald-400 shrink-0" />
              <div className="text-xs sm:text-sm">
                <span className="font-semibold text-white">
                  {sla.promised_minutes}-Min On-Time Guarantee Active
                </span>
                <span className="text-zinc-400">
                  {" "}
                  — Within {sla.max_radius_km} km (up to Rs.{" "}
                  {sla.max_order_cap.toLocaleString()}). Late? It&apos;s on us.
                </span>
              </div>
            </div>
          ) : (
            <div className="glass-panel rounded-2xl px-5 py-3 inline-flex items-center gap-3 text-left border border-amber-500/30">
              <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0" />
              <span className="text-xs sm:text-sm text-amber-100">
                {sla.off_banner_message}
              </span>
            </div>
          )}
        </motion.div>

        {/* Editable CTA Buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.38 }}
          className="mt-9 flex flex-wrap items-center justify-center gap-4"
        >
          <a
            href={settings.sections.hero.primary_cta_url || "#menu"}
            className="inline-flex items-center gap-2.5 rounded-2xl bg-ember hover:bg-emberHover text-white font-semibold px-7 py-4 text-sm sm:text-base transition-all shadow-xl shadow-ember/30 active:scale-95"
          >
            <span>{settings.sections.hero.primary_cta_label}</span>
            <ArrowRight className="h-4 w-4" />
          </a>

          <button
            onClick={onOpenDealsDrawer}
            className="inline-flex items-center gap-2.5 rounded-2xl glass-panel hover:bg-white/10 text-white font-semibold px-7 py-4 text-sm sm:text-base transition-all active:scale-95"
          >
            <Clock className="h-4 w-4 text-goldSoft" />
            <span>{settings.sections.hero.secondary_cta_label}</span>
          </button>
        </motion.div>
      </div>
    </section>
  );
}
