import type { Express } from 'express';
import type { MarketCandlesResponse } from '../../src/shared/contracts/marketApi';
import type { CandleInterval } from '../../src/types/market';
import {
  aggregateBarsByMinutes,
  aggregateMonthlyToQuarterlyOrAnnual,
  reconcileDailyHistoryWithLive,
  reconcileIntradayBarsWithLive,
} from '../../src/utils/realtimeSeries';
import { candlesCache } from '../cache';
import { formatUnixInOffset } from '../httpClient';
import { resolveOnvistaBondLiveData } from '../providers/onvista';
import {
  buildBondCandlesForRequest,
  fetchTradingViewSovereignBonds,
  resolveTvcSovereignBondHistory,
} from '../providers/tradingviewBonds';
import { extractBars, fetchYahooChart } from '../providers/yahoo';

const ALLOWED_INTERVALS = new Set([
  '1m',
  '2m',
  '5m',
  '10m',
  '15m',
  '30m',
  '1h',
  '2h',
  '4h',
  '1d',
  '1wk',
  '1mo',
  '3mo',
  '1y',
]);

const ALLOWED_RANGES = new Set([
  '1d',
  '5d',
  '1mo',
  '3mo',
  '6mo',
  '1y',
  '2y',
  '3y',
  '5y',
  '10y',
  'ytd',
  'max',
]);

const SUB_DAILY_INTERVALS = new Set(['1m', '2m', '5m', '10m', '15m', '30m', '1h', '2h', '4h']);

export function registerCandleRoutes(app: Express): void {
  // Fetch OHLCV candles for an arbitrary range + candle interval
  app.get('/api/market/candles/:ticker', async (req, res) => {
    const ticker = String(req.params.ticker || '').trim().toUpperCase();
    const reqInterval = String(req.query.interval || '1d');
    const reqRange = String(req.query.range || '6mo');
    const reqStartDate = String(req.query.startDate || '').trim();
    const reqEndDate = String(req.query.endDate || '').trim();
    const hasCustomDates =
      /^\d{4}-\d{2}-\d{2}$/.test(reqStartDate) && /^\d{4}-\d{2}-\d{2}$/.test(reqEndDate);
    const interval = ALLOWED_INTERVALS.has(reqInterval) ? reqInterval : '1d';
    const range = ALLOWED_RANGES.has(reqRange) ? reqRange : '6mo';
    const forceFresh = req.query.fresh === '1';

    let fetchInterval = interval;
    if (interval === '10m') fetchInterval = '5m';
    else if (interval === '2h' || interval === '4h') fetchInterval = '1h';
    else if (interval === '1y') fetchInterval = '1mo';

    const isSubDaily = SUB_DAILY_INTERVALS.has(interval);
    const cacheKey = hasCustomDates
      ? `${ticker}:dates:${reqStartDate}:${reqEndDate}:${interval}`
      : `${ticker}:${range}:${interval}`;
    const cached = !forceFresh ? candlesCache.getFresh(cacheKey) : undefined;
    if (cached) {
      res.json(cached);
      return;
    }

    let periodBounds: { period1: number; period2: number } | undefined;
    if (hasCustomDates) {
      const nowSec = Math.floor(Date.now() / 1000);
      const startMs = Date.parse(`${reqStartDate}T00:00:00Z`);
      const endMs = Date.parse(`${reqEndDate}T23:59:59Z`);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && startMs <= endMs) {
        let p1 = Math.floor(startMs / 1000);
        const p2 = Math.min(nowSec, Math.floor(endMs / 1000));
        if (fetchInterval === '1m' || fetchInterval === '2m') {
          p1 = Math.max(p1, nowSec - 7 * 86400);
        } else if (['5m', '15m', '30m'].includes(fetchInterval)) {
          p1 = Math.max(p1, nowSec - 59 * 86400);
        } else if (fetchInterval === '1h') {
          p1 = Math.max(p1, nowSec - 729 * 86400);
        }
        if (p1 < p2) {
          periodBounds = { period1: p1, period2: p2 };
        }
      }
    }

    if (ticker.startsWith('TVC:')) {
      const tvList = await fetchTradingViewSovereignBonds(
        [ticker],
        'Mercado Soberano',
        new Date().toISOString()
      );
      const tv = tvList[0];
      if (tv && tv.price) {
        const todayIso = new Date().toISOString().slice(0, 10);
        const dailyHistory = await resolveTvcSovereignBondHistory(
          ticker,
          {
            livePrice: tv.price,
            previousClose: tv.previousClose ?? tv.price,
            dayHigh: tv.dayHigh ?? tv.price,
            dayLow: tv.dayLow ?? tv.price,
            marketDate: todayIso,
          },
          range
        );
        const bars = buildBondCandlesForRequest(dailyHistory, {
          interval,
          range,
          isSubDaily,
          hasCustomDates,
          reqStartDate,
          reqEndDate,
        });
        const payload: MarketCandlesResponse = {
          source: 'live',
          ticker,
          range,
          interval,
          currency: tv.currency,
          exchange: tv.exchange,
          exchangeTimezone: tv.country === 'Estados Unidos' ? 'America/New_York' : 'Europe/Berlin',
          marketTime: bars[bars.length - 1]?.time ?? todayIso,
          price: tv.price,
          bars,
        };
        candlesCache.set(cacheKey, payload, 12_000);
        res.json(payload);
        return;
      }
    }

    if (/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(ticker)) {
      const onvistaRange = range === '10y' || range === 'max' ? 'Y10' : 'Y5';
      const bondLive = await resolveOnvistaBondLiveData(ticker, onvistaRange);
      if (bondLive && bondLive.history.length > 0) {
        const bars = buildBondCandlesForRequest(bondLive.history, {
          interval,
          range,
          isSubDaily,
          hasCustomDates,
          reqStartDate,
          reqEndDate,
        });
        const payload: MarketCandlesResponse = {
          source: 'live',
          ticker,
          range,
          interval,
          currency: bondLive.meta.currency,
          exchange: bondLive.meta.exchange,
          exchangeTimezone: 'Europe/Berlin',
          marketTime: bars[bars.length - 1]?.time ?? new Date().toISOString().slice(0, 10),
          price: bondLive.summary.price,
          bars,
        };
        candlesCache.set(cacheKey, payload, 12_000);
        res.json(payload);
        return;
      }
    }

    try {
      let result = periodBounds
        ? await fetchYahooChart(ticker, range, fetchInterval, periodBounds)
        : await fetchYahooChart(ticker, range, fetchInterval);
      if (!result && periodBounds) {
        result = await fetchYahooChart(ticker, range, fetchInterval);
      }
      const rawBars = extractBars(result ?? undefined, isSubDaily);
      const meta = result?.meta;
      if (rawBars.length > 0 && meta) {
        const offset = meta.gmtoffset ?? 0;
        const livePrice = meta.regularMarketPrice ?? rawBars[rawBars.length - 1].close;
        const marketTime = meta.regularMarketTime
          ? formatUnixInOffset(meta.regularMarketTime, offset, true)
          : rawBars[rawBars.length - 1].time;

        let bars = isSubDaily
          ? reconcileIntradayBarsWithLive({
              intradayBars: rawBars,
              livePrice,
              marketTime,
            })
          : reconcileDailyHistoryWithLive({
              dailyBars: rawBars,
              livePrice,
              marketTime,
              dayHigh: meta.regularMarketDayHigh,
              dayLow: meta.regularMarketDayLow,
              volume: meta.regularMarketVolume,
              interval: fetchInterval as CandleInterval,
            });

        if (interval === '10m') bars = aggregateBarsByMinutes(bars, 10);
        else if (interval === '2h') bars = aggregateBarsByMinutes(bars, 120);
        else if (interval === '4h') bars = aggregateBarsByMinutes(bars, 240);
        else if (interval === '1y') bars = aggregateMonthlyToQuarterlyOrAnnual(bars, '1y');

        const payload: MarketCandlesResponse = {
          source: 'live',
          ticker,
          range,
          interval,
          currency: meta.currency || 'USD',
          exchange: meta.exchangeName || 'Global',
          exchangeTimezone: meta.exchangeTimezoneName || 'UTC',
          marketTime,
          price: livePrice,
          bars,
        };
        candlesCache.set(cacheKey, payload, isSubDaily ? 3_000 : 12_000);
        res.json(payload);
        return;
      }
    } catch {
      // Fallback handled cleanly below
    }

    res.status(404).json({ error: 'Velas no disponibles para la temporalidad solicitada.' });
  });
}
