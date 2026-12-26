"use client";

import React, { useCallback, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, ArrowRight, Check, ChevronDown, Layers, X } from "lucide-react";
import { useBackLayer } from "@/lib/backStack";
import type {
  InvestmentStrategyRecord,
  StrategyTradeAction,
  StrategyTradeRecord,
} from "@/lib/db";
import { formatINR } from "@/lib/format";
import {
  formatQty,
  formatStrategyMoney,
  type StrategyHoldingSummary,
} from "@/lib/strategyLedger";
import { BottomSheet } from "../../BottomSheet";
import { usePrefersReducedMotion } from "../../OdometerNumber";
import {
  parseOptionalPositive,
  parsePositiveNum,
  TRADE_ACTIONS,
  triggerHaptic,
  type DividendInputMode,
  type QuickPickHolding,
  type SheetStrategyState,
} from "./strategyHelpers";

interface StrategyActionSheetProps {
  open: boolean;
  onClose: () => void;
  strategies: InvestmentStrategyRecord[];
  manualDefaultStrategy: InvestmentStrategyRecord | null;
  actionSheetFromHome: boolean;
  effectiveSheetStrategy: InvestmentStrategyRecord | null;
  sheetStrategyState: SheetStrategyState;
  editingTrade: StrategyTradeRecord | null;
  strategyPickerOpen: boolean;
  setStrategyPickerOpen: React.Dispatch<React.SetStateAction<boolean>>;
  showHoldingPicker: boolean;
  setShowHoldingPicker: React.Dispatch<React.SetStateAction<boolean>>;
  tradeTargetStrategyId: string;
  setTradeTargetStrategyId: (id: string) => void;
  tradeAction: StrategyTradeAction;
  dividendMode: DividendInputMode;
  tradeTicker: string;
  setTradeTicker: (val: string) => void;
  tradeStockName: string;
  setTradeStockName: (val: string) => void;
  tradeQty: string;
  setTradeQty: (val: string) => void;
  tradePrice: string;
  setTradePrice: (val: string) => void;
  tradeFxInr: string;
  setTradeFxInr: (val: string) => void;
  tradeDate: string;
  setTradeDate: (val: string) => void;
  tradeNote: string;
  setTradeNote: (val: string) => void;
  effectiveUsdInr: number | null;
  quickPickHoldingsForSheet: QuickPickHolding[];
  matchedQuickPickHoldings: QuickPickHolding[];
  selectedHoldingForSheet: StrategyHoldingSummary | null;
  draftOrderTotal: number;
  onSelectActionType: (action: StrategyTradeAction) => void;
  onPickHoldingChip: (holding: StrategyHoldingSummary) => void;
  onSelectDividendMode: (mode: DividendInputMode) => void;
  onSaveTrade: (e?: React.FormEvent) => Promise<boolean>;
}

const STEP_META = [
  { step: 1 as const, title: "Action & Ticker", subtitle: "Choose trade type, strategy & stock" },
  { step: 2 as const, title: "Size & Price", subtitle: "Quantity, price & live estimate" },
  { step: 3 as const, title: "Date, FX & Note", subtitle: "Finalize trade date & notes" },
];

export function StrategyActionSheet({
  open,
  onClose,
  strategies,
  manualDefaultStrategy,
  actionSheetFromHome,
  effectiveSheetStrategy,
  sheetStrategyState,
  editingTrade,
  strategyPickerOpen,
  setStrategyPickerOpen,
  showHoldingPicker,
  setShowHoldingPicker,
  tradeTargetStrategyId,
  setTradeTargetStrategyId,
  tradeAction,
  dividendMode,
  tradeTicker,
  setTradeTicker,
  tradeStockName,
  setTradeStockName,
  tradeQty,
  setTradeQty,
  tradePrice,
  setTradePrice,
  tradeFxInr,
  setTradeFxInr,
  tradeDate,
  setTradeDate,
  tradeNote,
  setTradeNote,
  effectiveUsdInr,
  quickPickHoldingsForSheet,
  matchedQuickPickHoldings,
  selectedHoldingForSheet,
  draftOrderTotal,
  onSelectActionType,
  onPickHoldingChip,
  onSelectDividendMode,
  onSaveTrade,
}: StrategyActionSheetProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const handleClose = useCallback(() => {
    setStep(1);
    setStrategyPickerOpen(false);
    setShowHoldingPicker(false);
    onClose();
  }, [onClose, setStrategyPickerOpen, setShowHoldingPicker]);

  const handleBackLayer = useCallback(() => {
    if (step === 3) {
      setStep(2);
      return;
    }
    if (step === 2) {
      setStep(1);
      return;
    }
    handleClose();
  }, [step, handleClose]);

  useBackLayer(open, handleBackLayer, `strategy-action:step-${step}`, 30);
  useBackLayer(
    open && strategyPickerOpen,
    () => setStrategyPickerOpen(false),
    "strategy-action-picker",
    35
  );

  const canProceedStep1 =
    tradeTicker.trim().length > 0 && !sheetStrategyState.needsUserPick;
  const qtyNum = parsePositiveNum(tradeQty);
  const priceNum = parsePositiveNum(tradePrice);
  const effectiveQty = tradeAction === "DIVIDEND" && qtyNum <= 0 ? 1 : qtyNum;
  const canProceedStep2 = effectiveQty > 0 && priceNum >= 0 && tradePrice.trim().length > 0;

  const meta = STEP_META[step - 1];
  const stepMotion = prefersReducedMotion
    ? {}
    : {
        initial: { opacity: 0, x: 16 },
        animate: { opacity: 1, x: 0 },
        exit: { opacity: 0, x: -16 },
        transition: { duration: 0.16, ease: "easeOut" as const },
      };

  const handleNext = () => {
    if (step === 1) {
      if (!canProceedStep1) return;
      triggerHaptic(10);
      setStep(2);
      return;
    }
    if (step === 2) {
      if (!canProceedStep2) return;
      triggerHaptic(10);
      setStep(3);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (step < 3) {
      handleNext();
      return;
    }
    const ok = await onSaveTrade(e);
    if (ok) {
      setStep(1);
    }
  };

  const activeCurrency = effectiveSheetStrategy?.currency || "INR";
  const activeMarket = effectiveSheetStrategy?.market || "IN";

  return (
    <BottomSheet
      open={open && Boolean(effectiveSheetStrategy)}
      onClose={handleClose}
      onSubmit={handleSubmit}
      maxWidthClass="max-w-lg"
      backdropClassName="bg-black/80 backdrop-blur-sm"
      panelClassName="liquid-glass rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 space-y-4"
      ariaLabel={editingTrade ? "Edit strategy action" : "Log EOD strategy action"}
    >
      {effectiveSheetStrategy && (
        <>
          {/* Wizard Header + Progress Bar */}
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
                  Step {step} of 3 · {meta.title}
                </span>
                <h3 className="text-base font-bold text-white truncate mt-0.5">
                  {editingTrade
                    ? `Edit ${editingTrade.ticker}`
                    : sheetStrategyState.needsUserPick
                    ? "Select Target Strategy"
                    : tradeTargetStrategyId === "__manual__"
                    ? "Manual Hold — India (₹)"
                    : `${effectiveSheetStrategy.name} (${activeCurrency === "USD" ? "$" : "₹"})`}
                </h3>
                <p className="text-xs text-zinc-400">{meta.subtitle}</p>
              </div>
              <button
                type="button"
                aria-label="Close action sheet"
                onClick={handleClose}
                className="cursor-pointer min-h-[40px] min-w-[40px] shrink-0 flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5" aria-hidden="true">
              {[1, 2, 3].map((idx) => (
                <div key={idx} className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      idx <= step ? "w-full bg-emerald-500" : "w-0"
                    }`}
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Step Body */}
          <AnimatePresence mode="wait" initial={false}>
            {step === 1 && (
              <motion.div key="action-step-1" {...stepMotion} className="space-y-4">
                {/* Action Type Pills */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-semibold text-zinc-400">Action</label>
                  <div className="flex flex-wrap gap-1.5">
                    {TRADE_ACTIONS.map((act) => {
                      const active = tradeAction === act.value;
                      return (
                        <button
                          key={act.value}
                          type="button"
                          onClick={() => onSelectActionType(act.value)}
                          className={`cursor-pointer min-h-[40px] rounded-xl px-3 py-1.5 text-xs font-bold border transition ${
                            active
                              ? "bg-emerald-500 text-black border-emerald-400"
                              : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                          }`}
                        >
                          {act.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Smart Target Strategy Routing / Selector */}
                {!editingTrade && (
                  <div className="space-y-1.5">
                    {sheetStrategyState.mode === "auto_single" &&
                    sheetStrategyState.resolvedStrategy ? (
                      <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2.5 flex items-center justify-between gap-2 text-xs">
                        <span className="text-zinc-300">Auto-routed Strategy</span>
                        <span className="font-bold text-emerald-300 truncate">
                          {sheetStrategyState.resolvedStrategy.name}
                        </span>
                      </div>
                    ) : sheetStrategyState.mode === "pick_matching" ? (
                      <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 space-y-2">
                        <div className="text-[11px] font-semibold text-amber-300">
                          {tradeTicker.trim().toUpperCase()} is held in{" "}
                          {sheetStrategyState.tickerMatches.length} strategies — pick one:
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                          {sheetStrategyState.tickerMatches.map(({ strategy: st, holding: h }) => {
                            const selected = tradeTargetStrategyId === st.id;
                            return (
                              <button
                                key={st.id}
                                type="button"
                                onClick={() => {
                                  triggerHaptic(10);
                                  setTradeTargetStrategyId(st.id);
                                  if (tradeAction === "FULL_EXIT") {
                                    setTradeQty(formatQty(h.quantity));
                                  } else if (
                                    tradeAction === "DIVIDEND" &&
                                    dividendMode === "per_unit"
                                  ) {
                                    setTradeQty(formatQty(h.quantity));
                                  }
                                }}
                                className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                                  selected
                                    ? "bg-emerald-500 text-black border-emerald-400 font-bold"
                                    : "bg-[#0D0D0F] border-white/10 text-zinc-200 hover:border-emerald-500/40"
                                }`}
                              >
                                <span className="truncate max-w-[180px]">{st.name}</span>
                                <span className="font-mono text-[11px] opacity-80 tabular-nums">
                                  ({formatQty(h.quantity)})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    ) : (() => {
                      const selectedStrategyValue =
                        tradeTargetStrategyId === manualDefaultStrategy?.id
                          ? "__manual__"
                          : tradeTargetStrategyId ||
                            (actionSheetFromHome ||
                            effectiveSheetStrategy.id === manualDefaultStrategy?.id
                              ? "__manual__"
                              : effectiveSheetStrategy.id);
                      const selectedStrategyObj =
                        selectedStrategyValue === "__manual__"
                          ? null
                          : strategies.find((s) => s.id === selectedStrategyValue) ?? null;
                      const triggerLabel =
                        selectedStrategyValue === "__manual__"
                          ? "Manual Hold — India"
                          : selectedStrategyObj?.name || "Manual Hold — India";
                      const triggerSource =
                        selectedStrategyValue === "__manual__"
                          ? "Manual"
                          : selectedStrategyObj?.source_group || "Manual";
                      const triggerCurrency =
                        selectedStrategyValue === "__manual__"
                          ? "INR"
                          : selectedStrategyObj?.currency || "INR";

                      return (
                        <div className="space-y-1.5">
                          <span className="text-[11px] font-semibold text-zinc-400 block">
                            Target Strategy {tradeAction === "BUY" ? "(or Manual Bucket)" : ""}
                          </span>
                          <button
                            id="trade-target-strategy"
                            type="button"
                            aria-expanded={strategyPickerOpen}
                            onClick={() => {
                              triggerHaptic(10);
                              setStrategyPickerOpen((v) => !v);
                            }}
                            className={`cursor-pointer w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border px-3 py-2 flex items-center justify-between gap-2 text-left transition ${
                              strategyPickerOpen
                                ? "border-emerald-500/50 ring-1 ring-emerald-500/20"
                                : "border-white/10 hover:border-white/20"
                            }`}
                          >
                            <div className="min-w-0 flex-1 flex items-center gap-2 flex-wrap">
                              <span className="text-xs font-semibold text-white truncate">
                                {triggerLabel}
                              </span>
                              <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[11px] font-semibold text-emerald-300 shrink-0">
                                {triggerSource}
                              </span>
                              <span className="rounded-full bg-white/[0.06] border border-white/10 px-2 py-0.5 text-[11px] font-mono tabular-nums text-zinc-300 shrink-0">
                                {triggerCurrency}
                              </span>
                            </div>
                            <ChevronDown
                              className={`h-4 w-4 text-zinc-400 shrink-0 transition-transform ${
                                strategyPickerOpen ? "rotate-180 text-emerald-400" : ""
                              }`}
                            />
                          </button>

                          <AnimatePresence initial={false}>
                            {strategyPickerOpen && (
                              <motion.div
                                initial={{ opacity: 0, height: 0 }}
                                animate={{ opacity: 1, height: "auto" }}
                                exit={{ opacity: 0, height: 0 }}
                                className="overflow-hidden"
                              >
                                <div
                                  role="listbox"
                                  aria-label="Choose target strategy"
                                  className="max-h-52 overflow-y-auto overscroll-contain rounded-2xl bg-[#0D0D0F] border border-white/10 p-1.5 space-y-1"
                                >
                                  {[
                                    {
                                      id: "__manual__",
                                      name: "Manual Hold — India",
                                      sourceGroup: "Manual",
                                      currency: "INR",
                                    },
                                    ...strategies
                                      .filter((s) => s.id !== manualDefaultStrategy?.id)
                                      .map((s) => ({
                                        id: s.id,
                                        name: s.name,
                                        sourceGroup: s.source_group || "Custom",
                                        currency: s.currency || (s.market === "US" ? "USD" : "INR"),
                                      })),
                                  ].map((opt) => {
                                    const isSelected = selectedStrategyValue === opt.id;
                                    return (
                                      <button
                                        key={opt.id}
                                        type="button"
                                        role="option"
                                        aria-selected={isSelected}
                                        onClick={() => {
                                          triggerHaptic(10);
                                          setTradeTargetStrategyId(opt.id);
                                          setStrategyPickerOpen(false);
                                        }}
                                        className={`cursor-pointer w-full min-h-[42px] rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-left border transition ${
                                          isSelected
                                            ? "bg-emerald-500/15 border-emerald-500/40 text-white"
                                            : "bg-transparent border-transparent text-zinc-300 hover:bg-white/[0.05] hover:text-white"
                                        }`}
                                      >
                                        <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
                                          <span className="text-xs font-semibold truncate max-w-full">
                                            {opt.name}
                                          </span>
                                          <span
                                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold border shrink-0 ${
                                              opt.sourceGroup === "Manual"
                                                ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
                                                : opt.sourceGroup === "InvestingPro"
                                                ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                                                : "bg-white/[0.06] border-white/10 text-zinc-300"
                                            }`}
                                          >
                                            {opt.sourceGroup}
                                          </span>
                                          <span className="rounded-full bg-white/[0.05] border border-white/10 px-1.5 py-0.5 text-[11px] font-mono tabular-nums text-zinc-400 shrink-0">
                                            {opt.currency}
                                          </span>
                                        </div>
                                        {isSelected && (
                                          <Check className="h-4 w-4 text-emerald-400 shrink-0" />
                                        )}
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            )}
                          </AnimatePresence>
                        </div>
                      );
                    })()}
                  </div>
                )}

                {/* Ticker & Stock / Sector */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">
                      Ticker Symbol
                    </label>
                    <input
                      required
                      value={tradeTicker}
                      onChange={(e) => setTradeTicker(e.target.value.toUpperCase())}
                      placeholder={activeMarket === "US" ? "e.g., AAPL" : "e.g., TCS"}
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono uppercase text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">
                      Stock / Sector (optional)
                    </label>
                    <input
                      value={tradeStockName}
                      onChange={(e) => setTradeStockName(e.target.value)}
                      placeholder="Optional company or sector"
                      className="w-full min-w-0 min-h-[42px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                    />
                  </div>
                </div>

                {/* Compact Holding Picker */}
                {quickPickHoldingsForSheet.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        aria-expanded={showHoldingPicker}
                        onClick={() => {
                          triggerHaptic(10);
                          setShowHoldingPicker((v) => !v);
                        }}
                        className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold border transition ${
                          showHoldingPicker
                            ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                            : "bg-[#0D0D0F] border-white/10 text-zinc-300 hover:text-white"
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5 text-emerald-400" />
                        <span>Pick Holding ({quickPickHoldingsForSheet.length})</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            showHoldingPicker ? "rotate-180" : ""
                          }`}
                        />
                      </button>
                      {tradeTicker.trim().length > 0 && matchedQuickPickHoldings.length > 0 && (
                        <span className="text-[11px] text-zinc-400 font-mono tabular-nums">
                          {matchedQuickPickHoldings.length} match
                          {matchedQuickPickHoldings.length === 1 ? "" : "es"}
                        </span>
                      )}
                    </div>

                    {(showHoldingPicker || tradeTicker.trim().length > 0) &&
                      matchedQuickPickHoldings.length > 0 && (
                        <div className="flex flex-wrap gap-1.5">
                          {matchedQuickPickHoldings.map(
                            ({ holding: h, totalQty, strategyBadge }) => {
                              const selected = tradeTicker.trim().toUpperCase() === h.ticker;
                              return (
                                <button
                                  key={h.ticker}
                                  type="button"
                                  onClick={() => onPickHoldingChip(h)}
                                  className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs border transition ${
                                    selected
                                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                                      : "bg-[#0D0D0F] border-white/[0.08] text-zinc-300 hover:text-white"
                                  }`}
                                >
                                  <span className="font-mono font-bold">{h.ticker}</span>
                                  <span className="font-mono text-[11px] text-zinc-400 tabular-nums">
                                    ×{formatQty(totalQty)}
                                  </span>
                                  <span className="rounded-md bg-white/[0.06] border border-white/10 px-1.5 py-0.5 text-[11px] text-zinc-300 truncate max-w-[96px]">
                                    {strategyBadge}
                                  </span>
                                </button>
                              );
                            }
                          )}
                        </div>
                      )}
                  </div>
                )}
              </motion.div>
            )}

            {step === 2 && (
              <motion.div key="action-step-2" {...stepMotion} className="space-y-4">
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="font-mono font-bold text-white">
                    {tradeAction.replace("_", " ")} · {tradeTicker.trim().toUpperCase()}
                  </span>
                  <span className="text-[11px] text-zinc-400 truncate">
                    {effectiveSheetStrategy.name}
                  </span>
                </div>

                {selectedHoldingForSheet && (
                  <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/25 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums">
                    <span className="text-zinc-300">
                      Held:{" "}
                      <strong className="text-white">
                        {formatQty(selectedHoldingForSheet.quantity)}
                      </strong>{" "}
                      @ {formatStrategyMoney(selectedHoldingForSheet.avgCost, activeCurrency, true)}
                    </span>
                    {(tradeAction === "PARTIAL_EXIT" || tradeAction === "FULL_EXIT") && (
                      <button
                        type="button"
                        onClick={() => setTradeQty(formatQty(selectedHoldingForSheet.quantity))}
                        className="cursor-pointer min-h-[40px] px-2.5 rounded-lg bg-emerald-500/15 font-semibold text-emerald-400 inline-flex items-center"
                      >
                        Use Full Qty
                      </button>
                    )}
                  </div>
                )}

                {tradeAction === "DIVIDEND" && (
                  <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-2.5 flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-zinc-400">Dividend Mode</span>
                    <div className="inline-flex rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5 gap-1">
                      <button
                        type="button"
                        onClick={() => onSelectDividendMode("per_unit")}
                        className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dividendMode === "per_unit"
                            ? "bg-emerald-500 text-black font-bold"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        Per Unit
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectDividendMode("total_payout")}
                        className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1 text-xs font-semibold transition ${
                          dividendMode === "total_payout"
                            ? "bg-emerald-500 text-black font-bold"
                            : "text-zinc-300 hover:text-white"
                        }`}
                      >
                        Total Payout
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      {tradeAction === "DIVIDEND"
                        ? dividendMode === "total_payout"
                          ? "Units (1 = Lump Sum)"
                          : "Units (Shares)"
                        : "Quantity"}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0.000001}
                      required
                      value={tradeQty}
                      onChange={(e) => setTradeQty(e.target.value)}
                      placeholder="0"
                      className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white"
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                      {tradeAction === "DIVIDEND"
                        ? dividendMode === "total_payout"
                          ? `Total Payout (${activeCurrency})`
                          : `Div / Unit (${activeCurrency})`
                        : `Price (${activeCurrency})`}
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      required
                      value={tradePrice}
                      onChange={(e) => setTradePrice(e.target.value)}
                      placeholder="0.00"
                      className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm font-mono tabular-nums text-white"
                    />
                  </div>
                </div>

                {/* Live Notional Preview */}
                <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/20 px-4 py-3 flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Estimated Total</span>
                  <div className="text-right font-mono tabular-nums">
                    <span className="text-base font-bold text-white">
                      {formatStrategyMoney(draftOrderTotal, activeCurrency, true)}
                    </span>
                    {activeMarket === "US" &&
                      (parseOptionalPositive(tradeFxInr) || effectiveUsdInr) &&
                      draftOrderTotal > 0 && (
                        <div className="text-[11px] text-amber-300">
                          ≈{" "}
                          {formatINR(
                            draftOrderTotal *
                              (parseOptionalPositive(tradeFxInr) || effectiveUsdInr || 0)
                          )}
                        </div>
                      )}
                  </div>
                </div>
              </motion.div>
            )}

            {step === 3 && (
              <motion.div key="action-step-3" {...stepMotion} className="space-y-4">
                <div
                  className={`grid gap-3 ${activeMarket === "US" ? "grid-cols-2" : "grid-cols-1"}`}
                >
                  <div className="space-y-1 min-w-0">
                    <label className="text-[11px] font-semibold text-zinc-400">Trade Date</label>
                    <input
                      type="date"
                      required
                      value={tradeDate}
                      onChange={(e) => setTradeDate(e.target.value)}
                      className="appearance-none w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                    />
                  </div>
                  {activeMarket === "US" && (
                    <div className="space-y-1 min-w-0">
                      <label className="text-[11px] font-semibold text-zinc-400 block truncate">
                        USD → INR FX
                      </label>
                      <input
                        type="number"
                        inputMode="decimal"
                        step="any"
                        min={0}
                        value={tradeFxInr}
                        onChange={(e) => setTradeFxInr(e.target.value)}
                        placeholder={effectiveUsdInr ? String(effectiveUsdInr) : "e.g., 85.0"}
                        className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs font-mono tabular-nums text-white"
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-1 min-w-0">
                  <label className="text-[11px] font-semibold text-zinc-400">Note (optional)</label>
                  <input
                    value={tradeNote}
                    onChange={(e) => setTradeNote(e.target.value)}
                    placeholder="Optional trade note"
                    className="w-full min-w-0 min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-xs text-white"
                  />
                </div>

                {/* Final Review Summary */}
                <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-3.5 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Action</span>
                    <span className="font-mono font-bold text-white">
                      {tradeAction.replace("_", " ")} {tradeTicker.trim().toUpperCase()}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Strategy</span>
                    <span className="font-semibold text-emerald-300 truncate">
                      {effectiveSheetStrategy.name}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-400">Total</span>
                    <span className="font-mono tabular-nums font-bold text-white">
                      {formatStrategyMoney(draftOrderTotal, activeCurrency, true)}
                    </span>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Wizard Navigation Footer */}
          <div className="flex items-center gap-2 pt-2 border-t border-white/[0.08]">
            {step === 1 ? (
              <button
                type="button"
                onClick={handleClose}
                className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-300"
              >
                Cancel
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setStep(step === 3 ? 2 : 1);
                }}
                className="cursor-pointer min-h-[44px] flex-1 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] text-xs font-semibold text-zinc-200 inline-flex items-center justify-center gap-1.5"
              >
                <ArrowLeft className="h-4 w-4" />
                <span>Back</span>
              </button>
            )}

            {step < 3 ? (
              <button
                type="button"
                onClick={handleNext}
                disabled={(step === 1 && !canProceedStep1) || (step === 2 && !canProceedStep2)}
                className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black font-bold text-sm inline-flex items-center justify-center gap-1.5"
              >
                <span>Next</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={sheetStrategyState.needsUserPick}
                className="cursor-pointer min-h-[44px] flex-[2] rounded-2xl bg-emerald-500 hover:bg-emerald-400 disabled:opacity-45 text-black font-bold text-sm inline-flex items-center justify-center gap-1.5"
              >
                <Check className="h-4 w-4 stroke-[2.5]" />
                <span>{editingTrade ? "Update Action" : "Save Action"}</span>
              </button>
            )}
          </div>
        </>
      )}
    </BottomSheet>
  );
}
