import { GLOBAL_ASSET_CATALOG } from '../../src/data/globalAssetsCatalog';
import type { MarketQuoteSummary } from '../../src/shared/contracts/marketApi';
import { summaryQuoteCache } from '../cache';
import { resolveOnvistaBondLiveData } from '../providers/onvista';
import { fetchTradingViewSovereignBonds } from '../providers/tradingviewBonds';
import { extractBars, fetchYahooChart } from '../providers/yahoo';

export async function fetchLiveSummaryQuote(
  ticker: string,
  forceFresh = false
): Promise<MarketQuoteSummary | null> {
  const upper = ticker.toUpperCase();
  const cached = !forceFresh ? summaryQuoteCache.getFresh(upper) : undefined;
  if (cached) {
    return cached;
  }

  if (upper.startsWith('TVC:')) {
    const tvList = await fetchTradingViewSovereignBonds(
      [upper],
      'Mercado Soberano',
      new Date().toISOString()
    );
    const item = tvList[0];
    if (item && item.price) {
      const summary: MarketQuoteSummary = {
        source: 'live',
        ticker: upper,
        currency: item.currency,
        exchange: item.exchange,
        quoteUnit: 'PCT',
        price: item.price,
        previousClose: item.previousClose ?? item.price,
        change: item.change ?? 0,
        changePercent: item.changePercent ?? 0,
        dayHigh: item.dayHigh ?? item.price,
        dayLow: item.dayLow ?? item.price,
        week52High: item.week52High ?? item.price,
        week52Low: item.week52Low ?? item.price,
        volume: 0,
        fundamentals: {
          currentYieldPct: item.currentYieldPct ?? null,
          yieldToMaturityPct: item.yieldToMaturityPct ?? null,
          dividendYield: item.currentYieldPct ?? item.yieldToMaturityPct ?? null,
          macroLabel: [
            item.currentYieldPct !== undefined && item.currentYieldPct !== null
              ? `Rend. actual ${item.currentYieldPct.toFixed(2).replace('.', ',')}%`
              : null,
            'Cotiz. % s/ nominal',
          ]
            .filter(Boolean)
            .join(' · '),
        },
      };
      summaryQuoteCache.set(upper, summary, 15_000);
      return summary;
    }
  }

  if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(upper)) {
    const bondLive = await resolveOnvistaBondLiveData(upper);
    if (bondLive) {
      summaryQuoteCache.set(upper, bondLive.summary, 15_000);
      return bondLive.summary;
    }
  }

  const result = await fetchYahooChart(upper, '5d', '1d');
  if (!result || !result.meta) return null;
  const meta = result.meta;
  const bars = extractBars(result, false);
  const last = bars[bars.length - 1];
  const prev = bars.length >= 2 ? bars[bars.length - 2] : last;

  const price = meta.regularMarketPrice ?? last?.close;
  const prevClose =
    meta.regularMarketPreviousClose ??
    meta.previousClose ??
    (bars.length >= 2 ? prev?.close : meta.chartPreviousClose) ??
    last?.open ??
    price;
  if (!price || !prevClose) return null;

  const decimals = price < 5 ? 4 : 2;
  const change = Number((price - prevClose).toFixed(decimals));
  const changePercent = Number((((price - prevClose) / prevClose) * 100).toFixed(2));

  const catalogMatch = GLOBAL_ASSET_CATALOG.find((a) => a.ticker.toUpperCase() === upper);

  const summary: MarketQuoteSummary = {
    source: 'live',
    ticker: upper,
    currency: catalogMatch?.currency === '%' ? '%' : meta.currency || 'USD',
    exchange: meta.exchangeName || 'Global',
    price,
    previousClose: prevClose,
    change,
    changePercent,
    dayHigh: meta.regularMarketDayHigh ?? last?.high ?? price,
    dayLow: meta.regularMarketDayLow ?? last?.low ?? price,
    week52High: meta.fiftyTwoWeekHigh ?? price,
    week52Low: meta.fiftyTwoWeekLow ?? price,
    volume: meta.regularMarketVolume ?? last?.volume ?? 0,
  };

  summaryQuoteCache.set(upper, summary, 15_000);
  return summary;
}
