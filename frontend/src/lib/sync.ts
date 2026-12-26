import { apiJsonRequest, probeFinTrackHealth, resolveApiUrl } from "./api";
import {
  db,
  type CardPaymentLogRecord,
  type CreditCardRecord,
  type DailyLedgerEntryRecord,
  type DailyLedgerPinRecord,
  type DailyLedgerRecord,
  type ExpenseRecord,
  type GoalProfileRecord,
  type GoalRecord,
  type InvestmentStrategyRecord,
  type LoanProfileRecord,
  type MonthMetaRecord,
  type MonthlyRecord,
  type NoteVoucherRecord,
  type PaymentModeRecord,
  type StrategyHoldingCmpRecord,
  type StrategyTradeRecord,
  type SubscriptionRecord,
  type TagColorRecord,
  type WalletHistoryLogRecord,
} from "./db";

export const AMBIENT_ACTIVITY_EVENT = "fintrack:ambient-activity";

export type AmbientActivitySource = "lan-sync" | "cmp-refresh";
export type AmbientActivityStatus = "start" | "done" | "error";

export interface AmbientActivityDetail {
  source: AmbientActivitySource;
  status: AmbientActivityStatus;
  count?: number;
  manual?: boolean;
}

export function emitAmbientActivity(detail: AmbientActivityDetail): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AmbientActivityDetail>(AMBIENT_ACTIVITY_EVENT, { detail }));
}

export interface SyncResult {
  ok: boolean;
  server_time?: string;
  stats?: {
    pushed_total: number;
    inserted: number;
    updated_from_client: number;
    kept_server: number;
    pulled_total: number;
  };
  error?: string;
}

export async function getSyncClientId(): Promise<string> {
  const existing = await db.sync_meta.get("client_id");
  if (existing?.value) return existing.value;
  const generated =
    typeof crypto !== "undefined" && crypto.randomUUID
      ? crypto.randomUUID()
      : `client-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  await db.sync_meta.put({ key: "client_id", value: generated });
  return generated;
}

export async function getLastSyncedAt(): Promise<string | null> {
  const rec = await db.sync_meta.get("last_synced_at");
  return rec?.value || null;
}

export async function getPendingDirtyCount(): Promise<number> {
  const counts = await Promise.all([
    db.expenses.where("_dirty").equals(1).count(),
    db.monthly_records.where("_dirty").equals(1).count(),
    db.credit_cards.where("_dirty").equals(1).count(),
    db.payment_modes.where("_dirty").equals(1).count(),
    db.notes_and_vouchers.where("_dirty").equals(1).count(),
    db.months_meta.where("_dirty").equals(1).count(),
    db.card_payment_logs.where("_dirty").equals(1).count(),
    db.tag_colors.where("_dirty").equals(1).count(),
    db.loan_profiles.where("_dirty").equals(1).count(),
    db.goal_profiles.where("_dirty").equals(1).count(),
    db.goals.where("_dirty").equals(1).count(),
    db.wallet_history_logs.where("_dirty").equals(1).count(),
    db.daily_ledgers.where("_dirty").equals(1).count(),
    db.daily_ledger_pins.where("_dirty").equals(1).count(),
    db.daily_ledger_entries.where("_dirty").equals(1).count(),
    db.investment_strategies.where("_dirty").equals(1).count(),
    db.strategy_trades.where("_dirty").equals(1).count(),
    db.strategy_holdings_cmp.where("_dirty").equals(1).count(),
    db.subscriptions.where("_dirty").equals(1).count(),
  ]);
  return counts.reduce((a, b) => a + b, 0);
}

function stripDirty<T extends { _dirty?: number }>(items: T[]): Omit<T, "_dirty">[] {
  return items.map(({ _dirty: _unused, ...rest }) => rest);
}

async function mergeIncomingByTimestamp<T extends { id: string; updated_at: string; _dirty?: number }>(
  table: {
    get: (id: string) => Promise<T | undefined>;
    bulkPut: (items: T[]) => Promise<unknown>;
  },
  incoming: T[]
) {
  if (!incoming.length) return;
  const toWrite: T[] = [];
  for (const srv of incoming) {
    const local = await table.get(srv.id);
    if (!local || srv.updated_at >= local.updated_at) {
      toWrite.push({ ...srv, _dirty: 0 });
    }
  }
  if (toWrite.length) {
    await table.bulkPut(toWrite);
  }
}

export async function syncWithServer(
  fullSync = false,
  options?: { manual?: boolean }
): Promise<SyncResult> {
  const manual = Boolean(options?.manual);
  let activityStatus: AmbientActivityStatus = "error";
  let activityCount = 0;
  emitAmbientActivity({ source: "lan-sync", status: "start", manual });
  try {
    const rawBaseUrl = resolveApiUrl("");
    const displayUrl =
      rawBaseUrl === "/" && typeof window !== "undefined"
        ? window.location.origin
        : rawBaseUrl.replace(/\/+$/, "");
    const serverReachable = await probeFinTrackHealth(rawBaseUrl, 3000);
    if (!serverReachable) {
      return {
        ok: false,
        error: `Cannot reach FinTrack server at ${displayUrl || "current host"}. Verify Wi-Fi and laptop Docker server.`,
      };
    }

    const clientId = await getSyncClientId();
    const lastSyncedAt = fullSync ? null : await getLastSyncedAt();

    const [
      dirtyExpenses,
      dirtyMonthly,
      dirtyCards,
      dirtyModes,
      dirtyNotes,
      dirtyMonthsMeta,
      dirtyCardLogs,
      dirtyTagColors,
      dirtyLoanProfiles,
      dirtyGoalProfiles,
      dirtyGoals,
      dirtyWalletLogs,
      dirtyDailyLedgers,
      dirtyDailyLedgerPins,
      dirtyDailyLedgerEntries,
      dirtyStrategies,
      dirtyStrategyTrades,
      dirtyStrategyCmps,
      dirtySubscriptions,
    ] = await Promise.all([
      db.expenses.where("_dirty").equals(1).toArray(),
      db.monthly_records.where("_dirty").equals(1).toArray(),
      db.credit_cards.where("_dirty").equals(1).toArray(),
      db.payment_modes.where("_dirty").equals(1).toArray(),
      db.notes_and_vouchers.where("_dirty").equals(1).toArray(),
      db.months_meta.where("_dirty").equals(1).toArray(),
      db.card_payment_logs.where("_dirty").equals(1).toArray(),
      db.tag_colors.where("_dirty").equals(1).toArray(),
      db.loan_profiles.where("_dirty").equals(1).toArray(),
      db.goal_profiles.where("_dirty").equals(1).toArray(),
      db.goals.where("_dirty").equals(1).toArray(),
      db.wallet_history_logs.where("_dirty").equals(1).toArray(),
      db.daily_ledgers.where("_dirty").equals(1).toArray(),
      db.daily_ledger_pins.where("_dirty").equals(1).toArray(),
      db.daily_ledger_entries.where("_dirty").equals(1).toArray(),
      db.investment_strategies.where("_dirty").equals(1).toArray(),
      db.strategy_trades.where("_dirty").equals(1).toArray(),
      db.strategy_holdings_cmp.where("_dirty").equals(1).toArray(),
      db.subscriptions.where("_dirty").equals(1).toArray(),
    ]);

    const data = await apiJsonRequest<{
      server_time: string;
      stats: SyncResult["stats"];
      changes: {
        expenses: ExpenseRecord[];
        monthly_records: MonthlyRecord[];
        credit_cards: CreditCardRecord[];
        payment_modes: PaymentModeRecord[];
        notes_and_vouchers: NoteVoucherRecord[];
        months_meta?: MonthMetaRecord[];
        card_payment_logs?: CardPaymentLogRecord[];
        tag_colors?: TagColorRecord[];
        loan_profiles?: LoanProfileRecord[];
        goal_profiles?: GoalProfileRecord[];
        goals?: GoalRecord[];
        wallet_history_logs?: WalletHistoryLogRecord[];
        daily_ledgers?: DailyLedgerRecord[];
        daily_ledger_pins?: DailyLedgerPinRecord[];
        daily_ledger_entries?: DailyLedgerEntryRecord[];
        investment_strategies?: InvestmentStrategyRecord[];
        strategy_trades?: StrategyTradeRecord[];
        strategy_holdings_cmp?: StrategyHoldingCmpRecord[];
        subscriptions?: SubscriptionRecord[];
      };
    }>("/api/sync", {
      method: "POST",
      body: {
        client_id: clientId,
        last_synced_at: lastSyncedAt,
        full_sync: fullSync || !lastSyncedAt,
        expenses: stripDirty(dirtyExpenses),
        monthly_records: stripDirty(dirtyMonthly),
        credit_cards: stripDirty(dirtyCards),
        payment_modes: stripDirty(dirtyModes),
        notes_and_vouchers: stripDirty(dirtyNotes),
        months_meta: stripDirty(dirtyMonthsMeta),
        card_payment_logs: stripDirty(dirtyCardLogs),
        tag_colors: stripDirty(dirtyTagColors),
        loan_profiles: stripDirty(dirtyLoanProfiles),
        goal_profiles: stripDirty(dirtyGoalProfiles),
        goals: stripDirty(dirtyGoals),
        wallet_history_logs: stripDirty(dirtyWalletLogs),
        daily_ledgers: stripDirty(dirtyDailyLedgers),
        daily_ledger_pins: stripDirty(dirtyDailyLedgerPins),
        daily_ledger_entries: stripDirty(dirtyDailyLedgerEntries),
        investment_strategies: stripDirty(dirtyStrategies),
        strategy_trades: stripDirty(dirtyStrategyTrades),
        strategy_holdings_cmp: stripDirty(dirtyStrategyCmps),
        subscriptions: stripDirty(dirtySubscriptions),
      },
    });
    const changes = data.changes;

    await db.transaction(
      "rw",
      [
        db.expenses,
        db.monthly_records,
        db.credit_cards,
        db.payment_modes,
        db.notes_and_vouchers,
        db.months_meta,
        db.card_payment_logs,
        db.tag_colors,
        db.loan_profiles,
        db.goal_profiles,
        db.goals,
        db.wallet_history_logs,
        db.daily_ledgers,
        db.daily_ledger_pins,
        db.daily_ledger_entries,
        db.investment_strategies,
        db.strategy_trades,
        db.strategy_holdings_cmp,
        db.subscriptions,
        db.sync_meta,
      ],
      async () => {
        const cleanDirty = async <T extends { id: string; _dirty?: number }>(
          table: { bulkPut: (items: T[]) => Promise<unknown> },
          items: T[]
        ) => {
          if (items.length) {
            await table.bulkPut(items.map((x) => ({ ...x, _dirty: 0 })));
          }
        };

        await Promise.all([
          cleanDirty(db.expenses, dirtyExpenses),
          cleanDirty(db.monthly_records, dirtyMonthly),
          cleanDirty(db.credit_cards, dirtyCards),
          cleanDirty(db.payment_modes, dirtyModes),
          cleanDirty(db.notes_and_vouchers, dirtyNotes),
          cleanDirty(db.months_meta, dirtyMonthsMeta),
          cleanDirty(db.card_payment_logs, dirtyCardLogs),
          cleanDirty(db.tag_colors, dirtyTagColors),
          cleanDirty(db.loan_profiles, dirtyLoanProfiles),
          cleanDirty(db.goal_profiles, dirtyGoalProfiles),
          cleanDirty(db.goals, dirtyGoals),
          cleanDirty(db.wallet_history_logs, dirtyWalletLogs),
          cleanDirty(db.daily_ledgers, dirtyDailyLedgers),
          cleanDirty(db.daily_ledger_pins, dirtyDailyLedgerPins),
          cleanDirty(db.daily_ledger_entries, dirtyDailyLedgerEntries),
          cleanDirty(db.investment_strategies, dirtyStrategies),
          cleanDirty(db.strategy_trades, dirtyStrategyTrades),
          cleanDirty(db.strategy_holdings_cmp, dirtyStrategyCmps),
          cleanDirty(db.subscriptions, dirtySubscriptions),
        ]);

        await Promise.all([
          mergeIncomingByTimestamp(db.expenses, changes.expenses),
          mergeIncomingByTimestamp(db.monthly_records, changes.monthly_records),
          mergeIncomingByTimestamp(db.credit_cards, changes.credit_cards),
          mergeIncomingByTimestamp(db.payment_modes, changes.payment_modes),
          mergeIncomingByTimestamp(db.notes_and_vouchers, changes.notes_and_vouchers),
          mergeIncomingByTimestamp(db.months_meta, changes.months_meta || []),
          mergeIncomingByTimestamp(db.card_payment_logs, changes.card_payment_logs || []),
          mergeIncomingByTimestamp(db.tag_colors, changes.tag_colors || []),
          mergeIncomingByTimestamp(db.loan_profiles, changes.loan_profiles || []),
          mergeIncomingByTimestamp(db.goal_profiles, changes.goal_profiles || []),
          mergeIncomingByTimestamp(db.goals, changes.goals || []),
          mergeIncomingByTimestamp(db.wallet_history_logs, changes.wallet_history_logs || []),
          mergeIncomingByTimestamp(db.daily_ledgers, changes.daily_ledgers || []),
          mergeIncomingByTimestamp(db.daily_ledger_pins, changes.daily_ledger_pins || []),
          mergeIncomingByTimestamp(db.daily_ledger_entries, changes.daily_ledger_entries || []),
          mergeIncomingByTimestamp(db.investment_strategies, changes.investment_strategies || []),
          mergeIncomingByTimestamp(db.strategy_trades, changes.strategy_trades || []),
          mergeIncomingByTimestamp(db.strategy_holdings_cmp, changes.strategy_holdings_cmp || []),
          mergeIncomingByTimestamp(db.subscriptions, changes.subscriptions || []),
        ]);

        await db.sync_meta.put({ key: "last_synced_at", value: data.server_time });
      }
    );

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("fintrack:synced", { detail: data }));
    }

    activityStatus = "done";
    activityCount = (data.stats?.pushed_total ?? 0) + (data.stats?.pulled_total ?? 0);

    return { ok: true, server_time: data.server_time, stats: data.stats };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : "Network error",
    };
  } finally {
    emitAmbientActivity({
      source: "lan-sync",
      status: activityStatus,
      count: activityCount,
      manual,
    });
  }
}

export async function ensureLocalBootstrapped(): Promise<{ source: "indexeddb" | "server"; synced: boolean }> {
  const [expCount, monthsMetaCount, tagColorsCount, goalProfilesCount, strategiesCount, sampleMr] = await Promise.all([
    db.expenses.count(),
    db.months_meta.count(),
    db.tag_colors.count(),
    db.goal_profiles.count(),
    db.investment_strategies.count(),
    db.monthly_records.limit(1).first(),
  ]);
  const needsAmountBackfill = Boolean(sampleMr && sampleMr.amount === undefined);
  if (
    expCount === 0 ||
    monthsMetaCount === 0 ||
    tagColorsCount === 0 ||
    goalProfilesCount === 0 ||
    strategiesCount === 0 ||
    needsAmountBackfill
  ) {
    const result = await syncWithServer(true);
    return { source: "server", synced: result.ok };
  }
  if (typeof navigator !== "undefined" && navigator.onLine) {
    const result = await syncWithServer(false);
    return { source: "indexeddb", synced: result.ok };
  }
  return { source: "indexeddb", synced: false };
}

const SYNCED_TABLE_DEFS = [
  { key: "expenses", table: () => db.expenses },
  { key: "monthly_records", table: () => db.monthly_records },
  { key: "credit_cards", table: () => db.credit_cards },
  { key: "payment_modes", table: () => db.payment_modes },
  { key: "notes_and_vouchers", table: () => db.notes_and_vouchers },
  { key: "months_meta", table: () => db.months_meta },
  { key: "card_payment_logs", table: () => db.card_payment_logs },
  { key: "tag_colors", table: () => db.tag_colors },
  { key: "loan_profiles", table: () => db.loan_profiles },
  { key: "goal_profiles", table: () => db.goal_profiles },
  { key: "goals", table: () => db.goals },
  { key: "wallet_history_logs", table: () => db.wallet_history_logs },
  { key: "daily_ledgers", table: () => db.daily_ledgers },
  { key: "daily_ledger_pins", table: () => db.daily_ledger_pins },
  { key: "daily_ledger_entries", table: () => db.daily_ledger_entries },
  { key: "investment_strategies", table: () => db.investment_strategies },
  { key: "strategy_trades", table: () => db.strategy_trades },
  { key: "strategy_holdings_cmp", table: () => db.strategy_holdings_cmp },
  { key: "subscriptions", table: () => db.subscriptions },
] as const;

export async function pullLaptopToPhone(): Promise<SyncResult> {
  try {
    const data = await apiJsonRequest<Record<string, unknown>>("/api/bootstrap", {
      method: "GET",
    });
    let pulledTotal = 0;

    await db.transaction(
      "rw",
      [...SYNCED_TABLE_DEFS.map((d) => d.table()), db.sync_meta],
      async () => {
        for (const def of SYNCED_TABLE_DEFS) {
          const tbl = def.table() as unknown as {
            clear: () => Promise<void>;
            bulkPut: (items: Array<Record<string, unknown>>) => Promise<unknown>;
          };
          const rawRows = data[def.key];
          const incoming = Array.isArray(rawRows)
            ? (rawRows as Array<Record<string, unknown>>)
            : [];
          await tbl.clear();
          if (incoming.length > 0) {
            await tbl.bulkPut(
              incoming.map((row: Record<string, unknown>) => ({ ...row, _dirty: 0 }))
            );
            pulledTotal += incoming.length;
          }
        }
        if (typeof data.server_time === "string") {
          await db.sync_meta.put({ key: "last_synced_at", value: data.server_time });
        }
      }
    );

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("fintrack:synced", { detail: data }));
    }

    return {
      ok: true,
      server_time: typeof data.server_time === "string" ? data.server_time : undefined,
      stats: {
        pushed_total: 0,
        inserted: 0,
        updated_from_client: 0,
        kept_server: pulledTotal,
        pulled_total: pulledTotal,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Bootstrap failed: ${err.message}` : "Bootstrap failed: Network error",
    };
  }
}

export async function pushPhoneToLaptop(): Promise<SyncResult> {
  try {
    const clientId = await getSyncClientId();
    const localByTable: Record<string, Array<{ id: string; _dirty?: number }>> = {};

    await Promise.all(
      SYNCED_TABLE_DEFS.map(async (def) => {
        const tbl = def.table() as unknown as {
          where: (idx: string) => {
            equals: (val: number) => {
              toArray: () => Promise<Array<{ id: string; _dirty?: number }>>;
            };
          };
        };
        localByTable[def.key] = await tbl.where("is_deleted").equals(0).toArray();
      })
    );

    const payloadBody: Record<string, unknown> = {
      client_id: clientId,
      last_synced_at: null,
      full_sync: true,
      override_server: true,
    };
    for (const def of SYNCED_TABLE_DEFS) {
      payloadBody[def.key] = stripDirty(localByTable[def.key] || []);
    }

    const data = await apiJsonRequest<{
      server_time?: string;
      stats?: SyncResult["stats"];
    }>("/api/sync", {
      method: "POST",
      body: payloadBody,
    });

    await db.transaction(
      "rw",
      [...SYNCED_TABLE_DEFS.map((d) => d.table()), db.sync_meta],
      async () => {
        for (const def of SYNCED_TABLE_DEFS) {
          const tbl = def.table() as unknown as {
            toArray: () => Promise<Array<{ id: string; _dirty?: number }>>;
            bulkPut: (items: Array<{ id: string; _dirty?: number }>) => Promise<unknown>;
          };
          const allRows = await tbl.toArray();
          const dirtyRows = allRows.filter((r) => r._dirty === 1);
          if (dirtyRows.length > 0) {
            await tbl.bulkPut(dirtyRows.map((r) => ({ ...r, _dirty: 0 })));
          }
        }
        if (typeof data.server_time === "string") {
          await db.sync_meta.put({ key: "last_synced_at", value: data.server_time });
        }
      }
    );

    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("fintrack:synced", { detail: data }));
    }

    return { ok: true, server_time: data.server_time, stats: data.stats };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? `Override push failed: ${err.message}` : "Override push failed: Network error",
    };
  }
}
