# Plan: fintrack-craft-2-2b-bottomsheet-drag-physics

## Goal
Upgrade FinTrack's shared `<BottomSheet>` primitive from binary threshold-only `onTouchEnd` dismissal (`deltaY > 65`) to native Android Material 3 **interactive finger-tracking drag physics** with zero per-frame React re-renders, scroll-vs-drag handshake, velocity + distance dismissal, rubber-band snap-back, tactile handle highlight, and `prefers-reduced-motion` support.

## Files to Modify / Create
- `frontend/src/components/BottomSheet.tsx` — Upgrade shared primitive:
  - Subscribe to `(prefers-reduced-motion: reduce)` via `useSyncExternalStore` (matching `OdometerNumber.tsx` convention).
  - Separate backdrop scrim (`<div ref={backdropRef} aria-hidden="true">`) from the drag-transform shell (`<div ref={dragShellRef}>`) so live drag opacity fades **only** the scrim (keeping the sheet panel crisp and opaque) and live `translate3d(0, dy, 0)` never collides with Framer Motion's entrance/exit `transform`.
  - Add generous mobile top drag-handle touch target (`data-sheet-handle="true"`, `touch-none`) with inner pill (`ref={handlePillRef}`) that highlights (`w-14`, `bg-emerald-400/80`) via `data-dragging="true"` during active drag (zero React `setState` per frame).
  - Attach native DOM `touchstart`, `touchmove` (`{ passive: false }` so active drag calls `e.preventDefault()` cleanly), `touchend`, and `touchcancel` listeners on the panel element:
    - Engage only on `< 640px` (`window.matchMedia("(max-width: 639px)").matches`), single touch, non-closing state.
    - Exclude `input[type="range"]` and `[data-scroll-x="true"]` descendants unless started on the drag handle.
    - Respect **both** the panel's `scrollTop` **and** any nested scrollable ancestor between `e.target` and the panel (e.g., `FinTrackSelect`'s `<div role="listbox">`) so scrolling down inside a tall option list and back up never triggers an accidental drag dismiss.
    - When `startedOnHandle` OR (`!startedScrolled && dy > 6 && Math.abs(dy) > Math.abs(dx) * 1.2`), lock gesture to `"drag"`, prevent default scroll, and update `dragShellRef.current.style.transform` and `backdropRef.current.style.opacity` directly per frame.
    - Track rolling `(y, t)` samples within the last ~120ms to compute release velocity `vy` (px/ms).
    - Dismiss if `dy > Math.min(110, panelHeight * 0.25)` OR (`dy > 36 && vy > 0.55`): emit `navigator.vibrate?.(10)`, glide to `translate3d(0, 100%, 0)` (`180ms cubic-bezier(0.22, 1, 0.36, 1)`), fade scrim to `0`, and call `onClose()` once guarded by `closingRef`.
    - Otherwise rubber-band smoothly back to `translate3d(0, 0, 0)` (`240ms cubic-bezier(0.22, 1, 0.36, 1)`) and restore scrim opacity to `1`, cleaning up inline transitions afterward.
    - Under `prefers-reduced-motion: reduce`, disable mount/exit animation and live drag translation, falling back to instant open/close and threshold-only dismissal (`dy > Math.min(110, panelHeight * 0.25) || (dy > 36 && vy > 0.55)` or `deltaY > 65`).
  - Keep `role="dialog"`, `aria-modal="true"`, `ariaLabel`, `ariaLabelledBy`, `onSubmit`, `Escape`, `backStack.ts`, backdrop click, and `pb-[calc(1.5rem+env(safe-area-inset-bottom))]` 100% intact.
  - Reset refs, inline styles, and pending dismiss timer cleanly whenever `open` changes or component unmounts.
- `frontend/src/components/FinTrackSelect.tsx` — Inspect only (verify whether any change is needed; already uses `<BottomSheet>` with nested `role="listbox"` overflow container, which the nested-scroll-ancestor check in `BottomSheet.tsx` handles cleanly without touching `FinTrackSelect.tsx`).
- `frontend/public/sw.js` — Bump `CACHE_NAME` to `"fintrack-pwa-v66"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v66-runtime"` (keep `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched).
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc` — Sync `fintrack-pwa-v65` → `fintrack-pwa-v66` (keep byte-identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` — Sync `fintrack-pwa-v65` → `fintrack-pwa-v66` (keep byte-identical).
- `frontend/tests/bottomSheetDrag.test.mjs` — Lightweight Node regression test verifying direct DOM drag transforms, zero `setState` in touch handlers, scroll/slider/`data-scroll-x` guards, nested scroll check, double-close guard, reduced-motion bypass, `data-sheet-handle="true"`, safe-area padding, and `sw.js` version alignment.
- `Tasks/fintrack-craft-2-2b-bottomsheet-drag-physics/validation-packet.md` — Full validation packet with exact `file:line` map, verification outputs, and 360px manual checklist.

## Schema / Storage / Offline Impact
- Zero backend, SQLite, or Dexie schema changes. 100% client-side gesture & motion layer.

## Edge Cases & Guardrails
- **Backdrop fade isolation:** Fading the outer backdrop wrapper would fade the dialog panel too; separating `<div ref={backdropRef} aria-hidden="true">` keeps the panel opaque while the scrim fades.
- **Native `{ passive: false }` `touchmove`:** React synthetic `onTouchMove` is passive by default in modern browsers/WebViews, so `e.preventDefault()` would be ignored and cause pull-to-refresh or rubber-band scrolling during sheet drag. Attaching a native DOM listener inside `useEffect` ensures smooth 60fps dragging without scroll interference.
- **Nested scrollable containers (`FinTrackSelect` listbox):** Checking `hasScrolledAncestor(target, panel)` prevents dragging down the sheet while the user is scrolled halfway down a nested `overflow-y-auto` listbox.
- **Fast re-open / unmount safety:** Clear any pending `dismissTimerRef` on unmount or when `open` changes, and guard `onClose()` with `closingRef` so rapid double-flicks or backdrop taps during exit never invoke `onClose()` twice.
- **Desktop parity:** Gate sheet drag behind `window.matchMedia("(max-width: 639px)").matches` so centered `sm:` modals remain untouched.
- **Multi-touch & upward overscroll:** Ignore multi-touch (`e.touches.length !== 1`) and clamp negative `dy` to `0` (`Math.max(0, rawDy)`) when dragging upward so the sheet never detaches upward above its docked bottom anchor.
- **Re-render stability of `onClose`:** Keep `onClose` fresh via `onCloseRef` inside `useEffect` so native touch listeners don't tear down/re-attach on every parent render.
