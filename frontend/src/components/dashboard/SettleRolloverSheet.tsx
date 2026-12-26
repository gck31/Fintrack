"use client";

import React, { useCallback, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { RolloverItemOverride } from "@/lib/db";
import type { EffectiveMonthExpense } from "@/lib/finance";
import { formatINR } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";
import { usePrefersReducedMotion } from "../OdometerNumber";
import { triggerHaptic } from "./dashboardConstants";

interface SettleRolloverSheetProps {
  open: boolean;
  selectedMonth: string;
  nextMonthCandidate: string;
  monthProgress: {
    paidAmount: number;
    paidCount: number;
    pendingAmount: number;
    pendingCount: number;
  };
  rolloverReviewItems: EffectiveMonthExpense[];
  rolloverDrafts: Record<string, RolloverItemOverride>;
  settling: boolean;
  onClose: () => void;
  onChangeDraft: (expenseId: string, next: RolloverItemOverride) => void;
  onConfirm: () => Promise<void>;
}

const STEP_META = [
  { title: "Month Summary", subtitle: "Review paid vs. pending snapshot" },
  { title: "Review Overrides", subtitle: "Adjust amounts or skip items for next month" },
  { title: "Confirm Rollover", subtitle: "Close this month and carry forward" },
];

export function SettleRolloverSheet({
  open,
  selectedMonth,
  nextMonthCandidate,
  monthProgress,
  rolloverReviewItems,
  rolloverDrafts,
  settling,
  onClose,
  onChangeDraft,
  onConfirm,
}: SettleRolloverSheetProps) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const prefersReducedMotion = usePrefersReducedMotion();

  const handleClose = useCallback(() => {
    setStep(1);
    onClose();
  }, [onClose]);

  const handleBackLayer = useCallback(() => {
    if (step === 3) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    handleClose();
  }, [step, handleClose]);

  useBackLayer(open, handleBackLayer, `settle-rollover:step-${step}`, 25);

  const rolloverSummary = useMemo(() => {
    let carryCount = 0;
    let skippedCount = 0;
    let carryTotal = 0;
    for (const item of rolloverReviewItems) {
      const draft = rolloverDrafts[item.expense.id] || {
        amount: item.effectiveAmount,
        isArchived: item.isArchived,
      };
      if (draft.isArchived) skippedCount += 1;
      else {
        carryCount += 1;
        carryTotal += Math.max(0, Number(draft.amount) || 0);
      }
    }
    return {
      carryCount,
      skippedCount,
      carryTotal: Math.round(carryTotal * 100) / 100,
    };
  }, [rolloverReviewItems, rolloverDrafts]);

  const meta = STEP_META[step - 1];
  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.18, ease: "easeOut" as const },
      };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-2xl"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
      ariaLabel={`Settle ${selectedMonth} and rollover`}
    >
      {/* Header + Progress Bar */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-400">
              Step {step} of 3 · {meta.title}
            </span>
            <h3 className="text-lg font-bold text-white mt-0.5">
              Settle {selectedMonth} → {nextMonthCandidate}
            </h3>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close settle modal"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  idx <= step ? "w-full bg-amber-400" : "w-0"
                }`}
              />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div key="settle-step-1" {...stepMotion} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/25 p-4">
                <div className="text-xs text-emerald-300 font-medium">Paid in {selectedMonth}</div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white mt-1.5">
                  {formatINR(monthProgress.paidAmount)}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                  {monthProgress.paidCount} active items settled
                </div>
              </div>
              <div className="rounded-2xl bg-amber-500/10 border border-amber-500/25 p-4">
                <div className="text-xs text-amber-300 font-medium">Still Pending</div>
                <div className="text-xl sm:text-2xl font-bold font-mono tabular-nums text-white mt-1.5">
                  {formatINR(monthProgress.pendingAmount)}
                </div>
                <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
                  {monthProgress.pendingCount} items unpaid
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 text-xs text-zinc-300 leading-relaxed">
              Next, you&apos;ll review all{" "}
              <strong className="text-white font-mono tabular-nums">
                {rolloverReviewItems.length}
              </strong>{" "}
              active items to adjust carry-forward amounts or skip anything paused for{" "}
              <strong className="text-emerald-400">{nextMonthCandidate}</strong>.
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="settle-step-2" {...stepMotion} className="space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold uppercase tracking-wider text-zinc-300">
                Carry-Forward Overrides
              </span>
              <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                {rolloverSummary.carryCount} keep · {rolloverSummary.skippedCount} skip
              </span>
            </div>

            {/* Full-flow list inside BottomSheet (zero nested max-h scrollbox) */}
            <div className="space-y-2">
              {rolloverReviewItems.map((item) => {
                const draft = rolloverDrafts[item.expense.id] || {
                  amount: item.effectiveAmount,
                  isArchived: item.isArchived,
                };
                return (
                  <div
                    key={item.expense.id}
                    className={`rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 ${
                      draft.isArchived
                        ? "bg-white/[0.02] border-white/[0.05] opacity-60"
                        : "bg-[#16161A] border-white/[0.08]"
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-semibold text-white truncate">
                        {item.expense.expense}
                      </div>
                      <div className="text-[11px] text-zinc-400 truncate">
                        {item.expense.category} · {item.expense.mode || "Unassigned"}
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex-1 sm:flex-initial flex items-center min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/15 px-2.5">
                        <span className="text-xs font-mono text-zinc-400 mr-1">₹</span>
                        <input
                          type="number"
                          inputMode="decimal"
                          step="0.01"
                          min="0"
                          aria-label={`Carry-forward amount for ${item.expense.expense}`}
                          value={draft.amount}
                          onChange={(e) => {
                            const val = parseFloat(e.target.value);
                            onChangeDraft(item.expense.id, {
                              ...draft,
                              amount: Number.isNaN(val) ? 0 : val,
                            });
                          }}
                          className="w-24 bg-transparent text-xs font-mono tabular-nums font-bold text-white text-right focus:outline-none"
                        />
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          triggerHaptic(10);
                          onChangeDraft(item.expense.id, {
                            ...draft,
                            isArchived: !draft.isArchived,
                          });
                        }}
                        className={`min-h-[40px] min-w-[76px] rounded-xl px-3 text-xs font-semibold border transition ${
                          draft.isArchived
                            ? "bg-amber-500/20 border-amber-500/40 text-amber-300"
                            : "bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white"
                        }`}
                      >
                        {draft.isArchived ? "Skipped" : "Archive"}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="settle-step-3" {...stepMotion} className="space-y-4">
            <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Closing Month</span>
                <span className="font-mono font-bold text-white">{selectedMonth}</span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Opening Month</span>
                <span className="font-mono font-bold text-emerald-400">{nextMonthCandidate}</span>
              </div>
              <div className="flex items-center justify-between text-xs border-t border-white/[0.06] pt-3">
                <span className="text-zinc-400">Items Carrying Forward</span>
                <span className="font-mono tabular-nums font-bold text-white">
                  {rolloverSummary.carryCount} items ({formatINR(rolloverSummary.carryTotal)})
                </span>
              </div>
              <div className="flex items-center justify-between text-xs">
                <span className="text-zinc-400">Skipped / Archived</span>
                <span className="font-mono tabular-nums font-semibold text-amber-300">
                  {rolloverSummary.skippedCount} items
                </span>
              </div>
            </div>

            <p className="text-xs text-zinc-400 leading-relaxed">
              Settling marks <strong className="text-white">{selectedMonth}</strong> closed and
              carries unarchived items forward into{" "}
              <strong className="text-emerald-400">{nextMonthCandidate}</strong> with the amounts
              you reviewed.
            </p>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Wizard Footer */}
      <div className="flex items-center justify-between gap-2.5 pt-2 border-t border-white/[0.08]">
        {step > 1 ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setStep((prev) => (prev === 3 ? 2 : 1));
            }}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] px-4 text-xs font-semibold text-zinc-200 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={handleClose}
            className="min-h-[44px] rounded-xl px-4 text-xs font-semibold text-zinc-400 hover:text-white transition"
          >
            Cancel
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setStep((prev) => (prev === 1 ? 2 : 3));
            }}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold px-5 text-xs transition active:scale-95"
          >
            <span>{step === 1 ? "Review Overrides" : "Continue"}</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={async () => {
              await onConfirm();
              setStep(1);
            }}
            disabled={settling}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 transition active:scale-95 disabled:opacity-50"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>{settling ? "Rolling over..." : `Settle & Open ${nextMonthCandidate}`}</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
