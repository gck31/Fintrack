"use client";

import React from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, ChevronLeft, ChevronRight, Copy } from "lucide-react";
import type { DailyLedgerRecord } from "@/lib/db";
import { makeMonthLabel, SHORT_MONTHS } from "./dailyLedgerHelpers";

interface DailyMonthHeaderProps {
  monthHeading: string;
  activeMonthLabel: string;
  activeLedger: DailyLedgerRecord | null;
  activeMonthPinsCount: number;
  prevMonthPinsCount: number;
  prevMonthLabel: string;
  activeDaysCount: number;
  viewYear: number;
  viewMonth: number;
  prevYm: { year: number; monthNum: number };
  nextYm: { year: number; monthNum: number };
  today: Date;
  monthPickerOpen: boolean;
  setMonthPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  pickerYear: number;
  setPickerYear: React.Dispatch<React.SetStateAction<number>>;
  monthPickerRef: React.RefObject<HTMLDivElement | null>;
  ledgerMonthSet: Set<string>;
  onSwitchMonth: (year: number, monthNum: number) => void;
  onCopyPinsFromPrevMonth: () => void;
}

export function DailyMonthHeader({
  monthHeading,
  activeMonthLabel,
  activeLedger,
  activeMonthPinsCount,
  prevMonthPinsCount,
  prevMonthLabel,
  activeDaysCount,
  viewYear,
  viewMonth,
  prevYm,
  nextYm,
  today,
  monthPickerOpen,
  setMonthPickerOpen,
  pickerYear,
  setPickerYear,
  monthPickerRef,
  ledgerMonthSet,
  onSwitchMonth,
  onCopyPinsFromPrevMonth,
}: DailyMonthHeaderProps) {
  return (
    <div className="obsidian-card rounded-2xl p-3 sm:p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <button
            type="button"
            onClick={() => onSwitchMonth(prevYm.year, prevYm.monthNum)}
            aria-label="Previous month"
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <div className="relative min-w-0 flex-1 sm:flex-initial" ref={monthPickerRef}>
            <button
              type="button"
              aria-expanded={monthPickerOpen}
              onClick={() => {
                setPickerYear(viewYear);
                setMonthPickerOpen((v) => !v);
              }}
              className="cursor-pointer group w-full sm:w-auto min-h-[40px] rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/10 hover:border-emerald-500/40 px-2.5 sm:px-3 py-1.5 text-left transition max-w-full"
            >
              <div className="text-sm sm:text-base font-bold text-white flex items-center gap-1.5 sm:gap-2">
                <span className="truncate">{monthHeading}</span>
                <span className="rounded-md bg-emerald-500/15 border border-emerald-500/35 px-1.5 sm:px-2 py-0.5 text-[11px] font-mono text-emerald-300 shrink-0">
                  {activeMonthLabel}
                </span>
                <ChevronDown
                  className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                    monthPickerOpen ? "rotate-180 text-emerald-400" : ""
                  }`}
                />
              </div>
              <div className="text-[11px] text-zinc-400 truncate">
                {activeLedger
                  ? `${activeMonthPinsCount} pinned · ${activeDaysCount} logged day${
                      activeDaysCount === 1 ? "" : "s"
                    }`
                  : "Tap to create or switch month"}
              </div>
            </button>

            {/* FinTrack Custom Month & Year Popover (existing notebooks marked with indicator dots) */}
            <AnimatePresence>
              {monthPickerOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 6, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 4, scale: 0.97 }}
                  transition={{ type: "spring", stiffness: 420, damping: 28 }}
                  className="absolute left-0 top-full mt-2 z-50 w-[276px] sm:w-[300px] max-w-[calc(100vw-3rem)] rounded-2xl bg-[#16161A] border border-white/15 p-3.5 shadow-2xl space-y-3"
                >
                  <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/[0.08]">
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y - 1)}
                      aria-label="Previous year"
                      className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="text-sm font-mono tabular-nums font-bold text-white">
                      {pickerYear}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPickerYear((y) => y + 1)}
                      aria-label="Next year"
                      className="cursor-pointer min-h-[40px] min-w-[40px] rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {SHORT_MONTHS.map((mName, idx) => {
                      const mNum = idx + 1;
                      const label = makeMonthLabel(pickerYear, mNum);
                      const isActive = pickerYear === viewYear && mNum === viewMonth;
                      const hasLedger = ledgerMonthSet.has(label);

                      return (
                        <button
                          key={mName}
                          type="button"
                          onClick={() => onSwitchMonth(pickerYear, mNum)}
                          className={`cursor-pointer relative min-h-[40px] rounded-xl py-2 px-2 text-xs font-semibold border flex items-center justify-center gap-1.5 transition ${
                            isActive
                              ? "bg-emerald-500 text-black border-emerald-400 font-bold shadow-sm"
                              : "bg-[#0D0D0F] hover:bg-white/[0.08] border-white/[0.08] text-zinc-200"
                          }`}
                        >
                          <span>{mName}</span>
                          {hasLedger && (
                            <span
                              title="Ledger exists"
                              className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                isActive ? "bg-black/75" : "bg-emerald-400"
                              }`}
                            />
                          )}
                        </button>
                      );
                    })}
                  </div>

                  <div className="flex items-center justify-between pt-1.5 border-t border-white/[0.07] text-[11px] text-zinc-400">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                      Existing notebook
                    </span>
                    <button
                      type="button"
                      onClick={() => onSwitchMonth(today.getFullYear(), today.getMonth() + 1)}
                      className="cursor-pointer min-h-[40px] px-2 -mr-2 inline-flex items-center font-semibold text-emerald-400 hover:underline"
                    >
                      Jump to Today
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          <button
            type="button"
            onClick={() => onSwitchMonth(nextYm.year, nextYm.monthNum)}
            aria-label="Next month"
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 flex items-center justify-center text-zinc-300"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {activeLedger && activeMonthPinsCount === 0 && prevMonthPinsCount > 0 && (
          <button
            type="button"
            onClick={onCopyPinsFromPrevMonth}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300"
          >
            <Copy className="h-3.5 w-3.5" />
            Copy Pins from {prevMonthLabel}
          </button>
        )}
      </div>
    </div>
  );
}
