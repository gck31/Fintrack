# Validation Packet: `artha-persona-launcher-icons`

## What Changed

### 1. Multi-Persona Icon Pipeline
- **`scripts/extract-artha-assets.py`**
  - Added `--icons-only` flag so regenerating launcher/PWA icons never re-slices the 48 mascot WebPs.
  - Replaced obsidian rectangle patch in `clean_icon_watermark()` with **inverse alpha-unblending** using the exact sparkle alpha mask derived from `artha-icon-aru.png` and `artha-icon-tara.png` (local emerald corner sampling). Because the sparkle in `artha-icon-couple.png` sits directly over Tara's cream arm, peach shadow, dark brown outline, and emerald background, inverse unblending restores the underlying artwork pixel-for-pixel with zero visible seam. (Retains emerald local-background patch as a standalone fallback.)
  - Updated `make_adaptive_foreground()` for full-bleed mascot artwork on a transparent canvas over `#0F6B4E` adaptive background. After visually inspecting circle (`72/108dp`) and squircle (`72/108dp`) masks across `0.66`, `0.72`, `0.78`, and `0.85`, tuned `fg_scale` to **`0.67`** (`72/108dp` Android adaptive viewport) so emerald halo, hair tuft, floppy pink ears, glasses, and scarves all stay completely framed with zero clipping and zero dark border.
  - Generated **58 icon assets** total:
    - Default PWA/Web icons (from `artha-icon-aru.png`): `frontend/public/icon-192.png`, `frontend/public/icon-512.png`, `frontend/public/apple-touch-icon.png`, `frontend/src/app/favicon.ico`.
    - Per-persona Web icons (192×192): `frontend/public/icon-aru-192.png`, `frontend/public/icon-tara-192.png`, `frontend/public/icon-couple-192.png`.
    - Android mipmaps (`mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}`): `ic_launcher*`, `ic_launcher_tara*`, `ic_launcher_couple*` (square, round, foreground).
    - Adaptive icon XMLs (`mipmap-anydpi-v26/`): `ic_launcher.xml`, `ic_launcher_round.xml`, `ic_launcher_tara.xml`, `ic_launcher_tara_round.xml`, `ic_launcher_couple.xml`, `ic_launcher_couple_round.xml`.
- **`frontend/android/app/src/main/res/values/ic_launcher_background.xml`**: Updated from `#0D0D0F` to `#0F6B4E`.

### 2. Native Android Dynamic Icon Switching
- **`frontend/android/app/src/main/AndroidManifest.xml`**:
  - Preserved `com.fintrack.app` and `.MainActivity` (`launchMode="singleTask"`).
  - Moved `MAIN` + `LAUNCHER` intent-filter onto 3 `<activity-alias>` entries targeting `.MainActivity`:
    - `.ArthaAruAlias` (`android:enabled="true"`, `@mipmap/ic_launcher` / `@mipmap/ic_launcher_round`)
    - `.ArthaTaraAlias` (`android:enabled="false"`, `@mipmap/ic_launcher_tara` / `@mipmap/ic_launcher_tara_round`)
    - `.ArthaCoupleAlias` (`android:enabled="false"`, `@mipmap/ic_launcher_couple` / `@mipmap/ic_launcher_couple_round`)
- **`frontend/android/app/src/main/java/com/fintrack/app/ArthaAppIconPlugin.java`** (new):
  - Capacitor plugin `@CapacitorPlugin(name = "ArthaAppIcon")` exposing `setPersonaIcon({ persona: "solo_him" | "solo_her" | "couple" })`.
  - Checks current effective enabled state first (no-ops if already synced, avoiding redundant launcher flicker).
  - Enables the target alias **first** with `PackageManager.DONT_KILL_APP`, then disables the other two with `PackageManager.DONT_KILL_APP` so zero launcher entries can never occur and the session is never killed unnecessarily.
- **`frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java`**:
  - Registered `ArthaAppIconPlugin.class` before `super.onCreate(savedInstanceState)`.

### 3. Frontend Wiring & Service Worker
- **`frontend/src/lib/arthaAppIcon.ts`** (new):
  - Exports `getPersonaIconSrc(persona)`, `isAndroidNativeIconSyncSupported()`, and `syncNativePersonaIcon(persona)` (no-op on web/non-Android; safely invokes `Capacitor.Plugins.ArthaAppIcon.setPersonaIcon` inside `try/catch`).
- **`frontend/src/components/AppShell.tsx`**:
  - Bound desktop sidebar and mobile header icon to `useArthaPersona()` + `getPersonaIconSrc(arthaPersona)` with `border-emerald-500/25 bg-[#0F6B4E]` (replacing `border-amber-500/25 bg-[#0D0D0F]`).
- **`frontend/src/components/SyncExportView.tsx`**:
  - Invokes `syncNativePersonaIcon(opt.id)` on persona switch.
  - Displays a hydration-safe inline note on native Android confirming launcher icon sync and showing a 4s status hint (`"Home screen icon switching to <Name> — Android may take 1–2s to refresh."`).
- **`frontend/public/sw.js`**:
  - Bumped `CACHE_NAME` from `fintrack-pwa-v52` to `fintrack-pwa-v53`.
  - Added `/icon-aru-192.png`, `/icon-tara-192.png`, `/icon-couple-192.png` to `CORE_ASSETS`.

## Verification Results

| Check | Result | Notes |
| --- | --- | --- |
| `scripts/extract-artha-assets.py --icons-only` | PASS | Wrote 58 icon assets; 48 mascot WebPs untouched (`48` files intact) |
| Visual inspection (zoomed corners & adaptive masks) | PASS | Zero sparkle residue on Aru, Tara, and Couple (including over cream fur & brown outline); clean framing in circle & squircle masks |
| `node --test tests/arthaMascot.test.mjs` | PASS | 9/9 tests passed (`230.6ms`) |
| `npx tsc --noEmit` | PASS | Exit code 0, zero type errors |
| UTF-8 mojibake scan (all touched files) | PASS | `MOJIBAKE_HITS=0` |
| `npm run build` | PASS | Next.js 16.5.1 production build succeeded (9/9 routes) |
| `$env:CAPACITOR_BUILD="1"; npm run build` | PASS | Static Capacitor export succeeded (9/9 routes) |
| `npx cap sync android` | PASS | Web assets synced (`0.234s`) |
| `.\gradlew.bat assembleDebug` | PASS | `BUILD SUCCESSFUL in 34s` → `frontend/android/app/build/outputs/apk/debug/app-debug.apk` (9,160,156 bytes) |

## Manual Test Checklist
1. **Web / Desktop Sidebar & Mobile Header:** Open `/sync`, toggle between `Solo Him · Aru`, `Solo Her · Tara`, and `Couple · Aru & Tara`, and verify the sidebar/header icon updates immediately with zero flicker or console errors.
2. **PWA Offline Cache:** Reload with DevTools → Application → Cache Storage and confirm `fintrack-pwa-v53` is active and contains `/icon-aru-192.png`, `/icon-tara-192.png`, and `/icon-couple-192.png`.
3. **Android Debug APK Install:** Install `frontend/android/app/build/outputs/apk/debug/app-debug.apk` on device and confirm the default launcher icon is **Aru** on `#0F6B4E` emerald with zero dark border, zero clipped ears, and zero sparkle mark.
4. **Android Dynamic Icon Switch:** Open `/sync` on Android, switch persona to `Solo Her · Tara`, confirm the inline hint appears, press Home, wait 1–2s, and verify the launcher icon switches to **Tara**; repeat for **Couple** and back to **Aru**.
5. **Android Already-Active No-Op & Launch Integrity:** Tap the already-active persona again and confirm no unnecessary launcher reload occurs; relaunch from the switched launcher icon and verify `MainActivity` resumes cleanly with local data intact.

## Trade-offs & Notes for Review
- **Adaptive Foreground Scale (`0.67` vs `0.84–0.86`):** The initial brief suggested ~84%–86% scale for `make_adaptive_foreground()`. Visual previewing against Android's `72/108dp` circle and squircle masks showed `0.85` cropped out the emerald backdrop, ears, hair tuft, and scarf on circular launchers (leaving just a zoomed cream face circle). Tuning `fg_scale` to `0.67` (`72/108dp` viewport ratio) keeps the full Duolingo-pop composition—emerald halo, tuft, ears, glasses, and scarves—cleanly framed inside both Pixel circle and ColorOS/Samsung squircle masks. The slight `#0F674E` vs `#0F6B4E` edge difference is only visible outside the 72dp viewport during extreme parallax drags.
- **Sparkle Removal Method:** Because the bottom-right sparkle on `artha-icon-couple.png` overlaps Tara's cream arm, peach shadow, and dark brown outline, patching with a solid emerald rectangle would have damaged the artwork. Deriving the exact sparkle alpha mask from the flat emerald corners of `artha-icon-aru.png` and `artha-icon-tara.png` and reverse-unblending (`orig = (out - 255*a) / (1 - a)`) removed the watermark seamlessly across all three icons.
- **Capacitor `usesCleartextTraffic` Warning:** Existing manifest warning (`tools:replace="android:usesCleartextTraffic"` with no conflicting declaration) was left untouched to stay strictly within scope.
- **Android Launcher Behavior:** On some OEM launchers (ColorOS, One UI), toggling `activity-alias` can take 1–2s to redraw the home-screen shortcut and may move an icon pinned inside a custom folder; the `DONT_KILL_APP` flag and no-op state check minimize disruption.
- **Docker Note:** No backend or Docker files were modified; `npm run build` serves as the web build verification.
