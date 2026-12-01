import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Briefcase,
  FlaskConical,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Save,
  Settings,
  ShieldCheck,
  Trash2,
  Unlock,
} from 'lucide-react';
import { AddPositionForm } from '../features/portfolio/components/AddPositionForm';
import { DeleteProfileModal } from '../features/portfolio/components/DeleteProfileModal';
import { MasterPinModal } from '../features/portfolio/components/MasterPinModal';
import { PortfolioChartsSection } from '../features/portfolio/components/PortfolioChartsSection';
import { PortfolioConfigDrawer } from '../features/portfolio/components/PortfolioConfigDrawer';
import { PortfolioLockScreen } from '../features/portfolio/components/PortfolioLockScreen';
import { PortfolioPositionsTable } from '../features/portfolio/components/PortfolioPositionsTable';
import { PortfolioStorageStatusBar } from '../features/portfolio/components/PortfolioStorageStatusBar';
import { PortfolioSummarySection } from '../features/portfolio/components/PortfolioSummarySection';
import { PortfolioTabLockScreen } from '../features/portfolio/components/PortfolioTabLockScreen';
import { SellPositionModal } from '../features/portfolio/components/SellPositionModal';
import {
  buildActivePortfolioEvolutionSeries,
  buildFxRatesToBase,
  buildHistoricalPnLEvolutionSeries,
  computePortfolioSummary,
  removePortfolioPosition,
  sellPortfolioPosition,
  shouldPromptMasterPin,
  shouldPromptPinForProfile,
  type EvaluatedPortfolioPosition,
  type PortfolioBaseCurrency,
  type PortfolioListFilter,
  type PortfolioPosition,
  type PortfolioProfile,
} from '../features/portfolio/engine';
import type { PortfolioStorageSyncController } from '../features/portfolio/hooks/usePortfolioStorageSync';
import { bumpProfileRevision } from '../features/portfolio/sync/driveSyncEngine';
import type { AssetProfile, FavoriteAsset } from '../types/market';
import type { PortfolioStorageLocation } from '../utils/portfolioStorage';
import {
  CreateProfileWithStorageModal,
  ProfileStorageStatusIcon,
  UnavailableProfileWarningCard,
} from './PortfolioStorageComponents';

interface PortfolioViewProps {
  profiles: PortfolioProfile[];
  masterPin: string;
  selectedProfileId: string;
  storageSync: PortfolioStorageSyncController;
  assets: AssetProfile[];
  favorites: FavoriteAsset[];
  onSaveProfiles: React.Dispatch<React.SetStateAction<PortfolioProfile[]>>;
  onUpdateMasterPin: (newPin: string) => void;
  onSelectProfile: (profileId: string) => void;
  onSelectAssetInTerminal: (ticker: string) => void;
  onTogglePreferred?: (asset: AssetProfile) => void;
  onRefreshTickers?: (tickers: string[], fresh?: boolean) => Promise<boolean> | void;
  onOpenAddFavorite?: () => void;
  onOpenOperativaAccount?: (accountId?: string) => void;
}

export const PortfolioView: React.FC<PortfolioViewProps> = ({
  profiles,
  masterPin,
  selectedProfileId,
  storageSync,
  assets,
  favorites,
  onSaveProfiles,
  onUpdateMasterPin,
  onSelectProfile,
  onSelectAssetInTerminal,
  onTogglePreferred,
  onRefreshTickers,
  onOpenAddFavorite,
  onOpenOperativaAccount,
}) => {
  const [isTabUnlocked, setIsTabUnlocked] = useState(false);
  const [sessionUnlocked, setSessionUnlocked] = useState<{
    profileId: string;
    method: 'profile_pin' | 'master_pin';
  } | null>(null);
  const [isUpdatingQuotes, setIsUpdatingQuotes] = useState(false);
  const [lastQuotesSyncAt, setLastQuotesSyncAt] = useState<string | null>(null);
  const [isCreateProfileOpen, setIsCreateProfileOpen] = useState(false);
  const [isTabSettingsOpen, setIsTabSettingsOpen] = useState(false);
  const [isProfileConfigOpen, setIsProfileConfigOpen] = useState(false);
  const [deleteTargetProfile, setDeleteTargetProfile] = useState<PortfolioProfile | null>(null);
  const [listFilter, setListFilter] = useState<PortfolioListFilter>('all');
  const [accountTypeFilter, setAccountTypeFilter] = useState<'all' | 'real' | 'paper'>('all');
  const [includeActiveInHistoricalChart, setIncludeActiveInHistoricalChart] = useState(true);
  const [isAddPositionOpen, setIsAddPositionOpen] = useState(false);
  const [sellTarget, setSellTarget] = useState<EvaluatedPortfolioPosition | null>(null);

  const assetsByTicker = useMemo(() => {
    const map: Record<string, AssetProfile> = {};
    for (const asset of assets) {
      map[asset.ticker.toUpperCase()] = asset;
    }
    return map;
  }, [assets]);

  const preferredTickers = useMemo(
    () => new Set(favorites.filter((f) => f.isPreferred).map((f) => f.ticker.toUpperCase())),
    [favorites]
  );

  const filteredProfiles = useMemo(() => {
    if (accountTypeFilter === 'paper') {
      return profiles.filter((p) => p.accountMode === 'paper');
    }
    if (accountTypeFilter === 'real') {
      return profiles.filter((p) => p.accountMode !== 'paper');
    }
    return profiles;
  }, [profiles, accountTypeFilter]);

  const paperProfilesCount = useMemo(
    () => profiles.filter((p) => p.accountMode === 'paper').length,
    [profiles]
  );
  const realProfilesCount = profiles.length - paperProfilesCount;

  const activeProfile = useMemo(() => {
    const pool = filteredProfiles.length > 0 ? filteredProfiles : profiles;
    return pool.find((p) => p.id === selectedProfileId) ?? pool[0] ?? null;
  }, [filteredProfiles, profiles, selectedProfileId]);

  useEffect(() => {
    if (activeProfile && activeProfile.id !== selectedProfileId) {
      onSelectProfile(activeProfile.id);
    } else if (!activeProfile && selectedProfileId !== '') {
      onSelectProfile('');
    }
  }, [activeProfile, selectedProfileId, onSelectProfile]);

  useEffect(() => {
    setIsProfileConfigOpen(false);
    setIsAddPositionOpen(false);
    setSellTarget(null);
    setLastQuotesSyncAt(null);
  }, [selectedProfileId]);

  const fxMap = useMemo(
    () => buildFxRatesToBase(assets, activeProfile?.baseCurrency ?? 'EUR'),
    [assets, activeProfile?.baseCurrency]
  );

  const summary = useMemo(() => {
    if (!activeProfile) return null;
    return computePortfolioSummary({
      positions: activeProfile.positions,
      assetsByTicker,
      fxMap,
      baseCurrency: activeProfile.baseCurrency,
    });
  }, [activeProfile, assetsByTicker, fxMap]);

  const activeEvolutionData = useMemo(() => {
    if (!summary) return [];
    return buildActivePortfolioEvolutionSeries({
      evaluatedPositions: summary.evaluatedPositions,
      assetsByTicker,
      fxMap,
      maxPoints: 65,
    });
  }, [summary, assetsByTicker, fxMap]);

  const historicalPnLData = useMemo(() => {
    if (!summary) return [];
    return buildHistoricalPnLEvolutionSeries({
      evaluatedPositions: summary.evaluatedPositions,
      includeActiveUnrealized: includeActiveInHistoricalChart,
    });
  }, [summary, includeActiveInHistoricalChart]);

  const visiblePositions = useMemo(() => {
    if (!summary) return [];
    const list = summary.evaluatedPositions.slice().sort((a, b) => {
      if (a.position.status !== b.position.status) {
        return a.position.status === 'active' ? -1 : 1;
      }
      const dateA = a.position.soldAt || a.position.boughtAt;
      const dateB = b.position.soldAt || b.position.boughtAt;
      return dateB.localeCompare(dateA);
    });
    if (listFilter === 'active') return list.filter((e) => e.position.status === 'active');
    if (listFilter === 'sold') return list.filter((e) => e.position.status === 'sold');
    return list;
  }, [summary, listFilter]);

  const requiresTabPin = shouldPromptMasterPin(masterPin);
  const isTabAccessible = !requiresTabPin || isTabUnlocked;

  const requiresPin = activeProfile ? shouldPromptPinForProfile(activeProfile.pinCode) : false;
  const isUnlocked = Boolean(
    activeProfile && (!requiresPin || sessionUnlocked?.profileId === activeProfile.id)
  );
  const unlockMethod = !requiresPin
    ? 'open_0000'
    : sessionUnlocked?.profileId === activeProfile?.id
    ? sessionUnlocked.method
    : undefined;

  const handleSelectProfile = (profileId: string) => {
    if (profileId === activeProfile?.id) return;
    onSelectProfile(profileId);
    setSessionUnlocked(null);
  };

  const handleUpdateMasterPin = (newPin: string) => {
    onUpdateMasterPin(newPin);
    if (shouldPromptMasterPin(newPin)) {
      setIsTabUnlocked(true);
    }
  };

  const handleCreateProfileWithStorage = async (payload: {
    name: string;
    description: string;
    pinCode: string;
    baseCurrency: PortfolioBaseCurrency;
    storage: PortfolioStorageLocation;
  }) => {
    const newProfile = await storageSync.createProfileWithStorage(payload);
    onSelectProfile(newProfile.id);
    if (shouldPromptPinForProfile(newProfile.pinCode)) {
      setSessionUnlocked({ profileId: newProfile.id, method: 'profile_pin' });
    } else {
      setSessionUnlocked(null);
    }
  };

  const handleSaveProfileConfig = (updatedProfile: PortfolioProfile) => {
    const bumped = bumpProfileRevision(updatedProfile);
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === bumped.id ? bumped : p))
    );
    if (shouldPromptPinForProfile(bumped.pinCode)) {
      setSessionUnlocked({ profileId: bumped.id, method: 'profile_pin' });
    }
    storageSync.persistProfileChanges(bumped, 'actualización de configuración del perfil');
  };

  const handleConfirmDeleteProfile = (
    target: PortfolioProfile,
    options: { trashDriveFolder: boolean }
  ) => {
    setDeleteTargetProfile(null);
    storageSync.deleteProfileWithStorage(target, options, (nextSelectedId) => {
      setIsProfileConfigOpen(false);
      setSessionUnlocked(null);
      onSelectProfile(nextSelectedId);
    });
  };

  const handleAddPosition = (newPos: PortfolioPosition) => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({
      ...activeProfile,
      positions: [newPos, ...activeProfile.positions],
    });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, `alta de posición ${newPos.ticker}`);
    if (onRefreshTickers) {
      void onRefreshTickers([newPos.ticker], true);
    }
    setIsAddPositionOpen(false);
  };

  const handleToggleIncludePosition = (positionId: string) => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({
      ...activeProfile,
      positions: activeProfile.positions.map((pos) =>
        pos.id === positionId
          ? { ...pos, includedInTotals: !pos.includedInTotals }
          : pos
      ),
    });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, 'cambio de inclusión en totales');
  };

  const handleBulkSelection = (mode: 'all' | 'active' | 'sold' | 'none') => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({
      ...activeProfile,
      positions: activeProfile.positions.map((pos) => ({
        ...pos,
        includedInTotals:
          mode === 'all'
            ? true
            : mode === 'none'
            ? false
            : mode === 'active'
            ? pos.status === 'active'
            : pos.status === 'sold',
      })),
    });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, 'selección masiva de posiciones');
  };

  const handleConfirmSell = (
    target: EvaluatedPortfolioPosition,
    executionPrice: number,
    sellDate: string
  ) => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({
      ...activeProfile,
      positions: activeProfile.positions.map((pos) =>
        pos.id === target.position.id
          ? sellPortfolioPosition(
              pos,
              executionPrice,
              sellDate,
              assetsByTicker[pos.ticker.toUpperCase()]
            )
          : pos
      ),
    });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, `venta de ${target.position.ticker}`);
    setSellTarget(null);
  };

  const handleDeleteFromHistory = (positionId: string) => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({
      ...activeProfile,
      positions: removePortfolioPosition(activeProfile.positions, positionId),
    });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, 'eliminación de operación del histórico');
  };

  const handleChangeBaseCurrency = (curr: PortfolioBaseCurrency) => {
    if (!activeProfile) return;
    const updatedProfile = bumpProfileRevision({ ...activeProfile, baseCurrency: curr });
    onSaveProfiles((prev) =>
      prev.map((p) => (p.id === activeProfile.id ? updatedProfile : p))
    );
    storageSync.persistProfileChanges(updatedProfile, `cambio de divisa base a ${curr}`);
  };

  const handleRefreshActiveQuotes = async () => {
    if (!activeProfile || !onRefreshTickers || isUpdatingQuotes) return;
    const tickers = Array.from(
      new Set([...activeProfile.positions.map((p) => p.ticker.toUpperCase()), 'EURUSD=X'])
    );
    setIsUpdatingQuotes(true);
    try {
      await onRefreshTickers(tickers, true);
      const nowStr = new Date().toLocaleTimeString('es-ES', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setLastQuotesSyncAt(nowStr);
    } finally {
      setIsUpdatingQuotes(false);
    }
  };

  const activeCount = activeProfile
    ? activeProfile.positions.filter((p) => p.status === 'active').length
    : 0;
  const soldCount = activeProfile
    ? activeProfile.positions.filter((p) => p.status === 'sold').length
    : 0;
  const includedCount = activeProfile
    ? activeProfile.positions.filter((p) => p.includedInTotals).length
    : 0;

  const activeAccessCheck = activeProfile
    ? storageSync.accessByProfileId[activeProfile.id]
    : undefined;
  const isActiveStorageAccessible =
    !activeAccessCheck || activeAccessCheck.status === 'checking' || activeAccessCheck.accessible;

  if (!isTabAccessible) {
    return (
      <PortfolioTabLockScreen
        masterPin={masterPin}
        onUnlock={() => setIsTabUnlocked(true)}
      />
    );
  }

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full space-y-5">
      {/* Page Header & Tab Settings */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-2.5">
          <Briefcase className="w-5 h-5 text-blue-400" aria-hidden="true" />
          <h1 className="text-lg font-display font-bold text-slate-50">Carteras de Inversión</h1>
          <span className="text-xs font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-300 border border-slate-700">
            {profiles.length} {profiles.length === 1 ? 'perfil' : 'perfiles'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {requiresTabPin && (
            <button
              type="button"
              onClick={() => {
                setIsTabUnlocked(false);
                setSessionUnlocked(null);
              }}
              data-testid="lock-portfolio-tab-btn"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-md transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Bloquear pestaña</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsTabSettingsOpen(true)}
            data-testid="portfolio-tab-settings-btn"
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Configuración de pestaña (Código Maestro)</span>
          </button>

          <button
            type="button"
            onClick={() => setIsCreateProfileOpen(true)}
            data-testid="create-portfolio-profile-btn"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Nuevo Perfil</span>
          </button>
        </div>
      </div>

      {/* Storage & Accessibility Status Bar */}
      <PortfolioStorageStatusBar
        deviceLabel={storageSync.currentDevice.deviceLabel}
        storageSummary={storageSync.storageSummary}
        localOnlyCount={storageSync.localOnlyCount}
        isCheckingAccess={storageSync.isCheckingAccess}
        isDriveConnected={storageSync.isDriveConnected}
        driveUserEmail={storageSync.driveUserEmail}
        isSigningInDrive={storageSync.isSigningInDrive}
        driveAuthError={storageSync.driveAuthError}
        storageFeedback={storageSync.storageFeedback}
        syncState={storageSync.syncState}
        lastSyncedAt={storageSync.lastSyncedAt}
        rootFolder={storageSync.syncPrefs.rootFolder}
        conflictsCount={storageSync.conflicts.length}
        onSyncNow={() => void storageSync.syncFromGoogleDrive(false)}
        onSignInDrive={() => void storageSync.handleSignInGoogleDrive()}
        onSignOutDrive={() => void storageSync.handleSignOutGoogleDrive()}
        onOpenDriveSettings={() => storageSync.setIsDriveSettingsOpen(true)}
        onArchiveLocalToDrive={storageSync.archiveLocalPortfoliosToDrive}
        onDismissNotice={storageSync.dismissStorageNotice}
      />

      {/* Empty Profiles State */}
      {profiles.length === 0 && (
        <section
          data-testid="empty-profiles-state"
          className="bg-[#111827] border border-slate-800 rounded-xl p-8 text-center space-y-4 max-w-lg mx-auto my-8"
        >
          <Briefcase className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h2 className="text-sm font-display font-bold text-slate-100">
              No hay perfiles de cartera creados
            </h2>
            <p className="text-xs text-slate-400">
              Crea un nuevo perfil eligiendo su carpeta en Google Drive o en este dispositivo para comenzar a registrar inversiones.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setIsCreateProfileOpen(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Crear Primer Perfil</span>
          </button>
        </section>
      )}

      {/* Filtro por tipo de cartera (Reales / Paper Trading) + Selector de perfiles */}
      {profiles.length > 0 && (
        <div className="space-y-2.5">
          {paperProfilesCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="inline-flex items-center rounded-lg border border-slate-800 bg-[#0B101B] p-0.5 text-xs">
                {(
                  [
                    { id: 'all', label: `Todas (${profiles.length})` },
                    { id: 'real', label: `Reales / Manuales (${realProfilesCount})` },
                    { id: 'paper', label: `Paper Trading (${paperProfilesCount})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setAccountTypeFilter(tab.id)}
                    className={`px-3 py-1 rounded-md font-medium transition-colors cursor-pointer ${
                      accountTypeFilter === tab.id
                        ? tab.id === 'paper'
                          ? 'bg-fuchsia-600/25 text-fuchsia-200 border border-fuchsia-500/40'
                          : 'bg-slate-800 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
              {onOpenOperativaAccount && (
                <button
                  type="button"
                  onClick={() => onOpenOperativaAccount(activeProfile?.linkedTradingAccountId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-fuchsia-500/40 bg-fuchsia-500/10 text-xs font-mono font-semibold text-fuchsia-200 hover:bg-fuchsia-500/20 cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Ir a Operativa Paper</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          )}

          <div
            role="tablist"
            aria-label="Perfiles de cartera de inversión"
            className="flex flex-wrap items-center gap-2"
          >
            {filteredProfiles.map((profile) => {
              const isSelected = activeProfile?.id === profile.id;
              const openNoPin = !shouldPromptPinForProfile(profile.pinCode);
              const profileUnlocked = openNoPin || sessionUnlocked?.profileId === profile.id;
              const accessCheck = storageSync.accessByProfileId[profile.id];
              const isUnavailable =
                accessCheck && accessCheck.status !== 'checking' && !accessCheck.accessible;
              const isPaper = profile.accountMode === 'paper';
              const isBrokerApi = profile.accountMode === 'live_broker';
              const posCount =
                accessCheck?.status === 'local_other_device' &&
                profile.remotePositionsCountHint !== undefined
                  ? profile.remotePositionsCountHint
                  : profile.positions.length;
              return (
                <button
                  key={profile.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  data-testid={`profile-tab-${profile.id}`}
                  title={
                    accessCheck ? `${profile.name} — ${accessCheck.detailMessage}` : profile.name
                  }
                  onClick={() => handleSelectProfile(profile.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    isUnavailable
                      ? isSelected
                        ? 'bg-rose-500/15 border-rose-500/70 text-rose-100 border-dashed'
                        : 'bg-[#111827] border-rose-500/35 border-dashed text-slate-400 hover:border-rose-400/70 hover:text-slate-200'
                      : isSelected
                      ? isPaper
                        ? 'bg-fuchsia-600/15 border-fuchsia-500 text-slate-50 shadow-sm'
                        : 'bg-blue-600/15 border-blue-500 text-slate-50 shadow-sm'
                      : 'bg-[#111827] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  <ProfileStorageStatusIcon check={accessCheck} />
                  {!isUnavailable &&
                    (isPaper ? (
                      <FlaskConical className="w-3.5 h-3.5 text-fuchsia-400 shrink-0" aria-hidden="true" />
                    ) : profileUnlocked ? (
                      <Unlock className="w-3.5 h-3.5 text-emerald-400 shrink-0" aria-hidden="true" />
                    ) : (
                      <Lock className="w-3.5 h-3.5 text-amber-400 shrink-0" aria-hidden="true" />
                    ))}
                  <span className="font-semibold">{profile.name}</span>
                  {isPaper ? (
                    <span className="text-[9.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/35">
                      PAPER
                    </span>
                  ) : isBrokerApi ? (
                    <span className="text-[9.5px] font-mono font-bold uppercase px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-300 border border-emerald-500/35">
                      BROKER API
                    </span>
                  ) : (
                    openNoPin &&
                    !isUnavailable && (
                      <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
                        0000
                      </span>
                    )
                  )}
                  <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#0B101B] text-slate-400 border border-slate-800">
                    {posCount}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Unavailable Profile Warning */}
      {activeProfile && activeAccessCheck && !isActiveStorageAccessible && (
        <UnavailableProfileWarningCard
          profile={activeProfile}
          check={activeAccessCheck}
          currentDevice={storageSync.currentDevice}
          isSigningInDrive={storageSync.isSigningInDrive}
          onSignInDrive={() => void storageSync.handleSignInGoogleDrive()}
          onAuthorizeLocalFolder={(prof) => void storageSync.handleAuthorizeLocalFolder(prof)}
          onRelinkLocalFolder={(prof) => void storageSync.handleRelinkLocalFolder(prof)}
          onRecheck={() => void storageSync.verifyAllPortfoliosAccessibility()}
          onDeleteProfile={setDeleteTargetProfile}
        />
      )}

      {/* Active Profile Lock Screen */}
      {activeProfile && isActiveStorageAccessible && !isUnlocked && (
        <PortfolioLockScreen
          profile={activeProfile}
          masterPin={masterPin}
          onUnlock={(method) => setSessionUnlocked({ profileId: activeProfile.id, method })}
          onOpenDeleteProfile={setDeleteTargetProfile}
          onOpenMasterPinSettings={() => setIsTabSettingsOpen(true)}
        />
      )}

      {/* Unlocked Portfolio Workspace */}
      {activeProfile && isActiveStorageAccessible && isUnlocked && summary && (
        <div className="space-y-5" data-testid="unlocked-portfolio-workspace">
          {/* Active Profile Header Card */}
          <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-base font-display font-bold text-slate-50">
                  {activeProfile.name}
                </h2>
                {activeProfile.accountMode === 'paper' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-fuchsia-500/15 border border-fuchsia-500/40 text-fuchsia-300">
                    <FlaskConical className="w-3 h-3" aria-hidden="true" />
                    PAPER TRADING (Capital Ficticio)
                  </span>
                ) : activeProfile.accountMode === 'live_broker' ? (
                  <span className="inline-flex items-center gap-1 text-[11px] font-mono font-bold px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/40 text-emerald-300">
                    BROKER REAL ({activeProfile.brokerProvider?.toUpperCase()})
                  </span>
                ) : null}
                <span className="inline-flex items-center gap-1 text-[11px] font-mono px-2 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300">
                  <ShieldCheck className="w-3 h-3" aria-hidden="true" />
                  {unlockMethod === 'open_0000'
                    ? 'Acceso directo (PIN 0000)'
                    : unlockMethod === 'master_pin'
                    ? 'Acceso vía Código Maestro'
                    : 'Perfil desbloqueado'}
                </span>
                {activeAccessCheck && (
                  <span
                    data-testid="active-profile-storage-badge"
                    title={activeAccessCheck.detailMessage}
                    className={`inline-flex items-center gap-1.5 text-[11px] font-mono px-2 py-0.5 rounded border ${
                      activeAccessCheck.storageType === 'drive'
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-sky-500/10 border-sky-500/30 text-sky-300'
                    }`}
                  >
                    <ProfileStorageStatusIcon check={activeAccessCheck} />
                    <span>{activeAccessCheck.locationLabel}</span>
                  </span>
                )}
                <span className="text-[11px] font-mono text-slate-400">
                  {activeCount} vigentes · {soldCount} en histórico
                </span>
                {lastQuotesSyncAt && (
                  <span
                    data-testid="portfolio-last-sync-badge"
                    className="text-[11px] font-mono text-blue-300"
                  >
                    Precios reales: {lastQuotesSyncAt}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <p className="text-xs text-slate-400">{activeProfile.description}</p>
                {activeAccessCheck?.storageType === 'local' && (
                  <span
                    data-testid="local-device-only-warning"
                    className="inline-flex items-center gap-1 text-[11px] text-amber-300"
                  >
                    <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>Archivo en carpeta local (solo accesible en este dispositivo)</span>
                  </span>
                )}
                {activeAccessCheck?.storageType === 'drive' &&
                  storageSync.dirtyDriveProfileIds[activeProfile.id] && (
                    <button
                      type="button"
                      onClick={() =>
                        storageSync.persistProfileChanges(
                          activeProfile,
                          'guardado manual en Google Drive'
                        )
                      }
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-300 hover:text-amber-200 underline cursor-pointer"
                    >
                      <Save className="w-3 h-3" aria-hidden="true" />
                      <span>Cambios pendientes · Guardar en Drive</span>
                    </button>
                  )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div
                role="group"
                aria-label="Divisa de consolidación de totales"
                className="flex items-center bg-[#0B101B] border border-slate-800 rounded-md p-0.5 text-xs font-mono"
              >
                {(['EUR', 'USD'] as PortfolioBaseCurrency[]).map((curr) => (
                  <button
                    key={curr}
                    type="button"
                    onClick={() => handleChangeBaseCurrency(curr)}
                    className={`px-2.5 py-1 rounded transition-colors cursor-pointer ${
                      activeProfile.baseCurrency === curr
                        ? 'bg-blue-600 text-white font-semibold'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {curr}
                  </button>
                ))}
              </div>

              {onRefreshTickers && (
                <button
                  type="button"
                  onClick={() => void handleRefreshActiveQuotes()}
                  disabled={isUpdatingQuotes}
                  data-testid="refresh-portfolio-prices-btn"
                  title="Actualizar valoración de toda la cartera con las cotizaciones reales actuales"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-blue-200 bg-blue-600/20 hover:bg-blue-600/30 border border-blue-500/40 rounded-md transition-colors cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw
                    className={`w-3.5 h-3.5 ${isUpdatingQuotes ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isUpdatingQuotes ? 'Actualizando...' : 'Actualizar valor cartera'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setIsProfileConfigOpen(true)}
                data-testid="configure-profile-btn"
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#0B101B] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors cursor-pointer"
              >
                <Settings className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                <span>Configurar perfil</span>
              </button>

              {requiresPin && (
                <button
                  type="button"
                  onClick={() => setSessionUnlocked(null)}
                  data-testid="lock-profile-btn"
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 rounded-md transition-colors cursor-pointer"
                >
                  <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Bloquear</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDeleteTargetProfile(activeProfile)}
                data-testid="open-delete-profile-btn"
                title={
                  requiresPin
                    ? 'Borrar este perfil (requiere PIN del perfil o Código Maestro)'
                    : 'Borrar este perfil (acceso abierto sin contraseña)'
                }
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-rose-300 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-md transition-colors cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Borrar perfil</span>
              </button>

              <button
                type="button"
                onClick={() => setIsAddPositionOpen((v) => !v)}
                data-testid="toggle-add-position-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md transition-colors cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Añadir Activo</span>
              </button>
            </div>
          </section>

          {(activeProfile.accountMode === 'paper' ||
            activeProfile.accountMode === 'live_broker') && (
            <section className="rounded-lg border border-fuchsia-500/35 bg-gradient-to-r from-fuchsia-950/35 via-[#111827] to-[#111827] p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="flex flex-wrap items-center gap-6 text-xs font-mono">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Capital Inicial
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-slate-100">
                    {(activeProfile.initialCash ?? 0).toLocaleString('es-ES', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {activeProfile.baseCurrency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Efectivo / Caja
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-sky-300">
                    {(activeProfile.cashBalance ?? activeProfile.initialCash ?? 0).toLocaleString(
                      'es-ES',
                      { minimumFractionDigits: 2, maximumFractionDigits: 2 }
                    )}{' '}
                    {activeProfile.baseCurrency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Equity Estimado
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-emerald-300">
                    {(
                      (activeProfile.cashBalance ?? activeProfile.initialCash ?? 0) +
                      summary.activeTotals.pnl
                    ).toLocaleString('es-ES', {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    })}{' '}
                    {activeProfile.baseCurrency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">
                    Apalancamiento
                  </div>
                  <div className="mt-0.5 text-sm font-bold text-fuchsia-300">
                    {activeProfile.leverage ?? 1}x
                  </div>
                </div>
              </div>

              {onOpenOperativaAccount && (
                <button
                  type="button"
                  onClick={() => onOpenOperativaAccount(activeProfile.linkedTradingAccountId)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md border border-fuchsia-500/45 bg-fuchsia-500/15 text-xs font-mono font-semibold text-fuchsia-200 hover:bg-fuchsia-500/25 cursor-pointer"
                >
                  <FlaskConical className="w-3.5 h-3.5" />
                  <span>Gestionar órdenes en Operativa</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </button>
              )}
            </section>
          )}

          {isProfileConfigOpen && (
            <PortfolioConfigDrawer
              profile={activeProfile}
              masterPin={masterPin}
              onSaveConfig={handleSaveProfileConfig}
              onRequestDeleteProfile={setDeleteTargetProfile}
              onClose={() => setIsProfileConfigOpen(false)}
            />
          )}

          {isAddPositionOpen && (
            <AddPositionForm
              profileId={activeProfile.id}
              baseCurrency={activeProfile.baseCurrency}
              favorites={favorites}
              assetsByTicker={assetsByTicker}
              fxMap={fxMap}
              onAddPosition={handleAddPosition}
              onClose={() => setIsAddPositionOpen(false)}
              onOpenAddFavorite={onOpenAddFavorite}
            />
          )}

          <PortfolioSummarySection
            summary={summary}
            includedCount={includedCount}
            totalPositionsCount={activeProfile.positions.length}
          />

          <PortfolioPositionsTable
            visiblePositions={visiblePositions}
            totalPositionsCount={activeProfile.positions.length}
            activeCount={activeCount}
            soldCount={soldCount}
            listFilter={listFilter}
            preferredTickers={preferredTickers}
            assetsByTicker={assetsByTicker}
            onChangeFilter={setListFilter}
            onBulkSelection={handleBulkSelection}
            onToggleIncludePosition={handleToggleIncludePosition}
            onSelectAssetInTerminal={onSelectAssetInTerminal}
            onTogglePreferred={onTogglePreferred}
            onOpenSellModal={setSellTarget}
            onDeleteFromHistory={handleDeleteFromHistory}
            onOpenAddPosition={() => setIsAddPositionOpen(true)}
          />

          <PortfolioChartsSection
            profileId={activeProfile.id}
            baseCurrency={summary.baseCurrency}
            activePnl={summary.activeTotals.pnl}
            activeEvolutionData={activeEvolutionData}
            historicalPnLData={historicalPnLData}
            includeActiveInHistoricalChart={includeActiveInHistoricalChart}
            onToggleIncludeActiveInHistorical={setIncludeActiveInHistoricalChart}
          />
        </div>
      )}

      {/* Modals */}
      <CreateProfileWithStorageModal
        isOpen={isCreateProfileOpen}
        currentDevice={storageSync.currentDevice}
        isDriveConnected={storageSync.isDriveConnected}
        driveUserEmail={storageSync.driveUserEmail}
        driveRootFolder={storageSync.syncPrefs.rootFolder}
        isSigningInDrive={storageSync.isSigningInDrive}
        onSignInDrive={storageSync.handleSignInGoogleDrive}
        onOpenDriveSettings={() => storageSync.setIsDriveSettingsOpen(true)}
        onClose={() => setIsCreateProfileOpen(false)}
        onCreateProfile={handleCreateProfileWithStorage}
      />

      <DeleteProfileModal
        profile={deleteTargetProfile}
        masterPin={masterPin}
        onConfirmDelete={handleConfirmDeleteProfile}
        onClose={() => setDeleteTargetProfile(null)}
      />

      <MasterPinModal
        isOpen={isTabSettingsOpen}
        masterPin={masterPin}
        onUpdateMasterPin={handleUpdateMasterPin}
        onClose={() => setIsTabSettingsOpen(false)}
      />

      <SellPositionModal
        sellTarget={sellTarget}
        liveAsset={
          sellTarget ? assetsByTicker[sellTarget.position.ticker.toUpperCase()] : undefined
        }
        onConfirmSell={handleConfirmSell}
        onClose={() => setSellTarget(null)}
      />
    </div>
  );
};
