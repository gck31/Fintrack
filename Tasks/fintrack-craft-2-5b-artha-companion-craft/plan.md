# Implementation Plan — `fintrack-craft-2-5b-artha-companion-craft`

## Objective
Elevate Artha on Home (`HomeCommandCenter.tsx`, `ArthaMascot.tsx`) into a calm, Duolingo-grade alive companion with zero visual clutter, zero backend/SQLite/Dexie schema changes, and zero regressions to hop count (`<= 3`), `backStack.ts`, outer 3D pointer tilt, or `fintrack-mascot-v1` CacheStorage.

## Files to Modify / Create
1. `frontend/src/components/ArthaMascot.tsx`
   - Import `usePrefersReducedMotion` from `./OdometerNumber` and gate idle float, cross-fade, squash-and-stretch, haptics, and `layoutId`.
   - Extend `ArthaThoughtBubble` with optional `actionLabel?: string` and `actionHref?: string`.
   - Extend `ArthaMascotProps` with optional `pokeNonce?: number`, `onPoke?: () => void`, `layoutId?: string`, `onBubbleAction?: (href: string) => void`, `onBubblePoke?: () => void`, and `bubblePlacement?: "floating" | "inline"`.
   - Preserve the untouched outer `<div ref={tiltWrapperRef}>` CSS 3D pointer-tilt wrapper; wrap it in a dedicated `<motion.div>` carrying `layoutId={isReducedMotion ? undefined : layoutId}` with spring `{ type: "spring", stiffness: 340, damping: 30 }`.
   - Update idle breathing/float on the inner `<motion.div>` to GPU-only `y: [0, -3, 0]`, `scaleY: [1, 1.015, 1]`, `duration: 4`, `ease: "easeInOut"`, `repeat: Infinity` (faster `1.4s` when `thinking`).
   - Switch `ArthaMascotSprite` cross-fade to `<AnimatePresence mode="sync" initial={false}>` with `absolute inset-0` layers and `~180ms` opacity fade so pose swaps have zero layout jump and zero duplicate network fetches (`fintrack-mascot-v1` preserved).
   - Add `data-artha-poke="true"` on the mascot `<motion.button>`, spring-feel squash-and-stretch (`scaleX: [1, 1.14, 0.93, 1.03, 1]`, `scaleY: [1, 0.86, 1.08, 0.98, 1]`, `0.36s`), `navigator.vibrate?.(10)` strictly when `!isReducedMotion`, and external `pokeNonce` reaction support.
   - Render `.liquid-glass` Thought Bubble in both `roam` (floating above Artha) and `menu` (inline below Artha when `bubblePlacement="inline"`), supporting click-to-poke cycling (`e.stopPropagation()`) and a `min-h-[32px]` 1-tap contextual action chip (`e.stopPropagation()`).

2. `frontend/src/components/HomeCommandCenter.tsx`
   - Import `LayoutGroup` from `"framer-motion"` and `usePrefersReducedMotion` from `./OdometerNumber`.
   - Add `useIsSmViewport()` via `useSyncExternalStore` so only the visible `menu` mascot instance (desktop OR mobile) registers `layoutId="artha-companion-dock"`.
   - Add `pokeNonce` state and `handlePokeReaction()` cycling `thoughtIdx` and triggering fresh squash-and-stretch.
   - In `roam` mode: tapping Artha plays squash-and-stretch + opens `menu`.
   - In `menu` mode: tapping Artha plays squash-and-stretch + cycles live-telemetry witty one-liners without closing `menu` (explicit `← Patrol`, `Escape`, and `fintrack:android-back` still unwind to `roam`).
   - Upgrade `thoughtBubbles` to witty, real-Dexie-telemetry-grounded one-liners (streak, unpaid bills, card dues, vouchers, strategy P&L, daily spend, sync queue) paired with 1-tap contextual action chips (`/expenses`, `/cards`, `/cards?tab=vault`, `/tools?tool=strategy-ledger`, `/tools?tool=daily-ledger`, `/sync`) with clean UTF-8 (`₹`, `·`, `→`) and zero fake numbers.
   - Wrap the stage contents in `<LayoutGroup id="artha-home-stage">` and attach `layoutId={prefersReducedMotion ? undefined : "artha-companion-dock"}` to the active `ArthaMascot` across `roam`, `menu`, and `presenter`.
   - Preserve `stageMode !== "presenter"` hiding of bottom status strip & quick-action dock, `Escape`, `fintrack:android-back`, `data-no-tab-swipe="true"`, and `tabular-nums`.

3. `frontend/public/sw.js`
   - Bump `CACHE_NAME` to `"fintrack-pwa-v69"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v69-runtime"`.
   - Keep `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.

4. Rules & Skills Sync (byte-identical SHA-256 parity)
   - `.agent/rules/fintrack-ux-ideology.md`
   - `.cursor/rules/fintrack-ux-ideology.mdc`
   - `.agent/skills/fintrack-ui-ux-audit/SKILL.md`
   - `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`
   - Update SW cache baseline reference from `fintrack-pwa-v67` to `fintrack-pwa-v69`.

5. `frontend/tests/arthaCompanionCraft.test.mjs`
   - Add regression tests verifying outer 3D tilt wrapper isolation, `usePrefersReducedMotion` gating, `~4s` idle breathing cadence, `mode="sync"` pose cross-fade, `data-artha-poke="true"` squash-and-stretch + gated `10ms` haptic, `LayoutGroup id="artha-home-stage"` + `layoutId="artha-companion-dock"`, contextual Thought Bubble action chips, presenter dock hiding, `fintrack-mascot-v1` preservation, and SW cache alignment (`>= v69`).

## Schema / Offline / Edge Cases
- Zero backend, SQLite, or Dexie schema changes.
- Only one visible `layoutId="artha-companion-dock"` anchor is mounted at any viewport size (`useIsSmViewport`).
- `prefers-reduced-motion: reduce` disables idle float, squash-and-stretch, cross-fade motion, haptics, and `layoutId` glide.
- `e.stopPropagation()` on Thought Bubble poke and action chip prevents collisions with stage taps or mascot menu toggles.
- `fintrack-mascot-v1` stays separate from `fintrack-pwa-v69-runtime`, preventing SW cache bumps from evicting warmed transparent WebP poses.
