# Validation Packet: `artha-focus-batch-3a-ledgers`

## 1. Summary & Line-Count Reductions

| File | Before (`HEAD`) | After | Reduction |
|---|---:|---:|---:|
| `frontend/src/components/tools/StrategyLedgerTool.tsx` | `4,479` lines (`211,417 B`) | `346` lines (`15,195 B`) | **−4,133 lines (−92.3% / −196.2 KB)** |
| `frontend/src/components/tools/DailyLedgerTool.tsx` | `2,288` lines (`93,098 B`) | `999` lines (`35,188 B`) | **−1,289 lines (−56.3% / −57.9 KB)** |
| `frontend/public/sw.js` | `fintrack-pwa-v74` | `fintrack-pwa-v75` | Cache bump (`fintrack-mascot-v1` untouched) |
| `.agent/` ↔ `.cursor/` UX rules & audit skill | `fintrack-pwa-v74` | `fintrack-pwa-v75` | SHA-256 parity preserved |

`git diff --stat` across 8 modified tracked files: **`356 insertions(+), 5,777 deletions(-)`**, with modular sub-components extracted into `frontend/src/components/tools/strategy/` (9 files) and `frontend/src/components/tools/daily/` (7 files).  
Zero backend, SQLite, or Dexie `v10` schema changes. All Dexie writes, LAN sync, Auto-CMP (`POST /api/strategy-ledger/quotes`), `Per Unit` / `Total Payout` dividends, Holdings sorting, 4-chart `What-If & Analytics` math, `sessionStorage` stage persistence, `LiquidPourOverlay`, `OdometerNumber`, `<FinTrackSelect>`, `tabular-nums`, `prefers-reduced-motion`, and `navigator.vibrate?.(10)` haptics are preserved.

---

## 2. What Changed (Exact Files & Contracts)

### Strategy Ledger (`frontend/src/components/tools/StrategyLedgerTool.tsx` → `tools/strategy/*`)
- `strategy/strategyHelpers.ts` (`155` lines) — Types (`ViewMode`, `HoldingsTab`, `DividendInputMode`, `ToastState`, `SheetStrategyState`, `QuickPickHolding`, `SimulatorChartsData`), constants (`SECTOR_PALETTE`, `SESSION_STATE_KEY`, `USD_INR_STORAGE_KEY`, `TRADE_ACTIONS`, `SOURCE_GROUP_PRESETS`, `BROKER_PRESETS`, `STRATEGY_TYPE_PRESETS`), pure helpers (`triggerHaptic`, `dispatchLocalChange`, `todayDateStr`, `parsePositiveNum`, `parseOptionalPositive`, `isInteractiveTarget`, `slugifyId`).
- `strategy/HoldingsPourSection.tsx` (`37` lines) — `LiquidPourOverlay` scroll-driven wrapper.
- `strategy/useStrategyLedger.ts` (`1,273` lines) — Full Dexie CRUD, `sessionStorage`/`localStorage` hydration, `handleFetchCmps` (preserving `emitAmbientActivity` inside `try/finally`), `useBackLayer` unwinding (`history`/`simulator` → `holdings` → `overview` at priority `20`, CMP edit at `25`), Auto-CMP, `sheetStrategyState`, simulator bounds/projections, and spotlight state.
- `strategy/StrategyOverviewDeck.tsx` (`475` lines) — **Calm above-the-fold Overview (`<= 2` focal groups at `360px`):**
  - Collapsed 4 competing header badges into a single crisp metadata line (`source_group · broker · market · status`).
  - Placed **Strategy Name, Deployed/Current Value, Net P&L, compact Budget/Trial bar, and primary `+ Log Action` CTA** cleanly above the fold.
  - Moved secondary 2-up `Unrealized` / `Realized & Div` split *below* the `+ Log Action` CTA.
  - Replaced 3D `rotateY` flip with flat directional slide transition (`prefers-reduced-motion` aware).
- `strategy/StrategyHoldingsView.tsx` (`607` lines) — Flat directional sub-screen (`Strategy Holdings` | `Ticker Overlap`), sort bar (`Weight`, `A–Z`, `P&L ₹/$`, `P&L %`, `Asc`/`Desc`), `HoldingsPourSection`, inline manual CMP editor input bumped to `min-h-[40px]`, and `lucide-react` `ArrowUp`/`ArrowDown` sort indicators.
- `strategy/StrategyHistoryView.tsx` (`265` lines) — Flat directional Trade Log / History sub-screen with 2-tap delete confirm, edit launcher, and realized P&L readouts.
- `strategy/StrategySimulatorView.tsx` (`958` lines) — Flat directional 4-chart `What-If & Analytics` sub-screen:
  - Chart 1 (Sector Donut): accessible wedges (`role="button"`, `tabIndex={0}`, `aria-label`, `Enter`/`Space`) + legend buttons bumped from `py-0.5` to `min-h-[40px]`.
  - Range sliders (Capital & Annual Return %): bumped from `h-5` to `min-h-[40px] h-10` with vertically centered horizon tracks.
  - Horizon (`1Y`/`3Y`/`5Y`) and preset chips all `min-h-[40px]`.
- `strategy/StrategyActionSheet.tsx` (`813` lines) — **Duolingo 3-step wizard** (`<BottomSheet>` + `useBackLayer(open, handleBackLayer, \`strategy-action:step-${step}\`, 30)` + `strategy-action-picker` at `35`):
  1. **Action & Ticker** (`actionType`, `targetStrategy`/auto-route/pick-matching, `ticker`, `stockName`/sector, optional `Pick Holding`)
  2. **Size & Price** (`dividendMode`, `qty`, `price`/`payout`, held summary with `min-h-[40px]` `Use Full Qty`, live notional preview)
  3. **Date, FX & Note** (`tradeDate`, conditional `fxRateInr` for US, `note`, final review) → `Save Action` / `Update Action`.
- `strategy/StrategyFormSheet.tsx` (`478` lines) — **Duolingo 3-step wizard** (`<BottomSheet>` + `useBackLayer(open, handleBackLayer, \`strategy-form:step-${step}\`, 30)`):
  1. **Identity** (`name`, `market`, `sourceGroup` chips + custom input)
  2. **Classification** (`broker` chips + custom input, `strategyType` chips + custom input, `status` `<FinTrackSelect>`)
  3. **Sizing & Review** (`targetBudget`, `perStockAllocation`, `reviewEndDate`, 2-tap Delete when editing) → `Save Strategy` / `Create Strategy`.
  - All preset chips bumped from `min-h-[38px]` to `min-h-[40px]`.
- `StrategyLedgerTool.tsx` (`346` lines) — Orchestrates top filter/action bar, `SkeletonBlock` hydration state, empty state, flat sub-screens, and both 3-step wizards.

### Daily Ledger (`frontend/src/components/tools/DailyLedgerTool.tsx` → `tools/daily/*`)
- `daily/dailyLedgerHelpers.tsx` (`228` lines) — Constants (`SHORT_MONTHS`, `WEEKDAYS`, `PRESET_CATEGORIES`, `CUSTOM_COLOR_SWATCHES`, `ICON_MAP`, `CUSTOM_ICON_KEYS`), `CategoryIcon`, date/slug/ID/haptic helpers, and `formatCalendarCompact`. *(Named `.tsx` for JSX `<Icon />`.)*
- `daily/CategoryIconBadge.tsx` (`124` lines) — Icon-first badge with solid `bg-[#16161A]` tooltip (Light mode safe) and `min-h-[40px] min-w-[40px]` touch target.
- `daily/CalendarDayCell.tsx` (`186` lines) — Calendar cell with `formatCalendarCompact` on mobile, press-and-hold peek tooltip, and `+N` overflow badge bumped to `text-[11px]`.
- `daily/DailyMonthHeader.tsx` (`202` lines) — **Calm Calendar Header (`360px`):** Removed redundant horizontal notebook chip strip (popover marks existing notebooks with indicator dots); bumped Month picker trigger, 12-month grid buttons, `Jump to Today`, and `Copy Pins from ...` to `min-h-[40px]`. Solid `bg-[#16161A]` popover surface.
- `daily/DailyCalendarCard.tsx` (`233` lines) — Weekday headers, animated month-swipe calendar grid, and docked `min-h-[44px]` Monthly Summary bar with expandable category breakdown.
- `daily/DailyDayEditor.tsx` (`550` lines) — Clean Day Editor top bar (`>= 40px` controls), **explicit `History` icon button (`min-h-[40px] min-w-[40px]`) on populated category rows** alongside double-tap (removed `10px` `"Double-tap row for entries"` hint), quick-add inputs bumped to `min-h-[40px]`, and **`Add Field` + `Custom Category` moved into a focused `<BottomSheet>`** (preset chips, custom input/Add button, icon buttons, and non-overlapping `h-10 w-10` color swatch cells all `>= 40px`).
- `daily/DailyHistorySheet.tsx` (`200` lines) — `<BottomSheet>` entry history drawer with `min-h-[40px]` amount/note inputs, delete buttons, and `flushAllPending` invoked before close on `Escape` / Back / backdrop / Done.
- `DailyLedgerTool.tsx` (`999` lines) — Dexie state, `autoOpenToday` logic, debounced dirty-draft flushing (`flushAllPending`), and global `useBackLayer` stack registrations (`summary: 18`, `day: 20`, `add-picker: 25`, `month-picker: 25`, `history: 30`).

### SW, Rules & Test Guard Alignment
- `frontend/public/sw.js:1-2` — Bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v75"` / `"fintrack-pwa-v75-runtime"` (`fintrack-mascot-v1` untouched).
- `.agent/rules/fintrack-ux-ideology.md:54` & `.cursor/rules/fintrack-ux-ideology.mdc:54` — Updated baseline to `fintrack-pwa-v75`.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24,73` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24,73` — Updated baseline to `fintrack-pwa-v75`.
- `frontend/tests/shellHydrationSyncPolish.test.mjs:21-22,68-74` — Updated `handleFetchCmps` static guard to inspect `tools/strategy/useStrategyLedger.ts` while keeping `SkeletonBlock` verified in `StrategyLedgerTool.tsx`.

---

## 3. Verification Results

| Check | Command | Result |
|---|---|---|
| SW syntax | `node --check frontend/public/sw.js` | **PASS** (exit `0`) |
| TypeScript | `npx tsc --noEmit` | **PASS** (exit `0`) |
| Unit tests | `node --test tests/subscriptions.test.mjs tests/bottomSheetDrag.test.mjs tests/odometerNumber.test.mjs tests/shellHydrationSyncPolish.test.mjs` | **PASS** (`22/22`, `0` fail) |
| Web build | `npm run build` | **PASS** (Next.js 16.5.1, 9/9 static routes) |
| Capacitor build | `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** (Next.js 16.5.1, 9/9 static routes) |
| Android sync | `npx cap sync android` | **PASS** (`0.202s`, `@capacitor/app@9.0.2`) |
| UTF-8 mojibake scan | Python scan across all 20 touched files | **PASS** (`MOJIBAKE_HITS=0`) |
| Static touch/style guard | Python regex check across Strategy & Daily files | **PASS** (`SUB40_MIN_H_HITS=0`, `rotateY: 0`, `preserve-3d: 0`, `bg_16161A_alpha: 0`, `h-5_range: 0`, `py-0.5_button: 0`) |
| `.agent/` ↔ `.cursor/` SHA-256 | `Get-FileHash -Algorithm SHA256` | **PASS** (`True` on both pairs: `C5D3C9BEC9...`, `7E537E281F...`) |

---

## 4. `360px` Dark / Light Manual Test Checklist

1. **Strategy Ledger Overview (`360px`, Dark & Light):** Verify Strategy Name, single metadata line, Current/Deployed Value, Net P&L, Budget/Trial bar, and **`+ Log Action`** sit cleanly above the fold without horizontal overflow; swipe left/right between strategies and confirm `Unrealized` / `Realized & Div` + `History` / `What-If` / `Holdings` buttons sit cleanly below.
2. **Flat Sub-Screens & Back Unwinding:** Open `Holdings` → `History` or `What-If` (confirm crisp flat slide transitions with zero 3D tilt). Press Android Back / `Escape` repeatedly and verify unwinding: `history` / `simulator` → `holdings` → `overview` → Tools index.
3. **Strategy 3-Step Wizards (`Log Action` & `New/Edit Strategy`):**
   - Step through `Action & Ticker` → `Size & Price` → `Date, FX & Note` (verify `Pick Holding`, US-only `FX` input, and `Per Unit` / `Total Payout` dividend toggle). Press Back from Step 3 and verify `Step 3 → Step 2 → Step 1 → closed`.
   - Open `New Strategy` / `Edit`, confirm `Identity` → `Classification` → `Sizing & Review` with `>= 40px` preset chips and Back step unwinding.
4. **What-If Sliders & Charts (`360px`):** Drag Capital & Annual Return sliders (`40px` touch height), tap Sector Donut wedges and legend rows (`>= 40px`), and verify Light mode legibility across all 4 charts.
5. **Daily Ledger Calm Header & Day Editor (`360px`, Dark & Light):** Confirm redundant notebook chip strip is gone, tap the Month header to verify indicator dots on existing notebooks, open a day, log a quick inline entry, and tap `+ Add Field` to verify the focused `<BottomSheet>` opens with `>= 40px` presets and non-overlapping custom color swatches.
6. **Daily Ledger Entry History & Dirty-Draft Flush:** On a populated category row, verify the explicit `History` icon button opens the `<BottomSheet>` (alongside double-tap). Edit an amount/note and immediately press `Escape` or Android Back — confirm the edit persists across reload/re-open without data loss.

---

## 5. Trade-offs / Notes for Review

- **Uniform flat transitions over desktop-only 3D flips:** Removed `rotateY` / `preserve-3d` uniformly across mobile and desktop for simpler, jank-free transitions with zero transform-stacking quirks (`ponytail` minimalism).
- **`StrategyFormSheet` / `StrategyActionSheet` reset on close:** Like `AddCardSheet.tsx`, wizard `step` resets in `handleClose` and on successful submit (avoiding `set-state-in-effect`).
- **Pre-existing unrelated lint note:** `node --test` emits Node's standard `MODULE_TYPELESS_PACKAGE_JSON` warning for `subscriptions.ts` (unchanged from Batch 2).
