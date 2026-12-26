"use client";

import React from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  History,
  MessageSquare,
  RotateCcw,
  Send,
  Settings,
  Star,
  Trash2,
  X,
} from "lucide-react";
import type { AiChatTurn } from "@/lib/aiAdvisor";
import type { ArthaMood, ArthaPersona } from "@/lib/arthaMascotEngine";
import type { ArthaPoseContext } from "@/lib/arthaMascotPools";
import { AiBriefingRenderer } from "../AiBriefingRenderer";
import { ArthaMascot } from "../ArthaMascot";
import { SUGGESTED_AI_PROMPTS, triggerHaptic } from "./homeConstants";

interface ArthaPresenterPanelProps {
  arthaMood: ArthaMood;
  arthaPersona: ArthaPersona;
  arthaPoseContext: ArthaPoseContext;
  sharedDockLayoutId: string | undefined;
  prefersReducedMotion: boolean;
  activeMonth: string;
  aiHistory: AiChatTurn[];
  aiApiKey: string;
  aiModel: string;
  aiQuery: string;
  aiLoading: boolean;
  aiElapsedSeconds: number;
  aiSpeaking: boolean;
  aiError: string | null;
  lastPrompt: string | null;
  transcriptOpen: boolean;
  copiedBriefing: boolean;
  latestAssistantTurn: AiChatTurn | null;
  latestUserTurn: AiChatTurn | null;
  briefingContextStatus: {
    isActive: boolean;
    domains: string[];
    deepDomains: string[];
  };
  aiInputRef: React.RefObject<HTMLInputElement | null>;
  onBotTap: () => void;
  onBackToRoam: () => void;
  onOpenMenu: () => void;
  onToggleTranscript: () => void;
  onCloseTranscript: () => void;
  onClearHistory: () => void;
  onCopyBriefing: () => void;
  onAskAi: (promptOverride?: string) => void;
  onCancelAi: () => void;
  onChangeQuery: (next: string) => void;
}

export function ArthaPresenterPanel({
  arthaMood,
  arthaPersona,
  arthaPoseContext,
  sharedDockLayoutId,
  prefersReducedMotion,
  activeMonth,
  aiHistory,
  aiApiKey,
  aiModel,
  aiQuery,
  aiLoading,
  aiElapsedSeconds,
  aiSpeaking,
  aiError,
  lastPrompt,
  transcriptOpen,
  copiedBriefing,
  latestAssistantTurn,
  latestUserTurn,
  briefingContextStatus,
  aiInputRef,
  onBotTap,
  onBackToRoam,
  onOpenMenu,
  onToggleTranscript,
  onCloseTranscript,
  onClearHistory,
  onCopyBriefing,
  onAskAi,
  onCancelAi,
  onChangeQuery,
}: ArthaPresenterPanelProps) {
  return (
    <motion.div
      key="stage-presenter"
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: 10 }}
      transition={{ duration: prefersReducedMotion ? 0 : 0.2 }}
      className="relative space-y-3.5 py-1"
    >
      {/* Top Presenter Controls */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onBackToRoam();
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back</span>
          </button>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onOpenMenu();
            }}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 px-3 py-1.5 text-xs font-semibold text-amber-300"
          >
            <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
            <span>Favorites</span>
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(10);
              onToggleTranscript();
            }}
            className={`cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold tabular-nums transition ${
              transcriptOpen
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "bg-white/[0.06] hover:bg-white/[0.1] border-white/10 text-zinc-200"
            }`}
          >
            <History className="h-3.5 w-3.5" />
            <span>Transcript ({aiHistory.length})</span>
          </button>
          <Link
            href="/sync?tab=ai"
            aria-label="Open AI Advisor settings"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-xl bg-white/[0.06] hover:bg-white/[0.1] border border-white/10 text-zinc-300 hover:text-white"
          >
            <Settings className="h-4 w-4" />
          </Link>
        </div>
      </div>

      {/* Stage Presenter Bot Header */}
      <div className="flex flex-col items-center text-center gap-1">
        <ArthaMascot
          mode="presenter"
          mood={arthaMood}
          persona={arthaPersona}
          poseContext={arthaPoseContext}
          onTap={onBotTap}
          layoutId={sharedDockLayoutId}
          reducedMotion={prefersReducedMotion}
          size="md"
          ariaLabel="Tap Artha avatar to toggle conversation transcript"
        />
        <div className="flex flex-wrap items-center justify-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold border ${
              aiLoading
                ? "bg-amber-500/15 border-amber-500/35 text-amber-300"
                : aiSpeaking
                ? "bg-emerald-500/20 border-emerald-500/40 text-emerald-300"
                : "bg-white/[0.06] border-white/10 text-zinc-300"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                aiLoading
                  ? "bg-amber-400 animate-ping"
                  : aiSpeaking
                  ? "bg-emerald-400 animate-pulse"
                  : "bg-emerald-400"
              }`}
            />
            {aiLoading
              ? "Thinking..."
              : aiSpeaking
              ? "Speaking"
              : "AI Advisor Ready"}
          </span>
          <span className="text-[11px] text-zinc-400">Tap avatar for transcript</span>
        </div>
      </div>

      {/* Transcript Drawer OR Single Executive Briefing Card */}
      <AnimatePresence mode="wait">
        {transcriptOpen ? (
          <motion.div
            key="ai-transcript"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="liquid-glass rounded-2xl p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.08] pb-2.5">
              <div className="flex items-center gap-2">
                <MessageSquare className="h-4 w-4 text-emerald-400" />
                <span className="text-xs font-bold text-white">Conversation Transcript</span>
                <span className="text-[10px] font-mono text-zinc-400 tabular-nums">
                  ({aiHistory.length})
                </span>
              </div>
              <div className="flex items-center gap-2">
                {aiHistory.length > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      triggerHaptic(10);
                      onClearHistory();
                    }}
                    className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/30 px-2.5 py-1 text-[11px] font-semibold text-rose-300"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Clear History</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCloseTranscript}
                  aria-label="Close transcript"
                  className="cursor-pointer min-h-[40px] min-w-[40px] flex items-center justify-center rounded-xl bg-white/[0.06] text-zinc-300 hover:text-white"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {aiHistory.length === 0 ? (
              <p className="text-xs text-zinc-400 py-4 text-center">
                No conversation turns yet. Ask a question below to start your briefing history.
              </p>
            ) : (
              <div className="max-h-72 overflow-y-auto space-y-2.5 pr-1">
                {aiHistory.map((turn) => (
                  <div
                    key={turn.id}
                    className={`rounded-xl p-3 border text-xs ${
                      turn.role === "user"
                        ? "bg-emerald-500/10 border-emerald-500/25 text-zinc-100"
                        : "bg-[#16161A] border-white/[0.08] text-zinc-200"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-400">
                        {turn.role === "user" ? "You" : "Artha AI"}
                      </span>
                      <span className="text-[10px] font-mono text-zinc-500 tabular-nums">
                        {new Date(turn.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                        {turn.model ? ` · ${turn.model.split("/").pop()}` : ""}
                      </span>
                    </div>
                    <AiBriefingRenderer
                      content={turn.content}
                      thinking={turn.thinking}
                      compact
                    />
                  </div>
                ))}
              </div>
            )}
          </motion.div>
        ) : (
          <motion.div
            key="ai-briefing"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            className="liquid-glass rounded-2xl p-4 sm:p-5 space-y-3"
          >
            <div className="space-y-1.5 border-b border-white/[0.08] pb-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="rounded-md bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    AI Briefing
                  </span>
                  <span className="text-[11px] font-mono text-zinc-400 truncate">
                    {latestAssistantTurn?.model || aiModel}
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                      briefingContextStatus.isActive
                        ? "bg-emerald-500/10 border-emerald-500/25 text-emerald-300"
                        : "bg-white/[0.04] border-white/[0.08] text-zinc-400"
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        briefingContextStatus.isActive ? "bg-emerald-400" : "bg-zinc-500"
                      }`}
                    />
                    {briefingContextStatus.isActive ? "Local Context" : "Local Context OFF"}
                  </span>
                  {latestAssistantTurn && !aiLoading && (
                    <button
                      type="button"
                      onClick={onCopyBriefing}
                      aria-label="Copy latest AI briefing"
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
                    >
                      {copiedBriefing ? (
                        <Check className="h-3.5 w-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="h-3.5 w-3.5" />
                      )}
                      <span>{copiedBriefing ? "Copied" : "Copy"}</span>
                    </button>
                  )}
                  {latestUserTurn && !aiLoading && (
                    <button
                      type="button"
                      onClick={() => onAskAi(latestUserTurn.content)}
                      className="cursor-pointer min-h-[40px] inline-flex items-center gap-1 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] px-3 py-1.5 text-[11px] font-semibold text-zinc-300"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                </div>
              </div>

              {briefingContextStatus.isActive && briefingContextStatus.domains.length > 0 && (
                <div
                  aria-label="Local financial context domains included"
                  className="flex flex-wrap items-center gap-1 text-[10px] text-zinc-400"
                >
                  {briefingContextStatus.domains.map((dom, dIdx) => {
                    const isDeep = briefingContextStatus.deepDomains.includes(dom);
                    return (
                      <React.Fragment key={dom}>
                        {dIdx > 0 && (
                          <span aria-hidden="true" className="text-zinc-600">
                            ·
                          </span>
                        )}
                        <span
                          className={
                            isDeep ? "font-semibold text-emerald-300" : "text-zinc-400"
                          }
                        >
                          {dom}
                        </span>
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>

            {aiError && (
              <div className="rounded-xl bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-300 space-y-2">
                <p>{aiError}</p>
                <div className="flex flex-wrap items-center gap-2">
                  {lastPrompt && aiApiKey && !aiLoading && (
                    <button
                      type="button"
                      onClick={() => onAskAi(lastPrompt)}
                      className="cursor-pointer inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 px-3 py-1.5 text-xs font-semibold text-white"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Retry</span>
                    </button>
                  )}
                  {!aiApiKey ? (
                    <Link
                      href="/sync?tab=ai"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-3.5 py-2 text-xs font-bold text-black"
                    >
                      <span>Configure OpenRouter Key in Settings</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Link>
                  ) : (
                    <Link
                      href="/sync?tab=ai"
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200"
                    >
                      <Settings className="h-3.5 w-3.5" />
                      <span>Switch :free Model</span>
                    </Link>
                  )}
                </div>
              </div>
            )}

            {!aiApiKey && !latestAssistantTurn && !aiError && (
              <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3.5 space-y-2.5">
                <div className="text-xs font-bold text-amber-300">
                  Connect your free OpenRouter API key to unlock AI briefings
                </div>
                <p className="text-[11px] text-zinc-300 leading-relaxed">
                  Your key stays only on this device and calls OpenRouter directly—so your AI Financial Advisor works over mobile data even when away from your laptop.
                </p>
                <Link
                  href="/sync?tab=ai"
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-bold text-black transition"
                >
                  <span>Configure OpenRouter Key in Settings</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}

            {aiLoading ? (
              <div className="py-3 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-amber-300 tabular-nums">
                    Analyzing your local Dexie ledger &amp; querying OpenRouter... ({aiElapsedSeconds}s)
                  </div>
                  <button
                    type="button"
                    onClick={onCancelAi}
                    className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 px-3 py-1.5 text-xs font-semibold text-zinc-200 shrink-0"
                  >
                    Cancel
                  </button>
                </div>
                <p className="text-[11px] text-zinc-400">
                  Free OpenRouter models can take 10–45s during peak load. Waiting up to 65s...
                </p>
                <div className="h-2.5 w-3/4 rounded-full bg-white/[0.08] animate-pulse" />
                <div className="h-2.5 w-1/2 rounded-full bg-white/[0.06] animate-pulse" />
              </div>
            ) : latestAssistantTurn ? (
              <div className="space-y-2">
                {latestUserTurn && (
                  <div className="text-[11px] font-semibold text-zinc-400 truncate">
                    Q: {latestUserTurn.content}
                  </div>
                )}
                <AiBriefingRenderer
                  content={latestAssistantTurn.content}
                  thinking={latestAssistantTurn.thinking}
                />
              </div>
            ) : aiApiKey ? (
              <p className="text-xs text-zinc-300 leading-relaxed">
                Ask anything about your{" "}
                <strong className="text-white">Strategy Ledger</strong>,{" "}
                <strong className="text-white">{activeMonth}</strong> bills,{" "}
                <strong className="text-white">credit cards</strong>, or{" "}
                <strong className="text-white">loans &amp; goals</strong>. Pick a prompt below or type your question.
              </p>
            ) : null}
          </motion.div>
        )}
      </AnimatePresence>

      {/* Suggested Follow-Up Prompt Chips */}
      <div className="flex flex-wrap gap-1.5">
        {SUGGESTED_AI_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={aiLoading}
            onClick={() => onAskAi(prompt)}
            className="cursor-pointer min-h-[40px] rounded-xl bg-white/[0.05] hover:bg-emerald-500/15 border border-white/10 hover:border-emerald-500/35 px-3 py-1.5 text-[11px] font-medium text-zinc-200 transition disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Ask Anything Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onAskAi();
        }}
        className="flex items-center gap-2 min-w-0"
      >
        <input
          ref={aiInputRef}
          type="text"
          value={aiQuery}
          onChange={(e) => onChangeQuery(e.target.value)}
          placeholder="Ask about portfolio, bills, or cards..."
          aria-label="Ask Artha AI Financial Advisor"
          className="flex-1 min-w-0 min-h-[44px] rounded-xl bg-[#16161A] border border-white/15 px-3.5 py-2 text-xs sm:text-sm text-white focus:outline-none focus:border-emerald-500/50"
        />
        <button
          type="submit"
          disabled={aiLoading || !aiQuery.trim()}
          aria-label="Send question to Artha AI"
          className="cursor-pointer shrink-0 min-h-[44px] min-w-[44px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-4 transition disabled:opacity-50"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Ask</span>
        </button>
      </form>
    </motion.div>
  );
}
