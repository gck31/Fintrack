export type SubscriptionBillingCycle =
  | "weekly"
  | "monthly"
  | "quarterly"
  | "semi_annual"
  | "annual"
  | "custom_months";

export type SubscriptionCurrency = "INR" | "USD";
export type SubscriptionStatus = "active" | "paused" | "cancelled";
export type SubscriptionStatusFilter = "active" | "inactive" | "all";

export interface SubscriptionLike {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency: string;
  billing_cycle: string;
  custom_interval_months?: number | null;
  next_billing_date?: string | null;
  auto_renew: number;
  payment_source?: string | null;
  status: string;
  notes?: string | null;
  created_at?: string;
  updated_at?: string;
  is_deleted?: number;
}

export interface SubscriptionPreset {
  name: string;
  category: string;
  defaultAmount?: number;
  defaultCurrency?: SubscriptionCurrency;
  defaultCycle?: SubscriptionBillingCycle;
}

export interface BillingCycleOption {
  value: SubscriptionBillingCycle;
  label: string;
  shortLabel: string;
  description: string;
}

export const FALLBACK_USD_INR_FX_RATE = 84;

export const SUBSCRIPTION_CATEGORIES = [
  "Streaming",
  "AI & Cloud",
  "Productivity",
  "Fitness",
  "Telecom",
  "Membership",
  "Other",
] as const;

export const SUBSCRIPTION_PRESETS: readonly SubscriptionPreset[] = [
  { name: "Netflix", category: "Streaming", defaultAmount: 649, defaultCurrency: "INR", defaultCycle: "monthly" },
  { name: "Prime", category: "Streaming", defaultAmount: 1499, defaultCurrency: "INR", defaultCycle: "annual" },
  { name: "YouTube", category: "Streaming", defaultAmount: 149, defaultCurrency: "INR", defaultCycle: "monthly" },
  { name: "Spotify", category: "Streaming", defaultAmount: 119, defaultCurrency: "INR", defaultCycle: "monthly" },
  { name: "iCloud+", category: "AI & Cloud", defaultAmount: 75, defaultCurrency: "INR", defaultCycle: "monthly" },
  { name: "ChatGPT", category: "AI & Cloud", defaultAmount: 20, defaultCurrency: "USD", defaultCycle: "monthly" },
  { name: "Claude", category: "AI & Cloud", defaultAmount: 20, defaultCurrency: "USD", defaultCycle: "monthly" },
  { name: "Gym", category: "Fitness", defaultAmount: 1500, defaultCurrency: "INR", defaultCycle: "monthly" },
  { name: "Custom", category: "Other", defaultCurrency: "INR", defaultCycle: "monthly" },
] as const;

export const BILLING_CYCLE_OPTIONS: readonly BillingCycleOption[] = [
  { value: "monthly", label: "Monthly", shortLabel: "/ mo", description: "Billed every month" },
  { value: "quarterly", label: "Quarterly", shortLabel: "/ qtr", description: "Every 3 months" },
  { value: "semi_annual", label: "Bi-Annual", shortLabel: "/ 6 mo", description: "Every 6 months" },
  { value: "annual", label: "Annual", shortLabel: "/ yr", description: "Once a year" },
  { value: "weekly", label: "Weekly", shortLabel: "/ wk", description: "Every 7 days" },
  { value: "custom_months", label: "Custom Months", shortLabel: "/ custom", description: "Every N months" },
] as const;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sanitizeFxRateInr(fxRateInr?: number | null): number {
  return typeof fxRateInr === "number" && Number.isFinite(fxRateInr) && fxRateInr > 0
    ? fxRateInr
    : FALLBACK_USD_INR_FX_RATE;
}

export function normalizeCustomMonths(customIntervalMonths?: number | null): number {
  if (typeof customIntervalMonths !== "number" || !Number.isFinite(customIntervalMonths)) {
    return 1;
  }
  return Math.max(1, Math.round(customIntervalMonths));
}

export function normalizeMonthlyAmount(
  amount: number,
  billingCycle: string,
  customIntervalMonths?: number | null
): number {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  switch (billingCycle) {
    case "weekly":
      return round2((safeAmount * 52) / 12);
    case "quarterly":
      return round2(safeAmount / 3);
    case "semi_annual":
      return round2(safeAmount / 6);
    case "annual":
      return round2(safeAmount / 12);
    case "custom_months":
      return round2(safeAmount / normalizeCustomMonths(customIntervalMonths));
    case "monthly":
    default:
      return round2(safeAmount);
  }
}

export function convertAmountToInr(
  amount: number,
  currency: string,
  fxRateInr?: number | null
): number {
  const safeAmount = Number.isFinite(amount) ? Math.max(0, amount) : 0;
  if ((currency || "INR").trim().toUpperCase() === "USD") {
    return round2(safeAmount * sanitizeFxRateInr(fxRateInr));
  }
  return round2(safeAmount);
}

export function normalizeMonthlyInr(
  sub: Pick<SubscriptionLike, "amount" | "currency" | "billing_cycle" | "custom_interval_months">,
  fxRateInr?: number | null
): number {
  const monthlyNative = normalizeMonthlyAmount(
    sub.amount,
    sub.billing_cycle,
    sub.custom_interval_months
  );
  return convertAmountToInr(monthlyNative, sub.currency, fxRateInr);
}

export function normalizeAnnualInr(
  sub: Pick<SubscriptionLike, "amount" | "currency" | "billing_cycle" | "custom_interval_months">,
  fxRateInr?: number | null
): number {
  return round2(normalizeMonthlyInr(sub, fxRateInr) * 12);
}

export function getBillingCycleLabel(
  billingCycle: string,
  customIntervalMonths?: number | null
): string {
  if (billingCycle === "custom_months") {
    const months = normalizeCustomMonths(customIntervalMonths);
    return months === 1 ? "Every 1 mo" : `Every ${months} mos`;
  }
  const found = BILLING_CYCLE_OPTIONS.find((opt) => opt.value === billingCycle);
  return found ? found.label : "Monthly";
}

export function getBillingCycleShortLabel(
  billingCycle: string,
  customIntervalMonths?: number | null
): string {
  if (billingCycle === "custom_months") {
    const months = normalizeCustomMonths(customIntervalMonths);
    return `/ ${months}mo`;
  }
  const found = BILLING_CYCLE_OPTIONS.find((opt) => opt.value === billingCycle);
  return found ? found.shortLabel : "/ mo";
}

export function formatLocalIsoDate(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function parseIsoDateParts(
  dateStr?: string | null
): { year: number; month: number; day: number } | null {
  if (!dateStr || typeof dateStr !== "string") return null;
  const trimmed = dateStr.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;
  const maxDay = daysInMonth(year, month);
  if (day > maxDay) return null;
  return { year, month, day };
}

export function daysInMonth(year: number, month1Based: number): number {
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

function addMonthsClamped(
  year: number,
  month1Based: number,
  day: number,
  monthsToAdd: number
): string {
  const totalMonths = year * 12 + (month1Based - 1) + monthsToAdd;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDay = daysInMonth(targetYear, targetMonth);
  const clampedDay = Math.min(day, maxDay);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

export function advanceBillingDate(
  dateStr: string | null | undefined,
  billingCycle: string,
  customIntervalMonths?: number | null,
  fallbackToday?: string
): string {
  const parsed = parseIsoDateParts(dateStr) ?? parseIsoDateParts(fallbackToday ?? formatLocalIsoDate());
  if (!parsed) return formatLocalIsoDate();

  if (billingCycle === "weekly") {
    const dt = new Date(Date.UTC(parsed.year, parsed.month - 1, parsed.day));
    dt.setUTCDate(dt.getUTCDate() + 7);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  let monthsToAdd = 1;
  if (billingCycle === "quarterly") monthsToAdd = 3;
  else if (billingCycle === "semi_annual") monthsToAdd = 6;
  else if (billingCycle === "annual") monthsToAdd = 12;
  else if (billingCycle === "custom_months") {
    monthsToAdd = normalizeCustomMonths(customIntervalMonths);
  }

  return addMonthsClamped(parsed.year, parsed.month, parsed.day, monthsToAdd);
}

export function computeDaysUntilRenewal(
  nextBillingDate?: string | null,
  todayStr?: string
): number | null {
  const target = parseIsoDateParts(nextBillingDate);
  if (!target) return null;
  const today = parseIsoDateParts(todayStr ?? formatLocalIsoDate());
  if (!today) return null;
  const targetUtc = Date.UTC(target.year, target.month - 1, target.day);
  const todayUtc = Date.UTC(today.year, today.month - 1, today.day);
  return Math.round((targetUtc - todayUtc) / 86_400_000);
}

export function formatShortDate(dateStr?: string | null): string {
  const parts = parseIsoDateParts(dateStr);
  if (!parts) return "Unscheduled";
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${parts.day} ${months[parts.month - 1]}`;
}

export function formatSubscriptionNativeAmount(amount: number, currency: string): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  const isUsd = (currency || "INR").trim().toUpperCase() === "USD";
  if (isUsd) {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: "USD",
      minimumFractionDigits: safe % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(safe);
  }
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: safe % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(safe);
}

export function filterSubscriptions<T extends Pick<SubscriptionLike, "status" | "is_deleted">>(
  items: T[],
  filter: SubscriptionStatusFilter
): T[] {
  const live = items.filter((item) => item.is_deleted !== 1);
  if (filter === "active") {
    return live.filter((item) => item.status === "active");
  }
  if (filter === "inactive") {
    return live.filter((item) => item.status === "paused" || item.status === "cancelled");
  }
  return live;
}

export interface SubscriptionsSummary<T extends SubscriptionLike = SubscriptionLike> {
  totalCount: number;
  activeCount: number;
  pausedCount: number;
  cancelledCount: number;
  effectiveMonthlyInr: number;
  annualizedBurnInr: number;
  fxRateInr: number;
  nextRenewal: {
    subscription: T;
    daysLeft: number;
    dateLabel: string;
  } | null;
  upcomingRenewals: Array<{
    subscription: T;
    daysLeft: number;
    dateLabel: string;
  }>;
}

export function computeSubscriptionsSummary<T extends SubscriptionLike>(
  items: T[],
  fxRateInr?: number | null,
  todayStr?: string
): SubscriptionsSummary<T> {
  const usedFx = sanitizeFxRateInr(fxRateInr);
  const live = items.filter((item) => item.is_deleted !== 1);

  let activeCount = 0;
  let pausedCount = 0;
  let cancelledCount = 0;
  let effectiveMonthlyInr = 0;
  const upcoming: Array<{ subscription: T; daysLeft: number; dateLabel: string }> = [];

  for (const item of live) {
    if (item.status === "active") {
      activeCount += 1;
      effectiveMonthlyInr += normalizeMonthlyInr(item, usedFx);
      const daysLeft = computeDaysUntilRenewal(item.next_billing_date, todayStr);
      if (daysLeft !== null) {
        upcoming.push({
          subscription: item,
          daysLeft,
          dateLabel: formatShortDate(item.next_billing_date),
        });
      }
    } else if (item.status === "paused") {
      pausedCount += 1;
    } else if (item.status === "cancelled") {
      cancelledCount += 1;
    }
  }

  upcoming.sort((a, b) => a.daysLeft - b.daysLeft);
  const monthlyRounded = round2(effectiveMonthlyInr);

  return {
    totalCount: live.length,
    activeCount,
    pausedCount,
    cancelledCount,
    effectiveMonthlyInr: monthlyRounded,
    annualizedBurnInr: round2(monthlyRounded * 12),
    fxRateInr: usedFx,
    nextRenewal: upcoming[0] ?? null,
    upcomingRenewals: upcoming,
  };
}
