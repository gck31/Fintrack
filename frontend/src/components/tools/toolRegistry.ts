import {
  ArrowDownToLine,
  Briefcase,
  CalendarDays,
  Clock,
  Landmark,
  Scale,
  Target,
  TrendingUp,
} from "lucide-react";

export type ActiveTool =
  | "emi"
  | "sip"
  | "swp"
  | "prepay-vs-invest"
  | "real-value"
  | "goals"
  | "daily-ledger"
  | "strategy-ledger";

export type TenureUnit = "years" | "months";

/**
 * Legacy-compatible mobile stage union.
 * Stored values "slider" / "params" / "output" / "left" / "right" map 1:1
 * to the calm Tool Index + segmented view bar model.
 */
export type MobileToolStage = "slider" | "params" | "output" | "left" | "right";

export type CalculatorViewMode = "inputs" | "result" | "details" | "extra" | "all";

export const TOOLS_SESSION_KEY = "fintrack_tools_state_v1";
export const TOOLS_ORDER_STORAGE_KEY = "fintrack_tools_order_v1";

export const VALID_ACTIVE_TOOLS: ReadonlySet<ActiveTool> = new Set([
  "emi",
  "sip",
  "swp",
  "prepay-vs-invest",
  "real-value",
  "goals",
  "daily-ledger",
  "strategy-ledger",
]);

export const VALID_MOBILE_STAGES: ReadonlySet<MobileToolStage> = new Set([
  "slider",
  "params",
  "output",
  "left",
  "right",
]);

export const EMI_PRINCIPAL_PRESETS = [
  { label: "₹5L", value: 500000 },
  { label: "₹15L", value: 1500000 },
  { label: "₹35L", value: 3500000 },
  { label: "₹75L", value: 7500000 },
  { label: "₹1Cr", value: 10000000 },
] as const;

export const SIP_AMOUNT_PRESETS = [
  { label: "₹5,000", value: 5000 },
  { label: "₹15,000", value: 15000 },
  { label: "₹25,000", value: 25000 },
  { label: "₹50,000", value: 50000 },
] as const;

export const LUMPSUM_PRESETS = [
  { label: "₹1L", value: 100000 },
  { label: "₹5L", value: 500000 },
  { label: "₹10L", value: 1000000 },
  { label: "₹25L", value: 2500000 },
] as const;

export const SWP_CORPUS_PRESETS = [
  { label: "₹25L", value: 2500000 },
  { label: "₹50L", value: 5000000 },
  { label: "₹1Cr", value: 10000000 },
  { label: "₹2Cr", value: 20000000 },
] as const;

export const TOOL_TABS = [
  {
    id: "emi",
    label: "EMI & Loans",
    subtitle: "EMI, prepayments & loan profiles",
    icon: Landmark,
  },
  {
    id: "sip",
    label: "SIP & Wealth",
    subtitle: "Monthly SIP, step-up & lumpsum",
    icon: TrendingUp,
  },
  {
    id: "swp",
    label: "SWP",
    subtitle: "Monthly withdrawal runway",
    icon: ArrowDownToLine,
  },
  {
    id: "prepay-vs-invest",
    label: "Prepay vs Invest",
    subtitle: "Debt savings vs market SIP",
    icon: Scale,
  },
  {
    id: "real-value",
    label: "Real Value",
    subtitle: "Inflation & purchasing power",
    icon: Clock,
  },
  {
    id: "goals",
    label: "Goal Profiles",
    subtitle: "Multi-goal SIPs & check-ins",
    icon: Target,
  },
  {
    id: "daily-ledger",
    label: "Daily Ledger",
    subtitle: "Calendar variable spend notebook",
    icon: CalendarDays,
  },
  {
    id: "strategy-ledger",
    label: "Strategy Ledger",
    subtitle: "Holdings, EOD trades & Auto-CMP",
    icon: Briefcase,
  },
] as const;

export type ToolTabMeta = (typeof TOOL_TABS)[number];

export const DEFAULT_TOOL_ORDER: ActiveTool[] = TOOL_TABS.map((t) => t.id);

export const CALCULATOR_SEGMENTS: Partial<
  Record<ActiveTool, ReadonlyArray<{ id: Exclude<MobileToolStage, "slider">; label: string }>>
> = {
  emi: [
    { id: "params", label: "Inputs" },
    { id: "output", label: "Result" },
    { id: "left", label: "Breakup" },
    { id: "right", label: "Profiles" },
  ],
  sip: [
    { id: "params", label: "Inputs" },
    { id: "output", label: "Result" },
    { id: "left", label: "Table" },
    { id: "right", label: "Compare" },
  ],
  swp: [
    { id: "params", label: "Inputs" },
    { id: "output", label: "Result" },
    { id: "left", label: "Schedule" },
    { id: "right", label: "Stress" },
  ],
  "prepay-vs-invest": [
    { id: "params", label: "Inputs" },
    { id: "output", label: "Result" },
    { id: "left", label: "Breakdown" },
    { id: "right", label: "Sensitivity" },
  ],
  "real-value": [
    { id: "params", label: "Inputs" },
    { id: "output", label: "Result" },
    { id: "left", label: "Breakdown" },
  ],
};

export function stageToViewMode(stage: MobileToolStage, isMobile: boolean): CalculatorViewMode {
  if (!isMobile) return "all";
  if (stage === "output") return "result";
  if (stage === "left") return "details";
  if (stage === "right") return "extra";
  return "inputs";
}

export function normalizeToolOrder(raw: unknown): ActiveTool[] {
  const seen = new Set<ActiveTool>();
  const ordered: ActiveTool[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      if (typeof item === "string" && VALID_ACTIVE_TOOLS.has(item as ActiveTool)) {
        const id = item as ActiveTool;
        if (!seen.has(id)) {
          seen.add(id);
          ordered.push(id);
        }
      }
    }
  }
  for (const id of DEFAULT_TOOL_ORDER) {
    if (!seen.has(id)) ordered.push(id);
  }
  return ordered;
}

export function parsePositiveNumber(raw: string): number {
  const cleaned = raw.replace(/,/g, "").trim();
  if (!cleaned) return 0;
  const num = Number(cleaned);
  return Number.isFinite(num) && num >= 0 ? num : 0;
}

export function triggerHaptic(ms = 10): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(ms);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}
