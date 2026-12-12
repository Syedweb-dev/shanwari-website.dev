"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, CheckCircle2 } from "lucide-react";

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
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
          {/* MANTO-style: Kitchen slides in from side -> waits -> dish drops inside -> holds -> slides back */}
          <motion.div
            key={activeDispatch.id}
            initial={{ opacity: 0, x: 280, y: 20, scale: 0.84 }}
            animate={{
              opacity: [0, 1, 1, 1, 1, 0],
              x: [280, 0, 0, 0, 0, exitX],
              y: [20, 0, 0, 5, 0, exitY],
              scale: [0.84, 1, 1, 1.04, 1, 0.22],
            }}
            transition={{
              duration: 2.95,
              times: [0, 0.2, 0.5, 0.62, 0.76, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center"
          >
            {/* Ordered Dish Card: lifts up -> pauses -> drops right into the Open Kitchen */}
            <motion.div
              initial={{ opacity: 0, y: -150, scale: 0.9, rotate: -4 }}
              animate={{
                opacity: [0, 0, 1, 1, 0, 0],
                y: [-150, -150, -130, 32, 44, 44],
                scale: [0.9, 0.9, 1.08, 0.45, 0.14, 0.14],
                rotate: [-4, -4, 0, 3, 0, 0],
              }}
              transition={{
                duration: 2.95,
                times: [0, 0.2, 0.34, 0.56, 0.65, 1],
                ease: "easeInOut",
              }}
              className="z-20 h-24 w-24 rounded-2xl overflow-hidden shadow-[0_22px_55px_rgba(255,255,255,0.32)] ring-2 ring-white/80 bg-zinc-900 flex items-center justify-center"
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

            {/* Real 3D Shinwari Open Charcoal Kitchen & Tandoor Pass */}
            <div className="relative -mt-10 w-64 sm:w-72 rounded-3xl overflow-hidden border border-white/25 bg-[#0f1218] shadow-[0_28px_80px_rgba(0,0,0,0.65),0_0_45px_rgba(212,175,55,0.28)]">
              <div className="relative h-44 w-full overflow-hidden">
                <img
                  src="/images/kitchen-pass.jpg"
                  alt="Shinwari Open Kitchen"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0f1218] via-transparent to-transparent" />
                <div className="absolute top-2.5 left-3 right-3 flex items-center justify-between">
                  <span className="rounded-full bg-black/65 backdrop-blur-md border border-white/20 px-2.5 py-0.5 text-[10px] font-bold tracking-[0.16em] text-white uppercase">
                    {hotelName.split(" ")[0]} KITCHEN
                  </span>
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-400 animate-pulse shadow-[0_0_12px_rgba(52,211,153,0.9)]" />
                </div>
              </div>

              <div className="px-4 py-2.5 flex items-center justify-between bg-[#0f1218]/95 border-t border-white/10">
                <span className="text-xs font-semibold text-white truncate max-w-[140px]">
                  {activeDispatch.name}
                </span>
                <motion.span
                  initial={{ opacity: 0.4 }}
                  animate={{ opacity: [0.4, 0.5, 1, 1] }}
                  transition={{ duration: 2.95, times: [0, 0.54, 0.64, 1] }}
                  className="inline-flex items-center gap-1 text-[10px] font-bold tracking-wider text-emerald-300 uppercase"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  In Kitchen
                </motion.span>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
