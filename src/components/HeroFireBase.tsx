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
 * Physically-structured 2-stage domain-warped charcoal fire shader:
 * - Zero solid black background: alpha = 0 between flame tongues so hero photo shows crisply.
 * - Organic variable-height roaring tongues (no flat horizontal yellow wall).
 * - Rich blackbody reddish-ember ramp (deep crimson -> scarlet -> fiery red-orange -> thin amber core).
 * - Native DPR rendering for crystal-clear sharp pixels.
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
    float a = 0.5;
    mat2 rot = mat2(0.80, 0.60, -0.60, 0.80);
    for (int i = 0; i < 5; i++) {
      v += a * noise(p);
      p = rot * p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    // Aspect-corrected coordinates so tongues stay crisp and proportional on mobile & desktop
    float aspect = max(u_res.x / max(u_res.y, 1.0), 1.0);
    vec2 p = vec2(uv.x * aspect * 0.72, uv.y * 1.15);

    float t = u_time * 1.45;

    // 2-stage domain warping creates realistic curling, licking flame silhouettes
    vec2 q = vec2(
      fbm(vec2(p.x * 1.6, p.y * 1.1 - t * 1.05)),
      fbm(vec2(p.x * 1.6 + 5.2, p.y * 1.1 - t * 1.25 + 1.3))
    );

    vec2 r = vec2(
      fbm(p * 2.1 + 1.65 * q + vec2(1.7, 9.2 - t * 1.65)),
      fbm(p * 2.1 + 1.65 * q + vec2(8.3, 2.8 - t * 1.95))
    );

    float turb = fbm(p * 2.4 + 1.35 * r - vec2(0.0, t * 2.2));

    // Variable flame heights across X (tall roaring clusters & lower simmering gaps)
    float columnVar =
      0.58 +
      0.24 * sin(p.x * 2.1 + t * 0.9) +
      0.18 * noise(vec2(p.x * 1.8, t * 0.65));

    // Vertical energy profile: strong at base (uv.y = 0), sharp tapering toward top (uv.y = 1)
    float verticalFalloff = 1.0 - smoothstep(0.0, columnVar * 1.08, uv.y);
    float rawHeat = verticalFalloff * (0.48 + 1.12 * turb) - pow(uv.y, 1.55) * 0.42;

    // Keep bottom glowing seam anchored cleanly right onto the black StatsStrip
    float baseAnchor = smoothstep(0.22, 0.0, uv.y) * (0.38 + 0.35 * q.x);
    float heat = clamp(rawHeat + baseAnchor * 0.55, 0.0, 1.25);

    // Crisp flame alpha with clean wispy edges (ZERO black box)
    float flameAlpha = smoothstep(0.18, 0.44, heat) * smoothstep(1.0, 0.86, uv.y);

    // Physical blackbody reddish-ember ramp (rich red dominates; amber only in thin hot pockets)
    vec3 cDarkRed = vec3(0.32, 0.015, 0.005);
    vec3 cCrimson = vec3(0.76, 0.055, 0.008);
    vec3 cScarlet = vec3(0.96, 0.20, 0.015);
    vec3 cOrange  = vec3(1.00, 0.46, 0.05);
    vec3 cAmber   = vec3(1.00, 0.78, 0.26);

    vec3 col = mix(cDarkRed, cCrimson, smoothstep(0.16, 0.38, heat));
    col = mix(col, cScarlet, smoothstep(0.38, 0.60, heat));
    col = mix(col, cOrange,  smoothstep(0.60, 0.84, heat));
    // Restrict bright amber-gold ONLY to the hottest inner filaments near the base
    float coreMask = smoothstep(0.84, 1.12, heat) * smoothstep(0.45, 0.0, uv.y);
    col = mix(col, cAmber, coreMask * 0.92);

    // Subtle sharp rising glowing sparks / embers
    vec2 sCoord = vec2(p.x * 5.8, uv.y * 3.6 - u_time * 1.55);
    vec2 sCell = floor(sCoord);
    vec2 sF = fract(sCoord) - 0.5;
    float sRnd = hash(sCell);
    vec2 sOff = vec2(sin(u_time * 2.8 + sRnd * 31.0) * 0.2, (sRnd - 0.5) * 0.24);
    float sDist = length(sF - sOff);
    float spark =
      step(0.87, sRnd) *
      smoothstep(0.095, 0.018, sDist) *
      smoothstep(0.06, 0.32, uv.y) *
      smoothstep(0.98, 0.28, uv.y);

    col += vec3(1.0, 0.55, 0.14) * spark * 1.15;
    float alpha = clamp(flameAlpha + spark * 0.85, 0.0, 1.0);

    // Premultiplied alpha output for zero dark fringe / zero halo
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

    // Crisp Canvas2D fallback (transparent background, reddish-orange flames)
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const render2d = (now: number) => {
        const t = (now - startTime) * 0.003;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        const tongues = w < 640 ? 20 : 38;
        for (let i = 0; i < tongues; i++) {
          const x = ((i + 0.5) / tongues) * w;
          const flameH = h * (0.42 + 0.48 * Math.abs(Math.sin(t * 1.5 + i * 2.1)));
          const baseW = (w / tongues) * 1.55;

          const grad = ctx.createLinearGradient(x, h, x, h - flameH);
          grad.addColorStop(0, "rgba(255, 175, 45, 0.92)");
          grad.addColorStop(0.35, "rgba(245, 65, 10, 0.85)");
          grad.addColorStop(0.75, "rgba(165, 15, 5, 0.55)");
          grad.addColorStop(1, "rgba(110, 5, 2, 0)");

          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.moveTo(x - baseW * 0.5, h);
          ctx.quadraticCurveTo(x - baseW * 0.25, h - flameH * 0.55, x, h - flameH);
          ctx.quadraticCurveTo(x + baseW * 0.25, h - flameH * 0.55, x + baseW * 0.5, h);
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
      className="relative w-full h-[96px] sm:h-[112px] -mt-[96px] sm:-mt-[112px] bg-transparent overflow-hidden pointer-events-none select-none z-20"
    >
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}
