import type { AssetProfile, CandleInterval, ChartPeriod, OHLCVBar } from '../../../types/market';
import { calculateBollingerBands, calculateSMA } from '../../../utils/technicalAnalysis';
import {
  aggregateBarsByMinutes,
  aggregateDailyBars,
  aggregateSubMinuteBars,
  seedOneSecondCandles,
} from './aggregation';
import {
  CANDLE_INTERVAL_OPTIONS,
  isSecondLevelInterval,
  isSubDailyInterval,
} from './intervals';
import {
  deriveIntradayBarsFromDailyHistory,
  reconcileBarsWithLivePrice,
} from './reconciliation';

export interface RechartsHistoryPoint {
  date: string;
  shortDate: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  sma20: number | null;
  sma50: number | null;
  bbUpper: number | null;
  bbLower: number | null;
  returnPct: number;
}

export interface IntradayChartPoint {
  time: string; // HH:MM or MM-DD HH:MM
  fullTime: string;
  open: number;
  high: number;
  low: number;
  price: number;
  volume: number;
  delta: number;
  deltaPct: number;
}

export interface RealtimeTick {
  time: string; // HH:MM:SS
  price: number;
  bid: number;
  ask: number;
  delta: number;
  deltaPct: number;
}


export function buildFullRechartsHistory(history: OHLCVBar[]): RechartsHistoryPoint[] {
  return buildRechartsHistoryData(history, history.length);
}

export function buildRechartsHistoryData(
  history: OHLCVBar[],
  timeframeDays: number
): RechartsHistoryPoint[] {
  if (history.length === 0) return [];
  const closes = history.map((b) => b.close);
  const sma20Series = calculateSMA(closes, 20);
  const sma50Series = calculateSMA(closes, 50);
  const bb = calculateBollingerBands(closes, 20, 2);

  const startIdx = Math.max(0, history.length - timeframeDays);
  const baseClose = history[startIdx].close || 1;

  const points: RechartsHistoryPoint[] = [];
  for (let i = startIdx; i < history.length; i++) {
    const bar = history[i];
    const returnPct = Number((((bar.close - baseClose) / baseClose) * 100).toFixed(2));
    points.push({
      date: bar.time,
      shortDate: bar.time.length > 10 ? bar.time.slice(5) : bar.time.slice(2), // YY-MM-DD
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
      sma20: sma20Series[i],
      sma50: sma50Series[i],
      bbUpper: bb.upper[i],
      bbLower: bb.lower[i],
      returnPct,
    });
  }
  return points;
}

export function buildIntradayRechartsData(
  intradayBars: OHLCVBar[],
  referenceClose: number,
  multiDay = false
): IntradayChartPoint[] {
  if (!intradayBars || intradayBars.length === 0) return [];
  const base = referenceClose > 0 ? referenceClose : intradayBars[0].close || 1;
  return intradayBars.map((b) => {
    const hasDateAndTime = b.time.includes(' ');
    const shortLabel = hasDateAndTime
      ? multiDay
        ? b.time.slice(5)
        : b.time.slice(11, 16)
      : b.time;
    const delta = Number((b.close - base).toFixed(4));
    const deltaPct = Number((((b.close - base) / base) * 100).toFixed(2));
    return {
      time: shortLabel,
      fullTime: b.time,
      open: b.open,
      high: b.high,
      low: b.low,
      price: b.close,
      volume: b.volume,
      delta,
      deltaPct,
    };
  });
}

export function buildIntradayFallbackBars(
  ticks: RealtimeTick[],
  referenceDate = new Date()
): OHLCVBar[] {
  const datePrefix = referenceDate.toISOString().slice(0, 10);
  return ticks.map((t, idx) => {
    const prevPrice = idx > 0 ? ticks[idx - 1].price : t.price;
    const open = prevPrice;
    const close = t.price;
    return {
      time: `${datePrefix} ${t.time.slice(0, 5)}`,
      open,
      high: Math.max(open, close),
      low: Math.min(open, close),
      close,
      volume: 0,
    };
  });
}

export function formatLiveDateTime(date = new Date()): string {
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} ${hh}:${min}:${ss}`;
}

function formatClock(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const mm = String(date.getMinutes()).padStart(2, '0');
  const ss = String(date.getSeconds()).padStart(2, '0');
  return `${hh}:${mm}:${ss}`;
}

export function seedRealtimeTicks(
  asset: Pick<AssetProfile, 'ticker' | 'price' | 'previousClose' | 'assetClass'>,
  count = 30,
  endTime = new Date()
): RealtimeTick[] {
  const decimals = asset.assetClass === 'Divisa' || asset.price < 2 ? 4 : 2;
  const round = (v: number) => Number(v.toFixed(decimals));
  const spreadRate = asset.assetClass === 'Divisa' ? 0.0002 : 0.0006;
  const stepVol = asset.assetClass === 'Cripto' ? 0.0014 : 0.00065;

  let hash = 17;
  for (let i = 0; i < asset.ticker.length; i++) {
    hash = (hash * 31 + asset.ticker.charCodeAt(i)) | 0;
  }
  const pseudoRand = () => {
    hash = (hash * 1664525 + 1013904223) | 0;
    return ((hash >>> 0) % 1000) / 1000 - 0.5;
  };

  const prices: number[] = new Array(count);
  prices[count - 1] = asset.price;
  for (let i = count - 2; i >= 0; i--) {
    const move = pseudoRand() * stepVol * asset.price;
    prices[i] = Math.max(0.0001, round(prices[i + 1] - move));
  }

  const ticks: RealtimeTick[] = [];
  for (let i = 0; i < count; i++) {
    const t = new Date(endTime.getTime() - (count - 1 - i) * 1500);
    const p = prices[i];
    const halfSpread = p * spreadRate * 0.5;
    const prev = i > 0 ? prices[i - 1] : asset.previousClose;
    const delta = round(p - prev);
    const deltaPct = prev > 0 ? Number((((p - prev) / prev) * 100).toFixed(3)) : 0;
    ticks.push({
      time: formatClock(t),
      price: p,
      bid: round(p - halfSpread),
      ask: round(p + halfSpread),
      delta,
      deltaPct,
    });
  }
  return ticks;
}

export function appendRealtimeTick(
  ticks: RealtimeTick[],
  anchorPrice: number,
  decimals: number,
  randomUnit: number,
  maxTicks = 48,
  now = new Date(),
  volatilityScale = 0.0012
): RealtimeTick[] {
  const round = (v: number) => Number(v.toFixed(decimals));
  const lastPrice = ticks.length > 0 ? ticks[ticks.length - 1].price : anchorPrice;
  const reversion = (anchorPrice - lastPrice) * 0.12;
  const jitter = randomUnit * volatilityScale * anchorPrice;
  const nextPrice = Math.max(0.0001, round(lastPrice + reversion + jitter));
  const spreadHalf = nextPrice * 0.0003;
  const delta = round(nextPrice - lastPrice);
  const deltaPct = lastPrice > 0 ? Number((((nextPrice - lastPrice) / lastPrice) * 100).toFixed(3)) : 0;

  const nextTick: RealtimeTick = {
    time: formatClock(now),
    price: nextPrice,
    bid: round(nextPrice - spreadHalf),
    ask: round(nextPrice + spreadHalf),
    delta,
    deltaPct,
  };

  const combined = [...ticks, nextTick];
  if (combined.length > maxTicks) {
    return combined.slice(combined.length - maxTicks);
  }
  return combined;
}

export function reconcileRealtimeTicksWithPrice(
  ticks: RealtimeTick[],
  asset: Pick<AssetProfile, 'ticker' | 'price' | 'previousClose' | 'assetClass'>
): RealtimeTick[] {
  if (!Number.isFinite(asset.price) || asset.price <= 0) return ticks;
  if (!ticks || ticks.length === 0) {
    return seedRealtimeTicks(asset);
  }
  const last = ticks[ticks.length - 1];
  if (Math.abs(last.price - asset.price) < 1e-8) {
    return ticks;
  }
  const relDiff = Math.abs(last.price - asset.price) / asset.price;
  if (relDiff > 0.005) {
    return seedRealtimeTicks(asset, ticks.length);
  }
  const decimals = asset.assetClass === 'Divisa' || asset.price < 2 ? 4 : 2;
  const round = (v: number) => Number(v.toFixed(decimals));
  const spreadRate = asset.assetClass === 'Divisa' ? 0.0002 : 0.0006;
  const halfSpread = asset.price * spreadRate * 0.5;
  const prev = ticks.length >= 2 ? ticks[ticks.length - 2].price : asset.previousClose;
  const copy = ticks.slice();
  copy[copy.length - 1] = {
    ...last,
    price: asset.price,
    bid: round(asset.price - halfSpread),
    ask: round(asset.price + halfSpread),
    delta: round(asset.price - prev),
    deltaPct: prev > 0 ? Number((((asset.price - prev) / prev) * 100).toFixed(3)) : 0,
  };
  return copy;
}

export interface TechnicalIndicatorsTimeframeInfo {
  timeframeCode: string;
  timeframeLabel: string;
  barsCount: number;
  startDate: string | null;
  endDate: string | null;
  chartIntervalCode: string;
  chartIntervalLabel: string;
  differsFromChartInterval: boolean;
  summaryLine: string;
  pivotsBasisLine: string;
  mismatchNotice: string | null;
}

export function getAnalysisPeriodForInterval(interval: CandleInterval): ChartPeriod {
  if (isSecondLevelInterval(interval)) return '1D';
  if (interval === '1m' || interval === '2m') return '5D';
  if (['5m', '10m', '15m', '30m'].includes(interval)) return '1M';
  if (['1h', '2h', '4h'].includes(interval)) return '1A';
  if (interval === '1d') return '5A';
  return 'Todo';
}

export function resolveAnalysisCandles(params: {
  asset: Pick<AssetProfile, 'ticker' | 'price' | 'assetClass' | 'history' | 'intradayHistory'>;
  analysisInterval: CandleInterval;
  candlesByKey: Record<string, OHLCVBar[]>;
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  oneSecondCandles?: OHLCVBar[];
  realtimeTicks: RealtimeTick[];
}): OHLCVBar[] {
  const {
    asset,
    analysisInterval,
    candlesByKey,
    chartPeriod,
    candleInterval,
    oneSecondCandles,
    realtimeTicks,
  } = params;
  const upper = asset.ticker.toUpperCase();

  if (isSecondLevelInterval(analysisInterval)) {
    const decimals = asset.assetClass === 'Divisa' || asset.price < 5 ? 4 : 2;
    const base1s =
      oneSecondCandles && oneSecondCandles.length > 0
        ? oneSecondCandles
        : seedOneSecondCandles(asset.price, decimals, 540);
    if (analysisInterval === '1s') {
      return base1s.slice(-300);
    }
    const bucketSec =
      analysisInterval === '5s' ? 5 : analysisInterval === '15s' ? 15 : 30;
    return aggregateSubMinuteBars(base1s, bucketSec);
  }

  const analysisPeriod = getAnalysisPeriodForInterval(analysisInterval);
  const analysisKey = `${upper}:${analysisPeriod}:${analysisInterval}`;
  const exactAnalysis = candlesByKey[analysisKey];
  const chartKey = `${upper}:${chartPeriod}:${candleInterval}`;
  const exactChart =
    analysisInterval === candleInterval ? candlesByKey[chartKey] : undefined;

  let resolved: OHLCVBar[];
  if (analysisInterval === '1d') {
    resolved =
      exactChart && exactChart.length > asset.history.length ? exactChart : asset.history;
  } else if (exactAnalysis && exactAnalysis.length > 0) {
    resolved =
      exactChart && exactChart.length > exactAnalysis.length ? exactChart : exactAnalysis;
  } else if (exactChart && exactChart.length > 0) {
    resolved = exactChart;
  } else if (['1wk', '1mo', '3mo', '1y'].includes(analysisInterval)) {
    resolved = aggregateDailyBars(
      asset.history,
      analysisInterval as '1wk' | '1mo' | '3mo' | '1y'
    );
  } else {
    const hasRealIntra = Boolean(asset.intradayHistory && asset.intradayHistory.length > 2);
    if (hasRealIntra) {
      const intra = asset.intradayHistory!;
      if (analysisInterval === '10m') resolved = aggregateBarsByMinutes(intra, 10);
      else if (analysisInterval === '15m') resolved = aggregateBarsByMinutes(intra, 15);
      else if (analysisInterval === '30m') resolved = aggregateBarsByMinutes(intra, 30);
      else if (analysisInterval === '1h') resolved = aggregateBarsByMinutes(intra, 60);
      else if (analysisInterval === '2h') resolved = aggregateBarsByMinutes(intra, 120);
      else if (analysisInterval === '4h') resolved = aggregateBarsByMinutes(intra, 240);
      else resolved = intra;
    } else if (asset.history.length >= 2) {
      resolved = deriveIntradayBarsFromDailyHistory(
        asset.history,
        analysisInterval,
        analysisPeriod
      );
    } else {
      const intra = buildIntradayFallbackBars(realtimeTicks);
      if (analysisInterval === '10m') resolved = aggregateBarsByMinutes(intra, 10);
      else if (analysisInterval === '15m') resolved = aggregateBarsByMinutes(intra, 15);
      else if (analysisInterval === '30m') resolved = aggregateBarsByMinutes(intra, 30);
      else if (analysisInterval === '1h') resolved = aggregateBarsByMinutes(intra, 60);
      else if (analysisInterval === '2h') resolved = aggregateBarsByMinutes(intra, 120);
      else if (analysisInterval === '4h') resolved = aggregateBarsByMinutes(intra, 240);
      else resolved = intra;
    }
  }

  return reconcileBarsWithLivePrice(resolved, asset.price, {
    isDailyOrHigher: !isSubDailyInterval(analysisInterval),
  });
}

export function describeTechnicalIndicatorsTimeframe(
  bars: OHLCVBar[],
  analysisInterval: CandleInterval = '1d',
  chartCandleInterval: CandleInterval = analysisInterval
): TechnicalIndicatorsTimeframeInfo {
  const analysisOpt = CANDLE_INTERVAL_OPTIONS.find(
    (opt) => opt.value === analysisInterval
  );
  const timeframeCode = analysisOpt?.label ?? analysisInterval;
  const timeframeLabel = analysisOpt?.fullLabel ?? analysisInterval;
  const barsCount = bars.length;

  const formatBoundary = (raw: string | undefined) => {
    if (!raw) return null;
    if (isSubDailyInterval(analysisInterval)) {
      return raw.length > 16 ? raw.slice(0, 16) : raw;
    }
    return raw.slice(0, 10);
  };

  const startDate = barsCount > 0 ? formatBoundary(bars[0].time) : null;
  const endDate = barsCount > 0 ? formatBoundary(bars[barsCount - 1].time) : null;

  const chartOpt = CANDLE_INTERVAL_OPTIONS.find(
    (opt) => opt.value === chartCandleInterval
  );
  const chartIntervalCode = chartOpt?.label ?? chartCandleInterval;
  const chartIntervalLabel = chartOpt?.fullLabel ?? chartCandleInterval;
  const differsFromChartInterval = chartCandleInterval !== analysisInterval;

  const unitLabel = analysisInterval === '1d' ? 'sesiones' : 'velas';
  const rangeText = startDate && endDate ? ` (${startDate} → ${endDate})` : '';
  const summaryLine =
    barsCount > 0
      ? `Temporalidad de cálculo: Velas de ${timeframeLabel} [${timeframeCode}] · ${barsCount} ${unitLabel}${rangeText}`
      : `Temporalidad de cálculo: Velas de ${timeframeLabel} [${timeframeCode}]`;

  const pivotsBasisLine = endDate
    ? `Temporalidad: ${timeframeLabel} [${timeframeCode}] · Última vela: ${endDate}`
    : `Temporalidad: ${timeframeLabel} [${timeframeCode}]`;

  const mismatchNotice = differsFromChartInterval
    ? `El gráfico superior muestra velas de ${chartIntervalLabel} (${chartIntervalCode}); los indicadores técnicos están calculados en ${timeframeLabel} (${timeframeCode}).`
    : null;

  return {
    timeframeCode,
    timeframeLabel,
    barsCount,
    startDate,
    endDate,
    chartIntervalCode,
    chartIntervalLabel,
    differsFromChartInterval,
    summaryLine,
    pivotsBasisLine,
    mismatchNotice,
  };
}

/**
 * Re-anchors a real historical OHLCV reference curve (e.g., a benchmark sovereign bond
 * from Onvista or Yahoo Finance) onto a target asset's real live close/previousClose/high/low,
 * preserving every historical daily percentage return while matching today's exact quote.
 */
