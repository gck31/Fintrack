# Validation Packet: fintrack-craft-2-2b-bottomsheet-drag-physics

## Summary
Upgraded FinTrack's shared `<BottomSheet>` primitive from binary threshold-only `onTouchEnd` dismissal (`deltaY > 65`) to native Android Material 3 **interactive finger-tracking drag physics** with zero per-frame React re-renders, a separate backdrop scrim layer (so the dialog panel stays opaque while the scrim fades), scroll-vs-drag handshake (including nested scrollable containers like `FinTrackSelect`'s `role="listbox"`), velocity + distance dismissal, rubber-band snap-back, tactile drag-handle highlight, `10ms` dismiss haptic, and `prefers-reduced-motion` bypass. Zero backend, SQLite, Dexie schema, navigation, hop-count, or `backStack.ts` changes.

## What Changed (Exact `file:line` Map)

### Shared Primitive
- `frontend/src/components/BottomSheet.tsx`
  - `L6`: Reuses `usePrefersReducedMotion` from `./OdometerNumber` (zero duplicated media-query hook).
  - `L12–L26`: Gesture & motion constants (`MOBILE_SHEET_QUERY = "(max-width: 639px)"`, `DRAG_ENGAGE_PX = 6`, `DIRECTION_BIAS = 1.2`, `DISMISS_MAX_PX = 110`, `DISMISS_RATIO = 0.25`, `FLICK_MIN_PX = 36`, `FLICK_VELOCITY_PX_MS = 0.55`, `REDUCED_FALLBACK_PX = 65`, `VELOCITY_WINDOW_MS = 120`, `EXIT_DURATION_MS = 180`, `SNAP_BACK_MS = 240`, `ENTRANCE_DURATION_S = 0.22`, `SHEET_EASE_CSS = "cubic-bezier(0.22, 1, 0.36, 1)"`).
  - `L45–L50`: `isMobileSheetViewport()` — gates sheet drag strictly to `< 640px` so desktop `sm:` centered modals stay intact.
  - `L52–L71`: `hasScrolledAncestor(target, boundary)` — checks `overflowY` and `scrollTop > 2` on **both** nested scrollable ancestors (e.g., `FinTrackSelect`'s `<div role="listbox">`) and the outer panel container.
  - `L73–L81`: `computeReleaseVelocity(samples, now)` — computes `vy` (`px/ms`) across rolling `(y, timestamp)` samples within `120ms`.
  - `L83–L91`: `triggerDismissHaptic()` — emits `navigator.vibrate(10)` inside `try/catch`.
  - `L121–L126`: Direct DOM refs (`backdropRef`, `dragShellRef`, `panelRef`, `handlePillRef`) plus `closingRef`, `dismissTimerRef`, and `snapTimerRef`. Zero React `useState` calls inside the component.
  - `L149–L430`: Native DOM touch lifecycle effect (`touchstart` passive, `touchmove` `{ passive: false }`, `touchend` passive, `touchcancel` passive):
    - `L239–L278` (`handleTouchStart`): Ignores multi-touch, desktop viewports, closing state, and non-handle touches inside `input[type="range"], [data-scroll-x="true"]`. Locks `mode: "scroll"` if `hasScrolledAncestor(e.target, panel)` is true. Highlights handle pill immediately on handle touch when reduced motion is off.
    - `L280–L346` (`handleTouchMove`): Locks `"drag"` on `startedOnHandle` (`rawDy >= 2`) or body pull-down (`rawDy > 6 && Math.abs(rawDy) > Math.abs(dx) * 1.2`) when not scrolled; calls `e.preventDefault()` when cancelable; records rolling `(y, t)` samples; directly mutates `dragShellRef.current.style.transform = translate3d(0, ${dy}px, 0)` and `backdropRef.current.style.opacity` (bypassed under `prefers-reduced-motion`). Toggles `data-dragging="true"` on `handlePillRef`.
    - `L348–L405` (`handleTouchEnd`): Dismisses when `dy > Math.min(110, panelHeight * 0.25) || (dy > 36 && vy > 0.55)` (or `dy > 65` fallback under `prefers-reduced-motion`). Guards double-close via `closingRef.current = true`, emits `10ms` haptic, glides to `translate3d(0, 100%, 0)` (`180ms`) + scrim opacity `0`, and invokes `onCloseRef.current()` once after exit settles (or immediately under reduced motion). Below threshold, eases back to `translate3d(0, 0, 0)` (`240ms`) and restores scrim opacity to `1`.
    - `L407–L415` (`handleTouchCancel`): Resets handle state and snaps back cleanly without dismissing or vibrating.
  - `L434–L438` (`handleBackdropClick`): Guards against double-close via `closingRef.current = true`.
  - `L444–L456`: Preserves `max-h-[85dvh] overflow-y-auto overscroll-contain pb-[calc(1.5rem+env(safe-area-inset-bottom))]` and adds generous `data-sheet-handle="true"` touch strip (`touch-none`, `w-24`, `-mt-2 py-2.5`) with inner pill (`bg-zinc-500/45` for both Dark and Light contrast, expanding to `data-[dragging=true]:w-14 data-[dragging=true]:bg-emerald-400/80`).
  - `L458–L526`: `panelMotionProps` delivers crisp `y: 36 -> 0`, `opacity: 0 -> 1` (`0.22s`) entrance on mount (disabled under `prefers-reduced-motion: reduce`), separate sibling scrim `<div ref={backdropRef} className="absolute inset-0 ...">`, outer `<div ref={dragShellRef} style={{ willChange: "transform" }}>` (avoiding Framer Motion transform conflicts), and preserved `role="dialog"`, `aria-modal="true"`, `ariaLabel`, `ariaLabelledBy`, and `onSubmit` support.

### Checked (No Changes Required)
- `frontend/src/components/FinTrackSelect.tsx` — Verified it renders its mobile picker directly via `<BottomSheet>` (`L157–L267`) with `useBackLayer(open, handleClose, "fintrack-select", 40)` (`L93`) and an inner scrollable `<div role="listbox" className="... max-h-[55dvh] overflow-y-auto overscroll-contain">` (`L199–L203`). Protected cleanly by `hasScrolledAncestor()` in `BottomSheet.tsx` without modifying `FinTrackSelect.tsx`.

### Regression Test
- `frontend/tests/bottomSheetDrag.test.mjs` (new, `6/6` passing) — Verifies direct DOM ref drag updates (no `useState`), non-passive `touchmove`, `< 640px` gate, `data-sheet-handle="true"`, `input[type="range"]`/`[data-scroll-x="true"]` exclusion, nested scroll safety, `touchcancel` reset, thresholds/haptic/double-close guard/reduced motion/safe-area padding, dialog semantics, separate scrim layer, `FinTrackSelect` integration, and `sw.js` `v66` bump.

### Service Worker & Rule/Skill Baseline Sync
- `frontend/public/sw.js` (`L1–L3`): Bumped `CACHE_NAME` to `"fintrack-pwa-v66"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v66-runtime"`; kept `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.
- `.agent/rules/fintrack-ux-ideology.md` ↔ `.cursor/rules/fintrack-ux-ideology.mdc` (`L47`): Synced `fintrack-pwa-v65` → `fintrack-pwa-v66`.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (`L24`, `L66`): Synced `fintrack-pwa-v65` → `fintrack-pwa-v66`.

## Guardrail Confirmations
- **Zero per-frame React re-renders during drag:** `BottomSheet.tsx` uses zero `useState` calls; live `transform`, scrim `opacity`, and handle `data-dragging` attribute are mutated directly on DOM refs inside native touch handlers.
- **Scroll-at-top vs mid-scroll isolation:** Drag engages only when started on `data-sheet-handle="true"` OR when both the outer panel and every scrollable ancestor (`hasScrolledAncestor`) have `scrollTop <= 2` and downward motion dominates (`Math.abs(rawDy) > Math.abs(dx) * 1.2`). Mid-scroll touches stay locked to `mode: "scroll"` for the full gesture.
- **Slider / horizontal-scroll exclusion:** Non-handle touches inside `input[type="range"]` or `[data-scroll-x="true"]` exit `handleTouchStart` immediately.
- **Double-close guard:** `closingRef.current` blocks re-entrant backdrop clicks, extra touches, and duplicate `onClose()` calls; `dismissTimerRef` and `snapTimerRef` are cleared on close/unmount.
- **`prefers-reduced-motion` bypass:** Reuses `usePrefersReducedMotion` to disable mount/exit motion and live drag translation/fade, falling back to instant open/close and threshold-only dismissal (`dy > 65`).
- **`backStack.ts`, `Escape`, backdrop click & safe-area:** Unchanged and preserved; all 15+ `<BottomSheet>` consumers across Home, Expenses, Wallet, Modes, Tools, Daily Ledger, Goals, Strategy Ledger, Tag Colors, and `FinTrackSelect` inherit the upgrade automatically.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Regression Tests | `node --test frontend/tests/odometerNumber.test.mjs frontend/tests/bottomSheetDrag.test.mjs` | `PASS` (`10/10`) |
| SW Syntax | `node --check frontend/public/sw.js` | `PASS` |
| TypeScript | `npx tsc --noEmit` (in `frontend`) | `PASS` (`0` errors) |
| Web Build | `npm run build` (in `frontend`) | `PASS` (Next.js 16.5.1, 9/9 static routes + `/api/[...path]`) |
| Capacitor Build | `$env:CAPACITOR_BUILD="1"; npm run build` | `PASS` (9/9 static routes) |
| Android Sync | `npx cap sync android` | `PASS` (`0.281s`) |
| UTF-8 Mojibake Scan | Python UTF-8 scan across all modified/new files | `PASS` (`0` accidental hits; `6` intentional doc-example strings in `SKILL.md`) |
| Rule/Skill Parity | SHA-256 comparison of `.agent` vs `.cursor` pairs | `PASS` (Rules `2E18B221F797`, Skills `29FCEB315D63`) |

## Manual Test Checklist (360×640 Mobile & Desktop `sm:`)
1. **Rubber-Band Snap-Back:** Open any sheet at `360×640` (e.g., Home Customize or Expenses Add). Pull down halfway below threshold (`< Math.min(110, height * 0.25)`) and confirm the panel follows your finger smoothly, the pill widens with an emerald tint, the scrim fades while the panel stays opaque, and releasing smoothly snaps back to `0` (`~240ms`).
2. **Velocity Flick Dismiss + Haptic:** Perform a short fast downward flick (`dy > 36px`, `vy > 0.55 px/ms`). Confirm the sheet glides completely off-screen (`~180ms`), backdrop fades to `0`, a single `10ms` haptic snap fires on Android, and `onClose()` runs once without visual jump or bounce-back.
3. **Tall Sheet & Nested Listbox Scroll Isolation:** Open a tall sheet (e.g., Strategy Ledger modal or Expenses Insights) and a `<FinTrackSelect>` with 10+ options. Scroll halfway down and pull back up continuously — confirm zero accidental drag-dismiss mid-scroll. Lift at the top (`scrollTop <= 2`) and pull down again to verify normal drag dismissal. Also verify pulling down on the top drag handle dismisses immediately even when scrolled down.
4. **Range Slider & Horizontal Scroller Exclusion:** Inside any sheet containing `<input type="range">` or `[data-scroll-x="true"]`, scrub horizontally/vertically across the control and confirm the sheet does not intercept the gesture.
5. **Back Stack, Escape, Backdrop & Safe-Area:** Confirm Android hardware back / `Escape` closes nested `<FinTrackSelect>` before its parent sheet (`priority 40`), backdrop click dismisses cleanly once, and bottom buttons clear the gesture bar (`pb-[calc(1.5rem+env(safe-area-inset-bottom))]`).
6. **Desktop `sm:` Modal Parity & Reduced Motion:** At `>= 640px`, confirm sheets remain centered modals with zero drag engagement. Enable `prefers-reduced-motion: reduce` and confirm instant open/close with threshold-only dismissal (`dy > 65`) and no live drag animation.

## Trade-offs / Notes for Review
- The drag handle pill switched from `bg-white/20` to `bg-zinc-500/45` so it stays subtly visible in both Dark and Light themes without adding extra `globals.css` overrides.
- On-device Android WebView gesture feel (60fps frame pacing, `10ms` vibration, `touchcancel` during system edge-back) should be spot-checked using the checklist above; automated verification covered static invariants, `tsc`, Next.js web/Capacitor builds, and `cap sync android`.
