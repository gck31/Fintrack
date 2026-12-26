# Batch 1 Plan — Core Chrome, Home Calm-Down & Settings (`artha-focus-batch-1-chrome-home-settings`)

**Baseline:** `fintrack-pwa-v72` · Dexie `v10` (`storesV10`) · `FINTRACK_CLIENT_VERSION = "2.0.0"`  
**Target SW:** `fintrack-pwa-v73` (`fintrack-pwa-v73-runtime`, preserving `fintrack-mascot-v1`)  
**Schema / Backend Changes:** None (zero SQLite, backend API, or Dexie `v10` schema changes; all `localStorage` keys preserved).

## Files to Modify / Create

### 1. Core Chrome, Companion & Renderer
- `frontend/src/components/AppShell.tsx`
  - Merge the two bottom toast stacks into one unified `z-[65]` toast queue (bottom-safe above the 5-tab bar, preserving `data-ambient-toast="true"`, `role="status"`, `aria-live="polite"`, and all timers).
  - Mobile header (`56px`): Brand + Theme toggle (`min-h-[40px] min-w-[40px]`) + interactive Budget Streak tap pill button (`aria-expanded`, opening a portaled `useBackLayer` popover with streak months, Core spend vs cap, and status — zero non-interactive `title`-only pill) + Sync/Status pill.
  - Bump desktop sidebar theme toggle from `h-9 w-9` to `min-h-[40px] min-w-[40px]`.
- `frontend/src/components/ArthaMascot.tsx`
  - Raise `ArthaThoughtCard` action pill from `min-h-[32px]` to `min-h-[40px]`.
  - Isolate action pill click handling from `onPoke` (card text area triggers `onPoke`; sibling action `<button>` handles navigation without overlapping click targets).
  - Render `menu` mode mood pill only for `alert`, `urgent`, or `thinking`.
- `frontend/src/components/AiBriefingRenderer.tsx`
  - Cap expanded `Thought Process` to `max-h-48 overflow-y-auto`.
  - Add right-edge horizontal scroll fade cue on wide tables (`.ai-briefing-table-scroll` in `globals.css` with scroll-driven mask + fallback).
  - Replace bordered P&L badge pills inside `11px` table cells with clean colored `tabular-nums` text (keeping subtle pills in prose/callouts).
- `frontend/src/app/globals.css`
  - Add `.ai-briefing-table-scroll` horizontal fade cue (`@property` + scroll-driven mask + Light/Dark parity fallback).
  - Add `.ai-briefing-table-pnl-pos` / `.ai-briefing-table-pnl-neg` clean text Light-mode overrides.
  - Add `input[type="search"]` native cancel/decoration reset (`appearance: none`) for custom clear button in `QuickSearchSheet`.

### 2. Home Command Center Decomposition (`frontend/src/components/home/`)
- `frontend/src/components/home/homeConstants.ts` — helpers, types (`SearchHit`), `SUGGESTED_AI_PROMPTS`, `PATROL_WAYPOINTS`, `SANCTUARY_MOTES`, `useIsSmViewport`, `triggerHaptic`, `getGreeting`, `getHorizonTheme`, `getTodayStrings`.
- `frontend/src/components/home/ArthaSanctuaryBackdrop.tsx` — persona hearth glow, mood halo, drifting motes, horizon SVG hills.
- `frontend/src/components/home/ArthaRoamStage.tsx` — stage-anchored Thought Card, patrolling Artha mascot, and calm 2-button primary action row (`Favorites` + `Ask Artha AI`).
- `frontend/src/components/home/ArthaOrbitMenuStage.tsx` — radial orbit ring (`sm+`), compact 2×2 mobile pods, empty state, and `Ask Artha AI` CTA.
- `frontend/src/components/home/ArthaPresenterPanel.tsx` — focused full-viewport Ask Artha sub-screen with transcript drawer, briefing card, prompt chips, and input bar.
- `frontend/src/components/home/HomeStatusStrip.tsx` — live telemetry cards with matched-geometry `SkeletonBlock`s and `OdometerNumber`.
- `frontend/src/components/home/HomeQuickActionsDock.tsx` — `Log EOD Trade`, `+ Daily Spend`, `Monthly Expenses` (duplicate `Sync Now` removed; lives in `AppShell` + `/sync`).
- `frontend/src/components/home/QuickSearchSheet.tsx` — portaled `<BottomSheet>` (`z-[70]`) registered with `useBackLayer`, `type="search"`, custom clear button.
- `frontend/src/components/home/CustomizeFavoritesSheet.tsx` — portaled `<BottomSheet>` (`z-[70]`) registered with `useBackLayer`.
- `frontend/src/components/HomeCommandCenter.tsx` — slim orchestrator enforcing **<= 2 focal groups above the fold at `360px`**: (1) Artha Companion + 1 live status/action cue, (2) 1 calm primary focus block (compact Quick Search pill + 2-button action row). Pinned Favorites strip, `HomeStatusStrip`, and `HomeQuickActionsDock` sit cleanly below the fold. Migrates raw `fintrack:android-back` / `Escape` handling to `useBackLayer` (`stage:${stageMode}`, `home-transcript`, `quick-search`, `customize-favorites`).

### 3. Settings (`/sync`) Decomposition (`frontend/src/components/sync/`)
- `frontend/src/components/sync/syncConfig.ts` — types, `MODE_TABS`, `MODE_ORDER`, `VISUAL_STEPS_BY_MODE`, `AppVersionInfo`, `QrPayload`, helpers.
- `frontend/src/components/sync/VisualStepsDrawer.tsx` — reusable visual steps strip (toggle `min-h-[40px]`).
- `frontend/src/components/sync/SyncModePanel.tsx` — puts **Sync Status + Sync Mode + primary `Sync Now` CTA above the fold**; collapses Server URL / QR / Sync Key / Full Reconcile into a calm expandable `Connection Setup` panel; promotes `Confirm Force Sync` to portaled `<BottomSheet>` (`useBackLayer`); normalizes all buttons/inputs to `min-h-[40px]` (`min-w-[40px]` for icon buttons).
- `frontend/src/components/sync/AiAdvisorSettingsPanel.tsx` — OpenRouter API key (reveal `min-h-[40px] min-w-[40px]`, inputs `min-h-[40px]`), model picker, persona, context toggle, test connection.
- `frontend/src/components/sync/MascotPersonaPanel.tsx` — Solo Him / Solo Her / Couple switcher + native Android launcher icon sync.
- `frontend/src/components/sync/AppUpdatesPanel.tsx` — running client vs server APK version & download link.
- `frontend/src/components/sync/BackupsRestorePanel.tsx` — dynamic `Schema v${BACKUP_SCHEMA_VERSION}` JSON export/import + CSV exports; promotes `Backup Pre-Check` to portaled `<BottomSheet>` (`useBackLayer`).
- `frontend/src/components/SyncExportView.tsx` — slim orchestrator with **single** calm guide trigger (`GuideToggleButton compact` in header toggling active mode's `<VisualStepsDrawer>` body right below header, eliminating double guidance chrome) and `useBackLayer` replacing raw `fintrack:android-back` listeners.

### 4. SW, Rules & Regression Guards
- `frontend/public/sw.js` — bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `fintrack-pwa-v73` / `fintrack-pwa-v73-runtime` (keep `fintrack-mascot-v1`).
- Sync `.agent/` ↔ `.cursor/` `fintrack-pwa-v73` baseline references byte-identically.
- Update `frontend/tests/arthaCompanionCraft.test.mjs` and `frontend/tests/shellHydrationSyncPolish.test.mjs` for modular file paths, `min-h-[40px]`, `useBackLayer`, unified toast queue, and `fintrack-pwa-v73`.

## Edge Cases & Compatibility
- Preserves all `localStorage` keys (`fintrack_favorites_v1`, mascot persona/icon state, OpenRouter settings, LAN URL, sync key, theme).
- Preserves `CapacitorHttp` / `nativeAwareFetch` LAN sync calls, `navigator.vibrate?.(10)`, `tabular-nums`, `prefers-reduced-motion`, and Dark + Light theme parity.
- Mobile bottom nav clearance (`pb-[calc(5rem+env(safe-area-inset-bottom))]`), `<BottomSheet>` portal stacking (`z-[70]`), unified toast queue (`z-[65]`).
