# Validation Packet: fintrack-craft-2-6b-hydration-skeletons-and-sync-ribbon

## 1. What Changed (`file:line` summary)
- **[FinTrackSkeleton.tsx](file:///d:/Projects/Fintrack/frontend/src/components/FinTrackSkeleton.tsx#L1-L16)** *(new)*
  - Exports `<SkeletonBlock className="..." />` rendering `<span aria-hidden="true" className="skeleton-shimmer block ..." />`.
- **[globals.css](file:///d:/Projects/Fintrack/frontend/src/app/globals.css#L1025-L1109)**
  - Added `@layer components` base styles for `.skeleton-shimmer` (Dark `rgba(255, 255, 255, 0.06)`, `html.light` `rgba(228, 228, 231, 0.8)` parity, translucent `::after` sheen) and `.ambient-ribbon-bar` (static `rgba(52, 211, 153, 0.75)` fallback).
  - Added single reduced-motion-gated `@keyframes skeleton-shimmer` and `@keyframes ambient-ribbon-sweep` blocks strictly inside `@media (prefers-reduced-motion: no-preference)` (GPU-only `transform: translate3d(...)`).
- **[sync.ts](file:///d:/Projects/Fintrack/frontend/src/lib/sync.ts#L24-L40), [sync.ts:118-125](file:///d:/Projects/Fintrack/frontend/src/lib/sync.ts#L118-L125), [sync.ts:317-332](file:///d:/Projects/Fintrack/frontend/src/lib/sync.ts#L317-L332)**
  - Exported `AMBIENT_ACTIVITY_EVENT = "fintrack:ambient-activity"`, `AmbientActivitySource`, `AmbientActivityStatus`, `AmbientActivityDetail`, and `emitAmbientActivity()`.
  - Updated `syncWithServer(fullSync = false, options?: { manual?: boolean })` to emit `status: "start"` before `try`, set `activityStatus = "done"` and `activityCount = (data.stats?.pushed_total ?? 0) + (data.stats?.pulled_total ?? 0)` on success, and emit completion/error strictly inside `finally`.
- **[AppShell.tsx](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L8), [L34-L41](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L34-L41), [L53](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L53), [L77-L98](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L77-L98), [L127-L138](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L127-L138), [L190-L198](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L190-L198), [L266-L320](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L266-L320), [L357](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L357), [L436-L444](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L436-L444), [L489-L504](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L489-L504), [L704-L754](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx#L704-L754)**
  - Subscribed to `AMBIENT_ACTIVITY_EVENT` with ref-counted `activeOpsRef` so overlapping sync + CMP fetches keep the ribbon visible until all settle.
  - Added passive `2px` emerald hairline ribbon (`data-ambient-ribbon="true"`, `pointer-events-none fixed top-0 inset-x-0 z-[65] h-[2px] overflow-hidden`).
  - Added emerald completion dot (`data-settings-sync-pulse="true"`, `~1.8s` auto-fade) on the `Settings` nav icon in both desktop sidebar and mobile bottom tab bar (`animate-pulse` gated behind `!prefersReducedMotion`).
  - Added bottom-safe auto-dismissing (`2.8s`) toast pill (`data-ambient-toast="true"`, `pointer-events-none fixed left-1/2 -translate-x-1/2 z-[65] bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6`, `role="status" aria-live="polite"`, `font-mono tabular-nums`, `.liquid-glass`). Centering `-translate-x-1/2` sits on the outer non-motion wrapper so Framer Motion's `y`/`scale` animation never overwrites it.
  - Copy rules: `"Synced ${count} edit(s) · LAN"` when `count > 0`, `"Vault synced · LAN"` when `manual === true && count === 0`, suppressed on silent `0`-edit background ticks and suppressed on `/sync`; `"Updated ${count} CMP(s)"` on `cmp-refresh` when `count > 0`.
  - Passed `{ manual: !silent }` to `syncWithServer` in `triggerSync`; removed duplicate legacy success toast while preserving offline/error feedback. All timers (`ambientToastTimerRef`, `settingsPulseTimerRef`, `syncToastTimerRef`, `shatterTimerRef`, `localChangeTimerRef`) cleaned up on unmount.
- **[HomeCommandCenter.tsx](file:///d:/Projects/Fintrack/frontend/src/components/HomeCommandCenter.tsx#L99), [L466-L472](file:///d:/Projects/Fintrack/frontend/src/components/HomeCommandCenter.tsx#L466-L472), [L2361-L2471](file:///d:/Projects/Fintrack/frontend/src/components/HomeCommandCenter.tsx#L2361-L2471)**
  - Replaced bare `loading` state in the 3 compact status-strip telemetry cards (`Strategy Ledger`, `Unpaid Bills`, `Sync Queue`) with matched-geometry `<SkeletonBlock>` bars (`aria-busy="true"`).
  - Passed `{ manual: true }` to `syncWithServer` in `handleHomeSync` and dropped duplicate success toast (preserving error toast).
- **[SyncExportView.tsx](file:///d:/Projects/Fintrack/frontend/src/components/SyncExportView.tsx#L791)**
  - Passed `{ manual: true }` to `syncWithServer(full, { manual: true })` in `handleManualSync`.
- **[DashboardView.tsx](file:///d:/Projects/Fintrack/frontend/src/components/DashboardView.tsx#L70), [L1218-L1298](file:///d:/Projects/Fintrack/frontend/src/components/DashboardView.tsx#L1218-L1298), [L1436-L1451](file:///d:/Projects/Fintrack/frontend/src/components/DashboardView.tsx#L1436-L1451), [L1588-L1604](file:///d:/Projects/Fintrack/frontend/src/components/DashboardView.tsx#L1588-L1604)**
  - Replaced Monthly Progress hero KPI values and progress bar during `loading` with matched-geometry `<SkeletonBlock>` placeholders.
  - Replaced bare `"Loading local ledger..."` text on both mobile and desktop ledgers with matched-geometry expense row skeletons.
- **[CardsVaultView.tsx](file:///d:/Projects/Fintrack/frontend/src/components/CardsVaultView.tsx#L55), [L1150-L1197](file:///d:/Projects/Fintrack/frontend/src/components/CardsVaultView.tsx#L1150-L1197), [L1299-L1321](file:///d:/Projects/Fintrack/frontend/src/components/CardsVaultView.tsx#L1299-L1321), [L1669-L1697](file:///d:/Projects/Fintrack/frontend/src/components/CardsVaultView.tsx#L1669-L1697), [L2089-L2090](file:///d:/Projects/Fintrack/frontend/src/components/CardsVaultView.tsx#L2089-L2090)**
  - Replaced Wallet hero KPI readouts, mobile summary strip + `min-h-[280px]` vault card block, and desktop 3-col KPI strip + card stack preview during `!vaultLoaded` with matched-geometry `<SkeletonBlock>` placeholders.
- **[StrategyLedgerTool.tsx](file:///d:/Projects/Fintrack/frontend/src/components/tools/StrategyLedgerTool.tsx#L61-L64), [L689-L691](file:///d:/Projects/Fintrack/frontend/src/components/tools/StrategyLedgerTool.tsx#L689-L691), [L754-L781](file:///d:/Projects/Fintrack/frontend/src/components/tools/StrategyLedgerTool.tsx#L754-L781), [L1374-L1418](file:///d:/Projects/Fintrack/frontend/src/components/tools/StrategyLedgerTool.tsx#L1374-L1418)**
  - Emitted `cmp-refresh` ambient activity (`start` / `done` / `error`) in `handleFetchCmps` strictly inside `try/finally`.
  - Replaced `"Loading Strategy Ledger..."` spinner box with a matched-geometry hero KPI card skeleton (source pills, header badges, 2-col Current Value / Net P&L, 2-col Unrealized / Realized cards) and removed the unused `Loader2` import.
- **[shellHydrationSyncPolish.test.mjs](file:///d:/Projects/Fintrack/frontend/tests/shellHydrationSyncPolish.test.mjs)** *(new)*
  - Regression suite covering `FinTrackSkeleton.tsx`, single reduced-motion-gated `@keyframes skeleton-shimmer` and `@keyframes ambient-ribbon-sweep` with `html.light` parity, `try/finally` event emission, `AppShell` ribbon/pulse/toast/`/sync` suppression/timer cleanup, matched-geometry view wiring, and `sw.js >= v71`.
- **[sw.js](file:///d:/Projects/Fintrack/frontend/public/sw.js#L1-L2)**
  - Bumped `CACHE_NAME` to `"fintrack-pwa-v71"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v71-runtime"`; kept `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.

## 2. Safety & Contract Confirmations
- **`try/finally` ribbon cleanup:** Both `syncWithServer` and `handleFetchCmps` emit `status: "start"` before `try` and emit `status: activityStatus` (`"done"` or `"error"`) inside `finally`, paired with `Math.max(0, activeOpsRef.current - 1)` in `AppShell.tsx`. Offline/timeout/unreachable errors always clear the top ribbon.
- **`/sync` toast suppression:** `currentPath !== "/sync"` suppresses LAN sync toast pills on `/sync` so they never duplicate the in-page sync status banner.
- **Zero blocking overlays:** Both `[data-ambient-ribbon="true"]` and `[data-ambient-toast="true"]` use `pointer-events-none`.
- **Dark/Light shimmer parity:** `.skeleton-shimmer` renders `rgba(255, 255, 255, 0.06)` + subtle translucent sheen in Dark mode and `rgba(228, 228, 231, 0.8)` + soft white sheen in `html.light`.
- **`prefers-reduced-motion` bypass:** Both `@keyframes skeleton-shimmer` and `@keyframes ambient-ribbon-sweep` are wrapped inside `@media (prefers-reduced-motion: no-preference)`. Under reduced motion, skeletons show a calm static tint, the ribbon shows static emerald `rgba(52, 211, 153, 0.75)`, the `Settings` dot skips `animate-pulse`, and the ambient toast uses a `0.12s` opacity fade instead of spring slide.
- **Local-first boundaries:** Zero backend, SQLite, Dexie schema, `/api/sync`, `/api/bootstrap`, navigation, hop-count (`<= 3`), or `backStack.ts` changes.

## 3. Verification Results
- `node --test tests/odometerNumber.test.mjs tests/bottomSheetDrag.test.mjs tests/rotaryDialerPhysics.test.mjs tests/cardGlintPayoff.test.mjs tests/arthaCompanionCraft.test.mjs tests/shellHydrationSyncPolish.test.mjs`: **PASS** (`31/31`, `0` fail, `387.75ms`)
- `node --check public/sw.js`: **PASS** (exit `0`)
- `npx tsc --noEmit`: **PASS** (exit `0`)
- `npm run build` (web): **PASS** (compiled in `13.3s`, TS in `18.4s`, `9/9` static pages)
- `$env:CAPACITOR_BUILD="1"; npm run build`: **PASS** (compiled in `10.4s`, TS in `21.9s`, `9/9` static pages)
- `npx cap sync android`: **PASS** (`Sync finished in 0.368s`)
- UTF-8 mojibake scan across all 11 touched/added files: **PASS** (`MOJIBAKE_HITS=0`)
- `.agent`/`.cursor` SHA-256 parity: **PASS**
  - `fintrack-ux-ideology.md` / `.mdc`: `F5A06218F833` == `F5A06218F833` (`True`)
  - `SKILL.md`: `CF57951E6AF3` == `CF57951E6AF3` (`True`)

## 4. Manual 360px Dark / Light Test Checklist
1. **Hard-reload hydration skeletons (Dark & Light):** Hard-reload Home, Expenses, Wallet, and Strategy Ledger at `360px`. Confirm crisp matched-geometry obsidian/light shimmer blocks render during Dexie hydration with zero `"Loading local ledger..."` / spinner flash and zero vertical layout jump when real values appear.
2. **Manual `Sync` on Home:** Tap `Sync` in the top bar on Home. Confirm the `2px` emerald hairline ribbon sweeps along the top viewport edge without blocking taps, then clears on finish; verify a bottom-safe toast pill (`"Synced N edits · LAN"` or `"Vault synced · LAN"`) clears cleanly above the 5-tab bar and the tiny emerald pulse dot briefly appears on the `Settings` tab icon (`~1.8s`).
3. **`/sync` suppression check:** Navigate to `/sync` and tap manual Sync. Confirm the top `2px` ribbon runs and clears cleanly, the `Settings` tab dot pulses on completion, and the ambient bottom-safe toast pill does **not** duplicate the in-page sync status banner.
4. **Strategy Ledger `Fetch CMPs`:** Open Strategy Ledger and tap `Fetch CMPs`. Confirm the top `2px` ribbon sweeps during the quote request and settles with `"Updated N CMPs"` (or `"Updated 1 CMP"`).
5. **Offline / unreachable timeout:** Toggle Airplane Mode or point sync to an unreachable URL, then trigger `Sync` or `Fetch CMPs`. Confirm the `2px` ribbon clears cleanly via `finally` (never stuck on screen) and offline error feedback surfaces.
6. **Reduced motion check:** Enable OS reduced motion and reload; verify skeletons show a calm static tint, the ribbon stays static emerald, and the toast fades smoothly without sliding.

## 5. Trade-offs & Notes
- `syncWithServer` emits `count = (data.stats?.pushed_total ?? 0) + (data.stats?.pulled_total ?? 0)`, matching the existing `/api/sync` contract without altering backend responses.
- When `pendingCount > 0` and `settingsPulse` is simultaneously active on the mobile `Settings` tab, the emerald completion dot briefly takes priority for `~1.8s` before yielding back to the amber pending dot so the two dots never overlap.
- Pre-existing `git diff` confirms zero changes outside this task's scope.
