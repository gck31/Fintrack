"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  ArrowRightLeft,
  Check,
  Landmark,
  Pencil,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  db,
  deleteLoanProfileLocal,
  saveLoanProfileLocal,
  type CustomPrepaymentItem,
  type LoanProfileRecord,
} from "@/lib/db";
import { calculateLoanProfileTradeoff } from "@/lib/calculators";
import { formatINR, formatIndianCompact, nowUtcIso } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { BottomSheet } from "../BottomSheet";
import { FinTrackSelect } from "../FinTrackSelect";
import { HelpTip } from "../HelpUI";
import { usePrefersReducedMotion } from "../OdometerNumber";
import { triggerHaptic } from "./toolRegistry";

interface LoanProfilesSectionProps {
  currentEmiPrincipal: number;
  currentEmiRate: number;
  currentEmiTenureMonths: number;
  currentScheduleView: "monthly" | "yearly";
  onLoadIntoEmi: (profile: {
    principal: number;
    annualRate: number;
    tenureMonths: number;
    scheduleView: "monthly" | "yearly";
    customPrepayments: CustomPrepaymentItem[];
  }) => void;
}

const LOAN_WIZARD_STEPS = [
  { step: 1 as const, title: "Loan Basics", subtitle: "Name, principal, rate & tenure" },
  { step: 2 as const, title: "Custom Prepayments", subtitle: "Irregular lump-sum schedule" },
  { step: 3 as const, title: "Parked Cash Pool", subtitle: "Optional liquidity trade-off" },
];

function parseCustomPrepayments(raw: string | undefined): CustomPrepaymentItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((x) => ({
        month: Math.max(1, Math.round(Number(x?.month) || 1)),
        amount: Math.max(0, Number(x?.amount) || 0),
      }))
      .filter((x) => x.amount > 0)
      .sort((a, b) => a.month - b.month);
  } catch {
    return [];
  }
}

function parseNum(raw: string): number {
  const n = Number(raw.replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function LoanProfilesSection({
  currentEmiPrincipal,
  currentEmiRate,
  currentEmiTenureMonths,
  currentScheduleView,
  onLoadIntoEmi,
}: LoanProfilesSectionProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [profiles, setProfiles] = useState<LoanProfileRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [step, setStep] = useState<1 | 2 | 3>(1);

  // Draft form state for creating/editing a loan profile
  const [draftId, setDraftId] = useState<string | null>(null);
  const [draftName, setDraftName] = useState("");
  const [draftPrincipal, setDraftPrincipal] = useState(2500000);
  const [draftRate, setDraftRate] = useState(8.5);
  const [draftTenureMonths, setDraftTenureMonths] = useState(240);
  const [draftScheduleView, setDraftScheduleView] = useState<"monthly" | "yearly">("yearly");
  const [draftParkedPool, setDraftParkedPool] = useState(1300000);
  const [draftParkReturn, setDraftParkReturn] = useState(7.5);
  const [draftPrepayments, setDraftPrepayments] = useState<CustomPrepaymentItem[]>([
    { month: 18, amount: 200000 },
    { month: 36, amount: 300000 },
  ]);
  const [newPrepayMonth, setNewPrepayMonth] = useState(12);
  const [newPrepayAmount, setNewPrepayAmount] = useState(100000);
  const [savedBanner, setSavedBanner] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const confirmDeleteTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
    };
  }, []);

  const loadProfiles = useCallback(async () => {
    const list = await db.loan_profiles.where("is_deleted").equals(0).sortBy("row_order");
    setProfiles(list);
    setSelectedId((prev) => {
      if (prev && list.some((p) => p.id === prev)) return prev;
      return list[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    loadProfiles();
    const handler = () => loadProfiles();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
    };
  }, [loadProfiles]);

  const closeEditor = useCallback(() => {
    setEditing(false);
    setStep(1);
  }, []);

  const handleBackLayer = useCallback(() => {
    if (step === 3) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    closeEditor();
  }, [step, closeEditor]);

  useBackLayer(editing, handleBackLayer, `loan-profile:step-${step}`, 22);

  const selectedProfile = useMemo(
    () => profiles.find((p) => p.id === selectedId) ?? null,
    [profiles, selectedId]
  );

  const startNewProfile = (prefillFromEmi = false) => {
    triggerHaptic(10);
    setDraftId(null);
    setDraftName(prefillFromEmi ? "My Loan Plan" : "Home Loan");
    setDraftPrincipal(prefillFromEmi ? currentEmiPrincipal : 3500000);
    setDraftRate(prefillFromEmi ? currentEmiRate : 8.5);
    setDraftTenureMonths(prefillFromEmi ? currentEmiTenureMonths : 240);
    setDraftScheduleView(prefillFromEmi ? currentScheduleView : "yearly");
    setDraftParkedPool(1300000);
    setDraftParkReturn(7.5);
    setDraftPrepayments([
      { month: 18, amount: 200000 },
      { month: 36, amount: 300000 },
    ]);
    setStep(1);
    setEditing(true);
  };

  const startEditProfile = (profile: LoanProfileRecord) => {
    triggerHaptic(10);
    setDraftId(profile.id);
    setDraftName(profile.name);
    setDraftPrincipal(profile.principal);
    setDraftRate(profile.annual_rate);
    setDraftTenureMonths(profile.tenure_months);
    setDraftScheduleView(profile.schedule_view === "monthly" ? "monthly" : "yearly");
    setDraftParkedPool(profile.parked_pool_amount);
    setDraftParkReturn(profile.expected_park_return_pct);
    setDraftPrepayments(parseCustomPrepayments(profile.custom_prepayments));
    setStep(1);
    setEditing(true);
  };

  const handleSaveProfile = async () => {
    const cleanName = draftName.trim() || "Untitled Loan";
    const id =
      draftId ||
      `lp-${cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "loan"}-${Date.now().toString(36)}`;
    const existing = profiles.find((p) => p.id === id);

    const record: LoanProfileRecord = {
      id,
      row_order: existing?.row_order ?? profiles.length,
      name: cleanName,
      principal: Math.max(0, draftPrincipal),
      annual_rate: Math.max(0, draftRate),
      tenure_months: Math.max(1, Math.round(draftTenureMonths)),
      schedule_view: draftScheduleView,
      parked_pool_amount: Math.max(0, draftParkedPool),
      expected_park_return_pct: Math.max(0, draftParkReturn),
      custom_prepayments: JSON.stringify(
        [...draftPrepayments]
          .filter((x) => x.month >= 1 && x.amount > 0)
          .sort((a, b) => a.month - b.month)
      ),
      updated_at: nowUtcIso(),
      is_deleted: 0,
    };

    await saveLoanProfileLocal(record);
    triggerHaptic(10);
    setSelectedId(record.id);
    closeEditor();
    await loadProfiles();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
    setSavedBanner(`Saved "${cleanName}"`);
    setTimeout(() => setSavedBanner(null), 2500);
  };

  const handleWizardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      if (step === 1 && !draftName.trim()) return;
      triggerHaptic(10);
      setStep((s) => (s === 1 ? 2 : 3));
      return;
    }
    await handleSaveProfile();
  };

  const handleDeleteProfile = async (profile: LoanProfileRecord) => {
    if (confirmDeleteId !== profile.id) {
      triggerHaptic(10);
      setConfirmDeleteId(profile.id);
      if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
      confirmDeleteTimerRef.current = setTimeout(() => {
        setConfirmDeleteId((prev) => (prev === profile.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmDeleteTimerRef.current) clearTimeout(confirmDeleteTimerRef.current);
    setConfirmDeleteId(null);
    triggerHaptic(10);
    await deleteLoanProfileLocal(profile);
    if (selectedId === profile.id) setSelectedId(null);
    await loadProfiles();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleAddCustomPrepay = () => {
    if (newPrepayMonth < 1 || newPrepayAmount <= 0) return;
    triggerHaptic(10);
    setDraftPrepayments((prev) =>
      [...prev, { month: Math.round(newPrepayMonth), amount: newPrepayAmount }].sort(
        (a, b) => a.month - b.month
      )
    );
  };

  const simSource = useMemo(() => {
    if (!selectedProfile) return null;
    return {
      name: selectedProfile.name,
      principal: selectedProfile.principal,
      annualRate: selectedProfile.annual_rate,
      tenureMonths: selectedProfile.tenure_months,
      scheduleView:
        selectedProfile.schedule_view === "monthly" ? ("monthly" as const) : ("yearly" as const),
      parkedPoolAmount: selectedProfile.parked_pool_amount,
      expectedParkReturnPct: selectedProfile.expected_park_return_pct,
      customPrepayments: parseCustomPrepayments(selectedProfile.custom_prepayments),
    };
  }, [selectedProfile]);

  const tradeoff = useMemo(() => {
    if (!simSource) return null;
    return calculateLoanProfileTradeoff({
      principal: simSource.principal,
      annualRate: simSource.annualRate,
      tenureMonths: simSource.tenureMonths,
      parkedPoolAmount: simSource.parkedPoolAmount,
      expectedParkReturnPct: simSource.expectedParkReturnPct,
      customPrepayments: simSource.customPrepayments,
    });
  }, [simSource]);

  const chartGeometry = useMemo(() => {
    if (!tradeoff || tradeoff.yearlyBalanceComparison.length < 2) return null;
    const pts = tradeoff.yearlyBalanceComparison;
    const width = 560;
    const height = 210;
    const padX = 16;
    const padTop = 14;
    const padBottom = 30;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const maxVal = Math.max(1, pts[0].baselineBalance);
    const maxYr = Math.max(1, pts[pts.length - 1].year);

    const toPath = (getter: (p: (typeof pts)[number]) => number) =>
      pts
        .map((p, idx) => {
          const x = padX + (p.year / maxYr) * innerW;
          const y = padTop + innerH - (getter(p) / maxVal) * innerH;
          return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");

    return {
      width,
      height,
      padX,
      axisY: height - padBottom,
      baselinePath: toPath((p) => p.baselineBalance),
      customPath: toPath((p) => p.customPrepayBalance),
      poolPath: toPath((p) => p.poolPrepayBalance),
      maxYr,
      midYr: Math.round(maxYr / 2),
    };
  }, [tradeoff]);

  const stepMeta = LOAN_WIZARD_STEPS[step - 1];
  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.16, ease: "easeOut" as const },
      };

  const confirmingActiveDelete = selectedProfile ? confirmDeleteId === selectedProfile.id : false;

  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 min-w-0 max-w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Landmark className="h-4 w-4 text-amber-400 shrink-0" />
            <span>Saved Loan Profiles</span>
            <HelpTip text="Save multiple loans (Home, Top-up, Personal) with month-specific lump prepayments and compare keeping a parked cash pool vs. prepaying principal." />
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Synced offline-first via IndexedDB + laptop SQLite
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {savedBanner && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
              <Check className="h-3 w-3" /> {savedBanner}
            </span>
          )}
          <button
            type="button"
            onClick={() => startNewProfile(true)}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition"
          >
            <Save className="h-3.5 w-3.5 text-amber-400" />
            <span>Save Current EMI</span>
          </button>
          <button
            type="button"
            onClick={() => startNewProfile(false)}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-black transition"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>New Profile</span>
          </button>
        </div>
      </div>

      {/* Calm Horizontal Selector Pill Strip (single tap target per profile) */}
      {profiles.length > 0 && (
        <div
          className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
          role="tablist"
          aria-label="Saved Loan Profiles"
        >
          {profiles.map((p) => {
            const active = selectedId === p.id;
            return (
              <button
                key={p.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic(10);
                  setSelectedId(p.id);
                }}
                className={`cursor-pointer shrink-0 min-h-[40px] whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                  active
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-200"
                    : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:border-white/20"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>
      )}

      {/* Simulation Results & Active Profile Hero Card */}
      {!selectedProfile || !simSource || !tradeoff ? (
        <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center space-y-2">
          <p className="text-xs text-zinc-400">
            No saved loan profiles yet. Create a profile or save your current EMI configuration to
            model irregular prepayments and parked-cash trade-offs.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Active Profile Hero Bar with Dedicated Edit / 2-Tap Delete */}
          <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0 space-y-0.5">
              <h3 className="text-sm font-bold text-white truncate">{simSource.name}</h3>
              <p className="text-xs font-mono tabular-nums text-zinc-400">
                <span className="text-emerald-400 font-semibold">
                  {formatIndianCompact(simSource.principal)}
                </span>{" "}
                @{" "}
                <span className="text-amber-400 font-semibold">{simSource.annualRate}%</span> ·{" "}
                {simSource.tenureMonths}m
                {simSource.customPrepayments.length > 0 && (
                  <> · {simSource.customPrepayments.length} prepay</>
                )}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() =>
                  onLoadIntoEmi({
                    principal: simSource.principal,
                    annualRate: simSource.annualRate,
                    tenureMonths: simSource.tenureMonths,
                    scheduleView: simSource.scheduleView,
                    customPrepayments: simSource.customPrepayments,
                  })
                }
                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-3 py-1.5 text-xs font-semibold text-emerald-300"
              >
                <ArrowRightLeft className="h-3.5 w-3.5" />
                <span>Load into EMI</span>
              </button>
              <button
                type="button"
                aria-label={`Edit ${selectedProfile.name}`}
                onClick={() => startEditProfile(selectedProfile)}
                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition"
              >
                <Pencil className="h-3.5 w-3.5" />
                <span>Edit</span>
              </button>
              <button
                type="button"
                aria-label={
                  confirmingActiveDelete
                    ? `Confirm delete ${selectedProfile.name}`
                    : `Delete ${selectedProfile.name}`
                }
                onClick={() => void handleDeleteProfile(selectedProfile)}
                className={`cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                  confirmingActiveDelete
                    ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                    : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                }`}
              >
                <Trash2 className="h-3.5 w-3.5" />
                {confirmingActiveDelete && <span>Confirm</span>}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Custom Prepaid Total</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-white mt-0.5">
                {formatIndianCompact(tradeoff.customPrepay.totalPrepaid)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                {simSource.customPrepayments.length} event
                {simSource.customPrepayments.length === 1 ? "" : "s"}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Interest Saved</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                {formatIndianCompact(tradeoff.customPrepay.interestSaved)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500 truncate">
                {formatINR(tradeoff.customPrepay.interestSaved)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">New Payoff Month</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                Month {tradeoff.customPrepay.actualMonths}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                vs. Month {tradeoff.baseline.actualMonths} baseline
              </div>
            </div>

            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3">
              <div className="text-[11px] text-emerald-300/80">Months Saved</div>
              <div className="text-sm sm:text-base font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                {tradeoff.customPrepay.monthsSaved} mo
              </div>
              <div className="text-[11px] font-mono tabular-nums text-emerald-400/75">
                {(tradeoff.customPrepay.monthsSaved / 12).toFixed(1)} yrs earlier
              </div>
            </div>
          </div>

          {/* Remaining Balance Comparison SVG Chart */}
          {chartGeometry && (
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-200">
                  Remaining Loan Balance Trajectory (Yr 0 – Yr {chartGeometry.maxYr})
                </span>
                <div className="flex flex-wrap items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-zinc-400">
                    <span className="h-2 w-4 rounded-full bg-zinc-500" /> Baseline
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <span className="h-2 w-4 rounded-full bg-emerald-400" /> Custom Prepay
                  </span>
                  {simSource.parkedPoolAmount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <span className="h-2 w-4 rounded-full bg-amber-400" /> Pool Prepay
                    </span>
                  )}
                </div>
              </div>
              <svg
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="w-full h-48 overflow-visible"
                role="img"
                aria-label="Remaining loan balance comparison chart"
              >
                <line
                  x1={chartGeometry.padX}
                  y1={chartGeometry.axisY}
                  x2={chartGeometry.width - chartGeometry.padX}
                  y2={chartGeometry.axisY}
                  stroke="currentColor"
                  className="text-zinc-500/60"
                  strokeWidth="1"
                />
                <path
                  d={chartGeometry.baselinePath}
                  fill="none"
                  stroke="#71717A"
                  strokeWidth="2"
                  strokeDasharray="4 4"
                />
                <path
                  d={chartGeometry.customPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.5"
                />
                {simSource.parkedPoolAmount > 0 && (
                  <path
                    d={chartGeometry.poolPath}
                    fill="none"
                    stroke="#F59E0B"
                    strokeWidth="2"
                  />
                )}
                <text
                  x={chartGeometry.padX}
                  y={chartGeometry.height - 6}
                  textAnchor="start"
                  fill="currentColor"
                  fontSize="14"
                  className="font-mono tabular-nums text-zinc-500"
                >
                  Yr 0
                </text>
                {chartGeometry.maxYr >= 2 && (
                  <text
                    x={chartGeometry.width / 2}
                    y={chartGeometry.height - 6}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="14"
                    className="font-mono tabular-nums text-zinc-500"
                  >
                    Yr {chartGeometry.midYr}
                  </text>
                )}
                <text
                  x={chartGeometry.width - chartGeometry.padX}
                  y={chartGeometry.height - 6}
                  textAnchor="end"
                  fill="currentColor"
                  fontSize="14"
                  className="font-mono tabular-nums text-zinc-500"
                >
                  Yr {chartGeometry.maxYr}
                </text>
              </svg>
            </div>
          )}

          {/* Parked Pool vs Immediate Prepayment Trade-off */}
          {simSource.parkedPoolAmount > 0 && (
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs font-bold text-white flex items-center gap-1.5">
                  Parked Pool ({formatIndianCompact(simSource.parkedPoolAmount)}) vs. Immediate
                  Prepayment
                  <HelpTip text="Compares keeping your parked liquidity invested at the expected return over the baseline loan duration vs. deploying that entire pool as a Month-1 prepayment." />
                </div>
                <span
                  className={`self-start sm:self-auto rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums ${
                    tradeoff.poolTradeoffWinner === "park"
                      ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/35"
                      : tradeoff.poolTradeoffWinner === "prepay"
                      ? "bg-amber-500/15 text-amber-300 border border-amber-500/35"
                      : "bg-white/10 text-zinc-300"
                  }`}
                >
                  {tradeoff.poolTradeoffWinner === "park"
                    ? `Parking leads by ${formatIndianCompact(tradeoff.poolTradeoffDelta)}`
                    : tradeoff.poolTradeoffWinner === "prepay"
                    ? `Prepaying leads by ${formatIndianCompact(tradeoff.poolTradeoffDelta)}`
                    : "Even trade-off"}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="rounded-lg bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-zinc-400 tabular-nums">
                    Keep Parked @ {simSource.expectedParkReturnPct}% p.a.
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                    +{formatIndianCompact(tradeoff.parkedPoolGain)} gain
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    Grows to {formatIndianCompact(tradeoff.parkedPoolFutureValue)}
                  </div>
                </div>
                <div className="rounded-lg bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-zinc-400 tabular-nums">
                    Prepay Pool into Loan @ {simSource.annualRate}%
                  </div>
                  <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                    +{formatIndianCompact(tradeoff.poolPrepay.interestSaved)} saved
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    Cuts {tradeoff.poolPrepay.monthsSaved} months off loan
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Duolingo 3-Step Loan Profile Wizard BottomSheet */}
      <BottomSheet
        open={editing}
        onClose={closeEditor}
        onSubmit={handleWizardSubmit}
        ariaLabel={draftId ? "Edit Loan Profile" : "Create Loan Profile"}
        maxWidthClass="max-w-lg"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        {/* Wizard Header + Progress */}
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-mono tabular-nums font-semibold uppercase tracking-wider text-amber-400">
                Step {step} of 3 · {stepMeta.title}
              </span>
              <h3 className="text-base font-bold text-white truncate mt-0.5">
                {draftId ? `Edit — ${draftName || "Loan Profile"}` : "Create Loan Profile"}
              </h3>
              <p className="text-xs text-zinc-400">{stepMeta.subtitle}</p>
            </div>
            <button
              type="button"
              onClick={closeEditor}
              aria-label="Close loan editor"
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

        <AnimatePresence mode="wait" initial={false}>
          {step === 1 && (
            <motion.div key="loan-step-1" {...stepMotion} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="lp-name" className="text-[11px] text-zinc-400 font-medium">
                  Profile Name
                </label>
                <input
                  id="lp-name"
                  required
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder="e.g., Home Loan"
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="lp-principal" className="text-[11px] text-zinc-400 font-medium">
                    Principal (₹)
                  </label>
                  <input
                    id="lp-principal"
                    type="number"
                    min={1}
                    value={draftPrincipal || ""}
                    onChange={(e) => setDraftPrincipal(parseNum(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="lp-rate" className="text-[11px] text-zinc-400 font-medium">
                    Annual Rate (%)
                  </label>
                  <input
                    id="lp-rate"
                    type="number"
                    min={0}
                    max={40}
                    step={0.05}
                    value={draftRate}
                    onChange={(e) => setDraftRate(parseNum(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="lp-tenure" className="text-[11px] text-zinc-400 font-medium">
                    Tenure (Months)
                  </label>
                  <input
                    id="lp-tenure"
                    type="number"
                    min={1}
                    max={480}
                    value={draftTenureMonths || ""}
                    onChange={(e) =>
                      setDraftTenureMonths(Math.max(1, Math.round(parseNum(e.target.value))))
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[11px] text-zinc-400 font-medium">Schedule View</label>
                  <FinTrackSelect
                    label="Default Schedule View"
                    value={draftScheduleView}
                    onChange={(val) => setDraftScheduleView(val as "monthly" | "yearly")}
                    triggerClassName="bg-[#0D0D0F] text-xs min-h-[44px]"
                    options={[
                      { value: "yearly", label: "Yearly" },
                      { value: "monthly", label: "Monthly" },
                    ]}
                  />
                </div>
              </div>
            </motion.div>
          )}

          {step === 2 && (
            <motion.div key="loan-step-2" {...stepMotion} className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                  Scheduled Prepayments
                  <HelpTip text="Schedule irregular lump prepayments at exact months (e.g., Month 18 bonus or Month 36 maturity)." />
                </span>
                <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                  {draftPrepayments.length} scheduled
                </span>
              </div>

              {draftPrepayments.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {draftPrepayments.map((item, idx) => (
                    <div
                      key={`${item.month}-${idx}`}
                      className="inline-flex items-center gap-1 rounded-xl bg-[#0D0D0F] border border-white/10 pl-3 pr-0.5 text-xs font-mono tabular-nums"
                    >
                      <span className="text-amber-300">M{item.month}:</span>
                      <span className="text-white">{formatIndianCompact(item.amount)}</span>
                      <button
                        type="button"
                        aria-label={`Remove Month ${item.month} prepayment`}
                        onClick={() =>
                          setDraftPrepayments((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-500 hover:text-rose-400"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-zinc-400 rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-3">
                  No lump prepayments added yet. You can add one below or skip to Step 3.
                </p>
              )}

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3 space-y-2.5">
                <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Add Prepayment Event
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label htmlFor="lp-prepay-month" className="text-[11px] text-zinc-400">
                      Month #
                    </label>
                    <input
                      id="lp-prepay-month"
                      type="number"
                      min={1}
                      max={480}
                      value={newPrepayMonth}
                      onChange={(e) =>
                        setNewPrepayMonth(Math.max(1, Math.round(parseNum(e.target.value))))
                      }
                      className="w-full min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  <div className="space-y-1">
                    <label htmlFor="lp-prepay-amt" className="text-[11px] text-zinc-400">
                      Amount (₹)
                    </label>
                    <input
                      id="lp-prepay-amt"
                      type="number"
                      min={1}
                      step={10000}
                      value={newPrepayAmount}
                      onChange={(e) => setNewPrepayAmount(parseNum(e.target.value))}
                      className="w-full min-h-[40px] rounded-lg bg-[#16161A] border border-white/10 px-2.5 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleAddCustomPrepay}
                  className="cursor-pointer w-full min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 hover:bg-white/15 px-3 text-xs font-semibold text-white transition"
                >
                  <Plus className="h-3.5 w-3.5" /> Add Prepayment
                </button>
              </div>
            </motion.div>
          )}

          {step === 3 && (
            <motion.div key="loan-step-3" {...stepMotion} className="space-y-3.5">
              <div className="space-y-1">
                <label
                  htmlFor="lp-pool"
                  className="text-[11px] text-zinc-400 font-medium flex items-center gap-1"
                >
                  Parked Cash Pool (₹, optional)
                  <HelpTip text="Optional lump-sum liquidity (e.g. ₹13,00,000) you could keep invested instead of prepaying immediately." />
                </label>
                <input
                  id="lp-pool"
                  type="number"
                  min={0}
                  step={10000}
                  value={draftParkedPool || ""}
                  onChange={(e) => setDraftParkedPool(parseNum(e.target.value))}
                  placeholder="0"
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="space-y-1">
                <label htmlFor="lp-pool-return" className="text-[11px] text-zinc-400 font-medium">
                  Expected Park Return (% p.a.)
                </label>
                <input
                  id="lp-pool-return"
                  type="number"
                  min={0}
                  max={30}
                  step={0.1}
                  value={draftParkReturn}
                  onChange={(e) => setDraftParkReturn(parseNum(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3 text-xs text-zinc-300 space-y-1 tabular-nums">
                <div className="font-semibold text-white">{draftName || "Untitled Loan"}</div>
                <div className="text-zinc-400 font-mono">
                  {formatIndianCompact(draftPrincipal)} @ {draftRate}% · {draftTenureMonths}m ·{" "}
                  {draftPrepayments.length} prepay
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Footer Navigation */}
        <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={step === 1 ? closeEditor : () => setStep((s) => (s === 3 ? 2 : 1))}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 text-xs font-semibold text-zinc-200 flex-1"
          >
            {step > 1 && <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{step === 1 ? "Cancel" : "Back"}</span>
          </button>
          <button
            type="submit"
            disabled={step === 1 && !draftName.trim()}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 px-5 text-xs font-bold text-black flex-[2]"
          >
            {step < 3 ? (
              <>
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Save Profile</span>
              </>
            )}
          </button>
        </div>
      </BottomSheet>
    </div>
  );
}
