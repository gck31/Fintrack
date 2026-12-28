---
description: Permanent FinTrack / Artha UX ideology enforcing a Focus-First Two-Speed Attention Model (1-2 tap daily actions, 1-2 focal points per creation/analysis screen), strict gesture ownership, sensory polish, and Light/Dark theme parity.
alwaysApply: true
---

# FinTrack / Artha UX Ideology & Product Standards (v3.0)

All UI work across `frontend/src/*`, `frontend/public/*`, and mobile Android Capacitor surfaces must uphold FinTrack / Artha's calm, tactile, **Focus-First CRED & Duolingo-grade** mobile architecture without breaking desktop (`lg:`) ergonomics, Dexie IndexedDB offline writes, or SQLite LAN/Tailscale sync.

## 1. Two-Speed Attention Model & 5-Tab Architecture
- **Centered 5-Tab Architecture:** Global navigation uses the 5-tab bar (`Wallet` `/cards` [Credit Cards + Vouchers & Cash + Subscriptions] · `Expenses` `/expenses` [Monthly Expense Tool] · **`Home` `/`** [centered Command Center with Artha Companion, `★` Pinned Favorites live telemetry, Quick-Action Dock, and `⌘K` Quick Search] · `Tools` `/tools` [reorderable 8-tool suite] · `Settings` `/sync` [Bidirectional + 1-Way Force Sync & Schema-Validated JSON Backup/Restore]).
- **Speed 1 — Daily Muscle-Memory Actions (1–2 Taps):** High-frequency daily actions—marking a bill paid, logging a quick daily spend, marking a credit card paid, tapping Sync, or checking live hero status—must stay effortless, thumb-zone reachable, and executable in **1–2 taps** from `Home` or the module's primary hero.
- **Speed 2 — Creation, Configuration & Deep Analysis (No Artificial Hop Cap, 1–2 Focuses per Screen):** Multi-field forms, setup flows, calculators, and analytics have **no rigid `<= 3 hops` ceiling**. Instead, lock user attention onto **1–2 primary focal points per screen** using:
  - **Duolingo Stepped Flow:** Single-decision progressive steps inside portaled `<BottomSheet>` wizards (with step progress, smooth transitions, and `backStack.ts` step-by-step unwinding) for multi-field creation/editing/settlement.
  - **CRED Editorial Vertical Canvas:** Spacious vertical scrolling with generous negative space, restrained typography, and one hero thesis per fold rather than cramped grids.
  - **Focused Sub-Screen Push:** Dedicated full-screen sub-views for deep analytics, ledgers, or configuration when a modal would feel boxed in.
- **Anti-Crowding Rule (`360px`):** Never cram 5 competing widgets, stacked toolbars, or 8-field forms onto one `360px` viewport just to save a tap. Above the fold, show at most **1–2 primary focal groups**.
- **Desktop Parity:** Keep side-by-side (`lg:grid-cols-12`) workflows effortless on desktop while rendering calm, focused flows on mobile.

## 2. Strict Gesture Ownership, Back Stack & 2-Way Stitching
- **Bottom-Bar-Only Tab Switching:** Global module switching lives strictly on the mobile bottom `<nav>` bar (`AppShell.tsx`). Never attach global horizontal route-switching handlers to `<main>` content wrappers.
- **100% Local Canvas Swipes:** In-screen canvases, sliders, card decks, and mode panels own all in-screen horizontal and vertical gestures, wrapped in `data-no-tab-swipe="true"` where appropriate.
- **Strictly 2-Way Directional Flows:** Every directional transition (`left`, `right`, `up`, `down`) must be **2-way** with an intuitive reverse gesture back to its origin plus visible tap/edge cues and hardware back support—never leave dead-end leaf screens.
- **Priority-Aware LIFO `backStack.ts`:** Register all overlays, stepped sheets, modals, dropdowns (`<FinTrackSelect>`), and nested sub-stages with the central priority LIFO `backStack.ts` (including current sub-stage IDs so step unwinding re-arms cleanly) alongside `Escape` key parity.
- **Portaled `<BottomSheet>` (`z-[70]`):** Mobile modals and stepped sheets must portal to `document.body` via `<BottomSheet>` at `z-[70]` with `pb-[calc(1.5rem+env(safe-area-inset-bottom))]`, pull-down-at-top dismissal (`scrollTop <= 2`), and drag-handle-only gesture binding so content scrolls freely without fighting the sheet.
- **Gesture Collision Avoidance on Tall Scrollable Cards:** Never bind primary swipe-up navigation on tall vertical cards where vertical touch movement collides with natural page scrolling. Prefer **double-tap / double-click** on the card face for primary drill-down (e.g., Strategy Ledger `Overview` → `Holdings`), reserving deliberate swipe-up (guarded by `scrollDelta < 20`) for secondary analytical views (`What-If & Analytics`), with **2-way horizontal swipes** (`Holdings` ↔ `History`) and `Escape` / `backStack.ts` unwinding (`history` / `simulator` → `holdings` → `overview`).
- **No Redundant Bottom Switchers on Swipeable Decks:** When horizontal card swiping switches items in a deck, do not duplicate navigation with arrow buttons or a second horizontal pill strip underneath—render only a minimal centered pagination indicator (`dots` + `X/N` `tabular-nums` counter).

## 3. Minimalist Controls, Sensory Design System & Motion
- **Compact Single-Row Headers:** Keep mobile headers to one balanced row (`Title` on left, `GuideToggleButton compact` + at most one concise primary CTA on right). Prefer `min-h-[40px] min-w-[40px]` icon-only buttons for secondary tools (like `Insights`).
- **Threshold-Gated Helpers:** Hide high-volume helpers (such as live search inputs) until data volume warrants them (e.g., `expenses.length > 50`), while keeping `⌘K` Quick Search accessible from `Home`.
- **Tactile Touch Targets & Haptics:** Enforce `>= 40px` touch targets (`>= 44px` for primary CTAs and centered bottom `Home` button) and `navigator.vibrate?.(10)` haptics on key state transitions.
- **Core Shared Primitives:** Reuse `<BottomSheet>`, `<FinTrackSelect>` (styled custom selects over native pickers), `<OdometerNumber>` (vertical slot-rolling KPI readouts), and `backStack.ts` rather than rolling one-off overlays or select dropdowns.
- **Sensory Design System Components:**
  - **`.liquid-glass` & `.liquid-glass-pill`:** Translucent `backdrop-filter: blur(14px)` surfaces with crisp `1px` specular edges for floating sheets, `Home` Companion card, and active pills without sacrificing Dark/Light text contrast.
  - **`CelestialBackdrop`:** Fixed atmospheric `Sunrise → Sunset` (Light `06:00 → 18:00`) and `Moonrise → Moonset` (Dark `18:00 → 06:00`) sky/ridge scenery driven by local clock + scroll arc, refracted subtly through frosted cards.
  - **`GlassShatterOverlay`:** GPU-only 28-shard polygonal glass fracture radiating from the clicked Dark/Light theme toggle button.
  - **`PondRipple`:** Multi-ring concentric water-crest tap ripples paired with `10ms` haptics on key buttons and quick-action cards.
  - **`LiquidPourOverlay`:** Scroll-driven (`useScroll` + `useSpring`) rising translucent liquid fill with undulating SVG wave crest and micro-bubbles behind `Monthly Expenses` and `Strategy Holdings`.
  - **Motion Idioms:** **Silk Page** directional fabric-glide tool transitions (`FinanceToolsView.tsx` & `Wallet` tabs), **Book Flip** (`perspective` + `rotateY` page turn in `StrategyLedgerTool.tsx` `Overview` ↔ `History` / `What-If`), and **Flashlight Spotlight** focus states on Holdings and Analytics charts.
  - **Reduced Motion:** Every sensory overlay and CSS keyframe must honor `@media (prefers-reduced-motion: reduce)`.

## 4. Table, State, Guide & Modularity Ergonomics
- **Pinned Table Columns & Safe Scroll:** Horizontally scrollable financial tables must pin their first column (`sticky left-0`, opaque header/cell surfaces, right border) and mark the scroll container with `data-scroll-x="true"` so swipe-back only fires at `scrollLeft <= 2`.
- **Persistent Stage State:** Stateful multi-stage workspaces (such as `/tools` calculators and `StrategyLedgerTool`) must persist active tool, stage, and inputs in `sessionStorage` with an effect-based hydration guard so tab switching preserves user progress without React hydration mismatches.
- **Contextual Sticky Guides:** Place `<SectionGuide />` directly beneath the page header (above sliders and workspaces), sync its copy to the visible mobile slider item when browsing tools, and update guide copy whenever interaction flows change.
- **Clean Component Decomposition:** Split oversized single-file views (> ~1,000–1,200 lines) along natural domain boundaries (modals/steppers, charts, sub-tabs, card views) when refactoring so each screen stays maintainable and focused.

## 5. Theme, Numeric & Offline Release Discipline
- **Light & Dark Parity:** Test all new surfaces, frosted/translucent `.obsidian-card` / `.liquid-glass` layers, opaque sticky cells, and `.section-guide-card` / `.keep-dark-card` regions against `html.light` overrides in `frontend/src/app/globals.css`. Avoid unoverridden dark gradient stops like Tailwind arbitrary `via-[#16161A]`.
- **Android WebView Form Controls:** Never rely on native `<datalist>` popups in modals/sheets; pair crisp quick-select chip bars with clean text inputs, prefer `<FinTrackSelect>` for discrete choices, apply explicit `appearance-none min-h-[42px]` styling on `<input type="date">` and native `<select>` fallbacks, and maintain `color-scheme` + `::-webkit-calendar-picker-indicator` Light/Dark parity in `globals.css`.
- **Tabular & UTF-8 Hygiene:** Always apply `tabular-nums` to currency values, percentages, counts, timestamps, version pills, and table cells. Verify 100% clean UTF-8 glyphs (`₹`, `·`, `—`, `→`, `←`, `↔`, `≤`, `★`, `⌘K`, `⇄`) with zero mojibake.
- **Dexie `v10` & SQLite LAN Sync:** Preserve offline-first Dexie IndexedDB writes (`v10` `storesV10`, including `subscriptions` and `sector` on `strategy_holdings_cmp` & `strategy_quote_cache`), Holdings sorting (`Weight`, `A–Z`, `P&L ₹/$`, `P&L %`), 4-chart `What-If & Analytics` view (Sector Allocation Donut, Stock Weight Share, Winners vs. Laggards, Projected Trajectory + thumb-safe floating slider readout pills), and `Per Unit` / `Total Payout` Dividend modes aligned with SQLite LAN/Tailscale sync (`backend/app/database.py` + `POST /api/strategy-ledger/quotes`).
- **SW Cache Discipline:** Any UI or PWA shell change must bump `CACHE_NAME` in `frontend/public/sw.js` (current baseline `fintrack-pwa-v78`) and stay aligned with `frontend/src/lib/version.ts`, `frontend/android/app/build.gradle`, and `backend/app/main.py`.
