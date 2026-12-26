"use client";

import React from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Bot,
  Briefcase,
  CalendarDays,
  Plus,
  Sparkles,
  Star,
  Target,
} from "lucide-react";
import type { ArthaMood, ArthaPersona } from "@/lib/arthaMascotEngine";
import type { ArthaPoseContext } from "@/lib/arthaMascotPools";
import type { FavoriteCatalogItem, FavoriteId } from "@/lib/favorites";
import { ArthaMascot, type ArthaThoughtBubble } from "../ArthaMascot";
import { triggerHaptic, type FavoriteMetricRenderer } from "./homeConstants";

interface ArthaOrbitMenuStageProps {
  favoriteItems: FavoriteCatalogItem[];
  orbitalNodes: Array<{ item: FavoriteCatalogItem; xPct: number; yPct: number }>;
  overflowFavorites: FavoriteCatalogItem[];
  arthaMood: ArthaMood;
  arthaPersona: ArthaPersona;
  arthaPoseContext: ArthaPoseContext;
  pokeNonce: number;
  activeThought: ArthaThoughtBubble | null;
  sharedDockLayoutId: string | undefined;
  isSmViewport: boolean;
  prefersReducedMotion: boolean;
  onBotTap: () => void;
  onBubbleAction: (href: string) => void;
  onPokeReaction: () => void;
  onOpenCustomize: () => void;
  onBackToRoam: () => void;
  onOpenPresenter: () => void;
  onNavigate: (href: string) => void;
  renderFavoriteMetric: FavoriteMetricRenderer;
  renderFavoriteIcon: (id: FavoriteId) => React.ReactNode;
}

export function ArthaOrbitMenuStage({
  favoriteItems,
  orbitalNodes,
  overflowFavorites,
  arthaMood,
  arthaPersona,
  arthaPoseContext,
  pokeNonce,
  activeThought,
  sharedDockLayoutId,
  isSmViewport,
  prefersReducedMotion,
  onBotTap,
  onBubbleAction,
  onPokeReaction,
  onOpenCustomize,
  onBackToRoam,
  onOpenPresenter,
  onNavigate,
  renderFavoriteMetric,
  renderFavoriteIcon,
}: ArthaOrbitMenuStageProps) {
  return (
    <motion.div
      key="stage-menu"
      initial={{ opacity: 0, scale: 0.98 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.98 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
      className="relative space-y-3.5 py-1"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-emerald-400">
          <Sparkles className="h-3.5 w-3.5" />
          Radial Orbit Hub
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onOpenCustomize();
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-2.5 py-1.5 text-xs font-semibold text-amber-300"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Customize ★</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onBackToRoam();
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-300"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Patrol</span>
          </button>
        </div>
      </div>

      {favoriteItems.length === 0 ? (
        <div className="flex flex-col items-center text-center gap-3 py-2">
          <ArthaMascot
            mode="menu"
            mood={arthaMood}
            persona={arthaPersona}
            poseContext={arthaPoseContext}
            pokeNonce={pokeNonce}
            onTap={onBotTap}
            onBubbleAction={onBubbleAction}
            onBubblePoke={onPokeReaction}
            thoughtBubble={activeThought}
            bubblePlacement="inline"
            layoutId={sharedDockLayoutId}
            reducedMotion={prefersReducedMotion}
            size="md"
          />
          <div className="liquid-glass rounded-2xl p-4 w-full max-w-lg text-center space-y-3">
            <p className="text-xs text-zinc-400">
              No modules pinned yet. Jump straight into a core tool or tap{" "}
              <strong>Pick Favorites</strong> to customize your orbit.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-2">
              <Link
                href="/tools?tool=strategy-ledger"
                onClick={() => triggerHaptic(10)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
              >
                <Briefcase className="h-3.5 w-3.5" />
                <span>Strategy Ledger</span>
              </Link>
              <Link
                href="/tools?tool=daily-ledger"
                onClick={() => triggerHaptic(10)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
              >
                <CalendarDays className="h-3.5 w-3.5" />
                <span>Daily Ledger</span>
              </Link>
              <Link
                href="/tools?tool=goals"
                onClick={() => triggerHaptic(10)}
                className="min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-emerald-300 transition"
              >
                <Target className="h-3.5 w-3.5" />
                <span>Goals</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(10);
                  onOpenCustomize();
                }}
                className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/35 px-3.5 py-1.5 text-xs font-bold text-amber-300 transition"
              >
                <Star className="h-3.5 w-3.5" />
                <span>Pick Favorites</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Desktop & Tablet (sm+): Radial Orbital Ring Stage */}
          <div className="hidden sm:block relative h-[380px] md:h-[410px] w-full">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              <ellipse
                cx="50"
                cy="48"
                rx="34"
                ry="34"
                fill="none"
                stroke="rgba(16,185,129,0.16)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                strokeDasharray="4 4"
              />
              {orbitalNodes.map(({ item, xPct, yPct }) => (
                <line
                  key={`tether-${item.id}`}
                  x1="50"
                  y1="48"
                  x2={xPct}
                  y2={yPct}
                  stroke="rgba(16,185,129,0.28)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="4 3"
                />
              ))}
            </svg>

            <div className="absolute left-1/2 top-[48%] -translate-x-1/2 -translate-y-1/2 z-10 flex flex-col items-center text-center gap-1.5 w-[230px] md:w-[260px]">
              <ArthaMascot
                mode="menu"
                mood={arthaMood}
                persona={arthaPersona}
                poseContext={arthaPoseContext}
                pokeNonce={pokeNonce}
                onTap={onBotTap}
                onBubbleAction={onBubbleAction}
                onBubblePoke={onPokeReaction}
                thoughtBubble={activeThought}
                bubblePlacement="inline"
                layoutId={isSmViewport ? sharedDockLayoutId : undefined}
                reducedMotion={prefersReducedMotion}
                size="md"
              />
            </div>

            {orbitalNodes.map(({ item, xPct, yPct }) => {
              const metric = renderFavoriteMetric(item.id);
              return (
                <motion.button
                  key={item.id}
                  type="button"
                  initial={prefersReducedMotion ? undefined : { opacity: 0, scale: 0.88 }}
                  animate={prefersReducedMotion ? undefined : { opacity: 1, scale: 1 }}
                  transition={{ type: "spring", stiffness: 260, damping: 22 }}
                  style={{ left: `${xPct}%`, top: `${yPct}%` }}
                  onClick={() => {
                    triggerHaptic(10);
                    onNavigate(item.href);
                  }}
                  className="cursor-pointer absolute -translate-x-1/2 -translate-y-1/2 z-20 w-[176px] md:w-[205px] min-h-[44px] liquid-glass rounded-2xl px-3 py-2.5 flex items-center justify-between gap-2 text-left hover:border-emerald-500/45 transition active:scale-[0.97]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="h-8 w-8 rounded-xl bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                      {renderFavoriteIcon(item.id)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">
                        {item.label}
                      </div>
                      <div
                        className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}
                      >
                        {metric.primary}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500 shrink-0" />
                </motion.button>
              );
            })}
          </div>

          {overflowFavorites.length > 0 && (
            <div className="hidden sm:grid sm:grid-cols-3 gap-2 pt-1">
              {overflowFavorites.map((item) => {
                const metric = renderFavoriteMetric(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onNavigate(item.href);
                    }}
                    className="cursor-pointer liquid-glass rounded-2xl px-3 py-2 min-h-[44px] flex items-center justify-between gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      {renderFavoriteIcon(item.id)}
                      <span className="text-[11px] font-bold text-white truncate">
                        {item.label}
                      </span>
                    </div>
                    <span
                      className={`text-[11px] font-bold font-mono tabular-nums shrink-0 ${metric.tone}`}
                    >
                      {metric.primary}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Mobile (< 640px): Compact 2x2 Orbital Satellite Pods Framing the Bot */}
          <div className="sm:hidden relative space-y-2.5">
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 w-full h-full opacity-75"
            >
              {favoriteItems[0] && (
                <line
                  x1="50"
                  y1="50"
                  x2="25"
                  y2="18"
                  stroke="rgba(16,185,129,0.28)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="4 3"
                />
              )}
              {favoriteItems[1] && (
                <line
                  x1="50"
                  y1="50"
                  x2="75"
                  y2="18"
                  stroke="rgba(16,185,129,0.28)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="4 3"
                />
              )}
              {favoriteItems[2] && (
                <line
                  x1="50"
                  y1="50"
                  x2="25"
                  y2="82"
                  stroke="rgba(16,185,129,0.28)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="4 3"
                />
              )}
              {favoriteItems[3] && (
                <line
                  x1="50"
                  y1="50"
                  x2="75"
                  y2="82"
                  stroke="rgba(16,185,129,0.28)"
                  strokeWidth="1.25"
                  vectorEffect="non-scaling-stroke"
                  strokeDasharray="4 3"
                />
              )}
            </svg>

            <div className="relative z-10 grid grid-cols-2 gap-2">
              {favoriteItems.slice(0, 2).map((item) => {
                const metric = renderFavoriteMetric(item.id);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onNavigate(item.href);
                    }}
                    className="cursor-pointer liquid-glass rounded-2xl px-2.5 py-2 min-h-[44px] flex items-center gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.97]"
                  >
                    <span className="h-7 w-7 rounded-lg bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                      {renderFavoriteIcon(item.id)}
                    </span>
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">
                        {item.label}
                      </div>
                      <div
                        className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}
                      >
                        {metric.primary}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="relative z-10 flex flex-col items-center text-center gap-1.5 py-0.5">
              <ArthaMascot
                mode="menu"
                mood={arthaMood}
                persona={arthaPersona}
                poseContext={arthaPoseContext}
                pokeNonce={pokeNonce}
                onTap={onBotTap}
                onBubbleAction={onBubbleAction}
                onBubblePoke={onPokeReaction}
                thoughtBubble={activeThought}
                bubblePlacement="inline"
                layoutId={!isSmViewport ? sharedDockLayoutId : undefined}
                reducedMotion={prefersReducedMotion}
                size="md"
              />
            </div>

            {favoriteItems.length > 2 && (
              <div className="relative z-10 grid grid-cols-2 gap-2">
                {favoriteItems.slice(2).map((item) => {
                  const metric = renderFavoriteMetric(item.id);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        triggerHaptic(10);
                        onNavigate(item.href);
                      }}
                      className="cursor-pointer liquid-glass rounded-2xl px-2.5 py-2 min-h-[44px] flex items-center gap-2 text-left hover:border-emerald-500/40 transition active:scale-[0.97]"
                    >
                      <span className="h-7 w-7 rounded-lg bg-[#0D0D0F] border border-white/10 flex items-center justify-center shrink-0">
                        {renderFavoriteIcon(item.id)}
                      </span>
                      <div className="min-w-0">
                        <div className="text-[11px] font-bold text-white truncate">
                          {item.label}
                        </div>
                        <div
                          className={`text-[11px] font-bold font-mono tabular-nums truncate ${metric.tone}`}
                        >
                          {metric.primary}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </>
      )}

      <div className="flex justify-center pt-1">
        <button
          type="button"
          onClick={onOpenPresenter}
          className="cursor-pointer w-full sm:w-auto sm:min-w-[300px] min-h-[46px] rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black font-bold text-xs sm:text-sm px-6 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/20 transition active:scale-[0.99]"
        >
          <Bot className="h-4 w-4" />
          <span>Ask Artha AI (Stage Presenter)</span>
          <ArrowRight className="h-4 w-4" />
        </button>
      </div>
    </motion.div>
  );
}
