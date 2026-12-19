# Validation Packet: `artha-rebrand-and-mascot-engine` (Post `learn-from-fix`)

## What Changed (Initial Loop + `learn-from-fix` Fixes)

### Brand & Display Name Updates (Zero Breaking Changes)
- [AppShell.tsx](file:///d:/Projects/Fintrack/frontend/src/components/AppShell.tsx): Visible brand `FinTrack` → `Artha`, subtitle `Wealth, with purpose.`. Legacy `.fintrack-shell`, `fintrack_theme`, and `fintrack:*` events preserved.
- [layout.tsx](file:///d:/Projects/Fintrack/frontend/src/app/layout.tsx), [manifest.json](file:///d:/Projects/Fintrack/frontend/public/manifest.json), [capacitor.config.ts](file:///d:/Projects/Fintrack/frontend/capacitor.config.ts), [strings.xml](file:///d:/Projects/Fintrack/frontend/android/app/src/main/res/values/strings.xml): Updated display name to **Artha** while keeping `com.fintrack.app`, `fintrack_local_db` (Dexie v9), and backend `/api/*` routes untouched.
- [aiContextBuilder.ts](file:///d:/Projects/Fintrack/frontend/src/lib/aiContextBuilder.ts) & [aiAdvisor.ts](file:///d:/Projects/Fintrack/frontend/src/lib/aiAdvisor.ts): Updated visible AI persona strings (`Artha AI`, `ARTHA LOCAL TELEMETRY`, `Artha telemetry`) and OpenRouter `X-Title: "Artha AI Advisor"` (both request paths). Storage keys, event names, and exported function names preserved.

### Finance Emotion Engine (`learn-from-fix` Issue #1)
- [arthaMascotEngine.ts](file:///d:/Projects/Fintrack/frontend/src/lib/arthaMascotEngine.ts):
  - Replaced naive `dayOfMonth >= c.bill_due - 1` with cyclic `computeDaysUntilDueDay(dueDay, refDate)` handling calendar month rollovers and short months (e.g., Dec 25 with `bill_due=5` → `11` days away, Feb 28 clamping `due=31` → `0`).
  - Recalibrated thresholds so typical mid-month unpaid bills and low-utilization card balances never starve `cautious`, `bullish`, `dip`, `proud`, or `calm`:
    - `urgent`: card due `<= 1` day (`amount_due > 0 && payment_status === 0`), utilization `>= 75%`, OR (`todayDayOfMonth >= 26 && unpaidCount > 0`).
    - `alert`: AI error, card due `2–5` days (`amount_due > 0 && payment_status === 0`), utilization `>= 45%`, `pendingSyncCount >= 5`, offline with pending edits, OR (`todayDayOfMonth >= 20 && unpaidCount > 0`).

### 16 Locked Artha Bunny Pose Slugs (`learn-from-fix` Issue #3)
- [arthaMascotPools.ts](file:///d:/Projects/Fintrack/frontend/src/lib/arthaMascotPools.ts):
  - Aligned `ARTHA_POSE_SLUGS` to the exact 16 locked slugs (2 dedicated poses per mood):
    - `calm`: `tea-ledger`, `night-owl`
    - `bullish`: `emerald-cheer`, `golden-sapling`
    - `proud`: `piggy-bank`, `voucher-hunter`
    - `thinking`: `ledger-detective`, `wifi-sync`
    - `alert`: `calendar-watch`, `pocket-watch`
    - `cautious`: `wallet-guard`, `long-receipt`
    - `dip`: `steady-umbrella`, `zen-breath`
    - `urgent`: `ringing-bell`, `spotlight-siren`
  - Preserved contextual boosts (`isDarkMode` → `night-owl`, `highVoucherBalance` → `voucher-hunter`, `isLanSyncing` → `wifi-sync`, `hasSpendSpike` → `long-receipt`) and zero back-to-back repeats across all 8 moods × 3 personas.

### Mascot Component & Settings Theme Parity (`learn-from-fix` Issues #2 & #4)
- [ArthaMascot.tsx](file:///d:/Projects/Fintrack/frontend/src/components/ArthaMascot.tsx):
  - Removed dynamic `key={\`artha-btn-${pokeTick}\`}` remount hack; tap-to-poke squish now runs via Framer Motion `useAnimationControls()`, preserving button focus, `<AnimatePresence mode="wait">`, and single `pickArthaPose` execution per tap.
  - Moved `cycleRef.current` and `lastSlugRef.current` writes out of render into `useEffect`.
  - Lifted `failedUrls` to a `Set<string>` in `ArthaMascot` so already-known missing WebP URLs never re-flash or re-fetch during pose/mood cycling.
- [globals.css](file:///d:/Projects/Fintrack/frontend/src/app/globals.css) & [SyncExportView.tsx](file:///d:/Projects/Fintrack/frontend/src/components/SyncExportView.tsx):
  - Added `.artha-persona-group`, `.artha-persona-pill`, and `.artha-persona-pill-active` inside `@layer components` with explicit Dark + `html.light` contrast overrides and `focus-visible` ring.

### Service Worker & Regression Tests
- [sw.js](file:///d:/Projects/Fintrack/frontend/public/sw.js): Bumped `CACHE_NAME` to **`fintrack-pwa-v50`** (with `.webp` offline caching enabled).
- [arthaMascot.test.mjs](file:///d:/Projects/Fintrack/frontend/tests/arthaMascot.test.mjs): Expanded to 7 test suites covering cyclic month-wrap due dates, short-month clamping, mood starvation regression checks, raw Dexie parsing, exact 16 locked slugs (2 per mood × 3 personas), non-repeating selection, and contextual boosts.

## Verification Results

| Command | Result | Notes |
| --- | --- | --- |
| `node --test tests/arthaMascot.test.mjs` | **PASS** (7/7) | 367.7ms; 0 failures |
| Node UTF-8 mojibake scan (`frontend/src/**/*.ts*`) | **PASS** | `MOJIBAKE_HITS=0` |
| `npx tsc --noEmit` | **PASS** | 0 errors |
| `npm run build` | **PASS** | Next.js 16.5.1 (Turbopack) built 8/8 routes |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** | Static export built 8/8 routes; `src/app/api` restored |
| `npx cap sync android` | **PASS** | Synced `out/` to Android assets in 5.546s |

## Manual Test Checklist
1. **Cyclic Mood Realism:** On `/`, verify mid-month unpaid bills with low card utilization and due dates `> 5` days away display `bullish`, `dip`, `proud`, or `calm` rather than getting stuck in `alert`/`urgent`.
2. **Tap-to-Poke Stability:** Focus the Artha mascot via keyboard or tap rapidly — verify spring squish replays smoothly, focus is retained, pose cycles with zero back-to-back repeats, and no image-flash occurs on missing Loop 2 WebPs.
3. **Settings Persona Contrast:** Toggle Dark and Light modes in `/sync` — verify the `Artha Companion Persona` radiogroup (`Solo Him · Aru` | `Solo Her · Tara` | `Couple · Aru & Tara`) has crisp border, text, hover, and active contrast.
4. **AI Persona Branding:** Ask a question in `Ask Artha AI` — confirm the response identifies as **Artha AI** and OpenRouter request headers send `X-Title: "Artha AI Advisor"`.
5. **Android Install Over Existing App:** Build APK and confirm launcher displays **Artha** while preserving all `com.fintrack.app` local Dexie data.

## Trade-offs / Open Questions
- **SW cache version:** Bumped `fintrack-pwa-v49` → `fintrack-pwa-v50` (started at `v48` on disk prior to Loop 1).
- **`MiniBotAvatar.tsx`:** Still retained unreferenced for minimal diff; safe to delete in Loop 2 once WebP assets land.
- **Learning Rule Gate:** Pending user choice (`project`, `global`, or `skip`) before appending to `.agents/rules/learned-mistakes.md` or `~/.gemini/config/rules/personal-stack.md`.
