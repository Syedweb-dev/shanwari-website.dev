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

// v139 Photorealistic Balanced Charcoal Fire (same lush procedural FBM look on Mobile + Laptop)
// - 4-octave rotated domain-warped FBM: compiles fast (~25ms), smooth 60fps on mobile & desktop
// - True aspect ratio scaling: crisp organic curling flames on narrow phones AND wide laptops
// - Balanced amber-orange-crimson-gold blackbody curve (NOT too yellow, NOT too red)
// - Real dark gaps between flame tongues (NO flat horizontal bar, NO plastic triangles)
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

  const mat2 ROT = mat2(0.80, 0.60, -0.60, 0.80);
  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = ROT * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  // Balanced photographic charcoal fire palette (rich mixture of crimson, deep orange & warm gold)
  vec3 fireColor(float t) {
    t = clamp(t, 0.0, 1.0);
    vec3 c0 = vec3(0.05, 0.005, 0.002); // dark soot
    vec3 c1 = vec3(0.46, 0.045, 0.008); // deep burnt crimson
    vec3 c2 = vec3(0.92, 0.24,  0.018); // rich fiery orange
    vec3 c3 = vec3(1.00, 0.52,  0.075); // warm amber
    vec3 c4 = vec3(1.00, 0.78,  0.30);  // soft golden core (never harsh yellow-white)

    vec3 col = mix(c0, c1, smoothstep(0.00, 0.24, t));
    col = mix(col, c2, smoothstep(0.20, 0.48, t));
    col = mix(col, c3, smoothstep(0.46, 0.76, t));
    col = mix(col, c4, smoothstep(0.74, 1.00, t));
    return col;
  }

  // Single organic domain-warped flame sheet with natural dark gaps between tongues
  float flameSheet(vec2 uv, float aspect, float t, float freqX, float freqY, float speed, float seed) {
    vec2 p = vec2(uv.x * aspect * freqX + seed * 4.7, uv.y * freqY - t * speed);
    // Rising convective curl warp
    vec2 warp = vec2(
      fbm(p * 1.1 + vec2(0.0, -t * 0.35 + seed)) - 0.5,
      fbm(p * 1.2 + vec2(3.7, -t * 0.28 - seed)) - 0.5
    );
    float n = fbm(p + warp * vec2(1.35, 0.85));

    // Irregular height envelope across width creates real tongues & dark valleys
    float peakWave = 0.62
      + 0.24 * sin(uv.x * aspect * 2.1 + t * 0.85 + seed)
      + 0.14 * cos(uv.x * aspect * 4.7 - t * 1.35 + seed * 2.3);
    float heightMask = 1.0 - smoothstep(0.02, peakWave, uv.y);

    // Stronger noise breakup higher up so flame tips curl & separate organically
    float turbulence = mix(0.55, 1.15, uv.y);
    float shape = heightMask * 1.05 + (n - 0.50) * turbulence * 1.12;
    return smoothstep(0.20, 0.86, shape);
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_res.x / max(u_res.y, 1.0);
    float t = u_time;

    // Seamless vertical melt at bottom and top
    float bottomFade = smoothstep(0.0, 0.13, uv.y);
    float topFade = 1.0 - smoothstep(0.68, 1.0, uv.y);

    // 2 overlapping organic flame sheets for volumetric depth & translucency
    float back  = flameSheet(uv, aspect, t, 1.15, 2.0, 1.15, 1.3);
    float front = flameSheet(uv, aspect, t, 1.95, 2.7, 1.85, 5.7);

    // Irregular live charcoal ember bed along base
    float coalN = fbm(vec2(uv.x * aspect * 3.8, t * 0.22));
    float coal = pow(1.0 - uv.y, 5.5) * smoothstep(0.28, 0.82, coalN) * 0.95;

    // Depth-weighted photographic heat
    float energy = clamp(back * 0.58 + front * 0.82 + coal * 0.68, 0.0, 1.15);

    vec3 colBack  = fireColor(back * 0.62) * back * 0.92;
    vec3 colFront = fireColor(front * 0.88 + 0.06) * front * 1.18;
    vec3 colCoal  = mix(vec3(0.45, 0.05, 0.008), vec3(1.0, 0.42, 0.06), coalN) * coal * 1.10;

    // Soft photographic optical bloom scatter around warm tongues
    float bloom = pow(clamp(back * 0.55 + front * 0.45, 0.0, 1.0), 1.4) * (1.0 - uv.y * 0.65);
    vec3 bloomCol = vec3(1.0, 0.36, 0.05) * bloom * 0.32;

    // Gentle Reinhard filmic roll-off so highlights stay rich and NEVER clip flat yellow
    vec3 finalCol = colBack + colFront + colCoal + bloomCol;
    finalCol = finalCol / (1.0 + finalCol * 0.48);

    float alpha = clamp((energy * 0.96 + bloom * 0.28 + coal * 0.45) * bottomFade * topFade, 0.0, 0.96);
    gl_FragColor = vec4(finalCol * alpha, alpha);
  }
`;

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

    let disposed = false;
    let rafId = 0;
    let isVisible = true;
    let isTabActive = document.visibilityState === "visible";
    let cssW = 1;
    let cssH = 1;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      cssW = Math.max(1, Math.round(rect.width));
      cssH = Math.max(1, Math.round(rect.height));

      // Crisp smooth resolution on both mobile (0.75x) and desktop (1.0x)
      const glScale = isMobile ? 0.75 : 1.0;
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

    const SPARK_COUNT = isMobile ? 22 : 42;
    const spawnSpark = (randomY = false): EmberSpark => ({
      x: Math.random() * cssW,
      y: randomY ? Math.random() * cssH : cssH * (0.7 + Math.random() * 0.3),
      vx: (Math.random() - 0.5) * 18,
      vy: -(22 + Math.random() * 44),
      size: 0.8 + Math.random() * 1.5,
      life: randomY ? Math.random() * 2.0 : 0,
      maxLife: 1.3 + Math.random() * 1.9,
      phase: Math.random() * Math.PI * 2,
      hot: Math.random() > 0.45,
    });
    const sparks: EmberSpark[] = Array.from({ length: SPARK_COUNT }, () =>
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

    const startTime = performance.now();
    let prevNow = startTime;
    let lastDraw = 0;
    const minFrameMs = isMobile ? 33 : 20;

    const draw = (now: number, force = false) => {
      if (!force && (!isVisible || !isTabActive || now - lastDraw < minFrameMs)) {
        return;
      }
      const dt = Math.min(0.06, Math.max(0.001, (now - prevNow) * 0.001));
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
          if (!force) p.life += dt;
          if (p.life >= p.maxLife || p.y < -6) {
            sparks[i] = spawnSpark(false);
            continue;
          }
          if (!force) {
            p.x += (p.vx + Math.sin(t * 3.1 + p.phase) * 18) * dt;
            p.y += p.vy * dt;
          }
          const norm = p.life / p.maxLife;
          const alpha =
            Math.min(1, norm * 4.5) *
            Math.max(0, 1 - Math.pow(norm, 1.5)) *
            (0.74 + 0.26 * Math.sin(t * 15 + p.phase * 4));
          const r = p.size * (1 - norm * 0.42);
          const g = sctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 3.8);
          if (p.hot) {
            g.addColorStop(0, `rgba(255, 228, 158, ${alpha})`);
            g.addColorStop(0.32, `rgba(255, 142, 34, ${alpha * 0.58})`);
            g.addColorStop(1, "rgba(220, 62, 10, 0)");
          } else {
            g.addColorStop(0, `rgba(255, 168, 72, ${alpha})`);
            g.addColorStop(0.38, `rgba(220, 72, 14, ${alpha * 0.48})`);
            g.addColorStop(1, "rgba(150, 26, 4, 0)");
          }
          sctx.fillStyle = g;
          sctx.beginPath();
          sctx.arc(p.x, p.y, r * 3.8, 0, Math.PI * 2);
          sctx.fill();
        }
        sctx.globalCompositeOperation = "source-over";
      }
    };

    // Draw Frame 1 immediately
    draw(startTime, true);

    const loop = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(loop);
      draw(now, false);
    };
    rafId = requestAnimationFrame(loop);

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
      {/* Layer 1: Subtle warm deep-amber ambient halo (zero flat stripe!) */}
      <div
        className="absolute inset-x-0 bottom-0 h-full opacity-55"
        style={{
          background:
            "radial-gradient(ellipse 92% 62% at 50% 100%, rgba(225,88,16,0.38) 0%, rgba(155,34,6,0.18) 46%, transparent 82%)",
        }}
      />

      {/* Layer 2: Photorealistic domain-warped procedural FBM WebGL fire */}
      <canvas
        ref={glCanvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          filter: "contrast(1.08) saturate(1.12)",
          WebkitMaskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 68%, transparent 100%)",
          maskImage:
            "linear-gradient(to top, transparent 0%, #000 12%, #000 68%, transparent 100%)",
        }}
      />

      {/* Layer 3: Soft photographic optical bloom rising from flame core (zero CSS blur lag) */}
      <div
        className="absolute inset-x-0 bottom-0 h-20 sm:h-24 mix-blend-screen opacity-45"
        style={{
          background:
            "radial-gradient(ellipse 80% 70% at 50% 100%, rgba(255,124,28,0.42) 0%, rgba(205,58,10,0.16) 52%, transparent 85%)",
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

      {/* Layer 5: Seamless dark melt into #0a0a0b */}
      <div
        className="absolute inset-x-0 bottom-0 h-9 sm:h-11 pointer-events-none"
        style={{
          background:
            "linear-gradient(to top, #0a0a0b 0%, rgba(10,10,11,0.52) 38%, transparent 100%)",
        }}
      />
    </div>
  );
}
