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

    float t = u_time * 1.55;
    float sway = sin(uv.y * 4.5 - t * 1.3 + xCoord * 0.7) * 0.13;
    vec2 q = vec2(xCoord + sway, uv.y * 1.65 - t);

    float n1 = fbm(q * 1.9);
    float n2 = fbm(vec2(xCoord * 3.4 - sway * 0.8, uv.y * 2.7 - t * 1.25));
    float flameNoise = n1 * 0.62 + n2 * 0.38;

    float baseShape = 1.0 - uv.y;
    float bottomSoft = smoothstep(0.0, 0.06, uv.y);

    // Rich organic charcoal flames with smooth soft fade (zero banding/lines)
    float intensity = clamp(baseShape * 1.18 + flameNoise * 0.92 - 0.42, 0.0, 1.0);
    float flame = pow(intensity, 1.32) * (0.86 + 0.36 * n2) * bottomSoft;

    vec3 colDark = vec3(0.32, 0.03, 0.01);
    vec3 colOrange = vec3(0.86, 0.26, 0.02);
    vec3 colGold = vec3(0.95, 0.58, 0.10);
    vec3 colCore = vec3(1.0, 0.82, 0.38);

    vec3 color = mix(colDark, colOrange, smoothstep(0.10, 0.46, flame));
    color = mix(color, colGold, smoothstep(0.46, 0.80, flame));
    color = mix(color, colCore, smoothstep(0.80, 0.99, flame));

    float bedGlow = pow(1.0 - uv.y, 4.0) * 0.30;
    color += vec3(0.66, 0.17, 0.02) * bedGlow;

    float topFade = 1.0 - smoothstep(0.75, 1.0, uv.y);
    float alpha = clamp((flame * 1.15 + bedGlow * 0.5) * topFade, 0.0, 0.88);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export default function HeroFireBase() {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const isMobile = window.innerWidth < 768;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "low-power",
      preserveDrawingBuffer: false,
    });
    if (!gl) return;

    let rafId = 0;
    let disposed = false;
    let isVisible = true;
    let isTabActive = document.visibilityState === "visible";
    const startTime = performance.now();
    // Clean integer frame pacing — 20fps mobile (silky, cool GPU) / 30fps desktop
    const minFrameMs = isMobile ? 48 : 32;
    let lastDraw = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      // Exact 1.0 CSS pixel ratio removes horizontal scanline/pixel-tearing on Android GPUs
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
        gl.viewport(0, 0, w, h);
      }
    };
    resize();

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
    if (!vs || !fs || !prog) return;

    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;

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

    const drawFrame = (now: number) => {
      if (disposed) return;
      rafId = requestAnimationFrame(drawFrame);
      if (!isVisible || !isTabActive || now - lastDraw < minFrameMs) return;
      lastDraw = now;

      const t = (now - startTime) * 0.001;
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform1f(timeLoc, t);
      gl.uniform2f(resLoc, canvas.width, canvas.height);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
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
      className="relative w-full h-14 sm:h-16 -mt-14 sm:-mt-16 bg-transparent overflow-hidden pointer-events-none select-none z-20"
    >
      <div
        className="absolute inset-x-0 bottom-0 h-12"
        style={{
          background:
            "linear-gradient(to top, rgba(10,5,2,0.82) 0%, rgba(10,5,2,0.28) 60%, transparent 100%)",
        }}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full sm:mix-blend-screen"
        style={{
          transform: "translateZ(0)",
          WebkitMaskImage: "linear-gradient(to top, #000 58%, transparent 100%)",
          maskImage: "linear-gradient(to top, #000 58%, transparent 100%)",
        }}
      />
    </div>
  );
}
