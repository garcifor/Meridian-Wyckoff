import type {
  OHLCVBar,
  SupportResistanceLevel,
  TechnicalSignalLabel,
  TechnicalSummary,
} from '../types/market';

export function calculateSMA(values: number[], period: number): (number | null)[] {
  if (period <= 0) return values.map(() => null);
  const result: (number | null)[] = new Array(values.length).fill(null);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= period) {
      sum -= values[i - period];
    }
    if (i >= period - 1) {
      result[i] = Number((sum / period).toFixed(4));
    }
  }
  return result;
}

export function calculateEMA(values: number[], period: number): (number | null)[] {
  if (period <= 0 || values.length < period) {
    return values.map(() => null);
  }
  const result: (number | null)[] = new Array(values.length).fill(null);
  let initialSum = 0;
  for (let i = 0; i < period; i++) {
    initialSum += values[i];
  }
  let ema = initialSum / period;
  result[period - 1] = Number(ema.toFixed(4));
  const k = 2 / (period + 1);
  for (let i = period; i < values.length; i++) {
    ema = values[i] * k + ema * (1 - k);
    result[i] = Number(ema.toFixed(4));
  }
  return result;
}

export function calculateBollingerBands(
  values: number[],
  period = 20,
  stdDevMultiplier = 2
): {
  upper: (number | null)[];
  middle: (number | null)[];
  lower: (number | null)[];
} {
  const middle = calculateSMA(values, period);
  const upper: (number | null)[] = new Array(values.length).fill(null);
  const lower: (number | null)[] = new Array(values.length).fill(null);

  for (let i = period - 1; i < values.length; i++) {
    const mean = middle[i];
    if (mean === null) continue;
    let varianceSum = 0;
    for (let j = i - period + 1; j <= i; j++) {
      const diff = values[j] - mean;
      varianceSum += diff * diff;
    }
    const stdDev = Math.sqrt(varianceSum / period);
    upper[i] = Number((mean + stdDevMultiplier * stdDev).toFixed(4));
    lower[i] = Number((mean - stdDevMultiplier * stdDev).toFixed(4));
  }

  return { upper, middle, lower };
}

export function calculateRSI(values: number[], period = 14): (number | null)[] {
  if (period <= 0 || values.length <= period) {
    return values.map(() => null);
  }
  const result: (number | null)[] = new Array(values.length).fill(null);
  let gainSum = 0;
  let lossSum = 0;

  for (let i = 1; i <= period; i++) {
    const delta = values[i] - values[i - 1];
    if (delta >= 0) gainSum += delta;
    else lossSum += Math.abs(delta);
  }

  let avgGain = gainSum / period;
  let avgLoss = lossSum / period;

  const firstRs = avgLoss === 0 ? 100 : avgGain / avgLoss;
  result[period] = Number((avgLoss === 0 ? 100 : 100 - 100 / (1 + firstRs)).toFixed(2));

  for (let i = period + 1; i < values.length; i++) {
    const delta = values[i] - values[i - 1];
    const gain = delta > 0 ? delta : 0;
    const loss = delta < 0 ? Math.abs(delta) : 0;

    avgGain = (avgGain * (period - 1) + gain) / period;
    avgLoss = (avgLoss * (period - 1) + loss) / period;

    if (avgLoss === 0) {
      result[i] = 100;
    } else {
      const rs = avgGain / avgLoss;
      result[i] = Number((100 - 100 / (1 + rs)).toFixed(2));
    }
  }
  return result;
}

export function calculateMACD(
  values: number[],
  fastPeriod = 12,
  slowPeriod = 26,
  signalPeriod = 9
): {
  macd: (number | null)[];
  signal: (number | null)[];
  histogram: (number | null)[];
} {
  const fastEma = calculateEMA(values, fastPeriod);
  const slowEma = calculateEMA(values, slowPeriod);
  const macd: (number | null)[] = values.map((_, i) => {
    if (fastEma[i] === null || slowEma[i] === null) return null;
    return Number((fastEma[i]! - slowEma[i]!).toFixed(4));
  });

  const validMacdValues: number[] = [];
  const validIndices: number[] = [];
  macd.forEach((val, idx) => {
    if (val !== null) {
      validMacdValues.push(val);
      validIndices.push(idx);
    }
  });

  const signalOnValid = calculateEMA(validMacdValues, signalPeriod);
  const signal: (number | null)[] = new Array(values.length).fill(null);
  const histogram: (number | null)[] = new Array(values.length).fill(null);

  validIndices.forEach((origIdx, validIdx) => {
    const sig = signalOnValid[validIdx];
    if (sig !== null && macd[origIdx] !== null) {
      signal[origIdx] = Number(sig.toFixed(4));
      histogram[origIdx] = Number((macd[origIdx]! - sig).toFixed(4));
    }
  });

  return { macd, signal, histogram };
}

export function calculateStochastic(
  bars: OHLCVBar[],
  kPeriod = 14,
  kSmooth = 3,
  dPeriod = 3
): {
  k: (number | null)[];
  d: (number | null)[];
} {
  const len = bars.length;
  if (kPeriod <= 0 || kSmooth <= 0 || dPeriod <= 0 || len < kPeriod) {
    return {
      k: new Array(len).fill(null),
      d: new Array(len).fill(null),
    };
  }

  const rawK: (number | null)[] = new Array(len).fill(null);
  for (let i = kPeriod - 1; i < len; i++) {
    let highestHigh = -Infinity;
    let lowestLow = Infinity;
    for (let j = i - kPeriod + 1; j <= i; j++) {
      if (bars[j].high > highestHigh) highestHigh = bars[j].high;
      if (bars[j].low < lowestLow) lowestLow = bars[j].low;
    }
    const span = highestHigh - lowestLow;
    if (span <= 0) {
      rawK[i] = 50;
    } else {
      const pct = ((bars[i].close - lowestLow) / span) * 100;
      rawK[i] = Number(Math.max(0, Math.min(100, pct)).toFixed(2));
    }
  }

  const validRawValues: number[] = [];
  const validRawIndices: number[] = [];
  rawK.forEach((val, idx) => {
    if (val !== null) {
      validRawValues.push(val);
      validRawIndices.push(idx);
    }
  });

  const smoothedKOnValid = calculateSMA(validRawValues, kSmooth);
  const k: (number | null)[] = new Array(len).fill(null);
  const validKValues: number[] = [];
  const validKIndices: number[] = [];

  validRawIndices.forEach((origIdx, validIdx) => {
    const val = smoothedKOnValid[validIdx];
    if (val !== null) {
      const rounded = Number(Math.max(0, Math.min(100, val)).toFixed(2));
      k[origIdx] = rounded;
      validKValues.push(rounded);
      validKIndices.push(origIdx);
    }
  });

  const dOnValid = calculateSMA(validKValues, dPeriod);
  const d: (number | null)[] = new Array(len).fill(null);
  validKIndices.forEach((origIdx, validIdx) => {
    const val = dOnValid[validIdx];
    if (val !== null) {
      d[origIdx] = Number(Math.max(0, Math.min(100, val)).toFixed(2));
    }
  });

  return { k, d };
}

export function calculateATR(bars: OHLCVBar[], period = 14): number | null {
  if (bars.length <= period) return null;
  const trueRanges: number[] = [];
  for (let i = 1; i < bars.length; i++) {
    const curr = bars[i];
    const prev = bars[i - 1];
    const tr = Math.max(
      curr.high - curr.low,
      Math.abs(curr.high - prev.close),
      Math.abs(curr.low - prev.close)
    );
    trueRanges.push(tr);
  }
  let atr = trueRanges.slice(0, period).reduce((acc, v) => acc + v, 0) / period;
  for (let i = period; i < trueRanges.length; i++) {
    atr = (atr * (period - 1) + trueRanges[i]) / period;
  }
  return Number(atr.toFixed(4));
}

export function calculatePivotLevels(bars: OHLCVBar[]): {
  s2: number;
  s1: number;
  pivot: number;
  r1: number;
  r2: number;
} {
  if (bars.length === 0) {
    return { s2: 0, s1: 0, pivot: 0, r1: 0, r2: 0 };
  }
  const ref = bars.length >= 2 ? bars[bars.length - 2] : bars[bars.length - 1];
  const pivot = (ref.high + ref.low + ref.close) / 3;
  const r1 = 2 * pivot - ref.low;
  const s1 = 2 * pivot - ref.high;
  const r2 = pivot + (ref.high - ref.low);
  const s2 = pivot - (ref.high - ref.low);
  return {
    s2: Number(s2.toFixed(2)),
    s1: Number(s1.toFixed(2)),
    pivot: Number(pivot.toFixed(2)),
    r1: Number(r1.toFixed(2)),
    r2: Number(r2.toFixed(2)),
  };
}

export function computeTechnicalSummary(bars: OHLCVBar[]): TechnicalSummary {
  const closes = bars.map((b) => b.close);
  const lastClose = closes[closes.length - 1] ?? 0;

  const sma20Series = calculateSMA(closes, 20);
  const sma50Series = calculateSMA(closes, 50);
  const ema200Series = calculateEMA(closes, 200);
  const bb = calculateBollingerBands(closes, 20, 2);
  const rsiSeries = calculateRSI(closes, 14);
  const stochSeries = calculateStochastic(bars, 14, 3, 3);
  const macdSeries = calculateMACD(closes);

  const lastIdx = closes.length - 1;
  const rsi14 = rsiSeries[lastIdx] ?? null;
  const stochK = stochSeries.k[lastIdx] ?? null;
  const stochD = stochSeries.d[lastIdx] ?? null;
  const macdLine = macdSeries.macd[lastIdx] ?? null;
  const macdSignalLine = macdSeries.signal[lastIdx] ?? null;
  const macdHistogram = macdSeries.histogram[lastIdx] ?? null;
  const sma20 = sma20Series[lastIdx] ?? null;
  const sma50 = sma50Series[lastIdx] ?? null;
  const ema200 = ema200Series[lastIdx] ?? null;
  const bbUpper = bb.upper[lastIdx] ?? null;
  const bbMiddle = bb.middle[lastIdx] ?? null;
  const bbLower = bb.lower[lastIdx] ?? null;
  const atr14 = calculateATR(bars, 14);
  const pivots = calculatePivotLevels(bars);

  let rsiSignal: 'Sobrecompra' | 'Sobreventa' | 'Neutral' = 'Neutral';
  if (rsi14 !== null) {
    if (rsi14 >= 70) rsiSignal = 'Sobrecompra';
    else if (rsi14 <= 30) rsiSignal = 'Sobreventa';
  }

  let stochSignal: 'Sobrecompra' | 'Sobreventa' | 'Neutral' = 'Neutral';
  if (stochK !== null) {
    if (stochK >= 80) stochSignal = 'Sobrecompra';
    else if (stochK <= 20) stochSignal = 'Sobreventa';
  }

  let macdTrend: 'Alcista' | 'Bajista' | 'Neutral' = 'Neutral';
  if (macdLine !== null && macdSignalLine !== null) {
    if (macdLine > macdSignalLine) macdTrend = 'Alcista';
    else if (macdLine < macdSignalLine) macdTrend = 'Bajista';
  }

  // Tally signal votes across computed indicators
  let buyCount = 0;
  let neutralCount = 0;
  let sellCount = 0;

  const vote = (dir: 'buy' | 'sell' | 'neutral') => {
    if (dir === 'buy') buyCount++;
    else if (dir === 'sell') sellCount++;
    else neutralCount++;
  };

  // 1. Price vs SMA 20
  if (sma20 !== null) vote(lastClose > sma20 ? 'buy' : lastClose < sma20 ? 'sell' : 'neutral');
  // 2. Price vs SMA 50
  if (sma50 !== null) vote(lastClose > sma50 ? 'buy' : lastClose < sma50 ? 'sell' : 'neutral');
  // 3. Price vs EMA 200
  if (ema200 !== null) vote(lastClose > ema200 ? 'buy' : lastClose < ema200 ? 'sell' : 'neutral');
  // 4. SMA 20 vs SMA 50
  if (sma20 !== null && sma50 !== null) vote(sma20 > sma50 ? 'buy' : sma20 < sma50 ? 'sell' : 'neutral');
  // 5. RSI (14)
  if (rsi14 !== null) {
    if (rsi14 < 30) vote('buy'); // oversold bounce signal
    else if (rsi14 > 70) vote('sell'); // overbought signal
    else if (rsi14 >= 55) vote('buy');
    else if (rsi14 <= 45) vote('sell');
    else vote('neutral');
  }
  // 6. Stochastic (14, 3, 3)
  if (stochK !== null) {
    if (stochK <= 20) vote('buy'); // oversold zone
    else if (stochK >= 80) vote('sell'); // overbought zone
    else if (stochD !== null && stochK > stochD) vote('buy');
    else if (stochD !== null && stochK < stochD) vote('sell');
    else vote('neutral');
  }
  // 7. MACD
  if (macdLine !== null && macdSignalLine !== null) {
    vote(macdLine > macdSignalLine ? 'buy' : macdLine < macdSignalLine ? 'sell' : 'neutral');
  }
  // 8. Bollinger Position
  if (bbUpper !== null && bbLower !== null) {
    if (lastClose <= bbLower) vote('buy');
    else if (lastClose >= bbUpper) vote('sell');
    else vote('neutral');
  }

  const net = buyCount - sellCount;
  let overallSignal: TechnicalSignalLabel = 'Neutral';
  if (net >= 4) overallSignal = 'Compra Fuerte';
  else if (net >= 2) overallSignal = 'Compra';
  else if (net <= -4) overallSignal = 'Venta Fuerte';
  else if (net <= -2) overallSignal = 'Venta';

  return {
    rsi14,
    rsiSignal,
    stochK,
    stochD,
    stochSignal,
    macdLine,
    macdSignalLine,
    macdHistogram,
    macdTrend,
    sma20,
    sma50,
    ema200,
    bbUpper,
    bbMiddle,
    bbLower,
    atr14,
    pivots,
    buyCount,
    neutralCount,
    sellCount,
    overallSignal,
  };
}

export function detectSupportResistanceLevels(
  bars: OHLCVBar[],
  maxLevelsPerSide = 2
): {
  supports: SupportResistanceLevel[];
  resistances: SupportResistanceLevel[];
  periodHigh: number | null;
  periodLow: number | null;
} {
  if (!bars || bars.length < 3 || maxLevelsPerSide <= 0) {
    return { supports: [], resistances: [], periodHigh: null, periodLow: null };
  }

  let periodHigh = -Infinity;
  let periodLow = Infinity;
  for (const b of bars) {
    if (b.high > periodHigh) periodHigh = b.high;
    if (b.low < periodLow) periodLow = b.low;
  }

  const refClose = bars[bars.length - 1].close;
  const decimals = refClose < 5 ? 4 : 2;
  const round = (v: number) => Number(v.toFixed(decimals));
  const span = Math.max(0.0001, periodHigh - periodLow);
  // Cluster prices that sit within ~2.2% of the visible range (or 0.25% of price)
  const clusterTol = Math.max(span * 0.028, refClose * 0.0025);
  const minSeparation = Math.max(span * 0.06, refClose * 0.004);

  const swingRadius = bars.length < 18 ? 1 : 2;
  interface Candidate {
    price: number;
    score: number;
  }
  const swingHighs: Candidate[] = [];
  const swingLows: Candidate[] = [];

  for (let i = swingRadius; i < bars.length - swingRadius; i++) {
    let isSwingHigh = true;
    let isSwingLow = true;
    for (let j = 1; j <= swingRadius; j++) {
      if (bars[i].high < bars[i - j].high || bars[i].high < bars[i + j].high) {
        isSwingHigh = false;
      }
      if (bars[i].low > bars[i - j].low || bars[i].low > bars[i + j].low) {
        isSwingLow = false;
      }
    }
    const recencyWeight = 1 + (i / bars.length) * 0.45;
    if (isSwingHigh) swingHighs.push({ price: bars[i].high, score: recencyWeight });
    if (isSwingLow) swingLows.push({ price: bars[i].low, score: recencyWeight });
  }

  // Always include period extrema as structural anchors
  swingHighs.push({ price: periodHigh, score: 1.6 });
  swingLows.push({ price: periodLow, score: 1.6 });

  const clusterCandidates = (cands: Candidate[]) => {
    const clusters: Array<{ sumPrice: number; totalWeight: number; touches: number }> = [];
    for (const c of cands) {
      let matched = false;
      for (const cl of clusters) {
        const avg = cl.sumPrice / cl.totalWeight;
        if (Math.abs(c.price - avg) <= clusterTol) {
          cl.sumPrice += c.price * c.score;
          cl.totalWeight += c.score;
          cl.touches += 1;
          matched = true;
          break;
        }
      }
      if (!matched) {
        clusters.push({ sumPrice: c.price * c.score, totalWeight: c.score, touches: 1 });
      }
    }
    return clusters.map((cl) => ({
      price: round(cl.sumPrice / cl.totalWeight),
      weight: cl.totalWeight,
      touches: cl.touches,
    }));
  };

  const allClusters = clusterCandidates([...swingHighs, ...swingLows]);

  const pickLevels = (
    candidates: Array<{ price: number; weight: number; touches: number }>,
    kind: 'support' | 'resistance'
  ): SupportResistanceLevel[] => {
    // Sort by proximity to refClose first, while preferring strong multi-touch levels
    const sorted = [...candidates].sort((a, b) => {
      const distA = Math.abs(a.price - refClose);
      const distB = Math.abs(b.price - refClose);
      return distA - distB;
    });

    const chosen: Array<{ price: number; weight: number; touches: number }> = [];
    for (const c of sorted) {
      if (chosen.some((ex) => Math.abs(ex.price - c.price) < minSeparation)) continue;
      chosen.push(c);
      if (chosen.length >= maxLevelsPerSide) break;
    }

    // Ensure final ordering: S1 closest below close -> S2 deeper; R1 closest above close -> R2 higher
    chosen.sort((a, b) => (kind === 'support' ? b.price - a.price : a.price - b.price));

    return chosen.map((c, idx) => ({
      id: `auto-${kind}-${idx + 1}`,
      label: `${kind === 'support' ? 'S' : 'R'}${idx + 1}`,
      price: c.price,
      kind,
      touches: c.touches,
      isManual: false,
    }));
  };

  const supportPool = allClusters.filter((c) => c.price <= refClose);
  const resistancePool = allClusters.filter((c) => c.price > refClose);

  // If price is right at period high or period low, still include structural fallback
  if (supportPool.length === 0) {
    supportPool.push({ price: round(periodLow), weight: 1, touches: 1 });
  }
  if (resistancePool.length === 0) {
    resistancePool.push({ price: round(periodHigh), weight: 1, touches: 1 });
  }

  return {
    supports: pickLevels(supportPool, 'support'),
    resistances: pickLevels(resistancePool, 'resistance'),
    periodHigh: round(periodHigh),
    periodLow: round(periodLow),
  };
}
