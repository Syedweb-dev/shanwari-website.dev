"use client";

import { useEffect, useRef, useState } from "react";

const VERT_SRC = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FRAG_SRC = `
  precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_res;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
      v += amp * noise(p);
      p = p * 2.02 + vec2(3.1, 7.4);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = clamp(u_res.x / max(u_res.y, 1.0), 2.5, 14.0);
    float xCoord = uv.x * aspect * 1.15;

    float t = u_time * 1.85;
    float sway = sin(uv.y * 4.5 - t * 1.4 + xCoord * 0.7) * 0.14;
    vec2 q = vec2(xCoord + sway, uv.y * 1.65 - t);

    float n1 = fbm(q * 1.9);
    float n2 = fbm(vec2(xCoord * 3.6 - sway * 0.8, uv.y * 2.8 - t * 1.35));
    float flameNoise = n1 * 0.62 + n2 * 0.38;

    float baseShape = 1.0 - uv.y;
    float bottomSoft = smoothstep(0.0, 0.04, uv.y);

    // Exact same thick organic charcoal flame volume
    float intensity = clamp(baseShape * 1.24 + flameNoise * 0.96 - 0.38, 0.0, 1.0);
    float flame = pow(intensity, 1.22) * (0.88 + 0.40 * n2) * bottomSoft;

    // Exact original charcoal-fire color gradients
    vec3 colDark = vec3(0.42, 0.04, 0.01);
    vec3 colOrange = vec3(0.96, 0.32, 0.03);
    vec3 colGold = vec3(1.0, 0.70, 0.14);
    vec3 colCore = vec3(1.0, 0.90, 0.52);

    vec3 color = mix(colDark, colOrange, smoothstep(0.08, 0.42, flame));
    color = mix(color, colGold, smoothstep(0.42, 0.76, flame));
    color = mix(color, colCore, smoothstep(0.76, 0.98, flame));

    float bedGlow = pow(1.0 - uv.y, 4.0) * 0.42;
    color += vec3(0.80, 0.22, 0.02) * bedGlow;

    float alpha = clamp(flame * 1.38 + bedGlow * 0.62, 0.0, 0.98);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export default function HeroFireBase() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [isMobileView, setIsMobileView] = useState(false);

  useEffect(() => {
    const check = () => setIsMobileView(window.innerWidth < 768);
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || isMobileView) return;

    const isMobile = false;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });

    let rafId = 0;
    let timerId: number | null = null;
    let disposed = false;
    const startTime = performance.now();
    const frameIntervalMs = isMobile ? 33 : 33; // ~24fps mobile, ~30fps desktop

    const resize = () => {
      // Soft fire looks identical at lower DPR while cutting mobile GPU load up to 4x
      const mobileNow = window.innerWidth < 768;
      const dpr = mobileNow ? Math.min(window.devicePixelRatio || 1, 1.0) : Math.min(window.devicePixelRatio || 1, 1.25);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    resize();
    window.addEventListener("resize", resize, { passive: true });

    let isVisible = true;
    let isTabActive = !document.hidden;

    const onVisibility = () => {
      isTabActive = !document.hidden;
    };
    document.addEventListener("visibilitychange", onVisibility);

    const observer =
      typeof IntersectionObserver !== "undefined"
        ? new IntersectionObserver(
            (entries) => {
              isVisible = entries[0]?.isIntersecting ?? true;
            },
            { threshold: 0.01 }
          )
        : null;
    if (observer) observer.observe(canvas);

    if (gl) {
      const compile = (type: number, src: string) => {
        const shader = gl.createShader(type);
        if (!shader) return null;
        gl.shaderSource(shader, src);
        gl.compileShader(shader);
        if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
          gl.deleteShader(shader);
          return null;
        }
        return shader;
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

          const timeLoc = gl.getUniformLocation(prog, "u_time");
          const resLoc = gl.getUniformLocation(prog, "u_res");

          const drawFrame = () => {
            if (disposed) return;
            if (isVisible && isTabActive) {
              const t = (performance.now() - startTime) * 0.001;
              gl.clearColor(0, 0, 0, 0);
              gl.clear(gl.COLOR_BUFFER_BIT);
              gl.uniform1f(timeLoc, t);
              gl.uniform2f(resLoc, canvas.width, canvas.height);
              gl.drawArrays(gl.TRIANGLES, 0, 6);
            }
            timerId = window.setTimeout(() => {
              rafId = requestAnimationFrame(drawFrame);
            }, frameIntervalMs);
          };

          rafId = requestAnimationFrame(drawFrame);
          return () => {
            disposed = true;
            cancelAnimationFrame(rafId);
            if (timerId !== null) clearTimeout(timerId);
            if (observer) observer.disconnect();
            document.removeEventListener("visibilitychange", onVisibility);
            window.removeEventListener("resize", resize);
          };
        }
      }
    }

    // Canvas2D fallback (throttled & paused off-screen)
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const render2d = () => {
        if (disposed) return;
        if (isVisible && isTabActive) {
          const t = (performance.now() - startTime) * 0.003;
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          ctx.globalCompositeOperation = "lighter";

          const tongues = w < 640 ? 14 : 26;
          for (let i = 0; i < tongues; i++) {
            const x = ((i + 0.5) / tongues) * w;
            const flameH = h * (0.45 + 0.42 * Math.abs(Math.sin(t * 1.3 + i * 1.9)));
            const baseW = (w / tongues) * 1.45;

            const grad = ctx.createLinearGradient(x, h, x, h - flameH);
            grad.addColorStop(0, "rgba(255, 200, 65, 0.58)");
            grad.addColorStop(0.5, "rgba(255, 108, 22, 0.45)");
            grad.addColorStop(1, "rgba(185, 28, 28, 0)");

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(x - baseW * 0.5, h);
            ctx.quadraticCurveTo(x - baseW * 0.25, h - flameH * 0.55, x, h - flameH);
            ctx.quadraticCurveTo(x + baseW * 0.25, h - flameH * 0.55, x + baseW * 0.5, h);
            ctx.closePath();
            ctx.fill();
          }
        }
        timerId = window.setTimeout(() => {
          rafId = requestAnimationFrame(render2d);
        }, frameIntervalMs);
      };
      rafId = requestAnimationFrame(render2d);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(rafId);
      if (timerId !== null) clearTimeout(timerId);
      if (observer) observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("resize", resize);
    };
  }, [isMobileView]);

  if (isMobileView) {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-[120px] overflow-hidden"
      >
        <div
          className="absolute inset-x-[-10%] bottom-[-20px] h-[140px] opacity-85"
          style={{
            background:
              "radial-gradient(ellipse 65% 80% at 22% 100%, rgba(255,140,26,0.68), transparent 70%), radial-gradient(ellipse 70% 85% at 52% 100%, rgba(234,88,12,0.72), transparent 72%), radial-gradient(ellipse 60% 75% at 82% 100%, rgba(251,191,36,0.55), transparent 70%)",
            animation: "mobile-ember-breathe 3.8s ease-in-out infinite alternate",
            willChange: "transform, opacity",
          }}
        />
        <style jsx>{`
          @keyframes mobile-ember-breathe {
            0% { transform: translate3d(0, 4px, 0) scaleY(0.94); opacity: 0.72; }
            100% { transform: translate3d(0, -4px, 0) scaleY(1.06); opacity: 0.94; }
          }
        `}</style>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-20 sm:h-24 -mt-20 sm:-mt-24 bg-transparent overflow-hidden pointer-events-none select-none z-20"
    >
      <div
        className="absolute inset-x-0 bottom-0 h-10"
        style={{
          background:
            "linear-gradient(to top, rgba(10,5,2,0.8) 0%, rgba(10,5,2,0.25) 60%, transparent 100%)",
        }}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
        style={{ transform: "translateZ(0)", willChange: "transform" }}
      />
    </div>
  );
}
