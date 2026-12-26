"use client";

import React, { useState } from "react";
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  History,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type {
  CardPaymentLogRecord,
  CreditCardRecord,
  NoteVoucherRecord,
} from "@/lib/db";
import { formatINR, ordinalDay } from "@/lib/format";
import { BottomSheet } from "../BottomSheet";
import { HelpTip } from "../HelpUI";
import { cardGradient, parseJsonArray } from "./cardHelpers";

type DetailTab = "intel" | "history" | "rules";

interface CardDetailSheetProps {
  card: CreditCardRecord | null;
  dueDraftValue: string;
  logs: CardPaymentLogRecord[];
  rules: NoteVoucherRecord[];
  newCardRuleText: string;
  confirmDeleteRuleId: string | null;
  focusedDueIdRef: React.MutableRefObject<string | null>;
  onClose: () => void;
  onChangeDueDraft: (cardId: string, val: string) => void;
  onCommitInlineDue: (card: CreditCardRecord, val: string) => void;
  onResetBillingCycle: (cardId: string) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
  onRuleTextChange: (val: string) => void;
  onAddCardRule: (e: React.FormEvent) => void;
  onDeleteCardRule: (rule: NoteVoucherRecord) => void;
}

function CardDetailBody({
  card,
  dueDraftValue,
  logs,
  rules,
  newCardRuleText,
  confirmDeleteRuleId,
  focusedDueIdRef,
  onClose,
  onChangeDueDraft,
  onCommitInlineDue,
  onResetBillingCycle,
  onMarkPaid,
  onRuleTextChange,
  onAddCardRule,
  onDeleteCardRule,
}: Omit<CardDetailSheetProps, "card"> & { card: CreditCardRecord }) {
  const [activeTab, setActiveTab] = useState<DetailTab>("intel");
  const effDue = Math.max(0, parseFloat(dueDraftValue) || 0);
  const util = card.card_limit > 0 ? Math.min(100, (effDue / card.card_limit) * 100) : 0;
  const isPaid = Boolean(card.payment_status);
  const perks = parseJsonArray(card.key_perks);
  const finePrint = parseJsonArray(card.fine_print_decoded);

  return (
    <>
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-widest text-amber-400">
          Card Details &amp; Intel
        </span>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close card intelligence sheet"
          className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-zinc-300"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Compact Metallic Card Showcase */}
      <div
        className={`keep-dark-card rounded-2xl border p-4 sm:p-5 bg-gradient-to-br ${cardGradient(
          card
        )} relative overflow-hidden shadow-2xl`}
      >
        <div className="flex items-center justify-between">
          <div className="h-7 w-10 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30" />
          <span className="rounded-md bg-black/30 border border-white/15 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-widest text-white">
            {card.network || "CARD"}
          </span>
        </div>

        <div className="mt-3.5">
          <div className="text-[11px] uppercase tracking-widest text-zinc-300/75">
            {card.type} · {card.status}
          </div>
          <h2 className="text-xl sm:text-2xl font-bold text-white tracking-tight mt-0.5">
            {card.card}
          </h2>
        </div>

        <div className="mt-3.5 flex items-center justify-between text-xs font-mono tabular-nums text-zinc-300 flex-wrap gap-2">
          <span>
            Limit:{" "}
            <strong className="text-white">
              {card.card_limit > 0 ? formatINR(card.card_limit) : "Shared"}
            </strong>
          </span>
          <span>
            Stmt {ordinalDay(card.statement_gen)} · Due {ordinalDay(card.bill_due)}
          </span>
        </div>
      </div>

      {/* Speed 1 Top Action: Inline Amount Due + Utilization + 1-Tap Mark Paid */}
      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="flex-1 min-w-0">
            <label className="text-[11px] text-zinc-400 flex items-center gap-1 mb-1">
              <span>Amount Due (₹)</span>
              <HelpTip text="Edit statement due directly. Mark Paid logs the exact ₹ amount to Payment History and resets due to ₹0." />
            </label>
            <div className="flex items-center min-h-[44px] rounded-xl bg-[#16161A] border border-white/15 focus-within:border-emerald-500/60 px-3 py-1.5">
              <span className="text-sm font-mono text-zinc-400 mr-1.5">₹</span>
              <input
                type="number"
                inputMode="decimal"
                step="0.01"
                min="0"
                value={dueDraftValue}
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
                className="w-full bg-transparent text-xl font-bold font-mono text-white focus:outline-none tabular-nums"
              />
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {isPaid && (
              <button
                type="button"
                onClick={() => onResetBillingCycle(card.id)}
                title="Reset cycle for this card"
                aria-label={`Reset cycle for ${card.card}`}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300"
              >
                <RotateCcw className="h-4 w-4" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onMarkPaid(card)}
              className={`min-h-[44px] flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold border transition active:scale-95 ${
                isPaid && effDue === 0
                  ? "bg-emerald-500/20 text-emerald-300 border-emerald-500/35"
                  : "bg-amber-500 hover:bg-amber-400 text-black border-amber-400"
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              {isPaid && effDue === 0
                ? `Paid${card.payment_date ? ` · ${card.payment_date}` : ""}`
                : "Mark Paid"}
            </button>
          </div>
        </div>

        <div>
          <div className="flex justify-between text-[11px] text-zinc-400 mb-1">
            <span>Utilization</span>
            <span className="font-mono font-semibold tabular-nums text-zinc-200">
              {util.toFixed(1)}%
            </span>
          </div>
          <div className="h-2 w-full rounded-full bg-white/[0.06] overflow-hidden">
            <div
              className={`h-full rounded-full transition-all ${
                util > 30 ? "bg-amber-500" : "bg-emerald-500"
              }`}
              style={{ width: `${Math.max(effDue > 0 ? 3 : 0, util)}%` }}
            />
          </div>
        </div>
      </div>

      {/* Tabbed Sections (Intel | History | Rules) so dense info never piles up */}
      <div
        role="tablist"
        aria-label="Card intelligence sections"
        className="grid grid-cols-3 gap-1 rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-1"
      >
        {(
          [
            { id: "intel", label: "Intel" },
            { id: "history", label: `History (${logs.length})` },
            { id: "rules", label: `Rules (${rules.length})` },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] rounded-xl px-2 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                active
                  ? "bg-emerald-500 text-black font-bold"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {activeTab === "intel" && (
        <div className="space-y-4">
          {/* Fee & Waiver Badges */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                Annual Fee
              </div>
              <div className="text-sm font-bold text-white mt-1">
                {card.annual_fee || "—"}
              </div>
            </div>
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5">
              <div className="text-[11px] text-zinc-500 uppercase tracking-wider">
                Fee Waiver
              </div>
              <div className="text-sm font-semibold text-emerald-400 mt-1">
                {card.fee_waiver_rule || "—"}
              </div>
            </div>
          </div>

          {card.reward_rate_summary && (
            <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/25 p-4">
              <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-emerald-300">
                <Award className="h-4 w-4" />
                TL;DR Reward Rate
              </div>
              <p className="text-sm text-zinc-100 mt-1.5 leading-relaxed">
                {card.reward_rate_summary}
              </p>
            </div>
          )}

          {perks.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Key Perks &amp; Milestones
              </h4>
              <ul className="space-y-2">
                {perks.map((perk, idx) => (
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
          )}

          {finePrint.length > 0 && (
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-amber-300 flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                Fine Print Decoded
              </h4>
              <ul className="space-y-2">
                {finePrint.map((rule, idx) => (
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
          )}

          {card.last_fetched_at && (
            <p className="text-[11px] text-zinc-500 text-right font-mono tabular-nums">
              Intel updated: {new Date(card.last_fetched_at).toLocaleString()}
            </p>
          )}
        </div>
      )}

      {activeTab === "history" && (
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
          <h4 className="text-xs font-bold uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
            <History className="h-3.5 w-3.5 text-emerald-400" />
            Payment History ({logs.length})
          </h4>
          {logs.length === 0 ? (
            <p className="text-xs text-zinc-500 py-2">
              No payments logged yet. Tap &ldquo;Mark Paid&rdquo; above to record a cycle payment.
            </p>
          ) : (
            <div className="space-y-2">
              {logs.map((log) => (
                <div
                  key={log.id}
                  className="flex items-center justify-between text-xs border-b last:border-b-0 border-white/[0.05] pb-2 last:pb-0"
                >
                  <span className="text-zinc-300">
                    {log.billing_month || "Cycle"} ·{" "}
                    <span className="text-zinc-500">
                      {new Date(log.paid_at).toLocaleDateString()}
                    </span>
                  </span>
                  <span className="font-mono font-bold tabular-nums text-emerald-400">
                    {formatINR(log.amount_paid)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "rules" && (
        <div className="space-y-3">
          <h4 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
            <Zap className="h-3.5 w-3.5 text-emerald-400" />
            Cashback Routing Rules ({rules.length})
          </h4>

          {rules.length > 0 ? (
            <ul className="space-y-2">
              {rules.map((rule) => {
                const confirming = confirmDeleteRuleId === rule.id;
                return (
                  <li
                    key={rule.id}
                    className="rounded-xl bg-[#0D0D0F] border border-emerald-500/20 px-3.5 py-2.5 text-xs text-zinc-200 flex items-start justify-between gap-2.5"
                  >
                    <div className="min-w-0 flex-1">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-400 block">
                        {rule.title}
                      </span>
                      <p className="mt-0.5 leading-relaxed">{rule.content}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => onDeleteCardRule(rule)}
                      aria-label={
                        confirming
                          ? "Tap again to confirm delete routing rule"
                          : "Delete routing rule"
                      }
                      className={`min-h-[40px] shrink-0 rounded-lg px-2 flex items-center justify-center gap-1 transition ${
                        confirming
                          ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 font-semibold text-[11px]"
                          : "min-w-[40px] text-zinc-500 hover:text-rose-400"
                      }`}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      {confirming && <span>Confirm</span>}
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="text-xs text-zinc-500">
              No routing rules saved for {card.card} yet.
            </p>
          )}

          <form onSubmit={onAddCardRule} className="flex items-center gap-2">
            <input
              type="text"
              value={newCardRuleText}
              onChange={(e) => onRuleTextChange(e.target.value)}
              placeholder={`Add routing note for ${card.card}...`}
              className="flex-1 min-w-0 min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white placeholder:text-zinc-500 focus:outline-none focus:border-emerald-500/50"
            />
            <button
              type="submit"
              className="min-h-[40px] shrink-0 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-3.5 py-2 transition active:scale-95"
            >
              + Rule
            </button>
          </form>
        </div>
      )}
    </>
  );
}

export function CardDetailSheet(props: CardDetailSheetProps) {
  useBackLayer(Boolean(props.card), props.onClose, "card-detail-sheet", 25);

  return (
    <BottomSheet
      open={Boolean(props.card)}
      onClose={props.onClose}
      maxWidthClass="max-w-xl"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      ariaLabel="Card details and intelligence"
    >
      {props.card && (
        <CardDetailBody key={props.card.id} {...props} card={props.card} />
      )}
    </BottomSheet>
  );
}
