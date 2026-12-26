import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const cardsVaultPath = path.join(frontendRoot, "src", "components", "CardsVaultView.tsx");
const stage2Path = path.join(frontendRoot, "src", "components", "cards", "Stage2CardSurface.tsx");
const badgesPath = path.join(frontendRoot, "src", "components", "cards", "CardBadges.tsx");
const stackItemPath = path.join(frontendRoot, "src", "components", "cards", "StackCardReorderItem.tsx");
const globalsCssPath = path.join(frontendRoot, "src", "app", "globals.css");
const swPath = path.join(frontendRoot, "public", "sw.js");

const cardsSrc = fs.readFileSync(cardsVaultPath, "utf8");
const stage2Src = fs.readFileSync(stage2Path, "utf8");
const badgesSrc = fs.readFileSync(badgesPath, "utf8");
const stackItemSrc = fs.readFileSync(stackItemPath, "utf8");
const globalsCss = fs.readFileSync(globalsCssPath, "utf8");
const swSrc = fs.readFileSync(swPath, "utf8");

test("Stage 2 card drives metallic sheen via useMotionValue + useTransform with zero per-frame useState", () => {
  assert.ok(stage2Src.includes("export function Stage2CardSurface("), "Stage2CardSurface helper must exist");

  assert.ok(!stage2Src.includes("useState"), "Stage2CardSurface must not use React useState for drag sheen");
  assert.ok(stage2Src.includes("useMotionValue(0)"), "Must initialize stage2DragX via useMotionValue(0)");
  assert.ok(stage2Src.includes("const stage2DragX = useMotionValue(0);"));
  assert.ok(
    stage2Src.includes('useTransform(stage2DragX, [-160, 0, 160], ["-55%", "-12%", "35%"])'),
    "Must map drag X to diagonal sheen translation"
  );
  assert.ok(
    stage2Src.includes("useTransform(\n    stage2DragX,") ||
      stage2Src.includes("useTransform(\r\n    stage2DragX,") ||
      stage2Src.includes("useTransform(stage2DragX, [-160"),
    "Must derive drag-boosted sheen opacity via useTransform"
  );
  assert.ok(stage2Src.includes("style={{ x: stage2DragX }}"), "Must bind stage2DragX to swipeable card");
  assert.ok(
    stage2Src.includes("style={{ x: stage2SheenX, opacity: stage2SheenOpacity }}"),
    "Must bind GPU-only sheen MotionValues to overlay"
  );
  assert.ok(stage2Src.includes('data-card-glint="true"'), "Must expose data-card-glint marker");
  assert.ok(stage2Src.includes("pointer-events-none"), "Sheen overlay must be pointer-events-none");
  assert.ok(stage2Src.includes("overflow-hidden"), "Card face must clip sheen overlay");
  assert.ok(stage2Src.includes("dragListener={false}"), "Must preserve dragListener={false}");
  assert.ok(stage2Src.includes("useDragControls()"), "Must preserve useDragControls()");
  assert.ok(
    stage2Src.includes("button, a, input, select, textarea, [data-no-card-drag='true']"),
    "Must keep interactive controls excluded from card drag"
  );
  assert.ok(
    stage2Src.includes("!prefersReducedMotion &&"),
    "Must disable drag-reactive sheen overlay under prefers-reduced-motion"
  );
});

test("Cycle Cleared payoff uses useZeroTransitionSheen, double-pulse haptic, and static steady seal", () => {
  assert.ok(
    cardsSrc.includes(
      "const activeCardClearSheenToken = useZeroTransitionSheen(\n    activeCardEffectiveDue,\n    vaultLoaded,\n    activeCard?.id\n  );"
    ) ||
      cardsSrc.includes(
        "const activeCardClearSheenToken = useZeroTransitionSheen(\r\n    activeCardEffectiveDue,\r\n    vaultLoaded,\r\n    activeCard?.id\r\n  );"
      ),
    "Must gate Stage 2 payoff strictly via useZeroTransitionSheen(activeCardEffectiveDue, vaultLoaded, activeCard?.id)"
  );
  assert.ok(
    cardsSrc.includes("usePrefersReducedMotion"),
    "Must honor prefers-reduced-motion across sheen, stamp, shimmer, and haptics"
  );
  assert.ok(
    badgesSrc.includes('data-card-cleared-seal="true"'),
    "Must render calm Cleared seal badge with data-card-cleared-seal attribute"
  );
  assert.ok(
    badgesSrc.includes("const shouldStamp = !reducedMotion && sheenToken > 0;"),
    "Must apply .card-cleared-stamp only while transition token is active and motion is enabled"
  );
  assert.ok(
    badgesSrc.includes("if (reducedMotion || sheenToken <= 0) return null;"),
    "Must render .card-cleared-shimmer only on genuine >0 -> 0 transition and when motion is enabled"
  );
  assert.ok(
    cardsSrc.includes("await logCardPaymentLocal(card, amountPaid, billingMonth);") &&
      cardsSrc.includes("triggerHaptic(amountPaid > 0 ? [10, 40, 10] : 10);"),
    "Must emit [10, 40, 10] double-pulse haptic after successful >0 clear"
  );
  assert.ok(
    stage2Src.includes("keep-dark-card card-specular-rim"),
    "Must apply static specular hairline rim to focused dark metallic cards"
  );
  assert.ok(
    cardsSrc.includes('if (walletTab !== "cards")'),
    "Must preserve walletTab === 'cards' back-stack gate"
  );
  assert.ok(
    stackItemSrc.includes("min-h-[44px] min-w-[44px]"),
    "Must preserve 44x44 Stage 1 grip-only reorder target"
  );
});

test("globals.css keeps single reduced-motion-gated keyframe blocks and specular rim", () => {
  assert.ok(globalsCss.includes(".card-specular-rim"), "Missing .card-specular-rim class");
  assert.ok(globalsCss.includes(".card-specular-rim::before"), "Missing .card-specular-rim::before hairline");

  const stampKeyframes = globalsCss.match(/@keyframes card-cleared-stamp/g) ?? [];
  const shimmerKeyframes = globalsCss.match(/@keyframes card-cleared-shimmer/g) ?? [];
  assert.equal(stampKeyframes.length, 1, "Expected exactly 1 card-cleared-stamp @keyframes block");
  assert.equal(shimmerKeyframes.length, 1, "Expected exactly 1 card-cleared-shimmer @keyframes block");

  const stampRuleMatch = globalsCss.match(
    /@media \(prefers-reduced-motion: no-preference\) \{\s*\.card-cleared-stamp \{[\s\S]*?\}\s*\}/
  );
  const shimmerRuleMatch = globalsCss.match(
    /@media \(prefers-reduced-motion: no-preference\) \{\s*\.card-cleared-shimmer \{[\s\S]*?\}\s*\}/
  );
  assert.ok(stampRuleMatch, ".card-cleared-stamp animation must be gated by prefers-reduced-motion: no-preference");
  assert.ok(shimmerRuleMatch, ".card-cleared-shimmer animation must be gated by prefers-reduced-motion: no-preference");
});

test("sw.js is aligned at >= v68 and preserves fintrack-mascot-v1", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 68, `Expected SW cache >= v68, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
