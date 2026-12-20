# Plan: fintrack-audit-pass2-batch-2

## Goal
Resolve Pass 2 Audit Batch 2 (`F02`, `F04–F10`, `F18`, `F27`) to eliminate all remaining sub-40px/44px touch targets, Android gesture collisions, Wallet 3-hop budget violations, Dashboard/Dialer filter desync, and mascot 3D tilt overwrite.

## Files to Modify
1. **`frontend/src/components/CardsVaultView.tsx`**
   - **F02:** Persist `mobileStage` (capped at `0 | 1`) in `sessionStorage` (`fintrack_cards_stage_v1`) via hydration-safe `useEffect`. Add inline `"Pay"` button (`min-h-[40px] px-3`, `e.stopPropagation()`) on Stage 1 stack strips when `effectiveDue > 0 && !isPaid`.
   - **F05:** Remove `touch-pan-x` and vertical `onPanEnd` from Stage 0 Royal Sealed Envelope so native vertical scrolling works; update unseal hint copy to tap-only.
   - **F06:** Upgrade Stage 1 reorder grip to `min-h-[44px] min-w-[44px]` with `touch-none`, make it the sole drag trigger (remove 250ms hold-on-card timer), and update hint copy to `"Drag ⠿ to reorder"`.
   - **F09:** Upgrade card rule delete icon buttons from `min-h-[36px] min-w-[36px]` to `min-h-[40px] min-w-[40px]`, and primary Stage 2 / desktop `Mark Paid` buttons to `min-h-[44px]`.
   - **F27:** Wire `dragListener={false}` + `useDragControls` on Stage 2 focused card, calling `dragControls.start(e)` only when pointerdown is not inside interactive controls.
2. **`frontend/src/components/RotaryCategoryDialer.tsx`**
   - **F04:** Add `min-h-[40px] before:absolute before:-inset-1 before:content-['']` hit target on `[data-slot-id]` pill buttons and clamp visual scale floor to `0.9` for slots within `±2` detents (`dist <= STEP_DEG * 2`).
   - **F08:** Split `onPointerCancel` into its own handler that resets drag state and snaps back to `activeIndex` without advancing/vibrating. Ignore `pointerdown` within `24px` of left/right viewport edges. Restrict blank-area tap-to-advance to center hub only (`hypot <= 68`).
   - **F09:** Upgrade dialer row paid-check button from `min-h-[40px] min-w-[40px] h-10 w-10` to `min-h-[44px] min-w-[44px] h-11 w-11`.
3. **`frontend/src/components/DashboardView.tsx`**
   - **F09:** Upgrade year/month pills, Dialer/List toggle, tier/status filter pills, and mode chips from `min-h-[34px]`/`min-h-[38px]` to `min-h-[40px]`, and primary `Mark Paid` button(s) from `min-h-[40px]` to `min-h-[44px]`.
   - **F10:** Wire `RotaryCategoryDialer` `onSelectSlot` to update both `dialerCategory` and `categoryFilter` (`id === "All" ? null : id`), and clear `dialerCategory` when removing the active `categoryFilter` pill.
4. **`frontend/src/components/CategoryChart.tsx`**
   - **F07:** Upgrade legend chips to `min-h-[40px] px-3` and `"Clear filter"` to `min-h-[40px] px-2 -mr-2`.
5. **`frontend/src/components/ModesOptimizerView.tsx`**
   - **F09:** Upgrade wallet preset chips from `min-h-[34px]` to `min-h-[40px]`.
6. **`frontend/src/components/ArthaMascot.tsx`**
   - **F18:** Move 3D pointer tilt (`perspective(600px) rotateX(...) rotateY(...)`) and pointer handlers onto an outer wrapper `<div>` so Framer Motion `squishControls` / `whileTap` transforms never overwrite it.
7. **`frontend/public/sw.js` & Docs Pairs**
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v58"` / `"fintrack-pwa-v58-runtime"`.
   - Update baseline version references in `.agent` / `.cursor` `fintrack-ux-ideology` and `fintrack-ui-ux-audit/SKILL.md` (byte-identical pairs).

## Storage / Schema / Offline Notes
- No Dexie schema migration or backend API changes required.
- Uses `sessionStorage` (`fintrack_cards_stage_v1`) strictly for ephemeral UI stage persistence per session with `try/catch` guard and hydration-safe effect read.

## Verification Plan
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- UTF-8 mojibake scan across all modified files (`0` accidental hits)
- Byte-identical SHA-256 comparison of `.agent` and `.cursor` doc pairs
- Output `Tasks/fintrack-audit-pass2-batch-2/validation-packet.md`
