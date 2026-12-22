---
description: Permanent FinTrack UX ideology enforcing mobile-native, <= 3-hop, journey-first progressive disclosure, strict gesture ownership, sensory polish, and Light/Dark theme parity.
alwaysApply: true
---

# FinTrack UX Ideology & Product Standards (v2.1)

All UI work across `frontend/src/*`, `frontend/public/*`, and mobile Android Capacitor surfaces must uphold FinTrack's calm, tactile, CRED-grade mobile-first architecture without breaking desktop (`lg:`) ergonomics, Dexie IndexedDB offline writes, or SQLite Wi-Fi sync.

## 1. 5-Tab Navigation & Home Command Center (`<= 3 Hops`)
- **Centered 5-Tab Architecture:** Global navigation uses the 5-tab bar (`Wallet` `/cards` [Credit Cards + Vouchers & Cash] · `Expenses` `/expenses` [Monthly Expense Tool] · **`Home` `/`** [centered Command Center with Companion Avatar, `★` Pinned Favorites live telemetry, Quick-Action Dock, and `⌘K` Quick Search] · `Tools` `/tools` [reorderable 8-tool suite] · `Settings` `/sync` [Bidirectional + 1-Way Force Sync & Schema-Validated JSON Backup/Restore]).
- **Calm Hero Above the Fold:** Never dump secondary KPIs, filters, rules, or multi-card walls above the fold on mobile (`< 1024px`). Show one primary hero or tactile focal canvas and move secondary intelligence into progressive drill-down sheets or directional stages.
- **Three-Hop Cap:** Every core user action from centered `Home` (`/`) or any bottom-bar module (`/cards`, `/expenses`, `/tools`, `/sync`) must complete in **<= 3 hops**.
- **Desktop Parity:** Keep side-by-side (`lg:grid-cols-12`) workflows effortless on desktop while rendering staged/focused flows on mobile.

## 2. Strict Gesture Ownership & 2-Way Stitching
- **Bottom-Bar-Only Tab Switching:** Global module switching lives strictly on the mobile bottom `<nav>` bar (`AppShell.tsx`). Never attach global horizontal route-switching handlers to `<main>` content wrappers.
- **100% Local Canvas Swipes:** In-screen canvases, sliders, card decks, and mode panels own all in-screen horizontal and vertical gestures, wrapped in `data-no-tab-swipe="true"` where appropriate.
- **Strictly 2-Way Directional Flows:** Every directional transition (`left`, `right`, `up`, `down`) must be **2-way** with an intuitive reverse gesture back to its origin plus visible tap/edge cues and hardware back support (`fintrack:android-back` + `Escape`)—never leave dead-end leaf screens.
- **Gesture Collision Avoidance on Tall Scrollable Cards:** Never bind primary swipe-up navigation on tall vertical cards where vertical touch movement collides with natural page scrolling. Prefer **double-tap / double-click** on the card face for primary drill-down (e.g., Strategy Ledger `Overview` → `Holdings`), reserving deliberate swipe-up (guarded by `scrollDelta < 20`) for secondary analytical views (`What-If & Analytics`), with **2-way horizontal swipes** (`Holdings` ↔ `History`) and `Escape` / `fintrack:android-back` unwinding (`history` / `simulator` → `holdings` → `overview`).
- **No Redundant Bottom Switchers on Swipeable Decks:** When horizontal card swiping switches items in a deck, do not duplicate navigation with arrow buttons or a second horizontal pill strip underneath—render only a minimal centered pagination indicator (`dots` + `X/N` `tabular-nums` counter).
- **Pull-Down Sheet Dismissal:** Mobile detail sheets and bottom drawers must dismiss on pull-down when scrolled to the top (`scrollTop <= 2`).

## 3. Minimalist Controls, Sensory Design System & Motion
- **Compact Single-Row Headers:** Keep mobile headers to one balanced row (`Title` on left, `GuideToggleButton compact` + at most one concise primary CTA on right). Prefer `min-h-[40px] min-w-[40px]` icon-only buttons for secondary tools (like `Insights`).
- **Threshold-Gated Helpers:** Hide high-volume helpers (such as live search inputs) until data volume warrants them (e.g., `expenses.length > 50`), while keeping `⌘K` Quick Search accessible from `Home`.
- **Tactile Touch Targets & Haptics:** Enforce `>= 40px` touch targets (`>= 44px` for primary CTAs and centered bottom `Home` button) and `navigator.vibrate?.(10)` haptics on key state transitions.
- **Sensory Design System Components:**
  - **`.liquid-glass` & `.liquid-glass-pill`:** Translucent `backdrop-filter: blur(14px)` surfaces with crisp `1px` specular edges for floating sheets, `Home` Companion card, and active pills without sacrificing Dark/Light text contrast.
  - **`CelestialBackdrop`:** Fixed atmospheric `Sunrise → Sunset` (Light `06:00 → 18:00`) and `Moonrise → Moonset` (Dark `18:00 → 06:00`) sky/ridge scenery driven by local clock + scroll arc, refracted subtly through frosted cards.
  - **`GlassShatterOverlay`:** GPU-only 28-shard polygonal glass fracture radiating from the clicked Dark/Light theme toggle button.
  - **`PondRipple`:** Multi-ring concentric water-crest tap ripples paired with `10ms` haptics on key buttons and quick-action cards.
  - **`LiquidPourOverlay`:** Scroll-driven (`useScroll` + `useSpring`) rising translucent liquid fill with undulating SVG wave crest and micro-bubbles behind `Monthly Expenses` and `Strategy Holdings`.
  - **Motion Idioms:** **Silk Page** directional fabric-glide tool transitions (`FinanceToolsView.tsx` & `Wallet` tabs), **Book Flip** (`perspective` + `rotateY` page turn in `StrategyLedgerTool.tsx` `Overview` ↔ `History` / `What-If`), and **Flashlight Spotlight** focus states on Holdings and Analytics charts.
  - **Reduced Motion:** Every sensory overlay and CSS keyframe must honor `@media (prefers-reduced-motion: reduce)`.

## 4. Table, State & Guide Ergonomics
- **Pinned Table Columns & Safe Scroll:** Horizontally scrollable financial tables must pin their first column (`sticky left-0`, opaque header/cell surfaces, right border) and mark the scroll container with `data-scroll-x="true"` so swipe-back only fires at `scrollLeft <= 2`.
- **Persistent Stage State:** Stateful multi-stage workspaces (such as `/tools` calculators and `StrategyLedgerTool`) must persist active tool, stage, and inputs in `sessionStorage` with an effect-based hydration guard so tab switching preserves user progress without React hydration mismatches.
- **Contextual Sticky Guides:** Place `<SectionGuide />` directly beneath the page header (above sliders and workspaces), sync its copy to the visible mobile slider item when browsing tools, and update guide copy whenever interaction flows change.

## 5. Theme, Numeric & Offline Release Discipline
- **Light & Dark Parity:** Test all new surfaces, frosted/translucent `.obsidian-card` / `.liquid-glass` layers, opaque sticky cells, and `.section-guide-card` / `.keep-dark-card` regions against `html.light` overrides in `frontend/src/app/globals.css`. Avoid unoverridden dark gradient stops like Tailwind arbitrary `via-[#16161A]`.
- **Android WebView Form Controls:** Never rely on native `<datalist>` popups in modals/sheets; pair crisp quick-select chip bars with clean text inputs, apply explicit `appearance-none min-h-[42px]` styling on `<input type="date">` and `<select>`, and maintain `color-scheme` + `::-webkit-calendar-picker-indicator` Light/Dark parity in `globals.css`.
- **Tabular & UTF-8 Hygiene:** Always apply `tabular-nums` to currency values, percentages, counts, timestamps, version pills, and table cells. Verify 100% clean UTF-8 glyphs (`₹`, `·`, `—`, `→`, `←`, `↔`, `≤`, `★`, `⌘K`, `⇄`) with zero mojibake.
- **Dexie `v9` & Strategy Ledger Analytics:** Keep Dexie IndexedDB (`v9` `storesV9`, including `sector` on `strategy_holdings_cmp` & `strategy_quote_cache`), Holdings sorting (`Weight`, `A–Z`, `P&L ₹/$`, `P&L %`), 4-chart `What-If & Analytics` view (Sector Allocation Donut, Stock Weight Share, Winners vs. Laggards, Projected Trajectory + thumb-safe floating slider readout pills), and `Per Unit` / `Total Payout` Dividend modes aligned with SQLite Wi-Fi sync (`backend/app/database.py` + `POST /api/strategy-ledger/quotes`).
- **SW Cache Discipline:** Any UI or PWA shell change must bump `CACHE_NAME` in `frontend/public/sw.js` (current baseline `fintrack-pwa-v65`) and stay aligned with `frontend/src/lib/version.ts`, `frontend/android/app/build.gradle`, and `backend/app/main.py`.
