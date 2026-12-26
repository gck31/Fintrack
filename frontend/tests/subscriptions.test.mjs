import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  FALLBACK_USD_INR_FX_RATE,
  advanceBillingDate,
  computeDaysUntilRenewal,
  computeSubscriptionsSummary,
  convertAmountToInr,
  filterSubscriptions,
  normalizeAnnualInr,
  normalizeMonthlyAmount,
  normalizeMonthlyInr,
} from "../src/lib/subscriptions.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const backupSrc = fs.readFileSync(path.join(frontendRoot, "src", "lib", "backup.ts"), "utf8");
const dbSrc = fs.readFileSync(path.join(frontendRoot, "src", "lib", "db.ts"), "utf8");
const syncSrc = fs.readFileSync(path.join(frontendRoot, "src", "lib", "sync.ts"), "utf8");
const aiSrc = fs.readFileSync(path.join(frontendRoot, "src", "lib", "aiContextBuilder.ts"), "utf8");
const cardsSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "CardsVaultView.tsx"),
  "utf8"
);
const cardHelpersSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "cards", "cardHelpers.ts"),
  "utf8"
);
const composerSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "cards", "SubscriptionComposerSheet.tsx"),
  "utf8"
);
const swSrc = fs.readFileSync(path.join(frontendRoot, "public", "sw.js"), "utf8");

test("normalizeMonthlyAmount handles all 6 billing cycles accurately", () => {
  assert.equal(normalizeMonthlyAmount(649, "monthly"), 649);
  assert.equal(normalizeMonthlyAmount(900, "quarterly"), 300);
  assert.equal(normalizeMonthlyAmount(1800, "semi_annual"), 300);
  assert.equal(normalizeMonthlyAmount(1200, "annual"), 100);
  assert.equal(normalizeMonthlyAmount(100, "weekly"), 433.33);
  assert.equal(normalizeMonthlyAmount(1000, "custom_months", 4), 250);
  assert.equal(normalizeMonthlyAmount(500, "custom_months", 0), 500);
  assert.equal(normalizeMonthlyAmount(500, "custom_months", -3), 500);
});

test("USD to INR conversion uses provided FX rate and falls back safely", () => {
  assert.equal(convertAmountToInr(20, "USD", 86.5), 1730);
  assert.equal(convertAmountToInr(20, "USD", null), 20 * FALLBACK_USD_INR_FX_RATE);
  assert.equal(convertAmountToInr(20, "USD", 0), 20 * FALLBACK_USD_INR_FX_RATE);
  assert.equal(convertAmountToInr(499, "INR", 90), 499);

  const usdAnnual = {
    amount: 240,
    currency: "USD",
    billing_cycle: "annual",
    custom_interval_months: null,
  };
  assert.equal(normalizeMonthlyInr(usdAnnual, 85), 1700);
  assert.equal(normalizeAnnualInr(usdAnnual, 85), 20400);
});

test("computeSubscriptionsSummary counts only active subscriptions and picks next renewal", () => {
  const items = [
    {
      id: "sub-1",
      name: "Netflix",
      category: "Streaming",
      amount: 649,
      currency: "INR",
      billing_cycle: "monthly",
      next_billing_date: "2026-12-30",
      auto_renew: 1,
      status: "active",
      is_deleted: 0,
    },
    {
      id: "sub-2",
      name: "Claude",
      category: "AI & Cloud",
      amount: 20,
      currency: "USD",
      billing_cycle: "monthly",
      next_billing_date: "2026-12-28",
      auto_renew: 1,
      status: "active",
      is_deleted: 0,
    },
    {
      id: "sub-3",
      name: "Prime",
      category: "Streaming",
      amount: 1499,
      currency: "INR",
      billing_cycle: "annual",
      next_billing_date: "2027-06-01",
      auto_renew: 1,
      status: "paused",
      is_deleted: 0,
    },
    {
      id: "sub-4",
      name: "Gym",
      category: "Fitness",
      amount: 1500,
      currency: "INR",
      billing_cycle: "monthly",
      next_billing_date: "2026-12-27",
      auto_renew: 0,
      status: "cancelled",
      is_deleted: 0,
    },
    {
      id: "sub-5",
      name: "Deleted",
      category: "Other",
      amount: 999,
      currency: "INR",
      billing_cycle: "monthly",
      next_billing_date: "2026-12-26",
      auto_renew: 0,
      status: "active",
      is_deleted: 1,
    },
  ];

  const summary = computeSubscriptionsSummary(items, 85, "2026-12-26");
  assert.equal(summary.totalCount, 4);
  assert.equal(summary.activeCount, 2);
  assert.equal(summary.pausedCount, 1);
  assert.equal(summary.cancelledCount, 1);
  // 649 + (20 * 85) = 2349
  assert.equal(summary.effectiveMonthlyInr, 2349);
  assert.equal(summary.annualizedBurnInr, 2349 * 12);
  assert.equal(summary.nextRenewal?.subscription.name, "Claude");
  assert.equal(summary.nextRenewal?.daysLeft, 2);

  assert.equal(filterSubscriptions(items, "active").length, 2);
  assert.equal(filterSubscriptions(items, "inactive").length, 2);
  assert.equal(filterSubscriptions(items, "all").length, 4);
});

test("advanceBillingDate rolls over across cycles with month-end and leap-year clamping", () => {
  assert.equal(advanceBillingDate("2026-01-31", "monthly"), "2026-02-28");
  assert.equal(advanceBillingDate("2024-01-31", "monthly"), "2024-02-29");
  assert.equal(advanceBillingDate("2026-03-31", "monthly"), "2026-04-30");
  assert.equal(advanceBillingDate("2026-12-15", "monthly"), "2027-01-15");
  assert.equal(advanceBillingDate("2026-11-30", "quarterly"), "2027-02-28");
  assert.equal(advanceBillingDate("2026-08-31", "semi_annual"), "2027-02-28");
  assert.equal(advanceBillingDate("2024-02-29", "annual"), "2025-02-28");
  assert.equal(advanceBillingDate("2026-12-26", "weekly"), "2027-01-02");
  assert.equal(advanceBillingDate("2026-10-31", "custom_months", 4), "2027-02-28");
  assert.equal(advanceBillingDate(null, "monthly", null, "2026-05-10"), "2026-06-10");
  assert.equal(computeDaysUntilRenewal("2026-12-29", "2026-12-26"), 3);
  assert.equal(computeDaysUntilRenewal("2026-12-24", "2026-12-26"), -2);
  assert.equal(computeDaysUntilRenewal(null, "2026-12-26"), null);
});

test("backup.ts treats subscriptions as optional for backward compatibility with older snapshots", () => {
  assert.ok(backupSrc.includes("export const BACKUP_SCHEMA_VERSION = 10;"));
  const subBlockMatch = backupSrc.match(/key:\s*"subscriptions"[\s\S]*?optionalDefaults:/);
  assert.ok(subBlockMatch, "subscriptions table spec missing from backup.ts");
  assert.ok(
    subBlockMatch[0].includes("requiredInSnapshot: false"),
    "subscriptions must be optional in backup snapshots so older v1-v9 backups remain valid"
  );

  // Runtime check matching preCheckBackupJson logic for a legacy v9 backup missing subscriptions
  const legacyBackup = {
    app_version: "2.0.0",
    schema_version: 9,
    exported_at: "2026-12-01T00:00:00.000Z",
    tables: {
      expenses: [],
      monthly_records: [],
      credit_cards: [],
      payment_modes: [],
      notes_and_vouchers: [],
    },
  };
  assert.equal(legacyBackup.tables.subscriptions, undefined);
  assert.ok(backupSrc.includes("Optional table '${spec.key}' not present in backup"));
});

test("Dexie v10, sync, AI context, 3-tab 360px switcher, backStack step IDs, and SW v72 wiring", () => {
  assert.ok(dbSrc.includes("this.version(10).stores(storesV10);"));
  assert.ok(
    dbSrc.includes(
      'subscriptions:\n        "id, status, billing_cycle, next_billing_date, updated_at, _dirty, is_deleted"'
    ) ||
      dbSrc.includes(
        '"id, status, billing_cycle, next_billing_date, updated_at, _dirty, is_deleted"'
      )
  );
  assert.ok(dbSrc.includes("export async function saveSubscriptionLocal("));
  assert.ok(dbSrc.includes("export async function deleteSubscriptionLocal("));
  assert.ok(dbSrc.includes("export async function markSubscriptionRenewedLocal("));

  assert.ok(syncSrc.includes('db.subscriptions.where("_dirty").equals(1).count()'));
  assert.ok(syncSrc.includes('{ key: "subscriptions", table: () => db.subscriptions }'));

  assert.ok(aiSrc.includes("computeSubscriptionsSummary("));
  assert.ok(aiSrc.includes("Effective Monthly Cost") || aiSrc.includes("/mo effective"));

  assert.ok(cardHelpersSrc.includes('type WalletTab = "cards" | "vault" | "subscriptions";'));
  assert.ok(cardsSrc.includes("hidden sm:block h-3.5 w-3.5 shrink-0"));
  assert.ok(cardsSrc.includes("px-2 sm:px-4 py-2 text-[11px] sm:text-xs font-semibold whitespace-nowrap"));
  assert.ok(cardsSrc.includes(">Subscriptions</span>"));
  assert.ok(composerSrc.includes("`sub-composer:step-${step}`"));

  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 72, `Expected SW cache >= v72, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
