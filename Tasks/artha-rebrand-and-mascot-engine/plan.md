# Plan: `artha-rebrand-and-mascot-engine`

## Goal & Constraints
Rebrand visible UI and Capacitor display name from **FinTrack** to **Artha** (*"Wealth, with purpose."*) while keeping `com.fintrack.app`, `fintrack_local_db` (Dexie), `localStorage` legacy keys, custom DOM events (`fintrack:*`), and all `/api/*` sync routes 100% untouched for zero migration friction.

Replace `MiniBotAvatar` on the Home 3D Perspective Stage (`HomeCommandCenter.tsx`) with `ArthaMascot.tsx` backed by a 3-persona, 8-mood finance emotion engine and a Duolingo-style non-repeating weighted pose pool (16 poses per persona).

## Files to Create
1. `frontend/src/lib/arthaMascotEngine.ts`
   - `ArthaPersona = "solo_him" | "solo_her" | "couple"` (persisted in `localStorage` key `artha_mascot_persona_v1`, default `"solo_him"`, synced across components via `artha:persona-changed` custom event).
   - `ArthaMood = "thinking" | "urgent" | "alert" | "cautious" | "bullish" | "dip" | "proud" | "calm"`.
   - `ARTHA_PERSONAS` metadata (labels, names, short labels, taglines, accent colors).
   - `ArthaTelemetryInput` & `ArthaAiState` types + `computeArthaMood(telemetry, aiState)` pure priority evaluator:
     1. `thinking` — AI query is actively loading (`aiState.isLoading`).
     2. `urgent` — Overdue/unpaid credit card dues > 0 OR unpaid monthly bills >= 3 OR (unpaid bills > 0 with unpaid amount >= ₹10,000) OR card utilization >= 80%.
     3. `alert` — Unpaid monthly bills > 0 OR card utilization >= 50% OR pending dirty sync queue >= 10 OR AI error / offline with pending edits.
     4. `cautious` — Daily spend spike (today >= ₹2,000 or >= 2x daily average of month-to-date daily spend) OR pending dirty sync queue > 0 OR budget streak out of budget (`!isWithinBudget`) OR offline.
     5. `bullish` — Portfolio net P&L positive (`inNetPnl > 0` or `usNetPnl > 0` or top strategy return > 0%).
     6. `dip` — Portfolio net P&L negative (`inNetPnl < 0` or `usNetPnl < 0` or top strategy return < 0%).
     7. `proud` — Budget streak >= 1 month (within budget) OR all active monthly bills paid (`paidCount > 0 && unpaidCount === 0`) OR active voucher balance >= ₹5,000.
     8. `calm` — Default resting state.
   - `getStoredArthaPersona()`, `setStoredArthaPersona(persona)`, `useArthaPersona()` hook (hydrated via state initializer/event listener, no `set-state-in-effect` issues).
2. `frontend/src/lib/arthaMascotPools.ts`
   - 16 canonical pose slugs matching `/mascot/artha-${persona}-${slug}.webp`.
   - Mood-to-weighted-pose mapping covering all 8 moods × 3 personas.
   - Contextual boost flags (`isDarkMode`, `highVoucherBalance`, `isLanSyncing`, `hasSpendSpike`) that boost `night-owl`, `voucher-hunter`, `wifi-sync`, and `long-receipt` weights dynamically.
   - `pickArthaPose(mood, persona, ctx, lastSlug, rng?)`: Duolingo-style non-repeating weighted random selector ensuring zero back-to-back repeats whenever pool size > 1.
   - `getArthaPosePath(persona, slug)` and `getPersonaPoseCatalog(persona)`.
3. `frontend/src/components/ArthaMascot.tsx`
   - Renders `<motion.img>` inside `<AnimatePresence mode="wait">` for smooth cross-fade/spring transitions between moods & poses.
   - Graceful fallback to a clean styled Artha persona/mood emblem SVG badge on image `onError` (until Loop 2 slices and drops `/public/mascot/*.webp` assets).
   - Preserves `.liquid-glass` Thought Bubbles, mood-reactive aura ring, ground shadow, tap-to-poke spring squish + pose cycling + `navigator.vibrate?.(10)`, `prefers-reduced-motion`, and `pointer` 3D tilt.
4. `frontend/tests/arthaMascot.test.mjs` (or `.ts` runnable via `node --test` on Node 24)
   - Tests strict priority order of `computeArthaMood` (`thinking` > `urgent` > `alert` > `cautious` > `bullish` > `dip` > `proud` > `calm`).
   - Tests all 8 moods × 3 personas have valid weighted pools referencing the 16 canonical slugs.
   - Tests zero back-to-back repeats over 200 sequential selections.
   - Tests contextual weight boosts (`night-owl`, `voucher-hunter`, `wifi-sync`, `long-receipt`).
   - Tests persona path formatting & fallback defaults.

## Files to Modify
1. `frontend/src/components/AppShell.tsx`
   - Brand text `FinTrack` → `Artha`, subtitle `Local-First Ledger` → `Wealth, with purpose.` (desktop sidebar + mobile header). Keep all `fintrack:*` events, `fintrack_theme`, and `.fintrack-shell` intact.
2. `frontend/src/components/HomeCommandCenter.tsx`
   - Replace `MiniBotAvatar` with `ArthaMascot`, wired to `useArthaPersona()`, `computeArthaMood(...)`, and contextual flags (`isDarkMode`, `highVoucherBalance`, `isLanSyncing`, `hasSpendSpike`).
   - Update visible strings (`FinTrack Companion` → `Artha Companion`, `Ask FinTrack AI` → `Ask Artha AI`, `FinTrack AI` → `Artha AI`, `Reading your local FinTrack vault...` → `Reading your local Artha vault...`, aria labels).
   - Tap-to-poke: tapping mascot in `roam` mode triggers squish + pose cycle + haptic `navigator.vibrate?.(10)` (and opens quick menu OR cycles pose cleanly while keeping Favorites / Ask Artha AI 1-tap triggers accessible; let's cycle pose on tap-poke AND open menu cleanly—specifically keep the existing roam tap behavior + pose cycle so neither UX regresses!).
   - Wait: let's inspect carefully: prompt says *"Preserve roaming patrol physics, `.liquid-glass` Thought Bubbles, tap-to-poke spring squish + pose cycling + `navigator.vibrate?.(10)`, `★ Favorites` Radial Orbit Hub, `Ask Artha AI` presenter view, and `prefers-reduced-motion`."* Let's have `ArthaMascot` handle tap-to-poke spring squish + pose cycling + `navigator.vibrate?.(10)` internally on click before calling `onTap()`, so tapping in `roam` triggers the spring squish + pose cycle + haptic AND opens the menu (and in `menu` / `presenter`, squishes + cycles pose + executes `onTap`). Plus add a subtle `onPoke` support if users tap the mascot again or switch moods.
3. `frontend/src/components/SyncExportView.tsx`
   - Add **Artha Companion Persona** selector (`Solo Him · Aru` | `Solo Her · Tara` | `Couple · Aru & Tara`, `min-h-[44px]` pills, Light + Dark parity) in Settings so switching updates Home immediately with zero rebuilds.
   - Update visible brand strings (`FinTrack` → `Artha`) in user-facing copy/alt/labels while keeping API routes, storage keys, and `X-FinTrack-Sync-Key` intact.
4. `frontend/src/app/layout.tsx`
   - Update metadata `title` (`"Artha — Wealth, with purpose."`) and `appleWebApp.title` (`"Artha"`).
5. `frontend/public/manifest.json`
   - Update `name` (`"Artha — Wealth, with purpose."`), `short_name` (`"Artha"`).
6. `frontend/capacitor.config.ts`
   - Update `appName: "Artha"`, keep `appId: "com.fintrack.app"` intact.
7. `frontend/public/sw.js`
   - Note: current `CACHE_NAME` is already `fintrack-pwa-v48` (ahead of the prompt's `v40`). Never downgrade a Service Worker cache version—bump to `fintrack-pwa-v49` and add `.webp` asset caching support for Loop 2 mascot images.

## Untouched (Zero Migration Friction)
- `com.fintrack.app` (`appId`, Android `package_name`, `custom_url_scheme`)
- `fintrack_local_db` (Dexie DB name & schema v9)
- Backend `/api/*` sync routes & `X-FinTrack-Sync-Key` header
- `fintrack_theme`, `fintrack_active_month`, `fintrack_favorites_v1`, `fintrack_mobile_server_url`, `fintrack_sync_access_key`
- Custom events `fintrack:synced`, `fintrack:local-change`, `fintrack:month-changed`, `fintrack:android-back`
- `MiniBotAvatar.tsx` left intact in repo? Or kept unused for minimal diff (safe, avoids breaking any external references; we'll check if anything else imports it).

## Note on Android Display Name
`npx cap sync android` updates config JSON but does **not** automatically overwrite `android/app/src/main/res/values/strings.xml`. Let's update `app_name` and `title_activity_main` in `strings.xml` to `Artha` while keeping `package_name` and `custom_url_scheme` as `com.fintrack.app`.

## Verification Plan
- `node --test frontend/tests/arthaMascot.test.mjs`
- UTF-8 mojibake scan across `frontend/src/**/*.ts*` (must return `0` hits)
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
- Write `Tasks/artha-rebrand-and-mascot-engine/validation-packet.md`
