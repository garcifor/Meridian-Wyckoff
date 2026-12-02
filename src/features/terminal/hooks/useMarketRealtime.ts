import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { WorkspaceSection } from '../../../components/TopBar';
import type {
  MarketCandlesResponse,
  MarketFullQuoteResponse,
  MarketQuotesBatchResponse,
} from '../../../shared/contracts/marketApi';
import {
  isSameSyncedAsset,
  type SharedLiveQuote,
} from '../../../shared/contracts/liveQuote';
import { isDirectBondQuotedInPercent } from '../../../utils/formatters';
import { readJsonStorage, writeJsonStorage } from '../../../shared/utils/storage';
import type {
  AssetProfile,
  CandleInterval,
  ChartPeriod,
  FavoriteAsset,
  FundamentalMetrics,
  OHLCVBar,
} from '../../../types/market';
import {
  appendOneSecondCandle,
  appendRealtimeTick,
  CANDLE_INTERVAL_OPTIONS,
  DEFAULT_RECENT_INTERVALS,
  DEFAULT_RECENT_PERIODS,
  getAnalysisPeriodForInterval,
  isSecondLevelInterval,
  mapPeriodAndIntervalToYahoo,
  reconcileBarsWithLivePrice,
  reconcileRealtimeTicksWithPrice,
  recordRecentSelection,
  resolveAnalysisCandles,
  resolveCompatiblePeriodAndInterval,
  seedOneSecondCandles,
  seedRealtimeTicks,
  type RealtimeTick,
} from '../../../utils/realtimeSeries';
import { computeTechnicalSummary } from '../../../utils/technicalAnalysis';
import {
  mergeAssetsWithQuoteOverrides,
  resolveActiveChartCandles,
  type QuoteOverrideEntry,
} from '../utils/chartSeriesResolver';

const STORAGE_RECENT_PERIODS = 'meridian_recent_periods_v1';
const STORAGE_RECENT_INTERVALS = 'meridian_recent_intervals_v1';

interface UseMarketRealtimeParams {
  baseAssets: AssetProfile[];
  selectedTicker: string;
  favorites: FavoriteAsset[];
  portfolioTickers: string[];
  activeSection: WorkspaceSection;
  detachedSections?: ReadonlySet<WorkspaceSection>;
}

export function useMarketRealtime({
  baseAssets,
  selectedTicker,
  favorites,
  portfolioTickers,
  activeSection,
  detachedSections,
}: UseMarketRealtimeParams) {
  const [quoteOverrides, setQuoteOverrides] = useState<Record<string, QuoteOverrideEntry>>({});
  const [intradayRange, setIntradayRange] = useState<'1d' | '5d'>('1d');
  const [chartPeriod, setChartPeriod] = useState<ChartPeriod>('6M');
  const [candleInterval, setCandleInterval] = useState<CandleInterval>('1d');
  const [analysisInterval, setAnalysisInterval] = useState<CandleInterval>('1d');
  const [isLoadingCandles, setIsLoadingCandles] = useState(false);
  const [isLoadingAnalysisCandles, setIsLoadingAnalysisCandles] = useState(false);
  const [isLiveStreaming, setIsLiveStreaming] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [sharedLiveQuote, setSharedLiveQuote] = useState<SharedLiveQuote | null>(null);
  const sharedLiveQuoteRef = useRef<SharedLiveQuote | null>(null);
  sharedLiveQuoteRef.current = sharedLiveQuote;

  const [recentPeriodsState, setRecentPeriodsState] = useState<{
    displayed: ChartPeriod[];
    mruOrder: ChartPeriod[];
  }>(() =>
    readJsonStorage(STORAGE_RECENT_PERIODS, {
      displayed: DEFAULT_RECENT_PERIODS,
      mruOrder: DEFAULT_RECENT_PERIODS,
    })
  );

  const [recentIntervalsState, setRecentIntervalsState] = useState<{
    displayed: CandleInterval[];
    mruOrder: CandleInterval[];
  }>(() =>
    readJsonStorage(STORAGE_RECENT_INTERVALS, {
      displayed: DEFAULT_RECENT_INTERVALS,
      mruOrder: DEFAULT_RECENT_INTERVALS,
    })
  );

  const [candlesByKey, setCandlesByKey] = useState<Record<string, OHLCVBar[]>>({});
  const [oneSecondCandlesByTicker, setOneSecondCandlesByTicker] = useState<
    Record<string, OHLCVBar[]>
  >({});
  const [realtimeTicksByTicker, setRealtimeTicksByTicker] = useState<
    Record<string, RealtimeTick[]>
  >({});

  const realtimeTicksRef = useRef(realtimeTicksByTicker);
  realtimeTicksRef.current = realtimeTicksByTicker;
  const oneSecondCandlesRef = useRef(oneSecondCandlesByTicker);
  oneSecondCandlesRef.current = oneSecondCandlesByTicker;

  useEffect(() => {
    writeJsonStorage(STORAGE_RECENT_PERIODS, recentPeriodsState);
  }, [recentPeriodsState]);

  useEffect(() => {
    writeJsonStorage(STORAGE_RECENT_INTERVALS, recentIntervalsState);
  }, [recentIntervalsState]);

  const allAssets = useMemo<AssetProfile[]>(
    () => mergeAssetsWithQuoteOverrides(baseAssets, quoteOverrides),
    [baseAssets, quoteOverrides]
  );

  const selectedAsset = useMemo(
    () =>
      allAssets.find((a) => a.ticker.toUpperCase() === selectedTicker.toUpperCase()) ||
      allAssets[0],
    [allAssets, selectedTicker]
  );

  const selectedAssetRef = useRef(selectedAsset);
  selectedAssetRef.current = selectedAsset;

  const selectedRealtimeTicks = useMemo(() => {
    const upper = selectedAsset.ticker.toUpperCase();
    return realtimeTicksByTicker[upper] ?? seedRealtimeTicks(selectedAsset);
  }, [realtimeTicksByTicker, selectedAsset]);

  const analysisCandles = useMemo(() => {
    const upper = selectedAsset.ticker.toUpperCase();
    return resolveAnalysisCandles({
      asset: selectedAsset,
      analysisInterval,
      candlesByKey,
      chartPeriod,
      candleInterval,
      oneSecondCandles: oneSecondCandlesByTicker[upper],
      realtimeTicks: selectedRealtimeTicks,
    });
  }, [
    selectedAsset,
    analysisInterval,
    candlesByKey,
    chartPeriod,
    candleInterval,
    oneSecondCandlesByTicker,
    selectedRealtimeTicks,
  ]);

  const selectedSummary = useMemo(
    () => computeTechnicalSummary(analysisCandles),
    [analysisCandles]
  );

  const analysisIntervalMeta = useMemo(
    () => CANDLE_INTERVAL_OPTIONS.find((o) => o.value === analysisInterval),
    [analysisInterval]
  );

  const fetchLiveQuoteForTicker = useCallback(
    async (ticker: string, range: '1d' | '5d', fresh = false) => {
      const upper = ticker.toUpperCase();
      try {
        const resp = await fetch(
          `/api/market/quote/${encodeURIComponent(upper)}?intradayRange=${range}${
            fresh ? '&fresh=1' : ''
          }`
        );
        if (!resp.ok) return false;
        const data = (await resp.json()) as Partial<MarketFullQuoteResponse>;
        if (data.source === 'live' && data.price) {
          const recentShared = sharedLiveQuoteRef.current;
          const useFreshSharedPrice =
            !fresh &&
            recentShared &&
            isSameSyncedAsset(recentShared.symbol, upper) &&
            Date.now() - Date.parse(recentShared.timestamp) < 10_000 &&
            recentShared.price > 0;
          const livePrice = useFreshSharedPrice ? recentShared.price : data.price;
          const livePrevClose =
            (useFreshSharedPrice ? recentShared.previousClose : undefined) ??
            data.previousClose ??
            livePrice;
          const resolvedChange = useFreshSharedPrice
            ? Number((livePrice - livePrevClose).toFixed(livePrice < 2 ? 4 : 2))
            : data.change;
          const resolvedChangePct = useFreshSharedPrice
            ? recentShared.changePct ??
              (livePrevClose > 0
                ? Number((((livePrice - livePrevClose) / livePrevClose) * 100).toFixed(2))
                : data.changePercent)
            : data.changePercent;
          const incomingHistory =
            data.history && data.history.length > 0 ? data.history : undefined;
          const incomingIntraday =
            data.intradayHistory && data.intradayHistory.length > 0
              ? data.intradayHistory
              : undefined;

          const activeMeta = selectedAssetRef.current;
          const assetClass =
            activeMeta.ticker.toUpperCase() === upper ? activeMeta.assetClass : 'Acción';
          const existingTicks = realtimeTicksRef.current[upper] ?? [];
          if (
            existingTicks.length === 0 ||
            Math.abs(existingTicks[existingTicks.length - 1].price - livePrice) > 1e-6
          ) {
            setRealtimeTicksByTicker((prev) => ({
              ...prev,
              [upper]: reconcileRealtimeTicksWithPrice(prev[upper] ?? [], {
                ticker: upper,
                price: livePrice,
                previousClose: livePrevClose,
                assetClass,
              }),
            }));
          }

          const existing1s = oneSecondCandlesRef.current[upper];
          if (existing1s && existing1s.length > 0) {
            const last1s = existing1s[existing1s.length - 1];
            const relDiff1s = Math.abs(last1s.close - livePrice) / livePrice;
            const decimals = livePrice < 5 ? 4 : 2;
            if (relDiff1s > 0.005) {
              setOneSecondCandlesByTicker((prev) => ({
                ...prev,
                [upper]: seedOneSecondCandles(livePrice, decimals, 540),
              }));
            } else if (Math.abs(last1s.close - livePrice) > 1e-6) {
              setOneSecondCandlesByTicker((prev) => ({
                ...prev,
                [upper]: reconcileBarsWithLivePrice(prev[upper] ?? existing1s, livePrice),
              }));
            }
          }

          setQuoteOverrides((prev) => {
            const existing = prev[upper];
            const prevHist = existing?.history;
            const resolvedHistory =
              incomingHistory && incomingHistory.length >= 2
                ? incomingHistory
                : prevHist && prevHist.length >= 2
                ? prevHist
                : incomingHistory;
            const resolvedIntra =
              incomingIntraday && incomingIntraday.length > 2
                ? incomingIntraday
                : existing?.intradayHistory && existing.intradayHistory.length > 2
                ? existing.intradayHistory
                : incomingIntraday ?? [];

            const nextDayHigh = Math.max(data.dayHigh ?? livePrice, livePrice);
            const nextDayLow = Math.min(
              data.dayLow && data.dayLow > 0 ? data.dayLow : livePrice,
              livePrice
            );

            const sameLastBar = (a?: OHLCVBar[], b?: OHLCVBar[]) => {
              if (a === b) return true;
              if (!a && !b) return true;
              if (!a || !b || a.length !== b.length) return false;
              if (a.length === 0) return true;
              const la = a[a.length - 1];
              const lb = b[b.length - 1];
              return (
                la.time === lb.time &&
                la.close === lb.close &&
                la.high === lb.high &&
                la.low === lb.low &&
                la.volume === lb.volume
              );
            };

            if (
              !fresh &&
              existing &&
              existing.dataSource === 'live' &&
              existing.price === livePrice &&
              existing.previousClose === livePrevClose &&
              existing.change === resolvedChange &&
              existing.changePercent === resolvedChangePct &&
              existing.dayHigh === nextDayHigh &&
              existing.dayLow === nextDayLow &&
              existing.volume === data.volume &&
              sameLastBar(existing.history, resolvedHistory) &&
              sameLastBar(existing.intradayHistory, resolvedIntra)
            ) {
              return prev;
            }

            return {
              ...prev,
              [upper]: {
                price: livePrice,
                previousClose: livePrevClose,
                change: resolvedChange,
                changePercent: resolvedChangePct,
                dayHigh: nextDayHigh,
                dayLow: nextDayLow,
                week52High: data.week52High,
                week52Low: data.week52Low,
                volume: data.volume,
                ...(resolvedHistory ? { history: resolvedHistory } : {}),
                intradayHistory: resolvedIntra,
                exchangeTimezone: data.exchangeTimezone,
                marketTime: data.marketTime,
                lastUpdatedAt: data.fetchedAt ?? new Date().toISOString(),
                currency: data.currency || existing?.currency,
                exchange: data.exchange || existing?.exchange,
                ...(data.quoteUnit ? { quoteUnit: data.quoteUnit } : {}),
                ...(data.fundamentals
                  ? { fundamentals: data.fundamentals as FundamentalMetrics }
                  : {}),
                dataSource: 'live',
              },
            };
          });
          return true;
        }
      } catch {
        // Offline or network error; keep existing data
      }
      return false;
    },
    []
  );

  const refreshTickersBatch = useCallback(
    async (rawTickers: string[], fresh = false): Promise<boolean> => {
      const tickers = Array.from(
        new Set(rawTickers.map((t) => t.trim().toUpperCase()).filter(Boolean))
      ).slice(0, 30);
      if (tickers.length === 0) return false;

      try {
        const res = await fetch(
          `/api/market/quotes?tickers=${encodeURIComponent(tickers.join(','))}${
            fresh ? '&fresh=1' : ''
          }`
        );
        if (!res.ok) return false;
        const payload = (await res.json()) as Partial<MarketQuotesBatchResponse> | null;
        if (!payload?.quotes) return false;
        const syncIso = new Date().toISOString();
        setQuoteOverrides((prev) => {
          let changed = false;
          const next = { ...prev };
          for (const [ticker, q] of Object.entries(payload.quotes!)) {
            const existing = next[ticker];
            if (
              !fresh &&
              existing &&
              existing.dataSource === 'live' &&
              existing.price === q.price &&
              existing.change === q.change &&
              existing.changePercent === q.changePercent &&
              existing.dayHigh === q.dayHigh &&
              existing.dayLow === q.dayLow &&
              existing.volume === q.volume
            ) {
              continue;
            }
            changed = true;
            const { fundamentals: qFund, ...restQuote } = q;
            next[ticker] = {
              ...(existing || {}),
              ...restQuote,
              ...(qFund ? { fundamentals: qFund as FundamentalMetrics } : {}),
              lastUpdatedAt: syncIso,
              ...(existing?.history ? { history: existing.history } : {}),
              ...(existing?.intradayHistory
                ? { intradayHistory: existing.intradayHistory }
                : {}),
              dataSource: 'live',
            };
          }
          return changed ? next : prev;
        });
        return true;
      } catch {
        return false;
      }
    },
    []
  );

  const applyImportedLiveProfiles = useCallback(
    (added: AssetProfile[]) => {
      if (added.length === 0) return;
      setQuoteOverrides((prev) => {
        const next = { ...prev };
        for (const item of added) {
          if (item.dataSource === 'live' && item.price > 0) {
            next[item.ticker.toUpperCase()] = {
              price: item.price,
              previousClose: item.previousClose,
              change: item.change,
              changePercent: item.changePercent,
              dayHigh: item.dayHigh,
              dayLow: item.dayLow,
              week52High: item.week52High,
              week52Low: item.week52Low,
              volume: item.volume,
              currency: item.currency,
              exchange: item.exchange,
              ...(item.quoteUnit ? { quoteUnit: item.quoteUnit } : {}),
              ...(item.fundamentals ? { fundamentals: item.fundamentals } : {}),
              history: item.history,
              lastUpdatedAt: item.lastUpdatedAt,
              dataSource: 'live',
            };
          }
        }
        return next;
      });
      void refreshTickersBatch(
        added.map((a) => a.ticker),
        true
      );
    },
    [refreshTickersBatch]
  );

  const syncBatchWatchlistQuotes = useCallback(
    (favList: FavoriteAsset[]) => {
      const ordered = [
        ...favList.filter((f) => f.isPreferred),
        ...favList.filter((f) => !f.isPreferred),
      ];
      refreshTickersBatch([
        ...portfolioTickers,
        'EURUSD=X',
        ...ordered.map((f) => f.ticker),
      ]);
    },
    [portfolioTickers, refreshTickersBatch]
  );

  const fetchCandlesForTicker = useCallback(
    async (
      ticker: string,
      period: ChartPeriod,
      interval: CandleInterval,
      fresh = false
    ) => {
      if (isSecondLevelInterval(interval)) return;
      if (interval === '1d' && !['10A', 'Todo'].includes(period)) return;
      const upper = ticker.toUpperCase();
      const { range, yahooInterval } = mapPeriodAndIntervalToYahoo(period, interval);
      const cacheKey = `${upper}:${period}:${interval}`;
      try {
        const resp = await fetch(
          `/api/market/candles/${encodeURIComponent(
            upper
          )}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(
            interval === '10m' || interval === '2h' || interval === '4h' || interval === '1y'
              ? interval
              : yahooInterval
          )}${fresh ? '&fresh=1' : ''}`
        );
        if (!resp.ok) return;
        const data = (await resp.json()) as Partial<MarketCandlesResponse>;
        if (data.bars && data.bars.length > 0) {
          const incoming = data.bars;
          setCandlesByKey((prev) => {
            const existing = prev[cacheKey];
            if (existing && existing.length === incoming.length) {
              const a = existing[existing.length - 1];
              const b = incoming[incoming.length - 1];
              if (
                a.time === b.time &&
                a.open === b.open &&
                a.high === b.high &&
                a.low === b.low &&
                a.close === b.close &&
                a.volume === b.volume
              ) {
                return prev;
              }
            }
            return {
              ...prev,
              [cacheKey]: incoming,
            };
          });
        }
      } catch {
        // Offline or network error; keep fallback series
      }
    },
    []
  );

  const handleChangePeriodOrInterval = useCallback(
    (changed: { period?: ChartPeriod; interval?: CandleInterval }) => {
      const next = resolveCompatiblePeriodAndInterval(chartPeriod, candleInterval, changed);
      setChartPeriod(next.period);
      setCandleInterval(next.interval);
      if (changed.period || next.period !== chartPeriod) {
        setRecentPeriodsState((prev) =>
          recordRecentSelection(prev.displayed, prev.mruOrder, next.period, 5)
        );
      }
      if (changed.interval || next.interval !== candleInterval) {
        setAnalysisInterval(next.interval);
        setRecentIntervalsState((prev) =>
          recordRecentSelection(prev.displayed, prev.mruOrder, next.interval, 5)
        );
      }
      if (['1H', '4H', '1D'].includes(next.period) && intradayRange !== '1d') {
        setIntradayRange('1d');
      } else if (['2D', '5D'].includes(next.period) && intradayRange !== '5d') {
        setIntradayRange('5d');
      }
    },
    [chartPeriod, candleInterval, intradayRange]
  );

  // Sync batch live quotes for favorite & portfolio tickers on startup & every 25s (10s in Carteras)
  useEffect(() => {
    syncBatchWatchlistQuotes(favorites);
    if (!isLiveStreaming) return;
    const isCarterasVisible =
      activeSection === 'carteras' || Boolean(detachedSections?.has('carteras'));
    const intervalMs = isCarterasVisible ? 10_000 : 25_000;
    const timer = window.setInterval(() => {
      syncBatchWatchlistQuotes(favorites);
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [favorites, isLiveStreaming, activeSection, detachedSections, syncBatchWatchlistQuotes]);

  // Automatically load real 5Y history + real intraday bars whenever active asset or intradayRange changes
  useEffect(() => {
    const asset = selectedAssetRef.current;
    const upper = asset.ticker.toUpperCase();
    setRealtimeTicksByTicker((prev) => {
      if (prev[upper] && prev[upper].length > 0) return prev;
      return {
        ...prev,
        [upper]: seedRealtimeTicks(asset),
      };
    });
    void fetchLiveQuoteForTicker(upper, intradayRange);
  }, [selectedAsset.ticker, intradayRange, fetchLiveQuoteForTicker]);

  // Keep fallback realtime ticks & 1s bars synchronized whenever selectedAsset.price changes
  useEffect(() => {
    const upper = selectedAsset.ticker.toUpperCase();
    const price = selectedAsset.price;
    if (!Number.isFinite(price) || price <= 0) return;

    setRealtimeTicksByTicker((prev) => {
      const existing = prev[upper];
      if (!existing || existing.length === 0) return prev;
      const last = existing[existing.length - 1];
      const relDiff = Math.abs(last.price - price) / price;
      if (relDiff <= 0.005 && selectedAsset.dataSource !== 'live') return prev;
      if (Math.abs(last.price - price) < 1e-6) return prev;
      return {
        ...prev,
        [upper]: reconcileRealtimeTicksWithPrice(existing, selectedAsset),
      };
    });

    setOneSecondCandlesByTicker((prev) => {
      const existing = prev[upper];
      if (!existing || existing.length === 0) return prev;
      const last = existing[existing.length - 1];
      const relDiff = Math.abs(last.close - price) / price;
      if (relDiff <= 0.005) return prev;
      const decimals = selectedAsset.assetClass === 'Divisa' || price < 5 ? 4 : 2;
      return {
        ...prev,
        [upper]: seedOneSecondCandles(price, decimals, 540),
      };
    });
  }, [selectedAsset]);

  // Load requested candle granularity & period whenever asset, chartPeriod, or candleInterval changes
  useEffect(() => {
    const upper = selectedAsset.ticker.toUpperCase();
    if (isSecondLevelInterval(candleInterval)) {
      const asset = selectedAssetRef.current;
      const decimals = asset.assetClass === 'Divisa' || asset.price < 5 ? 4 : 2;
      setOneSecondCandlesByTicker((prev) => {
        if (prev[upper] && prev[upper].length >= 450) return prev;
        return {
          ...prev,
          [upper]: seedOneSecondCandles(asset.price, decimals, 540),
        };
      });
      return;
    }
    if (candleInterval === '1d' && !['10A', 'Todo'].includes(chartPeriod)) {
      return;
    }
    let cancelled = false;
    setIsLoadingCandles(true);
    fetchCandlesForTicker(upper, chartPeriod, candleInterval).finally(() => {
      if (!cancelled) setIsLoadingCandles(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAsset.ticker, chartPeriod, candleInterval, fetchCandlesForTicker]);

  // Load candles for the selected Technical Analysis timeframe whenever asset or analysisInterval changes
  useEffect(() => {
    const upper = selectedAsset.ticker.toUpperCase();
    if (isSecondLevelInterval(analysisInterval)) {
      const asset = selectedAssetRef.current;
      const decimals = asset.assetClass === 'Divisa' || asset.price < 5 ? 4 : 2;
      setOneSecondCandlesByTicker((prev) => {
        if (prev[upper] && prev[upper].length >= 450) return prev;
        return {
          ...prev,
          [upper]: seedOneSecondCandles(asset.price, decimals, 540),
        };
      });
      setIsLoadingAnalysisCandles(false);
      return;
    }
    if (analysisInterval === '1d') {
      setIsLoadingAnalysisCandles(false);
      return;
    }
    const analysisFetchPeriod = getAnalysisPeriodForInterval(analysisInterval);
    let cancelled = false;
    setIsLoadingAnalysisCandles(true);
    fetchCandlesForTicker(upper, analysisFetchPeriod, analysisInterval).finally(() => {
      if (!cancelled) setIsLoadingAnalysisCandles(false);
    });
    return () => {
      cancelled = true;
    };
  }, [selectedAsset.ticker, analysisInterval, fetchCandlesForTicker]);

  // Live 1-second candle stream when chart or analysis uses second-level intervals
  useEffect(() => {
    if (
      (!isSecondLevelInterval(candleInterval) && !isSecondLevelInterval(analysisInterval)) ||
      !isLiveStreaming
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      const asset = selectedAssetRef.current;
      const upper = asset.ticker.toUpperCase();
      const decimals = asset.assetClass === 'Divisa' || asset.price < 5 ? 4 : 2;
      const existing =
        oneSecondCandlesRef.current[upper] && oneSecondCandlesRef.current[upper].length > 0
          ? oneSecondCandlesRef.current[upper]
          : seedOneSecondCandles(asset.price, decimals, 540);
      const next = appendOneSecondCandle(existing, asset.price, decimals, new Date(), 600);
      setOneSecondCandlesByTicker((prev) => ({
        ...prev,
        [upper]: next,
      }));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [candleInterval, analysisInterval, isLiveStreaming]);

  // Real-time 5s market quote polling when live streaming is enabled
  useEffect(() => {
    if (!isLiveStreaming) return;
    const timer = window.setInterval(() => {
      const asset = selectedAssetRef.current;
      const upper = asset.ticker.toUpperCase();
      if (asset.dataSource === 'live' || asset.dataSource === 'catalog') {
        void fetchLiveQuoteForTicker(upper, intradayRange);
        if (
          !isSecondLevelInterval(candleInterval) &&
          (candleInterval !== '1d' || ['10A', 'Todo'].includes(chartPeriod))
        ) {
          void fetchCandlesForTicker(upper, chartPeriod, candleInterval);
        }
        const analysisFetchPeriod = getAnalysisPeriodForInterval(analysisInterval);
        if (
          !isSecondLevelInterval(analysisInterval) &&
          analysisInterval !== '1d' &&
          (analysisInterval !== candleInterval || analysisFetchPeriod !== chartPeriod)
        ) {
          void fetchCandlesForTicker(upper, analysisFetchPeriod, analysisInterval);
        }
        return;
      }
      const decimals = asset.assetClass === 'Divisa' || asset.price < 2 ? 4 : 2;
      const currentTicks =
        realtimeTicksRef.current[upper] && realtimeTicksRef.current[upper].length > 0
          ? realtimeTicksRef.current[upper]
          : seedRealtimeTicks(asset);
      const nextTicks = appendRealtimeTick(
        currentTicks,
        asset.price,
        decimals,
        Math.random() - 0.5,
        48,
        new Date(),
        0.0008
      );
      setRealtimeTicksByTicker((prev) => ({
        ...prev,
        [upper]: nextTicks,
      }));
    }, 5_000);

    return () => window.clearInterval(timer);
  }, [
    isLiveStreaming,
    intradayRange,
    chartPeriod,
    candleInterval,
    analysisInterval,
    fetchLiveQuoteForTicker,
    fetchCandlesForTicker,
  ]);

  const handleResetRealtime = useCallback(() => {
    const asset = selectedAssetRef.current;
    void fetchLiveQuoteForTicker(asset.ticker, intradayRange, true);
    void fetchCandlesForTicker(asset.ticker, chartPeriod, candleInterval, true);
    if (!isSecondLevelInterval(analysisInterval) && analysisInterval !== '1d') {
      void fetchCandlesForTicker(
        asset.ticker,
        getAnalysisPeriodForInterval(analysisInterval),
        analysisInterval,
        true
      );
    }
  }, [
    fetchLiveQuoteForTicker,
    fetchCandlesForTicker,
    intradayRange,
    chartPeriod,
    candleInterval,
    analysisInterval,
  ]);

  const applyExternalLiveQuote = useCallback((quote: SharedLiveQuote) => {
    if (!quote || !Number.isFinite(quote.price) || quote.price <= 0) return;
    const active = selectedAssetRef.current;
    const matchesActive = active ? isSameSyncedAsset(quote.symbol, active.ticker) : false;

    if (matchesActive) {
      setSharedLiveQuote((prev) => {
        if (
          prev &&
          prev.symbol === quote.symbol &&
          prev.price === quote.price &&
          prev.bid === quote.bid &&
          prev.ask === quote.ask &&
          prev.changePct === quote.changePct
        ) {
          return prev;
        }
        return quote;
      });
    }

    if (matchesActive && active && isDirectBondQuotedInPercent(active)) {
      return;
    }

    const targetTicker = (matchesActive && active ? active.ticker : quote.symbol).toUpperCase();
    const livePrice = quote.price;

    setQuoteOverrides((prev) => {
      const existing = prev[targetTicker];
      const basePrevClose =
        quote.previousClose && quote.previousClose > 0
          ? quote.previousClose
          : existing?.previousClose && existing.previousClose > 0
          ? existing.previousClose
          : matchesActive && active?.previousClose > 0
          ? active.previousClose
          : livePrice;

      const nextChange = Number((livePrice - basePrevClose).toFixed(livePrice < 2 ? 4 : 2));
      const nextChangePct =
        typeof quote.changePct === 'number' && Number.isFinite(quote.changePct)
          ? quote.changePct
          : basePrevClose > 0
          ? Number((((livePrice - basePrevClose) / basePrevClose) * 100).toFixed(2))
          : 0;

      const prevHigh = existing?.dayHigh ?? (matchesActive ? active?.dayHigh : undefined) ?? livePrice;
      const prevLow = existing?.dayLow ?? (matchesActive ? active?.dayLow : undefined) ?? livePrice;
      const nextDayHigh = Math.max(prevHigh > 0 ? prevHigh : livePrice, livePrice);
      const nextDayLow = Math.min(prevLow > 0 ? prevLow : livePrice, livePrice);

      if (
        existing &&
        existing.dataSource === 'live' &&
        existing.price === livePrice &&
        existing.previousClose === basePrevClose &&
        existing.change === nextChange &&
        existing.changePercent === nextChangePct &&
        existing.dayHigh === nextDayHigh &&
        existing.dayLow === nextDayLow
      ) {
        return prev;
      }

      return {
        ...prev,
        [targetTicker]: {
          ...(existing || {}),
          price: livePrice,
          previousClose: basePrevClose,
          change: nextChange,
          changePercent: nextChangePct,
          dayHigh: nextDayHigh,
          dayLow: nextDayLow,
          lastUpdatedAt: quote.timestamp || new Date().toISOString(),
          dataSource: 'live',
        },
      };
    });

    if (matchesActive && active) {
      const existingTicks = realtimeTicksRef.current[targetTicker] ?? [];
      if (
        existingTicks.length === 0 ||
        Math.abs(existingTicks[existingTicks.length - 1].price - livePrice) > 1e-6
      ) {
        setRealtimeTicksByTicker((prev) => ({
          ...prev,
          [targetTicker]: reconcileRealtimeTicksWithPrice(prev[targetTicker] ?? [], {
            ticker: targetTicker,
            price: livePrice,
            previousClose: quote.previousClose ?? active.previousClose ?? livePrice,
            assetClass: active.assetClass,
          }),
        }));
      }

      const existing1s = oneSecondCandlesRef.current[targetTicker];
      if (existing1s && existing1s.length > 0) {
        const last1s = existing1s[existing1s.length - 1];
        if (Math.abs(last1s.close - livePrice) > 1e-6) {
          setOneSecondCandlesByTicker((prev) => ({
            ...prev,
            [targetTicker]: reconcileBarsWithLivePrice(prev[targetTicker] ?? existing1s, livePrice),
          }));
        }
      }
    }
  }, []);

  const fetchSharedLiveTick = useCallback(
    async (ticker: string) => {
      const clean = ticker.trim().toUpperCase();
      if (!clean) return false;
      try {
        const res = await fetch(`/api/trading/quote?symbol=${encodeURIComponent(clean)}`);
        if (!res.ok) return false;
        const data = (await res.json()) as { quote?: SharedLiveQuote };
        if (data.quote && Number.isFinite(data.quote.price) && data.quote.price > 0) {
          applyExternalLiveQuote(data.quote);
          return true;
        }
      } catch {
        // Ignore transient network errors
      }
      return false;
    },
    [applyExternalLiveQuote]
  );

  // Unified 3s real-time quote hub shared by Terminal, Wyckoff Studio, and Operativa
  useEffect(() => {
    const active = selectedAssetRef.current;
    if (!active?.ticker) return;
    setSharedLiveQuote((prev) =>
      prev && isSameSyncedAsset(prev.symbol, active.ticker) ? prev : null
    );
    if (!isLiveStreaming || isDirectBondQuotedInPercent(active)) return;

    void fetchSharedLiveTick(active.ticker);
    const timer = window.setInterval(() => {
      const current = selectedAssetRef.current;
      if (!current?.ticker || isDirectBondQuotedInPercent(current)) return;
      void fetchSharedLiveTick(current.ticker);
    }, 3_000);

    return () => window.clearInterval(timer);
  }, [selectedAsset.ticker, isLiveStreaming, fetchSharedLiveTick]);

  const handleRefreshQuote = useCallback(async () => {
    const asset = selectedAssetRef.current;
    if (!asset) return;
    setIsRefreshing(true);
    await Promise.all([
      fetchLiveQuoteForTicker(asset.ticker, intradayRange, true),
      isDirectBondQuotedInPercent(asset) ? Promise.resolve(false) : fetchSharedLiveTick(asset.ticker),
    ]);
    setIsRefreshing(false);
  }, [fetchLiveQuoteForTicker, fetchSharedLiveTick, intradayRange]);

  const toggleStreaming = useCallback(() => setIsLiveStreaming((v) => !v), []);

  const activeCandleKey = `${selectedAsset.ticker.toUpperCase()}:${chartPeriod}:${candleInterval}`;
  const exactFetchedCandles = candlesByKey[activeCandleKey];

  const { activeChartCandles, isExactRangeCandles } = useMemo(
    () =>
      resolveActiveChartCandles({
        selectedAsset,
        candleInterval,
        chartPeriod,
        oneSecondCandlesByTicker,
        exactFetchedCandles,
        selectedRealtimeTicks,
        isLiveStreaming,
      }),
    [
      selectedAsset,
      candleInterval,
      chartPeriod,
      oneSecondCandlesByTicker,
      exactFetchedCandles,
      selectedRealtimeTicks,
      isLiveStreaming,
    ]
  );

  return {
    allAssets,
    selectedAsset,
    selectedRealtimeTicks,
    analysisCandles,
    selectedSummary,
    analysisIntervalMeta,
    activeChartCandles,
    isExactRangeCandles,
    intradayRange,
    setIntradayRange,
    chartPeriod,
    candleInterval,
    analysisInterval,
    setAnalysisInterval,
    recentPeriods: recentPeriodsState.displayed,
    recentIntervals: recentIntervalsState.displayed,
    isLoadingCandles,
    isLoadingAnalysisCandles,
    isLiveStreaming,
    isRefreshing,
    sharedLiveQuote,
    applyExternalLiveQuote,
    fetchLiveQuoteForTicker,
    refreshTickersBatch,
    applyImportedLiveProfiles,
    handleChangePeriodOrInterval,
    handleRefreshQuote,
    handleResetRealtime,
    toggleStreaming,
  };
}
