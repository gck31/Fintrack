# Validation Packet: fintrack-craft-2-3b-rotary-dialer-physics

## Summary
Upgraded FinTrack's signature `RotaryCategoryDialer` on `/expenses` (`< 1024px`) with velocity-clamped flick inertia (`±3` slots max from release detent), per-notch `8ms` mechanical detent haptics during active drag and inertia glide (respecting `prefers-reduced-motion`), live `font-mono tabular-nums` center-hub telemetry (`data-dialer-hub="true"`), detent-aligned rim graduations with a sharpened specular emerald pointer needle, and crisp Dark/Light theme parity. Zero backend, SQLite, Dexie schema, navigation, hop-count (`<= 3`), or `backStack.ts` changes.

## What Changed (Exact `file:line` Map)

### Component Physics & UI
- `frontend/src/components/RotaryCategoryDialer.tsx`
  - `L18`: Reuses `usePrefersReducedMotion` alongside `useZeroTransitionSheen` from `./OdometerNumber`.
  - `L47–L53`: Updated geometry and inertia constants (`HUB_SIZE = 128`, `WHEEL_VIEWPORT_HEIGHT = 180`, `VELOCITY_WINDOW_MS = 100`, `FLICK_INERTIA_MS = 140`, `MAX_FLICK_SLOTS = 3`). Increasing viewport height from `166` to `180` gives the circular hub dome `70px` visible vertical space so all 4 telemetry lines sit comfortably inside the rim with zero clipping, while keeping `pb-64` clearance intact.
  - `L65–L75`: Added exported `formatDialerCompact(amount)` (`K`/`L`/`Cr` for `>= ₹1,000`, `formatINR` below `₹1,000`) — scoped locally like `DailyLedgerTool.tsx`'s `formatCalendarCompact` without altering global `formatIndianCompact`.
  - `L77–L88`: Added `computeAngularVelocity(samples, now)` operating over rolling unwrapped angle samples inside `VELOCITY_WINDOW_MS` (`100ms`, `dt >= 8ms`).
  - `L131–L141` & `L167`: Tightened inactive pill opacity curve (`1.0` at center → `0.86` at `±1` detent → `0.52` at `±2` detents → `0` at `86°`), preserved `0.9` scale floor inside `±2` detents, preserved `z-20` on active pill, and added `before:content-[''] before:absolute before:-inset-1` expanded touch hit pad on `min-h-[40px]` pills.
  - `L210–L222`: Added `isInertiaAnimatingRef`, `velocitySamplesRef`, `prefersReducedMotion`, and `unwrappedAngle` in `dragStateRef` (immune to `±180°` wrap discontinuities).
  - `L248–L257`: Added `triggerDetentTick()` emitting `navigator.vibrate(8)` inside `try/catch`, gated off when `prefersReducedMotion` is `true`.
  - `L259–L300`: Rebuilt `tickLines` so major ticks (`strokeWidth={2}`, `.rotary-tick-major`) align directly to category detents (`index * STEP_DEG`) with 3 evenly spaced minor ticks (`.rotary-tick-minor`) between detents across the visible half-wheel rim.
  - `L312–L359` (`snapToIndex`): Added `fromInertia` parameter. On inertia flicks (`!prefersReducedMotion && clampedIdx !== lastDetentRef.current`), leaves `lastDetentRef` at the release detent while `isInertiaAnimatingRef` tracks intermediate crossings, uses tuned spring (`stiffness: 280, damping: 30, mass: 0.85`), and syncs `lastDetentRef` + clears `isInertiaAnimatingRef` / `animTargetIdxRef` on complete. Under `prefersReducedMotion`, sets `rotationMV.set(targetRot)` immediately with zero spring or haptic.
  - `L362–L389`: Preserved `animTargetIdxRef.current === activeIndex` programmatic-spring protection in the external-sync `useEffect` and added reduced-motion instant snap.
  - `L393–L413` (`useMotionValueEvent`): Preserves the exact `if (!isDraggingRef.current || !dragStateRef.current.hasMoved)` gate for live `onSelectSlot` switching. During inertia glide (`isInertiaAnimatingRef.current`), emits `8ms` detent ticks per crossed detent **without** mutating `activeSlotId` mid-spring.
  - `L424–L496` (`handlePointerDown` / `handlePointerMove`): Preserved `24px` left/right Android edge-back exclusion zone; stops in-flight inertia on touch; records rolling `unwrappedAngle` samples pruned to `100ms`.
  - `L498–L565` (`handlePointerEnd`): Preserves `450ms` `lastPointerTapAtRef` tap-vs-click deduplication and 1-tap center-hub advance (`(activeIndex + 1) % slots.length`). On genuine drag release, snaps immediately under reduced motion, otherwise computes angular velocity, clamps inertia offset to `±3` slots from `releaseIdx`, sets `animTargetIdxRef.current = targetIdx` **before** calling `snapToIndex(targetIdx, true, true)`.
  - `L567–L587` (`handlePointerCancel`): Clears `isInertiaAnimatingRef` and `velocitySamplesRef`, releases capture, and silently snaps back (`snapToIndex(activeIndex, false, false)`).
  - `L647`: Preserved `pb-64` bottom clearance above sticky wheel (`items.length <= 2 ? "pb-24" : "pb-64"`).
  - `L764–L780`: Refined 12 o'clock emerald pointer bar with crisp specular top highlight (`bg-white/65`) + `.rotary-pointer-glow` and `.rotary-pointer-tip`.
  - `L803–L841`: Added outer metallic rim `<circle>` and updated tick rendering to `.rotary-tick-major` / `.rotary-tick-minor` with `strokeLinecap="round"`.
  - `L859–L888`: Upgraded stationary center hub (`data-dialer-hub="true"`) to show truncated short category label, `font-mono tabular-nums` compact total (`formatDialerCompact`), `paidCount/count paid` or emerald `✓ Cleared` pill when `count > 0 && unpaidCount === 0`, and `SPIN · TAP` micro-cue underneath.

### Theme & Rim CSS
- `frontend/src/app/globals.css` (`L611–L643`): Added `.rotary-tick-major`, `.rotary-tick-minor`, `.rotary-pointer-glow`, and `.rotary-pointer-tip` with matching `html.light` overrides (`#059669` / `rgba(4,120,87,0.82)` / `rgba(71,85,105,0.34)`).

### Regression Tests, SW & Rule/Skill Sync
- `frontend/tests/rotaryDialerPhysics.test.mjs` (new, `6/6` passing): Verifies preserved guardrails (`isDraggingRef`, `hasMoved`, `animTargetIdxRef`, `lastPointerTapAtRef`, `24px` edge-back guard, isolated `handlePointerCancel`, `pb-64`, `z-20`, `before:-inset-1`), velocity clamping (`±3` slots, `unwrappedAngle`, `animTargetIdxRef` lock before `snapToIndex`), `8ms` detent ticks, `usePrefersReducedMotion`, hub telemetry `tabular-nums` + `formatDialerCompact` math, Dark/Light rim CSS parity, and `sw.js` `v67`.
- `frontend/tests/bottomSheetDrag.test.mjs` (`L89–L96`): Updated SW assertion from hardcoded `v66` to dynamic `CACHE_NAME`/`RUNTIME_CACHE_NAME` alignment (`>= v66`, preserving `fintrack-mascot-v1`), matching `odometerNumber.test.mjs`.
- `frontend/public/sw.js` (`L1–L3`): Bumped `CACHE_NAME` to `"fintrack-pwa-v67"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v67-runtime"`; kept `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.
- `.agent/rules/fintrack-ux-ideology.md` ↔ `.cursor/rules/fintrack-ux-ideology.mdc` (`L47`): Synced `fintrack-pwa-v66` → `fintrack-pwa-v67`.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (`L24`, `L66`): Synced `fintrack-pwa-v66` → `fintrack-pwa-v67`.

### Checked (No Changes Required)
- `frontend/src/components/DashboardView.tsx` — Verified existing `<RotaryCategoryDialer>` wiring (`L1421`) needs zero prop or formatting changes; `formatDialerCompact` lives cleanly inside `RotaryCategoryDialer.tsx`.

## Guardrail Confirmations
- **Zero tap-to-switch bounce-back:** Both side-pill taps and center-hub taps run `snapToIndex(idx, true)` with `isDraggingRef.current === false` and `isInertiaAnimatingRef.current === false`, and `animTargetIdxRef.current` prevents `useEffect` from restarting the spring. Flick inertia locks `animTargetIdxRef.current = targetIdx` before `snapToIndex` and only emits ticks (never `onSelectSlot`) during the glide.
- **Edge-back & `pointercancel` isolation intact:** `e.clientX < 24 || e.clientX > window.innerWidth - 24` exits `handlePointerDown` immediately; `handlePointerCancel` resets inertia/velocity state and calls `snapToIndex(activeIndex, false, false)` with zero advancing or vibration.
- **`360px` Dark/Light contrast & overflow safety:** Circular hub chord math verifies all 4 rows sit inside `HUB_SIZE = 128` (`r = 64`) above `WHEEL_VIEWPORT_HEIGHT = 180` (`max-w-[72px]` label, `max-w-[88px]` compact total, single-line status + `SPIN · TAP`), and `globals.css` provides explicit `html.light` overrides for ticks, pointer glow/tip, disc, and hub.
- **`backStack.ts`, Dexie, SQLite & hop-count (`<= 3`):** Untouched.

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| Regression Tests | `node --test frontend/tests/odometerNumber.test.mjs frontend/tests/bottomSheetDrag.test.mjs frontend/tests/rotaryDialerPhysics.test.mjs` | `PASS` (`16/16`) |
| SW Syntax | `node --check frontend/public/sw.js` | `PASS` (`SW_CHECK=0`) |
| TypeScript | `npx tsc --noEmit` (in `frontend`) | `PASS` (`0` errors) |
| Web Build | `npm run build` (in `frontend`) | `PASS` (Next.js 16.5.1, 9/9 static routes + `/api/[...path]`) |
| Capacitor Build | `$env:CAPACITOR_BUILD="1"; npm run build` | `PASS` (9/9 static routes) |
| Android Sync | `npx cap sync android` | `PASS` (`2.212s`) |
| UTF-8 Mojibake Scan | Python UTF-8 scan across all 9 modified/new files | `PASS` (`0` accidental hits; `8` intentional doc-example strings on `SKILL.md:65`) |
| Rule/Skill Parity | SHA-256 comparison of `.agent` vs `.cursor` pairs | `PASS` (Rules `B03D0EB5A147`, Skills `86BF5724B46E`) |

## Manual Test Checklist (360×640 Dark & Light)
1. **Fast Flick Left / Right:** Flick the half-wheel briskly left and right on `/expenses`. Confirm smooth velocity-aware glide clamped to at most `±3` categories, crisp `8ms` mechanical ticks per crossed detent on Android, and clean settle onto the nearest detent with no runaway spin.
2. **Single Tap on Any Side Pill:** Tap adjacent visible category pills (both left and right). Confirm immediate smooth snap with zero bounce-back or duplicate click activation.
3. **Single Tap on Center Hub:** Tap the `data-dialer-hub="true"` center dome repeatedly. Confirm it advances `(activeIndex + 1) % slots.length` reliably and updates the short label, compact `tabular-nums` total (e.g., `₹12.4K` / `₹800`), and `paidCount/count paid` status live with no clipping.
4. **Clear Last Bill in a Category:** Mark the final unpaid expense paid in the focused category. Confirm the center hub switches to the emerald `✓ Cleared` pill and the header completion sheen bar fires once.
5. **Android Edge-Back Isolation:** Swipe inward from within `24px` of the left/right screen edge near the wheel. Confirm Android system back triggers cleanly without spinning the wheel or firing detent ticks.
6. **360px Light & Dark Parity + Final Row Clearance:** Toggle Dark ↔ Light mode and inspect the top emerald pointer, detent-aligned rim graduations, inactive pill legibility, and hub text contrast. Scroll to the bottom of a long category list and verify the final expense row clears the sticky wheel (`pb-64`).

## Trade-offs / Notes for Review
- `WHEEL_VIEWPORT_HEIGHT` increased slightly from `166px` to `180px` (`+14px`) so all 4 center-hub telemetry lines fit inside the upper dome circle with breathing room; `pb-64` (`256px`) still provides comfortable scroll clearance above the sticky wheel.
- On-device Android haptic crispness (`8ms` pulse feel) and 60fps spring glide pacing should be spot-checked on hardware using the manual checklist above.
