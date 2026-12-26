"use client";

import type { AiSystemPersona } from "./aiAdvisor";
import {
  db,
  type CustomPrepaymentItem,
  type GoalValueLogItem,
} from "./db";
import {
  CORE_BUDGET_CAP,
  computeBudgetStreak,
  computeDynamicModesForMonth,
  getEffectiveMonthExpenses,
  getSortedMonthLabels,
  getStoredActiveMonth,
} from "./finance";
import { formatINR, ordinalDay } from "./format";
import {
  computeSubscriptionsSummary,
  formatSubscriptionNativeAmount,
  getBillingCycleLabel,
  normalizeMonthlyInr,
} from "./subscriptions";
import {
  computeCrossStrategyOverlap,
  computeStrategySummary,
  formatQty,
  formatStrategyMoney,
  inferHoldingSector,
  type StrategyLedgerSummary,
} from "./strategyLedger";

export const DEFAULT_MAX_CONTEXT_CHARS = 7500;
const MIN_CONTEXT_CHARS = 2400;
const MAX_ALLOWED_CONTEXT_CHARS = 14000;

export type AiContextDomain =
  | "Portfolio"
  | "Expenses"
  | "Daily Ledger"
  | "Cards"
  | "Vouchers"
  | "Loans"
  | "Goals";

export interface BuildAiContextOptions {
  question?: string;
  maxContextChars?: number;
  persona?: AiSystemPersona;
}

export interface BuiltAiContext {
  summaryText: string;
  approxTokens: number;
  activeMonth: string;
  strategyCount: number;
  holdingsCount: number;
  includedDomains: AiContextDomain[];
  deepDomains: AiContextDomain[];
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function truncateClean(text: string | null | undefined, maxLen: number): string {
  const cleaned = (text || "").replace(/\s+/g, " ").trim();
  if (!cleaned) return "";
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`;
}

function parseJsonArray<T>(raw: string | null | undefined): T[] {
  if (!raw || !raw.trim()) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

function computeMonthlyEmi(principal: number, annualRatePct: number, tenureMonths: number): number {
  if (principal <= 0 || tenureMonths <= 0) return 0;
  const r = annualRatePct / 12 / 100;
  if (r <= 0) return round2(principal / tenureMonths);
  const factor = Math.pow(1 + r, tenureMonths);
  return round2((principal * r * factor) / (factor - 1));
}

function appendLinesWithinBudget(
  candidateLines: string[],
  budgetChars: number,
  omitLabel: string
): { lines: string[]; usedChars: number } {
  const out: string[] = [];
  let used = 0;
  const reserveForOmit = 52;

  for (let i = 0; i < candidateLines.length; i++) {
    const line = candidateLines[i];
    const lineCost = line.length + (out.length > 0 ? 1 : 0);
    const hasMoreAfter = i < candidateLines.length - 1;
    const limit = hasMoreAfter ? budgetChars - reserveForOmit : budgetChars;

    if (used + lineCost <= limit) {
      out.push(line);
      used += lineCost;
    } else {
      const omitted = candidateLines.length - i;
      const omitLine = `  (+${omitted} more ${omitLabel} omitted to fit context budget)`;
      if (used + omitLine.length + (out.length > 0 ? 1 : 0) <= budgetChars) {
        out.push(omitLine);
        used += omitLine.length + (out.length > 0 ? 1 : 0);
      }
      break;
    }
  }

  return { lines: out, usedChars: used };
}

const QUERY_STOPWORDS = new Set([
  "how",
  "can",
  "the",
  "for",
  "and",
  "are",
  "this",
  "with",
  "what",
  "from",
  "have",
  "that",
  "your",
  "about",
  "into",
  "was",
  "were",
  "will",
  "would",
  "could",
  "should",
  "does",
  "did",
  "has",
  "had",
  "not",
  "but",
  "you",
  "all",
  "any",
  "our",
  "out",
  "who",
  "why",
  "when",
  "where",
  "which",
  "there",
  "their",
  "them",
  "then",
  "than",
  "also",
  "just",
  "more",
  "most",
  "some",
  "much",
  "many",
  "each",
  "get",
  "give",
  "show",
  "tell",
  "now",
  "very",
  "use",
  "using",
  "over",
  "under",
  "per",
]);

export function tokenizeQueryEntities(question: string): string[] {
  return question
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !QUERY_STOPWORDS.has(t));
}

export function pickLatestGoalLog(logs: GoalValueLogItem[]): GoalValueLogItem | null {
  if (logs.length === 0) return null;
  const sorted = [...logs].sort((a, b) => {
    const aTs = Date.parse(a.updatedAt || "");
    const bTs = Date.parse(b.updatedAt || "");
    const aValid = Number.isFinite(aTs);
    const bValid = Number.isFinite(bTs);
    if (aValid && bValid && bTs !== aTs) return bTs - aTs;
    if (aValid !== bValid) return bValid ? 1 : -1;
    return 0;
  });
  return sorted[0] ?? logs[0] ?? null;
}

interface IntentMatchResult {
  deepDomains: AiContextDomain[];
  isBroad: boolean;
  mentionedTokens: string[];
}

function detectQuestionIntents(
  question: string,
  entityHints: {
    strategyNames: string[];
    tickers: string[];
    cardNames: string[];
    voucherTitles: string[];
    expenseNames: string[];
    loanNames: string[];
    goalTitles: string[];
  },
  available: Record<AiContextDomain, boolean>
): IntentMatchResult {
  const q = question.trim();
  const qLower = q.toLowerCase();
  const mentionedTokens = tokenizeQueryEntities(q);

  const matched = new Set<AiContextDomain>();

  const hasAnyToken = (haystack: string[]) =>
    haystack.some((item) => {
      const lower = item.toLowerCase().trim();
      if (!lower) return false;
      if (qLower.includes(lower)) return true;
      return mentionedTokens.some((tok) => lower.includes(tok));
    });

  if (
    /\b(card|cards|credit|stack|limit|due|dues|statement|utilization|util|reward|rewards|perk|perks|fee|waiver|lounge|milestone|amex|visa|mastercard|rupay|diners|payment\s*mode|modes|upi|bank)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.cardNames)
  ) {
    matched.add("Cards");
    if (available.Vouchers) matched.add("Vouchers");
  }

  if (
    /\b(voucher|vouchers|gift|cashback|wallet|liquidity|liquid|unused|cash|note|notes|rule|rules|amazon|flipkart)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.voucherTitles)
  ) {
    matched.add("Vouchers");
    if (available.Cards && /\b(card|cashback|pay|due|liquidity)\b/i.test(q)) {
      matched.add("Cards");
    }
  }

  if (
    /\b(portfolio|stock|stocks|equity|equities|holding|holdings|strategy|strategies|ledger|ticker|tickers|share|shares|sector|sectors|overlap|concentration|pnl|p&l|return|returns|cagr|dividend|buy|sell|exit|cmp|invested|allocation|broker|us\s*stock|indian|inr|usd|market|rebalance)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.strategyNames) ||
    hasAnyToken(entityHints.tickers)
  ) {
    matched.add("Portfolio");
  }

  if (
    /\b(expense|expenses|spend|spending|spent|bill|bills|budget|cut|save|saving|savings|unpaid|paid|subscription|subscriptions|recurring|membership|netflix|spotify|youtube|prime|icloud|chatgpt|claude|renewal|category|categories|streak|core|month|monthly|cashflow|cash\s*flow|mode|modes)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.expenseNames)
  ) {
    matched.add("Expenses");
    if (/\b(subscription|subscriptions|recurring|renewal|membership)\b/i.test(q) && available.Cards) {
      matched.add("Cards");
    }
    if (available["Daily Ledger"]) matched.add("Daily Ledger");
  }

  if (
    /\b(daily|today|yesterday|week|notebook|food|coffee|commute|groceries|dine|dining|misc|daily\s*spend|daily\s*ledger)\b/i.test(
      q
    )
  ) {
    matched.add("Daily Ledger");
    if (available.Expenses && /\b(spend|budget|month|cut|save)\b/i.test(q)) {
      matched.add("Expenses");
    }
  }

  if (
    /\b(loan|loans|emi|debt|prepay|prepayment|interest|tenure|principal|mortgage|parked|park|liability|liabilities)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.loanNames)
  ) {
    matched.add("Loans");
    if (/\b(debt|payoff|pay\s*off)\b/i.test(q) && available.Cards) {
      matched.add("Cards");
    }
  }

  if (
    /\b(goal|goals|target|sip|milestone|corpus|retirement|house|car|wealth|fire|net\s*worth|progress|horizon)\b/i.test(
      q
    ) ||
    hasAnyToken(entityHints.goalTitles)
  ) {
    matched.add("Goals");
  }

  const isBroad =
    !q ||
    matched.size === 0 ||
    /\b(overall|overview|summary|net\s*worth|everything|all|health|audit|optimize|financial\s*plan|where\s*do\s*i\s*stand)\b/i.test(
      q
    );

  if (isBroad) {
    const priorityOrder: AiContextDomain[] = [
      "Portfolio",
      "Cards",
      "Expenses",
      "Vouchers",
      "Loans",
      "Goals",
      "Daily Ledger",
    ];
    for (const dom of priorityOrder) {
      if (available[dom]) matched.add(dom);
    }
  }

  return {
    deepDomains: Array.from(matched),
    isBroad,
    mentionedTokens,
  };
}

export async function buildFinTrackAiContext(
  options?: BuildAiContextOptions
): Promise<BuiltAiContext> {
  const question = (options?.question || "").trim();
  const maxChars = Math.max(
    MIN_CONTEXT_CHARS,
    Math.min(MAX_ALLOWED_CONTEXT_CHARS, options?.maxContextChars ?? DEFAULT_MAX_CONTEXT_CHARS)
  );

  // Read all relevant Dexie v10 tables respecting is_deleted === 0
  const [
    strategies,
    trades,
    cmps,
    expenses,
    monthlyRecords,
    monthsMeta,
    cards,
    paymentModes,
    notesVouchers,
    loanProfiles,
    goals,
    goalProfiles,
    dailyLedgers,
    dailyEntries,
    subscriptions,
  ] = await Promise.all([
    db.investment_strategies.where("is_deleted").equals(0).sortBy("sort_order"),
    db.strategy_trades.where("is_deleted").equals(0).toArray(),
    db.strategy_holdings_cmp.where("is_deleted").equals(0).toArray(),
    db.expenses.where("is_deleted").equals(0).sortBy("row_order"),
    db.monthly_records.where("is_deleted").equals(0).toArray(),
    db.months_meta.where("is_deleted").equals(0).toArray(),
    db.credit_cards.where("is_deleted").equals(0).sortBy("row_order"),
    db.payment_modes.where("is_deleted").equals(0).sortBy("row_order"),
    db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
    db.loan_profiles.where("is_deleted").equals(0).sortBy("row_order"),
    db.goals.where("is_deleted").equals(0).sortBy("row_order"),
    db.goal_profiles.where("is_deleted").equals(0).sortBy("row_order"),
    db.daily_ledgers.where("is_deleted").equals(0).toArray(),
    db.daily_ledger_entries.where("is_deleted").equals(0).toArray(),
    db.subscriptions.where("is_deleted").equals(0).toArray(),
  ]);

  // Respect updated_at for freshness reporting & deterministic sorting
  let latestUpdatedAt = "";
  const trackUpdatedAt = (rows: Array<{ updated_at?: string }>) => {
    for (const r of rows) {
      if (r.updated_at && r.updated_at > latestUpdatedAt) {
        latestUpdatedAt = r.updated_at;
      }
    }
  };
  trackUpdatedAt(strategies);
  trackUpdatedAt(trades);
  trackUpdatedAt(cmps);
  trackUpdatedAt(expenses);
  trackUpdatedAt(monthlyRecords);
  trackUpdatedAt(cards);
  trackUpdatedAt(paymentModes);
  trackUpdatedAt(notesVouchers);
  trackUpdatedAt(loanProfiles);
  trackUpdatedAt(goals);
  trackUpdatedAt(dailyLedgers);
  trackUpdatedAt(dailyEntries);
  trackUpdatedAt(subscriptions);

  const orderedMonths = getSortedMonthLabels(monthsMeta);
  const storedMonth = getStoredActiveMonth();
  const activeMonth = orderedMonths.includes(storedMonth)
    ? storedMonth
    : orderedMonths[orderedMonths.length - 1] || storedMonth;

  // 1. Portfolio computation
  const activeStrategies = strategies.filter((s) => s.status !== "completed");
  const stratList = activeStrategies.length > 0 ? activeStrategies : strategies;
  const allSummaries = strategies.map((s) => computeStrategySummary(s, trades, cmps));
  const activeSummaries = stratList.map((s) => computeStrategySummary(s, trades, cmps));

  let inCost = 0;
  let inValue = 0;
  let inUnrealized = 0;
  let inRealized = 0;
  let inDiv = 0;
  let usCost = 0;
  let usValue = 0;
  let usUnrealized = 0;
  let usRealized = 0;
  let usDiv = 0;
  let holdingsCount = 0;
  let latestFxInr: number | null = null;
  const allTickers: string[] = [];

  for (const sum of activeSummaries) {
    holdingsCount += sum.holdings.length;
    if (sum.latestFxRateInr && sum.latestFxRateInr > 0) {
      latestFxInr = sum.latestFxRateInr;
    }
    for (const h of sum.holdings) {
      allTickers.push(h.ticker);
      if (h.stockName) allTickers.push(h.stockName);
    }
    if ((sum.strategy.currency || "").toUpperCase() === "USD") {
      usCost += sum.activeCostBasis;
      usValue += sum.currentMarketValue;
      usUnrealized += sum.unrealizedPnl;
      usRealized += sum.realizedPnl;
      usDiv += sum.dividendIncome;
    } else {
      inCost += sum.activeCostBasis;
      inValue += sum.currentMarketValue;
      inUnrealized += sum.unrealizedPnl;
      inRealized += sum.realizedPnl;
      inDiv += sum.dividendIncome;
    }
  }

  // 2. Expenses & Payment Modes computation
  const monthItems = getEffectiveMonthExpenses(expenses, monthlyRecords, activeMonth).filter(
    (item) => !item.isArchived
  );
  let totalBudget = 0;
  let paidAmt = 0;
  let paidCount = 0;
  let unpaidAmt = 0;
  let unpaidCount = 0;
  const catStats = new Map<string, { total: number; paid: number; count: number; paidCount: number }>();

  for (const item of monthItems) {
    if (item.expense.active === 0) continue;
    totalBudget += item.effectiveAmount;
    const cat = item.expense.category || "Other";
    const cur = catStats.get(cat) || { total: 0, paid: 0, count: 0, paidCount: 0 };
    cur.total = round2(cur.total + item.effectiveAmount);
    cur.count += 1;
    if (item.isPaid) {
      paidCount += 1;
      paidAmt += item.effectiveAmount;
      cur.paid = round2(cur.paid + item.effectiveAmount);
      cur.paidCount += 1;
    } else {
      unpaidCount += 1;
      unpaidAmt += item.effectiveAmount;
    }
    catStats.set(cat, cur);
  }

  const streak = computeBudgetStreak(expenses, monthlyRecords, orderedMonths);
  const dynamicModesRes = computeDynamicModesForMonth(
    paymentModes,
    expenses,
    monthlyRecords,
    activeMonth
  );
  const dynamicModes = dynamicModesRes.modes;

  // 3. Daily Ledger computation
  const sortedLedgers = [...dailyLedgers].sort(
    (a, b) => b.year - a.year || b.month_num - a.month_num || b.updated_at.localeCompare(a.updated_at)
  );
  const activeDailyMonth =
    dailyEntries.some((d) => d.month_label === activeMonth)
      ? activeMonth
      : sortedLedgers[0]?.month_label || activeMonth;
  const activeDailyEntries = dailyEntries
    .filter((d) => d.month_label === activeDailyMonth)
    .sort((a, b) => b.date_str.localeCompare(a.date_str) || b.updated_at.localeCompare(a.updated_at));
  const monthDailyTotal = round2(activeDailyEntries.reduce((acc, d) => acc + d.amount, 0));
  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
    now.getDate()
  ).padStart(2, "0")}`;
  const todayDailyTotal = round2(
    dailyEntries
      .filter((d) => d.date_str === todayStr)
      .reduce((acc, d) => acc + d.amount, 0)
  );

  // 4. Cards & Vouchers computation
  const totalLimit = round2(cards.reduce((acc, c) => acc + (c.card_limit || 0), 0));
  const totalDue = round2(cards.reduce((acc, c) => acc + (c.amount_due || 0), 0));
  const overallUtil = totalLimit > 0 ? round2((totalDue / totalLimit) * 100) : 0;
  const cardsWithDueCount = cards.filter((c) => c.amount_due > 0).length;

  const vouchers = notesVouchers.filter((n) => n.kind === "voucher");
  const cashbackAndCardNotes = notesVouchers.filter((n) => n.kind !== "voucher");
  const totalVoucherBal = round2(
    vouchers.reduce((acc, v) => acc + Math.max(0, v.remaining_amount || 0), 0)
  );
  const activeVoucherCount = vouchers.filter((v) => v.remaining_amount > 0).length;

  // 5. Loans & Goals computation
  const totalLoanPrincipal = round2(loanProfiles.reduce((acc, l) => acc + (l.principal || 0), 0));
  const totalLoanEmi = round2(
    loanProfiles.reduce(
      (acc, l) => acc + computeMonthlyEmi(l.principal, l.annual_rate, l.tenure_months),
      0
    )
  );
  const totalParkedPool = round2(
    loanProfiles.reduce((acc, l) => acc + (l.parked_pool_amount || 0), 0)
  );

  const profileMap = new Map(goalProfiles.map((p) => [p.id, p.name]));
  const totalGoalsCurrent = round2(goals.reduce((acc, g) => acc + (g.current_value || 0), 0));
  const totalGoalsTarget = round2(goals.reduce((acc, g) => acc + (g.target_amount || 0), 0));
  const totalGoalsSip = round2(
    goals.reduce((acc, g) => acc + (g.is_actively_investing ? g.monthly_sip || 0 : 0), 0)
  );
  const goalsPct = totalGoalsTarget > 0 ? round2((totalGoalsCurrent / totalGoalsTarget) * 100) : 0;

  const subSummary = computeSubscriptionsSummary(subscriptions, latestFxInr);

  // Domain availability
  const available: Record<AiContextDomain, boolean> = {
    Portfolio: strategies.length > 0,
    Expenses: monthItems.length > 0 || dynamicModes.length > 0 || subscriptions.length > 0,
    "Daily Ledger": activeDailyEntries.length > 0 || dailyLedgers.length > 0,
    Cards: cards.length > 0 || dynamicModes.length > 0 || subscriptions.length > 0,
    Vouchers: notesVouchers.length > 0,
    Loans: loanProfiles.length > 0,
    Goals: goals.length > 0,
  };

  const includedDomains = (Object.keys(available) as AiContextDomain[]).filter((d) => available[d]);

  const intent = detectQuestionIntents(
    question,
    {
      strategyNames: strategies.flatMap((s) => [s.name, s.source_group, s.broker]),
      tickers: allTickers,
      cardNames: [...cards.map((c) => c.card), ...cards.map((c) => c.network)],
      voucherTitles: notesVouchers.map((n) => n.title),
      expenseNames: [
        ...monthItems.flatMap((m) => [m.expense.expense, m.expense.category]),
        ...subscriptions.flatMap((s) => [s.name, s.category]),
      ],
      loanNames: loanProfiles.map((l) => l.name),
      goalTitles: [...goals.map((g) => g.title), ...goalProfiles.map((p) => p.name)],
    },
    available
  );

  // ============================================================================
  // TIER 1: ALWAYS-PRESENT COMPACT FINANCIAL DIGEST
  // ============================================================================
  const freshLabel = latestUpdatedAt ? latestUpdatedAt.slice(0, 10) : "local";
  const tier1Lines: string[] = [
    `ARTHA LOCAL TELEMETRY (${activeMonth} | Synced/Updated: ${freshLabel})`,
    "",
    "[TIER 1: EXECUTIVE DIGEST]",
  ];

  // Portfolio digest
  if (strategies.length === 0) {
    tier1Lines.push("- Portfolio: 0 investment strategies recorded.");
  } else {
    const inRetPct = inCost > 0 ? round2((inUnrealized / inCost) * 100) : 0;
    const parts: string[] = [];
    if (inValue > 0 || inCost > 0) {
      parts.push(
        `INR Cost ${formatINR(round2(inCost))}, Value ${formatINR(round2(inValue))}, Unrealized ${formatINR(
          round2(inUnrealized)
        )} (${inRetPct >= 0 ? "+" : ""}${inRetPct}%), Realized ${formatINR(round2(inRealized))}`
      );
    }
    if (usValue > 0 || usCost > 0) {
      const usRetPct = usCost > 0 ? round2((usUnrealized / usCost) * 100) : 0;
      parts.push(
        `USD Cost ${formatStrategyMoney(round2(usCost), "USD")}, Value ${formatStrategyMoney(
          round2(usValue),
          "USD"
        )}, Unrealized ${formatStrategyMoney(round2(usUnrealized), "USD")} (${
          usRetPct >= 0 ? "+" : ""
        }${usRetPct}%)${latestFxInr ? ` @ ₹${latestFxInr}/$` : ""}`
      );
    }
    tier1Lines.push(
      `- Portfolio (${activeSummaries.length} active / ${strategies.length} total strategies, ${holdingsCount} open positions): ${
        parts.join(" | ") || "No active holdings"
      }${inDiv > 0 || usDiv > 0 ? ` | Dividends: ${inDiv > 0 ? formatINR(round2(inDiv)) : ""}${usDiv > 0 ? ` ${formatStrategyMoney(round2(usDiv), "USD")}` : ""}` : ""}`
    );
  }

  // Cards & Debt digest
  tier1Lines.push(
    `- Credit Cards (${cards.length} cards, ${cardsWithDueCount} with dues): Total Due ${formatINR(
      totalDue
    )} / Total Limit ${formatINR(totalLimit)} (${overallUtil}% utilization)`
  );

  // Vouchers & Liquidity digest
  tier1Lines.push(
    `- Vouchers & Wallet Notes: ${formatINR(totalVoucherBal)} unused across ${activeVoucherCount}/${
      vouchers.length
    } vouchers; ${cashbackAndCardNotes.length} cashback/card rules saved`
  );

  // Recurring Subscriptions digest
  if (subSummary.totalCount === 0) {
    tier1Lines.push("- Subscriptions: 0 recurring subscriptions tracked.");
  } else {
    const nextRen = subSummary.nextRenewal
      ? ` | Next: ${subSummary.nextRenewal.subscription.name} (${subSummary.nextRenewal.dateLabel}, ${
          subSummary.nextRenewal.daysLeft === 0
            ? "today"
            : subSummary.nextRenewal.daysLeft < 0
            ? `${Math.abs(subSummary.nextRenewal.daysLeft)}d overdue`
            : `in ${subSummary.nextRenewal.daysLeft}d`
        })`
      : "";
    tier1Lines.push(
      `- Subscriptions (${subSummary.activeCount} active / ${subSummary.totalCount} total): ${formatINR(
        subSummary.effectiveMonthlyInr
      )}/mo effective | ${formatINR(subSummary.annualizedBurnInr)}/yr annualized${nextRen}`
    );
  }

  // Monthly Expenses & Daily Ledger digest
  tier1Lines.push(
    `- Monthly Expenses (${activeMonth}): Active Budget ${formatINR(
      round2(totalBudget)
    )} | Paid ${paidCount} (${formatINR(round2(paidAmt))}) | Unpaid ${unpaidCount} (${formatINR(
      round2(unpaidAmt)
    )}) | Core Streak: ${streak.streakMonths}m <= ${formatINR(CORE_BUDGET_CAP)} (paid core ${formatINR(
      streak.currentMonthSpend
    )})`
  );
  tier1Lines.push(
    `- Daily Ledger (${activeDailyMonth}): ${formatINR(monthDailyTotal)} across ${
      activeDailyEntries.length
    } entries${todayDailyTotal > 0 ? ` | Today (${todayStr}): ${formatINR(todayDailyTotal)}` : ""}`
  );

  // Loans & Goals digest
  if (loanProfiles.length === 0) {
    tier1Lines.push("- Loans: 0 loan profiles saved.");
  } else {
    tier1Lines.push(
      `- Loans (${loanProfiles.length}): Total Principal ${formatINR(
        totalLoanPrincipal
      )}, Combined Est. EMI ${formatINR(totalLoanEmi)}/mo${
        totalParkedPool > 0 ? `, Parked Offset Pool ${formatINR(totalParkedPool)}` : ""
      }`
    );
  }

  if (goals.length === 0) {
    tier1Lines.push("- Goals: 0 financial goals saved.");
  } else {
    tier1Lines.push(
      `- Goals (${goals.length} goals across ${goalProfiles.length || 1} profile(s)): ${formatINR(
        totalGoalsCurrent
      )} / ${formatINR(totalGoalsTarget)} (${goalsPct}%), Active Monthly SIP ${formatINR(totalGoalsSip)}`
    );
  }

  const tier1Text = tier1Lines.join("\n");

  // ============================================================================
  // TIER 2: INTENT-MATCHED DEEP SLICES
  // ============================================================================
  interface Tier2Section {
    domain: AiContextDomain;
    header: string;
    lines: string[];
    omitLabel: string;
  }

  const candidateSections: Tier2Section[] = [];
  const wantsDomain = (d: AiContextDomain) => intent.deepDomains.includes(d);

  // Section: Credit Cards & Liquidity / Vouchers / Payment Modes
  if (wantsDomain("Cards") || wantsDomain("Vouchers")) {
    const cardLines: string[] = [];
    if (wantsDomain("Cards")) {
      if (cards.length === 0) {
        cardLines.push("- No credit cards recorded in Dexie.");
      } else {
        const sortedCards = [...cards].sort((a, b) => {
          const aMatch = intent.mentionedTokens.some((t) => a.card.toLowerCase().includes(t)) ? 1 : 0;
          const bMatch = intent.mentionedTokens.some((t) => b.card.toLowerCase().includes(t)) ? 1 : 0;
          if (aMatch !== bMatch) return bMatch - aMatch;
          return (b.amount_due || 0) - (a.amount_due || 0) || a.row_order - b.row_order;
        });
        for (const c of sortedCards) {
          const util = c.card_limit > 0 ? round2((c.amount_due / c.card_limit) * 100) : 0;
          const statusLabel = c.payment_status === 1 ? "Paid" : c.amount_due > 0 ? "Due/Unpaid" : "Clear";
          cardLines.push(
            `- ${c.card} [${c.network || "Card"} | ${c.type || "Credit"} | ${
              c.status || "Active"
            }]: Due ${formatINR(c.amount_due)} / Limit ${formatINR(
              c.card_limit
            )} (${util}% util) | Status:${statusLabel} | Stmt:${ordinalDay(c.statement_gen)} Due:${ordinalDay(
              c.bill_due
            )}${c.payment_date ? ` PaidOn:${c.payment_date}` : ""}`
          );
          const rewardBits: string[] = [];
          if (c.annual_fee) rewardBits.push(`Fee:${truncateClean(c.annual_fee, 48)}`);
          if (c.fee_waiver_rule) rewardBits.push(`Waiver:${truncateClean(c.fee_waiver_rule, 64)}`);
          if (c.reward_rate_summary) rewardBits.push(`Rewards:${truncateClean(c.reward_rate_summary, 90)}`);
          if (rewardBits.length > 0) {
            cardLines.push(`  ${rewardBits.join(" | ")}`);
          }
          if (c.key_perks) {
            cardLines.push(`  Perks: ${truncateClean(c.key_perks, 140)}`);
          }
          if (c.fine_print_decoded) {
            cardLines.push(`  FinePrint: ${truncateClean(c.fine_print_decoded, 140)}`);
          }
        }
      }

      if (dynamicModes.length > 0) {
        cardLines.push("  Payment Modes (Active Month):");
        for (const m of dynamicModes) {
          cardLines.push(
            `  * ${m.name} [${m.type}]: Used ${formatINR(m.amount_used)} / Limit ${formatINR(
              m.monthly_limit
            )}, Rem ${formatINR(m.remaining_balance)}, Tx:${m.tx_count}${
              m.notes ? ` (${truncateClean(m.notes, 60)})` : ""
            }`
          );
        }
      }
    }

    if (wantsDomain("Vouchers") || (wantsDomain("Cards") && notesVouchers.length > 0)) {
      if (vouchers.length > 0) {
        cardLines.push("  Vouchers & Cash Balances:");
        for (const v of vouchers) {
          cardLines.push(
            `  * ${v.title}: Rem ${formatINR(Math.max(0, v.remaining_amount))} / Total ${formatINR(
              v.total_amount
            )} (Used ${formatINR(v.used_amount)})${v.content ? ` — ${truncateClean(v.content, 90)}` : ""}`
          );
        }
      }
      if (cashbackAndCardNotes.length > 0) {
        cardLines.push("  Cashback Rules & Card Notes:");
        for (const n of cashbackAndCardNotes) {
          cardLines.push(`  * [${n.kind}] ${n.title}: ${truncateClean(n.content, 130)}`);
        }
      }
    }

    if (subscriptions.length > 0) {
      cardLines.push(
        `  Recurring Subscriptions (${subSummary.activeCount} active · ${formatINR(
          subSummary.effectiveMonthlyInr
        )}/mo · ${formatINR(subSummary.annualizedBurnInr)}/yr):`
      );
      for (const s of [...subscriptions].sort(
        (a, b) => normalizeMonthlyInr(b, subSummary.fxRateInr) - normalizeMonthlyInr(a, subSummary.fxRateInr)
      )) {
        cardLines.push(
          `  * ${s.name} [${s.category} | ${s.status}]: ${formatSubscriptionNativeAmount(
            s.amount,
            s.currency
          )} ${getBillingCycleLabel(s.billing_cycle, s.custom_interval_months)} (≈ ${formatINR(
            normalizeMonthlyInr(s, subSummary.fxRateInr)
          )}/mo)${s.next_billing_date ? ` | Next:${s.next_billing_date}` : ""}${
            s.payment_source ? ` | Via:${truncateClean(s.payment_source, 28)}` : ""
          }`
        );
      }
    }

    candidateSections.push({
      domain: wantsDomain("Cards") ? "Cards" : "Vouchers",
      header: "[DEEP SLICE: CREDIT CARDS, PAYMENT MODES & VOUCHERS]",
      lines: cardLines,
      omitLabel: "card/voucher lines",
    });
  }

  // Section: Portfolio Strategies, Holdings, Overlaps & Recent Trades
  if (wantsDomain("Portfolio")) {
    const portLines: string[] = [];
    const summariesToShow = activeSummaries.length > 0 ? activeSummaries : allSummaries;
    if (summariesToShow.length === 0) {
      portLines.push("- No investment strategies recorded in Dexie.");
    } else {
      // Prioritize strategies mentioned by user
      const sortedSummaries: StrategyLedgerSummary[] = [...summariesToShow].sort((a, b) => {
        const aHit = intent.mentionedTokens.some((t) =>
          `${a.strategy.name} ${a.strategy.source_group} ${a.strategy.broker}`.toLowerCase().includes(t)
        )
          ? 1
          : 0;
        const bHit = intent.mentionedTokens.some((t) =>
          `${b.strategy.name} ${b.strategy.source_group} ${b.strategy.broker}`.toLowerCase().includes(t)
        )
          ? 1
          : 0;
        if (aHit !== bHit) return bHit - aHit;
        return b.currentMarketValue - a.currentMarketValue;
      });

      for (const sum of sortedSummaries) {
        const s = sum.strategy;
        const cur = s.currency || "INR";
        const retStr = `${sum.returnPct >= 0 ? "+" : ""}${sum.returnPct.toFixed(2)}%`;
        const budgetPart =
          s.target_budget && s.target_budget > 0
            ? `, TargetBudget ${formatStrategyMoney(s.target_budget, cur)} (${sum.budgetUsedPct ?? 0}% used)`
            : "";
        const reviewPart = s.review_end_date ? `, ReviewEnd ${s.review_end_date}` : "";
        portLines.push(
          `- ${s.name} [${s.source_group} | ${s.broker || "—"} | ${s.market}/${cur} | ${
            s.strategy_type
          } | ${s.status}]: Cost ${formatStrategyMoney(
            sum.activeCostBasis,
            cur
          )}, Value ${formatStrategyMoney(sum.currentMarketValue, cur)}, Unrealized ${formatStrategyMoney(
            sum.unrealizedPnl,
            cur
          )}, Realized ${formatStrategyMoney(sum.realizedPnl, cur)}, Div ${formatStrategyMoney(
            sum.dividendIncome,
            cur
          )}, Return ${retStr}${budgetPart}${reviewPart}`
        );
      }

      const overlaps = computeCrossStrategyOverlap(summariesToShow).filter((o) => o.strategyCount > 1);
      if (overlaps.length > 0) {
        portLines.push("  Cross-Strategy Ticker Overlaps:");
        for (const o of overlaps.slice(0, 8)) {
          const allocs = o.allocations
            .map((a) => `${a.strategyName}:${a.shareOfTickerPct.toFixed(0)}%`)
            .join(", ");
          portLines.push(
            `  * ${o.ticker} (${o.strategyCount} strategies): Total ${formatStrategyMoney(
              o.totalMarketValue,
              o.currency
            )}, qty ${formatQty(o.totalQuantity)}, ${
              o.unrealizedPnlPct >= 0 ? "+" : ""
            }${o.unrealizedPnlPct.toFixed(1)}% [${allocs}]`
          );
        }
      }

      for (const sum of sortedSummaries) {
        if (sum.holdings.length === 0) continue;
        const cur = sum.strategy.currency || "INR";
        portLines.push(`  Holdings in ${sum.strategy.name} (${sum.holdings.length}):`);
        const sortedHoldings = [...sum.holdings].sort((a, b) => {
          const aHit = intent.mentionedTokens.some((t) =>
            `${a.ticker} ${a.stockName}`.toLowerCase().includes(t)
          )
            ? 1
            : 0;
          const bHit = intent.mentionedTokens.some((t) =>
            `${b.ticker} ${b.stockName}`.toLowerCase().includes(t)
          )
            ? 1
            : 0;
          if (aHit !== bHit) return bHit - aHit;
          return b.marketValue - a.marketValue;
        });

        for (const h of sortedHoldings) {
          const cmpLabel = h.cmp !== null ? formatStrategyMoney(h.cmp, cur, true) : "est";
          const sectorLabel = inferHoldingSector(h);
          portLines.push(
            `  * ${h.ticker}${
              h.stockName && h.stockName !== h.ticker ? ` (${truncateClean(h.stockName, 24)})` : ""
            }: qty ${formatQty(h.quantity)}, avg ${formatStrategyMoney(
              h.avgCost,
              cur,
              true
            )}, cmp ${cmpLabel}, val ${formatStrategyMoney(h.marketValue, cur)}, pnl ${
              h.unrealizedPnlPct >= 0 ? "+" : ""
            }${h.unrealizedPnlPct.toFixed(1)}% (${formatStrategyMoney(
              h.unrealizedPnl,
              cur
            )}), wt ${h.portfolioSharePct.toFixed(1)}%, sec ${sectorLabel}`
          );
        }
      }

      if (trades.length > 0) {
        const stratNameById = new Map(strategies.map((s) => [s.id, s.name]));
        const recentTrades = [...trades]
          .sort((a, b) => {
            const aHit = intent.mentionedTokens.some((t) => a.ticker.toLowerCase().includes(t)) ? 1 : 0;
            const bHit = intent.mentionedTokens.some((t) => b.ticker.toLowerCase().includes(t)) ? 1 : 0;
            if (aHit !== bHit) return bHit - aHit;
            return b.trade_date.localeCompare(a.trade_date) || b.updated_at.localeCompare(a.updated_at);
          })
          .slice(0, 8);
        portLines.push("  Recent Strategy Trades:");
        for (const t of recentTrades) {
          portLines.push(
            `  * ${t.trade_date} ${t.action} ${t.ticker} qty:${formatQty(t.quantity)} @ ${t.price} (${
              stratNameById.get(t.strategy_id) || "Strategy"
            })`
          );
        }
      }
    }

    candidateSections.push({
      domain: "Portfolio",
      header: "[DEEP SLICE: PORTFOLIO STRATEGIES, HOLDINGS & OVERLAPS]",
      lines: portLines,
      omitLabel: "portfolio lines",
    });
  }

  // Section: Monthly Expenses & Daily Ledger
  if (wantsDomain("Expenses") || wantsDomain("Daily Ledger")) {
    const expLines: string[] = [];

    if (wantsDomain("Expenses")) {
      const sortedCats = Array.from(catStats.entries()).sort((a, b) => b[1].total - a[1].total);
      if (sortedCats.length > 0) {
        expLines.push(
          `  Category Totals (${activeMonth}): ${sortedCats
            .map(([cat, st]) => `${cat}:${formatINR(st.total)} (${st.paidCount}/${st.count} paid)`)
            .join(", ")}`
        );
      }

      const unpaidItems = monthItems
        .filter((i) => i.expense.active !== 0 && !i.isPaid)
        .sort((a, b) => b.effectiveAmount - a.effectiveAmount);
      if (unpaidItems.length > 0) {
        expLines.push(`  Unpaid Bills (${unpaidItems.length}):`);
        for (const item of unpaidItems) {
          expLines.push(
            `  * ${item.expense.expense} [${item.expense.category} | ${
              item.expense.mode || item.expense.remarks || "—"
            }]: ${formatINR(item.effectiveAmount)}${
              item.expense.charges > 0 ? ` (+${formatINR(item.expense.charges)} chg)` : ""
            }${item.expense.renewal_note ? ` | Renewal: ${truncateClean(item.expense.renewal_note, 40)}` : ""}`
          );
        }
      }

      const paidItems = monthItems
        .filter((i) => i.expense.active !== 0 && i.isPaid)
        .sort((a, b) => b.effectiveAmount - a.effectiveAmount)
        .slice(0, 12);
      if (paidItems.length > 0) {
        expLines.push(`  Top Paid Bills (${paidCount} total):`);
        for (const item of paidItems) {
          expLines.push(
            `  * ${item.expense.expense} [${item.expense.category} | ${
              item.expense.mode || "—"
            }]: ${formatINR(item.effectiveAmount)}`
          );
        }
      }

      if (dynamicModes.length > 0 && !wantsDomain("Cards")) {
        expLines.push(
          `  Payment Modes (${activeMonth}): ${dynamicModes
            .map((m) => `${m.name}:${formatINR(m.amount_used)}/${formatINR(m.monthly_limit)}`)
            .join(", ")}`
        );
      }

      if (subscriptions.length > 0 && !wantsDomain("Cards")) {
        expLines.push(
          `  Active Subscriptions (${subSummary.activeCount}): ${formatINR(
            subSummary.effectiveMonthlyInr
          )}/mo (${formatINR(subSummary.annualizedBurnInr)}/yr)`
        );
        for (const s of subscriptions.filter((sub) => sub.status === "active")) {
          expLines.push(
            `  * ${s.name} [${s.category}]: ${formatSubscriptionNativeAmount(
              s.amount,
              s.currency
            )} ${getBillingCycleLabel(s.billing_cycle, s.custom_interval_months)} (≈ ${formatINR(
              normalizeMonthlyInr(s, subSummary.fxRateInr)
            )}/mo)${s.next_billing_date ? ` | Next:${s.next_billing_date}` : ""}`
          );
        }
      }
    }

    if (wantsDomain("Daily Ledger") && activeDailyEntries.length > 0) {
      const dailyByCat = new Map<string, { total: number; count: number }>();
      for (const e of activeDailyEntries) {
        const label = e.category_label || e.category_key || "Other";
        const cur = dailyByCat.get(label) || { total: 0, count: 0 };
        cur.total = round2(cur.total + e.amount);
        cur.count += 1;
        dailyByCat.set(label, cur);
      }
      const dailyCatSummary = Array.from(dailyByCat.entries())
        .sort((a, b) => b[1].total - a[1].total)
        .map(([k, v]) => `${k}:${formatINR(v.total)} (${v.count})`)
        .join(", ");
      expLines.push(`  Daily Ledger Breakdown (${activeDailyMonth}): ${dailyCatSummary}`);
      expLines.push("  Recent Daily Entries:");
      for (const e of activeDailyEntries.slice(0, 10)) {
        expLines.push(
          `  * ${e.date_str} ${e.category_label}: ${formatINR(e.amount)}${
            e.note ? ` — ${truncateClean(e.note, 60)}` : ""
          }`
        );
      }
    }

    if (expLines.length === 0) {
      expLines.push(`- No active monthly expenses or daily ledger entries for ${activeMonth}.`);
    }

    candidateSections.push({
      domain: wantsDomain("Expenses") ? "Expenses" : "Daily Ledger",
      header: `[DEEP SLICE: MONTHLY EXPENSES (${activeMonth}) & DAILY LEDGER]`,
      lines: expLines,
      omitLabel: "expense/ledger lines",
    });
  }

  // Section: Loans & Goals
  if (wantsDomain("Loans") || wantsDomain("Goals")) {
    const lgLines: string[] = [];

    if (wantsDomain("Loans")) {
      if (loanProfiles.length === 0) {
        lgLines.push("- Loans: 0 loan profiles saved.");
      } else {
        for (const l of loanProfiles) {
          const emi = computeMonthlyEmi(l.principal, l.annual_rate, l.tenure_months);
          const prepayments = parseJsonArray<CustomPrepaymentItem>(l.custom_prepayments);
          const prepaySum = round2(prepayments.reduce((acc, p) => acc + (Number(p.amount) || 0), 0));
          lgLines.push(
            `- Loan "${l.name}": Principal ${formatINR(l.principal)}, Rate ${l.annual_rate}% p.a., Tenure ${
              l.tenure_months
            }m, Est. EMI ${formatINR(emi)}/mo, Parked Pool ${formatINR(l.parked_pool_amount)} (@ ${
              l.expected_park_return_pct
            }%)${prepayments.length > 0 ? `, Scheduled Prepayments ${prepayments.length} (${formatINR(prepaySum)})` : ""}`
          );
        }
      }
    }

    if (wantsDomain("Goals")) {
      if (goals.length === 0) {
        lgLines.push("- Goals: 0 financial goals saved.");
      } else {
        for (const g of goals) {
          const pct = g.target_amount > 0 ? round2((g.current_value / g.target_amount) * 100) : 0;
          const gap = Math.max(0, round2(g.target_amount - g.current_value));
          const profileName = profileMap.get(g.profile_id) || "Default";
          const logs = parseJsonArray<GoalValueLogItem>(g.value_logs);
          const latestLog = pickLatestGoalLog(logs);
          lgLines.push(
            `- Goal "${g.title}" [${profileName}]: ${formatINR(g.current_value)} / ${formatINR(
              g.target_amount
            )} (${pct}%, gap ${formatINR(gap)}), Target ${g.target_years}y, Investing:${
              g.is_actively_investing ? "Yes" : "No"
            }, SIP ${formatINR(g.monthly_sip)}/mo${
              latestLog ? ` | LastLog(${latestLog.yearLabel}): ${formatINR(latestLog.value)}` : ""
            }`
          );
        }
      }
    }

    candidateSections.push({
      domain: wantsDomain("Loans") ? "Loans" : "Goals",
      header: "[DEEP SLICE: LOANS & FINANCIAL GOALS]",
      lines: lgLines,
      omitLabel: "loan/goal lines",
    });
  }

  // Assemble Tier 1 + Tier 2 within maxChars using a fair rolling section budget
  const finalParts: string[] = [tier1Text];
  let remainingChars = Math.max(0, maxChars - tier1Text.length);

  for (let sIdx = 0; sIdx < candidateSections.length; sIdx++) {
    const sec = candidateSections[sIdx];
    const sectionHeaderCost = sec.header.length + 3; // "\n\n" + header + "\n"
    if (remainingChars <= sectionHeaderCost + 40) break;

    const sectionsLeft = candidateSections.length - sIdx;
    const targetSectionBudget =
      sectionsLeft === 1
        ? remainingChars - 2
        : Math.max(550, Math.floor((remainingChars - 2) / sectionsLeft));
    const bodyBudget = Math.min(remainingChars - 2, targetSectionBudget) - sec.header.length - 1;

    if (bodyBudget <= 30) continue;

    const { lines: fittedLines, usedChars } = appendLinesWithinBudget(
      sec.lines,
      bodyBudget,
      sec.omitLabel
    );

    if (fittedLines.length > 0) {
      const sectionBlock = `\n\n${sec.header}\n${fittedLines.join("\n")}`;
      finalParts.push(sectionBlock);
      remainingChars = Math.max(0, remainingChars - (2 + sec.header.length + 1 + usedChars));
    }
  }

  const summaryText = finalParts.join("");

  return {
    summaryText,
    approxTokens: Math.ceil(summaryText.length / 4),
    activeMonth,
    strategyCount: activeSummaries.length,
    holdingsCount,
    includedDomains,
    deepDomains: intent.deepDomains,
  };
}

export function buildFinTrackSystemPrompt(
  persona: AiSystemPersona,
  contextText: string | null
): string {
  const depthRule =
    persona === "deep_analyst"
      ? "Analytical Depth: Provide thorough portfolio/cashflow/debt ratios, strategy or card comparisons, and concrete risk mitigations (target ~220–360 words inside <answer>)."
      : "Analytical Depth: Keep insights crisp, high-signal, and executive (target ~140–240 words inside <answer>).";

  const base = [
    "You are **Artha AI**, a sharp, empathetic personal wealth and finance advisor for an Indian & US investor using INR (₹) and USD ($).",
    depthRule,
    "",
    "STRICT DELIMITER & OUTPUT CONTRACT:",
    "1. For analytical questions, put any brief step-by-step calculations or scratchpad strictly inside `<thinking>...</thinking>` (max 3–4 short lines, never repeat raw telemetry). Put the entire final user-facing response strictly inside `<answer>...</answer>`.",
    "2. Never leak raw planning narration ('We need to...', 'Let\\'s compare...', 'Looking at telemetry...') inside `<answer>`. Start `<answer>` immediately with the direct answer in sentence 1.",
    "3. For casual 1-line greetings or thanks (e.g., 'hi', 'hello', 'thanks'), skip `<thinking>` completely and output a warm 2–3 sentence reply directly inside `<answer>...</answer>` with 2–3 tailored prompt suggestions grounded in their actual holdings, bills, or cards.",
    "4. Inside `<answer>` for analytical questions, format cleanly using:",
    "   - A bold **1-sentence Executive Takeaway** first.",
    "   - Compact **Markdown Tables** (`| Item | Metric | Value |`) for multi-item comparisons—always complete every row and closing pipe cleanly without cutting off mid-table (group tail items into an `Other` row if >8 rows).",
    "   - **3–5 concise bullet points** with bold lead-ins for key takeaways, risks, or actionable next steps.",
    "5. Grounding & Completeness: Cite exact figures (₹, $, %) strictly from `[TIER 1: EXECUTIVE DIGEST]` and `[DEEP SLICE: ...]` in `ARTHA LOCAL TELEMETRY`; never invent tickers, limits, or balances; never claim a domain (such as credit cards, vouchers, loans, or goals) is missing when records appear in telemetry.",
  ].join("\n");

  if (!contextText) {
    return `${base}\n\nNote: Local financial telemetry sharing is turned OFF by the user, so answer using general personal finance principles unless they share numbers.`;
  }

  return `${base}\n\n${contextText}`;
}

const CASUAL_PROMPT_RE =
  /^(?:hi|hello|hey|yo|hiya|good\s*(?:morning|afternoon|evening)|thanks|thank\s*you|ok|okay|cool|great|help|test|ping)[!.,?\s]*$/i;

export function wrapUserPromptWithStructure(question: string): string {
  const trimmed = question.trim();
  if (!trimmed) return "";
  if (CASUAL_PROMPT_RE.test(trimmed)) {
    return `${trimmed}\n\n[Skip <thinking>. Reply warmly in 2–3 sentences inside <answer>...</answer> with 2–3 tailored suggestions based on my Artha telemetry.]`;
  }
  return `${trimmed}\n\n[Keep any scratchpad inside <thinking>...</thinking> (max 3–4 lines). Put the final formatted response inside <answer>...</answer>: start with a bold 1-sentence Executive Takeaway, use complete compact Markdown tables for multi-item comparisons, and finish with 3–5 concise bold-lead-in bullets.]`;
}
