"use client";

import React from "react";
import { useZeroTransitionSheen } from "../OdometerNumber";

export function CardUtilizationBar({
  effectiveDue,
  utilPct,
  ready,
  scopeKey,
  className = "h-2 w-full rounded-full bg-black/40",
}: {
  effectiveDue: number;
  utilPct: number;
  ready: boolean;
  scopeKey: string;
  className?: string;
}) {
  const sheenToken = useZeroTransitionSheen(effectiveDue, ready, scopeKey);
  return (
    <div className={`relative overflow-hidden ${className}`}>
      <div
        className={`h-full rounded-full transition-all duration-300 ${
          utilPct > 30 ? "bg-amber-500" : "bg-emerald-500"
        }`}
        style={{ width: `${effectiveDue > 0 ? Math.max(3, Math.min(100, utilPct)) : 0}%` }}
      />
      {sheenToken > 0 && (
        <span
          key={sheenToken}
          aria-hidden="true"
          className="emerald-completion-sheen pointer-events-none absolute inset-0 rounded-full"
        />
      )}
    </div>
  );
}

export function ClearedSealBadge({
  effectiveDue,
  sheenToken,
  reducedMotion,
}: {
  effectiveDue: number;
  sheenToken: number;
  reducedMotion: boolean;
}) {
  if (effectiveDue !== 0) return null;
  const shouldStamp = !reducedMotion && sheenToken > 0;
  return (
    <span
      key={shouldStamp ? `stamp-${sheenToken}` : "steady"}
      data-card-cleared-seal="true"
      className={`inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-400/45 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300 shadow-[0_0_12px_rgba(16,185,129,0.22)] shrink-0 ${
        shouldStamp ? "card-cleared-stamp" : ""
      }`}
    >
      <span aria-hidden="true">✓</span>
      <span>Cleared</span>
    </span>
  );
}

export function CardClearedShimmer({
  sheenToken,
  reducedMotion,
  roundedClass = "rounded-3xl",
}: {
  sheenToken: number;
  reducedMotion: boolean;
  roundedClass?: string;
}) {
  if (reducedMotion || sheenToken <= 0) return null;
  return (
    <span
      key={sheenToken}
      aria-hidden="true"
      className={`card-cleared-shimmer pointer-events-none absolute inset-0 z-20 ${roundedClass}`}
    />
  );
}

export function CardZeroPayoffScope({
  effectiveDue,
  ready,
  scopeKey,
  children,
}: {
  effectiveDue: number;
  ready: boolean;
  scopeKey: string;
  children: (sheenToken: number) => React.ReactNode;
}) {
  const sheenToken = useZeroTransitionSheen(effectiveDue, ready, scopeKey);
  return <>{children(sheenToken)}</>;
}
