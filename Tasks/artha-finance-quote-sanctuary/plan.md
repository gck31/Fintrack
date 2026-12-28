# Plan: Artha Finance Quote Sanctuary (`artha-finance-quote-sanctuary`)

## Goal
Add a calm, editorial, 100% offline-first full-screen **Finance Quote Sanctuary** launcher overlay to Artha (`AppShell.tsx`) triggered after 30 minutes of idle (default; configurable in `Settings -> App & APK` as `30m Idle` | `Every Open` | `Off`), dismissed via horizontal swipe (`drag="x"`), `Swipe to enter →` button, `Escape`, or Android Back.

## Files to Create
1. `frontend/src/lib/financeQuotesBank.ts`
   - Exports `FINANCE_QUOTE_TOPICS`, `FinanceQuoteTopic`, `FinanceQuote`, and `FINANCE_QUOTES_BANK` with **90 curated, concise personal-finance quotes** across `Compounding`, `Spending`, `Investing`, `Risk`, `Debt`, `Psychology`, and `Wealth`.
2. `frontend/src/lib/quoteSanctuary.ts`
   - Pure, zero-backend, Node-testable helper module:
     - `QuoteCadence = "idle_30m" | "every_open" | "off"`
     - `QUOTE_CADENCE_STORAGE_KEY = "artha_quote_cadence_v1"`
     - `QUOTE_SEEN_STORAGE_KEY = "artha_quote_seen_v1"`
     - `LAST_ACTIVE_AT_STORAGE_KEY = "artha_last_active_at_v1"`
     - `IDLE_THRESHOLD_MS = 30 * 60 * 1000`
     - `ARTHA_PREVIEW_QUOTE_EVENT = "artha:preview-quote"`
     - `shouldShowQuoteSanctuary({ cadence, isColdStart, lastActiveAtMs, nowMs })`
     - `pickNextQuote(quotes, seenIds, rng?)`
     - Safe `localStorage` getters/setters (`getStoredQuoteCadence`, `setStoredQuoteCadence`, `getSeenQuoteIds`, `setSeenQuoteIds`, `getLastActiveAtMs`, `setLastActiveAtMs`).
3. `frontend/src/lib/useQuoteSanctuary.ts`
   - Client-safe lifecycle hook keeping `AppShell.tsx` lean:
     - All `localStorage` reads and initial cold-start check gated inside `useEffect` (SSR & static-export hydration-safe).
     - Tracks `artha_last_active_at_v1` on `visibilitychange` (`hidden`), `pagehide`, and `dismiss`.
     - Re-evaluates `shouldShowQuoteSanctuary` when `visibilitychange` returns to `visible`.
     - Listens for `ARTHA_PREVIEW_QUOTE_EVENT` to open immediately with the next unseen quote.
4. `frontend/src/components/QuoteSanctuary.tsx`
   - Portaled full-screen overlay (`createPortal(..., document.body)`, `fixed inset-0 z-[80]`, `data-no-tab-swipe="true"`, safe-area padded).
   - Dark (`#090B10` + subtle emerald/amber radial aura) and Light (`#F6F7F9` + warm parchment/emerald glow) with WCAG AA (`>= 4.5:1`) contrast.
   - Editorial layout: `ARTHA · MONEY WISDOM` eyebrow + topic pill, `font-serif` quote, `1px` hairline divider, uppercase tracked author attribution.
   - Framer Motion `drag="x"` horizontal swipe (`> 72px` or `|velocity.x| > 350`) with `navigator.vibrate?.(10)`, `useReducedMotion()` opacity fallback, `Copy` quote button (with `Copied` feedback + WebView fallback), and `Swipe to enter →` button (`>= 44px` touch targets).
   - Registered on global back-stack via `useBackLayer(open, onDismiss, "artha-quote-sanctuary", 50)` + `Escape` fallback.
5. `frontend/tests/quoteSanctuary.test.mjs`
   - Unit & static contract tests covering cadence rules, non-repeating cycle + reset, bank size/uniqueness/topic validity/0 UTF-8 mojibake, `QuoteSanctuary.tsx` contract assertions, and `sw.js` version bump.

## Files to Modify
1. `frontend/src/components/AppShell.tsx`
   - Call `useQuoteSanctuary()` and render `<QuoteSanctuary />`.
2. `frontend/src/components/sync/AppUpdatesPanel.tsx`
   - Add **Launch Quote Sanctuary** card with 3-option segmented selector (`30m Idle` | `Every Open` | `Off`, `min-h-[40px]`, `navigator.vibrate?.(10)`) and `Preview Quote` button (`min-h-[44px]`) dispatching `ARTHA_PREVIEW_QUOTE_EVENT`.
3. `frontend/src/app/globals.css`
   - Add `@layer components` `.quote-sanctuary-*` theme rules with explicit `html.light` overrides.
4. `frontend/public/sw.js`
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` from `fintrack-pwa-v77` to `fintrack-pwa-v78` (keeping `fintrack-mascot-v1` untouched).
5. `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc`
   - Update baseline SW reference from `fintrack-pwa-v77` to `fintrack-pwa-v78` and keep both files byte-identical.

## Schema / Offline / Edge Cases
- Zero backend, SQLite, or Dexie schema changes; zero network requests.
- Invalid or corrupted `localStorage` values gracefully fall back to `"idle_30m"`, empty `seenIds`, and `null` `lastActiveAtMs`.
- If a quote is seen during preview or cold start, `seenIds` persists cleanly and resets when exhausted without immediately repeating the last quote when resetting if `quotes.length > 1`.
- Android back-stack priority `50` ensures the Quote Sanctuary dismisses ahead of modals (`18–35`) and select/tooltips (`40`).
- Clipboard copy falls back gracefully inside Android WebView when `navigator.clipboard.writeText` is unavailable.
