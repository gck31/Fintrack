# Plan: `artha-focus-batch-2-wallet-expenses`

## Scope
Execute **Batch 2** of `Tasks/artha-focus-ux-ideology-and-audit/audit-report.md` under **UX Ideology v3.0 (Two-Speed Attention Model)** across **Wallet (`/cards`)** and **Expenses (`/expenses`)**:
- Keep Speed 1 daily actions in **1–2 taps** (1-tap Mark Expense Paid, 1-tap Mark Card Paid, 1-tap Wallet Balance Update, 1-tap Mark Subscription Renewed).
- Convert dense multi-field sheets into calm **3-step Duolingo guided wizards** using `<BottomSheet>` + `useBackLayer` step-keyed unwinding (`step 3 → step 2 → step 1 → closed`, with `Escape` parity via `AppShell`'s capture-phase `popTopBackLayer()`).
- Eliminate nested `max-h-* overflow-y-auto` scrollboxes inside `ModesOptimizerView` Wallet Detail, `CategoryChart`, and `SettleRolloverSheet`.
- Fix overlapping swatch hitboxes in `TagColorModal.tsx` with per-row accordion expansion.
- Decompose `CardsVaultView.tsx` (`2,773` lines) under `frontend/src/components/cards/` and `DashboardView.tsx` (`2,492` lines) under `frontend/src/components/dashboard/`.
- Zero backend, SQLite, or Dexie `v10` schema changes.

## Files to Create
### `frontend/src/components/cards/`
- `cardHelpers.ts` — `WalletTab`, `cardGradient`, `parseJsonArray`, `triggerHaptic`, `ruleMatchesCard`, `CARD_THEME_OPTIONS`, `CARDS_STAGE_STORAGE_KEY`, `CARD_NETWORK_OPTIONS`
- `CardBadges.tsx` — `CardUtilizationBar`, `ClearedSealBadge`, `CardClearedShimmer`, `CardZeroPayoffScope`
- `Stage2CardSurface.tsx` — GPU-only `useMotionValue` + `useTransform` metallic sheen card with `dragListener={false}` + `useDragControls()`
- `StackCardReorderItem.tsx` — Stage 1 stacked metallic card item with `44x44` grip-only reorder button & inline 1-tap `Pay`
- `MobileRoyalVault.tsx` — Mobile `< 1024px` 4-stage Royal Vault journey (Stages 0–2, redundant summary strip removed, deduplicated gesture hints)
- `DesktopCardsGrid.tsx` — Desktop `lg:` KPI strip, Interactive Card Stack, and All Cards Grid
- `CardDetailSheet.tsx` — Stage 3 / Desktop Card Intelligence sheet with due/pay action at top and tabbed `Intel` | `History` | `Rules` sections (no piled 8-section scroll)
- `AddCardSheet.tsx` — 3-step Duolingo Add Card wizard (`add-card:step-${step}`):
  1. Card Identity & Finish (`name`, `network`, `category`, metallic `theme` preview)
  2. Limits & Billing Cycle (`limit`, `due`, `statementDay`, `dueDay`)
  3. Fee & Rewards (`annualFee`, `rewardSummary`) → Save Card

### `frontend/src/components/dashboard/`
- `dashboardConstants.ts` — `MODE_QUICK_FILTERS`, `DEFAULT_CATEGORIES`, `triggerHaptic`, `CategoryProgressTrack`
- `ExpenseRow.tsx` — Desktop structured row + Mobile touch card (1-tap Mark Paid, `min-h-[40px]` desktop edit/archive/delete controls)
- `ExpenseHeroCard.tsx` — Calm compact Year/Month picker pill (toggles clean picker sheet or inline strip) + calm paid progress hero (`<= 2` focal groups above fold at `360px`)
- `DesktopExpenseLedger.tsx` — Desktop `lg:` ledger container with grouping toggle, Tag Colors button, skeleton state, and `LiquidPourOverlay`
- `InsightsSheet.tsx` — Monthly breakdown cards + live capped modes + unified `<CategoryChart />`
- `FiltersSheet.tsx` — Tier, Status, Payment Mode, Grouping, and Tag Colors launcher sheet
- `SettleRolloverSheet.tsx` — 3-step Duolingo Settle & Rollover wizard (`settle-rollover:step-${step}`):
  1. Month Summary (paid/remaining snapshot)
  2. Review Overrides (full-flow list of carry-forwards/archives with `>= 40px` controls, zero nested `max-h-64` scroll)
  3. Confirm Rollover (`{selectedMonth} → {nextMonth}`)
- `DeleteExpenseSheet.tsx` — Scoped delete confirmation sheet
- `AddExpenseSheet.tsx` — 3-step Duolingo Add Expense wizard (`add-expense:step-${step}`):
  1. What & How Much (`name`, `amount`)
  2. Category & Tier (`category` `<FinTrackSelect>`, `tier` cards)
  3. Payment Details (`paymentMode`, `wallet/remarks`) → Save Expense
- `MobileExpenseActionSheet.tsx` — Quick amount edit, tier cycle, archive, and delete launcher

## Files to Modify
- `frontend/src/components/CardsVaultView.tsx` — Orchestrator using `cards/*` modules, folding `+ Add Wallet` into parent Wallet header CTA when `walletTab === "vault"`
- `frontend/src/components/ModesOptimizerView.tsx` — Remove duplicate embedded header, subtitle, and `GuideToggleButton` when `embedded`; support optional `addWalletOpen` / `onAddWalletOpenChange` control from parent Wallet header; remove nested `max-h-56 overflow-y-auto` scroll container inside Wallet Detail `<BottomSheet>`
- `frontend/src/components/cards/SubscriptionComposerSheet.tsx` — Bump `₹ INR` / `$ USD` currency toggle buttons from `min-h-[34px]` to `min-h-[40px]`
- `frontend/src/components/DashboardView.tsx` — Orchestrator using `dashboard/*` modules, ensuring `360px` utility bar (Search + Filters + Dialer/List toggle) never crowds when `expenses.length > 50`, bumping all sub-40px controls to `min-h-[40px]`
- `frontend/src/components/RotaryCategoryDialer.tsx` — Trim wheel hub from 4 micro-lines (`8px–9px`) to 2 crisp readable lines `>= 11px` (`text-[11px]`), improve category label readability & breathing room
- `frontend/src/components/CategoryChart.tsx` — Remove duplicate 6-chip legend and nested `max-h-[260px] overflow-y-auto` scrollbox; add `tabIndex={0}`, `role="button"`, keyboard activation, and `aria-label` on SVG donut wedges
- `frontend/src/components/TagColorModal.tsx` — Accordion row list (tag pill + active color dot) expanding per-row 10 swatches + custom color picker with `gap-4` / `h-10 w-10` non-overlapping hit cells (preserving 300ms debounce + unmount flush)
- `frontend/public/sw.js` — Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `fintrack-pwa-v74` / `fintrack-pwa-v74-runtime` (preserve `fintrack-mascot-v1`)
- `.agent/rules/fintrack-ux-ideology.md`, `.cursor/rules/fintrack-ux-ideology.mdc`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md`, `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` — Sync `fintrack-pwa-v74` baseline references byte-identically
- `frontend/tests/cardGlintPayoff.test.mjs`, `frontend/tests/subscriptions.test.mjs`, `frontend/tests/rotaryDialerPhysics.test.mjs`, `frontend/tests/shellHydrationSyncPolish.test.mjs` — Update static source path lookups for decomposed modules while preserving every guardrail assertion

## Verification Plan
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- `node --test tests/subscriptions.test.mjs tests/cardGlintPayoff.test.mjs tests/rotaryDialerPhysics.test.mjs tests/odometerNumber.test.mjs tests/bottomSheetDrag.test.mjs tests/shellHydrationSyncPolish.test.mjs`
- UTF-8 mojibake scan (0 accidental hits)
- SHA-256 parity check for `.agent/` ↔ `.cursor/` pairs
- Output `Tasks/artha-focus-batch-2-wallet-expenses/validation-packet.md`
