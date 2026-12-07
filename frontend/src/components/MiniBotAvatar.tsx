"use client";

import React, { useEffect, useState } from "react";
import { motion } from "framer-motion";

export type BotStageMode = "roam" | "menu" | "presenter";
export type BotStatus = "idle" | "thinking" | "speaking" | "offline";

export interface BotThoughtBubble {
  text: string;
  tone?: "emerald" | "amber" | "rose";
}

interface MiniBotAvatarProps {
  mode: BotStageMode;
  status: BotStatus;
  lookX?: number;
  lookY?: number;
  onTap: () => void;
  thoughtBubble?: BotThoughtBubble | null;
  bubbleAlign?: "center" | "left" | "right";
  reducedMotion?: boolean;
  size?: "md" | "lg";
  ariaLabel?: string;
}

export function MiniBotAvatar({
  mode,
  status,
  lookX = 0,
  lookY = 0,
  onTap,
  thoughtBubble = null,
  bubbleAlign = "center",
  reducedMotion = false,
  size = "lg",
  ariaLabel,
}: MiniBotAvatarProps) {
  const [blinking, setBlinking] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  useEffect(() => {
    if (reducedMotion || status === "thinking") return;
    let blinkTimeout: number | null = null;
    const interval = window.setInterval(() => {
      setBlinking(true);
      blinkTimeout = window.setTimeout(() => setBlinking(false), 140);
    }, 3900);
    return () => {
      window.clearInterval(interval);
      if (blinkTimeout !== null) window.clearTimeout(blinkTimeout);
    };
  }, [reducedMotion, status]);

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (reducedMotion || e.pointerType === "touch") return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    setTilt({
      rx: Math.max(-10, Math.min(10, -ny * 10)),
      ry: Math.max(-12, Math.min(12, nx * 12)),
    });
  };

  const handlePointerLeave = () => {
    setTilt({ rx: 0, ry: 0 });
  };

  const clampedLookX = Math.max(-1, Math.min(1, lookX)) * 3.4;
  const clampedLookY = Math.max(-1, Math.min(1, lookY)) * 2.0;

  const isThinking = status === "thinking";
  const isSpeaking = status === "speaking";
  const isOffline = status === "offline";

  const accentColor = isThinking
    ? "#F59E0B"
    : isOffline
    ? "#F59E0B"
    : "#10B981";
  const accentGlow = isThinking
    ? "rgba(245, 158, 11, 0.52)"
    : isSpeaking
    ? "rgba(52, 211, 153, 0.65)"
    : isOffline
    ? "rgba(245, 158, 11, 0.35)"
    : "rgba(16, 185, 129, 0.42)";

  const dims = size === "lg" ? "w-24 h-28 sm:w-28 sm:h-32" : "w-20 h-24";

  const bubbleAlignClass =
    bubbleAlign === "left"
      ? "left-0 translate-x-0"
      : bubbleAlign === "right"
      ? "right-0 translate-x-0"
      : "left-1/2 -translate-x-1/2";

  const defaultLabel =
    mode === "roam"
      ? "Tap FinTrack Bot to open quick menu and AI advisor"
      : mode === "menu"
      ? "FinTrack Bot center menu active. Tap to return to patrol."
      : "Tap FinTrack Bot to toggle conversation transcript";

  return (
    <div className="relative inline-flex flex-col items-center select-none">
      {/* Floating Thought Bubble (Roam mode) */}
      {thoughtBubble && mode === "roam" && (
        <motion.div
          key={thoughtBubble.text}
          initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 6, scale: 0.94 }}
          animate={reducedMotion ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
          exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: -4, scale: 0.96 }}
          transition={{ duration: 0.24, ease: "easeOut" }}
          className={`pointer-events-none absolute bottom-full mb-2.5 z-20 ${bubbleAlignClass} w-max max-w-[220px] sm:max-w-[270px]`}
        >
          <div className="liquid-glass rounded-2xl px-3 py-2 shadow-xl">
            <div className="flex items-start gap-2">
              <span
                className={`mt-1 h-2 w-2 rounded-full shrink-0 ${
                  thoughtBubble.tone === "amber"
                    ? "bg-amber-400"
                    : thoughtBubble.tone === "rose"
                    ? "bg-rose-400"
                    : "bg-emerald-400"
                }`}
              />
              <span className="text-[11px] sm:text-xs font-medium leading-snug text-zinc-100 tabular-nums">
                {thoughtBubble.text}
              </span>
            </div>
          </div>
          <div
            aria-hidden="true"
            className={`-mt-1 h-2.5 w-2.5 rotate-45 border-r border-b border-white/15 bg-[#16161A] ${
              bubbleAlign === "left"
                ? "ml-8"
                : bubbleAlign === "right"
                ? "ml-auto mr-8"
                : "mx-auto"
            }`}
          />
        </motion.div>
      )}

      {/* Interactive 3D-Shaded Bot Button */}
      <motion.button
        type="button"
        onClick={onTap}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        whileTap={reducedMotion ? undefined : { scale: 0.93 }}
        aria-label={ariaLabel || defaultLabel}
        style={{
          transform: reducedMotion
            ? undefined
            : `perspective(600px) rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg)`,
          transition: "transform 160ms ease-out",
        }}
        className={`relative cursor-pointer min-h-[44px] min-w-[44px] ${dims} flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-3xl`}
      >
        {/* Status Aura Ring */}
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : isThinking
              ? { scale: [0.92, 1.14, 0.92], opacity: [0.45, 0.85, 0.45] }
              : isSpeaking
              ? { scale: [0.96, 1.1, 0.96], opacity: [0.38, 0.72, 0.38] }
              : { scale: [0.96, 1.04, 0.96], opacity: [0.22, 0.4, 0.22] }
          }
          transition={{
            duration: isThinking ? 1.1 : isSpeaking ? 1.4 : 3.2,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{
            background: `radial-gradient(circle, ${accentGlow} 0%, transparent 70%)`,
          }}
          className="pointer-events-none absolute inset-1 rounded-full blur-md"
        />

        {/* Floating Bot Body (Bobbing) */}
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : {
                  y: isThinking ? [0, -6, 0] : [0, -5, 0],
                }
          }
          transition={{
            duration: isThinking ? 1.3 : 2.8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="relative z-10 w-full h-full flex items-center justify-center"
        >
          <svg
            viewBox="0 0 120 132"
            className="w-full h-full drop-shadow-[0_12px_18px_rgba(0,0,0,0.45)]"
            aria-hidden="true"
          >
            <defs>
              <radialGradient id="ftBotDome" cx="35%" cy="24%" r="72%">
                <stop offset="0%" stopColor="#525260" />
                <stop offset="48%" stopColor="#262730" />
                <stop offset="100%" stopColor="#121318" />
              </radialGradient>
              <linearGradient id="ftBotCollar" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#3B3D4A" />
                <stop offset="50%" stopColor="#1E2028" />
                <stop offset="100%" stopColor="#111217" />
              </linearGradient>
              <linearGradient id="ftBotVisor" x1="15%" y1="0%" x2="85%" y2="100%">
                <stop offset="0%" stopColor="#091018" />
                <stop offset="60%" stopColor="#06080D" />
                <stop offset="100%" stopColor="#0E1722" />
              </linearGradient>
              <linearGradient id="ftVisorSheen" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="rgba(255,255,255,0.34)" />
                <stop offset="45%" stopColor="rgba(255,255,255,0.06)" />
                <stop offset="100%" stopColor="rgba(255,255,255,0)" />
              </linearGradient>
              <linearGradient id="ftEarPod" x1="0%" y1="0%" x2="0%" y2="100%">
                <stop offset="0%" stopColor="#4B4E5E" />
                <stop offset="100%" stopColor="#1A1C24" />
              </linearGradient>
              <radialGradient id="ftThruster" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor={accentColor} stopOpacity="0.95" />
                <stop offset="55%" stopColor={accentColor} stopOpacity="0.35" />
                <stop offset="100%" stopColor={accentColor} stopOpacity="0" />
              </radialGradient>
            </defs>

            {/* Thruster Ring & Plasma Cone */}
            <ellipse cx="60" cy="112" rx="22" ry="7" fill="url(#ftThruster)" />
            <ellipse
              cx="60"
              cy="108"
              rx="15"
              ry="4.2"
              fill="none"
              stroke={accentColor}
              strokeWidth="2.2"
              strokeOpacity="0.85"
            />

            {/* Floating Left & Right Ear-Pods */}
            <g>
              <rect
                x="6"
                y="50"
                width="12"
                height="24"
                rx="6"
                fill="url(#ftEarPod)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              <circle cx="12" cy="62" r="2.6" fill={accentColor} />

              <rect
                x="102"
                y="50"
                width="12"
                height="24"
                rx="6"
                fill="url(#ftEarPod)"
                stroke="rgba(255,255,255,0.22)"
                strokeWidth="1.2"
              />
              <circle cx="108" cy="62" r="2.6" fill={accentColor} />
            </g>

            {/* Compact 3D Torso Collar */}
            <path
              d="M36 86 C36 82, 84 82, 84 86 L78 104 C76 108, 44 108, 42 104 Z"
              fill="url(#ftBotCollar)"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="1.3"
            />
            <rect
              x="49"
              y="91"
              width="22"
              height="5"
              rx="2.5"
              fill={accentColor}
              fillOpacity="0.82"
            />

            {/* Antenna Stem + Glowing Orb */}
            <line
              x1="60"
              y1="14"
              x2="60"
              y2="27"
              stroke="#A1A1AA"
              strokeWidth="3"
              strokeLinecap="round"
            />
            <circle cx="60" cy="11" r="5.5" fill={accentColor} />
            <circle cx="58.2" cy="9.4" r="1.8" fill="#FFFFFF" fillOpacity="0.85" />

            {/* Metallic 3D Dome Head */}
            <rect
              x="21"
              y="26"
              width="78"
              height="62"
              rx="28"
              fill="url(#ftBotDome)"
              stroke="rgba(255,255,255,0.24)"
              strokeWidth="1.5"
            />
            {/* Top Specular Rim Highlight */}
            <path
              d="M36 33 Q60 27 84 33"
              fill="none"
              stroke="rgba(255,255,255,0.38)"
              strokeWidth="2.2"
              strokeLinecap="round"
            />

            {/* Glossy Curved Visor */}
            <rect
              x="29"
              y="40"
              width="62"
              height="36"
              rx="17"
              fill="url(#ftBotVisor)"
              stroke={accentColor}
              strokeOpacity="0.45"
              strokeWidth="1.5"
            />
            {/* Visor Glass Reflection Streak */}
            <path
              d="M35 45 C47 41, 68 41, 82 45 C72 52, 49 54, 34 55 Z"
              fill="url(#ftVisorSheen)"
            />

            {/* Animated Visor Eyes / Thinking Equalizer */}
            {isThinking ? (
              <g>
                {[-12, 0, 12].map((dx, i) => (
                  <motion.rect
                    key={dx}
                    x={57 + dx}
                    y={52}
                    width="6"
                    height="12"
                    rx="3"
                    fill="#F59E0B"
                    animate={
                      reducedMotion
                        ? undefined
                        : {
                            height: [8, 18, 8],
                            y: [54, 49, 54],
                            opacity: [0.65, 1, 0.65],
                          }
                    }
                    transition={{
                      duration: 0.75,
                      delay: i * 0.14,
                      repeat: Infinity,
                      ease: "easeInOut",
                    }}
                  />
                ))}
              </g>
            ) : (
              <g
                transform={`translate(${clampedLookX.toFixed(2)}, ${clampedLookY.toFixed(2)})`}
              >
                {/* Left Eye */}
                <ellipse
                  cx="47"
                  cy="56"
                  rx="5.2"
                  ry={blinking ? 0.9 : 6.4}
                  fill={accentColor}
                />
                {!blinking && (
                  <circle cx="45.2" cy="53.6" r="1.7" fill="#FFFFFF" fillOpacity="0.9" />
                )}

                {/* Right Eye */}
                <ellipse
                  cx="73"
                  cy="56"
                  rx="5.2"
                  ry={blinking ? 0.9 : 6.4}
                  fill={accentColor}
                />
                {!blinking && (
                  <circle cx="71.2" cy="53.6" r="1.7" fill="#FFFFFF" fillOpacity="0.9" />
                )}

                {/* Subtle Mouth / Speaking Pulse */}
                {isSpeaking ? (
                  <motion.path
                    d="M52 67 Q60 72 68 67"
                    fill="none"
                    stroke={accentColor}
                    strokeWidth="2.4"
                    strokeLinecap="round"
                    animate={
                      reducedMotion
                        ? undefined
                        : { opacity: [0.65, 1, 0.65], scaleY: [0.85, 1.25, 0.85] }
                    }
                    transition={{ duration: 0.65, repeat: Infinity, ease: "easeInOut" }}
                    style={{ transformOrigin: "60px 68px" }}
                  />
                ) : (
                  <path
                    d="M53 67 Q60 71 67 67"
                    fill="none"
                    stroke={accentColor}
                    strokeOpacity="0.85"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                )}
              </g>
            )}
          </svg>
        </motion.div>

        {/* Ground Shadow Ellipse */}
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : { scaleX: [0.95, 0.8, 0.95], opacity: [0.45, 0.28, 0.45] }
          }
          transition={{
            duration: isThinking ? 1.3 : 2.8,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="h-2.5 w-16 rounded-full bg-black/55 blur-[3px] -mt-1"
        />
      </motion.button>
    </div>
  );
}
