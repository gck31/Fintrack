"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarDays, ChevronDown, ChevronUp } from "lucide-react";
import { formatINR } from "@/lib/format";
import { CalendarDayCell } from "./CalendarDayCell";
import {
  CategoryIcon,
  WEEKDAYS,
  type DayCategorySummary,
  type MonthlySummary,
} from "./dailyLedgerHelpers";

interface DailyCalendarCardProps {
  activeMonthLabel: string;
  monthHeading: string;
  monthSwipeDir: 1 | -1;
  leadingEmptyDays: number;
  totalDaysInMonth: number;
  viewYear: number;
  viewMonth: number;
  today: Date;
  selectedDay: number | null;
  isMobileScreen: boolean;
  dayMetaMap: Map<number, { total: number; categories: DayCategorySummary[] }>;
  monthlySummary: MonthlySummary;
  summaryOpen: boolean;
  setSummaryOpen: React.Dispatch<React.SetStateAction<boolean>>;
  onSelectDay: (dayNum: number) => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
}

export function DailyCalendarCard({
  activeMonthLabel,
  monthHeading,
  monthSwipeDir,
  leadingEmptyDays,
  totalDaysInMonth,
  viewYear,
  viewMonth,
  today,
  selectedDay,
  isMobileScreen,
  dayMetaMap,
  monthlySummary,
  summaryOpen,
  setSummaryOpen,
  onSelectDay,
  onTouchStart,
  onTouchEnd,
}: DailyCalendarCardProps) {
  return (
    <div
      data-no-tab-swipe="true"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      className={`obsidian-card rounded-2xl p-3 sm:p-5 min-w-0 space-y-3 overflow-hidden ${
        !isMobileScreen && selectedDay ? "lg:col-span-7" : "lg:col-span-12"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="text-xs font-semibold text-zinc-300 flex items-center gap-2 min-w-0">
          <CalendarDays className="h-4 w-4 text-emerald-400 shrink-0" />
          <span className="truncate">{monthHeading}</span>
        </div>
        {monthlySummary.totalSpend > 0 && (
          <span className="text-xs font-mono tabular-nums font-bold text-emerald-400 shrink-0">
            {formatINR(monthlySummary.totalSpend)}
          </span>
        )}
      </div>

      {/* Weekday Headers */}
      <div className="grid grid-cols-7 gap-1 sm:gap-2 text-center">
        {WEEKDAYS.map((wd) => (
          <div
            key={wd}
            className="py-1 text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider text-zinc-500"
          >
            {wd}
          </div>
        ))}
      </div>

      {/* Notebook Day Cells (with horizontal month swipe transition) */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={`cal-${activeMonthLabel}`}
          initial={{ opacity: 0, x: monthSwipeDir * 24 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: monthSwipeDir * -24 }}
          transition={{ duration: 0.16, ease: "easeOut" }}
          className="grid grid-cols-7 gap-1 sm:gap-2"
        >
          {Array.from({ length: leadingEmptyDays }).map((_, i) => (
            <div
              key={`blank-${i}`}
              className="min-h-[60px] sm:min-h-[84px] rounded-xl bg-white/[0.01]"
            />
          ))}

          {Array.from({ length: totalDaysInMonth }).map((_, idx) => {
            const dayNum = idx + 1;
            const meta = dayMetaMap.get(dayNum);
            const isToday =
              today.getFullYear() === viewYear &&
              today.getMonth() + 1 === viewMonth &&
              today.getDate() === dayNum;

            return (
              <CalendarDayCell
                key={dayNum}
                dayNum={dayNum}
                dayTotal={meta?.total ?? 0}
                categories={meta?.categories ?? []}
                monthCategoryTotals={monthlySummary.totalsByCategory}
                isSelected={selectedDay === dayNum}
                isToday={isToday}
                onSelect={onSelectDay}
              />
            );
          })}
        </motion.div>
      </AnimatePresence>

      {/* Docked Monthly Category Summary Bar (when month has entries > 0) */}
      {monthlySummary.totalSpend > 0 && (
        <div className="pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setSummaryOpen((v) => !v)}
            aria-expanded={summaryOpen}
            className="cursor-pointer w-full min-h-[44px] flex items-center justify-between gap-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/30 px-3.5 sm:px-4 py-2.5 sm:py-3 text-left transition"
          >
            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
              <span className="text-xs font-bold text-emerald-300">Monthly Summary</span>
              <span className="text-[11px] font-mono tabular-nums text-zinc-300">
                · {formatINR(monthlySummary.totalSpend)} · {monthlySummary.activeDays} day
                {monthlySummary.activeDays === 1 ? "" : "s"}
              </span>
            </div>
            <span className="shrink-0 h-7 w-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center">
              {summaryOpen ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </span>
          </button>

          <AnimatePresence>
            {summaryOpen && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                className="overflow-hidden"
              >
                <div className="mt-3 rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-zinc-400">Total Monthly Spend</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                        {formatINR(monthlySummary.totalSpend)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-white/[0.03] border border-white/[0.06] p-3">
                      <div className="text-[11px] text-zinc-400">Active Logged Days</div>
                      <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                        {monthlySummary.activeDays}{" "}
                        <span className="text-xs text-zinc-500">/ {totalDaysInMonth}</span>
                      </div>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    {monthlySummary.categories.map((cat) => {
                      const pct =
                        monthlySummary.totalSpend > 0
                          ? Math.round((cat.total / monthlySummary.totalSpend) * 100)
                          : 0;
                      return (
                        <div key={cat.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className="h-7 w-7 rounded-lg flex items-center justify-center border shrink-0"
                                style={{
                                  backgroundColor: `${cat.colorHex}1F`,
                                  borderColor: `${cat.colorHex}55`,
                                  color: cat.colorHex,
                                }}
                              >
                                <CategoryIcon iconKey={cat.iconKey} className="h-3.5 w-3.5" />
                              </span>
                              <span className="font-semibold text-zinc-200 truncate">
                                {cat.label}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-zinc-500">
                                ({cat.count})
                              </span>
                            </div>
                            <div className="flex items-center gap-2 shrink-0 font-mono tabular-nums">
                              <span className="text-[11px] text-zinc-400">{pct}%</span>
                              <span className="font-bold text-white">
                                {formatINR(cat.total)}
                              </span>
                            </div>
                          </div>
                          <div className="h-1.5 rounded-full bg-white/[0.06] overflow-hidden">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${Math.max(3, pct)}%`,
                                backgroundColor: cat.colorHex,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}
