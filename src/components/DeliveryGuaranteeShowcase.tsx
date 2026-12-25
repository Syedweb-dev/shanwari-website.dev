"use client";

import React from "react";
import { motion } from "framer-motion";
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
  const isDark = theme === "dark";

  const steps = [
    {
      num: "01",
      image: "/images/step-order.jpg",
      title: "Order in Seconds",
      description:
        "Pick your favorite Karahi & BBQ, drop your live GPS pin, and send your order straight to our charcoal kitchen.",
      icon: Smartphone,
    },
    {
      num: "02",
      image: "/images/step-delivery.jpg",
      title: `Hot in ${sla.promised_minutes} Minutes`,
      description:
        "Seared fresh over real embers and dispatched right away with live rider tracking straight to your gate.",
      icon: Clock,
    },
    {
      num: "03",
      image: "/images/step-free.jpg",
      title: "Late? It's Free",
      description: `Backed by our ${sla.promised_minutes}-min guarantee (within ${sla.max_radius_km} km, up to Rs. ${sla.max_order_cap.toLocaleString()}).`,
      icon: ShieldCheck,
    },
  ];

  return (
    <section
      className={`relative w-full py-20 sm:py-24 px-4 sm:px-6 ${
        isDark ? "bg-[#261b14]" : "bg-[#f8f3eb]"
      }`}
    >
      <div className="mx-auto max-w-6xl space-y-12">
        {/* Centered Header directly on the background (no box / no slides) */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.3 }}
          transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
          className="text-center space-y-3"
        >
          <span className="inline-flex items-center gap-2 rounded-full bg-amber-500/15 border border-amber-400/30 px-4 py-1 text-[11px] font-bold uppercase tracking-[0.22em] text-amber-300">
            How It Works
          </span>
          <h2
            className={`font-display text-3xl sm:text-5xl font-black tracking-tight ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            From Our Charcoal to Your Table
          </h2>
          {!sla.guarantee_enabled && (
            <div className="mx-auto mt-3 max-w-xl rounded-2xl bg-amber-500/15 border border-amber-400/40 px-4 py-2.5 text-xs font-semibold text-amber-200">
              {sla.off_banner_message?.trim() ||
                "Standard live kitchen delivery timing applies right now."}
            </div>
          )}
        </motion.div>

        {/* Open 3-Column Visual Flow directly on the warm background */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-10">
          {steps.map((s, idx) => {
            const Icon = s.icon;
            return (
              <motion.div
                key={s.num}
                initial={{ opacity: 0, y: 28 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.2 }}
                transition={{
                  duration: 0.5,
                  delay: idx * 0.12,
                  ease: [0.22, 1, 0.36, 1],
                }}
                className="group space-y-4 text-center md:text-left"
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl shadow-[0_20px_50px_-15px_rgba(0,0,0,0.55)] ring-1 ring-amber-300/20">
                  <img
                    src={s.image}
                    alt={s.title}
                    loading="lazy"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 rounded-full bg-[#1a110b]/80 border border-amber-400/35 px-3 py-1 text-[11px] font-bold text-amber-300 backdrop-blur-sm">
                    <Icon className="h-3.5 w-3.5" />
                    <span>{s.num}</span>
                  </div>
                </div>
                <div className="space-y-1.5 px-1">
                  <h3
                    className={`font-display text-xl sm:text-2xl font-bold ${
                      isDark ? "text-white" : "text-zinc-950"
                    }`}
                  >
                    {s.title}
                  </h3>
                  <p
                    className={`text-sm leading-relaxed ${
                      isDark ? "text-amber-100/80" : "text-zinc-600"
                    }`}
                  >
                    {s.description}
                  </p>
                </div>
              </motion.div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
