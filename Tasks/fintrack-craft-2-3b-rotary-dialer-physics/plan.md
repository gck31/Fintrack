# Plan: fintrack-craft-2-3b-rotary-dialer-physics

## Goal
Elevate FinTrack's signature `RotaryCategoryDialer` on `/expenses` (`< 1024px`) with:
1. Velocity-aware flick inertia (rolling ~100ms unwrapped angular velocity samples, clamped to ±3 slots from release detent, `animTargetIdxRef` set before `snapToIndex`).
2. Per-notch `8ms` mechanical haptic ticks (`triggerDetentTick()` -> `navigator.vibrate?.(8)` in `try/catch`, respecting `usePrefersReducedMotion()`), emitted strictly on detent crossing during active drag or inertia glide.
3. Live active-category center hub telemetry (`data-dialer-hub="true"`): compact short label, `font-mono tabular-nums` compact total (`formatDialerCompact`: `K`/`L`/`Cr` for `>= ₹1,000`), paid status (`paidCount/count paid` or emerald `✓ Cleared` when `count > 0 && unpaidCount === 0`), and `SPIN · TAP` micro-cue, while keeping 1-tap hub advancement rock-solid.
4. Crisp detent-aligned rim graduations, specular emerald 12 o'clock pointer needle, tighter inactive pill opacity hierarchy (`0.9` scale floor inside `±2` detents, `min-h-[40px] before:-inset-1`, `z-20` active pill), and Dark/Light theme parity.

## Files to Modify / Create
- `frontend/src/components/RotaryCategoryDialer.tsx` — Velocity window & inertia clamp, `triggerDetentTick()` (`8ms`), `usePrefersReducedMotion()` instant snap bypass, inertia-only tick path preserving the `isDraggingRef.current && dragStateRef.current.hasMoved` gate, `formatDialerCompact`, center hub telemetry (`data-dialer-hub="true"`), detent-aligned major/minor SVG ticks, sharpened pointer needle, refined opacity curve & `before:-inset-1` hit pad.
- `frontend/src/app/globals.css` — Theme-aware `.rotary-tick-major`, `.rotary-tick-minor`, and `.rotary-pointer-glow` rules next to `.rotary-disc-surface` / `.rotary-hub-surface` for crisp Dark and `html.light` contrast.
- `frontend/tests/rotaryDialerPhysics.test.mjs` — New Node test covering preserved guardrails, velocity clamping, `8ms` detent ticks, `usePrefersReducedMotion`, hub telemetry `tabular-nums`, `formatDialerCompact` math, and `sw.js` `v67` bump.
- `frontend/tests/bottomSheetDrag.test.mjs` — Change brittle hardcoded `v66` assertion to dynamic `CACHE_NAME`/`RUNTIME_CACHE_NAME` alignment check (matching `odometerNumber.test.mjs`) so `v67` passes cleanly.
- `frontend/public/sw.js` — Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v67"` / `"fintrack-pwa-v67-runtime"` (keep `fintrack-mascot-v1` untouched).
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc` — Sync `fintrack-pwa-v66` -> `fintrack-pwa-v67` (byte-identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` — Sync `fintrack-pwa-v66` -> `fintrack-pwa-v67` (byte-identical).
- `Tasks/fintrack-craft-2-3b-rotary-dialer-physics/validation-packet.md` — Final validation report.

## Non-Goals & Preserved Constraints
- Zero backend, SQLite, Dexie schema, navigation, hop-count (`<= 3`), or `backStack.ts` changes.
- Preserve `isDraggingRef.current && dragStateRef.current.hasMoved` gate in `useMotionValueEvent`, `animTargetIdxRef` protection, `lastPointerTapAtRef` (`450ms`), `24px` edge-back exclusion zone, isolated `handlePointerCancel`, `pb-64`, `z-20`, and `usePrefersReducedMotion()`.
