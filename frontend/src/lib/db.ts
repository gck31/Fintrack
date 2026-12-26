import Dexie, { type Table } from "dexie";
import { getNextMonthLabel, monthToSortOrder, nowUtcIso } from "./format";
import { advanceBillingDate } from "./subscriptions";

export interface ExpenseRecord {
  id: string;
  row_order: number;
  expense: string;
  category: string;
  amount: number;
  mode: string;
  charges: number;
  active: number; // 0=Paused, 1=Core Active, 2=Periodic/Investment
  remarks: string;
  renewal_note: string;
  ended_from_month?: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface MonthlyRecord {
  id: string;
  expense_id: string;
  month: string;
  is_paid: number;
  status: string;
  amount?: number | null;
  is_archived?: number;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface CreditCardRecord {
  id: string;
  row_order: number;
  card: string;
  type: string;
  network: string;
  card_limit: number;
  status: string;
  statement_gen: number | null;
  bill_due: number | null;
  amount_due: number;
  payment_status: number;
  payment_date: string;
  card_visual_theme: string;
  image_url: string;
  annual_fee: string;
  fee_waiver_rule: string;
  reward_rate_summary: string;
  key_perks: string;
  fine_print_decoded: string;
  last_fetched_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface CardPaymentLogRecord {
  id: string;
  card_id: string;
  card_name: string;
  amount_paid: number;
  billing_month: string;
  paid_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface MonthMetaRecord {
  id: string;
  month: string;
  sort_order: number;
  status: "open" | "settled" | string;
  settled_at: string;
  rollover_summary: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface PaymentModeRecord {
  id: string;
  row_order: number;
  name: string;
  type: string;
  monthly_limit: number;
  amount_used: number;
  remaining_balance: number;
  tx_count: number;
  notes: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface NoteVoucherRecord {
  id: string;
  row_order: number;
  kind: "cashback_rule" | "card_note" | "voucher" | string;
  title: string;
  content: string;
  total_amount: number;
  used_amount: number;
  remaining_amount: number;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface TagColorRecord {
  id: string;
  tag_name: string;
  tag_type: "mode" | "remark" | string;
  color_hex: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface CustomPrepaymentItem {
  month: number;
  amount: number;
}

export interface LoanProfileRecord {
  id: string;
  row_order: number;
  name: string;
  principal: number;
  annual_rate: number;
  tenure_months: number;
  schedule_view: "monthly" | "yearly" | string;
  parked_pool_amount: number;
  expected_park_return_pct: number;
  custom_prepayments: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface GoalProfileRecord {
  id: string;
  row_order: number;
  name: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface GoalValueLogItem {
  yearLabel: string;
  value: number;
  updatedAt: string;
}

export interface GoalRecord {
  id: string;
  profile_id: string;
  row_order: number;
  title: string;
  target_amount: number;
  current_value: number;
  target_years: number;
  is_actively_investing: boolean;
  monthly_sip: number;
  value_logs: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface WalletHistoryLogRecord {
  id: string;
  voucher_id: string;
  wallet_name: string;
  previous_balance: number;
  new_balance: number;
  delta: number;
  month_label: string;
  note: string;
  changed_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface DailyLedgerRecord {
  id: string;
  month_label: string;
  year: number;
  month_num: number;
  created_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface DailyLedgerPinRecord {
  id: string;
  month_label: string;
  category_key: string;
  category_label: string;
  icon_key: string;
  color_hex: string;
  sort_order: number;
  is_pinned: number;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface DailyLedgerEntryRecord {
  id: string;
  month_label: string;
  date_str: string;
  day_num: number;
  category_key: string;
  category_label: string;
  icon_key: string;
  color_hex: string;
  amount: number;
  note: string;
  entry_order: number;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export type StrategyMarket = "IN" | "US";
export type StrategyCurrency = "INR" | "USD";
export type StrategyStatus = "active" | "paused" | "completed";
export type StrategyTradeAction = "BUY" | "TOP_UP" | "PARTIAL_EXIT" | "FULL_EXIT" | "DIVIDEND";
export type StrategyPriceSource = "yfinance" | "indianapi" | "twelvedata" | "manual";

export interface InvestmentStrategyRecord {
  id: string;
  name: string;
  source_group: string;
  broker: string;
  market: StrategyMarket | string;
  currency: StrategyCurrency | string;
  strategy_type: string;
  target_budget: number | null;
  per_stock_allocation: number | null;
  review_end_date: string | null;
  status: StrategyStatus | string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface StrategyTradeRecord {
  id: string;
  strategy_id: string;
  ticker: string;
  stock_name?: string;
  action: StrategyTradeAction | string;
  quantity: number;
  price: number;
  fx_rate_inr: number | null;
  trade_date: string;
  note: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface StrategyHoldingCmpRecord {
  id: string;
  strategy_id: string;
  ticker: string;
  market: StrategyMarket | string;
  currency: StrategyCurrency | string;
  cmp: number;
  sector?: string;
  price_source: StrategyPriceSource | string;
  price_updated_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface SubscriptionRecord {
  id: string;
  name: string;
  category: string;
  amount: number;
  currency: "INR" | "USD" | string;
  billing_cycle:
    | "weekly"
    | "monthly"
    | "quarterly"
    | "semi_annual"
    | "annual"
    | "custom_months"
    | string;
  custom_interval_months: number | null;
  next_billing_date: string | null;
  auto_renew: number;
  payment_source: string | null;
  status: "active" | "paused" | "cancelled" | string;
  notes: string | null;
  created_at: string;
  updated_at: string;
  is_deleted: number;
  _dirty?: number;
}

export interface SyncMetaRecord {
  key: string;
  value: string;
}

class FinTrackDB extends Dexie {
  expenses!: Table<ExpenseRecord, string>;
  monthly_records!: Table<MonthlyRecord, string>;
  credit_cards!: Table<CreditCardRecord, string>;
  card_payment_logs!: Table<CardPaymentLogRecord, string>;
  months_meta!: Table<MonthMetaRecord, string>;
  payment_modes!: Table<PaymentModeRecord, string>;
  notes_and_vouchers!: Table<NoteVoucherRecord, string>;
  tag_colors!: Table<TagColorRecord, string>;
  loan_profiles!: Table<LoanProfileRecord, string>;
  goal_profiles!: Table<GoalProfileRecord, string>;
  goals!: Table<GoalRecord, string>;
  wallet_history_logs!: Table<WalletHistoryLogRecord, string>;
  daily_ledgers!: Table<DailyLedgerRecord, string>;
  daily_ledger_pins!: Table<DailyLedgerPinRecord, string>;
  daily_ledger_entries!: Table<DailyLedgerEntryRecord, string>;
  investment_strategies!: Table<InvestmentStrategyRecord, string>;
  strategy_trades!: Table<StrategyTradeRecord, string>;
  strategy_holdings_cmp!: Table<StrategyHoldingCmpRecord, string>;
  subscriptions!: Table<SubscriptionRecord, string>;
  sync_meta!: Table<SyncMetaRecord, string>;

  constructor() {
    super("fintrack_local_db");
    const storesV3 = {
      expenses: "id, row_order, category, active, updated_at, is_deleted, _dirty",
      monthly_records: "id, [expense_id+month], expense_id, month, updated_at, is_deleted, _dirty",
      credit_cards: "id, row_order, network, payment_status, updated_at, is_deleted, _dirty",
      card_payment_logs: "id, card_id, billing_month, paid_at, updated_at, is_deleted, _dirty",
      months_meta: "id, &month, sort_order, status, updated_at, is_deleted, _dirty",
      payment_modes: "id, row_order, type, updated_at, is_deleted, _dirty",
      notes_and_vouchers: "id, row_order, kind, updated_at, is_deleted, _dirty",
      tag_colors: "id, &tag_name, tag_type, updated_at, is_deleted, _dirty",
      sync_meta: "key",
    };
    const storesV5 = {
      ...storesV3,
      loan_profiles: "id, row_order, name, updated_at, is_deleted, _dirty",
      goal_profiles: "id, row_order, name, updated_at, is_deleted, _dirty",
      goals: "id, profile_id, row_order, updated_at, is_deleted, _dirty",
    };
    const storesV6 = {
      ...storesV5,
      wallet_history_logs: "id, voucher_id, changed_at, updated_at, is_deleted, _dirty",
    };
    const storesV7 = {
      ...storesV6,
      daily_ledgers: "id, &month_label, year, month_num, updated_at, is_deleted, _dirty",
      daily_ledger_pins:
        "id, month_label, [month_label+category_key], sort_order, updated_at, is_deleted, _dirty",
      daily_ledger_entries:
        "id, month_label, date_str, [month_label+day_num], category_key, entry_order, updated_at, is_deleted, _dirty",
    };
    const storesV8 = {
      ...storesV7,
      investment_strategies:
        "id, sort_order, source_group, market, status, updated_at, is_deleted, _dirty",
      strategy_trades:
        "id, strategy_id, ticker, [strategy_id+ticker], trade_date, updated_at, is_deleted, _dirty",
      strategy_holdings_cmp:
        "id, strategy_id, [strategy_id+ticker], ticker, market, updated_at, is_deleted, _dirty",
    };
    const storesV9 = {
      ...storesV8,
    };
    const storesV10 = {
      ...storesV9,
      subscriptions:
        "id, status, billing_cycle, next_billing_date, updated_at, _dirty, is_deleted",
    };
    this.version(1).stores({
      expenses: "id, row_order, category, active, updated_at, is_deleted, _dirty",
      monthly_records: "id, [expense_id+month], expense_id, month, updated_at, is_deleted, _dirty",
      credit_cards: "id, row_order, network, payment_status, updated_at, is_deleted, _dirty",
      payment_modes: "id, row_order, type, updated_at, is_deleted, _dirty",
      notes_and_vouchers: "id, row_order, kind, updated_at, is_deleted, _dirty",
      sync_meta: "key",
    });
    this.version(2).stores({
      expenses: "id, row_order, category, active, updated_at, is_deleted, _dirty",
      monthly_records: "id, [expense_id+month], expense_id, month, updated_at, is_deleted, _dirty",
      credit_cards: "id, row_order, network, payment_status, updated_at, is_deleted, _dirty",
      card_payment_logs: "id, card_id, billing_month, paid_at, updated_at, is_deleted, _dirty",
      months_meta: "id, &month, sort_order, status, updated_at, is_deleted, _dirty",
      payment_modes: "id, row_order, type, updated_at, is_deleted, _dirty",
      notes_and_vouchers: "id, row_order, kind, updated_at, is_deleted, _dirty",
      sync_meta: "key",
    });
    this.version(3).stores(storesV3);
    this.version(4).stores(storesV3);
    this.version(5).stores(storesV5);
    this.version(6).stores(storesV6);
    this.version(7).stores(storesV7);
    this.version(8).stores(storesV8);
    this.version(9).stores(storesV9);
    this.version(10).stores(storesV10);
  }
}

export const db = new FinTrackDB();

function round2(val: number): number {
  return Math.round(val * 100) / 100;
}

export async function toggleMonthlyPaidLocal(
  expenseId: string,
  month: string,
  fallbackAmount = 0
): Promise<MonthlyRecord> {
  const existing = await db.monthly_records
    .where("[expense_id+month]")
    .equals([expenseId, month])
    .first();

  const ts = nowUtcIso();
  if (existing) {
    const nextPaid = existing.is_paid ? 0 : 1;
    const updated: MonthlyRecord = {
      ...existing,
      is_paid: nextPaid,
      status: nextPaid ? "Done" : "Pending",
      amount: existing.amount ?? fallbackAmount,
      is_archived: existing.is_archived ?? 0,
      updated_at: ts,
      is_deleted: 0,
      _dirty: 1,
    };
    await db.monthly_records.put(updated);
    return updated;
  }

  const created: MonthlyRecord = {
    id: `mr-${expenseId}-${month.toLowerCase()}`,
    expense_id: expenseId,
    month,
    is_paid: 1,
    status: "Done",
    amount: round2(fallbackAmount),
    is_archived: 0,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.monthly_records.put(created);
  return created;
}

export async function updateMonthlyAmountLocal(
  expense: ExpenseRecord,
  month: string,
  newAmount: number
): Promise<MonthlyRecord> {
  const existing = await db.monthly_records
    .where("[expense_id+month]")
    .equals([expense.id, month])
    .first();

  const ts = nowUtcIso();
  const cleanAmount = Math.max(0, round2(newAmount));
  if (existing) {
    const updated: MonthlyRecord = {
      ...existing,
      amount: cleanAmount,
      is_archived: existing.is_archived ?? 0,
      updated_at: ts,
      is_deleted: 0,
      _dirty: 1,
    };
    await db.monthly_records.put(updated);
    return updated;
  }

  const created: MonthlyRecord = {
    id: `mr-${expense.id}-${month.toLowerCase()}`,
    expense_id: expense.id,
    month,
    is_paid: 0,
    status: "Pending",
    amount: cleanAmount,
    is_archived: 0,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.monthly_records.put(created);
  return created;
}

export async function toggleMonthlyArchiveLocal(
  expense: ExpenseRecord,
  month: string,
  archived: boolean
): Promise<MonthlyRecord> {
  const existing = await db.monthly_records
    .where("[expense_id+month]")
    .equals([expense.id, month])
    .first();

  const ts = nowUtcIso();
  if (existing) {
    const updated: MonthlyRecord = {
      ...existing,
      amount: existing.amount ?? expense.amount,
      is_archived: archived ? 1 : 0,
      updated_at: ts,
      is_deleted: 0,
      _dirty: 1,
    };
    await db.monthly_records.put(updated);
    return updated;
  }

  const created: MonthlyRecord = {
    id: `mr-${expense.id}-${month.toLowerCase()}`,
    expense_id: expense.id,
    month,
    is_paid: 0,
    status: "Pending",
    amount: expense.amount,
    is_archived: archived ? 1 : 0,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.monthly_records.put(created);
  return created;
}

export async function deleteExpenseForMonthOnlyLocal(
  expense: ExpenseRecord,
  month: string
): Promise<void> {
  const existing = await db.monthly_records
    .where("[expense_id+month]")
    .equals([expense.id, month])
    .first();
  const ts = nowUtcIso();
  if (existing) {
    await db.monthly_records.put({
      ...existing,
      is_deleted: 1,
      updated_at: ts,
      _dirty: 1,
    });
    return;
  }
  await db.monthly_records.put({
    id: `mr-${expense.id}-${month.toLowerCase()}`,
    expense_id: expense.id,
    month,
    is_paid: 0,
    status: "Pending",
    amount: expense.amount,
    is_archived: 0,
    updated_at: ts,
    is_deleted: 1,
    _dirty: 1,
  });
}

export async function deleteExpenseFromMonthOnwardLocal(
  expense: ExpenseRecord,
  fromMonth: string
): Promise<void> {
  const ts = nowUtcIso();
  const cutoffSort = monthToSortOrder(fromMonth);
  const existingRecords = await db.monthly_records
    .where("expense_id")
    .equals(expense.id)
    .toArray();

  const toDelete: MonthlyRecord[] = [];
  let hasSelectedMonthRow = false;
  for (const r of existingRecords) {
    if (r.month === fromMonth) hasSelectedMonthRow = true;
    if (monthToSortOrder(r.month) >= cutoffSort && r.is_deleted === 0) {
      toDelete.push({
        ...r,
        is_deleted: 1,
        updated_at: ts,
        _dirty: 1,
      });
    }
  }
  if (!hasSelectedMonthRow) {
    toDelete.push({
      id: `mr-${expense.id}-${fromMonth.toLowerCase()}`,
      expense_id: expense.id,
      month: fromMonth,
      is_paid: 0,
      status: "Pending",
      amount: expense.amount,
      is_archived: 0,
      updated_at: ts,
      is_deleted: 1,
      _dirty: 1,
    });
  }

  await db.transaction("rw", [db.expenses, db.monthly_records], async () => {
    await db.expenses.put({
      ...expense,
      ended_from_month: fromMonth,
      updated_at: ts,
      _dirty: 1,
    });
    if (toDelete.length > 0) {
      await db.monthly_records.bulkPut(toDelete);
    }
  });
}

export async function saveExpenseLocal(item: ExpenseRecord): Promise<void> {
  await db.expenses.put({
    ...item,
    ended_from_month: item.ended_from_month || "",
    updated_at: nowUtcIso(),
    _dirty: 1,
  });
}

export async function saveCreditCardLocal(item: CreditCardRecord): Promise<void> {
  await db.credit_cards.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function logCardPaymentLocal(
  card: CreditCardRecord,
  amountPaid: number,
  billingMonth: string
): Promise<CardPaymentLogRecord> {
  const ts = nowUtcIso();
  const todayLabel = new Date().toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const logEntry: CardPaymentLogRecord = {
    id: `cpl-${card.id}-${Date.now()}`,
    card_id: card.id,
    card_name: card.card,
    amount_paid: round2(amountPaid),
    billing_month: billingMonth,
    paid_at: ts,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };

  await db.transaction("rw", [db.card_payment_logs, db.credit_cards], async () => {
    await db.card_payment_logs.put(logEntry);
    await db.credit_cards.put({
      ...card,
      amount_due: 0,
      payment_status: 1,
      payment_date: todayLabel,
      updated_at: ts,
      _dirty: 1,
    });
  });

  return logEntry;
}

export async function resetCardsBillingCycleLocal(targetCardId?: string): Promise<void> {
  const ts = nowUtcIso();
  const cards = targetCardId
    ? await db.credit_cards.where("id").equals(targetCardId).toArray()
    : await db.credit_cards.where("is_deleted").equals(0).toArray();

  if (!cards.length) return;
  await db.credit_cards.bulkPut(
    cards.map((c) => ({
      ...c,
      payment_status: 0,
      payment_date: "",
      updated_at: ts,
      _dirty: 1,
    }))
  );
}

export interface RolloverItemOverride {
  amount: number;
  isArchived: boolean;
}

export async function settleAndRolloverMonthLocal(
  activeMonth: string,
  rolloverOverrides?: Record<string, RolloverItemOverride>
): Promise<{
  settledMonth: string;
  nextMonth: string;
  createdRecordsCount: number;
  paidCount: number;
  pendingCount: number;
}> {
  const ts = nowUtcIso();
  const nextMonth = getNextMonthLabel(activeMonth);
  const activeSort = monthToSortOrder(activeMonth);
  const nextSort = monthToSortOrder(nextMonth);

  const [expenses, monthlyRecords, monthsMeta] = await Promise.all([
    db.expenses.where("is_deleted").equals(0).toArray(),
    db.monthly_records.toArray(),
    db.months_meta.where("is_deleted").equals(0).toArray(),
  ]);

  const activeMap = new Map<string, MonthlyRecord>();
  const nextMap = new Map<string, MonthlyRecord>();
  for (const r of monthlyRecords) {
    if (r.month === activeMonth) activeMap.set(r.expense_id, r);
    if (r.month === nextMonth) nextMap.set(r.expense_id, r);
  }

  let paidCount = 0;
  let pendingCount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;

  const activeTierExpenses = expenses.filter((e) => e.active === 1 || e.active === 2);

  for (const exp of activeTierExpenses) {
    if (exp.ended_from_month && activeSort >= monthToSortOrder(exp.ended_from_month)) {
      continue;
    }
    const rec = activeMap.get(exp.id);
    if (rec?.is_deleted === 1 || rec?.is_archived === 1) continue;
    const effAmt = rec?.amount !== null && rec?.amount !== undefined ? rec.amount : exp.amount;
    if (rec?.is_paid === 1) {
      paidCount += 1;
      paidAmount += effAmt;
    } else {
      pendingCount += 1;
      pendingAmount += effAmt;
    }
  }

  const summaryJson = JSON.stringify({
    paidCount,
    pendingCount,
    paidAmount: round2(paidAmount),
    pendingAmount: round2(pendingAmount),
  });

  const existingCurMeta = monthsMeta.find((m) => m.month === activeMonth);
  const settledMeta: MonthMetaRecord = existingCurMeta
    ? {
        ...existingCurMeta,
        status: "settled",
        settled_at: ts,
        rollover_summary: summaryJson,
        updated_at: ts,
        _dirty: 1,
      }
    : {
        id: `mm-${activeMonth.toLowerCase()}`,
        month: activeMonth,
        sort_order: activeSort,
        status: "settled",
        settled_at: ts,
        rollover_summary: summaryJson,
        updated_at: ts,
        is_deleted: 0,
        _dirty: 1,
      };

  const existingNextMeta = monthsMeta.find((m) => m.month === nextMonth);
  const nextMeta: MonthMetaRecord | null = existingNextMeta
    ? null
    : {
        id: `mm-${nextMonth.toLowerCase()}`,
        month: nextMonth,
        sort_order: nextSort,
        status: "open",
        settled_at: "",
        rollover_summary: "",
        updated_at: ts,
        is_deleted: 0,
        _dirty: 1,
      };

  const nextRecordsToWrite: MonthlyRecord[] = [];
  for (const exp of activeTierExpenses) {
    if (exp.ended_from_month && nextSort >= monthToSortOrder(exp.ended_from_month)) {
      continue;
    }
    const curRec = activeMap.get(exp.id);
    if (curRec?.is_deleted === 1) continue;

    const override = rolloverOverrides?.[exp.id];
    const carryAmount = override
      ? round2(override.amount)
      : curRec?.amount !== null && curRec?.amount !== undefined
      ? curRec.amount
      : exp.amount;
    const skipArchived = override ? override.isArchived : Boolean(curRec?.is_archived);
    const existingNext = nextMap.get(exp.id);

    if (skipArchived) {
      if (existingNext && existingNext.is_deleted === 0) {
        nextRecordsToWrite.push({
          ...existingNext,
          amount: carryAmount,
          is_archived: 1,
          updated_at: ts,
          _dirty: 1,
        });
      }
      continue;
    }

    if (!existingNext) {
      nextRecordsToWrite.push({
        id: `mr-${exp.id}-${nextMonth.toLowerCase()}`,
        expense_id: exp.id,
        month: nextMonth,
        is_paid: 0,
        status: "Pending",
        amount: carryAmount,
        is_archived: 0,
        updated_at: ts,
        is_deleted: 0,
        _dirty: 1,
      });
    } else if (existingNext.is_deleted === 0) {
      nextRecordsToWrite.push({
        ...existingNext,
        amount: carryAmount,
        is_archived: 0,
        updated_at: ts,
        _dirty: 1,
      });
    }
  }

  await db.transaction("rw", [db.months_meta, db.monthly_records], async () => {
    await db.months_meta.put(settledMeta);
    if (nextMeta) await db.months_meta.put(nextMeta);
    if (nextRecordsToWrite.length > 0) await db.monthly_records.bulkPut(nextRecordsToWrite);
  });

  return {
    settledMonth: activeMonth,
    nextMonth,
    createdRecordsCount: nextRecordsToWrite.length,
    paidCount,
    pendingCount,
  };
}

export async function savePaymentModeLocal(item: PaymentModeRecord): Promise<void> {
  await db.payment_modes.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function saveNoteVoucherLocal(item: NoteVoucherRecord): Promise<void> {
  await db.notes_and_vouchers.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function saveTagColorLocal(
  tagName: string,
  tagType: "mode" | "remark" | string,
  colorHex: string,
  existing?: TagColorRecord
): Promise<TagColorRecord> {
  const cleanName = tagName.trim();
  const slug = cleanName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "tag";
  const record: TagColorRecord = existing
    ? {
        ...existing,
        tag_type: tagType,
        color_hex: colorHex,
        updated_at: nowUtcIso(),
        is_deleted: 0,
        _dirty: 1,
      }
    : {
        id: `tc-${slug}`,
        tag_name: cleanName,
        tag_type: tagType,
        color_hex: colorHex,
        updated_at: nowUtcIso(),
        is_deleted: 0,
        _dirty: 1,
      };
  await db.tag_colors.put(record);
  return record;
}

export async function saveLoanProfileLocal(item: LoanProfileRecord): Promise<void> {
  await db.loan_profiles.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function deleteLoanProfileLocal(item: LoanProfileRecord): Promise<void> {
  await db.loan_profiles.put({ ...item, is_deleted: 1, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function saveGoalProfileLocal(item: GoalProfileRecord): Promise<void> {
  await db.goal_profiles.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function deleteGoalProfileLocal(profile: GoalProfileRecord): Promise<void> {
  const ts = nowUtcIso();
  const childGoals = await db.goals.where("profile_id").equals(profile.id).toArray();
  await db.transaction("rw", [db.goal_profiles, db.goals], async () => {
    await db.goal_profiles.put({ ...profile, is_deleted: 1, updated_at: ts, _dirty: 1 });
    if (childGoals.length > 0) {
      await db.goals.bulkPut(
        childGoals.map((g) => ({ ...g, is_deleted: 1, updated_at: ts, _dirty: 1 }))
      );
    }
  });
}

export async function saveGoalLocal(item: GoalRecord): Promise<void> {
  await db.goals.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function deleteGoalLocal(item: GoalRecord): Promise<void> {
  await db.goals.put({ ...item, is_deleted: 1, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function createWalletVoucherLocal(
  title: string,
  initialBalance: number,
  rowOrder: number,
  monthLabel: string,
  note = "Wallet created"
): Promise<NoteVoucherRecord> {
  const ts = nowUtcIso();
  const cleanTitle = title.trim() || "Wallet";
  const slug = cleanTitle.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "wallet";
  const bal = Math.max(0, round2(initialBalance));
  const voucher: NoteVoucherRecord = {
    id: `nv-voucher-${slug}-${Date.now().toString(36)}`,
    row_order: rowOrder,
    kind: "voucher",
    title: cleanTitle,
    content: `${cleanTitle} Wallet Balance`,
    total_amount: bal,
    used_amount: 0,
    remaining_amount: bal,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  const log: WalletHistoryLogRecord = {
    id: `whl-${voucher.id}-${Date.now().toString(36)}`,
    voucher_id: voucher.id,
    wallet_name: cleanTitle,
    previous_balance: 0,
    new_balance: bal,
    delta: bal,
    month_label: monthLabel,
    note,
    changed_at: ts,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.transaction("rw", [db.notes_and_vouchers, db.wallet_history_logs], async () => {
    await db.notes_and_vouchers.put(voucher);
    await db.wallet_history_logs.put(log);
  });
  return voucher;
}

export async function updateWalletBalanceLocal(
  voucher: NoteVoucherRecord,
  nextBalance: number,
  monthLabel: string,
  note = ""
): Promise<void> {
  const ts = nowUtcIso();
  const prevBal = round2(voucher.remaining_amount);
  const cleanNew = Math.max(0, round2(nextBalance));
  const nextTotal = Math.max(voucher.total_amount, cleanNew);
  const nextUsed = Math.max(0, round2(nextTotal - cleanNew));
  const delta = round2(cleanNew - prevBal);

  const updatedVoucher: NoteVoucherRecord = {
    ...voucher,
    total_amount: nextTotal,
    used_amount: nextUsed,
    remaining_amount: cleanNew,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  const log: WalletHistoryLogRecord = {
    id: `whl-${voucher.id}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 5)}`,
    voucher_id: voucher.id,
    wallet_name: voucher.title,
    previous_balance: prevBal,
    new_balance: cleanNew,
    delta,
    month_label: monthLabel,
    note: note.trim() || (delta >= 0 ? "Balance topped up" : "Wallet spend"),
    changed_at: ts,
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.transaction("rw", [db.notes_and_vouchers, db.wallet_history_logs], async () => {
    await db.notes_and_vouchers.put(updatedVoucher);
    await db.wallet_history_logs.put(log);
  });
}

export async function deleteWalletVoucherLocal(voucher: NoteVoucherRecord): Promise<void> {
  const ts = nowUtcIso();
  await db.notes_and_vouchers.put({
    ...voucher,
    is_deleted: 1,
    updated_at: ts,
    _dirty: 1,
  });
}

export async function saveDailyLedgerLocal(item: DailyLedgerRecord): Promise<DailyLedgerRecord> {
  const next: DailyLedgerRecord = { ...item, updated_at: nowUtcIso(), _dirty: 1 };
  await db.daily_ledgers.put(next);
  return next;
}

export async function saveDailyLedgerPinLocal(item: DailyLedgerPinRecord): Promise<DailyLedgerPinRecord> {
  const next: DailyLedgerPinRecord = { ...item, updated_at: nowUtcIso(), _dirty: 1 };
  await db.daily_ledger_pins.put(next);
  return next;
}

export async function saveDailyLedgerPinsBulkLocal(items: DailyLedgerPinRecord[]): Promise<void> {
  if (!items.length) return;
  const ts = nowUtcIso();
  await db.daily_ledger_pins.bulkPut(items.map((item) => ({ ...item, updated_at: ts, _dirty: 1 })));
}

export async function saveDailyLedgerEntryLocal(
  item: DailyLedgerEntryRecord
): Promise<DailyLedgerEntryRecord> {
  const next: DailyLedgerEntryRecord = {
    ...item,
    amount: Math.max(0, round2(item.amount)),
    updated_at: nowUtcIso(),
    _dirty: 1,
  };
  await db.daily_ledger_entries.put(next);
  return next;
}

export async function deleteDailyLedgerEntryLocal(item: DailyLedgerEntryRecord): Promise<void> {
  await db.daily_ledger_entries.put({
    ...item,
    is_deleted: 1,
    updated_at: nowUtcIso(),
    _dirty: 1,
  });
}

export async function saveInvestmentStrategyLocal(
  item: InvestmentStrategyRecord
): Promise<InvestmentStrategyRecord> {
  const next: InvestmentStrategyRecord = {
    ...item,
    updated_at: nowUtcIso(),
    _dirty: 1,
  };
  await db.investment_strategies.put(next);
  return next;
}

export async function deleteInvestmentStrategyLocal(
  strategy: InvestmentStrategyRecord
): Promise<void> {
  const ts = nowUtcIso();
  const [childTrades, childCmps] = await Promise.all([
    db.strategy_trades.where("strategy_id").equals(strategy.id).toArray(),
    db.strategy_holdings_cmp.where("strategy_id").equals(strategy.id).toArray(),
  ]);
  await db.transaction(
    "rw",
    [db.investment_strategies, db.strategy_trades, db.strategy_holdings_cmp],
    async () => {
      await db.investment_strategies.put({
        ...strategy,
        is_deleted: 1,
        updated_at: ts,
        _dirty: 1,
      });
      if (childTrades.length > 0) {
        await db.strategy_trades.bulkPut(
          childTrades.map((t) => ({ ...t, is_deleted: 1, updated_at: ts, _dirty: 1 }))
        );
      }
      if (childCmps.length > 0) {
        await db.strategy_holdings_cmp.bulkPut(
          childCmps.map((c) => ({ ...c, is_deleted: 1, updated_at: ts, _dirty: 1 }))
        );
      }
    }
  );
}

export async function saveStrategyTradeLocal(
  item: StrategyTradeRecord
): Promise<StrategyTradeRecord> {
  const next: StrategyTradeRecord = {
    ...item,
    ticker: item.ticker.trim().toUpperCase(),
    stock_name: (item.stock_name || "").trim(),
    quantity: Math.max(0, Math.round(item.quantity * 1000000) / 1000000),
    price: Math.max(0, Math.round(item.price * 10000) / 10000),
    updated_at: nowUtcIso(),
    _dirty: 1,
  };
  await db.strategy_trades.put(next);
  return next;
}

export async function deleteStrategyTradeLocal(item: StrategyTradeRecord): Promise<void> {
  await db.strategy_trades.put({
    ...item,
    is_deleted: 1,
    updated_at: nowUtcIso(),
    _dirty: 1,
  });
}

export async function saveStrategyHoldingCmpLocal(
  item: StrategyHoldingCmpRecord
): Promise<StrategyHoldingCmpRecord> {
  const ts = nowUtcIso();
  const next: StrategyHoldingCmpRecord = {
    ...item,
    ticker: item.ticker.trim().toUpperCase(),
    cmp: Math.max(0, Math.round(item.cmp * 10000) / 10000),
    sector: (item.sector ?? "").trim(),
    price_updated_at: item.price_updated_at || ts,
    updated_at: ts,
    _dirty: 1,
  };
  await db.strategy_holdings_cmp.put(next);
  return next;
}

export async function saveStrategyHoldingsCmpBulkLocal(
  items: StrategyHoldingCmpRecord[]
): Promise<void> {
  if (!items.length) return;
  const ts = nowUtcIso();
  await db.strategy_holdings_cmp.bulkPut(
    items.map((item) => ({
      ...item,
      ticker: item.ticker.trim().toUpperCase(),
      cmp: Math.max(0, Math.round(item.cmp * 10000) / 10000),
      sector: (item.sector ?? "").trim(),
      price_updated_at: item.price_updated_at || ts,
      updated_at: ts,
      _dirty: 1,
    }))
  );
}

export async function saveSubscriptionLocal(
  item: SubscriptionRecord
): Promise<SubscriptionRecord> {
  const ts = nowUtcIso();
  const next: SubscriptionRecord = {
    ...item,
    name: item.name.trim(),
    category: item.category.trim() || "Other",
    amount: Math.max(0, round2(Number.isFinite(item.amount) ? item.amount : 0)),
    currency: (item.currency || "INR").toUpperCase() === "USD" ? "USD" : "INR",
    custom_interval_months:
      item.billing_cycle === "custom_months"
        ? Math.max(1, Math.round(item.custom_interval_months ?? 1))
        : null,
    next_billing_date: item.next_billing_date?.trim() || null,
    auto_renew: item.auto_renew ? 1 : 0,
    payment_source: item.payment_source?.trim() || null,
    notes: item.notes?.trim() || null,
    created_at: item.created_at || ts,
    updated_at: ts,
    _dirty: 1,
  };
  await db.subscriptions.put(next);
  return next;
}

export async function deleteSubscriptionLocal(
  item: SubscriptionRecord
): Promise<void> {
  await db.subscriptions.put({
    ...item,
    is_deleted: 1,
    updated_at: nowUtcIso(),
    _dirty: 1,
  });
}

export async function markSubscriptionRenewedLocal(
  item: SubscriptionRecord
): Promise<SubscriptionRecord> {
  const nextDate = advanceBillingDate(
    item.next_billing_date,
    item.billing_cycle,
    item.custom_interval_months
  );
  const next: SubscriptionRecord = {
    ...item,
    next_billing_date: nextDate,
    status: "active",
    updated_at: nowUtcIso(),
    is_deleted: 0,
    _dirty: 1,
  };
  await db.subscriptions.put(next);
  return next;
}
