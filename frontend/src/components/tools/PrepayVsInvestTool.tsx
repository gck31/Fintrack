"use client";

import React, { useMemo } from "react";
import { CalendarClock, IndianRupee, Percent, Scale } from "lucide-react";
import { calculatePrepayVsInvest } from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { HelpTip } from "../HelpUI";
import {
  parsePositiveNumber,
  type CalculatorViewMode,
  type TenureUnit,
} from "./toolRegistry";

interface PrepayVsInvestToolProps {
  viewMode: CalculatorViewMode;
  cmpExtraCash: number;
  setCmpExtraCash: (val: number) => void;
  cmpHorizonUnit: TenureUnit;
  cmpHorizonValue: number;
  setCmpHorizonValue: (val: number) => void;
  onToggleCmpHorizonUnit: (next: TenureUnit) => void;
  cmpLoanRate: number;
  setCmpLoanRate: (val: number) => void;
  cmpInvestReturn: number;
  setCmpInvestReturn: (val: number) => void;
  onCalculateMobile: () => void;
}

export function PrepayVsInvestTool({
  viewMode,
  cmpExtraCash,
  setCmpExtraCash,
  cmpHorizonUnit,
  cmpHorizonValue,
  setCmpHorizonValue,
  onToggleCmpHorizonUnit,
  cmpLoanRate,
  setCmpLoanRate,
  cmpInvestReturn,
  setCmpInvestReturn,
  onCalculateMobile,
}: PrepayVsInvestToolProps) {
  const cmpHorizonMonths = useMemo(() => {
    const clamped = Math.max(0, Math.round(cmpHorizonValue));
    return cmpHorizonUnit === "years" ? clamped * 12 : clamped;
  }, [cmpHorizonUnit, cmpHorizonValue]);

  const cmpResult = useMemo(
    () =>
      calculatePrepayVsInvest({
        extraMonthlyCash: cmpExtraCash,
        horizonMonths: cmpHorizonMonths,
        loanInterestRate: cmpLoanRate,
        expectedInvestmentReturn: cmpInvestReturn,
      }),
    [cmpExtraCash, cmpHorizonMonths, cmpLoanRate, cmpInvestReturn]
  );

  const cmpSensitivityScenarios = useMemo(
    () =>
      [
        { key: "low", label: "Market -2%", rate: Math.max(1, cmpInvestReturn - 2) },
        { key: "base", label: "Expected Return", rate: cmpInvestReturn },
        { key: "high", label: "Market +2%", rate: cmpInvestReturn + 2 },
      ].map((item) => ({
        ...item,
        result: calculatePrepayVsInvest({
          extraMonthlyCash: cmpExtraCash,
          horizonMonths: cmpHorizonMonths,
          loanInterestRate: cmpLoanRate,
          expectedInvestmentReturn: item.rate,
        }),
      })),
    [cmpExtraCash, cmpHorizonMonths, cmpLoanRate, cmpInvestReturn]
  );

  const handleParamEnterKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.currentTarget.blur();
    if (viewMode === "inputs") {
      onCalculateMobile();
    }
  };

  const showInputs = viewMode === "all" || viewMode === "inputs";
  const showResult = viewMode === "all" || viewMode === "result";
  const showDetails = viewMode === "all" || viewMode === "details";
  const showSensitivity = viewMode === "all" || viewMode === "extra";

  return (
    <div className="space-y-6 w-full max-w-full min-w-0">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
        {/* Inputs */}
        <div
          className={`${
            showInputs ? "block silk-stage-enter" : "hidden lg:block"
          } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold text-white flex items-center gap-2">
              <Scale className="h-4 w-4 text-emerald-400 shrink-0" />
              <span>Comparison Inputs</span>
              <HelpTip text="Compares putting the same extra monthly cash toward loan principal reduction (saving guaranteed loan interest) vs. investing it in a monthly SIP over the same horizon." />
            </h2>
            <span className="text-[11px] font-mono text-zinc-400">Pre-Tax</span>
          </div>

          {/* Extra Monthly Cash */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cmp-cash"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Extra Monthly Cash (₹)
                <HelpTip text="Monthly surplus you are deciding whether to prepay into a loan or invest into a SIP." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {formatINR(cmpExtraCash)} / mo
              </span>
            </div>
            <div className="relative">
              <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="cmp-cash"
                type="number"
                min={0}
                step={500}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={cmpExtraCash || ""}
                onChange={(e) => setCmpExtraCash(parsePositiveNumber(e.target.value))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* Horizon (Months or Years) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cmp-horizon"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Comparison Horizon
                <HelpTip text="Duration over which you deploy this extra monthly cash. Assumes remaining loan tenure covers this horizon." />
              </label>
              <div className="inline-flex rounded-lg bg-[#0D0D0F] border border-white/10 p-0.5">
                <button
                  type="button"
                  onClick={() => onToggleCmpHorizonUnit("years")}
                  className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    cmpHorizonUnit === "years"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Years
                </button>
                <button
                  type="button"
                  onClick={() => onToggleCmpHorizonUnit("months")}
                  className={`cursor-pointer min-h-[40px] rounded-md px-2.5 py-1.5 text-[11px] font-semibold transition ${
                    cmpHorizonUnit === "months"
                      ? "bg-emerald-500/20 text-emerald-300"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  Months
                </button>
              </div>
            </div>
            <div className="relative">
              <CalendarClock className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="cmp-horizon"
                type="number"
                min={1}
                max={cmpHorizonUnit === "years" ? 40 : 480}
                step={1}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={cmpHorizonValue || ""}
                onChange={(e) => {
                  const maxVal = cmpHorizonUnit === "years" ? 40 : 480;
                  setCmpHorizonValue(
                    Math.min(maxVal, Math.round(parsePositiveNumber(e.target.value)))
                  );
                }}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-16 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
              <span className="absolute right-3 top-1/2 -translate-y-1/2 text-[11px] font-mono tabular-nums text-zinc-500">
                {cmpHorizonMonths}m
              </span>
            </div>
          </div>

          {/* Loan Interest Rate */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cmp-loan-rate"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Loan Interest Rate (%)
                <HelpTip text="Effective annual interest rate on your debt. Prepaying yields a guaranteed, risk-free saving equal to this rate." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-amber-400">
                {cmpLoanRate}% p.a.
              </span>
            </div>
            <div className="relative">
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="cmp-loan-rate"
                type="number"
                min={0}
                max={36}
                step={0.1}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={cmpLoanRate}
                onChange={(e) => setCmpLoanRate(Math.min(36, parsePositiveNumber(e.target.value)))}
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          {/* Expected Investment Return */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="cmp-invest-rate"
                className="text-xs font-medium text-zinc-300 flex items-center gap-1.5"
              >
                Expected Investment Return (%)
                <HelpTip text="Expected annualized return on equity/mutual funds. Remember market returns carry volatility and capital gains tax." />
              </label>
              <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
                {cmpInvestReturn}% p.a.
              </span>
            </div>
            <div className="relative">
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="cmp-invest-rate"
                type="number"
                min={0}
                max={36}
                step={0.1}
                enterKeyHint="done"
                onKeyDown={handleParamEnterKey}
                value={cmpInvestReturn}
                onChange={(e) =>
                  setCmpInvestReturn(Math.min(36, parsePositiveNumber(e.target.value)))
                }
                className="w-full min-h-[44px] rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
              />
            </div>
          </div>

          <button
            type="button"
            onClick={onCalculateMobile}
            className="lg:hidden cursor-pointer w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
          >
            Calculate
          </button>
        </div>

        {/* Verdict, Breakdown & Sensitivity */}
        <div
          className={`${
            showResult || showDetails || showSensitivity ? "block" : "hidden lg:block"
          } lg:col-span-7 min-w-0 max-w-full space-y-5`}
        >
          {/* Verdict Banner + Side-by-Side Cards */}
          <div
            className={`${
              showResult ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5`}
          >
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
                Net Strategy Advantage
              </span>
              <div className="text-2xl sm:text-3xl font-bold text-white mt-1 tabular-nums">
                {cmpResult.advantageSide === "invest" ? (
                  <span className="text-emerald-400">
                    Investing leads by {formatIndianCompact(cmpResult.netDifference)}
                  </span>
                ) : cmpResult.advantageSide === "prepay" ? (
                  <span className="text-amber-400">
                    Prepaying leads by {formatIndianCompact(cmpResult.netDifference)}
                  </span>
                ) : (
                  <span className="text-zinc-200">Both options break even</span>
                )}
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                Total extra cash deployed over {cmpHorizonMonths} months:{" "}
                <span className="font-mono tabular-nums text-zinc-200">
                  {formatIndianCompact(cmpResult.totalCashDeployed)} (
                  {formatINR(cmpResult.totalCashDeployed)})
                </span>
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  cmpResult.advantageSide === "prepay"
                    ? "bg-amber-500/10 border-amber-500/35"
                    : "bg-[#0D0D0F] border-white/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                    Prepay Loan
                  </span>
                  <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-mono tabular-nums text-amber-300">
                    {cmpLoanRate}% Guaranteed
                  </span>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">Est. Debt Interest Saved</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-amber-300 mt-0.5">
                    {formatIndianCompact(cmpResult.debtInterestSaved)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {formatINR(cmpResult.debtInterestSaved)}
                  </div>
                </div>
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Effective Debt Relief</span>
                  <span className="font-mono tabular-nums font-semibold text-zinc-200">
                    {formatIndianCompact(cmpResult.debtEffectiveValue)}
                  </span>
                </div>
              </div>

              <div
                className={`rounded-2xl border p-4 space-y-3 ${
                  cmpResult.advantageSide === "invest"
                    ? "bg-emerald-500/10 border-emerald-500/35"
                    : "bg-[#0D0D0F] border-white/[0.08]"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Invest Extra Cash
                  </span>
                  <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-mono tabular-nums text-emerald-300">
                    {cmpInvestReturn}% Expected
                  </span>
                </div>
                <div>
                  <div className="text-[11px] text-zinc-400">Projected Net Gain</div>
                  <div className="text-2xl font-bold font-mono tabular-nums text-emerald-300 mt-0.5">
                    {formatIndianCompact(cmpResult.investmentNetGain)}
                  </div>
                  <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                    {formatINR(cmpResult.investmentNetGain)}
                  </div>
                </div>
                <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                  <span className="text-zinc-400">Projected Maturity</span>
                  <span className="font-mono tabular-nums font-semibold text-zinc-200">
                    {formatIndianCompact(cmpResult.investmentMaturity)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Strategy Breakdown Detail */}
          <div
            className={`${
              showDetails ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-5 space-y-4`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Prepay vs. Invest Breakdown</h3>
              <span className="text-xs font-mono tabular-nums text-zinc-400">
                {cmpHorizonMonths} months
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl bg-[#0D0D0F] border border-amber-500/25 p-3.5 space-y-1">
                <div className="text-xs font-bold text-amber-400 tabular-nums">
                  Prepay Loan @ {cmpLoanRate}% p.a.
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-white">
                  {formatINR(cmpResult.debtInterestSaved)} interest saved
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                  Effective debt relief: {formatINR(cmpResult.debtEffectiveValue)}
                </div>
              </div>
              <div className="rounded-xl bg-[#0D0D0F] border border-emerald-500/25 p-3.5 space-y-1">
                <div className="text-xs font-bold text-emerald-400 tabular-nums">
                  Invest Extra Cash @ {cmpInvestReturn}% p.a.
                </div>
                <div className="text-lg font-bold font-mono tabular-nums text-white">
                  {formatINR(cmpResult.investmentNetGain)} net gain
                </div>
                <div className="text-[11px] font-mono tabular-nums text-zinc-400">
                  Projected maturity: {formatINR(cmpResult.investmentMaturity)}
                </div>
              </div>
            </div>
          </div>

          {/* Return Spread Sensitivity */}
          <div
            className={`${
              showSensitivity ? "block silk-stage-enter" : "hidden lg:block"
            } obsidian-card rounded-2xl p-4 sm:p-5 space-y-3`}
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">Return Spread Sensitivity</h3>
              <span className="text-[11px] font-mono tabular-nums text-zinc-400">
                Loan @ {cmpLoanRate}% p.a.
              </span>
            </div>
            <div className="grid grid-cols-1 gap-2.5">
              {cmpSensitivityScenarios.map((sc) => {
                const spread = (sc.rate - cmpLoanRate).toFixed(1);
                const winnerLabel =
                  sc.result.advantageSide === "invest"
                    ? "Invest Wins"
                    : sc.result.advantageSide === "prepay"
                    ? "Prepay Wins"
                    : "Break-Even";
                return (
                  <div
                    key={sc.key}
                    className={`rounded-xl bg-[#0D0D0F] p-3.5 flex items-center justify-between gap-3 border ${
                      sc.result.advantageSide === "invest"
                        ? "border-emerald-500/30"
                        : sc.result.advantageSide === "prepay"
                        ? "border-amber-500/30"
                        : "border-white/[0.08]"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold text-white tabular-nums">
                        {sc.label} ({sc.rate}% p.a.)
                      </div>
                      <div className="text-[11px] text-zinc-400 mt-0.5 tabular-nums">
                        Spread: {Number(spread) >= 0 ? `+${spread}%` : `${spread}%`} vs loan
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div
                        className={`text-xs font-bold ${
                          sc.result.advantageSide === "invest"
                            ? "text-emerald-400"
                            : sc.result.advantageSide === "prepay"
                            ? "text-amber-400"
                            : "text-zinc-300"
                        }`}
                      >
                        {winnerLabel}
                      </div>
                      <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5">
                        +{formatIndianCompact(Math.abs(sc.result.netDifference))}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
