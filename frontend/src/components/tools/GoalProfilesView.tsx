"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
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

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function GoalProfilesView() {
  const [profiles, setProfiles] = useState<GoalProfileRecord[]>([]);
  const [goals, setGoals] = useState<GoalRecord[]>([]);
  const [selectedProfileId, setSelectedProfileId] = useState<string | null>(null);

  // Profile CRUD state
  const [showProfileForm, setShowProfileForm] = useState(false);
  const [editingProfile, setEditingProfile] = useState<GoalProfileRecord | null>(null);
  const [profileNameDraft, setProfileNameDraft] = useState("");

  // Goal CRUD state
  const [showGoalForm, setShowGoalForm] = useState(false);
  const [editingGoal, setEditingGoal] = useState<GoalRecord | null>(null);
  const [goalTitle, setGoalTitle] = useState("");
  const [goalTargetAmt, setGoalTargetAmt] = useState(1000000);
  const [goalCurrentVal, setGoalCurrentVal] = useState(100000);
  const [goalYears, setGoalYears] = useState(5);
  const [goalActiveInvest, setGoalActiveInvest] = useState(true);
  const [goalMonthlySip, setGoalMonthlySip] = useState(12000);

  // Quick Yearly Value Update check-in state per goal
  const [checkinGoalId, setCheckinGoalId] = useState<string | null>(null);
  const [checkinValueDraft, setCheckinValueDraft] = useState("");
  const [checkinYearDraft, setCheckinYearDraft] = useState(String(new Date().getFullYear()));
  const [expandedLogs, setExpandedLogs] = useState<Record<string, boolean>>({});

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

  useBackLayer(showProfileForm, () => setShowProfileForm(false), "goal-profile-form", 20);
  useBackLayer(
    showGoalForm && Boolean(selectedProfileId),
    () => setShowGoalForm(false),
    "goal-form-sheet",
    22
  );
  useBackLayer(checkinGoalId !== null, () => setCheckinGoalId(null), "goal-checkin-inline", 25);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === selectedProfileId) ?? null,
    [profiles, selectedProfileId]
  );

  const profileGoals = useMemo(
    () => goals.filter((g) => g.profile_id === selectedProfileId),
    [goals, selectedProfileId]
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
    setEditingGoal(null);
    setGoalTitle("");
    setGoalTargetAmt(prefillFromPlanner ? plannerTarget : 1000000);
    setGoalCurrentVal(0);
    setGoalYears(prefillFromPlanner ? plannerYears : 5);
    setGoalActiveInvest(true);
    setGoalMonthlySip(prefillFromPlanner ? Math.round(plannerResult.requiredMonthlySip) : 15000);
    setShowGoalForm(true);
  };

  const openEditGoalForm = (goal: GoalRecord) => {
    setEditingGoal(goal);
    setGoalTitle(goal.title);
    setGoalTargetAmt(goal.target_amount);
    setGoalCurrentVal(goal.current_value);
    setGoalYears(goal.target_years);
    setGoalActiveInvest(Boolean(goal.is_actively_investing));
    setGoalMonthlySip(goal.monthly_sip);
    setShowGoalForm(true);
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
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
    setShowGoalForm(false);
    setEditingGoal(null);
    await triggerSyncAndReload();
    notifySaved(`Saved "${cleanTitle}"`);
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

  const handleLogYearlyCheckin = async (goal: GoalRecord) => {
    const newVal = parsePositive(checkinValueDraft);
    const ts = nowUtcIso();
    const existingLogs = parseValueLogs(goal.value_logs);
    const nextLogs: GoalValueLogItem[] = [
      {
        yearLabel: checkinYearDraft.trim() || String(new Date().getFullYear()),
        value: newVal,
        updatedAt: ts,
      },
      ...existingLogs,
    ];
    await saveGoalLocal({
      ...goal,
      current_value: newVal,
      value_logs: JSON.stringify(nextLogs),
    });
    triggerHaptic(10);
    setCheckinGoalId(null);
    await triggerSyncAndReload();
    notifySaved(`Updated ${goal.title} value`);
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Goal Profiles Bar + Summary */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Target className="h-4 w-4 text-emerald-400" />
              <span>Goal Profiles &amp; Multi-Goal Tracker</span>
              <HelpTip text="Organize long-term goals into profiles (Personal, Retirement, Future Events), track monthly SIPs, and log yearly check-in values offline." />
            </h2>
            <p className="text-xs text-zinc-400 mt-0.5">
              Starter profiles are editable &amp; deletable · Synced via IndexedDB + SQLite
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {toast && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                <Check className="h-3 w-3" /> {toast}
              </span>
            )}
            <button
              type="button"
              onClick={() => {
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

        {/* Profile Selector Pills */}
        <div className="flex flex-wrap gap-2">
          {profiles.map((p) => {
            const active = p.id === selectedProfileId;
            const count = goals.filter((g) => g.profile_id === p.id).length;
            const confirmingDel = confirmDeleteProfileId === p.id;
            return (
              <div
                key={p.id}
                className={`inline-flex items-center gap-1 rounded-xl border pl-3 pr-1 py-0.5 text-xs transition ${
                  active
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                    : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:border-white/20"
                }`}
              >
                <button
                  type="button"
                  onClick={() => setSelectedProfileId(p.id)}
                  className="cursor-pointer min-h-[40px] font-semibold pr-1"
                >
                  {p.name} <span className="font-mono tabular-nums text-[11px] text-zinc-500">({count})</span>
                </button>
                <button
                  type="button"
                  aria-label={`Rename ${p.name}`}
                  onClick={() => {
                    setEditingProfile(p);
                    setProfileNameDraft(p.name);
                    setShowProfileForm(true);
                  }}
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 text-zinc-400 hover:text-white transition"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  aria-label={confirmingDel ? `Confirm delete ${p.name}` : `Delete ${p.name}`}
                  onClick={() => void handleDeleteProfile(p)}
                  className={`cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition ${
                    confirmingDel
                      ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 px-2"
                      : "hover:bg-rose-500/20 text-zinc-400 hover:text-rose-400"
                  }`}
                >
                  {confirmingDel ? (
                    <span className="text-[10px] font-bold">Confirm</span>
                  ) : (
                    <Trash2 className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            );
          })}
        </div>

        {/* Create/Rename Profile Form */}
        {showProfileForm && (
          <form
            onSubmit={handleSaveProfile}
            className="flex flex-wrap items-center gap-2 rounded-xl bg-[#0D0D0F] border border-emerald-500/30 p-3"
          >
            <input
              required
              value={profileNameDraft}
              onChange={(e) => setProfileNameDraft(e.target.value)}
              placeholder="Profile name (e.g., Family, Kids Education)"
              className="flex-1 min-w-[200px] rounded-lg bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="cursor-pointer min-h-[40px] rounded-lg bg-emerald-500 px-3.5 py-2 text-xs font-bold text-black"
            >
              {editingProfile ? "Rename" : "Create"}
            </button>
            <button
              type="button"
              onClick={() => setShowProfileForm(false)}
              className="cursor-pointer min-h-[40px] rounded-lg bg-white/10 px-3 py-2 text-xs text-zinc-300"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Active Profile Summary Metrics */}
        {activeProfile && (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Profile Target</div>
              <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                {formatIndianCompact(profileSummary.totalTarget)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Saved So Far</div>
              <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                {formatIndianCompact(profileSummary.totalCurrent)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Overall Progress</div>
              <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-0.5">
                {profileSummary.pct.toFixed(1)}%
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3">
              <div className="text-[11px] text-zinc-500">Active Monthly SIP</div>
              <div className="text-base font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                {formatINR(profileSummary.activeSips)}
              </div>
            </div>
          </div>
        )}

        {/* Goal Form (BottomSheet so adding/editing from the planner opens in-place) */}
        <BottomSheet
          open={showGoalForm && Boolean(activeProfile)}
          onClose={() => setShowGoalForm(false)}
          onSubmit={handleSaveGoal}
          ariaLabel={editingGoal ? `Edit Goal — ${editingGoal.title}` : "New Goal"}
          maxWidthClass="max-w-xl"
          panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm sm:text-base font-bold text-white truncate">
              {editingGoal
                ? `Edit Goal — ${editingGoal.title}`
                : activeProfile
                ? `New Goal in ${activeProfile.name}`
                : "New Goal"}
            </h3>
            <button
              type="button"
              onClick={() => setShowGoalForm(false)}
              aria-label="Close goal form"
              className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300 hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400">Goal Title</label>
              <input
                required
                value={goalTitle}
                onChange={(e) => setGoalTitle(e.target.value)}
                placeholder="e.g., Home Downpayment"
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400">Target Amount (₹)</label>
              <input
                type="number"
                min={1}
                value={goalTargetAmt || ""}
                onChange={(e) => setGoalTargetAmt(parsePositive(e.target.value))}
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400">Current Value (₹)</label>
              <input
                type="number"
                min={0}
                value={goalCurrentVal || ""}
                onChange={(e) => setGoalCurrentVal(parsePositive(e.target.value))}
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400">Target Years</label>
              <input
                type="number"
                min={1}
                max={50}
                value={goalYears || ""}
                onChange={(e) => setGoalYears(Math.max(1, Math.round(parsePositive(e.target.value))))}
                className="w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex min-h-[40px] items-center gap-2 text-xs text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={goalActiveInvest}
                  onChange={(e) => setGoalActiveInvest(e.target.checked)}
                  className="rounded accent-emerald-500 h-4 w-4"
                />
                <span>Actively Investing</span>
              </label>
              {goalActiveInvest && (
                <div className="flex items-center gap-2">
                  <span className="text-[11px] text-zinc-400">Monthly SIP (₹):</span>
                  <input
                    type="number"
                    min={0}
                    step={500}
                    value={goalMonthlySip || ""}
                    onChange={(e) => setGoalMonthlySip(parsePositive(e.target.value))}
                    className="w-28 min-h-[40px] rounded-lg bg-[#0D0D0F] border border-white/10 px-2.5 py-1.5 text-xs font-mono tabular-nums text-white"
                  />
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2 pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={() => setShowGoalForm(false)}
              className="cursor-pointer min-h-[44px] flex-1 rounded-xl bg-white/10 hover:bg-white/15 px-4 py-2 text-xs font-semibold text-zinc-300"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="cursor-pointer min-h-[44px] flex-[2] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black"
            >
              Save Goal
            </button>
          </div>
        </BottomSheet>

        {/* Goals List inside Selected Profile */}
        {!activeProfile ? (
          <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
            Create a Goal Profile above to start tracking your financial milestones.
          </div>
        ) : profileGoals.length === 0 ? (
          <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
            No goals in <strong className="text-white">{activeProfile.name}</strong> yet. Click{" "}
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
              const isCheckinOpen = checkinGoalId === goal.id;
              const showLogs = Boolean(expandedLogs[goal.id]);
              const confirmingGoalDel = confirmDeleteGoalId === goal.id;

              return (
                <div
                  key={goal.id}
                  className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3 flex flex-col justify-between"
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm font-bold text-white truncate">{goal.title}</h3>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold tabular-nums border ${
                              goal.is_actively_investing
                                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                                : "bg-zinc-500/15 border-zinc-500/30 text-zinc-400"
                            }`}
                          >
                            {goal.is_actively_investing
                              ? `SIP ${formatINR(goal.monthly_sip)}/mo`
                              : "Paused / Lump"}
                          </span>
                        </div>
                        <p className="text-[11px] text-zinc-500 mt-0.5 font-mono tabular-nums">
                          Horizon: {goal.target_years} yr{goal.target_years === 1 ? "" : "s"} · Gap{" "}
                          <span className="text-amber-400">{formatIndianCompact(gap)}</span>
                        </p>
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
                          aria-label={confirmingGoalDel ? `Confirm delete ${goal.title}` : `Delete ${goal.title}`}
                          onClick={() => void handleDeleteGoal(goal)}
                          className={`cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg transition ${
                            confirmingGoalDel
                              ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 px-2"
                              : "hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400"
                          }`}
                        >
                          {confirmingGoalDel ? (
                            <span className="text-[10px] font-bold">Confirm</span>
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
                        <div className="text-[11px] text-zinc-500">
                          Est. SIP needed for remaining gap (@12%):{" "}
                          <span className="font-mono tabular-nums text-zinc-300">{formatINR(suggestedSip)}/mo</span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Quick Yearly Value Update Control */}
                  <div className="pt-2 border-t border-white/[0.06] space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          if (isCheckinOpen) {
                            setCheckinGoalId(null);
                          } else {
                            setCheckinGoalId(goal.id);
                            setCheckinValueDraft(String(goal.current_value));
                            setCheckinYearDraft(String(new Date().getFullYear()));
                          }
                        }}
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
                      >
                        <CalendarCheck className="h-3.5 w-3.5" />
                        <span>Yearly Value Update</span>
                        <HelpTip text="Log an annual check-in of your current saved corpus for this goal to update progress % and remaining gap." />
                      </button>

                      {logs.length > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogs((prev) => ({ ...prev, [goal.id]: !prev[goal.id] }))
                          }
                          className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 px-2 text-[11px] text-zinc-400 hover:text-zinc-200"
                        >
                          <History className="h-3 w-3" />
                          <span>{logs.length} check-in{logs.length === 1 ? "" : "s"}</span>
                        </button>
                      )}
                    </div>

                    {isCheckinOpen && (
                      <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#16161A] border border-emerald-500/25 p-2.5">
                        <input
                          type="text"
                          value={checkinYearDraft}
                          onChange={(e) => setCheckinYearDraft(e.target.value)}
                          placeholder="Year"
                          aria-label="Check-in year label"
                          className="w-16 min-h-[40px] rounded-lg bg-[#0D0D0F] border border-white/10 px-2 py-1.5 text-xs font-mono tabular-nums text-white"
                        />
                        <input
                          type="number"
                          min={0}
                          step={5000}
                          value={checkinValueDraft}
                          onChange={(e) => setCheckinValueDraft(e.target.value)}
                          placeholder="New value ₹"
                          aria-label="Check-in current value"
                          className="flex-1 min-w-[110px] min-h-[40px] rounded-lg bg-[#0D0D0F] border border-white/10 px-2.5 py-1.5 text-xs font-mono tabular-nums text-white"
                        />
                        <button
                          type="button"
                          onClick={() => handleLogYearlyCheckin(goal)}
                          className="cursor-pointer min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 px-3 py-1.5 text-xs font-bold text-black"
                        >
                          Log
                        </button>
                      </div>
                    )}

                    {showLogs && logs.length > 0 && (
                      <div className="space-y-1 max-h-28 overflow-y-auto text-[11px] font-mono tabular-nums bg-[#16161A] rounded-lg p-2">
                        {logs.map((entry, idx) => (
                          <div key={`${entry.updatedAt}-${idx}`} className="flex justify-between text-zinc-400">
                            <span>{entry.yearLabel}</span>
                            <span className="text-emerald-300">{formatINR(entry.value)}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Quick Goal Target Planner */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-white flex items-center gap-2">
              Quick Goal Target Calculator
              <HelpTip text="Calculate the exact Monthly SIP or Lumpsum needed today for a new target, then save it straight into your active profile." />
            </h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Reverse-calculate required Monthly SIP &amp; Lumpsum Today
            </p>
          </div>
          {activeProfile && (
            <button
              type="button"
              onClick={() => openNewGoalForm(true)}
              className="cursor-pointer self-start sm:self-auto min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-3 py-1.5 text-xs font-semibold text-emerald-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Save to {activeProfile.name}
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">Target Corpus (₹)</label>
            <input
              type="number"
              min={0}
              step={50000}
              value={plannerTarget || ""}
              onChange={(e) => setPlannerTarget(parsePositive(e.target.value))}
              className="w-full min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">Years to Goal</label>
            <input
              type="number"
              min={1}
              max={50}
              value={plannerYears || ""}
              onChange={(e) => setPlannerYears(Math.max(1, Math.round(parsePositive(e.target.value))))}
              className="w-full min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] text-zinc-400">Expected Return (% p.a.)</label>
            <input
              type="number"
              min={0}
              max={40}
              step={0.5}
              value={plannerReturn}
              onChange={(e) => setPlannerReturn(Math.min(40, parsePositive(e.target.value)))}
              className="w-full min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-emerald-300/80">Required Monthly SIP</div>
              <div className="text-xl font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                {formatINR(plannerResult.requiredMonthlySip)}
              </div>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
              Invested: {formatIndianCompact(plannerResult.totalSipInvested)}
            </span>
          </div>
          <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 flex items-center justify-between">
            <div>
              <div className="text-[11px] text-amber-400">Required Lumpsum Today</div>
              <div className="text-xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                {formatIndianCompact(plannerResult.requiredLumpsum)}
              </div>
            </div>
            <span className="text-[11px] font-mono tabular-nums text-zinc-400">
              {formatINR(plannerResult.requiredLumpsum)}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
