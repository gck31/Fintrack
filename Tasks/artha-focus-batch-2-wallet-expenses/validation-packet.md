# Validation Packet: `artha-focus-batch-2-wallet-expenses`

## 1. Summary & Line-Count Reductions

| File | Before (`HEAD`) | After | Reduction |
|---|---:|---:|---:|
| `frontend/src/components/CardsVaultView.tsx` | `2,773` lines (`117,754 B`) | `1,007` lines (`40,116 B`) | **−1,766 lines (−63.7% / −77.6 KB)** |
| `frontend/src/components/DashboardView.tsx` | `2,492` lines (`106,234 B`) | `1,116` lines (`42,577 B`) | **−1,376 lines (−55.2% / −63.7 KB)** |
| `frontend/src/components/ModesOptimizerView.tsx` | `999` lines (`42,261 B`) | `998` lines (`41,906 B`) | −1 line (deduplicated embedded chrome, removed nested scroll) |
| `frontend/src/components/RotaryCategoryDialer.tsx` | `892` lines (`32,500 B`) | `887` lines (`32,224 B`) | −5 lines (trimmed hub to 2 crisp `>= 11px` lines) |
| `frontend/src/components/CategoryChart.tsx` | `184` lines (`7,802 B`) | `197` lines (`8,115 B`) | +13 lines (removed duplicate legend & nested scroll, added accessible SVG wedges) |
| `frontend/src/components/TagColorModal.tsx` | `307` lines (`10,816 B`) | `352` lines (`13,144 B`) | +45 lines (per-row accordion + non-overlapping `40px` swatch cells) |

`git diff --stat` across 15 modified tracked files: **`715 insertions(+), 3,796 deletions(-)`**.  
Zero backend, SQLite, or Dexie `v10` schema changes. All offline writes, `sync.ts`, `OdometerNumber`, `LiquidPourOverlay`, `useZeroTransitionSheen`, `.keep-dark-card`, `tabular-nums`, `prefers-reduced-motion`, and `navigator.vibrate?.(10)` haptics are preserved.

---

## 2. What Changed (Exact Files & Contracts)

### Wallet (`/cards`)
- **Decomposed `frontend/src/components/CardsVaultView.tsx`** into `frontend/src/components/cards/`:
  - `cardHelpers.ts` (`128` lines) — `WalletTab`, `CARDS_STAGE_STORAGE_KEY`, `CARD_NETWORK_OPTIONS`, `CARD_THEME_OPTIONS`, `cardGradientFromTheme`, `cardGradient`, `parseJsonArray`, `triggerHaptic`, `ruleMatchesCard`.
  - `CardBadges.tsx` (`96` lines) — `CardUtilizationBar`, `ClearedSealBadge`, `CardClearedShimmer`, `CardZeroPayoffScope`.
  - `Stage2CardSurface.tsx` (`186` lines) — GPU-only `useMotionValue` + `useTransform` metallic sheen card with `dragListener={false}` + `useDragControls()`.
  - `StackCardReorderItem.tsx` (`126` lines) — Stage 1 stacked card with `44x44` grip-only reorder button & inline 1-tap `Pay` (deduplicated gesture text).
  - `MobileRoyalVault.tsx` (`430` lines) — Stages 0–2 mobile Royal Vault; removed redundant summary strip below active-tab hero KPI and deduplicated gesture hints into one clean cue per stage.
  - `DesktopCardsGrid.tsx` (`498` lines) — Desktop `lg:` KPI strip, Interactive Card Stack, and All Cards Grid with inline editable dues.
  - `CardDetailSheet.tsx` (`440` lines) — Top due/pay Speed 1 action + 3-tab segmented switch (`Intel` | `History` | `Rules`), zero nested `max-h-36` scrollbox inside `<BottomSheet>`, registered via `useBackLayer(..., "card-detail-sheet", 25)`.
  - `AddCardSheet.tsx` (`459` lines) — **3-step Duolingo wizard** (`useBackLayer(open, handleBackLayer, \`add-card:step-${step}\`, 25)` + progress bar):
    1. Card Identity & Finish (live metallic card preview, `name`, `network`, `category`, `theme`)
    2. Limits & Billing Cycle (`limit`, `due`, `statementDay`, `dueDay`, live utilization preview)
    3. Fee & Rewards (`annualFee`, `rewardSummary`) → Save Card.
- **`CardsVaultView.tsx`** — Folded `+ Add Wallet` into the parent Wallet header CTA on both desktop and mobile when `walletTab === "vault"`.
- **`ModesOptimizerView.tsx`** — Added optional `addWalletOpen` / `onAddWalletOpenChange` props; removed duplicate embedded header, subtitle, and `GuideToggleButton` when `embedded`; removed nested `max-h-56 overflow-y-auto` scroll container inside the Wallet Detail `<BottomSheet>`.
- **`frontend/src/components/cards/SubscriptionComposerSheet.tsx:429`** — Bumped `₹ INR` / `$ USD` segmented currency toggle buttons from `min-h-[34px]` to `min-h-[40px]`.

### Expenses (`/expenses`)
- **Decomposed `frontend/src/components/DashboardView.tsx`** into `frontend/src/components/dashboard/`:
  - `dashboardConstants.tsx` (`77` lines) — `MODE_QUICK_FILTERS`, `DEFAULT_CATEGORIES`, `triggerHaptic`, `CategoryProgressTrack`.
  - `ExpenseRow.tsx` (`328` lines) — Desktop structured row (all icon buttons bumped to `min-h-[40px] min-w-[40px]`) + Mobile touch card with 1-tap Mark Paid.
  - `ExpenseHeroCard.tsx` (`259` lines) — Compact Year/Month picker pill (toggles clean expandable tray) + calm paid progress hero (`<= 2` focal groups above fold at `360px`).
  - `DesktopExpenseLedger.tsx` (`164` lines) — Desktop `lg:` ledger container with `LiquidPourOverlay`, grouping toggle, Tag Colors button, and skeleton loading state.
  - `InsightsSheet.tsx` (`207` lines) — Tier breakdowns, live capped modes strip (`min-h-[40px]`), and unified `<CategoryChart />`.
  - `FiltersSheet.tsx` (`234` lines) — Tier, Status, Payment Mode, List Grouping, and Tag Colors launcher.
  - `SettleRolloverSheet.tsx` (`352` lines) — **3-step Duolingo wizard** (`useBackLayer(open, handleBackLayer, \`settle-rollover:step-${step}\`, 25)` + progress bar, zero nested `max-h-64` scrollbox):
    1. Month Summary (paid/pending snapshot)
    2. Review Overrides (full-flow list with `>= 40px` inputs & Archive/Skip buttons)
    3. Confirm Rollover (`{selectedMonth} → {nextMonth}`)
  - `DeleteExpenseSheet.tsx` (`90` lines) — Scoped delete confirmation (`min-h-[44px]` choices).
  - `AddExpenseSheet.tsx` (`415` lines) — **3-step Duolingo wizard** (`useBackLayer(open, handleBackLayer, \`add-expense:step-${step}\`, 25)` + progress bar):
    1. What & How Much (`name`, `amount`)
    2. Category & Tier (`<FinTrackSelect>` + clickable tier cards)
    3. Payment Details (`paymentMode`, `wallet/remarks`) → Save Expense.
  - `MobileExpenseActionSheet.tsx` (`130` lines) — Quick amount edit, tier cycle, archive, and delete launcher.
- **`DashboardView.tsx`** — `360px`-safe utility bar (`flex-wrap sm:flex-nowrap`, `basis-full sm:basis-auto sm:flex-1` on Search when `expenses.length > 50`), native search cancel hidden (`[&::-webkit-search-cancel-button]:appearance-none`), custom clear button `min-h-[40px] min-w-[40px]`, active filter pills & Reset bumped to `min-h-[40px]`.
- **`RotaryCategoryDialer.tsx`** — Hub trimmed from 4 micro-lines (`8px–9px`) to 2 crisp readable lines (`14px` compact total + `11px` `✓ Cleared` / `paid/count paid`), slot pill labels widened to `max-w-[84px]` with `11px` unpaid badge, `Spin · Tap` kept as `sr-only`.
- **`CategoryChart.tsx`** — Removed duplicate 6-chip legend and nested `max-h-[260px] overflow-y-auto` scrollbox; added `role="button"`, `tabIndex={0}`, `aria-label`, and `Enter`/`Space` keyboard handlers on SVG donut wedges.
- **`TagColorModal.tsx`** — Replaced always-expanded inline swatch rows with a clean accordion row list (pill + color dot + hex + chevron, `min-h-[48px]`). Expanding a row reveals 10 swatches + custom color picker as **non-overlapping `h-10 w-10` (`40px`) cells with `gap-4`** (removed `before:-inset-2`). Preserved 300ms debounced color picker + blur/unmount flush.

### Service Worker, Rules & Tests
- `frontend/public/sw.js:1-2` — Bumped `CACHE_NAME` to `"fintrack-pwa-v74"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v74-runtime"` (`MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched).
- `.agent/rules/fintrack-ux-ideology.md:54` ↔ `.cursor/rules/fintrack-ux-ideology.mdc:54` — Updated baseline to `fintrack-pwa-v74` (SHA-256 identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24` — Updated baseline to `fintrack-pwa-v74` (SHA-256 identical).
- Updated static path assertions (zero guardrails weakened):
  - `frontend/tests/cardGlintPayoff.test.mjs` — Points to `cards/Stage2CardSurface.tsx`, `cards/CardBadges.tsx`, and `cards/StackCardReorderItem.tsx`.
  - `frontend/tests/subscriptions.test.mjs` — Points `WalletTab` union check to `cards/cardHelpers.ts`.
  - `frontend/tests/shellHydrationSyncPolish.test.mjs` — Points `DesktopExpenseLedger` `SkeletonBlock` import check to `dashboard/DesktopExpenseLedger.tsx`.

---

## 3. Verification Results

| Check | Result |
|---|---|
| `node --check frontend/public/sw.js` | **PASS** (exit `0`) |
| `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit `0`) |
| `node --test tests/subscriptions.test.mjs tests/cardGlintPayoff.test.mjs tests/rotaryDialerPhysics.test.mjs tests/odometerNumber.test.mjs tests/bottomSheetDrag.test.mjs tests/shellHydrationSyncPolish.test.mjs` | **PASS** — `32 passed, 0 failed` |
| `npm run build` (web production build) | **PASS** (exit `0`, 9/9 static routes) |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** (exit `0`, 9/9 static routes) |
| `npx cap sync android` | **PASS** (`0.209s`, `@capacitor/app@9.0.2` synced) |
| Nested `max-h-* overflow-y-auto` check (`ModesOptimizerView`, `CategoryChart`, `SettleRolloverSheet`, `CardDetailSheet`) | **PASS** — `0` hits |
| Sub-40px `min-h-[20..39px]` check across all touched files | **PASS** — `0` hits |
| UTF-8 mojibake scan (`31` files) | **PASS** — `0` accidental hits (`8` intentional doc examples on `SKILL.md:72`) |
| `.agent/` ↔ `.cursor/` SHA-256 parity | **PASS** — Rules: `7AD4896CAB7C73161037DBCA57D8625CCD6119C0803497EE65A8051D91A6C0E7` · Skills: `F42389B129C0C94A3E3A2A4456128C4C1123561FB6E877D0B678DB515D211332` |

---

## 4. `360px` Dark / Light Manual Test Checklist
1. **Wallet (`/cards`) — Cards, Wallets & Subscriptions:**
   - Verify the 3-tab switcher (`Cards · Wallets · Subscriptions`) renders without wrapping/overflow at `360px` in both Dark and Light mode.
   - Verify the redundant summary strip under the Hero KPI is gone on Mobile Cards; unseal Royal Vault → Stage 1 drag grip reorder (`44x44`) + inline 1-tap `Pay` → Stage 2 swipe card sheen & 1-tap `Mark Paid` → Stage 3 `CardDetailSheet` shows due/pay at top and switches cleanly between `Intel`, `History`, and `Rules` with no nested scrollbox.
   - Open `+ Add Card` wizard → step through `1 → 2 → 3` (verify live metallic preview on Step 1) → press Android Back / `Escape` and confirm `Step 3 → Step 2 → Step 1 → closed` unwinding.
   - Switch to `Wallets` tab → confirm zero duplicate embedded header/guide/subtitle; tap parent header `+ Wallet` button; open a wallet detail sheet and confirm balance chart + history scroll smoothly as one surface.
   - Switch to `Subscriptions` tab → open Add Subscription composer → verify `₹ INR` / `$ USD` toggle buttons are comfortable `>= 40px` touch targets.
2. **Expenses (`/expenses`) — Hero, Utility Bar & Wizards:**
   - At `360px` (both Dark & Light), confirm the Hero Card shows compact `{selectedMonth}` picker pill + `Insights` + `Settle` + progress readout (`<= 2` focal groups above fold). Tap `{selectedMonth}` pill to expand Year/Month tray and switch months.
   - When `> 50` expenses exist, confirm Search wraps onto its own full-width row above `Filters` + `Dialer / All List` without crowding.
   - Verify 1-tap Mark Paid still works directly on both Dialer items and List cards.
   - Open `+ Add Expense` wizard → test `1 → 2 → 3` + `<FinTrackSelect>` `Escape`/Back priority (`40` before `25`) + step unwinding (`3 → 2 → 1 → closed`).
   - Open `Settle` wizard → test `1 (Month Summary) → 2 (Review Overrides, full-flow list with >= 40px controls, zero nested scroll) → 3 (Confirm Rollover)` + step unwinding.
3. **Rotary Dialer, Category Chart & Tag Color Modal:**
   - Confirm the dialer hub displays only 2 crisp readable lines (`>= 11px`) in both Dark & Light themes, with smooth inertia flicks and detent haptics.
   - Open `Insights` → verify `<CategoryChart />` has no duplicate 6-chip legend and no nested `max-h` scrollbox; verify keyboard Tab + Enter focuses/filters SVG donut slices.
   - Open `Tag Colors` → confirm rows start collapsed as clean pills; tapping a row expands 10 non-overlapping `40px` swatches + custom hex picker (`gap-4`); test dragging custom color picker and closing quickly to confirm debounced save flushes.

## 5. Trade-offs / Notes for Review
- `CardsVaultView.tsx` (`1,007` lines) and `DashboardView.tsx` (`1,116` lines) remain as pure orchestration shells (data hydration, Dexie mutations, sync triggers, URL/sessionStorage state, and clean prop wiring) with zero dense inline sub-screens or modals.
- `dashboardConstants.ts` was created as `dashboardConstants.tsx` because it exports the `CategoryProgressTrack` JSX component.
- Android native APK was not re-built with Gradle in this run; `npx cap sync android` completed successfully with updated `out/` assets (`fintrack-pwa-v74`).
