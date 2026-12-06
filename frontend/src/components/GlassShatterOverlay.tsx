"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import type { FinTrackTheme } from "@/lib/theme";

export interface GlassShatterBurst {
  id: number;
  x: number;
  y: number;
  targetTheme: FinTrackTheme;
}

interface ShardDef {
  pts: Array<[number, number]>;
  cx: number;
  cy: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  glintAngle: number;
}

/**
 * Generates an exact, gap-free 28-shard interlocking mesh covering [0..100] x [0..100]
 * viewport coordinates: 4 outer corner polygons + 12 diagonally split quad pairs (24 triangles).
 */
function buildViewportShards(): ShardDef[] {
  // 5x5 jittered grid vertices in viewport percentage [0..100]
  const grid: Array<Array<[number, number]>> = [
    [
      [0, 0],
      [23, 0],
      [51, 0],
      [76, 0],
      [100, 0],
    ],
    [
      [0, 24],
      [27, 21],
      [48, 28],
      [74, 22],
      [100, 26],
    ],
    [
      [0, 52],
      [22, 49],
      [53, 54],
      [79, 48],
      [100, 51],
    ],
    [
      [0, 77],
      [28, 75],
      [49, 79],
      [73, 74],
      [100, 78],
    ],
    [
      [0, 100],
      [25, 100],
      [52, 100],
      [77, 100],
      [100, 100],
    ],
  ];

  const rawPolys: Array<Array<[number, number]>> = [];

  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 4; c++) {
      const tl = grid[r][c];
      const tr = grid[r][c + 1];
      const br = grid[r + 1][c + 1];
      const bl = grid[r + 1][c];

      const isCorner = (r === 0 || r === 3) && (c === 0 || c === 3);
      if (isCorner) {
        // 4 outer corner quads stay intact (4 shards)
        rawPolys.push([tl, tr, br, bl]);
      } else if ((r + c) % 2 === 0) {
        // Split diagonally TL -> BR (12 * 2 = 24 triangular shards)
        rawPolys.push([tl, tr, br]);
        rawPolys.push([tl, br, bl]);
      } else {
        // Split diagonally TR -> BL
        rawPolys.push([tl, tr, bl]);
        rawPolys.push([tr, br, bl]);
      }
    }
  }

  return rawPolys.map((pts, idx) => {
    const cx = pts.reduce((acc, p) => acc + p[0], 0) / pts.length;
    const cy = pts.reduce((acc, p) => acc + p[1], 0) / pts.length;
    const sign = idx % 2 === 0 ? 1 : -1;
    return {
      pts,
      cx,
      cy,
      rotX: sign * (18 + ((idx * 11) % 26)),
      rotY: -sign * (16 + ((idx * 13) % 28)),
      rotZ: sign * (14 + ((idx * 17) % 34)),
      glintAngle: 110 + ((idx * 29) % 140),
    };
  });
}

const VIEWPORT_SHARDS = buildViewportShards();

export function GlassShatterOverlay({ burst }: { burst: GlassShatterBurst | null }) {
  const shardsWithPhysics = useMemo(() => {
    if (!burst) return [];
    const vw = typeof window !== "undefined" ? window.innerWidth : 390;
    const vh = typeof window !== "undefined" ? window.innerHeight : 844;
    const oxPct = (burst.x / Math.max(1, vw)) * 100;
    const oyPct = (burst.y / Math.max(1, vh)) * 100;

    return VIEWPORT_SHARDS.map((shard, idx) => {
      const dxPct = shard.cx - oxPct;
      const dyPct = shard.cy - oyPct;
      const distPct = Math.hypot(dxPct, dyPct);
      const normX = distPct > 0.1 ? dxPct / distPct : 0;
      const normY = distPct > 0.1 ? dyPct / distPct : 1;
      const push = 125 + ((idx * 23) % 115);
      const gravity = 95 + ((idx * 29) % 110);

      return {
        ...shard,
        rotX: shard.rotX * 1.4,
        rotY: shard.rotY * 1.4,
        rotZ: shard.rotZ * 1.35,
        clip: `polygon(${shard.pts.map(([x, y]) => `${x}% ${y}%`).join(", ")})`,
        svgPts: shard.pts.map(([x, y]) => `${x},${y}`).join(" "),
        delay: Math.min(0.22, (distPct / 135) * 0.22),
        duration: 0.68 + (idx % 4) * 0.032,
        tx: normX * push,
        ty: normY * push + gravity,
      };
    });
  }, [burst]);

  if (!burst) return null;

  // Outgoing theme is the one cracking apart to reveal targetTheme underneath
  const outgoingDark = burst.targetTheme === "light";

  return (
    <div
      key={burst.id}
      aria-hidden="true"
      style={{ perspective: 1100 }}
      className="pointer-events-none fixed inset-0 z-[70] overflow-hidden"
    >
      {/* Radial Impact Flash & Fracture Lines (~180ms) */}
      <motion.div
        initial={{ opacity: 0.9, scale: 0.2 }}
        animate={{ opacity: 0, scale: 3 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        style={{
          left: burst.x,
          top: burst.y,
          background: outgoingDark
            ? "radial-gradient(circle, rgba(255,255,255,0.85) 0%, rgba(56,189,248,0.4) 38%, transparent 72%)"
            : "radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(251,191,36,0.45) 38%, transparent 72%)",
        }}
        className="absolute -translate-x-1/2 -translate-y-1/2 h-44 w-44 rounded-full will-change-transform z-20"
      />

      {/* 28 Interlocking Full-Viewport Glass Shards */}
      {shardsWithPhysics.map((shard, idx) => (
        <motion.div
          key={idx}
          initial={{
            opacity: 0.95,
            x: 0,
            y: 0,
            scale: 1,
            rotateX: 0,
            rotateY: 0,
            rotateZ: 0,
          }}
          animate={{
            opacity: [0.95, 0.72, 0, 0],
            x: shard.tx,
            y: shard.ty,
            scale: 0.72,
            rotateX: shard.rotX,
            rotateY: shard.rotY,
            rotateZ: shard.rotZ,
          }}
          transition={{
            duration: shard.duration,
            delay: shard.delay,
            times: [0, 0.45, 0.82, 1],
            ease: [0.22, 0.61, 0.36, 1],
          }}
          style={{
            clipPath: shard.clip,
            transformOrigin: `${shard.cx}% ${shard.cy}%`,
            transformStyle: "preserve-3d",
            background: outgoingDark
              ? `linear-gradient(${shard.glintAngle}deg, rgba(24, 24, 31, 0.88) 0%, rgba(13, 13, 15, 0.82) 60%, rgba(255, 255, 255, 0.14) 100%)`
              : `linear-gradient(${shard.glintAngle}deg, rgba(255, 255, 255, 0.9) 0%, rgba(246, 247, 249, 0.84) 60%, rgba(251, 191, 36, 0.16) 100%)`,
          }}
          className="fixed inset-0 will-change-transform backdrop-blur-[6px]"
        >
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="w-full h-full pointer-events-none"
          >
            <polygon
              points={shard.svgPts}
              fill="none"
              stroke={outgoingDark ? "rgba(255, 255, 255, 0.48)" : "rgba(15, 23, 42, 0.24)"}
              strokeWidth="1.5"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </motion.div>
      ))}
    </div>
  );
}
