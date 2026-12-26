"use client";

import React, { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, PauseCircle, Sparkles, TrendingUp, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import { getTagColorHex } from "@/lib/colors";
import type { ExpenseRecord, PaymentModeRecord, TagColorRecord } from "@/lib/db";
import { formatINR, getCategoryColor, nowUtcIso } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";
import { FinTrackSelect } from "../FinTrackSelect";
import { usePrefersReducedMotion } from "../OdometerNumber";
import { triggerHaptic } from "./dashboardConstants";

interface AddExpenseSheetProps {
  open: boolean;
  existingCount: number;
  categoryOptions: string[];
  paymentModes: PaymentModeRecord[];
  tagColorMap: Map<string, TagColorRecord>;
  onClose: () => void;
  onSave: (record: ExpenseRecord) => Promise<void>;
}

const STEP_META = [
  { title: "What & How Much", subtitle: "Name and monthly amount" },
  { title: "Category & Tier", subtitle: "Organize how it counts in your budget" },
  { title: "Payment Details", subtitle: "Mode and wallet notes" },
];

const TIER_CARDS = [
  {
    value: 1,
    label: "Core Active",
    desc: "Essential bills, EMIs & monthly baseline",
    icon: TrendingUp,
    accent: "emerald",
  },
  {
    value: 2,
    label: "Periodic / Invest",
    desc: "Gold, chit, investments & periodic outlays",
    icon: Sparkles,
    accent: "amber",
  },
  {
    value: 0,
    label: "Paused",
    desc: "On-hold or optional expense",
    icon: PauseCircle,
    accent: "zinc",
  },
] as const;

function AddExpenseWizardBody({
  existingCount,
  categoryOptions,
  paymentModes,
  tagColorMap,
  step,
  setStep,
  onClose,
  onSave,
}: Omit<AddExpenseSheetProps, "open"> & {
  step: 1 | 2 | 3;
  setStep: React.Dispatch<React.SetStateAction<1 | 2 | 3>>;
}) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [name, setName] = useState("");
  const [amount, setAmount] = useState("");
  const [category, setCategory] = useState("Bills");
  const [tier, setTier] = useState<number>(1);
  const [mode, setMode] = useState("SBI Cashback CC");
  const [remarks, setRemarks] = useState("");
  const [saving, setSaving] = useState(false);

  const meta = STEP_META[step - 1];
  const numericAmount = Math.max(0, parseFloat(amount) || 0);
  const canProceedStep1 = name.trim().length > 0 && amount.trim().length > 0;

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
    if (!name.trim() || saving) return;

    setSaving(true);
    try {
      const record: ExpenseRecord = {
        id: `exp-custom-${Date.now()}`,
        row_order: existingCount,
        expense: name.trim(),
        category: category.trim() || "Other",
        amount: numericAmount,
        mode: mode.trim(),
        charges: 0,
        active: tier,
        remarks: remarks.trim(),
        renewal_note: "",
        ended_from_month: "",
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
            <h3 className="text-base font-bold text-white mt-0.5">Add Expense</h3>
            <p className="text-xs text-zinc-400">{meta.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close add expense modal"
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
                  idx <= step ? "w-full bg-emerald-500" : "w-0"
                }`}
              />
            </div>
          ))}
        </div>
      </div>

      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div key="add-expense-step-1" {...stepMotion} className="space-y-3.5">
            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Expense Name
              </label>
              <input
                autoFocus
                required
                placeholder="e.g. Broadband"
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Amount (₹)
              </label>
              <div className="flex items-center min-h-[48px] rounded-xl bg-[#0D0D0F] border border-white/10 focus-within:border-emerald-500/60 px-3">
                <span className="text-base font-mono text-zinc-400 mr-2">₹</span>
                <input
                  required
                  type="number"
                  inputMode="decimal"
                  step="0.01"
                  min="0"
                  placeholder="0.00"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full bg-transparent text-xl font-bold font-mono tabular-nums text-white placeholder:text-zinc-600 focus:outline-none"
                />
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="add-expense-step-2" {...stepMotion} className="space-y-3.5">
            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Category
              </label>
              <FinTrackSelect
                label="Category"
                value={category}
                onChange={setCategory}
                options={categoryOptions.map((cat) => ({
                  value: cat,
                  label: cat,
                  swatch: getCategoryColor(cat),
                }))}
              />
            </div>

            <div className="space-y-2">
              <span className="text-[11px] text-zinc-400 font-medium block">Tier</span>
              <div className="space-y-2">
                {TIER_CARDS.map((card) => {
                  const Icon = card.icon;
                  const active = tier === card.value;
                  const ringClass =
                    card.accent === "emerald"
                      ? "bg-emerald-500/15 border-emerald-500/45 text-emerald-300"
                      : card.accent === "amber"
                      ? "bg-amber-500/15 border-amber-500/45 text-amber-300"
                      : "bg-white/10 border-white/25 text-zinc-200";
                  return (
                    <button
                      key={card.value}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setTier(card.value);
                      }}
                      className={`w-full min-h-[52px] rounded-xl border p-3 text-left flex items-center gap-3 transition ${
                        active
                          ? ringClass
                          : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:border-white/20"
                      }`}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold">{card.label}</div>
                        <div className="text-[11px] text-zinc-400 truncate">{card.desc}</div>
                      </div>
                      {active && <Check className="h-4 w-4 shrink-0 stroke-[2.5]" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="add-expense-step-3" {...stepMotion} className="space-y-3.5">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <div className="min-w-0">
                <div className="font-bold text-white truncate">{name.trim()}</div>
                <div className="text-[11px] text-zinc-300">{category}</div>
              </div>
              <span className="font-mono tabular-nums font-bold text-emerald-400 shrink-0">
                {formatINR(numericAmount)}
              </span>
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Payment Mode
              </label>
              <FinTrackSelect
                label="Payment Mode"
                value={mode}
                onChange={setMode}
                options={[
                  ...paymentModes.map((pm) => ({
                    value: pm.name,
                    label: pm.name,
                    swatch: getTagColorHex(tagColorMap, pm.name),
                  })),
                  { value: "", label: "(Unassigned)" },
                ]}
              />
            </div>

            <div>
              <label className="text-[11px] text-zinc-400 font-medium block mb-1">
                Wallet / Remarks (Optional)
              </label>
              <input
                placeholder="e.g. AmazonPay, PayzApp, Mobikwik"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/60"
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
            <span>{saving ? "Saving..." : "Save Expense"}</span>
          </button>
        )}
      </div>
    </form>
  );
}

export function AddExpenseSheet({
  open,
  existingCount,
  categoryOptions,
  paymentModes,
  tagColorMap,
  onClose,
  onSave,
}: AddExpenseSheetProps) {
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

  useBackLayer(open, handleBackLayer, `add-expense:step-${step}`, 25);

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-md"
      panelClassName="obsidian-card rounded-t-3xl sm:rounded-2xl p-5 space-y-4"
      ariaLabel="Add local expense"
    >
      <AddExpenseWizardBody
        key={open ? "open" : "closed"}
        existingCount={existingCount}
        categoryOptions={categoryOptions}
        paymentModes={paymentModes}
        tagColorMap={tagColorMap}
        step={step}
        setStep={setStep}
        onClose={handleClose}
        onSave={onSave}
      />
    </BottomSheet>
  );
}
