import React from 'react';
import { BellRing, X } from 'lucide-react';
import type { PriceAlert } from '../../../types/market';

interface TriggeredAlertsBannerProps {
  alerts: PriceAlert[];
  onViewAlerts: () => void;
  onDismiss: () => void;
}

export const TriggeredAlertsBanner: React.FC<TriggeredAlertsBannerProps> = ({
  alerts,
  onViewAlerts,
  onDismiss,
}) => {
  if (alerts.length === 0) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="bg-amber-500/10 border-b border-amber-500/30 px-4 lg:px-6 py-2 flex items-center justify-between gap-4"
    >
      <div className="flex items-center gap-2.5 min-w-0 text-xs text-amber-200">
        <BellRing className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
        <span className="font-semibold shrink-0">Alerta disparada:</span>
        <span className="truncate">
          {alerts[0].triggeredMessage || alerts[0].note}
        </span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onViewAlerts}
          className="text-xs font-medium text-amber-300 hover:text-amber-200 underline cursor-pointer"
        >
          Ver alertas
        </button>
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso de alerta"
          className="p-1 text-amber-300 hover:text-amber-100 cursor-pointer"
        >
          <X className="w-3.5 h-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
};
