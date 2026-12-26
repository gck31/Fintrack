"use client";

import React, { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Coins, Globe, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type {
  InvestmentStrategyRecord,
  StrategyMarket,
  StrategyStatus,
} from "@/lib/db";
import { BottomSheet } from "../../BottomSheet";
import { FinTrackSelect } from "../../FinTrackSelect";
import { usePrefersReducedMotion } from "../../OdometerNumber";
import {
  BROKER_PRESETS,
  SOURCE_GROUP_PRESETS,
  STRATEGY_TYPE_PRESETS,
  triggerHaptic,
} from "./strategyHelpers";

interface StrategyFormSheetProps {
  open: boolean;
  onClose: () => void;
  editingStrategy: InvestmentStrategyRecord | null;
  stratName: string;
  setStratName: (v: string) => void;
  stratSourceGroup: string;
  setStratSourceGroup: (v: string) => void;
  stratBroker: string;
  setStratBroker: (v: string) => void;
  stratMarket: StrategyMarket;
  setStratMarket: (v: StrategyMarket) => void;
  stratCurrency: string;
  setStratCurrency: (v: string) => void;
  stratType: string;
  setStratType: (v: string) => void;
  stratBudget: string;
  setStratBudget: (v: string) => void;
  stratPerStock: string;
  setStratPerStock: (v: string) => void;
  stratReviewEnd: string;
  setStratReviewEnd: (v: string) => void;
  stratStatus: StrategyStatus;
  setStratStatus: (v: StrategyStatus) => void;
  confirmDeleteStrategy: boolean;
  onSaveStrategy: (e?: React.FormEvent) => Promise<boolean>;
  onDeleteStrategy: () => void;
}

const STEP_META = [
  { step: 1 as const, title: "Identity", subtitle: "Name, market & source group" },
  { step: 2 as const, title: "Classification", subtitle: "Broker, strategy type & status" },
  { step: 3 as const, title: "Sizing & Review", subtitle: "Budget cap, per-stock & trial date" },
];

export function StrategyFormSheet({
  open,
  onClose,
  editingStrategy,
  stratName,
  setStratName,
  stratSourceGroup,
  setStratSourceGroup,
  stratBroker,
  setStratBroker,
  stratMarket,
  setStratMarket,
  stratCurrency,
  setStratCurrency,
  stratType,
  setStratType,
  stratBudget,
  setStratBudget,
  stratPerStock,
  setStratPerStock,
  stratReviewEnd,
  setStratReviewEnd,
  stratStatus,
  setStratStatus,
  confirmDeleteStrategy,
  onSaveStrategy,
  onDeleteStrategy,
}: StrategyFormSheetProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3>(1);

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

  useBackLayer(open, handleBackLayer, `strategy-form:step-${step}`, 30);

  const meta = STEP_META[step - 1];
  const canProceedStep1 = stratName.trim().length > 0;
  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.16, ease: "easeOut" as const },
      };

  const handleNext = () => {
    if (step === 1) {
      if (!canProceedStep1) return;
      triggerHaptic(10);
      setStep(2);
      return;
    }
    if (step === 2) {
      triggerHaptic(10);
      setStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    const ok = await onSaveStrategy(e);
    if (ok) {
      setStep(1);
    }
  };

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      onSubmit={handleSubmit}
      ariaLabel={editingStrategy ? `Edit Strategy — ${editingStrategy.name}` : "New Strategy"}
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
    >
      {/* Wizard Header + Progress Bar */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-amber-400">
              Step {step} of 3 · {meta.title}
            </span>
            <h3 className="text-base font-bold text-white truncate mt-0.5">
              {editingStrategy ? editingStrategy.name : "New Strategy"}
            </h3>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            aria-label="Close strategy modal"
            onClick={handleClose}
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  idx <= step ? "w-full bg-emerald-500" : "w-0"
                }`}
              />
            </div>
          ))}
        </div>
      </div>

      {/* Step Body */}
      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div key="strat-step-1" {...stepMotion} className="space-y-4">
            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400">Strategy Name</label>
              <input
                required
                value={stratName}
                onChange={(e) => setStratName(e.target.value)}
                placeholder="e.g., Bharat Momentum"
                className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400">Market</label>
              <div className="grid grid-cols-2 gap-2">
                {(["IN", "US"] as const).map((mkt) => (
                  <button
                    key={mkt}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setStratMarket(mkt);
                      setStratCurrency(mkt === "US" ? "USD" : "INR");
                    }}
                    className={`cursor-pointer min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-xl text-xs font-bold border transition ${
                      stratMarket === mkt
                        ? "bg-emerald-500 text-black border-emerald-400"
                        : "bg-[#0D0D0F] border-white/10 text-zinc-300"
                    }`}
                  >
                    {mkt === "IN" ? (
                      <Coins className="h-3.5 w-3.5" />
                    ) : (
                      <Globe className="h-3.5 w-3.5" />
                    )}
                    <span>{mkt === "IN" ? "IN (INR ₹)" : "US (USD $)"}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400">Source Group</label>
              <div className="flex flex-wrap gap-1.5">
                {SOURCE_GROUP_PRESETS.map((g) => {
                  const active = stratSourceGroup === g;
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setStratSourceGroup(g);
                      }}
                      className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                        active
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
              <input
                value={stratSourceGroup}
                onChange={(e) => setStratSourceGroup(e.target.value)}
                placeholder="Custom source"
                className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="strat-step-2" {...stepMotion} className="space-y-4">
            <div className="space-y-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400">Broker</label>
              <div className="flex flex-wrap gap-1.5">
                {BROKER_PRESETS.map((b) => {
                  const active = stratBroker === b;
                  return (
                    <button
                      key={b}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setStratBroker(b);
                      }}
                      className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                        active
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                      }`}
                    >
                      {b}
                    </button>
                  );
                })}
              </div>
              <input
                value={stratBroker}
                onChange={(e) => setStratBroker(e.target.value)}
                placeholder="Custom broker"
                className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="space-y-1.5 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400">Strategy Type</label>
              <div className="flex flex-wrap gap-1.5">
                {STRATEGY_TYPE_PRESETS.map((t) => {
                  const active = stratType === t;
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setStratType(t);
                      }}
                      className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                        active
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
              <input
                value={stratType}
                onChange={(e) => setStratType(e.target.value)}
                placeholder="Custom type"
                className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>

            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                Status
              </label>
              <FinTrackSelect
                label="Status"
                value={stratStatus}
                onChange={(val) => setStratStatus(val as StrategyStatus)}
                triggerClassName="text-xs font-semibold min-h-[42px]"
                options={[
                  { value: "active", label: "Active", swatch: "#10B981" },
                  { value: "paused", label: "Paused", swatch: "#F59E0B" },
                  { value: "completed", label: "Completed", swatch: "#71717A" },
                ]}
              />
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="strat-step-3" {...stepMotion} className="space-y-4">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                  Budget ({stratCurrency})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={stratBudget}
                  onChange={(e) => setStratBudget(e.target.value)}
                  placeholder={stratCurrency === "USD" ? "e.g., 2,000" : "e.g., 1,00,000"}
                  className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                />
              </div>
              <div className="space-y-1 min-w-0">
                <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                  Per-Stock ({stratCurrency})
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min={0}
                  value={stratPerStock}
                  onChange={(e) => setStratPerStock(e.target.value)}
                  placeholder={stratCurrency === "USD" ? "e.g., 250" : "e.g., 5,000"}
                  className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                />
              </div>
            </div>

            <div className="space-y-1 min-w-0">
              <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                Review End Date (optional)
              </label>
              <input
                type="date"
                value={stratReviewEnd}
                onChange={(e) => setStratReviewEnd(e.target.value)}
                className="appearance-none w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
              />
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Strategy</span>
                <span className="font-bold text-white truncate">{stratName || "—"}</span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Market · Broker</span>
                <span className="font-mono text-zinc-200 truncate">
                  {stratMarket} ({stratCurrency}) · {stratBroker}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-zinc-400">Source · Type</span>
                <span className="text-emerald-300 truncate">
                  {stratSourceGroup} · {stratType}
                </span>
              </div>
            </div>

            {editingStrategy && (
              <button
                type="button"
                onClick={onDeleteStrategy}
                className={`cursor-pointer w-full min-h-[42px] rounded-xl px-4 text-xs font-bold border transition ${
                  confirmDeleteStrategy
                    ? "bg-rose-500 text-white border-rose-400"
                    : "bg-rose-500/15 border-rose-500/35 text-rose-300"
                }`}
              >
                {confirmDeleteStrategy ? "Tap Again to Delete Strategy" : "Delete Strategy"}
              </button>
            )}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Wizard Navigation Footer */}
      <div className="flex items-center gap-2 pt-2 border-t border-white/[0.08]">
        {step === 1 ? (
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-300"
          >
            Cancel
          </button>
        ) : (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setStep(step === 3 ? 2 : 1);
            }}
            className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back</span>
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={step === 1 && !canProceedStep1}
            className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black font-bold text-sm inline-flex items-center justify-center gap-1.5"
          >
            <span>Next</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="submit"
            className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm inline-flex items-center justify-center gap-1.5"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>{editingStrategy ? "Save Strategy" : "Create Strategy"}</span>
          </button>
        )}
      </div>
    </BottomSheet>
  );
}
