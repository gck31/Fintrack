# Validation Packet — `fintrack-craft-2-5b-artha-companion-craft`

## What Changed (`file:line` Summary)

- **`frontend/src/components/ArthaMascot.tsx`** (`+283/-166` diff)
  - `:29` — Imported `usePrefersReducedMotion` from `./OdometerNumber` and combined it with the `reducedMotion` prop (`isReducedMotion = Boolean(reducedMotion || systemReducedMotion)`, `:382–383`).
  - `:39–40` — Extended `ArthaThoughtBubble` with optional `actionLabel?: string` and `actionHref?: string`.
  - `:49–60`, `:367–380` — Extended `ArthaMascotProps` with `pokeNonce`, `onPoke`, `onBubbleAction`, `onBubblePoke`, `bubblePlacement` (`"floating" | "inline"`), and `layoutId`.
  - `:325–357` — Upgraded `ArthaMascotSprite` to `<AnimatePresence mode="sync" initial={false}>` with `absolute inset-0` layers and `0.18s` `easeOut` opacity cross-fade (zero layout jump, zero duplicate fetches; `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched).
  - `:453–470`, `:487–501`, `:527–540` — Added `triggerPokeImpulse` (gated `triggerHaptic(10)` when `!isReducedMotion`, pose cycle, and crisp squash-and-stretch `scaleX: [1, 1.14, 0.93, 1.03, 1]`, `scaleY: [1, 0.86, 1.08, 0.98, 1]`, `0.36s`), wired to both click and external `pokeNonce` increments.
  - `:574–636` — Added interactive `.liquid-glass` Thought Bubble renderer supporting tap-to-poke cycling (`e.stopPropagation()`) and `min-h-[32px]` contextual action chips (`data-artha-bubble-action="true"`, `e.stopPropagation()`).
  - `:668–795` — Added shared-element `<motion.div layoutId={isReducedMotion ? undefined : layoutId}>` (`stiffness: 340, damping: 30`) **outside** the untouched plain `<div>` `tiltWrapperRef` CSS 3D pointer-tilt wrapper, added `data-artha-poke="true"` on `<motion.button>`, and tuned GPU-only idle breathing to `y: [0, -3, 0]`, `scaleY: [1, 1.015, 1]`, `duration: 4` (`1.4s` when `thinking`), matched by the contact ground shadow.
  - `:796–814` — Rendered inline Thought Bubble cleanly beneath Artha in `menu` mode (`bubblePlacement="inline"`) so orbital satellites never collide.

- **`frontend/src/components/HomeCommandCenter.tsx`** (`+178/-79` diff)
  - `:3–7` — Imported `useSyncExternalStore` and `LayoutGroup` from `framer-motion` (replacing `useReducedMotion` with shared `usePrefersReducedMotion` from `./OdometerNumber`).
  - `:98–118` — Added `useIsSmViewport()` hook so only the visible `menu` mascot instance (desktop OR mobile) owns `layoutId="artha-companion-dock"`.
  - `:214–216`, `:249` — Added `sharedDockLayoutId = prefersReducedMotion ? undefined : "artha-companion-dock"` and `pokeNonce` state.
  - `:601–710` — Upgraded `thoughtBubbles` to witty, real-Dexie-telemetry-grounded one-liners paired with 1-tap contextual action chips (`/expenses`, `/tools?tool=strategy-ledger`, `/cards`, `/cards?tab=vault`, `/tools?tool=daily-ledger`, `/sync`, `/tools`) using clean UTF-8 (`₹`, `·`, `→`) and zero hardcoded fake numbers.
  - `:892–913` — Added `handlePokeReaction` & `handleBubbleAction`; in `menu` mode, tapping Artha now cycles witty live-telemetry lines with squash-and-stretch **without closing the menu** (while `← Patrol`, `Escape`, and `fintrack:android-back` still unwind cleanly).
  - `:1469–1509`, `:1588–1597`, `:1680–1695`, `:1856–1865`, `:1989`, `:2340–2341` — Wrapped stage panes in `<LayoutGroup id="artha-home-stage">`, wired `layoutId` across `roam`, `menu` (empty/desktop/mobile), and `presenter`, replaced static `menu` bubble copy with live telemetry bubble (`bubblePlacement="inline"`), gave `roam` stage extra top clearance (`pt-24 sm:pt-28`), and kept `stageMode !== "presenter"` dock/status strip hiding intact.

- **`frontend/tests/arthaCompanionCraft.test.mjs`** (new file)
  - Covers outer 3D tilt wrapper isolation, `usePrefersReducedMotion` gating, `~4s` idle breathing cadence, `mode="sync"` cross-fade, `data-artha-poke="true"` squash-and-stretch + gated `10ms` haptic, `LayoutGroup id="artha-home-stage"` + `layoutId="artha-companion-dock"`, contextual Thought Bubble action chips with `stopPropagation`, presenter dock hiding, `fintrack-mascot-v1` preservation, and `sw.js >= v69`.

- **`frontend/public/sw.js`** (`:1–2`)
  - Bumped `CACHE_NAME` to `"fintrack-pwa-v69"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v69-runtime"`. `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` left untouched.

- **Synced Rules & Skills (byte-identical SHA-256 parity)**
  - `.agent/rules/fintrack-ux-ideology.md:47` & `.cursor/rules/fintrack-ux-ideology.mdc:47` → `fintrack-pwa-v69`
  - `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24,66` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24,66` → `fintrack-pwa-v69`

## Guardrail Confirmations
- **Outer 3D tilt isolation:** Plain `<div ref={tiltWrapperRef}>` remains completely untouched inside the `layoutId` `<motion.div>` and outside the `<motion.button>` running `squishControls` / `whileTap`.
- **`fintrack-mascot-v1` cache untouched:** Unchanged in both `ArthaMascot.tsx:31` and `sw.js:3`; separate from `fintrack-pwa-v69-runtime`.
- **Focused Ask Artha preserved:** Bottom status strip and quick-action dock remain strictly gated on `stageMode !== "presenter"`, with `Escape`, `fintrack:android-back`, and `data-no-tab-swipe="true"` untouched.
- **`prefers-reduced-motion` honored:** Disables idle float/breathing, cross-fade motion, squash-and-stretch impulse, `10ms` poke haptic, and `layoutId` shared-element glide (`undefined`).
- **Backend / SQLite / Dexie / `backStack.ts`:** Zero changes.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| 5 Required Regression Suites | `node --test frontend/tests/odometerNumber.test.mjs frontend/tests/bottomSheetDrag.test.mjs frontend/tests/rotaryDialerPhysics.test.mjs frontend/tests/cardGlintPayoff.test.mjs frontend/tests/arthaCompanionCraft.test.mjs` | **PASS** (25/25 pass, 0 fail) |
| Service Worker Syntax | `node --check frontend/public/sw.js` | **PASS** (exit 0) |
| TypeScript Check | `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit 0) |
| Web Production Build | `npm run build` (in `frontend/`) | **PASS** (exit 0, Next.js 16.5.1 Turbopack) |
| Capacitor Static Export | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`) | **PASS** (exit 0) |
| Android Asset Sync | `npx cap sync android` (in `frontend/`) | **PASS** (exit 0, `0.513s`) |
| UTF-8 Mojibake Scan | Python UTF-8 check across all 8 modified/new files | **PASS** (0 accidental hits; only documented example tokens in `SKILL.md:65`) |
| `.agent` / `.cursor` SHA-256 Parity | `Get-FileHash -Algorithm SHA256` | **PASS** — Rules: `E8BA7078...5709244`, Skills: `EAAC7840...D0E3C1` (byte-identical pairs) |

## Manual 360px Dark/Light Test Checklist
1. **Gentle Idle Breath (Roam):** Open `/` at `360px` in both Dark and Light themes; confirm Artha gently floats/breathes on a calm `~4s` cadence with smooth pose cross-fades and zero Thought Bubble clipping at the top edge.
2. **1-Tap Thought Bubble Action Chip:** Tap the contextual action chip (e.g., `Pay Bills →`, `Open Wallet →`, `View Portfolio →`) and confirm it navigates directly in **1 hop** without opening the orbital menu. Tap the bubble text area to cycle the witty line + play a poke impulse.
3. **Roam → Orbital Menu:** Tap Artha in Roam mode; confirm crisp squash-and-stretch + `10ms` haptic and Orbital Menu opens cleanly with live-telemetry Thought Bubble inline below Artha (no overlap with mobile 2×2 satellite pods).
4. **Menu Poke Reaction:** Tap Artha while in Menu mode; confirm squash-and-stretch + `10ms` haptic + new witty real-telemetry one-liner **without closing the menu**. Use `← Patrol` or Android Back / `Escape` to return to Roam.
5. **Ask Artha Shared-Element Dock Glide:** Enter `Ask Artha AI` from Roam or Menu; confirm Artha glides smoothly into the presenter header dock via `layoutId="artha-companion-dock"`, bottom status strip & quick-action dock remain hidden, and exiting returns smoothly.
6. **Reduced Motion:** Enable OS/DevTools `prefers-reduced-motion: reduce`; verify idle float, squash-and-stretch, cross-fade motion, haptics, and `layoutId` glide are disabled cleanly.

## Pre-Existing Note / Trade-offs
- Running the older `frontend/tests/arthaMascot.test.mjs` (not in this task's acceptance suite) reported 3 pre-existing mismatches from earlier commits (`STALE_PENDING_SYNC_THRESHOLD = 25` vs old test expecting `2`, and Dark-mode-only `night-owl` filtering reducing Light-mode non-roam `calm` pool from 2 to 1). Left untouched as out of scope.
- `useIsSmViewport()` intentionally ensures only one mounted `menu` mascot owns `layoutId="artha-companion-dock"` per viewport so Framer Motion never animates from a hidden `0×0` CSS-hidden twin.
