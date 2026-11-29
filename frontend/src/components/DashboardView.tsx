"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowRight,
  Calendar,
  CalendarCheck2,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flame,
  Layers,
  List,
  Lock,
  Palette,
  PauseCircle,
  Plus,
  Search,
  Sparkles,
  TrendingUp,
  X,
} from "lucide-react";
import {
  db,
  saveExpenseLocal,
  settleAndRolloverMonthLocal,
  toggleMonthlyPaidLocal,
  type ExpenseRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type PaymentModeRecord,
  type TagColorRecord,
} from "@/lib/db";
import { buildTagColorMap, getTagColorHex, getTagPillStyle } from "@/lib/colors";
import {
  computeDynamicModesForMonth,
  getSortedMonthLabels,
  getStoredActiveMonth,
  setStoredActiveMonth,
  syncPaymentModesForMonthInDexie,
} from "@/lib/finance";
import {
  ACTIVE_TIER_META,
  formatINR,
  getCategoryColor,
  getNextMonthLabel,
  nowUtcIso,
  parseRenewalCountdown,
} from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { CategoryChart, type CategorySlice } from "./CategoryChart";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";
import { TagColorModal } from "./TagColorModal";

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
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [groupByCategory, setGroupByCategory] = useState(false);
  const [collapsedCategories, setCollapsedCategories] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showSettleModal, setShowSettleModal] = useState(false);
  const [showTagColorsModal, setShowTagColorsModal] = useState(false);
  const [settling, setSettling] = useState(false);
  const guide = useSectionGuide("dashboard");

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
      db.monthly_records.where("is_deleted").equals(0).toArray(),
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

  const orderedMonths = useMemo(() => getSortedMonthLabels(monthsMeta), [monthsMeta]);
  const monthMetaMap = useMemo(() => {
    const map = new Map<string, MonthMetaRecord>();
    for (const m of monthsMeta) map.set(m.month, m);
    return map;
  }, [monthsMeta]);

  const selectMonth = (month: string) => {
    setSelectedMonth(month);
    setStoredActiveMonth(month);
  };

  const categoryOptions = useMemo(() => {
    const set = new Set<string>(DEFAULT_CATEGORIES);
    for (const e of expenses) {
      if (e.category?.trim()) set.add(e.category.trim());
    }
    return Array.from(set);
  }, [expenses]);

  const monthStatusMap = useMemo(() => {
    const map = new Map<string, MonthlyRecord>();
    for (const r of monthlyRecords) {
      if (r.month === selectedMonth) {
        map.set(r.expense_id, r);
      }
    }
    return map;
  }, [monthlyRecords, selectedMonth]);

  const totals = useMemo(() => {
    let core = 0;
    let periodic = 0;
    let paused = 0;
    for (const e of expenses) {
      if (e.active === 1) core += e.amount;
      else if (e.active === 2) periodic += e.amount;
      else paused += e.amount;
    }
    return {
      core: Math.round(core * 100) / 100,
      periodic: Math.round(periodic * 100) / 100,
      paused: Math.round(paused * 100) / 100,
      grand: Math.round((core + periodic + paused) * 100) / 100,
    };
  }, [expenses]);

  const monthProgress = useMemo(() => {
    const activeItems = expenses.filter((e) => e.active === 1 || e.active === 2);
    let paidCount = 0;
    let paidAmount = 0;
    let totalActiveAmount = 0;
    const paidList: ExpenseRecord[] = [];
    const pendingList: ExpenseRecord[] = [];
    for (const e of activeItems) {
      totalActiveAmount += e.amount;
      const rec = monthStatusMap.get(e.id);
      if (rec?.is_paid) {
        paidCount += 1;
        paidAmount += e.amount;
        paidList.push(e);
      } else {
        pendingList.push(e);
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
      pct: activeItems.length > 0 ? Math.round((paidCount / activeItems.length) * 100) : 0,
    };
  }, [expenses, monthStatusMap]);

  const categorySlices: CategorySlice[] = useMemo(() => {
    const base = tierFilter === "all" ? expenses : expenses.filter((e) => e.active === tierFilter);
    const map = new Map<string, CategorySlice>();
    for (const e of base) {
      const cat = e.category || "Other";
      const existing = map.get(cat) || { category: cat, total: 0, count: 0 };
      existing.total = Math.round((existing.total + e.amount) * 100) / 100;
      existing.count += 1;
      map.set(cat, existing);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [expenses, tierFilter]);

  const dynamicModes = useMemo(
    () => computeDynamicModesForMonth(paymentModes, expenses, monthlyRecords, selectedMonth),
    [paymentModes, expenses, monthlyRecords, selectedMonth]
  );

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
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
      const rec = monthStatusMap.get(e.id);
      const isPaid = Boolean(rec?.is_paid);
      if (statusFilter === "paid" && !isPaid) return false;
      if (statusFilter === "pending" && isPaid) return false;
      if (q) {
        const hay = `${e.expense} ${e.category} ${e.mode} ${e.remarks} ${e.renewal_note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [expenses, tierFilter, categoryFilter, modeFilter, statusFilter, search, monthStatusMap]);

  const groupedExpenses = useMemo(() => {
    const map = new Map<string, { category: string; items: ExpenseRecord[]; subtotal: number }>();
    for (const item of filteredExpenses) {
      const cat = item.category || "Other";
      let group = map.get(cat);
      if (!group) {
        group = { category: cat, items: [], subtotal: 0 };
        map.set(cat, group);
      }
      group.items.push(item);
      group.subtotal = Math.round((group.subtotal + item.amount) * 100) / 100;
    }
    return Array.from(map.values()).sort((a, b) => b.subtotal - a.subtotal);
  }, [filteredExpenses]);

  const handleTogglePaid = async (expenseId: string) => {
    const updated = await toggleMonthlyPaidLocal(expenseId, selectedMonth);
    setMonthlyRecords((prev) => {
      const idx = prev.findIndex((r) => r.expense_id === expenseId && r.month === selectedMonth);
      if (idx >= 0) {
        const copy = [...prev];
        copy[idx] = updated;
        return copy;
      }
      return [...prev, updated];
    });
    await syncPaymentModesForMonthInDexie(selectedMonth);
    const refreshedModes = await db.payment_modes.where("is_deleted").equals(0).sortBy("row_order");
    setPaymentModes(refreshedModes);
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) {
      syncWithServer(false).catch(() => {});
    }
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

  const handleConfirmSettleRollover = async () => {
    if (settling) return;
    setSettling(true);
    try {
      const res = await settleAndRolloverMonthLocal(selectedMonth);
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

  const stepMonth = (dir: -1 | 1) => {
    const idx = orderedMonths.indexOf(selectedMonth);
    if (idx < 0) return;
    const nextIdx = Math.min(orderedMonths.length - 1, Math.max(0, idx + dir));
    selectMonth(orderedMonths[nextIdx]);
  };

  const activeMonthMeta = monthMetaMap.get(selectedMonth);
  const nextMonthCandidate = getNextMonthLabel(selectedMonth);

  const renderExpenseRow = (item: ExpenseRecord) => {
    const rec = monthStatusMap.get(item.id);
    const isPaid = Boolean(rec?.is_paid);
    const tier = ACTIVE_TIER_META[item.active] || ACTIVE_TIER_META[1];
    const catColor = getCategoryColor(item.category);
    const renewal = parseRenewalCountdown(item.renewal_note);

    return (
      <div key={item.id}>
        {/* Desktop Structured Row */}
        <div className="hidden md:flex items-center justify-between gap-4 py-3 px-3 rounded-xl hover:bg-white/[0.03] transition relative overflow-hidden">
          <div
            className="absolute left-0 top-2 bottom-2 w-[3px] rounded-full"
            style={{ backgroundColor: catColor }}
          />
          <div className="flex items-center gap-3.5 min-w-0 pl-2 flex-1">
            <motion.button
              whileTap={{ scale: 0.88 }}
              onClick={() => handleTogglePaid(item.id)}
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

          <div className="flex items-center gap-4 shrink-0">
            <div className="text-right">
              <div className="text-base font-bold font-mono tabular-nums text-white">
                {formatINR(item.amount)}
              </div>
              <div className="text-[10px] text-zinc-500 font-mono">
                {item.charges > 0 ? `+${formatINR(item.charges)} fee` : selectedMonth}
              </div>
            </div>
            <button
              onClick={() => handleTogglePaid(item.id)}
              className={`min-w-[82px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition active:scale-95 ${
                isPaid
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : "bg-white/[0.04] border-white/[0.1] text-zinc-400 hover:text-white"
              }`}
            >
              {isPaid ? "Paid" : "Pending"}
            </button>
          </div>
        </div>

        {/* Mobile Touch-Optimized Card */}
        <motion.div
          whileTap={{ scale: 0.99 }}
          className="md:hidden rounded-2xl bg-[#0D0D0F]/90 border border-white/[0.07] p-3.5 relative overflow-hidden"
        >
          <div
            className="absolute left-0 top-0 bottom-0 w-1"
            style={{ backgroundColor: catColor }}
          />
          <div className="flex items-start justify-between gap-3 pl-2">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[15px] font-bold text-white leading-snug">{item.expense}</span>
                <button
                  onClick={() => handleCycleActive(item)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold border ${tier.bgClass} ${tier.colorClass}`}
                >
                  {tier.short}
                </button>
              </div>
              <div className="text-xs text-zinc-500 mt-0.5">{item.category}</div>

              {(item.mode || item.remarks || renewal) && (
                <div className="mt-2 flex items-center gap-1.5 flex-wrap text-xs">
                  {item.mode && (
                    <span
                      style={getTagPillStyle(getTagColorHex(tagColorMap, item.mode))}
                      className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    >
                      {item.mode}
                    </span>
                  )}
                  {item.mode && item.remarks && <ArrowRight className="h-3 w-3 text-zinc-600" />}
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
                </div>
              )}
            </div>

            <div className="text-right shrink-0 flex flex-col items-end gap-2">
              <div className="text-base font-bold font-mono tabular-nums text-white">
                {formatINR(item.amount)}
              </div>
              <motion.button
                whileTap={{ scale: 0.9 }}
                onClick={() => handleTogglePaid(item.id)}
                className={`min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition ${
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
    <div className="space-y-5 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 sm:gap-4 min-w-0">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Personal Cashflow Ledger
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5 truncate">
            Monthly Expense Command
          </h1>
        </div>
        <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto min-w-0">
          <GuideToggleButton open={guide.open} onClick={guide.toggle} />
          <div className="obsidian-card rounded-xl px-3 py-2 flex items-center gap-1.5 min-w-0 max-w-full">
            <Flame className="h-3.5 w-3.5 text-amber-400 shrink-0" />
            <div className="text-xs truncate">
              <span className="text-zinc-400">All: </span>
              <span className="font-mono font-bold text-white">{formatINR(totals.grand, true)}</span>
            </div>
            <HelpTip text="Combined monthly baseline across Core Active, Periodic/Investment, and Paused tiers." />
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="ml-auto sm:ml-0 flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs px-3 py-2 transition active:scale-95 shadow-lg shadow-emerald-500/20 shrink-0"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="Dashboard Quick Guide"
        items={[
          {
            title: "Expense Tiers (1 · 2 · 0)",
            desc: "Core Active (Tier 1) = essential monthly bills & EMIs. Periodic / Investment (Tier 2) = gold, silver, chit & household outlays. Paused (Tier 0) = optional or on-hold items.",
          },
          {
            title: "Budget Streak",
            desc: "Counts consecutive months (ending at the current month) where your paid Core Active spend stayed ≤ ₹96,810.25.",
          },
          {
            title: "Settle & Rollover Month",
            desc: "Closes the active month with a Paid vs. Pending summary and automatically creates the next month (e.g. Jan-27) with fresh Pending rows for all active expenses.",
          },
        ]}
      />

      {/* 3-Way Breakdown Cards (Horizontal snap-scroll carousel on mobile) */}
      <div className="flex sm:grid sm:grid-cols-3 w-full max-w-full overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-4 no-scrollbar pb-1 sm:pb-0">
        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 1 ? "all" : 1)}
          className={`w-[78vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card text-left rounded-2xl p-4 sm:p-5 transition-all relative overflow-hidden ${
            tierFilter === 1 ? "ring-2 ring-emerald-500/70" : "hover:border-emerald-500/30"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-400">
              <TrendingUp className="h-3 w-3" /> Core Active
            </span>
            <span className="text-xs text-zinc-500 font-mono">
              {expenses.filter((e) => e.active === 1).length} items
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono text-white">
            {formatINR(totals.core, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Essential recurring bills, EMIs &amp; living baseline
          </p>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 2 ? "all" : 2)}
          className={`w-[78vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card text-left rounded-2xl p-4 sm:p-5 transition-all relative overflow-hidden ${
            tierFilter === 2 ? "ring-2 ring-amber-500/70" : "hover:border-amber-500/30"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-amber-400">
              <Sparkles className="h-3 w-3" /> Periodic / Investment
            </span>
            <span className="text-xs text-zinc-500 font-mono">
              {expenses.filter((e) => e.active === 2).length} items
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono text-white">
            {formatINR(totals.periodic, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            Gold, silver, chit &amp; periodic household outlays
          </p>
        </motion.button>

        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 0 ? "all" : 0)}
          className={`w-[78vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card text-left rounded-2xl p-4 sm:p-5 transition-all relative overflow-hidden ${
            tierFilter === 0 ? "ring-2 ring-zinc-400/70" : "hover:border-white/20"
          }`}
        >
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-zinc-500/15 border border-zinc-500/30 px-2.5 py-0.5 text-[11px] font-semibold text-zinc-300">
              <PauseCircle className="h-3 w-3" /> Paused
            </span>
            <span className="text-xs text-zinc-500 font-mono">
              {expenses.filter((e) => e.active === 0).length} items
            </span>
          </div>
          <div className="mt-3 text-2xl sm:text-3xl font-bold font-mono text-zinc-200">
            {formatINR(totals.paused, true)}
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            On-hold, optional, or completed EMI items
          </p>
        </motion.button>
      </div>

      {/* Month Selector, Progress & Settle/Rollover */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4 w-full max-w-full min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 flex-wrap">
            <Calendar className="h-4 w-4 text-emerald-400" />
            <span className="text-sm font-semibold text-white">
              Month Tracker: <span className="text-emerald-400 font-mono">{selectedMonth}</span>
            </span>
            <HelpTip text="Tap any expense below to mark it Paid/Pending for this month. Paid items automatically update your Budget Streak and Rewards & Vouchers caps." />
            {activeMonthMeta?.status === "settled" && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-semibold text-emerald-300">
                <Lock className="h-2.5 w-2.5" /> Settled
              </span>
            )}
            <span className="text-xs text-zinc-400">
              ({monthProgress.paidCount}/{monthProgress.totalItems} active paid)
            </span>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
            <div className="text-xs font-mono">
              <span className="text-emerald-400 font-semibold">{formatINR(monthProgress.paidAmount)}</span>
              <span className="text-zinc-600"> / </span>
              <span className="text-zinc-400">{formatINR(monthProgress.totalActiveAmount)}</span>
            </div>

            <button
              onClick={() => setShowSettleModal(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-1.5 text-xs font-semibold text-amber-300 transition active:scale-95"
            >
              <CalendarCheck2 className="h-3.5 w-3.5" />
              Settle &amp; Rollover Month
            </button>

            <div className="flex items-center gap-1">
              <button
                onClick={() => stepMonth(-1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300"
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                onClick={() => stepMonth(1)}
                className="p-1.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.08] text-zinc-300"
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Tactile Progress Meter */}
        <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
          <motion.div
            initial={false}
            animate={{ width: `${monthProgress.pct}%` }}
            transition={{ type: "spring", stiffness: 260, damping: 28 }}
            className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-emerald-400 to-amber-400"
          />
        </div>

        {/* Scrollable Dynamic Month Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {orderedMonths.map((m) => {
            const active = m === selectedMonth;
            const meta = monthMetaMap.get(m);
            const isSettled = meta?.status === "settled";
            return (
              <button
                key={m}
                onClick={() => selectMonth(m)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-mono font-medium transition inline-flex items-center gap-1 ${
                  active
                    ? "bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/25"
                    : isSettled
                    ? "bg-emerald-500/10 text-emerald-300 border border-emerald-500/20 hover:bg-emerald-500/20"
                    : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                }`}
              >
                <span>{m}</span>
                {isSettled && !active && <Check className="h-3 w-3 text-emerald-400" />}
              </button>
            );
          })}
        </div>

        {/* Live Capped Mode Strip linked to Paid toggles */}
        {dynamicModes.modes.some((m) => m.monthly_limit > 0) && (
          <div className="pt-2 border-t border-white/[0.06] flex items-center gap-2 overflow-x-auto no-scrollbar">
            <span className="shrink-0 text-[11px] font-medium text-zinc-500">
              {dynamicModes.isDynamic ? `Live Caps (${selectedMonth}):` : "Seeded Caps:"}
            </span>
            {dynamicModes.modes
              .filter((m) => m.monthly_limit > 0)
              .map((m) => {
                const pct = Math.min(100, Math.round((m.amount_used / m.monthly_limit) * 100));
                const hex = getTagColorHex(tagColorMap, m.name);
                const pillStyle = getTagPillStyle(hex);
                return (
                  <button
                    key={m.id}
                    onClick={() => setModeFilter(modeFilter === m.name ? "all" : m.name)}
                    style={
                      modeFilter === m.name
                        ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                        : pillStyle
                    }
                    className="shrink-0 rounded-lg px-2.5 py-1 text-[11px] font-mono border transition flex items-center gap-1.5 hover:brightness-110"
                  >
                    <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hex }} />
                    <span className="font-sans font-semibold">{m.name}</span>
                    <span className={pct > 80 ? "text-rose-400" : "text-zinc-200"}>
                      {formatINR(m.amount_used)}/{formatINR(m.monthly_limit)}
                    </span>
                  </button>
                );
              })}
          </div>
        )}
      </div>

      {/* Category Donut & Bar Breakdown */}
      <CategoryChart
        slices={categorySlices}
        selectedCategory={categoryFilter}
        onSelectCategory={setCategoryFilter}
      />

      {/* Refined Expense Ledger */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4 w-full max-w-full min-w-0">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex flex-nowrap items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
            {[
              { key: "all", label: "All Tiers" },
              { key: 1, label: "Core" },
              { key: 2, label: "Periodic" },
              { key: 0, label: "Paused" },
            ].map((tab) => (
              <button
                key={String(tab.key)}
                onClick={() => setTierFilter(tab.key as number | "all")}
                className={`shrink-0 min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  tierFilter === tab.key
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-white/[0.03] text-zinc-400 border border-transparent hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="h-4 w-px bg-white/10 mx-1 shrink-0" />

            {(["all", "paid", "pending"] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`shrink-0 min-h-[36px] rounded-xl px-3 py-1.5 text-xs font-medium capitalize transition ${
                  statusFilter === st
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-white/[0.03] text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
            {/* Group by Category Toggle */}
            <button
              onClick={() => setGroupByCategory((v) => !v)}
              className={`shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border transition ${
                groupByCategory
                  ? "bg-emerald-500/20 border-emerald-500/35 text-emerald-300"
                  : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {groupByCategory ? <Layers className="h-3.5 w-3.5" /> : <List className="h-3.5 w-3.5" />}
              {groupByCategory ? "Grouped" : "Flat"}
            </button>

            {/* Tag Colors Customizer Button */}
            <button
              type="button"
              onClick={() => setShowTagColorsModal(true)}
              className="shrink-0 inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold border bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white hover:border-emerald-500/35 transition"
            >
              <Palette className="h-3.5 w-3.5 text-amber-400" />
              Tag Colors
            </button>

            <div className="relative flex-1 min-w-0 sm:w-60">
              <Search className="h-4 w-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expense, mode, note..."
                className="w-full rounded-xl bg-[#0D0D0F] border border-white/[0.08] pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>
        </div>

        {/* Payment Mode Quick-Filter Chips */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {MODE_QUICK_FILTERS.map((chip) => {
            const active = modeFilter === chip.key;
            if (chip.key === "all") {
              return (
                <button
                  key={chip.key}
                  onClick={() => setModeFilter("all")}
                  className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-semibold border transition ${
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
                onClick={() => setModeFilter(active ? "all" : chip.key)}
                style={
                  active
                    ? { ...pillStyle, boxShadow: `0 0 0 1px ${hex}` }
                    : { ...pillStyle, opacity: 0.78 }
                }
                className="shrink-0 inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold border transition hover:opacity-100"
              >
                <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: hex }} />
                {chip.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">Loading local ledger...</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No expenses match the current filters.
          </div>
        ) : groupByCategory ? (
          <div className="space-y-4">
            {groupedExpenses.map((group) => {
              const collapsed = Boolean(collapsedCategories[group.category]);
              const catColor = getCategoryColor(group.category);
              return (
                <div
                  key={group.category}
                  className="rounded-2xl bg-[#0D0D0F]/60 border border-white/[0.06] overflow-hidden"
                >
                  <button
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
                      <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-mono text-zinc-400">
                        {group.items.length} items
                      </span>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-mono font-bold text-emerald-400">
                        {formatINR(group.subtotal)}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-zinc-400 transition-transform ${
                          collapsed ? "-rotate-90" : ""
                        }`}
                      />
                    </div>
                  </button>
                  {!collapsed && (
                    <div className="p-2 sm:p-3 space-y-2 md:space-y-1">
                      {group.items.map(renderExpenseRow)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-2 md:space-y-0 md:divide-y md:divide-white/[0.05]">
            {filteredExpenses.map(renderExpenseRow)}
          </div>
        )}
      </div>

      {/* Settle & Rollover Month Modal */}
      <AnimatePresence>
        {showSettleModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              className="w-full max-w-lg obsidian-card rounded-2xl p-6 space-y-5"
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
                  onClick={() => setShowSettleModal(false)}
                  className="p-1 text-zinc-400 hover:text-white"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-3.5">
                  <div className="text-xs text-emerald-300 font-medium">Paid in {selectedMonth}</div>
                  <div className="text-xl font-bold font-mono text-white mt-1">
                    {formatINR(monthProgress.paidAmount)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {monthProgress.paidCount} active items settled
                  </div>
                </div>
                <div className="rounded-xl bg-amber-500/10 border border-amber-500/25 p-3.5">
                  <div className="text-xs text-amber-300 font-medium">Still Pending</div>
                  <div className="text-xl font-bold font-mono text-white mt-1">
                    {formatINR(monthProgress.pendingAmount)}
                  </div>
                  <div className="text-[11px] text-zinc-400 mt-0.5">
                    {monthProgress.pendingCount} items unpaid
                  </div>
                </div>
              </div>

              {monthProgress.pendingList.length > 0 && (
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 max-h-40 overflow-y-auto space-y-1.5">
                  <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider mb-1">
                    Pending Items Summary
                  </div>
                  {monthProgress.pendingList.map((p) => (
                    <div key={p.id} className="flex items-center justify-between text-xs">
                      <span className="text-zinc-300">{p.expense}</span>
                      <span className="font-mono text-amber-300">{formatINR(p.amount)}</span>
                    </div>
                  ))}
                </div>
              )}

              <p className="text-xs text-zinc-400 leading-relaxed">
                This will mark <strong className="text-white">{selectedMonth}</strong> as{" "}
                <span className="text-emerald-400 font-semibold">settled</span>, generate{" "}
                <strong className="text-white">{nextMonthCandidate}</strong> if needed, and create
                fresh <code className="font-mono text-zinc-300">Pending</code> tracking entries for all{" "}
                {monthProgress.totalItems} active expenses.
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
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Add Expense Modal (with Dropdown Selectors) */}
      <AnimatePresence>
        {showAddModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-4"
          >
            <motion.form
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 30, opacity: 0 }}
              onSubmit={handleAddExpense}
              className="w-full max-w-md obsidian-card rounded-2xl p-5 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white">Add Local Expense</h3>
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="p-1 text-zinc-400 hover:text-white"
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
                      step="0.01"
                      placeholder="0.00"
                      value={newAmount}
                      onChange={(e) => setNewAmount(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Category</label>
                    <select
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                    >
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] text-zinc-400">Payment Mode</label>
                    <select
                      value={newMode}
                      onChange={(e) => setNewMode(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                    >
                      {paymentModes.map((pm) => (
                        <option key={pm.id} value={pm.name}>
                          {pm.name}
                        </option>
                      ))}
                      <option value="">(Unassigned)</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-[11px] text-zinc-400">Tier</label>
                    <select
                      value={newActive}
                      onChange={(e) => setNewActive(Number(e.target.value))}
                      className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                    >
                      <option value={1}>Core Active (1)</option>
                      <option value={2}>Periodic / Invest (2)</option>
                      <option value={0}>Paused (0)</option>
                    </select>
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
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>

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
