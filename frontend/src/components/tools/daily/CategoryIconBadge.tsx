"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatINR } from "@/lib/format";
import { CategoryIcon, triggerHaptic } from "./dailyLedgerHelpers";

interface CategoryIconBadgeProps {
  label: string;
  iconKey: string;
  colorHex: string;
  dayTotal: number;
  monthTotal: number;
}

/**
 * Icon-first category badge with spring press feedback that reveals the category name,
 * today's spend, and month-to-date cumulative spend on hover (desktop) or press-and-hold (touch).
 */
export function CategoryIconBadge({
  label,
  iconKey,
  colorHex,
  dayTotal,
  monthTotal,
}: CategoryIconBadgeProps) {
  const [revealed, setRevealed] = useState(false);
  const [pressing, setPressing] = useState(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimers = useCallback(() => {
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearTimers(), [clearTimers]);

  const handlePointerDown = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    clearTimers();
    setPressing(true);
    pressTimerRef.current = setTimeout(() => {
      setRevealed(true);
      setPressing(false);
      triggerHaptic(10);
    }, 280);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    setPressing(false);
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (revealed) {
      hideTimerRef.current = setTimeout(() => setRevealed(false), 2000);
    }
  };

  return (
    <div className="relative inline-flex items-center">
      <motion.button
        type="button"
        aria-label={label}
        title={label}
        whileHover={{ scale: 1.06 }}
        whileTap={{ scale: 0.92 }}
        animate={pressing ? { scale: 0.92 } : { scale: 1 }}
        transition={{ type: "spring", stiffness: 460, damping: 26 }}
        onMouseEnter={() => setRevealed(true)}
        onMouseLeave={() => setRevealed(false)}
        onFocus={() => setRevealed(true)}
        onBlur={() => setRevealed(false)}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => e.preventDefault()}
        className="select-none touch-manipulation min-h-[40px] min-w-[40px] h-10 w-10 rounded-xl flex items-center justify-center border shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
        style={{
          backgroundColor: `${colorHex}1F`,
          borderColor: `${colorHex}55`,
          color: colorHex,
        }}
      >
        <CategoryIcon iconKey={iconKey} className="h-[18px] w-[18px]" />
      </motion.button>
      <span className="sr-only">{label}</span>

      <AnimatePresence>
        {revealed && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="pointer-events-none absolute left-0 bottom-full mb-2 z-30 whitespace-nowrap rounded-xl bg-[#16161A] border border-white/15 px-3 py-1.5 text-[11px] text-white shadow-2xl"
          >
            <div className="flex items-center gap-1.5 font-semibold">
              <span className="h-2 w-2 rounded-full" style={{ backgroundColor: colorHex }} />
              <span>{label}</span>
              {dayTotal > 0 && (
                <span className="font-mono tabular-nums text-emerald-400">
                  · {formatINR(dayTotal)}
                </span>
              )}
            </div>
            <div className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
              Month-to-date:{" "}
              <span className="text-zinc-200 font-semibold">{formatINR(monthTotal)}</span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
