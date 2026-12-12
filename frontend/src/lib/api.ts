import { Capacitor, CapacitorHttp } from "@capacitor/core";

const MOBILE_SERVER_URL_KEY = "fintrack_mobile_server_url";
const SYNC_ACCESS_KEY_STORAGE = "fintrack_sync_access_key";
export const DEFAULT_MOBILE_SERVER_URL = "http://192.168.0.105:8000";

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === "undefined") return false;
  if (Capacitor.isNativePlatform()) return true;
  const cap = (window as Window & { Capacitor?: CapacitorGlobal }).Capacitor;
  if (cap?.isNativePlatform?.()) return true;
  const { protocol, hostname, port } = window.location;
  return protocol === "http:" && hostname === "localhost" && !port;
}

function isPrivateOrLocalHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!h) return false;
  if (h === "localhost" || h === "127.0.0.1" || h === "::1" || h.endsWith(".local")) {
    return true;
  }
  if (/^10\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^192\.168\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  if (/^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h)) return true;
  const match172 = h.match(/^172\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match172) {
    const second = Number(match172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  const match100 = h.match(/^100\.(\d{1,3})\.\d{1,3}\.\d{1,3}$/);
  if (match100) {
    const second = Number(match100[1]);
    if (second >= 64 && second <= 127) return true;
  }
  return /^[a-z0-9-]+$/i.test(h);
}

export function isValidLanHostInput(raw: string): boolean {
  const cleaned = raw.trim();
  if (!cleaned) return true;
  if (/[\/\\?#@\s:]/.test(cleaned)) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(cleaned)) {
    const octets = cleaned.split(".").map(Number);
    if (octets.some((o) => Number.isNaN(o) || o < 0 || o > 255)) return false;
    return isPrivateOrLocalHostname(cleaned);
  }
  return /^[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.local)?$/.test(cleaned);
}

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  const candidate = /^[a-zA-Z][a-zA-Z0-9+.-]*:\/\//.test(trimmed) ? trimmed : `http://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      return "";
    }
    if (parsed.username || parsed.password) {
      return "";
    }
    if (parsed.protocol === "http:" && !isPrivateOrLocalHostname(parsed.hostname)) {
      return "";
    }
    return parsed.origin;
  } catch {
    return "";
  }
}

export function getStoredMobileServerUrl(): string {
  if (typeof window === "undefined") return "";
  const saved = localStorage.getItem(MOBILE_SERVER_URL_KEY);
  return saved ? normalizeServerUrl(saved) : "";
}

export function getEffectiveMobileServerUrl(
  fallbackLanIp?: string,
  fallbackBackendPort = 8000
): string {
  const saved = getStoredMobileServerUrl();
  if (saved) return saved;
  if (fallbackLanIp && fallbackLanIp !== "127.0.0.1") {
    return `http://${fallbackLanIp}:${fallbackBackendPort}`;
  }
  if (typeof window !== "undefined" && !isNativeCapacitorApp()) {
    const { protocol, hostname, port } = window.location;
    if (
      hostname &&
      hostname !== "localhost" &&
      hostname !== "127.0.0.1" &&
      protocol.startsWith("http")
    ) {
      return `${protocol}//${hostname}${port ? `:${port}` : ""}`;
    }
  }
  return DEFAULT_MOBILE_SERVER_URL;
}

export function setStoredMobileServerUrl(rawUrl: string): string {
  const normalized = normalizeServerUrl(rawUrl);
  if (typeof window !== "undefined") {
    if (normalized) {
      localStorage.setItem(MOBILE_SERVER_URL_KEY, normalized);
    } else {
      localStorage.removeItem(MOBILE_SERVER_URL_KEY);
    }
    window.dispatchEvent(new CustomEvent("fintrack:server-url-changed", { detail: normalized }));
  }
  return normalized;
}

export function resolveApiUrl(path: string): string {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  const override = getStoredMobileServerUrl();
  if (override) {
    if (typeof window !== "undefined" && window.location.origin === override) {
      return cleanPath;
    }
    return `${override}${cleanPath}`;
  }
  if (isNativeCapacitorApp()) {
    return `${DEFAULT_MOBILE_SERVER_URL}${cleanPath}`;
  }
  return cleanPath;
}

export function getStoredSyncKey(): string {
  if (typeof window === "undefined") return "";
  return (localStorage.getItem(SYNC_ACCESS_KEY_STORAGE) || "").trim();
}

export function setStoredSyncKey(rawKey: string): string {
  const cleaned = rawKey.trim();
  if (typeof window !== "undefined") {
    if (cleaned) {
      localStorage.setItem(SYNC_ACCESS_KEY_STORAGE, cleaned);
    } else {
      localStorage.removeItem(SYNC_ACCESS_KEY_STORAGE);
    }
  }
  return cleaned;
}

export function getSyncHeaders(extra: Record<string, string> = {}): Record<string, string> {
  const key = getStoredSyncKey();
  return key ? { ...extra, "X-FinTrack-Sync-Key": key } : { ...extra };
}

export interface NativeAwareFetchInit extends RequestInit {
  timeoutMs?: number;
}

function normalizeHeadersRecord(rawHeaders?: HeadersInit): Record<string, string> {
  const out: Record<string, string> = {};
  if (!rawHeaders) return out;
  if (rawHeaders instanceof Headers) {
    rawHeaders.forEach((v, k) => {
      out[k] = v;
    });
  } else if (Array.isArray(rawHeaders)) {
    for (const [k, v] of rawHeaders) {
      out[k] = v;
    }
  } else {
    Object.assign(out, rawHeaders);
  }
  return out;
}

function extractErrorMessage(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "object" && err !== null && "message" in err) {
    const m = (err as { message?: unknown }).message;
    if (typeof m === "string" && m.trim()) return m;
  }
  return String(err);
}

function isRetryableNativeTransportError(message: string): boolean {
  return /failed to connect|timeout|timed out|econnrefused|enetunreach|ehostunreach|econnreset|socket|network|connect|unreachable|native http error/i.test(
    message
  );
}

async function runWebViewFetch(
  resolvedUrl: string,
  method: string,
  normalizedHeaders: Record<string, string>,
  body: BodyInit | null | undefined,
  rest: Omit<RequestInit, "method" | "headers" | "body" | "signal">,
  signal: AbortSignal | null | undefined,
  timeoutMs: number | undefined,
  preferUnpatchedWebView: boolean
): Promise<Response> {
  const controller = new AbortController();
  let timedOut = false;
  const onExternalAbort = () => controller.abort();
  signal?.addEventListener("abort", onExternalAbort, { once: true });
  const timer =
    timeoutMs && timeoutMs > 0
      ? setTimeout(() => {
          timedOut = true;
          controller.abort();
        }, timeoutMs)
      : null;

  const win =
    typeof window !== "undefined"
      ? (window as Window & { CapacitorWebFetch?: typeof fetch })
      : undefined;
  const fetchImpl =
    preferUnpatchedWebView && win?.CapacitorWebFetch ? win.CapacitorWebFetch : fetch;

  try {
    return await fetchImpl.call(typeof window !== "undefined" ? window : globalThis, resolvedUrl, {
      ...rest,
      method,
      headers: normalizedHeaders,
      body,
      signal: controller.signal,
    });
  } catch (err) {
    if (signal?.aborted) {
      throw new Error(`Request cancelled (${resolvedUrl})`);
    }
    if (timedOut || (err instanceof DOMException && err.name === "AbortError")) {
      throw new Error(`Request timed out after ${timeoutMs}ms (${resolvedUrl})`);
    }
    const detail = extractErrorMessage(err);
    throw new Error(detail.includes(resolvedUrl) ? detail : `${detail} (${resolvedUrl})`);
  } finally {
    if (timer) clearTimeout(timer);
    signal?.removeEventListener("abort", onExternalAbort);
  }
}

/**
 * Uses CapacitorHttp on native Android/iOS with fast connectTimeout and automatic
 * fallback to Chromium WebView fetch() on connection/socket errors, and standard
 * fetch() on web browsers.
 */
export async function nativeAwareFetch(
  input: string,
  init: NativeAwareFetchInit = {}
): Promise<Response> {
  const { timeoutMs, signal, headers: rawHeaders, body, method = "GET", ...rest } = init;
  const resolvedUrl =
    input.startsWith("http://") || input.startsWith("https://") ? input : resolveApiUrl(input);
  const normalizedHeaders = normalizeHeadersRecord(rawHeaders);

  if (Capacitor.isNativePlatform()) {
    if (signal?.aborted) {
      throw new Error(`Request cancelled (${resolvedUrl})`);
    }

    const requestData =
      typeof body === "string"
        ? body
        : body !== undefined && body !== null
        ? JSON.stringify(body)
        : undefined;

    const effectiveTimeout = timeoutMs ?? 30_000;
    const connectTimeout = Math.min(6000, effectiveTimeout);
    let timer: ReturnType<typeof setTimeout> | null = null;
    let onAbort: (() => void) | null = null;

    const httpPromise = CapacitorHttp.request({
      url: resolvedUrl,
      method: method.toUpperCase(),
      headers: normalizedHeaders,
      data: requestData,
      connectTimeout,
      readTimeout: effectiveTimeout,
      responseType: "text",
    });

    const racers: Array<Promise<unknown>> = [httpPromise];
    if (timeoutMs && timeoutMs > 0) {
      racers.push(
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(new Error(`Native HTTP timed out after ${timeoutMs}ms`));
          }, timeoutMs);
        })
      );
    }
    if (signal) {
      racers.push(
        new Promise<never>((_, reject) => {
          onAbort = () => reject(new Error(`Request aborted (${resolvedUrl})`));
          signal.addEventListener("abort", onAbort, { once: true });
        })
      );
    }

    let nativeErrorMessage: string | null = null;
    try {
      const res = (await Promise.race(racers)) as Awaited<typeof httpPromise>;
      if (!res || typeof res.status !== "number" || res.status < 200 || res.status > 599) {
        throw new Error(
          `Native HTTP error (status ${res?.status ?? "unknown"}) from ${resolvedUrl}`
        );
      }
      const bodyStr =
        typeof res.data === "string"
          ? res.data
          : res.data === undefined || res.data === null
          ? ""
          : JSON.stringify(res.data);
      return new Response(bodyStr, {
        status: res.status,
        headers: res.headers,
      });
    } catch (err) {
      if (signal?.aborted) {
        throw new Error(`Request cancelled (${resolvedUrl})`);
      }
      nativeErrorMessage = extractErrorMessage(err);
      if (!isRetryableNativeTransportError(nativeErrorMessage)) {
        throw new Error(
          nativeErrorMessage.includes(resolvedUrl)
            ? nativeErrorMessage
            : `${nativeErrorMessage} (${resolvedUrl})`
        );
      }
    } finally {
      if (timer) clearTimeout(timer);
      if (onAbort && signal) signal.removeEventListener("abort", onAbort);
    }

    // Fall back to Chromium WebView fetch() (CapacitorWebFetch bypasses CapacitorHttp patch)
    try {
      return await runWebViewFetch(
        resolvedUrl,
        method,
        normalizedHeaders,
        body,
        rest,
        signal,
        timeoutMs ?? 15_000,
        true
      );
    } catch (webErr) {
      const webMessage = extractErrorMessage(webErr);
      throw new Error(
        `CapacitorHttp: ${nativeErrorMessage} | WebView fetch: ${webMessage}`
      );
    }
  }

  return runWebViewFetch(
    resolvedUrl,
    method,
    normalizedHeaders,
    body,
    rest,
    signal,
    timeoutMs,
    false
  );
}

export async function apiJsonRequest<T = unknown>(
  pathOrUrl: string,
  options: {
    method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
    headers?: Record<string, string>;
    body?: unknown;
    timeoutMs?: number;
    signal?: AbortSignal;
    includeSyncHeaders?: boolean;
  } = {}
): Promise<T> {
  const {
    method = "GET",
    headers = {},
    body,
    timeoutMs,
    signal,
    includeSyncHeaders = true,
  } = options;

  const baseHeaders: Record<string, string> =
    body !== undefined ? { "Content-Type": "application/json", ...headers } : { ...headers };
  const finalHeaders = includeSyncHeaders ? getSyncHeaders(baseHeaders) : baseHeaders;

  const res = await nativeAwareFetch(pathOrUrl, {
    method,
    headers: finalHeaders,
    body: body !== undefined ? JSON.stringify(body) : undefined,
    timeoutMs,
    signal,
  });

  const rawText = await res.text().catch(() => "");
  let parsed: unknown = null;
  if (rawText.trim()) {
    try {
      parsed = JSON.parse(rawText);
    } catch {
      parsed = null;
    }
  }

  if (!res.ok) {
    let detail = "";
    if (parsed && typeof parsed === "object") {
      const rec = parsed as Record<string, unknown>;
      if (typeof rec.detail === "string") detail = rec.detail;
      else if (typeof rec.error === "string") detail = rec.error;
      else if (typeof rec.message === "string") detail = rec.message;
    } else if (rawText.trim()) {
      detail = rawText.trim().slice(0, 180);
    }
    throw new Error(detail ? `HTTP ${res.status}: ${detail}` : `HTTP ${res.status}`);
  }

  return (parsed ?? {}) as T;
}

export async function probeFinTrackHealth(baseUrl: string, timeoutMs = 1200): Promise<boolean> {
  const trimmed = baseUrl.trim();
  const targetUrl =
    !trimmed || trimmed === "/"
      ? "/api/health"
      : (() => {
          const normalized = normalizeServerUrl(trimmed);
          return normalized ? `${normalized}/api/health` : "";
        })();
  if (!targetUrl) return false;
  try {
    const data = await apiJsonRequest<{ status?: string }>(targetUrl, {
      method: "GET",
      timeoutMs,
      includeSyncHeaders: false,
    });
    return data?.status === "ok";
  } catch {
    return false;
  }
}

export async function discoverLanServerUrl(
  currentUrl?: string,
  timeoutMs = 1200
): Promise<string | null> {
  const normalizedCurrent = currentUrl ? normalizeServerUrl(currentUrl) : "";
  const storedUrl = getStoredMobileServerUrl();
  const primary = normalizedCurrent || storedUrl;

  if (primary && (await probeFinTrackHealth(primary, timeoutMs))) {
    return primary;
  }

  const subnets = new Set<string>();
  const ports = new Set<string>();

  for (const seed of [normalizedCurrent, storedUrl]) {
    if (!seed) continue;
    try {
      const u = new URL(seed);
      const m = u.hostname.match(/^(\d{1,3}\.\d{1,3}\.\d{1,3})\.\d{1,3}$/);
      if (m) subnets.add(m[1]);
      if (u.port) ports.add(u.port);
    } catch {
      // Ignore malformed seed URL
    }
  }

  subnets.add("192.168.0");
  subnets.add("192.168.1");
  ports.add("8100");
  ports.add("8000");

  const probeBatch = async (urls: string[]): Promise<string | null> => {
    if (urls.length === 0) return null;
    try {
      return await Promise.any(
        urls.map(async (url) => {
          const ok = await probeFinTrackHealth(url, timeoutMs);
          if (!ok) throw new Error("Unreachable");
          return url;
        })
      );
    } catch {
      return null;
    }
  };

  // Fast wave: probe .100-.120 first
  const fastCandidates: string[] = [];
  for (const subnet of subnets) {
    for (let host = 100; host <= 120; host += 1) {
      for (const port of ports) {
        const candidate = `http://${subnet}.${host}:${port}`;
        if (candidate !== primary) {
          fastCandidates.push(candidate);
        }
      }
    }
  }

  const fastHit = await probeBatch(fastCandidates);
  if (fastHit) return fastHit;

  // Remaining subnet wave: scan .2-.254 (outside .100-.120) in batches of 30
  const restCandidates: string[] = [];
  for (const subnet of subnets) {
    for (let host = 2; host <= 254; host += 1) {
      if (host >= 100 && host <= 120) continue;
      for (const port of ports) {
        const candidate = `http://${subnet}.${host}:${port}`;
        if (candidate !== primary) {
          restCandidates.push(candidate);
        }
      }
    }
  }

  const BATCH_SIZE = 30;
  for (let i = 0; i < restCandidates.length; i += BATCH_SIZE) {
    const hit = await probeBatch(restCandidates.slice(i, i + BATCH_SIZE));
    if (hit) return hit;
  }

  return null;
}
