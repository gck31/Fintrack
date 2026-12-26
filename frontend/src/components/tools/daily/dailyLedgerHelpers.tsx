"use client";

import React from "react";
import {
  BookOpen,
  Car,
  Coffee,
  Dumbbell,
  Film,
  Gift,
  HeartPulse,
  Home,
  Package,
  Scissors,
  ShoppingBag,
  ShoppingBasket,
  Smartphone,
  Sparkles,
  Tag,
  Utensils,
  Wifi,
  Zap,
} from "lucide-react";
import type { DailyLedgerEntryRecord } from "@/lib/db";
import { formatINR } from "@/lib/format";

export const SHORT_MONTHS = [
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
] as const;

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] as const;

export interface CategoryPreset {
  key: string;
  label: string;
  iconKey: string;
  colorHex: string;
}

export const PRESET_CATEGORIES: CategoryPreset[] = [
  { key: "food", label: "Food", iconKey: "utensils", colorHex: "#F97316" },
  { key: "grocery", label: "Grocery", iconKey: "shopping-basket", colorHex: "#10B981" },
  { key: "travel", label: "Travel", iconKey: "car", colorHex: "#3B82F6" },
  { key: "shopping", label: "Shopping", iconKey: "shopping-bag", colorHex: "#8B5CF6" },
  { key: "grooming-spa", label: "Grooming / Spa", iconKey: "scissors", colorHex: "#EC4899" },
  { key: "internet", label: "Internet", iconKey: "wifi", colorHex: "#06B6D4" },
  { key: "recharges", label: "Recharges", iconKey: "smartphone", colorHex: "#14B8A6" },
  { key: "utilities", label: "Utilities", iconKey: "zap", colorHex: "#EAB308" },
  { key: "health", label: "Health", iconKey: "heart-pulse", colorHex: "#EF4444" },
  { key: "entertainment", label: "Entertainment", iconKey: "film", colorHex: "#A855F7" },
  { key: "coffee-snacks", label: "Coffee / Snacks", iconKey: "coffee", colorHex: "#F59E0B" },
  { key: "misc", label: "Misc", iconKey: "package", colorHex: "#94A3B8" },
];

export const CUSTOM_COLOR_SWATCHES = [
  "#10B981",
  "#3B82F6",
  "#F97316",
  "#EC4899",
  "#8B5CF6",
  "#06B6D4",
  "#EAB308",
  "#EF4444",
] as const;

export const ICON_MAP: Record<
  string,
  React.ComponentType<{ className?: string; style?: React.CSSProperties }>
> = {
  utensils: Utensils,
  "shopping-basket": ShoppingBasket,
  car: Car,
  "shopping-bag": ShoppingBag,
  scissors: Scissors,
  wifi: Wifi,
  smartphone: Smartphone,
  zap: Zap,
  "heart-pulse": HeartPulse,
  film: Film,
  coffee: Coffee,
  package: Package,
  tag: Tag,
  sparkles: Sparkles,
  home: Home,
  gift: Gift,
  book: BookOpen,
  dumbbell: Dumbbell,
};

export const CUSTOM_ICON_KEYS = [
  "tag",
  "sparkles",
  "home",
  "gift",
  "book",
  "dumbbell",
  "utensils",
  "car",
] as const;

export interface DayCategorySummary {
  key: string;
  label: string;
  iconKey: string;
  colorHex: string;
  total: number;
}

export interface DayCategoryGroup {
  categoryKey: string;
  categoryLabel: string;
  iconKey: string;
  colorHex: string;
  isPinned: boolean;
  sortOrder: number;
  entries: DailyLedgerEntryRecord[];
  total: number;
}

export interface MonthlySummaryCategory {
  key: string;
  label: string;
  iconKey: string;
  colorHex: string;
  total: number;
  count: number;
}

export interface MonthlySummary {
  totalSpend: number;
  activeDays: number;
  categories: MonthlySummaryCategory[];
  totalsByCategory: Map<string, number>;
}

export function CategoryIcon({
  iconKey,
  className = "h-4 w-4",
  style,
}: {
  iconKey: string;
  className?: string;
  style?: React.CSSProperties;
}) {
  const Icon = ICON_MAP[iconKey] || Tag;
  return <Icon className={className} style={style} />;
}

export function makeMonthLabel(year: number, monthNum: number): string {
  return `${SHORT_MONTHS[monthNum - 1]}-${String(year).slice(-2)}`;
}

export function makeDateStr(year: number, monthNum: number, dayNum: number): string {
  return `${year}-${String(monthNum).padStart(2, "0")}-${String(dayNum).padStart(2, "0")}`;
}

export function getPreviousYearMonth(
  year: number,
  monthNum: number
): { year: number; monthNum: number } {
  if (monthNum === 1) return { year: year - 1, monthNum: 12 };
  return { year, monthNum: monthNum - 1 };
}

export function getNextYearMonth(
  year: number,
  monthNum: number
): { year: number; monthNum: number } {
  if (monthNum === 12) return { year: year + 1, monthNum: 1 };
  return { year, monthNum: monthNum + 1 };
}

export function slugifyCategory(label: string): string {
  return (
    label
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "custom"
  );
}

export function newEntryId(): string {
  return `dle-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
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

export function formatCalendarCompact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 10000000) return `${sign}₹${Number((abs / 10000000).toFixed(1))}Cr`;
  if (abs >= 100000) return `${sign}₹${Number((abs / 100000).toFixed(1))}L`;
  if (abs >= 1000) {
    const k = abs / 1000;
    return `${sign}₹${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
  }
  return formatINR(amount);
}

export function dispatchLocalChange() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
  }
}

export function isInteractiveTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("button, input, textarea, select, a"));
}
