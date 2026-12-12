"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame, ChefHat } from "lucide-react";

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
  const targetX = targetRect ? targetRect.left + targetRect.width / 2 - 56 : 320;
  const targetY = targetRect ? targetRect.top + targetRect.height / 2 - 56 : -320;

  return (
    <AnimatePresence>
      {activeDispatch && (
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
          {/* Live Charcoal Kitchen Portal Container */}
          <motion.div
            key={activeDispatch.id}
            initial={{ opacity: 0, scale: 0.72, y: 40, x: 0 }}
            animate={{
              opacity: [0, 1, 1, 1, 0],
              scale: [0.72, 1.04, 1, 0.35, 0.18],
              y: [
                40,
                0,
                0,
                targetRect ? targetY - window.innerHeight / 2 : -320,
                targetRect ? targetY - window.innerHeight / 2 : -340,
              ],
              x: [
                0,
                0,
                0,
                targetRect ? targetX - window.innerWidth / 2 + 56 : 340,
                targetRect ? targetX - window.innerWidth / 2 + 56 : 360,
              ],
            }}
            transition={{
              duration: 1.35,
              times: [0, 0.2, 0.65, 0.9, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center"
          >
            {/* Dish Card Entering the Live Charcoal Kitchen */}
            <motion.div
              initial={{ y: -115, scale: 1.15, opacity: 0, rotate: -5 }}
              animate={{
                y: [-115, -100, 14, 24],
                scale: [1.15, 1.08, 0.45, 0],
                opacity: [0, 1, 1, 0],
                rotate: [-5, 0, 3, 0],
              }}
              transition={{ duration: 0.78, times: [0, 0.25, 0.75, 1], ease: "easeIn" }}
              className="z-10 h-20 w-20 rounded-2xl overflow-hidden shadow-2xl bg-zinc-900 flex items-center justify-center"
            >
              {activeDispatch.image ? (
                <img
                  src={activeDispatch.image}
                  alt={activeDispatch.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Flame className="h-8 w-8 text-goldSoft" />
              )}
            </motion.div>

            {/* Glowing Charcoal Kitchen Pass / Tandoor Portal */}
            <div className="relative -mt-5 flex flex-col items-center">
              <div
                className="relative w-36 h-28 rounded-3xl bg-gradient-to-br from-[#1C2029] via-[#12151C] to-[#0A0C10] shadow-[0_24px_60px_rgba(212,175,55,0.35)] flex flex-col items-center justify-center px-3 overflow-hidden"
                style={{
                  transform: "perspective(520px) rotateX(8deg)",
                }}
              >
                {/* Warm Ember Glow Inside Kitchen */}
                <div className="absolute -bottom-4 inset-x-4 h-10 bg-amber-400/30 blur-xl rounded-full" />
                <div className="flex items-center gap-1.5 text-goldSoft mb-1">
                  <ChefHat className="h-4 w-4" />
                  <Flame className="h-4 w-4 animate-pulse" />
                </div>
                <div className="font-display text-[11px] font-extrabold tracking-[0.18em] text-white uppercase text-center truncate max-w-full">
                  {hotelName.split(" ")[0]} KITCHEN
                </div>
                <div className="mt-1 h-0.5 w-10 bg-gold rounded-full" />
                <div className="mt-1 text-[9px] font-semibold tracking-widest text-amber-300/90 uppercase">
                  Order Entered
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
