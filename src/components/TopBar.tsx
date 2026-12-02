import React from 'react';
import {
  AlertTriangle,
  Cloud,
  CloudOff,
  ExternalLink,
  Loader2,
  Minimize2,
  Plus,
} from 'lucide-react';
import type { DriveSyncState } from '../features/portfolio/sync/driveSyncEngine';
import type { DetachableTabAccent } from './DetachableTabSystem';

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

export interface WorkspaceTabDefinition {
  id: WorkspaceSection;
  label: string;
  mobileLabel: string;
  accent: DetachableTabAccent;
  scrollable: boolean;
  keepMounted?: boolean;
  defaultWidth?: number;
  defaultHeight?: number;
}

/**
 * Single source of truth for workspace tabs.
 * Any future tab added here automatically gets the detach icon in TopBar
 * and full floating-window support via DetachableTabHost.
 */
export const WORKSPACE_TAB_DEFINITIONS: readonly WorkspaceTabDefinition[] = [
  {
    id: 'terminal',
    label: 'Terminal',
    mobileLabel: 'Terminal',
    accent: 'blue',
    scrollable: true,
    keepMounted: true,
    defaultWidth: 1440,
    defaultHeight: 900,
  },
  {
    id: 'wyckoff',
    label: 'Wyckoff Studio',
    mobileLabel: 'Wyckoff',
    accent: 'fuchsia',
    scrollable: false,
    keepMounted: true,
    defaultWidth: 1480,
    defaultHeight: 920,
  },
  {
    id: 'operativa',
    label: 'Operativa',
    mobileLabel: 'Operar',
    accent: 'emerald',
    scrollable: false,
    keepMounted: true,
    defaultWidth: 1440,
    defaultHeight: 900,
  },
  {
    id: 'macro-cava',
    label: 'Macro Cava',
    mobileLabel: 'Macro',
    accent: 'amber',
    scrollable: true,
    keepMounted: true,
    defaultWidth: 1380,
    defaultHeight: 880,
  },
  {
    id: 'favoritos',
    label: 'Favoritos',
    mobileLabel: 'Favoritos',
    accent: 'blue',
    scrollable: true,
    defaultWidth: 1280,
    defaultHeight: 840,
  },
  {
    id: 'alertas',
    label: 'Alertas',
    mobileLabel: 'Alertas',
    accent: 'amber',
    scrollable: true,
    defaultWidth: 1240,
    defaultHeight: 820,
  },
  {
    id: 'mercados',
    label: 'Mercados',
    mobileLabel: 'Mercados',
    accent: 'cyan',
    scrollable: true,
    defaultWidth: 1380,
    defaultHeight: 880,
  },
  {
    id: 'descarga',
    label: 'Descarga',
    mobileLabel: 'Descarga',
    accent: 'blue',
    scrollable: true,
    defaultWidth: 1280,
    defaultHeight: 840,
  },
  {
    id: 'carteras',
    label: 'Carteras de Inversión',
    mobileLabel: 'Carteras',
    accent: 'emerald',
    scrollable: true,
    defaultWidth: 1420,
    defaultHeight: 900,
  },
] as const;

export function getWorkspaceTabDefinition(id: WorkspaceSection): WorkspaceTabDefinition {
  return (
    WORKSPACE_TAB_DEFINITIONS.find((tab) => tab.id === id) ?? WORKSPACE_TAB_DEFINITIONS[0]
  );
}

interface TopBarProps {
  activeSection: WorkspaceSection;
  onSelectSection: (section: WorkspaceSection) => void;
  onOpenAddFavorite: () => void;
  triggeredAlertsCount: number;
  favoritesCount: number;
  driveSyncState?: DriveSyncState;
  driveConnected?: boolean;
  onClickDriveStatus?: () => void;
  detachedTabs?: ReadonlySet<WorkspaceSection>;
  onToggleDetachTab?: (section: WorkspaceSection) => void;
  onFocusDetachedTab?: (section: WorkspaceSection) => void;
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
  detachedTabs,
  onToggleDetachTab,
  onFocusDetachedTab,
}) => {
  const navItems = WORKSPACE_TAB_DEFINITIONS.map((tab) => {
    let label = tab.label;
    let mobileLabel = tab.mobileLabel;
    if (tab.id === 'favoritos') {
      label = `Favoritos (${favoritesCount})`;
    } else if (tab.id === 'alertas' && triggeredAlertsCount > 0) {
      label = `Alertas (${triggeredAlertsCount})`;
      mobileLabel = `Alertas (${triggeredAlertsCount})`;
    }
    return {
      ...tab,
      displayLabel: label,
      displayMobileLabel: mobileLabel,
    };
  });

  return (
    <header className="h-14 border-b border-slate-800 bg-[#0B101B] px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2 sm:gap-4 lg:gap-6 shrink-0">
      {/* Zone 1: Single text element wordmark */}
      <button
        type="button"
        onClick={() => onSelectSection('terminal')}
        className="text-base sm:text-lg font-display font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 hover:text-blue-400 transition-colors cursor-pointer"
      >
        Meridian <span className="text-fuchsia-400">Wyckoff</span>
      </button>

      {/* Zone 2: Navigation tabs with inline detach/reattach icon */}
      <nav
        aria-label="Navegación principal"
        className="flex items-center gap-1.5 sm:gap-2.5 lg:gap-3.5 overflow-x-auto min-w-0 flex-1 justify-start xl:justify-center"
      >
        {navItems.map((item) => {
          const isActive = activeSection === item.id;
          const isDetached = Boolean(detachedTabs?.has(item.id));
          return (
            <div
              key={item.id}
              className={`group inline-flex items-center gap-0.5 shrink-0 border-b-2 transition-colors ${
                isActive
                  ? 'border-blue-500'
                  : isDetached
                  ? 'border-amber-500/60'
                  : 'border-transparent'
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  onSelectSection(item.id);
                  if (isDetached) {
                    onFocusDetachedTab?.(item.id);
                  }
                }}
                aria-current={isActive ? 'page' : undefined}
                className={`py-4 pl-0.5 text-xs sm:text-[13px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                  isActive
                    ? 'text-slate-50'
                    : isDetached
                    ? 'text-amber-200 hover:text-amber-100'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span className="hidden sm:inline">{item.displayLabel}</span>
                <span className="sm:hidden">{item.displayMobileLabel}</span>
              </button>

              {onToggleDetachTab && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onToggleDetachTab(item.id);
                  }}
                  aria-label={
                    isDetached
                      ? `Reacoplar pestaña ${item.label}`
                      : `Desacoplar pestaña ${item.label} en ventana independiente`
                  }
                  title={
                    isDetached
                      ? `Reacoplar ${item.label} en la ventana principal`
                      : `Desacoplar ${item.label} para moverla a otra pantalla`
                  }
                  className={`p-1 rounded transition-all cursor-pointer shrink-0 ${
                    isDetached
                      ? 'text-amber-300 bg-amber-500/15 border border-amber-500/40 hover:bg-amber-500/25'
                      : 'text-slate-500 opacity-65 group-hover:opacity-100 hover:text-sky-300 hover:bg-sky-500/15'
                  }`}
                >
                  {isDetached ? (
                    <Minimize2 className="w-3 h-3" aria-hidden="true" />
                  ) : (
                    <ExternalLink className="w-3 h-3" aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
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
