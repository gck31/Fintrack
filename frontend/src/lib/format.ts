export const MONTHS_ORDER = [
  "Feb-25",
  "Mar-25",
  "Apr-25",
  "May-25",
  "Jun-25",
  "Jul-25",
  "Aug-25",
  "Sep-25",
  "Oct-25",
  "Nov-25",
  "Dec-25",
  "Jan-26",
  "Feb-26",
  "Mar-26",
  "Apr-26",
  "May-26",
  "Jun-26",
  "Jul-26",
  "Aug-26",
  "Sep-26",
  "Oct-26",
  "Nov-26",
  "Dec-26",
] as const;

export function nowUtcIso(): string {
  return new Date().toISOString();
}

export function formatINR(amount: number, showDecimals = false): string {
  const absVal = Math.abs(amount);
  const formatted = new Intl.NumberFormat("en-IN", {
    minimumFractionDigits: showDecimals ? 2 : absVal % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(absVal);
  return `${amount < 0 ? "-" : ""}₹${formatted}`;
}

export function formatLakhs(amount: number): string {
  if (amount >= 100000) {
    return `₹${(amount / 100000).toFixed(2)}L`;
  }
  return formatINR(amount);
}

export function ordinalDay(day: number | null | undefined): string {
  if (!day) return "—";
  const mod100 = day % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${day}th`;
  switch (day % 10) {
    case 1:
      return `${day}st`;
    case 2:
      return `${day}nd`;
    case 3:
      return `${day}rd`;
    default:
      return `${day}th`;
  }
}

export const CATEGORY_COLORS: Record<string, string> = {
  "Mandatory Bills": "#10B981",
  Investment: "#F59E0B",
  Home: "#3B82F6",
  Other: "#A855F7",
  Living: "#06B6D4",
  Food: "#EC4899",
  Travel: "#8B5CF6",
  Bills: "#14B8A6",
  Medical: "#EF4444",
  Games: "#F97316",
  Shopping: "#6366F1",
};

export function getCategoryColor(category: string): string {
  return CATEGORY_COLORS[category] || "#10B981";
}

export const ACTIVE_TIER_META: Record<
  number,
  { label: string; short: string; colorClass: string; bgClass: string; ringClass: string }
> = {
  1: {
    label: "Core Active",
    short: "Core",
    colorClass: "text-emerald-400",
    bgClass: "bg-emerald-500/15 border-emerald-500/30",
    ringClass: "stroke-emerald-500",
  },
  2: {
    label: "Periodic / Investment",
    short: "Periodic",
    colorClass: "text-amber-400",
    bgClass: "bg-amber-500/15 border-amber-500/30",
    ringClass: "stroke-amber-500",
  },
  0: {
    label: "Paused",
    short: "Paused",
    colorClass: "text-zinc-400",
    bgClass: "bg-zinc-500/15 border-zinc-500/30",
    ringClass: "stroke-zinc-500",
  },
};

export function getDefaultMonth(): string {
  const now = new Date();
  const shortYear = String(now.getFullYear()).slice(-2);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const candidate = `${months[now.getMonth()]}-${shortYear}`;
  if ((MONTHS_ORDER as readonly string[]).includes(candidate)) {
    return candidate;
  }
  return "Nov-26";
}
