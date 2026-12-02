import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Info } from 'lucide-react';
import {
  DetachableChartHost,
  useDetachableWindow,
  usePortalWindow,
} from './DetachableChartWindow';
import { CandlestickSvgCanvas } from '../features/terminal/components/chart/CandlestickSvgCanvas';
import {
  ChartControlsToolbar,
  type ChartType,
} from '../features/terminal/components/chart/ChartControlsToolbar';
import { ChartCrosshairReadoutBar } from '../features/terminal/components/chart/ChartCrosshairReadoutBar';
import {
  ChartMarketSearchBar,
  type MarketAssetCandidate,
} from '../features/terminal/components/chart/ChartMarketSearchBar';
import { SupportResistanceBar } from '../features/terminal/components/chart/SupportResistanceBar';
import { analyzeWyckoffStructure } from '../features/terminal/wyckoff';
import type {
  AssetProfile,
  CandleInterval,
  ChartPeriod,
  OHLCVBar,
  SupportResistanceLevel,
} from '../types/market';
import {
  computeVisiblePriceCenter,
  lockPriceRangeForTimeZoom,
  scaleCenteredPriceRange,
  type PriceAxisDragState,
  type PriceRange,
} from '../shared/utils/chartPriceScale';
import { isDirectBondQuotedInPercent } from '../utils/formatters';
import { getMainChartSourceInfo } from '../utils/fundamentalGlossary';
import {
  advanceViewportOnAppend,
  CANDLE_INTERVAL_OPTIONS,
  clampViewport,
  getInitialVisibleBarCount,
  panViewport,
  zoomViewport,
  type ChartViewport,
} from '../utils/realtimeSeries';
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateStochastic,
  detectSupportResistanceLevels,
} from '../utils/technicalAnalysis';

export type { MarketAssetCandidate };

interface TechnicalChartProps {
  ticker: string;
  assetName: string;
  exchange: string;
  country: string;
  assetMeta: Pick<
    AssetProfile,
    'ticker' | 'name' | 'country' | 'region' | 'assetClass' | 'exchange' | 'sector'
  > & { currency?: string; quoteUnit?: 'PCT' | 'CURRENCY' };
  currency: string;
  price: number;
  previousClose: number;
  history: OHLCVBar[];
  intradayHistory: OHLCVBar[];
  intradayRange: '1d' | '5d';
  onChangeIntradayRange: (range: '1d' | '5d') => void;
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  recentPeriods: ChartPeriod[];
  recentIntervals: CandleInterval[];
  onChangePeriodOrInterval: (changed: {
    period?: ChartPeriod;
    interval?: CandleInterval;
  }) => void;
  isExactRangeCandles: boolean;
  isLoadingCandles?: boolean;
  allAssets: AssetProfile[];
  onSelectMarketAsset: (candidate: MarketAssetCandidate) => void;
  marketTime?: string;
  exchangeTimezone?: string;
  lastUpdatedAt?: string;
  isStreaming: boolean;
  onToggleStreaming: () => void;
  dataSource?: 'live' | 'catalog' | 'custom';
  showWyckoff?: boolean;
  onToggleWyckoff?: () => void;
}

export const TechnicalChart: React.FC<TechnicalChartProps> = ({
  ticker,
  assetName,
  exchange,
  country,
  assetMeta,
  currency,
  price,
  previousClose,
  history,
  intradayRange,
  onChangeIntradayRange,
  chartPeriod,
  candleInterval,
  recentPeriods,
  recentIntervals,
  onChangePeriodOrInterval,
  isExactRangeCandles,
  isLoadingCandles = false,
  allAssets,
  onSelectMarketAsset,
  marketTime,
  exchangeTimezone,
  isStreaming,
  onToggleStreaming,
  dataSource,
  showWyckoff: controlledShowWyckoff,
  onToggleWyckoff: controlledOnToggleWyckoff,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const timelineRef = useRef<HTMLDivElement>(null);

  const [width, setWidth] = useState(860);
  const [containerHeight, setContainerHeight] = useState(0);
  const [internalShowWyckoff, setInternalShowWyckoff] = useState(false);
  const showWyckoff = controlledShowWyckoff ?? internalShowWyckoff;
  const handleToggleWyckoff = controlledOnToggleWyckoff ?? (() => setInternalShowWyckoff((v) => !v));
  const [chartType, setChartType] = useState<ChartType>('candles');
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showEma200, setShowEma200] = useState(false);
  const [showBollinger, setShowBollinger] = useState(false);
  const [showRsi, setShowRsi] = useState(true);
  const [showStochastic, setShowStochastic] = useState(true);
  const [showMacd, setShowMacd] = useState(false);
  const [showSourceDetails, setShowSourceDetails] = useState(false);

  const [showSupportResistance, setShowSupportResistance] = useState(true);
  const [srLevelsPerSide, setSrLevelsPerSide] = useState<1 | 2 | 3>(2);
  const [manualSrByTicker, setManualSrByTicker] = useState<
    Record<string, SupportResistanceLevel[]>
  >({});
  const [manualSrInput, setManualSrInput] = useState('');

  const [hoverIdx, setHoverIdx] = useState<number | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isScalingPrice, setIsScalingPrice] = useState(false);
  const [manualPriceRange, setManualPriceRange] = useState<PriceRange | null>(null);

  const activeSeries = history;
  const priceQuoteAsset = useMemo(() => ({ ...assetMeta, currency }), [assetMeta, currency]);
  const isPercentQuote = useMemo(
    () => isDirectBondQuotedInPercent(priceQuoteAsset),
    [priceQuoteAsset]
  );

  const [viewport, setViewport] = useState<ChartViewport>(() => {
    const count = getInitialVisibleBarCount(
      chartPeriod,
      candleInterval,
      activeSeries.length,
      isExactRangeCandles
    );
    return clampViewport(
      Math.max(0, activeSeries.length - count),
      activeSeries.length,
      activeSeries.length,
      12
    );
  });

  const applyPeriod = useCallback(
    (tf: ChartPeriod) => {
      onChangePeriodOrInterval({ period: tf });
      if (['1H', '4H', '1D'].includes(tf) && intradayRange !== '1d') {
        onChangeIntradayRange('1d');
      } else if (['2D', '5D'].includes(tf) && intradayRange !== '5d') {
        onChangeIntradayRange('5d');
      }
    },
    [intradayRange, onChangeIntradayRange, onChangePeriodOrInterval]
  );

  const prevTickerRef = useRef(ticker);
  const prevPeriodRef = useRef(chartPeriod);
  const prevIntervalRef = useRef(candleInterval);
  const prevExactRef = useRef(isExactRangeCandles);
  const prevLenRef = useRef(activeSeries.length);

  useEffect(() => {
    const tickerChanged = prevTickerRef.current !== ticker;
    const periodChanged = prevPeriodRef.current !== chartPeriod;
    const intervalChanged = prevIntervalRef.current !== candleInterval;
    const exactChanged = prevExactRef.current !== isExactRangeCandles;
    const prevLen = prevLenRef.current;
    const lenChangedSignificantly = Math.abs(prevLen - activeSeries.length) > 15;

    prevTickerRef.current = ticker;
    prevPeriodRef.current = chartPeriod;
    prevIntervalRef.current = candleInterval;
    prevExactRef.current = isExactRangeCandles;
    prevLenRef.current = activeSeries.length;

    if (
      tickerChanged ||
      periodChanged ||
      intervalChanged ||
      exactChanged ||
      lenChangedSignificantly
    ) {
      const count = getInitialVisibleBarCount(
        chartPeriod,
        candleInterval,
        activeSeries.length,
        isExactRangeCandles
      );
      setViewport(
        clampViewport(
          Math.max(0, activeSeries.length - count),
          activeSeries.length,
          activeSeries.length,
          12
        )
      );
    } else {
      setViewport((prev) => advanceViewportOnAppend(prev, prevLen, activeSeries.length, 12));
    }
  }, [ticker, activeSeries.length, chartPeriod, candleInterval, isExactRangeCandles]);

  const intervalLabel =
    CANDLE_INTERVAL_OPTIONS.find((opt) => opt.value === candleInterval)?.label ?? candleInterval;

  const portalWin = usePortalWindow();
  const popout = useDetachableWindow({
    windowName: 'meridian-popout-terminal',
    title: `Meridian Wyckoff — Terminal · ${ticker} (${intervalLabel})`,
    defaultWidth: 1280,
    defaultHeight: 800,
  });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const targetWin = el.ownerDocument?.defaultView || window;
    const updateSize = () => {
      const next = Math.max(320, Math.floor(el.clientWidth));
      setWidth(next);
      setContainerHeight(Math.max(0, Math.floor(el.clientHeight)));
    };
    updateSize();
    const ResizeObs = (targetWin as Window & typeof globalThis).ResizeObserver || ResizeObserver;
    const ro = new ResizeObs(updateSize);
    ro.observe(el);
    targetWin.addEventListener('resize', updateSize);
    return () => {
      ro.disconnect();
      targetWin.removeEventListener('resize', updateSize);
    };
  }, [popout.isDetached, portalWin]);

  const computed = useMemo(() => {
    const closes = activeSeries.map((b) => b.close);
    const sma20 = calculateSMA(closes, 20);
    const sma50 = calculateSMA(closes, 50);
    const ema200 = calculateEMA(closes, 200);
    const bb = calculateBollingerBands(closes, 20, 2);
    const rsi = calculateRSI(closes, 14);
    const stoch = calculateStochastic(activeSeries, 14, 3, 3);
    const macd = calculateMACD(closes);
    return { sma20, sma50, ema200, bb, rsi, stoch, macd };
  }, [activeSeries]);

  const safeVp = useMemo(
    () => clampViewport(viewport.start, viewport.end, activeSeries.length, 12),
    [viewport, activeSeries.length]
  );

  const {
    visibleBars,
    visSma20,
    visSma50,
    visEma200,
    visBbUpper,
    visBbLower,
    visRsi,
    visStochK,
    visStochD,
    visMacd,
    visSignal,
    visHist,
  } = useMemo(
    () => ({
      visibleBars: activeSeries.slice(safeVp.start, safeVp.end),
      visSma20: computed.sma20.slice(safeVp.start, safeVp.end),
      visSma50: computed.sma50.slice(safeVp.start, safeVp.end),
      visEma200: computed.ema200.slice(safeVp.start, safeVp.end),
      visBbUpper: computed.bb.upper.slice(safeVp.start, safeVp.end),
      visBbLower: computed.bb.lower.slice(safeVp.start, safeVp.end),
      visRsi: computed.rsi.slice(safeVp.start, safeVp.end),
      visStochK: computed.stoch.k.slice(safeVp.start, safeVp.end),
      visStochD: computed.stoch.d.slice(safeVp.start, safeVp.end),
      visMacd: computed.macd.macd.slice(safeVp.start, safeVp.end),
      visSignal: computed.macd.signal.slice(safeVp.start, safeVp.end),
      visHist: computed.macd.histogram.slice(safeVp.start, safeVp.end),
    }),
    [activeSeries, computed, safeVp.start, safeVp.end]
  );

  const autoSR = useMemo(() => {
    if (!showSupportResistance) {
      return { supports: [], resistances: [], periodHigh: null, periodLow: null };
    }
    return detectSupportResistanceLevels(visibleBars, srLevelsPerSide);
  }, [showSupportResistance, visibleBars, srLevelsPerSide]);

  const manualLevels = useMemo(
    () => (showSupportResistance ? manualSrByTicker[ticker.toUpperCase()] ?? [] : []),
    [showSupportResistance, manualSrByTicker, ticker]
  );

  const allSrLevels = useMemo(
    () => [...autoSR.resistances, ...autoSR.supports, ...manualLevels],
    [autoSR, manualLevels]
  );

  const visibleWyckoff = useMemo(
    () => (showWyckoff ? analyzeWyckoffStructure(visibleBars) : null),
    [showWyckoff, visibleBars]
  );

  const handleAddManualSr = (kind: 'support' | 'resistance') => {
    const parsed = Number(manualSrInput.replace(',', '.'));
    if (!Number.isFinite(parsed) || parsed <= 0) return;
    const upper = ticker.toUpperCase();
    setManualSrByTicker((prev) => {
      const current = prev[upper] ?? [];
      const countKind = current.filter((l) => l.kind === kind).length + 1;
      const next: SupportResistanceLevel = {
        id: `man-${kind}-${Date.now()}`,
        label: `${kind === 'support' ? 'SM' : 'RM'}${countKind}`,
        price: parsed,
        kind,
        touches: 1,
        isManual: true,
      };
      return { ...prev, [upper]: [...current, next] };
    });
    setManualSrInput('');
    if (!showSupportResistance) setShowSupportResistance(true);
  };

  const handleRemoveManualSr = (id: string) => {
    const upper = ticker.toUpperCase();
    setManualSrByTicker((prev) => ({
      ...prev,
      [upper]: (prev[upper] ?? []).filter((l) => l.id !== id),
    }));
  };

  const handleClearManualSr = () => {
    const upper = ticker.toUpperCase();
    setManualSrByTicker((prev) => ({ ...prev, [upper]: [] }));
  };

  const padLeft = 14;
  const padRight = 68;
  const plotWidth = Math.max(180, width - padLeft - padRight);
  const rsiHeight = showRsi ? 84 : 0;
  const stochHeight = showStochastic ? 84 : 0;
  const macdHeight = showMacd ? 84 : 0;
  const axisHeight = 24;
  const mainHeight =
    popout.isDetached && containerHeight > 0
      ? Math.max(260, containerHeight - rsiHeight - stochHeight - macdHeight - axisHeight - 4)
      : 280;

  useEffect(() => {
    setManualPriceRange(null);
  }, [ticker, chartPeriod, candleInterval, intradayRange]);

  const widthRef = useRef(width);
  widthRef.current = width;
  const totalBarsRef = useRef(activeSeries.length);
  totalBarsRef.current = activeSeries.length;
  const priceScaleDragRef = useRef<PriceAxisDragState | null>(null);
  const renderedPriceExtentRef = useRef<PriceRange>({ min: 0, max: 100 });
  const autoPriceExtentRef = useRef<PriceRange>({ min: 0, max: 100 });
  const visibleCandleBoundsRef = useRef<PriceRange>({ min: 0, max: 100 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (totalBarsRef.current <= 12) return;
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const relX = e.clientX - rect.left - padLeft;
      const pWidth = Math.max(180, widthRef.current - padLeft - padRight);
      const anchorRatio = Math.max(0, Math.min(1, relX / pWidth));

      if (Math.abs(e.deltaX) > Math.abs(e.deltaY) && Math.abs(e.deltaX) > 2) {
        setViewport((prev) => {
          const span = Math.max(12, prev.end - prev.start);
          const step = Math.max(1, Math.round((e.deltaX / pWidth) * span));
          return panViewport(prev.start, prev.end, totalBarsRef.current, step, 12);
        });
        return;
      }

      // Zoom en eje de tiempo: mantener el eje de precio fijo sin recentrarlo
      setManualPriceRange((prev) =>
        lockPriceRangeForTimeZoom(prev, renderedPriceExtentRef.current)
      );
      const factor = e.deltaY < 0 ? 0.78 : 1.28;
      setViewport((prev) =>
        zoomViewport(prev.start, prev.end, totalBarsRef.current, factor, anchorRatio, 12)
      );
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [popout.isDetached, portalWin]);

  const dragStateRef = useRef({ active: false, startX: 0, origStart: 0, origEnd: 0 });

  useEffect(() => {
    const targetWin = containerRef.current?.ownerDocument?.defaultView || window;
    let rafId: number | null = null;
    let latestX = 0;
    let latestY = 0;

    const flushDrag = () => {
      rafId = null;
      if (priceScaleDragRef.current) {
        setManualPriceRange(scaleCenteredPriceRange(priceScaleDragRef.current, latestY));
        return;
      }
      if (!dragStateRef.current.active) return;
      const dx = latestX - dragStateRef.current.startX;
      const span = Math.max(12, dragStateRef.current.origEnd - dragStateRef.current.origStart);
      const barsPerPx = span / Math.max(180, widthRef.current - padLeft - padRight);
      const deltaBars = Math.round(-dx * barsPerPx);
      setViewport(
        panViewport(
          dragStateRef.current.origStart,
          dragStateRef.current.origEnd,
          totalBarsRef.current,
          deltaBars,
          12
        )
      );
    };

    const onWindowMouseMove = (e: MouseEvent) => {
      if (!priceScaleDragRef.current && !dragStateRef.current.active) return;
      latestX = e.clientX;
      latestY = e.clientY;
      if (rafId === null) {
        rafId = targetWin.requestAnimationFrame(flushDrag);
      }
    };
    const onWindowMouseUp = () => {
      if (rafId !== null) {
        targetWin.cancelAnimationFrame(rafId);
        rafId = null;
      }
      if (priceScaleDragRef.current) {
        priceScaleDragRef.current = null;
        setIsScalingPrice(false);
      }
      if (dragStateRef.current.active) {
        dragStateRef.current.active = false;
        setIsDragging(false);
      }
    };
    targetWin.addEventListener('mousemove', onWindowMouseMove);
    targetWin.addEventListener('mouseup', onWindowMouseUp);
    return () => {
      if (rafId !== null) {
        targetWin.cancelAnimationFrame(rafId);
      }
      targetWin.removeEventListener('mousemove', onWindowMouseMove);
      targetWin.removeEventListener('mouseup', onWindowMouseUp);
    };
  }, [popout.isDetached, portalWin]);

  const handlePriceAxisMouseDown = useCallback((e: React.MouseEvent<SVGRectElement>) => {
    if (e.button !== 0 || totalBarsRef.current === 0) return;
    e.preventDefault();
    const center =
      computeVisiblePriceCenter(
        visibleCandleBoundsRef.current.min,
        visibleCandleBoundsRef.current.max
      ) ?? (renderedPriceExtentRef.current.min + renderedPriceExtentRef.current.max) / 2;

    priceScaleDragRef.current = {
      startY: e.clientY,
      startSpan: Math.max(
        1e-6,
        renderedPriceExtentRef.current.max - renderedPriceExtentRef.current.min
      ),
      centerPrice: center,
      baseAutoSpan: Math.max(
        1e-6,
        autoPriceExtentRef.current.max - autoPriceExtentRef.current.min
      ),
    };
    setIsScalingPrice(true);
    setManualPriceRange(scaleCenteredPriceRange(priceScaleDragRef.current, e.clientY));
  }, []);

  const handlePriceAxisDoubleClick = useCallback(() => {
    setManualPriceRange(null);
  }, []);

  const safeVpRef = useRef(safeVp);
  safeVpRef.current = safeVp;

  const handleSvgMouseDown = useCallback((e: React.MouseEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    dragStateRef.current = {
      active: true,
      startX: e.clientX,
      origStart: safeVpRef.current.start,
      origEnd: safeVpRef.current.end,
    };
    setIsDragging(true);
  }, []);

  const handleTimelineScrub = (clientX: number) => {
    const track = timelineRef.current;
    if (!track || activeSeries.length <= 0) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    const span = safeVp.end - safeVp.start;
    const centerIdx = Math.round(ratio * activeSeries.length);
    const nextStart = Math.max(
      0,
      Math.min(activeSeries.length - span, centerIdx - Math.floor(span / 2))
    );
    setViewport({ start: nextStart, end: nextStart + span });
  };

  const handleZoomIn = () => {
    setManualPriceRange((prev) =>
      lockPriceRangeForTimeZoom(prev, renderedPriceExtentRef.current)
    );
    setViewport((prev) => zoomViewport(prev.start, prev.end, activeSeries.length, 0.72, 0.5, 12));
  };
  const handleZoomOut = () => {
    setManualPriceRange((prev) =>
      lockPriceRangeForTimeZoom(prev, renderedPriceExtentRef.current)
    );
    setViewport((prev) => zoomViewport(prev.start, prev.end, activeSeries.length, 1.38, 0.5, 12));
  };
  const handlePanLeft = () =>
    setViewport((prev) =>
      panViewport(
        prev.start,
        prev.end,
        activeSeries.length,
        -Math.max(4, Math.round((prev.end - prev.start) * 0.28)),
        12
      )
    );
  const handlePanRight = () =>
    setViewport((prev) =>
      panViewport(
        prev.start,
        prev.end,
        activeSeries.length,
        Math.max(4, Math.round((prev.end - prev.start) * 0.28)),
        12
      )
    );
  const handleJumpLatest = () =>
    setViewport((prev) => {
      const span = Math.max(12, prev.end - prev.start);
      return clampViewport(activeSeries.length - span, activeSeries.length, activeSeries.length, 12);
    });

  const visibleCandleBounds = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    for (const b of visibleBars) {
      if (b.low < min) min = b.low;
      if (b.high > max) max = b.high;
    }
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: 0, max: 100 };
    }
    return { min, max };
  }, [visibleBars]);

  const autoPriceExtent = useMemo(() => {
    let min = Infinity;
    let max = -Infinity;
    visibleBars.forEach((b, i) => {
      if (b.low < min) min = b.low;
      if (b.high > max) max = b.high;
      if (showBollinger) {
        if (visBbLower[i] !== null && visBbLower[i]! < min) min = visBbLower[i]!;
        if (visBbUpper[i] !== null && visBbUpper[i]! > max) max = visBbUpper[i]!;
      }
      if (showSma20 && visSma20[i] !== null) {
        min = Math.min(min, visSma20[i]!);
        max = Math.max(max, visSma20[i]!);
      }
      if (showSma50 && visSma50[i] !== null) {
        min = Math.min(min, visSma50[i]!);
        max = Math.max(max, visSma50[i]!);
      }
      if (showEma200 && visEma200[i] !== null) {
        min = Math.min(min, visEma200[i]!);
        max = Math.max(max, visEma200[i]!);
      }
    });
    if (!Number.isFinite(min) || !Number.isFinite(max)) {
      return { min: 0, max: 100 };
    }
    const rawSpan = Math.max(0.0001, max - min);
    if (showSupportResistance) {
      for (const lvl of manualLevels) {
        if (lvl.price >= min - rawSpan * 0.6 && lvl.price <= max + rawSpan * 0.6) {
          min = Math.min(min, lvl.price);
          max = Math.max(max, lvl.price);
        }
      }
    }
    const pad = Math.max((max - min) * 0.08, min * 0.0004);
    return { min: min - pad, max: max + pad };
  }, [
    visibleBars,
    showBollinger,
    showSma20,
    showSma50,
    showEma200,
    visBbLower,
    visBbUpper,
    visSma20,
    visSma50,
    visEma200,
    showSupportResistance,
    manualLevels,
  ]);

  const priceExtent = manualPriceRange ?? autoPriceExtent;
  visibleCandleBoundsRef.current = visibleCandleBounds;
  autoPriceExtentRef.current = autoPriceExtent;
  renderedPriceExtentRef.current = priceExtent;

  const maxVol = useMemo(() => Math.max(1, ...visibleBars.map((b) => b.volume)), [visibleBars]);

  const macdExtent = useMemo(() => {
    let absMax = 0.001;
    for (let i = 0; i < visibleBars.length; i++) {
      const m = visMacd[i];
      const s = visSignal[i];
      const h = visHist[i];
      if (m !== null) absMax = Math.max(absMax, Math.abs(m));
      if (s !== null) absMax = Math.max(absMax, Math.abs(s));
      if (h !== null) absMax = Math.max(absMax, Math.abs(h));
    }
    return absMax * 1.15;
  }, [visibleBars.length, visMacd, visSignal, visHist]);

  const activeIdx =
    hoverIdx !== null && visibleBars[hoverIdx] ? hoverIdx : visibleBars.length - 1;
  const activeBar = visibleBars[activeIdx];

  const handleHoverIdxChange = useCallback((idx: number | null) => {
    setHoverIdx(idx);
  }, []);

  const totalLen = Math.max(1, activeSeries.length);
  const scrubLeftPct = (safeVp.start / totalLen) * 100;
  const scrubWidthPct = Math.max(3, ((safeVp.end - safeVp.start) / totalLen) * 100);
  const canPanLeft = safeVp.start > 0;
  const canPanRight = safeVp.end < activeSeries.length;

  const srcInfo = getMainChartSourceInfo(candleInterval, dataSource);

  return (
    <DetachableChartHost
      controller={popout}
      moduleLabel="Terminal"
      subtitle={`${ticker} · ${assetName} · ${intervalLabel}`}
      accent="blue"
      placeholderClassName="min-h-[260px]"
    >
      <div
        className={`bg-[#111827] overflow-hidden ${
          popout.isDetached
            ? 'flex-1 min-h-0 flex flex-col'
            : 'border border-slate-800 rounded-lg'
        }`}
      >
      <ChartMarketSearchBar
        ticker={ticker}
        assetName={assetName}
        exchange={exchange}
        country={country}
        currency={currency}
        isPercentQuote={isPercentQuote}
        assetMeta={assetMeta}
        allAssets={allAssets}
        onSelectMarketAsset={onSelectMarketAsset}
      />

      <ChartControlsToolbar
        chartPeriod={chartPeriod}
        candleInterval={candleInterval}
        recentPeriods={recentPeriods}
        recentIntervals={recentIntervals}
        chartType={chartType}
        canPanLeft={canPanLeft}
        canPanRight={canPanRight}
        visibleBarsLength={visibleBars.length}
        totalBarsLength={activeSeries.length}
        showSma20={showSma20}
        showSma50={showSma50}
        showEma200={showEma200}
        showBollinger={showBollinger}
        showRsi={showRsi}
        showStochastic={showStochastic}
        showMacd={showMacd}
        showSupportResistance={showSupportResistance}
        showWyckoff={controlledOnToggleWyckoff ? showWyckoff : false}
        onApplyPeriod={applyPeriod}
        onChangeInterval={(iv) => onChangePeriodOrInterval({ interval: iv })}
        onChangeChartType={setChartType}
        onPanLeft={handlePanLeft}
        onPanRight={handlePanRight}
        onZoomIn={handleZoomIn}
        onZoomOut={handleZoomOut}
        onJumpLatest={handleJumpLatest}
        onToggleSma20={() => setShowSma20((v) => !v)}
        onToggleSma50={() => setShowSma50((v) => !v)}
        onToggleEma200={() => setShowEma200((v) => !v)}
        onToggleBollinger={() => setShowBollinger((v) => !v)}
        onToggleRsi={() => setShowRsi((v) => !v)}
        onToggleStochastic={() => setShowStochastic((v) => !v)}
        onToggleMacd={() => setShowMacd((v) => !v)}
        onToggleSupportResistance={() => setShowSupportResistance((v) => !v)}
        onToggleWyckoff={controlledOnToggleWyckoff ? handleToggleWyckoff : undefined}
        isDetached={popout.isDetached}
        onDetachChart={popout.detach}
        onReattachChart={popout.reattach}
      />

      {showSupportResistance && (
        <SupportResistanceBar
          visibleBarsCount={visibleBars.length}
          srLevelsPerSide={srLevelsPerSide}
          autoSupports={autoSR.supports}
          autoResistances={autoSR.resistances}
          manualLevels={manualLevels}
          manualSrInput={manualSrInput}
          price={price}
          priceQuoteAsset={priceQuoteAsset}
          onChangeLevelsPerSide={setSrLevelsPerSide}
          onChangeManualInput={setManualSrInput}
          onAddManualSr={handleAddManualSr}
          onRemoveManualSr={handleRemoveManualSr}
          onClearManualSr={handleClearManualSr}
        />
      )}

      {activeBar && (
        <ChartCrosshairReadoutBar
          ticker={ticker}
          chartPeriod={chartPeriod}
          candleInterval={candleInterval}
          intervalLabel={intervalLabel}
          isLoadingCandles={isLoadingCandles}
          activeBar={activeBar}
          priceQuoteAsset={priceQuoteAsset}
          rsiValue={visRsi[activeIdx] ?? null}
          showStochastic={showStochastic}
          stochKValue={visStochK[activeIdx] ?? null}
          stochDValue={visStochD[activeIdx] ?? null}
          firstVisibleTime={visibleBars[0]?.time}
          lastVisibleTime={visibleBars[visibleBars.length - 1]?.time}
          visibleCount={visibleBars.length}
          marketTime={marketTime}
          exchangeTimezone={exchangeTimezone}
          isStreaming={isStreaming}
          dataSource={dataSource}
          onToggleStreaming={onToggleStreaming}
        />
      )}

      {/* Responsive SVG Canvas with Drag-Pan & Wheel Zoom */}
      <div
        ref={containerRef}
        className={`w-full select-none ${
          popout.isDetached ? 'flex-1 min-h-[280px] overflow-hidden' : ''
        } ${isScalingPrice ? 'cursor-ns-resize' : 'cursor-crosshair'}`}
      >
        <CandlestickSvgCanvas
          width={width}
          padLeft={padLeft}
          padRight={padRight}
          mainHeight={mainHeight}
          rsiHeight={rsiHeight}
          stochHeight={stochHeight}
          macdHeight={macdHeight}
          axisHeight={axisHeight}
          chartType={chartType}
          chartPeriod={chartPeriod}
          candleInterval={candleInterval}
          visibleBars={visibleBars}
          visSma20={visSma20}
          visSma50={visSma50}
          visEma200={visEma200}
          visBbUpper={visBbUpper}
          visBbLower={visBbLower}
          visRsi={visRsi}
          visStochK={visStochK}
          visStochD={visStochD}
          visMacd={visMacd}
          visSignal={visSignal}
          visHist={visHist}
          showSma20={showSma20}
          showSma50={showSma50}
          showEma200={showEma200}
          showBollinger={showBollinger}
          showRsi={showRsi}
          showStochastic={showStochastic}
          showMacd={showMacd}
          showSupportResistance={showSupportResistance}
          allSrLevels={allSrLevels}
          showWyckoff={showWyckoff}
          wyckoffAnalysis={visibleWyckoff}
          priceExtent={priceExtent}
          maxVol={maxVol}
          macdExtent={macdExtent}
          price={price}
          previousClose={previousClose}
          isPercentQuote={isPercentQuote}
          isDragging={isDragging || isScalingPrice}
          onMouseDown={handleSvgMouseDown}
          onHoverIdxChange={handleHoverIdxChange}
          onPriceAxisMouseDown={handlePriceAxisMouseDown}
          onPriceAxisDoubleClick={handlePriceAxisDoubleClick}
        />
      </div>

      {/* Interactive Full-History Timeline Scrubber */}
      <div className="px-4 py-2 border-t border-slate-800/80 bg-[#0D1320] flex items-center gap-3">
        <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
          {activeSeries[0]?.time ?? ''}
        </span>
        <div
          ref={timelineRef}
          role="slider"
          aria-label="Línea temporal completa del gráfico"
          aria-valuemin={0}
          aria-valuemax={activeSeries.length}
          aria-valuenow={safeVp.end}
          tabIndex={0}
          onMouseDown={(e) => handleTimelineScrub(e.clientX)}
          className="relative flex-1 h-4 bg-[#0B101B] border border-slate-800 rounded cursor-pointer overflow-hidden"
          title="Haz clic para desplazarte a cualquier punto de la serie histórica (arrastra o usa la rueda en el gráfico para hacer zoom)"
        >
          <div
            className="absolute top-0 bottom-0 bg-blue-500/30 border-x border-blue-400/80 transition-[left,width] duration-75"
            style={{
              left: `${scrubLeftPct}%`,
              width: `${Math.min(100 - scrubLeftPct, scrubWidthPct)}%`,
            }}
          />
        </div>
        <span className="text-[10px] font-mono text-slate-500 shrink-0 tabular-nums">
          {activeSeries[activeSeries.length - 1]?.time ?? ''}
        </span>
      </div>

      {/* Unobtrusive Data Source Attribution Footer */}
      <div
        data-testid="main-chart-source-bar"
        className="px-4 py-1.5 border-t border-slate-800/60 bg-[#0B101B] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500"
      >
        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
          <span>
            Fuente velas: <span className="text-slate-400">{srcInfo.label}</span>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Indicadores y S/R:{' '}
            <span className="text-slate-400">
              Cálculo local en navegador (velas {intervalLabel})
            </span>
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowSourceDetails((v) => !v)}
          aria-expanded={showSourceDetails}
          className="inline-flex items-center gap-1 text-slate-400 hover:text-blue-300 transition-colors cursor-pointer"
        >
          <Info className="w-3 h-3" aria-hidden="true" />
          <span>{showSourceDetails ? 'Ocultar detalle' : 'Ver fuentes'}</span>
        </button>
        {showSourceDetails && (
          <p className="w-full pt-1 text-[10px] font-sans text-slate-400 leading-relaxed border-t border-slate-800/60">
            {srcInfo.detail}
          </p>
        )}
      </div>
      </div>
    </DetachableChartHost>
  );
};
