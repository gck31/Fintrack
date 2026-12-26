"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowRight,
  History,
  Pencil,
  Plus,
  Trash2,
  TrendingDown,
  TrendingUp,
} from "lucide-react";
import type { InvestmentStrategyRecord, StrategyTradeRecord } from "@/lib/db";
import {
  formatQty,
  formatStrategyMoney,
  type StrategyLedgerSummary,
} from "@/lib/strategyLedger";
import { usePrefersReducedMotion } from "../../OdometerNumber";
import {
  isInteractiveTarget,
  TRADE_ACTIONS,
  triggerHaptic,
} from "./strategyHelpers";

interface StrategyHistoryViewProps {
  activeStrategy: InvestmentStrategyRecord;
  activeSummary: StrategyLedgerSummary;
  confirmDeleteTradeId: string | null;
  onOpenActionSheet: (prefill?: { tradeToEdit?: StrategyTradeRecord }) => void;
  onDeleteTrade: (trade: StrategyTradeRecord) => void;
  onGoOverview: () => void;
  onGoHoldings: () => void;
}

export function StrategyHistoryView({
  activeStrategy,
  activeSummary,
  confirmDeleteTradeId,
  onOpenActionSheet,
  onDeleteTrade,
  onGoOverview,
  onGoHoldings,
}: StrategyHistoryViewProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const subViewTouchRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
    ignore: boolean;
  } | null>(null);

  return (
    <motion.div
      key="view-history"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -18 }}
      transition={{ duration: prefersReducedMotion ? 0.1 : 0.18, ease: "easeOut" }}
      data-no-tab-swipe="true"
      onTouchStart={(e) => {
        if (e.touches.length !== 1) return;
        subViewTouchRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          atTop: (typeof window !== "undefined" ? window.scrollY || 0 : 0) <= 4,
          ignore: isInteractiveTarget(e.target),
        };
      }}
      onTouchEnd={(e) => {
        const st = subViewTouchRef.current;
        subViewTouchRef.current = null;
        if (!st || st.ignore || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - st.x;
        const dy = e.changedTouches[0].clientY - st.y;
        if (dx < -55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          triggerHaptic(10);
          onGoHoldings();
          return;
        }
        if (st.atTop && dy > 70 && dy > Math.abs(dx) * 1.3) {
          triggerHaptic(10);
          onGoOverview();
        }
      }}
      className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 border border-white/[0.09]"
    >
      {/* 2-Way Return Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/[0.07] min-w-0">
        <button
          type="button"
          onClick={() => onOpenActionSheet()}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black active:scale-95 transition shrink-0"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Log Action</span>
        </button>

        <div className="text-center min-w-0 flex-1 px-1">
          <div className="text-xs font-bold text-white truncate">{activeStrategy.name}</div>
          <div className="text-[11px] text-zinc-400 truncate">
            History ({activeSummary.trades.length})
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoHoldings();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 active:scale-95 transition shrink-0"
        >
          <span>Holdings</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>

      {activeSummary.trades.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center space-y-3">
          <div className="mx-auto h-10 w-10 rounded-xl bg-white/[0.05] flex items-center justify-center">
            <History className="h-5 w-5 text-zinc-400" />
          </div>
          <p className="text-xs text-zinc-400">
            No actions logged for <strong className="text-white">{activeStrategy.name}</strong> yet.
          </p>
          <button
            type="button"
            onClick={() => onOpenActionSheet()}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black"
          >
            <Plus className="h-4 w-4" />
            <span>Log First Action</span>
          </button>
        </div>
      ) : (
        <div className="space-y-2.5">
          {activeSummary.trades.map((tr) => {
            const meta = TRADE_ACTIONS.find((a) => a.value === tr.action) ?? TRADE_ACTIONS[0];
            const realized = activeSummary.tradeRealizedPnl[tr.id];
            const hasRealized = realized !== undefined;
            const gross = tr.quantity * tr.price;
            const confirmingDel = confirmDeleteTradeId === tr.id;

            return (
              <div
                key={tr.id}
                className="rounded-2xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[11px] font-bold border ${meta.toneClass}`}
                      >
                        {meta.shortLabel}
                      </span>
                      <span className="text-sm font-bold font-mono text-white">{tr.ticker}</span>
                      <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                        {tr.trade_date}
                      </span>
                    </div>

                    <div className="text-xs font-mono tabular-nums text-zinc-300">
                      {tr.action === "DIVIDEND"
                        ? `Income: ${formatStrategyMoney(gross, activeStrategy.currency, true)}`
                        : `${formatQty(tr.quantity)} × ${formatStrategyMoney(
                            tr.price,
                            activeStrategy.currency,
                            true
                          )} = ${formatStrategyMoney(gross, activeStrategy.currency)}`}
                      {tr.fx_rate_inr ? ` · FX ₹${tr.fx_rate_inr}` : ""}
                    </div>

                    {tr.note && (
                      <div className="text-[11px] text-zinc-400 break-words">{tr.note}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      aria-label={`Edit ${tr.ticker} trade`}
                      onClick={() => onOpenActionSheet({ tradeToEdit: tr })}
                      className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl hover:bg-white/[0.08] text-zinc-400 hover:text-white transition"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${tr.ticker} trade`}
                      onClick={() => onDeleteTrade(tr)}
                      className={`cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl transition ${
                        confirmingDel
                          ? "bg-rose-500/20 border border-rose-500/40 text-rose-300 px-2"
                          : "hover:bg-rose-500/15 text-zinc-400 hover:text-rose-400"
                      }`}
                    >
                      {confirmingDel ? (
                        <span className="text-[11px] font-bold">Confirm</span>
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                    </button>
                  </div>
                </div>

                {hasRealized && (
                  <div className="pt-1.5 border-t border-white/[0.06] flex items-center justify-between text-[11px]">
                    <span className="text-zinc-500">
                      {tr.action === "DIVIDEND" ? "Dividend Realized" : "Realized P&L"}
                    </span>
                    <span
                      className={`font-mono tabular-nums font-bold flex items-center gap-1 ${
                        realized >= 0 ? "text-emerald-400" : "text-rose-400"
                      }`}
                    >
                      {realized >= 0 ? (
                        <TrendingUp className="h-3 w-3" />
                      ) : (
                        <TrendingDown className="h-3 w-3" />
                      )}
                      {realized >= 0 ? "+" : ""}
                      {formatStrategyMoney(realized, activeStrategy.currency, true)}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoOverview();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-zinc-200"
        >
          <ArrowDown className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
          <span>Overview</span>
        </button>
        <span className="text-[11px] text-zinc-500 hidden sm:inline">
          Swipe ← Holdings · ↓ Overview
        </span>
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoHoldings();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-emerald-400"
        >
          <span>Holdings</span>
          <ArrowRight className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </motion.div>
  );
}
