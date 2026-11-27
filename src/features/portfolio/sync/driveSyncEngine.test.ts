import test from 'node:test';
import assert from 'node:assert/strict';
import type { PortfolioProfile } from '../engine';
import type { CrossDevicePortfolioRegistryEntry } from '../../../utils/portfolioStorage';
import {
  arePortfolioContentsEqual,
  bumpProfileRevision,
  hasUnsyncedLocalChanges,
  markProfileSynced,
  mergeTombstones,
  planDriveSyncReconciliation,
  resolveDriveConflictChoice,
} from './driveSyncEngine';

function makeDriveProfile(overrides: Partial<PortfolioProfile> = {}): PortfolioProfile {
  return {
    id: 'prof-1',
    name: 'Cartera Global',
    description: 'Descripción',
    pinCode: '0000',
    baseCurrency: 'EUR',
    createdAt: '2026-11-01',
    updatedAt: '2026-11-20T10:00:00.000Z',
    revision: 2,
    lastSyncedRevision: 2,
    positions: [],
    storage: {
      type: 'drive',
      folderName: 'Cartera Global',
      folderPath: 'Google Drive / Mi Unidad / Meridian_Carteras / Cartera Global',
      fileName: 'meridian-cartera-global-1.json',
      driveFolderId: 'drv-folder-1',
      driveFileId: 'drv-file-1',
      ownerDeviceId: 'dev-a',
      ownerDeviceLabel: 'Windows · Chrome',
      lastSyncedAt: '2026-11-20T10:00:00.000Z',
    },
    ...overrides,
  };
}

function makeRemoteEntry(
  overrides: Partial<CrossDevicePortfolioRegistryEntry> = {}
): CrossDevicePortfolioRegistryEntry {
  return {
    profileId: 'prof-1',
    name: 'Cartera Global',
    description: 'Descripción',
    pinCode: '0000',
    baseCurrency: 'EUR',
    createdAt: '2026-11-01',
    positionsCount: 0,
    updatedAt: '2026-11-20T10:00:00.000Z',
    revision: 2,
    storage: {
      type: 'drive',
      folderName: 'Cartera Global',
      folderPath: 'Google Drive / Mi Unidad / Meridian_Carteras / Cartera Global',
      fileName: 'meridian-cartera-global-1.json',
      driveFolderId: 'drv-folder-1',
      driveFileId: 'drv-file-1',
      ownerDeviceId: 'dev-a',
      ownerDeviceLabel: 'Windows · Chrome',
      lastSyncedAt: '2026-11-20T10:00:00.000Z',
    },
    ...overrides,
  };
}

test('driveSyncEngine skips unchanged portfolios, downloads remote updates, uploads local edits, and prevents tombstone resurrection', () => {
  const syncedLocal = makeDriveProfile();
  assert.equal(hasUnsyncedLocalChanges(syncedLocal), false);

  const dirtyLocal = bumpProfileRevision(
    makeDriveProfile({ id: 'prof-local-edit', name: 'Local Editada' }),
    '2026-11-20T12:00:00.000Z'
  );
  assert.equal(hasUnsyncedLocalChanges(dirtyLocal), true);

  const staleLocal = makeDriveProfile({
    id: 'prof-remote-newer',
    name: 'Remota Más Nueva',
    revision: 2,
    lastSyncedRevision: 2,
  });

  const deletedOnOtherPc = makeDriveProfile({
    id: 'prof-deleted-remotely',
    name: 'Borrada en otro PC',
    updatedAt: '2026-11-19T08:00:00.000Z',
  });

  const plan = planDriveSyncReconciliation({
    localProfiles: [syncedLocal, dirtyLocal, staleLocal, deletedOnOtherPc],
    localTombstones: [
      {
        profileId: 'prof-deleted-locally',
        deletedAt: '2026-11-21T10:00:00.000Z',
        trashedInDrive: false,
      },
    ],
    remoteEntries: [
      makeRemoteEntry({ profileId: 'prof-1', revision: 2 }), // Unchanged -> skip!
      makeRemoteEntry({ profileId: 'prof-local-edit', revision: 2 }), // Remote unchanged, local dirty -> upload!
      makeRemoteEntry({
        profileId: 'prof-remote-newer',
        revision: 4,
        updatedAt: '2026-11-21T09:00:00.000Z',
      }), // Remote newer, local clean -> download!
      makeRemoteEntry({
        profileId: 'prof-brand-new-remote',
        name: 'Nueva en PC B',
        revision: 1,
        updatedAt: '2026-11-21T11:00:00.000Z',
      }), // New remote -> download!
      makeRemoteEntry({
        profileId: 'prof-deleted-locally',
        revision: 1,
        updatedAt: '2026-11-20T09:00:00.000Z',
      }), // Older than local tombstone -> do NOT resurrect!
    ],
    remoteTombstones: [
      {
        profileId: 'prof-deleted-remotely',
        deletedAt: '2026-11-21T08:00:00.000Z',
        trashedInDrive: true,
      },
    ],
    localMasterPin: '0000',
    localMasterPinUpdatedAt: '2026-11-19T10:00:00.000Z',
    remoteMasterPin: { value: '2468', updatedAt: '2026-11-21T10:00:00.000Z' },
    syncMasterPin: true,
    localFavoritesUpdatedAt: '2026-11-21T12:00:00.000Z',
    remoteFavorites: { items: [], updatedAt: '2026-11-20T12:00:00.000Z' },
    syncFavorites: true,
    localAlertsUpdatedAt: '2026-11-18T12:00:00.000Z',
    remoteAlerts: { items: [], updatedAt: '2026-11-21T12:00:00.000Z' },
    syncAlerts: false,
  });

  assert.deepEqual(
    plan.toDownload.map((e) => e.profileId).sort(),
    ['prof-brand-new-remote', 'prof-remote-newer']
  );
  assert.deepEqual(
    plan.toUpload.map((p) => p.id),
    ['prof-local-edit']
  );
  assert.deepEqual(plan.toRemoveLocally, ['prof-deleted-remotely']);
  assert.equal(plan.potentialConflicts.length, 0);

  // Master PIN synced from newer remote; Favorites pushed from newer local; Alerts skipped when disabled
  assert.equal(plan.applyRemoteMasterPin, '2468');
  assert.equal(plan.shouldUploadMasterPin, false);
  assert.equal(plan.applyRemoteFavorites, null);
  assert.equal(plan.shouldUploadFavorites, true);
  assert.equal(plan.applyRemoteAlerts, null);
  assert.equal(plan.shouldUploadAlerts, false);
});

test('driveSyncEngine detects real two-PC conflicts and resolves local, remote, and both cleanly', () => {
  const localProfile = bumpProfileRevision(
    makeDriveProfile({
      id: 'prof-conflict',
      name: 'Cartera Compartida',
      description: 'Editada en PC A',
      revision: 2,
      lastSyncedRevision: 2,
    }),
    '2026-11-21T10:00:00.000Z'
  );
  const remoteEntry = makeRemoteEntry({
    profileId: 'prof-conflict',
    name: 'Cartera Compartida',
    description: 'Editada en PC B',
    revision: 3,
    updatedAt: '2026-11-21T10:05:00.000Z',
  });

  const plan = planDriveSyncReconciliation({
    localProfiles: [localProfile],
    localTombstones: [],
    remoteEntries: [remoteEntry],
    remoteTombstones: [],
    localMasterPin: '0000',
    localMasterPinUpdatedAt: '',
    syncMasterPin: true,
    localFavoritesUpdatedAt: '',
    syncFavorites: false,
    localAlertsUpdatedAt: '',
    syncAlerts: false,
  });

  assert.equal(plan.potentialConflicts.length, 1);
  assert.equal(plan.toDownload.length, 0);
  assert.equal(plan.toUpload.length, 0);

  const remoteProfile = markProfileSynced(
    makeDriveProfile({
      id: 'prof-conflict',
      name: 'Cartera Compartida',
      description: 'Editada en PC B',
      revision: 3,
      lastSyncedRevision: 3,
      updatedAt: '2026-11-21T10:05:00.000Z',
    })
  );

  assert.equal(arePortfolioContentsEqual(localProfile, remoteProfile), false);

  const conflict = {
    profileId: 'prof-conflict',
    profileName: 'Cartera Compartida',
    localProfile,
    remoteProfile,
    localUpdatedAt: localProfile.updatedAt!,
    remoteUpdatedAt: remoteProfile.updatedAt!,
  };

  // Choice 1: keep remote
  const keepRemote = resolveDriveConflictChoice(conflict, 'remote', '2026-11-21T10:10:00.000Z');
  assert.equal(keepRemote.primaryProfile.description, 'Editada en PC B');
  assert.equal(keepRemote.needsUploadPrimary, false);
  assert.equal(keepRemote.extraCopyProfile, undefined);

  // Choice 2: keep local
  const keepLocal = resolveDriveConflictChoice(conflict, 'local', '2026-11-21T10:10:00.000Z');
  assert.equal(keepLocal.primaryProfile.description, 'Editada en PC A');
  assert.equal(keepLocal.needsUploadPrimary, true);
  assert.equal(keepLocal.primaryProfile.revision, 4);

  // Choice 3: keep both
  const keepBoth = resolveDriveConflictChoice(conflict, 'both', '2026-11-21T10:10:00.000Z');
  assert.equal(keepBoth.primaryProfile.description, 'Editada en PC B');
  assert.ok(keepBoth.extraCopyProfile);
  assert.equal(keepBoth.extraCopyProfile.description, 'Editada en PC A');
  assert.ok(keepBoth.extraCopyProfile.name.includes('(Copia local)'));
  assert.equal(keepBoth.extraCopyProfile.storage?.driveFolderId, undefined);

  // Tombstone merge keeps newest timestamp
  const merged = mergeTombstones(
    [{ profileId: 'p-x', deletedAt: new Date().toISOString(), trashedInDrive: false }],
    [{ profileId: 'p-x', deletedAt: new Date(Date.now() + 1000).toISOString(), trashedInDrive: true }]
  );
  assert.equal(merged.length, 1);
  assert.equal(merged[0].trashedInDrive, true);
});
