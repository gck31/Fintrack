"use client";

import React, { useRef } from "react";
import { motion } from "framer-motion";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  BarChart3,
  Layers,
  Pencil,
  Plus,
} from "lucide-react";
import type {
  InvestmentStrategyRecord,
  StrategyTradeAction,
} from "@/lib/db";
import { formatINR } from "@/lib/format";
import {
  formatQty,
  formatRelativeAge,
  formatStrategyMoney,
  type HoldingSortKey,
  type TickerOverlapItem,
  type SortDirection,
  type StrategyHoldingSummary,
  type StrategyLedgerSummary,
} from "@/lib/strategyLedger";
import { usePrefersReducedMotion } from "../../OdometerNumber";
import { HoldingsPourSection } from "./HoldingsPourSection";
import {
  isInteractiveTarget,
  triggerHaptic,
  type HoldingsTab,
} from "./strategyHelpers";

interface StrategyHoldingsViewProps {
  activeStrategy: InvestmentStrategyRecord;
  activeSummary: StrategyLedgerSummary;
  holdingsTab: HoldingsTab;
  setHoldingsTab: (tab: HoldingsTab) => void;
  holdingSortKey: HoldingSortKey;
  setHoldingSortKey: (key: HoldingSortKey) => void;
  holdingSortDir: SortDirection;
  setHoldingSortDir: React.Dispatch<React.SetStateAction<SortDirection>>;
  overlapOnlyMulti: boolean;
  setOverlapOnlyMulti: React.Dispatch<React.SetStateAction<boolean>>;
  sortedStrategyHoldings: StrategyHoldingSummary[];
  overlapItems: TickerOverlapItem[];
  effectiveUsdInr: number | null;
  spotlightTicker: string | null;
  setSpotlightTicker: React.Dispatch<React.SetStateAction<string | null>>;
  editingCmpTicker: string | null;
  setEditingCmpTicker: (ticker: string | null) => void;
  cmpDraft: string;
  setCmpDraft: (val: string) => void;
  onSaveManualCmp: (holding: StrategyHoldingSummary) => void;
  onOpenActionSheet: (prefill?: {
    ticker?: string;
    stockName?: string;
    action?: StrategyTradeAction;
  }) => void;
  onGoOverview: () => void;
  onGoHistory: () => void;
  onGoSimulator: () => void;
}

export function StrategyHoldingsView({
  activeStrategy,
  activeSummary,
  holdingsTab,
  setHoldingsTab,
  holdingSortKey,
  setHoldingSortKey,
  holdingSortDir,
  setHoldingSortDir,
  overlapOnlyMulti,
  setOverlapOnlyMulti,
  sortedStrategyHoldings,
  overlapItems,
  effectiveUsdInr,
  spotlightTicker,
  setSpotlightTicker,
  editingCmpTicker,
  setEditingCmpTicker,
  cmpDraft,
  setCmpDraft,
  onSaveManualCmp,
  onOpenActionSheet,
  onGoOverview,
  onGoHistory,
  onGoSimulator,
}: StrategyHoldingsViewProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const subViewTouchRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
    blockedX: boolean;
    ignore: boolean;
  } | null>(null);

  return (
    <motion.div
      key="view-holdings"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: 18 }}
      transition={{ duration: prefersReducedMotion ? 0.1 : 0.18, ease: "easeOut" }}
      data-no-tab-swipe="true"
      onTouchStart={(e) => {
        if (e.touches.length !== 1) return;
        const target = e.target as HTMLElement | null;
        const scrollBox = target?.closest('[data-scroll-x="true"]') as HTMLElement | null;
        subViewTouchRef.current = {
          x: e.touches[0].clientX,
          y: e.touches[0].clientY,
          atTop: (typeof window !== "undefined" ? window.scrollY || 0 : 0) <= 4,
          blockedX: Boolean(scrollBox && scrollBox.scrollLeft > 2),
          ignore: isInteractiveTarget(e.target),
        };
      }}
      onTouchEnd={(e) => {
        const st = subViewTouchRef.current;
        subViewTouchRef.current = null;
        if (!st || st.ignore || e.changedTouches.length !== 1) return;
        const dy = e.changedTouches[0].clientY - st.y;
        const dx = e.changedTouches[0].clientX - st.x;
        if (!st.blockedX && dx > 55 && Math.abs(dx) > Math.abs(dy) * 1.3) {
          triggerHaptic(10);
          onGoHistory();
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
          onClick={() => {
            triggerHaptic(10);
            onGoOverview();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-emerald-400 active:scale-95 transition shrink-0"
        >
          <ArrowDown className="h-3.5 w-3.5 shrink-0" />
          <span>Overview</span>
        </button>

        <div className="text-center min-w-0 flex-1 px-1">
          <div className="text-xs font-bold text-white truncate">{activeStrategy.name}</div>
          <div className="text-[11px] text-zinc-400 truncate">
            {holdingsTab === "strategy"
              ? `${activeSummary.openPositionsCount} Open Holdings`
              : "Ticker Overlap"}
          </div>
        </div>

        <button
          type="button"
          onClick={() => onOpenActionSheet()}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3 py-2 text-xs font-bold text-black active:scale-95 transition shrink-0"
        >
          <Plus className="h-3.5 w-3.5 shrink-0" />
          <span>Action</span>
        </button>
      </div>

      {/* Holdings Mode Toggle */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-1 gap-1">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setHoldingsTab("strategy");
            }}
            className={`cursor-pointer min-h-[40px] rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              holdingsTab === "strategy"
                ? "bg-emerald-500 text-black font-bold"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            Strategy Holdings
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setHoldingsTab("overlap");
            }}
            className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              holdingsTab === "overlap"
                ? "bg-emerald-500 text-black font-bold"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>Ticker Overlap</span>
          </button>
        </div>

        {holdingsTab === "overlap" && (
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              setOverlapOnlyMulti((v) => !v);
            }}
            className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
              overlapOnlyMulti
                ? "bg-amber-500/15 border-amber-500/40 text-amber-300"
                : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300"
            }`}
          >
            {overlapOnlyMulti ? "Overlapping Only (2+)" : "All Open Tickers"}
          </button>
        )}
      </div>

      {/* Tab A: Strategy Holdings */}
      {holdingsTab === "strategy" ? (
        activeSummary.holdings.length === 0 ? (
          <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center space-y-3">
            <p className="text-xs text-zinc-400">
              No open positions in <strong className="text-white">{activeStrategy.name}</strong>{" "}
              yet.
            </p>
            <button
              type="button"
              onClick={() => onOpenActionSheet()}
              className="cursor-pointer min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black"
            >
              <Plus className="h-4 w-4" />
              <span>Log First Buy</span>
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {/* Holdings Sort Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { key: "weight", label: "Weight" },
                    { key: "ticker", label: "A–Z" },
                    {
                      key: "pnl_abs",
                      label: activeStrategy.currency === "USD" ? "P&L $" : "P&L ₹",
                    },
                    { key: "pnl_pct", label: "P&L %" },
                  ] as Array<{ key: HoldingSortKey; label: string }>
                ).map((opt) => {
                  const active = holdingSortKey === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        if (holdingSortKey !== opt.key) {
                          setHoldingSortKey(opt.key);
                          setHoldingSortDir(opt.key === "ticker" ? "asc" : "desc");
                        }
                      }}
                      className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-semibold border transition tabular-nums ${
                        active
                          ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                          : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-white"
                      }`}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setHoldingSortDir((d) => (d === "asc" ? "desc" : "asc"));
                }}
                aria-label={`Sort direction ${holdingSortDir === "asc" ? "ascending" : "descending"}`}
                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-[#0D0D0F] border border-white/[0.08] px-3 py-1.5 text-xs font-semibold font-mono tabular-nums text-zinc-200 hover:text-white active:scale-95 transition"
              >
                {holdingSortDir === "asc" ? (
                  <ArrowUp className="h-3.5 w-3.5 text-emerald-400" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5 text-emerald-400" />
                )}
                <span>{holdingSortDir === "asc" ? "Asc" : "Desc"}</span>
              </button>
            </div>

            <HoldingsPourSection
              label="Holdings Pour"
              countText={`${sortedStrategyHoldings.length} stocks`}
            >
              <div className="group/holdings space-y-2.5">
                {sortedStrategyHoldings.map((h) => {
                  const isEditingCmp = editingCmpTicker === h.ticker;
                  const isSpotlighted = spotlightTicker === h.ticker;
                  const hasSpotlight = spotlightTicker !== null;
                  return (
                    <div
                      key={h.ticker}
                      onClick={(e) => {
                        if (isInteractiveTarget(e.target)) return;
                        triggerHaptic(10);
                        setSpotlightTicker((cur) => (cur === h.ticker ? null : h.ticker));
                      }}
                      className={`rounded-2xl bg-[#0D0D0F] border p-3.5 space-y-3 transition-all duration-200 cursor-pointer ${
                        hasSpotlight
                          ? isSpotlighted
                            ? "opacity-100 scale-[1.01] border-emerald-500/45 shadow-[0_8px_28px_rgba(16,185,129,0.14)] ring-1 ring-emerald-500/20"
                            : "opacity-60 scale-[0.995] border-white/[0.06]"
                          : "border-white/[0.08] sm:group-hover/holdings:opacity-75 hover:!opacity-100 hover:scale-[1.01] hover:border-emerald-500/35"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-bold font-mono text-white">
                              {h.ticker}
                            </span>
                            <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-300">
                              {h.portfolioSharePct.toFixed(1)}% weight
                            </span>
                            {h.isPriceEstimated && (
                              <span className="rounded-full bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                                Est. (Avg Cost)
                              </span>
                            )}
                          </div>
                          {(h.stockName || h.sector) && (
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {[h.stockName, h.sector].filter(Boolean).join(" · ")}
                            </div>
                          )}
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          <div className="text-right">
                            <div
                              className={`text-sm font-bold font-mono tabular-nums ${
                                h.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {h.unrealizedPnl >= 0 ? "+" : ""}
                              {formatStrategyMoney(h.unrealizedPnl, h.currency)}
                            </div>
                            <div
                              className={`text-[11px] font-mono tabular-nums ${
                                h.unrealizedPnlPct >= 0 ? "text-emerald-400" : "text-rose-400"
                              }`}
                            >
                              {h.unrealizedPnlPct >= 0 ? "+" : ""}
                              {h.unrealizedPnlPct.toFixed(2)}%
                            </div>
                          </div>

                          <button
                            type="button"
                            aria-label={`Log action for ${h.ticker}`}
                            title={`Log action for ${h.ticker}`}
                            onClick={() =>
                              onOpenActionSheet({
                                ticker: h.ticker,
                                stockName: h.stockName,
                                action: "TOP_UP",
                              })
                            }
                            className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/[0.08] text-emerald-400 active:scale-95 transition"
                          >
                            <Plus className="h-4 w-4" />
                          </button>
                        </div>
                      </div>

                      {/* Portfolio Weight Pour Bar */}
                      <div className="space-y-1">
                        <div className="h-1.5 w-full rounded-full sunset-horizon-track overflow-hidden">
                          <motion.div
                            initial={{ scaleX: 0 }}
                            whileInView={{ scaleX: 1 }}
                            viewport={{ once: true, amount: 0.25 }}
                            transition={{ type: "spring", stiffness: 120, damping: 22 }}
                            className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-500"
                            style={{
                              width: `${Math.min(100, Math.max(2, h.portfolioSharePct))}%`,
                              transformOrigin: "left",
                            }}
                          />
                        </div>
                      </div>

                      {/* Qty / Avg Buy / CMP / Value Grid */}
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-2 border-t border-white/[0.06] text-xs">
                        <div>
                          <div className="text-[11px] text-zinc-500">Qty</div>
                          <div className="font-mono tabular-nums font-semibold text-zinc-200 mt-0.5">
                            {formatQty(h.quantity)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">Avg Buy</div>
                          <div className="font-mono tabular-nums font-semibold text-zinc-200 mt-0.5">
                            {formatStrategyMoney(h.avgCost, h.currency, true)}
                          </div>
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">
                            CMP {h.priceSource ? `(${h.priceSource})` : ""}
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              triggerHaptic(10);
                              setEditingCmpTicker(h.ticker);
                              setCmpDraft(String(h.effectivePrice));
                            }}
                            className="cursor-pointer mt-0.5 inline-flex items-center gap-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-1.5 min-h-[40px] font-mono tabular-nums font-semibold text-white"
                          >
                            <span>{formatStrategyMoney(h.effectivePrice, h.currency, true)}</span>
                            <Pencil className="h-3 w-3 text-emerald-400" />
                          </button>
                          {h.priceUpdatedAt && (
                            <div className="text-[11px] font-mono tabular-nums text-zinc-500 mt-0.5">
                              {formatRelativeAge(h.priceUpdatedAt)}
                            </div>
                          )}
                        </div>
                        <div>
                          <div className="text-[11px] text-zinc-500">Market Value</div>
                          <div className="font-mono tabular-nums font-semibold text-white mt-0.5">
                            {formatStrategyMoney(h.marketValue, h.currency)}
                          </div>
                          {h.market === "US" && effectiveUsdInr && (
                            <div className="text-[11px] font-mono tabular-nums text-amber-300">
                              ≈ {formatINR(h.marketValue * effectiveUsdInr)}
                            </div>
                          )}
                        </div>
                      </div>

                      {/* Inline Manual CMP Editor */}
                      {isEditingCmp && (
                        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-[#16161A] border border-emerald-500/35 p-2.5">
                          <input
                            type="number"
                            inputMode="decimal"
                            step="any"
                            min={0}
                            value={cmpDraft}
                            onChange={(e) => setCmpDraft(e.target.value)}
                            aria-label={`Manual CMP for ${h.ticker}`}
                            placeholder={`CMP (${h.currency})`}
                            className="flex-1 min-w-[120px] min-h-[40px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                          />
                          <button
                            type="button"
                            onClick={() => onSaveManualCmp(h)}
                            className="cursor-pointer min-h-[40px] rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black"
                          >
                            Save CMP
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingCmpTicker(null)}
                            className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.06] px-3 py-2 text-xs font-semibold text-zinc-300"
                          >
                            Cancel
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </HoldingsPourSection>
          </div>
        )
      ) : /* Tab B: Cross-Strategy Ticker Overlap */ overlapItems.length === 0 ? (
        <div className="rounded-2xl bg-[#0D0D0F] border border-dashed border-white/10 p-6 text-center text-xs text-zinc-400">
          {overlapOnlyMulti
            ? "No tickers currently overlap across 2 or more strategies."
            : "No open holdings across strategies yet."}
        </div>
      ) : (
        <HoldingsPourSection label="Overlap Pour" countText={`${overlapItems.length} tickers`}>
          <div className="group/overlap space-y-2.5">
            {overlapItems.map((item) => {
              const isSpot = spotlightTicker === item.ticker;
              const hasSpot = spotlightTicker !== null;
              return (
                <div
                  key={item.key}
                  onClick={() => {
                    triggerHaptic(10);
                    setSpotlightTicker((cur) => (cur === item.ticker ? null : item.ticker));
                  }}
                  className={`rounded-2xl bg-[#0D0D0F] border p-3.5 space-y-2.5 transition-all duration-200 cursor-pointer ${
                    hasSpot
                      ? isSpot
                        ? "opacity-100 scale-[1.01] border-emerald-500/45 shadow-[0_8px_28px_rgba(16,185,129,0.14)]"
                        : "opacity-60 scale-[0.995] border-white/[0.06]"
                      : "border-white/[0.08] sm:group-hover/overlap:opacity-75 hover:!opacity-100 hover:scale-[1.01] hover:border-emerald-500/35"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-sm font-bold font-mono text-white">
                          {item.ticker}
                        </span>
                        <span className="rounded-full bg-white/[0.05] border border-white/[0.08] px-2 py-0.5 text-[11px] font-mono text-zinc-300">
                          {item.market}
                        </span>
                        {item.strategyCount >= 2 && (
                          <span className="rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[11px] font-semibold text-amber-300">
                            {item.strategyCount} strategies
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-zinc-400 mt-0.5">
                        Total {formatQty(item.totalQuantity)} sh · Wtd Avg{" "}
                        {formatStrategyMoney(item.weightedAvgCost, item.currency, true)}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="text-sm font-bold font-mono tabular-nums text-white">
                        {formatStrategyMoney(item.totalMarketValue, item.currency)}
                      </div>
                      <div
                        className={`text-[11px] font-mono tabular-nums ${
                          item.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                        }`}
                      >
                        {item.unrealizedPnl >= 0 ? "+" : ""}
                        {formatStrategyMoney(item.unrealizedPnl, item.currency)} (
                        {item.unrealizedPnlPct.toFixed(1)}%)
                      </div>
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-2 border-t border-white/[0.06]">
                    {item.allocations.map((alloc) => (
                      <div
                        key={alloc.strategyId}
                        className="flex flex-wrap items-center justify-between gap-2 text-[11px]"
                      >
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span className="font-semibold text-zinc-200 truncate">
                            {alloc.strategyName}
                          </span>
                          <span className="text-zinc-500">· {alloc.broker}</span>
                        </div>
                        <div className="font-mono tabular-nums text-zinc-300 shrink-0">
                          {formatQty(alloc.quantity)} sh ({alloc.shareOfTickerPct.toFixed(0)}%)
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </HoldingsPourSection>
      )}

      <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-xs">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoHistory();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-amber-300"
        >
          <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
          <span>History</span>
        </button>
        <span className="text-[11px] text-zinc-500 hidden sm:inline">
          Swipe right → History · ↓ Overview
        </span>
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoSimulator();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-1.5 font-semibold text-emerald-400"
        >
          <BarChart3 className="h-3.5 w-3.5 shrink-0" />
          <span>What-If</span>
        </button>
      </div>
    </motion.div>
  );
}
