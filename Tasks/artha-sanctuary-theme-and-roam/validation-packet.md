# Validation Packet: `artha-sanctuary-theme-and-roam`

## What Changed
- **[HomeCommandCenter.tsx](file:///d:/Projects/Fintrack/frontend/src/components/HomeCommandCenter.tsx):**
  - Replaced legacy 3D perspective wireframe floor grid (`.stage-3d-floor`) and neon sonar rings (`.stage-3d-sonar-ring`) with the **Artha Sanctuary Stage** (`.artha-sanctuary-stage`):
    - Subtle gold-to-emerald top hairline (`.artha-sanctuary-hairline`).
    - Persona-aware radial hearth glow following Artha (`solo_him`: emerald + warm gold; `solo_her`: warm champagne-blush + soft gold; `couple`: dual emerald + warm blush-gold) in both Dark and Light modes, paired with subtle mood halo cushions.
    - Gentle organic curved horizon hill/arch SVG at the lower stage edge (`.artha-sanctuary-hill-back` / `.artha-sanctuary-hill-front`).
    - 6 slow-drifting gold/emerald bokeh motes (`.artha-sanctuary-mote`), skipped under `prefers-reduced-motion`.
  - Passed `patrolTick={patrolIdx}` and `poseContext={roamPoseContext}` (`{ ...arthaPoseContext, roamAmbient: true }`) to the `roam` `<ArthaMascot />` instance while keeping `menu` and `presenter` scoped to `arthaPoseContext`.
  - Updated `"Tap bot to jump or ask AI"` → `"Tap Artha to jump or ask AI"`.
- **[globals.css](file:///d:/Projects/Fintrack/frontend/src/app/globals.css):**
  - Removed legacy `.stage-3d-floor` and `.stage-3d-sonar-ring` rules.
  - Added `@layer components` Sanctuary stage classes (`.artha-sanctuary-stage`, `.artha-sanctuary-hairline`, `.artha-sanctuary-hill-back`, `.artha-sanctuary-hill-front`, `.artha-ground-shadow`, `.artha-bubble-tail`, `.artha-sidebar-pill-active`) and `@keyframes sanctuary-mote-drift` (disabled under `@media (prefers-reduced-motion: reduce)`).
  - Warmed Light mode canvas/card neutrals (`#f7f4ec` canvas, `#fcfbf8` cards, `#f2eee5` soft recess, `#e5e0d5` warm stone borders, warm charcoal typography `#1c1917`–`#6b655c`) while keeping `.keep-dark-card` metallic credit cards untouched.
  - Harmonized Dark mode `.obsidian-card`, `.liquid-glass`, and `.liquid-glass-pill` with deep obsidian-pine tinting and subtle gold (`#e5b85b`) + emerald (`#10b981`) hairlines.
  - Kept `.artha-persona-group` / `.artha-persona-pill` crisp and high-contrast in both Dark and Light modes with warm stone (`#ede8dc` / `#d6cfc0`) Light mode framing and gold-tinted Dark mode framing.
- **[AppShell.tsx](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx):**
  - Applied `.artha-sidebar-pill-active` to active desktop sidebar items and the mobile bottom-nav active pill.
- **[ArthaMascot.tsx](file:///d:/Projects/Fintrack/frontend/src/components/ArthaMascot.tsx):**
  - Added optional `patrolTick?: number` prop to `ArthaMascot` and `ArthaMascotSprite`.
  - Added `useEffect` (skipping initial mount via `prevPatrolTickRef`) that cycles to a non-repeating pose on every waypoint change and triggers a subtle alternating travel hop/lean via `useAnimationControls()` (disabled under `reducedMotion` or outside `roam` mode).
  - Replaced harsh `bg-black/55` ground shadow with themed `.artha-ground-shadow`, harmonized thought-bubble tail with `.artha-bubble-tail`, and softened sprite drop shadow for Light mode cohesion.
- **[arthaMascotPools.ts](file:///d:/Projects/Fintrack/frontend/src/lib/arthaMascotPools.ts):**
  - Added optional `roamAmbient?: boolean` to `ArthaPoseContext`.
  - When `roamAmbient` is `true` and `mood === "calm"`, expands the pool with `zen-breath`, `golden-sapling`, and `piggy-bank` alongside `tea-ledger`, and includes `night-owl` only when `isDarkMode` is `true` (explicitly excluding `night-owl` in Light mode).
  - Preserved strict 2-pose pool locking for `urgent`, `alert`, `cautious`, `dip`, `thinking`, `bullish`, and `proud`.
- **[sw.js](file:///d:/Projects/Fintrack/frontend/public/sw.js):**
  - Bumped `CACHE_NAME` from `fintrack-pwa-v51` to `fintrack-pwa-v52`.
- **[arthaMascot.test.mjs](file:///d:/Projects/Fintrack/frontend/tests/arthaMascot.test.mjs):**
  - Added unit tests confirming `roamAmbient` expands `calm` variety safely (4 poses in Light mode without `night-owl`, 5 poses in Dark mode with `night-owl`, zero back-to-back repeats) and never leaks foreign poses into `urgent`, `alert`, `cautious`, `dip`, `thinking`, `bullish`, or `proud`.

## Verification Results
| Check | Command | Result |
|---|---|---|
| Mascot unit tests | `node --test tests/arthaMascot.test.mjs` | **PASS** (9/9 passed, 0 failed, `420.79ms`) |
| UTF-8 mojibake & legacy scan | PowerShell UTF-8 regex + `Select-String "stage-3d-|Tap bot"` | **PASS** (`MOJIBAKE_HITS=0`, `LEGACY_HITS=0`) |
| TypeScript check | `npx tsc --noEmit` | **PASS** (0 errors) |
| Web production build | `npm run build` | **PASS** (Next.js 16.5.1, compiled in `10.3s`, 9/9 static pages) |
| Capacitor static build | `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** (compiled in `8.0s`, 9/9 static pages) |
| Android sync | `npx cap sync android` | **PASS** (copied web assets & synced `@capacitor/app@9.0.2` in `0.293s`) |

## Manual Test Checklist
1. **Dark Mode Sanctuary Stage (Desktop & Android):** Open Home (`/`) in Dark mode and confirm the deep obsidian-pine stage (`#0E1210` → `#151B18` → `#0D100F`), subtle gold-to-emerald top hairline, curved organic horizon hills, slow-drifting bokeh motes, and soft grounded contact shadow—with zero wireframe grid or radar rings.
2. **Light Mode Sanctuary Stage & Readability:** Toggle to Light mode and verify the warm parchment/sage study canvas (`#FCFBF7` → `#F5F1E8` → `#EFECE2`), `#E4DFD3` stone borders, warm contact shadow under cream-furred Aru/Tara, and crisp contrast across `/`, `/expenses`, `/cards` (confirm metallic credit cards stay dark), `/tools`, and `/sync`.
3. **Persona-Aware Ambient Glow & Crisp Pills:** In `/sync` (or persona selector), switch between **Aru (`solo_him`)**, **Tara (`solo_her`)**, and **Aru & Tara (`couple`)**. Confirm `.artha-persona-group` / `.artha-persona-pill` look crisp in both themes and the Home stage hearth glow subtly shifts (emerald+gold, blush+gold, dual emerald+blush-gold).
4. **Patrol Pose Cycling & Caption Copy:** Wait on Home in `roam` mode across 3–4 waypoint moves (~15–18s). Verify Artha switches to a non-repeating pose with a gentle hop/lean on every move, never shows `night-owl` (sleep blanket) in Light mode during `calm`, and displays `"Tap Artha to jump or ask AI"`.
5. **Reduced Motion & Offline Smoke Check:** Enable OS "Reduce motion" and confirm bokeh motes and patrol movement/hops pause cleanly. Verify the PWA loads offline with `fintrack-pwa-v52` and Android hardware back unwinding from Menu/Presenter → Roam still works.

## Trade-offs / Open Questions
- **Global Backdrop Parity:** `CelestialBackdrop.tsx` was left untouched to stay strictly within the requested file scope; Light mode's sky gradient blends warmly behind the `#F7F4EC` translucent cards, though a follow-up pass could optionally warm its upper sky tint from cool sky-blue to soft ivory-champagne if desired.
- **No Backend/Docker Changes:** All edits are frontend/PWA/Capacitor assets only, so no backend container rebuild was required.
- **Runtime Visual Check:** Automated builds, type-checks, and unit tests all passed; visual inspection of Dark/Light Sanctuary lighting balance and Android WebView rendering is recommended via the manual checklist above.
