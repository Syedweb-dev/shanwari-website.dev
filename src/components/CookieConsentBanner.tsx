"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { Cookie } from "lucide-react";

export default function CookieConsentBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("shinwari_cookie_consent");
      if (!saved) setVisible(true);
    } catch {
      // ignore
    }
  }, []);

  const accept = (level: "all" | "essential") => {
    try {
      localStorage.setItem("shinwari_cookie_consent", level);
    } catch {
      // ignore
    }
    setVisible(false);
  };

  return (
    <AnimatePresence>
      {visible && (
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 20 }}
          transition={{ type: "spring", stiffness: 360, damping: 32 }}
          className="fixed bottom-16 sm:bottom-5 left-1/2 -translate-x-1/2 w-[calc(100%-2rem)] max-w-md z-[60] rounded-2xl bg-[#12161f]/95 backdrop-blur-xl border border-white/15 p-3.5 sm:p-4 shadow-2xl text-white"
        >
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
              <Cookie className="h-4 w-4" />
            </div>
            <div className="space-y-2 flex-1 min-w-0">
              <p className="text-xs leading-relaxed text-slate-200">
                We use essential cookies &amp; local storage to save your order bag,
                live OTP tracking pass, and preferences.{" "}
                <Link href="/privacy-policy" className="underline text-amber-300 hover:text-amber-200">
                  Privacy Policy
                </Link>
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => accept("all")}
                  className="rounded-lg bg-gold hover:bg-amber-300 px-3.5 py-1.5 text-[11px] font-extrabold text-zinc-950 transition-transform active:scale-95"
                >
                  Accept All
                </button>
                <button
                  type="button"
                  onClick={() => accept("essential")}
                  className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-[11px] font-bold text-slate-200 transition-colors"
                >
                  Essential Only
                </button>
              </div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
