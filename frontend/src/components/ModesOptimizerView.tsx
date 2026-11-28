"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Gift,
  Minus,
  Plus,
  Sparkles,
  Tag,
  Ticket,
  Zap,
} from "lucide-react";
import {
  db,
  saveNoteVoucherLocal,
  savePaymentModeLocal,
  type NoteVoucherRecord,
  type PaymentModeRecord,
} from "@/lib/db";
import { formatINR, nowUtcIso } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";

export function ModesOptimizerView() {
  const [modes, setModes] = useState<PaymentModeRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [typeFilter, setTypeFilter] = useState<string>("All");
  const [newRuleText, setNewRuleText] = useState("");
  const [newRuleTitle, setNewRuleTitle] = useState("SBI Cashback CC");

  const loadAll = useCallback(async () => {
    const [m, nv] = await Promise.all([
      db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
      db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
    ]);
    setModes(m);
    setNotesVouchers(nv);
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

  const cappedModes = useMemo(
    () => modes.filter((m) => m.monthly_limit > 0),
    [modes]
  );

  const filteredModes = useMemo(() => {
    if (typeFilter === "All") return modes;
    return modes.filter((m) => m.type === typeFilter);
  }, [modes, typeFilter]);

  const cashbackRules = useMemo(
    () => notesVouchers.filter((n) => n.kind === "cashback_rule" || n.kind === "card_note"),
    [notesVouchers]
  );

  const vouchers = useMemo(
    () => notesVouchers.filter((n) => n.kind === "voucher"),
    [notesVouchers]
  );

  const bumpTxCount = async (mode: PaymentModeRecord, delta: number) => {
    const nextCount = Math.max(0, mode.tx_count + delta);
    await savePaymentModeLocal({ ...mode, tx_count: nextCount });
    await loadAll();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const adjustVoucherSpend = async (voucher: NoteVoucherRecord, delta: number) => {
    const nextUsed = Math.min(voucher.total_amount, Math.max(0, voucher.used_amount + delta));
    const nextRem = Math.max(0, voucher.total_amount - nextUsed);
    await saveNoteVoucherLocal({
      ...voucher,
      used_amount: nextUsed,
      remaining_amount: nextRem,
    });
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
    <div className="space-y-6">
      {/* Header */}
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
          Spend Caps & Cashback Routing
        </p>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
          Payment Modes & Optimizer
        </h1>
      </div>

      {/* Capped Channels Spotlight */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <Zap className="h-4 w-4 text-amber-400" />
            Monthly Cap Trackers
          </h2>
          <span className="text-xs text-zinc-500">Amex · Regalia Gold · Swiggy HDFC · PayzApp</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cappedModes.map((m) => {
            const pct = m.monthly_limit > 0 ? Math.min(100, (m.amount_used / m.monthly_limit) * 100) : 0;
            const remaining = Math.max(0, m.monthly_limit - m.amount_used);
            return (
              <div key={m.id} className="obsidian-card rounded-2xl p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-sm font-bold text-white">{m.name}</div>
                    <div className="text-[11px] text-zinc-400">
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
                  <span className="text-zinc-500">{m.tx_count} transactions</span>
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => bumpTxCount(m, -1)}
                      className="p-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <button
                      onClick={() => bumpTxCount(m, 1)}
                      className="p-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Voucher Balance Trackers & Cashback Routing Rules */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Cashback Routing Rules */}
        <div className="obsidian-card rounded-2xl p-5 lg:col-span-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-emerald-400" />
              Cashback Routing Playbook
            </h2>
            <span className="text-[11px] text-zinc-500">SBI Cashback & Regalia Gold</span>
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

          <form onSubmit={addRule} className="flex flex-col sm:flex-row gap-2 pt-2">
            <input
              value={newRuleTitle}
              onChange={(e) => setNewRuleTitle(e.target.value)}
              placeholder="Card / Channel"
              className="sm:w-40 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <input
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              placeholder="Add cashback routing rule or note..."
              className="flex-1 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <button
              type="submit"
              className="rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 py-2 transition"
            >
              Add Rule
            </button>
          </form>
        </div>

        {/* Voucher Trackers */}
        <div className="obsidian-card rounded-2xl p-5 lg:col-span-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Ticket className="h-4 w-4 text-amber-400" />
              Voucher Balance Trackers
            </h2>
            <Gift className="h-4 w-4 text-zinc-500" />
          </div>

          <div className="space-y-3.5">
            {vouchers.map((v) => {
              const remPct =
                v.total_amount > 0 ? Math.max(0, (v.remaining_amount / v.total_amount) * 100) : 0;
              return (
                <div
                  key={v.id}
                  className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Tag className="h-4 w-4 text-emerald-400" />
                      <span className="text-sm font-bold text-white">{v.title}</span>
                    </div>
                    <span className="text-xs font-mono text-zinc-400">
                      Pool {formatINR(v.total_amount)}
                    </span>
                  </div>

                  <div className="flex items-baseline justify-between">
                    <div>
                      <div className="text-[11px] text-zinc-500">Remaining Balance</div>
                      <div className="text-xl font-bold font-mono text-emerald-400">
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

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => adjustVoucherSpend(v, 500)}
                      className="flex-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] py-1.5 text-[11px] font-medium text-zinc-200"
                    >
                      - ₹500 Spend
                    </button>
                    <button
                      onClick={() => adjustVoucherSpend(v, 1000)}
                      className="flex-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] py-1.5 text-[11px] font-medium text-zinc-200"
                    >
                      - ₹1,000 Spend
                    </button>
                    <button
                      onClick={() => adjustVoucherSpend(v, -v.used_amount)}
                      className="rounded-lg bg-emerald-500/15 hover:bg-emerald-500/25 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-300"
                    >
                      Reset
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* All 13 Payment Channels */}
      <div className="obsidian-card rounded-2xl p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-white">
            All {modes.length} Payment Channels
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {["All", "Credit Card", "UPI", "Wallet", "Cash"].map((t) => (
              <button
                key={t}
                onClick={() => setTypeFilter(t)}
                className={`rounded-xl px-3 py-1.5 text-xs font-medium transition ${
                  typeFilter === t
                    ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                    : "bg-white/[0.04] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filteredModes.map((m) => (
            <div
              key={m.id}
              className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-4 flex items-center justify-between gap-3"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold text-white truncate">{m.name}</span>
                  {m.notes && (
                    <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      {m.notes}
                    </span>
                  )}
                </div>
                <div className="text-xs text-zinc-500 mt-0.5">
                  {m.type} · Used <span className="font-mono text-zinc-300">{formatINR(m.amount_used)}</span>
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <div className="text-right mr-1">
                  <div className="text-sm font-mono font-bold text-emerald-400">{m.tx_count}</div>
                  <div className="text-[10px] text-zinc-500">txs</div>
                </div>
                <button
                  onClick={() => bumpTxCount(m, 1)}
                  className="h-8 w-8 rounded-lg bg-white/[0.05] hover:bg-emerald-500/20 hover:text-emerald-300 text-zinc-300 flex items-center justify-center transition"
                  title="Increment transaction counter"
                >
                  <Plus className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
