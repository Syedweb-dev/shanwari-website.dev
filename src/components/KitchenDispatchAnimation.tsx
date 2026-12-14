"use client";

import { useEffect, useRef, useState } from "react";

export interface KitchenDispatchPayload {
  id: number;
  image: string;
  name: string;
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

function mat4Perspective(fovRad: number, aspect: number, near: number, far: number): Mat4 {
  const f = 1.0 / Math.tan(fovRad * 0.5);
  const nf = 1 / (near - far);
  const m = new Float32Array(16);
  m[0] = f / aspect;
  m[5] = f;
  m[10] = (far + near) * nf;
  m[11] = -1;
  m[14] = 2 * far * near * nf;
  return m;
}

function mat4Multiply(a: Mat4, b: Mat4): Mat4 {
  const out = new Float32Array(16);
  for (let i = 0; i < 4; i++) {
    const ai0 = a[i], ai1 = a[i + 4], ai2 = a[i + 8], ai3 = a[i + 12];
    out[i] = ai0 * b[0] + ai1 * b[1] + ai2 * b[2] + ai3 * b[3];
    out[i + 4] = ai0 * b[4] + ai1 * b[5] + ai2 * b[6] + ai3 * b[7];
    out[i + 8] = ai0 * b[8] + ai1 * b[9] + ai2 * b[10] + ai3 * b[11];
    out[i + 12] = ai0 * b[12] + ai1 * b[13] + ai2 * b[14] + ai3 * b[15];
  }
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

function mat4Scale(m: Mat4, sx: number, sy: number, sz: number): Mat4 {
  const s = mat4Identity();
  s[0] = sx;
  s[5] = sy;
  s[10] = sz;
  return mat4Multiply(m, s);
}

interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

function buildLathe(profile: [number, number][], radialSegs = 84): MeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  const profileNormals: [number, number][] = profile.map((_, i) => {
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(profile.length - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dr, dy) || 1;
    return [dy / len, -dr / len];
  });

  for (let i = 0; i < profile.length; i++) {
    const [r, y] = profile[i];
    const [nr, ny] = profileNormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const theta = (j / radialSegs) * Math.PI * 2;
      const ct = Math.cos(theta);
      const st = Math.sin(theta);
      pos.push(r * ct, y, r * st);
      norm.push(nr * ct, ny, nr * st);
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
  uSegs = 32,
  vSegs = 18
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

function buildSphere(radius: number, latSegs = 10, lonSegs = 14): MeshData {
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
      const nx = st * cp;
      const ny = ct;
      const nz = st * sp;
      pos.push(nx * radius, ny * radius * 0.65, nz * radius);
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

// Hammered Copper/Steel Serving Tray Mesh
function buildTrayMesh(radialSegs = 40): MeshData {
  const profile: Array<[number, number]> = [
    [0.0, 0.0],
    [0.52, 0.0],
    [0.64, 0.08],
    [0.66, 0.11],
    [0.59, 0.09],
    [0.49, 0.025],
    [0.0, 0.025],
  ];
  return buildLathe(profile, radialSegs);
}

// Sculpted Organic 3D Meat Chunk (Boti) — asymmetric, seared silhouette (not a sphere)
function buildBotiMesh(seed = 1, latSegs = 14, lonSegs = 18): MeshData {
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
        0.22 * Math.sin(phi * 2.0 + seed * 1.7) * st +
        0.16 * Math.cos(theta * 3.0 + seed * 2.3) +
        0.11 * Math.sin(phi * 3.0 - theta * 2.0 + seed);
      const rx = 0.21 * lump;
      const ry = 0.14 * lump;
      const rz = 0.16 * lump;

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
  void main() {
    vec4 wp = u_model * vec4(a_pos, 1.0);
    v_worldPos = wp.xyz;
    v_norm = mat3(u_model) * a_norm;
    gl_Position = u_mvp * vec4(a_pos, 1.0);
  }
`;

const MESH_FRAG = `
  precision highp float;
  varying vec3 v_norm;
  varying vec3 v_worldPos;
  uniform vec3 u_baseColor;
  uniform vec3 u_rimColor;
  uniform float u_fireBoost;
  uniform float u_emissive;

  float hash3(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }

  void main() {
    vec3 N = normalize(v_norm);
    vec3 V = normalize(vec3(0.0, 1.1, 3.6) - v_worldPos);

    float hammer = hash3(floor(v_worldPos * 26.0)) * 0.08;
    N = normalize(N + vec3(hammer, hammer * 0.5, -hammer));

    vec3 L1 = normalize(vec3(2.2, 3.4, 2.5));
    float diff1 = max(dot(N, L1), 0.0);
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 34.0);

    vec3 L2 = normalize(vec3(-2.6, 1.6, 1.8));
    float diff2 = max(dot(N, L2), 0.0) * 0.35;

    vec3 Lfire = normalize(vec3(0.0, -1.8, 0.2) - v_worldPos);
    float fireBounce = max(dot(N, Lfire), 0.0) * (0.65 + u_fireBoost * 0.85);

    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    vec3 col = u_baseColor * (0.28 + diff1 * 0.85 + diff2);
    col += vec3(1.0, 0.85, 0.55) * spec1 * 0.55;
    col += vec3(1.0, 0.38, 0.06) * fireBounce * 0.85;
    col += u_rimColor * fresnel * 0.55;
    col += u_baseColor * u_emissive;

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
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p = p * 2.05 + vec2(1.4, 5.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = v_uv;
    float cx = (uv.x - 0.5) * 2.1;
    float radialMask = exp(-cx * cx * 2.4);

    float t = u_time * 2.4;
    float sway = sin(uv.y * 4.0 - t * 0.7) * 0.12;
    float n = fbm(vec2((uv.x + sway) * 5.5, uv.y * 3.4 - t));

    float shape = (1.0 - uv.y) * 1.15 + n * 0.72 - 0.42;
    shape *= radialMask * smoothstep(0.0, 0.14, uv.y);
    float flame = pow(clamp(shape, 0.0, 1.0), 1.35) * u_intensity;

    vec3 c1 = vec3(0.65, 0.06, 0.01);
    vec3 c2 = vec3(1.0, 0.36, 0.04);
    vec3 c3 = vec3(1.0, 0.82, 0.22);
    vec3 col = mix(c1, c2, smoothstep(0.05, 0.45, flame));
    col = mix(col, c3, smoothstep(0.45, 0.9, flame));

    float alpha = clamp(flame * 1.3, 0.0, 1.0);
    gl_FragColor = vec4(col * alpha, alpha);
  }
`;

export default function KitchenDispatchAnimation({
  activeDispatch,
  targetRect,
}: KitchenDispatchAnimationProps) {
  const webglRef = useRef<HTMLCanvasElement>(null);
  const [phaseLabel, setPhaseLabel] = useState("Opening Karahi...");
  const [dishStyle, setDishStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const [meatPiecesStyle, setMeatPiecesStyle] = useState<React.CSSProperties>({ opacity: 0 });
  const [stageStyle, setStageStyle] = useState<React.CSSProperties>({
    opacity: 0,
    transform: "translate(-50%, -50%) scale(0.75)",
  });

  useEffect(() => {
    if (!activeDispatch) return;

    const canvas = webglRef.current;
    if (!canvas) return;

    const gl = canvas.getContext("webgl", {
      alpha: true,
      premultipliedAlpha: true,
      antialias: true,
    });

    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const size = window.innerWidth < 640 ? 340 : 440;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    let rafId = 0;
    const startTime = performance.now();
    const TOTAL_MS = 3250;

    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const stageCenterX = window.innerWidth - (window.innerWidth < 640 ? 185 : 260);
    const stageCenterY = window.innerHeight - (window.innerWidth < 640 ? 195 : 250);
    const destX = targetRect
      ? targetRect.left + targetRect.width / 2 - stageCenterX
      : 40;
    const destY = targetRect
      ? targetRect.top + targetRect.height / 2 - stageCenterY
      : -window.innerHeight * 0.72;

    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    };

    const mVS = compile(gl.VERTEX_SHADER, MESH_VERT);
    const mFS = compile(gl.FRAGMENT_SHADER, MESH_FRAG);
    const meshProg = gl.createProgram();
    if (!mVS || !mFS || !meshProg) return;
    gl.attachShader(meshProg, mVS);
    gl.attachShader(meshProg, mFS);
    gl.linkProgram(meshProg);

    const fVS = compile(gl.VERTEX_SHADER, FIRE_VERT);
    const fFS = compile(gl.FRAGMENT_SHADER, FIRE_FRAG);
    const fireProg = gl.createProgram();
    if (!fVS || !fFS || !fireProg) return;
    gl.attachShader(fireProg, fVS);
    gl.attachShader(fireProg, fFS);
    gl.linkProgram(fireProg);

    const createBuffers = (mesh: MeshData) => {
      const vbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STATIC_DRAW);

      const nbo = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, nbo);
      gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STATIC_DRAW);

      const ibo = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);

      return { vbo, nbo, ibo, count: mesh.indices.length };
    };

    const karahiMesh = createBuffers(
      buildLathe([
        [0.01, -0.58],
        [0.42, -0.54],
        [0.82, -0.38],
        [1.12, -0.10],
        [1.26, 0.24],
        [1.33, 0.28],
        [1.34, 0.34],
        [1.24, 0.34],
        [1.16, 0.24],
        [1.00, -0.08],
        [0.72, -0.34],
        [0.36, -0.47],
        [0.01, -0.49],
      ])
    );

    const lidMesh = createBuffers(
      buildLathe([
        [1.26, 0.0],
        [1.28, 0.05],
        [1.12, 0.14],
        [0.82, 0.28],
        [0.44, 0.39],
        [0.01, 0.43],
      ])
    );

    const sideHandleMesh = createBuffers(buildHalfTorus(0.24, 0.048, -0.4, Math.PI + 0.4));
    const lidHandleMesh = createBuffers(buildHalfTorus(0.18, 0.038, 0, Math.PI));
    const trayMesh = createBuffers(buildTrayMesh(44));
    const botiMeshes = [
      createBuffers(buildBotiMesh(1.3)),
      createBuffers(buildBotiMesh(2.7)),
      createBuffers(buildBotiMesh(4.1)),
      createBuffers(buildBotiMesh(5.5)),
      createBuffers(buildBotiMesh(6.9)),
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
      emissive = 0.0
    ) => {
      const posLoc = gl.getAttribLocation(meshProg, "a_pos");
      const normLoc = gl.getAttribLocation(meshProg, "a_norm");

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.vbo);
      gl.enableVertexAttribArray(posLoc);
      gl.vertexAttribPointer(posLoc, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ARRAY_BUFFER, buffers.nbo);
      gl.enableVertexAttribArray(normLoc);
      gl.vertexAttribPointer(normLoc, 3, gl.FLOAT, false, 0, 0);

      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, buffers.ibo);

      gl.uniformMatrix4fv(gl.getUniformLocation(meshProg, "u_mvp"), false, mvp);
      gl.uniformMatrix4fv(gl.getUniformLocation(meshProg, "u_model"), false, model);
      gl.uniform3fv(gl.getUniformLocation(meshProg, "u_baseColor"), baseColor);
      gl.uniform3fv(gl.getUniformLocation(meshProg, "u_rimColor"), rimColor);
      gl.uniform1f(gl.getUniformLocation(meshProg, "u_fireBoost"), fireBoost);
      gl.uniform1f(gl.getUniformLocation(meshProg, "u_emissive"), emissive);

      gl.drawElements(gl.TRIANGLES, buffers.count, gl.UNSIGNED_SHORT, 0);
    };

    const easeOutCubic = (x: number) => 1 - Math.pow(1 - x, 3);
    const easeInOutCubic = (x: number) =>
      x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;

    const coalOffsets: [number, number, number, number][] = [
      [-0.55, -0.78, 0.15, 1.0],
      [-0.22, -0.82, 0.34, 0.88],
      [0.14, -0.80, 0.28, 1.05],
      [0.50, -0.77, 0.08, 0.92],
      [-0.36, -0.80, -0.25, 0.95],
      [0.28, -0.81, -0.24, 0.9],
      [0.0, -0.84, 0.0, 1.15],
    ];

    const render = (now: number) => {
      const elapsed = now - startTime;
      const p = Math.min(elapsed / TOTAL_MS, 1);

      if (p < 0.18) {
        setPhaseLabel("Opening 3D Karahi...");
      } else if (p < 0.50) {
        setPhaseLabel(`Adding ${activeDispatch.name}...`);
      } else if (p < 0.68) {
        setPhaseLabel("Sealing Hot Karahi...");
      } else {
        setPhaseLabel("Added to Your Order!");
      }

      if (p < 0.12) {
        const enter = easeOutCubic(p / 0.12);
        setStageStyle({
          opacity: enter,
          transform: `translate(0px, 0px) scale(${0.78 + enter * 0.22})`,
        });
      } else if (p < 0.68) {
        setStageStyle({
          opacity: 1,
          transform: "translate(0px, 0px) scale(1)",
        });
      } else {
        const fly = easeInOutCubic((p - 0.68) / 0.32);
        const tx = destX * fly;
        const ty = destY * fly;
        const sc = 1 - fly * 0.84;
        const op = p > 0.88 ? 1 - (p - 0.88) / 0.12 : 1;
        setStageStyle({
          opacity: Math.max(0, op),
          transform: `translate(${tx}px, ${ty}px) scale(${sc})`,
        });
      }

      // Dish image appears on left of Karahi; 3D Tray + Meat Botiyan lift out of it into Karahi
      if (p >= 0.08 && p <= 0.42) {
        const dp = (p - 0.08) / 0.34;
        const op = dp < 0.2 ? dp * 5 : dp > 0.78 ? (1 - dp) / 0.22 : 1;
        setDishStyle({
          opacity: Math.max(0, op),
          transform: `translate(-140px, -65px) scale(${0.92 + Math.sin(dp * Math.PI) * 0.08})`,
        });
      } else {
        setDishStyle({ opacity: 0 });
      }
      setMeatPiecesStyle({ opacity: 0 });

      // Lid opens 0..0.18, stays open 0.18..0.50, closes 0.50..0.66
      let lidLift = 0;
      let lidTilt = 0;
      if (p < 0.18) {
        const k = easeOutCubic(p / 0.18);
        lidLift = k * 0.95;
        lidTilt = -k * 0.32;
      } else if (p < 0.50) {
        lidLift = 0.95;
        lidTilt = -0.32;
      } else if (p < 0.66) {
        const k = 1 - easeInOutCubic((p - 0.50) / 0.16);
        lidLift = k * 0.95;
        lidTilt = -k * 0.32;
      }

      const fireIntensity = p >= 0.45 && p < 0.72 ? 1.15 : 0.82;

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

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
      gl.viewport(0, 0, canvas.width, Math.floor(canvas.height * 0.56));
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(meshProg);

      const proj = mat4Perspective((38 * Math.PI) / 180, 1, 0.1, 25);
      let view = mat4Identity();
      view = mat4Translate(view, 0, -0.15, -4.65);
      view = mat4RotateX(view, 0.38);

      const spinAngle = Math.sin(elapsed * 0.0014) * 0.20 + p * 0.3;
      const baseModel = mat4RotateY(mat4Identity(), spinAngle);

      const ironBase: [number, number, number] = [0.13, 0.12, 0.12];
      const goldRim: [number, number, number] = [0.95, 0.62, 0.18];

      drawMesh(
        karahiMesh,
        mat4Multiply(proj, mat4Multiply(view, baseModel)),
        baseModel,
        ironBase,
        goldRim,
        fireIntensity * 0.7
      );

      let leftHandle = mat4Translate(baseModel, -1.27, 0.27, 0);
      leftHandle = mat4RotateZ(leftHandle, Math.PI * 0.38);
      drawMesh(
        sideHandleMesh,
        mat4Multiply(proj, mat4Multiply(view, leftHandle)),
        leftHandle,
        [0.18, 0.16, 0.14],
        goldRim,
        fireIntensity * 0.4
      );

      let rightHandle = mat4Translate(baseModel, 1.27, 0.27, 0);
      rightHandle = mat4RotateZ(rightHandle, -Math.PI * 0.38);
      drawMesh(
        sideHandleMesh,
        mat4Multiply(proj, mat4Multiply(view, rightHandle)),
        rightHandle,
        [0.18, 0.16, 0.14],
        goldRim,
        fireIntensity * 0.4
      );



      // 3D Serving Tray lifting from dish image (left) and pouring realistic meat botiyan into Karahi
      if (p >= 0.12 && p <= 0.50) {
        const tp = (p - 0.12) / 0.38;
        const moveK = easeInOutCubic(Math.min(1, tp * 1.45));
        const trayX = -1.35 + moveK * 1.15;
        const trayY = 0.55 + Math.sin(Math.min(1, tp * 1.35) * Math.PI) * 0.72;
        const tiltK = tp > 0.42 ? Math.min(1, (tp - 0.42) / 0.28) : 0;
        const trayTilt = -tiltK * 0.62;

        let trayModel = mat4Translate(baseModel, trayX, trayY, 0.15);
        trayModel = mat4RotateZ(trayModel, trayTilt);
        drawMesh(
          trayMesh,
          mat4Multiply(proj, mat4Multiply(view, trayModel)),
          trayModel,
          [0.52, 0.36, 0.20],
          [0.95, 0.72, 0.35],
          0.25
        );

        const botiOffsets: Array<[number, number, number]> = [
          [-0.18, 0.08, 0.06],
          [0.05, 0.10, -0.08],
          [0.18, 0.08, 0.08],
          [-0.08, 0.11, 0.12],
          [0.08, 0.09, 0.02],
        ];
        botiOffsets.forEach(([bx, by, bz], idx) => {
          const dropK = tp > 0.46 ? easeInOutCubic(Math.min(1, (tp - 0.46 - idx * 0.04) / 0.34)) : 0;
          const bX = trayX + bx * (1 - dropK * 0.55) + dropK * 0.22;
          const bY = trayY + by - dropK * (trayY - 0.08);
          const bZ = 0.15 + bz * (1 - dropK * 0.4);
          let bModel = mat4Translate(baseModel, bX, bY, bZ);
          bModel = mat4RotateY(bModel, idx * 1.1 + dropK * 1.8);
          bModel = mat4RotateX(bModel, dropK * 1.4);
          drawMesh(
            botiMeshes[idx],
            mat4Multiply(proj, mat4Multiply(view, bModel)),
            bModel,
            [0.44, 0.16, 0.08],
            [0.92, 0.52, 0.16],
            fireIntensity * 0.45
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
        [0.62, 0.45, 0.18],
        [1.0, 0.85, 0.4],
        0.2
      );

      if (p < 1) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [activeDispatch, targetRect]);

  if (!activeDispatch) return null;

  return (
    <div
      aria-live="polite"
      className="fixed inset-0 pointer-events-none z-[90] overflow-hidden"
    >
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[1px]" />

      <div
        style={stageStyle}
        className="fixed right-2 sm:right-10 bottom-6 sm:bottom-12 w-[320px] h-[320px] sm:w-[420px] sm:h-[420px] flex items-center justify-center"
      >
        <canvas ref={webglRef} className="w-full h-full" />

        <div
          style={dishStyle}
          className="absolute left-1/2 top-1/2 w-20 h-20 sm:w-24 sm:h-24 rounded-full overflow-hidden shadow-[0_18px_45px_rgba(249,115,22,0.55)] ring-2 ring-amber-400/80"
        >
          <img
            src={activeDispatch.image}
            alt={activeDispatch.name}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Sizzling Meat / Tikka Pieces Lifting & Dropping into Open Karahi */}
        <div
          style={meatPiecesStyle}
          className="absolute left-1/2 top-1/2 flex items-center justify-center gap-1.5 pointer-events-none"
        >
          <span className="h-5 w-6 rounded-[45%] bg-gradient-to-br from-amber-700 via-orange-800 to-stone-900 border border-amber-400/60 shadow-[0_0_12px_rgba(249,115,22,0.8)] rotate-12" />
          <span className="h-6 w-7 rounded-[42%] bg-gradient-to-br from-orange-700 via-red-900 to-stone-950 border border-amber-400/70 shadow-[0_0_16px_rgba(249,115,22,0.9)] -translate-y-2 -rotate-6" />
          <span className="h-5 w-6 rounded-[48%] bg-gradient-to-br from-amber-600 via-orange-900 to-stone-900 border border-amber-400/60 shadow-[0_0_12px_rgba(249,115,22,0.8)] -rotate-12" />
        </div>

        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-4 py-1.5 rounded-full bg-black/75 border border-amber-500/40 text-amber-300 text-xs font-bold tracking-wide shadow-lg">
          {phaseLabel}
        </div>
      </div>
    </div>
  );
}
