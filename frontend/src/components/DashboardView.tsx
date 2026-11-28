"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Flame,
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
  toggleMonthlyPaidLocal,
  type ExpenseRecord,
  type MonthlyRecord,
} from "@/lib/db";
import {
  ACTIVE_TIER_META,
  MONTHS_ORDER,
  formatINR,
  getCategoryColor,
  getDefaultMonth,
  nowUtcIso,
} from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { CategoryChart, type CategorySlice } from "./CategoryChart";

export function DashboardView() {
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [selectedMonth, setSelectedMonth] = useState<string>(getDefaultMonth);
  const [tierFilter, setTierFilter] = useState<number | "all">("all");
  const [categoryFilter, setCategoryFilter] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | "paid" | "pending">("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);

  // Add Expense form state
  const [newName, setNewName] = useState("");
  const [newCategory, setNewCategory] = useState("Bills");
  const [newAmount, setNewAmount] = useState("");
  const [newMode, setNewMode] = useState("SBI Cashback CC");
  const [newActive, setNewActive] = useState<number>(1);
  const [newRemarks, setNewRemarks] = useState("");

  const loadData = useCallback(async () => {
    const [exps, mrs] = await Promise.all([
      db.expenses.where("is_deleted").equals(0).sortBy("row_order"),
      db.monthly_records.where("is_deleted").equals(0).toArray(),
    ]);
    setExpenses(exps);
    setMonthlyRecords(mrs);
    setLoading(false);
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
    for (const e of activeItems) {
      totalActiveAmount += e.amount;
      const rec = monthStatusMap.get(e.id);
      if (rec?.is_paid) {
        paidCount += 1;
        paidAmount += e.amount;
      }
    }
    return {
      totalItems: activeItems.length,
      paidCount,
      paidAmount,
      totalActiveAmount,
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

  const filteredExpenses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return expenses.filter((e) => {
      if (tierFilter !== "all" && e.active !== tierFilter) return false;
      if (categoryFilter && e.category !== categoryFilter) return false;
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
  }, [expenses, tierFilter, categoryFilter, statusFilter, search, monthStatusMap]);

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

  const stepMonth = (dir: -1 | 1) => {
    const idx = (MONTHS_ORDER as readonly string[]).indexOf(selectedMonth);
    const nextIdx = Math.min(MONTHS_ORDER.length - 1, Math.max(0, idx + dir));
    setSelectedMonth(MONTHS_ORDER[nextIdx]);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Personal Cashflow Ledger
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
            Monthly Expense Command
          </h1>
        </div>
        <div className="flex items-center gap-2.5">
          <div className="obsidian-card rounded-xl px-3.5 py-2 flex items-center gap-2">
            <Flame className="h-4 w-4 text-amber-400" />
            <div className="text-xs">
              <span className="text-zinc-400">All Tiers: </span>
              <span className="font-mono font-bold text-white">{formatINR(totals.grand, true)}</span>
            </div>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs px-3.5 py-2.5 transition active:scale-95 shadow-lg shadow-emerald-500/20"
          >
            <Plus className="h-4 w-4" />
            Add Expense
          </button>
        </div>
      </div>

      {/* 3-Way Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        {/* Core Active */}
        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 1 ? "all" : 1)}
          className={`obsidian-card text-left rounded-2xl p-5 transition-all relative overflow-hidden ${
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
            Essential recurring bills, EMIs & living baseline
          </p>
        </motion.button>

        {/* Periodic / Investment */}
        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 2 ? "all" : 2)}
          className={`obsidian-card text-left rounded-2xl p-5 transition-all relative overflow-hidden ${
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
            Gold, silver, chit & periodic household outlays
          </p>
        </motion.button>

        {/* Paused */}
        <motion.button
          whileTap={{ scale: 0.985 }}
          onClick={() => setTierFilter(tierFilter === 0 ? "all" : 0)}
          className={`obsidian-card text-left rounded-2xl p-5 transition-all relative overflow-hidden ${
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

      {/* Month Selector & Duolingo-style Progress Bar */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Calendar className="h-4 w-4 text-emerald-400" />
            <span className="text-sm font-semibold text-white">
              Month Tracker: <span className="text-emerald-400 font-mono">{selectedMonth}</span>
            </span>
            <span className="text-xs text-zinc-400">
              ({monthProgress.paidCount}/{monthProgress.totalItems} active paid)
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-xs font-mono text-emerald-400 font-semibold">
              {formatINR(monthProgress.paidAmount)} paid
            </span>
            <span className="text-xs text-zinc-600">/</span>
            <span className="text-xs font-mono text-zinc-400">
              {formatINR(monthProgress.totalActiveAmount)}
            </span>
            <div className="flex items-center gap-1 ml-2">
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

        {/* Scrollable Month Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {MONTHS_ORDER.map((m) => {
            const active = m === selectedMonth;
            return (
              <button
                key={m}
                onClick={() => setSelectedMonth(m)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-mono font-medium transition ${
                  active
                    ? "bg-emerald-500 text-black font-bold shadow-md shadow-emerald-500/25"
                    : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
                }`}
              >
                {m}
              </button>
            );
          })}
        </div>
      </div>

      {/* Category Donut & Bar Breakdown */}
      <CategoryChart
        slices={categorySlices}
        selectedCategory={categoryFilter}
        onSelectCategory={setCategoryFilter}
      />

      {/* Expense Ledger */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {[
              { key: "all", label: "All Tiers" },
              { key: 1, label: "Core Active" },
              { key: 2, label: "Periodic" },
              { key: 0, label: "Paused" },
            ].map((tab) => (
              <button
                key={String(tab.key)}
                onClick={() => setTierFilter(tab.key as number | "all")}
                className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                  tierFilter === tab.key
                    ? "bg-white/15 text-white border border-white/20"
                    : "bg-white/[0.03] text-zinc-400 border border-transparent hover:text-zinc-200"
                }`}
              >
                {tab.label}
              </button>
            ))}

            <div className="h-4 w-px bg-white/10 mx-1 hidden sm:block" />

            {(["all", "paid", "pending"] as const).map((st) => (
              <button
                key={st}
                onClick={() => setStatusFilter(st)}
                className={`rounded-xl px-2.5 py-1.5 text-xs font-medium capitalize transition ${
                  statusFilter === st
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/30"
                    : "bg-white/[0.03] text-zinc-500 hover:text-zinc-300"
                }`}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-64">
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

        {loading ? (
          <div className="py-12 text-center text-sm text-zinc-500">Loading local ledger...</div>
        ) : filteredExpenses.length === 0 ? (
          <div className="py-12 text-center text-sm text-zinc-500">
            No expenses match the current filters.
          </div>
        ) : (
          <div className="divide-y divide-white/[0.05]">
            {filteredExpenses.map((item) => {
              const rec = monthStatusMap.get(item.id);
              const isPaid = Boolean(rec?.is_paid);
              const tier = ACTIVE_TIER_META[item.active] || ACTIVE_TIER_META[1];
              const catColor = getCategoryColor(item.category);

              return (
                <div
                  key={item.id}
                  className="py-3.5 flex items-center justify-between gap-3 hover:bg-white/[0.02] -mx-2 px-2 rounded-xl transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    {/* One-tap Paid Toggle */}
                    <motion.button
                      whileTap={{ scale: 0.85 }}
                      onClick={() => handleTogglePaid(item.id)}
                      className={`shrink-0 h-9 w-9 rounded-xl flex items-center justify-center border transition-all ${
                        isPaid
                          ? "bg-emerald-500 border-emerald-400 text-black shadow-md shadow-emerald-500/25"
                          : "bg-[#0D0D0F] border-white/15 text-zinc-600 hover:border-emerald-500/50"
                      }`}
                      title={`Toggle ${selectedMonth} paid status`}
                    >
                      <Check className={`h-4 w-4 stroke-[3] ${isPaid ? "opacity-100" : "opacity-25"}`} />
                    </motion.button>

                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-sm font-semibold truncate ${
                            isPaid ? "text-zinc-300" : "text-white"
                          }`}
                        >
                          {item.expense}
                        </span>
                        <span
                          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-medium bg-white/[0.04] text-zinc-300 border border-white/[0.06]"
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full"
                            style={{ backgroundColor: catColor }}
                          />
                          {item.category}
                        </span>
                        <button
                          onClick={() => handleCycleActive(item)}
                          title="Tap to cycle Core / Periodic / Paused"
                          className={`rounded-md px-1.5 py-0.5 text-[10px] font-semibold border ${tier.bgClass} ${tier.colorClass}`}
                        >
                          {tier.short}
                        </button>
                      </div>

                      <div className="flex items-center gap-2 mt-1 text-[11px] text-zinc-500 flex-wrap">
                        {item.mode && (
                          <span className="text-zinc-400 font-medium">{item.mode}</span>
                        )}
                        {item.remarks && (
                          <span className="text-zinc-500">· via {item.remarks}</span>
                        )}
                        {item.renewal_note && (
                          <span className="text-amber-400/90">· {item.renewal_note}</span>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="text-sm sm:text-base font-bold font-mono text-white">
                      {formatINR(item.amount)}
                    </div>
                    <div
                      className={`text-[11px] font-medium ${
                        isPaid ? "text-emerald-400" : "text-zinc-500"
                      }`}
                    >
                      {isPaid ? `Done · ${selectedMonth}` : "Pending"}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Expense Modal */}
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
                <input
                  required
                  placeholder="Expense name (e.g. Broadband)"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                />
                <div className="grid grid-cols-2 gap-3">
                  <input
                    required
                    type="number"
                    step="0.01"
                    placeholder="Amount (₹)"
                    value={newAmount}
                    onChange={(e) => setNewAmount(e.target.value)}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white font-mono"
                  />
                  <input
                    placeholder="Category"
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value)}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    placeholder="Payment Mode"
                    value={newMode}
                    onChange={(e) => setNewMode(e.target.value)}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  />
                  <select
                    value={newActive}
                    onChange={(e) => setNewActive(Number(e.target.value))}
                    className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                  >
                    <option value={1}>Core Active (1)</option>
                    <option value={2}>Periodic / Invest (2)</option>
                    <option value={0}>Paused (0)</option>
                  </select>
                </div>
                <input
                  placeholder="Remarks (e.g. AmazonPay)"
                  value={newRemarks}
                  onChange={(e) => setNewRemarks(e.target.value)}
                  className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm text-white"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition"
              >
                Save Offline & Queue Sync
              </button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
