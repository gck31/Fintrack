import assert from "node:assert/strict";
import test from "node:test";
import {
  ARTHA_MOOD_META,
  ARTHA_PERSONAS,
  computeArthaMood,
  computeDaysUntilDueDay,
  isArthaPersona,
  resolveArthaTelemetry,
} from "../src/lib/arthaMascotEngine.ts";
import {
  ARTHA_MASCOT_POOLS,
  ARTHA_POSE_SLUGS,
  getArthaPosePath,
  getEffectiveWeightedPool,
  getPersonaPoseCatalog,
  pickArthaPose,
} from "../src/lib/arthaMascotPools.ts";

const ALL_MOODS = [
  "thinking",
  "urgent",
  "alert",
  "cautious",
  "bullish",
  "dip",
  "proud",
  "calm",
];
const ALL_PERSONAS = ["solo_him", "solo_her", "couple"];

const EXPECTED_LOCKED_SLUGS_BY_MOOD = {
  calm: ["tea-ledger", "night-owl"],
  bullish: ["emerald-cheer", "golden-sapling"],
  proud: ["piggy-bank", "voucher-hunter"],
  thinking: ["ledger-detective", "wifi-sync"],
  alert: ["calendar-watch", "pocket-watch"],
  cautious: ["wallet-guard", "long-receipt"],
  dip: ["steady-umbrella", "zen-breath"],
  urgent: ["ringing-bell", "spotlight-siren"],
};

function makeDeterministicRng(seed = 42) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 0x100000000;
  };
}

test("computeDaysUntilDueDay handles calendar month wrap-around and short months", () => {
  // Dec 25 -> Jan 5 is 11 days away (NOT overdue)
  assert.equal(
    computeDaysUntilDueDay(5, { year: 2026, monthIndex: 11, dayOfMonth: 25 }),
    11
  );
  // Dec 30 -> Jan 2 is 3 days away (alert window)
  assert.equal(
    computeDaysUntilDueDay(2, { year: 2026, monthIndex: 11, dayOfMonth: 30 }),
    3
  );
  // Dec 31 -> Jan 1 is 1 day away (urgent window)
  assert.equal(
    computeDaysUntilDueDay(1, { year: 2026, monthIndex: 11, dayOfMonth: 31 }),
    1
  );
  // Same day -> 0 days (urgent window)
  assert.equal(
    computeDaysUntilDueDay(18, { year: 2026, monthIndex: 11, dayOfMonth: 18 }),
    0
  );
  // Feb 27, 2026 (non-leap 28d) -> Mar 1 is 2 days away (alert window)
  assert.equal(
    computeDaysUntilDueDay(1, { year: 2026, monthIndex: 1, dayOfMonth: 27 }),
    2
  );
  // Feb 28, 2026 -> due day 31 clamps to Feb 28 -> 0 days (urgent)
  assert.equal(
    computeDaysUntilDueDay(31, { year: 2026, monthIndex: 1, dayOfMonth: 28 }),
    0
  );
});

test("computeArthaMood enforces strict priority order with recalibrated thresholds", () => {
  // 1. thinking beats everything else
  assert.equal(
    computeArthaMood(
      {
        todayDayOfMonth: 28,
        unpaidCount: 5,
        unpaidAmount: 50000,
        totalCardDue: 90000,
        totalCreditLimit: 100000,
        inNetPnl: 20000,
        streakMonths: 4,
      },
      { isLoading: true, error: "timeout" }
    ),
    "thinking"
  );

  // 2. urgent via card due <= 1 day, utilization >= 75%, or late-month unpaid bills (day >= 26)
  assert.equal(
    computeArthaMood(
      {
        todayYear: 2026,
        todayMonthIndex: 11,
        todayDayOfMonth: 10,
        credit_cards: [
          { card_limit: 100000, amount_due: 5000, payment_status: 0, bill_due: 11, is_deleted: 0 },
        ],
        inNetPnl: 25000,
      },
      { error: "network" }
    ),
    "urgent"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      totalCardDue: 75000,
      totalCreditLimit: 100000,
      inNetPnl: 5000,
    }),
    "urgent"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 26,
      unpaidCount: 1,
      unpaidAmount: 1000,
      inNetPnl: 12000,
    }),
    "urgent"
  );

  // 3. alert via card due 2-5 days, utilization >= 45%, AI error, pending >= 5, or unpaid bills day 20-25
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 30,
      credit_cards: [
        { card_limit: 100000, amount_due: 5000, payment_status: 0, bill_due: 2, is_deleted: 0 },
      ],
      hasSpendSpike: true,
      inNetPnl: 12000,
    }),
    "alert"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      totalCardDue: 45000,
      totalCreditLimit: 100000,
      inNetPnl: 12000,
    }),
    "alert"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 20,
      unpaidCount: 1,
      unpaidAmount: 2000,
      inNetPnl: 12000,
    }),
    "alert"
  );
  assert.equal(
    computeArthaMood(
      { todayDayOfMonth: 10, inNetPnl: 15000, streakMonths: 5 },
      { error: "API limit" }
    ),
    "alert"
  );

  // 4. cautious beats bullish, dip, proud
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      hasSpendSpike: true,
      inNetPnl: 15000,
      streakMonths: 4,
    }),
    "cautious"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      pendingSyncCount: 2,
      inNetPnl: -5000,
      streakMonths: 2,
    }),
    "cautious"
  );

  // 5. bullish beats dip/proud/calm
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      inNetPnl: 4200,
      streakMonths: 3,
      paidCount: 5,
    }),
    "bullish"
  );

  // 6. dip beats proud/calm
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      inNetPnl: -1200,
      streakMonths: 3,
      paidCount: 5,
    }),
    "dip"
  );

  // 7. proud beats calm
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      paidCount: 4,
      unpaidCount: 0,
      streakMonths: 0,
    }),
    "proud"
  );
  assert.equal(
    computeArthaMood({
      todayDayOfMonth: 10,
      streakMonths: 2,
      isWithinBudget: true,
    }),
    "proud"
  );

  // 8. calm default
  assert.equal(computeArthaMood({ todayDayOfMonth: 10 }), "calm");
});

test("regression: month-wrap due dates and mid-month unpaid bills do not starve bullish/dip/calm", () => {
  // Dec 25 with bill_due=5 (11 days away in Jan) and low utilization (20%) stays bullish
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 25,
      credit_cards: [
        { card_limit: 100000, amount_due: 20000, payment_status: 0, bill_due: 5, is_deleted: 0 },
      ],
      inNetPnl: 9500,
    }),
    "bullish"
  );

  // Same Dec 25 wrap with no portfolio P&L stays calm (never false urgent!)
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 25,
      credit_cards: [
        { card_limit: 100000, amount_due: 15000, payment_status: 0, bill_due: 5, is_deleted: 0 },
      ],
    }),
    "calm"
  );

  // Mid-month (day 12) with 4 unpaid bills & low-utilization card due day 28 (16d away) -> bullish
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 12,
      unpaidCount: 4,
      unpaidAmount: 28000,
      credit_cards: [
        { card_limit: 150000, amount_due: 18000, payment_status: 0, bill_due: 28, is_deleted: 0 },
      ],
      inNetPnl: 6200,
    }),
    "bullish"
  );

  // Mid-month (day 12) with 3 unpaid bills and negative P&L -> dip (not alert/urgent)
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 12,
      unpaidCount: 3,
      unpaidAmount: 19000,
      inNetPnl: -3400,
    }),
    "dip"
  );

  // Mid-month (day 12) with unpaid bills and flat P&L -> calm
  assert.equal(
    computeArthaMood({
      todayYear: 2026,
      todayMonthIndex: 11,
      todayDayOfMonth: 12,
      unpaidCount: 2,
      unpaidAmount: 8000,
    }),
    "calm"
  );
});

test("computeArthaMood derives signals from raw Dexie record arrays", () => {
  const moodBullish = computeArthaMood({
    todayYear: 2026,
    todayMonthIndex: 11,
    todayDayOfMonth: 10,
    strategy_trades: [
      {
        strategy_id: "s1",
        ticker: "INFY",
        action: "BUY",
        quantity: 10,
        price: 1400,
        is_deleted: 0,
      },
    ],
    strategy_holdings_cmp: [
      { strategy_id: "s1", ticker: "INFY", cmp: 1600, is_deleted: 0 },
    ],
  });
  assert.equal(moodBullish, "bullish");

  const resolved = resolveArthaTelemetry({
    todayYear: 2026,
    todayMonthIndex: 11,
    todayDateStr: "2026-12-19",
    currentMonthLabel: "Dec-26",
    todayDayOfMonth: 19,
    credit_cards: [
      { card_limit: 100000, amount_due: 5000, payment_status: 0, bill_due: 5, is_deleted: 0 },
    ],
    daily_ledger_entries: [
      { date_str: "2026-12-10", month_label: "Dec-26", amount: 500, is_deleted: 0 },
      { date_str: "2026-12-19", month_label: "Dec-26", amount: 2500, is_deleted: 0 },
    ],
    notes_and_vouchers: [
      { kind: "voucher", remaining_amount: 3200, is_deleted: 0 },
      { kind: "card_note", remaining_amount: 9999, is_deleted: 0 },
    ],
  });
  assert.equal(resolved.minDaysUntilCardDue, 17);
  assert.equal(resolved.urgentCardCount, 0);
  assert.equal(resolved.alertCardCount, 0);
  assert.equal(resolved.hasSpendSpike, true);
  assert.equal(resolved.totalVoucherBalance, 3200);
  assert.equal(resolved.highVoucherBalance, true);
});

test("arthaMascotPools locks exact 16 canonical bunny slugs (2 per mood x 3 personas)", () => {
  const expectedAll = Object.values(EXPECTED_LOCKED_SLUGS_BY_MOOD).flat();
  assert.equal(ARTHA_POSE_SLUGS.length, 16);
  assert.deepEqual([...ARTHA_POSE_SLUGS], expectedAll);
  assert.equal(ARTHA_PERSONAS.length, 3);
  assert.equal(Object.keys(ARTHA_MOOD_META).length, 8);
  assert.equal(isArthaPersona("solo_him"), true);
  assert.equal(isArthaPersona("solo_her"), true);
  assert.equal(isArthaPersona("couple"), true);
  assert.equal(isArthaPersona("unknown"), false);

  for (const persona of ALL_PERSONAS) {
    const catalog = getPersonaPoseCatalog(persona);
    assert.equal(catalog.length, 16);
    for (const mood of ALL_MOODS) {
      const pool = ARTHA_MASCOT_POOLS[persona][mood];
      assert.equal(pool.length, 2, `${persona}/${mood} must map to 2 dedicated bunny poses`);
      const poolSlugs = pool.map((p) => p.slug).sort();
      const expectedMoodSlugs = [...EXPECTED_LOCKED_SLUGS_BY_MOOD[mood]].sort();
      assert.deepEqual(poolSlugs, expectedMoodSlugs);
      for (const entry of pool) {
        assert.ok(entry.weight > 0, `Weight must be positive for ${entry.slug}`);
      }
    }
    assert.equal(
      getArthaPosePath(persona, "tea-ledger"),
      `/mascot/artha-${persona}-tea-ledger.webp`
    );
  }
});

test("pickArthaPose guarantees zero back-to-back repeats across all moods and personas", () => {
  const rng = makeDeterministicRng(1337);
  for (const persona of ALL_PERSONAS) {
    for (const mood of ALL_MOODS) {
      let last = null;
      for (let i = 0; i < 40; i++) {
        const picked = pickArthaPose(mood, persona, { isDarkMode: i % 2 === 0 }, last, rng);
        assert.notEqual(picked.slug, last, `Repeated pose ${picked.slug} for ${persona}/${mood}`);
        assert.equal(picked.src, `/mascot/artha-${persona}-${picked.slug}.webp`);
        last = picked.slug;
      }
    }
  }
});

test("contextual boosts are strictly scoped to the active mood's pool", () => {
  const getWeight = (pool, slug) => pool.find((p) => p.slug === slug)?.weight ?? 0;

  // In-pool boosts raise weights cleanly
  const baseCalm = getEffectiveWeightedPool("calm", "solo_him", {});
  const darkCalm = getEffectiveWeightedPool("calm", "solo_him", { isDarkMode: true });
  assert.ok(getWeight(darkCalm, "night-owl") > getWeight(baseCalm, "night-owl"));

  const baseProud = getEffectiveWeightedPool("proud", "solo_her", {});
  const voucherProud = getEffectiveWeightedPool("proud", "solo_her", { highVoucherBalance: true });
  assert.ok(getWeight(voucherProud, "voucher-hunter") > getWeight(baseProud, "voucher-hunter"));

  const baseThinking = getEffectiveWeightedPool("thinking", "couple", {});
  const syncThinking = getEffectiveWeightedPool("thinking", "couple", { isLanSyncing: true });
  assert.ok(getWeight(syncThinking, "wifi-sync") > getWeight(baseThinking, "wifi-sync"));

  const baseCautious = getEffectiveWeightedPool("cautious", "solo_him", {});
  const spikeCautious = getEffectiveWeightedPool("cautious", "solo_him", { hasSpendSpike: true });
  assert.ok(getWeight(spikeCautious, "long-receipt") > getWeight(baseCautious, "long-receipt"));

  // Out-of-pool boosts must NOT leak foreign poses into unrelated moods
  const darkUrgent = getEffectiveWeightedPool("urgent", "solo_him", {
    isDarkMode: true,
    highVoucherBalance: true,
    isLanSyncing: true,
    hasSpendSpike: true,
  });
  assert.equal(getWeight(darkUrgent, "night-owl"), 0);
  assert.equal(getWeight(darkUrgent, "voucher-hunter"), 0);
  assert.equal(getWeight(darkUrgent, "wifi-sync"), 0);
  assert.equal(getWeight(darkUrgent, "long-receipt"), 0);
  assert.equal(darkUrgent.length, 2);

  const crossCalm = getEffectiveWeightedPool("calm", "couple", {
    highVoucherBalance: true,
    isLanSyncing: true,
    hasSpendSpike: true,
  });
  assert.equal(getWeight(crossCalm, "voucher-hunter"), 0);
  assert.equal(getWeight(crossCalm, "wifi-sync"), 0);
  assert.equal(getWeight(crossCalm, "long-receipt"), 0);
  assert.equal(crossCalm.length, 2);
});

test("roamAmbient expands calm variety safely and respects isDarkMode for night-owl", () => {
  const rng = makeDeterministicRng(2026);
  const expectedLightCalm = ["golden-sapling", "piggy-bank", "tea-ledger", "zen-breath"];
  const expectedDarkCalm = ["golden-sapling", "night-owl", "piggy-bank", "tea-ledger", "zen-breath"];

  for (const persona of ALL_PERSONAS) {
    const lightPool = getEffectiveWeightedPool("calm", persona, {
      roamAmbient: true,
      isDarkMode: false,
    });
    assert.deepEqual(
      lightPool.map((p) => p.slug).sort(),
      expectedLightCalm,
      `${persona} calm roam in Light mode must exclude night-owl`
    );

    const darkPool = getEffectiveWeightedPool("calm", persona, {
      roamAmbient: true,
      isDarkMode: true,
    });
    assert.deepEqual(
      darkPool.map((p) => p.slug).sort(),
      expectedDarkCalm,
      `${persona} calm roam in Dark mode must include night-owl`
    );

    // Zero back-to-back repeats and zero night-owl in Light mode during patrol
    let lastLight = null;
    let lastDark = null;
    for (let i = 0; i < 40; i++) {
      const pLight = pickArthaPose(
        "calm",
        persona,
        { roamAmbient: true, isDarkMode: false },
        lastLight,
        rng
      );
      assert.notEqual(pLight.slug, lastLight);
      assert.notEqual(pLight.slug, "night-owl");
      assert.ok(expectedLightCalm.includes(pLight.slug));
      lastLight = pLight.slug;

      const pDark = pickArthaPose(
        "calm",
        persona,
        { roamAmbient: true, isDarkMode: true },
        lastDark,
        rng
      );
      assert.notEqual(pDark.slug, lastDark);
      assert.ok(expectedDarkCalm.includes(pDark.slug));
      lastDark = pDark.slug;
    }
  }
});

test("roamAmbient never leaks foreign poses into urgent, alert, cautious, dip, or thinking", () => {
  const lockedMoods = ["urgent", "alert", "cautious", "dip", "thinking", "bullish", "proud"];
  for (const persona of ALL_PERSONAS) {
    for (const mood of lockedMoods) {
      for (const isDarkMode of [false, true]) {
        const pool = getEffectiveWeightedPool(mood, persona, {
          roamAmbient: true,
          isDarkMode,
          highVoucherBalance: true,
          isLanSyncing: true,
          hasSpendSpike: true,
        });
        assert.equal(pool.length, 2, `${persona}/${mood} (dark=${isDarkMode}) must stay locked to 2 poses`);
        assert.deepEqual(
          pool.map((p) => p.slug).sort(),
          [...EXPECTED_LOCKED_SLUGS_BY_MOOD[mood]].sort()
        );
      }
    }
  }
});
