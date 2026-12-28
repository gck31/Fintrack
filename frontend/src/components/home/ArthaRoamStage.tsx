"use client";

import React from "react";
import { motion } from "framer-motion";
import { Search, Sparkles, Star } from "lucide-react";
import type { ArthaMood, ArthaPersona } from "@/lib/arthaMascotEngine";
import type { ArthaPoseContext } from "@/lib/arthaMascotPools";
import {
  ArthaMascot,
  ArthaThoughtCard,
  type ArthaThoughtBubble,
} from "../ArthaMascot";
import { PondRipple } from "../PondRipple";
import { triggerHaptic } from "./homeConstants";

interface ArthaRoamStageProps {
  activeThought: ArthaThoughtBubble | null;
  onBubbleAction: (href: string) => void;
  onPokeReaction: () => void;
  botTargetX: number;
  botTargetY: number;
  arthaMood: ArthaMood;
  arthaPersona: ArthaPersona;
  roamPoseContext: ArthaPoseContext;
  patrolIdx: number;
  pokeNonce: number;
  lookX: number;
  lookY: number;
  onBotTap: () => void;
  sharedDockLayoutId: string | undefined;
  prefersReducedMotion: boolean;
  onOpenSearch: () => void;
  onOpenMenu: () => void;
  onOpenPresenter: () => void;
}

export function ArthaRoamStage({
  activeThought,
  onBubbleAction,
  onPokeReaction,
  botTargetX,
  botTargetY,
  arthaMood,
  arthaPersona,
  roamPoseContext,
  patrolIdx,
  pokeNonce,
  lookX,
  lookY,
  onBotTap,
  sharedDockLayoutId,
  prefersReducedMotion,
  onOpenSearch,
  onOpenMenu,
  onOpenPresenter,
}: ArthaRoamStageProps) {
  return (
    <motion.div
      key="stage-roam"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.16 }}
      className="relative min-h-[310px] sm:min-h-[340px] flex flex-col items-center justify-between gap-4 pt-1 pb-1"
    >
      {/* Focal Group 1: Stage-anchored Thought Card + Patrolling Artha Companion */}
      {activeThought && (
        <div className="relative z-20 w-full max-w-full px-1">
          <ArthaThoughtCard
            thoughtBubble={activeThought}
            onAction={onBubbleAction}
            onPoke={onPokeReaction}
            reducedMotion={prefersReducedMotion}
          />
        </div>
      )}

      <div className="flex-1 min-h-[168px] flex items-center justify-center w-full">
        <motion.div
          animate={{ x: botTargetX, y: botTargetY }}
          transition={
            prefersReducedMotion
              ? { duration: 0 }
              : { type: "spring", stiffness: 58, damping: 16 }
          }
        >
          <ArthaMascot
            mode="roam"
            mood={arthaMood}
            persona={arthaPersona}
            poseContext={roamPoseContext}
            patrolTick={patrolIdx}
            pokeNonce={pokeNonce}
            lookX={lookX}
            lookY={lookY}
            onTap={onBotTap}
            bubblePlacement="none"
            layoutId={sharedDockLayoutId}
            reducedMotion={prefersReducedMotion}
            size="lg"
          />
        </motion.div>
      </div>

      {/* Focal Group 2: Calm Primary Focus Block (Quick Search trigger + 2-button CTA row) */}
      <div className="relative z-10 w-full max-w-md mx-auto space-y-2.5 pt-2 border-t border-white/[0.06]">
        <button
          type="button"
          onClick={() => {
            triggerHaptic(10);
            onOpenSearch();
          }}
          aria-label="Quick Search"
          className="relative overflow-hidden cursor-pointer w-full min-h-[42px] inline-flex items-center justify-between gap-2 rounded-2xl bg-[#0D0D0F]/80 hover:bg-white/[0.07] border border-white/10 px-3.5 py-2 text-xs font-medium text-zinc-400 transition active:scale-[0.99]"
        >
          <PondRipple tone="emerald" hapticMs={false} />
          <span className="relative z-10 flex items-center gap-2 min-w-0">
            <Search className="h-4 w-4 text-emerald-400 shrink-0" />
            <span className="truncate">Search tickers, cards, bills...</span>
          </span>
          <kbd className="relative z-10 hidden sm:inline-block rounded bg-white/[0.07] px-1.5 py-0.5 text-[10px] font-mono text-zinc-400 shrink-0">
            ⌘K
          </kbd>
        </button>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onOpenMenu();
            }}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-2 text-xs font-semibold text-amber-300 transition active:scale-95"
          >
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400 shrink-0" />
            <span className="truncate">Favorites</span>
          </button>
          <button
            type="button"
            onClick={onOpenPresenter}
            className="cursor-pointer min-h-[44px] inline-flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-3 py-2 text-xs font-bold text-emerald-300 transition active:scale-95"
          >
            <Sparkles className="h-3.5 w-3.5 shrink-0" />
            <span className="truncate">Ask Artha AI</span>
          </button>
        </div>
      </div>
    </motion.div>
  );
}
