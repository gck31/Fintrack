import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");
const srcRoot = path.join(frontendRoot, "src");
const componentsRoot = path.join(srcRoot, "components");

const globalsSrc = fs.readFileSync(path.join(srcRoot, "app", "globals.css"), "utf8");
const homeSrc = fs.readFileSync(path.join(componentsRoot, "HomeCommandCenter.tsx"), "utf8");
const swSrc = fs.readFileSync(path.join(frontendRoot, "public", "sw.js"), "utf8");

function collectTsxFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTsxFiles(full));
    } else if (entry.isFile() && entry.name.endsWith(".tsx")) {
      results.push(full);
    }
  }
  return results;
}

function getCoveredLightOpacityClasses(cssText) {
  const covered = new Set();
  const selectorMatches = cssText.match(/html\.light\s+[^{]+/g) || [];
  const selectorText = selectorMatches.join("\n");
  const escapedTokenRe =
    /bg-\\\[\\#(0D0D0F|16161A|141418|111114)\\\]\\\/(\d+|\\\[[\d.]+\\\])/gi;
  let match;
  while ((match = escapedTokenRe.exec(selectorText)) !== null) {
    const hex = match[1].toUpperCase();
    const alpha = match[2].replace(/\\([[\]])/g, "$1");
    covered.add(`bg-[#${hex}]/${alpha}`);
  }
  return covered;
}

test("all dark hex bg opacity variants in components have matching html.light overrides", () => {
  const covered = getCoveredLightOpacityClasses(globalsSrc);
  const usedRe = /bg-\[#(0D0D0F|16161A|141418|111114)\]\/(\d+|\[[\d.]+\])/gi;
  const missing = [];

  for (const file of collectTsxFiles(componentsRoot)) {
    const rel = path.relative(frontendRoot, file).replace(/\\/g, "/");
    const content = fs.readFileSync(file, "utf8");
    let match;
    while ((match = usedRe.exec(content)) !== null) {
      const normalized = `bg-[#${match[1].toUpperCase()}]/${match[2]}`;
      if (!covered.has(normalized)) {
        const lineNo = content.slice(0, match.index).split("\n").length;
        missing.push(`${rel}:${lineNo} -> ${normalized}`);
      }
    }
  }

  assert.deepEqual(
    missing,
    [],
    `Found dark hex opacity classes missing html.light overrides in globals.css:\n${missing.join("\n")}`
  );
});

test("HomeCommandCenter reserves full viewport min-height strictly for presenter mode", () => {
  assert.ok(
    homeSrc.includes('"min-h-[380px] sm:min-h-[420px]"'),
    "roam/menu hero card should use balanced min-h-[380px] sm:min-h-[420px]"
  );
  assert.ok(
    !homeSrc.includes("min-h-[calc(100dvh-11.5rem)]"),
    "roam/menu hero card must not stretch to calc(100dvh-11.5rem)"
  );
});

test("sw.js bumps cache cleanly to >= v77 and keeps fintrack-mascot-v1 untouched", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "fintrack-pwa-v(\d+)";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "fintrack-pwa-v(\d+)-runtime";/);
  assert.ok(cacheMatch && runtimeMatch, "Expected versioned CACHE_NAME and RUNTIME_CACHE_NAME");
  assert.equal(cacheMatch[1], runtimeMatch[1], "CACHE_NAME and RUNTIME_CACHE_NAME versions must match");
  assert.ok(Number(cacheMatch[1]) >= 77, `Expected SW cache >= v77, got v${cacheMatch[1]}`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
