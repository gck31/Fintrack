"use client";

import React from "react";
import { motion, useDragControls, useMotionValue, useTransform, type PanInfo } from "framer-motion";
import { CheckCircle2 } from "lucide-react";
import type { CreditCardRecord } from "@/lib/db";
import { formatINR, ordinalDay } from "@/lib/format";
import { OdometerNumber } from "../OdometerNumber";
import { CardClearedShimmer, CardUtilizationBar, ClearedSealBadge } from "./CardBadges";
import { cardGradient } from "./cardHelpers";

interface Stage2CardSurfaceProps {
  card: CreditCardRecord;
  effectiveDue: number;
  utilPct: number;
  vaultLoaded: boolean;
  clearSheenToken: number;
  prefersReducedMotion: boolean;
  dueDraftValue: string;
  onDragEnd: (e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
}

export function Stage2CardSurface({
  card,
  effectiveDue,
  utilPct,
  vaultLoaded,
  clearSheenToken,
  prefersReducedMotion,
  dueDraftValue,
  onDragEnd,
  onMarkPaid,
}: Stage2CardSurfaceProps) {
  const dragControls = useDragControls();
  const stage2DragX = useMotionValue(0);
  const stage2SheenX = useTransform(stage2DragX, [-160, 0, 160], ["-55%", "-12%", "35%"]);
  const stage2SheenOpacity = useTransform(
    stage2DragX,
    [-160, -28, 0, 28, 160],
    [0.55, 0.24, 0.18, 0.24, 0.55]
  );
  const isPaidZero =
    Boolean(card.payment_status) && (parseFloat(dueDraftValue) || 0) === 0;

  return (
    <motion.div
      drag
      dragListener={false}
      dragControls={dragControls}
      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
      dragElastic={0.45}
      dragSnapToOrigin
      style={{ x: stage2DragX }}
      onPointerDown={(e) => {
        const target = e.target as HTMLElement | null;
        if (
          target?.closest(
            "button, a, input, select, textarea, [data-no-card-drag='true']"
          )
        ) {
          return;
        }
        dragControls.start(e);
      }}
      onDragEnd={onDragEnd}
      whileDrag={{ scale: 0.985 }}
      className={`keep-dark-card card-specular-rim touch-none select-none cursor-grab active:cursor-grabbing rounded-3xl border p-6 bg-gradient-to-br ${cardGradient(
        card
      )} shadow-[0_22px_50px_rgba(0,0,0,0.65)] min-h-[236px] flex flex-col justify-between relative overflow-hidden`}
    >
      {/* Drag-reactive GPU-only metallic sheen (zero React re-renders during drag) */}
      {!prefersReducedMotion && (
        <motion.div
          aria-hidden="true"
          data-card-glint="true"
          style={{ x: stage2SheenX, opacity: stage2SheenOpacity }}
          className="pointer-events-none absolute -inset-y-8 left-[-40%] w-[180%] will-change-transform"
        >
          <div
            className="h-full w-full"
            style={{
              background:
                "linear-gradient(115deg, transparent 22%, rgba(255,255,255,0.08) 40%, rgba(255,255,255,0.42) 50%, rgba(255,255,255,0.08) 60%, transparent 78%)",
            }}
          />
        </motion.div>
      )}

      {/* One-shot diagonal emerald shimmer sweep on > 0 -> 0 clear */}
      <CardClearedShimmer
        sheenToken={clearSheenToken}
        reducedMotion={prefersReducedMotion}
        roundedClass="rounded-3xl"
      />

      {/* Top Row: EMV Chip + Network & Type */}
      <div className="relative z-10 flex items-center justify-between gap-2">
        <div className="h-8 w-11 rounded-md bg-gradient-to-br from-amber-200/80 via-amber-400/70 to-amber-600/80 border border-amber-100/30 shadow-inner" />
        <div className="flex items-center gap-1.5">
          <span className="rounded-md bg-black/35 border border-white/15 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-white">
            {card.network || "CARD"}
          </span>
          <span className="rounded-md bg-amber-500/15 border border-amber-500/30 px-2 py-1 text-[10px] font-semibold text-amber-300">
            {card.type}
          </span>
        </div>
      </div>

      {/* Center: Card Name & Current Due */}
      <div className="relative z-10 my-4 space-y-2">
        <h2 className="text-xl font-bold tracking-tight text-white truncate">
          {card.card}
        </h2>
        <div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] uppercase tracking-widest text-zinc-400 block">
              Current Due
            </span>
            <ClearedSealBadge
              effectiveDue={effectiveDue}
              sheenToken={clearSheenToken}
              reducedMotion={prefersReducedMotion}
            />
          </div>
          <OdometerNumber
            value={effectiveDue}
            format={(n) => formatINR(n)}
            formatDelta={(abs) => formatINR(abs)}
            ready={vaultLoaded}
            scopeKey={card.id}
            showDelta
            deltaPolarity="debt"
            hapticOnChange
            className="text-3xl font-bold text-white"
          />
          <div className="mt-2.5 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-300">
              <span>Utilization</span>
              <span>
                {effectiveDue === 0
                  ? "₹0 due · Cleared"
                  : `${utilPct.toFixed(1)}%`}
              </span>
            </div>
            <CardUtilizationBar
              effectiveDue={effectiveDue}
              utilPct={utilPct}
              ready={vaultLoaded}
              scopeKey={card.id}
              className="h-1.5 w-full rounded-full bg-black/45"
            />
          </div>
        </div>
      </div>

      {/* Bottom Row: Statement / Due Dates + 1-Tap Mark Paid */}
      <div className="relative z-10 flex items-center justify-between gap-2 pt-3 border-t border-white/[0.1]">
        <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-zinc-300">
          <span>Stmt {ordinalDay(card.statement_gen)}</span>
          <span className="text-zinc-600">·</span>
          <span>Due {ordinalDay(card.bill_due)}</span>
        </div>

        <button
          type="button"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            onMarkPaid(card);
          }}
          className={`min-h-[44px] inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition active:scale-95 ${
            isPaidZero
              ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
              : "bg-amber-500 hover:bg-amber-400 border-amber-300/60 text-black shadow-lg shadow-amber-500/20"
          }`}
        >
          <CheckCircle2 className="h-3.5 w-3.5" />
          {isPaidZero
            ? `Paid${card.payment_date ? ` · ${card.payment_date}` : ""}`
            : "Mark Paid"}
        </button>
      </div>
    </motion.div>
  );
}
