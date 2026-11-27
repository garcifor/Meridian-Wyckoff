import React, { useState } from 'react';
import { X } from 'lucide-react';
import type { AlertConditionType, AlertFrequency, AssetProfile, PriceAlert } from '../types/market';
import {
  ALERT_CONDITION_LABELS,
  conditionRequiresThreshold,
  validateAlertInput,
} from '../utils/alertsEngine';
import { formatAssetPrice } from '../utils/formatters';

interface AlertModalProps {
  asset: AssetProfile;
  onClose: () => void;
  onCreateAlert: (alert: Omit<PriceAlert, 'id' | 'createdAt' | 'status'>) => void;
}

export const AlertModal: React.FC<AlertModalProps> = ({
  asset,
  onClose,
  onCreateAlert,
}) => {
  const [condition, setCondition] = useState<AlertConditionType>('price_above');
  const [threshold, setThreshold] = useState<string>(() =>
    String(Number((asset.price * 1.03).toFixed(2)))
  );
  const [frequency, setFrequency] = useState<AlertFrequency>('once');
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  const needsThreshold = conditionRequiresThreshold(condition);

  const handleConditionChange = (next: AlertConditionType) => {
    setCondition(next);
    setError(null);
    if (next === 'price_above') setThreshold(String(Number((asset.price * 1.03).toFixed(2))));
    else if (next === 'price_below') setThreshold(String(Number((asset.price * 0.97).toFixed(2))));
    else if (next === 'change_pct_above') setThreshold('2.5');
    else if (next === 'change_pct_below') setThreshold('-2.5');
    else if (next === 'rsi_above') setThreshold('70');
    else if (next === 'rsi_below') setThreshold('30');
    else if (next === 'pe_below') {
      setThreshold(String(asset.fundamentals.peRatio ? Math.max(5, Math.floor(asset.fundamentals.peRatio - 2)) : 15));
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const numericThreshold = needsThreshold ? Number(threshold) : 0;
    const validation = validateAlertInput({
      ticker: asset.ticker,
      condition,
      threshold: numericThreshold,
    });
    if (!validation.valid) {
      setError(validation.error || 'Parámetros de alerta inválidos.');
      return;
    }

    onCreateAlert({
      assetTicker: asset.ticker,
      assetIsin: asset.isin,
      assetName: asset.name,
      currency: asset.currency,
      condition,
      threshold: numericThreshold,
      frequency,
      note: note.trim() || ALERT_CONDITION_LABELS[condition],
    });
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="alert-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
    >
      <div className="w-full max-w-lg bg-[#111827] border border-slate-700 rounded-lg overflow-hidden shadow-xl">
        <div className="px-5 py-3.5 border-b border-slate-800 flex items-center justify-between">
          <div>
            <h2 id="alert-modal-title" className="text-base font-display font-semibold text-slate-50">
              Nueva Alerta Personalizada
            </h2>
            <p className="text-xs text-slate-400 font-mono tabular-nums mt-0.5">
              {asset.ticker} · {asset.isin} · Actual: {formatAssetPrice(asset.price, asset)}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana de nueva alerta"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-md transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label htmlFor="alert-condition" className="block text-xs font-medium text-slate-300">
              Condición de disparo (Técnica, Precio o Fundamental)
            </label>
            <select
              id="alert-condition"
              value={condition}
              onChange={(e) => handleConditionChange(e.target.value as AlertConditionType)}
              className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none"
            >
              {(Object.keys(ALERT_CONDITION_LABELS) as AlertConditionType[]).map((key) => (
                <option key={key} value={key}>
                  {ALERT_CONDITION_LABELS[key]}
                </option>
              ))}
            </select>
          </div>

          {needsThreshold && (
            <div className="space-y-1.5">
              <label htmlFor="alert-threshold" className="block text-xs font-medium text-slate-300">
                Valor Umbral{' '}
                {condition.startsWith('price')
                  ? `(${asset.currency})`
                  : condition.startsWith('change_pct')
                  ? '(%)'
                  : condition.startsWith('rsi')
                  ? '(0–100)'
                  : '(Ratio x)'}
              </label>
              <input
                id="alert-threshold"
                type="number"
                step="any"
                value={threshold}
                onChange={(e) => {
                  setThreshold(e.target.value);
                  setError(null);
                }}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs font-mono text-slate-100 tabular-nums focus:outline-none"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-300">Frecuencia</span>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setFrequency('once')}
                className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  frequency === 'once'
                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Una sola vez
              </button>
              <button
                type="button"
                onClick={() => setFrequency('recurring')}
                className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  frequency === 'recurring'
                    ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                Recurrente
              </button>
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="alert-note" className="block text-xs font-medium text-slate-300">
              Etiqueta o Estrategia de la Alerta
            </label>
            <input
              id="alert-note"
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Ej. Entrada en soporte semanal o toma parcial de beneficios"
              className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          {error && (
            <p role="alert" className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {error}
            </p>
          )}

          <div className="pt-2 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-medium text-slate-300 hover:text-slate-100 border border-slate-700 rounded-md transition-colors cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
            >
              Guardar Alerta
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
