"use client";

import React, { useEffect, useRef, useState } from "react";

export interface KitchenDispatchPayload {
  id: string | number;
  name: string;
  image: string;
}

interface KitchenDispatchAnimationProps {
  activeDispatch: KitchenDispatchPayload | null;
  targetRect?: DOMRect | null;
  hotelName?: string;
}

type Mat4 = Float32Array;

function mat4Identity(): Mat4 {
  const m = new Float32Array(16);
  m[0] = 1;
  m[5] = 1;
  m[10] = 1;
  m[15] = 1;
  return m;
}

function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1.0 / Math.tan(fovRad / 2);
  const nf = 1 / (near - far);
  const out = new Float32Array(16);
  out[0] = f / aspect;
  out[5] = f;
  out[10] = (far + near) * nf;
  out[11] = -1;
  out[14] = 2 * far * near * nf;
  return out;
}

function mat4Translate(m: Mat4, x: number, y: number, z: number): Mat4 {
  const t = mat4Identity();
  t[12] = x;
  t[13] = y;
  t[14] = z;
  return mat4Multiply(m, t);
}

function mat4RotateX(m: Mat4, rad: number): Mat4 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const r = mat4Identity();
  r[5] = c;
  r[6] = s;
  r[9] = -s;
  r[10] = c;
  return mat4Multiply(m, r);
}

function mat4RotateY(m: Mat4, rad: number): Mat4 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const r = mat4Identity();
  r[0] = c;
  r[2] = -s;
  r[8] = s;
  r[10] = c;
  return mat4Multiply(m, r);
}

function mat4RotateZ(m: Mat4, rad: number): Mat4 {
  const c = Math.cos(rad);
  const s = Math.sin(rad);
  const r = mat4Identity();
  r[0] = c;
  r[1] = s;
  r[4] = -s;
  r[5] = c;
  return mat4Multiply(m, r);
}

interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

function buildLathe(profile: Array<[number, number]>, radialSegs = 80): MeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i < profile.length; i++) {
    const [r, y] = profile[i];
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(profile.length - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dr, dy) || 1;
    const nr = dy / len;
    const ny = -dr / len;

    for (let j = 0; j <= radialSegs; j++) {
      const a = (j / radialSegs) * Math.PI * 2;
      const ca = Math.cos(a);
      const sa = Math.sin(a);
      pos.push(r * ca, y, r * sa);
      norm.push(nr * ca, ny, nr * sa);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

function buildHalfTorus(
  majorR: number,
  minorR: number,
  arcStart: number,
  arcEnd: number,
  uSegs = 28,
  vSegs = 14
): MeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= uSegs; i++) {
    const u = arcStart + (i / uSegs) * (arcEnd - arcStart);
    const cu = Math.cos(u);
    const su = Math.sin(u);
    for (let j = 0; j <= vSegs; j++) {
      const v = (j / vSegs) * Math.PI * 2;
      const cv = Math.cos(v);
      const sv = Math.sin(v);
      const x = (majorR + minorR * cv) * cu;
      const y = (majorR + minorR * cv) * su;
      const z = minorR * sv;
      pos.push(x, y, z);
      norm.push(cv * cu, cv * su, sv);
    }
  }

  const stride = vSegs + 1;
  for (let i = 0; i < uSegs; i++) {
    for (let j = 0; j < vSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

// Serving Tray Mesh (Hammered Copper/Steel Platter with Raised Rim)
function buildTrayMesh(radialSegs = 48): MeshData {
  const profile: Array<[number, number]> = [
    [0.005, 0.0],
    [0.52, 0.0],
    [0.64, 0.07],
    [0.68, 0.12],
    [0.61, 0.11],
    [0.50, 0.03],
    [0.005, 0.03],
  ];
  return buildLathe(profile, radialSegs);
}

// Sculpted Organic 3D Chicken/Mutton Boti (Asymmetric seared chunk with realistic silhouette)
function buildBotiMesh(seed = 1, latSegs = 18, lonSegs = 24): MeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  for (let i = 0; i <= latSegs; i++) {
    const theta = (i / latSegs) * Math.PI;
    const st = Math.sin(theta);
    const ct = Math.cos(theta);
    for (let j = 0; j <= lonSegs; j++) {
      const phi = (j / lonSegs) * Math.PI * 2;
      const sp = Math.sin(phi);
      const cp = Math.cos(phi);

      const lump =
        1.0 +
        0.24 * Math.sin(phi * 2.0 + seed * 1.7) * st +
        0.18 * Math.cos(theta * 3.0 + seed * 2.3) +
        0.12 * Math.sin(phi * 3.0 - theta * 2.0 + seed);
      const rx = 0.26 * lump;
      const ry = 0.16 * lump;
      const rz = 0.19 * lump;

      const nx = st * cp;
      const ny = ct;
      const nz = st * sp;
      pos.push(nx * rx, ny * ry, nz * rz);
      norm.push(nx, ny, nz);
    }
  }

  const stride = lonSegs + 1;
  for (let i = 0; i < latSegs; i++) {
    for (let j = 0; j < lonSegs; j++) {
      const a = i * stride + j;
      const b = (i + 1) * stride + j;
      const c = (i + 1) * stride + (j + 1);
      const d = i * stride + (j + 1);
      idx.push(a, b, d, b, c, d);
    }
  }

  return {
    positions: new Float32Array(pos),
    normals: new Float32Array(norm),
    indices: new Uint16Array(idx),
  };
}

const MESH_VERT = `
  attribute vec3 a_pos;
  attribute vec3 a_norm;
  uniform mat4 u_mvp;
  uniform mat4 u_model;
  varying vec3 v_norm;
  varying vec3 v_worldPos;
  varying vec3 v_localPos;
  void main() {
    vec4 wp = u_model * vec4(a_pos, 1.0);
    v_worldPos = wp.xyz;
    v_localPos = a_pos;
    v_norm = mat3(u_model) * a_norm;
    gl_Position = u_mvp * vec4(a_pos, 1.0);
  }
`;

const MESH_FRAG = `
  precision highp float;
  varying vec3 v_norm;
  varying vec3 v_worldPos;
  varying vec3 v_localPos;
  uniform vec3 u_baseColor;
  uniform vec3 u_rimColor;
  uniform float u_fireBoost;
  uniform float u_emissive;
  uniform float u_isMeat;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  float noise3(vec3 x) {
    vec3 i = floor(x);
    vec3 f = fract(x);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash3(i + vec3(0,0,0)), hash3(i + vec3(1,0,0)), f.x),
          mix(hash3(i + vec3(0,1,0)), hash3(i + vec3(1,1,0)), f.x), f.y),
      mix(mix(hash3(i + vec3(0,0,1)), hash3(i + vec3(1,0,1)), f.x),
          mix(hash3(i + vec3(0,1,1)), hash3(i + vec3(1,1,1)), f.x), f.y),
      f.z
    );
  }

  void main() {
    vec3 N = normalize(v_norm);
    float grain = noise3(v_localPos * (u_isMeat > 0.5 ? 14.0 : 20.0));
    N = normalize(N + (grain - 0.5) * (u_isMeat > 0.5 ? 0.28 : 0.14));

    vec3 V = normalize(vec3(0.0, 0.35, 1.0));
    vec3 keyL = normalize(vec3(0.45, 0.85, 0.65));
    vec3 fireL = normalize(vec3(0.0, -1.0, 0.25));

    float keyDiff = max(dot(N, keyL), 0.0);
    float fireDiff = max(dot(N, fireL), 0.0) * u_fireBoost;
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 2.4);

    vec3 H = normalize(keyL + V);
    float spec = pow(max(dot(N, H), 0.0), u_isMeat > 0.5 ? 18.0 : 42.0);

    vec3 baseCol = u_baseColor;
    if (u_isMeat > 0.5) {
      // Seared char edges + golden masala highlights
      float charMask = smoothstep(0.42, 0.78, grain);
      vec3 seared = vec3(0.18, 0.06, 0.03);
      vec3 masala = vec3(0.72, 0.28, 0.08);
      baseCol = mix(masala, seared, charMask * 0.65);
    } else {
      baseCol = u_baseColor * (0.88 + 0.24 * grain);
    }

    vec3 col = baseCol * (0.28 + 0.82 * keyDiff);
    col += u_rimColor * fireDiff * 0.68;
    col += vec3(1.0, 0.88, 0.65) * spec * (u_isMeat > 0.5 ? 0.32 : 0.52);
    col += u_rimColor * fresnel * 0.32;
    col += baseCol * u_emissive;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const FIRE_VERT = `
  attribute vec2 a_pos;
  varying vec2 v_uv;
  void main() {
    v_uv = a_pos * 0.5 + 0.5;
    gl_Position = vec4(a_pos, 0.0, 1.0);
  }
`;

const FIRE_FRAG = `
  precision highp float;
  varying vec2 v_uv;
  uniform float u_time;
  uniform float u_intensity;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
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
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.04;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float xDist = abs(uv.x - 0.5) * 2.1;
    float radialMask = smoothstep(0.78, 0.08, xDist);

    vec2 p = vec2(uv.x * 5.2, uv.y * 3.0 - u_time * 2.9);
    float n = fbm(p);

    float flame = (1.0 - uv.y * 1.15) * radialMask + (n - 0.42) * 0.72 * radialMask;
    flame = clamp(flame * u_intensity, 0.0, 1.3);

    vec3 col = mix(vec3(0.0), vec3(0.88, 0.16, 0.02), smoothstep(0.08, 0.35, flame));
    col = mix(col, vec3(1.0, 0.55, 0.06), smoothstep(0.35, 0.72, flame));
    col = mix(col, vec3(1.0, 0.94, 0.62), smoothstep(0.72, 1.08, flame));

    float alpha = smoothstep(0.10, 0.42, flame) * smoothstep(1.0, 0.42, uv.y) * radialMask;
    gl_FragColor = vec4(col, alpha);
  }
`;

export default function KitchenDispatchAnimation({
  activeDispatch,
  targetRect,
}: KitchenDispatchAnimationProps) {
  const webglRef = useRef<HTMLCanvasElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dishRef = useRef<HTMLDivElement | null>(null);
  const targetRectRef = useRef<DOMRect | null>(targetRect ?? null);
  targetRectRef.current = targetRect ?? null;
  const [phaseLabel, setPhaseLabel] = useState("Heating Wrought-Iron Karahi...");

  useEffect(() => {
    if (!activeDispatch) return;
    const canvas = webglRef.current;
    if (!canvas) return;
    let lastPhase = "";
    const updatePhase = (lbl: string) => {
      if (lbl !== lastPhase) {
        lastPhase = lbl;
        updatePhase(lbl);
      }
    };

    const dpr = Math.min(window.devicePixelRatio || 1, 2.2);
    const size = window.innerWidth < 640 ? 350 : 460;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const gl = canvas.getContext("webgl", { alpha: true, antialias: true });
    if (!gl) return;

    const stageW = size;
    const stageRightOffset = window.innerWidth < 640 ? 12 : 32;
    const stageBottomOffset = window.innerWidth < 640 ? 24 : 40;
    const stageCenterX = window.innerWidth - stageRightOffset - stageW / 2;
    const stageCenterY = window.innerHeight - stageBottomOffset - stageW / 2;

    const tr = targetRectRef.current;
    const destX = tr
      ? tr.left + tr.width / 2 - stageCenterX
      : 30;
    const destY = tr
      ? tr.top + tr.height / 2 - stageCenterY
      : -window.innerHeight * 0.75;

    const compileShader = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };

    const createProgram = (vsSrc: string, fsSrc: string) => {
      const prog = gl.createProgram()!;
      gl.attachShader(prog, compileShader(gl.VERTEX_SHADER, vsSrc));
      gl.attachShader(prog, compileShader(gl.FRAGMENT_SHADER, fsSrc));
      gl.linkProgram(prog);
      return prog;
    };

    const meshProg = createProgram(MESH_VERT, MESH_FRAG);
    const fireProg = createProgram(FIRE_VERT, FIRE_FRAG);

    const createBuffers = (mesh: MeshData) => {
      const vbo = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      const nbo = gl.createBuffer()!;
      gl.bindBuffer(gl.ARRAY_BUFFER, nbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      const ibo = gl.createBuffer()!;
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      return { vbo, nbo, ibo, count: mesh.indices.length };
    };

    // Authentic Deep Shinwari Wrought-Iron Karahi Profile (Smooth full bowl + rolled rim)
    const karahiMesh = createBuffers(
      buildLathe([
        [0.01, -0.58],
        [0.44, -0.54],
        [0.84, -0.37],
        [1.13, -0.09],
        [1.26, 0.24],
        [1.34, 0.29],
        [1.35, 0.35],
        [1.24, 0.35],
        [1.16, 0.24],
        [1.01, -0.08],
        [0.72, -0.34],
        [0.36, -0.47],
        [0.01, -0.49],
      ], 84)
    );

    const lidMesh = createBuffers(
      buildLathe([
        [1.26, 0.0],
        [1.28, 0.05],
        [1.12, 0.14],
        [0.82, 0.29],
        [0.44, 0.40],
        [0.01, 0.44],
      ], 84)
    );

    const sideHandleMesh = createBuffers(buildHalfTorus(0.23, 0.045, -0.35, Math.PI + 0.35));
    const lidHandleMesh = createBuffers(buildHalfTorus(0.17, 0.036, 0, Math.PI));
    const trayMesh = createBuffers(buildTrayMesh(48));
    const botiMeshes = [
      createBuffers(buildBotiMesh(1.2)),
      createBuffers(buildBotiMesh(2.5)),
      createBuffers(buildBotiMesh(3.9)),
      createBuffers(buildBotiMesh(5.1)),
      createBuffers(buildBotiMesh(6.4)),
      createBuffers(buildBotiMesh(7.8)),
    ];

    const fireQuad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, fireQuad);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );

    const drawMesh = (
      buffers: ReturnType<typeof createBuffers>,
      mvp: Mat4,
      model: Mat4,
      baseColor: [number, number, number],
      rimColor: [number, number, number],
      fireBoost: number,
      emissive = 0,
      isMeat = false
    ) => {
      const aPos = gl.getAttribLocation(meshProg, "a_pos");
      const aNorm = gl.getAttribLocation(meshProg, "a_norm");

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.vbo);
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.nbo);
      gl.enableVertexAttribArray(aNorm);
      gl.vertexAttribPointer(aNorm, 3, gl.FLOAT, false, 0, 0);

      gl.uniformMatrix4fv(gl.getUniformLocation(meshProg, "u_mvp"), false, mvp);
      gl.uniformMatrix4fv(gl.getUniformLocation(meshProg, "u_model"), false, model);
      gl.uniform3fv(gl.getUniformLocation(meshProg, "u_baseColor"), baseColor);
      gl.uniform3fv(gl.getUniformLocation(meshProg, "u_rimColor"), rimColor);
      gl.uniform1f(gl.getUniformLocation(meshProg, "u_fireBoost"), fireBoost);
      gl.uniform1f(gl.getUniformLocation(meshProg, "u_emissive"), emissive);
      gl.uniform1f(gl.getUniformLocation(meshProg, "u_isMeat"), isMeat ? 1.0 : 0.0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.ibo);
      gl.drawElements(gl.TRIANGLES, buffers.count, gl.UNSIGNED_SHORT, 0);
    };

    const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = (x: number) =>
      x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

    const TOTAL_MS = 2700;
    const startTime = performance.now();
    let rafId = 0;

    const render = (now: number) => {
      const elapsed = now - startTime;
      const p = Math.min(elapsed / TOTAL_MS, 1);

      if (p < 0.16) {
        updatePhase("Heating Wrought-Iron Karahi...");
      } else if (p < 0.52) {
        updatePhase(`Searing ${activeDispatch.name}...`);
      } else if (p < 0.68) {
        updatePhase("Sealing Hot Karahi...");
      } else {
        updatePhase("Added to Your Order!");
      }

      if (stageRef.current) {
        if (p < 0.12) {
          const enter = easeOutCubic(p / 0.12);
          stageRef.current.style.opacity = String(enter);
          stageRef.current.style.transform = `translate3d(0px, 0px, 0px) scale(${0.8 + enter * 0.2})`;
        } else if (p < 0.68) {
          stageRef.current.style.opacity = "1";
          stageRef.current.style.transform = "translate3d(0px, 0px, 0px) scale(1)";
        } else {
          const fly = easeInOutCubic((p - 0.68) / 0.32);
          const tx = destX * fly;
          const ty = destY * fly;
          const sc = 1 - fly * 0.85;
          const op = p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1;
          stageRef.current.style.opacity = String(Math.max(0, op));
          stageRef.current.style.transform = `translate3d(${tx}px, ${ty}px, 0px) scale(${sc})`;
        }
      }

      // Dish card appears safely inside upper-left of stage
      if (dishRef.current) {
        if (p >= 0.05 && p <= 0.54) {
          const dp = (p - 0.05) / 0.49;
          const op = dp < 0.18 ? dp / 0.18 : dp > 0.8 ? (1 - dp) / 0.2 : 1;
          dishRef.current.style.opacity = String(Math.max(0, op));
          dishRef.current.style.transform = `scale(${0.94 + Math.sin(dp * Math.PI) * 0.08})`;
        } else {
          dishRef.current.style.opacity = "0";
        }
      }

      // Lid opens 0..0.16, stays open 0.16..0.52, closes 0.52..0.67
      let lidLift = 0;
      let lidTilt = 0;
      if (p < 0.16) {
        const k = easeOutCubic(p / 0.16);
        lidLift = k * 1.05;
        lidTilt = -k * 0.30;
      } else if (p < 0.52) {
        lidLift = 1.05;
        lidTilt = -0.30;
      } else if (p < 0.67) {
        const k = 1 - easeInOutCubic((p - 0.52) / 0.15);
        lidLift = k * 1.05;
        lidTilt = -k * 0.30;
      }

      const fireIntensity = p >= 0.35 && p < 0.72 ? 1.25 : 0.9;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // Fire beneath Karahi
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(fireProg);
      gl.bindBuffer(gl.ARRAY_BUFFER, fireQuad);
      const fPos = gl.getAttribLocation(fireProg, "a_pos");
      gl.enableVertexAttribArray(fPos);
      gl.vertexAttribPointer(fPos, 2, gl.FLOAT, false, 0, 0);
      gl.uniform1f(gl.getUniformLocation(fireProg, "u_time"), elapsed * 0.001);
      gl.uniform1f(gl.getUniformLocation(fireProg, "u_intensity"), fireIntensity);
      gl.viewport(0, 0, canvas.width, Math.floor(canvas.height * 0.54));
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // 3D Karahi + Tray + Meat Botiyan (Camera pulled back to -6.2 so 100% fits inside frame)
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(meshProg);

      const proj = mat4Perspective((34 * Math.PI) / 180, 1, 0.1, 30);
      let view = mat4Identity();
      view = mat4Translate(view, 0.22, -0.18, -6.2);
      view = mat4RotateX(view, 0.36);

      const spinAngle = Math.sin(elapsed * 0.0014) * 0.18 + p * 0.25;
      const baseModel = mat4RotateY(mat4Identity(), spinAngle);

      const ironBase: [number, number, number] = [0.13, 0.12, 0.12];
      const goldRim: [number, number, number] = [0.96, 0.62, 0.18];

      drawMesh(
        karahiMesh,
        mat4Multiply(proj, mat4Multiply(view, baseModel)),
        baseModel,
        ironBase,
        goldRim,
        fireIntensity * 0.78
      );

      let leftHandle = mat4Translate(baseModel, -1.27, 0.27, 0);
      leftHandle = mat4RotateZ(leftHandle, Math.PI * 0.38);
      drawMesh(
        sideHandleMesh,
        mat4Multiply(proj, mat4Multiply(view, leftHandle)),
        leftHandle,
        [0.18, 0.16, 0.14],
        goldRim,
        fireIntensity * 0.45
      );

      let rightHandle = mat4Translate(baseModel, 1.27, 0.27, 0);
      rightHandle = mat4RotateZ(rightHandle, -Math.PI * 0.38);
      drawMesh(
        sideHandleMesh,
        mat4Multiply(proj, mat4Multiply(view, rightHandle)),
        rightHandle,
        [0.18, 0.16, 0.14],
        goldRim,
        fireIntensity * 0.45
      );

      // 3D Serving Tray lifting from dish card (upper-left) and pouring sculpted botiyan into Karahi
      if (p >= 0.10 && p <= 0.52) {
        const tp = (p - 0.10) / 0.42;
        const moveK = easeInOutCubic(Math.min(1, tp * 1.45));
        const trayX = -1.65 + moveK * 1.45;
        const trayY = 0.85 + Math.sin(Math.min(1, tp * 1.35) * Math.PI) * 0.55;
        const tiltK = tp > 0.42 ? Math.min(1, (tp - 0.42) / 0.28) : 0;
        const trayTilt = -tiltK * 0.68;

        let trayModel = mat4Translate(baseModel, trayX, trayY, 0.18);
        trayModel = mat4RotateZ(trayModel, trayTilt);
        drawMesh(
          trayMesh,
          mat4Multiply(proj, mat4Multiply(view, trayModel)),
          trayModel,
          [0.54, 0.37, 0.21],
          [0.98, 0.76, 0.38],
          0.30
        );

        const botiOffsets: Array<[number, number, number]> = [
          [-0.22, 0.08, 0.08],
          [0.06, 0.10, -0.10],
          [0.22, 0.09, 0.09],
          [-0.10, 0.12, 0.14],
          [0.11, 0.10, 0.02],
          [-0.02, 0.13, -0.02],
        ];
        botiOffsets.forEach(([bx, by, bz], idx) => {
          const dropK =
            tp > 0.44
              ? easeInOutCubic(Math.min(1, Math.max(0, tp - 0.44 - idx * 0.035) / 0.32))
              : 0;
          const bX = trayX + bx * (1 - dropK * 0.55) + dropK * 0.22;
          const bY = trayY + by - dropK * (trayY - 0.06);
          const bZ = 0.18 + bz * (1 - dropK * 0.45);
          let bModel = mat4Translate(baseModel, bX, bY, bZ);
          bModel = mat4RotateY(bModel, idx * 1.05 + dropK * 1.6);
          bModel = mat4RotateX(bModel, dropK * 1.2);
          drawMesh(
            botiMeshes[idx],
            mat4Multiply(proj, mat4Multiply(view, bModel)),
            bModel,
            [0.52, 0.20, 0.08],
            [0.95, 0.55, 0.18],
            fireIntensity * 0.5,
            0.05,
            true
          );
        });
      }

      let lidModel = mat4Translate(baseModel, 0, 0.29 + lidLift, 0);
      lidModel = mat4RotateX(lidModel, lidTilt);
      drawMesh(
        lidMesh,
        mat4Multiply(proj, mat4Multiply(view, lidModel)),
        lidModel,
        [0.16, 0.15, 0.15],
        goldRim,
        fireIntensity * 0.35
      );

      const lidTopHandle = mat4Translate(lidModel, 0, 0.41, 0);
      drawMesh(
        lidHandleMesh,
        mat4Multiply(proj, mat4Multiply(view, lidTopHandle)),
        lidTopHandle,
        [0.64, 0.47, 0.19],
        [1.0, 0.86, 0.42],
        0.2
      );

      if (p < 1) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeDispatch?.id]);

  if (!activeDispatch) return null;

  return (
    <div
      aria-live="polite"
      className="fixed inset-0 pointer-events-none z-[90] overflow-hidden"
    >
      <div className="absolute inset-0 bg-black/30 backdrop-blur-[1px]" />

      <div
        ref={stageRef}
        style={{ opacity: 0, willChange: "transform, opacity" }}
        className="fixed right-3 sm:right-8 bottom-6 sm:bottom-10 w-[350px] h-[350px] sm:w-[460px] sm:h-[460px] flex items-center justify-center"
      >
        <canvas ref={webglRef} className="w-full h-full" />

        {/* Dish Image Card inside upper-left of stage where 3D Tray rises */}
        <div
          ref={dishRef}
          style={{ opacity: 0, willChange: "transform, opacity" }}
          className="absolute left-3 sm:left-6 top-8 sm:top-12 w-16 h-16 sm:w-20 sm:h-20 rounded-2xl overflow-hidden shadow-[0_14px_35px_rgba(249,115,22,0.5)] ring-2 ring-amber-400/80 bg-zinc-900"
        >
          <img
            src={activeDispatch.image || "/images/shinwari-logo.png"}
            alt={activeDispatch.name}
            className="w-full h-full object-cover"
          />
        </div>

        <div className="absolute bottom-1 left-1/2 -translate-x-1/2 whitespace-nowrap px-4 py-1.5 rounded-full bg-black/80 border border-amber-500/45 text-amber-300 text-xs font-bold tracking-wide shadow-lg">
          {phaseLabel}
        </div>
      </div>
    </div>
  );
}
