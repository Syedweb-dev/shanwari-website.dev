"use client";

import React from "react";

interface LiveDealsButtonProps {
  count?: number;
  onClick: () => void;
}

export default function LiveDealsButton({
  count = 0,
  onClick,
}: LiveDealsButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open Today's Live Deals"
      className="fixed right-3 sm:right-5 bottom-5 z-40 group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-b from-[#262b38] via-[#151923] to-[#0b0d12] border border-amber-300/40 pl-1.5 pr-4 py-1.5 text-white shadow-[0_14px_32px_rgba(0,0,0,0.5),0_4px_0_rgba(180,130,30,0.65),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_40px_rgba(212,175,55,0.35),0_5px_0_rgba(212,175,55,0.8)] active:translate-y-0.5"
    >
      <div className="relative h-9 w-9 sm:h-10 sm:w-10 shrink-0 rounded-full overflow-hidden ring-2 ring-amber-300/60 shadow-inner bg-black">
        <img
          src="/images/live-deals-logo.png"
          alt="Live Deals"
          className="h-full w-full object-cover group-hover:scale-110 transition-transform duration-300"
        />
        <span className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#151923] animate-pulse" />
      </div>

      <div className="flex flex-col items-start text-left leading-tight">
        <span className="text-[11px] sm:text-xs font-extrabold tracking-wide text-white uppercase">
          Live Deals
        </span>
        <span className="text-[10px] font-semibold text-amber-300">
          {count > 0 ? `${count} Hot Offers` : "Tap to View"}
        </span>
      </div>
    </button>
  );
}
