# Plan: fintrack-audit-pass1-batch-b

## Scope (Pass 1 Audit Batch B: B-03, B-04, C-01–C-06, C-13)

### Files to Modify
1. `frontend/android/app/src/main/AndroidManifest.xml`
   - **B-03:** Add `android:windowSoftInputMode="adjustResize"` to `.MainActivity`.
2. `frontend/src/app/globals.css`
   - **B-04:** Add `html { scroll-padding-bottom: 6rem; }`.
3. `frontend/src/components/AppShell.tsx`
   - **B-04:** Rotation-safe `visualViewport` keyboard detection (`baseW` paired with `baseH`; reset on `innerWidth !== baseW`; hide mobile bottom `<nav>` when `vv.height < baseH - 140` with `translate-y-full pointer-events-none`).
   - **C-02:** Listen for `navigator.serviceWorker` `controllerchange` (ignoring initial first-install claim when `hadController === false`) and show a non-blocking **"Update ready — Reload"** toast with a `min-h-[40px]` Reload button.
   - **C-05:** Align shell breakpoints from `md:` to `lg:` (`lg:hidden`, `hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0`, `lg:pl-64`, `lg:px-8 lg:py-7 lg:pb-10`, `lg:bottom-6`, `lg:right-6`).
   - **C-06:** Replace `pb-24` on `<main>` with `pb-[calc(5rem+env(safe-area-inset-bottom))]` and `bottom-24` on shell toasts with `bottom-[calc(5.5rem+env(safe-area-inset-bottom))]`.
   - **C-13:** Keep `pathnameRef` and `routerRef` synced with `usePathname()` / `useRouter()`; in mount-once `backButton` listener, when no overlay consumes `fintrack:android-back`, route non-Home paths to `"/"` via `router.push("/")`, else call `CapacitorApp.exitApp()`.
4. `frontend/public/sw.js`
   - Bump `CACHE_NAME` to `"fintrack-pwa-v55"` and add separate `RUNTIME_CACHE_NAME = "fintrack-pwa-v55-runtime"` so runtime eviction never evicts precached core shell assets.
   - **C-01:** Serve `/_next/static/*` cache-first (populate on miss); race network-first fetches against a `4000ms` `AbortController` timeout before falling back to cache.
   - **C-02:** Chain `self.clients.claim()` inside `activate`'s `event.waitUntil(...)` and `self.skipWaiting()` after precache succeeds.
   - **C-03:** Normalize navigation keys to `url.pathname` and RSC keys to `${url.pathname}?__rsc=1`; cap runtime cache at `60` entries (evicting oldest entries first).
   - **C-04:** Add the 3 persona primary `calm` mascot poses (`/mascot/artha-solo_him-tea-ledger.webp`, `/mascot/artha-solo_her-tea-ledger.webp`, `/mascot/artha-couple-tea-ledger.webp` — verified against `arthaMascotPools.ts`, since no `calm.webp` exists) to `CORE_ASSETS`, extract CSS `url(...)` assets (including `next/font` `.woff2` files) from precached CSS files, and fail `install` if any route in `APP_ROUTES` fails to cache.

### Files Inspected (No Edit Required Unless Drifted)
- `frontend/capacitor.config.ts` — `SystemBars: { insetsHandling: "css" }` verified against `@capacitor/android` `SystemBars.java`.
- `frontend/android/app/src/main/res/values/styles.xml` — inspected DayNight/NoActionBar/SplashScreen themes.
- `frontend/src/lib/version.ts`, `frontend/android/app/build.gradle`, `backend/app/main.py` — app/APK version is `2.0.0` across all three (`FastAPI(..., version="1.0.0")` and `frontend/package.json` `"1.0.0"` noted in validation packet).

### Verification Plan
1. `npx tsc --noEmit` (in `frontend/`)
2. `npm run build` (in `frontend/`)
3. `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`)
4. `npx cap sync android` (in `frontend/`)
5. `.\gradlew.bat :app:compileDebugJavaWithJavac --console=plain` (in `frontend/android/`)
6. UTF-8 mojibake scan across all modified files (`0` hits)
7. Write `Tasks/fintrack-audit-pass1-batch-b/validation-packet.md`
