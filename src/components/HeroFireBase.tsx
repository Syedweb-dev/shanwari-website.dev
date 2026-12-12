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
    float amp = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.04 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = u_res.x / max(u_res.y, 1.0);
    vec2 p = vec2(uv.x * aspect * 1.4, uv.y);

    // Subtle horizontal sway & upward flame turbulence
    float t = u_time * 1.55;
    float sway = (fbm(vec2(p.x * 1.8, p.y * 1.2 - t * 0.6)) - 0.5) * 0.35;
    vec2 q = vec2(p.x + sway * (1.0 - uv.y * 0.3), p.y * 1.6 - t);

    float n1 = fbm(q * 2.2);
    float n2 = fbm(q * 4.5 + vec2(n1 * 1.4, -t * 0.7));
    float flameNoise = n1 * 0.65 + n2 * 0.35;

    // Flame height profile: organic tongues rising from bottom (uv.y = 0)
    float baseShape = 1.0 - uv.y;
    float edgeFade = smoothstep(0.0, 0.08, uv.x) * smoothstep(1.0, 0.92, uv.x);
    float bottomFade = smoothstep(0.0, 0.06, uv.y);

    float intensity = (baseShape * 1.15 + flameNoise * 0.88 - 0.52) * edgeFade;
    intensity = clamp(intensity, 0.0, 1.0);

    // Sharpen flame tongues
    float flame = pow(intensity, 1.45) * (0.75 + 0.45 * n2);
    flame *= bottomFade;

    // Realistic fire color ramp: deep crimson -> blazing orange -> molten gold -> white-hot core
    vec3 colDark = vec3(0.45, 0.04, 0.01);
    vec3 colOrange = vec3(0.98, 0.34, 0.03);
    vec3 colGold = vec3(1.0, 0.76, 0.16);
    vec3 colCore = vec3(1.0, 0.96, 0.75);

    vec3 color = mix(colDark, colOrange, smoothstep(0.08, 0.42, flame));
    color = mix(color, colGold, smoothstep(0.42, 0.75, flame));
    color = mix(color, colCore, smoothstep(0.76, 0.98, flame));

    // Soft ember bed glow right at the base
    float bedGlow = pow(1.0 - uv.y, 3.2) * edgeFade * 0.65;
    color += vec3(0.85, 0.24, 0.02) * bedGlow;

    float alpha = clamp(flame * 1.25 + bedGlow * 0.55, 0.0, 1.0);
    gl_FragColor = vec4(color * alpha, alpha);
  }
`;

export default function HeroFireBase() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });

    let rafId = 0;
    const startTime = performance.now();

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      if (gl) {
        gl.viewport(0, 0, canvas.width, canvas.height);
      }
    };

    resize();
    window.addEventListener("resize", resize);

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

          const render = (now: number) => {
            const t = (now - startTime) * 0.001;
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.uniform1f(timeLoc, t);
            gl.uniform2f(resLoc, canvas.width, canvas.height);
            gl.drawArrays(gl.TRIANGLES, 0, 6);
            rafId = requestAnimationFrame(render);
          };

          rafId = requestAnimationFrame(render);
          return () => {
            cancelAnimationFrame(rafId);
            window.removeEventListener("resize", resize);
          };
        }
      }
    }

    // Smooth Canvas2D organic flame tongues fallback (zero dots/bubbles)
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const render2d = (now: number) => {
        const t = (now - startTime) * 0.003;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";

        const tongues = 26;
        for (let i = 0; i < tongues; i++) {
          const x = ((i + 0.5) / tongues) * w + Math.sin(t * 1.7 + i) * 18;
          const flameH = h * (0.45 + 0.42 * Math.abs(Math.sin(t * 1.3 + i * 1.9)));
          const baseW = (w / tongues) * 1.35;

          const grad = ctx.createLinearGradient(x, h, x, h - flameH);
          grad.addColorStop(0, "rgba(255, 195, 50, 0.55)");
          grad.addColorStop(0.45, "rgba(249, 115, 22, 0.42)");
          grad.addColorStop(1, "rgba(185, 28, 28, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - baseW * 0.5, h);
          ctx.quadraticCurveTo(
            x - baseW * 0.25 + Math.sin(t * 2.2 + i) * 14,
            h - flameH * 0.55,
            x + Math.cos(t * 2.5 + i) * 10,
            h - flameH
          );
          ctx.quadraticCurveTo(
            x + baseW * 0.25 + Math.sin(t * 2.2 + i) * 14,
            h - flameH * 0.55,
            x + baseW * 0.5,
            h
          );
          ctx.closePath();
          ctx.fill();
        }
        rafId = requestAnimationFrame(render2d);
      };
      rafId = requestAnimationFrame(render2d);
    }

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="relative w-full h-24 sm:h-32 -mt-24 sm:-mt-32 overflow-hidden pointer-events-none select-none z-20"
    >
      {/* Subtle dark ember fade so flames pop cleanly against the hero base */}
      <div
        className="absolute inset-x-0 bottom-0 h-16"
        style={{
          background:
            "linear-gradient(to top, rgba(10,5,2,0.85) 0%, rgba(10,5,2,0.35) 55%, transparent 100%)",
        }}
      />
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full mix-blend-screen"
      />
    </div>
  );
}
