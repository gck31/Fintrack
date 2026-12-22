# Plan: `fintrack-audit-pass3-batch-2`

## Goal
Resolve Pass 3 Audit Batch 2 (**A1, C1, J1, M1, N1**, plus **S1** impure updater fix in `HelpUI.tsx`):
- Strictly LIFO Android hardware Back & `Escape` unwinding (1 layer at a time).
- Migrate remaining modals/sheets onto `<BottomSheet>` (`z-[70]`, `max-h-[85dvh]`, safe-area padding, pull-down-at-top dismissal, `role="dialog"`).
- Portal & viewport-clamp `<HelpTip>` popovers on `360px` screens with `>= 40px` trigger target, and remove `localStorage.setItem` from inside `setOpen((prev) => ...)` in `useSectionGuide`.
- Auto-create the active month's `daily_ledgers` row (carrying over previous month's pinned categories) when opening Daily Ledger via `?today=1` (`autoOpenToday`) on an uninitialized month.
- Render the New / Edit Goal form inside `<BottomSheet>` so adding/editing a goal from the planner opens in-place.

## Files to Create / Modify
### New
- `frontend/src/lib/backStack.ts`: Module-level priority-aware LIFO back-stack (`pushBackLayer`, `popTopBackLayer`, `hasActiveBackLayer`, `useBackLayer`, plus inspection/test helpers).
- `frontend/scripts/verify-pass3-batch2.mjs`: Automated Node verification script checking `backStack.ts` LIFO + priority ordering, `useBackLayer` cleanup semantics, and basic regression checks.

### Modify
- `frontend/src/components/AppShell.tsx`: Check `popTopBackLayer()` first on Capacitor `backButton`, `window` capture `fintrack:android-back`, and `window` capture `Escape`.
- `frontend/src/components/FinanceToolsView.tsx`: Wire mobile stage (`priority 10`, keyed by `mobileStage`) and Reorder sheet (`priority 30`) to `useBackLayer`; migrate Reorder sheet to `<BottomSheet>`.
- `frontend/src/components/tools/DailyLedgerTool.tsx`: Wire `summaryOpen` (`18`), `selectedDay` (`20`), `showAddPicker`/`monthPickerOpen` (`25`), and `historyCategoryKey` (`30`) to `useBackLayer`; migrate Entry History modal to `<BottomSheet>` flushing pending edits on close; auto-create current month's `daily_ledgers` + carry over previous month's pinned categories on `autoOpenToday` (`?today=1`).
- `frontend/src/components/tools/GoalProfilesView.tsx`: Wire `showProfileForm` (`20`), `showGoalForm` (`22`), `checkinGoalId` (`25`) to `useBackLayer`; migrate New / Edit Goal form into `<BottomSheet>`.
- `frontend/src/components/tools/LoanProfilesSection.tsx`: Wire `editing` (`22`) to `useBackLayer`.
- `frontend/src/components/tools/StrategyLedgerTool.tsx`: Wire `viewMode !== "overview"` (`20`, keyed by `viewMode`), `editingCmpTicker` (`25`), `strategyModalOpen` (`30`), `actionSheetOpen` (`30`), `strategyPickerOpen` (`35`) to `useBackLayer` with capture-phase guard checking `hasActiveBackLayer()`; migrate Add / Edit Strategy modal to `<BottomSheet onSubmit={handleSaveStrategy}>`.
- `frontend/src/components/TagColorModal.tsx`: Migrate to `<BottomSheet>` and wire `open` (`30`) to `useBackLayer`.
- `frontend/src/components/HelpUI.tsx`: Upgrade `<HelpTip>` trigger to `min-h-[40px] min-w-[40px]`, portal open popover to `document.body` at `z-[75]` with viewport-clamped `left`/`top`/`bottom` coordinates (`12px` margin) and auto-flip above/below, wire to `useBackLayer` (`40`), and move `localStorage.setItem` out of `setOpen((prev) => ...)` in `useSectionGuide`.
- `frontend/src/components/FinTrackSelect.tsx`: Wire open select sheet to `useBackLayer` (`40`) while keeping `isFinTrackSelectOpen()` accurate.
- `frontend/public/sw.js`: Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v62"` / `"fintrack-pwa-v62-runtime"`.
- `.agent/rules/fintrack-ux-ideology.md`, `.cursor/rules/fintrack-ux-ideology.mdc`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md`, `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`: Update SW baseline to `fintrack-pwa-v62` (keep `.agent`/`.cursor` byte-identical).

## Verification
- `node frontend/scripts/verify-pass3-batch2.mjs`
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- UTF-8 mojibake scan & `.agent`/`.cursor` byte-equality check.
