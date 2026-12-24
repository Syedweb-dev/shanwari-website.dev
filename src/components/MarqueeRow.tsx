"use client";

import React, { useEffect, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface MarqueeRowProps {
  children: React.ReactNode;
  speedSeconds?: number;
}

export default function MarqueeRow({
  children,
  speedSeconds = 46,
}: MarqueeRowProps) {
  const [paused, setPaused] = useState(false);
  const [offsetX, setOffsetX] = useState(0);
  const trackRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const dragState = useRef({ active: false, startX: 0, startOffset: 0 });

  const shiftBy = (delta: number) => {
    setPaused(true);
    setOffsetX((prev) => {
      const el = trackRef.current;
      const next = prev + delta;
      if (!el) return next;
      const halfWidth = el.scrollWidth / 2;
      if (halfWidth <= 0) return next;
      let wrapped = next % halfWidth;
      if (wrapped > 0) wrapped -= halfWidth;
      return wrapped;
    });
  };

  useEffect(() => {
    // Listen on window so Left/Right keyboard arrows work immediately on hover (no click needed)
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isHoveredRef.current) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        shiftBy(-320);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        shiftBy(320);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      e.preventDefault();
      shiftBy(-(e.deltaX !== 0 ? e.deltaX : e.deltaY));
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    dragState.current = {
      active: true,
      startX: e.clientX,
      startOffset: offsetX,
    };
    setPaused(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const dx = e.clientX - dragState.current.startX;
    setOffsetX(() => {
      const el = trackRef.current;
      const next = dragState.current.startOffset + dx;
      if (!el) return next;
      const halfWidth = el.scrollWidth / 2;
      if (halfWidth <= 0) return next;
      let wrapped = next % halfWidth;
      if (wrapped > 0) wrapped -= halfWidth;
      return wrapped;
    });
  };

  const onPointerEnd = () => {
    dragState.current.active = false;
    if (!isHoveredRef.current) {
      setPaused(false);
    }
  };

  return (
    <div
      tabIndex={0}
      aria-label="Scrollable showcase row"
      className={`marquee-pop-stage relative py-10 -my-6 focus:outline-none touch-pan-y cursor-grab active:cursor-grabbing ${
        paused ? "is-paused z-30" : "z-10"
      }`}
      style={{ overflowX: "clip", overflowY: "visible" }}
      onMouseEnter={() => {
        isHoveredRef.current = true;
        setPaused(true);
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        dragState.current.active = false;
        setPaused(false);
      }}
      onWheel={handleWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => setPaused(false)}
    >
      {/* Subtle Left / Right Arrow Controls */}
      <button
        type="button"
        aria-label="Scroll left"
        onClick={(e) => {
          e.stopPropagation();
          shiftBy(320);
        }}
        className="hidden sm:flex absolute left-2 top-1/2 -translate-y-1/2 z-[70] h-9 w-9 items-center justify-center rounded-full bg-black/75 hover:bg-black text-white shadow-lg transition-transform duration-150 active:scale-95"
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      <button
        type="button"
        aria-label="Scroll right"
        onClick={(e) => {
          e.stopPropagation();
          shiftBy(-320);
        }}
        className="hidden sm:flex absolute right-2 top-1/2 -translate-y-1/2 z-[70] h-9 w-9 items-center justify-center rounded-full bg-black/75 hover:bg-black text-white shadow-lg transition-transform duration-150 active:scale-95"
      >
        <ChevronRight className="h-4 w-4" />
      </button>

      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragState.current.active ? "none" : "transform 0.3s cubic-bezier(0.22, 1, 0.36, 1)",
          willChange: "transform",
        }}
      >
        <div
          ref={trackRef}
          className="marquee-track flex w-max animate-marquee"
          style={{
            animationDuration: `${speedSeconds}s`,
            animationPlayState: paused ? "paused" : "running",
          }}
        >
          <div className="flex gap-5 pr-5 shrink-0">
            <div className="flex gap-5 shrink-0 marquee-pop-group">{children}</div>
            <div className="flex gap-5 shrink-0 marquee-pop-group" aria-hidden="true">
              {children}
            </div>
            <div className="flex gap-5 shrink-0 marquee-pop-group" aria-hidden="true">
              {children}
            </div>
            <div className="flex gap-5 shrink-0 marquee-pop-group" aria-hidden="true">
              {children}
            </div>
          </div>

          <div className="flex gap-5 pr-5 shrink-0" aria-hidden="true">
            <div className="flex gap-5 shrink-0 marquee-pop-group">{children}</div>
            <div className="flex gap-5 shrink-0 marquee-pop-group">{children}</div>
            <div className="flex gap-5 shrink-0 marquee-pop-group">{children}</div>
            <div className="flex gap-5 shrink-0 marquee-pop-group">{children}</div>
          </div>
        </div>
      </div>

      <style jsx global>{`
        .marquee-pop-stage.is-paused .marquee-track {
          animation-play-state: paused !important;
        }
        .marquee-pop-group > * {
          position: relative;
          z-index: 1;
          transform-origin: center center;
          transition:
            transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
            box-shadow 0.28s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform;
        }
        @media (hover: hover) {
          .marquee-pop-stage .marquee-pop-group > *:hover {
            transform: translateY(-20px) scale(1.16);
            z-index: 60;
            box-shadow:
              0 28px 60px -12px rgba(0, 0, 0, 0.8),
              0 0 0 1px rgba(255, 255, 255, 0.16);
          }
        }
      `}</style>
    </div>
  );
}
