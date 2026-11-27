import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateSMA,
  calculateEMA,
  calculateBollingerBands,
  calculateRSI,
  calculateMACD,
  calculateStochastic,
  computeTechnicalSummary,
  detectSupportResistanceLevels,
} from '../../utils/technicalAnalysis';
import type { OHLCVBar } from '../../types/market';

test('calculateSMA and calculateEMA compute exact values', () => {
  const values = [10, 11, 12, 13, 14, 15];
  const sma3 = calculateSMA(values, 3);
  assert.deepEqual(sma3, [null, null, 11, 12, 13, 14]);

  const ema3 = calculateEMA(values, 3);
  assert.equal(ema3[0], null);
  assert.equal(ema3[1], null);
  assert.equal(ema3[2], 11);
  // k = 2 / (3 + 1) = 0.5 -> ema[3] = 13*0.5 + 11*0.5 = 12
  assert.equal(ema3[3], 12);
  assert.equal(ema3[4], 13);
});

test('calculateBollingerBands maintains upper >= middle >= lower', () => {
  const values = Array.from({ length: 30 }, (_, i) => 100 + Math.sin(i) * 4);
  const bb = calculateBollingerBands(values, 20, 2);
  assert.equal(bb.middle[18], null);
  assert.notEqual(bb.middle[19], null);
  for (let i = 19; i < values.length; i++) {
    assert.ok(bb.upper[i]! >= bb.middle[i]!);
    assert.ok(bb.middle[i]! >= bb.lower[i]!);
  }
});

test('calculateRSI stays bounded [0, 100] and detects uptrend/downtrend', () => {
  const uptrend = Array.from({ length: 25 }, (_, i) => 100 + i * 2);
  const rsiUp = calculateRSI(uptrend, 14);
  assert.equal(rsiUp[14], 100);

  const downtrend = Array.from({ length: 25 }, (_, i) => 200 - i * 2);
  const rsiDown = calculateRSI(downtrend, 14);
  assert.equal(rsiDown[24], 0);
});

test('calculateMACD and computeTechnicalSummary evaluate series cleanly', () => {
  const bars: OHLCVBar[] = Array.from({ length: 220 }, (_, i) => {
    const close = 100 + i * 0.4 + Math.sin(i / 4) * 1.5;
    return {
      time: `2026-01-${String((i % 28) + 1).padStart(2, '0')}`,
      open: close - 0.5,
      high: close + 1.2,
      low: close - 1.1,
      close: Number(close.toFixed(2)),
      volume: 1000000 + i * 1000,
    };
  });
  const macd = calculateMACD(bars.map((b) => b.close));
  assert.notEqual(macd.macd[bars.length - 1], null);
  assert.notEqual(macd.signal[bars.length - 1], null);

  const summary = computeTechnicalSummary(bars);
  assert.ok(summary.rsi14 !== null);
  assert.ok(summary.sma20 !== null);
  assert.ok(summary.sma50 !== null);
  assert.ok(summary.ema200 !== null);
  assert.ok(summary.pivots.r1 > summary.pivots.pivot);
  assert.ok(summary.pivots.s1 < summary.pivots.pivot);
  assert.ok(summary.buyCount >= summary.sellCount);
});

test('detectSupportResistanceLevels computes period-scoped S/R levels ordered around close', () => {
  const waveBars: OHLCVBar[] = Array.from({ length: 40 }, (_, i) => {
    const swing = Math.sin(i / 2.2) * 8;
    const base = 100 + swing;
    return {
      time: `2026-10-${String((i % 30) + 1).padStart(2, '0')}`,
      open: Number((base - 0.5).toFixed(2)),
      high: Number((base + 2).toFixed(2)),
      low: Number((base - 2).toFixed(2)),
      close: Number(base.toFixed(2)),
      volume: 100000,
    };
  });
  // Last bar sits near midpoint
  waveBars[waveBars.length - 1] = {
    time: '2026-11-17',
    open: 99,
    high: 101,
    low: 98.5,
    close: 100,
    volume: 120000,
  };

  const fullSR = detectSupportResistanceLevels(waveBars, 2);
  assert.ok(fullSR.supports.length >= 1 && fullSR.supports.length <= 2);
  assert.ok(fullSR.resistances.length >= 1 && fullSR.resistances.length <= 2);
  assert.ok(fullSR.supports[0].price <= 100);
  assert.ok(fullSR.resistances[0].price > 100);
  if (fullSR.supports.length === 2) {
    assert.ok(fullSR.supports[0].price >= fullSR.supports[1].price);
  }
  if (fullSR.resistances.length === 2) {
    assert.ok(fullSR.resistances[0].price <= fullSR.resistances[1].price);
  }

  // Higher zoomed slice produces distinct S/R range
  const zoomedUptrendBars: OHLCVBar[] = Array.from({ length: 15 }, (_, i) => ({
    time: `2026-11-${String(i + 1).padStart(2, '0')}`,
    open: 140 + i,
    high: 143 + i,
    low: 138 + i,
    close: 141 + i,
    volume: 50000,
  }));
  zoomedUptrendBars[14].close = 148;
  const zoomedSR = detectSupportResistanceLevels(zoomedUptrendBars, 2);
  assert.ok(zoomedSR.supports[0].price >= 138);
  assert.ok(zoomedSR.resistances[0].price >= 149);
});

test('calculateStochastic stays bounded [0, 100], handles flat ranges, and integrates into TechnicalSummary', () => {
  const flatBars: OHLCVBar[] = Array.from({ length: 24 }, (_, i) => ({
    time: `2026-10-${String(i + 1).padStart(2, '0')}`,
    open: 50,
    high: 50,
    low: 50,
    close: 50,
    volume: 1000,
  }));
  const flatStoch = calculateStochastic(flatBars, 14, 3, 3);
  assert.equal(flatStoch.k[12], null);
  assert.equal(flatStoch.k[15], 50);
  assert.equal(flatStoch.d[17], 50);

  const upBars: OHLCVBar[] = Array.from({ length: 30 }, (_, i) => ({
    time: `2026-10-${String(i + 1).padStart(2, '0')}`,
    open: 100 + i * 2,
    high: 102 + i * 2,
    low: 99 + i * 2,
    close: 101.8 + i * 2,
    volume: 1000,
  }));
  const upStoch = calculateStochastic(upBars, 14, 3, 3);
  assert.ok(upStoch.k[29]! >= 80 && upStoch.k[29]! <= 100);
  assert.ok(upStoch.d[29]! >= 80 && upStoch.d[29]! <= 100);

  const downBars: OHLCVBar[] = Array.from({ length: 30 }, (_, i) => ({
    time: `2026-10-${String(i + 1).padStart(2, '0')}`,
    open: 200 - i * 2,
    high: 201 - i * 2,
    low: 198 - i * 2,
    close: 198.2 - i * 2,
    volume: 1000,
  }));
  const downStoch = calculateStochastic(downBars, 14, 3, 3);
  assert.ok(downStoch.k[29]! >= 0 && downStoch.k[29]! <= 20);

  const upSummary = computeTechnicalSummary(upBars);
  assert.ok(upSummary.stochK !== null && upSummary.stochD !== null);
  assert.equal(upSummary.stochSignal, 'Sobrecompra');
});
