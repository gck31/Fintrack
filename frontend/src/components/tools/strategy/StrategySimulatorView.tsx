"use client";

import React, { useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowDown, BarChart3, SlidersHorizontal } from "lucide-react";
import type { InvestmentStrategyRecord } from "@/lib/db";
import { formatINR } from "@/lib/format";
import {
  formatStrategyCompact,
  formatStrategyMoney,
  type StrategyLedgerSummary,
} from "@/lib/strategyLedger";
import { usePrefersReducedMotion } from "../../OdometerNumber";
import {
  isInteractiveTarget,
  triggerHaptic,
  type SimulatorChartsData,
} from "./strategyHelpers";

interface SimBounds {
  isUs: boolean;
  min: number;
  max: number;
  step: number;
  fallbackCap: number;
}

interface SimProjection {
  points: Array<{ year: number; label: string; value: number; capital: number }>;
  projectedTotal: number;
  projectedProfit: number;
  estimatedSlots: number | null;
}

interface StrategySimulatorViewProps {
  activeStrategy: InvestmentStrategyRecord;
  activeSummary: StrategyLedgerSummary;
  simulatorChartsData: SimulatorChartsData;
  effectiveUsdInr: number | null;
  simBounds: SimBounds;
  simCapital: number;
  setSimCapital: (v: number) => void;
  simReturnPct: number;
  setSimReturnPct: (v: number) => void;
  simYears: 1 | 3 | 5;
  setSimYears: (v: 1 | 3 | 5) => void;
  activeSlider: "capital" | "return" | null;
  setActiveSlider: (v: "capital" | "return" | null) => void;
  simProjection: SimProjection;
  spotlightTicker: string | null;
  setSpotlightTicker: React.Dispatch<React.SetStateAction<string | null>>;
  spotlightSector: string | null;
  setSpotlightSector: React.Dispatch<React.SetStateAction<string | null>>;
  onGoOverview: () => void;
  onGoHoldings: () => void;
}

export function StrategySimulatorView({
  activeStrategy,
  activeSummary,
  simulatorChartsData,
  effectiveUsdInr,
  simBounds,
  simCapital,
  setSimCapital,
  simReturnPct,
  setSimReturnPct,
  simYears,
  setSimYears,
  activeSlider,
  setActiveSlider,
  simProjection,
  spotlightTicker,
  setSpotlightTicker,
  spotlightSector,
  setSpotlightSector,
  onGoOverview,
  onGoHoldings,
}: StrategySimulatorViewProps) {
  const prefersReducedMotion = usePrefersReducedMotion();
  const subViewTouchRef = useRef<{
    x: number;
    y: number;
    atTop: boolean;
    ignore: boolean;
  } | null>(null);

  return (
    <motion.div
      key="view-simulator"
      initial={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      exit={prefersReducedMotion ? { opacity: 0 } : { opacity: 0, y: 16 }}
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
        const dy = e.changedTouches[0].clientY - st.y;
        const dx = e.changedTouches[0].clientX - st.x;
        if (st.atTop && dy > 70 && dy > Math.abs(dx) * 1.3) {
          triggerHaptic(10);
          onGoOverview();
        }
      }}
      className="obsidian-card rounded-3xl p-4 sm:p-6 space-y-5 border border-white/[0.09]"
    >
      {/* Header */}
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
          <div className="text-[11px] text-zinc-400 truncate">Performance &amp; What-If</div>
        </div>

        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoHoldings();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap inline-flex items-center gap-1 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] px-3 py-2 text-xs font-semibold text-zinc-200 active:scale-95 transition shrink-0"
        >
          <span>Holdings</span>
        </button>
      </div>

      {/* Actual Strategy Performance Breakdown */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
          <div className="text-[11px] text-zinc-400">Deployed</div>
          <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5 truncate">
            {formatStrategyCompact(activeSummary.activeCostBasis, activeStrategy.currency)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
          <div className="text-[11px] text-zinc-400">Current Value</div>
          <div className="text-sm font-bold font-mono tabular-nums text-white mt-0.5 truncate">
            {formatStrategyCompact(activeSummary.currentMarketValue, activeStrategy.currency)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
          <div className="text-[11px] text-zinc-400">Realized &amp; Div</div>
          <div
            className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
              activeSummary.realizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {activeSummary.realizedPnl >= 0 ? "+" : ""}
            {formatStrategyCompact(activeSummary.realizedPnl, activeStrategy.currency)}
          </div>
        </div>
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3 min-w-0">
          <div className="text-[11px] text-zinc-400">
            Unrealized ({activeSummary.returnPct >= 0 ? "+" : ""}
            {activeSummary.returnPct.toFixed(1)}%)
          </div>
          <div
            className={`text-sm font-bold font-mono tabular-nums mt-0.5 truncate ${
              activeSummary.unrealizedPnl >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {activeSummary.unrealizedPnl >= 0 ? "+" : ""}
            {formatStrategyCompact(activeSummary.unrealizedPnl, activeStrategy.currency)}
          </div>
        </div>
      </div>

      {/* Charts 1–3 */}
      {activeSummary.holdings.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Chart 1: Sector Allocation Donut */}
          <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-300">Sector Allocation</span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                {simulatorChartsData.sectors.length} group
                {simulatorChartsData.sectors.length === 1 ? "" : "s"}
              </span>
            </div>

            <div className="flex flex-col sm:flex-row items-center gap-4">
              {(() => {
                const r = 46;
                const cx = 64;
                const cy = 64;
                const circ = 2 * Math.PI * r;
                let offset = 0;
                return (
                  <svg
                    viewBox="0 0 128 128"
                    className="h-32 w-32 shrink-0 text-white select-none"
                    role="img"
                    aria-label="Sector allocation donut chart"
                  >
                    <circle
                      cx={cx}
                      cy={cy}
                      r={r}
                      fill="none"
                      stroke="currentColor"
                      strokeOpacity="0.1"
                      strokeWidth="18"
                    />
                    <g transform={`rotate(-90 ${cx} ${cy})`}>
                      {simulatorChartsData.sectors.map((sec) => {
                        const frac =
                          simulatorChartsData.totalValue > 0
                            ? sec.value / simulatorChartsData.totalValue
                            : 0;
                        const segLen = Math.max(0, frac * circ);
                        const dashOffset = -offset;
                        offset += segLen;
                        const isDimmed = spotlightSector !== null && spotlightSector !== sec.label;
                        const isSpot = spotlightSector === sec.label;
                        return (
                          <circle
                            key={sec.label}
                            cx={cx}
                            cy={cy}
                            r={r}
                            fill="none"
                            stroke={sec.color}
                            strokeWidth={isSpot ? "21" : "18"}
                            strokeOpacity={isDimmed ? 0.35 : 1}
                            strokeDasharray={`${Math.max(0, segLen - 1.2)} ${circ}`}
                            strokeDashoffset={dashOffset}
                            role="button"
                            tabIndex={0}
                            aria-label={`${sec.label}: ${sec.pct.toFixed(1)}%`}
                            className="transition-all duration-200 cursor-pointer focus:outline-none"
                            onClick={() =>
                              setSpotlightSector((cur) => (cur === sec.label ? null : sec.label))
                            }
                            onKeyDown={(e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                setSpotlightSector((cur) =>
                                  cur === sec.label ? null : sec.label
                                );
                              }
                            }}
                          />
                        );
                      })}
                    </g>
                    <text
                      x={cx}
                      y={cy - 3}
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="10"
                      fontWeight="700"
                      className="font-mono tabular-nums"
                    >
                      {formatStrategyCompact(
                        simulatorChartsData.totalValue,
                        activeStrategy.currency
                      )}
                    </text>
                    <text
                      x={cx}
                      y={cy + 11}
                      textAnchor="middle"
                      fill="currentColor"
                      fillOpacity="0.6"
                      fontSize="8"
                    >
                      Holdings
                    </text>
                  </svg>
                );
              })()}

              <div className="group/sectors flex-1 w-full min-w-0 space-y-1">
                {simulatorChartsData.sectors.map((sec) => {
                  const isSpot = spotlightSector === sec.label;
                  const isDimmed = spotlightSector !== null && !isSpot;
                  return (
                    <button
                      key={sec.label}
                      type="button"
                      onMouseEnter={() => setSpotlightSector(sec.label)}
                      onMouseLeave={() => setSpotlightSector(null)}
                      onClick={() => {
                        triggerHaptic(10);
                        setSpotlightSector((cur) => (cur === sec.label ? null : sec.label));
                      }}
                      className={`cursor-pointer w-full min-h-[40px] flex items-center justify-between gap-2 text-[11px] rounded-xl px-2.5 py-2 transition-all duration-150 ${
                        isSpot
                          ? "opacity-100 scale-[1.01] bg-white/[0.06]"
                          : isDimmed
                          ? "opacity-45"
                          : "sm:group-hover/sectors:opacity-65 hover:!opacity-100 hover:bg-white/[0.04]"
                      }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: sec.color }}
                        />
                        <span className="text-zinc-300 truncate">{sec.label}</span>
                      </div>
                      <div className="font-mono tabular-nums text-zinc-200 shrink-0">
                        <span className="font-semibold">{sec.pct.toFixed(1)}%</span>
                        <span className="text-zinc-500 ml-1.5">
                          {formatStrategyCompact(sec.value, activeStrategy.currency)}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Chart 2: Stock Weight Bar Chart */}
          <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-300">Stock Weight Share</span>
              {activeStrategy.per_stock_allocation && simulatorChartsData.totalValue > 0 && (
                <span className="font-mono tabular-nums text-[11px] text-amber-300">
                  Target ~
                  {(
                    (activeStrategy.per_stock_allocation / simulatorChartsData.totalValue) *
                    100
                  ).toFixed(1)}
                  %
                </span>
              )}
            </div>

            {(() => {
              const rows = simulatorChartsData.topWeights;
              const maxPct = Math.max(
                10,
                ...rows.map((r) => r.portfolioSharePct),
                activeStrategy.per_stock_allocation && simulatorChartsData.totalValue > 0
                  ? (activeStrategy.per_stock_allocation / simulatorChartsData.totalValue) * 100
                  : 0
              );
              const rowH = 26;
              const h = Math.max(48, rows.length * rowH + 8);
              const w = 320;
              const labelW = 82;
              const valW = 50;
              const barAreaW = w - labelW - valW - 8;
              const targetPct =
                activeStrategy.per_stock_allocation && simulatorChartsData.totalValue > 0
                  ? (activeStrategy.per_stock_allocation / simulatorChartsData.totalValue) * 100
                  : null;
              const targetX =
                targetPct !== null ? labelW + Math.min(1, targetPct / maxPct) * barAreaW : null;

              return (
                <svg
                  viewBox={`0 0 ${w} ${h}`}
                  className="w-full h-auto text-zinc-400 select-none"
                  role="img"
                  aria-label="Stock weight percentage bar chart"
                >
                  {targetX !== null && (
                    <line
                      x1={targetX}
                      y1={2}
                      x2={targetX}
                      y2={h - 2}
                      stroke="#F59E0B"
                      strokeOpacity="0.65"
                      strokeDasharray="3 3"
                      strokeWidth="1.2"
                    />
                  )}
                  {rows.map((r, idx) => {
                    const y = 4 + idx * rowH;
                    const bw = Math.max(2, (Math.max(0, r.portfolioSharePct) / maxPct) * barAreaW);
                    const overTarget = targetPct !== null && r.portfolioSharePct > targetPct * 1.35;
                    const isDimmed = spotlightTicker !== null && spotlightTicker !== r.ticker;
                    const isSpot = spotlightTicker === r.ticker;
                    return (
                      <g
                        key={r.ticker}
                        opacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-opacity duration-150"
                        onMouseEnter={() => setSpotlightTicker(r.ticker)}
                        onMouseLeave={() => setSpotlightTicker(null)}
                        onClick={() => {
                          triggerHaptic(10);
                          setSpotlightTicker((cur) => (cur === r.ticker ? null : r.ticker));
                        }}
                      >
                        <text
                          x={0}
                          y={y + 15}
                          fill="currentColor"
                          fontSize="11"
                          fontWeight={isSpot ? "800" : "600"}
                          className="font-mono"
                        >
                          {r.ticker.slice(0, 9)}
                        </text>
                        <rect
                          x={labelW}
                          y={y + 5}
                          width={barAreaW}
                          height={12}
                          rx={4}
                          fill="currentColor"
                          fillOpacity={isSpot ? "0.18" : "0.09"}
                        />
                        <rect
                          x={labelW}
                          y={y + 5}
                          width={bw}
                          height={12}
                          rx={4}
                          fill={overTarget ? "#F59E0B" : "#10B981"}
                        />
                        <text
                          x={w - 2}
                          y={y + 15}
                          textAnchor="end"
                          fill="currentColor"
                          fontSize="11"
                          fontWeight={isSpot ? "700" : "400"}
                          className="font-mono tabular-nums"
                        >
                          {r.portfolioSharePct.toFixed(1)}%
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>

          {/* Chart 3: Winners vs. Laggards Diverging P&L Bar */}
          <div className="md:col-span-2 rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-300">
                Winners vs. Laggards (Unrealized P&amp;L)
              </span>
              <span className="font-mono tabular-nums text-[11px] text-zinc-400">
                {simulatorChartsData.divergingPnl.length} shown
              </span>
            </div>

            {(() => {
              const rows = simulatorChartsData.divergingPnl;
              const maxAbs = simulatorChartsData.maxAbsPnl;
              const rowH = 26;
              const h = Math.max(48, rows.length * rowH + 8);
              const w = 320;
              const labelW = 80;
              const valW = 68;
              const chartW = w - labelW - valW - 10;
              const zeroX = labelW + chartW / 2;
              const halfW = chartW / 2;

              return (
                <svg
                  viewBox={`0 0 ${w} ${h}`}
                  className="w-full h-auto text-zinc-400 select-none"
                  role="img"
                  aria-label="Winners versus laggards unrealized profit and loss diverging bar chart"
                >
                  <line
                    x1={zeroX}
                    y1={2}
                    x2={zeroX}
                    y2={h - 2}
                    stroke="currentColor"
                    strokeOpacity="0.35"
                    strokeWidth="1"
                  />
                  {rows.map((r, idx) => {
                    const y = 4 + idx * rowH;
                    const pnl = r.unrealizedPnl;
                    const isGain = pnl >= 0;
                    const magW =
                      Math.abs(pnl) > 0 ? Math.max(3, (Math.abs(pnl) / maxAbs) * halfW) : 2;
                    const barX = isGain ? zeroX : zeroX - magW;
                    const isDimmed = spotlightTicker !== null && spotlightTicker !== r.ticker;
                    const isSpot = spotlightTicker === r.ticker;
                    return (
                      <g
                        key={r.ticker}
                        opacity={isDimmed ? 0.35 : 1}
                        className="cursor-pointer transition-opacity duration-150"
                        onMouseEnter={() => setSpotlightTicker(r.ticker)}
                        onMouseLeave={() => setSpotlightTicker(null)}
                        onClick={() => {
                          triggerHaptic(10);
                          setSpotlightTicker((cur) => (cur === r.ticker ? null : r.ticker));
                        }}
                      >
                        <text
                          x={0}
                          y={y + 15}
                          fill="currentColor"
                          fontSize="11"
                          fontWeight={isSpot ? "800" : "600"}
                          className="font-mono"
                        >
                          {r.ticker.slice(0, 9)}
                        </text>
                        <rect
                          x={barX}
                          y={y + 5}
                          width={magW}
                          height={12}
                          rx={3}
                          fill={isGain ? "#10B981" : "#F43F5E"}
                        />
                        <text
                          x={w - 2}
                          y={y + 15}
                          textAnchor="end"
                          fill={isGain ? "#10B981" : "#F43F5E"}
                          fontSize="11"
                          fontWeight={isSpot ? "800" : "600"}
                          className="font-mono tabular-nums"
                        >
                          {isGain ? "+" : ""}
                          {formatStrategyCompact(pnl, activeStrategy.currency)}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              );
            })()}
          </div>
        </div>
      )}

      {/* Chart 4: Theme-Aware SVG Trajectory Chart */}
      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
            <BarChart3 className="h-3.5 w-3.5 text-emerald-400" />
            <span>Capital vs. Projected Trajectory</span>
          </span>
          <div className="flex items-center gap-1 rounded-xl bg-[#16161A] border border-white/[0.08] p-0.5">
            {([1, 3, 5] as const).map((yr) => (
              <button
                key={yr}
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  setSimYears(yr);
                }}
                className={`cursor-pointer min-h-[40px] min-w-[40px] px-2.5 rounded-lg text-[11px] font-mono tabular-nums font-bold transition ${
                  simYears === yr
                    ? "bg-emerald-500 text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {yr}Y
              </button>
            ))}
          </div>
        </div>

        {(() => {
          const pts = simProjection.points;
          const allVals = pts.flatMap((p) => [p.value, p.capital]);
          const minV = Math.min(...allVals) * 0.92;
          const maxV = Math.max(...allVals, minV + 1) * 1.06;
          const spanV = Math.max(1, maxV - minV);
          const w = 320;
          const h = 175;
          const padL = 62;
          const padR = 14;
          const padT = 14;
          const padB = 30;
          const plotW = w - padL - padR;
          const plotH = h - padT - padB;
          const toX = (idx: number) =>
            padL + (pts.length > 1 ? (idx / (pts.length - 1)) * plotW : 0);
          const toY = (val: number) => padT + plotH - ((val - minV) / spanV) * plotH;

          const linePath = pts
            .map((p, i) => `${i === 0 ? "M" : "L"}${toX(i).toFixed(1)},${toY(p.value).toFixed(1)}`)
            .join(" ");
          const areaPath = `${linePath} L${toX(pts.length - 1).toFixed(1)},${(
            padT + plotH
          ).toFixed(1)} L${toX(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`;
          const baseY = toY(simCapital);
          const isGain = simProjection.projectedProfit >= 0;
          const strokeCol = isGain ? "#10B981" : "#F43F5E";
          const lastPt = pts[pts.length - 1];

          return (
            <svg
              viewBox={`0 0 ${w} ${h}`}
              className="w-full h-auto text-zinc-400 select-none"
              role="img"
              aria-label="Simulated capital versus projected value chart"
            >
              <defs>
                <linearGradient id="simAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={strokeCol} stopOpacity="0.28" />
                  <stop offset="100%" stopColor={strokeCol} stopOpacity="0.02" />
                </linearGradient>
              </defs>

              {[0, 0.5, 1].map((frac) => {
                const y = padT + plotH * (1 - frac);
                const tickVal = minV + spanV * frac;
                return (
                  <g key={frac}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={w - padR}
                      y2={y}
                      stroke="currentColor"
                      strokeOpacity="0.16"
                      strokeWidth="1"
                    />
                    <text
                      x={padL - 6}
                      y={y + 4}
                      textAnchor="end"
                      fill="currentColor"
                      fontSize="11"
                      className="font-mono tabular-nums"
                    >
                      {formatStrategyCompact(tickVal, activeStrategy.currency)}
                    </text>
                  </g>
                );
              })}

              <line
                x1={padL}
                y1={baseY}
                x2={w - padR}
                y2={baseY}
                stroke="currentColor"
                strokeOpacity="0.45"
                strokeDasharray="4 4"
                strokeWidth="1.25"
              />

              <path d={areaPath} fill="url(#simAreaGrad)" />
              <path
                d={linePath}
                fill="none"
                stroke={strokeCol}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />

              {lastPt && (
                <circle cx={toX(pts.length - 1)} cy={toY(lastPt.value)} r="4" fill={strokeCol} />
              )}

              {pts.map((p, idx) => (
                <text
                  key={p.label}
                  x={toX(idx)}
                  y={h - 8}
                  textAnchor={idx === 0 ? "start" : idx === pts.length - 1 ? "end" : "middle"}
                  fill="currentColor"
                  fontSize="11"
                  className="font-mono tabular-nums"
                >
                  {p.label}
                </text>
              ))}
            </svg>
          );
        })()}
      </div>

      {/* Interactive Sliders (40px touch-target height) */}
      <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-4 space-y-4">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-300 flex items-center gap-1.5">
              <SlidersHorizontal className="h-3.5 w-3.5 text-emerald-400" />
              <span>Simulated Capital</span>
            </span>
            <span className="font-mono tabular-nums font-bold text-white">
              {formatStrategyMoney(simCapital, activeStrategy.currency)}
            </span>
          </div>

          {(() => {
            const capFrac = Math.min(
              1,
              Math.max(
                0,
                (simCapital - simBounds.min) / Math.max(1, simBounds.max - simBounds.min)
              )
            );
            const pillLeft = `clamp(42px, calc(${(capFrac * 100).toFixed(2)}% + ${(
              8 -
              capFrac * 16
            ).toFixed(2)}px), calc(100% - 42px))`;
            return (
              <div className="relative">
                <AnimatePresence>
                  {activeSlider === "capital" && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.92 }}
                      transition={{ type: "spring", stiffness: 420, damping: 28 }}
                      style={{ left: pillLeft }}
                      className="pointer-events-none absolute -top-8 z-20 -translate-x-1/2 whitespace-nowrap rounded-full liquid-glass border-emerald-400/50 px-2.5 py-1 text-[11px] font-mono font-bold tabular-nums text-white shadow-lg"
                    >
                      {formatStrategyMoney(simCapital, activeStrategy.currency)}
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="relative flex items-center min-h-[40px]">
                  <div className="pointer-events-none absolute inset-x-0 h-2 rounded-full sunset-horizon-track overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-emerald-400"
                      style={{ width: `${(capFrac * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={simBounds.min}
                    max={simBounds.max}
                    step={simBounds.step}
                    value={simCapital}
                    onPointerDown={() => setActiveSlider("capital")}
                    onPointerUp={() => setActiveSlider(null)}
                    onPointerCancel={() => setActiveSlider(null)}
                    onTouchStart={() => setActiveSlider("capital")}
                    onTouchEnd={() => setActiveSlider(null)}
                    onFocus={() => setActiveSlider("capital")}
                    onBlur={() => setActiveSlider(null)}
                    onChange={(e) => setSimCapital(Number(e.target.value))}
                    aria-label="Simulated investment capital"
                    className="relative z-10 w-full min-h-[40px] h-10 accent-emerald-500 cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            );
          })()}

          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            {(() => {
              const curBase =
                activeSummary.activeCostBasis > 0
                  ? activeSummary.activeCostBasis
                  : simBounds.fallbackCap;
              const clampSnap = (v: number) =>
                Math.min(
                  simBounds.max,
                  Math.max(simBounds.min, Math.round(v / simBounds.step) * simBounds.step)
                );
              const presets = simBounds.isUs
                ? [
                    { label: "Current", val: clampSnap(curBase) },
                    { label: "$2k", val: 2000 },
                    { label: "$10k", val: 10000 },
                    { label: "2x", val: clampSnap(curBase * 2) },
                  ]
                : [
                    { label: "Current", val: clampSnap(curBase) },
                    { label: "1L", val: 100000 },
                    { label: "5L", val: 500000 },
                    { label: "2x", val: clampSnap(curBase * 2) },
                  ];
              return presets.map((preset) => {
                const active = simCapital === preset.val;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      setSimCapital(preset.val);
                    }}
                    className={`cursor-pointer min-h-[40px] px-3 py-1.5 rounded-xl text-xs font-mono font-bold border transition ${
                      active
                        ? "bg-emerald-500 text-black border-emerald-400"
                        : "bg-[#16161A] border-white/[0.08] text-zinc-300 hover:text-white"
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              });
            })()}
          </div>
        </div>

        {/* Assumed Annual Return % */}
        <div className="space-y-2 pt-2 border-t border-white/[0.06]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-zinc-300">Assumed Annual Return</span>
            <span
              className={`font-mono tabular-nums font-bold ${
                simReturnPct >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              {simReturnPct >= 0 ? "+" : ""}
              {simReturnPct.toFixed(1)}% / yr
            </span>
          </div>
          {(() => {
            const retFrac = Math.min(1, Math.max(0, (simReturnPct - -30) / 90));
            const pillLeft = `clamp(38px, calc(${(retFrac * 100).toFixed(2)}% + ${(
              8 -
              retFrac * 16
            ).toFixed(2)}px), calc(100% - 38px))`;
            return (
              <div className="relative">
                <AnimatePresence>
                  {activeSlider === "return" && (
                    <motion.div
                      initial={{ opacity: 0, y: 6, scale: 0.92 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 4, scale: 0.92 }}
                      transition={{ type: "spring", stiffness: 420, damping: 28 }}
                      style={{ left: pillLeft }}
                      className={`pointer-events-none absolute -top-8 z-20 -translate-x-1/2 whitespace-nowrap rounded-full liquid-glass px-2.5 py-1 text-[11px] font-mono font-bold tabular-nums shadow-lg ${
                        simReturnPct >= 0
                          ? "border-emerald-400/50 text-emerald-300"
                          : "border-rose-400/50 text-rose-300"
                      }`}
                    >
                      {simReturnPct >= 0 ? "+" : ""}
                      {simReturnPct.toFixed(1)}%
                    </motion.div>
                  )}
                </AnimatePresence>
                <div className="relative flex items-center min-h-[40px]">
                  <div className="pointer-events-none absolute inset-x-0 h-2 rounded-full sunset-horizon-track overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        simReturnPct >= 0
                          ? "bg-gradient-to-r from-amber-400 to-emerald-400"
                          : "bg-gradient-to-r from-rose-500 to-amber-400"
                      }`}
                      style={{ width: `${(retFrac * 100).toFixed(1)}%` }}
                    />
                  </div>
                  <input
                    type="range"
                    min={-30}
                    max={60}
                    step={0.5}
                    value={simReturnPct}
                    onPointerDown={() => setActiveSlider("return")}
                    onPointerUp={() => setActiveSlider(null)}
                    onPointerCancel={() => setActiveSlider(null)}
                    onTouchStart={() => setActiveSlider("return")}
                    onTouchEnd={() => setActiveSlider(null)}
                    onFocus={() => setActiveSlider("return")}
                    onBlur={() => setActiveSlider(null)}
                    onChange={(e) => setSimReturnPct(Number(e.target.value))}
                    aria-label="Assumed annual return percentage"
                    className="relative z-10 w-full min-h-[40px] h-10 accent-emerald-500 cursor-pointer bg-transparent"
                  />
                </div>
              </div>
            );
          })()}
        </div>
      </div>

      {/* Projected Outcomes */}
      <div
        className={`grid gap-3 ${
          simProjection.estimatedSlots !== null ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-2"
        }`}
      >
        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
          <div className="text-[11px] text-zinc-400">
            Projected {simProjection.projectedProfit >= 0 ? "Profit" : "Loss"} ({simYears}Y)
          </div>
          <div
            className={`text-lg font-bold font-mono tabular-nums mt-0.5 truncate ${
              simProjection.projectedProfit >= 0 ? "text-emerald-400" : "text-rose-400"
            }`}
          >
            {simProjection.projectedProfit >= 0 ? "+" : ""}
            {formatStrategyMoney(simProjection.projectedProfit, activeStrategy.currency)}
          </div>
        </div>

        <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
          <div className="text-[11px] text-zinc-400">Projected Total ({simYears}Y)</div>
          <div className="text-lg font-bold font-mono tabular-nums text-white mt-0.5 truncate">
            {formatStrategyMoney(simProjection.projectedTotal, activeStrategy.currency)}
          </div>
          {activeStrategy.market === "US" && effectiveUsdInr && (
            <div className="text-[11px] font-mono tabular-nums text-amber-300 truncate">
              ≈ {formatINR(simProjection.projectedTotal * effectiveUsdInr)}
            </div>
          )}
        </div>

        {simProjection.estimatedSlots !== null && activeStrategy.per_stock_allocation && (
          <div className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] p-3.5 min-w-0">
            <div className="text-[11px] text-zinc-400">Estimated Stock Slots</div>
            <div className="text-lg font-bold font-mono tabular-nums text-amber-300 mt-0.5">
              {simProjection.estimatedSlots} slots
            </div>
            <div className="text-[11px] font-mono tabular-nums text-zinc-500">
              @{formatStrategyMoney(activeStrategy.per_stock_allocation, activeStrategy.currency)}
              /stock
            </div>
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
        <span className="text-[11px] text-zinc-500">
          Swipe down at top or tap Overview to return
        </span>
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onGoOverview();
          }}
          className="cursor-pointer min-h-[40px] whitespace-nowrap font-semibold text-emerald-400 px-2"
        >
          ↓ Overview
        </button>
      </div>
    </motion.div>
  );
}
