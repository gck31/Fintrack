"use client";

import React, { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Pencil,
  Plus,
} from "lucide-react";
import type { InvestmentStrategyRecord } from "@/lib/db";
import { formatINR } from "@/lib/format";
import {
  computeReviewStatus,
  formatRelativeAge,
  formatStrategyCompact,
  formatStrategyMoney,
  type StrategyLedgerSummary,
} from "@/lib/strategyLedger";
import { HelpTip } from "../../HelpUI";
import { OdometerNumber, usePrefersReducedMotion } from "../../OdometerNumber";
import { PondRipple } from "../../PondRipple";
import { isInteractiveTarget, triggerHaptic } from "./strategyHelpers";

interface StrategyOverviewDeckProps {
  filteredStrategies: InvestmentStrategyRecord[];
  activeStrategy: InvestmentStrategyRecord;
  activeSummary: StrategyLedgerSummary;
  activeIndex: number;
  deckDir: 1 | -1;
  loading: boolean;
  effectiveUsdInr: number | null;
  onStepDeck: (dir: 1 | -1) => void;
  onSelectStrategyDirect: (id: string, idx: number) => void;
  onEditStrategy: (strategy: InvestmentStrategyRecord) => void;
  onOpenActionSheet: () => void;
  onOpenHoldings: () => void;
  onOpenHistory: () => void;
  onOpenSimulator: () => void;
}

export function StrategyOverviewDeck({
  filteredStrategies,
  activeStrategy,
  activeSummary,
  activeIndex,
  deckDir,
  loading,
  effectiveUsdInr,
  onStepDeck,
  onSelectStrategyDirect,
  onEditStrategy,
  onOpenActionSheet,
  onOpenHoldings,
  onOpenHistory,
  onOpenSimulator,
}: StrategyOverviewDeckProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const heroTouchRef = useRef<{
    x: number;
    y: number;
    startScrollY: number;
    ignore: boolean;
  } | null>(null);
  const heroTapRef = useRef<{ time: number; x: number; y: number } | null>(null);

  const review = activeStrategy.review_end_date
    ? computeReviewStatus(activeStrategy.review_end_date)
    : null;
  const elapsedPct = review
    ? Math.min(100, Math.max(5, ((365 - Math.max(0, review.daysLeft)) / 365) * 100))
    : 0;
  const hasBudget = Boolean(activeStrategy.target_budget && activeStrategy.target_budget > 0);

  return (
    <motion.div
      key="view-overview"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: -16 }}
      transition={{ duration: prefersReducedMotion ? 0.1 : 0.18, ease: "easeOut" }}
      data-no-tab-swipe="true"
      className="space-y-3"
    >
      {/* Swipeable Strategy Deck */}
      <div className="relative overflow-hidden rounded-3xl">
        <AnimatePresence mode="popLayout" custom={deckDir}>
          <motion.div
            key={activeStrategy.id}
            custom={deckDir}
            initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: deckDir * 44 }}
            animate={{ opacity: 1, x: 0 }}
            exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, x: deckDir * -44 }}
            transition={{ type: "spring", stiffness: 360, damping: 32 }}
            drag={filteredStrategies.length > 1 ? "x" : false}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.35}
            dragSnapToOrigin
            onDragEnd={(_, info) => {
              if (info.offset.x < -48 || info.velocity.x < -280) {
                onStepDeck(1);
              } else if (info.offset.x > 48 || info.velocity.x > 280) {
                onStepDeck(-1);
              }
            }}
            onDoubleClick={(e) => {
              if (isInteractiveTarget(e.target)) return;
              triggerHaptic(10);
              onOpenHoldings();
            }}
            onTouchStart={(e) => {
              if (e.touches.length !== 1) return;
              heroTouchRef.current = {
                x: e.touches[0].clientX,
                y: e.touches[0].clientY,
                startScrollY: typeof window !== "undefined" ? window.scrollY || 0 : 0,
                ignore: isInteractiveTarget(e.target),
              };
            }}
            onTouchEnd={(e) => {
              const st = heroTouchRef.current;
              heroTouchRef.current = null;
              if (!st || st.ignore || e.changedTouches.length !== 1) return;
              const t = e.changedTouches[0];
              const dy = t.clientY - st.y;
              const dx = t.clientX - st.x;

              if (Math.abs(dx) < 14 && Math.abs(dy) < 14) {
                const now = Date.now();
                const prev = heroTapRef.current;
                if (
                  prev &&
                  now - prev.time < 340 &&
                  Math.hypot(t.clientX - prev.x, t.clientY - prev.y) < 32
                ) {
                  heroTapRef.current = null;
                  triggerHaptic(10);
                  onOpenHoldings();
                } else {
                  heroTapRef.current = { time: now, x: t.clientX, y: t.clientY };
                }
                return;
              }

              const currentScrollY = typeof window !== "undefined" ? window.scrollY || 0 : 0;
              const scrollDelta = Math.abs(currentScrollY - st.startScrollY);
              if (dy < -72 && Math.abs(dy) > Math.abs(dx) * 1.45 && scrollDelta < 20) {
                triggerHaptic(10);
                onOpenSimulator();
              }
            }}
            className="touch-pan-y select-none obsidian-card rounded-3xl p-4 sm:p-6 space-y-3.5 sm:space-y-4 border border-white/[0.09]"
          >
            {/* Calm Header Row (Name + single metadata line + Edit button) */}
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0 space-y-0.5">
                <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
                  {activeStrategy.name}
                </h2>
                <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-zinc-400">
                  <span className="font-semibold text-emerald-400">
                    {activeStrategy.source_group}
                  </span>
                  <span>·</span>
                  <span>{activeStrategy.broker}</span>
                  <span>·</span>
                  <span className="font-mono">
                    {activeStrategy.market} {activeStrategy.currency === "USD" ? "$" : "₹"}
                  </span>
                  {activeStrategy.status !== "active" && (
                    <>
                      <span>·</span>
                      <span className="font-semibold uppercase text-amber-300">
                        {activeStrategy.status}
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div onPointerDown={(e) => e.stopPropagation()} className="shrink-0">
                <button
                  type="button"
                  onClick={() => onEditStrategy(activeStrategy)}
                  aria-label={`Edit ${activeStrategy.name}`}
                  title="Edit Strategy"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 hover:text-white active:scale-95 transition"
                >
                  <Pencil className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Primary Focal KPI Block: Current/Deployed + Net P&L */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 sm:p-4">
              <div className="space-y-0.5 min-w-0">
                <div className="text-[11px] font-medium text-zinc-400 flex items-center gap-1.5">
                  <span>Current Value</span>
                  <HelpTip text="Sum of open positions valued at latest saved/fetched CMP (falls back to avg buy price until CMP is fetched)." />
                </div>
                <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-white">
                  <OdometerNumber
                    value={activeSummary.currentMarketValue}
                    format={(n) => formatStrategyMoney(n, activeStrategy.currency)}
                    formatDelta={(abs) => formatStrategyCompact(abs, activeStrategy.currency)}
                    ready={!loading}
                    scopeKey={activeStrategy.id}
                    showDelta
                    deltaPolarity="wealth"
                    hapticOnChange
                  />
                </div>
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono tabular-nums text-zinc-400">
                  <span className="inline-flex items-center gap-1">
                    <span>Deployed</span>
                    <OdometerNumber
                      value={activeSummary.activeCostBasis}
                      format={(n) => formatStrategyCompact(n, activeStrategy.currency)}
                      formatDelta={(abs) => formatStrategyCompact(abs, activeStrategy.currency)}
                      ready={!loading}
                      scopeKey={activeStrategy.id}
                      deltaPolarity="wealth"
                      hapticOnChange
                    />
                  </span>
                  {activeStrategy.market === "US" &&
                    effectiveUsdInr &&
                    activeSummary.currentMarketValue > 0 && (
                      <span className="text-amber-300">
                        ≈ {formatINR(activeSummary.currentMarketValue * effectiveUsdInr)}
                      </span>
                    )}
                </div>
              </div>

              <div className="space-y-0.5 min-w-0 pt-2.5 sm:pt-0 border-t sm:border-t-0 border-white/[0.06] sm:text-right">
                <div className="text-[11px] font-medium text-zinc-400">Net P&amp;L</div>
                <div
                  className={`text-2xl sm:text-3xl font-bold font-mono tabular-nums flex sm:justify-end items-baseline gap-2 flex-wrap ${
                    activeSummary.netPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  <OdometerNumber
                    value={activeSummary.netPnl}
                    format={(n) =>
                      `${n >= 0 ? "+" : ""}${formatStrategyMoney(n, activeStrategy.currency)}`
                    }
                    formatDelta={(abs) => formatStrategyCompact(abs, activeStrategy.currency)}
                    ready={!loading}
                    scopeKey={activeStrategy.id}
                    showDelta
                    deltaPolarity="wealth"
                    deltaAlign="right"
                    hapticOnChange
                  />
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-white/[0.05] border border-white/[0.08]">
                    {activeSummary.returnPct >= 0 ? "+" : ""}
                    {activeSummary.returnPct.toFixed(1)}%
                  </span>
                </div>
                {activeStrategy.market === "US" && effectiveUsdInr && activeSummary.netPnl !== 0 ? (
                  <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                    ≈ {activeSummary.netPnl >= 0 ? "+" : ""}
                    {formatINR(activeSummary.netPnl * effectiveUsdInr)} (@ ₹
                    {effectiveUsdInr.toFixed(2)})
                  </div>
                ) : activeSummary.latestPriceUpdatedAt ? (
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    CMP {formatRelativeAge(activeSummary.latestPriceUpdatedAt)}
                  </div>
                ) : null}
              </div>
            </div>

            {/* Compact Budget Cap / Trial Review Bar */}
            {(hasBudget || review) && (
              <div className="relative overflow-hidden rounded-2xl bg-[#0D0D0F] border border-white/[0.06] px-3.5 py-3 space-y-2">
                {hasBudget && activeStrategy.target_budget && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="text-zinc-400 font-medium">
                        Budget · {(activeSummary.budgetUsedPct ?? 0).toFixed(0)}% deployed
                      </span>
                      <span className="font-mono tabular-nums text-white font-semibold truncate">
                        {formatStrategyCompact(
                          activeSummary.activeCostBasis,
                          activeStrategy.currency
                        )}{" "}
                        /{" "}
                        {formatStrategyCompact(
                          activeStrategy.target_budget,
                          activeStrategy.currency
                        )}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full sunset-horizon-track overflow-hidden">
                      <motion.div
                        key={`budget-pour-${activeStrategy.id}`}
                        initial={{ width: 0 }}
                        animate={{
                          width: `${Math.min(100, Math.max(0, activeSummary.budgetUsedPct ?? 0))}%`,
                        }}
                        transition={{ type: "spring", stiffness: 105, damping: 20, mass: 0.9 }}
                        className={`h-full rounded-full ${
                          (activeSummary.budgetUsedPct ?? 0) > 100
                            ? "bg-gradient-to-r from-amber-500 to-rose-500"
                            : "bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-500"
                        }`}
                      />
                    </div>
                  </div>
                )}

                {review && (
                  <div
                    className={`flex items-center justify-between gap-2 text-[11px] ${
                      hasBudget ? "pt-1.5 border-t border-white/[0.06]" : ""
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5 text-zinc-400">
                      <CalendarClock className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                      <span>1-Yr Trial</span>
                    </span>
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="hidden sm:block w-16 h-1.5 rounded-full sunset-horizon-track overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            review.tone === "rose"
                              ? "bg-gradient-to-r from-amber-500 to-rose-500"
                              : "bg-gradient-to-r from-amber-400 to-emerald-400"
                          }`}
                          style={{ width: `${elapsedPct}%` }}
                        />
                      </div>
                      <span
                        className={`font-mono tabular-nums font-semibold truncate ${
                          review.tone === "emerald"
                            ? "text-emerald-400"
                            : review.tone === "amber"
                            ? "text-amber-400"
                            : "text-rose-400"
                        }`}
                      >
                        {review.label}
                      </span>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Primary Above-the-Fold CTA: + Log Action */}
            <div onPointerDown={(e) => e.stopPropagation()}>
              <button
                type="button"
                onClick={onOpenActionSheet}
                className="relative overflow-hidden cursor-pointer w-full min-h-[44px] whitespace-nowrap px-4 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/15 active:scale-[0.98] transition"
              >
                <PondRipple tone="neutral" hapticMs={false} />
                <Plus className="relative z-10 h-4 w-4 shrink-0 stroke-[2.5]" />
                <span className="relative z-10">Log Action</span>
              </button>
            </div>

            {/* Secondary P&L Split (below primary CTA for calm 360px fold) */}
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] px-3 py-2.5 min-w-0">
                <div className="text-[11px] text-zinc-400">Unrealized</div>
                <div
                  className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
                    activeSummary.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {activeSummary.unrealizedPnl >= 0 ? "+" : ""}
                  {formatStrategyMoney(activeSummary.unrealizedPnl, activeStrategy.currency)}
                </div>
              </div>

              <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] px-3 py-2.5 min-w-0">
                <div className="text-[11px] text-zinc-400">Realized &amp; Div</div>
                <div
                  className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
                    activeSummary.realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
                  }`}
                >
                  {activeSummary.realizedPnl >= 0 ? "+" : ""}
                  {formatStrategyMoney(activeSummary.realizedPnl, activeStrategy.currency)}
                </div>
              </div>
            </div>

            {/* Flat Focused Sub-Screen Switchers */}
            <div
              onPointerDown={(e) => e.stopPropagation()}
              className="pt-2.5 border-t border-white/[0.07] space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-1.5 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenHistory();
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-amber-300 active:scale-95 transition"
                >
                  <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                  <span>History</span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                    ({activeSummary.trades.length})
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenSimulator();
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-zinc-200 active:scale-95 transition"
                >
                  <ArrowUp className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
                  <span>What-If</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenHoldings();
                  }}
                  className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-2.5 py-2 font-semibold text-emerald-400 active:scale-95 transition"
                >
                  <span>Holdings</span>
                  <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                    ({activeSummary.openPositionsCount})
                  </span>
                </button>
              </div>
              <p className="text-[11px] text-zinc-500 text-center">
                Swipe ‹ › strategies · Double-tap card for Holdings
              </p>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Minimal Centered Pagination Indicator */}
      {filteredStrategies.length > 1 && (
        <div className="flex items-center justify-center gap-0 pt-0.5">
          {filteredStrategies.map((s, idx) => (
            <button
              key={s.id}
              type="button"
              aria-label={`Select ${s.name}`}
              onClick={() => onSelectStrategyDirect(s.id, idx)}
              className="cursor-pointer min-h-[40px] px-1.5 flex items-center justify-center"
            >
              <span
                className={`block h-2 rounded-full transition-all ${
                  idx === activeIndex
                    ? "w-6 bg-emerald-400"
                    : "w-2 bg-zinc-500/35 hover:bg-zinc-400/60"
                }`}
              />
            </button>
          ))}
          <span className="ml-1.5 text-[11px] font-mono tabular-nums text-zinc-400">
            {activeIndex + 1}/{filteredStrategies.length}
          </span>
        </div>
      )}
    </motion.div>
  );
}
