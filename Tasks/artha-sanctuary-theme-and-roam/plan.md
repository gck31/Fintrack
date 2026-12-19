# Implementation Plan: `artha-sanctuary-theme-and-roam`

## Goal
Re-theme Artha's Home stage and Light/Dark surface tokens from the legacy sci-fi "Mini-Bot cyber grid" aesthetic to the **Artha Sanctuary** aesthetic (warm, calm, editorial wealth matching Aru & Tara's cel-shaded artwork and the Obsidian/Emerald/Gold Artha crest). Add smooth patrol-driven pose cycling in `roam` mode and update `"Tap bot to jump or ask AI"` to `"Tap Artha to jump or ask AI"`.

## Guardrails Checked (`.agents/rules/learned-mistakes.md` & `personal-stack.md`)
- Bump `CACHE_NAME` in `frontend/public/sw.js` to `fintrack-pwa-v52`.
- Keep interactive touch targets `>= 40px` / `44px` and zero horizontal overflow on mobile.
- Preserve Capacitor Android hardware back-button handling, `CapacitorHttp` sync, Dexie persistence, `<= 3` hops, `tabular-nums`, WCAG contrast, and `prefers-reduced-motion`.
- Replay imperative Framer Motion animations via `useAnimationControls()`, never by incrementing a React `key` on interactive elements.

## Exact Files to Modify
1. `frontend/src/lib/arthaMascotPools.ts`
   - Add optional `roamAmbient?: boolean` to `ArthaPoseContext`.
   - When `roamAmbient` is `true` and `mood === "calm"`, expand the pool with `tea-ledger`, `zen-breath`, `golden-sapling`, `piggy-bank`, plus `night-owl` only when `isDarkMode` is `true` (explicitly excluding `night-owl` in Light mode).
   - Keep `urgent`, `alert`, `cautious`, `dip`, `thinking`, `bullish`, and `proud` strictly locked to their 2 canonical poses.
2. `frontend/src/components/ArthaMascot.tsx`
   - Add optional `patrolTick?: number` prop.
   - Cycle to a non-repeating pose via `useEffect` whenever `patrolTick` changes (skipping initial mount) and trigger a subtle travel lean/hop via `useAnimationControls()` (disabled under `reducedMotion`).
   - Replace dark `bg-black/55` ground shadow with themed `.artha-ground-shadow` (warm contact shadow in Light mode, soft grounded shadow in Dark mode) and harmonize the thought-bubble tail for Light mode.
3. `frontend/src/app/globals.css`
   - Replace legacy `.stage-3d-floor` and `.stage-3d-sonar-ring` styles with **Artha Sanctuary** styles:
     - `.artha-sanctuary-stage` (Dark *Obsidian & Gold Hearth*: `#0E1210` → `#151B18` → `#0D100F`; Light *Warm Alabaster & Sage Study*: `#FCFBF7` → `#F5F1E8` → `#EFECE2` with `#E4DFD3` stone border).
     - `.artha-sanctuary-hairline` (subtle gold-to-emerald hairline).
     - `.artha-sanctuary-mote` slow-drifting bokeh keyframe (disabled under `prefers-reduced-motion`).
     - `.artha-ground-shadow` and `.artha-bubble-tail`.
   - Gently warm Light mode neutrals (`#F7F4EC` canvas, `#FCFBF8` cards, `#E5E0D5` warm stone borders) and Dark mode gold/amber + emerald harmony across `.obsidian-card`, `.liquid-glass`, and sidebar active pills while keeping `.artha-persona-group` / `.artha-persona-pill` crisp in both themes.
4. `frontend/src/components/AppShell.tsx`
   - Harmonize desktop sidebar active pill, mobile active tab pill, and subtle gold-emerald logo/surface framing with the Sanctuary palette.
5. `frontend/src/components/HomeCommandCenter.tsx`
   - Remove the 3D wireframe floor grid and neon holographic sonar rings from the Home stage.
   - Add the **Artha Sanctuary Stage** backdrop: warm gradient, top gold-to-emerald hairline, gentle organic curved horizon hill/arch SVG, persona-aware radial hearth glow (`solo_him`, `solo_her`, `couple`), and 6 slow-drifting gold/emerald bokeh motes (skipped under `prefersReducedMotion`).
   - Pass `patrolTick={patrolIdx}` and `poseContext={roamPoseContext}` (`roamAmbient: true`) to the `roam` `<ArthaMascot />`.
   - Replace `"Tap bot to jump or ask AI"` with `"Tap Artha to jump or ask AI"`.
6. `frontend/public/sw.js`
   - Bump `CACHE_NAME` to `fintrack-pwa-v52`.
7. `frontend/tests/arthaMascot.test.mjs`
   - Add unit tests covering `roamAmbient` expansion in `calm` (Dark vs Light `night-owl` gating, non-repeating patrol cycles) and zero foreign-pose leakage into `urgent`, `alert`, `cautious`, `dip`, `thinking`, `bullish`, and `proud`.

## Schema / Storage / Backend Impact
- None. Zero Dexie schema changes, zero backend API changes, zero Docker changes needed.

## Edge Cases
- Initial mount of `<ArthaMascot patrolTick={0} />` must not double-cycle poses or trigger a jump animation.
- Switching persona or mood in `roam` mode remounts `ArthaMascotSprite` without firing a spurious patrol cycle for the unchanged `patrolTick`.
- Under `prefers-reduced-motion`, bokeh motes are static/hidden and patrol hop/lean is disabled.
- Light mode contrast for muted text, stone borders, emerald/amber accents, and persona pills remains WCAG-readable across `/`, `/expenses`, `/cards`, `/tools`, and `/sync`.

## Verification Commands
- `node --test tests/arthaMascot.test.mjs`
- UTF-8 mojibake scan (`MOJIBAKE_HITS=0`)
- `npx tsc --noEmit`
- `npm run build`
- `$env:CAPACITOR_BUILD="1"; npm run build`
- `npx cap sync android`
