"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowUpRight,
  Calendar,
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
  type ExpenseRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type NoteVoucherRecord,
  type PaymentModeRecord,
  type TagColorRecord,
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

export function ModesOptimizerView() {
  const [modes, setModes] = useState<PaymentModeRecord[]>([]);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [monthlyRecords, setMonthlyRecords] = useState<MonthlyRecord[]>([]);
  const [monthsMeta, setMonthsMeta] = useState<MonthMetaRecord[]>([]);
  const [notesVouchers, setNotesVouchers] = useState<NoteVoucherRecord[]>([]);
  const [tagColors, setTagColors] = useState<TagColorRecord[]>([]);
  const [activeMonth, setActiveMonth] = useState<string>(getStoredActiveMonth);
  const [newRuleText, setNewRuleText] = useState("");
  const [newRuleTitle, setNewRuleTitle] = useState("SBI Cashback CC");
  const guide = useSectionGuide("rewards");

  const loadAll = useCallback(async () => {
    const [m, exps, mrs, mMeta, nv, tColors] = await Promise.all([
      db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
      db.expenses.where("is_deleted").equals(0).toArray(),
      db.monthly_records.where("is_deleted").equals(0).toArray(),
      db.months_meta.where("is_deleted").equals(0).toArray(),
      db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
      db.tag_colors.where("is_deleted").equals(0).toArray(),
    ]);
    setModes(m);
    setExpenses(exps);
    setMonthlyRecords(mrs);
    setMonthsMeta(mMeta);
    setNotesVouchers(nv);
    setTagColors(tColors);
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

  const bumpTxCount = async (displayedMode: PaymentModeRecord, delta: number) => {
    if (displayedMode.tx_count + delta < 0) return;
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
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-emerald-400">
            Milestone Caps &amp; Gift Cards
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white mt-0.5">
            Rewards &amp; Vouchers
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Track monthly card milestone caps, gift-card cashback routes, and prepaid voucher balances.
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
              Paid expenses on Dashboard auto-update these bars for {activeMonth}; use − / + for manual ad-hoc tx adjustments.
            </p>
          </div>
          <span className="text-xs text-zinc-500">Amex · Regalia Gold · Swiggy HDFC · PayzApp</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {cappedModes.map((m) => {
            const pct = m.monthly_limit > 0 ? Math.min(100, (m.amount_used / m.monthly_limit) * 100) : 0;
            const remaining = Math.max(0, m.monthly_limit - m.amount_used);
            const tagHex = getTagColorHex(tagColorMap, m.name);
            const pillStyle = getTagPillStyle(tagHex);
            return (
              <div key={m.id} className="obsidian-card rounded-2xl p-4 space-y-3">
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
            <span className="text-[11px] text-zinc-500">SBI Cashback &amp; Regalia Gold</span>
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
              className="w-full sm:w-40 min-w-0 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
            />
            <input
              value={newRuleText}
              onChange={(e) => setNewRuleText(e.target.value)}
              placeholder="Add cashback routing rule or note..."
              className="flex-1 min-w-0 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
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
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 lg:col-span-5 min-w-0 max-w-full space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white flex items-center gap-2">
              <Ticket className="h-4 w-4 text-amber-400" />
              Voucher Balance Trackers
              <HelpTip text="Prepaid gift card pools (e.g. Myntra ₹25,000, Amazon Pay ₹10,000). Log spend with one tap to track what remains." />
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
                      className="flex-1 min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] py-2 text-xs font-semibold text-zinc-200 active:scale-95 transition"
                    >
                      - ₹500
                    </button>
                    <button
                      onClick={() => adjustVoucherSpend(v, 1000)}
                      className="flex-1 min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-white/[0.1] py-2 text-xs font-semibold text-zinc-200 active:scale-95 transition"
                    >
                      - ₹1,000
                    </button>
                    <button
                      onClick={() => adjustVoucherSpend(v, -v.used_amount)}
                      className="min-h-[40px] rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 px-3 py-2 text-xs font-semibold text-emerald-300 active:scale-95 transition"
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
    </div>
  );
}
