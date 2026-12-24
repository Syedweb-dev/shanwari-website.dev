"use client";

import React, { useEffect, useRef, useState } from "react";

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
  const dragState = useRef({ active: false, startX: 0, startOffset: 0 });

  const clampAndSet = (next: number) => {
    const el = trackRef.current;
    if (!el) {
      setOffsetX(next);
      return;
    }
    const halfWidth = el.scrollWidth / 2;
    if (halfWidth <= 0) {
      setOffsetX(next);
      return;
    }
    let wrapped = next % halfWidth;
    if (wrapped > 0) wrapped -= halfWidth;
    setOffsetX(wrapped);
  };

  useEffect(() => {
    const el = trackRef.current?.parentElement;
    if (!el) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setPaused(true);
        setOffsetX((prev) => prev - 320);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPaused(true);
        setOffsetX((prev) => prev + 320);
      }
    };

    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      e.preventDefault();
      setPaused(true);
      clampAndSet(offsetX - (e.deltaX !== 0 ? e.deltaX : e.deltaY));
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
    clampAndSet(dragState.current.startOffset + dx);
  };

  const onPointerEnd = () => {
    dragState.current.active = false;
    setPaused(false);
  };

  return (
    <div
      tabIndex={0}
      aria-label="Scrollable showcase row"
      className={`marquee-pop-stage relative py-12 -my-8 focus:outline-none touch-pan-y cursor-grab active:cursor-grabbing ${
        paused ? "is-paused" : ""
      }`}
      style={{ overflowX: "clip", overflowY: "visible" }}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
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
      <div
        style={{
          transform: offsetX !== 0 ? `translate3d(${offsetX}px, 0, 0)` : undefined,
          transition: dragState.current.active ? "none" : "transform 0.25s ease-out",
        }}
      >
        <div
          ref={trackRef}
          className="marquee-track flex w-max animate-marquee"
          style={{
            animationDuration: `${speedSeconds}s`,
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
        .marquee-pop-group > * {
          position: relative;
          z-index: 1;
          transition: transform 0.3s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.25s ease, box-shadow 0.3s ease;
          transform-origin: center center;
        }
        @media (hover: hover) {
          .marquee-pop-stage:hover .marquee-pop-group > * {
            opacity: 0.6;
            transform: scale(0.95);
          }
          .marquee-pop-stage .marquee-pop-group > *:hover {
            opacity: 1 !important;
            transform: translateY(-16px) scale(1.12) !important;
            z-index: 60 !important;
            box-shadow: 0 28px 60px -12px rgba(0, 0, 0, 0.85) !important;
          }
        }
      `}</style>
    </div>
  );
}
