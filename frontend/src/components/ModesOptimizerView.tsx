"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowUpRight,
  Calendar,
  Gift,
  History,
  Minus,
  Pencil,
  Plus,
  Sparkles,
  Tag,
  Ticket,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import {
  createWalletVoucherLocal,
  db,
  deleteWalletVoucherLocal,
  saveNoteVoucherLocal,
  savePaymentModeLocal,
  updateWalletBalanceLocal,
  type ExpenseRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type NoteVoucherRecord,
  type PaymentModeRecord,
  type TagColorRecord,
  type WalletHistoryLogRecord,
} from "@/lib/db";
import { buildTagColorMap, getTagColorHex, getTagPillStyle } from "@/lib/colors";
import {
  computeDynamicModesForMonth,
  getModeTxOffset,
  getSortedMonthLabels,
  getStoredActiveMonth,
  setModeTxOffset,
  setStoredActiveMonth,
} from "@/lib/finance";
import { formatINR, nowUtcIso } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";

const WALLET_PRESETS = [
  "BigBasket",
  "Myntra",
  "Nykaa",
  "Tata Play",
  "Amazon Pay",
  "PayzApp",
  "CRED Wallet",
] as const;

export function ModesOptimizerView() {
  const [modes, setModes] = useState<PaymentModeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [monthsMeta, setMonthsMeta] = useState<MonthMetaRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [walletLogs, setWalletLogs] = useState<WalletHistoryLogRecord[]>([]);
  const [tagColors, setTagColors] = useState<TagColorRecord[]>([]);
  const [activeMonth, setActiveMonth] = useState<string>(getStoredActiveMonth);
  const [newRuleText, setNewRuleText] = useState("");
  const [newRuleTitle, setNewRuleTitle] = useState("SBI Cashback CC");

  // Wallet & Voucher Manager state
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletBalance, setNewWalletBalance] = useState("5000");
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [editBalanceInput, setEditBalanceInput] = useState("");
  const [editBalanceNote, setEditBalanceNote] = useState("");
  const guide = useSectionGuide("rewards");

  const loadAll = useCallback(async () => {
    const [m, exps, mrs, mMeta, nv, tColors, wLogs] = await Promise.all([
      db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
      db.expenses.where("is_deleted").equals(0).toArray(),
      db.monthly_records.toArray(),
      db.months_meta.where("is_deleted").equals(0).toArray(),
      db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
      db.tag_colors.where("is_deleted").equals(0).toArray(),
      db.wallet_history_logs.where("is_deleted").equals(0).reverse().sortBy("changed_at"),
    ]);
    setModes(m);
    setExpenses(exps);
    setMonthlyRecords(mrs);
    setMonthsMeta(mMeta);
    setNotesVouchers(nv);
    setTagColors(tColors);
    setWalletLogs(wLogs);
  }, []);

  const tagColorMap = useMemo(() => buildTagColorMap(tagColors), [tagColors]);

  const orderedMonths = useMemo(() => getSortedMonthLabels(monthsMeta), [monthsMeta]);

  useEffect(() => {
    loadAll();
    const handler = () => loadAll();
    const monthHandler = () => setActiveMonth(getStoredActiveMonth());
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    window.addEventListener("fintrack:month-changed", monthHandler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
      window.removeEventListener("fintrack:month-changed", monthHandler);
    };
  }, [loadAll]);

  useEffect(() => {
    const closeTopOverlay = (): boolean => {
      if (selectedWalletId !== null) {
        setSelectedWalletId(null);
        return true;
      }
      if (showAddWallet) {
        setShowAddWallet(false);
        return true;
      }
      return false;
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeTopOverlay();
    };
    const handleAndroidBack = (e: Event) => {
      if (closeTopOverlay()) e.preventDefault();
    };
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [selectedWalletId, showAddWallet]);

  const handleSelectMonth = (m: string) => {
    setActiveMonth(m);
    setStoredActiveMonth(m);
  };

  const dynamicState = useMemo(
    () => computeDynamicModesForMonth(modes, expenses, monthlyRecords, activeMonth),
    [modes, expenses, monthlyRecords, activeMonth]
  );

  const effectiveModes = dynamicState.modes;

  const cappedModes = useMemo(
    () => effectiveModes.filter((m) => m.monthly_limit > 0),
    [effectiveModes]
  );

  const cashbackRules = useMemo(
    () => notesVouchers.filter((n) => n.kind === "cashback_rule" || n.kind === "card_note"),
    [notesVouchers]
  );

  const vouchers = useMemo(
    () => notesVouchers.filter((n) => n.kind === "voucher"),
    [notesVouchers]
  );

  const logsByWallet = useMemo(() => {
    const map = new Map<string, WalletHistoryLogRecord[]>();
    for (const log of walletLogs) {
      const arr = map.get(log.voucher_id) || [];
      arr.push(log);
      map.set(log.voucher_id, arr);
    }
    return map;
  }, [walletLogs]);

  const selectedWallet = useMemo(
    () => vouchers.find((v) => v.id === selectedWalletId) ?? null,
    [vouchers, selectedWalletId]
  );

  const selectedWalletLogs = useMemo(
    () => (selectedWallet ? logsByWallet.get(selectedWallet.id) || [] : []),
    [selectedWallet, logsByWallet]
  );

  const walletChart = useMemo(() => {
    if (!selectedWallet) return null;
    const chronological = [...selectedWalletLogs].reverse();
    const series =
      chronological.length > 0
        ? [
            { label: "Start", balance: chronological[0].previous_balance },
            ...chronological.map((l, idx) => ({
              label: l.month_label || `#${idx + 1}`,
              balance: l.new_balance,
            })),
          ]
        : [
            { label: "Pool", balance: selectedWallet.total_amount },
            { label: "Now", balance: selectedWallet.remaining_amount },
          ];

    const width = 480;
    const height = 150;
    const padX = 14;
    const padY = 14;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const maxVal = Math.max(1, ...series.map((s) => s.balance));
    const denom = Math.max(1, series.length - 1);

    const coords = series.map((pt, idx) => ({
      ...pt,
      x: padX + (idx / denom) * innerW,
      y: padY + innerH - (pt.balance / maxVal) * innerH,
    }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    return { width, height, coords, linePath, maxVal };
  }, [selectedWallet, selectedWalletLogs]);

  const openWalletModal = (wallet: NoteVoucherRecord) => {
    setSelectedWalletId(wallet.id);
    setEditBalanceInput(String(wallet.remaining_amount));
    setEditBalanceNote("");
  };

  const bumpTxCount = async (displayedMode: PaymentModeRecord, delta: number) => {
    if (displayedMode.tx_count + delta < 0) return;
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore unsupported vibration errors
      }
    }
    if (dynamicState.isDynamic) {
      const currentOffset = getModeTxOffset(activeMonth, displayedMode.id);
      setModeTxOffset(activeMonth, displayedMode.id, currentOffset + delta);
    }
    const storedMode = modes.find((m) => m.id === displayedMode.id) || displayedMode;
    const nextStoredCount = Math.max(0, displayedMode.tx_count + delta);
    await savePaymentModeLocal({
      ...storedMode,
      amount_used: displayedMode.amount_used,
      remaining_balance: displayedMode.remaining_balance,
      tx_count: nextStoredCount,
    });
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const adjustVoucherSpend = async (voucher: NoteVoucherRecord, deltaSpend: number) => {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore unsupported vibration errors
      }
    }
    const nextRemaining = Math.min(
      voucher.total_amount,
      Math.max(0, voucher.remaining_amount - deltaSpend)
    );
    const note =
      deltaSpend < 0 && nextRemaining === voucher.total_amount
        ? "Reset to pool balance"
        : deltaSpend > 0
        ? `Quick spend ₹${deltaSpend}`
        : "Balance adjustment";
    await updateWalletBalanceLocal(voucher, nextRemaining, activeMonth, note);
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newWalletName.trim();
    if (!name) return;
    const initialBal = Math.max(0, Number(newWalletBalance) || 0);
    await createWalletVoucherLocal(name, initialBal, notesVouchers.length, activeMonth);
    setNewWalletName("");
    setNewWalletBalance("5000");
    setShowAddWallet(false);
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleUpdateSelectedWalletBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWallet) return;
    const nextBal = Math.max(0, Number(editBalanceInput) || 0);
    await updateWalletBalanceLocal(selectedWallet, nextBal, activeMonth, editBalanceNote);
    setEditBalanceInput(String(nextBal));
    setEditBalanceNote("");
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleDeleteWallet = async (wallet: NoteVoucherRecord) => {
    await deleteWalletVoucherLocal(wallet);
    if (selectedWalletId === wallet.id) setSelectedWalletId(null);
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const addRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newRuleText.trim()) return;
    await saveNoteVoucherLocal({
      id: `nv-rule-${Date.now()}`,
      row_order: notesVouchers.length,
      kind: "cashback_rule",
      title: newRuleTitle.trim() || "Routing Rule",
      content: newRuleText.trim(),
      total_amount: 0,
      used_amount: 0,
      remaining_amount: 0,
      updated_at: nowUtcIso(),
      is_deleted: 0,
      _dirty: 1,
    });
    setNewRuleText("");
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Rewards &amp; Vouchers
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Track monthly card milestone caps, cashback routes, and wallet balances.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <GuideToggleButton open={guide.open} onClick={guide.toggle} />
          <div
            className={`inline-flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium border ${
              dynamicState.isDynamic
                ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                : "bg-white/[0.04] border-white/[0.08] text-zinc-400"
            }`}
          >
            <Calendar className="h-3.5 w-3.5" />
            <span>
              {dynamicState.isDynamic
                ? `Live from ${activeMonth} (${dynamicState.paidExpenseCount} paid)`
                : `Seed Baseline · ${activeMonth}`}
            </span>
          </div>
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="How Rewards & Vouchers Work"
        items={[
          {
            title: "Monthly Milestone Caps",
            desc: "Tracks cards/wallets with monthly reward targets or caps (Amex ₹20k, Regalia Gold ₹50k, PayzApp ₹3k, Swiggy HDFC ₹2.5k).",
          },
          {
            title: "Cashback Routing Playbook",
            desc: "Reference rules for maximizing cashback (e.g., SBI Cashback CC → Park+ for 0% fee Amazon Pay GCs on excluded bills).",
          },
          {
            title: "Prepaid Voucher Pools",
            desc: "Track remaining balances on bulk-purchased Myntra (₹25,000) and Amazon Pay (₹10,000) voucher pools as you spend.",
          },
        ]}
      />

      {/* Active Month Selector linked to Dashboard Paid toggles */}
      <div className="obsidian-card rounded-2xl p-3.5 flex items-center gap-2 w-full max-w-full min-w-0 overflow-x-auto no-scrollbar">
        <span className="shrink-0 text-xs font-semibold text-zinc-400 px-1">Month:</span>
        {orderedMonths.map((m) => (
          <button
            key={m}
            onClick={() => handleSelectMonth(m)}
            className={`shrink-0 rounded-xl px-2.5 py-1 text-xs font-mono font-medium transition ${
              m === activeMonth
                ? "bg-emerald-500 text-black font-bold"
                : "bg-white/[0.04] text-zinc-400 hover:bg-white/[0.08] hover:text-zinc-200"
            }`}
          >
            {m}
          </button>
        ))}
      </div>

      {/* Capped Milestone Trackers */}
      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1">
          <div>
            <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
              <Zap className="h-4 w-4 text-amber-400" />
              Monthly Milestone Trackers
              <HelpTip text="These bars update automatically when you mark expenses Paid on the Dashboard. Use - / + to log ad-hoc transactions manually." />
            </h2>
            <p className="text-[11px] text-zinc-500 mt-0.5">
              Synced with paid expenses for {activeMonth}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cappedModes.map((m) => {
            const pct = m.monthly_limit > 0 ? Math.min(100, (m.amount_used / m.monthly_limit) * 100) : 0;
            const remaining = Math.max(0, m.monthly_limit - m.amount_used);
            const tagHex = getTagColorHex(tagColorMap, m.name);
            const pillStyle = getTagPillStyle(tagHex);
            return (
              <div key={m.id} className="obsidian-card rounded-2xl p-4 space-y-3 min-w-0 max-w-full">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span
                      style={pillStyle}
                      className="inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-xs font-bold"
                    >
                      <span className="h-1.5 w-1.5 rounded-full" style={{ backgroundColor: tagHex }} />
                      {m.name}
                    </span>
                    <div className="text-[11px] text-zinc-400 mt-1">
                      {m.type} {m.notes ? `· ${m.notes}` : ""}
                    </div>
                  </div>
                  <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-mono font-semibold text-amber-300">
                    Cap {formatINR(m.monthly_limit)}
                  </span>
                </div>

                <div>
                  <div className="flex justify-between text-xs mb-1.5 font-mono">
                    <span className="text-zinc-300">{formatINR(m.amount_used)} used</span>
                    <span className="text-emerald-400">{formatINR(remaining)} left</span>
                  </div>
                  <div className="h-2.5 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${Math.max(m.amount_used > 0 ? 4 : 0, pct)}%` }}
                      className={`h-full rounded-full ${
                        pct > 80 ? "bg-rose-500" : pct > 50 ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between pt-1 border-t border-white/[0.06] text-xs">
                  <span className="text-zinc-400 font-mono">{m.tx_count} txs</span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => bumpTxCount(m, -1)}
                      disabled={m.tx_count <= 0}
                      aria-label={`Decrement ${m.name} transactions`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.12] text-zinc-300 disabled:opacity-35 transition active:scale-90"
                    >
                      <Minus className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => bumpTxCount(m, 1)}
                      aria-label={`Increment ${m.name} transactions`}
                      className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 transition active:scale-90"
                    >
                      <Plus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Cashback Routing Playbook & Voucher Balance Trackers side-by-side */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 w-full max-w-full min-w-0">
        {/* Cashback Routing Rules */}
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-7 min-w-0 max-w-full space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Cashback Routing Playbook
              <HelpTip text="Best-route cheat sheet for earning 5% cashback on categories that normally earn 0% directly on SBI Cashback CC." />
            </h2>
          </div>

          <div className="space-y-2.5">
            {cashbackRules.map((rule, idx) => (
              <div
                key={rule.id}
                className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 flex items-start gap-3"
              >
                <span className="shrink-0 mt-0.5 h-6 w-6 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-bold flex items-center justify-center">
                  {idx + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-xs font-bold text-amber-300">{rule.title}</span>
                    {rule.content.toLowerCase().includes("park plus") && (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-semibold text-emerald-400">
                        0% Fee · Top Route
                      </span>
                    )}
                    {rule.content.toLowerCase().includes("magicpin") && (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                        Small Fee
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-zinc-300 mt-1 leading-relaxed">{rule.content}</p>
                </div>
                <ArrowUpRight className="h-4 w-4 text-zinc-600 shrink-0" />
              </div>
            ))}
          </div>

          <form onSubmit={addRule} className="flex flex-col sm:flex-row gap-2 pt-2 min-w-0">
            <input
              value={newRuleTitle}
              onChange={(e) => setNewRuleTitle(e.target.value)}
              placeholder="Card / Channel"
              className="w-full sm:w-40 min-w-0 min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <input
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              placeholder="Add cashback routing rule or note..."
              className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
            >
              Add Rule
            </button>
          </form>
        </div>

        {/* Wallet & Voucher Trackers */}
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 min-w-0 max-w-full space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Ticket className="h-4 w-4 text-amber-400" />
              Wallets &amp; Vouchers
              <HelpTip text="Create prepaid wallet/voucher pools, adjust balances anytime, or tap any card to view its balance chart and change history." />
            </h2>
            <button
              type="button"
              onClick={() => setShowAddWallet((v) => !v)}
              className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Wallet</span>
            </button>
          </div>

          {showAddWallet && (
            <form
              onSubmit={handleCreateWallet}
              className="rounded-xl bg-[#0D0D0F] border border-emerald-500/30 p-3.5 space-y-3"
            >
              <div className="flex flex-wrap gap-1.5">
                {WALLET_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewWalletName(preset)}
                    className={`cursor-pointer rounded-lg px-2 py-1 text-[11px] font-medium border transition ${
                      newWalletName === preset
                        ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                        : "bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  required
                  value={newWalletName}
                  onChange={(e) => setNewWalletName(e.target.value)}
                  placeholder="Wallet or voucher name..."
                  className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white"
                />
                <input
                  type="number"
                  min={0}
                  step={100}
                  value={newWalletBalance}
                  onChange={(e) => setNewWalletBalance(e.target.value)}
                  placeholder="Balance ₹"
                  aria-label="Initial wallet balance"
                  className="w-full sm:w-28 min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="submit"
                  className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
                >
                  Save
                </button>
              </div>
            </form>
          )}

          <div className="space-y-3.5">
            {vouchers.length === 0 ? (
              <div className="rounded-xl bg-[#0D0D0F] border border-dashed border-white/10 p-5 text-center text-xs text-zinc-400">
                No active wallets or vouchers. Tap <strong className="text-emerald-400">Add Wallet</strong> to start tracking one.
              </div>
            ) : (
              vouchers.map((v) => {
                const remPct =
                  v.total_amount > 0
                    ? Math.min(100, Math.max(0, (v.remaining_amount / v.total_amount) * 100))
                    : 0;
                const logCount = (logsByWallet.get(v.id) || []).length;
                const isExhausted = v.remaining_amount <= 0;
                return (
                  <div
                    key={v.id}
                    role="button"
                    tabIndex={0}
                    onClick={() => openWalletModal(v)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        openWalletModal(v);
                      }
                    }}
                    className="cursor-pointer rounded-xl bg-[#0D0D0F] border border-white/[0.08] hover:border-emerald-500/35 p-4 space-y-3 transition"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <Tag className="h-4 w-4 text-emerald-400 shrink-0" />
                        <span className="text-sm font-bold text-white truncate">{v.title}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono text-zinc-400">
                          Pool {formatINR(v.total_amount)}
                        </span>
                        <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                          <History className="h-3 w-3" />
                          {logCount}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-baseline justify-between">
                      <div>
                        <div className="text-[11px] text-zinc-500">Current Balance</div>
                        <div
                          className={`text-xl font-bold font-mono ${
                            isExhausted ? "text-rose-400" : "text-emerald-400"
                          }`}
                        >
                          {formatINR(v.remaining_amount)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[11px] text-zinc-500">Used</div>
                        <div className="text-sm font-mono text-zinc-300">
                          {formatINR(v.used_amount)}
                        </div>
                      </div>
                    </div>

                    <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                        style={{ width: `${remPct}%` }}
                      />
                    </div>

                    <div
                      className="flex flex-wrap items-center gap-2 pt-1"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        onClick={() => adjustVoucherSpend(v, 500)}
                        disabled={isExhausted}
                        className="cursor-pointer flex-1 min-w-[76px] min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] py-2 text-xs font-semibold text-zinc-200 disabled:opacity-40 active:scale-95 transition"
                      >
                        - ₹500
                      </button>
                      <button
                        type="button"
                        onClick={() => adjustVoucherSpend(v, 1000)}
                        disabled={isExhausted}
                        className="cursor-pointer flex-1 min-w-[76px] min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] py-2 text-xs font-semibold text-zinc-200 disabled:opacity-40 active:scale-95 transition"
                      >
                        - ₹1,000
                      </button>
                      <button
                        type="button"
                        onClick={() => openWalletModal(v)}
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-300 active:scale-95 transition"
                      >
                        <Pencil className="h-3 w-3" />
                        <span>Edit</span>
                      </button>
                      {isExhausted && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWallet(v)}
                          className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 px-3 py-2 text-xs font-semibold text-rose-300 active:scale-95 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete Wallet</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Wallet & Voucher Pop-Up History & Balance Editor Modal */}
      <AnimatePresence>
        {selectedWallet && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setSelectedWalletId(null)}
            className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 32, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 32, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[88vh] overflow-y-auto obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Gift className="h-4 w-4 text-emerald-400" />
                    <span>{selectedWallet.title}</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 font-mono">
                    Current: <strong className="text-emerald-400">{formatINR(selectedWallet.remaining_amount)}</strong> · Pool {formatINR(selectedWallet.total_amount)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedWalletId(null)}
                  aria-label="Close wallet modal"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Direct Balance Update Form */}
              <form
                onSubmit={handleUpdateSelectedWalletBalance}
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3"
              >
                <div className="text-xs font-semibold text-zinc-200">Update Current Balance</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={editBalanceInput}
                    onChange={(e) => setEditBalanceInput(e.target.value)}
                    placeholder="New balance ₹"
                    aria-label="New wallet balance"
                    className="min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-sm font-mono text-white"
                  />
                  <input
                    type="text"
                    value={editBalanceNote}
                    onChange={(e) => setEditBalanceNote(e.target.value)}
                    placeholder="Optional note (e.g., Grocery order)"
                    aria-label="Balance change note"
                    className="min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    {selectedWallet.remaining_amount <= 0 && (
                      <button
                        type="button"
                        onClick={() => handleDeleteWallet(selectedWallet)}
                        className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 px-3.5 py-2 text-xs font-semibold text-rose-300"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete Wallet
                      </button>
                    )}
                  </div>
                  <button
                    type="submit"
                    className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
                  >
                    Save Balance
                  </button>
                </div>
              </form>

              {/* Balance Over Time SVG Chart */}
              {walletChart && (
                <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-zinc-200">Balance Over Time</span>
                    <span className="font-mono text-[11px] text-zinc-400">
                      Peak {formatINR(walletChart.maxVal)}
                    </span>
                  </div>
                  <svg
                    viewBox={`0 0 ${walletChart.width} ${walletChart.height}`}
                    className="w-full h-36 overflow-visible"
                    role="img"
                    aria-label="Wallet balance history chart"
                  >
                    <line
                      x1="14"
                      y1={walletChart.height - 14}
                      x2={walletChart.width - 14}
                      y2={walletChart.height - 14}
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="1"
                    />
                    <path
                      d={walletChart.linePath}
                      fill="none"
                      stroke="#10B981"
                      strokeWidth="2.5"
                    />
                    {walletChart.coords.map((pt, idx) => (
                      <circle
                        key={`${pt.label}-${idx}`}
                        cx={pt.x}
                        cy={pt.y}
                        r="4"
                        fill="#10B981"
                        stroke="#0D0D0F"
                        strokeWidth="1.5"
                      >
                        <title>{`${pt.label}: ${formatINR(pt.balance)}`}</title>
                      </circle>
                    ))}
                  </svg>
                </div>
              )}

              {/* Change Log History */}
              <div className="space-y-2">
                <h4 className="text-xs font-semibold text-zinc-300 flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5 text-emerald-400" />
                  Change Log History ({selectedWalletLogs.length})
                </h4>
                {selectedWalletLogs.length === 0 ? (
                  <p className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-4 text-xs text-zinc-500 text-center">
                    No balance updates logged yet. Edit the balance above to record the first entry.
                  </p>
                ) : (
                  <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                    {selectedWalletLogs.map((log) => (
                      <div
                        key={log.id}
                        className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-medium text-zinc-200 truncate">
                            {log.note || "Balance updated"}
                          </div>
                          <div className="text-[11px] text-zinc-500 font-mono">
                            {log.month_label ? `${log.month_label} · ` : ""}
                            {new Date(log.changed_at).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono">
                          <div
                            className={`font-bold ${
                              log.delta > 0
                                ? "text-emerald-400"
                                : log.delta < 0
                                ? "text-amber-400"
                                : "text-zinc-400"
                            }`}
                          >
                            {log.delta > 0 ? "+" : ""}
                            {formatINR(log.delta)}
                          </div>
                          <div className="text-[11px] text-zinc-500">
                            {formatINR(log.previous_balance)} → {formatINR(log.new_balance)}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
