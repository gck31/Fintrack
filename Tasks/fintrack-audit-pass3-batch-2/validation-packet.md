# Validation Packet: `fintrack-audit-pass3-batch-2`

## What Changed

Resolved Pass 3 Audit Batch 2 (**A1, C1, J1, M1, N1**, plus **S1** pure updater fix in `HelpUI.tsx`), bumped SW cache baseline to `fintrack-pwa-v62`, and synced Android assets.

### Exact `file:line` Changes
- **`frontend/src/lib/backStack.ts`** *(new)*
  - Priority-aware module-level LIFO back-stack (`pushBackLayer`, `popTopBackLayer`, `hasActiveBackLayer`, `getBackLayerCount`, `peekBackLayerId`, `clearBackStack`, `useBackLayer`).
  - Removes entry before invoking `onClose` so thrown exceptions never corrupt the stack; `useBackLayer` keeps `onClose` fresh via ref inside `useEffect` so re-renders never jump stack order.
- **`frontend/src/components/AppShell.tsx:24,221,229,246`**
  - Calls `popTopBackLayer()` first inside Capacitor `backButton` (`L246`) and in `window` capture listeners for `Escape` (`L221`) and synthetic `fintrack:android-back` (`L229`). Only falls through to legacy listeners → route `"/"` → `exitApp()` when the stack is empty.
- **`frontend/src/components/FinanceToolsView.tsx:31,403-417,3480`**
  - **A1:** Migrated mobile stage unwind (`priority 10`, keyed by `finance-tools-stage:${mobileStage}` so multi-step stages re-arm after pop) and Reorder sheet (`priority 30`) to `useBackLayer`.
  - **C1:** Migrated **Reorder Finance Tools** modal from `fixed inset-0 z-50 ... max-h-[88vh]` to `<BottomSheet>` (`z-[70]`, `max-h-[85dvh]`, safe-area padding, pull-down dismissal, `role="dialog"`).
- **`frontend/src/components/tools/DailyLedgerTool.tsx:41,551-612,660-671,2111`**
  - **M1:** Added `dataLoaded` gate after Dexie hydration; inside the `autoOpenToday` (`?today=1`) effect (`L551-L612`), automatically creates the active month's `daily_ledgers` row (checking `month_label` to avoid duplicates) and copies previous month's pinned categories into `daily_ledger_pins` before opening `selectedDay`.
  - **A1:** Migrated `summaryOpen` (`18`), `selectedDay` (`20`, flushes pending debounced edits), `showAddPicker` (`25`), `monthPickerOpen` (`25`), and `historyCategoryKey` (`30`, flushes pending edits) to `useBackLayer`.
  - **C1:** Migrated **Entry History** modal to `<BottomSheet>` (`L2111`), flushing pending edits on close and upgrading close/delete/Done controls to `>= 40px`. Removed unused `createPortal` import.
- **`frontend/src/components/tools/GoalProfilesView.tsx:15,108-115,425`**
  - **A1:** Migrated `showProfileForm` (`20`), `showGoalForm && Boolean(selectedProfileId)` (`22`), and `checkinGoalId` (`25`) to `useBackLayer`.
  - **N1:** Moved **New / Edit Goal** form into `<BottomSheet onSubmit={handleSaveGoal}>` (`L425`) so tapping "Add Goal" from the planner opens in-place with safe-area clearance and `>= 40px`/`44px` controls.
- **`frontend/src/components/tools/LoanProfilesSection.tsx:14,112`**
  - **A1:** Migrated `editing` loan profile editor (`priority 22`) to `useBackLayer`.
- **`frontend/src/components/tools/StrategyLedgerTool.tsx:30,410-439,4131`**
  - **A1:** Registered `viewMode !== "overview"` (`priority 20`, keyed by `strategy-view:${viewMode}`), `editingCmpTicker` (`25`), `strategyModalOpen` (`30`), `actionSheetOpen` (`30`), and `strategyPickerOpen` (`35`) on `useBackLayer` (above `FinanceToolsView`'s stage `10`, below `FinTrackSelect`/`HelpTip` `40`), with capture-phase guard checking `hasActiveBackLayer()` / `isFinTrackSelectOpen()`.
  - **C1:** Migrated **Add / Edit Strategy** modal to `<BottomSheet onSubmit={handleSaveStrategy}>` (`L4131`), removing duplicate manual touch-dismiss ref (`stratModalTouchRef`).
- **`frontend/src/components/TagColorModal.tsx:5,43,167`**
  - **A1 + C1:** Migrated to `<BottomSheet>` (`L167`) and registered `open` (`priority 30`) on `useBackLayer`.
- **`frontend/src/components/HelpUI.tsx:4,7,35,107,124,155,161`**
  - **J1:** Upgraded `<HelpTip>` trigger button to `min-h-[40px] min-w-[40px]`; portaled open popover to `document.body` at `z-[75]` (`L107,L124`) with viewport-clamped `left` / `top` / `bottom` (`12px` horizontal margin) and auto flip above/below on open, `resize`, and capture `scroll`; wired `open` (`priority 40`) to `useBackLayer`.
  - **S1:** Removed `localStorage.setItem` side effect from inside `setOpen((prev) => ...)` in `useSectionGuide` (`L155,L161`).
- **`frontend/src/components/FinTrackSelect.tsx:5,93`**
  - **A1:** Wired open select listbox to `useBackLayer(open, handleClose, "fintrack-select", 40)` while retaining `isFinTrackSelectOpen()` tracking.
- **`frontend/scripts/verify-pass3-batch2.mjs`** *(new)*
  - Node assertions for empty stack, equal-priority strict LIFO, priority-aware LIFO (child-before-parent mount order), out-of-order idempotent unsubscribe, exception safety, and `HelpUI.tsx` static checks (S1 pure updater + J1 `>= 40px` + portal + `z-[75]`).
- **SW & Docs Hygiene**
  - `frontend/public/sw.js:1-2`: Bumped to `"fintrack-pwa-v62"` / `"fintrack-pwa-v62-runtime"`.
  - `.agent/rules/fintrack-ux-ideology.md:47`, `.cursor/rules/fintrack-ux-ideology.mdc:47`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24`, `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24`: Updated baseline to `fintrack-pwa-v62` (byte-identical pairs).

## Verification Results

| Check | Result | Output Summary |
| --- | --- | --- |
| `node scripts/verify-pass3-batch2.mjs` | **PASS** | `PASS: verify-pass3-batch2 (all backStack + HelpUI assertions passed)` |
| `node scripts/verify-pass3-batch1.mjs` | **PASS** | `PASS3_BATCH1_UNIT_CHECKS_OK` |
| `node --check public/sw.js` | **PASS** | Exit code 0 |
| `npx tsc --noEmit` | **PASS** | Exit code 0 (0 errors) |
| `npm run build` | **PASS** | Compiled in 11.3s, TypeScript finished in 16.2s, 9/9 static pages generated |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** | Compiled in 9.7s, TypeScript finished in 9.5s, 9/9 static pages generated |
| `npx cap sync android` | **PASS** | Copied web assets to `android\app\src\main\assets\public`, sync finished in 0.136s |
| `.agent` / `.cursor` SHA-256 parity | **PASS** | `fintrack-ux-ideology` (`53a005618bfe`), `SKILL.md` (`ad2d918ad16b`) byte-identical |
| UTF-8 mojibake scan (Python UTF-8) | **PASS** | `0` accidental hits across all source/rule/SW files (6 matches are intentional documented example patterns inside `fintrack-ui-ux-audit/SKILL.md`) |

## Manual Test Checklist (360px Android)

1. **Strict LIFO Single Back Press (A1):**
   - Open `Tools` → `Daily Ledger` → tap a day → double-tap a category to open **Entry History** → tap a `<HelpTip>` info icon inside a modal/card → press Android Back repeatedly: confirm **only** `HelpTip` closes first, then **Entry History** (edits flushed), then **Day sheet**, then returns to **Tools slider**, then **Home**.
   - Open `Tools` → `EMI & Loans` → `Saved Loan Profiles` → Edit → open `Default Schedule View` (`FinTrackSelect`) → press Back once: select closes while Loan editor stays open; press Back again: Loan editor closes.
   - Open `Tools` → `Strategy Ledger` → `New/Edit Strategy` → open a `FinTrackSelect` dropdown → press Back once: dropdown closes; press Back again: Strategy sheet closes without leaving Strategy Ledger.
2. **Migrated `<BottomSheet>` Clearance & Pull-Down (C1):**
   - Open **Reorder Tools** (`FinanceToolsView`), **Add / Edit Strategy** (`StrategyLedgerTool`), **Entry History** (`DailyLedgerTool`), and **Tag Colors** (`DashboardView`). Confirm each renders above the bottom nav bar with bottom CTA clear of the Android gesture bar, `max-h-[85dvh]` scroll when content is tall, and pull-down-at-top dismissal (`scrollTop <= 2`).
3. **Goal Form In-Place Sheet (N1):**
   - On `Goal Profiles`, scroll to the bottom Quick Goal Target Calculator, tap **Save to \<Profile\>**, and verify the **New Goal** form opens immediately in-place inside `<BottomSheet>` with no scroll jump.
4. **Left-Edge `<HelpTip>` on 360px (J1):**
   - Tap left-edge and right-edge `<HelpTip>` icons inside cards with `overflow-hidden`. Confirm `>= 40px` tap target, zero horizontal clipping (`12px` margin from viewport edges), crisp auto-flip above/below, and single-Back dismissal.
5. **Deep-Link `+ Daily Spend` on Uninitialized Month (M1):**
   - On a month with no `daily_ledgers` row yet (or after deleting the current month's row in DevTools/IndexedDB), navigate via `/tools?tool=daily-ledger&today=1`. Confirm the month's `daily_ledgers` row is auto-created (carrying over previous month's pinned categories) before `selectedDay` opens so logged entries are never orphaned.

## Trade-offs / Notes for Review
- `backStack.ts` uses an optional numeric `priority` (`10` stage, `18` summary, `20–25` sheet/editor, `30–35` nested modal/picker, `40` `FinTrackSelect`/`HelpTip`) so child sheets and popovers always pop above parent stages even when React executes child `useEffect`s before parent `useEffect`s. Equal-priority entries remain strictly LIFO.
- `FinanceToolsView` (`finance-tools-stage:${mobileStage}`) and `StrategyLedgerTool` (`strategy-view:${viewMode}`) include their stage in the `useBackLayer` `id` so popping one sub-stage re-arms the remaining sub-stage on the next render without needing persistent stack entries.
- `StrategyLedgerTool.tsx:435-441` keeps a minimal no-op capture-phase listener checking `hasActiveBackLayer()` / `isFinTrackSelectOpen()` as a placeholder documenting cooperation with `backStack`; it can safely be removed in a future cleanup since all Strategy Ledger layers now live on `useBackLayer`.
