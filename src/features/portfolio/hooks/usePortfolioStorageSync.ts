import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { readJsonStorage, writeJsonStorage } from '../../../shared/utils/storage';
import type { FavoriteAsset, PriceAlert } from '../../../types/market';
import {
  fetchDesktopDriveProfile,
  fetchDesktopDriveStatus,
  fetchDesktopDriveWorkspace,
  saveDesktopDriveProfile,
  saveDesktopDriveWorkspace,
  trashDesktopDriveFolder,
  type DesktopDriveMount,
} from '../../../utils/desktopDriveSyncClient';
import {
  checkDriveFolderAccessible,
  ensureDriveFolder,
  ensureRootDriveFolder,
  findPortfolioFileInDriveFolder,
  getCachedDriveAccessToken,
  getCurrentGoogleUser,
  initGoogleDriveAuth,
  loadDriveWorkspaceRegistry,
  loadPortfolioFileFromDrive,
  renameDriveFileOrFolder,
  saveDriveWorkspaceRegistry,
  savePortfolioFileToDrive,
  signInWithGoogleDrive,
  signOutGoogleDrive,
  trashDriveFileOrFolder,
  trySilentDriveSignIn,
} from '../../../utils/googleDriveService';
import {
  checkLocalStorageAccess,
  getCurrentDeviceIdentity,
  pickSystemLocalFolder,
  removePortfolioFromLocalFolder,
  requestLocalHandlePermission,
  writePortfolioToLocalFolder,
} from '../../../utils/localFolderService';
import {
  buildPortfolioFileName,
  buildRegistryEntryFromProfile,
  DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  evaluatePortfolioAccessStatus,
  normalizeProfileStorage,
  sanitizeFolderSegment,
  summarizePortfolioStorageStatuses,
  type DriveDeletedProfileTombstone,
  type DriveRootFolderConfig,
  type DriveSyncPreferences,
  type PortfolioAccessCheckResult,
  type PortfolioStorageLocation,
} from '../../../utils/portfolioStorage';
import type { PortfolioBaseCurrency, PortfolioProfile } from '../engine';
import {
  arePortfolioContentsEqual,
  hasUnsyncedLocalChanges,
  markProfileSynced,
  mergeTombstones,
  planDriveSyncReconciliation,
  resolveDriveConflictChoice,
  type DriveSyncConflict,
  type DriveSyncState,
} from '../sync/driveSyncEngine';

const STORAGE_DRIVE_PREFS = 'meridian_drive_sync_prefs_v1';
const STORAGE_DRIVE_TOMBSTONES = 'meridian_drive_tombstones_v1';
const BACKGROUND_SYNC_DEBOUNCE_MS = 900;

const DEFAULT_SYNC_PREFS: DriveSyncPreferences = {
  autoConnectOnStartup: false,
  lastAccountEmail: null,
  rootFolder: null,
  desktopRootPath: null,
  desktopRelativeFolder: DEFAULT_DRIVE_ROOT_FOLDER_NAME,
  syncMasterPin: true,
  syncFavorites: false,
  syncAlerts: false,
};

export type DriveConnectionMode = 'none' | 'desktop' | 'oauth';

export interface UsePortfolioStorageSyncParams {
  profiles: PortfolioProfile[];
  onSaveProfiles: React.Dispatch<React.SetStateAction<PortfolioProfile[]>>;
  masterPin: string;
  masterPinUpdatedAt: string;
  onApplySyncedMasterPin: (pin: string, updatedAt: string) => void;
  favorites: FavoriteAsset[];
  favoritesUpdatedAt: string;
  onApplySyncedFavorites: (items: FavoriteAsset[], updatedAt: string) => void;
  alerts: PriceAlert[];
  alertsUpdatedAt: string;
  onApplySyncedAlerts: (items: PriceAlert[], updatedAt: string) => void;
}

export function usePortfolioStorageSync({
  profiles,
  onSaveProfiles,
  masterPin,
  masterPinUpdatedAt,
  onApplySyncedMasterPin,
  favorites,
  favoritesUpdatedAt,
  onApplySyncedFavorites,
  alerts,
  alertsUpdatedAt,
  onApplySyncedAlerts,
}: UsePortfolioStorageSyncParams) {
  const currentDevice = useMemo(() => getCurrentDeviceIdentity(), []);

  const [syncPrefs, setSyncPrefs] = useState<DriveSyncPreferences>(() => ({
    ...DEFAULT_SYNC_PREFS,
    ...readJsonStorage<Partial<DriveSyncPreferences>>(STORAGE_DRIVE_PREFS, {}),
  }));

  const [tombstones, setTombstones] = useState<DriveDeletedProfileTombstone[]>(() =>
    readJsonStorage<DriveDeletedProfileTombstone[]>(STORAGE_DRIVE_TOMBSTONES, [])
  );

  const [driveMode, setDriveMode] = useState<DriveConnectionMode>(() =>
    getCachedDriveAccessToken() ? 'oauth' : 'none'
  );
  const [desktopMounts, setDesktopMounts] = useState<DesktopDriveMount[]>([]);
  const [desktopResolvedPath, setDesktopResolvedPath] = useState<string | null>(null);

  const [isDriveConnected, setIsDriveConnected] = useState<boolean>(() =>
    Boolean(getCachedDriveAccessToken())
  );
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(
    () => getCurrentGoogleUser()?.email ?? syncPrefs.lastAccountEmail ?? null
  );
  const [isSigningInDrive, setIsSigningInDrive] = useState(false);
  const [driveAuthError, setDriveAuthError] = useState<string | null>(null);
  const [isCheckingAccess, setIsCheckingAccess] = useState(false);
  const [accessByProfileId, setAccessByProfileId] = useState<
    Record<string, PortfolioAccessCheckResult>
  >({});
  const [dirtyDriveProfileIds, setDirtyDriveProfileIds] = useState<Record<string, boolean>>({});
  const [storageFeedback, setStorageFeedback] = useState<string | null>(null);

  const [syncState, setSyncState] = useState<DriveSyncState>(() =>
    getCachedDriveAccessToken() ? 'synced' : 'disconnected'
  );
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<DriveSyncConflict[]>([]);
  const [isDriveSettingsOpen, setIsDriveSettingsOpen] = useState(false);

  // Refs for fresh values inside async background callbacks
  const profilesRef = useRef(profiles);
  profilesRef.current = profiles;

  const syncPrefsRef = useRef(syncPrefs);
  syncPrefsRef.current = syncPrefs;

  const tombstonesRef = useRef(tombstones);
  tombstonesRef.current = tombstones;

  const driveModeRef = useRef(driveMode);
  driveModeRef.current = driveMode;

  const masterPinRef = useRef(masterPin);
  masterPinRef.current = masterPin;
  const masterPinUpdatedAtRef = useRef(masterPinUpdatedAt);
  masterPinUpdatedAtRef.current = masterPinUpdatedAt;

  const favoritesRef = useRef(favorites);
  favoritesRef.current = favorites;
  const favoritesUpdatedAtRef = useRef(favoritesUpdatedAt);
  favoritesUpdatedAtRef.current = favoritesUpdatedAt;

  const alertsRef = useRef(alerts);
  alertsRef.current = alerts;
  const alertsUpdatedAtRef = useRef(alertsUpdatedAt);
  alertsUpdatedAtRef.current = alertsUpdatedAt;

  const isDriveConnectedRef = useRef(isDriveConnected);
  isDriveConnectedRef.current = isDriveConnected;

  const pendingUploadIdsRef = useRef<Set<string>>(new Set());
  const pendingRegistrySyncRef = useRef(false);
  const debounceTimerRef = useRef<number | null>(null);
  const isFlushingRef = useRef(false);
  const suppressWorkspaceWatchRef = useRef(false);
  const startupAttemptedRef = useRef(false);

  useEffect(() => {
    writeJsonStorage(STORAGE_DRIVE_PREFS, syncPrefs);
  }, [syncPrefs]);

  useEffect(() => {
    writeJsonStorage(STORAGE_DRIVE_TOMBSTONES, tombstones);
  }, [tombstones]);

  // Normalize legacy profiles without storage metadata
  useEffect(() => {
    const needsNorm = profiles.some((p) => !p.storage || !p.storage.ownerDeviceId);
    if (!needsNorm) return;
    onSaveProfiles((prev) =>
      prev.map((p) =>
        p.storage && p.storage.ownerDeviceId
          ? p
          : {
              ...p,
              storage: normalizeProfileStorage(
                p,
                currentDevice.deviceId,
                currentDevice.deviceLabel
              ),
            }
      )
    );
  }, [profiles, onSaveProfiles, currentDevice]);

  // Listen to Firebase auth state (only affects OAuth mode, never disconnects Desktop Drive mode)
  useEffect(() => {
    const unsubscribe = initGoogleDriveAuth(
      (user) => {
        if (driveModeRef.current === 'desktop') return;
        driveModeRef.current = 'oauth';
        setDriveMode('oauth');
        isDriveConnectedRef.current = true;
        setIsDriveConnected(true);
        setDriveUserEmail(user.email ?? user.displayName ?? 'Google Drive');
      },
      () => {
        if (driveModeRef.current === 'desktop') return;
        if (!getCachedDriveAccessToken()) {
          driveModeRef.current = 'none';
          setDriveMode('none');
          isDriveConnectedRef.current = false;
          setIsDriveConnected(false);
          setSyncState('disconnected');
        }
      }
    );
    return unsubscribe;
  }, []);

  // Warn before closing tab ONLY while background uploads are actively pending
  useEffect(() => {
    const hasPending =
      Object.keys(dirtyDriveProfileIds).length > 0 ||
      syncState === 'saving' ||
      pendingUploadIdsRef.current.size > 0;
    if (!hasPending) return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = '';
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirtyDriveProfileIds, syncState]);

  const verifyAllPortfoliosAccessibility = useCallback(
    async (targetProfiles?: PortfolioProfile[], driveReadyOverride?: boolean) => {
      const list = targetProfiles ?? profilesRef.current;
      const driveReady = driveReadyOverride ?? isDriveConnectedRef.current;

      if (list.length === 0) {
        setAccessByProfileId({});
        return;
      }

      setIsCheckingAccess(true);
      const results: Record<string, PortfolioAccessCheckResult> = {};
      await Promise.all(
        list.map(async (prof) => {
          const st = normalizeProfileStorage(
            prof,
            currentDevice.deviceId,
            currentDevice.deviceLabel
          );
          if (st.type === 'drive') {
            if (!driveReady) {
              results[prof.id] = {
                ...evaluatePortfolioAccessStatus({
                  profile: prof,
                  currentDeviceId: currentDevice.deviceId,
                  currentDeviceLabel: currentDevice.deviceLabel,
                  isDriveConnected: true,
                  driveFolderAccessible: true,
                }),
                status: 'drive_needs_auth',
                accessible: true, // Local-first: keep cached copy openable immediately
                canOpenDirectly: true,
                shortLabel: 'Drive · Reconectar',
                detailMessage: `Copia local lista. Conecta Google Drive para sincronizar "${st.folderName}".`,
              };
              return;
            }

            // Desktop Google Drive mode: synced locally via Google Drive for Desktop -> instant accessible!
            if (driveModeRef.current === 'desktop' || !st.driveFolderId) {
              results[prof.id] = evaluatePortfolioAccessStatus({
                profile: prof,
                currentDeviceId: currentDevice.deviceId,
                currentDeviceLabel: currentDevice.deviceLabel,
                isDriveConnected: true,
                driveFolderAccessible: true,
              });
              return;
            }

            try {
              const check = await checkDriveFolderAccessible(st.driveFolderId);
              results[prof.id] = evaluatePortfolioAccessStatus({
                profile: prof,
                currentDeviceId: currentDevice.deviceId,
                currentDeviceLabel: currentDevice.deviceLabel,
                isDriveConnected: true,
                driveFolderAccessible: check.accessible,
              });
            } catch (err: unknown) {
              if (
                err instanceof Error &&
                (err.message === 'AUTH_REQUIRED' || err.message === 'AUTH_EXPIRED')
              ) {
                isDriveConnectedRef.current = false;
                setIsDriveConnected(false);
                setSyncState('disconnected');
              }
              results[prof.id] = {
                ...evaluatePortfolioAccessStatus({
                  profile: prof,
                  currentDeviceId: currentDevice.deviceId,
                  currentDeviceLabel: currentDevice.deviceLabel,
                  isDriveConnected: true,
                  driveFolderAccessible: true,
                }),
                status: 'drive_needs_auth',
                accessible: true,
                canOpenDirectly: true,
              };
            }
            return;
          }

          const localState = await checkLocalStorageAccess(st, currentDevice.deviceId);
          results[prof.id] = evaluatePortfolioAccessStatus({
            profile: prof,
            currentDeviceId: currentDevice.deviceId,
            currentDeviceLabel: currentDevice.deviceLabel,
            isDriveConnected: driveReady,
            localHandleState: localState,
          });
        })
      );

      setAccessByProfileId(results);
      setIsCheckingAccess(false);
    },
    [currentDevice]
  );

  const profileAccessFingerprint = useMemo(
    () =>
      profiles
        .map(
          (p) =>
            `${p.id}:${p.storage?.type ?? 'local'}:${p.storage?.driveFolderId ?? ''}:${
              p.storage?.folderName ?? ''
            }:${p.storage?.ownerDeviceId ?? ''}`
        )
        .join('|'),
    [profiles]
  );

  useEffect(() => {
    void verifyAllPortfoliosAccessibility(profilesRef.current, isDriveConnected);
  }, [profileAccessFingerprint, isDriveConnected, verifyAllPortfoliosAccessibility]);

  const buildCurrentWorkspaceRegistryPayload = useCallback(
    (
      allProfiles: PortfolioProfile[],
      rootFolder: DriveRootFolderConfig | null,
      allTombstones: DriveDeletedProfileTombstone[]
    ) => {
      const prefs = syncPrefsRef.current;
      const entries = allProfiles.map((p) =>
        buildRegistryEntryFromProfile(p, currentDevice.deviceId, currentDevice.deviceLabel)
      );
      return {
        rootFolder,
        entries,
        deletedProfiles: allTombstones,
        masterPin: prefs.syncMasterPin
          ? {
              value: masterPinRef.current,
              updatedAt: masterPinUpdatedAtRef.current || new Date().toISOString(),
            }
          : undefined,
        favorites: prefs.syncFavorites
          ? {
              items: favoritesRef.current,
              updatedAt: favoritesUpdatedAtRef.current || new Date().toISOString(),
            }
          : undefined,
        alerts: prefs.syncAlerts
          ? {
              items: alertsRef.current,
              updatedAt: alertsUpdatedAtRef.current || new Date().toISOString(),
            }
          : undefined,
      };
    },
    [currentDevice]
  );

  const uploadSingleProfileDesktop = useCallback(
    async (profile: PortfolioProfile): Promise<PortfolioProfile> => {
      const prefs = syncPrefsRef.current;
      const st = normalizeProfileStorage(
        profile,
        currentDevice.deviceId,
        currentDevice.deviceLabel
      );
      const saved = await saveDesktopDriveProfile({
        rootPath: prefs.desktopRootPath,
        relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
        profile,
        previousFolderName: st.folderName,
      });

      return markProfileSynced(
        {
          ...profile,
          updatedAt: profile.updatedAt || saved.savedAt,
          revision: profile.revision ?? 1,
          storage: {
            ...st,
            type: 'drive',
            folderName: saved.folderName,
            folderPath: saved.folderPath,
            fileName: saved.fileName,
            driveFolderId: saved.folderName,
            driveFileId: saved.fileName,
            lastSyncedAt: saved.savedAt,
          },
        },
        saved.savedAt
      );
    },
    [currentDevice]
  );

  const uploadSingleProfileOAuth = useCallback(
    async (
      profile: PortfolioProfile,
      rootFolder: DriveRootFolderConfig
    ): Promise<PortfolioProfile> => {
      const desiredFolderName = sanitizeFolderSegment(profile.name) || 'Cartera';
      const st = normalizeProfileStorage(
        profile,
        currentDevice.deviceId,
        currentDevice.deviceLabel
      );

      let driveFolderId = st.driveFolderId;
      let folderPath = `${rootFolder.path} / ${desiredFolderName}`;

      if (!driveFolderId) {
        const createdFolder = await ensureDriveFolder(desiredFolderName, rootFolder.id);
        driveFolderId = createdFolder.id;
        folderPath = `${rootFolder.path} / ${createdFolder.name}`;
      } else if (st.folderName && sanitizeFolderSegment(st.folderName) !== desiredFolderName) {
        try {
          await renameDriveFileOrFolder(driveFolderId, desiredFolderName);
        } catch {
          // Non-fatal
        }
      }

      const fileName = st.fileName || buildPortfolioFileName(profile.name, profile.id);
      const nowIso = new Date().toISOString();
      const preparedProfile: PortfolioProfile = {
        ...profile,
        updatedAt: profile.updatedAt || nowIso,
        revision: profile.revision ?? 1,
        storage: {
          ...st,
          type: 'drive',
          folderName: desiredFolderName,
          folderPath,
          fileName,
          driveFolderId,
          driveAccountEmail: driveUserEmail ?? st.driveAccountEmail,
          lastSyncedAt: nowIso,
        },
      };

      const saved = await savePortfolioFileToDrive({
        profile: preparedProfile,
        folderId: driveFolderId,
        fileName,
        existingFileId: st.driveFileId,
      });

      return markProfileSynced(
        {
          ...preparedProfile,
          storage: {
            ...preparedProfile.storage!,
            driveFileId: saved.fileId,
            fileName: saved.fileName || fileName,
            lastSyncedAt: saved.modifiedTime || nowIso,
          },
        },
        saved.modifiedTime || nowIso
      );
    },
    [currentDevice, driveUserEmail]
  );

  const flushBackgroundQueue = useCallback(async () => {
    if (!isDriveConnectedRef.current || isFlushingRef.current) return;

    const idsToUpload = Array.from(pendingUploadIdsRef.current);
    const needsRegistry = pendingRegistrySyncRef.current;
    if (idsToUpload.length === 0 && !needsRegistry) return;

    isFlushingRef.current = true;
    setSyncState('saving');

    try {
      const targets = idsToUpload
        .map((id) => profilesRef.current.find((p) => p.id === id))
        .filter((p): p is PortfolioProfile => Boolean(p && p.storage?.type === 'drive'));

      const uploadedById = new Map<string, PortfolioProfile>();

      if (driveModeRef.current === 'desktop') {
        if (targets.length > 0) {
          const results = await Promise.allSettled(
            targets.map((prof) => uploadSingleProfileDesktop(prof))
          );
          for (let i = 0; i < results.length; i++) {
            const res = results[i];
            const original = targets[i];
            if (res.status === 'fulfilled') {
              uploadedById.set(original.id, res.value);
              pendingUploadIdsRef.current.delete(original.id);
            }
          }
        }

        for (const id of idsToUpload) {
          if (!profilesRef.current.some((p) => p.id === id)) {
            pendingUploadIdsRef.current.delete(id);
          }
        }

        let latestProfiles = profilesRef.current;
        if (uploadedById.size > 0) {
          latestProfiles = profilesRef.current.map((p) => {
            const synced = uploadedById.get(p.id);
            if (!synced) return p;
            if ((p.revision ?? 1) > (synced.revision ?? 1)) {
              return { ...p, storage: synced.storage, lastSyncedRevision: synced.lastSyncedRevision };
            }
            return synced;
          });
          onSaveProfiles(latestProfiles);
        }

        const prefs = syncPrefsRef.current;
        const payload = buildCurrentWorkspaceRegistryPayload(
          latestProfiles,
          prefs.rootFolder,
          tombstonesRef.current
        );
        pendingRegistrySyncRef.current = false;
        const wsRes = await saveDesktopDriveWorkspace({
          rootPath: prefs.desktopRootPath,
          relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
          workspace: {
            entries: payload.entries,
            deletedProfiles: payload.deletedProfiles,
            masterPin: payload.masterPin,
            favorites: payload.favorites,
            alerts: payload.alerts,
          },
        });
        setDesktopResolvedPath(wsRes.rootPath);
      } else {
        // OAuth web Drive API path
        const rootFolder = await ensureRootDriveFolder(syncPrefsRef.current.rootFolder);
        if (
          !syncPrefsRef.current.rootFolder ||
          syncPrefsRef.current.rootFolder.id !== rootFolder.id ||
          syncPrefsRef.current.rootFolder.path !== rootFolder.path
        ) {
          setSyncPrefs((prev) => ({ ...prev, rootFolder }));
        }

        if (targets.length > 0) {
          const results = await Promise.allSettled(
            targets.map((prof) => uploadSingleProfileOAuth(prof, rootFolder))
          );
          for (let i = 0; i < results.length; i++) {
            const res = results[i];
            const original = targets[i];
            if (res.status === 'fulfilled') {
              uploadedById.set(original.id, res.value);
              pendingUploadIdsRef.current.delete(original.id);
            } else if (
              res.reason instanceof Error &&
              (res.reason.message === 'AUTH_REQUIRED' || res.reason.message === 'AUTH_EXPIRED')
            ) {
              throw res.reason;
            }
          }
        }

        for (const id of idsToUpload) {
          if (!profilesRef.current.some((p) => p.id === id)) {
            pendingUploadIdsRef.current.delete(id);
          }
        }

        let latestProfiles = profilesRef.current;
        if (uploadedById.size > 0) {
          latestProfiles = profilesRef.current.map((p) => {
            const synced = uploadedById.get(p.id);
            if (!synced) return p;
            if ((p.revision ?? 1) > (synced.revision ?? 1)) {
              return { ...p, storage: synced.storage, lastSyncedRevision: synced.lastSyncedRevision };
            }
            return synced;
          });
          onSaveProfiles(latestProfiles);
        }

        pendingRegistrySyncRef.current = false;
        await saveDriveWorkspaceRegistry(
          buildCurrentWorkspaceRegistryPayload(latestProfiles, rootFolder, tombstonesRef.current)
        );
      }

      setDirtyDriveProfileIds((prev) => {
        const next = { ...prev };
        for (const id of uploadedById.keys()) {
          const cur = profilesRef.current.find((p) => p.id === id);
          if (!cur || !hasUnsyncedLocalChanges(cur)) {
            delete next[id];
          }
        }
        return next;
      });

      setLastSyncedAt(new Date().toISOString());
      setDriveAuthError(null);
      setSyncState(pendingUploadIdsRef.current.size > 0 ? 'pending' : 'synced');
    } catch (err: unknown) {
      if (
        err instanceof Error &&
        (err.message === 'AUTH_REQUIRED' || err.message === 'AUTH_EXPIRED')
      ) {
        isDriveConnectedRef.current = false;
        setIsDriveConnected(false);
        setSyncState('disconnected');
        setDriveAuthError(
          'Sesión de Google Drive expirada. Conecta de nuevo para sincronizar los cambios pendientes.'
        );
      } else {
        setSyncState('error');
        setDriveAuthError(
          err instanceof Error
            ? err.message
            : 'Error sincronizando en segundo plano con Google Drive.'
        );
      }
    } finally {
      isFlushingRef.current = false;
      if (
        isDriveConnectedRef.current &&
        (pendingUploadIdsRef.current.size > 0 || pendingRegistrySyncRef.current)
      ) {
        if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = window.setTimeout(() => {
          void flushBackgroundQueue();
        }, BACKGROUND_SYNC_DEBOUNCE_MS);
      }
    }
  }, [
    buildCurrentWorkspaceRegistryPayload,
    onSaveProfiles,
    uploadSingleProfileDesktop,
    uploadSingleProfileOAuth,
  ]);

  const scheduleBackgroundSync = useCallback(
    (profileId?: string, immediate = false) => {
      if (profileId) {
        pendingUploadIdsRef.current.add(profileId);
        setDirtyDriveProfileIds((prev) => ({ ...prev, [profileId]: true }));
      }
      pendingRegistrySyncRef.current = true;

      if (!isDriveConnectedRef.current) {
        setSyncState('pending');
        return;
      }

      setSyncState((prev) => (prev === 'saving' ? 'saving' : 'pending'));
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = window.setTimeout(
        () => {
          void flushBackgroundQueue();
        },
        immediate ? 50 : BACKGROUND_SYNC_DEBOUNCE_MS
      );
    },
    [flushBackgroundQueue]
  );

  /**
   * Full bidirectional sync check (works identically for Desktop Google Drive mount AND Web OAuth).
   */
  const syncFromGoogleDrive = useCallback(
    async (silentIfNoChanges = false) => {
      if (!isDriveConnectedRef.current && !getCachedDriveAccessToken()) return;
      setSyncState('syncing');
      setDriveAuthError(null);

      try {
        let rootFolder: DriveRootFolderConfig;
        let remoteEntries: ReturnType<typeof buildRegistryEntryFromProfile>[] = [];
        let remoteTombstones: DriveDeletedProfileTombstone[] = [];
        let remoteMasterPin: { value: string; updatedAt: string } | undefined;
        let remoteFavorites: { items: FavoriteAsset[]; updatedAt: string } | undefined;
        let remoteAlerts: { items: PriceAlert[]; updatedAt: string } | undefined;
        let hadRemoteRegistry = false;

        if (driveModeRef.current === 'desktop') {
          const prefs = syncPrefsRef.current;
          const ws = await fetchDesktopDriveWorkspace({
            rootPath: prefs.desktopRootPath,
            relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
          });
          setDesktopResolvedPath(ws.rootPath);
          rootFolder = {
            id: ws.rootPath,
            name: ws.rootName,
            path: ws.rootPath,
          };
          remoteEntries = ws.workspace.entries ?? [];
          remoteTombstones = ws.workspace.deletedProfiles ?? [];
          remoteMasterPin = ws.workspace.masterPin;
          remoteFavorites = ws.workspace.favorites;
          remoteAlerts = ws.workspace.alerts;
          hadRemoteRegistry =
            ws.workspace.updatedAt !== new Date(0).toISOString() || remoteEntries.length > 0;
        } else {
          const remoteRegistry = await loadDriveWorkspaceRegistry();
          const preferredRoot = remoteRegistry?.rootFolder ?? syncPrefsRef.current.rootFolder;
          rootFolder = await ensureRootDriveFolder(preferredRoot);
          remoteEntries = remoteRegistry?.entries ?? [];
          remoteTombstones = remoteRegistry?.deletedProfiles ?? [];
          remoteMasterPin = remoteRegistry?.masterPin;
          remoteFavorites = remoteRegistry?.favorites;
          remoteAlerts = remoteRegistry?.alerts;
          hadRemoteRegistry = Boolean(remoteRegistry);
        }

        if (
          !syncPrefsRef.current.rootFolder ||
          syncPrefsRef.current.rootFolder.id !== rootFolder.id ||
          syncPrefsRef.current.rootFolder.path !== rootFolder.path
        ) {
          setSyncPrefs((prev) => ({ ...prev, rootFolder }));
        }

        const mergedTombstones = mergeTombstones(tombstonesRef.current, remoteTombstones);
        setTombstones(mergedTombstones);

        const plan = planDriveSyncReconciliation({
          localProfiles: profilesRef.current,
          localTombstones: tombstonesRef.current,
          remoteEntries,
          remoteTombstones,
          localMasterPin: masterPinRef.current,
          localMasterPinUpdatedAt: masterPinUpdatedAtRef.current,
          remoteMasterPin,
          syncMasterPin: syncPrefsRef.current.syncMasterPin,
          localFavoritesUpdatedAt: favoritesUpdatedAtRef.current,
          remoteFavorites,
          syncFavorites: syncPrefsRef.current.syncFavorites,
          localAlertsUpdatedAt: alertsUpdatedAtRef.current,
          remoteAlerts,
          syncAlerts: syncPrefsRef.current.syncAlerts,
        });

        suppressWorkspaceWatchRef.current = true;
        try {
          if (plan.applyRemoteMasterPin && remoteMasterPin) {
            onApplySyncedMasterPin(plan.applyRemoteMasterPin, remoteMasterPin.updatedAt);
          }
          if (plan.applyRemoteFavorites && remoteFavorites) {
            onApplySyncedFavorites(plan.applyRemoteFavorites, remoteFavorites.updatedAt);
          }
          if (plan.applyRemoteAlerts && remoteAlerts) {
            onApplySyncedAlerts(plan.applyRemoteAlerts, remoteAlerts.updatedAt);
          }
        } finally {
          window.setTimeout(() => {
            suppressWorkspaceWatchRef.current = false;
          }, 0);
        }

        const entriesToFetch = [
          ...plan.toDownload,
          ...plan.potentialConflicts.map((c) => c.remoteEntry),
        ];

        const loadedRemoteById = new Map<string, PortfolioProfile>();
        if (entriesToFetch.length > 0) {
          await Promise.all(
            entriesToFetch.map(async (entry) => {
              try {
                let loaded: PortfolioProfile | null = null;
                if (driveModeRef.current === 'desktop') {
                  const prefs = syncPrefsRef.current;
                  loaded = await fetchDesktopDriveProfile({
                    rootPath: prefs.desktopRootPath,
                    relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
                    folderName: entry.storage.folderName || entry.name,
                    fileName: entry.storage.fileName,
                  });
                } else if (entry.storage.driveFolderId) {
                  const fileId =
                    entry.storage.driveFileId ||
                    (await findPortfolioFileInDriveFolder(
                      entry.storage.driveFolderId,
                      entry.profileId,
                      entry.storage.fileName
                    ));
                  if (fileId) {
                    loaded = await loadPortfolioFileFromDrive(fileId);
                  }
                }

                if (loaded) {
                  const syncedRemote = markProfileSynced(
                    {
                      ...loaded,
                      updatedAt: entry.updatedAt || loaded.updatedAt,
                      revision: Math.max(entry.revision ?? 1, loaded.revision ?? 1),
                      storage: {
                        ...entry.storage,
                        ...(loaded.storage ?? {}),
                        type: 'drive',
                      },
                    },
                    entry.updatedAt || new Date().toISOString()
                  );
                  loadedRemoteById.set(entry.profileId, syncedRemote);
                }
              } catch {
                // Skip broken file
              }
            })
          );
        }

        const realConflicts: DriveSyncConflict[] = [];
        for (const item of plan.potentialConflicts) {
          const remoteProf = loadedRemoteById.get(item.localProfile.id);
          if (!remoteProf) continue;
          if (arePortfolioContentsEqual(item.localProfile, remoteProf)) {
            loadedRemoteById.set(item.localProfile.id, remoteProf);
          } else {
            loadedRemoteById.delete(item.localProfile.id);
            realConflicts.push({
              profileId: item.localProfile.id,
              profileName: item.localProfile.name,
              localProfile: item.localProfile,
              remoteProfile: remoteProf,
              localUpdatedAt: item.localProfile.updatedAt || item.localProfile.createdAt,
              remoteUpdatedAt: remoteProf.updatedAt || remoteProf.createdAt,
            });
          }
        }
        setConflicts(realConflicts);

        const removeSet = new Set(plan.toRemoveLocally);
        let nextProfiles = profilesRef.current.filter((p) => !removeSet.has(p.id));
        const existingIds = new Set(nextProfiles.map((p) => p.id));

        nextProfiles = nextProfiles.map((p) => loadedRemoteById.get(p.id) ?? p);
        for (const [id, remoteProf] of loadedRemoteById.entries()) {
          if (!existingIds.has(id)) {
            nextProfiles.push(remoteProf);
          }
        }

        const downloadedCount = loadedRemoteById.size;
        const removedCount = plan.toRemoveLocally.length;
        if (downloadedCount > 0 || removedCount > 0) {
          onSaveProfiles(nextProfiles);
        }

        for (const prof of plan.toUpload) {
          pendingUploadIdsRef.current.add(prof.id);
        }

        const shouldPushRegistry =
          plan.toUpload.length > 0 ||
          plan.shouldUploadMasterPin ||
          plan.shouldUploadFavorites ||
          plan.shouldUploadAlerts ||
          !hadRemoteRegistry;

        if (shouldPushRegistry) {
          pendingRegistrySyncRef.current = true;
          await flushBackgroundQueue();
        } else {
          setLastSyncedAt(new Date().toISOString());
          setSyncState(realConflicts.length > 0 ? 'conflict' : 'synced');
        }

        await verifyAllPortfoliosAccessibility(nextProfiles, true);

        if (!silentIfNoChanges) {
          if (realConflicts.length > 0) {
            setStorageFeedback(
              `Sincronización completada con ${realConflicts.length} conflicto(s) pendiente(s) de resolver.`
            );
          } else if (downloadedCount > 0 || plan.toUpload.length > 0 || removedCount > 0) {
            setStorageFeedback(
              `Google Drive sincronizado (${rootFolder.path}): ${downloadedCount} descargada(s), ${plan.toUpload.length} subida(s).`
            );
          } else {
            setStorageFeedback(`Todo sincronizado con Google Drive (${rootFolder.path}).`);
          }
        }
      } catch (err: unknown) {
        if (
          err instanceof Error &&
          (err.message === 'AUTH_REQUIRED' || err.message === 'AUTH_EXPIRED')
        ) {
          isDriveConnectedRef.current = false;
          setIsDriveConnected(false);
          setSyncState('disconnected');
          setDriveAuthError('La sesión de Google Drive expiró. Inicia sesión nuevamente.');
        } else {
          setSyncState('error');
          setDriveAuthError(
            err instanceof Error
              ? err.message
              : 'No se pudo comprobar la sincronización con Google Drive.'
          );
        }
      }
    },
    [
      flushBackgroundQueue,
      onApplySyncedAlerts,
      onApplySyncedFavorites,
      onApplySyncedMasterPin,
      onSaveProfiles,
      verifyAllPortfoliosAccessibility,
    ]
  );

  // Automatic startup detection:
  // 1) Try Desktop Google Drive / OneDrive mounted folder first (zero login, instant!)
  // 2) Otherwise try silent Google OAuth token if previously enabled
  useEffect(() => {
    if (startupAttemptedRef.current) return;
    startupAttemptedRef.current = true;

    void (async () => {
      setSyncState('connecting');

      const desktopStatus = await fetchDesktopDriveStatus({
        rootPath: syncPrefsRef.current.desktopRootPath,
        relativeFolder:
          syncPrefsRef.current.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
      });

      if (desktopStatus?.mounts) {
        setDesktopMounts(desktopStatus.mounts);
      }

      if (desktopStatus?.available && desktopStatus.rootPath) {
        driveModeRef.current = 'desktop';
        setDriveMode('desktop');
        setDesktopResolvedPath(desktopStatus.rootPath);
        isDriveConnectedRef.current = true;
        setIsDriveConnected(true);
        const label =
          desktopStatus.provider === 'google_drive'
            ? `Google Drive (${desktopStatus.rootPath})`
            : desktopStatus.provider === 'onedrive'
            ? `OneDrive (${desktopStatus.rootPath})`
            : desktopStatus.rootPath;
        setDriveUserEmail(label);
        setSyncPrefs((prev) => ({
          ...prev,
          rootFolder: {
            id: desktopStatus.rootPath!,
            name: desktopStatus.rootName,
            path: desktopStatus.rootPath!,
          },
        }));
        await syncFromGoogleDrive(true);
        return;
      }

      // Fallback: silent web OAuth if previously connected
      if (!syncPrefsRef.current.autoConnectOnStartup) {
        setSyncState(
          profilesRef.current.some((p) => hasUnsyncedLocalChanges(p)) ? 'pending' : 'disconnected'
        );
        return;
      }

      const session = await trySilentDriveSignIn(syncPrefsRef.current.lastAccountEmail);
      if (!session) {
        setSyncState(
          profilesRef.current.some((p) => hasUnsyncedLocalChanges(p)) ? 'pending' : 'disconnected'
        );
        return;
      }
      driveModeRef.current = 'oauth';
      setDriveMode('oauth');
      isDriveConnectedRef.current = true;
      setIsDriveConnected(true);
      setDriveUserEmail(
        session.user.email ?? syncPrefsRef.current.lastAccountEmail ?? 'Google Drive'
      );
      await syncFromGoogleDrive(true);
    })();
  }, [syncFromGoogleDrive]);

  // Background sync when Master PIN, Favorites, or Alerts change (if enabled)
  useEffect(() => {
    if (suppressWorkspaceWatchRef.current || !masterPinUpdatedAt) return;
    if (!syncPrefsRef.current.syncMasterPin || !isDriveConnectedRef.current) return;
    scheduleBackgroundSync(undefined, false);
  }, [masterPinUpdatedAt, scheduleBackgroundSync]);

  useEffect(() => {
    if (suppressWorkspaceWatchRef.current || !favoritesUpdatedAt) return;
    if (!syncPrefsRef.current.syncFavorites || !isDriveConnectedRef.current) return;
    scheduleBackgroundSync(undefined, false);
  }, [favoritesUpdatedAt, scheduleBackgroundSync]);

  useEffect(() => {
    if (suppressWorkspaceWatchRef.current || !alertsUpdatedAt) return;
    if (!syncPrefsRef.current.syncAlerts || !isDriveConnectedRef.current) return;
    scheduleBackgroundSync(undefined, false);
  }, [alertsUpdatedAt, scheduleBackgroundSync]);

  const reconnectDesktopDrive = useCallback(
    async (override?: { rootPath?: string | null; relativeFolder?: string | null }) => {
      setDriveAuthError(null);
      setSyncState('connecting');
      const status = await fetchDesktopDriveStatus({
        rootPath: override?.rootPath !== undefined ? override.rootPath : syncPrefsRef.current.desktopRootPath,
        relativeFolder:
          override?.relativeFolder !== undefined
            ? override.relativeFolder
            : syncPrefsRef.current.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
      });

      if (status?.mounts) setDesktopMounts(status.mounts);

      if (status?.available && status.rootPath) {
        driveModeRef.current = 'desktop';
        setDriveMode('desktop');
        setDesktopResolvedPath(status.rootPath);
        isDriveConnectedRef.current = true;
        setIsDriveConnected(true);
        const label =
          status.provider === 'google_drive'
            ? `Google Drive (${status.rootPath})`
            : status.provider === 'onedrive'
            ? `OneDrive (${status.rootPath})`
            : status.rootPath;
        setDriveUserEmail(label);
        setSyncPrefs((prev) => ({
          ...prev,
          desktopRootPath:
            override?.rootPath !== undefined ? override.rootPath : prev.desktopRootPath,
          desktopRelativeFolder:
            override?.relativeFolder !== undefined
              ? override.relativeFolder
              : prev.desktopRelativeFolder,
          rootFolder: {
            id: status.rootPath!,
            name: status.rootName,
            path: status.rootPath!,
          },
        }));
        await syncFromGoogleDrive(false);
        return true;
      }

      setSyncState('disconnected');
      setDriveAuthError(
        'No se detectó Google Drive para ordenador ni OneDrive en este equipo.'
      );
      return false;
    },
    [syncFromGoogleDrive]
  );

  const handleSignInGoogleDrive = useCallback(async (): Promise<boolean> => {
    // First check if Google Drive for Desktop was just installed/mounted!
    const desktopStatus = await fetchDesktopDriveStatus({
      rootPath: syncPrefsRef.current.desktopRootPath,
      relativeFolder:
        syncPrefsRef.current.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
    });
    if (desktopStatus?.available && desktopStatus.rootPath) {
      return reconnectDesktopDrive();
    }

    setIsSigningInDrive(true);
    setDriveAuthError(null);
    setSyncState('connecting');
    try {
      const session = await signInWithGoogleDrive();
      const email = session.user.email ?? session.user.displayName ?? 'Google Drive';
      driveModeRef.current = 'oauth';
      setDriveMode('oauth');
      isDriveConnectedRef.current = true;
      setIsDriveConnected(true);
      setDriveUserEmail(email);
      setSyncPrefs((prev) => ({
        ...prev,
        autoConnectOnStartup: true,
        lastAccountEmail: email,
      }));
      await syncFromGoogleDrive(false);
      return true;
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : 'No se pudo iniciar sesión con Google Drive.';
      setDriveAuthError(msg);
      setSyncState('error');
      return false;
    } finally {
      setIsSigningInDrive(false);
    }
  }, [reconnectDesktopDrive, syncFromGoogleDrive]);

  const handleSignOutGoogleDrive = useCallback(async () => {
    if (driveModeRef.current === 'oauth') {
      await signOutGoogleDrive();
    }
    driveModeRef.current = 'none';
    setDriveMode('none');
    isDriveConnectedRef.current = false;
    setIsDriveConnected(false);
    setDriveUserEmail(null);
    setSyncState('disconnected');
    setSyncPrefs((prev) => ({ ...prev, autoConnectOnStartup: false }));
    setStorageFeedback('Sincronización con Google Drive desconectada.');
  }, []);

  const persistProfileChanges = useCallback(
    (updatedProfile: PortfolioProfile, _changeSummary: string) => {
      const st = normalizeProfileStorage(
        updatedProfile,
        currentDevice.deviceId,
        currentDevice.deviceLabel
      );
      if (st.type === 'local' && st.ownerDeviceId === currentDevice.deviceId) {
        void writePortfolioToLocalFolder(updatedProfile, st);
        return;
      }
      if (st.type === 'drive') {
        scheduleBackgroundSync(updatedProfile.id, false);
      }
    },
    [currentDevice, scheduleBackgroundSync]
  );

  const handleRelinkLocalFolder = useCallback(
    async (profile: PortfolioProfile) => {
      const picked = await pickSystemLocalFolder();
      if (!picked.ok) return;
      const updatedStorage: PortfolioStorageLocation = {
        ...normalizeProfileStorage(profile, currentDevice.deviceId, currentDevice.deviceLabel),
        type: 'local',
        folderName: picked.folder.folderName,
        folderPath: picked.folder.folderPath,
        localBackend: picked.folder.backend,
        localHandleKey: picked.folder.handleKey,
        ownerDeviceId: currentDevice.deviceId,
        ownerDeviceLabel: currentDevice.deviceLabel,
        lastSyncedAt: new Date().toISOString(),
      };
      const updatedProfile: PortfolioProfile = { ...profile, storage: updatedStorage };
      await writePortfolioToLocalFolder(updatedProfile, updatedStorage);
      const nextProfiles = profilesRef.current.map((p) =>
        p.id === profile.id ? updatedProfile : p
      );
      onSaveProfiles(nextProfiles);
      await verifyAllPortfoliosAccessibility(nextProfiles, isDriveConnectedRef.current);
    },
    [currentDevice, onSaveProfiles, verifyAllPortfoliosAccessibility]
  );

  const handleAuthorizeLocalFolder = useCallback(
    async (profile: PortfolioProfile) => {
      const key = profile.storage?.localHandleKey;
      if (!key) {
        await handleRelinkLocalFolder(profile);
        return;
      }
      const granted = await requestLocalHandlePermission(key);
      if (granted) {
        setStorageFeedback(`Acceso concedido a la carpeta local "${profile.storage?.folderName}".`);
      }
      await verifyAllPortfoliosAccessibility(profilesRef.current, isDriveConnectedRef.current);
    },
    [handleRelinkLocalFolder, verifyAllPortfoliosAccessibility]
  );

  const createProfileWithStorage = useCallback(
    async (payload: {
      name: string;
      description: string;
      pinCode: string;
      baseCurrency: PortfolioBaseCurrency;
      storage: PortfolioStorageLocation;
    }): Promise<PortfolioProfile> => {
      const nowIso = new Date().toISOString();
      const newId = `profile-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const sanitizedName = sanitizeFolderSegment(payload.name) || 'Cartera';
      const rootPath =
        desktopResolvedPath ||
        syncPrefsRef.current.rootFolder?.path ||
        `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`;

      let finalStorage: PortfolioStorageLocation = { ...payload.storage };
      if (finalStorage.type === 'drive') {
        const sep = rootPath.includes('\\') ? '\\' : ' / ';
        finalStorage = {
          ...finalStorage,
          folderName: sanitizedName,
          folderPath: `${rootPath}${sep}${sanitizedName}`,
          fileName: driveModeRef.current === 'desktop' ? 'cartera.json' : buildPortfolioFileName(payload.name, newId),
          driveFolderId: driveModeRef.current === 'desktop' ? sanitizedName : undefined,
          driveFileId: undefined,
        };
      }

      const newProfile: PortfolioProfile = {
        id: newId,
        name: payload.name,
        description: payload.description,
        pinCode: payload.pinCode,
        baseCurrency: payload.baseCurrency,
        createdAt: nowIso.slice(0, 10),
        updatedAt: nowIso,
        revision: 1,
        lastSyncedRevision: 0,
        positions: [],
        storage: finalStorage,
      };

      const nextProfiles = [...profilesRef.current, newProfile];
      onSaveProfiles(nextProfiles);

      if (finalStorage.type === 'local') {
        void writePortfolioToLocalFolder(newProfile, finalStorage);
        setStorageFeedback(
          `Perfil "${newProfile.name}" creado en carpeta local (${finalStorage.folderName}).`
        );
      } else {
        scheduleBackgroundSync(newProfile.id, true);
        setStorageFeedback(
          `Cartera "${newProfile.name}" creada en ${finalStorage.folderPath} (sincronizando en segundo plano).`
        );
      }

      return newProfile;
    },
    [desktopResolvedPath, onSaveProfiles, scheduleBackgroundSync]
  );

  const deleteProfileWithStorage = useCallback(
    (
      target: PortfolioProfile,
      options: { trashDriveFolder: boolean },
      onCompleted: (nextSelectedId: string) => void
    ) => {
      const remaining = profilesRef.current.filter((p) => p.id !== target.id);
      const nowIso = new Date().toISOString();
      const newTombstone: DriveDeletedProfileTombstone = {
        profileId: target.id,
        deletedAt: nowIso,
        trashedInDrive: Boolean(options.trashDriveFolder),
      };
      const nextTombstones = mergeTombstones(tombstonesRef.current, [newTombstone]);

      pendingUploadIdsRef.current.delete(target.id);
      setDirtyDriveProfileIds((prev) => {
        const next = { ...prev };
        delete next[target.id];
        return next;
      });
      setTombstones(nextTombstones);
      onSaveProfiles(remaining);
      onCompleted(remaining[0]?.id ?? '');

      void (async () => {
        if (
          target.storage?.type === 'local' &&
          target.storage.ownerDeviceId === currentDevice.deviceId
        ) {
          await removePortfolioFromLocalFolder(target.storage);
        }

        if (target.storage?.type === 'drive' && isDriveConnectedRef.current) {
          setSyncState('saving');
          try {
            if (driveModeRef.current === 'desktop') {
              const prefs = syncPrefsRef.current;
              if (options.trashDriveFolder) {
                await trashDesktopDriveFolder({
                  rootPath: prefs.desktopRootPath,
                  relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
                  folderName: target.storage.folderName || target.name,
                });
                setStorageFeedback(
                  `Cartera "${target.name}" eliminada y su carpeta enviada a la Papelera de Google Drive (recuperable 30 días).`
                );
              } else {
                setStorageFeedback(
                  `Cartera "${target.name}" eliminada de Meridian. Su carpeta en Google Drive se ha conservado intacta.`
                );
              }
              const payload = buildCurrentWorkspaceRegistryPayload(
                remaining,
                prefs.rootFolder,
                nextTombstones
              );
              await saveDesktopDriveWorkspace({
                rootPath: prefs.desktopRootPath,
                relativeFolder: prefs.desktopRelativeFolder || DEFAULT_DRIVE_ROOT_FOLDER_NAME,
                workspace: {
                  entries: payload.entries,
                  deletedProfiles: payload.deletedProfiles,
                  masterPin: payload.masterPin,
                  favorites: payload.favorites,
                  alerts: payload.alerts,
                },
              });
            } else {
              if (options.trashDriveFolder) {
                if (target.storage.driveFolderId) {
                  await trashDriveFileOrFolder(target.storage.driveFolderId);
                } else if (target.storage.driveFileId) {
                  await trashDriveFileOrFolder(target.storage.driveFileId);
                }
                setStorageFeedback(
                  `Cartera "${target.name}" eliminada y su carpeta movida a la Papelera de Google Drive (recuperable 30 días).`
                );
              } else {
                setStorageFeedback(
                  `Cartera "${target.name}" eliminada de Meridian. Su carpeta en Google Drive se ha conservado intacta.`
                );
              }
              const rootFolder = await ensureRootDriveFolder(syncPrefsRef.current.rootFolder);
              await saveDriveWorkspaceRegistry(
                buildCurrentWorkspaceRegistryPayload(remaining, rootFolder, nextTombstones)
              );
            }

            setLastSyncedAt(new Date().toISOString());
            setSyncState('synced');
          } catch (err: unknown) {
            setSyncState('error');
            setDriveAuthError(
              err instanceof Error
                ? err.message
                : 'No se pudo completar el borrado en Google Drive.'
            );
          }
        }
      })();
    },
    [buildCurrentWorkspaceRegistryPayload, currentDevice, onSaveProfiles]
  );

  const archiveLocalPortfoliosToDrive = useCallback(() => {
    const nowIso = new Date().toISOString();
    const rootPath =
      desktopResolvedPath ||
      syncPrefsRef.current.rootFolder?.path ||
      `Google Drive / Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}`;
    const sep = rootPath.includes('\\') ? '\\' : ' / ';

    const idsToArchive: string[] = [];
    const nextProfiles = profilesRef.current.map((p) => {
      const st = normalizeProfileStorage(p, currentDevice.deviceId, currentDevice.deviceLabel);
      if (st.type === 'drive') return p;
      const sanitizedName = sanitizeFolderSegment(p.name) || 'Cartera';
      idsToArchive.push(p.id);
      return {
        ...p,
        updatedAt: nowIso,
        revision: (p.revision ?? 1) + 1,
        lastSyncedRevision: 0,
        storage: {
          ...st,
          type: 'drive' as const,
          folderName: sanitizedName,
          folderPath: `${rootPath}${sep}${sanitizedName}`,
          fileName:
            driveModeRef.current === 'desktop'
              ? 'cartera.json'
              : buildPortfolioFileName(p.name, p.id),
          driveFolderId: driveModeRef.current === 'desktop' ? sanitizedName : undefined,
          driveFileId: undefined,
          driveAccountEmail: driveUserEmail ?? undefined,
        },
      };
    });

    if (idsToArchive.length === 0) {
      setStorageFeedback('Todas tus carteras ya están archivadas en Google Drive.');
      return;
    }

    onSaveProfiles(nextProfiles);
    for (const id of idsToArchive) {
      pendingUploadIdsRef.current.add(id);
    }
    setDirtyDriveProfileIds((prev) => {
      const next = { ...prev };
      for (const id of idsToArchive) next[id] = true;
      return next;
    });
    scheduleBackgroundSync(undefined, true);
    setStorageFeedback(
      `Archivando ${idsToArchive.length} cartera(s) en Google Drive (${rootPath}) en segundo plano...`
    );
  }, [currentDevice, desktopResolvedPath, driveUserEmail, onSaveProfiles, scheduleBackgroundSync]);

  const changeDriveRootFolder = useCallback(
    (newRoot: DriveRootFolderConfig | null) => {
      if (driveModeRef.current === 'desktop') {
        if (!newRoot) {
          void reconnectDesktopDrive({
            rootPath: null,
            relativeFolder: DEFAULT_DRIVE_ROOT_FOLDER_NAME,
          });
        } else {
          void reconnectDesktopDrive({
            rootPath: newRoot.path,
            relativeFolder: newRoot.name,
          });
        }
        return;
      }

      setSyncPrefs((prev) => ({ ...prev, rootFolder: newRoot }));
      if (isDriveConnectedRef.current) {
        scheduleBackgroundSync(undefined, true);
      }
      setStorageFeedback(
        newRoot
          ? `Carpeta matriz de Google Drive cambiada a: ${newRoot.path}`
          : `Carpeta matriz restablecida al valor automático (Mi Unidad / ${DEFAULT_DRIVE_ROOT_FOLDER_NAME}).`
      );
    },
    [reconnectDesktopDrive, scheduleBackgroundSync]
  );

  const updateSyncPreferences = useCallback(
    (
      patch: Partial<
        Pick<DriveSyncPreferences, 'syncMasterPin' | 'syncFavorites' | 'syncAlerts'>
      >
    ) => {
      setSyncPrefs((prev) => ({ ...prev, ...patch }));
      if (isDriveConnectedRef.current) {
        void syncFromGoogleDrive(true);
      }
    },
    [syncFromGoogleDrive]
  );

  const resolveConflict = useCallback(
    (profileId: string, choice: 'local' | 'remote' | 'both') => {
      const target = conflicts.find((c) => c.profileId === profileId);
      if (!target) return;

      const resolved = resolveDriveConflictChoice(target, choice);
      onSaveProfiles((prev) => {
        const updated = prev.map((p) => (p.id === profileId ? resolved.primaryProfile : p));
        if (resolved.extraCopyProfile) {
          updated.push(resolved.extraCopyProfile);
        }
        return updated;
      });

      if (resolved.needsUploadPrimary) {
        scheduleBackgroundSync(resolved.primaryProfile.id, true);
      }
      if (resolved.extraCopyProfile) {
        scheduleBackgroundSync(resolved.extraCopyProfile.id, true);
      }

      setConflicts((prev) => {
        const remaining = prev.filter((c) => c.profileId !== profileId);
        if (remaining.length === 0 && !resolved.needsUploadPrimary && !resolved.extraCopyProfile) {
          setSyncState('synced');
        }
        return remaining;
      });
    },
    [conflicts, onSaveProfiles, scheduleBackgroundSync]
  );

  const dismissStorageNotice = useCallback(() => {
    setDriveAuthError(null);
    setStorageFeedback(null);
  }, []);

  const storageSummary = useMemo(
    () => summarizePortfolioStorageStatuses(accessByProfileId),
    [accessByProfileId]
  );

  const localOnlyCount = useMemo(
    () =>
      profiles.filter((p) => {
        const st = normalizeProfileStorage(p, currentDevice.deviceId, currentDevice.deviceLabel);
        return st.type === 'local';
      }).length,
    [profiles, currentDevice]
  );

  return {
    currentDevice,
    driveMode,
    desktopMounts,
    desktopResolvedPath,
    syncPrefs,
    syncState,
    lastSyncedAt,
    conflicts,
    localOnlyCount,
    isDriveSettingsOpen,
    setIsDriveSettingsOpen,
    isDriveConnected,
    driveUserEmail,
    isSigningInDrive,
    driveAuthError,
    isCheckingAccess,
    accessByProfileId,
    dirtyDriveProfileIds,
    storageFeedback,
    storageSummary,
    verifyAllPortfoliosAccessibility,
    syncFromGoogleDrive,
    reconnectDesktopDrive,
    handleSignInGoogleDrive,
    handleSignOutGoogleDrive,
    persistProfileChanges,
    handleRelinkLocalFolder,
    handleAuthorizeLocalFolder,
    createProfileWithStorage,
    deleteProfileWithStorage,
    archiveLocalPortfoliosToDrive,
    changeDriveRootFolder,
    updateSyncPreferences,
    resolveConflict,
    dismissStorageNotice,
  };
}

export type PortfolioStorageSyncController = ReturnType<typeof usePortfolioStorageSync>;
