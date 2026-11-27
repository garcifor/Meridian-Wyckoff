import React from 'react';
import { CheckSquare, Square, Star, Trash2 } from 'lucide-react';
import type { AssetProfile } from '../../../types/market';
import {
  formatAssetPrice,
  formatNumber,
  formatPercent,
  formatPrice,
} from '../../../utils/formatters';
import type { EvaluatedPortfolioPosition, PortfolioListFilter } from '../engine';

interface PortfolioPositionsTableProps {
  visiblePositions: EvaluatedPortfolioPosition[];
  totalPositionsCount: number;
  activeCount: number;
  soldCount: number;
  listFilter: PortfolioListFilter;
  preferredTickers: Set<string>;
  assetsByTicker: Record<string, AssetProfile>;
  onChangeFilter: (filter: PortfolioListFilter) => void;
  onBulkSelection: (mode: 'all' | 'active' | 'sold' | 'none') => void;
  onToggleIncludePosition: (positionId: string) => void;
  onSelectAssetInTerminal: (ticker: string) => void;
  onTogglePreferred?: (asset: AssetProfile) => void;
  onOpenSellModal: (evaluated: EvaluatedPortfolioPosition) => void;
  onDeleteFromHistory: (positionId: string) => void;
  onOpenAddPosition: () => void;
}

export const PortfolioPositionsTable: React.FC<PortfolioPositionsTableProps> = ({
  visiblePositions,
  totalPositionsCount,
  activeCount,
  soldCount,
  listFilter,
  preferredTickers,
  assetsByTicker,
  onChangeFilter,
  onBulkSelection,
  onToggleIncludePosition,
  onSelectAssetInTerminal,
  onTogglePreferred,
  onOpenSellModal,
  onDeleteFromHistory,
  onOpenAddPosition,
}) => {
  return (
    <section
      aria-label="Listado unificado de activos vigentes e histórico"
      data-testid="portfolio-positions-table-section"
      className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden"
    >
      {/* Toolbar */}
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            role="group"
            aria-label="Filtrar activos de la cartera"
            className="inline-flex bg-[#0B101B] border border-slate-800 rounded-md p-0.5 text-xs"
          >
            <button
              type="button"
              onClick={() => onChangeFilter('all')}
              data-testid="filter-positions-all"
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                listFilter === 'all'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Todos ({totalPositionsCount})
            </button>
            <button
              type="button"
              onClick={() => onChangeFilter('active')}
              data-testid="filter-positions-active"
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                listFilter === 'active'
                  ? 'bg-blue-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Solo Vigentes ({activeCount})
            </button>
            <button
              type="button"
              onClick={() => onChangeFilter('sold')}
              data-testid="filter-positions-sold"
              className={`px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                listFilter === 'sold'
                  ? 'bg-amber-600 text-white'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              Histórico Vendidos ({soldCount})
            </button>
          </div>
        </div>

        {/* Bulk Checkbox Presets */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-slate-500 mr-1">Simular total:</span>
          <button
            type="button"
            onClick={() => onBulkSelection('all')}
            className="px-2 py-1 rounded bg-[#0B101B] hover:bg-slate-800 border border-slate-800 text-slate-300 cursor-pointer"
          >
            Marcar todos
          </button>
          <button
            type="button"
            onClick={() => onBulkSelection('active')}
            className="px-2 py-1 rounded bg-[#0B101B] hover:bg-slate-800 border border-slate-800 text-blue-300 cursor-pointer"
          >
            Solo vigentes
          </button>
          <button
            type="button"
            onClick={() => onBulkSelection('sold')}
            className="px-2 py-1 rounded bg-[#0B101B] hover:bg-slate-800 border border-slate-800 text-amber-300 cursor-pointer"
          >
            Solo vendidos
          </button>
          <button
            type="button"
            onClick={() => onBulkSelection('none')}
            className="px-2 py-1 rounded bg-[#0B101B] hover:bg-slate-800 border border-slate-800 text-slate-400 cursor-pointer"
          >
            Desmarcar
          </button>
        </div>
      </div>

      {visiblePositions.length === 0 ? (
        <div className="p-8 text-center text-xs text-slate-400 space-y-2">
          <p>No hay activos que mostrar en esta vista.</p>
          {totalPositionsCount === 0 && (
            <button
              type="button"
              onClick={onOpenAddPosition}
              className="px-3.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold rounded-md cursor-pointer"
            >
              + Añadir primer activo desde Favoritos
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#0D1320] border-b border-slate-800 text-[10px] uppercase tracking-wider text-slate-400">
                <th className="py-2.5 px-2 w-9 text-center" title="Incluir en totales y gráficos">
                  Total
                </th>
                <th className="py-2.5 px-2">Estado</th>
                <th className="py-2.5 px-2">Activo / Fechas</th>
                <th className="py-2.5 px-2 text-right">Acciones / Nominal</th>
                <th className="py-2.5 px-2 text-right">Precio compra</th>
                <th className="py-2.5 px-2 text-right">Tiempo real / Venta</th>
                <th className="py-2.5 px-2 text-right">Comisiones / Costes</th>
                <th className="py-2.5 px-2 text-right">Inversión realizada</th>
                <th className="py-2.5 px-2 text-right">Valor actual / Venta</th>
                <th className="py-2.5 px-2 text-right">% Cartera</th>
                <th className="py-2.5 px-2 text-right">Beneficio / Pérdida</th>
                <th className="py-2.5 px-2 text-right">Operación</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/80">
              {visiblePositions.map((ev) => {
                const pos = ev.position;
                const isSold = pos.status === 'sold';
                const isPnLPositive = ev.nativePnL >= 0;
                const productTypeLabel =
                  pos.productCostType === 'etf'
                    ? 'ETF'
                    : pos.productCostType === 'bond'
                    ? 'Bono'
                    : pos.productCostType === 'fund'
                    ? 'Fondo'
                    : null;
                const linkedAsset = assetsByTicker[pos.ticker.toUpperCase()];
                const fallbackMeta = {
                  assetClass: pos.assetClass,
                  ticker: pos.ticker,
                  name: pos.assetName,
                  currency: pos.currency,
                };
                const isPref = preferredTickers.has(pos.ticker.toUpperCase());

                return (
                  <tr
                    key={pos.id}
                    data-testid={`portfolio-row-${pos.ticker}-${pos.status}`}
                    className={`transition-colors ${
                      pos.includedInTotals
                        ? 'hover:bg-slate-800/35'
                        : 'opacity-50 bg-[#0B101B]/60 hover:opacity-75'
                    }`}
                  >
                    <td className="py-3 px-2 text-center">
                      <button
                        type="button"
                        role="checkbox"
                        aria-checked={pos.includedInTotals}
                        aria-label={`Incluir ${pos.ticker} en los totales`}
                        data-testid={`toggle-include-${pos.id}`}
                        onClick={() => onToggleIncludePosition(pos.id)}
                        className="p-1 text-slate-300 hover:text-white cursor-pointer"
                      >
                        {pos.includedInTotals ? (
                          <CheckSquare className="w-4 h-4 text-blue-400" aria-hidden="true" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-500" aria-hidden="true" />
                        )}
                      </button>
                    </td>

                    <td className="py-3 px-2 whitespace-nowrap">
                      {isSold ? (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-500/15 text-amber-300 border border-amber-500/35">
                          Vendido · Histórico
                        </span>
                      ) : (
                        <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                          Vigente
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-2 min-w-[150px]">
                      <div className="flex items-center gap-1.5">
                        {onTogglePreferred && linkedAsset ? (
                          <button
                            type="button"
                            onClick={() => onTogglePreferred(linkedAsset)}
                            aria-pressed={isPref}
                            aria-label={
                              isPref
                                ? `Quitar preferente a ${pos.ticker}`
                                : `Marcar ${pos.ticker} como preferente`
                            }
                            title={
                              isPref ? 'Preferente (clic para quitar)' : 'Marcar como preferente'
                            }
                            className={`p-0.5 rounded transition-colors cursor-pointer ${
                              isPref
                                ? 'text-amber-400 hover:bg-amber-500/15'
                                : 'text-slate-600 hover:text-amber-300'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${
                                isPref ? 'fill-amber-400 text-amber-400' : ''
                              }`}
                              aria-hidden="true"
                            />
                          </button>
                        ) : isPref ? (
                          <Star
                            className="w-3.5 h-3.5 fill-amber-400 text-amber-400 shrink-0"
                            aria-label="Preferente"
                          />
                        ) : null}
                        <button
                          type="button"
                          onClick={() => onSelectAssetInTerminal(pos.ticker)}
                          className="font-mono font-bold text-blue-400 hover:text-blue-300 hover:underline cursor-pointer"
                        >
                          {pos.ticker}
                        </button>
                        <span className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-slate-800 text-slate-300">
                          {pos.currency}
                        </span>
                        {productTypeLabel && (
                          <span className="text-[10px] font-mono text-slate-400">
                            · {productTypeLabel}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-300 truncate max-w-[175px]">
                        {pos.assetName}
                      </div>
                      <div className="text-[10px] font-mono text-slate-500">
                        Compra: {pos.boughtAt}
                        {isSold && pos.soldAt ? ` · Venta: ${pos.soldAt}` : ''}
                      </div>
                    </td>

                    <td className="py-3 px-2 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                      {ev.isBondPercentQuoted && ev.nominalAmount !== null ? (
                        <div>
                          <div>
                            {formatPrice(
                              ev.nominalAmount,
                              pos.currency,
                              ev.nominalAmount % 1 === 0 ? 0 : 2
                            )}{' '}
                            <span className="text-[10px] text-slate-400">nom.</span>
                          </div>
                          <div className="text-[10px] text-emerald-300">
                            Cupón {formatNumber(ev.couponPct, 2)}%
                          </div>
                        </div>
                      ) : (
                        formatNumber(pos.shares, pos.shares % 1 === 0 ? 0 : 4)
                      )}
                    </td>

                    <td className="py-3 px-2 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                      {formatAssetPrice(pos.buyPrice, linkedAsset ?? fallbackMeta)}
                    </td>

                    <td className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="font-semibold text-slate-100">
                        {formatAssetPrice(
                          isSold ? ev.effectiveExitOrCurrentPrice : ev.livePrice,
                          linkedAsset ?? fallbackMeta
                        )}
                      </div>
                      {isSold && (
                        <div className="text-[10px] text-slate-500">
                          Hoy: {formatAssetPrice(ev.livePrice, linkedAsset ?? fallbackMeta)}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      <div className="text-slate-200">
                        {ev.totalUpfrontCosts > 0
                          ? formatPrice(ev.totalUpfrontCosts, pos.currency, 2)
                          : '0,00'}
                        {pos.commissionMode === 'percent' && (pos.commissionInput ?? 0) > 0
                          ? ` (${formatNumber(pos.commissionInput ?? 0, 2)}%)`
                          : ''}
                      </div>
                      {pos.commissionMode !== 'percent' &&
                        pos.commissionCurrency &&
                        pos.commissionCurrency.toUpperCase() !== pos.currency.toUpperCase() &&
                        (pos.commissionInput ?? 0) > 0 && (
                          <div className="text-[10px] text-slate-400">
                            Bróker: {formatPrice(pos.commissionInput ?? 0, pos.commissionCurrency, 2)}{' '}
                            {pos.commissionCurrency}
                          </div>
                        )}
                      {(pos.terPct ?? 0) > 0 || (pos.custodyPct ?? 0) > 0 ? (
                        <div className="text-[10px] text-blue-300">
                          {(pos.terPct ?? 0) > 0 ? `TER ${formatNumber(pos.terPct ?? 0, 2)}%` : ''}
                          {(pos.terPct ?? 0) > 0 && (pos.custodyPct ?? 0) > 0 ? ' · ' : ''}
                          {(pos.custodyPct ?? 0) > 0
                            ? `Cust ${formatNumber(pos.custodyPct ?? 0, 2)}%`
                            : ''}
                          {ev.annualOngoingCostNative > 0
                            ? ` · ${formatPrice(ev.annualOngoingCostNative, pos.currency, 2)}/a`
                            : ''}
                        </div>
                      ) : (pos.entryFeePct ?? 0) > 0 ? (
                        <div className="text-[10px] text-slate-400">
                          Entrada {formatNumber(pos.entryFeePct ?? 0, 2)}%
                        </div>
                      ) : !(
                          pos.commissionMode !== 'percent' &&
                          pos.commissionCurrency &&
                          pos.commissionCurrency.toUpperCase() !== pos.currency.toUpperCase() &&
                          (pos.commissionInput ?? 0) > 0
                        ) ? (
                        <div className="text-[10px] text-slate-500">Sin costes rec.</div>
                      ) : null}
                    </td>

                    <td className="py-3 px-2 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                      <div>{formatPrice(ev.nativeInvested, pos.currency, 2)}</div>
                      {ev.totalUpfrontCosts > 0 && (
                        <div className="text-[10px] text-slate-500">
                          Bruto: {formatPrice(ev.grossInvested, pos.currency, 2)}
                        </div>
                      )}
                    </td>

                    <td className="py-3 px-2 text-right font-mono font-semibold text-slate-50 tabular-nums whitespace-nowrap">
                      <div>{formatPrice(ev.nativeCurrentOrSaleValue, pos.currency, 2)}</div>
                      {ev.isBondPercentQuoted && (
                        <div
                          className="text-[10px] font-normal leading-tight text-slate-400 mt-0.5"
                          title={`Principal por variación del bono + cupón prorrateado (${ev.daysHeld} días al ${formatNumber(ev.couponPct, 2)}% anual)`}
                        >
                          <div>Princ: {formatPrice(ev.principalMarketValueNative, pos.currency, 2)}</div>
                          <div className="text-emerald-300">
                            Cupón: +{formatPrice(ev.accruedCouponNative, pos.currency, 2)}
                          </div>
                        </div>
                      )}
                    </td>

                    <td
                      data-testid={`position-weight-${pos.id}`}
                      className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap"
                    >
                      {ev.weightPct !== null ? (
                        <div className="inline-flex flex-col items-end gap-1">
                          <span className="font-semibold text-blue-300">
                            {formatNumber(ev.weightPct, 1)}%
                          </span>
                          <div className="w-11 h-1 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-blue-500 rounded-full"
                              style={{
                                width: `${Math.min(100, Math.max(2, ev.weightPct))}%`,
                              }}
                            />
                          </div>
                        </div>
                      ) : (
                        <span
                          className="text-slate-500"
                          title={
                            isSold
                              ? 'Posición vendida (no computa en vigentes)'
                              : 'Excluida del total'
                          }
                        >
                          —
                        </span>
                      )}
                    </td>

                    <td className="py-3 px-2 text-right font-mono tabular-nums whitespace-nowrap">
                      <div
                        className={`font-bold ${
                          isPnLPositive ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {ev.nativePnL > 0 ? '+' : ''}
                        {formatPrice(ev.nativePnL, pos.currency, 2)}
                      </div>
                      <div
                        className={`text-[11px] ${
                          isPnLPositive ? 'text-emerald-400/90' : 'text-rose-400/90'
                        }`}
                      >
                        {formatPercent(ev.pnlPct, true)}
                      </div>
                    </td>

                    <td className="py-3 px-2 text-right whitespace-nowrap">
                      {!isSold ? (
                        <button
                          type="button"
                          onClick={() => onOpenSellModal(ev)}
                          data-testid={`sell-position-${pos.id}`}
                          className="px-2.5 py-1 text-[11px] font-semibold text-amber-200 bg-amber-500/15 hover:bg-amber-500/25 border border-amber-500/40 rounded transition-colors cursor-pointer"
                        >
                          Vender (Histórico)
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => onDeleteFromHistory(pos.id)}
                          data-testid={`delete-history-${pos.id}`}
                          title="Eliminar del histórico y excluir de totales"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" aria-hidden="true" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
