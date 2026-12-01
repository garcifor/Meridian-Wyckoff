import React from 'react';
import { AlertTriangle, Cloud, CloudOff, Loader2, Plus } from 'lucide-react';
import type { DriveSyncState } from '../features/portfolio/sync/driveSyncEngine';

export type WorkspaceSection =
  | 'terminal'
  | 'wyckoff'
  | 'operativa'
  | 'macro-cava'
  | 'favoritos'
  | 'alertas'
  | 'mercados'
  | 'descarga'
  | 'carteras';

interface TopBarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenAddFavorite: () => void;
  triggeredAlertsCount: number;
  favoritesCount: number;
  driveSyncState?: DriveSyncState;
  driveConnected?: boolean;
  onClickDriveStatus?: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeSection,
  onSelectSection,
  onOpenAddFavorite,
  triggeredAlertsCount,
  favoritesCount,
  driveSyncState = 'disconnected',
  driveConnected = false,
  onClickDriveStatus,
}) => {
  const navItems: Array<{ id: WorkspaceSection; label: string; mobileLabel: string }> = [
    { id: 'terminal', label: 'Terminal', mobileLabel: 'Terminal' },
    { id: 'wyckoff', label: 'Wyckoff Studio', mobileLabel: 'Wyckoff' },
    { id: 'operativa', label: 'Operativa', mobileLabel: 'Operar' },
    { id: 'macro-cava', label: 'Macro Cava', mobileLabel: 'Macro' },
    { id: 'favoritos', label: `Favoritos (${favoritesCount})`, mobileLabel: 'Favoritos' },
    {
      id: 'alertas',
      label: triggeredAlertsCount > 0 ? `Alertas (${triggeredAlertsCount})` : 'Alertas',
      mobileLabel: triggeredAlertsCount > 0 ? `Alertas (${triggeredAlertsCount})` : 'Alertas',
    },
    { id: 'mercados', label: 'Mercados', mobileLabel: 'Mercados' },
    { id: 'descarga', label: 'Descarga', mobileLabel: 'Descarga' },
    { id: 'carteras', label: 'Carteras de Inversión', mobileLabel: 'Carteras' },
  ];

  return (
    <header className="h-14 border-b border-slate-800 bg-[#0B101B] px-3 sm:px-4 lg:px-6 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectSection('terminal')}
        className="text-base sm:text-lg font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-blue-400 transition-colors cursor-pointer"
      >
        Meridian <span className="text-fuchsia-400">Wyckoff</span>
      </button>

      {/* Zone 2: 4 concise single-line text navigation links */}
      <nav aria-label="Navegación principal" className="flex items-center gap-3 sm:gap-5 lg:gap-7">
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectSection(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`py-4 text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                isActive
                  ? 'text-slate-50 border-blue-500'
                  : 'text-slate-400 border-transparent hover:text-slate-200'
              }`}
            >
              <span className="hidden sm:inline">{item.label}</span>
              <span className="sm:hidden">{item.mobileLabel}</span>
            </button>
          );
        })}
      </nav>

      {/* Zone 3: Drive sync indicator + 1 primary CTA */}
      <div className="flex items-center gap-2 shrink-0">
        {onClickDriveStatus && (
          <button
            type="button"
            onClick={onClickDriveStatus}
            data-testid="topbar-drive-sync-btn"
            title={
              driveConnected
                ? 'Sincronización con Google Drive (clic para ajustes)'
                : 'Conectar Google Drive para sincronizar carteras entre ordenadores'
            }
            className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border text-[11px] font-mono transition-colors cursor-pointer ${
              driveSyncState === 'conflict' || driveSyncState === 'error'
                ? 'bg-amber-500/10 border-amber-500/40 text-amber-300 hover:bg-amber-500/20'
                : driveSyncState === 'syncing' ||
                  driveSyncState === 'saving' ||
                  driveSyncState === 'connecting' ||
                  driveSyncState === 'pending'
                ? 'bg-blue-500/10 border-blue-500/40 text-blue-300 hover:bg-blue-500/20'
                : driveConnected
                ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/20'
                : 'bg-[#111827] border-slate-700 text-slate-400 hover:text-slate-200 hover:border-slate-600'
            }`}
          >
            {driveSyncState === 'syncing' ||
            driveSyncState === 'saving' ||
            driveSyncState === 'connecting' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            ) : driveSyncState === 'conflict' || driveSyncState === 'error' ? (
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
            ) : driveConnected ? (
              <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>
              {driveSyncState === 'saving'
                ? 'Guardando...'
                : driveSyncState === 'syncing' || driveSyncState === 'connecting'
                ? 'Sincronizando...'
                : driveSyncState === 'conflict'
                ? 'Conflicto Drive'
                : driveSyncState === 'pending'
                ? 'Pendiente Drive'
                : driveConnected
                ? 'Drive ✓'
                : 'Drive'}
            </span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenAddFavorite}
          aria-label="Añadir Favorito"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span className="hidden sm:inline">Añadir Favorito</span>
        </button>
      </div>
    </header>
  );
};
