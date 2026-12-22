export type ArthaPersona = "solo_him" | "solo_her" | "couple";

export type ArthaMood =
  | "thinking"
  | "urgent"
  | "alert"
  | "cautious"
  | "bullish"
  | "dip"
  | "proud"
  | "calm";

export const ARTHA_PERSONA_STORAGE_KEY = "artha_mascot_persona_v1";
export const ARTHA_PERSONA_EVENT = "artha:persona-changed";
export const DEFAULT_ARTHA_PERSONA: ArthaPersona = "solo_him";

export interface ArthaPersonaMeta {
  id: ArthaPersona;
  label: string;
  shortLabel: string;
  names: string;
  tagline: string;
  accentHex: string;
  monogram: string;
}

export const ARTHA_PERSONAS: ArthaPersonaMeta[] = [
  {
    id: "solo_him",
    label: "Solo Him · Aru",
    shortLabel: "Aru",
    names: "Aru",
    tagline: "Calm solo strategist focused on compounding & runway.",
    accentHex: "#10B981",
    monogram: "A",
  },
  {
    id: "solo_her",
    label: "Solo Her · Tara",
    shortLabel: "Tara",
    names: "Tara",
    tagline: "Sharp solo builder balancing goals, rewards & peace of mind.",
    accentHex: "#F59E0B",
    monogram: "T",
  },
  {
    id: "couple",
    label: "Couple · Aru & Tara",
    shortLabel: "Aru & Tara",
    names: "Aru & Tara",
    tagline: "Shared household wealth rhythm with aligned priorities.",
    accentHex: "#14B8A6",
    monogram: "A&T",
  },
];

export interface ArthaMoodMeta {
  id: ArthaMood;
  label: string;
  tone: "emerald" | "amber" | "rose";
  ringHex: string;
  badgeBg: string;
}

export const ARTHA_MOOD_META: Record<ArthaMood, ArthaMoodMeta> = {
  thinking: {
    id: "thinking",
    label: "Thinking",
    tone: "amber",
    ringHex: "#F59E0B",
    badgeBg: "bg-amber-500/15 border-amber-500/35 text-amber-300",
  },
  urgent: {
    id: "urgent",
    label: "Urgent",
    tone: "rose",
    ringHex: "#F43F5E",
    badgeBg: "bg-rose-500/15 border-rose-500/35 text-rose-300",
  },
  alert: {
    id: "alert",
    label: "Alert",
    tone: "amber",
    ringHex: "#F59E0B",
    badgeBg: "bg-amber-500/15 border-amber-500/35 text-amber-300",
  },
  cautious: {
    id: "cautious",
    label: "Cautious",
    tone: "amber",
    ringHex: "#FBBF24",
    badgeBg: "bg-amber-500/15 border-amber-500/30 text-amber-300",
  },
  bullish: {
    id: "bullish",
    label: "Bullish",
    tone: "emerald",
    ringHex: "#10B981",
    badgeBg: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
  },
  dip: {
    id: "dip",
    label: "Weathering Dip",
    tone: "rose",
    ringHex: "#FB7185",
    badgeBg: "bg-rose-500/15 border-rose-500/30 text-rose-300",
  },
  proud: {
    id: "proud",
    label: "Proud",
    tone: "emerald",
    ringHex: "#34D399",
    badgeBg: "bg-emerald-500/15 border-emerald-500/35 text-emerald-300",
  },
  calm: {
    id: "calm",
    label: "Calm",
    tone: "emerald",
    ringHex: "#10B981",
    badgeBg: "bg-emerald-500/10 border-emerald-500/25 text-emerald-300",
  },
};

/** Structural subset types matching Dexie tables so this module stays pure & testable in Node. */
export interface ArthaMonthlyRecordLike {
  month: string;
  is_paid: number;
  amount?: number | null;
  is_archived?: number;
  is_deleted: number;
}

export interface ArthaCreditCardLike {
  card_limit: number;
  amount_due: number;
  payment_status: number;
  bill_due?: number | null;
  is_deleted: number;
}

export interface ArthaStrategyTradeLike {
  strategy_id: string;
  ticker: string;
  action: string;
  quantity: number;
  price: number;
  is_deleted: number;
}

export interface ArthaStrategyCmpLike {
  strategy_id: string;
  ticker: string;
  cmp: number;
  is_deleted: number;
}

export interface ArthaDailyLedgerEntryLike {
  date_str: string;
  month_label: string;
  amount: number;
  is_deleted: number;
}

export interface ArthaNoteVoucherLike {
  kind: string;
  remaining_amount: number;
  is_deleted: number;
}

export interface ArthaTelemetryInput {
  // Optional raw Dexie snapshots
  monthly_records?: ArthaMonthlyRecordLike[];
  credit_cards?: ArthaCreditCardLike[];
  strategy_trades?: ArthaStrategyTradeLike[];
  strategy_holdings_cmp?: ArthaStrategyCmpLike[];
  daily_ledger_entries?: ArthaDailyLedgerEntryLike[];
  notes_and_vouchers?: ArthaNoteVoucherLike[];

  // Optional context overrides / precomputed rollups (HomeCommandCenter supplies these directly)
  activeMonth?: string;
  todayDateStr?: string;
  currentMonthLabel?: string;
  todayDayOfMonth?: number;
  todayYear?: number;
  todayMonthIndex?: number;
  unpaidCount?: number;
  unpaidAmount?: number;
  paidCount?: number;
  totalCardDue?: number;
  totalCreditLimit?: number;
  overdueCardCount?: number;
  urgentCardCount?: number;
  alertCardCount?: number;
  inNetPnl?: number;
  usNetPnl?: number;
  latestFxRateInr?: number | null;
  topStrategyReturnPct?: number | null;
  totalVoucherBalance?: number;
  todayDailySpend?: number;
  monthDailySpend?: number;
  hasSpendSpike?: boolean;
  streakMonths?: number;
  isWithinBudget?: boolean;
  pendingSyncCount?: number;
  isOnline?: boolean;
  isSyncing?: boolean;
}

export interface ArthaAiState {
  isLoading?: boolean;
  isSpeaking?: boolean;
  error?: string | null;
}

export interface ArthaResolvedTelemetry {
  todayDayOfMonth: number;
  unpaidCount: number;
  unpaidAmount: number;
  paidCount: number;
  totalCardDue: number;
  totalCreditLimit: number;
  cardUtilizationPct: number;
  overdueCardCount: number;
  urgentCardCount: number;
  alertCardCount: number;
  minDaysUntilCardDue: number | null;
  netPortfolioPnl: number;
  hasPortfolioData: boolean;
  topStrategyReturnPct: number | null;
  totalVoucherBalance: number;
  highVoucherBalance: boolean;
  todayDailySpend: number;
  monthDailySpend: number;
  hasSpendSpike: boolean;
  streakMonths: number;
  isWithinBudget: boolean;
  pendingSyncCount: number;
  isOnline: boolean;
  isSyncing: boolean;
}

export const HIGH_VOUCHER_BALANCE_THRESHOLD = 2500;
export const SPEND_SPIKE_ABS_THRESHOLD = 2000;
export const STALE_PENDING_SYNC_THRESHOLD = 25;
export const DEFAULT_USD_INR_FX_RATE = 84;
export const URGENT_CARD_DUE_DAYS = 1;
export const ALERT_CARD_DUE_DAYS = 5;
export const URGENT_CARD_UTILIZATION_PCT = 75;
export const ALERT_CARD_UTILIZATION_PCT = 45;
export const URGENT_BILL_DAY_OF_MONTH = 26;
export const ALERT_BILL_DAY_OF_MONTH = 20;

/**
 * True cyclic days-until-due calculation handling calendar month rollovers
 * (e.g., today=25 Dec, bill_due=5 -> 11 days away in January, NOT overdue).
 */
export function computeDaysUntilDueDay(
  dueDay: number,
  refDate: { year: number; monthIndex: number; dayOfMonth: number }
): number {
  if (!Number.isFinite(dueDay) || dueDay < 1 || dueDay > 31) {
    return Number.POSITIVE_INFINITY;
  }
  const normalizedDueDay = Math.floor(dueDay);
  const daysInCurrentMonth = new Date(refDate.year, refDate.monthIndex + 1, 0).getDate();
  const effectiveDueThisMonth = Math.min(normalizedDueDay, daysInCurrentMonth);

  if (refDate.dayOfMonth <= effectiveDueThisMonth) {
    return effectiveDueThisMonth - refDate.dayOfMonth;
  }

  const daysInNextMonth = new Date(refDate.year, refDate.monthIndex + 2, 0).getDate();
  const effectiveDueNextMonth = Math.min(normalizedDueDay, daysInNextMonth);
  return daysInCurrentMonth - refDate.dayOfMonth + effectiveDueNextMonth;
}

function computeSimpleTradesPnl(
  trades: ArthaStrategyTradeLike[],
  cmps: ArthaStrategyCmpLike[]
): { netPnl: number; hasData: boolean } {
  const cmpMap = new Map<string, number>();
  for (const c of cmps) {
    if (c.is_deleted) continue;
    if (c.cmp > 0) {
      cmpMap.set(`${c.strategy_id}::${c.ticker.toUpperCase()}`, c.cmp);
    }
  }

  const buckets = new Map<string, { qty: number; cost: number; realized: number }>();
  for (const t of trades) {
    if (t.is_deleted) continue;
    const key = `${t.strategy_id}::${t.ticker.toUpperCase()}`;
    const b = buckets.get(key) ?? { qty: 0, cost: 0, realized: 0 };
    const action = (t.action || "").toUpperCase();
    if (action === "BUY" || action === "TOP_UP") {
      b.qty += t.quantity;
      b.cost += t.quantity * t.price;
    } else if (action === "PARTIAL_EXIT" || action === "FULL_EXIT") {
      const avg = b.qty > 0 ? b.cost / b.qty : 0;
      const soldQty = action === "FULL_EXIT" ? Math.max(b.qty, t.quantity) : Math.min(b.qty, t.quantity);
      b.realized += soldQty * (t.price - avg);
      b.qty = Math.max(0, b.qty - soldQty);
      b.cost = Math.max(0, b.cost - soldQty * avg);
    } else if (action === "DIVIDEND") {
      b.realized += t.price * (t.quantity > 0 ? t.quantity : 1);
    }
    buckets.set(key, b);
  }

  let netPnl = 0;
  let hasData = false;
  for (const [key, b] of buckets.entries()) {
    const cmp = cmpMap.get(key);
    if (b.qty > 0 && cmp !== undefined && cmp > 0) {
      netPnl += b.qty * cmp - b.cost;
      hasData = true;
    }
    if (b.realized !== 0) {
      netPnl += b.realized;
      hasData = true;
    }
  }
  return { netPnl, hasData };
}

export function resolveArthaTelemetry(input: ArthaTelemetryInput): ArthaResolvedTelemetry {
  const now = new Date();
  const year = input.todayYear ?? now.getFullYear();
  const monthIndex = input.todayMonthIndex ?? now.getMonth();
  const dayOfMonth = input.todayDayOfMonth ?? now.getDate();

  // Monthly bills (fallback to raw monthly_records if rollups omitted)
  let unpaidCount = input.unpaidCount ?? 0;
  let unpaidAmount = input.unpaidAmount ?? 0;
  let paidCount = input.paidCount ?? 0;
  if (
    input.unpaidCount === undefined &&
    input.paidCount === undefined &&
    input.monthly_records?.length
  ) {
    for (const r of input.monthly_records) {
      if (r.is_deleted || r.is_archived) continue;
      if (input.activeMonth && r.month !== input.activeMonth) continue;
      if (r.is_paid) {
        paidCount += 1;
      } else {
        unpaidCount += 1;
        unpaidAmount += Math.max(0, r.amount ?? 0);
      }
    }
  }

  // Credit cards (cyclic days-until-due math handling month rollover)
  let totalCardDue = input.totalCardDue ?? 0;
  let totalCreditLimit = input.totalCreditLimit ?? 0;
  let urgentCardCount = input.urgentCardCount ?? input.overdueCardCount ?? 0;
  let alertCardCount = input.alertCardCount ?? 0;
  let minDaysUntilCardDue: number | null = null;

  if (input.credit_cards?.length) {
    let rawDue = 0;
    let rawLimit = 0;
    let rawUrgent = 0;
    let rawAlert = 0;
    for (const c of input.credit_cards) {
      if (c.is_deleted) continue;
      const due = Math.max(0, c.amount_due || 0);
      rawDue += due;
      rawLimit += Math.max(0, c.card_limit || 0);
      if (
        due > 0 &&
        c.payment_status === 0 &&
        c.bill_due !== null &&
        c.bill_due !== undefined &&
        c.bill_due > 0
      ) {
        const daysLeft = computeDaysUntilDueDay(c.bill_due, {
          year,
          monthIndex,
          dayOfMonth,
        });
        if (Number.isFinite(daysLeft)) {
          if (minDaysUntilCardDue === null || daysLeft < minDaysUntilCardDue) {
            minDaysUntilCardDue = daysLeft;
          }
          if (daysLeft <= URGENT_CARD_DUE_DAYS) {
            rawUrgent += 1;
          } else if (daysLeft <= ALERT_CARD_DUE_DAYS) {
            rawAlert += 1;
          }
        }
      }
    }
    if (input.totalCardDue === undefined) totalCardDue = rawDue;
    if (input.totalCreditLimit === undefined) totalCreditLimit = rawLimit;
    if (input.urgentCardCount === undefined && input.overdueCardCount === undefined) {
      urgentCardCount = rawUrgent;
    }
    if (input.alertCardCount === undefined) {
      alertCardCount = rawAlert;
    }
  }

  const cardUtilizationPct =
    totalCreditLimit > 0 ? Math.min(200, (totalCardDue / totalCreditLimit) * 100) : 0;

  // Portfolio P&L (convert USD P&L to INR before combining across currencies)
  const fxRateInr =
    typeof input.latestFxRateInr === "number" &&
    Number.isFinite(input.latestFxRateInr) &&
    input.latestFxRateInr > 0
      ? input.latestFxRateInr
      : DEFAULT_USD_INR_FX_RATE;
  let netPortfolioPnl = 0;
  let hasPortfolioData = false;
  if (input.inNetPnl !== undefined || input.usNetPnl !== undefined) {
    netPortfolioPnl = (input.inNetPnl ?? 0) + (input.usNetPnl ?? 0) * fxRateInr;
    hasPortfolioData =
      (input.inNetPnl ?? 0) !== 0 ||
      (input.usNetPnl ?? 0) !== 0 ||
      (input.topStrategyReturnPct ?? null) !== null;
  } else if (input.strategy_trades?.length) {
    const derived = computeSimpleTradesPnl(
      input.strategy_trades,
      input.strategy_holdings_cmp ?? []
    );
    netPortfolioPnl = derived.netPnl;
    hasPortfolioData = derived.hasData;
  }

  const topStrategyReturnPct = input.topStrategyReturnPct ?? null;

  // Vouchers
  let totalVoucherBalance = input.totalVoucherBalance ?? 0;
  if (input.totalVoucherBalance === undefined && input.notes_and_vouchers?.length) {
    for (const nv of input.notes_and_vouchers) {
      if (nv.is_deleted || nv.kind !== "voucher") continue;
      totalVoucherBalance += Math.max(0, nv.remaining_amount || 0);
    }
  }

  // Daily ledger spend spike
  let todayDailySpend = input.todayDailySpend ?? 0;
  let monthDailySpend = input.monthDailySpend ?? 0;
  if (
    input.todayDailySpend === undefined &&
    input.monthDailySpend === undefined &&
    input.daily_ledger_entries?.length
  ) {
    for (const e of input.daily_ledger_entries) {
      if (e.is_deleted) continue;
      if (input.todayDateStr && e.date_str === input.todayDateStr) {
        todayDailySpend += Math.max(0, e.amount || 0);
      }
      if (input.currentMonthLabel && e.month_label === input.currentMonthLabel) {
        monthDailySpend += Math.max(0, e.amount || 0);
      }
    }
  }

  const avgDailySpend = dayOfMonth > 1 ? (monthDailySpend - todayDailySpend) / (dayOfMonth - 1) : 0;
  const computedSpendSpike =
    todayDailySpend >= SPEND_SPIKE_ABS_THRESHOLD ||
    (avgDailySpend > 0 && todayDailySpend >= avgDailySpend * 2 && todayDailySpend >= 500);

  return {
    todayDayOfMonth: dayOfMonth,
    unpaidCount,
    unpaidAmount,
    paidCount,
    totalCardDue,
    totalCreditLimit,
    cardUtilizationPct,
    overdueCardCount: urgentCardCount,
    urgentCardCount,
    alertCardCount,
    minDaysUntilCardDue,
    netPortfolioPnl,
    hasPortfolioData,
    topStrategyReturnPct,
    totalVoucherBalance,
    highVoucherBalance: totalVoucherBalance >= HIGH_VOUCHER_BALANCE_THRESHOLD,
    todayDailySpend,
    monthDailySpend,
    hasSpendSpike: input.hasSpendSpike ?? computedSpendSpike,
    streakMonths: input.streakMonths ?? 0,
    isWithinBudget: input.isWithinBudget ?? true,
    pendingSyncCount: input.pendingSyncCount ?? 0,
    isOnline: input.isOnline ?? true,
    isSyncing: input.isSyncing ?? false,
  };
}

/**
 * Pure emotion resolver in strict priority order:
 * thinking -> urgent -> alert -> cautious -> bullish -> dip -> proud -> calm
 */
export function computeArthaMood(
  telemetry: ArthaTelemetryInput,
  aiState: ArthaAiState = {}
): ArthaMood {
  // 1. thinking
  if (aiState.isLoading) {
    return "thinking";
  }

  const t = resolveArthaTelemetry(telemetry);

  // 2. urgent — due <= 1 day, utilization >= 75%, or unpaid bills late in month (day >= 26)
  if (
    t.urgentCardCount > 0 ||
    t.cardUtilizationPct >= URGENT_CARD_UTILIZATION_PCT ||
    (t.todayDayOfMonth >= URGENT_BILL_DAY_OF_MONTH && t.unpaidCount > 0)
  ) {
    return "urgent";
  }

  // 3. alert — AI error, due in 2–5 days, utilization >= 45%, or unpaid bills day >= 20
  if (
    Boolean(aiState.error) ||
    t.alertCardCount > 0 ||
    t.cardUtilizationPct >= ALERT_CARD_UTILIZATION_PCT ||
    (t.todayDayOfMonth >= ALERT_BILL_DAY_OF_MONTH && t.unpaidCount > 0)
  ) {
    return "alert";
  }

  // 4. cautious — real spend alerts or stale pending queue (routine offline edits stay calm/bullish)
  if (
    t.hasSpendSpike ||
    !t.isWithinBudget ||
    t.pendingSyncCount >= STALE_PENDING_SYNC_THRESHOLD
  ) {
    return "cautious";
  }

  // 5. bullish
  if (
    t.netPortfolioPnl > 0 ||
    (!t.hasPortfolioData && (t.topStrategyReturnPct ?? 0) > 0)
  ) {
    return "bullish";
  }

  // 6. dip
  if (
    t.netPortfolioPnl < 0 ||
    (!t.hasPortfolioData && (t.topStrategyReturnPct ?? 0) < 0)
  ) {
    return "dip";
  }

  // 7. proud
  if (
    t.streakMonths >= 1 ||
    (t.paidCount > 0 && t.unpaidCount === 0) ||
    t.totalVoucherBalance >= 5000
  ) {
    return "proud";
  }

  // 8. calm
  return "calm";
}

export function isArthaPersona(value: unknown): value is ArthaPersona {
  return value === "solo_him" || value === "solo_her" || value === "couple";
}

export function getStoredArthaPersona(): ArthaPersona {
  if (typeof window === "undefined") return DEFAULT_ARTHA_PERSONA;
  try {
    const raw = window.localStorage.getItem(ARTHA_PERSONA_STORAGE_KEY);
    return isArthaPersona(raw) ? raw : DEFAULT_ARTHA_PERSONA;
  } catch {
    return DEFAULT_ARTHA_PERSONA;
  }
}

export function setStoredArthaPersona(persona: ArthaPersona): ArthaPersona {
  const safe = isArthaPersona(persona) ? persona : DEFAULT_ARTHA_PERSONA;
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(ARTHA_PERSONA_STORAGE_KEY, safe);
      window.dispatchEvent(new CustomEvent(ARTHA_PERSONA_EVENT, { detail: safe }));
    } catch {
      // Ignore storage quota errors
    }
  }
  return safe;
}
