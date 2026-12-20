# Validation Packet: fintrack-select-dialer-mascot-tab-and-artha-focus

## What Changed
1. **Shared `<FinTrackSelect>` Component (`frontend/src/components/FinTrackSelect.tsx`)**
   - Built a reusable trigger button (`min-h-[42px] w-full flex items-center justify-between gap-2 rounded-xl bg-[#0D0D0F] border border-white/10 px-3 py-2 text-sm text-white`) with `ChevronDown`, opening a `<BottomSheet>` (`z-[70]`, `role="listbox"`, `min-h-[44px]` option rows, active emerald highlight + `Check` icon, `navigator.vibrate?.(10)` haptic feedback).
   - Supports optional `searchable?: boolean` (auto-enabled when `options.length >= 10`), `swatch`, `badge`, `description`, and `disabled` per option.
   - Dismisses cleanly on `Escape` and `fintrack:android-back` via capture-phase listeners with `stopImmediatePropagation()` plus exported `isFinTrackSelectOpen()` guard for capture-phase parent modal listeners (`StrategyLedgerTool.tsx`), so closing a select sheet never closes its parent modal.

2. **Repo-Wide Native `<select>` Migration (`8` → `0` remaining)**
   - Before audit across `frontend/src/**/*.tsx`: **8** native `<select>` elements across 5 files (`FinanceToolsView.tsx`, `DailyLedgerTool.tsx`, `GoalProfilesView.tsx`, and `RealValueProjectorView.tsx` already had `0`).
   - Migrated controls:
     1. `frontend/src/components/CardsVaultView.tsx` — **Network** (`VISA`, `Mastercard`, `Amex`, `RuPay`, `Diners`)
     2. `frontend/src/components/CardsVaultView.tsx` — **Metallic Finish** (`CARD_THEME_OPTIONS` with gradient color `swatch` previews matching `cardGradient`)
     3. `frontend/src/components/DashboardView.tsx` — **Category** (`categoryOptions` with `getCategoryColor` `swatch`)
     4. `frontend/src/components/DashboardView.tsx` — **Payment Mode** (`paymentModes` with `getTagColorHex` `swatch` + `(Unassigned)`)
     5. `frontend/src/components/DashboardView.tsx` — **Tier** (`Core Active (1)`, `Periodic / Invest (2)`, `Paused (0)` with status `swatch`)
     6. `frontend/src/components/SyncExportView.tsx` — **OpenRouter `:free` Models** (auto-searchable when `>= 10` models, `badge` for context length like `128K ctx`, `description` for slug, custom slug support)
     7. `frontend/src/components/tools/LoanProfilesSection.tsx` — **Default Schedule View** (`Yearly`, `Monthly`)
     8. `frontend/src/components/tools/StrategyLedgerTool.tsx` — **Status** (`Active`, `Paused`, `Completed` with status `swatch` + `isFinTrackSelectOpen()` guard in capture-phase `Escape`/`fintrack:android-back` handlers)

3. **Rotary Dialer Tap-to-Switch Bounce-Back Fix (`frontend/src/components/RotaryCategoryDialer.tsx`)**
   - **Exact Root Cause:**
     1. **Primary (`useMotionValueEvent` fighting `snapToIndex`):** When tapping a category pill or the center `SPIN · TAP` hub, `snapToIndex(targetIdx)` immediately updated `lastDetentRef.current = clampedIdx`, called `onSelectSlot(slot.id)` (queuing an async React state update), and started `animate(rotationMV, targetRot, { type: "spring", ... })`. On frame 1 of the spring animation, `rotationMV` was still near the *previous* angle (e.g., moving from `0°` toward `-68°`, so `latest = -3°`). `useMotionValueEvent(rotationMV, "change")` ran unconditionally, computed `nearestIdx = 0`, saw `0 !== lastDetentRef.current (2)`, reset `lastDetentRef.current = 0`, fired an extra haptic tick, and called `onSelectSlot(slots[0].id)` — overwriting the pending selection **back to the previous category**. React then committed `activeIndex = 0`, and `useEffect([activeIndex])` stopped the spring and bounced the wheel straight back to `0°`.
     2. **Secondary:** `DialSlotButton` rendered both active and inactive pills at `z-10` with overlapping `before:-inset-1` hit pads; `pointerHandledTapRef` reset via a `60ms` timeout (shorter than slow Android WebView synthetic `click` delays); and `useEffect([activeIndex])` did not track an in-flight `animTargetIdxRef`, risking unnecessary spring restarts when `activeIndex` committed mid-flight.
   - **Fix Applied:**
     - Guarded `useMotionValueEvent` with `if (!slots.length || !isDraggingRef.current || !dragStateRef.current.hasMoved) return;` so live detent switching runs **only** during active finger drags, never during programmatic `snapToIndex` animations.
     - Added `animTargetIdxRef` in `snapToIndex` and `useEffect([activeIndex])` so the effect never restarts an animation already targeting the committed `activeIndex`.
     - Replaced the `60ms` `pointerHandledTapRef` timeout with a `450ms` `lastPointerTapAtRef` timestamp guard, restricted `DialSlotButton`'s `onClick` to keyboard activations (`e.detail === 0`), and ensured single haptic emission on tap.
     - Elevated active `DialSlotButton` to `z-20` (inactive `z-10`) and removed overlapping `before:-inset-1`.

4. **Settings `Mascot` Tab & Non-Wrapping Horizontal Pill Bar (`frontend/src/components/SyncExportView.tsx`)**
   - Removed the fixed **Artha Companion Persona** card from above the mode switcher so LAN Sync sits immediately above the fold.
   - Added `"mascot"` (`Mascot` tab with `Sparkles` icon) to `MODE_TABS` / `MODE_ORDER`: `Sync` · `AI Advisor` · `Mascot` · `App & APK` · `Backups` (`?tab=mascot`, `VisualStepsDrawer`, swipe left/right, and Android icon sync preserved).
   - Converted the tab bar from a 4-column grid to `overflow-x-auto no-scrollbar flex items-center gap-1.5` with `shrink-0 whitespace-nowrap min-h-[40px] px-3.5` per tab so labels never wrap onto 2 lines on 360px screens.

5. **Focused Ask Artha Stage (`frontend/src/components/HomeCommandCenter.tsx`, `frontend/src/components/ArthaMascot.tsx`)**
   - Hidden the bottom Status Strip (`STRATEGY LEDGER`, `UNPAID BILLS`, `SYNC QUEUE`) and 4-button Quick-Action Dock (`Log EOD Trade`, `+ Daily Spend`, `Monthly Expenses`, `Sync Now`) whenever `stageMode === "presenter"`, restoring them on return to `roam` or `menu`.
   - Removed the duplicate mood pill under Artha when `mode === "presenter"` (`ArthaMascot.tsx` now renders the mood pill only in `menu` mode), leaving a single crisp status indicator in `HomeCommandCenter.tsx`.
   - Shortened the Ask Artha input placeholder to `"Ask about portfolio, bills, or cards..."`.

6. **Service Worker & Docs Hygiene**
   - Bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` in `frontend/public/sw.js` to `"fintrack-pwa-v60"` / `"fintrack-pwa-v60-runtime"`.
   - Updated `RUNTIME_CACHE_NAME` in `frontend/src/components/ArthaMascot.tsx` to `"fintrack-pwa-v60-runtime"`.
   - Updated `.agent/rules/fintrack-ux-ideology.md`, `.cursor/rules/fintrack-ux-ideology.mdc`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md`, and `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` to `fintrack-pwa-v60` (byte-identical pairs verified by SHA-256).

## Verification Results
| Check | Command / Scope | Result |
| --- | --- | --- |
| Native `<select>` audit | PowerShell `Select-String "<select\b"` on `frontend/src/**/*.tsx` | **PASS** — `SELECT_COUNT=0` (down from `8`) |
| Stale SW refs | Search for `fintrack-pwa-v59` across `.agent`, `.cursor`, `frontend/src`, `frontend/public` | **PASS** — `V59_REFS=0` |
| Rule pair parity | SHA-256 `.agent/rules/fintrack-ux-ideology.md` vs `.cursor/rules/fintrack-ux-ideology.mdc` | **PASS** — `IDEOLOGY_IDENTICAL=True` |
| Skill pair parity | SHA-256 `.agent/skills/fintrack-ui-ux-audit/SKILL.md` vs `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` | **PASS** — `SKILL_IDENTICAL=True` |
| SW syntax check | `node --check frontend/public/sw.js` | **PASS** — `SW_CHECK_EXIT=0` |
| UTF-8 mojibake scan | Python UTF-8 read across all 14 modified/new files | **PASS** — `0` accidental hits (`SKILL.md:65` contains intentional example pattern string) |
| TypeScript check | `cd frontend && npx tsc --noEmit` | **PASS** — `TSC_EXIT=0` |
| Web production build | `cd frontend && npm run build` | **PASS** — `WEB_BUILD_OK` (9/9 static pages) |
| Capacitor build | `cd frontend && $env:CAPACITOR_BUILD="1"; npm run build` | **PASS** — `CAP_BUILD_OK` (9/9 static pages) |
| Android sync | `cd frontend && npx cap sync android` | **PASS** — `CAP_SYNC_OK` (0.476s) |

## Manual Test Checklist (360px Android Device)
1. **Custom `<FinTrackSelect>` Inside Parent Modals + Back Behavior:**
   - Open `Expenses` → `+ Add Expense` → tap **Category**, **Payment Mode**, and **Tier**. Verify themed `<BottomSheet>` opens with color swatches, active emerald highlight + check icon, and haptic tick. Press Android **Back** while the select sheet is open → only the select sheet closes; the Add Expense modal stays open.
   - Repeat on `Wallet` → `+ Add Card` → **Network** and **Metallic Finish** (verify gradient swatches).
   - Repeat on `Tools` → `Strategy Ledger` → Edit/Add Strategy → **Status** (verify Back closes only the Status sheet, not the Strategy modal).
   - Open `Settings` → `AI Advisor` → **OpenRouter :free Models** → confirm search bar appears when `>= 10` models, context-size badges display cleanly, and picking a model updates the slug.
2. **Rotary Dialer Tap-to-Switch (Zero Bounce-Back):**
   - On `Expenses` (Dialer view), tap several different visible category pills (adjacent and 2+ slots away). Confirm each rotates smoothly into the 12 o'clock notch with `1` haptic tick and stays selected without reverting.
   - Tap the center `SPIN · TAP` hub repeatedly. Confirm it advances cleanly to the next slot around the ring with zero bounce-back.
   - Drag/flick the wheel across multiple detents and verify live switching and spring snap still feel crisp.
3. **Settings `Mascot` Tab & Non-Wrapping Tab Bar:**
   - Open `Settings` at 360px width. Verify **Bidirectional LAN Sync** (`Mobile Server URL`, pending edits, `Sync Now`) is immediately above the fold.
   - Verify the tab strip (`Sync` · `AI Advisor` · `Mascot` · `App & APK` · `Backups`) scrolls horizontally on a single line with zero 2-line label wrapping.
   - Tap or swipe to the `Mascot` tab and switch personas; confirm instant switch and Android launcher icon note.
4. **Focused Ask Artha Stage:**
   - From `Home`, tap **Ask Artha AI**. Verify the bottom Status Strip (`STRATEGY LEDGER`, `UNPAID BILLS`, `SYNC QUEUE`) and 4-button Quick-Action Dock disappear so the briefing owns the viewport.
   - Trigger a query (or observe loading state) and verify only **one** status badge (`Thinking...` / `AI Advisor Ready`) appears under Artha (no duplicate `Thinking` pill).
   - Verify the input placeholder `"Ask about portfolio, bills, or cards..."` fits cleanly without clipping at 360px.
   - Tap `Patrol` or `Favorites` (or Android Back) and confirm the Status Strip and Quick-Action Dock reappear.

## Proposed `learn-from-fix` Rule
- **Symptom:** Rotary dialer taps glitch and bounce back to the previous category | **Root Cause:** `useMotionValueEvent` on the animated `rotationMV` fired during frame 1 of programmatic `snapToIndex` spring animations before React committed the new `activeSlotId`, overwriting the selection back to the old slot | **Guardrail:** Gate `useMotionValueEvent` live-selection updates strictly behind active user drag state (`isDraggingRef && hasMoved`), and track `animTargetIdxRef` so `useEffect` never restarts an in-flight spring targeting the same index.
