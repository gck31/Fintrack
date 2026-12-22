# Validation Packet: fintrack-audit-pass3-batch-1

## What Changed

Resolved Pass 3 Audit Batch 1 (`B1`, `B2`, `Q1`, `R1`, `S1`, plus the §3 mascot cache coupling risk) with minimal, surgical diffs and bumped `sw.js` + paired `.agent`/`.cursor` baselines to `fintrack-pwa-v61`.

### Exact `file:line` Diffs

#### 1. `frontend/src/components/AiBriefingRenderer.tsx` (**B1 + Q1**, `+53 / -12`)
- `L16`: Added `callout` variant to `Block` union.
- `L23-L29`: Replaced loose `SIGNED_PCT_RE` with lookbehind-guarded `SIGNED_PCT_SPLIT_RE` (`(\([+-]\d+(?:,\d+)*(?:\.\d+)?%\)|(?<=^|[^\w])[+-]\d+(?:,\d+)*(?:\.\d+)?%)`) and exact matcher `SIGNED_PCT_EXACT_RE`; added `LIST_ITEM_RE` (`^(\s*)(?:([-*•])\s+|(\d+)[.)]\s+)(.*)$`), `BOLD_ONLY_LINE_RE`, and `TAKEAWAY_LEAD_RE`.
- `L58`: Exported `parseMarkdownBlocks` for direct Node unit verification.
- `L136-L145`: Opening bold-only line or `**Executive Takeaway...**` lead line now emits `{ type: "callout", text: trimmed }`.
- `L147, L156`: Switched `listStart` and loop list matcher to `LIST_ITEM_RE` (requiring whitespace after markers so `**bold**`, `-5% MoM`, and `3.5% return` never misparse as lists).
- `L169, L208`: Updated orphaned-bullet guard and paragraph-break regex to require whitespace after markers and accept `\d+[.)]`.
- `L224-L256`: Exported `splitPnlBadgeTokens(text)` and updated `renderWithPnlBadges` to use it so ranges like `10-15%` yield zero negative badges while `(-15%)`, `-5.2%`, and `+12.4%` render badges.
- `L438-L447`: Rendered `callout` blocks as a crisp emerald-accented Executive Takeaway container.

#### 2. `frontend/src/lib/aiContextBuilder.ts` (**B2 + S1**, `+81 / -3`)
- `L117-L181`: Added `QUERY_STOPWORDS` (`how`, `can`, `the`, `for`, `and`, `are`, `this`, `with`, `what`, `from`, `have`, `that`, `your`, `about`, `into`, etc.).
- `L185-L199`: Exported `tokenizeQueryEntities(question)` (filters stopwords) and added exported `pickLatestGoalLog(logs)` sorting by valid `Date.parse(updatedAt)` descending with `logs[0]` fallback.
- `L1020`: Replaced `logs[logs.length - 1]` with `pickLatestGoalLog(logs)`.

#### 3. `frontend/src/lib/aiAdvisor.ts` (**S1**, `+27 / -7`)
- `L107-L124`: Added exported `AiCancelledError` (`isCancelled = true`, `name = "AiCancelledError"`) and `isAiCancelledError(err)`.
- `L140, L149, L186, L227, L685, L693, L783-L785`: Replaced all generic `new Error("Request cancelled.")` throws/rejects with `new AiCancelledError()` (preserving typed cancellation on `params.signal?.aborted` catch paths).

#### 4. `frontend/src/components/HomeCommandCenter.tsx` (**S1 + R1**, `+10 / -0`)
- `L37`: Imported `isAiCancelledError` from `@/lib/aiAdvisor`.
- `L456, L469-L471, L538`: Captured `latestFxRateInr` from strategy summaries in `telemetry`.
- `L937-L939`: Handled `controller.signal.aborted || isAiCancelledError(err)` silently inside `handleAskAi`'s `catch` block so cancelling never calls `setAiError`.
- `L1090`: Passed `latestFxRateInr: telemetry.latestFxRateInr` into `arthaTelemetryInput`.

#### 5. `frontend/src/lib/arthaMascotEngine.ts` (**R1**, `+22 / -8`)
- `L196`: Added `latestFxRateInr?: number | null` to `ArthaTelemetryInput`.
- `L244-L245`: Exported `STALE_PENDING_SYNC_THRESHOLD = 25` and `DEFAULT_USD_INR_FX_RATE = 84`.
- `L407-L421`: Converted `usNetPnl` to INR using `latestFxRateInr` (or `DEFAULT_USD_INR_FX_RATE` fallback) before summing with `inNetPnl`.
- `L518-L533`: Removed routine `pendingSyncCount >= 5` and `(!isOnline && pendingSyncCount > 0)` from `"alert"` (so they don't shadow the threshold or mask offline-first moods), and changed `"cautious"` to check `t.hasSpendSpike || !t.isWithinBudget || t.pendingSyncCount >= STALE_PENDING_SYNC_THRESHOLD`.

#### 6. `frontend/src/lib/arthaMascotPools.ts` (**R1**, `+6 / -5`)
- `L143-L148`: Moved `if (!ctx.isDarkMode) merged.delete("night-owl");` outside `if (ctx.roamAmbient && mood === "calm")` so Light mode excludes `"night-owl"` across all modes and contexts.

#### 7. `frontend/src/components/tools/StrategyLedgerTool.tsx` (**S1**, `+14 / -0`)
- `L262-L268`: Added `confirmDeleteTradeTimerRef` with unmount cleanup `useEffect`.
- `L697, L707`: Cleared `confirmDeleteTradeTimerRef` on `stepDeck` and `selectStrategyDirect`.
- `L1057-L1063`: Armed a 4-second auto-reset timer when `confirmDeleteTradeId` is set and cleared it on confirm (matching `CardsVaultView.tsx`).

#### 8. `frontend/public/sw.js` & `frontend/src/components/ArthaMascot.tsx` (**§3 Cache Decoupling**)
- `frontend/public/sw.js`:
  - `L1-L3`: Bumped `CACHE_NAME` to `"fintrack-pwa-v61"`, `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v61-runtime"`, and added dedicated `MASCOT_CACHE_NAME = "fintrack-mascot-v1"`.
  - `L74, L80-L81`: Checked `MASCOT_CACHE_NAME` in `matchFromCaches()`.
  - `L169-L174`: Preserved `MASCOT_CACHE_NAME` during `activate` cleanup.
  - `L211-L217`: Extended `networkFirstWithFallback()` with optional `targetCacheName` and `maxEntries` (`null` disables eviction cap).
  - `L256-L262`: Routed `/mascot/` requests to `MASCOT_CACHE_NAME` with `maxEntries = null` so `MAX_RUNTIME_ENTRIES = 60` never evicts pose images.
- `frontend/src/components/ArthaMascot.tsx` (`L30, L386`): Replaced hardcoded `"fintrack-pwa-v60-runtime"` with `MASCOT_CACHE_NAME = "fintrack-mascot-v1"`.

#### 9. Paired Rule / Skill Baselines
- `.agent/rules/fintrack-ux-ideology.md:47` & `.cursor/rules/fintrack-ux-ideology.mdc:47`: `fintrack-pwa-v60` -> `fintrack-pwa-v61` (byte-identical).
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md:24,66` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md:24,66`: `fintrack-pwa-v60` -> `fintrack-pwa-v61` (byte-identical).

#### 10. New Verification Script
- `frontend/scripts/verify-pass3-batch1.mjs`: Node script using installed `typescript` compiler to transpile and assert production functions from `AiBriefingRenderer.tsx`, `aiContextBuilder.ts`, `aiAdvisor.ts`, `arthaMascotEngine.ts`, and `arthaMascotPools.ts` directly.

### Diff Stat
```
13 files changed, 254 insertions(+), 49 deletions(-)
+ 1 new file: frontend/scripts/verify-pass3-batch1.mjs
```

## Verification Results

| Check | Command | Result |
| --- | --- | --- |
| SW syntax | `node --check frontend/public/sw.js` | PASS |
| Unit checks | `node frontend/scripts/verify-pass3-batch1.mjs` | PASS (`PASS3_BATCH1_UNIT_CHECKS_OK`) |
| TypeScript | `npx tsc --noEmit` (in `frontend`) | PASS (exit `0`) |
| Web build | `npm run build` (in `frontend`) | PASS (compiled 62s, TS 12.4s, 9/9 static pages) |
| Capacitor build | `$env:CAPACITOR_BUILD="1"; npm run build` (in `frontend`) | PASS (compiled 17.7s, TS 15.6s, 9/9 static pages) |
| Android sync | `npx cap sync android` (in `frontend`) | PASS (`Sync finished in 4.255s`, `ALL_VERIFICATIONS_PASSED`) |
| UTF-8 mojibake scan | Python UTF-8 scan over all 14 modified/new files | PASS (`MOJIBAKE_HITS: 0`) |
| Paired doc byte-equality | Python `read_bytes()` comparison | PASS (`True` for both `.agent`/`.cursor` pairs) |

## Manual Test Checklist
1. **AI Executive Takeaway & Ranges (B1 + Q1):** Open Home → Ask Artha AI and verify an opening `**Executive Takeaway:** strong quarter` renders as a styled callout (no bullet, no stray `*`), and ranges like `10-15%` render as plain text while `(-15%)` and `-5.2%` render rose badges.
2. **AI Cancel Handling (S1):** Trigger an AI briefing and tap **Cancel** while loading. Confirm the spinner clears cleanly with no red error banner.
3. **Offline-First & Light-Mode Mascot (R1):** Turn off network connectivity with 1–2 unsynced edits and positive portfolio P&L — confirm Artha stays `"bullish"` (not `"cautious"`/`"alert"`). Switch to **Light** mode and open Favorites/Presenter menus — confirm `"night-owl"` never appears.
4. **Strategy Trade Delete Auto-Reset (S1):** Open Tools → Strategy Ledger → History, tap delete once on a trade entry so it arms `"Confirm"`, wait 4 seconds without tapping again, and confirm it automatically resets.
5. **Mascot Cache Decoupling (§3):** On web/PWA DevTools → Application → Cache Storage, confirm `fintrack-mascot-v1` is created separately from `fintrack-pwa-v61` and `fintrack-pwa-v61-runtime` and persists across SW updates.

## Trade-offs / Open Questions
- **Also relaxed `"alert"` sync checks in `arthaMascotEngine.ts`:** Previously `"alert"` checked `t.pendingSyncCount >= 5 || (!t.isOnline && t.pendingSyncCount > 0)` at higher priority than `"cautious"`. Leaving those in place would have made `pendingSyncCount >= STALE_PENDING_SYNC_THRESHOLD (25)` in `"cautious"` unreachable dead code and masked `"bullish"`/`"proud"` during routine offline edits.
- **Fallback FX rate:** `DEFAULT_USD_INR_FX_RATE = 84` is only used when `latestFxRateInr` is absent from strategy trade history; live trade FX rates always take precedence.
- **No APK / backend version bump:** Scope requested bumping `CACHE_NAME`/`RUNTIME_CACHE_NAME` to `fintrack-pwa-v61` and paired `.agent`/`.cursor` baselines only; `version.ts`, `build.gradle`, and `backend/app/main.py` were intentionally left untouched.
