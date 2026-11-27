import type {
  AssetProfile,
  CandleInterval,
  ChartPeriod,
  FundamentalMetrics,
  OHLCVBar,
} from '../../../types/market';
import { deriveAnalystRatingFromMetrics } from '../../../utils/fundamentals';
import {
  aggregateBarsByMinutes,
  aggregateDailyBars,
  aggregateSubMinuteBars,
  buildIntradayFallbackBars,
  buildSingleBarFromLiveQuote,
  deriveIntradayBarsFromDailyHistory,
  filterBarsForChartPeriod,
  isSecondLevelInterval,
  isSubDailyInterval,
  reconcileBarsWithLivePrice,
  seedOneSecondCandles,
  type RealtimeTick,
} from '../../../utils/realtimeSeries';

export type QuoteOverrideEntry = Partial<AssetProfile> & { history?: OHLCVBar[] };

export function mergeAssetsWithQuoteOverrides(
  baseAssets: AssetProfile[],
  quoteOverrides: Record<string, QuoteOverrideEntry>
): AssetProfile[] {
  return baseAssets.map((asset) => {
    const ov = quoteOverrides[asset.ticker.toUpperCase()];
    if (!ov) return asset;
    const nextPrice = ov.price ?? asset.price;
    const nextDayHigh = ov.dayHigh ?? asset.dayHigh;
    const nextDayLow = ov.dayLow ?? asset.dayLow;
    const nextIntra = ov.intradayHistory ?? asset.intradayHistory;
    let nextHistory: OHLCVBar[];

    if (ov.history && ov.history.length >= 2) {
      nextHistory = reconcileBarsWithLivePrice(ov.history, nextPrice, {
        isDailyOrHigher: true,
        dayHigh: nextDayHigh,
        dayLow: nextDayLow,
      });
    } else if (ov.history && ov.history.length === 1 && asset.history.length < 2) {
      nextHistory = reconcileBarsWithLivePrice(ov.history, nextPrice, {
        isDailyOrHigher: true,
        dayHigh: nextDayHigh,
        dayLow: nextDayLow,
      });
    } else if (ov.dataSource === 'live' && ov.price && ov.price > 0) {
      if (asset.history.length > 0) {
        nextHistory = reconcileBarsWithLivePrice(asset.history, nextPrice, {
          isDailyOrHigher: true,
          dayHigh: nextDayHigh,
          dayLow: nextDayLow,
        });
      } else {
        nextHistory = buildSingleBarFromLiveQuote({
          intradayBars: nextIntra,
          livePrice: nextPrice,
          marketTime: ov.marketTime ?? asset.marketTime,
          dayHigh: nextDayHigh,
          dayLow: nextDayLow,
          volume: ov.volume ?? asset.volume,
        });
      }
    } else {
      nextHistory = asset.history;
    }

    const mergedFundamentals: FundamentalMetrics = ov.fundamentals
      ? { ...asset.fundamentals, ...ov.fundamentals }
      : {
          ...asset.fundamentals,
          analystRating: deriveAnalystRatingFromMetrics({
            price: nextPrice,
            targetPrice: asset.fundamentals.targetPrice,
            peRatio: asset.fundamentals.peRatio,
            revenueGrowthYoY: asset.fundamentals.revenueGrowthYoY,
            assetClass: asset.assetClass,
          }),
        };

    return {
      ...asset,
      ...ov,
      fundamentals: mergedFundamentals,
      history: nextHistory,
      intradayHistory: nextIntra,
    };
  });
}

export function resolveActiveChartCandles(params: {
  selectedAsset: AssetProfile;
  candleInterval: CandleInterval;
  chartPeriod: ChartPeriod;
  oneSecondCandlesByTicker: Record<string, OHLCVBar[]>;
  exactFetchedCandles?: OHLCVBar[];
  selectedRealtimeTicks: RealtimeTick[];
  isLiveStreaming: boolean;
}): { activeChartCandles: OHLCVBar[]; isExactRangeCandles: boolean } {
  const {
    selectedAsset,
    candleInterval,
    chartPeriod,
    oneSecondCandlesByTicker,
    exactFetchedCandles,
    selectedRealtimeTicks,
    isLiveStreaming,
  } = params;

  const upper = selectedAsset.ticker.toUpperCase();
  if (isSecondLevelInterval(candleInterval)) {
    const decimals = selectedAsset.assetClass === 'Divisa' || selectedAsset.price < 5 ? 4 : 2;
    const raw1s =
      oneSecondCandlesByTicker[upper] && oneSecondCandlesByTicker[upper].length > 0
        ? oneSecondCandlesByTicker[upper]
        : seedOneSecondCandles(selectedAsset.price, decimals, 540);
    const base1s = isLiveStreaming
      ? raw1s
      : reconcileBarsWithLivePrice(raw1s, selectedAsset.price);
    if (candleInterval === '1s') {
      return { activeChartCandles: base1s.slice(-90), isExactRangeCandles: true };
    }
    const bucketSec = candleInterval === '5s' ? 5 : candleInterval === '15s' ? 15 : 30;
    return {
      activeChartCandles: aggregateSubMinuteBars(base1s, bucketSec),
      isExactRangeCandles: true,
    };
  }

  const syncBars = (bars: OHLCVBar[]) =>
    reconcileBarsWithLivePrice(bars, selectedAsset.price, {
      isDailyOrHigher: !isSubDailyInterval(candleInterval),
      dayHigh: selectedAsset.dayHigh,
      dayLow: selectedAsset.dayLow,
    });

  if (exactFetchedCandles && exactFetchedCandles.length > 0) {
    return {
      activeChartCandles: syncBars(
        filterBarsForChartPeriod(exactFetchedCandles, chartPeriod, candleInterval)
      ),
      isExactRangeCandles: true,
    };
  }

  if (['1wk', '1mo', '3mo', '1y'].includes(candleInterval)) {
    const agg = aggregateDailyBars(
      selectedAsset.history,
      candleInterval as '1wk' | '1mo' | '3mo' | '1y'
    );
    return {
      activeChartCandles: syncBars(
        filterBarsForChartPeriod(agg, chartPeriod, candleInterval)
      ),
      isExactRangeCandles: false,
    };
  }

  if (isSubDailyInterval(candleInterval)) {
    let intra: OHLCVBar[];
    if (selectedAsset.intradayHistory && selectedAsset.intradayHistory.length > 2) {
      intra = selectedAsset.intradayHistory;
      if (candleInterval === '10m') intra = aggregateBarsByMinutes(intra, 10);
      else if (candleInterval === '15m') intra = aggregateBarsByMinutes(intra, 15);
      else if (candleInterval === '30m') intra = aggregateBarsByMinutes(intra, 30);
      else if (candleInterval === '1h') intra = aggregateBarsByMinutes(intra, 60);
      else if (candleInterval === '2h') intra = aggregateBarsByMinutes(intra, 120);
      else if (candleInterval === '4h') intra = aggregateBarsByMinutes(intra, 240);
      if (intra.length <= 2 && selectedAsset.history.length >= 2) {
        intra = deriveIntradayBarsFromDailyHistory(
          selectedAsset.history,
          candleInterval,
          chartPeriod
        );
      }
    } else if (selectedAsset.history.length >= 2) {
      intra = deriveIntradayBarsFromDailyHistory(
        selectedAsset.history,
        candleInterval,
        chartPeriod
      );
    } else {
      intra = buildIntradayFallbackBars(selectedRealtimeTicks);
      if (candleInterval === '10m') intra = aggregateBarsByMinutes(intra, 10);
      else if (candleInterval === '15m') intra = aggregateBarsByMinutes(intra, 15);
      else if (candleInterval === '30m') intra = aggregateBarsByMinutes(intra, 30);
      else if (candleInterval === '1h') intra = aggregateBarsByMinutes(intra, 60);
      else if (candleInterval === '2h') intra = aggregateBarsByMinutes(intra, 120);
      else if (candleInterval === '4h') intra = aggregateBarsByMinutes(intra, 240);
    }
    return {
      activeChartCandles: syncBars(
        filterBarsForChartPeriod(intra, chartPeriod, candleInterval)
      ),
      isExactRangeCandles:
        (candleInterval === '1m' && ['1H', '4H', '1D'].includes(chartPeriod)) ||
        (candleInterval === '5m' && ['2D', '5D'].includes(chartPeriod)),
    };
  }

  return {
    activeChartCandles: syncBars(
      filterBarsForChartPeriod(selectedAsset.history, chartPeriod, candleInterval)
    ),
    isExactRangeCandles: ['2S', 'YTD', '3A'].includes(chartPeriod),
  };
}
