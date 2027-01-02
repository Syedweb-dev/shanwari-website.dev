"use client";

import { useEffect, useRef } from "react";

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

// Photorealistic multi-layer domain-warped charcoal fire shader
// Combines: back volumetric ember sheet, mid turbulent flames, front incandescent tongues,
// glowing coal bed, subtle smoke haze, and photographic blackbody bloom.
const FRAG_SRC = `
  precision mediump float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_res;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.345);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i + vec2(0.0, 0.0)), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  // 5-octave rotated FBM for natural non-grid turbulence
  const mat2 ROT = mat2(0.80, 0.60, -0.60, 0.80);
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = ROT * p * 2.04 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // Blackbody-inspired color ramp (deep ember -> molten orange -> gold -> hot white-yellow)
  vec3 blackbody(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.06, 0.006, 0.002);
    vec3 c1 = vec3(0.55, 0.05, 0.005);
    vec3 c2 = vec3(0.95, 0.24, 0.015);
    vec3 c3 = vec3(1.00, 0.58, 0.07);
    vec3 c4 = vec3(1.00, 0.86, 0.42);
    vec3 c5 = vec3(1.00, 0.97, 0.84);

    vec3 col = mix(c0, c1, smoothstep(0.00, 0.22, t));
    col = mix(col, c2, smoothstep(0.20, 0.45, t));
    col = mix(col, c3, smoothstep(0.42, 0.68, t));
    col = mix(col, c4, smoothstep(0.65, 0.88, t));
    col = mix(col, c5, smoothstep(0.85, 1.00, t));
    return col;
  }

  // Single curling, domain-warped flame sheet
  float flameLayer(vec2 uv, float aspect, float t, float scaleX, float scaleY, float speed, float seed, float heightBias, float sharpness) {
    vec2 p = vec2(uv.x * aspect * scaleX + seed * 7.3, uv.y * scaleY - t * speed);

    // First warp stage (slow rising convective curl)
    vec2 warp1 = vec2(
      fbm(p * 1.15 + vec2(0.0, -t * 0.45 + seed)),
      fbm(p * 1.25 + vec2(5.2, -t * 0.35 - seed))
    ) - 0.5;

    // Second warp stage (fine licking tongue pinch)
    vec2 p2 = p + warp1 * vec2(1.45, 0.95);
    float n = fbm(p2 * vec2(1.8, 1.35) + vec2(0.0, -t * speed * 0.55));
    float detail = fbm(p2 * vec2(3.6, 2.8) + vec2(warp1.x * 2.2, -t * speed * 0.9));

    // Taper flame body smoothly upward so tips pinch into organic curls
    float vertical = 1.0 - pow(clamp(uv.y, 0.0, 1.0), heightBias);
    // Natural base flicker wave across width
    float wave = 0.86 + 0.14 * sin(uv.x * aspect * 2.4 + t * 1.9 + seed * 3.1)
                      + 0.10 * sin(uv.x * aspect * 5.7 - t * 2.7 + seed * 1.7);

    float raw = vertical * wave * 1.28 + (n * 0.68 + detail * 0.32 - 0.48) * (0.65 + 0.65 * uv.y);
    float shaped = smoothstep(0.18, 0.98, raw);
    return pow(clamp(shaped, 0.0, 1.0), sharpness);
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = clamp(u_res.x / max(u_res.y, 1.0), 3.0, 15.0);
    float t = u_time;

    // Subtle organic edge softening at bottom
    float bottomSoft = smoothstep(0.0, 0.14, uv.y);
    float topFade = 1.0 - smoothstep(0.66, 1.0, uv.y);

    // 3 Depth-Layered Flame Sheets
    float backFlame  = flameLayer(uv, aspect, t, 1.05, 1.75, 1.15, 1.0, 0.78, 1.45);
    float midFlame   = flameLayer(uv, aspect, t, 1.55, 2.25, 1.65, 3.7, 0.95, 1.70);
    float frontFlame = flameLayer(uv, aspect, t, 2.35, 2.95, 2.25, 8.2, 1.22, 2.15);

    // Glowing live charcoal ember bed along the very bottom
    float coalNoise = fbm(vec2(uv.x * aspect * 5.2, t * 0.28));
    float coalPulse = 0.78 + 0.22 * sin(t * 3.4 + uv.x * aspect * 6.5 + coalNoise * 4.0);
    float coalBed = pow(1.0 - clamp(uv.y, 0.0, 1.0), 6.5) * (0.55 + 0.75 * coalNoise) * coalPulse;

    // Combine flame energy with depth weighting
    float combined = backFlame * 0.50 + midFlame * 0.78 + frontFlame * 0.95;
    float heat = clamp(combined * 0.78 + coalBed * 0.65, 0.0, 1.2);

    // Photographic blackbody color per layer (gives real translucent depth!)
    vec3 colBack  = blackbody(backFlame * 0.52) * backFlame * 0.85;
    vec3 colMid   = blackbody(midFlame * 0.78 + 0.08) * midFlame * 1.10;
    vec3 colFront = blackbody(frontFlame * 1.02 + 0.14) * frontFlame * 1.32;
    vec3 colCoal  = mix(vec3(0.45, 0.04, 0.005), vec3(1.0, 0.42, 0.06), smoothstep(0.25, 0.85, coalNoise)) * coalBed * 1.25;

    // Optical bloom halo (wide soft incandescent scatter)
    float bloomMask = pow(clamp(backFlame * 0.6 + midFlame * 0.5 + (1.0 - uv.y) * 0.42, 0.0, 1.0), 1.6);
    vec3 bloomCol = vec3(1.0, 0.36, 0.05) * bloomMask * 0.34;
    // Hot core bloom near base
    float coreBloom = pow(1.0 - uv.y, 3.2) * (0.5 + 0.5 * midFlame);
    bloomCol += vec3(1.0, 0.64, 0.16) * coreBloom * 0.22;

    // Subtle dark translucent soot/smoke wisps above flame tips
    float smokeNoise = fbm(vec2(uv.x * aspect * 1.8 + sin(t * 0.3 + uv.y * 3.0) * 0.25, uv.y * 2.4 - t * 0.65));
    float smokeMask = smoothstep(0.32, 0.88, uv.y) * (1.0 - smoothstep(0.84, 1.0, uv.y)) * smoothstep(0.42, 0.78, smokeNoise) * 0.22;

    // Additive light accumulation + slight filmic tone curve so highlights stay rich and never clip flat
    vec3 fireCol = colBack + colMid + colFront + colCoal + bloomCol;
    fireCol = fireCol / (1.0 + fireCol * 0.42); // gentle Reinhard shoulder
    fireCol = mix(fireCol, vec3(0.08, 0.05, 0.04), smokeMask);

    float alpha = clamp((heat * 0.92 + bloomMask * 0.35 + coalBed * 0.75 + smokeMask * 0.65) * bottomSoft * topFade, 0.0, 0.96);
    gl_FragColor = vec4(fireCol * alpha, alpha);
  }
`;

interface EmberParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  phase: number;
  hue: number;
}

export default function HeroFireBase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const glCanvasRef = useRef<HTMLCanvasElement>(null);
  const sparksCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const glCanvas = glCanvasRef.current;
    const sparksCanvas = sparksCanvasRef.current;
    if (!container || !glCanvas || !sparksCanvas) return;

    const isMobile = window.innerWidth < 768;

    // ─── WebGL Volumetric Multi-Layer Fire ───────────────────────────────────
    const gl = glCanvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });

    // ─── 2D Optical Sparks & Embers Particle Layer ───────────────────────────
    const sctx = sparksCanvas.getContext("2d");

    let rafId = 0;
    let disposed = false;
    let isVisible = true;
    let isTabActive = document.visibilityState === "visible";
    const startTime = performance.now();
    const minFrameMs = isMobile ? 42 : 24;
    let lastDraw = 0;

    let cssW = 1;
    let cssH = 1;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width));
      cssH = Math.max(1, Math.round(rect.height));

      // Keep crisp 1.0x ratio for smooth mobile performance & zero tearing
      if (gl && (glCanvas.width !== cssW || glCanvas.height !== cssH)) {
        glCanvas.width = cssW;
        glCanvas.height = cssH;
        gl.viewport(0, 0, cssW, cssH);
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.0);
      const sw = Math.max(1, Math.round(cssW * dpr));
      const sh = Math.max(1, Math.round(cssH * dpr));
      if (sparksCanvas.width !== sw || sparksCanvas.height !== sh) {
        sparksCanvas.width = sw;
        sparksCanvas.height = sh;
        if (sctx) sctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();

    // Seed rising sparks/embers
    const SPARK_COUNT = isMobile ? 28 : 48;
    const spawnSpark = (randomY = false): EmberParticle => ({
      x: Math.random() * cssW,
      y: randomY ? Math.random() * cssH : cssH + Math.random() * 14,
      vx: (Math.random() - 0.5) * 18,
      vy: -(24 + Math.random() * 48),
      size: 0.9 + Math.random() * 1.9,
      life: randomY ? Math.random() * 2.2 : 0,
      maxLife: 1.4 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
      hue: Math.random(), // 0 = red-orange, 1 = bright gold-white
    });
    const sparks: EmberParticle[] = Array.from({ length: SPARK_COUNT }, () =>
      spawnSpark(true)
    );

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

    let timeLoc: WebGLUniformLocation | null = null;
    let resLoc: WebGLUniformLocation | null = null;

    if (gl) {
      const compile = (type: number, src: string) => {
        const s = gl.createShader(type);
        if (!s) return null;
        gl.shaderSource(s, src);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
          gl.deleteShader(s);
          return null;
        }
        return s;
      };

      const vs = compile(gl.VERTEX_SHADER, VERT_SRC);
      const fs = compile(gl.FRAGMENT_SHADER, FRAG_SRC);
      const prog = gl.createProgram();
      if (vs && fs && prog) {
        gl.attachShader(prog, vs);
        gl.attachShader(prog, fs);
        gl.linkProgram(prog);
        if (gl.getProgramParameter(prog, gl.LINK_STATUS)) {
          gl.useProgram(prog);
          const buf = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, buf);
          gl.bufferData(
            gl.ARRAY_BUFFER,
            new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
            gl.STATIC_DRAW
          );
          const posLoc = gl.getAttribLocation(prog, "a_pos");
          gl.enableVertexAttribArray(posLoc);
          gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);
          timeLoc = gl.getUniformLocation(prog, "u_time");
          resLoc = gl.getUniformLocation(prog, "u_res");
        }
      }
    }

    let prevNow = performance.now();

    const drawFrame = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(drawFrame);
      if (!isVisible || !isTabActive || now - lastDraw < minFrameMs) return;

      const dt = Math.min(0.08, Math.max(0.001, (now - prevNow) * 0.001));
      prevNow = now;
      lastDraw = now;
      const t = (now - startTime) * 0.001;

      // 1. Render WebGL multi-layer volumetric flames
      if (gl && timeLoc && resLoc) {
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.uniform1f(timeLoc, t);
        gl.uniform2f(resLoc, glCanvas.width, glCanvas.height);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      }

      // 2. Render rising glowing sparks & drifting embers with additive bloom
      if (sctx) {
        sctx.clearRect(0, 0, cssW, cssH);
        sctx.globalCompositeOperation = "lighter";

        for (let i = 0; i < sparks.length; i++) {
          const p = sparks[i];
          p.life += dt;
          if (p.life >= p.maxLife || p.y < -8) {
            sparks[i] = spawnSpark(false);
            continue;
          }

          // Sinuous turbulent upward drift
          p.x += (p.vx + Math.sin(t * 3.2 + p.phase) * 22) * dt;
          p.y += p.vy * dt;

          const norm = p.life / p.maxLife;
          const fadeIn = Math.min(1, norm * 4.5);
          const fadeOut = Math.max(0, 1 - Math.pow(norm, 1.55));
          const flicker = 0.72 + 0.28 * Math.sin(t * 16 + p.phase * 4);
          const alpha = fadeIn * fadeOut * flicker;
          const r = p.size * (1 - norm * 0.45);

          // Outer soft bloom halo
          const grad = sctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 4.2);
          if (p.hue > 0.65) {
            grad.addColorStop(0, `rgba(255, 240, 185, ${alpha})`);
            grad.addColorStop(0.28, `rgba(255, 168, 45, ${alpha * 0.62})`);
            grad.addColorStop(1, "rgba(255, 90, 12, 0)");
          } else {
            grad.addColorStop(0, `rgba(255, 195, 95, ${alpha})`);
            grad.addColorStop(0.32, `rgba(245, 102, 18, ${alpha * 0.55})`);
            grad.addColorStop(1, "rgba(180, 35, 5, 0)");
          }

          sctx.fillStyle = grad;
          sctx.beginPath();
          sctx.arc(p.x, p.y, r * 4.2, 0, Math.PI * 2);
          sctx.fill();

          // Tiny incandescent core dot
          sctx.fillStyle = `rgba(255, 248, 220, ${alpha * 0.9})`;
          sctx.beginPath();
          sctx.arc(p.x, p.y, Math.max(0.4, r * 0.55), 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.globalCompositeOperation = "source-over";
      }
    };

    rafId = requestAnimationFrame(drawFrame);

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
      className="relative w-full h-24 sm:h-28 lg:h-[132px] bg-transparent overflow-hidden pointer-events-none select-none z-10"
    >
      {/* Layer 1: Instant-on 0ms CSS glowing ember bed (visible before WebGL initializes) */}
      <div
        className="absolute inset-x-0 bottom-0 h-full opacity-95"
        style={{
          background:
            "linear-gradient(to top, rgba(10,10,11,0.92) 0%, rgba(205,58,10,0.52) 22%, rgba(255,126,24,0.32) 48%, rgba(255,168,54,0.10) 74%, transparent 100%)",
        }}
      />

      {/* Layer 2: Wide ambient optical heat bloom bleeding softly into the hero image */}
      <div
        className="absolute inset-x-0 bottom-0 h-full mix-blend-screen opacity-80"
        style={{
          background:
            "radial-gradient(ellipse 88% 72% at 50% 100%, rgba(255,122,22,0.52) 0%, rgba(215,58,10,0.26) 46%, transparent 82%)",
          filter: "blur(16px)",
        }}
      />

      {/* Layer 3: Multi-layer domain-warped WebGL volumetric procedural fire */}
      <canvas
        ref={glCanvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          filter: "contrast(1.10) saturate(1.18)",
          WebkitMaskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 66%, transparent 100%)",
          maskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 66%, transparent 100%)",
        }}
      />

      {/* Layer 4: Secondary soft optical bloom glow over the flame core */}
      <div
        className="absolute inset-x-0 bottom-0 h-14 sm:h-16 lg:h-20 mix-blend-screen opacity-65"
        style={{
          background:
            "linear-gradient(to top, rgba(255,148,42,0.52) 0%, rgba(235,76,12,0.26) 50%, transparent 100%)",
          filter: "blur(14px)",
        }}
      />

      {/* Layer 5: Live rising glowing sparks & drifting embers */}
      <canvas
        ref={sparksCanvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          WebkitMaskImage:
            "linear-gradient(to top, transparent 0%, #000 10%, #000 84%, transparent 100%)",
          maskImage:
            "linear-gradient(to top, transparent 0%, #000 10%, #000 84%, transparent 100%)",
        }}
      />

      {/* Layer 6: Soft seamless bottom melt into #0a0a0b so there is ZERO harsh white cutoff */}
      <div
        className="absolute inset-x-0 bottom-0 h-10 sm:h-12 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top, #0a0a0b 0%, rgba(10,10,11,0.55) 36%, transparent 100%)",
        }}
      />
    </div>
  );
}
