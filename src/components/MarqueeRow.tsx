"use client";

import React from "react";

interface MarqueeRowProps {
  children: React.ReactNode;
  speedSeconds?: number;
}

export default function MarqueeRow({
  children,
  speedSeconds = 32,
}: MarqueeRowProps) {
  return (
    <div className="relative overflow-hidden py-2 group">
      <div
        className="flex w-max gap-5 animate-marquee group-hover:[animation-play-state:paused]"
        style={{
          animationDuration: `${speedSeconds}s`,
        }}
      >
        <div className="flex gap-5 shrink-0">{children}</div>
        <div className="flex gap-5 shrink-0" aria-hidden="true">
          {children}
        </div>
      </div>
    </div>
  );
}
