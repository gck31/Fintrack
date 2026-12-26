"use client";

import React from "react";
import { Archive, ArchiveRestore, Trash2, X } from "lucide-react";
import type { ExpenseRecord } from "@/lib/db";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { ACTIVE_TIER_META } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";

interface MobileExpenseActionSheetProps {
  target: EffectiveMonthExpense | null;
  selectedMonth: string;
  amountDraft: string;
  onClose: () => void;
  onAmountDraftChange: (val: string) => void;
  onSaveAmount: (e: React.FormEvent) => void;
  onCycleTier: (expense: ExpenseRecord) => void;
  onToggleArchive: (target: EffectiveMonthExpense) => void;
  onRequestDelete: (target: EffectiveMonthExpense) => void;
}

export function MobileExpenseActionSheet({
  target,
  selectedMonth,
  amountDraft,
  onClose,
  onAmountDraftChange,
  onSaveAmount,
  onCycleTier,
  onToggleArchive,
  onRequestDelete,
}: MobileExpenseActionSheetProps) {
  return (
    <BottomSheet
      open={Boolean(target)}
      onClose={onClose}
      maxWidthClass="max-w-md"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
      ariaLabel="Expense quick actions"
    >
      {target && (
        <>
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                {target.expense.category} · {selectedMonth}
              </div>
              <h3 className="text-base font-bold text-white truncate mt-0.5">
                {target.expense.expense}
              </h3>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close expense actions"
              className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <form onSubmit={onSaveAmount} className="space-y-2">
            <label className="text-[11px] text-zinc-400 block">
              Amount for {selectedMonth} (₹)
            </label>
            <div className="flex items-center gap-2">
              <div className="flex-1 min-w-0 flex items-center rounded-xl bg-[#0D0D0F] border border-white/15 px-3 min-h-[42px]">
                <span className="text-sm font-mono text-zinc-400 mr-1.5">₹</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={amountDraft}
                  onChange={(e) => onAmountDraftChange(e.target.value)}
                  className="w-full bg-transparent text-base font-bold font-mono tabular-nums text-white focus:outline-none"
                />
              </div>
              <button
                type="submit"
                className="cursor-pointer min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 transition"
              >
                Save ₹
              </button>
            </div>
          </form>

          <div className="grid grid-cols-1 gap-2 pt-1">
            <button
              type="button"
              onClick={() => onCycleTier(target.expense)}
              className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-zinc-200"
            >
              <span>Cycle Tier (Core / Periodic / Paused)</span>
              <span className="font-mono text-emerald-400">
                {(ACTIVE_TIER_META[target.expense.active] || ACTIVE_TIER_META[1]).short}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleArchive(target)}
              className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-zinc-200"
            >
              <span>
                {target.isArchived
                  ? `Unarchive in ${selectedMonth}`
                  : `Archive for ${selectedMonth}`}
              </span>
              {target.isArchived ? (
                <ArchiveRestore className="h-4 w-4 text-amber-300" />
              ) : (
                <Archive className="h-4 w-4 text-zinc-400" />
              )}
            </button>

            <button
              type="button"
              onClick={() => onRequestDelete(target)}
              className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-300"
            >
              <span>Delete Expense...</span>
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        </>
      )}
    </BottomSheet>
  );
}
