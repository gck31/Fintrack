import { Capacitor, CapacitorHttp } from "@capacitor/core";
import { getSyncHeaders, resolveApiUrl } from "./api";
import type {
  InvestmentStrategyRecord,
  StrategyHoldingCmpRecord,
  StrategyTradeRecord,
} from "./db";
import { formatINR, formatIndianCompact } from "./format";

export type HoldingSortKey = "weight" | "ticker" | "pnl_abs" | "pnl_pct";
export type SortDirection = "asc" | "desc";

export interface StrategyHoldingSummary {
  strategyId: string;
  ticker: string;
  stockName: string;
  sector: string | null;
  market: string;
  currency: string;
  quantity: number;
  avgCost: number;
  costBasis: number;
  effectivePrice: number;
  cmp: number | null;
  isPriceEstimated: boolean;
  priceSource: string | null;
  priceUpdatedAt: string | null;
  marketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  realizedPnl: number;
  dividendIncome: number;
  portfolioSharePct: number;
}

export interface StrategyLedgerSummary {
  strategy: InvestmentStrategyRecord;
  holdings: StrategyHoldingSummary[];
  trades: StrategyTradeRecord[];
  activeCostBasis: number;
  totalBuyCost: number;
  currentMarketValue: number;
  realizedPnl: number;
  unrealizedPnl: number;
  dividendIncome: number;
  netPnl: number;
  returnPct: number;
  openPositionsCount: number;
  budgetUsedPct: number | null;
  remainingBudget: number | null;
  latestFxRateInr: number | null;
  latestPriceUpdatedAt: string | null;
  tradeRealizedPnl: Record<string, number>;
}

export interface TickerOverlapItem {
  key: string;
  ticker: string;
  stockName: string;
  market: string;
  currency: string;
  totalQuantity: number;
  weightedAvgCost: number;
  totalCostBasis: number;
  totalMarketValue: number;
  unrealizedPnl: number;
  unrealizedPnlPct: number;
  effectivePrice: number;
  strategyCount: number;
  allocations: Array<{
    strategyId: string;
    strategyName: string;
    sourceGroup: string;
    broker: string;
    quantity: number;
    avgCost: number;
    marketValue: number;
    shareOfTickerPct: number;
  }>;
}

export interface ReviewCountdown {
  label: string;
  daysLeft: number;
  tone: "emerald" | "amber" | "rose";
}

export interface QuoteApiResultItem {
  symbol: string;
  market: string;
  currency: string;
  price: number | null;
  sector?: string | null;
  source: string | null;
  fetched_at: string;
  cached: boolean;
  error?: string;
}

export interface QuoteApiResponse {
  quotes: QuoteApiResultItem[];
  usd_inr: QuoteApiResultItem | null;
  cache_ttl_seconds: number;
  server_time: string;
  via?: "backend" | "direct";
}

const ACTION_SORT_PRIORITY: Record<string, number> = {
  BUY: 0,
  TOP_UP: 1,
  DIVIDEND: 2,
  PARTIAL_EXIT: 3,
  FULL_EXIT: 4,
};

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

export function formatStrategyMoney(
  amount: number,
  currency: string,
  showDecimals = false
): string {
  if ((currency || "").toUpperCase() === "USD") {
    const abs = Math.abs(amount);
    const formatted = new Intl.NumberFormat("en-US", {
      minimumFractionDigits: showDecimals ? 2 : abs % 1 !== 0 ? 2 : 0,
      maximumFractionDigits: 2,
    }).format(abs);
    return `${amount < 0 ? "-" : ""}$${formatted}`;
  }
  return formatINR(amount, showDecimals);
}

export function formatStrategyCompact(amount: number, currency: string): string {
  if ((currency || "").toUpperCase() === "USD") {
    const sign = amount < 0 ? "-" : "";
    const abs = Math.abs(amount);
    if (abs >= 1_000_000) {
      return `${sign}$${(abs / 1_000_000).toFixed(2)}M`;
    }
    if (abs >= 100_000) {
      return `${sign}$${(abs / 1_000).toFixed(1)}K`;
    }
    return formatStrategyMoney(amount, "USD", abs > 0 && abs < 100);
  }
  return formatIndianCompact(amount);
}

export function formatQty(qty: number): string {
  if (Math.abs(qty - Math.round(qty)) < 1e-6) {
    return String(Math.round(qty));
  }
  return Number(qty.toFixed(4)).toString();
}

export function formatRelativeAge(isoStr: string | null | undefined): string {
  if (!isoStr) return "";
  const ms = Date.parse(isoStr);
  if (Number.isNaN(ms)) return "";
  const diffMin = Math.max(0, Math.floor((Date.now() - ms) / 60000));
  if (diffMin < 1) return "just now";
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDays = Math.floor(diffHr / 24);
  return `${diffDays}d ago`;
}

export function computeReviewStatus(
  reviewEndDate: string | null | undefined
): ReviewCountdown | null {
  if (!reviewEndDate || !reviewEndDate.trim()) return null;
  const match = reviewEndDate.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const target = new Date(year, month - 1, day);
  if (Number.isNaN(target.getTime())) return null;

  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diffDays = Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
  const dateLabel = target.toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "2-digit",
  });

  if (diffDays < 0) {
    return {
      label: `Review ended (${dateLabel})`,
      daysLeft: diffDays,
      tone: "rose",
    };
  }
  if (diffDays <= 45) {
    return {
      label: `${diffDays}d left · ${dateLabel}`,
      daysLeft: diffDays,
      tone: "amber",
    };
  }
  return {
    label: `${diffDays}d left · ${dateLabel}`,
    daysLeft: diffDays,
    tone: "emerald",
  };
}

export function compareTradesChronological(
  a: StrategyTradeRecord,
  b: StrategyTradeRecord
): number {
  if (a.trade_date !== b.trade_date) {
    return a.trade_date.localeCompare(b.trade_date);
  }
  const pa = ACTION_SORT_PRIORITY[a.action] ?? 9;
  const pb = ACTION_SORT_PRIORITY[b.action] ?? 9;
  if (pa !== pb) return pa - pb;
  if (a.id !== b.id) return a.id.localeCompare(b.id);
  return a.updated_at.localeCompare(b.updated_at);
}

export function computeStrategySummary(
  strategy: InvestmentStrategyRecord,
  allTrades: StrategyTradeRecord[],
  allCmpRecords: StrategyHoldingCmpRecord[]
): StrategyLedgerSummary {
  const strategyTrades = allTrades
    .filter((t) => t.strategy_id === strategy.id && t.is_deleted === 0)
    .slice()
    .sort(compareTradesChronological);

  const cmpMap = new Map<string, StrategyHoldingCmpRecord>();
  let latestPriceUpdatedAt: string | null = null;
  for (const rec of allCmpRecords) {
    if (rec.strategy_id !== strategy.id || rec.is_deleted !== 0) continue;
    const key = rec.ticker.trim().toUpperCase();
    const existing = cmpMap.get(key);
    if (!existing || rec.updated_at > existing.updated_at) {
      cmpMap.set(key, rec);
    }
    if (rec.price_updated_at && (!latestPriceUpdatedAt || rec.price_updated_at > latestPriceUpdatedAt)) {
      latestPriceUpdatedAt = rec.price_updated_at;
    }
  }

  interface TickerState {
    qty: number;
    totalCost: number;
    totalBuyCost: number;
    realizedPnl: number;
    dividendIncome: number;
    stockName: string;
  }

  const tickerStates = new Map<string, TickerState>();
  const tradeRealizedPnl: Record<string, number> = {};
  let latestFxRateInr: number | null = null;
  let totalBuyCost = 0;

  for (const trade of strategyTrades) {
    const ticker = trade.ticker.trim().toUpperCase();
    if (!ticker) continue;
    if (trade.fx_rate_inr && trade.fx_rate_inr > 0) {
      latestFxRateInr = trade.fx_rate_inr;
    }

    let state = tickerStates.get(ticker);
    if (!state) {
      state = {
        qty: 0,
        totalCost: 0,
        totalBuyCost: 0,
        realizedPnl: 0,
        dividendIncome: 0,
        stockName: "",
      };
      tickerStates.set(ticker, state);
    }

    if (trade.stock_name && trade.stock_name.trim()) {
      state.stockName = trade.stock_name.trim();
    }

    const q = Math.max(0, Number(trade.quantity) || 0);
    const p = Math.max(0, Number(trade.price) || 0);

    if (trade.action === "BUY" || trade.action === "TOP_UP") {
      const addedCost = q * p;
      state.qty += q;
      state.totalCost += addedCost;
      state.totalBuyCost += addedCost;
      totalBuyCost += addedCost;
    } else if (trade.action === "PARTIAL_EXIT" || trade.action === "FULL_EXIT") {
      const avgCost = state.qty > 0 ? state.totalCost / state.qty : 0;
      const exitQty =
        trade.action === "FULL_EXIT" && q <= 0 ? state.qty : Math.min(state.qty, q);
      const realized = state.qty > 0 ? (p - avgCost) * exitQty : 0;
      state.realizedPnl += realized;
      tradeRealizedPnl[trade.id] = round2(realized);
      state.totalCost = Math.max(0, state.totalCost - avgCost * exitQty);
      state.qty = Math.max(0, state.qty - exitQty);
      if (state.qty <= 1e-6) {
        state.qty = 0;
        state.totalCost = 0;
      }
    } else if (trade.action === "DIVIDEND") {
      const divAmount = (q > 0 ? q : 1) * p;
      state.realizedPnl += divAmount;
      state.dividendIncome += divAmount;
      tradeRealizedPnl[trade.id] = round2(divAmount);
    }
  }

  let activeCostBasis = 0;
  let currentMarketValue = 0;
  let realizedPnl = 0;
  let unrealizedPnl = 0;
  let dividendIncome = 0;

  const holdings: StrategyHoldingSummary[] = [];

  for (const [ticker, state] of tickerStates.entries()) {
    realizedPnl += state.realizedPnl;
    dividendIncome += state.dividendIncome;
    if (state.qty <= 1e-6) continue;

    const avgCost = state.totalCost / state.qty;
    const cmpRec = cmpMap.get(ticker);
    const hasCmp = Boolean(cmpRec && cmpRec.cmp > 0);
    const effectivePrice = hasCmp ? cmpRec!.cmp : avgCost;
    const marketValue = state.qty * effectivePrice;
    const holdingUnrealized = (effectivePrice - avgCost) * state.qty;
    const holdingUnrealizedPct =
      avgCost > 0 ? ((effectivePrice - avgCost) / avgCost) * 100 : 0;

    activeCostBasis += state.totalCost;
    currentMarketValue += marketValue;
    unrealizedPnl += holdingUnrealized;

    holdings.push({
      strategyId: strategy.id,
      ticker,
      stockName: state.stockName,
      sector: cmpRec?.sector?.trim() || null,
      market: strategy.market,
      currency: strategy.currency,
      quantity: state.qty,
      avgCost: round2(avgCost),
      costBasis: round2(state.totalCost),
      effectivePrice: round2(effectivePrice),
      cmp: hasCmp ? cmpRec!.cmp : null,
      isPriceEstimated: !hasCmp,
      priceSource: cmpRec?.price_source || null,
      priceUpdatedAt: cmpRec?.price_updated_at || null,
      marketValue: round2(marketValue),
      unrealizedPnl: round2(holdingUnrealized),
      unrealizedPnlPct: round2(holdingUnrealizedPct),
      realizedPnl: round2(state.realizedPnl),
      dividendIncome: round2(state.dividendIncome),
      portfolioSharePct: 0,
    });
  }

  for (const h of holdings) {
    h.portfolioSharePct =
      currentMarketValue > 0 ? round2((h.marketValue / currentMarketValue) * 100) : 0;
  }

  holdings.sort((a, b) => b.marketValue - a.marketValue);

  const netPnl = realizedPnl + unrealizedPnl;
  const returnPct = totalBuyCost > 0 ? (netPnl / totalBuyCost) * 100 : 0;
  const hasBudget =
    strategy.target_budget !== null &&
    strategy.target_budget !== undefined &&
    strategy.target_budget > 0;
  const budgetUsedPct = hasBudget
    ? round2((activeCostBasis / (strategy.target_budget as number)) * 100)
    : null;
  const remainingBudget =
    strategy.target_budget !== null && strategy.target_budget !== undefined
      ? round2(strategy.target_budget - activeCostBasis)
      : null;

  return {
    strategy,
    holdings,
    trades: strategyTrades.slice().reverse(),
    activeCostBasis: round2(activeCostBasis),
    totalBuyCost: round2(totalBuyCost),
    currentMarketValue: round2(currentMarketValue),
    realizedPnl: round2(realizedPnl),
    unrealizedPnl: round2(unrealizedPnl),
    dividendIncome: round2(dividendIncome),
    netPnl: round2(netPnl),
    returnPct: round2(returnPct),
    openPositionsCount: holdings.length,
    budgetUsedPct,
    remainingBudget,
    latestFxRateInr,
    latestPriceUpdatedAt,
    tradeRealizedPnl,
  };
}

export function computeCrossStrategyOverlap(
  summaries: StrategyLedgerSummary[]
): TickerOverlapItem[] {
  const groups = new Map<
    string,
    {
      ticker: string;
      stockName: string;
      market: string;
      currency: string;
      totalQuantity: number;
      totalCostBasis: number;
      totalMarketValue: number;
      allocations: TickerOverlapItem["allocations"];
    }
  >();

  for (const summary of summaries) {
    for (const h of summary.holdings) {
      const key = `${h.market}::${h.ticker}`;
      let grp = groups.get(key);
      if (!grp) {
        grp = {
          ticker: h.ticker,
          stockName: h.stockName,
          market: h.market,
          currency: h.currency,
          totalQuantity: 0,
          totalCostBasis: 0,
          totalMarketValue: 0,
          allocations: [],
        };
        groups.set(key, grp);
      }
      if (!grp.stockName && h.stockName) {
        grp.stockName = h.stockName;
      }
      grp.totalQuantity += h.quantity;
      grp.totalCostBasis += h.costBasis;
      grp.totalMarketValue += h.marketValue;
      grp.allocations.push({
        strategyId: summary.strategy.id,
        strategyName: summary.strategy.name,
        sourceGroup: summary.strategy.source_group,
        broker: summary.strategy.broker,
        quantity: h.quantity,
        avgCost: h.avgCost,
        marketValue: h.marketValue,
        shareOfTickerPct: 0,
      });
    }
  }

  const items: TickerOverlapItem[] = [];
  for (const [key, grp] of groups.entries()) {
    const weightedAvgCost =
      grp.totalQuantity > 0 ? grp.totalCostBasis / grp.totalQuantity : 0;
    const effectivePrice =
      grp.totalQuantity > 0 ? grp.totalMarketValue / grp.totalQuantity : 0;
    const unrealizedPnl = grp.totalMarketValue - grp.totalCostBasis;
    const unrealizedPnlPct =
      grp.totalCostBasis > 0 ? (unrealizedPnl / grp.totalCostBasis) * 100 : 0;

    for (const alloc of grp.allocations) {
      alloc.shareOfTickerPct =
        grp.totalQuantity > 0 ? round2((alloc.quantity / grp.totalQuantity) * 100) : 0;
    }
    grp.allocations.sort((a, b) => b.quantity - a.quantity);

    items.push({
      key,
      ticker: grp.ticker,
      stockName: grp.stockName,
      market: grp.market,
      currency: grp.currency,
      totalQuantity: grp.totalQuantity,
      weightedAvgCost: round2(weightedAvgCost),
      totalCostBasis: round2(grp.totalCostBasis),
      totalMarketValue: round2(grp.totalMarketValue),
      unrealizedPnl: round2(unrealizedPnl),
      unrealizedPnlPct: round2(unrealizedPnlPct),
      effectivePrice: round2(effectivePrice),
      strategyCount: grp.allocations.length,
      allocations: grp.allocations,
    });
  }

  items.sort((a, b) => {
    if (b.strategyCount !== a.strategyCount) {
      return b.strategyCount - a.strategyCount;
    }
    return b.totalMarketValue - a.totalMarketValue;
  });

  return items;
}

const SECTOR_LABEL_PATTERN =
  /^(ENERGY|FMCG|IT|TECH|TECHNOLOGY|BANKING|FINANCE|FINANCIALS|FINANCIAL SERVICES|PHARMA|HEALTHCARE|AUTO|AUTOMOBILES|METALS|MINING|CHEMICALS|UTILITIES|POWER|REALTY|REAL ESTATE|TELECOM|CONSUMER|CONSUMER STAPLES|CONSUMER DISCRETIONARY|INDUSTRIALS|CAPITAL GOODS|MATERIALS|OIL & GAS|INFRASTRUCTURE|MEDIA|SERVICES)$/i;

export function inferHoldingSector(h: StrategyHoldingSummary): string {
  if (h.sector && h.sector.trim()) return h.sector.trim();
  const name = (h.stockName || "").trim();
  if (
    name &&
    name !== h.ticker &&
    (SECTOR_LABEL_PATTERN.test(name) ||
      (name === name.toUpperCase() &&
        /^[A-Z][A-Z\s&/\-]{1,24}$/.test(name) &&
        !/\b(LTD|LIMITED|INC|CORP|PLC|LLC)\b/.test(name)))
  ) {
    return name;
  }
  return "Unclassified";
}

export function sortHoldings(
  holdings: StrategyHoldingSummary[],
  sortKey: HoldingSortKey,
  direction: SortDirection
): StrategyHoldingSummary[] {
  const dir = direction === "asc" ? 1 : -1;
  return holdings.slice().sort((a, b) => {
    let cmp = 0;
    if (sortKey === "ticker") {
      cmp = a.ticker.localeCompare(b.ticker);
    } else if (sortKey === "pnl_abs") {
      cmp = a.unrealizedPnl - b.unrealizedPnl;
    } else if (sortKey === "pnl_pct") {
      cmp = a.unrealizedPnlPct - b.unrealizedPnlPct;
    } else {
      cmp = a.portfolioSharePct - b.portfolioSharePct || a.marketValue - b.marketValue;
    }
    if (cmp !== 0) return cmp * dir;
    return a.ticker.localeCompare(b.ticker);
  });
}

function isNativeCapacitor(): boolean {
  try {
    return typeof window !== "undefined" && Capacitor.isNativePlatform();
  } catch {
    return false;
  }
}

function toPositiveNumber(val: unknown): number | null {
  if (typeof val === "number") {
    return Number.isFinite(val) && val > 0 ? Math.round(val * 10000) / 10000 : null;
  }
  if (typeof val === "string") {
    const cleaned = val.replace(/,/g, "").trim();
    const num = Number(cleaned);
    return cleaned !== "" && Number.isFinite(num) && num > 0
      ? Math.round(num * 10000) / 10000
      : null;
  }
  return null;
}

async function fetchJsonDirect(url: string, timeoutMs = 10000): Promise<Record<string, unknown> | null> {
  const headers = {
    "User-Agent":
      "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36",
    Accept: "application/json",
  };

  if (isNativeCapacitor()) {
    try {
      const res = await CapacitorHttp.get({
        url,
        headers,
        connectTimeout: Math.min(8000, timeoutMs),
        readTimeout: timeoutMs,
        responseType: "json",
      });
      if (res.status < 200 || res.status >= 300) return null;
      if (res.data && typeof res.data === "object") {
        return res.data as Record<string, unknown>;
      }
      if (typeof res.data === "string" && res.data.trim()) {
        const parsed = JSON.parse(res.data);
        return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
      }
      return null;
    } catch {
      return null;
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: { Accept: "application/json" },
    });
    if (!res.ok) return null;
    const parsed = await res.json();
    return parsed && typeof parsed === "object" ? (parsed as Record<string, unknown>) : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchYahooChartPriceDirect(yfSymbol: string): Promise<number | null> {
  const encoded = encodeURIComponent(yfSymbol);
  const hosts = ["query1.finance.yahoo.com", "query2.finance.yahoo.com"];

  for (const host of hosts) {
    const url = `https://${host}/v8/finance/chart/${encoded}?range=5d&interval=1d`;
    const data = await fetchJsonDirect(url, 10000);
    if (!data) continue;

    const chart = data.chart as Record<string, unknown> | undefined;
    const results = Array.isArray(chart?.result) ? chart.result : [];
    const first = (results[0] || null) as Record<string, unknown> | null;
    if (!first) continue;

    const meta = (first.meta || {}) as Record<string, unknown>;
    for (const key of ["regularMarketPrice", "previousClose", "chartPreviousClose"]) {
      const price = toPositiveNumber(meta[key]);
      if (price !== null) return price;
    }

    const indicators = first.indicators as Record<string, unknown> | undefined;
    const quoteList = Array.isArray(indicators?.quote) ? indicators.quote : [];
    const firstQuote = (quoteList[0] || {}) as Record<string, unknown>;
    const closes = Array.isArray(firstQuote.close) ? firstQuote.close : [];
    for (let i = closes.length - 1; i >= 0; i--) {
      const price = toPositiveNumber(closes[i]);
      if (price !== null) return price;
    }
  }
  return null;
}

async function runWithConcurrency<T, R>(
  list: T[],
  limit: number,
  worker: (item: T) => Promise<R>
): Promise<R[]> {
  const results: R[] = new Array(list.length);
  let nextIdx = 0;
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (true) {
      const idx = nextIdx++;
      if (idx >= list.length) break;
      results[idx] = await worker(list[idx]);
    }
  });
  await Promise.all(workers);
  return results;
}

export async function fetchStrategyQuotesDirect(
  items: Array<{ ticker: string; market: "IN" | "US"; exchange_hint?: string }>
): Promise<QuoteApiResponse> {
  const seen = new Set<string>();
  const uniqueItems: Array<{ baseTicker: string; market: "IN" | "US"; exchangeHint?: string }> = [];
  let needsUsdInr = false;

  for (const item of items) {
    const raw = (item.ticker || "").trim().toUpperCase();
    const market: "IN" | "US" = item.market === "US" ? "US" : "IN";
    const baseTicker = market === "IN" ? raw.replace(/\.(NS|BO)$/i, "") : raw;
    if (!baseTicker) continue;
    const key = `${market}:${baseTicker}`;
    if (seen.has(key)) continue;
    seen.add(key);
    if (market === "US") needsUsdInr = true;
    uniqueItems.push({ baseTicker, market, exchangeHint: item.exchange_hint });
  }

  const quotes = await runWithConcurrency(uniqueItems, 5, async (entry): Promise<QuoteApiResultItem> => {
    const fetchedAt = new Date().toISOString();
    const currency = entry.market === "US" ? "USD" : "INR";

    let price: number | null = null;
    if (entry.market === "IN") {
      const preferBse = (entry.exchangeHint || "").toUpperCase() === "BO" || (entry.exchangeHint || "").toUpperCase() === "BSE";
      const suffixes = preferBse ? [".BO", ".NS"] : [".NS", ".BO"];
      for (const suffix of suffixes) {
        price = await fetchYahooChartPriceDirect(`${entry.baseTicker}${suffix}`);
        if (price !== null) break;
      }
    } else {
      price = await fetchYahooChartPriceDirect(entry.baseTicker);
    }

    if (price !== null) {
      return {
        symbol: entry.baseTicker,
        market: entry.market,
        currency,
        price,
        sector: null,
        source: "yahoo_direct",
        fetched_at: fetchedAt,
        cached: false,
      };
    }

    return {
      symbol: entry.baseTicker,
      market: entry.market,
      currency,
      price: null,
      sector: null,
      source: null,
      fetched_at: fetchedAt,
      cached: false,
      error: `No live price resolved for ${entry.baseTicker} (${entry.market})`,
    };
  });

  let usdInr: QuoteApiResultItem | null = null;
  if (needsUsdInr) {
    const fxPrice = await fetchYahooChartPriceDirect("USDINR=X");
    const fetchedAt = new Date().toISOString();
    usdInr = {
      symbol: "USD/INR",
      market: "FX",
      currency: "INR",
      price: fxPrice,
      source: fxPrice !== null ? "yahoo_direct" : null,
      fetched_at: fetchedAt,
      cached: false,
      error: fxPrice !== null ? undefined : "Could not resolve USD/INR FX rate",
    };
  }

  return {
    quotes,
    usd_inr: usdInr,
    cache_ttl_seconds: 0,
    server_time: new Date().toISOString(),
    via: "direct",
  };
}

async function isBackendQuicklyReachable(timeoutMs = 1500): Promise<boolean> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(resolveApiUrl("/api/health"), {
      method: "GET",
      signal: controller.signal,
    });
    return res.ok;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchStrategyQuotesFromApi(
  items: Array<{ ticker: string; market: "IN" | "US"; exchange_hint?: string }>,
  force = false
): Promise<QuoteApiResponse> {
  const backendUp = await isBackendQuicklyReachable(1500);
  if (backendUp) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 45_000);
      try {
        const res = await fetch(resolveApiUrl("/api/strategy-ledger/quotes"), {
          method: "POST",
          signal: controller.signal,
          headers: getSyncHeaders({ "Content-Type": "application/json" }),
          body: JSON.stringify({ items, force }),
        });
        if (res.ok) {
          const data = (await res.json()) as QuoteApiResponse;
          return { ...data, via: "backend" };
        }
      } finally {
        clearTimeout(timer);
      }
    } catch {
      // Fall through to direct device quote fetch
    }
  }

  // Laptop backend unreachable (e.g., away from home on mobile data): fetch directly from device
  return fetchStrategyQuotesDirect(items);
}
