# Plan: `artha-mascot-and-icon-assets`

## Goal
Slice the 6 studio 4×2 sprite sheets (`frontend/raw-assets/artha/`) into 48 crisp, transparent, halo-free `384×384` WebP mascot poses (`frontend/public/mascot/artha-{persona}-{slug}.webp`), generate the Obsidian & Gold Artha icon across PWA, Android mipmaps, and the `AppShell` crest, scope contextual boosts in `arthaMascotPools.ts`, remove unused `MiniBotAvatar.tsx`, bump SW cache to `fintrack-pwa-v51`, and verify all builds/tests.

## Files to Create
- `scripts/extract-artha-assets.py` (reproducible Pillow-only extraction pipeline — zero new deps):
  - Slices 6 × (2688×1512) 4×2 sheets using exact cell boundaries (`4` cols × `2` rows, verified against ink projection so zero ears/tags clip).
  - Removes white studio background using border-seeded flood-fill (preserving interior cream fur, glasses lenses, white receipt paper, `TODAY` card, steam/glow).
  - Applies 2-pass anti-aliased edge de-fringing (alpha ramp + white un-premultiplication on boundary pixels adjacent to transparent background) for clean rendering on both Dark (`#0D0D0F`) and Light (`#F6F7F9`) surfaces.
  - Trims to tight non-empty alpha bounding box, adds ~6% uniform padding, fits aspect-ratio-preserved inside `384×384` bottom-center aligned, exports transparent WebP (`quality=88, method=6`).
  - Cleans the bottom-right sparkle watermark on `artha-icon.png` (2048×2048) via local obsidian corner sampling, then generates:
    - PWA: `frontend/public/icon-192.png` (192×192), `frontend/public/icon-512.png` (512×512), `frontend/public/apple-touch-icon.png` (180×180), `frontend/src/app/favicon.ico` (multi-size 16/32/48).
    - Android mipmaps (`mdpi`, `hdpi`, `xhdpi`, `xxhdpi`, `xxxhdpi`): `ic_launcher.png`, `ic_launcher_round.png` (circular mask), and `ic_launcher_foreground.png` (safe-zone inset so adaptive masks never clip ears/ring).
- `frontend/public/mascot/artha-{solo_him,solo_her,couple}-{slug}.webp` (48 files)
- `frontend/public/apple-touch-icon.png`
- `frontend/src/app/favicon.ico`

## Files to Modify
- `.gitignore`: add `frontend/raw-assets/` so large raw PNGs (~30 MB) stay untracked while compressed WebPs/icons remain tracked.
- `frontend/android/app/src/main/res/values/ic_launcher_background.xml`: `#FFFFFF` → `#0D0D0F`.
- `frontend/public/icon-192.png`, `frontend/public/icon-512.png`, and `frontend/android/app/src/main/res/mipmap-*/ic_launcher*.png`: regenerated from cleaned `artha-icon.png`.
- `frontend/src/components/AppShell.tsx`: replace green `Wallet` icon box in desktop sidebar and mobile header with `<img src="/icon-192.png" alt="Artha" />` inside a rounded-xl frame.
- `frontend/src/lib/arthaMascotPools.ts`: scope contextual boosts in `getEffectiveWeightedPool()` so each boost applies only when the target slug already belongs to the active mood's pool (`night-owl` → `calm`, `voucher-hunter` → `proud`, `wifi-sync` → `thinking`, `long-receipt` → `cautious`).
- `frontend/src/components/ArthaMascot.tsx`: tune Couple persona sizing slightly (`w-28 h-28 sm:w-32 sm:h-32` / clean `object-contain`) so both bunnies read crisply on 360px mobile and desktop.
- `frontend/src/app/layout.tsx`: wire `apple: "/apple-touch-icon.png"` and `icon: "/icon-192.png"`.
- `frontend/public/sw.js`: bump `CACHE_NAME` `fintrack-pwa-v50` → `fintrack-pwa-v51` and add `/apple-touch-icon.png` to `CORE_ASSETS`.
- `frontend/tests/arthaMascot.test.mjs`: assert scoped contextual boosts (e.g., `isDarkMode` does NOT inject `night-owl` into `urgent`).

## Files to Delete
- `frontend/src/components/MiniBotAvatar.tsx` (confirmed unreferenced).

## Verification
- Confirm 48 non-empty `384×384` RGBA WebPs with alpha transparency exist and match `ARTHA_POSE_SLUGS` × 3 personas 1:1.
- Visually inspect a dark-bg + light-bg composite contact sheet of extracted sprites and the cleaned `icon-512.png`.
- Run `node --test tests/arthaMascot.test.mjs`, UTF-8 mojibake scan, `npx tsc --noEmit`, `npm run build`, `$env:CAPACITOR_BUILD="1"; npm run build`, and `npx cap sync android`.
- Write `Tasks/artha-mascot-and-icon-assets/validation-packet.md`.
