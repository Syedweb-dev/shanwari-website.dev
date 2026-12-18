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
    for (int i = 0; i < 4; i++) {
      v += amp * noise(p);
      p = p * 2.04 + vec2(3.1, 7.4);
      amp *= 0.48;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float aspect = clamp(u_res.x / max(u_res.y, 1.0), 3.0, 14.0);
    float x = uv.x * aspect;

    // 3D layered blazing charcoal flames
    float t1 = u_time * 1.95;
    float t2 = u_time * 2.75;

    float swayBack = sin(uv.y * 5.0 - t1 * 1.3 + x * 0.85) * 0.17;
    float swayFront = cos(uv.y * 6.5 - t2 * 1.1 + x * 1.25) * 0.12;

    float nBack = fbm(vec2(x * 1.85 + swayBack, uv.y * 1.45 - t1));
    float nFront = fbm(vec2(x * 3.1 + swayFront + 4.2, uv.y * 1.95 - t2 * 1.05));
    float nDetail = fbm(vec2(x * 5.6 - swayFront, uv.y * 3.2 - t2 * 1.4));

    // Higher flame reach so flames seamlessly bridge the hero edge with ZERO black gap
    float topFade = smoothstep(1.0, 0.08, uv.y);
    float baseHeight = pow(1.0 - uv.y, 0.92);

    // Back ember layer (fuller, taller)
    float backInt = clamp(baseHeight * 1.28 + nBack * 0.90 - 0.36, 0.0, 1.0);
    float backFlame = pow(backInt, 1.18) * topFade;

    // Front sharp 3D flame tongues (brighter, taller)
    float frontInt = clamp(baseHeight * 1.22 + nFront * 0.95 + nDetail * 0.28 - 0.48, 0.0, 1.0);
    float frontFlame = pow(frontInt, 1.38) * (0.90 + 0.38 * nDetail) * topFade;

    // Blazing coal bed along the lower edge
    float coalBed = pow(1.0 - uv.y, 2.8) * (0.85 + 0.35 * nBack);

    // Bright rising embers/sparks
    vec2 sparkUV = vec2(x * 7.2, uv.y * 4.2 - u_time * 1.9);
    vec2 cell = floor(sparkUV);
    vec2 f = fract(sparkUV) - 0.5;
    float rnd = hash(cell);
    vec2 offset = vec2(sin(u_time * 3.1 + rnd * 25.0) * 0.19, (rnd - 0.5) * 0.22);
    float sparkDist = length(f - offset);
    float spark = step(0.82, rnd) * smoothstep(0.11, 0.015, sparkDist) * smoothstep(0.04, 0.3, uv.y) * smoothstep(0.98, 0.2, uv.y);

    // Rich reddish charcoal-ember 3D palette (deep crimson -> fiery red-orange -> warm amber core)
    vec3 colCrimson = vec3(0.52, 0.02, 0.01);
    vec3 colEmber   = vec3(0.92, 0.13, 0.02);
    vec3 colOrange  = vec3(1.00, 0.28, 0.03);
    vec3 colGold    = vec3(1.00, 0.52, 0.08);
    vec3 colCore    = vec3(1.00, 0.72, 0.20);

    vec3 backCol = mix(colCrimson, colEmber, smoothstep(0.06, 0.40, backFlame));
    backCol = mix(backCol, colOrange, smoothstep(0.40, 0.82, backFlame));

    vec3 frontCol = mix(colEmber, colOrange, smoothstep(0.04, 0.30, frontFlame));
    frontCol = mix(frontCol, colGold, smoothstep(0.30, 0.68, frontFlame));
    frontCol = mix(frontCol, colCore, smoothstep(0.68, 0.95, frontFlame));

    vec3 color = backCol * backFlame * 1.05;
    color = mix(color, frontCol, clamp(frontFlame * 1.22, 0.0, 1.0));
    color += vec3(1.00, 0.36, 0.04) * coalBed * 0.72;
    color += vec3(1.00, 0.88, 0.42) * spark * 1.45;

    float alpha = clamp(backFlame * 0.98 + frontFlame * 1.15 + coalBed * 0.65 + spark, 0.0, 1.0);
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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
            if (now - lastFrame < 24) {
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

    // Crisp Canvas2D fallback
    const ctx = canvas.getContext("2d");
    if (ctx) {
      const render2d = (now: number) => {
        const t = (now - startTime) * 0.003;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);
        ctx.globalCompositeOperation = "lighter";

        const tongues = w < 640 ? 18 : 34;
        for (let i = 0; i < tongues; i++) {
          const x = ((i + 0.5) / tongues) * w;
          const flameH = h * (0.65 + 0.34 * Math.abs(Math.sin(t * 1.4 + i * 1.7)));
          const baseW = (w / tongues) * 1.6;

          const grad = ctx.createLinearGradient(x, h, x, h - flameH);
          grad.addColorStop(0, "rgba(255, 235, 110, 0.92)");
          grad.addColorStop(0.45, "rgba(255, 130, 25, 0.72)");
          grad.addColorStop(1, "rgba(180, 20, 10, 0)");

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
      className="relative w-full h-24 sm:h-32 -mt-10 sm:-mt-14 bg-[#090807] overflow-hidden pointer-events-none select-none z-20"
    >
      <canvas
        ref={canvasRef}
        className="relative w-full h-full mix-blend-screen"
        style={{ filter: "contrast(1.18) saturate(1.32) brightness(1.04)" }}
      />
    </div>
  );
}
