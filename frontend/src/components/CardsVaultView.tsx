"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Award,
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  History,
  Info,
  Layers,
  RefreshCw,
  RotateCcw,
  Shield,
  Sparkles,
  X,
} from "lucide-react";
import {
  db,
  logCardPaymentLocal,
  resetCardsBillingCycleLocal,
  saveCreditCardLocal,
  type CardPaymentLogRecord,
  type CreditCardRecord,
} from "@/lib/db";
import { resolveApiUrl } from "@/lib/api";
import { getStoredActiveMonth } from "@/lib/finance";
import { formatINR, formatLakhs, ordinalDay } from "@/lib/format";
import { syncWithServer } from "@/lib/sync";
import { GuideToggleButton, HelpTip, SectionGuide, useSectionGuide } from "./HelpUI";

function cardGradient(card: CreditCardRecord): string {
  const theme = (card.card_visual_theme || card.card).toLowerCase();
  if (theme.includes("regalia")) {
    return "from-amber-950/85 via-[#1c1810] to-[#121216] border-amber-500/40";
  }
  if (theme.includes("amex")) {
    return "from-slate-700/80 via-[#1a202c] to-[#121216] border-slate-300/35";
  }
  if (theme.includes("uni-wave") || theme.includes("wave")) {
    return "from-yellow-950/65 via-[#1c1912] to-[#121216] border-yellow-500/30";
  }
  if (theme.includes("uni-upi") || theme.includes("upi")) {
    return "from-teal-950/70 via-[#111b1b] to-[#121216] border-teal-500/30";
  }
  if (theme.includes("swiggy")) {
    return "from-orange-950/75 via-[#1e1410] to-[#121216] border-orange-500/35";
  }
  if (theme.includes("sbi-cashback") || theme.includes("cashback")) {
    return "from-emerald-950/75 via-[#101e1a] to-[#121216] border-emerald-500/35";
  }
  if (theme.includes("sbi")) {
    return "from-sky-950/75 via-[#101a24] to-[#121216] border-sky-500/30";
  }
  if (theme.includes("kotak") || theme.includes("pvr")) {
    return "from-rose-950/75 via-[#1e1217] to-[#121216] border-rose-500/35";
  }
  return "from-zinc-800/70 via-[#17171c] to-[#121216] border-white/15";
}

function parseJsonArray(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function CardsVaultView() {
  const [cards, setCards] = useState<CreditCardRecord[]>([]);
  const [paymentLogs, setPaymentLogs] = useState<CardPaymentLogRecord[]>([]);
  const [dueDrafts, setDueDrafts] = useState<Record<string, string>>({});
  const [expandedHistory, setExpandedHistory] = useState<Record<string, boolean>>({});
  const [activeStackIndex, setActiveStackIndex] = useState(0);
  const [detailCard, setDetailCard] = useState<CreditCardRecord | null>(null);
  const [refreshingIntel, setRefreshingIntel] = useState(false);
  const [intelToast, setIntelToast] = useState<string | null>(null);
  const focusedDueIdRef = useRef<string | null>(null);
  const guide = useSectionGuide("cards");

  const loadVault = useCallback(async () => {
    const [list, logs] = await Promise.all([
      db.credit_cards.where("is_deleted").equals(0).sortBy("row_order"),
      db.card_payment_logs.where("is_deleted").equals(0).reverse().sortBy("paid_at"),
    ]);
    setCards(list);
    setPaymentLogs(logs);
    setDueDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const c of list) {
        next[c.id] =
          focusedDueIdRef.current === c.id && prev[c.id] !== undefined
            ? prev[c.id]
            : String(c.amount_due);
      }
      return next;
    });
  }, []);

  useEffect(() => {
    loadVault();
    const handler = () => loadVault();
    window.addEventListener("fintrack:synced", handler);
    window.addEventListener("fintrack:local-change", handler);
    return () => {
      window.removeEventListener("fintrack:synced", handler);
      window.removeEventListener("fintrack:local-change", handler);
    };
  }, [loadVault]);

  useEffect(() => {
    if (!detailCard) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDetailCard(null);
    };
    const handleAndroidBack = (e: Event) => {
      e.preventDefault();
      setDetailCard(null);
    };
    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("fintrack:android-back", handleAndroidBack);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("fintrack:android-back", handleAndroidBack);
    };
  }, [detailCard]);

  const stats = useMemo(() => {
    const totalLimit = cards.reduce((s, c) => s + c.card_limit, 0);
    const totalDue = cards.reduce((s, c) => {
      const draft = parseFloat(dueDrafts[c.id] ?? String(c.amount_due));
      return s + (Number.isNaN(draft) ? c.amount_due : draft);
    }, 0);
    const utilization = totalLimit > 0 ? (totalDue / totalLimit) * 100 : 0;
    const paidCount = cards.filter((c) => c.payment_status === 1).length;
    return { totalLimit, totalDue, utilization, paidCount };
  }, [cards, dueDrafts]);

  const logsByCard = useMemo(() => {
    const map = new Map<string, CardPaymentLogRecord[]>();
    for (const log of paymentLogs) {
      const arr = map.get(log.card_id) || [];
      arr.push(log);
      map.set(log.card_id, arr);
    }
    return map;
  }, [paymentLogs]);

  const commitInlineDue = async (card: CreditCardRecord, rawVal: string) => {
    const numeric = Math.max(0, Math.round((parseFloat(rawVal) || 0) * 100) / 100);
    if (numeric === card.amount_due) return;
    await saveCreditCardLocal({ ...card, amount_due: numeric });
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleMarkPaid = async (card: CreditCardRecord) => {
    if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
      try {
        navigator.vibrate(10);
      } catch {
        // Ignore unsupported vibration errors
      }
    }
    const draftVal = dueDrafts[card.id] ?? String(card.amount_due);
    const amountPaid = Math.max(0, Math.round((parseFloat(draftVal) || 0) * 100) / 100);
    const billingMonth = getStoredActiveMonth();
    await logCardPaymentLocal(card, amountPaid, billingMonth);
    setDueDrafts((prev) => ({ ...prev, [card.id]: "0" }));
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleResetBillingCycle = async (cardId?: string) => {
    await resetCardsBillingCycleLocal(cardId);
    await loadVault();
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
    if (navigator.onLine) syncWithServer(false).catch(() => {});
  };

  const handleRefreshIntel = async () => {
    if (refreshingIntel) return;
    setRefreshingIntel(true);
    try {
      const res = await fetch(resolveApiUrl("/api/cards/refresh-intel"), { method: "POST" });
      if (!res.ok) throw new Error("Failed to refresh intel");
      const data = await res.json();
      await syncWithServer(true);
      await loadVault();
      setIntelToast(
        `Refreshed ${data.refreshed_count} cards (${data.online_fetched} live web updates)`
      );
      setTimeout(() => setIntelToast(null), 3500);
    } catch {
      setIntelToast("Offline — using locally cached card intelligence");
      setTimeout(() => setIntelToast(null), 3000);
    } finally {
      setRefreshingIntel(false);
    }
  };

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
            Credit Cards Vault
          </h1>
          <p className="text-xs text-zinc-400 mt-1">
            Track credit limits, statement dues, payment logs, and card perks.
          </p>
        </div>
        <div className="flex items-center gap-2 flex-wrap">
          <GuideToggleButton open={guide.open} onClick={guide.toggle} />
          <button
            onClick={handleRefreshIntel}
            disabled={refreshingIntel}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] px-3 py-2 text-xs font-semibold text-zinc-200 transition active:scale-95 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 text-emerald-400 ${refreshingIntel ? "animate-spin" : ""}`} />
            Refresh Intel
          </button>
          <button
            onClick={() => handleResetBillingCycle()}
            className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-300 transition active:scale-95"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Start New Billing Cycle
          </button>
        </div>
      </div>

      <SectionGuide
        open={guide.open}
        onDismiss={guide.dismiss}
        heading="Cards Vault Quick Guide"
        items={[
          {
            title: "Inline Due Editing",
            desc: "Type any statement due directly into the ₹ box on a card—utilization bars and totals update immediately and save offline.",
          },
          {
            title: "Mark Paid & Payment Logs",
            desc: "Clicking Mark Paid logs the exact typed ₹ amount into that card's Payment History drawer and resets its due to ₹0.",
          },
          {
            title: "Tap Card for Decoded Fine Print",
            desc: "Tap any card header or stack preview to view reward rates, fee waivers, and plain-English category exclusions.",
          },
        ]}
      />

      {intelToast && (
        <div className="rounded-xl bg-emerald-500/15 border border-emerald-500/30 px-4 py-2.5 text-xs font-medium text-emerald-300">
          {intelToast}
        </div>
      )}

      {/* Vault KPI Strip (Horizontal snap-scroll on mobile) */}
      <div className="flex sm:grid sm:grid-cols-3 w-full max-w-full overflow-x-auto sm:overflow-visible snap-x snap-mandatory gap-3 sm:gap-4 no-scrollbar pb-1 sm:pb-0">
        <div className="w-[76vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card rounded-2xl p-4 sm:p-5">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
            Total Credit Limit
          </span>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono text-white">
              {formatLakhs(stats.totalLimit)}
            </span>
            <span className="text-xs font-mono text-zinc-500">{formatINR(stats.totalLimit)}</span>
          </div>
          <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1">
            <Shield className="h-3.5 w-3.5" /> Across {cards.length} credit lines
          </p>
        </div>

        <div className="w-[76vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card rounded-2xl p-4 sm:p-5">
          <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
            Total Amount Due
          </span>
          <div className="mt-2 flex items-baseline gap-2.5">
            <span className="text-3xl font-bold font-mono text-amber-400">
              {formatINR(stats.totalDue)}
            </span>
          </div>
          <p className="mt-1 text-xs text-zinc-400">
            {stats.paidCount} of {cards.length} marked paid · {paymentLogs.length} payments logged
          </p>
        </div>

        <div className="w-[76vw] max-w-[300px] sm:w-auto sm:max-w-none snap-center shrink-0 obsidian-card rounded-2xl p-4 sm:p-5 flex flex-col justify-between">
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
        <div className="obsidian-card rounded-2xl p-4 sm:p-5 w-full max-w-full min-w-0">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-amber-400" />
              <h2 className="text-sm font-semibold text-white">Interactive Card Stack</h2>
            </div>
            <span className="text-xs text-zinc-500">Tap card preview for full perks &amp; fine print</span>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
            {cards.map((c, idx) => (
              <button
                key={c.id}
                onClick={() => setActiveStackIndex(idx)}
                className={`shrink-0 min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-medium border transition ${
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
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={() => setDetailCard(cards[activeStackIndex])}
              className={`keep-dark-card cursor-pointer rounded-2xl border p-6 bg-gradient-to-br ${cardGradient(
                cards[activeStackIndex]
              )} shadow-2xl hover:brightness-110 transition`}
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
                    <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-300">
                      {cards[activeStackIndex].annual_fee || "LTF"}
                    </span>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold text-white mt-2">
                    {cards[activeStackIndex].card}
                  </h3>
                  <p className="text-xs text-zinc-300/90 mt-1 max-w-2xl">
                    {cards[activeStackIndex].reward_rate_summary}
                  </p>
                </div>
                <div className="text-right">
                  <div className="text-[11px] uppercase tracking-wider text-zinc-400">Current Due</div>
                  <div className="text-2xl font-bold font-mono text-white">
                    {formatINR(cards[activeStackIndex].amount_due)}
                  </div>
                  <span className="inline-flex items-center gap-1 text-[11px] text-emerald-300 mt-1">
                    <Info className="h-3 w-3" /> Tap for Card Intel
                  </span>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}

      {/* All 9 Cards Grid with Inline Editable Dues + History Drawer */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {cards.map((card) => {
          const draftStr = dueDrafts[card.id] ?? String(card.amount_due);
          const effectiveDue = Math.max(0, parseFloat(draftStr) || 0);
          const util =
            card.card_limit > 0 ? Math.min(100, (effectiveDue / card.card_limit) * 100) : 0;
          const isPaid = Boolean(card.payment_status);
          const cardLogs = logsByCard.get(card.id) || [];
          const historyOpen = Boolean(expandedHistory[card.id]);

          return (
            <motion.div
              key={card.id}
              whileHover={{ y: -2 }}
              className={`keep-dark-card min-w-0 max-w-full rounded-2xl border p-4 sm:p-5 bg-gradient-to-br ${cardGradient(
                card
              )} flex flex-col justify-between gap-4`}
            >
              <div>
                {/* Card Header (tap title area to open Detail Sheet) */}
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setDetailCard(card)}
                    className="text-left group flex-1 min-w-0"
                  >
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                        {card.network}
                      </span>
                      <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                        {card.type}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-white mt-2 flex items-center gap-1.5 group-hover:text-emerald-300 transition">
                      <CreditCard className="h-4 w-4 text-zinc-400 shrink-0" />
                      <span className="truncate">{card.card}</span>
                    </h3>
                    {card.reward_rate_summary && (
                      <p className="text-[11px] text-zinc-400 mt-1 line-clamp-2">
                        {card.reward_rate_summary}
                      </p>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => setDetailCard(card)}
                    aria-label={`View ${card.card} intelligence`}
                    className="shrink-0 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.14] text-zinc-300"
                    title="View Card Intel & Fine Print"
                  >
                    <Info className="h-4 w-4" />
                  </button>
                </div>

                {/* Always-Editable Inline Amount Due + Limit */}
                <div className="mt-4 flex items-end justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <label className="text-[11px] text-zinc-400 flex items-center gap-1 mb-1">
                      <span>Amount Due</span>
                      <HelpTip text="Type statement balance directly here. Clicking Mark Paid records this amount in Payment History and resets due to ₹0." />
                    </label>
                    <div className="flex items-center min-h-[42px] rounded-xl bg-black/40 border border-white/15 focus-within:border-emerald-500/60 px-2.5 py-1.5">
                      <span className="text-sm font-mono text-zinc-400 mr-1">₹</span>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="0.01"
                        min="0"
                        value={draftStr}
                        onFocus={() => {
                          focusedDueIdRef.current = card.id;
                        }}
                        onChange={(e) =>
                          setDueDrafts((prev) => ({ ...prev, [card.id]: e.target.value }))
                        }
                        onBlur={(e) => {
                          if (focusedDueIdRef.current === card.id) {
                            focusedDueIdRef.current = null;
                          }
                          commitInlineDue(card, e.target.value);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.currentTarget.blur();
                          }
                        }}
                        className="w-full bg-transparent text-lg font-bold font-mono text-white focus:outline-none tabular-nums"
                      />
                    </div>
                  </div>

                  <div className="text-right shrink-0 pb-1">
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
                      style={{ width: `${Math.max(effectiveDue > 0 ? 3 : 0, util)}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* Statement / Due Badges + Mark Paid */}
              <div className="pt-3 border-t border-white/[0.08] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-300">
                    <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                      <Sparkles className="h-3 w-3 text-zinc-400" />
                      Stmt {ordinalDay(card.statement_gen)}
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-lg bg-black/30 px-2 py-1 border border-white/[0.06]">
                      <CalendarClock className="h-3 w-3 text-amber-400" />
                      Due {ordinalDay(card.bill_due)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    {isPaid && (
                      <button
                        type="button"
                        onClick={() => handleResetBillingCycle(card.id)}
                        title="Reset cycle for this card"
                        aria-label={`Reset cycle for ${card.card}`}
                        className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleMarkPaid(card)}
                      className={`min-h-[40px] inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
                        isPaid && effectiveDue === 0
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-500/35"
                          : "bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/35"
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      {isPaid && effectiveDue === 0
                        ? `Paid${card.payment_date ? ` · ${card.payment_date}` : ""}`
                        : "Mark Paid"}
                    </button>
                  </div>
                </div>

                {/* Collapsible Payment History Drawer */}
                <div>
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedHistory((prev) => ({ ...prev, [card.id]: !historyOpen }))
                    }
                    className="w-full min-h-[40px] flex items-center justify-between rounded-xl bg-black/25 hover:bg-black/40 px-3 py-1.5 text-[11px] text-zinc-400 transition"
                  >
                    <span className="flex items-center gap-1.5">
                      <History className="h-3 w-3 text-emerald-400" />
                      Payment History ({cardLogs.length})
                    </span>
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${
                        historyOpen ? "rotate-180" : ""
                      }`}
                    />
                  </button>

                  {historyOpen && (
                    <div className="mt-1.5 rounded-xl bg-black/35 border border-white/[0.06] p-2.5 space-y-1.5 max-h-32 overflow-y-auto">
                      {cardLogs.length === 0 ? (
                        <div className="text-[11px] text-zinc-500 text-center py-1">
                          No payments logged yet. Click &ldquo;Mark Paid&rdquo; to record.
                        </div>
                      ) : (
                        cardLogs.map((log) => (
                          <div
                            key={log.id}
                            className="flex items-center justify-between text-[11px] border-b last:border-b-0 border-white/[0.05] pb-1 last:pb-0"
                          >
                            <span className="text-zinc-300">
                              {log.billing_month || "Cycle"} ·{" "}
                              <span className="text-zinc-500">
                                {new Date(log.paid_at).toLocaleDateString()}
                              </span>
                            </span>
                            <span className="font-mono font-semibold text-emerald-400">
                              {formatINR(log.amount_paid)}
                            </span>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })}
      </div>

      {/* CRED-Style Card Intelligence Detail Sheet */}
      <AnimatePresence>
        {detailCard && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setDetailCard(null)}
            className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4"
          >
            <motion.div
              initial={{ y: 40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-xl max-h-[88vh] overflow-y-auto obsidian-card rounded-t-3xl sm:rounded-3xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-widest text-amber-400">
                  Card Intelligence Sheet
                </span>
                <button
                  onClick={() => setDetailCard(null)}
                  aria-label="Close card intelligence sheet"
                  className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Realistic Metallic Card Art Showcase */}
              <div
                className={`keep-dark-card rounded-2xl border p-6 bg-gradient-to-br ${cardGradient(
                  detailCard
                )} relative overflow-hidden shadow-2xl`}
              >
                <div className="flex items-center justify-between">
                  {/* Metallic EMV Chip */}
                  <div className="h-8 w-11 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30" />
                  <span className="rounded-md bg-black/30 border border-white/15 px-2.5 py-1 text-xs font-bold uppercase tracking-widest text-white">
                    {detailCard.network || "CARD"}
                  </span>
                </div>

                {detailCard.image_url && (
                  <img
                    src={detailCard.image_url}
                    alt={detailCard.card}
                    className="mt-3 h-14 object-contain rounded-lg opacity-90"
                  />
                )}

                <div className="mt-6">
                  <div className="text-[11px] uppercase tracking-widest text-zinc-300/75">
                    {detailCard.type} · {detailCard.status}
                  </div>
                  <h2 className="text-2xl font-bold text-white tracking-tight mt-0.5">
                    {detailCard.card}
                  </h2>
                </div>

                <div className="mt-5 flex items-center justify-between text-xs font-mono text-zinc-300">
                  <span>
                    Limit:{" "}
                    <strong className="text-white">
                      {detailCard.card_limit > 0 ? formatINR(detailCard.card_limit) : "Shared"}
                    </strong>
                  </span>
                  <span>
                    Stmt {ordinalDay(detailCard.statement_gen)} · Due {ordinalDay(detailCard.bill_due)}
                  </span>
                </div>
              </div>

              {/* Fee & Waiver Badges */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider">Annual Fee</div>
                  <div className="text-sm font-bold text-white mt-1">
                    {detailCard.annual_fee || "—"}
                  </div>
                </div>
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
                  <div className="text-[11px] text-zinc-500 uppercase tracking-wider">Fee Waiver</div>
                  <div className="text-sm font-semibold text-emerald-400 mt-1">
                    {detailCard.fee_waiver_rule || "—"}
                  </div>
                </div>
              </div>

              {/* TL;DR Reward Rate */}
              <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                  <Award className="h-4 w-4" />
                  TL;DR Reward Rate
                </div>
                <p className="text-sm text-zinc-100 mt-1.5 leading-relaxed">
                  {detailCard.reward_rate_summary}
                </p>
              </div>

              {/* Key Perks */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                  <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                  Key Perks &amp; Milestones
                </h4>
                <ul className="space-y-2">
                  {parseJsonArray(detailCard.key_perks).map((perk, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-xs text-zinc-200 flex items-start gap-2.5"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 mt-1.5 shrink-0" />
                      <span>{perk}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Fine Print Decoded */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  Fine Print Decoded (Caps &amp; Exclusions)
                </h4>
                <ul className="space-y-2">
                  {parseJsonArray(detailCard.fine_print_decoded).map((rule, idx) => (
                    <li
                      key={idx}
                      className="rounded-xl bg-amber-500/5 border border-amber-500/20 px-3.5 py-2.5 text-xs text-zinc-300 flex items-start gap-2.5"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-amber-400 mt-1.5 shrink-0" />
                      <span>{rule}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {detailCard.last_fetched_at && (
                <p className="text-[11px] text-zinc-500 text-right font-mono">
                  Intel updated: {new Date(detailCard.last_fetched_at).toLocaleString()}
                </p>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
