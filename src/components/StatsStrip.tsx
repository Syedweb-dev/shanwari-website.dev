"use client";

import React, { useEffect, useRef, useState } from "react";
import { Clock, Flame, ShoppingBag, Star } from "lucide-react";
import { SiteSettings, SlaSettings, StatStripItem } from "@/lib/types";

export const DEFAULT_STATS_STRIP: StatStripItem[] = [
  {
    id: "sla_minutes",
    value: 35,
    suffix: " MIN",
    label: "On-Time Guarantee",
    sublabel: "Or your order is on us",
    use_sla_minutes: true,
  },
  {
    id: "fresh_cuts",
    value: 100,
    suffix: "%",
    label: "Fresh Daily Cuts",
    sublabel: "Halal mutton & chicken over charcoal",
  },
  {
    id: "orders_served",
    value: 15000,
    suffix: "+",
    label: "Hot Orders Served",
    sublabel: "Trusted across Rawalpindi",
  },
  {
    id: "rating",
    value: 4.9,
    decimals: 1,
    suffix: "/5",
    label: "Customer Rating",
    sublabel: "From verified dining guests",
  },
];

function AnimatedNumber({
  target,
  decimals = 0,
  prefix = "",
  suffix = "",
  playKey,
}: {
  target: number;
  decimals?: number;
  prefix?: string;
  suffix?: string;
  playKey: number;
}) {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    let raf = 0;
    const duration = 1250;
    const start = performance.now();

    setDisplay(0);
    const step = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplay(target * eased);
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      } else {
        setDisplay(target);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, playKey]);

  const formatted =
    decimals > 0
      ? display.toFixed(decimals)
      : Math.round(display).toLocaleString("en-US");

  return (
    <span className="tabular-nums">
      {prefix}
      {formatted}
      {suffix}
    </span>
  );
}

interface StatsStripProps {
  settings: SiteSettings;
  sla: SlaSettings;
  isDark?: boolean;
}

const ICONS = [Clock, Flame, ShoppingBag, Star];

export default function StatsStrip({ settings, sla }: StatsStripProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [playKey, setPlayKey] = useState(0);
  const wasVisibleRef = useRef(false);

  // Replay counting animation EVERY time the user scrolls into view
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setPlayKey(1);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        const isVisible = entries[0]?.isIntersecting ?? false;
        if (isVisible && !wasVisibleRef.current) {
          setPlayKey((k) => k + 1);
        }
        wasVisibleRef.current = isVisible;
      },
      { threshold: 0.2 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const configured = settings.sections?.stats_strip;
  const items: StatStripItem[] =
    Array.isArray(configured) && configured.length > 0
      ? configured.slice(0, 4)
      : DEFAULT_STATS_STRIP;

  return (
    <section
      ref={sectionRef}
      aria-label="Shinwari Hotel Highlights"
      className="relative z-20 w-full bg-[linear-gradient(90deg,#2b1318_0%,#241b16_45%,#112a22_100%)] text-white border-t border-amber-500/35 border-b border-amber-500/20 shadow-[0_14px_36px_rgba(0,0,0,0.45)]"
    >
      {/* Subtle warm charcoal glow right under the fire bed */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-14"
        style={{
          background:
            "linear-gradient(to bottom, rgba(234,88,12,0.16) 0%, rgba(9,8,7,0) 100%)",
        }}
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 py-7 sm:py-9">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-y-6 gap-x-4 sm:gap-x-8">
          {items.map((item, idx) => {
            const Icon = ICONS[idx % ICONS.length];
            const isSlaItem = Boolean(item.use_sla_minutes || idx === 0);
            const liveVal = isSlaItem
              ? Number(sla?.promised_minutes) || 35
              : Number(item.value) || 0;
            const liveLabel =
              isSlaItem && !sla?.guarantee_enabled
                ? "Standard Delivery"
                : item.label;
            const liveSub =
              isSlaItem && !sla?.guarantee_enabled
                ? "Freshly prepared on order"
                : item.sublabel;
            const decimals = isSlaItem
              ? 0
              : item.decimals ?? (Number.isInteger(liveVal) ? 0 : 1);

            return (
              <div
                key={item.id || idx}
                className={`flex flex-col items-center text-center px-2 ${
                  idx > 0 && idx % 2 === 1
                    ? "border-l border-amber-500/15"
                    : idx > 0
                    ? "lg:border-l lg:border-amber-500/15"
                    : ""
                }`}
              >
                <div className="mb-2 inline-flex h-8 w-8 items-center justify-center rounded-lg bg-gradient-to-br from-amber-500/20 to-orange-600/15 border border-amber-400/35 text-amber-300">
                  <Icon className="h-4 w-4" />
                </div>

                <div className="font-display text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-amber-300 drop-shadow-[0_2px_10px_rgba(245,158,11,0.22)]">
                  <AnimatedNumber
                    target={liveVal}
                    decimals={decimals}
                    prefix={item.prefix || ""}
                    suffix={item.suffix ?? (isSlaItem ? " MIN" : "")}
                    playKey={playKey}
                  />
                </div>

                <div className="mt-1 text-xs sm:text-sm font-bold text-[#f7f1e8] tracking-wide">
                  {liveLabel}
                </div>

                {liveSub && (
                  <div className="mt-0.5 text-[11px] leading-snug text-stone-400">
                    {liveSub}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
