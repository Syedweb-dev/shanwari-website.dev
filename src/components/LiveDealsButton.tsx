"use client";

import React, { useEffect, useRef } from "react";

interface LiveDealsButtonProps {
  count?: number;
  onClick: () => void;
}

const VERT = `
  attribute vec3 a_pos;
  attribute vec3 a_norm;
  uniform float u_angle;
  varying vec3 v_norm;
  varying vec3 v_pos;
  void main() {
    float c = cos(u_angle);
    float s = sin(u_angle);
    float tilt = 0.32;
    float ct = cos(tilt);
    float st = sin(tilt);

    // Rotate Y then slight tilt X
    vec3 p1 = vec3(a_pos.x * c - a_pos.z * s, a_pos.y, a_pos.x * s + a_pos.z * c);
    vec3 p2 = vec3(p1.x, p1.y * ct - p1.z * st, p1.y * st + p1.z * ct);

    vec3 n1 = vec3(a_norm.x * c - a_norm.z * s, a_norm.y, a_norm.x * s + a_norm.z * c);
    vec3 n2 = vec3(n1.x, n1.y * ct - n1.z * st, n1.y * st + n1.z * ct);

    v_norm = n2;
    v_pos = p2;
    float zScale = 1.0 / (2.6 - p2.z * 0.55);
    gl_Position = vec4(p2.xy * zScale * 1.9, p2.z * 0.2, 1.0);
  }
`;

const FRAG = `
  precision mediump float;
  varying vec3 v_norm;
  varying vec3 v_pos;
  void main() {
    vec3 N = normalize(v_norm);
    vec3 L = normalize(vec3(0.8, 1.1, 1.4));
    vec3 V = normalize(vec3(0.0, 0.2, 2.0));
    float diff = max(dot(N, L), 0.0);
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 28.0);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 2.5);

    vec3 gold = vec3(0.95, 0.72, 0.20);
    vec3 ember = vec3(1.0, 0.36, 0.06);
    vec3 col = gold * (0.35 + diff * 0.85) + vec3(1.0, 0.94, 0.72) * spec * 0.85 + ember * rim * 0.75;
    gl_FragColor = vec4(col, 1.0);
  }
`;

function build3DDiamondCrown() {
  const segs = 8;
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  const pushTri = (
    a: [number, number, number],
    b: [number, number, number],
    c: [number, number, number]
  ) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
    const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    let nx = uy * vz - uz * vy;
    let ny = uz * vx - ux * vz;
    let nz = ux * vy - uy * vx;
    const len = Math.hypot(nx, ny, nz) || 1;
    nx /= len;
    ny /= len;
    nz /= len;
    const base = pos.length / 3;
    pos.push(...a, ...b, ...c);
    norm.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    idx.push(base, base + 1, base + 2);
  };

  const topPeak: [number, number, number] = [0, 0.92, 0];
  const botPeak: [number, number, number] = [0, -0.92, 0];
  const midR = 0.76;
  const upperR = 0.48;

  for (let i = 0; i < segs; i++) {
    const a0 = (i / segs) * Math.PI * 2;
    const a1 = ((i + 1) / segs) * Math.PI * 2;

    const u0: [number, number, number] = [Math.cos(a0) * upperR, 0.42, Math.sin(a0) * upperR];
    const u1: [number, number, number] = [Math.cos(a1) * upperR, 0.42, Math.sin(a1) * upperR];
    const m0: [number, number, number] = [Math.cos(a0) * midR, 0.0, Math.sin(a0) * midR];
    const m1: [number, number, number] = [Math.cos(a1) * midR, 0.0, Math.sin(a1) * midR];

    // Top crown facets
    pushTri(topPeak, u1, u0);
    // Upper bevel
    pushTri(u0, u1, m1);
    pushTri(u0, m1, m0);
    // Bottom pavilion
    pushTri(m0, m1, botPeak);
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

export default function LiveDealsButton({
  count = 0,
  onClick,
}: LiveDealsButtonProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    if (!gl) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = 44 * dpr;
    canvas.height = 44 * dpr;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    };

    const vs = compile(gl.VERTEX_SHADER, VERT);
    const fs = compile(gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    if (!vs || !fs || !prog) return;
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const mesh = build3DDiamondCrown();
    const vbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);
    const posLoc = gl.getAttribLocation(prog, "a_pos");
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

    const nbo = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nbo);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);
    const normLoc = gl.getAttribLocation(prog, "a_norm");
    gl.enableVertexAttribArray(normLoc);
    gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);

    const ibo = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

    const angleLoc = gl.getUniformLocation(prog, "u_angle");
    let rafId = 0;
    const start = performance.now();

    const render = (now: number) => {
      const t = (now - start) * 0.0014;
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.uniform1f(angleLoc, t);
      gl.drawElements(gl.TRIANGLES, mesh.indices.length, gl.UNSIGNED_SHORT, 0);
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, []);

  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Open Today's Live Deals"
      className="fixed right-3 sm:right-5 bottom-5 z-40 group inline-flex items-center gap-2.5 rounded-full bg-gradient-to-b from-[#262b38] via-[#151923] to-[#0b0d12] border border-amber-300/45 pl-1.5 pr-4 py-1.5 text-white shadow-[0_14px_32px_rgba(0,0,0,0.55),0_4px_0_rgba(180,130,30,0.65),inset_0_1px_0_rgba(255,255,255,0.28)] transition-all duration-300 [transform-style:preserve-3d] hover:-translate-y-1.5 hover:scale-[1.04] hover:shadow-[0_20px_44px_rgba(212,175,55,0.42),0_5px_0_rgba(212,175,55,0.85)] active:translate-y-0.5"
    >
      <div className="relative h-10 w-10 sm:h-11 sm:w-11 shrink-0 rounded-full overflow-hidden ring-2 ring-amber-300/70 bg-gradient-to-br from-[#2a1d08] via-[#11131a] to-black flex items-center justify-center shadow-inner">
        <canvas
          ref={canvasRef}
          className="h-full w-full pointer-events-none"
        />
        <span className="absolute top-0.5 right-0.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#151923] animate-pulse" />
      </div>

      <div className="flex flex-col items-start text-left leading-tight">
        <span className="text-[11px] sm:text-xs font-extrabold tracking-wide text-white uppercase">
          Live Deals
        </span>
        <span className="text-[10px] font-semibold text-amber-300">
          {count > 0 ? `${count} Hot Offers` : "Tap to View"}
        </span>
      </div>
    </button>
  );
}
