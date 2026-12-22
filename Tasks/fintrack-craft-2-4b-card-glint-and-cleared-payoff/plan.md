# Plan: fintrack-craft-2-4b-card-glint-and-cleared-payoff

## Scope
100% client-side visual, motion, and haptic polish for FinTrack's Credit Cards Vault (`/cards`, `CardsVaultView.tsx`). Zero backend, SQLite, Dexie schema, route, hop-count (`<= 3`), or `backStack.ts` changes.

## Files to Create / Modify
1. `frontend/src/app/globals.css`
   - Add static `.card-specular-rim` `1px` top/diagonal specular hairline highlight for focused `.keep-dark-card` surfaces (Dark + Light mode legible while preserving `.keep-dark-card` contrast).
   - Add single reduced-motion-gated GPU-only `@keyframes card-cleared-stamp` + `.card-cleared-stamp` (`scale(1.22) -> 0.96 -> 1`, `opacity: 0 -> 1`, `360ms cubic-bezier(0.22, 1, 0.36, 1)`).
   - Add single reduced-motion-gated GPU-only `@keyframes card-cleared-shimmer` + `.card-cleared-shimmer` (diagonal emerald specular sweep, `680ms cubic-bezier(0.22, 1, 0.36, 1)`).
2. `frontend/src/components/CardsVaultView.tsx`
   - Import `useMotionValue`, `useTransform` from `framer-motion` and `usePrefersReducedMotion` from `./OdometerNumber`.
   - Reuse `useZeroTransitionSheen(activeCardEffectiveDue, vaultLoaded, activeCard?.id)` in `CardsVaultView` so the payoff moment fires strictly once on a genuine `> 0 -> === 0` transition (never on cold load, hydration, or swiping onto an already-cleared card).
   - Add small local helpers (`ClearedSealBadge`, `CardClearedShimmer`, `GridCardClearedLayer`, `Stage2CardSurface`):
     - `Stage2CardSurface` isolates `stage2DragX = useMotionValue(0)` + `stage2SheenX`/`stage2SheenOpacity` `useTransform` layers per mounted Stage 2 card inside `AnimatePresence`, eliminating cross-talk between exiting/entering cards and ensuring zero React re-renders during drag.
     - Preserve 4-way `drag`, `dragListener={false}`, `useDragControls`, and inner interactive element exclusions (`button, a, input, select, textarea, [data-no-card-drag='true']`).
     - Render static `.card-specular-rim` on Stage 2 focused card and Desktop stack preview card.
     - Render `data-card-cleared-seal="true"` emerald `"✓ Cleared"` seal badge whenever `effectiveDue === 0` (Stage 2, Desktop stack preview, Desktop card grid), applying `.card-cleared-stamp` and `.card-cleared-shimmer` only while the transition token is active and `!prefersReducedMotion`.
   - Update `handleMarkPaid` to emit double-pulse haptic `[10, 40, 10]` **after** `await logCardPaymentLocal(...)` succeeds when `amountPaid > 0` (and `!prefersReducedMotion`), or subtle `10`ms tap when `amountPaid === 0` and `!prefersReducedMotion`.
3. `frontend/tests/cardGlintPayoff.test.mjs` (new)
   - Verify `stage2DragX` `useMotionValue` + `useTransform` sheen (zero per-frame `useState`), `dragListener={false}` + `useDragControls` preservation, `useZeroTransitionSheen` gating, `[10, 40, 10]` double-pulse haptic, `data-card-cleared-seal="true"`, `usePrefersReducedMotion`, single reduced-motion-gated keyframe blocks in `globals.css`, `.card-specular-rim`, and SW cache alignment (`>= v68`).
4. `frontend/tests/rotaryDialerPhysics.test.mjs`
   - Update SW cache assertion to dynamic `>= 67` alignment check (matching `odometerNumber.test.mjs` and `bottomSheetDrag.test.mjs`).
5. `frontend/public/sw.js`
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v68"` / `"fintrack-pwa-v68-runtime"` (keep `fintrack-mascot-v1` untouched).
6. `Tasks/fintrack-craft-2-4b-card-glint-and-cleared-payoff/validation-packet.md`
   - Document exact `file:line` changes, verification results, and manual 360px Dark/Light checklist.

## Verification Commands
- `node --test frontend/tests/odometerNumber.test.mjs frontend/tests/bottomSheetDrag.test.mjs frontend/tests/rotaryDialerPhysics.test.mjs frontend/tests/cardGlintPayoff.test.mjs`
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- UTF-8 mojibake scan (`0` accidental hits)
- `.agent`/`.cursor` SHA-256 parity check
