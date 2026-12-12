"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, ChefHat, Check } from "lucide-react";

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

  const deltaX = targetRect
    ? targetRect.left + targetRect.width / 2 - vw / 2
    : 340;
  const deltaY = targetRect
    ? targetRect.top + targetRect.height / 2 - vh / 2
    : -320;

  return (
    <AnimatePresence>
      {activeDispatch && (
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
          {/* Stage 1-4: Parcel appears -> waits -> receives dish -> holds -> flies to Order */}
          <motion.div
            key={activeDispatch.id}
            initial={{ opacity: 0, scale: 0.68, y: 50, x: 0 }}
            animate={{
              opacity: [0, 1, 1, 1, 1, 0],
              scale: [0.68, 1, 1, 1.08, 1, 0.2],
              y: [50, 0, 0, 6, 0, deltaY],
              x: [0, 0, 0, 0, 0, deltaX],
            }}
            transition={{
              duration: 2.5,
              times: [0, 0.16, 0.48, 0.58, 0.72, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center"
          >
            {/* Dish Image: appears above -> pauses -> drops inside the parcel */}
            <motion.div
              initial={{ opacity: 0, y: -145, scale: 0.85, rotate: -4 }}
              animate={{
                opacity: [0, 0, 1, 1, 0, 0],
                y: [-145, -145, -125, 16, 26, 26],
                scale: [0.85, 0.85, 1.12, 0.52, 0.15, 0.15],
                rotate: [-4, -4, 0, 4, 0, 0],
              }}
              transition={{
                duration: 2.5,
                times: [0, 0.16, 0.3, 0.5, 0.6, 1],
                ease: "easeInOut",
              }}
              className="z-20 h-24 w-24 rounded-2xl overflow-hidden shadow-[0_20px_50px_rgba(255,255,255,0.28)] ring-2 ring-white/70 bg-zinc-900 flex items-center justify-center"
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

            {/* 3D Branded Shinwari Kitchen Parcel Box */}
            <div className="relative -mt-6 flex flex-col items-center">
              <div className="w-32 h-3 rounded-t-full bg-gradient-to-r from-white/20 via-amber-200/70 to-white/20 blur-[1px] -mb-1 z-10" />

              <div
                className="relative w-44 h-32 rounded-3xl bg-gradient-to-br from-[#232834] via-[#141821] to-[#0A0C10] border border-white/25 shadow-[0_25px_70px_rgba(255,255,255,0.2),0_15px_45px_rgba(212,175,55,0.35)] flex flex-col items-center justify-center px-4 overflow-hidden"
                style={{
                  transform: "perspective(520px) rotateX(8deg)",
                }}
              >
                <div className="absolute top-0 inset-x-0 h-px bg-gradient-to-r from-transparent via-white/80 to-transparent" />
                <div className="absolute -bottom-5 inset-x-4 h-12 bg-amber-400/35 blur-xl rounded-full" />

                <div className="flex items-center gap-1.5 text-goldSoft mb-1.5">
                  <ChefHat className="h-4 w-4" />
                  <Flame className="h-4 w-4 animate-pulse" />
                </div>

                <div className="font-display text-xs font-extrabold tracking-[0.2em] text-white uppercase text-center truncate max-w-full">
                  {hotelName.split(" ")[0]} KITCHEN
                </div>

                <div className="mt-1.5 h-0.5 w-12 bg-gradient-to-r from-transparent via-gold to-transparent rounded-full" />

                <motion.div
                  initial={{ opacity: 0.6 }}
                  animate={{ opacity: [0.6, 0.7, 1, 1] }}
                  transition={{ duration: 2.5, times: [0, 0.48, 0.58, 1] }}
                  className="mt-1.5 inline-flex items-center gap-1 text-[10px] font-bold tracking-widest text-amber-200 uppercase"
                >
                  <Check className="h-3 w-3 text-emerald-400" />
                  <span>Added to Order</span>
                </motion.div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
