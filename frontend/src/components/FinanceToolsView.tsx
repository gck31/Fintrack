"use client";

import React, { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Calculator,
  CalendarClock,
  ChevronDown,
  ChevronUp,
  IndianRupee,
  Landmark,
  Percent,
  Sparkles,
  TrendingUp,
} from "lucide-react";
import {
  calculateEmiSchedule,
  calculateInvestmentProjection,
  type InvestmentMode,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";

type ActiveTool = "emi" | "sip";
type TenureUnit = "years" | "months";

const EMI_PRINCIPAL_PRESETS = [
  { label: "₹5L", value: 500000 },
  { label: "₹15L", value: 1500000 },
  { label: "₹35L", value: 3500000 },
  { label: "₹75L", value: 7500000 },
  { label: "₹1Cr", value: 10000000 },
] as const;

const SIP_AMOUNT_PRESETS = [
  { label: "₹5,000", value: 5000 },
  { label: "₹15,000", value: 15000 },
  { label: "₹25,000", value: 25000 },
  { label: "₹50,000", value: 50000 },
] as const;

const LUMPSUM_PRESETS = [
  { label: "₹1L", value: 100000 },
  { label: "₹5L", value: 500000 },
  { label: "₹10L", value: 1000000 },
  { label: "₹25L", value: 2500000 },
] as const;

function parsePositiveNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function FinanceToolsView() {
  const [activeTool, setActiveTool] = useState<ActiveTool>("emi");
  const guide = useSectionGuide("tools");

  // EMI Calculator State
  const [principal, setPrincipal] = useState(2500000);
  const [annualRate, setAnnualRate] = useState(8.5);
  const [tenureUnit, setTenureUnit] = useState<TenureUnit>("years");
  const [tenureValue, setTenureValue] = useState(20);
  const [monthlyPrepayment, setMonthlyPrepayment] = useState(0);
  const [showAmortization, setShowAmortization] = useState(false);

  // SIP / Step-Up SIP / Lumpsum Calculator State
  const [invMode, setInvMode] = useState<InvestmentMode>("sip");
  const [sipMonthlyAmount, setSipMonthlyAmount] = useState(15000);
  const [lumpsumAmount, setLumpsumAmount] = useState(500000);
  const [annualStepUpPct, setAnnualStepUpPct] = useState(10);
  const [expectedReturnPct, setExpectedReturnPct] = useState(12);
  const [horizonYears, setHorizonYears] = useState(15);
  const [adjustForInflation, setAdjustForInflation] = useState(false);
  const [inflationRatePct, setInflationRatePct] = useState(6);
  const [showProjectionTable, setShowProjectionTable] = useState(true);

  const tenureMonths = useMemo(() => {
    const clamped = Math.max(0, Math.round(tenureValue));
    return tenureUnit === "years" ? clamped * 12 : clamped;
  }, [tenureUnit, tenureValue]);

  const handleToggleTenureUnit = (nextUnit: TenureUnit) => {
    if (nextUnit === tenureUnit) return;
    if (nextUnit === "months") {
      setTenureValue(Math.max(1, Math.round(tenureValue * 12)));
    } else {
      setTenureValue(Math.max(1, Math.round(tenureValue / 12)));
    }
    setTenureUnit(nextUnit);
  };

  const emiResult = useMemo(
    () =>
      calculateEmiSchedule({
        principal,
        annualRate,
        tenureMonths,
        monthlyPrepayment,
      }),
    [principal, annualRate, tenureMonths, monthlyPrepayment]
  );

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

  const actualDurationLabel = useMemo(() => {
    if (emiResult.actualMonths <= 0) return "0 months";
    const yrs = Math.floor(emiResult.actualMonths / 12);
    const mos = emiResult.actualMonths % 12;
    if (yrs === 0) return `${mos}m`;
    if (mos === 0) return `${yrs}y`;
    return `${yrs}y ${mos}m`;
  }, [emiResult.actualMonths]);

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Offline Financial Planning
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5 flex items-center gap-2.5">
            <Calculator className="h-6 w-6 text-emerald-400 shrink-0" />
            <span>Finance Tools</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div
            role="tablist"
            aria-label="Calculator Suite"
            className="inline-flex rounded-xl bg-[#16161A] border border-white/[0.08] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTool === "emi"}
              onClick={() => setActiveTool("emi")}
              className={`min-h-[38px] cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                activeTool === "emi"
                  ? "bg-emerald-500 text-black shadow-sm"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Landmark className="h-3.5 w-3.5" />
              <span>EMI Calculator</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTool === "sip"}
              onClick={() => setActiveTool("sip")}
              className={`min-h-[38px] cursor-pointer inline-flex items-center gap-1.5 rounded-lg px-3.5 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                activeTool === "sip"
                  ? "bg-emerald-500 text-black shadow-sm"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>SIP &amp; Wealth</span>
            </button>
          </div>

          <GuideToggleButton open={guide.open} onClick={guide.toggle} />
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="How to Use FinTrack Calculators"
        items={[
          {
            title: "EMI + Prepayment Simulator",
            desc: "Test how an extra monthly prepayment directly reduces principal, slashes total interest outflow, and trims months off your loan.",
          },
          {
            title: "SIP, Step-Up & Lumpsum",
            desc: "Compare steady monthly SIPs against an annual Step-Up % or one-time Lumpsum investment formatted in ₹ Lakhs and Crores.",
          },
          {
            title: "Inflation-Adjusted Real Value",
            desc: "Toggle Real Value to discount future maturity projections into today's purchasing power using your expected inflation rate.",
          },
        ]}
      />

      {activeTool === "emi" ? (
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            {/* EMI Inputs */}
            <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-emerald-400" />
                  <span>Loan Parameters</span>
                </h2>
                <span className="text-[11px] font-mono text-zinc-400">Reducing Balance</span>
              </div>

              {/* Principal */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="emi-principal" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Loan Principal (₹)
                    <HelpTip text="Total borrowed amount before interest. Use quick presets or type any custom amount." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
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
                    value={principal || ""}
                    onChange={(e) => setPrincipal(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EMI_PRINCIPAL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setPrincipal(preset.value)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold border transition ${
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
                  <label htmlFor="emi-rate" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Annual Interest Rate (%)
                    <HelpTip text="Yearly interest rate quoted by your lender (e.g., 8.5% for home loans)." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-amber-400">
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
                    value={annualRate}
                    onChange={(e) => setAnnualRate(Math.min(40, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Tenure + Unit Toggle */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="emi-tenure" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Loan Tenure
                    <HelpTip text="Switch between Years and Months. Changing the toggle converts your existing tenure automatically." />
                  </label>
                  <div className="inline-flex rounded-lg bg-[#0D0D0F] border border-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleTenureUnit("years")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        tenureUnit === "years"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Years
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleTenureUnit("months")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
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
                    value={tenureValue || ""}
                    onChange={(e) => {
                      const maxVal = tenureUnit === "years" ? 40 : 480;
                      setTenureValue(Math.min(maxVal, Math.round(parsePositiveNumber(e.target.value))));
                    }}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-zinc-500">
                    {tenureMonths}m
                  </span>
                </div>
              </div>

              {/* Optional Monthly Prepayment */}
              <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="emi-prepay" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Optional Monthly Prepayment (₹)
                    <HelpTip text="Extra principal paid every month on top of your regular EMI. 100% of this goes straight toward reducing principal." />
                  </label>
                  {monthlyPrepayment > 0 && (
                    <button
                      type="button"
                      onClick={() => setMonthlyPrepayment(0)}
                      className="text-[11px] text-zinc-400 hover:text-white"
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
                    value={monthlyPrepayment || ""}
                    placeholder="0"
                    onChange={(e) => setMonthlyPrepayment(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </div>

            {/* EMI Results */}
            <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
              <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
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
                        <span className="font-mono font-semibold text-white">
                          {formatINR(emiResult.monthlyEmi + monthlyPrepayment)}
                        </span>
                      </p>
                    )}
                  </div>

                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
                    <div className="text-[11px] text-zinc-500">Payoff Duration</div>
                    <div className="text-sm font-bold font-mono text-white mt-0.5">
                      {actualDurationLabel}{" "}
                      <span className="text-xs font-normal text-zinc-500">({emiResult.actualMonths}m)</span>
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
                    <div className="text-[10px] font-mono text-zinc-500 mt-0.5">{formatINR(principal)}</div>
                  </div>

                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                    <div className="text-[11px] text-zinc-500 flex items-center gap-1">
                      Total Interest
                      <HelpTip text="Total interest paid over the effective loan tenure after accounting for monthly prepayments." />
                    </div>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                      {formatIndianCompact(emiResult.totalInterest)}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                      {formatINR(emiResult.totalInterest)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
                    <div className="text-[11px] text-zinc-500">Total Payable</div>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-zinc-100 mt-0.5">
                      {formatIndianCompact(emiResult.totalPayable)}
                    </div>
                    <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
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
                    <div className="text-[10px] font-mono text-emerald-400/80 mt-0.5">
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
                    <span className="font-mono text-zinc-300">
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
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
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

              {/* Collapsible Year-by-Year Amortization Schedule */}
              <div className="obsidian-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowAmortization((v) => !v)}
                  aria-expanded={showAmortization}
                  className="w-full cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-white/[0.02] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">Year-by-Year Amortization Schedule</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {emiResult.yearlySchedule.length} year{emiResult.yearlySchedule.length === 1 ? "" : "s"} · Principal, interest &amp; remaining balance
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0">
                    {showAmortization ? "Hide" : "Expand"}
                    {showAmortization ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </span>
                </button>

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
                      ) : (
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="px-4 py-2.5 font-semibold">Year</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Principal</th>
                                {monthlyPrepayment > 0 && (
                                  <th className="px-4 py-2.5 font-semibold text-right text-emerald-400">Prepay</th>
                                )}
                                <th className="px-4 py-2.5 font-semibold text-right">Interest</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                              {emiResult.yearlySchedule.map((row) => (
                                <tr key={row.year} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-2.5 font-semibold text-zinc-200">Yr {row.year}</td>
                                  <td className="px-4 py-2.5 text-right text-zinc-400">
                                    {formatINR(row.openingBalance)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-emerald-400">
                                    {formatINR(row.principalPaid)}
                                  </td>
                                  {monthlyPrepayment > 0 && (
                                    <td className="px-4 py-2.5 text-right text-emerald-300">
                                      {formatINR(row.prepaymentPaid)}
                                    </td>
                                  )}
                                  <td className="px-4 py-2.5 text-right text-amber-400">
                                    {formatINR(row.interestPaid)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-white font-semibold">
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
        </div>
      ) : (
        /* SIP / Step-Up SIP / Lumpsum Calculator */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            {/* Investment Inputs */}
            <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5">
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
                      onClick={() => setInvMode(tab.id)}
                      className={`min-h-[38px] cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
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
                  <span className="text-xs font-mono font-semibold text-emerald-400">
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
                    value={activeInvAmount || ""}
                    onChange={(e) => {
                      const val = parsePositiveNumber(e.target.value);
                      if (invMode === "lumpsum") setLumpsumAmount(val);
                      else setSipMonthlyAmount(val);
                    }}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(invMode === "lumpsum" ? LUMPSUM_PRESETS : SIP_AMOUNT_PRESETS).map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() =>
                        invMode === "lumpsum"
                          ? setLumpsumAmount(preset.value)
                          : setSipMonthlyAmount(preset.value)
                      }
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold border transition ${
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
                    <label htmlFor="sip-stepup" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                      Annual Step-Up (%)
                      <HelpTip text="Increases your monthly SIP contribution by this percentage at the start of every new year (e.g., matching annual salary hikes)." />
                    </label>
                    <span className="text-xs font-mono font-semibold text-amber-400">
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
                      value={annualStepUpPct}
                      onChange={(e) => setAnnualStepUpPct(Math.min(100, parsePositiveNumber(e.target.value)))}
                      className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                    className="w-full accent-amber-500 cursor-pointer"
                  />
                </div>
              )}

              {/* Expected Annual Return */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="sip-return" className="text-xs font-medium text-zinc-300">
                    Expected Annual Return (%)
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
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
                    value={expectedReturnPct}
                    onChange={(e) => setExpectedReturnPct(Math.min(40, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Time Horizon */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="sip-years" className="text-xs font-medium text-zinc-300">
                    Time Horizon (Years)
                  </label>
                  <span className="text-xs font-mono font-semibold text-white">
                    {horizonYears} yr{horizonYears === 1 ? "" : "s"}
                  </span>
                </div>
                <input
                  id="sip-years"
                  type="number"
                  min={1}
                  max={50}
                  step={1}
                  value={horizonYears || ""}
                  onChange={(e) =>
                    setHorizonYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
                  }
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                />
                <input
                  aria-label="Time Horizon slider"
                  type="range"
                  min={1}
                  max={40}
                  step={1}
                  value={Math.min(40, Math.max(1, horizonYears))}
                  onChange={(e) => setHorizonYears(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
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
                    onClick={() => setAdjustForInflation((v) => !v)}
                    className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                      adjustForInflation ? "bg-emerald-500" : "bg-zinc-700"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                        adjustForInflation ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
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
                      value={inflationRatePct}
                      onChange={(e) => setInflationRatePct(Math.min(20, parsePositiveNumber(e.target.value)))}
                      className="w-20 rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-1 text-xs font-mono text-right text-amber-300 focus:outline-none focus:border-amber-500/50"
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Investment Results & Breakdown */}
            <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
              <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                      {adjustForInflation ? "Real Maturity Value (Today's ₹)" : "Projected Maturity Value"}
                    </span>
                    <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                      {formatIndianCompact(invResult.maturityValue)}
                    </div>
                    <div className="text-xs font-mono text-zinc-400 mt-1">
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
                    <div className="text-base font-bold font-mono text-amber-400 mt-0.5">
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
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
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
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                      {formatINR(invResult.wealthGained)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5">
                    <div className="text-[11px] text-emerald-300/80">Maturity Value</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                      {formatIndianCompact(invResult.maturityValue)}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400/75 mt-0.5">
                      {formatINR(invResult.maturityValue)}
                    </div>
                  </div>
                </div>

                {/* Invested vs Gains Split Bar */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-zinc-400 font-medium">Capital vs. Compounded Returns</span>
                    <span className="font-mono text-zinc-300">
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
                  <div className="flex items-center justify-between text-[11px] text-zinc-400">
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
              <div className="obsidian-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowProjectionTable((v) => !v)}
                  aria-expanded={showProjectionTable}
                  className="w-full cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-white/[0.02] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">Year-by-Year Projection Breakdown</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {invResult.yearlyProjection.length} year{invResult.yearlyProjection.length === 1 ? "" : "s"} ·{" "}
                      {adjustForInflation
                        ? `Inflation-adjusted at ${inflationRatePct}% p.a.`
                        : `Nominal compounding at ${expectedReturnPct}% p.a.`}
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0">
                    {showProjectionTable ? "Hide" : "Expand"}
                    {showProjectionTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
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
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="px-4 py-2.5 font-semibold">Year</th>
                                {invMode === "stepup" && (
                                  <th className="px-4 py-2.5 font-semibold text-right">SIP / mo</th>
                                )}
                                <th className="px-4 py-2.5 font-semibold text-right">Invested</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Est. Gains</th>
                                <th className="px-4 py-2.5 font-semibold text-right">
                                  {adjustForInflation ? "Real Value" : "Corpus"}
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                              {invResult.yearlyProjection.map((row) => (
                                <tr key={row.year} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-2.5 font-semibold text-zinc-200">Yr {row.year}</td>
                                  {invMode === "stepup" && (
                                    <td className="px-4 py-2.5 text-right text-zinc-300">
                                      {formatINR(row.monthlySip)}
                                    </td>
                                  )}
                                  <td className="px-4 py-2.5 text-right text-zinc-400">
                                    {formatIndianCompact(row.cumulativeInvested)}
                                  </td>
                                  <td
                                    className={`px-4 py-2.5 text-right ${
                                      row.estimatedGain >= 0 ? "text-amber-400" : "text-rose-400"
                                    }`}
                                  >
                                    {formatIndianCompact(row.estimatedGain)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-emerald-400 font-semibold">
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
