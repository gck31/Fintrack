"use client";

import React from "react";
import Link from "next/link";
import { CalendarDays, Plus, Receipt } from "lucide-react";
import { PondRipple } from "../PondRipple";
import { triggerHaptic } from "./homeConstants";

export function HomeQuickActionsDock() {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Link
        href="/tools?tool=strategy-ledger&action=log"
        onClick={() => triggerHaptic(10)}
        className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-3.5 py-2 text-xs font-bold text-black shadow-md shadow-emerald-500/15 active:scale-95 transition"
      >
        <PondRipple tone="neutral" hapticMs={false} />
        <Plus className="relative z-10 h-3.5 w-3.5 stroke-[2.5]" />
        <span className="relative z-10">Log EOD Trade</span>
      </Link>

      <Link
        href="/tools?tool=daily-ledger&today=1"
        onClick={() => triggerHaptic(10)}
        className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] px-3.5 py-2 text-xs font-semibold text-zinc-100 active:scale-95 transition"
      >
        <PondRipple tone="emerald" hapticMs={false} />
        <CalendarDays className="relative z-10 h-3.5 w-3.5 text-emerald-400" />
        <span className="relative z-10">+ Daily Spend</span>
      </Link>

      <Link
        href="/expenses"
        onClick={() => triggerHaptic(10)}
        className="relative overflow-hidden min-h-[44px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/[0.09] px-3.5 py-2 text-xs font-semibold text-zinc-100 active:scale-95 transition"
      >
        <PondRipple tone="amber" hapticMs={false} />
        <Receipt className="relative z-10 h-3.5 w-3.5 text-amber-400" />
        <span className="relative z-10">Monthly Expenses</span>
      </Link>
    </div>
  );
}
