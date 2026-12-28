# Artha Focus Batch 3B — Validation Packet

**Batch:** `artha-focus-batch-3b-tools-calculators` (Final Batch of `Tasks/artha-focus-ux-ideology-and-audit/audit-report.md`)  
**UX Standard:** FinTrack / Artha UX Ideology v3.0 (Two-Speed Attention Model)  
**SW Baseline:** `fintrack-pwa-v76` / `fintrack-pwa-v76-runtime` (`fintrack-mascot-v1` untouched)  
**Schema / Backend Impact:** Zero backend, SQLite, or Dexie `v10` schema changes.

---

## 1. Line-Count Reduction Summary

| File | Before | After | Delta |
|---|---:|---:|---:|
| `frontend/src/components/FinanceToolsView.tsx` | **3,671** | **773** | **−2,898 (−78.9%)** |

**Extracted Modules under `frontend/src/components/tools/`:**

| New Module | Lines | Responsibility |
|---|---:|---|
| `toolRegistry.ts` | 216 | Tool metadata (`TOOL_TABS`), `CALCULATOR_SEGMENTS`, `ActiveTool`/`TenureUnit`/`MobileToolStage`/`CalculatorViewMode` types, `sessionStorage`/`localStorage` keys, presets, `normalizeToolOrder`, `stageToViewMode`, `parsePositiveNumber`, `triggerHaptic` |
| `toolGuides.ts` | 143 | Updated contextual `GUIDE_BY_TOOL` copy matching Tool Index, segmented views, and stepped wizards |
| `ToolReorderSheet.tsx` | 129 | Portaled `<BottomSheet>` reorder UI (`useBackLayer` priority `30`) with `>= 40px` pin/up/down/reset/done controls |
| `EmiCalculatorTool.tsx` | 720 | EMI inputs, result card, collapsible pinned-column amortization schedule (`Yearly`/`Monthly`, `sticky left-0` + `data-scroll-x="true"`), and `<LoanProfilesSection />` |
| `SipCalculatorTool.tsx` | 720 | SIP / Step-Up SIP / Lumpsum inputs, inflation-adjusted toggle (`>= 40px` switch hitbox), result card, pinned-column projection table, and Strategy Quick Compare |
| `SwpCalculatorTool.tsx` | 494 | SWP inputs, result card, pinned-column withdrawal schedule, and Runway Stress Test (`-2%` / Base / `+2%`) |
| `PrepayVsInvestTool.tsx` | 480 | Prepay vs. Invest inputs, verdict + side-by-side comparison cards, breakdown detail, and Return Spread Sensitivity |

---

## 2. Exact `file:line` Changes

### A. Tools Hub & Orchestrator (`frontend/src/components/FinanceToolsView.tsx`)
- **`FinanceToolsView.tsx:164-175`** — `useBackLayer` registration with dynamic `finance-tools-stage:${activeTool}:${mobileStage}` (`priority = 10`) unwinding calculator views cleanly back to `params` → `slider` (Tool Index).
- **`FinanceToolsView.tsx:423-478`** — Replaced stacked double headers with calm mobile Index header (`Reorder` + `GuideToggleButton compact`) and focused workspace header (`← Tools` + icon/title + `FavoriteStarButton` + `GuideToggleButton compact`).
- **`FinanceToolsView.tsx:485-527`** — Single segmented view bar (`CALCULATOR_SEGMENTS[activeTool]`, `layoutId="calc-stage-pill"`, `min-h-[40px]`, `prefers-reduced-motion` aware) replacing repeated 4-way edge hint strips across calculators.
- **`FinanceToolsView.tsx:529-574`** — Calm mobile 2-column Tool Index grid (`4×2` balanced layout, zero orphans, respects saved `toolOrder`, `FavoriteStarButton`, and last-active border highlight) replacing the stacked 8-chip strip + swipe card + arrows/dots carousel.
- **`FinanceToolsView.tsx:577-611`** — Preserved desktop `lg:` horizontal pill `role="tablist"` bar and `Silk Page` transitions (`prefers-reduced-motion` aware).
- **`FinanceToolsView.tsx:763-770`** — Extracted `<ToolReorderSheet />`.
- **State Continuity:** Preserved `localStorage` `fintrack_tools_order_v1`, `sessionStorage` `fintrack_tools_state_v1` (including legacy `mobileStage` values `"slider" | "params" | "output" | "left" | "right"`), and URL query params (`?tool=...&action=log&ticker=...&today=1`).

### B. Loan Profiles (`frontend/src/components/tools/LoanProfilesSection.tsx`, `972` lines)
- **`LoanProfilesSection.tsx:48-52, 151, 678-969`** — Moved inline 9-field editor into a portaled **Duolingo 3-Step `<BottomSheet>` Wizard** (`loan-profile:step-${step}`, `priority = 22`):
  1. **Loan Basics** (`name`, `principal`, `rate`, `tenure`, `scheduleView`)
  2. **Custom Prepayments** (scheduled prepay chips with `min-h-[40px]` remove buttons + Month/Amount/Add Prepayment controls)
  3. **Parked Cash Pool** (`parkedPool`, `parkReturn`) → **Save Profile**
- **`LoanProfilesSection.tsx:386-412`** — Decluttered `360px` profile pills into a calm horizontal selector strip (single `min-h-[40px]` tap target per profile).
- **`LoanProfilesSection.tsx:425-486`** — Active profile hero card surfaces `Load into EMI`, `Edit`, and 2-tap `Delete` confirm (`handleDeleteProfile` at `:239`). Preserved Dexie `loan_profiles` CRUD, LAN sync, parked-pool tradeoff card, and balance trajectory SVG chart.

### C. Goal Profiles (`frontend/src/components/tools/GoalProfilesView.tsx`, `1,168` lines)
- **`GoalProfilesView.tsx:382-421`** — Separated **Goal Tracker | Quick Calculator** via top segmented switcher (`layoutId="goal-subtab-pill"`, `min-h-[40px]`), stopping two unrelated apps from stacking vertically.
- **`GoalProfilesView.tsx:143-150`** — Registered `goal-profile-form` (`priority = 20`), `goal-form:step-${goalStep}` (`priority = 22`), and `goal-checkin-sheet` (`priority = 25`) via `useBackLayer`.
- **2-Step Goal Setup Wizard:** Step 1 (**Goal Target**: `title`, `targetAmt`, `years`) → Step 2 (**Starting Position**: `currentVal`, `activeInvest`, conditional `monthlySip`) → **Save Goal**.
- **Profile Pills & Calm Goal Cards:** Horizontal single-target profile pills (`name (count)`) with active-profile `Rename` and 2-tap `Delete` controls on the summary card; profile create/rename moved to `<BottomSheet>`; per-goal annual check-in input and history log moved into a `<BottomSheet>`.
- Preserved Dexie `goal_profiles` & `goals` mutations, LAN sync, `calculateGoalPlanner`, and `Save to {profile}` prefill into Step 1 of the Goal Wizard.

### D. Real Value Projector (`frontend/src/components/tools/RealValueProjectorView.tsx`, `800` lines)
- **`RealValueProjectorView.tsx:28-46, 237-262`** — Switched asset picker to a balanced **1-column card stack** for all 5 asset classes (zero orphan 5th grid cell at `360px`).
- **`RealValueProjectorView.tsx:116, 265-404`** — Implemented **Duolingo 3-Step Guided Input Flow** on mobile (`real-value:step-${inputStep}`, `priority = 12` so Back unwinds `3 → 2 → 1` before exiting the tool): (1) Pick Asset Class, (2) single Value input + single Horizon slider (`#rv-years-slider`, `1–50 yrs`, no duplicated controls), (3) Inflation & Asset Rate → `View Result`. Desktop (`lg:`) shows all 3 blocks calmly side-by-side.
- **`RealValueProjectorView.tsx:605`** — Merged duplicated desktop/mobile SVG chart blocks into **1 single responsive `<svg>`** (`<svg` count verified = `1`).
- **`RealValueProjectorView.tsx:670-733`** — **Cross-Asset Reality Check** now renders on **both mobile (Breakdown tab) and desktop**.
- **Duplicate Edge Buttons Removed:** Verified `0` occurrences of `Output →` / `← Output`.
- **`RealValueProjectorView.tsx:735-753`** — Retained pinned-column breakdown table (`sticky left-0` + `data-scroll-x="true"`).

### E. Service Worker & Rule/Skill Baseline Sync
- **`frontend/public/sw.js:1-3`** — Bumped `CACHE_NAME` / `RUNTIME_CACHE_NAME` to `"fintrack-pwa-v76"` / `"fintrack-pwa-v76-runtime"`; kept `MASCOT_CACHE_NAME = "fintrack-mascot-v1"` untouched.
- **Byte-Identical `.agent/` ↔ `.cursor/` Sync:**
  - `.agent/rules/fintrack-ux-ideology.md` ↔ `.cursor/rules/fintrack-ux-ideology.mdc` (`L54`) — SHA-256 `419D6A6D05506435F34A9BC4C459D18B24DBAD5FF2F4D204D7FB7992286C9375`
  - `.agent/skills/fintrack-ui-ux-audit/SKILL.md` ↔ `.cursor/skills/fintrack-ui-ux-audit/SKILL.md` (`L24`, `L73`) — SHA-256 `71DD825A19794E8A3AC134F7EE91B57F951E26E01AA47B4DAB7F11476631BB9D`

---

## 3. Automated Verification Results

| Check / Command | Result |
|---|---|
| `node --check frontend/public/sw.js` | **PASS** (exit 0) |
| `npx tsc --noEmit` (in `frontend/`) | **PASS** (exit 0, 0 errors) |
| `node --test tests/subscriptions.test.mjs tests/bottomSheetDrag.test.mjs tests/odometerNumber.test.mjs tests/shellHydrationSyncPolish.test.mjs` | **PASS** (22/22 pass, 0 fail, 169.7 ms) |
| `npm run build` (web, Next.js 16.5.1 Turbopack) | **PASS** (9/9 static routes) |
| `$env:CAPACITOR_BUILD="1"; npm run build` | **PASS** (9/9 static routes) |
| `npx cap sync android` | **PASS** (`0.163s`) |
| UTF-8 mojibake scan across all 16 touched files | **PASS** (`0` accidental hits) |
| Static sub-40px `<button>` / `<input>` scan across `/tools` | **PASS** (`0` hits) |
| `RealValueProjectorView.tsx` `<svg>` & edge-button audit | **PASS** (`1` `<svg>`, `0` `Output →`/`← Output`) |
| Table audit (`Emi`, `Sip`, `Swp`, `RealValue`) | **PASS** (`data-scroll-x="true"` + `sticky left-0` on every table) |
| `.agent/` ↔ `.cursor/` SHA-256 parity | **PASS** (both pairs exact match) |

---

## 4. `360px` Dark & Light Manual Checklist

1. **Tool Index & Back Unwinding (`/tools` at `360×800`, Dark + Light):**
   - Confirm 2-column balanced 8-card grid (`4×2`, no clipped titles or overlapping `★` star buttons).
   - Tap `Reorder`, move a tool up/down/pin-to-top, close, reload — confirm saved `toolOrder` persists.
   - Open `EMI & Loans` → confirm single `← Tools` header + 4-pill segmented bar (`Inputs | Result | Breakup | Profiles`) fit on one row with zero wrapping.
   - Navigate `Inputs → Result → Breakup` and press Android Back / `Escape` repeatedly — confirm step-by-step unwinding back to Tool Index.
2. **EMI Amortization & Loan Profiles 3-Step Wizard:**
   - Expand `Amortization Schedule`, toggle `Yearly` / `Monthly`, scroll horizontally — confirm `Year`/`Month` pinned left column is opaque in both Light and Dark mode with no bleed-through.
   - Open `Profiles` → confirm calm single-target selector pills + `Edit` / 2-tap `Delete` buttons on the hero card.
   - Tap `New Profile` → step through **Loan Basics → Custom Prepayments → Parked Cash Pool**; verify hardware Back unwinds `3 → 2 → 1 → close`; save and confirm `Load into EMI` populates values + custom prepayments.
3. **SIP, SWP & Prepay vs. Invest:**
   - Verify single segmented bar (`Inputs | Result | Table/Schedule/Breakdown | Compare/Stress/Sensitivity`) shows zero duplicate top/bottom edge hints.
   - Toggle SIP `Inflation-Adjusted` switch (`>= 40px` hitbox) and verify Light/Dark contrast on projection table and Compare cards.
4. **Goal Profiles 2-Step Wizard & Check-In Sheet:**
   - Switch between `Goal Tracker` and `Quick Calculator` via top segmented pill bar — confirm they no longer stack vertically.
   - Tap `Save to <Profile>` from Quick Calculator → verify 2-step Goal Wizard opens prefilled at Step 1; complete Step 2 and save.
   - Tap `Yearly Update` on a goal card → confirm `<BottomSheet>` opens with update form + scrollable check-in history log; verify 2-tap delete confirm on both profile and goal.
5. **Real Value Projector 3-Step Flow & Single Chart:**
   - Confirm all 5 asset classes render cleanly in a 1-column list (zero orphan 5th cell at `360px`).
   - Confirm Step 2 has one Value input + one Horizon slider (`1–50 yrs`), and Back unwinds `3 → 2 → 1 → Tool Index`.
   - Open `Result` and `Breakdown` on mobile and full view on desktop — confirm Nominal vs. Real SVG chart renders crisply in Dark and Light modes, and Cross-Asset Reality Check appears on **both** mobile and desktop.
6. **PWA & `sessionStorage` Continuity:**
   - Switch tabs (`/tools` → `/expenses` → `/tools`) and verify active tool, inputs, and view stage are preserved.
   - Confirm installed PWA picks up `fintrack-pwa-v76` on reload and keeps Artha mascot cache (`fintrack-mascot-v1`).

---

## 5. Trade-offs / Open Questions for Review

- **Legacy `mobileStage` Key Values:** Kept the persisted `sessionStorage` union strings (`"slider" | "params" | "output" | "left" | "right"`) inside `toolRegistry.ts` and mapped them via `stageToViewMode()` so existing user sessions never break across the upgrade.
- **Desktop `Quick Compare` / `Stress Test` / `Sensitivity` Visibility:** In the extracted calculator components (`SipCalculatorTool`, `SwpCalculatorTool`, `PrepayVsInvestTool`), those analytical comparison cards are now visible on desktop (`lg:`) beneath the breakdown table as well as in the dedicated mobile segment — bringing full desktop/mobile analytical parity (matching `RealValueProjectorView`'s Cross-Asset Reality Check).
- **`RealValueProjectorView` Desktop Input Panel:** On desktop (`viewMode === "all"`), all 3 input sections render calmly in a single panel without stepper clicks, while mobile uses the 3-step Duolingo flow (`real-value:step-${inputStep}`).
- **`GoalProfilesView.tsx` Length (`1,168` lines):** Slightly over the ~1,000-line guideline solely because it houses the 2-step Goal Wizard, Profile Form sheet, Check-In sheet, Goal Tracker, and Quick Calculator in one cohesive file with zero duplicated state. Can be split further into `tools/goals/` later if desired.
