import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const odometerPath = path.join(frontendRoot, "src", "components", "OdometerNumber.tsx");
const globalsCssPath = path.join(frontendRoot, "src", "app", "globals.css");
const swPath = path.join(frontendRoot, "public", "sw.js");

const odometerSrc = fs.readFileSync(odometerPath, "utf8");
const globalsCss = fs.readFileSync(globalsCssPath, "utf8");
const swSrc = fs.readFileSync(swPath, "utf8");

test("OdometerNumber digit viewport prevents flexbox stretch clamping and baseline drift", () => {
  const cellMatch = odometerSrc.match(/const CELL_EM = ([0-9.]+);/);
  assert.ok(cellMatch, "CELL_EM constant must be defined");
  const cellEm = Number(cellMatch[1]);
  assert.ok(cellEm >= 1.1 && cellEm <= 1.3, `Expected CELL_EM in [1.1, 1.3], got ${cellEm}`);

  const cellHeightClass = `h-[${cellEm}em]`;
  const cellLeadingClass = `leading-[${cellEm}em]`;

  // Root and visual wrappers must use items-center (overflow-hidden shifts inline-flex baseline)
  assert.ok(
    odometerSrc.includes("relative inline-flex items-center font-mono tabular-nums"),
    "Root wrapper must use inline-flex items-center"
  );
  assert.ok(
    odometerSrc.includes('<span aria-hidden="true" className="inline-flex items-center">'),
    "aria-hidden visual wrapper must use inline-flex items-center"
  );
  assert.ok(
    !odometerSrc.includes("items-baseline"),
    "OdometerNumber must not use items-baseline (causes vertical drift against overflow-hidden columns)"
  );

  // Static glyphs must share the exact vertical center & cell height of digit windows
  assert.ok(
    odometerSrc.includes(`inline-flex items-center ${cellHeightClass} ${cellLeadingClass}`),
    `Static non-digit glyphs must use inline-flex items-center ${cellHeightClass} ${cellLeadingClass}`
  );

  // Digit viewport must explicitly set items-start so flex stretch never clamps the track box height
  assert.ok(
    odometerSrc.includes(`inline-flex items-start ${cellHeightClass} overflow-hidden leading-none`),
    `Digit viewport must use inline-flex items-start ${cellHeightClass} overflow-hidden leading-none`
  );

  // Inner digit track must disable shrinking, declare explicit 10*CELL_EM height, and translate in em (never %)
  assert.ok(
    odometerSrc.includes('className="flex flex-col shrink-0 will-change-transform"'),
    "Digit track must include flex flex-col shrink-0"
  );
  assert.ok(
    odometerSrc.includes("height: `${TRACK_HEIGHT_EM}em`"),
    "Digit track must declare explicit height in em"
  );
  assert.ok(
    odometerSrc.includes("transform: `translate3d(0, ${translateY}, 0)`"),
    "Digit track must translate via translate3d using explicit em offset"
  );
  assert.ok(
    !/translate3d\([^)]*%[^)]*\)/.test(odometerSrc),
    "OdometerNumber must never use % inside translate3d (clamped by flex container height)"
  );

  // Each digit cell must share exact CELL_EM height and vertical centering
  assert.ok(
    odometerSrc.includes(`${cellHeightClass} ${cellLeadingClass} flex items-center justify-center shrink-0`),
    `Digit cells must use ${cellHeightClass} ${cellLeadingClass} flex items-center justify-center shrink-0`
  );

  // Offset math invariant for digits 0..9
  const trackHeight = Number((cellEm * 10).toFixed(2));
  assert.equal(trackHeight, 11.5);
  for (let d = 0; d <= 9; d++) {
    const offset = Number((d * cellEm).toFixed(2));
    assert.ok(offset >= 0 && offset <= trackHeight - cellEm + 0.001);
  }
});

test("OdometerNumber preserves accessibility, reduced-motion, and scopeKey snap guards", () => {
  assert.ok(odometerSrc.includes('<span className="sr-only">{formatted}</span>'));
  assert.ok(odometerSrc.includes('aria-hidden="true"'));
  assert.ok(odometerSrc.includes("prefers-reduced-motion: reduce"));
  assert.ok(odometerSrc.includes("hasHydratedRef"));
  assert.ok(odometerSrc.includes("setAnimateRoll(false)"));
});

test("globals.css keeps a single keyframe block each for sheen and delta pill", () => {
  const sheenKeyframes = globalsCss.match(/@keyframes emerald-completion-sheen/g) ?? [];
  const deltaKeyframes = globalsCss.match(/@keyframes odometer-delta-fade/g) ?? [];
  assert.equal(sheenKeyframes.length, 1, "Expected exactly 1 emerald-completion-sheen @keyframes block");
  assert.equal(deltaKeyframes.length, 1, "Expected exactly 1 odometer-delta-fade @keyframes block");
});

test("sw.js keeps CACHE_NAME and RUNTIME_CACHE_NAME aligned and preserves mascot cache", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v\d+)";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
