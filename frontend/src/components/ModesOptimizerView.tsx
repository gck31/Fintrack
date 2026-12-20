"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Check,
  Gift,
  History,
  Pencil,
  Plus,
  Tag,
  Trash2,
  Wallet,
  X,
} from "lucide-react";
import {
  createWalletVoucherLocal,
  db,
  deleteWalletVoucherLocal,
  updateWalletBalanceLocal,
  type NoteVoucherRecord,
  type WalletHistoryLogRecord,
} from "@/lib/db";
import { getStoredActiveMonth } from "@/lib/finance";
import { formatINR } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { GuideToggleButton, SectionGuide, useSectionGuide } from "./HelpUI";
import { BottomSheet } from "./BottomSheet";

const WALLET_PRESETS = [
  "Amazon Pay",
  "Flipkart",
  "BigBasket",
  "Myntra",
  "Nykaa",
  "Tata Play",
  "CRED Wallet",
] as const;

function getPlatformAccent(title: string): { dot: string; badge: string } {
  const name = title.toLowerCase();
  if (name.includes("amazon")) {
    return {
      dot: "#F59E0B",
      badge: "bg-amber-500/15 border-amber-500/30 text-amber-300",
    };
  }
  if (name.includes("flipkart")) {
    return {
      dot: "#38BDF8",
      badge: "bg-sky-500/15 border-sky-500/30 text-sky-300",
    };
  }
  if (name.includes("bigbasket")) {
    return {
      dot: "#10B981",
      badge: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
    };
  }
  if (name.includes("myntra")) {
    return {
      dot: "#F43F5E",
      badge: "bg-rose-500/15 border-rose-500/30 text-rose-300",
    };
  }
  if (name.includes("nykaa")) {
    return {
      dot: "#EC4899",
      badge: "bg-pink-500/15 border-pink-500/30 text-pink-300",
    };
  }
  if (name.includes("tata")) {
    return {
      dot: "#818CF8",
      badge: "bg-indigo-500/15 border-indigo-500/30 text-indigo-300",
    };
  }
  return {
    dot: "#10B981",
    badge: "bg-emerald-500/15 border-emerald-500/30 text-emerald-300",
  };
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

export function ModesOptimizerView({ embedded = false }: { embedded?: boolean } = {}) {
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [walletLogs, setWalletLogs] = useState<WalletHistoryLogRecord[]>([]);

  // Add Wallet modal state
  const [showAddWallet, setShowAddWallet] = useState(false);
  const [newWalletName, setNewWalletName] = useState("");
  const [newWalletBalance, setNewWalletBalance] = useState("");

  // Inline 1-tap Update Balance state on vault card
  const [quickEditWalletId, setQuickEditWalletId] = useState<string | null>(null);
  const [quickBalanceInput, setQuickBalanceInput] = useState("");

  // Wallet Detail & History modal state
  const [selectedWalletId, setSelectedWalletId] = useState<string | null>(null);
  const [editBalanceInput, setEditBalanceInput] = useState("");
  const [editBalanceNote, setEditBalanceNote] = useState("");
  const [selectedChartIdx, setSelectedChartIdx] = useState<number | null>(null);
  const guide = useSectionGuide("rewards");

  const loadAll = useCallback(async () => {
    const [nv, wLogs] = await Promise.all([
      db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
      db.wallet_history_logs.where("is_deleted").equals(0).reverse().sortBy("changed_at"),
    ]);
    setNotesVouchers(nv);
    setWalletLogs(wLogs);
  }, []);

  useEffect(() => {
    loadAll();
    const handler = () => loadAll();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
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
      if (quickEditWalletId !== null) {
        setQuickEditWalletId(null);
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
  }, [selectedWalletId, showAddWallet, quickEditWalletId]);

  const vouchers = useMemo(
    () => notesVouchers.filter((n) => n.kind === "voucher"),
    [notesVouchers]
  );

  const vaultStats = useMemo(() => {
    let totalUnused = 0;
    let totalPool = 0;
    let activeCount = 0;
    for (const v of vouchers) {
      const rem = Math.max(0, v.remaining_amount);
      totalUnused += rem;
      totalPool += Math.max(0, v.total_amount);
      if (rem > 0) activeCount += 1;
    }
    return {
      totalUnused: Math.round(totalUnused * 100) / 100,
      totalPool: Math.round(totalPool * 100) / 100,
      activeCount,
      totalCount: vouchers.length,
    };
  }, [vouchers]);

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
    const height = 176;
    const padX = 24;
    const padTop = 26;
    const padBottom = 30;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const maxVal = Math.max(1, ...series.map((s) => s.balance));
    const denom = Math.max(1, series.length - 1);

    const coords = series.map((pt, idx) => ({
      ...pt,
      x: padX + (idx / denom) * innerW,
      y: padTop + innerH - (pt.balance / maxVal) * innerH,
    }));

    const linePath = coords
      .map((c, idx) => `${idx === 0 ? "M" : "L"}${c.x.toFixed(1)},${c.y.toFixed(1)}`)
      .join(" ");

    let peakIdx = 0;
    for (let i = 1; i < coords.length; i += 1) {
      if (coords[i].balance > coords[peakIdx].balance) peakIdx = i;
    }

    return { width, height, padX, padBottom, coords, linePath, maxVal, peakIdx };
  }, [selectedWallet, selectedWalletLogs]);

  const openWalletModal = (wallet: NoteVoucherRecord) => {
    setSelectedWalletId(wallet.id);
    setEditBalanceInput(String(wallet.remaining_amount));
    setEditBalanceNote("");
    setSelectedChartIdx(null);
  };

  const handleCreateWallet = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = newWalletName.trim();
    if (!name) return;
    triggerHaptic(10);
    const initialBal = Math.max(0, Number(newWalletBalance) || 0);
    await createWalletVoucherLocal(name, initialBal, notesVouchers.length, getStoredActiveMonth());
    setNewWalletName("");
    setNewWalletBalance("");
    setShowAddWallet(false);
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleSaveQuickBalance = async (e: React.FormEvent, wallet: NoteVoucherRecord) => {
    e.preventDefault();
    const parsed = parseFloat(quickBalanceInput);
    if (Number.isNaN(parsed) || parsed < 0) return;
    triggerHaptic(10);
    const nextBal = Math.max(0, parsed);
    setQuickEditWalletId(null);
    await updateWalletBalanceLocal(
      wallet,
      nextBal,
      getStoredActiveMonth(),
      "Balance check update"
    );
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleUpdateSelectedWalletBalance = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWallet) return;
    triggerHaptic(10);
    const nextBal = Math.max(0, Number(editBalanceInput) || 0);
    await updateWalletBalanceLocal(
      selectedWallet,
      nextBal,
      getStoredActiveMonth(),
      editBalanceNote
    );
    setEditBalanceInput(String(nextBal));
    setEditBalanceNote("");
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleDeleteWallet = async (wallet: NoteVoucherRecord) => {
    triggerHaptic(10);
    await deleteWalletVoucherLocal(wallet);
    if (selectedWalletId === wallet.id) setSelectedWalletId(null);
    if (quickEditWalletId === wallet.id) setQuickEditWalletId(null);
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  return (
    <div className="space-y-4 sm:space-y-6 w-full max-w-full min-w-0">
      {/* Minimal Single-Row Header */}
      {embedded ? (
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="text-xs text-zinc-400 truncate">
            Track unused balances across shopping, grocery, and bill wallets offline.
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
            <button
              type="button"
              onClick={() => setShowAddWallet(true)}
              aria-label="Add wallet or voucher"
              title="Add Wallet"
              className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-semibold text-xs px-3 py-2 transition active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
              <span>Add Wallet</span>
            </button>
          </div>
        </div>
      ) : (
        <div className="flex items-center justify-between gap-3 min-w-0">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              Wallets &amp; Vouchers
            </h1>
            <p className="hidden lg:block text-xs text-zinc-400 mt-0.5">
              Track unused balances across shopping, grocery, and bill wallets offline.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <GuideToggleButton open={guide.open} onClick={guide.toggle} compact />
            <button
              type="button"
              onClick={() => setShowAddWallet(true)}
              aria-label="Add wallet or voucher"
              title="Add Wallet"
              className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black transition active:scale-95 shadow-lg shadow-emerald-500/20"
            >
              <Plus className="h-4 w-4 stroke-[2.5]" />
            </button>
          </div>
        </div>
      )}

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="Pure Unused Balance Vault"
        items={[
          {
            title: "1-Tap Update Balance",
            desc: "Rechecked your balance on Amazon, Flipkart, or Myntra? Tap Update Balance on the card and save the exact amount left—deltas log automatically.",
          },
          {
            title: "Balance Over Time & Log",
            desc: "Tap any wallet or voucher card to view its Balance Over Time trajectory chart and full change log history.",
          },
          {
            title: "Delete at ₹0",
            desc: "Once a wallet or voucher balance hits ₹0, a Delete button appears so you can clear spent entries cleanly.",
          },
        ]}
      />

      {/* Calm Primary Hero Card: Total Unused Balance (hidden when embedded in Wallet header) */}
      {!embedded && (
        <div className="obsidian-card rounded-2xl p-5 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
              <Wallet className="h-3.5 w-3.5 text-emerald-400" />
              Total Unused Balance
            </span>
            <div className="mt-1.5 text-3xl sm:text-4xl font-bold font-mono tabular-nums text-white">
              {formatINR(vaultStats.totalUnused)}
            </div>
            <p className="text-xs text-zinc-400 mt-1 tabular-nums">
              {vaultStats.activeCount} active {vaultStats.activeCount === 1 ? "platform" : "platforms"}
              {vaultStats.totalPool > 0 && ` · ${formatINR(vaultStats.totalPool)} total loaded`}
            </p>
          </div>

          <div className="hidden sm:flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-500/15 border border-emerald-500/30">
            <Gift className="h-6 w-6 text-emerald-400" />
          </div>
        </div>
      )}

      {/* Platform Wallet Vault Grid */}
      {vouchers.length === 0 ? (
        <div className="obsidian-card rounded-2xl p-8 text-center space-y-3">
          <Wallet className="h-8 w-8 text-zinc-500 mx-auto" />
          <p className="text-sm text-zinc-400">
            No active wallets or vouchers yet. Tap <strong className="text-emerald-400">+</strong> to add one.
          </p>
          <button
            type="button"
            onClick={() => setShowAddWallet(true)}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-black font-bold text-xs px-4 py-2"
          >
            <Plus className="h-4 w-4" /> Add Platform Wallet
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {vouchers.map((v) => {
            const remPct =
              v.total_amount > 0
                ? Math.min(100, Math.max(0, (v.remaining_amount / v.total_amount) * 100))
                : 0;
            const logs = logsByWallet.get(v.id) || [];
            const lastTimestamp = logs[0]?.changed_at || v.updated_at;
            const isExhausted = v.remaining_amount <= 0;
            const isQuickEditing = quickEditWalletId === v.id;
            const accent = getPlatformAccent(v.title);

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
                className="cursor-pointer obsidian-card rounded-2xl hover:border-emerald-500/35 p-4 sm:p-5 space-y-3.5 transition flex flex-col justify-between"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold ${accent.badge}`}
                    >
                      <span
                        className="h-2 w-2 rounded-full shrink-0"
                        style={{ backgroundColor: accent.dot }}
                      />
                      <span className="truncate max-w-[160px]">{v.title}</span>
                    </span>

                    <span className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                      <History className="h-3 w-3" />
                      {logs.length}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <div className="text-[11px] text-zinc-400">Current Unused Balance</div>
                      <div
                        className={`text-2xl font-bold font-mono tabular-nums mt-0.5 ${
                          isExhausted ? "text-rose-400" : "text-emerald-400"
                        }`}
                      >
                        {formatINR(v.remaining_amount)}
                      </div>
                    </div>

                    <div className="text-right">
                      <div className="text-[10px] text-zinc-500">Updated</div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {new Date(lastTimestamp).toLocaleDateString()}
                      </div>
                    </div>
                  </div>

                  <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-amber-400 transition-all"
                      style={{ width: `${remPct}%` }}
                    />
                  </div>
                </div>

                {/* 1-Tap Latest Balance Update & Exhausted Delete */}
                <div className="pt-1" onClick={(e) => e.stopPropagation()}>
                  {isQuickEditing ? (
                    <form
                      onSubmit={(e) => handleSaveQuickBalance(e, v)}
                      className="flex items-center gap-1.5"
                    >
                      <div className="flex-1 min-w-0 flex items-center min-h-[40px] rounded-xl bg-[#0D0D0F] border border-emerald-500/50 px-2.5">
                        <span className="text-xs font-mono text-zinc-400 mr-1">₹</span>
                        <input
                          autoFocus
                          type="number"
                          inputMode="decimal"
                          min={0}
                          step="0.01"
                          value={quickBalanceInput}
                          onChange={(e) => setQuickBalanceInput(e.target.value)}
                          aria-label={`Latest balance for ${v.title}`}
                          className="w-full bg-transparent text-sm font-mono font-bold tabular-nums text-white focus:outline-none"
                        />
                      </div>
                      <button
                        type="submit"
                        aria-label="Save balance"
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold transition"
                      >
                        <Check className="h-4 w-4 stroke-[2.5]" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setQuickEditWalletId(null)}
                        aria-label="Cancel balance update"
                        className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </form>
                  ) : (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickEditWalletId(v.id);
                          setQuickBalanceInput(String(v.remaining_amount));
                        }}
                        className="flex-1 min-h-[40px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 px-3 py-2 text-xs font-semibold text-emerald-300 active:scale-95 transition"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Update Balance</span>
                      </button>

                      {isExhausted && (
                        <button
                          type="button"
                          onClick={() => handleDeleteWallet(v)}
                          aria-label={`Delete ${v.title}`}
                          className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 px-3 py-2 text-xs font-semibold text-rose-300 active:scale-95 transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Delete</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* ==================== ADD WALLET MODAL ==================== */}
      <BottomSheet
        open={showAddWallet}
        onClose={() => setShowAddWallet(false)}
        onSubmit={handleCreateWallet}
        maxWidthClass="max-w-md"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 space-y-4"
        ariaLabel="Add platform wallet or voucher"
      >
              <div className="flex items-center justify-between">
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <Tag className="h-4 w-4 text-emerald-400" />
                  Add Platform Wallet / Voucher
                </h3>
                <button
                  type="button"
                  onClick={() => setShowAddWallet(false)}
                  aria-label="Close add wallet modal"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <div className="space-y-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Quick Presets
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {WALLET_PRESETS.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setNewWalletName(preset)}
                      className={`min-h-[40px] rounded-xl px-2.5 py-1 text-xs font-medium border transition ${
                        newWalletName === preset
                          ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                          : "bg-white/[0.04] border-white/[0.08] text-zinc-300 hover:text-white"
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-3">
                <div>
                  <label className="text-[11px] text-zinc-400">Platform / Wallet Name</label>
                  <input
                    required
                    value={newWalletName}
                    onChange={(e) => setNewWalletName(e.target.value)}
                    placeholder="e.g. Amazon Pay or Custom"
                    className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white"
                  />
                </div>
                <div>
                  <label className="text-[11px] text-zinc-400">Current Balance (₹)</label>
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={newWalletBalance}
                    onChange={(e) => setNewWalletBalance(e.target.value)}
                    placeholder="0"
                    className="mt-1 w-full min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold py-2.5 text-sm transition"
              >
                Add to Vault
              </button>
      </BottomSheet>

      {/* ==================== WALLET DETAIL & BALANCE OVER TIME SHEET ==================== */}
      <BottomSheet
        open={Boolean(selectedWallet)}
        onClose={() => setSelectedWalletId(null)}
        maxWidthClass="max-w-xl"
        panelClassName="obsidian-card rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-5"
        ariaLabel="Wallet details and balance history"
      >
        {selectedWallet && (
          <>

              <div className="flex items-start justify-between gap-3">
                <div>
                  <h3 className="text-lg font-bold text-white flex items-center gap-2">
                    <Gift className="h-4 w-4 text-emerald-400" />
                    <span>{selectedWallet.title}</span>
                  </h3>
                  <p className="text-xs text-zinc-400 mt-0.5 font-mono tabular-nums">
                    Current:{" "}
                    <strong className="text-emerald-400">
                      {formatINR(selectedWallet.remaining_amount)}
                    </strong>{" "}
                    · Peak {formatINR(selectedWallet.total_amount)}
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
                <div className="text-xs font-semibold text-zinc-200">
                  Enter Latest Exact Balance
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    inputMode="decimal"
                    min={0}
                    step="0.01"
                    value={editBalanceInput}
                    onChange={(e) => setEditBalanceInput(e.target.value)}
                    placeholder="New balance ₹"
                    aria-label="New wallet balance"
                    className="min-h-[40px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white"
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
                  <div>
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

              {/* Balance Over Time SVG Chart (Light/Dark theme-aware, tap-to-scrub) */}
              {walletChart && (() => {
                const activeIdx =
                  selectedChartIdx !== null && selectedChartIdx < walletChart.coords.length
                    ? selectedChartIdx
                    : null;
                const activePt = activeIdx !== null ? walletChart.coords[activeIdx] : null;
                const firstPt = walletChart.coords[0];
                const lastPt = walletChart.coords[walletChart.coords.length - 1];
                const peakPt = walletChart.coords[walletChart.peakIdx];
                const axisY = walletChart.height - walletChart.padBottom;
                const showPeakLabel =
                  peakPt &&
                  walletChart.peakIdx !== 0 &&
                  walletChart.peakIdx !== walletChart.coords.length - 1;

                const pickNearestPoint = (clientX: number, el: SVGSVGElement) => {
                  const rect = el.getBoundingClientRect();
                  if (!rect.width) return;
                  const svgX = ((clientX - rect.left) / rect.width) * walletChart.width;
                  let bestIdx = 0;
                  let bestDist = Infinity;
                  for (let i = 0; i < walletChart.coords.length; i += 1) {
                    const dist = Math.abs(walletChart.coords[i].x - svgX);
                    if (dist < bestDist) {
                      bestDist = dist;
                      bestIdx = i;
                    }
                  }
                  if (bestIdx !== selectedChartIdx) {
                    triggerHaptic(8);
                    setSelectedChartIdx(bestIdx);
                  }
                };

                return (
                  <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-zinc-200">Balance Over Time</span>
                      <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                        Peak {formatINR(walletChart.maxVal)}
                      </span>
                    </div>

                    <div className="relative">
                      {activePt && (
                        <div className="pointer-events-none mb-1.5 inline-flex items-center gap-2 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2.5 py-1 text-[11px] font-mono tabular-nums text-emerald-300">
                          <span className="font-semibold">{activePt.label}</span>
                          <span className="opacity-60">·</span>
                          <span className="font-bold">{formatINR(activePt.balance)}</span>
                        </div>
                      )}

                      <svg
                        viewBox={`0 0 ${walletChart.width} ${walletChart.height}`}
                        className="w-full h-44 overflow-visible touch-pan-y select-none cursor-crosshair"
                        role="img"
                        aria-label="Wallet balance history chart. Tap or drag to inspect values."
                        onPointerDown={(e) => pickNearestPoint(e.clientX, e.currentTarget)}
                        onPointerMove={(e) => {
                          if (e.buttons > 0 || e.pointerType === "touch") {
                            pickNearestPoint(e.clientX, e.currentTarget);
                          }
                        }}
                      >
                        {/* Baseline axis with >= 0.4 contrast */}
                        <line
                          x1={walletChart.padX}
                          y1={axisY}
                          x2={walletChart.width - walletChart.padX}
                          y2={axisY}
                          stroke="currentColor"
                          strokeOpacity={0.45}
                          className="text-zinc-500"
                          strokeWidth="1"
                        />
                        <path
                          d={walletChart.linePath}
                          fill="none"
                          stroke="#10B981"
                          strokeWidth="2.5"
                          strokeLinejoin="round"
                          strokeLinecap="round"
                        />

                        {/* Active scrub crosshair */}
                        {activePt && (
                          <line
                            x1={activePt.x}
                            y1={14}
                            x2={activePt.x}
                            y2={axisY}
                            stroke="#10B981"
                            strokeOpacity={0.55}
                            strokeWidth="1"
                            strokeDasharray="3 3"
                          />
                        )}

                        {walletChart.coords.map((pt, idx) => {
                          const isSelected = activeIdx === idx;
                          return (
                            <circle
                              key={`${pt.label}-${idx}`}
                              cx={pt.x}
                              cy={pt.y}
                              r={isSelected ? 6 : 4}
                              fill={isSelected ? "#34D399" : "#10B981"}
                              className="stroke-[#0D0D0F] transition-all"
                              strokeWidth={isSelected ? 2.5 : 1.5}
                            />
                          );
                        })}

                        {/* Visible peak label when distinct from endpoints */}
                        {showPeakLabel && (
                          <text
                            x={peakPt.x}
                            y={Math.max(12, peakPt.y - 9)}
                            textAnchor="middle"
                            fill="currentColor"
                            fillOpacity={0.8}
                            className="text-zinc-300 font-mono tabular-nums text-[10px]"
                          >
                            Peak {formatINR(peakPt.balance)}
                          </text>
                        )}

                        {/* Start point value & label */}
                        {firstPt && (
                          <>
                            {!showPeakLabel && walletChart.peakIdx === 0 && (
                              <text
                                x={firstPt.x}
                                y={Math.max(12, firstPt.y - 9)}
                                textAnchor="start"
                                fill="currentColor"
                                fillOpacity={0.8}
                                className="text-zinc-300 font-mono tabular-nums text-[10px]"
                              >
                                {formatINR(firstPt.balance)}
                              </text>
                            )}
                            <text
                              x={firstPt.x}
                              y={axisY + 14}
                              textAnchor="start"
                              fill="currentColor"
                              fillOpacity={0.65}
                              className="text-zinc-400 font-mono tabular-nums text-[10px]"
                            >
                              {firstPt.label}
                            </text>
                            <text
                              x={firstPt.x}
                              y={axisY + 25}
                              textAnchor="start"
                              fill="currentColor"
                              fillOpacity={0.5}
                              className="text-zinc-400 font-mono tabular-nums text-[9px]"
                            >
                              {formatINR(firstPt.balance)}
                            </text>
                          </>
                        )}

                        {/* End point value & label */}
                        {lastPt && walletChart.coords.length > 1 && (
                          <>
                            {!showPeakLabel &&
                              walletChart.peakIdx === walletChart.coords.length - 1 && (
                                <text
                                  x={lastPt.x}
                                  y={Math.max(12, lastPt.y - 9)}
                                  textAnchor="end"
                                  fill="currentColor"
                                  fillOpacity={0.8}
                                  className="text-zinc-300 font-mono tabular-nums text-[10px]"
                                >
                                  {formatINR(lastPt.balance)}
                                </text>
                              )}
                            <text
                              x={lastPt.x}
                              y={axisY + 14}
                              textAnchor="end"
                              fill="currentColor"
                              fillOpacity={0.65}
                              className="text-zinc-400 font-mono tabular-nums text-[10px]"
                            >
                              {lastPt.label}
                            </text>
                            <text
                              x={lastPt.x}
                              y={axisY + 25}
                              textAnchor="end"
                              fill="currentColor"
                              fillOpacity={0.5}
                              className="text-zinc-400 font-mono tabular-nums text-[9px]"
                            >
                              {formatINR(lastPt.balance)}
                            </text>
                          </>
                        )}
                      </svg>
                    </div>
                  </div>
                );
              })()}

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
                          <div className="text-[11px] text-zinc-500 font-mono tabular-nums">
                            {log.month_label ? `${log.month_label} · ` : ""}
                            {new Date(log.changed_at).toLocaleString()}
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-mono tabular-nums">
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
          </>
        )}
      </BottomSheet>
    </div>
  );
}
