"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";

export type PondRippleTone = "emerald" | "amber" | "neutral";

interface RippleInstance {
  id: number;
  x: number;
  y: number;
  size: number;
  tone: PondRippleTone;
}

export function triggerPondHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

function RippleRingList({ ripples }: { ripples: RippleInstance[] }) {
  return (
    <>
      {ripples.map((r) => (
        <React.Fragment key={r.id}>
          <span
            className={`pond-ripple-ring pond-ripple-ring-1 pond-ripple-${r.tone}`}
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              width: `${r.size}px`,
              height: `${r.size}px`,
            }}
          />
          <span
            className={`pond-ripple-ring pond-ripple-ring-2 pond-ripple-${r.tone}`}
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              width: `${r.size * 0.88}px`,
              height: `${r.size * 0.88}px`,
            }}
          />
          <span
            className={`pond-ripple-ring pond-ripple-ring-3 pond-ripple-${r.tone}`}
            style={{
              left: `${r.x}px`,
              top: `${r.y}px`,
              width: `${r.size * 0.72}px`,
              height: `${r.size * 0.72}px`,
            }}
          />
        </React.Fragment>
      ))}
    </>
  );
}

/**
 * Drop-in tap-ripple overlay: place inside any `relative overflow-hidden`
 * button, Link, or interactive card (works cleanly inside `.map()` loops too).
 */
export function PondRipple({
  tone = "emerald",
  hapticMs = 10,
}: {
  tone?: PondRippleTone;
  hapticMs?: number | false;
}) {
  const layerRef = useRef<HTMLSpanElement | null>(null);
  const [ripples, setRipples] = useState<RippleInstance[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    const parent = layerRef.current?.parentElement;
    if (!parent) return;

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      if (parent instanceof HTMLButtonElement && parent.disabled) return;
      if (parent.getAttribute("aria-disabled") === "true") return;

      const rect = parent.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height, 44) * 2.6;
      const hasCoords = e.clientX !== 0 || e.clientY !== 0;
      const x = hasCoords ? e.clientX - rect.left : rect.width / 2;
      const y = hasCoords ? e.clientY - rect.top : rect.height / 2;
      const id = nextIdRef.current++;

      if (hapticMs !== false) {
        triggerPondHaptic(hapticMs);
      }
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      setRipples((prev) => [...prev.slice(-1), { id, x, y, size, tone }]);
      const timer = window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 1120);
      timersRef.current.push(timer);
    };

    parent.addEventListener("pointerdown", handlePointerDown);
    return () => {
      parent.removeEventListener("pointerdown", handlePointerDown);
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, [hapticMs, tone]);

  return (
    <span
      ref={layerRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      <RippleRingList ripples={ripples} />
    </span>
  );
}

/**
 * Hook variant when explicit pointer handler binding is preferred.
 */
export function usePondRipple(
  tone: PondRippleTone = "emerald",
  options: { hapticMs?: number | false } = {}
) {
  const { hapticMs = 10 } = options;
  const [ripples, setRipples] = useState<RippleInstance[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      for (const timer of timersRef.current) {
        window.clearTimeout(timer);
      }
      timersRef.current = [];
    };
  }, []);

  const spawnRipple = useCallback(
    (e: React.PointerEvent<HTMLElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const el = e.currentTarget;
      const rect = el.getBoundingClientRect();
      const size = Math.max(rect.width, rect.height, 44) * 2.6;
      const hasCoords = e.clientX !== 0 || e.clientY !== 0;
      const x = hasCoords ? e.clientX - rect.left : rect.width / 2;
      const y = hasCoords ? e.clientY - rect.top : rect.height / 2;
      const id = nextIdRef.current++;

      if (hapticMs !== false) {
        triggerPondHaptic(hapticMs);
      }
      if (
        typeof window !== "undefined" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ) {
        return;
      }

      setRipples((prev) => [...prev.slice(-1), { id, x, y, size, tone }]);
      const timer = window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 1120);
      timersRef.current.push(timer);
    },
    [hapticMs, tone]
  );

  const rippleLayer = (
    <span
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
    >
      <RippleRingList ripples={ripples} />
    </span>
  );

  return { onPointerDown: spawnRipple, rippleLayer };
}
