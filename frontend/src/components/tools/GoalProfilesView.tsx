"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  CalendarCheck,
  Check,
  FolderPlus,
  History,
  Pencil,
  Plus,
  Target,
  Trash2,
  X,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import {
  db,
  deleteGoalLocal,
  deleteGoalProfileLocal,
  saveGoalLocal,
  saveGoalProfileLocal,
  type GoalProfileRecord,
  type GoalRecord,
  type GoalValueLogItem,
} from "@/lib/db";
import { calculateGoalPlanner } from "@/lib/calculators";
import { formatINR, formatIndianCompact, nowUtcIso } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { BottomSheet } from "../BottomSheet";
import { HelpTip } from "../HelpUI";
import { usePrefersReducedMotion } from "../OdometerNumber";
import { triggerHaptic } from "./toolRegistry";

type GoalSubTab = "tracker" | "calculator";

function parsePositive(raw: string): number {
  const n = Number(raw.replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function parseValueLogs(raw: string | undefined): GoalValueLogItem[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function GoalProfilesView() {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [subTab, setSubTab] = useState<GoalSubTab>("tracker");
  const [profiles, setProfiles] = useState<GoalProfileRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  // Profile CRUD state
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState<GoalProfileRecord | null>(null);
  const [profileNameDraft, setProfileNameDraft] = useState("");

  // Goal 2-step Wizard CRUD state
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalStep, setGoalStep] = useState<1 | 2>(1);
  const [editingGoal, setEditingGoal] = useState<GoalRecord | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTargetAmt, setGoalTargetAmt] = useState(1000000);
  const [goalCurrentVal, setGoalCurrentVal] = useState(100000);
  const [goalYears, setGoalYears] = useState(5);
  const [goalActiveInvest, setGoalActiveInvest] = useState(true);
  const [goalMonthlySip, setGoalMonthlySip] = useState(12000);

  // Check-in & History BottomSheet state
  const [checkinGoalId, setCheckinGoalId] = useState<string | null>(null);
  const [checkinValueDraft, setCheckinValueDraft] = useState("");
  const [checkinYearDraft, setCheckinYearDraft] = useState(String(new Date().getFullYear()));

  // Quick Target Planner state
  const [plannerTarget, setPlannerTarget] = useState(5000000);
  const [plannerYears, setPlannerYears] = useState(10);
  const [plannerReturn, setPlannerReturn] = useState(12);
  const [toast, setToast] = useState<string | null>(null);

  // 2-tap delete confirmation state
  const [confirmDeleteProfileId, setConfirmDeleteProfileId] = useState<string | null>(null);
  const [confirmDeleteGoalId, setConfirmDeleteGoalId] = useState<string | null>(null);
  const confirmDeleteProfileTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const confirmDeleteGoalTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (confirmDeleteProfileTimerRef.current) clearTimeout(confirmDeleteProfileTimerRef.current);
      if (confirmDeleteGoalTimerRef.current) clearTimeout(confirmDeleteGoalTimerRef.current);
    };
  }, []);

  const notifySaved = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2500);
  };

  const loadData = useCallback(async () => {
    const [gpList, gList] = await Promise.all([
      db.goal_profiles.where("is_deleted").equals(0).sortBy("row_order"),
      db.goals.where("is_deleted").equals(0).sortBy("row_order"),
    ]);
    setProfiles(gpList);
    setGoals(gList);
    setSelectedProfileId((prev) => {
      if (prev && gpList.some((p) => p.id === prev)) return prev;
      return gpList[0]?.id ?? null;
    });
  }, []);

  useEffect(() => {
    loadData();
    const handler = () => loadData();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
    };
  }, [loadData]);

  const closeGoalForm = useCallback(() => {
    setShowGoalForm(false);
    setGoalStep(1);
  }, []);

  const handleGoalFormBack = useCallback(() => {
    if (goalStep === 2) {
      setGoalStep(1);
      return;
    }
    closeGoalForm();
  }, [goalStep, closeGoalForm]);

  useBackLayer(showProfileForm, () => setShowProfileForm(false), "goal-profile-form", 20);
  useBackLayer(
    showGoalForm && Boolean(selectedProfileId),
    handleGoalFormBack,
    `goal-form:step-${goalStep}`,
    22
  );
  useBackLayer(checkinGoalId !== null, () => setCheckinGoalId(null), "goal-checkin-sheet", 25);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? null,
    [profiles, selectedProfileId]
  );

  const profileGoals = useMemo(
    () => goals.filter((g) => g.profile_id === selectedProfileId),
    [goals, selectedProfileId]
  );

  const checkinGoal = useMemo(
    () => goals.find((g) => g.id === checkinGoalId) ?? null,
    [goals, checkinGoalId]
  );

  const checkinLogs = useMemo(
    () => (checkinGoal ? parseValueLogs(checkinGoal.value_logs) : []),
    [checkinGoal]
  );

  const profileSummary = useMemo(() => {
    const totalTarget = profileGoals.reduce((s, g) => s + g.target_amount, 0);
    const totalCurrent = profileGoals.reduce((s, g) => s + g.current_value, 0);
    const activeSips = profileGoals.reduce(
      (s, g) => s + (g.is_actively_investing ? g.monthly_sip : 0),
      0
    );
    const pct = totalTarget > 0 ? Math.min(100, (totalCurrent / totalTarget) * 100) : 0;
    return { totalTarget, totalCurrent, activeSips, pct };
  }, [profileGoals]);

  const plannerResult = useMemo(
    () =>
      calculateGoalPlanner({
        targetAmount: plannerTarget,
        years: plannerYears,
        expectedAnnualReturn: plannerReturn,
      }),
    [plannerTarget, plannerYears, plannerReturn]
  );

  const triggerSyncAndReload = async () => {
    await loadData();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = profileNameDraft.trim();
    if (!clean) return;
    const record: GoalProfileRecord = editingProfile
      ? { ...editingProfile, name: clean, updated_at: nowUtcIso() }
      : {
          id: `gp-${clean.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "profile"}-${Date.now().toString(36)}`,
          row_order: profiles.length,
          name: clean,
          updated_at: nowUtcIso(),
          is_deleted: 0,
        };
    await saveGoalProfileLocal(record);
    triggerHaptic(10);
    setSelectedProfileId(record.id);
    setShowProfileForm(false);
    setEditingProfile(null);
    setProfileNameDraft("");
    await triggerSyncAndReload();
    notifySaved(`Saved profile "${clean}"`);
  };

  const handleDeleteProfile = async (profile: GoalProfileRecord) => {
    if (confirmDeleteProfileId !== profile.id) {
      triggerHaptic(10);
      setConfirmDeleteProfileId(profile.id);
      if (confirmDeleteProfileTimerRef.current) clearTimeout(confirmDeleteProfileTimerRef.current);
      confirmDeleteProfileTimerRef.current = setTimeout(() => {
        setConfirmDeleteProfileId((prev) => (prev === profile.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmDeleteProfileTimerRef.current) clearTimeout(confirmDeleteProfileTimerRef.current);
    setConfirmDeleteProfileId(null);
    triggerHaptic(10);
    await deleteGoalProfileLocal(profile);
    if (selectedProfileId === profile.id) setSelectedProfileId(null);
    await triggerSyncAndReload();
    notifySaved(`Deleted "${profile.name}"`);
  };

  const openNewGoalForm = (prefillFromPlanner = false) => {
    triggerHaptic(10);
    setEditingGoal(null);
    setGoalTitle("");
    setGoalTargetAmt(prefillFromPlanner ? plannerTarget : 1000000);
    setGoalCurrentVal(0);
    setGoalYears(prefillFromPlanner ? plannerYears : 5);
    setGoalActiveInvest(true);
    setGoalMonthlySip(prefillFromPlanner ? Math.round(plannerResult.requiredMonthlySip) : 15000);
    setGoalStep(1);
    setShowGoalForm(true);
  };

  const openEditGoalForm = (goal: GoalRecord) => {
    triggerHaptic(10);
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalTargetAmt(goal.target_amount);
    setGoalCurrentVal(goal.current_value);
    setGoalYears(goal.target_years);
    setGoalActiveInvest(Boolean(goal.is_actively_investing));
    setGoalMonthlySip(goal.monthly_sip);
    setGoalStep(1);
    setShowGoalForm(true);
  };

  const handleSaveGoal = async () => {
    if (!selectedProfileId) return;
    const cleanTitle = goalTitle.trim();
    if (!cleanTitle) return;

    const record: GoalRecord = editingGoal
      ? {
          ...editingGoal,
          title: cleanTitle,
          target_amount: Math.max(0, goalTargetAmt),
          current_value: Math.max(0, goalCurrentVal),
          target_years: Math.max(1, Math.round(goalYears)),
          is_actively_investing: goalActiveInvest,
          monthly_sip: goalActiveInvest ? Math.max(0, goalMonthlySip) : 0,
          updated_at: nowUtcIso(),
        }
      : {
          id: `goal-${cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "item"}-${Date.now().toString(36)}`,
          profile_id: selectedProfileId,
          row_order: profileGoals.length,
          title: cleanTitle,
          target_amount: Math.max(0, goalTargetAmt),
          current_value: Math.max(0, goalCurrentVal),
          target_years: Math.max(1, Math.round(goalYears)),
          is_actively_investing: goalActiveInvest,
          monthly_sip: goalActiveInvest ? Math.max(0, goalMonthlySip) : 0,
          value_logs: "[]",
          updated_at: nowUtcIso(),
          is_deleted: 0,
        };

    await saveGoalLocal(record);
    triggerHaptic(10);
    closeGoalForm();
    setEditingGoal(null);
    await triggerSyncAndReload();
    notifySaved(`Saved "${cleanTitle}"`);
  };

  const handleGoalWizardSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (goalStep === 1) {
      if (!goalTitle.trim()) return;
      triggerHaptic(10);
      setGoalStep(2);
      return;
    }
    await handleSaveGoal();
  };

  const handleDeleteGoal = async (goal: GoalRecord) => {
    if (confirmDeleteGoalId !== goal.id) {
      triggerHaptic(10);
      setConfirmDeleteGoalId(goal.id);
      if (confirmDeleteGoalTimerRef.current) clearTimeout(confirmDeleteGoalTimerRef.current);
      confirmDeleteGoalTimerRef.current = setTimeout(() => {
        setConfirmDeleteGoalId((prev) => (prev === goal.id ? null : prev));
      }, 4000);
      return;
    }
    if (confirmDeleteGoalTimerRef.current) clearTimeout(confirmDeleteGoalTimerRef.current);
    setConfirmDeleteGoalId(null);
    triggerHaptic(10);
    await deleteGoalLocal(goal);
    await triggerSyncAndReload();
    notifySaved(`Removed "${goal.title}"`);
  };

  const openCheckinSheet = (goal: GoalRecord) => {
    triggerHaptic(10);
    setCheckinGoalId(goal.id);
    setCheckinValueDraft(String(goal.current_value));
    setCheckinYearDraft(String(new Date().getFullYear()));
  };

  const handleLogYearlyCheckin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkinGoal) return;
    const newVal = parsePositive(checkinValueDraft);
    const ts = nowUtcIso();
    const existingLogs = parseValueLogs(checkinGoal.value_logs);
    const nextLogs: GoalValueLogItem[] = [
      {
        yearLabel: checkinYearDraft.trim() || String(new Date().getFullYear()),
        value: newVal,
        updatedAt: ts,
      },
      ...existingLogs,
    ];
    await saveGoalLocal({
      ...checkinGoal,
      current_value: newVal,
      value_logs: JSON.stringify(nextLogs),
    });
    triggerHaptic(10);
    setCheckinGoalId(null);
    await triggerSyncAndReload();
    notifySaved(`Updated ${checkinGoal.title} value`);
  };

  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.16, ease: "easeOut" as const },
      };

  const confirmingActiveProfileDel = activeProfile
    ? confirmDeleteProfileId === activeProfile.id
    : false;

  return (
    <div className="space-y-5 w-full max-w-full min-w-0">
      {/* Top Segmented Switcher: Goal Tracker | Quick Calculator */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          role="tablist"
          aria-label="Goals view"
          className="grid grid-cols-2 gap-1 rounded-2xl bg-[#16161A] border border-white/[0.08] p-1 w-full sm:w-fit"
        >
          {(
            [
              { id: "tracker", label: "Goal Tracker" },
              { id: "calculator", label: "Quick Calculator" },
            ] as const
          ).map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  triggerHaptic(10);
                  setSubTab(tab.id);
                }}
                className={`relative min-h-[40px] cursor-pointer rounded-xl px-4 text-xs font-semibold whitespace-nowrap transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400/60 ${
                  active ? "text-black" : "text-zinc-400 hover:text-white"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="goal-subtab-pill"
                    transition={
                      prefersReducedMotion
                        ? { duration: 0 }
                        : { type: "spring", stiffness: 420, damping: 32 }
                    }
                    className="absolute inset-0 rounded-xl bg-emerald-500 liquid-glass-pill"
                  />
                )}
                <span className="relative z-10">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {toast && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-3 py-1.5 text-[11px] font-semibold text-emerald-300">
            <Check className="h-3.5 w-3.5" /> {toast}
          </span>
        )}
      </div>

      {subTab === "tracker" ? (
        <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
          {/* Header Row */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                <Target className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>Goal Profiles</span>
                <HelpTip text="Organize long-term goals into profiles (Personal, Retirement, Future Events), track monthly SIPs, and log yearly check-in values offline." />
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Synced offline-first via IndexedDB + SQLite
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setEditingProfile(null);
                  setProfileNameDraft("");
                  setShowProfileForm(true);
                }}
                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold text-zinc-200 transition"
              >
                <FolderPlus className="h-3.5 w-3.5 text-amber-400" />
                <span>New Profile</span>
              </button>
              {activeProfile && (
                <button
                  type="button"
                  onClick={() => openNewGoalForm(false)}
                  className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-1.5 text-xs font-bold text-black transition"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add Goal</span>
                </button>
              )}
            </div>
          </div>

          {/* Calm Horizontal Profile Selector Strip (single tap target per pill) */}
          {profiles.length > 0 && (
            <div
              className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
              role="tablist"
              aria-label="Goal Profiles"
            >
              {profiles.map((p) => {
                const active = p.id === selectedProfileId;
                const count = goals.filter((g) => g.profile_id === p.id).length;
                return (
                  <button
                    key={p.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      triggerHaptic(10);
                      setSelectedProfileId(p.id);
                    }}
                    className={`cursor-pointer shrink-0 min-h-[40px] whitespace-nowrap rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                        : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:border-white/20"
                    }`}
                  >
                    {p.name}{" "}
                    <span className="font-mono tabular-nums text-[11px] text-zinc-500">
                      ({count})
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Active Profile Summary Card with Rename & 2-Tap Delete */}
          {activeProfile && (
            <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="text-sm font-bold text-white truncate">{activeProfile.name}</div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                    {profileGoals.length} goal{profileGoals.length === 1 ? "" : "s"} ·{" "}
                    {profileSummary.pct.toFixed(1)}% funded
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    aria-label={`Rename ${activeProfile.name}`}
                    onClick={() => {
                      triggerHaptic(10);
                      setEditingProfile(activeProfile);
                      setProfileNameDraft(activeProfile.name);
                      setShowProfileForm(true);
                    }}
                    className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.09] px-3 text-xs font-semibold text-zinc-200 transition"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    <span>Rename</span>
                  </button>
                  <button
                    type="button"
                    aria-label={
                      confirmingActiveProfileDel
                        ? `Confirm delete ${activeProfile.name}`
                        : `Delete ${activeProfile.name}`
                    }
                    onClick={() => void handleDeleteProfile(activeProfile)}
                    className={`cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center gap-1 rounded-xl border px-3 text-xs font-semibold transition ${
                      confirmingActiveProfileDel
                        ? "bg-rose-500/20 border-rose-500/40 text-rose-300"
                        : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:bg-rose-500/15 hover:text-rose-300"
                    }`}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmingActiveProfileDel && <span>Confirm</span>}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-[11px] text-zinc-500">Target</div>
                  <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                    {formatIndianCompact(profileSummary.totalTarget)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-[11px] text-zinc-500">Saved</div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                    {formatIndianCompact(profileSummary.totalCurrent)}
                  </div>
                </div>
                <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-[11px] text-zinc-500">Progress</div>
                  <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                    {profileSummary.pct.toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-xl bg-[#16161A] border border-white/[0.06] p-3">
                  <div className="text-[11px] text-zinc-500">Active SIP</div>
                  <div className="text-base font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                    {formatINR(profileSummary.activeSips)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Goals List */}
          {!activeProfile ? (
            <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              Create a Goal Profile above to start tracking your financial milestones.
            </div>
          ) : profileGoals.length === 0 ? (
            <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
              No goals in <strong className="text-white">{activeProfile.name}</strong> yet. Tap{" "}
              <strong className="text-emerald-400">Add Goal</strong> to create one.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {profileGoals.map((goal) => {
                const progressPct =
                  goal.target_amount > 0
                    ? Math.min(100, (goal.current_value / goal.target_amount) * 100)
                    : 0;
                const gap = Math.max(0, goal.target_amount - goal.current_value);
                const suggestedSip = calculateGoalPlanner({
                  targetAmount: gap,
                  years: goal.target_years,
                  expectedAnnualReturn: 12,
                }).requiredMonthlySip;
                const logs = parseValueLogs(goal.value_logs);
                const confirmingGoalDel = confirmDeleteGoalId === goal.id;

                return (
                  <div
                    key={goal.id}
                    className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3 flex flex-col justify-between"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-white truncate">{goal.title}</h3>
                          <div className="flex flex-wrap items-center gap-2 mt-1">
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums border ${
                                goal.is_actively_investing
                                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                                  : "bg-zinc-500/15 border-zinc-500/30 text-zinc-400"
                              }`}
                            >
                              {goal.is_actively_investing
                                ? `SIP ${formatINR(goal.monthly_sip)}/mo`
                                : "Paused / Lump"}
                            </span>
                            <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
                              {goal.target_years} yr{goal.target_years === 1 ? "" : "s"} · Gap{" "}
                              <span className="text-amber-400">{formatIndianCompact(gap)}</span>
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            aria-label={`Edit ${goal.title}`}
                            onClick={() => openEditGoalForm(goal)}
                            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            aria-label={
                              confirmingGoalDel
                                ? `Confirm delete ${goal.title}`
                                : `Delete ${goal.title}`
                            }
                            onClick={() => void handleDeleteGoal(goal)}
                            className={`cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition ${
                              confirmingGoalDel
                                ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 px-2"
                                : "hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400"
                            }`}
                          >
                            {confirmingGoalDel ? (
                              <span className="text-[11px] font-bold">Confirm</span>
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                          <span className="text-emerald-400 font-bold">
                            {formatIndianCompact(goal.current_value)}
                          </span>
                          <span className="text-zinc-400">
                            {progressPct.toFixed(1)}% of {formatIndianCompact(goal.target_amount)}
                          </span>
                        </div>
                        <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all duration-300"
                            style={{ width: `${progressPct}%` }}
                          />
                        </div>
                        {gap > 0 && (
                          <div className="text-[11px] text-zinc-500 tabular-nums">
                            Est. SIP for gap (@12%):{" "}
                            <span className="font-mono text-zinc-300">
                              {formatINR(suggestedSip)}/mo
                            </span>
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Calm Check-In / History Sheet Trigger */}
                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => openCheckinSheet(goal)}
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 text-[11px] font-semibold text-emerald-300 transition"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        <span>Yearly Update</span>
                      </button>

                      {logs.length > 0 && (
                        <button
                          type="button"
                          onClick={() => openCheckinSheet(goal)}
                          className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 px-2 text-[11px] font-mono tabular-nums text-zinc-400 hover:text-zinc-200 transition"
                        >
                          <History className="h-3.5 w-3.5" />
                          <span>
                            {logs.length} log{logs.length === 1 ? "" : "s"}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        /* Quick Goal Target Calculator (Separate Calm Sub-View) */
        <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white flex items-center gap-2">
                Quick Goal Target Calculator
                <HelpTip text="Calculate the exact Monthly SIP or Lumpsum needed today for a new target, then save it straight into your active profile." />
              </h2>
              <p className="text-xs text-zinc-400 mt-0.5">
                Reverse-calculate required Monthly SIP &amp; Lumpsum Today
              </p>
            </div>
            {activeProfile && (
              <button
                type="button"
                onClick={() => openNewGoalForm(true)}
                className="cursor-pointer self-start sm:self-auto min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-3.5 text-xs font-semibold text-emerald-300"
              >
                <Plus className="h-3.5 w-3.5" />
                Save to {activeProfile.name}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="gp-target" className="text-[11px] text-zinc-400">
                Target Corpus (₹)
              </label>
              <input
                id="gp-target"
                type="number"
                min={0}
                step={50000}
                value={plannerTarget || ""}
                onChange={(e) => setPlannerTarget(parsePositive(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="gp-years" className="text-[11px] text-zinc-400">
                Years to Goal
              </label>
              <input
                id="gp-years"
                type="number"
                min={1}
                max={50}
                value={plannerYears || ""}
                onChange={(e) =>
                  setPlannerYears(Math.max(1, Math.round(parsePositive(e.target.value))))
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
            <div className="space-y-1">
              <label htmlFor="gp-return" className="text-[11px] text-zinc-400">
                Expected Return (% p.a.)
              </label>
              <input
                id="gp-return"
                type="number"
                min={0}
                max={40}
                step={0.5}
                value={plannerReturn}
                onChange={(e) => setPlannerReturn(Math.min(40, parsePositive(e.target.value)))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-emerald-300/80">Required Monthly SIP</div>
                <div className="text-xl font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                  {formatINR(plannerResult.requiredMonthlySip)}
                </div>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                Invested: {formatIndianCompact(plannerResult.totalSipInvested)}
              </span>
            </div>
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[11px] text-amber-400">Required Lumpsum Today</div>
                <div className="text-xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                  {formatIndianCompact(plannerResult.requiredLumpsum)}
                </div>
              </div>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                {formatINR(plannerResult.requiredLumpsum)}
              </span>
            </div>
          </div>
        </div>
      )}

      {/* Create / Rename Profile BottomSheet */}
      <BottomSheet
        open={showProfileForm}
        onClose={() => setShowProfileForm(false)}
        onSubmit={handleSaveProfile}
        ariaLabel={editingProfile ? "Rename Goal Profile" : "Create Goal Profile"}
        maxWidthClass="max-w-md"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-white">
            {editingProfile ? "Rename Goal Profile" : "New Goal Profile"}
          </h3>
          <button
            type="button"
            aria-label="Close profile form"
            onClick={() => setShowProfileForm(false)}
            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-1">
          <label htmlFor="gp-profile-name" className="text-[11px] text-zinc-400 font-medium">
            Profile Name
          </label>
          <input
            id="gp-profile-name"
            required
            value={profileNameDraft}
            onChange={(e) => setProfileNameDraft(e.target.value)}
            placeholder="e.g., Family, Kids Education"
            className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
          />
        </div>

        <div className="flex items-center gap-2 pt-2 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={() => setShowProfileForm(false)}
            className="cursor-pointer min-h-[44px] flex-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 text-xs font-semibold text-zinc-200"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="cursor-pointer min-h-[44px] flex-[2] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 text-xs font-bold text-black"
          >
            {editingProfile ? "Rename" : "Create Profile"}
          </button>
        </div>
      </BottomSheet>

      {/* Duolingo 2-Step Goal Setup Wizard BottomSheet */}
      <BottomSheet
        open={showGoalForm && Boolean(activeProfile)}
        onClose={closeGoalForm}
        onSubmit={handleGoalWizardSubmit}
        ariaLabel={editingGoal ? `Edit Goal — ${editingGoal.title}` : "New Goal"}
        maxWidthClass="max-w-lg"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <span className="text-[11px] font-mono tabular-nums font-semibold uppercase tracking-wider text-amber-400">
                Step {goalStep} of 2 · {goalStep === 1 ? "Goal Target" : "Starting Position"}
              </span>
              <h3 className="text-base font-bold text-white truncate mt-0.5">
                {editingGoal
                  ? `Edit — ${editingGoal.title}`
                  : activeProfile
                  ? `New Goal in ${activeProfile.name}`
                  : "New Goal"}
              </h3>
            </div>
            <button
              type="button"
              onClick={closeGoalForm}
              aria-label="Close goal form"
              className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-2 gap-1.5" aria-hidden="true">
            {[1, 2].map((idx) => (
              <div key={idx} className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    idx <= goalStep ? "w-full bg-emerald-500" : "w-0"
                  }`}
                />
              </div>
            ))}
          </div>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          {goalStep === 1 ? (
            <motion.div key="goal-step-1" {...stepMotion} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="gf-title" className="text-[11px] text-zinc-400 font-medium">
                  Goal Title
                </label>
                <input
                  id="gf-title"
                  required
                  value={goalTitle}
                  onChange={(e) => setGoalTitle(e.target.value)}
                  placeholder="e.g., Home Downpayment"
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label htmlFor="gf-target" className="text-[11px] text-zinc-400 font-medium">
                    Target Amount (₹)
                  </label>
                  <input
                    id="gf-target"
                    type="number"
                    min={1}
                    value={goalTargetAmt || ""}
                    onChange={(e) => setGoalTargetAmt(parsePositive(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
                <div className="space-y-1">
                  <label htmlFor="gf-years" className="text-[11px] text-zinc-400 font-medium">
                    Target Years
                  </label>
                  <input
                    id="gf-years"
                    type="number"
                    min={1}
                    max={50}
                    value={goalYears || ""}
                    onChange={(e) =>
                      setGoalYears(Math.max(1, Math.round(parsePositive(e.target.value))))
                    }
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              </div>
            </motion.div>
          ) : (
            <motion.div key="goal-step-2" {...stepMotion} className="space-y-3.5">
              <div className="space-y-1">
                <label htmlFor="gf-current" className="text-[11px] text-zinc-400 font-medium">
                  Current Saved Value (₹)
                </label>
                <input
                  id="gf-current"
                  type="number"
                  min={0}
                  value={goalCurrentVal || ""}
                  onChange={(e) => setGoalCurrentVal(parsePositive(e.target.value))}
                  className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                />
              </div>

              <label className="min-h-[44px] flex items-center gap-2.5 rounded-xl bg-[#0D0D0F] border border-white/10 px-3.5 text-xs font-semibold text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={goalActiveInvest}
                  onChange={(e) => setGoalActiveInvest(e.target.checked)}
                  className="rounded accent-emerald-500 h-4 w-4"
                />
                <span>Actively investing monthly toward this goal</span>
              </label>

              {goalActiveInvest && (
                <div className="space-y-1">
                  <label htmlFor="gf-sip" className="text-[11px] text-zinc-400 font-medium">
                    Monthly SIP (₹)
                  </label>
                  <input
                    id="gf-sip"
                    type="number"
                    min={0}
                    step={500}
                    value={goalMonthlySip || ""}
                    onChange={(e) => setGoalMonthlySip(parsePositive(e.target.value))}
                    className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
                  />
                </div>
              )}

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3 text-xs text-zinc-300 space-y-0.5 tabular-nums">
                <div className="font-semibold text-white">{goalTitle || "New Goal"}</div>
                <div className="text-zinc-400 font-mono">
                  Target {formatIndianCompact(goalTargetAmt)} in {goalYears} yr
                  {goalYears === 1 ? "" : "s"}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        <div className="flex items-center gap-2 pt-3 border-t border-white/[0.07]">
          <button
            type="button"
            onClick={goalStep === 1 ? closeGoalForm : () => setGoalStep(1)}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 flex-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 text-xs font-semibold text-zinc-200"
          >
            {goalStep === 2 && <ArrowLeft className="h-3.5 w-3.5" />}
            <span>{goalStep === 1 ? "Cancel" : "Back"}</span>
          </button>
          <button
            type="submit"
            disabled={goalStep === 1 && !goalTitle.trim()}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 flex-[2] rounded-xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 px-4 text-xs font-bold text-black"
          >
            {goalStep === 1 ? (
              <>
                <span>Next</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                <Check className="h-3.5 w-3.5" />
                <span>Save Goal</span>
              </>
            )}
          </button>
        </div>
      </BottomSheet>

      {/* Annual Check-In & History BottomSheet */}
      <BottomSheet
        open={Boolean(checkinGoal)}
        onClose={() => setCheckinGoalId(null)}
        onSubmit={handleLogYearlyCheckin}
        ariaLabel={checkinGoal ? `Yearly Check-In — ${checkinGoal.title}` : "Yearly Check-In"}
        maxWidthClass="max-w-md"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
              Yearly Value Update
            </span>
            <h3 className="text-base font-bold text-white truncate mt-0.5">
              {checkinGoal?.title}
            </h3>
            {checkinGoal && (
              <p className="text-xs font-mono tabular-nums text-zinc-400">
                Current: {formatINR(checkinGoal.current_value)} /{" "}
                {formatIndianCompact(checkinGoal.target_amount)}
              </p>
            )}
          </div>
          <button
            type="button"
            aria-label="Close check-in sheet"
            onClick={() => setCheckinGoalId(null)}
            className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <div className="space-y-1">
            <label htmlFor="gc-year" className="text-[11px] text-zinc-400">
              Year
            </label>
            <input
              id="gc-year"
              type="text"
              value={checkinYearDraft}
              onChange={(e) => setCheckinYearDraft(e.target.value)}
              placeholder="2026"
              className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>
          <div className="col-span-2 space-y-1">
            <label htmlFor="gc-val" className="text-[11px] text-zinc-400">
              Updated Balance (₹)
            </label>
            <input
              id="gc-val"
              type="number"
              min={0}
              step={5000}
              value={checkinValueDraft}
              onChange={(e) => setCheckinValueDraft(e.target.value)}
              placeholder="New value"
              className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setCheckinGoalId(null)}
            className="cursor-pointer min-h-[44px] flex-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] px-4 text-xs font-semibold text-zinc-200"
          >
            Close
          </button>
          <button
            type="submit"
            className="cursor-pointer min-h-[44px] flex-[2] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 text-xs font-bold text-black"
          >
            Log Check-In
          </button>
        </div>

        {checkinLogs.length > 0 && (
          <div className="space-y-2 pt-3 border-t border-white/[0.07]">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" />
              <span>Check-In History ({checkinLogs.length})</span>
            </div>
            <div className="space-y-1.5 max-h-40 overflow-y-auto rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3 font-mono tabular-nums text-xs">
              {checkinLogs.map((entry, idx) => (
                <div
                  key={`${entry.updatedAt}-${idx}`}
                  className="flex items-center justify-between text-zinc-300"
                >
                  <span className="text-zinc-400">{entry.yearLabel}</span>
                  <span className="text-emerald-300 font-semibold">{formatINR(entry.value)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
}
