import React, { useCallback, useEffect, useMemo, useRef } from 'react';
import type {
  CandleInterval,
  ChartPeriod,
  OHLCVBar,
  SupportResistanceLevel,
} from '../../../../types/market';
import { formatNumber } from '../../../../utils/formatters';
import { isSecondLevelInterval, isSubDailyInterval } from '../../../../utils/realtimeSeries';
import type { WyckoffAnalysisResult } from '../../wyckoff/types';
import type { ChartType } from './ChartControlsToolbar';

interface CandlestickSvgCanvasProps {
  width: number;
  padLeft: number;
  padRight: number;
  mainHeight: number;
  rsiHeight: number;
  stochHeight: number;
  macdHeight: number;
  axisHeight: number;
  chartType: ChartType;
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  visibleBars: OHLCVBar[];
  visSma20: (number | null)[];
  visSma50: (number | null)[];
  visEma200: (number | null)[];
  visBbUpper: (number | null)[];
  visBbLower: (number | null)[];
  visRsi: (number | null)[];
  visStochK: (number | null)[];
  visStochD: (number | null)[];
  visMacd: (number | null)[];
  visSignal: (number | null)[];
  visHist: (number | null)[];
  showSma20: boolean;
  showSma50: boolean;
  showEma200: boolean;
  showBollinger: boolean;
  showRsi: boolean;
  showStochastic: boolean;
  showMacd: boolean;
  showSupportResistance: boolean;
  allSrLevels: SupportResistanceLevel[];
  showWyckoff?: boolean;
  wyckoffAnalysis?: WyckoffAnalysisResult | null;
  priceExtent: { min: number; max: number };
  maxVol: number;
  macdExtent: number;
  price: number;
  previousClose: number;
  isPercentQuote: boolean;
  isDragging: boolean;
  onMouseDown: (e: React.MouseEvent<SVGSVGElement>) => void;
  onHoverIdxChange?: (idx: number | null) => void;
  onPriceAxisMouseDown?: (e: React.MouseEvent<SVGRectElement>) => void;
  onPriceAxisDoubleClick?: () => void;
}

type ChartStaticPlotProps = Omit<
  CandlestickSvgCanvasProps,
  | 'isDragging'
  | 'onMouseDown'
  | 'onHoverIdxChange'
  | 'onPriceAxisMouseDown'
  | 'onPriceAxisDoubleClick'
> & {
  plotWidth: number;
  totalHeight: number;
};

const CandlestickStaticPlot = React.memo<ChartStaticPlotProps>(({
  width,
  padLeft,
  padRight,
  mainHeight,
  rsiHeight,
  stochHeight,
  macdHeight,
  axisHeight,
  chartType,
  chartPeriod,
  candleInterval,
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
  showSma20,
  showSma50,
  showEma200,
  showBollinger,
  showRsi,
  showStochastic,
  showMacd,
  showSupportResistance,
  allSrLevels,
  showWyckoff = false,
  wyckoffAnalysis = null,
  priceExtent,
  maxVol,
  macdExtent,
  price,
  previousClose,
  isPercentQuote,
  plotWidth,
  totalHeight,
}) => {

  const n = Math.max(1, visibleBars.length);
  const stepX = plotWidth / n;
  const xAt = (idx: number) => padLeft + stepX * idx + stepX / 2;
  const yPrice = (val: number) => {
    const ratio = (val - priceExtent.min) / Math.max(1e-8, priceExtent.max - priceExtent.min);
    return 14 + (mainHeight - 54) * (1 - ratio);
  };

  const buildPolyline = (series: (number | null)[], yMapper: (v: number) => number) => {
    const segments: string[] = [];
    let current = '';
    series.forEach((val, idx) => {
      if (val === null) {
        if (current) {
          segments.push(current);
          current = '';
        }
        return;
      }
      const x = xAt(idx).toFixed(1);
      const y = yMapper(val).toFixed(1);
      current += current ? ` L${x},${y}` : `M${x},${y}`;
    });
    if (current) segments.push(current);
    return segments;
  };

  const yTicks = Array.from({ length: 5 }, (_, i) => {
    const val = priceExtent.min + ((priceExtent.max - priceExtent.min) * i) / 4;
    return { val, y: yPrice(val) };
  });

  const rsiTop = mainHeight;
  const yRsi = (val: number) => rsiTop + 14 + (rsiHeight - 24) * (1 - val / 100);
  const stochTop = mainHeight + rsiHeight;
  const yStoch = (val: number) => stochTop + 14 + (stochHeight - 24) * (1 - val / 100);
  const macdTop = mainHeight + rsiHeight + stochHeight;
  const yMacd = (val: number) =>
    macdTop + 14 + ((macdHeight - 24) / 2) * (1 - val / macdExtent);

  const areaPath = useMemo(() => {
    if (visibleBars.length === 0) return '';
    const line = visibleBars
      .map((b, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yPrice(b.close).toFixed(1)}`)
      .join(' ');
    const bottomY = (mainHeight - 40).toFixed(1);
    return `${line} L${xAt(visibleBars.length - 1).toFixed(1)},${bottomY} L${xAt(0).toFixed(1)},${bottomY} Z`;
  }, [visibleBars, width, priceExtent, mainHeight]);

  const closeLinePath = useMemo(() => {
    return visibleBars
      .map((b, i) => `${i === 0 ? 'M' : 'L'}${xAt(i).toFixed(1)},${yPrice(b.close).toFixed(1)}`)
      .join(' ');
  }, [visibleBars, width, priceExtent, mainHeight]);

  const bbAreaPath = useMemo(() => {
    if (!showBollinger) return '';
    const upperPts: string[] = [];
    const lowerPts: string[] = [];
    for (let i = 0; i < visibleBars.length; i++) {
      if (visBbUpper[i] !== null && visBbLower[i] !== null) {
        upperPts.push(`${xAt(i).toFixed(1)},${yPrice(visBbUpper[i]!).toFixed(1)}`);
        lowerPts.unshift(`${xAt(i).toFixed(1)},${yPrice(visBbLower[i]!).toFixed(1)}`);
      }
    }
    if (upperPts.length === 0) return '';
    return `M${upperPts.join(' L')} L${lowerPts.join(' L')} Z`;
  }, [showBollinger, visBbUpper, visBbLower, width, priceExtent, visibleBars.length, mainHeight]);

  const formatAxisLabel = (timeStr: string) => {
    if (isSecondLevelInterval(candleInterval) && timeStr.length >= 19) {
      return timeStr.slice(11, 19);
    }
    if (isSubDailyInterval(candleInterval) && timeStr.includes(' ')) {
      return ['1H', '4H', '1D'].includes(chartPeriod) ? timeStr.slice(11, 16) : timeStr.slice(5);
    }
    if (candleInterval === '1y') return timeStr.slice(0, 4);
    if (candleInterval === '1mo' || candleInterval === '3mo') return timeStr.slice(0, 7);
    if (visibleBars.length > 320) return timeStr.slice(0, 7);
    return timeStr.slice(2);
  };

  const livePriceY = yPrice(price);
  const showLivePriceLine =
    Number.isFinite(livePriceY) && livePriceY >= 10 && livePriceY <= mainHeight - 36;
  const isLivePositive = price >= previousClose;

  const positionedSrLevels = useMemo(() => {
    if (!showSupportResistance) return [];
    const positioned = allSrLevels
      .map((lvl) => ({ lvl, y: yPrice(lvl.price) }))
      .filter((item) => Number.isFinite(item.y) && item.y >= 8 && item.y <= mainHeight - 36)
      .sort((a, b) => a.y - b.y);

    let lastLabelY = -Infinity;
    return positioned.map((item) => {
      const labelY = Math.min(
        mainHeight - 46,
        Math.max(14, Math.max(item.y, lastLabelY + 17))
      );
      lastLabelY = labelY;
      return { ...item, labelY };
    });
  }, [showSupportResistance, allSrLevels, priceExtent, mainHeight]);

  // Batch all candles + volume bars into 6 single SVG <path> strings instead of ~2,000 DOM nodes
  const batchedSeries = useMemo(() => {
    const upWicks: string[] = [];
    const downWicks: string[] = [];
    const upBodies: string[] = [];
    const downBodies: string[] = [];
    const upVol: string[] = [];
    const downVol: string[] = [];

    const volW = Math.max(1.2, stepX * 0.62);
    const halfVolW = volW / 2;
    const bodyW = Math.max(1.5, Math.min(10, stepX * 0.64));
    const halfBodyW = bodyW / 2;
    const invPriceSpan = 1 / Math.max(1e-8, priceExtent.max - priceExtent.min);
    const plotScaleY = mainHeight - 54;
    const maxYBound = mainHeight + 4;
    const minYBound = -4;

    for (let i = 0; i < visibleBars.length; i++) {
      const bar = visibleBars[i];
      const cx = padLeft + stepX * i + stepX / 2;
      const isUp = bar.close >= bar.open;

      // Volume bar
      const vh = (bar.volume / maxVol) * 34;
      if (vh > 0.2) {
        const vx = (cx - halfVolW).toFixed(1);
        const vy = (mainHeight - 6 - vh).toFixed(1);
        const cmd = `M${vx},${vy}h${volW.toFixed(1)}v${vh.toFixed(1)}h-${volW.toFixed(1)}Z`;
        if (isUp) upVol.push(cmd);
        else downVol.push(cmd);
      }

      if (chartType === 'candles') {
        const yOpen = 14 + plotScaleY * (1 - (bar.open - priceExtent.min) * invPriceSpan);
        const yClose = 14 + plotScaleY * (1 - (bar.close - priceExtent.min) * invPriceSpan);
        const yHigh = 14 + plotScaleY * (1 - (bar.high - priceExtent.min) * invPriceSpan);
        const yLow = 14 + plotScaleY * (1 - (bar.low - priceExtent.min) * invPriceSpan);

        // Skip candles completely off-screen vertically
        if (yLow < minYBound || yHigh > maxYBound) continue;

        const cHigh = Math.max(minYBound, Math.min(maxYBound, yHigh));
        const cLow = Math.max(minYBound, Math.min(maxYBound, yLow));
        const wickCmd = `M${cx.toFixed(1)},${cHigh.toFixed(1)}V${cLow.toFixed(1)}`;
        if (isUp) upWicks.push(wickCmd);
        else downWicks.push(wickCmd);

        const rawTop = Math.min(yOpen, yClose);
        const rawBot = Math.max(rawTop + 1.5, Math.max(yOpen, yClose));
        if (rawBot >= minYBound && rawTop <= maxYBound) {
          const bTop = Math.max(minYBound, rawTop);
          const bBot = Math.min(maxYBound, rawBot);
          const bH = Math.max(1.2, bBot - bTop);
          const bx = (cx - halfBodyW).toFixed(1);
          const bodyCmd = `M${bx},${bTop.toFixed(1)}h${bodyW.toFixed(1)}v${bH.toFixed(1)}h-${bodyW.toFixed(1)}Z`;
          if (isUp) upBodies.push(bodyCmd);
          else downBodies.push(bodyCmd);
        }
      }
    }

    return {
      upWicks: upWicks.join(''),
      downWicks: downWicks.join(''),
      upBodies: upBodies.join(''),
      downBodies: downBodies.join(''),
      upVol: upVol.join(''),
      downVol: downVol.join(''),
    };
  }, [visibleBars, stepX, padLeft, priceExtent.min, priceExtent.max, mainHeight, maxVol, chartType]);

  return (
    <>
      {/* Price horizontal grid & right axis */}
      {yTicks.map((tick, idx) => (
        <g key={idx}>
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={tick.y}
            y2={tick.y}
            stroke="#1E293B"
            strokeDasharray="2 3"
          />
          <text
            x={width - padRight + 6}
            y={tick.y + 3.5}
            fill="#94A3B8"
            fontSize="10"
            fontFamily="JetBrains Mono, monospace"
          >
            {formatNumber(tick.val, tick.val < 5 ? 4 : 2)}
            {isPercentQuote ? '%' : ''}
          </text>
        </g>
      ))}

      {/* Bollinger Band Shaded Area */}
      {bbAreaPath && <path d={bbAreaPath} fill="#38BDF8" fillOpacity="0.08" />}

      {/* Wyckoff Trading Range & Event Markers Overlay */}
      {showWyckoff && wyckoffAnalysis && (
        <g data-testid="wyckoff-chart-overlay" pointerEvents="none">
          {wyckoffAnalysis.tradingRange &&
            (() => {
              const rng = wyckoffAnalysis.tradingRange;
              const isBull =
                wyckoffAnalysis.structure === 'accumulation' ||
                wyckoffAnalysis.structure === 'reaccumulation';
              const boxColor = isBull ? '#10B981' : '#F43F5E';
              const x1 = Math.max(padLeft, xAt(rng.startIndex));
              const x2 = Math.min(width - padRight, xAt(rng.endIndex));
              const yTop = Math.max(12, Math.min(mainHeight - 44, yPrice(rng.resistance)));
              const yBot = Math.max(14, Math.min(mainHeight - 40, yPrice(rng.support)));
              const boxH = Math.max(4, yBot - yTop);
              const boxW = Math.max(8, x2 - x1);
              const label = `Wyckoff · ${wyckoffAnalysis.structureLabel} (Fase ${wyckoffAnalysis.phase})`;
              const labelW = Math.min(boxW - 8, Math.max(120, label.length * 5.8 + 14));
              return (
                <g>
                  <rect
                    x={x1}
                    y={yTop}
                    width={boxW}
                    height={boxH}
                    fill={boxColor}
                    fillOpacity="0.07"
                    stroke={boxColor}
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="4 3"
                  />
                  <line
                    x1={x1}
                    x2={x2}
                    y1={yTop}
                    y2={yTop}
                    stroke={boxColor}
                    strokeWidth="1.3"
                    strokeOpacity="0.8"
                  />
                  <line
                    x1={x1}
                    x2={x2}
                    y1={yBot}
                    y2={yBot}
                    stroke={boxColor}
                    strokeWidth="1.3"
                    strokeOpacity="0.8"
                  />
                  <rect
                    x={x1 + 4}
                    y={Math.max(4, yTop - 16)}
                    width={labelW}
                    height={14}
                    rx={3}
                    fill="#1E1B4B"
                    fillOpacity="0.92"
                    stroke="#C084FC"
                    strokeOpacity="0.65"
                    strokeWidth="0.7"
                  />
                  <text
                    x={x1 + 9}
                    y={Math.max(14, yTop - 6)}
                    fill="#E9D5FF"
                    fontSize="9.5"
                    fontFamily="JetBrains Mono, monospace"
                    fontWeight="600"
                  >
                    {label}
                  </text>
                </g>
              );
            })()}

          {wyckoffAnalysis.events.map((ev) => {
            if (ev.barIndex < 0 || ev.barIndex >= visibleBars.length) return null;
            const cx = xAt(ev.barIndex);
            const anchorY = yPrice(ev.price);
            if (!Number.isFinite(anchorY)) return null;
            const isAbove = ev.position === 'above';
            const badgeY = isAbove
              ? Math.max(10, anchorY - 22)
              : Math.min(mainHeight - 46, anchorY + 10);
            const badgeW = Math.max(26, ev.code.length * 6.4 + 10);
            const badgeX = Math.max(padLeft + 2, Math.min(width - padRight - badgeW - 2, cx - badgeW / 2));
            const fillBg =
              ev.tone === 'bullish' ? '#064E3B' : ev.tone === 'bearish' ? '#881337' : '#312E81';
            const strokeCol =
              ev.tone === 'bullish' ? '#34D399' : ev.tone === 'bearish' ? '#FB7185' : '#A78BFA';
            const textCol =
              ev.tone === 'bullish' ? '#A7F3D0' : ev.tone === 'bearish' ? '#FECDD3' : '#DDD6FE';
            return (
              <g key={ev.id}>
                <line
                  x1={cx}
                  x2={cx}
                  y1={anchorY}
                  y2={isAbove ? badgeY + 13 : badgeY}
                  stroke={strokeCol}
                  strokeWidth="1"
                  strokeOpacity="0.75"
                />
                <circle cx={cx} cy={anchorY} r="2.5" fill={strokeCol} />
                <rect
                  x={badgeX}
                  y={badgeY}
                  width={badgeW}
                  height={13}
                  rx={3}
                  fill={fillBg}
                  fillOpacity="0.94"
                  stroke={strokeCol}
                  strokeWidth="0.8"
                />
                <text
                  x={badgeX + badgeW / 2}
                  y={badgeY + 9.5}
                  textAnchor="middle"
                  fill={textCol}
                  fontSize="9"
                  fontFamily="JetBrains Mono, monospace"
                  fontWeight="700"
                >
                  {ev.code}
                </text>
              </g>
            );
          })}
        </g>
      )}
      {showBollinger &&
        buildPolyline(visBbUpper, yPrice).map((d, i) => (
          <path key={`bbu-${i}`} d={d} fill="none" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.55" />
        ))}
      {showBollinger &&
        buildPolyline(visBbLower, yPrice).map((d, i) => (
          <path key={`bbl-${i}`} d={d} fill="none" stroke="#38BDF8" strokeWidth="1" strokeOpacity="0.55" />
        ))}

      {/* Volume histogram at bottom of main chart (batched into 2 paths) */}
      {batchedSeries.upVol && <path d={batchedSeries.upVol} fill="#10B981" fillOpacity="0.24" />}
      {batchedSeries.downVol && <path d={batchedSeries.downVol} fill="#EF4444" fillOpacity="0.24" />}

      {/* Support & Resistance Lines */}
      {positionedSrLevels.map(({ lvl, y, labelY }) => {
        const isSupport = lvl.kind === 'support';
        const strokeColor = isSupport ? '#10B981' : '#F43F5E';
        const badgeFill = isSupport ? '#064E3B' : '#881337';
        const textColor = isSupport ? '#6EE7B7' : '#FDA4AF';
        const badgeText = `${lvl.label} ${formatNumber(lvl.price, lvl.price < 5 ? 4 : 2)}${
          isPercentQuote ? '%' : ''
        }`;
        const badgeWidth = Math.max(66, badgeText.length * 6.2 + 12);
        return (
          <g key={lvl.id} data-testid={`sr-line-${lvl.label}`} pointerEvents="none">
            <line
              x1={padLeft}
              x2={width - padRight}
              y1={y}
              y2={y}
              stroke={strokeColor}
              strokeWidth={lvl.isManual ? '1.4' : '1.1'}
              strokeDasharray={lvl.isManual ? '6 2' : '4 4'}
              strokeOpacity="0.78"
            />
            <rect
              x={padLeft + 4}
              y={labelY - 8}
              width={badgeWidth}
              height={15}
              rx={3}
              fill={badgeFill}
              fillOpacity="0.92"
              stroke={strokeColor}
              strokeOpacity="0.6"
              strokeWidth="0.75"
            />
            <text
              x={padLeft + 10}
              y={labelY + 2.5}
              fill={textColor}
              fontSize="9.5"
              fontWeight="600"
              fontFamily="JetBrains Mono, monospace"
            >
              {badgeText}
            </text>
          </g>
        );
      })}

      {/* Candles or Area (batched into 4 paths for 60+ fps zoom/pan) */}
      {chartType === 'candles' ? (
        <>
          {batchedSeries.upWicks && (
            <path d={batchedSeries.upWicks} fill="none" stroke="#10B981" strokeWidth="1" />
          )}
          {batchedSeries.downWicks && (
            <path d={batchedSeries.downWicks} fill="none" stroke="#EF4444" strokeWidth="1" />
          )}
          {batchedSeries.upBodies && <path d={batchedSeries.upBodies} fill="#10B981" />}
          {batchedSeries.downBodies && <path d={batchedSeries.downBodies} fill="#EF4444" />}
        </>
      ) : (
        <>
          <path d={areaPath} fill="#3B82F6" fillOpacity="0.14" />
          <path d={closeLinePath} fill="none" stroke="#3B82F6" strokeWidth="1.75" />
        </>
      )}

      {/* Moving Averages */}
      {showSma20 &&
        buildPolyline(visSma20, yPrice).map((d, i) => (
          <path key={`sma20-${i}`} d={d} fill="none" stroke="#38BDF8" strokeWidth="1.25" />
        ))}
      {showSma50 &&
        buildPolyline(visSma50, yPrice).map((d, i) => (
          <path key={`sma50-${i}`} d={d} fill="none" stroke="#F59E0B" strokeWidth="1.25" />
        ))}
      {showEma200 &&
        buildPolyline(visEma200, yPrice).map((d, i) => (
          <path key={`ema200-${i}`} d={d} fill="none" stroke="#A78BFA" strokeWidth="1.25" />
        ))}

      {/* Opaque backdrop below price pane masks any zoomed-in lines/candles cleanly with zero clipPath cost */}
      <rect
        x={0}
        y={mainHeight}
        width={width}
        height={Math.max(0, totalHeight - mainHeight)}
        fill="#111827"
      />

      {/* RSI Sub-chart */}
      {showRsi && (
        <g>
          <line x1={0} x2={width} y1={rsiTop} y2={rsiTop} stroke="#1E293B" />
          <text x={padLeft} y={rsiTop + 13} fill="#94A3B8" fontSize="10" fontWeight="600">
            RSI (14)
          </text>
          {[70, 50, 30].map((lvl) => (
            <g key={`rsi-${lvl}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={yRsi(lvl)}
                y2={yRsi(lvl)}
                stroke={lvl === 50 ? '#1E293B' : '#334155'}
                strokeDasharray="2 3"
              />
              <text
                x={width - padRight + 6}
                y={yRsi(lvl) + 3}
                fill="#64748B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {lvl}
              </text>
            </g>
          ))}
          {buildPolyline(visRsi, yRsi).map((d, i) => (
            <path key={`rsi-line-${i}`} d={d} fill="none" stroke="#60A5FA" strokeWidth="1.35" />
          ))}
        </g>
      )}

      {/* Stochastic Sub-chart */}
      {showStochastic && (
        <g data-testid="stochastic-subchart">
          <line x1={0} x2={width} y1={stochTop} y2={stochTop} stroke="#1E293B" />
          <text x={padLeft} y={stochTop + 13} fill="#94A3B8" fontSize="10" fontWeight="600">
            Estocástico (14, 3, 3)
          </text>
          <text
            x={padLeft + 126}
            y={stochTop + 13}
            fill="#22D3EE"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            %K
          </text>
          <text
            x={padLeft + 146}
            y={stochTop + 13}
            fill="#F97316"
            fontSize="9.5"
            fontFamily="JetBrains Mono, monospace"
          >
            %D
          </text>
          {[80, 50, 20].map((lvl) => (
            <g key={`stoch-${lvl}`}>
              <line
                x1={padLeft}
                x2={width - padRight}
                y1={yStoch(lvl)}
                y2={yStoch(lvl)}
                stroke={lvl === 50 ? '#1E293B' : '#334155'}
                strokeDasharray="2 3"
              />
              <text
                x={width - padRight + 6}
                y={yStoch(lvl) + 3}
                fill="#64748B"
                fontSize="9"
                fontFamily="JetBrains Mono, monospace"
              >
                {lvl}
              </text>
            </g>
          ))}
          {buildPolyline(visStochK, yStoch).map((d, i) => (
            <path key={`stoch-k-${i}`} d={d} fill="none" stroke="#22D3EE" strokeWidth="1.3" />
          ))}
          {buildPolyline(visStochD, yStoch).map((d, i) => (
            <path
              key={`stoch-d-${i}`}
              d={d}
              fill="none"
              stroke="#F97316"
              strokeWidth="1.2"
              strokeDasharray="3 2"
            />
          ))}
        </g>
      )}

      {/* MACD Sub-chart */}
      {showMacd && (
        <g>
          <line x1={0} x2={width} y1={macdTop} y2={macdTop} stroke="#1E293B" />
          <text x={padLeft} y={macdTop + 13} fill="#94A3B8" fontSize="10" fontWeight="600">
            MACD (12, 26, 9)
          </text>
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={yMacd(0)}
            y2={yMacd(0)}
            stroke="#334155"
            strokeDasharray="2 3"
          />
          {visHist.map((h, i) => {
            if (h === null) return null;
            const y0 = yMacd(0);
            const yh = yMacd(h);
            const barW = Math.max(1.2, stepX * 0.55);
            return (
              <rect
                key={`hist-${i}`}
                x={xAt(i) - barW / 2}
                y={Math.min(y0, yh)}
                width={barW}
                height={Math.max(1, Math.abs(yh - y0))}
                fill={h >= 0 ? '#10B981' : '#EF4444'}
                fillOpacity="0.6"
              />
            );
          })}
          {buildPolyline(visMacd, yMacd).map((d, i) => (
            <path key={`macd-l-${i}`} d={d} fill="none" stroke="#38BDF8" strokeWidth="1.2" />
          ))}
          {buildPolyline(visSignal, yMacd).map((d, i) => (
            <path key={`sig-l-${i}`} d={d} fill="none" stroke="#F59E0B" strokeWidth="1.2" />
          ))}
        </g>
      )}

      {/* Time Axis Labels */}
      <g>
        <line
          x1={0}
          x2={width}
          y1={totalHeight - axisHeight}
          y2={totalHeight - axisHeight}
          stroke="#1E293B"
        />
        {[
          0,
          Math.floor(visibleBars.length * 0.25),
          Math.floor(visibleBars.length * 0.5),
          Math.floor(visibleBars.length * 0.75),
          visibleBars.length - 1,
        ]
          .filter((idx, i, arr) => visibleBars[idx] && arr.indexOf(idx) === i)
          .map((idx, pos, arr) => (
            <text
              key={`tx-${idx}`}
              x={xAt(idx)}
              y={totalHeight - 7}
              textAnchor={pos === 0 ? 'start' : pos === arr.length - 1 ? 'end' : 'middle'}
              fill="#64748B"
              fontSize="10"
              fontFamily="JetBrains Mono, monospace"
            >
              {formatAxisLabel(visibleBars[idx].time)}
            </text>
          ))}
      </g>

      {/* Live Current Price Line + Right-Axis Marker */}
      {showLivePriceLine && (
        <g pointerEvents="none">
          <line
            x1={padLeft}
            x2={width - padRight}
            y1={livePriceY}
            y2={livePriceY}
            stroke={isLivePositive ? '#10B981' : '#F43F5E'}
            strokeWidth="1"
            strokeDasharray="4 3"
            strokeOpacity="0.7"
          />
          <rect
            x={width - padRight + 2}
            y={livePriceY - 8}
            width={padRight - 6}
            height={16}
            rx={3}
            fill={isLivePositive ? '#059669' : '#E11D48'}
          />
          <text
            x={width - padRight + 6}
            y={livePriceY + 3.5}
            fill="#FFFFFF"
            fontSize="10"
            fontWeight="700"
            fontFamily="JetBrains Mono, monospace"
          >
            {formatNumber(price, price < 5 ? 4 : 2)}
            {isPercentQuote ? '%' : ''}
          </text>
        </g>
      )}
    </>
  );
});

function formatCrosshairTimeLabel(
  timeStr: string,
  candleInterval: CandleInterval,
  chartPeriod: ChartPeriod,
  visibleBarsCount: number
): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})(?:[ T](\d{2}:\d{2}(?::\d{2})?))?/.exec(timeStr.trim());
  if (m) {
    const [, yyyy, mm, dd, hhmm] = m;
    if (hhmm) return `${dd}/${mm} ${hhmm}`;
    return `${dd}/${mm}/${yyyy}`;
  }
  if (isSecondLevelInterval(candleInterval)) {
    const sm = /(\d{2}:\d{2}:\d{2})$/.exec(timeStr);
    return sm ? sm[1] : timeStr.slice(-8);
  }
  if (isSubDailyInterval(candleInterval)) {
    return chartPeriod === '1D' ? timeStr.slice(11, 16) : timeStr.slice(5, 16);
  }
  if (candleInterval === '1y') return timeStr.slice(0, 4);
  if (candleInterval === '1mo' || candleInterval === '3mo') return timeStr.slice(0, 7);
  if (visibleBarsCount > 320) return timeStr.slice(0, 7);
  return timeStr.slice(2);
}

export const CandlestickSvgCanvas: React.FC<CandlestickSvgCanvasProps> = React.memo((props) => {
  const {
    width,
    padLeft,
    padRight,
    mainHeight,
    rsiHeight,
    stochHeight,
    macdHeight,
    axisHeight,
    chartPeriod,
    candleInterval,
    visibleBars,
    priceExtent,
    isPercentQuote,
    isDragging,
    onMouseDown,
    onHoverIdxChange,
    onPriceAxisMouseDown,
    onPriceAxisDoubleClick,
  } = props;

  const plotWidth = Math.max(180, width - padLeft - padRight);
  const totalHeight = mainHeight + rsiHeight + stochHeight + macdHeight + axisHeight;

  // Separate GPU-composited HTML overlay refs (translate3d => 0 SVG repaints & 0 React renders on mousemove)
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const vLineRef = useRef<HTMLDivElement | null>(null);
  const hLineRef = useRef<HTMLDivElement | null>(null);
  const priceBadgeRef = useRef<HTMLDivElement | null>(null);
  const timeBadgeRef = useRef<HTMLDivElement | null>(null);
  const lastReportedIdxRef = useRef<number | null>(null);
  const hoverRafRef = useRef<number | null>(null);
  const pendingIdxRef = useRef<number | null>(null);
  const lastPointerRef = useRef<{ x: number; y: number } | null>(null);

  const hideCrosshairDom = useCallback(() => {
    lastPointerRef.current = null;
    if (overlayRef.current) {
      overlayRef.current.style.opacity = '0';
    }
  }, []);

  const updateCrosshairDomAt = useCallback(
    (mouseX: number, mouseY: number): number | null => {
      if (isDragging || visibleBars.length === 0) {
        if (overlayRef.current) overlayRef.current.style.opacity = '0';
        return null;
      }

      const relX = mouseX - padLeft;
      if (relX < 0 || relX > plotWidth || mouseY < 0 || mouseY > totalHeight - axisHeight) {
        if (overlayRef.current) overlayRef.current.style.opacity = '0';
        return null;
      }

      const stepX = plotWidth / Math.max(1, visibleBars.length);
      const idx = Math.min(visibleBars.length - 1, Math.max(0, Math.floor(relX / stepX)));
      const bar = visibleBars[idx];
      if (!bar) {
        if (overlayRef.current) overlayRef.current.style.opacity = '0';
        return null;
      }

      const cx = Math.max(padLeft, Math.min(width - padRight, mouseX));
      const inPricePane = mouseY >= 4 && mouseY <= mainHeight - 4;
      const clampedCy = Math.max(10, Math.min(mainHeight - 10, mouseY));

      if (overlayRef.current) {
        overlayRef.current.style.opacity = '1';
      }
      if (vLineRef.current) {
        vLineRef.current.style.transform = `translate3d(${cx.toFixed(1)}px, 0, 0)`;
      }
      if (hLineRef.current) {
        if (inPricePane) {
          hLineRef.current.style.opacity = '1';
          hLineRef.current.style.transform = `translate3d(0, ${clampedCy.toFixed(1)}px, 0)`;
        } else {
          hLineRef.current.style.opacity = '0';
        }
      }
      if (priceBadgeRef.current) {
        if (inPricePane) {
          const plotTopY = 14;
          const plotSpanY = Math.max(1, mainHeight - 54);
          const priceAtY =
            priceExtent.min +
            (1 - (clampedCy - plotTopY) / plotSpanY) * (priceExtent.max - priceExtent.min);
          const priceText = `${formatNumber(
            priceAtY,
            Math.abs(priceAtY) < 5 ? 4 : 2
          )}${isPercentQuote ? '%' : ''}`;
          priceBadgeRef.current.style.opacity = '1';
          priceBadgeRef.current.style.transform = `translate3d(0, ${(clampedCy - 9).toFixed(1)}px, 0)`;
          if (priceBadgeRef.current.textContent !== priceText) {
            priceBadgeRef.current.textContent = priceText;
          }
        } else {
          priceBadgeRef.current.style.opacity = '0';
        }
      }

      if (timeBadgeRef.current) {
        const timeText = formatCrosshairTimeLabel(
          bar.time,
          candleInterval,
          chartPeriod,
          visibleBars.length
        );
        const timeBadgeW = Math.max(66, timeText.length * 6.4 + 14);
        const timeBadgeX = Math.max(
          padLeft,
          Math.min(width - padRight - timeBadgeW, cx - timeBadgeW / 2)
        );
        timeBadgeRef.current.style.width = `${timeBadgeW.toFixed(0)}px`;
        timeBadgeRef.current.style.transform = `translate3d(${timeBadgeX.toFixed(1)}px, 0, 0)`;
        if (timeBadgeRef.current.textContent !== timeText) {
          timeBadgeRef.current.textContent = timeText;
        }
      }

      return idx;
    },
    [
      axisHeight,
      candleInterval,
      chartPeriod,
      isDragging,
      isPercentQuote,
      mainHeight,
      padLeft,
      padRight,
      plotWidth,
      priceExtent.max,
      priceExtent.min,
      totalHeight,
      visibleBars,
      width,
    ]
  );

  // Initialize hidden once on mount without letting React overwrite opacity on re-renders
  useEffect(() => {
    if (overlayRef.current && !lastPointerRef.current) {
      overlayRef.current.style.opacity = '0';
    }
  }, []);

  // Re-sync crosshair labels if priceExtent or visibleBars updates while pointer is inside
  useEffect(() => {
    if (isDragging) {
      hideCrosshairDom();
      return;
    }
    if (lastPointerRef.current) {
      updateCrosshairDomAt(lastPointerRef.current.x, lastPointerRef.current.y);
    }
  }, [isDragging, hideCrosshairDom, updateCrosshairDomAt]);

  useEffect(() => {
    return () => {
      if (hoverRafRef.current !== null) {
        cancelAnimationFrame(hoverRafRef.current);
      }
    };
  }, []);

  const scheduleReportHoverIdx = useCallback(
    (idx: number | null) => {
      if (!onHoverIdxChange || idx === lastReportedIdxRef.current) return;
      pendingIdxRef.current = idx;
      if (hoverRafRef.current !== null) return;
      hoverRafRef.current = requestAnimationFrame(() => {
        hoverRafRef.current = null;
        if (pendingIdxRef.current !== lastReportedIdxRef.current) {
          lastReportedIdxRef.current = pendingIdxRef.current;
          onHoverIdxChange(pendingIdxRef.current);
        }
      });
    },
    [onHoverIdxChange]
  );

  const handleSvgMouseMove = useCallback(
    (e: React.MouseEvent<SVGSVGElement>) => {
      const rect = e.currentTarget.getBoundingClientRect();
      const mouseX = e.clientX - rect.left;
      const mouseY = e.clientY - rect.top;
      lastPointerRef.current = { x: mouseX, y: mouseY };
      const idx = updateCrosshairDomAt(mouseX, mouseY);
      scheduleReportHoverIdx(idx);
    },
    [scheduleReportHoverIdx, updateCrosshairDomAt]
  );

  const handleSvgMouseLeave = useCallback(() => {
    hideCrosshairDom();
    scheduleReportHoverIdx(null);
  }, [hideCrosshairDom, scheduleReportHoverIdx]);

  return (
    <div className="relative" style={{ width, height: totalHeight }}>
      <svg
        data-testid="technical-chart-svg"
        width={width}
        height={totalHeight}
        onMouseDown={onMouseDown}
        onMouseMove={handleSvgMouseMove}
        onMouseLeave={handleSvgMouseLeave}
        className="block overflow-hidden"
      >
        <CandlestickStaticPlot
          width={props.width}
          padLeft={props.padLeft}
          padRight={props.padRight}
          mainHeight={props.mainHeight}
          rsiHeight={props.rsiHeight}
          stochHeight={props.stochHeight}
          macdHeight={props.macdHeight}
          axisHeight={props.axisHeight}
          chartType={props.chartType}
          chartPeriod={props.chartPeriod}
          candleInterval={props.candleInterval}
          visibleBars={props.visibleBars}
          visSma20={props.visSma20}
          visSma50={props.visSma50}
          visEma200={props.visEma200}
          visBbUpper={props.visBbUpper}
          visBbLower={props.visBbLower}
          visRsi={props.visRsi}
          visStochK={props.visStochK}
          visStochD={props.visStochD}
          visMacd={props.visMacd}
          visSignal={props.visSignal}
          visHist={props.visHist}
          showSma20={props.showSma20}
          showSma50={props.showSma50}
          showEma200={props.showEma200}
          showBollinger={props.showBollinger}
          showRsi={props.showRsi}
          showStochastic={props.showStochastic}
          showMacd={props.showMacd}
          showSupportResistance={props.showSupportResistance}
          allSrLevels={props.allSrLevels}
          showWyckoff={props.showWyckoff}
          wyckoffAnalysis={props.wyckoffAnalysis}
          priceExtent={props.priceExtent}
          maxVol={props.maxVol}
          macdExtent={props.macdExtent}
          price={props.price}
          previousClose={props.previousClose}
          isPercentQuote={props.isPercentQuote}
          plotWidth={plotWidth}
          totalHeight={totalHeight}
        />

        {/* Interactive Right Price Scale Hit Zone (Left-click drag to scale & center; double-click to auto-fit) */}
        <rect
          data-testid="price-axis-scale-zone"
          x={width - padRight}
          y={0}
          width={padRight}
          height={mainHeight}
          fill="transparent"
          style={{ cursor: 'ns-resize' }}
          onMouseDown={(e) => {
            e.stopPropagation();
            onPriceAxisMouseDown?.(e);
          }}
          onDoubleClick={(e) => {
            e.stopPropagation();
            onPriceAxisDoubleClick?.();
          }}
        >
          <title>
            Arrastra arriba o abajo con clic izquierdo para escalar y centrar el precio (doble clic para autoajustar)
          </title>
        </rect>
      </svg>

      {/* GPU-Composited Zero-Lag Crosshair Overlay (never touches or repaints the SVG) */}
      <div
        ref={overlayRef}
        data-testid="chart-crosshair"
        className="pointer-events-none absolute inset-0 overflow-hidden"
      >
        <div
          ref={vLineRef}
          className="absolute left-0 border-l border-dashed border-slate-500/80"
          style={{
            top: 4,
            height: Math.max(0, totalHeight - axisHeight - 4),
            willChange: 'transform',
          }}
        />
        <div
          ref={hLineRef}
          className="absolute top-0 border-t border-dashed border-slate-500/80"
          style={{
            left: padLeft,
            width: plotWidth,
            willChange: 'transform',
          }}
        />
        <div
          ref={priceBadgeRef}
          data-testid="crosshair-price-badge"
          className="absolute top-0 flex items-center px-1.5 rounded-[3px] bg-[#1E293B] border border-blue-400 text-[10px] font-bold font-mono text-slate-50 leading-none"
          style={{
            left: width - padRight + 2,
            width: padRight - 4,
            height: 18,
            willChange: 'transform',
          }}
        />
        <div
          ref={timeBadgeRef}
          data-testid="crosshair-time-badge"
          className="absolute left-0 flex items-center justify-center rounded-[3px] bg-[#1E293B] border border-blue-400 text-[10px] font-bold font-mono text-slate-50 leading-none whitespace-nowrap"
          style={{
            top: totalHeight - axisHeight + 3,
            height: 18,
            willChange: 'transform',
          }}
        />
      </div>
    </div>
  );
});
