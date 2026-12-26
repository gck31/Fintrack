# Validation Packet — Batch 1: Core Chrome, Home Calm-Down & Settings (`artha-focus-batch-1-chrome-home-settings`)

**Baseline:** `fintrack-pwa-v72` · Dexie `v10` (`storesV10`) · `FINTRACK_CLIENT_VERSION = "2.0.0"`  
**Delivered SW:** `fintrack-pwa-v73` / `fintrack-pwa-v73-runtime` (`fintrack-mascot-v1` untouched)  
**Schema / Backend Changes:** None (zero backend, SQLite, or Dexie `v10` schema changes; all `localStorage` keys preserved).

---

## 1. What Changed

### Monolith Line-Count & Byte Reductions
| File | Before | After | Reduction |
|---|---:|---:|---:|
| `frontend/src/components/HomeCommandCenter.tsx` | 2,686 lines (113,544 B) | 1,384 lines (49,129 B) | **-1,302 lines (-48.5%)** / **-56.7% bytes** |
| `frontend/src/components/SyncExportView.tsx` | 2,427 lines (107,079 B) | 986 lines (36,786 B) | **-1,441 lines (-59.4%)** / **-65.6% bytes** |

### Core Chrome, Companion, Renderer & Styles
- **`frontend/src/components/AppShell.tsx`** (`783` → `927` lines)
  - Unified the two overlapping bottom toast stacks (`z-[65]` centered ambient toast + `z-40` right-aligned shell toast) into one centered bottom-safe `z-[65]` notification region (`role="region" aria-label="Notifications"`, preserving `data-ambient-toast="true"`, `role="status"`, `aria-live="polite"`, and all teardown timers).
  - Converted the mobile header streak pill into an interactive `min-h-[40px]` button (`aria-expanded`, `aria-haspopup="dialog"`) opening a portaled `.liquid-glass` popover showing consecutive months, current Core spend vs cap, and target status, registered with `useBackLayer(..., "mobile-streak-popover", 35)`.
  - Bumped desktop sidebar theme toggle from `h-9 w-9` to `min-h-[40px] min-w-[40px]`.
- **`frontend/src/components/ArthaMascot.tsx`** (`802` → `814` lines)
  - Raised `ArthaThoughtCard` action pill from `min-h-[32px]` to `min-h-[40px]`.
  - Isolated action pill tap handling from `onPoke` by attaching `onPoke` strictly to the sibling text area (`role="button" tabIndex={0}` with Enter/Space parity), leaving the action `<button>` outside the `onPoke` container.
  - Gated the `menu` mode mood pill strictly to `mood === "alert" || mood === "urgent" || mood === "thinking"`.
- **`frontend/src/components/AiBriefingRenderer.tsx`** (`487` → `507` lines)
  - Capped expanded `Thought Process` to `max-h-48 overflow-y-auto overscroll-contain`.
  - Added `.ai-briefing-table-scroll` right-edge horizontal scroll fade cue on wide `data-scroll-x="true"` tables.
  - Added `inTable` rendering flag so signed P&L percentages inside table cells render as clean colored `font-mono font-semibold tabular-nums` text (`.ai-briefing-table-pnl-pos` / `.ai-briefing-table-pnl-neg`) instead of bordered badges.
- **`frontend/src/app/globals.css`** (`+72` lines)
  - Added `.ai-briefing-table-pnl-pos` / `.ai-briefing-table-pnl-neg` Dark + Light parity colors.
  - Added `@property --ai-table-fade-start` / `--ai-table-fade-end` + `.ai-briefing-table-scroll` scroll-driven mask fade with `@supports not (animation-timeline: scroll())` inset shadow fallback for Light/Dark.
  - Added `input[type="search"]::-webkit-search-cancel-button` / `::-webkit-search-decoration` reset (`appearance: none; display: none;`).

### Home Decomposition (`frontend/src/components/home/`)
- Eliminated the stacked double header (`Good morning` / `Artha Companion` / duplicate `Wi-Fi Ready · All synced` line) and duplicate `Sync Now` button on Home.
- Above the fold at `360px` (`CRED Editorial Vertical Canvas`): **1)** Artha Companion + 1 live status/action cue (`ArthaSanctuaryBackdrop` + `ArthaRoamStage`) and **2)** 1 calm primary focus block (compact Quick Search pill + 2-button action row: `Favorites` / `Ask Artha AI`).
- Below the fold: `Live Snapshot` (`HomeStatusStrip`), breathing `Pinned Favorites` list, and `Quick Actions` (`HomeQuickActionsDock`: `Log EOD Trade`, `+ Daily Spend`, `Monthly Expenses`).
- Migrated `HomeCommandCenter.tsx` from raw `fintrack:android-back` / `Escape` listeners to `useBackLayer` (`home-stage:${stageMode}` priority `10`, `home-transcript` priority `15`).
- Migrated `QuickSearchSheet` from raw `createPortal` to portaled `<BottomSheet>` (`z-[70]`) with `useBackLayer` priority `28`, `type="search"`, and custom clear button.
- New modules created:
  - `homeConstants.ts` (207 lines)
  - `ArthaSanctuaryBackdrop.tsx` (124 lines)
  - `ArthaRoamStage.tsx` (150 lines)
  - `ArthaOrbitMenuStage.tsx` (447 lines)
  - `ArthaPresenterPanel.tsx` (513 lines)
  - `HomeStatusStrip.tsx` (147 lines)
  - `HomeQuickActionsDock.tsx` (43 lines)
  - `QuickSearchSheet.tsx` (114 lines)
  - `CustomizeFavoritesSheet.tsx` (96 lines)

### Settings (`/sync`) Decomposition (`frontend/src/components/sync/`)
- Put **Sync Status (Pending Edits + Last Sync) + primary `Sync Now` CTA + Sync Mode** above the fold on the `Sync` tab.
- Collapsed Server URL, `Use Detected LAN URL`, `Scan Wi-Fi Server`, `Test`, `Open`, QR pairing, Sync Access Key, and Full Reconcile into an expandable **`Connection Setup`** drawer.
- Removed double guidance chrome (`SectionGuide` + per-panel `VisualStepsDrawer`): one calm `GuideToggleButton compact` in the header toggles the active mode's `<VisualStepsDrawer showTrigger={false} />`.
- Promoted **`Confirm Force Sync`** (`SyncModePanel.tsx`) and **`Backup Pre-Check`** (`BackupsRestorePanel.tsx`) to portaled `<BottomSheet>` confirmations registered with `useBackLayer` (priority `28`).
- Normalized all sub-40px controls & inputs across Settings (`VisualStepsDrawer` toggle, `Use Detected LAN URL`, QR `Copy`, Sync Key reveal & `Save Key`, OpenRouter reveal, URL/IP/key inputs) to `min-h-[40px]` (`min-w-[40px]` for icon buttons).
- Updated portable JSON snapshot heading dynamically to `Schema v${BACKUP_SCHEMA_VERSION}` (`v10`).
- Migrated collapsible panel unwinding from raw `fintrack:android-back` / `Escape` listeners to `useBackLayer`.
- New modules created:
  - `syncConfig.ts` (177 lines)
  - `VisualStepsDrawer.tsx` (96 lines)
  - `SyncModePanel.tsx` (794 lines)
  - `AiAdvisorSettingsPanel.tsx` (324 lines)
  - `MascotPersonaPanel.tsx` (79 lines)
  - `AppUpdatesPanel.tsx` (114 lines)
  - `BackupsRestorePanel.tsx` (277 lines)

### Service Worker, Rules & Tests
- `frontend/public/sw.js`: bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v73"` / `"fintrack-pwa-v73-runtime"` (preserving `"fintrack-mascot-v1"`).
- Synced `fintrack-pwa-v73` baseline byte-identically across `.agent/rules/fintrack-ux-ideology.md` ↔ `.cursor/rules/fintrack-ux-ideology.mdc` and `.agent/skills/fintrack-ui-ux-audit/SKILL.md` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md`.
- Updated `frontend/tests/arthaCompanionCraft.test.mjs`, `frontend/tests/shellHydrationSyncPolish.test.mjs`, and `frontend/tests/subscriptions.test.mjs` for decomposed imports, `min-h-[40px]` isolated action pill, `useBackLayer`, unified `z-[65]` toast queue, removed duplicate `Sync Now` on Home, and SW `>= v73` / `>= v72`.
- Added missing `./subscriptions` stub in `frontend/scripts/verify-pass3-batch1.mjs` so the pre-existing helper verifier runs cleanly alongside Dexie v10 `aiContextBuilder.ts`.
- Fixed TypeScript type import in `AiAdvisorSettingsPanel.tsx` (`AiAdvisorConfig` → `OpenRouterConfig`).

---

## 2. Verification Results

| Check | Result |
|---|---|
| `node --check frontend/public/sw.js` | **PASS** (exit 0) |
| `node --test tests/subscriptions.test.mjs tests/bottomSheetDrag.test.mjs tests/shellHydrationSyncPolish.test.mjs tests/arthaCompanionCraft.test.mjs` | **PASS** — 23/23 tests passing, 0 failed |
| `node frontend/scripts/verify-pass3-batch1.mjs` | **PASS** — `PASS3_BATCH1_UNIT_CHECKS_OK` |
| `npx tsc --noEmit` | **PASS** (exit 0, 0 errors) |
| `npm run build` | **PASS** — Next.js 16.5.1 production build, 9/9 static routes generated |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** — static export generated cleanly |
| `npx cap sync android` | **PASS** — `Sync finished in 0.362s` (`@capacitor/app@9.0.2`) |
| Sub-40px static audit (`AppShell.tsx`, `ArthaMascot.tsx`, `SyncExportView.tsx`, `components/sync/*`) | **PASS** — 0 hits |
| UTF-8 mojibake scan (all modified + new Batch 1 files) | **PASS** — `MOJIBAKE_HITS=0` |
| `.agent/` ↔ `.cursor/` SHA-256 parity | **PASS** — `fintrack-ux-ideology` (`1EFFE595...B14D`) & `fintrack-ui-ux-audit` (`F10546C2...A005`) both exact matches |

---

## 3. Manual Test Checklist (`360px` Mobile + Dark/Light Theme Parity)

1. **`AppShell` Header, Streak Popover & Toast Queue (`360px` Dark & Light):**
   - Confirm mobile header shows Brand, Streak button, Theme toggle, and Sync/Status pill cleanly on one row with zero wrapping or clipping.
   - Tap the Streak pill → verify popover opens with consecutive months, current Core spend vs cap, and `Expenses →` link; tap outside or press Android back/Escape to dismiss.
   - Trigger a manual sync on `/tools` or `/expenses` while offline/online and confirm toasts appear in one centered `z-[65]` stack above the bottom nav (never overlapping).
2. **`Home` Above-the-Fold Calm-Down & `QuickSearchSheet` (`360px`):**
   - Above the fold shows only Artha Companion + Thought Card and the calm Search pill + `Favorites` / `Ask Artha AI` row (no duplicate header or duplicate `Sync Now`).
   - Scroll down to verify `Live Snapshot`, `Pinned Favorites` (when starred), and `Quick Actions` breathe comfortably.
   - Tap `Search` → verify portaled `<BottomSheet>` opens with a single custom clear `X` button when typing (no double native cancel icon), pulls down to dismiss, and unwinds via Android back/Escape.
3. **`ArthaMascot` & `Ask Artha AI` Presenter (`360px` Dark & Light):**
   - Tap the Thought Card text area → verify witty line cycles without navigating; tap the right-hand action pill (`min-h-[40px]`) → verify direct navigation with no poke conflict.
   - Open `Favorites` orbit menu in calm/bullish state → verify the mood pill stays hidden; trigger thinking/alert/urgent → verify mood pill appears.
   - Open `Ask Artha AI`, view a reply with `Thought Process` and a wide Markdown table → verify thoughts cap at `max-h-48` scrollable, wide tables show the right-edge fade cue, and P&L % cells render as clean colored text without boxed borders. Press Android back once from Transcript → closes Transcript; again → returns to Patrol (`roam`).
4. **`Settings (/sync)` Above-the-Fold `Sync Now` & `<BottomSheet>` Confirmations:**
   - Open `/sync` → confirm Pending Edits, Last Sync, `Sync Now`, and Sync Mode appear immediately above the fold, and only one guide icon button sits in the header.
   - Expand `Connection Setup` → verify Server URL, QR Code, Sync Key, and Full Reconcile controls are all comfortably `>= 40px` tall in Dark & Light modes and unwind cleanly via back button.
   - Select `Pull Laptop → Phone` or `Push Phone → Laptop` and tap the action button → verify confirmation opens in a portaled `<BottomSheet>`.
   - On `Backups`, pick a `.json` file → verify `Backup Pre-Check` opens in a portaled `<BottomSheet>` and `Schema v10` displays accurately.
5. **Android Hardware Back-Button Flow:**
   - Confirm nested back unwinding works cleanly across `QuickSearchSheet`, `CustomizeFavoritesSheet`, `Ask Artha AI` (`transcript` → `presenter` → `roam`), `mobile-streak-popover`, `Confirm Force Sync`, `Backup Pre-Check`, and `Connection Setup` drawers.

---

## 4. Trade-offs / Open Notes for Batch 2 & 3
- `HomeCommandCenter.tsx` (1,384 lines) and `SyncExportView.tsx` (986 lines) keep their data/effect orchestration co-located in the parent container while moving all visual panels, stages, and sheets into `components/home/` and `components/sync/`. Moving state into custom hooks (`useHomeSnapshot` / `useSyncSettings`) is optional later if either orchestrator grows past ~1,500 lines.
- `verify-pass3-batch1.mjs` had a pre-existing missing stub for `./subscriptions` after Dexie v10 commit `1f9cd49`; adding the stub kept our markdown/log/currency verifier green.
- Mobile header retains compact Brand + interactive Streak pill + Theme toggle + Sync/Status pill (all `>= 40px`, single `56px` row, fits comfortably inside `360px` with zero non-interactive `title`-only pills).
