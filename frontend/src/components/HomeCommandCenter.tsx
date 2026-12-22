"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, LayoutGroup, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Briefcase,
  Calculator,
  CalendarDays,
  Check,
  Copy,
  CreditCard,
  History,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingUp,
  X,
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
import { getPendingDirtyCount, syncWithServer } from "@/lib/sync";
import {
  computeArthaMood,
  resolveArthaTelemetry,
  type ArthaTelemetryInput,
} from "@/lib/arthaMascotEngine";
import { AiBriefingRenderer } from "./AiBriefingRenderer";
import {
  ArthaMascot,
  ArthaThoughtCard,
  useArthaPersona,
  type ArthaStageMode,
  type ArthaThoughtBubble,
} from "./ArthaMascot";
import { PondRipple } from "./PondRipple";
import { BottomSheet } from "./BottomSheet";
import { SkeletonBlock } from "./FinTrackSkeleton";
import { OdometerNumber, usePrefersReducedMotion } from "./OdometerNumber";

function subscribeSmViewport(callback: () => void): () => void {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return () => {};
  }
  const mq = window.matchMedia("(min-width: 640px)");
  mq.addEventListener("change", callback);
  return () => mq.removeEventListener("change", callback);
}

function getSmViewportSnapshot(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return true;
  }
  return window.matchMedia("(min-width: 640px)").matches;
}

function useIsSmViewport(): boolean {
  return useSyncExternalStore(subscribeSmViewport, getSmViewportSnapshot, () => true);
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

function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

function getHorizonTheme() {
  const hr = new Date().getHours();
  if (hr >= 5 && hr < 12) {
    return {
      ambientGradient: "from-amber-400/20 via-emerald-400/10 to-transparent",
      horizonBar: "from-amber-400 via-emerald-400 to-teal-400",
      orbGlow: "bg-amber-400/15",
    };
  }
  if (hr >= 12 && hr < 17) {
    return {
      ambientGradient: "from-emerald-400/16 via-teal-400/10 to-amber-400/10",
      horizonBar: "from-emerald-400 via-teal-400 to-amber-400",
      orbGlow: "bg-emerald-400/15",
    };
  }
  return {
    ambientGradient: "from-amber-500/22 via-rose-500/10 to-emerald-500/14",
    horizonBar: "from-amber-400 via-orange-400 to-emerald-400",
    orbGlow: "bg-amber-500/20",
  };
}

function getTodayStrings() {
  const now = new Date();
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return {
    dateStr: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    monthLabel: `${months[m - 1]}-${String(y).slice(-2)}`,
  };
}

interface SearchHit {
  id: string;
  group: "Ticker" | "Card" | "Voucher" | "Expense";
  title: string;
  subtitle: string;
  valueText: string;
  href: string;
}

const SUGGESTED_AI_PROMPTS = [
  "Analyze my portfolio concentration",
  "How can I cut this month's spend?",
  "Compare my 7 Bar vs InvestingPro returns",
  "Check my card dues & unused vouchers",
];

const PATROL_WAYPOINTS: Array<{ nx: number; ny: number }> = [
  { nx: 0, ny: 0 },
  { nx: -0.68, ny: -0.24 },
  { nx: 0.62, ny: 0.22 },
  { nx: -0.45, ny: 0.28 },
  { nx: 0.7, ny: -0.22 },
];

const SANCTUARY_MOTES: Array<{
  left: string;
  top: string;
  size: number;
  tone: "gold" | "emerald";
  delay: string;
  duration: string;
}> = [
  { left: "14%", top: "24%", size: 4, tone: "gold", delay: "0s", duration: "8.2s" },
  { left: "28%", top: "62%", size: 3, tone: "emerald", delay: "1.4s", duration: "9.4s" },
  { left: "44%", top: "18%", size: 3.5, tone: "gold", delay: "2.6s", duration: "7.8s" },
  { left: "66%", top: "30%", size: 4, tone: "emerald", delay: "0.8s", duration: "10.1s" },
  { left: "78%", top: "58%", size: 3, tone: "gold", delay: "3.1s", duration: "8.9s" },
  { left: "88%", top: "22%", size: 3.5, tone: "gold", delay: "1.9s", duration: "9.2s" },
];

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
  const [syncing, setSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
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

  // Quick Search & Customize Favorites modals
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [customizeOpen, setCustomizeOpen] = useState(false);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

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

  // ⌘K / Ctrl+K shortcut + Escape / Android back unwinding
  useEffect(() => {
    const unwindTopOverlay = (): boolean => {
      if (searchOpen) {
        setSearchOpen(false);
        return true;
      }
      if (customizeOpen) {
        setCustomizeOpen(false);
        return true;
      }
      if (transcriptOpen) {
        setTranscriptOpen(false);
        return true;
      }
      if (stageMode === "presenter") {
        setStageMode("roam");
        return true;
      }
      if (stageMode === "menu") {
        setStageMode("roam");
        return true;
      }
      return false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape" && unwindTopOverlay()) {
        e.preventDefault();
      }
    };

    const onAndroidBack = (e: Event) => {
      if (unwindTopOverlay()) {
        e.preventDefault();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("fintrack:android-back", onAndroidBack);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("fintrack:android-back", onAndroidBack);
    };
  }, [searchOpen, customizeOpen, transcriptOpen, stageMode]);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    } else {
      setSearchQuery("");
    }
  }, [searchOpen]);

  const handleHomeSync = async () => {
    if (syncing) return;
    triggerHaptic(10);
    setSyncing(true);
    const res = await syncWithServer(false, { manual: true });
    setSyncing(false);
    await loadSnapshot();
    if (!res.ok) {
      setSyncToast(`Sync paused (${res.error || "offline"})`);
      setTimeout(() => setSyncToast(null), 3000);
    }
  };

  // Compute live telemetry across all modules
  const telemetry = useMemo(() => {
    const summaries = strategies.map((s) => computeStrategySummary(s, trades, cmps));
    let inValue = 0;
    let inNetPnl = 0;
    let usValue = 0;
    let usNetPnl = 0;
    let latestFxRateInr: number | null = null;
    let openTickers = 0;
    let topStrategy: { name: string; returnPct: number } | null = null;
    const searchableHoldings: Array<{
      ticker: string;
      stockName: string;
      strategyName: string;
      currency: string;
      marketValue: number;
    }> = [];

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

  const renderFavoriteMetric = (id: FavoriteId): { primary: string; secondary: string; tone: string } => {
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
      // Poke reaction in menu mode cycles witty live-telemetry lines without closing the menu
      setThoughtIdx((prev) => prev + 1);
      return;
    }
    // Presenter mode: tapping bot toggles Conversation Transcript drawer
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
      isSyncing: syncing,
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
      syncing,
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
      isLanSyncing: syncing,
      hasSpendSpike: arthaResolved.hasSpendSpike,
    }),
    [isDarkMode, arthaResolved.highVoucherBalance, syncing, arthaResolved.hasSpendSpike]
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

  const isMoodWarm = arthaMood === "thinking" || arthaMood === "urgent" || arthaMood === "alert" || arthaMood === "cautious";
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

  const statusTone = !online || pendingCount > 0 ? "amber" : "emerald";
  const horizon = getHorizonTheme();

  return (
    <div className="w-full max-w-full min-w-0">
      {/* Main Full-Canvas Spatial AI Companion & Command Center */}
      <section
        data-no-tab-swipe="true"
        className="liquid-glass relative overflow-hidden rounded-3xl p-4 sm:p-6 min-h-[calc(100dvh-10.5rem)] md:min-h-[calc(100dvh-5.5rem)] flex flex-col justify-between gap-4"
      >
        {/* Sunset Horizon Accent Backdrop */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-32 bg-gradient-to-br ${horizon.ambientGradient}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-12 -right-12 h-40 w-40 rounded-full blur-2xl ${horizon.orbGlow}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r opacity-75 ${horizon.horizonBar}`}
        />

        {/* Compact Top Command Header */}
        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span
                title={
                  statusTone === "emerald"
                    ? "Online & synced"
                    : !online
                    ? "Offline mode"
                    : `${pendingCount} pending local edits`
                }
                className={`h-2 w-2 rounded-full shrink-0 ${
                  statusTone === "emerald" ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
                }`}
              />
              <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400 truncate">
                Artha Companion
              </span>
            </div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate mt-0.5">
              {getGreeting()}
            </h1>
            <p className="text-xs text-zinc-400 truncate mt-0.5">
              {loading
                ? "Reading local IndexedDB vault..."
                : `${activeMonth} · ${online ? "Wi-Fi Ready" : "Offline"} · ${
                    pendingCount > 0 ? `${pendingCount} unsynced` : "All synced"
                  }`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(10);
                setSearchOpen(true);
              }}
              aria-label="Quick Search"
              className="relative overflow-hidden cursor-pointer min-h-[40px] inline-flex items-center gap-2 rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/10 px-3 py-2 text-xs font-medium text-zinc-300 shrink-0 transition active:scale-95"
            >
              <PondRipple tone="emerald" hapticMs={false} />
              <Search className="relative z-10 h-4 w-4 text-emerald-400" />
              <span className="relative z-10 hidden sm:inline">Search</span>
              <kbd className="relative z-10 hidden md:inline-block rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400">
                ⌘K
              </kbd>
            </button>
          </div>
        </div>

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
          {/* Subtle Gold-to-Emerald Top Hairline */}
          <div
            aria-hidden="true"
            className="artha-sanctuary-hairline pointer-events-none absolute inset-x-6 top-0 h-[1.5px] rounded-full opacity-90"
          />

          {/* Soft Ambient Sunlit / Hearth Glow + Organic Horizon Curve + Bokeh Motes */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden"
          >
            {/* Persona-Aware Radial Hearth Glow Following Artha */}
            <motion.div
              animate={{
                x: stageMode === "roam" ? botTargetX : 0,
                y: stageMode === "roam" ? botTargetY * 0.45 : 0,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 52, damping: 18 }
              }
              style={sanctuaryGlowStyle}
              className="absolute left-1/2 bottom-10 -translate-x-1/2 h-48 w-[280px] sm:w-[400px] rounded-full blur-2xl"
            />

            {/* Subtle Mood Halo Cushion */}
            <motion.div
              animate={{
                x: stageMode === "roam" ? botTargetX : 0,
                y: stageMode === "roam" ? botTargetY * 0.45 : 0,
              }}
              transition={
                prefersReducedMotion
                  ? { duration: 0 }
                  : { type: "spring", stiffness: 58, damping: 16 }
              }
              className={`absolute left-1/2 bottom-8 -translate-x-1/2 h-16 w-40 rounded-full blur-xl transition-colors duration-300 ${
                isMoodRose
                  ? "bg-rose-400/20"
                  : isMoodWarm
                  ? "bg-amber-400/20"
                  : aiSpeaking
                  ? "bg-emerald-400/25"
                  : "bg-amber-300/10"
              }`}
            />

            {/* Slow-Drifting Gold & Emerald Bokeh Motes (disabled under reduced motion) */}
            {!prefersReducedMotion &&
              SANCTUARY_MOTES.map((mote, idx) => (
                <span
                  key={idx}
                  className="artha-sanctuary-mote absolute rounded-full blur-[0.5px]"
                  style={{
                    left: mote.left,
                    top: mote.top,
                    width: `${mote.size}px`,
                    height: `${mote.size}px`,
                    backgroundColor:
                      mote.tone === "gold"
                        ? isDarkMode
                          ? "rgba(229, 184, 91, 0.58)"
                          : "rgba(202, 155, 72, 0.42)"
                        : isDarkMode
                        ? "rgba(16, 185, 129, 0.52)"
                        : "rgba(16, 185, 129, 0.34)",
                    animationDelay: mote.delay,
                    animationDuration: mote.duration,
                  }}
                />
              ))}

            {/* Gentle Curved Organic Horizon Hill / Arch */}
            <svg
              viewBox="0 0 1000 180"
              preserveAspectRatio="none"
              className="absolute inset-x-0 bottom-0 h-28 sm:h-36 w-full"
            >
              <path
                d="M0,118 Q260,52 520,96 T1000,76 L1000,180 L0,180 Z"
                className="artha-sanctuary-hill-back"
              />
              <path
                d="M0,136 Q320,88 640,124 T1000,110 L1000,180 L0,180 Z"
                className="artha-sanctuary-hill-front"
              />
            </svg>
          </div>

          <LayoutGroup id="artha-home-stage">
            <AnimatePresence mode="wait">
              {stageMode === "roam" && (
                <motion.div
                  key="stage-roam"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
                  className="relative min-h-[248px] sm:min-h-[276px] flex flex-col items-center justify-between gap-2 pt-1 pb-1"
                >
                  {/* Stage-anchored Thought Card (never clips off 360px edges while Artha patrols below) */}
                  {activeThought && (
                    <div className="relative z-20 w-full max-w-full px-1">
                      <ArthaThoughtCard
                        thoughtBubble={activeThought}
                        onAction={handleBubbleAction}
                        onPoke={handlePokeReaction}
                        reducedMotion={prefersReducedMotion}
                      />
                    </div>
                  )}

                  <div className="flex-1 min-h-[140px] flex items-center justify-center w-full">
                    <motion.div
                      animate={{ x: botTargetX, y: botTargetY }}
                      transition={
                        prefersReducedMotion
                          ? { duration: 0 }
                          : { type: "spring", stiffness: 58, damping: 16 }
                      }
                    >
                      <ArthaMascot
                        mode="roam"
                        mood={arthaMood}
                        persona={arthaPersona}
                        poseContext={roamPoseContext}
                        patrolTick={patrolIdx}
                        pokeNonce={pokeNonce}
                        lookX={activeWaypoint.nx}
                        lookY={activeWaypoint.ny}
                        onTap={handleBotTap}
                        bubblePlacement="none"
                        layoutId={sharedDockLayoutId}
                        reducedMotion={prefersReducedMotion}
                        size="lg"
                      />
                    </motion.div>
                  </div>

                {/* Calm Stage Hint & Direct 1-Tap Triggers */}
                <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-[11px] text-zinc-400">
                    Tap Artha to jump or ask AI
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setStageMode("menu");
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-amber-300 transition active:scale-95"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      <span>Favorites</span>
                    </button>
                    <button
                      type="button"
                      onClick={openPresenterMode}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-3 py-1.5 text-xs font-bold text-emerald-300 transition active:scale-95"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Ask Artha AI</span>
                    </button>
                  </div>
                </div>
              </motion.div>
            )}

            {stageMode === "menu" && (
              <motion.div
                key="stage-menu"
                initial={{ opacity: 0, scale: 0.98 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.98 }}
                transition={{ duration: 0.2 }}
                className="relative space-y-3.5 py-1"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Radial Orbit Hub
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setCustomizeOpen(true);
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Customize ★</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setStageMode("roam");
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Patrol</span>
                    </button>
                  </div>
                </div>

                {favoriteItems.length === 0 ? (
                  <div className="flex flex-col items-center text-center gap-3 py-2">
                    <ArthaMascot
                      mode="menu"
                      mood={arthaMood}
                      persona={arthaPersona}
                      poseContext={arthaPoseContext}
                      pokeNonce={pokeNonce}
                      onTap={handleBotTap}
                      onBubbleAction={handleBubbleAction}
                      onBubblePoke={handlePokeReaction}
                      thoughtBubble={activeThought}
                      bubblePlacement="inline"
                      layoutId={sharedDockLayoutId}
                      reducedMotion={prefersReducedMotion}
                      size="md"
                    />
                    <div className="liquid-glass rounded-2xl p-4 w-full max-w-lg text-center space-y-3">
                      <p className="text-xs text-zinc-400">
                        No modules pinned yet. Jump straight into a core tool or tap{" "}
                        <strong>Pick Favorites</strong> to customize your orbit.
                      </p>
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Link
                          href="/tools?tool=strategy-ledger"
                          onClick={() => triggerHaptic(10)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
                        >
                          <Briefcase className="h-3.5 w-3.5" />
                          <span>Strategy Ledger</span>
                        </Link>
                        <Link
                          href="/tools?tool=daily-ledger"
                          onClick={() => triggerHaptic(10)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
                        >
                          <CalendarDays className="h-3.5 w-3.5" />
                          <span>Daily Ledger</span>
                        </Link>
                        <Link
                          href="/tools?tool=goals"
                          onClick={() => triggerHaptic(10)}
                          className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
                        >
                          <Target className="h-3.5 w-3.5" />
                          <span>Goals</span>
                        </Link>
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setCustomizeOpen(true);
                          }}
                          className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3.5 py-1.5 text-xs font-bold text-amber-300 transition"
                        >
                          <Star className="h-3.5 w-3.5" />
                          <span>Pick Favorites</span>
                        </button>
                      </div>
                    </div>
                  </div>
                ) : (
                  <>
                    {/* Desktop & Tablet (sm+): Radial Orbital Ring Stage */}
                    <div className="hidden sm:block relative h-[380px] md:h-[410px] w-full">
                      {/* Faint Radial SVG Tethers & Orbital Ring Guide */}
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 w-full h-full"
                      >
                        <ellipse
                          cx="50"
                          cy="48"
                          rx="34"
                          ry="34"
                          fill="none"
                          stroke="rgba(16,185,129,0.16)"
                          strokeWidth="1"
                          vectorEffect="non-scaling-stroke"
                          strokeDasharray="4 4"
                        />
                        {orbitalNodes.map(({ item, xPct, yPct }) => (
                          <line
                            key={`tether-${item.id}`}
                            x1="50"
                            y1="48"
                            x2={xPct}
                            y2={yPct}
                            stroke="rgba(16,185,129,0.28)"
                            strokeWidth="1.25"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 3"
                          />
                        ))}
                      </svg>

                      {/* Center Bot Core */}
                      <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center text-center gap-1.5 w-[230px] md:w-[260px]">
                        <ArthaMascot
                          mode="menu"
                          mood={arthaMood}
                          persona={arthaPersona}
                          poseContext={arthaPoseContext}
                          pokeNonce={pokeNonce}
                          onTap={handleBotTap}
                          onBubbleAction={handleBubbleAction}
                          onBubblePoke={handlePokeReaction}
                          thoughtBubble={activeThought}
                          bubblePlacement="inline"
                          layoutId={isSmViewport ? sharedDockLayoutId : undefined}
                          reducedMotion={prefersReducedMotion}
                          size="md"
                        />
                      </div>

                      {/* Radial Orbital Favorite Nodes */}
                      {orbitalNodes.map(({ item, xPct, yPct }) => {
                        const metric = renderFavoriteMetric(item.id);
                        return (
                          <motion.button
                            key={item.id}
                            type="button"
                            initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.88 }}
                            animate={prefersReducedMotion ? undefined : { opacity: 1, scale: 1 }}
                            transition={{ type: "spring", stiffness: 260, damping: 22 }}
                            style={{ left: `${xPct}%`, top: `${yPct}%` }}
                            onClick={() => {
                              triggerHaptic(10);
                              router.push(item.href);
                            }}
                            className="cursor-pointer absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[176px] md:w-[205px] min-h-[44px] liquid-glass rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:border-emerald-500/45 transition active:scale-[0.97]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="h-8 w-8 rounded-xl bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                                {renderFavoriteIcon(item.id)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-white truncate">
                                  {item.label}
                                </div>
                                <div className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}>
                                  {metric.primary}
                                </div>
                              </div>
                            </div>
                            <ArrowRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                          </motion.button>
                        );
                      })}
                    </div>

                    {overflowFavorites.length > 0 && (
                      <div className="hidden sm:grid sm:grid-cols-3 gap-2 pt-1">
                        {overflowFavorites.map((item) => {
                          const metric = renderFavoriteMetric(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic(10);
                                router.push(item.href);
                              }}
                              className="cursor-pointer liquid-glass rounded-2xl px-3 py-2 min-h-[44px] flex items-center justify-between gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.98]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                {renderFavoriteIcon(item.id)}
                                <span className="text-[11px] font-bold text-white truncate">
                                  {item.label}
                                </span>
                              </div>
                              <span className={`text-[11px] font-bold font-mono tabular-nums shrink-0 ${metric.tone}`}>
                                {metric.primary}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    )}

                    {/* Mobile (< 640px): Compact 2x2 Orbital Satellite Pods Framing the Bot */}
                    <div className="sm:hidden relative space-y-2.5">
                      <svg
                        viewBox="0 0 100 100"
                        preserveAspectRatio="none"
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 w-full h-full opacity-75"
                      >
                        {favoriteItems[0] && (
                          <line
                            x1="50"
                            y1="50"
                            x2="25"
                            y2="18"
                            stroke="rgba(16,185,129,0.28)"
                            strokeWidth="1.25"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 3"
                          />
                        )}
                        {favoriteItems[1] && (
                          <line
                            x1="50"
                            y1="50"
                            x2="75"
                            y2="18"
                            stroke="rgba(16,185,129,0.28)"
                            strokeWidth="1.25"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 3"
                          />
                        )}
                        {favoriteItems[2] && (
                          <line
                            x1="50"
                            y1="50"
                            x2="25"
                            y2="82"
                            stroke="rgba(16,185,129,0.28)"
                            strokeWidth="1.25"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 3"
                          />
                        )}
                        {favoriteItems[3] && (
                          <line
                            x1="50"
                            y1="50"
                            x2="75"
                            y2="82"
                            stroke="rgba(16,185,129,0.28)"
                            strokeWidth="1.25"
                            vectorEffect="non-scaling-stroke"
                            strokeDasharray="4 3"
                          />
                        )}
                      </svg>

                      <div className="relative z-10 grid grid-cols-2 gap-2">
                        {favoriteItems.slice(0, 2).map((item) => {
                          const metric = renderFavoriteMetric(item.id);
                          return (
                            <button
                              key={item.id}
                              type="button"
                              onClick={() => {
                                triggerHaptic(10);
                                router.push(item.href);
                              }}
                              className="cursor-pointer liquid-glass rounded-2xl px-2.5 py-2 min-h-[44px] flex items-center gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.97]"
                            >
                              <span className="h-7 w-7 rounded-lg bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                                {renderFavoriteIcon(item.id)}
                              </span>
                              <div className="min-w-0">
                                <div className="text-[11px] font-bold text-white truncate">
                                  {item.label}
                                </div>
                                <div className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}>
                                  {metric.primary}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>

                      <div className="relative z-10 flex flex-col items-center text-center gap-1.5 py-0.5">
                        <ArthaMascot
                          mode="menu"
                          mood={arthaMood}
                          persona={arthaPersona}
                          poseContext={arthaPoseContext}
                          pokeNonce={pokeNonce}
                          onTap={handleBotTap}
                          onBubbleAction={handleBubbleAction}
                          onBubblePoke={handlePokeReaction}
                          thoughtBubble={activeThought}
                          bubblePlacement="inline"
                          layoutId={!isSmViewport ? sharedDockLayoutId : undefined}
                          reducedMotion={prefersReducedMotion}
                          size="md"
                        />
                      </div>

                      {favoriteItems.length > 2 && (
                        <div className="relative z-10 grid grid-cols-2 gap-2">
                          {favoriteItems.slice(2).map((item) => {
                            const metric = renderFavoriteMetric(item.id);
                            return (
                              <button
                                key={item.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic(10);
                                  router.push(item.href);
                                }}
                                className="cursor-pointer liquid-glass rounded-2xl px-2.5 py-2 min-h-[44px] flex items-center gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.97]"
                              >
                                <span className="h-7 w-7 rounded-lg bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                                  {renderFavoriteIcon(item.id)}
                                </span>
                                <div className="min-w-0">
                                  <div className="text-[11px] font-bold text-white truncate">
                                    {item.label}
                                  </div>
                                  <div className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}>
                                    {metric.primary}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}

                {/* Primary Bottom-Center Orbital Dock CTA: Ask Artha AI */}
                <div className="flex justify-center pt-1">
                  <button
                    type="button"
                    onClick={openPresenterMode}
                    className="cursor-pointer w-full sm:w-auto sm:min-w-[300px] min-h-[46px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black font-bold text-xs sm:text-sm px-6 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition active:scale-[0.99]"
                  >
                    <Bot className="h-4 w-4" />
                    <span>Ask Artha AI (Stage Presenter)</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </motion.div>
            )}

            {stageMode === "presenter" && (
              <motion.div
                key="stage-presenter"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                transition={{ duration: 0.2 }}
                className="relative space-y-3.5 py-1"
              >
                {/* Top Presenter Controls */}
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setTranscriptOpen(false);
                        setStageMode("roam");
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      <span>Patrol</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setTranscriptOpen(false);
                        setStageMode("menu");
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-amber-300"
                    >
                      <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      <span>Favorites</span>
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setTranscriptOpen((v) => !v);
                      }}
                      className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                        transcriptOpen
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-white/[0.06] hover:bg-white/[0.1] border-white/10 text-zinc-200"
                      }`}
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Transcript ({aiHistory.length})</span>
                    </button>
                    <Link
                      href="/sync?tab=ai"
                      aria-label="Open AI Advisor settings"
                      className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white"
                    >
                      <Settings className="h-4 w-4" />
                    </Link>
                  </div>
                </div>

                {/* Stage Presenter Bot Header */}
                <div className="flex flex-col items-center text-center gap-1">
                  <ArthaMascot
                    mode="presenter"
                    mood={arthaMood}
                    persona={arthaPersona}
                    poseContext={arthaPoseContext}
                    onTap={handleBotTap}
                    layoutId={sharedDockLayoutId}
                    reducedMotion={prefersReducedMotion}
                    size="md"
                    ariaLabel="Tap Artha avatar to toggle conversation transcript"
                  />
                  <div className="flex flex-wrap items-center justify-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
                        aiLoading
                          ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                          : aiSpeaking
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-white/[0.06] border-white/10 text-zinc-300"
                      }`}
                    >
                      <span
                        className={`h-1.5 w-1.5 rounded-full ${
                          aiLoading
                            ? "bg-amber-400 animate-ping"
                            : aiSpeaking
                            ? "bg-emerald-400 animate-pulse"
                            : "bg-emerald-400"
                        }`}
                      />
                      {aiLoading
                        ? "Thinking..."
                        : aiSpeaking
                        ? "Speaking"
                        : "AI Advisor Ready"}
                    </span>
                    <span className="text-[11px] text-zinc-400">
                      Tap avatar for transcript
                    </span>
                  </div>
                </div>

                {/* Avatar-Tap Conversation Transcript Drawer OR Single Executive Briefing Card */}
                <AnimatePresence mode="wait">
                  {transcriptOpen ? (
                    <motion.div
                      key="ai-transcript"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="liquid-glass rounded-2xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
                        <div className="flex items-center gap-2">
                          <MessageSquare className="h-4 w-4 text-emerald-400" />
                          <span className="text-xs font-bold text-white">
                            Conversation Transcript
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                            ({aiHistory.length})
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          {aiHistory.length > 0 && (
                            <button
                              type="button"
                              onClick={() => {
                                triggerHaptic(10);
                                clearAiHistory();
                              }}
                              className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-2.5 py-1 text-[11px] font-semibold text-rose-300"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Clear History</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setTranscriptOpen(false)}
                            aria-label="Close transcript"
                            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {aiHistory.length === 0 ? (
                        <p className="text-xs text-zinc-400 py-4 text-center">
                          No conversation turns yet. Ask a question below to start your briefing history.
                        </p>
                      ) : (
                        <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                          {aiHistory.map((turn) => (
                            <div
                              key={turn.id}
                              className={`rounded-xl p-3 border text-xs ${
                                turn.role === "user"
                                  ? "bg-emerald-500/10 border-emerald-500/25 text-zinc-100"
                                  : "bg-[#16161A] border-white/[0.08] text-zinc-200"
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1">
                                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                                  {turn.role === "user" ? "You" : "Artha AI"}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                  {new Date(turn.timestamp).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                  {turn.model ? ` · ${turn.model.split("/").pop()}` : ""}
                                </span>
                              </div>
                              <AiBriefingRenderer
                                content={turn.content}
                                thinking={turn.thinking}
                                compact
                              />
                            </div>
                          ))}
                        </div>
                      )}
                    </motion.div>
                  ) : (
                    <motion.div
                      key="ai-briefing"
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: 8 }}
                      className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3"
                    >
                      <div className="space-y-1.5 border-b border-white/[0.08] pb-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                              AI Briefing
                            </span>
                            <span className="text-[11px] font-mono text-zinc-400 truncate">
                              {latestAssistantTurn?.model || aiConfig.model}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span
                              className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                                briefingContextStatus.isActive
                                  ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                                  : "bg-white/[0.04] border-white/[0.08] text-zinc-400"
                              }`}
                            >
                              <span
                                className={`h-1.5 w-1.5 rounded-full ${
                                  briefingContextStatus.isActive ? "bg-emerald-400" : "bg-zinc-500"
                                }`}
                              />
                              {briefingContextStatus.isActive ? "Local Context" : "Local Context OFF"}
                            </span>
                            {latestAssistantTurn && !aiLoading && (
                              <button
                                type="button"
                                onClick={() => void handleCopyBriefing()}
                                aria-label="Copy latest AI briefing"
                                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
                              >
                                {copiedBriefing ? (
                                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                                ) : (
                                  <Copy className="h-3.5 w-3.5" />
                                )}
                                <span>{copiedBriefing ? "Copied" : "Copy"}</span>
                              </button>
                            )}
                            {latestUserTurn && !aiLoading && (
                              <button
                                type="button"
                                onClick={() => void handleAskAi(latestUserTurn.content)}
                                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Retry</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {briefingContextStatus.isActive && briefingContextStatus.domains.length > 0 && (
                          <div
                            aria-label="Local financial context domains included"
                            className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-400"
                          >
                            {briefingContextStatus.domains.map((dom, dIdx) => {
                              const isDeep = briefingContextStatus.deepDomains.includes(dom);
                              return (
                                <React.Fragment key={dom}>
                                  {dIdx > 0 && (
                                    <span aria-hidden="true" className="text-zinc-600">
                                      ·
                                    </span>
                                  )}
                                  <span
                                    className={
                                      isDeep
                                        ? "font-semibold text-emerald-300"
                                        : "text-zinc-400"
                                    }
                                  >
                                    {dom}
                                  </span>
                                </React.Fragment>
                              );
                            })}
                          </div>
                        )}
                      </div>

                      {aiError && (
                        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300 space-y-2">
                          <p>{aiError}</p>
                          <div className="flex flex-wrap items-center gap-2">
                            {lastPrompt && aiConfig.apiKey && !aiLoading && (
                              <button
                                type="button"
                                onClick={() => void handleAskAi(lastPrompt)}
                                className="cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 px-3 py-1.5 text-xs font-semibold text-white"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                                <span>Retry</span>
                              </button>
                            )}
                            {!aiConfig.apiKey ? (
                              <Link
                                href="/sync?tab=ai"
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-bold text-black"
                              >
                                <span>Configure OpenRouter Key in Settings</span>
                                <ArrowRight className="h-3.5 w-3.5" />
                              </Link>
                            ) : (
                              <Link
                                href="/sync?tab=ai"
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200"
                              >
                                <Settings className="h-3.5 w-3.5" />
                                <span>Switch :free Model</span>
                              </Link>
                            )}
                          </div>
                        </div>
                      )}

                      {!aiConfig.apiKey && !latestAssistantTurn && !aiError && (
                        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5">
                          <div className="text-xs font-bold text-amber-300">
                            Connect your free OpenRouter API key to unlock AI briefings
                          </div>
                          <p className="text-[11px] text-zinc-300 leading-relaxed">
                            Your key stays only on this device and calls OpenRouter directly—so your AI Financial Advisor works over mobile data even when away from your laptop.
                          </p>
                          <Link
                            href="/sync?tab=ai"
                            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black transition"
                          >
                            <span>Configure OpenRouter Key in Settings</span>
                            <ArrowRight className="h-3.5 w-3.5" />
                          </Link>
                        </div>
                      )}

                      {aiLoading ? (
                        <div className="py-3 space-y-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-xs font-semibold text-amber-300 tabular-nums">
                              Analyzing your local Dexie ledger &amp; querying OpenRouter... ({aiElapsedSeconds}s)
                            </div>
                            <button
                              type="button"
                              onClick={handleCancelAi}
                              className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0"
                            >
                              Cancel
                            </button>
                          </div>
                          <p className="text-[11px] text-zinc-400">
                            Free OpenRouter models can take 10–45s during peak load. Waiting up to 65s...
                          </p>
                          <div className="h-2.5 w-3/4 rounded-full bg-white/[0.08] animate-pulse" />
                          <div className="h-2.5 w-1/2 rounded-full bg-white/[0.06] animate-pulse" />
                        </div>
                      ) : latestAssistantTurn ? (
                        <div className="space-y-2">
                          {latestUserTurn && (
                            <div className="text-[11px] font-semibold text-zinc-400 truncate">
                              Q: {latestUserTurn.content}
                            </div>
                          )}
                          <AiBriefingRenderer
                            content={latestAssistantTurn.content}
                            thinking={latestAssistantTurn.thinking}
                          />
                        </div>
                      ) : aiConfig.apiKey ? (
                        <p className="text-xs text-zinc-300 leading-relaxed">
                          Ask anything about your{" "}
                          <strong className="text-white">Strategy Ledger</strong>,{" "}
                          <strong className="text-white">{activeMonth}</strong> bills,{" "}
                          <strong className="text-white">credit cards</strong>, or{" "}
                          <strong className="text-white">loans &amp; goals</strong>. Pick a prompt below or type your question.
                        </p>
                      ) : null}
                    </motion.div>
                  )}
                </AnimatePresence>

                {/* Suggested Follow-Up Prompt Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {SUGGESTED_AI_PROMPTS.map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      disabled={aiLoading}
                      onClick={() => void handleAskAi(prompt)}
                      className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-500/35 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition disabled:opacity-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>

                {/* Ask Anything Input Bar */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    void handleAskAi();
                  }}
                  className="flex items-center gap-2 min-w-0"
                >
                  <input
                    ref={aiInputRef}
                    type="text"
                    value={aiQuery}
                    onChange={(e) => setAiQuery(e.target.value)}
                    placeholder="Ask about portfolio, bills, or cards..."
                    aria-label="Ask Artha AI Financial Advisor"
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#16161A] border border-white/15 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading || !aiQuery.trim()}
                    aria-label="Send question to Artha AI"
                    className="cursor-pointer shrink-0 min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 transition disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Ask</span>
                  </button>
                </form>
              </motion.div>
            )}
            </AnimatePresence>
          </LayoutGroup>
        </div>

        {/* Live Local-Data Status Strip & Quick-Action Dock (hidden when Ask Artha presenter owns the stage) */}
        {stageMode !== "presenter" && (
          <>
            <div className="relative z-10 grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Link
                href="/tools?tool=strategy-ledger"
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3 min-w-0 transition"
              >
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
                  Strategy Ledger
                </div>
                {loading ? (
                  <div className="mt-1 space-y-1.5" aria-busy="true">
                    <SkeletonBlock className="h-5 w-24 rounded-md" />
                    <SkeletonBlock className="h-3 w-20 rounded" />
                  </div>
                ) : (
                  <>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-white mt-0.5 truncate">
                      <OdometerNumber
                        value={
                          telemetry.inValue > 0
                            ? telemetry.inValue
                            : telemetry.usValue > 0
                            ? telemetry.usValue
                            : 0
                        }
                        format={(n) =>
                          telemetry.inValue > 0
                            ? formatStrategyCompact(n, "INR")
                            : telemetry.usValue > 0
                            ? formatStrategyCompact(n, "USD")
                            : "₹0"
                        }
                        ready={!loading}
                        scopeKey="home-strategy-value"
                      />
                    </div>
                    <div
                      className={`text-[10px] font-mono tabular-nums truncate mt-0.5 ${
                        telemetry.inNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      <OdometerNumber
                        value={telemetry.inNetPnl}
                        format={(n) => `${n >= 0 ? "+" : ""}${formatStrategyCompact(n, "INR")}`}
                        ready={!loading}
                        scopeKey="home-strategy-pnl"
                      />
                      {telemetry.usValue > 0
                        ? ` · ${formatStrategyCompact(telemetry.usValue, "USD")}`
                        : ""}
                    </div>
                  </>
                )}
              </Link>

              <Link
                href="/expenses"
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-amber-500/35 p-3 min-w-0 transition"
              >
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
                  Unpaid Bills
                </div>
                {loading ? (
                  <div className="mt-1 space-y-1.5" aria-busy="true">
                    <SkeletonBlock className="h-5 w-16 rounded-md" />
                    <SkeletonBlock className="h-3 w-14 rounded" />
                  </div>
                ) : (
                  <>
                    <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5 truncate">
                      <OdometerNumber
                        value={telemetry.unpaidCount}
                        format={(n) => `${Math.round(n)} left`}
                        ready={!loading}
                        scopeKey="home-unpaid-count"
                      />
                    </div>
                    <div className="text-[10px] font-mono tabular-nums text-zinc-400 truncate mt-0.5">
                      <OdometerNumber
                        value={telemetry.unpaidAmount}
                        format={(n) => formatIndianCompact(n)}
                        ready={!loading}
                        scopeKey="home-unpaid-amount"
                      />
                    </div>
                  </>
                )}
              </Link>

              <Link
                href="/sync"
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3 min-w-0 transition"
              >
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
                  Sync Queue
                </div>
                {loading ? (
                  <div className="mt-1 space-y-1.5" aria-busy="true">
                    <SkeletonBlock className="h-5 w-20 rounded-md" />
                    <SkeletonBlock className="h-3 w-12 rounded" />
                  </div>
                ) : (
                  <>
                    <div
                      className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 truncate ${
                        pendingCount > 0 ? "text-amber-400" : "text-emerald-400"
                      }`}
                    >
                      <OdometerNumber
                        value={pendingCount}
                        format={(n) => `${Math.round(n)} pending`}
                        ready={!loading}
                        scopeKey="home-sync-pending"
                      />
                    </div>
                    <div className="text-[10px] text-zinc-400 truncate mt-0.5">
                      {online ? "Ready" : "Offline"}
                    </div>
                  </>
                )}
              </Link>
            </div>

            {/* 2. Quick-Action Dock (<= 2 Hops) */}
            <div className="relative z-10 flex flex-wrap items-center gap-2 pt-1">
              <Link
                href="/tools?tool=strategy-ledger&action=log"
                onClick={() => triggerHaptic(10)}
                className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black shadow-md shadow-emerald-500/15 active:scale-95 transition"
              >
                <PondRipple tone="neutral" hapticMs={false} />
                <Plus className="relative z-10 h-3.5 w-3.5 stroke-[2.5]" />
                <span className="relative z-10">Log EOD Trade</span>
              </Link>

              <Link
                href="/tools?tool=daily-ledger&today=1"
                onClick={() => triggerHaptic(10)}
                className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] px-3.5 py-2 text-xs font-semibold text-zinc-100 active:scale-95 transition"
              >
                <PondRipple tone="emerald" hapticMs={false} />
                <CalendarDays className="relative z-10 h-3.5 w-3.5 text-emerald-400" />
                <span className="relative z-10">+ Daily Spend</span>
              </Link>

              <Link
                href="/expenses"
                onClick={() => triggerHaptic(10)}
                className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] px-3.5 py-2 text-xs font-semibold text-zinc-100 active:scale-95 transition"
              >
                <PondRipple tone="amber" hapticMs={false} />
                <Receipt className="relative z-10 h-3.5 w-3.5 text-amber-400" />
                <span className="relative z-10">Monthly Expenses</span>
              </Link>

              <button
                type="button"
                onClick={() => void handleHomeSync()}
                disabled={syncing}
                className="relative overflow-hidden cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] px-3.5 py-2 text-xs font-semibold text-zinc-100 active:scale-95 transition disabled:opacity-50"
              >
                <PondRipple tone="emerald" hapticMs={false} />
                <RefreshCw className={`relative z-10 h-3.5 w-3.5 text-emerald-400 ${syncing ? "animate-spin" : ""}`} />
                <span className="relative z-10">{syncing ? "Syncing..." : "Sync Now"}</span>
              </button>
            </div>
          </>
        )}

        {syncToast && (
          <div className="relative z-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-medium text-emerald-300">
            {syncToast}
          </div>
        )}
      </section>

      {/* Quick Search Modal (⌘K / Mobile Search) */}
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {searchOpen && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                onClick={() => setSearchOpen(false)}
                className="fixed inset-0 z-[70] bg-black/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 pt-12 sm:pt-4 pb-[calc(0.75rem+env(safe-area-inset-bottom))]"
              >
                <motion.div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Quick search"
                  initial={{ y: 24, opacity: 0 }}
                  animate={{ y: 0, opacity: 1 }}
                  exit={{ y: 24, opacity: 0 }}
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-lg max-h-full min-h-0 flex flex-col liquid-glass rounded-3xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-center gap-2 shrink-0">
                    <div className="relative flex-1 min-w-0">
                      <Search className="h-4 w-4 text-emerald-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        ref={searchInputRef}
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Search tickers, cards, vouchers, or bills..."
                        aria-label="Quick search across local data"
                        className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/15 pl-9 pr-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => setSearchOpen(false)}
                      aria-label="Close quick search"
                      className="cursor-pointer min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white shrink-0"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="min-h-0 overflow-y-auto overscroll-contain space-y-1.5 pr-0.5">
                    {searchResults.length === 0 ? (
                      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.06] p-6 text-center text-xs text-zinc-400">
                        No matching tickers, cards, vouchers, or bills found offline.
                      </div>
                    ) : (
                      searchResults.map((hit) => (
                        <button
                          key={hit.id}
                          type="button"
                          onClick={() => {
                            triggerHaptic(10);
                            setSearchOpen(false);
                            router.push(hit.href);
                          }}
                          className="cursor-pointer w-full text-left min-h-[44px] rounded-xl bg-[#0D0D0F] hover:bg-white/[0.06] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3 transition"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-2">
                              <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-300 shrink-0">
                                {hit.group}
                              </span>
                              <span className="text-xs font-bold text-white truncate">
                                {hit.title}
                              </span>
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {hit.subtitle}
                            </div>
                          </div>
                          <span className="text-xs font-mono tabular-nums font-semibold text-zinc-200 shrink-0">
                            {hit.valueText}
                          </span>
                        </button>
                      ))
                    )}
                  </div>
                </motion.div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body
        )}

      {/* Customize ★ Favorites Sheet */}
      <BottomSheet
        open={customizeOpen}
        onClose={() => setCustomizeOpen(false)}
        maxWidthClass="max-w-lg"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
        ariaLabel="Pin modules and tools"
      >
        <div className="flex items-center justify-between gap-2">
          <div>
            <span className="text-[11px] font-semibold uppercase tracking-widest text-amber-400">
              Home Telemetry
            </span>
            <h3 className="text-base font-bold text-white">Pin Modules &amp; Tools (★)</h3>
          </div>
          <button
            type="button"
            onClick={() => setCustomizeOpen(false)}
            aria-label="Close customize favorites"
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2">
          {FAVORITE_CATALOG.map((item) => {
            const starred = isStarred(item.id);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  toggle(item.id);
                }}
                className={`cursor-pointer w-full min-h-[44px] rounded-2xl border px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition ${
                  starred
                    ? "bg-amber-500/10 border-amber-500/35"
                    : "bg-[#0D0D0F] border-white/[0.08]"
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {renderFavoriteIcon(item.id)}
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-white truncate">{item.label}</div>
                    <div className="text-[11px] text-zinc-400 truncate">{item.subtitle}</div>
                  </div>
                </div>
                <Star
                  className={`h-4 w-4 shrink-0 ${
                    starred ? "fill-amber-400 text-amber-400" : "text-zinc-500"
                  }`}
                />
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setCustomizeOpen(false)}
          className="cursor-pointer w-full min-h-[44px] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs"
        >
          Done
        </button>
      </BottomSheet>
    </div>
  );
}
