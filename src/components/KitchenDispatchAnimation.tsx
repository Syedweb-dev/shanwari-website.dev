"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, CheckCircle2, ChefHat } from "lucide-react";

export interface KitchenDispatchPayload {
  id: number;
  image?: string;
  name: string;
}

interface KitchenDispatchAnimationProps {
  activeDispatch: KitchenDispatchPayload | null;
  targetRect?: DOMRect;
  hotelName?: string;
}

export default function KitchenDispatchAnimation({
  activeDispatch,
  targetRect,
  hotelName = "SHINWARI",
}: KitchenDispatchAnimationProps) {
  const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
  const vh = typeof window !== "undefined" ? window.innerHeight : 800;

  const exitX = targetRect
    ? targetRect.left + targetRect.width / 2 - vw / 2
    : 360;
  const exitY = targetRect
    ? targetRect.top + targetRect.height / 2 - vh / 2
    : -260;

  return (
    <AnimatePresence>
      {activeDispatch && (
        <div
          className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center"
          style={{ perspective: "1200px" }}
        >
          {/* 3D Shinwari Hotel & Kitchen Model: stays clearly visible until dish enters */}
          <motion.div
            key={activeDispatch.id}
            initial={{ opacity: 0, x: 260, y: 24, scale: 0.8, rotateY: -18 }}
            animate={{
              opacity: [0, 1, 1, 1, 1, 0],
              x: [260, 0, 0, 0, 0, exitX],
              y: [24, 0, 0, 6, 0, exitY],
              scale: [0.8, 1, 1, 1.05, 1, 0.2],
              rotateY: [-18, -5, 5, 0, 0, 14],
            }}
            transition={{
              duration: 3.2,
              times: [0, 0.16, 0.54, 0.68, 0.78, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            style={{ transformStyle: "preserve-3d" }}
            className="relative flex flex-col items-center"
          >
            {/* Dish Image: lifts up -> pauses clearly -> drops inside the 3D Kitchen */}
            <motion.div
              initial={{ opacity: 0, y: -155, scale: 0.85, rotate: -4 }}
              animate={{
                opacity: [0, 0, 1, 1, 0, 0],
                y: [-155, -155, -132, 34, 48, 48],
                scale: [0.85, 0.85, 1.12, 0.45, 0.12, 0.12],
                rotate: [-4, -4, 0, 4, 0, 0],
              }}
              transition={{
                duration: 3.2,
                times: [0, 0.18, 0.34, 0.58, 0.68, 1],
                ease: "easeInOut",
              }}
              className="z-30 h-24 w-24 rounded-2xl overflow-hidden shadow-[0_24px_60px_rgba(255,255,255,0.35)] ring-2 ring-amber-300 bg-zinc-900 flex items-center justify-center"
            >
              {activeDispatch.image ? (
                <img
                  src={activeDispatch.image}
                  alt={activeDispatch.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Flame className="h-9 w-9 text-goldSoft" />
              )}
            </motion.div>

            {/* 3D Architectural Hotel & Kitchen Model Widget */}
            <div
              className="relative -mt-10 w-72 sm:w-80 rounded-3xl bg-gradient-to-b from-[#232836] via-[#131720] to-[#0a0c10] border border-amber-300/35 shadow-[0_32px_90px_rgba(0,0,0,0.75),0_0_55px_rgba(212,175,55,0.32)] overflow-hidden"
              style={{
                transform: "rotateX(7deg)",
                transformStyle: "preserve-3d",
              }}
            >
              {/* 3D Hotel Roof / Marquee Signboard */}
              <div className="bg-gradient-to-r from-[#1a1d26] via-[#2b2416] to-[#1a1d26] border-b border-gold/30 px-4 py-2 flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <ChefHat className="h-4 w-4 text-goldSoft" />
                  <span className="font-display text-[11px] font-extrabold tracking-[0.18em] text-white uppercase">
                    {hotelName.split(" ")[0]} HOTEL &amp; KITCHEN
                  </span>
                </div>
                <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_10px_rgba(52,211,153,0.9)]" />
              </div>

              {/* 3D Kitchen Interior */}
              <div className="relative h-44 w-full overflow-hidden">
                <img
                  src="/images/kitchen-pass.jpg"
                  alt="Shinwari 3D Kitchen Model"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0a0c10] via-transparent to-transparent" />
                <div className="absolute bottom-2 inset-x-4 h-6 bg-orange-500/30 blur-xl rounded-full" />
              </div>

              {/* Front Counter Base */}
              <div className="px-4 py-2.5 flex items-center justify-between bg-[#0c0f15] border-t border-white/10">
                <span className="text-xs font-semibold text-white truncate max-w-[155px]">
                  {activeDispatch.name}
                </span>
                <motion.span
                  initial={{ opacity: 0.45 }}
                  animate={{ opacity: [0.45, 0.55, 1, 1] }}
                  transition={{ duration: 3.2, times: [0, 0.56, 0.68, 1] }}
                  className="inline-flex items-center gap-1 text-[10px] font-extrabold tracking-wider text-emerald-300 uppercase"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Received
                </motion.span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
