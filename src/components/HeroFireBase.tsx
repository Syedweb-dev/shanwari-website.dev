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

// Full lush desktop charcoal fire shader (3 depth-layered curling flames + coal bed + bloom)
const FRAG_SRC_DESKTOP = `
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

  float flameLayer(vec2 uv, float aspect, float t, float scaleX, float scaleY, float speed, float seed, float heightBias, float sharpness) {
    vec2 p = vec2(uv.x * aspect * scaleX + seed * 7.3, uv.y * scaleY - t * speed);
    vec2 warp1 = vec2(
      fbm(p * 1.15 + vec2(0.0, -t * 0.45 + seed)),
      fbm(p * 1.25 + vec2(5.2, -t * 0.35 - seed))
    ) - 0.5;
    vec2 p2 = p + warp1 * vec2(1.45, 0.95);
    float n = fbm(p2 * vec2(1.8, 1.35) + vec2(0.0, -t * speed * 0.55));
    float detail = fbm(p2 * vec2(3.6, 2.8) + vec2(warp1.x * 2.2, -t * speed * 0.9));
    float vertical = 1.0 - pow(clamp(uv.y, 0.0, 1.0), heightBias);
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

    float bottomSoft = smoothstep(0.0, 0.14, uv.y);
    float topFade = 1.0 - smoothstep(0.66, 1.0, uv.y);

    float backFlame  = flameLayer(uv, aspect, t, 1.05, 1.75, 1.15, 1.0, 0.78, 1.45);
    float midFlame   = flameLayer(uv, aspect, t, 1.55, 2.25, 1.65, 3.7, 0.95, 1.70);
    float frontFlame = flameLayer(uv, aspect, t, 2.35, 2.95, 2.25, 8.2, 1.22, 2.15);

    float coalNoise = fbm(vec2(uv.x * aspect * 5.2, t * 0.28));
    float coalPulse = 0.78 + 0.22 * sin(t * 3.4 + uv.x * aspect * 6.5 + coalNoise * 4.0);
    float coalBed = pow(1.0 - clamp(uv.y, 0.0, 1.0), 6.5) * (0.55 + 0.75 * coalNoise) * coalPulse;

    float combined = backFlame * 0.50 + midFlame * 0.78 + frontFlame * 0.95;
    float heat = clamp(combined * 0.78 + coalBed * 0.65, 0.0, 1.2);

    vec3 colBack  = blackbody(backFlame * 0.52) * backFlame * 0.85;
    vec3 colMid   = blackbody(midFlame * 0.78 + 0.08) * midFlame * 1.10;
    vec3 colFront = blackbody(frontFlame * 1.02 + 0.14) * frontFlame * 1.32;
    vec3 colCoal  = mix(vec3(0.45, 0.04, 0.005), vec3(1.0, 0.42, 0.06), smoothstep(0.25, 0.85, coalNoise)) * coalBed * 1.25;

    float bloomMask = pow(clamp(backFlame * 0.6 + midFlame * 0.5 + (1.0 - uv.y) * 0.42, 0.0, 1.0), 1.6);
    vec3 bloomCol = vec3(1.0, 0.36, 0.05) * bloomMask * 0.34;
    float coreBloom = pow(1.0 - uv.y, 3.2) * (0.5 + 0.5 * midFlame);
    bloomCol += vec3(1.0, 0.64, 0.16) * coreBloom * 0.22;

    float smokeNoise = fbm(vec2(uv.x * aspect * 1.8 + sin(t * 0.3 + uv.y * 3.0) * 0.25, uv.y * 2.4 - t * 0.65));
    float smokeMask = smoothstep(0.32, 0.88, uv.y) * (1.0 - smoothstep(0.84, 1.0, uv.y)) * smoothstep(0.42, 0.78, smokeNoise) * 0.22;

    vec3 fireCol = colBack + colMid + colFront + colCoal + bloomCol;
    fireCol = fireCol / (1.0 + fireCol * 0.42);
    fireCol = mix(fireCol, vec3(0.08, 0.05, 0.04), smokeMask);

    float alpha = clamp((heat * 0.92 + bloomMask * 0.35 + coalBed * 0.75 + smokeMask * 0.65) * bottomSoft * topFade, 0.0, 0.96);
    gl_FragColor = vec4(fireCol * alpha, alpha);
  }
`;

// Fast mobile procedural fire shader (~6x lighter on mobile GPUs, crisp flame curls + rich bloom)
const FRAG_SRC_MOBILE = `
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

  const mat2 ROT = mat2(0.80, 0.60, -0.60, 0.80);
  float fbm3(vec2 p) {
    float v = 0.0;
    float a = 0.55;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p = ROT * p * 2.05 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  vec3 blackbody(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c1 = vec3(0.58, 0.06, 0.008);
    vec3 c2 = vec3(0.98, 0.28, 0.02);
    vec3 c3 = vec3(1.00, 0.62, 0.09);
    vec3 c4 = vec3(1.00, 0.90, 0.52);
    vec3 col = mix(c1, c2, smoothstep(0.0, 0.36, t));
    col = mix(col, c3, smoothstep(0.32, 0.70, t));
    col = mix(col, c4, smoothstep(0.66, 1.00, t));
    return col;
  }

  float flameFast(vec2 uv, float aspect, float t, float sx, float sy, float spd, float seed, float hb) {
    vec2 p = vec2(uv.x * aspect * sx + seed * 5.3, uv.y * sy - t * spd);
    float w = fbm3(p * 1.15 + vec2(0.0, -t * 0.4 + seed)) - 0.5;
    float n = fbm3(p * vec2(1.9, 1.4) + vec2(w * 1.5, -t * spd * 0.55));
    float vert = 1.0 - pow(clamp(uv.y, 0.0, 1.0), hb);
    float wave = 0.88 + 0.12 * sin(uv.x * aspect * 3.0 + t * 2.1 + seed);
    return clamp(smoothstep(0.16, 0.96, vert * wave * 1.32 + (n - 0.44) * (0.62 + 0.6 * uv.y)), 0.0, 1.0);
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = clamp(u_res.x / max(u_res.y, 1.0), 2.5, 9.0);
    float t = u_time;

    float bottomSoft = smoothstep(0.0, 0.13, uv.y);
    float topFade = 1.0 - smoothstep(0.68, 1.0, uv.y);

    float f1 = flameFast(uv, aspect, t, 1.25, 1.85, 1.45, 1.4, 0.86);
    float f2 = flameFast(uv, aspect, t, 2.15, 2.65, 2.15, 6.2, 1.16);
    float coal = pow(1.0 - uv.y, 4.5) * (0.68 + 0.32 * sin(t * 3.2 + uv.x * aspect * 5.2));

    float energy = clamp(f1 * 0.72 + f2 * 0.95 + coal * 0.62, 0.0, 1.2);
    vec3 col = blackbody(f1 * 0.72) * f1 * 0.95
             + blackbody(f2 * 1.05 + 0.08) * f2 * 1.28
             + vec3(1.0, 0.38, 0.04) * coal * 0.82;
    col = col / (1.0 + col * 0.38);

    float alpha = clamp((energy * 0.95 + coal * 0.45) * bottomSoft * topFade, 0.0, 0.97);
    gl_FragColor = vec4(col * alpha, alpha);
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

    let disposed = false;
    let rafId = 0;
    let initTimer: ReturnType<typeof setTimeout> | null = null;
    let cleanupListeners: (() => void) | null = null;

    // Defer WebGL shader compile until after the hero image paints at 0ms
    const bootEngine = () => {
      if (disposed) return;

      const isMobile = window.innerWidth < 768;
      const gl = glCanvas.getContext("webgl", {
        alpha: true,
        premultipliedAlpha: true,
        antialias: false,
        depth: false,
        stencil: false,
        powerPreference: "low-power",
        preserveDrawingBuffer: false,
      });
      const sctx = sparksCanvas.getContext("2d");

      let isVisible = true;
      let isTabActive = document.visibilityState === "visible";
      const startTime = performance.now();
      const minFrameMs = isMobile ? 33 : 22;
      let lastDraw = 0;
      let cssW = 1;
      let cssH = 1;

      const resize = () => {
        const rect = container.getBoundingClientRect();
        cssW = Math.max(1, Math.round(rect.width));
        cssH = Math.max(1, Math.round(rect.height));

        const glScale = isMobile ? 0.8 : 1.0;
        const gw = Math.max(1, Math.round(cssW * glScale));
        const gh = Math.max(1, Math.round(cssH * glScale));
        if (gl && (glCanvas.width !== gw || glCanvas.height !== gh)) {
          glCanvas.width = gw;
          glCanvas.height = gh;
          gl.viewport(0, 0, gw, gh);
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

      const SPARK_COUNT = isMobile ? 22 : 44;
      const spawnSpark = (randomY = false): EmberParticle => ({
        x: Math.random() * cssW,
        y: randomY ? Math.random() * cssH : cssH + Math.random() * 12,
        vx: (Math.random() - 0.5) * 18,
        vy: -(24 + Math.random() * 44),
        size: 0.9 + Math.random() * 1.8,
        life: randomY ? Math.random() * 2.1 : 0,
        maxLife: 1.3 + Math.random() * 1.9,
        phase: Math.random() * Math.PI * 2,
        hue: Math.random(),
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
        const fs = compile(
          gl.FRAGMENT_SHADER,
          isMobile ? FRAG_SRC_MOBILE : FRAG_SRC_DESKTOP
        );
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

        if (gl && timeLoc && resLoc) {
          gl.clearColor(0, 0, 0, 0);
          gl.clear(gl.COLOR_BUFFER_BIT);
          gl.uniform1f(timeLoc, t);
          gl.uniform2f(resLoc, glCanvas.width, glCanvas.height);
          gl.drawArrays(gl.TRIANGLES, 0, 6);
        }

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
            p.x += (p.vx + Math.sin(t * 3.2 + p.phase) * 20) * dt;
            p.y += p.vy * dt;

            const norm = p.life / p.maxLife;
            const fadeIn = Math.min(1, norm * 4.5);
            const fadeOut = Math.max(0, 1 - Math.pow(norm, 1.55));
            const flicker = 0.74 + 0.26 * Math.sin(t * 15 + p.phase * 4);
            const alpha = fadeIn * fadeOut * flicker;
            const r = p.size * (1 - norm * 0.42);

            const grad = sctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.8);
            if (p.hue > 0.62) {
              grad.addColorStop(0, `rgba(255, 240, 185, ${alpha})`);
              grad.addColorStop(0.3, `rgba(255, 168, 45, ${alpha * 0.62})`);
              grad.addColorStop(1, "rgba(255, 90, 12, 0)");
            } else {
              grad.addColorStop(0, `rgba(255, 195, 95, ${alpha})`);
              grad.addColorStop(0.32, `rgba(245, 102, 18, ${alpha * 0.55})`);
              grad.addColorStop(1, "rgba(180, 35, 5, 0)");
            }
            sctx.fillStyle = grad;
            sctx.beginPath();
            sctx.arc(p.x, p.y, r * 3.8, 0, Math.PI * 2);
            sctx.fill();

            sctx.fillStyle = `rgba(255, 248, 220, ${alpha * 0.9})`;
            sctx.beginPath();
            sctx.arc(p.x, p.y, Math.max(0.4, r * 0.55), 0, Math.PI * 2);
            sctx.fill();
          }
          sctx.globalCompositeOperation = "source-over";
        }
      };

      rafId = requestAnimationFrame(drawFrame);

      cleanupListeners = () => {
        observer?.disconnect();
        document.removeEventListener("visibilitychange", onVisibility);
        window.removeEventListener("resize", resize);
      };
    };

    const bootRaf = requestAnimationFrame(() => {
      initTimer = setTimeout(bootEngine, 0);
    });

    return () => {
      disposed = true;
      cancelAnimationFrame(bootRaf);
      if (initTimer) clearTimeout(initTimer);
      cancelAnimationFrame(rafId);
      cleanupListeners?.();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="relative w-full h-28 sm:h-28 lg:h-[132px] bg-transparent overflow-hidden pointer-events-none select-none z-10"
    >
      {/* Layer 1: Instant-on 0ms CSS glowing ember bed (zero GPU blur cost) */}
      <div
        className="absolute inset-x-0 bottom-0 h-full opacity-95"
        style={{
          background:
            "linear-gradient(to top, rgba(10,10,11,0.92) 0%, rgba(205,58,10,0.52) 22%, rgba(255,126,24,0.32) 48%, rgba(255,168,54,0.10) 74%, transparent 100%)",
        }}
      />

      {/* Layer 2: Wide zero-blur ambient optical heat bloom */}
      <div
        className="absolute inset-x-0 bottom-0 h-full mix-blend-screen opacity-80"
        style={{
          background:
            "radial-gradient(ellipse 92% 76% at 50% 100%, rgba(255,122,22,0.50) 0%, rgba(215,58,10,0.24) 48%, transparent 82%)",
        }}
      />

      {/* Layer 3: Multi-layer procedural WebGL fire (fast 3-octave shader on mobile, full 5-octave on desktop) */}
      <canvas
        ref={glCanvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          filter: "contrast(1.10) saturate(1.18)",
          WebkitMaskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 68%, transparent 100%)",
          maskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 68%, transparent 100%)",
        }}
      />

      {/* Layer 4: Live rising glowing sparks & drifting embers */}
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

      {/* Layer 5: Seamless bottom melt into #0a0a0b (zero harsh cutoff edge) */}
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
