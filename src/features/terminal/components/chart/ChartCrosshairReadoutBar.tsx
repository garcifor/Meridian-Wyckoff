import React, { useEffect, useState } from 'react';
import type {
  AssetProfile,
  CandleInterval,
  ChartPeriod,
  OHLCVBar,
} from '../../../../types/market';
import { formatAssetPrice, formatNumber, formatVolume } from '../../../../utils/formatters';
import { formatLiveDateTime, isSecondLevelInterval } from '../../../../utils/realtimeSeries';

const LiveClockBadge: React.FC<{ isStreaming: boolean; label?: string }> = ({
  isStreaming,
  label = 'Ahora',
}) => {
  const [clock, setClock] = useState(() => formatLiveDateTime(new Date()));
  useEffect(() => {
    const id = window.setInterval(() => {
      setClock(formatLiveDateTime(new Date()));
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span
      data-testid="live-clock-readout"
      className="font-mono tabular-nums text-slate-300"
      title={isStreaming ? 'Reloj actualizado en tiempo real' : 'Reloj del sistema'}
    >
      {label}: {clock}
    </span>
  );
};

interface ChartCrosshairReadoutBarProps {
  ticker: string;
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  intervalLabel: string;
  isLoadingCandles: boolean;
  activeBar: OHLCVBar;
  priceQuoteAsset: Pick<
    AssetProfile,
    'ticker' | 'name' | 'country' | 'region' | 'assetClass' | 'exchange' | 'sector'
  > & { currency: string; quoteUnit?: 'PCT' | 'CURRENCY' };
  rsiValue: number | null;
  showStochastic: boolean;
  stochKValue: number | null;
  stochDValue: number | null;
  firstVisibleTime?: string;
  lastVisibleTime?: string;
  visibleCount: number;
  marketTime?: string;
  exchangeTimezone?: string;
  isStreaming: boolean;
  dataSource?: 'live' | 'catalog' | 'custom';
  onToggleStreaming: () => void;
}

export const ChartCrosshairReadoutBar: React.FC<ChartCrosshairReadoutBarProps> = ({
  ticker,
  chartPeriod,
  candleInterval,
  intervalLabel,
  isLoadingCandles,
  activeBar,
  priceQuoteAsset,
  rsiValue,
  showStochastic,
  stochKValue,
  stochDValue,
  firstVisibleTime,
  lastVisibleTime,
  visibleCount,
  marketTime,
  exchangeTimezone,
  isStreaming,
  dataSource,
  onToggleStreaming,
}) => {
  return (
    <div className="px-4 py-1.5 border-b border-slate-800/60 bg-[#0D1320] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono tabular-nums text-slate-400">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className="text-slate-200 font-semibold">{ticker}</span>
        <span data-testid="chart-period-interval-readout" className="text-indigo-300 font-semibold">
          {chartPeriod} · {intervalLabel}
        </span>
        {isLoadingCandles && (
          <span className="text-blue-400 text-[10px]">Cargando velas...</span>
        )}
        <span>{activeBar.time}</span>
        <span>
          A:{' '}
          <strong className="text-slate-200 font-normal">
            {formatAssetPrice(activeBar.open, priceQuoteAsset)}
          </strong>
        </span>
        <span>
          Max:{' '}
          <strong className="text-slate-200 font-normal">
            {formatAssetPrice(activeBar.high, priceQuoteAsset)}
          </strong>
        </span>
        <span>
          Mín:{' '}
          <strong className="text-slate-200 font-normal">
            {formatAssetPrice(activeBar.low, priceQuoteAsset)}
          </strong>
        </span>
        <span>
          C:{' '}
          <strong
            className={`font-semibold ${
              activeBar.close >= activeBar.open ? 'text-emerald-400' : 'text-rose-400'
            }`}
          >
            {formatAssetPrice(activeBar.close, priceQuoteAsset)}
          </strong>
        </span>
        <span>
          Vol:{' '}
          <strong className="text-slate-200 font-normal">{formatVolume(activeBar.volume)}</strong>
        </span>
        {rsiValue !== null && (
          <span className="text-blue-400">RSI: {formatNumber(rsiValue, 1)}</span>
        )}
        {showStochastic && stochKValue !== null && (
          <span data-testid="crosshair-stoch-readout" className="text-cyan-400">
            Estoc: %K {formatNumber(stochKValue, 1)}
            {stochDValue !== null ? ` / %D ${formatNumber(stochDValue, 1)}` : ''}
          </span>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-slate-400">
        <span data-testid="chart-visible-range">
          {firstVisibleTime} → {lastVisibleTime} ({visibleCount} velas)
        </span>
        <span>·</span>
        <LiveClockBadge isStreaming={isStreaming} />
        {marketTime && (
          <>
            <span>·</span>
            <span data-testid="chart-market-time" className="text-slate-300">
              Mercado: {marketTime}
              {exchangeTimezone
                ? ` (${exchangeTimezone.split('/').pop()?.replace(/_/g, ' ')})`
                : ''}
            </span>
          </>
        )}
        <span>·</span>
        <button
          type="button"
          onClick={onToggleStreaming}
          aria-label={
            isStreaming
              ? 'Pausar actualización en tiempo real'
              : 'Reanudar actualización en tiempo real'
          }
          className={`inline-flex items-center gap-1 font-semibold cursor-pointer ${
            isStreaming
              ? dataSource === 'live' || isSecondLevelInterval(candleInterval)
                ? 'text-emerald-400'
                : 'text-amber-400'
              : 'text-slate-400'
          }`}
        >
          <span
            className={`w-1.5 h-1.5 rounded-full ${
              isStreaming
                ? dataSource === 'live' || isSecondLevelInterval(candleInterval)
                  ? 'bg-emerald-400 animate-pulse'
                  : 'bg-amber-400'
                : 'bg-slate-500'
            }`}
          />
          {isStreaming
            ? isSecondLevelInterval(candleInterval)
              ? `Tiempo real · ${intervalLabel}`
              : dataSource === 'live'
              ? 'Tiempo real · 5s'
              : 'Catálogo local'
            : 'Pausado'}
        </button>
      </div>
    </div>
  );
};
