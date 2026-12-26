"use client";

import React, { useMemo } from "react";
import { motion } from "framer-motion";
import { formatINR, getCategoryColor } from "@/lib/format";

export interface CategorySlice {
  category: string;
  total: number;
  count: number;
}

interface CategoryChartProps {
  slices: CategorySlice[];
  selectedCategory: string | null;
  onSelectCategory: (cat: string | null) => void;
}

export function CategoryChart({ slices, selectedCategory, onSelectCategory }: CategoryChartProps) {
  const grandTotal = useMemo(() => slices.reduce((acc, s) => acc + s.total, 0), [slices]);

  const segments = useMemo(() => {
    const radius = 56;
    const circumference = 2 * Math.PI * radius;
    let offset = 0;
    return slices.map((s) => {
      const pct = grandTotal > 0 ? s.total / grandTotal : 0;
      const dash = pct * circumference;
      const seg = {
        ...s,
        pct,
        dash,
        gap: circumference - dash,
        offset,
        color: getCategoryColor(s.category),
      };
      offset += dash;
      return seg;
    });
  }, [slices, grandTotal]);

  const maxCatTotal = slices[0]?.total || 1;
  const activeSlice = selectedCategory ? slices.find((s) => s.category === selectedCategory) : null;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full max-w-full min-w-0">
      {/* Interactive Donut (accessible wedges, no duplicate 6-chip legend) */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 min-w-0 max-w-full flex flex-col items-center justify-center">
        <div className="w-full flex items-center justify-between mb-3">
          <h3 className="text-sm font-semibold text-zinc-200">Category Share</h3>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => onSelectCategory(null)}
              className="min-h-[40px] px-2 -mr-2 inline-flex items-center text-xs text-emerald-400 hover:text-emerald-300 font-medium"
            >
              Clear filter
            </button>
          )}
        </div>
        <div className="relative flex items-center justify-center my-2">
          <svg
            width="164"
            height="164"
            viewBox="0 0 164 164"
            className="-rotate-90"
            role="group"
            aria-label="Category share donut chart"
          >
            <circle
              cx="82"
              cy="82"
              r="56"
              fill="transparent"
              stroke="currentColor"
              className="text-zinc-500/15"
              strokeWidth="20"
            />
            {segments.map((seg) => {
              const isSelected = !selectedCategory || selectedCategory === seg.category;
              const pctLabel = (seg.pct * 100).toFixed(1);
              const toggle = () =>
                onSelectCategory(selectedCategory === seg.category ? null : seg.category);
              return (
                <circle
                  key={seg.category}
                  cx="82"
                  cy="82"
                  r="56"
                  fill="transparent"
                  stroke={seg.color}
                  strokeWidth={selectedCategory === seg.category ? 23 : 19}
                  strokeDasharray={`${seg.dash} ${seg.gap}`}
                  strokeDashoffset={-seg.offset}
                  strokeLinecap="butt"
                  opacity={isSelected ? 1 : 0.25}
                  role="button"
                  tabIndex={0}
                  aria-label={`${seg.category}: ${formatINR(seg.total)} (${pctLabel}%). ${
                    selectedCategory === seg.category ? "Clear filter" : "Filter by category"
                  }`}
                  className="cursor-pointer transition-all duration-300 focus:outline-none focus-visible:opacity-100"
                  onClick={toggle}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      toggle();
                    }
                  }}
                />
              );
            })}
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-4">
            <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-medium truncate max-w-[96px]">
              {activeSlice ? activeSlice.category : "Filtered"}
            </span>
            <span className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
              {formatINR(activeSlice ? activeSlice.total : grandTotal)}
            </span>
            {activeSlice && grandTotal > 0 && (
              <span className="text-[11px] text-emerald-400 font-semibold font-mono tabular-nums">
                {((activeSlice.total / grandTotal) * 100).toFixed(1)}%
              </span>
            )}
          </div>
        </div>
        <p className="mt-2 text-[11px] text-zinc-400 text-center">
          Tap any slice or bar below to filter expenses
        </p>
      </div>

      {/* Unified Full Category Bar List (flows naturally inside BottomSheet) */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-7 min-w-0 max-w-full flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2 mb-4 min-w-0">
          <div className="min-w-0">
            <h3 className="text-sm font-semibold text-zinc-200">Dynamic Category Totals</h3>
            <p className="text-xs text-zinc-500">Full breakdown for current filter</p>
          </div>
          <span className="shrink-0 text-xs font-mono tabular-nums text-zinc-400">
            {slices.length} categories
          </span>
        </div>

        <div className="space-y-3">
          {segments.map((seg, idx) => {
            const widthPct = Math.max(4, (seg.total / maxCatTotal) * 100);
            const active = selectedCategory === seg.category;
            return (
              <button
                key={seg.category}
                type="button"
                onClick={() => onSelectCategory(active ? null : seg.category)}
                className={`w-full min-h-[44px] text-left rounded-xl p-2.5 transition ${
                  active ? "bg-white/[0.06]" : "hover:bg-white/[0.03]"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-xs mb-1.5 min-w-0">
                  <div className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="font-medium text-zinc-200 truncate">{seg.category}</span>
                    <span className="text-[11px] font-mono tabular-nums text-zinc-500 shrink-0">
                      ({seg.count})
                    </span>
                  </div>
                  <div className="flex items-center gap-2 font-mono tabular-nums">
                    <span className="text-zinc-200 font-semibold">{formatINR(seg.total)}</span>
                    <span className="text-[11px] text-zinc-500 w-10 text-right">
                      {(seg.pct * 100).toFixed(0)}%
                    </span>
                  </div>
                </div>
                <div className="h-2 w-full rounded-full bg-white/[0.05] overflow-hidden">
                  <motion.div
                    initial={{ scaleX: 0 }}
                    whileInView={{ scaleX: 1 }}
                    viewport={{ once: true, amount: 0.25 }}
                    transition={{ type: "spring", stiffness: 130, damping: 22, delay: idx * 0.025 }}
                    className="h-full rounded-full"
                    style={{
                      width: `${widthPct}%`,
                      transformOrigin: "left",
                      backgroundColor: seg.color,
                    }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
