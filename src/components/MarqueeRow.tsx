"use client";

import React, { useState } from "react";

interface MarqueeRowProps {
  children: React.ReactNode;
  speedSeconds?: number;
}

export default function MarqueeRow({
  children,
  speedSeconds = 46,
}: MarqueeRowProps) {
  const [paused, setPaused] = useState(false);

  return (
    <div
      className={`marquee-container relative overflow-hidden py-3 touch-pan-y ${
        paused ? "is-paused" : ""
      }`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onPointerDown={() => setPaused(true)}
      onPointerUp={() => setPaused(false)}
      onPointerCancel={() => setPaused(false)}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      <div
        className="marquee-track flex w-max animate-marquee"
        style={{
          animationDuration: `${speedSeconds}s`,
        }}
      >
        {/* First seamless half (repeated 4x so even 1-2 items fill wide monitors with zero gap) */}
        <div className="flex gap-5 pr-5 shrink-0">
          <div className="flex gap-5 shrink-0">{children}</div>
          <div className="flex gap-5 shrink-0" aria-hidden="true">
            {children}
          </div>
          <div className="flex gap-5 shrink-0" aria-hidden="true">
            {children}
          </div>
          <div className="flex gap-5 shrink-0" aria-hidden="true">
            {children}
          </div>
        </div>

        {/* Exact duplicate second half for mathematically seamless -50% loop */}
        <div className="flex gap-5 pr-5 shrink-0" aria-hidden="true">
          <div className="flex gap-5 shrink-0">{children}</div>
          <div className="flex gap-5 shrink-0">{children}</div>
          <div className="flex gap-5 shrink-0">{children}</div>
          <div className="flex gap-5 shrink-0">{children}</div>
        </div>
      </div>
    </div>
  );
}
