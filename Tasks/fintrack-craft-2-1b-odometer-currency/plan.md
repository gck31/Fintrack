# Plan: fintrack-craft-2-1b-odometer-currency

## Goal
Elevate primary financial hero readouts across Home, Expenses, Wallet, and Strategy Ledger into a GPU-only, accessible vertical digit-slot rolling odometer (`<OdometerNumber>`) with a debounced `10ms` haptic settle tick, non-layout-shifting inline delta pill, and an emerald completion sheen on `> 0` → `=== 0` transitions.

## Scope & Files
### New Files
- `frontend/src/components/OdometerNumber.tsx`: Shared `<OdometerNumber>` primitive + `useZeroTransitionSheen` hook.
  - Props: `value`, `format`, `className?`, `hapticOnChange?`, `showDelta?`, `deltaPolarity?` (`"debt" | "wealth"`), `ready?`, `scopeKey?`, `formatDelta?`, `deltaClassName?`.
  - GPU-only `translate3d(0, -${digit * 10}%, 0)` vertical `0–9` columns (`h-[1em] leading-none overflow-hidden inline-flex`, `font-mono tabular-nums`), keyed from the right so digit places stay stable across magnitude changes.
  - Zero spin on initial mount or initial Dexie hydration (`ready` + `hasHydratedRef` guard).
  - Accessibility: `aria-hidden="true"` on rolling columns + single `<span className="sr-only">{formatted}</span>`. Plain static text under `prefers-reduced-motion: reduce`.
  - Haptic settle (`navigator.vibrate?.(10)`, debounced ~`300ms`) and floating inline delta pill (`~1.6s` fade, suppressed when `scopeKey` changes).
  - `useZeroTransitionSheen(value, ready, scopeKey)` fires once on real `> 0` → `=== 0` transitions only.

### Modified Files
- `frontend/src/app/globals.css`: Add GPU-only `.emerald-completion-sheen` (`~650ms`) and `.odometer-delta-pill` (`~1.6s`) keyframes, opted-in under `@media (prefers-reduced-motion: no-preference)`.
- `frontend/src/components/DashboardView.tsx`: Wire `<OdometerNumber>` on Monthly Progress hero `Paid` (`wealth`) and `Remaining` (`debt`), add `.emerald-completion-sheen` to Monthly Progress bar and grouped category progress bars on `> 0` → `0`.
- `frontend/src/components/RotaryCategoryDialer.tsx`: Add subtle `2px` active category progress bar with `.emerald-completion-sheen` when active category unpaid balance clears to `₹0`.
- `frontend/src/components/CardsVaultView.tsx`: Add `vaultLoaded` hydration guard, wire `<OdometerNumber>` (`debt`, `showDelta`, `hapticOnChange`) on Wallet top `Total Due`, Desktop `Total Amount Due`, Stage 2 focused card `Current Due` (preserving `.keep-dark-card`), and Desktop stack preview `Current Due`. Add Stage 2 due/utilization bar + `.emerald-completion-sheen` across Stage 2, Desktop overall utilization, and Desktop card grid bars on `> 0` → `0`.
- `frontend/src/components/HomeCommandCenter.tsx`: Wire compact `<OdometerNumber>` (no `showDelta`) to the 3 primary status-strip telemetry cards (`Strategy Ledger`, `Unpaid Bills`, `Sync Queue`).
- `frontend/src/components/tools/StrategyLedgerTool.tsx`: Wire `<OdometerNumber>` (`wealth`, `hapticOnChange`, `scopeKey={activeStrategy.id}`) to the focused Strategy hero card's `Current Value`, `Deployed Capital`, `Net P&L`, `Unrealized`, and `Realized & Div` readouts.
- `frontend/public/sw.js`: Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v64"` / `"fintrack-pwa-v64-runtime"` (keep `fintrack-mascot-v1` untouched).
- `.agent/rules/fintrack-ux-ideology.md`, `.cursor/rules/fintrack-ux-ideology.mdc`, `.agent/skills/fintrack-ui-ux-audit/SKILL.md`, `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`: Sync `fintrack-pwa-v63` baseline references to `fintrack-pwa-v64` and verify SHA-256 byte-identity.

## Storage & Offline Impact
- Zero backend, SQLite, or Dexie schema changes. 100% client-side presentation layer.
- Zero navigation or hop changes (`<= 3 hops`, 5-tab bar, 2-way gestures, and `backStack.ts` untouched).

## Verification Plan
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- `node --check frontend/public/sw.js`
- UTF-8 mojibake scan across modified files & `.agent`/`.cursor` SHA-256 parity check
- Document diffs, checks, and manual checklist in `Tasks/fintrack-craft-2-1b-odometer-currency/validation-packet.md`
