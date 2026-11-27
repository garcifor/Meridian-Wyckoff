import type { AssetProfile, FundamentalMetrics, OHLCVBar, QuarterlyFinancial } from '../../src/types/market';
import type { BrokerScreenerQuerySpec, YahooScreenerQuoteRaw } from '../../src/utils/brokerCatalog';
import {
  deriveAnalystRatingFromMetrics,
  mapYahooRecommendation,
  resolvePegRatio,
} from '../../src/utils/fundamentals';
import { fundamentalsCache } from '../cache';
import { BROWSER_UA, fetchWithTimeout, formatUnixInOffset, roundOpt } from '../httpClient';

let yahooSessionCache: { cookie: string; crumb: string; expiresAt: number } | null = null;

export async function getYahooSession(
  forceRefresh = false
): Promise<{ cookie: string; crumb: string } | null> {
  if (!forceRefresh && yahooSessionCache && yahooSessionCache.expiresAt > Date.now()) {
    return { cookie: yahooSessionCache.cookie, crumb: yahooSessionCache.crumb };
  }

  try {
    const fcController = new AbortController();
    const fcTimer = setTimeout(() => fcController.abort(), 3500);
    let fcRes: Response;
    try {
      fcRes = await fetch('https://fc.yahoo.com', {
        signal: fcController.signal,
        redirect: 'manual',
        headers: { 'User-Agent': BROWSER_UA, Accept: '*/*' },
      });
    } finally {
      clearTimeout(fcTimer);
    }

    const setCookies =
      typeof fcRes.headers.getSetCookie === 'function'
        ? fcRes.headers.getSetCookie()
        : fcRes.headers.get('set-cookie')
        ? [fcRes.headers.get('set-cookie')!]
        : [];
    const cookie = setCookies.map((c) => c.split(';')[0]).filter(Boolean).join('; ');
    if (!cookie) return null;

    const crumbRes = await fetchWithTimeout(
      'https://query1.finance.yahoo.com/v1/test/getcrumb',
      3500,
      { Cookie: cookie, Accept: 'text/plain,*/*' }
    );
    if (!crumbRes.ok) return null;
    const crumb = (await crumbRes.text()).trim();
    if (!crumb || crumb.startsWith('<')) return null;

    yahooSessionCache = {
      cookie,
      crumb,
      expiresAt: Date.now() + 20 * 60_000,
    };
    return { cookie, crumb };
  } catch {
    return null;
  }
}

interface YahooRawVal {
  raw?: number;
  fmt?: string;
}

interface YahooQuoteSummaryResponse {
  quoteSummary?: {
    result?: Array<{
      financialData?: {
        currentPrice?: YahooRawVal;
        targetHighPrice?: YahooRawVal;
        targetLowPrice?: YahooRawVal;
        targetMeanPrice?: YahooRawVal;
        recommendationMean?: YahooRawVal;
        recommendationKey?: string;
        numberOfAnalystOpinions?: YahooRawVal;
        debtToEquity?: YahooRawVal;
        currentRatio?: YahooRawVal;
        returnOnAssets?: YahooRawVal;
        returnOnEquity?: YahooRawVal;
        freeCashflow?: YahooRawVal;
        earningsGrowth?: YahooRawVal;
        revenueGrowth?: YahooRawVal;
        operatingMargins?: YahooRawVal;
        profitMargins?: YahooRawVal;
      };
      summaryDetail?: {
        marketCap?: YahooRawVal;
        trailingPE?: YahooRawVal;
        forwardPE?: YahooRawVal;
        priceToSalesTrailing12Months?: YahooRawVal;
        dividendRate?: YahooRawVal;
        dividendYield?: YahooRawVal;
        yield?: YahooRawVal;
        trailingAnnualDividendRate?: YahooRawVal;
        trailingAnnualDividendYield?: YahooRawVal;
        payoutRatio?: YahooRawVal;
      };
      defaultKeyStatistics?: {
        pegRatio?: YahooRawVal;
        priceToBook?: YahooRawVal;
        enterpriseToEbitda?: YahooRawVal;
        trailingEps?: YahooRawVal;
      };
      recommendationTrend?: {
        trend?: Array<{
          period?: string;
          strongBuy?: number;
          buy?: number;
          hold?: number;
          sell?: number;
          strongSell?: number;
        }>;
      };
      incomeStatementHistoryQuarterly?: {
        incomeStatementHistory?: Array<{
          endDate?: YahooRawVal;
          totalRevenue?: YahooRawVal;
          netIncome?: YahooRawVal;
        }>;
      };
    }>;
  };
}

export async function fetchYahooFundamentals(
  ticker: string,
  livePrice: number,
  catalogAsset?: AssetProfile
): Promise<Partial<FundamentalMetrics> | null> {
  const upper = ticker.toUpperCase();
  const cached = fundamentalsCache.getEntry(upper);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let session = await getYahooSession(false);
  if (!session) return null;

  const modules =
    'financialData,summaryDetail,defaultKeyStatistics,recommendationTrend,incomeStatementHistoryQuarterly';

  const requestSummary = async (s: { cookie: string; crumb: string }) => {
    const url = `https://query1.finance.yahoo.com/v10/finance/quoteSummary/${encodeURIComponent(
      upper
    )}?modules=${modules}&crumb=${encodeURIComponent(s.crumb)}`;
    return fetchWithTimeout(url, 3800, { Cookie: s.cookie });
  };

  try {
    let resp = await requestSummary(session);
    if (resp.status === 401 || resp.status === 403) {
      session = await getYahooSession(true);
      if (!session) return null;
      resp = await requestSummary(session);
    }
    if (!resp.ok) {
      fundamentalsCache.set(upper, null, 60_000);
      return null;
    }

    const json = (await resp.json()) as YahooQuoteSummaryResponse;
    const res = json.quoteSummary?.result?.[0];
    if (!res) {
      fundamentalsCache.set(upper, null, 60_000);
      return null;
    }

    const fin = res.financialData;
    const sum = res.summaryDetail;
    const stats = res.defaultKeyStatistics;
    const trend0 = res.recommendationTrend?.trend?.[0];

    const isNonEquity =
      catalogAsset?.assetClass === 'Divisa' ||
      catalogAsset?.assetClass === 'Materia Prima' ||
      catalogAsset?.assetClass === 'Cripto' ||
      catalogAsset?.assetClass === 'Bono';

    const consensusBreakdown = trend0
      ? {
          strongBuy: trend0.strongBuy ?? 0,
          buy: trend0.buy ?? 0,
          hold: trend0.hold ?? 0,
          sell: trend0.sell ?? 0,
          strongSell: trend0.strongSell ?? 0,
        }
      : null;

    const totalVotes = consensusBreakdown
      ? consensusBreakdown.strongBuy +
        consensusBreakdown.buy +
        consensusBreakdown.hold +
        consensusBreakdown.sell +
        consensusBreakdown.strongSell
      : 0;

    const computedTrendMean =
      totalVotes > 0 && consensusBreakdown
        ? (consensusBreakdown.strongBuy * 1 +
            consensusBreakdown.buy * 2 +
            consensusBreakdown.hold * 3 +
            consensusBreakdown.sell * 4 +
            consensusBreakdown.strongSell * 5) /
          totalVotes
        : null;

    const recMean = fin?.recommendationMean?.raw ?? computedTrendMean;
    const targetPrice = roundOpt(fin?.targetMeanPrice?.raw, livePrice < 5 ? 3 : 2);
    const peRatio = roundOpt(sum?.trailingPE?.raw, 1);
    const revenueGrowthYoY =
      fin?.revenueGrowth?.raw !== undefined ? roundOpt(fin.revenueGrowth.raw * 100, 1) : null;

    const analystRating =
      fin?.recommendationKey || recMean !== null
        ? mapYahooRecommendation(fin?.recommendationKey, recMean)
        : deriveAnalystRatingFromMetrics({
            price: livePrice,
            targetPrice,
            peRatio,
            revenueGrowthYoY,
            assetClass: catalogAsset?.assetClass,
          });

    const dividendRate = roundOpt(
      sum?.dividendRate?.raw ?? sum?.trailingAnnualDividendRate?.raw,
      4
    );

    const rawDivYield =
      sum?.yield?.raw ?? sum?.dividendYield?.raw ?? sum?.trailingAnnualDividendYield?.raw;
    const isBondAsset = catalogAsset?.assetClass === 'Bono';
    const dividendYield = isBondAsset
      ? rawDivYield !== undefined
        ? roundOpt(rawDivYield * 100, 2)
        : catalogAsset?.fundamentals.currentYieldPct ??
          catalogAsset?.fundamentals.dividendYield ??
          null
      : isNonEquity
      ? null
      : rawDivYield !== undefined
      ? roundOpt(rawDivYield * 100, 2)
      : dividendRate !== null && livePrice > 0
      ? roundOpt((dividendRate / livePrice) * 100, 2)
      : 0;

    const payoutRatio = isNonEquity
      ? null
      : sum?.payoutRatio?.raw !== undefined
      ? roundOpt(sum.payoutRatio.raw * 100, 1)
      : 0;

    const quarterlyRaw = res.incomeStatementHistoryQuarterly?.incomeStatementHistory || [];
    const quarterlyFinancials: QuarterlyFinancial[] = quarterlyRaw
      .slice(0, 4)
      .reverse()
      .map((q) => {
        const fmt = q.endDate?.fmt || '';
        const [yr, mo] = fmt.split('-');
        const quarterNum = mo ? Math.ceil(Number(mo) / 3) : 1;
        const periodLabel = yr ? `${quarterNum}T ${yr.slice(2)}` : 'Trim.';
        return {
          period: periodLabel,
          revenue: Number(((q.totalRevenue?.raw ?? 0) / 1e9).toFixed(2)),
          netIncome: Number(((q.netIncome?.raw ?? 0) / 1e9).toFixed(2)),
        };
      })
      .filter((q) => q.revenue > 0 || q.netIncome !== 0);

    const rawEpsGrowth =
      fin?.earningsGrowth?.raw !== undefined ? roundOpt(fin.earningsGrowth.raw * 100, 1) : null;
    const rawPeg = roundOpt(stats?.pegRatio?.raw, 2);
    const derivedPeg = resolvePegRatio({
      pegRatio: rawPeg,
      peRatio,
      epsGrowthYoY: rawEpsGrowth,
    });

    const partial: Partial<FundamentalMetrics> = {
      marketCap: sum?.marketCap?.raw ?? catalogAsset?.fundamentals.marketCap ?? null,
      peRatio,
      forwardPe: roundOpt(sum?.forwardPE?.raw, 1),
      pegRatio: derivedPeg,
      pbRatio: roundOpt(stats?.priceToBook?.raw, 2),
      psRatio: roundOpt(sum?.priceToSalesTrailing12Months?.raw, 2),
      evToEbitda: roundOpt(stats?.enterpriseToEbitda?.raw, 1),
      roe:
        fin?.returnOnEquity?.raw !== undefined
          ? roundOpt(fin.returnOnEquity.raw * 100, 1)
          : null,
      roa:
        fin?.returnOnAssets?.raw !== undefined
          ? roundOpt(fin.returnOnAssets.raw * 100, 1)
          : null,
      operatingMargin:
        fin?.operatingMargins?.raw !== undefined
          ? roundOpt(fin.operatingMargins.raw * 100, 1)
          : null,
      netMargin:
        fin?.profitMargins?.raw !== undefined ? roundOpt(fin.profitMargins.raw * 100, 1) : null,
      revenueGrowthYoY,
      epsGrowthYoY: rawEpsGrowth,
      debtToEquity:
        fin?.debtToEquity?.raw !== undefined ? roundOpt(fin.debtToEquity.raw / 100, 2) : null,
      currentRatio: roundOpt(fin?.currentRatio?.raw, 2),
      freeCashFlow: fin?.freeCashflow?.raw ?? null,
      dividendYield,
      ...(isBondAsset && dividendYield !== null ? { currentYieldPct: dividendYield } : {}),
      dividendRate,
      payoutRatio,
      eps: roundOpt(stats?.trailingEps?.raw, 2),
      targetPrice,
      targetHigh: roundOpt(fin?.targetHighPrice?.raw, livePrice < 5 ? 3 : 2),
      targetLow: roundOpt(fin?.targetLowPrice?.raw, livePrice < 5 ? 3 : 2),
      analystCount: fin?.numberOfAnalystOpinions?.raw ?? (totalVotes > 0 ? totalVotes : null),
      recommendationMean: roundOpt(recMean, 2),
      consensusBreakdown: totalVotes > 0 ? consensusBreakdown : null,
      analystRating,
      ...(quarterlyFinancials.length > 0 ? { quarterlyFinancials } : {}),
    };

    fundamentalsCache.set(upper, partial, 5 * 60_000);
    return partial;
  } catch {
    return null;
  }
}

export interface YahooChartResult {
  meta?: {
    regularMarketPrice?: number;
    chartPreviousClose?: number;
    previousClose?: number;
    regularMarketPreviousClose?: number;
    regularMarketDayHigh?: number;
    regularMarketDayLow?: number;
    regularMarketVolume?: number;
    regularMarketTime?: number;
    fiftyTwoWeekHigh?: number;
    fiftyTwoWeekLow?: number;
    currency?: string;
    exchangeName?: string;
    exchangeTimezoneName?: string;
    gmtoffset?: number;
  };
  timestamp?: number[];
  indicators?: {
    quote?: Array<{
      open?: (number | null)[];
      high?: (number | null)[];
      low?: (number | null)[];
      close?: (number | null)[];
      volume?: (number | null)[];
    }>;
  };
}

export function extractBars(result: YahooChartResult | undefined, withTime: boolean): OHLCVBar[] {
  const timestamps = result?.timestamp || [];
  const quote = result?.indicators?.quote?.[0];
  const offset = result?.meta?.gmtoffset ?? 0;
  const bars: OHLCVBar[] = [];

  if (!quote || timestamps.length === 0) return bars;

  for (let i = 0; i < timestamps.length; i++) {
    const c = quote.close?.[i];
    const o = quote.open?.[i];
    const h = quote.high?.[i];
    const l = quote.low?.[i];
    const v = quote.volume?.[i];
    if (
      c !== null &&
      c !== undefined &&
      o !== null &&
      o !== undefined &&
      h !== null &&
      h !== undefined &&
      l !== null &&
      l !== undefined
    ) {
      bars.push({
        time: formatUnixInOffset(timestamps[i], offset, withTime),
        open: Number(o.toFixed(4)),
        high: Number(h.toFixed(4)),
        low: Number(l.toFixed(4)),
        close: Number(c.toFixed(4)),
        volume: v ?? 0,
      });
    }
  }
  return bars;
}

export async function fetchYahooChart(
  ticker: string,
  range: string,
  interval: string,
  periodBounds?: { period1: number; period2: number }
): Promise<YahooChartResult | null> {
  const query = periodBounds
    ? `period1=${periodBounds.period1}&period2=${periodBounds.period2}&interval=${encodeURIComponent(interval)}`
    : `range=${encodeURIComponent(range)}&interval=${encodeURIComponent(interval)}`;
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    ticker
  )}?${query}`;
  const upstream = await fetchWithTimeout(url, 4500);
  if (!upstream.ok) return null;
  const json = (await upstream.json()) as { chart?: { result?: YahooChartResult[] } };
  return json.chart?.result?.[0] ?? null;
}

export async function fetchYahooScreenerBatch(
  spec: BrokerScreenerQuerySpec,
  page = 0
): Promise<{ quotes: YahooScreenerQuoteRaw[]; total: number }> {
  let session = await getYahooSession(false);
  if (!session) return { quotes: [], total: 0 };

  const offset = Math.max(0, page) * spec.size;
  const postReq = async (s: { cookie: string; crumb: string }) => {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5500);
    try {
      return await fetch(
        `https://query1.finance.yahoo.com/v1/finance/screener?crumb=${encodeURIComponent(s.crumb)}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'User-Agent': BROWSER_UA,
            Accept: 'application/json',
            'Content-Type': 'application/json',
            Cookie: s.cookie,
          },
          body: JSON.stringify({
            size: spec.size,
            offset,
            sortField: spec.sortField,
            sortType: spec.sortType,
            quoteType: spec.quoteType,
            query: spec.query,
          }),
        }
      );
    } finally {
      clearTimeout(timer);
    }
  };

  try {
    let resp = await postReq(session);
    if (resp.status === 401 || resp.status === 403) {
      session = await getYahooSession(true);
      if (!session) return { quotes: [], total: 0 };
      resp = await postReq(session);
    }
    if (!resp.ok) return { quotes: [], total: 0 };
    const json = (await resp.json()) as {
      finance?: {
        result?: Array<{
          total?: number;
          quotes?: YahooScreenerQuoteRaw[];
        }>;
      };
    };
    const block = json.finance?.result?.[0];
    return {
      quotes: block?.quotes || [],
      total: typeof block?.total === 'number' ? block.total : 0,
    };
  } catch {
    return { quotes: [], total: 0 };
  }
}

export async function fetchLiveBatchQuotes(
  tickers: string[]
): Promise<Map<string, YahooScreenerQuoteRaw>> {
  const out = new Map<string, YahooScreenerQuoteRaw>();
  const unique = Array.from(new Set(tickers.map((t) => t.trim().toUpperCase()).filter(Boolean)));
  if (unique.length === 0) return out;

  let session = await getYahooSession(false);
  if (!session) return out;

  const batchSize = 50;
  for (let i = 0; i < unique.length; i += batchSize) {
    if (!session) break;
    const slice = unique.slice(i, i + batchSize);
    const reqQuote = async (s: { cookie: string; crumb: string }) => {
      const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
        slice.join(',')
      )}&crumb=${encodeURIComponent(s.crumb)}`;
      return fetchWithTimeout(url, 4500, { Cookie: s.cookie });
    };

    try {
      let resp = await reqQuote(session);
      if (resp.status === 401 || resp.status === 403) {
        session = await getYahooSession(true);
        if (!session) break;
        resp = await reqQuote(session);
      }
      if (!resp.ok) continue;
      const json = (await resp.json()) as {
        quoteResponse?: { result?: YahooScreenerQuoteRaw[] };
      };
      for (const item of json.quoteResponse?.result || []) {
        if (item.symbol) {
          out.set(item.symbol.toUpperCase(), item);
        }
      }
    } catch {
      // Continue with remaining slices
    }
  }

  return out;
}

export async function fetchYahooScreenerAllPages(
  spec: BrokerScreenerQuerySpec,
  maxPages = 10
): Promise<{ quotes: YahooScreenerQuoteRaw[]; total: number }> {
  const pageSpec: BrokerScreenerQuerySpec = {
    ...spec,
    size: Math.min(250, Math.max(spec.size, 250)),
  };
  const first = await fetchYahooScreenerBatch(pageSpec, 0);
  const total = first.total || first.quotes.length;
  const allQuotes = [...first.quotes];
  const totalPagesNeeded = Math.min(maxPages, Math.ceil(total / pageSpec.size));

  if (totalPagesNeeded > 1) {
    const remainingPages = Array.from({ length: totalPagesNeeded - 1 }, (_, i) => i + 1);
    const waveSize = 5;
    for (let i = 0; i < remainingPages.length; i += waveSize) {
      const wave = remainingPages.slice(i, i + waveSize);
      const waveResults = await Promise.all(
        wave.map((pg) => fetchYahooScreenerBatch(pageSpec, pg))
      );
      for (const r of waveResults) {
        allQuotes.push(...r.quotes);
      }
    }
  }

  return { quotes: allQuotes, total };
}
