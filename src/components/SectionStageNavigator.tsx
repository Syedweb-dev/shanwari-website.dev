"use client";

import React, { useEffect, useState } from "react";

interface StageItem {
  id: string;
  label: string;
}

const STAGES: StageItem[] = [
  { id: "hero-stage", label: "Home" },
  { id: "deals", label: "Deals" },
  { id: "menu", label: "Menu" },
  { id: "about", label: "Story" },
];

/**
 * Lightweight GPU-friendly cinematic section observer & desktop side rail.
 * Adds `data-stage-active="true" | "false"` to top-level `<section>` blocks
 * so sections calmly step forward/recede in depth as the user moves between them.
 */
export default function SectionStageNavigator() {
  const [activeId, setActiveId] = useState<string>("hero-stage");
  const [availableStages, setAvailableStages] = useState<StageItem[]>([]);

  useEffect(() => {
    const heroWrapper = document.querySelector<HTMLElement>(".shinwari-hero-shell");
    if (heroWrapper && !heroWrapper.id) {
      heroWrapper.id = "hero-stage";
    }

    const found = STAGES.filter((s) => Boolean(document.getElementById(s.id)));
    setAvailableStages(found);

    // Observe all major homepage sections + hero shell for calm depth transitions
    const targets = Array.from(
      document.querySelectorAll<HTMLElement>(
        ".shinwari-hero-shell, main section, section[id], section"
      )
    );

    const uniqueTargets = Array.from(new Set(targets)).filter(
      (el) => el.offsetHeight > 120
    );

    uniqueTargets.forEach((el) => {
      el.classList.add("shinwari-stage-frame");
      el.setAttribute("data-stage-active", "true");
    });

    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const el = entry.target as HTMLElement;
          if (entry.isIntersecting) {
            el.setAttribute("data-stage-active", "true");
            if (el.id && STAGES.some((s) => s.id === el.id)) {
              setActiveId(el.id);
            }
          } else {
            el.setAttribute("data-stage-active", "false");
          }
        });
      },
      {
        threshold: [0.15, 0.45],
        rootMargin: "-6% 0px -8% 0px",
      }
    );

    uniqueTargets.forEach((el) => io.observe(el));

    // Smooth wheel-to-next-frame glide ONLY for subtle horizontal feel?
    // Keep native scrolling crisp & zero-awkwardness on all trackpads/mice,
    // while using CSS depth crossfade & side dot navigation for instant jumps.
    return () => io.disconnect();
  }, []);

  if (availableStages.length < 2) return null;

  const jumpTo = (id: string) => {
    const el = document.getElementById(id);
    if (!el) return;
    el.scrollIntoView({ behavior: "smooth", block: "start" });
    setActiveId(id);
  };

  return (
    <nav
      aria-label="Section navigation"
      className="hidden lg:flex fixed right-4 top-1/2 -translate-y-1/2 z-40 flex-col items-end gap-2.5 pointer-events-auto"
    >
      {availableStages.map((stage) => {
        const isActive = activeId === stage.id;
        return (
          <button
            key={stage.id}
            type="button"
            onClick={() => jumpTo(stage.id)}
            aria-label={`Go to ${stage.label}`}
            className="group flex items-center gap-2 py-0.5 focus:outline-none"
          >
            <span
              className={`text-[10px] font-medium tracking-wider uppercase transition-all duration-300 px-2 py-0.5 rounded-full bg-black/70 border border-white/10 ${
                isActive
                  ? "opacity-100 text-amber-300 translate-x-0"
                  : "opacity-0 group-hover:opacity-100 text-slate-200 translate-x-1 group-hover:translate-x-0"
              }`}
            >
              {stage.label}
            </span>
            <span
              className={`block rounded-full transition-all duration-300 ${
                isActive
                  ? "w-2 h-6 bg-amber-400 shadow-[0_0_12px_rgba(251,191,36,0.65)]"
                  : "w-1.5 h-1.5 bg-white/30 group-hover:bg-white/70"
              }`}
            />
          </button>
        );
      })}
    </nav>
  );
}
