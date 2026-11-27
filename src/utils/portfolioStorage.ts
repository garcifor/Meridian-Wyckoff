import type { PortfolioProfile } from './portfolioEngine';

export type PortfolioStorageType = 'local' | 'drive';

export type LocalStorageBackend = 'fsa' | 'opfs' | 'browser_local';

export interface PortfolioStorageLocation {
  type: PortfolioStorageType;
  folderName: string;
  folderPath: string;
  fileName: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveAccountEmail?: string;
  localHandleKey?: string;
  localBackend?: LocalStorageBackend;
  ownerDeviceId: string;
  ownerDeviceLabel: string;
  lastSyncedAt?: string;
}

export type PortfolioAccessStatus =
  | 'checking'
  | 'drive_accessible'
  | 'drive_needs_auth'
  | 'drive_inaccessible'
  | 'local_this_device'
  | 'local_needs_permission'
  | 'local_other_device';

export interface PortfolioAccessCheckResult {
  profileId: string;
  status: PortfolioAccessStatus;
  accessible: boolean;
  canOpenDirectly: boolean;
  storageType: PortfolioStorageType;
  shortLabel: string;
  detailMessage: string;
  locationLabel: string;
  checkedAt: string;
}

export type LocalHandleCheckState =
  | 'granted'
  | 'prompt'
  | 'missing'
  | 'other_device'
  | 'browser_local';

export interface CrossDevicePortfolioRegistryEntry {
  profileId: string;
  name: string;
  description: string;
  pinCode: string;
  baseCurrency: 'EUR' | 'USD';
  createdAt: string;
  positionsCount: number;
  storage: PortfolioStorageLocation;
  updatedAt: string;
  revision?: number;
}

export interface DriveRootFolderConfig {
  id: string;
  name: string;
  path: string;
}

export interface DriveDeletedProfileTombstone {
  profileId: string;
  deletedAt: string;
  trashedInDrive: boolean;
}

export interface DriveSyncPreferences {
  autoConnectOnStartup: boolean;
  lastAccountEmail: string | null;
  rootFolder: DriveRootFolderConfig | null;
  desktopRootPath?: string | null;
  desktopRelativeFolder?: string | null;
  syncMasterPin: boolean;
  syncFavorites: boolean;
  syncAlerts: boolean;
}

export const DEFAULT_DRIVE_ROOT_FOLDER_NAME = 'Meridian_Carteras';
export const DEFAULT_LOCAL_FOLDER_NAME = 'Meridian_Carteras_Local';

export function sanitizeFolderSegment(raw: string): string {
  const cleaned = raw
    .trim()
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.slice(0, 80);
}

export function buildPortfolioFileName(profileName: string, profileId: string): string {
  const slug = profileName
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
  const shortId = profileId.replace(/[^a-zA-Z0-9]/g, '').slice(-8) || 'cartera';
  return `meridian-cartera-${slug || 'perfil'}-${shortId}.json`;
}

export function normalizeProfileStorage(
  profile: PortfolioProfile,
  currentDeviceId: string,
  currentDeviceLabel: string
): PortfolioStorageLocation {
  if (profile.storage && profile.storage.folderName) {
    return {
      ...profile.storage,
      folderPath:
        profile.storage.folderPath ||
        (profile.storage.type === 'drive'
          ? `Google Drive / ${profile.storage.folderName}`
          : `Local / ${profile.storage.folderName}`),
      fileName:
        profile.storage.fileName ||
        buildPortfolioFileName(profile.name, profile.id),
      ownerDeviceId: profile.storage.ownerDeviceId || currentDeviceId,
      ownerDeviceLabel: profile.storage.ownerDeviceLabel || currentDeviceLabel,
    };
  }

  return {
    type: 'local',
    folderName: DEFAULT_LOCAL_FOLDER_NAME,
    folderPath: `Local / ${DEFAULT_LOCAL_FOLDER_NAME}`,
    fileName: buildPortfolioFileName(profile.name, profile.id),
    localBackend: 'browser_local',
    ownerDeviceId: currentDeviceId,
    ownerDeviceLabel: currentDeviceLabel,
    lastSyncedAt: profile.createdAt,
  };
}

export function evaluatePortfolioAccessStatus(params: {
  profile: PortfolioProfile;
  currentDeviceId: string;
  currentDeviceLabel: string;
  isDriveConnected: boolean;
  driveFolderAccessible?: boolean | null;
  localHandleState?: LocalHandleCheckState;
  nowIso?: string;
}): PortfolioAccessCheckResult {
  const {
    profile,
    currentDeviceId,
    currentDeviceLabel,
    isDriveConnected,
    driveFolderAccessible = null,
    localHandleState = 'browser_local',
    nowIso = new Date().toISOString(),
  } = params;

  const storage = normalizeProfileStorage(profile, currentDeviceId, currentDeviceLabel);

  if (storage.type === 'drive') {
    const locationLabel = storage.folderPath || `Google Drive / ${storage.folderName}`;
    if (!isDriveConnected) {
      return {
        profileId: profile.id,
        status: 'drive_needs_auth',
        accessible: false,
        canOpenDirectly: false,
        storageType: 'drive',
        shortLabel: 'Drive · Conectar',
        detailMessage: `Carpeta en Google Drive ("${storage.folderName}"). Inicia sesión con Google para verificar y acceder desde este dispositivo.`,
        locationLabel,
        checkedAt: nowIso,
      };
    }

    if (driveFolderAccessible === false) {
      return {
        profileId: profile.id,
        status: 'drive_inaccessible',
        accessible: false,
        canOpenDirectly: false,
        storageType: 'drive',
        shortLabel: 'Drive · No accesible',
        detailMessage: `La carpeta "${storage.folderName}" en Google Drive no es accesible (puede haber sido movida, eliminada o pertenecer a otra cuenta).`,
        locationLabel,
        checkedAt: nowIso,
      };
    }

    return {
      profileId: profile.id,
      status: 'drive_accessible',
      accessible: true,
      canOpenDirectly: true,
      storageType: 'drive',
      shortLabel: 'Drive accesible',
      detailMessage: `Carpeta en Google Drive accesible desde cualquier dispositivo: ${locationLabel}.`,
      locationLabel,
      checkedAt: nowIso,
    };
  }

  // Local folder storage
  const locationLabel = storage.folderPath || `Local / ${storage.folderName}`;
  const isSameDevice = storage.ownerDeviceId === currentDeviceId;

  if (!isSameDevice || localHandleState === 'other_device') {
    return {
      profileId: profile.id,
      status: 'local_other_device',
      accessible: false,
      canOpenDirectly: false,
      storageType: 'local',
      shortLabel: 'Local · Otro dispositivo',
      detailMessage: `Esta cartera se guardó en la carpeta local "${storage.folderName}" del dispositivo "${storage.ownerDeviceLabel}" y no está disponible desde este dispositivo.`,
      locationLabel,
      checkedAt: nowIso,
    };
  }

  if (localHandleState === 'prompt' || localHandleState === 'missing') {
    return {
      profileId: profile.id,
      status: 'local_needs_permission',
      accessible: false,
      canOpenDirectly: false,
      storageType: 'local',
      shortLabel:
        localHandleState === 'prompt'
          ? 'Local · Autorizar carpeta'
          : 'Local · Carpeta no hallada',
      detailMessage:
        localHandleState === 'prompt'
          ? `Carpeta local en este dispositivo ("${storage.folderName}"). Concede permiso de acceso a la carpeta para abrir o guardar cambios.`
          : `No se encontró el acceso directo a la carpeta local "${storage.folderName}" en este dispositivo. Vuelve a vincular la carpeta.`,
      locationLabel,
      checkedAt: nowIso,
    };
  }

  return {
    profileId: profile.id,
    status: 'local_this_device',
    accessible: true,
    canOpenDirectly: true,
    storageType: 'local',
    shortLabel: 'Local · Este dispositivo',
    detailMessage: `Carpeta local memorizada en este dispositivo (${locationLabel}). Acceso directo disponible aquí; no accesible desde otros dispositivos.`,
    locationLabel,
    checkedAt: nowIso,
  };
}

export function buildRegistryEntryFromProfile(
  profile: PortfolioProfile,
  currentDeviceId: string,
  currentDeviceLabel: string
): CrossDevicePortfolioRegistryEntry {
  const storage = normalizeProfileStorage(profile, currentDeviceId, currentDeviceLabel);
  return {
    profileId: profile.id,
    name: profile.name,
    description: profile.description,
    pinCode: profile.pinCode,
    baseCurrency: profile.baseCurrency,
    createdAt: profile.createdAt,
    positionsCount: profile.positions.length,
    storage,
    updatedAt: profile.updatedAt || new Date().toISOString(),
    revision: profile.revision ?? 1,
  };
}

export function mergeCrossDevicePortfolioRegistries(params: {
  localProfiles: PortfolioProfile[];
  remoteRegistry: CrossDevicePortfolioRegistryEntry[];
  remoteLoadedDriveProfiles: Record<string, PortfolioProfile>;
  currentDeviceId: string;
  currentDeviceLabel: string;
}): PortfolioProfile[] {
  const {
    localProfiles,
    remoteRegistry,
    remoteLoadedDriveProfiles,
    currentDeviceId,
    currentDeviceLabel,
  } = params;

  const byId = new Map<string, PortfolioProfile>();

  // 1. Seed with current device's local profiles (normalized with storage metadata)
  for (const prof of localProfiles) {
    byId.set(prof.id, {
      ...prof,
      storage: normalizeProfileStorage(prof, currentDeviceId, currentDeviceLabel),
    });
  }

  // 2. Merge remote registry entries (from Google Drive appDataFolder)
  for (const entry of remoteRegistry) {
    const existing = byId.get(entry.profileId);

    if (entry.storage.type === 'drive') {
      const loadedFromDrive = remoteLoadedDriveProfiles[entry.profileId];
      if (loadedFromDrive) {
        byId.set(entry.profileId, {
          ...loadedFromDrive,
          storage: {
            ...entry.storage,
            ...(loadedFromDrive.storage ?? {}),
            type: 'drive',
          },
        });
      } else if (existing) {
        byId.set(entry.profileId, {
          ...existing,
          name: entry.name || existing.name,
          description: entry.description || existing.description,
          storage: entry.storage,
        });
      } else {
        byId.set(entry.profileId, {
          id: entry.profileId,
          name: entry.name,
          description: entry.description,
          pinCode: entry.pinCode,
          baseCurrency: entry.baseCurrency,
          createdAt: entry.createdAt,
          positions: [],
          storage: entry.storage,
        });
      }
      continue;
    }

    // Remote entry is a LOCAL portfolio:
    // If it belongs to THIS device and we already have it locally, keep our full local copy.
    if (entry.storage.ownerDeviceId === currentDeviceId && existing) {
      continue;
    }

    // If it belongs to ANOTHER device, register it as a metadata stub so the user sees it
    // with the "Local en otro dispositivo (no disponible)" icon and warning on click!
    if (!existing) {
      byId.set(entry.profileId, {
        id: entry.profileId,
        name: entry.name,
        description: entry.description,
        pinCode: entry.pinCode,
        baseCurrency: entry.baseCurrency,
        createdAt: entry.createdAt,
        positions: [],
        storage: entry.storage,
        remotePositionsCountHint: entry.positionsCount,
      });
    }
  }

  return Array.from(byId.values());
}

export function summarizePortfolioStorageStatuses(
  results: Record<string, PortfolioAccessCheckResult>
): {
  total: number;
  driveAccessible: number;
  localThisDevice: number;
  unavailable: number;
  needsAction: number;
} {
  const list = Object.values(results);
  let driveAccessible = 0;
  let localThisDevice = 0;
  let unavailable = 0;
  let needsAction = 0;

  for (const r of list) {
    if (r.status === 'drive_accessible') driveAccessible += 1;
    else if (r.status === 'local_this_device') localThisDevice += 1;
    else if (r.status === 'local_other_device' || r.status === 'drive_inaccessible') {
      unavailable += 1;
    } else if (r.status === 'drive_needs_auth' || r.status === 'local_needs_permission') {
      needsAction += 1;
    }
  }

  return {
    total: list.length,
    driveAccessible,
    localThisDevice,
    unavailable,
    needsAction,
  };
}
