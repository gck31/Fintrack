# Plan: fintrack-audit-pass2-batch-3

## Objective
Resolve the final Pass 2 Audit items (`F11`, `F14`, `F19`–`F22`, `F24`–`F26`, `F28`, `F29`, plus `F17` idle mascot pose precaching) without altering any `<= 3`-hop flows or offline Dexie/SQLite contracts. (`F12` and `F13` were already resolved in Pass 1.)

## Files to Modify

1. **`frontend/src/components/ModesOptimizerView.tsx`**
   - **F11:** Upgrade Balance Over Time SVG chart in the wallet detail sheet:
     - Raise axis stroke/text opacity to `>= 0.4` in Light/Dark (`text-zinc-500/45` line, `fill="currentColor"` labels).
     - Replace `<title>`-only tooltips with visible `<text fill="currentColor" className="tabular-nums">` labels for start date/value, end date/value, and peak value.
     - Add tap-to-scrub / tap-point selection (`selectedChartIdx` state, reset on wallet modal open/close) with floating readout pill (date/label + `₹` balance + `navigator.vibrate?.(8)`).
   - **F19:** Add `tabular-nums` to all remaining `font-mono` numeric readouts (`walletLogs` date/timestamp, wallet card `Updated` date).

2. **`frontend/src/components/HomeCommandCenter.tsx`**
   - **F14:** Fix the 3-column Home status strip at 360px by switching `grid-cols-3` to `grid-cols-1 sm:grid-cols-3` so Strategy P&L never truncates to `"+₹1.2L · $…"`.
   - **F20:** Render mobile 2×2 SVG radial tether `<line>`s conditionally based on `favoriteItems.length` (matching populated favorite pods) and add `vectorEffect="non-scaling-stroke"` on both desktop and mobile SVG tether `<line>`/`<ellipse>` elements so `preserveAspectRatio="none"` never stretches strokes.
   - **F29:** Replace `stageTilt` React state updates on pointer move with direct DOM `ref` transform updates (`stageRef.current.style.transform = ...`) so desktop pointer movement never re-renders `HomeCommandCenter`.

3. **`frontend/src/components/ArthaMascot.tsx`**
   - **F21:** Wrap the floating thought bubble in `<AnimatePresence mode="wait">` so its `exit` animation actually plays, and add `role="status" aria-live="polite"`.
   - **F29:** Replace `tilt` React state updates on pointer move with a DOM `ref` (`tiltWrapperRef.current.style.transform = ...`) so pointer movement never re-renders `ArthaMascot`.
   - **F17 (Idle Precache):** When online and not native Capacitor (`!isNativeCapacitorApp()`), use `requestIdleCallback` (with `setTimeout` fallback) to warm `caches.open("fintrack-pwa-v59-runtime")` (with `Image()` fallback if Cache API unavailable) with the active persona's remaining mascot poses (`getPersonaPoseCatalog(persona)`), tracked per-persona in a module-level `Set<ArthaPersona>` so each persona warms once per session.

4. **`frontend/src/components/DashboardView.tsx`**
   - **F14:** Render `"Expenses"` below `sm` and `"Monthly Expense Tool"` on `sm+`. Add `max-w-full min-w-0` and truncating name span on live-cap pills.
   - **F22:** Add `role="button" tabIndex={0}` and `Enter`/`Space` `onKeyDown` handler on clickable mobile expense cards (`motion.div`).
   - **F24:** Add `appearance-none min-h-[42px] pr-9` + positioned `ChevronDown` icon indicator on `<select>` elements (Category, Payment Mode, Tier).
   - **F26:** Persist `mobileViewMode` (`"dialer" | "list"`) and `dialerCategory` in `sessionStorage` (`fintrack_expenses_view_v1`) with hydration-safe read (`useEffect` + hydrated ref guard).
   - **F19:** Add `tabular-nums` to all remaining `font-mono` numeric readouts (`editingAmountVal` input, custom/fee subtitle, rollover active count, rollover draft input).

5. **`frontend/src/components/RotaryCategoryDialer.tsx`**
   - **F26:** Replace unconditional `pb-64` on the category expense stage with dynamic bottom clearance (`items.length <= 2 ? "pb-24" : "pb-64"`) so empty/short lists don't force excessive blank space while keeping the sticky wheel unobstructed.

6. **`frontend/src/components/CategoryChart.tsx`**
   - **F19:** Add `tabular-nums` to all `font-mono` numeric readouts (donut center total, categories count badge, bar total/pct container).

7. **`frontend/src/components/CardsVaultView.tsx`**
   - **F24:** Add `appearance-none min-h-[42px] pr-9` + positioned `ChevronDown` icon indicator on `<select>` elements (Network, Metallic Finish).
   - **F25:** In Stage 2 focused card header, remove the redundant `"Previous card"` / `"Next card"` arrow buttons beside `{safeStackIndex + 1} / {cards.length}` and show compact pagination dots + `X / N` `tabular-nums` counter only.
   - **F28:** Replace immediate rule deletion with a 2-tap inline confirm pattern (`confirmDeleteRuleId` state resetting after ~4s, showing `"Tap to confirm"` / rose styling on first tap).
   - **F19:** Add `tabular-nums` to all remaining `font-mono` numeric readouts (Stage 2 Stmt/Due line, desktop Stmt/Due line, `last_fetched_at` timestamp).

8. **SW & Docs Hygiene**
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` in `frontend/public/sw.js` to `"fintrack-pwa-v59"` / `"fintrack-pwa-v59-runtime"`.
   - Update baseline references from `fintrack-pwa-v58` to `fintrack-pwa-v59` in:
     - `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc` (byte-identical)
     - `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (byte-identical)

## Data & Offline Contracts
- Zero backend, Dexie schema, or SQLite changes.
- Only ephemeral UI preference (`fintrack_expenses_view_v1`) stored in `sessionStorage`.
- Idle mascot pose precache is strictly best-effort, skipped on native Capacitor apps and offline sessions.

## Verification
- `node --check frontend/public/sw.js`
- `cd frontend; npx tsc --noEmit`
- `cd frontend; npm run build`
- `cd frontend; $env:CAPACITOR_BUILD="1"; npm run build`
- `cd frontend; npx cap sync android`
- UTF-8 mojibake scan on all modified files (Python `encoding="utf-8"`)
- `.agent`/`.cursor` SHA-256 byte-identity check
- Grep verification for `font-mono` numeric readouts missing `tabular-nums` across modified Pass-2 files
- Write `Tasks/fintrack-audit-pass2-batch-3/validation-packet.md`
