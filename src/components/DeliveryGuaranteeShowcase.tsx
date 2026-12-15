"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Smartphone, Clock, ShieldCheck } from "lucide-react";
import { SlaSettings } from "@/lib/types";

interface DeliveryGuaranteeShowcaseProps {
  sla: SlaSettings;
  theme?: "dark" | "light";
}

export default function DeliveryGuaranteeShowcase({
  sla,
  theme = "dark",
}: DeliveryGuaranteeShowcaseProps) {
  const [step, setStep] = useState(0);
  const isDark = theme === "dark";

  const slides = [
    {
      image: "/images/step-order.jpg",
      badge: "Step 01 • Instant Order",
      title: "Order from Your Phone in Seconds",
      description:
        "Pick your favorite Karahi & BBQ, tap your live GPS pin, and send your order straight to our charcoal kitchen.",
      icon: Smartphone,
    },
    {
      image: "/images/step-delivery.jpg",
      badge: `Step 02 • ${sla.promised_minutes}-Min Timer`,
      title: `Delivered Piping Hot in ${sla.promised_minutes} Minutes`,
      description:
        "Cooked fresh over real embers and dispatched immediately with live rider GPS tracking straight to your gate.",
      icon: Clock,
    },
    {
      image: "/images/step-free.jpg",
      badge: "Step 03 • On-Time Promise",
      title: "Late at Your Door? Your Order Is Free",
      description: `Backed by our strict ${sla.promised_minutes}-minute guarantee (within ${sla.max_radius_km} km, up to Rs. ${sla.max_order_cap.toLocaleString()}). If we're late, you don't pay.`,
      icon: ShieldCheck,
    },
  ];

  useEffect(() => {
    const timer = setInterval(() => {
      setStep((prev) => (prev + 1) % slides.length);
    }, 4500);
    return () => clearInterval(timer);
  }, [slides.length]);

  const current = slides[step];
  const Icon = current.icon;
  const isZoomIn = step % 2 === 0;

  return (
    <motion.section
      initial={{ opacity: 0, y: 28 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.6 }}
      className="py-16 px-4 sm:px-6 mx-auto max-w-7xl"
    >
      <div className="glass-adaptive rounded-3xl p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12 items-center overflow-hidden">
        {/* Left: Animated Zoom-In / Zoom-Out 3-Image Slideshow */}
        <div className="relative h-72 sm:h-96 rounded-2xl overflow-hidden bg-zinc-900 shadow-lg">
          <AnimatePresence mode="sync">
            <motion.img
              key={current.image}
              src={current.image}
              alt={current.title}
              initial={{ opacity: 0, scale: isZoomIn ? 1.0 : 1.1 }}
              animate={{ opacity: 1, scale: isZoomIn ? 1.1 : 1.0 }}
              exit={{ opacity: 0 }}
              transition={{
                opacity: { duration: 0.9, ease: "easeInOut" },
                scale: { duration: 5.0, ease: "easeOut" },
              }}
              className="absolute inset-0 h-full w-full object-cover"
            />
          </AnimatePresence>
        </div>

        {/* Right: Synced Animated Text & Live Backend Timer */}
        <div className="space-y-6">
          {!sla.guarantee_enabled && (
            <div className="rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-3 text-xs font-bold text-amber-200 flex items-start gap-2.5">
              <span className="h-2 w-2 rounded-full bg-amber-400 animate-pulse mt-1 shrink-0" />
              <div>
                <div className="uppercase tracking-wider text-[10px] text-amber-300 font-extrabold">
                  {sla.promised_minutes}-Min Guarantee Temporarily Paused
                </div>
                <div className="mt-0.5 text-white/95 font-semibold">
                  {sla.off_banner_message?.trim() || "Standard live kitchen delivery timing applies right now."}
                </div>
              </div>
            </div>
          )}
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
              transition={{ duration: 0.4 }}
              className="space-y-4"
            >
              <div className="inline-flex items-center gap-2 rounded-full bg-gold text-zinc-950 px-4 py-1.5 text-xs font-bold tracking-wider uppercase shadow-sm">
                <Icon className="h-3.5 w-3.5" />
                <span>{current.badge}</span>
              </div>

              <h2
                className={`font-display text-3xl sm:text-4xl font-bold leading-tight ${
                  isDark ? "text-white" : "text-zinc-950"
                }`}
              >
                {current.title}
              </h2>

              <p
                className={`text-base leading-relaxed ${
                  isDark ? "text-zinc-300" : "text-zinc-600"
                }`}
              >
                {current.description}
              </p>
            </motion.div>
          </AnimatePresence>

          {/* Clean Step Progress Pills */}
          <div className="flex items-center gap-2.5 pt-2">
            {slides.map((s, idx) => (
              <button
                key={s.badge}
                type="button"
                onClick={() => setStep(idx)}
                className={`h-2 rounded-full transition-all duration-300 ${
                  idx === step
                    ? "w-10 bg-gold"
                    : isDark
                    ? "w-3 bg-white/20 hover:bg-white/40"
                    : "w-3 bg-zinc-300 hover:bg-zinc-400"
                }`}
                aria-label={`Slide ${idx + 1}`}
              />
            ))}
          </div>
        </div>
      </div>
    </motion.section>
  );
}
