import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  Brush,
  CartesianGrid,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ChevronLeft,
  ChevronRight,
  Pause,
  Play,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { AssetProfile, TechnicalSummary } from '../types/market';
import {
  formatAssetPrice,
  formatNumber,
  formatPercent,
  formatVolume,
  isDirectBondQuotedInPercent,
  type BondQuoteLike,
} from '../utils/formatters';
import {
  advanceViewportOnAppend,
  buildFullRechartsHistory,
  buildIntradayRechartsData,
  clampViewport,
  formatLiveDateTime,
  panViewport,
  zoomViewport,
  type ChartViewport,
  type IntradayChartPoint,
  type RechartsHistoryPoint,
  type RealtimeTick,
} from '../utils/realtimeSeries';
import { getAssetSourceSummary } from '../utils/fundamentalGlossary';

type HistoryRangeKey = '1M' | '3M' | '6M' | '1A' | '3A' | '5A' | 'Todo';

const RANGE_DAYS: Record<HistoryRangeKey, number> = {
  '1M': 22,
  '3M': 65,
  '6M': 130,
  '1A': 252,
  '3A': 756,
  '5A': 1260,
  Todo: 100000,
};

interface RechartsPriceHistoryCardProps {
  asset: AssetProfile;
  summary: TechnicalSummary;
  realtimeTicks: RealtimeTick[];
  intradayRange: '1d' | '5d';
  onChangeIntradayRange: (range: '1d' | '5d') => void;
  isStreaming: boolean;
  onToggleStreaming: () => void;
  onResetRealtime: () => void;
}

interface CustomTooltipPayloadItem<T> {
  payload?: T;
}

interface HistoryTooltipProps {
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<RechartsHistoryPoint>>;
  asset: BondQuoteLike;
  decimals: number;
  baseClose: number;
}

const HistoryTooltip: React.FC<HistoryTooltipProps> = ({
  active,
  payload,
  asset,
  decimals,
  baseClose,
}) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const d = payload[0].payload;
  const windowReturn = baseClose > 0 ? ((d.close - baseClose) / baseClose) * 100 : d.returnPct;
  const isPositive = windowReturn >= 0;

  return (
    <div className="bg-[#0B101B]/95 border border-slate-700 rounded-md px-3 py-2.5 shadow-xl text-xs space-y-1 min-w-[190px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
        <span className="font-mono text-slate-300">{d.date}</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isPositive ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {formatPercent(windowReturn, true)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Cierre</span>
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          {formatAssetPrice(d.close, asset, decimals)}
        </span>
      </div>
      {d.sma20 !== null && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-amber-400">SMA 20</span>
          <span className="font-mono text-slate-200 tabular-nums">
            {formatAssetPrice(d.sma20, asset, decimals)}
          </span>
        </div>
      )}
      {d.sma50 !== null && (
        <div className="flex items-center justify-between gap-4">
          <span className="text-blue-400">SMA 50</span>
          <span className="font-mono text-slate-200 tabular-nums">
            {formatAssetPrice(d.sma50, asset, decimals)}
          </span>
        </div>
      )}
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Volumen</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatVolume(d.volume)}
        </span>
      </div>
    </div>
  );
};

interface IntradayTooltipProps {
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<IntradayChartPoint>>;
  asset: BondQuoteLike;
  decimals: number;
}

const IntradayTooltip: React.FC<IntradayTooltipProps> = ({
  active,
  payload,
  asset,
  decimals,
}) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const pt = payload[0].payload;
  const isUp = pt.delta >= 0;
  const unitSuffix = isDirectBondQuotedInPercent(asset) ? '%' : '';

  return (
    <div className="bg-[#0B101B]/95 border border-slate-700 rounded-md px-3 py-2 shadow-xl text-xs space-y-1 min-w-[180px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
        <span className="font-mono text-slate-300">{pt.fullTime}</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isUp ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {formatPercent(pt.deltaPct, true)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Cierre</span>
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          {formatAssetPrice(pt.price, asset, decimals)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Rango barra</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatNumber(pt.low, decimals)}
          {unitSuffix} – {formatNumber(pt.high, decimals)}
          {unitSuffix}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Volumen</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatVolume(pt.volume)}
        </span>
      </div>
    </div>
  );
};

interface FallbackTickTooltipProps {
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<RealtimeTick>>;
  asset: BondQuoteLike;
  decimals: number;
}

const FallbackTickTooltip: React.FC<FallbackTickTooltipProps> = ({
  active,
  payload,
  asset,
  decimals,
}) => {
  if (!active || !payload || payload.length === 0 || !payload[0].payload) {
    return null;
  }
  const tick = payload[0].payload;
  const isUp = tick.delta >= 0;

  return (
    <div className="bg-[#0B101B]/95 border border-slate-700 rounded-md px-3 py-2 shadow-xl text-xs space-y-1 min-w-[165px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
        <span className="font-mono text-slate-300">{tick.time}</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isUp ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {tick.delta >= 0 ? '+' : ''}
          {formatNumber(tick.deltaPct, 3)}%
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Precio</span>
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          {formatAssetPrice(tick.price, asset, decimals)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Bid / Ask</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatNumber(tick.bid, decimals)} / {formatNumber(tick.ask, decimals)}
        </span>
      </div>
    </div>
  );
};

const FooterLiveClock: React.FC = () => {
  const [clock, setClock] = useState(() => formatLiveDateTime(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => setClock(formatLiveDateTime(new Date())), 1000);
    return () => window.clearInterval(id);
  }, []);
  return <span className="tabular-nums">{clock}</span>;
};

export const RechartsPriceHistoryCard: React.FC<RechartsPriceHistoryCardProps> = React.memo(({
  asset,
  summary,
  realtimeTicks,
  intradayRange,
  onChangeIntradayRange,
  isStreaming,
  onToggleStreaming,
  onResetRealtime,
}) => {
  const [range, setRange] = useState<HistoryRangeKey>('6M');
  const [showSma20, setShowSma20] = useState(true);
  const [showSma50, setShowSma50] = useState(true);
  const [showVolume, setShowVolume] = useState(true);
  const [showPivots, setShowPivots] = useState(false);

  const decimals = asset.assetClass === 'Divisa' || asset.price < 2 ? 4 : 2;
  const isPercentQuote = isDirectBondQuotedInPercent(asset);
  const sources = getAssetSourceSummary(asset);

  const fullHistory = useMemo(
    () => buildFullRechartsHistory(asset.history),
    [asset.history]
  );

  const [histVp, setHistVp] = useState<ChartViewport>(() =>
    clampViewport(
      Math.max(0, fullHistory.length - RANGE_DAYS['6M']),
      fullHistory.length,
      fullHistory.length,
      12
    )
  );

  const applyRange = useCallback(
    (nextRange: HistoryRangeKey, total = fullHistory.length) => {
      setRange(nextRange);
      const count = Math.min(total, RANGE_DAYS[nextRange]);
      setHistVp(clampViewport(Math.max(0, total - count), total, total, 12));
    },
    [fullHistory.length]
  );

  const prevTickerRef = useRef(asset.ticker);
  const prevLenRef = useRef(fullHistory.length);
  useEffect(() => {
    const tickerChanged = prevTickerRef.current !== asset.ticker;
    const prevLen = prevLenRef.current;
    const lenChangedSignificantly = Math.abs(prevLen - fullHistory.length) > 10;
    prevTickerRef.current = asset.ticker;
    prevLenRef.current = fullHistory.length;

    if (tickerChanged || lenChangedSignificantly) {
      const count = Math.min(fullHistory.length, RANGE_DAYS[range]);
      setHistVp(
        clampViewport(Math.max(0, fullHistory.length - count), fullHistory.length, fullHistory.length, 12)
      );
    } else {
      setHistVp((prev) => advanceViewportOnAppend(prev, prevLen, fullHistory.length, 12));
    }
  }, [asset.ticker, fullHistory.length, range]);

  const safeHistVp = useMemo(
    () => clampViewport(histVp.start, histVp.end, fullHistory.length, 12),
    [histVp, fullHistory.length]
  );

  const histStartPoint = fullHistory[safeHistVp.start];
  const histEndPoint = fullHistory[safeHistVp.end - 1];
  const baseClose = histStartPoint?.close || 1;
  const periodReturn =
    histStartPoint && histEndPoint && baseClose > 0
      ? Number((((histEndPoint.close - baseClose) / baseClose) * 100).toFixed(2))
      : 0;
  const isPeriodPositive = periodReturn >= 0;
  const strokeColor = isPeriodPositive ? '#10B981' : '#F43F5E';

  const maxVolume = useMemo(() => {
    let maxV = 1;
    for (let i = safeHistVp.start; i < safeHistVp.end; i++) {
      const v = fullHistory[i]?.volume ?? 0;
      if (v > maxV) maxV = v;
    }
    return maxV;
  }, [fullHistory, safeHistVp.start, safeHistVp.end]);

  // Intraday / Real-time dataset: prefer real Yahoo intraday bars when available
  const hasRealIntraday = Boolean(asset.intradayHistory && asset.intradayHistory.length > 2);
  const realIntradayPoints = useMemo(
    () =>
      hasRealIntraday
        ? buildIntradayRechartsData(
            asset.intradayHistory!,
            asset.previousClose,
            intradayRange === '5d'
          )
        : [],
    [hasRealIntraday, asset.intradayHistory, asset.previousClose, intradayRange]
  );

  const activeRtLength = hasRealIntraday ? realIntradayPoints.length : realtimeTicks.length;
  const [rtVp, setRtVp] = useState<ChartViewport>(() =>
    clampViewport(0, activeRtLength, activeRtLength, 8)
  );

  const prevRtTickerRef = useRef(asset.ticker);
  const prevRtRangeRef = useRef(intradayRange);
  const prevRtHasRealRef = useRef(hasRealIntraday);
  const prevRtLenRef = useRef(activeRtLength);
  useEffect(() => {
    const contextChanged =
      prevRtTickerRef.current !== asset.ticker ||
      prevRtRangeRef.current !== intradayRange ||
      prevRtHasRealRef.current !== hasRealIntraday;
    const prevLen = prevRtLenRef.current;
    prevRtTickerRef.current = asset.ticker;
    prevRtRangeRef.current = intradayRange;
    prevRtHasRealRef.current = hasRealIntraday;
    prevRtLenRef.current = activeRtLength;

    if (contextChanged || Math.abs(activeRtLength - prevLen) > 15) {
      setRtVp(clampViewport(0, activeRtLength, activeRtLength, 8));
    } else {
      setRtVp((prev) => advanceViewportOnAppend(prev, prevLen, activeRtLength, 8));
    }
  }, [asset.ticker, intradayRange, hasRealIntraday, activeRtLength]);

  const safeRtVp = useMemo(
    () => clampViewport(rtVp.start, rtVp.end, activeRtLength, 8),
    [rtVp, activeRtLength]
  );

  const latestRealPoint =
    hasRealIntraday && realIntradayPoints.length > 0
      ? realIntradayPoints[realIntradayPoints.length - 1]
      : null;

  const latestFallbackTick =
    realtimeTicks.length > 0 ? realtimeTicks[realtimeTicks.length - 1] : null;
  const firstFallbackTick = realtimeTicks.length > 0 ? realtimeTicks[0] : null;
  const fallbackDelta =
    latestFallbackTick && firstFallbackTick
      ? latestFallbackTick.price - firstFallbackTick.price
      : 0;
  const fallbackDeltaPct =
    latestFallbackTick && firstFallbackTick && firstFallbackTick.price > 0
      ? ((latestFallbackTick.price - firstFallbackTick.price) / firstFallbackTick.price) * 100
      : 0;

  const isRealtimeUp = hasRealIntraday ? asset.change >= 0 : fallbackDelta >= 0;
  const realtimeStroke = isRealtimeUp ? '#3B82F6' : '#F43F5E';

  return (
    <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* Left 2 cols: Historical Performance Chart (Recharts with Zoom, Pan & Brush) */}
      <section
        aria-label="Rendimiento histórico en Recharts"
        className="xl:col-span-2 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Rendimiento Histórico ({asset.ticker})
              </h2>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  isPeriodPositive ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {formatPercent(periodReturn, true)} ({safeHistVp.end - safeHistVp.start} ses.)
              </span>
            </div>
            <p className="text-xs text-slate-400 font-mono tabular-nums">
              {histStartPoint?.date ?? '—'} → {histEndPoint?.date ?? '—'} · Velas 1D (Diaria) · Desliza la barra inferior o usa + / - para hacer zoom
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Series Toggles */}
            <div className="flex items-center gap-1 text-[11px]">
              <button
                type="button"
                onClick={() => setShowSma20((v) => !v)}
                className={`px-2 py-1 rounded border transition-colors cursor-pointer ${
                  showSma20
                    ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                    : 'bg-[#0D1320] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                SMA 20
              </button>
              <button
                type="button"
                onClick={() => setShowSma50((v) => !v)}
                className={`px-2 py-1 rounded border transition-colors cursor-pointer ${
                  showSma50
                    ? 'bg-blue-500/15 border-blue-500/40 text-blue-300'
                    : 'bg-[#0D1320] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                SMA 50
              </button>
              <button
                type="button"
                onClick={() => setShowVolume((v) => !v)}
                className={`px-2 py-1 rounded border transition-colors cursor-pointer ${
                  showVolume
                    ? 'bg-slate-700/60 border-slate-600 text-slate-200'
                    : 'bg-[#0D1320] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Volumen
              </button>
              <button
                type="button"
                onClick={() => setShowPivots((v) => !v)}
                className={`px-2 py-1 rounded border transition-colors cursor-pointer ${
                  showPivots
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : 'bg-[#0D1320] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                R1/S1
              </button>
            </div>

            {/* Zoom & Pan Buttons */}
            <div
              role="group"
              aria-label="Zoom y desplazamiento Recharts"
              className="flex items-center bg-[#0D1320] border border-slate-800 rounded p-0.5 gap-0.5"
            >
              <button
                type="button"
                disabled={safeHistVp.start <= 0}
                onClick={() =>
                  setHistVp((p) =>
                    panViewport(
                      p.start,
                      p.end,
                      fullHistory.length,
                      -Math.max(5, Math.round((p.end - p.start) * 0.28)),
                      12
                    )
                  )
                }
                aria-label="Retroceder periodo en Recharts"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={safeHistVp.end >= fullHistory.length}
                onClick={() =>
                  setHistVp((p) =>
                    panViewport(
                      p.start,
                      p.end,
                      fullHistory.length,
                      Math.max(5, Math.round((p.end - p.start) * 0.28)),
                      12
                    )
                  )
                }
                aria-label="Avanzar periodo en Recharts"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={safeHistVp.end - safeHistVp.start <= 12}
                onClick={() =>
                  setHistVp((p) => zoomViewport(p.start, p.end, fullHistory.length, 0.7, 0.5, 12))
                }
                aria-label="Acercar gráfico Recharts"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              <button
                type="button"
                disabled={safeHistVp.end - safeHistVp.start >= fullHistory.length}
                onClick={() =>
                  setHistVp((p) => zoomViewport(p.start, p.end, fullHistory.length, 1.4, 0.5, 12))
                }
                aria-label="Alejar gráfico Recharts"
                className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Timeframe Selector */}
            <div
              role="group"
              aria-label="Periodo del gráfico histórico"
              className="flex items-center bg-[#0D1320] border border-slate-800 rounded p-0.5 text-[11px]"
            >
              {(['1M', '3M', '6M', '1A', '3A', '5A', 'Todo'] as HistoryRangeKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => applyRange(key)}
                  className={`px-2 py-1 rounded font-mono transition-colors cursor-pointer ${
                    range === key
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {key}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div
          data-testid="recharts-history-container"
          className="px-3 pt-3 pb-2 h-[300px] w-full"
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ComposedChart
              data={fullHistory}
              margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
            >
              <defs>
                <linearGradient id={`histFill-${asset.ticker}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor={strokeColor} stopOpacity={0.28} />
                  <stop offset="95%" stopColor={strokeColor} stopOpacity={0.0} />
                </linearGradient>
              </defs>
              <CartesianGrid
                stroke="#1E293B"
                strokeDasharray="3 3"
                vertical={false}
              />
              <XAxis
                dataKey="shortDate"
                tick={{ fill: '#64748B', fontSize: 10 }}
                tickLine={false}
                axisLine={{ stroke: '#1E293B' }}
                minTickGap={30}
              />
              <YAxis
                yAxisId="price"
                orientation="right"
                domain={['auto', 'auto']}
                tick={{ fill: '#64748B', fontSize: 10 }}
                tickLine={false}
                axisLine={false}
                width={62}
                tickFormatter={(val: number) => `${formatNumber(val, decimals)}${isPercentQuote ? '%' : ''}`}
              />
              <YAxis
                yAxisId="vol"
                orientation="left"
                domain={[0, maxVolume * 4]}
                hide
              />
              <Tooltip
                content={
                  <HistoryTooltip
                    asset={asset}
                    decimals={decimals}
                    baseClose={baseClose}
                  />
                }
              />
              {showVolume && (
                <Bar
                  yAxisId="vol"
                  dataKey="volume"
                  fill="#334155"
                  opacity={0.42}
                  isAnimationActive={false}
                />
              )}
              {showPivots && (
                <>
                  <ReferenceLine
                    yAxisId="price"
                    y={summary.pivots.r1}
                    stroke="#F43F5E"
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                  <ReferenceLine
                    yAxisId="price"
                    y={summary.pivots.s1}
                    stroke="#10B981"
                    strokeDasharray="4 4"
                    strokeOpacity={0.75}
                  />
                </>
              )}
              <Area
                yAxisId="price"
                type="monotone"
                dataKey="close"
                stroke={strokeColor}
                strokeWidth={2}
                fillOpacity={1}
                fill={`url(#histFill-${asset.ticker})`}
                dot={fullHistory.length <= 2 ? { r: 4, fill: strokeColor, strokeWidth: 0 } : false}
                isAnimationActive={false}
              />
              {showSma20 && (
                <Line
                  yAxisId="price"
                  type="monotone"
                  dataKey="sma20"
                  stroke="#F59E0B"
                  strokeWidth={1.4}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
              {showSma50 && (
                <Line
                  yAxisId="price"
                  type="monotone"
                  dataKey="sma50"
                  stroke="#60A5FA"
                  strokeWidth={1.4}
                  dot={false}
                  connectNulls
                  isAnimationActive={false}
                />
              )}
              {fullHistory.length > 2 && (
                <Brush
                  dataKey="shortDate"
                  height={22}
                  stroke="#3B82F6"
                  fill="#0B101B"
                  travellerWidth={8}
                  startIndex={safeHistVp.start}
                  endIndex={Math.max(safeHistVp.start, safeHistVp.end - 1)}
                  onChange={(e) => {
                    if (
                      e &&
                      typeof e.startIndex === 'number' &&
                      typeof e.endIndex === 'number'
                    ) {
                      const next = clampViewport(
                        e.startIndex,
                        e.endIndex + 1,
                        fullHistory.length,
                        12
                      );
                      setHistVp((prev) =>
                        prev.start === next.start && prev.end === next.end ? prev : next
                      );
                    }
                  }}
                />
              )}
            </ComposedChart>
          </ResponsiveContainer>
        </div>

        <div
          data-testid="recharts-history-source"
          className="px-4 py-1.5 border-t border-slate-800/80 bg-[#0D1320] flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500"
        >
          <span>{sources.historyChartShort}</span>
          <span>Último cierre: {histEndPoint?.date ?? '—'}</span>
        </div>
      </section>

      {/* Right col: Real-Time Intraday Chart (Recharts with real Yahoo intraday bars + zoom/pan) */}
      <section
        aria-label="Gráfico de cotización en tiempo real"
        className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex items-center justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-sm font-display font-semibold text-slate-100">
              Intradía en Tiempo Real
            </h2>
            <p
              title={latestRealPoint?.fullTime ?? asset.marketTime ?? undefined}
              className="text-[11px] text-slate-400 font-mono tabular-nums truncate"
            >
              {hasRealIntraday
                ? `${isStreaming ? 'En vivo' : 'Pausado'} · Velas 5m · ${
                    latestRealPoint?.time ?? asset.marketTime ?? `${realIntradayPoints.length} velas`
                  }`
                : `${isStreaming ? 'Referencia' : 'Pausado'} · Ticks 5s · ${realtimeTicks.length} ticks`}
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {hasRealIntraday && (
              <div className="flex items-center bg-[#0D1320] border border-slate-800 rounded p-0.5 text-[10px] font-mono">
                <button
                  type="button"
                  onClick={() => onChangeIntradayRange('1d')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    intradayRange === '1d'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  1D
                </button>
                <button
                  type="button"
                  onClick={() => onChangeIntradayRange('5d')}
                  className={`px-1.5 py-0.5 rounded cursor-pointer ${
                    intradayRange === '5d'
                      ? 'bg-blue-600 text-white font-semibold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  5D
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onToggleStreaming}
              aria-label={isStreaming ? 'Pausar tiempo real' : 'Reanudar tiempo real'}
              className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                isStreaming
                  ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25'
                  : 'bg-[#0D1320] border-slate-700 text-slate-300 hover:text-white'
              }`}
            >
              {isStreaming ? (
                <>
                  <Pause className="w-3 h-3" aria-hidden="true" />
                  <span>Pausar</span>
                </>
              ) : (
                <>
                  <Play className="w-3 h-3" aria-hidden="true" />
                  <span>En vivo</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={onResetRealtime}
              aria-label="Actualizar serie en tiempo real"
              title="Actualizar ahora"
              className="p-1.5 rounded border border-slate-800 bg-[#0D1320] text-slate-400 hover:text-slate-100 transition-colors cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Live Telemetry & Intraday Zoom Strip */}
        <div className="px-4 py-2 bg-[#0D1320] border-b border-slate-800/80 flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-[10px] text-slate-500 block">
              {hasRealIntraday ? 'Cotización real' : 'Último tick'}
            </span>
            <span
              data-testid="realtime-last-price"
              className="font-mono font-bold text-slate-100 tabular-nums"
            >
              {Number.isFinite(asset.price) && asset.price > 0
                ? formatAssetPrice(asset.price, asset, decimals)
                : latestFallbackTick
                ? formatAssetPrice(latestFallbackTick.price, asset, decimals)
                : '—'}
            </span>
          </div>
          <div className="text-center">
            <span className="text-[10px] text-slate-500 block">Rango sesión</span>
            <span className="font-mono text-slate-300 tabular-nums">
              {formatNumber(asset.dayLow, decimals)}
              {isPercentQuote ? '%' : ''} – {formatNumber(asset.dayHigh, decimals)}
              {isPercentQuote ? '%' : ''}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={safeRtVp.start <= 0}
              onClick={() =>
                setRtVp((p) =>
                  panViewport(
                    p.start,
                    p.end,
                    activeRtLength,
                    -Math.max(4, Math.round((p.end - p.start) * 0.25)),
                    8
                  )
                )
              }
              aria-label="Retroceder en tiempo real"
              className="p-1 text-slate-400 hover:text-white rounded disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safeRtVp.end >= activeRtLength}
              onClick={() =>
                setRtVp((p) =>
                  panViewport(
                    p.start,
                    p.end,
                    activeRtLength,
                    Math.max(4, Math.round((p.end - p.start) * 0.25)),
                    8
                  )
                )
              }
              aria-label="Avanzar en tiempo real"
              className="p-1 text-slate-400 hover:text-white rounded disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safeRtVp.end - safeRtVp.start <= 8}
              onClick={() =>
                setRtVp((p) => zoomViewport(p.start, p.end, activeRtLength, 0.7, 0.5, 8))
              }
              aria-label="Acercar gráfico en tiempo real"
              className="p-1 text-slate-400 hover:text-white rounded disabled:opacity-30 cursor-pointer"
            >
              <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={safeRtVp.end - safeRtVp.start >= activeRtLength}
              onClick={() =>
                setRtVp((p) => zoomViewport(p.start, p.end, activeRtLength, 1.4, 0.5, 8))
              }
              aria-label="Alejar gráfico en tiempo real"
              className="p-1 text-slate-400 hover:text-white rounded disabled:opacity-30 cursor-pointer"
            >
              <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        <div
          data-testid="recharts-realtime-container"
          className="px-3 pt-3 pb-2 h-[248px] w-full flex-1"
        >
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            {hasRealIntraday ? (
              <AreaChart
                data={realIntradayPoints}
                margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={`rtFill-${asset.ticker}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={realtimeStroke} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={realtimeStroke} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#1E293B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1E293B' }}
                  minTickGap={34}
                />
                <YAxis
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={(val: number) => `${formatNumber(val, decimals)}${isPercentQuote ? '%' : ''}`}
                />
                <Tooltip
                  content={
                    <IntradayTooltip asset={asset} decimals={decimals} />
                  }
                />
                {asset.previousClose > 0 && (
                  <ReferenceLine
                    y={asset.previousClose}
                    stroke="#64748B"
                    strokeDasharray="3 3"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={realtimeStroke}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#rtFill-${asset.ticker})`}
                  dot={false}
                  isAnimationActive={false}
                />
                {realIntradayPoints.length > 2 && (
                  <Brush
                    dataKey="time"
                    height={20}
                    stroke="#3B82F6"
                    fill="#0B101B"
                    travellerWidth={7}
                    startIndex={safeRtVp.start}
                    endIndex={Math.max(safeRtVp.start, safeRtVp.end - 1)}
                    onChange={(e) => {
                      if (
                        e &&
                        typeof e.startIndex === 'number' &&
                        typeof e.endIndex === 'number'
                      ) {
                        const next = clampViewport(
                          e.startIndex,
                          e.endIndex + 1,
                          realIntradayPoints.length,
                          8
                        );
                        setRtVp((prev) =>
                          prev.start === next.start && prev.end === next.end ? prev : next
                        );
                      }
                    }}
                  />
                )}
              </AreaChart>
            ) : (
              <AreaChart
                data={realtimeTicks}
                margin={{ top: 8, right: 4, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={`rtFill-${asset.ticker}`} x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor={realtimeStroke} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={realtimeStroke} stopOpacity={0.0} />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="#1E293B"
                  strokeDasharray="3 3"
                  vertical={false}
                />
                <XAxis
                  dataKey="time"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1E293B' }}
                  minTickGap={34}
                />
                <YAxis
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                  tickFormatter={(val: number) => `${formatNumber(val, decimals)}${isPercentQuote ? '%' : ''}`}
                />
                <Tooltip
                  content={
                    <FallbackTickTooltip asset={asset} decimals={decimals} />
                  }
                />
                {firstFallbackTick && (
                  <ReferenceLine
                    y={firstFallbackTick.price}
                    stroke="#475569"
                    strokeDasharray="3 3"
                  />
                )}
                <Area
                  type="monotone"
                  dataKey="price"
                  stroke={realtimeStroke}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#rtFill-${asset.ticker})`}
                  dot={false}
                  isAnimationActive={false}
                />
                {realtimeTicks.length > 2 && (
                  <Brush
                    dataKey="time"
                    height={20}
                    stroke="#3B82F6"
                    fill="#0B101B"
                    travellerWidth={7}
                    startIndex={safeRtVp.start}
                    endIndex={Math.max(safeRtVp.start, safeRtVp.end - 1)}
                    onChange={(e) => {
                      if (
                        e &&
                        typeof e.startIndex === 'number' &&
                        typeof e.endIndex === 'number'
                      ) {
                        const next = clampViewport(
                          e.startIndex,
                          e.endIndex + 1,
                          realtimeTicks.length,
                          8
                        );
                        setRtVp((prev) =>
                          prev.start === next.start && prev.end === next.end ? prev : next
                        );
                      }
                    }}
                  />
                )}
              </AreaChart>
            )}
          </ResponsiveContainer>
        </div>

        {/* Footer note with exact exchange timezone, data source & real-time system timestamp */}
        <div
          data-testid="recharts-intraday-source"
          className="px-4 py-1.5 border-t border-slate-800/80 bg-[#0D1320] flex flex-col gap-0.5 text-[10px] font-mono text-slate-500"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate">
              {hasRealIntraday
                ? `${asset.exchangeTimezone ?? 'Mercado'} · `
                : 'Referencia local · '}
              <FooterLiveClock />
            </span>
            <span
              className={`font-semibold shrink-0 ${
                isRealtimeUp ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {hasRealIntraday
                ? formatPercent(asset.changePercent, true)
                : `${fallbackDelta >= 0 ? '+' : ''}${formatNumber(fallbackDeltaPct, 3)}%`}
            </span>
          </div>
          <span className="truncate text-slate-500/90">
            {sources.intradayChartShort(hasRealIntraday)}
          </span>
        </div>
      </section>
    </div>
  );
});
