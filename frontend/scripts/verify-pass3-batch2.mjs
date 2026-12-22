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

const backStack = loadTsModule("src/lib/backStack.ts", {
  react: {
    useEffect: () => {},
    useRef: (v) => ({ current: v }),
  },
});

const {
  pushBackLayer,
  popTopBackLayer,
  hasActiveBackLayer,
  getBackLayerCount,
  peekBackLayerId,
  clearBackStack,
} = backStack;

// 1. Empty stack returns false
clearBackStack();
assert.equal(hasActiveBackLayer(), false);
assert.equal(getBackLayerCount(), 0);
assert.equal(peekBackLayerId(), undefined);
assert.equal(popTopBackLayer(), false);

// 2. Equal-priority strictly LIFO push/pop ordering
const order = [];
const unsubStage = pushBackLayer(() => order.push("stage"), "stage");
const unsubSheet = pushBackLayer(() => order.push("sheet"), "sheet");
const unsubSelect = pushBackLayer(() => order.push("select"), "select");
assert.equal(getBackLayerCount(), 3);
assert.equal(peekBackLayerId(), "select");

assert.equal(popTopBackLayer(), true);
assert.equal(peekBackLayerId(), "sheet");
assert.equal(popTopBackLayer(), true);
assert.equal(peekBackLayerId(), "stage");
assert.equal(popTopBackLayer(), true);
assert.equal(popTopBackLayer(), false);
assert.deepEqual(order, ["select", "sheet", "stage"]);

// Unsubscribing already-popped entries is an idempotent no-op
unsubSelect();
unsubSheet();
unsubStage();
assert.equal(getBackLayerCount(), 0);

// 3. Priority-aware LIFO ordering (simulates React child-before-parent effect order)
const priorityOrder = [];
// Suppose child select mounts/pushes first, parent stage pushes after, sheet in between
pushBackLayer(() => priorityOrder.push("fintrack-select"), "fintrack-select", 40);
pushBackLayer(() => priorityOrder.push("help-tip"), "help-tip", 40);
pushBackLayer(() => priorityOrder.push("daily-ledger-day"), "daily-ledger-day", 20);
pushBackLayer(() => priorityOrder.push("finance-tools-stage:params"), "finance-tools-stage:params", 10);
pushBackLayer(() => priorityOrder.push("daily-ledger-history"), "daily-ledger-history", 30);

assert.equal(peekBackLayerId(), "help-tip");
while (popTopBackLayer()) {
  // drain
}
assert.deepEqual(priorityOrder, [
  "help-tip",
  "fintrack-select",
  "daily-ledger-history",
  "daily-ledger-day",
  "finance-tools-stage:params",
]);

// 4. Out-of-order unsubscribe removes only the targeted entry
const unsubA = pushBackLayer(() => order.push("a"), "a", 20);
const unsubB = pushBackLayer(() => order.push("b"), "b", 20);
const unsubC = pushBackLayer(() => order.push("c"), "c", 20);
unsubB();
unsubB(); // idempotent
assert.equal(getBackLayerCount(), 2);
const rem = [];
clearBackStack();
const u1 = pushBackLayer(() => rem.push("1"), "1", 20);
const u2 = pushBackLayer(() => rem.push("2"), "2", 20);
const u3 = pushBackLayer(() => rem.push("3"), "3", 20);
u2();
popTopBackLayer();
popTopBackLayer();
assert.deepEqual(rem, ["3", "1"]);
u1();
u3();
void unsubA;
void unsubC;

// 5. Exception in onClose does not leave a corrupt entry on the stack
clearBackStack();
pushBackLayer(() => {}, "survivor", 10);
pushBackLayer(() => {
  throw new Error("boom");
}, "throwing-top", 20);
assert.throws(() => popTopBackLayer(), /boom/);
assert.equal(getBackLayerCount(), 1);
assert.equal(peekBackLayerId(), "survivor");
assert.equal(popTopBackLayer(), true);
assert.equal(getBackLayerCount(), 0);

// 6. Static checks on HelpUI.tsx (S1 pure updater + J1 40px + portal + z-[75])
const helpUiSrc = fs.readFileSync(path.join(frontendRoot, "src/components/HelpUI.tsx"), "utf8");
assert.equal(helpUiSrc.includes("localStorage.setItem(fullKey"), true, "HelpUI must persist guide state");
assert.equal(
  /setOpen\s*\(\s*\(prev\)\s*=>\s*\{[\s\S]*localStorage\.setItem/.test(helpUiSrc),
  false,
  "useSectionGuide must not call localStorage.setItem inside setOpen updater"
);
assert.equal(helpUiSrc.includes("min-h-[40px] min-w-[40px]"), true, "HelpTip trigger must be >= 40px");
assert.equal(helpUiSrc.includes("createPortal("), true, "HelpTip popover must portal to document.body");
assert.equal(helpUiSrc.includes("z-[75]"), true, "HelpTip popover must render at z-[75]");

console.log("PASS: verify-pass3-batch2 (all backStack + HelpUI assertions passed)");
