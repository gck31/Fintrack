# Validation Packet: `artha-mascot-and-icon-assets`

## What Changed

### 1. Reproducible Sprite & Icon Extraction Pipeline
- [extract-artha-assets.py](file:///d:/Projects/Fintrack/scripts/extract-artha-assets.py) *(new, Pillow-only)*:
  - Slices the 6 studio 4×2 sprite sheets (`aru-sheet-{1,2}.png`, `tara-sheet-{1,2}.png`, `couple-sheet-{1,2}.png`) using **per-row** zero-ink gutter detection (`inks=[0, 0, 0]` verified across every row of every sheet).
  - Removes flat studio white background using border-seeded BFS flood-fill (preserving interior white/cream fur, glasses lenses, receipt paper, `TODAY` card, and warm glows), drops tiny isolated grain specks, and runs 2-pass anti-aliased edge de-fringing (white un-premultiplication) so sprites render cleanly on both Dark (`#0D0D0F`) and Light (`#F6F7F9`).
  - Trims to tight alpha bounding box with `~6%` uniform padding, fits aspect-ratio-preserved inside `384×384` bottom-center aligned, and saves optimized transparent WebP (`quality=88, method=6`).
  - Supports `--only <prefix>` and `--preview <dir>` for fast targeted re-slicing and Dark/Light contact-sheet inspection.
  - Cleans the bottom-right sparkle watermark on `artha-icon.png` (2048×2048, watermark bbox `1888..1983`) using median obsidian corner sampling, then exports PWA icons, multi-size `favicon.ico`, and all 15 Android mipmap PNGs (with supersampled circular mask for `ic_launcher_round.png` and `72%` safe-zone emblem inset for `ic_launcher_foreground.png`).
- [.gitignore](file:///d:/Projects/Fintrack/.gitignore): Added `frontend/raw-assets/` so large raw PNGs (~30 MB) stay untracked while compressed WebPs and icons are committed.

### 2. Asset Summary (48 Mascot WebPs + 19 Icon Assets)
- **Mascot WebPs (`frontend/public/mascot/artha-{persona}-{slug}.webp`):**
  - **48/48 verified**: `384×384`, RGBA with alpha range `0..255`, exact 1:1 match with `ARTHA_POSE_SLUGS` × 3 personas.
  - **Total size:** **`1,197.1 KB` (`1.17 MB`, avg `24.9 KB/pose`)** — within target `800 KB–1.5 MB`:
    - `solo_him`: `389.9 KB` (16 poses)
    - `solo_her`: `384.8 KB` (16 poses)
    - `couple`: `422.5 KB` (16 poses)
- **PWA & Web Icons:**
  - `frontend/public/icon-192.png` (192×192)
  - `frontend/public/icon-512.png` (512×512)
  - `frontend/public/apple-touch-icon.png` (180×180)
  - `frontend/src/app/favicon.ico` (16/32/48 multi-size ICO)
- **Android Mipmaps (`mipmap-{mdpi,hdpi,xhdpi,xxhdpi,xxxhdpi}`):**
  - Regenerated `ic_launcher.png`, `ic_launcher_round.png`, and `ic_launcher_foreground.png` (15 files).
  - [ic_launcher_background.xml](file:///d:/Projects/Fintrack/frontend/android/app/src/main/res/values/ic_launcher_background.xml): Updated `#FFFFFF` → **`#0D0D0F`**.
  - Kept `com.fintrack.app` package name untouched.

### 3. UI Crest, Scoped Pools, Sizing & Cleanup
- [AppShell.tsx](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx): Replaced the green `Wallet` icon box in both desktop sidebar and mobile header with `<img src="/icon-192.png" alt="Artha" />` inside a `rounded-xl` Obsidian/gold-bordered frame.
- [layout.tsx](file:///d:/Projects/Fintrack/frontend/src/app/layout.tsx): Wired `apple: "/apple-touch-icon.png"`.
- [arthaMascotPools.ts](file:///d:/Projects/Fintrack/frontend/src/lib/arthaMascotPools.ts): Scoped contextual boosts in `getEffectiveWeightedPool()` via `boostIfInPool()` so boosts only apply when the slug belongs to the active mood's pool (`night-owl` → `calm`, `voucher-hunter` → `proud`, `wifi-sync` → `thinking`, `long-receipt` → `cautious`) — preventing foreign poses from leaking into unrelated moods like `urgent`.
- [ArthaMascot.tsx](file:///d:/Projects/Fintrack/frontend/src/components/ArthaMascot.tsx): Slightly enlarged Couple mode dimensions (`w-28 h-28 sm:w-32 sm:h-32` for `lg`, `w-24 h-24 sm:w-28 sm:h-28` for `md`) so both bunnies read crisply on `360px` mobile and desktop.
- Deleted unused legacy `frontend/src/components/MiniBotAvatar.tsx`.
- [sw.js](file:///d:/Projects/Fintrack/frontend/public/sw.js): Bumped `CACHE_NAME` from `fintrack-pwa-v50` → **`fintrack-pwa-v51`** and added `/apple-touch-icon.png` to `CORE_ASSETS`.
- [arthaMascot.test.mjs](file:///d:/Projects/Fintrack/frontend/tests/arthaMascot.test.mjs): Updated contextual boost test to assert both in-pool boosting and zero out-of-pool leakage across `urgent` and `calm`.

### Visual QA Finding Fixed During Loop 2
- **Issue caught on contact sheets:** Initial global vertical gutter splits (`xs` shared across rows 0 & 1) sliced the right edge of `couple-calendar-watch`'s credit card onto the left edge of `couple-wallet-guard` on `couple-sheet-1.png` (row 1 required `x=739`, 67px right of `w/4=672`).
- **Fix:** Switched `find_clean_split()` to compute **per-row** vertical splits independently with `radius=80`, achieving `inks=[0, 0, 0]` on all rows/sheets. Re-inspected Dark (`#0D0D0F`) and Light (`#F6F7F9`) contact sheets — all 48 poses are clean with zero clipped props/ears and zero white halos.

## Verification Results

| Command | Result | Notes |
| --- | --- | --- |
| `scripts/extract-artha-assets.py` (+ `--only couple`) | **PASS** | 48 WebPs + 19 icon assets; `inks=[0,0,0]` across all rows |
| Python 48-file WebP alpha/size audit | **PASS** | 48/48 `384×384` RGBA, alpha `0..255`, `1,197.1 KB` (`1.17 MB`) total |
| `node --test tests/arthaMascot.test.mjs` | **PASS** (7/7) | 210.9ms; includes scoped contextual boost assertions |
| Node UTF-8 mojibake scan (`frontend/src/**/*.ts*`) | **PASS** | `MOJIBAKE_HITS=0` |
| `npx tsc --noEmit` | **PASS** | 0 errors |
| `npm run build` | **PASS** | Next.js 16.5.1 (Turbopack) built 9/9 routes |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** | Static export built 9/9 routes; `src/app/api` restored |
| `npx cap sync android` | **PASS** | Synced `out/` to Android assets in 0.136s |

## Manual Verification Checklist
1. **Home Mascot Artwork (Dark & Light):** Open `/` in both Dark (`#0D0D0F`) and Light (`#F6F7F9`) modes. Confirm real Artha bunny artwork renders sharply with no white sticker halo, ears intact, and feet resting cleanly on the stage shadow.
2. **All 3 Personas & Sizing (360px Mobile + Desktop):** Switch `Solo Him · Aru`, `Solo Her · Tara`, and `Couple · Aru & Tara` in `/sync` and return to `/`. Confirm Couple mode renders both bunnies legibly without horizontal overflow or crowding inside the Radial Orbit Hub.
3. **Tap-to-Poke Pose Cycling:** Tap Artha multiple times in `roam` / `menu` / `presenter` — confirm smooth cross-fade + spring squish and zero foreign mood poses leaking in (e.g., `night-owl` only in `calm`, `long-receipt` only in `cautious`).
4. **Sidebar, Header & Browser Icons:** Confirm the Obsidian & Gold Artha crest appears crisply in the desktop sidebar, mobile header, browser favicon, and PWA install prompt (with no bottom-right sparkle watermark).
5. **Android Launcher Icon:** Build & install the Android debug APK over the existing `com.fintrack.app` app — confirm the circular/squircle adaptive icon shows the gold ring and bunny ears centered on `#0D0D0F` with zero clipping and all Dexie data preserved.

## Trade-offs / Open Questions
- **No extra Python deps:** Implemented extraction using pure Pillow (`collections.deque` BFS flood-fill + 2-pass de-fringe). Runs in ~2m38s for all 6 sheets (`~44s` with `--only couple`), completely reproducible via `d:\Projects\Fintrack\.venv\Scripts\python.exe scripts/extract-artha-assets.py`.
- **`frontend/raw-assets/` ignored:** Keeps git history lean (~1.17 MB WebPs instead of ~30 MB raw studio PNGs).
- **Android splash screens:** Left existing Capacitor splash PNGs untouched; only launcher icons and `ic_launcher_background` were regenerated per scope.
