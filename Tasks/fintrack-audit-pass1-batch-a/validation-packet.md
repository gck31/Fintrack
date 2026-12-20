# Validation Packet: fintrack-audit-pass1-batch-a

## What Changed (Exact `file:line` Diffs)

### A-01 — Overlay Stacking (Bottom Sheets Above Mobile Bottom Nav)
- **`frontend/src/components/AppShell.tsx:380`** — Removed `z-10` from the main content wrapper (`relative z-10 flex-1 ...` → `relative flex-1 ...`) so child `fixed inset-0 z-50` sheets participate in the shell stacking context and paint above the sibling `z-30` mobile bottom `<nav>` (with the nav blocked behind the scrim).
- **`frontend/src/components/AppShell.tsx:254`** — Added `isolate` to `.fintrack-shell` (`relative isolate flex ...`) so the shell establishes a stacking context at level `0` (still below `document.body`-portaled `z-[70]` modals).
- **`frontend/src/components/CelestialBackdrop.tsx:131` (Light theme) & `CelestialBackdrop.tsx:209` (Dark theme)** — Changed `z-0` → `-z-10` on both fixed backdrop roots.
  - *Why this companion fix was necessary:* Under CSS 2.1 Appendix E painting order, a `position: fixed; z-index: 0` element paints *above* non-positioned in-flow `<main>` content (step 6 vs. step 3). Pairing `isolate` on `.fintrack-shell` with `-z-10` on `CelestialBackdrop` guarantees the backdrop paints behind `<main>` in both Dark and Light themes without needing `z-10` on the content wrapper.

### A-02 — Android JSON Backup Crash & Native Export Bridge
- **Plugin Check (`frontend/package.json`):** `@capacitor/filesystem` and `@capacitor/share` are **not installed** (only `@capacitor/android`, `@capacitor/app`, and `@capacitor/core`). Per scope, we implemented a lightweight `@JavascriptInterface` bridge (`FinTrackBackup`) reusing the existing `FileProvider` `<cache-path>` entry in `frontend/android/app/src/main/res/xml/file_paths.xml` instead of adding plugin dependencies.
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:101-107`** — Registered `webView.addJavascriptInterface(new BackupJsBridge(), "FinTrackBackup")` and added a case-insensitive scheme guard at the top of `webView.setDownloadListener(...)`: non-`http://`/`https://` URLs (including `blob:` and `data:`) show a short Toast and `return;` before constructing `DownloadManager.Request`.
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:122-128`** — Wrapped `new DownloadManager.Request(Uri.parse(url))` in `try { ... } catch (IllegalArgumentException e)` with a Toast and early `return`.
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:154-204`** — Added `BackupJsBridge.saveAndShareJson(String filename, String jsonContent)`:
  - Sanitizes `filename` to `[A-Za-z0-9._-]`, removes `..`, defaults safely, and enforces `.json` suffix.
  - Writes UTF-8 bytes to `getCacheDir()/<safeName>`.
  - Dispatches `Intent.ACTION_SEND` (`application/json`) via `FileProvider.getUriForFile(..., getPackageName() + ".fileprovider", outFile)` with `Intent.FLAG_GRANT_READ_URI_PERMISSION` inside `Intent.createChooser(...)` on the UI thread.
- **`frontend/src/components/SyncExportView.tsx:4,788-849`** — Imported `Capacitor` from `@capacitor/core`. In `handleExportJsonSnapshot()`, when `Capacitor.isNativePlatform()` is `true`:
  1. Calls `window.FinTrackBackup.saveAndShareJson(filename, jsonText)` (native Android share sheet).
  2. Falls back to Web Share API `navigator.share({ files: [...] })` if supported.
  3. Falls back to `navigator.clipboard.writeText(jsonText)` with clear feedback.
  4. Never triggers `<a href="blob:...">` download on native Capacitor. Handles `AbortError` silently. Web/PWA continues using the existing `Blob` + `<a download>` flow.

### B-01 — Shell Lifecycle & Back-Button Listener Leak
- **`frontend/src/components/AppShell.tsx:110-121`** — Added `triggerSyncRef` (kept updated with `triggerSync` via a dedicated effect) and moved `shatterTimerRef` cleanup into its own unmount-only `useEffect` so sync toggles never clear an active glass-shatter timer.
- **`frontend/src/components/AppShell.tsx:147,190`** — Replaced `triggerSync(true)` in `handleOnline` with `void triggerSyncRef.current(true)` and changed the mount effect dependency array from `[refreshMeta, triggerSync]` to `[refreshMeta]`.
- **`frontend/src/components/AppShell.tsx:157,172-176,181`** — Added `let disposed = false;` around `CapacitorApp.addListener("backButton", ...)`; any handle resolving after unmount is immediately cleaned up (`if (disposed) void handle.remove()`).

### B-02 — Global Reduced Motion
- **`frontend/src/components/AppShell.tsx:8,253,511`** — Imported `MotionConfig` from `framer-motion` and wrapped the shell in `<MotionConfig reducedMotion="user">`.
- **`frontend/src/app/globals.css:323-330`** — Added global catch-all inside `@media (prefers-reduced-motion: reduce)` forcing `animation-duration: 0.01ms !important`, `animation-iteration-count: 1 !important`, `transition-duration: 0.01ms !important`, and `scroll-behavior: auto !important` on `*, *::before, *::after`.

### Cache & Hygiene
- **`frontend/public/sw.js:1`** — Bumped `CACHE_NAME` from `"fintrack-pwa-v53"` to `"fintrack-pwa-v54"`.
- **UTF-8 Mojibake Check:** `0` hits across all 6 modified files.

## Verification Results

| Check | Command | Result |
|---|---|---|
| UTF-8 mojibake scan | Python UTF-8 scan over all 6 modified files | **PASS** (`TOTAL_MOJIBAKE_HITS: 0`) |
| TypeScript check | `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit 0, 0 errors, 1m2s) |
| Web production build | `npm run build` (in `frontend/`) | **PASS** (exit 0, 9/9 static pages generated) |
| Capacitor static build | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`) | **PASS** (exit 0, 9/9 static pages generated) |
| Capacitor Android sync | `npx cap sync android` (in `frontend/`) | **PASS** (exit 0, synced in 0.573s, `@capacitor/app@9.0.2`) |
| Android Java compile | `.\gradlew.bat :app:compileDebugJavaWithJavac --console=plain` (in `frontend/android/`) | **PASS** (`BUILD SUCCESSFUL in 32s`) |

## Manual Test Checklist (360px Mobile Web + Android APK)
1. **A-01 (Sheet CTA Clearance & Scrim):** At 360px width (both Dark and Light themes), confirm `CelestialBackdrop` stays strictly behind page cards/text. Open a bottom-anchored `z-50` sheet (e.g., Add Card / Add Wallet / Reorder / Customize ★) and verify:
   - The sheet and scrim paint above the bottom navigation bar.
   - The final CTA button is fully visible and tappable.
   - Tapping the bottom nav region hits the scrim rather than switching tabs.
2. **A-02 (Android JSON Backup Export):** Install a rebuilt APK, go to **Sync & Settings → Backups**, and tap **Export JSON Snapshot**. Verify the app does not crash and opens Android's native share sheet with `fintrack_snapshot_v*.json` (save to Files / Drive / Share and confirm valid UTF-8 JSON).
3. **A-02 (Web Download Parity):** On desktop/mobile web PWA, tap **Export JSON Snapshot** and verify the standard browser `.json` file download still works.
4. **B-01 (Offline Sync Toggles + Single Back Press):** Turn off Wi-Fi/data in the Android APK, tap **Sync** 5 times rapidly, open one overlay/sheet, and press the hardware Back button **once**. Verify only that top overlay closes (does not exit the app or pop multiple layers) and theme/SW are not re-initialized.
5. **B-02 (Reduced Motion Toggle):** Enable OS **Remove animations** / `prefers-reduced-motion: reduce`, switch mobile bottom tabs (`layoutId="mobile-tab-pill"`), and trigger Sync (`animate-spin`). Verify spring animations and CSS spin/drift animations are suppressed/instant.
6. **PWA Cache v54 Check:** After deploying web assets, verify DevTools → Application → Cache Storage shows `fintrack-pwa-v54` replacing `v53`.

## Trade-offs / Notes for Audit
- **Native JSON export path:** Used `@JavascriptInterface` (`FinTrackBackup`) + existing `FileProvider` `<cache-path>` rather than installing `@capacitor/filesystem` + `@capacitor/share`, keeping APK dependencies minimal and avoiding plugin version churn with Capacitor 9.
- **`CelestialBackdrop` `-z-10` + `isolate`:** Added beyond the literal one-line `AppShell.tsx` snippet because dropping `z-10` alone would cause `fixed z-0` `CelestialBackdrop` to paint *over* non-positioned `<main>` content under CSS 2.1 stacking rules.
- **Gradle warning:** Existing Gradle output notes deprecated Gradle features for Gradle 10 (pre-existing, unrelated to Batch A).
- **Out of scope (deferred to later batches):** Portaling the Pass-2 `z-50` sheets to `document.body` at `z-[70]`, B-03/B-04 IME keyboard clearance, C-01–C-14 SW/contrast/theme items, and D-01–D-07 polish items.
