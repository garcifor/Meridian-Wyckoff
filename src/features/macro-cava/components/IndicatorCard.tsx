import React from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  HelpCircle,
  Minus,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type {
  MacroIndicatorCard,
  MacroMetricItem,
  MacroSignalLevel,
  MacroSparklinePoint,
} from '../../../../server/macroCava/types';
import { getMacroGuideById } from '../data/macroCavaGuides';
import { ChartHelpPopover } from './ChartHelpPopover';

interface IndicatorCardProps {
  indicator: MacroIndicatorCard;
  onAnalyzeTicker?: (ticker: string, title: string) => void;
  onOpenGuide?: (guideId: string) => void;
  dynamicHelpEnabled?: boolean;
}

const SIGNAL_STYLES: Record<
  MacroSignalLevel,
  { badge: string; stroke: string; accentBorder: string; dot: string }
> = {
  ALCISTA: {
    badge: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35',
    stroke: '#10b981',
    accentBorder: 'border-t-emerald-500/70',
    dot: 'bg-emerald-400',
  },
  NEUTRAL: {
    badge: 'bg-amber-500/15 text-amber-300 border-amber-500/35',
    stroke: '#f59e0b',
    accentBorder: 'border-t-amber-500/70',
    dot: 'bg-amber-400',
  },
  ALERTA: {
    badge: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    stroke: '#f43f5e',
    accentBorder: 'border-t-rose-500/80',
    dot: 'bg-rose-400',
  },
};

function formatNumber(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return Number(val).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

const Sparkline: React.FC<{ data: MacroSparklinePoint[]; stroke: string; id: string }> = ({
  data,
  stroke,
  id,
}) => {
  const values = (data || [])
    .map((d) => d.value)
    .filter((v): v is number => v !== null && v !== undefined);
  if (values.length < 2) {
    return (
      <div className="h-14 flex items-center justify-center text-[11px] font-mono text-slate-600">
        Sin histórico sparkline
      </div>
    );
  }

  const width = 260;
  const height = 56;
  const padY = 5;
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;

  const coords = values.map((v, i) => ({
    x: (i / (values.length - 1)) * width,
    y: height - padY - ((v - minVal) / span) * (height - padY * 2),
  }));

  const linePath = coords
    .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
    .join(' ');
  const areaPath = `${linePath} L ${width} ${height} L 0 ${height} Z`;
  const last = coords[coords.length - 1];
  const gradId = `cava-spark-${id}`;

  return (
    <div className="relative h-14 w-full">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className="h-full w-full overflow-visible"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={stroke} stopOpacity="0.28" />
            <stop offset="100%" stopColor={stroke} stopOpacity="0.0" />
          </linearGradient>
        </defs>
        <path d={areaPath} fill={`url(#${gradId})`} />
        <path
          d={linePath}
          fill="none"
          stroke={stroke}
          strokeWidth="1.75"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx={last.x} cy={last.y} r="2.8" fill={stroke} />
      </svg>
      <div className="pointer-events-none absolute right-0 top-0 text-[9px] font-mono text-slate-500 tabular-nums">
        60S
      </div>
    </div>
  );
};

export const IndicatorCard: React.FC<IndicatorCardProps> = ({
  indicator,
  onAnalyzeTicker,
  onOpenGuide,
  dynamicHelpEnabled = true,
}) => {
  const signal = indicator.signal || 'NEUTRAL';
  const style = SIGNAL_STYLES[signal] || SIGNAL_STYLES.NEUTRAL;
  const hasWarnings = indicator.warnings.length > 0;
  const guide = getMacroGuideById(indicator.id);

  const formattedValue =
    indicator.value !== null && indicator.value !== undefined
      ? `${indicator.prefix || ''}${formatNumber(indicator.value, indicator.decimals ?? 2)}`
      : '—';

  const getMetricColor = (metric: MacroMetricItem) => {
    if (!metric.signed || metric.value === null || metric.value === undefined) {
      return 'text-slate-200';
    }
    if (metric.value === 0) return 'text-slate-300';
    const isPositive = metric.value > 0;
    if (metric.invert_color) {
      return isPositive ? 'text-rose-400' : 'text-emerald-400';
    }
    return isPositive ? 'text-emerald-400' : 'text-rose-400';
  };

  const formatMetricVal = (metric: MacroMetricItem) => {
    if (metric.value === null || metric.value === undefined) return '—';
    const num = Number(metric.value);
    const sign = metric.signed && num > 0 ? '+' : '';
    const dec =
      Number.isInteger(num) && (metric.suffix === ' pb' || metric.suffix === 'B')
        ? 0
        : Math.abs(num) >= 1000
        ? 0
        : 2;
    return `${sign}${metric.prefix || ''}${formatNumber(num, dec)}${metric.suffix || ''}`;
  };

  const canAnalyze = indicator.category === 'reference' && Boolean(onAnalyzeTicker);

  return (
    <article
      className={`group flex flex-col justify-between rounded-xl border border-slate-800 bg-[#111827]/90 p-4 shadow-lg shadow-black/20 transition hover:border-slate-600/80 ${
        indicator.is_pillar ? `border-t-2 ${style.accentBorder}` : ''
      }`}
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h4 className="truncate text-sm font-semibold text-white">{indicator.title}</h4>
              {indicator.is_pillar && (
                <span className="shrink-0 rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-mono uppercase tracking-wider text-sky-300 border border-sky-500/25">
                  Pilar
                </span>
              )}
              {guide && onOpenGuide && (
                <ChartHelpPopover
                  guide={guide}
                  onOpenDeepDive={onOpenGuide}
                  enabled={dynamicHelpEnabled}
                  className="inline-flex"
                >
                  <button
                    type="button"
                    onClick={() => onOpenGuide(guide.id)}
                    className="shrink-0 rounded-full p-0.5 text-slate-500 transition hover:bg-sky-500/15 hover:text-sky-300 cursor-pointer"
                    aria-label={`Ayuda de ${indicator.title}`}
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                  </button>
                </ChartHelpPopover>
              )}
            </div>
            <div className="mt-0.5 flex items-center gap-2 text-[11px] text-slate-400">
              <span className="font-mono text-slate-400">{indicator.ticker}</span>
              <span className="text-slate-600">•</span>
              <span className="truncate">{indicator.subtitle}</span>
            </div>
          </div>

          <span
            className={`shrink-0 inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[10px] font-mono font-semibold tracking-wider ${style.badge}`}
          >
            <span className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
            {signal}
          </span>
        </div>

        <div className="mt-3.5 flex items-baseline justify-between gap-2">
          <div className="flex items-baseline gap-1.5">
            <span className="font-mono text-2xl sm:text-[26px] font-bold tracking-tight text-white tabular-nums">
              {formattedValue}
            </span>
            {indicator.unit && (
              <span className="font-mono text-xs text-slate-400">{indicator.unit}</span>
            )}
          </div>
          <span className="text-[10px] font-mono uppercase text-slate-500">
            {indicator.source}
          </span>
        </div>

        {indicator.metrics.length > 0 && (
          <div
            className={`mt-3 grid gap-2 rounded-lg border border-slate-800 bg-[#0B101B]/75 px-2.5 py-2 ${
              indicator.metrics.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            {indicator.metrics.map((m) => (
              <div key={m.label} className="min-w-0">
                <div className="truncate text-[10px] font-mono text-slate-500">{m.label}</div>
                <div
                  className={`mt-0.5 inline-flex items-center gap-0.5 font-mono text-xs font-semibold tabular-nums ${getMetricColor(
                    m
                  )}`}
                >
                  {m.signed && m.value !== null && m.value !== undefined && (
                    m.value > 0 ? (
                      <TrendingUp className="h-3 w-3 shrink-0 opacity-80" />
                    ) : m.value < 0 ? (
                      <TrendingDown className="h-3 w-3 shrink-0 opacity-80" />
                    ) : (
                      <Minus className="h-3 w-3 shrink-0 opacity-60" />
                    )
                  )}
                  <span className="truncate">{formatMetricVal(m)}</span>
                </div>
              </div>
            ))}
          </div>
        )}

        {hasWarnings && (
          <div className="mt-2.5 space-y-1">
            {indicator.warnings.map((warn, idx) => (
              <div
                key={idx}
                className="flex items-start gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-1.5 text-[11px] text-amber-200"
              >
                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-400 mt-0.5" />
                <span>{warn}</span>
              </div>
            ))}
          </div>
        )}

        <div className="mt-3">
          {guide && onOpenGuide ? (
            <ChartHelpPopover
              guide={guide}
              onOpenDeepDive={onOpenGuide}
              enabled={dynamicHelpEnabled}
              className={`rounded-lg border border-transparent px-1 py-0.5 -mx-1 transition ${
                dynamicHelpEnabled
                  ? 'hover:border-sky-500/30 hover:bg-sky-500/[0.04] cursor-help'
                  : ''
              }`}
            >
              <Sparkline data={indicator.sparkline} stroke={style.stroke} id={indicator.id} />
            </ChartHelpPopover>
          ) : (
            <Sparkline data={indicator.sparkline} stroke={style.stroke} id={indicator.id} />
          )}
        </div>
      </div>

      <div className="mt-2.5 border-t border-slate-800/80 pt-2.5 space-y-1.5">
        <p className="text-xs text-slate-300 leading-snug">{indicator.reason}</p>
        <div className="flex items-end justify-between gap-2">
          <p className="text-[10px] font-mono text-slate-500 leading-snug">
            {indicator.threshold_hint}
          </p>
          {canAnalyze && onAnalyzeTicker && (
            <button
              type="button"
              onClick={() => onAnalyzeTicker(indicator.ticker, indicator.title)}
              className="shrink-0 inline-flex items-center gap-0.5 text-[10.5px] font-mono font-semibold text-blue-400 hover:text-blue-300 cursor-pointer"
              title={`Abrir ${indicator.title} (${indicator.ticker}) en Terminal`}
            >
              <span>Analizar</span>
              <ArrowUpRight className="w-3 h-3" />
            </button>
          )}
        </div>
      </div>
    </article>
  );
};
