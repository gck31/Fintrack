"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  Check,
  Clock,
  Pencil,
  Trash2,
} from "lucide-react";
import { getTagColorHex, getTagPillStyle } from "@/lib/colors";
import type { ExpenseRecord, TagColorRecord } from "@/lib/db";
import type { EffectiveMonthExpense } from "@/lib/finance";
import {
  ACTIVE_TIER_META,
  formatINR,
  getCategoryColor,
  parseRenewalCountdown,
} from "@/lib/format";

interface ExpenseRowProps {
  resolved: EffectiveMonthExpense;
  selectedMonth: string;
  tagColorMap: Map<string, TagColorRecord>;
  isEditingThis: boolean;
  editingAmountVal: string;
  onTogglePaid: (item: EffectiveMonthExpense) => void;
  onOpenActionSheet: (item: EffectiveMonthExpense) => void;
  onStartEditAmount: (item: EffectiveMonthExpense) => void;
  onEditingAmountValChange: (val: string) => void;
  onCommitAmount: (item: EffectiveMonthExpense) => void;
  onCancelEditAmount: () => void;
  onToggleArchive: (item: EffectiveMonthExpense) => void;
  onRequestDelete: (item: EffectiveMonthExpense) => void;
  onCycleActive: (item: ExpenseRecord) => void;
}

export function ExpenseRow({
  resolved,
  selectedMonth,
  tagColorMap,
  isEditingThis,
  editingAmountVal,
  onTogglePaid,
  onOpenActionSheet,
  onStartEditAmount,
  onEditingAmountValChange,
  onCommitAmount,
  onCancelEditAmount,
  onToggleArchive,
  onRequestDelete,
  onCycleActive,
}: ExpenseRowProps) {
  const item = resolved.expense;
  const isPaid = resolved.isPaid;
  const isArchived = resolved.isArchived;
  const effectiveAmount = resolved.effectiveAmount;
  const isOverridden = effectiveAmount !== item.amount;
  const tier = ACTIVE_TIER_META[item.active] || ACTIVE_TIER_META[1];
  const catColor = getCategoryColor(item.category);
  const renewal = parseRenewalCountdown(item.renewal_note);

  return (
    <div>
      {/* Desktop Structured Row */}
      <div className="hidden lg:flex items-center justify-between gap-4 py-3 px-3 rounded-xl hover:bg-white/[0.03] transition relative overflow-hidden">
        <div
          className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
          style={{ backgroundColor: catColor }}
        />
        <div className="flex items-center gap-3.5 min-w-0 pl-2 flex-1">
          <motion.button
            whileTap={{ scale: 0.88 }}
            onClick={() => onTogglePaid(resolved)}
            aria-label={isPaid ? `Mark ${item.expense} unpaid` : `Mark ${item.expense} paid`}
            className={`shrink-0 min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-all ${
              isPaid
                ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/20"
                : "bg-[#0D0D0F] border-white/15 text-zinc-600 hover:border-emerald-500/50"
            }`}
            title={`Toggle ${selectedMonth} paid status`}
          >
            <Check className={`h-4 w-4 stroke-[3] ${isPaid ? "opacity-100" : "opacity-25"}`} />
          </motion.button>

          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                className={`text-sm font-bold tracking-tight ${
                  isPaid ? "text-zinc-300" : "text-white"
                }`}
              >
                {item.expense}
              </span>
              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.06]">
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }} />
                {item.category}
              </span>
              <button
                type="button"
                onClick={() => onCycleActive(item)}
                title="Click to cycle Core / Periodic / Paused"
                className={`rounded-md px-2 py-0.5 text-[11px] font-semibold border ${tier.bgClass} ${tier.colorClass}`}
              >
                {tier.short}
              </button>
              {renewal && (
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium border ${
                    renewal.tone === "rose"
                      ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                      : renewal.tone === "amber"
                      ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                      : "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                  }`}
                  title={item.renewal_note}
                >
                  <Clock className="h-2.5 w-2.5" />
                  {renewal.label}
                </span>
              )}
            </div>

            {(item.mode || item.remarks) && (
              <div className="mt-1.5 flex items-center gap-1.5 text-[11px] flex-wrap">
                {item.mode && (
                  <span
                    style={getTagPillStyle(getTagColorHex(tagColorMap, item.mode))}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: getTagColorHex(tagColorMap, item.mode) }}
                    />
                    {item.mode}
                  </span>
                )}
                {item.mode && item.remarks && <ArrowRight className="h-3 w-3 text-zinc-600" />}
                {item.remarks && (
                  <span
                    style={getTagPillStyle(getTagColorHex(tagColorMap, item.remarks))}
                    className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold"
                  >
                    <span
                      className="h-1.5 w-1.5 rounded-full"
                      style={{ backgroundColor: getTagColorHex(tagColorMap, item.remarks) }}
                    />
                    {item.remarks}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <div className="text-right">
            {isEditingThis ? (
              <div className="flex items-center gap-1">
                <span className="text-xs font-mono text-zinc-400">₹</span>
                <input
                  autoFocus
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  value={editingAmountVal}
                  onChange={(e) => onEditingAmountValChange(e.target.value)}
                  onBlur={() => onCommitAmount(resolved)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") onCommitAmount(resolved);
                    if (e.key === "Escape") onCancelEditAmount();
                  }}
                  className="w-24 min-h-[40px] rounded-lg bg-[#0D0D0F] border border-emerald-500/60 px-2 py-1 text-right text-sm font-bold font-mono tabular-nums text-white focus:outline-none"
                />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onStartEditAmount(resolved)}
                title={`Edit ${selectedMonth} amount only`}
                className="group min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-2 py-1 hover:bg-white/[0.06] transition"
              >
                <Pencil className="h-3 w-3 text-zinc-500 opacity-0 group-hover:opacity-100 transition" />
                <span className="text-base font-bold font-mono tabular-nums text-white">
                  {formatINR(effectiveAmount)}
                </span>
              </button>
            )}
            <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
              {isOverridden
                ? `Custom ${selectedMonth} (base ${formatINR(item.amount)})`
                : item.charges > 0
                ? `+${formatINR(item.charges)} fee`
                : selectedMonth}
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleArchive(resolved)}
            aria-label={isArchived ? `Unarchive ${item.expense}` : `Archive ${item.expense}`}
            title={isArchived ? `Unarchive in ${selectedMonth}` : `Archive for ${selectedMonth}`}
            className={`min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl border transition ${
              isArchived
                ? "bg-amber-500/20 border-amber-500/35 text-amber-300"
                : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-amber-300"
            }`}
          >
            {isArchived ? <ArchiveRestore className="h-4 w-4" /> : <Archive className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => onRequestDelete(resolved)}
            aria-label={`Delete ${item.expense}`}
            title="Delete expense"
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.03] border border-white/[0.08] text-zinc-400 hover:text-rose-400 hover:border-rose-500/35 transition"
          >
            <Trash2 className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => onTogglePaid(resolved)}
            className={`min-h-[44px] min-w-[78px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition active:scale-95 ${
              isPaid
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                : "bg-white/[0.04] border-white/[0.1] text-zinc-400 hover:text-white"
            }`}
          >
            {isPaid ? "Paid" : "Pending"}
          </button>
        </div>
      </div>

      {/* Mobile Touch-Optimized Card (uncluttered hierarchy, 1-tap Mark Paid, tap card for actions) */}
      <motion.div
        role="button"
        tabIndex={0}
        whileTap={{ scale: 0.99 }}
        onClick={() => onOpenActionSheet(resolved)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onOpenActionSheet(resolved);
          }
        }}
        className="lg:hidden cursor-pointer rounded-2xl bg-[#0D0D0F]/90 border border-white/[0.07] hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 p-3.5 relative overflow-hidden"
      >
        <div
          className="absolute left-0 top-0 bottom-0 w-1"
          style={{ backgroundColor: catColor }}
        />
        <div className="flex items-center justify-between gap-3 pl-2">
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="text-[15px] font-bold text-white leading-snug truncate">
              {item.expense}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.07]">
                <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: catColor }} />
                {item.category}
              </span>
              {item.mode && (
                <span
                  style={getTagPillStyle(getTagColorHex(tagColorMap, item.mode))}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                >
                  {item.mode}
                </span>
              )}
              {item.remarks && (
                <span
                  style={getTagPillStyle(getTagColorHex(tagColorMap, item.remarks))}
                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                >
                  {item.remarks}
                </span>
              )}
              {renewal && (
                <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300 font-medium">
                  {renewal.label}
                </span>
              )}
              {isArchived && (
                <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-300 font-semibold">
                  Archived
                </span>
              )}
            </div>
          </div>

          <div
            className="text-right shrink-0 flex flex-col items-end gap-2"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => onOpenActionSheet(resolved)}
              className="text-base font-bold font-mono tabular-nums text-white"
            >
              {formatINR(effectiveAmount)}
            </button>

            <motion.button
              type="button"
              whileTap={{ scale: 0.92 }}
              onClick={() => onTogglePaid(resolved)}
              className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                isPaid
                  ? "bg-emerald-500 border-emerald-400 text-black"
                  : "bg-white/[0.05] border-white/15 text-zinc-300"
              }`}
            >
              <Check className="h-3.5 w-3.5 stroke-[3]" />
              {isPaid ? "Paid" : "Mark Paid"}
            </motion.button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
