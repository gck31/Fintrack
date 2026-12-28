"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowUpDown, Calculator, ChevronRight } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { CustomPrepaymentRule, InvestmentMode } from "@/lib/calculators";
import type { FavoriteId } from "@/lib/favorites";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, SectionGuide, useSectionGuide } from "./HelpUI";
import { usePrefersReducedMotion } from "./OdometerNumber";
import { DailyLedgerTool } from "./tools/DailyLedgerTool";
import { EmiCalculatorTool } from "./tools/EmiCalculatorTool";
import { GoalProfilesView } from "./tools/GoalProfilesView";
import { PrepayVsInvestTool } from "./tools/PrepayVsInvestTool";
import { RealValueProjectorView } from "./tools/RealValueProjectorView";
import { SipCalculatorTool } from "./tools/SipCalculatorTool";
import { StrategyLedgerTool } from "./tools/StrategyLedgerTool";
import { SwpCalculatorTool } from "./tools/SwpCalculatorTool";
import { ToolReorderSheet } from "./tools/ToolReorderSheet";
import { GUIDE_BY_TOOL } from "./tools/toolGuides";
import {
  CALCULATOR_SEGMENTS,
  DEFAULT_TOOL_ORDER,
  TOOLS_ORDER_STORAGE_KEY,
  TOOLS_SESSION_KEY,
  TOOL_TABS,
  VALID_ACTIVE_TOOLS,
  VALID_MOBILE_STAGES,
  normalizeToolOrder,
  stageToViewMode,
  triggerHaptic,
  type ActiveTool,
  type MobileToolStage,
  type TenureUnit,
  type ToolTabMeta,
} from "./tools/toolRegistry";

export function FinanceToolsView() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [activeTool, setActiveTool] = useState<ActiveTool>("emi");
  const [mobileStage, setMobileStage] = useState<MobileToolStage>("slider");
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
  const guide = useSectionGuide("tools");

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
    const mq = window.matchMedia("(max-width: 1023px)");
    const update = () => setIsMobileScreen(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const orderedTools = useMemo(
    () =>
      toolOrder
        .map((id) => TOOL_TABS.find((t) => t.id === id))
        .filter((t): t is ToolTabMeta => Boolean(t)),
    [toolOrder]
  );

  const segments = CALCULATOR_SEGMENTS[activeTool] ?? null;

  useEffect(() => {
    const idx = orderedTools.findIndex((t) => t.id === activeTool);
    if (idx >= 0) prevToolIndexRef.current = idx;
  }, [activeTool, orderedTools]);

  const persistToolOrder = useCallback((nextOrder: ActiveTool[]) => {
    const normalized = normalizeToolOrder(nextOrder);
    setToolOrder(normalized);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(TOOLS_ORDER_STORAGE_KEY, JSON.stringify(normalized));
      } catch {
        // Ignore storage quota errors
      }
    }
  }, []);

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
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(TOOLS_ORDER_STORAGE_KEY);
      } catch {
        // Ignore storage errors
      }
    }
  };

  const scrollWorkspaceTop = useCallback(() => {
    setTimeout(() => {
      workspaceTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 30);
  }, []);

  useBackLayer(
    isMobileScreen && mobileStage !== "slider",
    () => {
      if (segments && (mobileStage === "left" || mobileStage === "right")) {
        setMobileStage("output");
      } else if (segments && mobileStage === "output") {
        setMobileStage("params");
      } else {
        setMobileStage("slider");
      }
    },
    `finance-tools-stage:${activeTool}:${mobileStage}`,
    10
  );

  // Hydrate persisted state + query parameters
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedOrderRaw = window.localStorage.getItem(TOOLS_ORDER_STORAGE_KEY);
      if (savedOrderRaw) {
        setToolOrder(normalizeToolOrder(JSON.parse(savedOrderRaw)));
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
        if (s.cmpHorizonUnit === "years" || s.cmpHorizonUnit === "months") {
          setCmpHorizonUnit(s.cmpHorizonUnit);
        }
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
        setActiveTool(urlTool as ActiveTool);
        setMobileStage("params");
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

  const selectActiveTool = (toolId: ActiveTool, idx: number) => {
    const prevIdx = prevToolIndexRef.current;
    setToolSwitchDir(idx >= prevIdx ? 1 : -1);
    prevToolIndexRef.current = idx;
    setActiveTool(toolId);
  };

  const openToolFromIndex = (toolId: ActiveTool, idx: number) => {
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

  const handleToggleTenureUnit = (nextUnit: TenureUnit) => {
    if (nextUnit === tenureUnit) return;
    if (nextUnit === "months") {
      setTenureValue(Math.max(1, Math.round(tenureValue * 12)));
    } else {
      setTenureValue(Math.max(1, Math.round(tenureValue / 12)));
    }
    setTenureUnit(nextUnit);
  };

  const handleToggleCmpHorizonUnit = (nextUnit: TenureUnit) => {
    if (nextUnit === cmpHorizonUnit) return;
    if (nextUnit === "months") {
      setCmpHorizonValue(Math.max(1, Math.round(cmpHorizonValue * 12)));
    } else {
      setCmpHorizonValue(Math.max(1, Math.round(cmpHorizonValue / 12)));
    }
    setCmpHorizonUnit(nextUnit);
  };

  const activeGuide = GUIDE_BY_TOOL[activeTool];
  const activeTabMeta = orderedTools.find((t) => t.id === activeTool) ?? orderedTools[0];
  const ActiveTabIcon = activeTabMeta.icon;
  const viewMode = stageToViewMode(mobileStage, isMobileScreen);

  const selectedSegmentId =
    segments && segments.some((s) => s.id === mobileStage)
      ? (mobileStage as Exclude<MobileToolStage, "slider">)
      : "params";

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Unified Header */}
      <div className="flex flex-col gap-2.5 sm:gap-3">
        {/* Desktop Header */}
        <div className="hidden lg:flex items-center justify-between gap-2.5">
          <div className="min-w-0">
            <h1 className="text-3xl font-bold tracking-tight text-white flex items-center gap-2">
              <Calculator className="h-6 w-6 text-emerald-400 shrink-0" />
              <span>Finance Tools</span>
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Loans, wealth compounding, withdrawals, inflation impact, and goal tracking.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <FavoriteStarButton id={activeTool as FavoriteId} label={activeTabMeta.label} />
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setReorderSheetOpen(true);
              }}
              aria-label="Reorder tools"
              className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition"
            >
              <ArrowUpDown className="h-3.5 w-3.5 text-emerald-400" />
              <span>Reorder</span>
            </button>
            <GuideToggleButton open={guide.open} onClick={guide.toggle} />
          </div>
        </div>

        {/* Mobile Header: Tool Index vs Focused Tool Workspace */}
        {mobileStage === "slider" ? (
          <div className="lg:hidden flex items-center justify-between gap-2">
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2 min-w-0">
              <Calculator className="h-5 w-5 text-emerald-400 shrink-0" />
              <span className="truncate">Finance Tools</span>
            </h1>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setReorderSheetOpen(true);
                }}
                aria-label="Reorder tools"
                className="cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] px-2.5 text-xs font-semibold text-zinc-200 active:scale-95 transition"
              >
                <ArrowUpDown className="h-4 w-4 text-emerald-400" />
                <span className="sr-only sm:not-sr-only">Reorder</span>
              </button>
              <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
            </div>
          </div>
        ) : (
          <div
            ref={workspaceTopRef}
            className="lg:hidden flex items-center justify-between gap-2 scroll-mt-16"
          >
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setMobileStage("slider");
              }}
              className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-[#16161A] border border-white/[0.09] px-3 text-xs font-semibold text-zinc-200 active:scale-95 shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-emerald-400" />
              <span>Tools</span>
            </button>

            <div className="flex items-center gap-1.5 min-w-0 flex-1 justify-center">
              <ActiveTabIcon className="h-4 w-4 text-emerald-400 shrink-0" />
              <span className="text-sm font-bold text-white truncate">{activeTabMeta.label}</span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <FavoriteStarButton id={activeTool as FavoriteId} label={activeTabMeta.label} />
              <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
            </div>
          </div>
        )}

        <SectionGuide
          open={guide.open}
          onDismiss={guide.dismiss}
          heading={activeGuide.heading}
          items={activeGuide.items}
        />

        {/* Mobile Segmented View Bar (Calculators only, single calm strip) */}
        {mobileStage !== "slider" && segments && (
          <div
            role="tablist"
            aria-label={`${activeTabMeta.label} view`}
            className={`lg:hidden grid gap-1 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1 ${
              segments.length === 3 ? "grid-cols-3" : "grid-cols-4"
            }`}
          >
            {segments.map((seg) => {
              const active = selectedSegmentId === seg.id;
              return (
                <button
                  key={seg.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => {
                    triggerHaptic(10);
                    if (activeTool === "emi" && seg.id === "left") setShowAmortization(true);
                    if (activeTool === "sip" && seg.id === "left") setShowProjectionTable(true);
                    if (activeTool === "swp" && seg.id === "left") setShowSwpTable(true);
                    setMobileStage(seg.id);
                    scrollWorkspaceTop();
                  }}
                  className={`relative min-h-[40px] cursor-pointer rounded-xl px-1.5 text-[11px] font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                    active ? "text-black" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="calc-stage-pill"
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 420, damping: 32 }
                      }
                      className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
                    />
                  )}
                  <span className="relative z-10">{seg.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Mobile (< 1024px) Calm 2-Column Tool Index */}
        {mobileStage === "slider" && (
          <div className="lg:hidden grid grid-cols-2 gap-3 pb-4">
            {orderedTools.map((tab, idx) => {
              const Icon = tab.icon;
              const isLastActive = tab.id === activeTool;
              return (
                <div
                  key={tab.id}
                  onClick={() => openToolFromIndex(tab.id, idx)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      openToolFromIndex(tab.id, idx);
                    }
                  }}
                  className={`cursor-pointer obsidian-card rounded-2xl p-3.5 min-h-[128px] flex flex-col justify-between gap-2 min-w-0 transition active:scale-[0.98] ${
                    isLastActive ? "border-emerald-500/40" : ""
                  }`}
                >
                  <div className="flex items-start justify-between gap-1.5">
                    <div className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center shrink-0">
                      <Icon className="h-5 w-5" />
                    </div>
                    <FavoriteStarButton id={tab.id as FavoriteId} label={tab.label} />
                  </div>

                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center justify-between gap-1">
                      <h2 className="text-xs font-bold text-white leading-tight truncate">
                        {tab.label}
                      </h2>
                      <ChevronRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug line-clamp-2">
                      {tab.subtitle}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        )}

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
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 32 }
                    }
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

      {/* Active Tool Workspace */}
      <div
        style={prefersReducedMotion ? undefined : { perspective: 1200 }}
        className={mobileStage === "slider" ? "hidden lg:block" : "block silk-stage-enter"}
      >
        <AnimatePresence mode="wait" initial={false} custom={toolSwitchDir}>
          <motion.div
            key={activeTool}
            custom={toolSwitchDir}
            variants={
              prefersReducedMotion
                ? undefined
                : {
                    enter: (d: 1 | -1) => ({
                      opacity: 0,
                      x: d * 48,
                      rotateY: d * -6,
                      scale: 0.99,
                    }),
                    center: { opacity: 1, x: 0, rotateY: 0, scale: 1 },
                    exit: (d: 1 | -1) => ({
                      opacity: 0,
                      x: d * -48,
                      rotateY: d * 6,
                      scale: 0.99,
                    }),
                  }
            }
            initial={prefersReducedMotion ? false : "enter"}
            animate={prefersReducedMotion ? undefined : "center"}
            exit={prefersReducedMotion ? undefined : "exit"}
            style={prefersReducedMotion ? undefined : { transformStyle: "preserve-3d" }}
            transition={{ type: "spring", stiffness: 280, damping: 28, mass: 0.9 }}
            className="relative"
          >
            {activeTool === "emi" ? (
              <EmiCalculatorTool
                viewMode={viewMode}
                principal={principal}
                setPrincipal={setPrincipal}
                annualRate={annualRate}
                setAnnualRate={setAnnualRate}
                tenureUnit={tenureUnit}
                tenureValue={tenureValue}
                setTenureValue={setTenureValue}
                onToggleTenureUnit={handleToggleTenureUnit}
                monthlyPrepayment={monthlyPrepayment}
                setMonthlyPrepayment={setMonthlyPrepayment}
                annualPrepayment={annualPrepayment}
                setAnnualPrepayment={setAnnualPrepayment}
                loadedCustomPrepayments={loadedCustomPrepayments}
                setLoadedCustomPrepayments={setLoadedCustomPrepayments}
                scheduleView={scheduleView}
                setScheduleView={setScheduleView}
                showAmortization={showAmortization}
                setShowAmortization={setShowAmortization}
                onCalculateMobile={handleCalculateMobile}
                onLoadProfileIntoEmi={(loaded) => {
                  setPrincipal(loaded.principal);
                  setAnnualRate(loaded.annualRate);
                  setTenureUnit("months");
                  setTenureValue(loaded.tenureMonths);
                  setScheduleView(loaded.scheduleView);
                  setLoadedCustomPrepayments(loaded.customPrepayments);
                  setShowAmortization(true);
                  if (isMobileScreen) {
                    setMobileStage("output");
                    scrollWorkspaceTop();
                  }
                }}
              />
            ) : activeTool === "sip" ? (
              <SipCalculatorTool
                viewMode={viewMode}
                invMode={invMode}
                setInvMode={setInvMode}
                sipMonthlyAmount={sipMonthlyAmount}
                setSipMonthlyAmount={setSipMonthlyAmount}
                lumpsumAmount={lumpsumAmount}
                setLumpsumAmount={setLumpsumAmount}
                annualStepUpPct={annualStepUpPct}
                setAnnualStepUpPct={setAnnualStepUpPct}
                expectedReturnPct={expectedReturnPct}
                setExpectedReturnPct={setExpectedReturnPct}
                horizonYears={horizonYears}
                setHorizonYears={setHorizonYears}
                adjustForInflation={adjustForInflation}
                setAdjustForInflation={setAdjustForInflation}
                inflationRatePct={inflationRatePct}
                setInflationRatePct={setInflationRatePct}
                showProjectionTable={showProjectionTable}
                setShowProjectionTable={setShowProjectionTable}
                onCalculateMobile={handleCalculateMobile}
              />
            ) : activeTool === "swp" ? (
              <SwpCalculatorTool
                viewMode={viewMode}
                swpCorpus={swpCorpus}
                setSwpCorpus={setSwpCorpus}
                swpMonthlyWithdrawal={swpMonthlyWithdrawal}
                setSwpMonthlyWithdrawal={setSwpMonthlyWithdrawal}
                swpReturnPct={swpReturnPct}
                setSwpReturnPct={setSwpReturnPct}
                swpYears={swpYears}
                setSwpYears={setSwpYears}
                showSwpTable={showSwpTable}
                setShowSwpTable={setShowSwpTable}
                onCalculateMobile={handleCalculateMobile}
              />
            ) : activeTool === "prepay-vs-invest" ? (
              <PrepayVsInvestTool
                viewMode={viewMode}
                cmpExtraCash={cmpExtraCash}
                setCmpExtraCash={setCmpExtraCash}
                cmpHorizonUnit={cmpHorizonUnit}
                cmpHorizonValue={cmpHorizonValue}
                setCmpHorizonValue={setCmpHorizonValue}
                onToggleCmpHorizonUnit={handleToggleCmpHorizonUnit}
                cmpLoanRate={cmpLoanRate}
                setCmpLoanRate={setCmpLoanRate}
                cmpInvestReturn={cmpInvestReturn}
                setCmpInvestReturn={setCmpInvestReturn}
                onCalculateMobile={handleCalculateMobile}
              />
            ) : activeTool === "real-value" ? (
              <RealValueProjectorView
                viewMode={viewMode}
                onViewResult={handleCalculateMobile}
              />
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

      {/* Reorder Tools Sheet */}
      <ToolReorderSheet
        open={reorderSheetOpen}
        onClose={() => setReorderSheetOpen(false)}
        orderedTools={orderedTools}
        onPinToTop={pinToolToTop}
        onMove={moveToolOrder}
        onReset={resetToolOrder}
      />
    </div>
  );
}
