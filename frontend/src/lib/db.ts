import Dexie, { type Table } from "dexie";
import { nowUtcIso } from "./format";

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

export interface SyncMetaRecord {
  key: string;
  value: string;
}

class FinTrackDB extends Dexie {
  expenses!: Table<ExpenseRecord, string>;
  monthly_records!: Table<MonthlyRecord, string>;
  credit_cards!: Table<CreditCardRecord, string>;
  payment_modes!: Table<PaymentModeRecord, string>;
  notes_and_vouchers!: Table<NoteVoucherRecord, string>;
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

export async function savePaymentModeLocal(item: PaymentModeRecord): Promise<void> {
  await db.payment_modes.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}

export async function saveNoteVoucherLocal(item: NoteVoucherRecord): Promise<void> {
  await db.notes_and_vouchers.put({ ...item, updated_at: nowUtcIso(), _dirty: 1 });
}
