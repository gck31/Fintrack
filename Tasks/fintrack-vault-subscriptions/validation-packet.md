# Validation Packet: `fintrack-vault-subscriptions`

## What Changed

### Backend (`backend/app/`)
- `backend/app/database.py:339-358`: Added `subscriptions` SQLite table (`id`, `name`, `category`, `amount`, `currency`, `billing_cycle`, `custom_interval_months`, `next_billing_date`, `auto_renew`, `payment_source`, `status`, `notes`, `created_at`, `updated_at`, `is_deleted`) plus `idx_subscriptions_status` and `idx_subscriptions_next_billing`.
- `backend/app/models.py:275,316,346`: Added `SubscriptionItem` Pydantic model and wired `subscriptions` into `SyncPayload` and `SyncChanges`.
- `backend/app/main.py:224-225,249,482,592`: Imported `SubscriptionItem` and wired `subscriptions` into `GET /api/bootstrap`, `TABLE_CONFIG`, and `POST /api/sync` (`merge_table`, including `full_sync` + `override_server` soft-delete parity).

### Frontend Local-First Storage, Math, Sync, Backup, Favorites & AI (`frontend/src/lib/`)
- `frontend/src/lib/subscriptions.ts` *(new)*: Self-contained pure helper module (zero relative imports so Node 24 `node --test` runs directly) covering all 6 billing cycles (`weekly`, `monthly`, `quarterly`, `semi_annual`, `annual`, `custom_months`), USD→INR conversion (`FALLBACK_USD_INR_FX_RATE = 84`), active-only summary aggregation, cyclic month-rollover date advancement with month-end/leap-year clamping, renewal countdowns, status filtering, presets, and categories.
- `frontend/src/lib/db.ts:289,339,385,415,1179,1205,1216`: Added `SubscriptionRecord`, bumped Dexie from `v9` (`storesV9`) to **`v10` (`storesV10`)** with `subscriptions: "id, status, billing_cycle, next_billing_date, updated_at, _dirty, is_deleted"`, and added `saveSubscriptionLocal`, `deleteSubscriptionLocal`, and `markSubscriptionRenewedLocal`.
- `frontend/src/lib/sync.ts:91,164,184,209,235,261,293,315,392`: Wired `subscriptions` into `getPendingDirtyCount`, bidirectional `syncWithServer`, and `SYNCED_TABLE_DEFS` (`pullLaptopToPhone` / `pushPhoneToLaptop` 1-way force sync parity).
- `frontend/src/lib/backup.ts:5,232`: Bumped `BACKUP_SCHEMA_VERSION` to `10` and added optional `subscriptions` table spec (`requiredInSnapshot: false`) with safe defaults so older v1–v9 snapshots continue to validate and import cleanly.
- `frontend/src/lib/aiContextBuilder.ts:558,645-661,795-807,1012-1022`: Included Dexie `v10` `subscriptions` in Tier 1 Executive Digest (active count, effective `₹/mo`, annualized burn, next renewal) and in Cards/Expenses deep slices; expanded intent matching keywords for subscription/recurring/preset queries.
- `frontend/src/lib/favorites.ts:9,74`: Added `"wallet-subscriptions"` to `FavoriteId` and `FAVORITE_CATALOG` (resolved `tsc --noEmit` error from `FavoriteStarButton` on the Subscriptions tab).

### Modular UI (`frontend/src/components/`)
- `frontend/src/components/cards/SubscriptionComposerSheet.tsx` *(new)*: Duolingo-style 3-step guided `<BottomSheet>` with step progress bar, keyed inner body (no `setState`-in-`useEffect`), `useBackLayer(open, handleBackLayer, \`sub-composer:step-${step}\`, 25)` + `Escape` unwinding (gated on `!isFinTrackSelectOpen()`):
  1. **Service & Price:** Quick preset chips (`Netflix`, `Prime`, `YouTube`, `Spotify`, `iCloud+`, `ChatGPT`, `Claude`, `Gym`, `Custom`), Name, Category `<FinTrackSelect>`, Cycle Amount, `INR` / `USD` toggle.
  2. **Recurrence:** 6 tactile cycle cards with live `= ₹X,XXX / mo` normalized preview + Custom Months stepper (`−` / `+` + numeric input).
  3. **Renewal & Source:** `<input type="date">` (`appearance-none min-h-[42px]`), `auto_renew` toggle switch, optional linked Card/Wallet `<FinTrackSelect>` (from `credit_cards` + `notes_and_vouchers`), optional Notes → **Save Subscription**.
- `frontend/src/components/cards/SubscriptionsVaultView.tsx` *(new)*: Status filter pills (`Active` default · `Paused / Cancelled` · `All`), responsive card grid with `tabular-nums`, normalized `₹ / mo`, original cycle readout, renewal countdown pill, and Speed 1 detail `<BottomSheet>` (`sub-detail:${id}`, priority `20`) with Monthly vs. Annualized breakdown, linked source, 1-tap **Mark Renewed** (advances `next_billing_date` + `navigator.vibrate?.(10)`), **Pause / Resume**, **Edit** (reuses 3-step composer), and 2-tap soft **Delete**.
- `frontend/src/components/CardsVaultView.tsx:63,339,808,1281-1308,1320,1409`:
  - Expanded `WalletTab` to `"cards" | "vault" | "subscriptions"` with `?tab=subscriptions` URL sync.
  - Replaced mixed Credit+Voucher KPI card with single active-tab calm hero KPI (`Cards`: Total Due + Limit/Util · `Wallets`: Total Unused Balance · `Subscriptions`: Effective Monthly Cost via `<OdometerNumber>` + Annualized Burn + Next Renewal pill).
  - Updated 3-tab switcher (`Cards · Wallets · Subscriptions`) with `hidden sm:block` on pill icons and `px-2 sm:px-4 text-[11px] sm:text-xs whitespace-nowrap min-h-[40px]`.
  - Loaded `subscriptions` + latest `USD/INR` FX rate from `strategy_trades` (falling back to `84`).

### Service Worker, Rules & Tests
- `frontend/public/sw.js:1-3`: Bumped `CACHE_NAME` to `"fintrack-pwa-v72"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v72-runtime"` (`MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched).
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc`: Synced `Dexie v10` (`storesV10`) and `fintrack-pwa-v72` baseline references.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`: Synced `Dexie v10`, `subscriptions.ts`, `cards/Subscriptions*`, and `fintrack-pwa-v72` baseline references.
- `frontend/tests/subscriptions.test.mjs` *(new)*: 6 unit & static guard tests covering all 6 billing cycles, USD→INR conversion + fallback, active-only summary & next renewal, month-end/leap-year date rollover clamping, backward-compatible optional backup spec, and Dexie `v10`/sync/AI/3-tab/backStack/SW `v72` wiring.

## Verification Results

| Check | Command | Result |
|---|---|---|
| Backend compile | `python -m py_compile backend/app/database.py backend/app/models.py backend/app/main.py` | **PASS** (exit 0) |
| Backend SQLite round-trip (local `backend/app/` mounted read-only in `fintrack-backend` image) | `docker run --rm -v "${PWD}/backend/app:/tmp/test_app:ro" ...` (`SCHEMA_SQL`, `SubscriptionItem`, `SyncPayload`, `SyncChanges`, `TABLE_CONFIG`, `merge_table`, `override_server` soft-delete) | **PASS** (`15` columns verified) |
| Subscriptions unit & static tests | `node --test frontend/tests/subscriptions.test.mjs` | **PASS** (`6/6`) |
| Existing test suite | `node --test frontend/tests/*.test.mjs` | **43/46 PASS** (3 pre-existing failures in untouched `arthaMascot.test.mjs` / `arthaMascotEngine.ts`; all 6 other suites pass 100%) |
| Service worker syntax | `node --check frontend/public/sw.js` | **PASS** (exit 0) |
| TypeScript check | `Push-Location frontend; npx tsc --noEmit` | **PASS** (exit 0 after adding `"wallet-subscriptions"` to `favorites.ts`) |
| Web production build | `Push-Location frontend; npm run build` | **PASS** (exit 0; all 9 pages built) |
| Capacitor export build + Android sync | `Push-Location frontend; $env:CAPACITOR_BUILD="1"; npm run build; npx cap sync android` | **PASS** (exit 0; synced in 0.433s) |
| `.agent/` ↔ `.cursor/` SHA-256 parity | Python `hashlib.sha256` | **PASS** (`80b0afaa0014` rules, `973785787143` skills) |
| UTF-8 mojibake scan (17 touched files) | Python UTF-8 byte scan (excluding literal example list in `SKILL.md`) | **PASS** (`0` accidental hits) |

## Manual Test Checklist (`360px` Dark & Light Mode)
1. **3-Tab Zero-Wrap Fit:** Open `/cards` at `360px` width in both Dark and Light themes; verify `Cards · Wallets · Subscriptions` stay on one line with full `"Subscriptions"` label, no truncation, no wrapping, and `>= 40px` tap targets.
2. **Single Active-Tab Hero KPI:** Switch between `Cards`, `Wallets`, and `Subscriptions` and verify only one focused hero KPI renders above the fold (`Total Credit Due` / `Total Unused Balance` / `Effective Monthly Cost ₹X,XXX / mo` with Annualized Burn + Next Renewal pill).
3. **3-Step Composer + Live `₹/mo` + Back Unwinding:** Open **Add Subscription**, tap a preset (e.g., `Claude` `$20/mo`), proceed to Step 2 and tap `Monthly` / `Quarterly` / `Bi-Annual` / `Annual` / `Weekly` / `Custom Months` to verify live `= ₹X,XXX / mo` updates; press Android Back or `Escape` on Step 3 and confirm it unwinds `Step 3 → Step 2 → Step 1 → closed` cleanly.
4. **Mark Renewed Date Advancement:** Save a subscription dated `2026-01-31` (`Monthly`), tap it to open the detail sheet, tap **Mark Renewed**, confirm haptic pulse + date advances to `2026-02-28` (month-end clamping).
5. **Pause / Resume Burn Exclusion:** On the same detail sheet, tap **Pause**; confirm the subscription leaves the `Active` filter, moves under `Paused / Cancelled`, and is immediately subtracted from the hero `Effective Monthly Cost` and annualized burn. Tap **Resume** to restore it.
6. **LAN Sync Round-Trip & Container Rebuild Note:** Note that the running `fintrack-backend` container uses a baked image (not bind-mounted); rebuild/restart `fintrack-backend` (`docker compose up -d --build backend`) before testing live LAN/Tailscale sync round-trip of `subscriptions` between phone and laptop.

## Trade-offs / Open Questions
- **Pre-existing test failures:** `frontend/tests/arthaMascot.test.mjs` has 3 pre-existing failing assertions (`computeArthaMood` line 187, `pickArthaPose` line 397, contextual boosts line 446) in untouched `arthaMascotEngine.ts`. Left untouched to stay strictly within scope.
- **Docker backend image rebuild:** The live `fintrack-backend` container was not restarted automatically; run `docker compose up -d --build backend` when ready to push the new `subscriptions` SQLite table and `/api/sync` route live.
- **Ask Artha subscription visibility:** `aiContextBuilder.ts` now includes active subscriptions in Tier 1 digest and Cards/Expenses deep slices so Ask Artha can answer monthly burn and renewal questions out of the box.
