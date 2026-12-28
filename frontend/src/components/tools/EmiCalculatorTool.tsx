"use client";

import React, { useMemo } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  CalendarClock,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Landmark,
  Percent,
} from "lucide-react";
import {
  calculateEmiSchedule,
  type CustomPrepaymentRule,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { HelpTip } from "../HelpUI";
import { LoanProfilesSection } from "./LoanProfilesSection";
import {
  EMI_PRINCIPAL_PRESETS,
  parsePositiveNumber,
  triggerHaptic,
  type CalculatorViewMode,
  type TenureUnit,
} from "./toolRegistry";

interface EmiCalculatorToolProps {
  viewMode: CalculatorViewMode;
  principal: number;
  setPrincipal: (val: number) => void;
  annualRate: number;
  setAnnualRate: (val: number) => void;
  tenureUnit: TenureUnit;
  tenureValue: number;
  setTenureValue: (val: number) => void;
  onToggleTenureUnit: (next: TenureUnit) => void;
  monthlyPrepayment: number;
  setMonthlyPrepayment: (val: number) => void;
  annualPrepayment: number;
  setAnnualPrepayment: (val: number) => void;
  loadedCustomPrepayments: CustomPrepaymentRule[];
  setLoadedCustomPrepayments: (rules: CustomPrepaymentRule[]) => void;
  scheduleView: "yearly" | "monthly";
  setScheduleView: (view: "yearly" | "monthly") => void;
  showAmortization: boolean;
  setShowAmortization: React.Dispatch<React.SetStateAction<boolean>>;
  onCalculateMobile: () => void;
  onLoadProfileIntoEmi: (loaded: {
    principal: number;
    annualRate: number;
    tenureMonths: number;
    scheduleView: "monthly" | "yearly";
    customPrepayments: CustomPrepaymentRule[];
  }) => void;
}

export function EmiCalculatorTool({
  viewMode,
  principal,
  setPrincipal,
  annualRate,
  setAnnualRate,
  tenureUnit,
  tenureValue,
  setTenureValue,
  onToggleTenureUnit,
  monthlyPrepayment,
  setMonthlyPrepayment,
  annualPrepayment,
  setAnnualPrepayment,
  loadedCustomPrepayments,
  setLoadedCustomPrepayments,
  scheduleView,
  setScheduleView,
  showAmortization,
  setShowAmortization,
  onCalculateMobile,
  onLoadProfileIntoEmi,
}: EmiCalculatorToolProps) {
  const tenureMonths = useMemo(() => {
    const clamped = Math.max(0, Math.round(tenureValue));
    return tenureUnit === "years" ? clamped * 12 : clamped;
  }, [tenureUnit, tenureValue]);

  const emiResult = useMemo(
    () =>
      calculateEmiSchedule({
        principal,
        annualRate,
        tenureMonths,
        monthlyPrepayment,
        annualPrepayment,
        customPrepayments: loadedCustomPrepayments,
      }),
    [principal, annualRate, tenureMonths, monthlyPrepayment, annualPrepayment, loadedCustomPrepayments]
  );

  const actualDurationLabel = useMemo(() => {
    if (emiResult.actualMonths <= 0) return "0 months";
    const yrs = Math.floor(emiResult.actualMonths / 12);
    const mos = emiResult.actualMonths % 12;
    if (yrs === 0) return `${mos}m`;
    if (mos === 0) return `${yrs}y`;
    return `${yrs}y ${mos}m`;
  }, [emiResult.actualMonths]);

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
  const showProfiles = viewMode === "all" || viewMode === "extra";

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
        {/* EMI Inputs */}
        <div
          className={`${
            showInputs ? "block silk-stage-enter" : "hidden lg:block"
          } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Landmark className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Loan Parameters</span>
            </h2>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
              Reducing Balance
            </span>
          </div>

          {/* Principal */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="emi-principal"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Loan Principal (₹)
                <HelpTip text="Total borrowed amount before interest. Use quick presets or type any custom amount." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {formatIndianCompact(principal)}
              </span>
            </div>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="emi-principal"
                type="number"
                min={0}
                step={10000}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={principal || ""}
                onChange={(e) => setPrincipal(parsePositiveNumber(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EMI_PRINCIPAL_PRESETS.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setPrincipal(preset.value);
                  }}
                  className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums font-semibold border transition ${
                    principal === preset.value
                      ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                      : "bg-white/[0.04] border-white/[0.07] text-zinc-400 hover:text-white"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          {/* Annual Interest Rate */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="emi-rate"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Annual Interest Rate (%)
                <HelpTip text="Yearly interest rate quoted by your lender (e.g., 8.5% for home loans)." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-amber-400">
                {annualRate.toFixed(2)}% p.a.
              </span>
            </div>
            <div className="relative">
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="emi-rate"
                type="number"
                min={0}
                max={40}
                step={0.05}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={annualRate}
                onChange={(e) => setAnnualRate(Math.min(40, parsePositiveNumber(e.target.value)))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <input
              aria-label="Annual Interest Rate slider"
              type="range"
              min={1}
              max={24}
              step={0.1}
              value={Math.min(24, annualRate)}
              onChange={(e) => setAnnualRate(Number(e.target.value))}
              className="w-full min-h-[40px] accent-emerald-500 cursor-pointer"
            />
          </div>

          {/* Tenure + Unit Toggle */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="emi-tenure"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Loan Tenure
                <HelpTip text="Switch between Years and Months. Changing the toggle converts your existing tenure automatically." />
              </label>
              <div className="inline-flex rounded-lg bg-[#0D0D0F] border border-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => onToggleTenureUnit("years")}
                  className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    tenureUnit === "years"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Years
                </button>
                <button
                  type="button"
                  onClick={() => onToggleTenureUnit("months")}
                  className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    tenureUnit === "months"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Months
                </button>
              </div>
            </div>
            <div className="relative">
              <CalendarClock className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="emi-tenure"
                type="number"
                min={1}
                max={tenureUnit === "years" ? 40 : 480}
                step={1}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={tenureValue || ""}
                onChange={(e) => {
                  const maxVal = tenureUnit === "years" ? 40 : 480;
                  setTenureValue(Math.min(maxVal, Math.round(parsePositiveNumber(e.target.value))));
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono tabular-nums text-zinc-500">
                {tenureMonths}m
              </span>
            </div>
          </div>

          {/* Optional Monthly & Annual Prepayments */}
          <div className="space-y-4 pt-2 border-t border-white/[0.06]">
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="emi-prepay"
                  className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
                >
                  Optional Monthly Prepayment (₹)
                  <HelpTip text="Extra principal paid every month on top of your regular EMI. 100% of this goes straight toward reducing principal." />
                </label>
                {monthlyPrepayment > 0 && (
                  <button
                    type="button"
                    onClick={() => setMonthlyPrepayment(0)}
                    className="cursor-pointer min-h-[40px] px-2 text-[11px] text-zinc-400 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="relative">
                <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="emi-prepay"
                  type="number"
                  min={0}
                  step={1000}
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={monthlyPrepayment || ""}
                  placeholder="0"
                  onChange={(e) => setMonthlyPrepayment(parsePositiveNumber(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="emi-annual-prepay"
                  className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
                >
                  Optional Annual Prepayment (₹)
                  <HelpTip text="Lump-sum principal prepayment applied once every 12 months (e.g., annual bonus). Combines with monthly prepayment." />
                </label>
                {annualPrepayment > 0 && (
                  <button
                    type="button"
                    onClick={() => setAnnualPrepayment(0)}
                    className="cursor-pointer min-h-[40px] px-2 text-[11px] text-zinc-400 hover:text-white"
                  >
                    Reset
                  </button>
                )}
              </div>
              <div className="relative">
                <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="emi-annual-prepay"
                  type="number"
                  min={0}
                  step={10000}
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={annualPrepayment || ""}
                  placeholder="0"
                  onChange={(e) => setAnnualPrepayment(parsePositiveNumber(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>
            </div>

            {loadedCustomPrepayments.length > 0 && (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-1 text-[11px] text-emerald-300">
                <span className="tabular-nums">
                  +{loadedCustomPrepayments.length} custom month prepayment
                  {loadedCustomPrepayments.length === 1 ? "" : "s"} active
                </span>
                <button
                  type="button"
                  onClick={() => setLoadedCustomPrepayments([])}
                  className="cursor-pointer min-h-[40px] px-2 font-semibold underline hover:text-white"
                >
                  Clear
                </button>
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

        {/* EMI Results + Amortization */}
        <div
          className={`${
            showResult || showDetails ? "block" : "hidden lg:block"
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
                  Monthly EMI
                </span>
                <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                  {formatINR(emiResult.monthlyEmi)}
                </div>
                {monthlyPrepayment > 0 && (
                  <p className="text-xs text-zinc-400 mt-1">
                    Effective monthly outflow with prepayment:{" "}
                    <span className="font-mono tabular-nums font-semibold text-white">
                      {formatINR(emiResult.monthlyEmi + monthlyPrepayment)}
                    </span>
                  </p>
                )}
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
                <div className="text-[11px] text-zinc-500">Payoff Duration</div>
                <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                  {actualDurationLabel}{" "}
                  <span className="text-xs font-normal text-zinc-500">
                    ({emiResult.actualMonths}m)
                  </span>
                </div>
              </div>
            </div>

            {/* Key Metrics Grid */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-500">Principal</div>
                <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-white mt-0.5">
                  {formatIndianCompact(principal)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5 truncate">
                  {formatINR(principal)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                  Total Interest
                  <HelpTip text="Total interest paid over the effective loan tenure after accounting for monthly prepayments." />
                </div>
                <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                  {formatIndianCompact(emiResult.totalInterest)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5 truncate">
                  {formatINR(emiResult.totalInterest)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                <div className="text-[11px] text-zinc-500">Total Payable</div>
                <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                  {formatIndianCompact(emiResult.totalPayable)}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5 truncate">
                  {formatINR(emiResult.totalPayable)}
                </div>
              </div>

              <div
                className={`rounded-xl border p-3 ${
                  emiResult.monthsSaved > 0
                    ? "bg-emerald-500/10 border-emerald-500/30"
                    : "bg-[#0D0D0F] border-white/[0.06]"
                }`}
              >
                <div className="text-[11px] text-zinc-400 flex items-center gap-1">
                  Months Saved
                  <HelpTip text="Tenure shaved off by making your optional monthly prepayment." />
                </div>
                <div
                  className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 ${
                    emiResult.monthsSaved > 0 ? "text-emerald-300" : "text-zinc-500"
                  }`}
                >
                  {emiResult.monthsSaved > 0 ? `${emiResult.monthsSaved} mo` : "0 mo"}
                </div>
                <div className="text-[11px] font-mono tabular-nums text-emerald-400/80 mt-0.5 truncate">
                  {emiResult.interestSaved > 0
                    ? `Saves ${formatIndianCompact(emiResult.interestSaved)}`
                    : "Add prepayment"}
                </div>
              </div>
            </div>

            {/* Principal vs Interest Split Bar */}
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400 font-medium">Principal vs. Interest Breakdown</span>
                <span className="font-mono tabular-nums text-zinc-300">
                  {emiResult.principalSharePct.toFixed(1)}% / {emiResult.interestSharePct.toFixed(1)}%
                </span>
              </div>
              <div className="h-3 w-full rounded-full bg-white/[0.06] overflow-hidden flex">
                <div
                  className="h-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${emiResult.principalSharePct}%` }}
                  title={`Principal: ${emiResult.principalSharePct}%`}
                />
                <div
                  className="h-full bg-amber-500 transition-all duration-300"
                  style={{ width: `${emiResult.interestSharePct}%` }}
                  title={`Interest: ${emiResult.interestSharePct}%`}
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" />
                  Principal ({formatIndianCompact(principal)})
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
                  Interest ({formatIndianCompact(emiResult.totalInterest)})
                </span>
              </div>
            </div>
          </div>

          {/* Collapsible Monthly / Yearly Amortization Schedule */}
          <div
            className={`${
              showDetails ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl overflow-hidden`}
          >
            <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4">
              <button
                type="button"
                onClick={() => setShowAmortization((v) => !v)}
                aria-expanded={showAmortization}
                className="cursor-pointer min-h-[40px] flex-1 min-w-[180px] text-left focus-visible:outline-none"
              >
                <h3 className="text-sm font-bold text-white">Amortization Schedule</h3>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {scheduleView === "yearly"
                    ? `${emiResult.yearlySchedule.length} year${emiResult.yearlySchedule.length === 1 ? "" : "s"}`
                    : `${emiResult.monthlySchedule.length} month${emiResult.monthlySchedule.length === 1 ? "" : "s"}`}{" "}
                  · Principal, interest &amp; remaining balance
                </p>
              </button>

              <div className="flex items-center gap-2 shrink-0">
                <div className="inline-flex rounded-lg bg-[#0D0D0F] border border-white/10 p-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleView("yearly");
                      setShowAmortization(true);
                    }}
                    className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      scheduleView === "yearly"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Yearly
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setScheduleView("monthly");
                      setShowAmortization(true);
                    }}
                    className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                      scheduleView === "monthly"
                        ? "bg-emerald-500/20 text-emerald-300"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Monthly
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setShowAmortization((v) => !v)}
                  aria-expanded={showAmortization}
                  className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200"
                >
                  {showAmortization ? "Hide" : "Expand"}
                  {showAmortization ? (
                    <ChevronUp className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronDown className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <AnimatePresence initial={false}>
              {showAmortization && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="overflow-hidden border-t border-white/[0.06]"
                >
                  {emiResult.yearlySchedule.length === 0 ? (
                    <p className="p-5 text-xs text-zinc-500">
                      Enter a positive principal and tenure to view the amortization schedule.
                    </p>
                  ) : scheduleView === "yearly" ? (
                    <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                          <tr>
                            <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">
                              Year
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Principal</th>
                            {emiResult.totalPrepaid > 0 && (
                              <th className="px-4 py-2.5 font-semibold text-right text-emerald-400">
                                Prepay
                              </th>
                            )}
                            <th className="px-4 py-2.5 font-semibold text-right">Interest</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                          {emiResult.yearlySchedule.map((row) => (
                            <tr key={row.year} className="hover:bg-white/[0.02]">
                              <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
                                Yr {row.year}
                              </td>
                              <td className="px-4 py-2.5 text-right text-zinc-400 whitespace-nowrap">
                                {formatINR(row.openingBalance)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-emerald-400 whitespace-nowrap">
                                {formatINR(row.principalPaid)}
                              </td>
                              {emiResult.totalPrepaid > 0 && (
                                <td className="px-4 py-2.5 text-right text-emerald-300 whitespace-nowrap">
                                  {formatINR(row.prepaymentPaid)}
                                </td>
                              )}
                              <td className="px-4 py-2.5 text-right text-amber-400 whitespace-nowrap">
                                {formatINR(row.interestPaid)}
                              </td>
                              <td className="px-4 py-2.5 text-right text-white font-semibold whitespace-nowrap">
                                {formatINR(row.closingBalance)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ) : (
                    <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                      <table className="w-full text-left text-xs border-collapse">
                        <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                          <tr>
                            <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">
                              Month
                            </th>
                            <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Principal</th>
                            {emiResult.totalPrepaid > 0 && (
                              <th className="px-4 py-2.5 font-semibold text-right text-emerald-400">
                                Prepay
                              </th>
                            )}
                            <th className="px-4 py-2.5 font-semibold text-right">Interest</th>
                            <th className="px-4 py-2.5 font-semibold text-right">Balance</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                          {emiResult.monthlySchedule.map((row) => (
                            <tr key={row.month} className="hover:bg-white/[0.02]">
                              <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
                                M{row.month}{" "}
                                <span className="text-[11px] text-zinc-500">Y{row.year}</span>
                              </td>
                              <td className="px-4 py-2 text-right text-zinc-400 whitespace-nowrap">
                                {formatINR(row.openingBalance)}
                              </td>
                              <td className="px-4 py-2 text-right text-emerald-400 whitespace-nowrap">
                                {formatINR(row.scheduledPrincipal)}
                              </td>
                              {emiResult.totalPrepaid > 0 && (
                                <td className="px-4 py-2 text-right text-emerald-300 whitespace-nowrap">
                                  {formatINR(row.prepaymentPaid)}
                                </td>
                              )}
                              <td className="px-4 py-2 text-right text-amber-400 whitespace-nowrap">
                                {formatINR(row.interestPaid)}
                              </td>
                              <td className="px-4 py-2 text-right text-white font-semibold whitespace-nowrap">
                                {formatINR(row.closingBalance)}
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
        </div>
      </div>

      {/* Saved Loan Profiles */}
      <div className={showProfiles ? "block silk-stage-enter" : "hidden lg:block"}>
        <LoanProfilesSection
          currentEmiPrincipal={principal}
          currentEmiRate={annualRate}
          currentEmiTenureMonths={tenureMonths}
          currentScheduleView={scheduleView}
          onLoadIntoEmi={onLoadProfileIntoEmi}
        />
      </div>
    </div>
  );
}
