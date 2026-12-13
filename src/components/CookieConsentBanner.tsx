"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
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

  if (!visible) return null;

  return (
    <div className="fixed bottom-4 left-4 right-4 sm:left-6 sm:right-auto sm:max-w-md z-40 rounded-2xl bg-[#12161f]/95 backdrop-blur-xl border border-white/15 p-4 shadow-2xl text-white">
      <div className="flex items-start gap-3">
        <div className="h-9 w-9 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center shrink-0">
          <Cookie className="h-4 w-4" />
        </div>
        <div className="space-y-2.5 flex-1">
          <p className="text-xs leading-relaxed text-slate-200">
            We use essential cookies &amp; local storage to save your order bag,
            live OTP tracking pass, and preferences.{" "}
            <Link href="/privacy-policy" className="underline text-amber-300">
              Privacy Policy
            </Link>
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => accept("all")}
              className="rounded-lg bg-gold hover:bg-amber-300 px-3.5 py-1.5 text-[11px] font-extrabold text-zinc-950"
            >
              Accept All
            </button>
            <button
              type="button"
              onClick={() => accept("essential")}
              className="rounded-lg bg-white/10 hover:bg-white/20 px-3 py-1.5 text-[11px] font-bold text-slate-200"
            >
              Essential Only
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
