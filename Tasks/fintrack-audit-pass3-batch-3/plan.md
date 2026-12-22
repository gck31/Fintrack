# Plan: fintrack-audit-pass3-batch-3

## Scope
Resolve remaining Pass 3 UI/UX Audit items (`D1`, `E1`, `F1`, `G1`, `H1`, `I1`, `K1`, `T1`). L1 and O1 were already resolved in `v60` and are out of scope.

## Files to Modify
1. `frontend/src/components/FinanceToolsView.tsx` (`D1`, `I1`, `K1`)
   - Replace `touch-none` with `touch-pan-y` and restrict calculator output card drag to horizontal (`drag="x"`) so vertical scrolling never triggers exiting to the tool slider.
   - Upgrade `min-h-[34px]` / `min-h-[38px]` / `py-1` presets, toggles, mobile stage hint buttons, and pagination dots to `>= 40px` touch targets.
   - Add `enterKeyHint="done"` and `onKeyDown` Enter-to-advance handler on calculator parameter inputs.
2. `frontend/src/components/tools/RealValueProjectorView.tsx` (`D1`, `T1`, `I1`, `K1`)
   - Replace `touch-none` with `touch-pan-y` and `drag="x"` on the output card; add `enterKeyHint="done"` and Enter-to-advance on parameter inputs.
   - Upgrade SVG chart axes from `text-zinc-500/25` to `text-zinc-500/60` and add readable start/mid/end year `<text>` tick labels (`font-mono tabular-nums`).
   - Upgrade `min-h-[34px]` buttons to `min-h-[40px]` and add `tabular-nums` to remaining `font-mono` figures.
3. `frontend/src/components/tools/GoalProfilesView.tsx` (`E1`, `T1`, `I1`)
   - Replace instant single-tap deletes on Goal Profiles and Goals with 2-tap `"Confirm"` (4s auto-reset timer with unmount cleanup, rose highlight, `triggerHaptic(10)`).
   - Upgrade profile/goal edit & delete buttons and interactive chips/actions to `min-h-[40px] min-w-[40px]` / `min-h-[40px]`.
   - Add `tabular-nums` to all remaining `font-mono` figures and `triggerHaptic(10)` on save/check-in state changes.
4. `frontend/src/components/tools/LoanProfilesSection.tsx` (`E1`, `T1`, `I1`)
   - Replace instant single-tap delete on Loan Profiles with 2-tap `"Confirm"` (4s auto-reset timer with unmount cleanup, rose highlight, `triggerHaptic(10)`).
   - Upgrade edit/delete/close/prepay icon buttons to `min-h-[40px] min-w-[40px]`.
   - Add `tabular-nums` to all remaining `font-mono` figures and `triggerHaptic(10)` on save/delete state changes.
   - Upgrade SVG chart axis from `text-zinc-500/25` to `text-zinc-500/60` with start/mid/end year `<text>` tick labels.
5. `frontend/src/components/tools/StrategyLedgerTool.tsx` (`F1`, `K1`, `I1`, cleanup)
   - Make Stock Weight (`w=320`, `fontSize="11"`), Winners vs. Laggards (`w=320`, `fontSize="11"`), and Projected Trajectory (`w=320`, `fontSize="11"`) charts legible on 360px screens (`>= 9px` rendered text).
   - Make Log EOD Action sheet Save/Cancel footer `sticky bottom-0` with opaque theme-aware `bg-[#16161A]` + top border so it stays reachable when keyboard is open.
   - Give strategy deck pagination dots `min-h-[40px] px-1.5 flex items-center` hit-pads without changing visual dot size.
   - Upgrade `1Y`/`3Y`/`5Y` simulator timeframe pills from `min-h-[34px]` to `min-h-[40px]`.
   - Remove leftover no-op capture-phase `useEffect` and unused `hasActiveBackLayer` / `isFinTrackSelectOpen` imports.
6. `frontend/src/components/tools/DailyLedgerTool.tsx` (`G1`, `I1`)
   - Add `formatCalendarCompact(amount)` (formats `>= 1000` as `₹1.2K`, `>= 1L` as `₹1.2L`, `>= 1Cr` as `₹1.2Cr`) without altering global `formatIndianCompact` used by calculators; render compact below `sm` and full `formatINR` on `sm+` in `CalendarDayCell`.
   - Upgrade day steppers, month/year arrows, quick-add `+`, pin, remove `X`, check/cancel, icon/color pickers to `min-h-[40px] min-w-[40px]`.
7. `frontend/src/components/TagColorModal.tsx` (`H1`)
   - Add `relative before:absolute before:-inset-2 before:content-['']` on swatch buttons and custom color picker label (`>= 40px` hit target) with `gap-3.5` spacing and `navigator.vibrate?.(10)`.
   - Buffer native `<input type="color">` changes in local draft state and commit via 300ms debounce / `onBlur` (flushed on close/unmount).
8. `frontend/public/sw.js` & `.agent`/`.cursor` rule/skill baselines
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `fintrack-pwa-v63` / `fintrack-pwa-v63-runtime`.
   - Update `.agent` and `.cursor` `SKILL.md` and `fintrack-ux-ideology` baselines to `fintrack-pwa-v63`, keeping pairs byte-identical.

## Verification
- `node frontend/scripts/verify-pass3-batch1.mjs`
- `node frontend/scripts/verify-pass3-batch2.mjs`
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- UTF-8 mojibake scan & `.agent`/`.cursor` byte-identity check
- Write `Tasks/fintrack-audit-pass3-batch-3/validation-packet.md`
