"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Smartphone, Clock, ShieldCheck } from "lucide-react";
import { SlaSettings } from "@/lib/types";

interface DeliveryGuaranteeShowcaseProps {
  sla: SlaSettings;
  theme?: "dark" | "light";
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

export default function DeliveryGuaranteeShowcase({
  sla,
  theme = "dark",
}: DeliveryGuaranteeShowcaseProps) {
  const isDark = theme === "dark";
  const outerRef = useRef<HTMLElement>(null);
  const [step, setStep] = useState(0);
  const [progress, setProgress] = useState(0);

  const steps = [
    {
      num: "01",
      image: "/images/step-order.jpg",
      badge: "Step 01 · Instant Order",
      title: "Order from Your Phone in Seconds",
      description:
        "Pick your favorite Karahi & BBQ, drop your live GPS pin, and send your order straight to our charcoal kitchen.",
      icon: Smartphone,
    },
    {
      num: "02",
      image: "/images/step-delivery.jpg",
      badge: `Step 02 · ${sla.promised_minutes}-Min Guarantee`,
      title: `Delivered Piping Hot in ${sla.promised_minutes} Minutes`,
      description:
        "Seared fresh over real embers and dispatched immediately with live rider tracking straight to your gate.",
      icon: Clock,
    },
    {
      num: "03",
      image: "/images/step-free.jpg",
      badge: "Step 03 · Our Promise",
      title: "Late at Your Door? It's Free",
      description: `Backed by our ${sla.promised_minutes}-minute guarantee (within ${sla.max_radius_km} km, up to Rs. ${sla.max_order_cap.toLocaleString()}). If we're late, you don't pay.`,
      icon: ShieldCheck,
    },
  ];

  useEffect(() => {
    const outer = outerRef.current;
    if (!outer) return;

    let rafId: number | null = null;
    const update = () => {
      const rect = outer.getBoundingClientRect();
      const scrollable = Math.max(1, outer.offsetHeight - window.innerHeight);
      const p = clamp01(-rect.top / scrollable);
      setProgress(p);
      const nextStep = Math.min(steps.length - 1, Math.floor(p * steps.length));
      setStep(nextStep);
      rafId = null;
    };

    const onScroll = () => {
      if (rafId === null) rafId = requestAnimationFrame(update);
    };

    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      if (rafId !== null) cancelAnimationFrame(rafId);
    };
  }, [steps.length]);

  const current = steps[step];
  const Icon = current.icon;

  return (
    <section
      ref={outerRef}
      className={`relative w-full h-[260vh] ${
        isDark ? "bg-[radial-gradient(ellipse_at_top_left,rgba(245,158,11,0.22),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(190,24,60,0.24),transparent_60%),linear-gradient(145deg,#1d1917_0%,#2d131a_50%,#122b23_100%)]" : "bg-gradient-to-br from-amber-50 via-rose-50/40 to-emerald-50/60"
      }`}
      aria-label="From our charcoal to your table"
    >
      <div className="sticky top-0 h-screen w-full flex items-center justify-center overflow-hidden px-5 sm:px-8">
        <div className="mx-auto w-full max-w-6xl grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-12 items-center">
          {/* Left: Single Crisp Sticky Image that changes smoothly on scroll */}
          <div className="lg:col-span-6">
            <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl shadow-[0_28px_70px_-16px_rgba(0,0,0,0.65)] ring-1 ring-amber-300/25 bg-[#1b120c]">
              <AnimatePresence mode="wait">
                <motion.img
                  key={current.image}
                  src={current.image}
                  alt={current.title}
                  initial={{ opacity: 0, scale: 1.04 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.98 }}
                  transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 h-full w-full object-cover"
                />
              </AnimatePresence>
            </div>
          </div>

          {/* Right: Synced Heading, Copy & Progress Indicator */}
          <div className="lg:col-span-6 text-center lg:text-left space-y-5">
            {!sla.guarantee_enabled && (
              <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-2 text-xs font-semibold text-amber-200">
                {sla.off_banner_message?.trim() ||
                  "Standard live kitchen delivery timing applies right now."}
              </div>
            )}

            <AnimatePresence mode="wait">
              <motion.div
                key={step}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.34, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-4"
              >
                <div className="inline-flex items-center gap-2 rounded-full bg-gold text-zinc-950 px-4 py-1 text-[11px] font-extrabold uppercase tracking-[0.18em]">
                  <Icon className="h-3.5 w-3.5" />
                  <span>{current.badge}</span>
                </div>

                <h2
                  className={`font-display text-3xl sm:text-5xl font-black leading-tight ${
                    isDark ? "text-white" : "text-zinc-950"
                  }`}
                >
                  {current.title}
                </h2>

                <p
                  className={`text-sm sm:text-base leading-relaxed max-w-lg mx-auto lg:mx-0 ${
                    isDark ? "text-amber-100/85" : "text-zinc-600"
                  }`}
                >
                  {current.description}
                </p>
              </motion.div>
            </AnimatePresence>

            {/* Step Progress Line */}
            <div className="flex items-center justify-center lg:justify-start gap-2 pt-2">
              {steps.map((s, idx) => {
                const isDone = idx < step;
                const isCurr = idx === step;
                const localFill = isCurr
                  ? clamp01(progress * steps.length - step) * 100
                  : 0;
                return (
                  <div
                    key={s.num}
                    className="relative h-1.5 w-16 rounded-full bg-white/20 overflow-hidden"
                  >
                    <div
                      className="absolute inset-y-0 left-0 rounded-full bg-amber-400 transition-[width] duration-150"
                      style={{
                        width: isDone ? "100%" : isCurr ? `${Math.max(20, localFill)}%` : "0%",
                      }}
                    />
                  </div>
                );
              })}
              <span
                className={`ml-2 font-mono text-xs font-bold ${
                  isDark ? "text-amber-300" : "text-zinc-700"
                }`}
              >
                {current.num} / 03
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
