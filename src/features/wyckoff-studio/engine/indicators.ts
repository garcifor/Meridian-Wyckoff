import type {
  CandleSignal,
  CandleSignalsAnalysis,
  PnFColumn,
  PnFProjection,
  PnFResult,
  RangeFootprints,
  SotEvent,
  VolumeProfileBin,
  VolumeProfileResult,
  VwapMode,
  WeisWaveBar,
  WeisWaveResult,
  WeisWaveSegment,
  WyckoffBias,
  WyckoffCandle,
} from '../types';

export function computeATR(candles: WyckoffCandle[], period = 14): number[] {
  const atr = new Array<number>(candles.length).fill(0);
  if (!candles.length) return atr;
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const prevClose = i > 0 ? candles[i - 1].close : c.open;
    const tr = Math.max(
      c.high - c.low,
      Math.abs(c.high - prevClose),
      Math.abs(c.low - prevClose)
    );
    if (i < period) {
      sum += tr;
      atr[i] = sum / (i + 1);
    } else {
      atr[i] = (atr[i - 1] * (period - 1) + tr) / period;
    }
  }
  return atr;
}

export function computeVolumeMA(candles: WyckoffCandle[], period = 20): number[] {
  const vma = new Array<number>(candles.length).fill(0);
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].volume || 0;
    if (i >= period) sum -= candles[i - period].volume || 0;
    vma[i] = sum / Math.min(i + 1, period);
  }
  return vma;
}

export function analyzeCandleSignals(candles: WyckoffCandle[]): CandleSignalsAnalysis {
  const n = candles.length;
  const atr = computeATR(candles, 14);
  const vma = computeVolumeMA(candles, 20);
  const signals: CandleSignal[] = new Array(n).fill(null).map(() => ({
    sosBar: false,
    sowBar: false,
    noSupply: false,
    noDemand: false,
    climax: false,
    effortDivergence: false,
    controlShift: null,
    effortState: 'neutral',
  }));

  let lastIntent: { dir: 'bull' | 'bear'; idx: number; high: number; low: number } | null = null;

  for (let i = 0; i < n; i++) {
    const c = candles[i];
    const spread = Math.max(1e-9, c.high - c.low);
    const body = Math.abs(c.close - c.open);
    const closePos = (c.close - c.low) / spread;
    const isBull = c.close > c.open;
    const isBear = c.close < c.open;
    const avgRange = Math.max(1e-9, atr[i]);
    const avgVol = Math.max(1e-9, vma[i]);
    const relRange = spread / avgRange;
    const relVol = (c.volume || 0) / avgVol;
    const s = signals[i];

    if (relVol >= 1.95) s.climax = true;

    if ((relVol >= 1.4 && relRange >= 1.25) || (relVol <= 0.7 && relRange <= 0.8)) {
      s.effortState = 'harmony';
    } else if (relVol >= 1.55 && relRange <= 0.82) {
      s.effortState = 'divergence';
      s.effortDivergence = true;
    } else if (relVol <= 0.65 && relRange >= 1.45) {
      s.effortState = 'divergence';
    }

    if (isBull && relRange >= 1.28 && body / spread >= 0.48 && closePos >= 0.66 && relVol >= 1.2) {
      s.sosBar = true;
    }

    if (isBear && relRange >= 1.28 && body / spread >= 0.48 && closePos <= 0.34 && relVol >= 1.2) {
      s.sowBar = true;
    }

    if (i >= 2) {
      const vPrev1 = candles[i - 1].volume || 0;
      const vPrev2 = candles[i - 2].volume || 0;
      const lowerThanPrev2 = (c.volume || 0) < vPrev1 && (c.volume || 0) < vPrev2;
      if (lowerThanPrev2 && relRange <= 0.9) {
        if (isBear) s.noSupply = true;
        else if (isBull) s.noDemand = true;
      }
    }

    if (lastIntent) {
      if (
        lastIntent.dir === 'bull' &&
        isBear &&
        c.close < lastIntent.low &&
        (s.sowBar || relRange >= 1.05)
      ) {
        s.controlShift = 'bear';
        lastIntent = { dir: 'bear', idx: i, high: c.high, low: c.low };
      } else if (
        lastIntent.dir === 'bear' &&
        isBull &&
        c.close > lastIntent.high &&
        (s.sosBar || relRange >= 1.05)
      ) {
        s.controlShift = 'bull';
        lastIntent = { dir: 'bull', idx: i, high: c.high, low: c.low };
      }
    }

    if (s.sosBar) {
      lastIntent = { dir: 'bull', idx: i, high: c.high, low: c.low };
    } else if (s.sowBar) {
      lastIntent = { dir: 'bear', idx: i, high: c.high, low: c.low };
    }
  }

  return { signals, atr, vma };
}

export function computeWeisWave(candles: WyckoffCandle[], atrMultiplier = 1.8): WeisWaveResult {
  const n = candles.length;
  if (!n) return { bars: [], waves: [] };

  const atr = computeATR(candles, 14);
  const bars: WeisWaveBar[] = new Array(n);
  const waves: WeisWaveSegment[] = [];

  let dir = candles[0].close >= candles[0].open ? 1 : -1;
  let extremePrice = dir === 1 ? candles[0].high : candles[0].low;
  let extremeIdx = 0;

  const pivots: Array<{ idx: number; price: number; dir: number }> = [
    { idx: 0, price: dir === 1 ? candles[0].low : candles[0].high, dir: -dir },
  ];

  for (let i = 1; i < n; i++) {
    const c = candles[i];
    const threshold = Math.max(1e-9, atr[i] * atrMultiplier);

    if (dir === 1) {
      if (c.high >= extremePrice) {
        extremePrice = c.high;
        extremeIdx = i;
      } else if (extremePrice - c.low >= threshold) {
        pivots.push({ idx: extremeIdx, price: extremePrice, dir: 1 });
        dir = -1;
        extremePrice = c.low;
        extremeIdx = i;
      }
    } else {
      if (c.low <= extremePrice) {
        extremePrice = c.low;
        extremeIdx = i;
      } else if (c.high - extremePrice >= threshold) {
        pivots.push({ idx: extremeIdx, price: extremePrice, dir: -1 });
        dir = 1;
        extremePrice = c.high;
        extremeIdx = i;
      }
    }
  }

  if (pivots[pivots.length - 1].idx !== n - 1) {
    pivots.push({
      idx: n - 1,
      price: dir === 1 ? candles[n - 1].high : candles[n - 1].low,
      dir,
    });
  }

  for (let p = 0; p < pivots.length - 1; p++) {
    const startIdx = p === 0 ? 0 : pivots[p].idx + 1;
    const endIdx = pivots[p + 1].idx;
    const waveDir: 'up' | 'down' = pivots[p + 1].dir === 1 ? 'up' : 'down';
    let cumVol = 0;
    for (let i = startIdx; i <= endIdx && i < n; i++) {
      cumVol += candles[i].volume || 0;
      bars[i] = {
        dir: waveDir,
        cumVol,
        isPeak: i === endIdx,
        waveIndex: waves.length,
      };
    }
    const priceDelta = Math.abs(pivots[p + 1].price - pivots[p].price);
    waves.push({
      waveIndex: waves.length,
      startIdx: pivots[p].idx,
      endIdx,
      startPrice: pivots[p].price,
      endPrice: pivots[p + 1].price,
      dir: waveDir,
      totalVol: cumVol,
      priceDelta,
      barsCount: Math.max(1, endIdx - startIdx + 1),
    });
  }

  for (let i = 0; i < n; i++) {
    if (!bars[i]) {
      bars[i] = { dir: 'up', cumVol: candles[i].volume || 0, isPeak: false, waveIndex: 0 };
    }
  }

  return { bars, waves };
}

export function detectSOT(waves: WeisWaveSegment[]): SotEvent[] {
  const events: SotEvent[] = [];
  const upWaves = waves.filter((w) => w.dir === 'up');
  const downWaves = waves.filter((w) => w.dir === 'down');

  for (let i = 2; i < upWaves.length; i++) {
    const w1 = upWaves[i - 2];
    const w2 = upWaves[i - 1];
    const w3 = upWaves[i];
    if (w2.endPrice > w1.endPrice && w3.endPrice > w2.endPrice) {
      const thrust1 = w2.endPrice - w1.endPrice;
      const thrust2 = w3.endPrice - w2.endPrice;
      if (thrust2 < thrust1 * 0.65 && w3.endIdx - w1.endIdx <= 45) {
        events.push({
          type: 'bear',
          idx: w3.endIdx,
          price: w3.endPrice,
          points: [
            { idx: w1.endIdx, price: w1.endPrice },
            { idx: w2.endIdx, price: w2.endPrice },
            { idx: w3.endIdx, price: w3.endPrice },
          ],
          volMode:
            w3.totalVol > w2.totalVol ? 'Divergencia (Oferta)' : 'Agotamiento (Sin demanda)',
        });
      }
    }
  }

  for (let i = 2; i < downWaves.length; i++) {
    const w1 = downWaves[i - 2];
    const w2 = downWaves[i - 1];
    const w3 = downWaves[i];
    if (w2.endPrice < w1.endPrice && w3.endPrice < w2.endPrice) {
      const thrust1 = w1.endPrice - w2.endPrice;
      const thrust2 = w2.endPrice - w3.endPrice;
      if (thrust2 < thrust1 * 0.65 && w3.endIdx - w1.endIdx <= 45) {
        events.push({
          type: 'bull',
          idx: w3.endIdx,
          price: w3.endPrice,
          points: [
            { idx: w1.endIdx, price: w1.endPrice },
            { idx: w2.endIdx, price: w2.endPrice },
            { idx: w3.endIdx, price: w3.endPrice },
          ],
          volMode:
            w3.totalVol > w2.totalVol ? 'Divergencia (Demanda)' : 'Agotamiento (Sin oferta)',
        });
      }
    }
  }

  return events;
}

export function computeVolumeProfile(
  candles: WyckoffCandle[],
  startIdx: number,
  endIdx: number,
  numBins = 40
): VolumeProfileResult | null {
  const s = Math.max(0, startIdx);
  const e = Math.min(candles.length - 1, endIdx);
  if (e < s || !candles.length) return null;

  let minP = Infinity;
  let maxP = -Infinity;
  for (let i = s; i <= e; i++) {
    if (candles[i].low < minP) minP = candles[i].low;
    if (candles[i].high > maxP) maxP = candles[i].high;
  }
  if (maxP <= minP) return null;

  const step = (maxP - minP) / numBins;
  const bins: VolumeProfileBin[] = new Array(numBins).fill(0).map((_, idx) => ({
    priceLow: minP + idx * step,
    priceHigh: minP + (idx + 1) * step,
    priceMid: minP + (idx + 0.5) * step,
    volume: 0,
    bullVol: 0,
    bearVol: 0,
    inValueArea: false,
  }));

  let totalVol = 0;
  for (let i = s; i <= e; i++) {
    const c = candles[i];
    const vol = c.volume || 0;
    totalVol += vol;
    const bStart = Math.max(0, Math.min(numBins - 1, Math.floor((c.low - minP) / step)));
    const bEnd = Math.max(0, Math.min(numBins - 1, Math.floor((c.high - minP) / step)));
    const span = Math.max(1, bEnd - bStart + 1);
    const share = vol / span;
    const isBull = c.close >= c.open;
    for (let b = bStart; b <= bEnd; b++) {
      bins[b].volume += share;
      if (isBull) bins[b].bullVol += share;
      else bins[b].bearVol += share;
    }
  }

  let pocIdx = 0;
  let maxBinVol = -1;
  for (let b = 0; b < numBins; b++) {
    if (bins[b].volume > maxBinVol) {
      maxBinVol = bins[b].volume;
      pocIdx = b;
    }
  }

  const targetVol = totalVol * 0.7;
  let accVol = bins[pocIdx].volume;
  bins[pocIdx].inValueArea = true;
  let up = pocIdx + 1;
  let down = pocIdx - 1;

  while (accVol < targetVol && (up < numBins || down >= 0)) {
    const upVol = up < numBins ? bins[up].volume : -1;
    const downVol = down >= 0 ? bins[down].volume : -1;
    if (upVol >= downVol && up < numBins) {
      bins[up].inValueArea = true;
      accVol += upVol;
      up++;
    } else if (down >= 0) {
      bins[down].inValueArea = true;
      accVol += downVol;
      down--;
    } else {
      break;
    }
  }

  const vahIdx = Math.min(numBins - 1, up - 1);
  const valIdx = Math.max(0, down + 1);

  return {
    bins,
    maxBinVol,
    totalVol,
    vpoc: bins[pocIdx].priceMid,
    vpocIdx: pocIdx,
    vah: bins[vahIdx].priceHigh,
    val: bins[valIdx].priceLow,
    startIdx: s,
    endIdx: e,
  };
}

export function computeVWAP(candles: WyckoffCandle[], mode: VwapMode = 'weekly'): Array<number | null> {
  const vwap = new Array<number | null>(candles.length).fill(null);
  let cumPV = 0;
  let cumV = 0;
  let lastBucket: string | null = null;

  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const d = new Date(c.time * 1000);
    let bucket = 'all';
    if (mode === 'session') {
      bucket = `${d.getUTCFullYear()}-${d.getUTCMonth()}-${d.getUTCDate()}`;
    } else if (mode === 'weekly') {
      const jan1 = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
      const week = Math.floor(((d.getTime() - jan1.getTime()) / 86400000 + jan1.getUTCDay()) / 7);
      bucket = `${d.getUTCFullYear()}-W${week}`;
    } else if (mode === 'monthly') {
      bucket = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    }

    if (bucket !== lastBucket) {
      cumPV = 0;
      cumV = 0;
      lastBucket = bucket;
    }

    const typical = (c.high + c.low + c.close) / 3;
    const vol = Math.max(1e-6, c.volume || 1);
    cumPV += typical * vol;
    cumV += vol;
    vwap[i] = cumPV / cumV;
  }
  return vwap;
}

export function computePointAndFigure(
  candles: WyckoffCandle[],
  customBoxSize: number | null = null,
  reversal = 3
): PnFResult {
  if (!candles || candles.length < 5) return { columns: [], boxSize: 1, reversal };

  let boxSize = customBoxSize;
  if (!boxSize || boxSize <= 0) {
    const atr = computeATR(candles, 14);
    const meanAtr = atr.reduce((a, b) => a + b, 0) / atr.length;
    const raw = Math.max(1e-5, meanAtr * 0.65);
    const mag = Math.pow(10, Math.floor(Math.log10(raw)));
    const norm = raw / mag;
    const nice = norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10;
    boxSize = Number((nice * mag).toFixed(6));
  }

  const floorBox = (p: number) => Math.floor(p / boxSize!) * boxSize!;
  const ceilBox = (p: number) => Math.ceil(p / boxSize!) * boxSize!;

  const columns: PnFColumn[] = [];
  const firstPrice = floorBox(candles[0].close);
  let curCol: PnFColumn = {
    type: 'X',
    startBox: firstPrice,
    endBox: firstPrice,
    startIdx: 0,
    endIdx: 0,
    time: candles[0].time,
  };

  for (let i = 1; i < candles.length; i++) {
    const c = candles[i];
    if (curCol.type === 'X') {
      const highBox = floorBox(c.high);
      const lowBox = ceilBox(c.low);
      if (highBox >= curCol.endBox + boxSize) {
        curCol.endBox = highBox;
        curCol.endIdx = i;
      } else if (curCol.endBox - lowBox >= reversal * boxSize) {
        columns.push(curCol);
        curCol = {
          type: 'O',
          startBox: curCol.endBox - boxSize,
          endBox: lowBox,
          startIdx: i,
          endIdx: i,
          time: c.time,
        };
      }
    } else {
      const lowBox = ceilBox(c.low);
      const highBox = floorBox(c.high);
      if (lowBox <= curCol.endBox - boxSize) {
        curCol.endBox = lowBox;
        curCol.endIdx = i;
      } else if (highBox - curCol.endBox >= reversal * boxSize) {
        columns.push(curCol);
        curCol = {
          type: 'X',
          startBox: curCol.endBox + boxSize,
          endBox: highBox,
          startIdx: i,
          endIdx: i,
          time: c.time,
        };
      }
    }
  }
  columns.push(curCol);

  return { columns, boxSize, reversal };
}

export function computePnFProjection(params: {
  columnsCount: number;
  boxSize: number;
  reversal: number;
  lpsPrice: number;
  extremePrice: number;
  direction: 'up' | 'down';
}): PnFProjection {
  const move = params.columnsCount * params.boxSize * params.reversal;
  const sign = params.direction === 'down' ? -1 : 1;
  return {
    columnsCount: params.columnsCount,
    move,
    classicTarget: params.lpsPrice + sign * move,
    moderateTarget: params.extremePrice + sign * move,
  };
}

export function evaluateRangeFootprints(
  candles: WyckoffCandle[],
  range: { startIdx: number; endIdx: number; top: number; bottom: number } | null,
  weisResult: WeisWaveResult | null
): RangeFootprints | null {
  if (!candles.length || !range) return null;
  const s = Math.max(0, Math.min(range.startIdx, range.endIdx));
  const e = Math.min(candles.length - 1, Math.max(range.startIdx, range.endIdx));
  if (e - s < 6) return null;

  const slice = candles.slice(s, e + 1);
  const mid = Math.floor(slice.length / 2);

  const firstHalfVol =
    slice.slice(0, mid).reduce((a, c) => a + (c.volume || 0), 0) / Math.max(1, mid);
  const secondHalfVol =
    slice.slice(mid).reduce((a, c) => a + (c.volume || 0), 0) /
    Math.max(1, slice.length - mid);
  const volChangePct =
    firstHalfVol > 0 ? ((secondHalfVol - firstHalfVol) / firstHalfVol) * 100 : 0;

  const avgVol = slice.reduce((a, c) => a + (c.volume || 0), 0) / slice.length;
  const volSpikes = slice.filter((c) => (c.volume || 0) > avgVol * 1.65).length;

  let volBias: -1 | 0 | 1 = 0;
  let volSummary = 'Volumen equilibrado en el rango';
  if (volChangePct <= -12) {
    volBias = 1;
    volSummary = `Volumen decreciente (${volChangePct.toFixed(0)}%) — huella clásica de absorción (Acumulación)`;
  } else if (volChangePct >= 10 || volSpikes >= Math.max(3, Math.floor(slice.length * 0.14))) {
    volBias = -1;
    volSummary = `Volumen alto / con ${volSpikes} picos inusuales (${
      volChangePct >= 0 ? '+' : ''
    }${volChangePct.toFixed(0)}%) — huella de Distribución`;
  }

  let upWaveVol = 0;
  let downWaveVol = 0;
  if (weisResult?.waves) {
    for (const w of weisResult.waves) {
      if (w.endIdx >= s && w.startIdx <= e) {
        if (w.dir === 'up') upWaveVol += w.totalVol;
        else downWaveVol += w.totalVol;
      }
    }
  }
  const totalW = upWaveVol + downWaveVol;
  const weisUpPct = totalW > 0 ? (upWaveVol / totalW) * 100 : 50;
  let weisBias: -1 | 0 | 1 = 0;
  let weisSummary = `Ondas Weis equilibradas (${weisUpPct.toFixed(0)}% alcistas)`;
  if (weisUpPct >= 55) {
    weisBias = 1;
    weisSummary = `Predominan ondas alcistas (${weisUpPct.toFixed(0)}% vs ${(
      100 - weisUpPct
    ).toFixed(0)}%) — presión compradora`;
  } else if (weisUpPct <= 45) {
    weisBias = -1;
    weisSummary = `Predominan ondas bajistas (${(100 - weisUpPct).toFixed(
      0
    )}% vs ${weisUpPct.toFixed(0)}%) — presión vendedora`;
  }

  let bullSpread = 0;
  let bullCount = 0;
  let bearSpread = 0;
  let bearCount = 0;
  for (const c of slice) {
    const sp = Math.abs(c.close - c.open);
    if (c.close >= c.open) {
      bullSpread += sp;
      bullCount++;
    } else {
      bearSpread += sp;
      bearCount++;
    }
  }
  const avgBullBody = bullCount ? bullSpread / bullCount : 0;
  const avgBearBody = bearCount ? bearSpread / bearCount : 0;
  const spreadRatio = avgBearBody > 0 ? avgBullBody / avgBearBody : 1;

  const topBreaks = slice.filter((c) => c.high > range.top).length;
  const bottomBreaks = slice.filter((c) => c.low < range.bottom).length;

  const lastClose = candles[Math.min(candles.length - 1, e)].close;
  const rangeH = Math.max(1e-9, range.top - range.bottom);
  const pricePosPct = ((lastClose - range.bottom) / rangeH) * 100;

  return {
    barsInRange: slice.length,
    volChangePct,
    volSpikes,
    volBias,
    volSummary,
    weisUpPct,
    weisBias,
    weisSummary,
    spreadRatio,
    topBreaks,
    bottomBreaks,
    pricePosPct,
  };
}

function computeEMA(values: number[], period: number): number[] {
  const out = new Array<number>(values.length).fill(0);
  if (!values.length) return out;
  const k = 2 / (period + 1);
  out[0] = values[0];
  for (let i = 1; i < values.length; i++) {
    out[i] = values[i] * k + out[i - 1] * (1 - k);
  }
  return out;
}

export function analyzeMacroTrend(
  candles: WyckoffCandle[],
  tfLabel = 'Superior'
): { bias: WyckoffBias; tfLabel: string; summary: string } {
  if (!candles || candles.length < 20) {
    return {
      bias: 'neutral',
      tfLabel,
      summary: `Datos insuficientes en marco ${tfLabel}; sesgo macro neutral.`,
    };
  }
  const closes = candles.map((c) => c.close);
  const ema20 = computeEMA(closes, 20);
  const ema50 = computeEMA(closes, Math.min(50, Math.floor(candles.length * 0.6)));
  const last = candles.length - 1;
  const prevRef = Math.max(0, last - 12);

  const weis = computeWeisWave(candles, 1.8);
  const recentWaves = weis.waves.slice(-6);
  const highs = recentWaves.filter((w) => w.dir === 'up').map((w) => w.endPrice);
  const lows = recentWaves.filter((w) => w.dir === 'down').map((w) => w.endPrice);

  let score = 0;
  if (closes[last] > ema20[last] && ema20[last] > ema50[last]) score += 2;
  else if (closes[last] < ema20[last] && ema20[last] < ema50[last]) score -= 2;

  if (ema20[last] > ema20[prevRef]) score += 1;
  else if (ema20[last] < ema20[prevRef]) score -= 1;

  if (highs.length >= 2 && highs[highs.length - 1] > highs[highs.length - 2]) score += 1;
  else if (highs.length >= 2 && highs[highs.length - 1] < highs[highs.length - 2]) score -= 1;

  if (lows.length >= 2 && lows[lows.length - 1] > lows[lows.length - 2]) score += 1;
  else if (lows.length >= 2 && lows[lows.length - 1] < lows[lows.length - 2]) score -= 1;

  if (score >= 2) {
    return {
      bias: 'comprador',
      tfLabel,
      summary: `Marco ${tfLabel} alcista (precio sobre medias y secuencia creciente): priorizar largos.`,
    };
  }
  if (score <= -2) {
    return {
      bias: 'vendedor',
      tfLabel,
      summary: `Marco ${tfLabel} bajista (precio bajo medias y máximos/mínimos decrecientes): priorizar cortos.`,
    };
  }
  return {
    bias: 'neutral',
    tfLabel,
    summary: `Marco ${tfLabel} en equilibrio/lateral: esperar desequilibrio claro en extremos.`,
  };
}
