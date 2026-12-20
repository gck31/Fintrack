# Plan: fintrack-select-dialer-mascot-tab-and-artha-focus

## 1. Read Memory
Checked `.agents/rules/learned-mistakes.md` and `personal-stack.md`:
- Portal overlay modals to `document.body` at `z-[70]` with safe-area bottom padding (`<BottomSheet>`).
- Keep interactive touch targets `>= 40px` (`44px` for sheet rows) and honor `fintrack:android-back`.
- Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` in `frontend/public/sw.js` (and keep `RUNTIME_CACHE_NAME` in `ArthaMascot.tsx` + `.agent`/`.cursor` baselines in sync).
- Keep UTF-8 clean when running PowerShell scans (`chcp 65001`).

## 2. Exact Files to Create / Modify
### New
- `frontend/src/components/FinTrackSelect.tsx`
  - Reusable trigger button + `<BottomSheet>` (`z-[70]`) listbox selector.
  - Supports `value`, `onChange`, `options` (`value`, `label`, `description?`, `badge?`, `swatch?`, `disabled?`), `label?`, `placeholder?`, `searchable?` (auto-enabled when `options.length >= 10`), `emptyMessage?`, `id?`, `className?`, `triggerClassName?`, `disabled?`, `ariaLabel?`.
  - Closes on `Escape` and `fintrack:android-back` without closing parent modals (`capture: true` + `stopImmediatePropagation()` + exported `isFinTrackSelectOpen()` guard for capture-phase parent listeners like `StrategyLedgerTool.tsx`).
  - `min-h-[44px]` option rows with active emerald highlight, `Check` icon, and `navigator.vibrate?.(10)` haptic feedback.

### Modify
- Native `<select>` migrations (8 total across 5 files):
  1. `frontend/src/components/CardsVaultView.tsx` (2): Network, Metallic Finish (with color swatches).
  2. `frontend/src/components/DashboardView.tsx` (3): Category, Payment Mode, Tier.
  3. `frontend/src/components/SyncExportView.tsx` (1): OpenRouter `:free` model picker (auto-searchable, context-size `badge`, model slug `description`).
  4. `frontend/src/components/tools/LoanProfilesSection.tsx` (1): Default Schedule View.
  5. `frontend/src/components/tools/StrategyLedgerTool.tsx` (1): Strategy Status (+ `isFinTrackSelectOpen()` guard in capture-phase back/Escape listener).
- Rotary Dialer Tap-to-Switch Bounce-Back Fix:
  - `frontend/src/components/RotaryCategoryDialer.tsx`:
    - Root cause: `useMotionValueEvent(rotationMV, "change")` ran during programmatic `snapToIndex` spring animations. On frame 1 (before React committed the new `activeSlotId`), `latest` was still near the old angle, causing `useMotionValueEvent` to overwrite `lastDetentRef.current`, call `onSelectSlot` back to the previous category, and trigger an extra haptic tick; `useEffect([activeIndex])` then aborted the spring and bounced back.
    - Fix: guard `useMotionValueEvent` to only emit live category switches while `isDraggingRef.current` is true (never during programmatic `snapToIndex` animations); track `animTargetIdxRef` so `useEffect([activeIndex])` does not restart an in-flight animation to the same target; replace the 60ms `pointerHandledTapRef` timeout with a 450ms timestamp check (`lastPointerTapAtRef`) so slow Android synthetic clicks never double-fire; lift active `DialSlotButton` to `z-20` (inactive `z-10`) and shrink hit-pad overlap safety.
- Settings `Mascot` Tab & Non-Wrapping Tab Bar:
  - `frontend/src/components/SyncExportView.tsx`:
    - Remove the fixed **Artha Companion Persona** card from above the mode switcher.
    - Add `"mascot"` tab (`Mascot` with `Sparkles` icon) -> `Sync` · `AI Advisor` · `Mascot` · `App & APK` · `Backups` (`?tab=mascot` supported, swipe left/right works, `stepsOpenByMode` includes `mascot`).
    - Convert tab bar to horizontal pill scroller (`overflow-x-auto no-scrollbar flex items-center gap-1.5`, each tab `shrink-0 whitespace-nowrap min-h-[40px] px-3.5`).
- Focused Ask Artha Stage:
  - `frontend/src/components/HomeCommandCenter.tsx`:
    - Hide bottom Status Strip and 4-button Quick-Action Dock when `stageMode === "presenter"`.
    - Shorten Ask Artha input placeholder to `"Ask about portfolio, bills, or cards..."`.
  - `frontend/src/components/ArthaMascot.tsx`:
    - Remove duplicate mood pill under avatar when `mode === "presenter"` (keep single crisp status badge in `HomeCommandCenter.tsx`).
    - Sync `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v60-runtime"`.
- Service Worker & Docs Hygiene:
  - `frontend/public/sw.js`: bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v60"` / `"fintrack-pwa-v60-runtime"`.
  - `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc` (byte-identical).
  - `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (byte-identical).

## 3. Verification Plan
- Native `<select>` grep across `frontend/src/**/*.tsx` -> `0` hits.
- `node --check frontend/public/sw.js`
- `npx tsc --noEmit` (in `frontend`)
- `npm run build` (in `frontend`)
- `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend`)
- `npx cap sync android` (in `frontend`)
- UTF-8 mojibake scan & `.agent`/`.cursor` byte-identical comparison.
- Write `Tasks/fintrack-select-dialer-mascot-tab-and-artha-focus/validation-packet.md`.
