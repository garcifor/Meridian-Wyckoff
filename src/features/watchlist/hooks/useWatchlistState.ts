import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  buildCustomAssetProfile,
  DEFAULT_FAVORITES,
  GLOBAL_ASSET_CATALOG,
} from '../../../data/globalAssetsCatalog';
import { readJsonStorage, writeJsonStorage } from '../../../shared/utils/storage';
import type { AssetClass, AssetProfile, FavoriteAsset, Region } from '../../../types/market';
import { mergeNewCustomAssetsWithoutDuplicates } from '../../../utils/brokerCatalog';
import {
  isAssetPreferred,
  mergeFavoritesFromAssets,
  mergeSeedFavorites,
  toggleFavoritePreferred,
  togglePreferredFavoriteAsset,
} from '../../../utils/favorites';

const STORAGE_FAVS = 'meridian_favorites_v1';
const STORAGE_FAVS_UPDATED_AT = 'meridian_favorites_updated_at_v1';
const STORAGE_FAVS_CATALOG_SYNC = 'meridian_favorites_catalog_sync_v3';
const STORAGE_CUSTOM_ASSETS = 'meridian_custom_assets_v1';
const STORAGE_SELECTED = 'meridian_selected_ticker_v1';

export interface MarketAssetSelectionCandidate {
  ticker: string;
  name?: string;
  exchange?: string;
  country?: string;
  region?: Region;
  currency?: string;
  sector?: string;
  assetClass?: AssetClass;
  isin?: string;
}

export function useWatchlistState() {
  const [favorites, setFavorites] = useState<FavoriteAsset[]>(() => {
    const stored = readJsonStorage(STORAGE_FAVS, DEFAULT_FAVORITES);
    try {
      if (!localStorage.getItem(STORAGE_FAVS_CATALOG_SYNC)) {
        const merged = mergeSeedFavorites(stored, DEFAULT_FAVORITES);
        localStorage.setItem(STORAGE_FAVS_CATALOG_SYNC, '1');
        return merged;
      }
    } catch {
      // Ignore storage errors
    }
    return stored;
  });

  const [favoritesUpdatedAt, setFavoritesUpdatedAt] = useState<string>(() =>
    readJsonStorage<string>(STORAGE_FAVS_UPDATED_AT, '')
  );

  const [customAssets, setCustomAssets] = useState<AssetProfile[]>(() =>
    readJsonStorage(STORAGE_CUSTOM_ASSETS, [])
  );

  const [selectedTicker, setSelectedTicker] = useState<string>(() =>
    readJsonStorage(STORAGE_SELECTED, 'AAPL')
  );

  useEffect(() => {
    writeJsonStorage(STORAGE_FAVS, favorites);
  }, [favorites]);

  useEffect(() => {
    if (favoritesUpdatedAt) {
      writeJsonStorage(STORAGE_FAVS_UPDATED_AT, favoritesUpdatedAt);
    }
  }, [favoritesUpdatedAt]);

  const updateFavorites = useCallback(
    (updater: React.SetStateAction<FavoriteAsset[]>) => {
      setFavorites(updater);
      setFavoritesUpdatedAt(new Date().toISOString());
    },
    []
  );

  const replaceFavoritesFromSync = useCallback((items: FavoriteAsset[], updatedAt: string) => {
    setFavorites(items);
    setFavoritesUpdatedAt(updatedAt);
  }, []);

  useEffect(() => {
    writeJsonStorage(STORAGE_CUSTOM_ASSETS, customAssets);
  }, [customAssets]);

  useEffect(() => {
    writeJsonStorage(STORAGE_SELECTED, selectedTicker);
  }, [selectedTicker]);

  // Combined base asset profiles (catalog + custom + favorites fallback, before live overrides)
  const baseAssets = useMemo<AssetProfile[]>(() => {
    const merged: AssetProfile[] = [...GLOBAL_ASSET_CATALOG];
    const seen = new Set(merged.map((a) => a.ticker.toUpperCase()));

    for (const c of customAssets) {
      const upper = c.ticker.toUpperCase();
      if (!seen.has(upper)) {
        merged.push(c);
        seen.add(upper);
      }
    }

    for (const fav of favorites) {
      const upper = fav.ticker.toUpperCase();
      if (!seen.has(upper)) {
        merged.push(
          buildCustomAssetProfile({
            isin: fav.isin,
            ticker: fav.ticker,
            name: fav.name,
            exchange: fav.exchange,
            country: fav.country,
            region: fav.region,
            currency: fav.currency,
            sector: fav.sector,
            assetClass: fav.assetClass,
          })
        );
        seen.add(upper);
      }
    }

    return merged;
  }, [customAssets, favorites]);

  const preferredTickersSet = useMemo(
    () =>
      new Set(
        favorites.filter((f) => f.isPreferred).map((f) => f.ticker.trim().toUpperCase())
      ),
    [favorites]
  );

  const isTickerFavorite = useCallback(
    (ticker: string) => favorites.some((f) => f.ticker.toUpperCase() === ticker.toUpperCase()),
    [favorites]
  );

  const isTickerPreferred = useCallback(
    (ticker: string) => isAssetPreferred(favorites, ticker),
    [favorites]
  );

  const ensureMarketAsset = useCallback(
    (candidate: MarketAssetSelectionCandidate): { ticker: string; isNew: boolean } | null => {
      const upper = candidate.ticker.trim().toUpperCase();
      if (!upper) return null;
      const alreadyExists = baseAssets.some((a) => a.ticker.toUpperCase() === upper);
      if (!alreadyExists) {
        const profile = buildCustomAssetProfile({
          isin: candidate.isin || '',
          ticker: upper,
          name: candidate.name || upper,
          exchange: candidate.exchange || 'Mercado Global',
          country: candidate.country || 'Global',
          region: candidate.region || 'Global',
          currency: candidate.currency || 'USD',
          sector: candidate.sector || candidate.assetClass || 'Global',
          assetClass: candidate.assetClass || 'Acción',
        });
        setCustomAssets((prev) => {
          if (prev.some((p) => p.ticker.toUpperCase() === upper)) return prev;
          return [profile, ...prev];
        });
      }
      setSelectedTicker(upper);
      return { ticker: upper, isNew: !alreadyExists };
    },
    [baseAssets]
  );

  const toggleFavorite = useCallback(
    (asset: AssetProfile) => {
      const upper = asset.ticker.toUpperCase();
      const exists = favorites.some((f) => f.ticker.toUpperCase() === upper);
      if (exists) {
        updateFavorites((prev) => prev.filter((f) => f.ticker.toUpperCase() !== upper));
      } else {
        const fav: FavoriteAsset = {
          isin: asset.isin,
          ticker: asset.ticker,
          name: asset.name,
          exchange: asset.exchange,
          country: asset.country,
          region: asset.region,
          currency: asset.currency,
          assetClass: asset.assetClass,
          sector: asset.sector,
          addedAt: new Date().toISOString(),
          isCustom: asset.isCustom,
        };
        updateFavorites((prev) => [fav, ...prev]);
      }
    },
    [favorites, updateFavorites]
  );

  const addFavorite = useCallback((fav: FavoriteAsset): { shouldFetchLive: boolean } => {
    updateFavorites((prev) => [fav, ...prev]);
    const inCatalog = GLOBAL_ASSET_CATALOG.some(
      (a) => a.ticker.toUpperCase() === fav.ticker.toUpperCase()
    );
    if (!inCatalog) {
      const customProfile = buildCustomAssetProfile({
        isin: fav.isin,
        ticker: fav.ticker,
        name: fav.name,
        exchange: fav.exchange,
        country: fav.country,
        region: fav.region,
        currency: fav.currency,
        sector: fav.sector,
        assetClass: fav.assetClass,
      });
      setCustomAssets((prev) => {
        if (prev.some((p) => p.ticker.toUpperCase() === fav.ticker.toUpperCase())) return prev;
        return [customProfile, ...prev];
      });
      return { shouldFetchLive: true };
    }
    return { shouldFetchLive: false };
  }, [updateFavorites]);

  const removeFavorite = useCallback((ticker: string) => {
    const upper = ticker.toUpperCase();
    updateFavorites((prev) => prev.filter((f) => f.ticker.toUpperCase() !== upper));
  }, [updateFavorites]);

  const togglePreferred = useCallback((ticker: string) => {
    updateFavorites((prev) => toggleFavoritePreferred(prev, ticker));
  }, [updateFavorites]);

  const toggleMarketPreferred = useCallback((asset: AssetProfile) => {
    updateFavorites((prev) => togglePreferredFavoriteAsset(prev, asset));
  }, [updateFavorites]);

  const importMarketAssets = useCallback(
    (
      profiles: AssetProfile[],
      options?: { addToFavorites?: boolean; markPreferred?: boolean }
    ) => {
      const { added, skippedCount, nextCustomAssets } = mergeNewCustomAssetsWithoutDuplicates({
        allExistingAssets: baseAssets,
        existingCustomAssets: customAssets,
        incomingProfiles: profiles,
      });

      if (added.length > 0) {
        setCustomAssets(nextCustomAssets);
      }

      let addedFavoritesCount = 0;
      if (options?.addToFavorites || options?.markPreferred) {
        const existingFavTickers = new Set(favorites.map((f) => f.ticker.trim().toUpperCase()));
        const uniqueIncoming = new Set(profiles.map((p) => p.ticker.trim().toUpperCase()));
        for (const t of uniqueIncoming) {
          if (t && !existingFavTickers.has(t)) addedFavoritesCount++;
        }
        updateFavorites((prev) =>
          mergeFavoritesFromAssets(prev, profiles, {
            markPreferred: Boolean(options?.markPreferred),
          })
        );
      }

      return { added, addedCount: added.length, skippedCount, addedFavoritesCount };
    },
    [baseAssets, customAssets, favorites, updateFavorites]
  );

  return {
    favorites,
    favoritesUpdatedAt,
    replaceFavoritesFromSync,
    customAssets,
    selectedTicker,
    setSelectedTicker,
    baseAssets,
    preferredTickersSet,
    isTickerFavorite,
    isTickerPreferred,
    ensureMarketAsset,
    toggleFavorite,
    addFavorite,
    removeFavorite,
    togglePreferred,
    toggleMarketPreferred,
    importMarketAssets,
  };
}
