"use client";

import React, { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, CreditCard, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { CreditCardRecord } from "@/lib/db";
import { formatINR, nowUtcIso, ordinalDay } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";
import { FinTrackSelect } from "../FinTrackSelect";
import { usePrefersReducedMotion } from "../OdometerNumber";
import {
  CARD_NETWORK_OPTIONS,
  CARD_THEME_OPTIONS,
  cardGradientFromTheme,
  triggerHaptic,
} from "./cardHelpers";

interface AddCardSheetProps {
  open: boolean;
  existingCount: number;
  onClose: () => void;
  onSave: (record: CreditCardRecord) => Promise<void>;
}

const STEP_META = [
  { step: 1 as const, title: "Card Identity & Finish", subtitle: "Name, network & look" },
  { step: 2 as const, title: "Limits & Billing Cycle", subtitle: "Limit, due & statement dates" },
  { step: 3 as const, title: "Fee & Rewards", subtitle: "Annual fee & reward summary" },
];

function AddCardWizardBody({
  existingCount,
  step,
  setStep,
  onClose,
  onSave,
}: {
  existingCount: number;
  step: 1 | 2 | 3;
  setStep: React.Dispatch<React.SetStateAction<1 | 2 | 3>>;
  onClose: () => void;
  onSave: (record: CreditCardRecord) => Promise<void>;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [name, setName] = useState("");
  const [network, setNetwork] = useState("VISA");
  const [category, setCategory] = useState("Cashback");
  const [theme, setTheme] = useState("sbi-cashback");
  const [limit, setLimit] = useState("100000");
  const [due, setDue] = useState("0");
  const [statementDay, setStatementDay] = useState("15");
  const [dueDay, setDueDay] = useState("5");
  const [annualFee, setAnnualFee] = useState("LTF");
  const [rewardSummary, setRewardSummary] = useState("");
  const [saving, setSaving] = useState(false);

  const meta = STEP_META[step - 1];
  const canProceedStep1 = name.trim().length > 0;
  const limitNum = Math.max(0, Math.round((parseFloat(limit) || 0) * 100) / 100);
  const dueNum = Math.max(0, Math.round((parseFloat(due) || 0) * 100) / 100);
  const utilPct = limitNum > 0 ? Math.min(100, (dueNum / limitNum) * 100) : 0;

  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.18, ease: "easeOut" as const },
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
    const cleanName = name.trim();
    if (!cleanName || saving) return;

    const stmtParsed = parseInt(statementDay, 10);
    const dueParsed = parseInt(dueDay, 10);

    setSaving(true);
    try {
      const record: CreditCardRecord = {
        id: `cc-custom-${Date.now()}`,
        row_order: existingCount,
        card: cleanName,
        type: category.trim() || "Cashback",
        network: network.trim() || "VISA",
        card_limit: limitNum,
        status: "Active",
        statement_gen: !Number.isNaN(stmtParsed) && stmtParsed >= 1 && stmtParsed <= 31 ? stmtParsed : null,
        bill_due: !Number.isNaN(dueParsed) && dueParsed >= 1 && dueParsed <= 31 ? dueParsed : null,
        amount_due: dueNum,
        payment_status: 0,
        payment_date: "",
        card_visual_theme: theme,
        image_url: "",
        annual_fee: annualFee.trim() || "LTF",
        fee_waiver_rule: "",
        reward_rate_summary: rewardSummary.trim(),
        key_perks: "[]",
        fine_print_decoded: "[]",
        last_fetched_at: "",
        updated_at: nowUtcIso(),
        is_deleted: 0,
        _dirty: 1,
      };
      triggerHaptic(10);
      await onSave(record);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Header + Progress Bar */}
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
              Step {step} of 3 · {meta.title}
            </span>
            <h3 className="text-base font-bold text-white mt-0.5">Add Credit Card</h3>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add card modal"
            className="min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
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

      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div key="add-card-step-1" {...stepMotion} className="space-y-3.5">
            {/* Live Metallic Preview Card */}
            <div
              className={`keep-dark-card rounded-2xl border p-4 bg-gradient-to-br ${cardGradientFromTheme(
                theme
              )} flex flex-col justify-between min-h-[112px] shadow-xl`}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="h-6 w-8 rounded bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30" />
                <span className="rounded bg-black/35 border border-white/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-white">
                  {network}
                </span>
              </div>
              <div className="mt-3 flex items-end justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-[11px] text-zinc-300 uppercase tracking-wider">
                    {category.trim() || "Cashback"}
                  </div>
                  <div className="text-base font-bold text-white truncate">
                    {name.trim() || "Your New Card"}
                  </div>
                </div>
                <CreditCard className="h-4 w-4 text-white/60 shrink-0" />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Card Name
              </label>
              <input
                autoFocus
                required
                placeholder="e.g. HDFC Millennia"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Network
                </label>
                <FinTrackSelect
                  label="Network"
                  value={network}
                  onChange={setNetwork}
                  options={CARD_NETWORK_OPTIONS}
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Category
                </label>
                <input
                  placeholder="Cashback / Travel"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60"
                />
              </div>
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Metallic Finish
              </label>
              <FinTrackSelect
                label="Metallic Finish"
                value={theme}
                onChange={setTheme}
                options={CARD_THEME_OPTIONS}
              />
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="add-card-step-2" {...stepMotion} className="space-y-3.5">
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white truncate">{name.trim()}</span>
              <span className="font-mono tabular-nums text-emerald-400 shrink-0">
                {utilPct.toFixed(1)}% util
              </span>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Credit Limit (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="1"
                  value={limit}
                  onChange={(e) => setLimit(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Current Due (₹)
                </label>
                <input
                  type="number"
                  inputMode="decimal"
                  min="0"
                  step="0.01"
                  value={due}
                  onChange={(e) => setDue(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Statement Day (1–31)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  value={statementDay}
                  onChange={(e) => setStatementDay(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </div>
              <div>
                <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Due Day (1–31)
                </label>
                <input
                  type="number"
                  inputMode="numeric"
                  min="1"
                  max="31"
                  value={dueDay}
                  onChange={(e) => setDueDay(e.target.value)}
                  className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white font-mono tabular-nums focus:outline-none focus:border-emerald-500/60"
                />
              </div>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="add-card-step-3" {...stepMotion} className="space-y-3.5">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-white truncate">{name.trim()}</span>
                <span className="font-mono tabular-nums text-emerald-300 shrink-0">
                  Limit {formatINR(limitNum)}
                </span>
              </div>
              <div className="font-mono tabular-nums text-[11px] text-zinc-300">
                Due {formatINR(dueNum)} · Stmt {ordinalDay(parseInt(statementDay, 10) || null)} · Due{" "}
                {ordinalDay(parseInt(dueDay, 10) || null)}
              </div>
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Annual Fee
              </label>
              <input
                placeholder="LTF or ₹1,000"
                value={annualFee}
                onChange={(e) => setAnnualFee(e.target.value)}
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Reward Rate Summary
              </label>
              <textarea
                rows={3}
                placeholder="e.g. 5% on Amazon, Flipkart & Swiggy"
                value={rewardSummary}
                onChange={(e) => setRewardSummary(e.target.value)}
                className="w-full min-h-[84px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60 resize-none"
              />
            </div>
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
            onClick={onClose}
            className="min-h-[44px] rounded-xl px-3.5 text-xs font-semibold text-zinc-400 hover:text-white transition"
          >
            Cancel
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            disabled={step === 1 && !canProceedStep1}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-40 text-black font-bold px-5 text-xs transition active:scale-95"
          >
            <span>Continue</span>
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={saving || !canProceedStep1}
            className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black font-bold px-5 text-xs transition active:scale-95"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>{saving ? "Saving..." : "Save Card"}</span>
          </button>
        )}
      </div>
    </form>
  );
}

export function AddCardSheet({
  open,
  existingCount,
  onClose,
  onSave,
}: AddCardSheetProps) {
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

  useBackLayer(open, handleBackLayer, `add-card:step-${step}`, 25);

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-md"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
      ariaLabel="Add credit card"
    >
      <AddCardWizardBody
        key={open ? "open" : "closed"}
        existingCount={existingCount}
        step={step}
        setStep={setStep}
        onClose={handleClose}
        onSave={onSave}
      />
    </BottomSheet>
  );
}
