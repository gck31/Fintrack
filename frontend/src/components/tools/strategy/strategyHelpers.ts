"use client";

import type {
  InvestmentStrategyRecord,
  StrategyTradeAction,
} from "@/lib/db";
import type { StrategyHoldingSummary } from "@/lib/strategyLedger";

export type ViewMode = "overview" | "holdings" | "history" | "simulator";
export type HoldingsTab = "strategy" | "overlap";
export type DividendInputMode = "per_unit" | "total_payout";

export interface ToastState {
  text: string;
  tone: "emerald" | "amber" | "rose";
}

export interface TickerMatch {
  strategy: InvestmentStrategyRecord;
  holding: StrategyHoldingSummary;
}

export interface SheetStrategyState {
  mode: "editing" | "auto_single" | "pick_matching" | "pick_buy" | "pick_any";
  tickerMatches: TickerMatch[];
  resolvedStrategy: InvestmentStrategyRecord | null;
  needsUserPick: boolean;
}

export interface QuickPickHolding {
  holding: StrategyHoldingSummary;
  totalQty: number;
  strategyCount: number;
  strategyBadge: string;
}

export interface SimulatorChartsData {
  sectors: Array<{ label: string; value: number; pct: number; color: string }>;
  totalValue: number;
  topWeights: StrategyHoldingSummary[];
  divergingPnl: StrategyHoldingSummary[];
  maxAbsPnl: number;
}

export const SECTOR_PALETTE = [
  "#10B981",
  "#38BDF8",
  "#F59E0B",
  "#A78BFA",
  "#FB7185",
  "#2DD4BF",
  "#94A3B8",
] as const;

export const SESSION_STATE_KEY = "fintrack_strategy_ledger_state_v1";
export const USD_INR_STORAGE_KEY = "fintrack_strategy_usdinr_v1";

export const TRADE_ACTIONS: Array<{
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

export const SOURCE_GROUP_PRESETS = ["7 Bar", "InvestingPro"] as const;
export const BROKER_PRESETS = ["Zerodha Kite", "INDmoney"] as const;
export const STRATEGY_TYPE_PRESETS = [
  "Smallcase",
  "Short Term",
  "Long Term",
  "Model Portfolio",
] as const;

export function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function dispatchLocalChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
  }
}

export function todayDateStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parsePositiveNum(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function parseOptionalPositive(raw: string): number | null {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return null;
  const n = Number(cleaned);
  return Number.isFinite(n) && n > 0 ? n : null;
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
}

export function slugifyId(raw: string): string {
  return (
    raw
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "item"
  );
}
