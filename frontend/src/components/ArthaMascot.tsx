"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { AnimatePresence, motion, useAnimationControls } from "framer-motion";
import {
  ARTHA_MOOD_META,
  ARTHA_PERSONA_EVENT,
  ARTHA_PERSONA_STORAGE_KEY,
  ARTHA_PERSONAS,
  DEFAULT_ARTHA_PERSONA,
  getStoredArthaPersona,
  setStoredArthaPersona,
  type ArthaMood,
  type ArthaPersona,
} from "@/lib/arthaMascotEngine";
import { isNativeCapacitorApp } from "@/lib/api";
import {
  getPersonaPoseCatalog,
  pickArthaPose,
  type ArthaPoseContext,
  type ArthaPoseSlug,
} from "@/lib/arthaMascotPools";

const RUNTIME_CACHE_NAME = "fintrack-pwa-v60-runtime";
const warmedPersonas = new Set<ArthaPersona>();

export type ArthaStageMode = "roam" | "menu" | "presenter";

export interface ArthaThoughtBubble {
  text: string;
  tone?: "emerald" | "amber" | "rose";
}

interface ArthaMascotProps {
  mode: ArthaStageMode;
  mood: ArthaMood;
  persona?: ArthaPersona;
  poseContext?: ArthaPoseContext;
  patrolTick?: number;
  lookX?: number;
  lookY?: number;
  onTap: () => void;
  thoughtBubble?: ArthaThoughtBubble | null;
  bubbleAlign?: "center" | "left" | "right";
  reducedMotion?: boolean;
  size?: "md" | "lg";
  ariaLabel?: string;
}

function subscribeArthaPersona(callback: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === ARTHA_PERSONA_STORAGE_KEY) {
      callback();
    }
  };
  window.addEventListener(ARTHA_PERSONA_EVENT, callback);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(ARTHA_PERSONA_EVENT, callback);
    window.removeEventListener("storage", onStorage);
  };
}

export function useArthaPersona(): {
  persona: ArthaPersona;
  setPersona: (next: ArthaPersona) => void;
} {
  const persona = useSyncExternalStore(
    subscribeArthaPersona,
    getStoredArthaPersona,
    () => DEFAULT_ARTHA_PERSONA
  );

  const setPersona = useCallback((next: ArthaPersona) => {
    setStoredArthaPersona(next);
  }, []);

  return { persona, setPersona };
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

function formatSlugLabel(slug: ArthaPoseSlug): string {
  return slug
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function ArthaFallbackEmblem({
  persona,
  mood,
  slug,
  reducedMotion,
}: {
  persona: ArthaPersona;
  mood: ArthaMood;
  slug: ArthaPoseSlug;
  reducedMotion: boolean;
}) {
  const personaMeta = ARTHA_PERSONAS.find((p) => p.id === persona) ?? ARTHA_PERSONAS[0];
  const moodMeta = ARTHA_MOOD_META[mood];
  const ringColor = moodMeta.ringHex;
  const accent = personaMeta.accentHex;
  const isCouple = persona === "couple";
  const isThinking = mood === "thinking";
  const isAlert = mood === "urgent" || mood === "alert";

  return (
    <div className="relative w-full h-full flex flex-col items-center justify-center">
      <svg
        viewBox="0 0 120 132"
        className="w-full h-full drop-shadow-[0_12px_18px_rgba(0,0,0,0.42)]"
        aria-hidden="true"
      >
        <defs>
          <radialGradient id={`arthaBadgeBg-${persona}`} cx="35%" cy="25%" r="75%">
            <stop offset="0%" stopColor="#2A2B36" />
            <stop offset="60%" stopColor="#16171E" />
            <stop offset="100%" stopColor="#0E0F14" />
          </radialGradient>
          <linearGradient id={`arthaBadgeRing-${persona}`} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={ringColor} stopOpacity="0.95" />
            <stop offset="100%" stopColor={accent} stopOpacity="0.65" />
          </linearGradient>
        </defs>

        {/* Outer halo ring */}
        <circle
          cx="60"
          cy="60"
          r="46"
          fill={`url(#arthaBadgeBg-${persona})`}
          stroke={`url(#arthaBadgeRing-${persona})`}
          strokeWidth="3"
        />
        <circle
          cx="60"
          cy="60"
          r="39"
          fill="none"
          stroke={ringColor}
          strokeOpacity="0.22"
          strokeWidth="1.2"
          strokeDasharray={isThinking ? "5 4" : undefined}
        />

        {/* Character silhouette badge */}
        {isCouple ? (
          <g>
            {/* Aru + Tara paired emblems */}
            <circle cx="46" cy="48" r="10.5" fill={accent} fillOpacity="0.9" />
            <path
              d="M32 76 C32 63, 60 63, 60 76"
              fill={accent}
              fillOpacity="0.72"
            />
            <circle cx="74" cy="48" r="10.5" fill="#F59E0B" fillOpacity="0.92" />
            <path
              d="M60 76 C60 63, 88 63, 88 76"
              fill="#F59E0B"
              fillOpacity="0.76"
            />
          </g>
        ) : (
          <g>
            {/* Single companion crest */}
            <circle cx="60" cy="46" r="14" fill={accent} fillOpacity="0.92" />
            <path
              d="M37 80 C37 64, 83 64, 83 80"
              fill={accent}
              fillOpacity="0.74"
            />
            <text
              x="60"
              y="52"
              textAnchor="middle"
              fontSize="16"
              fontWeight="800"
              fill="#0B0C10"
              fontFamily="system-ui, sans-serif"
            >
              {personaMeta.monogram}
            </text>
          </g>
        )}

        {/* Mood indicator dot / equalizer */}
        {isThinking ? (
          <g>
            {[-10, 0, 10].map((dx, i) => (
              <motion.rect
                key={dx}
                x={57.5 + dx}
                y="88"
                width="5"
                height="9"
                rx="2.5"
                fill={ringColor}
                animate={
                  reducedMotion
                    ? undefined
                    : { height: [5, 11, 5], y: [90, 87, 90], opacity: [0.6, 1, 0.6] }
                }
                transition={{
                  duration: 0.72,
                  delay: i * 0.14,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              />
            ))}
          </g>
        ) : (
          <circle cx="60" cy="92" r={isAlert ? 4.5 : 3.5} fill={ringColor} />
        )}

        {/* Bottom Artha pill */}
        <rect
          x="22"
          y="104"
          width="76"
          height="20"
          rx="10"
          fill="#14151B"
          stroke={ringColor}
          strokeOpacity="0.55"
          strokeWidth="1.4"
        />
        <text
          x="60"
          y="117.5"
          textAnchor="middle"
          fontSize="9.5"
          fontWeight="700"
          letterSpacing="0.06em"
          fill="#F4F4F5"
          fontFamily="system-ui, sans-serif"
        >
          {personaMeta.shortLabel.toUpperCase()}
        </text>
      </svg>
      <span className="sr-only">{formatSlugLabel(slug)}</span>
    </div>
  );
}

interface SpriteProps {
  mood: ArthaMood;
  persona: ArthaPersona;
  poseContext: ArthaPoseContext;
  patrolTick?: number;
  reducedMotion: boolean;
  failedUrls: ReadonlySet<string>;
  onImageError: (src: string) => void;
  lastSlugRef: React.MutableRefObject<ArthaPoseSlug | null>;
  cycleRef: React.MutableRefObject<() => void>;
}

function ArthaMascotSprite({
  mood,
  persona,
  poseContext,
  patrolTick,
  reducedMotion,
  failedUrls,
  onImageError,
  lastSlugRef,
  cycleRef,
}: SpriteProps) {
  const [pose, setPose] = useState<{ slug: ArthaPoseSlug; src: string }>(() =>
    pickArthaPose(mood, persona, poseContext, lastSlugRef.current)
  );
  const prevPatrolTickRef = useRef<number | undefined>(patrolTick);

  const cyclePose = useCallback(() => {
    setPose((prev) => pickArthaPose(mood, persona, poseContext, prev.slug));
  }, [mood, persona, poseContext]);

  useEffect(() => {
    cycleRef.current = cyclePose;
  }, [cyclePose, cycleRef]);

  useEffect(() => {
    lastSlugRef.current = pose.slug;
  }, [pose.slug, lastSlugRef]);

  useEffect(() => {
    if (patrolTick === undefined) {
      prevPatrolTickRef.current = undefined;
      return;
    }
    if (prevPatrolTickRef.current === patrolTick) return;
    prevPatrolTickRef.current = patrolTick;
    cyclePose();
  }, [patrolTick, cyclePose]);

  const imgFailed = failedUrls.has(pose.src);

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={`${persona}-${mood}-${pose.slug}`}
        initial={reducedMotion ? { opacity: 1 } : { opacity: 0, scale: 0.9, y: 4 }}
        animate={reducedMotion ? { opacity: 1 } : { opacity: 1, scale: 1, y: 0 }}
        exit={reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.92, y: -4 }}
        transition={{ type: "spring", stiffness: 360, damping: 26 }}
        className="w-full h-full flex items-center justify-center"
      >
        {imgFailed ? (
          <ArthaFallbackEmblem
            persona={persona}
            mood={mood}
            slug={pose.slug}
            reducedMotion={reducedMotion}
          />
        ) : (
          <motion.img
            src={pose.src}
            alt={`Artha (${persona}) feeling ${mood} — ${formatSlugLabel(pose.slug)}`}
            draggable={false}
            onError={() => onImageError(pose.src)}
            className="w-full h-full object-contain drop-shadow-[0_10px_18px_rgba(0,0,0,0.26)] select-none pointer-events-none"
          />
        )}
      </motion.div>
    </AnimatePresence>
  );
}

export function ArthaMascot({
  mode,
  mood,
  persona: personaProp,
  poseContext = {},
  patrolTick,
  lookX = 0,
  lookY = 0,
  onTap,
  thoughtBubble = null,
  bubbleAlign = "center",
  reducedMotion = false,
  size = "lg",
  ariaLabel,
}: ArthaMascotProps) {
  const { persona: storedPersona } = useArthaPersona();
  const persona = personaProp ?? storedPersona;
  const personaMeta = ARTHA_PERSONAS.find((p) => p.id === persona) ?? ARTHA_PERSONAS[0];
  const moodMeta = ARTHA_MOOD_META[mood];

  const tiltWrapperRef = useRef<HTMLDivElement | null>(null);
  const [failedUrls, setFailedUrls] = useState<Set<string>>(() => new Set());
  const squishControls = useAnimationControls();
  const lastSlugRef = useRef<ArthaPoseSlug | null>(null);
  const cycleRef = useRef<() => void>(() => {});
  const prevPatrolTickRef = useRef<number | undefined>(patrolTick);

  // Idle-warm active persona's remaining mascot poses for offline web/PWA sessions (F17)
  useEffect(() => {
    if (typeof window === "undefined" || isNativeCapacitorApp()) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) return;
    if (warmedPersonas.has(persona)) return;

    let cancelled = false;
    const warm = async () => {
      if (cancelled || (typeof navigator !== "undefined" && !navigator.onLine)) return;
      warmedPersonas.add(persona);
      const urls = getPersonaPoseCatalog(persona);
      if ("caches" in window) {
        try {
          const cache = await window.caches.open(RUNTIME_CACHE_NAME);
          await Promise.allSettled(
            urls.map(async (url) => {
              if (cancelled) return;
              const existing = await cache.match(url);
              if (existing) return;
              const res = await fetch(url, { priority: "low" } as RequestInit);
              if (res && res.ok) {
                await cache.put(url, res);
              }
            })
          );
          return;
        } catch {
          // Fall through to Image() prefetch below
        }
      }
      for (const url of urls) {
        if (cancelled) break;
        const img = new window.Image();
        img.decoding = "async";
        img.src = url;
      }
    };

    const w = window as Window & {
      requestIdleCallback?: (cb: () => void, opts?: { timeout?: number }) => number;
      cancelIdleCallback?: (id: number) => void;
    };
    if (typeof w.requestIdleCallback === "function") {
      const id = w.requestIdleCallback(() => void warm(), { timeout: 4000 });
      return () => {
        cancelled = true;
        w.cancelIdleCallback?.(id);
      };
    }
    const timer = window.setTimeout(() => void warm(), 1800);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [persona]);

  useEffect(() => {
    if (patrolTick === undefined) {
      prevPatrolTickRef.current = undefined;
      return;
    }
    if (prevPatrolTickRef.current === patrolTick) return;
    prevPatrolTickRef.current = patrolTick;
    if (reducedMotion || mode !== "roam") return;
    const dir = patrolTick % 2 === 0 ? -1 : 1;
    void squishControls.start({
      y: [0, -7, 0],
      rotateZ: [0, dir * 3.5, 0],
      scaleX: [1, 0.96, 1.04, 1],
      scaleY: [1, 1.05, 0.95, 1],
      transition: { duration: 0.46, ease: "easeOut" },
    });
  }, [patrolTick, reducedMotion, mode, squishControls]);

  const handleImageError = useCallback((src: string) => {
    setFailedUrls((prev) => {
      if (prev.has(src)) return prev;
      const next = new Set(prev);
      next.add(src);
      return next;
    });
  }, []);

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (reducedMotion || e.pointerType === "touch") return;
    const el = tiltWrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const rx = Math.max(-10, Math.min(10, -ny * 10));
    const ry = Math.max(-12, Math.min(12, nx * 12));
    el.style.transform = `perspective(600px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  };

  const handlePointerLeave = () => {
    if (tiltWrapperRef.current) {
      tiltWrapperRef.current.style.transform = reducedMotion
        ? ""
        : "perspective(600px) rotateX(0deg) rotateY(0deg)";
    }
  };

  const handleClick = () => {
    triggerHaptic(10);
    cycleRef.current();
    if (!reducedMotion) {
      void squishControls.start({
        scaleX: [1, 1.14, 0.92, 1.03, 1],
        scaleY: [1, 0.84, 1.1, 0.97, 1],
        transition: { duration: 0.34, ease: "easeOut" },
      });
    }
    onTap();
  };

  const subtleShiftX = Math.max(-1, Math.min(1, lookX)) * 3;
  const subtleShiftY = Math.max(-1, Math.min(1, lookY)) * 1.5;

  const isThinking = mood === "thinking";
  const isUrgent = mood === "urgent";
  const accentGlow =
    moodMeta.tone === "rose"
      ? "rgba(244, 63, 94, 0.44)"
      : moodMeta.tone === "amber"
      ? "rgba(245, 158, 11, 0.48)"
      : "rgba(16, 185, 129, 0.42)";

  const isCouple = persona === "couple";
  const dims = isCouple
    ? size === "lg"
      ? "w-28 h-28 sm:w-32 sm:h-32"
      : "w-24 h-24 sm:w-28 sm:h-28"
    : size === "lg"
    ? "w-24 h-28 sm:w-28 sm:h-32"
    : "w-20 h-24";

  const bubbleAlignClass =
    bubbleAlign === "left"
      ? "left-0 translate-x-0"
      : bubbleAlign === "right"
      ? "right-0 translate-x-0"
      : "left-1/2 -translate-x-1/2";

  const defaultLabel =
    mode === "roam"
      ? `Tap Artha (${personaMeta.shortLabel}) to open quick menu and AI advisor`
      : mode === "menu"
      ? `Artha (${personaMeta.shortLabel}) center menu active. Tap to return to patrol.`
      : `Tap Artha (${personaMeta.shortLabel}) to toggle conversation transcript`;

  return (
    <div className="relative inline-flex flex-col items-center select-none">
      {/* Floating Thought Bubble (Roam mode) */}
      <AnimatePresence mode="wait">
        {thoughtBubble && mode === "roam" && (
          <motion.div
            key={thoughtBubble.text}
            role="status"
            aria-live="polite"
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
              className={`artha-bubble-tail -mt-1 h-2.5 w-2.5 rotate-45 border-r border-b ${
                bubbleAlign === "left"
                  ? "ml-8"
                  : bubbleAlign === "right"
                  ? "ml-auto mr-8"
                  : "mx-auto"
              }`}
            />
          </motion.div>
        )}
      </AnimatePresence>

      {/* Outer 3D-Tilt Wrapper (isolated from Framer squish/whileTap transforms) */}
      <div
        ref={tiltWrapperRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={{
          transform: reducedMotion
            ? undefined
            : "perspective(600px) rotateX(0deg) rotateY(0deg)",
          transition: "transform 160ms ease-out",
        }}
        className="inline-flex"
      >
        {/* Interactive Mascot Button with Tap-to-Poke Spring Squish */}
        <motion.button
          type="button"
          onClick={handleClick}
          whileTap={reducedMotion ? undefined : { scaleX: 1.12, scaleY: 0.86 }}
          animate={squishControls}
          aria-label={ariaLabel || defaultLabel}
          className={`relative cursor-pointer min-h-[44px] min-w-[44px] ${dims} flex flex-col items-center justify-center focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 rounded-3xl`}
        >
        {/* Mood Aura Ring */}
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : isThinking || isUrgent
              ? { scale: [0.92, 1.14, 0.92], opacity: [0.42, 0.82, 0.42] }
              : { scale: [0.96, 1.05, 0.96], opacity: [0.22, 0.42, 0.22] }
          }
          transition={{
            duration: isThinking || isUrgent ? 1.15 : 3.1,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          style={{
            background: `radial-gradient(circle, ${accentGlow} 0%, transparent 70%)`,
          }}
          className="pointer-events-none absolute inset-1 rounded-full blur-md"
        />

        {/* Floating Mascot Body */}
        <motion.div
          animate={
            reducedMotion
              ? undefined
              : {
                  y: isThinking ? [0, -6, 0] : [0, -4, 0],
                  x: subtleShiftX,
                  rotateZ: subtleShiftY * 0.6,
                }
          }
          transition={
            reducedMotion
              ? undefined
              : {
                  y: {
                    duration: isThinking ? 1.3 : 2.9,
                    repeat: Infinity,
                    ease: "easeInOut",
                  },
                  x: { type: "spring", stiffness: 120, damping: 18 },
                  rotateZ: { type: "spring", stiffness: 120, damping: 18 },
                }
          }
          className="relative z-10 w-full h-full flex items-center justify-center"
        >
          <ArthaMascotSprite
            key={`${persona}-${mood}`}
            mood={mood}
            persona={persona}
            poseContext={poseContext}
            patrolTick={patrolTick}
            reducedMotion={reducedMotion}
            failedUrls={failedUrls}
            onImageError={handleImageError}
            lastSlugRef={lastSlugRef}
            cycleRef={cycleRef}
          />
        </motion.div>

        {/* Soft Contact Ground Shadow */}
        <motion.div
          aria-hidden="true"
          animate={
            reducedMotion
              ? undefined
              : { scaleX: [0.94, 0.82, 0.94], opacity: [0.75, 0.45, 0.75] }
          }
          transition={{
            duration: isThinking ? 1.3 : 2.9,
            repeat: Infinity,
            ease: "easeInOut",
          }}
          className="artha-ground-shadow h-2.5 w-16 rounded-full blur-[2px] -mt-1"
        />
        </motion.button>
      </div>

      {/* Subtle Mood Pill (Menu mode only so Roam stays calm and Presenter avoids duplicate status badge) */}
      {mode === "menu" && (
        <span
          className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold tracking-wide ${moodMeta.badgeBg}`}
        >
          {moodMeta.label}
        </span>
      )}
    </div>
  );
}
