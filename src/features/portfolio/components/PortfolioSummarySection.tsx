import React from 'react';
import { TrendingDown, TrendingUp } from 'lucide-react';
import { formatPercent, formatPrice } from '../../../utils/formatters';
import type { PortfolioSummaryResult } from '../engine';

interface PortfolioSummarySectionProps {
  summary: PortfolioSummaryResult;
  includedCount: number;
  totalPositionsCount: number;
}

export const PortfolioSummarySection: React.FC<PortfolioSummarySectionProps> = ({
  summary,
  includedCount,
  totalPositionsCount,
}) => {
  return (
    <>
      <section
        aria-label="Resumen de inversión y beneficios de la cartera"
        className="grid grid-cols-1 md:grid-cols-3 gap-4"
      >
        {/* Card 1: Active Positions */}
        <div
          data-testid="summary-card-active"
          className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-blue-300 uppercase tracking-wide">
              Activos Vigentes ({summary.activeTotals.count})
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Base {summary.baseCurrency}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Inversión realizada</span>
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {formatPrice(summary.activeTotals.invested, summary.baseCurrency, 2)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Valor actual</span>
              <span className="font-mono font-semibold text-slate-50 tabular-nums">
                {formatPrice(summary.activeTotals.currentValue, summary.baseCurrency, 2)}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Beneficio / Pérdida latente</span>
              <span
                className={`font-mono font-bold tabular-nums inline-flex items-center gap-1 ${
                  summary.activeTotals.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {summary.activeTotals.pnl >= 0 ? (
                  <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <TrendingDown className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                {summary.activeTotals.pnl > 0 ? '+' : ''}
                {formatPrice(summary.activeTotals.pnl, summary.baseCurrency, 2)} (
                {formatPercent(summary.activeTotals.pnlPct, true)})
              </span>
            </div>
            {(summary.activeTotals.accruedCoupon ?? 0) > 0 && (
              <div
                data-testid="summary-active-accrued-coupon"
                className="flex items-center justify-between text-[11px] font-mono text-emerald-300 tabular-nums"
              >
                <span>Cupón prorrateado bonos</span>
                <span>
                  +
                  {formatPrice(
                    summary.activeTotals.accruedCoupon ?? 0,
                    summary.baseCurrency,
                    2
                  )}
                </span>
              </div>
            )}
            {((summary.activeTotals.upfrontCosts ?? 0) > 0 ||
              (summary.activeTotals.annualOngoingCost ?? 0) > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                <span>
                  Comis. entrada:{' '}
                  {formatPrice(summary.activeTotals.upfrontCosts ?? 0, summary.baseCurrency, 2)}
                </span>
                <span>
                  TER / Cust.:{' '}
                  {formatPrice(
                    summary.activeTotals.annualOngoingCost ?? 0,
                    summary.baseCurrency,
                    2
                  )}
                  /año
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Card 2: Sold Historical Positions */}
        <div
          data-testid="summary-card-sold"
          className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-amber-300 uppercase tracking-wide">
              Histórico Vendidos ({summary.soldTotals.count})
            </span>
            <span className="text-[11px] font-mono text-slate-400">
              Base {summary.baseCurrency}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Inversión cerrada</span>
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {formatPrice(summary.soldTotals.invested, summary.baseCurrency, 2)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Importe de venta</span>
              <span className="font-mono font-semibold text-slate-50 tabular-nums">
                {formatPrice(summary.soldTotals.currentValue, summary.baseCurrency, 2)}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 flex items-center justify-between text-xs">
            <span className="text-slate-400">Beneficio / Pérdida realizado</span>
            <span
              className={`font-mono font-bold tabular-nums inline-flex items-center gap-1 ${
                summary.soldTotals.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {summary.soldTotals.pnl > 0 ? '+' : ''}
              {formatPrice(summary.soldTotals.pnl, summary.baseCurrency, 2)} (
              {formatPercent(summary.soldTotals.pnlPct, true)})
            </span>
          </div>
        </div>

        {/* Card 3: Combined Total (Respecting Checkboxes) */}
        <div
          data-testid="summary-card-combined"
          className="bg-[#111827] border border-blue-500/35 rounded-lg p-4 space-y-2.5"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100 uppercase tracking-wide">
              Total Seleccionado ({includedCount}/{totalPositionsCount})
            </span>
            <span className="text-[11px] font-mono text-blue-300">
              Consolidado {summary.baseCurrency}
            </span>
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <div>
              <span className="text-[11px] text-slate-500 block">Inversión total</span>
              <span className="font-mono font-semibold text-slate-200 tabular-nums">
                {formatPrice(summary.combinedTotals.invested, summary.baseCurrency, 2)}
              </span>
            </div>
            <div>
              <span className="text-[11px] text-slate-500 block">Valor + Ventas</span>
              <span className="font-mono font-semibold text-slate-50 tabular-nums">
                {formatPrice(summary.combinedTotals.currentValue, summary.baseCurrency, 2)}
              </span>
            </div>
          </div>
          <div className="pt-2 border-t border-slate-800 space-y-1 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Resultado global cartera</span>
              <span
                className={`font-mono font-bold tabular-nums inline-flex items-center gap-1 ${
                  summary.combinedTotals.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {summary.combinedTotals.pnl > 0 ? '+' : ''}
                {formatPrice(summary.combinedTotals.pnl, summary.baseCurrency, 2)} (
                {formatPercent(summary.combinedTotals.pnlPct, true)})
              </span>
            </div>
            {(summary.combinedTotals.accruedCoupon ?? 0) > 0 && (
              <div className="flex items-center justify-between text-[11px] font-mono text-emerald-300 tabular-nums">
                <span>Cupón prorrateado acumulado</span>
                <span>
                  +
                  {formatPrice(
                    summary.combinedTotals.accruedCoupon ?? 0,
                    summary.baseCurrency,
                    2
                  )}
                </span>
              </div>
            )}
            {((summary.combinedTotals.upfrontCosts ?? 0) > 0 ||
              (summary.combinedTotals.annualOngoingCost ?? 0) > 0) && (
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-400 tabular-nums">
                <span>
                  Total comis.:{' '}
                  {formatPrice(summary.combinedTotals.upfrontCosts ?? 0, summary.baseCurrency, 2)}
                </span>
                <span>
                  Coste anual est.:{' '}
                  {formatPrice(
                    summary.combinedTotals.annualOngoingCost ?? 0,
                    summary.baseCurrency,
                    2
                  )}
                  /año
                </span>
              </div>
            )}
          </div>
        </div>
      </section>

      {summary.currencyBreakdown.length > 1 && (
        <div className="bg-[#0D1320] border border-slate-800/80 rounded-lg px-4 py-2.5 flex flex-wrap items-center gap-x-6 gap-y-1.5 text-xs">
          <span className="text-[11px] font-medium text-slate-400">
            Desglose por divisa original de transacción:
          </span>
          {summary.currencyBreakdown.map((cb) => (
            <div key={cb.currency} className="flex items-center gap-2 font-mono text-[11px]">
              <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-200 font-semibold">
                {cb.currency}
              </span>
              <span className="text-slate-400">
                Inv: {formatPrice(cb.invested, cb.currency, 2)}
              </span>
              <span className="text-slate-200">
                Val: {formatPrice(cb.currentValue, cb.currency, 2)}
              </span>
              <span className={cb.pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                ({cb.pnl > 0 ? '+' : ''}
                {formatPrice(cb.pnl, cb.currency, 2)})
              </span>
            </div>
          ))}
        </div>
      )}
    </>
  );
};
