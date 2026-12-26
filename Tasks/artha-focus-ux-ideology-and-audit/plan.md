# Plan: `artha-focus-ux-ideology-and-audit`

## Goal
Evolve FinTrack / Artha's permanent UX ideology from a rigid `<= 3 hops everywhere` rule to a **Focus-First, CRED & Duolingo-Grade Two-Speed Attention Model**, synchronize both `.agent/` and `.cursor/` rules/skills, and deliver a strictly read-only, line-referenced screen-by-screen de-clustering audit with safe modular split boundaries and Wallet Subscriptions insertion points.

## Scope Guardrail
- **Loop 1 is strictly docs/rules/skills + `Tasks/artha-focus-ux-ideology-and-audit/`.**
- Zero edits to `frontend/src/*`, `frontend/public/*`, `frontend/android/*`, or `backend/*`.

## Files Created / Modified
### Modified (Synced Pairs)
1. `.agent/rules/fintrack-ux-ideology.md`
2. `.cursor/rules/fintrack-ux-ideology.mdc` (preserving `alwaysApply: true` YAML frontmatter; body byte-identical to `.agent/` copy)
3. `.agent/skills/fintrack-ui-ux-audit/SKILL.md`
4. `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (SHA-256 byte-identical to `.agent/` copy)

### Created (Audit & Validation Artifacts)
5. `Tasks/artha-focus-ux-ideology-and-audit/plan.md`
6. `Tasks/artha-focus-ux-ideology-and-audit/audit-report.md`
7. `Tasks/artha-focus-ux-ideology-and-audit/validation-packet.md`

## Baseline Read-Only Audit Scope (17 Components)
- `AppShell.tsx`, `HomeCommandCenter.tsx`, `ArthaMascot.tsx`, `AiBriefingRenderer.tsx`
- `CardsVaultView.tsx`, `ModesOptimizerView.tsx`
- `DashboardView.tsx`, `RotaryCategoryDialer.tsx`, `CategoryChart.tsx`, `TagColorModal.tsx`
- `FinanceToolsView.tsx`, `tools/StrategyLedgerTool.tsx`, `tools/DailyLedgerTool.tsx`, `tools/GoalProfilesView.tsx`, `tools/LoanProfilesSection.tsx`, `tools/RealValueProjectorView.tsx`
- `SyncExportView.tsx`

## Baseline Versions Checked (Unchanged)
- `frontend/public/sw.js`: `CACHE_NAME = "fintrack-pwa-v71"`
- `frontend/src/lib/version.ts`: `FINTRACK_CLIENT_VERSION = "2.0.0"`
- `frontend/android/app/build.gradle`: `versionCode 2`, `versionName "2.0.0"`
- `frontend/src/lib/db.ts`: Dexie `v9` (`storesV9`)

## Verification Plan
- Verify SHA-256 / body byte-identity of `.agent/` vs `.cursor/` rule and skill pairs, plus `alwaysApply: true` in `.mdc`.
- Run UTF-8 mojibake scan across all 7 created/modified files (`0` accidental hits).
- Run `git status` & `git diff --stat` confirming zero changes under `frontend/src/` or `backend/`.
