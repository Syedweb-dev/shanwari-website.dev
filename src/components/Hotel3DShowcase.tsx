"use client";

import React, { useEffect, useRef, useState } from "react";
import { RotateCw, Move } from "lucide-react";

interface Hotel3DShowcaseProps {
  hotelName?: string;
  locationNote?: string;
}

interface Vec3 {
  x: number;
  y: number;
  z: number;
}

interface Face {
  pts: Vec3[];
  color: string;
  stroke?: string;
  emissive?: boolean;
}

function rotatePoint(p: Vec3, yaw: number, pitch: number): Vec3 {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const x1 = p.x * cy - p.z * sy;
  const z1 = p.x * sy + p.z * cy;

  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const y2 = p.y * cp - z1 * sp;
  const z2 = p.y * sp + z1 * cp;
  return { x: x1, y: y2, z: z2 };
}

function makeBox(
  cx: number,
  cy: number,
  cz: number,
  w: number,
  h: number,
  d: number,
  colors: { top: string; front: string; side: string; back?: string }
): Face[] {
  const hw = w / 2;
  const hh = h / 2;
  const hd = d / 2;
  const v = (dx: number, dy: number, dz: number): Vec3 => ({
    x: cx + dx,
    y: cy + dy,
    z: cz + dz,
  });

  return [
    // Front (+z)
    {
      pts: [v(-hw, -hh, hd), v(hw, -hh, hd), v(hw, hh, hd), v(-hw, hh, hd)],
      color: colors.front,
    },
    // Back (-z)
    {
      pts: [v(hw, -hh, -hd), v(-hw, -hh, -hd), v(-hw, hh, -hd), v(hw, hh, -hd)],
      color: colors.back || colors.front,
    },
    // Right (+x)
    {
      pts: [v(hw, -hh, hd), v(hw, -hh, -hd), v(hw, hh, -hd), v(hw, hh, hd)],
      color: colors.side,
    },
    // Left (-x)
    {
      pts: [v(-hw, -hh, -hd), v(-hw, -hh, hd), v(-hw, hh, hd), v(-hw, hh, -hd)],
      color: colors.side,
    },
    // Top (-y in screen-down coords)
    {
      pts: [v(-hw, -hh, -hd), v(hw, -hh, -hd), v(hw, -hh, hd), v(-hw, -hh, hd)],
      color: colors.top,
    },
  ];
}

export default function Hotel3DShowcase({
  hotelName = "Shinwari Hotel",
  locationNote = "Rawalpindi, Pakistan",
}: Hotel3DShowcaseProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const yawRef = useRef(-0.55);
  const pitchRef = useRef(0.32);
  const draggingRef = useRef(false);
  const lastPosRef = useRef({ x: 0, y: 0 });
  const autoRotateRef = useRef(true);
  const [interacted, setInteracted] = useState(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let time = 0;

    // Build architectural diorama faces
    const staticFaces: Face[] = [
      // Ground courtyard base
      ...makeBox(0, 1.05, 0, 5.2, 0.24, 4.2, {
        top: "#1b1f27",
        front: "#111318",
        side: "#0c0e12",
      }),
      // Stone patio steps
      ...makeBox(0, 0.88, 1.45, 2.4, 0.14, 1.0, {
        top: "#2c313d",
        front: "#1e222b",
        side: "#161920",
      }),
      // Main 2-story Shinwari building
      ...makeBox(0, 0.05, -0.2, 3.6, 1.65, 2.2, {
        top: "#231d19",
        front: "#2a211b",
        side: "#1e1713",
        back: "#191310",
      }),
      // Rooftop parapet trim
      ...makeBox(0, -0.82, -0.2, 3.76, 0.14, 2.34, {
        top: "#d97706",
        front: "#b45309",
        side: "#92400e",
      }),
      // Warm arched entrance canopy
      ...makeBox(0, 0.28, 1.05, 1.5, 0.16, 0.65, {
        top: "#b45309",
        front: "#f59e0b",
        side: "#92400e",
      }),
      // Entrance warm glowing doorway
      ...makeBox(0, 0.56, 0.92, 0.9, 0.68, 0.08, {
        top: "#fbbf24",
        front: "#fde68a",
        side: "#f59e0b",
      }),
      // Left & Right warm dining windows (ground & upper floor)
      ...makeBox(-1.15, 0.42, 0.92, 0.65, 0.46, 0.06, {
        top: "#fcd34d",
        front: "#f59e0b",
        side: "#d97706",
      }),
      ...makeBox(1.15, 0.42, 0.92, 0.65, 0.46, 0.06, {
        top: "#fcd34d",
        front: "#f59e0b",
        side: "#d97706",
      }),
      ...makeBox(-1.15, -0.32, 0.92, 0.65, 0.42, 0.06, {
        top: "#fcd34d",
        front: "#fbbf24",
        side: "#d97706",
      }),
      ...makeBox(0, -0.32, 0.92, 0.9, 0.42, 0.06, {
        top: "#fcd34d",
        front: "#fbbf24",
        side: "#d97706",
      }),
      ...makeBox(1.15, -0.32, 0.92, 0.65, 0.42, 0.06, {
        top: "#fcd34d",
        front: "#fbbf24",
        side: "#d97706",
      }),
      // Side Charcoal Grill Pavilion (Right side)
      ...makeBox(2.05, 0.52, 0.2, 0.75, 0.72, 1.35, {
        top: "#3f2e21",
        front: "#291d14",
        side: "#1f160f",
      }),
      // Glowing Charcoal Pit
      ...makeBox(2.05, 0.22, 0.2, 0.52, 0.14, 0.95, {
        top: "#ef4444",
        front: "#f97316",
        side: "#dc2626",
      }),
      // Rooftop Signboard Backing
      ...makeBox(0, -1.16, 0.55, 2.2, 0.42, 0.14, {
        top: "#18181b",
        front: "#111318",
        side: "#27272a",
      }),
      // Outdoor Terrace Tables (Left patio)
      ...makeBox(-1.95, 0.78, 0.65, 0.48, 0.26, 0.48, {
        top: "#d97706",
        front: "#78350f",
        side: "#451a03",
      }),
      ...makeBox(-1.95, 0.78, -0.15, 0.48, 0.26, 0.48, {
        top: "#d97706",
        front: "#78350f",
        side: "#451a03",
      }),
    ];

    const render = () => {
      time += 0.025;
      if (autoRotateRef.current && !draggingRef.current) {
        yawRef.current += 0.0045;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.floor(rect.width * dpr));
      const h = Math.max(240, Math.floor(rect.height * dpr));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }

      ctx.clearRect(0, 0, w, h);

      // Night sky + warm charcoal glow backdrop
      const bg = ctx.createRadialGradient(w * 0.5, h * 0.48, w * 0.05, w * 0.5, h * 0.5, w * 0.65);
      bg.addColorStop(0, "rgba(245, 158, 11, 0.18)");
      bg.addColorStop(0.55, "rgba(24, 24, 27, 0.92)");
      bg.addColorStop(1, "rgba(9, 11, 16, 1)");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      const fov = Math.min(w, h) * 0.92;
      const camDist = 6.3;

      const project = (p: Vec3) => {
        const r = rotatePoint(p, yawRef.current, pitchRef.current);
        const z = r.z + camDist;
        const scale = fov / Math.max(z, 0.5);
        return {
          x: w * 0.5 + r.x * scale,
          y: h * 0.53 + r.y * scale,
          z,
        };
      };

      // Painter's algorithm sort by average depth
      const projected = staticFaces
        .map((face) => {
          const pts2d = face.pts.map(project);
          const avgZ = pts2d.reduce((sum, pt) => sum + pt.z, 0) / pts2d.length;
          return { face, pts2d, avgZ };
        })
        .sort((a, b) => b.avgZ - a.avgZ);

      for (const { face, pts2d } of projected) {
        ctx.beginPath();
        ctx.moveTo(pts2d[0].x, pts2d[0].y);
        for (let i = 1; i < pts2d.length; i++) {
          ctx.lineTo(pts2d[i].x, pts2d[i].y);
        }
        ctx.closePath();
        ctx.fillStyle = face.color;
        ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,0.08)";
        ctx.lineWidth = Math.max(1, dpr * 0.8);
        ctx.stroke();
      }

      // Floating glowing embers rising from the right-side charcoal grill
      for (let i = 0; i < 12; i++) {
        const phase = (time * 0.7 + i * 0.27) % 1;
        const emberPt = project({
          x: 2.05 + Math.sin(time * 2 + i) * 0.16,
          y: 0.15 - phase * 1.15,
          z: 0.2 + Math.cos(time * 1.7 + i) * 0.22,
        });
        const alpha = (1 - phase) * 0.85;
        ctx.beginPath();
        ctx.arc(emberPt.x, emberPt.y, (2.2 - phase * 1.2) * dpr, 0, Math.PI * 2);
        ctx.fillStyle = `rgba(251, 146, 60, ${alpha})`;
        ctx.fill();
      }

      // Rooftop 3D Label projected onto signboard center
      const signCenter = project({ x: 0, y: -1.16, z: 0.65 });
      if (signCenter.z < camDist + 1.2) {
        ctx.save();
        ctx.font = `800 ${Math.round(13 * dpr)}px sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillStyle = "#fbbf24";
        ctx.shadowColor = "rgba(245, 158, 11, 0.8)";
        ctx.shadowBlur = 10 * dpr;
        ctx.fillText(hotelName.toUpperCase().slice(0, 18), signCenter.x, signCenter.y);
        ctx.restore();
      }

      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [hotelName]);

  const startDrag = (clientX: number, clientY: number) => {
    draggingRef.current = true;
    autoRotateRef.current = false;
    setInteracted(true);
    lastPosRef.current = { x: clientX, y: clientY };
  };

  const moveDrag = (clientX: number, clientY: number) => {
    if (!draggingRef.current) return;
    const dx = clientX - lastPosRef.current.x;
    const dy = clientY - lastPosRef.current.y;
    lastPosRef.current = { x: clientX, y: clientY };
    yawRef.current += dx * 0.008;
    pitchRef.current = Math.max(-0.25, Math.min(0.75, pitchRef.current + dy * 0.006));
  };

  const endDrag = () => {
    draggingRef.current = false;
  };

  return (
    <div className="relative h-72 sm:h-96 w-full bg-zinc-950 overflow-hidden select-none">
      <canvas
        ref={canvasRef}
        onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
        onMouseMove={(e) => moveDrag(e.clientX, e.clientY)}
        onMouseUp={endDrag}
        onMouseLeave={endDrag}
        onTouchStart={(e) => {
          if (e.touches[0]) startDrag(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchMove={(e) => {
          if (e.touches[0]) moveDrag(e.touches[0].clientX, e.touches[0].clientY);
        }}
        onTouchEnd={endDrag}
        className="h-full w-full cursor-grab active:cursor-grabbing touch-pan-y"
      />

      <div className="pointer-events-none absolute top-3.5 left-3.5 inline-flex items-center gap-1.5 rounded-full bg-black/65 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-bold text-amber-200">
        <Move className="h-3.5 w-3.5" />
        <span>{interacted ? "3D Interactive View" : "Drag to Rotate 3D Model"}</span>
      </div>

      <button
        type="button"
        onClick={() => {
          autoRotateRef.current = !autoRotateRef.current;
          if (autoRotateRef.current) {
            pitchRef.current = 0.32;
          }
        }}
        className="absolute top-3.5 right-3.5 inline-flex items-center gap-1 rounded-full bg-black/65 hover:bg-black/85 backdrop-blur-md border border-white/15 px-3 py-1 text-[11px] font-bold text-white transition"
      >
        <RotateCw className="h-3 w-3 text-amber-400" />
        Auto Spin
      </button>

      <div className="pointer-events-none absolute bottom-3.5 left-3.5 rounded-full bg-black/70 backdrop-blur-md border border-white/15 px-3.5 py-1.5 text-xs font-bold text-white">
        {locationNote}
      </div>
    </div>
  );
}
