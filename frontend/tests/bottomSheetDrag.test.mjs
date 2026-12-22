import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const bottomSheetPath = path.join(frontendRoot, "src", "components", "BottomSheet.tsx");
const selectPath = path.join(frontendRoot, "src", "components", "FinTrackSelect.tsx");
const swPath = path.join(frontendRoot, "public", "sw.js");

const bottomSheetSrc = fs.readFileSync(bottomSheetPath, "utf8");
const selectSrc = fs.readFileSync(selectPath, "utf8");
const swSrc = fs.readFileSync(swPath, "utf8");

test("BottomSheet drives drag physics directly via DOM refs without per-frame React state", () => {
  assert.ok(!bottomSheetSrc.includes("useState"), "BottomSheet must not use React useState for drag frames");
  assert.ok(bottomSheetSrc.includes("dragShellRef.current"), "Must mutate dragShellRef directly");
  assert.ok(bottomSheetSrc.includes("backdropRef.current"), "Must mutate backdropRef directly");
  assert.ok(
    bottomSheetSrc.includes("translate3d(0, ${dy}px, 0)"),
    "Must apply live GPU translate3d during drag"
  );
  assert.ok(
    bottomSheetSrc.includes("translate3d(0, 100%, 0)"),
    "Must glide sheet off-screen on dismiss"
  );
  assert.ok(
    bottomSheetSrc.includes("translate3d(0, 0, 0)"),
    "Must rubber-band back to 0 on release below threshold"
  );
  assert.ok(
    bottomSheetSrc.includes('{ passive: false }'),
    "touchmove listener must be non-passive so active drag can call preventDefault()"
  );
});

test("BottomSheet enforces mobile-only scroll handshake, slider/horizontal exclusion, and nested scroll safety", () => {
  assert.ok(bottomSheetSrc.includes('"(max-width: 639px)"'), "Must scope drag to < 640px mobile viewports");
  assert.ok(bottomSheetSrc.includes('data-sheet-handle="true"'), "Must expose drag handle attribute");
  assert.ok(
    bottomSheetSrc.includes('input[type="range"], [data-scroll-x="true"]'),
    "Must exclude range sliders and horizontal scrollers"
  );
  assert.ok(bottomSheetSrc.includes("hasScrolledAncestor"), "Must guard nested scroll containers");
  assert.ok(bottomSheetSrc.includes("scrollTop > 2"), "Must check scrollTop threshold");
  assert.ok(
    bottomSheetSrc.includes("Math.abs(rawDy) > Math.abs(dx) * DIRECTION_BIAS"),
    "Must require downward vertical dominance over horizontal drag"
  );
  assert.ok(
    bottomSheetSrc.includes('addEventListener("touchcancel", handleTouchCancel'),
    "Must reset cleanly on touchcancel without dismissing"
  );
});

test("BottomSheet keeps dismiss thresholds, haptics, double-close guard, reduced motion, and safe-area intact", () => {
  assert.ok(bottomSheetSrc.includes("const DISMISS_MAX_PX = 110;"));
  assert.ok(bottomSheetSrc.includes("const DISMISS_RATIO = 0.25;"));
  assert.ok(bottomSheetSrc.includes("const FLICK_MIN_PX = 36;"));
  assert.ok(bottomSheetSrc.includes("const FLICK_VELOCITY_PX_MS = 0.55;"));
  assert.ok(bottomSheetSrc.includes("const EXIT_DURATION_MS = 180;"));
  assert.ok(bottomSheetSrc.includes("const SNAP_BACK_MS = 240;"));
  assert.ok(bottomSheetSrc.includes("navigator.vibrate(10)"));
  assert.ok(bottomSheetSrc.includes("closingRef.current = true;"));
  assert.ok(bottomSheetSrc.includes("usePrefersReducedMotion"));
  assert.ok(bottomSheetSrc.includes("const REDUCED_FALLBACK_PX = 65;"));
  assert.ok(bottomSheetSrc.includes("pb-[calc(1.5rem+env(safe-area-inset-bottom))]"));
  assert.ok(bottomSheetSrc.includes('data-[dragging=true]:w-14'));
  assert.ok(bottomSheetSrc.includes('data-[dragging=true]:bg-emerald-400/80'));
});

test("BottomSheet preserves dialog semantics and separate scrim layer", () => {
  assert.ok(bottomSheetSrc.includes('role="dialog"'));
  assert.ok(bottomSheetSrc.includes('aria-modal="true"'));
  assert.ok(bottomSheetSrc.includes("aria-label={ariaLabel}"));
  assert.ok(bottomSheetSrc.includes("aria-labelledby={ariaLabelledBy}"));
  assert.ok(bottomSheetSrc.includes("onClick={handleBackdropClick}"));
  assert.ok(bottomSheetSrc.includes("className={`absolute inset-0 ${backdropClassName}`}"));
});

test("FinTrackSelect reuses BottomSheet with backStack priority 40 and scrollable listbox", () => {
  assert.ok(selectSrc.includes('import { BottomSheet } from "./BottomSheet";'));
  assert.ok(selectSrc.includes('useBackLayer(open, handleClose, "fintrack-select", 40);'));
  assert.ok(selectSrc.includes('role="listbox"'));
});

test("sw.js keeps CACHE_NAME and RUNTIME_CACHE_NAME aligned and preserves mascot cache", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 66, `Expected SW cache >= v66, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
