# Plan: `artha-persona-launcher-icons`

## Goal
Replace Artha's ringed crest icon with the 3 full-bleed Duolingo-pop mascot icons (`artha-icon-aru.png`, `artha-icon-tara.png`, `artha-icon-couple.png`) and synchronize the active Web/PWA header/sidebar icon and Android launcher icon (`activity-alias`) with the selected Artha Companion Persona (`solo_him` → Aru, `solo_her` → Tara, `couple` → Aru & Tara).

## Files to Create / Modify

### 1. Multi-Persona Icon Pipeline
- `scripts/extract-artha-assets.py`:
  - Add `--icons-only` flag (so regenerating icons never re-slices the 48 mascot WebPs).
  - Replace `clean_icon_watermark()` rectangle patch with exact reverse alpha-unblending using the sparkle alpha mask extracted from the bottom-right emerald corner of `artha-icon-aru.png` (and averaged with `artha-icon-tara.png`). This cleanly removes the semi-transparent white Gemini sparkle from ALL 3 icons — including `artha-icon-couple.png`, where the sparkle overlaps Tara's cream arm, peach shading, brown outline, AND emerald background.
  - Update `make_adaptive_foreground()` for full-bleed mascot icons (~85% centered on transparent canvas over `#0F6B4E` adaptive background; verified against circle/squircle/rounded-square masks).
  - Generate:
    - Default PWA/web icons (from `artha-icon-aru.png`): `frontend/public/icon-192.png`, `frontend/public/icon-512.png`, `frontend/public/apple-touch-icon.png`, `frontend/src/app/favicon.ico`.
    - Per-persona web icons (192×192): `frontend/public/icon-aru-192.png`, `frontend/public/icon-tara-192.png`, `frontend/public/icon-couple-192.png`.
    - Android mipmaps (`mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}`):
      - Default/Aru: `ic_launcher`, `ic_launcher_round`, `ic_launcher_foreground`
      - Tara: `ic_launcher_tara`, `ic_launcher_tara_round`, `ic_launcher_tara_foreground`
      - Couple: `ic_launcher_couple`, `ic_launcher_couple_round`, `ic_launcher_couple_foreground`
    - Adaptive XMLs (`mipmap-anydpi-v26/`): `ic_launcher.xml`, `ic_launcher_round.xml`, `ic_launcher_tara.xml`, `ic_launcher_tara_round.xml`, `ic_launcher_couple.xml`, `ic_launcher_couple_round.xml`.
- `frontend/android/app/src/main/res/values/ic_launcher_background.xml`: set `ic_launcher_background` to `#0F6B4E`.

### 2. Native Android Dynamic Icon Switching
- `frontend/android/app/src/main/AndroidManifest.xml`:
  - Keep `com.fintrack.app` and `.MainActivity` intact.
  - Move `MAIN`/`LAUNCHER` intent-filter onto 3 `<activity-alias>` entries targeting `.MainActivity`:
    - `.ArthaAruAlias` (`enabled="true"`, `@mipmap/ic_launcher` / `@mipmap/ic_launcher_round`)
    - `.ArthaTaraAlias` (`enabled="false"`, `@mipmap/ic_launcher_tara` / `@mipmap/ic_launcher_tara_round`)
    - `.ArthaCoupleAlias` (`enabled="false"`, `@mipmap/ic_launcher_couple` / `@mipmap/ic_launcher_couple_round`)
- `frontend/android/app/src/main/java/com/fintrack/app/ArthaAppIconPlugin.java` (new):
  - Capacitor plugin exposing `setPersonaIcon({ persona })`.
  - No-ops safely if the desired alias is already active; otherwise enables the target alias FIRST with `DONT_KILL_APP`, then disables the other two with `DONT_KILL_APP`.
- `frontend/android/app/src/main/java/com/fintrack/app/MainActivity.java`:
  - Register `ArthaAppIconPlugin.class` before `super.onCreate(savedInstanceState)`.

### 3. Frontend Wiring
- `frontend/src/lib/arthaAppIcon.ts` (new):
  - Exports `getPersonaIconSrc(persona)` (`/icon-aru-192.png` | `/icon-tara-192.png` | `/icon-couple-192.png`) and `syncNativePersonaIcon(persona)` (no-op on web/non-Android, invokes `ArthaAppIcon.setPersonaIcon` on Android native inside safe `try/catch`).
- `frontend/src/components/AppShell.tsx`:
  - Uses `useArthaPersona()` + `getPersonaIconSrc(persona)` for desktop sidebar and mobile header icon, replacing `border-amber-500/25` with `border-emerald-500/25`.
- `frontend/src/components/SyncExportView.tsx`:
  - Calls `syncNativePersonaIcon(opt.id)` on persona switch and displays a concise inline note/hint on native Android that the home-screen launcher icon updates in 1–2s.

### 4. Service Worker & Verification
- `frontend/public/sw.js`:
  - Bump `CACHE_NAME` from `fintrack-pwa-v52` to `fintrack-pwa-v53`.
  - Add `/icon-aru-192.png`, `/icon-tara-192.png`, `/icon-couple-192.png` to `CORE_ASSETS`.
- Visual inspection of all 3 cleaned icons (zoomed bottom-right corners) and adaptive mask previews (circle, squircle, rounded square).
- Run `node --test tests/arthaMascot.test.mjs`, UTF-8 mojibake scan, `npx tsc --noEmit`, `npm run build`, `$env:CAPACITOR_BUILD="1"; npm run build`, `npx cap sync android`, and `./gradlew.bat assembleDebug`.
- Output `Tasks/artha-persona-launcher-icons/validation-packet.md`.

## Edge Cases & Safety
- Never leave zero launcher aliases enabled: always enable target alias before disabling others.
- Avoid killing the active Android session: pass `PackageManager.DONT_KILL_APP`.
- Avoid redundant launcher refreshes when tapping the already-active persona.
- On web/iOS/older APKs without `ArthaAppIconPlugin`, `syncNativePersonaIcon()` returns gracefully without throwing.
- Do not re-slice the 48 mascot WebP sprites.
