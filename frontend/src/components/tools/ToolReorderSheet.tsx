"use client";

import React from "react";
import { ArrowDown, ArrowUp, ArrowUpToLine, RotateCcw, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import { BottomSheet } from "../BottomSheet";
import type { ToolTabMeta } from "./toolRegistry";

interface ToolReorderSheetProps {
  open: boolean;
  onClose: () => void;
  orderedTools: ToolTabMeta[];
  onPinToTop: (idx: number) => void;
  onMove: (idx: number, delta: -1 | 1) => void;
  onReset: () => void;
}

export function ToolReorderSheet({
  open,
  onClose,
  orderedTools,
  onPinToTop,
  onMove,
  onReset,
}: ToolReorderSheetProps) {
  useBackLayer(open, onClose, "finance-tools-reorder", 30);

  return (
    <BottomSheet
      open={open}
      onClose={onClose}
      ariaLabel="Reorder Finance Tools"
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
    >
      <div className="flex items-center justify-between gap-2">
        <div>
          <span className="text-[11px] font-semibold uppercase tracking-widest text-emerald-400">
            Customize Suite
          </span>
          <h3 className="text-base font-bold text-white">Reorder Finance Tools</h3>
        </div>
        <button
          type="button"
          aria-label="Close reorder tools"
          onClick={onClose}
          className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="space-y-2">
        {orderedTools.map((tab, idx) => {
          const Icon = tab.icon;
          return (
            <div
              key={tab.id}
              className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] px-3 py-2.5 flex items-center justify-between gap-2"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="h-6 w-6 rounded-lg bg-white/[0.05] text-[11px] font-mono tabular-nums font-bold text-zinc-400 flex items-center justify-center shrink-0">
                  {idx + 1}
                </span>
                <Icon className="h-4 w-4 text-emerald-400 shrink-0" />
                <div className="min-w-0">
                  <div className="text-xs font-bold text-white truncate">{tab.label}</div>
                  <div className="text-[11px] text-zinc-500 truncate">{tab.subtitle}</div>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => onPinToTop(idx)}
                  disabled={idx === 0}
                  aria-label={`Pin ${tab.label} to top`}
                  title="Pin to top"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/[0.08] text-zinc-300 hover:text-emerald-300 disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  <ArrowUpToLine className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(idx, -1)}
                  disabled={idx === 0}
                  aria-label={`Move ${tab.label} up`}
                  title="Move Up"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => onMove(idx, 1)}
                  disabled={idx === orderedTools.length - 1}
                  aria-label={`Move ${tab.label} down`}
                  title="Move Down"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 disabled:opacity-35 disabled:cursor-not-allowed transition"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          );
        })}
      </div>

      <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.07]">
        <button
          type="button"
          onClick={onReset}
          className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.08] px-3.5 py-2 text-xs font-semibold text-zinc-200"
        >
          <RotateCcw className="h-3.5 w-3.5 text-amber-400" />
          <span>Reset Order</span>
        </button>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2 text-xs font-bold text-black"
        >
          Done
        </button>
      </div>
    </BottomSheet>
  );
}
