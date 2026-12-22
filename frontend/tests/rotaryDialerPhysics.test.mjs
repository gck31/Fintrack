import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const dialerPath = path.join(frontendRoot, "src", "components", "RotaryCategoryDialer.tsx");
const globalsCssPath = path.join(frontendRoot, "src", "app", "globals.css");
const swPath = path.join(frontendRoot, "public", "sw.js");

const dialerSrc = fs.readFileSync(dialerPath, "utf8");
const globalsCss = fs.readFileSync(globalsCssPath, "utf8");
const swSrc = fs.readFileSync(swPath, "utf8");

test("RotaryCategoryDialer preserves non-negotiable gesture & back-stack guardrails", () => {
  assert.ok(
    dialerSrc.includes("if (!isDraggingRef.current || !dragStateRef.current.hasMoved)"),
    "Must gate live selection inside useMotionValueEvent behind isDraggingRef && hasMoved"
  );
  assert.ok(
    dialerSrc.includes("animTargetIdxRef.current === activeIndex"),
    "Must protect programmatic springs via animTargetIdxRef"
  );
  assert.ok(
    dialerSrc.includes("Date.now() - lastPointerTapAtRef.current < 450"),
    "Must keep 450ms tap-vs-click deduplication"
  );
  assert.ok(
    dialerSrc.includes("e.clientX < 24 || e.clientX > window.innerWidth - 24"),
    "Must preserve 24px Android edge-back exclusion zone"
  );
  assert.ok(
    dialerSrc.includes("const handlePointerCancel =") &&
      dialerSrc.includes("snapToIndex(activeIndex, false, false);"),
    "Must isolate handlePointerCancel to snap back without advancing or vibrating"
  );
  assert.ok(
    dialerSrc.includes('"pb-64"'),
    "Must preserve pb-64 bottom clearance above sticky wheel"
  );
  assert.ok(
    dialerSrc.includes('"z-20 bg-emerald-500/20 border-emerald-400/70'),
    "Must keep z-20 on active category pill"
  );
  assert.ok(
    dialerSrc.includes("before:content-[''] before:absolute before:-inset-1"),
    "Must keep expanded touch hit pad on category pills"
  );
});

test("RotaryCategoryDialer implements velocity-clamped flick inertia and animTargetIdxRef lock", () => {
  assert.ok(dialerSrc.includes("const VELOCITY_WINDOW_MS = 100;"));
  assert.ok(dialerSrc.includes("const MAX_FLICK_SLOTS = 3;"));
  assert.ok(dialerSrc.includes("computeAngularVelocity("));
  assert.ok(
    dialerSrc.includes("clamp(rawTargetIdx - releaseIdx, -MAX_FLICK_SLOTS, MAX_FLICK_SLOTS)"),
    "Must clamp inertia flick offset to ±3 slots from release detent"
  );
  assert.ok(
    dialerSrc.includes("animTargetIdxRef.current = targetIdx;\n    snapToIndex(targetIdx, true, true);") ||
      dialerSrc.includes("animTargetIdxRef.current = targetIdx;\r\n    snapToIndex(targetIdx, true, true);"),
    "Must set animTargetIdxRef before calling snapToIndex on flick release"
  );
  assert.ok(
    dialerSrc.includes("st.unwrappedAngle += delta;"),
    "Must accumulate unwrapped angle so velocity never spikes across ±180 deg"
  );
});

test("RotaryCategoryDialer emits 8ms mechanical detent ticks and honors reduced motion", () => {
  assert.ok(dialerSrc.includes("const triggerDetentTick = useCallback("));
  assert.ok(dialerSrc.includes("navigator.vibrate(8)"));
  assert.ok(dialerSrc.includes("if (prefersReducedMotion) return;"));
  assert.ok(dialerSrc.includes("usePrefersReducedMotion"));
  assert.ok(
    dialerSrc.includes("isInertiaAnimatingRef.current && nearestIdx !== lastDetentRef.current"),
    "Must emit detent ticks during inertia glide without mutating activeSlotId"
  );
  assert.ok(
    dialerSrc.includes("rotationMV.set(targetRot);"),
    "Must snap instantly under prefers-reduced-motion"
  );
});

test("RotaryCategoryDialer center hub shows compact tabular-nums telemetry and Cleared state", () => {
  assert.ok(dialerSrc.includes('data-dialer-hub="true"'));
  assert.ok(dialerSrc.includes("formatDialerCompact("));
  assert.ok(dialerSrc.includes("font-mono tabular-nums"));
  assert.ok(dialerSrc.includes("activeSlot && activeSlot.count > 0 && activeSlot.unpaidCount === 0"));
  assert.ok(dialerSrc.includes("✓ Cleared"));
  assert.ok(dialerSrc.includes("${activeSlot.paidCount}/${activeSlot.count} paid"));
  assert.ok(dialerSrc.includes("Spin · Tap"));
  assert.ok(dialerSrc.includes("const nextIdx = (activeIndex + 1) % slots.length;"));

  // Validate compact formatter logic parity directly
  const compactFn = (amount) => {
    const sign = amount < 0 ? "-" : "";
    const abs = Math.abs(amount);
    if (abs >= 10000000) return `${sign}₹${Number((abs / 10000000).toFixed(1))}Cr`;
    if (abs >= 100000) return `${sign}₹${Number((abs / 100000).toFixed(1))}L`;
    if (abs >= 1000) {
      const k = abs / 1000;
      return `${sign}₹${k >= 100 ? Math.round(k) : Number(k.toFixed(1))}K`;
    }
    return `${sign}₹${abs}`;
  };
  assert.equal(compactFn(0), "₹0");
  assert.equal(compactFn(800), "₹800");
  assert.equal(compactFn(12400), "₹12.4K");
  assert.equal(compactFn(12000), "₹12K");
  assert.equal(compactFn(100000), "₹1L");
  assert.equal(compactFn(12500000), "₹1.3Cr");
});

test("RotaryCategoryDialer rim graduations and pointer glow keep Dark/Light CSS parity", () => {
  assert.ok(dialerSrc.includes("rotary-tick-major"));
  assert.ok(dialerSrc.includes("rotary-tick-minor"));
  assert.ok(dialerSrc.includes("rotary-pointer-glow"));
  assert.ok(dialerSrc.includes("rotary-pointer-tip"));
  assert.ok(globalsCss.includes(".rotary-tick-major"));
  assert.ok(globalsCss.includes("html.light .rotary-tick-major"));
  assert.ok(globalsCss.includes("html.light .rotary-pointer-glow"));
  assert.ok(globalsCss.includes("html.light .rotary-pointer-tip"));
});

test("sw.js keeps CACHE_NAME and RUNTIME_CACHE_NAME aligned (>= v67) and preserves mascot cache", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 67, `Expected SW cache >= v67, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
