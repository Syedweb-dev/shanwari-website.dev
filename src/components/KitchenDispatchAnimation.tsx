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

// ---------------------------------------------------------------------------
// Minimal 3D Math Helpers (Zero external deps for fast Cloudflare builds)
// ---------------------------------------------------------------------------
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

// ---------------------------------------------------------------------------
// 3D Geometry Builders (Lathe for Karahi & Lid, Torus for Handles, Coals)
// ---------------------------------------------------------------------------
interface MeshData {
  positions: Float32Array;
  normals: Float32Array;
  indices: Uint16Array;
}

function buildLathe(profile: [number, number][], radialSegs = 56): MeshData {
  const pos: number[] = [];
  const norm: number[] = [];
  const idx: number[] = [];

  const profileNormals: [number, number][] = profile.map((_, i) => {
    const prev = profile[Math.max(0, i - 1)];
    const next = profile[Math.min(profile.length - 1, i + 1)];
    const dr = next[0] - prev[0];
    const dy = next[1] - prev[1];
    const len = Math.hypot(dr, dy) || 1;
    // Outward normal in (r, y) plane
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
  uSegs = 22,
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

function buildSphere(radius: number, latSegs = 12, lonSegs = 16): MeshData {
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

    // Hammered cast-iron micro texture
    float hammer = hash3(floor(v_worldPos * 26.0)) * 0.08;
    N = normalize(N + vec3(hammer, hammer * 0.5, -hammer));

    // Key studio warm top-right light
    vec3 L1 = normalize(vec3(2.2, 3.4, 2.5));
    float diff1 = max(dot(N, L1), 0.0);
    vec3 H1 = normalize(L1 + V);
    float spec1 = pow(max(dot(N, H1), 0.0), 34.0);

    // Cool subtle fill from left
    vec3 L2 = normalize(vec3(-2.6, 1.6, 1.8));
    float diff2 = max(dot(N, L2), 0.0) * 0.35;

    // Warm blazing charcoal fire light from directly below
    vec3 Lfire = normalize(vec3(0.0, -1.8, 0.2) - v_worldPos);
    float fireBounce = max(dot(N, Lfire), 0.0) * (0.65 + u_fireBoost * 0.85);

    // Metallic Fresnel rim highlight
    float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.0);

    vec3 col = u_baseColor * (0.28 + diff1 * 0.85 + diff2);
    col += vec3(1.0, 0.85, 0.55) * spec1 * 0.55;
    col += vec3(1.0, 0.38, 0.06) * fireBounce * 0.85;
    col += u_rimColor * fresnel * 0.55;
    col += u_baseColor * u_emissive;

    gl_FragColor = vec4(col, 1.0);
  }
`;

// ---------------------------------------------------------------------------
// Real-Time Volumetric Flame Shader (rendered underneath the 3D Karahi)
// ---------------------------------------------------------------------------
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
    float sway = (fbm(vec2(uv.x * 4.0, uv.y * 2.0 - t * 0.5)) - 0.5) * 0.25;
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
  const [phaseLabel, setPhaseLabel] = useState("Karahi Ready");
  const [dishStyle, setDishStyle] = useState<React.CSSProperties>({ opacity: 0 });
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

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = window.innerWidth < 640 ? 340 : 440;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    let rafId = 0;
    const startTime = performance.now();
    const TOTAL_MS = 4450;

    // Precompute target flight delta from screen center to Navbar Order button
    const centerX = window.innerWidth / 2;
    const centerY = window.innerHeight / 2;
    const destX = targetRect
      ? targetRect.left + targetRect.width / 2 - centerX
      : window.innerWidth * 0.36;
    const destY = targetRect
      ? targetRect.top + targetRect.height / 2 - centerY
      : -window.innerHeight * 0.42;

    if (!gl) return;

    const compile = (type: number, src: string) => {
      const s = gl.createShader(type);
      if (!s) return null;
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) return null;
      return s;
    };

    // Mesh program
    const mVS = compile(gl.VERTEX_SHADER, MESH_VERT);
    const mFS = compile(gl.FRAGMENT_SHADER, MESH_FRAG);
    const meshProg = gl.createProgram();
    if (!mVS || !mFS || !meshProg) return;
    gl.attachShader(meshProg, mVS);
    gl.attachShader(meshProg, mFS);
    gl.linkProgram(meshProg);

    // Fire program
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

    // High-detail Shinwari Karahi Bowl profile (outer -> rolled rim -> inner cavity)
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

    // Domed Iron Lid profile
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

    // Karahi side loop handle & lid top handle
    const sideHandleMesh = createBuffers(buildHalfTorus(0.24, 0.048, -0.4, Math.PI + 0.4));
    const lidHandleMesh = createBuffers(buildHalfTorus(0.18, 0.038, 0, Math.PI));

    // Glowing charcoal chunks + cooking meat/spice morsels
    const coalMesh = createBuffers(buildSphere(0.16, 10, 12));
    const morselMesh = createBuffers(buildSphere(0.11, 10, 12));

    // Quad for fire shader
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

      // Phase labels & 2D dish drop trajectory synced with 3D Karahi lid
      if (p < 0.16) {
        setPhaseLabel("Opening 3D Karahi...");
      } else if (p < 0.40) {
        setPhaseLabel(`Dropping ${activeDispatch.name}...`);
      } else if (p < 0.72) {
        setPhaseLabel("Sizzling on Live Charcoal...");
      } else {
        setPhaseLabel("Added to Your Order!");
      }

      // Stage container flight (stays center until p=0.72, then glides to Order btn)
      if (p < 0.10) {
        const enter = easeOutCubic(p / 0.10);
        setStageStyle({
          opacity: enter,
          transform: `translate(-50%, -50%) scale(${0.72 + enter * 0.28})`,
        });
      } else if (p < 0.72) {
        setStageStyle({
          opacity: 1,
          transform: "translate(-50%, -50%) scale(1)",
        });
      } else {
        const fly = easeInOutCubic((p - 0.72) / 0.28);
        const tx = destX * fly;
        const ty = destY * fly;
        const sc = 1 - fly * 0.84;
        const op = p > 0.90 ? 1 - (p - 0.90) / 0.10 : 1;
        setStageStyle({
          opacity: Math.max(0, op),
          transform: `translate(calc(-50% + ${tx}px), calc(-50% + ${ty}px)) scale(${sc})`,
        });
      }

      // Dish photo lifts from below, arcs into the open Karahi bowl, then disappears inside
      if (p >= 0.12 && p <= 0.44) {
        const dp = (p - 0.12) / 0.32;
        const arcY = dp < 0.45
          ? 170 - easeOutCubic(dp / 0.45) * 260
          : -90 + easeInOutCubic((dp - 0.45) / 0.55) * 105;
        const sc = dp < 0.45 ? 0.75 + dp * 0.5 : Math.max(0.28, 1.0 - (dp - 0.45) * 1.25);
        const op = dp > 0.80 ? 1 - (dp - 0.80) / 0.20 : Math.min(1, dp * 4);
        setDishStyle({
          opacity: Math.max(0, op),
          transform: `translate(-50%, calc(-50% + ${arcY}px)) scale(${sc}) rotate(${(dp - 0.5) * 14}deg)`,
        });
      } else {
        setDishStyle({ opacity: 0 });
      }

      // Lid animation: opens 0..0.16, stays open 0.16..0.48, closes 0.48..0.64
      let lidLift = 0;
      let lidTilt = 0;
      if (p < 0.16) {
        const k = easeOutCubic(p / 0.16);
        lidLift = k * 0.92;
        lidTilt = -k * 0.32;
      } else if (p < 0.48) {
        lidLift = 0.92 + Math.sin(elapsed * 0.006) * 0.03;
        lidTilt = -0.32;
      } else if (p < 0.64) {
        const k = 1 - easeInOutCubic((p - 0.48) / 0.16);
        lidLift = k * 0.92;
        lidTilt = -k * 0.32;
      }

      const cookingActive = p >= 0.36 && p < 0.74;
      const fireIntensity = cookingActive
        ? 1.18 + Math.sin(elapsed * 0.018) * 0.15
        : 0.75 + Math.sin(elapsed * 0.01) * 0.08;

      // Clear & setup WebGL viewport
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

      // 1. Draw real-time WebGL flames underneath the Karahi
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

      // 2. Draw 3D Karahi + Lid + Coals + Sizzling Morsels
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
      gl.useProgram(meshProg);

      const proj = mat4Perspective((38 * Math.PI) / 180, 1, 0.1, 25);
      let view = mat4Identity();
      view = mat4Translate(view, 0, -0.15, -4.65);
      view = mat4RotateX(view, 0.38);

      const spinAngle = Math.sin(elapsed * 0.0014) * 0.24 + p * 0.35;
      let baseModel = mat4Identity();
      baseModel = mat4RotateY(baseModel, spinAngle);

      // Sizzle vibration while cooking
      if (cookingActive) {
        baseModel = mat4Translate(
          baseModel,
          Math.sin(elapsed * 0.05) * 0.014,
          Math.cos(elapsed * 0.07) * 0.012,
          0
        );
      }

      const ironBase: [number, number, number] = [0.13, 0.12, 0.12];
      const goldRim: [number, number, number] = [0.95, 0.62, 0.18];

      // Draw Karahi Bowl
      drawMesh(
        karahiMesh,
        mat4Multiply(proj, mat4Multiply(view, baseModel)),
        baseModel,
        ironBase,
        goldRim,
        fireIntensity * 0.7
      );

      // Left & Right 3D Handles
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

      // Glowing 3D Charcoal Bed below Karahi
      coalOffsets.forEach(([cx, cy, cz, sc], idx) => {
        let coalM = mat4Translate(baseModel, cx, cy, cz);
        coalM = mat4RotateY(coalM, idx * 1.1);
        coalM = mat4Scale(coalM, sc, sc * 0.75, sc);
        const pulse = 0.55 + 0.35 * Math.sin(elapsed * 0.008 + idx);
        drawMesh(
          coalMesh,
          mat4Multiply(proj, mat4Multiply(view, coalM)),
          coalM,
          [0.24, 0.06, 0.02],
          [1.0, 0.42, 0.05],
          fireIntensity,
          pulse * 0.85
        );
      });

      // Sizzling meat/spice pieces tossing inside the Karahi after drop
      if (p > 0.32 && p < 0.68) {
        for (let m = 0; m < 6; m++) {
          const ang = (m / 6) * Math.PI * 2 + elapsed * 0.004;
          const rad = 0.35 + (m % 2) * 0.22;
          const bounce = Math.abs(Math.sin(elapsed * 0.012 + m * 1.3)) * 0.18;
          let morselM = mat4Translate(
            baseModel,
            Math.cos(ang) * rad,
            -0.06 + bounce,
            Math.sin(ang) * rad
          );
          morselM = mat4Scale(morselM, 1.1, 0.85, 1.0);
          drawMesh(
            morselMesh,
            mat4Multiply(proj, mat4Multiply(view, morselM)),
            morselM,
            m % 2 === 0 ? [0.58, 0.20, 0.08] : [0.76, 0.36, 0.10],
            [1.0, 0.7, 0.2],
            fireIntensity * 0.5,
            0.18
          );
        }
      }

      // 3D Domed Lid + Handle
      let lidModel = mat4Translate(baseModel, 0, 0.32 + lidLift, 0);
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
      {/* Subtle dark vignette behind the 3D Karahi so fire & iron rim pop */}
      <div className="absolute inset-0 bg-black/35 backdrop-blur-[1px]" />

      <div
        style={stageStyle}
        className="fixed left-1/2 top-1/2 w-[340px] h-[340px] sm:w-[440px] sm:h-[440px] flex items-center justify-center"
      >
        {/* Pure Transparent 3D WebGL Karahi + Charcoal Fire Canvas (Zero Card/Border) */}
        <canvas ref={webglRef} className="w-full h-full" />

        {/* Flying Dish Image that lifts & drops straight inside the open 3D Karahi */}
        <div
          style={dishStyle}
          className="absolute left-1/2 top-1/2 w-24 h-24 sm:w-28 sm:h-28 rounded-full overflow-hidden shadow-[0_18px_45px_rgba(249,115,22,0.55)] ring-2 ring-amber-400/80"
        >
          <img
            src={activeDispatch.image}
            alt={activeDispatch.name}
            className="w-full h-full object-cover"
          />
        </div>

        {/* Minimal Floating Status Pill below the 3D Karahi */}
        <div className="absolute -bottom-2 left-1/2 -translate-x-1/2 whitespace-nowrap px-4 py-1.5 rounded-full bg-black/75 border border-amber-500/40 text-amber-300 text-xs font-bold tracking-wide shadow-lg">
          {phaseLabel}
        </div>
      </div>
    </div>
  );
}
