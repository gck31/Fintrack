import type { CreditCardRecord, NoteVoucherRecord } from "@/lib/db";

export type WalletTab = "cards" | "vault" | "subscriptions";

export const CARDS_STAGE_STORAGE_KEY = "fintrack_cards_stage_v1";

export const CARD_NETWORK_OPTIONS = [
  { value: "VISA", label: "VISA" },
  { value: "Mastercard", label: "Mastercard" },
  { value: "Amex", label: "Amex" },
  { value: "RuPay", label: "RuPay" },
  { value: "Diners", label: "Diners" },
];

export const CARD_THEME_OPTIONS = [
  {
    value: "sbi-cashback",
    label: "Emerald Metallic",
    swatch: "linear-gradient(135deg, #065f46, #10b981)",
  },
  {
    value: "regalia-gold",
    label: "Royal Gold",
    swatch: "linear-gradient(135deg, #78350f, #f59e0b)",
  },
  {
    value: "amex",
    label: "Platinum Slate",
    swatch: "linear-gradient(135deg, #475569, #cbd5e1)",
  },
  {
    value: "swiggy",
    label: "Warm Ember",
    swatch: "linear-gradient(135deg, #9a3412, #fb923c)",
  },
  {
    value: "sbi",
    label: "Ocean Blue",
    swatch: "linear-gradient(135deg, #075985, #38bdf8)",
  },
  {
    value: "kotak-pvr",
    label: "Crimson Velvet",
    swatch: "linear-gradient(135deg, #881337, #fb7185)",
  },
  {
    value: "uni-upi",
    label: "Teal Obsidian",
    swatch: "linear-gradient(135deg, #115e59, #2dd4bf)",
  },
  {
    value: "default",
    label: "Graphite",
    swatch: "linear-gradient(135deg, #3f3f46, #a1a1aa)",
  },
];

export function cardGradientFromTheme(rawTheme: string): string {
  const theme = rawTheme.toLowerCase();
  if (theme.includes("regalia")) {
    return "from-amber-950/85 via-[#1c1810] to-[#121216] border-amber-500/40";
  }
  if (theme.includes("amex")) {
    return "from-slate-700/80 via-[#1a202c] to-[#121216] border-slate-300/35";
  }
  if (theme.includes("uni-wave") || theme.includes("wave")) {
    return "from-yellow-950/65 via-[#1c1912] to-[#121216] border-yellow-500/30";
  }
  if (theme.includes("uni-upi") || theme.includes("upi")) {
    return "from-teal-950/70 via-[#111b1b] to-[#121216] border-teal-500/30";
  }
  if (theme.includes("swiggy")) {
    return "from-orange-950/75 via-[#1e1410] to-[#121216] border-orange-500/35";
  }
  if (theme.includes("sbi-cashback") || theme.includes("cashback")) {
    return "from-emerald-950/75 via-[#101e1a] to-[#121216] border-emerald-500/35";
  }
  if (theme.includes("sbi")) {
    return "from-sky-950/75 via-[#101a24] to-[#121216] border-sky-500/30";
  }
  if (theme.includes("kotak") || theme.includes("pvr")) {
    return "from-rose-950/75 via-[#1e1217] to-[#121216] border-rose-500/35";
  }
  return "from-zinc-800/70 via-[#17171c] to-[#121216] border-white/15";
}

export function cardGradient(card: CreditCardRecord): string {
  return cardGradientFromTheme(card.card_visual_theme || card.card);
}

export function parseJsonArray(raw: string | undefined): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}

export function triggerHaptic(pattern: number | number[] = 10): void {
  if (typeof navigator !== "undefined" && typeof navigator.vibrate === "function") {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Ignore unsupported vibration errors
    }
  }
}

export function ruleMatchesCard(rule: NoteVoucherRecord, card: CreditCardRecord): boolean {
  const kind = (rule.kind || "").toLowerCase();
  if (kind !== "cashback_rule" && kind !== "card_note" && kind !== "rule") {
    return false;
  }
  const title = (rule.title || "").trim().toLowerCase();
  const cardName = (card.card || "").trim().toLowerCase();
  if (!title || !cardName) return false;
  if (title.includes(cardName) || (title.length >= 3 && cardName.includes(title))) {
    return true;
  }
  const stopWords = new Set(["card", "credit", "bank", "cc", "the", "and", "for"]);
  const cardTokens = cardName
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !stopWords.has(t));
  if (!cardTokens.length) return false;
  return cardTokens.every((tok) => title.includes(tok));
}
