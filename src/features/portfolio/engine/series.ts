import type { AssetProfile, OHLCVBar } from '../../../types/market';
import { getFxMultiplier } from './fxAndAmounts';
import type {
  ActiveEvolutionPoint,
  EvaluatedPortfolioPosition,
  HistoricalPnLPoint,
} from './types';
import { computeDaysBetweenDates } from './valuation';

function getCloseForDateFromBars(
  bars: OHLCVBar[],
  targetDate: string,
  fallbackPrice: number
): number {
  if (!bars || bars.length === 0) return fallbackPrice;
  for (let i = bars.length - 1; i >= 0; i--) {
    const barDate = bars[i].time.slice(0, 10);
    if (barDate <= targetDate) {
      return bars[i].close;
    }
  }
  return bars[0].close;
}

export function buildActivePortfolioEvolutionSeries(params: {
  evaluatedPositions: EvaluatedPortfolioPosition[];
  assetsByTicker: Record<string, AssetProfile>;
  fxMap: Record<string, number>;
  maxPoints?: number;
}): ActiveEvolutionPoint[] {
  const { evaluatedPositions, assetsByTicker, fxMap, maxPoints = 60 } = params;
  const activeSelected = evaluatedPositions.filter(
    (e) => e.position.status === 'active' && e.position.includedInTotals
  );
  if (activeSelected.length === 0) return [];

  const earliestBuy = activeSelected.reduce(
    (min, e) => (e.position.boughtAt < min ? e.position.boughtAt : min),
    activeSelected[0].position.boughtAt
  );

  const dateSet = new Set<string>();
  for (const item of activeSelected) {
    const asset = assetsByTicker[item.position.ticker.toUpperCase()];
    if (!asset?.history) continue;
    for (const bar of asset.history) {
      const d = bar.time.slice(0, 10);
      if (d >= earliestBuy) {
        dateSet.add(d);
      }
    }
    dateSet.add(item.position.boughtAt);
  }

  let sortedDates = Array.from(dateSet).sort();
  if (sortedDates.length === 0) {
    sortedDates = [earliestBuy];
  }
  if (sortedDates.length > maxPoints) {
    const step = Math.ceil(sortedDates.length / maxPoints);
    const sampled: string[] = [];
    for (let i = 0; i < sortedDates.length; i += step) {
      sampled.push(sortedDates[i]);
    }
    if (sampled[sampled.length - 1] !== sortedDates[sortedDates.length - 1]) {
      sampled.push(sortedDates[sortedDates.length - 1]);
    }
    sortedDates = sampled;
  }

  const lastDate = sortedDates[sortedDates.length - 1];

  return sortedDates.map((date) => {
    let invested = 0;
    let marketValue = 0;
    const isFinalPoint = date === lastDate;

    for (const item of activeSelected) {
      const pos = item.position;
      if (pos.boughtAt > date) continue;
      const fx = getFxMultiplier(pos.currency, fxMap);
      invested += item.nativeInvested * fx;

      if (isFinalPoint) {
        marketValue += item.nativeCurrentOrSaleValue * fx;
      } else if (date === pos.boughtAt) {
        marketValue += item.nativeInvested * fx;
      } else {
        const asset = assetsByTicker[pos.ticker.toUpperCase()];
        const histClose = getCloseForDateFromBars(asset?.history ?? [], date, item.livePrice);
        if (item.isBondPercentQuoted && item.nominalAmount !== null) {
          const daysAtDate = computeDaysBetweenDates(pos.boughtAt, date);
          const principalAtDate = item.nominalAmount * (histClose / 100);
          const couponAtDate = item.nominalAmount * (item.couponPct / 100) * (daysAtDate / 365);
          marketValue += (principalAtDate + couponAtDate) * fx;
        } else {
          marketValue += pos.shares * histClose * fx;
        }
      }
    }

    const roundedInv = Number(invested.toFixed(2));
    const roundedVal = Number(marketValue.toFixed(2));
    const pnl = Number((roundedVal - roundedInv).toFixed(2));
    const pnlPct = roundedInv > 0 ? Number(((pnl / roundedInv) * 100).toFixed(2)) : 0;

    return {
      date,
      invested: roundedInv,
      marketValue: roundedVal,
      pnl,
      pnlPct,
    };
  });
}

export function buildHistoricalPnLEvolutionSeries(params: {
  evaluatedPositions: EvaluatedPortfolioPosition[];
  includeActiveUnrealized?: boolean;
}): HistoricalPnLPoint[] {
  const { evaluatedPositions, includeActiveUnrealized = true } = params;
  const soldSelected = evaluatedPositions
    .filter((e) => e.position.status === 'sold' && e.position.includedInTotals)
    .slice()
    .sort((a, b) => {
      const da = a.position.soldAt || a.position.boughtAt;
      const db = b.position.soldAt || b.position.boughtAt;
      return da.localeCompare(db);
    });

  const points: HistoricalPnLPoint[] = [];
  let runningPnL = 0;

  for (const item of soldSelected) {
    const tradePnL = Number(item.basePnL.toFixed(2));
    runningPnL = Number((runningPnL + tradePnL).toFixed(2));
    const date = item.position.soldAt || item.position.boughtAt;
    points.push({
      label: `${item.position.ticker} (${date.slice(5)})`,
      date,
      ticker: item.position.ticker,
      status: 'sold',
      tradePnL,
      cumulativePnL: runningPnL,
      invested: Number(item.baseInvested.toFixed(2)),
    });
  }

  if (includeActiveUnrealized) {
    const activeSelected = evaluatedPositions.filter(
      (e) => e.position.status === 'active' && e.position.includedInTotals
    );
    if (activeSelected.length > 0) {
      const activeUnrealizedPnL = Number(
        activeSelected.reduce((acc, item) => acc + item.basePnL, 0).toFixed(2)
      );
      const activeInvested = Number(
        activeSelected.reduce((acc, item) => acc + item.baseInvested, 0).toFixed(2)
      );
      const combinedCumulative = Number((runningPnL + activeUnrealizedPnL).toFixed(2));
      points.push({
        label: 'Vigentes (actual)',
        date: new Date().toISOString().slice(0, 10),
        ticker: `${activeSelected.length} pos.`,
        status: 'active_unrealized',
        tradePnL: activeUnrealizedPnL,
        cumulativePnL: combinedCumulative,
        invested: activeInvested,
      });
    }
  }

  return points;
}
