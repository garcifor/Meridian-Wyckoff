import React from 'react';
import { AlertTriangle, Cloud, Copy, HardDrive } from 'lucide-react';
import type { DriveSyncConflict } from '../sync/driveSyncEngine';

interface DriveConflictModalProps {
  conflicts: DriveSyncConflict[];
  onResolve: (profileId: string, choice: 'local' | 'remote' | 'both') => void;
}

function formatDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export const DriveConflictModal: React.FC<DriveConflictModalProps> = ({
  conflicts,
  onResolve,
}) => {
  if (conflicts.length === 0) return null;
  const current = conflicts[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Resolver conflicto de sincronización con Google Drive"
      data-testid="drive-conflict-modal"
      className="fixed inset-0 z-[70] bg-black/80 flex items-center justify-center p-4"
    >
      <div className="bg-[#111827] border border-amber-500/50 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-2xl">
        <div className="flex items-start gap-3 border-b border-slate-800 pb-3">
          <div className="w-9 h-9 rounded-full bg-amber-500/15 border border-amber-500/35 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-400" aria-hidden="true" />
          </div>
          <div className="space-y-0.5">
            <h2 className="text-sm font-display font-bold text-slate-100">
              Conflicto detectado en «{current.profileName}»
              {conflicts.length > 1 ? ` (1 de ${conflicts.length})` : ''}
            </h2>
            <p className="text-xs text-slate-400">
              Esta cartera se modificó tanto en este PC como en Google Drive desde la última sincronización. Elige qué versión quieres conservar:
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="bg-[#0B101B] border border-sky-500/35 rounded-lg p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-sky-300 font-semibold">
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Versión de este PC</span>
            </div>
            <p className="font-mono text-[11px] text-slate-300">
              Posiciones: {current.localProfile.positions.length}
            </p>
            <p className="font-mono text-[11px] text-slate-400">
              Actualizado: {formatDateTime(current.localUpdatedAt)}
            </p>
          </div>

          <div className="bg-[#0B101B] border border-emerald-500/35 rounded-lg p-3 space-y-1.5">
            <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Versión de Google Drive</span>
            </div>
            <p className="font-mono text-[11px] text-slate-300">
              Posiciones: {current.remoteProfile.positions.length}
            </p>
            <p className="font-mono text-[11px] text-slate-400">
              Actualizado: {formatDateTime(current.remoteUpdatedAt)}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={() => onResolve(current.profileId, 'both')}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 border border-slate-700 rounded-md cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Conservar ambas (copia)</span>
          </button>
          <button
            type="button"
            onClick={() => onResolve(current.profileId, 'local')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-sky-600 hover:bg-sky-500 rounded-md cursor-pointer"
          >
            Usar versión de este PC
          </button>
          <button
            type="button"
            onClick={() => onResolve(current.profileId, 'remote')}
            className="px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md cursor-pointer"
          >
            Usar versión de Drive
          </button>
        </div>
      </div>
    </div>
  );
};
