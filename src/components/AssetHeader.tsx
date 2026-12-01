import React from 'react';
import { BellPlus, Bookmark, Brain, RefreshCw, Star } from 'lucide-react';
import { isSameSyncedAsset, type SharedLiveQuote } from '../shared/contracts/liveQuote';
import type { AssetProfile } from '../types/market';
import {
  formatAssetPrice,
  formatNumber,
  formatPercent,
  formatVolume,
  isDirectBondQuotedInPercent,
  resolveAssetYieldPct,
} from '../utils/formatters';
import { getAssetSourceSummary } from '../utils/fundamentalGlossary';

interface AssetHeaderProps {
  asset: AssetProfile;
  liveQuote?: SharedLiveQuote | null;
  isLiveStreaming?: boolean;
  isFavorite: boolean;
  isPreferred: boolean;
  activeAlertsCount: number;
  isRefreshing: boolean;
  onToggleFavorite: (asset: AssetProfile) => void;
  onTogglePreferred: (asset: AssetProfile) => void;
  onOpenAlertModal: () => void;
  onRefreshQuote: () => void;
  onOpenInWyckoffStudio?: (asset: AssetProfile) => void;
}

export const AssetHeader: React.FC<AssetHeaderProps> = ({
  asset,
  liveQuote,
  isLiveStreaming = false,
  isFavorite,
  isPreferred,
  activeAlertsCount,
  isRefreshing,
  onToggleFavorite,
  onTogglePreferred,
  onOpenAlertModal,
  onRefreshQuote,
  onOpenInWyckoffStudio,
}) => {
  const isPositive = asset.change >= 0;
  const sources = getAssetSourceSummary(asset);
  const isBondPercent = isDirectBondQuotedInPercent(asset);
  const currentYieldPct = resolveAssetYieldPct(asset);

  return (
    <section
      aria-label="Resumen del activo seleccionado"
      className="border-b border-slate-800 bg-[#0F1523] px-4 lg:px-6 py-4"
    >
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4">
        {/* Left: Identity & Unboxed Metadata */}
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <h1 className="text-xl lg:text-2xl font-display font-bold text-slate-50 tracking-tight">
              {asset.name}
            </h1>
            <span className="font-mono text-sm font-semibold text-blue-400">
              {asset.ticker}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-400">
            {asset.isin && asset.isin !== 'SIN-ISIN' && (
              <>
                <span className="font-mono text-slate-300 tabular-nums">
                  ISIN: {asset.isin}
                </span>
                <span aria-hidden="true">·</span>
              </>
            )}
            <span>{asset.exchange}</span>
            <span aria-hidden="true">·</span>
            <span>{asset.country}</span>
            <span aria-hidden="true">·</span>
            <span>{asset.assetClass}</span>
            <span aria-hidden="true">·</span>
            <span>{asset.sector}</span>
            <span aria-hidden="true">·</span>
            <span>
              {isBondPercent
                ? `Cotiz.: % s/ nominal (${asset.currency})`
                : `Divisa: ${asset.currency}`}
            </span>
            <span aria-hidden="true">·</span>
            <span
              data-testid="header-data-source"
              title={sources.quoteDetail}
              className="text-slate-400"
            >
              Fuente: <span className="text-slate-300">{sources.quoteShort}</span>
            </span>
          </div>
        </div>

        {/* Right: Price, Ranges & Primary Asset Actions */}
        <div className="flex flex-wrap items-center gap-5 lg:gap-7">
          <div>
            {(() => {
              const priceDecimals = asset.assetClass === 'Divisa' || asset.price < 2 ? 4 : 2;
              return (
                <>
                  <div className="flex flex-wrap items-baseline gap-2.5">
                    <span
                      data-testid="selected-asset-price"
                      className="font-mono text-2xl font-bold text-slate-50 tabular-nums"
                    >
                      {formatAssetPrice(asset.price, asset, priceDecimals)}
                    </span>
                    {isBondPercent && (
                      <span className="text-[11px] font-mono text-slate-400">
                        s/ nominal
                      </span>
                    )}
                      <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {isPositive ? '+' : ''}
                      {formatAssetPrice(asset.change, asset, priceDecimals)} ({formatPercent(asset.changePercent)})
                    </span>
                    {!isBondPercent && liveQuote && isSameSyncedAsset(liveQuote.symbol, asset.ticker) && (
                      <span
                        data-testid="terminal-live-bid-ask"
                        className="inline-flex items-center gap-2 rounded border border-slate-700/80 bg-[#0B101B] px-2 py-0.5 text-[11px] font-mono tabular-nums"
                        title="Precio y libro sincronizados en tiempo real con Wyckoff Studio y Operativa"
                      >
                        <span className="inline-flex items-center gap-1 text-emerald-300 font-semibold">
                          <span
                            className={`w-1.5 h-1.5 rounded-full ${
                              isLiveStreaming ? 'bg-emerald-400 animate-pulse' : 'bg-slate-500'
                            }`}
                          />
                          LIVE
                        </span>
                        <span className="text-rose-300">
                          BID <strong>{liveQuote.bid.toFixed(priceDecimals)}</strong>
                        </span>
                        <span className="text-emerald-300">
                          ASK <strong>{liveQuote.ask.toFixed(priceDecimals)}</strong>
                        </span>
                        <span className="text-[10px] text-slate-500">
                          {liveQuote.bidAskSource === 'real' ? 'L1' : 'Est.'}
                        </span>
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-400 font-mono tabular-nums mt-0.5">
                    <span>
                      Día: {formatAssetPrice(asset.dayLow, asset, priceDecimals)} –{' '}
                      {formatAssetPrice(asset.dayHigh, asset, priceDecimals)}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>Vol: {formatVolume(asset.volume)}</span>
                    {asset.assetClass === 'Bono' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          data-testid="selected-asset-current-yield"
                          className="text-emerald-300 font-semibold"
                        >
                          Rend. actual:{' '}
                          {currentYieldPct !== null ? formatPercent(currentYieldPct, false) : '—'}
                        </span>
                        {asset.fundamentals.couponPct !== undefined &&
                          asset.fundamentals.couponPct !== null && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span>
                                Cupón: {formatNumber(asset.fundamentals.couponPct, 2)}%
                              </span>
                            </>
                          )}
                      </>
                    )}
                  </div>
                </>
              );
            })()}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenInWyckoffStudio && (
              <button
                type="button"
                onClick={() => onOpenInWyckoffStudio(asset)}
                data-testid="asset-header-wyckoff-btn"
                title="Abrir este activo en Wyckoff Studio (gráfico multi-panel, Volume Profile, Weis Wave y Copiloto)"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border border-fuchsia-500/50 bg-fuchsia-600/20 text-fuchsia-200 hover:bg-fuchsia-600/35 hover:border-fuchsia-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                <Brain className="w-3.5 h-3.5 text-fuchsia-300" aria-hidden="true" />
                <span>Wyckoff Studio</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => onTogglePreferred(asset)}
              aria-pressed={isPreferred}
              data-testid="asset-header-preferred-btn"
              title={
                isPreferred
                  ? 'Marcado como preferente (estrella amarilla sincronizada en toda la aplicación)'
                  : 'Marcar como preferente (estrella amarilla en toda la aplicación)'
              }
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                isPreferred
                  ? 'bg-amber-500/15 border-amber-500/45 text-amber-300 hover:bg-amber-500/20'
                  : 'bg-[#0B101B] border-slate-700 text-slate-300 hover:border-amber-500/40 hover:text-amber-200'
              }`}
            >
              <Star
                className={`w-3.5 h-3.5 ${isPreferred ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              <span>{isPreferred ? 'Preferente' : 'Marcar Preferente'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleFavorite(asset)}
              aria-pressed={isFavorite}
              data-testid="asset-header-favorite-btn"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                isFavorite
                  ? 'bg-blue-600/15 border-blue-500/45 text-blue-300 hover:bg-blue-600/25'
                  : 'bg-[#0B101B] border-slate-700 text-slate-200 hover:border-slate-500'
              }`}
            >
              <Bookmark
                className={`w-3.5 h-3.5 ${isFavorite ? 'fill-blue-400 text-blue-400' : ''}`}
                aria-hidden="true"
              />
              <span>{isFavorite ? 'En Favoritos' : 'Guardar Favorito'}</span>
            </button>

            <button
              type="button"
              onClick={onOpenAlertModal}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-blue-500 hover:text-blue-300 transition-colors whitespace-nowrap cursor-pointer"
            >
              <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                Crear Alerta{activeAlertsCount > 0 ? ` (${activeAlertsCount})` : ''}
              </span>
            </button>

            <button
              type="button"
              onClick={onRefreshQuote}
              disabled={isRefreshing}
              aria-label="Actualizar cotización del activo"
              title="Actualizar cotización"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-300 hover:text-slate-100 hover:border-slate-500 disabled:opacity-50 transition-colors cursor-pointer"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span className="hidden sm:inline">Actualizar</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
};
