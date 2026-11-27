import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import type { FavoriteAsset } from '../../../types/market';
import type { WyckoffCatalogItem, WyckoffPresetSummary } from '../types';

interface AssetSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  catalog: WyckoffCatalogItem[];
  presets: WyckoffPresetSummary[];
  favorites: FavoriteAsset[];
  onSelectLiveAsset: (item: {
    symbol: string;
    name: string;
    provider: 'binance' | 'yahoo' | 'auto';
    timeframe: string;
  }) => void;
  onSelectPreset: (presetId: string) => void;
}

type CategoryTab =
  | 'FAVORITES'
  | 'Cripto'
  | 'Futuros e Índices'
  | 'Acciones US'
  | 'España y Europa'
  | 'PRESETS';

export const AssetSelectorModal: React.FC<AssetSelectorModalProps> = ({
  isOpen,
  onClose,
  catalog,
  presets,
  favorites,
  onSelectLiveAsset,
  onSelectPreset,
}) => {
  const [activeCategory, setActiveCategory] = useState<CategoryTab>('FAVORITES');
  const [query, setQuery] = useState('');
  const [searchResults, setSearchResults] = useState<WyckoffCatalogItem[] | null>(null);
  const [searching, setSearching] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSearchResults(null);
      setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchResults(null);
      return;
    }
    const timer = setTimeout(async () => {
      setSearching(true);
      try {
        const res = await fetch(`/api/wyckoff/search?q=${encodeURIComponent(trimmed)}`);
        const data = (await res.json()) as { results?: WyckoffCatalogItem[] };
        setSearchResults(data.results || []);
      } catch {
        const qLow = trimmed.toLowerCase();
        setSearchResults(
          catalog.filter(
            (c) =>
              c.symbol.toLowerCase().includes(qLow) || c.name.toLowerCase().includes(qLow)
          )
        );
      } finally {
        setSearching(false);
      }
    }, 260);
    return () => clearTimeout(timer);
  }, [query, isOpen, catalog]);

  const favoriteSet = useMemo(
    () => new Set(favorites.map((f) => f.ticker.toUpperCase())),
    [favorites]
  );

  const visibleItems = useMemo<WyckoffCatalogItem[]>(() => {
    if (searchResults !== null) return searchResults;
    if (activeCategory === 'FAVORITES') {
      return favorites.map((f) => {
        const match = catalog.find((c) => c.symbol.toUpperCase() === f.ticker.toUpperCase());
        const upper = f.ticker.toUpperCase();
        const isBinance =
          (upper.endsWith('USDT') || upper.endsWith('BUSD') || upper.endsWith('USDC')) &&
          !upper.includes('-');
        return {
          symbol: f.ticker,
          name: f.name || f.ticker,
          category: 'Favoritos Meridian',
          provider: match?.provider ?? (isBinance ? 'binance' : 'yahoo'),
          exchange: f.exchange || match?.exchange || 'Meridian',
          defaultTf: match?.defaultTf ?? '1d',
        };
      });
    }
    if (activeCategory === 'PRESETS') return [];
    return catalog.filter((c) => c.category === activeCategory);
  }, [searchResults, activeCategory, favorites, catalog]);

  if (!isOpen) return null;

  const tabs: Array<{ id: CategoryTab; label: string }> = [
    { id: 'FAVORITES', label: `⭐ Favoritos (${favorites.length})` },
    { id: 'Cripto', label: 'Cripto (Binance)' },
    { id: 'Futuros e Índices', label: 'Futuros e Índices' },
    { id: 'Acciones US', label: 'Acciones US' },
    { id: 'España y Europa', label: 'España y Europa' },
    { id: 'PRESETS', label: `📚 Casos del Libro (${presets.length})` },
  ];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-4xl max-h-[85vh] flex flex-col rounded-xl border border-slate-700 bg-[#0F1523] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-display font-bold text-slate-50">
              Selector de Activos Financieros y Casos Wyckoff
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Mercados líquidos y centralizados con volumen genuino (Binance Spot &amp; Yahoo Finance), tus Favoritos de Meridian y los 6 Casos de Estudio del Libro.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar por nombre o ticker (ej: Inditex, Apple, Bitcoin, Oro, ES=F, NVDA, SAN.MC...)"
                className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-[#0B101B] border border-slate-700 text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
              />
            </div>
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="px-3 py-2 text-xs rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
              >
                Limpiar
              </button>
            )}
          </div>

          {!query && (
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setActiveCategory(t.id)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                    activeCategory === t.id
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0B101B] border-slate-800 text-slate-300 hover:border-slate-600'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          )}

          {searching && (
            <p className="text-xs text-blue-400">Buscando en catálogo y mercados globales...</p>
          )}

          {!query && activeCategory === 'PRESETS' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectPreset(p.id);
                  }}
                  className="text-left p-3.5 rounded-lg border border-slate-800 bg-[#0B101B] hover:border-blue-500/70 hover:bg-slate-900/80 transition-colors cursor-pointer space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-blue-400">
                      {p.symbol}{' '}
                      <span className="px-1.5 py-0.5 rounded bg-slate-800 text-slate-300 font-normal">
                        {p.timeframe}
                      </span>
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-300 border border-amber-500/30">
                      Libro · Offline
                    </span>
                  </div>
                  <div className="text-xs font-semibold text-slate-100">{p.name}</div>
                  <p className="text-[11px] text-slate-400 line-clamp-2">{p.description}</p>
                </button>
              ))}
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="p-6 text-center rounded-lg border border-dashed border-slate-800 text-xs text-slate-400">
              {activeCategory === 'FAVORITES' && !query
                ? 'Todavía no tienes favoritos en Meridian. Usa el buscador superior o cambia a otra categoría.'
                : 'No se encontraron activos. Prueba otro nombre o escribe el ticker directamente en la barra superior.'}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {visibleItems.map((item) => {
                const isFav = favoriteSet.has(item.symbol.toUpperCase());
                return (
                  <button
                    key={`${item.symbol}-${item.provider}`}
                    type="button"
                    onClick={() => {
                      onClose();
                      onSelectLiveAsset({
                        symbol: item.symbol,
                        name: item.name,
                        provider: item.provider,
                        timeframe: item.defaultTf || '1d',
                      });
                    }}
                    className="text-left p-3 rounded-lg border border-slate-800 bg-[#0B101B] hover:border-blue-500/70 hover:bg-slate-900/80 transition-colors cursor-pointer flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-xs font-bold text-slate-100 truncate">
                          {item.symbol}
                        </span>
                        {isFav && (
                          <Star className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0" />
                        )}
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">{item.name}</div>
                    </div>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-800/80 text-slate-300 shrink-0">
                      {item.exchange || item.provider}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
