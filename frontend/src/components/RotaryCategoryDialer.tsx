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
import { useZeroTransitionSheen } from "./OdometerNumber";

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
const ITEM_ORBIT_RADIUS = 112;
const WHEEL_VIEWPORT_HEIGHT = 166;
const WHEEL_CENTER_Y = 174;

const SHORT_CATEGORY_LABELS: Record<string, string> = {
  "Mandatory Bills": "Mandatory",
  Investment: "Invest",
  Shopping: "Shop",
};

export function getShortCategoryLabel(category: string): string {
  return SHORT_CATEGORY_LABELS[category] || category;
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
    if (dist >= 84) return 0;
    if (dist <= 40) return 1;
    return Math.max(0, 1 - (dist - 40) / 44);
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
      className={`absolute min-h-[40px] flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[11px] font-semibold border whitespace-nowrap transition-colors select-none ${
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
  const dragStateRef = useRef({
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastAngle: 0,
    lastTime: 0,
    velocityDegPerMs: 0,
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

  const tickLines = useMemo(() => {
    return Array.from({ length: 72 }, (_, i) => {
      const angleDeg = i * 5;
      const rad = (angleDeg * Math.PI) / 180;
      const isMajor = i % 6 === 0;
      const outerR = DISC_RADIUS - 6;
      const innerR = isMajor ? DISC_RADIUS - 17 : DISC_RADIUS - 12;
      return {
        key: i,
        isMajor,
        x1: DISC_RADIUS + innerR * Math.sin(rad),
        y1: DISC_RADIUS - innerR * Math.cos(rad),
        x2: DISC_RADIUS + outerR * Math.sin(rad),
        y2: DISC_RADIUS - outerR * Math.cos(rad),
      };
    });
  }, []);

  const scrollWorkspaceIntoView = useCallback(() => {
    const el = wheelRef.current;
    if (!el || typeof window === "undefined") return;
    const rect = el.getBoundingClientRect();
    const bottomNavClearance = 84;
    if (rect.bottom > window.innerHeight - bottomNavClearance) {
      el.scrollIntoView({ behavior: "smooth", block: "end" });
    }
  }, []);

  const snapToIndex = useCallback(
    (index: number, emitHaptic = true) => {
      const clampedIdx = clamp(index, 0, Math.max(0, slots.length - 1));
      const targetRot = -clampedIdx * STEP_DEG;

      animTargetIdxRef.current = clampedIdx;
      lastDetentRef.current = clampedIdx;

      animControlsRef.current?.stop();
      const controls = animate(rotationMV, targetRot, {
        type: "spring",
        stiffness: 380,
        damping: 34,
        mass: 0.75,
        onComplete: () => {
          if (animTargetIdxRef.current === clampedIdx) {
            animTargetIdxRef.current = null;
          }
        },
      });
      animControlsRef.current = controls;

      const slot = slots[clampedIdx];
      if (slot && slot.id !== activeSlotId) {
        onSelectSlot(slot.id);
        if (emitHaptic) onHaptic?.();
      } else if (emitHaptic && slots.length > 1) {
        onHaptic?.();
      }
      scrollWorkspaceIntoView();
    },
    [slots, activeSlotId, onSelectSlot, onHaptic, rotationMV, scrollWorkspaceIntoView]
  );

  // Sync wheel position if activeSlotId changes externally (e.g., via Insights chart or filter reset)
  useEffect(() => {
    if (isDraggingRef.current) return;
    // Skip restarting spring if we are already animating toward this exact activeIndex
    if (animTargetIdxRef.current === activeIndex) return;
    const targetRot = -activeIndex * STEP_DEG;
    if (Math.abs(rotationMV.get() - targetRot) > 0.5) {
      lastDetentRef.current = activeIndex;
      animTargetIdxRef.current = activeIndex;
      animControlsRef.current?.stop();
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
  }, [activeIndex, rotationMV]);

  // Emit haptic + live category switch ONLY while user is actively dragging the wheel
  // (Programmatic snapToIndex animations must never overwrite the target slot mid-flight)
  useMotionValueEvent(rotationMV, "change", (latest) => {
    if (!slots.length || !isDraggingRef.current || !dragStateRef.current.hasMoved) return;
    const nearestIdx = clamp(Math.round(-latest / STEP_DEG), 0, slots.length - 1);
    if (nearestIdx !== lastDetentRef.current) {
      lastDetentRef.current = nearestIdx;
      onHaptic?.();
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
    const targetEl = e.target as HTMLElement | null;
    const pressedSlotId = targetEl?.closest("[data-slot-id]")?.getAttribute("data-slot-id") || null;

    isDraggingRef.current = true;
    dragStateRef.current = {
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastAngle: getPointerAngle(e.clientX, e.clientY),
      lastTime: performance.now(),
      velocityDegPerMs: 0,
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
    const dt = Math.max(8, now - st.lastTime);

    const currentRot = rotationMV.get();
    let nextRot = currentRot + delta;
    if (nextRot > maxRot) {
      nextRot = maxRot + (nextRot - maxRot) * 0.35;
    } else if (nextRot < minRot) {
      nextRot = minRot + (nextRot - minRot) * 0.35;
    }
    rotationMV.set(nextRot);

    st.velocityDegPerMs = st.velocityDegPerMs * 0.55 + (delta / dt) * 0.45;
    st.lastAngle = currentAngle;
    st.lastTime = now;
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
      lastPointerTapAtRef.current = Date.now();

      if (st.pressedSlotId) {
        const idx = slots.findIndex((s) => s.id === st.pressedSlotId);
        if (idx >= 0) {
          if (idx === activeIndex) {
            onHaptic?.();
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
            onHaptic?.();
          } else {
            snapToIndex(nextIdx, true);
          }
        }
      }
      return;
    }

    const projected = clamp(rotationMV.get() + st.velocityDegPerMs * 130, minRot, maxRot);
    const targetIdx = clamp(Math.round(-projected / STEP_DEG), 0, Math.max(0, slots.length - 1));
    snapToIndex(targetIdx, true);
  };

  const handlePointerCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    if (!isDraggingRef.current || st.pointerId !== e.pointerId) return;
    isDraggingRef.current = false;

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

    snapToIndex(activeIndex, false);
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
          <div className="h-1.5 w-8 rounded-full bg-emerald-400 shadow-[0_0_12px_rgba(16,185,129,0.75)]" />
          <div className="w-0 h-0 border-l-[5px] border-r-[5px] border-t-[6px] border-l-transparent border-r-transparent border-t-emerald-400 mt-0.5" />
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
              r={DISC_RADIUS - 26}
              fill="none"
              stroke="currentColor"
              className="text-zinc-500/15"
              strokeWidth="1"
            />
            <circle
              cx={DISC_RADIUS}
              cy={DISC_RADIUS}
              r={80}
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
                strokeWidth={t.isMajor ? 1.5 : 1}
                className={t.isMajor ? "text-emerald-400/55" : "text-zinc-500/35"}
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

        {/* Stationary Center Metallic Hub */}
        <div
          style={{
            width: 126,
            height: 126,
            left: "50%",
            top: WHEEL_CENTER_Y - 63,
            marginLeft: -63,
          }}
          className="pointer-events-none absolute z-10 rounded-full rotary-hub-surface flex flex-col items-center justify-start pt-4 px-3 text-center"
        >
          <span className="text-[9px] font-bold uppercase tracking-[0.18em] text-emerald-400">
            Spin · Tap
          </span>
          <span className="mt-0.5 text-xs font-bold text-white truncate max-w-[96px]">
            {activeSlot?.label || "All"}
          </span>
        </div>
      </div>
    </div>
  );
}
