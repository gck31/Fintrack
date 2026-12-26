"use client";

import React from "react";
import { motion } from "framer-motion";
import { BarChart3, PauseCircle, Sparkles, TrendingUp, X } from "lucide-react";
import { getTagColorHex, getTagPillStyle } from "@/lib/colors";
import type { PaymentModeRecord, TagColorRecord } from "@/lib/db";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { formatINR } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";
import { CategoryChart, type CategorySlice } from "../CategoryChart";
import { HelpTip } from "../HelpUI";

interface InsightsSheetProps {
  open: boolean;
  selectedMonth: string;
  totals: { core: number; periodic: number; paused: number; grand: number };
  nonArchivedItems: EffectiveMonthExpense[];
  tierFilter: number | "all";
  modeFilter: string;
  categoryFilter: string | null;
  categorySlices: CategorySlice[];
  dynamicModes: { isDynamic: boolean; modes: PaymentModeRecord[] };
  tagColorMap: Map<string, TagColorRecord>;
  onClose: () => void;
  onTierFilterChange: (tier: number | "all") => void;
  onModeFilterChange: (mode: string) => void;
  onCategoryFilterChange: (cat: string | null) => void;
}

export function InsightsSheet({
  open,
  selectedMonth,
  totals,
  nonArchivedItems,
  tierFilter,
  modeFilter,
  categoryFilter,
  categorySlices,
  dynamicModes,
  tagColorMap,
  onClose,
  onTierFilterChange,
  onModeFilterChange,
  onCategoryFilterChange,
}: InsightsSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
      ariaLabel={`${selectedMonth} insights`}
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <BarChart3 className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">{selectedMonth} Insights</h3>
            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
              <span>Combined baseline:</span>
              <span className="font-mono font-bold tabular-nums text-white">
                {formatINR(totals.grand, true)}
              </span>
              <HelpTip
                placement="bottom"
                text="Combined monthly baseline across Core Active, Periodic/Investment, and Paused tiers for the selected month."
              />
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close insights"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* 3-Way Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={() => onTierFilterChange(tierFilter === 1 ? "all" : 1)}
          className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
            tierFilter === 1 ? "ring-2 ring-emerald-500/70" : "hover:border-emerald-500/30"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
              <TrendingUp className="h-3 w-3" /> Core Active
            </span>
            <span className="text-xs text-zinc-500 font-mono tabular-nums">
              {nonArchivedItems.filter((i) => i.expense.active === 1).length} items
            </span>
          </div>
          <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {formatINR(totals.core, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Essential recurring bills, EMIs &amp; living baseline
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={() => onTierFilterChange(tierFilter === 2 ? "all" : 2)}
          className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
            tierFilter === 2 ? "ring-2 ring-amber-500/70" : "hover:border-amber-500/30"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
              <Sparkles className="h-3 w-3" /> Periodic / Invest
            </span>
            <span className="text-xs text-zinc-500 font-mono tabular-nums">
              {nonArchivedItems.filter((i) => i.expense.active === 2).length} items
            </span>
          </div>
          <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
            {formatINR(totals.periodic, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Gold, silver, chit &amp; periodic household outlays
          </p>
        </motion.button>

        <motion.button
          type="button"
          whileTap={{ scale: 0.985 }}
          onClick={() => onTierFilterChange(tierFilter === 0 ? "all" : 0)}
          className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
            tierFilter === 0 ? "ring-2 ring-zinc-400/70" : "hover:border-white/20"
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-500/15 border border-zinc-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
              <PauseCircle className="h-3 w-3" /> Paused
            </span>
            <span className="text-xs text-zinc-500 font-mono tabular-nums">
              {nonArchivedItems.filter((i) => i.expense.active === 0).length} items
            </span>
          </div>
          <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-zinc-200">
            {formatINR(totals.paused, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            On-hold, optional, or completed EMI items
          </p>
        </motion.button>
      </div>

      {/* Live / Seeded Capped Modes Strip */}
      {dynamicModes.modes.some((m) => m.monthly_limit > 0) && (
        <div className="rounded-2xl bg-[#0D0D0F]/70 border border-white/[0.07] p-3.5 space-y-2">
          <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
            <span>
              {dynamicModes.isDynamic ? `Live Caps (${selectedMonth})` : "Seeded Caps"}
            </span>
            <span className="text-zinc-500 font-normal normal-case">Tap to filter</span>
          </div>
          <div className="flex items-center gap-2 flex-wrap">
            {dynamicModes.modes
              .filter((m) => m.monthly_limit > 0)
              .map((m) => {
                const pct = Math.min(100, Math.round((m.amount_used / m.monthly_limit) * 100));
                const hex = getTagColorHex(tagColorMap, m.name);
                const pillStyle = getTagPillStyle(hex);
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onModeFilterChange(modeFilter === m.name ? "all" : m.name)}
                    style={
                      modeFilter === m.name
                        ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                        : pillStyle
                    }
                    className="min-h-[40px] max-w-full min-w-0 rounded-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums border transition flex items-center gap-1.5 hover:brightness-110"
                  >
                    <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                    <span className="font-sans font-semibold truncate">{m.name}</span>
                    <span className={`tabular-nums shrink-0 ${pct > 80 ? "text-rose-400" : "text-zinc-200"}`}>
                      {formatINR(m.amount_used)}/{formatINR(m.monthly_limit)}
                    </span>
                  </button>
                );
              })}
          </div>
        </div>
      )}

      {/* Unified Category Donut & Bar Breakdown */}
      <CategoryChart
        slices={categorySlices}
        selectedCategory={categoryFilter}
        onSelectCategory={onCategoryFilterChange}
      />
    </BottomSheet>
  );
}
