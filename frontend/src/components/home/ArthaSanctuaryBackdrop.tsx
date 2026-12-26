"use client";

import React from "react";
import { motion } from "framer-motion";
import type { ArthaStageMode } from "../ArthaMascot";
import { SANCTUARY_MOTES } from "./homeConstants";

interface ArthaSanctuaryBackdropProps {
  stageMode: ArthaStageMode;
  botTargetX: number;
  botTargetY: number;
  prefersReducedMotion: boolean;
  sanctuaryGlowStyle: React.CSSProperties;
  isMoodRose: boolean;
  isMoodWarm: boolean;
  aiSpeaking: boolean;
  isDarkMode: boolean;
}

export function ArthaSanctuaryBackdrop({
  stageMode,
  botTargetX,
  botTargetY,
  prefersReducedMotion,
  sanctuaryGlowStyle,
  isMoodRose,
  isMoodWarm,
  aiSpeaking,
  isDarkMode,
}: ArthaSanctuaryBackdropProps) {
  return (
    <>
      {/* Subtle Gold-to-Emerald Top Hairline */}
      <div
        aria-hidden="true"
        className="artha-sanctuary-hairline pointer-events-none absolute inset-x-6 top-0 h-[1.5px] rounded-full opacity-90"
      />

      {/* Soft Ambient Sunlit / Hearth Glow + Organic Horizon Curve + Bokeh Motes */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        {/* Persona-Aware Radial Hearth Glow Following Artha */}
        <motion.div
          animate={{
            x: stageMode === "roam" ? botTargetX : 0,
            y: stageMode === "roam" ? botTargetY * 0.45 : 0,
          }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 52, damping: 18 }
          }
          style={sanctuaryGlowStyle}
          className="absolute left-1/2 bottom-10 -translate-x-1/2 h-48 w-[280px] sm:w-[400px] rounded-full blur-2xl"
        />

        {/* Subtle Mood Halo Cushion */}
        <motion.div
          animate={{
            x: stageMode === "roam" ? botTargetX : 0,
            y: stageMode === "roam" ? botTargetY * 0.45 : 0,
          }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 58, damping: 16 }
          }
          className={`absolute left-1/2 bottom-8 -translate-x-1/2 h-16 w-40 rounded-full blur-xl transition-colors duration-300 ${
            isMoodRose
              ? "bg-rose-400/20"
              : isMoodWarm
              ? "bg-amber-400/20"
              : aiSpeaking
              ? "bg-emerald-400/25"
              : "bg-amber-300/10"
          }`}
        />

        {/* Slow-Drifting Gold & Emerald Bokeh Motes (disabled under reduced motion) */}
        {!prefersReducedMotion &&
          SANCTUARY_MOTES.map((mote, idx) => (
            <span
              key={idx}
              className="artha-sanctuary-mote absolute rounded-full blur-[0.5px]"
              style={{
                left: mote.left,
                top: mote.top,
                width: `${mote.size}px`,
                height: `${mote.size}px`,
                backgroundColor:
                  mote.tone === "gold"
                    ? isDarkMode
                      ? "rgba(229, 184, 91, 0.58)"
                      : "rgba(202, 155, 72, 0.42)"
                    : isDarkMode
                    ? "rgba(16, 185, 129, 0.52)"
                    : "rgba(16, 185, 129, 0.34)",
                animationDelay: mote.delay,
                animationDuration: mote.duration,
              }}
            />
          ))}

        {/* Gentle Curved Organic Horizon Hill / Arch */}
        <svg
          viewBox="0 0 1000 180"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 h-28 sm:h-36 w-full"
        >
          <path
            d="M0,118 Q260,52 520,96 T1000,76 L1000,180 L0,180 Z"
            className="artha-sanctuary-hill-back"
          />
          <path
            d="M0,136 Q320,88 640,124 T1000,110 L1000,180 L0,180 Z"
            className="artha-sanctuary-hill-front"
          />
        </svg>
      </div>
    </>
  );
}
