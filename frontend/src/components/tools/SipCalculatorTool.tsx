"use client";

import React, { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Percent,
  Sparkles,
} from "lucide-react";
import {
  calculateInvestmentProjection,
  type InvestmentMode,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { HelpTip } from "../HelpUI";
import {
  LUMPSUM_PRESETS,
  SIP_AMOUNT_PRESETS,
  parsePositiveNumber,
  triggerHaptic,
  type CalculatorViewMode,
} from "./toolRegistry";

interface SipCalculatorToolProps {
  viewMode: CalculatorViewMode;
  invMode: InvestmentMode;
  setInvMode: (mode: InvestmentMode) => void;
  sipMonthlyAmount: number;
  setSipMonthlyAmount: (val: number) => void;
  lumpsumAmount: number;
  setLumpsumAmount: (val: number) => void;
  annualStepUpPct: number;
  setAnnualStepUpPct: (val: number) => void;
  expectedReturnPct: number;
  setExpectedReturnPct: (val: number) => void;
  horizonYears: number;
  setHorizonYears: (val: number) => void;
  adjustForInflation: boolean;
  setAdjustForInflation: React.Dispatch<React.SetStateAction<boolean>>;
  inflationRatePct: number;
  setInflationRatePct: (val: number) => void;
  showProjectionTable: boolean;
  setShowProjectionTable: React.Dispatch<React.SetStateAction<boolean>>;
  onCalculateMobile: () => void;
}

export function SipCalculatorTool({
  viewMode,
  invMode,
  setInvMode,
  sipMonthlyAmount,
  setSipMonthlyAmount,
  lumpsumAmount,
  setLumpsumAmount,
  annualStepUpPct,
  setAnnualStepUpPct,
  expectedReturnPct,
  setExpectedReturnPct,
  horizonYears,
  setHorizonYears,
  adjustForInflation,
  setAdjustForInflation,
  inflationRatePct,
  setInflationRatePct,
  showProjectionTable,
  setShowProjectionTable,
  onCalculateMobile,
}: SipCalculatorToolProps) {
  const activeInvAmount = invMode === "lumpsum" ? lumpsumAmount : sipMonthlyAmount;

  const invResult = useMemo(
    () =>
      calculateInvestmentProjection({
        mode: invMode,
        amount: activeInvAmount,
        annualStepUpPct,
        expectedAnnualReturn: expectedReturnPct,
        years: horizonYears,
        adjustForInflation,
        inflationRate: inflationRatePct,
      }),
    [
      invMode,
      activeInvAmount,
      annualStepUpPct,
      expectedReturnPct,
      horizonYears,
      adjustForInflation,
      inflationRatePct,
    ]
  );

  const sipCompareScenarios = useMemo(() => {
    const standard = calculateInvestmentProjection({
      mode: "sip",
      amount: sipMonthlyAmount,
      annualStepUpPct: 0,
      expectedAnnualReturn: expectedReturnPct,
      years: horizonYears,
      adjustForInflation: false,
      inflationRate: inflationRatePct,
    });
    const stepUp = calculateInvestmentProjection({
      mode: "stepup",
      amount: sipMonthlyAmount,
      annualStepUpPct: 10,
      expectedAnnualReturn: expectedReturnPct,
      years: horizonYears,
      adjustForInflation: false,
      inflationRate: inflationRatePct,
    });
    const realAdj = calculateInvestmentProjection({
      mode: "sip",
      amount: sipMonthlyAmount,
      annualStepUpPct: 0,
      expectedAnnualReturn: expectedReturnPct,
      years: horizonYears,
      adjustForInflation: true,
      inflationRate: inflationRatePct,
    });
    return { standard, stepUp, realAdj };
  }, [sipMonthlyAmount, expectedReturnPct, horizonYears, inflationRatePct]);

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
  const showCompare = viewMode === "all" || viewMode === "extra";

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
        {/* Investment Inputs */}
        <div
          className={`${
            showInputs ? "block silk-stage-enter" : "hidden lg:block"
          } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
        >
          {/* Mode Selector Tabs */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Investment Mode
              </span>
              <HelpTip text="Choose fixed Monthly SIP, Step-Up SIP (auto-increase yearly), or a one-time Lumpsum." />
            </div>
            <div
              role="tablist"
              aria-label="SIP Investment Mode"
              className="grid grid-cols-3 gap-1 rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-1"
            >
              {(
                [
                  { id: "sip", label: "SIP" },
                  { id: "stepup", label: "Step-Up SIP" },
                  { id: "lumpsum", label: "Lumpsum" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={invMode === tab.id}
                  onClick={() => {
                    triggerHaptic(10);
                    setInvMode(tab.id);
                  }}
                  className={`min-h-[40px] cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 whitespace-nowrap ${
                    invMode === tab.id
                      ? "bg-emerald-500/20 border border-emerald-500/40 text-emerald-300"
                      : "border border-transparent text-zinc-400 hover:text-white"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          {/* Amount Input (Monthly SIP or Lumpsum) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sip-amount" className="text-xs font-medium text-zinc-300">
                {invMode === "lumpsum" ? "Lumpsum Investment (₹)" : "Monthly SIP (₹)"}
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {formatIndianCompact(activeInvAmount)}
              </span>
            </div>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sip-amount"
                type="number"
                min={0}
                step={invMode === "lumpsum" ? 10000 : 500}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={activeInvAmount || ""}
                onChange={(e) => {
                  const val = parsePositiveNumber(e.target.value);
                  if (invMode === "lumpsum") setLumpsumAmount(val);
                  else setSipMonthlyAmount(val);
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {(invMode === "lumpsum" ? LUMPSUM_PRESETS : SIP_AMOUNT_PRESETS).map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    if (invMode === "lumpsum") setLumpsumAmount(preset.value);
                    else setSipMonthlyAmount(preset.value);
                  }}
                  className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums font-semibold border transition ${
                    activeInvAmount === preset.value
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "bg-white/[0.04] border-white/[0.07] text-zinc-400 hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Annual Step-Up % (Step-Up SIP mode only) */}
          {invMode === "stepup" && (
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="sip-stepup"
                  className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
                >
                  Annual Step-Up (%)
                  <HelpTip text="Increases your monthly SIP contribution by this percentage at the start of every new year (e.g., matching annual salary hikes)." />
                </label>
                <span className="text-xs font-mono tabular-nums font-semibold text-amber-400">
                  +{annualStepUpPct}% / yr
                </span>
              </div>
              <div className="relative">
                <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="sip-stepup"
                  type="number"
                  min={0}
                  max={100}
                  step={1}
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={annualStepUpPct}
                  onChange={(e) =>
                    setAnnualStepUpPct(Math.min(100, parsePositiveNumber(e.target.value)))
                  }
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>
              <input
                aria-label="Annual Step-Up slider"
                type="range"
                min={0}
                max={50}
                step={1}
                value={Math.min(50, annualStepUpPct)}
                onChange={(e) => setAnnualStepUpPct(Number(e.target.value))}
                className="w-full min-h-[40px] accent-amber-500 cursor-pointer"
              />
            </div>
          )}

          {/* Expected Annual Return */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sip-return" className="text-xs font-medium text-zinc-300">
                Expected Annual Return (%)
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {expectedReturnPct}% p.a.
              </span>
            </div>
            <div className="relative">
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="sip-return"
                type="number"
                min={0}
                max={40}
                step={0.5}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={expectedReturnPct}
                onChange={(e) =>
                  setExpectedReturnPct(Math.min(40, parsePositiveNumber(e.target.value)))
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <input
              aria-label="Expected Annual Return slider"
              type="range"
              min={1}
              max={30}
              step={0.5}
              value={Math.min(30, expectedReturnPct)}
              onChange={(e) => setExpectedReturnPct(Number(e.target.value))}
              className="w-full min-h-[40px] accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Time Horizon */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="sip-years" className="text-xs font-medium text-zinc-300">
                Time Horizon (Years)
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-white">
                {horizonYears} yr{horizonYears === 1 ? "" : "s"}
              </span>
            </div>
            <input
              id="sip-years"
              type="number"
              min={1}
              max={50}
              step={1}
              enterKeyHint="done"
              onKeyDown={handleParamEnterKey}
              value={horizonYears || ""}
              onChange={(e) =>
                setHorizonYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
              }
              className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
            />
            <input
              aria-label="Time Horizon slider"
              type="range"
              min={1}
              max={40}
              step={1}
              value={Math.min(40, Math.max(1, horizonYears))}
              onChange={(e) => setHorizonYears(Number(e.target.value))}
              className="w-full min-h-[40px] accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Inflation-Adjusted (Real Value) Toggle */}
          <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                  <span>Inflation-Adjusted (Real Value)</span>
                  <HelpTip text="Discounts projected maturity value by (1 + inflation)^years to express future wealth in today's purchasing power." />
                </div>
                <p className="text-[11px] text-zinc-500 mt-0.5">
                  Show corpus in today&apos;s purchasing power
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={adjustForInflation}
                aria-label="Toggle inflation adjustment"
                onClick={() => {
                  triggerHaptic(10);
                  setAdjustForInflation((v) => !v);
                }}
                className="min-h-[40px] min-w-[48px] shrink-0 cursor-pointer inline-flex items-center justify-end focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 rounded-full"
              >
                <span
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                    adjustForInflation ? "bg-emerald-500" : "bg-zinc-600"
                  }`}
                >
                  <span
                    className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                      adjustForInflation ? "translate-x-6" : "translate-x-1"
                    }`}
                  />
                </span>
              </button>
            </div>

            {adjustForInflation && (
              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                <label htmlFor="sip-inflation" className="text-[11px] text-zinc-400">
                  Assumed Annual Inflation (%)
                </label>
                <input
                  id="sip-inflation"
                  type="number"
                  min={0}
                  max={20}
                  step={0.5}
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={inflationRatePct}
                  onChange={(e) =>
                    setInflationRatePct(Math.min(20, parsePositiveNumber(e.target.value)))
                  }
                  className="w-20 min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-1.5 text-xs font-mono tabular-nums text-right text-amber-300 focus:outline-none focus:border-amber-500/50"
                />
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={onCalculateMobile}
            className="lg:hidden cursor-pointer w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
          >
            Calculate
          </button>
        </div>

        {/* Investment Results & Breakdown */}
        <div
          className={`${
            showResult || showDetails || showCompare ? "block" : "hidden lg:block"
          } lg:col-span-7 min-w-0 max-w-full space-y-5`}
        >
          <div
            className={`${
              showResult ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5`}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                  {adjustForInflation ? "Real Maturity Value (Today's ₹)" : "Projected Maturity Value"}
                </span>
                <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                  {formatIndianCompact(invResult.maturityValue)}
                </div>
                <div className="text-xs font-mono tabular-nums text-zinc-400 mt-1">
                  Exact: <span className="text-zinc-200">{formatINR(invResult.maturityValue)}</span>
                  {adjustForInflation && (
                    <span className="ml-2 text-zinc-500">
                      (Nominal: {formatIndianCompact(invResult.nominalMaturity)})
                    </span>
                  )}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
                <div className="text-[11px] text-zinc-500">Wealth Multiplier</div>
                <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                  {invResult.totalInvested > 0
                    ? `${(invResult.maturityValue / invResult.totalInvested).toFixed(2)}x`
                    : "0.00x"}
                </div>
              </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                <div className="text-[11px] text-zinc-500">Total Invested</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-white mt-0.5">
                  {formatIndianCompact(invResult.totalInvested)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                  {formatINR(invResult.totalInvested)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
                <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                  Wealth Gained
                  <HelpTip text="Estimated compounding returns above your total invested capital." />
                </div>
                <div
                  className={`text-base sm:text-lg font-bold font-mono tabular-nums mt-0.5 ${
                    invResult.wealthGained >= 0 ? "text-amber-400" : "text-rose-400"
                  }`}
                >
                  {formatIndianCompact(invResult.wealthGained)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                  {formatINR(invResult.wealthGained)}
                </div>
              </div>

              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5">
                <div className="text-[11px] text-emerald-300/80">Maturity Value</div>
                <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                  {formatIndianCompact(invResult.maturityValue)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-emerald-400/75 mt-0.5">
                  {formatINR(invResult.maturityValue)}
                </div>
              </div>
            </div>

            {/* Invested vs Gains Split Bar */}
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400 font-medium">Capital vs. Compounded Returns</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {invResult.investedSharePct.toFixed(1)}% / {invResult.gainSharePct.toFixed(1)}%
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
                <div
                  className="h-full bg-zinc-400 transition-all duration-300"
                  style={{ width: `${invResult.investedSharePct}%` }}
                />
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${invResult.gainSharePct}%` }}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-zinc-400" />
                  Invested ({formatIndianCompact(invResult.totalInvested)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Gains ({formatIndianCompact(Math.max(0, invResult.wealthGained))})
                </span>
              </div>
            </div>
          </div>

          {/* Year-by-Year Projection Breakdown */}
          <div
            className={`${
              showDetails ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl overflow-hidden`}
          >
            <button
              type="button"
              onClick={() => setShowProjectionTable((v) => !v)}
              aria-expanded={showProjectionTable}
              className="w-full min-h-[44px] cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-white/[0.02] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
            >
              <div>
                <h3 className="text-sm font-bold text-white">Year-by-Year Projection Breakdown</h3>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {invResult.yearlyProjection.length} year
                  {invResult.yearlyProjection.length === 1 ? "" : "s"} ·{" "}
                  {adjustForInflation
                    ? `Inflation-adjusted at ${inflationRatePct}% p.a.`
                    : `Nominal compounding at ${expectedReturnPct}% p.a.`}
                </p>
              </div>
              <span className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0">
                {showProjectionTable ? "Hide" : "Expand"}
                {showProjectionTable ? (
                  <ChevronUp className="h-3.5 w-3.5" />
                ) : (
                  <ChevronDown className="h-3.5 w-3.5" />
                )}
              </span>
            </button>

            <AnimatePresence initial={false}>
              {showProjectionTable && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden border-t border-white/[0.06]"
                >
                  {invResult.yearlyProjection.length === 0 ? (
                    <p className="p-5 text-xs text-zinc-500">
                      Enter a positive investment amount and horizon to view yearly projections.
                    </p>
                  ) : (
                    <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                          <tr>
                            <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">
                              Year
                            </th>
                            {invMode === "stepup" && (
                              <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                                SIP / mo
                              </th>
                            )}
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Invested
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              Est. Gains
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">
                              {adjustForInflation ? "Real Value" : "Corpus"}
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                          {invResult.yearlyProjection.map((row) => (
                            <tr key={row.year} className="hover:bg-white/[0.02]">
                              <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
                                Yr {row.year}
                              </td>
                              {invMode === "stepup" && (
                                <td className="px-4 py-2.5 text-right text-zinc-300 whitespace-nowrap">
                                  {formatINR(row.monthlySip)}
                                </td>
                              )}
                              <td className="px-4 py-2.5 text-right text-zinc-400 whitespace-nowrap">
                                {formatIndianCompact(row.cumulativeInvested)}
                              </td>
                              <td
                                className={`px-4 py-2.5 text-right whitespace-nowrap ${
                                  row.estimatedGain >= 0 ? "text-amber-400" : "text-rose-400"
                                }`}
                              >
                                {formatIndianCompact(row.estimatedGain)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-emerald-400 font-semibold whitespace-nowrap">
                                {formatIndianCompact(row.displayValue)}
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

          {/* Strategy Quick Compare */}
          <div
            className={`${
              showCompare ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">SIP Strategy Quick Compare</h3>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                {formatINR(sipMonthlyAmount)}/mo · {horizonYears}y
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white">Standard SIP</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    Invested {formatIndianCompact(sipCompareScenarios.standard.totalInvested)}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-white">
                    {formatIndianCompact(sipCompareScenarios.standard.maturityValue)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {expectedReturnPct}% p.a.
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/30 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-emerald-400">Step-Up +10% p.a.</div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    +
                    {formatIndianCompact(
                      Math.max(
                        0,
                        sipCompareScenarios.stepUp.maturityValue -
                          sipCompareScenarios.standard.maturityValue
                      )
                    )}{" "}
                    extra corpus
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-300">
                    {formatIndianCompact(sipCompareScenarios.stepUp.maturityValue)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-emerald-400/75">
                    Invested {formatIndianCompact(sipCompareScenarios.stepUp.totalInvested)}
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-amber-500/25 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-xs font-bold text-amber-300">
                    Inflation-Adjusted Real Value
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    Today&apos;s purchasing power @ {inflationRatePct}% CPI
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className="text-base font-bold font-mono tabular-nums text-amber-300">
                    {formatIndianCompact(sipCompareScenarios.realAdj.maturityValue)}
                  </div>
                  <div className="text-[11px] font-mono text-zinc-500">Real value</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
