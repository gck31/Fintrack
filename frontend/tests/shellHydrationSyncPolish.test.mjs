import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const frontendRoot = path.resolve(__dirname, "..");

const read = (...parts) => fs.readFileSync(path.join(frontendRoot, ...parts), "utf8");

const skeletonSrc = read("src", "components", "FinTrackSkeleton.tsx");
const globalsSrc = read("src", "app", "globals.css");
const syncSrc = read("src", "lib", "sync.ts");
const appShellSrc = read("src", "components", "AppShell.tsx");
const homeSrc = read("src", "components", "HomeCommandCenter.tsx");
const homeStatusSrc = read("src", "components", "home", "HomeStatusStrip.tsx");
const dashboardSrc = read("src", "components", "DashboardView.tsx");
const desktopLedgerSrc = read("src", "components", "dashboard", "DesktopExpenseLedger.tsx");
const cardsSrc = read("src", "components", "CardsVaultView.tsx");
const strategySrc = read("src", "components", "tools", "StrategyLedgerTool.tsx");
const useStrategyLedgerSrc = read("src", "components", "tools", "strategy", "useStrategyLedger.ts");
const syncExportSrc = read("src", "components", "SyncExportView.tsx");
const swSrc = read("public", "sw.js");

test("FinTrackSkeleton exports decorative aria-hidden SkeletonBlock with skeleton-shimmer", () => {
  assert.ok(skeletonSrc.includes("export function SkeletonBlock("));
  assert.ok(skeletonSrc.includes('aria-hidden="true"'));
  assert.ok(skeletonSrc.includes("skeleton-shimmer"));
});

test("globals.css defines single reduced-motion-gated skeleton-shimmer and ambient-ribbon-sweep keyframes with html.light parity", () => {
  const skelMatches = globalsSrc.match(/@keyframes\s+skeleton-shimmer\b/g) || [];
  const ribbonMatches = globalsSrc.match(/@keyframes\s+ambient-ribbon-sweep\b/g) || [];
  assert.equal(skelMatches.length, 1, "Expected exactly one @keyframes skeleton-shimmer block");
  assert.equal(ribbonMatches.length, 1, "Expected exactly one @keyframes ambient-ribbon-sweep block");

  const reducedGateIdx = globalsSrc.lastIndexOf("@media (prefers-reduced-motion: no-preference)");
  assert.ok(reducedGateIdx >= 0, "Expected @media (prefers-reduced-motion: no-preference) gate");
  assert.ok(
    globalsSrc.indexOf("@keyframes skeleton-shimmer") > reducedGateIdx,
    "@keyframes skeleton-shimmer must be gated inside prefers-reduced-motion: no-preference"
  );
  assert.ok(
    globalsSrc.indexOf("@keyframes ambient-ribbon-sweep") > reducedGateIdx,
    "@keyframes ambient-ribbon-sweep must be gated inside prefers-reduced-motion: no-preference"
  );

  // Dark & Light parity + static reduced-motion fallback on ribbon
  assert.ok(globalsSrc.includes("html.light .skeleton-shimmer"));
  assert.ok(globalsSrc.includes(".ambient-ribbon-bar"));
  assert.ok(globalsSrc.includes("rgba(52, 211, 153, 0.75)"));
});

test("sync.ts and StrategyLedgerTool emit fintrack:ambient-activity inside try/finally", () => {
  assert.ok(syncSrc.includes('export const AMBIENT_ACTIVITY_EVENT = "fintrack:ambient-activity";'));
  assert.ok(syncSrc.includes("export function emitAmbientActivity("));
  assert.ok(syncSrc.includes('emitAmbientActivity({ source: "lan-sync", status: "start", manual });'));
  assert.ok(syncSrc.includes("pushed_total ?? 0) + (data.stats?.pulled_total ?? 0)"));

  const syncFinallyIdx = syncSrc.indexOf("} finally {", syncSrc.indexOf("export async function syncWithServer("));
  assert.ok(syncFinallyIdx >= 0, "syncWithServer must have a finally block");
  assert.ok(
    syncSrc.slice(syncFinallyIdx, syncFinallyIdx + 260).includes("emitAmbientActivity("),
    "syncWithServer must emit completion/error in finally so ribbon never gets stuck"
  );

  assert.ok(useStrategyLedgerSrc.includes('emitAmbientActivity({ source: "cmp-refresh", status: "start", manual: true });'));
  const cmpFinallyIdx = useStrategyLedgerSrc.indexOf("} finally {", useStrategyLedgerSrc.indexOf("const handleFetchCmps"));
  assert.ok(cmpFinallyIdx >= 0, "handleFetchCmps must have a finally block");
  assert.ok(
    useStrategyLedgerSrc.slice(cmpFinallyIdx, cmpFinallyIdx + 300).includes("emitAmbientActivity("),
    "handleFetchCmps must emit completion/error in finally so ribbon never gets stuck"
  );

  // Manual triggers opt into manual: true so 0-edit manual syncs announce cleanly
  // (HomeCommandCenter removed duplicate Sync Now; manual sync lives in AppShell + /sync)
  assert.ok(appShellSrc.includes("syncWithServer(false, { manual: !silent })"));
  assert.ok(syncExportSrc.includes("syncWithServer(full, { manual: true })"));
  assert.ok(!homeSrc.includes("handleHomeSync"), "HomeCommandCenter must not duplicate Sync Now handler");
  assert.ok(!homeSrc.includes(">Sync Now<"), "HomeCommandCenter must not duplicate Sync Now button");
});

test("AppShell renders non-blocking 2px ribbon, Settings tab pulse, interactive streak popover, and unified z-[65] toast queue with /sync suppression", () => {
  assert.ok(appShellSrc.includes("AMBIENT_ACTIVITY_EVENT"));
  assert.ok(appShellSrc.includes("activeOpsRef"));
  assert.ok(appShellSrc.includes('data-ambient-ribbon="true"'));
  assert.ok(appShellSrc.includes("pointer-events-none fixed top-0 inset-x-0 z-[65] h-[2px] overflow-hidden"));
  assert.ok(appShellSrc.includes("ambient-ribbon-bar"));

  assert.ok(appShellSrc.includes('data-settings-sync-pulse="true"'));
  const pulseCount = (appShellSrc.match(/data-settings-sync-pulse="true"/g) || []).length;
  assert.equal(pulseCount, 2, "Settings sync pulse must appear on both desktop sidebar and mobile bottom tab");
  assert.ok(appShellSrc.includes("}, 1800);"), "Settings pulse timer must auto-fade after ~1.8s");

  // Single unified z-[65] toast queue (no overlapping z-40 toast anchor)
  assert.ok(appShellSrc.includes('data-ambient-toast="true"'));
  assert.ok(appShellSrc.includes("bottom-[calc(5.25rem+env(safe-area-inset-bottom))] lg:bottom-6"));
  assert.ok(appShellSrc.includes('role="region"'));
  assert.ok(appShellSrc.includes('aria-label="Notifications"'));
  assert.ok(!appShellSrc.includes("z-40 flex flex-col items-end"), "Separate overlapping z-40 toast stack must stay removed");
  assert.ok(appShellSrc.includes('role="status"'));
  assert.ok(appShellSrc.includes('aria-live="polite"'));
  assert.ok(appShellSrc.includes("}, 2800);"), "Ambient toast timer must auto-dismiss after ~2.8s");
  assert.ok(appShellSrc.includes('currentPath !== "/sync"'), "Must suppress LAN sync toast while on /sync");
  assert.ok(appShellSrc.includes("usePrefersReducedMotion"));
  assert.ok(appShellSrc.includes("Synced ${count} ${count === 1 ? \"edit\" : \"edits\"} · LAN"));
  assert.ok(appShellSrc.includes("Vault synced · LAN"));
  assert.ok(appShellSrc.includes("Updated ${count} ${count === 1 ? \"CMP\" : \"CMPs\"}"));

  // Mobile header streak pill must be an interactive popover button (zero title-only non-interactive pill)
  assert.ok(appShellSrc.includes("aria-expanded={streakPopoverOpen}"));
  assert.ok(appShellSrc.includes('"mobile-streak-popover"'));
  assert.ok(!appShellSrc.includes("h-9 w-9 shrink-0 rounded-xl"), "Desktop theme toggle must be >= 40px");

  // Clean unmount teardown for all new timers
  assert.ok(appShellSrc.includes("window.clearTimeout(ambientToastTimerRef.current);"));
  assert.ok(appShellSrc.includes("window.clearTimeout(settingsPulseTimerRef.current);"));
  assert.ok(appShellSrc.includes("window.clearTimeout(syncToastTimerRef.current);"));
});

test("Home, Expenses, Wallet, and Strategy Ledger render matched-geometry SkeletonBlock placeholders during hydration", () => {
  assert.ok(homeStatusSrc.includes('import { SkeletonBlock } from "../FinTrackSkeleton";'));
  assert.ok(desktopLedgerSrc.includes('import { SkeletonBlock } from "../FinTrackSkeleton";'));
  assert.ok(dashboardSrc.includes('import { SkeletonBlock } from "./FinTrackSkeleton";'));
  assert.ok(cardsSrc.includes('import { SkeletonBlock } from "./FinTrackSkeleton";'));
  assert.ok(strategySrc.includes('import { SkeletonBlock } from "../FinTrackSkeleton";'));

  assert.ok(!dashboardSrc.includes("Loading local ledger..."), "DashboardView must replace bare loading text");
  assert.ok(!strategySrc.includes("Loading Strategy Ledger..."), "StrategyLedgerTool must replace bare spinner text");
  assert.ok(cardsSrc.includes("!vaultLoaded"), "CardsVaultView must gate skeletons on !vaultLoaded");
});

test("sw.js is bumped to >= v73 and preserves fintrack-mascot-v1", () => {
  const cacheMatch = swSrc.match(/const CACHE_NAME = "(fintrack-pwa-v(\d+))";/);
  const runtimeMatch = swSrc.match(/const RUNTIME_CACHE_NAME = "(fintrack-pwa-v\d+-runtime)";/);
  assert.ok(cacheMatch && runtimeMatch, "SW cache constants missing");
  assert.ok(Number(cacheMatch[2]) >= 73, `Expected SW cache >= v73, got v${cacheMatch[2]}`);
  assert.equal(runtimeMatch[1], `${cacheMatch[1]}-runtime`);
  assert.ok(swSrc.includes('const MASCOT_CACHE_NAME = "fintrack-mascot-v1";'));
});
