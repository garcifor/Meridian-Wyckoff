import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Cloud,
  CloudOff,
  FolderCog,
  HardDrive,
  Loader2,
  LogOut,
  MonitorOff,
  RefreshCw,
  UploadCloud,
  X,
} from 'lucide-react';
import { GoogleSignInButton } from '../../../components/PortfolioStorageComponents';
import type { DriveRootFolderConfig } from '../../../utils/portfolioStorage';
import { DEFAULT_DRIVE_ROOT_FOLDER_NAME } from '../../../utils/portfolioStorage';
import type { DriveSyncState } from '../sync/driveSyncEngine';

interface PortfolioStorageStatusBarProps {
  deviceLabel: string;
  storageSummary: {
    driveAccessible: number;
    localThisDevice: number;
    unavailable: number;
    needsAction: number;
  };
  localOnlyCount: number;
  isCheckingAccess: boolean;
  isDriveConnected: boolean;
  driveUserEmail: string | null;
  isSigningInDrive: boolean;
  driveAuthError: string | null;
  storageFeedback: string | null;
  syncState: DriveSyncState;
  lastSyncedAt: string | null;
  rootFolder: DriveRootFolderConfig | null;
  conflictsCount: number;
  onSyncNow: () => void;
  onSignInDrive: () => void;
  onSignOutDrive: () => void;
  onOpenDriveSettings: () => void;
  onArchiveLocalToDrive: () => void;
  onDismissNotice: () => void;
}

export const PortfolioStorageStatusBar: React.FC<PortfolioStorageStatusBarProps> = ({
  deviceLabel,
  storageSummary,
  localOnlyCount,
  isCheckingAccess,
  isDriveConnected,
  driveUserEmail,
  isSigningInDrive,
  driveAuthError,
  storageFeedback,
  syncState,
  lastSyncedAt,
  rootFolder,
  conflictsCount,
  onSyncNow,
  onSignInDrive,
  onSignOutDrive,
  onOpenDriveSettings,
  onArchiveLocalToDrive,
  onDismissNotice,
}) => {
  const lastSyncStr = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
      })
    : null;

  const isBusy = syncState === 'syncing' || syncState === 'saving' || syncState === 'connecting';

  return (
    <>
      <section
        aria-label="Estado de carpetas y sincronización Google Drive"
        data-testid="portfolio-storage-bar"
        className="bg-[#0D1320] border border-slate-800 rounded-lg px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
      >
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
          <span className="inline-flex items-center gap-1.5 text-slate-300 font-medium">
            <HardDrive className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
            <span>{deviceLabel}</span>
          </span>

          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono">
            <span
              className="inline-flex items-center gap-1 text-emerald-300"
              title="Carteras archivadas en Google Drive"
            >
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
              Drive: {storageSummary.driveAccessible}
            </span>
            <span
              className="inline-flex items-center gap-1 text-sky-300"
              title="Carteras locales en este PC"
            >
              <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
              Local: {storageSummary.localThisDevice}
            </span>
            {isDriveConnected && (
              <span
                className="text-slate-400"
                title={rootFolder?.path || `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`}
              >
                Matriz: <span className="text-emerald-300">{rootFolder?.name || DEFAULT_DRIVE_ROOT_FOLDER_NAME}</span>
              </span>
            )}
            {conflictsCount > 0 && (
              <span className="inline-flex items-center gap-1 text-amber-300 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                {conflictsCount} conflicto(s)
              </span>
            )}
            {storageSummary.unavailable > 0 && (
              <span className="inline-flex items-center gap-1 text-rose-300">
                <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
                No disponibles: {storageSummary.unavailable}
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDriveConnected ? (
            <>
              <span
                data-testid="google-drive-sync-badge"
                className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono ${
                  syncState === 'conflict' || syncState === 'error'
                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-300'
                    : isBusy || syncState === 'pending'
                    ? 'bg-blue-500/10 border-blue-500/35 text-blue-300'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                }`}
                title={driveUserEmail ?? 'Google Drive'}
              >
                {isBusy ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                ) : syncState === 'conflict' || syncState === 'error' ? (
                  <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {syncState === 'saving'
                    ? 'Guardando en Drive...'
                    : syncState === 'syncing'
                    ? 'Sincronizando...'
                    : syncState === 'pending'
                    ? 'Cambios en cola...'
                    : syncState === 'conflict'
                    ? 'Conflicto pendiente'
                    : syncState === 'error'
                    ? 'Error de Drive'
                    : lastSyncStr
                    ? `Sincronizado ${lastSyncStr}`
                    : 'Drive conectado'}
                </span>
              </span>

              {localOnlyCount > 0 && (
                <button
                  type="button"
                  onClick={onArchiveLocalToDrive}
                  data-testid="quick-archive-local-btn"
                  title="Crear subcarpeta en Drive para tus carteras locales actuales"
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-blue-200 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 rounded-md cursor-pointer"
                >
                  <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Archivar locales ({localOnlyCount})</span>
                </button>
              )}

              <button
                type="button"
                onClick={onSyncNow}
                disabled={isBusy || isCheckingAccess}
                data-testid="sync-now-drive-btn"
                title="Comprobar y sincronizar ahora con Google Drive"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md cursor-pointer disabled:opacity-60"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isBusy || isCheckingAccess ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>Sincronizar</span>
              </button>

              <button
                type="button"
                onClick={onOpenDriveSettings}
                data-testid="open-drive-settings-btn"
                title="Cambiar carpeta matriz y opciones de sincronización de Drive"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md cursor-pointer"
              >
                <FolderCog className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>Ajustes Drive</span>
              </button>

              <button
                type="button"
                onClick={onSignOutDrive}
                aria-label="Desconectar Google Drive"
                title={`Cerrar sesión de Google Drive (${driveUserEmail ?? ''})`}
                className="p-1.5 text-slate-400 hover:text-rose-300 bg-[#111827] border border-slate-700 rounded-md cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              {syncState === 'pending' && (
                <span className="inline-flex items-center gap-1 text-[11px] font-mono text-amber-300">
                  <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Cambios locales pendientes de Drive</span>
                </span>
              )}
              <button
                type="button"
                onClick={onOpenDriveSettings}
                data-testid="open-drive-settings-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-medium text-slate-300 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md cursor-pointer"
              >
                <FolderCog className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Ajustes Drive</span>
              </button>
              <GoogleSignInButton
                onClick={onSignInDrive}
                loading={isSigningInDrive}
                label="Sign in with Google"
                compact
              />
            </div>
          )}
        </div>
      </section>

      {(driveAuthError || storageFeedback) && (
        <div
          className={`flex items-center justify-between gap-3 rounded-md px-3.5 py-2 text-xs border ${
            driveAuthError
              ? 'bg-rose-500/10 border-rose-500/35 text-rose-300'
              : 'bg-blue-500/10 border-blue-500/35 text-blue-200'
          }`}
        >
          <span>{driveAuthError ?? storageFeedback}</span>
          <button
            type="button"
            onClick={onDismissNotice}
            aria-label="Cerrar aviso de almacenamiento"
            className="text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      )}
    </>
  );
};
