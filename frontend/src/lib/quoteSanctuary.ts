import type { FinanceQuote } from "./financeQuotesBank";

export type QuoteCadence = "idle_30m" | "every_open" | "off";

export const QUOTE_CADENCE_STORAGE_KEY = "artha_quote_cadence_v1";
export const QUOTE_SEEN_STORAGE_KEY = "artha_quote_seen_v1";
export const LAST_ACTIVE_AT_STORAGE_KEY = "artha_last_active_at_v1";
export const IDLE_THRESHOLD_MS = 30 * 60 * 1000;
export const ARTHA_PREVIEW_QUOTE_EVENT = "artha:preview-quote";

export const QUOTE_CADENCE_OPTIONS: readonly {
  value: QuoteCadence;
  label: string;
}[] = [
  { value: "idle_30m", label: "30m Idle" },
  { value: "every_open", label: "Every Open" },
  { value: "off", label: "Off" },
];

export function isQuoteCadence(value: unknown): value is QuoteCadence {
  return value === "idle_30m" || value === "every_open" || value === "off";
}

export interface ShouldShowQuoteSanctuaryInput {
  cadence: QuoteCadence;
  isColdStart: boolean;
  lastActiveAtMs: number | null | undefined;
  nowMs: number;
}

export function shouldShowQuoteSanctuary({
  cadence,
  isColdStart,
  lastActiveAtMs,
  nowMs,
}: ShouldShowQuoteSanctuaryInput): boolean {
  if (cadence === "off") return false;
  if (cadence === "every_open") {
    if (isColdStart) return true;
    return !lastActiveAtMs || nowMs - lastActiveAtMs >= IDLE_THRESHOLD_MS;
  }
  // Default: "idle_30m"
  if (!lastActiveAtMs || !Number.isFinite(lastActiveAtMs) || lastActiveAtMs <= 0) {
    return true;
  }
  return nowMs - lastActiveAtMs >= IDLE_THRESHOLD_MS;
}

export interface PickNextQuoteResult<T extends FinanceQuote> {
  quote: T;
  nextSeenIds: string[];
  didResetCycle: boolean;
}

/**
 * Selects an unseen quote from `quotes` without immediate repeats.
 * Once the full bank has been cycled, resets cleanly while avoiding
 * repeating the most recently seen quote when `quotes.length > 1`.
 */
export function pickNextQuote<T extends FinanceQuote>(
  quotes: readonly T[],
  seenIds: readonly string[],
  rng: () => number = Math.random
): PickNextQuoteResult<T> {
  if (quotes.length === 0) {
    throw new Error("pickNextQuote requires a non-empty quotes bank");
  }

  const validIds = new Set(quotes.map((q) => q.id));
  const cleanSeen = seenIds.filter((id) => validIds.has(id));
  const seenSet = new Set(cleanSeen);
  const unseen = quotes.filter((q) => !seenSet.has(q.id));

  let pool: readonly T[];
  let didResetCycle = false;
  let baseSeen: string[];

  if (unseen.length > 0) {
    pool = unseen;
    baseSeen = cleanSeen;
  } else {
    didResetCycle = true;
    const lastSeenId = cleanSeen[cleanSeen.length - 1];
    const withoutLast =
      quotes.length > 1 && lastSeenId
        ? quotes.filter((q) => q.id !== lastSeenId)
        : quotes;
    pool = withoutLast.length > 0 ? withoutLast : quotes;
    baseSeen = [];
  }

  const raw = rng();
  const clamped = Number.isFinite(raw) ? Math.min(Math.max(raw, 0), 0.999999) : 0;
  const idx = Math.floor(clamped * pool.length);
  const quote = pool[idx];

  return {
    quote,
    nextSeenIds: [...baseSeen, quote.id],
    didResetCycle,
  };
}

function getSafeStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

export function getStoredQuoteCadence(): QuoteCadence {
  const storage = getSafeStorage();
  if (!storage) return "idle_30m";
  try {
    const raw = storage.getItem(QUOTE_CADENCE_STORAGE_KEY);
    return isQuoteCadence(raw) ? raw : "idle_30m";
  } catch {
    return "idle_30m";
  }
}

export function setStoredQuoteCadence(cadence: QuoteCadence): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(QUOTE_CADENCE_STORAGE_KEY, cadence);
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function getSeenQuoteIds(): string[] {
  const storage = getSafeStorage();
  if (!storage) return [];
  try {
    const raw = storage.getItem(QUOTE_SEEN_STORAGE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === "string");
  } catch {
    return [];
  }
}

export function setSeenQuoteIds(ids: readonly string[]): void {
  const storage = getSafeStorage();
  if (!storage) return;
  try {
    storage.setItem(QUOTE_SEEN_STORAGE_KEY, JSON.stringify(ids));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function getLastActiveAtMs(): number | null {
  const storage = getSafeStorage();
  if (!storage) return null;
  try {
    const raw = storage.getItem(LAST_ACTIVE_AT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function setLastActiveAtMs(timestampMs: number): void {
  const storage = getSafeStorage();
  if (!storage || !Number.isFinite(timestampMs) || timestampMs <= 0) return;
  try {
    storage.setItem(LAST_ACTIVE_AT_STORAGE_KEY, String(Math.floor(timestampMs)));
  } catch {
    // Ignore storage quota/privacy errors
  }
}

export function dispatchPreviewQuoteEvent(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent(ARTHA_PREVIEW_QUOTE_EVENT));
}
