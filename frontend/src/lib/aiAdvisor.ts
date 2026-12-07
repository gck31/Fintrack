"use client";

import { useCallback, useEffect, useState } from "react";
import { getSyncHeaders, resolveApiUrl } from "./api";

export type AiSystemPersona = "concise_advisor" | "deep_analyst";

export interface OpenRouterConfig {
  apiKey: string;
  model: string;
  includeFinancialContext: boolean;
  systemPersona: AiSystemPersona;
}

export interface OpenRouterModelOption {
  id: string;
  name: string;
  context_length: number;
}

export interface AiChatMessageInput {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface AiChatTurn {
  id: string;
  role: "user" | "assistant";
  content: string;
  model?: string;
  timestamp: string;
  contextIncluded?: boolean;
}

export const AI_CONFIG_STORAGE_KEY = "fintrack_openrouter_config_v1";
export const AI_MODELS_CACHE_KEY = "fintrack_openrouter_free_models_v1";
export const AI_HISTORY_STORAGE_KEY = "fintrack_ai_history_v1";
export const DEFAULT_OPENROUTER_MODEL = "meta-llama/llama-3.3-70b-instruct:free";

const AI_CONFIG_EVENT = "fintrack:ai-config-changed";
const AI_HISTORY_EVENT = "fintrack:ai-history-changed";

export const DEFAULT_AI_CONFIG: OpenRouterConfig = {
  apiKey: "",
  model: DEFAULT_OPENROUTER_MODEL,
  includeFinancialContext: true,
  systemPersona: "concise_advisor",
};

export const CURATED_FREE_MODELS: OpenRouterModelOption[] = [
  {
    id: "meta-llama/llama-3.3-70b-instruct:free",
    name: "Meta: Llama 3.3 70B Instruct (free)",
    context_length: 131072,
  },
  {
    id: "google/gemma-3-27b-it:free",
    name: "Google: Gemma 3 27B IT (free)",
    context_length: 96000,
  },
  {
    id: "deepseek/deepseek-r1:free",
    name: "DeepSeek: R1 (free)",
    context_length: 163840,
  },
  {
    id: "qwen/qwen-2.5-72b-instruct:free",
    name: "Qwen: Qwen 2.5 72B Instruct (free)",
    context_length: 32768,
  },
  {
    id: "mistralai/mistral-small-3.1-24b-instruct:free",
    name: "Mistral: Small 3.1 24B Instruct (free)",
    context_length: 128000,
  },
];

function normalizeConfig(raw: unknown): OpenRouterConfig {
  if (!raw || typeof raw !== "object") return { ...DEFAULT_AI_CONFIG };
  const rec = raw as Record<string, unknown>;
  const apiKey = typeof rec.apiKey === "string" ? rec.apiKey.trim() : "";
  const model =
    typeof rec.model === "string" && rec.model.trim()
      ? rec.model.trim()
      : DEFAULT_OPENROUTER_MODEL;
  const includeFinancialContext =
    typeof rec.includeFinancialContext === "boolean"
      ? rec.includeFinancialContext
      : DEFAULT_AI_CONFIG.includeFinancialContext;
  const systemPersona: AiSystemPersona =
    rec.systemPersona === "deep_analyst" ? "deep_analyst" : "concise_advisor";
  return { apiKey, model, includeFinancialContext, systemPersona };
}

export function getAiConfig(): OpenRouterConfig {
  if (typeof window === "undefined") return { ...DEFAULT_AI_CONFIG };
  try {
    const raw = window.localStorage.getItem(AI_CONFIG_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AI_CONFIG };
    return normalizeConfig(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_AI_CONFIG };
  }
}

export function saveAiConfig(patch: Partial<OpenRouterConfig>): OpenRouterConfig {
  const next = normalizeConfig({ ...getAiConfig(), ...patch });
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AI_CONFIG_STORAGE_KEY, JSON.stringify(next));
      window.dispatchEvent(new CustomEvent(AI_CONFIG_EVENT, { detail: next }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return next;
}

export function useAiConfig() {
  const [config, setConfig] = useState<OpenRouterConfig>(DEFAULT_AI_CONFIG);

  useEffect(() => {
    setConfig(getAiConfig());
    const sync = () => setConfig(getAiConfig());
    window.addEventListener(AI_CONFIG_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AI_CONFIG_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const updateConfig = useCallback((patch: Partial<OpenRouterConfig>) => {
    const next = saveAiConfig(patch);
    setConfig(next);
    return next;
  }, []);

  return { config, updateConfig };
}

export function getCachedFreeModels(): OpenRouterModelOption[] {
  if (typeof window === "undefined") return [...CURATED_FREE_MODELS];
  try {
    const raw = window.localStorage.getItem(AI_MODELS_CACHE_KEY);
    if (!raw) return [...CURATED_FREE_MODELS];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed) || parsed.length === 0) return [...CURATED_FREE_MODELS];
    return parsed.filter(
      (m): m is OpenRouterModelOption =>
        Boolean(m && typeof m.id === "string" && typeof m.name === "string")
    );
  } catch {
    return [...CURATED_FREE_MODELS];
  }
}

function isZeroPrice(val: unknown): boolean {
  if (val === 0 || val === "0") return true;
  if (typeof val === "string") {
    const num = Number(val.trim());
    return val.trim() !== "" && !Number.isNaN(num) && num === 0;
  }
  return false;
}

export async function fetchOpenRouterFreeModels(): Promise<{
  models: OpenRouterModelOption[];
  fromLive: boolean;
}> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 9000);
  try {
    const res = await fetch("https://openrouter.ai/api/v1/models", {
      method: "GET",
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`OpenRouter models HTTP ${res.status}`);
    }
    const json = (await res.json()) as {
      data?: Array<{
        id?: string;
        name?: string;
        context_length?: number;
        pricing?: { prompt?: string | number; completion?: string | number };
      }>;
    };
    const rawList = Array.isArray(json?.data) ? json.data : [];
    const seen = new Set<string>();
    const freeModels: OpenRouterModelOption[] = [];

    for (const item of rawList) {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      if (!id || seen.has(id)) continue;
      const isFreeId = id.endsWith(":free");
      const isZeroPricing =
        isZeroPrice(item?.pricing?.prompt) && isZeroPrice(item?.pricing?.completion);
      if (!isFreeId && !isZeroPricing) continue;
      seen.add(id);
      freeModels.push({
        id,
        name: (typeof item?.name === "string" && item.name.trim()) || id,
        context_length:
          typeof item?.context_length === "number" && item.context_length > 0
            ? item.context_length
            : 32768,
      });
    }

    if (freeModels.length === 0) {
      return { models: getCachedFreeModels(), fromLive: false };
    }

    const curatedRank = new Map(CURATED_FREE_MODELS.map((m, idx) => [m.id, idx]));
    freeModels.sort((a, b) => {
      const ra = curatedRank.get(a.id);
      const rb = curatedRank.get(b.id);
      if (ra !== undefined && rb !== undefined) return ra - rb;
      if (ra !== undefined) return -1;
      if (rb !== undefined) return 1;
      return a.name.localeCompare(b.name);
    });

    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(AI_MODELS_CACHE_KEY, JSON.stringify(freeModels));
      } catch {
        // Ignore quota errors
      }
    }

    return { models: freeModels, fromLive: true };
  } catch {
    return { models: getCachedFreeModels(), fromLive: false };
  } finally {
    clearTimeout(timer);
  }
}

export function getAiHistory(): AiChatTurn[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(AI_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (t): t is AiChatTurn =>
        Boolean(
          t &&
            typeof t.id === "string" &&
            (t.role === "user" || t.role === "assistant") &&
            typeof t.content === "string"
        )
    );
  } catch {
    return [];
  }
}

export function saveAiHistory(turns: AiChatTurn[]): AiChatTurn[] {
  const trimmed = turns.slice(-30);
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(AI_HISTORY_STORAGE_KEY, JSON.stringify(trimmed));
      window.dispatchEvent(new CustomEvent(AI_HISTORY_EVENT, { detail: trimmed }));
    } catch {
      // Ignore quota errors
    }
  }
  return trimmed;
}

export function clearAiHistory(): void {
  if (typeof window !== "undefined") {
    window.localStorage.removeItem(AI_HISTORY_STORAGE_KEY);
    window.dispatchEvent(new CustomEvent(AI_HISTORY_EVENT, { detail: [] }));
  }
}

export function useAiHistory() {
  const [history, setHistory] = useState<AiChatTurn[]>([]);

  useEffect(() => {
    setHistory(getAiHistory());
    const sync = () => setHistory(getAiHistory());
    window.addEventListener(AI_HISTORY_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(AI_HISTORY_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  const appendTurns = useCallback((newTurns: AiChatTurn[]) => {
    const next = saveAiHistory([...getAiHistory(), ...newTurns]);
    setHistory(next);
    return next;
  }, []);

  const clear = useCallback(() => {
    clearAiHistory();
    setHistory([]);
  }, []);

  return { history, appendTurns, clear };
}

function cleanAssistantReply(raw: string): string {
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
}

export async function askFinTrackAi(params: {
  messages: AiChatMessageInput[];
  config?: OpenRouterConfig;
  temperature?: number;
  maxTokens?: number;
}): Promise<{ reply: string; model: string; via: "direct" | "proxy" }> {
  const cfg = params.config ?? getAiConfig();
  const model = cfg.model.trim() || DEFAULT_OPENROUTER_MODEL;
  const apiKey = cfg.apiKey.trim();
  const temperature = params.temperature ?? (cfg.systemPersona === "deep_analyst" ? 0.3 : 0.45);
  const maxTokens = params.maxTokens ?? (cfg.systemPersona === "deep_analyst" ? 1400 : 900);

  if (apiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 45000);
    try {
      const res = await fetch("https://openrouter.ai/api/v1/chat/completions", {
        method: "POST",
        signal: controller.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer":
            typeof window !== "undefined" ? window.location.origin : "http://localhost:3000",
          "X-Title": "FinTrack AI Advisor",
        },
        body: JSON.stringify({
          model,
          messages: params.messages,
          temperature,
          max_tokens: maxTokens,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        const msg =
          data?.error?.message || data?.message || `OpenRouter rejected request (${res.status})`;
        throw new Error(msg);
      }
      const rawReply = String(data?.choices?.[0]?.message?.content || "");
      const reply = cleanAssistantReply(rawReply);
      if (!reply) {
        throw new Error("OpenRouter returned an empty response.");
      }
      return {
        reply,
        model: String(data?.model || model),
        via: "direct",
      };
    } finally {
      clearTimeout(timer);
    }
  }

  // Fallback to optional laptop backend proxy (uses OPENROUTER_API_KEY in .env)
  const res = await fetch(resolveApiUrl("/api/ai/chat"), {
    method: "POST",
    headers: getSyncHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({
      messages: params.messages,
      model,
      temperature,
      max_tokens: maxTokens,
    }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      data?.detail ||
        "No OpenRouter API key configured. Add your key in Settings -> AI Advisor."
    );
  }
  const reply = cleanAssistantReply(String(data?.reply || ""));
  if (!reply) {
    throw new Error("AI proxy returned an empty response.");
  }
  return {
    reply,
    model: String(data?.model || model),
    via: "proxy",
  };
}

export async function testOpenRouterConnection(
  apiKey: string,
  model: string
): Promise<{
  ok: boolean;
  modelUsed?: string;
  via?: "direct" | "proxy";
  latencyMs: number;
  error?: string;
}> {
  const started = performance.now();
  try {
    const res = await askFinTrackAi({
      config: {
        apiKey: apiKey.trim(),
        model: model.trim() || DEFAULT_OPENROUTER_MODEL,
        includeFinancialContext: false,
        systemPersona: "concise_advisor",
      },
      messages: [
        { role: "system", content: "Reply briefly with OK." },
        { role: "user", content: "Ping" },
      ],
      temperature: 0,
      maxTokens: 24,
    });
    return {
      ok: true,
      modelUsed: res.model,
      via: res.via,
      latencyMs: Math.round(performance.now() - started),
    };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Math.round(performance.now() - started),
      error: err instanceof Error ? err.message : "Connection test failed",
    };
  }
}
