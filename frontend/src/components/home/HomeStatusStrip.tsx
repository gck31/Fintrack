"use client";

import React from "react";
import Link from "next/link";
import { formatIndianCompact } from "@/lib/format";
import { formatStrategyCompact } from "@/lib/strategyLedger";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { OdometerNumber } from "../OdometerNumber";
import type { HomeTelemetry } from "./homeConstants";

interface HomeStatusStripProps {
  loading: boolean;
  telemetry: HomeTelemetry;
  pendingCount: number;
  online: boolean;
}

export function HomeStatusStrip({
  loading,
  telemetry,
  pendingCount,
  online,
}: HomeStatusStripProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
      <Link
        href="/tools?tool=strategy-ledger"
        className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3.5 min-w-0 transition"
      >
        <div className="text-[11px] uppercase tracking-wider text-zinc-400 truncate">
          Strategy Ledger
        </div>
        {loading ? (
          <div className="mt-1.5 space-y-1.5" aria-busy="true">
            <SkeletonBlock className="h-5 w-24 rounded-md" />
            <SkeletonBlock className="h-3 w-20 rounded" />
          </div>
        ) : (
          <>
            <div className="text-base font-bold font-mono tabular-nums text-white mt-1 truncate">
              <OdometerNumber
                value={
                  telemetry.inValue > 0
                    ? telemetry.inValue
                    : telemetry.usValue > 0
                    ? telemetry.usValue
                    : 0
                }
                format={(n) =>
                  telemetry.inValue > 0
                    ? formatStrategyCompact(n, "INR")
                    : telemetry.usValue > 0
                    ? formatStrategyCompact(n, "USD")
                    : "₹0"
                }
                ready={!loading}
                scopeKey="home-strategy-value"
              />
            </div>
            <div
              className={`text-[11px] font-mono tabular-nums truncate mt-0.5 ${
                telemetry.inNetPnl >= 0 ? "text-emerald-400" : "text-rose-400"
              }`}
            >
              <OdometerNumber
                value={telemetry.inNetPnl}
                format={(n) => `${n >= 0 ? "+" : ""}${formatStrategyCompact(n, "INR")}`}
                ready={!loading}
                scopeKey="home-strategy-pnl"
              />
              {telemetry.usValue > 0
                ? ` · ${formatStrategyCompact(telemetry.usValue, "USD")}`
                : ""}
            </div>
          </>
        )}
      </Link>

      <Link
        href="/expenses"
        className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-amber-500/35 p-3.5 min-w-0 transition"
      >
        <div className="text-[11px] uppercase tracking-wider text-zinc-400 truncate">
          Unpaid Bills
        </div>
        {loading ? (
          <div className="mt-1.5 space-y-1.5" aria-busy="true">
            <SkeletonBlock className="h-5 w-16 rounded-md" />
            <SkeletonBlock className="h-3 w-14 rounded" />
          </div>
        ) : (
          <>
            <div className="text-base font-bold font-mono tabular-nums text-amber-400 mt-1 truncate">
              <OdometerNumber
                value={telemetry.unpaidCount}
                format={(n) => `${Math.round(n)} left`}
                ready={!loading}
                scopeKey="home-unpaid-count"
              />
            </div>
            <div className="text-[11px] font-mono tabular-nums text-zinc-400 truncate mt-0.5">
              <OdometerNumber
                value={telemetry.unpaidAmount}
                format={(n) => formatIndianCompact(n)}
                ready={!loading}
                scopeKey="home-unpaid-amount"
              />
            </div>
          </>
        )}
      </Link>

      <Link
        href="/sync"
        className="rounded-2xl bg-[#0D0D0F] border border-white/[0.07] hover:border-emerald-500/35 p-3.5 min-w-0 transition"
      >
        <div className="text-[11px] uppercase tracking-wider text-zinc-400 truncate">
          Sync Queue
        </div>
        {loading ? (
          <div className="mt-1.5 space-y-1.5" aria-busy="true">
            <SkeletonBlock className="h-5 w-20 rounded-md" />
            <SkeletonBlock className="h-3 w-12 rounded" />
          </div>
        ) : (
          <>
            <div
              className={`text-base font-bold font-mono tabular-nums mt-1 truncate ${
                pendingCount > 0 ? "text-amber-400" : "text-emerald-400"
              }`}
            >
              <OdometerNumber
                value={pendingCount}
                format={(n) => `${Math.round(n)} pending`}
                ready={!loading}
                scopeKey="home-sync-pending"
              />
            </div>
            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
              {online ? "Wi-Fi Ready" : "Offline"}
            </div>
          </>
        )}
      </Link>
    </div>
  );
}
