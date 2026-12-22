"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useScroll, useSpring } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  BarChart3,
  Briefcase,
  CalendarClock,
  Check,
  ChevronDown,
  Coins,
  Globe,
  History,
  Layers,
  Pencil,
  Plus,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  TrendingDown,
  TrendingUp,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  db,
  deleteInvestmentStrategyLocal,
  deleteStrategyTradeLocal,
  saveInvestmentStrategyLocal,
  saveStrategyHoldingCmpLocal,
  saveStrategyHoldingsCmpBulkLocal,
  saveStrategyTradeLocal,
  type InvestmentStrategyRecord,
  type StrategyHoldingCmpRecord,
  type StrategyMarket,
  type StrategyStatus,
  type StrategyTradeAction,
  type StrategyTradeRecord,
} from "@/lib/db";
import { formatINR, nowUtcIso } from "@/lib/format";
import {
  computeCrossStrategyOverlap,
  computeReviewStatus,
  computeStrategySummary,
  fetchStrategyQuotesFromApi,
  formatQty,
  formatRelativeAge,
  formatStrategyCompact,
  formatStrategyMoney,
  inferHoldingSector,
  sortHoldings,
  type HoldingSortKey,
  type SortDirection,
  type StrategyHoldingSummary,
} from "@/lib/strategyLedger";
import { emitAmbientActivity, syncWithServer } from "@/lib/sync";
import { BottomSheet } from "../BottomSheet";
import { FinTrackSelect } from "../FinTrackSelect";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { HelpTip } from "../HelpUI";
import { LiquidPourOverlay } from "../LiquidPourOverlay";
import { OdometerNumber } from "../OdometerNumber";
import { PondRipple } from "../PondRipple";

type ViewMode = "overview" | "holdings" | "history" | "simulator";
type HoldingsTab = "strategy" | "overlap";
type DividendInputMode = "per_unit" | "total_payout";

const SECTOR_PALETTE = [
  "#10B981",
  "#38BDF8",
  "#F59E0B",
  "#A78BFA",
  "#FB7185",
  "#2DD4BF",
  "#94A3B8",
] as const;

const SESSION_STATE_KEY = "fintrack_strategy_ledger_state_v1";
const USD_INR_STORAGE_KEY = "fintrack_strategy_usdinr_v1";

const TRADE_ACTIONS: Array<{
  value: StrategyTradeAction;
  label: string;
  shortLabel: string;
  toneClass: string;
}> = [
  {
    value: "BUY",
    label: "Buy",
    shortLabel: "BUY",
    toneClass: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
  },
  {
    value: "TOP_UP",
    label: "Top Up",
    shortLabel: "TOP UP",
    toneClass: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
  },
  {
    value: "PARTIAL_EXIT",
    label: "Partial Exit",
    shortLabel: "PARTIAL",
    toneClass: "bg-amber-500/15 border-amber-500/35 text-amber-300",
  },
  {
    value: "FULL_EXIT",
    label: "Full Exit",
    shortLabel: "FULL EXIT",
    toneClass: "bg-rose-500/15 border-rose-500/35 text-rose-300",
  },
  {
    value: "DIVIDEND",
    label: "Dividend",
    shortLabel: "DIV",
    toneClass: "bg-amber-500/15 border-amber-500/35 text-amber-300",
  },
];

const SOURCE_GROUP_PRESETS = ["7 Bar", "InvestingPro"] as const;
const BROKER_PRESETS = ["Zerodha Kite", "INDmoney"] as const;
const STRATEGY_TYPE_PRESETS = ["Smallcase", "Short Term", "Long Term", "Model Portfolio"] as const;

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

function dispatchLocalChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
  }
}

function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function parsePositiveNum(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseOptionalPositive(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
}

function slugifyId(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item"
  );
}

function HoldingsPourSection({
  label,
  countText,
  children,
}: {
  label: string;
  countText: string;
  children: React.ReactNode;
}) {
  const listRef = useRef<HTMLDivElement | null>(null);
  const { scrollYProgress } = useScroll({
    target: listRef,
    offset: ["start 85%", "end 95%"],
  });
  const pourProgress = useSpring(scrollYProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  return (
    <div
      ref={listRef}
      aria-label={`${label} (${countText})`}
      className="relative overflow-hidden rounded-2xl p-2 sm:p-2.5 border border-white/[0.06] bg-[#0D0D0F]/35"
    >
      <LiquidPourOverlay progress={pourProgress} />
      <div className="relative z-10 space-y-2.5">{children}</div>
    </div>
  );
}

export function StrategyLedgerTool({
  autoOpenAction = false,
  focusTicker = null,
}: {
  autoOpenAction?: boolean;
  focusTicker?: string | null;
} = {}) {
  const [strategies, setStrategies] = useState<InvestmentStrategyRecord[]>([]);
  const [trades, setTrades] = useState<StrategyTradeRecord[]>([]);
  const [cmpRecords, setCmpRecords] = useState<StrategyHoldingCmpRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [sourceFilter, setSourceFilter] = useState<string>("All");
  const [selectedStrategyId, setSelectedStrategyId] = useState<string>("");
  const [deckDir, setDeckDir] = useState<1 | -1>(1);
  const [viewMode, setViewMode] = useState<ViewMode>("overview");
  const [holdingsTab, setHoldingsTab] = useState<HoldingsTab>("strategy");
  const [holdingSortKey, setHoldingSortKey] = useState<HoldingSortKey>("weight");
  const [holdingSortDir, setHoldingSortDir] = useState<SortDirection>("desc");
  const [overlapOnlyMulti, setOverlapOnlyMulti] = useState(false);

  const [hydrated, setHydrated] = useState(false);
  const handledIntentRef = useRef(false);
  const [usdInrRate, setUsdInrRate] = useState<number | null>(null);
  const [fetchingQuotes, setFetchingQuotes] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "emerald" | "amber" | "rose" } | null>(
    null
  );

  // Action Sheet state (Hop 2)
  const [actionSheetOpen, setActionSheetOpen] = useState(false);
  const [actionSheetFromHome, setActionSheetFromHome] = useState(false);
  const [strategyPickerOpen, setStrategyPickerOpen] = useState(false);
  const [showHoldingPicker, setShowHoldingPicker] = useState(false);
  const [tradeTargetStrategyId, setTradeTargetStrategyId] = useState<string>("");
  const [editingTrade, setEditingTrade] = useState<StrategyTradeRecord | null>(null);
  const [tradeAction, setTradeAction] = useState<StrategyTradeAction>("BUY");
  const [dividendMode, setDividendMode] = useState<DividendInputMode>("per_unit");
  const [tradeTicker, setTradeTicker] = useState("");
  const [tradeStockName, setTradeStockName] = useState("");
  const [tradeQty, setTradeQty] = useState("");
  const [tradePrice, setTradePrice] = useState("");
  const [tradeFxInr, setTradeFxInr] = useState("");
  const [tradeDate, setTradeDate] = useState(todayDateStr);
  const [tradeNote, setTradeNote] = useState("");

  // Inline Manual CMP edit state (Hop 3)
  const [editingCmpTicker, setEditingCmpTicker] = useState<string | null>(null);
  const [cmpDraft, setCmpDraft] = useState("");

  // Trade delete 2-tap confirmation
  const [confirmDeleteTradeId, setConfirmDeleteTradeId] = useState<string | null>(null);
  const confirmDeleteTradeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
    };
  }, []);

  // Add / Edit Strategy Modal state
  const [strategyModalOpen, setStrategyModalOpen] = useState(false);
  const [editingStrategy, setEditingStrategy] = useState<InvestmentStrategyRecord | null>(null);
  const [stratName, setStratName] = useState("");
  const [stratSourceGroup, setStratSourceGroup] = useState("7 Bar");
  const [stratBroker, setStratBroker] = useState("Zerodha Kite");
  const [stratMarket, setStratMarket] = useState<StrategyMarket>("IN");
  const [stratCurrency, setStratCurrency] = useState("INR");
  const [stratType, setStratType] = useState("Short Term");
  const [stratBudget, setStratBudget] = useState("");
  const [stratPerStock, setStratPerStock] = useState("");
  const [stratReviewEnd, setStratReviewEnd] = useState("");
  const [stratStatus, setStratStatus] = useState<StrategyStatus>("active");
  const [confirmDeleteStrategy, setConfirmDeleteStrategy] = useState(false);

  // Strategy Performance & "What-If" Simulator state
  const [simCapital, setSimCapital] = useState(100000);
  const [simReturnPct, setSimReturnPct] = useState(12);
  const [simYears, setSimYears] = useState<1 | 3 | 5>(1);
  const simInitStrategyRef = useRef<string>("");
  const [activeSlider, setActiveSlider] = useState<"capital" | "return" | null>(null);

  // Flashlight Spotlight & Book Flip direction state
  const [spotlightTicker, setSpotlightTicker] = useState<string | null>(
    focusTicker ? focusTicker.trim().toUpperCase() : null
  );
  const [spotlightSector, setSpotlightSector] = useState<string | null>(null);
  const prevViewModeRef = useRef<ViewMode>("overview");

  // Gesture refs
  const heroTouchRef = useRef<{
    x: number;
    y: number;
    startScrollY: number;
    ignore: boolean;
  } | null>(null);
  const heroTapRef = useRef<{ time: number; x: number; y: number } | null>(null);
  const subViewTouchRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
    blockedX: boolean;
    ignore: boolean;
  } | null>(null);
  const actionSheetTouchRef = useRef<{ startX: number; startY: number; startedAtTop: boolean }>({
    startX: 0,
    startY: 0,
    startedAtTop: false,
  });

  const showToast = useCallback(
    (text: string, tone: "emerald" | "amber" | "rose" = "emerald") => {
      setToast({ text, tone });
      setTimeout(() => setToast((cur) => (cur?.text === text ? null : cur)), 3200);
    },
    []
  );

  const loadData = useCallback(async () => {
    try {
      const [strats, trds, cmps] = await Promise.all([
        db.investment_strategies.where("is_deleted").equals(0).sortBy("sort_order"),
        db.strategy_trades.where("is_deleted").equals(0).toArray(),
        db.strategy_holdings_cmp.where("is_deleted").equals(0).toArray(),
      ]);
      setStrategies(strats);
      setTrades(trds);
      setCmpRecords(cmps);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
    const handler = () => void loadData();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
    };
  }, [loadData]);

  // Hydrate persisted state cleanly after mount
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const savedState = window.sessionStorage.getItem(SESSION_STATE_KEY);
      if (savedState) {
        const parsed = JSON.parse(savedState) as Record<string, unknown>;
        if (typeof parsed.sourceFilter === "string") setSourceFilter(parsed.sourceFilter);
        if (typeof parsed.selectedStrategyId === "string") {
          setSelectedStrategyId(parsed.selectedStrategyId);
        }
        if (
          parsed.viewMode === "overview" ||
          parsed.viewMode === "holdings" ||
          parsed.viewMode === "history" ||
          parsed.viewMode === "simulator"
        ) {
          setViewMode(parsed.viewMode);
        }
      }
      const savedFx = window.localStorage.getItem(USD_INR_STORAGE_KEY);
      if (savedFx) {
        const parsedFx = Number(savedFx);
        if (Number.isFinite(parsedFx) && parsedFx > 0) setUsdInrRate(parsedFx);
      }
    } catch {
      // Ignore storage access errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        SESSION_STATE_KEY,
        JSON.stringify({ sourceFilter, selectedStrategyId, viewMode })
      );
    } catch {
      // Ignore quota errors
    }
  }, [hydrated, sourceFilter, selectedStrategyId, viewMode]);

  useEffect(() => {
    prevViewModeRef.current = viewMode;
  }, [viewMode]);

  useEffect(() => {
    setSpotlightSector(null);
  }, [selectedStrategyId]);

  // Register Strategy Ledger layers on the global priority-aware LIFO back-stack
  // (priorities above FinanceToolsView mobile stage = 10, below FinTrackSelect / HelpTip = 40)
  useBackLayer(
    viewMode !== "overview",
    () => {
      if (viewMode === "history" || viewMode === "simulator") {
        setViewMode("holdings");
      } else if (viewMode === "holdings") {
        setViewMode("overview");
      }
    },
    `strategy-view:${viewMode}`,
    20
  );
  useBackLayer(editingCmpTicker !== null, () => setEditingCmpTicker(null), "strategy-cmp-edit", 25);
  useBackLayer(strategyModalOpen, () => setStrategyModalOpen(false), "strategy-modal", 30);
  useBackLayer(actionSheetOpen, () => setActionSheetOpen(false), "strategy-action-sheet", 30);
  useBackLayer(
    actionSheetOpen && strategyPickerOpen,
    () => setStrategyPickerOpen(false),
    "strategy-picker",
    35
  );

  const sourceGroups = useMemo(() => {
    const base = new Set<string>(["All", "7 Bar", "InvestingPro"]);
    for (const s of strategies) {
      if (s.source_group) base.add(s.source_group);
    }
    return Array.from(base);
  }, [strategies]);

  const filteredStrategies = useMemo(() => {
    if (sourceFilter === "All") return strategies;
    return strategies.filter((s) => s.source_group === sourceFilter);
  }, [strategies, sourceFilter]);

  useEffect(() => {
    if (filteredStrategies.length === 0) return;
    if (!filteredStrategies.some((s) => s.id === selectedStrategyId)) {
      setSelectedStrategyId(filteredStrategies[0].id);
    }
  }, [filteredStrategies, selectedStrategyId]);

  useEffect(() => {
    if (loading || handledIntentRef.current || strategies.length === 0) return;
    if (!autoOpenAction && !focusTicker) return;
    handledIntentRef.current = true;

    if (focusTicker) {
      const targetSym = focusTicker.trim().toUpperCase();
      const matched = strategies.find((s) => {
        const sum = computeStrategySummary(s, trades, cmpRecords);
        return sum.holdings.some((h) => h.ticker === targetSym);
      });
      if (matched) {
        setSourceFilter("All");
        setSelectedStrategyId(matched.id);
        setHoldingsTab("strategy");
        setViewMode("holdings");
      }
    }

    if (autoOpenAction) {
      setTimeout(() => {
        setEditingTrade(null);
        setActionSheetFromHome(true);
        setTradeAction("BUY");
        setDividendMode("per_unit");
        setTradeTicker("");
        setTradeStockName("");
        setTradeQty("");
        setTradePrice("");
        setTradeFxInr("");
        setTradeDate(todayDateStr());
        setTradeNote("");
        setTradeTargetStrategyId("__manual__");
        setStrategyPickerOpen(false);
        setShowHoldingPicker(false);
        setActionSheetOpen(true);
      }, 60);
    }
  }, [loading, strategies, trades, cmpRecords, autoOpenAction, focusTicker]);

  const summariesById = useMemo(() => {
    const map = new Map<string, ReturnType<typeof computeStrategySummary>>();
    for (const s of strategies) {
      map.set(s.id, computeStrategySummary(s, trades, cmpRecords));
    }
    return map;
  }, [strategies, trades, cmpRecords]);

  const activeIndex = useMemo(() => {
    const idx = filteredStrategies.findIndex((s) => s.id === selectedStrategyId);
    return idx >= 0 ? idx : 0;
  }, [filteredStrategies, selectedStrategyId]);

  const activeStrategy = filteredStrategies[activeIndex] ?? null;
  const activeSummary = activeStrategy ? summariesById.get(activeStrategy.id) ?? null : null;

  const allSummaries = useMemo(
    () =>
      strategies
        .map((s) => summariesById.get(s.id))
        .filter((x): x is NonNullable<typeof x> => Boolean(x)),
    [strategies, summariesById]
  );

  const overlapItems = useMemo(() => {
    const all = computeCrossStrategyOverlap(allSummaries);
    return overlapOnlyMulti ? all.filter((i) => i.strategyCount >= 2) : all;
  }, [allSummaries, overlapOnlyMulti]);

  const sortedStrategyHoldings = useMemo(() => {
    if (!activeSummary) return [];
    return sortHoldings(activeSummary.holdings, holdingSortKey, holdingSortDir);
  }, [activeSummary, holdingSortKey, holdingSortDir]);

  const simulatorChartsData = useMemo(() => {
    if (!activeSummary) {
      return {
        sectors: [] as Array<{ label: string; value: number; pct: number; color: string }>,
        totalValue: 0,
        topWeights: [] as StrategyHoldingSummary[],
        divergingPnl: [] as StrategyHoldingSummary[],
        maxAbsPnl: 1,
      };
    }
    const holdings = activeSummary.holdings;
    const totalValue = holdings.reduce((acc, h) => acc + Math.max(0, h.marketValue), 0);

    const sectorTotals = new Map<string, number>();
    for (const h of holdings) {
      const sec = inferHoldingSector(h);
      sectorTotals.set(sec, (sectorTotals.get(sec) ?? 0) + Math.max(0, h.marketValue));
    }
    const sortedSectors = Array.from(sectorTotals.entries())
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    const groupedSectors: Array<{ label: string; value: number }> =
      sortedSectors.length <= 6
        ? sortedSectors
        : [
            ...sortedSectors.slice(0, 5),
            {
              label: "Other",
              value: sortedSectors.slice(5).reduce((s, item) => s + item.value, 0),
            },
          ];

    const sectors = groupedSectors.map((item, idx) => ({
      label: item.label,
      value: Math.round(item.value * 100) / 100,
      pct: totalValue > 0 ? Math.round((item.value / totalValue) * 1000) / 10 : 0,
      color: SECTOR_PALETTE[idx % SECTOR_PALETTE.length],
    }));

    const topWeights = holdings
      .slice()
      .sort((a, b) => b.portfolioSharePct - a.portfolioSharePct || b.marketValue - a.marketValue)
      .slice(0, 8);

    const byPnlDesc = holdings.slice().sort((a, b) => b.unrealizedPnl - a.unrealizedPnl);
    const divergingPnl =
      byPnlDesc.length <= 10
        ? byPnlDesc
        : [...byPnlDesc.slice(0, 5), ...byPnlDesc.slice(-5)];
    const maxAbsPnl = Math.max(
      1,
      ...divergingPnl.map((h) => Math.abs(h.unrealizedPnl))
    );

    return {
      sectors,
      totalValue,
      topWeights,
      divergingPnl,
      maxAbsPnl,
    };
  }, [activeSummary]);

  const effectiveUsdInr = useMemo(() => {
    if (usdInrRate && usdInrRate > 0) return usdInrRate;
    return activeSummary?.latestFxRateInr ?? null;
  }, [usdInrRate, activeSummary]);

  const simBounds = useMemo(() => {
    const isUs = activeStrategy?.market === "US";
    return {
      isUs,
      min: isUs ? 500 : 10000,
      max: isUs ? 25000 : 1000000,
      step: isUs ? 250 : 5000,
      fallbackCap: isUs ? 2000 : 100000,
    };
  }, [activeStrategy?.market]);

  useEffect(() => {
    if (!activeStrategy || !activeSummary) return;
    if (simInitStrategyRef.current === activeStrategy.id) return;
    simInitStrategyRef.current = activeStrategy.id;

    const rawBase =
      activeSummary.activeCostBasis > 0
        ? activeSummary.activeCostBasis
        : activeStrategy.target_budget || simBounds.fallbackCap;
    const snappedCap = Math.min(
      simBounds.max,
      Math.max(simBounds.min, Math.round(rawBase / simBounds.step) * simBounds.step)
    );
    setSimCapital(snappedCap);

    const hasActualReturn = Math.abs(activeSummary.returnPct) >= 0.1;
    const defaultRet = hasActualReturn
      ? Math.min(60, Math.max(-30, Math.round(activeSummary.returnPct * 2) / 2))
      : 12;
    setSimReturnPct(defaultRet);
    setSimYears(1);
  }, [activeStrategy, activeSummary, simBounds]);

  const simProjection = useMemo(() => {
    const rate = simReturnPct / 100;
    const points: Array<{ year: number; label: string; value: number; capital: number }> = [];
    const steps = 4;
    for (let i = 0; i <= steps; i += 1) {
      const yr = (simYears * i) / steps;
      const val = simCapital * Math.pow(Math.max(0.05, 1 + rate), yr);
      points.push({
        year: yr,
        label: i === 0 ? "Now" : `${Number(yr.toFixed(1))}Y`,
        value: Math.round(val * 100) / 100,
        capital: simCapital,
      });
    }
    const projectedTotal = points[points.length - 1]?.value ?? simCapital;
    const projectedProfit = projectedTotal - simCapital;
    const perStock = activeStrategy?.per_stock_allocation;
    const estimatedSlots =
      perStock && perStock > 0 ? Math.floor(simCapital / perStock) : null;

    return {
      points,
      projectedTotal,
      projectedProfit,
      estimatedSlots,
    };
  }, [simCapital, simReturnPct, simYears, activeStrategy?.per_stock_allocation]);

  const stepDeck = (dir: 1 | -1) => {
    if (filteredStrategies.length <= 1) return;
    triggerHaptic(10);
    setDeckDir(dir);
    const nextIdx = (activeIndex + dir + filteredStrategies.length) % filteredStrategies.length;
    setSelectedStrategyId(filteredStrategies[nextIdx].id);
    setEditingCmpTicker(null);
    if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
    setConfirmDeleteTradeId(null);
  };

  const selectStrategyDirect = (id: string, idx: number) => {
    if (id === selectedStrategyId) return;
    triggerHaptic(10);
    setDeckDir(idx >= activeIndex ? 1 : -1);
    setSelectedStrategyId(id);
    setEditingCmpTicker(null);
    if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
    setConfirmDeleteTradeId(null);
  };

  // Fetch Auto-CMP quotes for open holdings in active strategy
  const handleFetchCmps = async (force = false) => {
    if (!activeStrategy || !activeSummary || fetchingQuotes) return;
    if (activeSummary.holdings.length === 0) {
      showToast("Log at least one open holding first", "amber");
      return;
    }

    triggerHaptic(10);
    setFetchingQuotes(true);
    let cmpActivityStatus: "done" | "error" = "error";
    let cmpUpdatedCount = 0;
    emitAmbientActivity({ source: "cmp-refresh", status: "start", manual: true });
    try {
      const market: "IN" | "US" = activeStrategy.market === "US" ? "US" : "IN";
      const items = activeSummary.holdings.map((h) => ({
        ticker: h.ticker,
        market,
      }));
      const res = await fetchStrategyQuotesFromApi(items, force);

      if (res.usd_inr?.price && res.usd_inr.price > 0) {
        setUsdInrRate(res.usd_inr.price);
        if (typeof window !== "undefined") {
          window.localStorage.setItem(USD_INR_STORAGE_KEY, String(res.usd_inr.price));
        }
      }

      const toSave: StrategyHoldingCmpRecord[] = [];
      let updatedCount = 0;
      let cachedCount = 0;
      let failedCount = 0;
      const ts = nowUtcIso();

      const existingByTicker = new Map<string, StrategyHoldingCmpRecord>();
      for (const rec of cmpRecords) {
        if (rec.strategy_id === activeStrategy.id && rec.is_deleted === 0) {
          existingByTicker.set(rec.ticker.trim().toUpperCase(), rec);
        }
      }

      for (const q of res.quotes) {
        if (q.price !== null && q.price > 0) {
          if (q.cached) cachedCount += 1;
          updatedCount += 1;
          const existing = existingByTicker.get(q.symbol.trim().toUpperCase());
          const nextSector =
            q.sector && q.sector.trim() ? q.sector.trim() : existing?.sector || "";
          toSave.push({
            id: `cmp-${activeStrategy.id}-${q.symbol}`,
            strategy_id: activeStrategy.id,
            ticker: q.symbol,
            market,
            currency: activeStrategy.currency,
            cmp: q.price,
            sector: nextSector,
            price_source: q.source || "yfinance",
            price_updated_at: q.fetched_at || ts,
            updated_at: ts,
            is_deleted: 0,
          });
        } else {
          failedCount += 1;
        }
      }

      if (toSave.length > 0) {
        await saveStrategyHoldingsCmpBulkLocal(toSave);
        dispatchLocalChange();
        await loadData();
        if (typeof navigator !== "undefined" && navigator.onLine) {
          syncWithServer(false).catch(() => {});
        }
      }

      cmpUpdatedCount = updatedCount;
      cmpActivityStatus = "done";

      const viaSuffix = res.via === "direct" ? " (Direct)" : "";
      if (updatedCount > 0 && failedCount === 0) {
        showToast(
          cachedCount === updatedCount
            ? `Loaded ${updatedCount} cached CMP${updatedCount === 1 ? "" : "s"}`
            : `Updated ${updatedCount} CMP${updatedCount === 1 ? "" : "s"}${viaSuffix}`,
          "emerald"
        );
      } else if (updatedCount > 0) {
        showToast(
          `Updated ${updatedCount}${viaSuffix} · ${failedCount} unavailable (kept saved)`,
          "amber"
        );
      } else {
        showToast("Live quotes unavailable · edit CMP manually or check network", "amber");
      }
    } catch {
      showToast("Live quotes unreachable · using saved CMPs offline", "amber");
    } finally {
      emitAmbientActivity({
        source: "cmp-refresh",
        status: cmpActivityStatus,
        count: cmpUpdatedCount,
        manual: true,
      });
      setFetchingQuotes(false);
    }
  };

  // Open Fast EOD Action Sheet (Hop 2)
  const openActionSheet = (prefill?: {
    ticker?: string;
    stockName?: string;
    action?: StrategyTradeAction;
    tradeToEdit?: StrategyTradeRecord;
  }) => {
    if (!activeStrategy) return;
    triggerHaptic(10);
    setActionSheetFromHome(false);
    if (prefill?.tradeToEdit) {
      const tr = prefill.tradeToEdit;
      setEditingTrade(tr);
      setTradeTargetStrategyId(tr.strategy_id);
      const act = (tr.action as StrategyTradeAction) || "BUY";
      setTradeAction(act);
      setDividendMode(act === "DIVIDEND" && tr.quantity === 1 ? "total_payout" : "per_unit");
      setTradeTicker(tr.ticker);
      setTradeStockName(tr.stock_name || "");
      setTradeQty(String(tr.quantity));
      setTradePrice(String(tr.price));
      setTradeFxInr(tr.fx_rate_inr ? String(tr.fx_rate_inr) : "");
      setTradeDate(tr.trade_date || todayDateStr());
      setTradeNote(tr.note || "");
    } else {
      setEditingTrade(null);
      setTradeTargetStrategyId(activeStrategy.id);
      const nextAction = prefill?.action ?? "BUY";
      setTradeAction(nextAction);
      setTradeTicker(prefill?.ticker ?? "");
      setTradeStockName(prefill?.stockName ?? "");
      const existingHolding = prefill?.ticker
        ? activeSummary?.holdings.find((h) => h.ticker === prefill.ticker)
        : undefined;
      if (nextAction === "FULL_EXIT" && existingHolding) {
        setTradeQty(formatQty(existingHolding.quantity));
      } else if (nextAction === "DIVIDEND") {
        if (existingHolding) {
          setDividendMode("per_unit");
          setTradeQty(formatQty(existingHolding.quantity));
        } else {
          setDividendMode("per_unit");
          setTradeQty("1");
        }
      } else {
        setDividendMode("per_unit");
        setTradeQty("");
      }
      setTradePrice("");
      setTradeFxInr(
        activeStrategy.market === "US" && effectiveUsdInr ? String(effectiveUsdInr) : ""
      );
      setTradeDate(todayDateStr());
      setTradeNote("");
    }
    setStrategyPickerOpen(false);
    setShowHoldingPicker(false);
    setActionSheetOpen(true);
  };

  const handleSelectActionType = (nextAction: StrategyTradeAction) => {
    triggerHaptic(10);
    setTradeAction(nextAction);
    const cleanedTicker = tradeTicker.trim().toUpperCase();
    const matchedEntries = cleanedTicker
      ? allSummaries
          .map((sum) => {
            const h = sum.holdings.find((x) => x.ticker === cleanedTicker);
            return h ? { strategy: sum.strategy, holding: h } : null;
          })
          .filter((x): x is NonNullable<typeof x> => Boolean(x))
      : [];

    let matchedHolding: StrategyHoldingSummary | undefined;
    if (matchedEntries.length === 1) {
      matchedHolding = matchedEntries[0].holding;
      if (nextAction !== "BUY") {
        setTradeTargetStrategyId(matchedEntries[0].strategy.id);
      }
    } else if (matchedEntries.length > 1) {
      const existingChoice = matchedEntries.find((m) => m.strategy.id === tradeTargetStrategyId);
      matchedHolding = existingChoice?.holding;
      if (!existingChoice && nextAction !== "BUY") {
        setTradeTargetStrategyId("");
      }
    } else {
      matchedHolding = activeSummary?.holdings.find((h) => h.ticker === cleanedTicker);
    }

    if (nextAction === "BUY" && !tradeTargetStrategyId) {
      const defaultId =
        actionSheetFromHome || activeStrategy?.id === manualDefaultStrategy?.id
          ? "__manual__"
          : activeStrategy?.id || "__manual__";
      setTradeTargetStrategyId(defaultId);
    }

    if (nextAction === "FULL_EXIT" && matchedHolding) {
      setTradeQty(formatQty(matchedHolding.quantity));
    } else if (nextAction === "DIVIDEND") {
      if (matchedHolding && dividendMode === "per_unit") {
        setTradeQty(formatQty(matchedHolding.quantity));
      } else if (!tradeQty.trim() || dividendMode === "total_payout") {
        setTradeQty("1");
      }
    }
  };

  const handlePickHoldingChip = (holding: StrategyHoldingSummary) => {
    triggerHaptic(10);
    setTradeTicker(holding.ticker);
    if (holding.stockName) setTradeStockName(holding.stockName);

    const matchedEntries = allSummaries
      .map((sum) => {
        const h = sum.holdings.find((x) => x.ticker === holding.ticker);
        return h ? { strategy: sum.strategy, holding: h } : null;
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    let effectiveHolding = holding;
    if (tradeAction !== "BUY") {
      if (matchedEntries.length === 1) {
        setTradeTargetStrategyId(matchedEntries[0].strategy.id);
        effectiveHolding = matchedEntries[0].holding;
      } else if (matchedEntries.length > 1) {
        const currentMatch = matchedEntries.find((m) => m.strategy.id === tradeTargetStrategyId);
        if (currentMatch) {
          effectiveHolding = currentMatch.holding;
        } else {
          setTradeTargetStrategyId("");
        }
      }
    }

    if (tradeAction === "FULL_EXIT") {
      setTradeQty(formatQty(effectiveHolding.quantity));
    } else if (tradeAction === "DIVIDEND") {
      setTradeQty(dividendMode === "per_unit" ? formatQty(effectiveHolding.quantity) : "1");
    }
    if (tradeAction !== "DIVIDEND" && !tradePrice.trim() && effectiveHolding.cmp) {
      setTradePrice(String(effectiveHolding.cmp));
    }
    setShowHoldingPicker(false);
  };

  const handleSelectDividendMode = (mode: DividendInputMode) => {
    triggerHaptic(10);
    setDividendMode(mode);
    if (mode === "per_unit") {
      if (selectedHoldingForSheet) {
        setTradeQty(formatQty(selectedHoldingForSheet.quantity));
      }
    } else {
      setTradeQty("1");
    }
  };

  const handleSaveTrade = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTicker = tradeTicker.trim().toUpperCase();
    if (!cleanedTicker) return;
    if (sheetStrategyState.needsUserPick) {
      showToast("Select which strategy to log this action under", "amber");
      return;
    }

    const qtyVal = parsePositiveNum(tradeQty);
    const priceVal = parsePositiveNum(tradePrice);
    const effectiveQty = tradeAction === "DIVIDEND" && qtyVal <= 0 ? 1 : qtyVal;
    if (effectiveQty <= 0 || priceVal < 0) return;

    const ts = nowUtcIso();
    let targetStrategy = sheetStrategyState.resolvedStrategy;

    // If user selected Manual Bucket and no Manual strategy exists yet, auto-create it
    if (!targetStrategy && (tradeTargetStrategyId === "__manual__" || tradeAction === "BUY")) {
      const manualRec: InvestmentStrategyRecord = {
        id: "strat-manual-in",
        name: "Manual Hold - India",
        source_group: "Manual",
        broker: "Zerodha Kite",
        market: "IN",
        currency: "INR",
        strategy_type: "Long Term",
        target_budget: null,
        per_stock_allocation: null,
        review_end_date: null,
        status: "active",
        sort_order: strategies.length,
        created_at: ts,
        updated_at: ts,
        is_deleted: 0,
      };
      await saveInvestmentStrategyLocal(manualRec);
      targetStrategy = manualRec;
    }

    if (!targetStrategy) return;

    const fxVal = targetStrategy.market === "US" ? parseOptionalPositive(tradeFxInr) : null;

    const record: StrategyTradeRecord = editingTrade
      ? {
          ...editingTrade,
          strategy_id: targetStrategy.id,
          ticker: cleanedTicker,
          stock_name: tradeStockName.trim(),
          action: tradeAction,
          quantity: effectiveQty,
          price: priceVal,
          fx_rate_inr: fxVal,
          trade_date: tradeDate || todayDateStr(),
          note: tradeNote.trim(),
          updated_at: ts,
          is_deleted: 0,
        }
      : {
          id: `st-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
          strategy_id: targetStrategy.id,
          ticker: cleanedTicker,
          stock_name: tradeStockName.trim(),
          action: tradeAction,
          quantity: effectiveQty,
          price: priceVal,
          fx_rate_inr: fxVal,
          trade_date: tradeDate || todayDateStr(),
          note: tradeNote.trim(),
          updated_at: ts,
          is_deleted: 0,
        };

    await saveStrategyTradeLocal(record);
    triggerHaptic(10);
    setActionSheetOpen(false);
    setActionSheetFromHome(false);
    setEditingTrade(null);
    dispatchLocalChange();
    await loadData();
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
    showToast(
      `${editingTrade ? "Updated" : "Logged"} ${tradeAction.replace("_", " ")} ${cleanedTicker} → ${targetStrategy.name}`
    );
  };

  const handleDeleteTrade = async (trade: StrategyTradeRecord) => {
    if (confirmDeleteTradeId !== trade.id) {
      triggerHaptic(10);
      setConfirmDeleteTradeId(trade.id);
      if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
      confirmDeleteTradeTimerRef.current = setTimeout(() => {
        setConfirmDeleteTradeId((prev) => (prev === trade.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
    await deleteStrategyTradeLocal(trade);
    triggerHaptic(10);
    setConfirmDeleteTradeId(null);
    dispatchLocalChange();
    await loadData();
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
    showToast(`Deleted ${trade.ticker} entry`, "amber");
  };

  const handleSaveManualCmp = async (holding: StrategyHoldingSummary) => {
    const nextCmp = parsePositiveNum(cmpDraft);
    if (nextCmp <= 0) return;
    const ts = nowUtcIso();
    const existingCmp = cmpRecords.find(
      (r) => r.strategy_id === holding.strategyId && r.ticker === holding.ticker && r.is_deleted === 0
    );
    await saveStrategyHoldingCmpLocal({
      id: `cmp-${holding.strategyId}-${holding.ticker}`,
      strategy_id: holding.strategyId,
      ticker: holding.ticker,
      market: holding.market,
      currency: holding.currency,
      cmp: nextCmp,
      sector: existingCmp?.sector || holding.sector || "",
      price_source: "manual",
      price_updated_at: ts,
      updated_at: ts,
      is_deleted: 0,
    });
    triggerHaptic(10);
    setEditingCmpTicker(null);
    dispatchLocalChange();
    await loadData();
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
    showToast(`Updated ${holding.ticker} CMP`);
  };

  // Add / Edit Strategy Modal helpers
  const openStrategyModal = (existing: InvestmentStrategyRecord | null) => {
    triggerHaptic(10);
    setConfirmDeleteStrategy(false);
    if (existing) {
      setEditingStrategy(existing);
      setStratName(existing.name);
      setStratSourceGroup(existing.source_group);
      setStratBroker(existing.broker);
      setStratMarket(existing.market === "US" ? "US" : "IN");
      setStratCurrency(existing.currency || (existing.market === "US" ? "USD" : "INR"));
      setStratType(existing.strategy_type || "Short Term");
      setStratBudget(existing.target_budget ? String(existing.target_budget) : "");
      setStratPerStock(existing.per_stock_allocation ? String(existing.per_stock_allocation) : "");
      setStratReviewEnd(existing.review_end_date || "");
      setStratStatus((existing.status as StrategyStatus) || "active");
    } else {
      setEditingStrategy(null);
      setStratName("");
      setStratSourceGroup(sourceFilter !== "All" ? sourceFilter : "7 Bar");
      setStratBroker("Zerodha Kite");
      setStratMarket("IN");
      setStratCurrency("INR");
      setStratType("Short Term");
      setStratBudget("");
      setStratPerStock("");
      setStratReviewEnd("");
      setStratStatus("active");
    }
    setStrategyModalOpen(true);
  };

  const handleSaveStrategy = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedName = stratName.trim();
    if (!cleanedName) return;

    const ts = nowUtcIso();
    const record: InvestmentStrategyRecord = editingStrategy
      ? {
          ...editingStrategy,
          name: cleanedName,
          source_group: stratSourceGroup.trim() || "Custom",
          broker: stratBroker.trim() || "Zerodha Kite",
          market: stratMarket,
          currency: stratCurrency.trim().toUpperCase() || (stratMarket === "US" ? "USD" : "INR"),
          strategy_type: stratType.trim() || "Custom",
          target_budget: parseOptionalPositive(stratBudget),
          per_stock_allocation: parseOptionalPositive(stratPerStock),
          review_end_date: stratReviewEnd.trim() || null,
          status: stratStatus,
          updated_at: ts,
        }
      : {
          id: `strat-${slugifyId(cleanedName)}-${Date.now().toString(36)}`,
          name: cleanedName,
          source_group: stratSourceGroup.trim() || "Custom",
          broker: stratBroker.trim() || "Zerodha Kite",
          market: stratMarket,
          currency: stratCurrency.trim().toUpperCase() || (stratMarket === "US" ? "USD" : "INR"),
          strategy_type: stratType.trim() || "Custom",
          target_budget: parseOptionalPositive(stratBudget),
          per_stock_allocation: parseOptionalPositive(stratPerStock),
          review_end_date: stratReviewEnd.trim() || null,
          status: stratStatus,
          sort_order: strategies.length,
          created_at: ts,
          updated_at: ts,
          is_deleted: 0,
        };

    await saveInvestmentStrategyLocal(record);
    triggerHaptic(10);
    setSelectedStrategyId(record.id);
    setStrategyModalOpen(false);
    setEditingStrategy(null);
    dispatchLocalChange();
    await loadData();
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
    showToast(`Saved "${cleanedName}"`);
  };

  const handleDeleteStrategy = async () => {
    if (!editingStrategy) return;
    if (!confirmDeleteStrategy) {
      triggerHaptic(10);
      setConfirmDeleteStrategy(true);
      return;
    }
    const deletedName = editingStrategy.name;
    await deleteInvestmentStrategyLocal(editingStrategy);
    triggerHaptic(10);
    setStrategyModalOpen(false);
    setEditingStrategy(null);
    setConfirmDeleteStrategy(false);
    dispatchLocalChange();
    await loadData();
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
    showToast(`Deleted "${deletedName}"`, "amber");
  };

  const manualDefaultStrategy = useMemo(() => {
    return (
      strategies.find((s) => s.id === "strat-manual-in") ??
      strategies.find(
        (s) =>
          s.source_group.trim().toLowerCase() === "manual" &&
          s.market === "IN" &&
          /manual/i.test(s.name)
      ) ??
      null
    );
  }, [strategies]);

  const sheetStrategyState = useMemo(() => {
    const tk = tradeTicker.trim().toUpperCase();
    const tickerMatches = tk
      ? allSummaries
          .map((sum) => {
            const h = sum.holdings.find((x) => x.ticker === tk);
            return h ? { strategy: sum.strategy, holding: h } : null;
          })
          .filter((x): x is { strategy: InvestmentStrategyRecord; holding: StrategyHoldingSummary } =>
            Boolean(x)
          )
      : [];

    if (editingTrade) {
      const strat =
        strategies.find((s) => s.id === editingTrade.strategy_id) ??
        activeStrategy ??
        manualDefaultStrategy;
      return {
        mode: "editing" as const,
        tickerMatches,
        resolvedStrategy: strat,
        needsUserPick: false,
      };
    }

    const isExistingHoldingAction =
      tradeAction === "PARTIAL_EXIT" ||
      tradeAction === "FULL_EXIT" ||
      tradeAction === "DIVIDEND" ||
      tradeAction === "TOP_UP";

    if (isExistingHoldingAction && tk) {
      if (tickerMatches.length === 1) {
        return {
          mode: "auto_single" as const,
          tickerMatches,
          resolvedStrategy: tickerMatches[0].strategy,
          needsUserPick: false,
        };
      }
      if (tickerMatches.length > 1) {
        const picked = tickerMatches.find((m) => m.strategy.id === tradeTargetStrategyId);
        return {
          mode: "pick_matching" as const,
          tickerMatches,
          resolvedStrategy: picked ? picked.strategy : null,
          needsUserPick: !picked,
        };
      }
    }

    // BUY action (or existing-holding action before ticker matches any holding):
    // Explicit strategy picker with Manual bucket option
    if (
      tradeTargetStrategyId === "__manual__" ||
      (tradeTargetStrategyId === "" && actionSheetFromHome)
    ) {
      return {
        mode: tradeAction === "BUY" ? ("pick_buy" as const) : ("pick_any" as const),
        tickerMatches,
        resolvedStrategy: manualDefaultStrategy,
        needsUserPick: false,
      };
    }

    const chosen =
      (tradeTargetStrategyId
        ? strategies.find((s) => s.id === tradeTargetStrategyId)
        : undefined) ??
      activeStrategy ??
      manualDefaultStrategy;

    return {
      mode: tradeAction === "BUY" ? ("pick_buy" as const) : ("pick_any" as const),
      tickerMatches,
      resolvedStrategy: chosen,
      needsUserPick: false,
    };
  }, [
    tradeTicker,
    allSummaries,
    editingTrade,
    strategies,
    activeStrategy,
    manualDefaultStrategy,
    tradeAction,
    tradeTargetStrategyId,
    actionSheetFromHome,
  ]);

  const effectiveSheetStrategy = sheetStrategyState.resolvedStrategy ?? activeStrategy;

  const quickPickHoldingsForSheet = useMemo(() => {
    const showAll =
      actionSheetFromHome ||
      tradeAction === "PARTIAL_EXIT" ||
      tradeAction === "FULL_EXIT" ||
      tradeAction === "DIVIDEND";
    if (!showAll && activeSummary) {
      return activeSummary.holdings.map((h) => ({
        holding: h,
        totalQty: h.quantity,
        strategyCount: 1,
        strategyBadge: activeSummary.strategy.name,
      }));
    }
    const byTicker = new Map<
      string,
      {
        holding: StrategyHoldingSummary;
        totalQty: number;
        strategyCount: number;
        strategyBadge: string;
      }
    >();
    for (const sum of allSummaries) {
      for (const h of sum.holdings) {
        const existing = byTicker.get(h.ticker);
        if (existing) {
          existing.totalQty += h.quantity;
          existing.strategyCount += 1;
          existing.strategyBadge = `${existing.strategyCount} strats`;
        } else {
          byTicker.set(h.ticker, {
            holding: h,
            totalQty: h.quantity,
            strategyCount: 1,
            strategyBadge: sum.strategy.name,
          });
        }
      }
    }
    return Array.from(byTicker.values());
  }, [actionSheetFromHome, tradeAction, activeSummary, allSummaries]);

  const matchedQuickPickHoldings = useMemo(() => {
    const q = tradeTicker.trim().toUpperCase();
    if (!q) {
      return quickPickHoldingsForSheet.slice(0, 6);
    }
    const prefixMatches: typeof quickPickHoldingsForSheet = [];
    const substringMatches: typeof quickPickHoldingsForSheet = [];
    for (const item of quickPickHoldingsForSheet) {
      const tk = item.holding.ticker.toUpperCase();
      const nm = (item.holding.stockName || "").toUpperCase();
      if (tk.startsWith(q)) {
        prefixMatches.push(item);
      } else if (tk.includes(q) || nm.includes(q)) {
        substringMatches.push(item);
      }
    }
    return [...prefixMatches, ...substringMatches].slice(0, 6);
  }, [quickPickHoldingsForSheet, tradeTicker]);

  const selectedHoldingForSheet = useMemo(() => {
    const tk = tradeTicker.trim().toUpperCase();
    if (!tk || !effectiveSheetStrategy) return null;
    const sum = summariesById.get(effectiveSheetStrategy.id);
    return sum?.holdings.find((h) => h.ticker === tk) ?? null;
  }, [tradeTicker, effectiveSheetStrategy, summariesById]);

  const draftOrderTotal = useMemo(() => {
    const q = parsePositiveNum(tradeQty);
    const p = parsePositiveNum(tradePrice);
    const effQ = tradeAction === "DIVIDEND" && q <= 0 ? 1 : q;
    return effQ * p;
  }, [tradeQty, tradePrice, tradeAction]);

  if (loading) {
    return (
      <div className="space-y-4 w-full max-w-full min-w-0" aria-busy="true">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <SkeletonBlock className="h-10 w-16 rounded-xl" />
            <SkeletonBlock className="h-10 w-20 rounded-xl" />
            <SkeletonBlock className="h-10 w-24 rounded-xl" />
          </div>
          <SkeletonBlock className="h-10 w-24 rounded-xl" />
        </div>
        <div className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 border border-white/[0.09]">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <SkeletonBlock className="h-5 w-16 rounded-full" />
                <SkeletonBlock className="h-5 w-24 rounded-full" />
                <SkeletonBlock className="h-5 w-14 rounded-full" />
              </div>
              <SkeletonBlock className="h-7 w-48 max-w-full rounded-lg" />
              <SkeletonBlock className="h-3.5 w-36 rounded" />
            </div>
            <SkeletonBlock className="h-10 w-10 rounded-xl shrink-0" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4">
            <div className="space-y-2">
              <SkeletonBlock className="h-3.5 w-24 rounded" />
              <SkeletonBlock className="h-8 w-36 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-28 rounded" />
            </div>
            <div className="space-y-2 sm:flex sm:flex-col sm:items-end">
              <SkeletonBlock className="h-3.5 w-16 rounded" />
              <SkeletonBlock className="h-8 w-32 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-24 rounded" />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3 space-y-1.5">
              <SkeletonBlock className="h-3 w-16 rounded" />
              <SkeletonBlock className="h-5 w-24 rounded-md" />
            </div>
            <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3 space-y-1.5">
              <SkeletonBlock className="h-3 w-20 rounded" />
              <SkeletonBlock className="h-5 w-24 rounded-md" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {/* Hop 1 Top Filter & Action Bar */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          data-no-tab-swipe="true"
          className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          {sourceGroups.map((group) => {
            const active = sourceFilter === group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setSourceFilter(group);
                }}
                className={`shrink-0 whitespace-nowrap cursor-pointer min-h-[40px] rounded-xl px-3 py-2 text-xs font-semibold border transition active:scale-95 ${
                  active
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 liquid-glass-pill"
                    : "bg-[#16161A] border-white/[0.08] text-zinc-400 hover:text-white"
                }`}
              >
                {group}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {toast && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold border ${
                toast.tone === "emerald"
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : toast.tone === "amber"
                  ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                  : "bg-rose-500/15 border-rose-500/35 text-rose-300"
              }`}
            >
              <Check className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[210px]">{toast.text}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => openStrategyModal(null)}
            aria-label="New Strategy"
            title="New Strategy"
            className="cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#16161A] border border-white/[0.09] text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition shrink-0"
          >
            <Plus className="h-4 w-4 text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={() => void handleFetchCmps(false)}
            disabled={fetchingQuotes || !activeStrategy}
            className="relative overflow-hidden cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50 shrink-0"
          >
            <PondRipple tone="emerald" hapticMs={false} />
            <RefreshCw
              className={`relative z-10 h-3.5 w-3.5 text-emerald-400 shrink-0 ${fetchingQuotes ? "animate-spin" : ""}`}
            />
            <span className="relative z-10">{fetchingQuotes ? "Fetching..." : "Fetch CMPs"}</span>
          </button>
        </div>
      </div>

      {/* Mobile Toast Banner */}
      {toast && (
        <div
          className={`sm:hidden rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5 border ${
            toast.tone === "emerald"
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
              : toast.tone === "amber"
              ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
              : "bg-rose-500/15 border-rose-500/35 text-rose-300"
          }`}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{toast.text}</span>
        </div>
      )}

      {/* Empty State */}
      {filteredStrategies.length === 0 ? (
        <div className="obsidian-card rounded-3xl p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Briefcase className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">No strategies in {sourceFilter}</h3>
            <p className="text-xs text-zinc-400">
              Sync with your laptop SQLite server to load starter strategies, or create a custom
              strategy now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openStrategyModal(null)}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-xs font-bold text-black transition"
          >
            <Plus className="h-4 w-4" />
            <span>Create Strategy</span>
          </button>
        </div>
      ) : (
        <div style={{ perspective: 1200 }}>
          <AnimatePresence mode="wait">
          {/* VIEW 1: OVERVIEW HERO DECK */}
          {viewMode === "overview" && activeStrategy && activeSummary && (
            <motion.div
              key="view-overview"
              initial={
                prevViewModeRef.current === "history"
                  ? { opacity: 0, rotateY: 16, scale: 0.985 }
                  : prevViewModeRef.current === "simulator"
                  ? { opacity: 0, rotateY: -16, scale: 0.985 }
                  : { opacity: 0, y: 10 }
              }
              animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
              exit={
                viewMode === ("history" as ViewMode)
                  ? { opacity: 0, rotateY: 16, scale: 0.985 }
                  : viewMode === ("simulator" as ViewMode)
                  ? { opacity: 0, rotateY: -16, scale: 0.985 }
                  : { opacity: 0, y: -10 }
              }
              style={{ transformStyle: "preserve-3d", transformOrigin: "center center" }}
              transition={{ type: "spring", stiffness: 310, damping: 28 }}
              data-no-tab-swipe="true"
              className="space-y-3"
            >
              {/* Swipeable Strategy Deck */}
              <div className="relative overflow-hidden rounded-3xl">
                <AnimatePresence mode="popLayout" custom={deckDir}>
                  <motion.div
                    key={activeStrategy.id}
                    custom={deckDir}
                    initial={{ opacity: 0, x: deckDir * 52, scale: 0.98 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: deckDir * -52, scale: 0.98 }}
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    drag={filteredStrategies.length > 1 ? "x" : false}
                    dragConstraints={{ left: 0, right: 0 }}
                    dragElastic={0.35}
                    dragSnapToOrigin
                    onDragEnd={(_, info) => {
                      if (info.offset.x < -48 || info.velocity.x < -280) {
                        stepDeck(1);
                      } else if (info.offset.x > 48 || info.velocity.x > 280) {
                        stepDeck(-1);
                      }
                    }}
                    onDoubleClick={(e) => {
                      if (isInteractiveTarget(e.target)) return;
                      triggerHaptic(10);
                      setHoldingsTab("strategy");
                      setViewMode("holdings");
                    }}
                    onTouchStart={(e) => {
                      if (e.touches.length !== 1) return;
                      heroTouchRef.current = {
                        x: e.touches[0].clientX,
                        y: e.touches[0].clientY,
                        startScrollY: typeof window !== "undefined" ? window.scrollY || 0 : 0,
                        ignore: isInteractiveTarget(e.target),
                      };
                    }}
                    onTouchEnd={(e) => {
                      const st = heroTouchRef.current;
                      heroTouchRef.current = null;
                      if (!st || st.ignore || e.changedTouches.length !== 1) return;
                      const t = e.changedTouches[0];
                      const dy = t.clientY - st.y;
                      const dx = t.clientX - st.x;

                      // Double-tap on card -> Holdings
                      if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
                        const now = Date.now();
                        const prev = heroTapRef.current;
                        if (
                          prev &&
                          now - prev.time < 340 &&
                          Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 32
                        ) {
                          heroTapRef.current = null;
                          triggerHaptic(10);
                          setHoldingsTab("strategy");
                          setViewMode("holdings");
                        } else {
                          heroTapRef.current = { time: now, x: t.clientX, y: t.clientY };
                        }
                        return;
                      }

                      // Deliberate Swipe Up (when not scrolling page) -> Performance & What-If Simulator
                      const currentScrollY = typeof window !== "undefined" ? window.scrollY || 0 : 0;
                      const scrollDelta = Math.abs(currentScrollY - st.startScrollY);
                      if (dy < -72 && Math.abs(dy) > Math.abs(dx) * 1.45 && scrollDelta < 20) {
                        triggerHaptic(10);
                        setViewMode("simulator");
                      }
                    }}
                    className="touch-pan-y select-none obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 sm:space-y-5 border border-white/[0.09]"
                  >
                    {/* Header Row */}
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            {activeStrategy.source_group}
                          </span>
                          <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2.5 py-0.5 text-[10px] font-semibold text-zinc-300">
                            {activeStrategy.broker}
                          </span>
                          <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-300">
                            {activeStrategy.market} · {activeStrategy.currency === "USD" ? "$" : "₹"}
                          </span>
                          {activeStrategy.status !== "active" && (
                            <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-300">
                              {activeStrategy.status}
                            </span>
                          )}
                        </div>
                        <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                          {activeStrategy.name}
                        </h2>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-400">
                          <span>{activeStrategy.strategy_type}</span>
                          {activeSummary.latestPriceUpdatedAt && (
                            <span className="font-mono tabular-nums text-zinc-500">
                              · CMP {formatRelativeAge(activeSummary.latestPriceUpdatedAt)}
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        onPointerDown={(e) => e.stopPropagation()}
                        className="flex items-center gap-1 shrink-0"
                      >
                        <button
                          type="button"
                          onClick={() => openStrategyModal(activeStrategy)}
                          aria-label={`Edit ${activeStrategy.name}`}
                          title="Edit Strategy"
                          className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 hover:text-white active:scale-95 transition"
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {/* Calm Primary Hero Numbers */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4">
                      <div className="space-y-1 min-w-0">
                        <div className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
                          <span>Current Value</span>
                          <HelpTip text="Sum of open positions valued at latest saved/fetched CMP (falls back to avg buy price until CMP is fetched)." />
                        </div>
                        <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                          <OdometerNumber
                            value={activeSummary.currentMarketValue}
                            format={(n) => formatStrategyMoney(n, activeStrategy.currency)}
                            formatDelta={(abs) => formatStrategyCompact(abs, activeStrategy.currency)}
                            ready={!loading}
                            scopeKey={activeStrategy.id}
                            showDelta
                            deltaPolarity="wealth"
                            hapticOnChange
                          />
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono tabular-nums text-zinc-400">
                          <span className="inline-flex items-center gap-1">
                            <span>Deployed:</span>
                            <OdometerNumber
                              value={activeSummary.activeCostBasis}
                              format={(n) => formatStrategyCompact(n, activeStrategy.currency)}
                              formatDelta={(abs) =>
                                formatStrategyCompact(abs, activeStrategy.currency)
                              }
                              ready={!loading}
                              scopeKey={activeStrategy.id}
                              deltaPolarity="wealth"
                              hapticOnChange
                            />
                          </span>
                          {activeStrategy.market === "US" &&
                            effectiveUsdInr &&
                            activeSummary.currentMarketValue > 0 && (
                              <span className="text-amber-300">
                                ≈ {formatINR(activeSummary.currentMarketValue * effectiveUsdInr)}
                              </span>
                            )}
                        </div>
                      </div>

                      <div className="space-y-1 min-w-0 sm:text-right">
                        <div className="text-[11px] font-medium text-zinc-400">Net P&amp;L</div>
                        <div
                          className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums flex sm:justify-end items-baseline gap-2 flex-wrap ${
                            activeSummary.netPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          <OdometerNumber
                            value={activeSummary.netPnl}
                            format={(n) =>
                              `${n >= 0 ? "+" : ""}${formatStrategyMoney(n, activeStrategy.currency)}`
                            }
                            formatDelta={(abs) =>
                              formatStrategyCompact(abs, activeStrategy.currency)
                            }
                            ready={!loading}
                            scopeKey={activeStrategy.id}
                            showDelta
                            deltaPolarity="wealth"
                            deltaAlign="right"
                            hapticOnChange
                          />
                          <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                            {activeSummary.returnPct >= 0 ? "+" : ""}
                            {activeSummary.returnPct.toFixed(1)}%
                          </span>
                        </div>
                        {activeStrategy.market === "US" &&
                          effectiveUsdInr &&
                          activeSummary.netPnl !== 0 && (
                            <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                              ≈ {activeSummary.netPnl >= 0 ? "+" : ""}
                              {formatINR(activeSummary.netPnl * effectiveUsdInr)} (@ ₹
                              {effectiveUsdInr.toFixed(2)})
                            </div>
                          )}
                      </div>
                    </div>

                    {/* Unrealized vs Realized Split */}
                    <div className="grid grid-cols-2 gap-3">
                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3 min-w-0">
                        <div className="text-[11px] text-zinc-400">Unrealized</div>
                        <div
                          className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                            activeSummary.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          <OdometerNumber
                            value={activeSummary.unrealizedPnl}
                            format={(n) =>
                              `${n >= 0 ? "+" : ""}${formatStrategyMoney(n, activeStrategy.currency)}`
                            }
                            formatDelta={(abs) =>
                              formatStrategyCompact(abs, activeStrategy.currency)
                            }
                            ready={!loading}
                            scopeKey={activeStrategy.id}
                            showDelta
                            deltaPolarity="wealth"
                            hapticOnChange
                          />
                        </div>
                      </div>

                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3 min-w-0">
                        <div className="text-[11px] text-zinc-400">Realized &amp; Div</div>
                        <div
                          className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                            activeSummary.realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                          }`}
                        >
                          <OdometerNumber
                            value={activeSummary.realizedPnl}
                            format={(n) =>
                              `${n >= 0 ? "+" : ""}${formatStrategyMoney(n, activeStrategy.currency)}`
                            }
                            formatDelta={(abs) =>
                              formatStrategyCompact(abs, activeStrategy.currency)
                            }
                            ready={!loading}
                            scopeKey={activeStrategy.id}
                            showDelta
                            deltaPolarity="wealth"
                            deltaAlign="right"
                            hapticOnChange
                          />
                        </div>
                      </div>
                    </div>

                    {/* Budget Cap & 1-Yr Review Status (Sunset Horizon + Pour Scroll) */}
                    {(activeStrategy.target_budget || activeStrategy.review_end_date) && (
                      <div className="relative overflow-hidden rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-3.5 space-y-2.5">
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-4 top-0 h-[1.5px] rounded-full bg-gradient-to-r from-amber-400/75 via-emerald-400/75 to-teal-400/60"
                        />
                        {activeStrategy.target_budget && activeStrategy.target_budget > 0 && (
                          <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                              <span className="text-zinc-400 font-medium">Budget Cap</span>
                              <span className="font-mono tabular-nums text-white font-semibold">
                                {formatStrategyMoney(
                                  activeSummary.activeCostBasis,
                                  activeStrategy.currency
                                )}{" "}
                                /{" "}
                                {formatStrategyMoney(
                                  activeStrategy.target_budget,
                                  activeStrategy.currency
                                )}
                              </span>
                            </div>
                            <div className="h-2.5 w-full rounded-full sunset-horizon-track overflow-hidden">
                              <motion.div
                                key={`budget-pour-${activeStrategy.id}`}
                                initial={{ width: 0 }}
                                animate={{
                                  width: `${Math.min(100, Math.max(0, activeSummary.budgetUsedPct ?? 0))}%`,
                                }}
                                transition={{ type: "spring", stiffness: 105, damping: 20, mass: 0.9 }}
                                className={`h-full rounded-full ${
                                  (activeSummary.budgetUsedPct ?? 0) > 100
                                    ? "bg-gradient-to-r from-amber-500 to-rose-500"
                                    : "bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-500"
                                }`}
                              />
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-zinc-400">
                              <span>
                                {(activeSummary.budgetUsedPct ?? 0).toFixed(1)}% deployed
                                {activeStrategy.per_stock_allocation
                                  ? ` · ${formatStrategyMoney(
                                      activeStrategy.per_stock_allocation,
                                      activeStrategy.currency
                                    )}/stock`
                                  : ""}
                              </span>
                              <span>
                                {(activeSummary.remainingBudget ?? 0) >= 0 ? "Remaining: " : "Over: "}
                                {formatStrategyMoney(
                                  Math.abs(activeSummary.remainingBudget ?? 0),
                                  activeStrategy.currency
                                )}
                              </span>
                            </div>
                          </div>
                        )}

                        {activeStrategy.review_end_date &&
                          (() => {
                            const review = computeReviewStatus(activeStrategy.review_end_date);
                            if (!review) return null;
                            const elapsedPct = Math.min(
                              100,
                              Math.max(5, ((365 - Math.max(0, review.daysLeft)) / 365) * 100)
                            );
                            return (
                              <div className="space-y-1.5 pt-1.5 border-t border-white/[0.06] text-xs">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                                    <CalendarClock className="h-3.5 w-3.5 text-amber-400" />
                                    <span>1-Yr Trial Review</span>
                                  </span>
                                  <span
                                    className={`font-mono tabular-nums font-semibold ${
                                      review.tone === "emerald"
                                        ? "text-emerald-400"
                                        : review.tone === "amber"
                                        ? "text-amber-400"
                                        : "text-rose-400"
                                    }`}
                                  >
                                    {review.label}
                                  </span>
                                </div>
                                <div className="h-1.5 w-full rounded-full sunset-horizon-track overflow-hidden">
                                  <motion.div
                                    key={`trial-pour-${activeStrategy.id}`}
                                    initial={{ width: 0 }}
                                    animate={{ width: `${elapsedPct}%` }}
                                    transition={{ type: "spring", stiffness: 95, damping: 20 }}
                                    className={`h-full rounded-full ${
                                      review.tone === "rose"
                                        ? "bg-gradient-to-r from-amber-500 to-rose-500"
                                        : "bg-gradient-to-r from-amber-400 via-orange-400 to-emerald-400"
                                    }`}
                                  />
                                </div>
                              </div>
                            );
                          })()}
                      </div>
                    )}

                    {/* Primary CTA: Log Action */}
                    <div onPointerDown={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => openActionSheet()}
                        className="relative overflow-hidden cursor-pointer w-full min-h-[44px] whitespace-nowrap px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15 active:scale-[0.98] transition"
                      >
                        <PondRipple tone="neutral" hapticMs={false} />
                        <Plus className="relative z-10 h-4 w-4 shrink-0 stroke-[2.5]" />
                        <span className="relative z-10">Log Action</span>
                      </button>
                    </div>

                    {/* 2-Way Directional Edge Cues */}
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      className="pt-3 border-t border-white/[0.07] space-y-2"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setViewMode("history");
                          }}
                          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-amber-300 active:scale-95 transition"
                        >
                          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                          <span>History</span>
                          <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                            ({activeSummary.trades.length})
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setViewMode("simulator");
                          }}
                          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-zinc-200 active:scale-95 transition"
                        >
                          <ArrowUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                          <span>What-If</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setHoldingsTab("strategy");
                            setViewMode("holdings");
                          }}
                          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-emerald-400 active:scale-95 transition"
                        >
                          <span>Holdings</span>
                          <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                            ({activeSummary.openPositionsCount})
                          </span>
                        </button>
                      </div>
                      <p className="text-[10px] text-zinc-500 text-center">
                        Double-tap card for Holdings · Swipe ‹ › strategies · Swipe ↑ What-If
                      </p>
                    </div>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Minimal Centered Pagination Indicator */}
              {filteredStrategies.length > 1 && (
                <div className="flex items-center justify-center gap-0 pt-1">
                  {filteredStrategies.map((s, idx) => (
                    <button
                      key={s.id}
                      type="button"
                      aria-label={`Select ${s.name}`}
                      onClick={() => selectStrategyDirect(s.id, idx)}
                      className="cursor-pointer min-h-[40px] px-1.5 flex items-center justify-center"
                    >
                      <span
                        className={`block h-2 rounded-full transition-all ${
                          idx === activeIndex
                            ? "w-6 bg-emerald-400"
                            : "w-2 bg-zinc-500/35 hover:bg-zinc-400/60"
                        }`}
                      />
                    </button>
                  ))}
                  <span className="ml-1.5 text-[11px] font-mono tabular-nums text-zinc-400">
                    {activeIndex + 1}/{filteredStrategies.length}
                  </span>
                </div>
              )}
            </motion.div>
          )}

          {/* VIEW 2: HOLDINGS & CROSS-STRATEGY OVERLAP (Double-tap Overview -> Holdings, Swipe -> History, Swipe down -> Overview) */}
          {viewMode === "holdings" && activeStrategy && activeSummary && (
            <motion.div
              key="view-holdings"
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 18 }}
              transition={{ duration: 0.18 }}
              data-no-tab-swipe="true"
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                const target = e.target as HTMLElement | null;
                const scrollBox = target?.closest('[data-scroll-x="true"]') as HTMLElement | null;
                subViewTouchRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  atTop: (typeof window !== "undefined" ? window.scrollY || 0 : 0) <= 4,
                  blockedX: Boolean(scrollBox && scrollBox.scrollLeft > 2),
                  ignore: isInteractiveTarget(e.target),
                };
              }}
              onTouchEnd={(e) => {
                const st = subViewTouchRef.current;
                subViewTouchRef.current = null;
                if (!st || st.ignore || e.changedTouches.length !== 1) return;
                const dy = e.changedTouches[0].clientY - st.y;
                const dx = e.changedTouches[0].clientX - st.x;
                if (!st.blockedX && dx > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                  triggerHaptic(10);
                  setViewMode("history");
                  return;
                }
                if (st.atTop && dy > 70 && dy > Math.abs(dx) * 1.3) {
                  triggerHaptic(10);
                  setViewMode("overview");
                }
              }}
              className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 border border-white/[0.09]"
            >
              {/* 2-Way Return Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07] min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("overview");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 active:scale-95 transition shrink-0"
                >
                  <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                  <span>Overview</span>
                </button>

                <div className="text-center min-w-0 flex-1 px-1">
                  <div className="text-xs font-bold text-white truncate">{activeStrategy.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {holdingsTab === "strategy"
                      ? `${activeSummary.openPositionsCount} Open Holdings`
                      : "Ticker Overlap"}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openActionSheet()}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs font-bold text-black active:scale-95 transition shrink-0"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Action</span>
                </button>
              </div>

              {/* Holdings Mode Toggle: Strategy Holdings vs Cross-Strategy Overlap */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-1 gap-1">
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setHoldingsTab("strategy");
                    }}
                    className={`cursor-pointer min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      holdingsTab === "strategy"
                        ? "bg-emerald-500 text-black font-bold"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    Strategy Holdings
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setHoldingsTab("overlap");
                    }}
                    className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      holdingsTab === "overlap"
                        ? "bg-emerald-500 text-black font-bold"
                        : "text-zinc-400 hover:text-white"
                    }`}
                  >
                    <Layers className="h-3.5 w-3.5" />
                    <span>Ticker Overlap</span>
                  </button>
                </div>

                {holdingsTab === "overlap" && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setOverlapOnlyMulti((v) => !v);
                    }}
                    className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                      overlapOnlyMulti
                        ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                        : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300"
                    }`}
                  >
                    {overlapOnlyMulti ? "Overlapping Only (2+)" : "All Open Tickers"}
                  </button>
                )}
              </div>

              {/* Tab A: Strategy Holdings */}
              {holdingsTab === "strategy" ? (
                activeSummary.holdings.length === 0 ? (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center space-y-3">
                    <p className="text-xs text-zinc-400">
                      No open positions in <strong className="text-white">{activeStrategy.name}</strong>{" "}
                      yet.
                    </p>
                    <button
                      type="button"
                      onClick={() => openActionSheet()}
                      className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black"
                    >
                      <Plus className="h-4 w-4" />
                      <span>Log First Buy</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {/* Compact Holdings Sort Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(
                          [
                            { key: "weight", label: "Weight" },
                            { key: "ticker", label: "A–Z" },
                            {
                              key: "pnl_abs",
                              label: activeStrategy.currency === "USD" ? "P&L $" : "P&L ₹",
                            },
                            { key: "pnl_pct", label: "P&L %" },
                          ] as Array<{ key: HoldingSortKey; label: string }>
                        ).map((opt) => {
                          const active = holdingSortKey === opt.key;
                          return (
                            <button
                              key={opt.key}
                              type="button"
                              onClick={() => {
                                triggerHaptic(10);
                                if (holdingSortKey !== opt.key) {
                                  setHoldingSortKey(opt.key);
                                  setHoldingSortDir(opt.key === "ticker" ? "asc" : "desc");
                                }
                              }}
                              className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition tabular-nums ${
                                active
                                  ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                  : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-white"
                              }`}
                            >
                              {opt.label}
                            </button>
                          );
                        })}
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setHoldingSortDir((d) => (d === "asc" ? "desc" : "asc"));
                        }}
                        aria-label={`Sort direction ${holdingSortDir === "asc" ? "ascending" : "descending"}`}
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold font-mono tabular-nums text-zinc-200 hover:text-white active:scale-95 transition"
                      >
                        {holdingSortDir === "asc" ? (
                          <ArrowUp className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <ArrowDown className="h-3.5 w-3.5 text-emerald-400" />
                        )}
                        <span>{holdingSortDir === "asc" ? "Asc" : "Desc"}</span>
                      </button>
                    </div>

                    <HoldingsPourSection
                      label="Holdings Pour"
                      countText={`${sortedStrategyHoldings.length} stocks`}
                    >
                    <div className="group/holdings space-y-2.5">
                    {sortedStrategyHoldings.map((h) => {
                      const isEditingCmp = editingCmpTicker === h.ticker;
                      const isSpotlighted = spotlightTicker === h.ticker;
                      const hasSpotlight = spotlightTicker !== null;
                      return (
                        <div
                          key={h.ticker}
                          onClick={(e) => {
                            if (isInteractiveTarget(e.target)) return;
                            triggerHaptic(10);
                            setSpotlightTicker((cur) => (cur === h.ticker ? null : h.ticker));
                          }}
                          className={`rounded-2xl bg-[#0D0D0F] border p-3.5 space-y-3 transition-all duration-200 cursor-pointer ${
                            hasSpotlight
                              ? isSpotlighted
                                ? "opacity-100 scale-[1.01] border-emerald-500/45 shadow-[0_8px_28px_rgba(16,185,129,0.14)] ring-1 ring-emerald-500/20"
                                : "opacity-60 scale-[0.995] border-white/[0.06]"
                              : "border-white/[0.08] sm:group-hover/holdings:opacity-75 hover:!opacity-100 hover:scale-[1.01] hover:border-emerald-500/35"
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold font-mono text-white">
                                  {h.ticker}
                                </span>
                                <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-300">
                                  {h.portfolioSharePct.toFixed(1)}% weight
                                </span>
                                {h.isPriceEstimated && (
                                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                    Est. (Avg Cost)
                                  </span>
                                )}
                              </div>
                              {(h.stockName || h.sector) && (
                                <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                                  {[h.stockName, h.sector].filter(Boolean).join(" · ")}
                                </div>
                              )}
                            </div>

                            <div className="flex items-center gap-1.5 shrink-0">
                              <div className="text-right">
                                <div
                                  className={`text-sm font-bold font-mono tabular-nums ${
                                    h.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                                  }`}
                                >
                                  {h.unrealizedPnl >= 0 ? "+" : ""}
                                  {formatStrategyMoney(h.unrealizedPnl, h.currency)}
                                </div>
                                <div
                                  className={`text-[11px] font-mono tabular-nums ${
                                    h.unrealizedPnlPct >= 0 ? "text-emerald-400" : "text-rose-400"
                                  }`}
                                >
                                  {h.unrealizedPnlPct >= 0 ? "+" : ""}
                                  {h.unrealizedPnlPct.toFixed(2)}%
                                </div>
                              </div>

                              <button
                                type="button"
                                aria-label={`Log action for ${h.ticker}`}
                                title={`Log action for ${h.ticker}`}
                                onClick={() =>
                                  openActionSheet({
                                    ticker: h.ticker,
                                    stockName: h.stockName,
                                    action: "TOP_UP",
                                  })
                                }
                                className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/[0.08] text-emerald-400 active:scale-95 transition"
                              >
                                <Plus className="h-4 w-4" />
                              </button>
                            </div>
                          </div>

                          {/* Portfolio Weight Pour Bar (whileInView) */}
                          <div className="space-y-1">
                            <div className="h-1.5 w-full rounded-full sunset-horizon-track overflow-hidden">
                              <motion.div
                                initial={{ scaleX: 0 }}
                                whileInView={{ scaleX: 1 }}
                                viewport={{ once: true, amount: 0.25 }}
                                transition={{ type: "spring", stiffness: 120, damping: 22 }}
                                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-500"
                                style={{
                                  width: `${Math.min(100, Math.max(2, h.portfolioSharePct))}%`,
                                  transformOrigin: "left",
                                }}
                              />
                            </div>
                          </div>

                          {/* Qty / Avg Buy / CMP / Value Grid */}
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06] text-xs">
                            <div>
                              <div className="text-[10px] text-zinc-500">Qty</div>
                              <div className="font-mono tabular-nums font-semibold text-zinc-200 mt-0.5">
                                {formatQty(h.quantity)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-zinc-500">Avg Buy</div>
                              <div className="font-mono tabular-nums font-semibold text-zinc-200 mt-0.5">
                                {formatStrategyMoney(h.avgCost, h.currency, true)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[10px] text-zinc-500">
                                CMP {h.priceSource ? `(${h.priceSource})` : ""}
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setEditingCmpTicker(h.ticker);
                                  setCmpDraft(String(h.effectivePrice));
                                }}
                                className="cursor-pointer mt-0.5 inline-flex items-center gap-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1.5 min-h-[40px] font-mono tabular-nums font-semibold text-white"
                              >
                                <span>{formatStrategyMoney(h.effectivePrice, h.currency, true)}</span>
                                <Pencil className="h-3 w-3 text-emerald-400" />
                              </button>
                              {h.priceUpdatedAt && (
                                <div className="text-[10px] font-mono tabular-nums text-zinc-500 mt-0.5">
                                  {formatRelativeAge(h.priceUpdatedAt)}
                                </div>
                              )}
                            </div>
                            <div>
                              <div className="text-[10px] text-zinc-500">Market Value</div>
                              <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                                {formatStrategyMoney(h.marketValue, h.currency)}
                              </div>
                              {h.market === "US" && effectiveUsdInr && (
                                <div className="text-[10px] font-mono tabular-nums text-amber-300">
                                  ≈ {formatINR(h.marketValue * effectiveUsdInr)}
                                </div>
                              )}
                            </div>
                          </div>

                          {/* Inline Manual CMP Editor */}
                          {isEditingCmp && (
                            <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#16161A] border border-emerald-500/35 p-2.5">
                              <input
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min={0}
                                value={cmpDraft}
                                onChange={(e) => setCmpDraft(e.target.value)}
                                aria-label={`Manual CMP for ${h.ticker}`}
                                placeholder={`CMP (${h.currency})`}
                                className="flex-1 min-w-[120px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                              />
                              <button
                                type="button"
                                onClick={() => void handleSaveManualCmp(h)}
                                className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black"
                              >
                                Save CMP
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingCmpTicker(null)}
                                className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-zinc-300"
                              >
                                Cancel
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                    </div>
                    </HoldingsPourSection>
                  </div>
                )
              ) : /* Tab B: Cross-Strategy Ticker Overlap */ overlapItems.length === 0 ? (
                <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
                  {overlapOnlyMulti
                    ? "No tickers currently overlap across 2 or more strategies."
                    : "No open holdings across strategies yet."}
                </div>
              ) : (
                <HoldingsPourSection
                  label="Overlap Pour"
                  countText={`${overlapItems.length} tickers`}
                >
                <div className="group/overlap space-y-2.5">
                  {overlapItems.map((item) => {
                    const isSpot = spotlightTicker === item.ticker;
                    const hasSpot = spotlightTicker !== null;
                    return (
                    <div
                      key={item.key}
                      onClick={() => {
                        triggerHaptic(10);
                        setSpotlightTicker((cur) => (cur === item.ticker ? null : item.ticker));
                      }}
                      className={`rounded-2xl bg-[#0D0D0F] border p-3.5 space-y-2.5 transition-all duration-200 cursor-pointer ${
                        hasSpot
                          ? isSpot
                            ? "opacity-100 scale-[1.01] border-emerald-500/45 shadow-[0_8px_28px_rgba(16,185,129,0.14)]"
                            : "opacity-60 scale-[0.995] border-white/[0.06]"
                          : "border-white/[0.08] sm:group-hover/overlap:opacity-75 hover:!opacity-100 hover:scale-[1.01] hover:border-emerald-500/35"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold font-mono text-white">
                              {item.ticker}
                            </span>
                            <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono text-zinc-300">
                              {item.market}
                            </span>
                            {item.strategyCount >= 2 && (
                              <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                                {item.strategyCount} strategies
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
                            Total {formatQty(item.totalQuantity)} sh · Wtd Avg{" "}
                            {formatStrategyMoney(item.weightedAvgCost, item.currency, true)}
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="text-sm font-bold font-mono tabular-nums text-white">
                            {formatStrategyMoney(item.totalMarketValue, item.currency)}
                          </div>
                          <div
                            className={`text-[11px] font-mono tabular-nums ${
                              item.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                            }`}
                          >
                            {item.unrealizedPnl >= 0 ? "+" : ""}
                            {formatStrategyMoney(item.unrealizedPnl, item.currency)} (
                            {item.unrealizedPnlPct.toFixed(1)}%)
                          </div>
                        </div>
                      </div>

                      <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                        {item.allocations.map((alloc) => (
                          <div
                            key={alloc.strategyId}
                            className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              <span className="font-semibold text-zinc-200 truncate">
                                {alloc.strategyName}
                              </span>
                              <span className="text-zinc-500">· {alloc.broker}</span>
                            </div>
                            <div className="font-mono tabular-nums text-zinc-300 shrink-0">
                              {formatQty(alloc.quantity)} sh ({alloc.shareOfTickerPct.toFixed(0)}%)
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    );
                  })}
                </div>
                </HoldingsPourSection>
              )}

              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("history");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-amber-300"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span>History</span>
                </button>
                <span className="text-[10px] text-zinc-500 hidden sm:inline">
                  Swipe right → History · ↓ Overview
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("simulator");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-emerald-400"
                >
                  <BarChart3 className="h-3.5 w-3.5 shrink-0" />
                  <span>What-If</span>
                </button>
              </div>
            </motion.div>
          )}

          {/* VIEW 3: TRADE LOG / HISTORY (Book Flip page turn from Overview) */}
          {viewMode === "history" && activeStrategy && activeSummary && (
            <motion.div
              key="view-history"
              initial={{ opacity: 0, rotateY: -18, x: -16, scale: 0.98 }}
              animate={{ opacity: 1, rotateY: 0, x: 0, scale: 1 }}
              exit={{ opacity: 0, rotateY: -18, x: -16, scale: 0.98 }}
              style={{ transformStyle: "preserve-3d", transformOrigin: "left center" }}
              transition={{ type: "spring", stiffness: 310, damping: 28 }}
              data-no-tab-swipe="true"
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                subViewTouchRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  atTop: (typeof window !== "undefined" ? window.scrollY || 0 : 0) <= 4,
                  blockedX: false,
                  ignore: isInteractiveTarget(e.target),
                };
              }}
              onTouchEnd={(e) => {
                const st = subViewTouchRef.current;
                subViewTouchRef.current = null;
                if (!st || st.ignore || e.changedTouches.length !== 1) return;
                const dx = e.changedTouches[0].clientX - st.x;
                const dy = e.changedTouches[0].clientY - st.y;
                if (dx < -55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
                  triggerHaptic(10);
                  setHoldingsTab("strategy");
                  setViewMode("holdings");
                  return;
                }
                if (st.atTop && dy > 70 && dy > Math.abs(dx) * 1.3) {
                  triggerHaptic(10);
                  setViewMode("overview");
                }
              }}
              className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 border border-white/[0.09]"
            >
              {/* 2-Way Return Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07] min-w-0">
                <button
                  type="button"
                  onClick={() => openActionSheet()}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black active:scale-95 transition shrink-0"
                >
                  <Plus className="h-3.5 w-3.5 shrink-0" />
                  <span>Log Action</span>
                </button>

                <div className="text-center min-w-0 flex-1 px-1">
                  <div className="text-xs font-bold text-white truncate">{activeStrategy.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    History ({activeSummary.trades.length})
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHoldingsTab("strategy");
                    setViewMode("holdings");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 active:scale-95 transition shrink-0"
                >
                  <span>Holdings</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>

              {activeSummary.trades.length === 0 ? (
                <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center space-y-3">
                  <div className="mx-auto h-10 w-10 rounded-xl bg-white/[0.05] flex items-center justify-center">
                    <History className="h-5 w-5 text-zinc-400" />
                  </div>
                  <p className="text-xs text-zinc-400">
                    No actions logged for <strong className="text-white">{activeStrategy.name}</strong>{" "}
                    yet.
                  </p>
                  <button
                    type="button"
                    onClick={() => openActionSheet()}
                    className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Log First Action</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activeSummary.trades.map((tr) => {
                    const meta =
                      TRADE_ACTIONS.find((a) => a.value === tr.action) ?? TRADE_ACTIONS[0];
                    const realized = activeSummary.tradeRealizedPnl[tr.id];
                    const hasRealized = realized !== undefined;
                    const gross = tr.quantity * tr.price;
                    const confirmingDel = confirmDeleteTradeId === tr.id;

                    return (
                      <div
                        key={tr.id}
                        className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`rounded-full px-2 py-0.5 text-[10px] font-bold border ${meta.toneClass}`}
                              >
                                {meta.shortLabel}
                              </span>
                              <span className="text-sm font-bold font-mono text-white">
                                {tr.ticker}
                              </span>
                              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                                {tr.trade_date}
                              </span>
                            </div>

                            <div className="text-xs font-mono tabular-nums text-zinc-300">
                              {tr.action === "DIVIDEND"
                                ? `Income: ${formatStrategyMoney(gross, activeStrategy.currency, true)}`
                                : `${formatQty(tr.quantity)} × ${formatStrategyMoney(
                                    tr.price,
                                    activeStrategy.currency,
                                    true
                                  )} = ${formatStrategyMoney(gross, activeStrategy.currency)}`}
                              {tr.fx_rate_inr ? ` · FX ₹${tr.fx_rate_inr}` : ""}
                            </div>

                            {tr.note && (
                              <div className="text-[11px] text-zinc-400 break-words">{tr.note}</div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              aria-label={`Edit ${tr.ticker} trade`}
                              onClick={() => openActionSheet({ tradeToEdit: tr })}
                              className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-white/[0.08] text-zinc-400 hover:text-white transition"
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              aria-label={`Delete ${tr.ticker} trade`}
                              onClick={() => void handleDeleteTrade(tr)}
                              className={`cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition ${
                                confirmingDel
                                  ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 px-2"
                                  : "hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400"
                              }`}
                            >
                              {confirmingDel ? (
                                <span className="text-[10px] font-bold">Confirm</span>
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          </div>
                        </div>

                        {hasRealized && (
                          <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
                            <span className="text-zinc-500">
                              {tr.action === "DIVIDEND" ? "Dividend Realized" : "Realized P&L"}
                            </span>
                            <span
                              className={`font-mono tabular-nums font-bold flex items-center gap-1 ${
                                realized >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {realized >= 0 ? (
                                <TrendingUp className="h-3 w-3" />
                              ) : (
                                <TrendingDown className="h-3 w-3" />
                              )}
                              {realized >= 0 ? "+" : ""}
                              {formatStrategyMoney(realized, activeStrategy.currency, true)}
                            </span>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("overview");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-zinc-200"
                >
                  <ArrowDown className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                  <span>Overview</span>
                </button>
                <span className="text-[10px] text-zinc-500 hidden sm:inline">
                  Swipe ← Holdings · ↓ Overview
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHoldingsTab("strategy");
                    setViewMode("holdings");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-emerald-400"
                >
                  <span>Holdings</span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0" />
                </button>
              </div>
            </motion.div>
          )}

          {/* VIEW 4: STRATEGY PERFORMANCE & "WHAT-IF" SIMULATOR (Book Flip from Overview) */}
          {viewMode === "simulator" && activeStrategy && activeSummary && (
            <motion.div
              key="view-simulator"
              initial={{ opacity: 0, rotateY: 16, y: 14, scale: 0.98 }}
              animate={{ opacity: 1, rotateY: 0, y: 0, scale: 1 }}
              exit={{ opacity: 0, rotateY: 16, y: 14, scale: 0.98 }}
              style={{ transformStyle: "preserve-3d", transformOrigin: "center center" }}
              transition={{ type: "spring", stiffness: 310, damping: 28 }}
              data-no-tab-swipe="true"
              onTouchStart={(e) => {
                if (e.touches.length !== 1) return;
                subViewTouchRef.current = {
                  x: e.touches[0].clientX,
                  y: e.touches[0].clientY,
                  atTop: (typeof window !== "undefined" ? window.scrollY || 0 : 0) <= 4,
                  blockedX: false,
                  ignore: isInteractiveTarget(e.target),
                };
              }}
              onTouchEnd={(e) => {
                const st = subViewTouchRef.current;
                subViewTouchRef.current = null;
                if (!st || st.ignore || e.changedTouches.length !== 1) return;
                const dy = e.changedTouches[0].clientY - st.y;
                const dx = e.changedTouches[0].clientX - st.x;
                if (st.atTop && dy > 70 && dy > Math.abs(dx) * 1.3) {
                  triggerHaptic(10);
                  setViewMode("overview");
                }
              }}
              className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-5 border border-white/[0.09]"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07] min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("overview");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 active:scale-95 transition shrink-0"
                >
                  <ArrowDown className="h-3.5 w-3.5 shrink-0" />
                  <span>Overview</span>
                </button>

                <div className="text-center min-w-0 flex-1 px-1">
                  <div className="text-xs font-bold text-white truncate">{activeStrategy.name}</div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    Performance &amp; What-If
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setHoldingsTab("strategy");
                    setViewMode("holdings");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-zinc-200 active:scale-95 transition shrink-0"
                >
                  <span>Holdings</span>
                </button>
              </div>

              {/* Actual Strategy Performance Breakdown */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
                  <div className="text-[10px] text-zinc-400">Deployed</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5 truncate">
                    {formatStrategyCompact(activeSummary.activeCostBasis, activeStrategy.currency)}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
                  <div className="text-[10px] text-zinc-400">Current Value</div>
                  <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5 truncate">
                    {formatStrategyCompact(
                      activeSummary.currentMarketValue,
                      activeStrategy.currency
                    )}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
                  <div className="text-[10px] text-zinc-400">Realized &amp; Div</div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
                      activeSummary.realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {activeSummary.realizedPnl >= 0 ? "+" : ""}
                    {formatStrategyCompact(activeSummary.realizedPnl, activeStrategy.currency)}
                  </div>
                </div>
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
                  <div className="text-[10px] text-zinc-400">Unrealized ({activeSummary.returnPct >= 0 ? "+" : ""}{activeSummary.returnPct.toFixed(1)}%)</div>
                  <div
                    className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
                      activeSummary.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {activeSummary.unrealizedPnl >= 0 ? "+" : ""}
                    {formatStrategyCompact(activeSummary.unrealizedPnl, activeStrategy.currency)}
                  </div>
                </div>
              </div>

              {/* Charts 1–3: Sector Donut, Stock Weight Bars, Winners vs Laggards Diverging Bars */}
              {activeSummary.holdings.length > 0 && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* Chart 1: Sector Allocation Donut */}
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-300">Sector Allocation</span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                        {simulatorChartsData.sectors.length} group
                        {simulatorChartsData.sectors.length === 1 ? "" : "s"}
                      </span>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center gap-4">
                      {(() => {
                        const r = 46;
                        const cx = 64;
                        const cy = 64;
                        const circ = 2 * Math.PI * r;
                        let offset = 0;
                        return (
                          <svg
                            viewBox="0 0 128 128"
                            className="h-32 w-32 shrink-0 text-white select-none"
                            role="img"
                            aria-label="Sector allocation donut chart"
                          >
                            <circle
                              cx={cx}
                              cy={cy}
                              r={r}
                              fill="none"
                              stroke="currentColor"
                              strokeOpacity="0.1"
                              strokeWidth="18"
                            />
                            <g transform={`rotate(-90 ${cx} ${cy})`}>
                              {simulatorChartsData.sectors.map((sec) => {
                                const frac =
                                  simulatorChartsData.totalValue > 0
                                    ? sec.value / simulatorChartsData.totalValue
                                    : 0;
                                const segLen = Math.max(0, frac * circ);
                                const dashOffset = -offset;
                                offset += segLen;
                                const isDimmed = spotlightSector !== null && spotlightSector !== sec.label;
                                const isSpot = spotlightSector === sec.label;
                                return (
                                  <circle
                                    key={sec.label}
                                    cx={cx}
                                    cy={cy}
                                    r={r}
                                    fill="none"
                                    stroke={sec.color}
                                    strokeWidth={isSpot ? "21" : "18"}
                                    strokeOpacity={isDimmed ? 0.35 : 1}
                                    strokeDasharray={`${Math.max(0, segLen - 1.2)} ${circ}`}
                                    strokeDashoffset={dashOffset}
                                    className="transition-all duration-200 cursor-pointer"
                                    onClick={() =>
                                      setSpotlightSector((cur) => (cur === sec.label ? null : sec.label))
                                    }
                                  />
                                );
                              })}
                            </g>
                            <text
                              x={cx}
                              y={cy - 3}
                              textAnchor="middle"
                              fill="currentColor"
                              fontSize="10"
                              fontWeight="700"
                              className="font-mono tabular-nums"
                            >
                              {formatStrategyCompact(
                                simulatorChartsData.totalValue,
                                activeStrategy.currency
                              )}
                            </text>
                            <text
                              x={cx}
                              y={cy + 11}
                              textAnchor="middle"
                              fill="currentColor"
                              fillOpacity="0.6"
                              fontSize="8"
                            >
                              Holdings
                            </text>
                          </svg>
                        );
                      })()}

                      <div className="group/sectors flex-1 w-full min-w-0 space-y-1.5">
                        {simulatorChartsData.sectors.map((sec) => {
                          const isSpot = spotlightSector === sec.label;
                          const isDimmed = spotlightSector !== null && !isSpot;
                          return (
                            <button
                              key={sec.label}
                              type="button"
                              onMouseEnter={() => setSpotlightSector(sec.label)}
                              onMouseLeave={() => setSpotlightSector(null)}
                              onClick={() => {
                                triggerHaptic(10);
                                setSpotlightSector((cur) => (cur === sec.label ? null : sec.label));
                              }}
                              className={`cursor-pointer w-full flex items-center justify-between gap-2 text-[11px] rounded-lg px-1.5 py-0.5 transition-all duration-150 ${
                                isSpot
                                  ? "opacity-100 scale-[1.01] bg-white/[0.06]"
                                  : isDimmed
                                  ? "opacity-45"
                                  : "sm:group-hover/sectors:opacity-65 hover:!opacity-100 hover:bg-white/[0.04]"
                              }`}
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span
                                  className="h-2.5 w-2.5 rounded-full shrink-0"
                                  style={{ backgroundColor: sec.color }}
                                />
                                <span className="text-zinc-300 truncate">{sec.label}</span>
                              </div>
                              <div className="font-mono tabular-nums text-zinc-200 shrink-0">
                                <span className="font-semibold">{sec.pct.toFixed(1)}%</span>
                                <span className="text-zinc-500 ml-1.5">
                                  {formatStrategyCompact(sec.value, activeStrategy.currency)}
                                </span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Chart 2: Stock Weight Bar Chart */}
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-300">Stock Weight Share</span>
                      {activeStrategy.per_stock_allocation &&
                        simulatorChartsData.totalValue > 0 && (
                          <span className="font-mono tabular-nums text-[10px] text-amber-300">
                            Target ~
                            {(
                              (activeStrategy.per_stock_allocation /
                                simulatorChartsData.totalValue) *
                              100
                            ).toFixed(1)}
                            %
                          </span>
                        )}
                    </div>

                    {(() => {
                      const rows = simulatorChartsData.topWeights;
                      const maxPct = Math.max(
                        10,
                        ...rows.map((r) => r.portfolioSharePct),
                        activeStrategy.per_stock_allocation && simulatorChartsData.totalValue > 0
                          ? (activeStrategy.per_stock_allocation / simulatorChartsData.totalValue) *
                              100
                          : 0
                      );
                      const rowH = 26;
                      const h = Math.max(48, rows.length * rowH + 8);
                      const w = 320;
                      const labelW = 82;
                      const valW = 50;
                      const barAreaW = w - labelW - valW - 8;
                      const targetPct =
                        activeStrategy.per_stock_allocation && simulatorChartsData.totalValue > 0
                          ? (activeStrategy.per_stock_allocation / simulatorChartsData.totalValue) *
                            100
                          : null;
                      const targetX =
                        targetPct !== null
                          ? labelW + Math.min(1, targetPct / maxPct) * barAreaW
                          : null;

                      return (
                        <svg
                          viewBox={`0 0 ${w} ${h}`}
                          className="w-full h-auto text-zinc-400 select-none"
                          role="img"
                          aria-label="Stock weight percentage bar chart"
                        >
                          {targetX !== null && (
                            <line
                              x1={targetX}
                              y1={2}
                              x2={targetX}
                              y2={h - 2}
                              stroke="#F59E0B"
                              strokeOpacity="0.65"
                              strokeDasharray="3 3"
                              strokeWidth="1.2"
                            />
                          )}
                          {rows.map((r, idx) => {
                            const y = 4 + idx * rowH;
                            const bw = Math.max(
                              2,
                              (Math.max(0, r.portfolioSharePct) / maxPct) * barAreaW
                            );
                            const overTarget =
                              targetPct !== null && r.portfolioSharePct > targetPct * 1.35;
                            const isDimmed = spotlightTicker !== null && spotlightTicker !== r.ticker;
                            const isSpot = spotlightTicker === r.ticker;
                            return (
                              <g
                                key={r.ticker}
                                opacity={isDimmed ? 0.35 : 1}
                                className="cursor-pointer transition-opacity duration-150"
                                onMouseEnter={() => setSpotlightTicker(r.ticker)}
                                onMouseLeave={() => setSpotlightTicker(null)}
                                onClick={() => {
                                  triggerHaptic(10);
                                  setSpotlightTicker((cur) => (cur === r.ticker ? null : r.ticker));
                                }}
                              >
                                <text
                                  x={0}
                                  y={y + 15}
                                  fill="currentColor"
                                  fontSize="11"
                                  fontWeight={isSpot ? "800" : "600"}
                                  className="font-mono"
                                >
                                  {r.ticker.slice(0, 9)}
                                </text>
                                <rect
                                  x={labelW}
                                  y={y + 5}
                                  width={barAreaW}
                                  height={12}
                                  rx={4}
                                  fill="currentColor"
                                  fillOpacity={isSpot ? "0.18" : "0.09"}
                                />
                                <rect
                                  x={labelW}
                                  y={y + 5}
                                  width={bw}
                                  height={12}
                                  rx={4}
                                  fill={overTarget ? "#F59E0B" : "#10B981"}
                                />
                                <text
                                  x={w - 2}
                                  y={y + 15}
                                  textAnchor="end"
                                  fill="currentColor"
                                  fontSize="11"
                                  fontWeight={isSpot ? "700" : "400"}
                                  className="font-mono tabular-nums"
                                >
                                  {r.portfolioSharePct.toFixed(1)}%
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>

                  {/* Chart 3: Winners vs. Laggards Diverging P&L Bar */}
                  <div className="md:col-span-2 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-300">
                        Winners vs. Laggards (Unrealized P&amp;L)
                      </span>
                      <span className="font-mono tabular-nums text-[10px] text-zinc-400">
                        {simulatorChartsData.divergingPnl.length} shown
                      </span>
                    </div>

                    {(() => {
                      const rows = simulatorChartsData.divergingPnl;
                      const maxAbs = simulatorChartsData.maxAbsPnl;
                      const rowH = 26;
                      const h = Math.max(48, rows.length * rowH + 8);
                      const w = 320;
                      const labelW = 80;
                      const valW = 68;
                      const chartW = w - labelW - valW - 10;
                      const zeroX = labelW + chartW / 2;
                      const halfW = chartW / 2;

                      return (
                        <svg
                          viewBox={`0 0 ${w} ${h}`}
                          className="w-full h-auto text-zinc-400 select-none"
                          role="img"
                          aria-label="Winners versus laggards unrealized profit and loss diverging bar chart"
                        >
                          <line
                            x1={zeroX}
                            y1={2}
                            x2={zeroX}
                            y2={h - 2}
                            stroke="currentColor"
                            strokeOpacity="0.35"
                            strokeWidth="1"
                          />
                          {rows.map((r, idx) => {
                            const y = 4 + idx * rowH;
                            const pnl = r.unrealizedPnl;
                            const isGain = pnl >= 0;
                            const magW =
                              Math.abs(pnl) > 0
                                ? Math.max(3, (Math.abs(pnl) / maxAbs) * halfW)
                                : 2;
                            const barX = isGain ? zeroX : zeroX - magW;
                            const isDimmed = spotlightTicker !== null && spotlightTicker !== r.ticker;
                            const isSpot = spotlightTicker === r.ticker;
                            return (
                              <g
                                key={r.ticker}
                                opacity={isDimmed ? 0.35 : 1}
                                className="cursor-pointer transition-opacity duration-150"
                                onMouseEnter={() => setSpotlightTicker(r.ticker)}
                                onMouseLeave={() => setSpotlightTicker(null)}
                                onClick={() => {
                                  triggerHaptic(10);
                                  setSpotlightTicker((cur) => (cur === r.ticker ? null : r.ticker));
                                }}
                              >
                                <text
                                  x={0}
                                  y={y + 15}
                                  fill="currentColor"
                                  fontSize="11"
                                  fontWeight={isSpot ? "800" : "600"}
                                  className="font-mono"
                                >
                                  {r.ticker.slice(0, 9)}
                                </text>
                                <rect
                                  x={barX}
                                  y={y + 5}
                                  width={magW}
                                  height={12}
                                  rx={3}
                                  fill={isGain ? "#10B981" : "#F43F5E"}
                                />
                                <text
                                  x={w - 2}
                                  y={y + 15}
                                  textAnchor="end"
                                  fill={isGain ? "#10B981" : "#F43F5E"}
                                  fontSize="11"
                                  fontWeight={isSpot ? "800" : "600"}
                                  className="font-mono tabular-nums"
                                >
                                  {isGain ? "+" : ""}
                                  {formatStrategyCompact(pnl, activeStrategy.currency)}
                                </text>
                              </g>
                            );
                          })}
                        </svg>
                      );
                    })()}
                  </div>
                </div>
              )}

              {/* Theme-Aware SVG Trajectory Chart */}
              <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                    <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
                    <span>Capital vs. Projected Trajectory</span>
                  </span>
                  <div className="flex items-center gap-1 rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5">
                    {([1, 3, 5] as const).map((yr) => (
                      <button
                        key={yr}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setSimYears(yr);
                        }}
                        className={`cursor-pointer min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-[11px] font-mono tabular-nums font-bold transition ${
                          simYears === yr
                            ? "bg-emerald-500 text-black"
                            : "text-zinc-400 hover:text-white"
                        }`}
                      >
                        {yr}Y
                      </button>
                    ))}
                  </div>
                </div>

                {(() => {
                  const pts = simProjection.points;
                  const allVals = pts.flatMap((p) => [p.value, p.capital]);
                  const minV = Math.min(...allVals) * 0.92;
                  const maxV = Math.max(...allVals, minV + 1) * 1.06;
                  const spanV = Math.max(1, maxV - minV);
                  const w = 320;
                  const h = 175;
                  const padL = 62;
                  const padR = 14;
                  const padT = 14;
                  const padB = 30;
                  const plotW = w - padL - padR;
                  const plotH = h - padT - padB;
                  const toX = (idx: number) =>
                    padL + (pts.length > 1 ? (idx / (pts.length - 1)) * plotW : 0);
                  const toY = (val: number) => padT + plotH - ((val - minV) / spanV) * plotH;

                  const linePath = pts
                    .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`)
                    .join(" ");
                  const areaPath = `${linePath} L${toX(pts.length - 1).toFixed(1)},${(
                    padT + plotH
                  ).toFixed(1)} L${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
                  const baseY = toY(simCapital);
                  const isGain = simProjection.projectedProfit >= 0;
                  const strokeCol = isGain ? "#10B981" : "#F43F5E";
                  const lastPt = pts[pts.length - 1];

                  return (
                    <svg
                      viewBox={`0 0 ${w} ${h}`}
                      className="w-full h-auto text-zinc-400 select-none"
                      role="img"
                      aria-label="Simulated capital versus projected value chart"
                    >
                      <defs>
                        <linearGradient id="simAreaGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor={strokeCol} stopOpacity="0.28" />
                          <stop offset="100%" stopColor={strokeCol} stopOpacity="0.02" />
                        </linearGradient>
                      </defs>

                      {[0, 0.5, 1].map((frac) => {
                        const y = padT + plotH * (1 - frac);
                        const tickVal = minV + spanV * frac;
                        return (
                          <g key={frac}>
                            <line
                              x1={padL}
                              y1={y}
                              x2={w - padR}
                              y2={y}
                              stroke="currentColor"
                              strokeOpacity="0.16"
                              strokeWidth="1"
                            />
                            <text
                              x={padL - 6}
                              y={y + 4}
                              textAnchor="end"
                              fill="currentColor"
                              fontSize="11"
                              className="font-mono tabular-nums"
                            >
                              {formatStrategyCompact(tickVal, activeStrategy.currency)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Baseline Capital Dashed Line */}
                      <line
                        x1={padL}
                        y1={baseY}
                        x2={w - padR}
                        y2={baseY}
                        stroke="currentColor"
                        strokeOpacity="0.45"
                        strokeDasharray="4 4"
                        strokeWidth="1.25"
                      />

                      {/* Area & Projected Curve */}
                      <path d={areaPath} fill="url(#simAreaGrad)" />
                      <path
                        d={linePath}
                        fill="none"
                        stroke={strokeCol}
                        strokeWidth="2.5"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />

                      {/* End Marker */}
                      {lastPt && (
                        <circle
                          cx={toX(pts.length - 1)}
                          cy={toY(lastPt.value)}
                          r="4"
                          fill={strokeCol}
                        />
                      )}

                      {/* X-Axis Labels */}
                      {pts.map((p, idx) => (
                        <text
                          key={p.label}
                          x={toX(idx)}
                          y={h - 8}
                          textAnchor={
                            idx === 0 ? "start" : idx === pts.length - 1 ? "end" : "middle"
                          }
                          fill="currentColor"
                          fontSize="11"
                          className="font-mono tabular-nums"
                        >
                          {p.label}
                        </text>
                      ))}
                    </svg>
                  );
                })()}
              </div>

              {/* Interactive Sliders + Thumb-Safe Live Floating Readout Pills */}
              <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4 space-y-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
                      <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
                      <span>Simulated Capital</span>
                    </span>
                    <span className="font-mono tabular-nums font-bold text-white">
                      {formatStrategyMoney(simCapital, activeStrategy.currency)}
                    </span>
                  </div>

                  {(() => {
                    const capFrac = Math.min(
                      1,
                      Math.max(
                        0,
                        (simCapital - simBounds.min) / Math.max(1, simBounds.max - simBounds.min)
                      )
                    );
                    const pillLeft = `clamp(42px, calc(${(capFrac * 100).toFixed(2)}% + ${(
                      8 -
                      capFrac * 16
                    ).toFixed(2)}px), calc(100% - 42px))`;
                    return (
                      <div className="relative pt-1 pb-1">
                        <AnimatePresence>
                          {activeSlider === "capital" && (
                            <motion.div
                              initial={{ opacity: 0, y: 6, scale: 0.92 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.92 }}
                              transition={{ type: "spring", stiffness: 420, damping: 28 }}
                              style={{ left: pillLeft }}
                              className="pointer-events-none absolute -top-9 z-20 -translate-x-1/2 whitespace-nowrap rounded-full liquid-glass border-emerald-400/50 px-2.5 py-1 text-[11px] font-mono font-bold tabular-nums text-white shadow-lg"
                            >
                              {formatStrategyMoney(simCapital, activeStrategy.currency)}
                            </motion.div>
                          )}
                        </AnimatePresence>
                        <div className="relative flex items-center">
                          <div className="pointer-events-none absolute inset-x-0 h-2 rounded-full sunset-horizon-track overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                              style={{ width: `${(capFrac * 100).toFixed(1)}%` }}
                            />
                          </div>
                          <input
                            type="range"
                            min={simBounds.min}
                            max={simBounds.max}
                            step={simBounds.step}
                            value={simCapital}
                            onPointerDown={() => setActiveSlider("capital")}
                            onPointerUp={() => setActiveSlider(null)}
                            onPointerCancel={() => setActiveSlider(null)}
                            onTouchStart={() => setActiveSlider("capital")}
                            onTouchEnd={() => setActiveSlider(null)}
                            onFocus={() => setActiveSlider("capital")}
                            onBlur={() => setActiveSlider(null)}
                            onChange={(e) => setSimCapital(Number(e.target.value))}
                            aria-label="Simulated investment capital"
                            className="relative z-10 w-full accent-emerald-500 cursor-pointer h-5 bg-transparent"
                          />
                        </div>
                      </div>
                    );
                  })()}

                  <div className="flex flex-wrap items-center gap-1.5 pt-1">
                    {(() => {
                      const curBase =
                        activeSummary.activeCostBasis > 0
                          ? activeSummary.activeCostBasis
                          : simBounds.fallbackCap;
                      const clampSnap = (v: number) =>
                        Math.min(
                          simBounds.max,
                          Math.max(simBounds.min, Math.round(v / simBounds.step) * simBounds.step)
                        );
                      const presets = simBounds.isUs
                        ? [
                            { label: "Current", val: clampSnap(curBase) },
                            { label: "$2k", val: 2000 },
                            { label: "$10k", val: 10000 },
                            { label: "2x", val: clampSnap(curBase * 2) },
                          ]
                        : [
                            { label: "Current", val: clampSnap(curBase) },
                            { label: "1L", val: 100000 },
                            { label: "5L", val: 500000 },
                            { label: "2x", val: clampSnap(curBase * 2) },
                          ];
                      return presets.map((preset) => {
                        const active = simCapital === preset.val;
                        return (
                          <button
                            key={preset.label}
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              setSimCapital(preset.val);
                            }}
                            className={`cursor-pointer min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition ${
                              active
                                ? "bg-emerald-500 text-black border-emerald-400"
                                : "bg-[#16161A] border-white/[0.08] text-zinc-300 hover:text-white"
                            }`}
                          >
                            {preset.label}
                          </button>
                        );
                      });
                    })()}
                  </div>
                </div>

                {/* Assumed Annual Return % */}
                <div className="space-y-2 pt-2 border-t border-white/[0.06]">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-zinc-300">Assumed Annual Return</span>
                    <span
                      className={`font-mono tabular-nums font-bold ${
                        simReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {simReturnPct >= 0 ? "+" : ""}
                      {simReturnPct.toFixed(1)}% / yr
                    </span>
                  </div>
                  {(() => {
                    const retFrac = Math.min(1, Math.max(0, (simReturnPct - -30) / 90));
                    const pillLeft = `clamp(38px, calc(${(retFrac * 100).toFixed(2)}% + ${(
                      8 -
                      retFrac * 16
                    ).toFixed(2)}px), calc(100% - 38px))`;
                    return (
                      <div className="relative pt-1 pb-1">
                        <AnimatePresence>
                          {activeSlider === "return" && (
                            <motion.div
                              initial={{ opacity: 0, y: 6, scale: 0.92 }}
                              animate={{ opacity: 1, y: 0, scale: 1 }}
                              exit={{ opacity: 0, y: 4, scale: 0.92 }}
                              transition={{ type: "spring", stiffness: 420, damping: 28 }}
                              style={{ left: pillLeft }}
                              className={`pointer-events-none absolute -top-9 z-20 -translate-x-1/2 whitespace-nowrap rounded-full liquid-glass px-2.5 py-1 text-[11px] font-mono font-bold tabular-nums shadow-lg ${
                                simReturnPct >= 0
                                  ? "border-emerald-400/50 text-emerald-300"
                                  : "border-rose-400/50 text-rose-300"
                              }`}
                            >
                              {simReturnPct >= 0 ? "+" : ""}
                              {simReturnPct.toFixed(1)}%
                            </motion.div>
                          )}
                        </AnimatePresence>
                        <div className="relative flex items-center">
                          <div className="pointer-events-none absolute inset-x-0 h-2 rounded-full sunset-horizon-track overflow-hidden">
                            <div
                              className={`h-full rounded-full ${
                                simReturnPct >= 0
                                  ? "bg-gradient-to-r from-amber-400 to-emerald-400"
                                  : "bg-gradient-to-r from-rose-500 to-amber-400"
                              }`}
                              style={{ width: `${(retFrac * 100).toFixed(1)}%` }}
                            />
                          </div>
                          <input
                            type="range"
                            min={-30}
                            max={60}
                            step={0.5}
                            value={simReturnPct}
                            onPointerDown={() => setActiveSlider("return")}
                            onPointerUp={() => setActiveSlider(null)}
                            onPointerCancel={() => setActiveSlider(null)}
                            onTouchStart={() => setActiveSlider("return")}
                            onTouchEnd={() => setActiveSlider(null)}
                            onFocus={() => setActiveSlider("return")}
                            onBlur={() => setActiveSlider(null)}
                            onChange={(e) => setSimReturnPct(Number(e.target.value))}
                            aria-label="Assumed annual return percentage"
                            className="relative z-10 w-full accent-emerald-500 cursor-pointer h-5 bg-transparent"
                          />
                        </div>
                      </div>
                    );
                  })()}
                </div>
              </div>

              {/* Projected Outcomes */}
              <div
                className={`grid gap-3 ${
                  simProjection.estimatedSlots !== null
                    ? "grid-cols-1 sm:grid-cols-3"
                    : "grid-cols-2"
                }`}
              >
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
                  <div className="text-[11px] text-zinc-400">
                    Projected {simProjection.projectedProfit >= 0 ? "Profit" : "Loss"} ({simYears}Y)
                  </div>
                  <div
                    className={`text-lg font-bold font-mono tabular-nums mt-0.5 truncate ${
                      simProjection.projectedProfit >= 0 ? "text-emerald-400" : "text-rose-400"
                    }`}
                  >
                    {simProjection.projectedProfit >= 0 ? "+" : ""}
                    {formatStrategyMoney(simProjection.projectedProfit, activeStrategy.currency)}
                  </div>
                </div>

                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
                  <div className="text-[11px] text-zinc-400">Projected Total ({simYears}Y)</div>
                  <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5 truncate">
                    {formatStrategyMoney(simProjection.projectedTotal, activeStrategy.currency)}
                  </div>
                  {activeStrategy.market === "US" && effectiveUsdInr && (
                    <div className="text-[11px] font-mono tabular-nums text-amber-300 truncate">
                      ≈ {formatINR(simProjection.projectedTotal * effectiveUsdInr)}
                    </div>
                  )}
                </div>

                {simProjection.estimatedSlots !== null && activeStrategy.per_stock_allocation && (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
                    <div className="text-[11px] text-zinc-400">Estimated Stock Slots</div>
                    <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                      {simProjection.estimatedSlots} slots
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                      @{" "}
                      {formatStrategyMoney(
                        activeStrategy.per_stock_allocation,
                        activeStrategy.currency
                      )}
                      /stock
                    </div>
                  </div>
                )}
              </div>

              {/* Footer */}
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                <span className="text-[11px] text-zinc-500">
                  Swipe down at top or tap Overview to return
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setViewMode("overview");
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap font-semibold text-emerald-400"
                >
                  ↓ Overview
                </button>
              </div>
            </motion.div>
          )}
          </AnimatePresence>
        </div>
      )}

      {/* HOP 2: FAST EOD ACTION SHEET (Rendered via Portal to avoid transformed-parent clipping) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {actionSheetOpen && effectiveSheetStrategy && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setActionSheetOpen(false)}
                className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
              >
                <motion.div
                  initial={{ y: 48, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 48, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg max-h-[88dvh] flex flex-col overflow-hidden liquid-glass rounded-t-3xl sm:rounded-3xl"
                >
                  <motion.div
                    onPanEnd={(_, info) => {
                      if (info.offset.y > 55 && Math.abs(info.offset.y) > Math.abs(info.offset.x)) {
                        triggerHaptic(10);
                        setActionSheetOpen(false);
                      }
                    }}
                    className="touch-none shrink-0 px-5 pt-4 pb-3 sm:px-6 sm:pt-5 border-b border-white/[0.08] space-y-2"
                  >
                    <div className="mx-auto h-1 w-10 rounded-full bg-zinc-500/40 sm:hidden" />
                    <div className="flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                          {editingTrade ? "Edit Action" : "Log EOD Action"}
                        </span>
                        <h3 className="text-base font-bold text-white truncate">
                          {sheetStrategyState.needsUserPick
                            ? "Select Target Strategy"
                            : tradeTargetStrategyId === "__manual__"
                            ? "Manual Hold — India (₹)"
                            : `${effectiveSheetStrategy.name} (${effectiveSheetStrategy.currency === "USD" ? "$" : "₹"})`}
                        </h3>
                      </div>
                      <button
                        type="button"
                        aria-label="Close action sheet"
                        onClick={() => setActionSheetOpen(false)}
                        className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  </motion.div>

                  <form
                    onSubmit={handleSaveTrade}
                    onTouchStart={(e) => {
                      if (e.touches.length !== 1) return;
                      const t = e.touches[0];
                      actionSheetTouchRef.current = {
                        startX: t.clientX,
                        startY: t.clientY,
                        startedAtTop: e.currentTarget.scrollTop <= 2,
                      };
                    }}
                    onTouchEnd={(e) => {
                      const st = actionSheetTouchRef.current;
                      if (!st.startedAtTop || e.currentTarget.scrollTop > 2) return;
                      const t = e.changedTouches[0];
                      if (!t) return;
                      const deltaY = t.clientY - st.startY;
                      const deltaX = Math.abs(t.clientX - st.startX);
                      if (deltaY > 65 && deltaY > deltaX * 1.2) {
                        triggerHaptic(10);
                        setActionSheetOpen(false);
                      }
                    }}
                    className="flex-1 overflow-y-auto overscroll-contain px-5 pt-4 sm:px-6 space-y-4"
                  >
                {/* Action Type Pills */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400">Action</label>
                  <div className="flex flex-wrap gap-1.5">
                    {TRADE_ACTIONS.map((act) => {
                      const active = tradeAction === act.value;
                      return (
                        <button
                          key={act.value}
                          type="button"
                          onClick={() => handleSelectActionType(act.value)}
                          className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                            active
                              ? "bg-emerald-500 text-black border-emerald-400"
                              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                          }`}
                        >
                          {act.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Smart Target Strategy Routing / Selector */}
                {!editingTrade && (
                  <div className="space-y-1.5">
                    {sheetStrategyState.mode === "auto_single" && sheetStrategyState.resolvedStrategy ? (
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-300">Auto-routed Strategy</span>
                        <span className="font-bold text-emerald-300 truncate">
                          {sheetStrategyState.resolvedStrategy.name}
                        </span>
                      </div>
                    ) : sheetStrategyState.mode === "pick_matching" ? (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-2">
                        <div className="text-[11px] font-semibold text-amber-300">
                          {tradeTicker.trim().toUpperCase()} is held in {sheetStrategyState.tickerMatches.length} strategies — pick which strategy to log under:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sheetStrategyState.tickerMatches.map(({ strategy: st, holding: h }) => {
                            const selected = tradeTargetStrategyId === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setTradeTargetStrategyId(st.id);
                                  if (tradeAction === "FULL_EXIT") {
                                    setTradeQty(formatQty(h.quantity));
                                  } else if (tradeAction === "DIVIDEND" && dividendMode === "per_unit") {
                                    setTradeQty(formatQty(h.quantity));
                                  }
                                }}
                                className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                                  selected
                                    ? "bg-emerald-500 text-black border-emerald-400 font-bold"
                                    : "bg-[#0D0D0F] border-white/10 text-zinc-200 hover:border-emerald-500/40"
                                }`}
                              >
                                <span className="truncate max-w-[180px]">{st.name}</span>
                                <span className="font-mono text-[10px] opacity-80 tabular-nums">
                                  ({formatQty(h.quantity)})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (() => {
                      const selectedStrategyValue =
                        tradeTargetStrategyId === manualDefaultStrategy?.id
                          ? "__manual__"
                          : tradeTargetStrategyId ||
                            (actionSheetFromHome ||
                            effectiveSheetStrategy.id === manualDefaultStrategy?.id
                              ? "__manual__"
                              : effectiveSheetStrategy.id);
                      const selectedStrategyObj =
                        selectedStrategyValue === "__manual__"
                          ? null
                          : strategies.find((s) => s.id === selectedStrategyValue) ?? null;
                      const triggerLabel =
                        selectedStrategyValue === "__manual__"
                          ? "Manual Hold — India"
                          : selectedStrategyObj?.name || "Manual Hold — India";
                      const triggerSource =
                        selectedStrategyValue === "__manual__"
                          ? "Manual"
                          : selectedStrategyObj?.source_group || "Manual";
                      const triggerCurrency =
                        selectedStrategyValue === "__manual__"
                          ? "INR"
                          : selectedStrategyObj?.currency || "INR";

                      return (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-zinc-400 block">
                            Target Strategy {tradeAction === "BUY" ? "(or Manual Bucket)" : ""}
                          </span>
                          <button
                            id="trade-target-strategy"
                            type="button"
                            aria-expanded={strategyPickerOpen}
                            onClick={() => {
                              triggerHaptic(10);
                              setStrategyPickerOpen((v) => !v);
                            }}
                            className={`cursor-pointer w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border px-3 py-2 flex items-center justify-between gap-2 text-left transition ${
                              strategyPickerOpen
                                ? "border-emerald-500/50 ring-1 ring-emerald-500/20"
                                : "border-white/10 hover:border-white/20"
                            }`}
                          >
                            <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-white truncate">
                                {triggerLabel}
                              </span>
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300 shrink-0">
                                {triggerSource}
                              </span>
                              <span className="rounded-full bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-300 shrink-0">
                                {triggerCurrency}
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                                strategyPickerOpen ? "rotate-180 text-emerald-400" : ""
                              }`}
                            />
                          </button>

                          <AnimatePresence initial={false}>
                            {strategyPickerOpen && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className="overflow-hidden"
                              >
                                <div
                                  role="listbox"
                                  aria-label="Choose target strategy"
                                  className="max-h-56 overflow-y-auto overscroll-contain rounded-2xl bg-[#0D0D0F] border border-white/10 p-1.5 space-y-1"
                                >
                                  {[
                                    {
                                      id: "__manual__",
                                      name: "Manual Hold — India",
                                      sourceGroup: "Manual",
                                      currency: "INR",
                                    },
                                    ...strategies
                                      .filter((s) => s.id !== manualDefaultStrategy?.id)
                                      .map((s) => ({
                                        id: s.id,
                                        name: s.name,
                                        sourceGroup: s.source_group || "Custom",
                                        currency: s.currency || (s.market === "US" ? "USD" : "INR"),
                                      })),
                                  ].map((opt) => {
                                    const isSelected = selectedStrategyValue === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                          triggerHaptic(10);
                                          setTradeTargetStrategyId(opt.id);
                                          setStrategyPickerOpen(false);
                                        }}
                                        className={`cursor-pointer w-full min-h-[42px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left border transition ${
                                          isSelected
                                            ? "bg-emerald-500/15 border-emerald-500/40 text-white"
                                            : "bg-transparent border-transparent text-zinc-300 hover:bg-white/[0.05] hover:text-white"
                                        }`}
                                      >
                                        <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                          <span className="text-xs font-semibold truncate max-w-full">
                                            {opt.name}
                                          </span>
                                          <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold border shrink-0 ${
                                              opt.sourceGroup === "Manual"
                                                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                                                : opt.sourceGroup === "InvestingPro"
                                                ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                                                : "bg-white/[0.06] border-white/10 text-zinc-300"
                                            }`}
                                          >
                                            {opt.sourceGroup}
                                          </span>
                                          <span className="rounded-full bg-white/[0.05] border border-white/10 px-1.5 py-0.5 text-[10px] font-mono tabular-nums text-zinc-400 shrink-0">
                                            {opt.currency}
                                          </span>
                                        </div>
                                        {isSelected && (
                                          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Ticker & Stock / Sector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">
                      Ticker Symbol
                    </label>
                    <input
                      required
                      value={tradeTicker}
                      onChange={(e) => setTradeTicker(e.target.value.toUpperCase())}
                      placeholder={effectiveSheetStrategy.market === "US" ? "e.g., AAPL" : "e.g., TCS"}
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono uppercase text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">
                      Stock / Sector (optional)
                    </label>
                    <input
                      value={tradeStockName}
                      onChange={(e) => setTradeStockName(e.target.value)}
                      placeholder="Optional company or sector"
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Compact Holding Picker Toggle & Up to 6 Matching Open Holdings */}
                {quickPickHoldingsForSheet.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-expanded={showHoldingPicker}
                        onClick={() => {
                          triggerHaptic(10);
                          setShowHoldingPicker((v) => !v);
                        }}
                        className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                          showHoldingPicker
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                            : "bg-[#0D0D0F] border-white/10 text-zinc-300 hover:text-white"
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Pick Holding ({quickPickHoldingsForSheet.length})</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showHoldingPicker ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {tradeTicker.trim().length > 0 && matchedQuickPickHoldings.length > 0 && (
                        <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                          Top {matchedQuickPickHoldings.length} match{matchedQuickPickHoldings.length === 1 ? "" : "es"}
                        </span>
                      )}
                    </div>

                    {(showHoldingPicker || tradeTicker.trim().length > 0) &&
                      matchedQuickPickHoldings.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {matchedQuickPickHoldings.map(
                            ({ holding: h, totalQty, strategyBadge }) => {
                              const selected = tradeTicker.trim().toUpperCase() === h.ticker;
                              return (
                                <button
                                  key={h.ticker}
                                  type="button"
                                  onClick={() => handlePickHoldingChip(h)}
                                  className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs border transition ${
                                    selected
                                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                      : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                                  }`}
                                >
                                  <span className="font-mono font-bold">{h.ticker}</span>
                                  <span className="font-mono text-[10px] text-zinc-400 tabular-nums">
                                    ×{formatQty(totalQty)}
                                  </span>
                                  <span className="rounded-md bg-white/[0.06] border border-white/10 px-1.5 py-0.5 text-[10px] text-zinc-300 truncate max-w-[96px]">
                                    {strategyBadge}
                                  </span>
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}
                  </div>
                )}

                {selectedHoldingForSheet && (
                  <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-zinc-300">
                      Held: <strong className="text-white">{formatQty(selectedHoldingForSheet.quantity)}</strong>{" "}
                      @ {formatStrategyMoney(selectedHoldingForSheet.avgCost, effectiveSheetStrategy.currency, true)}
                    </span>
                    {(tradeAction === "PARTIAL_EXIT" || tradeAction === "FULL_EXIT") && (
                      <button
                        type="button"
                        onClick={() => setTradeQty(formatQty(selectedHoldingForSheet.quantity))}
                        className="cursor-pointer font-semibold text-emerald-400"
                      >
                        Use Full Qty
                      </button>
                    )}
                  </div>
                )}

                {/* Dividend Clarity Mode Switch */}
                {tradeAction === "DIVIDEND" && (
                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-zinc-400">Dividend Mode</span>
                    <div className="inline-flex rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5 gap-1">
                      <button
                        type="button"
                        onClick={() => handleSelectDividendMode("per_unit")}
                        className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dividendMode === "per_unit"
                            ? "bg-emerald-500 text-black font-bold"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        Per Unit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleSelectDividendMode("total_payout")}
                        className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dividendMode === "total_payout"
                            ? "bg-emerald-500 text-black font-bold"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        Total Payout
                      </button>
                    </div>
                  </div>
                )}

                {/* Qty & Price */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      {tradeAction === "DIVIDEND"
                        ? dividendMode === "total_payout"
                          ? "Units (1 = Lump Sum)"
                          : "Units (Shares)"
                        : "Quantity"}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0.000001}
                      required
                      value={tradeQty}
                      onChange={(e) => setTradeQty(e.target.value)}
                      placeholder="0"
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      {tradeAction === "DIVIDEND"
                        ? dividendMode === "total_payout"
                          ? `Total Payout (${effectiveSheetStrategy.currency})`
                          : `Div / Unit (${effectiveSheetStrategy.currency})`
                        : `Price (${effectiveSheetStrategy.currency})`}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      required
                      value={tradePrice}
                      onChange={(e) => setTradePrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                </div>

                {/* Date & Optional USD->INR FX */}
                <div
                  className={`grid gap-3 ${
                    effectiveSheetStrategy.market === "US" ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">Trade Date</label>
                    <input
                      type="date"
                      required
                      value={tradeDate}
                      onChange={(e) => setTradeDate(e.target.value)}
                      className="appearance-none w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  {effectiveSheetStrategy.market === "US" && (
                    <div className="space-y-1 min-w-0">
                      <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                        USD → INR FX
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min={0}
                        value={tradeFxInr}
                        onChange={(e) => setTradeFxInr(e.target.value)}
                        placeholder={effectiveUsdInr ? String(effectiveUsdInr) : "e.g., 85.0"}
                        className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                      />
                    </div>
                  )}
                </div>

                {/* Note */}
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Note (optional)</label>
                  <input
                    value={tradeNote}
                    onChange={(e) => setTradeNote(e.target.value)}
                    placeholder="Optional trade note"
                    className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Live Value Summary */}
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Estimated Total</span>
                  <div className="text-right font-mono tabular-nums">
                    <span className="font-bold text-white">
                      {formatStrategyMoney(draftOrderTotal, effectiveSheetStrategy.currency, true)}
                    </span>
                    {effectiveSheetStrategy.market === "US" &&
                      parseOptionalPositive(tradeFxInr) &&
                      draftOrderTotal > 0 && (
                        <div className="text-[10px] text-amber-300">
                          ≈ {formatINR(draftOrderTotal * (parseOptionalPositive(tradeFxInr) || 0))}
                        </div>
                      )}
                  </div>
                </div>

                <div className="sticky bottom-0 -mx-5 sm:-mx-6 px-5 sm:px-6 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))] bg-[#16161A] backdrop-blur-md border-t border-white/[0.08] flex items-center gap-2 z-10">
                  <button
                    type="button"
                    onClick={() => setActionSheetOpen(false)}
                    className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={sheetStrategyState.needsUserPick}
                    className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm disabled:opacity-50"
                  >
                    {sheetStrategyState.needsUserPick
                      ? "Select Strategy Above"
                      : editingTrade
                      ? "Update Action"
                      : "Save Action"}
                  </button>
                </div>
                  </form>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* ADD / EDIT STRATEGY MODAL (BottomSheet with dvh, safe-area padding & pull-down dismissal) */}
      <BottomSheet
        open={strategyModalOpen}
        onClose={() => setStrategyModalOpen(false)}
        onSubmit={handleSaveStrategy}
        ariaLabel={editingStrategy ? `Edit Strategy — ${editingStrategy.name}` : "New Strategy"}
        maxWidthClass="max-w-lg"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              {editingStrategy ? "Edit Strategy" : "New Strategy"}
            </span>
            <h3 className="text-base font-bold text-white">
              {editingStrategy ? editingStrategy.name : "Strategy Configuration"}
            </h3>
          </div>
          <button
            type="button"
            aria-label="Close strategy modal"
            onClick={() => setStrategyModalOpen(false)}
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-3.5">
                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Strategy Name</label>
                  <input
                    required
                    value={stratName}
                    onChange={(e) => setStratName(e.target.value)}
                    placeholder="e.g., Bharat Momentum"
                    className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Source Group Quick Chips + Custom Input */}
                <div className="space-y-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Source Group</label>
                  <div className="flex flex-wrap gap-1.5">
                    {SOURCE_GROUP_PRESETS.map((g) => {
                      const active = stratSourceGroup === g;
                      return (
                        <button
                          key={g}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setStratSourceGroup(g);
                          }}
                          className={`cursor-pointer min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                            active
                              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                          }`}
                        >
                          {g}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={stratSourceGroup}
                    onChange={(e) => setStratSourceGroup(e.target.value)}
                    placeholder="Custom source"
                    className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Broker Quick Chips + Custom Input */}
                <div className="space-y-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Broker</label>
                  <div className="flex flex-wrap gap-1.5">
                    {BROKER_PRESETS.map((b) => {
                      const active = stratBroker === b;
                      return (
                        <button
                          key={b}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setStratBroker(b);
                          }}
                          className={`cursor-pointer min-h-[38px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                            active
                              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                          }`}
                        >
                          {b}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={stratBroker}
                    onChange={(e) => setStratBroker(e.target.value)}
                    placeholder="Custom broker"
                    className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Market */}
                <div className="space-y-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Market</label>
                  <div className="grid grid-cols-2 gap-2">
                    {(["IN", "US"] as const).map((mkt) => (
                      <button
                        key={mkt}
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          setStratMarket(mkt);
                          setStratCurrency(mkt === "US" ? "USD" : "INR");
                        }}
                        className={`cursor-pointer min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold border transition ${
                          stratMarket === mkt
                            ? "bg-emerald-500 text-black border-emerald-400"
                            : "bg-[#0D0D0F] border-white/10 text-zinc-300"
                        }`}
                      >
                        {mkt === "IN" ? (
                          <Coins className="h-3.5 w-3.5" />
                        ) : (
                          <Globe className="h-3.5 w-3.5" />
                        )}
                        <span>{mkt === "IN" ? "IN (INR ₹)" : "US (USD $)"}</span>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Strategy Type Quick Chips + Custom Input */}
                <div className="space-y-1.5 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Strategy Type</label>
                  <div className="flex flex-wrap gap-1.5">
                    {STRATEGY_TYPE_PRESETS.map((t) => {
                      const active = stratType === t;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setStratType(t);
                          }}
                          className={`cursor-pointer min-h-[38px] rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
                            active
                              ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                          }`}
                        >
                          {t}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    value={stratType}
                    onChange={(e) => setStratType(e.target.value)}
                    placeholder="Custom type"
                    className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Budget Cap & Per-Stock Allocation */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      Budget ({stratCurrency})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={stratBudget}
                      onChange={(e) => setStratBudget(e.target.value)}
                      placeholder={stratCurrency === "USD" ? "e.g., 2,000" : "e.g., 1,00,000"}
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      Per-Stock ({stratCurrency})
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      min={0}
                      value={stratPerStock}
                      onChange={(e) => setStratPerStock(e.target.value)}
                      placeholder={stratCurrency === "USD" ? "e.g., 250" : "e.g., 5,000"}
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                </div>

                {/* Review Date & Status */}
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      Review End Date
                    </label>
                    <input
                      type="date"
                      value={stratReviewEnd}
                      onChange={(e) => setStratReviewEnd(e.target.value)}
                      className="appearance-none w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      Status
                    </label>
                    <FinTrackSelect
                      label="Status"
                      value={stratStatus}
                      onChange={(val) => setStratStatus(val as StrategyStatus)}
                      triggerClassName="text-xs font-semibold"
                      options={[
                        { value: "active", label: "Active", swatch: "#10B981" },
                        { value: "paused", label: "Paused", swatch: "#F59E0B" },
                        { value: "completed", label: "Completed", swatch: "#71717A" },
                      ]}
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-2">
                  {editingStrategy && (
                    <button
                      type="button"
                      onClick={() => void handleDeleteStrategy()}
                      className={`cursor-pointer min-h-[44px] rounded-2xl px-4 text-xs font-bold border transition ${
                        confirmDeleteStrategy
                          ? "bg-rose-500 text-white border-rose-400"
                          : "bg-rose-500/15 border-rose-500/35 text-rose-300"
                      }`}
                    >
                      {confirmDeleteStrategy ? "Tap to Delete" : "Delete"}
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setStrategyModalOpen(false)}
                    className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm"
                  >
                    {editingStrategy ? "Save Changes" : "Create Strategy"}
                  </button>
                </div>
        </div>
      </BottomSheet>
    </div>
  );
}
