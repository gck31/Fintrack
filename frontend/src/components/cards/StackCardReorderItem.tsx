"use client";

import React from "react";
import { Reorder, useDragControls } from "framer-motion";
import { ChevronRight, GripVertical } from "lucide-react";
import type { CreditCardRecord } from "@/lib/db";
import { formatINR, ordinalDay } from "@/lib/format";
import { cardGradient, triggerHaptic } from "./cardHelpers";

interface StackCardReorderItemProps {
  card: CreditCardRecord;
  index: number;
  total: number;
  effectiveDue: number;
  isPaid: boolean;
  isSelected: boolean;
  isReordering: boolean;
  onStartReorder: (id: string) => void;
  onEndReorder: () => void;
  onOpenCard: (index: number) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
}

export function StackCardReorderItem({
  card,
  index,
  total,
  effectiveDue,
  isPaid,
  isSelected,
  isReordering,
  onStartReorder,
  onEndReorder,
  onOpenCard,
  onMarkPaid,
}: StackCardReorderItemProps) {
  const dragControls = useDragControls();
  const isFront = index === total - 1;
  const showInlinePay = effectiveDue > 0 && !isPaid;

  return (
    <Reorder.Item
      as="div"
      value={card}
      dragListener={false}
      dragControls={dragControls}
      onDragEnd={onEndReorder}
      whileDrag={{ scale: 1.03, zIndex: 99 }}
      style={{ zIndex: isReordering ? 99 : index + 1 }}
      onClick={(e) => {
        e.stopPropagation();
        if (isReordering) return;
        onOpenCard(index);
      }}
      className={`keep-dark-card relative w-full text-left rounded-2xl border p-3 sm:p-4 bg-gradient-to-br ${cardGradient(
        card
      )} shadow-[0_-6px_20px_rgba(0,0,0,0.55)] cursor-pointer select-none min-h-[120px] transition-shadow ${
        index > 0 ? "-mt-14" : ""
      } ${
        isReordering
          ? "ring-2 ring-emerald-400/80 shadow-2xl touch-none"
          : isSelected
          ? "ring-1 ring-amber-400/50"
          : ""
      }`}
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0 flex-1">
          <button
            type="button"
            aria-label={`Reorder ${card.card}`}
            onPointerDown={(e) => {
              e.stopPropagation();
              triggerHaptic(14);
              onStartReorder(card.id);
              dragControls.start(e);
            }}
            onClick={(e) => e.stopPropagation()}
            className="touch-none min-h-[44px] min-w-[44px] -ml-1.5 inline-flex items-center justify-center rounded-xl text-zinc-400 hover:text-white hover:bg-white/[0.06] cursor-grab active:cursor-grabbing shrink-0"
          >
            <GripVertical className="h-4 w-4" />
          </button>
          <span
            className={`rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-zinc-200 shrink-0 ${
              showInlinePay ? "hidden min-[400px]:inline-block" : ""
            }`}
          >
            {card.network || "CARD"}
          </span>
          <span className="text-sm font-bold text-white truncate">{card.card}</span>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <span className="text-sm font-bold font-mono tabular-nums text-white shrink-0">
            {formatINR(effectiveDue)}
          </span>
          {showInlinePay && (
            <button
              type="button"
              onPointerDown={(e) => e.stopPropagation()}
              onClick={(e) => {
                e.stopPropagation();
                onMarkPaid(card);
              }}
              aria-label={`Pay ${card.card}`}
              className="min-h-[40px] px-3 inline-flex items-center justify-center rounded-xl bg-amber-500 hover:bg-amber-400 border border-amber-300/60 text-xs font-bold text-black shadow-md shadow-amber-500/20 active:scale-95 transition shrink-0"
            >
              Pay
            </button>
          )}
        </div>
      </div>

      {isFront && (
        <div className="mt-6 flex items-end justify-between gap-2 text-[11px] text-zinc-300">
          <span className="inline-flex items-center gap-1 text-zinc-400 truncate">
            Stmt {ordinalDay(card.statement_gen)} · Due {ordinalDay(card.bill_due)}
          </span>
          <span className="inline-flex items-center gap-1 font-semibold text-emerald-300 shrink-0">
            Tap to open <ChevronRight className="h-3.5 w-3.5" />
          </span>
        </div>
      )}
    </Reorder.Item>
  );
}
