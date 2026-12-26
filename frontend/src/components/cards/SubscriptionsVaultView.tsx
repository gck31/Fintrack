"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  Trash2,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  deleteSubscriptionLocal,
  markSubscriptionRenewedLocal,
  saveSubscriptionLocal,
  type CreditCardRecord,
  type NoteVoucherRecord,
  type SubscriptionRecord,
} from "@/lib/db";
import { formatINR, nowUtcIso } from "@/lib/format";
import {
  computeDaysUntilRenewal,
  computeSubscriptionsSummary,
  filterSubscriptions,
  formatShortDate,
  formatSubscriptionNativeAmount,
  getBillingCycleLabel,
  getBillingCycleShortLabel,
  normalizeAnnualInr,
  normalizeMonthlyInr,
  sanitizeFxRateInr,
  type SubscriptionStatusFilter,
} from "@/lib/subscriptions";
import { syncWithServer } from "@/lib/sync";
import { BottomSheet } from "../BottomSheet";
import { isFinTrackSelectOpen } from "../FinTrackSelect";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { SubscriptionComposerSheet } from "./SubscriptionComposerSheet";

interface SubscriptionsVaultViewProps {
  subscriptions: SubscriptionRecord[];
  creditCards: CreditCardRecord[];
  vouchers: NoteVoucherRecord[];
  fxRateInr: number;
  loaded: boolean;
  composerOpen: boolean;
  onComposerOpenChange: (open: boolean) => void;
  onChanged: () => Promise<void>;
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

function renewalToneClasses(daysLeft: number | null): string {
  if (daysLeft === null) return "bg-white/[0.06] border-white/10 text-zinc-400";
  if (daysLeft < 0) return "bg-rose-500/15 border-rose-500/35 text-rose-300";
  if (daysLeft <= 7) return "bg-amber-500/15 border-amber-500/35 text-amber-300";
  return "bg-emerald-500/12 border-emerald-500/25 text-emerald-300";
}

function formatRenewalBadge(nextBillingDate?: string | null): string {
  const daysLeft = computeDaysUntilRenewal(nextBillingDate);
  if (daysLeft === null) return "No date";
  if (daysLeft === 0) return "Due today";
  if (daysLeft < 0) return `${Math.abs(daysLeft)}d overdue`;
  if (daysLeft <= 14) return `in ${daysLeft}d`;
  return formatShortDate(nextBillingDate);
}

export function SubscriptionsVaultView({
  subscriptions,
  creditCards,
  vouchers,
  fxRateInr,
  loaded,
  composerOpen,
  onComposerOpenChange,
  onChanged,
}: SubscriptionsVaultViewProps) {
  const safeFx = sanitizeFxRateInr(fxRateInr);
  const [statusFilter, setStatusFilter] = useState<SubscriptionStatusFilter>("active");
  const [detailSubId, setDetailSubId] = useState<string | null>(null);
  const [editingSub, setEditingSub] = useState<SubscriptionRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [actionToast, setActionToast] = useState<string | null>(null);
  const confirmTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const showToast = useCallback((msg: string) => {
    setActionToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setActionToast(null), 2800);
  }, []);

  useEffect(() => {
    return () => {
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const summary = useMemo(
    () => computeSubscriptionsSummary(subscriptions, safeFx),
    [subscriptions, safeFx]
  );

  const filteredList = useMemo(() => {
    const items = filterSubscriptions(subscriptions, statusFilter);
    return [...items].sort((a, b) => {
      if (a.status === "active" && b.status !== "active") return -1;
      if (a.status !== "active" && b.status === "active") return 1;
      const dA = computeDaysUntilRenewal(a.next_billing_date) ?? 99999;
      const dB = computeDaysUntilRenewal(b.next_billing_date) ?? 99999;
      if (dA !== dB) return dA - dB;
      return normalizeMonthlyInr(b, safeFx) - normalizeMonthlyInr(a, safeFx);
    });
  }, [subscriptions, statusFilter, safeFx]);

  const detailSub = useMemo(
    () => (detailSubId ? subscriptions.find((s) => s.id === detailSubId && s.is_deleted !== 1) ?? null : null),
    [detailSubId, subscriptions]
  );

  const closeDetail = useCallback(() => {
    setConfirmDeleteId(null);
    setDetailSubId(null);
  }, []);

  useBackLayer(
    Boolean(detailSub),
    closeDetail,
    detailSub ? `sub-detail:${detailSub.id}` : undefined,
    20
  );

  useEffect(() => {
    if (!detailSub) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !composerOpen && !isFinTrackSelectOpen()) {
        e.preventDefault();
        closeDetail();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [detailSub, composerOpen, closeDetail]);

  const handleNotifySync = useCallback(async () => {
    await onChanged();
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    }
    if (typeof navigator !== "undefined" && navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
  }, [onChanged]);

  const handleSaveSubscription = useCallback(
    async (record: SubscriptionRecord) => {
      await saveSubscriptionLocal(record);
      await handleNotifySync();
      showToast(editingSub ? `Updated ${record.name}` : `Added ${record.name}`);
      setEditingSub(null);
    },
    [handleNotifySync, showToast, editingSub]
  );

  const handleMarkRenewed = async (sub: SubscriptionRecord) => {
    triggerHaptic(10);
    const updated = await markSubscriptionRenewedLocal(sub);
    await handleNotifySync();
    showToast(`Renewed ${sub.name} · Next ${formatShortDate(updated.next_billing_date)}`);
  };

  const handleTogglePause = async (sub: SubscriptionRecord) => {
    triggerHaptic(10);
    const nextStatus = sub.status === "active" ? "paused" : "active";
    await saveSubscriptionLocal({
      ...sub,
      status: nextStatus,
      updated_at: nowUtcIso(),
    });
    await handleNotifySync();
    showToast(nextStatus === "active" ? `Resumed ${sub.name}` : `Paused ${sub.name}`);
  };

  const handleDelete = async (sub: SubscriptionRecord) => {
    if (confirmDeleteId !== sub.id) {
      triggerHaptic(10);
      setConfirmDeleteId(sub.id);
      if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
      confirmTimerRef.current = setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === sub.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmTimerRef.current) clearTimeout(confirmTimerRef.current);
    setConfirmDeleteId(null);
    triggerHaptic(10);
    await deleteSubscriptionLocal(sub);
    closeDetail();
    await handleNotifySync();
    showToast(`Deleted ${sub.name}`);
  };

  const openNewComposer = () => {
    triggerHaptic(10);
    setEditingSub(null);
    onComposerOpenChange(true);
  };

  const openEditComposer = (sub: SubscriptionRecord) => {
    triggerHaptic(10);
    closeDetail();
    setEditingSub(sub);
    onComposerOpenChange(true);
  };

  const inactiveCount = summary.pausedCount + summary.cancelledCount;

  const filterOptions: Array<{
    value: SubscriptionStatusFilter;
    label: string;
    count: number;
  }> = [
    { value: "active", label: "Active", count: summary.activeCount },
    { value: "inactive", label: "Paused / Cancelled", count: inactiveCount },
    { value: "all", label: "All", count: summary.totalCount },
  ];

  return (
    <div className="space-y-4 w-full max-w-full min-w-0">
      {actionToast && (
        <div
          role="status"
          className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-3.5 py-2.5 text-xs font-semibold text-emerald-300"
        >
          {actionToast}
        </div>
      )}

      {/* Filter Pills + Mobile Add Trigger */}
      <div className="flex items-center justify-between gap-2 min-w-0 flex-wrap">
        <div
          role="tablist"
          aria-label="Filter subscriptions by status"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar max-w-full py-0.5"
        >
          {filterOptions.map((opt) => {
            const selected = statusFilter === opt.value;
            return (
              <button
                key={opt.value}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => {
                  triggerHaptic(10);
                  setStatusFilter(opt.value);
                }}
                className={`relative shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition whitespace-nowrap ${
                  selected
                    ? "bg-emerald-500/20 border-emerald-500/45 text-emerald-300"
                    : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white hover:bg-white/[0.07]"
                }`}
              >
                <span>{opt.label}</span>
                <span className="font-mono tabular-nums text-[10px] opacity-80">
                  {opt.count}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={openNewComposer}
          className="lg:hidden min-h-[40px] shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black px-3.5 py-2 text-xs font-bold transition active:scale-95"
        >
          <Plus className="h-4 w-4 stroke-[2.5]" />
          <span>Add</span>
        </button>
      </div>

      {/* Subscription Rows */}
      {!loaded ? (
        <div className="space-y-3" aria-busy="true">
          {[0, 1, 2].map((i) => (
            <div key={i} className="obsidian-card rounded-2xl p-4 flex items-center justify-between gap-3">
              <div className="space-y-2 flex-1">
                <SkeletonBlock className="h-4 w-32 rounded" />
                <SkeletonBlock className="h-3 w-44 max-w-full rounded" />
              </div>
              <SkeletonBlock className="h-6 w-20 rounded-lg" />
            </div>
          ))}
        </div>
      ) : filteredList.length === 0 ? (
        <div className="obsidian-card rounded-2xl p-8 text-center space-y-3">
          <Repeat className="h-8 w-8 text-zinc-500 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-semibold text-white">
              {statusFilter === "inactive"
                ? "No paused or cancelled subscriptions"
                : "No subscriptions tracked yet"}
            </p>
            <p className="text-xs text-zinc-400">
              {statusFilter === "inactive"
                ? "Paused subscriptions stay here and are excluded from your monthly burn."
                : "Add streaming, AI, cloud, or gym renewals to see your true ₹ / mo cost."}
            </p>
          </div>
          {statusFilter !== "inactive" && (
            <button
              type="button"
              onClick={openNewComposer}
              className="min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition active:scale-95"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add First Subscription</span>
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredList.map((sub) => {
            const monthlyInr = normalizeMonthlyInr(sub, safeFx);
            const daysLeft =
              sub.status === "active"
                ? computeDaysUntilRenewal(sub.next_billing_date)
                : null;
            const isActive = sub.status === "active";

            return (
              <motion.button
                key={sub.id}
                type="button"
                whileTap={{ scale: 0.99 }}
                onClick={() => {
                  triggerHaptic(10);
                  setConfirmDeleteId(null);
                  setDetailSubId(sub.id);
                }}
                className={`obsidian-card w-full text-left rounded-2xl p-4 transition hover:border-emerald-500/35 flex flex-col justify-between gap-3 min-h-[104px] ${
                  isActive ? "" : "opacity-75"
                }`}
              >
                <div className="flex items-start justify-between gap-2.5 min-w-0">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-sm font-bold text-white truncate">
                        {sub.name}
                      </span>
                      {!isActive && (
                        <span className="shrink-0 rounded-md bg-zinc-500/20 border border-zinc-400/25 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-300">
                          {sub.status}
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1.5 flex-wrap text-[11px] text-zinc-400">
                      <span className="rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-300">
                        {sub.category}
                      </span>
                      {sub.payment_source && (
                        <span className="inline-flex items-center gap-1 truncate max-w-[140px]">
                          <CreditCard className="h-3 w-3 text-zinc-500 shrink-0" />
                          <span className="truncate">{sub.payment_source}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-base font-bold font-mono tabular-nums text-white">
                      {formatINR(monthlyInr)}
                      <span className="text-[11px] font-medium text-zinc-400"> / mo</span>
                    </div>
                    <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                      {formatSubscriptionNativeAmount(sub.amount, sub.currency)}{" "}
                      {getBillingCycleShortLabel(sub.billing_cycle, sub.custom_interval_months)}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/[0.06] text-[11px]">
                  <span
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 font-mono tabular-nums font-medium ${
                      isActive
                        ? renewalToneClasses(daysLeft)
                        : "bg-white/[0.05] border-white/10 text-zinc-400"
                    }`}
                  >
                    <CalendarClock className="h-3 w-3 shrink-0" />
                    <span>
                      {isActive
                        ? formatRenewalBadge(sub.next_billing_date)
                        : "Excluded from burn"}
                    </span>
                  </span>
                  <span className="text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
                    {sub.auto_renew ? "Auto-renew" : "Manual"}
                  </span>
                </div>
              </motion.button>
            );
          })}
        </div>
      )}

      {/* Speed 1 Detail BottomSheet */}
      <BottomSheet
        open={Boolean(detailSub)}
        onClose={closeDetail}
        maxWidthClass="max-w-md"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
        ariaLabel="Subscription details"
      >
        {detailSub && (() => {
          const monthlyInr = normalizeMonthlyInr(detailSub, safeFx);
          const annualInr = normalizeAnnualInr(detailSub, safeFx);
          const daysLeft =
            detailSub.status === "active"
              ? computeDaysUntilRenewal(detailSub.next_billing_date)
              : null;
          const isActive = detailSub.status === "active";
          const confirmingDelete = confirmDeleteId === detailSub.id;

          return (
            <>
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="rounded-md bg-white/[0.08] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
                      {detailSub.category}
                    </span>
                    <span
                      className={`rounded-md border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                        isActive
                          ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                          : "bg-zinc-500/20 border-zinc-400/30 text-zinc-300"
                      }`}
                    >
                      {detailSub.status}
                    </span>
                  </div>
                  <h3 className="text-xl font-bold text-white mt-1.5 truncate">
                    {detailSub.name}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={closeDetail}
                  aria-label="Close subscription details"
                  className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 shrink-0"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Monthly vs Annualized Breakdown */}
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400 block">
                    Monthly Cost
                  </span>
                  <div className="text-xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                    {formatINR(monthlyInr)}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-400 block mt-0.5">
                    / month effective
                  </span>
                </div>
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <span className="text-[11px] uppercase tracking-wider text-zinc-400 block">
                    Annualized Burn
                  </span>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                    {formatINR(annualInr)}
                  </div>
                  <span className="text-[11px] font-mono tabular-nums text-zinc-400 block mt-0.5">
                    {formatSubscriptionNativeAmount(detailSub.amount, detailSub.currency)}{" "}
                    {getBillingCycleLabel(
                      detailSub.billing_cycle,
                      detailSub.custom_interval_months
                    )}
                  </span>
                </div>
              </div>

              {/* Metadata Rows */}
              <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Next Renewal</span>
                  <span
                    className={`rounded-lg border px-2 py-0.5 font-mono tabular-nums font-semibold ${renewalToneClasses(
                      daysLeft
                    )}`}
                  >
                    {detailSub.next_billing_date
                      ? `${formatShortDate(detailSub.next_billing_date)} · ${formatRenewalBadge(
                          detailSub.next_billing_date
                        )}`
                      : "Unscheduled"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Payment Source</span>
                  <span className="font-semibold text-white truncate max-w-[200px]">
                    {detailSub.payment_source || "Unlinked"}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-zinc-400">Renewal Mode</span>
                  <span className="font-semibold text-white">
                    {detailSub.auto_renew ? "Auto-Renew" : "Manual"}
                  </span>
                </div>
                {detailSub.currency.toUpperCase() === "USD" && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">FX Conversion</span>
                    <span className="font-mono tabular-nums text-zinc-300">
                      $1 = ₹{safeFx.toFixed(2)}
                    </span>
                  </div>
                )}
                {detailSub.notes && (
                  <div className="pt-2 border-t border-white/[0.06] text-zinc-300 leading-relaxed">
                    {detailSub.notes}
                  </div>
                )}
              </div>

              {/* Speed 1 Quick Actions */}
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => handleMarkRenewed(detailSub)}
                  className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98]"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>Mark Renewed (Next Cycle)</span>
                </button>

                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => handleTogglePause(detailSub)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-2 text-xs font-semibold text-zinc-200 transition active:scale-95"
                  >
                    {isActive ? (
                      <>
                        <Pause className="h-3.5 w-3.5 text-amber-400" />
                        <span>Pause</span>
                      </>
                    ) : (
                      <>
                        <Play className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Resume</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => openEditComposer(detailSub)}
                    className="min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-2 text-xs font-semibold text-zinc-200 transition active:scale-95"
                  >
                    <Pencil className="h-3.5 w-3.5 text-sky-400" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(detailSub)}
                    aria-label={
                      confirmingDelete
                        ? "Tap again to confirm delete subscription"
                        : "Delete subscription"
                    }
                    className={`min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-semibold transition active:scale-95 ${
                      confirmingDelete
                        ? "bg-rose-500/20 border-rose-500/50 text-rose-300"
                        : "bg-white/[0.06] hover:bg-white/[0.12] border-white/[0.09] text-rose-300"
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>{confirmingDelete ? "Confirm" : "Delete"}</span>
                  </button>
                </div>
              </div>
            </>
          );
        })()}
      </BottomSheet>

      {/* Duolingo-style 3-Step Guided Composer */}
      <SubscriptionComposerSheet
        open={composerOpen}
        editing={editingSub}
        creditCards={creditCards}
        vouchers={vouchers}
        fxRateInr={safeFx}
        onClose={() => {
          setEditingSub(null);
          onComposerOpenChange(false);
        }}
        onSave={handleSaveSubscription}
      />
    </div>
  );
}
