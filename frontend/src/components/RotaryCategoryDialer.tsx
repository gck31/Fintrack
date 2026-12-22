"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import {
  AnimatePresence,
  motion,
  animate,
  useMotionValue,
  useMotionValueEvent,
  useTransform,
  type MotionValue,
} from "framer-motion";
import { Check } from "lucide-react";
import { buildTagColorMap, getTagColorHex, getTagPillStyle } from "@/lib/colors";
import type { TagColorRecord } from "@/lib/db";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { formatINR, getCategoryColor, parseRenewalCountdown } from "@/lib/format";
import { usePrefersReducedMotion, useZeroTransitionSheen } from "./OdometerNumber";

export interface RotaryCategorySlot {
  id: string;
  label: string;
  fullLabel: string;
  color: string;
  total: number;
  count: number;
  paidCount: number;
  unpaidCount: number;
}

interface RotaryCategoryDialerProps {
  slots: RotaryCategorySlot[];
  activeSlotId: string;
  onSelectSlot: (slotId: string) => void;
  items: EffectiveMonthExpense[];
  selectedMonth: string;
  onTogglePaid: (item: EffectiveMonthExpense) => void;
  onOpenDetails: (item: EffectiveMonthExpense) => void;
  tagColors: TagColorRecord[];
  onHaptic?: () => void;
  emptyMessage?: string;
}

const STEP_DEG = 34;
const DISC_SIZE = 320;
const DISC_RADIUS = DISC_SIZE / 2;
const HUB_SIZE = 128;
const ITEM_ORBIT_RADIUS = 112;
const WHEEL_VIEWPORT_HEIGHT = 180;
const WHEEL_CENTER_Y = 174;
const VELOCITY_WINDOW_MS = 100;
const FLICK_INERTIA_MS = 140;
const MAX_FLICK_SLOTS = 3;

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  "Mandatory Bills": "Mandatory",
  Investment: "Invest",
  Shopping: "Shop",
};

export function getShortCategoryLabel(category: string): string {
  return SHORT_CATEGORY_LABELS[category] || category;
}

export function formatDialerCompact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${sign}₹${Number((abs / 10000000).toFixed(1))}Cr`;
  if (abs >= 100000) return `${sign}₹${Number((abs / 100000).toFixed(1))}L`;
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
  }
  return formatINR(amount);
}

interface VelocitySample {
  angle: number;
  t: number;
}

function computeAngularVelocity(samples: VelocitySample[], now: number): number {
  const recent = samples.filter((s) => now - s.t <= VELOCITY_WINDOW_MS);
  if (recent.length < 2) return 0;
  const first = recent[0];
  const last = recent[recent.length - 1];
  const dt = last.t - first.t;
  if (dt < 8) return 0;
  return (last.angle - first.angle) / dt;
}

function clamp(val: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, val));
}

function normalizeAngleDelta(delta: number): number {
  let d = delta;
  while (d > 180) d -= 360;
  while (d < -180) d += 360;
  return d;
}

interface DialSlotButtonProps {
  slot: RotaryCategorySlot;
  index: number;
  isActive: boolean;
  rotationMV: MotionValue<number>;
  onTap: (index: number) => void;
}

function DialSlotButton({ slot, index, isActive, rotationMV, onTap }: DialSlotButtonProps) {
  const baseAngle = index * STEP_DEG;

  const x = useTransform(rotationMV, (rot) => {
    const rad = ((baseAngle + rot) * Math.PI) / 180;
    return ITEM_ORBIT_RADIUS * Math.sin(rad);
  });

  const y = useTransform(rotationMV, (rot) => {
    const rad = ((baseAngle + rot) * Math.PI) / 180;
    return -ITEM_ORBIT_RADIUS * Math.cos(rad);
  });

  const scale = useTransform(rotationMV, (rot) => {
    const dist = Math.abs(baseAngle + rot);
    if (dist > 85) return 0.72;
    const computed = 1.08 - (dist / 85) * 0.3;
    return dist <= STEP_DEG * 2 ? Math.max(0.9, computed) : computed;
  });

  const opacity = useTransform(rotationMV, (rot) => {
    const dist = Math.abs(baseAngle + rot);
    if (dist >= 86) return 0;
    if (dist <= 12) return 1;
    if (dist <= STEP_DEG) {
      return 1 - ((dist - 12) / (STEP_DEG - 12)) * 0.14;
    }
    if (dist <= STEP_DEG * 2) {
      return 0.86 - ((dist - STEP_DEG) / STEP_DEG) * 0.34;
    }
    return Math.max(0, 0.52 * (1 - (dist - STEP_DEG * 2) / (86 - STEP_DEG * 2)));
  });

  return (
    <motion.button
      type="button"
      data-slot-id={slot.id}
      role="radio"
      aria-checked={isActive}
      aria-label={`${slot.fullLabel} (${slot.unpaidCount} unpaid)`}
      onClick={(e) => {
        // Keyboard activations (detail === 0) aren't preceded by pointerup
        if (e.detail === 0) {
          onTap(index);
        }
      }}
      style={{
        x,
        y,
        scale,
        opacity,
        left: "50%",
        top: WHEEL_CENTER_Y,
        translateX: "-50%",
        translateY: "-50%",
      }}
      className={`absolute min-h-[40px] before:content-[''] before:absolute before:-inset-1 flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold border whitespace-nowrap transition-colors select-none ${
        isActive
          ? "z-20 bg-emerald-500/20 border-emerald-400/70 text-white shadow-[0_0_16px_rgba(16,185,129,0.28)]"
          : "z-10 bg-[#16161A] border-white/10 text-zinc-300 hover:border-white/25"
      }`}
    >
      <span
        className="h-2 w-2 rounded-full shrink-0"
        style={{ backgroundColor: slot.color }}
      />
      <span className="max-w-[74px] truncate">{slot.label}</span>
      {slot.unpaidCount > 0 && (
        <span
          className={`rounded-full px-1.5 py-0.5 text-[9px] font-mono font-bold leading-none tabular-nums ${
            isActive
              ? "bg-emerald-400 text-black"
              : "bg-white/10 text-zinc-300"
          }`}
        >
          {slot.unpaidCount}
        </span>
      )}
    </motion.button>
  );
}

export function RotaryCategoryDialer({
  slots,
  activeSlotId,
  onSelectSlot,
  items,
  selectedMonth,
  onTogglePaid,
  onOpenDetails,
  tagColors,
  onHaptic,
  emptyMessage,
}: RotaryCategoryDialerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const rotationMV = useMotionValue(0);
  const animControlsRef = useRef<ReturnType<typeof animate> | null>(null);
  const isDraggingRef = useRef(false);
  const isInertiaAnimatingRef = useRef(false);
  const velocitySamplesRef = useRef<VelocitySample[]>([]);
  const prefersReducedMotion = usePrefersReducedMotion();
  const dragStateRef = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastAngle: 0,
    unwrappedAngle: 0,
    lastTime: 0,
    hasMoved: false,
    captured: false,
    pressedSlotId: null as string | null,
  });

  const activeIndex = useMemo(() => {
    const idx = slots.findIndex((s) => s.id === activeSlotId);
    return idx >= 0 ? idx : 0;
  }, [slots, activeSlotId]);

  const activeSlot = slots[activeIndex] || slots[0];
  const activePaidPct =
    activeSlot && activeSlot.count > 0
      ? Math.round((activeSlot.paidCount / activeSlot.count) * 100)
      : 0;
  const activeSheenToken = useZeroTransitionSheen(
    activeSlot ? activeSlot.unpaidCount : 0,
    Boolean(activeSlot && activeSlot.count > 0),
    activeSlot?.id
  );
  const lastDetentRef = useRef(activeIndex);
  const animTargetIdxRef = useRef<number | null>(null);
  const lastPointerTapAtRef = useRef(0);
  const tagColorMap = useMemo(() => buildTagColorMap(tagColors), [tagColors]);

  const minRot = -Math.max(0, slots.length - 1) * STEP_DEG;
  const maxRot = 0;

  const triggerDetentTick = useCallback(() => {
    if (prefersReducedMotion) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(8);
      } catch {
        // Ignore unsupported vibration errors
      }
    }
  }, [prefersReducedMotion]);

  const tickLines = useMemo(() => {
    const lines: Array<{ key: string; isMajor: boolean; x1: number; y1: number; x2: number; y2: number }> = [];
    const slotCount = Math.max(slots.length, 1);
    const makeTick = (angleDeg: number, isMajor: boolean, key: string) => {
      const rad = (angleDeg * Math.PI) / 180;
      const outerR = isMajor ? DISC_RADIUS - 5 : DISC_RADIUS - 6;
      const innerR = isMajor ? DISC_RADIUS - 18 : DISC_RADIUS - 11;
      return {
        key,
        isMajor,
        x1: DISC_RADIUS + innerR * Math.sin(rad),
        y1: DISC_RADIUS - innerR * Math.cos(rad),
        x2: DISC_RADIUS + outerR * Math.sin(rad),
        y2: DISC_RADIUS - outerR * Math.cos(rad),
      };
    };

    const minorStep = STEP_DEG / 4;
    const minStepIdx = -3;
    const maxStepIdx = slotCount + 2;
    const seen = new Set<number>();

    for (let s = minStepIdx; s <= maxStepIdx; s++) {
      const baseAngle = s * STEP_DEG;
      if (s >= 0 && s < slots.length) {
        const keyDeg = Math.round(((baseAngle % 360) + 360) % 360 * 10);
        if (!seen.has(keyDeg)) {
          seen.add(keyDeg);
          lines.push(makeTick(baseAngle, true, `M-${s}`));
        }
      }
      for (let k = 1; k <= 3; k++) {
        const a = baseAngle + k * minorStep;
        const keyDeg = Math.round(((a % 360) + 360) % 360 * 10);
        if (!seen.has(keyDeg)) {
          seen.add(keyDeg);
          lines.push(makeTick(a, false, `m-${s}-${k}`));
        }
      }
    }
    return lines;
  }, [slots.length]);

  const scrollWorkspaceIntoView = useCallback(() => {
    const el = wheelRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const bottomNavClearance = 84;
    if (rect.bottom > window.innerHeight - bottomNavClearance) {
      el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth", block: "end" });
    }
  }, [prefersReducedMotion]);

  const snapToIndex = useCallback(
    (index: number, emitHaptic = true, fromInertia = false) => {
      const clampedIdx = clamp(index, 0, Math.max(0, slots.length - 1));
      const targetRot = -clampedIdx * STEP_DEG;

      animTargetIdxRef.current = clampedIdx;
      const crossingDuringInertia =
        fromInertia && !prefersReducedMotion && clampedIdx !== lastDetentRef.current;
      isInertiaAnimatingRef.current = crossingDuringInertia;

      if (!crossingDuringInertia) {
        lastDetentRef.current = clampedIdx;
      }

      animControlsRef.current?.stop();
      if (prefersReducedMotion) {
        isInertiaAnimatingRef.current = false;
        lastDetentRef.current = clampedIdx;
        rotationMV.set(targetRot);
        animTargetIdxRef.current = null;
      } else {
        const controls = animate(rotationMV, targetRot, {
          type: "spring",
          stiffness: fromInertia ? 280 : 380,
          damping: fromInertia ? 30 : 34,
          mass: fromInertia ? 0.85 : 0.75,
          onComplete: () => {
            isInertiaAnimatingRef.current = false;
            lastDetentRef.current = clampedIdx;
            if (animTargetIdxRef.current === clampedIdx) {
              animTargetIdxRef.current = null;
            }
          },
        });
        animControlsRef.current = controls;
      }

      const slot = slots[clampedIdx];
      if (slot && slot.id !== activeSlotId) {
        onSelectSlot(slot.id);
        if (!fromInertia && emitHaptic && !prefersReducedMotion) onHaptic?.();
      } else if (!fromInertia && emitHaptic && !prefersReducedMotion && slots.length > 1) {
        onHaptic?.();
      }
      scrollWorkspaceIntoView();
    },
    [slots, activeSlotId, onSelectSlot, onHaptic, rotationMV, scrollWorkspaceIntoView, prefersReducedMotion]
  );

  // Sync wheel position if activeSlotId changes externally (e.g., via Insights chart or filter reset)
  useEffect(() => {
    if (isDraggingRef.current) return;
    // Skip restarting spring if we are already animating toward this exact activeIndex
    if (animTargetIdxRef.current === activeIndex) return;
    const targetRot = -activeIndex * STEP_DEG;
    if (Math.abs(rotationMV.get() - targetRot) > 0.5) {
      lastDetentRef.current = activeIndex;
      isInertiaAnimatingRef.current = false;
      animControlsRef.current?.stop();
      if (prefersReducedMotion) {
        rotationMV.set(targetRot);
        animTargetIdxRef.current = null;
      } else {
        animTargetIdxRef.current = activeIndex;
        animControlsRef.current = animate(rotationMV, targetRot, {
          type: "spring",
          stiffness: 360,
          damping: 32,
          mass: 0.75,
          onComplete: () => {
            if (animTargetIdxRef.current === activeIndex) {
              animTargetIdxRef.current = null;
            }
          },
        });
      }
    }
  }, [activeIndex, rotationMV, prefersReducedMotion]);

  // Emit 8ms mechanical detent tick + live category switch ONLY while user is actively dragging
  // (Programmatic snapToIndex / inertia animations must never overwrite activeSlotId mid-flight)
  useMotionValueEvent(rotationMV, "change", (latest) => {
    if (!slots.length) return;
    const nearestIdx = clamp(Math.round(-latest / STEP_DEG), 0, slots.length - 1);

    if (!isDraggingRef.current || !dragStateRef.current.hasMoved) {
      if (isInertiaAnimatingRef.current && nearestIdx !== lastDetentRef.current) {
        lastDetentRef.current = nearestIdx;
        triggerDetentTick();
      }
      return;
    }

    if (nearestIdx !== lastDetentRef.current) {
      lastDetentRef.current = nearestIdx;
      triggerDetentTick();
      const targetSlot = slots[nearestIdx];
      if (targetSlot && targetSlot.id !== activeSlotId) {
        onSelectSlot(targetSlot.id);
      }
    }
  });

  const getPointerAngle = (clientX: number, clientY: number): number => {
    const el = wheelRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + WHEEL_CENTER_Y;
    return (Math.atan2(clientX - cx, -(clientY - cy)) * 180) / Math.PI;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Protect Android system edge-back gesture zones (24px left/right edges)
    if (
      typeof window !== "undefined" &&
      (e.clientX < 24 || e.clientX > window.innerWidth - 24)
    ) {
      return;
    }

    animControlsRef.current?.stop();
    isInertiaAnimatingRef.current = false;
    const targetEl = e.target as HTMLElement | null;
    const pressedSlotId = targetEl?.closest("[data-slot-id]")?.getAttribute("data-slot-id") || null;
    const startAngle = getPointerAngle(e.clientX, e.clientY);
    const now = performance.now();

    velocitySamplesRef.current = [{ angle: 0, t: now }];
    isDraggingRef.current = true;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastAngle: startAngle,
      unwrappedAngle: 0,
      lastTime: now,
      hasMoved: false,
      captured: false,
      pressedSlotId,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!isDraggingRef.current || st.pointerId !== e.pointerId) return;

    const distMoved = Math.hypot(e.clientX - st.startX, e.clientY - st.startY);
    if (!st.hasMoved && distMoved > 12) {
      st.hasMoved = true;
      if (!st.captured) {
        try {
          e.currentTarget.setPointerCapture(e.pointerId);
          st.captured = true;
        } catch {
          // Ignore unsupported capture
        }
      }
    }
    if (!st.hasMoved) return;

    const currentAngle = getPointerAngle(e.clientX, e.clientY);
    const delta = normalizeAngleDelta(currentAngle - st.lastAngle);
    const now = performance.now();

    const currentRot = rotationMV.get();
    let nextRot = currentRot + delta;
    if (nextRot > maxRot) {
      nextRot = maxRot + (nextRot - maxRot) * 0.35;
    } else if (nextRot < minRot) {
      nextRot = minRot + (nextRot - minRot) * 0.35;
    }
    rotationMV.set(nextRot);

    st.unwrappedAngle += delta;
    st.lastAngle = currentAngle;
    st.lastTime = now;

    const cutoff = now - VELOCITY_WINDOW_MS;
    const samples = velocitySamplesRef.current;
    samples.push({ angle: st.unwrappedAngle, t: now });
    while (samples.length > 2 && samples[0].t < cutoff) {
      samples.shift();
    }
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!isDraggingRef.current || st.pointerId !== e.pointerId) return;
    isDraggingRef.current = false;

    if (st.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
    }

    if (!st.hasMoved) {
      velocitySamplesRef.current = [];
      lastPointerTapAtRef.current = Date.now();

      if (st.pressedSlotId) {
        const idx = slots.findIndex((s) => s.id === st.pressedSlotId);
        if (idx >= 0) {
          if (idx === activeIndex) {
            if (!prefersReducedMotion) onHaptic?.();
          } else {
            snapToIndex(idx, true);
          }
          return;
        }
      }

      if (slots.length > 0 && wheelRef.current) {
        const rect = wheelRef.current.getBoundingClientRect();
        const relX = e.clientX - (rect.left + rect.width / 2);
        const relY = e.clientY - (rect.top + WHEEL_CENTER_Y);
        const isCenterHub = Math.hypot(relX, relY) <= 68;
        if (isCenterHub) {
          const nextIdx = (activeIndex + 1) % slots.length;
          if (slots.length <= 1) {
            if (!prefersReducedMotion) onHaptic?.();
          } else {
            snapToIndex(nextIdx, true);
          }
        }
      }
      return;
    }

    const maxIdx = Math.max(0, slots.length - 1);
    const releaseIdx = clamp(Math.round(-rotationMV.get() / STEP_DEG), 0, maxIdx);

    if (prefersReducedMotion) {
      velocitySamplesRef.current = [];
      animTargetIdxRef.current = releaseIdx;
      snapToIndex(releaseIdx, false, false);
      return;
    }

    const releaseVelocity = computeAngularVelocity(velocitySamplesRef.current, performance.now());
    velocitySamplesRef.current = [];

    const projectedRot = clamp(rotationMV.get() + releaseVelocity * FLICK_INERTIA_MS, minRot, maxRot);
    const rawTargetIdx = clamp(Math.round(-projectedRot / STEP_DEG), 0, maxIdx);
    const clampedOffset = clamp(rawTargetIdx - releaseIdx, -MAX_FLICK_SLOTS, MAX_FLICK_SLOTS);
    const targetIdx = clamp(releaseIdx + clampedOffset, 0, maxIdx);

    // Lock animTargetIdxRef before snapToIndex so useMotionValueEvent never bounces back mid-spring
    animTargetIdxRef.current = targetIdx;
    snapToIndex(targetIdx, true, true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!isDraggingRef.current || st.pointerId !== e.pointerId) return;
    isDraggingRef.current = false;
    isInertiaAnimatingRef.current = false;
    velocitySamplesRef.current = [];

    if (st.captured) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore release errors
      }
      st.captured = false;
    }
    st.hasMoved = false;
    st.pressedSlotId = null;
    st.pointerId = -1;

    snapToIndex(activeIndex, false, false);
  };

  const handleWheelKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === "ArrowRight") {
      e.preventDefault();
      snapToIndex(activeIndex + 1, true);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      snapToIndex(activeIndex - 1, true);
    }
  };

  return (
    <div
      ref={containerRef}
      className="obsidian-card rounded-2xl overflow-x-clip flex flex-col w-full max-w-full min-w-0 scroll-mb-24"
    >
      {/* Focused Category Header */}
      {activeSlot && (
        <div className="shrink-0 relative bg-white/[0.02] rounded-t-2xl border-b border-white/[0.06] overflow-hidden">
          <div className="px-4 py-3 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0 shadow-sm"
                style={{ backgroundColor: activeSlot.color }}
              />
              <span className="text-sm font-bold text-white truncate">
                {activeSlot.fullLabel}
              </span>
              <span className="rounded-full bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono text-zinc-300 tabular-nums shrink-0">
                {activeSlot.paidCount}/{activeSlot.count} paid
              </span>
            </div>
            <span className="text-sm font-mono font-bold tabular-nums text-emerald-400 shrink-0">
              {formatINR(activeSlot.total)}
            </span>
          </div>
          {activeSlot.count > 0 && (
            <div className="relative h-[2.5px] w-full bg-white/[0.05] overflow-hidden">
              <div
                className="h-full rounded-full transition-[width] duration-300 ease-out"
                style={{
                  width: `${activePaidPct}%`,
                  backgroundColor:
                    activeSlot.unpaidCount === 0 ? "#10B981" : activeSlot.color,
                }}
              />
              {activeSheenToken > 0 && (
                <span
                  key={activeSheenToken}
                  aria-hidden="true"
                  className="emerald-completion-sheen pointer-events-none absolute inset-0"
                />
              )}
            </div>
          )}
        </div>
      )}

      {/* Naturally Expanding Category Expense Stage (dynamic clearance above sticky dialer + nav) */}
      <div className={`min-h-[120px] px-3 pt-3 ${items.length <= 2 ? "pb-24" : "pb-64"}`}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeSlot?.id || "empty"}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.16, ease: "easeOut" }}
            className="space-y-2"
          >
            {items.length === 0 ? (
              <div className="py-12 text-center text-xs text-zinc-500">
                {emptyMessage || `No expenses in ${activeSlot?.fullLabel || "this category"} for ${selectedMonth}.`}
              </div>
            ) : (
              items.map((resolved) => {
                const exp = resolved.expense;
                const isPaid = resolved.isPaid;
                const isArchived = resolved.isArchived;
                const catColor = getCategoryColor(exp.category);
                const renewal = parseRenewalCountdown(exp.renewal_note);

                return (
                  <motion.div
                    key={exp.id}
                    whileTap={{ scale: 0.99 }}
                    onClick={() => onOpenDetails(resolved)}
                    className="cursor-pointer rounded-2xl bg-[#0D0D0F]/90 border border-white/[0.07] hover:border-white/15 px-3.5 py-2.5 relative overflow-hidden flex items-center justify-between gap-2.5"
                  >
                    <div
                      className="absolute left-0 top-0 bottom-0 w-1"
                      style={{ backgroundColor: catColor }}
                    />
                    <div className="min-w-0 flex-1 pl-1.5 space-y-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className={`text-sm font-bold truncate ${
                            isPaid ? "text-zinc-400 line-through decoration-emerald-500/40" : "text-white"
                          }`}
                        >
                          {exp.expense}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 flex-wrap text-[10px]">
                        {activeSlot?.id === "All" && (
                          <span className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.07]">
                            <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }} />
                            {exp.category}
                          </span>
                        )}
                        {exp.mode && (
                          <span
                            style={getTagPillStyle(getTagColorHex(tagColorMap, exp.mode))}
                            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold"
                          >
                            {exp.mode}
                          </span>
                        )}
                        {exp.remarks && (
                          <span
                            style={getTagPillStyle(getTagColorHex(tagColorMap, exp.remarks))}
                            className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 font-semibold"
                          >
                            {exp.remarks}
                          </span>
                        )}
                        {renewal && (
                          <span className="rounded-md bg-amber-500/15 px-1.5 py-0.5 text-amber-300 font-medium">
                            {renewal.label}
                          </span>
                        )}
                        {isArchived && (
                          <span className="rounded-md bg-amber-500/20 px-1.5 py-0.5 text-amber-300 font-semibold">
                            Archived
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-2.5 shrink-0">
                      <span className="text-sm font-bold font-mono tabular-nums text-white">
                        {formatINR(resolved.effectiveAmount)}
                      </span>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.88 }}
                        onClick={(e) => {
                          e.stopPropagation();
                          onTogglePaid(resolved);
                        }}
                        aria-label={isPaid ? `Mark ${exp.expense} unpaid` : `Mark ${exp.expense} paid`}
                        className={`min-h-[44px] min-w-[44px] h-11 w-11 rounded-xl flex items-center justify-center border transition ${
                          isPaid
                            ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/20"
                            : "bg-white/[0.05] border-white/15 text-zinc-500 hover:border-emerald-500/50"
                        }`}
                      >
                        <Check className={`h-4 w-4 stroke-[3] ${isPaid ? "opacity-100" : "opacity-35"}`} />
                      </motion.button>
                    </div>
                  </motion.div>
                );
              })
            )}
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Half-Wheel Rotary Category Dialer (Pinned/Sticky Above Mobile Bottom Nav) */}
      <div
        ref={wheelRef}
        data-no-tab-swipe="true"
        role="radiogroup"
        aria-label="Category rotary dialer"
        tabIndex={0}
        onKeyDown={handleWheelKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerEnd}
        onPointerCancel={handlePointerCancel}
        style={{ height: WHEEL_VIEWPORT_HEIGHT }}
        className="sticky bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-20 shrink-0 w-full overflow-hidden rounded-b-2xl select-none touch-none border-t border-white/[0.07] bg-[#0D0D0F]/80 backdrop-blur-md cursor-grab active:cursor-grabbing focus:outline-none"
      >
        {/* Stationary Emerald Active-Notch Indicator at 12 o'clock */}
        <div className="pointer-events-none absolute top-1.5 left-1/2 -translate-x-1/2 z-20 flex flex-col items-center">
          <div className="relative h-1.5 w-9 rounded-full bg-emerald-400 rotary-pointer-glow overflow-hidden">
            <span
              aria-hidden="true"
              className="absolute inset-x-1 top-[1px] h-[1.5px] rounded-full bg-white/65"
            />
          </div>
          <div className="w-0 h-0 border-l-[5.5px] border-r-[5.5px] border-t-[7px] border-l-transparent border-r-transparent border-t-emerald-400 mt-0.5 rotary-pointer-tip" />
        </div>

        {/* Rotating Obsidian / Metallic Disc & Radial Tick Marks */}
        <motion.div
          style={{
            width: DISC_SIZE,
            height: DISC_SIZE,
            left: "50%",
            top: WHEEL_CENTER_Y - DISC_RADIUS,
            marginLeft: -DISC_RADIUS,
            rotate: rotationMV,
          }}
          className="pointer-events-none absolute rounded-full rotary-disc-surface"
        >
          <svg
            width={DISC_SIZE}
            height={DISC_SIZE}
            viewBox={`0 0 ${DISC_SIZE} ${DISC_SIZE}`}
            className="w-full h-full"
          >
            <circle
              cx={DISC_RADIUS}
              cy={DISC_RADIUS}
              r={DISC_RADIUS - 2}
              fill="none"
              stroke="currentColor"
              className="text-zinc-500/20"
              strokeWidth="1"
            />
            <circle
              cx={DISC_RADIUS}
              cy={DISC_RADIUS}
              r={DISC_RADIUS - 24}
              fill="none"
              stroke="currentColor"
              className="text-zinc-500/15"
              strokeWidth="1"
            />
            <circle
              cx={DISC_RADIUS}
              cy={DISC_RADIUS}
              r={76}
              fill="none"
              stroke="currentColor"
              className="text-zinc-500/20"
              strokeWidth="1"
            />
            {tickLines.map((t) => (
              <line
                key={t.key}
                x1={t.x1}
                y1={t.y1}
                x2={t.x2}
                y2={t.y2}
                stroke="currentColor"
                strokeLinecap="round"
                strokeWidth={t.isMajor ? 2 : 1}
                className={t.isMajor ? "rotary-tick-major" : "rotary-tick-minor"}
              />
            ))}
          </svg>
        </motion.div>

        {/* Orbiting Category Slots */}
        {slots.map((slot, idx) => (
          <DialSlotButton
            key={slot.id}
            slot={slot}
            index={idx}
            isActive={idx === activeIndex}
            rotationMV={rotationMV}
            onTap={(index) => {
              if (Date.now() - lastPointerTapAtRef.current < 450) return;
              snapToIndex(index, true);
            }}
          />
        ))}

        {/* Stationary Center Metallic Hub with Live Telemetry */}
        <div
          data-dialer-hub="true"
          style={{
            width: HUB_SIZE,
            height: HUB_SIZE,
            left: "50%",
            top: WHEEL_CENTER_Y - HUB_SIZE / 2,
            marginLeft: -HUB_SIZE / 2,
          }}
          className="pointer-events-none absolute z-10 rounded-full rotary-hub-surface flex flex-col items-center justify-start pt-2 px-2.5 text-center"
        >
          <span className="text-[9px] font-semibold leading-tight text-zinc-300 truncate max-w-[72px]">
            {activeSlot?.label || "All"}
          </span>
          <span className="mt-0.5 text-[13px] font-bold font-mono tabular-nums leading-tight text-white truncate max-w-[88px]">
            {formatDialerCompact(activeSlot?.total ?? 0)}
          </span>
          {activeSlot && activeSlot.count > 0 && activeSlot.unpaidCount === 0 ? (
            <span className="mt-0.5 inline-flex items-center rounded-full bg-emerald-500/15 border border-emerald-400/40 px-1.5 py-0.5 text-[9px] font-mono font-bold leading-none text-emerald-400 whitespace-nowrap">
              ✓ Cleared
            </span>
          ) : (
            <span className="mt-0.5 text-[9px] font-mono font-medium leading-none tabular-nums text-zinc-400 whitespace-nowrap">
              {activeSlot ? `${activeSlot.paidCount}/${activeSlot.count} paid` : "0/0 paid"}
            </span>
          )}
          <span className="mt-1 text-[8px] font-bold uppercase leading-none tracking-[0.16em] text-emerald-400/90 whitespace-nowrap">
            Spin · Tap
          </span>
        </div>
      </div>
    </div>
  );
}
