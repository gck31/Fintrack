const MOBILE_SERVER_URL_KEY = "fintrack_mobile_server_url";
export const DEFAULT_MOBILE_SERVER_URL = "http://192.168.0.105:3000";

export function normalizeServerUrl(raw: string): string {
  const trimmed = raw.trim().replace(/\/+$/, "");
  if (!trimmed) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `http://${trimmed}`;
}

export function getStoredMobileServerUrl(): string {
  if (typeof window === "undefined") return "";
  const saved = localStorage.getItem(MOBILE_SERVER_URL_KEY);
  return saved ? normalizeServerUrl(saved) : "";
}

export function getEffectiveMobileServerUrl(fallbackLanIp?: string): string {
  const saved = getStoredMobileServerUrl();
  if (saved) return saved;
  if (typeof window !== "undefined") {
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
  if (fallbackLanIp && fallbackLanIp !== "127.0.0.1") {
    return `http://${fallbackLanIp}:3000`;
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
  if (!override) return cleanPath;
  if (typeof window !== "undefined" && window.location.origin === override) {
    return cleanPath;
  }
  return `${override}${cleanPath}`;
}
