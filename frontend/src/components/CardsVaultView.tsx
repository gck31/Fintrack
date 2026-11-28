"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  CreditCard,
  Layers,
  Pencil,
  Shield,
  Sparkles,
} from "lucide-react";
import { db, saveCreditCardLocal, type CreditCardRecord } from "@/lib/db";
import { formatINR, formatLakhs, ordinalDay } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";

function cardGradient(card: CreditCardRecord): string {
  const name = card.card.toLowerCase();
  if (name.includes("regalia")) {
    return "from-amber-950/80 via-[#1b1812] to-[#121216] border-amber-500/35";
  }
  if (name.includes("amex")) {
    return "from-slate-800/80 via-[#171b24] to-[#121216] border-slate-400/30";
  }
  if (name.includes("uni")) {
    return "from-yellow-950/60 via-[#191713] to-[#121216] border-yellow-500/25";
  }
  if (name.includes("swiggy")) {
    return "from-orange-950/70 via-[#1d1512] to-[#121216] border-orange-500/30";
  }
  if (name.includes("sbi")) {
    return "from-emerald-950/70 via-[#111c1a] to-[#121216] border-emerald-500/30";
  }
  return "from-zinc-800/60 via-[#17171c] to-[#121216] border-white/10";
}

export function CardsVaultView() {
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [activeStackIndex, setActiveStackIndex] = useState(0);
  const [editingCard, setEditingCard] = useState<CreditCardRecord | null>(null);
  const [dueInput, setDueInput] = useState("");
  const [payDateInput, setPayDateInput] = useState("");

  const loadCards = useCallback(async () => {
    const list = await db.credit_cards.where("is_deleted").equals(0).sortBy("row_order");
    setCards(list);
  }, []);

  useEffect(() => {
    loadCards();
    const handler = () => loadCards();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
    };
  }, [loadCards]);

  const stats = useMemo(() => {
    const totalLimit = cards.reduce((s, c) => s + c.card_limit, 0);
    const totalDue = cards.reduce((s, c) => s + c.amount_due, 0);
    const utilization = totalLimit > 0 ? (totalDue / totalLimit) * 100 : 0;
    const paidCount = cards.filter((c) => c.payment_status === 1).length;
    return { totalLimit, totalDue, utilization, paidCount };
  }, [cards]);

  const togglePaid = async (card: CreditCardRecord) => {
    const nextStatus = card.payment_status ? 0 : 1;
    const todayLabel = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });
    await saveCreditCardLocal({
      ...card,
      payment_status: nextStatus,
      payment_date: nextStatus ? card.payment_date || todayLabel : "",
    });
    await loadCards();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const openEdit = (card: CreditCardRecord) => {
    setEditingCard(card);
    setDueInput(String(card.amount_due));
    setPayDateInput(card.payment_date);
  };

  const saveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingCard) return;
    await saveCreditCardLocal({
      ...editingCard,
      amount_due: parseFloat(dueInput) || 0,
      payment_date: payDateInput.trim(),
    });
    setEditingCard(null);
    await loadCards();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            CRED-Style Portfolio
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
            Credit Cards Vault
          </h1>
        </div>
        <div className="text-xs text-zinc-400 flex items-center gap-2">
          <Shield className="h-4 w-4 text-emerald-400" />
          <span>{cards.length} active cards tracked locally</span>
        </div>
      </div>

      {/* Vault KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="obsidian-card rounded-2xl p-5">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
            Total Credit Limit
          </span>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono text-white">
              {formatLakhs(stats.totalLimit)}
            </span>
            <span className="text-xs font-mono text-zinc-500">{formatINR(stats.totalLimit)}</span>
          </div>
          <p className="mt-1 text-xs text-emerald-400">Across {cards.length} credit lines</p>
        </div>

        <div className="obsidian-card rounded-2xl p-5">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
            Total Amount Due
          </span>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono text-amber-400">
              {formatINR(stats.totalDue)}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            {stats.paidCount} of {cards.length} marked paid
          </p>
        </div>

        <div className="obsidian-card rounded-2xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
              Overall Utilization
            </span>
            <span className="text-sm font-mono font-bold text-emerald-400">
              {stats.utilization.toFixed(1)}%
            </span>
          </div>
          <div className="mt-3 h-3 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${Math.min(100, stats.utilization)}%` }}
              className={`h-full rounded-full ${
                stats.utilization > 30 ? "bg-amber-500" : "bg-emerald-500"
              }`}
            />
          </div>
          <p className="mt-2 text-xs text-zinc-500">Healthy target: under 30% utilization</p>
        </div>
      </div>

      {/* Interactive Visual Card Stack */}
      {cards.length > 0 && (
        <div className="obsidian-card rounded-2xl p-5">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-white">Interactive Card Stack</h2>
            </div>
            <span className="text-xs text-zinc-500">Tap any card tab to inspect</span>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
            {cards.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => setActiveStackIndex(idx)}
                className={`shrink-0 rounded-xl px-3 py-1.5 text-xs font-medium border transition ${
                  idx === activeStackIndex
                    ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                    : "bg-white/[0.03] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                }`}
              >
                {c.card}
              </button>
            ))}
          </div>

          {cards[activeStackIndex] && (
            <motion.div
              key={cards[activeStackIndex].id}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              className={`rounded-2xl border p-6 bg-gradient-to-br ${cardGradient(
                cards[activeStackIndex]
              )} shadow-2xl`}
            >
              <div className="flex flex-wrap items-start justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200">
                      {cards[activeStackIndex].network || "Card"}
                    </span>
                    <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                      {cards[activeStackIndex].type}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white mt-2">
                    {cards[activeStackIndex].card}
                  </h3>
                </div>
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">Current Due</div>
                  <div className="text-2xl font-bold font-mono text-white">
                    {formatINR(cards[activeStackIndex].amount_due)}
                  </div>
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="rounded-xl bg-black/30 p-3 border border-white/[0.06]">
                  <div className="text-zinc-500">Limit</div>
                  <div className="font-mono font-bold text-zinc-100 mt-0.5">
                    {cards[activeStackIndex].card_limit > 0
                      ? formatINR(cards[activeStackIndex].card_limit)
                      : "Shared / ₹0"}
                  </div>
                </div>
                <div className="rounded-xl bg-black/30 p-3 border border-white/[0.06]">
                  <div className="text-zinc-500">Statement Gen</div>
                  <div className="font-mono font-bold text-zinc-100 mt-0.5">
                    {ordinalDay(cards[activeStackIndex].statement_gen)}
                  </div>
                </div>
                <div className="rounded-xl bg-black/30 p-3 border border-white/[0.06]">
                  <div className="text-zinc-500">Bill Due Date</div>
                  <div className="font-mono font-bold text-amber-300 mt-0.5">
                    {ordinalDay(cards[activeStackIndex].bill_due)}
                  </div>
                </div>
                <div className="rounded-xl bg-black/30 p-3 border border-white/[0.06]">
                  <div className="text-zinc-500">Status</div>
                  <div className="font-semibold text-emerald-400 mt-0.5">
                    {cards[activeStackIndex].payment_status
                      ? `Paid ${cards[activeStackIndex].payment_date ? `(${cards[activeStackIndex].payment_date})` : ""}`
                      : "Pending"}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* All 9 Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((card) => {
          const util =
            card.card_limit > 0 ? Math.min(100, (card.amount_due / card.card_limit) * 100) : 0;
          const isPaid = Boolean(card.payment_status);

          return (
            <motion.div
              key={card.id}
              whileHover={{ y: -2 }}
              className={`rounded-2xl border p-5 bg-gradient-to-br ${cardGradient(
                card
              )} flex flex-col justify-between gap-4`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                        {card.network}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        {card.type}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-2 flex items-center gap-1.5">
                      <CreditCard className="h-4 w-4 text-zinc-400" />
                      {card.card}
                    </h3>
                  </div>

                  <button
                    onClick={() => openEdit(card)}
                    className="p-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                    title="Edit due amount"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                </div>

                {/* Amount Due & Limit */}
                <div className="mt-4 flex items-end justify-between">
                  <div>
                    <div className="text-[11px] text-zinc-400">Amount Due</div>
                    <div className="text-xl font-bold font-mono text-white">
                      {formatINR(card.amount_due)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-zinc-500">Limit</div>
                    <div className="text-xs font-mono font-semibold text-zinc-300">
                      {card.card_limit > 0 ? formatLakhs(card.card_limit) : "₹0 / Shared"}
                    </div>
                  </div>
                </div>

                {/* Utilization Bar */}
                <div className="mt-3">
                  <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                    <span>Utilization</span>
                    <span className="font-mono">{util.toFixed(1)}%</span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-black/40 overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all ${
                        util > 30 ? "bg-amber-500" : "bg-emerald-500"
                      }`}
                      style={{ width: `${Math.max(card.amount_due > 0 ? 3 : 0, util)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Statement / Due Badges + Paid Toggle */}
              <div className="pt-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-[11px] text-zinc-300">
                  <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                    <Sparkles className="h-3 w-3 text-zinc-400" />
                    Stmt {ordinalDay(card.statement_gen)}
                  </span>
                  <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                    <CalendarClock className="h-3 w-3 text-amber-400" />
                    Due {ordinalDay(card.bill_due)}
                  </span>
                </div>

                <button
                  onClick={() => togglePaid(card)}
                  className={`inline-flex items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold transition active:scale-95 ${
                    isPaid
                      ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                      : "bg-amber-500/20 text-amber-300 border border-amber-500/35"
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {isPaid ? (card.payment_date ? `Paid · ${card.payment_date}` : "Paid") : "Mark Paid"}
                </button>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* Edit Due Modal */}
      {editingCard && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <form onSubmit={saveEdit} className="w-full max-w-sm obsidian-card rounded-2xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Update {editingCard.card}</h3>
            <div>
              <label className="text-xs text-zinc-400">Amount Due (₹)</label>
              <input
                type="number"
                step="0.01"
                value={dueInput}
                onChange={(e) => setDueInput(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white font-mono"
              />
            </div>
            <div>
              <label className="text-xs text-zinc-400">Payment Date Label</label>
              <input
                placeholder="e.g. 13 Feb"
                value={payDateInput}
                onChange={(e) => setPayDateInput(e.target.value)}
                className="mt-1 w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="flex gap-2 justify-end">
              <button
                type="button"
                onClick={() => setEditingCard(null)}
                className="px-4 py-2 rounded-xl text-xs text-zinc-400 hover:text-white"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-500 text-black font-bold text-xs"
              >
                Save Offline
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
