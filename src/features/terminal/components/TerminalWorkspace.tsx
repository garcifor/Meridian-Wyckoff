import React, { useState } from 'react';
import { Brain } from 'lucide-react';
import { AlertsPanel } from '../../../components/AlertsPanel';
import { AssetHeader } from '../../../components/AssetHeader';
import { FundamentalAnalysisPanel } from '../../../components/FundamentalAnalysisPanel';
import { TechnicalAnalysisPanel } from '../../../components/TechnicalAnalysisPanel';
import { TechnicalChart } from '../../../components/TechnicalChart';
import { WatchlistSidebar } from '../../../components/WatchlistSidebar';
import type { SharedLiveQuote } from '../../../shared/contracts/liveQuote';
import type {
  AssetProfile,
  CandleInterval,
  ChartPeriod,
  FavoriteAsset,
  OHLCVBar,
  PriceAlert,
  TechnicalSummary,
} from '../../../types/market';
import { buildIntradayFallbackBars, type RealtimeTick } from '../../../utils/realtimeSeries';
import type { MarketAssetSelectionCandidate } from '../../watchlist/hooks/useWatchlistState';

type TerminalTab = 'technical' | 'fundamental' | 'alerts';

interface TerminalWorkspaceProps {
  allAssets: AssetProfile[];
  favorites: FavoriteAsset[];
  alerts: PriceAlert[];
  selectedAsset: AssetProfile;
  selectedAssetAlerts: PriceAlert[];
  preferredTickersSet: Set<string>;
  isSelectedFavorite: boolean;
  isSelectedPreferred: boolean;
  isRefreshing: boolean;
  activeChartCandles: OHLCVBar[];
  isExactRangeCandles: boolean;
  isLoadingCandles: boolean;
  intradayRange: '1d' | '5d';
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  recentPeriods: ChartPeriod[];
  recentIntervals: CandleInterval[];
  analysisInterval: CandleInterval;
  analysisIntervalLabel: string;
  analysisIntervalFullLabel: string;
  analysisCandles: OHLCVBar[];
  isLoadingAnalysisCandles: boolean;
  selectedSummary: TechnicalSummary;
  selectedRealtimeTicks: RealtimeTick[];
  sharedLiveQuote?: SharedLiveQuote | null;
  isLiveStreaming: boolean;
  onSelectAsset: (ticker: string) => void;
  onSelectMarketAsset: (candidate: MarketAssetSelectionCandidate) => void;
  onToggleFavorite: (asset: AssetProfile) => void;
  onTogglePreferred: (asset: AssetProfile) => void;
  onOpenFavoritesWindow: () => void;
  onOpenAlertModal: (ticker: string) => void;
  onRefreshQuote: () => void;
  onChangeIntradayRange: (range: '1d' | '5d') => void;
  onChangePeriodOrInterval: (changed: { period?: ChartPeriod; interval?: CandleInterval }) => void;
  onChangeAnalysisInterval: (interval: CandleInterval) => void;
  onToggleStreaming: () => void;
  onResetRealtime: () => void;
  onToggleAlertPause: (id: string) => void;
  onReactivateAlert: (id: string) => void;
  onDeleteAlert: (id: string) => void;
  onOpenInWyckoffStudio?: (asset: AssetProfile) => void;
  onOpenInOperativa?: (asset: AssetProfile) => void;
}

export const TerminalWorkspace: React.FC<TerminalWorkspaceProps> = ({
  allAssets,
  favorites,
  alerts,
  selectedAsset,
  selectedAssetAlerts,
  preferredTickersSet,
  isSelectedFavorite,
  isSelectedPreferred,
  isRefreshing,
  activeChartCandles,
  isExactRangeCandles,
  isLoadingCandles,
  intradayRange,
  chartPeriod,
  candleInterval,
  recentPeriods,
  recentIntervals,
  analysisInterval,
  analysisIntervalLabel,
  analysisIntervalFullLabel,
  analysisCandles,
  isLoadingAnalysisCandles,
  selectedSummary,
  selectedRealtimeTicks,
  sharedLiveQuote,
  isLiveStreaming,
  onSelectAsset,
  onSelectMarketAsset,
  onToggleFavorite,
  onTogglePreferred,
  onOpenFavoritesWindow,
  onOpenAlertModal,
  onRefreshQuote,
  onChangeIntradayRange,
  onChangePeriodOrInterval,
  onChangeAnalysisInterval,
  onToggleStreaming,
  onResetRealtime,
  onToggleAlertPause,
  onReactivateAlert,
  onDeleteAlert,
  onOpenInWyckoffStudio,
  onOpenInOperativa,
}) => {
  const [terminalTab, setTerminalTab] = useState<TerminalTab>('technical');

  return (
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <WatchlistSidebar
        assets={allAssets}
        favorites={favorites}
        alerts={alerts}
        selectedTicker={selectedAsset.ticker}
        onSelectAsset={onSelectAsset}
        onTogglePreferred={onTogglePreferred}
        onOpenFavoritesWindow={onOpenFavoritesWindow}
      />

      <div className="flex-1 min-w-0 flex flex-col overflow-y-auto">
        <AssetHeader
          asset={selectedAsset}
          liveQuote={sharedLiveQuote}
          isLiveStreaming={isLiveStreaming}
          isFavorite={isSelectedFavorite}
          isPreferred={isSelectedPreferred}
          activeAlertsCount={selectedAssetAlerts.filter((a) => a.status === 'active').length}
          isRefreshing={isRefreshing}
          onToggleFavorite={onToggleFavorite}
          onTogglePreferred={onTogglePreferred}
          onOpenAlertModal={() => onOpenAlertModal(selectedAsset.ticker)}
          onRefreshQuote={onRefreshQuote}
          onOpenInWyckoffStudio={onOpenInWyckoffStudio}
        />

        <div className="p-4 lg:p-6 space-y-5">
          <TechnicalChart
            ticker={selectedAsset.ticker}
            assetName={selectedAsset.name}
            exchange={selectedAsset.exchange}
            country={selectedAsset.country}
            assetMeta={selectedAsset}
            currency={selectedAsset.currency}
            price={selectedAsset.price}
            previousClose={selectedAsset.previousClose}
            history={activeChartCandles}
            intradayHistory={
              selectedAsset.intradayHistory && selectedAsset.intradayHistory.length > 2
                ? selectedAsset.intradayHistory
                : buildIntradayFallbackBars(selectedRealtimeTicks)
            }
            intradayRange={intradayRange}
            onChangeIntradayRange={onChangeIntradayRange}
            chartPeriod={chartPeriod}
            candleInterval={candleInterval}
            recentPeriods={recentPeriods}
            recentIntervals={recentIntervals}
            onChangePeriodOrInterval={onChangePeriodOrInterval}
            isExactRangeCandles={isExactRangeCandles}
            isLoadingCandles={isLoadingCandles}
            allAssets={allAssets}
            onSelectMarketAsset={onSelectMarketAsset}
            marketTime={selectedAsset.marketTime}
            exchangeTimezone={selectedAsset.exchangeTimezone}
            lastUpdatedAt={selectedAsset.lastUpdatedAt}
            isStreaming={isLiveStreaming}
            onToggleStreaming={onToggleStreaming}
            dataSource={selectedAsset.dataSource}
          />

          {/* Segmented Analytical Perspective Switch */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div
              role="tablist"
              aria-label="Perspectivas de análisis del activo"
              className="flex items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={terminalTab === 'technical'}
                onClick={() => setTerminalTab('technical')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  terminalTab === 'technical'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Análisis Técnico
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={terminalTab === 'fundamental'}
                onClick={() => setTerminalTab('fundamental')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  terminalTab === 'fundamental'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Análisis Fundamental
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={terminalTab === 'alerts'}
                onClick={() => setTerminalTab('alerts')}
                className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  terminalTab === 'alerts'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                Alertas del Activo ({selectedAssetAlerts.length})
              </button>
              {onOpenInWyckoffStudio && (
                <button
                  type="button"
                  onClick={() => onOpenInWyckoffStudio(selectedAsset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded text-fuchsia-300 hover:text-fuchsia-100 hover:bg-fuchsia-600/20 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Brain className="w-3.5 h-3.5" />
                  <span>Abrir en Wyckoff Studio →</span>
                </button>
              )}
              {onOpenInOperativa && (
                <button
                  type="button"
                  onClick={() => onOpenInOperativa(selectedAsset)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded text-emerald-300 hover:text-emerald-100 hover:bg-emerald-600/20 transition-colors whitespace-nowrap cursor-pointer"
                  title="Abrir este activo en el gráfico de Operativa para lanzar órdenes Paper"
                >
                  <span>Operar en Paper →</span>
                </button>
              )}
            </div>

            <p
              data-testid="terminal-analysis-timeframe"
              className="text-xs text-slate-400 font-mono tabular-nums"
            >
              Base indicadores:{' '}
              <span className="text-blue-300 font-semibold">
                {analysisIntervalLabel} ({analysisIntervalFullLabel})
              </span>{' '}
              · RSI(14):{' '}
              <span className="text-slate-200">
                {selectedSummary.rsi14 !== null ? selectedSummary.rsi14.toFixed(1) : '—'}
              </span>{' '}
              · PER:{' '}
              <span className="text-slate-200">
                {selectedAsset.fundamentals.peRatio !== null
                  ? `${selectedAsset.fundamentals.peRatio.toFixed(1)}x`
                  : '—'}
              </span>
            </p>
          </div>

          {terminalTab === 'technical' && (
            <TechnicalAnalysisPanel
              asset={selectedAsset}
              summary={selectedSummary}
              analysisInterval={analysisInterval}
              analysisBars={analysisCandles}
              chartCandleInterval={candleInterval}
              isLoadingAnalysisCandles={isLoadingAnalysisCandles}
              onChangeAnalysisInterval={onChangeAnalysisInterval}
              realtimeTicks={selectedRealtimeTicks}
              intradayRange={intradayRange}
              onChangeIntradayRange={onChangeIntradayRange}
              isStreaming={isLiveStreaming}
              onToggleStreaming={onToggleStreaming}
              onResetRealtime={onResetRealtime}
            />
          )}
          {terminalTab === 'fundamental' && (
            <FundamentalAnalysisPanel asset={selectedAsset} allAssets={allAssets} />
          )}
          {terminalTab === 'alerts' && (
            <AlertsPanel
              alerts={selectedAssetAlerts}
              title={`Alertas Personalizadas de ${selectedAsset.ticker}`}
              subtitle={`Gestión de disparadores técnicos, de precio y fundamentales para ${selectedAsset.name}`}
              preferredTickers={preferredTickersSet}
              onCreateClick={() => onOpenAlertModal(selectedAsset.ticker)}
              onTogglePause={onToggleAlertPause}
              onReactivate={onReactivateAlert}
              onDelete={onDeleteAlert}
            />
          )}
        </div>
      </div>
    </div>
  );
};
