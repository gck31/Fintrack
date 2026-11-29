import Dexie, { type Table } from "dexie";
import { getNextMonthLabel, monthToSortOrder, nowUtcIso } from "./format";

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
  sync_meta!: Table<SyncMetaRecord, string>;

  constructor() {
    super("fintrack_local_db");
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
    this.version(3).stores({
      expenses: "id, row_order, category, active, updated_at, is_deleted, _dirty",
      monthly_records: "id, [expense_id+month], expense_id, month, updated_at, is_deleted, _dirty",
      credit_cards: "id, row_order, network, payment_status, updated_at, is_deleted, _dirty",
      card_payment_logs: "id, card_id, billing_month, paid_at, updated_at, is_deleted, _dirty",
      months_meta: "id, &month, sort_order, status, updated_at, is_deleted, _dirty",
      payment_modes: "id, row_order, type, updated_at, is_deleted, _dirty",
      notes_and_vouchers: "id, row_order, kind, updated_at, is_deleted, _dirty",
      tag_colors: "id, &tag_name, tag_type, updated_at, is_deleted, _dirty",
      sync_meta: "key",
    });
  }
}

export const db = new FinTrackDB();

export async function toggleMonthlyPaidLocal(expenseId: string, month: string): Promise<MonthlyRecord> {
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
    updated_at: ts,
    is_deleted: 0,
    _dirty: 1,
  };
  await db.monthly_records.put(created);
  return created;
}

export async function saveExpenseLocal(item: ExpenseRecord): Promise<void> {
  await db.expenses.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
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
    amount_paid: Math.round(amountPaid * 100) / 100,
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

export async function settleAndRolloverMonthLocal(activeMonth: string): Promise<{
  settledMonth: string;
  nextMonth: string;
  createdRecordsCount: number;
  paidCount: number;
  pendingCount: number;
}> {
  const ts = nowUtcIso();
  const nextMonth = getNextMonthLabel(activeMonth);

  const [expenses, monthlyRecords, monthsMeta] = await Promise.all([
    db.expenses.where("is_deleted").equals(0).toArray(),
    db.monthly_records.where("is_deleted").equals(0).toArray(),
    db.months_meta.where("is_deleted").equals(0).toArray(),
  ]);

  const activeExpenses = expenses.filter((e) => e.active === 1 || e.active === 2);
  const paidIds = new Set(
    monthlyRecords.filter((r) => r.month === activeMonth && r.is_paid === 1).map((r) => r.expense_id)
  );

  let paidCount = 0;
  let pendingCount = 0;
  let paidAmount = 0;
  let pendingAmount = 0;
  for (const exp of activeExpenses) {
    if (paidIds.has(exp.id)) {
      paidCount += 1;
      paidAmount += exp.amount;
    } else {
      pendingCount += 1;
      pendingAmount += exp.amount;
    }
  }

  const summaryJson = JSON.stringify({
    paidCount,
    pendingCount,
    paidAmount: Math.round(paidAmount * 100) / 100,
    pendingAmount: Math.round(pendingAmount * 100) / 100,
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
        sort_order: monthToSortOrder(activeMonth),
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
        sort_order: monthToSortOrder(nextMonth),
        status: "open",
        settled_at: "",
        rollover_summary: "",
        updated_at: ts,
        is_deleted: 0,
        _dirty: 1,
      };

  const existingNextRecordKeys = new Set(
    monthlyRecords.filter((r) => r.month === nextMonth).map((r) => r.expense_id)
  );

  const newRecords: MonthlyRecord[] = [];
  for (const exp of activeExpenses) {
    if (!existingNextRecordKeys.has(exp.id)) {
      newRecords.push({
        id: `mr-${exp.id}-${nextMonth.toLowerCase()}`,
        expense_id: exp.id,
        month: nextMonth,
        is_paid: 0,
        status: "Pending",
        updated_at: ts,
        is_deleted: 0,
        _dirty: 1,
      });
    }
  }

  await db.transaction("rw", [db.months_meta, db.monthly_records], async () => {
    await db.months_meta.put(settledMeta);
    if (nextMeta) await db.months_meta.put(nextMeta);
    if (newRecords.length > 0) await db.monthly_records.bulkPut(newRecords);
  });

  return {
    settledMonth: activeMonth,
    nextMonth,
    createdRecordsCount: newRecords.length,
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
