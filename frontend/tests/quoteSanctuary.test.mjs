import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  FINANCE_QUOTES_BANK,
  FINANCE_QUOTE_TOPICS,
} from "../src/lib/financeQuotesBank.ts";
import {
  ARTHA_PREVIEW_QUOTE_EVENT,
  IDLE_THRESHOLD_MS,
  LAST_ACTIVE_AT_STORAGE_KEY,
  QUOTE_CADENCE_STORAGE_KEY,
  QUOTE_SEEN_STORAGE_KEY,
  pickNextQuote,
  shouldShowQuoteSanctuary,
} from "../src/lib/quoteSanctuary.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const repoRoot = path.resolve(frontendRoot, "..");

const quoteSanctuaryComponentSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "QuoteSanctuary.tsx"),
  "utf8"
);
const quoteBankSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "lib", "financeQuotesBank.ts"),
  "utf8"
);
const appShellSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "AppShell.tsx"),
  "utf8"
);
const appUpdatesPanelSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "components", "sync", "AppUpdatesPanel.tsx"),
  "utf8"
);
const globalsSrc = fs.readFileSync(
  path.join(frontendRoot, "src", "app", "globals.css"),
  "utf8"
);
const swSrc = fs.readFileSync(
  path.join(frontendRoot, "public", "sw.js"),
  "utf8"
);

const MOJIBAKE_RE = /(\uFFFD|Ã[\x80-\xBF]|â€|Â[\xA0-\xBF]|┬╖|ΓÇ|Γé╣)/;

test("shouldShowQuoteSanctuary enforces idle_30m, every_open, and off cadences", () => {
  const now = 1_760_000_000_000;
  assert.equal(IDLE_THRESHOLD_MS, 30 * 60 * 1000);
  assert.equal(QUOTE_CADENCE_STORAGE_KEY, "artha_quote_cadence_v1");
  assert.equal(QUOTE_SEEN_STORAGE_KEY, "artha_quote_seen_v1");
  assert.equal(LAST_ACTIVE_AT_STORAGE_KEY, "artha_last_active_at_v1");
  assert.equal(ARTHA_PREVIEW_QUOTE_EVENT, "artha:preview-quote");

  // Off always returns false
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "off", isColdStart: true, lastActiveAtMs: null, nowMs: now }),
    false
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "off", isColdStart: false, lastActiveAtMs: now - IDLE_THRESHOLD_MS * 4, nowMs: now }),
    false
  );

  // every_open always shows on cold start, and respects idle threshold when returning from background
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "every_open", isColdStart: true, lastActiveAtMs: now - 5_000, nowMs: now }),
    true
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "every_open", isColdStart: false, lastActiveAtMs: now - 5_000, nowMs: now }),
    false
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "every_open", isColdStart: false, lastActiveAtMs: now - IDLE_THRESHOLD_MS, nowMs: now }),
    true
  );

  // idle_30m shows on missing lastActiveAtMs or >= 30m idle, hides when < 30m idle
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "idle_30m", isColdStart: true, lastActiveAtMs: null, nowMs: now }),
    true
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "idle_30m", isColdStart: true, lastActiveAtMs: now - IDLE_THRESHOLD_MS + 1, nowMs: now }),
    false
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "idle_30m", isColdStart: true, lastActiveAtMs: now - IDLE_THRESHOLD_MS, nowMs: now }),
    true
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "idle_30m", isColdStart: false, lastActiveAtMs: now - IDLE_THRESHOLD_MS - 1_000, nowMs: now }),
    true
  );
  assert.equal(
    shouldShowQuoteSanctuary({ cadence: "idle_30m", isColdStart: false, lastActiveAtMs: now - 10 * 60 * 1000, nowMs: now }),
    false
  );
});

test("pickNextQuote cycles through bank without immediate repeats and resets cleanly", () => {
  const sample = FINANCE_QUOTES_BANK.slice(0, 5);
  let seen = [];
  const picked = [];

  for (let i = 0; i < sample.length; i += 1) {
    const res = pickNextQuote(sample, seen, () => 0);
    assert.equal(res.didResetCycle, false);
    assert.ok(!seen.includes(res.quote.id), `Quote ${res.quote.id} repeated before cycle reset`);
    seen = res.nextSeenIds;
    picked.push(res.quote.id);
  }

  assert.equal(new Set(picked).size, sample.length);

  // Exhausted bank resets cleanly and avoids repeating the last seen quote
  const lastId = picked[picked.length - 1];
  const resetRes = pickNextQuote(sample, seen, () => 0);
  assert.equal(resetRes.didResetCycle, true);
  assert.equal(resetRes.nextSeenIds.length, 1);
  assert.equal(resetRes.nextSeenIds[0], resetRes.quote.id);
  assert.notEqual(resetRes.quote.id, lastId);
});

test("financeQuotesBank has >= 80 unique finance quotes, valid topics, and 0 UTF-8 mojibake", () => {
  assert.ok(
    FINANCE_QUOTES_BANK.length >= 80,
    `Expected >= 80 quotes, got ${FINANCE_QUOTES_BANK.length}`
  );

  const validTopics = new Set(FINANCE_QUOTE_TOPICS);
  const seenIds = new Set();
  const seenTexts = new Set();
  const coveredTopics = new Set();

  for (const q of FINANCE_QUOTES_BANK) {
    assert.ok(typeof q.id === "string" && q.id.trim().length > 0, "Quote id must be non-empty");
    assert.ok(typeof q.text === "string" && q.text.trim().length > 0, `Empty text for ${q.id}`);
    assert.ok(typeof q.author === "string" && q.author.trim().length > 0, `Empty author for ${q.id}`);
    assert.ok(validTopics.has(q.topic), `Invalid topic ${q.topic} for ${q.id}`);
    assert.ok(!seenIds.has(q.id), `Duplicate quote id: ${q.id}`);
    const normalizedText = q.text.trim().toLowerCase();
    assert.ok(!seenTexts.has(normalizedText), `Duplicate quote text for ${q.id}`);
    assert.ok(!MOJIBAKE_RE.test(q.text), `UTF-8 mojibake detected in quote ${q.id}: ${q.text}`);
    assert.ok(!MOJIBAKE_RE.test(q.author), `UTF-8 mojibake detected in author for ${q.id}: ${q.author}`);

    seenIds.add(q.id);
    seenTexts.add(normalizedText);
    coveredTopics.add(q.topic);
  }

  for (const topic of FINANCE_QUOTE_TOPICS) {
    assert.ok(coveredTopics.has(topic), `Topic ${topic} has no quotes`);
  }
  assert.ok(!MOJIBAKE_RE.test(quoteBankSrc), "Raw financeQuotesBank.ts contains mojibake");
});

test("QuoteSanctuary component and integrations satisfy offline, portal, drag, motion, and backStack contracts", () => {
  assert.ok(quoteSanctuaryComponentSrc.includes("createPortal("), "Must portal overlay to document.body");
  assert.ok(quoteSanctuaryComponentSrc.includes("document.body"), "Must portal into document.body");
  assert.ok(quoteSanctuaryComponentSrc.includes('data-no-tab-swipe="true"'), "Must block tab swipe");
  assert.ok(quoteSanctuaryComponentSrc.includes('drag={prefersReducedMotion ? false : "x"}'), "Must support horizontal drag='x' with reduced motion guard");
  assert.ok(quoteSanctuaryComponentSrc.includes("useReducedMotion"), "Must respect useReducedMotion");
  assert.ok(quoteSanctuaryComponentSrc.includes("useBackLayer"), "Must register on backStack");
  assert.ok(quoteSanctuaryComponentSrc.includes('"artha-quote-sanctuary"'), "Must use stable backLayer id");
  assert.ok(quoteSanctuaryComponentSrc.includes("50"), "Must register priority 50 on backStack");
  assert.ok(quoteSanctuaryComponentSrc.includes("navigator.vibrate?.(10)"), "Must provide haptic feedback");
  assert.ok(quoteSanctuaryComponentSrc.includes("font-serif"), "Must use editorial serif typography");
  assert.ok(quoteSanctuaryComponentSrc.includes("z-[80]"), "Must stack above modals at z-[80]");
  assert.ok(quoteSanctuaryComponentSrc.includes("env(safe-area-inset-top)"), "Must pad top safe area");
  assert.ok(quoteSanctuaryComponentSrc.includes("env(safe-area-inset-bottom)"), "Must pad bottom safe area");

  assert.ok(appShellSrc.includes("<QuoteSanctuary"), "AppShell must render QuoteSanctuary");
  assert.ok(appShellSrc.includes("useQuoteSanctuary()"), "AppShell must use useQuoteSanctuary hook");

  assert.ok(appUpdatesPanelSrc.includes("Launch Quote Sanctuary"), "Settings must include Launch Quote Sanctuary card");
  assert.ok(appUpdatesPanelSrc.includes("ARTHA_PREVIEW_QUOTE_EVENT"), "Settings Preview must dispatch ARTHA_PREVIEW_QUOTE_EVENT");
  assert.ok(appUpdatesPanelSrc.includes("Preview Quote"), "Settings must include Preview Quote button");

  assert.ok(globalsSrc.includes("html.light .quote-sanctuary-canvas"), "globals.css must include Light mode QuoteSanctuary styles");
  assert.ok(!MOJIBAKE_RE.test(quoteSanctuaryComponentSrc), "QuoteSanctuary.tsx contains mojibake");
});

test("sw.js is bumped to >= v78 and .agent / .cursor ideology rules remain byte-identical", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "fintrack-pwa-v(\d+)";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "fintrack-pwa-v(\d+)-runtime";/);
  assert.ok(cacheMatch && runtimeMatch);
  assert.equal(cacheMatch[1], runtimeMatch[1]);
  assert.ok(Number(cacheMatch[1]) >= 78, `Expected SW cache >= v78, got v${cacheMatch[1]}`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));

  const agentRule = fs.readFileSync(path.join(repoRoot, ".agent", "rules", "fintrack-ux-ideology.md"));
  const cursorRule = fs.readFileSync(path.join(repoRoot, ".cursor", "rules", "fintrack-ux-ideology.mdc"));
  assert.ok(agentRule.equals(cursorRule), ".agent and .cursor fintrack-ux-ideology rule files must be byte-identical");
});
