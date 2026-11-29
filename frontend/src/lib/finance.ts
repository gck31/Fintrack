import {
  db,
  type ExpenseRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type PaymentModeRecord,
} from "./db";
import {
  INITIAL_MONTHS,
  getDefaultMonth,
  isValidMonthLabel,
  monthToSortOrder,
  nowUtcIso,
} from "./format";

export const SEED_BASELINE_TS = "2025-02-01T00:00:00.000Z";
export const CORE_BUDGET_CAP = 96810.25;
const ACTIVE_MONTH_STORAGE_KEY = "fintrack_active_month";

export function getStoredActiveMonth(): string {
  if (typeof window === "undefined") return getDefaultMonth();
  const saved = localStorage.getItem(ACTIVE_MONTH_STORAGE_KEY);
  if (saved && isValidMonthLabel(saved)) {
    return saved;
  }
  return getDefaultMonth();
}

export function setStoredActiveMonth(month: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(ACTIVE_MONTH_STORAGE_KEY, month);
  window.dispatchEvent(new CustomEvent("fintrack:month-changed", { detail: month }));
}

export function getSortedMonthLabels(monthsMeta: MonthMetaRecord[]): string[] {
  if (!monthsMeta.length) return [...INITIAL_MONTHS];
  return [...monthsMeta]
    .filter((m) => m.is_deleted === 0)
    .sort((a, b) => (a.sort_order || monthToSortOrder(a.month)) - (b.sort_order || monthToSortOrder(b.month)))
    .map((m) => m.month);
}

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export interface EffectiveMonthExpense {
  expense: ExpenseRecord;
  record: MonthlyRecord | undefined;
  effectiveAmount: number;
  isArchived: boolean;
  isPaid: boolean;
}

export function getEffectiveMonthExpenses(
  expenses: ExpenseRecord[],
  monthlyRecords: MonthlyRecord[],
  month: string
): EffectiveMonthExpense[] {
  const monthSort = monthToSortOrder(month);
  const recMap = new Map<string, MonthlyRecord>();
  for (const r of monthlyRecords) {
    if (r.month === month) {
      recMap.set(r.expense_id, r);
    }
  }

  const resolved: EffectiveMonthExpense[] = [];
  for (const exp of expenses) {
    if (exp.is_deleted === 1) continue;
    if (exp.ended_from_month && monthSort >= monthToSortOrder(exp.ended_from_month)) {
      continue;
    }
    const rec = recMap.get(exp.id);
    if (rec && rec.is_deleted === 1) continue;

    const effectiveAmount =
      rec && rec.amount !== null && rec.amount !== undefined ? rec.amount : exp.amount;
    resolved.push({
      expense: exp,
      record: rec,
      effectiveAmount: round2(effectiveAmount),
      isArchived: Boolean(rec?.is_archived),
      isPaid: Boolean(rec?.is_paid),
    });
  }
  return resolved;
}

export function expenseMatchesMode(expense: ExpenseRecord, modeName: string): boolean {
  const target = modeName.trim().toLowerCase();
  const expMode = (expense.mode || "").trim().toLowerCase();
  if (expMode) {
    return expMode === target;
  }
  const remarks = (expense.remarks || "").trim().toLowerCase();
  return remarks === target;
}

export interface DynamicModeResult {
  modes: PaymentModeRecord[];
  isDynamic: boolean;
  paidExpenseCount: number;
}

const TX_OFFSET_PREFIX = "fintrack_mode_tx_offset_";

export function getModeTxOffset(month: string, modeId: string): number {
  if (typeof window === "undefined") return 0;
  const raw = localStorage.getItem(`${TX_OFFSET_PREFIX}${month}_${modeId}`);
  const parsed = raw ? parseInt(raw, 10) : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
}

export function setModeTxOffset(month: string, modeId: string, offset: number): void {
  if (typeof window === "undefined") return;
  if (offset === 0) {
    localStorage.removeItem(`${TX_OFFSET_PREFIX}${month}_${modeId}`);
  } else {
    localStorage.setItem(`${TX_OFFSET_PREFIX}${month}_${modeId}`, String(offset));
  }
}

export function computeDynamicModesForMonth(
  modes: PaymentModeRecord[],
  expenses: ExpenseRecord[],
  monthlyRecords: MonthlyRecord[],
  month: string
): DynamicModeResult {
  const monthRows = monthlyRecords.filter((r) => r.month === month && r.is_deleted === 0);
  const hasUserToggles = monthRows.some((r) => r.updated_at > SEED_BASELINE_TS);
  const effectiveItems = getEffectiveMonthExpenses(expenses, monthlyRecords, month).filter(
    (item) => !item.isArchived && item.isPaid
  );

  if (!hasUserToggles) {
    return {
      modes,
      isDynamic: false,
      paidExpenseCount: effectiveItems.length,
    };
  }

  const computed = modes.map((mode) => {
    let used = 0;
    let count = 0;
    for (const item of effectiveItems) {
      if (expenseMatchesMode(item.expense, mode.name)) {
        used += item.effectiveAmount;
        count += 1;
      }
    }
    const roundedUsed = round2(used);
    const remaining =
      mode.monthly_limit > 0 ? Math.max(0, round2(mode.monthly_limit - roundedUsed)) : 0;
    const manualOffset = getModeTxOffset(month, mode.id);

    return {
      ...mode,
      amount_used: roundedUsed,
      remaining_balance: remaining,
      tx_count: Math.max(0, count + manualOffset),
    };
  });

  return {
    modes: computed,
    isDynamic: true,
    paidExpenseCount: effectiveItems.length,
  };
}

export async function syncPaymentModesForMonthInDexie(month: string): Promise<void> {
  const [modes, expenses, monthlyRecords] = await Promise.all([
    db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
    db.expenses.where("is_deleted").equals(0).toArray(),
    db.monthly_records.toArray(),
  ]);

  const result = computeDynamicModesForMonth(modes, expenses, monthlyRecords, month);
  if (!result.isDynamic) return;

  const ts = nowUtcIso();
  const changed: PaymentModeRecord[] = [];
  for (let i = 0; i < result.modes.length; i++) {
    const next = result.modes[i];
    const prev = modes[i];
    if (
      next.amount_used !== prev.amount_used ||
      next.remaining_balance !== prev.remaining_balance ||
      next.tx_count !== prev.tx_count
    ) {
      changed.push({ ...next, updated_at: ts, _dirty: 1 });
    }
  }
  if (changed.length > 0) {
    await db.payment_modes.bulkPut(changed);
  }
}

export interface BudgetStreakInfo {
  streakMonths: number;
  currentMonthSpend: number;
  isWithinBudget: boolean;
  cap: number;
}

export function computeBudgetStreak(
  expenses: ExpenseRecord[],
  monthlyRecords: MonthlyRecord[],
  orderedMonths?: string[]
): BudgetStreakInfo {
  const months = orderedMonths && orderedMonths.length ? orderedMonths : [...INITIAL_MONTHS];
  const defaultMonth = getDefaultMonth();
  const defaultIdx = months.indexOf(defaultMonth);
  const endIdx = defaultIdx >= 0 ? defaultIdx : months.length - 1;

  const coreSpendForMonth = (month: string): number => {
    const items = getEffectiveMonthExpenses(expenses, monthlyRecords, month);
    let sum = 0;
    for (const item of items) {
      if (!item.isArchived && item.isPaid && item.expense.active === 1) {
        sum += item.effectiveAmount;
      }
    }
    return round2(sum);
  };

  let streak = 0;
  for (let i = endIdx; i >= 0; i--) {
    const spend = coreSpendForMonth(months[i]);
    if (spend > 0 && spend <= CORE_BUDGET_CAP) {
      streak += 1;
    } else {
      break;
    }
  }

  const currentSpend = coreSpendForMonth(months[endIdx] || defaultMonth);
  return {
    streakMonths: streak,
    currentMonthSpend: currentSpend,
    isWithinBudget: currentSpend <= CORE_BUDGET_CAP,
    cap: CORE_BUDGET_CAP,
  };
}
