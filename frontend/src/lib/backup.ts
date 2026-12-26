import { db } from "./db";
import { nowUtcIso } from "./format";
import { FINTRACK_CLIENT_VERSION } from "./version";

export const BACKUP_SCHEMA_VERSION = 10;

interface FieldSpec {
  field: string;
  type: "string" | "number" | "boolean";
}

interface OptionalFieldDefault {
  field: string;
  defaultValue: unknown;
}

interface TableSpec {
  key:
    | "expenses"
    | "monthly_records"
    | "credit_cards"
    | "card_payment_logs"
    | "months_meta"
    | "payment_modes"
    | "notes_and_vouchers"
    | "tag_colors"
    | "loan_profiles"
    | "goal_profiles"
    | "goals"
    | "wallet_history_logs"
    | "daily_ledgers"
    | "daily_ledger_pins"
    | "daily_ledger_entries"
    | "investment_strategies"
    | "strategy_trades"
    | "strategy_holdings_cmp"
    | "subscriptions";
  requiredInSnapshot: boolean;
  requiredFields: FieldSpec[];
  optionalDefaults?: OptionalFieldDefault[];
}

const BACKUP_TABLE_SPECS: TableSpec[] = [
  {
    key: "expenses",
    requiredInSnapshot: true,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "expense", type: "string" },
      { field: "category", type: "string" },
      { field: "amount", type: "number" },
      { field: "updated_at", type: "string" },
    ],
    optionalDefaults: [{ field: "ended_from_month", defaultValue: "" }],
  },
  {
    key: "monthly_records",
    requiredInSnapshot: true,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "expense_id", type: "string" },
      { field: "month", type: "string" },
      { field: "updated_at", type: "string" },
    ],
    optionalDefaults: [{ field: "is_archived", defaultValue: 0 }],
  },
  {
    key: "credit_cards",
    requiredInSnapshot: true,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "card", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "card_payment_logs",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "card_id", type: "string" },
      { field: "card_name", type: "string" },
      { field: "paid_at", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "months_meta",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "month", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "payment_modes",
    requiredInSnapshot: true,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "name", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "notes_and_vouchers",
    requiredInSnapshot: true,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "kind", type: "string" },
      { field: "title", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "tag_colors",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "tag_name", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "loan_profiles",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "name", type: "string" },
      { field: "principal", type: "number" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "goal_profiles",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "name", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "goals",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "profile_id", type: "string" },
      { field: "title", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "wallet_history_logs",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "voucher_id", type: "string" },
      { field: "wallet_name", type: "string" },
      { field: "changed_at", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "daily_ledgers",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "month_label", type: "string" },
      { field: "year", type: "number" },
      { field: "month_num", type: "number" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "daily_ledger_pins",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "month_label", type: "string" },
      { field: "category_key", type: "string" },
      { field: "category_label", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "daily_ledger_entries",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "month_label", type: "string" },
      { field: "date_str", type: "string" },
      { field: "category_key", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "investment_strategies",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "name", type: "string" },
      { field: "updated_at", type: "string" },
    ],
  },
  {
    key: "strategy_trades",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "strategy_id", type: "string" },
      { field: "ticker", type: "string" },
      { field: "action", type: "string" },
      { field: "trade_date", type: "string" },
      { field: "updated_at", type: "string" },
    ],
    optionalDefaults: [{ field: "stock_name", defaultValue: "" }],
  },
  {
    key: "strategy_holdings_cmp",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "strategy_id", type: "string" },
      { field: "ticker", type: "string" },
      { field: "cmp", type: "number" },
      { field: "updated_at", type: "string" },
    ],
    optionalDefaults: [{ field: "sector", defaultValue: "" }],
  },
  {
    key: "subscriptions",
    requiredInSnapshot: false,
    requiredFields: [
      { field: "id", type: "string" },
      { field: "name", type: "string" },
      { field: "amount", type: "number" },
      { field: "updated_at", type: "string" },
    ],
    optionalDefaults: [
      { field: "category", defaultValue: "Other" },
      { field: "currency", defaultValue: "INR" },
      { field: "billing_cycle", defaultValue: "monthly" },
      { field: "custom_interval_months", defaultValue: null },
      { field: "next_billing_date", defaultValue: null },
      { field: "auto_renew", defaultValue: 1 },
      { field: "payment_source", defaultValue: null },
      { field: "status", defaultValue: "active" },
      { field: "notes", defaultValue: null },
      { field: "created_at", defaultValue: "" },
    ],
  },
];

export interface FinTrackBackupSnapshot {
  app_version: string;
  schema_version: number;
  exported_at: string;
  counts: Record<string, number>;
  tables: Record<string, Record<string, unknown>[]>;
}

export type BackupCompatibilityStatus = "compatible" | "warning" | "incompatible";

export interface BackupPreCheckResult {
  status: BackupCompatibilityStatus;
  fileName: string;
  appVersion: string | null;
  schemaVersion: number | null;
  exportedAt: string | null;
  totalRecords: number;
  tableCounts: Record<string, number>;
  warnings: string[];
  errors: string[];
  parsedTables: Record<string, Record<string, unknown>[]> | null;
}

function getDexieTable(key: TableSpec["key"]) {
  return db[key] as unknown as {
    where: (idx: string) => {
      equals: (val: number) => {
        toArray: () => Promise<Array<Record<string, unknown>>>;
      };
    };
    bulkPut: (items: Array<Record<string, unknown>>) => Promise<unknown>;
  };
}

export async function buildJsonBackupSnapshot(): Promise<FinTrackBackupSnapshot> {
  const counts: Record<string, number> = {};
  const tables: Record<string, Record<string, unknown>[]> = {};

  await Promise.all(
    BACKUP_TABLE_SPECS.map(async (spec) => {
      const rows = await getDexieTable(spec.key).where("is_deleted").equals(0).toArray();
      const cleaned = rows.map(({ _dirty: _unused, ...rest }) => rest);
      tables[spec.key] = cleaned;
      counts[spec.key] = cleaned.length;
    })
  );

  return {
    app_version: FINTRACK_CLIENT_VERSION,
    schema_version: BACKUP_SCHEMA_VERSION,
    exported_at: nowUtcIso(),
    counts,
    tables,
  };
}

function isPlainObject(val: unknown): val is Record<string, unknown> {
  return Boolean(val) && typeof val === "object" && !Array.isArray(val);
}

function matchesType(val: unknown, expected: FieldSpec["type"]): boolean {
  if (expected === "number") return typeof val === "number" && Number.isFinite(val);
  if (expected === "boolean") return typeof val === "boolean";
  return typeof val === "string";
}

export function preCheckBackupJson(rawText: string, fileName: string): BackupPreCheckResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return {
      status: "incompatible",
      fileName,
      appVersion: null,
      schemaVersion: null,
      exportedAt: null,
      totalRecords: 0,
      tableCounts: {},
      warnings: [],
      errors: ["File contains invalid or corrupt JSON."],
      parsedTables: null,
    };
  }

  if (!isPlainObject(parsed)) {
    return {
      status: "incompatible",
      fileName,
      appVersion: null,
      schemaVersion: null,
      exportedAt: null,
      totalRecords: 0,
      tableCounts: {},
      warnings: [],
      errors: ["Backup root must be a JSON object."],
      parsedTables: null,
    };
  }

  const appVersion = typeof parsed.app_version === "string" ? parsed.app_version : null;
  const exportedAt = typeof parsed.exported_at === "string" ? parsed.exported_at : null;
  const rawSchema = parsed.schema_version;
  const schemaVersion =
    typeof rawSchema === "number" && Number.isFinite(rawSchema) ? rawSchema : null;

  const warnings: string[] = [];
  const errors: string[] = [];

  if (schemaVersion === null) {
    warnings.push("Missing schema_version metadata; treating as legacy backup.");
  } else if (schemaVersion < 1) {
    errors.push(`Invalid schema_version (${schemaVersion}).`);
  } else if (schemaVersion < BACKUP_SCHEMA_VERSION) {
    warnings.push(
      `Older schema v${schemaVersion} (current is v${BACKUP_SCHEMA_VERSION}). Missing newer fields will use safe defaults.`
    );
  } else if (schemaVersion > BACKUP_SCHEMA_VERSION) {
    warnings.push(
      `Newer schema v${schemaVersion} (app expects v${BACKUP_SCHEMA_VERSION}). Unknown fields will be preserved, verify after import.`
    );
  }

  const rawTablesCandidate = isPlainObject(parsed.tables)
    ? parsed.tables
    : isPlainObject(parsed) && Array.isArray(parsed.expenses)
    ? parsed
    : null;

  if (!rawTablesCandidate) {
    errors.push("Missing 'tables' payload in backup file.");
    return {
      status: "incompatible",
      fileName,
      appVersion,
      schemaVersion,
      exportedAt,
      totalRecords: 0,
      tableCounts: {},
      warnings,
      errors,
      parsedTables: null,
    };
  }

  const parsedTables: Record<string, Record<string, unknown>[]> = {};
  const tableCounts: Record<string, number> = {};
  let totalRecords = 0;

  for (const spec of BACKUP_TABLE_SPECS) {
    const rawTable = rawTablesCandidate[spec.key];
    if (rawTable === undefined) {
      if (spec.requiredInSnapshot) {
        errors.push(`Missing required table '${spec.key}'.`);
      } else {
        warnings.push(`Optional table '${spec.key}' not present in backup (will stay unchanged).`);
      }
      continue;
    }

    if (!Array.isArray(rawTable)) {
      errors.push(`Table '${spec.key}' must be an array of records.`);
      continue;
    }

    const normalizedRows: Record<string, unknown>[] = [];
    let missingOptionalSeen = false;

    for (let idx = 0; idx < rawTable.length; idx += 1) {
      const row = rawTable[idx];
      if (!isPlainObject(row)) {
        errors.push(`Invalid record at ${spec.key}[${idx}]: expected object.`);
        break;
      }

      let rowInvalid = false;
      for (const req of spec.requiredFields) {
        const val = row[req.field];
        if (val === undefined || val === null || !matchesType(val, req.type)) {
          errors.push(
            `${spec.key}[${idx}] missing or invalid '${req.field}' (expected ${req.type}).`
          );
          rowInvalid = true;
          break;
        }
        if (req.field === "id" && String(val).trim() === "") {
          errors.push(`${spec.key}[${idx}] has an empty 'id'.`);
          rowInvalid = true;
          break;
        }
      }
      if (rowInvalid) break;

      const copy: Record<string, unknown> = { ...row };
      if (copy.is_deleted === undefined) copy.is_deleted = 0;
      if (spec.optionalDefaults) {
        for (const opt of spec.optionalDefaults) {
          if (copy[opt.field] === undefined) {
            copy[opt.field] = opt.defaultValue;
            missingOptionalSeen = true;
          }
        }
      }
      normalizedRows.push(copy);
    }

    if (missingOptionalSeen) {
      warnings.push(`Some records in '${spec.key}' are missing newer optional fields (defaults applied).`);
    }

    parsedTables[spec.key] = normalizedRows;
    tableCounts[spec.key] = normalizedRows.length;
    totalRecords += normalizedRows.length;
  }

  const status: BackupCompatibilityStatus =
    errors.length > 0 ? "incompatible" : warnings.length > 0 ? "warning" : "compatible";

  return {
    status,
    fileName,
    appVersion,
    schemaVersion,
    exportedAt,
    totalRecords,
    tableCounts,
    warnings,
    errors,
    parsedTables: status === "incompatible" ? null : parsedTables,
  };
}

export async function applyBackupSnapshotToDexie(
  preCheck: BackupPreCheckResult
): Promise<{ importedRecords: number; importedTables: number }> {
  if (preCheck.status === "incompatible" || !preCheck.parsedTables) {
    throw new Error("Cannot import an incompatible backup.");
  }

  const ts = nowUtcIso();
  const tableKeys = Object.keys(preCheck.parsedTables) as TableSpec["key"][];
  const dexieTables = tableKeys.map((k) => db[k]);
  let importedRecords = 0;
  let importedTables = 0;

  await db.transaction("rw", dexieTables, async () => {
    for (const key of tableKeys) {
      const rows = preCheck.parsedTables?.[key] || [];
      if (rows.length === 0) continue;
      const stamped = rows.map((row) => ({
        ...row,
        is_deleted: typeof row.is_deleted === "number" ? row.is_deleted : 0,
        updated_at: ts,
        _dirty: 1,
      }));
      await getDexieTable(key).bulkPut(stamped);
      importedRecords += stamped.length;
      importedTables += 1;
    }
  });

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("fintrack:local-change"));
  }

  return { importedRecords, importedTables };
}
