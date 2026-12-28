# Artha Focus Batch 3B — Tools & Calculators Implementation Plan

**Goal:** Execute Batch 3B (final batch) of `Tasks/artha-focus-ux-ideology-and-audit/audit-report.md` under **UX Ideology v3.0 (Two-Speed Attention Model)** across `/tools`.

## Exact Files to Create
- `frontend/src/components/tools/toolRegistry.ts` — tool metadata, `ActiveTool` / `TenureUnit` / `CalculatorViewMode` types, `sessionStorage` + `localStorage` keys, `normalizeToolOrder`, presets, `parsePositiveNumber`, `triggerHaptic`.
- `frontend/src/components/tools/toolGuides.ts` — contextual per-tool guide copy (`GUIDE_BY_TOOL`).
- `frontend/src/components/tools/ToolReorderSheet.tsx` — portaled `<BottomSheet>` tool reorder dialog with `useBackLayer`.
- `frontend/src/components/tools/EmiCalculatorTool.tsx` — EMI inputs, result card, collapsible pinned-column amortization schedule (`sticky left-0` + `data-scroll-x="true"`), and `<LoanProfilesSection />`.
- `frontend/src/components/tools/SipCalculatorTool.tsx` — SIP / Step-Up / Lumpsum inputs, result card, pinned-column projection table, and quick compare cards.
- `frontend/src/components/tools/SwpCalculatorTool.tsx` — SWP inputs, result card, pinned-column withdrawal schedule, and runway stress test cards.
- `frontend/src/components/tools/PrepayVsInvestTool.tsx` — Prepay vs Invest inputs, verdict + side-by-side cards, breakdown details, and return spread sensitivity cards.

## Exact Files to Modify
- `frontend/src/components/FinanceToolsView.tsx` — slim orchestrator (`3,671` → ~420 lines): calm mobile 2-column Tool Index pushing into focused tool workspaces (`← Tools` header + `useBackLayer` unwinding), single segmented calculator view bar (`Inputs | Result | ...`), desktop `lg:` pill bar, `sessionStorage` continuity, URL query param handling.
- `frontend/src/components/tools/LoanProfilesSection.tsx` — Duolingo 3-step `<BottomSheet>` wizard (`loan-profile:step-${step}` via `useBackLayer`), calm horizontal profile selector strip + active-card `Edit` / 2-tap `Delete` actions, `>= 40px` touch targets.
- `frontend/src/components/tools/GoalProfilesView.tsx` — top segmented switcher (`Goal Tracker | Quick Calculator`), Duolingo 2-step Goal Setup `<BottomSheet>` wizard (`goal-form:step-${step}`), `<BottomSheet>` profile form & annual check-in + history sheet, calm horizontal profile selector strip with active-card `Rename` / 2-tap `Delete`.
- `frontend/src/components/tools/RealValueProjectorView.tsx` — Duolingo 3-step guided input flow (`real-value:step-${step}` via `useBackLayer`), 1-column 5-asset list (zero orphans at `360px`), single clean value input + horizon slider, single responsive SVG chart (merged desktop/mobile), Cross-Asset Comparison on both mobile and desktop, zero duplicate `Output →` / `← Output` buttons, pinned-column projection table.
- `frontend/public/sw.js` — bump `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v76"` / `"fintrack-pwa-v76-runtime"` (keep `fintrack-mascot-v1` untouched).
- `.agent/rules/fintrack-ux-ideology.md` & `.cursor/rules/fintrack-ux-ideology.mdc` — sync baseline `fintrack-pwa-v76` byte-identically.
- `.agent/skills/fintrack-ui-ux-audit/SKILL.md` & `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` — sync baseline `fintrack-pwa-v76` byte-identically.

## Storage, Schema & Offline Preservation
- Zero backend, SQLite, or Dexie `v10` schema changes.
- Preserve all `db.loan_profiles`, `db.goal_profiles`, `db.goals` mutations, `localStorage` `fintrack_tools_order_v1`, `sessionStorage` `fintrack_tools_state_v1` & `fintrack_real_value_state_v1`, `tabular-nums`, Dark/Light parity, `prefers-reduced-motion`, and `navigator.vibrate?.(10)`.
- Preserve legacy `mobileStage` values (`slider`, `params`, `output`, `left`, `right`) by mapping cleanly on hydration.
