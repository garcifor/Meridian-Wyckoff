import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ArrowRightLeft, Globe2, Search } from 'lucide-react';
import type { MarketSearchItem } from '../../../../shared/contracts/marketApi';
import type {
  AssetClass,
  AssetProfile,
  MarketEquivalentCandidate,
  Region,
} from '../../../../types/market';
import {
  findCuratedEquivalentsInMarket,
  inferWorldMarketFilterForAsset,
  matchesWorldMarketFilter,
  WORLD_MARKET_OPTIONS,
  type WorldMarketFilterId,
} from '../../../../utils/worldMarkets';

export interface MarketAssetCandidate {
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

interface ChartMarketSearchBarProps {
  ticker: string;
  assetName: string;
  exchange: string;
  country: string;
  currency: string;
  isPercentQuote: boolean;
  assetMeta: Pick<
    AssetProfile,
    'ticker' | 'name' | 'country' | 'region' | 'assetClass' | 'exchange' | 'sector'
  > & { currency?: string; quoteUnit?: 'PCT' | 'CURRENCY' };
  allAssets: AssetProfile[];
  onSelectMarketAsset: (candidate: MarketAssetCandidate) => void;
}

export const ChartMarketSearchBar: React.FC<ChartMarketSearchBarProps> = React.memo(({
  ticker,
  assetName,
  exchange,
  country,
  currency,
  isPercentQuote,
  assetMeta,
  allAssets,
  onSelectMarketAsset,
}) => {
  const searchBoxRef = useRef<HTMLDivElement>(null);

  const [marketFilter, setMarketFilter] = useState<WorldMarketFilterId>('all');
  const [liveEquivalents, setLiveEquivalents] = useState<MarketEquivalentCandidate[]>([]);
  const [isLoadingEquivalents, setIsLoadingEquivalents] = useState(false);

  const [marketSearchQuery, setMarketSearchQuery] = useState('');
  const [marketSearchResults, setMarketSearchResults] = useState<MarketSearchItem[]>([]);
  const [isSearchingMarket, setIsSearchingMarket] = useState(false);
  const [isSearchDropdownOpen, setIsSearchDropdownOpen] = useState(false);

  const isAssetInChosenMarket = useMemo(
    () => marketFilter === 'all' || matchesWorldMarketFilter(assetMeta, marketFilter),
    [assetMeta, marketFilter]
  );

  const curatedEquivalents = useMemo(
    () => findCuratedEquivalentsInMarket(assetMeta, marketFilter, allAssets),
    [assetMeta, marketFilter, allAssets]
  );

  useEffect(() => {
    if (marketFilter === 'all' || isAssetInChosenMarket) {
      setLiveEquivalents([]);
      setIsLoadingEquivalents(false);
      return;
    }

    let cancelled = false;
    setIsLoadingEquivalents(true);
    fetch(
      `/api/market/equivalent?ticker=${encodeURIComponent(ticker)}&name=${encodeURIComponent(
        assetName
      )}&market=${encodeURIComponent(marketFilter)}`
    )
      .then((r) => (r.ok ? r.json() : { equivalents: [] }))
      .then((payload: { equivalents?: MarketEquivalentCandidate[] }) => {
        if (!cancelled) {
          setLiveEquivalents(payload.equivalents ?? []);
          setIsLoadingEquivalents(false);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLiveEquivalents([]);
          setIsLoadingEquivalents(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [ticker, assetName, marketFilter, isAssetInChosenMarket]);

  const combinedEquivalents = useMemo<MarketEquivalentCandidate[]>(() => {
    if (isAssetInChosenMarket) return [];
    const seen = new Set<string>([ticker.toUpperCase()]);
    const merged: MarketEquivalentCandidate[] = [];

    for (const c of curatedEquivalents.filter((e) => e.equivalenceType === 'direct_listing')) {
      const up = c.ticker.toUpperCase();
      if (!seen.has(up)) {
        seen.add(up);
        merged.push(c);
      }
    }
    for (const live of liveEquivalents) {
      const up = live.ticker.toUpperCase();
      if (!seen.has(up)) {
        seen.add(up);
        merged.push(live);
      }
    }
    for (const c of curatedEquivalents.filter((e) => e.equivalenceType !== 'direct_listing')) {
      const up = c.ticker.toUpperCase();
      if (!seen.has(up)) {
        seen.add(up);
        merged.push(c);
      }
    }
    return merged.slice(0, 4);
  }, [isAssetInChosenMarket, ticker, curatedEquivalents, liveEquivalents]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsSearchDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = marketSearchQuery.trim();
    if (q.length < 2) {
      setMarketSearchResults([]);
      setIsSearchingMarket(false);
      return;
    }
    let cancelled = false;
    setIsSearchingMarket(true);
    const timer = window.setTimeout(() => {
      fetch(`/api/market/search?q=${encodeURIComponent(q)}`)
        .then((r) => (r.ok ? r.json() : { results: [] }))
        .then((payload: { results?: MarketSearchItem[] }) => {
          if (!cancelled) {
            setMarketSearchResults(payload.results ?? []);
            setIsSearchingMarket(false);
          }
        })
        .catch(() => {
          if (!cancelled) {
            setMarketSearchResults([]);
            setIsSearchingMarket(false);
          }
        });
    }, 220);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [marketSearchQuery]);

  const assetDropdownOptions = useMemo<MarketAssetCandidate[]>(() => {
    const map = new Map<string, MarketAssetCandidate>();
    const inMarket: MarketAssetCandidate[] = [];
    const otherAssets: MarketAssetCandidate[] = [];

    for (const a of allAssets) {
      const item: MarketAssetCandidate = {
        ticker: a.ticker,
        name: a.name,
        exchange: a.exchange,
        country: a.country,
        region: a.region,
        currency: a.currency,
        sector: a.sector,
        assetClass: a.assetClass,
        isin: a.isin,
      };
      if (marketFilter === 'all' || matchesWorldMarketFilter(a, marketFilter)) {
        inMarket.push(item);
      } else {
        otherAssets.push(item);
      }
    }

    const preset = WORLD_MARKET_OPTIONS.find((m) => m.id === marketFilter);
    if (preset) {
      for (const b of preset.benchmarks) {
        if (!inMarket.some((x) => x.ticker.toUpperCase() === b.ticker.toUpperCase())) {
          inMarket.push(b);
        }
      }
    }

    for (const item of [...inMarket, ...otherAssets]) {
      const up = item.ticker.toUpperCase();
      if (!map.has(up)) map.set(up, item);
    }

    const activeUpper = ticker.toUpperCase();
    if (!map.has(activeUpper)) {
      map.set(activeUpper, {
        ticker,
        name: assetName,
        exchange,
        country,
        region: assetMeta.region,
        currency,
        assetClass: assetMeta.assetClass,
      });
    }
    return Array.from(map.values());
  }, [allAssets, marketFilter, ticker, assetName, exchange, country, assetMeta, currency]);

  const handleSelectAssetFromDropdown = (selectedTkr: string) => {
    const found = assetDropdownOptions.find(
      (a) => a.ticker.toUpperCase() === selectedTkr.toUpperCase()
    );
    onSelectMarketAsset(found ?? { ticker: selectedTkr });
  };

  const handleSelectEquivalentAsset = (eq: MarketEquivalentCandidate) => {
    onSelectMarketAsset({
      ticker: eq.ticker,
      name: eq.name,
      exchange: eq.exchange,
      country: eq.country,
      region: eq.region,
      currency: eq.currency,
      sector: eq.sector,
      assetClass: eq.assetClass,
      isin: eq.isin,
    });
  };

  const handlePickSearchResult = (item: MarketSearchItem) => {
    setMarketSearchQuery('');
    setMarketSearchResults([]);
    setIsSearchDropdownOpen(false);
    setMarketFilter(
      inferWorldMarketFilterForAsset({
        ticker: item.ticker,
        country: item.country,
        region: item.region,
        assetClass: item.assetClass,
        exchange: item.exchange,
      })
    );
    onSelectMarketAsset({
      ticker: item.ticker,
      name: item.name,
      exchange: item.exchange,
      country: item.country,
      region: item.region,
      currency: item.currency,
      sector: item.sector,
      assetClass: item.assetClass,
      isin: item.isin,
    });
  };

  const chosenMarketLabel =
    WORLD_MARKET_OPTIONS.find((m) => m.id === marketFilter)?.label ?? 'Mercado seleccionado';

  return (
    <>
      <div className="px-4 py-2 border-b border-slate-800/80 bg-[#0D1320] flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-blue-400">
            <Globe2 className="w-3.5 h-3.5" aria-hidden="true" />
            Activo y Mercado
          </span>

          <select
            aria-label="Seleccionar activo del gráfico"
            value={ticker}
            onChange={(e) => handleSelectAssetFromDropdown(e.target.value)}
            className="bg-[#0B101B] border border-slate-700/80 rounded px-2.5 py-1 text-xs text-slate-100 max-w-[240px] focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {assetDropdownOptions.map((a) => (
              <option key={a.ticker} value={a.ticker}>
                {a.ticker} — {a.name} ({a.exchange})
              </option>
            ))}
          </select>

          <select
            aria-label="Seleccionar mercado mundial"
            value={marketFilter}
            onChange={(e) => setMarketFilter(e.target.value as WorldMarketFilterId)}
            className="bg-[#0B101B] border border-slate-700/80 rounded px-2.5 py-1 text-xs text-slate-100 max-w-[300px] focus:outline-none focus:border-blue-500 cursor-pointer"
          >
            {WORLD_MARKET_OPTIONS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>

          <span className="hidden 2xl:inline text-[11px] text-slate-400 font-mono">
            {exchange} · {country} ({isPercentQuote ? `% s/ nom. · ${currency}` : currency})
          </span>
        </div>

        {/* Live Global Search across all world exchanges */}
        <div ref={searchBoxRef} className="relative w-full sm:w-80 xl:w-72">
          <Search
            className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="text"
            value={marketSearchQuery}
            onFocus={() => setIsSearchDropdownOpen(true)}
            onChange={(e) => {
              setMarketSearchQuery(e.target.value);
              setIsSearchDropdownOpen(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && marketSearchResults.length > 0) {
                e.preventDefault();
                handlePickSearchResult(marketSearchResults[0]);
              }
            }}
            placeholder="Buscar cualquier bolsa, ticker o ISIN..."
            aria-label="Buscar mercado o ticker mundial"
            className="w-full bg-[#0B101B] border border-slate-700/80 rounded pl-8 pr-2.5 py-1 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
          />

          {isSearchDropdownOpen && marketSearchQuery.trim().length >= 2 && (
            <div
              role="listbox"
              aria-label="Resultados de mercados mundiales"
              className="absolute right-0 left-0 top-full mt-1 z-30 bg-[#0B101B] border border-slate-700 rounded-md shadow-xl max-h-64 overflow-y-auto divide-y divide-slate-800/80"
            >
              {isSearchingMarket ? (
                <div className="px-3 py-2 text-xs text-slate-400">
                  Buscando en bolsas mundiales...
                </div>
              ) : marketSearchResults.length === 0 ? (
                <div className="px-3 py-2 text-xs text-slate-400">
                  Sin resultados para «{marketSearchQuery}».
                </div>
              ) : (
                marketSearchResults.map((item) => (
                  <button
                    key={item.ticker}
                    type="button"
                    onClick={() => handlePickSearchResult(item)}
                    className="w-full px-3 py-2 text-left hover:bg-slate-800/80 flex items-center justify-between gap-2 cursor-pointer"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono font-semibold text-xs text-slate-100">
                          {item.ticker}
                        </span>
                        <span className="text-[10px] px-1 py-0.2 rounded bg-slate-800 text-slate-300">
                          {item.assetClass}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-400 truncate">{item.name}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-[10px] text-slate-300 font-mono">{item.exchange}</div>
                      <div className="text-[10px] text-slate-500">
                        {item.country} · {item.currency}
                      </div>
                    </div>
                  </button>
                ))
              )}
            </div>
          )}
        </div>
      </div>

      {!isAssetInChosenMarket && (
        <div
          data-testid="market-equivalence-banner"
          role="status"
          className="px-4 py-2 border-b border-amber-500/30 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2.5 text-xs"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <AlertCircle className="w-4 h-4 text-amber-400 shrink-0" aria-hidden="true" />
            <span className="text-amber-100">
              <strong>
                {assetName} ({ticker})
              </strong>{' '}
              no cotiza directamente en <strong>{chosenMarketLabel}</strong>.
            </span>
            {isLoadingEquivalents && (
              <span className="text-[11px] text-amber-300">
                Buscando cotización equivalente...
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {combinedEquivalents.map((eq) => (
              <button
                key={eq.ticker}
                type="button"
                onClick={() => handleSelectEquivalentAsset(eq)}
                title={eq.reason}
                data-testid={`equivalent-btn-${eq.ticker}`}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium border transition-colors cursor-pointer ${
                  eq.equivalenceType === 'direct_listing'
                    ? 'bg-emerald-600/20 hover:bg-emerald-600/35 border-emerald-500/50 text-emerald-200'
                    : eq.equivalenceType === 'sector_peer'
                    ? 'bg-blue-600/20 hover:bg-blue-600/35 border-blue-500/50 text-blue-200'
                    : 'bg-slate-800 hover:bg-slate-700 border-slate-600 text-slate-200'
                }`}
              >
                <ArrowRightLeft className="w-3 h-3 shrink-0" aria-hidden="true" />
                <span>
                  {eq.equivalenceType === 'direct_listing'
                    ? `Equivalente directo: ${eq.ticker}`
                    : eq.equivalenceType === 'sector_peer'
                    ? `Par sectorial: ${eq.ticker}`
                    : `Referencia mercado: ${eq.ticker}`}
                </span>
                <span className="text-[10px] opacity-80 font-mono">
                  ({eq.exchange} · {eq.currency})
                </span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => setMarketFilter('all')}
              className="px-2 py-1 text-[11px] text-amber-200 hover:text-white underline cursor-pointer"
            >
              Usar mercado nativo ({exchange})
            </button>
          </div>
        </div>
      )}
    </>
  );
});
