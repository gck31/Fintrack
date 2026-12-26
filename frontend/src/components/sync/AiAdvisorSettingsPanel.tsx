"use client";

import React from "react";
import { Bot, Eye, EyeOff, KeyRound, RefreshCw, Sparkles } from "lucide-react";
import type {
  AiSystemPersona,
  OpenRouterConfig,
  OpenRouterModelOption,
} from "@/lib/aiAdvisor";
import { FinTrackSelect } from "../FinTrackSelect";
import { HelpTip } from "../HelpUI";
import { triggerHaptic } from "./syncConfig";

interface AiAdvisorSettingsPanelProps {
  aiConfig: OpenRouterConfig;
  updateAiConfig: (patch: Partial<OpenRouterConfig>) => void;
  aiKeyInput: string;
  onChangeAiKeyInput: (val: string) => void;
  showAiKey: boolean;
  onToggleShowAiKey: () => void;
  aiKeySavedToast: boolean;
  onSaveAiKey: (e: React.FormEvent) => void;
  customModelInput: string;
  onChangeCustomModelInput: (val: string) => void;
  onApplyCustomModel: (e: React.FormEvent) => void;
  freeModels: OpenRouterModelOption[];
  refreshingModels: boolean;
  onRefreshFreeModels: () => void;
  modelsSourceNotice: string | null;
  testingAi: boolean;
  testingAiSeconds: number;
  onTestAiConnection: () => void;
  aiTestResult: { ok: boolean; message: string } | null;
  onClearTestResult: () => void;
}

export function AiAdvisorSettingsPanel({
  aiConfig,
  updateAiConfig,
  aiKeyInput,
  onChangeAiKeyInput,
  showAiKey,
  onToggleShowAiKey,
  aiKeySavedToast,
  onSaveAiKey,
  customModelInput,
  onChangeCustomModelInput,
  onApplyCustomModel,
  freeModels,
  refreshingModels,
  onRefreshFreeModels,
  modelsSourceNotice,
  testingAi,
  testingAiSeconds,
  onTestAiConnection,
  aiTestResult,
  onClearTestResult,
}: AiAdvisorSettingsPanelProps) {
  return (
    <div className="obsidian-card rounded-2xl p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-bold text-white flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-emerald-400" />
            <span>OpenRouter AI Financial Advisor</span>
          </h2>
          <p className="text-xs text-zinc-400 mt-0.5">
            Works directly from Android over mobile data or Wi-Fi—swap :free models anytime without an APK rebuild
          </p>
        </div>
        <span
          className={`self-start sm:self-auto rounded-full px-2.5 py-1 text-[11px] font-semibold border ${
            aiConfig.apiKey
              ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
              : "bg-amber-500/15 border-amber-500/30 text-amber-300"
          }`}
        >
          {aiConfig.apiKey ? "Key Configured" : "Key Not Set"}
        </span>
      </div>

      {/* OpenRouter API Key */}
      <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="openrouter-api-key"
            className="text-xs font-semibold text-white flex items-center gap-1"
          >
            <KeyRound className="h-3.5 w-3.5 text-amber-400" />
            <span>OpenRouter API Key</span>
            <HelpTip text="Stored only in localStorage (fintrack_openrouter_config_v1) and sent straight to openrouter.ai when you ask the Home Bot. Leave blank only if your laptop backend sets OPENROUTER_API_KEY." />
          </label>
          {aiKeySavedToast && (
            <span className="text-[11px] font-semibold text-emerald-400">Saved</span>
          )}
        </div>

        <form onSubmit={onSaveAiKey} className="flex flex-col sm:flex-row gap-2 min-w-0">
          <div className="relative flex-1 min-w-0">
            <input
              id="openrouter-api-key"
              type={showAiKey ? "text" : "password"}
              value={aiKeyInput}
              onChange={(e) => onChangeAiKeyInput(e.target.value)}
              placeholder="sk-or-v1-..."
              autoComplete="off"
              className="w-full min-h-[42px] rounded-xl bg-[#16161A] border border-white/10 pl-3 pr-11 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
            />
            <button
              type="button"
              onClick={onToggleShowAiKey}
              aria-label={showAiKey ? "Hide OpenRouter key" : "Reveal OpenRouter key"}
              className="cursor-pointer absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg text-zinc-400 hover:text-white"
            >
              {showAiKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              type="submit"
              className="cursor-pointer flex-1 sm:flex-initial min-h-[42px] rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-500/35 px-4 py-2 text-xs font-semibold text-emerald-300"
            >
              Save Key
            </button>
            {aiConfig.apiKey && (
              <button
                type="button"
                onClick={() => {
                  onChangeAiKeyInput("");
                  updateAiConfig({ apiKey: "" });
                  onClearTestResult();
                }}
                className="cursor-pointer min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-zinc-300"
              >
                Clear
              </button>
            )}
          </div>
        </form>
      </div>

      {/* Active :free Model Picker + Live Refresh + Custom Slug */}
      <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="text-xs font-semibold text-white">Active OpenRouter Model</div>
            <div className="text-[11px] font-mono text-emerald-400 mt-0.5 break-all">
              {aiConfig.model}
            </div>
          </div>
          <button
            type="button"
            onClick={onRefreshFreeModels}
            disabled={refreshingModels}
            className="cursor-pointer min-h-[40px] inline-flex items-center gap-1.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-3 py-2 text-xs font-semibold text-emerald-300 transition disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshingModels ? "animate-spin" : ""}`} />
            <span>{refreshingModels ? "Fetching..." : "Refresh :free Models"}</span>
          </button>
        </div>

        {modelsSourceNotice && (
          <p className="text-[11px] text-zinc-400">{modelsSourceNotice}</p>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor="openrouter-model-select"
            className="text-[11px] font-medium text-zinc-400 block"
          >
            Choose from live / curated :free models ({freeModels.length})
          </label>
          <FinTrackSelect
            id="openrouter-model-select"
            label="OpenRouter :free Models"
            placeholder="Select a :free model"
            searchPlaceholder="Search models or providers..."
            value={
              freeModels.some((m) => m.id === aiConfig.model) ? aiConfig.model : "__custom__"
            }
            onChange={(val) => {
              if (val === "__custom__") return;
              updateAiConfig({ model: val });
              onChangeCustomModelInput(val);
              onClearTestResult();
            }}
            triggerClassName="bg-[#16161A] text-xs"
            options={[
              ...freeModels.map((m) => ({
                value: m.id,
                label: m.name,
                badge: `${Math.round(m.context_length / 1024)}K ctx`,
                description: m.id,
              })),
              ...(!freeModels.some((m) => m.id === aiConfig.model)
                ? [
                    {
                      value: "__custom__",
                      label: `Custom: ${aiConfig.model}`,
                      description: aiConfig.model,
                    },
                  ]
                : []),
            ]}
          />
        </div>

        <form onSubmit={onApplyCustomModel} className="flex flex-col sm:flex-row gap-2 min-w-0">
          <input
            type="text"
            value={customModelInput}
            onChange={(e) => onChangeCustomModelInput(e.target.value)}
            placeholder="Custom OpenRouter slug (e.g. google/gemma-3-27b-it:free)"
            aria-label="Custom OpenRouter model slug"
            className="flex-1 min-w-0 min-h-[42px] rounded-xl bg-[#16161A] border border-white/10 px-3 py-2 text-xs text-white font-mono focus:outline-none focus:border-emerald-500/50"
          />
          <button
            type="submit"
            className="cursor-pointer shrink-0 min-h-[42px] rounded-xl bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 px-4 py-2 text-xs font-semibold text-zinc-200"
          >
            Use Slug
          </button>
        </form>
      </div>

      {/* Persona & Telemetry Privacy Controls */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        <div className="rounded-xl bg-[#0D0D0F] border border-white/[0.08] p-4 space-y-2.5">
          <div className="text-xs font-semibold text-white">Advisor Style</div>
          <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-[#16161A] border border-white/[0.08] p-1">
            {(
              [
                { id: "concise_advisor", label: "Concise Advisor" },
                { id: "deep_analyst", label: "Deep Analyst" },
              ] as Array<{ id: AiSystemPersona; label: string }>
            ).map((opt) => {
              const active = aiConfig.systemPersona === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(10);
                    updateAiConfig({ systemPersona: opt.id });
                  }}
                  className={`cursor-pointer min-h-[40px] rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                    active ? "bg-emerald-500 text-black font-bold" : "text-zinc-300 hover:text-white"
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <button
          type="button"
          role="switch"
          aria-checked={aiConfig.includeFinancialContext}
          onClick={() => {
            triggerHaptic(10);
            updateAiConfig({
              includeFinancialContext: !aiConfig.includeFinancialContext,
            });
          }}
          className="cursor-pointer text-left rounded-xl bg-[#0D0D0F] border border-white/[0.08] hover:border-emerald-500/35 p-4 flex items-center justify-between gap-3 min-h-[44px] transition"
        >
          <div className="min-w-0">
            <div className="text-xs font-semibold text-white">
              Share Local Portfolio &amp; Expense Summary with AI
            </div>
            <p className="text-[11px] text-zinc-400 mt-0.5">
              Packs Strategy Ledger, active month bills, card dues, loans &amp; goals (~2K tokens) when you ask
            </p>
          </div>
          <span
            className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
              aiConfig.includeFinancialContext ? "bg-emerald-500" : "bg-zinc-600"
            }`}
          >
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${
                aiConfig.includeFinancialContext ? "translate-x-6" : "translate-x-1"
              }`}
            />
          </span>
        </button>
      </div>

      {/* Test Connection + Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
        <button
          type="button"
          onClick={onTestAiConnection}
          disabled={testingAi}
          className="cursor-pointer w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black font-bold text-xs px-5 py-2.5 transition disabled:opacity-50"
        >
          <Bot className={`h-4 w-4 ${testingAi ? "animate-pulse" : ""}`} />
          <span className="tabular-nums">
            {testingAi ? `Testing Connection... ${testingAiSeconds}s` : "Test Connection"}
          </span>
        </button>
        <span className="text-[11px] text-zinc-500">
          {testingAi
            ? "Waiting up to 60s — free OpenRouter models can take 15–45s to cold-start."
            : "Tip: Direct client mode needs zero laptop connection when an API key is saved."}
        </span>
      </div>

      {aiTestResult && (
        <div
          className={`rounded-xl p-3 text-xs border ${
            aiTestResult.ok
              ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
              : "bg-rose-500/10 border-rose-500/30 text-rose-300"
          }`}
        >
          {aiTestResult.message}
        </div>
      )}
    </div>
  );
}
