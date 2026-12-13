"use client";

import React from "react";
import { motion } from "framer-motion";

interface LiveDealsButtonProps {
  count?: number;
  onClick: () => void;
}

export default function LiveDealsButton({
  count = 0,
  onClick,
}: LiveDealsButtonProps) {
  return (
    <motion.button
      type="button"
      onClick={onClick}
      whileHover={{ scale: 1.05, y: -2 }}
      whileTap={{ scale: 0.96 }}
      aria-label="Open Today's Live Deals"
      className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-40 group flex items-center gap-2.5 rounded-full bg-[#0f1218]/95 backdrop-blur-xl border border-amber-400/35 px-3 py-2 pr-4 shadow-[0_14px_38px_rgba(0,0,0,0.6),0_0_24px_rgba(245,158,11,0.22)] hover:border-amber-300/70 transition-all"
    >
      <div className="relative h-10 w-10 sm:h-11 sm:w-11 rounded-full overflow-hidden shrink-0 bg-[#0f1218] shadow-[0_0_16px_rgba(245,158,11,0.35)]">
        <img
          src="/images/live-deals-badge.png"
          alt="Live Deals"
          className="h-full w-full object-cover scale-110 group-hover:scale-125 transition-transform duration-300"
        />
        {count > 0 && (
          <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-emerald-500 text-[9px] font-black text-white flex items-center justify-center shadow">
            {count}
          </span>
        )}
      </div>
      <div className="text-left leading-tight">
        <div className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-white flex items-center gap-1.5">
          <span>LIVE DEALS</span>
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
        </div>
        <div className="text-[10px] font-bold text-amber-300/90">
          Tap to View
        </div>
      </div>
    </motion.button>
  );
}
