import type { Express } from 'express';
import { GLOBAL_ASSET_CATALOG } from '../../src/data/globalAssetsCatalog';
import type {
  MarketFullQuoteResponse,
  MarketQuoteSummary,
  MarketQuotesBatchResponse,
} from '../../src/shared/contracts/marketApi';
import {
  buildSingleBarFromLiveQuote,
  deriveIntradayBarsFromDailyHistory,
  reconcileDailyHistoryWithLive,
  reconcileIntradayBarsWithLive,
} from '../../src/utils/realtimeSeries';
import { fullQuoteCache } from '../cache';
import { formatUnixInOffset } from '../httpClient';
import { resolveOnvistaBondLiveData } from '../providers/onvista';
import {
  fetchTradingViewSovereignBonds,
  resolveTvcSovereignBondHistory,
} from '../providers/tradingviewBonds';
import { extractBars, fetchYahooChart, fetchYahooFundamentals } from '../providers/yahoo';
import { fetchLiveSummaryQuote } from '../services/liveQuoteService';

export function registerQuoteRoutes(app: Express): void {
  // Batch lightweight live quotes for watchlist & portfolio synchronization
  app.get('/api/market/quotes', async (req, res) => {
    const raw = String(req.query.tickers || '');
    const forceFresh = req.query.fresh === '1';
    const tickers = raw
      .split(',')
      .map((t) => t.trim().toUpperCase())
      .filter(Boolean)
      .slice(0, 30);

    const quotes: Record<string, MarketQuoteSummary> = {};
    const batchSize = 5;
    for (let i = 0; i < tickers.length; i += batchSize) {
      const slice = tickers.slice(i, i + batchSize);
      await Promise.all(
        slice.map(async (ticker) => {
          try {
            const q = await fetchLiveSummaryQuote(ticker, forceFresh);
            if (q) quotes[ticker] = q;
          } catch {
            // Skip unavailable quote
          }
        })
      );
    }

    const payload: MarketQuotesBatchResponse = {
      quotes,
      fetchedAt: new Date().toISOString(),
    };
    res.json(payload);
  });

  // Fetch live 5-year OHLCV history + real intraday session bars + real Yahoo fundamentals
  app.get('/api/market/quote/:ticker', async (req, res) => {
    const ticker = String(req.params.ticker || '').trim().toUpperCase();
    const intradayRange = req.query.intradayRange === '5d' ? '5d' : '1d';
    const intradayInterval = intradayRange === '5d' ? '5m' : '1m';
    const forceFresh = req.query.fresh === '1';
    const cacheKey = `${ticker}:${intradayRange}`;

    const cached = !forceFresh ? fullQuoteCache.getFresh(cacheKey) : undefined;
    if (cached) {
      res.json(cached);
      return;
    }

    const catalogAsset = GLOBAL_ASSET_CATALOG.find(
      (a) => a.ticker.toUpperCase() === ticker
    );

    if (ticker.startsWith('TVC:')) {
      const tvList = await fetchTradingViewSovereignBonds(
        [ticker],
        'Mercado Soberano',
        new Date().toISOString()
      );
      const tv = tvList[0];
      if (tv && tv.price) {
        const todayIso = new Date().toISOString().slice(0, 10);
        const history = await resolveTvcSovereignBondHistory(
          ticker,
          {
            livePrice: tv.price,
            previousClose: tv.previousClose ?? tv.price,
            dayHigh: tv.dayHigh ?? tv.price,
            dayLow: tv.dayLow ?? tv.price,
            marketDate: todayIso,
          },
          '5y'
        );
        const last252 = history.slice(-252);
        const week52High =
          last252.length > 0
            ? Number(Math.max(...last252.map((b) => b.high)).toFixed(3))
            : tv.week52High ?? tv.price;
        const week52Low =
          last252.length > 0
            ? Number(Math.min(...last252.map((b) => b.low)).toFixed(3))
            : tv.week52Low ?? tv.price;
        const intradayHistory = deriveIntradayBarsFromDailyHistory(
          history,
          intradayRange === '5d' ? '5m' : '15m',
          intradayRange
        );
        const payload: MarketFullQuoteResponse = {
          source: 'live',
          ticker,
          currency: tv.currency,
          exchange: tv.exchange,
          exchangeTimezone: tv.country === 'Estados Unidos' ? 'America/New_York' : 'Europe/Berlin',
          marketTime: todayIso,
          fetchedAt: new Date().toISOString(),
          quoteUnit: 'PCT',
          price: tv.price,
          previousClose: tv.previousClose ?? tv.price,
          change: tv.change ?? 0,
          changePercent: tv.changePercent ?? 0,
          dayHigh: tv.dayHigh ?? tv.price,
          dayLow: tv.dayLow ?? tv.price,
          week52High,
          week52Low,
          volume: 0,
          fundamentals: {
            currentYieldPct: tv.currentYieldPct ?? null,
            yieldToMaturityPct: tv.yieldToMaturityPct ?? null,
            dividendYield: tv.currentYieldPct ?? tv.yieldToMaturityPct ?? null,
            macroLabel: [
              tv.currentYieldPct !== undefined && tv.currentYieldPct !== null
                ? `Rend. actual ${tv.currentYieldPct.toFixed(2).replace('.', ',')}%`
                : null,
              'Cotiz. % s/ nominal',
            ]
              .filter(Boolean)
              .join(' · '),
          },
          history,
          intradayHistory,
        };
        fullQuoteCache.set(cacheKey, payload, 8_000);
        res.json(payload);
        return;
      }
    }

    if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(ticker)) {
      const bondLive = await resolveOnvistaBondLiveData(ticker, 'Y5');
      if (bondLive) {
        const s = bondLive.summary;
        const intradayHistory = deriveIntradayBarsFromDailyHistory(
          bondLive.history,
          intradayRange === '5d' ? '5m' : '15m',
          intradayRange
        );
        const payload: MarketFullQuoteResponse = {
          source: 'live',
          ticker,
          currency: s.currency,
          exchange: s.exchange,
          exchangeTimezone: 'Europe/Berlin',
          marketTime: new Date().toISOString().slice(0, 10),
          fetchedAt: new Date().toISOString(),
          quoteUnit: s.quoteUnit ?? 'PCT',
          price: s.price,
          previousClose: s.previousClose,
          change: s.change,
          changePercent: s.changePercent,
          dayHigh: s.dayHigh,
          dayLow: s.dayLow,
          week52High: s.week52High,
          week52Low: s.week52Low,
          volume: s.volume,
          fundamentals: s.fundamentals ?? null,
          history: bondLive.history,
          intradayHistory,
        };
        fullQuoteCache.set(cacheKey, payload, 8_000);
        res.json(payload);
        return;
      }
    }

    try {
      const [dailyResult, intradayResult] = await Promise.all([
        fetchYahooChart(ticker, '5y', '1d'),
        fetchYahooChart(ticker, intradayRange, intradayInterval),
      ]);

      const rawHistory = extractBars(dailyResult ?? undefined, false);
      const rawIntradayHistory = extractBars(intradayResult ?? undefined, true);
      const dailyMeta = dailyResult?.meta;
      const intraMeta = intradayResult?.meta;
      const meta = intraMeta ?? dailyMeta;

      const hasValidMetaPrice =
        meta?.regularMarketPrice !== undefined &&
        Number.isFinite(meta.regularMarketPrice) &&
        meta.regularMarketPrice > 0;

      if (
        meta &&
        (rawHistory.length > 0 || rawIntradayHistory.length > 0 || hasValidMetaPrice)
      ) {
        const lastRaw = rawHistory[rawHistory.length - 1];
        const prevRaw = rawHistory.length >= 2 ? rawHistory[rawHistory.length - 2] : undefined;
        const lastIntraRaw = rawIntradayHistory[rawIntradayHistory.length - 1];
        const price = meta.regularMarketPrice ?? lastRaw?.close ?? lastIntraRaw?.close ?? 0;
        const prevClose =
          intraMeta?.previousClose ??
          intraMeta?.regularMarketPreviousClose ??
          dailyMeta?.regularMarketPreviousClose ??
          dailyMeta?.previousClose ??
          prevRaw?.close ??
          (rawHistory.length <= 1
            ? intraMeta?.chartPreviousClose ?? dailyMeta?.chartPreviousClose
            : undefined) ??
          lastRaw?.open ??
          price;

        const offset = meta.gmtoffset ?? 0;
        const marketTime = meta.regularMarketTime
          ? formatUnixInOffset(meta.regularMarketTime, offset, true)
          : lastIntraRaw?.time;

        const intradayHistory = reconcileIntradayBarsWithLive({
          intradayBars: rawIntradayHistory,
          livePrice: price,
          marketTime,
        });

        const baseDailyHistory =
          rawHistory.length > 0
            ? rawHistory
            : buildSingleBarFromLiveQuote({
                intradayBars: intradayHistory,
                livePrice: price,
                marketTime,
                dayHigh: meta.regularMarketDayHigh,
                dayLow: meta.regularMarketDayLow,
                volume: meta.regularMarketVolume,
              });

        const history = reconcileDailyHistoryWithLive({
          dailyBars: baseDailyHistory,
          intradayBars: intradayHistory,
          livePrice: price,
          marketTime,
          dayHigh: meta.regularMarketDayHigh,
          dayLow: meta.regularMarketDayLow,
          volume: meta.regularMarketVolume,
        });

        const last = history[history.length - 1] ?? lastRaw;
        const decimals = price < 5 ? 4 : 2;
        const change = Number((price - prevClose).toFixed(decimals));
        const changePercent =
          prevClose > 0 ? Number((((price - prevClose) / prevClose) * 100).toFixed(2)) : 0;

        const last252 = history.slice(-252);
        const computed52High = last252.length > 0 ? Math.max(...last252.map((b) => b.high)) : price;
        const computed52Low = last252.length > 0 ? Math.min(...last252.map((b) => b.low)) : price;

        const liveFundamentals = await fetchYahooFundamentals(ticker, price, catalogAsset);

        const payload: MarketFullQuoteResponse = {
          source: 'live',
          ticker,
          currency:
            catalogAsset?.currency === '%'
              ? '%'
              : meta.currency || catalogAsset?.currency || 'USD',
          exchange: meta.exchangeName || catalogAsset?.exchange || 'Global',
          exchangeTimezone: meta.exchangeTimezoneName || 'UTC',
          marketTime,
          fetchedAt: new Date().toISOString(),
          price,
          previousClose: prevClose,
          change,
          changePercent,
          dayHigh: meta.regularMarketDayHigh ?? last.high,
          dayLow: meta.regularMarketDayLow ?? last.low,
          week52High: meta.fiftyTwoWeekHigh ?? computed52High,
          week52Low: meta.fiftyTwoWeekLow ?? computed52Low,
          volume: meta.regularMarketVolume ?? last.volume,
          history,
          intradayHistory,
          fundamentals: liveFundamentals,
        };

        fullQuoteCache.set(cacheKey, payload, 3_000);
        res.json(payload);
        return;
      }
    } catch {
      // Fallback cleanly to catalog data
    }

    if (catalogAsset) {
      const payload: MarketFullQuoteResponse = {
        source: 'catalog',
        ticker: catalogAsset.ticker,
        currency: catalogAsset.currency,
        exchange: catalogAsset.exchange,
        price: catalogAsset.price,
        previousClose: catalogAsset.previousClose,
        change: catalogAsset.change,
        changePercent: catalogAsset.changePercent,
        dayHigh: catalogAsset.dayHigh,
        dayLow: catalogAsset.dayLow,
        week52High: catalogAsset.week52High,
        week52Low: catalogAsset.week52Low,
        volume: catalogAsset.volume,
        history: catalogAsset.history,
        intradayHistory: [],
      };
      res.json(payload);
      return;
    }

    res.status(404).json({ error: 'Activo no encontrado en proveedor en vivo ni en catálogo.' });
  });
}
