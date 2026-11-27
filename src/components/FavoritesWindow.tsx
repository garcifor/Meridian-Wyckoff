import React, { useEffect, useMemo, useState } from 'react';
import { BellPlus, ChevronDown, ChevronUp, LineChart, Plus, Search, Star, Trash2, X } from 'lucide-react';
import type {
  AssetClass,
  AssetProfile,
  FavoriteAsset,
  PriceAlert,
  Region,
} from '../types/market';
import { normalizeIsin, validateIsin } from '../utils/isin';
import { computeTechnicalSummary } from '../utils/technicalAnalysis';
import {
  formatAssetPrice,
  formatNumber,
  formatPercent,
  isDirectBondQuotedInPercent,
  resolveAssetYieldPct,
} from '../utils/formatters';
import {
  classifyFavoriteScope,
  countFavoritesByClass,
  countPreferredFavorites,
  FAVORITE_CLASS_FILTER_OPTIONS,
  filterFavoritesList,
  type FavoriteClassFilter,
  type FavoriteScopeFilter,
} from '../utils/favorites';

interface FavoritesWindowProps {
  mode: 'view' | 'modal';
  assets: AssetProfile[];
  favorites: FavoriteAsset[];
  alerts: PriceAlert[];
  onClose?: () => void;
  onAddFavorite: (fav: FavoriteAsset) => void;
  onRemoveFavorite: (ticker: string) => void;
  onTogglePreferred: (ticker: string) => void;
  onAnalyzeAsset: (ticker: string) => void;
  onOpenAlertForAsset: (ticker: string) => void;
}

interface SearchSuggestion {
  isin: string;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  sector: string;
  assetClass: AssetClass;
  source: 'catalog' | 'live';
}

const ASSET_CLASSES: AssetClass[] = [
  'Acción',
  'ETF',
  'Índice',
  'Bono',
  'Fondo de Inversión',
  'Divisa',
  'Materia Prima',
  'Cripto',
];

const REGIONS: Region[] = [
  'Norteamérica',
  'Europa',
  'Asia-Pacífico',
  'Latinoamérica',
  'Global',
];

function deriveTickerFromInputs(name: string, isin: string): string {
  const letters = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter((w) => !['BANCO', 'DE', 'LA', 'EL', 'SA', 'SL', 'INC', 'CORP', 'THE', 'GROUP'].includes(w));
  const base = (letters[0] || isin.slice(0, 8) || 'ACTIVO').slice(0, 8);
  return base;
}

export const FavoritesWindow: React.FC<FavoritesWindowProps> = ({
  mode,
  assets,
  favorites,
  alerts,
  onClose,
  onAddFavorite,
  onRemoveFavorite,
  onTogglePreferred,
  onAnalyzeAsset,
  onOpenAlertForAsset,
}) => {
  const [isinInput, setIsinInput] = useState('');
  const [tickerInput, setTickerInput] = useState('');
  const [nameInput, setNameInput] = useState('');
  const [exchangeInput, setExchangeInput] = useState('BME Madrid');
  const [currencyInput, setCurrencyInput] = useState('EUR');
  const [assetClassInput, setAssetClassInput] = useState<AssetClass>('Acción');
  const [regionInput, setRegionInput] = useState<Region>('Europa');
  const [notesInput, setNotesInput] = useState('');
  const [catalogSearch, setCatalogSearch] = useState('');
  const [liveResults, setLiveResults] = useState<SearchSuggestion[]>([]);
  const [favoritesFilter, setFavoritesFilter] = useState('');
  const [onlyPreferred, setOnlyPreferred] = useState(false);
  const [scopeFilter, setScopeFilter] = useState<FavoriteScopeFilter>('all');
  const [assetClassFilter, setAssetClassFilter] = useState<FavoriteClassFilter>('all');
  const [isAddFormExpanded, setIsAddFormExpanded] = useState(mode === 'modal');
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);

  const assetByTicker = useMemo(() => {
    const map: Record<string, AssetProfile> = {};
    for (const a of assets) {
      map[a.ticker.toUpperCase()] = a;
    }
    return map;
  }, [assets]);

  const favoriteTickers = useMemo(
    () => new Set(favorites.map((f) => f.ticker.toUpperCase())),
    [favorites]
  );

  // Query backend search endpoint (catalog + live Yahoo Finance) when typing
  useEffect(() => {
    const q = catalogSearch.trim();
    if (q.length < 2) {
      setLiveResults([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/market/search?q=${encodeURIComponent(q)}`, {
          signal: controller.signal,
        });
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchSuggestion[] };
          if (Array.isArray(data.results)) {
            setLiveResults(data.results);
          }
        }
      } catch {
        // Ignore abort/offline errors
      }
    }, 220);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [catalogSearch]);

  const catalogMatches = useMemo<SearchSuggestion[]>(() => {
    const q = catalogSearch.trim().toLowerCase();
    if (!q) return [];
    const local: SearchSuggestion[] = assets
      .filter(
        (a) =>
          a.isin.toLowerCase().includes(q) ||
          a.ticker.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q)
      )
      .map((a) => ({
        isin: a.isin,
        ticker: a.ticker,
        name: a.name,
        exchange: a.exchange,
        country: a.country,
        region: a.region,
        currency: a.currency,
        sector: a.sector,
        assetClass: a.assetClass,
        source: 'catalog' as const,
      }));

    const seen = new Set(local.map((m) => m.ticker.toUpperCase()));
    const combined = [...local];
    for (const live of liveResults) {
      if (!seen.has(live.ticker.toUpperCase())) {
        combined.push(live);
        seen.add(live.ticker.toUpperCase());
      }
    }
    return combined.slice(0, 8);
  }, [assets, catalogSearch, liveResults]);

  const alertCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const al of alerts) {
      const k = al.assetTicker.toUpperCase();
      map[k] = (map[k] || 0) + 1;
    }
    return map;
  }, [alerts]);

  const preferredCount = useMemo(() => countPreferredFavorites(favorites), [favorites]);

  const scopeCounts = useMemo(() => {
    const counts = { all: favorites.length, spain: 0, international: 0, indices: 0 };
    for (const fav of favorites) {
      counts[classifyFavoriteScope(fav)] += 1;
    }
    return counts;
  }, [favorites]);

  const classCounts = useMemo(() => countFavoritesByClass(favorites), [favorites]);

  const filteredFavorites = useMemo(
    () =>
      filterFavoritesList(favorites, {
        query: favoritesFilter,
        onlyPreferred,
        scope: scopeFilter,
        assetClass: assetClassFilter,
      }),
    [favorites, favoritesFilter, onlyPreferred, scopeFilter, assetClassFilter]
  );

  const handlePrefillFromSuggestion = (item: SearchSuggestion) => {
    setIsinInput(item.isin || '');
    setTickerInput(item.ticker);
    setNameInput(item.name);
    setExchangeInput(item.exchange);
    setCurrencyInput(item.currency);
    setAssetClassInput(item.assetClass);
    setRegionInput(item.region);
    setCatalogSearch('');
    setFormError(null);
    setFormSuccess(null);
  };

  const handleQuickAddSuggestion = (item: SearchSuggestion) => {
    setFormError(null);
    setFormSuccess(null);
    const upperTicker = item.ticker.toUpperCase();
    if (favoriteTickers.has(upperTicker)) {
      setFormError(`El activo ${item.ticker} ya se encuentra en tu lista de favoritos.`);
      return;
    }
    const matchedCatalog = assets.find(
      (a) => a.ticker.toUpperCase() === upperTicker
    );
    const newFav: FavoriteAsset = {
      isin: item.isin || 'SIN-ISIN',
      ticker: upperTicker,
      name: item.name,
      exchange: item.exchange || 'Mercado Internacional',
      country: item.country || 'Global',
      region: item.region || 'Global',
      currency: item.currency || 'USD',
      assetClass: item.assetClass || 'Acción',
      sector: item.sector || 'Multisectorial',
      addedAt: new Date().toISOString(),
      isCustom: !matchedCatalog,
    };
    onAddFavorite(newFav);
    setCatalogSearch('');
    setFormSuccess(`${newFav.name} (${newFav.ticker}) añadido a Favoritos.`);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    const rawIsin = normalizeIsin(isinInput);
    const rawTicker = tickerInput.trim().toUpperCase();
    const rawName = nameInput.trim();

    // Try smart catalog match if the user only filled one or two fields (e.g. only "Banco Sabadell" or only "SAB.MC")
    const smartMatch = assets.find((a) => {
      if (rawIsin && a.isin.toUpperCase() === rawIsin) return true;
      if (rawTicker && a.ticker.toUpperCase() === rawTicker) return true;
      if (rawName && rawName.length >= 3 && a.name.toLowerCase().includes(rawName.toLowerCase())) {
        return true;
      }
      return false;
    });

    const finalIsinRaw = rawIsin || smartMatch?.isin || '';
    const finalName = rawName || smartMatch?.name || '';
    let finalTicker = rawTicker || smartMatch?.ticker || '';

    if (!finalName && !finalTicker && !finalIsinRaw) {
      setFormError('Introduce al menos el nombre del activo y su ticker o código ISIN.');
      return;
    }

    if (!finalName) {
      setFormError('Introduce el nombre del activo (ej. Banco de Sabadell, S.A.).');
      return;
    }

    // Validate ISIN only if the user provided one (optional when Ticker + Nombre are provided)
    let resolvedIsin = 'SIN-ISIN';
    if (finalIsinRaw) {
      const isinCheck = validateIsin(finalIsinRaw);
      if (!isinCheck.valid) {
        setFormError(isinCheck.error || 'El código ISIN introducido no es válido.');
        return;
      }
      resolvedIsin = isinCheck.normalized;
    }

    if (!finalTicker) {
      finalTicker = deriveTickerFromInputs(finalName, resolvedIsin);
    }

    if (finalTicker.length > 16) {
      setFormError('El ticker no puede superar los 16 caracteres.');
      return;
    }

    const duplicate = favorites.find(
      (f) =>
        f.ticker.toUpperCase() === finalTicker ||
        (resolvedIsin !== 'SIN-ISIN' && f.isin.toUpperCase() === resolvedIsin)
    );
    if (duplicate) {
      setFormError(
        `El activo ${duplicate.ticker} (${duplicate.isin}) ya se encuentra en tu lista de favoritos.`
      );
      return;
    }

    const matchedCatalog =
      smartMatch ||
      assets.find(
        (a) =>
          a.ticker.toUpperCase() === finalTicker ||
          (resolvedIsin !== 'SIN-ISIN' && a.isin.toUpperCase() === resolvedIsin)
      );

    const newFav: FavoriteAsset = {
      isin: resolvedIsin,
      ticker: finalTicker,
      name: finalName,
      exchange: matchedCatalog?.exchange || exchangeInput.trim() || 'Mercado Internacional',
      country: matchedCatalog?.country || 'Global',
      region: matchedCatalog?.region || regionInput,
      currency: matchedCatalog?.currency || currencyInput.trim().toUpperCase() || 'EUR',
      assetClass: matchedCatalog?.assetClass || assetClassInput,
      sector: matchedCatalog?.sector || 'Multisectorial',
      addedAt: new Date().toISOString(),
      notes: notesInput.trim() || undefined,
      isCustom: !matchedCatalog,
    };

    onAddFavorite(newFav);
    setIsinInput('');
    setTickerInput('');
    setNameInput('');
    setNotesInput('');
    setFormSuccess(`${newFav.name} (${newFav.ticker}) añadido a Favoritos.`);
  };

  const content = (
    <div className="space-y-4">
      {/* Header when in view or modal */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3.5">
        <div>
          <h2 className="text-lg font-display font-bold text-slate-50">
            Ventana de Favoritos (ISIN · Ticker · Nombre)
          </h2>
          <p className="text-xs text-slate-400">
            Empresas españolas, compañías internacionales e índices globales. Marca tus preferentes y navega por todo el listado.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {mode === 'view' && (
            <button
              type="button"
              onClick={() => setIsAddFormExpanded((v) => !v)}
              aria-expanded={isAddFormExpanded}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-100 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
              <span>{isAddFormExpanded ? 'Ocultar formulario' : 'Añadir nuevo activo'}</span>
              {isAddFormExpanded ? (
                <ChevronUp className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              ) : (
                <ChevronDown className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
              )}
            </button>
          )}
          {mode === 'modal' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ventana de favoritos"
              className="p-1.5 text-slate-400 hover:text-slate-100 border border-slate-800 rounded-md transition-colors cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Introduction Form (always open in modal, collapsible in view mode so full list stays prominent) */}
      {isAddFormExpanded && (
      <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <h3 className="text-sm font-display font-semibold text-slate-100">
            Introducir Nuevo Activo Favorito
          </h3>

          {/* Quick Global Search to Prefill or Quick-Add */}
          <div className="relative w-full md:w-96">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={catalogSearch}
              onChange={(e) => setCatalogSearch(e.target.value)}
              placeholder="Buscar por nombre, ticker o ISIN (ej. Sabadell)..."
              aria-label="Buscar activo por nombre, ticker o ISIN"
              className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            {catalogMatches.length > 0 && (
              <div className="absolute left-0 right-0 top-full mt-1 z-30 bg-[#0F1523] border border-slate-700 rounded-md shadow-xl divide-y divide-slate-800 max-h-64 overflow-y-auto">
                {catalogMatches.map((m) => {
                  const alreadyFav = favoriteTickers.has(m.ticker.toUpperCase());
                  return (
                    <div
                      key={`${m.source}-${m.ticker}`}
                      className="px-3 py-2 hover:bg-slate-800/50 transition-colors flex items-center justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => handlePrefillFromSuggestion(m)}
                        className="min-w-0 flex-1 text-left cursor-pointer"
                      >
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-xs font-semibold text-blue-400">
                            {m.ticker}
                          </span>
                          {m.isin && (
                            <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                              {m.isin}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-500 truncate">{m.exchange}</span>
                        </div>
                        <p className="text-xs text-slate-200 truncate">{m.name}</p>
                      </button>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => handlePrefillFromSuggestion(m)}
                          className="px-2 py-1 text-[11px] text-slate-300 hover:text-white border border-slate-700 rounded transition-colors cursor-pointer"
                        >
                          Rellenar
                        </button>
                        <button
                          type="button"
                          disabled={alreadyFav}
                          onClick={() => handleQuickAddSuggestion(m)}
                          className="px-2 py-1 text-[11px] font-medium text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 rounded transition-colors cursor-pointer"
                        >
                          {alreadyFav ? 'Añadido' : '+ Añadir'}
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="space-y-1">
              <label htmlFor="fav-name-input" className="block text-xs font-medium text-slate-300">
                Nombre del Activo *
              </label>
              <input
                id="fav-name-input"
                type="text"
                value={nameInput}
                onChange={(e) => {
                  setNameInput(e.target.value);
                  setFormError(null);
                }}
                placeholder="Ej. Banco de Sabadell, S.A."
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="fav-ticker-input" className="block text-xs font-medium text-slate-300">
                Ticker (opcional si indicas ISIN)
              </label>
              <input
                id="fav-ticker-input"
                type="text"
                value={tickerInput}
                onChange={(e) => {
                  setTickerInput(e.target.value.toUpperCase());
                  setFormError(null);
                }}
                placeholder="Ej. SAB.MC"
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none uppercase"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="fav-isin-input" className="block text-xs font-medium text-slate-300">
                ISIN (opcional si indicas Ticker)
              </label>
              <input
                id="fav-isin-input"
                type="text"
                value={isinInput}
                onChange={(e) => {
                  setIsinInput(e.target.value.toUpperCase());
                  setFormError(null);
                }}
                placeholder="Ej. ES0113860A34"
                maxLength={12}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none uppercase"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="space-y-1">
              <label htmlFor="fav-class-input" className="block text-xs font-medium text-slate-300">
                Clase de Activo
              </label>
              <select
                id="fav-class-input"
                value={assetClassInput}
                onChange={(e) => setAssetClassInput(e.target.value as AssetClass)}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none"
              >
                {ASSET_CLASSES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="fav-region-input" className="block text-xs font-medium text-slate-300">
                Región
              </label>
              <select
                id="fav-region-input"
                value={regionInput}
                onChange={(e) => setRegionInput(e.target.value as Region)}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none"
              >
                {REGIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1">
              <label htmlFor="fav-exchange-input" className="block text-xs font-medium text-slate-300">
                Bolsa / Mercado
              </label>
              <input
                id="fav-exchange-input"
                type="text"
                value={exchangeInput}
                onChange={(e) => setExchangeInput(e.target.value)}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label htmlFor="fav-currency-input" className="block text-xs font-medium text-slate-300">
                Divisa
              </label>
              <input
                id="fav-currency-input"
                type="text"
                value={currencyInput}
                onChange={(e) => setCurrencyInput(e.target.value.toUpperCase())}
                maxLength={5}
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs font-mono text-slate-100 focus:outline-none uppercase"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3">
            <div className="flex-1 space-y-1">
              <label htmlFor="fav-notes-input" className="block text-xs font-medium text-slate-300">
                Tesis o Nota de Seguimiento (Opcional)
              </label>
              <input
                id="fav-notes-input"
                type="text"
                value={notesInput}
                onChange={(e) => setNotesInput(e.target.value)}
                placeholder="Ej. Vigilar dividendo y evolución margen de intereses"
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <button
              type="submit"
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Guardar en Favoritos</span>
            </button>
          </div>

          {formError && (
            <p
              role="alert"
              className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2"
            >
              {formError}
            </p>
          )}
          {formSuccess && (
            <p
              role="status"
              className="text-xs text-emerald-400 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-3 py-2"
            >
              {formSuccess}
            </p>
          )}
        </form>
      </div>
      )}

      {/* Favorites Visualization Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-800 space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Visualización de Favoritos ({favorites.length})
              </h3>
              <p className="text-xs text-slate-400">
                Marca tus preferentes con la estrella, filtra para ver solo los marcados y usa el ascensor lateral para recorrer todo el listado.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyPreferred((v) => !v)}
                aria-pressed={onlyPreferred}
                data-testid="toggle-only-preferred"
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                  onlyPreferred
                    ? 'bg-amber-500/15 border-amber-400/60 text-amber-300'
                    : 'bg-[#0B101B] border-slate-700 text-slate-300 hover:border-amber-500/40 hover:text-amber-200'
                }`}
              >
                <Star
                  className={`w-3.5 h-3.5 ${
                    onlyPreferred ? 'fill-amber-400 text-amber-400' : 'text-amber-400/80'
                  }`}
                  aria-hidden="true"
                />
                <span>Solo Preferentes ({preferredCount})</span>
              </button>

              <div className="relative w-full sm:w-64">
                <Search
                  className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={favoritesFilter}
                  onChange={(e) => setFavoritesFilter(e.target.value)}
                  placeholder="Filtrar ISIN, ticker o nombre..."
                  aria-label="Filtrar tabla de favoritos"
                  className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
                />
              </div>
            </div>
          </div>

          {/* Scope & Asset Class Filter Bars */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="group"
                aria-label="Filtrar favoritos por mercado"
                className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-[#0B101B] border border-slate-800 rounded-md"
              >
                {(
                  [
                    { id: 'all', label: `Todos (${scopeCounts.all})` },
                    { id: 'spain', label: `España (${scopeCounts.spain})` },
                    { id: 'international', label: `Internacional (${scopeCounts.international})` },
                    { id: 'indices', label: `Índices (${scopeCounts.indices})` },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setScopeFilter(tab.id)}
                    aria-pressed={scopeFilter === tab.id}
                    className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                      scopeFilter === tab.id
                        ? 'bg-slate-800 text-slate-50'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <span className="text-[11px] font-mono text-slate-400 tabular-nums">
                Mostrando {filteredFavorites.length} de {favorites.length}
              </span>
            </div>

            <div
              role="group"
              aria-label="Filtrar favoritos por tipo de activo"
              className="inline-flex flex-wrap items-center gap-1 p-0.5 bg-[#0B101B] border border-slate-800 rounded-md"
            >
              {FAVORITE_CLASS_FILTER_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setAssetClassFilter(opt.id)}
                  aria-pressed={assetClassFilter === opt.id}
                  className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                    assetClassFilter === opt.id
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {opt.label} ({classCounts[opt.id] ?? 0})
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredFavorites.length === 0 ? (
          <div className="p-8 text-center space-y-2">
            <p className="text-sm font-medium text-slate-300">
              {favorites.length === 0
                ? 'Tu lista de favoritos está vacía'
                : onlyPreferred && preferredCount === 0
                ? 'No tienes ningún activo marcado como preferente todavía'
                : 'No se encontraron favoritos con ese criterio'}
            </p>
            <p className="text-xs text-slate-400">
              {onlyPreferred
                ? 'Pulsa el icono de estrella en cualquier activo del listado para marcarlo como preferente.'
                : 'Prueba limpiando el filtro de búsqueda o cambia los filtros de mercado o tipo de activo.'}
            </p>
            {(onlyPreferred || scopeFilter !== 'all' || assetClassFilter !== 'all' || favoritesFilter) && (
              <button
                type="button"
                onClick={() => {
                  setOnlyPreferred(false);
                  setScopeFilter('all');
                  setAssetClassFilter('all');
                  setFavoritesFilter('');
                }}
                className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-blue-300 hover:text-white bg-blue-600/15 hover:bg-blue-600 rounded-md transition-colors cursor-pointer"
              >
                Mostrar todos los favoritos
              </button>
            )}
          </div>
        ) : (
          <div
            data-testid="favorites-scroll-container"
            className="favorites-elevator-scroll max-h-[520px] min-h-[320px] overflow-y-auto overflow-x-auto"
          >
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#0D1320] shadow-[0_1px_0_0_rgb(30,41,59)]">
                <tr className="text-[11px] font-medium text-slate-400">
                  <th className="py-2.5 px-3 text-center w-12" title="Preferente">
                    Pref.
                  </th>
                  <th className="py-2.5 px-3">ISIN</th>
                  <th className="py-2.5 px-3">Ticker</th>
                  <th className="py-2.5 px-3">Nombre</th>
                  <th className="py-2.5 px-3">Mercado</th>
                  <th className="py-2.5 px-3 text-right">Precio</th>
                  <th className="py-2.5 px-3 text-right">Var %</th>
                  <th className="py-2.5 px-3 text-right">RSI (14)</th>
                  <th className="py-2.5 px-3 text-right">PER</th>
                  <th className="py-2.5 px-3 text-right">Alertas</th>
                  <th className="py-2.5 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filteredFavorites.map((fav) => {
                  const profile = assetByTicker[fav.ticker.toUpperCase()];
                  const summary = profile ? computeTechnicalSummary(profile.history) : null;
                  const activeAlertCount = alertCounts[fav.ticker.toUpperCase()] || 0;
                  const isPos = (profile?.changePercent ?? 0) >= 0;

                  return (
                    <tr
                      key={fav.ticker}
                      data-preferred={fav.isPreferred ? 'true' : 'false'}
                      className={`hover:bg-slate-800/40 transition-colors ${
                        fav.isPreferred ? 'bg-amber-500/[0.03]' : ''
                      }`}
                    >
                      <td className="py-2 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => onTogglePreferred(fav.ticker)}
                          aria-pressed={Boolean(fav.isPreferred)}
                          aria-label={
                            fav.isPreferred
                              ? `Quitar marca de preferente a ${fav.ticker}`
                              : `Marcar ${fav.ticker} como preferente`
                          }
                          title={
                            fav.isPreferred ? 'Quitar de preferentes' : 'Marcar como preferente'
                          }
                          className={`p-1.5 rounded transition-colors cursor-pointer ${
                            fav.isPreferred
                              ? 'text-amber-400 bg-amber-500/10 hover:bg-amber-500/20'
                              : 'text-slate-500 hover:text-amber-300 hover:bg-slate-800'
                          }`}
                        >
                          <Star
                            className={`w-3.5 h-3.5 ${fav.isPreferred ? 'fill-amber-400' : ''}`}
                            aria-hidden="true"
                          />
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {fav.isin === 'SIN-ISIN' ? '—' : fav.isin}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-blue-400 whitespace-nowrap">
                        {fav.ticker}
                      </td>
                      <td className="py-2.5 px-3 text-slate-100 max-w-[220px]">
                        <span className="font-medium block truncate">{fav.name}</span>
                        {fav.notes && (
                          <span className="text-[11px] text-slate-400 block truncate">
                            {fav.notes}
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-slate-400 whitespace-nowrap">
                        <span className="block text-slate-300">{fav.exchange}</span>
                        <span className="text-[10px] text-slate-500">
                          {fav.country} · {fav.assetClass}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-100 tabular-nums whitespace-nowrap">
                        {profile ? (
                          <div>
                            <span>{formatAssetPrice(profile.price, profile)}</span>
                            {profile.assetClass === 'Bono' && (() => {
                              const isPctNom = isDirectBondQuotedInPercent(profile);
                              const yPct = resolveAssetYieldPct(profile);
                              if (!isPctNom && yPct === null) return null;
                              return (
                                <span className="block text-[10px] text-amber-300/80">
                                  {isPctNom ? 's/ nom.' : ''}
                                  {isPctNom && yPct !== null ? ' · ' : ''}
                                  {yPct !== null ? `Rend. ${formatNumber(yPct, 2)}%` : ''}
                                </span>
                              );
                            })()}
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          isPos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {profile ? formatPercent(profile.changePercent) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                        {summary?.rsi14 !== null && summary?.rsi14 !== undefined
                          ? formatNumber(summary.rsi14, 1)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums">
                        {profile?.fundamentals.peRatio !== null &&
                        profile?.fundamentals.peRatio !== undefined
                          ? `${formatNumber(profile.fundamentals.peRatio, 1)}x`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-300 tabular-nums">
                        {activeAlertCount}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => onAnalyzeAsset(fav.ticker)}
                            aria-label={`Analizar ${fav.name} (${fav.ticker})`}
                            title="Analizar en Terminal"
                            className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-blue-300 hover:text-white bg-blue-600/15 hover:bg-blue-600 rounded transition-colors cursor-pointer"
                          >
                            <LineChart className="w-3 h-3" aria-hidden="true" />
                            <span>Analizar</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenAlertForAsset(fav.ticker)}
                            aria-label={`Crear alerta para ${fav.ticker}`}
                            title="Crear alerta"
                            className="p-1.5 text-slate-400 hover:text-blue-300 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <BellPlus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveFavorite(fav.ticker)}
                            aria-label={`Eliminar ${fav.ticker} de favoritos`}
                            title="Eliminar de favoritos"
                            className="p-1.5 text-slate-400 hover:text-rose-400 rounded hover:bg-slate-800 transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );

  if (mode === 'modal') {
    return (
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Ventana de gestión de favoritos"
        className="fixed inset-0 z-50 flex items-start justify-center bg-black/75 p-4 lg:p-8 overflow-y-auto"
      >
        <div className="w-full max-w-5xl bg-[#0F1523] border border-slate-700 rounded-lg p-5 lg:p-6 shadow-2xl my-4">
          {content}
        </div>
      </div>
    );
  }

  return <div className="p-4 lg:p-6 max-w-7xl mx-auto">{content}</div>;
};
