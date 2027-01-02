"use client";

import { useEffect, useRef } from "react";

interface FlameTongue {
  xFrac: number; // 0..1 across width
  width: number; // base half-width in px
  heightFrac: number; // 0.35..0.95 of canvas height
  speed: number;
  phase: number;
  swayAmp: number;
  layer: 0 | 1 | 2; // 0=back deep red, 1=mid molten orange, 2=front bright gold/white
}

interface EmberSpark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  phase: number;
  hot: boolean;
}

interface CoalCluster {
  xFrac: number;
  wFrac: number;
  intensity: number;
  phase: number;
}

/**
 * v138 Instant-On Zero-Lag Procedural Charcoal Fire
 * - Replaces heavy WebGL GLSL shader (eliminates 2-3s mobile compile delay & lag!)
 * - Renders Frame 1 SYNCHRONOUSLY at 0ms — zero waiting after page refresh
 * - 3 depth-layered organic curling flame tongues with dark gaps between flames
 *   (NO flat horizontal rainbow stripe!)
 * - Pulsing irregular live charcoal coal bed + additive rising glowing sparks
 */
export default function HeroFireBase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    let disposed = false;
    let rafId = 0;
    let isVisible = true;
    let isTabActive = document.visibilityState === "visible";

    let cssW = 1;
    let cssH = 1;
    let isMobile = window.innerWidth < 768;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width));
      cssH = Math.max(1, Math.round(rect.height));
      isMobile = window.innerWidth < 768;
      // Crisp native resolution without killing mobile GPU
      const dpr = isMobile ? 1.0 : Math.min(window.devicePixelRatio || 1, 1.5);
      const cw = Math.max(1, Math.round(cssW * dpr));
      const ch = Math.max(1, Math.round(cssH * dpr));
      if (canvas.width !== cw || canvas.height !== ch) {
        canvas.width = cw;
        canvas.height = ch;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();

    // Seed organic flame tongues spaced naturally across the full width
    const makeTongues = (count: number, layer: 0 | 1 | 2): FlameTongue[] => {
      const list: FlameTongue[] = [];
      for (let i = 0; i < count; i++) {
        const baseX = (i + 0.5) / count;
        const jitter = (Math.random() - 0.5) * (0.7 / count);
        const hBase = layer === 0 ? 0.55 : layer === 1 ? 0.48 : 0.34;
        const hVar = layer === 0 ? 0.40 : layer === 1 ? 0.42 : 0.34;
        list.push({
          xFrac: Math.max(0.0, Math.min(1.0, baseX + jitter)),
          width:
            layer === 0
              ? 24 + Math.random() * 24
              : layer === 1
              ? 16 + Math.random() * 18
              : 9 + Math.random() * 11,
          heightFrac: hBase + Math.random() * hVar,
          speed: 2.2 + Math.random() * 2.8 + layer * 0.7,
          phase: Math.random() * Math.PI * 2,
          swayAmp: 6 + Math.random() * 12,
          layer,
        });
      }
      return list;
    };

    const backCount = isMobile ? 18 : 42;
    const midCount = isMobile ? 22 : 52;
    const frontCount = isMobile ? 18 : 44;
    const tongues: FlameTongue[] = [
      ...makeTongues(backCount, 0),
      ...makeTongues(midCount, 1),
      ...makeTongues(frontCount, 2),
    ];

    // Irregular pulsing charcoal coal clusters along the bottom
    const coalCount = isMobile ? 16 : 36;
    const coals: CoalCluster[] = Array.from({ length: coalCount }, (_, i) => ({
      xFrac: (i + 0.3 + Math.random() * 0.4) / coalCount,
      wFrac: (0.04 + Math.random() * 0.045) * (isMobile ? 1.8 : 1.0),
      intensity: 0.45 + Math.random() * 0.55,
      phase: Math.random() * Math.PI * 2,
    }));

    const sparkCount = isMobile ? 20 : 40;
    const spawnSpark = (randomY = false): EmberSpark => ({
      x: Math.random() * cssW,
      y: randomY ? Math.random() * cssH : cssH * (0.72 + Math.random() * 0.28),
      vx: (Math.random() - 0.5) * 20,
      vy: -(24 + Math.random() * 48),
      size: 0.9 + Math.random() * 1.6,
      life: randomY ? Math.random() * 1.8 : 0,
      maxLife: 1.1 + Math.random() * 1.7,
      phase: Math.random() * Math.PI * 2,
      hot: Math.random() > 0.42,
    });
    const sparks: EmberSpark[] = Array.from({ length: sparkCount }, () =>
      spawnSpark(true)
    );

    // Draw one organic curling flame tongue with real Bezier taper & vertical blackbody gradient
    const drawTongue = (f: FlameTongue, t: number) => {
      const cx = f.xFrac * cssW;
      const pulse =
        0.74 +
        0.26 *
          Math.sin(t * f.speed + f.phase) *
          (0.65 + 0.35 * Math.cos(t * f.speed * 1.73 + f.phase * 1.3));
      const h = cssH * f.heightFrac * pulse;
      if (h < 10) return;

      const baseY = cssH + 6;
      const tipY = baseY - h;
      const sway1 = Math.sin(t * f.speed * 0.72 + f.phase) * f.swayAmp;
      const sway2 = Math.cos(t * f.speed * 1.18 + f.phase * 2.1) * (f.swayAmp * 0.65);
      const tipX = cx + sway1 + sway2 * 0.45;
      const hw = f.width * (0.85 + 0.22 * pulse);

      ctx.beginPath();
      ctx.moveTo(cx - hw, baseY);
      ctx.bezierCurveTo(
        cx - hw * 0.92,
        baseY - h * 0.38,
        tipX - hw * 0.36 + sway2 * 0.35,
        baseY - h * 0.74,
        tipX,
        tipY
      );
      ctx.bezierCurveTo(
        tipX + hw * 0.36 + sway2 * 0.25,
        baseY - h * 0.72,
        cx + hw * 0.92,
        baseY - h * 0.36,
        cx + hw,
        baseY
      );
      ctx.closePath();

      const grad = ctx.createLinearGradient(cx, baseY, tipX, tipY);
      if (f.layer === 0) {
        grad.addColorStop(0.0, "rgba(185, 28, 4, 0.55)");
        grad.addColorStop(0.42, "rgba(230, 72, 8, 0.38)");
        grad.addColorStop(0.78, "rgba(210, 48, 6, 0.14)");
        grad.addColorStop(1.0, "rgba(120, 14, 2, 0)");
      } else if (f.layer === 1) {
        grad.addColorStop(0.0, "rgba(245, 76, 8, 0.68)");
        grad.addColorStop(0.36, "rgba(255, 136, 18, 0.54)");
        grad.addColorStop(0.72, "rgba(255, 92, 12, 0.22)");
        grad.addColorStop(1.0, "rgba(200, 32, 4, 0)");
      } else {
        grad.addColorStop(0.0, "rgba(255, 186, 62, 0.72)");
        grad.addColorStop(0.32, "rgba(255, 224, 128, 0.58)");
        grad.addColorStop(0.68, "rgba(255, 146, 26, 0.24)");
        grad.addColorStop(1.0, "rgba(255, 74, 8, 0)");
      }
      ctx.fillStyle = grad;
      ctx.fill();
    };

    const startTime = performance.now();
    let prevNow = startTime;
    let lastDraw = 0;
    const minFrameMs = isMobile ? 28 : 16;

    const render = (now: number, force = false) => {
      const dt = Math.min(0.06, Math.max(0.001, (now - prevNow) * 0.001));
      if (!force && now - lastDraw < minFrameMs) return;
      prevNow = now;
      lastDraw = now;
      const t = (now - startTime) * 0.001;

      ctx.clearRect(0, 0, cssW, cssH);
      ctx.globalCompositeOperation = "lighter";

      // 1. Irregular pulsing charcoal ember bed (no flat straight bar!)
      for (let i = 0; i < coals.length; i++) {
        const c = coals[i];
        const pulse = 0.65 + 0.35 * Math.sin(t * 2.8 + c.phase);
        const rx = cssW * c.wFrac;
        const ry = 18 + pulse * 14;
        const x = c.xFrac * cssW;
        const y = cssH + 2;
        const g = ctx.createRadialGradient(x, y, 0, x, y, Math.max(rx, ry));
        g.addColorStop(0, `rgba(255, 118, 22, ${0.42 * c.intensity * pulse})`);
        g.addColorStop(0.45, `rgba(198, 42, 6, ${0.22 * c.intensity * pulse})`);
        g.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // 2. Three depth-layered curling flame tongues
      for (let i = 0; i < tongues.length; i++) {
        drawTongue(tongues[i], t);
      }

      // 3. Rising glowing sparks & embers
      for (let i = 0; i < sparks.length; i++) {
        const p = sparks[i];
        if (!force) p.life += dt;
        if (p.life >= p.maxLife || p.y < -6) {
          sparks[i] = spawnSpark(false);
          continue;
        }
        if (!force) {
          p.x += (p.vx + Math.sin(t * 3.4 + p.phase) * 20) * dt;
          p.y += p.vy * dt;
        }
        const norm = p.life / p.maxLife;
        const fadeIn = Math.min(1, norm * 4.5);
        const fadeOut = Math.max(0, 1 - Math.pow(norm, 1.55));
        const flicker = 0.72 + 0.28 * Math.sin(t * 16 + p.phase * 4);
        const alpha = fadeIn * fadeOut * flicker;
        const r = p.size * (1 - norm * 0.42);

        const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.6);
        if (p.hot) {
          g.addColorStop(0, `rgba(255, 245, 200, ${alpha})`);
          g.addColorStop(0.32, `rgba(255, 162, 42, ${alpha * 0.62})`);
          g.addColorStop(1, "rgba(255, 76, 8, 0)");
        } else {
          g.addColorStop(0, `rgba(255, 188, 84, ${alpha})`);
          g.addColorStop(0.38, `rgba(235, 86, 14, ${alpha * 0.50})`);
          g.addColorStop(1, "rgba(160, 28, 4, 0)");
        }
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r * 3.6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalCompositeOperation = "source-over";
    };

    // Draw Frame 1 SYNCHRONOUSLY at 0ms so there is ZERO wait on refresh!
    render(startTime, true);

    const loop = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(loop);
      if (!isVisible || !isTabActive) return;
      render(now, false);
    };
    rafId = requestAnimationFrame(loop);

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.02 }
          )
        : null;
    observer?.observe(container);

    const onVisibility = () => {
      isTabActive = document.visibilityState === "visible";
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("resize", resize);

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      observer?.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-28 sm:h-28 lg:h-[132px] bg-transparent overflow-hidden pointer-events-none select-none z-10"
    >
      {/* Subtle deep-ember ambient backing (zero flat orange/yellow stripe!) */}
      <div
        className="absolute inset-x-0 bottom-0 h-full opacity-70"
        style={{
          background:
            "radial-gradient(ellipse 95% 58% at 50% 100%, rgba(210,58,8,0.28) 0%, rgba(120,22,4,0.12) 48%, transparent 82%)",
        }}
      />

      {/* Instant-0ms procedural multi-layer curling flame & spark canvas */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          WebkitMaskImage:
            "linear-gradient(to top, transparent 0%, #000 10%, #000 84%, transparent 100%)",
          maskImage:
            "linear-gradient(to top, transparent 0%, #000 10%, #000 84%, transparent 100%)",
        }}
      />

      {/* Seamless dark melt into #0a0a0b so there is ZERO harsh horizontal edge */}
      <div
        className="absolute inset-x-0 bottom-0 h-8 sm:h-10 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top, #0a0a0b 0%, rgba(10,10,11,0.52) 40%, transparent 100%)",
        }}
      />
    </div>
  );
}
