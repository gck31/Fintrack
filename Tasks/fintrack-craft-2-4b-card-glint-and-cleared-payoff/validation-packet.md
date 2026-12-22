# Validation Packet: fintrack-craft-2-4b-card-glint-and-cleared-payoff

## What Changed (Exact `file:line` References)

### 1. `frontend/src/app/globals.css` (`+87` lines, lines `938–1024`)
- **Lines `938–962`**: Added `.card-specular-rim` and `.card-specular-rim::before` — crisp static `1px` top/left specular metallic hairline highlight for focused `.keep-dark-card` surfaces (remains legible in both Dark and Light themes without altering `.keep-dark-card` contrast overrides).
- **Lines `964–985`**: Added single GPU-only `@keyframes card-cleared-stamp` + `.card-cleared-stamp` (`opacity: 0 -> 1`, `scale(1.22) -> scale(0.96) -> scale(1)`, `360ms cubic-bezier(0.22, 1, 0.36, 1)`), gated strictly behind `@media (prefers-reduced-motion: no-preference)`.
- **Lines `987–1024`**: Added single GPU-only `@keyframes card-cleared-shimmer` + `.card-cleared-shimmer` (diagonal emerald specular sweep via `translate3d`, `680ms cubic-bezier(0.22, 1, 0.36, 1)`), base `opacity: 0`, gated strictly behind `@media (prefers-reduced-motion: no-preference)`.

### 2. `frontend/src/components/CardsVaultView.tsx` (`+323 / -138`)
- **Lines `4–12`**: Imported `useMotionValue` and `useTransform` from `framer-motion`.
- **Lines `56–60`**: Imported `usePrefersReducedMotion` from `./OdometerNumber`.
- **Lines `96–330`**: Added focused, minimal local helpers:
  - `ClearedSealBadge` (`data-card-cleared-seal="true"` emerald `"✓ Cleared"` pill rendered whenever `effectiveDue === 0`; applies `.card-cleared-stamp` strictly when `!reducedMotion && sheenToken > 0`).
  - `CardClearedShimmer` (one-shot `.card-cleared-shimmer` overlay rendered strictly when `!reducedMotion && sheenToken > 0`).
  - `CardZeroPayoffScope` (per-card `useZeroTransitionSheen` render scope so each Desktop Grid card shares one transition token between its seal badge and shimmer sweep).
  - `Stage2CardSurface` (owns isolated `dragControls = useDragControls()`, `stage2DragX = useMotionValue(0)`, `stage2SheenX = useTransform(stage2DragX, [-160, 0, 160], ["-55%", "-12%", "35%"])`, and `stage2SheenOpacity = useTransform(stage2DragX, [-160, -28, 0, 28, 160], [0.55, 0.24, 0.18, 0.24, 0.55])`; preserves 4-way `drag`, `dragListener={false}`, inner control exclusion selector, `.keep-dark-card card-specular-rim`, and `data-card-glint="true"` overlay gated by `!prefersReducedMotion`).
- **Line `608`**: Added `const prefersReducedMotion = usePrefersReducedMotion();` (removed unused parent `stage2DragControls` since each `Stage2CardSurface` owns its own).
- **Lines `792–796`**: Added `activeCardClearSheenToken = useZeroTransitionSheen(activeCardEffectiveDue, vaultLoaded, activeCard?.id);`.
- **Lines `827–835`**: Updated `handleMarkPaid` so haptic fires **after** `await logCardPaymentLocal(card, amountPaid, billingMonth)` succeeds: `if (!prefersReducedMotion) triggerHaptic(amountPaid > 0 ? [10, 40, 10] : 10);` (shared by Stage 1 inline `Pay`, Stage 2 `Mark Paid`, Desktop `Mark Paid`, and Detail Sheet `Mark Paid`).
- **Lines `1590–1602`**: Stage 2 now wraps `<Stage2CardSurface>` inside the keyed `AnimatePresence mode="popLayout"` slide wrapper, separating card-switch slide animations from live drag `stage2DragX` so entering/exiting cards never fight over the same `MotionValue`.
- **Lines `1737–1762`**: Desktop Interactive Card Stack Preview adds `.card-specular-rim relative overflow-hidden`, `<CardClearedShimmer>`, and `<ClearedSealBadge>`.
- **Lines `1804–1841`, `2017–2018`**: Desktop Card Grid wraps each card in `<CardZeroPayoffScope>` with `relative overflow-hidden`, `<CardClearedShimmer>`, and `<ClearedSealBadge>`.

### 3. `frontend/tests/cardGlintPayoff.test.mjs` (new file)
- Verifies `Stage2CardSurface` uses `useMotionValue(0)` + `useTransform` sheen with zero `useState`, `data-card-glint="true"`, `pointer-events-none`, `overflow-hidden`, `dragListener={false}`, `useDragControls()`, interactive-control drag exclusions, and `!prefersReducedMotion` gating.
- Verifies `useZeroTransitionSheen(activeCardEffectiveDue, vaultLoaded, activeCard?.id)`, `data-card-cleared-seal="true"`, `.card-cleared-stamp` & `.card-cleared-shimmer` guards, `[10, 40, 10]` post-commit double-pulse haptic, `.card-specular-rim`, `walletTab === "cards"` back-stack gate, and `44x44` Stage 1 grip target.
- Verifies single reduced-motion-gated `@keyframes card-cleared-stamp` and `@keyframes card-cleared-shimmer` blocks in `globals.css`.
- Verifies `sw.js` alignment (`>= v68`) and `fintrack-mascot-v1` preservation.

### 4. `frontend/tests/rotaryDialerPhysics.test.mjs` (lines `128–133`)
- Updated SW cache assertion to dynamic `>= 67` alignment check (matching `odometerNumber.test.mjs` and `bottomSheetDrag.test.mjs`).

### 5. `frontend/public/sw.js` (lines `1–2`)
- Bumped `CACHE_NAME` to `"fintrack-pwa-v68"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v68-runtime"`. `MASCOT_CACHE_NAME` (`"fintrack-mascot-v1"`) left untouched.

## Confirmed Invariants
- **Zero per-frame React re-renders during Stage 2 swipe:** `Stage2CardSurface` contains zero `useState` hooks; `stage2DragX` drives `stage2SheenX` and `stage2SheenOpacity` exclusively via Framer Motion `useTransform`.
- **`.keep-dark-card` Light-mode contrast preserved:** `.card-specular-rim` uses white inset hairline gradients strictly on dark cards; `<ClearedSealBadge>` uses `text-emerald-300` (mapped to `#34d399` inside `html.light .keep-dark-card`) on `bg-emerald-500/20 border-emerald-400/45`.
- **No stamp/shimmer replay on cold load or card switch:** `useZeroTransitionSheen(activeCardEffectiveDue, vaultLoaded, activeCard?.id)` ignores `!ready` and `scopeKey` changes, firing strictly once on a genuine `> 0 -> === 0` transition.
- **`prefers-reduced-motion` bypass:** `usePrefersReducedMotion()` disables drag sheen overlay, `.card-cleared-shimmer`, `.card-cleared-stamp`, and haptic pulses while keeping the static `.card-specular-rim` and calm `"✓ Cleared"` seal badge.
- **Navigation / storage safety:** Zero backend, SQLite, Dexie schema, hop-count (`<= 3`), `walletTab === "cards"` back-stack gate, or `backStack.ts` changes.

## Verification Results
| Command | Result |
| --- | --- |
| `node --test tests/odometerNumber.test.mjs tests/bottomSheetDrag.test.mjs tests/rotaryDialerPhysics.test.mjs tests/cardGlintPayoff.test.mjs` | **PASS** — `20/20` (`fail 0`, `2973.5ms`) |
| `node --check public/sw.js` | **PASS** (exit `0`) |
| `npx tsc --noEmit` | **PASS** (exit `0`) |
| UTF-8 mojibake scan (5 touched/new files) | **PASS** — `MOJIBAKE_HITS=0` |
| `npm run build` | **PASS** — compiled in `14.9s`, TS `8.2s`, `9/9` static pages |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** — compiled in `6.3s`, TS `9.6s`, `9/9` static pages |
| `npx cap sync android` | **PASS** — `Sync finished in 1.45s` |
| `.agent`/`.cursor` SHA-256 parity | **PASS** — rule (`B03D0EB5...`) & skill (`86BF5724...`) byte-identical |

## Manual 360px Dark / Light Test Checklist
1. **Drag-Reactive Metallic Glint (Dark & Light):** Open `/cards`, unseal Royal Vault (Stage 0 -> Stage 1), tap a card to open Stage 2. Slowly drag the card left and right — confirm the crisp diagonal metallic highlight sweeps smoothly across the card face tied 1:1 to your thumb, snaps back on release, and inner `Mark Paid` taps never trigger drag.
2. **4-Way Gestures Unbroken:** Swipe horizontally past threshold to cycle cards (`‹ Swipe ›`), swipe up for Stage 3 Details sheet (`↑ Details`), swipe down to return to Stage 1 (`↓ Exit`), and press Android hardware back to unwind cleanly.
3. **"Cycle Cleared" Payoff Moment:** On a card with `due > 0`, tap `Mark Paid`. Confirm double-pulse `[10, 40, 10]` haptic (on Android), diagonal emerald shimmer sweep (`.card-cleared-shimmer`), crisp scale-in `"✓ Cleared"` emerald stamp (`.card-cleared-stamp`), `<OdometerNumber>` roll to `₹0`, and `CardUtilizationBar` emerald sheen.
4. **No Replay on Cold Load or Card Switch:** Swipe away from the cleared card and swipe back (and reload `/cards`). Confirm the `"✓ Cleared"` emerald seal renders calmly as a static badge with zero stamp/shimmer replay.
5. **Light Mode `.keep-dark-card` Legibility:** Switch to Light mode and inspect Stage 2 focused card, Desktop stack preview, and Desktop card grid. Verify the top `1px` `.card-specular-rim` hairline, white card text, and bright emerald `"✓ Cleared"` badge remain crisp and high-contrast against the dark metallic card background.
6. **Reduced Motion Check:** Enable `Reduce motion` / `Remove animations` in OS/browser settings, drag Stage 2 card and clear a due card — confirm no animated sheen/shimmer/stamp/haptic plays while the static hairline and `"✓ Cleared"` seal remain sharp.

## Trade-offs / Notes for Review
- `Stage2CardSurface` was extracted as a local component inside `CardsVaultView.tsx` so each mounted card in `AnimatePresence mode="popLayout"` owns its own `stage2DragX` `MotionValue` and `dragControls`. This avoids dual-card motion conflicts during swipe transitions without adding any new files or props outside `CardsVaultView.tsx`.
- `.card-specular-rim::before` uses a crisp `1px` top linear gradient hairline + `inset` rim `box-shadow` instead of CSS `mask-composite: exclude` to guarantee identical rendering across Chromium/Android WebView versions.
- Note: `handleMarkPaid` emits `[10, 40, 10]` when `amountPaid > 0` right after `logCardPaymentLocal` succeeds; if `amountPaid === 0`, it emits a quiet `10`ms tap (both skipped under `prefers-reduced-motion`).
