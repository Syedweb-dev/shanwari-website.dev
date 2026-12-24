"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

interface MarqueeRowProps {
  children: React.ReactNode;
  speedSeconds?: number;
}

export default function MarqueeRow({
  children,
  speedSeconds = 42,
}: MarqueeRowProps) {
  const items = useMemo(() => React.Children.toArray(children), [children]);
  const count = items.length;

  // Ensure each half of the seamless loop is always wide enough for 1440px+ screens
  // without bloating DOM when there are already many items.
  const repeatPerHalf = useMemo(() => {
    if (count === 0) return 1;
    if (count <= 2) return 4;
    if (count <= 3) return 3;
    if (count <= 5) return 2;
    return 1;
  }, [count]);

  const halfItems = useMemo(() => {
    if (count === 0) return [];
    const list: { node: React.ReactNode; logicalIndex: number; key: string }[] = [];
    for (let r = 0; r < repeatPerHalf; r++) {
      items.forEach((node, i) => {
        list.push({
          node,
          logicalIndex: i,
          key: `r${r}-i${i}`,
        });
      });
    }
    return list;
  }, [items, count, repeatPerHalf]);

  const containerRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const dragState = useRef({ active: false, startX: 0, startTranslate: 0 });

  // Continuous loop position in px (0 -> -halfWidth wraps seamlessly)
  const translateXRef = useRef(0);
  const halfWidthRef = useRef(0);
  const targetXRef = useRef<number | null>(null);
  const animModeRef = useRef<"auto" | "easing" | "drag">("auto");
  const rafRef = useRef<number | null>(null);
  const lastTimeRef = useRef<number>(0);

  const [paused, setPaused] = useState(false);
  const [activeKey, setActiveKey] = useState<string | null>(null);
  const [activeLogicalIdx, setActiveLogicalIdx] = useState<number | null>(null);
  const activeCopySlotRef = useRef<number>(0); // 0..halfItems.length-1

  const isSpotlight = activeKey !== null;

  const measureHalfWidth = useCallback(() => {
    const track = trackRef.current;
    if (!track) return 0;
    const hw = track.scrollWidth / 2;
    halfWidthRef.current = hw;
    return hw;
  }, []);

  const applyTransform = useCallback((x: number) => {
    const track = trackRef.current;
    if (!track) return;
    track.style.transform = `translate3d(${x}px, 0, 0)`;
  }, []);

  const wrapX = useCallback((x: number) => {
    const hw = halfWidthRef.current || measureHalfWidth();
    if (hw <= 0) return x;
    let w = x % hw;
    if (w > 0) w -= hw;
    return w;
  }, [measureHalfWidth]);

  // Smooth continuous marquee rAF loop + silky eased arrow stepping
  useEffect(() => {
    if (count === 0) return;

    measureHalfWidth();
    const ro = new ResizeObserver(() => measureHalfWidth());
    if (trackRef.current) ro.observe(trackRef.current);

    const step = (now: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const dt = Math.min((now - lastTimeRef.current) / 1000, 0.05);
      lastTimeRef.current = now;

      const hw = halfWidthRef.current || measureHalfWidth();
      if (hw > 0) {
        if (animModeRef.current === "easing" && targetXRef.current !== null) {
          const diff = targetXRef.current - translateXRef.current;
          if (Math.abs(diff) < 0.5) {
            translateXRef.current = wrapX(targetXRef.current);
            targetXRef.current = null;
          } else {
            // Silky exponential ease-out (~60fps spring feel)
            translateXRef.current += diff * Math.min(1, dt * 8.5);
          }
          applyTransform(translateXRef.current);
        } else if (
          animModeRef.current === "auto" &&
          !paused &&
          !dragState.current.active
        ) {
          const pxPerSec = hw / Math.max(12, speedSeconds);
          translateXRef.current = wrapX(translateXRef.current - pxPerSec * dt);
          applyTransform(translateXRef.current);
        }
      }

      rafRef.current = requestAnimationFrame(step);
    };

    rafRef.current = requestAnimationFrame(step);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
      lastTimeRef.current = 0;
    };
  }, [count, paused, speedSeconds, measureHalfWidth, wrapX, applyTransform]);

  // Center a specific card slot inside the marquee viewport with a smooth depth-swap animation
  const focusSlot = useCallback(
    (slotIdx: number) => {
      const container = containerRef.current;
      const track = trackRef.current;
      if (!container || !track || halfItems.length === 0) return;

      const totalHalf = halfItems.length;
      const normalizedSlot = ((slotIdx % totalHalf) + totalHalf) % totalHalf;
      activeCopySlotRef.current = normalizedSlot;

      const item = halfItems[normalizedSlot];
      setPaused(true);
      setActiveKey(item.key);
      setActiveLogicalIdx(item.logicalIndex);

      const cardEl = track.querySelector<HTMLElement>(
        `[data-marquee-slot="a-${normalizedSlot}"]`
      );
      if (!cardEl) return;

      const containerWidth = container.clientWidth;
      const cardCenter = cardEl.offsetLeft + cardEl.offsetWidth / 2;
      const hw = halfWidthRef.current || measureHalfWidth();
      let desired = containerWidth / 2 - cardCenter;

      // Pick the shortest seamless wrapped path so it slides naturally left/right
      if (hw > 0) {
        const cur = translateXRef.current;
        while (desired - cur > hw / 2) desired -= hw;
        while (desired - cur < -hw / 2) desired += hw;
      }

      targetXRef.current = desired;
      animModeRef.current = "easing";
    },
    [halfItems, measureHalfWidth]
  );

  // Pick the card currently closest to the viewport center when starting arrow nav
  const findNearestCenterSlot = useCallback(() => {
    const container = containerRef.current;
    const track = trackRef.current;
    if (!container || !track || halfItems.length === 0) return 0;

    const viewCenter = container.clientWidth / 2;
    let bestSlot = 0;
    let bestDist = Infinity;

    for (let i = 0; i < halfItems.length; i++) {
      const el = track.querySelector<HTMLElement>(`[data-marquee-slot="a-${i}"]`);
      if (!el) continue;
      const elCenterInView = el.offsetLeft + el.offsetWidth / 2 + translateXRef.current;
      const dist = Math.abs(elCenterInView - viewCenter);
      if (dist < bestDist) {
        bestDist = dist;
        bestSlot = i;
      }
    }
    return bestSlot;
  }, [halfItems]);

  const stepCard = useCallback(
    (dir: 1 | -1) => {
      if (halfItems.length === 0) return;
      const base =
        activeKey !== null ? activeCopySlotRef.current : findNearestCenterSlot();
      focusSlot(base + dir);
    },
    [activeKey, halfItems.length, findNearestCenterSlot, focusSlot]
  );

  const clearSelection = useCallback(() => {
    setActiveKey(null);
    setActiveLogicalIdx(null);
    targetXRef.current = null;
    animModeRef.current = "auto";
    if (!isHoveredRef.current) {
      setPaused(false);
    }
  }, []);

  // Arrow keys navigate and automatically highlight/pop the next/prev card
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isHoveredRef.current && activeKey === null) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key === "ArrowRight") {
        e.preventDefault();
        stepCard(1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepCard(-1);
      } else if (e.key === "Escape" && activeKey !== null) {
        clearSelection();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [activeKey, stepCard, clearSelection]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (Math.abs(e.deltaX) > Math.abs(e.deltaY) || e.shiftKey) {
      e.preventDefault();
      targetXRef.current = null;
      animModeRef.current = "auto";
      setPaused(true);
      const delta = -(e.deltaX !== 0 ? e.deltaX : e.deltaY);
      translateXRef.current = wrapX(translateXRef.current + delta);
      applyTransform(translateXRef.current);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a")) return;
    dragState.current = {
      active: true,
      startX: e.clientX,
      startTranslate: translateXRef.current,
    };
    targetXRef.current = null;
    animModeRef.current = "drag";
    setPaused(true);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragState.current.active) return;
    const dx = e.clientX - dragState.current.startX;
    translateXRef.current = wrapX(dragState.current.startTranslate + dx);
    applyTransform(translateXRef.current);
  };

  const onPointerEnd = () => {
    if (!dragState.current.active) return;
    dragState.current.active = false;
    animModeRef.current = "auto";
    if (!isHoveredRef.current && activeKey === null) {
      setPaused(false);
    }
  };

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      aria-label="Scrollable showcase row"
      className={`marquee-v79-stage relative pt-10 pb-8 -mt-4 -mb-2 focus:outline-none touch-pan-y cursor-grab active:cursor-grabbing ${
        isSpotlight ? "is-spotlight z-30" : paused ? "z-20" : "z-10"
      }`}
      style={{ overflowX: "clip", overflowY: "visible" }}
      onMouseEnter={() => {
        isHoveredRef.current = true;
        setPaused(true);
      }}
      onMouseLeave={() => {
        isHoveredRef.current = false;
        dragState.current.active = false;
        animModeRef.current = "auto";
        setActiveKey(null);
        setActiveLogicalIdx(null);
        targetXRef.current = null;
        setPaused(false);
      }}
      onWheel={handleWheel}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onTouchStart={() => setPaused(true)}
      onTouchEnd={() => {
        if (activeKey === null) setPaused(false);
      }}
    >
      {/* Left / Right Arrow Controls — automatically selects & pops next/prev card */}
      <button
        type="button"
        aria-label="Previous card"
        onClick={(e) => {
          e.stopPropagation();
          stepCard(-1);
        }}
        className="hidden sm:flex absolute left-3 top-1/2 -translate-y-1/2 z-[90] h-11 w-11 items-center justify-center rounded-full bg-black/80 hover:bg-black text-white shadow-xl border border-white/20 transition-all duration-200 hover:scale-105 active:scale-95"
      >
        <ChevronLeft className="h-5 w-5" />
      </button>
      <button
        type="button"
        aria-label="Next card"
        onClick={(e) => {
          e.stopPropagation();
          stepCard(1);
        }}
        className="hidden sm:flex absolute right-3 top-1/2 -translate-y-1/2 z-[90] h-11 w-11 items-center justify-center rounded-full bg-black/80 hover:bg-black text-white shadow-xl border border-white/20 transition-all duration-200 hover:scale-105 active:scale-95"
      >
        <ChevronRight className="h-5 w-5" />
      </button>

      {/* Seamless Infinite Marquee Track (2 symmetric halves driven by 60fps rAF) */}
      <div
        ref={trackRef}
        className="flex w-max items-stretch will-change-transform"
        style={{ transform: "translate3d(0px, 0, 0)" }}
      >
        <div className="flex gap-5 pr-5 shrink-0 marquee-v79-group">
          {halfItems.map((entry, idx) => {
            const isSelected = activeKey === entry.key;
            return (
              <div
                key={`a-${entry.key}`}
                data-marquee-slot={`a-${idx}`}
                data-active={isSelected ? "true" : "false"}
                className="marquee-v79-item shrink-0"
                onMouseEnter={() => {
                  setPaused(true);
                  activeCopySlotRef.current = idx;
                  setActiveKey(entry.key);
                  setActiveLogicalIdx(entry.logicalIndex);
                }}
              >
                {entry.node}
              </div>
            );
          })}
        </div>

        <div className="flex gap-5 pr-5 shrink-0 marquee-v79-group" aria-hidden="true">
          {halfItems.map((entry, idx) => {
            const isSelected = activeKey === `b-${entry.key}`;
            return (
              <div
                key={`b-${entry.key}`}
                data-marquee-slot={`b-${idx}`}
                data-active={isSelected ? "true" : "false"}
                className="marquee-v79-item shrink-0"
                onMouseEnter={() => {
                  setPaused(true);
                  activeCopySlotRef.current = idx;
                  setActiveKey(`b-${entry.key}`);
                  setActiveLogicalIdx(entry.logicalIndex);
                }}
              >
                {entry.node}
              </div>
            );
          })}
        </div>
      </div>

      {/* Subtle dot indicator when navigating cards */}
      {count > 1 && activeLogicalIdx !== null && (
        <div className="mt-4 flex items-center justify-center gap-1.5 pointer-events-none">
          {items.map((_, i) => (
            <span
              key={i}
              className={`h-1.5 rounded-full transition-all duration-300 ${
                i === activeLogicalIdx
                  ? "w-5 bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.6)]"
                  : "w-1.5 bg-white/25"
              }`}
            />
          ))}
        </div>
      )}

      <style jsx global>{`
        .marquee-v79-item {
          position: relative;
          z-index: 1;
          transform-origin: center center;
          transition:
            transform 0.42s cubic-bezier(0.22, 1, 0.36, 1),
            opacity 0.34s cubic-bezier(0.22, 1, 0.36, 1),
            filter 0.34s cubic-bezier(0.22, 1, 0.36, 1);
          will-change: transform, opacity;
        }
        .marquee-v79-stage.is-spotlight .marquee-v79-item {
          opacity: 0.42;
          filter: brightness(0.72);
          transform: translate3d(0, 6px, 0) scale(0.95);
        }
        .marquee-v79-stage.is-spotlight .marquee-v79-item[data-active="true"] {
          opacity: 1 !important;
          filter: brightness(1.04) !important;
          transform: translate3d(0, -10px, 0) scale(1.035) !important;
          z-index: 60 !important;
        }
        .marquee-v79-stage.is-spotlight .marquee-v79-item[data-active="true"] > * {
          box-shadow:
            0 24px 55px -10px rgba(0, 0, 0, 0.85),
            0 0 0 1px rgba(251, 191, 36, 0.28) !important;
        }
      `}</style>
    </div>
  );
}
