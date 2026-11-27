import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import { buildAssetProfileFromCandidate } from '../markets/catalog';
import {
  computeIntrinsicValue,
  deriveAnalystRatingFromMetrics,
  mapYahooRecommendation,
  resolvePegRatio,
} from '../../utils/fundamentals';
import { FUNDAMENTAL_GLOSSARY, getAssetSourceSummary, getMainChartSourceInfo } from '../../utils/fundamentalGlossary';
import { computeSectorBenchmarks, evaluateMetricComparison, normalizeSectorBenchmarkGroup } from '../../utils/sectorBenchmarks';
import {
  computeBondCurrentYieldPct,
  formatAssetPrice,
  isDirectBondQuotedInPercent,
  resolveAssetYieldPct,
} from '../../utils/formatters';
import type { AssetProfile } from '../../types/market';

test('fundamentals mapping maps hold/sell accurately and avoids Compra bias when upside is negative', () => {
  assert.equal(mapYahooRecommendation('hold', 2.9), 'Mantener');
  assert.equal(mapYahooRecommendation('underperform', 3.7), 'Infraponderar');
  assert.equal(mapYahooRecommendation('sell', 4.3), 'Venta');
  assert.equal(mapYahooRecommendation('strong_buy', 1.4), 'Compra Fuerte');

  assert.equal(
    deriveAnalystRatingFromMetrics({
      price: 350,
      targetPrice: 248,
      peRatio: 45,
      revenueGrowthYoY: 5,
      assetClass: 'Acción',
    }),
    'Venta'
  );

  assert.equal(
    deriveAnalystRatingFromMetrics({
      price: 3.71,
      targetPrice: 3.7,
      peRatio: 15.5,
      revenueGrowthYoY: -10,
      assetClass: 'Acción',
    }),
    'Infraponderar'
  );
});

test('fundamentalGlossary and asset source helpers provide complete explanations and accurate attributions', () => {
  const expectedKeys = [
    'marketCap',
    'peRatio',
    'forwardPe',
    'pegRatio',
    'pbRatio',
    'evToEbitda',
    'psRatio',
    'eps',
    'roe',
    'roa',
    'operatingMargin',
    'netMargin',
    'revenueGrowthYoY',
    'epsGrowthYoY',
    'debtToEquity',
    'freeCashFlow',
    'targetPrice',
    'dividendYield',
    'payoutRatio',
    'recommendationMean',
  ];
  for (const key of expectedKeys) {
    const entry = FUNDAMENTAL_GLOSSARY[key];
    assert.ok(entry, `Missing glossary entry for ${key}`);
    assert.ok(entry.title.length > 3);
    assert.ok(entry.summary.length > 15);
    assert.ok(entry.interpretation.length > 15);
  }

  const apple = GLOBAL_ASSET_CATALOG[0];
  const liveApple = {
    ...apple,
    dataSource: 'live' as const,
    fundamentals: {
      ...apple.fundamentals,
      consensusBreakdown: { strongBuy: 10, buy: 12, hold: 5, sell: 1, strongSell: 0 },
    },
  };
  const liveSources = getAssetSourceSummary(liveApple);
  assert.match(liveSources.quoteShort, /Yahoo Finance/);
  assert.match(liveSources.consensusShort, /Yahoo Finance/);
  assert.match(liveSources.fundamentalsShort, /Yahoo Finance/);

  const catalogSources = getAssetSourceSummary({ ...apple, dataSource: 'catalog' });
  assert.match(catalogSources.quoteShort, /Catálogo Meridian/);

  assert.match(getMainChartSourceInfo('1s', 'live').label, /Stream local/);
  assert.match(getMainChartSourceInfo('1d', 'live').label, /Yahoo Finance/);
  assert.match(getMainChartSourceInfo('4h', 'live').label, /agregación/);
});

test('sectorBenchmarks normalizes sectors, computes peer/baseline averages, and scores better vs worse accurately', () => {
  assert.equal(normalizeSectorBenchmarkGroup('Servicios Financieros', 'Acción'), 'financials');
  assert.equal(normalizeSectorBenchmarkGroup('Financial Services', 'Acción'), 'financials');
  assert.equal(normalizeSectorBenchmarkGroup('Semiconductores', 'Acción'), 'semiconductors');
  assert.equal(normalizeSectorBenchmarkGroup('Metales Preciosos', 'Materia Prima'), 'general');

  // Valuation multiples: lower positive is better; negative earnings is worse
  assert.equal(evaluateMetricComparison(12.5, 18.0, 'lower_positive_is_better'), 'better');
  assert.equal(evaluateMetricComparison(25.0, 18.0, 'lower_positive_is_better'), 'worse');
  assert.equal(evaluateMetricComparison(-8.0, 18.0, 'lower_positive_is_better'), 'worse');

  // Profitability / growth / yield: higher is better
  assert.equal(evaluateMetricComparison(28.0, 20.0, 'higher_is_better'), 'better');
  assert.equal(evaluateMetricComparison(14.0, 20.0, 'higher_is_better'), 'worse');

  // Debt / Equity and recommendation mean: lower is better
  assert.equal(evaluateMetricComparison(0.4, 0.9, 'lower_is_better'), 'better');
  assert.equal(evaluateMetricComparison(1.5, 0.9, 'lower_is_better'), 'worse');

  // Equal or missing -> neutral
  assert.equal(evaluateMetricComparison(20, 20, 'higher_is_better'), 'neutral');
  assert.equal(evaluateMetricComparison(null, 20, 'higher_is_better'), 'neutral');

  // Peer average for banking stocks in catalog (>= 2 peers)
  const sabadell = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'SAB.MC')!;
  const bankBench = computeSectorBenchmarks(sabadell, GLOBAL_ASSET_CATALOG);
  assert.equal(bankBench.groupId, 'financials');
  assert.equal(bankBench.hasFundamentalBenchmark, true);
  assert.ok(bankBench.peerCount >= 3);
  assert.ok(bankBench.averages.peRatio !== null && bankBench.averages.peRatio > 5);
  assert.ok(bankBench.averages.roe !== null && bankBench.averages.roe > 5);

  // Single-asset bucket falls back cleanly to sector baseline (never equals itself trivially)
  const apple = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const appleBench = computeSectorBenchmarks(apple, GLOBAL_ASSET_CATALOG);
  assert.equal(appleBench.groupId, 'consumer_tech');
  assert.equal(appleBench.hasFundamentalBenchmark, true);
  assert.ok(appleBench.averages.peRatio !== apple.fundamentals.peRatio);

  // Non-equity instruments return hasFundamentalBenchmark: false
  const btc = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'BTC-USD')!;
  const btcBench = computeSectorBenchmarks(btc, GLOBAL_ASSET_CATALOG);
  assert.equal(btcBench.hasFundamentalBenchmark, false);
  assert.equal(btcBench.averages.peRatio, null);
});

test('resolvePegRatio and computeIntrinsicValue calculate PEG and blended intrinsic value accurately', () => {
  // Explicit PEG takes priority
  assert.equal(
    resolvePegRatio({ pegRatio: 1.85, peRatio: 30, epsGrowthYoY: 12 }),
    1.85
  );
  // Fallback PEG derived from PE / epsGrowthYoY
  assert.equal(
    resolvePegRatio({ pegRatio: null, peRatio: 24, epsGrowthYoY: 12 }),
    2.0
  );
  // Missing / negative growth returns null
  assert.equal(
    resolvePegRatio({ pegRatio: null, peRatio: 20, epsGrowthYoY: -3 }),
    null
  );

  // Intrinsic value for AAPL-like asset-light company
  const aaplIntrinsic = computeIntrinsicValue({
    price: 220,
    assetClass: 'Acción',
    fundamentals: {
      peRatio: 33,
      pbRatio: 42,
      eps: 6.67,
      epsGrowthYoY: 12,
      revenueGrowthYoY: 8,
      freeCashFlow: 108_000_000_000,
      marketCap: 3_350_000_000_000,
    },
  });
  assert.ok(aaplIntrinsic);
  assert.ok(aaplIntrinsic.intrinsicValue > 0);
  assert.equal(aaplIntrinsic.components.length, 3);
  const weightSum = aaplIntrinsic.components.reduce((acc, c) => acc + c.weight, 0);
  assert.ok(Math.abs(weightSum - 1) < 0.01);
  // Asset-light company reduces Graham book-value weight to < 20%
  const grahamComp = aaplIntrinsic.components.find((c) => c.id === 'graham');
  assert.ok(grahamComp && grahamComp.weight < 0.2);

  // Non-equity asset returns null
  assert.equal(
    computeIntrinsicValue({
      price: 95000,
      assetClass: 'Cripto',
      fundamentals: {
        peRatio: null,
        pbRatio: null,
        eps: null,
        epsGrowthYoY: null,
        revenueGrowthYoY: null,
        freeCashFlow: null,
        marketCap: null,
      },
    }),
    null
  );
  assert.equal(
    computeIntrinsicValue({
      price: 100,
      assetClass: 'Bono',
      fundamentals: {
        peRatio: null,
        pbRatio: null,
        eps: null,
        epsGrowthYoY: null,
        revenueGrowthYoY: null,
        freeCashFlow: null,
        marketCap: null,
      },
    }),
    null
  );
  assert.ok(FUNDAMENTAL_GLOSSARY.intrinsicValue);
});

test('direct bonds quote in % over nominal while bond ETFs stay in currency, with accurate current yield', () => {
  const es10 = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ES10Y')!;
  const de10 = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'DE10Y')!;
  const tlt = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'TLT')!;
  const eunh = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'EUNH.DE')!;
  const zn = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ZN=F')!;

  assert.equal(isDirectBondQuotedInPercent(es10), true);
  assert.equal(isDirectBondQuotedInPercent(de10), true);
  assert.equal(isDirectBondQuotedInPercent({ ticker: 'XS3103696087', assetClass: 'Bono', currency: 'EUR' }), true);
  assert.equal(isDirectBondQuotedInPercent(tlt), false);
  assert.equal(isDirectBondQuotedInPercent(eunh), false);
  assert.equal(isDirectBondQuotedInPercent(zn), false);
  assert.equal(isDirectBondQuotedInPercent({ ticker: '^TNX', assetClass: 'Bono', currency: '%' }), false);

  assert.equal(formatAssetPrice(95.9, { ticker: 'TVC:ES10', assetClass: 'Bono', currency: 'EUR' }).endsWith('%'), true);
  assert.equal(formatAssetPrice(95.9, { ticker: 'TVC:ES10', assetClass: 'Bono', currency: 'EUR' }).includes('€'), false);
  assert.equal(formatAssetPrice(91.45, tlt).startsWith('$'), true);
  assert.equal(formatAssetPrice(116.42, eunh).startsWith('€'), true);

  // Current yield = (coupon / pricePct) * 100
  assert.equal(computeBondCurrentYieldPct(5.875, 108.08), 5.44);
  assert.equal(computeBondCurrentYieldPct(3.45, 95.9), 3.6);
  assert.equal(computeBondCurrentYieldPct(null, 95.9), null);

  assert.ok((resolveAssetYieldPct(es10) ?? 0) > 0);
  assert.ok((resolveAssetYieldPct(tlt) ?? 0) > 0);

  // Broker discover candidate preserves quoteUnit + bond yields into AssetProfile
  const cand = {
    ticker: 'XS2057884920',
    isin: 'XS2057884920',
    name: 'Telefónica Emisiones 3.70% 2034',
    exchange: 'Frankfurt / Onvista',
    country: 'España',
    region: 'Europa' as const,
    currency: 'EUR',
    sector: 'Renta Fija',
    assetClass: 'Bono' as const,
    quoteUnit: 'PCT' as const,
    price: 98.5,
    changePercent: 0.12,
    volume: 150000,
    marketCap: null,
    peRatio: null,
    dividendYield: 3.76,
    currentYieldPct: 3.76,
    yieldToMaturityPct: 3.92,
    couponPct: 3.7,
    maturityDate: '2034-09-23',
    sourceLabel: 'Trade Republic · Onvista',
    platforms: ['trade-republic' as const],
  };

  const built = buildAssetProfileFromCandidate(cand);
  assert.equal(built.quoteUnit, 'PCT');
  assert.equal(built.fundamentals.currentYieldPct, 3.76);
  assert.equal(built.fundamentals.yieldToMaturityPct, 3.92);
  assert.equal(built.fundamentals.couponPct, 3.7);
  assert.equal(built.fundamentals.maturityDate, '2034-09-23');
  assert.equal(isDirectBondQuotedInPercent(built), true);
  assert.equal(resolveAssetYieldPct(built), 3.76);
});
