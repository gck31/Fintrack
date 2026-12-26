"use client";

import React from "react";
import { Archive, Layers, List, Palette, SlidersHorizontal, X } from "lucide-react";
import { getTagColorHex, getTagPillStyle } from "@/lib/colors";
import type { TagColorRecord } from "@/lib/db";
import { BottomSheet } from "../BottomSheet";
import { MODE_QUICK_FILTERS } from "./dashboardConstants";

interface FiltersSheetProps {
  open: boolean;
  tierFilter: number | "all";
  statusFilter: "all" | "paid" | "pending" | "archived";
  modeFilter: string;
  archivedCount: number;
  groupByCategory: boolean;
  tagColorMap: Map<string, TagColorRecord>;
  onClose: () => void;
  onTierFilterChange: (val: number | "all") => void;
  onStatusFilterChange: (val: "all" | "paid" | "pending" | "archived") => void;
  onModeFilterChange: (val: string) => void;
  onToggleGrouping: () => void;
  onOpenTagColors: () => void;
  onResetAll: () => void;
}

export function FiltersSheet({
  open,
  tierFilter,
  statusFilter,
  modeFilter,
  archivedCount,
  groupByCategory,
  tagColorMap,
  onClose,
  onTierFilterChange,
  onStatusFilterChange,
  onModeFilterChange,
  onToggleGrouping,
  onOpenTagColors,
  onResetAll,
}: FiltersSheetProps) {
  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
      ariaLabel="Filters and tag colors"
    >
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">Filters &amp; Tag Colors</h3>
            <p className="text-xs text-zinc-400">
              Refine by tier, payment status, mode, or tag styling
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close filters"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Tier Filter */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          Expense Tier
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {[
            { key: "all", label: "All Tiers" },
            { key: 1, label: "Core" },
            { key: 2, label: "Periodic" },
            { key: 0, label: "Paused" },
          ].map((tab) => (
            <button
              key={String(tab.key)}
              type="button"
              onClick={() => onTierFilterChange(tab.key as number | "all")}
              className={`min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
                tierFilter === tab.key
                  ? "bg-white/15 text-white border-white/25"
                  : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Status Filter */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          Status
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
          {(["all", "paid", "pending"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => onStatusFilterChange(st)}
              className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold capitalize border transition ${
                statusFilter === st
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/35"
                  : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
              }`}
            >
              {st}
            </button>
          ))}
          <button
            type="button"
            onClick={() => onStatusFilterChange(statusFilter === "archived" ? "all" : "archived")}
            className={`min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
              statusFilter === "archived"
                ? "bg-amber-500/20 text-amber-300 border-amber-500/35"
                : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
            }`}
          >
            <Archive className="h-3.5 w-3.5" />
            Archived ({archivedCount})
          </button>
        </div>
      </div>

      {/* Payment Mode Filter Chips */}
      <div className="space-y-2">
        <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
          Payment Mode
        </div>
        <div className="flex items-center gap-1.5 flex-wrap">
          {MODE_QUICK_FILTERS.map((chip) => {
            const active = modeFilter === chip.key;
            if (chip.key === "all") {
              return (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => onModeFilterChange("all")}
                  className={`min-h-[40px] rounded-full px-3 py-1 text-xs font-semibold border transition ${
                    active
                      ? "bg-white/15 border-white/30 text-white"
                      : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {chip.label}
                </button>
              );
            }
            const hex = getTagColorHex(tagColorMap, chip.key);
            const pillStyle = getTagPillStyle(hex);
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => onModeFilterChange(active ? "all" : chip.key)}
                style={
                  active
                    ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                    : { ...pillStyle, opacity: 0.85 }
                }
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition hover:opacity-100"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hex }} />
                {chip.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* List Grouping & Tag Colors */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
        <button
          type="button"
          onClick={onToggleGrouping}
          className={`min-h-[42px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold border transition ${
            groupByCategory
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300"
          }`}
        >
          <span className="flex items-center gap-2">
            {groupByCategory ? <Layers className="h-4 w-4" /> : <List className="h-4 w-4" />}
            <span>List Grouping</span>
          </span>
          <span className="font-mono text-[11px]">{groupByCategory ? "Grouped" : "Flat"}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            onClose();
            onOpenTagColors();
          }}
          className="min-h-[42px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold border bg-[#0D0D0F] border-white/[0.08] text-zinc-200 hover:border-emerald-500/35 transition"
        >
          <span className="flex items-center gap-2">
            <Palette className="h-4 w-4 text-amber-400" />
            <span>Tag Colors</span>
          </span>
          <span className="text-[11px] text-zinc-400">Customize</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
        <button
          type="button"
          onClick={onResetAll}
          className="min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold text-zinc-400 hover:text-white"
        >
          Reset All
        </button>
        <button
          type="button"
          onClick={onClose}
          className="min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition"
        >
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
