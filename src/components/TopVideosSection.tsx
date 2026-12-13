"use client";

import React, { useEffect, useRef, useState } from "react";
import { Play, Volume2, VolumeX, Film } from "lucide-react";
import { TopVideosSectionConfig } from "@/lib/types";

interface TopVideosSectionProps {
  config?: TopVideosSectionConfig;
  theme?: "dark" | "light";
}

function ReelCard({
  url,
  label,
  caption,
  isDark,
}: {
  url: string;
  label: string;
  caption?: string;
  isDark: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.muted = false;
      setMuted(false);
      v.play().catch(() => {
        v.muted = true;
        setMuted(true);
        v.play().catch(() => {});
      });
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
  };

  return (
    <div className="space-y-2.5 group">
      <div
        onClick={togglePlay}
        onMouseEnter={() => {
          const v = videoRef.current;
          if (v && v.paused) {
            v.muted = true;
            setMuted(true);
            v.play().catch(() => {});
            setPlaying(true);
          }
        }}
        onMouseLeave={() => {
          const v = videoRef.current;
          if (v && !v.paused && muted) {
            v.pause();
            setPlaying(false);
          }
        }}
        className="relative aspect-[9/16] w-full rounded-3xl overflow-hidden bg-zinc-900 border border-white/10 shadow-xl cursor-pointer"
      >
        <video
          ref={videoRef}
          src={url}
          playsInline
          loop
          muted={muted}
          preload="metadata"
          className="h-full w-full object-cover"
        />

        <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-transparent to-black/25 pointer-events-none" />

        {/* Center Play Button */}
        {!playing && (
          <div className="absolute inset-0 flex items-center justify-center">
            <div className="h-14 w-14 rounded-full bg-amber-500/95 text-zinc-950 flex items-center justify-center shadow-[0_0_30px_rgba(245,158,11,0.5)] group-hover:scale-110 transition-transform">
              <Play className="h-6 w-6 fill-current ml-0.5" />
            </div>
          </div>
        )}

        {/* Sound Toggle */}
        {playing && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              const v = videoRef.current;
              if (!v) return;
              v.muted = !v.muted;
              setMuted(v.muted);
            }}
            className="absolute top-3 right-3 h-8 w-8 rounded-full bg-black/60 text-white flex items-center justify-center"
            aria-label="Toggle Sound"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        )}

        {caption && (
          <div className="absolute bottom-3 inset-x-3 text-xs font-bold text-white drop-shadow line-clamp-2 pointer-events-none">
            {caption}
          </div>
        )}
      </div>

      <div className="text-center space-y-0.5">
        <div className={`text-[11px] opacity-65 ${isDark ? "text-slate-300" : "text-zinc-600"}`}>
          Tap or hover to play with sound
        </div>
        <div className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
          {label}
        </div>
      </div>
    </div>
  );
}

export default function TopVideosSection({
  config,
  theme = "dark",
}: TopVideosSectionProps) {
  const isDark = theme === "dark";
  const mode = config?.mode || "9:16";
  const reels = (config?.reels || []).filter((r) => r.url && r.url.trim().length > 0);
  const hasWidescreen = Boolean(config?.widescreen_url?.trim());
  const [pageIdx, setPageIdx] = useState(0);

  // Auto-cycle if more than 4 reels are uploaded
  useEffect(() => {
    if (reels.length <= 4) return;
    const t = setInterval(() => {
      setPageIdx((i) => (i + 1) % Math.ceil(reels.length / 4));
    }, 12000);
    return () => clearInterval(t);
  }, [reels.length]);

  if (mode === "16:9" && !hasWidescreen) return null;
  if (mode === "9:16" && reels.length === 0 && !hasWidescreen) return null;

  const visibleReels =
    reels.length > 4
      ? reels.slice(pageIdx * 4, pageIdx * 4 + 4)
      : reels;

  return (
    <section className="relative z-10 py-16 px-4 sm:px-6 mx-auto max-w-7xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
        <div>
          <h2
            className={`font-display text-3xl sm:text-4xl font-bold flex items-center gap-2.5 ${
              isDark ? "text-white" : "text-zinc-950"
            }`}
          >
            <Film className="h-7 w-7 text-goldSoft" />
            <span>{config?.title || "Top Content Videos"}</span>
          </h2>
          <p
            className={`mt-1.5 text-sm ${
              isDark ? "text-slate-300" : "text-zinc-600"
            }`}
          >
            {config?.subtitle ||
              "Live charcoal grilling, signature platters & behind-the-scenes from our kitchen."}
          </p>
        </div>
        {mode === "9:16" && reels.length > 4 && (
          <div className="flex items-center gap-1.5">
            {Array.from({ length: Math.ceil(reels.length / 4) }).map((_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPageIdx(i)}
                className={`h-2 rounded-full transition-all ${
                  pageIdx === i ? "w-6 bg-gold" : "w-2 bg-white/25"
                }`}
              />
            ))}
          </div>
        )}
      </div>

      {mode === "16:9" && hasWidescreen ? (
        <div className="glass-adaptive rounded-3xl overflow-hidden border border-white/10 shadow-2xl">
          <div className="relative aspect-video w-full bg-black">
            <video
              src={config!.widescreen_url}
              controls
              playsInline
              preload="metadata"
              className="h-full w-full object-cover"
            />
          </div>
          {config?.widescreen_title && (
            <div className="px-6 py-4 text-sm font-bold text-goldSoft">
              {config.widescreen_title}
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
          {visibleReels.map((r, idx) => (
            <ReelCard
              key={`${r.url}-${idx}`}
              url={r.url}
              label={r.label || "REEL"}
              caption={r.caption}
              isDark={isDark}
            />
          ))}
        </div>
      )}
    </section>
  );
}
