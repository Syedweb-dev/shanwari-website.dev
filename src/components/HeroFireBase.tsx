"use client";

import React from "react";
import { motion } from "framer-motion";

const EMBERS = [
  { left: "6%", delay: 0, dur: 2.6, size: 5 },
  { left: "14%", delay: 0.7, dur: 3.1, size: 4 },
  { left: "23%", delay: 0.3, dur: 2.4, size: 6 },
  { left: "32%", delay: 1.1, dur: 2.9, size: 4 },
  { left: "41%", delay: 0.5, dur: 2.7, size: 5 },
  { left: "50%", delay: 0.2, dur: 2.3, size: 6 },
  { left: "59%", delay: 0.9, dur: 3.0, size: 4 },
  { left: "68%", delay: 0.4, dur: 2.5, size: 5 },
  { left: "77%", delay: 1.2, dur: 2.8, size: 4 },
  { left: "86%", delay: 0.6, dur: 2.6, size: 6 },
  { left: "93%", delay: 0.1, dur: 3.2, size: 4 },
];

export default function HeroFireBase() {
  return (
    <div className="relative w-full h-16 -mt-8 z-20 pointer-events-none overflow-hidden">
      {/* Molten Charcoal Horizon Glow */}
      <motion.div
        animate={{ opacity: [0.65, 0.95, 0.65], scaleY: [0.95, 1.08, 0.95] }}
        transition={{ duration: 2.8, repeat: Infinity, ease: "easeInOut" }}
        className="absolute bottom-0 inset-x-0 h-10 bg-gradient-to-t from-orange-600/45 via-amber-500/20 to-transparent blur-md"
      />

      {/* Glowing Fire Seam Line */}
      <div className="absolute bottom-2 inset-x-0 h-[2px] bg-gradient-to-r from-transparent via-amber-400 to-transparent shadow-[0_0_24px_4px_rgba(249,115,22,0.75)]" />

      {/* Travelling Fiery Core */}
      <motion.div
        animate={{ x: ["-40%", "140%"] }}
        transition={{ duration: 5.5, repeat: Infinity, ease: "linear" }}
        className="absolute bottom-1 left-0 w-72 h-2 rounded-full bg-gradient-to-r from-transparent via-yellow-300/90 to-transparent blur-[2px]"
      />

      {/* Continuous Rising Charcoal Ember Sparks */}
      {EMBERS.map((e, idx) => (
        <motion.span
          key={idx}
          style={{
            left: e.left,
            width: e.size,
            height: e.size,
          }}
          initial={{ bottom: 2, opacity: 0, scale: 0.6 }}
          animate={{
            bottom: [2, 34, 58],
            opacity: [0, 0.95, 0],
            scale: [0.6, 1.15, 0.3],
            x: [0, idx % 2 === 0 ? 10 : -10, idx % 2 === 0 ? -6 : 6],
          }}
          transition={{
            duration: e.dur,
            delay: e.delay,
            repeat: Infinity,
            ease: "easeOut",
          }}
          className="absolute rounded-full bg-gradient-to-t from-orange-500 via-amber-300 to-yellow-100 shadow-[0_0_10px_2px_rgba(251,146,60,0.85)]"
        />
      ))}
    </div>
  );
}
