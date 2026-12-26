"use client";

import React from "react";
import { AnimatePresence } from "framer-motion";
import { Briefcase, Check, Plus, RefreshCw } from "lucide-react";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { PondRipple } from "../PondRipple";
import { StrategyActionSheet } from "./strategy/StrategyActionSheet";
import { StrategyFormSheet } from "./strategy/StrategyFormSheet";
import { triggerHaptic } from "./strategy/strategyHelpers";
import { StrategyHistoryView } from "./strategy/StrategyHistoryView";
import { StrategyHoldingsView } from "./strategy/StrategyHoldingsView";
import { StrategyOverviewDeck } from "./strategy/StrategyOverviewDeck";
import { StrategySimulatorView } from "./strategy/StrategySimulatorView";
import { useStrategyLedger } from "./strategy/useStrategyLedger";

export function StrategyLedgerTool({
  autoOpenAction = false,
  focusTicker = null,
}: {
  autoOpenAction?: boolean;
  focusTicker?: string | null;
} = {}) {
  const s = useStrategyLedger({ autoOpenAction, focusTicker });

  if (s.loading) {
    return (
      <div className="space-y-4 w-full max-w-full min-w-0" aria-busy="true">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <SkeletonBlock className="h-10 w-16 rounded-xl" />
            <SkeletonBlock className="h-10 w-20 rounded-xl" />
            <SkeletonBlock className="h-10 w-24 rounded-xl" />
          </div>
          <SkeletonBlock className="h-10 w-24 rounded-xl" />
        </div>
        <div className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-4 border border-white/[0.09]">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-2 min-w-0 flex-1">
              <SkeletonBlock className="h-7 w-48 max-w-full rounded-lg" />
              <SkeletonBlock className="h-3.5 w-36 rounded" />
            </div>
            <SkeletonBlock className="h-10 w-10 rounded-xl shrink-0" />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4">
            <div className="space-y-2">
              <SkeletonBlock className="h-3.5 w-24 rounded" />
              <SkeletonBlock className="h-8 w-36 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-28 rounded" />
            </div>
            <div className="space-y-2 sm:flex sm:flex-col sm:items-end">
              <SkeletonBlock className="h-3.5 w-16 rounded" />
              <SkeletonBlock className="h-8 w-32 rounded-lg" />
              <SkeletonBlock className="h-3.5 w-24 rounded" />
            </div>
          </div>
          <SkeletonBlock className="h-11 w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3.5 w-full max-w-full min-w-0">
      {/* Top Filter & Action Bar */}
      <div className="flex items-center justify-between gap-2 min-w-0">
        <div
          data-no-tab-swipe="true"
          className="flex-1 min-w-0 flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5"
        >
          {s.sourceGroups.map((group) => {
            const active = s.sourceFilter === group;
            return (
              <button
                key={group}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  s.setSourceFilter(group);
                }}
                className={`shrink-0 whitespace-nowrap cursor-pointer min-h-[40px] rounded-xl px-3 py-2 text-xs font-semibold border transition active:scale-95 ${
                  active
                    ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300 liquid-glass-pill"
                    : "bg-[#16161A] border-white/[0.08] text-zinc-400 hover:text-white"
                }`}
              >
                {group}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {s.toast && (
            <span
              className={`hidden sm:inline-flex items-center gap-1 rounded-full px-3 py-1 text-[11px] font-semibold border ${
                s.toast.tone === "emerald"
                  ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
                  : s.toast.tone === "amber"
                  ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                  : "bg-rose-500/15 border-rose-500/35 text-rose-300"
              }`}
            >
              <Check className="h-3 w-3 shrink-0" />
              <span className="truncate max-w-[210px]">{s.toast.text}</span>
            </span>
          )}

          <button
            type="button"
            onClick={() => s.openStrategyModal(null)}
            aria-label="New Strategy"
            title="New Strategy"
            className="cursor-pointer min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-[#16161A] border border-white/[0.09] text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition shrink-0"
          >
            <Plus className="h-4 w-4 text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={() => void s.handleFetchCmps(false)}
            disabled={s.fetchingQuotes || !s.activeStrategy}
            className="relative overflow-hidden cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-200 hover:text-white hover:border-emerald-500/40 active:scale-95 transition disabled:opacity-50 shrink-0"
          >
            <PondRipple tone="emerald" hapticMs={false} />
            <RefreshCw
              className={`relative z-10 h-3.5 w-3.5 text-emerald-400 shrink-0 ${
                s.fetchingQuotes ? "animate-spin" : ""
              }`}
            />
            <span className="relative z-10">{s.fetchingQuotes ? "Fetching..." : "Fetch CMPs"}</span>
          </button>
        </div>
      </div>

      {/* Mobile Toast Banner */}
      {s.toast && (
        <div
          className={`sm:hidden rounded-xl px-3 py-2 text-xs font-medium flex items-center gap-1.5 border ${
            s.toast.tone === "emerald"
              ? "bg-emerald-500/15 border-emerald-500/35 text-emerald-300"
              : s.toast.tone === "amber"
              ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
              : "bg-rose-500/15 border-rose-500/35 text-rose-300"
          }`}
        >
          <Check className="h-3.5 w-3.5 shrink-0" />
          <span className="truncate">{s.toast.text}</span>
        </div>
      )}

      {/* Empty State or Focused Flat Sub-Screens */}
      {s.filteredStrategies.length === 0 ? (
        <div className="obsidian-card rounded-3xl p-8 text-center space-y-4">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 flex items-center justify-center">
            <Briefcase className="h-6 w-6 text-emerald-400" />
          </div>
          <div className="space-y-1">
            <h3 className="text-base font-bold text-white">No strategies in {s.sourceFilter}</h3>
            <p className="text-xs text-zinc-400">
              Sync with your laptop SQLite server to load starter strategies, or create a custom
              strategy now.
            </p>
          </div>
          <button
            type="button"
            onClick={() => s.openStrategyModal(null)}
            className="cursor-pointer min-h-[44px] inline-flex items-center gap-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 px-5 py-2.5 text-xs font-bold text-black transition"
          >
            <Plus className="h-4 w-4" />
            <span>Create Strategy</span>
          </button>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {s.viewMode === "overview" && s.activeStrategy && s.activeSummary && (
            <StrategyOverviewDeck
              filteredStrategies={s.filteredStrategies}
              activeStrategy={s.activeStrategy}
              activeSummary={s.activeSummary}
              activeIndex={s.activeIndex}
              deckDir={s.deckDir}
              loading={s.loading}
              effectiveUsdInr={s.effectiveUsdInr}
              onStepDeck={s.stepDeck}
              onSelectStrategyDirect={s.selectStrategyDirect}
              onEditStrategy={s.openStrategyModal}
              onOpenActionSheet={() => s.openActionSheet()}
              onOpenHoldings={() => {
                s.setHoldingsTab("strategy");
                s.setViewMode("holdings");
              }}
              onOpenHistory={() => s.setViewMode("history")}
              onOpenSimulator={() => s.setViewMode("simulator")}
            />
          )}

          {s.viewMode === "holdings" && s.activeStrategy && s.activeSummary && (
            <StrategyHoldingsView
              activeStrategy={s.activeStrategy}
              activeSummary={s.activeSummary}
              holdingsTab={s.holdingsTab}
              setHoldingsTab={s.setHoldingsTab}
              holdingSortKey={s.holdingSortKey}
              setHoldingSortKey={s.setHoldingSortKey}
              holdingSortDir={s.holdingSortDir}
              setHoldingSortDir={s.setHoldingSortDir}
              overlapOnlyMulti={s.overlapOnlyMulti}
              setOverlapOnlyMulti={s.setOverlapOnlyMulti}
              sortedStrategyHoldings={s.sortedStrategyHoldings}
              overlapItems={s.overlapItems}
              effectiveUsdInr={s.effectiveUsdInr}
              spotlightTicker={s.spotlightTicker}
              setSpotlightTicker={s.setSpotlightTicker}
              editingCmpTicker={s.editingCmpTicker}
              setEditingCmpTicker={s.setEditingCmpTicker}
              cmpDraft={s.cmpDraft}
              setCmpDraft={s.setCmpDraft}
              onSaveManualCmp={(h) => void s.handleSaveManualCmp(h)}
              onOpenActionSheet={s.openActionSheet}
              onGoOverview={() => s.setViewMode("overview")}
              onGoHistory={() => s.setViewMode("history")}
              onGoSimulator={() => s.setViewMode("simulator")}
            />
          )}

          {s.viewMode === "history" && s.activeStrategy && s.activeSummary && (
            <StrategyHistoryView
              activeStrategy={s.activeStrategy}
              activeSummary={s.activeSummary}
              confirmDeleteTradeId={s.confirmDeleteTradeId}
              onOpenActionSheet={s.openActionSheet}
              onDeleteTrade={(tr) => void s.handleDeleteTrade(tr)}
              onGoOverview={() => s.setViewMode("overview")}
              onGoHoldings={() => {
                s.setHoldingsTab("strategy");
                s.setViewMode("holdings");
              }}
            />
          )}

          {s.viewMode === "simulator" && s.activeStrategy && s.activeSummary && (
            <StrategySimulatorView
              activeStrategy={s.activeStrategy}
              activeSummary={s.activeSummary}
              simulatorChartsData={s.simulatorChartsData}
              effectiveUsdInr={s.effectiveUsdInr}
              simBounds={s.simBounds}
              simCapital={s.simCapital}
              setSimCapital={s.setSimCapital}
              simReturnPct={s.simReturnPct}
              setSimReturnPct={s.setSimReturnPct}
              simYears={s.simYears}
              setSimYears={s.setSimYears}
              activeSlider={s.activeSlider}
              setActiveSlider={s.setActiveSlider}
              simProjection={s.simProjection}
              spotlightTicker={s.spotlightTicker}
              setSpotlightTicker={s.setSpotlightTicker}
              spotlightSector={s.spotlightSector}
              setSpotlightSector={s.setSpotlightSector}
              onGoOverview={() => s.setViewMode("overview")}
              onGoHoldings={() => {
                s.setHoldingsTab("strategy");
                s.setViewMode("holdings");
              }}
            />
          )}
        </AnimatePresence>
      )}

      {/* Duolingo 3-Step EOD Action Wizard */}
      <StrategyActionSheet
        open={s.actionSheetOpen}
        onClose={() => s.setActionSheetOpen(false)}
        strategies={s.strategies}
        manualDefaultStrategy={s.manualDefaultStrategy}
        actionSheetFromHome={s.actionSheetFromHome}
        effectiveSheetStrategy={s.effectiveSheetStrategy}
        sheetStrategyState={s.sheetStrategyState}
        editingTrade={s.editingTrade}
        strategyPickerOpen={s.strategyPickerOpen}
        setStrategyPickerOpen={s.setStrategyPickerOpen}
        showHoldingPicker={s.showHoldingPicker}
        setShowHoldingPicker={s.setShowHoldingPicker}
        tradeTargetStrategyId={s.tradeTargetStrategyId}
        setTradeTargetStrategyId={s.setTradeTargetStrategyId}
        tradeAction={s.tradeAction}
        dividendMode={s.dividendMode}
        tradeTicker={s.tradeTicker}
        setTradeTicker={s.setTradeTicker}
        tradeStockName={s.tradeStockName}
        setTradeStockName={s.setTradeStockName}
        tradeQty={s.tradeQty}
        setTradeQty={s.setTradeQty}
        tradePrice={s.tradePrice}
        setTradePrice={s.setTradePrice}
        tradeFxInr={s.tradeFxInr}
        setTradeFxInr={s.setTradeFxInr}
        tradeDate={s.tradeDate}
        setTradeDate={s.setTradeDate}
        tradeNote={s.tradeNote}
        setTradeNote={s.setTradeNote}
        effectiveUsdInr={s.effectiveUsdInr}
        quickPickHoldingsForSheet={s.quickPickHoldingsForSheet}
        matchedQuickPickHoldings={s.matchedQuickPickHoldings}
        selectedHoldingForSheet={s.selectedHoldingForSheet}
        draftOrderTotal={s.draftOrderTotal}
        onSelectActionType={s.handleSelectActionType}
        onPickHoldingChip={s.handlePickHoldingChip}
        onSelectDividendMode={s.handleSelectDividendMode}
        onSaveTrade={s.handleSaveTrade}
      />

      {/* Duolingo 3-Step Strategy Configuration Wizard */}
      <StrategyFormSheet
        open={s.strategyModalOpen}
        onClose={() => s.setStrategyModalOpen(false)}
        editingStrategy={s.editingStrategy}
        stratName={s.stratName}
        setStratName={s.setStratName}
        stratSourceGroup={s.stratSourceGroup}
        setStratSourceGroup={s.setStratSourceGroup}
        stratBroker={s.stratBroker}
        setStratBroker={s.setStratBroker}
        stratMarket={s.stratMarket}
        setStratMarket={s.setStratMarket}
        stratCurrency={s.stratCurrency}
        setStratCurrency={s.setStratCurrency}
        stratType={s.stratType}
        setStratType={s.setStratType}
        stratBudget={s.stratBudget}
        setStratBudget={s.setStratBudget}
        stratPerStock={s.stratPerStock}
        setStratPerStock={s.setStratPerStock}
        stratReviewEnd={s.stratReviewEnd}
        setStratReviewEnd={s.setStratReviewEnd}
        stratStatus={s.stratStatus}
        setStratStatus={s.setStratStatus}
        confirmDeleteStrategy={s.confirmDeleteStrategy}
        onSaveStrategy={s.handleSaveStrategy}
        onDeleteStrategy={() => void s.handleDeleteStrategy()}
      />
    </div>
  );
}
