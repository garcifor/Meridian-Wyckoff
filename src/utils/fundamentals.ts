import type { AssetClass, FundamentalMetrics } from '../types/market';

export type AnalystRatingLabel = FundamentalMetrics['analystRating'];

export function mapYahooRecommendation(
  recommendationKey?: string | null,
  recommendationMean?: number | null
): AnalystRatingLabel {
  const key = (recommendationKey || '').toLowerCase().trim();
  if (key === 'strong_buy' || key === 'strongbuy') return 'Compra Fuerte';
  if (key === 'buy' || key === 'outperform') return 'Compra';
  if (key === 'hold') return 'Mantener';
  if (key === 'underperform') return 'Infraponderar';
  if (key === 'sell') return 'Venta';
  if (key === 'strong_sell' || key === 'strongsell') return 'Venta Fuerte';

  if (typeof recommendationMean === 'number' && Number.isFinite(recommendationMean)) {
    if (recommendationMean <= 1.6) return 'Compra Fuerte';
    if (recommendationMean <= 2.4) return 'Compra';
    if (recommendationMean <= 3.3) return 'Mantener';
    if (recommendationMean <= 4.1) return 'Infraponderar';
    return 'Venta';
  }

  return 'Neutral';
}

export function deriveAnalystRatingFromMetrics(params: {
  price: number;
  targetPrice: number | null;
  peRatio: number | null;
  revenueGrowthYoY: number | null;
  assetClass?: AssetClass;
}): AnalystRatingLabel {
  if (
    params.assetClass === 'Divisa' ||
    params.assetClass === 'Materia Prima' ||
    params.assetClass === 'Cripto' ||
    params.assetClass === 'Bono'
  ) {
    return 'Neutral';
  }

  let score = 0;

  if (params.targetPrice !== null && params.price > 0) {
    const upsidePct = ((params.targetPrice - params.price) / params.price) * 100;
    if (upsidePct >= 20) score += 2;
    else if (upsidePct >= 8) score += 1;
    else if (upsidePct <= -12) score -= 2;
    else if (upsidePct <= -4) score -= 1;
  }

  if (params.peRatio !== null) {
    if (params.peRatio > 0 && params.peRatio <= 14) score += 1;
    else if (params.peRatio > 40 && (params.revenueGrowthYoY ?? 0) < 15) score -= 1;
  }

  if (params.revenueGrowthYoY !== null) {
    if (params.revenueGrowthYoY >= 15) score += 1;
    else if (params.revenueGrowthYoY < -5) score -= 1;
  }

  if (score >= 3) return 'Compra Fuerte';
  if (score >= 1) return 'Compra';
  if (score === 0) return 'Mantener';
  if (score === -1) return 'Infraponderar';
  return 'Venta';
}

export interface IntrinsicValueComponent {
  id: 'graham' | 'growth' | 'fcf';
  label: string;
  value: number;
  weight: number;
}

export interface IntrinsicValueResult {
  intrinsicValue: number;
  currentPrice: number;
  upsidePct: number;
  marginOfSafetyPct: number;
  verdict: 'Infravalorada' | 'Valor Justo' | 'Sobrevalorada';
  methodLabel: string;
  formulaNote: string;
  components: IntrinsicValueComponent[];
}

export function resolvePegRatio(
  fundamentals: Pick<FundamentalMetrics, 'pegRatio' | 'peRatio' | 'epsGrowthYoY'>
): number | null {
  if (
    fundamentals.pegRatio !== null &&
    fundamentals.pegRatio !== undefined &&
    Number.isFinite(fundamentals.pegRatio) &&
    fundamentals.pegRatio > 0
  ) {
    return Number(fundamentals.pegRatio.toFixed(2));
  }
  if (
    fundamentals.peRatio !== null &&
    fundamentals.peRatio !== undefined &&
    Number.isFinite(fundamentals.peRatio) &&
    fundamentals.peRatio > 0 &&
    fundamentals.epsGrowthYoY !== null &&
    fundamentals.epsGrowthYoY !== undefined &&
    Number.isFinite(fundamentals.epsGrowthYoY) &&
    fundamentals.epsGrowthYoY > 0.5
  ) {
    return Number((fundamentals.peRatio / fundamentals.epsGrowthYoY).toFixed(2));
  }
  return null;
}

export function computeIntrinsicValue(params: {
  price: number;
  assetClass: AssetClass;
  fundamentals: Pick<
    FundamentalMetrics,
    | 'peRatio'
    | 'pbRatio'
    | 'eps'
    | 'epsGrowthYoY'
    | 'revenueGrowthYoY'
    | 'freeCashFlow'
    | 'marketCap'
  >;
}): IntrinsicValueResult | null {
  const { price, assetClass, fundamentals: f } = params;
  if (assetClass !== 'Acción' || !Number.isFinite(price) || price <= 0) {
    return null;
  }

  const eps =
    f.eps !== null && Number.isFinite(f.eps)
      ? f.eps
      : f.peRatio !== null && Number.isFinite(f.peRatio) && f.peRatio > 0
      ? price / f.peRatio
      : null;

  const bvps =
    f.pbRatio !== null && Number.isFinite(f.pbRatio) && f.pbRatio > 0
      ? price / f.pbRatio
      : null;

  const rawGrowth = f.epsGrowthYoY ?? f.revenueGrowthYoY;
  const clampedGrowth =
    rawGrowth !== null && Number.isFinite(rawGrowth)
      ? Math.max(0, Math.min(25, rawGrowth))
      : 6;

  const fcfPerShare =
    f.freeCashFlow !== null &&
    Number.isFinite(f.freeCashFlow) &&
    f.freeCashFlow > 0 &&
    f.marketCap !== null &&
    Number.isFinite(f.marketCap) &&
    f.marketCap > 0
      ? f.freeCashFlow / (f.marketCap / price)
      : null;

  const rawModels: Array<{ id: 'graham' | 'growth' | 'fcf'; label: string; value: number }> = [];

  if (eps !== null && eps > 0 && bvps !== null && bvps > 0) {
    const grahamVal = Math.sqrt(22.5 * eps * bvps);
    if (Number.isFinite(grahamVal) && grahamVal > 0) {
      rawModels.push({
        id: 'graham',
        label: 'Número de Graham √(22,5 × BPA × VCA)',
        value: grahamVal,
      });
    }
  }

  if (eps !== null && eps > 0) {
    // Revised Graham / Growth multiple adapted to normalized corporate bond yield
    const growthVal = eps * (8.5 + 1.5 * clampedGrowth);
    if (Number.isFinite(growthVal) && growthVal > 0) {
      rawModels.push({
        id: 'growth',
        label: `Múltiplo por Crecimiento (g=${clampedGrowth.toFixed(1)}%)`,
        value: growthVal,
      });
    }
  }

  if (fcfPerShare !== null && fcfPerShare > 0) {
    const fcfMultiple = 15 + 0.6 * Math.min(22, clampedGrowth);
    const fcfVal = fcfPerShare * fcfMultiple;
    if (Number.isFinite(fcfVal) && fcfVal > 0) {
      rawModels.push({
        id: 'fcf',
        label: `Flujo de Caja Libre (FCF/acc × ${fcfMultiple.toFixed(1)}x)`,
        value: fcfVal,
      });
    }
  }

  if (rawModels.length === 0) {
    return null;
  }

  // For asset-light firms with high buybacks (P/VC > 8), reduce pure book-value weight so FCF & earnings growth govern valuation
  const isAssetLight = f.pbRatio !== null && f.pbRatio > 8 && rawModels.length >= 2;
  const baseWeights: Record<'graham' | 'growth' | 'fcf', number> = isAssetLight
    ? { graham: 0.15, growth: 0.45, fcf: 0.4 }
    : { graham: 0.34, growth: 0.33, fcf: 0.33 };

  const totalRawWeight = rawModels.reduce((acc, m) => acc + baseWeights[m.id], 0);
  const components: IntrinsicValueComponent[] = rawModels.map((m) => ({
    id: m.id,
    label: m.label,
    value: Number(m.value.toFixed(2)),
    weight: Number((baseWeights[m.id] / totalRawWeight).toFixed(4)),
  }));

  const blended = components.reduce((acc, c) => acc + c.value * c.weight, 0);
  const decimals = price < 5 ? 3 : 2;
  const intrinsicValue = Number(blended.toFixed(decimals));
  const upsidePct = Number((((intrinsicValue - price) / price) * 100).toFixed(1));
  const marginOfSafetyPct =
    intrinsicValue > 0
      ? Number((((intrinsicValue - price) / intrinsicValue) * 100).toFixed(1))
      : 0;

  const verdict: IntrinsicValueResult['verdict'] =
    upsidePct >= 10
      ? 'Infravalorada'
      : upsidePct <= -10
      ? 'Sobrevalorada'
      : 'Valor Justo';

  return {
    intrinsicValue,
    currentPrice: price,
    upsidePct,
    marginOfSafetyPct,
    verdict,
    methodLabel:
      components.length >= 2
        ? 'Modelo Mixto (Graham + Crecimiento + FCF)'
        : components[0].label,
    formulaNote: isAssetLight
      ? 'Ponderación ajustada a flujos y crecimiento (menor peso contable por recompras / activos intangibles).'
      : 'Media equilibrada de valoración por activos netos (Graham), crecimiento esperado del BPA y caja libre.',
    components,
  };
}

