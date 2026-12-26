"use client";

import React from "react";
import type { MotionValue } from "framer-motion";
import { ChevronDown, Layers, List, Palette } from "lucide-react";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { formatINR, getCategoryColor } from "@/lib/format";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { LiquidPourOverlay } from "../LiquidPourOverlay";
import { CategoryProgressTrack } from "./dashboardConstants";

interface GroupedExpenses {
  category: string;
  items: EffectiveMonthExpense[];
  subtotal: number;
  unpaidAmount: number;
}

interface DesktopExpenseLedgerProps {
  loading: boolean;
  filteredItems: EffectiveMonthExpense[];
  groupedItems: GroupedExpenses[];
  groupByCategory: boolean;
  collapsedCategories: Record<string, boolean>;
  statusFilter: "all" | "paid" | "pending" | "archived";
  selectedMonth: string;
  grandTotal: number;
  pourProgress: MotionValue<number>;
  onToggleGrouping: () => void;
  onOpenTagColors: () => void;
  onToggleCategoryCollapse: (category: string) => void;
  renderRow: (item: EffectiveMonthExpense) => React.ReactNode;
}

export function DesktopExpenseLedger({
  loading,
  filteredItems,
  groupedItems,
  groupByCategory,
  collapsedCategories,
  statusFilter,
  selectedMonth,
  grandTotal,
  pourProgress,
  onToggleGrouping,
  onOpenTagColors,
  onToggleCategoryCollapse,
  renderRow,
}: DesktopExpenseLedgerProps) {
  return (
    <div className="hidden lg:block relative overflow-hidden obsidian-card rounded-2xl p-5 space-y-4 w-full max-w-full min-w-0">
      <LiquidPourOverlay progress={pourProgress} />
      <div className="relative z-10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-white">Expense Ledger</span>
            <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
              {filteredItems.length} items
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleGrouping}
              className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition ${
                groupByCategory
                  ? "bg-emerald-500/20 border-emerald-500/35 text-emerald-300"
                  : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {groupByCategory ? <Layers className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
              {groupByCategory ? "Grouped" : "Flat"}
            </button>
            <button
              type="button"
              onClick={onOpenTagColors}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white hover:border-emerald-500/35 transition"
            >
              <Palette className="h-3.5 w-3.5 text-amber-400" />
              Tag Colors
            </button>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-white/[0.05]" aria-busy="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <SkeletonBlock className="h-9 w-9 rounded-full shrink-0" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <SkeletonBlock className="h-4 w-48 max-w-full rounded" />
                    <SkeletonBlock className="h-3 w-32 max-w-full rounded" />
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <SkeletonBlock className="h-5 w-20 rounded-md" />
                  <SkeletonBlock className="h-6 w-16 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            {statusFilter === "archived"
              ? `No archived items in ${selectedMonth}.`
              : "No expenses match the current filters."}
          </div>
        ) : groupByCategory ? (
          <div className="space-y-4">
            {groupedItems.map((group) => {
              const collapsed = Boolean(collapsedCategories[group.category]);
              const catColor = getCategoryColor(group.category);
              return (
                <div
                  key={group.category}
                  className="rounded-2xl bg-[#0D0D0F]/60 border border-white/[0.06] overflow-hidden"
                >
                  <button
                    type="button"
                    onClick={() => onToggleCategoryCollapse(group.category)}
                    className="w-full min-h-[44px] flex items-center justify-between px-4 py-3 bg-white/[0.02] hover:bg-white/[0.04] transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: catColor }} />
                      <span className="text-sm font-bold text-white">{group.category}</span>
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
                        {group.items.length} items
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                        {formatINR(group.subtotal)}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-zinc-400 transition-transform ${
                          collapsed ? "-rotate-90" : ""
                        }`}
                      />
                    </div>
                  </button>
                  <CategoryProgressTrack
                    unpaidAmount={group.unpaidAmount}
                    widthPct={
                      grandTotal > 0
                        ? Math.min(100, Math.max(4, (group.subtotal / grandTotal) * 100))
                        : 0
                    }
                    color={catColor}
                    ready={!loading && group.items.length > 0}
                    scopeKey={`${selectedMonth}:${group.category}`}
                  />
                  {!collapsed && <div className="p-3 space-y-1">{group.items.map(renderRow)}</div>}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">{filteredItems.map(renderRow)}</div>
        )}
      </div>
    </div>
  );
}
