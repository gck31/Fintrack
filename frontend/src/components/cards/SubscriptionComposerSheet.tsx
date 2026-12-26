"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, Repeat, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type { CreditCardRecord, NoteVoucherRecord, SubscriptionRecord } from "@/lib/db";
import { formatINR, nowUtcIso } from "@/lib/format";
import {
  BILLING_CYCLE_OPTIONS,
  SUBSCRIPTION_CATEGORIES,
  SUBSCRIPTION_PRESETS,
  formatLocalIsoDate,
  formatSubscriptionNativeAmount,
  normalizeAnnualInr,
  normalizeCustomMonths,
  normalizeMonthlyInr,
  sanitizeFxRateInr,
  type SubscriptionBillingCycle,
  type SubscriptionCurrency,
} from "@/lib/subscriptions";
import { BottomSheet } from "../BottomSheet";
import { FinTrackSelect, isFinTrackSelectOpen, type FinTrackSelectOption } from "../FinTrackSelect";
import { usePrefersReducedMotion } from "../OdometerNumber";

interface SubscriptionComposerSheetProps {
  open: boolean;
  editing: SubscriptionRecord | null;
  creditCards: CreditCardRecord[];
  vouchers: NoteVoucherRecord[];
  fxRateInr: number;
  onClose: () => void;
  onSave: (record: SubscriptionRecord) => Promise<void>;
}

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

interface ComposerInnerProps {
  editing: SubscriptionRecord | null;
  creditCards: CreditCardRecord[];
  vouchers: NoteVoucherRecord[];
  fxRateInr: number;
  step: 1 | 2 | 3;
  setStep: React.Dispatch<React.SetStateAction<1 | 2 | 3>>;
  onClose: () => void;
  onSave: (record: SubscriptionRecord) => Promise<void>;
}

function ComposerBody({
  editing,
  creditCards,
  vouchers,
  fxRateInr,
  step,
  setStep,
  onClose,
  onSave,
}: ComposerInnerProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const safeFx = sanitizeFxRateInr(fxRateInr);

  const [name, setName] = useState(editing?.name ?? "");
  const [category, setCategory] = useState(editing?.category ?? "Streaming");
  const [amountStr, setAmountStr] = useState(
    editing ? String(editing.amount) : ""
  );
  const [currency, setCurrency] = useState<SubscriptionCurrency>(
    (editing?.currency || "INR").toUpperCase() === "USD" ? "USD" : "INR"
  );
  const [billingCycle, setBillingCycle] = useState<SubscriptionBillingCycle>(() => {
    const raw = editing?.billing_cycle ?? "monthly";
    return BILLING_CYCLE_OPTIONS.some((o) => o.value === raw)
      ? (raw as SubscriptionBillingCycle)
      : "monthly";
  });
  const [customMonths, setCustomMonths] = useState<string>(
    String(normalizeCustomMonths(editing?.custom_interval_months ?? 2))
  );
  const [nextBillingDate, setNextBillingDate] = useState(
    editing?.next_billing_date ?? formatLocalIsoDate()
  );
  const [autoRenew, setAutoRenew] = useState<boolean>(
    editing ? Boolean(editing.auto_renew) : true
  );
  const [paymentSource, setPaymentSource] = useState<string>(
    editing?.payment_source ?? ""
  );
  const [notes, setNotes] = useState<string>(editing?.notes ?? "");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const numericAmount = useMemo(() => {
    const parsed = parseFloat(amountStr);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }, [amountStr]);

  const customMonthsNum = useMemo(
    () => normalizeCustomMonths(parseInt(customMonths, 10)),
    [customMonths]
  );

  const liveMonthlyInr = useMemo(
    () =>
      normalizeMonthlyInr(
        {
          amount: numericAmount,
          currency,
          billing_cycle: billingCycle,
          custom_interval_months: billingCycle === "custom_months" ? customMonthsNum : null,
        },
        safeFx
      ),
    [numericAmount, currency, billingCycle, customMonthsNum, safeFx]
  );

  const liveAnnualInr = useMemo(
    () =>
      normalizeAnnualInr(
        {
          amount: numericAmount,
          currency,
          billing_cycle: billingCycle,
          custom_interval_months: billingCycle === "custom_months" ? customMonthsNum : null,
        },
        safeFx
      ),
    [numericAmount, currency, billingCycle, customMonthsNum, safeFx]
  );

  const categoryOptions = useMemo<FinTrackSelectOption[]>(
    () => SUBSCRIPTION_CATEGORIES.map((c) => ({ value: c, label: c })),
    []
  );

  const paymentSourceOptions = useMemo<FinTrackSelectOption[]>(() => {
    const opts: FinTrackSelectOption[] = [
      { value: "", label: "None / Other", description: "Unlinked payment method" },
    ];
    for (const card of creditCards) {
      opts.push({
        value: card.card,
        label: card.card,
        badge: card.network || "Card",
        description: card.type || "Credit Card",
      });
    }
    for (const v of vouchers) {
      opts.push({
        value: v.title,
        label: v.title,
        badge: "Wallet",
        description: `${formatINR(Math.max(0, v.remaining_amount))} balance`,
      });
    }
    if (paymentSource && !opts.some((o) => o.value === paymentSource)) {
      opts.push({ value: paymentSource, label: paymentSource, badge: "Saved" });
    }
    return opts;
  }, [creditCards, vouchers, paymentSource]);

  const applyPreset = (presetName: string) => {
    triggerHaptic(10);
    setErrorMsg(null);
    const preset = SUBSCRIPTION_PRESETS.find((p) => p.name === presetName);
    if (!preset) return;
    if (preset.name === "Custom") {
      setName("");
      setCategory("Other");
      return;
    }
    setName(preset.name);
    setCategory(preset.category);
    if (!editing) {
      if (preset.defaultAmount !== undefined) {
        setAmountStr(String(preset.defaultAmount));
      }
      if (preset.defaultCurrency) {
        setCurrency(preset.defaultCurrency);
      }
      if (preset.defaultCycle) {
        setBillingCycle(preset.defaultCycle);
      }
    }
  };

  const handleNext = () => {
    if (step === 1) {
      if (!name.trim()) {
        setErrorMsg("Enter a subscription name to continue.");
        return;
      }
      if (numericAmount <= 0) {
        setErrorMsg("Enter a price greater than 0.");
        return;
      }
      setErrorMsg(null);
      triggerHaptic(10);
      setStep(2);
      return;
    }
    if (step === 2) {
      setErrorMsg(null);
      triggerHaptic(10);
      setStep(3);
    }
  };

  const handleBack = () => {
    setErrorMsg(null);
    triggerHaptic(10);
    if (step === 3) setStep(2);
    else if (step === 2) setStep(1);
    else onClose();
  };

  const handleSave = async () => {
    if (!name.trim() || saving) return;
    setSaving(true);
    setErrorMsg(null);
    triggerHaptic(10);
    const ts = nowUtcIso();
    const record: SubscriptionRecord = {
      id: editing?.id ?? `sub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      name: name.trim(),
      category,
      amount: Math.round(numericAmount * 100) / 100,
      currency,
      billing_cycle: billingCycle,
      custom_interval_months: billingCycle === "custom_months" ? customMonthsNum : null,
      next_billing_date: nextBillingDate.trim() || null,
      auto_renew: autoRenew ? 1 : 0,
      payment_source: paymentSource.trim() || null,
      status: editing?.status ?? "active",
      notes: notes.trim() || null,
      created_at: editing?.created_at ?? ts,
      updated_at: ts,
      is_deleted: 0,
      _dirty: 1,
    };
    try {
      await onSave(record);
      onClose();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not save subscription.");
    } finally {
      setSaving(false);
    }
  };

  const stepTitles: Record<1 | 2 | 3, string> = {
    1: "Service & Price",
    2: "Recurrence",
    3: "Renewal & Source",
  };

  const stepMotion = prefersReducedMotion
    ? { initial: false as const, animate: { opacity: 1 }, exit: { opacity: 0 }, transition: { duration: 0 } }
    : {
        initial: { opacity: 0, x: 18 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -18 },
        transition: { duration: 0.18, ease: "easeOut" as const },
      };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {step > 1 && (
            <button
              type="button"
              onClick={handleBack}
              aria-label="Previous step"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 transition active:scale-95 shrink-0"
            >
              <ArrowLeft className="h-4 w-4" />
            </button>
          )}
          <div className="min-w-0">
            <h3 className="text-base font-bold text-white truncate">
              {editing ? "Edit Subscription" : "Add Subscription"}
            </h3>
            <p className="text-[11px] font-medium text-emerald-400 tabular-nums">
              Step {step} of 3 · {stepTitles[step]}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close subscription composer"
          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Duolingo-style Step Progress Bar */}
      <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
        {([1, 2, 3] as const).map((idx) => (
          <div
            key={idx}
            className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                idx <= step ? "w-full bg-emerald-500" : "w-0"
              }`}
            />
          </div>
        ))}
      </div>

      {/* Step Content */}
      <AnimatePresence mode="wait" initial={false}>
        {step === 1 && (
          <motion.div key="sub-step-1" {...stepMotion} className="space-y-4">
            {/* Quick Preset Chips */}
            <div>
              <span className="text-[11px] uppercase tracking-wider text-zinc-400 font-semibold block mb-2">
                Quick Presets
              </span>
              <div className="flex flex-wrap gap-1.5">
                {SUBSCRIPTION_PRESETS.map((preset) => {
                  const isActive =
                    preset.name !== "Custom" &&
                    name.trim().toLowerCase() === preset.name.toLowerCase();
                  return (
                    <button
                      key={preset.name}
                      type="button"
                      onClick={() => applyPreset(preset.name)}
                      className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition active:scale-95 whitespace-nowrap ${
                        isActive
                          ? "bg-emerald-500/20 border-emerald-500/50 text-emerald-300"
                          : "bg-white/[0.04] border-white/[0.09] text-zinc-300 hover:bg-white/[0.08]"
                      }`}
                    >
                      {preset.name}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Name */}
            <div>
              <label htmlFor="sub-name" className="text-[11px] text-zinc-400 font-medium">
                Service Name
              </label>
              <input
                id="sub-name"
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  if (errorMsg) setErrorMsg(null);
                }}
                placeholder="e.g. Netflix, iCloud+, Gym"
                className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            {/* Category */}
            <div>
              <label htmlFor="sub-category" className="text-[11px] text-zinc-400 font-medium">
                Category
              </label>
              <div className="mt-1">
                <FinTrackSelect
                  id="sub-category"
                  label="Category"
                  value={category}
                  onChange={setCategory}
                  options={categoryOptions}
                />
              </div>
            </div>

            {/* Cycle Amount & Currency */}
            <div className="grid grid-cols-[1fr_auto] gap-2.5 items-end">
              <div className="min-w-0">
                <label htmlFor="sub-amount" className="text-[11px] text-zinc-400 font-medium">
                  Cycle Price ({currency === "USD" ? "$" : "₹"})
                </label>
                <div className="mt-1 flex items-center min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 focus-within:border-emerald-500/60 px-3">
                  <span className="text-sm font-mono text-zinc-400 mr-1.5">
                    {currency === "USD" ? "$" : "₹"}
                  </span>
                  <input
                    id="sub-amount"
                    type="number"
                    inputMode="decimal"
                    min="0"
                    step="0.01"
                    value={amountStr}
                    onChange={(e) => {
                      setAmountStr(e.target.value);
                      if (errorMsg) setErrorMsg(null);
                    }}
                    placeholder="0"
                    className="w-full bg-transparent text-base font-bold font-mono tabular-nums text-white focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <span className="text-[11px] text-zinc-400 font-medium block mb-1">
                  Currency
                </span>
                <div className="inline-flex rounded-xl bg-[#0D0D0F] border border-white/10 p-1">
                  {(["INR", "USD"] as const).map((cur) => (
                    <button
                      key={cur}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        setCurrency(cur);
                      }}
                      className={`min-h-[34px] rounded-lg px-3 text-xs font-bold transition ${
                        currency === cur
                          ? "bg-emerald-500 text-black"
                          : "text-zinc-400 hover:text-white"
                      }`}
                    >
                      {cur === "INR" ? "₹ INR" : "$ USD"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </motion.div>
        )}

        {step === 2 && (
          <motion.div key="sub-step-2" {...stepMotion} className="space-y-4">
            {/* Live Normalized Preview Card */}
            <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 px-4 py-3 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <span className="text-[11px] uppercase tracking-wider text-emerald-300 font-semibold block">
                  Effective Monthly Cost
                </span>
                <span className="text-xs text-zinc-300 truncate block mt-0.5">
                  {formatSubscriptionNativeAmount(numericAmount, currency)} billed{" "}
                  {billingCycle === "custom_months"
                    ? `every ${customMonthsNum} mo`
                    : BILLING_CYCLE_OPTIONS.find((o) => o.value === billingCycle)?.label.toLowerCase()}
                  {currency === "USD" ? ` · @ ₹${safeFx.toFixed(0)}/$` : ""}
                </span>
              </div>
              <div className="text-right shrink-0">
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-400">
                  = {formatINR(liveMonthlyInr)}
                  <span className="text-xs font-medium text-emerald-300/80"> / mo</span>
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {formatINR(liveAnnualInr)} / yr
                </div>
              </div>
            </div>

            {/* 6 Tactile Cycle Cards */}
            <div className="grid grid-cols-2 gap-2.5">
              {BILLING_CYCLE_OPTIONS.map((opt) => {
                const isSelected = billingCycle === opt.value;
                const previewMonthly = normalizeMonthlyInr(
                  {
                    amount: numericAmount,
                    currency,
                    billing_cycle: opt.value,
                    custom_interval_months: opt.value === "custom_months" ? customMonthsNum : null,
                  },
                  safeFx
                );
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setBillingCycle(opt.value);
                    }}
                    aria-pressed={isSelected}
                    className={`min-h-[76px] rounded-2xl border p-3 text-left transition active:scale-[0.98] flex flex-col justify-between gap-1.5 ${
                      isSelected
                        ? "bg-emerald-500/15 border-emerald-500/55 shadow-[0_0_0_1px_rgba(16,185,129,0.2)]"
                        : "bg-[#0D0D0F] border-white/[0.08] hover:border-white/20"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-bold ${
                          isSelected ? "text-emerald-300" : "text-white"
                        }`}
                      >
                        {opt.label}
                      </span>
                      {isSelected && (
                        <Check className="h-3.5 w-3.5 text-emerald-400 shrink-0 stroke-[2.5]" />
                      )}
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-300">
                      = {formatINR(previewMonthly)} / mo
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Custom Months Stepper */}
            {billingCycle === "custom_months" && (
              <div className="rounded-xl bg-[#0D0D0F] border border-white/10 p-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <span className="text-xs font-semibold text-white block">
                    Interval (Months)
                  </span>
                  <span className="text-[11px] text-zinc-400">
                    Billed every {customMonthsNum}{" "}
                    {customMonthsNum === 1 ? "month" : "months"}
                  </span>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label="Decrease custom months"
                    onClick={() => {
                      triggerHaptic(10);
                      setCustomMonths(String(Math.max(1, customMonthsNum - 1)));
                    }}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white font-bold text-base"
                  >
                    −
                  </button>
                  <input
                    type="number"
                    min="1"
                    max="60"
                    inputMode="numeric"
                    aria-label="Custom billing interval in months"
                    value={customMonths}
                    onChange={(e) => setCustomMonths(e.target.value)}
                    className="w-14 min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 text-center font-mono tabular-nums text-sm font-bold text-white focus:outline-none focus:border-emerald-500/60"
                  />
                  <button
                    type="button"
                    aria-label="Increase custom months"
                    onClick={() => {
                      triggerHaptic(10);
                      setCustomMonths(String(Math.min(60, customMonthsNum + 1)));
                    }}
                    className="min-h-[40px] min-w-[40px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-white font-bold text-base"
                  >
                    +
                  </button>
                </div>
              </div>
            )}
          </motion.div>
        )}

        {step === 3 && (
          <motion.div key="sub-step-3" {...stepMotion} className="space-y-4">
            {/* Compact Summary Banner */}
            <div className="rounded-xl bg-white/[0.04] border border-white/[0.08] px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-white truncate">{name.trim()}</span>
              <span className="font-mono tabular-nums font-semibold text-emerald-400 shrink-0">
                {formatINR(liveMonthlyInr)} / mo
              </span>
            </div>

            {/* Next Billing Date */}
            <div>
              <label htmlFor="sub-next-date" className="text-[11px] text-zinc-400 font-medium">
                Next Billing Date
              </label>
              <input
                id="sub-next-date"
                type="date"
                value={nextBillingDate}
                onChange={(e) => setNextBillingDate(e.target.value)}
                className="mt-1 w-full appearance-none min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/60"
              />
            </div>

            {/* Auto-Renew Toggle */}
            <button
              type="button"
              role="switch"
              aria-checked={autoRenew}
              onClick={() => {
                triggerHaptic(10);
                setAutoRenew((prev) => !prev);
              }}
              className="w-full min-h-[48px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3.5 py-2.5 flex items-center justify-between gap-3 text-left transition hover:border-white/20"
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Repeat
                  className={`h-4 w-4 shrink-0 ${
                    autoRenew ? "text-emerald-400" : "text-zinc-500"
                  }`}
                />
                <span className="min-w-0">
                  <span className="text-xs font-bold text-white block">Auto-Renew</span>
                  <span className="text-[11px] text-zinc-400 block">
                    {autoRenew ? "Renews automatically each cycle" : "Manual renewal reminder"}
                  </span>
                </span>
              </span>
              <span
                className={`relative h-6 w-11 rounded-full transition-colors shrink-0 ${
                  autoRenew ? "bg-emerald-500" : "bg-zinc-600/70"
                }`}
              >
                <span
                  className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    autoRenew ? "translate-x-5" : "translate-x-0.5"
                  }`}
                />
              </span>
            </button>

            {/* Linked Card / Wallet */}
            <div>
              <label htmlFor="sub-payment-source" className="text-[11px] text-zinc-400 font-medium">
                Linked Card or Wallet (optional)
              </label>
              <div className="mt-1">
                <FinTrackSelect
                  id="sub-payment-source"
                  label="Payment Source"
                  value={paymentSource}
                  onChange={setPaymentSource}
                  options={paymentSourceOptions}
                  placeholder="Choose a card or wallet"
                />
              </div>
            </div>

            {/* Notes */}
            <div>
              <label htmlFor="sub-notes" className="text-[11px] text-zinc-400 font-medium">
                Notes (optional)
              </label>
              <input
                id="sub-notes"
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Family plan split, cancel before trial ends"
                className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/60"
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {errorMsg && (
        <p className="text-xs font-medium text-rose-400 px-1" role="alert">
          {errorMsg}
        </p>
      )}

      {/* Footer Actions */}
      <div className="flex items-center gap-2 pt-1">
        {step > 1 && (
          <button
            type="button"
            onClick={handleBack}
            className="min-h-[44px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.08] px-4 py-2.5 text-xs font-semibold text-zinc-200 transition active:scale-95"
          >
            Back
          </button>
        )}

        {step < 3 ? (
          <button
            type="button"
            onClick={handleNext}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition active:scale-[0.98]"
          >
            <span>Continue</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        ) : (
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition active:scale-[0.98] disabled:opacity-50"
          >
            <Check className="h-4 w-4 stroke-[2.5]" />
            <span>{saving ? "Saving..." : editing ? "Save Changes" : "Save Subscription"}</span>
          </button>
        )}
      </div>
    </div>
  );
}

export function SubscriptionComposerSheet({
  open,
  editing,
  creditCards,
  vouchers,
  fxRateInr,
  onClose,
  onSave,
}: SubscriptionComposerSheetProps) {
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

  // Step-keyed backStack ID so hardware back / Escape unwinds step 3 -> 2 -> 1 -> closed
  useBackLayer(open, handleBackLayer, `sub-composer:step-${step}`, 25);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isFinTrackSelectOpen()) {
        e.preventDefault();
        handleBackLayer();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open, handleBackLayer]);

  const bodyKey = `${open ? "open" : "closed"}-${editing?.id ?? "new"}-${editing?.updated_at ?? ""}`;

  return (
    <BottomSheet
      open={open}
      onClose={handleClose}
      maxWidthClass="max-w-md"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
      ariaLabel={editing ? "Edit subscription" : "Add subscription"}
    >
      <ComposerBody
        key={bodyKey}
        editing={editing}
        creditCards={creditCards}
        vouchers={vouchers}
        fxRateInr={fxRateInr}
        step={step}
        setStep={setStep}
        onClose={handleClose}
        onSave={onSave}
      />
    </BottomSheet>
  );
}
