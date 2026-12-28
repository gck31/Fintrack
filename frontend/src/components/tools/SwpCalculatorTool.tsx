"use client";

import React, { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownToLine,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Percent,
} from "lucide-react";
import { calculateSwpProjection } from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { HelpTip } from "../HelpUI";
import {
  SWP_CORPUS_PRESETS,
  parsePositiveNumber,
  triggerHaptic,
  type CalculatorViewMode,
} from "./toolRegistry";

interface SwpCalculatorToolProps {
  viewMode: CalculatorViewMode;
  swpCorpus: number;
  setSwpCorpus: (val: number) => void;
  swpMonthlyWithdrawal: number;
  setSwpMonthlyWithdrawal: (val: number) => void;
  swpReturnPct: number;
  setSwpReturnPct: (val: number) => void;
  swpYears: number;
  setSwpYears: (val: number) => void;
  showSwpTable: boolean;
  setShowSwpTable: React.Dispatch<React.SetStateAction<boolean>>;
  onCalculateMobile: () => void;
}

export function SwpCalculatorTool({
  viewMode,
  swpCorpus,
  setSwpCorpus,
  swpMonthlyWithdrawal,
  setSwpMonthlyWithdrawal,
  swpReturnPct,
  setSwpReturnPct,
  swpYears,
  setSwpYears,
  showSwpTable,
  setShowSwpTable,
  onCalculateMobile,
}: SwpCalculatorToolProps) {
  const swpResult = useMemo(
    () =>
      calculateSwpProjection({
        initialCorpus: swpCorpus,
        monthlyWithdrawal: swpMonthlyWithdrawal,
        expectedAnnualReturn: swpReturnPct,
        years: swpYears,
      }),
    [swpCorpus, swpMonthlyWithdrawal, swpReturnPct, swpYears]
  );

  const swpStressScenarios = useMemo(
    () =>
      [
        { key: "down", label: "Conservative (-2%)", rate: Math.max(1, swpReturnPct - 2) },
        { key: "base", label: "Base Case", rate: swpReturnPct },
        { key: "up", label: "Optimistic (+2%)", rate: swpReturnPct + 2 },
      ].map((item) => ({
        ...item,
        result: calculateSwpProjection({
          initialCorpus: swpCorpus,
          monthlyWithdrawal: swpMonthlyWithdrawal,
          expectedAnnualReturn: item.rate,
          years: swpYears,
        }),
      })),
    [swpCorpus, swpMonthlyWithdrawal, swpReturnPct, swpYears]
  );

  const handleParamEnterKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.currentTarget.blur();
    if (viewMode === "inputs") {
      onCalculateMobile();
    }
  };

  const showInputs = viewMode === "all" || viewMode === "inputs";
  const showResult = viewMode === "all" || viewMode === "result";
  const showDetails = viewMode === "all" || viewMode === "details";
  const showStress = viewMode === "all" || viewMode === "extra";

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
        {/* SWP Inputs */}
        <div
          className={`${
            showInputs ? "block silk-stage-enter" : "hidden lg:block"
          } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <ArrowDownToLine className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>SWP Parameters</span>
              <HelpTip text="Systematic Withdrawal Plan simulates earning monthly returns on your remaining corpus before withdrawing a fixed payout each month." />
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">Monthly Payout</span>
          </div>

          {/* Initial Corpus */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="swp-corpus"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Initial Corpus (₹)
                <HelpTip text="Starting lump-sum amount invested from which monthly SWP payouts are drawn." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {formatIndianCompact(swpCorpus)}
              </span>
            </div>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="swp-corpus"
                type="number"
                min={0}
                step={50000}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={swpCorpus || ""}
                onChange={(e) => setSwpCorpus(parsePositiveNumber(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {SWP_CORPUS_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setSwpCorpus(preset.value);
                  }}
                  className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums font-semibold border transition ${
                    swpCorpus === preset.value
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "bg-white/[0.04] border-white/[0.07] text-zinc-400 hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Monthly Withdrawal */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="swp-withdrawal"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Monthly Withdrawal (₹)
                <HelpTip text="Fixed monthly cash flow withdrawn from the corpus. Lower withdrawals relative to return extend sustainability." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-amber-400">
                {formatINR(swpMonthlyWithdrawal)} / mo
              </span>
            </div>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="swp-withdrawal"
                type="number"
                min={0}
                step={1000}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={swpMonthlyWithdrawal || ""}
                onChange={(e) => setSwpMonthlyWithdrawal(parsePositiveNumber(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* Expected Return */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="swp-return" className="text-xs font-medium text-zinc-300">
                Expected Annual Return (%)
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {swpReturnPct}% p.a.
              </span>
            </div>
            <div className="relative">
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="swp-return"
                type="number"
                min={0}
                max={30}
                step={0.25}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={swpReturnPct}
                onChange={(e) =>
                  setSwpReturnPct(Math.min(30, parsePositiveNumber(e.target.value)))
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <input
              aria-label="SWP Expected Annual Return slider"
              type="range"
              min={1}
              max={20}
              step={0.5}
              value={Math.min(20, swpReturnPct)}
              onChange={(e) => setSwpReturnPct(Number(e.target.value))}
              className="w-full min-h-[40px] accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Horizon */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="swp-years" className="text-xs font-medium text-zinc-300">
                Withdrawal Horizon (Years)
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-white">
                {swpYears} yr{swpYears === 1 ? "" : "s"} ({swpYears * 12}m)
              </span>
            </div>
            <input
              id="swp-years"
              type="number"
              min={1}
              max={50}
              step={1}
              enterKeyHint="done"
              onKeyDown={handleParamEnterKey}
              value={swpYears || ""}
              onChange={(e) =>
                setSwpYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
              }
              className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
            />
            <input
              aria-label="SWP Horizon slider"
              type="range"
              min={1}
              max={40}
              step={1}
              value={Math.min(40, Math.max(1, swpYears))}
              onChange={(e) => setSwpYears(Number(e.target.value))}
              className="w-full min-h-[40px] accent-emerald-500 cursor-pointer"
            />
          </div>

          <button
            type="button"
            onClick={onCalculateMobile}
            className="lg:hidden cursor-pointer w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
          >
            Calculate
          </button>
        </div>

        {/* SWP Results & Breakdown */}
        <div
          className={`${
            showResult || showDetails || showStress ? "block" : "hidden lg:block"
          } lg:col-span-7 min-w-0 max-w-full space-y-5`}
        >
          <div
            className={`${
              showResult ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                  Final Remaining Corpus (After {swpYears}y)
                </span>
                <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                  {formatIndianCompact(swpResult.finalRemainingCorpus)}
                </div>
                <div className="text-xs font-mono tabular-nums text-zinc-400 mt-1">
                  Exact:{" "}
                  <span className="text-zinc-200">{formatINR(swpResult.finalRemainingCorpus)}</span>
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
                <div className="text-[11px] text-zinc-500 flex items-center sm:justify-end gap-1">
                  Months Sustainable
                  <HelpTip text="Total full months your corpus can sustain the selected withdrawal before hitting ₹0 (evaluated up to 100 years)." />
                </div>
                <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                  {swpResult.isPerpetual
                    ? "Perpetual (1,200+ mo)"
                    : `${swpResult.monthsSustainable} mo`}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                  Months Sustainable
                  <HelpTip text="Number of full monthly payouts supported before corpus exhaustion." />
                </div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                  {swpResult.isPerpetual ? "1,200+ mo" : `${swpResult.monthsSustainable} mo`}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                  {swpResult.isPerpetual
                    ? "Returns ≥ withdrawal"
                    : `~${(swpResult.monthsSustainable / 12).toFixed(1)} years`}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                <div className="text-[11px] text-zinc-500">Total Withdrawn</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {formatIndianCompact(swpResult.totalWithdrawn)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                  {formatINR(swpResult.totalWithdrawn)}
                </div>
              </div>

              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5">
                <div className="text-[11px] text-emerald-300/80">Final Remaining Corpus</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                  {formatIndianCompact(swpResult.finalRemainingCorpus)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-emerald-400/75 mt-0.5">
                  {formatINR(swpResult.finalRemainingCorpus)}
                </div>
              </div>
            </div>
          </div>

          {/* Year-by-Year Withdrawal Table */}
          <div
            className={`${
              showDetails ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl overflow-hidden`}
          >
            <button
              type="button"
              onClick={() => setShowSwpTable((v) => !v)}
              aria-expanded={showSwpTable}
              className="w-full min-h-[44px] cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-white/[0.02] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              <div>
                <h3 className="text-sm font-bold text-white">Year-by-Year Withdrawal Schedule</h3>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {swpResult.yearlySchedule.length} year
                  {swpResult.yearlySchedule.length === 1 ? "" : "s"} · Annual withdrawals, interest
                  &amp; closing balance
                </p>
              </div>
              <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0">
                {showSwpTable ? "Hide" : "Expand"}
                {showSwpTable ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {showSwpTable && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden border-t border-white/[0.06]"
                >
                  {swpResult.yearlySchedule.length === 0 ? (
                    <p className="p-5 text-xs text-zinc-500">
                      Enter a positive initial corpus and horizon to view the withdrawal schedule.
                    </p>
                  ) : (
                    <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                          <tr>
                            <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">
                              Year
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Opening
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Withdrawn
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Returns
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Closing
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                          {swpResult.yearlySchedule.map((row) => (
                            <tr key={row.year} className="hover:bg-white/[0.02]">
                              <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
                                Yr {row.year}
                              </td>
                              <td className="px-4 py-2.5 text-right text-zinc-400 whitespace-nowrap">
                                {formatIndianCompact(row.openingBalance)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-amber-400 whitespace-nowrap">
                                {formatIndianCompact(row.totalWithdrawn)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-emerald-400 whitespace-nowrap">
                                {formatIndianCompact(row.interestEarned)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-white font-semibold whitespace-nowrap">
                                {formatIndianCompact(row.closingBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Runway Stress Test */}
          <div
            className={`${
              showStress ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">SWP Runway Stress Test</h3>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {formatINR(swpMonthlyWithdrawal)}/mo
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {swpStressScenarios.map((sc) => (
                <div
                  key={sc.key}
                  className={`rounded-xl bg-[#0D0D0F] p-3.5 flex items-center justify-between gap-3 border ${
                    sc.key === "base"
                      ? "border-emerald-500/35"
                      : sc.result.isPerpetual
                      ? "border-emerald-500/20"
                      : "border-amber-500/25"
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white tabular-nums">
                      {sc.label} · {sc.rate}% p.a.
                    </div>
                    <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                      {sc.result.isPerpetual
                        ? "Perpetual corpus runway"
                        : `${sc.result.monthsSustainable} mo (~${(
                            sc.result.monthsSustainable / 12
                          ).toFixed(1)}y)`}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-base font-bold font-mono tabular-nums text-emerald-300">
                      {formatIndianCompact(sc.result.finalRemainingCorpus)}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500">Ending corpus</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
