import test from 'node:test';
import assert from 'node:assert/strict';
import { computeTechnicalSummary } from '../../utils/technicalAnalysis';
import { GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import {
  advanceViewportOnAppend,
  aggregateBarsByMinutes,
  aggregateDailyBars,
  aggregateMonthlyToQuarterlyOrAnnual,
  aggregateSubMinuteBars,
  appendOneSecondCandle,
  appendRealtimeTick,
  buildIntradayRechartsData,
  buildRechartsHistoryData,
  buildSingleBarFromLiveQuote,
  clampViewport,
  deriveIntradayBarsFromDailyHistory,
  describeTechnicalIndicatorsTimeframe,
  filterBarsForChartPeriod,
  getAnalysisPeriodForInterval,
  getInitialVisibleBarCount,
  mapPeriodAndIntervalToYahoo,
  panViewport,
  reanchorHistoryToLivePrice,
  reconcileBarsWithLivePrice,
  reconcileDailyHistoryWithLive,
  reconcileIntradayBarsWithLive,
  reconcileRealtimeTicksWithPrice,
  recordRecentSelection,
  resolveAnalysisCandles,
  resolveCompatiblePeriodAndInterval,
  seedOneSecondCandles,
  seedRealtimeTicks,
  zoomViewport,
} from './series';
import { getAssetSourceSummary } from '../../utils/fundamentalGlossary';
import type { AssetProfile, OHLCVBar } from '../../types/market';

test('realtimeSeries builds Recharts historical performance and maintains sliding real-time tick buffer', () => {
  const apple = GLOBAL_ASSET_CATALOG[0];
  const hist65 = buildRechartsHistoryData(apple.history, 65);
  assert.equal(hist65.length, 65);
  assert.equal(hist65[0].returnPct, 0);
  assert.ok(hist65[64].sma20 !== null);
  assert.ok(hist65[64].sma50 !== null);

  const initialTicks = seedRealtimeTicks(apple, 20);
  assert.equal(initialTicks.length, 20);
  assert.equal(initialTicks[19].price, apple.price);
  assert.ok(initialTicks[19].ask >= initialTicks[19].bid);

  let ticks = initialTicks;
  for (let i = 0; i < 15; i++) {
    ticks = appendRealtimeTick(ticks, apple.price, 2, 0.25, 25);
  }
  assert.equal(ticks.length, 25);
  assert.ok(Number.isFinite(ticks[24].price));
});

test('viewport zoom and pan helpers keep bounds valid and preserve window width', () => {
  const total = 500;
  const clamped = clampViewport(-10, 600, total, 15);
  assert.deepEqual(clamped, { start: 0, end: 500 });

  const zoomedIn = zoomViewport(200, 400, total, 0.5, 0.5, 15);
  assert.equal(zoomedIn.end - zoomedIn.start, 100);
  assert.ok(zoomedIn.start >= 200 && zoomedIn.end <= 400);

  const pannedBack = panViewport(zoomedIn.start, zoomedIn.end, total, -50, 15);
  assert.equal(pannedBack.end - pannedBack.start, 100);
  assert.equal(pannedBack.start, zoomedIn.start - 50);

  const pannedPastEnd = panViewport(400, 500, total, 200, 15);
  assert.deepEqual(pannedPastEnd, { start: 400, end: 500 });

  const intra = buildIntradayRechartsData(
    [
      { time: '2026-11-17 09:30', open: 100, high: 101, low: 99, close: 100.5, volume: 1200 },
      { time: '2026-11-17 09:32', open: 100.5, high: 102, low: 100, close: 102, volume: 1500 },
    ],
    100
  );
  assert.equal(intra[0].time, '09:30');
  assert.equal(intra[1].deltaPct, 2);
});

test('reconcileDailyHistoryWithLive and reconcileIntradayBarsWithLive keep charts current up to latest market bar', () => {
  const daily: OHLCVBar[] = [
    { time: '2026-11-16', open: 3.74, high: 3.78, low: 3.73, close: 3.76, volume: 7000000 },
  ];
  const intraday: OHLCVBar[] = [
    { time: '2026-11-17 09:00', open: 3.75, high: 3.76, low: 3.72, close: 3.74, volume: 120000 },
    { time: '2026-11-17 17:30', open: 3.72, high: 3.72, low: 3.69, close: 3.71, volume: 350000 },
  ];

  const reconciledDaily = reconcileDailyHistoryWithLive({
    dailyBars: daily,
    intradayBars: intraday,
    livePrice: 3.712,
    marketTime: '2026-11-17 17:35',
    dayHigh: 3.76,
    dayLow: 3.69,
    volume: 9500000,
  });

  assert.equal(reconciledDaily.length, 2);
  assert.equal(reconciledDaily[1].time, '2026-11-17');
  assert.equal(reconciledDaily[1].open, 3.75);
  assert.equal(reconciledDaily[1].close, 3.712);
  assert.equal(reconciledDaily[1].volume, 9500000);

  const updatedSameDay = reconcileDailyHistoryWithLive({
    dailyBars: reconciledDaily,
    livePrice: 3.735,
    marketTime: '2026-11-17 17:36',
  });
  assert.equal(updatedSameDay.length, 2);
  assert.equal(updatedSameDay[1].close, 3.735);

  const reconciledIntra = reconcileIntradayBarsWithLive({
    intradayBars: intraday,
    livePrice: 3.712,
    marketTime: '2026-11-17 17:35',
  });
  assert.equal(reconciledIntra.length, 3);
  assert.equal(reconciledIntra[2].time, '2026-11-17 17:35');
  assert.equal(reconciledIntra[2].close, 3.712);

  // Edge pinning vs historical zoom preservation
  assert.deepEqual(
    advanceViewportOnAppend({ start: 100, end: 200 }, 200, 201, 12),
    { start: 101, end: 201 }
  );
  assert.deepEqual(
    advanceViewportOnAppend({ start: 50, end: 150 }, 200, 201, 12),
    { start: 50, end: 150 }
  );
});

test('candle interval compatibility, Yahoo mapping, daily aggregation, and 1s live candles', () => {
  // Switching to 1s forces 1H period
  assert.deepEqual(resolveCompatiblePeriodAndInterval('6M', '1d', { interval: '1s' }), {
    period: '1H',
    interval: '1s',
  });
  // Switching to 1m from 6M falls back to 1D
  assert.deepEqual(resolveCompatiblePeriodAndInterval('6M', '1d', { interval: '1m' }), {
    period: '1D',
    interval: '1m',
  });
  // Switching period to 5A while in 5m switches interval to 1wk
  assert.deepEqual(resolveCompatiblePeriodAndInterval('5D', '5m', { period: '5A' }), {
    period: '5A',
    interval: '1wk',
  });
  // Keeping compatible pair (3M + 1h)
  assert.deepEqual(resolveCompatiblePeriodAndInterval('1M', '1h', { period: '3M' }), {
    period: '3M',
    interval: '1h',
  });

  assert.deepEqual(mapPeriodAndIntervalToYahoo('3M', '1h'), {
    range: '3mo',
    yahooInterval: '1h',
  });
  assert.equal(getInitialVisibleBarCount('6M', '1d', 500, false), 130);
  assert.equal(getInitialVisibleBarCount('3M', '1h', 450, true), 450);

  const daily: OHLCVBar[] = [
    { time: '2026-11-02', open: 10, high: 12, low: 9, close: 11, volume: 100 },
    { time: '2026-11-04', open: 11, high: 15, low: 10, close: 14, volume: 200 },
    { time: '2026-11-10', open: 14, high: 16, low: 13, close: 15, volume: 150 },
  ];
  const weekly = aggregateDailyBars(daily, '1wk');
  assert.equal(weekly.length, 2);
  assert.equal(weekly[0].high, 15);
  assert.equal(weekly[0].low, 9);
  assert.equal(weekly[0].close, 14);
  assert.equal(weekly[0].volume, 300);

  const monthly = aggregateDailyBars(daily, '1mo');
  assert.equal(monthly.length, 1);
  assert.equal(monthly[0].volume, 450);

  const seeded1s = seedOneSecondCandles(100, 2, 20, new Date('2026-11-17T12:00:20Z'));
  assert.equal(seeded1s.length, 20);
  assert.equal(seeded1s[19].close, 100);
  const next1s = appendOneSecondCandle(seeded1s, 100.25, 2, new Date('2026-11-17T12:00:21Z'), 20);
  assert.equal(next1s.length, 20);
  assert.equal(next1s[19].close, 100.25);
});

test('recordRecentSelection keeps 5 quick slots stable on repeat click and evicts LRU on 6th selection', () => {
  let displayed = ['1D', '1M', '3M', '6M', '1A'];
  let mruOrder = ['1D', '1M', '3M', '6M', '1A'];

  // Clicking existing quick button updates MRU order without shuffling button positions
  const repeatRes = recordRecentSelection(displayed, mruOrder, '6M', 5);
  assert.deepEqual(repeatRes.displayed, ['1D', '1M', '3M', '6M', '1A']);
  assert.deepEqual(repeatRes.mruOrder, ['6M', '1D', '1M', '3M', '1A']);

  // Selecting a new 6th item from dropdown prepends it and evicts the least-recently-used ('1A')
  const newRes = recordRecentSelection(repeatRes.displayed, repeatRes.mruOrder, '10A', 5);
  assert.equal(newRes.displayed.length, 5);
  assert.equal(newRes.displayed[0], '10A');
  assert.equal(newRes.displayed.includes('1A'), false);
  assert.equal(newRes.displayed.includes('6M'), true);
});

test('expanded period filtering and minute/sub-minute/annual aggregations produce valid OHLCV bars', () => {
  const compat4h = resolveCompatiblePeriodAndInterval('1D', '1d', { interval: '4h' });
  assert.deepEqual(compat4h, { period: '6M', interval: '4h' });
  const compat15s = resolveCompatiblePeriodAndInterval('5A', '1wk', { interval: '15s' });
  assert.deepEqual(compat15s, { period: '4H', interval: '15s' });

  // Minute aggregation (5m -> 10m)
  const fiveMinBars: OHLCVBar[] = [
    { time: '2026-11-17 10:00', open: 100, high: 102, low: 99, close: 101, volume: 1000 },
    { time: '2026-11-17 10:05', open: 101, high: 104, low: 100, close: 103, volume: 1500 },
    { time: '2026-11-17 10:10', open: 103, high: 105, low: 102, close: 104, volume: 900 },
  ];
  const tenMinBars = aggregateBarsByMinutes(fiveMinBars, 10);
  assert.equal(tenMinBars.length, 2);
  assert.equal(tenMinBars[0].time, '2026-11-17 10:00');
  assert.equal(tenMinBars[0].high, 104);
  assert.equal(tenMinBars[0].low, 99);
  assert.equal(tenMinBars[0].close, 103);
  assert.equal(tenMinBars[0].volume, 2500);

  // Sub-minute aggregation (1s -> 15s)
  const secBars = seedOneSecondCandles(150, 2, 30, new Date('2026-11-17T12:00:29Z'));
  const sec15 = aggregateSubMinuteBars(secBars, 15);
  assert.equal(sec15.length, 2);

  // Monthly to annual aggregation
  const monthlyBars: OHLCVBar[] = [
    { time: '2025-01', open: 10, high: 15, low: 9, close: 12, volume: 100 },
    { time: '2025-12', open: 12, high: 18, low: 11, close: 17, volume: 200 },
    { time: '2026-01', open: 17, high: 20, low: 16, close: 19, volume: 150 },
  ];
  const annual = aggregateMonthlyToQuarterlyOrAnnual(monthlyBars, '1y');
  assert.equal(annual.length, 2);
  assert.equal(annual[0].time, '2025-01');
  assert.equal(annual[0].high, 18);
  assert.equal(annual[0].close, 17);
  assert.equal(annual[0].volume, 300);

  // Period filtering (YTD & 2D)
  const ytdFiltered = filterBarsForChartPeriod(monthlyBars, 'YTD', '1mo');
  assert.equal(ytdFiltered.length, 3); // fewer than 2 YTD bars falls back to full series
  const multi2026: OHLCVBar[] = [
    { time: '2025-12-30', open: 10, high: 11, low: 9, close: 10.5, volume: 50 },
    { time: '2026-01-02', open: 10.5, high: 12, low: 10, close: 11.5, volume: 60 },
    { time: '2026-11-17', open: 11.5, high: 13, low: 11, close: 12.5, volume: 70 },
  ];
  assert.equal(filterBarsForChartPeriod(multi2026, 'YTD', '1d').length, 2);
  assert.equal(filterBarsForChartPeriod(multi2026, '2D', '1d').length, 2);
});

test('describeTechnicalIndicatorsTimeframe, getAnalysisPeriodForInterval, and resolveAnalysisCandles support synced & custom analysis timeframes', () => {
  const apple = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;

  const dailyInfo = describeTechnicalIndicatorsTimeframe(apple.history, '1d', '1d');
  assert.equal(dailyInfo.timeframeCode, '1D');
  assert.equal(dailyInfo.timeframeLabel, '1 día (diaria)');
  assert.equal(dailyInfo.barsCount, apple.history.length);
  assert.equal(dailyInfo.startDate, apple.history[0].time.slice(0, 10));
  assert.equal(dailyInfo.endDate, apple.history[apple.history.length - 1].time.slice(0, 10));
  assert.equal(dailyInfo.differsFromChartInterval, false);
  assert.equal(dailyInfo.mismatchNotice, null);
  assert.ok(dailyInfo.summaryLine.includes('1 día (diaria)'));
  assert.ok(dailyInfo.pivotsBasisLine.includes('1D'));

  // When both chart and indicators match 1h, there is no mismatch notice
  const syncedHourlyInfo = describeTechnicalIndicatorsTimeframe(apple.history, '1h', '1h');
  assert.equal(syncedHourlyInfo.timeframeCode, '1h');
  assert.equal(syncedHourlyInfo.timeframeLabel, '1 hora');
  assert.equal(syncedHourlyInfo.differsFromChartInterval, false);
  assert.equal(syncedHourlyInfo.mismatchNotice, null);

  // When analysisInterval differs from chartCandleInterval, mismatch notice reports both clearly
  const customWeeklyInfo = describeTechnicalIndicatorsTimeframe(apple.history, '1wk', '1h');
  assert.equal(customWeeklyInfo.differsFromChartInterval, true);
  assert.equal(customWeeklyInfo.timeframeCode, '1Sem');
  assert.equal(customWeeklyInfo.chartIntervalLabel, '1 hora');
  assert.ok(customWeeklyInfo.mismatchNotice?.includes('1 hora'));
  assert.ok(customWeeklyInfo.mismatchNotice?.includes('1 semana (semanal)'));

  const emptyInfo = describeTechnicalIndicatorsTimeframe([], '5m', '1d');
  assert.equal(emptyInfo.barsCount, 0);
  assert.equal(emptyInfo.startDate, null);
  assert.equal(emptyInfo.endDate, null);
  assert.equal(emptyInfo.differsFromChartInterval, true);

  // Analysis candle resolution prefers cached full-period candles for the analysis interval, and falls back cleanly
  assert.equal(getAnalysisPeriodForInterval('1h'), '1A');
  assert.equal(getAnalysisPeriodForInterval('5m'), '1M');
  assert.equal(getAnalysisPeriodForInterval('1wk'), 'Todo');

  const fakeHourlyBars = [
    { time: '2026-11-18 10:00', open: 220, high: 222, low: 219, close: 221, volume: 1000 },
    { time: '2026-11-18 11:00', open: 221, high: 223, low: 220, close: 222, volume: 1200 },
  ];
  const resolvedCachedHourly = resolveAnalysisCandles({
    asset: apple,
    analysisInterval: '1h',
    candlesByKey: { 'AAPL:1A:1h': fakeHourlyBars },
    chartPeriod: '6M',
    candleInterval: '1d',
    realtimeTicks: seedRealtimeTicks(apple),
  });
  assert.equal(resolvedCachedHourly.length, 2);
  assert.equal(resolvedCachedHourly[1].time, '2026-11-18 11:00');

  const resolvedWeeklyFallback = resolveAnalysisCandles({
    asset: apple,
    analysisInterval: '1wk',
    candlesByKey: {},
    chartPeriod: '6M',
    candleInterval: '1wk',
    realtimeTicks: seedRealtimeTicks(apple),
  });
  assert.ok(resolvedWeeklyFallback.length > 20 && resolvedWeeklyFallback.length < apple.history.length);

  const resolved1s = resolveAnalysisCandles({
    asset: apple,
    analysisInterval: '1s',
    candlesByKey: {},
    chartPeriod: '1H',
    candleInterval: '1s',
    realtimeTicks: seedRealtimeTicks(apple),
  });
  assert.equal(resolved1s.length, 300);
});

test('reconcileDailyHistoryWithLive, buildSingleBarFromLiveQuote, reconcileBarsWithLivePrice, and reconcileRealtimeTicksWithPrice keep summary price and chart candles aligned', () => {
  // 1. Short/empty daily history (day-1 IPO like ANT) constructs an exact bar matching live price & intraday bounds,
  //    ignoring flat zero-volume pre-open ticks
  const ipoBars = reconcileDailyHistoryWithLive({
    dailyBars: [],
    intradayBars: [
      { time: '2026-11-19 09:30', open: 83.0, high: 83.0, low: 83.0, close: 83.0, volume: 0 },
      { time: '2026-11-19 09:37', open: 111.5, high: 115.1, low: 110.0, close: 111.0, volume: 1000 },
      { time: '2026-11-19 16:00', open: 98.0, high: 99.0, low: 92.72, close: 97.17, volume: 2000 },
    ],
    livePrice: 97.17,
    marketTime: '2026-11-19 16:00',
    dayHigh: 115.1,
    dayLow: 92.72,
    volume: 851818130,
  });
  assert.equal(ipoBars.length, 1);
  assert.equal(ipoBars[0].open, 111.5);
  assert.equal(ipoBars[0].high, 115.1);
  assert.equal(ipoBars[0].low, 92.72);
  assert.equal(ipoBars[0].close, 97.17);

  // 2. Weekly bucket reconciliation updates the Monday-started weekly bar in-place rather than duplicating the week
  const weeklyReconciled = reconcileDailyHistoryWithLive({
    dailyBars: [{ time: '2026-11-16', open: 111.5, high: 115.1, low: 92.72, close: 96.0, volume: 800 }],
    livePrice: 97.17,
    marketTime: '2026-11-19 16:00',
    interval: '1wk',
  });
  assert.equal(weeklyReconciled.length, 1);
  assert.equal(weeklyReconciled[0].close, 97.17);

  // 3. Timezone offset where marketDate < lastDaily.time still reconciles lastDaily.close
  const tzReconciled = reconcileDailyHistoryWithLive({
    dailyBars: [{ time: '2026-11-20', open: 100, high: 102, low: 99, close: 100.5, volume: 500 }],
    livePrice: 101.25,
    marketTime: '2026-11-19 23:55',
  });
  assert.equal(tzReconciled.length, 1);
  assert.equal(tzReconciled[0].close, 101.25);

  // 4. reconcileBarsWithLivePrice updates intraday close without stretching a 5m bar to dayHigh/dayLow
  const intraBars = [
    { time: '2026-11-19 15:50', open: 97.0, high: 97.5, low: 96.8, close: 97.1, volume: 100 },
  ];
  const syncedIntra = reconcileBarsWithLivePrice(intraBars, 97.3, {
    isDailyOrHigher: false,
    dayHigh: 115.1,
    dayLow: 92.72,
  });
  assert.equal(syncedIntra[0].close, 97.3);
  assert.equal(syncedIntra[0].high, 97.5);
  assert.equal(syncedIntra[0].low, 96.8);

  // 5. reconcileRealtimeTicksWithPrice re-seeds completely when price shifts > 0.5% (e.g. $197.40 -> $97.17)
  const staleTicks = seedRealtimeTicks({
    ticker: 'ANT',
    price: 197.4,
    previousClose: 197.4,
    assetClass: 'Acción',
  });
  const updatedTicks = reconcileRealtimeTicksWithPrice(staleTicks, {
    ticker: 'ANT',
    price: 97.17,
    previousClose: 83.0,
    assetClass: 'Acción',
  });
  assert.equal(updatedTicks[updatedTicks.length - 1].price, 97.17);
  assert.ok(updatedTicks[0].price < 120);

  // 6. buildSingleBarFromLiveQuote handles meta-only assets cleanly
  const singleOnly = buildSingleBarFromLiveQuote({ livePrice: 97.17, dayHigh: 115.1, dayLow: 92.72 });
  assert.equal(singleOnly.length, 1);
  assert.equal(singleOnly[0].close, 97.17);
});

test('reanchorHistoryToLivePrice, deriveIntradayBarsFromDailyHistory, and bond source labels prevent single-candle charts on Spanish/sovereign bonds', () => {
  // 1. Re-anchoring preserves daily percentage returns while matching live quote & appending newer date
  const refBars: OHLCVBar[] = [
    { time: '2026-11-17', open: 100, high: 101, low: 99.5, close: 100.5, volume: 0 },
    { time: '2026-11-18', open: 100.5, high: 102, low: 100, close: 101.5, volume: 0 },
    { time: '2026-11-19', open: 101.5, high: 102.5, low: 101, close: 102, volume: 0 },
  ];
  const anchored = reanchorHistoryToLivePrice(refBars, {
    livePrice: 95.9,
    previousClose: 95.22,
    dayHigh: 96.05,
    dayLow: 95.15,
    marketDate: '2026-11-20',
  });
  assert.equal(anchored.length, 4);
  assert.equal(anchored[anchored.length - 1].time, '2026-11-20');
  assert.equal(anchored[anchored.length - 1].close, 95.9);
  assert.equal(anchored[anchored.length - 1].open, 95.22);
  assert.equal(anchored[anchored.length - 1].high, 96.05);
  assert.equal(anchored[anchored.length - 1].low, 95.15);
  // Check relative move between bar 0 and bar 1 was preserved (~+0.995%)
  const refRet = (refBars[1].close - refBars[0].close) / refBars[0].close;
  const ancRet = (anchored[1].close - anchored[0].close) / anchored[0].close;
  assert.ok(Math.abs(refRet - ancRet) < 0.0005);

  // 2. deriveIntradayBarsFromDailyHistory expands daily EOD bond bars into continuous 1h/4h/15m bars preserving session OHLC
  const syntheticDaily: OHLCVBar[] = Array.from({ length: 120 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 4, 1 + i));
    const iso = d.toISOString().slice(0, 10);
    const base = 94.5 + Math.sin(i / 8) * 1.4;
    const open = Number(base.toFixed(3));
    const close = Number((base + Math.cos(i / 5) * 0.25).toFixed(3));
    const high = Number((Math.max(open, close) + 0.18).toFixed(3));
    const low = Number((Math.min(open, close) - 0.16).toFixed(3));
    return { time: iso, open, high, low, close, volume: 0 };
  });

  const hourly6M = deriveIntradayBarsFromDailyHistory(syntheticDaily, '1h', '6M');
  assert.ok(hourly6M.length >= 200 && hourly6M.length <= 640);
  // Group last session's 1h bars and confirm exact daily open/high/low/close match
  const lastDay = syntheticDaily[syntheticDaily.length - 1];
  const lastDayHourly = hourly6M.filter((b) => b.time.startsWith(lastDay.time));
  assert.equal(lastDayHourly.length, 8);
  assert.equal(lastDayHourly[0].open, lastDay.open);
  assert.equal(lastDayHourly[lastDayHourly.length - 1].close, lastDay.close);
  assert.equal(Math.max(...lastDayHourly.map((b) => b.high)), lastDay.high);
  assert.equal(Math.min(...lastDayHourly.map((b) => b.low)), lastDay.low);

  const fourHour6M = deriveIntradayBarsFromDailyHistory(syntheticDaily, '4h', '6M');
  assert.ok(fourHour6M.length >= 120 && fourHour6M.length <= 640);

  const fifteenMin5D = deriveIntradayBarsFromDailyHistory(syntheticDaily, '15m', '5D');
  assert.ok(fifteenMin5D.length >= 80 && fifteenMin5D.length <= 640);

  // 3. resolveAnalysisCandles never collapses EOD-only Spanish bond to 1 candle on 1h or 4h
  const esBond: AssetProfile = {
    ...GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ES10Y')!,
    ticker: 'ES0000012P33',
    isin: 'ES0000012P33',
    dataSource: 'live',
    history: syntheticDaily,
    intradayHistory: [],
  };
  const resolved1h = resolveAnalysisCandles({
    asset: esBond,
    analysisInterval: '1h',
    candlesByKey: {},
    chartPeriod: '6M',
    candleInterval: '1h',
    realtimeTicks: seedRealtimeTicks(esBond),
  });
  assert.ok(resolved1h.length >= 100);
  const summary1h = computeTechnicalSummary(resolved1h);
  assert.ok(summary1h.rsi14 !== null && Number.isFinite(summary1h.rsi14));

  // 4. Source labels reflect Onvista / Mercado Soberano for live ISIN & TVC bonds
  assert.equal(getAssetSourceSummary(esBond).quoteShort, 'Onvista / Gettex (en vivo)');
  const tvcEs10: AssetProfile = { ...esBond, ticker: 'TVC:ES10', isin: 'ES00000128E2' };
  assert.equal(getAssetSourceSummary(tvcEs10).quoteShort, 'Mercado Soberano · Onvista (en vivo)');
});
