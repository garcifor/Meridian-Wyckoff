import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ColorType,
  createChart,
  CrosshairMode,
  LineStyle,
  type BusinessDay,
  type Time,
} from 'lightweight-charts';
import { Activity, HelpCircle, Layers } from 'lucide-react';
import type {
  MacroChartPoint,
  NetLiquidityComponents,
} from '../../../../server/macroCava/types';
import { getMacroGuideById } from '../data/macroCavaGuides';
import { ChartHelpPopover } from './ChartHelpPopover';

interface NetLiquidityChartProps {
  series: MacroChartPoint[];
  components: NetLiquidityComponents;
  onOpenGuide?: (guideId: string) => void;
  dynamicHelpEnabled?: boolean;
}

const RANGES = [
  { id: '3M', label: '3M', days: 65 },
  { id: '6M', label: '6M', days: 130 },
  { id: '1Y', label: '1A', days: 252 },
  { id: '2Y', label: '2A', days: 504 },
  { id: '5Y', label: '5A', days: 1260 },
  { id: 'ALL', label: 'TODO', days: null },
] as const;

function formatNum(val: number | null | undefined, decimals = 2): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  return Number(val).toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function formatSigned(val: number | null | undefined, decimals = 2, suffix = ''): string {
  if (val === null || val === undefined || Number.isNaN(val)) return '—';
  const num = Number(val);
  const sign = num > 0 ? '+' : '';
  return `${sign}${formatNum(num, decimals)}${suffix}`;
}

function timeToIsoDate(time: Time): string {
  if (typeof time === 'string') return time;
  if (typeof time === 'number') {
    return new Date(time * 1000).toISOString().slice(0, 10);
  }
  const bd = time as BusinessDay;
  return `${bd.year}-${String(bd.month).padStart(2, '0')}-${String(bd.day).padStart(2, '0')}`;
}

export const NetLiquidityChart: React.FC<NetLiquidityChartProps> = ({
  series,
  components,
  onOpenGuide,
  dynamicHelpEnabled = true,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const [range, setRange] = useState<(typeof RANGES)[number]['id']>('2Y');
  const [showSma, setShowSma] = useState(true);
  const [hoveredPoint, setHoveredPoint] = useState<MacroChartPoint | null>(null);
  const guide = getMacroGuideById('net_liquidity_chart');

  const filteredSeries = useMemo(() => {
    if (!series.length) return [];
    const seen = new Set<string>();
    const deduped: MacroChartPoint[] = [];
    for (const item of series) {
      if (!item?.date || seen.has(item.date)) continue;
      seen.add(item.date);
      deduped.push(item);
    }
    const selected = RANGES.find((r) => r.id === range);
    if (!selected || !selected.days || deduped.length <= selected.days) {
      return deduped;
    }
    return deduped.slice(-selected.days);
  }, [series, range]);

  const dataByDate = useMemo(() => {
    const map = new Map<string, MacroChartPoint>();
    for (const item of filteredSeries) {
      map.set(item.date, item);
    }
    return map;
  }, [filteredSeries]);

  const latestPoint = filteredSeries.length ? filteredSeries[filteredSeries.length - 1] : null;
  const activePoint = hoveredPoint || latestPoint;

  useEffect(() => {
    const container = containerRef.current;
    if (!container || filteredSeries.length === 0) return;

    const chart = createChart(container, {
      width: container.clientWidth || 800,
      height: 410,
      layout: {
        background: { type: ColorType.Solid, color: '#0F1523' },
        textColor: '#94a3b8',
        fontFamily: 'JetBrains Mono, ui-monospace, monospace',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(30, 41, 59, 0.55)' },
        horzLines: { color: 'rgba(30, 41, 59, 0.55)' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: 'rgba(148, 163, 184, 0.45)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1e293b',
        },
        horzLine: {
          color: 'rgba(148, 163, 184, 0.35)',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#1e293b',
        },
      },
      leftPriceScale: {
        visible: true,
        borderColor: '#1e293b',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      rightPriceScale: {
        visible: true,
        borderColor: '#1e293b',
        scaleMargins: { top: 0.12, bottom: 0.12 },
      },
      timeScale: {
        borderColor: '#1e293b',
        timeVisible: false,
        rightOffset: 6,
      },
      handleScroll: { mouseWheel: true, pressedMouseMove: true },
      handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    });

    const netLiqSeries = chart.addAreaSeries({
      priceScaleId: 'left',
      lineColor: '#10b981',
      topColor: 'rgba(16, 185, 129, 0.28)',
      bottomColor: 'rgba(16, 185, 129, 0.01)',
      lineWidth: 2,
      priceFormat: {
        type: 'custom',
        formatter: (price: number) => `$${Math.round(price).toLocaleString('en-US')}B`,
      },
      lastValueVisible: true,
      priceLineVisible: true,
    });

    const smaSeries = chart.addLineSeries({
      priceScaleId: 'left',
      color: '#38bdf8',
      lineWidth: 1,
      lineStyle: LineStyle.Dashed,
      visible: showSma,
      crosshairMarkerVisible: false,
      lastValueVisible: false,
      priceLineVisible: false,
      priceFormat: {
        type: 'custom',
        formatter: (price: number) => `$${Math.round(price).toLocaleString('en-US')}B`,
      },
    });

    const sp500Series = chart.addLineSeries({
      priceScaleId: 'right',
      color: '#f59e0b',
      lineWidth: 2,
      priceFormat: {
        type: 'price',
        precision: 0,
        minMove: 1,
      },
      lastValueVisible: true,
      priceLineVisible: true,
    });

    netLiqSeries.setData(
      filteredSeries
        .filter((d) => d.net_liquidity !== null)
        .map((d) => ({ time: d.date as Time, value: d.net_liquidity! }))
    );

    smaSeries.setData(
      filteredSeries
        .filter((d) => d.liq_sma_20 !== null)
        .map((d) => ({ time: d.date as Time, value: d.liq_sma_20! }))
    );

    sp500Series.setData(
      filteredSeries
        .filter((d) => d.sp500 !== null)
        .map((d) => ({ time: d.date as Time, value: d.sp500! }))
    );

    chart.timeScale().fitContent();

    chart.subscribeCrosshairMove((param) => {
      if (!param || !param.time || !param.point) {
        setHoveredPoint(null);
        return;
      }
      const dateStr = timeToIsoDate(param.time);
      setHoveredPoint(dataByDate.get(dateStr) || null);
    });

    const resizeObserver = new ResizeObserver((entries) => {
      for (const entry of entries) {
        if (entry.contentRect.width > 0) {
          chart.applyOptions({ width: Math.floor(entry.contentRect.width) });
        }
      }
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      chart.remove();
    };
  }, [filteredSeries, showSma, dataByDate]);

  return (
    <section className="rounded-xl border border-slate-800 bg-[#0F1523] shadow-xl shadow-black/30 overflow-hidden">
      <div className="flex flex-col gap-3 border-b border-slate-800 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4 text-emerald-400" />
            <h3 className="text-base font-display font-semibold text-white tracking-tight">
              Liquidez Neta de la Fed vs. S&amp;P 500
            </h3>
            <span className="hidden sm:inline-block rounded bg-slate-800/80 px-2 py-0.5 text-[11px] font-mono text-slate-400">
              Doble Eje · TradingView
            </span>
          </div>
          <p className="text-xs text-slate-400 mt-0.5">
            Fórmula:{' '}
            <span className="font-mono text-slate-300">
              (WALCL − WTREGEN) / 1000 − RRPONTSYD
            </span>{' '}
            (en miles de millones USD)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {guide && onOpenGuide && (
            <button
              type="button"
              onClick={() => onOpenGuide(guide.id)}
              className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/35 bg-sky-500/10 px-2.5 py-1 text-xs font-mono text-sky-300 transition hover:bg-sky-500/20 hover:text-white cursor-pointer"
              title="Abrir explicación extensa y ejemplos de este gráfico"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Guía
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowSma((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-mono transition cursor-pointer ${
              showSma
                ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                : 'border-slate-800 bg-[#0B101B] text-slate-400 hover:text-slate-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            SMA 20
          </button>

          <div className="inline-flex rounded-md border border-slate-800 bg-[#0B101B] p-0.5">
            {RANGES.map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setRange(r.id)}
                className={`rounded px-2.5 py-1 text-xs font-mono transition cursor-pointer ${
                  range === r.id
                    ? 'bg-slate-700/90 text-white font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Barra de lectura interactiva del crosshair */}
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 border-b border-slate-800/70 bg-[#0B101B]/60 px-5 py-2.5 text-xs font-mono tabular-nums">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          <span className="text-slate-400">
            Fecha: <strong className="text-slate-100">{activePoint?.date || '—'}</strong>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-400" />
            <span className="text-slate-400">Liquidez Neta (Izq):</span>
            <strong className="text-emerald-300">
              ${formatNum(activePoint?.net_liquidity, 2)}B
            </strong>
          </span>
          {showSma && (
            <span className="inline-flex items-center gap-1.5">
              <span className="h-0.5 w-3 bg-sky-400" />
              <span className="text-slate-400">SMA 20:</span>
              <strong className="text-sky-300">
                ${formatNum(activePoint?.liq_sma_20, 2)}B
              </strong>
            </span>
          )}
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
            <span className="text-slate-400">S&amp;P 500 (Der):</span>
            <strong className="text-amber-300">{formatNum(activePoint?.sp500, 2)}</strong>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-slate-400">
          <span>
            WALCL: <span className="text-slate-200">${formatNum(activePoint?.walcl_b, 1)}B</span>
          </span>
          <span>
            TGA: <span className="text-slate-200">${formatNum(activePoint?.tga_b, 1)}B</span>
          </span>
          <span>
            RRP: <span className="text-slate-200">${formatNum(activePoint?.rrp_b, 1)}B</span>
          </span>
        </div>
      </div>

      {/* Lienzo TradingView con ventana de ayuda al pasar el ratón */}
      {guide && onOpenGuide ? (
        <ChartHelpPopover
          guide={guide}
          onOpenDeepDive={onOpenGuide}
          enabled={dynamicHelpEnabled}
          placement="top-right-anchor"
          className="relative px-2 py-2 bg-[#0F1523]"
        >
          <div ref={containerRef} className="w-full h-[410px]" />
        </ChartHelpPopover>
      ) : (
        <div className="relative px-2 py-2 bg-[#0F1523]">
          <div ref={containerRef} className="w-full h-[410px]" />
        </div>
      )}

      {/* Tira inferior con desglose en vivo de componentes */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px border-t border-slate-800 bg-slate-800">
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Balance Fed (WALCL)
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-200 tabular-nums">
            ${formatNum(components.walcl_billions, 1)}B
          </div>
        </div>
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Tesoro TGA (WTREGEN)
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-200 tabular-nums">
            −${formatNum(components.tga_billions, 1)}B
          </div>
        </div>
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Reverse Repo (RRP)
          </div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-200 tabular-nums">
            −${formatNum(components.rrp_billions, 1)}B
          </div>
        </div>
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-emerald-400/90">
            = Liquidez Neta
          </div>
          <div className="mt-0.5 font-mono text-sm font-bold text-emerald-300 tabular-nums">
            ${formatNum(components.net_liquidity_billions, 2)}B
          </div>
        </div>
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Variación 1S (5D)
          </div>
          <div
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              (components.liq_delta_1w ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSigned(components.liq_delta_1w, 2, 'B')}
          </div>
        </div>
        <div className="bg-[#0B101B] px-4 py-3">
          <div className="text-[10px] font-mono uppercase tracking-wider text-slate-500">
            Variación 4S (20D)
          </div>
          <div
            className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
              (components.liq_delta_4w ?? 0) >= 0 ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatSigned(components.liq_delta_4w, 2, 'B')}
          </div>
        </div>
      </div>
    </section>
  );
};
