"use client";

import React, { useCallback, useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { ChevronLeft, ChevronRight, Plus, Eye } from "lucide-react";
import { Product } from "@/lib/types";
import { formatRs } from "@/lib/utils";

interface DishStageShowcaseProps {
  id?: string;
  heading: string;
  subtitle?: string;
  products: Product[];
  onViewDetails: (product: Product) => void;
  onOrder: (product: Product) => void;
  actionHref?: string;
  actionLabel?: string;
  paletteOffset?: number;
}

// Rich luxury restaurant stage palettes inspired by full-bleed culinary showcases
const STAGE_THEMES = [
  {
    bg: "radial-gradient(ellipse 68% 62% at 62% 52%, rgba(217, 119, 6, 0.38), transparent 70%), linear-gradient(135deg, #211207 0%, #3a1d0a 52%, #180d06 100%)",
    accent: "#fbbf24",
    pillBg: "rgba(251, 191, 36, 0.16)",
    pillText: "#fde68a",
  },
  {
    bg: "radial-gradient(ellipse 68% 62% at 62% 52%, rgba(185, 28, 28, 0.36), transparent 70%), linear-gradient(135deg, #210909 0%, #451212 52%, #180707 100%)",
    accent: "#f87171",
    pillBg: "rgba(248, 113, 113, 0.16)",
    pillText: "#fecaca",
  },
  {
    bg: "radial-gradient(ellipse 68% 62% at 62% 52%, rgba(16, 185, 129, 0.28), transparent 70%), linear-gradient(135deg, #071712 0%, #0e2e23 52%, #05110d 100%)",
    accent: "#34d399",
    pillBg: "rgba(52, 211, 153, 0.16)",
    pillText: "#a7f3d0",
  },
  {
    bg: "radial-gradient(ellipse 68% 62% at 62% 52%, rgba(194, 65, 12, 0.34), transparent 70%), linear-gradient(135deg, #1b0f0a 0%, #381d12 52%, #130b08 100%)",
    accent: "#fb923c",
    pillBg: "rgba(251, 146, 60, 0.16)",
    pillText: "#fed7aa",
  },
];

export default function DishStageShowcase({
  id,
  heading,
  subtitle,
  products,
  onViewDetails,
  onOrder,
  actionHref,
  actionLabel,
  paletteOffset = 0,
}: DishStageShowcaseProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const count = products.length;

  useEffect(() => {
    if (index >= count && count > 0) setIndex(0);
  }, [count, index]);

  const go = useCallback(
    (dir: 1 | -1) => {
      if (count <= 1) return;
      setDirection(dir);
      setIndex((prev) => (prev + dir + count) % count);
    },
    [count]
  );

  if (count === 0) return null;

  const current = products[index];
  const theme = STAGE_THEMES[(index + paletteOffset) % STAGE_THEMES.length];
  const bgWord = (current.name.split(" ")[0] || heading.split(" ")[0] || "SHINWARI")
    .toUpperCase()
    .slice(0, 10);

  return (
    <section
      id={id}
      className="relative w-full overflow-hidden py-20 sm:py-28"
    >
      {/* Real Top-Down Drone-View Aged Walnut Dastarkhwan Table Background */}
      <img
        src="/images/dastarkhwan-table.jpg"
        alt=""
        aria-hidden="true"
        loading="lazy"
        className="pointer-events-none select-none absolute inset-0 h-full w-full object-cover opacity-55"
      />
      {/* Rotating Mood Color Tint Over Table */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 transition-all duration-700"
        style={{ background: theme.bg, opacity: 0.84 }}
      />
      {/* Giant Atmospheric Watermark Word Behind Dish */}
      <div
        aria-hidden="true"
        className="pointer-events-none select-none absolute inset-0 flex items-center justify-center overflow-hidden"
      >
        <AnimatePresence mode="wait">
          <motion.span
            key={`${current.id}-word`}
            initial={{ opacity: 0, scale: 0.94, x: direction * 40 }}
            animate={{ opacity: 0.08, scale: 1, x: 0 }}
            exit={{ opacity: 0, scale: 1.04, x: direction * -40 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="font-display font-black tracking-tighter text-white whitespace-nowrap text-[22vw] sm:text-[17vw] leading-none"
          >
            {bgWord}
          </motion.span>
        </AnimatePresence>
      </div>

      {/* Subtle Desi Dastarkhwan Table Horizon Glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-1/3"
        style={{
          background:
            "radial-gradient(ellipse 65% 80% at 50% 100%, rgba(0,0,0,0.58), transparent 72%)",
        }}
      />

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
        {/* Centered Section Heading */}
        <div className="text-center mb-10 sm:mb-14">
          <h2 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white drop-shadow-sm">
            {heading}
          </h2>
          {subtitle && (
            <p className="mt-2 mx-auto max-w-xl text-sm sm:text-base text-white/75">
              {subtitle}
            </p>
          )}
        </div>

        {/* Full-Stage Two-Column Showcase (Text Left / Floating Table Dish Right) */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center min-h-[380px] sm:min-h-[430px]">
          {/* Left Info & Actions */}
          <div className="lg:col-span-5 order-2 lg:order-1 text-center lg:text-left space-y-5">
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.id}-info`}
                initial={{ opacity: 0, x: direction * 24 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: direction * -24 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2 rounded-full px-3.5 py-1 text-[11px] font-bold uppercase tracking-[0.18em]"
                  style={{ backgroundColor: theme.pillBg, color: theme.pillText }}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <span className="opacity-50">/</span>
                  <span>{String(count).padStart(2, "0")}</span>
                </div>

                <h3 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-tight">
                  {current.name}
                </h3>

                {current.description && (
                  <p className="text-sm sm:text-base text-white/80 leading-relaxed max-w-md mx-auto lg:mx-0">
                    {current.description}
                  </p>
                )}

                <div className="text-3xl sm:text-4xl font-black tracking-tight" style={{ color: theme.accent }}>
                  {formatRs(current.base_price)}
                </div>

                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => onOrder(current)}
                    className="inline-flex items-center gap-2 rounded-full bg-gold hover:bg-amber-300 px-6 py-3 text-sm font-extrabold text-zinc-950 shadow-xl transition-transform hover:scale-105 active:scale-95"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Order Now</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onViewDetails(current)}
                    className="inline-flex items-center gap-2 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 px-5 py-3 text-sm font-bold text-white transition-transform hover:scale-105 active:scale-95"
                  >
                    <Eye className="h-4 w-4" />
                    <span>View Details</span>
                  </button>
                </div>
              </motion.div>
            </AnimatePresence>

            {/* Arrow Controls + Clear Explore Hint */}
            {count > 1 && (
              <div className="pt-4 flex flex-wrap items-center justify-center lg:justify-start gap-3">
                <button
                  type="button"
                  onClick={() => go(-1)}
                  aria-label="Previous dish"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 hover:bg-black/75 border border-white/25 text-white shadow-lg transition hover:scale-105 active:scale-95"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => go(1)}
                  aria-label="Next dish"
                  className="flex h-11 w-11 items-center justify-center rounded-full bg-black/45 hover:bg-black/75 border border-white/25 text-white shadow-lg transition hover:scale-105 active:scale-95"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
                <span className="text-[11px] font-medium uppercase tracking-[0.16em] text-white/60 ml-1">
                  Click arrows to move next
                </span>
              </div>
            )}

            {actionHref && actionLabel && (
              <div className="pt-1">
                <a
                  href={actionHref}
                  className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.15em] text-amber-300 hover:text-amber-200 underline underline-offset-4"
                >
                  {actionLabel} →
                </a>
              </div>
            )}
          </div>

          {/* Right Floating Dish on Subtle Table Plane */}
          <div className="lg:col-span-7 order-1 lg:order-2 relative flex items-center justify-center">
            {/* Soft round table / dastarkhwan shadow base */}
            <div
              aria-hidden="true"
              className="absolute bottom-2 sm:bottom-0 w-72 sm:w-96 h-10 rounded-full bg-black/60 blur-2xl"
            />
            <AnimatePresence mode="wait">
              <motion.div
                key={`${current.id}-img`}
                initial={{ opacity: 0, x: direction * 90, scale: 0.9, rotate: direction * 4 }}
                animate={{ opacity: 1, x: 0, scale: 1, rotate: 0 }}
                exit={{ opacity: 0, x: direction * -90, scale: 0.9, rotate: direction * -4 }}
                transition={{ duration: 0.42, ease: [0.22, 1, 0.36, 1] }}
                onClick={() => onViewDetails(current)}
                className="relative cursor-pointer group"
              >
                <div className="relative h-64 w-64 sm:h-80 sm:w-80 lg:h-[390px] lg:w-[390px] rounded-full overflow-hidden shadow-[0_36px_80px_-14px_rgba(0,0,0,0.85)] ring-4 ring-white/10 transition-transform duration-300 group-hover:scale-[1.03]">
                  {current.image_url ? (
                    <img
                      src={current.image_url}
                      alt={current.name}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="h-full w-full bg-zinc-900 flex items-center justify-center text-white/40 text-sm">
                      Shinwari Dish
                    </div>
                  )}
                </div>
              </motion.div>
            </AnimatePresence>
          </div>
        </div>
      </div>
    </section>
  );
}
