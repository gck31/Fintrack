# Plan: fintrack-audit-pass2-batch-1

## Objective
Resolve Pass 2 Audit Batch 1 (`F01`, `F03`, `F15`, `F16`, `F23`) by introducing a single shared `<BottomSheet>` primitive, migrating all mobile sheets across Home, Cards, Wallets/Vault, and Expenses to portal at `z-[70]` with live pull-down-at-top dismissal, fixing `<HelpTip>` clipping inside scrollable sheets, fixing Quick Search soft-keyboard clearance, and gating `CardsVaultView` hardware-back unwinding on `walletTab === "cards"`.

## Files to Create / Modify
1. **Create** `frontend/src/components/BottomSheet.tsx`
   - Hydration-safe `createPortal(..., document.body)` via `useSyncExternalStore`.
   - Backdrop: `fixed inset-0 z-[70] bg-black/75 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4` (customizable `backdropClassName`).
   - Inner panel: `w-full`, configurable `maxWidthClass` (default `max-w-md`), `max-h-[85dvh] overflow-y-auto overscroll-contain`, `pb-[calc(1.5rem+env(safe-area-inset-bottom))]`, `role="dialog"`, `aria-modal="true"`, `aria-label` / `aria-labelledby`.
   - Optional `onSubmit` renders `<motion.form>` instead of `<motion.div>`.
   - Live pull-down-at-top dismissal (`scrollTop <= 2`, `deltaY > 65 && deltaY > deltaX * 1.2`, `navigator.vibrate?.(10)`), backdrop tap dismissal, and `sm:hidden` drag handle rendered strictly because the gesture is live.
   - No competing `Escape` / `fintrack:android-back` listeners so existing per-view priority unwinding remains intact.
2. **Modify** `frontend/src/components/HelpUI.tsx`
   - Add `placement?: "top" | "bottom"` (default `"top"`) on `<HelpTip>` (`top-full mt-2` when `"bottom"`, `bottom-full mb-2` when `"top"`).
3. **Modify** `frontend/src/components/HomeCommandCenter.tsx`
   - **F16 + Portal Hygiene:** Portal Quick Search overlay to `document.body` at `z-[70]` and change `max-h-[82vh]` to `max-h-full min-h-0` (plus `min-h-0` on scrolling results list).
   - **F01 + F03:** Migrate Customize (`★`) sheet to `<BottomSheet>`.
4. **Modify** `frontend/src/components/CardsVaultView.tsx`
   - **F23:** Gate `closeTopOverlay` on `walletTab === "cards"` (and include `walletTab` in the `useEffect` dependency array).
   - **F01 + F03:** Migrate Card Detail (Stage 3) and Add Card sheets to `<BottomSheet>`; remove obsolete `detailSheetTouchRef` and duplicate handle / `onPanEnd` wrapper.
5. **Modify** `frontend/src/components/ModesOptimizerView.tsx`
   - **F01 + F03:** Migrate Add Wallet and Wallet Detail sheets to `<BottomSheet>`; remove obsolete `modalTouchRef` and duplicate handle.
   - Clean up default `newWalletBalance` from `"5000"` to `""` (placeholder `"0"`).
6. **Modify** `frontend/src/components/DashboardView.tsx`
   - **F01 + F03:** Migrate Insights, Filters, Settle, Delete, Add, and Action sheets to `<BottomSheet>`; remove now-unused `createPortal` import.
   - **F15:** Pass `placement="bottom"` to the Insights header `<HelpTip>`.
7. **Modify** `frontend/public/sw.js`
   - Bump `CACHE_NAME` to `"fintrack-pwa-v57"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v57-runtime"`.
8. **Modify (byte-identical pairs)**
   - `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc`
   - `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`
   - Update baseline string from `fintrack-pwa-v56` to `fintrack-pwa-v57`.

## Edge Cases & Guardrails
- No schema/Dexie migration required; zero data impact.
- All views preserve their existing `Escape` and `fintrack:android-back` priority stacks.
- On `DashboardView`, `CardsVaultView`, `ModesOptimizerView`, and `HomeCommandCenter`, confirm `0` non-portaled `fixed inset-0 z-50` overlays remain.
- Keep all UTF-8 symbols (`₹`, `·`, `—`, `→`, `★`) intact and verify via UTF-8 mojibake scan.
- Follow `learned-mistakes.md`: `sw.js` cache bumped, overlay modals portaled at `z-[70]` with safe-area bottom padding, touch targets `>= 40px`.

## Verification Plan
- `npx tsc --noEmit` (in `frontend`)
- `npm run build` (in `frontend`)
- `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend`)
- `npx cap sync android` (in `frontend`)
- `node --check frontend/public/sw.js`
- Grep check confirming `0` remaining `fixed inset-0 z-50` in the 4 views
- Byte-equality check for `.agent`/`.cursor` pairs
- UTF-8 mojibake scan across modified files
- Output `Tasks/fintrack-audit-pass2-batch-1/validation-packet.md`
