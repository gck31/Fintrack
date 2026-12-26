# Validation Packet: `artha-focus-ux-ideology-and-audit`

## What Changed
- **Updated (Synced Rule Pair — Focus-First Two-Speed Attention Model v3.0):**
  - [.agent/rules/fintrack-ux-ideology.md](file:///d:/Projects/Fintrack/.agent/rules/fintrack-ux-ideology.md)
  - [.cursor/rules/fintrack-ux-ideology.mdc](file:///d:/Projects/Fintrack/.cursor/rules/fintrack-ux-ideology.mdc) (`alwaysApply: true` preserved; full file and body byte-identical)
  - Replaced blanket `<= 3 hops everywhere` with the **Two-Speed Attention Model** (`1–2` taps for daily muscle-memory actions; `1–2` focal points per screen with no artificial hop cap for creation, configuration, and deep analysis using Duolingo Stepped Flows, CRED Editorial Vertical Canvases, or Focused Sub-Screen Pushes).
  - Preserved all hard-won baselines: 5-tab centered bottom bar (`Wallet · Expenses · Home · Tools · Settings`), bottom-bar-only global tab switching, priority LIFO `backStack.ts`, portaled `<BottomSheet>` (`z-[70]`), `<FinTrackSelect>`, `<OdometerNumber>`, Dark + Light parity (`.keep-dark-card`), `tabular-nums`, `>= 40px` / `>= 44px` touch targets, `prefers-reduced-motion`, `navigator.vibrate?.(10)`, Dexie `v9` + SQLite LAN/Tailscale sync, and `sw.js` `fintrack-pwa-v71` baseline.
- **Updated (Synced Audit Skill Pair — v3.0, 7 Pillars):**
  - [.agent/skills/fintrack-ui-ux-audit/SKILL.md](file:///d:/Projects/Fintrack/.agent/skills/fintrack-ui-ux-audit/SKILL.md)
  - [.cursor/skills/fintrack-ui-ux-audit/SKILL.md](file:///d:/Projects/Fintrack/.cursor/skills/fintrack-ui-ux-audit/SKILL.md) (SHA-256 byte-identical)
  - Updated Pillar 1 to the **Two-Speed Attention Model** and added **Pillar 2: Visual Breathing Room & Cognitive Load Check** (`<= 2` focal groups above fold at `360px`, dense multi-field forms, cramped toolbars/switchers, and monolithic `> ~1,000–1,200`-line view files).
- **Created (Task Plan & Read-Only Audit Blueprint):**
  - [plan.md](file:///d:/Projects/Fintrack/Tasks/artha-focus-ux-ideology-and-audit/plan.md)
  - [audit-report.md](file:///d:/Projects/Fintrack/Tasks/artha-focus-ux-ideology-and-audit/audit-report.md) — covers all 17 components with exact verified `file:line` references, focal counts at `360px`, Form-to-Stepper candidates, exact `CardsVaultView.tsx` insertion points for `Cards · Wallets · Subscriptions`, and 3 recommended `fullstack-dev-loop` execution batches with safe modular split boundaries.
  - [validation-packet.md](file:///d:/Projects/Fintrack/Tasks/artha-focus-ux-ideology-and-audit/validation-packet.md) (this file)
- **Unchanged (Verified Read-Only):** Zero modifications to `frontend/src/*`, `frontend/public/*`, `frontend/android/*`, or `backend/*`.

## Verification Results
| Check | Command / Method | Result |
|---|---|---|
| Ideology rule byte-identity & `.mdc` frontmatter | Python `hashlib.sha256` + frontmatter split | **PASS** — `RULES_SHA_EQUAL: True`, `RULES_BODY_EQUAL: True`, `CURSOR_ALWAYS_APPLY: True`, `RULES_CRLF: False`, SHA-256 `ee341c64e15de3fcad49ea96411e250c0a4a487fe0d8113c2d345593f3826aac` |
| Audit skill byte-identity | Python `hashlib.sha256` | **PASS** — `SKILLS_SHA_EQUAL: True`, `SKILLS_CRLF: False`, SHA-256 `7eb5e8fc03e5e681b1f59746027a5b97fe89a0a5e2db35ac79d165d744561345` |
| UTF-8 mojibake scan | Python Unicode-escape regex scan across rules, skills, `plan.md`, `audit-report.md` (+ `validation-packet.md` check) | **PASS** — **0 accidental hits** (only expected literal example pattern on `SKILL.md:72`: ``(`Ã`, `â‚¹`, `Â·`, `â€”`, `\uFFFD`)`` preserved from v2.1) |
| Zero app-code edits | `git status --short -- frontend/ backend/` | **PASS** — Empty output (`0` files touched under `frontend/` or `backend/`) |
| Line-reference spot check | Direct `read_file` verification on `CardsVaultView.tsx` (`:328-345`, `:670-708`, `:1198-1265`), `ArthaMascot.tsx` (`:110-126`), `AppShell.tsx` (`:464-478`) | **PASS** — Exact match on every sampled line |

## Manual Review Checklist
1. Open [fintrack-ux-ideology.md](file:///d:/Projects/Fintrack/.agent/rules/fintrack-ux-ideology.md) and confirm the Two-Speed Attention Model phrasing matches how you want future Loops 2–4 implemented.
2. Review the **Per-Screen Attention & Density Scorecard** in [audit-report.md](file:///d:/Projects/Fintrack/Tasks/artha-focus-ux-ideology-and-audit/audit-report.md) and approve/reorder the 3 proposed `fullstack-dev-loop` execution batches.
3. Confirm the `Cards · Wallets · Subs` tab labels and single active-tab KPI recommendation in Section 3 (`CardsVaultView.tsx:1145-1248`) before starting the Subscriptions feature branch.
4. Decide whether `StrategyLedgerTool.tsx` should drop 3D `rotateY` flips in favor of flat focused sub-screens during Batch 3, or preserve the Book Flip motion idiom on desktop only.
5. Confirm whether Batch 1 (`AppShell` + `HomeCommandCenter` + `SyncExportView`) should execute first, or Batch 2 (`CardsVaultView` `Cards · Wallets · Subscriptions` readiness + `DashboardView`).

## Trade-offs & Open Questions
- **Tab Label Brevity vs. Full Word (`360px`):** Using `"Subs"` (`aria-label="Subscriptions"`) guarantees zero wrap/overflow alongside `"Cards"` and `"Wallets"` at `360px` with icons visible; alternatively hiding pill icons below `sm:` lets `"Subscriptions"` render verbatim in `text-[11px]`.
- **Book Flip & Rotary Dialer Motion Heritage:** The audit preserves `Book Flip` and `RotaryCategoryDialer` in the ideology as optional sensory idioms, while recommending calmer defaults on `360px` (collapsing/shortening the dialer hub and promoting flat sub-screens for Strategy Ledger mobile flows).
- **Existing `SKILL.md:72` Mojibake Examples:** Retained verbatim because they document the exact patterns future scans look for; they are not accidental encoding corruption.
- **No Build/Test Run Needed for Loop 1:** Since zero `frontend/` or `backend/` source files changed, TypeScript/Next/Docker builds and SW cache bumps (`fintrack-pwa-v71`) were intentionally skipped in Loop 1.
