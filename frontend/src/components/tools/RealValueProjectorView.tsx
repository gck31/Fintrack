"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { motion, type PanInfo } from "framer-motion";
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

const REAL_VALUE_STORAGE_KEY = "fintrack_real_value_state_v1";

interface RealValueProjectorViewProps {
  mobileStage?: "params" | "output" | "left" | "right" | "all";
  onCalculate?: () => void;
  onSwipeStage?: (dir: "left" | "right" | "up" | "down" | "output") => void;
}

export function RealValueProjectorView({
  mobileStage = "all",
  onCalculate,
  onSwipeStage,
}: RealValueProjectorViewProps) {
  const [assetType, setAssetType] = useState<RealValueAssetType>("money");
  const [currentValue, setCurrentValue] = useState(1000000);
  const [years, setYears] = useState(15);
  const [inflationRate, setInflationRate] = useState(6);
  const [annualRate, setAnnualRate] = useState(0);
  const [hydrated, setHydrated] = useState(false);
  const stageSwipeRef = useRef<{ x: number; y: number; blocked: boolean } | null>(null);

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = sessionStorage.getItem(REAL_VALUE_STORAGE_KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.assetType) setAssetType(saved.assetType);
        if (typeof saved.currentValue === "number") setCurrentValue(saved.currentValue);
        if (typeof saved.years === "number") setYears(saved.years);
        if (typeof saved.inflationRate === "number") setInflationRate(saved.inflationRate);
        if (typeof saved.annualRate === "number") setAnnualRate(saved.annualRate);
      }
    } catch {
      // Ignore invalid stored state
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated || typeof window === "undefined") return;
    try {
      sessionStorage.setItem(
        REAL_VALUE_STORAGE_KEY,
        JSON.stringify({ assetType, currentValue, years, inflationRate, annualRate })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [hydrated, assetType, currentValue, years, inflationRate, annualRate]);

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
    const height = 216;
    const padX = 18;
    const padTop = 16;
    const padBottom = 30;
    const innerW = width - padX * 2;
    const innerH = height - padTop - padBottom;
    const allVals = [currentValue, ...rows.flatMap((r) => [r.nominalValue, r.realValue])];
    const maxVal = Math.max(1, ...allVals);
    const maxYr = Math.max(1, rows.length);

    const points = [{ year: 0, nominalValue: currentValue, realValue: currentValue }, ...rows];
    const toPath = (getter: (p: (typeof points)[number]) => number) =>
      points
        .map((p, idx) => {
          const x = padX + (p.year / maxYr) * innerW;
          const y = padTop + innerH - (getter(p) / maxVal) * innerH;
          return `${idx === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
        })
        .join(" ");

    return {
      width,
      height,
      padX,
      axisY: height - padBottom,
      nominalPath: toPath((p) => p.nominalValue),
      realPath: toPath((p) => p.realValue),
      maxYr,
      midYr: Math.round(maxYr / 2),
    };
  }, [result.yearlyProjection, currentValue]);

  const crossAssetComparison = useMemo(() => {
    const compareTypes: Array<{
      id: RealValueAssetType;
      label: string;
      rate: number;
      icon: React.ComponentType<{ className?: string }>;
    }> = [
      { id: "money", label: "Money / Cash", rate: 0, icon: Banknote },
      { id: "gold", label: "Gold", rate: 9, icon: Coins },
      { id: "property", label: "Property", rate: 7.5, icon: Building2 },
      { id: "car_bike", label: "Car / Bike", rate: 15, icon: Car },
    ];
    return compareTypes.map((item) => ({
      ...item,
      res: calculateRealValueProjection({
        assetType: item.id,
        currentValue,
        years,
        inflationRate,
        annualRate: item.rate,
      }),
    }));
  }, [currentValue, years, inflationRate]);

  const handleOutputDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    if (!onSwipeStage) return;
    const absX = Math.abs(info.offset.x);
    const absY = Math.abs(info.offset.y);
    const velX = Math.abs(info.velocity.x);
    if (absX >= absY && (absX > 50 || velX > 280)) {
      if (info.offset.x < 0 || info.velocity.x < -280) {
        onSwipeStage("left");
      } else {
        onSwipeStage("right");
      }
    }
  };

  const handleParamEnterKey = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key !== "Enter") return;
    e.preventDefault();
    e.currentTarget.blur();
    if (onCalculate && mobileStage === "params") {
      onCalculate();
    }
  };

  const handleReturnSwipeTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (e.touches.length !== 1) return;
    const target = e.target as HTMLElement | null;
    const scrollBox = target?.closest('[data-scroll-x="true"]') as HTMLElement | null;
    stageSwipeRef.current = {
      x: e.touches[0].clientX,
      y: e.touches[0].clientY,
      blocked: Boolean(scrollBox && scrollBox.scrollLeft > 2),
    };
  };

  const handleReturnSwipeTouchEnd = (
    e: React.TouchEvent<HTMLDivElement>,
    expectedDir: "right" | "left"
  ) => {
    const start = stageSwipeRef.current;
    stageSwipeRef.current = null;
    if (!start || start.blocked || e.changedTouches.length !== 1 || !onSwipeStage) return;
    const dx = e.changedTouches[0].clientX - start.x;
    const dy = Math.abs(e.changedTouches[0].clientY - start.y);
    if (expectedDir === "right" && dx > 48 && dx > dy * 1.25) {
      onSwipeStage("output");
    } else if (expectedDir === "left" && dx < -48 && Math.abs(dx) > dy * 1.25) {
      onSwipeStage("output");
    }
  };

  const showParams = mobileStage === "all" || mobileStage === "params";
  const showOutput = mobileStage === "all" || mobileStage === "output";
  const showLeft = mobileStage === "all" || mobileStage === "left";
  const showRight = mobileStage === "right";

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 w-full max-w-full min-w-0">
      {/* Inputs */}
      <div
        className={`${
          showParams ? "block" : "hidden lg:block"
        } obsidian-card rounded-2xl p-4 sm:p-6 lg:col-span-5 min-w-0 max-w-full space-y-5`}
      >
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
                  className={`cursor-pointer min-h-[40px] flex items-center gap-2 rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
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
            <span className="text-xs font-mono tabular-nums font-semibold text-emerald-400">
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
              enterKeyHint="done"
              onKeyDown={handleParamEnterKey}
              value={currentValue || ""}
              onChange={(e) => setCurrentValue(parsePositive(e.target.value))}
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {/* Years */}
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="rv-years" className="text-xs font-medium text-zinc-300">
              Projection Horizon (Years)
            </label>
            <span className="text-xs font-mono tabular-nums font-semibold text-white">
              {years} yr{years === 1 ? "" : "s"}
            </span>
          </div>
          <input
            id="rv-years"
            type="number"
            min={1}
            max={50}
            enterKeyHint="done"
            onKeyDown={handleParamEnterKey}
            value={years || ""}
            onChange={(e) => setYears(Math.min(50, Math.round(parsePositive(e.target.value))))}
            className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
            <span className="text-xs font-mono tabular-nums font-semibold text-amber-400">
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
              enterKeyHint="done"
              onKeyDown={handleParamEnterKey}
              value={inflationRate}
              onChange={(e) => setInflationRate(Math.min(25, parsePositive(e.target.value)))}
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white focus:outline-none focus:border-emerald-500/50"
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
              className={`text-xs font-mono tabular-nums font-semibold ${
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
              enterKeyHint="done"
              onKeyDown={handleParamEnterKey}
              value={isCash ? 0 : annualRate}
              onChange={(e) =>
                setAnnualRate(Math.min(isDepreciating ? 90 : 40, parsePositive(e.target.value)))
              }
              className="w-full rounded-xl bg-[#0D0D0F] border border-white/10 pl-8 pr-3 py-2.5 text-sm font-mono tabular-nums text-white disabled:opacity-50 focus:outline-none focus:border-emerald-500/50"
            />
          </div>
        </div>

        {onCalculate && (
          <button
            type="button"
            onClick={onCalculate}
            className="lg:hidden w-full min-h-[44px] rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-sm transition active:scale-[0.98] shadow-lg shadow-emerald-500/20"
          >
            Calculate
          </button>
        )}
      </div>

      {/* Results & Chart */}
      <div className={`${showOutput || showLeft || showRight ? "block" : "hidden lg:block"} lg:col-span-7 min-w-0 max-w-full space-y-5`}>
        <motion.div
          data-no-tab-swipe="true"
          drag={mobileStage === "output" ? "x" : false}
          dragConstraints={{ left: 0, right: 0 }}
          dragElastic={0.4}
          dragSnapToOrigin
          onDragEnd={handleOutputDragEnd}
          className={`${
            showOutput ? "block" : "hidden lg:block"
          } obsidian-card rounded-2xl p-4 sm:p-6 space-y-5 ${
            mobileStage === "output" ? "touch-pan-y select-none cursor-grab active:cursor-grabbing" : ""
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <span className="text-xs font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1.5">
                Inflation-Adjusted Real Value (Year {years})
                <HelpTip text="What this asset's Year-N value is worth in today's purchasing power after discounting for inflation." />
              </span>
              <div className="text-3xl sm:text-4xl font-bold font-mono tabular-nums text-emerald-400 mt-1">
                {formatIndianCompact(result.finalRealValue)}
              </div>
              <div className="text-xs font-mono tabular-nums text-zinc-400 mt-1">
                Today&apos;s ₹: <span className="text-zinc-200">{formatINR(result.finalRealValue)}</span>
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.07] px-3.5 py-2.5 text-left sm:text-right">
              <div className="text-[11px] text-zinc-500">Purchasing Power</div>
              <div
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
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
              <div className="text-base font-bold font-mono tabular-nums text-white mt-0.5">
                {formatIndianCompact(result.finalNominalValue)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                {formatINR(result.finalNominalValue)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
              <div className="text-[11px] text-zinc-500">Real Value (Today&apos;s ₹)</div>
              <div className="text-base font-bold font-mono tabular-nums text-emerald-400 mt-0.5">
                {formatIndianCompact(result.finalRealValue)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                {formatINR(result.finalRealValue)}
              </div>
            </div>

            <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.06] p-3.5">
              <div className="text-[11px] text-zinc-500">Real Gain / Erosion</div>
              <div
                className={`text-base font-bold font-mono tabular-nums mt-0.5 ${
                  result.realDelta >= 0 ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {result.realDelta >= 0 ? "+" : ""}
                {formatIndianCompact(result.realDelta)}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-zinc-500">
                vs. {formatIndianCompact(currentValue)} today
              </div>
            </div>
          </div>

          {/* Visual SVG Chart (Desktop inline, Mobile in left stage) */}
          {chartGeometry && (
            <div className="hidden lg:block rounded-xl bg-[#0D0D0F] border border-white/[0.07] p-4 space-y-2">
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
                className="w-full h-48 overflow-visible"
                role="img"
                aria-label="Nominal vs inflation-adjusted real value chart"
              >
                <line
                  x1={chartGeometry.padX}
                  y1={chartGeometry.axisY}
                  x2={chartGeometry.width - chartGeometry.padX}
                  y2={chartGeometry.axisY}
                  stroke="currentColor"
                  className="text-zinc-500/60"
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
                <text
                  x={chartGeometry.padX}
                  y={chartGeometry.height - 6}
                  textAnchor="start"
                  fill="currentColor"
                  fontSize="12"
                  className="font-mono tabular-nums text-zinc-500"
                >
                  Yr 0
                </text>
                {chartGeometry.maxYr >= 2 && (
                  <text
                    x={chartGeometry.width / 2}
                    y={chartGeometry.height - 6}
                    textAnchor="middle"
                    fill="currentColor"
                    fontSize="12"
                    className="font-mono tabular-nums text-zinc-500"
                  >
                    Yr {chartGeometry.midYr}
                  </text>
                )}
                <text
                  x={chartGeometry.width - chartGeometry.padX}
                  y={chartGeometry.height - 6}
                  textAnchor="end"
                  fill="currentColor"
                  fontSize="12"
                  className="font-mono tabular-nums text-zinc-500"
                >
                  Yr {chartGeometry.maxYr}
                </text>
              </svg>
            </div>
          )}
        </motion.div>

        {/* Mobile Left Stage: Visual SVG Chart & Table (2-way swipe right back to Output) */}
        {mobileStage === "left" && (
          <div
            onTouchStart={handleReturnSwipeTouchStart}
            onTouchEnd={(e) => handleReturnSwipeTouchEnd(e, "right")}
            className="lg:hidden space-y-4"
          >
            {chartGeometry && (
              <div className="rounded-2xl obsidian-card p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-zinc-200">
                    {activePreset.label}: Nominal vs. Real (Yr 0 – Yr {chartGeometry.maxYr})
                  </span>
                  <div className="flex items-center gap-3 text-[11px]">
                    <span className="inline-flex items-center gap-1.5 text-amber-300">
                      <span className="h-2 w-4 rounded-full bg-amber-400" /> Nominal
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-emerald-300">
                      <span className="h-2 w-4 rounded-full bg-emerald-400" /> Real
                    </span>
                  </div>
                </div>
                <svg
                  viewBox={`0 0 ${chartGeometry.width} ${chartGeometry.height}`}
                  className="w-full h-48 overflow-visible"
                  role="img"
                  aria-label="Nominal vs inflation-adjusted real value chart"
                >
                  <line
                    x1={chartGeometry.padX}
                    y1={chartGeometry.axisY}
                    x2={chartGeometry.width - chartGeometry.padX}
                    y2={chartGeometry.axisY}
                    stroke="currentColor"
                    className="text-zinc-500/60"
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
                  <text
                    x={chartGeometry.padX}
                    y={chartGeometry.height - 6}
                    textAnchor="start"
                    fill="currentColor"
                    fontSize="16"
                    className="font-mono tabular-nums text-zinc-500"
                  >
                    Yr 0
                  </text>
                  {chartGeometry.maxYr >= 2 && (
                    <text
                      x={chartGeometry.width / 2}
                      y={chartGeometry.height - 6}
                      textAnchor="middle"
                      fill="currentColor"
                      fontSize="16"
                      className="font-mono tabular-nums text-zinc-500"
                    >
                      Yr {chartGeometry.midYr}
                    </text>
                  )}
                  <text
                    x={chartGeometry.width - chartGeometry.padX}
                    y={chartGeometry.height - 6}
                    textAnchor="end"
                    fill="currentColor"
                    fontSize="16"
                    className="font-mono tabular-nums text-zinc-500"
                  >
                    Yr {chartGeometry.maxYr}
                  </text>
                </svg>
              </div>
            )}
          </div>
        )}

        {/* Mobile Right Stage: Cross-Asset Reality Check Card (2-way swipe left back to Output) */}
        {showRight && (
          <div
            onTouchStart={handleReturnSwipeTouchStart}
            onTouchEnd={(e) => handleReturnSwipeTouchEnd(e, "left")}
            className="lg:hidden obsidian-card rounded-2xl p-4 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-white">Cross-Asset Reality Check</h3>
                <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                  {formatIndianCompact(currentValue)} over {years} yrs @ {inflationRate}% inflation
                </p>
              </div>
              {onSwipeStage && (
                <button
                  type="button"
                  onClick={() => onSwipeStage("output")}
                  className="min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400"
                >
                  ← Output
                </button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {crossAssetComparison.map((item) => {
                const Icon = item.icon;
                const isDep = item.id === "car_bike";
                return (
                  <div
                    key={item.id}
                    className={`rounded-xl border p-3.5 space-y-2 ${
                      item.id === assetType
                        ? "bg-emerald-500/10 border-emerald-500/35"
                        : "bg-[#0D0D0F] border-white/[0.07]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-bold text-white">
                        <Icon className="h-3.5 w-3.5 text-emerald-400" />
                        {item.label}
                      </span>
                      <span className="text-[10px] font-mono tabular-nums text-zinc-400">
                        {item.id === "money" ? "0%" : isDep ? `-${item.rate}%/yr` : `+${item.rate}%/yr`}
                      </span>
                    </div>
                    <div className="flex items-baseline justify-between gap-2">
                      <div>
                        <div className="text-[10px] text-zinc-500">Real Value (Today&apos;s ₹)</div>
                        <div
                          className={`text-base font-bold font-mono tabular-nums ${
                            item.res.realPurchasingPowerPct >= 100
                              ? "text-emerald-400"
                              : "text-rose-400"
                          }`}
                        >
                          {formatIndianCompact(item.res.finalRealValue)}
                        </div>
                      </div>
                      <div className="text-right">
                        <div className="text-[10px] text-zinc-500">Power %</div>
                        <div className="text-xs font-mono font-bold tabular-nums text-zinc-200">
                          {item.res.realPurchasingPowerPct.toFixed(1)}%
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {onSwipeStage && (
              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-400">
                <button
                  type="button"
                  onClick={() => onSwipeStage("output")}
                  className="font-semibold text-emerald-400"
                >
                  ← Output
                </button>
                <span>Swipe left to return</span>
              </div>
            )}
          </div>
        )}

        {/* Year-by-Year Breakdown Table (Sticky first column + 2-way swipe right back to Output) */}
        <div
          onTouchStart={mobileStage === "left" ? handleReturnSwipeTouchStart : undefined}
          onTouchEnd={mobileStage === "left" ? (e) => handleReturnSwipeTouchEnd(e, "right") : undefined}
          className={`${showLeft ? "block" : "hidden lg:block"} obsidian-card rounded-2xl overflow-hidden`}
        >
          <div className="px-4 sm:px-6 py-4 border-b border-white/[0.06] flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-white">Year-by-Year Purchasing Power Breakdown</h3>
              <p className="text-xs text-zinc-400 mt-0.5 tabular-nums">
                Nominal rate {result.effectiveNominalRatePct >= 0 ? "+" : ""}
                {result.effectiveNominalRatePct}% · Inflation {inflationRate}% p.a.
              </p>
            </div>
            {mobileStage === "left" && onSwipeStage && (
              <button
                type="button"
                onClick={() => onSwipeStage("output")}
                className="lg:hidden shrink-0 min-h-[40px] rounded-lg bg-white/[0.05] px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400"
              >
                Output →
              </button>
            )}
          </div>
          {result.yearlyProjection.length === 0 ? (
            <p className="p-5 text-xs text-zinc-500">Enter a positive current value and horizon.</p>
          ) : (
            <div data-scroll-x="true" className="overflow-x-auto max-h-[340px] overflow-y-auto">
              <table className="w-full text-left text-xs border-collapse">
                <thead className="sticky top-0 z-20 bg-[#141418] text-zinc-400 border-b border-white/[0.08]">
                  <tr>
                    <th className="sticky left-0 z-20 whitespace-nowrap bg-[#141418] border-r border-white/[0.06] px-4 py-2.5 font-semibold">
                      Year
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Nominal Value</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Real Value (Today&apos;s ₹)</th>
                    <th className="px-4 py-2.5 font-semibold text-right whitespace-nowrap">Power %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono tabular-nums">
                  {result.yearlyProjection.map((row) => (
                    <tr key={row.year} className="hover:bg-white/[0.02]">
                      <td className="sticky left-0 z-10 whitespace-nowrap bg-[#16161A] border-r border-white/[0.06] px-4 py-2.5 font-semibold text-zinc-200">
                        Yr {row.year}
                      </td>
                      <td className="px-4 py-2.5 text-right text-amber-300 whitespace-nowrap">
                        {formatIndianCompact(row.nominalValue)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-emerald-400 font-semibold whitespace-nowrap">
                        {formatIndianCompact(row.realValue)}
                      </td>
                      <td
                        className={`px-4 py-2.5 text-right whitespace-nowrap ${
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
          {mobileStage === "left" && onSwipeStage && (
            <div className="lg:hidden px-4 py-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] text-zinc-400">
              <span>Swipe right to return</span>
              <button
                type="button"
                onClick={() => onSwipeStage("output")}
                className="font-semibold text-emerald-400"
              >
                Output →
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
