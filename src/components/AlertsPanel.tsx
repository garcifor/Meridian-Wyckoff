import React from 'react';
import { BellPlus, Pause, Play, RotateCcw, Star, Trash2 } from 'lucide-react';
import type { PriceAlert } from '../types/market';
import { ALERT_CONDITION_LABELS, conditionRequiresThreshold } from '../utils/alertsEngine';
import { formatNumber } from '../utils/formatters';

interface AlertsPanelProps {
  alerts: PriceAlert[];
  title: string;
  subtitle: string;
  preferredTickers?: Set<string>;
  onCreateClick?: () => void;
  onTogglePause: (id: string) => void;
  onReactivate: (id: string) => void;
  onDelete: (id: string) => void;
  onSelectAsset?: (ticker: string) => void;
}

export const AlertsPanel: React.FC<AlertsPanelProps> = ({
  alerts,
  title,
  subtitle,
  preferredTickers,
  onCreateClick,
  onTogglePause,
  onReactivate,
  onDelete,
  onSelectAsset,
}) => {
  return (
    <div className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
      <div className="px-4 py-3 border-b border-slate-800 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-sm font-display font-semibold text-slate-100">{title}</h2>
          <p className="text-xs text-slate-400">{subtitle}</p>
        </div>
        {onCreateClick && (
          <button
            type="button"
            onClick={onCreateClick}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
          >
            <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nueva Alerta</span>
          </button>
        )}
      </div>

      {alerts.length === 0 ? (
        <div className="p-8 text-center space-y-2.5">
          <p className="text-sm text-slate-300 font-medium">No hay alertas configuradas</p>
          <p className="text-xs text-slate-400 max-w-md mx-auto">
            Configura avisos personalizados por nivel de precio, variación porcentual, RSI(14), cruce de medias o múltiplo PER.
          </p>
          {onCreateClick && (
            <button
              type="button"
              onClick={onCreateClick}
              className="mt-2 inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
            >
              Crear primera alerta
            </button>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0D1320]">
                <th className="py-2.5 px-4">Activo / ISIN</th>
                <th className="py-2.5 px-4">Condición</th>
                <th className="py-2.5 px-4 text-right">Umbral</th>
                <th className="py-2.5 px-4">Nota</th>
                <th className="py-2.5 px-4">Estado</th>
                <th className="py-2.5 px-4 text-right">Acciones</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800/70 text-xs">
              {alerts.map((alert) => {
                const statusText =
                  alert.status === 'triggered'
                    ? 'Disparada'
                    : alert.status === 'active'
                    ? 'Activa'
                    : 'Pausada';
                const statusClass =
                  alert.status === 'triggered'
                    ? 'text-amber-400 font-semibold'
                    : alert.status === 'active'
                    ? 'text-emerald-400 font-medium'
                    : 'text-slate-400';

                return (
                  <tr key={alert.id} className="hover:bg-slate-800/30 transition-colors">
                    <td className="py-2.5 px-4">
                      {(() => {
                        const isPref = preferredTickers?.has(alert.assetTicker.toUpperCase());
                        const tickerBlock = (
                          <>
                            <span className="font-mono font-semibold text-slate-100 inline-flex items-center gap-1.5">
                              {isPref && (
                                <Star
                                  className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0"
                                  aria-label="Preferente"
                                />
                              )}
                              <span>{alert.assetTicker}</span>
                            </span>
                            <span className="font-mono text-[11px] text-slate-500 tabular-nums block">
                              {alert.assetIsin}
                            </span>
                          </>
                        );
                        return onSelectAsset ? (
                          <button
                            type="button"
                            onClick={() => onSelectAsset(alert.assetTicker)}
                            className="text-left hover:text-blue-400 transition-colors cursor-pointer"
                          >
                            {tickerBlock}
                          </button>
                        ) : (
                          <div>{tickerBlock}</div>
                        );
                      })()}
                    </td>
                    <td className="py-2.5 px-4 text-slate-200">
                      {ALERT_CONDITION_LABELS[alert.condition]}
                      <span className="block text-[11px] text-slate-500">
                        {alert.frequency === 'once' ? 'Una vez' : 'Recurrente'}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-100 tabular-nums">
                      {conditionRequiresThreshold(alert.condition)
                        ? formatNumber(alert.threshold, 2)
                        : 'Cruce'}
                    </td>
                    <td className="py-2.5 px-4 text-slate-300 max-w-xs">
                      <p className="truncate">{alert.note}</p>
                      {alert.triggeredMessage && (
                        <p className="text-[11px] text-amber-300 mt-0.5 truncate">
                          {alert.triggeredMessage}
                        </p>
                      )}
                    </td>
                    <td className={`py-2.5 px-4 whitespace-nowrap ${statusClass}`}>
                      {statusText}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        {alert.status === 'triggered' ? (
                          <button
                            type="button"
                            onClick={() => onReactivate(alert.id)}
                            aria-label={`Reactivar alerta de ${alert.assetTicker}`}
                            title="Reactivar alerta"
                            className="p-1.5 text-amber-400 hover:text-amber-300 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => onTogglePause(alert.id)}
                            aria-label={
                              alert.status === 'active'
                                ? `Pausar alerta de ${alert.assetTicker}`
                                : `Reanudar alerta de ${alert.assetTicker}`
                            }
                            title={alert.status === 'active' ? 'Pausar' : 'Reanudar'}
                            className="p-1.5 text-slate-400 hover:text-slate-100 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            {alert.status === 'active' ? (
                              <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              <Play className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDelete(alert.id)}
                          aria-label={`Eliminar alerta de ${alert.assetTicker}`}
                          title="Eliminar alerta"
                          className="p-1.5 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
