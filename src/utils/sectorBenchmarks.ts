import type { AssetClass, AssetProfile } from '../types/market';

export type MetricDirection =
  | 'higher_is_better'
  | 'lower_is_better'
  | 'lower_positive_is_better'
  | 'none';

export type ComparisonVerdict = 'better' | 'worse' | 'neutral';

export type SectorBenchmarkGroupId =
  | 'consumer_tech'
  | 'software_cloud'
  | 'semiconductors'
  | 'financials'
  | 'consumer_discretionary'
  | 'consumer_staples'
  | 'energy_utilities'
  | 'telecom_media'
  | 'industrials'
  | 'automotive'
  | 'healthcare'
  | 'general';

export interface SectorMetricBaseline {
  groupId: SectorBenchmarkGroupId;
  groupLabel: string;
  // Valuations
  marketCapUsd: number | null;
  peRatio: number | null;
  forwardPe: number | null;
  pegRatio: number | null;
  pbRatio: number | null;
  evToEbitda: number | null;
  psRatio: number | null;
  // Profitability, Growth & Solvency
  roe: number | null;
  roa: number | null;
  operatingMargin: number | null;
  netMargin: number | null;
  revenueGrowthYoY: number | null;
  epsGrowthYoY: number | null;
  debtToEquity: number | null;
  freeCashFlowUsd: number | null;
  // Consensus & Dividend
  dividendYield: number | null;
  payoutRatio: number | null;
  recommendationMean: number | null;
  targetUpsidePct: number | null;
}

export const SECTOR_BASELINES: Record<SectorBenchmarkGroupId, SectorMetricBaseline> = {
  consumer_tech: {
    groupId: 'consumer_tech',
    groupLabel: 'Tecnología de Consumo y Hardware',
    marketCapUsd: 350_000_000_000,
    peRatio: 26.5,
    forwardPe: 23.2,
    pegRatio: 1.95,
    pbRatio: 8.4,
    evToEbitda: 18.2,
    psRatio: 4.5,
    roe: 24.5,
    roa: 11.2,
    operatingMargin: 19.5,
    netMargin: 15.2,
    revenueGrowthYoY: 7.5,
    epsGrowthYoY: 11.0,
    debtToEquity: 0.95,
    freeCashFlowUsd: 24_000_000_000,
    dividendYield: 0.85,
    payoutRatio: 22.0,
    recommendationMean: 2.25,
    targetUpsidePct: 9.5,
  },
  software_cloud: {
    groupId: 'software_cloud',
    groupLabel: 'Software y Servicios Cloud',
    marketCapUsd: 240_000_000_000,
    peRatio: 32.0,
    forwardPe: 27.5,
    pegRatio: 1.9,
    pbRatio: 9.2,
    evToEbitda: 22.5,
    psRatio: 8.4,
    roe: 24.0,
    roa: 11.5,
    operatingMargin: 27.0,
    netMargin: 21.0,
    revenueGrowthYoY: 13.5,
    epsGrowthYoY: 15.5,
    debtToEquity: 0.48,
    freeCashFlowUsd: 16_000_000_000,
    dividendYield: 0.8,
    payoutRatio: 24.0,
    recommendationMean: 2.05,
    targetUpsidePct: 12.0,
  },
  semiconductors: {
    groupId: 'semiconductors',
    groupLabel: 'Semiconductores y Equipamiento',
    marketCapUsd: 280_000_000_000,
    peRatio: 31.5,
    forwardPe: 25.4,
    pegRatio: 1.35,
    pbRatio: 9.8,
    evToEbitda: 21.8,
    psRatio: 9.2,
    roe: 29.0,
    roa: 14.5,
    operatingMargin: 28.5,
    netMargin: 23.0,
    revenueGrowthYoY: 22.0,
    epsGrowthYoY: 26.0,
    debtToEquity: 0.42,
    freeCashFlowUsd: 14_000_000_000,
    dividendYield: 1.05,
    payoutRatio: 26.0,
    recommendationMean: 1.95,
    targetUpsidePct: 14.5,
  },
  financials: {
    groupId: 'financials',
    groupLabel: 'Banca y Servicios Financieros',
    marketCapUsd: 78_000_000_000,
    peRatio: 9.8,
    forwardPe: 9.1,
    pegRatio: 1.05,
    pbRatio: 1.08,
    evToEbitda: 7.4,
    psRatio: 2.35,
    roe: 12.4,
    roa: 0.92,
    operatingMargin: 36.5,
    netMargin: 26.5,
    revenueGrowthYoY: 7.2,
    epsGrowthYoY: 10.5,
    debtToEquity: 1.45,
    freeCashFlowUsd: 7_500_000_000,
    dividendYield: 4.6,
    payoutRatio: 43.0,
    recommendationMean: 2.3,
    targetUpsidePct: 10.5,
  },
  consumer_discretionary: {
    groupId: 'consumer_discretionary',
    groupLabel: 'Consumo Discrecional y Lujo',
    marketCapUsd: 145_000_000_000,
    peRatio: 24.5,
    forwardPe: 21.4,
    pegRatio: 1.65,
    pbRatio: 5.8,
    evToEbitda: 14.8,
    psRatio: 3.1,
    roe: 22.0,
    roa: 9.5,
    operatingMargin: 15.8,
    netMargin: 11.4,
    revenueGrowthYoY: 9.2,
    epsGrowthYoY: 12.0,
    debtToEquity: 0.72,
    freeCashFlowUsd: 9_800_000_000,
    dividendYield: 1.65,
    payoutRatio: 38.0,
    recommendationMean: 2.2,
    targetUpsidePct: 11.0,
  },
  consumer_staples: {
    groupId: 'consumer_staples',
    groupLabel: 'Consumo Básico y Alimentación',
    marketCapUsd: 120_000_000_000,
    peRatio: 21.2,
    forwardPe: 19.4,
    pegRatio: 2.35,
    pbRatio: 4.6,
    evToEbitda: 14.2,
    psRatio: 2.4,
    roe: 21.5,
    roa: 8.2,
    operatingMargin: 16.5,
    netMargin: 11.8,
    revenueGrowthYoY: 3.8,
    epsGrowthYoY: 5.5,
    debtToEquity: 1.05,
    freeCashFlowUsd: 8_200_000_000,
    dividendYield: 2.85,
    payoutRatio: 62.0,
    recommendationMean: 2.55,
    targetUpsidePct: 7.5,
  },
  energy_utilities: {
    groupId: 'energy_utilities',
    groupLabel: 'Energía y Utilities',
    marketCapUsd: 68_000_000_000,
    peRatio: 13.4,
    forwardPe: 12.2,
    pegRatio: 1.55,
    pbRatio: 1.55,
    evToEbitda: 8.2,
    psRatio: 1.35,
    roe: 12.2,
    roa: 5.1,
    operatingMargin: 17.5,
    netMargin: 10.6,
    revenueGrowthYoY: 4.0,
    epsGrowthYoY: 6.2,
    debtToEquity: 1.08,
    freeCashFlowUsd: 5_400_000_000,
    dividendYield: 4.4,
    payoutRatio: 56.0,
    recommendationMean: 2.35,
    targetUpsidePct: 9.0,
  },
  telecom_media: {
    groupId: 'telecom_media',
    groupLabel: 'Telecomunicaciones y Medios Digitales',
    marketCapUsd: 160_000_000_000,
    peRatio: 18.8,
    forwardPe: 16.5,
    pegRatio: 1.45,
    pbRatio: 3.6,
    evToEbitda: 10.8,
    psRatio: 3.4,
    roe: 17.5,
    roa: 7.8,
    operatingMargin: 21.5,
    netMargin: 15.0,
    revenueGrowthYoY: 8.0,
    epsGrowthYoY: 11.5,
    debtToEquity: 1.15,
    freeCashFlowUsd: 15_000_000_000,
    dividendYield: 2.6,
    payoutRatio: 44.0,
    recommendationMean: 2.25,
    targetUpsidePct: 11.5,
  },
  industrials: {
    groupId: 'industrials',
    groupLabel: 'Industria e Infraestructuras',
    marketCapUsd: 72_000_000_000,
    peRatio: 22.8,
    forwardPe: 19.6,
    pegRatio: 1.6,
    pbRatio: 4.1,
    evToEbitda: 13.5,
    psRatio: 2.45,
    roe: 17.8,
    roa: 6.4,
    operatingMargin: 16.2,
    netMargin: 10.8,
    revenueGrowthYoY: 8.5,
    epsGrowthYoY: 12.2,
    debtToEquity: 0.98,
    freeCashFlowUsd: 4_800_000_000,
    dividendYield: 2.15,
    payoutRatio: 42.0,
    recommendationMean: 2.2,
    targetUpsidePct: 10.0,
  },
  automotive: {
    groupId: 'automotive',
    groupLabel: 'Automoción y Movilidad',
    marketCapUsd: 195_000_000_000,
    peRatio: 19.5,
    forwardPe: 17.2,
    pegRatio: 1.7,
    pbRatio: 3.4,
    evToEbitda: 12.6,
    psRatio: 1.95,
    roe: 16.2,
    roa: 6.8,
    operatingMargin: 10.5,
    netMargin: 8.2,
    revenueGrowthYoY: 7.5,
    epsGrowthYoY: 9.0,
    debtToEquity: 0.65,
    freeCashFlowUsd: 6_200_000_000,
    dividendYield: 1.45,
    payoutRatio: 22.0,
    recommendationMean: 2.5,
    targetUpsidePct: 8.5,
  },
  healthcare: {
    groupId: 'healthcare',
    groupLabel: 'Salud y Biotecnología',
    marketCapUsd: 185_000_000_000,
    peRatio: 24.0,
    forwardPe: 20.5,
    pegRatio: 1.5,
    pbRatio: 6.2,
    evToEbitda: 16.4,
    psRatio: 4.8,
    roe: 28.0,
    roa: 12.5,
    operatingMargin: 26.0,
    netMargin: 20.2,
    revenueGrowthYoY: 11.0,
    epsGrowthYoY: 13.5,
    debtToEquity: 0.68,
    freeCashFlowUsd: 11_000_000_000,
    dividendYield: 1.75,
    payoutRatio: 39.0,
    recommendationMean: 2.1,
    targetUpsidePct: 13.0,
  },
  general: {
    groupId: 'general',
    groupLabel: 'Mercado Renta Variable',
    marketCapUsd: 110_000_000_000,
    peRatio: 20.5,
    forwardPe: 18.2,
    pegRatio: 1.6,
    pbRatio: 3.2,
    evToEbitda: 13.8,
    psRatio: 2.8,
    roe: 17.0,
    roa: 7.5,
    operatingMargin: 18.0,
    netMargin: 13.0,
    revenueGrowthYoY: 7.5,
    epsGrowthYoY: 10.0,
    debtToEquity: 0.85,
    freeCashFlowUsd: 7_000_000_000,
    dividendYield: 2.1,
    payoutRatio: 38.0,
    recommendationMean: 2.35,
    targetUpsidePct: 9.0,
  },
};

const USD_PER_CURRENCY: Record<string, number> = {
  USD: 1,
  EUR: 1.08,
  GBP: 1.27,
  CHF: 1.13,
  DKK: 0.145,
  JPY: 0.0066,
  HKD: 0.128,
  CAD: 0.72,
  AUD: 0.65,
  BRL: 0.175,
  MXN: 0.05,
};

export function convertCurrencyApprox(
  amount: number | null,
  fromCurrency: string,
  toCurrency: string
): number | null {
  if (amount === null || !Number.isFinite(amount)) return null;
  const from = fromCurrency.toUpperCase();
  const to = toCurrency.toUpperCase();
  if (from === to) return amount;
  const fromRate = USD_PER_CURRENCY[from] ?? 1;
  const toRate = USD_PER_CURRENCY[to] ?? 1;
  return (amount * fromRate) / toRate;
}

export function normalizeSectorBenchmarkGroup(
  sector: string,
  assetClass: AssetClass
): SectorBenchmarkGroupId {
  if (
    assetClass === 'Índice' ||
    assetClass === 'Divisa' ||
    assetClass === 'Materia Prima' ||
    assetClass === 'Cripto' ||
    assetClass === 'ETF' ||
    assetClass === 'Bono' ||
    assetClass === 'Fondo de Inversión'
  ) {
    return 'general';
  }

  const s = sector.toLowerCase();
  if (s.includes('semicond') || s.includes('fundición')) return 'semiconductors';
  if (s.includes('software') || s.includes('cloud') || s.includes('nube') || s.includes('viajes')) {
    return 'software_cloud';
  }
  if (s.includes('tecnología de consumo') || s.includes('hardware') || s === 'technology') {
    return 'consumer_tech';
  }
  if (s.includes('banc') || s.includes('finanz') || s.includes('financ')) {
    return 'financials';
  }
  if (s.includes('salud') || s.includes('biotecn') || s.includes('health') || s.includes('pharma')) {
    return 'healthcare';
  }
  if (s.includes('básico') || s.includes('staple') || s.includes('aliment')) {
    return 'consumer_staples';
  }
  if (s.includes('automoc') || (s.includes('eléctric') && s.includes('vehíc')) || s.includes('auto')) {
    return 'automotive';
  }
  if (
    s.includes('energ') ||
    s.includes('utilit') ||
    s.includes('petr') ||
    s.includes('red')
  ) {
    return 'energy_utilities';
  }
  if (s.includes('telecom') || s.includes('comunicación') || s.includes('communication')) {
    return 'telecom_media';
  }
  if (
    s.includes('consumo') ||
    s.includes('lujo') ||
    s.includes('comercio') ||
    s.includes('cyclical')
  ) {
    return 'consumer_discretionary';
  }
  if (
    s.includes('industr') ||
    s.includes('aero') ||
    s.includes('infraestruct') ||
    s.includes('automatiz')
  ) {
    return 'industrials';
  }
  if (s.includes('tecnolog')) return 'consumer_tech';
  return 'general';
}

export interface SectorComparisonBenchmarks {
  groupId: SectorBenchmarkGroupId;
  groupLabel: string;
  peerCount: number;
  hasFundamentalBenchmark: boolean;
  sourceNote: string;
  averages: {
    marketCap: number | null;
    peRatio: number | null;
    forwardPe: number | null;
    pegRatio: number | null;
    pbRatio: number | null;
    evToEbitda: number | null;
    psRatio: number | null;
    roe: number | null;
    roa: number | null;
    operatingMargin: number | null;
    netMargin: number | null;
    revenueGrowthYoY: number | null;
    epsGrowthYoY: number | null;
    debtToEquity: number | null;
    freeCashFlow: number | null;
    dividendYield: number | null;
    payoutRatio: number | null;
    recommendationMean: number | null;
    targetUpsidePct: number | null;
  };
}

function meanOf(values: Array<number | null | undefined>, positiveOnly = false): number | null {
  const valid = values.filter(
    (v): v is number =>
      typeof v === 'number' && Number.isFinite(v) && (!positiveOnly || v > 0)
  );
  if (valid.length === 0) return null;
  return valid.reduce((acc, v) => acc + v, 0) / valid.length;
}

export function computeSectorBenchmarks(
  asset: AssetProfile,
  allAssets: AssetProfile[]
): SectorComparisonBenchmarks {
  const isNonEquity =
    asset.assetClass === 'Divisa' ||
    asset.assetClass === 'Materia Prima' ||
    asset.assetClass === 'Cripto' ||
    asset.assetClass === 'Índice' ||
    asset.assetClass === 'ETF' ||
    asset.assetClass === 'Bono' ||
    asset.assetClass === 'Fondo de Inversión';

  const groupId = normalizeSectorBenchmarkGroup(asset.sector, asset.assetClass);
  const baseline = SECTOR_BASELINES[groupId];

  if (isNonEquity) {
    return {
      groupId,
      groupLabel: asset.sector,
      peerCount: 0,
      hasFundamentalBenchmark: false,
      sourceNote: 'Instrumento sin ratios corporativos comparables por sector',
      averages: {
        marketCap: null,
        peRatio: null,
        forwardPe: null,
        pegRatio: null,
        pbRatio: null,
        evToEbitda: null,
        psRatio: null,
        roe: null,
        roa: null,
        operatingMargin: null,
        netMargin: null,
        revenueGrowthYoY: null,
        epsGrowthYoY: null,
        debtToEquity: null,
        freeCashFlow: null,
        dividendYield: null,
        payoutRatio: null,
        recommendationMean: null,
        targetUpsidePct: null,
      },
    };
  }

  const peers = allAssets.filter(
    (other) =>
      other.assetClass === 'Acción' &&
      normalizeSectorBenchmarkGroup(other.sector, other.assetClass) === groupId
  );

  // When >= 2 peers exist in the same sector bucket in the platform universe,
  // compute the live/catalog arithmetic mean across peers; blend/fallback to
  // the institutional sector baseline when < 2 peers exist so the asset never compares only against itself.
  const usePeerAverage = peers.length >= 2;
  const resolveAvg = (
    extractor: (p: AssetProfile) => number | null | undefined,
    baselineVal: number | null,
    positiveOnly = false
  ): number | null => {
    if (!usePeerAverage) return baselineVal;
    const peerMean = meanOf(peers.map(extractor), positiveOnly);
    return peerMean !== null ? peerMean : baselineVal;
  };

  const peerMarketCapUsd = usePeerAverage
    ? meanOf(
        peers.map((p) => convertCurrencyApprox(p.fundamentals.marketCap, p.currency, 'USD')),
        true
      )
    : null;
  const avgMarketCap = convertCurrencyApprox(
    peerMarketCapUsd ?? baseline.marketCapUsd,
    'USD',
    asset.currency
  );

  const peerFcfUsd = usePeerAverage
    ? meanOf(
        peers.map((p) => convertCurrencyApprox(p.fundamentals.freeCashFlow, p.currency, 'USD')),
        false
      )
    : null;
  const avgFcf = convertCurrencyApprox(
    peerFcfUsd ?? baseline.freeCashFlowUsd,
    'USD',
    asset.currency
  );

  return {
    groupId,
    groupLabel: baseline.groupLabel,
    peerCount: peers.length,
    hasFundamentalBenchmark: true,
    sourceNote: usePeerAverage
      ? `Media de ${peers.length} compañías del sector (${baseline.groupLabel}) en universo Meridian`
      : `Referencia sectorial Meridian (${baseline.groupLabel})`,
    averages: {
      marketCap: avgMarketCap,
      peRatio: resolveAvg((p) => p.fundamentals.peRatio, baseline.peRatio, true),
      forwardPe: resolveAvg((p) => p.fundamentals.forwardPe, baseline.forwardPe, true),
      pegRatio: resolveAvg((p) => p.fundamentals.pegRatio, baseline.pegRatio, true),
      pbRatio: resolveAvg((p) => p.fundamentals.pbRatio, baseline.pbRatio, true),
      evToEbitda: resolveAvg((p) => p.fundamentals.evToEbitda, baseline.evToEbitda, true),
      psRatio: resolveAvg((p) => p.fundamentals.psRatio, baseline.psRatio, true),
      roe: resolveAvg((p) => p.fundamentals.roe, baseline.roe),
      roa: resolveAvg((p) => p.fundamentals.roa, baseline.roa),
      operatingMargin: resolveAvg((p) => p.fundamentals.operatingMargin, baseline.operatingMargin),
      netMargin: resolveAvg((p) => p.fundamentals.netMargin, baseline.netMargin),
      revenueGrowthYoY: resolveAvg((p) => p.fundamentals.revenueGrowthYoY, baseline.revenueGrowthYoY),
      epsGrowthYoY: resolveAvg((p) => p.fundamentals.epsGrowthYoY, baseline.epsGrowthYoY),
      debtToEquity: resolveAvg((p) => p.fundamentals.debtToEquity, baseline.debtToEquity, true),
      freeCashFlow: avgFcf,
      dividendYield: resolveAvg((p) => p.fundamentals.dividendYield, baseline.dividendYield),
      payoutRatio: resolveAvg((p) => p.fundamentals.payoutRatio, baseline.payoutRatio, true),
      recommendationMean: resolveAvg(
        (p) => p.fundamentals.recommendationMean,
        baseline.recommendationMean,
        true
      ),
      targetUpsidePct: resolveAvg(
        (p) =>
          p.fundamentals.targetPrice !== null && p.price > 0
            ? ((p.fundamentals.targetPrice - p.price) / p.price) * 100
            : null,
        baseline.targetUpsidePct
      ),
    },
  };
}

export function evaluateMetricComparison(
  assetValue: number | null | undefined,
  sectorValue: number | null | undefined,
  direction: MetricDirection
): ComparisonVerdict {
  if (
    direction === 'none' ||
    assetValue === null ||
    assetValue === undefined ||
    !Number.isFinite(assetValue) ||
    sectorValue === null ||
    sectorValue === undefined ||
    !Number.isFinite(sectorValue)
  ) {
    return 'neutral';
  }

  if (Math.abs(assetValue - sectorValue) < 1e-6) {
    return 'neutral';
  }

  if (direction === 'lower_positive_is_better') {
    if (assetValue <= 0) return 'worse';
    if (sectorValue <= 0) return 'neutral';
    return assetValue < sectorValue ? 'better' : 'worse';
  }

  if (direction === 'lower_is_better') {
    return assetValue < sectorValue ? 'better' : 'worse';
  }

  // higher_is_better
  return assetValue > sectorValue ? 'better' : 'worse';
}
