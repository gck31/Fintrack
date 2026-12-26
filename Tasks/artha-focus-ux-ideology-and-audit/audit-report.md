# FinTrack / Artha Focus-First UX De-Clustering Audit Report

**Scope Audited (Strictly Read-Only):** All 17 active UI modules in `frontend/src/components/` (`AppShell.tsx`, `HomeCommandCenter.tsx`, `ArthaMascot.tsx`, `AiBriefingRenderer.tsx`, `CardsVaultView.tsx`, `ModesOptimizerView.tsx`, `DashboardView.tsx`, `RotaryCategoryDialer.tsx`, `CategoryChart.tsx`, `TagColorModal.tsx`, `FinanceToolsView.tsx`, `tools/StrategyLedgerTool.tsx`, `tools/DailyLedgerTool.tsx`, `tools/GoalProfilesView.tsx`, `tools/LoanProfilesSection.tsx`, `tools/RealValueProjectorView.tsx`, `SyncExportView.tsx`).  
**Baseline Verified:** `sw.js` `fintrack-pwa-v71` · `FINTRACK_CLIENT_VERSION = "2.0.0"` · Android `versionCode 2` / `versionName "2.0.0"` · Dexie `v9` (`storesV9`).  
**Overall Baseline Summary:** Zero application code was modified in Loop 1. Under the new **Two-Speed Attention Model (v3.0)**, FinTrack / Artha already nails tactile craft (`.liquid-glass`, `CelestialBackdrop`, `<BottomSheet>`, `<OdometerNumber>`, `<FinTrackSelect>`, haptics, offline-first Dexie), but **14 of 17 modules exceed the `<= 2` above-the-fold focal cap on `360px` viewports**, **8 forms pack `4–10` decisions onto a single screen**, and **7 view files are `93–211 KB` monoliths (`2,288–4,479` lines)**. Finding counts: **6 High** (critical crowding/touch/overflow/form friction), **14 Medium** (density, duplicated chrome, monolithic sprawl), **6 Low** (polish & micro-typography).

---

## 1. Per-Screen Attention & Density Scorecard (`360px` Mobile Viewport)

| Screen / Component | Size (Lines) | Current Focal Count Above Fold (`360px`) | Exact `file:line` Clutter Sources | Proposed 1–2 Focus Redesign |
|---|---:|---:|---|---|
| `AppShell.tsx` | 32 KB (`783`) | **4** persistent header controls + **5** nav tabs (**9** chrome controls) | Dense 56px mobile header (`AppShell.tsx:583-638`: brand + theme + non-interactive streak pill + sync pill); ambient top ribbon (`AppShell.tsx:436-444`); elevated center FAB competing with `layoutId` pill & Settings amber dot (`AppShell.tsx:665-715`); **2 overlapping toast stacks** (`AppShell.tsx:727-752`, `755-779`). | **CRED Editorial Vertical Canvas:** Keep brand + single combined Sync/Status pill in header; move Theme toggle & Streak details into `/sync` or a single profile sheet; merge toast stacks into one `z-[65]` queue. |
| `HomeCommandCenter.tsx` | 113 KB (`2,686`) | **8–10** (`roam`: header + search + thought + Artha + action row + 3 stacked KPI cards + 4 dock CTAs) | Stacked double headers (`AppShell.tsx:583` + `HomeCommandCenter.tsx:1312-1362`) duplicating online/pending state (`:1335-1341`); 3 full apps (`roam` `:1469`, `menu` `:1547`, `presenter` `:1923`) in one `<section>`; over-layered backdrop (`:1299-1310`, `:1377-1465`); 1-col stacked KPI cards (`:2353-2473`) pushing Quick Actions dock (`:2475-2517`) below fold; redundant `Sync Now` (`:2507-2516`); raw back-button listener (`:403-453`) instead of `backStack.ts`. | **CRED Editorial Vertical Canvas** (Home: compact greeting/search + serene Artha hero + 1 glanceable hero metric + 2 primary CTAs) + **Focused Sub-Screen Push** (push `presenter` AI Advisor `:1923-2345` to dedicated sub-screen/route; move `menu` orbital favorites below fold as a clean list). |
| `ArthaMascot.tsx` | 25 KB (`802`) | **2–3** (sprite + aura + `menu` mood pill + thought card) | Dual stacked attachments under sprite in `menu` mode (`ArthaMascot.tsx:781-799`: mood pill + `max-w-[280px]` thought card); ambiguous nested click semantics (card-wide `onPoke` `:97-100` wrapping action button `:114-123`); **`min-h-[32px]` action pill (`:119`)**. | **CRED Editorial Vertical Canvas:** Sprite + soft shadow only by default; show mood pill (`:781-788`) only on alert/urgent/thinking; raise thought action pill to `min-h-[40px]` and isolate tap target. |
| `AiBriefingRenderer.tsx` | 16 KB (`487`) | **2–5** (depends on reply: thoughts toggle + callout + heading + table + list) | Expanded `Thought Process` (`AiBriefingRenderer.tsx:335-339`) has no `max-h` cap; wide horizontal tables (`:386-435`) with `whitespace-nowrap` lack scroll affordance; bordered P&L badge spam (`:240-258`) inside dense `11px` cells (`:391`). | **CRED Editorial Vertical Canvas + Progressive Disclosure:** Show opening takeaway callout first, cap `Thought Process` to `max-h-48 overflow-y-auto`, use plain colored `tabular-nums` text inside tables, collapse secondary sections into accordions on mobile. |
| `CardsVaultView.tsx` | 110 KB (`2,615`) | **4–5** (Stage 0: header + dual-metric KPI + 2-pill tablist + summary strip + sealed envelope) | Dual desktop/mobile headers (`CardsVaultView.tsx:1063-1112`, `1114-1141`); mixed Credit + Voucher KPI card regardless of tab (`:1145-1199`); redundant summary strip (`:1322-1330`); gesture hints repeated 3× (`:557`, `:1474-1476`, `:1532-1538`); 8-section detail sheet (`:2094-2453`); 10-field Add Card sheet (`:2456-2609`). | **CRED Editorial Vertical Canvas** (single active-tab KPI + clean card list) + **Focused Sub-Screen Push** (Stage 3 Intel) + **Duolingo Stepped Flow** (3-step Add Card wizard). |
| `ModesOptimizerView.tsx` | 42 KB (`999`) | **3–4** standalone; **2 stacked control bars** when embedded | Embedded duplicate header + `GuideToggleButton` + truncated subtitle (`ModesOptimizerView.tsx:324-341`) directly below `CardsVaultView` tab bar; wallet cards pack badge + count + balance + updated + bar + CTA (`:444-565`); detail sheet nests `max-h-56` log scroll (`:957`) under SVG chart (`:736-943`). | **CRED Editorial Vertical Canvas** (fold `Add Wallet` into parent header CTA, remove duplicate embedded subtitle/guide) + **Focused Sub-Screen Push** for wallet detail/chart/history. |
| `DashboardView.tsx` | 106 KB (`2,492`) | **4–5** (header + stacked hero card + utility bar + active filters + dialer/list) | Hero card stacks 3 control rows + KPI + bar (`DashboardView.tsx:1124-1300`); utility bar squeezes Search + Filters + toggle on `360px` when `expenses.length > 50` (`:507`, `:1303-1373`); desktop row packs 10–12 tokens (`:823-984`); Settle sheet nests editable `max-h-64` list (`:2039-2188`). | **CRED Editorial Vertical Canvas** (compact month picker pill + calm hero KPI) + **Duolingo Stepped Flow** for Add Expense (`:2260-2371`) and Settle & Rollover (`:2039-2188`). |
| `RotaryCategoryDialer.tsx` | 32 KB (`892`) | **3** (category header + card list + sticky `180px` wheel) | Sticky `180px` wheel (`RotaryCategoryDialer.tsx:756-889`) consumes ~25–30% of `360px` height permanently; hub packs 4 micro-text lines (`:858-888`, down to `8px` `:885`); labels truncate at `max-w-[74px]` (`:177`); toggles `pb-24`/`pb-64` (`:647`). | **CRED Editorial Vertical Canvas:** Trim hub to 2 lines `>= 11px`; consider making wheel collapsible/drawer-triggered on short screens so cards breathe above fold. |
| `CategoryChart.tsx` | 7.8 KB (`184`) | **2** stacked cards inside Insights sheet (donut + bar list) | Donut legend caps at 6 pills (`CategoryChart.tsx:109`) while bar list shows all categories; nested `max-h-[260px] overflow-y-auto` (`:138`) inside `BottomSheet`; SVG wedges (`:71-89`) lack `tabIndex`/`aria-label`. | **CRED Editorial Vertical Canvas:** Donut summary + unified full bar list in normal flow (remove duplicate 6-chip legend and nested `max-h-[260px]` scroll). |
| `TagColorModal.tsx` | 10 KB (`307`) | **10–11** wrapping color dots per row across `N` rows | Exposes hex + 10 swatches + custom picker inline on every tag simultaneously (`TagColorModal.tsx:214-254`); `h-6 w-6` + `before:-inset-2` (`40px` hit box) at `gap-3.5` (`38px` pitch) causes **2px overlapping hit zones** (`:230`, `:243`). | **Focused Sub-Screen Push / Accordion Row:** Show clean pill list with color dot; tap a tag row to expand its 10 swatches + custom hex picker with proper spacing (`gap-4` or `44px` grid). |
| `FinanceToolsView.tsx` | 173 KB (`3,671`) | **5–6** (`slider` entry); **5–8** (`params`); **8+** (`output`) | Header + 3 buttons (`FinanceToolsView.tsx:922-956`) + `SectionGuide` (`:958-963`) + duplicate 8-chip strip (`:995-1016`) + swipe card (`:1018-1079`) + arrows/dots (`:1081-1124`); sticky topbar (`:1129-1200`); duplicate 4-way edge hints (`:165-234` + output footers `:1675-1712`, `:2339-2374`, `:2828-2863`, `:3309-3345`, `:3518-3553`); 24 buttons in Reorder sheet (`:3570-3668`). | **Focused Sub-Screen Push:** Replace duplicated chip strip + carousel + hidden 5-stage DOM with a clean vertical/2-col Tool Index pushing into dedicated calculator screens (`Inputs | Result | Details`), with **Duolingo Stepped Flow** on complex parameter sets. |
| `tools/StrategyLedgerTool.tsx` | 211 KB (`4,479`) | **7–8** (`overview` before `Log Action` CTA); **6+** (`holdings`); **7+** (`simulator`) | Top filter/action toolbar (`StrategyLedgerTool.tsx:1425-1492`); 4-badge header (`:1634-1663`); double KPI strip + budget/review block (`:1680-1918`) pushing `Log Action` (`:1920-1931`) below fold; 3D `rotateY` flips (`:1539-1551`, `:2528-2532`, `:2749-2753`); Simulator packs 4 charts + 2 sliders (`:2855-3569`); 10-field Action Sheet (`:3647-4212`) & 9-field Strategy Sheet (`:4215-4476`). | **CRED Editorial Vertical Canvas + Focused Sub-Screen Push:** Overview shows Name, Value, Net P&L, Budget bar, and `Log Action` above fold; push Holdings, History, and Simulator as clean sub-screens. Convert Action & Strategy sheets to **Duolingo Stepped Flow** (2–3 steps). |
| `tools/DailyLedgerTool.tsx` | 93 KB (`2,288`) | **4** (calendar: header + chips + 7×6 grid + summary) | Month header doubles with horizontal notebook chip strip (`DailyLedgerTool.tsx:1422-1444`); calendar cells pack day + amount + 3 icons + `9px` `+N` badge (`:319-475`, `:433`); day editor top bar packs 5 items (`:1670-1748`); inline quick-add squeezes amount + note + 2 buttons into ~300px (`:1895-1947`). | **Focused Sub-Screen Push** (refine existing pattern): Calendar shows Month Header + Grid + Summary chip only (drop redundant chip strip since popover shows notebook dots `:1368-1377`). Move `Add Field` + `Custom Category` into a `BottomSheet`. |
| `tools/GoalProfilesView.tsx` | 39 KB (`877`) | **6–7** (header + CTAs + 3-button profile pills + 2×2 KPIs + card 1) | 3 tap targets per profile pill (`GoalProfilesView.tsx:370-420`); Goal Tracker (`:324-787`) stacked directly above separate Quick Goal Calculator (`:789-874`); dense goal cards with inline check-in form (`:741-769`) & log box (`:771-780`); 4 `HelpTip` buttons (`:330`, `:720`, `:795`). | **CRED Editorial Vertical Canvas** (clean profile switcher + summary + cards pushing check-in/history to sheet) + **Focused Sub-Screen Push** for Quick Goal Calculator + **Duolingo Stepped Flow** for 6-field Goal Setup. |
| `tools/LoanProfilesSection.tsx` | 35 KB (`836`) | **5–6** (header + 2 CTAs + 3-button profile pills + summary + 2×2 KPIs) | 3-button profile pills with principal/rate strings (`LoanProfilesSection.tsx:361-412`); inline 9-field editor expands *above* simulation results pushing KPIs/chart off-screen (`:417-611`); unbounded prepay chips + inline adder (`:528-594`). | **CRED Editorial Vertical Canvas** (selected profile hero savings + verdict + chart) + **Duolingo Stepped Flow** (3-step `BottomSheet` for Loan Setup: Basics → Prepayments → Parked Pool). |
| `tools/RealValueProjectorView.tsx` | 35 KB (`835`) | **6–7** (`params`); **5** (`output` + detached footer bar) | 5-button asset grid leaves orphan button on `360px` (`RealValueProjectorView.tsx:250-269`); dual number+slider for horizon (`:309-327`); duplicated SVG chart blocks (`:499-577` desktop vs `:580-665` mobile); duplicate `Output →`/`← Output` buttons top & bottom (`:682-689`, `:741-750`, `:767-776`, `:820-830`); cross-asset comparison hidden on desktop (`:668`). | **Duolingo Stepped Flow** (Asset → Value & Horizon → Inflation & Rate) + **CRED Editorial Vertical Canvas** for Output (single responsive chart + expandable table + Cross-Asset card on both mobile & desktop). |
| `SyncExportView.tsx` | 107 KB (`2,427`) | **6+** (`sync` tab pushes `Sync Now` well below fold) | Double guidance chrome (`SectionGuide` `:1010-1028` + `VisualStepsDrawer` `:1129`, `:1729`, `:2020`, `:2116`, `:2218`); scrolling 5-tab bar (`:1030-1091`); Server URL card packs 6 controls + 3 banners (`:1138-1247`) above `Sync Now` (`:1354-1384`); **0 `BottomSheet`s** — Force Sync (`:1429-1467`) and Backup Pre-Check (`:2284-2379`) render inline mid-page. | **CRED Editorial Vertical Canvas + Focused Sub-Screen Push:** 5-row Settings menu with status pills pushing each section. On `Sync`, lead with **Status + `Sync Now`** above fold; push Server URL/QR/Key/Reconcile into `Connection Setup`. Promote Force Sync & Backup Pre-Check to `<BottomSheet>`. |

---

## 2. Form-to-Stepper Conversion Candidates (Duolingo Stepped Flows)

| Current Form / Sheet | Location (`file:line`) | Current Field Count | Proposed 2–3 Step Guided Flow (`backStack.ts` step unwinding) |
|---|---|---:|---|
| **Add Credit Card Sheet** | `CardsVaultView.tsx:2456-2609` | **10 fields** | Step 1: Card Identity & Metallic Finish (`name`, `network`, `category`, `theme`) → Step 2: Limits & Cycle (`limit`, `due`, `statementDay`, `dueDay`) → Step 3: Fee & Rewards (`annualFee`, `rewardSummary`). |
| **Log / Edit EOD Strategy Action** | `tools/StrategyLedgerTool.tsx:3647-4212` | **8 base (up to 10 conditional)** | Step 1: Action, Strategy & Ticker (`actionType`, `targetStrategy`, `ticker`, `sector`/Pick Holding) → Step 2: Size & Price (`dividendMode`, `qty`, `price`/`payout`) → Step 3: Date, FX (US-only) & Note. |
| **Add / Edit Strategy Configuration** | `tools/StrategyLedgerTool.tsx:4215-4476` | **9 fields** (3 duplicated chip+input) | Step 1: Identity (`name`, `market`, `sourceGroup`) → Step 2: Classification (`broker`, `strategyType`, `status`) → Step 3: Sizing & Review (`budget`, `perStock`, `reviewEndDate`). |
| **Loan Profile Create / Edit (Inline)** | `tools/LoanProfilesSection.tsx:417-611` | **9 fields + dynamic list** | Move out of inline flow into `<BottomSheet>`: Step 1: Loan Basics (`name`, `principal`, `rate`, `tenure`, `scheduleView`) → Step 2: Custom Prepayments (chips + adder) → Step 3: Parked Cash Pool (`parkedPool`, `parkReturn`). |
| **Add Expense Sheet** | `DashboardView.tsx:2260-2371` | **6 fields** | Step 1: What & How Much (`name`, `amount`) → Step 2: Category & Tier (`category`, `tier`) → Step 3: Payment Details (`paymentMode`, `wallet/remarks`). *(Keep 1-tap Mark Paid on main list!)* |
| **New / Edit Goal Sheet** | `tools/GoalProfilesView.tsx:484-595` | **6 fields** | Step 1: Goal Target (`title`, `targetAmt`, `years`) → Step 2: Starting Position (`currentVal`, `activeInvest`, conditional `monthlySip`). |
| **Settle & Rollover Sheet** | `DashboardView.tsx:2039-2188` | **2 KPIs + N inline rows** | Step 1: Month Summary (paid/remaining snapshot) → Step 2: Review Overrides (clean focused list of editable carry-forwards/archives) → Step 3: Confirm Rollover (`{selectedMonth} → {nextMonth}`). |
| **Real Value Projector Inputs** | `tools/RealValueProjectorView.tsx:236-418` | **5 fields** (grid + dual slider) | Step 1: Pick Asset Class (calm 1-col/2-col cards, no orphan) → Step 2: Value & Horizon → Step 3: Inflation & Asset Rate → Result Canvas. |
| **Finance Tools Calculator Params** | `FinanceToolsView.tsx:1293-1534` (EMI, 5), `1950-2216` (SIP, 5–6), `2573-2738` (SWP, 4), `3029-3189` (Compare, 4) | **4–6 fields per tool** | Optional 2-step progressive split (Core Inputs → Advanced/Prepay/Inflation Assumptions) while keeping instant preset chips for Speed-1 tweaks. |
| **Add Wallet / Voucher Sheet** | `ModesOptimizerView.tsx:571-648` | **2 fields + 7 presets** | Already calm — keep as single-step `<BottomSheet>` (polish preset-to-input flow). |
| **Connection Setup & AI Config** | `SyncExportView.tsx:1138-1247`, `1496-1646`, `1700-1995` | **6 controls (Sync URL/Key/QR) · 5 controls (AI)** | Split into focused sub-screens rather than multi-step wizards; promote `Confirm Force Sync` (`:1429-1467`) and `Backup Pre-Check` (`:2284-2379`) to portaled `<BottomSheet>` confirmations. |

---

## 3. Wallet (`/cards`) Readiness for `Cards · Wallets · Subscriptions`

Verified insertion points in `frontend/src/components/CardsVaultView.tsx` (zero edits made):

1. **Tab Union Type:** `CardsVaultView.tsx:332`
   - Current: `type WalletTab = "cards" | "vault";`
   - Upgrade to: `type WalletTab = "cards" | "vault" | "subscriptions";`
2. **Tab State Initialization:** `CardsVaultView.tsx:566` (`useState<WalletTab>("cards")`) — supports `"subscriptions"` automatically after type update.
3. **URL Query Param Read (`initial` + `popstate`):** `CardsVaultView.tsx:671-684` (`params.get("tab")` at `:674`, ternary at `:675`).
   - Map `tab === "vault" ? "vault" : tab === "subscriptions" || tab === "subs" ? "subscriptions" : "cards"`.
4. **URL Query Param Sync:** `CardsVaultView.tsx:686-694` (`switchWalletTab`, `replaceState` at `:691-692`).
   - Emit `"/cards?tab=subscriptions"` when `next === "subscriptions"`, `"/cards?tab=vault"` for `"vault"`, and `"/cards"` for `"cards"`.
5. **Back-Button Guard:** `CardsVaultView.tsx:704` (`if (walletTab !== "cards") return false;`)
   - Leave clean so `Subscriptions` registers its own `backStack.ts` entries for sheets/steppers without colliding with `Cards` Stage 0–2 unwinding.
6. **Header CTAs (Desktop & Mobile):**
   - Desktop: `CardsVaultView.tsx:1063-1112` (tab-branched CTAs `:1075-1110`) — add `walletTab === "subscriptions"` branch for `+ Add Subscription`.
   - Mobile: `CardsVaultView.tsx:1114-1141` (tab-branched CTAs `:1121-1139`) — add concise icon/label CTA for `+ Sub`.
7. **Combined Hero KPI Card:** `CardsVaultView.tsx:1145-1199`
   - Currently NOT tab-branched (always shows Credit + Voucher Cash). **Recommend switching to active-tab single hero KPI** (Cards: Due/Limit/Util% · Wallets: Unused Balance · Subs: Monthly Burn / Next Renewal) so the `360px` header breathes and never cramps 3 metrics together.
8. **Top Switcher (`role="tablist"`):** `CardsVaultView.tsx:1201-1248` (`cards` btn `:1206-1226`, `vault` btn `:1227-1247`, shared `layoutId="wallet-tab-pill"` at `:1219` & `:1240`).
   - **`360px` Width/Overflow Risk:** Inner container width at `360px` (with `16px` page padding + `p-1.5`) is **~316px**. With 3 equal `flex-1` pills using the current `px-4` + `14px` icon + `gap-1.5`, each label gets only **~71px** — `"Subscriptions"` **will wrap or overflow**.
   - **Safe `360px` Fix:** Use concise labels **`Cards` · `Wallets` · `Subs`** (with `aria-label="Subscriptions"`), tighten mobile horizontal padding (`px-2 sm:px-4`, `text-[11px] sm:text-xs whitespace-nowrap`), or hide the `14px` pill icons below `sm:` (`hidden sm:block`) so `"Subscriptions"` fits cleanly with `>= 40px` height and zero wrapping.
9. **Active Tab Content Branch:** `CardsVaultView.tsx:1251-1262` (`AnimatePresence mode="wait"`, `walletTab === "vault"` renders `<ModesOptimizerView embedded />`; `cards` branch spans `:1262-2611`, closing `</AnimatePresence>` at `:2612`).
   - Insert `walletTab === "subscriptions"` branch cleanly right after `:1261` rendering a new modular `<SubscriptionsVaultView embedded />` (keeping `CardsVaultView.tsx` slim!). Note: there is no floating FAB in `CardsVaultView.tsx`, and both card `<BottomSheet>`s (`:2094-2453`, `:2456-2609`) already unmount cleanly outside the `cards` branch.

---

## 4. Structured Findings by Severity

### 4.1 Critical Bugs, Touch-Target & Overflow Risks
- **[High]** `CardsVaultView.tsx:1201-1248` — **Switcher overflow risk for 3rd tab at `360px`**: Current pill padding (`px-4`), icons, and long labels leave ~71px/label across 3 equal tabs. **Fix:** Adopt concise `Cards · Wallets · Subs` labels (`px-2 sm:px-4 whitespace-nowrap`, icons `hidden sm:block`).
- **[High]** `ArthaMascot.tsx:119` — **Sub-40px touch target on Thought Card action pill**: `min-h-[32px]` sits 8px below the `40px` Android guardrail. **Fix:** Change to `min-h-[40px]` and remove competing card-wide `onPoke` handler when an action pill is present.
- **[High]** `TagColorModal.tsx:230`, `243` — **Overlapping swatch hitboxes**: `h-6 w-6` (`24px`) + `before:-inset-2` (`40px` hit box) inside `gap-3.5` (`38px` pitch) overlaps adjacent targets by `2px`. **Fix:** Expand per-row accordion on tap so swatches get comfortable `gap-4` / `44px` hit cells.
- **[High]** `SyncExportView.tsx:254-263`, `1150-1154`, `1537-1541`, `1623-1639`, `1768-1773` — **Sub-40px controls across Settings**: `VisualStepsDrawer` toggle (`py-1.5`), `Use Detected LAN URL` (`py-1`), QR `Copy` (`py-1`), Sync key reveal icon (`p-1`, ~22px), `Save Key` (`min-h-[38px]`), and OpenRouter reveal icon (`min-h-[36px]`) fall below `40px`. **Fix:** Normalize all interactive controls and text/password inputs (`:1164-1173`, `:1564-1572`, `:1615-1622`) to `min-h-[40px]` (`min-w-[40px]` for icon buttons).
- **[High]** `tools/StrategyLedgerTool.tsx:3426-3442`, `3547-3563`, `2955-2971`, `4262-4370`, `2370-2380` — **Sub-40px chips, legend rows, sliders & CMP input**: Preset chips (`min-h-[38px]`), `h-5` sliders, `py-0.5` legend buttons, and `py-2` CMP input drop below `40px`. **Fix:** Standardize to `min-h-[40px]` across interactive rows, chips, and inputs.
- **[Medium]** `DashboardView.tsx:2128`, `2146`, `2175-2186`, `1375-1428` & `tools/DailyLedgerTool.tsx:1289-1297`, `1356-1365`, `1412-1438`, `1991-2035` — **Sub-40px filter/settle/daily controls**: Compact `py-1`/`py-1.5` buttons & inputs and `AppShell.tsx:469` desktop theme button (`h-9 w-9`). **Fix:** Bump interactive targets to `min-h-[40px]`.

### 4.2 Attention, Cognitive Load & Flow Friction
- **[High]** `HomeCommandCenter.tsx:1312-2517` — **Home above-the-fold overload (8–10 focal units)**: Double headers (`AppShell.tsx:583` + `:1312-1362`), 3 full apps (`roam`/`menu`/`presenter`), stacked 1-col KPIs, and duplicate `Sync Now` push quick actions off-screen. **Fix:** Apply CRED Editorial Vertical Canvas on Home and push `presenter` AI Advisor to a dedicated sub-screen; switch raw back listener (`:403-453`) to `backStack.ts`.
- **[High]** `tools/StrategyLedgerTool.tsx:1425-1987`, `3647-4476` — **Overview delays primary CTA & massive sheets**: `Log Action` (`:1920-1931`) is buried beneath 7–8 focal units; Action Sheet holds 8–10 fields and Strategy Sheet holds 9 fields in one modal. **Fix:** Promote `Log Action` above the fold inside a calm hero and convert both sheets to 3-step Duolingo flows.
- **[High]** `SyncExportView.tsx:1101-1699` — **`Sync Now` buried below setup forms**: Server URL card (`:1138-1247`, 6 controls + 3 banners) and double guidance (`SectionGuide` + `VisualStepsDrawer`) push `Sync Now` (`:1354-1384`) below the fold on `360px`. **Fix:** Put Status + `Sync Now` at top of `Sync`; move URL/QR/Key/Reconcile into a `Connection Setup` sub-screen.
- **[Medium]** `CardsVaultView.tsx:2456-2609`, `2094-2453` — **10-field Add Card modal & 8-section Detail sheet**: Single-scroll overload. **Fix:** 3-step Add Card wizard + focused Card Intel sub-screen.
- **[Medium]** `FinanceToolsView.tsx:922-1200`, `1675-3553` — **Triple navigation on slider + duplicate edge hints**: Chip strip + swipe card + arrows/dots + sticky topbar compete for `360px` height. **Fix:** Clean Tool Index pushing directly into focused calculator screens.
- **[Medium]** `tools/LoanProfilesSection.tsx:417-611` & `tools/GoalProfilesView.tsx:370-420`, `789-874` — **Inline 9-field editor pushes KPIs off-screen & 3-button profile pills**: Profile pills wrap aggressively on `360px`, and Goal Tracker embeds an unrelated calculator below the fold. **Fix:** Move Loan editor into a 3-step `<BottomSheet>`; separate Quick Goal Calculator into a pushed sub-screen.
- **[Medium]** `tools/RealValueProjectorView.tsx:250-269`, `499-665` — **Orphan preset button & duplicated SVG markup**: 5-button `grid-cols-2` leaves 1 orphan at `360px`; separate desktop/mobile SVGs duplicate chart logic. **Fix:** Single responsive chart + 3-step Duolingo input flow.
- **[Medium]** `DashboardView.tsx:1124-1373`, `2039-2188`, `2260-2371` — **Stacked 3-row hero & dense utility bar**: Search + Filters + toggle crowd `360px` at `> 50` items. **Fix:** Compact month picker pill + 3-step Add Expense & Settle wizards.
- **[Medium]** `ModesOptimizerView.tsx:324-341`, `957` & `CategoryChart.tsx:138` — **Duplicate embedded header & nested scrolls**: Scroll-within-scroll inside `BottomSheet`s hurts touch inertia. **Fix:** Remove nested `max-h` containers and fold `Add Wallet` into parent header.
- **[Medium]** `AppShell.tsx:727-779` — **Two overlapping toast anchors**: Centered `z-[65]` stack and right-aligned `z-40` stack occupy nearly identical bottom bands. **Fix:** Unify into one bottom toast queue.
- **[Medium]** **Oversized Monolithic View Files (`93–211 KB`)**: 7 files (`StrategyLedgerTool.tsx`, `FinanceToolsView.tsx`, `HomeCommandCenter.tsx`, `CardsVaultView.tsx`, `SyncExportView.tsx`, `DashboardView.tsx`, `DailyLedgerTool.tsx`) hamper safe iterative edits. **Fix:** Decompose along the exact boundaries in Section 5 below.

### 4.3 Mobile-Native UX Elevations (Out-of-the-Box Ideas)
- **[Medium]** `DashboardView.tsx:823-984` — **Swipe-to-pay rows & undo toast**: Complement the rotary dialer with calm swipe-right-to-mark-paid rows and a subtle undo snackbar.
- **[Medium]** `HomeCommandCenter.tsx:2616-2683` — **Portal Quick Search via `<BottomSheet>`**: Replace the custom `createPortal` search overlay (`:2528-2614`) with `<BottomSheet>` + `type="search"` + custom clear button (`appearance-none` on native cancel).
- **[Low]** `SyncExportView.tsx:1429-1467`, `2284-2379` — **Sheet-based safety confirmations**: Promote `Confirm Force Sync` and `Backup Pre-Check` from inline mid-page cards to focused `<BottomSheet>` confirmations with `backStack.ts` registration.
- **[Low]** `tools/DailyLedgerTool.tsx:1781-1785` — **Explicit history affordance**: Pair double-tap row entry history with a subtle icon/chevron so discovery doesn't depend on `10px` helper text (`:1809-1811`).

### 4.4 Theme / Polish Nits
- **[Low]** `AppShell.tsx:605-614` — **Interactive-looking non-clickable streak pill**: `min-h-[40px]` pill uses hover-only `title` (unreachable on touch). **Fix:** Wire tap to open a crisp streak popover or move into Settings.
- **[Low]** `RotaryCategoryDialer.tsx:885`, `180`, `870`, `877`, `881` & `tools/DailyLedgerTool.tsx:433` — **Sub-11px micro-typography (`8px–9px`)**: Uncomfortable on `360px` Android DPI. **Fix:** Floor visible UI labels at `>= 11px` (`text-[11px]`) where space allows.
- **[Low]** `AiBriefingRenderer.tsx:386-435` — **No scroll-edge cue on wide tables**: Add subtle right-edge fade mask when horizontally scrollable on `360px`.
- **[Low]** `CategoryChart.tsx:71-89` — **SVG wedge accessibility**: Add `tabIndex={0}` + `aria-label` on clickable donut segments for keyboard/screen-reader parity.
- **[Low]** `tools/StrategyLedgerTool.tsx:1983-1985` & `HomeCommandCenter.tsx:1328`, `1726-1729` — **Consistent micro-text contrast & sizing**: Audit `text-[10px]` labels during Batch 2/3 splits for Light/Dark contrast parity.

---

## 5. Recommended Execution Batches & Safe Component Split Boundaries

### Batch 1 — Core Chrome, Home Calm-Down & Settings (`fullstack-dev-loop`)
- **Targets:** `AppShell.tsx`, `HomeCommandCenter.tsx`, `ArthaMascot.tsx`, `AiBriefingRenderer.tsx`, `SyncExportView.tsx`.
- **Wins:** Unified toast queue, `min-h-[40px]` touch targets (Artha thought pill, desktop theme, Settings controls), calm CRED Home hero, `Sync Now` above the fold, `<BottomSheet>` confirmations for Force Sync / Backup Pre-Check / Quick Search, `backStack.ts` migration on Home.
- **Safe Split Boundaries:**
  - `HomeCommandCenter.tsx` (`2,686` lines):
    - `home/homeConstants.ts` (`:102-212`)
    - `home/HomeCommandHeader.tsx` (`:1312-1362`)
    - `home/ArthaSanctuaryBackdrop.tsx` (`:1364-1467`)
    - `home/ArthaRoamStage.tsx` (`:1469-1545`)
    - `home/ArthaOrbitMenuStage.tsx` (`:1547-1921`)
    - `home/ArthaPresenterPanel.tsx` (`:1923-2345`)
    - `home/HomeStatusStrip.tsx` (`:2350-2473`)
    - `home/HomeQuickActionsDock.tsx` (`:2475-2519`)
    - `home/QuickSearchSheet.tsx` (`:2528-2614`)
    - `home/CustomizeFavoritesSheet.tsx` (`:2616-2683`)
  - `SyncExportView.tsx` (`2,427` lines):
    - `sync/syncConfig.ts` (`:80-240`)
    - `sync/VisualStepsDrawer.tsx` (`:241-308`)
    - `sync/SyncModePanel.tsx` (`:1101-1699`, with `ConnectionSetupCard` `:1138-1247`)
    - `sync/AiAdvisorSettingsPanel.tsx` (`:1700-1996`)
    - `sync/MascotPersonaPanel.tsx` (`:1997-2085`)
    - `sync/AppUpdatesPanel.tsx` (`:2086-2198`)
    - `sync/BackupsRestorePanel.tsx` (`:2199-2427`)

### Batch 2 — Wallet (`Cards · Wallets · Subscriptions` Ready) & Expenses (`fullstack-dev-loop`)
- **Targets:** `CardsVaultView.tsx`, `ModesOptimizerView.tsx`, `DashboardView.tsx`, `RotaryCategoryDialer.tsx`, `CategoryChart.tsx`, `TagColorModal.tsx`.
- **Wins:** Upgrade switcher to `Cards · Wallets · Subs` (using exact insertion points in Section 3), active-tab single hero KPI, 3-step Add Card wizard, deduplicated `ModesOptimizerView` header, 3-step Add Expense & Settle/Rollover wizards, collapsible/cleaner dialer hub, accordion `TagColorModal` (zero overlapping hitboxes), unified `CategoryChart` (no nested scroll).
- **Safe Split Boundaries:**
  - `CardsVaultView.tsx` (`2,615` lines):
    - `cards/cardHelpers.ts` (`:332-459`)
    - `cards/CardBadges.tsx` (`:64-166`)
    - `cards/Stage2CardSurface.tsx` (`:168-330`)
    - `cards/StackCardReorderItem.tsx` (`:461-563`)
    - `cards/MobileRoyalVault.tsx` (`:1297-1671`)
    - `cards/DesktopCardsGrid.tsx` (`:1673-2091`)
    - `cards/CardDetailSheet.tsx` (`:2093-2453`)
    - `cards/AddCardSheet.tsx` (`:2455-2609`)
    - *(Ready slot for new `cards/SubscriptionsVaultView.tsx` at `:1262`)*
  - `DashboardView.tsx` (`2,492` lines):
    - `dashboard/dashboardConstants.ts` (`:80-150`)
    - `dashboard/ExpenseRow.tsx` (`:810-1074`)
    - `dashboard/ExpenseHeroCard.tsx` (`:1124-1300`)
    - `dashboard/DesktopExpenseLedger.tsx` (`:1552-1671`)
    - `dashboard/InsightsSheet.tsx` (`:1674-1837`)
    - `dashboard/FiltersSheet.tsx` (`:1839-2036`)
    - `dashboard/SettleRolloverSheet.tsx` (`:2038-2188`)
    - `dashboard/DeleteExpenseSheet.tsx` (`:2190-2257`)
    - `dashboard/AddExpenseSheet.tsx` (`:2259-2371`)
    - `dashboard/MobileExpenseActionSheet.tsx` (`:2373-2480`)

### Batch 3 — Tools Suite, Calculators & Heavy Ledgers (`fullstack-dev-loop`)
- **Targets:** `FinanceToolsView.tsx`, `tools/StrategyLedgerTool.tsx`, `tools/DailyLedgerTool.tsx`, `tools/GoalProfilesView.tsx`, `tools/LoanProfilesSection.tsx`, `tools/RealValueProjectorView.tsx`.
- **Wins:** Replace duplicated slider+chip strip with Focused Sub-Screen Tool Index; promote Strategy Ledger `Log Action` above fold & replace 3D flips with clean sub-screens; convert Action Sheet (10 fields), Strategy Sheet (9 fields), Loan Setup (9 fields), Goal Setup (6 fields), and Real Value Inputs (5 fields) to Duolingo stepped flows; streamline Daily Ledger calendar header + `Add Field` sheet; bump all sub-40px chips/sliders/inputs.
- **Safe Split Boundaries:**
  - `FinanceToolsView.tsx` (`3,671` lines):
    - `tools/toolRegistry.ts` (`:50-155`)
    - `tools/toolGuides.ts` (`:157-298`)
    - `tools/EmiCalculatorTool.tsx` (`:522-532`, `:720-754`, `:775-783`, `:1289-1944`)
    - `tools/SipCalculatorTool.tsx` (`:533-543`, `:756-773`, `:825-856`, `:1945-2568`)
    - `tools/SwpCalculatorTool.tsx` (`:544-550`, `:785-796`, `:858-874`, `:2569-3024`)
    - `tools/PrepayVsInvestTool.tsx` (`:551-556`, `:798-823`, `:876-891`, `:3025-3482`)
    - `tools/ToolReorderSheet.tsx` (`:3569-3668`)
  - `tools/StrategyLedgerTool.tsx` (`4,479` lines):
    - `tools/strategy/strategyHelpers.ts` (`:1-180`)
    - `tools/strategy/HoldingsPourSection.tsx` (`:181-212`)
    - `tools/strategy/useStrategyLedger.ts` (`:213-1422`)
    - `tools/strategy/StrategyOverviewDeck.tsx` (`:1535-2016`)
    - `tools/strategy/StrategyHoldingsView.tsx` (`:2017-2525`)
    - `tools/strategy/StrategyHistoryView.tsx` (`:2526-2746`)
    - `tools/strategy/StrategySimulatorView.tsx` (`:2747-3644`)
    - `tools/strategy/StrategyActionSheet.tsx` (`:3645-4213`)
    - `tools/strategy/StrategyFormSheet.tsx` (`:4214-4479`)
  - `tools/DailyLedgerTool.tsx` (`2,288` lines):
    - `tools/daily/dailyLedgerHelpers.ts` (`:56-191`)
    - `tools/daily/CategoryIconBadge.tsx` (`:192-300`)
    - `tools/daily/CalendarDayCell.tsx` (`:301-476`)
    - `tools/daily/DailyMonthHeader.tsx` (`:1275-1447`)
    - `tools/daily/DailyCalendarCard.tsx` (`:1448-1661`)
    - `tools/daily/DailyDayEditor.tsx` (`:1662-2078`)
    - `tools/daily/DailyHistorySheet.tsx` (`:2123-2285`)
