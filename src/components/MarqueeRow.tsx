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
  const [dragging, setDragging] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const dragState = useRef({ active: false, startX: 0, startScroll: 0 });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        setPaused(true);
        el.scrollBy({ left: 320, behavior: "smooth" });
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        setPaused(true);
        el.scrollBy({ left: -320, behavior: "smooth" });
      }
    };

    el.addEventListener("keydown", onKeyDown);
    return () => el.removeEventListener("keydown", onKeyDown);
  }, []);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      e.preventDefault();
      setPaused(true);
      el.scrollLeft += e.deltaX !== 0 ? e.deltaX : e.deltaY;
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = scrollRef.current;
    if (!el) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startScroll: el.scrollLeft,
    };
    setPaused(true);
    setDragging(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const el = scrollRef.current;
    if (!el) return;
    const dx = e.clientX - dragState.current.startX;
    el.scrollLeft = dragState.current.startScroll - dx;
  };

  const onPointerEnd = () => {
    dragState.current.active = false;
    setDragging(false);
    setPaused(false);
  };

  return (
    <div
      ref={scrollRef}
      tabIndex={0}
      aria-label="Scrollable showcase row"
      className={`marquee-container group/marquee relative overflow-x-auto overflow-y-visible py-8 -my-4 no-scrollbar focus:outline-none touch-pan-x ${
        paused ? "is-paused" : ""
      } ${dragging ? "cursor-grabbing select-none" : "cursor-grab"}`}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => {
        dragState.current.active = false;
        setDragging(false);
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
        className="marquee-track flex w-max animate-marquee"
        style={{
          animationDuration: `${speedSeconds}s`,
        }}
      >
        <div className="flex gap-5 pr-5 shrink-0">
          <div className="flex gap-5 shrink-0 marquee-cards-group">{children}</div>
          <div className="flex gap-5 shrink-0 marquee-cards-group" aria-hidden="true">
            {children}
          </div>
          <div className="flex gap-5 shrink-0 marquee-cards-group" aria-hidden="true">
            {children}
          </div>
          <div className="flex gap-5 shrink-0 marquee-cards-group" aria-hidden="true">
            {children}
          </div>
        </div>

        <div className="flex gap-5 pr-5 shrink-0" aria-hidden="true">
          <div className="flex gap-5 shrink-0 marquee-cards-group">{children}</div>
          <div className="flex gap-5 shrink-0 marquee-cards-group">{children}</div>
          <div className="flex gap-5 shrink-0 marquee-cards-group">{children}</div>
          <div className="flex gap-5 shrink-0 marquee-cards-group">{children}</div>
        </div>
      </div>

      <style jsx global>{`
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none;
        }
        .marquee-cards-group > * {
          transition: transform 0.28s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.28s ease, box-shadow 0.28s ease;
          transform-origin: center center;
          position: relative;
        }
        @media (hover: hover) {
          .marquee-container:hover .marquee-cards-group > * {
            opacity: 0.72;
            transform: scale(0.96);
          }
          .marquee-container .marquee-cards-group > *:hover {
            opacity: 1 !important;
            transform: translateY(-10px) scale(1.08) !important;
            z-index: 30;
            box-shadow: 0 22px 48px -12px rgba(0, 0, 0, 0.65);
          }
        }
      `}</style>
    </div>
  );
}
