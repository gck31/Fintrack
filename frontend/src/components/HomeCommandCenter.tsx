"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Briefcase,
  Calculator,
  CalendarDays,
  CreditCard,
  Flame,
  Plus,
  Receipt,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Star,
  Target,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import {
  db,
  type CreditCardRecord,
  type DailyLedgerEntryRecord,
  type ExpenseRecord,
  type GoalProfileRecord,
  type GoalRecord,
  type InvestmentStrategyRecord,
  type LoanProfileRecord,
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
import { getEffectiveMonthExpenses, getStoredActiveMonth } from "@/lib/finance";
import { formatINR, formatIndianCompact, formatLakhs } from "@/lib/format";
import {
  computeStrategySummary,
  formatStrategyCompact,
  formatStrategyMoney,
} from "@/lib/strategyLedger";
import { getPendingDirtyCount, syncWithServer } from "@/lib/sync";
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

export function HomeCommandCenter() {
  const router = useRouter();
  const { favorites, toggle, isStarred } = useFavorites();

  const [loading, setLoading] = useState(true);
  const [online, setOnline] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncToast, setSyncToast] = useState<string | null>(null);
  const [pendingCount, setPendingCount] = useState(0);
  const [activeMonth, setActiveMonth] = useState(getStoredActiveMonth);

  // Local Dexie snapshots
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [strategies, setStrategies] = useState<InvestmentStrategyRecord[]>([]);
  const [trades, setTrades] = useState<StrategyTradeRecord[]>([]);
  const [cmps, setCmps] = useState<StrategyHoldingCmpRecord[]>([]);
  const [dailyEntries, setDailyEntries] = useState<DailyLedgerEntryRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [goalProfiles, setGoalProfiles] = useState<GoalProfileRecord[]>([]);
  const [loanProfiles, setLoanProfiles] = useState<LoanProfileRecord[]>([]);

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
    };
  }, [loadSnapshot]);

  // ⌘K / Ctrl+K shortcut + Escape / Android back handling
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((prev) => !prev);
        return;
      }
      if (e.key === "Escape") {
        if (searchOpen) {
          e.preventDefault();
          setSearchOpen(false);
        } else if (customizeOpen) {
          e.preventDefault();
          setCustomizeOpen(false);
        }
      }
    };
    const onAndroidBack = (e: Event) => {
      if (searchOpen) {
        e.preventDefault();
        setSearchOpen(false);
      } else if (customizeOpen) {
        e.preventDefault();
        setCustomizeOpen(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("fintrack:android-back", onAndroidBack);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("fintrack:android-back", onAndroidBack);
    };
  }, [searchOpen, customizeOpen]);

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
    // 1. Strategy Ledger totals (IN in INR, US in USD)
    const summaries = strategies.map((s) => computeStrategySummary(s, trades, cmps));
    let inValue = 0;
    let inNetPnl = 0;
    let usValue = 0;
    let usNetPnl = 0;
    let openTickers = 0;
    const searchableHoldings: Array<{
      ticker: string;
      stockName: string;
      strategyName: string;
      currency: string;
      marketValue: number;
    }> = [];

    for (const sum of summaries) {
      openTickers += sum.openPositionsCount;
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

    // 2. Monthly Expense Tool (active month)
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

    // 3. Wallet: Cards + Vouchers
    const totalCreditLimit = cards.reduce((acc, c) => acc + c.card_limit, 0);
    const totalCardDue = cards.reduce((acc, c) => acc + c.amount_due, 0);
    const vouchers = notesVouchers.filter((n) => n.kind === "voucher");
    const totalVoucherBalance = vouchers.reduce(
      (acc, v) => acc + Math.max(0, v.remaining_amount),
      0
    );
    const activeVoucherCount = vouchers.filter((v) => v.remaining_amount > 0).length;

    // 4. Daily Ledger (today + current month)
    const { dateStr, monthLabel } = getTodayStrings();
    let todayDailySpend = 0;
    let monthDailySpend = 0;
    for (const entry of dailyEntries) {
      if (entry.date_str === dateStr) todayDailySpend += entry.amount;
      if (entry.month_label === monthLabel) monthDailySpend += entry.amount;
    }

    // 5. Goals
    const goalsCurrent = goals.reduce((acc, g) => acc + g.current_value, 0);
    const goalsTarget = goals.reduce((acc, g) => acc + g.target_amount, 0);

    return {
      inValue,
      inNetPnl,
      usValue,
      usNetPnl,
      openTickers,
      searchableHoldings,
      monthItems,
      unpaidCount,
      unpaidAmount,
      paidCount,
      activeBillsCount,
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
    activeMonth,
    cards,
    notesVouchers,
    dailyEntries,
    goals,
    goalProfiles,
    loanProfiles,
  ]);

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

  const statusTone = !online || pendingCount > 0 ? "amber" : "emerald";
  const horizon = getHorizonTheme();

  return (
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0">
      {/* 1. Companion Avatar Hero Card (Liquid Glass + Sunset Horizon) */}
      <section className="liquid-glass relative overflow-hidden rounded-3xl p-4 sm:p-6 space-y-4">
        {/* Sunset Horizon Accent Backdrop */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-0 top-0 h-28 bg-gradient-to-br ${horizon.ambientGradient}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-10 -right-10 h-36 w-36 rounded-full blur-2xl ${horizon.orbGlow}`}
        />
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute inset-x-6 top-0 h-[2px] rounded-full bg-gradient-to-r opacity-75 ${horizon.horizonBar}`}
        />

        <div className="relative z-10 flex items-start justify-between gap-3">
          <div className="flex items-center gap-3.5 min-w-0">
            {/* Sleek Geometric Bot Companion Emblem */}
            <div className="relative shrink-0">
              <div className="h-14 w-14 rounded-2xl bg-gradient-to-br from-emerald-500/20 via-[#16161A] to-amber-500/20 border border-emerald-500/35 flex items-center justify-center shadow-lg shadow-emerald-500/10">
                <svg
                  viewBox="0 0 40 40"
                  className="h-9 w-9"
                  aria-hidden="true"
                >
                  <rect
                    x="7"
                    y="10"
                    width="26"
                    height="20"
                    rx="7"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="2"
                  />
                  <line
                    x1="20"
                    y1="5"
                    x2="20"
                    y2="10"
                    stroke="#F59E0B"
                    strokeWidth="2"
                    strokeLinecap="round"
                  />
                  <circle cx="20" cy="4.5" r="2" fill="#F59E0B" />
                  <circle cx="15" cy="19" r="2.2" fill="#10B981" />
                  <circle cx="25" cy="19" r="2.2" fill="#10B981" />
                  <path
                    d="M15 24.5 Q20 27.5 25 24.5"
                    fill="none"
                    stroke="#10B981"
                    strokeWidth="1.8"
                    strokeLinecap="round"
                  />
                </svg>
              </div>
              <span
                title={
                  statusTone === "emerald"
                    ? "Online & synced"
                    : !online
                    ? "Offline mode"
                    : `${pendingCount} pending local edits`
                }
                className={`absolute -bottom-0.5 -right-0.5 h-3.5 w-3.5 rounded-full border-2 border-[#16161A] ${
                  statusTone === "emerald" ? "bg-emerald-400" : "bg-amber-400 animate-pulse"
                }`}
              />
            </div>

            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
                FinTrack Companion
              </div>
              <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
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
          </div>

          {/* Desktop ⌘K / Mobile Search Trigger */}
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

        {/* Live Local-Data Status Strip */}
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
