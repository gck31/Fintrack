"use client";

import React from "react";
import { motion, useTransform, type MotionValue } from "framer-motion";

const BUBBLES = [
  { left: "14%", size: 4, delay: "0s", dur: "4.1s" },
  { left: "32%", size: 3.5, delay: "1.1s", dur: "4.8s" },
  { left: "54%", size: 5, delay: "0.5s", dur: "3.9s" },
  { left: "73%", size: 3.5, delay: "1.8s", dur: "4.5s" },
  { left: "88%", size: 4, delay: "0.9s", dur: "5.1s" },
] as const;

/**
 * Scroll-driven rising glass-vessel liquid pour driven by Framer Motion scroll progress (0 -> 1).
 * Place inside a `relative overflow-hidden` container with content wrapped in `relative z-10`.
 */
export function LiquidPourOverlay({
  progress,
  tone = "emerald",
}: {
  progress: MotionValue<number>;
  tone?: "emerald" | "amber";
}) {
  const y = useTransform(progress, [0, 1], ["100%", "38%"]);

  const fillBg =
    tone === "amber"
      ? "linear-gradient(180deg, rgba(245, 158, 11, 0.07) 0%, rgba(16, 185, 129, 0.055) 55%, rgba(16, 185, 129, 0.04) 100%)"
      : "linear-gradient(180deg, rgba(16, 185, 129, 0.07) 0%, rgba(20, 184, 166, 0.055) 55%, rgba(245, 158, 11, 0.04) 100%)";

  const crestColor =
    tone === "amber" ? "rgba(251, 191, 36, 0.28)" : "rgba(52, 211, 153, 0.28)";
  const crestFill =
    tone === "amber" ? "rgba(245, 158, 11, 0.065)" : "rgba(16, 185, 129, 0.065)";

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-0 overflow-hidden rounded-[inherit]"
    >
      <motion.div
        style={{ y, background: fillBg }}
        className="absolute inset-0 will-change-transform"
      >
        {/* Soft Undulating SVG Wave Crest */}
        <div className="absolute -top-5 inset-x-0 h-6 overflow-hidden">
          <svg
            viewBox="0 0 1200 40"
            preserveAspectRatio="none"
            className="liquid-wave-crest w-[200%] h-full"
          >
            <path
              d="M0,22 C150,4 300,38 450,20 C600,4 750,38 900,20 C1050,4 1200,38 1200,22 L1200,40 L0,40 Z"
              fill={crestFill}
            />
            <path
              d="M0,22 C150,4 300,38 450,20 C600,4 750,38 900,20 C1050,4 1200,38 1200,22"
              fill="none"
              stroke={crestColor}
              strokeWidth="2"
              vectorEffect="non-scaling-stroke"
            />
          </svg>
        </div>

        {/* Subtle Rising Micro-Bubbles */}
        {BUBBLES.map((b, idx) => (
          <span
            key={idx}
            className="liquid-bubble absolute top-10 rounded-full border border-emerald-300/25 bg-emerald-300/10"
            style={{
              left: b.left,
              width: `${b.size}px`,
              height: `${b.size}px`,
              animationDelay: b.delay,
              animationDuration: b.dur,
            }}
          />
        ))}
      </motion.div>
    </div>
  );
}
