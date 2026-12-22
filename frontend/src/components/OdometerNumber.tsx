"use client";

import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
const CELL_EM = 1.15;
const TRACK_HEIGHT_EM = Number((CELL_EM * DIGITS.length).toFixed(2));
const ROLL_SETTLE_MS = 300;
const DELTA_VISIBLE_MS = 1650;
const SHEEN_DURATION_MS = 700;
const EPSILON = 0.005;

function subscribeReducedMotion(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export function usePrefersReducedMotion(): boolean {
  return useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot
  );
}

function triggerSettleHaptic() {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(10);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

/**
 * Triggers an emerald completion sheen once on a genuine `> 0` -> `=== 0` transition.
 * Never fires on initial mount, initial hydration, or when `scopeKey` switches to an already-cleared item.
 */
export function useZeroTransitionSheen(
  value: number,
  ready = true,
  scopeKey?: string
): number {
  const prevValueRef = useRef<number | null>(null);
  const prevScopeRef = useRef<string | undefined>(scopeKey);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [sheenToken, setSheenToken] = useState(0);

  useEffect(() => {
    const safeVal = Number.isFinite(value) ? value : 0;

    if (!ready) {
      return;
    }

    if (prevScopeRef.current !== scopeKey) {
      prevScopeRef.current = scopeKey;
      prevValueRef.current = safeVal;
      return;
    }

    const prev = prevValueRef.current;
    prevValueRef.current = safeVal;

    if (prev !== null && prev > EPSILON && safeVal <= EPSILON) {
      setSheenToken((t) => t + 1);
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setSheenToken(0);
        timerRef.current = null;
      }, SHEEN_DURATION_MS);
    }
  }, [value, ready, scopeKey]);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  return sheenToken;
}

export interface OdometerNumberProps {
  value: number;
  format: (n: number) => string;
  className?: string;
  hapticOnChange?: boolean;
  showDelta?: boolean;
  deltaPolarity?: "debt" | "wealth";
  /** Gate animations until async Dexie hydration completes. Defaults to true. */
  ready?: boolean;
  /** Optional entity identity (e.g. card/strategy/month id) so switching items never emits false delta pills or haptics. */
  scopeKey?: string;
  /** Optional formatter for the delta pill absolute value (defaults to `format`). */
  formatDelta?: (absDiff: number) => string;
  /** Horizontal alignment for the floating delta pill to prevent viewport edge clipping. */
  deltaAlign?: "left" | "right";
}

interface DeltaBadgeState {
  id: number;
  text: string;
  isPositiveTone: boolean;
}

export function OdometerNumber({
  value,
  format,
  className = "",
  hapticOnChange = false,
  showDelta = false,
  deltaPolarity = "wealth",
  ready = true,
  scopeKey,
  formatDelta,
  deltaAlign = "left",
}: OdometerNumberProps) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const formatted = useMemo(() => format(safeValue), [format, safeValue]);
  const prefersReducedMotion = usePrefersReducedMotion();

  const hasHydratedRef = useRef(false);
  const prevValueRef = useRef<number | null>(null);
  const prevScopeRef = useRef<string | undefined>(scopeKey);
  const formatRef = useRef(format);
  const formatDeltaRef = useRef(formatDelta);
  const hapticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deltaTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const deltaSeqRef = useRef(0);

  const [animateRoll, setAnimateRoll] = useState(false);
  const [deltaBadge, setDeltaBadge] = useState<DeltaBadgeState | null>(null);

  useEffect(() => {
    formatRef.current = format;
    formatDeltaRef.current = formatDelta;
  }, [format, formatDelta]);

  useEffect(() => {
    if (!ready) {
      return;
    }

    if (!hasHydratedRef.current) {
      hasHydratedRef.current = true;
      prevValueRef.current = safeValue;
      prevScopeRef.current = scopeKey;
      setAnimateRoll(false);
      return;
    }

    if (prevScopeRef.current !== scopeKey) {
      prevScopeRef.current = scopeKey;
      prevValueRef.current = safeValue;
      setDeltaBadge(null);
      if (deltaTimerRef.current) {
        clearTimeout(deltaTimerRef.current);
        deltaTimerRef.current = null;
      }
      if (hapticTimerRef.current) {
        clearTimeout(hapticTimerRef.current);
        hapticTimerRef.current = null;
      }
      setAnimateRoll(false);
      return;
    }

    const prev = prevValueRef.current;
    prevValueRef.current = safeValue;

    if (prev === null) {
      return;
    }

    const diff = safeValue - prev;
    if (Math.abs(diff) < EPSILON) {
      return;
    }

    setAnimateRoll(!prefersReducedMotion);

    if (hapticOnChange) {
      if (hapticTimerRef.current) clearTimeout(hapticTimerRef.current);
      hapticTimerRef.current = setTimeout(() => {
        triggerSettleHaptic();
        hapticTimerRef.current = null;
      }, ROLL_SETTLE_MS);
    }

    if (showDelta) {
      const fmtDelta = formatDeltaRef.current;
      const absStr = (
        fmtDelta ? fmtDelta(Math.abs(diff)) : formatRef.current(Math.abs(diff))
      ).replace(/^[+-]/, "");
      const sign = diff > 0 ? "+" : "-";
      const isPositiveTone = deltaPolarity === "debt" ? diff < 0 : diff > 0;
      deltaSeqRef.current += 1;
      const id = deltaSeqRef.current;
      setDeltaBadge({
        id,
        text: `${sign}${absStr}`,
        isPositiveTone,
      });
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
      deltaTimerRef.current = setTimeout(() => {
        setDeltaBadge((cur) => (cur && cur.id === id ? null : cur));
        deltaTimerRef.current = null;
      }, DELTA_VISIBLE_MS);
    }
  }, [
    safeValue,
    ready,
    scopeKey,
    prefersReducedMotion,
    hapticOnChange,
    showDelta,
    deltaPolarity,
  ]);

  useEffect(() => {
    return () => {
      if (hapticTimerRef.current) clearTimeout(hapticTimerRef.current);
      if (deltaTimerRef.current) clearTimeout(deltaTimerRef.current);
    };
  }, []);

  const chars = useMemo(() => Array.from(formatted), [formatted]);

  const deltaColorClass = deltaBadge
    ? deltaBadge.isPositiveTone
      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-400"
      : deltaPolarity === "debt"
      ? "bg-amber-500/15 border-amber-500/35 text-amber-400"
      : "bg-rose-500/15 border-rose-500/35 text-rose-400"
    : "";

  return (
    <span className={`relative inline-flex items-center font-mono tabular-nums ${className}`}>
      {prefersReducedMotion ? (
        <span>{formatted}</span>
      ) : (
        <>
          <span className="sr-only">{formatted}</span>
          <span aria-hidden="true" className="inline-flex items-center">
            {chars.map((ch, idx) => {
              const posFromRight = chars.length - 1 - idx;
              const isDigit = ch >= "0" && ch <= "9";
              if (!isDigit) {
                return (
                  <span
                    key={`s-${posFromRight}-${ch}`}
                    className="inline-flex items-center h-[1.15em] leading-[1.15em]"
                  >
                    {ch === " " ? "\u00A0" : ch}
                  </span>
                );
              }
              const digit = ch.charCodeAt(0) - 48;
              const translateY =
                digit === 0 ? "0em" : `-${Number((digit * CELL_EM).toFixed(2))}em`;
              return (
                <span
                  key={`d-${posFromRight}`}
                  className="inline-flex items-start h-[1.15em] overflow-hidden leading-none"
                >
                  <span
                    className="flex flex-col shrink-0 will-change-transform"
                    style={{
                      height: `${TRACK_HEIGHT_EM}em`,
                      transform: `translate3d(0, ${translateY}, 0)`,
                      transition: animateRoll
                        ? "transform 290ms cubic-bezier(0.22, 1, 0.36, 1)"
                        : "none",
                    }}
                  >
                    {DIGITS.map((d) => (
                      <span
                        key={d}
                        className="h-[1.15em] leading-[1.15em] flex items-center justify-center shrink-0"
                      >
                        {d}
                      </span>
                    ))}
                  </span>
                </span>
              );
            })}
          </span>
        </>
      )}

      {showDelta && deltaBadge && (
        <span
          key={deltaBadge.id}
          aria-hidden="true"
          className={`odometer-delta-pill pointer-events-none absolute bottom-full ${
            deltaAlign === "right" ? "right-0" : "left-0"
          } mb-0.5 whitespace-nowrap rounded-full border px-1.5 py-0.5 text-[10px] font-mono font-bold leading-none tabular-nums shadow-sm z-20 ${deltaColorClass}`}
        >
          {deltaBadge.text}
        </span>
      )}
    </span>
  );
}
