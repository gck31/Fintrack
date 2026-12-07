"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Briefcase,
  Calculator,
  CalendarDays,
  CreditCard,
  Flame,
  History,
  MessageSquare,
  Plus,
  Receipt,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Star,
  Target,
  Trash2,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import {
  askFinTrackAi,
  useAiConfig,
  useAiHistory,
  type AiChatMessageInput,
  type AiChatTurn,
} from "@/lib/aiAdvisor";
import { buildFinTrackAiContext, buildFinTrackSystemPrompt } from "@/lib/aiContextBuilder";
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
  MiniBotAvatar,
  type BotStageMode,
  type BotStatus,
  type BotThoughtBubble,
} from "./MiniBotAvatar";
import { PondRipple } from "./PondRipple";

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

function renderInlineFormatted(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={idx} className="font-bold text-white">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code
          key={idx}
          className="rounded bg-white/[0.08] px-1 py-0.5 font-mono text-[11px] text-emerald-300"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedBriefingText({ content }: { content: string }) {
  const lines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div className="space-y-2 text-xs sm:text-[13px] leading-relaxed text-zinc-200 tabular-nums">
      {lines.map((line, i) => {
        const bulletMatch = line.match(/^(?:[-*•]|(\d+)\.)\s+(.*)$/);
        if (bulletMatch) {
          const numMarker = bulletMatch[1];
          const body = bulletMatch[2];
          return (
            <div key={i} className="flex items-start gap-2">
              <span className="mt-1 shrink-0 text-[11px] font-mono font-bold text-emerald-400">
                {numMarker ? `${numMarker}.` : "•"}
              </span>
              <span className="min-w-0 flex-1">{renderInlineFormatted(body)}</span>
            </div>
          );
        }
        if (line.startsWith("#")) {
          const cleanHeading = line.replace(/^#+\s*/, "");
          return (
            <div key={i} className="text-xs font-bold uppercase tracking-wider text-emerald-400 pt-1">
              {renderInlineFormatted(cleanHeading)}
            </div>
          );
        }
        return <p key={i}>{renderInlineFormatted(line)}</p>;
      })}
    </div>
  );
}

export function HomeCommandCenter() {
  const router = useRouter();
  const prefersReducedMotion = Boolean(useReducedMotion());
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

  // Spatial Mini-Bot World & AI Presenter state
  const [stageMode, setStageMode] = useState<BotStageMode>("roam");
  const [patrolIdx, setPatrolIdx] = useState(0);
  const [thoughtIdx, setThoughtIdx] = useState(0);
  const [stageBounds, setStageBounds] = useState({ width: 340, height: 220 });
  const stageRef = useRef<HTMLDivElement | null>(null);

  const [aiQuery, setAiQuery] = useState("");
  const [aiLoading, setAiLoading] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [transcriptOpen, setTranscriptOpen] = useState(false);
  const aiInputRef = useRef<HTMLInputElement | null>(null);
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
    const res = await syncWithServer(false);
    setSyncing(false);
    await loadSnapshot();
    setSyncToast(
      res.ok ? "Synced with laptop SQLite" : `Sync paused (${res.error || "offline"})`
    );
    setTimeout(() => setSyncToast(null), 3000);
  };

  // Compute live telemetry across all modules
  const telemetry = useMemo(() => {
    const summaries = strategies.map((s) => computeStrategySummary(s, trades, cmps));
    let inValue = 0;
    let inNetPnl = 0;
    let usValue = 0;
    let usNetPnl = 0;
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

  // Real-time Dexie thought bubbles for roaming mode
  const thoughtBubbles = useMemo<BotThoughtBubble[]>(() => {
    if (loading) {
      return [{ text: "Reading your local FinTrack vault...", tone: "emerald" }];
    }
    const list: BotThoughtBubble[] = [];
    if (telemetry.topStrategy) {
      const sign = telemetry.topStrategy.returnPct >= 0 ? "+" : "";
      list.push({
        text: `${telemetry.topStrategy.name} is leading at ${sign}${telemetry.topStrategy.returnPct.toFixed(1)}%`,
        tone: telemetry.topStrategy.returnPct >= 0 ? "emerald" : "rose",
      });
    } else if (strategies.length > 0) {
      list.push({
        text: `${telemetry.openTickers} open positions across ${strategies.length} strategies`,
        tone: "emerald",
      });
    }

    if (telemetry.unpaidCount > 0) {
      list.push({
        text: `You have ${telemetry.unpaidCount} unpaid bill${
          telemetry.unpaidCount === 1 ? "" : "s"
        } (${formatIndianCompact(telemetry.unpaidAmount)}) in ${activeMonth}`,
        tone: "amber",
      });
    } else if (telemetry.paidCount > 0) {
      list.push({
        text: `All ${telemetry.paidCount} bills settled in ${activeMonth}!`,
        tone: "emerald",
      });
    }

    if (telemetry.totalVoucherBalance > 0) {
      list.push({
        text: `${formatINR(telemetry.totalVoucherBalance)} sitting in unused vouchers`,
        tone: "emerald",
      });
    }

    if (pendingCount > 0) {
      list.push({
        text: `${pendingCount} local edit${pendingCount === 1 ? "" : "s"} ready to sync`,
        tone: "amber",
      });
    }

    if (telemetry.totalCardDue > 0) {
      list.push({
        text: `${formatINR(telemetry.totalCardDue)} due across your credit cards`,
        tone: "amber",
      });
    }

    if (telemetry.todayDailySpend > 0) {
      list.push({
        text: `${formatINR(telemetry.todayDailySpend)} logged in Daily Spend today`,
        tone: "emerald",
      });
    }

    if (telemetry.streak.streakMonths > 0) {
      list.push({
        text: `${telemetry.streak.streakMonths}-month Core Budget Streak active`,
        tone: telemetry.streak.isWithinBudget ? "emerald" : "rose",
      });
    }

    if (list.length === 0) {
      list.push({
        text: "Tap me to jump to Favorites or ask FinTrack AI!",
        tone: "emerald",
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

  const handleBotTap = () => {
    triggerHaptic(10);
    if (stageMode === "roam") {
      setStageMode("menu");
      return;
    }
    if (stageMode === "menu") {
      setStageMode("roam");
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

  const handleAskAi = async (promptOverride?: string) => {
    const question = (promptOverride ?? aiQuery).trim();
    if (!question || aiLoading) return;
    triggerHaptic(10);
    if (!promptOverride) setAiQuery("");
    setAiError(null);
    setAiLoading(true);
    setAiSpeaking(false);

    try {
      let contextText: string | null = null;
      if (aiConfig.includeFinancialContext) {
        const built = await buildFinTrackAiContext();
        contextText = built.summaryText;
      }

      const systemPrompt = buildFinTrackSystemPrompt(aiConfig.systemPersona, contextText);
      const recentTurns = aiHistory.slice(-6).map<AiChatMessageInput>((t) => ({
        role: t.role,
        content: t.content,
      }));
      const messages: AiChatMessageInput[] = [
        { role: "system", content: systemPrompt },
        ...recentTurns,
        { role: "user", content: question },
      ];

      const result = await askFinTrackAi({ messages, config: aiConfig });
      const nowIso = new Date().toISOString();
      const userTurn: AiChatTurn = {
        id: `u-${Date.now()}`,
        role: "user",
        content: question,
        timestamp: nowIso,
        contextIncluded: aiConfig.includeFinancialContext,
      };
      const assistantTurn: AiChatTurn = {
        id: `a-${Date.now() + 1}`,
        role: "assistant",
        content: result.reply,
        model: result.model,
        timestamp: nowIso,
        contextIncluded: aiConfig.includeFinancialContext,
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
      setAiError(
        err instanceof Error ? err.message : "Unable to reach OpenRouter right now."
      );
    } finally {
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
  const bubbleAlign =
    activeWaypoint.nx < -0.35 ? "left" : activeWaypoint.nx > 0.35 ? "right" : "center";

  const botStatus: BotStatus = aiLoading
    ? "thinking"
    : aiSpeaking
    ? "speaking"
    : !online
    ? "offline"
    : "idle";

  const statusTone = !online || pendingCount > 0 ? "amber" : "emerald";
  const horizon = getHorizonTheme();

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0">
      {/* 1. Spatial 3D-Styled Mini-Bot World Stage */}
      <section
        data-no-tab-swipe="true"
        className="liquid-glass relative overflow-hidden rounded-3xl p-4 sm:p-6 space-y-4"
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
                FinTrack Companion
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

        {/* Spatial Interactive Mini-Bot Stage */}
        <div
          ref={stageRef}
          className="relative z-10 rounded-2xl bg-[#0D0D0F]/70 border border-white/[0.08] p-3 sm:p-5 overflow-hidden"
        >
          {/* Subtle Orbital Stage Floor Rings */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 bottom-2 mx-auto h-24 w-64 sm:w-80 rounded-[100%] border border-emerald-500/15 bg-gradient-to-t from-emerald-500/5 to-transparent"
          />

          <AnimatePresence mode="wait">
            {stageMode === "roam" && (
              <motion.div
                key="stage-roam"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="relative min-h-[250px] sm:min-h-[270px] flex flex-col items-center justify-between pt-16 sm:pt-20 pb-1"
              >
                <div className="flex-1 flex items-center justify-center w-full">
                  <motion.div
                    animate={{ x: botTargetX, y: botTargetY }}
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 58, damping: 16 }
                    }
                  >
                    <MiniBotAvatar
                      mode="roam"
                      status={botStatus}
                      lookX={activeWaypoint.nx}
                      lookY={activeWaypoint.ny}
                      onTap={handleBotTap}
                      thoughtBubble={activeThought}
                      bubbleAlign={bubbleAlign}
                      reducedMotion={prefersReducedMotion}
                      size="lg"
                    />
                  </motion.div>
                </div>

                {/* Calm Stage Hint & Direct 1-Tap Triggers */}
                <div className="relative z-10 w-full flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
                  <span className="text-[11px] text-zinc-400">
                    Tap bot to jump or ask AI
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
                      <span>Ask FinTrack AI</span>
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
                className="relative space-y-4 py-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    Orbital Hub
                  </span>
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

                {/* Centered Bot + Warm Greeting */}
                <div className="flex flex-col items-center text-center gap-2">
                  <MiniBotAvatar
                    mode="menu"
                    status={botStatus}
                    onTap={handleBotTap}
                    reducedMotion={prefersReducedMotion}
                    size="md"
                  />
                  <div className="liquid-glass rounded-2xl px-4 py-2.5 max-w-md">
                    <p className="text-xs sm:text-sm font-medium text-zinc-100">
                      Hey! Where should we jump—or want to ask me about your money?
                    </p>
                  </div>
                </div>

                {/* Branch 1: ★ Favorites Orbital Nodes */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-400">
                      <Star className="h-3.5 w-3.5 fill-amber-400" />
                      Favorites ({favoriteItems.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setCustomizeOpen(true);
                      }}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-2.5 py-1 text-[11px] font-semibold text-zinc-200"
                    >
                      <Plus className="h-3.5 w-3.5 text-amber-400" />
                      <span>Customize ★</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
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
                          className="cursor-pointer liquid-glass rounded-2xl px-3.5 py-2.5 min-h-[44px] flex items-center justify-between gap-2.5 text-left hover:border-emerald-500/40 transition active:scale-[0.98]"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="h-8 w-8 rounded-xl bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                              {renderFavoriteIcon(item.id)}
                            </span>
                            <div className="min-w-0">
                              <div className="text-xs font-bold text-white truncate">
                                {item.label}
                              </div>
                              <div className="text-[10px] text-zinc-400 truncate tabular-nums">
                                {metric.secondary}
                              </div>
                            </div>
                          </div>
                          <span className={`text-xs font-bold font-mono tabular-nums shrink-0 ${metric.tone}`}>
                            {metric.primary}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Branch 2: Ask FinTrack AI Trigger */}
                <button
                  type="button"
                  onClick={openPresenterMode}
                  className="cursor-pointer w-full min-h-[46px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black font-bold text-xs sm:text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition active:scale-[0.99]"
                >
                  <Bot className="h-4 w-4" />
                  <span>Ask FinTrack AI (Stage Presenter)</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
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
                    <span>Roam Mode</span>
                  </button>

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
                  <MiniBotAvatar
                    mode="presenter"
                    status={botStatus}
                    onTap={handleBotTap}
                    reducedMotion={prefersReducedMotion}
                    size="md"
                    ariaLabel="Tap FinTrack Bot avatar to toggle conversation transcript"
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
                                  {turn.role === "user" ? "You" : "FinTrack AI"}
                                </span>
                                <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                                  {new Date(turn.timestamp).toLocaleTimeString([], {
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  })}
                                  {turn.model ? ` · ${turn.model.split("/").pop()}` : ""}
                                </span>
                              </div>
                              <FormattedBriefingText content={turn.content} />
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
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[0.08] pb-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            AI Briefing
                          </span>
                          <span className="text-[11px] font-mono text-zinc-400 truncate">
                            {latestAssistantTurn?.model || aiConfig.model}
                          </span>
                        </div>
                        <div className="flex items-center gap-2">
                          <span className="text-[10px] text-zinc-400">
                            {aiConfig.includeFinancialContext ? "Local Context ON" : "Context OFF"}
                          </span>
                          {latestUserTurn && !aiLoading && (
                            <button
                              type="button"
                              onClick={() => void handleAskAi(latestUserTurn.content)}
                              className="cursor-pointer min-h-[32px] inline-flex items-center gap-1 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] px-2 py-1 text-[11px] font-semibold text-zinc-300"
                            >
                              <RotateCcw className="h-3 w-3" />
                              <span>Retry</span>
                            </button>
                          )}
                        </div>
                      </div>

                      {aiError && (
                        <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300 space-y-2">
                          <p>{aiError}</p>
                          {!aiConfig.apiKey && (
                            <Link
                              href="/sync?tab=ai"
                              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-bold text-black"
                            >
                              <span>Configure OpenRouter Key in Settings</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </Link>
                          )}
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
                        <div className="py-3 space-y-2">
                          <div className="text-xs font-semibold text-amber-300">
                            Analyzing your local Dexie ledger &amp; querying OpenRouter...
                          </div>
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
                          <FormattedBriefingText content={latestAssistantTurn.content} />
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
                    placeholder="Ask anything about your portfolio, bills, or cards..."
                    aria-label="Ask FinTrack AI Financial Advisor"
                    className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#16161A] border border-white/15 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500/50"
                  />
                  <button
                    type="submit"
                    disabled={aiLoading || !aiQuery.trim()}
                    aria-label="Send question to FinTrack AI"
                    className="cursor-pointer shrink-0 min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 transition disabled:opacity-50"
                  >
                    <Send className="h-4 w-4" />
                    <span className="hidden sm:inline">Ask</span>
                  </button>
                </form>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Live Local-Data Status Strip (1-hop jump to core views) */}
        <div className="relative z-10 grid grid-cols-3 gap-2.5">
          <Link
            href="/tools?tool=strategy-ledger"
            className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3 min-w-0 transition"
          >
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
              Strategy Ledger
            </div>
            <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-white mt-0.5 truncate">
              {telemetry.inValue > 0
                ? formatStrategyCompact(telemetry.inValue, "INR")
                : telemetry.usValue > 0
                ? formatStrategyCompact(telemetry.usValue, "USD")
                : "₹0"}
            </div>
            <div
              className={`text-[10px] font-mono tabular-nums truncate mt-0.5 ${
                telemetry.inNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {telemetry.inNetPnl >= 0 ? "+" : ""}
              {formatStrategyCompact(telemetry.inNetPnl, "INR")}
              {telemetry.usValue > 0
                ? ` · ${formatStrategyCompact(telemetry.usValue, "USD")}`
                : ""}
            </div>
          </Link>

          <Link
            href="/expenses"
            className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-amber-500/35 p-3 min-w-0 transition"
          >
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
              Unpaid Bills
            </div>
            <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5 truncate">
              {telemetry.unpaidCount} left
            </div>
            <div className="text-[10px] font-mono tabular-nums text-zinc-400 truncate mt-0.5">
              {formatIndianCompact(telemetry.unpaidAmount)}
            </div>
          </Link>

          <Link
            href="/sync"
            className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3 min-w-0 transition"
          >
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 truncate">
              Sync Queue
            </div>
            <div
              className={`text-sm sm:text-base font-bold font-mono tabular-nums mt-0.5 truncate ${
                pendingCount > 0 ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              {pendingCount} pending
            </div>
            <div className="text-[10px] text-zinc-400 truncate mt-0.5">
              {online ? "Ready" : "Offline"}
            </div>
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

        {syncToast && (
          <div className="relative z-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2 text-xs font-medium text-emerald-300">
            {syncToast}
          </div>
        )}
      </section>

      {/* 3. Pinned Favorites (★) Live Telemetry Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <h2 className="text-sm sm:text-base font-bold text-white">Pinned Favorites</h2>
            <span className="rounded-full bg-white/[0.06] border border-white/[0.08] px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-400">
              {favoriteItems.length}
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setCustomizeOpen(true);
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold text-zinc-300 hover:text-white active:scale-95 transition"
          >
            <SlidersHorizontal className="h-3.5 w-3.5 text-amber-400" />
            <span>Customize ★</span>
          </button>
        </div>

        {favoriteItems.length === 0 ? (
          <div className="obsidian-card rounded-2xl p-6 text-center space-y-3">
            <p className="text-xs text-zinc-400">
              No modules starred yet. Tap <strong>Customize ★</strong> or the ★ button on any tool to pin it here.
            </p>
            <button
              type="button"
              onClick={() => setCustomizeOpen(true)}
              className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 border border-amber-500/35 px-4 py-2 text-xs font-bold text-amber-300"
            >
              <Star className="h-3.5 w-3.5" />
              <span>Pick Favorites</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {favoriteItems.map((item) => {
              const metric = renderFavoriteMetric(item.id);
              return (
                <div
                  key={item.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    triggerHaptic(10);
                    router.push(item.href);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      router.push(item.href);
                    }
                  }}
                  className="relative overflow-hidden cursor-pointer obsidian-card rounded-2xl p-4 hover:border-emerald-500/35 transition flex flex-col justify-between gap-3 min-h-[116px] active:scale-[0.99]"
                >
                  <PondRipple tone="emerald" hapticMs={false} />
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="h-8 w-8 rounded-xl bg-[#0D0D0F] border border-white/[0.08] flex items-center justify-center shrink-0">
                        {renderFavoriteIcon(item.id)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-white truncate">{item.label}</div>
                        <div className="text-[10px] text-zinc-500 uppercase tracking-wider">
                          {item.group}
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      aria-label={`Unstar ${item.label}`}
                      title="Unstar from Home"
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        triggerHaptic(10);
                        toggle(item.id);
                      }}
                      className="cursor-pointer min-h-[40px] min-w-[40px] -mt-1 -mr-1 flex items-center justify-center rounded-xl hover:bg-white/[0.06] text-amber-400 shrink-0"
                    >
                      <Star className="h-4 w-4 fill-amber-400" />
                    </button>
                  </div>

                  <div className="flex items-end justify-between gap-2 pt-1 border-t border-white/[0.06]">
                    <div className="min-w-0">
                      <div className={`text-lg font-bold font-mono tabular-nums truncate ${metric.tone}`}>
                        {metric.primary}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400 truncate">
                        {metric.secondary}
                      </div>
                    </div>
                    <ArrowRight className="h-4 w-4 text-zinc-500 shrink-0" />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* Wallet & Credit Snapshot Bar (1-hop jump to /cards) */}
      <section className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Link
          href="/cards"
          className="relative overflow-hidden obsidian-card rounded-2xl p-4 hover:border-emerald-500/35 transition flex items-center justify-between gap-3"
        >
          <PondRipple tone="amber" />
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-xl bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
              <Wallet className="h-5 w-5 text-amber-400" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">Wallet · Cards &amp; Cash</div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-400 truncate">
                Due {formatINR(telemetry.totalCardDue)} · Vault {formatINR(telemetry.totalVoucherBalance)}
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 shrink-0" />
        </Link>

        <Link
          href="/tools"
          className="relative overflow-hidden obsidian-card rounded-2xl p-4 hover:border-emerald-500/35 transition flex items-center justify-between gap-3"
        >
          <PondRipple tone="emerald" />
          <div className="flex items-center gap-3 min-w-0">
            <span className="h-10 w-10 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center shrink-0">
              <Flame className="h-5 w-5 text-emerald-400" />
            </span>
            <div className="min-w-0">
              <div className="text-xs font-bold text-white truncate">All Finance Tools</div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-400 truncate">
                Daily Today {formatINR(telemetry.todayDailySpend)} · {telemetry.goalsCount} Goals
              </div>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-zinc-500 shrink-0" />
        </Link>
      </section>

      {/* Quick Search Modal (⌘K / Mobile Search) */}
      <AnimatePresence>
        {searchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSearchOpen(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-start sm:items-center justify-center p-3 sm:p-4 pt-12 sm:pt-4"
          >
            <motion.div
              initial={{ y: 24, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 24, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[82vh] flex flex-col liquid-glass rounded-3xl p-4 sm:p-5 space-y-3"
            >
              <div className="flex items-center gap-2">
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

              <div className="overflow-y-auto space-y-1.5 pr-0.5">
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
      </AnimatePresence>

      {/* Customize ★ Favorites Sheet */}
      <AnimatePresence>
        {customizeOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setCustomizeOpen(false)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg max-h-[88vh] overflow-y-auto liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
            >
              <div className="mx-auto h-1 w-10 rounded-full bg-zinc-500/40 sm:hidden" />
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
