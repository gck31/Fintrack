"use client";

import React, { useMemo, useState } from "react";
import {
  Banknote,
  Building2,
  Car,
  Coins,
  IndianRupee,
  PackageMinus,
  Percent,
  TrendingDown,
} from "lucide-react";
import {
  calculateRealValueProjection,
  type RealValueAssetType,
} from "@/lib/calculators";
import { formatINR, formatIndianCompact } from "@/lib/format";
import { HelpTip } from "../HelpUI";

const ASSET_PRESETS: Array<{
  id: RealValueAssetType;
  label: string;
  defaultRate: number;
  rateLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "money", label: "Money / Cash", defaultRate: 0, rateLabel: "0% Fixed", icon: Banknote },
  { id: "gold", label: "Gold", defaultRate: 9, rateLabel: "Growth %", icon: Coins },
  { id: "property", label: "Property", defaultRate: 7.5, rateLabel: "Growth %", icon: Building2 },
  { id: "car_bike", label: "Car / Bike", defaultRate: 15, rateLabel: "Depreciation %", icon: Car },
  {
    id: "depreciating",
    label: "Depreciating Asset",
    defaultRate: 20,
    rateLabel: "Depreciation %",
    icon: PackageMinus,
  },
];

function parsePositive(raw: string): number {
  const n = Number(raw.replace(/,/g, "").trim());
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

export function RealValueProjectorView() {
  const [assetType, setAssetType] = useState<RealValueAssetType>("money");
  const [currentValue, setCurrentValue] = useState(1000000);
  const [years, setYears] = useState(15);
  const [inflationRate, setInflationRate] = useState(6);
  const [annualRate, setAnnualRate] = useState(0);

  const activePreset = ASSET_PRESETS.find((a) => a.id === assetType) ?? ASSET_PRESETS[0];
  const isDepreciating = assetType === "car_bike" || assetType === "depreciating";
  const isCash = assetType === "money";

  const handleSelectAsset = (nextType: RealValueAssetType) => {
    setAssetType(nextType);
    const preset = ASSET_PRESETS.find((p) => p.id === nextType);
    if (preset) setAnnualRate(preset.defaultRate);
  };

  const result = useMemo(
    () =>
      calculateRealValueProjection({
        assetType,
        currentValue,
        years,
        inflationRate,
        annualRate,
      }),
    [assetType, currentValue, years, inflationRate, annualRate]
  );

  const chartGeometry = useMemo(() => {
    const rows = result.yearlyProjection;
    if (rows.length === 0) return null;
    const width = 560;
    const height = 200;
    const padX = 16;
    const padY = 16;
    const innerW = width - padX * 2;
    const innerH = height - padY * 2;
    const allVals = [currentValue, ...rows.flatMap((r) => [r.nominalValue, r.realValue])];
    const maxVal = Math.max(1, ...allVals);
    const maxYr = Math.max(1, rows.length);

    const points = [{ year: 0, nominalValue: currentValue, realValue: currentValue }, ...rows];
    const toPath = (getter: (p: (typeof points)[number]) => number) =>
      points
        .map((p, idx) => {
          const x = padX + (p.year / maxYr) * innerW;
          const y = padY + innerH - (getter(p) / maxVal) * innerH;
          return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");

    return {
      width,
      height,
      nominalPath: toPath((p) => p.nominalValue),
      realPath: toPath((p) => p.realValue),
      maxYr,
    };
  }, [result.yearlyProjection, currentValue]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
      {/* Inputs */}
      <div className="obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5">
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              Asset Category
            </span>
            <HelpTip text="Select an asset class to see how inflation erodes cash or whether appreciation outpaces inflation over time." />
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {ASSET_PRESETS.map((preset) => {
              const Icon = preset.icon;
              const active = assetType === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectAsset(preset.id)}
                  className={`cursor-pointer flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                    active
                      ? "bg-emerald-500/15 border-emerald-500/40 text-emerald-300"
                      : "bg-[#0D0D0F] border-white/[0.08] text-zinc-400 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{preset.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Current Value */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rv-value" className="text-xs font-medium text-zinc-300">
              Current Value (₹)
            </label>
            <span className="text-xs font-mono font-semibold text-emerald-400">
              {formatIndianCompact(currentValue)}
            </span>
          </div>
          <div className="relative">
            <IndianRupee className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="rv-value"
              type="number"
              min={0}
              step={25000}
              value={currentValue || ""}
              onChange={(e) => setCurrentValue(parsePositive(e.target.value))}
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {/* Years */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rv-years" className="text-xs font-medium text-zinc-300">
              Projection Horizon (Years)
            </label>
            <span className="text-xs font-mono font-semibold text-white">
              {years} yr{years === 1 ? "" : "s"}
            </span>
          </div>
          <input
            id="rv-years"
            type="number"
            min={1}
            max={50}
            value={years || ""}
            onChange={(e) => setYears(Math.min(50, Math.round(parsePositive(e.target.value))))}
            className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
          />
          <input
            aria-label="Real value horizon slider"
            type="range"
            min={1}
            max={40}
            value={Math.min(40, Math.max(1, years))}
            onChange={(e) => setYears(Number(e.target.value))}
            className="w-full accent-emerald-500 cursor-pointer"
          />
        </div>

        {/* Inflation Rate */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rv-inflation" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              Annual Inflation Rate (%)
              <HelpTip text="Rate at which purchasing power erodes each year (India long-term CPI averages ~5.5–6.5%)." />
            </label>
            <span className="text-xs font-mono font-semibold text-amber-400">
              {inflationRate}% p.a.
            </span>
          </div>
          <div className="relative">
            <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              id="rv-inflation"
              type="number"
              min={0}
              max={25}
              step={0.25}
              value={inflationRate}
              onChange={(e) => setInflationRate(Math.min(25, parsePositive(e.target.value)))}
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {/* Growth / Depreciation Rate */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rv-rate" className="text-xs font-medium text-zinc-300 flex items-center gap-1.5">
              {isCash
                ? "Annual Growth Rate (%)"
                : isDepreciating
                ? "Annual Depreciation Rate (%)"
                : "Annual Growth Rate (%)"}
              <HelpTip
                text={
                  isCash
                    ? "Idle cash earns 0% nominal growth while inflation steadily erodes its real value."
                    : isDepreciating
                    ? "Annual percentage value loss (e.g., 15% per year for cars/bikes or electronics)."
                    : "Expected annual appreciation rate for Gold or Property."
                }
              />
            </label>
            <span
              className={`text-xs font-mono font-semibold ${
                isDepreciating ? "text-rose-400" : isCash ? "text-zinc-400" : "text-emerald-400"
              }`}
            >
              {isCash ? "0% (Cash)" : isDepreciating ? `-${annualRate}% / yr` : `+${annualRate}% / yr`}
            </span>
          </div>
          <div className="relative">
            {isDepreciating ? (
              <TrendingDown className="h-3.5 w-3.5 text-rose-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            ) : (
              <Percent className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            )}
            <input
              id="rv-rate"
              type="number"
              min={0}
              max={isDepreciating ? 90 : 40}
              step={0.5}
              disabled={isCash}
              value={isCash ? 0 : annualRate}
              onChange={(e) =>
                setAnnualRate(Math.min(isDepreciating ? 90 : 40, parsePositive(e.target.value)))
              }
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono text-white disabled:opacity-50 focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>
      </div>

      {/* Results & Chart */}
      <div className="lg:col-span-7 min-w-0 max-w-full space-y-5">
        <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                Inflation-Adjusted Real Value (Year {years})
                <HelpTip text="What this asset's Year-N value is worth in today's purchasing power after discounting for inflation." />
              </span>
              <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {formatIndianCompact(result.finalRealValue)}
              </div>
              <div className="text-xs font-mono text-zinc-400 mt-1">
                Today&apos;s ₹: <span className="text-zinc-200">{formatINR(result.finalRealValue)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
              <div className="text-[11px] text-zinc-500">Purchasing Power</div>
              <div
                className={`text-base font-bold font-mono mt-0.5 ${
                  result.realPurchasingPowerPct >= 100 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {result.realPurchasingPowerPct.toFixed(1)}%
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
              <div className="text-[11px] text-zinc-500">Nominal Value (Yr {years})</div>
              <div className="text-base font-bold font-mono text-white mt-0.5">
                {formatIndianCompact(result.finalNominalValue)}
              </div>
              <div className="text-[11px] font-mono text-zinc-500">
                {formatINR(result.finalNominalValue)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
              <div className="text-[11px] text-zinc-500">Real Value (Today&apos;s ₹)</div>
              <div className="text-base font-bold font-mono text-emerald-400 mt-0.5">
                {formatIndianCompact(result.finalRealValue)}
              </div>
              <div className="text-[11px] font-mono text-zinc-500">
                {formatINR(result.finalRealValue)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
              <div className="text-[11px] text-zinc-500">Real Gain / Erosion</div>
              <div
                className={`text-base font-bold font-mono mt-0.5 ${
                  result.realDelta >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {result.realDelta >= 0 ? "+" : ""}
                {formatIndianCompact(result.realDelta)}
              </div>
              <div className="text-[11px] font-mono text-zinc-500">
                vs. {formatIndianCompact(currentValue)} today
              </div>
            </div>
          </div>

          {/* Visual SVG Chart */}
          {chartGeometry && (
            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-zinc-200">
                  {activePreset.label}: Nominal vs. Real Value (Yr 0 – Yr {chartGeometry.maxYr})
                </span>
                <div className="flex items-center gap-3 text-[11px]">
                  <span className="inline-flex items-center gap-1.5 text-amber-300">
                    <span className="h-2 w-4 rounded-full bg-amber-400" /> Nominal
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-emerald-300">
                    <span className="h-2 w-4 rounded-full bg-emerald-400" /> Real (Today&apos;s ₹)
                  </span>
                </div>
              </div>
              <svg
                viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                className="w-full h-44 overflow-visible"
                role="img"
                aria-label="Nominal vs inflation-adjusted real value chart"
              >
                <line
                  x1="16"
                  y1={chartGeometry.height - 16}
                  x2={chartGeometry.width - 16}
                  y2={chartGeometry.height - 16}
                  stroke="rgba(255,255,255,0.1)"
                  strokeWidth="1"
                />
                <path
                  d={chartGeometry.nominalPath}
                  fill="none"
                  stroke="#F59E0B"
                  strokeWidth="2.2"
                  strokeDasharray="5 4"
                />
                <path
                  d={chartGeometry.realPath}
                  fill="none"
                  stroke="#10B981"
                  strokeWidth="2.8"
                />
              </svg>
            </div>
          )}
        </div>

        {/* Year-by-Year Breakdown Table */}
        <div className="obsidian-card rounded-2xl overflow-hidden">
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.06]">
            <h3 className="text-sm font-bold text-white">Year-by-Year Purchasing Power Breakdown</h3>
            <p className="text-xs text-zinc-400 mt-0.5">
              Nominal rate {result.effectiveNominalRatePct >= 0 ? "+" : ""}
              {result.effectiveNominalRatePct}% · Inflation {inflationRate}% p.a.
            </p>
          </div>
          {result.yearlyProjection.length === 0 ? (
            <p className="p-5 text-xs text-zinc-500">Enter a positive current value and horizon.</p>
          ) : (
            <div className="overflow-x-auto max-h-[340px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                  <tr>
                    <th className="px-4 py-2.5 font-semibold">Year</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Nominal Value</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Real Value (Today&apos;s ₹)</th>
                    <th className="px-4 py-2.5 font-semibold text-right">Power %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                  {result.yearlyProjection.map((row) => (
                    <tr key={row.year} className="hover:bg-white/[0.02]">
                      <td className="px-4 py-2.5 font-semibold text-zinc-200">Yr {row.year}</td>
                      <td className="px-4 py-2.5 text-right text-amber-300">
                        {formatIndianCompact(row.nominalValue)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-400 font-semibold">
                        {formatIndianCompact(row.realValue)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right ${
                          row.purchasingPowerPct >= 100 ? "text-emerald-300" : "text-rose-400"
                        }`}
                      >
                        {row.purchasingPowerPct.toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
