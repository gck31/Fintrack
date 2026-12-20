# Validation Packet: fintrack-audit-pass1-batch-b

## What Changed (Exact `file:line` Diffs)

### B-03 — Android IME Resize & Safe-Area Inset Handling
- **`frontend/android/app/src/main/AndroidManifest.xml:22`** — Added `android:windowSoftInputMode="adjustResize"` on `.MainActivity` so the IME resizes the WebView/decorView cleanly instead of overlaying inputs/sheets under edge-to-edge (`targetSdkVersion = 36`).

### B-04 — Rotation-Safe Soft-Keyboard Detection & Scroll Clearance
- **`frontend/src/components/AppShell.tsx:69,123-152`** — Added `keyboardOpen` state driven by `window.visualViewport` resize events (paired with `window` resize), tracking `baseW` alongside `baseH`:
  - Resets `baseW`, `baseH`, and `keyboardOpen = false` whenever `window.innerWidth !== baseW` so orientation changes never lock the bottom nav hidden.
  - Grows `baseH` if `vv.height > baseH` (e.g., mobile browser address bar collapse).
  - Sets `keyboardOpen = vv.height < baseH - 140`.
- **`frontend/src/components/AppShell.tsx:492-494`** — Added `transition-transform duration-200` and toggles `translate-y-full pointer-events-none` / `translate-y-0` on the mobile bottom `<nav>` while `keyboardOpen` is true.
- **`frontend/src/app/globals.css:13-15`** — Added `html { scroll-padding-bottom: 6rem; }` so focused inputs scroll clear of the bottom edge/nav.

### C-01 — SW Cache-First Immutable Static Assets & 4s Fetch Timeout
- **`frontend/public/sw.js:3,49-58`** — Added `FETCH_TIMEOUT_MS = 4000` and `fetchWithTimeout()` using `AbortController` so offline/away-from-LAN requests fall back to cache within ~4s instead of hanging.
- **`frontend/public/sw.js:167-184,209-213`** — Added `cacheFirst()` and routed `/_next/static/*` requests cache-first (checking both caches, populating `CACHE_NAME` on miss via `fetchWithTimeout`).

### C-02 — SW Lifecycle Ordering & "Update ready — Reload" Toast
- **`frontend/public/sw.js:149-165`** — Chained `self.skipWaiting()` inside `install`'s `event.waitUntil(precacheAppShell().then(() => self.skipWaiting()))` and chained `self.clients.claim()` inside `activate`'s `event.waitUntil(...)` after deleting obsolete caches.
- **`frontend/src/components/AppShell.tsx:68,175-187,235-237`** — Added `updateReady` state and a `navigator.serviceWorker` `controllerchange` listener that ignores the initial first-install claim (`hadController === false`, flipping it to `true` so subsequent updates in the same session still notify), with proper cleanup on unmount.
- **`frontend/src/components/AppShell.tsx:558-582`** — Rendered a non-blocking `role="status"` **"Update ready — Reload"** toast with a `min-h-[40px]` `Reload` button (`window.location.reload()`), stacked cleanly with the sync toast inside a single fixed container.

### C-03 — SW Key Normalization & Runtime Cache Cap
- **`frontend/public/sw.js:2,4,60-68,186-199`** — Added dedicated `RUNTIME_CACHE_NAME = "fintrack-pwa-v55-runtime"` capped at `MAX_RUNTIME_ENTRIES = 60` via `putWithCap()` (deletes existing key before re-putting, then evicts oldest keys past 60), so runtime browsing never evicts precached core shell/static assets.
- **`frontend/public/sw.js:215-239`** — Normalized navigation cache keys to `url.pathname` (stripping transient query params), RSC keys to `${url.pathname}?__rsc=1` (stripping `_rsc` hashes), and public asset keys to `url.pathname`.

### C-04 — SW Precache Hardening (Mascot Calm Poses, CSS Fonts, Strict Core Routes)
- **`frontend/public/sw.js:1,16-19`** — Bumped `CACHE_NAME` to `"fintrack-pwa-v55"` and added the 3 persona primary `calm` poses to `CORE_ASSETS`:
  - `/mascot/artha-solo_him-tea-ledger.webp`
  - `/mascot/artha-solo_her-tea-ledger.webp`
  - `/mascot/artha-couple-tea-ledger.webp`
  - *Note on filenames:* `artha-<persona>-calm.webp` does not exist in `frontend/public/mascot/`. Per `frontend/src/lib/arthaMascotPools.ts:43-46`, the `calm` mood's primary pose across all 3 personas (`solo_him`, `solo_her`, `couple`) is `tea-ledger` (weight 5–6). All 3 paths were verified present in both `frontend/public/mascot/` and `frontend/out/mascot/`.
- **`frontend/public/sw.js:21-47,112-146`** — Tightened `extractNextStaticUrls()` regex to stop at `\`, added `extractCssAssetUrls()` to parse same-origin `url(...)` references (including `next/font` `.woff2` files) from precached CSS files, and precached those discovered assets.
- **`frontend/public/sw.js:84-110`** — Recorded any failed route in `APP_ROUTES` (`["/", "/cards", "/expenses", "/tools", "/sync"]`) and threw an `Error` to fail `install` rather than silently installing a broken shell.

### C-05 — Shell Breakpoint Alignment (`md:` → `lg:`)
- **`frontend/src/components/AppShell.tsx:311`** — Sidebar: `hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0` → `hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0`.
- **`frontend/src/components/AppShell.tsx:432`** — Content wrapper: `md:pl-64` → `lg:pl-64`.
- **`frontend/src/components/AppShell.tsx:434`** — Mobile header: `md:hidden` → `lg:hidden`.
- **`frontend/src/components/AppShell.tsx:483`** — Main padding: `md:px-8 md:py-7 md:pb-10` → `lg:px-8 lg:py-7 lg:pb-10`.
- **`frontend/src/components/AppShell.tsx:492`** — Mobile bottom nav: `md:hidden` → `lg:hidden`.
- **`frontend/src/components/AppShell.tsx:560`** — Toast container: `md:bottom-6 right-4 md:right-6` → `lg:bottom-6 right-4 lg:right-6`.
- Verified `0` remaining `md:` classes in `AppShell.tsx`.

### C-06 — Safe-Area Bottom Clearance Math
- **`frontend/src/components/AppShell.tsx:483`** — `<main>` `pb-24` → `pb-[calc(5rem+env(safe-area-inset-bottom))]` (with `lg:pb-10`).
- **`frontend/src/components/AppShell.tsx:560`** — Shell toast wrapper `bottom-24` → `bottom-[calc(5.5rem+env(safe-area-inset-bottom))]` (with `lg:bottom-6`).

### C-13 — Tab-Aware Android Hardware Back-Stack
- **`frontend/src/components/AppShell.tsx:113-121`** — Added `pathnameRef` and `routerRef` synced with `usePathname()` / `useRouter()` so the mount-once `backButton` listener never reads stale routes.
- **`frontend/src/components/AppShell.tsx:208-219`** — When no overlay calls `e.preventDefault()` on `fintrack:android-back`, normalizes `pathnameRef.current` (stripping trailing slashes) and routes non-Home paths to `"/"` via `routerRef.current.push("/")`; exits via `CapacitorApp.exitApp()` only when already on `"/"`.

---

## Inspection Findings

### Android Safe-Area Insets (`capacitor.config.ts`, `styles.xml`, `MainActivity.java`, `SystemBars.java`)
- **`frontend/capacitor.config.ts:19-21`** sets `plugins.SystemBars.insetsHandling = "css"`.
- **`frontend/src/app/layout.tsx:39`** sets `viewportFit: "cover"`.
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:90`** calls `EdgeToEdge.enable(this)`.
- **`frontend/android/variables.gradle:4`** sets `targetSdkVersion = 36`, `compileSdkVersion = 37`, `minSdkVersion = 26`.
- **`frontend/android/app/src/main/res/values/styles.xml:12-21`** uses `Theme.AppCompat.DayNight.NoActionBar` (`AppTheme.NoActionBar`) and `Theme.SplashScreen` (`AppTheme.NoActionBarLaunch`) with no `windowOptOutEdgeToEdgeEnforcement` or hardcoded bar color overrides.
- **How Capacitor 9 `SystemBars.java` delivers insets:**
  - On **WebView ≥ 140** with `viewport-fit=cover` detected: `SystemBars.java` sets `decorView` padding to `(0, 0, 0, keyboardVisible ? imeInsets.bottom : 0)` and passes `systemBarsInsets | displayCutout` through to Chromium's native `env(safe-area-inset-*)` (subtracting `imeInsets.bottom` from `bottom` when the keyboard is visible so docked IME doesn't double-count the nav bar). It also injects `--safe-area-inset-{top,right,bottom,left}` CSS variables.
  - On **WebView < 140** (or before `viewport-fit=cover` is confirmed on commit): `SystemBars.java` applies `systemBarsInsets` directly as native `decorView` padding (swapping bottom to `imeInsets.bottom` when the keyboard is open) and zeroes out insets passed to WebView (`env(safe-area-inset-*)` = `0px`) to prevent double padding.
  - **Bottom line:** No extra native inset injection is needed. Adding `android:windowSoftInputMode="adjustResize"` ensures `SystemBars.java`'s `keyboardOverlaysWebView` check (`SOFT_INPUT_ADJUST_NOTHING`) evaluates `false` so IME detection and WebView resizing work cleanly across both WebView < 140 and ≥ 140. Optional future micro-polish: adding `initialViewportFitValueHint: "cover"` under `plugins.SystemBars` in `capacitor.config.ts` prevents any first-frame inset shift on WebView ≥ 140.

### Version Strings (`version.ts`, `build.gradle`, `backend/app/main.py`, `frontend/package.json`)
| File | Field / Line | Value | Status |
|---|---|---|---|
| `frontend/src/lib/version.ts:1` | `FINTRACK_CLIENT_VERSION` | `"2.0.0"` | Aligned |
| `frontend/android/app/build.gradle:16-17` | `versionCode` / `versionName` | `2` / `"2.0.0"` | Aligned |
| `backend/app/main.py:720-721` | `_latest_apk_version()` default | `"2.0.0"` | Aligned |
| `backend/app/main.py:66` | `FastAPI(..., version=...)` | `"1.0.0"` | API metadata (distinct from APK/client version; left untouched) |
| `frontend/package.json:3` | `"version"` | `"1.0.0"` | npm package metadata (left untouched) |

No drift exists in the runtime client/APK version (`"2.0.0"` across `version.ts`, `build.gradle`, and `main.py:_latest_apk_version()`).

---

## Verification Results

| Check | Command | Result |
|---|---|---|
| Remaining `md:` scan | `Select-String -Path "frontend/src/components/AppShell.tsx" -Pattern "\bmd:"` | **PASS** (0 matches) |
| UTF-8 mojibake scan | Python UTF-8 scan over all 4 modified files | **PASS** (`TOTAL_MOJIBAKE_HITS: 0`) |
| SW JS syntax check | `node --check frontend/public/sw.js` | **PASS** (exit 0) |
| TypeScript check | `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit 0, 0 errors) |
| Web production build | `npm run build` (in `frontend/`) | **PASS** (exit 0, 9/9 static pages) |
| Capacitor static build | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`) | **PASS** (exit 0, 9/9 static pages) |
| Capacitor Android sync | `npx cap sync android` (in `frontend/`) | **PASS** (exit 0, synced in 0.227s, `@capacitor/app@9.0.2`) |
| Android Java compile | `.\gradlew.bat :app:compileDebugJavaWithJavac --console=plain` (in `frontend/android/`) | **PASS** (`BUILD SUCCESSFUL in 25s`, 0 errors) |
| Mascot asset check | `Test-Path frontend/out/mascot/artha-{solo_him,solo_her,couple}-tea-ledger.webp` | **PASS** (`True`, `True`, `True`) |

---

## Manual Test Checklist
1. **B-03 & B-04 (Keyboard Hide & Rotation Safety):** On Android APK (and 360px mobile browser), tap a focused input near the bottom of an Expense or Tools form. Verify the soft keyboard resizes the layout cleanly, the bottom nav slides out (`translate-y-full pointer-events-none`), and the focused input remains visible above the keyboard. Rotate landscape → portrait while the keyboard is open, close the keyboard, and verify the bottom nav returns cleanly (never locked hidden).
2. **C-06 (3-Button Android Nav Clearance):** On an Android device/emulator with 3-button navigation enabled, scroll to the very bottom of Home, Expenses, and Wallet, and trigger a Sync toast. Verify `<main>` content and the toast sit fully above the bottom nav + system nav bar with zero overlap.
3. **C-05 (800px Tablet Portrait Breakpoint):** Resize browser DevTools to `800×1024` (and `1023×900` vs `1024×900`). Confirm `768–1023px` renders the mobile top header + bottom nav (no sidebar mismatch with `lg:hidden` staged-mobile views), and `≥ 1024px` switches cleanly to the `w-64` desktop sidebar.
4. **C-13 (Hardware Back-to-Home from Tools):** On the Android APK, navigate to **Tools** (`/tools`) with no modal open (including after a cold navigation/switch from another tab) and press hardware Back once. Verify it returns to **Home** (`/`). Press hardware Back again on Home and verify the app exits.
5. **C-01, C-03 & C-04 (Offline Away-from-LAN Timeout Fallback):** Load the PWA online once, inspect DevTools → Application → Cache Storage (`fintrack-pwa-v55` contains core routes, `tea-ledger` calm mascot poses, and CSS/font files; `fintrack-pwa-v55-runtime` caps at ≤ 60 entries). Switch DevTools Network to Offline (or block LAN IP) and reload `/tools`: verify `/_next/static/*` assets load instantly from cache and navigation falls back within ~4s with the baseline calm mascot visible.
6. **C-02 (Update Ready Toast):** After deploying a new build with a bumped `CACHE_NAME` while an older PWA tab is open, verify no silent first-install toast appears, and when the new SW takes control of an already-controlled tab, the **"Update ready — Reload"** toast appears with a tappable `Reload` button (`>= 40px` height).
