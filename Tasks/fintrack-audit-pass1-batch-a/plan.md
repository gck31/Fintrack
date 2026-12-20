# Plan: fintrack-audit-pass1-batch-a

## Objective
Resolve the 4 P0/P1 shell and Android defects from Pass 1 of the FinTrack audit without changing any existing `<= 3`-hop user journeys, bottom-bar-only tab switching, or offline Dexie/SQLite sync behavior.

## Exact Files to Modify
1. `frontend/src/components/AppShell.tsx`
   - **A-01 (Overlay Stacking):** Drop `z-10` from the main content wrapper (`relative flex-1 min-w-0 max-w-full md:pl-64 flex flex-col min-h-screen`) so non-portaled `z-50` child sheets are no longer trapped behind the `z-30` mobile bottom `<nav>`. Add `isolate` to the root `.fintrack-shell` container so `CelestialBackdrop` (`-z-10`) remains behind normal-flow `<main>` content while keeping `.fintrack-shell` at stacking level `0` (below `document.body` `z-[70]` portaled modals).
   - **B-01 (Shell Lifecycle & Back-Button Leak):** Store `triggerSync` in `triggerSyncRef` synced via a dedicated effect; change the mount effect dependency array from `[refreshMeta, triggerSync]` to `[refreshMeta]`; add `let disposed = false` around `CapacitorApp.addListener("backButton", ...)` so any late-resolving handle is immediately removed; isolate `shatterTimerRef` cleanup in its own unmount-only `useEffect`.
   - **B-02 (Global Reduced Motion):** Import `MotionConfig` from `framer-motion` and wrap the shell JSX in `<MotionConfig reducedMotion="user">`.
2. `frontend/src/components/CelestialBackdrop.tsx`
   - **A-01 Companion Fix:** Change `z-0` to `-z-10` on both Light and Dark backdrop root containers. Under CSS 2.1 painting order, a `position: fixed; z-index: 0` element paints *above* non-positioned in-flow `<main>` content; `-z-10` inside `.fintrack-shell` (`isolation: isolate`) guarantees the backdrop stays strictly behind all page content in both themes while the content wrapper has no `z-10` stacking context.
3. `frontend/src/app/globals.css`
   - **B-02 (Global Reduced Motion):** Add the global catch-all rule (`*, *::before, *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; scroll-behavior: auto !important; }`) inside `@media (prefers-reduced-motion: reduce)`.
4. `frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java`
   - **A-02 (DownloadListener Guard):** Reject `null` and non-`http://`/`https://` URLs (including `blob:` and `data:`, case-insensitive) with a short Toast before constructing `DownloadManager.Request`, and wrap `new DownloadManager.Request(Uri.parse(url))` in `try { ... } catch (IllegalArgumentException e)`.
   - **A-02 (Native JSON Export Bridge):** Because `@capacitor/filesystem` and `@capacitor/share` are not installed in `frontend/package.json`, add a lightweight `@JavascriptInterface` (`FinTrackBackup.saveAndShareJson(filename, jsonContent)`) that sanitizes the filename, writes UTF-8 JSON to `getCacheDir()` (already exposed via `FileProvider` `<cache-path>`), and launches Android's `Intent.ACTION_SEND` chooser with `FLAG_GRANT_READ_URI_PERMISSION`.
5. `frontend/src/components/SyncExportView.tsx`
   - **A-02 (Native Export Path):** Detect `Capacitor.isNativePlatform()` inside `handleExportJsonSnapshot()`. On native Android, invoke `window.FinTrackBackup.saveAndShareJson(filename, jsonText)` (with fallback to Web Share API `navigator.share` file sharing, then clipboard copy) instead of triggering a `<a href="blob:...">` download. Keep the existing `Blob` download path unchanged on web/PWA.
6. `frontend/public/sw.js`
   - Bump `CACHE_NAME` from `"fintrack-pwa-v53"` to `"fintrack-pwa-v54"`.

## Schema / Offline / Edge Cases
- No Dexie/SQLite schema changes or data migrations.
- No new npm dependencies or Capacitor plugins added.
- Existing `<= 3`-hop journeys, bottom-bar-only tab swipe, and `fintrack:android-back` cancelable event contract remain unchanged.
- `FileProvider` authority (`${applicationId}.fileprovider`) and `cache-path` in `file_paths.xml` are already configured with `grantUriPermissions="true"`.

## Verification Plan
- `npx tsc --noEmit` in `frontend/`
- `npm run build` in `frontend/`
- `$env:CAPACITOR_BUILD="1"; npm run build` in `frontend/`
- `npx cap sync android` in `frontend/`
- Compile check for `MainActivity.java` (Gradle check if available in environment)
- UTF-8 mojibake scan across all modified files
- Author `Tasks/fintrack-audit-pass1-batch-a/validation-packet.md` with exact `file:line` diffs and manual test checklist.
