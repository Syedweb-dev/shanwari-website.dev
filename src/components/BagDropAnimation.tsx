"use client";

import React from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Flame } from "lucide-react";

export interface BagDropPayload {
  id: number;
  image?: string;
  name: string;
}

interface BagDropAnimationProps {
  activeDrop: BagDropPayload | null;
  targetRect?: DOMRect;
  hotelName?: string;
}

export default function BagDropAnimation({
  activeDrop,
  targetRect,
  hotelName = "SHINWARI",
}: BagDropAnimationProps) {
  const targetX = targetRect ? targetRect.left + targetRect.width / 2 - 48 : 0;
  const targetY = targetRect ? targetRect.top + targetRect.height / 2 - 56 : 0;

  return (
    <AnimatePresence>
      {activeDrop && (
        <div className="fixed inset-0 z-[100] pointer-events-none flex items-center justify-center">
          {/* 3D Branded Takeaway Bag Container */}
          <motion.div
            key={activeDrop.id}
            initial={{ opacity: 0, scale: 0.72, y: 40, x: 0 }}
            animate={{
              opacity: [0, 1, 1, 1, 0],
              scale: [0.72, 1.04, 1, 0.35, 0.2],
              y: [40, 0, 0, targetRect ? targetY - window.innerHeight / 2 : -320, targetRect ? targetY - window.innerHeight / 2 : -340],
              x: [0, 0, 0, targetRect ? targetX - window.innerWidth / 2 + 48 : 340, targetRect ? targetX - window.innerWidth / 2 + 48 : 360],
            }}
            transition={{
              duration: 1.25,
              times: [0, 0.2, 0.62, 0.9, 1],
              ease: [0.22, 1, 0.36, 1],
            }}
            className="relative flex flex-col items-center"
          >
            {/* Dish Card Lifting & Dropping INTO the 3D Bag */}
            <motion.div
              initial={{ y: -110, scale: 1.15, opacity: 0, rotate: -6 }}
              animate={{
                y: [-110, -105, 18, 22],
                scale: [1.15, 1.1, 0.45, 0],
                opacity: [0, 1, 1, 0],
                rotate: [-6, 0, 4, 0],
              }}
              transition={{ duration: 0.72, times: [0, 0.25, 0.75, 1], ease: "easeIn" }}
              className="z-10 h-20 w-20 rounded-2xl overflow-hidden border-2 border-white shadow-2xl bg-white flex items-center justify-center"
            >
              {activeDrop.image ? (
                <img
                  src={activeDrop.image}
                  alt={activeDrop.name}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Flame className="h-8 w-8 text-amber-600" />
              )}
            </motion.div>

            {/* 3D Luxury Shinwari Takeaway Bag */}
            <div className="relative -mt-6 flex flex-col items-center">
              {/* Bag Handles */}
              <div className="w-12 h-6 rounded-t-full border-[3px] border-zinc-800 border-b-0 -mb-1 z-0" />
              {/* Bag Body with 3D Specular Fold */}
              <div
                className="relative w-28 h-28 rounded-xl bg-gradient-to-br from-white via-zinc-50 to-zinc-200 border border-zinc-300 shadow-[0_24px_50px_rgba(0,0,0,0.28)] flex flex-col items-center justify-center px-2"
                style={{
                  transform: "perspective(500px) rotateX(6deg)",
                }}
              >
                <div className="absolute inset-x-0 top-0 h-2 bg-gradient-to-b from-zinc-200/80 to-transparent rounded-t-xl" />
                <div className="font-display text-xs font-extrabold tracking-[0.18em] text-zinc-950 uppercase text-center truncate max-w-full">
                  {hotelName.split(" ")[0]}
                </div>
                <div className="mt-1 h-0.5 w-8 bg-gold rounded-full" />
                <div className="mt-1 text-[9px] font-semibold tracking-widest text-zinc-500 uppercase">
                  Kitchen Bag
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
