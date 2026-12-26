"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  Calculator,
  CalendarDays,
  CreditCard,
  Plus,
  Receipt,
  Star,
  Target,
  TrendingUp,
  Zap,
} from "lucide-react";
import {
  askFinTrackAi,
  isAiCancelledError,
  trimConversationHistoryForContext,
  useAiConfig,
  useAiHistory,
  type AiChatMessageInput,
  type AiChatTurn,
} from "@/lib/aiAdvisor";
import {
  buildFinTrackAiContext,
  buildFinTrackSystemPrompt,
  wrapUserPromptWithStructure,
  type AiContextDomain,
} from "@/lib/aiContextBuilder";
import { useBackLayer } from "@/lib/backStack";
import {
  db,
  type CreditCardRecord,
  type DailyLedgerEntryRecord,
  type ExpenseRecord,
  type GoalProfileRecord,
  type GoalRecord,
  type InvestmentStrategyRecord,
  type LoanProfileRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type NoteVoucherRecord,
  type StrategyHoldingCmpRecord,
  type StrategyTradeRecord,
} from "@/lib/db";
import {
  FAVORITE_CATALOG,
  useFavorites,
  type FavoriteCatalogItem,
  type FavoriteId,
} from "@/lib/favorites";
import {
  computeBudgetStreak,
  getEffectiveMonthExpenses,
  getSortedMonthLabels,
  getStoredActiveMonth,
} from "@/lib/finance";
import { formatINR, formatIndianCompact, formatLakhs } from "@/lib/format";
import {
  computeStrategySummary,
  formatStrategyCompact,
  formatStrategyMoney,
} from "@/lib/strategyLedger";
import { getPendingDirtyCount } from "@/lib/sync";
import {
  computeArthaMood,
  resolveArthaTelemetry,
  type ArthaTelemetryInput,
} from "@/lib/arthaMascotEngine";
import {
  useArthaPersona,
  type ArthaStageMode,
  type ArthaThoughtBubble,
} from "./ArthaMascot";
import { usePrefersReducedMotion } from "./OdometerNumber";
import { ArthaOrbitMenuStage } from "./home/ArthaOrbitMenuStage";
import { ArthaPresenterPanel } from "./home/ArthaPresenterPanel";
import { ArthaRoamStage } from "./home/ArthaRoamStage";
import { ArthaSanctuaryBackdrop } from "./home/ArthaSanctuaryBackdrop";
import { CustomizeFavoritesSheet } from "./home/CustomizeFavoritesSheet";
import { HomeQuickActionsDock } from "./home/HomeQuickActionsDock";
import { HomeStatusStrip } from "./home/HomeStatusStrip";
import {
  PATROL_WAYPOINTS,
  getHorizonTheme,
  getTodayStrings,
  triggerHaptic,
  useIsSmViewport,
  type FavoriteMetric,
  type HomeTelemetry,
  type SearchHit,
} from "./home/homeConstants";
import { QuickSearchSheet } from "./home/QuickSearchSheet";

export function HomeCommandCenter() {
  const router = useRouter();
  const prefersReducedMotion = usePrefersReducedMotion();
  const isSmViewport = useIsSmViewport();
  const sharedDockLayoutId = prefersReducedMotion ? undefined : "artha-companion-dock";
  const { favorites, toggle, isStarred } = useFavorites();
  const { config: aiConfig } = useAiConfig();
  const { history: aiHistory, appendTurns, clear: clearAiHistory } = useAiHistory();

  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [pendingCount, setPendingCount] = useState(0);
  const [activeMonth, setActiveMonth] = useState(getStoredActiveMonth);

  // Local Dexie snapshots
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [monthsMeta, setMonthsMeta] = useState<MonthMetaRecord[]>([]);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [strategies, setStrategies] = useState<InvestmentStrategyRecord[]>([]);
  const [trades, setTrades] = useState<StrategyTradeRecord[]>([]);
  const [cmps, setCmps] = useState<StrategyHoldingCmpRecord[]>([]);
  const [dailyEntries, setDailyEntries] = useState<DailyLedgerEntryRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [goalProfiles, setGoalProfiles] = useState<GoalProfileRecord[]>([]);
  const [loanProfiles, setLoanProfiles] = useState<LoanProfileRecord[]>([]);

  const { persona: arthaPersona } = useArthaPersona();
  const [isDarkMode, setIsDarkMode] = useState(true);

  // Spatial Artha Companion World & AI Presenter state
  const [stageMode, setStageMode] = useState<ArthaStageMode>("roam");
  const [patrolIdx, setPatrolIdx] = useState(0);
  const [thoughtIdx, setThoughtIdx] = useState(0);
  const [pokeNonce, setPokeNonce] = useState(0);
  const [stageBounds, setStageBounds] = useState({ width: 340, height: 220 });
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiElapsedSeconds, setAiElapsedSeconds] = useState(0);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [lastPrompt, setLastPrompt] = useState<string | null>(null);
  const [activeContextDomains, setActiveContextDomains] = useState<AiContextDomain[]>([]);
  const [activeDeepDomains, setActiveDeepDomains] = useState<AiContextDomain[]>([]);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const [copiedBriefing, setCopiedBriefing] = useState(false);
  const aiInputRef = useRef<HTMLInputElement | null>(null);
  const aiAbortRef = useRef<AbortController | null>(null);
  const speakingTimerRef = useRef<number | null>(null);

  // Quick Search & Customize Favorites sheets
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Central priority LIFO backStack registration (replaces raw android-back listener)
  useBackLayer(
    stageMode !== "roam",
    () => {
      setTranscriptOpen(false);
      setStageMode("roam");
    },
    `home-stage:${stageMode}`,
    10
  );
  useBackLayer(
    stageMode === "presenter" && transcriptOpen,
    () => setTranscriptOpen(false),
    "home-transcript",
    15
  );

  const loadSnapshot = useCallback(async () => {
    try {
      const [
        pending,
        exps,
        mrs,
        mMetaRows,
        cardRows,
        nvRows,
        stratRows,
        tradeRows,
        cmpRows,
        dlEntries,
        goalRows,
        gpRows,
        lpRows,
      ] = await Promise.all([
        getPendingDirtyCount(),
        db.expenses.where("is_deleted").equals(0).sortBy("row_order"),
        db.monthly_records.toArray(),
        db.months_meta.where("is_deleted").equals(0).toArray(),
        db.credit_cards.where("is_deleted").equals(0).sortBy("row_order"),
        db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
        db.investment_strategies.where("is_deleted").equals(0).sortBy("sort_order"),
        db.strategy_trades.where("is_deleted").equals(0).toArray(),
        db.strategy_holdings_cmp.where("is_deleted").equals(0).toArray(),
        db.daily_ledger_entries.where("is_deleted").equals(0).toArray(),
        db.goals.where("is_deleted").equals(0).toArray(),
        db.goal_profiles.where("is_deleted").equals(0).toArray(),
        db.loan_profiles.where("is_deleted").equals(0).toArray(),
      ]);
      setPendingCount(pending);
      setExpenses(exps);
      setMonthlyRecords(mrs);
      setMonthsMeta(mMetaRows);
      setCards(cardRows);
      setNotesVouchers(nvRows);
      setStrategies(stratRows);
      setTrades(tradeRows);
      setCmps(cmpRows);
      setDailyEntries(dlEntries);
      setGoals(goalRows);
      setGoalProfiles(gpRows);
      setLoanProfiles(lpRows);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    void loadSnapshot();

    const syncThemeFlag = () => {
      if (typeof document === "undefined") return;
      setIsDarkMode(!document.documentElement.classList.contains("light"));
    };
    syncThemeFlag();
    let themeObserver: MutationObserver | null = null;
    if (typeof MutationObserver !== "undefined" && typeof document !== "undefined") {
      themeObserver = new MutationObserver(syncThemeFlag);
      themeObserver.observe(document.documentElement, {
        attributes: true,
        attributeFilter: ["class"],
      });
    }

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    const onChanged = () => void loadSnapshot();
    const onMonth = () => setActiveMonth(getStoredActiveMonth());

    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    window.addEventListener("fintrack:synced", onChanged);
    window.addEventListener("fintrack:local-change", onChanged);
    window.addEventListener("fintrack:month-changed", onMonth);
    return () => {
      themeObserver?.disconnect();
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("fintrack:synced", onChanged);
      window.removeEventListener("fintrack:local-change", onChanged);
      window.removeEventListener("fintrack:month-changed", onMonth);
      if (speakingTimerRef.current !== null) {
        window.clearTimeout(speakingTimerRef.current);
      }
    };
  }, [loadSnapshot]);

  // Measure spatial stage container for bounded patrol coordinates
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const updateSize = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBounds({ width: rect.width, height: rect.height });
      }
    };
    updateSize();
    const obs = new ResizeObserver(updateSize);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Autonomous patrol & thought bubble timers in Roam mode
  useEffect(() => {
    if (stageMode !== "roam") return;
    const thoughtTimer = window.setInterval(() => {
      setThoughtIdx((prev) => prev + 1);
    }, 5200);

    if (prefersReducedMotion) {
      setPatrolIdx(0);
      return () => window.clearInterval(thoughtTimer);
    }

    const patrolTimer = window.setInterval(() => {
      setPatrolIdx((prev) => (prev + 1) % PATROL_WAYPOINTS.length);
    }, 4300);

    return () => {
      window.clearInterval(thoughtTimer);
      window.clearInterval(patrolTimer);
    };
  }, [stageMode, prefersReducedMotion]);

  // ⌘K / Ctrl+K shortcut for Quick Search
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 60);
    } else {
      setSearchQuery("");
    }
  }, [searchOpen]);

  // Compute live telemetry across all modules
  const telemetry = useMemo<HomeTelemetry>(() => {
    const summaries = strategies.map((s) => computeStrategySummary(s, trades, cmps));
    let inValue = 0;
    let inNetPnl = 0;
    let usValue = 0;
    let usNetPnl = 0;
    let latestFxRateInr: number | null = null;
    let openTickers = 0;
    let topStrategy: { name: string; returnPct: number } | null = null;
    const searchableHoldings: HomeTelemetry["searchableHoldings"] = [];

    for (const sum of summaries) {
      openTickers += sum.openPositionsCount;
      if (sum.latestFxRateInr && sum.latestFxRateInr > 0) {
        latestFxRateInr = sum.latestFxRateInr;
      }
      if (sum.totalBuyCost > 0 && (!topStrategy || sum.returnPct > topStrategy.returnPct)) {
        topStrategy = { name: sum.strategy.name, returnPct: sum.returnPct };
      }
      if (sum.strategy.currency === "USD") {
        usValue += sum.currentMarketValue;
        usNetPnl += sum.netPnl;
      } else {
        inValue += sum.currentMarketValue;
        inNetPnl += sum.netPnl;
      }
      for (const h of sum.holdings) {
        searchableHoldings.push({
          ticker: h.ticker,
          stockName: h.stockName,
          strategyName: sum.strategy.name,
          currency: h.currency,
          marketValue: h.marketValue,
        });
      }
    }

    const monthItems = getEffectiveMonthExpenses(expenses, monthlyRecords, activeMonth);
    let unpaidCount = 0;
    let unpaidAmount = 0;
    let paidCount = 0;
    let activeBillsCount = 0;
    for (const item of monthItems) {
      if (item.isArchived) continue;
      if (item.expense.active === 0) continue;
      activeBillsCount += 1;
      if (item.isPaid) {
        paidCount += 1;
      } else {
        unpaidCount += 1;
        unpaidAmount += item.effectiveAmount;
      }
    }

    const orderedMonths = getSortedMonthLabels(monthsMeta);
    const streak = computeBudgetStreak(expenses, monthlyRecords, orderedMonths);

    const totalCreditLimit = cards.reduce((acc, c) => acc + c.card_limit, 0);
    const totalCardDue = cards.reduce((acc, c) => acc + c.amount_due, 0);
    const vouchers = notesVouchers.filter((n) => n.kind === "voucher");
    const totalVoucherBalance = vouchers.reduce(
      (acc, v) => acc + Math.max(0, v.remaining_amount),
      0
    );
    const activeVoucherCount = vouchers.filter((v) => v.remaining_amount > 0).length;

    const { dateStr, monthLabel } = getTodayStrings();
    let todayDailySpend = 0;
    let monthDailySpend = 0;
    for (const entry of dailyEntries) {
      if (entry.date_str === dateStr) todayDailySpend += entry.amount;
      if (entry.month_label === monthLabel) monthDailySpend += entry.amount;
    }

    const goalsCurrent = goals.reduce((acc, g) => acc + g.current_value, 0);
    const goalsTarget = goals.reduce((acc, g) => acc + g.target_amount, 0);

    return {
      inValue,
      inNetPnl,
      usValue,
      usNetPnl,
      latestFxRateInr,
      openTickers,
      topStrategy,
      searchableHoldings,
      monthItems,
      unpaidCount,
      unpaidAmount,
      paidCount,
      activeBillsCount,
      streak,
      totalCreditLimit,
      totalCardDue,
      vouchers,
      totalVoucherBalance,
      activeVoucherCount,
      todayDailySpend,
      monthDailySpend,
      goalsCount: goals.length,
      goalProfilesCount: goalProfiles.length,
      goalsCurrent,
      goalsTarget,
      loanProfilesCount: loanProfiles.length,
    };
  }, [
    strategies,
    trades,
    cmps,
    expenses,
    monthlyRecords,
    monthsMeta,
    activeMonth,
    cards,
    notesVouchers,
    dailyEntries,
    goals,
    goalProfiles,
    loanProfiles,
  ]);

  // Real-time Dexie telemetry-grounded witty one-liners + 1-tap contextual actions
  const thoughtBubbles = useMemo<ArthaThoughtBubble[]>(() => {
    if (loading) {
      return [{ text: "Reading your local Artha vault...", tone: "emerald" }];
    }
    const list: ArthaThoughtBubble[] = [];

    if (telemetry.unpaidCount > 0) {
      list.push({
        text: `${telemetry.unpaidCount} bill${
          telemetry.unpaidCount === 1 ? "" : "s"
        } left (${formatIndianCompact(telemetry.unpaidAmount)}) in ${activeMonth}.`,
        tone: "amber",
        actionLabel: "Pay Bills →",
        actionHref: "/expenses",
      });
    } else if (telemetry.paidCount > 0) {
      list.push({
        text: `All ${telemetry.paidCount} bills cleared for ${activeMonth}!`,
        tone: "emerald",
        actionLabel: "Expenses →",
        actionHref: "/expenses",
      });
    }

    if (telemetry.topStrategy) {
      const sign = telemetry.topStrategy.returnPct >= 0 ? "+" : "";
      list.push({
        text:
          telemetry.topStrategy.returnPct >= 0
            ? `${telemetry.topStrategy.name} at ${sign}${telemetry.topStrategy.returnPct.toFixed(1)}% — steady hands.`
            : `${telemetry.topStrategy.name} down ${telemetry.topStrategy.returnPct.toFixed(1)}% — hold focus.`,
        tone: telemetry.topStrategy.returnPct >= 0 ? "emerald" : "rose",
        actionLabel: "Portfolio →",
        actionHref: "/tools?tool=strategy-ledger",
      });
    } else if (telemetry.inNetPnl !== 0) {
      const sign = telemetry.inNetPnl >= 0 ? "+" : "";
      list.push({
        text: `${sign}${formatStrategyCompact(telemetry.inNetPnl, "INR")} P&L · ${telemetry.openTickers} open.`,
        tone: telemetry.inNetPnl >= 0 ? "emerald" : "rose",
        actionLabel: "Portfolio →",
        actionHref: "/tools?tool=strategy-ledger",
      });
    } else if (strategies.length > 0) {
      list.push({
        text: `${telemetry.openTickers} open picks · ${strategies.length} strategies.`,
        tone: "emerald",
        actionLabel: "Portfolio →",
        actionHref: "/tools?tool=strategy-ledger",
      });
    }

    if (telemetry.totalCardDue > 0) {
      list.push({
        text: `${formatINR(telemetry.totalCardDue)} due across cards.`,
        tone: "amber",
        actionLabel: "Wallet →",
        actionHref: "/cards",
      });
    }

    if (telemetry.totalVoucherBalance > 0) {
      list.push({
        text: `${formatINR(telemetry.totalVoucherBalance)} in vouchers ready.`,
        tone: "emerald",
        actionLabel: "Wallet →",
        actionHref: "/cards?tab=vault",
      });
    }

    if (telemetry.streak.streakMonths > 0) {
      list.push({
        text: `${telemetry.streak.streakMonths}m streak ${
          telemetry.streak.isWithinBudget ? "under budget!" : "— tighten up."
        }`,
        tone: telemetry.streak.isWithinBudget ? "emerald" : "rose",
        actionLabel: "Expenses →",
        actionHref: "/expenses",
      });
    }

    if (telemetry.todayDailySpend > 0) {
      list.push({
        text: `${formatINR(telemetry.todayDailySpend)} logged today.`,
        tone: "emerald",
        actionLabel: "Ledger →",
        actionHref: "/tools?tool=daily-ledger",
      });
    }

    if (pendingCount > 0) {
      list.push({
        text: `${pendingCount} local edit${
          pendingCount === 1 ? "" : "s"
        } queued to sync.`,
        tone: "amber",
        actionLabel: "Sync →",
        actionHref: "/sync",
      });
    }

    if (list.length === 0) {
      list.push({
        text: "Fresh vault! Tap Artha or ask AI.",
        tone: "emerald",
        actionLabel: "Tools →",
        actionHref: "/tools",
      });
    }
    return list;
  }, [loading, telemetry, strategies.length, activeMonth, pendingCount]);

  const activeThought = thoughtBubbles[thoughtIdx % thoughtBubbles.length] || null;

  const searchResults = useMemo<SearchHit[]>(() => {
    const q = searchQuery.trim().toLowerCase();
    const hits: SearchHit[] = [];

    for (const h of telemetry.searchableHoldings) {
      if (
        !q ||
        h.ticker.toLowerCase().includes(q) ||
        h.stockName.toLowerCase().includes(q) ||
        h.strategyName.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `tk-${h.strategyName}-${h.ticker}`,
          group: "Ticker",
          title: h.ticker,
          subtitle: h.stockName ? `${h.stockName} · ${h.strategyName}` : h.strategyName,
          valueText: formatStrategyMoney(h.marketValue, h.currency),
          href: `/tools?tool=strategy-ledger&ticker=${encodeURIComponent(h.ticker)}`,
        });
      }
    }

    for (const c of cards) {
      if (
        !q ||
        c.card.toLowerCase().includes(q) ||
        c.network.toLowerCase().includes(q) ||
        c.type.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `cc-${c.id}`,
          group: "Card",
          title: c.card,
          subtitle: `${c.network || "Card"} · ${c.type || "Credit"}`,
          valueText: c.amount_due > 0 ? `Due ${formatINR(c.amount_due)}` : "₹0 due",
          href: `/cards?card=${encodeURIComponent(c.id)}`,
        });
      }
    }

    for (const v of telemetry.vouchers) {
      if (!q || v.title.toLowerCase().includes(q) || v.content.toLowerCase().includes(q)) {
        hits.push({
          id: `nv-${v.id}`,
          group: "Voucher",
          title: v.title,
          subtitle: "Vouchers & Cash",
          valueText: formatINR(Math.max(0, v.remaining_amount)),
          href: "/cards?tab=vault",
        });
      }
    }

    for (const item of telemetry.monthItems) {
      if (
        !q ||
        item.expense.expense.toLowerCase().includes(q) ||
        item.expense.category.toLowerCase().includes(q) ||
        item.expense.mode.toLowerCase().includes(q)
      ) {
        hits.push({
          id: `exp-${item.expense.id}`,
          group: "Expense",
          title: item.expense.expense,
          subtitle: `${item.expense.category} · ${activeMonth}${item.isPaid ? " · Paid" : " · Pending"}`,
          valueText: formatINR(item.effectiveAmount),
          href: "/expenses",
        });
      }
    }

    return hits.slice(0, q ? 24 : 12);
  }, [searchQuery, telemetry, cards, activeMonth]);

  const favoriteItems = useMemo(
    () =>
      favorites
        .map((id) => FAVORITE_CATALOG.find((c) => c.id === id))
        .filter((c): c is FavoriteCatalogItem => Boolean(c)),
    [favorites]
  );

  const renderFavoriteMetric = (id: FavoriteId): FavoriteMetric => {
    switch (id) {
      case "strategy-ledger": {
        const primary =
          telemetry.inValue > 0
            ? formatStrategyCompact(telemetry.inValue, "INR")
            : telemetry.usValue > 0
            ? formatStrategyCompact(telemetry.usValue, "USD")
            : "₹0";
        const pnlSign = telemetry.inNetPnl >= 0 ? "+" : "";
        const secondary =
          telemetry.inValue > 0
            ? `${pnlSign}${formatStrategyCompact(telemetry.inNetPnl, "INR")} P&L · ${telemetry.openTickers} open`
            : telemetry.usValue > 0
            ? `${telemetry.usNetPnl >= 0 ? "+" : ""}${formatStrategyCompact(telemetry.usNetPnl, "USD")} US · ${telemetry.openTickers} open`
            : `${strategies.length} strategies ready`;
        return {
          primary,
          secondary,
          tone: telemetry.inNetPnl >= 0 ? "text-emerald-400" : "text-rose-400",
        };
      }
      case "daily-ledger":
        return {
          primary: formatINR(telemetry.todayDailySpend),
          secondary: `Today · ${formatIndianCompact(telemetry.monthDailySpend)} this month`,
          tone: "text-emerald-400",
        };
      case "monthly-expenses":
        return {
          primary: formatINR(telemetry.unpaidAmount),
          secondary:
            telemetry.unpaidCount > 0
              ? `${telemetry.unpaidCount} unpaid · ${activeMonth}`
              : `All ${telemetry.paidCount} bills paid · ${activeMonth}`,
          tone: telemetry.unpaidCount > 0 ? "text-amber-400" : "text-emerald-400",
        };
      case "wallet-cards":
        return {
          primary: formatINR(telemetry.totalCardDue),
          secondary: `Due · ${formatLakhs(telemetry.totalCreditLimit)} limit`,
          tone: telemetry.totalCardDue > 0 ? "text-amber-400" : "text-emerald-400",
        };
      case "wallet-vault":
        return {
          primary: formatINR(telemetry.totalVoucherBalance),
          secondary: `${telemetry.activeVoucherCount} active wallet${telemetry.activeVoucherCount === 1 ? "" : "s"}`,
          tone: "text-emerald-400",
        };
      case "goals":
        return {
          primary: formatIndianCompact(telemetry.goalsCurrent),
          secondary: `${telemetry.goalsCount} goals across ${telemetry.goalProfilesCount} profiles`,
          tone: "text-emerald-400",
        };
      case "emi":
        return {
          primary: `${telemetry.loanProfilesCount} Saved`,
          secondary: "EMI & Prepayment analyzer",
          tone: "text-zinc-200",
        };
      default:
        return {
          primary: "Open Tool",
          secondary: FAVORITE_CATALOG.find((f) => f.id === id)?.subtitle || "",
          tone: "text-emerald-400",
        };
    }
  };

  const renderFavoriteIcon = (id: FavoriteId) => {
    switch (id) {
      case "strategy-ledger":
        return <Briefcase className="h-4 w-4 text-emerald-400" />;
      case "daily-ledger":
        return <CalendarDays className="h-4 w-4 text-emerald-400" />;
      case "monthly-expenses":
        return <Receipt className="h-4 w-4 text-amber-400" />;
      case "wallet-cards":
        return <CreditCard className="h-4 w-4 text-amber-400" />;
      case "wallet-vault":
        return <Zap className="h-4 w-4 text-emerald-400" />;
      case "goals":
        return <Target className="h-4 w-4 text-emerald-400" />;
      case "sip":
      case "prepay-vs-invest":
        return <TrendingUp className="h-4 w-4 text-emerald-400" />;
      default:
        return <Calculator className="h-4 w-4 text-emerald-400" />;
    }
  };

  const handlePokeReaction = useCallback(() => {
    setThoughtIdx((prev) => prev + 1);
    setPokeNonce((prev) => prev + 1);
  }, []);

  const handleBubbleAction = useCallback(
    (href: string) => {
      if (!prefersReducedMotion) triggerHaptic(10);
      router.push(href);
    },
    [prefersReducedMotion, router]
  );

  const handleBotTap = () => {
    if (stageMode === "roam") {
      setStageMode("menu");
      return;
    }
    if (stageMode === "menu") {
      setThoughtIdx((prev) => prev + 1);
      return;
    }
    setTranscriptOpen((prev) => !prev);
  };

  const openPresenterMode = () => {
    triggerHaptic(10);
    setStageMode("presenter");
    setTranscriptOpen(false);
    setTimeout(() => aiInputRef.current?.focus(), 140);
  };

  const handleCancelAi = () => {
    triggerHaptic(10);
    aiAbortRef.current?.abort();
  };

  const handleAskAi = async (promptOverride?: string) => {
    const question = (promptOverride ?? aiQuery).trim();
    if (!question || aiLoading) return;
    triggerHaptic(10);
    if (!promptOverride) setAiQuery("");
    setTranscriptOpen(false);
    setCopiedBriefing(false);
    setLastPrompt(question);
    setAiError(null);
    setAiLoading(true);
    setAiElapsedSeconds(0);
    setAiSpeaking(false);

    const controller = new AbortController();
    aiAbortRef.current = controller;
    const tick = window.setInterval(() => {
      setAiElapsedSeconds((s) => s + 1);
    }, 1000);

    try {
      let contextText: string | null = null;
      let contextDomains: AiContextDomain[] = [];
      let contextDeepDomains: AiContextDomain[] = [];
      if (aiConfig.includeFinancialContext) {
        const built = await buildFinTrackAiContext({
          question,
          persona: aiConfig.systemPersona,
        });
        contextText = built.summaryText;
        contextDomains = built.includedDomains;
        contextDeepDomains = built.deepDomains;
        setActiveContextDomains(contextDomains);
        setActiveDeepDomains(contextDeepDomains);
      } else {
        setActiveContextDomains([]);
        setActiveDeepDomains([]);
      }

      const systemPrompt = buildFinTrackSystemPrompt(aiConfig.systemPersona, contextText);
      const recentTurns = trimConversationHistoryForContext(aiHistory);
      const messages: AiChatMessageInput[] = [
        { role: "system", content: systemPrompt },
        ...recentTurns,
        { role: "user", content: wrapUserPromptWithStructure(question) },
      ];

      const result = await askFinTrackAi({
        messages,
        config: aiConfig,
        signal: controller.signal,
      });
      const nowIso = new Date().toISOString();
      const userTurn: AiChatTurn = {
        id: `u-${Date.now()}`,
        role: "user",
        content: question,
        timestamp: nowIso,
        contextIncluded: aiConfig.includeFinancialContext,
        contextDomains: aiConfig.includeFinancialContext ? contextDomains : undefined,
        contextDeepDomains: aiConfig.includeFinancialContext ? contextDeepDomains : undefined,
      };
      const assistantTurn: AiChatTurn = {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        content: result.reply,
        thinking: result.thinking,
        model: result.model,
        timestamp: nowIso,
        contextIncluded: aiConfig.includeFinancialContext,
        contextDomains: aiConfig.includeFinancialContext ? contextDomains : undefined,
        contextDeepDomains: aiConfig.includeFinancialContext ? contextDeepDomains : undefined,
      };
      appendTurns([userTurn, assistantTurn]);
      setAiSpeaking(true);
      if (speakingTimerRef.current !== null) {
        window.clearTimeout(speakingTimerRef.current);
      }
      speakingTimerRef.current = window.setTimeout(() => {
        setAiSpeaking(false);
      }, 4500);
    } catch (err) {
      if (controller.signal.aborted || isAiCancelledError(err)) {
        return;
      }
      setAiError(
        err instanceof Error ? err.message : "Unable to reach OpenRouter right now."
      );
    } finally {
      window.clearInterval(tick);
      if (aiAbortRef.current === controller) {
        aiAbortRef.current = null;
      }
      setAiLoading(false);
    }
  };

  const latestAssistantTurn = useMemo(() => {
    for (let i = aiHistory.length - 1; i >= 0; i--) {
      if (aiHistory[i].role === "assistant") return aiHistory[i];
    }
    return null;
  }, [aiHistory]);

  const latestUserTurn = useMemo(() => {
    for (let i = aiHistory.length - 1; i >= 0; i--) {
      if (aiHistory[i].role === "user") return aiHistory[i];
    }
    return null;
  }, [aiHistory]);

  const availableLocalDomains = useMemo<AiContextDomain[]>(() => {
    const domains: AiContextDomain[] = [];
    if (strategies.length > 0) domains.push("Portfolio");
    if (cards.length > 0) domains.push("Cards");
    if (telemetry.monthItems.length > 0) domains.push("Expenses");
    if (notesVouchers.length > 0) domains.push("Vouchers");
    if (dailyEntries.length > 0) domains.push("Daily Ledger");
    if (loanProfiles.length > 0) domains.push("Loans");
    if (goals.length > 0) domains.push("Goals");
    return domains;
  }, [
    strategies.length,
    cards.length,
    telemetry.monthItems.length,
    notesVouchers.length,
    dailyEntries.length,
    loanProfiles.length,
    goals.length,
  ]);

  const briefingContextStatus = useMemo(() => {
    if (aiLoading) {
      const domains =
        activeContextDomains.length > 0
          ? activeContextDomains
          : aiConfig.includeFinancialContext
          ? availableLocalDomains
          : [];
      return {
        isActive: aiConfig.includeFinancialContext,
        domains,
        deepDomains: activeDeepDomains,
      };
    }
    if (latestAssistantTurn) {
      const included = latestAssistantTurn.contextIncluded !== false;
      const domains = included
        ? latestAssistantTurn.contextDomains?.length
          ? latestAssistantTurn.contextDomains
          : availableLocalDomains
        : [];
      return {
        isActive: included,
        domains,
        deepDomains: latestAssistantTurn.contextDeepDomains || [],
      };
    }
    return {
      isActive: aiConfig.includeFinancialContext,
      domains: aiConfig.includeFinancialContext ? availableLocalDomains : [],
      deepDomains: [] as string[],
    };
  }, [
    aiLoading,
    activeContextDomains,
    activeDeepDomains,
    aiConfig.includeFinancialContext,
    availableLocalDomains,
    latestAssistantTurn,
  ]);

  const handleCopyBriefing = async () => {
    if (!latestAssistantTurn?.content) return;
    triggerHaptic(10);
    try {
      await navigator.clipboard.writeText(latestAssistantTurn.content);
      setCopiedBriefing(true);
      setTimeout(() => setCopiedBriefing(false), 2000);
    } catch {
      // Ignore clipboard failures on restricted contexts
    }
  };

  // Bounded patrol pixel offset in roam mode
  const activeWaypoint =
    stageMode === "roam" && !prefersReducedMotion
      ? PATROL_WAYPOINTS[patrolIdx % PATROL_WAYPOINTS.length]
      : { nx: 0, ny: 0 };

  const maxOffsetX = Math.max(18, Math.min(135, (stageBounds.width - 150) * 0.42));
  const maxOffsetY = Math.max(6, Math.min(16, (stageBounds.height - 210) * 0.18));
  const botTargetX = activeWaypoint.nx * maxOffsetX;
  const botTargetY =
    activeWaypoint.ny < 0 ? activeWaypoint.ny * (maxOffsetY * 0.5) : activeWaypoint.ny * maxOffsetY;

  const handleStagePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (prefersReducedMotion || e.pointerType === "touch") return;
    const el = stageRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
    const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;
    const rx = Math.max(-3.5, Math.min(3.5, -ny * 3.5));
    const ry = Math.max(-4.5, Math.min(4.5, nx * 4.5));
    el.style.transform = `perspective(1050px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`;
  };

  const handleStagePointerLeave = () => {
    if (stageRef.current) {
      stageRef.current.style.transform = prefersReducedMotion
        ? ""
        : "perspective(1050px) rotateX(0deg) rotateY(0deg)";
    }
  };

  const arthaTelemetryInput = useMemo<ArthaTelemetryInput>(
    () => ({
      monthly_records: monthlyRecords,
      credit_cards: cards,
      strategy_trades: trades,
      strategy_holdings_cmp: cmps,
      daily_ledger_entries: dailyEntries,
      notes_and_vouchers: notesVouchers,
      activeMonth,
      unpaidCount: telemetry.unpaidCount,
      unpaidAmount: telemetry.unpaidAmount,
      paidCount: telemetry.paidCount,
      totalCardDue: telemetry.totalCardDue,
      totalCreditLimit: telemetry.totalCreditLimit,
      inNetPnl: telemetry.inNetPnl,
      usNetPnl: telemetry.usNetPnl,
      latestFxRateInr: telemetry.latestFxRateInr,
      topStrategyReturnPct: telemetry.topStrategy?.returnPct ?? null,
      totalVoucherBalance: telemetry.totalVoucherBalance,
      todayDailySpend: telemetry.todayDailySpend,
      monthDailySpend: telemetry.monthDailySpend,
      streakMonths: telemetry.streak.streakMonths,
      isWithinBudget: telemetry.streak.isWithinBudget,
      pendingSyncCount: pendingCount,
      isOnline: online,
      isSyncing: false,
    }),
    [
      monthlyRecords,
      cards,
      trades,
      cmps,
      dailyEntries,
      notesVouchers,
      activeMonth,
      telemetry,
      pendingCount,
      online,
    ]
  );

  const arthaResolved = useMemo(
    () => resolveArthaTelemetry(arthaTelemetryInput),
    [arthaTelemetryInput]
  );

  const arthaMood = useMemo(
    () =>
      computeArthaMood(arthaTelemetryInput, {
        isLoading: aiLoading,
        isSpeaking: aiSpeaking,
        error: aiError,
      }),
    [arthaTelemetryInput, aiLoading, aiSpeaking, aiError]
  );

  const arthaPoseContext = useMemo(
    () => ({
      isDarkMode,
      highVoucherBalance: arthaResolved.highVoucherBalance,
      isLanSyncing: false,
      hasSpendSpike: arthaResolved.hasSpendSpike,
    }),
    [isDarkMode, arthaResolved.highVoucherBalance, arthaResolved.hasSpendSpike]
  );

  const roamPoseContext = useMemo(
    () => ({
      ...arthaPoseContext,
      roamAmbient: true,
    }),
    [arthaPoseContext]
  );

  const sanctuaryGlowStyle = useMemo(() => {
    if (arthaPersona === "solo_her") {
      return isDarkMode
        ? {
            background:
              "radial-gradient(circle at 46% 52%, rgba(235, 184, 152, 0.24) 0%, rgba(229, 184, 91, 0.16) 44%, transparent 74%)",
          }
        : {
            background:
              "radial-gradient(circle at 46% 52%, rgba(244, 198, 174, 0.34) 0%, rgba(229, 190, 120, 0.22) 48%, transparent 76%)",
          };
    }
    if (arthaPersona === "couple") {
      return isDarkMode
        ? {
            background:
              "radial-gradient(circle at 36% 54%, rgba(16, 185, 129, 0.22) 0%, transparent 56%), radial-gradient(circle at 64% 52%, rgba(235, 184, 148, 0.22) 0%, rgba(229, 184, 91, 0.14) 44%, transparent 74%)",
          }
        : {
            background:
              "radial-gradient(circle at 36% 54%, rgba(134, 189, 160, 0.28) 0%, transparent 56%), radial-gradient(circle at 64% 52%, rgba(242, 198, 168, 0.3) 0%, rgba(229, 190, 120, 0.18) 46%, transparent 76%)",
          };
    }
    return isDarkMode
      ? {
          background:
            "radial-gradient(circle at 48% 52%, rgba(16, 185, 129, 0.22) 0%, rgba(229, 184, 91, 0.15) 45%, transparent 74%)",
        }
      : {
          background:
            "radial-gradient(circle at 48% 52%, rgba(16, 185, 129, 0.18) 0%, rgba(229, 190, 120, 0.22) 48%, transparent 76%)",
        };
  }, [arthaPersona, isDarkMode]);

  const isMoodWarm =
    arthaMood === "thinking" ||
    arthaMood === "urgent" ||
    arthaMood === "alert" ||
    arthaMood === "cautious";
  const isMoodRose = arthaMood === "urgent" || arthaMood === "dip";

  const orbitalNodes = useMemo(() => {
    const ringItems = favoriteItems.slice(0, 6);
    const leftCount = Math.ceil(ringItems.length / 2);
    const rightCount = ringItems.length - leftCount;

    const wingY = (idxInWing: number, totalInWing: number): number => {
      if (totalInWing <= 1) return 48;
      if (totalInWing === 2) return idxInWing === 0 ? 27 : 69;
      return idxInWing === 0 ? 18 : idxInWing === 1 ? 48 : 78;
    };

    const wingX = (side: "left" | "right", yPct: number): number => {
      const distFromMid = Math.abs(yPct - 48) / 30;
      const inward = distFromMid * 4.5;
      return side === "left" ? 15.5 + inward : 84.5 - inward;
    };

    return ringItems.map((item, idx) => {
      const isLeft = idx < leftCount;
      const idxInWing = isLeft ? idx : idx - leftCount;
      const totalInWing = isLeft ? leftCount : rightCount;
      const yPct = wingY(idxInWing, totalInWing);
      const xPct = wingX(isLeft ? "left" : "right", yPct);
      return { item, xPct, yPct };
    });
  }, [favoriteItems]);

  const overflowFavorites = useMemo(() => favoriteItems.slice(6), [favoriteItems]);
  const horizon = getHorizonTheme();

  return (
    <div className="w-full max-w-full min-w-0 space-y-6">
      {/* Above-the-fold Hero Canvas (CRED Editorial Vertical Canvas: <= 2 focal groups at 360px) */}
      <section
        data-no-tab-swipe="true"
        className={`liquid-glass relative overflow-hidden rounded-3xl p-4 sm:p-6 flex flex-col justify-between gap-4 ${
          stageMode === "presenter"
            ? "min-h-[calc(100dvh-10.5rem)] md:min-h-[calc(100dvh-5.5rem)]"
            : "min-h-[calc(100dvh-11.5rem)] sm:min-h-[440px]"
        }`}
      >
        {/* Horizon Accent Backdrop */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br ${horizon.ambientGradient}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-12 h-36 w-36 rounded-full blur-2xl ${horizon.orbGlow}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r opacity-75 ${horizon.horizonBar}`}
        />

        {/* Artha Sanctuary Interactive Stage */}
        <div
          ref={stageRef}
          onPointerMove={handleStagePointerMove}
          onPointerLeave={handleStagePointerLeave}
          style={{
            transform: prefersReducedMotion
              ? undefined
              : "perspective(1050px) rotateX(0deg) rotateY(0deg)",
            transition: "transform 220ms ease-out",
          }}
          className="artha-sanctuary-stage relative z-10 flex-1 flex flex-col justify-center rounded-2xl p-3 sm:p-5 overflow-hidden"
        >
          <ArthaSanctuaryBackdrop
            stageMode={stageMode}
            botTargetX={botTargetX}
            botTargetY={botTargetY}
            prefersReducedMotion={prefersReducedMotion}
            sanctuaryGlowStyle={sanctuaryGlowStyle}
            isMoodRose={isMoodRose}
            isMoodWarm={isMoodWarm}
            aiSpeaking={aiSpeaking}
            isDarkMode={isDarkMode}
          />

          <LayoutGroup id="artha-home-stage">
            <AnimatePresence mode="wait">
              {stageMode === "roam" && (
                <ArthaRoamStage
                  activeThought={activeThought}
                  onBubbleAction={handleBubbleAction}
                  onPokeReaction={handlePokeReaction}
                  botTargetX={botTargetX}
                  botTargetY={botTargetY}
                  arthaMood={arthaMood}
                  arthaPersona={arthaPersona}
                  roamPoseContext={roamPoseContext}
                  patrolIdx={patrolIdx}
                  pokeNonce={pokeNonce}
                  lookX={activeWaypoint.nx}
                  lookY={activeWaypoint.ny}
                  onBotTap={handleBotTap}
                  sharedDockLayoutId={sharedDockLayoutId}
                  prefersReducedMotion={prefersReducedMotion}
                  onOpenSearch={() => setSearchOpen(true)}
                  onOpenMenu={() => setStageMode("menu")}
                  onOpenPresenter={openPresenterMode}
                />
              )}

              {stageMode === "menu" && (
                <ArthaOrbitMenuStage
                  favoriteItems={favoriteItems}
                  orbitalNodes={orbitalNodes}
                  overflowFavorites={overflowFavorites}
                  arthaMood={arthaMood}
                  arthaPersona={arthaPersona}
                  arthaPoseContext={arthaPoseContext}
                  pokeNonce={pokeNonce}
                  activeThought={activeThought}
                  sharedDockLayoutId={sharedDockLayoutId}
                  isSmViewport={isSmViewport}
                  prefersReducedMotion={prefersReducedMotion}
                  onBotTap={handleBotTap}
                  onBubbleAction={handleBubbleAction}
                  onPokeReaction={handlePokeReaction}
                  onOpenCustomize={() => setCustomizeOpen(true)}
                  onBackToRoam={() => setStageMode("roam")}
                  onOpenPresenter={openPresenterMode}
                  onNavigate={(href) => router.push(href)}
                  renderFavoriteMetric={renderFavoriteMetric}
                  renderFavoriteIcon={renderFavoriteIcon}
                />
              )}

              {stageMode === "presenter" && (
                <ArthaPresenterPanel
                  arthaMood={arthaMood}
                  arthaPersona={arthaPersona}
                  arthaPoseContext={arthaPoseContext}
                  sharedDockLayoutId={sharedDockLayoutId}
                  prefersReducedMotion={prefersReducedMotion}
                  activeMonth={activeMonth}
                  aiHistory={aiHistory}
                  aiApiKey={aiConfig.apiKey}
                  aiModel={aiConfig.model}
                  aiQuery={aiQuery}
                  aiLoading={aiLoading}
                  aiElapsedSeconds={aiElapsedSeconds}
                  aiSpeaking={aiSpeaking}
                  aiError={aiError}
                  lastPrompt={lastPrompt}
                  transcriptOpen={transcriptOpen}
                  copiedBriefing={copiedBriefing}
                  latestAssistantTurn={latestAssistantTurn}
                  latestUserTurn={latestUserTurn}
                  briefingContextStatus={briefingContextStatus}
                  aiInputRef={aiInputRef}
                  onBotTap={handleBotTap}
                  onBackToRoam={() => {
                    setTranscriptOpen(false);
                    setStageMode("roam");
                  }}
                  onOpenMenu={() => {
                    setTranscriptOpen(false);
                    setStageMode("menu");
                  }}
                  onToggleTranscript={() => setTranscriptOpen((v) => !v)}
                  onCloseTranscript={() => setTranscriptOpen(false)}
                  onClearHistory={clearAiHistory}
                  onCopyBriefing={() => void handleCopyBriefing()}
                  onAskAi={(promptOverride) => void handleAskAi(promptOverride)}
                  onCancelAi={handleCancelAi}
                  onChangeQuery={setAiQuery}
                />
              )}
            </AnimatePresence>
          </LayoutGroup>
        </div>
      </section>

      {/* Below-the-Fold Calm Editorial Sections (hidden when Ask Artha presenter owns the screen) */}
      {stageMode !== "presenter" && (
        <div className="space-y-6 pb-2">
          {/* Live Telemetry Snapshot */}
          <section className="space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 px-1">
              Live Snapshot · {activeMonth}
            </h2>
            <HomeStatusStrip
              loading={loading}
              telemetry={telemetry}
              pendingCount={pendingCount}
              online={online}
            />
          </section>

          {/* Pinned Favorites Breathing List */}
          {favoriteItems.length > 0 && (
            <section className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-1">
                <h2 className="text-[11px] font-semibold uppercase tracking-widest text-amber-400 flex items-center gap-1.5">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  <span>Pinned Favorites</span>
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    setCustomizeOpen(true);
                  }}
                  className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 px-3 text-xs font-semibold text-zinc-300 transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Edit</span>
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {favoriteItems.map((item) => {
                  const metric = renderFavoriteMetric(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        router.push(item.href);
                      }}
                      className="cursor-pointer liquid-glass rounded-2xl p-3.5 min-h-[64px] flex items-center justify-between gap-3 text-left hover:border-emerald-500/40 transition active:scale-[0.98]"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="h-9 w-9 rounded-xl bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                          {renderFavoriteIcon(item.id)}
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-bold text-white truncate">{item.label}</div>
                          <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                            {metric.secondary}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span
                          className={`text-xs font-bold font-mono tabular-nums ${metric.tone}`}
                        >
                          {metric.primary}
                        </span>
                        <ArrowRight className="h-3.5 w-3.5 text-zinc-500" />
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Quick Actions (<= 2 Hops; Sync Now lives in AppShell header + /sync) */}
          <section className="space-y-2.5">
            <h2 className="text-[11px] font-semibold uppercase tracking-widest text-zinc-400 px-1">
              Quick Actions
            </h2>
            <HomeQuickActionsDock />
          </section>
        </div>
      )}

      {/* Quick Search Sheet (portaled BottomSheet + backStack.ts) */}
      <QuickSearchSheet
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        searchQuery={searchQuery}
        onChangeQuery={setSearchQuery}
        searchResults={searchResults}
        searchInputRef={searchInputRef}
        onSelectHit={(href) => router.push(href)}
      />

      {/* Customize ★ Favorites Sheet (portaled BottomSheet + backStack.ts) */}
      <CustomizeFavoritesSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        isStarred={isStarred}
        onToggle={toggle}
        renderFavoriteIcon={renderFavoriteIcon}
      />
    </div>
  );
}
