"use client";

import React from "react";
import { AnimatePresence, Reorder, motion, type PanInfo } from "framer-motion";
import {
  ChevronDown,
  ChevronUp,
  CreditCard,
  Layers,
  Lock,
  Plus,
  RefreshCw,
  Shield,
} from "lucide-react";
import type { CreditCardRecord } from "@/lib/db";
import { SkeletonBlock } from "../FinTrackSkeleton";
import { StackCardReorderItem } from "./StackCardReorderItem";
import { Stage2CardSurface } from "./Stage2CardSurface";
import { triggerHaptic } from "./cardHelpers";

interface MobileRoyalVaultProps {
  vaultLoaded: boolean;
  cards: CreditCardRecord[];
  dueDrafts: Record<string, string>;
  mobileStage: 0 | 1 | 2 | 3;
  isUnsealing: boolean;
  isSealing: boolean;
  swipeDir: 1 | -1;
  safeStackIndex: number;
  activeCard: CreditCardRecord | null;
  activeCardEffectiveDue: number;
  activeCardUtilPct: number;
  activeCardClearSheenToken: number;
  prefersReducedMotion: boolean;
  refreshingIntel: boolean;
  reorderingCardId: string | null;
  stage1TouchRef: React.MutableRefObject<{ startX: number; startY: number; atTop: boolean }>;
  onOpenEnvelope: () => void;
  onCloseEnvelope: () => void;
  onRefreshIntel: () => void;
  onOpenAddCard: () => void;
  onStackReorder: (nextOrder: CreditCardRecord[]) => void;
  onStackReorderEnd: () => void;
  onStartReorder: (id: string) => void;
  onStage1BorderTap: () => void;
  onOpenCardStage2: (idx: number) => void;
  onExitStage2: () => void;
  onOpenDetailsStage3: () => void;
  onStage2DragEnd: (e: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => void;
  onMarkPaid: (card: CreditCardRecord) => void;
}

export function MobileRoyalVault({
  vaultLoaded,
  cards,
  dueDrafts,
  mobileStage,
  isUnsealing,
  isSealing,
  swipeDir,
  safeStackIndex,
  activeCard,
  activeCardEffectiveDue,
  activeCardUtilPct,
  activeCardClearSheenToken,
  prefersReducedMotion,
  refreshingIntel,
  reorderingCardId,
  stage1TouchRef,
  onOpenEnvelope,
  onCloseEnvelope,
  onRefreshIntel,
  onOpenAddCard,
  onStackReorder,
  onStackReorderEnd,
  onStartReorder,
  onStage1BorderTap,
  onOpenCardStage2,
  onExitStage2,
  onOpenDetailsStage3,
  onStage2DragEnd,
  onMarkPaid,
}: MobileRoyalVaultProps) {
  return (
    <div className="lg:hidden space-y-4">
      {!vaultLoaded ? (
        <div className="obsidian-card rounded-3xl p-6 min-h-[280px] flex flex-col justify-between" aria-busy="true">
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-6 w-28 rounded-full" />
            <SkeletonBlock className="h-6 w-14 rounded-full" />
          </div>
          <div className="space-y-2.5">
            <SkeletonBlock className="h-7 w-44 rounded-lg" />
            <SkeletonBlock className="h-4 w-56 max-w-full rounded" />
          </div>
          <div className="flex items-center justify-between">
            <SkeletonBlock className="h-4 w-24 rounded" />
            <SkeletonBlock className="h-9 w-24 rounded-xl" />
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          {/* STAGE 0: Royal Sealed Envelope Entry */}
          {mobileStage === 0 && (
            <motion.div
              key="vault-stage-0"
              initial={{ opacity: 0, y: 14, scale: 0.97 }}
              animate={{
                opacity: isUnsealing ? 0 : 1,
                y: isUnsealing ? -18 : 0,
                scale: isUnsealing ? 1.05 : 1,
              }}
              exit={{ opacity: 0, scale: 1.04, y: -12 }}
              transition={{ duration: 0.32, ease: "easeOut" }}
            >
              <button
                type="button"
                onClick={onOpenEnvelope}
                aria-label={`Open Royal Cards Vault (${cards.length} cards)`}
                className="keep-dark-card w-full text-left relative rounded-3xl overflow-hidden border border-amber-500/35 bg-gradient-to-br from-[#1b1812] via-[#131318] to-[#0b0b0e] shadow-[0_24px_60px_rgba(0,0,0,0.65)] min-h-[280px] flex flex-col justify-between p-6 group active:scale-[0.99] transition-transform"
              >
                {/* Gold Inner Filigree Frame */}
                <div className="pointer-events-none absolute inset-3 rounded-2xl border border-amber-400/20" />

                {/* Animated Top Envelope Flap */}
                <motion.div
                  animate={{ rotateX: isUnsealing ? -165 : 0 }}
                  transition={{ duration: 0.34, ease: "easeInOut" }}
                  style={{ transformOrigin: "top center", perspective: 900 }}
                  className="pointer-events-none absolute inset-x-0 top-0 h-36 overflow-hidden"
                >
                  <svg
                    viewBox="0 0 400 140"
                    preserveAspectRatio="none"
                    className="w-full h-full"
                  >
                    <defs>
                      <linearGradient id="royalFlapGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#262015" />
                        <stop offset="55%" stopColor="#17161c" />
                        <stop offset="100%" stopColor="#0f0f13" />
                      </linearGradient>
                    </defs>
                    <polygon
                      points="0,0 400,0 200,126"
                      fill="url(#royalFlapGrad)"
                      stroke="rgba(245, 158, 11, 0.38)"
                      strokeWidth="1.5"
                    />
                  </svg>
                </motion.div>

                {/* Top Corner Vault Label */}
                <div className="relative z-10 flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-500/15 border border-amber-500/30 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-amber-300">
                    <Lock className="h-3 w-3" />
                    Royal Vault
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                    {cards.length} Lines
                  </span>
                </div>

                {/* Center Embossed Wax Seal / Crest Badge */}
                <div className="relative z-10 my-6 flex flex-col items-center justify-center text-center">
                  <motion.div
                    animate={
                      isUnsealing
                        ? { scale: 1.2, opacity: 0 }
                        : { scale: [1, 1.03, 1], opacity: 1 }
                    }
                    transition={
                      isUnsealing
                        ? { duration: 0.25 }
                        : { duration: 3.2, repeat: Infinity, ease: "easeInOut" }
                    }
                    className="h-20 w-20 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-amber-800 p-[2px] shadow-[0_0_32px_rgba(245,158,11,0.35)]"
                  >
                    <div className="h-full w-full rounded-full bg-gradient-to-br from-[#231d12] to-[#111115] flex flex-col items-center justify-center border border-amber-200/20">
                      <Shield className="h-6 w-6 text-amber-300" />
                      <span className="text-[10px] font-bold uppercase tracking-widest text-amber-200 mt-1">
                        Sealed
                      </span>
                    </div>
                  </motion.div>

                  <div className="mt-4 inline-flex items-center gap-2 rounded-full bg-black/45 border border-amber-500/30 px-4 py-1.5 text-xs font-bold text-amber-200 shadow-lg">
                    <span>{cards.length} Cards · Vault</span>
                  </div>
                </div>

                {/* Single Bottom Unseal Hint */}
                <div className="relative z-10 flex items-center justify-center gap-1.5 text-[11px] font-medium text-zinc-400">
                  <ChevronUp className="h-3.5 w-3.5 text-amber-400 animate-bounce" />
                  <span>Tap to unseal vault</span>
                </div>
              </button>
            </motion.div>
          )}

          {/* STAGE 1: Inside the Vault — Card Stack + Add Card */}
          {mobileStage === 1 && (
            <motion.div
              key="vault-stage-1"
              initial={{ opacity: 0, y: 24, scale: 0.96 }}
              animate={{
                opacity: isSealing ? 0 : 1,
                y: isSealing ? 28 : 0,
                scale: isSealing ? 0.95 : 1,
              }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 320, damping: 28 }}
              onTouchStart={(e) => {
                if (reorderingCardId || e.touches.length !== 1) return;
                const t = e.touches[0];
                stage1TouchRef.current = {
                  startX: t.clientX,
                  startY: t.clientY,
                  atTop: typeof window !== "undefined" ? window.scrollY <= 4 : true,
                };
              }}
              onTouchEnd={(e) => {
                if (reorderingCardId || !stage1TouchRef.current.atTop) return;
                if (typeof window !== "undefined" && window.scrollY > 4) return;
                const t = e.changedTouches[0];
                if (!t) return;
                const deltaY = t.clientY - stage1TouchRef.current.startY;
                const deltaX = Math.abs(t.clientX - stage1TouchRef.current.startX);
                if (deltaY > 70 && deltaY > deltaX * 1.3) {
                  onCloseEnvelope();
                }
              }}
              className="space-y-3.5"
            >
              {/* Stage 1 Action Bar */}
              <div
                onClick={onStage1BorderTap}
                className="flex items-center justify-between gap-2 px-1"
              >
                <span className="text-xs font-bold uppercase tracking-wider text-amber-400">
                  Vault Open · {cards.length} Cards
                </span>

                <div
                  className="flex items-center gap-2 shrink-0"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    onClick={onRefreshIntel}
                    disabled={refreshingIntel}
                    aria-label="Refresh card intelligence"
                    title="Refresh Intel"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.09] text-emerald-400 active:scale-95 transition disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`h-4 w-4 ${refreshingIntel ? "animate-spin" : ""}`}
                    />
                  </button>

                  <button
                    type="button"
                    onClick={onOpenAddCard}
                    aria-label="Add credit card"
                    title="Add Card"
                    className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black transition active:scale-95 shadow-lg shadow-emerald-500/20"
                  >
                    <Plus className="h-4 w-4 stroke-[2.5]" />
                  </button>
                </div>
              </div>

              {/* Tactile Stacked Metallic Card Deck (Hold & Drag Reorderable) */}
              {cards.length === 0 ? (
                <div
                  onClick={onStage1BorderTap}
                  className="obsidian-card rounded-2xl p-8 text-center space-y-3"
                >
                  <CreditCard className="h-8 w-8 text-zinc-500 mx-auto" />
                  <p className="text-sm text-zinc-400">No credit cards in your vault yet.</p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenAddCard();
                    }}
                    className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 text-black font-bold text-xs px-4 py-2"
                  >
                    <Plus className="h-4 w-4" /> Add First Card
                  </button>
                </div>
              ) : (
                <div
                  onClick={onStage1BorderTap}
                  className="obsidian-card rounded-3xl p-3 sm:p-4 space-y-3"
                >
                  <div className="flex items-center gap-1.5 text-[11px] text-zinc-400 px-1">
                    <Layers className="h-3.5 w-3.5 text-amber-400 shrink-0" />
                    <span>Tap card · Drag ⠿ to reorder · Pull ↓ to seal</span>
                  </div>

                  <Reorder.Group
                    as="div"
                    axis="y"
                    values={cards}
                    onReorder={onStackReorder}
                    className="pt-1 pb-2"
                  >
                    {cards.map((card, idx) => {
                      const draftVal = parseFloat(dueDrafts[card.id] ?? String(card.amount_due));
                      const effDue = Number.isNaN(draftVal) ? card.amount_due : draftVal;
                      return (
                        <StackCardReorderItem
                          key={card.id}
                          card={card}
                          index={idx}
                          total={cards.length}
                          effectiveDue={effDue}
                          isPaid={Boolean(card.payment_status)}
                          isSelected={idx === safeStackIndex}
                          isReordering={reorderingCardId === card.id}
                          onStartReorder={onStartReorder}
                          onEndReorder={onStackReorderEnd}
                          onOpenCard={onOpenCardStage2}
                          onMarkPaid={onMarkPaid}
                        />
                      );
                    })}
                  </Reorder.Group>
                </div>
              )}
            </motion.div>
          )}

          {/* STAGE 2: Focused Literal Card UI & 4-Way Gesture Controls */}
          {mobileStage === 2 && activeCard && (
            <motion.div
              key="vault-stage-2"
              data-no-tab-swipe="true"
              initial={{ opacity: 0, scale: 0.95, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 16 }}
              transition={{ type: "spring", stiffness: 340, damping: 28 }}
              className="space-y-4"
            >
              {/* Deck Navigation Header */}
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onExitStage2();
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-2 text-xs font-semibold text-zinc-300 active:scale-95"
                >
                  <ChevronDown className="h-3.5 w-3.5" />
                  <span>Stack</span>
                </button>

                <div className="flex items-center gap-2.5">
                  {cards.length > 1 && (
                    <div className="flex items-center gap-1" aria-hidden="true">
                      {cards.map((c, idx) => (
                        <span
                          key={c.id}
                          className={`h-1.5 rounded-full transition-all ${
                            idx === safeStackIndex
                              ? "w-4 bg-emerald-400"
                              : "w-1.5 bg-white/20"
                          }`}
                        />
                      ))}
                    </div>
                  )}
                  <span className="text-xs font-mono font-semibold tabular-nums text-zinc-400">
                    {safeStackIndex + 1} / {cards.length}
                  </span>
                </div>
              </div>

              {/* 4-Way Draggable Literal Credit Card */}
              <div className="relative overflow-hidden rounded-3xl py-2">
                <AnimatePresence mode="popLayout" custom={swipeDir}>
                  <motion.div
                    key={activeCard.id}
                    custom={swipeDir}
                    initial={{ opacity: 0, x: swipeDir * 64, scale: 0.96 }}
                    animate={{ opacity: 1, x: 0, scale: 1 }}
                    exit={{ opacity: 0, x: swipeDir * -64, scale: 0.96 }}
                    transition={{ type: "spring", stiffness: 360, damping: 30 }}
                  >
                    <Stage2CardSurface
                      card={activeCard}
                      effectiveDue={activeCardEffectiveDue}
                      utilPct={activeCardUtilPct}
                      vaultLoaded={vaultLoaded}
                      clearSheenToken={activeCardClearSheenToken}
                      prefersReducedMotion={prefersReducedMotion}
                      dueDraftValue={dueDrafts[activeCard.id] ?? String(activeCard.amount_due)}
                      onDragEnd={onStage2DragEnd}
                      onMarkPaid={onMarkPaid}
                    />
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Single Minimal Directional Edge Cue + Details Button */}
              <div className="flex items-center justify-between px-2">
                <span className="text-[11px] text-zinc-400">
                  ‹ Swipe › · ↑ Details · ↓ Exit
                </span>
                <button
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    onOpenDetailsStage3();
                  }}
                  className="min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.05] border border-white/[0.09] px-3 py-1.5 text-xs font-semibold text-emerald-400 active:scale-95"
                >
                  <ChevronUp className="h-3.5 w-3.5" />
                  <span>Details</span>
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}
    </div>
  );
}
