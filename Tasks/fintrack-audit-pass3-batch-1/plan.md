# Plan: fintrack-audit-pass3-batch-1

## Goal
Resolve Pass 3 Audit Batch 1 (`B1`, `B2`, `Q1`, `R1`, `S1`, plus the mascot cache coupling risk from §3) with minimal, surgical diffs and automated unit verification.

## Files to Modify
1. `frontend/src/components/AiBriefingRenderer.tsx`
   - **B1:** Tighten `listStart`, list-continuation, orphaned-bullet, and paragraph-break regexes to require whitespace after list markers (`^(\s*)(?:([-*•])\s+|(\d+)[.)]\s+)(.*)$`). Render a bold-only / Executive Takeaway opening line as a clean callout block.
   - **Q1:** Tighten signed-percentage split regex so ranges like `10-15%` never split `-15%` into a negative badge, while `(-15%)`, `-5.2%`, and `+12.4%` still produce badges.
   - Export `parseMarkdownBlocks` and `splitPnlBadgeTokens` so Node verification imports production code directly.
2. `frontend/src/lib/aiContextBuilder.ts`
   - **B2:** Export `pickLatestGoalLog(logs)` sorting by valid `updatedAt` descending (falling back to `logs[0]`) and replace `logs[logs.length - 1]`.
   - **S1:** Add `QUERY_STOPWORDS` and filter stopwords in exported `tokenizeQueryEntities(question)`.
3. `frontend/src/lib/aiAdvisor.ts`
   - **S1:** Export `AiCancelledError` and `isAiCancelledError(err)`. Replace every `new Error("Request cancelled.")` with `new AiCancelledError()`.
4. `frontend/src/components/HomeCommandCenter.tsx`
   - **S1:** Handle `controller.signal.aborted || isAiCancelledError(err)` silently in `handleAskAi` without setting `aiError`.
   - **R1:** Capture `latestFxRateInr` from strategy summaries in `telemetry` and forward it into `arthaTelemetryInput`.
5. `frontend/src/lib/arthaMascotEngine.ts`
   - **R1 (Offline-First):** Define `STALE_PENDING_SYNC_THRESHOLD = 25`; remove routine `pendingSyncCount >= 5` and `(!isOnline && pendingSyncCount > 0)` from `"alert"`, and replace `pendingSyncCount > 0 || !isOnline` in `"cautious"` with `pendingSyncCount >= STALE_PENDING_SYNC_THRESHOLD`.
   - **R1 (Currency Integrity):** Add `latestFxRateInr?: number | null` to `ArthaTelemetryInput` and `DEFAULT_USD_INR_FX_RATE = 84`. Convert `usNetPnl` to INR before summing with `inNetPnl`.
6. `frontend/src/lib/arthaMascotPools.ts`
   - **R1 (Light-Mode Guard):** Move `if (!ctx.isDarkMode) merged.delete("night-owl");` outside `if (ctx.roamAmbient && mood === "calm")` so it applies to every mode/context.
7. `frontend/src/components/tools/StrategyLedgerTool.tsx`
   - **S1:** Add 4-second auto-reset `confirmDeleteTradeTimerRef` with unmount cleanup (matching `CardsVaultView.tsx`) and clear timer on confirm/deck switch.
8. `frontend/public/sw.js` & `frontend/src/components/ArthaMascot.tsx`
   - **§3 Cache Coupling:** Add persistent `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` preserved across SW activations, checked in `matchFromCaches()`, and used for `/mascot/` runtime requests without `MAX_RUNTIME_ENTRIES = 60` eviction.
   - Bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v61"` / `"fintrack-pwa-v61-runtime"`.
9. `.agent`/`.cursor` paired docs
   - Update `fintrack-pwa-v60` -> `fintrack-pwa-v61` while preserving byte-equality.

## Edge Cases & Schema Impact
- No Dexie/SQLite schema migrations required.
- Offline-first behavior improves: normal offline edits no longer falsely show `"cautious"`/`"alert"`, and warmed mascot poses survive both SW cache bumps and runtime entry eviction.
- Verification script tests production logic directly using Node 24 TypeScript execution.
