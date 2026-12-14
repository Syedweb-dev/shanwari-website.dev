"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, ShoppingBag, ArrowRight } from "lucide-react";

interface CartToastProps {
  message: string | null;
  onViewOrder: () => void;
}

export default function CartToast({ message, onViewOrder }: CartToastProps) {
  return (
    <AnimatePresence>
      {message && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 16, scale: 0.96 }}
          transition={{ type: "spring", stiffness: 420, damping: 32 }}
          className="fixed bottom-20 left-1/2 -translate-x-1/2 z-[65] pointer-events-auto max-w-[calc(100vw-2rem)]"
        >
          <div className="flex items-center gap-3 rounded-full bg-zinc-950/95 border border-emerald-400/40 px-4 py-2.5 shadow-[0_18px_45px_rgba(0,0,0,0.55)] text-white">
            <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="text-xs font-semibold truncate max-w-[190px] sm:max-w-xs">
              {message}
            </span>
            <button
              type="button"
              onClick={onViewOrder}
              className="inline-flex items-center gap-1 rounded-full bg-gold hover:bg-amber-300 px-3 py-1 text-[11px] font-extrabold text-zinc-950 shrink-0 transition-transform active:scale-95"
            >
              <ShoppingBag className="h-3 w-3" />
              <span>View Order</span>
              <ArrowRight className="h-3 w-3" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
