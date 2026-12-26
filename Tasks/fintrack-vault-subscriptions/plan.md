# Implementation Plan: `fintrack-vault-subscriptions`

## Goal
Add a first-class **Subscriptions** section inside **Wallet (`/cards`)** alongside **Cards** and **Wallets**, implementing **UX Ideology v3.0 (Two-Speed Attention Model)**:
- Single active-tab calm hero KPI above the fold (`<= 2` focal groups at `360px`).
- Clean 3-tab switcher (`Cards · Wallets · Subscriptions`) fitting zero-wrap at `360px`.
- Duolingo-style 3-step guided composer (`<BottomSheet>` + `backStack.ts` step unwinding) with live `= ₹X,XXX / mo` normalized preview.
- Speed 1 detail `<BottomSheet>` with Monthly/Annualized breakdown, 1-tap **Mark Renewed** (cycle advancement + haptics), **Pause / Resume**, **Edit**, and 2-tap soft **Delete**.

## Exact File Changes

### Backend (`backend/app/`)
- `backend/app/database.py`: Add `subscriptions` table + indexes (`idx_subscriptions_status`, `idx_subscriptions_next_billing`) to `SCHEMA_SQL`.
- `backend/app/models.py`: Add `SubscriptionItem` Pydantic model and wire `subscriptions` into `SyncPayload` and `SyncChanges`.
- `backend/app/main.py`: Import `SubscriptionItem`, include `subscriptions` in `GET /api/bootstrap`, `TABLE_CONFIG`, and `POST /api/sync` (supporting bidirectional + `override_server`/`full_sync` parity).

### Frontend Local-First Data, Math, Sync, Backup & AI (`frontend/src/lib/`)
- `frontend/src/lib/subscriptions.ts` *(new)*: Pure math/domain helper (reusing `DEFAULT_USD_INR_FX_RATE` fallback from `arthaMascotEngine.ts`, or exporting a shared `84` constant with zero DOM/Dexie imports so `node --test` runs cleanly). Functions:
  - `normalizeMonthlyAmount(amount, billingCycle, customIntervalMonths)`
  - `convertAmountToInr(amount, currency, fxRateInr)`
  - `normalizeMonthlyInr(sub, fxRateInr)`
  - `normalizeAnnualInr(sub, fxRateInr)`
  - `advanceBillingDate(dateStr, billingCycle, customIntervalMonths)` (cyclic month-rollover math with short-month clamping e.g. Jan 31 → Feb 28/29; `+7` days for `weekly`)
  - `computeDaysUntilRenewal(nextBillingDate, todayStr?)`
  - `computeSubscriptionsSummary(subscriptions, fxRateInr, todayStr?)` (active-only monthly/annualized burn, paused/cancelled counts, next upcoming renewal)
  - `filterSubscriptions(subscriptions, statusFilter)` (`active` | `inactive` | `all`)
  - Constants: `SUBSCRIPTION_PRESETS`, `SUBSCRIPTION_CATEGORIES`, `BILLING_CYCLE_OPTIONS`
- `frontend/src/lib/db.ts`: Add `SubscriptionRecord`, bump Dexie from `v9` (`storesV9`) to **`v10` (`storesV10`)** adding `subscriptions: "id, status, billing_cycle, next_billing_date, updated_at, _dirty, is_deleted"`, and add `saveSubscriptionLocal`, `deleteSubscriptionLocal`, `markSubscriptionRenewedLocal`.
- `frontend/src/lib/sync.ts`: Wire `subscriptions` into `getPendingDirtyCount`, `syncWithServer`, `SYNCED_TABLE_DEFS` (1-way `pullLaptopToPhone` & `pushPhoneToLaptop`).
- `frontend/src/lib/backup.ts`: Bump `BACKUP_SCHEMA_VERSION` from `9` to `10` and add optional `subscriptions` table spec (`requiredInSnapshot: false`) for backward compatibility with older backups missing `subscriptions`.
- `frontend/src/lib/aiContextBuilder.ts`: Read `db.subscriptions` + include active count, normalized `₹/mo`, annualized burn, and next renewal in Tier 1 Executive Digest and in the Cards/Expenses deep slice.

### Frontend Modular UI (`frontend/src/components/`)
- `frontend/src/components/cards/SubscriptionComposerSheet.tsx` *(new)*: Duolingo-style 3-step guided `<BottomSheet>` (`sub-composer:step-${step}` via `useBackLayer`, priority `25` so `<FinTrackSelect>` at `40` pops cleanly above it, plus `Escape` handling):
  1. Service & Price (quick preset chips + Name + Category `<FinTrackSelect>` + Cycle Amount + INR/USD toggle)
  2. Recurrence (6 tactile cycle cards with live `= ₹X,XXX / mo` preview + Custom Months stepper/input)
  3. Renewal & Source (Next billing date `<input type="date">`, `auto_renew` toggle, optional linked Card/Wallet `<FinTrackSelect>`, optional notes → Save Subscription)
- `frontend/src/components/cards/SubscriptionsVaultView.tsx` *(new)*: Status filter pills (`Active` default · `Paused / Cancelled` · `All`), calm rows with `tabular-nums`, normalized `₹/mo`, renewal countdown badge, Speed 1 detail `<BottomSheet>` (Monthly vs. Annualized breakdown, linked source, 1-tap Mark Renewed + `navigator.vibrate?.(10)`, Pause/Resume, Edit reusing composer, 2-tap soft Delete).
- `frontend/src/components/CardsVaultView.tsx`:
  - Update `WalletTab` to `"cards" | "vault" | "subscriptions"` with `?tab=subscriptions` URL sync.
  - Replace mixed Credit+Voucher KPI card with single active-tab calm hero KPI (Cards: Total Due & Limit · Wallets: Total Unused Balance · Subscriptions: Effective Monthly Cost `₹X,XXX / mo` via `<OdometerNumber>` + Annualized Burn + Next Renewal pill).
  - Clean 3-tab switcher: `Cards · Wallets · Subscriptions` with `hidden sm:block` on pill icons and `px-2 sm:px-4 text-[11px] sm:text-xs whitespace-nowrap min-h-[40px]` so all labels render unclipped at `360px`.
  - Load `subscriptions` and latest USD→INR FX rate from `strategy_trades` (falling back to `DEFAULT_USD_INR_FX_RATE = 84`).
  - Wire header Add CTA and favorite button for the Subscriptions tab.

### SW, Rules, Tests & Hygiene
- `frontend/public/sw.js`: Bump `CACHE_NAME` to `"fintrack-pwa-v72"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v72-runtime"`; keep `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc`: Sync `Dexie v10` + `fintrack-pwa-v72` references (byte-identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`: Sync `Dexie v10` + `fintrack-pwa-v72` references (byte-identical).
- `frontend/tests/subscriptions.test.mjs` *(new)*: Unit tests covering all 6 billing cycles, USD→INR conversion, active-only burn totals, next-billing-date rollover math (including month-end/leap-year clamping), status filtering, backward-compatible backup validation, and static guards for `CardsVaultView` 3-tab `360px` classes, `backStack` step ID, and `sw.js` `v72`.

## Edge Cases & Guardrails
- `custom_interval_months` clamped to `>= 1` integer when computing normalized monthly cost or advancing billing dates.
- Month-end date clamping: `2026-01-31` + 1 month → `2026-02-28`; `2024-01-31` + 1 month → `2024-02-29`; `2026-03-31` + 1 month → `2026-04-30`.
- `next_billing_date` may be empty/null; `advanceBillingDate` handles empty input gracefully by returning `null` or advancing from today when renewing? In `markSubscriptionRenewedLocal`, if `next_billing_date` is set, advance from it; if blank, advance from today's local `YYYY-MM-DD`.
- `status === 'paused'` or `'cancelled'` subscriptions remain visible under `Paused / Cancelled` and `All`, and are strictly excluded from active monthly/annual burn and next-renewal pills.
- Backward-compatible backup import: older snapshots (schema v1–v9) missing `tables.subscriptions` validate with a non-blocking warning and import cleanly without wiping existing local subscriptions.
- Light/Dark theme parity: avoid unoverridden dark gradients (like `via-[#16161A]`), reuse `.obsidian-card`, `.liquid-glass`, `.liquid-glass-pill`, `<BottomSheet>`, `<FinTrackSelect>`, `<OdometerNumber>`, and solid/theme-aware borders.
