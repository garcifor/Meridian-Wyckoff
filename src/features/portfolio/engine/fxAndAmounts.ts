import type { AssetProfile } from '../../../types/market';
import type {
  PortfolioBaseCurrency,
  PortfolioCommissionMode,
  PortfolioInputMode,
} from './types';

export function getCrossFxRate(
  fromCurrency: string,
  toCurrency: string,
  fxMap?: Record<string, number>
): number {
  const from = fromCurrency.trim().toUpperCase();
  const to = toCurrency.trim().toUpperCase();
  if (!from || !to || from === to || !fxMap) return 1;
  const fromRate = fxMap[from];
  const toRate = fxMap[to];
  if (!Number.isFinite(fromRate) || !Number.isFinite(toRate) || toRate <= 0) {
    return 1;
  }
  return Number((fromRate / toRate).toFixed(6));
}

export function computePositionAmounts(params: {
  inputMode: PortfolioInputMode;
  value: number;
  buyPrice: number;
  isBondPercentQuoted?: boolean;
  commissionMode?: PortfolioCommissionMode;
  commissionValue?: number;
  commissionCurrency?: string;
  assetCurrency?: string;
  fxMap?: Record<string, number>;
  entryFeePct?: number;
}): {
  valid: boolean;
  shares: number;
  nominalAmount: number | null;
  grossInvestedAmount: number;
  commissionCurrency: string;
  commissionFxRateToAsset: number;
  commissionOriginalAmount: number;
  commissionAmount: number;
  entryFeeAmount: number;
  totalUpfrontCosts: number;
  investedAmount: number;
  error?: string;
} {
  const {
    inputMode,
    value,
    buyPrice,
    isBondPercentQuoted = false,
    commissionMode = 'fixed',
    commissionValue = 0,
    commissionCurrency,
    assetCurrency = 'EUR',
    fxMap,
    entryFeePct = 0,
  } = params;

  const resolvedAssetCurrency = assetCurrency.trim().toUpperCase() || 'EUR';
  const resolvedCommissionCurrency =
    commissionMode === 'percent'
      ? resolvedAssetCurrency
      : commissionCurrency?.trim().toUpperCase() || resolvedAssetCurrency;

  const errorBase = {
    valid: false as const,
    shares: 0,
    nominalAmount: isBondPercentQuoted ? 0 : null,
    grossInvestedAmount: 0,
    commissionCurrency: resolvedCommissionCurrency,
    commissionFxRateToAsset: 1,
    commissionOriginalAmount: 0,
    commissionAmount: 0,
    entryFeeAmount: 0,
    totalUpfrontCosts: 0,
    investedAmount: 0,
  };

  if (!Number.isFinite(buyPrice) || buyPrice <= 0) {
    return {
      ...errorBase,
      error: isBondPercentQuoted
        ? 'El % de valoración de compra del bono debe ser mayor que 0.'
        : 'El precio de compra debe ser mayor que 0.',
    };
  }
  if (!Number.isFinite(value) || value <= 0) {
    return {
      ...errorBase,
      error: isBondPercentQuoted
        ? 'El importe nominal del bono debe ser mayor que 0.'
        : inputMode === 'shares'
        ? 'El número de acciones debe ser mayor que 0.'
        : 'El importe invertido debe ser mayor que 0.',
    };
  }
  if (!Number.isFinite(commissionValue) || commissionValue < 0) {
    return {
      ...errorBase,
      error: 'La comisión no puede ser negativa.',
    };
  }
  if (!Number.isFinite(entryFeePct) || entryFeePct < 0) {
    return {
      ...errorBase,
      error: 'El coste de suscripción / canon no puede ser negativo.',
    };
  }

  let shares: number;
  let nominalAmount: number | null = null;
  let grossInvestedAmount: number;

  if (isBondPercentQuoted) {
    nominalAmount = Number(value.toFixed(4));
    shares = Number((nominalAmount / 100).toFixed(6));
    grossInvestedAmount = Number((nominalAmount * (buyPrice / 100)).toFixed(4));
  } else {
    shares =
      inputMode === 'shares'
        ? Number(value.toFixed(6))
        : Number((value / buyPrice).toFixed(6));
    grossInvestedAmount =
      inputMode === 'shares'
        ? Number((shares * buyPrice).toFixed(4))
        : Number(value.toFixed(4));
  }

  const commissionFxRateToAsset =
    commissionMode === 'percent'
      ? 1
      : getCrossFxRate(resolvedCommissionCurrency, resolvedAssetCurrency, fxMap);

  const commissionOriginalAmount =
    commissionMode === 'percent'
      ? Number((grossInvestedAmount * (commissionValue / 100)).toFixed(4))
      : Number(commissionValue.toFixed(4));

  const commissionAmount =
    commissionMode === 'percent'
      ? commissionOriginalAmount
      : Number((commissionOriginalAmount * commissionFxRateToAsset).toFixed(4));

  const entryFeeAmount = Number((grossInvestedAmount * (entryFeePct / 100)).toFixed(4));
  const totalUpfrontCosts = Number((commissionAmount + entryFeeAmount).toFixed(4));
  const investedAmount = Number((grossInvestedAmount + totalUpfrontCosts).toFixed(4));

  return {
    valid: true,
    shares,
    nominalAmount,
    grossInvestedAmount,
    commissionCurrency: resolvedCommissionCurrency,
    commissionFxRateToAsset,
    commissionOriginalAmount,
    commissionAmount,
    entryFeeAmount,
    totalUpfrontCosts,
    investedAmount,
  };
}

export function buildFxRatesToBase(
  assets: Pick<AssetProfile, 'ticker' | 'price'>[],
  baseCurrency: PortfolioBaseCurrency
): Record<string, number> {
  const eurUsdAsset = assets.find((a) => a.ticker.toUpperCase() === 'EURUSD=X');
  const eurPerUsdRate =
    eurUsdAsset && eurUsdAsset.price > 0 ? 1 / eurUsdAsset.price : 1 / 1.08;
  const usdPerEurRate =
    eurUsdAsset && eurUsdAsset.price > 0 ? eurUsdAsset.price : 1.08;

  const toUsd: Record<string, number> = {
    USD: 1,
    EUR: usdPerEurRate,
    GBP: 1.27,
    CHF: 1.13,
    JPY: 0.0065,
    DKK: usdPerEurRate / 7.45,
    SEK: 0.092,
    NOK: 0.091,
    HKD: 0.128,
    CAD: 0.72,
    AUD: 0.65,
    MXN: 0.049,
    BRL: 0.175,
    CNY: 0.138,
    INR: 0.0118,
    KRW: 0.00072,
    '%': 1,
  };

  if (baseCurrency === 'USD') {
    return toUsd;
  }

  const toEur: Record<string, number> = {};
  for (const [curr, usdRate] of Object.entries(toUsd)) {
    toEur[curr] = curr === 'EUR' ? 1 : Number((usdRate * eurPerUsdRate).toFixed(6));
  }
  return toEur;
}

export function getFxMultiplier(
  currency: string,
  fxMap: Record<string, number>
): number {
  const upper = currency.trim().toUpperCase();
  return fxMap[upper] ?? 1;
}
