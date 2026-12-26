"use client";

import React from "react";
import { motion } from "framer-motion";
import { useZeroTransitionSheen } from "../OdometerNumber";

export const MODE_QUICK_FILTERS = [
  { key: "all", label: "All Modes" },
  { key: "SBI Cashback CC", label: "SBI Cashback CC" },
  { key: "HDFC Regalia Gold", label: "HDFC Regalia Gold" },
  { key: "Amex", label: "Amex" },
  { key: "UPI", label: "UPI" },
  { key: "Cash", label: "Cash" },
] as const;

export const DEFAULT_CATEGORIES = [
  "Mandatory Bills",
  "Home",
  "Living",
  "Food",
  "Travel",
  "Bills",
  "Investment",
  "Shopping",
  "Medical",
  "Games",
  "Other",
];

export function triggerHaptic(ms = 10): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function CategoryProgressTrack({
  unpaidAmount,
  widthPct,
  color,
  ready,
  scopeKey,
}: {
  unpaidAmount: number;
  widthPct: number;
  color: string;
  ready: boolean;
  scopeKey: string;
}) {
  const sheenToken = useZeroTransitionSheen(unpaidAmount, ready, scopeKey);
  return (
    <div className="relative h-[2px] w-full bg-white/[0.04] overflow-hidden">
      <motion.div
        initial={{ scaleX: 0 }}
        whileInView={{ scaleX: 1 }}
        viewport={{ once: true, amount: 0.25 }}
        transition={{ type: "spring", stiffness: 120, damping: 22 }}
        className="h-full rounded-full"
        style={{
          width: `${widthPct}%`,
          transformOrigin: "left",
          backgroundColor: unpaidAmount <= 0 ? "#10B981" : color,
        }}
      />
      {sheenToken > 0 && (
        <span
          key={sheenToken}
          aria-hidden="true"
          className="emerald-completion-sheen pointer-events-none absolute inset-0"
        />
      )}
    </div>
  );
}
