# Plan: fintrack-audit-pass1-batch-c

Resolve Pass 1 Audit Batch C (`C-07` through `C-12`, `C-14`, and `D-01` through `D-07`) without altering existing `<= 3`-hop flows or breaking LAN/Tailscale sync or OTA APK install.

## Exact Files to Modify / Delete

### Theme Parity, Contrast, Pre-Paint FOUC & Zoom
1. **`frontend/src/app/globals.css`**
   - **C-07:** Add base `.keep-dark-card { color: #f4f4f5; }` rule. Extend `html.light .keep-dark-card` overrides to cover `border-white/[0.05]`, `[0.07]`, `[0.09]`, `[0.1]`, `/10`, plus `hover:bg-white/[0.1]:hover`, `hover:bg-white/[0.14]:hover` (wait: keep minimal — cover `hover:bg-white/[0.1]:hover`, `hover:bg-white/[0.14]:hover` if used, and `hover:text-white:hover`).
   - **C-08:** Add `html:not(.light) .text-zinc-500 { color: #8e8e99; }`.
   - **C-09:** Add `html.light` text remaps for `sky-300/400`, `pink-300/400`, `indigo-300/400`, `teal-300/400`, and `orange-300/400` to their readable `700` shades.
2. **`frontend/src/app/layout.tsx`**
   - **C-10:** Add a tiny blocking inline `<script>` inside `<head>` that reads `localStorage.getItem("fintrack_theme")` (in a `try/catch`) and toggles `light`/`dark` classes + `style.colorScheme` on `document.documentElement` before first paint.
   - **C-11:** Remove `maximumScale: 1` and `userScalable: false` from `viewport`.
3. **`frontend/src/lib/theme.ts`**
   - **D-07:** In `applyThemeToDom`, update `<meta name="theme-color">` content dynamically (`#0D0D0F` in Dark, `#F6F7F9` in Light).

### 360px Scroll & Shatter Performance
4. **`frontend/src/components/CelestialBackdrop.tsx`**
   - **C-12:** Replace `scrollRatio` React state and `transition-[left,top]` with a DOM container `ref` + `requestAnimationFrame` updating CSS custom properties / GPU-composited `transform: translate3d(...)` directly on the orb, sky glow, and horizon reflection elements (zero React state re-renders on scroll).
5. **`frontend/src/components/GlassShatterOverlay.tsx`**
   - **C-12:** Remove per-shard `backdrop-blur-[6px]` (keeping crisp GPU-composited translucent/specular polygon transforms only).

### Shell Polish & Constants
6. **`frontend/src/components/AppShell.tsx`**
   - **D-01:** Add `font-mono tabular-nums` to the desktop sidebar pending-count badge.
   - **D-02:** Add `onClick={() => navigator.vibrate?.(10)}` to all mobile bottom-nav tabs and an explicit `aria-label` to the mobile header Sync button.
   - **D-05:** Import `CORE_BUDGET_CAP` from `@/lib/finance` and format it with `formatINR(CORE_BUDGET_CAP, true)` in initial streak state, tooltip titles, and sidebar label.
   - **D-06:** Debounce `refreshMeta` calls triggered by `fintrack:local-change` by `250ms` (with timer cleanup on unmount).

### Android Icons & Hardening
7. **`frontend/android/app/src/main/res/drawable/ic_launcher_background.xml`** & **`frontend/android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml`**
   - **C-14:** Grep confirmed `0` references to `@drawable/ic_launcher_*` across all `res/`, `AndroidManifest.xml`, and Java/Gradle/Kotlin files. (`mipmap-anydpi-v26/ic_launcher*.xml` use `@color/ic_launcher_background` from `res/values/ic_launcher_background.xml` and `@mipmap/ic_launcher_foreground` PNGs.) Remove both unused template drawables.
8. **`frontend/src/components/SyncExportView.tsx`**
   - **C-14:** Append `" Re-pin from the app drawer if your shortcut disappears."` to the app-icon switcher toast/helper copy.
9. **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java`**
   - **D-04 (Guardrailed):** **KEEP `ContextCompat.RECEIVER_EXPORTED`** on `ACTION_DOWNLOAD_COMPLETE` and **KEEP `usesCleartextTraffic="true"`**. Add `isPrivateLanHost(String host)` helper validating `localhost`, `127.*`, `10.*`, `172.16-31.*`, `192.168.*` (and `100.64-127.*` Tailscale CGNAT, matching `frontend/src/lib/api.ts` and `learned-mistakes.md` — flagged in validation packet). Only set `activeApkDownloadId` (auto-launching the package installer) when `isApk && isPrivateLanUrl(url)`.

### SW & Doc Drift
10. **`frontend/public/sw.js`**
    - **D-03:** Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v56"` / `"fintrack-pwa-v56-runtime"`.
11. **`.agent/skills/fintrack-ui-ux-audit/SKILL.md`**, **`.cursor/skills/fintrack-ui-ux-audit/SKILL.md`**, **`.agent/rules/fintrack-ux-ideology.md`**, **`.cursor/rules/fintrack-ux-ideology.mdc`**
    - **D-03:** Update stale `fintrack-pwa-v35` baseline references to `fintrack-pwa-v56`, align `"Sync"` tab label wording with `"Settings"` (`/sync`), and annotate `/modes` as a redirect to `/cards?tab=vault`. Keep `.agent` and `.cursor` pairs byte-identical.

## Offline-First & Edge Cases
- No Dexie schema changes or destructive migrations; `localStorage` and IndexedDB remain untouched.
- Blocking `<head>` script wraps `localStorage` in `try/catch` so private/restricted WebViews never throw before hydration.
- `isPrivateLanHost` safely handles null/malformed URIs and IPv4 octet bounds (`0..255`).
- `CelestialBackdrop` recomputes arc positions cleanly on theme change, resize, and the 5-minute clock interval without triggering state updates during scroll.
- `fintrack:synced` continues to call `refreshMeta()` immediately; only `fintrack:local-change` is debounced by `250ms`.

## Verification Plan
- `node --check frontend/public/sw.js`
- UTF-8 mojibake scan across all modified files (`0` hits)
- Byte-identical check on `.agent`/`.cursor` skill and rule pairs
- `npx tsc --noEmit` (in `frontend/`)
- `npm run build` (in `frontend/`)
- `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`)
- `npx cap sync android` (in `frontend/`)
- `.\gradlew.bat :app:compileDebugJavaWithJavac --console=plain` (in `frontend/android/`)
- Write `Tasks/fintrack-audit-pass1-batch-c/validation-packet.md`
