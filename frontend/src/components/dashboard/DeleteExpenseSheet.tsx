"use client";

import React from "react";
import { X } from "lucide-react";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { BottomSheet } from "../BottomSheet";

interface DeleteExpenseSheetProps {
  target: EffectiveMonthExpense | null;
  selectedMonth: string;
  onClose: () => void;
  onDeleteMonthOnly: () => void;
  onDeleteMonthAndFuture: () => void;
}

export function DeleteExpenseSheet({
  target,
  selectedMonth,
  onClose,
  onDeleteMonthOnly,
  onDeleteMonthAndFuture,
}: DeleteExpenseSheetProps) {
  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      maxWidthClass="max-w-md"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-2xl p-5 space-y-4"
      ariaLabel="Delete expense confirmation"
    >
      {target && (
        <>
          <div className="flex items-start justify-between gap-2">
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                Scoped Delete
              </span>
              <h3 className="text-base font-bold text-white mt-0.5">
                Remove &ldquo;{target.expense.expense}&rdquo;?
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close delete confirmation"
              className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          <p className="text-xs text-zinc-400 leading-relaxed">
            Choose whether to remove this expense only for{" "}
            <strong className="text-white">{selectedMonth}</strong> or end it from{" "}
            <strong className="text-white">{selectedMonth}</strong> onward while preserving
            earlier historical months.
          </p>

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={onDeleteMonthOnly}
              className="min-h-[44px] w-full text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] p-3.5 transition"
            >
              <div className="text-xs font-bold text-white">Delete only in {selectedMonth}</div>
              <div className="text-[11px] text-zinc-400 mt-0.5">
                Cleans up {selectedMonth} only; other past and future months remain untouched.
              </div>
            </button>

            <button
              type="button"
              onClick={onDeleteMonthAndFuture}
              className="min-h-[44px] w-full text-left rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 p-3.5 transition"
            >
              <div className="text-xs font-bold text-rose-300">
                Delete in {selectedMonth} &amp; Future Months
              </div>
              <div className="text-[11px] text-rose-200/75 mt-0.5">
                Removes from {selectedMonth} onward and excludes from future rollovers; earlier
                history stays intact.
              </div>
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
