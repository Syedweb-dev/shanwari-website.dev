"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

const STORAGE_KEY = "shinwari_favorites";

function readFavorites(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function FillingHeartButton({
  itemId,
  className = "",
}: {
  itemId: string;
  className?: string;
}) {
  const [liked, setLiked] = useState(false);

  useEffect(() => {
    setLiked(readFavorites().includes(itemId));
  }, [itemId]);

  const toggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    const list = readFavorites();
    const next = list.includes(itemId)
      ? list.filter((id) => id !== itemId)
      : [...list, itemId];
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    setLiked(!liked);
  };

  const clipId = `heart-clip-${itemId.replace(/[^a-zA-Z0-9_-]/g, "")}`;

  return (
    <motion.button
      type="button"
      onClick={toggle}
      aria-label={liked ? "Remove from favorites" : "Save to favorites"}
      whileTap={{ scale: 0.86 }}
      className={`group/heart relative flex h-9 w-9 items-center justify-center rounded-full bg-black/55 backdrop-blur-md border border-white/15 hover:border-amber-400/50 transition-colors ${className}`}
    >
      <svg
        viewBox="0 0 24 24"
        className="h-[18px] w-[18px] overflow-visible"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <defs>
          <clipPath id={clipId}>
            <path d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z" />
          </clipPath>
          <linearGradient id={`${clipId}-grad`} x1="0" y1="1" x2="0" y2="0">
            <stop offset="0%" stopColor="#d97706" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#fde68a" />
          </linearGradient>
        </defs>

        {/* Liquid glass fill rising from bottom to top */}
        <g clipPath={`url(#${clipId})`}>
          <motion.rect
            x="0"
            width="24"
            height="24"
            fill={`url(#${clipId}-grad)`}
            initial={false}
            animate={{ y: liked ? 0 : 24 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
          />
        </g>

        {/* Clean outline stroke */}
        <path
          d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
          stroke={liked ? "#fbbf24" : "rgba(255,255,255,0.85)"}
          strokeWidth="1.9"
          strokeLinejoin="round"
        />
      </svg>
    </motion.button>
  );
}
