# Validation Packet: fintrack-audit-pass1-batch-c

## What Changed (Exact `file:line` Diffs)

### C-07 — `.keep-dark-card` Base Color, Border & Hover Parity
- **`frontend/src/app/globals.css:533-538`** — Added base `.keep-dark-card { color: #f4f4f5; }` and `html.light .keep-dark-card { color: #f4f4f5; }` rules so unclassed text on metallic credit cards never inherits near-black ink in Light mode.
- **`frontend/src/app/globals.css:563-566`** — Added `html.light .keep-dark-card .hover\:text-white:hover { color: #ffffff; }`.
- **`frontend/src/app/globals.css:568-575`** — Extended `html.light .keep-dark-card` border overrides to cover `border-white/[0.05]`, `[0.06]`, `[0.07]`, `[0.08]`, `[0.09]`, `[0.1]`, `/10`, and `/15` with `rgba(255, 255, 255, 0.14)`.
- **`frontend/src/app/globals.css:581-584`** — Added `html.light .keep-dark-card .hover\:bg-white\/\[0\.1\]:hover` and `.hover\:bg-white\/\[0\.14\]:hover` (`rgba(255, 255, 255, 0.14)`) so card hover chips stay dark-translucent instead of flashing beige.

### C-08 — Dark-Mode `text-zinc-500` WCAG AA Contrast
- **`frontend/src/app/globals.css:472-474`** — Added `html:not(.light) .text-zinc-500 { color: #8e8e99; }` so 10–11px labels achieve WCAG AA contrast (≥ 4.5:1) against dark card surfaces.

### C-09 — Light-Mode Accent Text Remaps
- **`frontend/src/app/globals.css:500-519`** — Added `html.light` remaps to readable `700` shades:
  - `text-sky-300`, `text-sky-400` → `#0369a1`
  - `text-pink-300`, `text-pink-400` → `#be185d`
  - `text-indigo-300`, `text-indigo-400` → `#4338ca`
  - `text-teal-300`, `text-teal-400` → `#0f766e`
  - `text-orange-300`, `text-orange-400` → `#c2410c`

### C-10 — Pre-Paint Theme Script (No Light-Mode FOUC)
- **`frontend/src/app/layout.tsx:40-41,49-51`** — Added a blocking inline `THEME_INIT_SCRIPT` inside `<head>` that reads `localStorage.getItem("fintrack_theme")` (wrapped in `try/catch`), toggles `light`/`dark` classes and `style.colorScheme` on `document.documentElement`, and sets `<meta name="theme-color">` (`#F6F7F9` in Light, `#0D0D0F` in Dark) before first paint.

### C-11 — Restore Pinch-Zoom Accessibility (WCAG 1.4.4)
- **`frontend/src/app/layout.tsx:33-38`** — Removed `maximumScale: 1` and `userScalable: false` from `viewport` (keeping `themeColor`, `width: "device-width"`, `initialScale: 1`, and `viewportFit: "cover"`).

### D-07 — Dynamic `<meta name="theme-color">`
- **`frontend/src/lib/theme.ts:13-16`** — Updated `applyThemeToDom()` to set `<meta name="theme-color">` content dynamically (`#F6F7F9` in Light, `#0D0D0F` in Dark).

### C-12 — 360px Scroll Parallax & Glass Shatter Performance
- **`frontend/src/components/CelestialBackdrop.tsx:3,81-140,145-182,225-280,326-327`** — Replaced `useState` (`now`, `scrollRatio`) and `transition-[left,top]` layout animations with `rootRef` + `orbRef` updated inside `requestAnimationFrame` via CSS custom properties (`--sun-x`, `--sun-y`, `--moon-x`, `--sunrise-op`, `--sunset-op`, `--moon-horizon-op`) and GPU-composited `transform: translate3d(<x>vw, <y>vh, 0) translate(-50%, -50%)` (`will-change-transform`). Re-applies immediately on theme switch, resize, scroll, and the 5-minute clock interval with zero React state re-renders on scroll.
- **`frontend/src/components/GlassShatterOverlay.tsx:206`** — Removed per-shard `backdrop-blur-[6px]` (keeping crisp GPU-composited translucent/specular polygon transforms only).

### D-01, D-02, D-05, D-06 — `AppShell.tsx` Polish & Constants
- **`frontend/src/components/AppShell.tsx:380`** (**D-01**) — Added `font-mono tabular-nums` to the desktop sidebar pending-count badge.
- **`frontend/src/components/AppShell.tsx:490-498,565`** (**D-02**) — Added `onClick={() => navigator.vibrate?.(10)}` to all non-center mobile bottom-nav tab `<Link>`s (matching Home) and added an explicit dynamic `aria-label` to the mobile header Sync button (`"Syncing with laptop SQLite"`, `` `Sync now (${pendingCount} unsynced changes)` ``, `"Sync now"`, or `"Offline — tap to retry sync"`).
- **`frontend/src/components/AppShell.tsx:26-32,55-56,86,392,407,478`** (**D-05**) — Replaced hardcoded `96810.25` / `₹96,810.25` with imported `CORE_BUDGET_CAP` (`@/lib/finance`) formatted via `formatINR(CORE_BUDGET_CAP, true)` (`CORE_BUDGET_CAP_LABEL`).
- **`frontend/src/components/AppShell.tsx:81,208-216,221,252-256`** (**D-06**) — Added `localChangeTimerRef` and debounced `refreshMeta()` triggered by `fintrack:local-change` by `250ms` (with timer cleanup on unmount), leaving `fintrack:synced` immediate.

### C-14 — Unused Android Launcher Template Drawables & App-Icon Copy
- **Deleted** `frontend/android/app/src/main/res/drawable/ic_launcher_background.xml` and `frontend/android/app/src/main/res/drawable-v24/ic_launcher_foreground.xml` (and removed the now-empty `res/drawable-v24/` directory).
- **`frontend/src/components/SyncExportView.tsx:1044-1045,1049,1070`** — Appended `"Re-pin from the app drawer if your shortcut disappears."` to the launcher-icon switcher toast/helper copy and extended toast display from `4000ms` to `5000ms`.

### D-04 — Android APK Auto-Install Hardening (Guardrailed)
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:146-156,163-207`** — Added `isPrivateLanApkUrl(String url)` restricting `isApk` auto-install (`activeApkDownloadId` tracking) to `localhost`, `127.0.0.1`, `10.*`, `172.16-31.*`, `192.168.*`, and Tailscale CGNAT `100.64-127.*` (matching `frontend/src/lib/api.ts:34-38` and `learned-mistakes.md`). Non-private APK URLs still download safely to `Downloads` without auto-launching the package installer.

### D-03 — Service Worker Bump & Doc Drift Alignment
- **`frontend/public/sw.js:1-2`** — Bumped `CACHE_NAME` to `"fintrack-pwa-v56"` and `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v56-runtime"`.
- **`.agent/skills/fintrack-ui-ux-audit/SKILL.md:15-16,24,32,66`** & **`.cursor/skills/fintrack-ui-ux-audit/SKILL.md:15-16,24,32,66`** — Updated `fintrack-pwa-v35` baseline to `fintrack-pwa-v56`, updated bottom-bar label `"Sync"` → `"Settings"` (`/sync`), and annotated `/modes` as redirecting to `/cards?tab=vault`.
- **`.agent/rules/fintrack-ux-ideology.md:11,47`** & **`.cursor/rules/fintrack-ux-ideology.mdc:11,47`** — Updated `fintrack-pwa-v35` baseline to `fintrack-pwa-v56` and bottom-bar label `"Sync"` → `"Settings"` (`/sync`).

---

## Android Guardrail & Grep Confirmations

### `RECEIVER_EXPORTED` & `usesCleartextTraffic` Preserved
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java:95`** — **`ContextCompat.RECEIVER_EXPORTED`** preserved on `ACTION_DOWNLOAD_COMPLETE` (verified with `Select-String`; `0` occurrences of `RECEIVER_NOT_EXPORTED`).
- **`frontend/android/app/src/main/AndroidManifest.xml:12-13`** — **`android:usesCleartextTraffic="true"`** (`tools:replace="android:usesCleartextTraffic"`) preserved untouched. `android:windowSoftInputMode="adjustResize"` at line 22 also preserved.

### `ic_launcher_foreground` / `ic_launcher_background` Grep Results
- Command: `Select-String -Path frontend/android/app/src/main/res/mipmap-*/*.xml,frontend/android/app/src/main/res/drawable*/*.xml,frontend/android/app/src/main/AndroidManifest.xml -Pattern "ic_launcher_foreground|ic_launcher_background"`
  - Every `mipmap-anydpi-v26/ic_launcher*.xml` references `@color/ic_launcher_background` (`res/values/ic_launcher_background.xml`, `#0F6B4E`) and `@mipmap/ic_launcher_foreground` (PNGs).
- Command: `Select-String -Path (Get-ChildItem -Path frontend/android/app/src -Recurse -File | Where-Object { $_.Extension -in ".xml",".java",".gradle",".kt" }) -Pattern "@drawable/ic_launcher"`
  - **`0` matches** across the entire Android source tree — confirming `res/drawable/ic_launcher_background.xml` and `res/drawable-v24/ic_launcher_foreground.xml` were unused template artifacts before deletion.

---

## Verification Results

| Check | Command | Result |
|---|---|---|
| SW JS syntax | `node --check frontend/public/sw.js` | **PASS** (`SW_SYNTAX_OK`, exit 0) |
| UTF-8 mojibake scan | Python UTF-8 scan over all 13 modified files | **PASS** (`0` accidental hits; only pre-existing example line `SKILL.md:65` illustrating broken sequences) |
| `.agent` / `.cursor` parity | Python byte equality check | **PASS** (`SKILL.md`: `True`, `fintrack-ux-ideology`: `True`) |
| TypeScript check | `npx tsc --noEmit` (in `frontend/`) | **PASS** (`TSC_OK`, exit 0) |
| Web production build | `npm run build` (in `frontend/`) | **PASS** (`WEB_BUILD_OK`, 9/9 static pages) |
| Capacitor static build | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`) | **PASS** (9/9 static pages) |
| Capacitor Android sync | `npx cap sync android` (in `frontend/`) | **PASS** (synced in `0.458s`, `@capacitor/app@9.0.2`) |
| Android Java compile | `.\gradlew.bat :app:compileDebugJavaWithJavac --console=plain` (in `frontend/android/`) | **PASS** (`BUILD SUCCESSFUL in 55s`, 0 errors, clean `generateDebugResources` + `generateDebugRFile` after drawable removal) |

---

## Manual Test Checklist
1. **Light-Mode Cold Load (C-10, D-07):** Switch to Light theme, hard-reload the browser/PWA (and cold-launch the APK). Verify zero dark-background / dark-Celestial flash before first paint and confirm the browser/status-bar `theme-color` switches to `#F6F7F9` in Light and `#0D0D0F` in Dark.
2. **Metallic Card Borders & Hover in Light Mode (C-07):** Open **Wallet** (`/cards`) in Light mode. Verify credit cards show dark metallic borders (no `#e5e0d5` cream hairlines), crisp light ink on unclassed text, and dark-translucent hover chips on card icon buttons (no beige flash).
3. **Contrast Audit (C-08, C-09):** Inspect 10–11px `text-zinc-500` labels in Dark mode (e.g., Strategy Ledger, Expenses, Sidebar) and `sky`/`pink`/`indigo`/`teal`/`orange` badges in Light mode (e.g., Vouchers & Cash / Modes). Confirm comfortable legibility with zero pastel-on-cream washout.
4. **Pinch-Zoom Restored (C-11):** On a mobile browser/device, pinch-zoom on `/expenses` and `/tools` tables and confirm zooming works smoothly.
5. **360px Backdrop Scroll & Shatter Smoothness (C-12):** Open DevTools Performance / React Profiler at `360×740`, scroll rapidly on a long list, and verify `CelestialBackdrop` updates the sun/moon arc smoothly with zero React state re-renders. Toggle Dark ↔ Light and confirm the 28-shard shatter runs fluidly without blur jank.
6. **Shell Polish & Android Hardening (D-01, D-02, D-04, D-05, D-06, C-14):** Verify sidebar pending badge uses aligned mono digits, every mobile bottom-nav tab fires `10ms` haptic feedback, mobile Sync button announces its accessible label in TalkBack/VoiceOver, OTA APK update from `http://<LAN_or_Tailscale_IP>:8100/api/app/apk` still auto-launches the installer, and switching the persona icon shows the re-pinning hint.

---

## Trade-offs / Notes for Review
- **Tailscale CGNAT (`100.64.0.0/10`) included in `MainActivity.isPrivateLanApkUrl`:** The prompt listed `127.0.0.1`, `localhost`, `10.*`, `172.16-31.*`, `192.168.*`. Because `.agents/rules/learned-mistakes.md` directs using Tailscale (`http://100.x.x.x:8100`) for reliable phone-to-laptop sync and `frontend/src/lib/api.ts:34-38` explicitly allows `100.64-127.*`, `isPrivateLanApkUrl` also allows RFC 6598 CGNAT (`100.64.0.0/10`) so Tailscale OTA APK updates keep auto-installing.
- **`CelestialBackdrop` CSS custom properties:** While the orb itself animates strictly via GPU `transform: translate3d(...)`, the sky/horizon radial gradients read CSS custom properties (`--sun-x`, `--sun-y`, `--moon-x`, `--sunrise-op`, `--sunset-op`, `--moon-horizon-op`) inside `rAF` with zero React state re-renders.
