export const INITIAL_MONTHS = [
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

const SHORT_MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

export function isValidMonthLabel(label: string): boolean {
  return /^(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)-\d{2}$/i.test(label.trim());
}

export function monthToSortOrder(monthLabel: string): number {
  const parts = monthLabel.trim().split("-");
  if (parts.length !== 2) return 999999;
  const monIdx = SHORT_MONTHS.findIndex((m) => m.toLowerCase() === parts[0].slice(0, 3).toLowerCase()) + 1;
  const yr = parseInt(parts[1], 10);
  if (!monIdx || Number.isNaN(yr)) return 999999;
  const fullYr = yr < 100 ? 2000 + yr : yr;
  return fullYr * 100 + monIdx;
}

export function getNextMonthLabel(monthLabel: string): string {
  const parts = monthLabel.trim().split("-");
  if (parts.length !== 2) return "Jan-27";
  const monIdx = SHORT_MONTHS.findIndex((m) => m.toLowerCase() === parts[0].slice(0, 3).toLowerCase());
  const yr = parseInt(parts[1], 10);
  if (monIdx < 0 || Number.isNaN(yr)) return "Jan-27";
  if (monIdx === 11) {
    return `Jan-${String((yr + 1) % 100).padStart(2, "0")}`;
  }
  return `${SHORT_MONTHS[monIdx + 1]}-${String(yr).padStart(2, "0")}`;
}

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

export function formatIndianCompact(amount: number): string {
  const sign = amount < 0 ? "-" : "";
  const abs = Math.abs(amount);
  if (abs >= 10000000) {
    return `${sign}₹${(abs / 10000000).toFixed(2)} Cr`;
  }
  if (abs >= 100000) {
    return `${sign}₹${(abs / 100000).toFixed(2)} L`;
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

export interface RenewalCountdown {
  label: string;
  daysLeft: number | null;
  tone: "emerald" | "amber" | "rose" | "zinc";
}

export function parseRenewalCountdown(note: string): RenewalCountdown | null {
  if (!note || !note.trim()) return null;
  const match = note.match(/(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)\s+(\d{4})/i);
  if (!match) {
    return { label: note, daysLeft: null, tone: "amber" };
  }
  const day = parseInt(match[1], 10);
  const monIdx = SHORT_MONTHS.findIndex((m) => m.toLowerCase() === match[2].toLowerCase());
  const year = parseInt(match[3], 10);
  if (monIdx < 0) return { label: note, daysLeft: null, tone: "amber" };

  const target = new Date(year, monIdx, day);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));

  if (diffDays < 0) {
    return { label: `${match[1]} ${match[2]} ${match[3]} · Past due`, daysLeft: diffDays, tone: "rose" };
  }
  if (diffDays <= 45) {
    return { label: `${diffDays}d left (${match[1]} ${match[2]})`, daysLeft: diffDays, tone: "amber" };
  }
  const monthsApprox = Math.max(1, Math.round(diffDays / 30));
  return {
    label: monthsApprox >= 2 ? `~${monthsApprox}mo left (${match[2]} '${match[3].slice(-2)})` : `${diffDays}d left`,
    daysLeft: diffDays,
    tone: "emerald",
  };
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
  const candidate = `${SHORT_MONTHS[now.getMonth()]}-${shortYear}`;
  if (isValidMonthLabel(candidate)) {
    return candidate;
  }
  return "Nov-26";
}
