"use client";

import { useCallback, useEffect, useState } from "react";
import { Capacitor, CapacitorHttp } from "@capacitor/core";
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

const CHAT_TIMEOUT_MS = 65_000;
const TEST_TIMEOUT_MS = 45_000;
const MODELS_TIMEOUT_MS = 25_000;

export const DEFAULT_AI_CONFIG: OpenRouterConfig = {
  apiKey: "",
  model: DEFAULT_OPENROUTER_MODEL,
  includeFinancialContext: true,
  systemPersona: "concise_advisor",
};

export const CURATED_FREE_MODELS: OpenRouterModelOption[] = [
  {
    id: "openrouter/free",
    name: "OpenRouter: Free Models Router (auto-selects healthy free model)",
    context_length: 128000,
  },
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

function isNativePlatform(): boolean {
  try {
    return typeof window !== "undefined" && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

interface HttpJsonResult {
  status: number;
  ok: boolean;
  data: Record<string, unknown>;
}

async function httpJsonRequest(params: {
  url: string;
  method: "GET" | "POST";
  headers?: Record<string, string>;
  body?: unknown;
  timeoutMs: number;
  signal?: AbortSignal;
}): Promise<HttpJsonResult> {
  if (params.signal?.aborted) {
    throw new Error("Request cancelled.");
  }

  // Native Android: use CapacitorHttp to bypass WebView CORS/origin quirks over 4G/5G/Wi-Fi
  if (isNativePlatform() && params.url.startsWith("https://")) {
    let cancelReject: ((reason?: unknown) => void) | null = null;
    const cancelPromise = params.signal
      ? new Promise<never>((_, reject) => {
          cancelReject = reject;
          params.signal?.addEventListener("abort", () => reject(new Error("Request cancelled.")), {
            once: true,
          });
        })
      : null;

    const reqPromise = CapacitorHttp.request({
      url: params.url,
      method: params.method,
      headers: params.headers,
      data: params.body,
      connectTimeout: Math.min(20_000, params.timeoutMs),
      readTimeout: params.timeoutMs,
      responseType: "json",
    }).then((res) => {
      let parsed: Record<string, unknown> = {};
      if (res.data && typeof res.data === "object") {
        parsed = res.data as Record<string, unknown>;
      } else if (typeof res.data === "string" && res.data.trim()) {
        try {
          const j = JSON.parse(res.data);
          if (j && typeof j === "object") parsed = j as Record<string, unknown>;
        } catch {
          parsed = { message: res.data.slice(0, 240) };
        }
      }
      return {
        status: res.status,
        ok: res.status >= 200 && res.status < 300,
        data: parsed,
      };
    });

    try {
      return cancelPromise ? await Promise.race([reqPromise, cancelPromise]) : await reqPromise;
    } catch (err) {
      if (cancelReject && params.signal?.aborted) {
        throw new Error("Request cancelled.");
      }
      const msg = err instanceof Error ? err.message : String(err);
      if (/timeout|timed out/i.test(msg)) {
        throw new Error(
          `OpenRouter timed out after ${Math.round(params.timeoutMs / 1000)}s. Free models can be slow—retry or try another :free model.`
        );
      }
      throw err;
    }
  }

  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  params.signal?.addEventListener("abort", onExternalAbort, { once: true });
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, params.timeoutMs);

  try {
    const res = await fetch(params.url, {
      method: params.method,
      signal: controller.signal,
      headers: params.headers,
      body: params.body !== undefined ? JSON.stringify(params.body) : undefined,
    });
    const text = await res.text().catch(() => "");
    let parsed: Record<string, unknown> = {};
    if (text.trim()) {
      try {
        const j = JSON.parse(text);
        if (j && typeof j === "object") parsed = j as Record<string, unknown>;
      } catch {
        parsed = { message: text.slice(0, 240) };
      }
    }
    return { status: res.status, ok: res.ok, data: parsed };
  } catch (err) {
    if (params.signal?.aborted) {
      throw new Error("Request cancelled.");
    }
    if (timedOut || (err instanceof DOMException && err.name === "AbortError")) {
      throw new Error(
        `OpenRouter timed out after ${Math.round(params.timeoutMs / 1000)}s. Free models can be congested—retry or switch to another :free model.`
      );
    }
    throw err;
  } finally {
    clearTimeout(timer);
    params.signal?.removeEventListener("abort", onExternalAbort);
  }
}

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
  try {
    const res = await httpJsonRequest({
      url: "https://openrouter.ai/api/v1/models",
      method: "GET",
      timeoutMs: MODELS_TIMEOUT_MS,
    });
    if (!res.ok) {
      throw new Error(`OpenRouter models HTTP ${res.status}`);
    }
    const rawList = Array.isArray(res.data?.data) ? res.data.data : [];
    const seen = new Set<string>();
    const freeModels: OpenRouterModelOption[] = [];

    // Always include OpenRouter's official auto-free router if not returned
    for (const item of rawList as Array<{
      id?: string;
      name?: string;
      context_length?: number;
      pricing?: { prompt?: string | number; completion?: string | number };
    }>) {
      const id = typeof item?.id === "string" ? item.id.trim() : "";
      if (!id || seen.has(id)) continue;
      const isFreeId = id.endsWith(":free") || id === "openrouter/free";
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
  // Remove complete <think>...</think> blocks
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();
  // If truncated inside an unclosed <think> block, keep only content before <think>
  const unclosedIdx = cleaned.toLowerCase().indexOf("<think>");
  if (unclosedIdx !== -1) {
    cleaned = cleaned.slice(0, unclosedIdx).trim();
  }
  return cleaned;
}

function extractTextFromContentField(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object") {
          const rec = part as Record<string, unknown>;
          if (typeof rec.text === "string") return rec.text;
          if (typeof rec.content === "string") return rec.content;
        }
        return "";
      })
      .filter(Boolean)
      .join("\n");
  }
  return "";
}

function extractOpenRouterChoice(data: Record<string, unknown>): {
  reply: string;
  reasoningOnly: string;
  finishReason: string;
} {
  const choices = Array.isArray(data?.choices) ? data.choices : [];
  const first = (choices[0] || {}) as Record<string, unknown>;
  const finishReason = String(first?.finish_reason || "");
  const message = (first?.message || {}) as Record<string, unknown>;

  const rawContent =
    extractTextFromContentField(message?.content) ||
    (typeof first?.text === "string" ? first.text : "");
  const reply = cleanAssistantReply(rawContent);

  const rawReasoning =
    (typeof message?.reasoning === "string" && message.reasoning) ||
    (typeof message?.reasoning_content === "string" && message.reasoning_content) ||
    "";
  const reasoningOnly = rawReasoning.trim();

  return { reply, reasoningOnly, finishReason };
}

function sleep(ms: number, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error("Request cancelled."));
      return;
    }
    const id = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(id);
        reject(new Error("Request cancelled."));
      },
      { once: true }
    );
  });
}

function extractErrorMessage(data: Record<string, unknown>, status: number): string {
  const errObj = data?.error as Record<string, unknown> | undefined;
  const nestedMeta = errObj?.metadata as Record<string, unknown> | undefined;
  const rawMsg =
    (typeof nestedMeta?.raw === "string" && nestedMeta.raw) ||
    (typeof errObj?.message === "string" && errObj.message) ||
    (typeof data?.message === "string" && data.message) ||
    `OpenRouter rejected request (HTTP ${status})`;
  if (status === 429) {
    return `Free model rate-limited (429): ${rawMsg}. Wait a few seconds or switch to openrouter/free.`;
  }
  return rawMsg;
}

export async function askFinTrackAi(params: {
  messages: AiChatMessageInput[];
  config?: OpenRouterConfig;
  temperature?: number;
  maxTokens?: number;
  timeoutMs?: number;
  signal?: AbortSignal;
  allowReasoningFallback?: boolean;
}): Promise<{ reply: string; model: string; via: "direct" | "proxy" }> {
  const cfg = params.config ?? getAiConfig();
  const model = cfg.model.trim() || DEFAULT_OPENROUTER_MODEL;
  const apiKey = cfg.apiKey.trim();
  const temperature = params.temperature ?? (cfg.systemPersona === "deep_analyst" ? 0.3 : 0.45);
  const baseMaxTokens =
    params.maxTokens ?? (cfg.systemPersona === "deep_analyst" ? 1400 : 900);
  const timeoutMs = params.timeoutMs ?? CHAT_TIMEOUT_MS;

  if (apiKey) {
    const referer =
      typeof window !== "undefined" && window.location.origin.startsWith("http")
        ? window.location.origin
        : "https://fintrack.local";

    const maxAttempts = 2;
    let includeReasoningEffort = true;
    let lastError = "OpenRouter returned an empty response.";

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      const attemptStarted = performance.now();
      const requestBody: Record<string, unknown> = {
        model,
        messages: params.messages,
        temperature,
        max_tokens: baseMaxTokens,
      };
      if (includeReasoningEffort) {
        requestBody.reasoning = {
          effort: cfg.systemPersona === "deep_analyst" ? "low" : "minimal",
        };
      }

      const res = await httpJsonRequest({
        url: "https://openrouter.ai/api/v1/chat/completions",
        method: "POST",
        timeoutMs,
        signal: params.signal,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          "Content-Type": "application/json",
          "HTTP-Referer": referer,
          "X-Title": "FinTrack AI Advisor",
        },
        body: requestBody,
      });

      const attemptElapsed = performance.now() - attemptStarted;

      if (!res.ok) {
        const msg = extractErrorMessage(res.data, res.status);
        // If a provider rejects the reasoning parameter with 400, strip it and retry once
        if (res.status === 400 && includeReasoningEffort && /reasoning|effort/i.test(msg) && attempt < maxAttempts) {
          includeReasoningEffort = false;
          continue;
        }
        const isTransient = res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504;
        if (isTransient && attemptElapsed < 15_000 && attempt < maxAttempts) {
          await sleep(1400, params.signal);
          continue;
        }
        throw new Error(msg);
      }

      const { reply, reasoningOnly } = extractOpenRouterChoice(res.data);
      const resolvedModel = String(res.data?.model || model);

      if (reply) {
        return { reply, model: resolvedModel, via: "direct" };
      }

      if (reasoningOnly) {
        return {
          reply: params.allowReasoningFallback ? "OK (reasoning model responded)" : reasoningOnly,
          model: resolvedModel,
          via: "direct",
        };
      }

      lastError =
        "OpenRouter returned an empty response. The selected :free model may be congested—try retrying or switching to openrouter/free.";
      if (attemptElapsed < 15_000 && attempt < maxAttempts) {
        await sleep(1200, params.signal);
        continue;
      }

      throw new Error(lastError);
    }

    throw new Error(lastError);
  }

  // Fallback to optional laptop backend proxy (uses OPENROUTER_API_KEY in .env)
  const res = await httpJsonRequest({
    url: resolveApiUrl("/api/ai/chat"),
    method: "POST",
    timeoutMs,
    signal: params.signal,
    headers: getSyncHeaders({ "Content-Type": "application/json" }),
    body: {
      messages: params.messages,
      model,
      temperature,
      max_tokens: baseMaxTokens,
    },
  });
  if (!res.ok) {
    throw new Error(
      (typeof res.data?.detail === "string" && res.data.detail) ||
        "No OpenRouter API key configured. Add your key in Settings -> AI Advisor."
    );
  }
  const reply = cleanAssistantReply(String(res.data?.reply || ""));
  if (!reply) {
    throw new Error("AI proxy returned an empty response.");
  }
  return {
    reply,
    model: String(res.data?.model || model),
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
      maxTokens: 256,
      timeoutMs: TEST_TIMEOUT_MS,
      allowReasoningFallback: true,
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
