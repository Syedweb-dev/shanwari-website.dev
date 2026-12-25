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
      whileHover={{ scale: 1.04, y: -2 }}
      whileTap={{ scale: 0.96 }}
      aria-label="Open Today's Live Deals"
      className="fixed bottom-5 left-4 sm:bottom-6 sm:left-6 z-40 group flex items-center gap-2.5 rounded-full bg-[#0d0d0f]/95 backdrop-blur-xl border border-white/25 px-3 py-2 pr-4 shadow-[0_14px_38px_rgba(0,0,0,0.72),0_0_24px_rgba(255,255,255,0.08)] hover:border-white/55 transition-all"
    >
      <div className="relative h-10 w-10 sm:h-11 sm:w-11 rounded-full overflow-hidden shrink-0 bg-[#0d0d0f] ring-1 ring-white/20">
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
        <div className="text-[10px] font-semibold text-zinc-300">
          Tap to View
        </div>
      </div>
    </motion.button>
  );
}
