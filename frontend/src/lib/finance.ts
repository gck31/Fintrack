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

  if (!hasUserToggles) {
    return {
      modes,
      isDynamic: false,
      paidExpenseCount: monthRows.filter((r) => r.is_paid === 1).length,
    };
  }

  const paidExpenseIds = new Set(monthRows.filter((r) => r.is_paid === 1).map((r) => r.expense_id));
  const paidExpenses = expenses.filter((e) => e.is_deleted === 0 && paidExpenseIds.has(e.id));

  const computed = modes.map((mode) => {
    let used = 0;
    let count = 0;
    for (const exp of paidExpenses) {
      if (expenseMatchesMode(exp, mode.name)) {
        used += exp.amount;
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
    paidExpenseCount: paidExpenses.length,
  };
}

export async function syncPaymentModesForMonthInDexie(month: string): Promise<void> {
  const [modes, expenses, monthlyRecords] = await Promise.all([
    db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
    db.expenses.where("is_deleted").equals(0).toArray(),
    db.monthly_records.where("is_deleted").equals(0).toArray(),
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
  const coreExpenses = expenses.filter((e) => e.is_deleted === 0 && e.active === 1);
  const paidByMonth = new Map<string, Set<string>>();

  for (const rec of monthlyRecords) {
    if (rec.is_deleted === 0 && rec.is_paid === 1) {
      let set = paidByMonth.get(rec.month);
      if (!set) {
        set = new Set<string>();
        paidByMonth.set(rec.month, set);
      }
      set.add(rec.expense_id);
    }
  }

  const defaultMonth = getDefaultMonth();
  const defaultIdx = months.indexOf(defaultMonth);
  const endIdx = defaultIdx >= 0 ? defaultIdx : months.length - 1;

  const coreSpendForMonth = (month: string): number => {
    const paidIds = paidByMonth.get(month);
    if (!paidIds) return 0;
    let sum = 0;
    for (const exp of coreExpenses) {
      if (paidIds.has(exp.id)) sum += exp.amount;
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
