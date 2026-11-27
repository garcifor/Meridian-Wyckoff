import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Folder,
  FolderLock,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Loader2,
  MonitorOff,
  RefreshCw,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { PortfolioBaseCurrency, PortfolioProfile } from '../utils/portfolioEngine';
import { isValidFourDigitPin, NO_LOCK_PROFILE_PIN } from '../utils/portfolioEngine';
import {
  buildPortfolioFileName,
  DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  sanitizeFolderSegment,
  type DriveRootFolderConfig,
  type PortfolioAccessCheckResult,
  type PortfolioStorageLocation,
  type PortfolioStorageType,
} from '../utils/portfolioStorage';
import {
  createBrowserLocalFolder,
  isNativeDirectoryPickerAvailable,
  listMemorizedLocalFolders,
  pickSystemLocalFolder,
  type DeviceIdentity,
  type LocalDeviceFolderRecord,
} from '../utils/localFolderService';
import {
  createDriveFolder,
  listDriveFolders,
  type DriveFolderItem,
} from '../utils/googleDriveService';

export const GoogleSignInButton: React.FC<{
  onClick: () => void;
  loading?: boolean;
  label?: string;
  compact?: boolean;
  testId?: string;
}> = ({
  onClick,
  loading = false,
  label = 'Sign in with Google',
  compact = false,
  testId = 'google-drive-signin-btn',
}) => {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={loading}
      data-testid={testId}
      className={`inline-flex items-center justify-center gap-2.5 bg-white hover:bg-slate-100 active:bg-slate-200 text-[#1f1f1f] border border-[#747775] rounded-md font-medium shadow-sm transition-colors cursor-pointer disabled:opacity-60 ${
        compact ? 'px-3 py-1.5 text-xs' : 'px-4 py-2 text-xs'
      }`}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 animate-spin text-slate-600 shrink-0" aria-hidden="true" />
      ) : (
        <svg
          version="1.1"
          xmlns="http://www.w3.org/2000/svg"
          viewBox="0 0 48 48"
          className="w-4 h-4 shrink-0 block"
          aria-hidden="true"
        >
          <path
            fill="#EA4335"
            d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
          />
          <path
            fill="#4285F4"
            d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
          />
          <path
            fill="#FBBC05"
            d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
          />
          <path
            fill="#34A853"
            d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
          />
          <path fill="none" d="M0 0h48v48H0z" />
        </svg>
      )}
      <span>{loading ? 'Conectando...' : label}</span>
    </button>
  );
};

export const ProfileStorageStatusIcon: React.FC<{
  check?: PortfolioAccessCheckResult;
}> = ({ check }) => {
  if (!check || check.status === 'checking') {
    return (
      <span
        data-storage-status="checking"
        title="Comprobando accesibilidad de la carpeta..."
        className="inline-flex items-center text-slate-400 shrink-0"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
      </span>
    );
  }

  switch (check.status) {
    case 'drive_accessible':
      return (
        <span
          data-storage-status="drive_accessible"
          title={check.detailMessage}
          className="inline-flex items-center gap-0.5 text-emerald-400 shrink-0"
          aria-label="Google Drive accesible"
        >
          <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
    case 'drive_needs_auth':
      return (
        <span
          data-storage-status="drive_needs_auth"
          title={check.detailMessage}
          className="inline-flex items-center text-amber-400 shrink-0"
          aria-label="Google Drive requiere iniciar sesión"
        >
          <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
    case 'drive_inaccessible':
      return (
        <span
          data-storage-status="drive_inaccessible"
          title={check.detailMessage}
          className="inline-flex items-center text-rose-400 shrink-0"
          aria-label="Carpeta de Google Drive no accesible"
        >
          <CloudOff className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
    case 'local_this_device':
      return (
        <span
          data-storage-status="local_this_device"
          title={check.detailMessage}
          className="inline-flex items-center text-sky-400 shrink-0"
          aria-label="Carpeta local accesible en este dispositivo"
        >
          <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
    case 'local_needs_permission':
      return (
        <span
          data-storage-status="local_needs_permission"
          title={check.detailMessage}
          className="inline-flex items-center text-amber-400 shrink-0"
          aria-label="Carpeta local requiere permiso"
        >
          <FolderLock className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
    case 'local_other_device':
    default:
      return (
        <span
          data-storage-status="local_other_device"
          title={check.detailMessage}
          className="inline-flex items-center text-rose-400 shrink-0"
          aria-label="No disponible: carpeta local en otro dispositivo"
        >
          <MonitorOff className="w-3.5 h-3.5" aria-hidden="true" />
        </span>
      );
  }
};

export interface DriveMutationPendingAction {
  title: string;
  description: string;
  folderName: string;
  fileName: string;
  confirmLabel: string;
  destructive?: boolean;
  onConfirm: () => Promise<void>;
}

export const DriveMutationConfirmModal: React.FC<{
  action: DriveMutationPendingAction | null;
  busy: boolean;
  error: string | null;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({ action, busy, error, onCancel, onConfirm }) => {
  if (!action) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={action.title}
      data-testid="drive-mutation-confirm-modal"
      className="fixed inset-0 z-[60] bg-black/75 flex items-center justify-center p-4"
    >
      <div
        className={`bg-[#111827] border rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl ${
          action.destructive ? 'border-rose-500/45' : 'border-blue-500/45'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Cloud
              className={`w-4 h-4 ${
                action.destructive ? 'text-rose-400' : 'text-blue-400'
              }`}
              aria-hidden="true"
            />
            <h2 className="text-sm font-display font-bold text-slate-100">
              {action.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            aria-label="Cancelar operación en Google Drive"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer disabled:opacity-50"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-2.5 text-xs">
          <p className="text-slate-200 leading-relaxed">{action.description}</p>
          <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3 space-y-1 font-mono text-[11px]">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Carpeta Drive:</span>
              <span className="text-blue-300 truncate max-w-[220px]">
                {action.folderName}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Archivo:</span>
              <span className="text-slate-200 truncate max-w-[220px]">
                {action.fileName}
              </span>
            </div>
          </div>
        </div>

        {error && (
          <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
            {error}
          </p>
        )}

        <div className="flex items-center justify-end gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-md cursor-pointer disabled:opacity-50"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            data-testid="confirm-drive-mutation-btn"
            className={`inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white rounded-md cursor-pointer disabled:opacity-60 ${
              action.destructive
                ? 'bg-rose-600 hover:bg-rose-500'
                : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            {busy && <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />}
            <span>{action.confirmLabel}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const UnavailableProfileWarningCard: React.FC<{
  profile: PortfolioProfile;
  check: PortfolioAccessCheckResult;
  currentDevice: DeviceIdentity;
  isSigningInDrive: boolean;
  onSignInDrive: () => void;
  onAuthorizeLocalFolder: (profile: PortfolioProfile) => void;
  onRelinkLocalFolder: (profile: PortfolioProfile) => void;
  onRecheck: () => void;
  onDeleteProfile: (profile: PortfolioProfile) => void;
}> = ({
  profile,
  check,
  currentDevice,
  isSigningInDrive,
  onSignInDrive,
  onAuthorizeLocalFolder,
  onRelinkLocalFolder,
  onRecheck,
  onDeleteProfile,
}) => {
  const isOtherDevice = check.status === 'local_other_device';
  const isDriveAuth = check.status === 'drive_needs_auth';
  const isLocalPerm = check.status === 'local_needs_permission';
  const isDriveMissing = check.status === 'drive_inaccessible';

  return (
    <section
      aria-label="Estado de acceso de la carpeta de cartera"
      data-testid="profile-unavailable-banner"
      className="bg-[#111827] border border-rose-500/40 rounded-xl p-6 sm:p-7 max-w-xl mx-auto my-6 space-y-4 shadow-xl"
    >
      <div className="flex items-start gap-3.5">
        <div
          className={`w-11 h-11 rounded-full flex items-center justify-center shrink-0 border ${
            isDriveAuth || isLocalPerm
              ? 'bg-amber-500/10 border-amber-500/35 text-amber-400'
              : 'bg-rose-500/10 border-rose-500/35 text-rose-400'
          }`}
        >
          {isOtherDevice ? (
            <MonitorOff className="w-5 h-5" aria-hidden="true" />
          ) : isDriveAuth || isDriveMissing ? (
            <CloudOff className="w-5 h-5" aria-hidden="true" />
          ) : (
            <FolderLock className="w-5 h-5" aria-hidden="true" />
          )}
        </div>

        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-base font-display font-bold text-slate-100">
              {profile.name}
            </h2>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                isDriveAuth || isLocalPerm
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
              }`}
            >
              {check.shortLabel}
            </span>
          </div>

          <p className="text-xs text-slate-200 leading-relaxed">
            {isOtherDevice
              ? 'Aviso: este perfil no está disponible en este dispositivo porque su carpeta con datos se guardó de forma local en otro dispositivo.'
              : check.detailMessage}
          </p>
        </div>
      </div>

      <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-1.5 text-xs">
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Ubicación registrada:</span>
          <span className="font-mono text-slate-200">{check.locationLabel}</span>
        </div>
        {profile.storage?.ownerDeviceLabel && (
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-500">Dispositivo origen:</span>
            <span className="font-mono text-amber-300">
              {profile.storage.ownerDeviceLabel}
            </span>
          </div>
        )}
        <div className="flex items-center justify-between gap-2">
          <span className="text-slate-500">Dispositivo actual:</span>
          <span className="font-mono text-slate-300">{currentDevice.deviceLabel}</span>
        </div>
      </div>

      {isOtherDevice && (
        <div className="flex items-start gap-2 rounded-lg bg-amber-500/10 border border-amber-500/30 p-3 text-[11px] text-amber-200 leading-relaxed">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Para poder consultar y gestionar esta cartera desde cualquier dispositivo, abre la aplicación en{' '}
            <strong>{profile.storage?.ownerDeviceLabel ?? 'el dispositivo original'}</strong> y guarda o migra el perfil a una carpeta de{' '}
            <strong>Google Drive</strong>.
          </span>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-800">
        <button
          type="button"
          onClick={() => onDeleteProfile(profile)}
          className="text-xs text-rose-400 hover:text-rose-300 underline cursor-pointer"
        >
          Eliminar referencia
        </button>

        <div className="flex flex-wrap items-center gap-2">
          {isDriveAuth && (
            <GoogleSignInButton
              onClick={onSignInDrive}
              loading={isSigningInDrive}
              label="Sign in with Google"
              compact
            />
          )}

          {isLocalPerm && (
            <>
              <button
                type="button"
                onClick={() => onAuthorizeLocalFolder(profile)}
                data-testid="authorize-local-folder-btn"
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
              >
                <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Autorizar carpeta local</span>
              </button>
              <button
                type="button"
                onClick={() => onRelinkLocalFolder(profile)}
                className="px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md cursor-pointer"
              >
                Re-seleccionar carpeta
              </button>
            </>
          )}

          {(isDriveMissing || isOtherDevice) && (
            <button
              type="button"
              onClick={onRecheck}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-slate-800 hover:bg-slate-700 rounded-md cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Volver a comprobar</span>
            </button>
          )}
        </div>
      </div>
    </section>
  );
};

interface DriveBreadcrumb {
  id: string;
  name: string;
}

export const CreateProfileWithStorageModal: React.FC<{
  isOpen: boolean;
  currentDevice: DeviceIdentity;
  isDriveConnected: boolean;
  driveUserEmail?: string | null;
  driveRootFolder?: DriveRootFolderConfig | null;
  isSigningInDrive: boolean;
  onSignInDrive: () => Promise<boolean>;
  onOpenDriveSettings?: () => void;
  onClose: () => void;
  onCreateProfile: (payload: {
    name: string;
    description: string;
    pinCode: string;
    baseCurrency: PortfolioBaseCurrency;
    storage: PortfolioStorageLocation;
  }) => Promise<void>;
}> = ({
  isOpen,
  currentDevice,
  isDriveConnected,
  driveUserEmail,
  driveRootFolder,
  isSigningInDrive,
  onSignInDrive,
  onOpenDriveSettings,
  onClose,
  onCreateProfile,
}) => {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [pinCode, setPinCode] = useState(NO_LOCK_PROFILE_PIN);
  const [baseCurrency, setBaseCurrency] = useState<PortfolioBaseCurrency>('EUR');
  const [storageType, setStorageType] = useState<PortfolioStorageType>(() =>
    isDriveConnected ? 'drive' : 'local'
  );

  // Local folder selection & creation state
  const [localFolders, setLocalFolders] = useState<LocalDeviceFolderRecord[]>(() =>
    listMemorizedLocalFolders()
  );
  const [selectedLocalFolder, setSelectedLocalFolder] = useState<LocalDeviceFolderRecord | null>(
    () => listMemorizedLocalFolders()[0] ?? null
  );
  const [newLocalFolderName, setNewLocalFolderName] = useState('');
  const [localStatusNote, setLocalStatusNote] = useState<string | null>(null);

  const [formError, setFormError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    const folders = listMemorizedLocalFolders();
    setLocalFolders(folders);
    if (!selectedLocalFolder && folders[0]) {
      setSelectedLocalFolder(folders[0]);
    }
    setStorageType(isDriveConnected ? 'drive' : 'local');
    setFormError(null);
    setLocalStatusNote(null);
  }, [isOpen, isDriveConnected]);

  if (!isOpen) return null;

  const handlePickSystemFolder = async () => {
    setFormError(null);
    setLocalStatusNote(null);
    const res = await pickSystemLocalFolder(newLocalFolderName.trim() || undefined);
    if (res.ok) {
      const updated = listMemorizedLocalFolders();
      setLocalFolders(updated);
      setSelectedLocalFolder(res.folder);
      setNewLocalFolderName('');
      setLocalStatusNote(
        `Carpeta del sistema memorizada en este dispositivo: ${res.folder.folderPath}`
      );
      return;
    }
    if (!res.cancelled) {
      setLocalStatusNote(res.error);
    }
  };

  const handleCreateLocalFolder = () => {
    setFormError(null);
    setLocalStatusNote(null);
    try {
      const created = createBrowserLocalFolder(newLocalFolderName);
      const updated = listMemorizedLocalFolders();
      setLocalFolders(updated);
      setSelectedLocalFolder(created);
      setNewLocalFolderName('');
      setLocalStatusNote(
        `Nueva carpeta local creada y seleccionada en este dispositivo: ${created.folderPath}`
      );
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo crear la carpeta local.'
      );
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setFormError('El nombre del perfil debe tener al menos 2 caracteres.');
      return;
    }
    const resolvedPin = pinCode.trim() === '' ? NO_LOCK_PROFILE_PIN : pinCode.trim();
    if (!isValidFourDigitPin(resolvedPin)) {
      setFormError(
        'El código de acceso debe ser exactamente un número de 4 dígitos (o 0000 / vacío para acceso libre).'
      );
      return;
    }

    const tempProfileId = `profile-${Date.now()}`;
    const fileName = buildPortfolioFileName(cleanName, tempProfileId);

    let storage: PortfolioStorageLocation;
    if (storageType === 'local') {
      if (!selectedLocalFolder) {
        setFormError('Selecciona o crea una carpeta local para guardar este perfil.');
        return;
      }
      storage = {
        type: 'local',
        folderName: selectedLocalFolder.folderName,
        folderPath: selectedLocalFolder.folderPath,
        fileName,
        localBackend: selectedLocalFolder.backend,
        localHandleKey: selectedLocalFolder.handleKey,
        ownerDeviceId: currentDevice.deviceId,
        ownerDeviceLabel: currentDevice.deviceLabel,
        lastSyncedAt: new Date().toISOString(),
      };
    } else {
      if (!isDriveConnected) {
        setFormError('Inicia sesión con Google Drive para archivar esta cartera en la nube.');
        return;
      }
      const rootPath =
        driveRootFolder?.path ||
        `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`;
      const subfolderName = sanitizeFolderSegment(cleanName) || 'Cartera';
      storage = {
        type: 'drive',
        folderName: subfolderName,
        folderPath: `${rootPath} / ${subfolderName}`,
        fileName,
        driveAccountEmail: driveUserEmail ?? undefined,
        ownerDeviceId: currentDevice.deviceId,
        ownerDeviceLabel: currentDevice.deviceLabel,
        lastSyncedAt: new Date().toISOString(),
      };
    }

    setIsSubmitting(true);
    setFormError(null);
    try {
      await onCreateProfile({
        name: cleanName,
        description: description.trim() || 'Cartera personalizada de seguimiento.',
        pinCode: resolvedPin,
        baseCurrency,
        storage,
      });
      setName('');
      setDescription('');
      setPinCode(NO_LOCK_PROFILE_PIN);
      setNewLocalFolderName('');
      onClose();
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'No se pudo crear el perfil en la ubicación elegida.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crear nuevo perfil de cartera"
      data-testid="create-profile-modal"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="bg-[#111827] border border-slate-700 rounded-xl w-full max-w-xl p-5 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-sm font-display font-bold text-slate-100">
            Crear Nuevo Perfil de Cartera y Ubicación
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar modal de creación"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
          {/* Basic Profile Metadata */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="sm:col-span-2">
              <label
                htmlFor="new-profile-name"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Nombre del perfil
              </label>
              <input
                id="new-profile-name"
                type="text"
                autoFocus
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ej. Cartera Largo Plazo Tecnología"
                className="w-full px-3 py-2 text-xs bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div className="sm:col-span-2">
              <label
                htmlFor="new-profile-desc"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Descripción del perfil
              </label>
              <textarea
                id="new-profile-desc"
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Objetivo de inversión, horizonte temporal o estrategia..."
                className="w-full px-3 py-2 text-xs bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label
                htmlFor="new-profile-pin"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                PIN (4 dígitos · 0000 = libre)
              </label>
              <input
                id="new-profile-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={pinCode}
                onChange={(e) =>
                  setPinCode(e.target.value.replace(/\D/g, '').slice(0, 4))
                }
                placeholder="0000"
                className="w-full px-3 py-2 font-mono text-sm tracking-widest bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
              {(pinCode === '' || pinCode === NO_LOCK_PROFILE_PIN) && (
                <p className="mt-1 text-[10px] font-mono text-emerald-300">
                  Valor por defecto: 0000 (acceso directo sin contraseña)
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="new-profile-currency"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Divisa de resumen
              </label>
              <select
                id="new-profile-currency"
                value={baseCurrency}
                onChange={(e) =>
                  setBaseCurrency(e.target.value as PortfolioBaseCurrency)
                }
                className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              >
                <option value="EUR">EUR (€)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          {/* Mandatory Storage Location Picker: Local Folder vs Google Drive Folder */}
          <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3.5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-100">
                Ubicación de guardado del perfil
              </span>
              <div
                role="group"
                aria-label="Seleccionar almacenamiento local o en Google Drive"
                className="inline-flex bg-[#111827] border border-slate-700 rounded-md p-0.5 text-xs"
              >
                <button
                  type="button"
                  data-testid="storage-type-local-btn"
                  onClick={() => {
                    setStorageType('local');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                    storageType === 'local'
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <HardDrive className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Carpeta Local</span>
                </button>
                <button
                  type="button"
                  data-testid="storage-type-drive-btn"
                  onClick={() => {
                    setStorageType('drive');
                    setFormError(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-1 rounded font-medium transition-colors cursor-pointer ${
                    storageType === 'drive'
                      ? 'bg-emerald-600 text-white'
                      : 'text-slate-400 hover:text-slate-100'
                  }`}
                >
                  <Cloud className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Nube · Google Drive</span>
                </button>
              </div>
            </div>

            {storageType === 'local' ? (
              <div className="space-y-3" data-testid="local-folder-picker-panel">
                <div className="flex items-start gap-2 rounded-md bg-amber-500/10 border border-amber-500/25 px-3 py-2 text-[11px] text-amber-200">
                  <ShieldAlert className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Aviso: los datos en carpeta local se memorizan en{' '}
                    <strong>{currentDevice.deviceLabel}</strong> con acceso directo aquí, pero{' '}
                    <strong>no estarán disponibles desde otros dispositivos</strong>.
                  </span>
                </div>

                {/* Pick existing memorized local folder */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-300">
                      Carpetas locales en este dispositivo
                    </span>
                    {isNativeDirectoryPickerAvailable() && (
                      <button
                        type="button"
                        onClick={() => void handlePickSystemFolder()}
                        data-testid="pick-os-local-folder-btn"
                        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300 hover:text-sky-200 underline cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Elegir carpeta del disco</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-28 overflow-y-auto pr-0.5">
                    {localFolders.map((folder) => {
                      const isPicked = selectedLocalFolder?.id === folder.id;
                      return (
                        <button
                          key={folder.id}
                          type="button"
                          onClick={() => setSelectedLocalFolder(folder)}
                          data-testid={`local-folder-option-${folder.folderName}`}
                          className={`flex items-center justify-between gap-2 px-2.5 py-2 rounded-md border text-left text-xs transition-colors cursor-pointer ${
                            isPicked
                              ? 'bg-sky-500/15 border-sky-500 text-slate-50'
                              : 'bg-[#111827] border-slate-800 text-slate-300 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Folder className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                            <span className="truncate font-mono text-[11px]">
                              {folder.folderName}
                            </span>
                          </div>
                          {isPicked && (
                            <Check className="w-3.5 h-3.5 text-sky-400 shrink-0" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Create new local folder */}
                <div className="space-y-1">
                  <label
                    htmlFor="new-local-folder-name"
                    className="block text-[11px] font-medium text-slate-300"
                  >
                    O crear nueva carpeta local
                  </label>
                  <div className="flex items-center gap-2">
                    <input
                      id="new-local-folder-name"
                      data-testid="new-local-folder-input"
                      type="text"
                      value={newLocalFolderName}
                      onChange={(e) => setNewLocalFolderName(e.target.value)}
                      placeholder="Ej. Cartera_Bonos_2026"
                      className="flex-1 px-3 py-1.5 text-xs font-mono bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={handleCreateLocalFolder}
                      data-testid="create-local-folder-btn"
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium text-sky-100 bg-sky-600/80 hover:bg-sky-600 rounded-md cursor-pointer shrink-0"
                    >
                      <FolderPlus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Crear carpeta</span>
                    </button>
                  </div>
                </div>

                {selectedLocalFolder && (
                  <div className="text-[11px] font-mono text-sky-300 bg-sky-500/10 border border-sky-500/25 rounded px-2.5 py-1.5">
                    Carpeta seleccionada: {selectedLocalFolder.folderPath}
                  </div>
                )}
                {localStatusNote && (
                  <p className="text-[11px] text-slate-400">{localStatusNote}</p>
                )}
              </div>
            ) : (
              <div className="space-y-3" data-testid="drive-folder-picker-panel">
                <div className="flex items-start gap-2 rounded-md bg-emerald-500/10 border border-emerald-500/25 px-3 py-2 text-[11px] text-emerald-200">
                  <Cloud className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <span>
                    Almacenamiento en <strong>Google Drive</strong>: accesible desde cualquier ordenador, móvil o tablet con tu cuenta de Google.
                  </span>
                </div>

                {!isDriveConnected ? (
                  <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 text-center space-y-3">
                    <p className="text-xs text-slate-300">
                      Inicia sesión con Google para explorar tus carpetas de Google Drive o crear una carpeta nueva para esta cartera.
                    </p>
                    <GoogleSignInButton
                      onClick={() => void onSignInDrive()}
                      loading={isSigningInDrive}
                      label="Sign in with Google"
                      testId="modal-google-drive-signin-btn"
                    />
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    <div className="bg-[#111827] border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[11px] font-medium text-slate-400">
                          Carpeta matriz configurada:
                        </span>
                        {onOpenDriveSettings && (
                          <button
                            type="button"
                            onClick={() => {
                              onClose();
                              onOpenDriveSettings();
                            }}
                            className="text-[11px] font-medium text-emerald-300 hover:text-emerald-200 underline cursor-pointer"
                          >
                            Cambiar carpeta matriz
                          </button>
                        )}
                      </div>
                      <div className="font-mono text-[11px] text-slate-200">
                        {driveRootFolder?.path ||
                          `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`}
                      </div>
                      <div className="text-[11px] font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 rounded px-2.5 py-2">
                        Subcarpeta automática:{' '}
                        {driveRootFolder?.path ||
                          `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`}{' '}
                        / {sanitizeFolderSegment(name) || '<Nombre de tu cartera>'}
                      </div>
                      <p className="text-[11px] text-slate-400 leading-relaxed">
                        Meridian creará esta subcarpeta automáticamente en segundo plano sin bloquearte y sincronizará cualquier cambio en todos tus ordenadores.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {formError && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {formError}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
            <button
              type="button"
              onClick={onClose}
              disabled={isSubmitting}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 hover:bg-slate-700 rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              data-testid="submit-create-profile-btn"
              className="inline-flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer disabled:opacity-60"
            >
              {isSubmitting && (
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
              )}
              <span>
                {storageType === 'drive'
                  ? 'Crear Perfil en Google Drive'
                  : 'Crear Perfil en Carpeta Local'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
