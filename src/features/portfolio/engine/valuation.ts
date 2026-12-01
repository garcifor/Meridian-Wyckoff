import type { AssetProfile } from '../../../types/market';
import { isBondPercentPosition, resolveBondCouponPct } from './costs';
import { getFxMultiplier } from './fxAndAmounts';
import type {
  EvaluatedPortfolioPosition,
  PortfolioBaseCurrency,
  PortfolioCurrencyBreakdown,
  PortfolioPosition,
  PortfolioSummaryResult,
  PortfolioTotalsBucket,
} from './types';

export function computeDaysBetweenDates(startIso: string, endIso: string): number {
  const t1 = Date.parse(`${startIso.slice(0, 10)}T00:00:00Z`);
  const t2 = Date.parse(`${endIso.slice(0, 10)}T00:00:00Z`);
  if (!Number.isFinite(t1) || !Number.isFinite(t2)) return 0;
  return Math.max(0, Math.round((t2 - t1) / 86400000));
}

export function evaluatePortfolioPosition(
  position: PortfolioPosition,
  liveAsset:
    | Pick<
        AssetProfile,
        'price' | 'currency' | 'assetClass' | 'quoteUnit' | 'ticker' | 'name' | 'fundamentals'
      >
    | undefined,
  fxMap: Record<string, number>,
  referenceDateIso = new Date().toISOString().slice(0, 10)
): EvaluatedPortfolioPosition {
  const bondPct = isBondPercentPosition(position, liveAsset);
  const nominalAmount = bondPct
    ? position.nominalAmount !== undefined && position.nominalAmount > 0
      ? Number(position.nominalAmount.toFixed(4))
      : Number((position.shares * 100).toFixed(4))
    : null;

  const livePrice =
    liveAsset && Number.isFinite(liveAsset.price) && liveAsset.price > 0
      ? liveAsset.price
      : position.buyPrice;

  const upfrontCommission = position.commissionAmount ?? 0;
  const upfrontEntryFee = position.entryFeeAmount ?? 0;
  const totalUpfrontCosts = Number((upfrontCommission + upfrontEntryFee).toFixed(4));

  const grossInvested =
    position.grossInvestedAmount !== undefined
      ? position.grossInvestedAmount
      : bondPct && nominalAmount !== null
      ? Number((nominalAmount * (position.buyPrice / 100)).toFixed(4))
      : Number((position.shares * position.buyPrice).toFixed(4));

  const nativeInvested =
    position.investedAmount > 0
      ? position.investedAmount
      : Number((grossInvested + totalUpfrontCosts).toFixed(4));

  const effectiveExitOrCurrentPrice =
    position.status === 'sold' ? position.salePrice ?? livePrice : livePrice;

  const endDate =
    position.status === 'sold' && position.soldAt ? position.soldAt : referenceDateIso;
  const daysHeld = computeDaysBetweenDates(position.boughtAt, endDate);

  const couponPct = bondPct
    ? position.couponPct !== undefined &&
      Number.isFinite(position.couponPct) &&
      position.couponPct >= 0
      ? Number(position.couponPct.toFixed(4))
      : resolveBondCouponPct(liveAsset)
    : 0;

  const principalMarketValueNative =
    bondPct && nominalAmount !== null
      ? Number((nominalAmount * (effectiveExitOrCurrentPrice / 100)).toFixed(4))
      : position.status === 'sold'
      ? position.saleAmount ??
        Number((position.shares * effectiveExitOrCurrentPrice).toFixed(4))
      : Number((position.shares * livePrice).toFixed(4));

  const annualCouponNative =
    bondPct && nominalAmount !== null
      ? Number((nominalAmount * (couponPct / 100)).toFixed(4))
      : 0;

  const accruedCouponNative =
    bondPct && nominalAmount !== null
      ? position.status === 'sold' && position.accruedCouponAtSale !== undefined
        ? Number(position.accruedCouponAtSale.toFixed(4))
        : Number((nominalAmount * (couponPct / 100) * (daysHeld / 365)).toFixed(4))
      : 0;

  const nativeCurrentOrSaleValue = bondPct
    ? position.status === 'sold' && position.saleAmount !== undefined
      ? position.saleAmount
      : Number((principalMarketValueNative + accruedCouponNative).toFixed(4))
    : principalMarketValueNative;

  const terPct = Math.max(0, position.terPct ?? 0);
  const custodyPct = Math.max(0, position.custodyPct ?? 0);
  const annualOngoingCostPct = Number((terPct + custodyPct).toFixed(4));

  const annualOngoingCostNative = Number(
    (principalMarketValueNative * (annualOngoingCostPct / 100)).toFixed(4)
  );
  const accruedCustodyCostNative = Number(
    (nativeInvested * (custodyPct / 100) * (daysHeld / 365)).toFixed(4)
  );
  const accruedOngoingCostNative = Number(
    (principalMarketValueNative * (annualOngoingCostPct / 100) * (daysHeld / 365)).toFixed(4)
  );

  const isShort = position.positionSide === 'SHORT';
  const nativePnL = isShort
    ? Number(
        (
          grossInvested -
          nativeCurrentOrSaleValue -
          totalUpfrontCosts -
          accruedCustodyCostNative
        ).toFixed(4)
      )
    : Number(
        (nativeCurrentOrSaleValue - nativeInvested - accruedCustodyCostNative).toFixed(4)
      );
  const pnlPct =
    nativeInvested > 0 ? Number(((nativePnL / nativeInvested) * 100).toFixed(2)) : 0;

  const fxRateToBase = getFxMultiplier(position.currency, fxMap);
  const baseInvested = nativeInvested * fxRateToBase;
  const baseCurrentOrSaleValue = nativeCurrentOrSaleValue * fxRateToBase;
  const baseAccruedCoupon = accruedCouponNative * fxRateToBase;
  const basePnL = nativePnL * fxRateToBase;
  const baseUpfrontCosts = totalUpfrontCosts * fxRateToBase;
  const baseAnnualOngoingCost = annualOngoingCostNative * fxRateToBase;
  const baseAccruedOngoingCost = accruedOngoingCostNative * fxRateToBase;

  return {
    position,
    isBondPercentQuoted: bondPct,
    nominalAmount,
    couponPct,
    livePrice,
    effectiveExitOrCurrentPrice,
    grossInvested,
    upfrontCommission,
    upfrontEntryFee,
    totalUpfrontCosts,
    nativeInvested,
    principalMarketValueNative,
    annualCouponNative,
    accruedCouponNative,
    nativeCurrentOrSaleValue,
    nativePnL,
    pnlPct,
    annualOngoingCostPct,
    annualOngoingCostNative,
    accruedOngoingCostNative,
    accruedCustodyCostNative,
    daysHeld,
    fxRateToBase,
    baseInvested,
    baseCurrentOrSaleValue,
    baseAccruedCoupon,
    basePnL,
    baseUpfrontCosts,
    baseAnnualOngoingCost,
    baseAccruedOngoingCost,
    weightPct: null,
  };
}

export function sellPortfolioPosition(
  position: PortfolioPosition,
  liveAssetPrice: number,
  soldAt?: string,
  liveAsset?: Pick<
    AssetProfile,
    'price' | 'currency' | 'assetClass' | 'quoteUnit' | 'ticker' | 'name' | 'fundamentals'
  >
): PortfolioPosition {
  const validSalePrice =
    Number.isFinite(liveAssetPrice) && liveAssetPrice > 0 ? liveAssetPrice : position.buyPrice;
  const exitDate = soldAt || new Date().toISOString().slice(0, 10);
  const bondPct = isBondPercentPosition(position, liveAsset);

  if (bondPct) {
    const nominal =
      position.nominalAmount !== undefined && position.nominalAmount > 0
        ? position.nominalAmount
        : position.shares * 100;
    const daysHeld = computeDaysBetweenDates(position.boughtAt, exitDate);
    const couponPct =
      position.couponPct !== undefined &&
      Number.isFinite(position.couponPct) &&
      position.couponPct >= 0
        ? position.couponPct
        : resolveBondCouponPct(liveAsset);
    const principalSale = nominal * (validSalePrice / 100);
    const accruedCouponAtSale = Number(
      (nominal * (couponPct / 100) * (daysHeld / 365)).toFixed(4)
    );
    const saleAmount = Number((principalSale + accruedCouponAtSale).toFixed(4));
    return {
      ...position,
      status: 'sold',
      salePrice: validSalePrice,
      saleAmount,
      accruedCouponAtSale,
      soldAt: exitDate,
    };
  }

  const saleAmount = Number((position.shares * validSalePrice).toFixed(4));
  return {
    ...position,
    status: 'sold',
    salePrice: validSalePrice,
    saleAmount,
    soldAt: exitDate,
  };
}

export function removePortfolioPosition(
  positions: PortfolioPosition[],
  positionId: string
): PortfolioPosition[] {
  return positions.filter((p) => p.id !== positionId);
}

function emptyBucket(): PortfolioTotalsBucket {
  return {
    count: 0,
    invested: 0,
    currentValue: 0,
    pnl: 0,
    pnlPct: 0,
    upfrontCosts: 0,
    annualOngoingCost: 0,
    accruedCoupon: 0,
  };
}

function finalizeBucket(bucket: PortfolioTotalsBucket): PortfolioTotalsBucket {
  const invested = Number(bucket.invested.toFixed(2));
  const currentValue = Number(bucket.currentValue.toFixed(2));
  const pnl = Number(bucket.pnl.toFixed(2));
  const pnlPct = invested > 0 ? Number(((pnl / invested) * 100).toFixed(2)) : 0;
  return {
    count: bucket.count,
    invested,
    currentValue,
    pnl,
    pnlPct,
    upfrontCosts: Number((bucket.upfrontCosts ?? 0).toFixed(2)),
    annualOngoingCost: Number((bucket.annualOngoingCost ?? 0).toFixed(2)),
    accruedCoupon: Number((bucket.accruedCoupon ?? 0).toFixed(2)),
  };
}

export function computePortfolioSummary(params: {
  positions: PortfolioPosition[];
  assetsByTicker: Record<string, AssetProfile>;
  fxMap: Record<string, number>;
  baseCurrency: PortfolioBaseCurrency;
  referenceDateIso?: string;
}): PortfolioSummaryResult {
  const { positions, assetsByTicker, fxMap, baseCurrency, referenceDateIso } = params;

  const activeTotals = emptyBucket();
  const soldTotals = emptyBucket();
  const combinedTotals = emptyBucket();
  const byCurrency = new Map<string, PortfolioCurrencyBreakdown>();

  const evaluatedPositions = positions.map((pos) => {
    const liveAsset = assetsByTicker[pos.ticker.toUpperCase()];
    const evaluated = evaluatePortfolioPosition(pos, liveAsset, fxMap, referenceDateIso);

    if (pos.includedInTotals) {
      if (pos.status === 'active') {
        activeTotals.count += 1;
        activeTotals.invested += evaluated.baseInvested;
        activeTotals.currentValue += evaluated.baseCurrentOrSaleValue;
        activeTotals.pnl += evaluated.basePnL;
        activeTotals.upfrontCosts = (activeTotals.upfrontCosts ?? 0) + evaluated.baseUpfrontCosts;
        activeTotals.annualOngoingCost =
          (activeTotals.annualOngoingCost ?? 0) + evaluated.baseAnnualOngoingCost;
        activeTotals.accruedCoupon =
          (activeTotals.accruedCoupon ?? 0) + evaluated.baseAccruedCoupon;
      } else {
        soldTotals.count += 1;
        soldTotals.invested += evaluated.baseInvested;
        soldTotals.currentValue += evaluated.baseCurrentOrSaleValue;
        soldTotals.pnl += evaluated.basePnL;
        soldTotals.upfrontCosts = (soldTotals.upfrontCosts ?? 0) + evaluated.baseUpfrontCosts;
        soldTotals.annualOngoingCost =
          (soldTotals.annualOngoingCost ?? 0) + evaluated.baseAnnualOngoingCost;
        soldTotals.accruedCoupon =
          (soldTotals.accruedCoupon ?? 0) + evaluated.baseAccruedCoupon;
      }

      combinedTotals.count += 1;
      combinedTotals.invested += evaluated.baseInvested;
      combinedTotals.currentValue += evaluated.baseCurrentOrSaleValue;
      combinedTotals.pnl += evaluated.basePnL;
      combinedTotals.upfrontCosts =
        (combinedTotals.upfrontCosts ?? 0) + evaluated.baseUpfrontCosts;
      combinedTotals.annualOngoingCost =
        (combinedTotals.annualOngoingCost ?? 0) + evaluated.baseAnnualOngoingCost;
      combinedTotals.accruedCoupon =
        (combinedTotals.accruedCoupon ?? 0) + evaluated.baseAccruedCoupon;

      const curr = pos.currency.toUpperCase();
      const prev = byCurrency.get(curr) ?? {
        currency: curr,
        activeCount: 0,
        soldCount: 0,
        invested: 0,
        currentValue: 0,
        pnl: 0,
      };
      if (pos.status === 'active') prev.activeCount += 1;
      else prev.soldCount += 1;
      prev.invested += evaluated.nativeInvested;
      prev.currentValue += evaluated.nativeCurrentOrSaleValue;
      prev.pnl += evaluated.nativePnL;
      byCurrency.set(curr, prev);
    }

    return evaluated;
  });

  const activeValueDenom = activeTotals.currentValue;
  const weightedPositions = evaluatedPositions.map((ev) => ({
    ...ev,
    weightPct:
      ev.position.status === 'active' &&
      ev.position.includedInTotals &&
      activeValueDenom > 0
        ? Number(((ev.baseCurrentOrSaleValue / activeValueDenom) * 100).toFixed(2))
        : null,
  }));

  return {
    baseCurrency,
    activeTotals: finalizeBucket(activeTotals),
    soldTotals: finalizeBucket(soldTotals),
    combinedTotals: finalizeBucket(combinedTotals),
    evaluatedPositions: weightedPositions,
    currencyBreakdown: Array.from(byCurrency.values()).map((c) => ({
      ...c,
      invested: Number(c.invested.toFixed(2)),
      currentValue: Number(c.currentValue.toFixed(2)),
      pnl: Number(c.pnl.toFixed(2)),
    })),
  };
}
