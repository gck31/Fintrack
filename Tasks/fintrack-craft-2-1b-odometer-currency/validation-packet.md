# Validation Packet: fintrack-craft-2-1b-odometer-currency

## Summary
Implemented a tactile, GPU-only vertical digit-slot rolling odometer (`<OdometerNumber>`) paired with a debounced `10ms` haptic settle tick, non-layout-shifting inline delta pill, and an emerald completion sheen (`> 0` → `=== 0` transition only) across primary hero financial readouts in Home, Expenses, Wallet, and Strategy Ledger. Zero backend, SQLite, Dexie schema, navigation, hop-count, or `backStack.ts` changes.

## What Changed (Exact `file:line` Map)

### New Primitive
- `frontend/src/components/OdometerNumber.tsx`
  - `L53`: `useZeroTransitionSheen(value, ready, scopeKey)` — triggers an emerald completion sheen token once on a genuine `> 0.005` → `<= 0.005` transition; suppresses initial mount, unhydrated renders (`!ready`), and `scopeKey` switches to already-cleared items.
  - `L98`: `OdometerNumberProps` (`value`, `format`, `className?`, `hapticOnChange?`, `showDelta?`, `deltaPolarity?`, `ready?`, `scopeKey?`, `formatDelta?`, `deltaAlign?`).
  - `L121`: `OdometerNumber` component:
    - GPU-only vertical `0–9` digit stacks (`h-[1em] overflow-hidden inline-flex`, `font-mono tabular-nums`), translated via `translate3d(0, -${digit * 10}%, 0)` (`290ms cubic-bezier(0.22, 1, 0.36, 1)`), keyed from the right (`d-${posFromRight}`) to avoid horizontal jitter across magnitude changes.
    - Non-digit characters (`₹`, `$`, `,`, `.`, `K`, `L`, `Cr`, spaces, signs) stay statically aligned.
    - Ref-stabilized `format` / `formatDelta` callbacks so inline arrow props never cause spurious effect runs.
    - Zero spin on initial mount / hydration (`ready` + `hasHydratedRef`) and clean snap (`setAnimateRoll(false)`) when switching `scopeKey` (cards, strategies, months).
    - Debounced `navigator.vibrate?.(10)` haptic settle (`ROLL_SETTLE_MS = 300ms`) when `hapticOnChange` is enabled and value mutates post-hydration.
    - Floating `absolute bottom-full` inline delta pill (`L305`, `.odometer-delta-pill`, `1650ms` TTL) with `debt` (decrease = emerald, increase = amber) and `wealth` (increase = emerald, decrease = rose) polarity, plus `deltaAlign="left" | "right"` to prevent edge clipping on `360px` viewports.

### Styles
- `frontend/src/app/globals.css`
  - `L838–L866`: `@keyframes odometer-delta-fade` + `.odometer-delta-pill` (`will-change: transform, opacity`, `1600ms cubic-bezier(0.22, 1, 0.36, 1) forwards`, gated under `@media (prefers-reduced-motion: no-preference)`).
  - `L868–L902`: `@keyframes emerald-completion-sheen` + `.emerald-completion-sheen` (GPU-only diagonal translucent emerald/white specular sweep, `650ms cubic-bezier(0.22, 1, 0.36, 1) forwards`, gated under `@media (prefers-reduced-motion: no-preference)`).
  - **Cleanup fix:** Removed a duplicate second CSS block (`::after` variant) that conflicted with the direct overlay `<span className="emerald-completion-sheen">` rendering.

### Hero Readout Integrations (No Dense List Rows / Table Cells)
- `frontend/src/components/DashboardView.tsx`
  - `L71`: Imports `OdometerNumber` and `useZeroTransitionSheen`.
  - `L79–L111`: `CategoryProgressTrack` helper triggers `.emerald-completion-sheen` when a grouped category's unpaid balance transitions to `₹0`.
  - `L479`: `monthClearSheenToken` tracks `monthProgress.pendingAmount` (`ready: !loading && monthProgress.totalItems > 0`, `scopeKey: selectedMonth`).
  - `L1218`: Monthly Progress hero `Paid` (`wealth`, `showDelta`, `hapticOnChange`, `ready={!loading}`, `scopeKey={selectedMonth}`).
  - `L1247`: Monthly Progress hero `Remaining` (`debt`, `showDelta`, `deltaAlign="right"`, `ready={!loading}`, `scopeKey={selectedMonth}`).
  - `L1273`: `.emerald-completion-sheen` overlay on the Monthly Progress bar.
  - `L1490`, `L1597`: `CategoryProgressTrack` on mobile and desktop grouped category bars.
- `frontend/src/components/RotaryCategoryDialer.tsx`
  - `L18`, `L195`, `L501`: `useZeroTransitionSheen` + `2.5px` active category progress bar with `.emerald-completion-sheen` when the active category's `unpaidCount` clears to `0`.
- `frontend/src/components/CardsVaultView.tsx`
  - `L48`: Imports `OdometerNumber` and `useZeroTransitionSheen`.
  - `L51–L77`: `CardUtilizationBar` helper renders utilization bar + `.emerald-completion-sheen` on `> 0` → `0`.
  - `L545`: `totalDueClearSheenToken` tracks `stats.totalDue` (`ready: vaultLoaded && cards.length > 0`).
  - `L900`: Wallet top `Total Due` (`debt`, `showDelta`, `hapticOnChange`, `ready={vaultLoaded}`).
  - `L1382`, `L1402`: Stage 2 focused card `Current Due` (inside `.keep-dark-card`, `debt`, `showDelta`, `hapticOnChange`, `scopeKey={activeCard.id}`) + `CardUtilizationBar`.
  - `L1496`, `L1534`: Desktop `Total Amount Due` (`debt`, `showDelta`, `hapticOnChange`) + overall utilization bar completion sheen.
  - `L1605`, `L1730`: Desktop stack preview `Current Due` odometer + card grid `CardUtilizationBar`.
- `frontend/src/components/HomeCommandCenter.tsx`
  - `L98`: Imports `OdometerNumber`.
  - `L2271`, `L2295`: Status-strip Strategy Ledger primary value & Net P&L (compact, no `showDelta`).
  - `L2315`, `L2323`: Status-strip Unpaid Bills count & compact amount (no `showDelta`).
  - `L2344`: Status-strip Sync Queue pending count (no `showDelta`).
- `frontend/src/components/tools/StrategyLedgerTool.tsx`
  - `L67`: Imports `OdometerNumber`.
  - `L1634`: Focused Strategy hero `Current Value` (`wealth`, `showDelta`, `hapticOnChange`, `scopeKey={activeStrategy.id}`).
  - `L1648`: Focused Strategy hero `Deployed Capital` (`wealth`, `hapticOnChange`, `scopeKey={activeStrategy.id}`, compact no delta).
  - `L1677`: Focused Strategy hero `Net P&L` (`wealth`, `showDelta`, `deltaAlign="right"`, `hapticOnChange`, `scopeKey={activeStrategy.id}`).
  - `L1718`: Focused Strategy hero `Unrealized` (`wealth`, `showDelta`, `hapticOnChange`, `scopeKey={activeStrategy.id}`).
  - `L1742`: Focused Strategy hero `Realized & Div` (`wealth`, `showDelta`, `deltaAlign="right"`, `hapticOnChange`, `scopeKey={activeStrategy.id}`).

### Service Worker & Rule/Skill Baseline Sync
- `frontend/public/sw.js` (`L1–L3`): Bumped `CACHE_NAME` to `"fintrack-pwa-v65"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v65-runtime"`; kept `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.
- `.agent/rules/fintrack-ux-ideology.md` ↔ `.cursor/rules/fintrack-ux-ideology.mdc`: Synced to `fintrack-pwa-v65`.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`: Synced to `fintrack-pwa-v65`.

## Post-Review Fix (`learn-from-fix`, SW `v65`)
- **Bug:** All `<OdometerNumber>` readouts sliced between `0` and `1` with vertical baseline drift against `₹`, `,`, `.`.
- **Root Cause:** Default `align-items: stretch` on `inline-flex h-[1em] overflow-hidden` clamped the inner `flex-col` track height to `1em` (making `translate3d(0, -${digit * 10}%, 0)` shift only `0–0.9em` instead of `0–9em`), and `overflow-hidden` on `inline-flex` shifted its baseline to the bottom edge under `items-baseline`.
- **Fix ([OdometerNumber.tsx](file:///d:/Projects/Fintrack/frontend/src/components/OdometerNumber.tsx)):** Defined `CELL_EM = 1.15` (`TRACK_HEIGHT_EM = 11.5`), switched root and `aria-hidden` wrappers to `inline-flex items-center`, aligned static glyphs with `inline-flex items-center h-[1.15em] leading-[1.15em]`, set digit viewports to `inline-flex items-start h-[1.15em] overflow-hidden leading-none`, and gave the inner track `flex flex-col shrink-0`, explicit `height: "11.5em"`, and explicit `em` `translate3d(0, -${digit * 1.15}em, 0)` (no `%`). Also aligned the `Deployed:` wrapper in `StrategyLedgerTool.tsx` to `inline-flex items-center`.
- **Regression Guard:** Added [odometerNumber.test.mjs](file:///d:/Projects/Fintrack/frontend/tests/odometerNumber.test.mjs) (4/4 passing) asserting `items-start`, explicit `em` height/translation (no `%`), shared `items-center` + `1.15em` static/digit geometry, accessibility/reduced-motion guards, single `globals.css` keyframe blocks, and SW cache hygiene.

## Accessibility, Reduced Motion & Zero Initial-Mount Spin Confirmation
- **Screen readers:** Visual rolling digit columns are wrapped in `<span aria-hidden="true">`, paired with a single `<span className="sr-only">{formatted}</span>` so screen readers announce one clean formatted currency value.
- **Reduced motion:** `usePrefersReducedMotion()` subscribes to `(prefers-reduced-motion: reduce)` via `useSyncExternalStore`; when enabled, `<OdometerNumber>` renders plain static text with zero transform animation. Both `.emerald-completion-sheen` and `.odometer-delta-pill` animations are gated behind `@media (prefers-reduced-motion: no-preference)`.
- **Zero initial-mount / hydration spin:** `hasHydratedRef` + `ready` (`!loading` / `vaultLoaded`) guard the first rendered value so cold loads, Dexie hydration, and cold tab switches never spin digits or trigger delta pills/haptics. Switching `scopeKey` snaps cleanly (`setAnimateRoll(false)`) and clears any in-flight delta pill or haptic timer.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Regression Test | `node --test frontend/tests/odometerNumber.test.mjs` | `PASS` (`4/4`) |
| SW Syntax | `node --check frontend/public/sw.js` | `PASS` |
| TypeScript | `npx tsc --noEmit` (in `frontend`) | `PASS` (`0` errors) |
| Web Build | `npm run build` (in `frontend`) | `PASS` (Next.js 16.5.1, 9/9 static routes) |
| Capacitor Build | `$env:CAPACITOR_BUILD="1"; npm run build` | `PASS` (9/9 static routes) |
| Android Sync | `npx cap sync android` | `PASS` (`0.213s`) |
| UTF-8 Mojibake Scan | Python UTF-8 scan across all modified/new files | `PASS` (`MOJIBAKE_ACCIDENTAL=0`; `6` intentional doc-example strings in `SKILL.md`) |
| Rule/Skill Parity | SHA-256 comparison of `.agent` vs `.cursor` pairs | `PASS` (Rules `58f56733d5ea`, Skills `9d1046221bc2`) |

## Manual Test Checklist (Desktop `lg:` & `360×640` Android WebView)
1. **Monthly Expenses Roll + Delta + Completion Sheen:** On `/expenses`, toggle a pending bill to Paid — verify `Paid` rolls up with an emerald `+<amount>` pill, `Remaining` rolls down with an emerald `-<amount>` pill aligned cleanly inside the right edge, and a crisp `10ms` haptic tick fires on Android. Clear the last pending bill in a category (or the month) and confirm the emerald specular sweep fires once across the progress bar when transitioning to `₹0`.
2. **Credit Card `Mark Paid` & `.keep-dark-card`:** On `/cards`, open Stage 2 on mobile (Light and Dark modes) and tap `Mark Paid` on a card with `amount_due > 0`. Confirm the card `Current Due` and top `Total Due` roll down to `₹0`, the utilization bar plays the emerald completion sheen, and `.keep-dark-card` contrast remains legible in Light mode.
3. **Strategy Ledger CMP Refresh & EOD Trade:** Open Strategy Ledger (`Tools -> Strategy Ledger`), refresh CMPs or log a trade, and confirm `Current Value`, `Deployed`, `Net P&L`, `Unrealized`, and `Realized & Div` roll smoothly with delta pills (no right-edge clipping at `360px`). Switch cards/strategies and confirm digits snap without false rolling or delta pills.
4. **Cold Tab Switches & Initial Load:** Hard-reload the app and switch between Home, Expenses, Wallet, and Strategy Ledger — verify zero digit spin, zero delta pill flashes, and zero haptics on initial hydration or tab switches.
5. **Reduced Motion:** Enable `prefers-reduced-motion: reduce` (OS/DevTools) and toggle a bill Paid/Pending — verify static instant number swaps with zero rolling columns and no completion sheen sweep.
6. **360×640 Overflow Check:** Verify no horizontal scrollbar or clipped pills in both Dark and Light themes across all 4 modified views.

## Trade-offs / Notes for Review
- `StrategyLedgerTool.tsx` `Net P&L` uses `deltaAlign="right"`, matching desktop `sm:text-right`; on `360px` mobile the field is full-width and left-aligned, so if a short value like `+₹0` ever gets a wide delta pill like `+₹12.5L`, confirm it stays inside the card's left padding (`p-4`). Switching to `left-0` on mobile only is a 1-line tweak if needed.
- On-device visual verification at `360×640` (Dark & Light) and real Android vibration feel should be confirmed via the manual checklist above since this run verified via static analysis, `tsc`, Next.js web/Capacitor builds, and `cap sync android`.
- A `10ms` haptic settle fires on `value` mutations even when `prefers-reduced-motion: reduce` is active (visual motion is fully disabled).
