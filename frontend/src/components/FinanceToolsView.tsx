"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowDownToLine,
  Calculator,
  CalendarClock,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  IndianRupee,
  Landmark,
  Percent,
  Scale,
  Sparkles,
  Target,
  TrendingUp,
} from "lucide-react";
import {
  calculateEmiSchedule,
  calculateInvestmentProjection,
  calculatePrepayVsInvest,
  calculateSwpProjection,
  type CustomPrepaymentRule,
  type InvestmentMode,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";
import { DailyLedgerTool } from "./tools/DailyLedgerTool";
import { GoalProfilesView } from "./tools/GoalProfilesView";
import { LoanProfilesSection } from "./tools/LoanProfilesSection";
import { RealValueProjectorView } from "./tools/RealValueProjectorView";

type ActiveTool = "emi" | "sip" | "swp" | "prepay-vs-invest" | "real-value" | "goals" | "daily-ledger";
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

const SWP_CORPUS_PRESETS = [
  { label: "₹25L", value: 2500000 },
  { label: "₹50L", value: 5000000 },
  { label: "₹1Cr", value: 10000000 },
  { label: "₹2Cr", value: 20000000 },
] as const;

const TOOL_TABS = [
  { id: "emi", label: "EMI & Loans", icon: Landmark },
  { id: "sip", label: "SIP & Wealth", icon: TrendingUp },
  { id: "swp", label: "SWP", icon: ArrowDownToLine },
  { id: "prepay-vs-invest", label: "Prepay vs Invest", icon: Scale },
  { id: "real-value", label: "Real Value", icon: Clock },
  { id: "goals", label: "Goal Profiles", icon: Target },
  { id: "daily-ledger", label: "Daily Ledger", icon: CalendarDays },
] as const;

const GUIDE_BY_TOOL: Record<
  ActiveTool,
  { heading: string; items: { title: string; desc: string }[] }
> = {
  emi: {
    heading: "Guide: EMI Calculator & Saved Loan Profiles",
    items: [
      {
        title: "Monthly + Annual Prepayments",
        desc: "Combine regular monthly prepayments with an annual lump-sum prepayment (applied every 12th month) to see exact months and interest saved.",
      },
      {
        title: "Monthly vs. Yearly Schedule",
        desc: "Toggle the amortization table between compact Yearly rollups and detailed Month-by-Month principal/interest rows.",
      },
      {
        title: "Loan Profiles & Parked Cash",
        desc: "Save multiple loans offline, schedule custom month-specific prepayments (e.g., Month 18/36), and test keeping a cash pool invested vs. prepaying.",
      },
    ],
  },
  sip: {
    heading: "Guide: SIP, Step-Up SIP & Lumpsum",
    items: [
      {
        title: "Three Wealth Modes",
        desc: "Switch between fixed Monthly SIP, Step-Up SIP (auto-increase contribution every year), and one-time Lumpsum compounding.",
      },
      {
        title: "Indian Lakh / Crore View",
        desc: "Outputs display both compact Indian ₹ Lakh/Crore notation and exact ₹ values with a visual Capital vs. Gains split bar.",
      },
      {
        title: "Inflation-Adjusted Real Value",
        desc: "Enable the Real Value switch to discount future corpus into today's purchasing power using your expected annual inflation rate.",
      },
    ],
  },
  swp: {
    heading: "Guide: Systematic Withdrawal Plan (SWP)",
    items: [
      {
        title: "Corpus Sustainability",
        desc: "Tests how many full months your starting corpus can pay out a fixed monthly withdrawal while earning monthly market returns.",
      },
      {
        title: "Perpetual vs. Depleting",
        desc: "When monthly returns exceed or match your withdrawal, your corpus lasts 1,200+ months (perpetual). Otherwise see the exact exhaustion month.",
      },
      {
        title: "Year-by-Year Cashflow",
        desc: "Inspect annual opening balance, total withdrawn, returns earned, and closing corpus across your chosen horizon.",
      },
    ],
  },
  "prepay-vs-invest": {
    heading: "Guide: Prepay Loan vs. Invest Extra Cash",
    items: [
      {
        title: "Guaranteed vs. Market Return",
        desc: "Prepaying debt saves guaranteed interest at your loan rate; investing targets higher compounded returns with market volatility.",
      },
      {
        title: "Apples-to-Apples Horizon",
        desc: "Deploys the exact same monthly surplus over your chosen Years or Months horizon so you can compare net gain vs. interest saved fairly.",
      },
      {
        title: "Pre-Tax Consideration",
        desc: "Results are pre-tax. Factor in capital gains tax on investments and any home-loan tax deductions when making your final call.",
      },
    ],
  },
  "real-value": {
    heading: "Guide: Real Value Projector (Purchasing Power)",
    items: [
      {
        title: "Cash vs. Appreciating Assets",
        desc: "See how inflation erodes idle Money/Cash (0% growth), or whether Gold and Property outpace inflation over 10–30 years.",
      },
      {
        title: "Depreciating Assets",
        desc: "Model Cars, Bikes, or Electronics with annual depreciation alongside inflation to see true economic value over time.",
      },
      {
        title: "Nominal vs. Today's ₹ Chart",
        desc: "Compare headline future price (Nominal) against inflation-adjusted Real Value in today's ₹ year by year.",
      },
    ],
  },
  goals: {
    heading: "Guide: Goal Profiles & Multi-Goal Tracker",
    items: [
      {
        title: "Profile-Based Organization",
        desc: "Group goals into Personal, Retirement, Future Events, or custom profiles—fully synced between phone IndexedDB and laptop SQLite.",
      },
      {
        title: "Annual Value Check-In",
        desc: "Tap Yearly Value Update on any goal to record your latest saved balance, automatically updating progress % and remaining gap.",
      },
      {
        title: "Reverse Goal Calculator",
        desc: "Use the Quick Goal Target Calculator below to find the exact Monthly SIP or Lumpsum needed today and save it straight to a profile.",
      },
    ],
  },
  "daily-ledger": {
    heading: "Guide: Daily Expense Ledger Notebook",
    items: [
      {
        title: "Icon-First Day Sheets",
        desc: "Tap any calendar day to log variable daily expenses. Hover (desktop) or press-and-hold (Android) any icon to reveal its category label.",
      },
      {
        title: "Pin Fields & Multi-Entries (+)",
        desc: "Pin everyday categories so they appear across every day of the month, and tap + on any field to add multiple separate amounts under one category.",
      },
      {
        title: "Offline Auto-Save & Category Summary",
        desc: "Edits auto-save locally to IndexedDB and sync to laptop SQLite over Wi-Fi. Expand the Monthly Category Summary arrow below the calendar once expenses are logged.",
      },
    ],
  },
};

function parsePositiveNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function FinanceToolsView() {
  const [activeTool, setActiveTool] = useState<ActiveTool>("emi");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement | null>(null);
  const guide = useSectionGuide("tools");

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobileMenuOpen(false);
    };
    const handleAndroidBack = (e: Event) => {
      e.preventDefault();
      setMobileMenuOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);
    document.addEventListener("keydown", handleKey);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
      document.removeEventListener("keydown", handleKey);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [mobileMenuOpen]);

  // EMI Calculator State
  const [principal, setPrincipal] = useState(2500000);
  const [annualRate, setAnnualRate] = useState(8.5);
  const [tenureUnit, setTenureUnit] = useState<TenureUnit>("years");
  const [tenureValue, setTenureValue] = useState(20);
  const [monthlyPrepayment, setMonthlyPrepayment] = useState(0);
  const [annualPrepayment, setAnnualPrepayment] = useState(0);
  const [loadedCustomPrepayments, setLoadedCustomPrepayments] = useState<CustomPrepaymentRule[]>([]);
  const [scheduleView, setScheduleView] = useState<"yearly" | "monthly">("yearly");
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

  // SWP Calculator State
  const [swpCorpus, setSwpCorpus] = useState(5000000);
  const [swpMonthlyWithdrawal, setSwpMonthlyWithdrawal] = useState(35000);
  const [swpReturnPct, setSwpReturnPct] = useState(8);
  const [swpYears, setSwpYears] = useState(20);
  const [showSwpTable, setShowSwpTable] = useState(true);

  // Prepay vs Invest State
  const [cmpExtraCash, setCmpExtraCash] = useState(10000);
  const [cmpHorizonUnit, setCmpHorizonUnit] = useState<TenureUnit>("years");
  const [cmpHorizonValue, setCmpHorizonValue] = useState(10);
  const [cmpLoanRate, setCmpLoanRate] = useState(8.5);
  const [cmpInvestReturn, setCmpInvestReturn] = useState(12);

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
        annualPrepayment,
        customPrepayments: loadedCustomPrepayments,
      }),
    [principal, annualRate, tenureMonths, monthlyPrepayment, annualPrepayment, loadedCustomPrepayments]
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

  const cmpHorizonMonths = useMemo(() => {
    const clamped = Math.max(0, Math.round(cmpHorizonValue));
    return cmpHorizonUnit === "years" ? clamped * 12 : clamped;
  }, [cmpHorizonUnit, cmpHorizonValue]);

  const handleToggleCmpHorizonUnit = (nextUnit: TenureUnit) => {
    if (nextUnit === cmpHorizonUnit) return;
    if (nextUnit === "months") {
      setCmpHorizonValue(Math.max(1, Math.round(cmpHorizonValue * 12)));
    } else {
      setCmpHorizonValue(Math.max(1, Math.round(cmpHorizonValue / 12)));
    }
    setCmpHorizonUnit(nextUnit);
  };

  const cmpResult = useMemo(
    () =>
      calculatePrepayVsInvest({
        extraMonthlyCash: cmpExtraCash,
        horizonMonths: cmpHorizonMonths,
        loanInterestRate: cmpLoanRate,
        expectedInvestmentReturn: cmpInvestReturn,
      }),
    [cmpExtraCash, cmpHorizonMonths, cmpLoanRate, cmpInvestReturn]
  );

  const activeGuide = GUIDE_BY_TOOL[activeTool];
  const activeTabMeta = TOOL_TABS.find((t) => t.id === activeTool) ?? TOOL_TABS[0];
  const ActiveTabIcon = activeTabMeta.icon;

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-2.5 sm:gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2">
              <Calculator className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-400 shrink-0" />
              <span>Finance Tools</span>
            </h1>
            <p className="hidden sm:block text-xs text-zinc-400 mt-1">
              Loans, wealth compounding, withdrawals, inflation impact, and goal tracking.
            </p>
          </div>

          <GuideToggleButton open={guide.open} onClick={guide.toggle} />
        </div>

        {/* Mobile Compact Active Tool Switcher (< 1024px) */}
        <div className="lg:hidden relative" ref={mobileMenuRef}>
          <button
            type="button"
            aria-expanded={mobileMenuOpen}
            aria-haspopup="listbox"
            onClick={() => setMobileMenuOpen((v) => !v)}
            className="cursor-pointer w-full min-h-[44px] flex items-center justify-between gap-2.5 rounded-2xl bg-[#16161A] border border-white/[0.1] hover:border-emerald-500/40 px-3.5 py-2 text-left transition"
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span className="h-7 w-7 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center shrink-0">
                <ActiveTabIcon className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider text-zinc-500 leading-none">
                  Active Tool
                </div>
                <div className="text-xs font-bold text-white truncate mt-0.5">
                  {activeTabMeta.label}
                </div>
              </div>
            </div>
            <ChevronDown
              className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                mobileMenuOpen ? "rotate-180 text-emerald-400" : ""
              }`}
            />
          </button>

          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.div
                role="listbox"
                aria-label="Select Finance Tool"
                initial={{ opacity: 0, y: 6, scale: 0.98 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: 4, scale: 0.98 }}
                transition={{ duration: 0.14 }}
                className="absolute inset-x-0 top-full mt-1.5 z-40 rounded-2xl bg-[#16161A] border border-white/15 p-1.5 shadow-2xl grid grid-cols-1 gap-1"
              >
                {TOOL_TABS.map((tab) => {
                  const Icon = tab.icon;
                  const active = activeTool === tab.id;
                  return (
                    <button
                      key={tab.id}
                      type="button"
                      role="option"
                      aria-selected={active}
                      onClick={() => {
                        setActiveTool(tab.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`cursor-pointer w-full min-h-[40px] flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-semibold transition ${
                        active
                          ? "bg-emerald-500/15 border border-emerald-500/35 text-emerald-300"
                          : "text-zinc-300 hover:bg-white/[0.05] border border-transparent"
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className={`h-4 w-4 ${active ? "text-emerald-400" : "text-zinc-400"}`} />
                        <span>{tab.label}</span>
                      </span>
                      {active && <Check className="h-3.5 w-3.5 text-emerald-400" />}
                    </button>
                  );
                })}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Desktop Full Horizontal Pill Bar (lg:flex) */}
        <div
          role="tablist"
          aria-label="Calculator Suite"
          className="hidden lg:flex flex-wrap gap-1.5 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1.5 w-fit max-w-full"
        >
          {TOOL_TABS.map((tab) => {
            const Icon = tab.icon;
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTool(tab.id)}
                className={`min-h-[38px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                  active
                    ? "bg-emerald-500 text-black shadow-sm"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading={activeGuide.heading}
        items={activeGuide.items}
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

              {/* Optional Monthly & Annual Prepayments */}
              <div className="space-y-4 pt-2 border-t border-white/[0.06]">
                <div className="space-y-2">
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

                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label htmlFor="emi-annual-prepay" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                      Optional Annual Prepayment (₹)
                      <HelpTip text="Lump-sum principal prepayment applied once every 12 months (e.g., annual bonus). Combines with monthly prepayment." />
                    </label>
                    {annualPrepayment > 0 && (
                      <button
                        type="button"
                        onClick={() => setAnnualPrepayment(0)}
                        className="text-[11px] text-zinc-400 hover:text-white"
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
                      value={annualPrepayment || ""}
                      placeholder="0"
                      onChange={(e) => setAnnualPrepayment(parsePositiveNumber(e.target.value))}
                      className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                    />
                  </div>
                </div>

                {loadedCustomPrepayments.length > 0 && (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-[11px] text-emerald-300">
                    <span>
                      +{loadedCustomPrepayments.length} custom month prepayment{loadedCustomPrepayments.length === 1 ? "" : "s"} active
                    </span>
                    <button
                      type="button"
                      onClick={() => setLoadedCustomPrepayments([])}
                      className="cursor-pointer font-semibold underline hover:text-white"
                    >
                      Clear
                    </button>
                  </div>
                )}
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

              {/* Collapsible Monthly / Yearly Amortization Schedule */}
              <div className="obsidian-card rounded-2xl overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-6 py-4">
                  <button
                    type="button"
                    onClick={() => setShowAmortization((v) => !v)}
                    aria-expanded={showAmortization}
                    className="cursor-pointer flex-1 min-w-[200px] text-left focus-visible:outline-none"
                  >
                    <h3 className="text-sm font-bold text-white">Amortization Schedule</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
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
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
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
                        className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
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
                      className="cursor-pointer inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      {showAmortization ? "Hide" : "Expand"}
                      {showAmortization ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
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
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="px-4 py-2.5 font-semibold">Year</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Principal</th>
                                {emiResult.totalPrepaid > 0 && (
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
                                  {emiResult.totalPrepaid > 0 && (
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
                      ) : (
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="px-4 py-2.5 font-semibold">Month</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Principal</th>
                                {emiResult.totalPrepaid > 0 && (
                                  <th className="px-4 py-2.5 font-semibold text-right text-emerald-400">Prepay</th>
                                )}
                                <th className="px-4 py-2.5 font-semibold text-right">Interest</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Balance</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                              {emiResult.monthlySchedule.map((row) => (
                                <tr key={row.month} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-2 font-semibold text-zinc-200">
                                    M{row.month} <span className="text-[10px] text-zinc-500">Y{row.year}</span>
                                  </td>
                                  <td className="px-4 py-2 text-right text-zinc-400">
                                    {formatINR(row.openingBalance)}
                                  </td>
                                  <td className="px-4 py-2 text-right text-emerald-400">
                                    {formatINR(row.scheduledPrincipal)}
                                  </td>
                                  {emiResult.totalPrepaid > 0 && (
                                    <td className="px-4 py-2 text-right text-emerald-300">
                                      {formatINR(row.prepaymentPaid)}
                                    </td>
                                  )}
                                  <td className="px-4 py-2 text-right text-amber-400">
                                    {formatINR(row.interestPaid)}
                                  </td>
                                  <td className="px-4 py-2 text-right text-white font-semibold">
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

          <LoanProfilesSection
            currentEmiPrincipal={principal}
            currentEmiRate={annualRate}
            currentEmiTenureMonths={tenureMonths}
            currentScheduleView={scheduleView}
            onLoadIntoEmi={(loaded) => {
              setPrincipal(loaded.principal);
              setAnnualRate(loaded.annualRate);
              setTenureUnit("months");
              setTenureValue(loaded.tenureMonths);
              setScheduleView(loaded.scheduleView);
              setLoadedCustomPrepayments(loaded.customPrepayments);
              setShowAmortization(true);
            }}
          />
        </div>
      ) : activeTool === "sip" ? (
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
      ) : activeTool === "swp" ? (
        /* SWP (Systematic Withdrawal Plan) Calculator */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <ArrowDownToLine className="h-4 w-4 text-emerald-400" />
                  <span>SWP Parameters</span>
                  <HelpTip text="Systematic Withdrawal Plan simulates earning monthly returns on your remaining corpus before withdrawing a fixed payout each month." />
                </h2>
                <span className="text-[11px] font-mono text-zinc-400">Monthly Payout</span>
              </div>

              {/* Initial Corpus */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="swp-corpus" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Initial Corpus (₹)
                    <HelpTip text="Starting lump-sum amount invested from which monthly SWP payouts are drawn." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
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
                    value={swpCorpus || ""}
                    onChange={(e) => setSwpCorpus(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SWP_CORPUS_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSwpCorpus(preset.value)}
                      className={`cursor-pointer rounded-lg px-2.5 py-1 text-[11px] font-mono font-semibold border transition ${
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
                  <label htmlFor="swp-withdrawal" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Monthly Withdrawal (₹)
                    <HelpTip text="Fixed monthly cash flow withdrawn from the corpus. Lower withdrawals relative to return extend sustainability." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-amber-400">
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
                    value={swpMonthlyWithdrawal || ""}
                    onChange={(e) => setSwpMonthlyWithdrawal(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              {/* Expected Return */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="swp-return" className="text-xs font-medium text-zinc-300">
                    Expected Annual Return (%)
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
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
                    value={swpReturnPct}
                    onChange={(e) => setSwpReturnPct(Math.min(30, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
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
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>

              {/* Horizon */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="swp-years" className="text-xs font-medium text-zinc-300">
                    Withdrawal Horizon (Years)
                  </label>
                  <span className="text-xs font-mono font-semibold text-white">
                    {swpYears} yr{swpYears === 1 ? "" : "s"} ({swpYears * 12}m)
                  </span>
                </div>
                <input
                  id="swp-years"
                  type="number"
                  min={1}
                  max={50}
                  step={1}
                  value={swpYears || ""}
                  onChange={(e) =>
                    setSwpYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
                  }
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                />
                <input
                  aria-label="SWP Horizon slider"
                  type="range"
                  min={1}
                  max={40}
                  step={1}
                  value={Math.min(40, Math.max(1, swpYears))}
                  onChange={(e) => setSwpYears(Number(e.target.value))}
                  className="w-full accent-emerald-500 cursor-pointer"
                />
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
              <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Final Remaining Corpus (After {swpYears}y)
                    </span>
                    <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                      {formatIndianCompact(swpResult.finalRemainingCorpus)}
                    </div>
                    <div className="text-xs font-mono text-zinc-400 mt-1">
                      Exact: <span className="text-zinc-200">{formatINR(swpResult.finalRemainingCorpus)}</span>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
                    <div className="text-[11px] text-zinc-500 flex items-center sm:justify-end gap-1">
                      Months Sustainable
                      <HelpTip text="Total full months your corpus can sustain the selected withdrawal before hitting ₹0 (evaluated up to 100 years)." />
                    </div>
                    <div className="text-base font-bold font-mono text-amber-400 mt-0.5">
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
                      {swpResult.isPerpetual
                        ? "1,200+ mo"
                        : `${swpResult.monthsSustainable} mo`}
                    </div>
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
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
                    <div className="text-[11px] font-mono text-zinc-500 mt-0.5">
                      {formatINR(swpResult.totalWithdrawn)}
                    </div>
                  </div>

                  <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5">
                    <div className="text-[11px] text-emerald-300/80">Final Remaining Corpus</div>
                    <div className="text-base sm:text-lg font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                      {formatIndianCompact(swpResult.finalRemainingCorpus)}
                    </div>
                    <div className="text-[11px] font-mono text-emerald-400/75 mt-0.5">
                      {formatINR(swpResult.finalRemainingCorpus)}
                    </div>
                  </div>
                </div>
              </div>

              {/* Year-by-Year Withdrawal Table */}
              <div className="obsidian-card rounded-2xl overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowSwpTable((v) => !v)}
                  aria-expanded={showSwpTable}
                  className="w-full cursor-pointer flex items-center justify-between gap-3 px-4 sm:px-6 py-4 text-left hover:bg-white/[0.02] transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60"
                >
                  <div>
                    <h3 className="text-sm font-bold text-white">Year-by-Year Withdrawal Schedule</h3>
                    <p className="text-xs text-zinc-400 mt-0.5">
                      {swpResult.yearlySchedule.length} year{swpResult.yearlySchedule.length === 1 ? "" : "s"} · Annual withdrawals, interest &amp; closing balance
                    </p>
                  </div>
                  <span className="inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0">
                    {showSwpTable ? "Hide" : "Expand"}
                    {showSwpTable ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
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
                        <div className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="px-4 py-2.5 font-semibold">Year</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Withdrawn</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Returns</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Closing</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                              {swpResult.yearlySchedule.map((row) => (
                                <tr key={row.year} className="hover:bg-white/[0.02]">
                                  <td className="px-4 py-2.5 font-semibold text-zinc-200">Yr {row.year}</td>
                                  <td className="px-4 py-2.5 text-right text-zinc-400">
                                    {formatIndianCompact(row.openingBalance)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-amber-400">
                                    {formatIndianCompact(row.totalWithdrawn)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-emerald-400">
                                    {formatIndianCompact(row.interestEarned)}
                                  </td>
                                  <td className="px-4 py-2.5 text-right text-white font-semibold">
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
            </div>
          </div>
        </div>
      ) : activeTool === "prepay-vs-invest" ? (
        /* Prepayment vs. Investing Comparison */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-base font-bold text-white flex items-center gap-2">
                  <Scale className="h-4 w-4 text-emerald-400" />
                  <span>Comparison Inputs</span>
                  <HelpTip text="Compares putting the same extra monthly cash toward loan principal reduction (saving guaranteed loan interest) vs. investing it in a monthly SIP over the same horizon." />
                </h2>
                <span className="text-[11px] font-mono text-zinc-400">Pre-Tax</span>
              </div>

              {/* Extra Monthly Cash */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="cmp-cash" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Extra Monthly Cash (₹)
                    <HelpTip text="Monthly surplus you are deciding whether to prepay into a loan or invest into a SIP." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
                    {formatINR(cmpExtraCash)} / mo
                  </span>
                </div>
                <div className="relative">
                  <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="cmp-cash"
                    type="number"
                    min={0}
                    step={500}
                    value={cmpExtraCash || ""}
                    onChange={(e) => setCmpExtraCash(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              {/* Horizon (Months or Years) */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="cmp-horizon" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Comparison Horizon
                    <HelpTip text="Duration over which you deploy this extra monthly cash. Assumes remaining loan tenure covers this horizon." />
                  </label>
                  <div className="inline-flex rounded-lg bg-[#0D0D0F] border border-white/10 p-0.5">
                    <button
                      type="button"
                      onClick={() => handleToggleCmpHorizonUnit("years")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        cmpHorizonUnit === "years"
                          ? "bg-emerald-500/20 text-emerald-300"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      Years
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleCmpHorizonUnit("months")}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[11px] font-semibold transition ${
                        cmpHorizonUnit === "months"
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
                    id="cmp-horizon"
                    type="number"
                    min={1}
                    max={cmpHorizonUnit === "years" ? 40 : 480}
                    step={1}
                    value={cmpHorizonValue || ""}
                    onChange={(e) => {
                      const maxVal = cmpHorizonUnit === "years" ? 40 : 480;
                      setCmpHorizonValue(Math.min(maxVal, Math.round(parsePositiveNumber(e.target.value))));
                    }}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                  <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono text-zinc-500">
                    {cmpHorizonMonths}m
                  </span>
                </div>
              </div>

              {/* Loan Interest Rate */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="cmp-loan-rate" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Loan Interest Rate (%)
                    <HelpTip text="Effective annual interest rate on your debt. Prepaying yields a guaranteed, risk-free saving equal to this rate." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-amber-400">
                    {cmpLoanRate}% p.a.
                  </span>
                </div>
                <div className="relative">
                  <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="cmp-loan-rate"
                    type="number"
                    min={0}
                    max={36}
                    step={0.1}
                    value={cmpLoanRate}
                    onChange={(e) => setCmpLoanRate(Math.min(36, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              {/* Expected Investment Return */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label htmlFor="cmp-invest-rate" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
                    Expected Investment Return (%)
                    <HelpTip text="Expected annualized return on equity/mutual funds. Remember market returns carry volatility and capital gains tax." />
                  </label>
                  <span className="text-xs font-mono font-semibold text-emerald-400">
                    {cmpInvestReturn}% p.a.
                  </span>
                </div>
                <div className="relative">
                  <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="cmp-invest-rate"
                    type="number"
                    min={0}
                    max={36}
                    step={0.1}
                    value={cmpInvestReturn}
                    onChange={(e) => setCmpInvestReturn(Math.min(36, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </div>

            <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
              {/* Verdict Banner */}
              <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                      Net Strategy Advantage
                    </span>
                    <div className="text-2xl sm:text-3xl font-bold text-white mt-1">
                      {cmpResult.advantageSide === "invest" ? (
                        <span className="text-emerald-400">
                          Investing leads by {formatIndianCompact(cmpResult.netDifference)}
                        </span>
                      ) : cmpResult.advantageSide === "prepay" ? (
                        <span className="text-amber-400">
                          Prepaying leads by {formatIndianCompact(cmpResult.netDifference)}
                        </span>
                      ) : (
                        <span className="text-zinc-200">Both options break even</span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-400 mt-1">
                      Total extra cash deployed over {cmpHorizonMonths} months:{" "}
                      <span className="font-mono text-zinc-200">
                        {formatIndianCompact(cmpResult.totalCashDeployed)} ({formatINR(cmpResult.totalCashDeployed)})
                      </span>
                    </p>
                  </div>
                </div>

                {/* Side-by-Side Comparison Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {/* Option A: Prepay Debt */}
                  <div
                    className={`rounded-2xl border p-4 space-y-3 ${
                      cmpResult.advantageSide === "prepay"
                        ? "bg-amber-500/10 border-amber-500/35"
                        : "bg-[#0D0D0F] border-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                        Prepay Loan
                      </span>
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-mono text-amber-300">
                        {cmpLoanRate}% Guaranteed
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-400">Est. Debt Interest Saved</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                        {formatIndianCompact(cmpResult.debtInterestSaved)}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500">
                        {formatINR(cmpResult.debtInterestSaved)}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                      <span className="text-zinc-400">Effective Debt Relief</span>
                      <span className="font-mono font-semibold text-zinc-200">
                        {formatIndianCompact(cmpResult.debtEffectiveValue)}
                      </span>
                    </div>
                  </div>

                  {/* Option B: Invest in SIP */}
                  <div
                    className={`rounded-2xl border p-4 space-y-3 ${
                      cmpResult.advantageSide === "invest"
                        ? "bg-emerald-500/10 border-emerald-500/35"
                        : "bg-[#0D0D0F] border-white/[0.08]"
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                        Invest Extra Cash
                      </span>
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-mono text-emerald-300">
                        {cmpInvestReturn}% Expected
                      </span>
                    </div>
                    <div>
                      <div className="text-[11px] text-zinc-400">Projected Net Gain</div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                        {formatIndianCompact(cmpResult.investmentNetGain)}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-500">
                        {formatINR(cmpResult.investmentNetGain)}
                      </div>
                    </div>
                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                      <span className="text-zinc-400">Projected Maturity</span>
                      <span className="font-mono font-semibold text-zinc-200">
                        {formatIndianCompact(cmpResult.investmentMaturity)}
                      </span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      ) : activeTool === "real-value" ? (
        <RealValueProjectorView />
      ) : activeTool === "goals" ? (
        <GoalProfilesView />
      ) : (
        <DailyLedgerTool />
      )}
    </div>
  );
}
