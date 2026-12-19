# Plan: fintrack-full-context-ai-agent

## Objective
Upgrade FinTrack's offline-first AI Advisor (`aiContextBuilder.ts`, `aiAdvisor.ts`, `HomeCommandCenter.tsx`, `AiBriefingRenderer.tsx`) to leverage all relevant Dexie v9 (`fintrack_local_db`) tables via a two-tier, intent-aware, budget-safe context builder while keeping the Home AI Briefing Stage clean, responsive, and compatible with Dark/Light themes and Android hardware back unwinding.

## Files to Modify
1. `frontend/src/lib/aiContextBuilder.ts`
   - Read all 12+ relevant Dexie v9 tables (`investment_strategies`, `strategy_trades`, `strategy_holdings_cmp`, `expenses`, `monthly_records`, `months_meta`, `credit_cards`, `payment_modes`, `notes_and_vouchers`, `loan_profiles`, `goals`, `goal_profiles`, `daily_ledgers`, `daily_ledger_entries`), filtering `is_deleted === 0` and respecting `updated_at` ordering/freshness.
   - Implement two-tier context builder (`buildFinTrackAiContext(options?)`):
     - **Tier 1 (Always-Present Executive Digest):** INR/USD portfolio totals, credit card limits/dues/utilization, voucher/cash liquidity & rules count, active month expenses (budget, paid, unpaid, core streak, dynamic payment modes), loans summary, goals summary, and daily ledger totals.
     - **Tier 2 (Intent-Matched Deep Slices):** Keyword + Dexie entity-name intent detection (`Portfolio`, `Cards`, `Vouchers`, `Expenses`, `Daily Ledger`, `Loans`, `Goals`) with smart coupling (e.g., cards + vouchers/payment modes; expenses + daily ledger) and balanced multi-domain fallback for broad questions.
   - Enforce `maxContextChars` (default `7500`) at whole-line boundaries with clean omission counters so context never truncates mid-line or mid-table.
   - Return `includedDomains` and `deepDomains` metadata for UI surfacing.
   - Strengthen `buildFinTrackSystemPrompt` to ground answers in Tier 1 + Tier 2 telemetry without falsely claiming recorded domains are missing or truncating Markdown tables.

2. `frontend/src/lib/aiAdvisor.ts`
   - Add optional `contextDomains?: string[]` and `contextDeepDomains?: string[]` to `AiChatTurn` (backwards-compatible with stored history).
   - Add `trimConversationHistoryForContext` helper to bound multi-turn history within `:free` model context limits.
   - Raise default `maxTokens` (`1600` concise / `2400` deep analyst) so multi-section Markdown tables complete cleanly without mid-table cutoff.

3. `frontend/src/components/AiBriefingRenderer.tsx`
   - Ensure `min-w-0 max-w-full` container safety on mobile viewports, `data-scroll-x="true"` horizontal table scroll wrappers, clean handling of optional code-fenced Markdown blocks, and `>= 40px` touch targets.

4. `frontend/src/components/HomeCommandCenter.tsx`
   - Pass `{ question, persona: aiConfig.systemPersona }` to `buildFinTrackAiContext`.
   - Use `trimConversationHistoryForContext(aiHistory)` when building OpenRouter messages.
   - Persist `contextDomains` / `contextDeepDomains` on saved `AiChatTurn` records.
   - Surface a subtle, theme-paired context indicator strip in the AI Briefing stage showing `Local Context ON/OFF` and the active domains (e.g., `Portfolio · Cards · Expenses · Goals`), keeping `<= 3 hops`, `tabular-nums`, and `fintrack:android-back` unwinding intact.

5. `frontend/public/sw.js`
   - Bump `CACHE_NAME` from `fintrack-pwa-v47` to `fintrack-pwa-v48`.

6. `Tasks/fintrack-full-context-ai-agent/validation-packet.md`
   - Document changed files, verification commands (`npx tsc --noEmit`, `npm run build`, `CAPACITOR_BUILD=1 npm run build`), manual desktop/Android checklist, and trade-offs.

## Storage, Offline-First & Edge Cases
- No Dexie schema version bump required; reads existing v9 tables cleanly.
- Empty tables report explicit `0` counts in Tier 1 rather than crashing or omitting sections.
- `custom_prepayments` and `value_logs` JSON strings in `loan_profiles` / `goals` are parsed defensively with `try/catch`.
- When `includeFinancialContext` is `false`, no local Dexie telemetry is sent and the UI displays `Local Context OFF`.
