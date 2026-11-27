import type { FavoriteAsset, PriceAlert } from '../../../types/market';
import type {
  CrossDevicePortfolioRegistryEntry,
  DriveDeletedProfileTombstone,
} from '../../../utils/portfolioStorage';
import type { PortfolioProfile } from '../engine';

export type DriveSyncState =
  | 'disconnected'
  | 'connecting'
  | 'syncing'
  | 'saving'
  | 'synced'
  | 'pending'
  | 'conflict'
  | 'error';

export interface DriveSyncConflict {
  profileId: string;
  profileName: string;
  localProfile: PortfolioProfile;
  remoteProfile: PortfolioProfile;
  localUpdatedAt: string;
  remoteUpdatedAt: string;
}

export interface DriveReconciliationPlan {
  /** Drive entries whose remote version is newer and local has no unpushed edits -> download in parallel */
  toDownload: CrossDevicePortfolioRegistryEntry[];
  /** Local Drive profiles with unpushed edits while remote did not diverge -> upload in background */
  toUpload: PortfolioProfile[];
  /** Local Drive profiles whose remote tombstone is newer -> delete locally */
  toRemoveLocally: string[];
  /** Profiles edited on BOTH this PC and Drive since last sync -> need remote download to compare/confirm */
  potentialConflicts: Array<{
    localProfile: PortfolioProfile;
    remoteEntry: CrossDevicePortfolioRegistryEntry;
  }>;
  /** Whether remote masterPin is strictly newer and should update local */
  applyRemoteMasterPin: string | null;
  /** Whether local masterPin is strictly newer and should be pushed to Drive */
  shouldUploadMasterPin: boolean;
  /** Whether remote favorites should replace local */
  applyRemoteFavorites: FavoriteAsset[] | null;
  /** Whether local favorites should be uploaded */
  shouldUploadFavorites: boolean;
  /** Whether remote alerts should replace local */
  applyRemoteAlerts: PriceAlert[] | null;
  /** Whether local alerts should be uploaded */
  shouldUploadAlerts: boolean;
}

function toTimestampMs(iso?: string | null): number {
  if (!iso) return 0;
  const parsed = Date.parse(iso);
  return Number.isFinite(parsed) ? parsed : 0;
}

export function hasUnsyncedLocalChanges(profile: PortfolioProfile): boolean {
  if (profile.storage?.type !== 'drive') return false;
  if (!profile.storage.driveFileId) return true;
  const rev = profile.revision ?? 1;
  const syncedRev = profile.lastSyncedRevision ?? 0;
  return rev > syncedRev;
}

export function bumpProfileRevision(profile: PortfolioProfile, nowIso = new Date().toISOString()): PortfolioProfile {
  return {
    ...profile,
    updatedAt: nowIso,
    revision: (profile.revision ?? 1) + 1,
  };
}

export function markProfileSynced(profile: PortfolioProfile, syncedAtIso = new Date().toISOString()): PortfolioProfile {
  const rev = profile.revision ?? 1;
  return {
    ...profile,
    updatedAt: profile.updatedAt || syncedAtIso,
    revision: rev,
    lastSyncedRevision: rev,
    storage: profile.storage
      ? {
          ...profile.storage,
          lastSyncedAt: syncedAtIso,
        }
      : profile.storage,
  };
}

export function mergeTombstones(
  local: DriveDeletedProfileTombstone[],
  remote: DriveDeletedProfileTombstone[],
  maxAgeDays = 90
): DriveDeletedProfileTombstone[] {
  const cutoff = Date.now() - maxAgeDays * 86400 * 1000;
  const map = new Map<string, DriveDeletedProfileTombstone>();
  for (const item of [...local, ...remote]) {
    if (toTimestampMs(item.deletedAt) < cutoff) continue;
    const prev = map.get(item.profileId);
    if (!prev || toTimestampMs(item.deletedAt) > toTimestampMs(prev.deletedAt)) {
      map.set(item.profileId, item);
    }
  }
  return Array.from(map.values());
}

/**
 * Pure, deterministic reconciliation planner comparing local app state against the Google Drive registry.
 * Avoids downloading unchanged portfolios so startup checks stay fast.
 */
export function planDriveSyncReconciliation(params: {
  localProfiles: PortfolioProfile[];
  localTombstones: DriveDeletedProfileTombstone[];
  remoteEntries: CrossDevicePortfolioRegistryEntry[];
  remoteTombstones: DriveDeletedProfileTombstone[];
  localMasterPin: string;
  localMasterPinUpdatedAt: string;
  remoteMasterPin?: { value: string; updatedAt: string };
  syncMasterPin: boolean;
  localFavoritesUpdatedAt: string;
  remoteFavorites?: { items: FavoriteAsset[]; updatedAt: string };
  syncFavorites: boolean;
  localAlertsUpdatedAt: string;
  remoteAlerts?: { items: PriceAlert[]; updatedAt: string };
  syncAlerts: boolean;
}): DriveReconciliationPlan {
  const {
    localProfiles,
    localTombstones,
    remoteEntries,
    remoteTombstones,
    localMasterPin,
    localMasterPinUpdatedAt,
    remoteMasterPin,
    syncMasterPin,
    localFavoritesUpdatedAt,
    remoteFavorites,
    syncFavorites,
    localAlertsUpdatedAt,
    remoteAlerts,
    syncAlerts,
  } = params;

  const toDownload: CrossDevicePortfolioRegistryEntry[] = [];
  const toUpload: PortfolioProfile[] = [];
  const toRemoveLocally: string[] = [];
  const potentialConflicts: Array<{
    localProfile: PortfolioProfile;
    remoteEntry: CrossDevicePortfolioRegistryEntry;
  }> = [];

  const localById = new Map<string, PortfolioProfile>();
  for (const p of localProfiles) localById.set(p.id, p);

  const remoteById = new Map<string, CrossDevicePortfolioRegistryEntry>();
  for (const e of remoteEntries) remoteById.set(e.profileId, e);

  const localTombstoneById = new Map(localTombstones.map((t) => [t.profileId, t]));
  const remoteTombstoneById = new Map(remoteTombstones.map((t) => [t.profileId, t]));

  // 1. Inspect all remote Drive entries
  for (const remoteEntry of remoteEntries) {
    if (remoteEntry.storage.type !== 'drive') continue;

    const localTomb = localTombstoneById.get(remoteEntry.profileId);
    if (localTomb && toTimestampMs(localTomb.deletedAt) >= toTimestampMs(remoteEntry.updatedAt)) {
      // Deleted locally more recently than remote entry -> do NOT resurrect
      continue;
    }

    const local = localById.get(remoteEntry.profileId);
    if (!local) {
      // Brand new portfolio from another PC
      toDownload.push(remoteEntry);
      continue;
    }

    const localDirty = hasUnsyncedLocalChanges(local);
    const localSyncedRev = local.lastSyncedRevision ?? 0;
    const remoteRev = remoteEntry.revision ?? 1;
    const localSyncedMs = toTimestampMs(local.storage?.lastSyncedAt);
    const remoteUpdatedMs = toTimestampMs(remoteEntry.updatedAt);

    const remoteChangedSinceLastSync =
      remoteRev > localSyncedRev ||
      (localSyncedMs > 0 && remoteUpdatedMs > localSyncedMs + 1000) ||
      (localSyncedRev === 0 && remoteUpdatedMs > toTimestampMs(local.updatedAt));

    if (localDirty && remoteChangedSinceLastSync) {
      potentialConflicts.push({ localProfile: local, remoteEntry });
    } else if (remoteChangedSinceLastSync && !localDirty) {
      toDownload.push(remoteEntry);
    } else if (localDirty && !remoteChangedSinceLastSync) {
      toUpload.push(local);
    }
  }

  // 2. Inspect local Drive profiles missing from remote registry
  for (const local of localProfiles) {
    if (local.storage?.type !== 'drive') continue;
    if (remoteById.has(local.id)) continue;

    const remoteTomb = remoteTombstoneById.get(local.id);
    if (remoteTomb && toTimestampMs(remoteTomb.deletedAt) >= toTimestampMs(local.updatedAt)) {
      toRemoveLocally.push(local.id);
    } else {
      // Newly created locally (or not yet uploaded) -> upload to Drive
      toUpload.push(local);
    }
  }

  // 3. Reconcile Master PIN
  let applyRemoteMasterPin: string | null = null;
  let shouldUploadMasterPin = false;
  if (syncMasterPin) {
    const localMs = toTimestampMs(localMasterPinUpdatedAt);
    const remoteMs = toTimestampMs(remoteMasterPin?.updatedAt);
    if (remoteMasterPin && remoteMs > localMs && remoteMasterPin.value !== localMasterPin) {
      applyRemoteMasterPin = remoteMasterPin.value;
    } else if (!remoteMasterPin || localMs > remoteMs) {
      shouldUploadMasterPin = true;
    }
  }

  // 4. Reconcile Favorites (optional)
  let applyRemoteFavorites: FavoriteAsset[] | null = null;
  let shouldUploadFavorites = false;
  if (syncFavorites) {
    const localMs = toTimestampMs(localFavoritesUpdatedAt);
    const remoteMs = toTimestampMs(remoteFavorites?.updatedAt);
    if (remoteFavorites && remoteMs > localMs) {
      applyRemoteFavorites = remoteFavorites.items;
    } else if (!remoteFavorites || localMs > remoteMs) {
      shouldUploadFavorites = true;
    }
  }

  // 5. Reconcile Alerts (optional)
  let applyRemoteAlerts: PriceAlert[] | null = null;
  let shouldUploadAlerts = false;
  if (syncAlerts) {
    const localMs = toTimestampMs(localAlertsUpdatedAt);
    const remoteMs = toTimestampMs(remoteAlerts?.updatedAt);
    if (remoteAlerts && remoteMs > localMs) {
      applyRemoteAlerts = remoteAlerts.items;
    } else if (!remoteAlerts || localMs > remoteMs) {
      shouldUploadAlerts = true;
    }
  }

  return {
    toDownload,
    toUpload,
    toRemoveLocally,
    potentialConflicts,
    applyRemoteMasterPin,
    shouldUploadMasterPin,
    applyRemoteFavorites,
    shouldUploadFavorites,
    applyRemoteAlerts,
    shouldUploadAlerts,
  };
}

/**
 * Checks whether two profiles have materially identical content (ignoring sync timestamps/revisions).
 */
export function arePortfolioContentsEqual(a: PortfolioProfile, b: PortfolioProfile): boolean {
  return (
    a.name === b.name &&
    a.description === b.description &&
    a.pinCode === b.pinCode &&
    a.baseCurrency === b.baseCurrency &&
    JSON.stringify(a.positions) === JSON.stringify(b.positions)
  );
}

/**
 * Builds the resulting profile(s) for a user's conflict resolution choice.
 */
export function resolveDriveConflictChoice(
  conflict: DriveSyncConflict,
  choice: 'local' | 'remote' | 'both',
  nowIso = new Date().toISOString()
): {
  primaryProfile: PortfolioProfile;
  extraCopyProfile?: PortfolioProfile;
  needsUploadPrimary: boolean;
} {
  const maxRev = Math.max(conflict.localProfile.revision ?? 1, conflict.remoteProfile.revision ?? 1);

  if (choice === 'remote') {
    const syncedRemote: PortfolioProfile = {
      ...conflict.remoteProfile,
      revision: maxRev,
      lastSyncedRevision: maxRev,
      storage: conflict.remoteProfile.storage
        ? { ...conflict.remoteProfile.storage, lastSyncedAt: nowIso }
        : conflict.localProfile.storage,
    };
    return { primaryProfile: syncedRemote, needsUploadPrimary: false };
  }

  if (choice === 'local') {
    const bumpedLocal: PortfolioProfile = {
      ...conflict.localProfile,
      updatedAt: nowIso,
      revision: maxRev + 1,
      lastSyncedRevision: maxRev,
      storage: {
        ...(conflict.remoteProfile.storage ?? conflict.localProfile.storage!),
        folderName: conflict.localProfile.name,
      },
    };
    return { primaryProfile: bumpedLocal, needsUploadPrimary: true };
  }

  // 'both': keep Drive version on original ID, create a brand-new Drive copy from local edits
  const syncedRemote: PortfolioProfile = {
    ...conflict.remoteProfile,
    revision: maxRev,
    lastSyncedRevision: maxRev,
    storage: conflict.remoteProfile.storage
      ? { ...conflict.remoteProfile.storage, lastSyncedAt: nowIso }
      : conflict.localProfile.storage,
  };
  const copyId = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const extraCopy: PortfolioProfile = {
    ...conflict.localProfile,
    id: copyId,
    name: `${conflict.localProfile.name} (Copia local)`,
    createdAt: nowIso.slice(0, 10),
    updatedAt: nowIso,
    revision: 1,
    lastSyncedRevision: 0,
    storage: conflict.localProfile.storage
      ? {
          ...conflict.localProfile.storage,
          driveFolderId: undefined,
          driveFileId: undefined,
          folderName: `${conflict.localProfile.name} (Copia local)`,
        }
      : undefined,
  };

  return {
    primaryProfile: syncedRemote,
    extraCopyProfile: extraCopy,
    needsUploadPrimary: false,
  };
}
