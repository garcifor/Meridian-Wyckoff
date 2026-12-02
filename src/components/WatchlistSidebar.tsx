import React, { useMemo, useState } from 'react';
import { Bell, Bookmark, Search, Star } from 'lucide-react';
import type { AssetProfile, FavoriteAsset, PriceAlert } from '../types/market';
import { formatAssetPrice, formatNumber, formatPercent, resolveAssetYieldPct } from '../utils/formatters';
import { countPreferredFavorites } from '../utils/favorites';

interface WatchlistSidebarProps {
  assets: AssetProfile[];
  favorites: FavoriteAsset[];
  alerts: PriceAlert[];
  selectedTicker: string;
  onSelectAsset: (ticker: string) => void;
  onTogglePreferred?: (asset: AssetProfile) => void;
  onOpenFavoritesWindow: () => void;
}

export const WatchlistSidebar: React.FC<WatchlistSidebarProps> = React.memo(({
  assets,
  favorites,
  alerts,
  selectedTicker,
  onSelectAsset,
  onTogglePreferred,
  onOpenFavoritesWindow,
}) => {
  const [filterQuery, setFilterQuery] = useState('');
  const [listMode, setListMode] = useState<'favorites' | 'global'>('favorites');
  const [onlyPreferred, setOnlyPreferred] = useState(false);

  const favoriteTickers = useMemo(
    () => new Set(favorites.map((f) => f.ticker.toUpperCase())),
    [favorites]
  );

  const preferredTickers = useMemo(
    () => new Set(favorites.filter((f) => f.isPreferred).map((f) => f.ticker.toUpperCase())),
    [favorites]
  );

  const preferredCount = useMemo(() => countPreferredFavorites(favorites), [favorites]);

  const alertCountByTicker = useMemo(() => {
    const map: Record<string, { active: number; triggered: number }> = {};
    for (const alert of alerts) {
      const key = alert.assetTicker.toUpperCase();
      if (!map[key]) map[key] = { active: 0, triggered: 0 };
      if (alert.status === 'active') map[key].active++;
      if (alert.status === 'triggered') map[key].triggered++;
    }
    return map;
  }, [alerts]);

  const displayedAssets = useMemo(() => {
    const q = filterQuery.trim().toLowerCase();
    const base =
      listMode === 'favorites'
        ? assets.filter((a) => {
            const upper = a.ticker.toUpperCase();
            if (!favoriteTickers.has(upper)) return false;
            if (onlyPreferred && !preferredTickers.has(upper)) return false;
            return true;
          })
        : assets;

    if (!q) return base;
    return base.filter(
      (a) =>
        a.ticker.toLowerCase().includes(q) ||
        a.isin.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q)
    );
  }, [assets, favoriteTickers, preferredTickers, filterQuery, listMode, onlyPreferred]);

  return (
    <aside
      aria-label="Lista de seguimiento y mercados"
      className="w-full lg:w-[276px] lg:sticky lg:top-14 lg:h-[calc(100vh-3.5rem)] border-b lg:border-b-0 lg:border-r border-slate-800 bg-[#0F1523] flex flex-col shrink-0"
    >
      <div className="p-3 border-b border-slate-800 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1 p-0.5 bg-[#0B101B] border border-slate-800 rounded-md flex-1">
            <button
              type="button"
              onClick={() => setListMode('favorites')}
              className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                listMode === 'favorites'
                  ? 'bg-slate-800 text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Favoritos ({favorites.length})
            </button>
            <button
              type="button"
              onClick={() => setListMode('global')}
              className={`flex-1 px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                listMode === 'global'
                  ? 'bg-slate-800 text-slate-50'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Global ({assets.length})
            </button>
          </div>
          <button
            type="button"
            onClick={onOpenFavoritesWindow}
            aria-label="Abrir ventana de gestión de favoritos"
            title="Gestionar favoritos"
            className="p-1.5 text-slate-400 hover:text-slate-100 border border-slate-800 hover:border-slate-700 rounded-md transition-colors cursor-pointer"
          >
            <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1 min-w-0">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={filterQuery}
              onChange={(e) => setFilterQuery(e.target.value)}
              placeholder="Filtrar ISIN, ticker o nombre..."
              aria-label="Filtrar activos por ISIN, ticker o nombre"
              className="w-full bg-[#0B101B] border border-slate-800 focus:border-blue-500 rounded-md pl-8 pr-2.5 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>
          {listMode === 'favorites' && (
            <button
              type="button"
              onClick={() => setOnlyPreferred((v) => !v)}
              aria-pressed={onlyPreferred}
              aria-label={`Filtrar solo preferentes (${preferredCount})`}
              title={`Solo preferentes (${preferredCount})`}
              className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors shrink-0 cursor-pointer ${
                onlyPreferred
                  ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                  : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-amber-200 hover:border-slate-700'
              }`}
            >
              <Star
                className={`w-3 h-3 ${onlyPreferred ? 'fill-amber-400 text-amber-400' : ''}`}
                aria-hidden="true"
              />
              <span className="font-mono tabular-nums">{preferredCount}</span>
            </button>
          )}
        </div>
      </div>

      <div className="favorites-elevator-scroll flex-1 overflow-y-auto max-h-44 lg:max-h-none divide-y divide-slate-800/70">
        {displayedAssets.length === 0 ? (
          <div className="p-5 text-center space-y-2">
            <p className="text-xs text-slate-400">
              {listMode === 'favorites' && favorites.length === 0
                ? 'Aún no tienes activos en favoritos.'
                : onlyPreferred
                ? 'No hay preferentes que coincidan con el filtro.'
                : 'No hay activos que coincidan con el filtro.'}
            </p>
            <button
              type="button"
              onClick={onOpenFavoritesWindow}
              className="text-xs font-medium text-blue-400 hover:text-blue-300 cursor-pointer"
            >
              Gestionar favoritos y preferentes
            </button>
          </div>
        ) : (
          displayedAssets.map((asset) => {
            const isSelected = asset.ticker === selectedTicker;
            const isPositive = asset.changePercent >= 0;
            const alertStats = alertCountByTicker[asset.ticker.toUpperCase()];
            const isPref = preferredTickers.has(asset.ticker.toUpperCase());
            return (
              <div
                key={asset.ticker}
                className={`flex items-center gap-1 px-2.5 py-2 transition-colors ${
                  isSelected
                    ? 'bg-blue-600/12 text-slate-50'
                    : 'hover:bg-slate-800/40 text-slate-200'
                }`}
              >
                {onTogglePreferred ? (
                  <button
                    type="button"
                    onClick={() => onTogglePreferred(asset)}
                    aria-pressed={isPref}
                    aria-label={
                      isPref
                        ? `Quitar preferente a ${asset.ticker}`
                        : `Marcar ${asset.ticker} como preferente`
                    }
                    title={isPref ? 'Preferente (clic para quitar)' : 'Marcar como preferente'}
                    className={`p-1 rounded transition-colors shrink-0 cursor-pointer ${
                      isPref
                        ? 'text-amber-400 hover:bg-amber-500/15'
                        : 'text-slate-600 hover:text-amber-300 hover:bg-slate-800'
                    }`}
                  >
                    <Star
                      className={`w-3.5 h-3.5 ${isPref ? 'fill-amber-400 text-amber-400' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                ) : (
                  isPref && (
                    <Star
                      className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0 ml-1"
                      aria-label="Preferente"
                    />
                  )
                )}

                <button
                  type="button"
                  onClick={() => onSelectAsset(asset.ticker)}
                  aria-label={`Seleccionar ${asset.name} (${asset.ticker})`}
                  className="flex-1 min-w-0 text-left flex items-center justify-between gap-2 cursor-pointer py-0.5"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5">
                      <span className="font-mono text-xs font-semibold text-slate-100 truncate">
                        {asset.ticker}
                      </span>
                      {alertStats && (alertStats.active > 0 || alertStats.triggered > 0) && (
                        <Bell
                          className={`w-3 h-3 shrink-0 ${
                            alertStats.triggered > 0 ? 'text-amber-400' : 'text-blue-400'
                          }`}
                          aria-label={`${alertStats.active + alertStats.triggered} alertas`}
                        />
                      )}
                    </div>
                    <p className="text-[11px] text-slate-400 truncate mt-0.5">{asset.name}</p>
                    <p className="font-mono text-[10px] text-slate-500 truncate tabular-nums">
                      {asset.isin === 'SIN-ISIN' ? asset.exchange : asset.isin}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs font-semibold text-slate-100 tabular-nums">
                      {formatAssetPrice(asset.price, asset)}
                    </div>
                    <div
                      className={`font-mono text-[11px] font-medium tabular-nums mt-0.5 ${
                        isPositive ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercent(asset.changePercent)}
                    </div>
                    {asset.assetClass === 'Bono' && (() => {
                      const yPct = resolveAssetYieldPct(asset);
                      return yPct !== null ? (
                        <div className="font-mono text-[10px] text-amber-300/90 tabular-nums">
                          Rend. {formatNumber(yPct, 2)}%
                        </div>
                      ) : null;
                    })()}
                  </div>
                </button>
              </div>
            );
          })
        )}
      </div>
    </aside>
  );
});
