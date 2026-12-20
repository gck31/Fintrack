# Validation Packet: fintrack-audit-pass2-batch-1

## What Changed

### New Shared Primitive
- **`frontend/src/components/BottomSheet.tsx` (new, 115 lines):**
  - Hydration-safe `createPortal(..., document.body)` via `useSyncExternalStore`.
  - Backdrop: `fixed inset-0 z-[70] ${backdropClassName} flex items-end sm:items-center justify-center p-0 sm:p-4` (default `bg-black/75 backdrop-blur-sm`).
  - Panel: `w-full ${maxWidthClass} max-h-[85dvh] overflow-y-auto overscroll-contain pb-[calc(1.5rem+env(safe-area-inset-bottom))] ${panelClassName}` with `role="dialog"`, `aria-modal="true"`, `aria-label` / `aria-labelledby`.
  - Optional `onSubmit` renders `<motion.form>` directly (no extra DOM wrapper) for form sheets.
  - Built-in live pull-down-at-top dismissal (`scrollTop <= 2`, `deltaY > 65 && deltaY > deltaX * 1.2`, `navigator.vibrate?.(10)`), backdrop tap dismissal, and a mobile drag handle (`sm:hidden`, `aria-hidden="true"`) rendered strictly because the gesture is live.
  - Intentionally omits competing `Escape` / `fintrack:android-back` listeners so per-view priority stacks unwind deterministically.

### Exact `file:line` Diffs

#### 1. `frontend/src/components/HelpUI.tsx` (`+11 / -6`)
- `L10`: Added `placement?: "top" | "bottom"` prop on `HelpTipProps`.
- `L13`: Defaulted `placement = "top"` in `HelpTip(...)`.
- `L41-L42`: Added `const isBottom = placement === "bottom";`.
- `L61, L63`: Flipped `initial`/`exit` vertical motion offset to `isBottom ? -4 : 4`.
- `L65-L67`: Switched popover anchor to `isBottom ? "top-full mt-2" : "bottom-full mb-2"` so `<HelpTip placement="bottom" />` opens downward without clipping at the top edge of `overflow-y-auto` sheets (**F15**).

#### 2. `frontend/src/components/HomeCommandCenter.tsx` (`287` diff lines)
- `L4`, `L96`: Added `createPortal` and `BottomSheet` imports.
- `L2314-L2398`: Portaled Quick Search (`⌘K` / Mobile Search) overlay to `document.body` at `z-[70]` with `pb-[calc(0.75rem+env(safe-area-inset-bottom))]`, `role="dialog"`, `aria-modal="true"`, `aria-label="Quick search"`, replaced `max-h-[82vh]` with `max-h-full min-h-0`, added `shrink-0` on the search header, and added `min-h-0 overscroll-contain` on the scrollable results list (**F16** + zero `z-50` overlays).
- `L2402-L2468`: Migrated Customize (`★`) sheet to `<BottomSheet maxWidthClass="max-w-lg" backdropClassName="bg-black/80 backdrop-blur-sm" ariaLabel="Pin modules and tools">`, removing duplicate inline drag handle (**F01 + F03**).

#### 3. `frontend/src/components/CardsVaultView.tsx` (`126` diff lines)
- `L46`: Imported `BottomSheet`.
- `L315` (removed): Deleted obsolete `detailSheetTouchRef`.
- `L386-L388`, `L428`: Gated `closeTopOverlay` on `if (walletTab !== "cards") return false;` and added `walletTab` to the `useEffect` dependency array so hidden Cards stages never intercept `Escape` or `fintrack:android-back` on the Vault tab (**F23**).
- `L1683-L2033`: Migrated Card Detail (Stage 3) sheet to `<BottomSheet maxWidthClass="max-w-xl" backdropClassName="bg-black/80 backdrop-blur-sm" ariaLabel="Card details and intelligence">`; removed duplicate drag handle and redundant `onPanEnd` wrapper (**F01 + F03**).
- `L2037-L2190`: Migrated Add Card form sheet to `<BottomSheet onSubmit={handleAddCard} maxWidthClass="max-w-md" ariaLabel="Add credit card">` (**F01 + F03**).

#### 4. `frontend/src/components/ModesOptimizerView.tsx` (`90` diff lines)
- `L3`: Removed unused `useRef` import.
- `L28`: Imported `BottomSheet`.
- `L101`, `L259`, `L628`: Defaulted `newWalletBalance` to `""` (reset `""`, placeholder `"0"`) instead of `"5000"`.
- `L110` (removed): Deleted obsolete `modalTouchRef`.
- `L563-L640`: Migrated Add Wallet form sheet to `<BottomSheet onSubmit={handleCreateWallet} maxWidthClass="max-w-md" ariaLabel="Add platform wallet or voucher">` (**F01 + F03**).
- `L643-L825`: Migrated Wallet Detail & Balance History sheet to `<BottomSheet maxWidthClass="max-w-xl" ariaLabel="Wallet details and balance history">`; removed duplicate drag handle (**F01 + F03**).

#### 5. `frontend/src/components/DashboardView.tsx` (`206` diff lines)
- `L3` (removed `L4`): Removed now-unused `createPortal` import.
- `L68`: Imported `BottomSheet`.
- `L1493-L1655`: Migrated Insights sheet to `<BottomSheet maxWidthClass="max-w-4xl" ariaLabel={`${selectedMonth} insights`}>` (**F01 + F03**).
- `L1514-L1517`: Applied `placement="bottom"` to the Insights header `<HelpTip>` (**F15**).
- `L1658-L1854`: Migrated Filters & Tag Colors sheet to `<BottomSheet maxWidthClass="max-w-lg" ariaLabel="Filters and tag colors">` (**F01 + F03**).
- `L1857-L2006`: Migrated Settle & Rollover sheet to `<BottomSheet maxWidthClass="max-w-2xl" ariaLabel={`Settle ${selectedMonth} and rollover`}>` (**F01 + F03**).
- `L2009-L2074`: Migrated Scoped Delete sheet to `<BottomSheet maxWidthClass="max-w-md" backdropClassName="bg-black/80 backdrop-blur-sm" ariaLabel="Delete expense confirmation">` (**F01 + F03**).
- `L2078-L2182`: Migrated Add Expense form sheet to `<BottomSheet onSubmit={handleAddExpense} maxWidthClass="max-w-md" ariaLabel="Add local expense">` (**F01 + F03**).
- `L2185-L2290`: Migrated Quick-Actions & Amount Edit sheet to `<BottomSheet maxWidthClass="max-w-md" ariaLabel="Expense quick actions">` (**F01 + F03**).

#### 6. Service Worker & Paired Docs
- `frontend/public/sw.js` (`L1-L2`): Bumped `CACHE_NAME` to `"fintrack-pwa-v57"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v57-runtime"`.
- `.agent/rules/fintrack-ux-ideology.md` (`L47`) & `.cursor/rules/fintrack-ux-ideology.mdc` (`L47`): Updated baseline to `fintrack-pwa-v57` (byte-identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` (`L24, L66`) & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (`L24, L66`): Updated baseline to `fintrack-pwa-v57` (byte-identical).

### Diff Stat
```
10 files changed, 283 insertions(+), 455 deletions(-)
+ 1 new file: frontend/src/components/BottomSheet.tsx (115 lines)
```

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| SW syntax | `node --check frontend/public/sw.js` | PASS (`SW_SYNTAX_OK`) |
| TypeScript | `npx tsc --noEmit` (in `frontend`) | PASS (`TSC_EXIT=0`) |
| Web production build | `npm run build` (in `frontend`) | PASS (compiled 34.8s, TS 25.1s, 9/9 static pages) |
| Capacitor build | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend`) | PASS (compiled 5.1s, TS 12.1s, 9/9 static pages) |
| Android sync | `npx cap sync android` (in `frontend`) | PASS (`Sync finished in 1.309s`, `ALL_BUILDS_EXIT=0`) |
| Remaining `z-50` sheets | `Select-String` across all 4 views for `fixed inset-0.*z-50` | PASS (`ZERO_Z50_SHEETS` — `0` hits) |
| Paired doc byte-equality | Python `read_bytes()` comparison | PASS (`.agent == .cursor` `True` for both pairs) |
| UTF-8 mojibake scan | Python UTF-8 scan across all 11 modified/new files | PASS (`0` accidental hits; only intentional example tokens on `SKILL.md:65`) |

## Manual Test Checklist (360×640 Android / Capacitor APK)
1. **Sheet stacking & CTA clearance above bottom nav:** Open Customize (`★`) on Home, Card Detail + Add Card on Cards, Add Wallet + Wallet Detail on Vault, and all 6 sheets on Expenses. Verify each sheet renders above the bottom navigation bar (`z-[70]`), backdrops blur the full screen, and bottom CTAs (`Done`, `Save Card...`, `Add to Vault`, `Settle & Open...`, `Save Offline...`) clear the navigation/gesture bar cleanly via `env(safe-area-inset-bottom)`.
2. **Pull-down-at-top vs mid-scroll non-dismissal:** On Card Detail, Wallet Detail, and Dashboard Insights/Settle, scroll halfway down and swipe downward — confirm the sheet scrolls back up and does **not** dismiss. Once at the top (`scrollTop <= 2`), pull downward past ~65px — confirm a light haptic tick fires and the sheet dismisses cleanly.
3. **Insights `<HelpTip>` readability (F15):** Open Expenses → Insights and tap the `(i)` icon next to `Combined baseline:`. Confirm the tooltip opens **downward** (`top-full mt-2`) inside the sheet with zero top-edge clipping, and pressing Android Back closes only the tooltip first (keeping the Insights sheet open).
4. **Quick Search with soft keyboard open (F16):** On Home, open Quick Search so the Android soft keyboard appears. Type a query matching multiple items and scroll the results list — confirm the panel shrinks cleanly to the visible viewport (`max-h-full min-h-0`) and the last result stays reachable above the keyboard.
5. **Android Back on Vault tab (F23):** Open Cards → enter a deeper Cards mobile stage (e.g., Stage 1/2), switch to the **Vouchers & Cash / Vault** tab, and press Android Back (with no Vault sheet open). Confirm the hidden Cards stage does **not** consume Back. Then open a Vault Wallet Detail sheet and press Back — confirm it closes the sheet cleanly.

## Trade-offs / Open Questions
- **11 sheets migrated vs "9 mobile sheets" wording:** The audit text referenced 9 mobile sheets, while the explicit scope listed 11 (`Customize` + `Card Detail` + `Add Card` + `Wallet Detail` + `Add Wallet` + `Insights` + `Filters` + `Settle` + `Delete` + `Add` + `Action`). All 11 were migrated to `<BottomSheet>`, and Home Quick Search was also portaled to `document.body` at `z-[70]` so `0` `fixed inset-0 z-50` overlays remain in any of the 4 views.
- **`newWalletBalance` default:** Changed from `"5000"` to `""` with placeholder `"0"`, matching existing `Math.max(0, Number(newWalletBalance) || 0)` fallback in `handleCreateWallet`.
