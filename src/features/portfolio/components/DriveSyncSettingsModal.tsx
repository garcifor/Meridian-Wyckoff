import React, { useEffect, useState } from 'react';
import {
  Check,
  ChevronRight,
  Cloud,
  Folder,
  FolderPlus,
  HardDrive,
  Loader2,
  RotateCcw,
  Settings,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  fetchDesktopDriveFolders,
  type DesktopDriveFolderItem,
  type DesktopDriveMount,
} from '../../../utils/desktopDriveSyncClient';
import {
  createDriveFolder,
  listDriveFolders,
  type DriveFolderItem,
} from '../../../utils/googleDriveService';
import {
  DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  sanitizeFolderSegment,
  type DriveRootFolderConfig,
  type DriveSyncPreferences,
} from '../../../utils/portfolioStorage';
import { GoogleSignInButton } from '../../../components/PortfolioStorageComponents';
import type { DriveConnectionMode } from '../hooks/usePortfolioStorageSync';

interface DriveSyncSettingsModalProps {
  isOpen: boolean;
  driveMode: DriveConnectionMode;
  desktopMounts: DesktopDriveMount[];
  isDriveConnected: boolean;
  driveUserEmail: string | null;
  isSigningInDrive: boolean;
  syncPrefs: DriveSyncPreferences;
  localOnlyCount: number;
  onSignInDrive: () => Promise<boolean>;
  onChangeRootFolder: (root: DriveRootFolderConfig | null) => void;
  onUpdatePrefs: (
    patch: Partial<Pick<DriveSyncPreferences, 'syncMasterPin' | 'syncFavorites' | 'syncAlerts'>>
  ) => void;
  onArchiveLocalToDrive: () => void;
  onClose: () => void;
}

export const DriveSyncSettingsModal: React.FC<DriveSyncSettingsModalProps> = ({
  isOpen,
  driveMode,
  desktopMounts,
  isDriveConnected,
  driveUserEmail,
  isSigningInDrive,
  syncPrefs,
  localOnlyCount,
  onSignInDrive,
  onChangeRootFolder,
  onUpdatePrefs,
  onArchiveLocalToDrive,
  onClose,
}) => {
  // OAuth web Drive explorer state
  const [breadcrumbs, setBreadcrumbs] = useState<Array<{ id: string; name: string }>>([
    { id: 'root', name: 'Mi Unidad' },
  ]);
  const [folders, setFolders] = useState<DriveFolderItem[]>([]);
  const [isLoadingFolders, setIsLoadingFolders] = useState(false);
  const [isBrowsing, setIsBrowsing] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [isCreatingFolder, setIsCreatingFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Desktop Drive explorer state
  const [desktopBrowseDir, setDesktopBrowseDir] = useState<string>('');
  const [desktopSubfolders, setDesktopSubfolders] = useState<DesktopDriveFolderItem[]>([]);
  const [desktopCustomInput, setDesktopCustomInput] = useState<string>('');

  const currentParent = breadcrumbs[breadcrumbs.length - 1];

  const loadOAuthFolders = async (parentId: string) => {
    if (!isDriveConnected || driveMode !== 'oauth') return;
    setIsLoadingFolders(true);
    setError(null);
    try {
      const list = await listDriveFolders(parentId);
      setFolders(list);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'No se pudieron cargar las carpetas de Google Drive.'
      );
      setFolders([]);
    } finally {
      setIsLoadingFolders(false);
    }
  };

  const loadDesktopFolders = async (dir: string) => {
    if (!dir) return;
    setIsLoadingFolders(true);
    setError(null);
    try {
      const res = await fetchDesktopDriveFolders(dir);
      setDesktopBrowseDir(res.dir);
      setDesktopSubfolders(res.folders);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'No se pudieron listar las carpetas.');
      setDesktopSubfolders([]);
    } finally {
      setIsLoadingFolders(false);
    }
  };

  useEffect(() => {
    if (!isOpen) {
      setIsBrowsing(false);
      setError(null);
      return;
    }
    if (!isBrowsing || !isDriveConnected) return;
    if (driveMode === 'desktop') {
      const initialBase =
        desktopBrowseDir ||
        desktopMounts[0]?.basePath ||
        syncPrefs.rootFolder?.path ||
        '';
      if (initialBase) {
        void loadDesktopFolders(initialBase);
      }
    } else if (driveMode === 'oauth') {
      void loadOAuthFolders(currentParent.id);
    }
  }, [isOpen, isBrowsing, isDriveConnected, driveMode, currentParent.id]);

  if (!isOpen) return null;

  const activeRootLabel =
    syncPrefs.rootFolder?.path ||
    `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME} (automática)`;

  const handleCreateOAuthRootFolder = async () => {
    const clean = sanitizeFolderSegment(newFolderName);
    if (!clean) {
      setError('Escribe un nombre para la nueva carpeta matriz.');
      return;
    }
    setIsCreatingFolder(true);
    setError(null);
    try {
      const created = await createDriveFolder(clean, currentParent.id);
      const path = `Google Drive / ${[...breadcrumbs.map((b) => b.name), created.name].join(' / ')}`;
      onChangeRootFolder({ id: created.id, name: created.name, path });
      setNewFolderName('');
      setIsBrowsing(false);
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'No se pudo crear la carpeta en Google Drive.'
      );
    } finally {
      setIsCreatingFolder(false);
    }
  };

  const handleCreateDesktopSubfolder = () => {
    const clean = sanitizeFolderSegment(desktopCustomInput);
    if (!clean || !desktopBrowseDir) {
      setError('Escribe un nombre válido para la carpeta matriz.');
      return;
    }
    const sep = desktopBrowseDir.endsWith('\\') || desktopBrowseDir.endsWith('/') ? '' : '\\';
    const fullPath = `${desktopBrowseDir}${sep}${clean}`;
    onChangeRootFolder({ id: fullPath, name: clean, path: fullPath });
    setDesktopCustomInput('');
    setIsBrowsing(false);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configuración de Google Drive y sincronización"
      data-testid="drive-sync-settings-modal"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-[#111827] border border-slate-700 rounded-xl w-full max-w-lg p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Settings className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-slate-100">
              Sincronización y Carpeta Matriz · Google Drive
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración de Drive"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Account & Connection */}
        <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Cloud
                className={`w-4 h-4 shrink-0 ${
                  isDriveConnected ? 'text-emerald-400' : 'text-slate-500'
                }`}
                aria-hidden="true"
              />
              <span className="font-semibold text-slate-100 truncate">
                {isDriveConnected
                  ? driveMode === 'desktop'
                    ? 'Google Drive para ordenador (automático)'
                    : `Conectado: ${driveUserEmail}`
                  : 'Google Drive desconectado'}
              </span>
            </div>
            {!isDriveConnected && (
              <GoogleSignInButton
                onClick={() => void onSignInDrive()}
                loading={isSigningInDrive}
                label="Conectar Google Drive"
                compact
              />
            )}
          </div>
          <p className="text-[11px] text-slate-400 leading-relaxed">
            {driveMode === 'desktop'
              ? 'Sincronización instantánea directa con tu unidad de Google Drive en Windows (sin inicios de sesión ni bloqueos). Google Drive para ordenador sube los cambios en segundo plano a todos tus PCs.'
              : 'Cada cartera nueva en Drive crea automáticamente su propia subcarpeta con el mismo nombre dentro de la carpeta matriz, y los cambios se guardan en segundo plano.'}
          </p>
        </div>

        {/* Root Matrix Folder */}
        <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-200">
              Carpeta matriz de carteras
            </span>
            <div className="flex items-center gap-2">
              {syncPrefs.desktopRootPath && (
                <button
                  type="button"
                  onClick={() => onChangeRootFolder(null)}
                  className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-slate-200 cursor-pointer"
                  title="Volver a la carpeta automática Meridian_Carteras"
                >
                  <RotateCcw className="w-3 h-3" aria-hidden="true" />
                  <span>Por defecto</span>
                </button>
              )}
              {isDriveConnected && (
                <button
                  type="button"
                  onClick={() => setIsBrowsing((v) => !v)}
                  data-testid="toggle-browse-drive-root-btn"
                  className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                >
                  {isBrowsing ? 'Ocultar selector' : 'Cambiar carpeta matriz'}
                </button>
              )}
            </div>
          </div>

          <div className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded px-2.5 py-2 break-all">
            {activeRootLabel}
          </div>

          {/* Desktop Drive folder selector */}
          {isBrowsing && isDriveConnected && driveMode === 'desktop' && (
            <div className="space-y-2.5 pt-2 border-t border-slate-800">
              {desktopMounts.length > 0 && (
                <div className="flex flex-wrap gap-1.5">
                  {desktopMounts.map((m) => (
                    <button
                      key={m.basePath}
                      type="button"
                      onClick={() => void loadDesktopFolders(m.basePath)}
                      className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded text-slate-200 cursor-pointer"
                    >
                      <HardDrive className="w-3 h-3 text-emerald-400" aria-hidden="true" />
                      <span>{m.label}</span>
                    </button>
                  ))}
                </div>
              )}

              {desktopBrowseDir && (
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono text-slate-300 truncate">{desktopBrowseDir}</span>
                  <button
                    type="button"
                    onClick={() => {
                      const parts = desktopBrowseDir.split(/[\\/]/).filter(Boolean);
                      const folderName = parts[parts.length - 1] || DEFAULT_DRIVE_ROOT_FOLDER_NAME;
                      onChangeRootFolder({
                        id: desktopBrowseDir,
                        name: folderName,
                        path: desktopBrowseDir,
                      });
                      setIsBrowsing(false);
                    }}
                    className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 underline cursor-pointer shrink-0"
                  >
                    Usar esta carpeta
                  </button>
                </div>
              )}

              <div className="bg-[#111827] border border-slate-800 rounded-md p-2 max-h-40 overflow-y-auto space-y-1">
                {isLoadingFolders ? (
                  <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Cargando carpetas...</span>
                  </div>
                ) : desktopSubfolders.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-slate-500">
                    No hay subcarpetas aquí. Puedes usar esta carpeta o crear una nueva abajo.
                  </p>
                ) : (
                  desktopSubfolders.map((folder) => {
                    const isPicked = syncPrefs.rootFolder?.path === folder.fullPath;
                    return (
                      <div
                        key={folder.fullPath}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs ${
                          isPicked
                            ? 'bg-emerald-500/15 border-emerald-500 text-slate-50'
                            : 'bg-[#0B101B]/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRootFolder({
                              id: folder.fullPath,
                              name: folder.name,
                              path: folder.fullPath,
                            });
                            setIsBrowsing(false);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                          <span className="truncate font-mono text-[11px]">{folder.name}</span>
                          {isPicked && (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadDesktopFolders(folder.fullPath)}
                          className="text-[10px] font-medium text-slate-400 hover:text-slate-100 px-1.5 py-0.5 rounded bg-slate-800 cursor-pointer shrink-0"
                        >
                          Abrir
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={desktopCustomInput}
                  onChange={(e) => setDesktopCustomInput(e.target.value)}
                  placeholder="Nueva subcarpeta matriz (ej. Finanzas_Meridian)..."
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={handleCreateDesktopSubfolder}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-md cursor-pointer shrink-0"
                >
                  <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Crear y usar</span>
                </button>
              </div>
            </div>
          )}

          {/* OAuth web Drive folder selector (fallback) */}
          {isBrowsing && isDriveConnected && driveMode === 'oauth' && (
            <div className="space-y-2.5 pt-1 border-t border-slate-800">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1 font-mono text-slate-300">
                  {breadcrumbs.map((crumb, idx) => (
                    <React.Fragment key={crumb.id}>
                      {idx > 0 && (
                        <ChevronRight className="w-3 h-3 text-slate-500" aria-hidden="true" />
                      )}
                      <button
                        type="button"
                        onClick={() => setBreadcrumbs((prev) => prev.slice(0, idx + 1))}
                        className="hover:text-blue-300 hover:underline cursor-pointer"
                      >
                        {crumb.name}
                      </button>
                    </React.Fragment>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const path = `Google Drive / ${breadcrumbs.map((b) => b.name).join(' / ')}`;
                    onChangeRootFolder({
                      id: currentParent.id,
                      name: currentParent.name,
                      path,
                    });
                    setIsBrowsing(false);
                  }}
                  className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                >
                  Usar «{currentParent.name}»
                </button>
              </div>

              <div className="bg-[#111827] border border-slate-800 rounded-md p-2 max-h-40 overflow-y-auto space-y-1">
                {isLoadingFolders ? (
                  <div className="py-4 flex items-center justify-center gap-2 text-xs text-slate-400">
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Cargando carpetas...</span>
                  </div>
                ) : folders.length === 0 ? (
                  <p className="py-3 text-center text-[11px] text-slate-500">
                    No hay subcarpetas aquí.
                  </p>
                ) : (
                  folders.map((folder) => {
                    const isPicked = syncPrefs.rootFolder?.id === folder.id;
                    const folderPath = `Google Drive / ${[
                      ...breadcrumbs.map((b) => b.name),
                      folder.name,
                    ].join(' / ')}`;
                    return (
                      <div
                        key={folder.id}
                        className={`flex items-center justify-between gap-2 px-2.5 py-1.5 rounded border text-xs ${
                          isPicked
                            ? 'bg-emerald-500/15 border-emerald-500 text-slate-50'
                            : 'bg-[#0B101B]/60 border-slate-800 text-slate-300 hover:border-slate-700'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            onChangeRootFolder({
                              id: folder.id,
                              name: folder.name,
                              path: folderPath,
                            });
                            setIsBrowsing(false);
                          }}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <Folder className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                          <span className="truncate font-mono text-[11px]">{folder.name}</span>
                          {isPicked && (
                            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setBreadcrumbs((prev) => [...prev, { id: folder.id, name: folder.name }])
                          }
                          className="text-[10px] font-medium text-slate-400 hover:text-slate-100 px-1.5 py-0.5 rounded bg-slate-800 cursor-pointer shrink-0"
                        >
                          Abrir
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newFolderName}
                  onChange={(e) => setNewFolderName(e.target.value)}
                  placeholder="Nueva carpeta matriz..."
                  className="flex-1 px-3 py-1.5 text-xs font-mono bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-emerald-500"
                />
                <button
                  type="button"
                  onClick={() => void handleCreateOAuthRootFolder()}
                  disabled={isCreatingFolder}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-white bg-emerald-600 hover:bg-emerald-500 rounded-md cursor-pointer disabled:opacity-60 shrink-0"
                >
                  {isCreatingFolder ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Crear y usar</span>
                </button>
              </div>
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded px-2.5 py-1.5">
              {error}
            </p>
          )}
        </div>

        {/* What to synchronize across PCs */}
        <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-2.5 text-xs">
          <span className="font-semibold text-slate-200 block">
            Qué datos sincronizar entre ordenadores
          </span>

          <label className="flex items-center justify-between gap-3 text-slate-300">
            <span>Carteras de inversión y sus códigos PIN</span>
            <input
              type="checkbox"
              checked
              disabled
              className="accent-emerald-500 h-4 w-4 opacity-70"
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-slate-200 cursor-pointer">
            <span>Código Maestro de la pestaña Carteras</span>
            <input
              type="checkbox"
              checked={syncPrefs.syncMasterPin}
              onChange={(e) => onUpdatePrefs({ syncMasterPin: e.target.checked })}
              data-testid="sync-master-pin-checkbox"
              className="accent-emerald-500 h-4 w-4 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-slate-200 cursor-pointer">
            <span>Favoritos (opcional)</span>
            <input
              type="checkbox"
              checked={syncPrefs.syncFavorites}
              onChange={(e) => onUpdatePrefs({ syncFavorites: e.target.checked })}
              data-testid="sync-favorites-checkbox"
              className="accent-emerald-500 h-4 w-4 cursor-pointer"
            />
          </label>

          <label className="flex items-center justify-between gap-3 text-slate-200 cursor-pointer">
            <span>Alertas de precio e indicadores (opcional)</span>
            <input
              type="checkbox"
              checked={syncPrefs.syncAlerts}
              onChange={(e) => onUpdatePrefs({ syncAlerts: e.target.checked })}
              data-testid="sync-alerts-checkbox"
              className="accent-emerald-500 h-4 w-4 cursor-pointer"
            />
          </label>
        </div>

        {/* One-click migration of existing local portfolios */}
        {isDriveConnected && localOnlyCount > 0 && (
          <div className="bg-blue-500/10 border border-blue-500/30 rounded-lg p-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="text-xs text-blue-100 space-y-0.5">
              <p className="font-semibold">
                Tienes {localOnlyCount} {localOnlyCount === 1 ? 'cartera local' : 'carteras locales'} sin archivar en Drive
              </p>
              <p className="text-[11px] text-blue-200/80">
                Se creará su subcarpeta automáticamente en Drive y quedarán disponibles en todos tus PCs.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                onArchiveLocalToDrive();
                onClose();
              }}
              data-testid="archive-local-portfolios-drive-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer shrink-0"
            >
              <UploadCloud className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Archivar en Drive</span>
            </button>
          </div>
        )}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 text-xs font-semibold text-white bg-slate-700 hover:bg-slate-600 rounded-md cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
