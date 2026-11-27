import React from 'react';
import {
  Area,
  AreaChart,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatPercent, formatPrice } from '../../../utils/formatters';
import type {
  ActiveEvolutionPoint,
  HistoricalPnLPoint,
  PortfolioBaseCurrency,
} from '../engine';

interface CustomTooltipPayloadItem<T> {
  payload?: T;
}

const ActiveEvolutionTooltip: React.FC<{
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<ActiveEvolutionPoint>>;
  currency: PortfolioBaseCurrency;
}> = ({ active, payload, currency }) => {
  if (!active || !payload || !payload[0]?.payload) return null;
  const pt = payload[0].payload;
  const isUp = pt.pnl >= 0;
  return (
    <div className="bg-[#0B101B]/95 border border-slate-700 rounded-md px-3 py-2 shadow-xl text-xs space-y-1 min-w-[205px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
        <span className="font-mono text-slate-300">{pt.date}</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isUp ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {formatPercent(pt.pnlPct, true)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Valor mercado</span>
        <span className="font-mono font-semibold text-slate-100 tabular-nums">
          {formatPrice(pt.marketValue, currency, 2)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Capital invertido</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatPrice(pt.invested, currency, 2)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4 pt-0.5 border-t border-slate-800/80">
        <span className="text-slate-400">B/P latente</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isUp ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {pt.pnl > 0 ? '+' : ''}
          {formatPrice(pt.pnl, currency, 2)}
        </span>
      </div>
    </div>
  );
};

const HistoricalPnLTooltip: React.FC<{
  active?: boolean;
  payload?: Array<CustomTooltipPayloadItem<HistoricalPnLPoint>>;
  currency: PortfolioBaseCurrency;
}> = ({ active, payload, currency }) => {
  if (!active || !payload || !payload[0]?.payload) return null;
  const pt = payload[0].payload;
  const isTradeUp = pt.tradePnL >= 0;
  const isCumUp = pt.cumulativePnL >= 0;
  return (
    <div className="bg-[#0B101B]/95 border border-slate-700 rounded-md px-3 py-2 shadow-xl text-xs space-y-1 min-w-[215px]">
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-1">
        <span className="font-mono font-semibold text-slate-200">{pt.ticker}</span>
        <span className="font-mono text-[11px] text-slate-400">{pt.date}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">
          {pt.status === 'sold' ? 'B/P realizado' : 'B/P latente vigentes'}
        </span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isTradeUp ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {pt.tradePnL > 0 ? '+' : ''}
          {formatPrice(pt.tradePnL, currency, 2)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">B/P acumulado</span>
        <span
          className={`font-mono font-semibold tabular-nums ${
            isCumUp ? 'text-blue-300' : 'text-rose-400'
          }`}
        >
          {pt.cumulativePnL > 0 ? '+' : ''}
          {formatPrice(pt.cumulativePnL, currency, 2)}
        </span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-400">Inversión base</span>
        <span className="font-mono text-slate-300 tabular-nums">
          {formatPrice(pt.invested, currency, 2)}
        </span>
      </div>
    </div>
  );
};

interface PortfolioChartsSectionProps {
  profileId: string;
  baseCurrency: PortfolioBaseCurrency;
  activePnl: number;
  activeEvolutionData: ActiveEvolutionPoint[];
  historicalPnLData: HistoricalPnLPoint[];
  includeActiveInHistoricalChart: boolean;
  onToggleIncludeActiveInHistorical: (checked: boolean) => void;
}

export const PortfolioChartsSection: React.FC<PortfolioChartsSectionProps> = ({
  profileId,
  baseCurrency,
  activePnl,
  activeEvolutionData,
  historicalPnLData,
  includeActiveInHistoricalChart,
  onToggleIncludeActiveInHistorical,
}) => {
  return (
    <div
      data-testid="portfolio-charts-section"
      className="grid grid-cols-1 xl:grid-cols-2 gap-5"
    >
      {/* Chart 1: Evolution of Active Holdings */}
      <section
        aria-label="Gráfico de evolución de activos vigentes"
        data-testid="active-portfolio-chart"
        className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Evolución Activos Vigentes
            </h3>
            <p className="text-[11px] text-slate-400">
              Valor de mercado vs capital invertido de los activos vigentes marcados ({baseCurrency}).
            </p>
          </div>
          <div className="flex items-center gap-3 text-[11px] font-mono">
            <span className="inline-flex items-center gap-1.5 text-emerald-300">
              <span className="w-2.5 h-0.5 bg-emerald-400 inline-block" /> Valor actual
            </span>
            <span className="inline-flex items-center gap-1.5 text-slate-400">
              <span className="w-2.5 h-0.5 bg-slate-400 border-b border-dashed inline-block" /> Inversión
            </span>
          </div>
        </div>

        <div className="p-3 h-[265px] w-full">
          {activeEvolutionData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
              Marca al menos un activo vigente en el listado para visualizar su curva de evolución.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <AreaChart
                data={activeEvolutionData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <defs>
                  <linearGradient id={`activePortFill-${profileId}`} x1="0" y1="0" x2="0" y2="1">
                    <stop
                      offset="5%"
                      stopColor={activePnl >= 0 ? '#10B981' : '#F43F5E'}
                      stopOpacity={0.3}
                    />
                    <stop
                      offset="95%"
                      stopColor={activePnl >= 0 ? '#10B981' : '#F43F5E'}
                      stopOpacity={0.0}
                    />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="date"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1E293B' }}
                  tickFormatter={(d: string) => d.slice(5)}
                  minTickGap={28}
                />
                <YAxis
                  orientation="right"
                  domain={['auto', 'auto']}
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={68}
                  tickFormatter={(val: number) => formatPrice(val, baseCurrency, 0)}
                />
                <Tooltip content={<ActiveEvolutionTooltip currency={baseCurrency} />} />
                <Area
                  type="monotone"
                  dataKey="marketValue"
                  stroke={activePnl >= 0 ? '#10B981' : '#F43F5E'}
                  strokeWidth={2}
                  fillOpacity={1}
                  fill={`url(#activePortFill-${profileId})`}
                  isAnimationActive={false}
                />
                <Line
                  type="stepAfter"
                  dataKey="invested"
                  stroke="#94A3B8"
                  strokeWidth={1.5}
                  strokeDasharray="4 4"
                  dot={false}
                  isAnimationActive={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      {/* Chart 2: Historical Evolution of Realized (+ Optional Unrealized) P&L */}
      <section
        aria-label="Gráfico de evolución del histórico de beneficios y pérdidas"
        data-testid="historical-pnl-chart"
        className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
      >
        <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Evolución Histórico de Beneficios / Pérdidas
            </h3>
            <p className="text-[11px] text-slate-400">
              Resultado por operación vendida (barras) y curva acumulada ({baseCurrency}).
            </p>
          </div>
          <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-300 cursor-pointer select-none">
            <input
              type="checkbox"
              checked={includeActiveInHistoricalChart}
              onChange={(e) => onToggleIncludeActiveInHistorical(e.target.checked)}
              className="rounded border-slate-600 bg-[#0B101B] text-blue-500"
            />
            <span>Incluir vigentes al cierre</span>
          </label>
        </div>

        <div className="p-3 h-[265px] w-full">
          {historicalPnLData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs text-slate-500 text-center px-4">
              No hay ventas ni posiciones marcadas en este perfil para representar la evolución del histórico.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={historicalPnLData}
                margin={{ top: 8, right: 8, left: 4, bottom: 0 }}
              >
                <CartesianGrid stroke="#1E293B" strokeDasharray="3 3" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={{ stroke: '#1E293B' }}
                  minTickGap={18}
                />
                <YAxis
                  orientation="right"
                  tick={{ fill: '#64748B', fontSize: 10 }}
                  tickLine={false}
                  axisLine={false}
                  width={68}
                  tickFormatter={(val: number) => formatPrice(val, baseCurrency, 0)}
                />
                <ReferenceLine y={0} stroke="#475569" strokeDasharray="3 3" />
                <Tooltip content={<HistoricalPnLTooltip currency={baseCurrency} />} />
                <Bar
                  dataKey="tradePnL"
                  maxBarSize={34}
                  radius={[4, 4, 0, 0]}
                  isAnimationActive={false}
                >
                  {historicalPnLData.map((entry, idx) => (
                    <Cell
                      key={`${entry.ticker}-${idx}`}
                      fill={
                        entry.status === 'active_unrealized'
                          ? entry.tradePnL >= 0
                            ? '#38BDF8'
                            : '#FB7185'
                          : entry.tradePnL >= 0
                          ? '#10B981'
                          : '#F43F5E'
                      }
                      fillOpacity={0.85}
                    />
                  ))}
                </Bar>
                <Line
                  type="monotone"
                  dataKey="cumulativePnL"
                  stroke="#60A5FA"
                  strokeWidth={2.2}
                  dot={{ r: 3.5, fill: '#60A5FA', strokeWidth: 0 }}
                  isAnimationActive={false}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
};
