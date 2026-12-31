"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import { UtensilsCrossed } from "lucide-react";

interface LiveDealsButtonProps {
  count?: number;
  onClick: () => void;
}

/**
 * v126 Dual Solid-White Floating Dock (bottom-left):
 *  - Solid white "Live Deals" pill with logo badge + subtle floating bob
 *  - Solid white "View All Menu" pill linking to the unified /menu page
 */
export default function LiveDealsButton({
  count = 0,
  onClick,
}: LiveDealsButtonProps) {
  return (
    <div className="fixed bottom-4 left-3 sm:bottom-6 sm:left-6 z-40 flex flex-col sm:flex-row items-start sm:items-center gap-2.5">
      {/* 1. Solid White Live Deals Button with Logo */}
      <motion.button
        type="button"
        onClick={onClick}
        whileHover={{ scale: 1.05, y: -3 }}
        whileTap={{ scale: 0.96 }}
        aria-label="Open Today's Live Deals"
        style={{ animation: "shinwari-float 3.4s ease-in-out infinite" }}
        className="group flex items-center gap-2 rounded-full bg-white text-zinc-950 px-2.5 py-2 pr-4 border border-zinc-200 shadow-[0_14px_38px_rgba(0,0,0,0.62)] hover:bg-zinc-100 transition-colors"
      >
        <div className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-full overflow-hidden shrink-0 bg-zinc-950 ring-1 ring-zinc-900/15">
          <img
            src="/images/live-deals-badge.png"
            alt="Live Deals"
            className="h-full w-full object-cover scale-110 group-hover:scale-125 transition-transform duration-300"
          />
          {count > 0 && (
            <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] px-1 rounded-full bg-zinc-950 text-[9px] font-black text-white flex items-center justify-center shadow ring-1 ring-white">
              {count}
            </span>
          )}
        </div>
        <div className="text-left leading-tight">
          <div className="text-[11px] sm:text-xs font-black uppercase tracking-wider text-zinc-950 flex items-center gap-1.5">
            <span>Live Deals</span>
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" />
          </div>
          <div className="text-[10px] font-semibold text-zinc-600">
            Tap to View
          </div>
        </div>
      </motion.button>

      {/* 2. Solid White View All Menu Button */}
      <Link
        href="/menu"
        style={{ animation: "shinwari-float-alt 3.9s ease-in-out infinite" }}
        className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-zinc-100 text-zinc-950 border border-zinc-200 px-4 py-2.5 sm:py-3 text-[11px] sm:text-xs font-black uppercase tracking-wider shadow-[0_14px_38px_rgba(0,0,0,0.62)] transition-transform hover:scale-105 active:scale-95"
      >
        <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
        <span>View All Menu</span>
      </Link>
    </div>
  );
}
