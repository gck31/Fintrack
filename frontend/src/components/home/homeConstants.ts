"use client";

import { useSyncExternalStore } from "react";
import type {
  CreditCardRecord,
  DailyLedgerEntryRecord,
  ExpenseRecord,
  GoalProfileRecord,
  GoalRecord,
  InvestmentStrategyRecord,
  LoanProfileRecord,
  MonthMetaRecord,
  MonthlyRecord,
  NoteVoucherRecord,
  StrategyHoldingCmpRecord,
  StrategyTradeRecord,
} from "@/lib/db";
import type { FavoriteId } from "@/lib/favorites";
import type { BudgetStreakInfo } from "@/lib/finance";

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

export function useIsSmViewport(): boolean {
  return useSyncExternalStore(subscribeSmViewport, getSmViewportSnapshot, () => true);
}

export function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function getGreeting(): string {
  const hr = new Date().getHours();
  if (hr < 12) return "Good morning";
  if (hr < 17) return "Good afternoon";
  return "Good evening";
}

export function getHorizonTheme() {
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

export function getTodayStrings() {
  const now = new Date();
  const months = [
    "Jan",
    "Feb",
    "Mar",
    "Apr",
    "May",
    "Jun",
    "Jul",
    "Aug",
    "Sep",
    "Oct",
    "Nov",
    "Dec",
  ];
  const y = now.getFullYear();
  const m = now.getMonth() + 1;
  const d = now.getDate();
  return {
    dateStr: `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`,
    monthLabel: `${months[m - 1]}-${String(y).slice(-2)}`,
  };
}

export interface SearchHit {
  id: string;
  group: "Ticker" | "Card" | "Voucher" | "Expense";
  title: string;
  subtitle: string;
  valueText: string;
  href: string;
}

export interface HomeTelemetry {
  inValue: number;
  inNetPnl: number;
  usValue: number;
  usNetPnl: number;
  latestFxRateInr: number | null;
  openTickers: number;
  topStrategy: { name: string; returnPct: number } | null;
  searchableHoldings: Array<{
    ticker: string;
    stockName: string;
    strategyName: string;
    currency: string;
    marketValue: number;
  }>;
  monthItems: Array<{
    expense: ExpenseRecord;
    effectiveAmount: number;
    isPaid: boolean;
    isArchived: boolean;
  }>;
  unpaidCount: number;
  unpaidAmount: number;
  paidCount: number;
  activeBillsCount: number;
  streak: BudgetStreakInfo;
  totalCreditLimit: number;
  totalCardDue: number;
  vouchers: NoteVoucherRecord[];
  totalVoucherBalance: number;
  activeVoucherCount: number;
  todayDailySpend: number;
  monthDailySpend: number;
  goalsCount: number;
  goalProfilesCount: number;
  goalsCurrent: number;
  goalsTarget: number;
  loanProfilesCount: number;
}

export interface FavoriteMetric {
  primary: string;
  secondary: string;
  tone: string;
}

export type FavoriteMetricRenderer = (id: FavoriteId) => FavoriteMetric;

export interface HomeLocalSnapshot {
  expenses: ExpenseRecord[];
  monthlyRecords: MonthlyRecord[];
  monthsMeta: MonthMetaRecord[];
  cards: CreditCardRecord[];
  notesVouchers: NoteVoucherRecord[];
  strategies: InvestmentStrategyRecord[];
  trades: StrategyTradeRecord[];
  cmps: StrategyHoldingCmpRecord[];
  dailyEntries: DailyLedgerEntryRecord[];
  goals: GoalRecord[];
  goalProfiles: GoalProfileRecord[];
  loanProfiles: LoanProfileRecord[];
}

export const SUGGESTED_AI_PROMPTS = [
  "Analyze my portfolio concentration",
  "How can I cut this month's spend?",
  "Compare my 7 Bar vs InvestingPro returns",
  "Check my card dues & unused vouchers",
];

export const PATROL_WAYPOINTS: Array<{ nx: number; ny: number }> = [
  { nx: 0, ny: 0 },
  { nx: -0.68, ny: -0.24 },
  { nx: 0.62, ny: 0.22 },
  { nx: -0.45, ny: 0.28 },
  { nx: 0.7, ny: -0.22 },
];

export const SANCTUARY_MOTES: Array<{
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
