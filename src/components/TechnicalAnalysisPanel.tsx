import React from 'react';
import { Clock, RefreshCw } from 'lucide-react';
import type { AssetProfile, CandleInterval, OHLCVBar, TechnicalSummary } from '../types/market';
import { formatAssetPrice, formatNumber } from '../utils/formatters';
import {
  CANDLE_INTERVAL_OPTIONS,
  describeTechnicalIndicatorsTimeframe,
  type RealtimeTick,
} from '../utils/realtimeSeries';
import { getAssetSourceSummary } from '../utils/fundamentalGlossary';
import { RechartsPriceHistoryCard } from './RechartsPriceHistoryCard';

const ANALYSIS_INTERVAL_GROUPS: Array<'Segundos (en vivo)' | 'Intradía' | 'Diario y superior'> = [
  'Segundos (en vivo)',
  'Intradía',
  'Diario y superior',
];

const QUICK_ANALYSIS_INTERVALS: CandleInterval[] = ['5m', '15m', '1h', '1d', '1wk'];

interface TechnicalAnalysisPanelProps {
  asset: AssetProfile;
  summary: TechnicalSummary;
  analysisInterval: CandleInterval;
  analysisBars: OHLCVBar[];
  chartCandleInterval?: CandleInterval;
  isLoadingAnalysisCandles?: boolean;
  onChangeAnalysisInterval: (interval: CandleInterval) => void;
  realtimeTicks: RealtimeTick[];
  intradayRange: '1d' | '5d';
  onChangeIntradayRange: (range: '1d' | '5d') => void;
  isStreaming: boolean;
  onToggleStreaming: () => void;
  onResetRealtime: () => void;
}

export const TechnicalAnalysisPanel: React.FC<TechnicalAnalysisPanelProps> = React.memo(({
  asset,
  summary,
  analysisInterval,
  analysisBars,
  chartCandleInterval = analysisInterval,
  isLoadingAnalysisCandles = false,
  onChangeAnalysisInterval,
  realtimeTicks,
  intradayRange,
  onChangeIntradayRange,
  isStreaming,
  onToggleStreaming,
  onResetRealtime,
}) => {
  const signalColor =
    summary.overallSignal === 'Compra Fuerte' || summary.overallSignal === 'Compra'
      ? 'text-emerald-400'
      : summary.overallSignal === 'Venta Fuerte' || summary.overallSignal === 'Venta'
      ? 'text-rose-400'
      : 'text-amber-400';

  const range52Span = Math.max(0.0001, asset.week52High - asset.week52Low);
  const range52Pct = Math.min(
    100,
    Math.max(0, ((asset.price - asset.week52Low) / range52Span) * 100)
  );

  const sources = getAssetSourceSummary(asset);
  const timeframeInfo = describeTechnicalIndicatorsTimeframe(
    analysisBars,
    analysisInterval,
    chartCandleInterval
  );

  const indicatorRows: Array<{
    name: string;
    value: string;
    reference: string;
    signal: 'Alcista' | 'Bajista' | 'Neutral';
  }> = [
    {
      name: 'RSI (14)',
      value: summary.rsi14 !== null ? formatNumber(summary.rsi14, 1) : '—',
      reference: summary.rsiSignal,
      signal:
        summary.rsi14 === null
          ? 'Neutral'
          : summary.rsi14 < 30 || summary.rsi14 >= 55
          ? 'Alcista'
          : summary.rsi14 > 70 || summary.rsi14 <= 45
          ? 'Bajista'
          : 'Neutral',
    },
    {
      name: 'Estocástico (14, 3, 3)',
      value:
        summary.stochK !== null && summary.stochD !== null
          ? `%K ${formatNumber(summary.stochK, 1)} / %D ${formatNumber(summary.stochD, 1)}`
          : summary.stochK !== null
          ? `%K ${formatNumber(summary.stochK, 1)}`
          : '—',
      reference:
        summary.stochK === null
          ? '—'
          : `${summary.stochSignal}${
              summary.stochD !== null
                ? summary.stochK > summary.stochD
                  ? ' · %K > %D'
                  : summary.stochK < summary.stochD
                  ? ' · %K < %D'
                  : ''
                : ''
            }`,
      signal:
        summary.stochK === null
          ? 'Neutral'
          : summary.stochK <= 20
          ? 'Alcista'
          : summary.stochK >= 80
          ? 'Bajista'
          : summary.stochD !== null && summary.stochK > summary.stochD
          ? 'Alcista'
          : summary.stochD !== null && summary.stochK < summary.stochD
          ? 'Bajista'
          : 'Neutral',
    },
    {
      name: 'MACD (12, 26, 9)',
      value: summary.macdLine !== null ? formatNumber(summary.macdLine, 3) : '—',
      reference:
        summary.macdSignalLine !== null
          ? `Señal ${formatNumber(summary.macdSignalLine, 3)}`
          : '—',
      signal: summary.macdTrend,
    },
    {
      name: 'Media Móvil Simple (20)',
      value: formatAssetPrice(summary.sma20, asset),
      reference:
        summary.sma20 !== null
          ? asset.price >= summary.sma20
            ? 'Precio por encima'
            : 'Precio por debajo'
          : '—',
      signal:
        summary.sma20 === null
          ? 'Neutral'
          : asset.price >= summary.sma20
          ? 'Alcista'
          : 'Bajista',
    },
    {
      name: 'Media Móvil Simple (50)',
      value: formatAssetPrice(summary.sma50, asset),
      reference:
        summary.sma50 !== null
          ? asset.price >= summary.sma50
            ? 'Precio por encima'
            : 'Precio por debajo'
          : '—',
      signal:
        summary.sma50 === null
          ? 'Neutral'
          : asset.price >= summary.sma50
          ? 'Alcista'
          : 'Bajista',
    },
    {
      name: 'Media Exponencial (200)',
      value: formatAssetPrice(summary.ema200, asset),
      reference:
        summary.ema200 !== null
          ? asset.price >= summary.ema200
            ? 'Tendencia primaria alcista'
            : 'Tendencia primaria bajista'
          : '—',
      signal:
        summary.ema200 === null
          ? 'Neutral'
          : asset.price >= summary.ema200
          ? 'Alcista'
          : 'Bajista',
    },
    {
      name: 'Bandas de Bollinger (20, 2)',
      value:
        summary.bbLower !== null && summary.bbUpper !== null
          ? `${formatAssetPrice(summary.bbLower, asset)} – ${formatAssetPrice(summary.bbUpper, asset)}`
          : '—',
      reference:
        summary.bbLower !== null && summary.bbUpper !== null
          ? asset.price >= summary.bbUpper
            ? 'Banda superior alcanzada'
            : asset.price <= summary.bbLower
            ? 'Banda inferior alcanzada'
            : 'Dentro del canal'
          : '—',
      signal:
        summary.bbLower !== null && summary.bbUpper !== null
          ? asset.price <= summary.bbLower
            ? 'Alcista'
            : asset.price >= summary.bbUpper
            ? 'Bajista'
            : 'Neutral'
          : 'Neutral',
    },
    {
      name: 'ATR (14) Volatilidad',
      value: formatAssetPrice(summary.atr14, asset),
      reference:
        summary.atr14 !== null
          ? `${formatNumber((summary.atr14 / asset.price) * 100, 2)}% del precio`
          : '—',
      signal: 'Neutral',
    },
  ];

  return (
    <div className="space-y-5">
      <RechartsPriceHistoryCard
        asset={asset}
        summary={summary}
        realtimeTicks={realtimeTicks}
        intradayRange={intradayRange}
        onChangeIntradayRange={onChangeIntradayRange}
        isStreaming={isStreaming}
        onToggleStreaming={onToggleStreaming}
        onResetRealtime={onResetRealtime}
      />

      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
      {/* Left 2 cols: Technical Indicators Table */}
      <div className="xl:col-span-2 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm font-display font-semibold text-slate-100">
                  Lectura de Indicadores Técnicos
                </h2>
                <span
                  data-testid="technical-indicators-timeframe"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-blue-500/35 bg-blue-500/10 text-[11px] font-mono text-blue-300"
                >
                  <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                  <span>Temporalidad: {timeframeInfo.timeframeLabel} [{timeframeInfo.timeframeCode}]</span>
                </span>
                {isLoadingAnalysisCandles && (
                  <span className="text-[11px] font-mono text-blue-400">
                    Actualizando velas...
                  </span>
                )}
              </div>

              {/* Interactive Timeframe Selector for Technical Analysis */}
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="technical-analysis-interval-select"
                  className="text-[10px] font-semibold uppercase tracking-wider text-slate-500"
                >
                  Temporalidad análisis
                </label>
                <select
                  id="technical-analysis-interval-select"
                  aria-label="Seleccionar temporalidad del análisis técnico"
                  data-testid="technical-analysis-interval-select"
                  value={analysisInterval}
                  onChange={(e) => onChangeAnalysisInterval(e.target.value as CandleInterval)}
                  className="bg-[#0B101B] border border-slate-700/80 rounded px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
                >
                  {ANALYSIS_INTERVAL_GROUPS.map((grp) => (
                    <optgroup key={grp} label={grp}>
                      {CANDLE_INTERVAL_OPTIONS.filter((c) => c.group === grp).map((opt) => (
                        <option key={opt.value} value={opt.value}>
                          {opt.fullLabel}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>

                <div
                  role="group"
                  aria-label="Temporalidades rápidas del análisis técnico"
                  className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5"
                >
                  {QUICK_ANALYSIS_INTERVALS.map((iv) => {
                    const meta = CANDLE_INTERVAL_OPTIONS.find((o) => o.value === iv);
                    const label = meta?.label ?? iv;
                    return (
                      <button
                        key={iv}
                        type="button"
                        aria-pressed={analysisInterval === iv}
                        onClick={() => onChangeAnalysisInterval(iv)}
                        className={`px-2 py-0.5 text-[11px] font-mono font-medium rounded transition-colors cursor-pointer ${
                          analysisInterval === iv
                            ? 'bg-blue-600 text-white'
                            : 'text-slate-400 hover:text-slate-100'
                        }`}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <p className="text-xs text-slate-400">
                {timeframeInfo.summaryLine} · Fuente: {sources.quoteShort}
              </p>
            </div>

            <div className="shrink-0 sm:text-right">
              <span className={`text-sm font-display font-bold ${signalColor}`}>
                {summary.overallSignal}
              </span>
              <p className="text-[11px] font-mono text-slate-400 tabular-nums whitespace-nowrap">
                Compra: {summary.buyCount} · Neutral: {summary.neutralCount} · Venta: {summary.sellCount}
              </p>
            </div>
          </div>

          {timeframeInfo.mismatchNotice && (
            <div
              data-testid="technical-timeframe-diff-notice"
              className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-indigo-200 bg-indigo-500/10 border border-indigo-500/30 rounded px-2.5 py-1.5"
            >
              <span>{timeframeInfo.mismatchNotice}</span>
              <button
                type="button"
                data-testid="sync-analysis-with-chart-btn"
                onClick={() => onChangeAnalysisInterval(chartCandleInterval)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-indigo-600/25 hover:bg-indigo-600/40 border border-indigo-400/40 text-indigo-100 font-mono text-[10px] font-medium transition-colors cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Sincronizar con gráfico ({timeframeInfo.chartIntervalCode})</span>
              </button>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0D1320]">
                <th className="py-2.5 px-4">Indicador</th>
                <th className="py-2.5 px-4 text-right">Valor</th>
                <th className="py-2.5 px-4">Interpretación</th>
                <th className="py-2.5 px-4 text-right">Señal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {indicatorRows.map((row) => (
                <tr key={row.name} className="hover:bg-slate-800/30 transition-colors">
                  <td className="py-2.5 px-4 font-medium text-slate-200">{row.name}</td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-100 tabular-nums">
                    {row.value}
                  </td>
                  <td className="py-2.5 px-4 text-slate-400">{row.reference}</td>
                  <td className="py-2.5 px-4 text-right font-medium">
                    <span
                      className={
                        row.signal === 'Alcista'
                          ? 'text-emerald-400'
                          : row.signal === 'Bajista'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }
                    >
                      {row.signal}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Right col: Pivot Levels & 52W Range */}
      <div className="space-y-5">
        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-3">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Niveles Clave y Puntos Pivote
            </h3>
            <p
              data-testid="pivots-timeframe-basis"
              className="text-[11px] font-mono text-slate-400 mt-0.5"
            >
              {timeframeInfo.pivotsBasisLine}
            </p>
          </div>
          <div className="divide-y divide-slate-800/70 text-xs">
            {[
              { label: 'Resistencia 2 (R2)', value: summary.pivots.r2, tone: 'text-rose-400' },
              { label: 'Resistencia 1 (R1)', value: summary.pivots.r1, tone: 'text-rose-300' },
              { label: 'Punto Pivote (P)', value: summary.pivots.pivot, tone: 'text-slate-100 font-semibold' },
              { label: 'Soporte 1 (S1)', value: summary.pivots.s1, tone: 'text-emerald-300' },
              { label: 'Soporte 2 (S2)', value: summary.pivots.s2, tone: 'text-emerald-400' },
            ].map((lvl) => (
              <div key={lvl.label} className="py-2 flex items-center justify-between">
                <span className="text-slate-400">{lvl.label}</span>
                <span className={`font-mono tabular-nums ${lvl.tone}`}>
                  {formatAssetPrice(lvl.value, asset)}
                </span>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Rango 52 Semanas
            </h3>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {formatNumber(range52Pct, 0)}% del rango
            </span>
          </div>
          <div className="h-2 bg-[#0B101B] border border-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full"
              style={{ width: `${range52Pct}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs font-mono tabular-nums text-slate-300">
            <div>
              <span className="block text-[10px] text-slate-500 font-sans">Mínimo 52S</span>
              {formatAssetPrice(asset.week52Low, asset)}
            </div>
            <div className="text-right">
              <span className="block text-[10px] text-slate-500 font-sans">Máximo 52S</span>
              {formatAssetPrice(asset.week52High, asset)}
            </div>
          </div>
        </div>
      </div>
    </div>
    </div>
  );
});
