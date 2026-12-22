"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, AnimatePresence, useScroll, useSpring } from "framer-motion";
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BarChart3,
  CalendarCheck2,
  Check,
  ChevronDown,
  Clock,
  Disc,
  Layers,
  List,
  Lock,
  Palette,
  PauseCircle,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  TrendingUp,
  X,
} from "lucide-react";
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
import { buildTagColorMap, getTagColorHex, getTagPillStyle } from "@/lib/colors";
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
  nowUtcIso,
  parseRenewalCountdown,
} from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { CategoryChart, type CategorySlice } from "./CategoryChart";
import { FavoriteStarButton } from "./FavoriteStarButton";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";
import { BottomSheet } from "./BottomSheet";
import { FinTrackSelect } from "./FinTrackSelect";
import { SkeletonBlock } from "./FinTrackSkeleton";
import { LiquidPourOverlay } from "./LiquidPourOverlay";
import { OdometerNumber, useZeroTransitionSheen } from "./OdometerNumber";
import {
  RotaryCategoryDialer,
  getShortCategoryLabel,
  type RotaryCategorySlot,
} from "./RotaryCategoryDialer";
import { TagColorModal } from "./TagColorModal";

function CategoryProgressTrack({
  unpaidAmount,
  widthPct,
  color,
  ready,
  scopeKey,
}: {
  unpaidAmount: number;
  widthPct: number;
  color: string;
  ready: boolean;
  scopeKey: string;
}) {
  const sheenToken = useZeroTransitionSheen(unpaidAmount, ready, scopeKey);
  return (
    <div className="relative h-[2px] w-full bg-white/[0.04] overflow-hidden">
      <motion.div
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ type: "spring", stiffness: 120, damping: 22 }}
        className="h-full rounded-full"
        style={{
          width: `${widthPct}%`,
          transformOrigin: "left",
          backgroundColor: unpaidAmount <= 0 ? "#10B981" : color,
        }}
      />
      {sheenToken > 0 && (
        <span
          key={sheenToken}
          aria-hidden="true"
          className="emerald-completion-sheen pointer-events-none absolute inset-0"
        />
      )}
    </div>
  );
}

const MODE_QUICK_FILTERS = [
  { key: "all", label: "All Modes" },
  { key: "SBI Cashback CC", label: "SBI Cashback CC" },
  { key: "HDFC Regalia Gold", label: "HDFC Regalia Gold" },
  { key: "Amex", label: "Amex" },
  { key: "UPI", label: "UPI" },
  { key: "Cash", label: "Cash" },
] as const;

const DEFAULT_CATEGORIES = [
  "Mandatory Bills",
  "Home",
  "Living",
  "Food",
  "Travel",
  "Bills",
  "Investment",
  "Shopping",
  "Medical",
  "Games",
  "Other",
];

function triggerHaptic(ms = 10) {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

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

  // Hydration-safe session persistence for mobileViewMode & dialerCategory (F26)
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

  // Add Expense form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Bills");
  const [newAmount, setNewAmount] = useState("");
  const [newMode, setNewMode] = useState("SBI Cashback CC");
  const [newActive, setNewActive] = useState<number>(1);
  const [newRemarks, setNewRemarks] = useState("");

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
      if (showAddModal) {
        setShowAddModal(false);
        return true;
      }
      if (showSettleModal) {
        setShowSettleModal(false);
        return true;
      }
      if (showTagColorsModal) {
        setShowTagColorsModal(false);
        return true;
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

  // Resolved per-month items (applying monthly amount overrides & month-scoped deletions)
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
    const paidList: EffectiveMonthExpense[] = [];
    const pendingList: EffectiveMonthExpense[] = [];
    for (const item of activeItems) {
      totalActiveAmount += item.effectiveAmount;
      if (item.isPaid) {
        paidCount += 1;
        paidAmount += item.effectiveAmount;
        paidList.push(item);
      } else {
        pendingList.push(item);
      }
    }
    return {
      totalItems: activeItems.length,
      paidCount,
      pendingCount: pendingList.length,
      paidAmount: Math.round(paidAmount * 100) / 100,
      pendingAmount: Math.round((totalActiveAmount - paidAmount) * 100) / 100,
      totalActiveAmount: Math.round(totalActiveAmount * 100) / 100,
      paidList,
      pendingList,
      activeItems,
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

  const filteredItems = useMemo(() => {
    const q = showSearchBar ? search.trim().toLowerCase() : "";
    const pool = statusFilter === "archived" ? archivedItems : nonArchivedItems;

    return pool.filter((item) => {
      const e = item.expense;
      if (tierFilter !== "all" && e.active !== tierFilter) return false;
      if (categoryFilter && e.category !== categoryFilter) return false;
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
  }, [archivedItems, nonArchivedItems, tierFilter, categoryFilter, modeFilter, statusFilter, search]);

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
  }, [archivedItems, nonArchivedItems, tierFilter, modeFilter, statusFilter, search]);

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

  const handleAddExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const amt = parseFloat(newAmount) || 0;
    const id = `exp-custom-${Date.now()}`;
    const item: ExpenseRecord = {
      id,
      row_order: expenses.length,
      expense: newName.trim(),
      category: newCategory.trim() || "Other",
      amount: amt,
      mode: newMode.trim(),
      charges: 0,
      active: newActive,
      remarks: newRemarks.trim(),
      renewal_note: "",
      ended_from_month: "",
      updated_at: nowUtcIso(),
      is_deleted: 0,
      _dirty: 1,
    };
    await saveExpenseLocal(item);
    setNewName("");
    setNewAmount("");
    setNewRemarks("");
    setShowAddModal(false);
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

  const activeMonthMeta = monthMetaMap.get(selectedMonth);
  const nextMonthCandidate = getNextMonthLabel(selectedMonth);
  const rolloverReviewItems = useMemo(
    () =>
      effectiveMonthItems.filter(
        (item) => item.expense.active === 1 || item.expense.active === 2
      ),
    [effectiveMonthItems]
  );

  const renderExpenseRow = (resolved: EffectiveMonthExpense) => {
    const item = resolved.expense;
    const isPaid = resolved.isPaid;
    const isArchived = resolved.isArchived;
    const effectiveAmount = resolved.effectiveAmount;
    const isOverridden = effectiveAmount !== item.amount;
    const tier = ACTIVE_TIER_META[item.active] || ACTIVE_TIER_META[1];
    const catColor = getCategoryColor(item.category);
    const renewal = parseRenewalCountdown(item.renewal_note);
    const isEditingThis = editingAmountId === item.id;

    return (
      <div key={item.id}>
        {/* Desktop Structured Row */}
        <div className="hidden lg:flex items-center justify-between gap-4 py-3 px-3 rounded-xl hover:bg-white/[0.03] transition relative overflow-hidden">
          <div
            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
            style={{ backgroundColor: catColor }}
          />
          <div className="flex items-center gap-3.5 min-w-0 pl-2 flex-1">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => handleTogglePaid(resolved)}
              className={`shrink-0 h-9 w-9 rounded-xl flex items-center justify-center border transition-all ${
                isPaid
                  ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/20"
                  : "bg-[#0D0D0F] border-white/15 text-zinc-600 hover:border-emerald-500/50"
              }`}
              title={`Toggle ${selectedMonth} paid status`}
            >
              <Check className={`h-4 w-4 stroke-[3] ${isPaid ? "opacity-100" : "opacity-25"}`} />
            </motion.button>

            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 flex-wrap">
                <span className={`text-sm font-bold tracking-tight ${isPaid ? "text-zinc-300" : "text-white"}`}>
                  {item.expense}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.06]">
                  <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: catColor }} />
                  {item.category}
                </span>
                <button
                  onClick={() => handleCycleActive(item)}
                  title="Click to cycle Core / Periodic / Paused"
                  className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${tier.bgClass} ${tier.colorClass}`}
                >
                  {tier.short}
                </button>
                {renewal && (
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                      renewal.tone === "rose"
                        ? "bg-rose-500/15 border-rose-500/30 text-rose-300"
                        : renewal.tone === "amber"
                        ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                        : "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                    }`}
                    title={item.renewal_note}
                  >
                    <Clock className="h-2.5 w-2.5" />
                    {renewal.label}
                  </span>
                )}
              </div>

              {(item.mode || item.remarks) && (
                <div className="mt-1.5 flex items-center gap-1.5 text-[11px] flex-wrap">
                  {item.mode && (
                    <span
                      style={getTagPillStyle(getTagColorHex(tagColorMap, item.mode))}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: getTagColorHex(tagColorMap, item.mode) }}
                      />
                      {item.mode}
                    </span>
                  )}
                  {item.mode && item.remarks && <ArrowRight className="h-3 w-3 text-zinc-600" />}
                  {item.remarks && (
                    <span
                      style={getTagPillStyle(getTagColorHex(tagColorMap, item.remarks))}
                      className="inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 font-semibold"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full"
                        style={{ backgroundColor: getTagColorHex(tagColorMap, item.remarks) }}
                      />
                      {item.remarks}
                    </span>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <div className="text-right">
              {isEditingThis ? (
                <div className="flex items-center gap-1">
                  <span className="text-xs font-mono text-zinc-400">₹</span>
                  <input
                    autoFocus
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0"
                    value={editingAmountVal}
                    onChange={(e) => setEditingAmountVal(e.target.value)}
                    onBlur={() => handleCommitAmount(resolved)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleCommitAmount(resolved);
                      if (e.key === "Escape") setEditingAmountId(null);
                    }}
                    className="w-24 rounded-lg bg-[#0D0D0F] border border-emerald-500/60 px-2 py-1 text-right text-sm font-bold font-mono tabular-nums text-white focus:outline-none"
                  />
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => handleStartEditAmount(resolved)}
                  title={`Edit ${selectedMonth} amount only`}
                  className="group inline-flex items-center gap-1.5 rounded-lg px-1.5 py-0.5 hover:bg-white/[0.06] transition"
                >
                  <Pencil className="h-3 w-3 text-zinc-500 opacity-0 group-hover:opacity-100 transition" />
                  <span className="text-base font-bold font-mono tabular-nums text-white">
                    {formatINR(effectiveAmount)}
                  </span>
                </button>
              )}
              <div className="text-[10px] text-zinc-500 font-mono tabular-nums">
                {isOverridden
                  ? `Custom ${selectedMonth} (base ${formatINR(item.amount)})`
                  : item.charges > 0
                  ? `+${formatINR(item.charges)} fee`
                  : selectedMonth}
              </div>
            </div>

            <button
              type="button"
              onClick={() => handleToggleArchive(resolved)}
              title={isArchived ? `Unarchive in ${selectedMonth}` : `Archive for ${selectedMonth}`}
              className={`p-2 rounded-xl border transition ${
                isArchived
                  ? "bg-amber-500/20 border-amber-500/35 text-amber-300"
                  : "bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-amber-300"
              }`}
            >
              {isArchived ? <ArchiveRestore className="h-3.5 w-3.5" /> : <Archive className="h-3.5 w-3.5" />}
            </button>

            <button
              type="button"
              onClick={() => setDeleteTarget(resolved)}
              title="Delete expense"
              className="p-2 rounded-xl bg-white/[0.03] border border-white/[0.08] text-zinc-400 hover:text-rose-400 hover:border-rose-500/35 transition"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>

            <button
              onClick={() => handleTogglePaid(resolved)}
              className={`min-h-[44px] min-w-[78px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition active:scale-95 ${
                isPaid
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-white/[0.04] border-white/[0.1] text-zinc-400 hover:text-white"
              }`}
            >
              {isPaid ? "Paid" : "Pending"}
            </button>
          </div>
        </div>

        {/* Mobile Touch-Optimized Card (uncluttered hierarchy, tap card for edit/archive/delete) */}
        <motion.div
          role="button"
          tabIndex={0}
          whileTap={{ scale: 0.99 }}
          onClick={() => openActionSheet(resolved)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openActionSheet(resolved);
            }
          }}
          className="lg:hidden cursor-pointer rounded-2xl bg-[#0D0D0F]/90 border border-white/[0.07] hover:border-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-400 p-3.5 relative overflow-hidden"
        >
          <div
            className="absolute left-0 top-0 bottom-0 w-1"
            style={{ backgroundColor: catColor }}
          />
          <div className="flex items-center justify-between gap-3 pl-2">
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="text-[15px] font-bold text-white leading-snug truncate">
                {item.expense}
              </div>

              <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.07]">
                  <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: catColor }} />
                  {item.category}
                </span>
                {item.mode && (
                  <span
                    style={getTagPillStyle(getTagColorHex(tagColorMap, item.mode))}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                  >
                    {item.mode}
                  </span>
                )}
                {item.remarks && (
                  <span
                    style={getTagPillStyle(getTagColorHex(tagColorMap, item.remarks))}
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                  >
                    {item.remarks}
                  </span>
                )}
                {renewal && (
                  <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-amber-300 font-medium">
                    {renewal.label}
                  </span>
                )}
                {isArchived && (
                  <span className="rounded-md bg-amber-500/20 px-2 py-0.5 text-amber-300 font-semibold">
                    Archived
                  </span>
                )}
              </div>
            </div>

            <div
              className="text-right shrink-0 flex flex-col items-end gap-2"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={() => openActionSheet(resolved)}
                className="text-base font-bold font-mono tabular-nums text-white"
              >
                {formatINR(effectiveAmount)}
              </button>

              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                onClick={() => handleTogglePaid(resolved)}
                className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
                  isPaid
                    ? "bg-emerald-500 border-emerald-400 text-black"
                    : "bg-white/[0.05] border-white/15 text-zinc-300"
                }`}
              >
                <Check className="h-3.5 w-3.5 stroke-[3]" />
                {isPaid ? "Paid" : "Mark Paid"}
              </motion.button>
            </div>
          </div>
        </motion.div>
      </div>
    );
  };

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

      {/* Calm Primary Hero Card: Year + Descending Months & Selected Month Progress */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-3.5 w-full max-w-full min-w-0">
        {/* Year Selector Pills + Insights & Settle Actions */}
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {yearMonthGroups.map((group) => {
              const activeYear = group.year === selectedYear;
              return (
                <button
                  key={group.year}
                  type="button"
                  onClick={() => {
                    if (group.year !== selectedYear && group.months.length > 0) {
                      selectMonth(group.months[0]);
                    }
                  }}
                  className={`shrink-0 min-h-[40px] rounded-xl px-3 py-1 text-xs font-mono tabular-nums font-bold border transition ${
                    activeYear
                      ? "bg-white/15 border-white/25 text-white"
                      : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {group.year}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowInsightsModal(true)}
              aria-label="Insights"
              title="Insights"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-emerald-400 transition active:scale-95"
            >
              <BarChart3 className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={openSettleModal}
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-1.5 text-xs font-semibold text-amber-300 transition active:scale-95"
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              <span>Settle</span>
            </button>
          </div>
        </div>

        {/* Descending Month Pills for Selected Year (latest month on far left) */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
          {monthsForSelectedYear.map((m) => {
            const active = m === selectedMonth;
            const meta = monthMetaMap.get(m);
            const isSettled = meta?.status === "settled";
            const shortMonth = m.split("-")[0];
            return (
              <button
                key={m}
                type="button"
                onClick={() => selectMonth(m)}
                className={`shrink-0 min-h-[40px] rounded-xl px-3 py-1 text-xs font-mono tabular-nums font-semibold transition inline-flex items-center gap-1 ${
                  active
                    ? "bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/25"
                    : isSettled
                    ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20"
                    : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                }`}
              >
                <span>{shortMonth}</span>
                {isSettled && !active && <Check className="h-3 w-3 text-emerald-400" />}
              </button>
            );
          })}
        </div>

        {/* Selected Month Progress Hero KPI (Double-tap -> Insights) */}
        <div
          onClick={handleProgressTap}
          title="Double-tap for Insights"
          className="pt-1 space-y-2.5 cursor-pointer select-none rounded-xl transition active:opacity-90"
        >
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  {selectedMonth} Progress
                </span>
                {activeMonthMeta?.status === "settled" && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                    <Lock className="h-2.5 w-2.5" /> Settled
                  </span>
                )}
              </div>
              {loading ? (
                <div className="mt-1.5 flex items-baseline gap-2" aria-busy="true">
                  <SkeletonBlock className="h-8 sm:h-9 w-36 rounded-lg" />
                  <SkeletonBlock className="h-4 w-20 rounded" />
                </div>
              ) : (
                <div className="mt-1 flex items-baseline gap-1.5 flex-wrap">
                  <OdometerNumber
                    value={monthProgress.paidAmount}
                    format={(n) => formatINR(n)}
                    formatDelta={(abs) => formatINR(abs)}
                    ready={!loading}
                    scopeKey={selectedMonth}
                    showDelta
                    deltaPolarity="wealth"
                    hapticOnChange
                    className="text-2xl sm:text-3xl font-bold text-white"
                  />
                  <span className="text-xs sm:text-sm font-mono tabular-nums text-zinc-400">
                    / {formatINR(monthProgress.totalActiveAmount)}
                  </span>
                </div>
              )}
            </div>

            <div className="text-right shrink-0">
              {loading ? (
                <div className="flex flex-col items-end gap-1.5" aria-busy="true">
                  <SkeletonBlock className="h-3.5 w-9 rounded" />
                  <SkeletonBlock className="h-3 w-14 rounded" />
                  <SkeletonBlock className="h-3 w-16 rounded" />
                </div>
              ) : (
                <>
                  <div className="text-xs font-mono font-bold tabular-nums text-emerald-400">
                    {monthProgress.pct}%
                  </div>
                  <div className="text-[11px] text-zinc-400 font-mono tabular-nums mt-0.5 flex items-center justify-end gap-1">
                    <span>{monthProgress.paidCount}/{monthProgress.totalItems} paid</span>
                  </div>
                  <div
                    className={`text-[10px] font-mono tabular-nums mt-0.5 ${
                      monthProgress.pendingAmount <= 0 ? "text-emerald-400 font-semibold" : "text-amber-400"
                    }`}
                  >
                    <OdometerNumber
                      value={monthProgress.pendingAmount}
                      format={(n) => (n <= 0 ? "₹0 due" : `${formatINR(n)} left`)}
                      formatDelta={(abs) => formatINR(abs)}
                      ready={!loading}
                      scopeKey={selectedMonth}
                      showDelta
                      deltaPolarity="debt"
                      deltaAlign="right"
                    />
                  </div>
                </>
              )}
            </div>
          </div>

          {loading ? (
            <SkeletonBlock className="h-2.5 w-full rounded-full" />
          ) : (
            <div className="relative h-2.5 w-full rounded-full sunset-horizon-track overflow-hidden">
              <motion.div
                initial={{ width: 0 }}
                whileInView={{ width: `${monthProgress.pct}%` }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ type: "spring", stiffness: 140, damping: 24 }}
                className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-teal-400"
              />
              {monthClearSheenToken > 0 && (
                <span
                  key={monthClearSheenToken}
                  aria-hidden="true"
                  className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
                />
              )}
            </div>
          )}
        </div>
      </div>

      {/* Consolidated Sleek Utility Bar */}
      <div className="flex items-center justify-between gap-2 w-full max-w-full min-w-0">
        {showSearchBar && (
          <div className="relative flex-1 min-w-0">
            <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search expense, card, tag..."
              className="w-full min-h-[40px] rounded-xl bg-[#16161A] border border-white/[0.08] pl-9 pr-8 py-2 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-zinc-400 hover:text-white"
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
        <div className="lg:hidden shrink-0 flex items-center rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5">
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

      {/* Active Filter Summary Strip (only shown when filters are applied) */}
      {activeFilterCount > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
          {tierFilter !== "all" && (
            <button
              type="button"
              onClick={() => setTierFilter("all")}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-1 text-zinc-200"
            >
              <span>{(ACTIVE_TIER_META[tierFilter] || ACTIVE_TIER_META[1]).short}</span>
              <X className="h-3 w-3 text-zinc-400" />
            </button>
          )}
          {statusFilter !== "all" && (
            <button
              type="button"
              onClick={() => setStatusFilter("all")}
              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-1 text-emerald-300 capitalize"
            >
              <span>{statusFilter}</span>
              <X className="h-3 w-3" />
            </button>
          )}
          {modeFilter !== "all" && (
            <button
              type="button"
              onClick={() => setModeFilter("all")}
              className="inline-flex items-center gap-1 rounded-full bg-white/[0.06] border border-white/10 px-2.5 py-1 text-zinc-200"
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
              className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-amber-300"
            >
              <span>{categoryFilter}</span>
              <X className="h-3 w-3" />
            </button>
          )}
          <button
            type="button"
            onClick={resetAllFilters}
            className="text-zinc-400 hover:text-white underline underline-offset-2 px-1.5 py-1"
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
                        className="w-full flex items-center justify-between px-4 py-3 bg-white/[0.02] hover:bg-white/[0.04] transition"
                      >
                        <div className="flex items-center gap-2.5">
                          <span className="h-3 w-3 rounded-full" style={{ backgroundColor: catColor }} />
                          <span className="text-sm font-bold text-white">{group.category}</span>
                          <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-400">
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
      <div className="hidden lg:block relative overflow-hidden obsidian-card rounded-2xl p-5 space-y-4 w-full max-w-full min-w-0">
        <LiquidPourOverlay progress={expensePourProgress} />
        <div className="relative z-10 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span className="text-sm font-bold text-white">Expense Ledger</span>
            <span className="rounded-full bg-white/[0.06] px-2.5 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
              {filteredItems.length} items
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setGroupByCategory((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition ${
                groupByCategory
                  ? "bg-emerald-500/20 border-emerald-500/35 text-emerald-300"
                  : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {groupByCategory ? <Layers className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
              {groupByCategory ? "Grouped" : "Flat"}
            </button>
            <button
              type="button"
              onClick={() => setShowTagColorsModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white hover:border-emerald-500/35 transition"
            >
              <Palette className="h-3.5 w-3.5 text-amber-400" />
              Tag Colors
            </button>
          </div>
        </div>

        {loading ? (
          <div className="divide-y divide-white/[0.05]" aria-busy="true">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div key={idx} className="flex items-center justify-between gap-4 py-3.5">
                <div className="flex items-center gap-3 min-w-0 flex-1">
                  <SkeletonBlock className="h-9 w-9 rounded-full shrink-0" />
                  <div className="space-y-1.5 min-w-0 flex-1">
                    <SkeletonBlock className="h-4 w-48 max-w-full rounded" />
                    <SkeletonBlock className="h-3 w-32 max-w-full rounded" />
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <SkeletonBlock className="h-5 w-20 rounded-md" />
                  <SkeletonBlock className="h-6 w-16 rounded-full" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            {statusFilter === "archived"
              ? `No archived items in ${selectedMonth}.`
              : "No expenses match the current filters."}
          </div>
        ) : groupByCategory ? (
          <div className="space-y-4">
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
                    className="w-full flex items-center justify-between px-4 py-3 bg-white/[0.02] hover:bg-white/[0.04] transition"
                  >
                    <div className="flex items-center gap-2.5">
                      <span className="h-3 w-3 rounded-full" style={{ backgroundColor: catColor }} />
                      <span className="text-sm font-bold text-white">{group.category}</span>
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-mono tabular-nums text-zinc-400">
                        {group.items.length} items
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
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
                    <div className="p-3 space-y-1">{group.items.map(renderExpenseRow)}</div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">{filteredItems.map(renderExpenseRow)}</div>
        )}
        </div>
      </div>
      </div>

      {/* Insights Slide-Up Sheet (Tier Breakdown, Live Caps & Category Chart) */}
      <BottomSheet
        open={showInsightsModal}
        onClose={() => setShowInsightsModal(false)}
        maxWidthClass="max-w-4xl"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
        ariaLabel={`${selectedMonth} insights`}
      >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                    <BarChart3 className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">
                      {selectedMonth} Insights
                    </h3>
                    <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                      <span>Combined baseline:</span>
                      <span className="font-mono font-bold tabular-nums text-white">
                        {formatINR(totals.grand, true)}
                      </span>
                      <HelpTip
                        placement="bottom"
                        text="Combined monthly baseline across Core Active, Periodic/Investment, and Paused tiers for the selected month."
                      />
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowInsightsModal(false)}
                  aria-label="Close insights"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* 3-Way Breakdown Cards */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => setTierFilter(tierFilter === 1 ? "all" : 1)}
                  className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
                    tierFilter === 1 ? "ring-2 ring-emerald-500/70" : "hover:border-emerald-500/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
                      <TrendingUp className="h-3 w-3" /> Core Active
                    </span>
                    <span className="text-xs text-zinc-500 font-mono tabular-nums">
                      {nonArchivedItems.filter((i) => i.expense.active === 1).length} items
                    </span>
                  </div>
                  <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
                    {formatINR(totals.core, true)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Essential recurring bills, EMIs &amp; living baseline
                  </p>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => setTierFilter(tierFilter === 2 ? "all" : 2)}
                  className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
                    tierFilter === 2 ? "ring-2 ring-amber-500/70" : "hover:border-amber-500/30"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
                      <Sparkles className="h-3 w-3" /> Periodic / Invest
                    </span>
                    <span className="text-xs text-zinc-500 font-mono tabular-nums">
                      {nonArchivedItems.filter((i) => i.expense.active === 2).length} items
                    </span>
                  </div>
                  <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-white">
                    {formatINR(totals.periodic, true)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    Gold, silver, chit &amp; periodic household outlays
                  </p>
                </motion.button>

                <motion.button
                  type="button"
                  whileTap={{ scale: 0.985 }}
                  onClick={() => setTierFilter(tierFilter === 0 ? "all" : 0)}
                  className={`obsidian-card text-left rounded-2xl p-4 transition-all ${
                    tierFilter === 0 ? "ring-2 ring-zinc-400/70" : "hover:border-white/20"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-500/15 border border-zinc-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
                      <PauseCircle className="h-3 w-3" /> Paused
                    </span>
                    <span className="text-xs text-zinc-500 font-mono tabular-nums">
                      {nonArchivedItems.filter((i) => i.expense.active === 0).length} items
                    </span>
                  </div>
                  <div className="mt-2.5 text-xl sm:text-2xl font-bold font-mono tabular-nums text-zinc-200">
                    {formatINR(totals.paused, true)}
                  </div>
                  <p className="mt-1 text-xs text-zinc-400">
                    On-hold, optional, or completed EMI items
                  </p>
                </motion.button>
              </div>

              {/* Live / Seeded Capped Modes Strip */}
              {dynamicModes.modes.some((m) => m.monthly_limit > 0) && (
                <div className="rounded-2xl bg-[#0D0D0F]/70 border border-white/[0.07] p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    <span>
                      {dynamicModes.isDynamic ? `Live Caps (${selectedMonth})` : "Seeded Caps"}
                    </span>
                    <span className="text-zinc-500 font-normal normal-case">Tap to filter</span>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap">
                    {dynamicModes.modes
                      .filter((m) => m.monthly_limit > 0)
                      .map((m) => {
                        const pct = Math.min(100, Math.round((m.amount_used / m.monthly_limit) * 100));
                        const hex = getTagColorHex(tagColorMap, m.name);
                        const pillStyle = getTagPillStyle(hex);
                        return (
                          <button
                            key={m.id}
                            type="button"
                            onClick={() => setModeFilter(modeFilter === m.name ? "all" : m.name)}
                            style={
                              modeFilter === m.name
                                ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                                : pillStyle
                            }
                            className="max-w-full min-w-0 rounded-lg px-2.5 py-1.5 text-[11px] font-mono tabular-nums border transition flex items-center gap-1.5 hover:brightness-110"
                          >
                            <span className="h-1.5 w-1.5 rounded-full shrink-0" style={{ backgroundColor: hex }} />
                            <span className="font-sans font-semibold truncate">{m.name}</span>
                            <span className={`tabular-nums shrink-0 ${pct > 80 ? "text-rose-400" : "text-zinc-200"}`}>
                              {formatINR(m.amount_used)}/{formatINR(m.monthly_limit)}
                            </span>
                          </button>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Category Donut & Bar Breakdown */}
              <CategoryChart
                slices={categorySlices}
                selectedCategory={categoryFilter}
                onSelectCategory={(cat) => {
                  setCategoryFilter(cat);
                  setDialerCategory(cat || "All");
                }}
              />
      </BottomSheet>

      {/* Filters & Tag Colors Slide-Up Sheet */}
      <BottomSheet
        open={showFiltersModal}
        onClose={() => setShowFiltersModal(false)}
        maxWidthClass="max-w-lg"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
        ariaLabel="Filters and tag colors"
      >
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-9 w-9 rounded-xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
                    <SlidersHorizontal className="h-4 w-4 text-emerald-400" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-white">Filters &amp; Tag Colors</h3>
                    <p className="text-xs text-zinc-400">
                      Refine by tier, payment status, mode, or tag styling
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowFiltersModal(false)}
                  aria-label="Close filters"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Tier Filter */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Expense Tier
                </div>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { key: "all", label: "All Tiers" },
                    { key: 1, label: "Core" },
                    { key: 2, label: "Periodic" },
                    { key: 0, label: "Paused" },
                  ].map((tab) => (
                    <button
                      key={String(tab.key)}
                      type="button"
                      onClick={() => setTierFilter(tab.key as number | "all")}
                      className={`min-h-[40px] rounded-xl px-2.5 py-1.5 text-xs font-semibold border transition ${
                        tierFilter === tab.key
                          ? "bg-white/15 text-white border-white/25"
                          : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Status Filter */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Status
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {(["all", "paid", "pending"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold capitalize border transition ${
                        statusFilter === st
                          ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/35"
                          : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setStatusFilter(statusFilter === "archived" ? "all" : "archived")
                    }
                    className={`min-h-[40px] inline-flex items-center justify-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                      statusFilter === "archived"
                        ? "bg-amber-500/20 text-amber-300 border-amber-500/35"
                        : "bg-white/[0.03] text-zinc-400 border-white/[0.06] hover:text-zinc-200"
                    }`}
                  >
                    <Archive className="h-3.5 w-3.5" />
                    Archived ({archivedItems.length})
                  </button>
                </div>
              </div>

              {/* Payment Mode Filter Chips */}
              <div className="space-y-2">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  Payment Mode
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {MODE_QUICK_FILTERS.map((chip) => {
                    const active = modeFilter === chip.key;
                    if (chip.key === "all") {
                      return (
                        <button
                          key={chip.key}
                          type="button"
                          onClick={() => setModeFilter("all")}
                          className={`min-h-[40px] rounded-full px-3 py-1 text-xs font-semibold border transition ${
                            active
                              ? "bg-white/15 border-white/30 text-white"
                              : "bg-white/[0.03] border-white/[0.07] text-zinc-400 hover:text-zinc-200"
                          }`}
                        >
                          {chip.label}
                        </button>
                      );
                    }
                    const hex = getTagColorHex(tagColorMap, chip.key);
                    const pillStyle = getTagPillStyle(hex);
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() => setModeFilter(active ? "all" : chip.key)}
                        style={
                          active
                            ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                            : { ...pillStyle, opacity: 0.8 }
                        }
                        className="min-h-[40px] inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold border transition hover:opacity-100"
                      >
                        <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hex }} />
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* List Grouping & Tag Colors */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setGroupByCategory((v) => !v)}
                  className={`min-h-[42px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold border transition ${
                    groupByCategory
                      ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                      : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300"
                  }`}
                >
                  <span className="flex items-center gap-2">
                    {groupByCategory ? (
                      <Layers className="h-4 w-4" />
                    ) : (
                      <List className="h-4 w-4" />
                    )}
                    <span>List Grouping</span>
                  </span>
                  <span className="font-mono text-[11px]">
                    {groupByCategory ? "Grouped" : "Flat"}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowFiltersModal(false);
                    setShowTagColorsModal(true);
                  }}
                  className="min-h-[42px] flex items-center justify-between rounded-xl px-3.5 py-2.5 text-xs font-semibold border bg-[#0D0D0F] border-white/[0.08] text-zinc-200 hover:border-emerald-500/35 transition"
                >
                  <span className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-amber-400" />
                    <span>Tag Colors</span>
                  </span>
                  <span className="text-[11px] text-zinc-400">Customize</span>
                </button>
              </div>

              <div className="flex items-center justify-between gap-3 pt-2 border-t border-white/[0.06]">
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="min-h-[40px] rounded-xl px-3.5 py-2 text-xs font-semibold text-zinc-400 hover:text-white"
                >
                  Reset All
                </button>
                <button
                  type="button"
                  onClick={() => setShowFiltersModal(false)}
                  className="min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition"
                >
                  Done
                </button>
              </div>
      </BottomSheet>

      {/* Settle & Rollover Month Modal with Pre-Rollover Review */}
      <BottomSheet
        open={showSettleModal}
        onClose={() => setShowSettleModal(false)}
        maxWidthClass="max-w-2xl"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
        ariaLabel={`Settle ${selectedMonth} and rollover`}
      >
              <div className="flex items-center justify-between">
                <div>
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    Month Close &amp; Rollover
                  </span>
                  <h3 className="text-lg font-bold text-white mt-0.5">
                    Settle {selectedMonth} → {nextMonthCandidate}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSettleModal(false)}
                  aria-label="Close settle modal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5">
                  <div className="text-xs text-emerald-300 font-medium">Paid in {selectedMonth}</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                    {formatINR(monthProgress.paidAmount)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    {monthProgress.paidCount} active items settled
                  </div>
                </div>
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5">
                  <div className="text-xs text-amber-300 font-medium">Still Pending</div>
                  <div className="text-xl font-bold font-mono tabular-nums text-white mt-1">
                    {formatINR(monthProgress.pendingAmount)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                    {monthProgress.pendingCount} items unpaid
                  </div>
                </div>
              </div>

              {/* Pre-Rollover Review & Adjust List */}
              <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-zinc-300">
                    Review &amp; Adjust Items for {nextMonthCandidate}
                  </div>
                  <span className="text-[11px] text-zinc-500 font-mono tabular-nums">
                    {rolloverReviewItems.length} active
                  </span>
                </div>
                <div className="max-h-64 overflow-y-auto space-y-2 pr-1">
                  {rolloverReviewItems.map((item) => {
                    const draft = rolloverDrafts[item.expense.id] || {
                      amount: item.effectiveAmount,
                      isArchived: item.isArchived,
                    };
                    return (
                      <div
                        key={item.expense.id}
                        className={`rounded-xl border p-2.5 flex items-center justify-between gap-2.5 ${
                          draft.isArchived
                            ? "bg-white/[0.02] border-white/[0.05] opacity-55"
                            : "bg-[#16161A] border-white/[0.08]"
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-white truncate">
                            {item.expense.expense}
                          </div>
                          <div className="text-[10px] text-zinc-500">
                            {item.expense.category} · {item.expense.mode || "Unassigned"}
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="flex items-center rounded-lg bg-[#0D0D0F] border border-white/15 px-2 py-1">
                            <span className="text-xs font-mono text-zinc-400 mr-1">₹</span>
                            <input
                              type="number"
                              inputMode="decimal"
                              step="0.01"
                              min="0"
                              value={draft.amount}
                              onChange={(e) => {
                                const val = parseFloat(e.target.value);
                                setRolloverDrafts((prev) => ({
                                  ...prev,
                                  [item.expense.id]: {
                                    ...draft,
                                    amount: Number.isNaN(val) ? 0 : val,
                                  },
                                }));
                              }}
                              className="w-20 bg-transparent text-xs font-mono tabular-nums font-bold text-white text-right focus:outline-none"
                            />
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              setRolloverDrafts((prev) => ({
                                ...prev,
                                [item.expense.id]: { ...draft, isArchived: !draft.isArchived },
                              }))
                            }
                            className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold border transition ${
                              draft.isArchived
                                ? "bg-amber-500/20 border-amber-500/40 text-amber-300"
                                : "bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white"
                            }`}
                          >
                            {draft.isArchived ? "Skipped" : "Archive"}
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-zinc-400 leading-relaxed">
                Settling marks <strong className="text-white">{selectedMonth}</strong> closed and
                carries unarchived items forward into{" "}
                <strong className="text-emerald-400">{nextMonthCandidate}</strong> with the amounts
                above.
              </p>

              <div className="flex gap-2.5 justify-end">
                <button
                  onClick={() => setShowSettleModal(false)}
                  className="rounded-xl px-4 py-2.5 text-xs font-semibold text-zinc-400 hover:text-white"
                >
                  Cancel
                </button>
                <button
                  onClick={handleConfirmSettleRollover}
                  disabled={settling}
                  className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition active:scale-95 disabled:opacity-50"
                >
                  {settling ? "Rolling over..." : `Settle & Open ${nextMonthCandidate}`}
                </button>
              </div>
      </BottomSheet>

      {/* Scoped Delete Confirmation Modal */}
      <BottomSheet
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        maxWidthClass="max-w-md"
        backdropClassName="bg-black/80 backdrop-blur-sm"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-2xl p-5 space-y-4"
        ariaLabel="Delete expense confirmation"
      >
        {deleteTarget && (
          <>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-rose-400">
                    Scoped Delete
                  </span>
                  <h3 className="text-base font-bold text-white mt-0.5">
                    Remove &ldquo;{deleteTarget.expense.expense}&rdquo;?
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  aria-label="Close delete confirmation"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <p className="text-xs text-zinc-400 leading-relaxed">
                Choose whether to remove this expense only for{" "}
                <strong className="text-white">{selectedMonth}</strong> or end it from{" "}
                <strong className="text-white">{selectedMonth}</strong> onward while preserving
                earlier historical months.
              </p>

              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleDeleteMonthOnly}
                  className="w-full text-left rounded-xl bg-white/[0.04] hover:bg-white/[0.08] border border-white/[0.1] p-3.5 transition"
                >
                  <div className="text-xs font-bold text-white">
                    Delete only in {selectedMonth}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    Cleans up {selectedMonth} only; other past and future months remain untouched.
                  </div>
                </button>

                <button
                  type="button"
                  onClick={handleDeleteMonthAndFuture}
                  className="w-full text-left rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 p-3.5 transition"
                >
                  <div className="text-xs font-bold text-rose-300">
                    Delete in {selectedMonth} &amp; Future Months
                  </div>
                  <div className="text-[11px] text-rose-200/75 mt-0.5">
                    Removes from {selectedMonth} onward and excludes from future rollovers; earlier
                    history stays intact.
                  </div>
                </button>
              </div>
          </>
        )}
      </BottomSheet>

      {/* Add Expense Modal (with Dropdown Selectors) */}
      <BottomSheet
        open={showAddModal}
        onClose={() => setShowAddModal(false)}
        onSubmit={handleAddExpense}
        maxWidthClass="max-w-md"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-2xl p-5 space-y-4"
        ariaLabel="Add local expense"
      >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Add Local Expense</h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  aria-label="Close add expense modal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="space-y-3">
                <div>
                  <label className="text-[11px] text-zinc-400">Expense Name</label>
                  <input
                    required
                    placeholder="e.g. Broadband"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Amount (₹)</label>
                    <input
                      required
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      placeholder="0.00"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Category</label>
                    <div className="mt-1">
                      <FinTrackSelect
                        label="Category"
                        value={newCategory}
                        onChange={setNewCategory}
                        options={categoryOptions.map((cat) => ({
                          value: cat,
                          label: cat,
                          swatch: getCategoryColor(cat),
                        }))}
                      />
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Payment Mode</label>
                    <div className="mt-1">
                      <FinTrackSelect
                        label="Payment Mode"
                        value={newMode}
                        onChange={setNewMode}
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
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Tier</label>
                    <div className="mt-1">
                      <FinTrackSelect
                        label="Tier"
                        value={String(newActive)}
                        onChange={(val) => setNewActive(Number(val))}
                        options={[
                          { value: "1", label: "Core Active (1)", swatch: "#10B981" },
                          { value: "2", label: "Periodic / Invest (2)", swatch: "#F59E0B" },
                          { value: "0", label: "Paused (0)", swatch: "#71717A" },
                        ]}
                      />
                    </div>
                  </div>
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400">Wallet / Remarks</label>
                  <input
                    placeholder="e.g. AmazonPay, PayzApp, Mobikwik"
                    value={newRemarks}
                    onChange={(e) => setNewRemarks(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition"
              >
                Save Offline &amp; Queue Sync
              </button>
      </BottomSheet>

      {/* Mobile Expense Quick-Actions & Amount Edit Sheet */}
      <BottomSheet
        open={Boolean(actionTarget)}
        onClose={() => setActionTarget(null)}
        maxWidthClass="max-w-md"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
        ariaLabel="Expense quick actions"
      >
        {actionTarget && (
          <>
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
                    {actionTarget.expense.category} · {selectedMonth}
                  </div>
                  <h3 className="text-base font-bold text-white truncate mt-0.5">
                    {actionTarget.expense.expense}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setActionTarget(null)}
                  aria-label="Close expense actions"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleSaveActionAmount} className="space-y-2">
                <label className="text-[11px] text-zinc-400 block">
                  Amount for {selectedMonth} (₹)
                </label>
                <div className="flex items-center gap-2">
                  <div className="flex-1 min-w-0 flex items-center rounded-xl bg-[#0D0D0F] border border-white/15 px-3 min-h-[42px]">
                    <span className="text-sm font-mono text-zinc-400 mr-1.5">₹</span>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.01"
                      min="0"
                      value={actionAmountDraft}
                      onChange={(e) => setActionAmountDraft(e.target.value)}
                      className="w-full bg-transparent text-base font-bold font-mono tabular-nums text-white focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="cursor-pointer min-h-[42px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 transition"
                  >
                    Save ₹
                  </button>
                </div>
              </form>

              <div className="grid grid-cols-1 gap-2 pt-1">
                <button
                  type="button"
                  onClick={async () => {
                    const target = actionTarget;
                    setActionTarget(null);
                    await handleCycleActive(target.expense);
                  }}
                  className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-zinc-200"
                >
                  <span>Cycle Tier (Core / Periodic / Paused)</span>
                  <span className="font-mono text-emerald-400">
                    {(ACTIVE_TIER_META[actionTarget.expense.active] || ACTIVE_TIER_META[1]).short}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={async () => {
                    const target = actionTarget;
                    setActionTarget(null);
                    await handleToggleArchive(target);
                  }}
                  className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3.5 py-2.5 text-xs font-semibold text-zinc-200"
                >
                  <span>
                    {actionTarget.isArchived
                      ? `Unarchive in ${selectedMonth}`
                      : `Archive for ${selectedMonth}`}
                  </span>
                  {actionTarget.isArchived ? (
                    <ArchiveRestore className="h-4 w-4 text-amber-300" />
                  ) : (
                    <Archive className="h-4 w-4 text-zinc-400" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    const target = actionTarget;
                    setActionTarget(null);
                    setDeleteTarget(target);
                  }}
                  className="cursor-pointer min-h-[42px] w-full flex items-center justify-between rounded-xl bg-rose-500/10 border border-rose-500/30 px-3.5 py-2.5 text-xs font-semibold text-rose-300"
                >
                  <span>Delete Expense...</span>
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
          </>
        )}
      </BottomSheet>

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
