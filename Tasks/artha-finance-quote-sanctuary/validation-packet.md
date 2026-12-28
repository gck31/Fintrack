# Validation Packet: Artha Finance Quote Sanctuary (`artha-finance-quote-sanctuary`)

## What Changed

### Created Files
- `frontend/src/lib/financeQuotesBank.ts`
  - Line `20`: `FINANCE_QUOTES_BANK` — **90 curated, concise, unique personal-finance quotes** across 7 topics (`Compounding`, `Spending`, `Investing`, `Risk`, `Debt`, `Psychology`, `Wealth`) drawing from Morgan Housel, Charlie Munger, Warren Buffett, Benjamin Graham, Howard Marks, Jack Bogle, Peter Lynch, Nassim Nicholas Taleb, Naval Ravikant, Chanakya (*Arthashastra*), Seneca, Epictetus, Benjamin Franklin, Ray Dalio, Ramit Sethi, Nick Maggiulli, and Artha principles. Clean UTF-8 (0 mojibake).
- `frontend/src/lib/quoteSanctuary.ts`
  - Line `3`–`9`: `QuoteCadence`, `QUOTE_CADENCE_STORAGE_KEY = "artha_quote_cadence_v1"`, `QUOTE_SEEN_STORAGE_KEY = "artha_quote_seen_v1"`, `LAST_ACTIVE_AT_STORAGE_KEY = "artha_last_active_at_v1"`, `IDLE_THRESHOLD_MS = 30 * 60 * 1000`, `ARTHA_PREVIEW_QUOTE_EVENT = "artha:preview-quote"`.
  - Line `31`: `shouldShowQuoteSanctuary({ cadence, isColdStart, lastActiveAtMs, nowMs })`.
  - Line `60`: `pickNextQuote(quotes, seenIds, rng)` — non-repeating selection with clean cycle reset avoiding immediate back-to-back repeats across cycles.
  - Safe `localStorage` getters/setters (`getStoredQuoteCadence`, `setStoredQuoteCadence`, `getSeenQuoteIds`, `setSeenQuoteIds`, `getLastActiveAtMs`, `setLastActiveAtMs`) and `dispatchPreviewQuoteEvent`.
- `frontend/src/lib/useQuoteSanctuary.ts`
  - Line `27`: `useQuoteSanctuary()` — SSR/static-export hydration-safe lifecycle hook gating all `localStorage` reads and cold-start evaluation inside `useEffect`; tracks `artha_last_active_at_v1` on `visibilitychange` (`hidden`), `pagehide`, and `dismiss`; re-evaluates on `visibilitychange` (`visible`); listens for `ARTHA_PREVIEW_QUOTE_EVENT`.
- `frontend/src/components/QuoteSanctuary.tsx`
  - Line `47`: Full-screen editorial launcher overlay portaled to `document.body` (line `177`) at `fixed inset-0 z-[80]` with `data-no-tab-swipe="true"` and safe-area padding (`pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]`, line `191`).
  - Line `92`: Registers with `useBackLayer(open, backDismiss, "artha-quote-sanctuary", 50)` plus defensive `Escape` key handler.
  - Line `211`: Framer Motion `drag={prefersReducedMotion ? false : "x"}` horizontal swipe (`> 72px` offset or `> 350` velocity) with spring slide-out and `navigator.vibrate?.(10)` haptic feedback; instant opacity cross-fade under `useReducedMotion()`.
  - Editorial layout: `ARTHA · MONEY WISDOM` eyebrow, topic pill, `font-serif` quote, `1px` hairline divider, uppercase tracked author attribution, quiet `Copy` button (with WebView `execCommand("copy")` fallback and `Copied` feedback, `min-h-[44px]`), and `Swipe to enter →` button (`min-h-[44px]`).
- `frontend/tests/quoteSanctuary.test.mjs`
  - Covers cadence thresholds, non-repeating cycle + reset, bank size/uniqueness/topic validity/0 mojibake, component/integration contracts, SW cache bump, and `.agent` <-> `.cursor` byte parity.

### Modified Files
- `frontend/src/components/AppShell.tsx`
  - Lines `57`–`58`, `84`: Wires `useQuoteSanctuary()`.
  - Lines `862`–`865`: Renders `<QuoteSanctuary open={quoteSanctuary.open} quote={quoteSanctuary.quote} onDismiss={quoteSanctuary.dismiss} />`.
- `frontend/src/components/sync/AppUpdatesPanel.tsx`
  - Lines `141`–`193`: Adds **Launch Quote Sanctuary** card inside `Settings -> App & APK` with 3-option segmented selector (`30m Idle` | `Every Open` | `Off`, `min-h-[40px]` each, `navigator.vibrate?.(10)`) and `Preview Quote` button (`min-h-[44px]`, dispatches `ARTHA_PREVIEW_QUOTE_EVENT` at line `44`).
- `frontend/src/app/globals.css`
  - Lines `1191`–`1305`: Scoped `@layer components` `.quote-sanctuary-*` theme rules for Dark (`#090B10` with subtle emerald/amber radial aura) and Light (`html.light`, `#F6F7F9` with warm parchment/emerald glow) with WCAG AA (`>= 4.5:1`) contrast.
- `frontend/public/sw.js`
  - Lines `1`–`2`: Bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` from `fintrack-pwa-v77` to `fintrack-pwa-v78` (`fintrack-mascot-v1` untouched at line `3`).
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc`
  - Line `54`: Updated SW baseline reference to `fintrack-pwa-v78`; files remain byte-identical.

## Verification Results

| Command | Result |
| --- | --- |
| `node --test frontend/tests/quoteSanctuary.test.mjs` | **PASS** (5/5 tests) |
| `node --test frontend/tests/*.test.mjs` | **51/54 PASS** — 3 **pre-existing, unrelated** failures in `frontend/tests/arthaMascot.test.mjs` (`computeArthaMood`, `pickArthaPose`, `contextual boosts`; none of those files were modified in this task) |
| `node --check frontend/public/sw.js` | **PASS** (exit `0`) |
| `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit `0`) |
| `npm run build` (in `frontend/`) | **PASS** (exit `0`, Next.js 16.5.1 Turbopack, 9/9 static pages) |
| `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend/`) | **PASS** (exit `0`, 9/9 static pages exported) |
| `npx cap sync android` (in `frontend/`) | **PASS** (exit `0`, `@capacitor/app@9.0.2`, 0.645s) |

## Manual Test Checklist (360px Dark & Light)

1. **Cold Start & Settings Preview (`360px` Dark Mode):**
   - Open Artha cold (or clear `artha_last_active_at_v1` in DevTools). Confirm the full-screen Obsidian (`#090B10`) Quote Sanctuary opens above all navigation bars with subtle emerald/amber radial aura, `ARTHA · MONEY WISDOM` eyebrow, topic pill, serif quote, hairline divider, and uppercase author attribution—with zero horizontal overflow or clipped safe-area text.
2. **Light Mode Parity & Contrast (`360px` Light Mode):**
   - Switch Artha to Light theme, navigate to `Settings -> App & APK`, and tap **Preview Quote**. Confirm Alabaster (`#F6F7F9`) canvas with soft warm parchment/emerald glow and crisp, readable text on eyebrow, topic pill, quote, author, `Copy`, and `Swipe to enter →`.
3. **Horizontal Swipe, Haptic & Reduced Motion:**
   - Drag the quote horizontally left and right by `< 72px` and release—confirm it springs gently back to center.
   - Drag past `72px` (or quick flick)—confirm subtle haptic tick (`10ms` on Android) and smooth slide-off directly into the active screen without switching tabs behind it (`data-no-tab-swipe="true"`).
4. **Controls, Keyboard & Android Back Dismissal:**
   - Trigger **Preview Quote** again, tap **Copy** and confirm the tick changes to `Copied` and clipboard contains `"<text>" — <author>`.
   - Test dismissal via **Swipe to enter →**, `Escape` key (desktop), and Android hardware/system Back button—confirm the sanctuary dismisses cleanly without closing underlying routes or popping the app prematurely.
5. **Cadence Persistence & Idle Trigger:**
   - In `Settings -> App & APK -> Launch Quote Sanctuary`, test switching between `30m Idle`, `Every Open`, and `Off`.
   - Confirm `Off` never opens on reload/return (while **Preview Quote** still works on demand), `Every Open` opens on every cold start, and `30m Idle` stays hidden when returning within `< 30m` and re-opens after `>= 30m` idle.
6. **Offline Verification:**
   - Toggle Airplane mode / Offline and trigger **Preview Quote** repeatedly—confirm instant load with zero network requests and no immediate repeated quotes across consecutive opens.

## Trade-offs / Notes
- **Pre-existing test failures:** `frontend/tests/arthaMascot.test.mjs` has 3 failing assertions (`computeArthaMood`, `pickArthaPose`, `contextual boosts`). Left untouched to keep this diff strictly scoped to `artha-finance-quote-sanctuary`.
- **Zero schema/backend impact:** All state (`artha_quote_cadence_v1`, `artha_quote_seen_v1`, `artha_last_active_at_v1`) lives in `localStorage` with zero backend, SQLite, or Dexie migrations.
- **No external fonts:** Uses Tailwind's system `font-serif` stack (`ui-serif, Georgia, Cambria, ...`) so typography renders crisply 100% offline.
- **SW cache version only:** Bumped `frontend/public/sw.js` to `fintrack-pwa-v78` (and aligned `.agent`/`.cursor` ideology rules) without modifying APK `version.ts`/`build.gradle`.
