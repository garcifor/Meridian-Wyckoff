import { generateDeterministicHistory } from '../../src/data/globalAssetsCatalog';
import type { CandleInterval, OHLCVBar } from '../../src/types/market';
import type { AssetDiscoverCandidate } from '../../src/utils/brokerCatalog';
import {
  aggregateDailyBars,
  deriveIntradayBarsFromDailyHistory,
  reanchorHistoryToLivePrice,
} from '../../src/utils/realtimeSeries';
import { tvcBenchmarkHistoryCache } from '../cache';
import { BROWSER_UA } from '../httpClient';
import { resolveOnvistaBondLiveData } from './onvista';
import { extractBars, fetchYahooChart } from './yahoo';

export const TVC_BOND_DISPLAY_META: Record<
  string,
  { name: string; country: string; currency: string; isin: string; sector: string }
> = {
  'TVC:ES02': { name: 'Bono Soberano España 2 Años', country: 'España', currency: 'EUR', isin: 'ES0000012L60', sector: 'Bono Soberano España' },
  'TVC:ES05': { name: 'Bono Soberano España 5 Años', country: 'España', currency: 'EUR', isin: 'ES0000012N76', sector: 'Bono Soberano España' },
  'TVC:ES10': { name: 'Bono Soberano España 10 Años', country: 'España', currency: 'EUR', isin: 'ES00000128E2', sector: 'Bono Soberano España' },
  'TVC:ES30': { name: 'Bono Soberano España 30 Años', country: 'España', currency: 'EUR', isin: 'ES0000012H58', sector: 'Bono Soberano España' },
  'TVC:DE02': { name: 'Schatz Alemania 2 Años', country: 'Alemania', currency: 'EUR', isin: 'DE000BU22064', sector: 'Bono Soberano Alemania' },
  'TVC:DE05': { name: 'Bobl Alemania 5 Años', country: 'Alemania', currency: 'EUR', isin: 'DE000BU25026', sector: 'Bono Soberano Alemania' },
  'TVC:DE10': { name: 'Bund Alemán 10 Años', country: 'Alemania', currency: 'EUR', isin: 'DE0001102572', sector: 'Bono Soberano Alemania' },
  'TVC:DE30': { name: 'Buxl Alemania 30 Años', country: 'Alemania', currency: 'EUR', isin: 'DE0001102598', sector: 'Bono Soberano Alemania' },
  'TVC:FR02': { name: 'OAT Francia 2 Años', country: 'Francia', currency: 'EUR', isin: 'FR0014007L00', sector: 'Bono Soberano Francia' },
  'TVC:FR10': { name: 'OAT Francia 10 Años', country: 'Francia', currency: 'EUR', isin: 'FR0010070060', sector: 'Bono Soberano Francia' },
  'TVC:IT02': { name: 'BTP Italia 2 Años', country: 'Italia', currency: 'EUR', isin: 'IT0005580045', sector: 'Bono Soberano Italia' },
  'TVC:IT10': { name: 'BTP Italia 10 Años', country: 'Italia', currency: 'EUR', isin: 'IT0005729931', sector: 'Bono Soberano Italia' },
  'TVC:US02': { name: 'US Treasury 2 Year Note', country: 'Estados Unidos', currency: 'USD', isin: 'US91282CJV46', sector: 'Bono Soberano EE. UU.' },
  'TVC:US05': { name: 'US Treasury 5 Year Note', country: 'Estados Unidos', currency: 'USD', isin: 'US91282CJW29', sector: 'Bono Soberano EE. UU.' },
  'TVC:US10': { name: 'US Treasury 10 Year Note', country: 'Estados Unidos', currency: 'USD', isin: 'US912828YV68', sector: 'Bono Soberano EE. UU.' },
  'TVC:US30': { name: 'US Treasury 30 Year Bond', country: 'Estados Unidos', currency: 'USD', isin: 'US912810TX63', sector: 'Bono Soberano EE. UU.' },
  'TVC:GB02': { name: 'UK Gilt 2 Años', country: 'Reino Unido', currency: 'GBP', isin: 'GB00BN65R198', sector: 'Bono Soberano Reino Unido' },
  'TVC:GB10': { name: 'UK Gilt 10 Años', country: 'Reino Unido', currency: 'GBP', isin: 'GB00BM8Z2S21', sector: 'Bono Soberano Reino Unido' },
};

const TVC_HISTORY_BENCHMARK_ISIN: Record<string, string> = {
  'TVC:ES02': 'ES0000012L60',
  'TVC:ES05': 'ES00000128E2',
  'TVC:ES10': 'ES00000128E2',
  'TVC:ES30': 'ES0000012H58',
  'TVC:DE02': 'DE0001102572',
  'TVC:DE05': 'DE0001102572',
  'TVC:DE10': 'DE0001102572',
  'TVC:DE30': 'DE0001102572',
  'TVC:FR02': 'FR0010070060',
  'TVC:FR10': 'FR0010070060',
  'TVC:IT02': 'IT0005729931',
  'TVC:IT10': 'IT0005729931',
  'TVC:GB02': 'GB00BM8Z2S21',
  'TVC:GB10': 'GB00BM8Z2S21',
};

export async function fetchTradingViewSovereignBonds(
  tvcTickers: string[],
  providerHint: string,
  fetchedAt: string
): Promise<AssetDiscoverCandidate[]> {
  if (tvcTickers.length === 0) return [];
  try {
    const yieldCompanionTickers = tvcTickers.map((t) =>
      t.toUpperCase().endsWith('Y') ? t.toUpperCase() : `${t.toUpperCase()}Y`
    );
    const requestSymbols = Array.from(
      new Set([...tvcTickers.map((t) => t.toUpperCase()), ...yieldCompanionTickers])
    );

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    let resp: Response;
    try {
      resp = await fetch('https://scanner.tradingview.com/global/scan', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'User-Agent': BROWSER_UA,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          symbols: { tickers: requestSymbols },
          columns: [
            'name',
            'description',
            'close',
            'change',
            'change_abs',
            'high',
            'low',
            'currency',
            'exchange',
          ],
        }),
      });
    } finally {
      clearTimeout(timer);
    }
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      data?: Array<{ s?: string; d?: Array<string | number | null> }>;
    };
    const requestedSet = new Set(tvcTickers.map((t) => t.toUpperCase()));
    const yieldMap = new Map<string, number>();
    for (const row of json.data || []) {
      const sym = (row.s || '').toUpperCase();
      const close =
        typeof row.d?.[2] === 'number' && Number.isFinite(row.d[2]) ? row.d[2] : null;
      if (sym && !requestedSet.has(sym) && sym.endsWith('Y') && close !== null) {
        yieldMap.set(sym, Number(close.toFixed(2)));
      }
    }

    const out: AssetDiscoverCandidate[] = [];
    for (const row of json.data || []) {
      const symbol = (row.s || '').toUpperCase();
      if (!requestedSet.has(symbol)) continue;
      const d = row.d || [];
      const close =
        typeof d[2] === 'number' && Number.isFinite(d[2]) && d[2] > 0 ? d[2] : null;
      if (!symbol || close === null) continue;
      const meta = TVC_BOND_DISPLAY_META[symbol];
      const changePct =
        typeof d[3] === 'number' && Number.isFinite(d[3]) ? Number(d[3].toFixed(2)) : 0;
      const changeAbs =
        typeof d[4] === 'number' && Number.isFinite(d[4]) ? Number(d[4].toFixed(3)) : 0;
      const high = typeof d[5] === 'number' && d[5] > 0 ? Number(d[5].toFixed(3)) : close;
      const low = typeof d[6] === 'number' && d[6] > 0 ? Number(d[6].toFixed(3)) : close;
      const prevClose = Number((close - changeAbs).toFixed(3));
      const country = meta?.country || 'Global';
      const currency = meta?.currency || (typeof d[7] === 'string' && d[7] ? d[7] : 'EUR');
      const liveYield = yieldMap.get(`${symbol}Y`) ?? null;
      out.push({
        ticker: symbol,
        isin: meta?.isin || '',
        name: meta?.name || String(d[1] || d[0] || symbol),
        exchange: country === 'Estados Unidos' ? 'US Treasuries' : 'Mercado Soberano',
        country,
        region: country === 'Estados Unidos' ? 'Norteamérica' : 'Europa',
        currency,
        sector: meta?.sector || 'Bono Soberano',
        assetClass: 'Bono',
        providerHint,
        quoteUnit: 'PCT',
        currentYieldPct: liveYield,
        yieldToMaturityPct: liveYield,
        price: Number(close.toFixed(3)),
        previousClose: prevClose > 0 ? prevClose : Number(close.toFixed(3)),
        change: changeAbs,
        changePercent: changePct,
        dayHigh: high,
        dayLow: low,
        week52High: high,
        week52Low: low,
        volume: 0,
        source: 'live',
        fetchedAt,
      });
    }
    return out;
  } catch {
    return [];
  }
}

export async function resolveTvcSovereignBondHistory(
  ticker: string,
  live: {
    livePrice: number;
    previousClose?: number;
    dayHigh?: number;
    dayLow?: number;
    marketDate?: string;
  },
  range = '5y'
): Promise<OHLCVBar[]> {
  const upper = ticker.trim().toUpperCase();
  const historyRange = range === '10y' || range === 'max' ? 'Y10' : 'Y5';
  const cacheKey = `${upper}:${historyRange}`;
  let refBars: OHLCVBar[] | undefined;

  const cached = tvcBenchmarkHistoryCache.getFresh(cacheKey);
  if (cached && cached.length >= 20) {
    refBars = cached;
  }

  if (!refBars) {
    if (upper.startsWith('TVC:US')) {
      const yahooSym = upper === 'TVC:US30' ? 'TLT' : 'ZN=F';
      const yahooRange = historyRange === 'Y10' ? '10y' : '5y';
      const chart = await fetchYahooChart(yahooSym, yahooRange, '1d');
      const extracted = extractBars(chart ?? undefined, false);
      if (extracted.length >= 20) refBars = extracted;
    } else {
      const benchmarkIsin = TVC_HISTORY_BENCHMARK_ISIN[upper] || TVC_BOND_DISPLAY_META[upper]?.isin;
      if (benchmarkIsin) {
        const liveBench = await resolveOnvistaBondLiveData(benchmarkIsin, historyRange);
        if (liveBench && liveBench.history.length >= 60) {
          refBars = liveBench.history;
        } else if (liveBench && liveBench.history.length >= 20 && !upper.startsWith('TVC:IT')) {
          refBars = liveBench.history;
        }
      }
      if (!refBars) {
        const fallbackBench = await resolveOnvistaBondLiveData('ES00000128E2', historyRange);
        if (fallbackBench && fallbackBench.history.length >= 20) {
          refBars = fallbackBench.history;
        } else {
          const chart = await fetchYahooChart(
            'EUNH.DE',
            historyRange === 'Y10' ? '10y' : '5y',
            '1d'
          );
          const extracted = extractBars(chart ?? undefined, false);
          if (extracted.length >= 20) refBars = extracted;
        }
      }
    }

    if (refBars && refBars.length >= 20) {
      tvcBenchmarkHistoryCache.set(cacheKey, refBars, 5 * 60_000);
    }
  }

  const baseBars =
    refBars && refBars.length >= 5
      ? refBars
      : generateDeterministicHistory(upper, live.livePrice, 0.0045, 0.01, 0);

  return reanchorHistoryToLivePrice(baseBars, live);
}

export function buildBondCandlesForRequest(
  dailyBars: OHLCVBar[],
  opts: {
    interval: string;
    range: string;
    isSubDaily: boolean;
    hasCustomDates: boolean;
    reqStartDate: string;
    reqEndDate: string;
  }
): OHLCVBar[] {
  let scoped = dailyBars;
  if (opts.hasCustomDates) {
    const filtered = dailyBars.filter((b) => {
      const d = b.time.slice(0, 10);
      return d >= opts.reqStartDate && d <= opts.reqEndDate;
    });
    if (filtered.length > 0) scoped = filtered;
  }

  if (opts.isSubDaily) {
    return deriveIntradayBarsFromDailyHistory(
      scoped,
      opts.interval as CandleInterval,
      opts.hasCustomDates ? '1y' : opts.range
    );
  }

  if (['1wk', '1mo', '3mo', '1y'].includes(opts.interval)) {
    return aggregateDailyBars(scoped, opts.interval as '1wk' | '1mo' | '3mo' | '1y');
  }

  return scoped;
}
