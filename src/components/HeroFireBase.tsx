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

/**
 * Tall, distinct, sharp vertical FLAME TONGUES (sholay) shader:
 * - Zero black background: hero photo shows cleanly between every flame peak.
 * - Anisotropic vertical stretching creates pointed roaring tongues (not a flat wave).
 * - Rich bright reddish-orange core with deep crimson tips and rising glowing sparks.
 */
const FRAG_SRC = `
  precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform vec2 u_res;

  float hash(vec2 p) {
    p = fract(p * vec2(127.1, 311.7));
    p += dot(p, p + 34.23);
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

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.52;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.08 + vec2(1.7, 9.2);
      a *= 0.48;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = max(u_res.x / max(u_res.y, 1.0), 1.0);
    // Compress X relative to Y so flames form TALL pointed tongues instead of a flat wave
    float x = uv.x * aspect * 1.45;
    float y = uv.y;
    float t = u_time * 1.85;

    // Subtle sideways lick/curl as flames rise upward
    float sway =
      sin(y * 6.5 - t * 2.2 + x * 1.4) * 0.14 * y +
      (fbm(vec2(x * 1.6, y * 1.8 - t * 1.6)) - 0.5) * 0.52 * (0.25 + y);

    float wx = x + sway;

    // Distinct vertical flame noise stretched upward (high X frequency, low Y frequency)
    float n1 = fbm(vec2(wx * 2.35, y * 0.95 - t * 1.45));
    float n2 = fbm(vec2(wx * 4.60 + 3.7, y * 1.40 - t * 2.15));
    float n3 = fbm(vec2(wx * 7.80 - 2.1, y * 2.20 - t * 2.85));

    // Explicit multi-peak flame ridge envelope (creates real pointed sholay heights)
    float ridgeA = pow(abs(sin(wx * 1.55 + n1 * 1.8)), 0.85);
    float ridgeB = pow(abs(sin(wx * 2.95 - t * 0.45 + n2 * 1.4)), 0.95);
    float envelope = mix(ridgeA, ridgeB, 0.48);

    // Local peak height varies organically from 0.28 (deep valley showing hero) to 0.96 (tall roaring tongue)
    float peakHeight = 0.28 + 0.56 * envelope + 0.22 * n1;

    // Sharp vertical taper: thick bright base -> razor-pointed flickering tips
    float shape = 1.0 - (y / max(peakHeight, 0.08));
    float turbulence = n1 * 0.52 + n2 * 0.34 + n3 * 0.14;
    float heat = shape * 1.12 + (turbulence - 0.42) * 0.85;

    // Anchor a thick blazing ember base right onto the black StatsStrip
    float baseCoal = smoothstep(0.20, 0.0, y) * (0.68 + 0.32 * n2);
    heat = max(heat, baseCoal);

    // Crisp flame silhouette with zero blurry box edges
    float flameAlpha = smoothstep(0.08, 0.30, heat) * smoothstep(1.0, 0.84, y);

    // Thick, heavy, vivid reddish-fire palette (rich crimson tips -> blazing scarlet -> fiery orange -> bright amber base)
    vec3 cCrimson = vec3(0.58, 0.025, 0.006);
    vec3 cRed     = vec3(0.95, 0.14,  0.012);
    vec3 cOrange  = vec3(1.00, 0.40,  0.03);
    vec3 cGold    = vec3(1.00, 0.72,  0.14);
    vec3 cCore    = vec3(1.00, 0.90,  0.46);

    vec3 col = mix(cCrimson, cRed,    smoothstep(0.06, 0.28, heat));
    col = mix(col, cOrange,           smoothstep(0.28, 0.55, heat));
    col = mix(col, cGold,             smoothstep(0.55, 0.82, heat));
    // Hot glowing core filaments deep inside each thick flame tongue
    col = mix(col, cCore,             smoothstep(0.82, 1.08, heat) * smoothstep(0.55, 0.0, y));

    // Crisp rising sparks / embers drifting up above the tips
    vec2 sCoord = vec2(x * 3.8, y * 4.2 - u_time * 1.8);
    vec2 sCell = floor(sCoord);
    vec2 sF = fract(sCoord) - 0.5;
    float sRnd = hash(sCell);
    vec2 sOff = vec2(sin(u_time * 3.2 + sRnd * 29.0) * 0.22, (sRnd - 0.5) * 0.25);
    float sDist = length(sF - sOff);
    float spark =
      step(0.86, sRnd) *
      smoothstep(0.095, 0.015, sDist) *
      smoothstep(0.08, 0.35, y) *
      smoothstep(0.99, 0.25, y);

    col += vec3(1.0, 0.65, 0.18) * spark * 1.35;
    float alpha = clamp(flameAlpha + spark * 0.9, 0.0, 1.0);

    gl_FragColor = vec4(col * alpha, alpha);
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
      const dpr = Math.min(window.devicePixelRatio || 1, 2.0);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      if (gl) gl.viewport(0, 0, canvas.width, canvas.height);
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

          let isVisible = true;
          const observer =
            typeof IntersectionObserver !== "undefined"
              ? new IntersectionObserver(
                  (entries) => {
                    isVisible = entries[0]?.isIntersecting ?? true;
                    if (isVisible && rafId === 0) {
                      rafId = requestAnimationFrame(render);
                    }
                  },
                  { threshold: 0.01 }
                )
              : null;
          if (observer) observer.observe(canvas);

          let lastFrame = 0;
          const render = (now: number) => {
            if (now - lastFrame < 16) {
              rafId = requestAnimationFrame(render);
              return;
            }
            lastFrame = now;
            if (!isVisible) {
              rafId = 0;
              return;
            }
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
            if (observer) observer.disconnect();
            window.removeEventListener("resize", resize);
          };
        }
      }
    }

    // Canvas2D fallback: tall distinct pointed flame tongues
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const render2d = (now: number) => {
        const t = (now - startTime) * 0.003;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const tongues = w < 640 ? 18 : 34;
        for (let i = 0; i < tongues; i++) {
          const x = ((i + 0.5) / tongues) * w;
          const sway = Math.sin(t * 2.1 + i * 1.9) * (w / tongues) * 0.35;
          const flameH = h * (0.45 + 0.5 * Math.abs(Math.sin(t * 1.4 + i * 2.3)));
          const baseW = (w / tongues) * 1.45;

          const grad = ctx.createLinearGradient(x, h, x + sway, h - flameH);
          grad.addColorStop(0, "rgba(255, 220, 95, 0.96)");
          grad.addColorStop(0.28, "rgba(255, 110, 15, 0.92)");
          grad.addColorStop(0.65, "rgba(215, 32, 8, 0.78)");
          grad.addColorStop(1, "rgba(120, 6, 2, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - baseW * 0.5, h);
          ctx.quadraticCurveTo(x - baseW * 0.2, h - flameH * 0.55, x + sway, h - flameH);
          ctx.quadraticCurveTo(x + baseW * 0.2, h - flameH * 0.55, x + baseW * 0.5, h);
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
      className="relative w-full h-[112px] sm:h-[132px] -mt-[112px] sm:-mt-[132px] bg-transparent overflow-hidden pointer-events-none select-none z-20"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
