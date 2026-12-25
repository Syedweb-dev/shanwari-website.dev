"use client";

import React, { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

export interface KitchenDispatchPayload {
  id: string | number;
  name: string;
  image: string;
}

interface KitchenDispatchAnimationProps {
  activeDispatch: KitchenDispatchPayload | null;
  targetRect?: DOMRect | null;
  hotelName?: string;
}

const MEAT_CHUNKS = [
  { id: 0, x: -28, delay: 0.06, rot: -18, w: 22, h: 16, col: "#7c2d12" },
  { id: 1, x: -6, delay: 0.14, rot: 22, w: 26, h: 18, col: "#9a3412" },
  { id: 2, x: 20, delay: 0.22, rot: -12, w: 24, h: 16, col: "#6b2110" },
  { id: 3, x: 4, delay: 0.30, rot: 35, w: 20, h: 14, col: "#853015" },
  { id: 4, x: -16, delay: 0.36, rot: -28, w: 19, h: 14, col: "#a13a14" },
];

export default function KitchenDispatchAnimation({
  activeDispatch,
  targetRect,
}: KitchenDispatchAnimationProps) {
  const [flyTarget, setFlyTarget] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!activeDispatch) {
      setFlyTarget(null);
      return;
    }

    const vw = typeof window !== "undefined" ? window.innerWidth : 1200;
    const vh = typeof window !== "undefined" ? window.innerHeight : 800;

    // Aim at the floating Confirm Order pill (or bottom-right fallback if just mounted)
    const tx = targetRect
      ? targetRect.left + targetRect.width / 2
      : vw - 115;
    const ty = targetRect
      ? targetRect.top + targetRect.height / 2
      : vh - 76;

    // Start from center of viewport
    const startX = vw / 2;
    const startY = vh * 0.56;

    const timer = setTimeout(() => {
      setFlyTarget({ x: tx - startX, y: ty - startY });
    }, 950);

    return () => clearTimeout(timer);
  }, [activeDispatch, targetRect]);

  return (
    <AnimatePresence>
      {activeDispatch && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-[110] pointer-events-none flex items-center justify-center overflow-hidden"
        >
          <motion.div
            key={activeDispatch.id}
            initial={{ opacity: 0, scale: 0.72, y: 80, x: 0 }}
            animate={
              flyTarget
                ? {
                    x: flyTarget.x,
                    y: flyTarget.y,
                    scale: 0.16,
                    rotate: 18,
                    opacity: 0.05,
                  }
                : {
                    opacity: 1,
                    scale: 1,
                    y: 28,
                    x: 0,
                    rotate: 0,
                  }
            }
            exit={{ opacity: 0 }}
            transition={
              flyTarget
                ? { duration: 0.78, ease: [0.32, 0, 0.24, 1] }
                : { type: "spring", stiffness: 280, damping: 22 }
            }
            className="relative flex flex-col items-center justify-center"
          >
            {/* Soft warm fire glow underneath the karahi */}
            <motion.div
              initial={{ opacity: 0.2, scale: 0.85 }}
              animate={{ opacity: [0.45, 0.85, 0.5], scale: [0.95, 1.12, 1] }}
              transition={{ duration: 0.9, repeat: 1 }}
              className="absolute -bottom-3 w-40 h-14 rounded-full blur-2xl"
              style={{
                background:
                  "radial-gradient(ellipse at center, rgba(251,146,60,0.85) 0%, rgba(234,88,12,0.45) 55%, transparent 100%)",
              }}
            />

            {/* Rising Steam Wisps */}
            <div className="relative w-40 h-20 -mb-6 flex items-end justify-center gap-4">
              {[-18, 0, 18].map((offset, idx) => (
                <motion.span
                  key={idx}
                  initial={{ opacity: 0, y: 18, scale: 0.5 }}
                  animate={{
                    opacity: [0, 0.55, 0],
                    y: [-4, -36 - idx * 8, -56],
                    scale: [0.6, 1.3, 1.7],
                    x: [0, offset * 0.4, offset * 0.7],
                  }}
                  transition={{
                    duration: 0.95,
                    delay: 0.35 + idx * 0.08,
                    ease: "easeOut",
                  }}
                  className="block w-8 h-8 rounded-full bg-amber-50/35 blur-md"
                />
              ))}
            </div>

            {/* Dropping Sizzling Meat Chunks (NO product photo!) */}
            <div className="relative w-44 h-24 -mb-12 z-20 flex items-end justify-center">
              {MEAT_CHUNKS.map((chunk) => (
                <motion.div
                  key={chunk.id}
                  initial={{ y: -110, x: chunk.x, opacity: 0, rotate: chunk.rot * 2, scale: 0.9 }}
                  animate={{
                    y: [-110, 6, -4, 4],
                    x: chunk.x,
                    opacity: [0, 1, 1, 1],
                    rotate: chunk.rot,
                    scale: [0.95, 1.05, 0.98, 1],
                  }}
                  transition={{
                    duration: 0.52,
                    delay: chunk.delay,
                    times: [0, 0.65, 0.85, 1],
                    ease: "easeIn",
                  }}
                  style={{
                    width: chunk.w,
                    height: chunk.h,
                    background: `radial-gradient(circle at 35% 30%, #c2410c 0%, ${chunk.col} 62%, #431407 100%)`,
                    boxShadow: "inset 0 2px 3px rgba(255,200,150,0.35), 0 4px 8px rgba(0,0,0,0.45)",
                  }}
                  className="absolute bottom-3 rounded-[45%_55%_50%_50%/55%_45%_55%_45%]"
                />
              ))}

              {/* Tiny sizzling gold sparks when meat hits hot iron */}
              {[0, 1, 2, 3, 4, 5].map((s) => (
                <motion.span
                  key={`sp-${s}`}
                  initial={{ opacity: 0, scale: 0, x: 0, y: 0 }}
                  animate={{
                    opacity: [0, 1, 0],
                    scale: [0.4, 1.2, 0.2],
                    x: (s - 2.5) * 18,
                    y: -(18 + (s % 3) * 14),
                  }}
                  transition={{ duration: 0.42, delay: 0.42 + s * 0.03, ease: "easeOut" }}
                  className="absolute bottom-4 h-2 w-2 rounded-full bg-amber-300 shadow-[0_0_8px_rgba(251,191,36,0.95)]"
                />
              ))}
            </div>

            {/* Hammered Iron Karahi Wok SVG */}
            <motion.svg
              viewBox="0 0 220 110"
              className="relative z-30 w-44 sm:w-52 h-auto drop-shadow-[0_18px_32px_rgba(0,0,0,0.75)]"
              animate={{ rotate: [0, -2.5, 2, 0] }}
              transition={{ duration: 0.55, delay: 0.35 }}
            >
              <defs>
                <linearGradient id="karahiIron" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#3a3330" />
                  <stop offset="45%" stopColor="#1e1917" />
                  <stop offset="100%" stopColor="#0f0c0b" />
                </linearGradient>
                <linearGradient id="karahiRim" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#d97706" />
                  <stop offset="50%" stopColor="#fcd34d" />
                  <stop offset="100%" stopColor="#b45309" />
                </linearGradient>
                <radialGradient id="karahiGravy" cx="50%" cy="50%" r="50%">
                  <stop offset="0%" stopColor="#b45309" />
                  <stop offset="55%" stopColor="#7c2d12" />
                  <stop offset="100%" stopColor="#431407" />
                </radialGradient>
              </defs>

              {/* Left & Right Ear Handles */}
              <path
                d="M28 42 C10 42, 6 26, 22 22 C30 20, 34 26, 36 32"
                fill="none"
                stroke="#292524"
                strokeWidth="7"
                strokeLinecap="round"
              />
              <path
                d="M192 42 C210 42, 214 26, 198 22 C190 20, 186 26, 184 32"
                fill="none"
                stroke="#292524"
                strokeWidth="7"
                strokeLinecap="round"
              />

              {/* Karahi Bowl Body */}
              <path
                d="M24 38 C28 90, 68 104, 110 104 C152 104, 192 90, 196 38 Z"
                fill="url(#karahiIron)"
                stroke="#44403c"
                strokeWidth="1.5"
              />

              {/* Specular metallic reflection on side */}
              <path
                d="M44 50 C52 78, 76 92, 102 94"
                fill="none"
                stroke="rgba(255,255,255,0.14)"
                strokeWidth="4"
                strokeLinecap="round"
              />

              {/* Inner simmering masala oil ring */}
              <ellipse cx="110" cy="38" rx="82" ry="15" fill="url(#karahiGravy)" />

              {/* Glowing brass/gold lip rim */}
              <ellipse
                cx="110"
                cy="38"
                rx="86"
                ry="16"
                fill="none"
                stroke="url(#karahiRim)"
                strokeWidth="3.5"
              />
            </motion.svg>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
