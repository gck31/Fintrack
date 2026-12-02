const MOBILE_SERVER_URL_KEY = "fintrack_mobile_server_url";
const SYNC_ACCESS_KEY_STORAGE = "fintrack_sync_access_key";
export const DEFAULT_MOBILE_SERVER_URL = "http://192.168.0.105:8000";

interface CapacitorGlobal {
  isNativePlatform?: () => boolean;
}

export function isNativeCapacitorApp(): boolean {
  if (typeof window === "undefined") return false;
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
