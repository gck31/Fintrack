import type { ArthaMood, ArthaPersona } from "./arthaMascotEngine";

export const ARTHA_POSE_SLUGS = [
  "tea-ledger",
  "night-owl",
  "emerald-cheer",
  "golden-sapling",
  "piggy-bank",
  "voucher-hunter",
  "ledger-detective",
  "wifi-sync",
  "calendar-watch",
  "pocket-watch",
  "wallet-guard",
  "long-receipt",
  "steady-umbrella",
  "zen-breath",
  "ringing-bell",
  "spotlight-siren",
] as const;

export type ArthaPoseSlug = (typeof ARTHA_POSE_SLUGS)[number];

export interface WeightedPose {
  slug: ArthaPoseSlug;
  weight: number;
}

export interface ArthaPoseContext {
  isDarkMode?: boolean;
  highVoucherBalance?: boolean;
  isLanSyncing?: boolean;
  hasSpendSpike?: boolean;
  roamAmbient?: boolean;
}

type MoodPoolMap = Record<ArthaMood, WeightedPose[]>;

/**
 * Exact 2 dedicated bunny poses per mood (16 total).
 */
const BASE_MOOD_POOLS: MoodPoolMap = {
  calm: [
    { slug: "tea-ledger", weight: 5 },
    { slug: "night-owl", weight: 4 },
  ],
  bullish: [
    { slug: "emerald-cheer", weight: 5 },
    { slug: "golden-sapling", weight: 4 },
  ],
  proud: [
    { slug: "piggy-bank", weight: 5 },
    { slug: "voucher-hunter", weight: 4 },
  ],
  thinking: [
    { slug: "ledger-detective", weight: 5 },
    { slug: "wifi-sync", weight: 3 },
  ],
  alert: [
    { slug: "calendar-watch", weight: 5 },
    { slug: "pocket-watch", weight: 4 },
  ],
  cautious: [
    { slug: "wallet-guard", weight: 5 },
    { slug: "long-receipt", weight: 4 },
  ],
  dip: [
    { slug: "steady-umbrella", weight: 5 },
    { slug: "zen-breath", weight: 4 },
  ],
  urgent: [
    { slug: "ringing-bell", weight: 5 },
    { slug: "spotlight-siren", weight: 4 },
  ],
};

function tunePool(
  overrides: Partial<Record<ArthaMood, WeightedPose[]>>
): MoodPoolMap {
  return {
    ...BASE_MOOD_POOLS,
    ...overrides,
  };
}

/**
 * All 8 moods × 3 personas mapped to the 16 locked Artha bunny pose slugs.
 * Subtle per-persona weight tuning keeps Aru, Tara, and Couple distinct.
 */
export const ARTHA_MASCOT_POOLS: Record<ArthaPersona, MoodPoolMap> = {
  solo_him: tunePool({
    calm: [
      { slug: "tea-ledger", weight: 6 },
      { slug: "night-owl", weight: 4 },
    ],
    bullish: [
      { slug: "emerald-cheer", weight: 5 },
      { slug: "golden-sapling", weight: 5 },
    ],
  }),
  solo_her: tunePool({
    proud: [
      { slug: "voucher-hunter", weight: 5 },
      { slug: "piggy-bank", weight: 4 },
    ],
    bullish: [
      { slug: "golden-sapling", weight: 5 },
      { slug: "emerald-cheer", weight: 4 },
    ],
  }),
  couple: tunePool({
    calm: [
      { slug: "tea-ledger", weight: 5 },
      { slug: "night-owl", weight: 5 },
    ],
    proud: [
      { slug: "piggy-bank", weight: 6 },
      { slug: "voucher-hunter", weight: 4 },
    ],
  }),
};

export function getArthaPosePath(persona: ArthaPersona, slug: ArthaPoseSlug): string {
  return `/mascot/artha-${persona}-${slug}.webp`;
}

export function getPersonaPoseCatalog(persona: ArthaPersona): string[] {
  return ARTHA_POSE_SLUGS.map((slug) => getArthaPosePath(persona, slug));
}

export function getEffectiveWeightedPool(
  mood: ArthaMood,
  persona: ArthaPersona,
  ctx: ArthaPoseContext = {}
): WeightedPose[] {
  const base = ARTHA_MASCOT_POOLS[persona]?.[mood] ?? BASE_MOOD_POOLS[mood];
  const merged = new Map<ArthaPoseSlug, number>();

  for (const entry of base) {
    merged.set(entry.slug, (merged.get(entry.slug) ?? 0) + entry.weight);
  }

  // Keep the sleep-blanket night-owl pose strictly in Dark mode across all modes/contexts.
  if (!ctx.isDarkMode) {
    merged.delete("night-owl");
  }

  // Calm roam expansion: add friendly non-alarming poses during ambient patrol.
  if (ctx.roamAmbient && mood === "calm") {
    const ambientExtras: WeightedPose[] = [
      { slug: "zen-breath", weight: 4 },
      { slug: "golden-sapling", weight: 4 },
      { slug: "piggy-bank", weight: 4 },
    ];
    for (const extra of ambientExtras) {
      if (!merged.has(extra.slug)) {
        merged.set(extra.slug, extra.weight);
      }
    }
  }

  // Scoped contextual boosts: only boost when the target slug belongs to the active mood's pool
  const boostIfInPool = (slug: ArthaPoseSlug, amount: number) => {
    if (merged.has(slug)) {
      merged.set(slug, (merged.get(slug) ?? 0) + amount);
    }
  };

  if (ctx.isDarkMode) {
    boostIfInPool("night-owl", 4);
  }
  if (ctx.highVoucherBalance) {
    boostIfInPool("voucher-hunter", 5);
  }
  if (ctx.isLanSyncing) {
    boostIfInPool("wifi-sync", 6);
  }
  if (ctx.hasSpendSpike) {
    boostIfInPool("long-receipt", 6);
  }

  return Array.from(merged.entries()).map(([slug, weight]) => ({ slug, weight }));
}

/**
 * Duolingo-style non-repeating weighted pose selector.
 * Guarantees zero back-to-back repeats whenever more than 1 candidate exists.
 */
export function pickArthaPose(
  mood: ArthaMood,
  persona: ArthaPersona,
  ctx: ArthaPoseContext = {},
  lastSlug: ArthaPoseSlug | null = null,
  rng: () => number = Math.random
): { slug: ArthaPoseSlug; src: string } {
  const pool = getEffectiveWeightedPool(mood, persona, ctx);
  const eligible =
    pool.length > 1 && lastSlug ? pool.filter((item) => item.slug !== lastSlug) : pool;

  const totalWeight = eligible.reduce((acc, item) => acc + Math.max(0, item.weight), 0);
  if (totalWeight <= 0) {
    const fallbackSlug = eligible[0]?.slug ?? "tea-ledger";
    return { slug: fallbackSlug, src: getArthaPosePath(persona, fallbackSlug) };
  }

  const target = Math.max(0, Math.min(0.999999999, rng())) * totalWeight;
  let running = 0;
  for (const item of eligible) {
    running += Math.max(0, item.weight);
    if (target < running) {
      return { slug: item.slug, src: getArthaPosePath(persona, item.slug) };
    }
  }

  const finalSlug = eligible[eligible.length - 1].slug;
  return { slug: finalSlug, src: getArthaPosePath(persona, finalSlug) };
}
