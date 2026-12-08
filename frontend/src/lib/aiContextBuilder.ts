"use client";

import type { AiSystemPersona } from "./aiAdvisor";
import { db } from "./db";
import {
  CORE_BUDGET_CAP,
  computeBudgetStreak,
  getEffectiveMonthExpenses,
  getSortedMonthLabels,
  getStoredActiveMonth,
} from "./finance";
import { formatINR } from "./format";
import {
  computeStrategySummary,
  formatQty,
  formatStrategyMoney,
  inferHoldingSector,
} from "./strategyLedger";

const MAX_CONTEXT_CHARS = 4200;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export interface BuiltAiContext {
  summaryText: string;
  approxTokens: number;
  activeMonth: string;
  strategyCount: number;
  holdingsCount: number;
}

export async function buildFinTrackAiContext(): Promise<BuiltAiContext> {
  const [
    strategies,
    trades,
    cmps,
    expenses,
    monthlyRecords,
    monthsMeta,
    cards,
    notesVouchers,
    loanProfiles,
    goals,
    dailyEntries,
  ] = await Promise.all([
    db.investment_strategies.where("is_deleted").equals(0).sortBy("sort_order"),
    db.strategy_trades.where("is_deleted").equals(0).toArray(),
    db.strategy_holdings_cmp.where("is_deleted").equals(0).toArray(),
    db.expenses.where("is_deleted").equals(0).sortBy("row_order"),
    db.monthly_records.toArray(),
    db.months_meta.where("is_deleted").equals(0).toArray(),
    db.credit_cards.where("is_deleted").equals(0).sortBy("row_order"),
    db.notes_and_vouchers.where("is_deleted").equals(0).sortBy("row_order"),
    db.loan_profiles.where("is_deleted").equals(0).sortBy("row_order"),
    db.goals.where("is_deleted").equals(0).sortBy("row_order"),
    db.daily_ledger_entries.where("is_deleted").equals(0).toArray(),
  ]);

  const orderedMonths = getSortedMonthLabels(monthsMeta);
  const storedMonth = getStoredActiveMonth();
  const activeMonth = orderedMonths.includes(storedMonth)
    ? storedMonth
    : orderedMonths[orderedMonths.length - 1] || storedMonth;

  const lines: string[] = [];
  lines.push(`FINTRACK LOCAL TELEMETRY (${activeMonth})`);

  // 1. Strategy Ledger
  const activeStrategies = strategies.filter((s) => s.status !== "completed");
  const stratList = activeStrategies.length > 0 ? activeStrategies : strategies;
  const summaries = stratList.map((s) => computeStrategySummary(s, trades, cmps));
  let holdingsCount = 0;

  lines.push("\n[STRATEGY LEDGER]");
  if (summaries.length === 0) {
    lines.push("- No investment strategies recorded yet.");
  } else {
    for (const sum of summaries) {
      const s = sum.strategy;
      const cur = s.currency || "INR";
      const totalReturnStr = `${sum.returnPct >= 0 ? "+" : ""}${sum.returnPct.toFixed(2)}%`;
      lines.push(
        `- ${s.name} [${s.source_group} | ${cur} | ${s.status}]: Cost ${formatStrategyMoney(
          sum.activeCostBasis,
          cur
        )}, Value ${formatStrategyMoney(sum.currentMarketValue, cur)}, Unrealized ${formatStrategyMoney(
          sum.unrealizedPnl,
          cur
        )}, Realized ${formatStrategyMoney(sum.realizedPnl, cur)}, Return ${totalReturnStr}`
      );
      const topHoldings = sum.holdings.slice(0, 6);
      holdingsCount += sum.holdings.length;
      if (topHoldings.length > 0) {
        const holdingParts = topHoldings.map((h) => {
          const cmpLabel = h.cmp !== null ? formatStrategyMoney(h.cmp, cur, true) : "est";
          const sectorLabel = inferHoldingSector(h);
          return `${h.ticker}(qty:${formatQty(h.quantity)},avg:${formatStrategyMoney(
            h.avgCost,
            cur,
            true
          )},cmp:${cmpLabel},pnl:${h.unrealizedPnlPct >= 0 ? "+" : ""}${h.unrealizedPnlPct.toFixed(
            1
          )}%,wt:${h.portfolioSharePct.toFixed(1)}%,sec:${sectorLabel})`;
        });
        const moreCount = sum.holdings.length - topHoldings.length;
        lines.push(
          `  Holdings: ${holdingParts.join("; ")}${moreCount > 0 ? ` (+${moreCount} more)` : ""}`
        );
      }
    }
  }

  // 2. Monthly Expenses & Daily Ledger
  const monthItems = getEffectiveMonthExpenses(expenses, monthlyRecords, activeMonth).filter(
    (item) => !item.isArchived
  );
  let totalBudget = 0;
  let paidAmt = 0;
  let paidCount = 0;
  let unpaidAmt = 0;
  let unpaidCount = 0;
  const catTotals = new Map<string, number>();

  for (const item of monthItems) {
    if (item.expense.active === 0) continue;
    totalBudget += item.effectiveAmount;
    const cat = item.expense.category || "Other";
    catTotals.set(cat, round2((catTotals.get(cat) || 0) + item.effectiveAmount));
    if (item.isPaid) {
      paidCount += 1;
      paidAmt += item.effectiveAmount;
    } else {
      unpaidCount += 1;
      unpaidAmt += item.effectiveAmount;
    }
  }

  const streak = computeBudgetStreak(expenses, monthlyRecords, orderedMonths);
  const topCats = Array.from(catTotals.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([cat, amt]) => `${cat}:${formatINR(amt)}`);

  const monthDailyTotal = dailyEntries
    .filter((d) => d.month_label === activeMonth)
    .reduce((acc, d) => acc + d.amount, 0);

  lines.push(`\n[MONTHLY EXPENSES - ${activeMonth}]`);
  lines.push(
    `- Total Active Budget: ${formatINR(round2(totalBudget))} | Paid: ${paidCount} (${formatINR(
      round2(paidAmt)
    )}) | Unpaid: ${unpaidCount} (${formatINR(round2(unpaidAmt))})`
  );
  lines.push(
    `- Core Budget Streak: ${streak.streakMonths} consecutive months <= ${formatINR(
      CORE_BUDGET_CAP
    )} (Current paid core: ${formatINR(streak.currentMonthSpend)})`
  );
  if (topCats.length > 0) {
    lines.push(`- Categories: ${topCats.join(", ")}`);
  }
  if (monthDailyTotal > 0) {
    lines.push(`- Daily Spend Notebook (${activeMonth}): ${formatINR(round2(monthDailyTotal))}`);
  }

  // 3. Wallet (Cards & Vouchers)
  const totalLimit = cards.reduce((acc, c) => acc + c.card_limit, 0);
  const totalDue = cards.reduce((acc, c) => acc + c.amount_due, 0);
  const overallUtil = totalLimit > 0 ? round2((totalDue / totalLimit) * 100) : 0;
  const cardsWithDue = cards
    .filter((c) => c.amount_due > 0 || c.card_limit > 0)
    .sort((a, b) => b.amount_due - a.amount_due)
    .slice(0, 8)
    .map((c) => {
      const util = c.card_limit > 0 ? round2((c.amount_due / c.card_limit) * 100) : 0;
      return `${c.card}(due:${formatINR(c.amount_due)}/${formatINR(c.card_limit)},${util}%)`;
    });

  const vouchers = notesVouchers.filter((n) => n.kind === "voucher");
  const totalVoucherBal = vouchers.reduce((acc, v) => acc + Math.max(0, v.remaining_amount), 0);
  const topVouchers = vouchers
    .filter((v) => v.remaining_amount > 0)
    .slice(0, 6)
    .map((v) => `${v.title}:${formatINR(v.remaining_amount)}`);

  lines.push("\n[WALLET: CARDS & VOUCHERS]");
  lines.push(
    `- Credit Cards (${cards.length}): Total Limit ${formatINR(round2(totalLimit))}, Total Due ${formatINR(
      round2(totalDue)
    )} (${overallUtil}% util)`
  );
  if (cardsWithDue.length > 0) {
    lines.push(`- Cards: ${cardsWithDue.join("; ")}`);
  }
  lines.push(
    `- Unused Vouchers/Cash: ${formatINR(round2(totalVoucherBal))}${
      topVouchers.length > 0 ? ` (${topVouchers.join(", ")})` : ""
    }`
  );

  // 4. Loans & Goals
  lines.push("\n[LOANS & GOALS]");
  if (loanProfiles.length === 0) {
    lines.push("- Loans: None saved");
  } else {
    const loanParts = loanProfiles.slice(0, 5).map(
      (l) => `${l.name}(principal:${formatINR(l.principal)},rate:${l.annual_rate}%,tenure:${l.tenure_months}m)`
    );
    lines.push(`- Loans: ${loanParts.join("; ")}`);
  }

  if (goals.length === 0) {
    lines.push("- Goals: None saved");
  } else {
    const goalParts = goals.slice(0, 6).map((g) => {
      const pct = g.target_amount > 0 ? round2((g.current_value / g.target_amount) * 100) : 0;
      return `${g.title}(${formatINR(g.current_value)}/${formatINR(g.target_amount)} ${pct}%,${g.target_years}y,SIP:${formatINR(
        g.monthly_sip
      )})`;
    });
    lines.push(`- Goals: ${goalParts.join("; ")}`);
  }

  let summaryText = lines.join("\n");
  if (summaryText.length > MAX_CONTEXT_CHARS) {
    summaryText = `${summaryText.slice(0, MAX_CONTEXT_CHARS - 24)}\n...[trimmed for speed]`;
  }

  return {
    summaryText,
    approxTokens: Math.ceil(summaryText.length / 4),
    activeMonth,
    strategyCount: summaries.length,
    holdingsCount,
  };
}

export function buildFinTrackSystemPrompt(
  persona: AiSystemPersona,
  contextText: string | null
): string {
  const styleRule =
    persona === "deep_analyst"
      ? "Provide structured, analytical financial insights with clear bullet points, risk/concentration ratios, and concrete next steps (max ~280 words)."
      : "Be crisp, executive, and actionable—use short bullet points with bold key numbers and 1-2 concrete recommendations (max ~160 words).";

  const base = [
    "You are FinTrack AI Advisor, a personal finance & portfolio assistant inside the user's private local-first FinTrack ledger.",
    styleRule,
    "Rules: Use exact figures from the provided telemetry when available; never invent holdings, balances, or transactions; distinguish INR (₹) vs USD ($) clearly; remind briefly if a metric isn't in the telemetry.",
  ].join(" ");

  if (!contextText) {
    return `${base}\n\nNote: Local financial telemetry sharing is turned OFF by the user, so answer using general personal finance principles unless they paste numbers.`;
  }

  return `${base}\n\n${contextText}`;
}
