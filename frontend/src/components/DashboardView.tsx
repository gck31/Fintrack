"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useScroll, useSpring } from "framer-motion";
import { ChevronDown, Disc, List, Plus, Search, SlidersHorizontal, X } from "lucide-react";
import {
  db,
  deleteExpenseForMonthOnlyLocal,
  deleteExpenseFromMonthOnwardLocal,
  saveExpenseLocal,
  settleAndRolloverMonthLocal,
  toggleMonthlyArchiveLocal,
  toggleMonthlyPaidLocal,
  updateMonthlyAmountLocal,
  type ExpenseRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type PaymentModeRecord,
  type RolloverItemOverride,
  type TagColorRecord,
} from "@/lib/db";
import { buildTagColorMap } from "@/lib/colors";
import {
  computeDynamicModesForMonth,
  getEffectiveMonthExpenses,
  getSortedMonthLabels,
  getStoredActiveMonth,
  setStoredActiveMonth,
  syncPaymentModesForMonthInDexie,
  type EffectiveMonthExpense,
} from "@/lib/finance";
import {
  ACTIVE_TIER_META,
  formatINR,
  getCategoryColor,
  getNextMonthLabel,
  monthToSortOrder,
} from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import type { CategorySlice } from "./CategoryChart";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, SectionGuide, useSectionGuide } from "./HelpUI";
import { SkeletonBlock } from "./FinTrackSkeleton";
import { LiquidPourOverlay } from "./LiquidPourOverlay";
import { useZeroTransitionSheen } from "./OdometerNumber";
import {
  RotaryCategoryDialer,
  getShortCategoryLabel,
  type RotaryCategorySlot,
} from "./RotaryCategoryDialer";
import { TagColorModal } from "./TagColorModal";
import { AddExpenseSheet } from "./dashboard/AddExpenseSheet";
import { DeleteExpenseSheet } from "./dashboard/DeleteExpenseSheet";
import { DesktopExpenseLedger } from "./dashboard/DesktopExpenseLedger";
import { ExpenseHeroCard } from "./dashboard/ExpenseHeroCard";
import { ExpenseRow } from "./dashboard/ExpenseRow";
import { FiltersSheet } from "./dashboard/FiltersSheet";
import { InsightsSheet } from "./dashboard/InsightsSheet";
import { MobileExpenseActionSheet } from "./dashboard/MobileExpenseActionSheet";
import { SettleRolloverSheet } from "./dashboard/SettleRolloverSheet";
import {
  CategoryProgressTrack,
  DEFAULT_CATEGORIES,
  triggerHaptic,
} from "./dashboard/dashboardConstants";

export function DashboardView() {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [monthsMeta, setMonthsMeta] = useState<MonthMetaRecord[]>([]);
  const [paymentModes, setPaymentModes] = useState<PaymentModeRecord[]>([]);
  const [tagColors, setTagColors] = useState<TagColorRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(getStoredActiveMonth);
  const [tierFilter, setTierFilter] = useState<number | "all">("all");
  const [modeFilter, setModeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending" | "archived">("all");
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  // Modals & Inline Edit states
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showTagColorsModal, setShowTagColorsModal] = useState(false);
  const [showInsightsModal, setShowInsightsModal] = useState(false);
  const [showFiltersModal, setShowFiltersModal] = useState(false);
  const [mobileViewMode, setMobileViewMode] = useState<"dialer" | "list">("dialer");
  const [dialerCategory, setDialerCategory] = useState<string>("All");
  const [settling, setSettling] = useState(false);
  const [editingAmountId, setEditingAmountId] = useState<string | null>(null);
  const [editingAmountVal, setEditingAmountVal] = useState("");
  const [deleteTarget, setDeleteTarget] = useState<EffectiveMonthExpense | null>(null);
  const [actionTarget, setActionTarget] = useState<EffectiveMonthExpense | null>(null);
  const [actionAmountDraft, setActionAmountDraft] = useState("");
  const [rolloverDrafts, setRolloverDrafts] = useState<Record<string, RolloverItemOverride>>({});
  const lastProgressTapRef = useRef(0);
  const expenseLedgerRef = useRef<HTMLDivElement | null>(null);
  const viewHydratedRef = useRef(false);
  const guide = useSectionGuide("dashboard");

  // Hydration-safe session persistence for mobileViewMode & dialerCategory
  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = window.sessionStorage.getItem("fintrack_expenses_view_v1");
      if (raw) {
        const parsed = JSON.parse(raw) as {
          mobileViewMode?: unknown;
          dialerCategory?: unknown;
        };
        if (parsed.mobileViewMode === "dialer" || parsed.mobileViewMode === "list") {
          setMobileViewMode(parsed.mobileViewMode);
        }
        if (typeof parsed.dialerCategory === "string" && parsed.dialerCategory.trim()) {
          setDialerCategory(parsed.dialerCategory);
        }
      }
    } catch {
      // Ignore sessionStorage errors
    }
    viewHydratedRef.current = true;
  }, []);

  useEffect(() => {
    if (!viewHydratedRef.current || typeof window === "undefined") return;
    try {
      window.sessionStorage.setItem(
        "fintrack_expenses_view_v1",
        JSON.stringify({ mobileViewMode, dialerCategory })
      );
    } catch {
      // Ignore sessionStorage errors
    }
  }, [mobileViewMode, dialerCategory]);

  const { scrollYProgress: expenseScrollProgress } = useScroll({
    target: expenseLedgerRef,
    offset: ["start 85%", "end 95%"],
  });
  const expensePourProgress = useSpring(expenseScrollProgress, {
    stiffness: 160,
    damping: 26,
    restDelta: 0.001,
  });

  const handleProgressTap = () => {
    const now = Date.now();
    if (now - lastProgressTapRef.current < 320) {
      lastProgressTapRef.current = 0;
      triggerHaptic(10);
      setShowInsightsModal(true);
    } else {
      lastProgressTapRef.current = now;
    }
  };

  const loadData = useCallback(async () => {
    const [exps, mrs, mMeta, modes, tColors] = await Promise.all([
      db.expenses.where("is_deleted").equals(0).sortBy("row_order"),
      db.monthly_records.toArray(),
      db.months_meta.where("is_deleted").equals(0).toArray(),
      db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
      db.tag_colors.where("is_deleted").equals(0).toArray(),
    ]);
    setExpenses(exps);
    setMonthlyRecords(mrs);
    setMonthsMeta(mMeta);
    setPaymentModes(modes);
    setTagColors(tColors);
    setLoading(false);
  }, []);

  const tagColorMap = useMemo(() => buildTagColorMap(tagColors), [tagColors]);

  useEffect(() => {
    loadData();
    const handler = () => loadData();
    const monthHandler = () => setSelectedMonth(getStoredActiveMonth());
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    window.addEventListener("fintrack:month-changed", monthHandler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
      window.removeEventListener("fintrack:month-changed", monthHandler);
    };
  }, [loadData]);

  // Fallback overlay dismissal (AddExpenseSheet, SettleRolloverSheet & TagColorModal register useBackLayer)
  useEffect(() => {
    const closeTopOverlay = (): boolean => {
      if (actionTarget) {
        setActionTarget(null);
        return true;
      }
      if (deleteTarget) {
        setDeleteTarget(null);
        return true;
      }
      if (showAddModal || showSettleModal || showTagColorsModal) {
        return false;
      }
      if (showFiltersModal) {
        setShowFiltersModal(false);
        return true;
      }
      if (showInsightsModal) {
        setShowInsightsModal(false);
        return true;
      }
      if (editingAmountId !== null) {
        setEditingAmountId(null);
        return true;
      }
      return false;
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        closeTopOverlay();
      }
    };
    const handleAndroidBack = (e: Event) => {
      if (closeTopOverlay()) {
        e.preventDefault();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [
    actionTarget,
    deleteTarget,
    showAddModal,
    showSettleModal,
    showTagColorsModal,
    showFiltersModal,
    showInsightsModal,
    editingAmountId,
  ]);

  const orderedMonths = useMemo(() => getSortedMonthLabels(monthsMeta), [monthsMeta]);
  const monthMetaMap = useMemo(() => {
    const map = new Map<string, MonthMetaRecord>();
    for (const m of monthsMeta) map.set(m.month, m);
    return map;
  }, [monthsMeta]);

  const yearMonthGroups = useMemo(() => {
    const byYear = new Map<number, string[]>();
    for (const m of orderedMonths) {
      const sortVal = monthToSortOrder(m);
      const yr = sortVal < 999999 ? Math.floor(sortVal / 100) : new Date().getFullYear();
      const list = byYear.get(yr) || [];
      list.push(m);
      byYear.set(yr, list);
    }
    const currentCalMonth = new Date().getMonth() + 1;
    const sortDescending = currentCalMonth > 6;
    const yearsDesc = Array.from(byYear.keys()).sort((a, b) => b - a);
    return yearsDesc.map((year) => ({
      year,
      months: [...(byYear.get(year) || [])].sort((a, b) =>
        sortDescending
          ? monthToSortOrder(b) - monthToSortOrder(a)
          : monthToSortOrder(a) - monthToSortOrder(b)
      ),
    }));
  }, [orderedMonths]);

  const selectedYear = useMemo(() => {
    const sortVal = monthToSortOrder(selectedMonth);
    const yr = sortVal < 999999 ? Math.floor(sortVal / 100) : null;
    if (yr && yearMonthGroups.some((g) => g.year === yr)) {
      return yr;
    }
    return yearMonthGroups[0]?.year ?? new Date().getFullYear();
  }, [selectedMonth, yearMonthGroups]);

  const monthsForSelectedYear = useMemo(() => {
    return yearMonthGroups.find((g) => g.year === selectedYear)?.months || [];
  }, [yearMonthGroups, selectedYear]);

  const selectMonth = (month: string) => {
    setSelectedMonth(month);
    setStoredActiveMonth(month);
    setEditingAmountId(null);
  };

  useEffect(() => {
    if (!orderedMonths.length) return;
    if (!orderedMonths.includes(selectedMonth)) {
      const latestMonth = orderedMonths[orderedMonths.length - 1];
      setSelectedMonth(latestMonth);
      setStoredActiveMonth(latestMonth);
    }
  }, [orderedMonths, selectedMonth]);

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const e of expenses) {
      if (e.category?.trim()) set.add(e.category.trim());
    }
    return Array.from(set);
  }, [expenses]);

  const effectiveMonthItems = useMemo(
    () => getEffectiveMonthExpenses(expenses, monthlyRecords, selectedMonth),
    [expenses, monthlyRecords, selectedMonth]
  );

  const nonArchivedItems = useMemo(
    () => effectiveMonthItems.filter((item) => !item.isArchived),
    [effectiveMonthItems]
  );

  const archivedItems = useMemo(
    () => effectiveMonthItems.filter((item) => item.isArchived),
    [effectiveMonthItems]
  );

  const totals = useMemo(() => {
    let core = 0;
    let periodic = 0;
    let paused = 0;
    for (const item of nonArchivedItems) {
      if (item.expense.active === 1) core += item.effectiveAmount;
      else if (item.expense.active === 2) periodic += item.effectiveAmount;
      else paused += item.effectiveAmount;
    }
    return {
      core: Math.round(core * 100) / 100,
      periodic: Math.round(periodic * 100) / 100,
      paused: Math.round(paused * 100) / 100,
      grand: Math.round((core + periodic + paused) * 100) / 100,
    };
  }, [nonArchivedItems]);

  const monthProgress = useMemo(() => {
    const activeItems = nonArchivedItems.filter(
      (item) => item.expense.active === 1 || item.expense.active === 2
    );
    let paidCount = 0;
    let paidAmount = 0;
    let totalActiveAmount = 0;
    let pendingCount = 0;
    for (const item of activeItems) {
      totalActiveAmount += item.effectiveAmount;
      if (item.isPaid) {
        paidCount += 1;
        paidAmount += item.effectiveAmount;
      } else {
        pendingCount += 1;
      }
    }
    return {
      totalItems: activeItems.length,
      paidCount,
      pendingCount,
      paidAmount: Math.round(paidAmount * 100) / 100,
      pendingAmount: Math.round((totalActiveAmount - paidAmount) * 100) / 100,
      totalActiveAmount: Math.round(totalActiveAmount * 100) / 100,
      pct: activeItems.length > 0 ? Math.round((paidCount / activeItems.length) * 100) : 0,
    };
  }, [nonArchivedItems]);

  const monthClearSheenToken = useZeroTransitionSheen(
    monthProgress.pendingAmount,
    !loading && monthProgress.totalItems > 0,
    selectedMonth
  );

  const categorySlices: CategorySlice[] = useMemo(() => {
    const base =
      tierFilter === "all"
        ? nonArchivedItems
        : nonArchivedItems.filter((item) => item.expense.active === tierFilter);
    const map = new Map<string, CategorySlice>();
    for (const item of base) {
      const cat = item.expense.category || "Other";
      const existing = map.get(cat) || { category: cat, total: 0, count: 0 };
      existing.total = Math.round((existing.total + item.effectiveAmount) * 100) / 100;
      existing.count += 1;
      map.set(cat, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [nonArchivedItems, tierFilter]);

  const dynamicModes = useMemo(
    () => computeDynamicModesForMonth(paymentModes, expenses, monthlyRecords, selectedMonth),
    [paymentModes, expenses, monthlyRecords, selectedMonth]
  );

  const showSearchBar = expenses.length > 50;

  const dialerBaseItems = useMemo(() => {
    const q = showSearchBar ? search.trim().toLowerCase() : "";
    const pool = statusFilter === "archived" ? archivedItems : nonArchivedItems;

    return pool.filter((item) => {
      const e = item.expense;
      if (tierFilter !== "all" && e.active !== tierFilter) return false;
      if (modeFilter !== "all") {
        const expMode = (e.mode || "").trim().toLowerCase();
        const filterLower = modeFilter.toLowerCase();
        if (filterLower === "upi") {
          if (!expMode.includes("upi")) return false;
        } else if (expMode !== filterLower) {
          return false;
        }
      }
      if (statusFilter === "paid" && !item.isPaid) return false;
      if (statusFilter === "pending" && item.isPaid) return false;
      if (q) {
        const hay = `${e.expense} ${e.category} ${e.mode} ${e.remarks} ${e.renewal_note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [archivedItems, nonArchivedItems, tierFilter, modeFilter, statusFilter, search, showSearchBar]);

  const filteredItems = useMemo(() => {
    if (!categoryFilter) return dialerBaseItems;
    return dialerBaseItems.filter((item) => item.expense.category === categoryFilter);
  }, [dialerBaseItems, categoryFilter]);

  const dialerSlots: RotaryCategorySlot[] = useMemo(() => {
    const map = new Map<string, RotaryCategorySlot>();
    let totalAll = 0;
    let paidAll = 0;
    let unpaidAll = 0;

    for (const item of dialerBaseItems) {
      totalAll = Math.round((totalAll + item.effectiveAmount) * 100) / 100;
      if (item.isPaid) paidAll += 1;
      else unpaidAll += 1;

      const cat = item.expense.category || "Other";
      let slot = map.get(cat);
      if (!slot) {
        slot = {
          id: cat,
          label: getShortCategoryLabel(cat),
          fullLabel: cat,
          color: getCategoryColor(cat),
          total: 0,
          count: 0,
          paidCount: 0,
          unpaidCount: 0,
        };
        map.set(cat, slot);
      }
      slot.total = Math.round((slot.total + item.effectiveAmount) * 100) / 100;
      slot.count += 1;
      if (item.isPaid) slot.paidCount += 1;
      else slot.unpaidCount += 1;
    }

    const sortedCategories = Array.from(map.values()).sort((a, b) => b.total - a.total);
    return [
      {
        id: "All",
        label: "All",
        fullLabel: "All Categories",
        color: "#10B981",
        total: totalAll,
        count: dialerBaseItems.length,
        paidCount: paidAll,
        unpaidCount: unpaidAll,
      },
      ...sortedCategories,
    ];
  }, [dialerBaseItems]);

  const dialerItems = useMemo(() => {
    if (dialerCategory === "All") return dialerBaseItems;
    return dialerBaseItems.filter(
      (item) => (item.expense.category || "Other") === dialerCategory
    );
  }, [dialerBaseItems, dialerCategory]);

  useEffect(() => {
    if (loading) return;
    if (!dialerSlots.some((s) => s.id === dialerCategory)) {
      setDialerCategory("All");
    }
  }, [loading, dialerSlots, dialerCategory]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (tierFilter !== "all") count += 1;
    if (statusFilter !== "all") count += 1;
    if (modeFilter !== "all") count += 1;
    if (categoryFilter !== null) count += 1;
    return count;
  }, [tierFilter, statusFilter, modeFilter, categoryFilter]);

  const resetAllFilters = () => {
    setTierFilter("all");
    setStatusFilter("all");
    setModeFilter("all");
    setCategoryFilter(null);
    setDialerCategory("All");
    setSearch("");
  };

  const groupedItems = useMemo(() => {
    const map = new Map<
      string,
      { category: string; items: EffectiveMonthExpense[]; subtotal: number; unpaidAmount: number }
    >();
    for (const item of filteredItems) {
      const cat = item.expense.category || "Other";
      let group = map.get(cat);
      if (!group) {
        group = { category: cat, items: [], subtotal: 0, unpaidAmount: 0 };
        map.set(cat, group);
      }
      group.items.push(item);
      group.subtotal = Math.round((group.subtotal + item.effectiveAmount) * 100) / 100;
      if (!item.isPaid) {
        group.unpaidAmount = Math.round((group.unpaidAmount + item.effectiveAmount) * 100) / 100;
      }
    }
    return Array.from(map.values()).sort((a, b) => b.subtotal - a.subtotal);
  }, [filteredItems]);

  const notifyAndSync = async () => {
    await syncPaymentModesForMonthInDexie(selectedMonth);
    await loadData();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
  };

  const handleTogglePaid = async (item: EffectiveMonthExpense) => {
    triggerHaptic(10);
    await toggleMonthlyPaidLocal(item.expense.id, selectedMonth, item.effectiveAmount);
    await notifyAndSync();
  };

  const openActionSheet = (item: EffectiveMonthExpense) => {
    setActionTarget(item);
    setActionAmountDraft(String(item.effectiveAmount));
  };

  const handleSaveActionAmount = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!actionTarget) return;
    const parsed = parseFloat(actionAmountDraft);
    if (!Number.isNaN(parsed) && parsed >= 0 && parsed !== actionTarget.effectiveAmount) {
      await updateMonthlyAmountLocal(actionTarget.expense, selectedMonth, parsed);
      await notifyAndSync();
    }
    setActionTarget(null);
  };

  const handleStartEditAmount = (item: EffectiveMonthExpense) => {
    setEditingAmountId(item.expense.id);
    setEditingAmountVal(String(item.effectiveAmount));
  };

  const handleCommitAmount = async (item: EffectiveMonthExpense) => {
    const parsed = parseFloat(editingAmountVal);
    setEditingAmountId(null);
    if (Number.isNaN(parsed) || parsed < 0 || parsed === item.effectiveAmount) return;
    await updateMonthlyAmountLocal(item.expense, selectedMonth, parsed);
    await notifyAndSync();
  };

  const handleToggleArchive = async (item: EffectiveMonthExpense) => {
    await toggleMonthlyArchiveLocal(item.expense, selectedMonth, !item.isArchived);
    await notifyAndSync();
  };

  const handleDeleteMonthOnly = async () => {
    if (!deleteTarget) return;
    await deleteExpenseForMonthOnlyLocal(deleteTarget.expense, selectedMonth);
    setDeleteTarget(null);
    await notifyAndSync();
  };

  const handleDeleteMonthAndFuture = async () => {
    if (!deleteTarget) return;
    await deleteExpenseFromMonthOnwardLocal(deleteTarget.expense, selectedMonth);
    setDeleteTarget(null);
    await notifyAndSync();
  };

  const handleCycleActive = async (item: ExpenseRecord) => {
    const nextActive = item.active === 1 ? 2 : item.active === 2 ? 0 : 1;
    await saveExpenseLocal({ ...item, active: nextActive });
    await loadData();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
  };

  const handleSaveNewExpense = async (record: ExpenseRecord) => {
    await saveExpenseLocal(record);
    await loadData();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
  };

  const openSettleModal = () => {
    const initialDrafts: Record<string, RolloverItemOverride> = {};
    for (const item of effectiveMonthItems) {
      if (item.expense.active === 1 || item.expense.active === 2) {
        initialDrafts[item.expense.id] = {
          amount: item.effectiveAmount,
          isArchived: item.isArchived,
        };
      }
    }
    setRolloverDrafts(initialDrafts);
    setShowSettleModal(true);
  };

  const handleConfirmSettleRollover = async () => {
    if (settling) return;
    setSettling(true);
    try {
      const res = await settleAndRolloverMonthLocal(selectedMonth, rolloverDrafts);
      await loadData();
      selectMonth(res.nextMonth);
      setShowSettleModal(false);
      window.dispatchEvent(new CustomEvent("fintrack:local-change"));
      if (navigator.onLine) {
        syncWithServer(false).catch(() => {});
      }
    } finally {
      setSettling(false);
    }
  };

  const nextMonthCandidate = getNextMonthLabel(selectedMonth);
  const rolloverReviewItems = useMemo(
    () =>
      effectiveMonthItems.filter(
        (item) => item.expense.active === 1 || item.expense.active === 2
      ),
    [effectiveMonthItems]
  );

  const renderExpenseRow = (resolved: EffectiveMonthExpense) => (
    <ExpenseRow
      key={resolved.expense.id}
      resolved={resolved}
      selectedMonth={selectedMonth}
      tagColorMap={tagColorMap}
      isEditingThis={editingAmountId === resolved.expense.id}
      editingAmountVal={editingAmountVal}
      onTogglePaid={handleTogglePaid}
      onOpenActionSheet={openActionSheet}
      onStartEditAmount={handleStartEditAmount}
      onEditingAmountValChange={setEditingAmountVal}
      onCommitAmount={handleCommitAmount}
      onCancelEditAmount={() => setEditingAmountId(null)}
      onToggleArchive={handleToggleArchive}
      onRequestDelete={setDeleteTarget}
      onCycleActive={handleCycleActive}
    />
  );

  return (
    <div className="space-y-4 sm:space-y-5 w-full max-w-full min-w-0">
      {/* Clean Single-Row Header */}
      <div className="flex items-center justify-between gap-3 min-w-0">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
            <span className="sm:hidden">Expenses</span>
            <span className="hidden sm:inline">Monthly Expense Tool</span>
          </h1>
          <p className="hidden lg:block text-xs text-zinc-400 mt-0.5">
            Track recurring bills, investments, and monthly settlements offline.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <FavoriteStarButton id="monthly-expenses" label="Monthly Expense Tool" />
          <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
          <button
            type="button"
            onClick={() => setShowAddModal(true)}
            className="min-h-[40px] flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs px-3.5 py-2 transition active:scale-95 shadow-lg shadow-emerald-500/20 shrink-0"
          >
            <Plus className="h-4 w-4" />
            <span>Add</span>
            <span className="hidden sm:inline">Expense</span>
          </button>
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="Monthly Expense Tool Quick Guide"
        items={[
          {
            title: "Rotary Dialer & Quick Pay",
            desc: "Spin or tap the Rotary Category Dialer (or toggle All List) to focus any group. Tap 1-tap Paid checkboxes directly, or tap any row for month-isolated edits.",
          },
          {
            title: "Double-Tap Progress → Insights",
            desc: "Double-tap the Monthly Progress card (or tap the chart button) for Core/Periodic/Paused splits, live card caps, and category charts.",
          },
          {
            title: "Settle, Rollover & Bottom Swipe",
            desc: "Close an active month to carry items cleanly into the next month, and swipe left/right along the bottom nav bar to jump between modules.",
          },
        ]}
      />

      {/* Calm Primary Hero Card (<= 2 focal groups above fold at 360px) */}
      <ExpenseHeroCard
        loading={loading}
        selectedMonth={selectedMonth}
        selectedYear={selectedYear}
        yearMonthGroups={yearMonthGroups}
        monthsForSelectedYear={monthsForSelectedYear}
        monthMetaMap={monthMetaMap}
        monthProgress={monthProgress}
        monthClearSheenToken={monthClearSheenToken}
        onSelectMonth={selectMonth}
        onProgressTap={handleProgressTap}
        onOpenInsights={() => setShowInsightsModal(true)}
        onOpenSettle={openSettleModal}
      />

      {/* 360px-Safe Utility Bar (Search wraps cleanly to its own row below sm:) */}
      <div className="flex flex-wrap sm:flex-nowrap items-center justify-between gap-2 w-full max-w-full min-w-0">
        {showSearchBar && (
          <div className="relative basis-full sm:basis-auto sm:flex-1 min-w-0">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expense, card, tag..."
              className="w-full min-h-[40px] rounded-xl bg-[#16161A] border border-white/[0.08] pl-9 pr-10 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50 [&::-webkit-search-cancel-button]:appearance-none [&::-webkit-search-decoration]:appearance-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="min-h-[40px] min-w-[40px] flex items-center justify-center absolute right-0 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowFiltersModal(true)}
          className={`shrink-0 min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition active:scale-95 ${
            activeFilterCount > 0
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
              : "bg-[#16161A] border-white/[0.08] text-zinc-200 hover:border-white/20"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
          <span className="hidden sm:inline">Filter &amp; Tags</span>
          <span className="sm:hidden">Filters</span>
          {activeFilterCount > 0 && (
            <span className="rounded-full bg-emerald-500 text-black px-1.5 py-0.5 text-[10px] font-mono font-bold leading-none tabular-nums">
              {activeFilterCount}
            </span>
          )}
        </button>

        {/* Mobile/Tablet View Toggle: Dialer (default) vs All List */}
        <div className="lg:hidden shrink-0 flex items-center rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5 ml-auto sm:ml-0">
          <button
            type="button"
            onClick={() => setMobileViewMode("dialer")}
            className={`min-h-[40px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              mobileViewMode === "dialer"
                ? "bg-emerald-500 text-black shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <Disc className="h-3 w-3" />
            <span>Dialer</span>
          </button>
          <button
            type="button"
            onClick={() => setMobileViewMode("list")}
            className={`min-h-[40px] inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-semibold transition ${
              mobileViewMode === "list"
                ? "bg-emerald-500 text-black shadow-sm"
                : "text-zinc-400 hover:text-zinc-200"
            }`}
          >
            <List className="h-3 w-3" />
            <span>All List</span>
          </button>
        </div>
      </div>

      {/* Active Filter Summary Strip (all controls >= 40px) */}
      {activeFilterCount > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          {tierFilter !== "all" && (
            <button
              type="button"
              onClick={() => setTierFilter("all")}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/10 px-3 text-zinc-200"
            >
              <span>{(ACTIVE_TIER_META[tierFilter] || ACTIVE_TIER_META[1]).short}</span>
              <X className="h-3 w-3 text-zinc-400" />
            </button>
          )}
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-3 text-emerald-300 capitalize"
            >
              <span>{statusFilter}</span>
              <X className="h-3 w-3" />
            </button>
          )}
          {modeFilter !== "all" && (
            <button
              type="button"
              onClick={() => setModeFilter("all")}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-white/[0.06] border border-white/10 px-3 text-zinc-200"
            >
              <span>{modeFilter}</span>
              <X className="h-3 w-3 text-zinc-400" />
            </button>
          )}
          {categoryFilter && (
            <button
              type="button"
              onClick={() => {
                setCategoryFilter(null);
                setDialerCategory("All");
              }}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-3 text-amber-300"
            >
              <span>{categoryFilter}</span>
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={resetAllFilters}
            className="min-h-[40px] px-2.5 text-zinc-400 hover:text-white underline underline-offset-2"
          >
            Reset
          </button>
        </div>
      )}

      {/* Scroll-Tracked Expense Ledger Container with Rising Glass-Vessel Liquid Pour */}
      <div ref={expenseLedgerRef} className="space-y-4">
        {/* Mobile (< 1024px): Signature Half-Wheel Rotary Dialer or All List */}
        <div className="lg:hidden">
          {loading ? (
            <div className="obsidian-card rounded-2xl p-3.5 space-y-2.5" aria-busy="true">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#0D0D0F]/55 px-3 py-3"
                >
                  <div className="flex items-center gap-3 min-w-0 flex-1">
                    <SkeletonBlock className="h-8 w-8 rounded-full shrink-0" />
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <SkeletonBlock className="h-3.5 w-3/5 max-w-[160px] rounded" />
                      <SkeletonBlock className="h-2.5 w-2/5 max-w-[110px] rounded" />
                    </div>
                  </div>
                  <SkeletonBlock className="h-5 w-16 rounded-md shrink-0" />
                </div>
              ))}
            </div>
          ) : mobileViewMode === "dialer" ? (
            <div className="relative overflow-x-clip rounded-2xl">
              <LiquidPourOverlay progress={expensePourProgress} />
              <div className="relative z-10">
                <RotaryCategoryDialer
                  slots={dialerSlots}
                  activeSlotId={dialerCategory}
                  onSelectSlot={(id) => {
                    setDialerCategory(id);
                    setCategoryFilter(id === "All" ? null : id);
                  }}
                  items={dialerItems}
                  selectedMonth={selectedMonth}
                  onTogglePaid={handleTogglePaid}
                  onOpenDetails={openActionSheet}
                  tagColors={tagColors}
                  onHaptic={() => triggerHaptic(10)}
                  emptyMessage={
                    statusFilter === "archived"
                      ? `No archived items in ${selectedMonth}.`
                      : "No expenses match the current filters."
                  }
                />
              </div>
            </div>
          ) : (
            <div className="relative overflow-hidden obsidian-card rounded-2xl p-3.5 space-y-3 w-full max-w-full min-w-0">
              <LiquidPourOverlay progress={expensePourProgress} />
              <div className="relative z-10 space-y-3">
                {filteredItems.length === 0 ? (
                  <div className="py-12 text-center text-sm text-zinc-500">
                    {statusFilter === "archived"
                      ? `No archived items in ${selectedMonth}.`
                      : "No expenses match the current filters."}
                  </div>
                ) : groupByCategory ? (
                  <div className="space-y-3">
                    {groupedItems.map((group) => {
                      const collapsed = Boolean(collapsedCategories[group.category]);
                      const catColor = getCategoryColor(group.category);
                      return (
                        <div
                          key={group.category}
                          className="rounded-2xl bg-[#0D0D0F]/60 border border-white/[0.06] overflow-hidden"
                        >
                          <button
                            type="button"
                            onClick={() =>
                              setCollapsedCategories((prev) => ({
                                ...prev,
                                [group.category]: !collapsed,
                              }))
                            }
                            className="w-full min-h-[44px] flex items-center justify-between px-4 py-3 bg-white/[0.02] hover:bg-white/[0.04] transition"
                          >
                            <div className="flex items-center gap-2.5">
                              <span
                                className="h-3 w-3 rounded-full"
                                style={{ backgroundColor: catColor }}
                              />
                              <span className="text-sm font-bold text-white">
                                {group.category}
                              </span>
                              <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
                                {group.items.length}
                              </span>
                            </div>
                            <div className="flex items-center gap-2.5">
                              <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                                {formatINR(group.subtotal)}
                              </span>
                              <ChevronDown
                                className={`h-4 w-4 text-zinc-400 transition-transform ${
                                  collapsed ? "-rotate-90" : ""
                                }`}
                              />
                            </div>
                          </button>
                          <CategoryProgressTrack
                            unpaidAmount={group.unpaidAmount}
                            widthPct={
                              totals.grand > 0
                                ? Math.min(100, Math.max(4, (group.subtotal / totals.grand) * 100))
                                : 0
                            }
                            color={catColor}
                            ready={!loading && group.items.length > 0}
                            scopeKey={`${selectedMonth}:${group.category}`}
                          />
                          {!collapsed && (
                            <div className="p-2 space-y-2">{group.items.map(renderExpenseRow)}</div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">{filteredItems.map(renderExpenseRow)}</div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Desktop (lg:) Spacious Ledger */}
        <DesktopExpenseLedger
          loading={loading}
          filteredItems={filteredItems}
          groupedItems={groupedItems}
          groupByCategory={groupByCategory}
          collapsedCategories={collapsedCategories}
          statusFilter={statusFilter}
          selectedMonth={selectedMonth}
          grandTotal={totals.grand}
          pourProgress={expensePourProgress}
          onToggleGrouping={() => setGroupByCategory((v) => !v)}
          onOpenTagColors={() => setShowTagColorsModal(true)}
          onToggleCategoryCollapse={(category) =>
            setCollapsedCategories((prev) => ({ ...prev, [category]: !prev[category] }))
          }
          renderRow={renderExpenseRow}
        />
      </div>

      <InsightsSheet
        open={showInsightsModal}
        selectedMonth={selectedMonth}
        totals={totals}
        nonArchivedItems={nonArchivedItems}
        tierFilter={tierFilter}
        modeFilter={modeFilter}
        categoryFilter={categoryFilter}
        categorySlices={categorySlices}
        dynamicModes={dynamicModes}
        tagColorMap={tagColorMap}
        onClose={() => setShowInsightsModal(false)}
        onTierFilterChange={setTierFilter}
        onModeFilterChange={setModeFilter}
        onCategoryFilterChange={(cat) => {
          setCategoryFilter(cat);
          setDialerCategory(cat || "All");
        }}
      />

      <FiltersSheet
        open={showFiltersModal}
        tierFilter={tierFilter}
        statusFilter={statusFilter}
        modeFilter={modeFilter}
        archivedCount={archivedItems.length}
        groupByCategory={groupByCategory}
        tagColorMap={tagColorMap}
        onClose={() => setShowFiltersModal(false)}
        onTierFilterChange={setTierFilter}
        onStatusFilterChange={setStatusFilter}
        onModeFilterChange={setModeFilter}
        onToggleGrouping={() => setGroupByCategory((v) => !v)}
        onOpenTagColors={() => setShowTagColorsModal(true)}
        onResetAll={resetAllFilters}
      />

      <SettleRolloverSheet
        open={showSettleModal}
        selectedMonth={selectedMonth}
        nextMonthCandidate={nextMonthCandidate}
        monthProgress={monthProgress}
        rolloverReviewItems={rolloverReviewItems}
        rolloverDrafts={rolloverDrafts}
        settling={settling}
        onClose={() => setShowSettleModal(false)}
        onChangeDraft={(expenseId, next) =>
          setRolloverDrafts((prev) => ({ ...prev, [expenseId]: next }))
        }
        onConfirm={handleConfirmSettleRollover}
      />

      <DeleteExpenseSheet
        target={deleteTarget}
        selectedMonth={selectedMonth}
        onClose={() => setDeleteTarget(null)}
        onDeleteMonthOnly={handleDeleteMonthOnly}
        onDeleteMonthAndFuture={handleDeleteMonthAndFuture}
      />

      <AddExpenseSheet
        open={showAddModal}
        existingCount={expenses.length}
        categoryOptions={categoryOptions}
        paymentModes={paymentModes}
        tagColorMap={tagColorMap}
        onClose={() => setShowAddModal(false)}
        onSave={handleSaveNewExpense}
      />

      <MobileExpenseActionSheet
        target={actionTarget}
        selectedMonth={selectedMonth}
        amountDraft={actionAmountDraft}
        onClose={() => setActionTarget(null)}
        onAmountDraftChange={setActionAmountDraft}
        onSaveAmount={handleSaveActionAmount}
        onCycleTier={async (expense) => {
          setActionTarget(null);
          await handleCycleActive(expense);
        }}
        onToggleArchive={async (target) => {
          setActionTarget(null);
          await handleToggleArchive(target);
        }}
        onRequestDelete={(target) => {
          setActionTarget(null);
          setDeleteTarget(target);
        }}
      />

      <TagColorModal
        open={showTagColorsModal}
        onClose={() => setShowTagColorsModal(false)}
        paymentModes={paymentModes}
        expenses={expenses}
        tagColors={tagColors}
        onUpdated={loadData}
      />
    </div>
  );
}
