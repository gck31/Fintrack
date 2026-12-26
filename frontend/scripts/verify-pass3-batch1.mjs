import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const ts = require("typescript");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

function loadTsModule(relPath, stubs = {}) {
  const fullPath = path.join(frontendRoot, relPath);
  const source = fs.readFileSync(fullPath, "utf8");
  const { outputText } = ts.transpileModule(source, {
    fileName: fullPath,
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      jsx: ts.JsxEmit.ReactJSX,
      esModuleInterop: true,
    },
  });

  const mod = { exports: {} };
  const customRequire = (spec) => {
    if (Object.prototype.hasOwnProperty.call(stubs, spec)) {
      return stubs[spec];
    }
    return require(spec);
  };

  const fn = new Function("require", "module", "exports", "__filename", "__dirname", outputText);
  fn(customRequire, mod, mod.exports, fullPath, path.dirname(fullPath));
  return mod.exports;
}

const reactStub = {
  __esModule: true,
  default: { createElement: () => null, Fragment: Symbol("Fragment") },
  useState: (v) => [v, () => {}],
  useEffect: () => {},
  useCallback: (fn) => fn,
  Fragment: Symbol("Fragment"),
};
const jsxStub = {
  jsx: () => null,
  jsxs: () => null,
  Fragment: Symbol("Fragment"),
};
const lucideStub = new Proxy({}, { get: () => () => null });

const renderer = loadTsModule("src/components/AiBriefingRenderer.tsx", {
  react: reactStub,
  "react/jsx-runtime": jsxStub,
  "lucide-react": lucideStub,
});

const contextBuilder = loadTsModule("src/lib/aiContextBuilder.ts", {
  "./db": { db: {} },
  "./finance": {
    CORE_BUDGET_CAP: 0,
    computeBudgetStreak: () => ({}),
    computeDynamicModesForMonth: () => ({ modes: [] }),
    getEffectiveMonthExpenses: () => [],
    getSortedMonthLabels: () => [],
    getStoredActiveMonth: () => "Jan-26",
  },
  "./format": { formatINR: String, ordinalDay: String },
  "./strategyLedger": {
    computeCrossStrategyOverlap: () => [],
    computeStrategySummary: () => ({}),
    formatQty: String,
    formatStrategyMoney: String,
    inferHoldingSector: () => "",
  },
  "./subscriptions": {
    computeSubscriptionsSummary: () => ({
      activeCount: 0,
      effectiveMonthlyInr: 0,
      effectiveAnnualInr: 0,
      nextRenewal: null,
    }),
  },
});

const advisor = loadTsModule("src/lib/aiAdvisor.ts", {
  react: reactStub,
  "@capacitor/core": {
    Capacitor: { isNativePlatform: () => false },
    CapacitorHttp: { request: async () => ({ status: 200, data: {} }) },
  },
  "./api": { getSyncHeaders: (h) => h, resolveApiUrl: (p) => p },
});

const mascotEngine = loadTsModule("src/lib/arthaMascotEngine.ts");
const mascotPools = loadTsModule("src/lib/arthaMascotPools.ts", {
  "./arthaMascotEngine": mascotEngine,
});

// --- B1: Markdown listStart & Executive Takeaway callout ---
const takeawayBlocks = renderer.parseMarkdownBlocks("**Executive Takeaway:** strong quarter");
assert.equal(takeawayBlocks.length, 1);
assert.equal(takeawayBlocks[0].type, "callout", "Takeaway line must render as callout, not list");
assert.equal(takeawayBlocks[0].text, "**Executive Takeaway:** strong quarter");

const boldOnlyBlocks = renderer.parseMarkdownBlocks("**Executive Takeaway: strong quarter**");
assert.equal(boldOnlyBlocks[0].type, "callout", "Bold-only opening line must render as callout");

const negNumBlocks = renderer.parseMarkdownBlocks("-5% MoM decline");
assert.equal(negNumBlocks[0].type, "paragraph", "'-5% MoM' must NOT parse as list bullet");

const decimalBlocks = renderer.parseMarkdownBlocks("3.5% return in Q4");
assert.equal(decimalBlocks[0].type, "paragraph", "'3.5% return' must NOT parse as ordered list");

const realLists = renderer.parseMarkdownBlocks("- alpha\n* beta\n• gamma\n\n1) first\n2. second");
assert.equal(realLists.length, 2);
assert.equal(realLists[0].type, "list");
assert.equal(realLists[0].ordered, false);
assert.equal(realLists[0].items.length, 3);
assert.equal(realLists[1].type, "list");
assert.equal(realLists[1].ordered, true);
assert.equal(realLists[1].items.length, 2);

// --- Q1: Signed percentage badge split regex ---
const rangeTokens = renderer.splitPnlBadgeTokens("Expected range 10-15% and 3.5-4.2% or word-15%");
assert.equal(
  rangeTokens.filter((t) => t.badge === "neg").length,
  0,
  "Ranges like 10-15% must produce 0 negative badges"
);

const parenAndNeg = renderer.splitPnlBadgeTokens("Down (-15%), MoM -5.2%, YoY +12.4%");
assert.deepEqual(
  parenAndNeg.filter((t) => t.badge !== null),
  [
    { text: "(-15%)", badge: "neg" },
    { text: "-5.2%", badge: "neg" },
    { text: "+12.4%", badge: "pos" },
  ]
);

// --- B2: Goal check-in latestLog ---
const prependedLogs = [
  { yearLabel: "2026", value: 250000, updatedAt: "2026-12-20T10:00:00.000Z" },
  { yearLabel: "2025", value: 150000, updatedAt: "2025-12-20T10:00:00.000Z" },
];
assert.equal(contextBuilder.pickLatestGoalLog(prependedLogs)?.value, 250000);

const unsortedLogs = [
  { yearLabel: "2024", value: 100000, updatedAt: "2024-05-01T00:00:00.000Z" },
  { yearLabel: "2026", value: 300000, updatedAt: "2026-11-01T00:00:00.000Z" },
  { yearLabel: "2025", value: 200000, updatedAt: "2025-05-01T00:00:00.000Z" },
];
assert.equal(contextBuilder.pickLatestGoalLog(unsortedLogs)?.value, 300000);

const invalidTsLogs = [
  { yearLabel: "2026", value: 400000, updatedAt: "not-a-date" },
  { yearLabel: "2025", value: 100000, updatedAt: "also-bad" },
];
assert.equal(contextBuilder.pickLatestGoalLog(invalidTsLogs)?.value, 400000);
assert.equal(contextBuilder.pickLatestGoalLog([]), null);

// --- S1: Stopwords ---
const queryTokens = contextBuilder.tokenizeQueryEntities(
  "How can I check the returns for this portfolio with my HDFC card?"
);
assert.ok(!queryTokens.includes("how"));
assert.ok(!queryTokens.includes("can"));
assert.ok(!queryTokens.includes("the"));
assert.ok(!queryTokens.includes("for"));
assert.ok(!queryTokens.includes("this"));
assert.ok(!queryTokens.includes("with"));
assert.ok(queryTokens.includes("returns"));
assert.ok(queryTokens.includes("portfolio"));
assert.ok(queryTokens.includes("hdfc"));
assert.ok(queryTokens.includes("card"));

// --- S1: Typed cancel sentinel ---
const cancelErr = new advisor.AiCancelledError();
assert.equal(advisor.isAiCancelledError(cancelErr), true);
assert.equal(advisor.isAiCancelledError(new Error("Request cancelled.")), false);
assert.equal(advisor.isAiCancelledError({ isCancelled: true }), true);

// --- R1: Offline-first mood ---
assert.equal(
  mascotEngine.computeArthaMood({
    isOnline: false,
    pendingSyncCount: 3,
    inNetPnl: 5000,
    usNetPnl: 0,
    todayDayOfMonth: 10,
  }),
  "bullish",
  "Routine offline-first edits must not mask bullish mood"
);
assert.equal(
  mascotEngine.computeArthaMood({
    isOnline: false,
    pendingSyncCount: 2,
    streakMonths: 3,
    todayDayOfMonth: 10,
  }),
  "proud",
  "Routine offline-first edits must not mask proud mood"
);
assert.equal(
  mascotEngine.computeArthaMood({
    isOnline: true,
    pendingSyncCount: 25,
    inNetPnl: 5000,
    todayDayOfMonth: 10,
  }),
  "cautious",
  "High stale pending queue (>=25) must trigger cautious"
);

// --- R1: Currency integrity (FX conversion) ---
const resolvedWithFx = mascotEngine.resolveArthaTelemetry({
  inNetPnl: -5000,
  usNetPnl: 100,
  latestFxRateInr: 84,
});
assert.equal(resolvedWithFx.netPortfolioPnl, 3400);
assert.equal(
  mascotEngine.computeArthaMood({
    inNetPnl: -5000,
    usNetPnl: 100,
    latestFxRateInr: 84,
    todayDayOfMonth: 10,
  }),
  "bullish"
);
const resolvedDefaultFx = mascotEngine.resolveArthaTelemetry({
  inNetPnl: -5000,
  usNetPnl: 100,
});
assert.equal(resolvedDefaultFx.netPortfolioPnl, -5000 + 100 * mascotEngine.DEFAULT_USD_INR_FX_RATE);

// --- R1: Light-mode exclusion of night-owl across ALL modes/contexts ---
for (const persona of ["solo_him", "solo_her", "couple"]) {
  const lightNonRoam = mascotPools.getEffectiveWeightedPool("calm", persona, {
    isDarkMode: false,
    roamAmbient: false,
  });
  assert.ok(
    !lightNonRoam.some((p) => p.slug === "night-owl"),
    `night-owl must be excluded in Light mode (non-roam) for ${persona}`
  );
  assert.ok(lightNonRoam.length > 0, `pool must remain non-empty for ${persona}`);

  const darkNonRoam = mascotPools.getEffectiveWeightedPool("calm", persona, {
    isDarkMode: true,
    roamAmbient: false,
  });
  assert.ok(
    darkNonRoam.some((p) => p.slug === "night-owl"),
    `night-owl should remain eligible in Dark mode for ${persona}`
  );
}

console.log("PASS3_BATCH1_UNIT_CHECKS_OK");
