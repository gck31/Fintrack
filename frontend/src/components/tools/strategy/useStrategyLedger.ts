"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
import { nowUtcIso } from "@/lib/format";
import {
  computeCrossStrategyOverlap,
  computeStrategySummary,
  fetchStrategyQuotesFromApi,
  formatQty,
  inferHoldingSector,
  sortHoldings,
  type HoldingSortKey,
  type SortDirection,
  type StrategyHoldingSummary,
} from "@/lib/strategyLedger";
import { emitAmbientActivity, syncWithServer } from "@/lib/sync";
import {
  dispatchLocalChange,
  parseOptionalPositive,
  parsePositiveNum,
  SECTOR_PALETTE,
  SESSION_STATE_KEY,
  slugifyId,
  todayDateStr,
  triggerHaptic,
  USD_INR_STORAGE_KEY,
  type DividendInputMode,
  type HoldingsTab,
  type QuickPickHolding,
  type SheetStrategyState,
  type SimulatorChartsData,
  type ToastState,
  type ViewMode,
} from "./strategyHelpers";

export function useStrategyLedger({
  autoOpenAction = false,
  focusTicker = null,
}: {
  autoOpenAction?: boolean;
  focusTicker?: string | null;
}) {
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
  const [toast, setToast] = useState<ToastState | null>(null);

  // Action Sheet state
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

  // Inline Manual CMP edit state
  const [editingCmpTicker, setEditingCmpTicker] = useState<string | null>(null);
  const [cmpDraft, setCmpDraft] = useState("");

  // Trade delete 2-tap confirmation
  const [confirmDeleteTradeId, setConfirmDeleteTradeId] = useState<string | null>(null);
  const confirmDeleteTradeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmDeleteTradeTimerRef.current) clearTimeout(confirmDeleteTradeTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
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

  // Spotlight state
  const [spotlightTicker, setSpotlightTicker] = useState<string | null>(
    focusTicker ? focusTicker.trim().toUpperCase() : null
  );
  const [spotlightSector, setSpotlightSector] = useState<string | null>(null);

  const showToast = useCallback(
    (text: string, tone: "emerald" | "amber" | "rose" = "emerald") => {
      setToast({ text, tone });
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      toastTimerRef.current = setTimeout(
        () => setToast((cur) => (cur?.text === text ? null : cur)),
        3200
      );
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
    setSpotlightSector(null);
  }, [selectedStrategyId]);

  // Register Strategy Ledger sub-screen & CMP editor layers on global LIFO back-stack
  // (ActionSheet and FormSheet register their own step-keyed layers at priority 30/35)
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

  const simulatorChartsData: SimulatorChartsData = useMemo(() => {
    if (!activeSummary) {
      return {
        sectors: [],
        totalValue: 0,
        topWeights: [],
        divergingPnl: [],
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
      byPnlDesc.length <= 10 ? byPnlDesc : [...byPnlDesc.slice(0, 5), ...byPnlDesc.slice(-5)];
    const maxAbsPnl = Math.max(1, ...divergingPnl.map((h) => Math.abs(h.unrealizedPnl)));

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
    const estimatedSlots = perStock && perStock > 0 ? Math.floor(simCapital / perStock) : null;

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

  const sheetStrategyState: SheetStrategyState = useMemo(() => {
    const tk = tradeTicker.trim().toUpperCase();
    const tickerMatches = tk
      ? allSummaries
          .map((sum) => {
            const h = sum.holdings.find((x) => x.ticker === tk);
            return h ? { strategy: sum.strategy, holding: h } : null;
          })
          .filter(
            (x): x is { strategy: InvestmentStrategyRecord; holding: StrategyHoldingSummary } =>
              Boolean(x)
          )
      : [];

    if (editingTrade) {
      const strat =
        strategies.find((s) => s.id === editingTrade.strategy_id) ??
        activeStrategy ??
        manualDefaultStrategy;
      return {
        mode: "editing",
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
          mode: "auto_single",
          tickerMatches,
          resolvedStrategy: tickerMatches[0].strategy,
          needsUserPick: false,
        };
      }
      if (tickerMatches.length > 1) {
        const picked = tickerMatches.find((m) => m.strategy.id === tradeTargetStrategyId);
        return {
          mode: "pick_matching",
          tickerMatches,
          resolvedStrategy: picked ? picked.strategy : null,
          needsUserPick: !picked,
        };
      }
    }

    if (
      tradeTargetStrategyId === "__manual__" ||
      (tradeTargetStrategyId === "" && actionSheetFromHome)
    ) {
      return {
        mode: tradeAction === "BUY" ? "pick_buy" : "pick_any",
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
      mode: tradeAction === "BUY" ? "pick_buy" : "pick_any",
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

  const quickPickHoldingsForSheet: QuickPickHolding[] = useMemo(() => {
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
    const byTicker = new Map<string, QuickPickHolding>();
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
    if (!q) return quickPickHoldingsForSheet.slice(0, 6);
    const prefixMatches: QuickPickHolding[] = [];
    const substringMatches: QuickPickHolding[] = [];
    for (const item of quickPickHoldingsForSheet) {
      const tk = item.holding.ticker.toUpperCase();
      const nm = (item.holding.stockName || "").toUpperCase();
      if (tk.startsWith(q)) prefixMatches.push(item);
      else if (tk.includes(q) || nm.includes(q)) substringMatches.push(item);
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
        setDividendMode("per_unit");
        setTradeQty(existingHolding ? formatQty(existingHolding.quantity) : "1");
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
        if (currentMatch) effectiveHolding = currentMatch.holding;
        else setTradeTargetStrategyId("");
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

  const handleSaveTrade = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedTicker = tradeTicker.trim().toUpperCase();
    if (!cleanedTicker) return false;
    if (sheetStrategyState.needsUserPick) {
      showToast("Select which strategy to log this action under", "amber");
      return false;
    }

    const qtyVal = parsePositiveNum(tradeQty);
    const priceVal = parsePositiveNum(tradePrice);
    const effectiveQty = tradeAction === "DIVIDEND" && qtyVal <= 0 ? 1 : qtyVal;
    if (effectiveQty <= 0 || priceVal < 0) return false;

    const ts = nowUtcIso();
    let targetStrategy = sheetStrategyState.resolvedStrategy;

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

    if (!targetStrategy) return false;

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
    return true;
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
      (r) =>
        r.strategy_id === holding.strategyId && r.ticker === holding.ticker && r.is_deleted === 0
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

  const handleSaveStrategy = async (e?: React.FormEvent) => {
    e?.preventDefault();
    const cleanedName = stratName.trim();
    if (!cleanedName) return false;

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
    return true;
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

  return {
    strategies,
    loading,
    sourceFilter,
    setSourceFilter,
    sourceGroups,
    filteredStrategies,
    activeIndex,
    activeStrategy,
    activeSummary,
    deckDir,
    viewMode,
    setViewMode,
    holdingsTab,
    setHoldingsTab,
    holdingSortKey,
    setHoldingSortKey,
    holdingSortDir,
    setHoldingSortDir,
    overlapOnlyMulti,
    setOverlapOnlyMulti,
    overlapItems,
    sortedStrategyHoldings,
    simulatorChartsData,
    effectiveUsdInr,
    fetchingQuotes,
    toast,
    stepDeck,
    selectStrategyDirect,
    handleFetchCmps,
    // Action sheet
    actionSheetOpen,
    setActionSheetOpen,
    actionSheetFromHome,
    strategyPickerOpen,
    setStrategyPickerOpen,
    showHoldingPicker,
    setShowHoldingPicker,
    tradeTargetStrategyId,
    setTradeTargetStrategyId,
    editingTrade,
    tradeAction,
    dividendMode,
    tradeTicker,
    setTradeTicker,
    tradeStockName,
    setTradeStockName,
    tradeQty,
    setTradeQty,
    tradePrice,
    setTradePrice,
    tradeFxInr,
    setTradeFxInr,
    tradeDate,
    setTradeDate,
    tradeNote,
    setTradeNote,
    manualDefaultStrategy,
    sheetStrategyState,
    effectiveSheetStrategy,
    quickPickHoldingsForSheet,
    matchedQuickPickHoldings,
    selectedHoldingForSheet,
    draftOrderTotal,
    openActionSheet,
    handleSelectActionType,
    handlePickHoldingChip,
    handleSelectDividendMode,
    handleSaveTrade,
    handleDeleteTrade,
    // CMP edit
    editingCmpTicker,
    setEditingCmpTicker,
    cmpDraft,
    setCmpDraft,
    handleSaveManualCmp,
    confirmDeleteTradeId,
    // Strategy modal
    strategyModalOpen,
    setStrategyModalOpen,
    editingStrategy,
    stratName,
    setStratName,
    stratSourceGroup,
    setStratSourceGroup,
    stratBroker,
    setStratBroker,
    stratMarket,
    setStratMarket,
    stratCurrency,
    setStratCurrency,
    stratType,
    setStratType,
    stratBudget,
    setStratBudget,
    stratPerStock,
    setStratPerStock,
    stratReviewEnd,
    setStratReviewEnd,
    stratStatus,
    setStratStatus,
    confirmDeleteStrategy,
    openStrategyModal,
    handleSaveStrategy,
    handleDeleteStrategy,
    // Simulator
    simBounds,
    simCapital,
    setSimCapital,
    simReturnPct,
    setSimReturnPct,
    simYears,
    setSimYears,
    activeSlider,
    setActiveSlider,
    simProjection,
    // Spotlight
    spotlightTicker,
    setSpotlightTicker,
    spotlightSector,
    setSpotlightSector,
  };
}
