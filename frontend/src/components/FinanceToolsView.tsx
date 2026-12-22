"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion, type PanInfo } from "framer-motion";
import {
  ArrowDown,
  ArrowDownToLine,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  ArrowUpToLine,
  Briefcase,
  Calculator,
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  IndianRupee,
  Landmark,
  Percent,
  RotateCcw,
  Scale,
  Sparkles,
  Target,
  TrendingUp,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  calculateEmiSchedule,
  calculateInvestmentProjection,
  calculatePrepayVsInvest,
  calculateSwpProjection,
  type CustomPrepaymentRule,
  type InvestmentMode,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { BottomSheet } from "./BottomSheet";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";
import type { FavoriteId } from "@/lib/favorites";
import { DailyLedgerTool } from "./tools/DailyLedgerTool";
import { GoalProfilesView } from "./tools/GoalProfilesView";
import { LoanProfilesSection } from "./tools/LoanProfilesSection";
import { RealValueProjectorView } from "./tools/RealValueProjectorView";
import { StrategyLedgerTool } from "./tools/StrategyLedgerTool";

type ActiveTool =
  | "emi"
  | "sip"
  | "swp"
  | "prepay-vs-invest"
  | "real-value"
  | "goals"
  | "daily-ledger"
  | "strategy-ledger";
type TenureUnit = "years" | "months";
type MobileToolStage = "slider" | "params" | "output" | "left" | "right";

const TOOLS_SESSION_KEY = "fintrack_tools_state_v1";
const TOOLS_ORDER_STORAGE_KEY = "fintrack_tools_order_v1";

const VALID_ACTIVE_TOOLS: ReadonlySet<ActiveTool> = new Set([
  "emi",
  "sip",
  "swp",
  "prepay-vs-invest",
  "real-value",
  "goals",
  "daily-ledger",
  "strategy-ledger",
]);

const VALID_MOBILE_STAGES: ReadonlySet<MobileToolStage> = new Set([
  "slider",
  "params",
  "output",
  "left",
  "right",
]);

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
  { id: "emi", label: "EMI & Loans", subtitle: "EMI, prepayments & saved loan profiles", icon: Landmark },
  { id: "sip", label: "SIP & Wealth", subtitle: "Monthly SIP, step-up & lumpsum", icon: TrendingUp },
  { id: "swp", label: "SWP", subtitle: "Monthly withdrawal runway & corpus", icon: ArrowDownToLine },
  { id: "prepay-vs-invest", label: "Prepay vs Invest", subtitle: "Debt savings vs market SIP returns", icon: Scale },
  { id: "real-value", label: "Real Value", subtitle: "Inflation & asset purchasing power", icon: Clock },
  { id: "goals", label: "Goal Profiles", subtitle: "Multi-goal SIPs & yearly check-ins", icon: Target },
  { id: "daily-ledger", label: "Daily Ledger", subtitle: "Calendar daily variable spend notebook", icon: CalendarDays },
  { id: "strategy-ledger", label: "Strategy Ledger", subtitle: "7 Bar & InvestingPro holdings, EOD trades & Auto-CMP", icon: Briefcase },
] as const;

const DEFAULT_TOOL_ORDER: ActiveTool[] = TOOL_TABS.map((t) => t.id);

function normalizeToolOrder(raw: unknown): ActiveTool[] {
  const seen = new Set<ActiveTool>();
  const ordered: ActiveTool[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" && VALID_ACTIVE_TOOLS.has(item as ActiveTool)) {
        const id = item as ActiveTool;
        if (!seen.has(id)) {
          seen.add(id);
          ordered.push(id);
        }
      }
    }
  }
  for (const id of DEFAULT_TOOL_ORDER) {
    if (!seen.has(id)) ordered.push(id);
  }
  return ordered;
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

const GUIDE_BY_TOOL: Record<
  ActiveTool,
  { heading: string; items: { title: string; desc: string }[] }
> = {
  emi: {
    heading: "Guide: EMI Calculator & Saved Loan Profiles",
    items: [
      {
        title: "Params → Calculate → 4-Way Output",
        desc: "Enter loan & prepayment inputs, tap Calculate, then swipe Output: ← Amortization (pinned columns), → Saved Loan Profiles, ↓ Params, ↑ All Tools—with 2-way return swipes.",
      },
      {
        title: "Monthly + Annual Prepayments",
        desc: "Combine monthly prepayments with annual lump sums and toggle Yearly vs. Month-by-Month schedules to see exact months & interest saved.",
      },
      {
        title: "Loan Profiles & Parked Cash",
        desc: "Save multiple loans offline, schedule custom month-specific prepayments (e.g., Month 18/36), and test keeping cash invested vs. prepaying.",
      },
    ],
  },
  sip: {
    heading: "Guide: SIP, Step-Up SIP & Lumpsum",
    items: [
      {
        title: "Params → Calculate → 4-Way Output",
        desc: "Configure SIP, Step-Up, or Lumpsum inputs and tap Calculate. Swipe Output: ← Year Breakdown, → Quick Compare (Standard vs +10% Step-Up vs Real Value), ↓ Params, ↑ All Tools.",
      },
      {
        title: "Three Wealth Modes",
        desc: "Switch between fixed Monthly SIP, Step-Up SIP (auto-increase contribution every year), and one-time Lumpsum compounding.",
      },
      {
        title: "Inflation-Adjusted Real Value",
        desc: "Toggle Real Value to discount future corpus into today's purchasing power in Indian ₹ Lakh/Crore notation.",
      },
    ],
  },
  swp: {
    heading: "Guide: Systematic Withdrawal Plan (SWP)",
    items: [
      {
        title: "Params → Calculate → 4-Way Output",
        desc: "Set corpus, withdrawal & return inputs and tap Calculate. Swipe Output: ← Withdrawal Schedule, → Runway Stress Test (-2% / Base / +2%), ↓ Params, ↑ All Tools (2-way returns).",
      },
      {
        title: "Perpetual vs. Depleting Runway",
        desc: "See if returns sustain withdrawals indefinitely (1,200+ months) or inspect the exact exhaustion month when draws exceed returns.",
      },
      {
        title: "Year-by-Year Cashflow",
        desc: "Review pinned-year opening balance, annual withdrawals, returns earned, and closing corpus across your chosen horizon.",
      },
    ],
  },
  "prepay-vs-invest": {
    heading: "Guide: Prepay Loan vs. Invest Extra Cash",
    items: [
      {
        title: "Params → Calculate → 4-Way Output",
        desc: "Set surplus cash & rates and tap Calculate. Swipe Output: ← Strategy Breakdown, → Return Sensitivity (-2% / +2% vs loan rate), ↓ Params, ↑ All Tools (2-way returns).",
      },
      {
        title: "Guaranteed vs. Market Return",
        desc: "Compares risk-free interest saved by prepaying debt against market compounding over the exact same Years or Months horizon.",
      },
      {
        title: "Pre-Tax Consideration",
        desc: "Figures are pre-tax—factor in investment capital gains tax and any home-loan deductions before making your final call.",
      },
    ],
  },
  "real-value": {
    heading: "Guide: Real Value Projector (Purchasing Power)",
    items: [
      {
        title: "Params → Calculate → 4-Way Output",
        desc: "Pick Cash, Gold, Property, or Car/Bike and tap Calculate. Swipe Output: ← Chart & Table, → Cross-Asset Reality Check, ↓ Params, ↑ All Tools (2-way returns).",
      },
      {
        title: "Nominal vs. Today's ₹ Power",
        desc: "See how inflation erodes idle Cash, whether Gold/Property outpace CPI, or how vehicles depreciate alongside inflation.",
      },
      {
        title: "Year-by-Year Trajectory",
        desc: "Compare headline Nominal value against inflation-adjusted Real Value year by year with pinned year columns.",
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
  "strategy-ledger": {
    heading: "Guide: Strategy Ledger, Auto-CMP & What-If Simulator",
    items: [
      {
        title: "1. Pick Strategy & Log EOD Action",
        desc: "Filter by 7 Bar or InvestingPro, swipe ‹ › between strategies, and tap + Log Action to record Buy, Top Up, Exit, or Dividend trades offline.",
      },
      {
        title: "2. Double-Tap Holdings ↔ History",
        desc: "Double-tap the strategy card to open Holdings (with inline CMP edits & Ticker Overlap), then swipe right ↔ left to move seamlessly between Holdings & History.",
      },
      {
        title: "3. Swipe ↑ Performance & What-If",
        desc: "Swipe up on the strategy card (or tap ↑ Simulator) to inspect the performance breakdown and test capital allocations & assumed return rates.",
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
  const [mobileStage, setMobileStage] = useState<MobileToolStage>("slider");
  const [sliderIndex, setSliderIndex] = useState(0);
  const [sliderDir, setSliderDir] = useState<1 | -1>(1);
  const [toolSwitchDir, setToolSwitchDir] = useState<1 | -1>(1);
  const prevToolIndexRef = useRef<number>(0);
  const [isMobileScreen, setIsMobileScreen] = useState(false);
  const [toolOrder, setToolOrder] = useState<ActiveTool[]>(DEFAULT_TOOL_ORDER);
  const [reorderSheetOpen, setReorderSheetOpen] = useState(false);
  const [strategyAutoLog, setStrategyAutoLog] = useState(false);
  const [strategyFocusTicker, setStrategyFocusTicker] = useState<string | null>(null);
  const [dailyOpenToday, setDailyOpenToday] = useState(false);
  const [hydrated, setHydrated] = useState(false);
  const workspaceTopRef = useRef<HTMLDivElement | null>(null);
  const sliderTouchStartRef = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const stageSwipeStartRef = useRef<{ x: number; y: number; blocked: boolean } | null>(null);
  const guide = useSectionGuide("tools");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobileScreen(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const isStandaloneWorkspace =
    activeTool === "goals" || activeTool === "daily-ledger" || activeTool === "strategy-ledger";

  const orderedTools = useMemo(
    () =>
      toolOrder
        .map((id) => TOOL_TABS.find((t) => t.id === id))
        .filter((t): t is (typeof TOOL_TABS)[number] => Boolean(t)),
    [toolOrder]
  );

  useEffect(() => {
    const idx = orderedTools.findIndex((t) => t.id === activeTool);
    if (idx >= 0) {
      prevToolIndexRef.current = idx;
    }
  }, [activeTool, orderedTools]);

  const persistToolOrder = useCallback(
    (nextOrder: ActiveTool[]) => {
      const normalized = normalizeToolOrder(nextOrder);
      const currentFocusedId = orderedTools[sliderIndex]?.id ?? activeTool;
      setToolOrder(normalized);
      const nextIdx = normalized.indexOf(currentFocusedId);
      if (nextIdx >= 0) setSliderIndex(nextIdx);
      if (typeof window !== "undefined") {
        try {
          window.localStorage.setItem(TOOLS_ORDER_STORAGE_KEY, JSON.stringify(normalized));
        } catch {
          // Ignore storage quota errors
        }
      }
    },
    [orderedTools, sliderIndex, activeTool]
  );

  const moveToolOrder = (idx: number, delta: -1 | 1) => {
    const targetIdx = idx + delta;
    if (targetIdx < 0 || targetIdx >= toolOrder.length) return;
    triggerHaptic(10);
    const next = toolOrder.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    persistToolOrder(next);
  };

  const pinToolToTop = (idx: number) => {
    if (idx <= 0 || idx >= toolOrder.length) return;
    triggerHaptic(10);
    const next = toolOrder.slice();
    const [moved] = next.splice(idx, 1);
    next.unshift(moved);
    persistToolOrder(next);
  };

  const resetToolOrder = () => {
    triggerHaptic(10);
    setToolOrder(DEFAULT_TOOL_ORDER);
    const nextIdx = DEFAULT_TOOL_ORDER.indexOf(activeTool);
    if (nextIdx >= 0) setSliderIndex(nextIdx);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(TOOLS_ORDER_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  };

  useBackLayer(
    isMobileScreen && mobileStage !== "slider",
    () => {
      if (mobileStage === "left" || mobileStage === "right") {
        setMobileStage("output");
      } else if (mobileStage === "output") {
        setMobileStage("params");
      } else if (mobileStage === "params") {
        setMobileStage("slider");
      }
    },
    `finance-tools-stage:${mobileStage}`,
    10
  );
  useBackLayer(reorderSheetOpen, () => setReorderSheetOpen(false), "finance-tools-reorder", 30);

  const scrollWorkspaceTop = useCallback(() => {
    setTimeout(() => {
      workspaceTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  }, []);

  const stepSlider = (dir: 1 | -1) => {
    triggerHaptic(10);
    setSliderDir(dir);
    setSliderIndex((prev) => (prev + dir + orderedTools.length) % orderedTools.length);
  };

  const selectActiveTool = (toolId: ActiveTool, idx: number) => {
    const prevIdx = prevToolIndexRef.current;
    setToolSwitchDir(idx >= prevIdx ? 1 : -1);
    prevToolIndexRef.current = idx;
    setActiveTool(toolId);
    setSliderIndex(idx);
  };

  const openToolFromSlider = (toolId: ActiveTool, idx: number) => {
    triggerHaptic(10);
    selectActiveTool(toolId, idx);
    setMobileStage("params");
    scrollWorkspaceTop();
  };

  const handleCalculateMobile = () => {
    triggerHaptic(10);
    setMobileStage("output");
    scrollWorkspaceTop();
  };

  const handleOutputSwipe = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!isMobileScreen || mobileStage !== "output") return;
    const absX = Math.abs(info.offset.x);
    const absY = Math.abs(info.offset.y);
    const velX = Math.abs(info.velocity.x);

    if (absX >= absY && (absX > 50 || velX > 280)) {
      triggerHaptic(10);
      if (info.offset.x < 0 || info.velocity.x < -280) {
        if (activeTool === "emi") setShowAmortization(true);
        if (activeTool === "sip") setShowProjectionTable(true);
        if (activeTool === "swp") setShowSwpTable(true);
        setMobileStage("left");
      } else {
        setMobileStage("right");
      }
      scrollWorkspaceTop();
    }
  };

  const handleParamEnterKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.currentTarget.blur();
    if (isMobileScreen && mobileStage === "params") {
      handleCalculateMobile();
    }
  };

  const handleStageTouchStart = (e: React.TouchEvent<HTMLElement>) => {
    if (!isMobileScreen || e.touches.length !== 1) {
      stageSwipeStartRef.current = null;
      return;
    }
    const t = e.touches[0];
    const target = e.target as HTMLElement | null;
    const scrollBox = target?.closest('[data-scroll-x="true"]') as HTMLElement | null;
    const blocked = Boolean(scrollBox && scrollBox.scrollLeft > 2);
    stageSwipeStartRef.current = { x: t.clientX, y: t.clientY, blocked };
  };

  const handleLeftStageTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = stageSwipeStartRef.current;
    stageSwipeStartRef.current = null;
    if (!start || !isMobileScreen || mobileStage !== "left" || e.changedTouches.length !== 1) return;
    if (start.blocked) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dx > 52 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      triggerHaptic(10);
      setMobileStage("output");
      scrollWorkspaceTop();
    }
  };

  const handleRightStageTouchEnd = (e: React.TouchEvent<HTMLElement>) => {
    const start = stageSwipeStartRef.current;
    stageSwipeStartRef.current = null;
    if (!start || !isMobileScreen || mobileStage !== "right" || e.changedTouches.length !== 1) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    if (dx < -52 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      triggerHaptic(10);
      setMobileStage("output");
      scrollWorkspaceTop();
    }
  };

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

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      let resolvedOrder = DEFAULT_TOOL_ORDER;
      const savedOrderRaw = window.localStorage.getItem(TOOLS_ORDER_STORAGE_KEY);
      if (savedOrderRaw) {
        resolvedOrder = normalizeToolOrder(JSON.parse(savedOrderRaw));
        setToolOrder(resolvedOrder);
      }
      const raw = window.sessionStorage.getItem(TOOLS_SESSION_KEY);
      if (raw) {
        const s = JSON.parse(raw) as Record<string, unknown>;
        if (typeof s.activeTool === "string" && VALID_ACTIVE_TOOLS.has(s.activeTool as ActiveTool)) {
          setActiveTool(s.activeTool as ActiveTool);
        }
        if (typeof s.mobileStage === "string" && VALID_MOBILE_STAGES.has(s.mobileStage as MobileToolStage)) {
          setMobileStage(s.mobileStage as MobileToolStage);
        }
        if (typeof s.sliderIndex === "number" && Number.isFinite(s.sliderIndex)) {
          const clamped = Math.max(0, Math.min(TOOL_TABS.length - 1, Math.round(s.sliderIndex)));
          setSliderIndex(clamped);
        }
        if (typeof s.principal === "number" && Number.isFinite(s.principal)) setPrincipal(s.principal);
        if (typeof s.annualRate === "number" && Number.isFinite(s.annualRate)) setAnnualRate(s.annualRate);
        if (s.tenureUnit === "years" || s.tenureUnit === "months") setTenureUnit(s.tenureUnit);
        if (typeof s.tenureValue === "number" && Number.isFinite(s.tenureValue)) setTenureValue(s.tenureValue);
        if (typeof s.monthlyPrepayment === "number" && Number.isFinite(s.monthlyPrepayment)) {
          setMonthlyPrepayment(s.monthlyPrepayment);
        }
        if (typeof s.annualPrepayment === "number" && Number.isFinite(s.annualPrepayment)) {
          setAnnualPrepayment(s.annualPrepayment);
        }
        if (s.scheduleView === "yearly" || s.scheduleView === "monthly") setScheduleView(s.scheduleView);
        if (s.invMode === "sip" || s.invMode === "stepup" || s.invMode === "lumpsum") setInvMode(s.invMode);
        if (typeof s.sipMonthlyAmount === "number" && Number.isFinite(s.sipMonthlyAmount)) {
          setSipMonthlyAmount(s.sipMonthlyAmount);
        }
        if (typeof s.lumpsumAmount === "number" && Number.isFinite(s.lumpsumAmount)) {
          setLumpsumAmount(s.lumpsumAmount);
        }
        if (typeof s.annualStepUpPct === "number" && Number.isFinite(s.annualStepUpPct)) {
          setAnnualStepUpPct(s.annualStepUpPct);
        }
        if (typeof s.expectedReturnPct === "number" && Number.isFinite(s.expectedReturnPct)) {
          setExpectedReturnPct(s.expectedReturnPct);
        }
        if (typeof s.horizonYears === "number" && Number.isFinite(s.horizonYears)) {
          setHorizonYears(s.horizonYears);
        }
        if (typeof s.adjustForInflation === "boolean") setAdjustForInflation(s.adjustForInflation);
        if (typeof s.inflationRatePct === "number" && Number.isFinite(s.inflationRatePct)) {
          setInflationRatePct(s.inflationRatePct);
        }
        if (typeof s.swpCorpus === "number" && Number.isFinite(s.swpCorpus)) setSwpCorpus(s.swpCorpus);
        if (typeof s.swpMonthlyWithdrawal === "number" && Number.isFinite(s.swpMonthlyWithdrawal)) {
          setSwpMonthlyWithdrawal(s.swpMonthlyWithdrawal);
        }
        if (typeof s.swpReturnPct === "number" && Number.isFinite(s.swpReturnPct)) {
          setSwpReturnPct(s.swpReturnPct);
        }
        if (typeof s.swpYears === "number" && Number.isFinite(s.swpYears)) setSwpYears(s.swpYears);
        if (typeof s.cmpExtraCash === "number" && Number.isFinite(s.cmpExtraCash)) {
          setCmpExtraCash(s.cmpExtraCash);
        }
        if (s.cmpHorizonUnit === "years" || s.cmpHorizonUnit === "months") setCmpHorizonUnit(s.cmpHorizonUnit);
        if (typeof s.cmpHorizonValue === "number" && Number.isFinite(s.cmpHorizonValue)) {
          setCmpHorizonValue(s.cmpHorizonValue);
        }
        if (typeof s.cmpLoanRate === "number" && Number.isFinite(s.cmpLoanRate)) setCmpLoanRate(s.cmpLoanRate);
        if (typeof s.cmpInvestReturn === "number" && Number.isFinite(s.cmpInvestReturn)) {
          setCmpInvestReturn(s.cmpInvestReturn);
        }
      }

      const params = new URLSearchParams(window.location.search);
      const urlTool = params.get("tool");
      if (urlTool && VALID_ACTIVE_TOOLS.has(urlTool as ActiveTool)) {
        const t = urlTool as ActiveTool;
        setActiveTool(t);
        setMobileStage("params");
        const idx = resolvedOrder.indexOf(t);
        if (idx >= 0) setSliderIndex(idx);
      }
      if (params.get("action") === "log") {
        setStrategyAutoLog(true);
      }
      const tickerParam = params.get("ticker");
      if (tickerParam && tickerParam.trim()) {
        setStrategyFocusTicker(tickerParam.trim().toUpperCase());
      }
      if (params.get("today") === "1") {
        setDailyOpenToday(true);
      }
    } catch {
      // Ignore storage access or malformed JSON errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        TOOLS_SESSION_KEY,
        JSON.stringify({
          activeTool,
          mobileStage,
          sliderIndex,
          principal,
          annualRate,
          tenureUnit,
          tenureValue,
          monthlyPrepayment,
          annualPrepayment,
          scheduleView,
          invMode,
          sipMonthlyAmount,
          lumpsumAmount,
          annualStepUpPct,
          expectedReturnPct,
          horizonYears,
          adjustForInflation,
          inflationRatePct,
          swpCorpus,
          swpMonthlyWithdrawal,
          swpReturnPct,
          swpYears,
          cmpExtraCash,
          cmpHorizonUnit,
          cmpHorizonValue,
          cmpLoanRate,
          cmpInvestReturn,
        })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [
    hydrated,
    activeTool,
    mobileStage,
    sliderIndex,
    principal,
    annualRate,
    tenureUnit,
    tenureValue,
    monthlyPrepayment,
    annualPrepayment,
    scheduleView,
    invMode,
    sipMonthlyAmount,
    lumpsumAmount,
    annualStepUpPct,
    expectedReturnPct,
    horizonYears,
    adjustForInflation,
    inflationRatePct,
    swpCorpus,
    swpMonthlyWithdrawal,
    swpReturnPct,
    swpYears,
    cmpExtraCash,
    cmpHorizonUnit,
    cmpHorizonValue,
    cmpLoanRate,
    cmpInvestReturn,
  ]);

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

  // Right-stage comparison & stress-test scenarios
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

  const cmpSensitivityScenarios = useMemo(
    () =>
      [
        { key: "low", label: "Market -2%", rate: Math.max(1, cmpInvestReturn - 2) },
        { key: "base", label: "Expected Return", rate: cmpInvestReturn },
        { key: "high", label: "Market +2%", rate: cmpInvestReturn + 2 },
      ].map((item) => ({
        ...item,
        result: calculatePrepayVsInvest({
          extraMonthlyCash: cmpExtraCash,
          horizonMonths: cmpHorizonMonths,
          loanInterestRate: cmpLoanRate,
          expectedInvestmentReturn: item.rate,
        }),
      })),
    [cmpExtraCash, cmpHorizonMonths, cmpLoanRate, cmpInvestReturn]
  );

  const sliderTool = orderedTools[sliderIndex] ?? orderedTools[0];
  const SliderIcon = sliderTool.icon;
  const activeGuide = GUIDE_BY_TOOL[isMobileScreen && mobileStage === "slider" ? sliderTool.id : activeTool];
  const activeTabMeta = orderedTools.find((t) => t.id === activeTool) ?? orderedTools[0];
  const ActiveTabIcon = activeTabMeta.icon;

  const mobileStageHeading =
    mobileStage === "left"
      ? activeTool === "emi"
        ? "Amortization Breakup"
        : activeTool === "prepay-vs-invest"
        ? "Strategy Breakdown"
        : activeTool === "real-value"
        ? "Depreciation Chart & Table"
        : "Year-by-Year Breakdown"
      : mobileStage === "right"
      ? activeTool === "emi"
        ? "Saved Loan Profiles"
        : activeTool === "sip"
        ? "Compare Strategies"
        : activeTool === "swp"
        ? "Runway Stress Test"
        : activeTool === "prepay-vs-invest"
        ? "Return Sensitivity"
        : "Cross-Asset Check"
      : activeTabMeta.label;

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Page Header */}
      <div className="flex flex-col gap-2.5 sm:gap-3">
        <div className="flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-3xl font-bold tracking-tight text-white flex items-center gap-2">
              <Calculator className="h-5 w-5 sm:h-6 sm:w-6 text-emerald-400 shrink-0" />
              <span>Finance Tools</span>
            </h1>
            <p className="hidden lg:block text-xs text-zinc-400 mt-1">
              Loans, wealth compounding, withdrawals, inflation impact, and goal tracking.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <FavoriteStarButton
              id={(isMobileScreen && mobileStage === "slider" ? sliderTool.id : activeTool) as FavoriteId}
              label={isMobileScreen && mobileStage === "slider" ? sliderTool.label : activeTabMeta.label}
            />
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setReorderSheetOpen(true);
              }}
              aria-label="Reorder tools"
              className={`${
                mobileStage === "slider" ? "inline-flex" : "hidden lg:inline-flex"
              } cursor-pointer min-h-[40px] items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition`}
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-emerald-400" />
              <span>Reorder</span>
            </button>
            <GuideToggleButton open={guide.open} onClick={guide.toggle} compact={isMobileScreen} />
          </div>
        </div>

        <SectionGuide
          open={guide.open}
          onDismiss={guide.dismiss}
          heading={activeGuide.heading}
          items={activeGuide.items}
        />

        {/* Mobile (< 1024px) Full-Width Tool Swipe Slider */}
        <AnimatePresence mode="wait" initial={false}>
        {mobileStage === "slider" && (
          <motion.div
            key="tools-mobile-slider"
            initial={{ opacity: 0, y: -14, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 320, damping: 30, mass: 0.85 }}
            data-no-tab-swipe="true"
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              const t = e.touches[0];
              const target = e.target as HTMLElement | null;
              const ignore = Boolean(target?.closest(".no-scrollbar, [data-slider-card='true']"));
              sliderTouchStartRef.current = { x: t.clientX, y: t.clientY, ignore };
            }}
            onTouchEnd={(e) => {
              const start = sliderTouchStartRef.current;
              sliderTouchStartRef.current = null;
              if (!start || start.ignore || e.changedTouches.length !== 1) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - start.x;
              const dy = t.clientY - start.y;
              if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                stepSlider(dx < 0 ? 1 : -1);
              }
            }}
            className="lg:hidden min-h-[calc(100dvh-13rem)] flex flex-col gap-4 pt-1 pb-4"
          >
            {/* Quick Tap Tool Chips (Top Strip) */}
            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
              {orderedTools.map((tab, idx) => {
                const Icon = tab.icon;
                const active = idx === sliderIndex;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => openToolFromSlider(tab.id, idx)}
                    className={`shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                      active
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 liquid-glass-pill"
                        : "bg-[#16161A] border-white/[0.07] text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Centered Large Swipeable Tool Card */}
            <div className="flex-1 flex flex-col justify-center">
              <div className="relative overflow-hidden rounded-3xl">
                <AnimatePresence mode="popLayout" custom={sliderDir}>
                  <motion.div
                    key={sliderTool.id}
                    data-slider-card="true"
                    custom={sliderDir}
                    initial={{ opacity: 0, x: sliderDir * 56, scale: 0.97 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: sliderDir * -56, scale: 0.97 }}
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                    drag="x"
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.38}
                    dragSnapToOrigin
                    onDragEnd={(_, info) => {
                      if (info.offset.x < -45 || info.velocity.x < -260) {
                        stepSlider(1);
                      } else if (info.offset.x > 45 || info.velocity.x > 260) {
                        stepSlider(-1);
                      }
                    }}
                    onClick={() => openToolFromSlider(sliderTool.id, sliderIndex)}
                    className="touch-pan-y select-none cursor-pointer obsidian-card rounded-3xl p-6 min-h-[210px] flex flex-col justify-between border border-emerald-500/25 shadow-2xl active:scale-[0.99] transition-transform"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-400 flex items-center justify-center">
                        <SliderIcon className="h-6 w-6" />
                      </div>
                      <div className="flex items-center gap-2">
                        <FavoriteStarButton
                          id={sliderTool.id as FavoriteId}
                          label={sliderTool.label}
                        />
                        <span className="rounded-full bg-white/[0.06] border border-white/[0.09] px-3 py-1 text-[11px] font-mono tabular-nums text-zinc-300">
                          {sliderIndex + 1} / {orderedTools.length}
                        </span>
                      </div>
                    </div>

                    <div className="my-4 space-y-1">
                      <h2 className="text-2xl font-bold tracking-tight text-white">
                        {sliderTool.label}
                      </h2>
                      <p className="text-xs text-zinc-400 leading-relaxed">
                        {sliderTool.subtitle}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-2 border-t border-white/[0.07]">
                      <span className="text-[11px] text-zinc-400">
                        Swipe ‹ › to browse
                      </span>
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-emerald-400">
                        Open Tool <ChevronRight className="h-4 w-4" />
                      </span>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            {/* Slider Controls + Pagination Dots */}
            <div className="flex items-center justify-between gap-2 px-1">
              <button
                type="button"
                onClick={() => stepSlider(-1)}
                aria-label="Previous tool"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#16161A] border border-white/[0.08] text-zinc-300 active:scale-95"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <div className="flex items-center gap-0">
                {orderedTools.map((tab, idx) => (
                  <button
                    key={tab.id}
                    type="button"
                    aria-label={`Select ${tab.label}`}
                    onClick={() => {
                      triggerHaptic(10);
                      setSliderDir(idx >= sliderIndex ? 1 : -1);
                      setSliderIndex(idx);
                    }}
                    className="cursor-pointer min-h-[40px] px-1.5 flex items-center justify-center"
                  >
                    <span
                      className={`block h-2 rounded-full transition-all ${
                        idx === sliderIndex
                          ? "w-6 bg-emerald-400"
                          : "w-2 bg-white/20 hover:bg-white/40"
                      }`}
                    />
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => stepSlider(1)}
                aria-label="Next tool"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-[#16161A] border border-white/[0.08] text-zinc-300 active:scale-95"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </motion.div>
        )}

        {/* Mobile (< 1024px) Stage Navigation Bar (when inside a tool) */}
        {mobileStage !== "slider" && (
          <motion.div
            key="tools-mobile-topbar"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ type: "spring", stiffness: 320, damping: 30 }}
            ref={workspaceTopRef}
            className="lg:hidden flex items-center justify-between gap-2 scroll-mt-16"
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                if (mobileStage === "left" || mobileStage === "right") {
                  setMobileStage("output");
                } else {
                  setMobileStage("slider");
                }
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-200 active:scale-95"
            >
              {mobileStage === "left" || mobileStage === "right" ? (
                <>
                  <ArrowLeft className="h-3.5 w-3.5 text-emerald-400" />
                  <span>Result</span>
                </>
              ) : (
                <>
                  <ChevronUp className="h-3.5 w-3.5 text-emerald-400" />
                  <span>All Tools</span>
                </>
              )}
            </button>

            <div className="flex items-center gap-1.5 min-w-0">
              <ActiveTabIcon className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-xs font-bold text-white truncate">
                {mobileStageHeading}
              </span>
            </div>

            {!isStandaloneWorkspace && mobileStage === "output" ? (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileStage("params");
                }}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-300 active:scale-95"
              >
                <ChevronDown className="h-3.5 w-3.5" />
                <span>Params</span>
              </button>
            ) : !isStandaloneWorkspace && (mobileStage === "left" || mobileStage === "right") ? (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileStage("slider");
                }}
                className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-300 active:scale-95"
              >
                <ChevronUp className="h-3.5 w-3.5" />
                <span>Tools</span>
              </button>
            ) : (
              <span className="w-[40px] shrink-0" />
            )}
          </motion.div>
        )}
        </AnimatePresence>

        {/* Desktop Full Horizontal Pill Bar (lg:flex) */}
        <div
          role="tablist"
          aria-label="Calculator Suite"
          className="hidden lg:flex flex-wrap gap-1.5 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1.5 w-fit max-w-full"
        >
          {orderedTools.map((tab, idx) => {
            const Icon = tab.icon;
            const active = activeTool === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic(10);
                  selectActiveTool(tab.id, idx);
                }}
                className={`relative min-h-[40px] cursor-pointer inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                  active
                    ? "text-black"
                    : "text-zinc-400 hover:text-white hover:bg-white/[0.04]"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="desktop-tool-pill"
                    transition={{ type: "spring", stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
                  />
                )}
                <Icon className="relative z-10 h-3.5 w-3.5 shrink-0" />
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div
        style={{ perspective: 1200 }}
        className={mobileStage === "slider" ? "hidden lg:block" : "block silk-stage-enter"}
      >
      <AnimatePresence mode="wait" initial={false} custom={toolSwitchDir}>
      <motion.div
        key={activeTool}
        custom={toolSwitchDir}
        variants={{
          enter: (d: 1 | -1) => ({
            opacity: 0,
            x: d * 68,
            rotateY: d * -9,
            skewX: d * -2.5,
            scale: 0.98,
          }),
          center: {
            opacity: 1,
            x: 0,
            rotateY: 0,
            skewX: 0,
            scale: 1,
          },
          exit: (d: 1 | -1) => ({
            opacity: 0,
            x: d * -68,
            rotateY: d * 9,
            skewX: d * 2.5,
            scale: 0.98,
          }),
        }}
        initial="enter"
        animate="center"
        exit="exit"
        style={{ transformStyle: "preserve-3d" }}
        transition={{ type: "spring", stiffness: 270, damping: 28, mass: 0.9 }}
        className="relative overflow-hidden"
      >
      {/* Passing Diagonal Silk Specular Sheen */}
      <motion.div
        key={`silk-sheen-${activeTool}`}
        aria-hidden="true"
        initial={{ x: `${toolSwitchDir * -125}%`, opacity: 0.6 }}
        animate={{ x: `${toolSwitchDir * 145}%`, opacity: 0 }}
        transition={{ duration: 0.58, ease: [0.22, 1, 0.36, 1] }}
        className="pointer-events-none absolute inset-y-0 left-0 w-1/2 -skew-x-12 bg-gradient-to-r from-transparent via-white/15 to-transparent z-20"
      />
      {activeTool === "emi" ? (
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            {/* EMI Inputs */}
            <div
              className={`${
                mobileStage === "params" ? "block silk-stage-enter" : "hidden lg:block"
              } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
            >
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={principal || ""}
                    onChange={(e) => setPrincipal(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {EMI_PRINCIPAL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setPrincipal(preset.value)}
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={annualRate}
                    onChange={(e) => setAnnualRate(Math.min(40, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      onClick={() => handleToggleTenureUnit("months")}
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
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      enterKeyHint="done"
                      onKeyDown={handleParamEnterKey}
                      value={monthlyPrepayment || ""}
                      placeholder="0"
                      onChange={(e) => setMonthlyPrepayment(parsePositiveNumber(e.target.value))}
                      className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      enterKeyHint="done"
                      onKeyDown={handleParamEnterKey}
                      value={annualPrepayment || ""}
                      placeholder="0"
                      onChange={(e) => setAnnualPrepayment(parsePositiveNumber(e.target.value))}
                      className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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

              <button
                type="button"
                onClick={handleCalculateMobile}
                className="lg:hidden w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
              >
                Calculate
              </button>
            </div>

            {/* EMI Results */}
            <div
              className={`${
                mobileStage === "output" || mobileStage === "left" ? "block" : "hidden lg:block"
              } lg:col-span-7 min-w-0 max-w-full space-y-5`}
            >
              <motion.div
                data-no-tab-swipe="true"
                drag={isMobileScreen && mobileStage === "output" ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.4}
                dragSnapToOrigin
                onDragEnd={handleOutputSwipe}
                className={`${
                  mobileStage === "output" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 ${
                  isMobileScreen && mobileStage === "output"
                    ? "touch-pan-y select-none cursor-grab active:cursor-grabbing"
                    : ""
                }`}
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

                {/* Mobile 4-Way Edge Hints */}
                <div className="lg:hidden pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setShowAmortization(true);
                      setMobileStage("left");
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-emerald-400"
                  >
                    ← Breakup
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("params");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-medium text-zinc-400"
                  >
                    Params
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("right");
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-amber-300"
                  >
                    Profiles →
                  </button>
                </div>
              </motion.div>

              {/* Collapsible Monthly / Yearly Amortization Schedule */}
              <div
                data-no-tab-swipe="true"
                onTouchStart={handleStageTouchStart}
                onTouchEnd={handleLeftStageTouchEnd}
                className={`${
                  mobileStage === "left" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl overflow-hidden`}
              >
                {mobileStage === "left" && (
                  <div className="lg:hidden flex items-center justify-between px-4 py-2 bg-white/[0.03] border-b border-white/[0.06] text-[11px]">
                    <span className="text-zinc-400">Swipe right to return</span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      Output →
                    </button>
                  </div>
                )}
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
                        <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">Year</th>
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
                                  <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">Yr {row.year}</td>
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
                        <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">Month</th>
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
                                  <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">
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

          <div
            data-no-tab-swipe="true"
            onTouchStart={handleStageTouchStart}
            onTouchEnd={handleRightStageTouchEnd}
            className={mobileStage === "right" ? "block silk-stage-enter space-y-2" : "hidden lg:block"}
          >
            {mobileStage === "right" && (
              <div className="lg:hidden flex items-center justify-between px-3 py-2 rounded-xl bg-white/[0.03] border border-white/[0.06] text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setMobileStage("output");
                    scrollWorkspaceTop();
                  }}
                  className="font-semibold text-emerald-400"
                >
                  ← Output
                </button>
                <span className="text-zinc-400">Swipe left to return</span>
              </div>
            )}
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
                if (isMobileScreen) {
                  setMobileStage("output");
                }
              }}
            />
          </div>
        </div>
      ) : activeTool === "sip" ? (
        /* SIP / Step-Up SIP / Lumpsum Calculator */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            {/* Investment Inputs */}
            <div
              className={`${
                mobileStage === "params" ? "block silk-stage-enter" : "hidden lg:block"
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
                      onClick={() => setInvMode(tab.id)}
                      className={`min-h-[40px] cursor-pointer rounded-lg px-2 py-1.5 text-xs font-semibold transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={activeInvAmount || ""}
                    onChange={(e) => {
                      const val = parsePositiveNumber(e.target.value);
                      if (invMode === "lumpsum") setLumpsumAmount(val);
                      else setSipMonthlyAmount(val);
                    }}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      enterKeyHint="done"
                      onKeyDown={handleParamEnterKey}
                      value={annualStepUpPct}
                      onChange={(e) => setAnnualStepUpPct(Math.min(100, parsePositiveNumber(e.target.value)))}
                      className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={expectedReturnPct}
                    onChange={(e) => setExpectedReturnPct(Math.min(40, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={horizonYears || ""}
                  onChange={(e) =>
                    setHorizonYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
                  }
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      adjustForInflation ? "bg-emerald-500" : "bg-zinc-300 dark:bg-zinc-700"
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
                      enterKeyHint="done"
                      onKeyDown={handleParamEnterKey}
                      value={inflationRatePct}
                      onChange={(e) => setInflationRatePct(Math.min(20, parsePositiveNumber(e.target.value)))}
                      className="w-20 min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 py-1.5 text-xs font-mono tabular-nums text-right text-amber-300 focus:outline-none focus:border-amber-500/50"
                    />
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={handleCalculateMobile}
                className="lg:hidden w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
              >
                Calculate
              </button>
            </div>

            {/* Investment Results & Breakdown */}
            <div
              className={`${
                mobileStage === "output" || mobileStage === "left" ? "block" : "hidden lg:block"
              } lg:col-span-7 min-w-0 max-w-full space-y-5`}
            >
              <motion.div
                data-no-tab-swipe="true"
                drag={isMobileScreen && mobileStage === "output" ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.4}
                dragSnapToOrigin
                onDragEnd={handleOutputSwipe}
                className={`${
                  mobileStage === "output" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 ${
                  isMobileScreen && mobileStage === "output"
                    ? "touch-pan-y select-none cursor-grab active:cursor-grabbing"
                    : ""
                }`}
              >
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

                {/* Mobile Edge Hints */}
                <div className="lg:hidden pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setShowProjectionTable(true);
                      setMobileStage("left");
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-emerald-400"
                  >
                    ← Projection
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("params");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-medium text-zinc-400"
                  >
                    Params
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("right");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-amber-300"
                  >
                    Compare →
                  </button>
                </div>
              </motion.div>

              {/* Year-by-Year Projection Breakdown */}
              <div
                data-no-tab-swipe="true"
                onTouchStart={handleStageTouchStart}
                onTouchEnd={handleLeftStageTouchEnd}
                className={`${
                  mobileStage === "left" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl overflow-hidden`}
              >
                {mobileStage === "left" && (
                  <div className="lg:hidden flex items-center justify-between px-4 py-2 bg-white/[0.03] border-b border-white/[0.06] text-[11px]">
                    <span className="text-zinc-400">Swipe right to return</span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      Output →
                    </button>
                  </div>
                )}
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
                        <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">Year</th>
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
                                  <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">Yr {row.year}</td>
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

              {/* Mobile Right Stage: SIP Strategy Quick Compare */}
              {mobileStage === "right" && (
                <div
                  data-no-tab-swipe="true"
                  onTouchStart={handleStageTouchStart}
                  onTouchEnd={handleRightStageTouchEnd}
                  className="lg:hidden silk-stage-enter obsidian-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      ← Output
                    </button>
                    <span className="text-zinc-400">Swipe left to return</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">SIP Strategy Quick Compare</h3>
                    <span className="text-[11px] font-mono text-zinc-400">
                      {formatINR(sipMonthlyAmount)}/mo · {horizonYears}y
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-white">Standard SIP</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          Invested {formatIndianCompact(sipCompareScenarios.standard.totalInvested)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-base font-bold font-mono tabular-nums text-white">
                          {formatIndianCompact(sipCompareScenarios.standard.maturityValue)}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          {expectedReturnPct}% p.a.
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/30 p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-emerald-400">Step-Up +10% p.a.</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          +{formatIndianCompact(Math.max(0, sipCompareScenarios.stepUp.maturityValue - sipCompareScenarios.standard.maturityValue))} extra corpus
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-base font-bold font-mono tabular-nums text-emerald-300">
                          {formatIndianCompact(sipCompareScenarios.stepUp.maturityValue)}
                        </div>
                        <div className="text-[10px] font-mono text-emerald-400/75">
                          Invested {formatIndianCompact(sipCompareScenarios.stepUp.totalInvested)}
                        </div>
                      </div>
                    </div>

                    <div className="rounded-xl bg-[#0D0D0F] border border-amber-500/25 p-3.5 flex items-center justify-between gap-3">
                      <div>
                        <div className="text-xs font-bold text-amber-300">Inflation-Adjusted Real Value</div>
                        <div className="text-[11px] text-zinc-400 mt-0.5">
                          Today&apos;s purchasing power @ {inflationRatePct}% CPI
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-base font-bold font-mono tabular-nums text-amber-300">
                          {formatIndianCompact(sipCompareScenarios.realAdj.maturityValue)}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500">
                          Real value
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeTool === "swp" ? (
        /* SWP (Systematic Withdrawal Plan) Calculator */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            <div
              className={`${
                mobileStage === "params" ? "block silk-stage-enter" : "hidden lg:block"
              } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
            >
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={swpCorpus || ""}
                    onChange={(e) => setSwpCorpus(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {SWP_CORPUS_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setSwpCorpus(preset.value)}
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={swpMonthlyWithdrawal || ""}
                    onChange={(e) => setSwpMonthlyWithdrawal(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={swpReturnPct}
                    onChange={(e) => setSwpReturnPct(Math.min(30, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                  enterKeyHint="done"
                  onKeyDown={handleParamEnterKey}
                  value={swpYears || ""}
                  onChange={(e) =>
                    setSwpYears(Math.min(50, Math.round(parsePositiveNumber(e.target.value))))
                  }
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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

              <button
                type="button"
                onClick={handleCalculateMobile}
                className="lg:hidden w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
              >
                Calculate
              </button>
            </div>

            <div
              className={`${
                mobileStage === "output" || mobileStage === "left" ? "block" : "hidden lg:block"
              } lg:col-span-7 min-w-0 max-w-full space-y-5`}
            >
              <motion.div
                data-no-tab-swipe="true"
                drag={isMobileScreen && mobileStage === "output" ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.4}
                dragSnapToOrigin
                onDragEnd={handleOutputSwipe}
                className={`${
                  mobileStage === "output" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 ${
                  isMobileScreen && mobileStage === "output"
                    ? "touch-pan-y select-none cursor-grab active:cursor-grabbing"
                    : ""
                }`}
              >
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

                {/* Mobile Edge Hints */}
                <div className="lg:hidden pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setShowSwpTable(true);
                      setMobileStage("left");
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-emerald-400"
                  >
                    ← Schedule
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("params");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-medium text-zinc-400"
                  >
                    Params
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("right");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-amber-300"
                  >
                    Stress Test →
                  </button>
                </div>
              </motion.div>

              {/* Year-by-Year Withdrawal Table */}
              <div
                data-no-tab-swipe="true"
                onTouchStart={handleStageTouchStart}
                onTouchEnd={handleLeftStageTouchEnd}
                className={`${
                  mobileStage === "left" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl overflow-hidden`}
              >
                {mobileStage === "left" && (
                  <div className="lg:hidden flex items-center justify-between px-4 py-2 bg-white/[0.03] border-b border-white/[0.06] text-[11px]">
                    <span className="text-zinc-400">Swipe right to return</span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      Output →
                    </button>
                  </div>
                )}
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
                        <div data-scroll-x="true" className="overflow-x-auto max-h-[360px] overflow-y-auto">
                          <table className="w-full text-left text-xs border-collapse">
                            <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                              <tr>
                                <th className="sticky left-0 z-30 bg-[#141418] px-4 py-2.5 font-semibold border-r border-white/[0.06] whitespace-nowrap">Year</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Opening</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Withdrawn</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Returns</th>
                                <th className="px-4 py-2.5 font-semibold text-right">Closing</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                              {swpResult.yearlySchedule.map((row) => (
                                <tr key={row.year} className="hover:bg-white/[0.02]">
                                  <td className="sticky left-0 z-10 bg-[#16161A] px-4 py-2.5 font-semibold text-zinc-200 border-r border-white/[0.06] whitespace-nowrap">Yr {row.year}</td>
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

              {/* Mobile Right Stage: SWP Runway Stress Test */}
              {mobileStage === "right" && (
                <div
                  data-no-tab-swipe="true"
                  onTouchStart={handleStageTouchStart}
                  onTouchEnd={handleRightStageTouchEnd}
                  className="lg:hidden silk-stage-enter obsidian-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      ← Output
                    </button>
                    <span className="text-zinc-400">Swipe left to return</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">SWP Runway Stress Test</h3>
                    <span className="text-[11px] font-mono text-zinc-400">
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
                        <div>
                          <div className="text-xs font-bold text-white">
                            {sc.label} · {sc.rate}% p.a.
                          </div>
                          <div className="text-[11px] text-zinc-400 mt-0.5">
                            {sc.result.isPerpetual
                              ? "Perpetual corpus runway"
                              : `${sc.result.monthsSustainable} mo (~${(sc.result.monthsSustainable / 12).toFixed(1)}y)`}
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-base font-bold font-mono tabular-nums text-emerald-300">
                            {formatIndianCompact(sc.result.finalRemainingCorpus)}
                          </div>
                          <div className="text-[10px] font-mono text-zinc-500">
                            Ending corpus
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeTool === "prepay-vs-invest" ? (
        /* Prepayment vs. Investing Comparison */
        <div className="space-y-6 w-full max-w-full min-w-0">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
            <div
              className={`${
                mobileStage === "params" ? "block silk-stage-enter" : "hidden lg:block"
              } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
            >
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={cmpExtraCash || ""}
                    onChange={(e) => setCmpExtraCash(parsePositiveNumber(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                      className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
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
                      className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={cmpHorizonValue || ""}
                    onChange={(e) => {
                      const maxVal = cmpHorizonUnit === "years" ? 40 : 480;
                      setCmpHorizonValue(Math.min(maxVal, Math.round(parsePositiveNumber(e.target.value))));
                    }}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={cmpLoanRate}
                    onChange={(e) => setCmpLoanRate(Math.min(36, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
                    enterKeyHint="done"
                    onKeyDown={handleParamEnterKey}
                    value={cmpInvestReturn}
                    onChange={(e) => setCmpInvestReturn(Math.min(36, parsePositiveNumber(e.target.value)))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={handleCalculateMobile}
                className="lg:hidden w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
              >
                Calculate
              </button>
            </div>

            <div
              className={`${
                mobileStage === "output" || mobileStage === "left" ? "block" : "hidden lg:block"
              } lg:col-span-7 min-w-0 max-w-full space-y-5`}
            >
              {/* Verdict Banner + Desktop Comparison Cards */}
              <motion.div
                data-no-tab-swipe="true"
                drag={isMobileScreen && mobileStage === "output" ? "x" : false}
                dragConstraints={{ left: 0, right: 0 }}
                dragElastic={0.4}
                dragSnapToOrigin
                onDragEnd={handleOutputSwipe}
                className={`${
                  mobileStage === "output" ? "block silk-stage-enter" : "hidden lg:block"
                } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 ${
                  isMobileScreen && mobileStage === "output"
                    ? "touch-pan-y select-none cursor-grab active:cursor-grabbing"
                    : ""
                }`}
              >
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

                {/* Mobile Edge Hints */}
                <div className="lg:hidden pt-3 border-t border-white/[0.06] flex items-center justify-between gap-2 text-[11px]">
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("left");
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-emerald-400"
                  >
                    ← Breakdown
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("params");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-medium text-zinc-400"
                  >
                    Params
                  </button>
                  <button
                    type="button"
                    onPointerDown={(e) => e.stopPropagation()}
                    onClick={() => {
                      triggerHaptic(10);
                      setMobileStage("right");
                      scrollWorkspaceTop();
                    }}
                    className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-amber-300"
                  >
                    Sensitivity →
                  </button>
                </div>
              </motion.div>

              {/* Mobile Left Stage: Strategy Breakdown Detail */}
              {mobileStage === "left" && (
                <div
                  data-no-tab-swipe="true"
                  onTouchStart={handleStageTouchStart}
                  onTouchEnd={handleLeftStageTouchEnd}
                  className="lg:hidden silk-stage-enter obsidian-card rounded-2xl p-4 space-y-4"
                >
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/[0.06]">
                    <span className="text-zinc-400">Swipe right to return</span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      Output →
                    </button>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Prepay vs. Invest Breakdown</h3>
                    <span className="text-xs font-mono tabular-nums text-zinc-400">
                      {cmpHorizonMonths} months
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-3">
                    <div className="rounded-xl bg-[#0D0D0F] border border-amber-500/25 p-3.5 space-y-1">
                      <div className="text-xs font-bold text-amber-400">
                        Prepay Loan @ {cmpLoanRate}% p.a.
                      </div>
                      <div className="text-lg font-bold font-mono tabular-nums text-white">
                        {formatINR(cmpResult.debtInterestSaved)} interest saved
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                        Effective debt relief: {formatINR(cmpResult.debtEffectiveValue)}
                      </div>
                    </div>
                    <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/25 p-3.5 space-y-1">
                      <div className="text-xs font-bold text-emerald-400">
                        Invest Extra Cash @ {cmpInvestReturn}% p.a.
                      </div>
                      <div className="text-lg font-bold font-mono tabular-nums text-white">
                        {formatINR(cmpResult.investmentNetGain)} net gain
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                        Projected maturity: {formatINR(cmpResult.investmentMaturity)}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Mobile Right Stage: Return Spread Sensitivity */}
              {mobileStage === "right" && (
                <div
                  data-no-tab-swipe="true"
                  onTouchStart={handleStageTouchStart}
                  onTouchEnd={handleRightStageTouchEnd}
                  className="lg:hidden silk-stage-enter obsidian-card rounded-2xl p-4 space-y-3"
                >
                  <div className="flex items-center justify-between text-[11px] pb-2 border-b border-white/[0.06]">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setMobileStage("output");
                        scrollWorkspaceTop();
                      }}
                      className="font-semibold text-emerald-400"
                    >
                      ← Output
                    </button>
                    <span className="text-zinc-400">Swipe left to return</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold text-white">Return Spread Sensitivity</h3>
                    <span className="text-[11px] font-mono text-zinc-400">
                      Loan @ {cmpLoanRate}% p.a.
                    </span>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5">
                    {cmpSensitivityScenarios.map((sc) => {
                      const spread = (sc.rate - cmpLoanRate).toFixed(1);
                      const winnerLabel =
                        sc.result.advantageSide === "invest"
                          ? "Invest Wins"
                          : sc.result.advantageSide === "prepay"
                          ? "Prepay Wins"
                          : "Break-Even";
                      return (
                        <div
                          key={sc.key}
                          className={`rounded-xl bg-[#0D0D0F] p-3.5 flex items-center justify-between gap-3 border ${
                            sc.result.advantageSide === "invest"
                              ? "border-emerald-500/30"
                              : sc.result.advantageSide === "prepay"
                              ? "border-amber-500/30"
                              : "border-white/[0.08]"
                          }`}
                        >
                          <div>
                            <div className="text-xs font-bold text-white">
                              {sc.label} ({sc.rate}% p.a.)
                            </div>
                            <div className="text-[11px] text-zinc-400 mt-0.5">
                              Spread: {Number(spread) >= 0 ? `+${spread}%` : `${spread}%`} vs loan
                            </div>
                          </div>
                          <div className="text-right">
                            <div
                              className={`text-xs font-bold ${
                                sc.result.advantageSide === "invest"
                                  ? "text-emerald-400"
                                  : sc.result.advantageSide === "prepay"
                                  ? "text-amber-400"
                                  : "text-zinc-300"
                              }`}
                            >
                              {winnerLabel}
                            </div>
                            <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                              +{formatIndianCompact(Math.abs(sc.result.netDifference))}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      ) : activeTool === "real-value" ? (
        <div className="space-y-3">
          <RealValueProjectorView
            mobileStage={
              isMobileScreen
                ? mobileStage === "left"
                  ? "left"
                  : mobileStage === "right"
                  ? "right"
                  : mobileStage === "output"
                  ? "output"
                  : "params"
                : "all"
            }
            onCalculate={handleCalculateMobile}
            onSwipeStage={(dir) => {
              triggerHaptic(10);
              if (dir === "left") {
                setMobileStage("left");
                scrollWorkspaceTop();
              } else if (dir === "right") {
                setMobileStage("right");
                scrollWorkspaceTop();
              } else if (dir === "output") {
                setMobileStage("output");
                scrollWorkspaceTop();
              } else if (dir === "down") {
                setMobileStage("params");
                scrollWorkspaceTop();
              } else if (dir === "up") {
                setMobileStage("slider");
              }
            }}
          />
          {isMobileScreen && mobileStage === "output" && (
            <div className="lg:hidden flex items-center justify-between gap-2 px-1 text-[11px]">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileStage("left");
                  scrollWorkspaceTop();
                }}
                className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-emerald-400"
              >
                ← Chart &amp; Table
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileStage("params");
                  scrollWorkspaceTop();
                }}
                className="min-h-[40px] rounded-lg bg-white/[0.04] px-2.5 py-1.5 font-medium text-zinc-400"
              >
                Params
              </button>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setMobileStage("right");
                  scrollWorkspaceTop();
                }}
                className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 font-semibold text-amber-300"
              >
                Cross-Asset →
              </button>
            </div>
          )}
        </div>
      ) : activeTool === "goals" ? (
        <GoalProfilesView />
      ) : activeTool === "daily-ledger" ? (
        <DailyLedgerTool autoOpenToday={dailyOpenToday} />
      ) : (
        <StrategyLedgerTool
          autoOpenAction={strategyAutoLog}
          focusTicker={strategyFocusTicker}
        />
      )}
      </motion.div>
      </AnimatePresence>
      </div>

      {/* Reorder Tools Sheet / Modal */}
      <BottomSheet
        open={reorderSheetOpen}
        onClose={() => setReorderSheetOpen(false)}
        ariaLabel="Reorder Finance Tools"
        maxWidthClass="max-w-lg"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
              Customize Suite
            </span>
            <h3 className="text-base font-bold text-white">Reorder Finance Tools</h3>
          </div>
          <button
            type="button"
            aria-label="Close reorder tools"
            onClick={() => setReorderSheetOpen(false)}
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {orderedTools.map((tab, idx) => {
            const Icon = tab.icon;
            return (
              <div
                key={tab.id}
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] px-3 py-2.5 flex items-center justify-between gap-2"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="h-6 w-6 rounded-lg bg-white/[0.05] text-[11px] font-mono tabular-nums font-bold text-zinc-400 flex items-center justify-center shrink-0">
                    {idx + 1}
                  </span>
                  <Icon className="h-4 w-4 text-emerald-400 shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{tab.label}</div>
                    <div className="text-[10px] text-zinc-500 truncate">{tab.subtitle}</div>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => pinToolToTop(idx)}
                    disabled={idx === 0}
                    aria-label={`Pin ${tab.label} to top`}
                    title="Pin to top"
                    className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/[0.08] text-zinc-300 hover:text-emerald-300 disabled:opacity-35 disabled:cursor-not-allowed transition"
                  >
                    <ArrowUpToLine className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveToolOrder(idx, -1)}
                    disabled={idx === 0}
                    aria-label={`Move ${tab.label} up`}
                    title="Move Up"
                    className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveToolOrder(idx, 1)}
                    disabled={idx === orderedTools.length - 1}
                    aria-label={`Move ${tab.label} down`}
                    title="Move Down"
                    className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={resetToolOrder}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] px-3.5 py-2 text-xs font-semibold text-zinc-200"
          >
            <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
            <span>Reset Order</span>
          </button>
          <button
            type="button"
            onClick={() => setReorderSheetOpen(false)}
            className="cursor-pointer min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2 text-xs font-bold text-black"
          >
            Done
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
