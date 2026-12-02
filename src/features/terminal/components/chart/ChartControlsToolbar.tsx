import React from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Layers,
  RotateCcw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { DetachChartButton } from '../../../../components/DetachableChartWindow';
import type { CandleInterval, ChartPeriod } from '../../../../types/market';
import {
  CANDLE_INTERVAL_OPTIONS,
  CHART_PERIOD_OPTIONS,
  isSecondLevelInterval,
} from '../../../../utils/realtimeSeries';

export type ChartType = 'candles' | 'area';

const PERIOD_GROUPS: Array<'Corto plazo' | 'Medio plazo' | 'Largo plazo'> = [
  'Corto plazo',
  'Medio plazo',
  'Largo plazo',
];

const INTERVAL_GROUPS: Array<'Segundos (en vivo)' | 'Intradía' | 'Diario y superior'> = [
  'Segundos (en vivo)',
  'Intradía',
  'Diario y superior',
];

interface ChartControlsToolbarProps {
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  recentPeriods: ChartPeriod[];
  recentIntervals: CandleInterval[];
  chartType: ChartType;
  canPanLeft: boolean;
  canPanRight: boolean;
  visibleBarsLength: number;
  totalBarsLength: number;
  showSma20: boolean;
  showSma50: boolean;
  showEma200: boolean;
  showBollinger: boolean;
  showRsi: boolean;
  showStochastic: boolean;
  showMacd: boolean;
  showSupportResistance: boolean;
  showWyckoff?: boolean;
  onApplyPeriod: (tf: ChartPeriod) => void;
  onChangeInterval: (iv: CandleInterval) => void;
  onChangeChartType: (t: ChartType) => void;
  onPanLeft: () => void;
  onPanRight: () => void;
  onZoomIn: () => void;
  onZoomOut: () => void;
  onJumpLatest: () => void;
  onToggleSma20: () => void;
  onToggleSma50: () => void;
  onToggleEma200: () => void;
  onToggleBollinger: () => void;
  onToggleRsi: () => void;
  onToggleStochastic: () => void;
  onToggleMacd: () => void;
  onToggleSupportResistance: () => void;
  onToggleWyckoff?: () => void;
  isDetached?: boolean;
  onDetachChart?: () => void;
  onReattachChart?: () => void;
}

export const ChartControlsToolbar: React.FC<ChartControlsToolbarProps> = ({
  chartPeriod,
  candleInterval,
  recentPeriods,
  recentIntervals,
  chartType,
  canPanLeft,
  canPanRight,
  visibleBarsLength,
  totalBarsLength,
  showSma20,
  showSma50,
  showEma200,
  showBollinger,
  showRsi,
  showStochastic,
  showMacd,
  showSupportResistance,
  showWyckoff,
  onApplyPeriod,
  onChangeInterval,
  onChangeChartType,
  onPanLeft,
  onPanRight,
  onZoomIn,
  onZoomOut,
  onJumpLatest,
  onToggleSma20,
  onToggleSma50,
  onToggleEma200,
  onToggleBollinger,
  onToggleRsi,
  onToggleStochastic,
  onToggleMacd,
  onToggleSupportResistance,
  onToggleWyckoff,
  isDetached = false,
  onDetachChart,
  onReattachChart,
}) => {
  return (
    <div className="px-4 py-2.5 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2.5">
      <div className="flex flex-wrap items-center gap-3">
        {/* Period Dropdown + Last 5 Quick Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Periodo
          </span>
          <select
            aria-label="Lista de periodos"
            value={chartPeriod}
            onChange={(e) => onApplyPeriod(e.target.value as ChartPeriod)}
            className="bg-[#0B101B] border border-slate-700/80 rounded px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {PERIOD_GROUPS.map((grp) => (
              <optgroup key={grp} label={grp}>
                {CHART_PERIOD_OPTIONS.filter((p) => p.group === grp).map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
          <div
            role="group"
            aria-label="Últimos 5 periodos seleccionados"
            className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5"
          >
            {recentPeriods.slice(0, 5).map((tf) => (
              <button
                key={tf}
                type="button"
                onClick={() => onApplyPeriod(tf)}
                aria-pressed={chartPeriod === tf}
                className={`px-2 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                  chartPeriod === tf
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {tf}
              </button>
            ))}
          </div>
        </div>

        {/* Candle Interval Dropdown + Last 5 Quick Buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">
            Velas
          </span>
          <select
            aria-label="Lista de temporalidades de velas"
            value={candleInterval}
            onChange={(e) => onChangeInterval(e.target.value as CandleInterval)}
            className="bg-[#0B101B] border border-slate-700/80 rounded px-2 py-1 text-xs font-mono text-slate-100 focus:outline-none focus:border-indigo-500 cursor-pointer"
          >
            {INTERVAL_GROUPS.map((grp) => (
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
            aria-label="Últimas 5 temporalidades de velas"
            className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5"
          >
            {recentIntervals.slice(0, 5).map((iv) => {
              const meta = CANDLE_INTERVAL_OPTIONS.find((o) => o.value === iv);
              const label = meta?.label ?? iv;
              const isSecond = isSecondLevelInterval(iv);
              return (
                <button
                  key={iv}
                  type="button"
                  title={meta?.description}
                  aria-pressed={candleInterval === iv}
                  onClick={() => onChangeInterval(iv)}
                  className={`px-2 py-1 text-xs font-mono font-medium rounded transition-colors cursor-pointer ${
                    candleInterval === iv
                      ? isSecond
                        ? 'bg-emerald-600 text-white'
                        : 'bg-indigo-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Chart Type Switch */}
        <div className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5">
          <button
            type="button"
            onClick={() => onChangeChartType('candles')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
              chartType === 'candles'
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Velas
          </button>
          <button
            type="button"
            onClick={() => onChangeChartType('area')}
            className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer ${
              chartType === 'area'
                ? 'bg-slate-800 text-slate-50'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            Área
          </button>
        </div>

        {/* Zoom & Time Navigation Controls */}
        <div
          role="group"
          aria-label="Zoom y navegación temporal"
          className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5 gap-0.5"
        >
          <button
            type="button"
            onClick={onPanLeft}
            disabled={!canPanLeft}
            aria-label="Retroceder en la escala de tiempo"
            title="Retroceder en el tiempo"
            className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onPanRight}
            disabled={!canPanRight}
            aria-label="Avanzar en la escala de tiempo"
            title="Avanzar en el tiempo"
            className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
          >
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onZoomIn}
            disabled={visibleBarsLength <= 12}
            aria-label="Acercar gráfico (Zoom in)"
            title="Acercar (Zoom +)"
            className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={onZoomOut}
            disabled={visibleBarsLength >= totalBarsLength}
            aria-label="Alejar gráfico (Zoom out)"
            title="Alejar (Zoom -)"
            className="p-1 text-slate-300 hover:text-white hover:bg-slate-800 rounded disabled:opacity-35 cursor-pointer"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          {canPanRight && (
            <button
              type="button"
              onClick={onJumpLatest}
              aria-label="Ir a la última sesión"
              title="Ir a la fecha más reciente"
              className="inline-flex items-center gap-1 px-1.5 py-0.5 text-[11px] font-medium text-blue-400 hover:text-blue-300 hover:bg-slate-800 rounded cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Último</span>
            </button>
          )}
        </div>
      </div>

      {/* Indicator & Support/Resistance Toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
        {[
          { label: 'SMA 20', active: showSma20, toggle: onToggleSma20, color: 'text-sky-400' },
          { label: 'SMA 50', active: showSma50, toggle: onToggleSma50, color: 'text-amber-400' },
          { label: 'EMA 200', active: showEma200, toggle: onToggleEma200, color: 'text-violet-400' },
          { label: 'Bollinger', active: showBollinger, toggle: onToggleBollinger, color: 'text-cyan-300' },
          { label: 'RSI (14)', active: showRsi, toggle: onToggleRsi, color: 'text-blue-400' },
          { label: 'Estocástico', active: showStochastic, toggle: onToggleStochastic, color: 'text-cyan-400' },
          { label: 'MACD', active: showMacd, toggle: onToggleMacd, color: 'text-emerald-400' },
        ].map((ind) => (
          <button
            key={ind.label}
            type="button"
            onClick={ind.toggle}
            aria-pressed={ind.active}
            className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              ind.active
                ? `bg-slate-800/90 border-slate-600 ${ind.color}`
                : 'bg-[#0B101B] border-slate-800 text-slate-500 hover:text-slate-300'
            }`}
          >
            {ind.label}
          </button>
        ))}

        <button
          type="button"
          onClick={onToggleSupportResistance}
          aria-pressed={showSupportResistance}
          data-testid="toggle-support-resistance"
          className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
            showSupportResistance
              ? 'bg-emerald-950/50 border-emerald-500/60 text-emerald-300'
              : 'bg-[#0B101B] border-slate-800 text-slate-500 hover:text-slate-300'
          }`}
        >
          <Layers className="w-3 h-3" aria-hidden="true" />
          <span>Soportes / Resist.</span>
        </button>

        {onToggleWyckoff && (
          <button
            type="button"
            onClick={onToggleWyckoff}
            aria-pressed={Boolean(showWyckoff)}
            data-testid="toggle-wyckoff"
            title="Superponer rango y eventos de la metodología Wyckoff"
            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium rounded border transition-colors whitespace-nowrap cursor-pointer ${
              showWyckoff
                ? 'bg-fuchsia-950/55 border-fuchsia-500/65 text-fuchsia-200'
                : 'bg-[#0B101B] border-slate-800 text-slate-500 hover:text-slate-300'
            }`}
          >
            <Compass className="w-3 h-3" aria-hidden="true" />
            <span>Wyckoff</span>
          </button>
        )}

        {onDetachChart && onReattachChart && (
          <DetachChartButton
            isDetached={isDetached}
            onDetach={onDetachChart}
            onReattach={onReattachChart}
            accent="blue"
            compact
          />
        )}
      </div>
    </div>
  );
};
