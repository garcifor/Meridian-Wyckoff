import type { AssetClass, AssetProfile, FavoriteAsset } from '../types/market';

export type FavoriteScopeFilter = 'all' | 'spain' | 'international' | 'indices';
export type FavoriteClassFilter = 'all' | AssetClass;

export const FAVORITE_CLASS_FILTER_OPTIONS: Array<{
  id: FavoriteClassFilter;
  label: string;
}> = [
  { id: 'all', label: 'Todos los tipos' },
  { id: 'Acción', label: 'Acciones' },
  { id: 'Índice', label: 'Índices' },
  { id: 'ETF', label: 'ETF' },
  { id: 'Bono', label: 'Bonos' },
  { id: 'Fondo de Inversión', label: 'Fondos de Inversión' },
  { id: 'Divisa', label: 'Divisas' },
  { id: 'Materia Prima', label: 'Materias Primas' },
  { id: 'Cripto', label: 'Cripto' },
];

export interface FavoritesFilterOptions {
  query?: string;
  onlyPreferred?: boolean;
  scope?: FavoriteScopeFilter;
  assetClass?: FavoriteClassFilter;
}

/**
 * Classifies a favorite asset into Spain, Indices, or International for quick tab filtering.
 */
export function classifyFavoriteScope(
  fav: Pick<FavoriteAsset, 'assetClass' | 'country' | 'ticker' | 'exchange'>
): Exclude<FavoriteScopeFilter, 'all'> {
  const upperTicker = fav.ticker.toUpperCase();
  if (
    fav.assetClass === 'Índice' ||
    (upperTicker.startsWith('^') && fav.assetClass !== 'Bono')
  ) {
    return 'indices';
  }
  const country = fav.country.toLowerCase();
  const exchange = fav.exchange.toLowerCase();
  if (
    country.includes('españa') ||
    upperTicker.endsWith('.MC') ||
    exchange.includes('madrid') ||
    exchange.includes('cnmv')
  ) {
    return 'spain';
  }
  return 'international';
}

/**
 * Counts favorites per AssetClass (plus 'all').
 */
export function countFavoritesByClass(
  favorites: FavoriteAsset[]
): Record<FavoriteClassFilter, number> {
  const counts: Record<FavoriteClassFilter, number> = {
    all: favorites.length,
    Acción: 0,
    Índice: 0,
    ETF: 0,
    Bono: 0,
    'Fondo de Inversión': 0,
    Divisa: 0,
    'Materia Prima': 0,
    Cripto: 0,
  };
  for (const fav of favorites) {
    if (fav.assetClass in counts) {
      counts[fav.assetClass] += 1;
    }
  }
  return counts;
}

/**
 * Toggles the `isPreferred` flag for a favorite asset matching `ticker` (case-insensitive).
 */
export function toggleFavoritePreferred(
  favorites: FavoriteAsset[],
  ticker: string
): FavoriteAsset[] {
  const target = ticker.trim().toUpperCase();
  return favorites.map((fav) =>
    fav.ticker.toUpperCase() === target
      ? { ...fav, isPreferred: !fav.isPreferred }
      : fav
  );
}

/**
 * Toggles the preferred star from Markets/Screener for an `AssetProfile`.
 * - If already in `favorites` with `isPreferred: true`, unmarks `isPreferred` (keeps it in favorites).
 * - If already in `favorites` without `isPreferred`, marks `isPreferred: true` without duplicating.
 * - If not in `favorites`, adds it at the top already marked with `isPreferred: true`.
 */
export function togglePreferredFavoriteAsset(
  favorites: FavoriteAsset[],
  asset: Pick<
    AssetProfile,
    | 'isin'
    | 'ticker'
    | 'name'
    | 'exchange'
    | 'country'
    | 'region'
    | 'currency'
    | 'assetClass'
    | 'sector'
    | 'isCustom'
  >,
  nowIso: string = new Date().toISOString()
): FavoriteAsset[] {
  const upper = asset.ticker.trim().toUpperCase();
  const exists = favorites.some((f) => f.ticker.toUpperCase() === upper);
  if (exists) {
    return toggleFavoritePreferred(favorites, upper);
  }
  const newFav: FavoriteAsset = {
    isin: asset.isin,
    ticker: asset.ticker,
    name: asset.name,
    exchange: asset.exchange,
    country: asset.country,
    region: asset.region,
    currency: asset.currency,
    assetClass: asset.assetClass,
    sector: asset.sector,
    addedAt: nowIso,
    isCustom: asset.isCustom,
    isPreferred: true,
  };
  return [newFav, ...favorites];
}

/**
 * Returns the count of favorites marked as preferred.
 */
export function countPreferredFavorites(favorites: FavoriteAsset[]): number {
  return favorites.reduce((count, fav) => count + (fav.isPreferred ? 1 : 0), 0);
}

/**
 * Merges new catalog seed favorites into an existing user favorites list without duplicating tickers
 * and while preserving user notes, order, and existing preferred marks.
 */
export function mergeSeedFavorites(
  existing: FavoriteAsset[],
  seeds: FavoriteAsset[]
): FavoriteAsset[] {
  const seenTickers = new Set(existing.map((f) => f.ticker.toUpperCase()));
  const additions = seeds.filter((seed) => !seenTickers.has(seed.ticker.toUpperCase()));
  return [...existing, ...additions];
}

/**
 * Filters favorites by preferred mark, geographic/index scope, asset class, and free-text query.
 */
export function filterFavoritesList(
  favorites: FavoriteAsset[],
  options: FavoritesFilterOptions = {}
): FavoriteAsset[] {
  const {
    query = '',
    onlyPreferred = false,
    scope = 'all',
    assetClass = 'all',
  } = options;
  const q = query.trim().toLowerCase();

  return favorites.filter((fav) => {
    if (onlyPreferred && !fav.isPreferred) return false;
    if (scope !== 'all' && classifyFavoriteScope(fav) !== scope) return false;
    if (assetClass !== 'all' && fav.assetClass !== assetClass) return false;
    if (!q) return true;
    return (
      fav.isin.toLowerCase().includes(q) ||
      fav.ticker.toLowerCase().includes(q) ||
      fav.name.toLowerCase().includes(q) ||
      fav.exchange.toLowerCase().includes(q) ||
      fav.country.toLowerCase().includes(q) ||
      fav.assetClass.toLowerCase().includes(q)
    );
  });
}

export function isAssetPreferred(
  favorites: FavoriteAsset[],
  ticker: string
): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return false;
  return favorites.some((f) => f.ticker.trim().toUpperCase() === upper && Boolean(f.isPreferred));
}

export function isAssetFavorite(
  favorites: FavoriteAsset[],
  ticker: string
): boolean {
  const upper = ticker.trim().toUpperCase();
  if (!upper) return false;
  return favorites.some((f) => f.ticker.trim().toUpperCase() === upper);
}

export function mergeFavoritesFromAssets(
  favorites: FavoriteAsset[],
  assets: Array<
    Pick<
      AssetProfile,
      | 'isin'
      | 'ticker'
      | 'name'
      | 'exchange'
      | 'country'
      | 'region'
      | 'currency'
      | 'assetClass'
      | 'sector'
      | 'isCustom'
    >
  >,
  options: { markPreferred?: boolean; nowIso?: string } = {}
): FavoriteAsset[] {
  const { markPreferred = false, nowIso = new Date().toISOString() } = options;
  let next = [...favorites];
  const indexByTicker = new Map<string, number>();
  next.forEach((f, idx) => indexByTicker.set(f.ticker.trim().toUpperCase(), idx));

  const additions: FavoriteAsset[] = [];
  for (const asset of assets) {
    const upper = asset.ticker.trim().toUpperCase();
    if (!upper) continue;
    const existingIdx = indexByTicker.get(upper);
    if (existingIdx !== undefined) {
      if (markPreferred && !next[existingIdx].isPreferred) {
        next[existingIdx] = { ...next[existingIdx], isPreferred: true };
      }
      continue;
    }
    const newFav: FavoriteAsset = {
      isin: asset.isin,
      ticker: upper,
      name: asset.name,
      exchange: asset.exchange,
      country: asset.country,
      region: asset.region,
      currency: asset.currency,
      assetClass: asset.assetClass,
      sector: asset.sector,
      addedAt: nowIso,
      isCustom: asset.isCustom,
      isPreferred: markPreferred,
    };
    indexByTicker.set(upper, -1);
    additions.push(newFav);
  }

  return [...additions, ...next];
}
