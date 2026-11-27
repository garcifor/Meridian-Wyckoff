import test from 'node:test';
import assert from 'node:assert/strict';
import type { OHLCVBar } from '../../../types/market';
import { analyzeWyckoffStructure } from './wyckoffEngine';

function makeBar(
  idx: number,
  open: number,
  high: number,
  low: number,
  close: number,
  volume: number
): OHLCVBar {
  const date = new Date(Date.UTC(2026, 0, 1 + idx));
  return {
    time: date.toISOString().slice(0, 10),
    open,
    high,
    low,
    close,
    volume,
  };
}

test('wyckoffEngine detects Accumulation with Spring and SOS after a prior downtrend', () => {
  const bars: OHLCVBar[] = [];
  let i = 0;

  // 1. Prior downtrend (150 -> 106)
  for (let k = 0; k < 22; k++, i++) {
    const o = 150 - k * 2.0;
    const c = o - 1.8;
    bars.push(makeBar(i, o, o + 0.8, c - 0.8, c, 1_000_000));
  }

  // 2. Selling Climax (SC) around 98 with high volume
  bars.push(makeBar(i++, 105, 106, 97.5, 99.5, 3_200_000));

  // 3. Automatic Rally (AR) up to 112
  bars.push(makeBar(i++, 100, 106, 99.5, 105.5, 1_400_000));
  bars.push(makeBar(i++, 105.5, 112.5, 105, 111.5, 1_300_000));

  // 4. Phase B consolidation between 100 and 112 with multiple touches
  const rangePath: Array<[number, number, number, number, number]> = [
    [111, 111.5, 106, 106.5, 900_000],
    [106.5, 107, 101, 102, 850_000],
    [102, 102.5, 99.8, 101.2, 800_000], // ST
    [101.5, 106, 101, 105.5, 950_000],
    [105.5, 111.8, 105, 110.8, 1_000_000],
    [110.8, 112.2, 107, 107.5, 850_000],
    [107.5, 108, 102.5, 103, 780_000],
    [103, 103.5, 100.2, 101.8, 750_000],
    [101.8, 106.5, 101.5, 106, 920_000],
    [106, 111.6, 105.5, 110.5, 980_000],
    [110.5, 111.2, 105.5, 106, 820_000],
    [106, 106.5, 101.5, 102, 760_000],
    [102, 103, 100.4, 101.5, 700_000],
    [101.5, 105.5, 101, 105, 900_000],
    [105, 111.5, 104.5, 110.8, 950_000],
    [110.8, 111.4, 106, 106.5, 820_000],
    [106.5, 107, 101.2, 101.8, 740_000],
  ];
  for (const [o, h, l, c, v] of rangePath) {
    bars.push(makeBar(i++, o, h, l, c, v));
  }

  // 5. Phase C: Spring (false break below support to 96.8 and sharp recovery back to 102.5)
  bars.push(makeBar(i++, 101.8, 103.2, 96.8, 102.8, 1_650_000));
  // Test with dry volume
  bars.push(makeBar(i++, 102.8, 103.5, 100.8, 103.2, 580_000));

  // 6. Phase D: Strong rally + SOS breaking resistance (> 112.5) with expanding demand volume
  bars.push(makeBar(i++, 103.2, 108.5, 103, 108.2, 1_450_000));
  bars.push(makeBar(i++, 108.2, 112.2, 108, 111.8, 1_700_000));
  bars.push(makeBar(i++, 111.8, 117.0, 111.5, 116.5, 2_300_000));

  const res = analyzeWyckoffStructure(bars);
  assert.equal(res.hasReliableVolume, true);
  assert.equal(res.priorTrend, 'down');
  assert.equal(res.structure, 'accumulation');
  assert.ok(res.tradingRange !== null);
  assert.ok(res.events.some((e) => e.code === 'Spring'), 'Expected Spring event');
  assert.ok(res.events.some((e) => e.code === 'SOS'), 'Expected SOS event');
  assert.equal(res.phase, 'D');
  assert.equal(res.operatingZones.bias, 'bullish');
  assert.ok(res.operatingZones.targetPrice !== null && res.operatingZones.targetPrice > 115);
  assert.ok(res.confidencePct >= 60);
  assert.ok(
    res.actionRecommendation.action === 'buy_entry' ||
      res.actionRecommendation.action === 'prepare_buy'
  );
  assert.ok(res.actionRecommendation.steps.length === 3);
  assert.ok(res.actionRecommendation.stopLossPrice !== null);
});

test('wyckoffEngine detects Distribution with UTAD and SOW after a prior uptrend', () => {
  const bars: OHLCVBar[] = [];
  let i = 0;

  // 1. Prior uptrend (80 -> 124)
  for (let k = 0; k < 22; k++, i++) {
    const o = 80 + k * 2.0;
    const c = o + 1.8;
    bars.push(makeBar(i, o, c + 0.8, o - 0.8, c, 1_000_000));
  }

  // 2. Buying Climax (BC) around 132 with climax volume
  bars.push(makeBar(i++, 124, 132.5, 123.5, 130.5, 3_300_000));

  // 3. Automatic Reaction (AR) down to 118
  bars.push(makeBar(i++, 130, 130.5, 123, 123.5, 1_400_000));
  bars.push(makeBar(i++, 123.5, 124, 117.5, 118.5, 1_350_000));

  // 4. Phase B consolidation between 118 and 130
  const rangePath: Array<[number, number, number, number, number]> = [
    [119, 125, 118.5, 124.5, 920_000],
    [124.5, 129.8, 124, 129, 880_000], // ST
    [129, 130.2, 124.5, 125, 950_000],
    [125, 125.5, 118.2, 119.2, 1_050_000],
    [119.2, 124.5, 118.8, 124, 820_000],
    [124, 129.6, 123.5, 128.5, 840_000],
    [128.5, 129.9, 123, 123.5, 1_000_000],
    [123.5, 124, 118.4, 119.4, 1_100_000],
    [119.4, 125, 119, 124.5, 780_000],
    [124.5, 129.5, 124, 128.8, 810_000],
    [128.8, 129.7, 123.5, 124, 980_000],
    [124, 124.5, 118.6, 119.2, 1_050_000],
    [119.2, 125.5, 119, 125, 790_000],
    [125, 129.8, 124.8, 129.2, 820_000],
  ];
  for (const [o, h, l, c, v] of rangePath) {
    bars.push(makeBar(i++, o, h, l, c, v));
  }

  // 5. Phase C: UTAD (false break above resistance to 133.5 and close back inside range at 127.5)
  bars.push(makeBar(i++, 129.2, 133.5, 127, 127.5, 1_850_000));

  // 6. Phase D: Drop + SOW breaking support (< 117.5) with heavy supply
  bars.push(makeBar(i++, 127.5, 128, 122, 122.4, 1_500_000));
  bars.push(makeBar(i++, 122.4, 123, 118, 118.2, 1_750_000));
  bars.push(makeBar(i++, 118.2, 118.5, 113.0, 113.5, 2_400_000));

  const res = analyzeWyckoffStructure(bars);
  assert.equal(res.priorTrend, 'up');
  assert.equal(res.structure, 'distribution');
  assert.ok(res.tradingRange !== null);
  assert.ok(res.events.some((e) => e.code === 'UTAD'), 'Expected UTAD event');
  assert.ok(res.events.some((e) => e.code === 'SOW'), 'Expected SOW event');
  assert.equal(res.phase, 'D');
  assert.equal(res.operatingZones.bias, 'bearish');
  assert.equal(res.actionRecommendation.action, 'sell_or_take_profit');
  assert.ok(res.actionRecommendation.steps.length === 3);
});

test('wyckoffEngine classifies clean trending Markup, handles zero-volume assets safely, and guards short series', () => {
  // Short series
  const shortRes = analyzeWyckoffStructure([makeBar(0, 100, 101, 99, 100.5, 1000)]);
  assert.equal(shortRes.structure, 'undefined');
  assert.equal(shortRes.phase, 'N/A');

  // Clean steady uptrend with zero volume (like a sovereign bond)
  const trendBars: OHLCVBar[] = [];
  for (let i = 0; i < 40; i++) {
    const o = 100 + i * 1.4;
    trendBars.push(makeBar(i, o, o + 1.6, o - 0.4, o + 1.2, 0));
  }
  const trendRes = analyzeWyckoffStructure(trendBars);
  assert.equal(trendRes.hasReliableVolume, false);
  assert.equal(trendRes.structure, 'markup');
  assert.equal(trendRes.phase, 'E');
  assert.equal(trendRes.tradingRange, null);
});
