"use client";

import React from "react";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  ChevronDown,
  CreditCard,
  History,
  Info,
  Layers,
  RotateCcw,
  Shield,
  Sparkles,
} from "lucide-react";
import type { CardPaymentLogRecord, CreditCardRecord } from "@/lib/db";
import { formatINR, formatLakhs, ordinalDay } from "@/lib/format";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { HelpTip } from "../HelpUI";
import { OdometerNumber } from "../OdometerNumber";
import {
  CardClearedShimmer,
  CardUtilizationBar,
  CardZeroPayoffScope,
  ClearedSealBadge,
} from "./CardBadges";
import { cardGradient } from "./cardHelpers";

interface DesktopCardsGridProps {
  vaultLoaded: boolean;
  cards: CreditCardRecord[];
  stats: {
    totalLimit: number;
    totalDue: number;
    utilization: number;
    paidCount: number;
  };
  paymentLogsCount: number;
  dueDrafts: Record<string, string>;
  expandedHistory: Record<string, boolean>;
  logsByCard: Map<string, CardPaymentLogRecord[]>;
  safeStackIndex: number;
  activeCard: CreditCardRecord | null;
  activeCardEffectiveDue: number;
  activeCardClearSheenToken: number;
  totalDueClearSheenToken: number;
  prefersReducedMotion: boolean;
  focusedDueIdRef: React.MutableRefObject<string | null>;
  onSelectStackIndex: (idx: number) => void;
  onOpenDetail: (cardId: string) => void;
  onChangeDueDraft: (cardId: string, val: string) => void;
  onCommitInlineDue: (card: CreditCardRecord, val: string) => void;
  onResetBillingCycle: (cardId: string) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
  onToggleHistory: (cardId: string) => void;
}

export function DesktopCardsGrid({
  vaultLoaded,
  cards,
  stats,
  paymentLogsCount,
  dueDrafts,
  expandedHistory,
  logsByCard,
  safeStackIndex,
  activeCard,
  activeCardEffectiveDue,
  activeCardClearSheenToken,
  totalDueClearSheenToken,
  prefersReducedMotion,
  focusedDueIdRef,
  onSelectStackIndex,
  onOpenDetail,
  onChangeDueDraft,
  onCommitInlineDue,
  onResetBillingCycle,
  onMarkPaid,
  onToggleHistory,
}: DesktopCardsGridProps) {
  return (
    <div className="hidden lg:block space-y-6">
      {!vaultLoaded ? (
        <div className="space-y-6" aria-busy="true">
          <div className="grid grid-cols-3 gap-4">
            {[0, 1, 2].map((idx) => (
              <div key={idx} className="obsidian-card rounded-2xl p-5 space-y-2.5">
                <SkeletonBlock className="h-3.5 w-28 rounded" />
                <SkeletonBlock className="h-9 w-36 rounded-lg" />
                <SkeletonBlock className="h-3.5 w-44 max-w-full rounded" />
              </div>
            ))}
          </div>
          <div className="obsidian-card rounded-2xl p-5 space-y-4">
            <SkeletonBlock className="h-4 w-40 rounded" />
            <div className="flex gap-2">
              <SkeletonBlock className="h-10 w-28 rounded-xl" />
              <SkeletonBlock className="h-10 w-32 rounded-xl" />
              <SkeletonBlock className="h-10 w-24 rounded-xl" />
            </div>
            <SkeletonBlock className="h-48 w-full rounded-2xl" />
          </div>
        </div>
      ) : (
        <>
          {/* Vault KPI Strip */}
          <div className="grid grid-cols-3 gap-4">
            <div className="obsidian-card rounded-2xl p-5">
              <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                Total Credit Limit
              </span>
              <div className="mt-2 flex items-baseline gap-2.5">
                <span className="text-3xl font-bold font-mono tabular-nums text-white">
                  {formatLakhs(stats.totalLimit)}
                </span>
                <span className="text-xs font-mono tabular-nums text-zinc-500">
                  {formatINR(stats.totalLimit)}
                </span>
              </div>
              <p className="mt-1 text-xs text-emerald-400 flex items-center gap-1 tabular-nums">
                <Shield className="h-3.5 w-3.5" /> Across {cards.length} credit lines
              </p>
            </div>

            <div className="obsidian-card rounded-2xl p-5">
              <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                Total Amount Due
              </span>
              <div className="mt-2 flex items-baseline gap-2.5">
                <OdometerNumber
                  value={stats.totalDue}
                  format={(n) => formatINR(n)}
                  formatDelta={(abs) => formatINR(abs)}
                  ready={vaultLoaded}
                  scopeKey="wallet-desktop-total-due"
                  showDelta
                  deltaPolarity="debt"
                  hapticOnChange
                  className="text-3xl font-bold text-amber-400"
                />
              </div>
              <p className="mt-1 text-xs text-zinc-400 tabular-nums">
                {stats.paidCount} of {cards.length} marked paid · {paymentLogsCount} payments logged
              </p>
            </div>

            <div className="obsidian-card rounded-2xl p-5 flex flex-col justify-between">
              <div className="flex items-center justify-between">
                <span className="text-xs uppercase tracking-wider text-zinc-400 font-medium">
                  Overall Utilization
                </span>
                <span className="text-sm font-mono font-bold tabular-nums text-emerald-400">
                  {stats.utilization.toFixed(1)}%
                </span>
              </div>
              <div className="relative mt-3 h-3 w-full rounded-full bg-white/[0.06] overflow-hidden">
                <motion.div
                  initial={{ width: 0 }}
                  animate={{ width: `${Math.min(100, stats.utilization)}%` }}
                  className={`h-full rounded-full ${
                    stats.utilization > 30 ? "bg-amber-500" : "bg-emerald-500"
                  }`}
                />
                {totalDueClearSheenToken > 0 && (
                  <span
                    key={totalDueClearSheenToken}
                    aria-hidden="true"
                    className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
                  />
                )}
              </div>
              <p className="mt-2 text-xs text-zinc-500">Healthy target: under 30% utilization</p>
            </div>
          </div>

          {/* Interactive Visual Card Stack */}
          {cards.length > 0 && (
            <div className="obsidian-card rounded-2xl p-5 w-full max-w-full min-w-0">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Layers className="h-4 w-4 text-amber-400" />
                  <h2 className="text-sm font-semibold text-white">Interactive Card Stack</h2>
                </div>
                <span className="text-xs text-zinc-500">
                  Tap card preview for full perks, rules &amp; fine print
                </span>
              </div>

              <div className="flex gap-2 overflow-x-auto no-scrollbar pb-3">
                {cards.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => onSelectStackIndex(idx)}
                    className={`shrink-0 min-h-[40px] rounded-xl px-3.5 py-1.5 text-xs font-medium border transition ${
                      idx === safeStackIndex
                        ? "bg-amber-500/20 border-amber-500/45 text-amber-300"
                        : "bg-white/[0.03] border-white/[0.06] text-zinc-400 hover:text-zinc-200"
                    }`}
                  >
                    {c.card}
                  </button>
                ))}
              </div>

              {activeCard && (
                <motion.div
                  key={activeCard.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => onOpenDetail(activeCard.id)}
                  className={`keep-dark-card card-specular-rim relative overflow-hidden cursor-pointer rounded-2xl border p-6 bg-gradient-to-br ${cardGradient(
                    activeCard
                  )} shadow-2xl hover:brightness-110 transition`}
                >
                  <CardClearedShimmer
                    sheenToken={activeCardClearSheenToken}
                    reducedMotion={prefersReducedMotion}
                    roundedClass="rounded-2xl"
                  />
                  <div className="relative z-10 flex flex-wrap items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="rounded-md bg-white/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200">
                          {activeCard.network || "Card"}
                        </span>
                        <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
                          {activeCard.type}
                        </span>
                        <span className="rounded-md bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-300">
                          {activeCard.annual_fee || "LTF"}
                        </span>
                        <ClearedSealBadge
                          effectiveDue={activeCardEffectiveDue}
                          sheenToken={activeCardClearSheenToken}
                          reducedMotion={prefersReducedMotion}
                        />
                      </div>
                      <h3 className="text-2xl font-bold text-white mt-2">{activeCard.card}</h3>
                      <p className="text-xs text-zinc-300/90 mt-1 max-w-2xl">
                        {activeCard.reward_rate_summary}
                      </p>
                    </div>
                    <div className="text-right">
                      <div className="text-[11px] uppercase tracking-wider text-zinc-400">
                        Current Due
                      </div>
                      <div className="text-2xl font-bold font-mono tabular-nums text-white">
                        <OdometerNumber
                          value={activeCardEffectiveDue}
                          format={(n) => formatINR(n)}
                          ready={vaultLoaded}
                          scopeKey={`stack-${activeCard.id}`}
                          className="text-2xl font-bold text-white"
                        />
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

          {/* All Cards Grid with Inline Editable Dues + History Drawer */}
          <div className="grid grid-cols-2 xl:grid-cols-3 gap-4">
            {cards.map((card) => {
              const draftStr = dueDrafts[card.id] ?? String(card.amount_due);
              const effectiveDue = Math.max(0, parseFloat(draftStr) || 0);
              const util =
                card.card_limit > 0 ? Math.min(100, (effectiveDue / card.card_limit) * 100) : 0;
              const isPaid = Boolean(card.payment_status);
              const cardLogs = logsByCard.get(card.id) || [];
              const historyOpen = Boolean(expandedHistory[card.id]);

              return (
                <CardZeroPayoffScope
                  key={card.id}
                  effectiveDue={effectiveDue}
                  ready={vaultLoaded}
                  scopeKey={`grid-seal-${card.id}`}
                >
                  {(gridSheenToken) => (
                    <motion.div
                      whileHover={{ y: -2 }}
                      className={`keep-dark-card relative overflow-hidden min-w-0 max-w-full rounded-2xl border p-5 bg-gradient-to-br ${cardGradient(
                        card
                      )} flex flex-col justify-between gap-4`}
                    >
                      <CardClearedShimmer
                        sheenToken={gridSheenToken}
                        reducedMotion={prefersReducedMotion}
                        roundedClass="rounded-2xl"
                      />
                      <div className="relative z-10">
                        <div className="flex items-start justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => onOpenDetail(card.id)}
                            className="text-left group flex-1 min-w-0"
                          >
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-white/10 text-zinc-200">
                                {card.network}
                              </span>
                              <span className="text-[10px] font-semibold px-2 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/25">
                                {card.type}
                              </span>
                              <ClearedSealBadge
                                effectiveDue={effectiveDue}
                                sheenToken={gridSheenToken}
                                reducedMotion={prefersReducedMotion}
                              />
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
                            onClick={() => onOpenDetail(card.id)}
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
                                onChange={(e) => onChangeDueDraft(card.id, e.target.value)}
                                onBlur={(e) => {
                                  if (focusedDueIdRef.current === card.id) {
                                    focusedDueIdRef.current = null;
                                  }
                                  onCommitInlineDue(card, e.target.value);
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
                            <div className="text-xs font-mono font-semibold tabular-nums text-zinc-300">
                              {card.card_limit > 0 ? formatLakhs(card.card_limit) : "₹0 / Shared"}
                            </div>
                          </div>
                        </div>

                        {/* Utilization Bar */}
                        <div className="mt-3">
                          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
                            <span>Utilization</span>
                            <span className="font-mono tabular-nums">{util.toFixed(1)}%</span>
                          </div>
                          <CardUtilizationBar
                            effectiveDue={effectiveDue}
                            utilPct={util}
                            ready={vaultLoaded}
                            scopeKey={`grid-${card.id}`}
                            className="h-2 w-full rounded-full bg-black/40"
                          />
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
                                onClick={() => onResetBillingCycle(card.id)}
                                title="Reset cycle for this card"
                                aria-label={`Reset cycle for ${card.card}`}
                                className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] text-zinc-400 hover:text-white"
                              >
                                <RotateCcw className="h-3.5 w-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => onMarkPaid(card)}
                              className={`min-h-[44px] inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-semibold transition active:scale-95 ${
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
                            onClick={() => onToggleHistory(card.id)}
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
                            <div className="mt-1.5 rounded-xl bg-black/35 border border-white/[0.06] p-2.5 space-y-1.5">
                              {cardLogs.length === 0 ? (
                                <div className="text-[11px] text-zinc-500 text-center py-1">
                                  No payments logged yet. Click &ldquo;Mark Paid&rdquo; to record.
                                </div>
                              ) : (
                                cardLogs.slice(0, 6).map((log) => (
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
                                    <span className="font-mono font-semibold tabular-nums text-emerald-400">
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
                  )}
                </CardZeroPayoffScope>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}
