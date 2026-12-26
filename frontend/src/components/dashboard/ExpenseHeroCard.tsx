"use client";

import React, { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { BarChart3, CalendarCheck2, Check, ChevronDown, Lock } from "lucide-react";
import type { MonthMetaRecord } from "@/lib/db";
import { formatINR } from "@/lib/format";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { OdometerNumber } from "../OdometerNumber";

interface YearMonthGroup {
  year: number;
  months: string[];
}

interface ExpenseHeroCardProps {
  loading: boolean;
  selectedMonth: string;
  selectedYear: number;
  yearMonthGroups: YearMonthGroup[];
  monthsForSelectedYear: string[];
  monthMetaMap: Map<string, MonthMetaRecord>;
  monthProgress: {
    totalItems: number;
    paidCount: number;
    paidAmount: number;
    pendingAmount: number;
    totalActiveAmount: number;
    pct: number;
  };
  monthClearSheenToken: number;
  onSelectMonth: (month: string) => void;
  onProgressTap: () => void;
  onOpenInsights: () => void;
  onOpenSettle: () => void;
}

export function ExpenseHeroCard({
  loading,
  selectedMonth,
  selectedYear,
  yearMonthGroups,
  monthsForSelectedYear,
  monthMetaMap,
  monthProgress,
  monthClearSheenToken,
  onSelectMonth,
  onProgressTap,
  onOpenInsights,
  onOpenSettle,
}: ExpenseHeroCardProps) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const activeMonthMeta = monthMetaMap.get(selectedMonth);

  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3 w-full max-w-full min-w-0">
      {/* Row 1: Compact Month/Year Picker Pill + Insights & Settle */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <button
          type="button"
          onClick={() => setPickerOpen((prev) => !prev)}
          aria-expanded={pickerOpen}
          aria-label="Switch month or year"
          className="min-h-[40px] min-w-0 inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.1] px-3 py-1.5 text-xs font-mono tabular-nums font-bold text-white transition active:scale-95"
        >
          <span className="truncate">{selectedMonth}</span>
          {activeMonthMeta?.status === "settled" && (
            <Lock className="h-3 w-3 text-emerald-400 shrink-0" />
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 text-zinc-400 shrink-0 transition-transform ${
              pickerOpen ? "rotate-180" : ""
            }`}
          />
        </button>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onOpenInsights}
            aria-label="Insights"
            title="Insights"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-emerald-400 transition active:scale-95"
          >
            <BarChart3 className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={onOpenSettle}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-1.5 text-xs font-semibold text-amber-300 transition active:scale-95"
          >
            <CalendarCheck2 className="h-3.5 w-3.5" />
            <span>Settle</span>
          </button>
        </div>
      </div>

      {/* Expandable Year/Month Picker Tray */}
      <AnimatePresence initial={false}>
        {pickerOpen && (
          <motion.div
            key="month-picker-tray"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="overflow-hidden"
          >
            <div className="rounded-xl bg-[#0D0D0F]/75 border border-white/[0.07] p-2.5 space-y-2">
              {yearMonthGroups.length > 1 && (
                <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                  {yearMonthGroups.map((group) => {
                    const activeYear = group.year === selectedYear;
                    return (
                      <button
                        key={group.year}
                        type="button"
                        onClick={() => {
                          if (group.year !== selectedYear && group.months.length > 0) {
                            onSelectMonth(group.months[0]);
                          }
                        }}
                        className={`shrink-0 min-h-[40px] rounded-lg px-3 text-xs font-mono tabular-nums font-bold border transition ${
                          activeYear
                            ? "bg-white/15 border-white/25 text-white"
                            : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200"
                        }`}
                      >
                        {group.year}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                {monthsForSelectedYear.map((m) => {
                  const active = m === selectedMonth;
                  const meta = monthMetaMap.get(m);
                  const isSettled = meta?.status === "settled";
                  const shortMonth = m.split("-")[0];
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        onSelectMonth(m);
                        setPickerOpen(false);
                      }}
                      className={`shrink-0 min-h-[40px] rounded-lg px-3 text-xs font-mono tabular-nums font-semibold transition inline-flex items-center gap-1 ${
                        active
                          ? "bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/25"
                          : isSettled
                          ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20"
                          : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                      }`}
                    >
                      <span>{shortMonth}</span>
                      {isSettled && !active && <Check className="h-3 w-3 text-emerald-400" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Row 2: Calm Progress Hero KPI (Double-tap -> Insights) */}
      <div
        onClick={onProgressTap}
        title="Double-tap for Insights"
        className="space-y-2 cursor-pointer select-none rounded-xl transition active:opacity-90"
      >
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            {loading ? (
              <div className="flex items-baseline gap-2" aria-busy="true">
                <SkeletonBlock className="h-8 sm:h-9 w-36 rounded-lg" />
                <SkeletonBlock className="h-4 w-20 rounded" />
              </div>
            ) : (
              <div className="flex items-baseline gap-1.5 flex-wrap">
                <OdometerNumber
                  value={monthProgress.paidAmount}
                  format={(n) => formatINR(n)}
                  formatDelta={(abs) => formatINR(abs)}
                  ready={!loading}
                  scopeKey={selectedMonth}
                  showDelta
                  deltaPolarity="wealth"
                  hapticOnChange
                  className="text-2xl sm:text-3xl font-bold text-white"
                />
                <span className="text-xs sm:text-sm font-mono tabular-nums text-zinc-400">
                  / {formatINR(monthProgress.totalActiveAmount)}
                </span>
              </div>
            )}
          </div>

          <div className="text-right shrink-0">
            {loading ? (
              <div className="flex flex-col items-end gap-1.5" aria-busy="true">
                <SkeletonBlock className="h-3.5 w-9 rounded" />
                <SkeletonBlock className="h-3 w-14 rounded" />
              </div>
            ) : (
              <>
                <div className="text-xs font-mono font-bold tabular-nums text-emerald-400">
                  {monthProgress.pct}% · {monthProgress.paidCount}/{monthProgress.totalItems}
                </div>
                <div
                  className={`text-[11px] font-mono tabular-nums mt-0.5 ${
                    monthProgress.pendingAmount <= 0
                      ? "text-emerald-400 font-semibold"
                      : "text-amber-400"
                  }`}
                >
                  <OdometerNumber
                    value={monthProgress.pendingAmount}
                    format={(n) => (n <= 0 ? "₹0 due" : `${formatINR(n)} left`)}
                    formatDelta={(abs) => formatINR(abs)}
                    ready={!loading}
                    scopeKey={selectedMonth}
                    showDelta
                    deltaPolarity="debt"
                    deltaAlign="right"
                  />
                </div>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <SkeletonBlock className="h-2.5 w-full rounded-full" />
        ) : (
          <div className="relative h-2.5 w-full rounded-full sunset-horizon-track overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              whileInView={{ width: `${monthProgress.pct}%` }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ type: "spring", stiffness: 140, damping: 24 }}
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-400"
            />
            {monthClearSheenToken > 0 && (
              <span
                key={monthClearSheenToken}
                aria-hidden="true"
                className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
}
