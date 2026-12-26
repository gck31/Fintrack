"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatINR } from "@/lib/format";
import {
  CategoryIcon,
  formatCalendarCompact,
  triggerHaptic,
  type DayCategorySummary,
} from "./dailyLedgerHelpers";

interface CalendarDayCellProps {
  dayNum: number;
  dayTotal: number;
  categories: DayCategorySummary[];
  monthCategoryTotals: Map<string, number>;
  isSelected: boolean;
  isToday: boolean;
  onSelect: (dayNum: number) => void;
}

export function CalendarDayCell({
  dayNum,
  dayTotal,
  categories,
  monthCategoryTotals,
  isSelected,
  isToday,
  onSelect,
}: CalendarDayCellProps) {
  const [peekOpen, setPeekOpen] = useState(false);
  const pressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressedRef = useRef(false);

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
    if (e.pointerType === "mouse" || categories.length === 0) return;
    clearTimers();
    longPressedRef.current = false;
    pressTimerRef.current = setTimeout(() => {
      longPressedRef.current = true;
      setPeekOpen(true);
      triggerHaptic(10);
    }, 340);
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent) => {
    if (e.pointerType === "mouse") return;
    if (pressTimerRef.current) {
      clearTimeout(pressTimerRef.current);
      pressTimerRef.current = null;
    }
    if (longPressedRef.current) {
      hideTimerRef.current = setTimeout(() => setPeekOpen(false), 2200);
    }
  };

  const handleClick = () => {
    if (longPressedRef.current) {
      longPressedRef.current = false;
      return;
    }
    onSelect(dayNum);
  };

  return (
    <div className="relative min-w-0">
      <motion.button
        type="button"
        whileHover={{ scale: 1.02 }}
        whileTap={{ scale: 0.95 }}
        transition={{ type: "spring", stiffness: 460, damping: 28 }}
        onClick={handleClick}
        onPointerDown={handlePointerDown}
        onPointerUp={handlePointerUpOrCancel}
        onPointerCancel={handlePointerUpOrCancel}
        onContextMenu={(e) => {
          if (categories.length > 0) e.preventDefault();
        }}
        className={`w-full cursor-pointer group min-w-0 overflow-hidden min-h-[60px] sm:min-h-[84px] rounded-xl p-1.5 sm:p-2 border text-left flex flex-col justify-between transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
          isSelected
            ? "bg-emerald-500/15 border-emerald-500/70 ring-1 ring-emerald-500/40"
            : dayTotal > 0
            ? "bg-[#0D0D0F] border-white/10 hover:border-emerald-500/40"
            : "bg-[#0D0D0F]/70 border-white/[0.06] hover:border-white/20"
        }`}
      >
        <div className="flex items-center justify-between w-full">
          <span
            className={`text-[11px] sm:text-xs font-mono tabular-nums font-bold ${
              isSelected
                ? "text-emerald-300"
                : isToday
                ? "text-amber-400"
                : "text-zinc-300"
            }`}
          >
            {dayNum}
          </span>
          {isToday && <span title="Today" className="h-1.5 w-1.5 rounded-full bg-amber-400" />}
        </div>

        <div className="space-y-1 w-full">
          {categories.length > 0 && (
            <div className="flex flex-wrap items-center gap-0.5 sm:gap-1">
              {categories.slice(0, 3).map((cat) => (
                <span
                  key={cat.key}
                  title={`${cat.label}: ${formatINR(cat.total)} (Month: ${formatINR(
                    monthCategoryTotals.get(cat.key) ?? cat.total
                  )})`}
                  className="h-4 w-4 sm:h-5 sm:w-5 rounded-md flex items-center justify-center border"
                  style={{
                    backgroundColor: `${cat.colorHex}22`,
                    borderColor: `${cat.colorHex}55`,
                    color: cat.colorHex,
                  }}
                >
                  <CategoryIcon iconKey={cat.iconKey} className="h-2.5 w-2.5 sm:h-3 sm:w-3" />
                </span>
              ))}
              {categories.length > 3 && (
                <span className="text-[11px] leading-none font-mono tabular-nums text-zinc-400">
                  +{categories.length - 3}
                </span>
              )}
            </div>
          )}

          {dayTotal > 0 && (
            <div className="text-[10px] sm:text-xs font-mono font-bold tabular-nums text-emerald-400 truncate">
              <span className="sm:hidden">{formatCalendarCompact(dayTotal)}</span>
              <span className="hidden sm:inline">{formatINR(dayTotal)}</span>
            </div>
          )}
        </div>
      </motion.button>

      {/* Press-and-hold mobile preview tooltip */}
      <AnimatePresence>
        {peekOpen && categories.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.94 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 3, scale: 0.94 }}
            transition={{ type: "spring", stiffness: 420, damping: 26 }}
            className="pointer-events-none absolute left-1/2 -translate-x-1/2 bottom-full mb-2 z-40 min-w-[175px] rounded-xl bg-[#16161A] border border-white/15 p-2.5 shadow-2xl space-y-1.5"
          >
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-400 border-b border-white/[0.08] pb-1">
              <span>Day {dayNum}</span>
              <span className="font-bold text-emerald-400">{formatINR(dayTotal)}</span>
            </div>
            {categories.map((cat) => (
              <div key={cat.key} className="flex items-center justify-between gap-2 text-[11px]">
                <span className="inline-flex items-center gap-1.5 text-zinc-200 truncate">
                  <span
                    className="h-2 w-2 rounded-full shrink-0"
                    style={{ backgroundColor: cat.colorHex }}
                  />
                  <span className="truncate">{cat.label}</span>
                </span>
                <span className="font-mono tabular-nums font-semibold text-white shrink-0">
                  {formatINR(cat.total)}
                </span>
              </div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
