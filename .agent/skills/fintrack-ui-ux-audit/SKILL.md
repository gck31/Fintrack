---
name: fintrack-ui-ux-audit
description: Audits FinTrack's Next.js + Tailwind + Capacitor Android UI/UX for mobile-native feel, <= 3-hop flows, layout/overflow bugs, theme contrast, and high-craft interactive upgrades, outputting a prioritized report.
---

# FinTrack UI/UX Audit

Perform a thorough, read-only UI/UX audit of FinTrack's Next.js + Tailwind CSS + Framer Motion + Capacitor Android frontend and output a prioritized, line-referenced report.

> **Audit-Only Guardrail:** Do **NOT** modify application code (`frontend/src/*`, `frontend/public/*`) during an audit-only run unless the user explicitly asks you to implement fixes.

## Target Scope

Inspect the frontend shell, views, shared utilities, styles, and service worker:
- `frontend/src/app/layout.tsx`, `frontend/src/app/globals.css`, and route entrypoints (`/`, `/cards`, `/modes`, `/tools`, `/sync`)
- `frontend/src/components/AppShell.tsx`
- `frontend/src/components/DashboardView.tsx`, `RotaryCategoryDialer.tsx`, `CategoryChart.tsx`, `TagColorModal.tsx`, `HelpUI.tsx`
- `frontend/src/components/CardsVaultView.tsx`
- `frontend/src/components/ModesOptimizerView.tsx`
- `frontend/src/components/FinanceToolsView.tsx` (8-tool suite) and `frontend/src/components/tools/*` (`DailyLedgerTool.tsx`, `GoalProfilesView.tsx`, `LoanProfilesSection.tsx`, `RealValueProjectorView.tsx`, and 8th tool `StrategyLedgerTool.tsx`)
- `frontend/src/components/SyncExportView.tsx`
- `frontend/src/lib/db.ts` (Dexie `v8` `storesV8`), `sync.ts`, `strategyLedger.ts`, `format.ts`, `colors.ts`, `theme.ts`, `version.ts`
- `frontend/public/sw.js` (`fintrack-pwa-v28` baseline) and `frontend/public/manifest.json`
- Backend sync/quote contract (`backend/app/database.py`, `backend/app/quotes.py`, `backend/app/main.py` — `investment_strategies`, `strategy_trades`, `strategy_holdings_cmp`, `strategy_quote_cache`, and `POST /api/strategy-ledger/quotes` for multi-source Auto-CMP via `yfinance` + `IndianAPI` / `Twelve Data` + `USD/INR` FX)

---

## The 6 Audit Pillars

### 1. Hop-Count, Progressive Disclosure & Navigation Stack Check (`<= 3 Hops` Rule)
- **Journey-First Progressive Disclosure:** Flag secondary KPIs, filters, rules, or multi-card summaries dumped above the fold; primary views must lead with one calm hero + progressive drill-down sheets.
- **Hop-count discipline:** Trace every primary user flow from centered bottom-tab entry (`/cards`, `/modes`, `/`, `/tools`, `/sync`) to its terminal action (mark expense paid, edit month amount, log card payment, adjust wallet balance, log daily ledger entry, log strategy action / inspect Strategy Ledger holdings & What-If simulator, save loan/goal profile, run Wi-Fi sync / export CSV). Flag any flow exceeding **3 hops** (4 max in rare edge cases) or forcing repetitive sub-tab switching.
- **Strict Gesture Ownership & 2-Way Stitching:**
  - Global module switching must live strictly on the mobile bottom `<nav>` bar (`AppShell.tsx`); in-screen canvases/cards must never fight global tab swipes.
  - In-screen swipes belong 100% to in-screen journeys (e.g., slider carousels, focused card stacks, 4-way calculator outputs, 3-mode Sync tabs, Strategy Ledger deck & `Holdings` ↔ `History`).
  - Every directional transition (`left`/`right`/`up`/`down`) must be **2-way** with no dead-end leaf screens (explicit return gestures + visible edge cues + back button parity).
  - **Gesture Collision Avoidance on Tall Scrollable Cards:** Flag primary swipe-up triggers on tall vertical cards where vertical touch movement overlaps with natural page scrolling; prefer **double-tap / double-click** on the card face for primary drill-down (`Overview` → `Holdings`), reserving deliberate swipe-up (guarded by `scrollDelta < 20`) for secondary analytical views (`Performance & What-If Simulator`), with 2-way horizontal swipes (`Holdings` ↔ `History`) and `Escape` / `fintrack:android-back` unwinding (`history` / `simulator` → `holdings` → `overview`).
  - **No Redundant Bottom Switchers on Swipeable Decks:** Flag arrow buttons or duplicate horizontal pill strips placed beneath horizontal swipe decks; expect only a minimal centered pagination indicator (`dots` + `X/N` `tabular-nums` counter).
- **Dismissal, Hardware Back & Draft Safety:** Check every modal, bottom sheet, dropdown menu, inline editor, and full-screen mobile sub-view for:
  - **Pull-down-at-top dismissal** (`scrollTop <= 2`) on mobile bottom/detail sheets.
  - **`fintrack:android-back` listener** (dispatched by `AppShell.tsx` on Capacitor `backButton`, requiring `e.preventDefault()` when an overlay/sub-stage is open).
  - **`Escape` key handler** for keyboard/desktop parity.
  - **Dirty-draft flushing** (debounced saves like `DailyLedgerTool.tsx` must flush on Escape/Back, not only on backdrop click).

### 2. Mobile-Native vs. Shrunken-Web Check (`< 1024px` Android Viewport)
- **Minimalist Controls & Conditional Clutter:** Prefer icon-only secondary CTAs (`min-h-[40px] min-w-[40px]`) and compact single-row headers with `GuideToggleButton compact`. Hide high-volume helpers (such as Search inputs) until item count thresholds are crossed (e.g., `expenses.length > 50`).
- **Full-Height Gesture Canvases & Sticky Guides:** Verify mobile mode containers/sliders occupy comfortable viewport height (`min-h-[calc(100dvh-13rem)]` / `min-h-[calc(100dvh-16rem)]`), and `<SectionGuide />` renders directly beneath the header row (above sliders/workspaces, synced to active slider context where applicable).
- **State Ergonomics & Continuity:** Flag calculators or multi-stage workspaces that lose active tool/stage/input state on tab switches instead of hydrating/persisting in `sessionStorage` cleanly without hydration mismatch.
- **Screen-stack & sheet transitions:** Verify sub-views, bottom sheets, and mode/stage switches use `AnimatePresence` / `motion` spring (`layoutId` pills, slide/fade) transitions rather than abrupt mount jumps.
- **Tap targets (`>= 40px`, primary CTAs `>= 44px`):** Flag interactive buttons, icon-only controls, swatches, inline `+`/`-`/edit/delete buttons, and calendar triggers smaller than `40px` (`h-6`, `h-7`, `h-8`, `h-9`, `min-h-[36px]`, `p-1`) on mobile touch screens.
- **Haptic feedback:** Check primary state changes (paid toggles, card payment logging, voucher spend adjustments, steppers, dialer/stack/mode swipes, destructive actions) for `navigator.vibrate?.(10)`.
- **Chrome & safe-area clearance:** Verify mobile sticky headers (`pt-safe`), centered-Home fixed bottom tab bar (`pb-safe`), sticky dialer bottom clearance above the nav bar, main content bottom clearance (`pb-24` or higher), and floating toast positioning (`bottom-24`).

### 3. Layout, Overflow, Tables & Encoding Hygiene
- **Table Ergonomics:** On all horizontally scrollable financial tables (amortization, SIP/SWP projections, depreciation tables), verify the container carries `data-scroll-x="true"` (so return swipes only trigger when `scrollLeft <= 2`) and the first column (`Year` / `Month`) is pinned with `sticky left-0`, solid theme-aware surface backgrounds, and `border-r`.
- **Horizontal overflow:** Verify flex/grid children inside cards, headers, tables, and carousels use `min-w-0`, `max-w-full`, `truncate`, `overflow-x-clip` / `overflow-x-auto`.
- **Numeric alignment:** Flag currency amounts, percentages, counts, timestamps, version badges, and live KPI readouts that animate or align in columns/cards without `tabular-nums`.
- **UTF-8 / Mojibake hygiene:** Scan all TSX/TS/CSS/JS/JSON files for broken UTF-8 sequences (`Ã`, `â‚¹`, `Â·`, `â€”`, `\uFFFD`) affecting symbols like `₹`, `·`, `—`, `→`, `⇄`, or `≤`.
- **Service Worker & version sync:** Inspect `frontend/public/sw.js` (`CACHE_NAME` `fintrack-pwa-v28` baseline, `APP_ROUTES`, `CORE_ASSETS`, `fetch` strategies) against `frontend/src/app/` routes, `frontend/src/lib/db.ts` (Dexie `v8` `storesV8` including `investment_strategies`, `strategy_trades`, `strategy_holdings_cmp`), `frontend/src/lib/version.ts` (`FINTRACK_CLIENT_VERSION`), `frontend/android/app/build.gradle` (`versionCode`, `versionName`), and `backend/app/main.py` APK fallback order for stale versions or unbusted cache risk.

### 4. Dark & Light Theme Parity (`globals.css` & `.keep-dark-card`)
- Cross-reference utility classes used in components against `html.light` overrides in `frontend/src/app/globals.css`.
- Flag:
  - Hardcoded dark hex classes, opacity variants, or compiled arbitrary Tailwind gradients (like `via-[#16161A]`) that leak dark surfaces into Light mode (`<SectionGuide />` must use `.section-guide-card` / `.section-guide-item`).
  - Pinned table first-column backgrounds (`bg-[#141418]`, `bg-[#16161A]`) missing opaque `html.light` overrides so scrolled columns bleed through.
  - Low-contrast text, badges, placeholders, or SVG grid/axis strokes (`rgba(255,255,255,0.1)`, `text-rose-200/75`, `text-zinc-500`) in Light mode.
  - Intentional dark-card regions (credit card art, sealed vaults, metallic showcases) missing `.keep-dark-card`, or `.keep-dark-card` opacity modifiers (like `text-zinc-300/90`) that bypass selector overrides.
  - Modal backdrops (`bg-black/75`, `bg-black/80`) and Android WebView form controls: flag native `<datalist>` popups in modals/sheets (require quick-select chip bars + clean text inputs instead), unstyled `<input type="date">` / `<select>` missing `appearance-none min-h-[42px]`, or missing `color-scheme` + `::-webkit-calendar-picker-indicator` Light/Dark overrides in `globals.css`.

### 5. Out-of-the-Box Native Interaction Opportunities (CRED / Duolingo / Swiggy Bar)
Identify remaining static lists, dense modals, or manual flows that can advance beyond baseline rotary/deck/slider gestures grounded in FinTrack's actual data model:
- **Swipe-to-pay / Swipe-to-archive expense rows** (`DashboardView.tsx` `motion.div` `drag="x"`) with progressive color reveal and undo toast.
- **Elastic pull-to-sync** overscroll trigger on mobile lists wired cleanly to `syncWithServer` + header pulse.
- **Long-press quick-peek popovers** on dashboard category slices, card reward rules, or voucher logs (extending `DailyLedgerTool.tsx`'s press-and-hold pattern).
- **Celebratory micro-interactions** on 100% month-paid completion, streak milestones, and clean month settle/rollover.

### 6. Structured Report Output Format
Always present the audit report using the following 4 sections, ordered by severity within each group. Every item **must** include:
1. **Exact `file:line` reference** (verified directly from file reads/searches)
2. **Impact severity:** `High` | `Medium` | `Low`
3. **Observed issue** (concise, factual description of what is in the code)
4. **Concrete fix recommendation** (specific Tailwind/React/Capacitor/CSS change)

Use this exact report structure:

```markdown
# FinTrack UI/UX Audit Report

**Scope Audited:** <list files/directories checked>
**Overall Baseline Summary:** <2–3 sentence executive summary + counts by severity>

## 1. Critical Bugs & Overflow
- **[High|Medium|Low]** `path/to/File.tsx:123` — **<Short Title>**: <Observed issue>. **Fix:** <Concrete recommendation>.

## 2. Hop-Count & Flow Friction
- **[High|Medium|Low]** `path/to/File.tsx:123` — **<Short Title>**: <Observed issue>. **Fix:** <Concrete recommendation>.

## 3. Mobile-Native UX Elevations (Out-of-the-Box Ideas)
- **[High|Medium|Low]** `path/to/File.tsx:123` — **<Short Title>**: <Opportunity & UX rationale>. **Fix:** <Concrete interactive pattern>.

## 4. Theme / Polish Nits
- **[High|Medium|Low]** `path/to/File.tsx:123` — **<Short Title>**: <Observed issue>. **Fix:** <Concrete recommendation>.
```
