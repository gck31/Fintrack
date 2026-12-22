# Validation Packet: fintrack-audit-pass3-batch-3

## What Changed (`file:line` Audit Item Mapping)

Full unified diff exported to [`Tasks/fintrack-audit-pass3-batch-3/diff.patch`](diff.patch) (`12 files changed, 705 insertions(+), 299 deletions(-)`).

### D1 — Safe Vertical Scroll on Calculator Result Cards
- `frontend/src/components/FinanceToolsView.tsx:454-470` — Restricted `handleOutputSwipe` strictly to horizontal stage transitions (`left`/`right`) so vertical scrolling never exits to the tool slider.
- `frontend/src/components/FinanceToolsView.tsx:1543-1552`, `2225-2234`, `2746-2755`, `3198-3207` — Replaced `touch-none` with `touch-pan-y` and changed `drag={isMobileScreen && mobileStage === "output"}` to `drag={isMobileScreen && mobileStage === "output" ? "x" : false}` on EMI, SIP, SWP, and Prepay-vs-Invest result cards.
- `frontend/src/components/FinanceToolsView.tsx:1681-1704`, `2343-2367`, `2831-2855`, `3315+`, `3510+` — Replaced the non-interactive `↑ Tools · ↓ Params` text hint with a tappable `Params` button (`min-h-[40px]`), matching the top-bar `All Tools` button.
- `frontend/src/components/tools/RealValueProjectorView.tsx:182-194`, `425-433` — Same `touch-pan-y` + `drag="x"` restriction on the Real Value result card.

### E1 — 2-Tap Delete Confirmation & Haptics on Goals / Loans
- `frontend/src/components/tools/GoalProfilesView.tsx:92-100`, `200-217`, `280-298`, `403-417`, `662-676` — Replaced instant single-tap deletes on Goal Profiles and Goals with 2-tap `"Confirm"` (4-second auto-reset timer refs with unmount cleanup, rose highlight `bg-rose-500/20 border-rose-500/40 text-rose-300`, `triggerHaptic(10)`). Added `triggerHaptic(10)` to profile save, goal save, and yearly value check-in actions.
- `frontend/src/components/tools/LoanProfilesSection.tsx:102-108`, `194`, `205-221`, `395-409` — Replaced instant single-tap delete on Loan Profiles with 2-tap `"Confirm"` (4-second auto-reset timer ref with unmount cleanup, rose highlight, `triggerHaptic(10)`). Added `triggerHaptic(10)` to profile save.

### F1 — 360px Chart Legibility (`StrategyLedgerTool.tsx`)
- `frontend/src/components/tools/StrategyLedgerTool.tsx:2924-2980` — Stock Weight Bar Chart (`w = 320`, `rowH = 26`, `labelW = 82`, `valW = 50`, `fontSize="11"`, `r.ticker.slice(0, 9)`). Rendered text on a `294px` container is ~`10.1px` (`>= 9px`).
- `frontend/src/components/tools/StrategyLedgerTool.tsx:3041-3095` — Winners vs. Laggards chart narrowed from `w = 440` to `w = 320` (`rowH = 26`, `labelW = 80`, `valW = 68`, `fontSize="11"`, `r.ticker.slice(0, 9)`). Rendered text on a `294px` container is ~`10.1px` (up from `6.35px`).
- `frontend/src/components/tools/StrategyLedgerTool.tsx:3161-3265` — Projected Trajectory chart narrowed from `w = 360` to `w = 320` (`padL = 62`, `padR = 14`, `padB = 30`, `fontSize="11"` on Y-axis and X-axis tick labels). Rendered text on a `294px` container is ~`10.1px` (up from `7.35px`).

### G1 — Compact Mobile Calendar Amounts (`DailyLedgerTool.tsx`)
- `frontend/src/components/tools/DailyLedgerTool.tsx:169-178` — Added `formatCalendarCompact(amount)` (formats `>= ₹1,000` as `₹1.2K`, `>= ₹1L` as `₹1.2L`, `>= ₹1Cr` as `₹1.2Cr`) without mutating global `formatIndianCompact` used by calculators (where `₹15,000` stays uncompacted).
- `frontend/src/components/tools/DailyLedgerTool.tsx:439-442` — Renders `formatCalendarCompact(dayTotal)` below `sm` and full `formatINR(dayTotal)` on `sm+` inside `CalendarDayCell`.

### H1 — Tag Color Swatch Targets & Debounced Color Picker (`TagColorModal.tsx`)
- `frontend/src/components/TagColorModal.tsx:222-255` — Added `relative before:absolute before:-inset-2 before:content-['']` on all swatch buttons and the custom color `<label>` (`24px` circle → `40px` touch target) with `gap-3.5` spacing and `triggerHaptic(10)` on swatch selection.
- `frontend/src/components/TagColorModal.tsx:100-188` — Buffered native `<input type="color">` changes in local `draftColors` state and committed (`saveTagColorLocal` + `syncWithServer`) via 300ms debounce, `onBlur`, and unmount/close flush.

### I1 — Remaining `>= 40px` Touch Targets
- `frontend/src/components/FinanceToolsView.tsx:1002-1010`, `1089-1116`, `1218-1225`, `1334-1410`, `1681-1792`, `1978-2032`, `2195-2205`, `2343-2371`, `2615-2620`, `2831-2859`, `3078-3095`, `3315+`, `3510+` — Upgraded tool chips, slider pagination dots (`min-h-[40px] px-1.5 flex items-center`), desktop tool pills, preset chips, `Years`/`Months` toggles, `Yearly`/`Monthly` toggles, `Expand`/`Hide`, and mobile edge buttons to `min-h-[40px]`.
- `frontend/src/components/tools/GoalProfilesView.tsx:385-417`, `662-755` — Upgraded profile/goal edit & delete buttons (`min-h-[40px] min-w-[40px]`), profile selector pills, `New Profile`, `Add Goal`, `Create`/`Rename`/`Cancel`, `Yearly Value Update`, check-in toggle/inputs/`Log`, and `Save to` button to `min-h-[40px]`.
- `frontend/src/components/tools/LoanProfilesSection.tsx:340-409`, `427-640` — Upgraded edit/delete/close/custom-prepay remove buttons to `min-h-[40px] min-w-[40px]` and action pills/inputs/`Add Prepay`/`Load into EMI Calculator` to `min-h-[40px]`.
- `frontend/src/components/tools/StrategyLedgerTool.tsx:1890-1913`, `3140` — Gave strategy deck pagination dots `min-h-[40px] px-1.5 flex items-center justify-center` hit-pads without changing visual dot size; upgraded simulator `1Y`/`3Y`/`5Y` pills to `min-h-[40px] min-w-[40px]`.
- `frontend/src/components/tools/DailyLedgerTool.tsx:1145-1235`, `1680-1935` — Upgraded month/year arrows, day steppers (`Previous day`/`Next day`), mobile back pill, desktop close button, quick-add `+`, pin button, remove `X`, quick-add save/cancel buttons, custom icon buttons, and custom color swatches (`before:-inset-2`) to `>= 40px`.
- `frontend/src/components/tools/RealValueProjectorView.tsx:256`, `683`, `770` — Upgraded asset preset chips and `← Output` / `Output →` buttons to `min-h-[40px]`.

### K1 — Sticky Action Footer & Enter-to-Advance
- `frontend/src/components/tools/StrategyLedgerTool.tsx:3620`, `4088` — Made the Log EOD Action sheet Save/Cancel footer `sticky bottom-0` with opaque theme-aware `bg-[#16161A] backdrop-blur-md border-t border-white/[0.08]` (covered by `html.light` override in `globals.css:406`).
- `frontend/src/components/FinanceToolsView.tsx:472-479`, `1324-1505`, `2007-2205`, `2602-2715`, `3058-3175` — Added `enterKeyHint="done"` and `handleParamEnterKey` (`Enter` → blur / advance to `output` stage on mobile) across all calculator parameter inputs.
- `frontend/src/components/tools/RealValueProjectorView.tsx:196-203`, `287-405` — Added `enterKeyHint="done"` and `handleParamEnterKey` on all Real Value parameter inputs.

### T1 — Light-Mode Chart Axes, Tick Labels & `tabular-nums`
- `frontend/src/components/tools/RealValueProjectorView.tsx:514-575`, `601-662` — Upgraded both desktop inline and mobile left-stage SVG chart axes from `text-zinc-500/25` to `text-zinc-500/60`, added bottom padding, and added `Yr 0` / `Yr {midYr}` / `Yr {maxYr}` `<text fill="currentColor" className="font-mono tabular-nums text-zinc-500">` tick labels.
- `frontend/src/components/tools/LoanProfilesSection.tsx:760-830` — Same `text-zinc-500/60` axis upgrade and `Yr 0` / `Yr {midYr}` / `Yr {maxYr}` tick labels.
- Added `tabular-nums` to all remaining `font-mono` numeric figures/inputs across `GoalProfilesView.tsx`, `LoanProfilesSection.tsx`, `RealValueProjectorView.tsx`, and `FinanceToolsView.tsx`.

### Cleanup, SW Cache & Doc Sync
- `frontend/src/components/tools/StrategyLedgerTool.tsx:27`, `61`, `429` — Removed leftover no-op capture-phase `useEffect` from Batch 2 and dropped unused `hasActiveBackLayer` and `isFinTrackSelectOpen` imports.
- `frontend/public/sw.js:1-2` — Bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v63"` / `"fintrack-pwa-v63-runtime"`.
- `.agent/rules/fintrack-ux-ideology.md:47`, `.cursor/rules/fintrack-ux-ideology.mdc:47`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24,66`, `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24,66` — Updated baseline strings to `fintrack-pwa-v63` (both pairs verified byte-identical via SHA-256).

> **Note:** `L1` (Settings tabs) and `O1` (native `<select>` controls) were already resolved in `v60` and were left untouched.

---

## Verification Results

All checks ran cleanly with exit code `0`:

| Command | Result |
| --- | --- |
| `node frontend/scripts/verify-pass3-batch1.mjs` | `PASS` (`PASS3_BATCH1_UNIT_CHECKS_OK`) |
| `node frontend/scripts/verify-pass3-batch2.mjs` | `PASS` (`PASS: verify-pass3-batch2 (all backStack + HelpUI assertions passed)`) |
| `node --check frontend/public/sw.js` | `PASS` (`SW_SYNTAX_OK`) |
| `npx tsc --noEmit` | `PASS` (`TSC_OK`) |
| `npm run build` (web production build) | `PASS` (`WEB_BUILD_OK` — 9/9 static pages generated) |
| `$env:CAPACITOR_BUILD="1"; npm run build` | `PASS` (`CAP_BUILD_OK` — 9/9 static pages generated) |
| `npx cap sync android` | `PASS` (`CAP_SYNC_OK` — synced in `1.239s`) |
| `.agent`/`.cursor` SHA-256 byte-identity check | `PASS` (`True` for both rule and skill pairs) |
| UTF-8 mojibake scan across all 12 modified files | `PASS` (`0` accidental hits; 8 hits are intentional regex/doc examples in `SKILL.md:65`) |
| Residual pattern audit (`touch-none`, `min-h-[34px]`, `text-zinc-500/25`, `font-mono` w/o `tabular-nums`, `fontSize="9"`) | `PASS` (`0` remaining violations in target files; 3 `DailyLedgerTool` `h-7`/`h-9` hits are non-interactive `<span>` badges) |

---

## Manual Test Checklist (360px Android)

- [ ] **Vertical scroll over tall calculator output cards (`D1`):** Open EMI, SIP, SWP, Prepay vs Invest, and Real Value on mobile, tap Calculate, then scroll vertically down and back up over the output card face — confirm smooth native scrolling with zero accidental jump back to All Tools; swipe left/right to verify Breakup/Schedule/Chart and Profiles/Compare/Cross-Asset stages still work, and tap `Params` to return.
- [ ] **Enter-to-advance (`K1`):** Focus a parameter input on mobile, type a number, and press keyboard `Done` / `Enter` — confirm keyboard blurs and advances directly to the `output` stage.
- [ ] **2-tap delete confirm on Goals & Loans (`E1`):** Tap trash on a Goal Profile, Goal, and Loan Profile — confirm 1st tap vibrates briefly, switches to rose `"Confirm"`, auto-resets after ~4s if untouched, and deletes only on 2nd tap. Verify edit/delete buttons are comfortable `>= 40px` taps.
- [ ] **Strategy Ledger 360px charts & pagination dots (`F1`, `I1`):** Open Strategy Ledger `What-If & Analytics` and confirm Stock Weight, Winners vs. Laggards, and Projected Trajectory chart labels are crisp and readable without overlapping; test tapping deck pagination dots (`>= 40px` vertical hit area).
- [ ] **Sticky Log EOD Action footer (`K1`):** Open `+ Log Action`, focus the Note/Price field with the Android soft keyboard open, and verify `Cancel` / `Save Action` stays pinned cleanly at the bottom of the sheet in both Dark and Light modes.
- [ ] **Compact calendar `₹1.2K` cells & steppers (`G1`, `I1`):** In Daily Ledger on 360px, log an amount `>= ₹1,000` (e.g., `1200`) and confirm the calendar cell displays `₹1.2K` without truncation (and full `₹1,200` on wider/desktop viewports); verify month/day stepper arrows and row `+`/Pin/`X` controls are comfortably tappable.
- [ ] **Debounced TagColor picker (`H1`):** Open Tag Colors modal, tap a preset swatch (confirm haptic feedback), then drag continuously inside the custom color wheel — verify the tag pill previews smoothly live and IndexedDB/sync only fires after pausing (~300ms) or closing the picker.
- [ ] **Light-mode chart axes (`T1`):** Switch to Light mode and inspect the Real Value Projector chart and Saved Loan Profiles balance chart — confirm the baseline axis (`text-zinc-500/60`) and `Yr 0` / mid / end year tick labels are crisp and readable.

---

## Trade-offs / Notes for Review
- **Local `formatCalendarCompact` in `DailyLedgerTool.tsx`:** `formatIndianCompact` in `frontend/src/lib/format.ts` intentionally returns full `formatINR(amount)` for amounts `< ₹1L` (so calculators display `₹15,000` instead of `₹15K`). Adding a scoped `formatCalendarCompact` helper inside `DailyLedgerTool.tsx` satisfies the compact `₹1.2K` mobile calendar cell requirement without changing existing calculator displays across the app.
- **Horizontal-only drag on calculator output cards (`D1`):** Using `drag="x"` + `touch-pan-y` completely eliminates vertical drag collisions with native page scrolling while preserving crisp horizontal stage swipes (`←` / `→`). The non-interactive `↑ Tools · ↓ Params` text was replaced with a tappable `Params` button (alongside `All Tools` in the sticky top bar) so every transition stays 2-way and discoverable.
- **No APK rebuild:** Per scope, `npx cap sync android` updated the Android WebView assets; Gradle APK assembly was not requested.
