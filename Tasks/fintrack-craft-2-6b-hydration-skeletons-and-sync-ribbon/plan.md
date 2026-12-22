# Plan: fintrack-craft-2-6b-hydration-skeletons-and-sync-ribbon

## Scope & Files
- **New** `frontend/src/components/FinTrackSkeleton.tsx`: Export `<SkeletonBlock className="..." />` (`aria-hidden="true"`, `.skeleton-shimmer`).
- **Edit** `frontend/src/app/globals.css`: Add GPU-only `.skeleton-shimmer` (single `@keyframes skeleton-shimmer` under `@media (prefers-reduced-motion: no-preference)`, Dark + `html.light` parity) and `.ambient-ribbon-bar` (single `@keyframes ambient-ribbon-sweep` under `@media (prefers-reduced-motion: no-preference)`, static emerald tint fallback for reduced motion).
- **Edit** `frontend/src/lib/sync.ts`: Export `AMBIENT_ACTIVITY_EVENT`, `AmbientActivityDetail`, and `emitAmbientActivity()`. Emit `start` / `done` / `error` around `syncWithServer(fullSync, options?: { manual?: boolean })` strictly in `try/finally` with `count = pushed_total + pulled_total`.
- **Edit** `frontend/src/components/tools/StrategyLedgerTool.tsx`: Emit `cmp-refresh` ambient activity in `handleFetchCmps` inside `try/finally`; replace initial `"Loading Strategy Ledger..."` spinner with matched-geometry hero KPI skeleton.
- **Edit** `frontend/src/components/AppShell.tsx`: Subscribe to `fintrack:ambient-activity` with ref-counted `activeOpsCount`; render passive `2px` top emerald hairline ribbon (`data-ambient-ribbon="true"`), `Settings` nav icon pulse dot (`data-settings-sync-pulse="true"`, ~`1.8s`), and bottom-safe auto-dismissing (`2.8s`) toast pill (`data-ambient-toast="true"`, suppressed on `/sync` and on silent `0`-edit ticks); pass `{ manual: !silent }` to `syncWithServer` and avoid duplicate success toast.
- **Edit** `frontend/src/components/HomeCommandCenter.tsx`: Replace bare `loading` state in the 3 compact status-strip telemetry cards with matched-geometry `<SkeletonBlock>` placeholders; pass `{ manual: true }` to `syncWithServer` in `handleHomeSync` and avoid duplicate success toast.
- **Edit** `frontend/src/components/SyncExportView.tsx`: Pass `{ manual: true }` to `syncWithServer` in `handleManualSync`.
- **Edit** `frontend/src/components/DashboardView.tsx`: Replace Monthly Progress hero KPI values and `"Loading local ledger..."` blocks (mobile & desktop) with matched-geometry `<SkeletonBlock>` placeholders while `loading`.
- **Edit** `frontend/src/components/CardsVaultView.tsx`: Replace Wallet hero KPI readouts and initial vault card block (mobile & desktop) with matched-geometry `<SkeletonBlock>` placeholders while `!vaultLoaded`.
- **New** `frontend/tests/shellHydrationSyncPolish.test.mjs`: Source-level regression assertions for skeletons, CSS keyframes/parity, `try/finally` event emission, `AppShell` ribbon/pulse/toast/suppression, and `sw.js >= v71`.
- **Edit** `frontend/public/sw.js`: Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `fintrack-pwa-v71` / `fintrack-pwa-v71-runtime`, keeping `fintrack-mascot-v1` untouched.
- **New** `Tasks/fintrack-craft-2-6b-hydration-skeletons-and-sync-ribbon/validation-packet.md`.

## Constraints & Safety
- Zero backend, SQLite, Dexie schema, `/api/sync`, `/api/bootstrap`, navigation, hop-count (`<= 3`), or `backStack.ts` changes.
- Zero blocking overlays (`pointer-events-none` on ribbon and ambient toast).
- All timers cleared on unmount; `try/finally` guarantees ribbon clears even on offline/timeout/error.
- Respects `prefers-reduced-motion` across shimmer, ribbon, pulse, and toast transitions.
