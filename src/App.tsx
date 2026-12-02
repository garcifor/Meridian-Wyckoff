import React, { useCallback, useEffect, useState } from 'react';
import { AlertModal } from './components/AlertModal';
import { AlertsPanel } from './components/AlertsPanel';
import {
  DetachableTabHost,
  isTabEffectivelyActive,
  useDetachableTabs,
} from './components/DetachableTabSystem';
import { DownloadCenterView } from './components/DownloadCenterView';
import { FavoritesWindow } from './components/FavoritesWindow';
import { GlobalMarketsView } from './components/GlobalMarketsView';
import { PortfolioView } from './components/PortfolioView';
import {
  getWorkspaceTabDefinition,
  TopBar,
  WORKSPACE_TAB_DEFINITIONS,
  type WorkspaceSection,
} from './components/TopBar';
import { TriggeredAlertsBanner, useAlertsState } from './features/alerts';
import { usePortfolioState } from './features/portfolio';
import { DriveConflictModal } from './features/portfolio/components/DriveConflictModal';
import { DriveSyncSettingsModal } from './features/portfolio/components/DriveSyncSettingsModal';
import { usePortfolioStorageSync } from './features/portfolio/hooks/usePortfolioStorageSync';
import { MacroCavaView } from './features/macro-cava';
import {
  mergePaperProfilesIntoPortfolios,
  OperativaWorkspace,
  type OperativaLaunchRequest,
  type PaperAccountSnapshotPayload,
} from './features/operativa';
import { TerminalWorkspace, useMarketRealtime } from './features/terminal';
import {
  useWatchlistState,
  type MarketAssetSelectionCandidate,
} from './features/watchlist';
import {
  inferAssetClassForWyckoffSymbol,
  toMeridianTicker,
  WyckoffStudioWorkspace,
  type WyckoffAssetSyncEvent,
  type WyckoffLaunchRequest,
} from './features/wyckoff-studio';
import type { AssetProfile, FavoriteAsset } from './types/market';

export default function App() {
  const [activeSection, setActiveSection] = useState<WorkspaceSection>('terminal');
  const [hasVisitedWyckoff, setHasVisitedWyckoff] = useState(false);
  const [hasVisitedOperativa, setHasVisitedOperativa] = useState(false);
  const [hasVisitedMacroCava, setHasVisitedMacroCava] = useState(false);
  const [wyckoffLaunchRequest, setWyckoffLaunchRequest] = useState<WyckoffLaunchRequest | null>(
    null
  );
  const [operativaLaunchRequest, setOperativaLaunchRequest] =
    useState<OperativaLaunchRequest | null>(null);
  const [isFavoritesModalOpen, setIsFavoritesModalOpen] = useState(false);
  const detachableTabs = useDetachableTabs<WorkspaceSection>();

  const focusOrSelectSection = useCallback(
    (section: WorkspaceSection) => {
      if (detachableTabs.isDetached(section)) {
        detachableTabs.focusTab(section);
      } else {
        setActiveSection(section);
      }
    },
    [detachableTabs.focusTab, detachableTabs.isDetached]
  );

  const handleToggleDetachTab = useCallback(
    (section: WorkspaceSection) => {
      const def = getWorkspaceTabDefinition(section);
      if (section === 'wyckoff') setHasVisitedWyckoff(true);
      else if (section === 'operativa') setHasVisitedOperativa(true);
      else if (section === 'macro-cava') setHasVisitedMacroCava(true);

      detachableTabs.toggleTab(section, {
        title: `Meridian Wyckoff — ${def.label}`,
        label: def.label,
        defaultWidth: def.defaultWidth,
        defaultHeight: def.defaultHeight,
      });
    },
    [detachableTabs.toggleTab]
  );

  useEffect(() => {
    if (activeSection === 'terminal') {
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    } else if (activeSection === 'wyckoff') {
      setHasVisitedWyckoff(true);
      // Ensure Canvas recomputes dimensions after becoming visible
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    } else if (activeSection === 'operativa') {
      setHasVisitedOperativa(true);
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    } else if (activeSection === 'macro-cava') {
      setHasVisitedMacroCava(true);
      requestAnimationFrame(() => window.dispatchEvent(new Event('resize')));
    }
  }, [activeSection]);

  const handleOpenInWyckoffStudio = useCallback(
    (asset: AssetProfile) => {
      setHasVisitedWyckoff(true);
      setWyckoffLaunchRequest({
        symbol: asset.ticker,
        name: asset.name,
        exchange: asset.exchange,
        currency: asset.currency,
        requestId: Date.now(),
      });
      focusOrSelectSection('wyckoff');
    },
    [focusOrSelectSection]
  );

  const handleSendToOperativa = useCallback(
    (payload: Omit<OperativaLaunchRequest, 'requestId'>) => {
      setHasVisitedOperativa(true);
      setOperativaLaunchRequest({
        ...payload,
        requestId: Date.now(),
      });
      focusOrSelectSection('operativa');
    },
    [focusOrSelectSection]
  );

  const portfolio = usePortfolioState();

  const handleSyncPaperSnapshots = useCallback(
    (snapshots: PaperAccountSnapshotPayload[]) => {
      portfolio.setPortfolioProfiles((prev) =>
        mergePaperProfilesIntoPortfolios(prev, snapshots)
      );
    },
    [portfolio.setPortfolioProfiles]
  );

  // Cargar carteras Paper Trading al iniciar para que sean visibles en Carteras de Inversión desde el primer momento
  useEffect(() => {
    let cancelled = false;
    fetch('/api/trading/accounts')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { snapshots?: PaperAccountSnapshotPayload[] } | null) => {
        if (!cancelled && data?.snapshots?.length) {
          handleSyncPaperSnapshots(data.snapshots);
        }
      })
      .catch(() => {
        // ignore startup network error
      });
    return () => {
      cancelled = true;
    };
  }, [handleSyncPaperSnapshots]);
  const watchlist = useWatchlistState();
  const market = useMarketRealtime({
    baseAssets: watchlist.baseAssets,
    selectedTicker: watchlist.selectedTicker,
    favorites: watchlist.favorites,
    portfolioTickers: portfolio.portfolioTickers,
    activeSection,
    detachedSections: detachableTabs.detachedIds,
  });
  const alertsState = useAlertsState({
    allAssets: market.allAssets,
    selectedAsset: market.selectedAsset,
  });

  // Global app-level Google Drive sync (runs on app startup & background queue)
  const storageSync = usePortfolioStorageSync({
    profiles: portfolio.portfolioProfiles,
    onSaveProfiles: portfolio.setPortfolioProfiles,
    masterPin: portfolio.portfolioMasterPin,
    masterPinUpdatedAt: portfolio.masterPinUpdatedAt,
    onApplySyncedMasterPin: portfolio.applySyncedMasterPin,
    favorites: watchlist.favorites,
    favoritesUpdatedAt: watchlist.favoritesUpdatedAt,
    onApplySyncedFavorites: watchlist.replaceFavoritesFromSync,
    alerts: alertsState.alerts,
    alertsUpdatedAt: alertsState.alertsUpdatedAt,
    onApplySyncedAlerts: alertsState.replaceAlertsFromSync,
  });

  const handleSelectAsset = useCallback(
    (ticker: string) => {
      watchlist.setSelectedTicker(ticker);
      focusOrSelectSection('terminal');
    },
    [watchlist.setSelectedTicker, focusOrSelectSection]
  );

  const handleSelectMarketAsset = useCallback(
    (candidate: MarketAssetSelectionCandidate) => {
      const result = watchlist.ensureMarketAsset(candidate);
      if (!result) return;
      if (result.isNew) {
        void market.fetchLiveQuoteForTicker(result.ticker, market.intradayRange);
      }
      focusOrSelectSection('terminal');
    },
    [
      watchlist.ensureMarketAsset,
      market.fetchLiveQuoteForTicker,
      market.intradayRange,
      focusOrSelectSection,
    ]
  );

  const handleWyckoffAssetChange = useCallback(
    (asset: WyckoffAssetSyncEvent) => {
      const meridianTicker = toMeridianTicker(asset.symbol);
      if (!meridianTicker) return;
      const existing = market.allAssets.find(
        (a) => a.ticker.toUpperCase() === meridianTicker.toUpperCase()
      );
      if (existing) {
        watchlist.setSelectedTicker(existing.ticker);
        return;
      }
      const result = watchlist.ensureMarketAsset({
        ticker: meridianTicker,
        name: asset.name || meridianTicker,
        exchange: asset.exchange,
        currency: asset.currency === 'USDT' ? 'USD' : asset.currency,
        assetClass: inferAssetClassForWyckoffSymbol(meridianTicker),
      });
      if (result?.isNew) {
        void market.fetchLiveQuoteForTicker(result.ticker, market.intradayRange);
      }
    },
    [
      market.allAssets,
      market.fetchLiveQuoteForTicker,
      market.intradayRange,
      watchlist.ensureMarketAsset,
      watchlist.setSelectedTicker,
    ]
  );

  const handleAddFavorite = useCallback(
    (fav: FavoriteAsset) => {
      const { shouldFetchLive } = watchlist.addFavorite(fav);
      if (shouldFetchLive) {
        void market.fetchLiveQuoteForTicker(fav.ticker, market.intradayRange);
      }
    },
    [watchlist.addFavorite, market.fetchLiveQuoteForTicker, market.intradayRange]
  );

  const handleImportMarketAssets = useCallback(
    (
      profiles: AssetProfile[],
      options?: { addToFavorites?: boolean; markPreferred?: boolean }
    ) => {
      const { added, addedCount, skippedCount, addedFavoritesCount } =
        watchlist.importMarketAssets(profiles, options);
      if (added.length > 0) {
        market.applyImportedLiveProfiles(added);
      }
      return { addedCount, skippedCount, addedFavoritesCount };
    },
    [watchlist.importMarketAssets, market.applyImportedLiveProfiles]
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#0B101B] text-slate-100">
      <TopBar
        activeSection={activeSection}
        onSelectSection={setActiveSection}
        onOpenAddFavorite={() => setIsFavoritesModalOpen(true)}
        triggeredAlertsCount={alertsState.triggeredAlertsCount}
        favoritesCount={watchlist.favorites.length}
        driveSyncState={storageSync.syncState}
        driveConnected={storageSync.isDriveConnected}
        onClickDriveStatus={() => storageSync.setIsDriveSettingsOpen(true)}
        detachedTabs={detachableTabs.detachedIds}
        onToggleDetachTab={handleToggleDetachTab}
        onFocusDetachedTab={detachableTabs.focusTab}
      />

      {detachableTabs.popupBlockedLabel && (
        <div className="px-4 lg:px-6 py-2 border-b border-amber-500/40 bg-amber-500/10 text-amber-200 text-xs flex items-center justify-between gap-3">
          <span>
            El navegador bloqueó la ventana flotante de{' '}
            <strong>{detachableTabs.popupBlockedLabel}</strong>. Permite ventanas emergentes para{' '}
            <strong className="font-mono">localhost</strong> y vuelve a pulsar el icono de
            desacoplar en la pestaña.
          </span>
          <button
            type="button"
            onClick={detachableTabs.clearPopupBlocked}
            className="px-2.5 py-1 rounded bg-amber-500/20 hover:bg-amber-500/30 text-[11px] font-semibold cursor-pointer shrink-0"
          >
            Entendido
          </button>
        </div>
      )}

      <TriggeredAlertsBanner
        alerts={alertsState.triggeredBanner}
        onViewAlerts={() => focusOrSelectSection('alertas')}
        onDismiss={alertsState.dismissBanner}
      />

      <main className="flex-1 flex flex-col min-h-0">
        {WORKSPACE_TAB_DEFINITIONS.map((tab) => {
          const isSelectedInMain = activeSection === tab.id;
          const isEffectivelyActive = isTabEffectivelyActive(
            tab.id,
            activeSection,
            detachableTabs.detachedIds
          );

          let content: React.ReactNode = null;
          let subtitle: string | undefined;

          switch (tab.id) {
            case 'terminal':
              subtitle = `${market.selectedAsset.ticker} · ${market.selectedAsset.name}`;
              content = (
                <TerminalWorkspace
                  allAssets={market.allAssets}
                  favorites={watchlist.favorites}
                  alerts={alertsState.alerts}
                  selectedAsset={market.selectedAsset}
                  selectedAssetAlerts={alertsState.selectedAssetAlerts}
                  preferredTickersSet={watchlist.preferredTickersSet}
                  isSelectedFavorite={watchlist.isTickerFavorite(market.selectedAsset.ticker)}
                  isSelectedPreferred={watchlist.isTickerPreferred(market.selectedAsset.ticker)}
                  isRefreshing={market.isRefreshing}
                  activeChartCandles={market.activeChartCandles}
                  isExactRangeCandles={market.isExactRangeCandles}
                  isLoadingCandles={market.isLoadingCandles}
                  intradayRange={market.intradayRange}
                  chartPeriod={market.chartPeriod}
                  candleInterval={market.candleInterval}
                  recentPeriods={market.recentPeriods}
                  recentIntervals={market.recentIntervals}
                  analysisInterval={market.analysisInterval}
                  analysisIntervalLabel={
                    market.analysisIntervalMeta?.label ?? market.analysisInterval
                  }
                  analysisIntervalFullLabel={
                    market.analysisIntervalMeta?.fullLabel ?? market.analysisInterval
                  }
                  analysisCandles={market.analysisCandles}
                  isLoadingAnalysisCandles={market.isLoadingAnalysisCandles}
                  selectedSummary={market.selectedSummary}
                  selectedRealtimeTicks={market.selectedRealtimeTicks}
                  sharedLiveQuote={market.sharedLiveQuote}
                  isLiveStreaming={market.isLiveStreaming}
                  onSelectAsset={handleSelectAsset}
                  onSelectMarketAsset={handleSelectMarketAsset}
                  onToggleFavorite={watchlist.toggleFavorite}
                  onTogglePreferred={watchlist.toggleMarketPreferred}
                  onOpenFavoritesWindow={() => focusOrSelectSection('favoritos')}
                  onOpenAlertModal={(ticker) => alertsState.setAlertModalTicker(ticker)}
                  onRefreshQuote={market.handleRefreshQuote}
                  onChangeIntradayRange={market.setIntradayRange}
                  onChangePeriodOrInterval={market.handleChangePeriodOrInterval}
                  onChangeAnalysisInterval={market.setAnalysisInterval}
                  onToggleStreaming={market.toggleStreaming}
                  onResetRealtime={market.handleResetRealtime}
                  onToggleAlertPause={alertsState.toggleAlertPause}
                  onReactivateAlert={alertsState.reactivateAlert}
                  onDeleteAlert={alertsState.deleteAlert}
                  onOpenInWyckoffStudio={handleOpenInWyckoffStudio}
                  onOpenInOperativa={(asset) =>
                    handleSendToOperativa({
                      symbol: asset.ticker,
                      name: asset.name,
                      currency: asset.currency,
                    })
                  }
                />
              );
              break;

            case 'wyckoff':
              if (!hasVisitedWyckoff && !detachableTabs.isDetached('wyckoff')) return null;
              subtitle = `${market.selectedAsset.ticker} · ${market.selectedAsset.name}`;
              content = (
                <WyckoffStudioWorkspace
                  favorites={watchlist.favorites}
                  syncedAsset={market.selectedAsset}
                  sharedLiveQuote={market.sharedLiveQuote}
                  isLiveStreaming={market.isLiveStreaming}
                  isActive={isEffectivelyActive}
                  onActiveAssetChange={handleWyckoffAssetChange}
                  launchRequest={wyckoffLaunchRequest}
                  onSendToOperativa={handleSendToOperativa}
                />
              );
              break;

            case 'operativa':
              if (!hasVisitedOperativa && !detachableTabs.isDetached('operativa')) return null;
              subtitle = `${market.selectedAsset.ticker} · ${market.selectedAsset.name}`;
              content = (
                <OperativaWorkspace
                  favorites={watchlist.favorites}
                  syncedAsset={market.selectedAsset}
                  sharedLiveQuote={market.sharedLiveQuote}
                  isLiveStreaming={market.isLiveStreaming}
                  isActive={isEffectivelyActive}
                  launchRequest={operativaLaunchRequest}
                  onLiveQuoteReceived={market.applyExternalLiveQuote}
                  onActiveSymbolChange={(sym, name) =>
                    handleWyckoffAssetChange({
                      symbol: sym,
                      name: name || sym,
                      isLive: true,
                      workspaceKey: `LIVE_${sym}_1d`,
                    })
                  }
                  onPaperSnapshotsChanged={handleSyncPaperSnapshots}
                  onOpenCarteras={(portfolioId) => {
                    if (portfolioId) portfolio.setSelectedProfileId(portfolioId);
                    focusOrSelectSection('carteras');
                  }}
                />
              );
              break;

            case 'macro-cava':
              if (!hasVisitedMacroCava && !detachableTabs.isDetached('macro-cava')) return null;
              content = (
                <MacroCavaView
                  onAnalyzeTicker={(ticker, title) =>
                    handleSelectMarketAsset({
                      ticker,
                      name: title,
                      assetClass: inferAssetClassForWyckoffSymbol(ticker),
                    })
                  }
                />
              );
              break;

            case 'favoritos':
              content = (
                <FavoritesWindow
                  mode="view"
                  assets={market.allAssets}
                  favorites={watchlist.favorites}
                  alerts={alertsState.alerts}
                  onAddFavorite={handleAddFavorite}
                  onRemoveFavorite={watchlist.removeFavorite}
                  onTogglePreferred={watchlist.togglePreferred}
                  onAnalyzeAsset={handleSelectAsset}
                  onOpenAlertForAsset={(ticker) => alertsState.setAlertModalTicker(ticker)}
                />
              );
              break;

            case 'alertas':
              content = (
                <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-4">
                    <div>
                      <h1 className="text-lg font-display font-bold text-slate-50">
                        Centro de Alertas Personalizables
                      </h1>
                      <p className="text-xs text-slate-400">
                        Supervisa todas tus condiciones activas y disparadas por precio, variación porcentual, RSI(14), cruce de medias o múltiplo PER.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => alertsState.setAlertModalTicker(market.selectedAsset.ticker)}
                      className="px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
                    >
                      + Crear Alerta para {market.selectedAsset.ticker}
                    </button>
                  </div>

                  <AlertsPanel
                    alerts={alertsState.alerts}
                    title={`Todas las Alertas (${alertsState.alerts.length})`}
                    subtitle="Haz clic en cualquier ticker para abrir su análisis técnico y fundamental."
                    preferredTickers={watchlist.preferredTickersSet}
                    onTogglePause={alertsState.toggleAlertPause}
                    onReactivate={alertsState.reactivateAlert}
                    onDelete={alertsState.deleteAlert}
                    onSelectAsset={handleSelectAsset}
                  />
                </div>
              );
              break;

            case 'mercados':
              content = (
                <GlobalMarketsView
                  assets={market.allAssets}
                  favorites={watchlist.favorites}
                  onAnalyzeAsset={handleSelectAsset}
                  onToggleFavorite={watchlist.toggleMarketPreferred}
                  onImportAssets={handleImportMarketAssets}
                />
              );
              break;

            case 'descarga':
              content = (
                <DownloadCenterView
                  assets={market.allAssets}
                  favorites={watchlist.favorites}
                  selectedTicker={market.selectedAsset.ticker}
                  onSelectAssetInTerminal={handleSelectAsset}
                  onTogglePreferred={watchlist.toggleMarketPreferred}
                  onOpenAddFavorite={() => setIsFavoritesModalOpen(true)}
                />
              );
              break;

            case 'carteras':
              content = (
                <PortfolioView
                  profiles={portfolio.portfolioProfiles}
                  masterPin={portfolio.portfolioMasterPin}
                  selectedProfileId={portfolio.selectedProfileId}
                  storageSync={storageSync}
                  assets={market.allAssets}
                  favorites={watchlist.favorites}
                  onSaveProfiles={portfolio.setPortfolioProfiles}
                  onUpdateMasterPin={portfolio.setPortfolioMasterPin}
                  onSelectProfile={portfolio.setSelectedProfileId}
                  onSelectAssetInTerminal={handleSelectAsset}
                  onTogglePreferred={watchlist.toggleMarketPreferred}
                  onOpenOperativaAccount={(accountId) =>
                    handleSendToOperativa({
                      symbol: market.selectedAsset.ticker,
                      name: market.selectedAsset.name,
                      currency: market.selectedAsset.currency,
                      accountId,
                    })
                  }
                  onRefreshTickers={market.refreshTickersBatch}
                  onOpenAddFavorite={() => setIsFavoritesModalOpen(true)}
                />
              );
              break;
          }

          return (
            <DetachableTabHost
              key={tab.id}
              tabId={tab.id}
              label={tab.label}
              subtitle={subtitle}
              accent={tab.accent}
              isSelectedInMain={isSelectedInMain}
              keepMounted={Boolean(tab.keepMounted)}
              scrollable={tab.scrollable}
              controller={detachableTabs}
            >
              {content}
            </DetachableTabHost>
          );
        })}
      </main>

      <footer className="border-t border-slate-800/70 bg-[#0B101B] px-4 lg:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 shrink-0">
        <span>Meridian Wyckoff · Análisis Bursátil, Carteras y Wyckoff Studio</span>
        <span>
          Desarrollado por{' '}
          <strong className="font-medium text-slate-300">Arturo García Forcada</strong>
        </span>
      </footer>

      {isFavoritesModalOpen && (
        <FavoritesWindow
          mode="modal"
          assets={market.allAssets}
          favorites={watchlist.favorites}
          alerts={alertsState.alerts}
          onClose={() => setIsFavoritesModalOpen(false)}
          onAddFavorite={handleAddFavorite}
          onRemoveFavorite={watchlist.removeFavorite}
          onTogglePreferred={watchlist.togglePreferred}
          onAnalyzeAsset={(ticker) => {
            setIsFavoritesModalOpen(false);
            handleSelectAsset(ticker);
          }}
          onOpenAlertForAsset={(ticker) => {
            setIsFavoritesModalOpen(false);
            alertsState.setAlertModalTicker(ticker);
          }}
        />
      )}

      {alertsState.alertTargetAsset && (
        <AlertModal
          asset={alertsState.alertTargetAsset}
          onClose={() => alertsState.setAlertModalTicker(null)}
          onCreateAlert={alertsState.createAlert}
        />
      )}

      <DriveSyncSettingsModal
        isOpen={storageSync.isDriveSettingsOpen}
        driveMode={storageSync.driveMode}
        desktopMounts={storageSync.desktopMounts}
        isDriveConnected={storageSync.isDriveConnected}
        driveUserEmail={storageSync.driveUserEmail}
        isSigningInDrive={storageSync.isSigningInDrive}
        syncPrefs={storageSync.syncPrefs}
        localOnlyCount={storageSync.localOnlyCount}
        onSignInDrive={storageSync.handleSignInGoogleDrive}
        onChangeRootFolder={storageSync.changeDriveRootFolder}
        onUpdatePrefs={storageSync.updateSyncPreferences}
        onArchiveLocalToDrive={storageSync.archiveLocalPortfoliosToDrive}
        onClose={() => storageSync.setIsDriveSettingsOpen(false)}
      />

      <DriveConflictModal
        conflicts={storageSync.conflicts}
        onResolve={storageSync.resolveConflict}
      />
    </div>
  );
}
