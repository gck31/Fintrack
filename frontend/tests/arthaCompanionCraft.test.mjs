import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const arthaMascotPath = path.join(frontendRoot, "src", "components", "ArthaMascot.tsx");
const homePath = path.join(frontendRoot, "src", "components", "HomeCommandCenter.tsx");
const roamPath = path.join(frontendRoot, "src", "components", "home", "ArthaRoamStage.tsx");
const orbitPath = path.join(frontendRoot, "src", "components", "home", "ArthaOrbitMenuStage.tsx");
const swPath = path.join(frontendRoot, "public", "sw.js");

const mascotSrc = fs.readFileSync(arthaMascotPath, "utf8");
const homeSrc = fs.readFileSync(homePath, "utf8");
const roamSrc = fs.readFileSync(roamPath, "utf8");
const orbitSrc = fs.readFileSync(orbitPath, "utf8");
const homeCombinedSrc = `${homeSrc}\n${roamSrc}\n${orbitSrc}`;
const swSrc = fs.readFileSync(swPath, "utf8");

test("ArthaMascot preserves isolated outer 3D tilt wrapper outside Framer motion transforms", () => {
  assert.ok(mascotSrc.includes("const tiltWrapperRef = useRef<HTMLDivElement | null>(null);"));
  assert.ok(mascotSrc.includes("perspective(600px) rotateX("));
  assert.ok(mascotSrc.includes("onPointerMove={handlePointerMove}"));
  assert.ok(mascotSrc.includes("onPointerLeave={handlePointerLeave}"));

  const layoutIdx = mascotSrc.indexOf("layoutId={isReducedMotion ? undefined : layoutId}");
  const tiltIdx = mascotSrc.indexOf("ref={tiltWrapperRef}");
  const buttonIdx = mascotSrc.indexOf('data-artha-poke="true"');

  assert.ok(layoutIdx >= 0, "Expected shared-element layoutId wrapper");
  assert.ok(tiltIdx > layoutIdx, "Outer 3D tilt wrapper must live inside layoutId dock wrapper");
  assert.ok(buttonIdx > tiltIdx, "Interactive motion.button must live inside isolated 3D tilt wrapper");

  // Confirm tilt wrapper itself is a plain <div>, never a <motion.div>
  const tiltTagStart = mascotSrc.lastIndexOf("<", tiltIdx);
  assert.ok(mascotSrc.slice(tiltTagStart, tiltIdx).includes("<div"));
  assert.ok(!mascotSrc.slice(tiltTagStart, tiltIdx).includes("<motion.div"));
});

test("ArthaMascot gates idle breathing, cross-fade, poke squash-and-stretch, and haptics on usePrefersReducedMotion", () => {
  assert.ok(
    mascotSrc.includes('import { usePrefersReducedMotion } from "./OdometerNumber";'),
    "Must import shared usePrefersReducedMotion hook"
  );
  assert.ok(
    mascotSrc.includes("const isReducedMotion = Boolean(reducedMotion || systemReducedMotion);"),
    "Must combine prop and system reduced-motion preferences"
  );

  // Calm ~4s GPU-only idle breathing cadence
  assert.ok(mascotSrc.includes("y: isThinking ? [0, -5, 0] : [0, -3, 0]"));
  assert.ok(mascotSrc.includes("scaleY: isThinking ? [1, 1.022, 1] : [1, 1.015, 1]"));
  assert.ok(mascotSrc.includes("duration: isThinking ? 1.4 : 4"));

  // Smooth zero-layout-jump pose cross-fade
  assert.ok(mascotSrc.includes('<AnimatePresence mode="sync" initial={false}>'));
  assert.ok(mascotSrc.includes("duration: 0.18"));
  assert.ok(mascotSrc.includes("absolute inset-0 w-full h-full flex items-center justify-center"));

  // Interactive tap-poke squash-and-stretch + gated 10ms haptic
  assert.ok(mascotSrc.includes('data-artha-poke="true"'));
  assert.ok(mascotSrc.includes("scaleX: [1, 1.14, 0.93, 1.03, 1]"));
  assert.ok(mascotSrc.includes("scaleY: [1, 0.86, 1.08, 0.98, 1]"));
  assert.ok(mascotSrc.includes("if (!isReducedMotion) {\n      triggerHaptic(10);\n    }") || mascotSrc.includes("if (!isReducedMotion) {\r\n      triggerHaptic(10);\r\n    }"));
  assert.ok(mascotSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});

test("ArthaThoughtCard renders compact horizontal layout with >=40px isolated action target and ArthaMascot drops floating roam bubble", () => {
  assert.ok(mascotSrc.includes("export interface ArthaThoughtCardProps"));
  assert.ok(mascotSrc.includes("export function ArthaThoughtCard("));
  assert.ok(mascotSrc.includes("actionLabel?: string;"));
  assert.ok(mascotSrc.includes("actionHref?: string;"));
  assert.ok(mascotSrc.includes('data-artha-bubble-action="true"'));
  assert.ok(mascotSrc.includes("min-h-[40px]"));
  assert.ok(!mascotSrc.includes("min-h-[32px]"), "Thought Card action pill must not regress below 40px");
  assert.ok(mascotSrc.includes("whitespace-nowrap"));
  assert.ok(mascotSrc.includes("e.stopPropagation();"));
  assert.ok(mascotSrc.includes("flex items-center justify-between gap-2.5"));
  assert.ok(mascotSrc.includes("min-w-0 flex-1 flex items-start gap-2"));
  assert.ok(mascotSrc.includes("shrink-0 cursor-pointer"));
  assert.ok(mascotSrc.includes("line-clamp-2"));
  assert.ok(mascotSrc.includes('className="mt-2 max-w-[280px] z-20"'));
  assert.ok(mascotSrc.includes('bubblePlacement === "inline"'));
  assert.ok(
    mascotSrc.includes('mode === "menu" && (mood === "alert" || mood === "urgent" || mood === "thinking")'),
    "Menu mood pill must render only for alert/urgent/thinking"
  );

  // Regression guard: floating bubble anchored on patrolling mascot clips off 360px edges
  assert.ok(!mascotSrc.includes("absolute bottom-full"), "Must not anchor roaming Thought Bubble via absolute bottom-full");
  assert.ok(!mascotSrc.includes("w-max max-w-[244px]"), "Must not use w-max max-w-[244px] floating bubble sizing");
  assert.ok(!mascotSrc.includes('bubblePlacement === "floating"'), "Floating roam placement must stay removed");
});

test("HomeCommandCenter wires stage-anchored Thought Card, LayoutGroup dock glide, backStack migration, and preserves presenter focus", () => {
  assert.ok(homeSrc.includes('import { AnimatePresence, LayoutGroup } from "framer-motion";'));
  assert.ok(homeSrc.includes('import { usePrefersReducedMotion } from "./OdometerNumber";'));
  assert.ok(homeSrc.includes('import { useBackLayer } from "@/lib/backStack";'));
  assert.ok(homeSrc.includes("`home-stage:${stageMode}`"));
  assert.ok(!homeSrc.includes('window.addEventListener("fintrack:android-back"'), "Home must use backStack.ts instead of raw android-back listener");
  assert.ok(!homeSrc.includes("createPortal("), "QuickSearch must use portaled <BottomSheet> instead of raw createPortal");
  assert.ok(homeSrc.includes('<LayoutGroup id="artha-home-stage">'));
  assert.ok(homeSrc.includes('const sharedDockLayoutId = prefersReducedMotion ? undefined : "artha-companion-dock";'));
  assert.ok(homeCombinedSrc.includes("layoutId={sharedDockLayoutId}"));
  assert.ok(homeCombinedSrc.includes("layoutId={isSmViewport ? sharedDockLayoutId : undefined}"));
  assert.ok(homeCombinedSrc.includes("layoutId={!isSmViewport ? sharedDockLayoutId : undefined}"));

  // Stage-anchored Thought Card inside roam stage (not floating above patrolling mascot)
  const roamIdx = roamSrc.indexOf('key="stage-roam"');
  const stageCardIdx = roamSrc.indexOf("<ArthaThoughtCard", roamIdx);
  const roamMascotIdx = roamSrc.indexOf('mode="roam"', roamIdx);
  assert.ok(roamIdx >= 0 && stageCardIdx > roamIdx && roamMascotIdx > stageCardIdx, "ArthaThoughtCard must render in-flow above the patrolling ArthaMascot inside stage-roam");
  assert.ok(roamSrc.includes("w-full max-w-full px-1"), "Stage Thought Card wrapper must stay bounded to stage width");
  assert.ok(roamSrc.includes('bubblePlacement="none"'), "Roaming ArthaMascot must disable attached bubble");
  assert.ok(!homeCombinedSrc.includes("pt-24 sm:pt-28"), "Oversized pt-24 spacer for old floating bubble must be removed");
  assert.ok(!homeCombinedSrc.includes("bubbleAlign="), "Unused bubbleAlign prop must be removed");

  // Real-telemetry contextual routes (no hardcoded fake numbers)
  assert.ok(homeSrc.includes('actionLabel: "Pay Bills →"'));
  assert.ok(homeSrc.includes('actionHref: "/expenses"'));
  assert.ok(homeSrc.includes('actionLabel: "Wallet →"'));
  assert.ok(homeSrc.includes('actionHref: "/cards"'));
  assert.ok(homeSrc.includes('actionLabel: "Portfolio →"'));
  assert.ok(homeSrc.includes('actionHref: "/tools?tool=strategy-ledger"'));
  assert.ok(homeSrc.includes('actionLabel: "Sync →"'));
  assert.ok(homeSrc.includes('actionHref: "/sync"'));

  // Menu poke cycles witty lines without closing the menu
  assert.ok(homeSrc.includes('if (stageMode === "menu") {'));
  assert.ok(homeSrc.includes("setThoughtIdx((prev) => prev + 1);"));

  // Focused Ask Artha still hides below-the-fold sections + preserves data-no-tab-swipe
  assert.ok(homeSrc.includes('{stageMode !== "presenter" && ('));
  assert.ok(homeSrc.includes('data-no-tab-swipe="true"'));
});

test("sw.js is aligned at >= v73 and preserves fintrack-mascot-v1", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 73, `Expected SW cache >= v73, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
