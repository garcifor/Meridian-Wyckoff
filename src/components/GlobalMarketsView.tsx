import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  Check,
  CheckSquare,
  Download,
  Layers,
  LineChart,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Square,
  Star,
  UserPlus,
} from 'lucide-react';
import type { AssetClass, AssetProfile, FavoriteAsset, Region } from '../types/market';
import { computeTechnicalSummary } from '../utils/technicalAnalysis';
import { resolvePegRatio } from '../utils/fundamentals';
import {
  formatAssetPrice,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  isDirectBondQuotedInPercent,
  resolveAssetYieldPct,
} from '../utils/formatters';
import {
  ASSET_GROUPS,
  BROKER_PLATFORMS,
  buildAssetProfileFromCandidate,
  deduplicateMarketCandidates,
  DISCOVER_ASSET_CLASS_OPTIONS,
  filterDiscoverableAssets,
  isAssetAlreadyInList,
  type AssetDiscoverCandidate,
} from '../utils/brokerCatalog';

interface GlobalMarketsViewProps {
  assets: AssetProfile[];
  favorites: FavoriteAsset[];
  onAnalyzeAsset: (ticker: string) => void;
  onToggleFavorite: (asset: AssetProfile) => void;
  onImportAssets: (
    profiles: AssetProfile[],
    options?: { addToFavorites?: boolean; markPreferred?: boolean }
  ) => { addedCount: number; skippedCount: number; addedFavoritesCount?: number };
}

type ImportMode = 'broker' | 'group' | 'individual';

const REGION_FILTERS: Array<'Todas' | Region> = [
  'Todas',
  'Norteamérica',
  'Europa',
  'Asia-Pacífico',
  'Latinoamérica',
  'Global',
];

const CLASS_FILTERS: Array<{ id: 'Todos' | AssetClass; label: string }> = [
  { id: 'Todos', label: 'Todos' },
  { id: 'Acción', label: 'Acciones' },
  { id: 'ETF', label: 'ETF' },
  { id: 'Índice', label: 'Índices' },
  { id: 'Bono', label: 'Bonos' },
  { id: 'Fondo de Inversión', label: 'Fondos de Inversión' },
  { id: 'Divisa', label: 'Divisas' },
  { id: 'Materia Prima', label: 'Mat. Primas' },
  { id: 'Cripto', label: 'Cripto' },
];

const MANUAL_ASSET_CLASSES: AssetClass[] = [
  'Acción',
  'ETF',
  'Fondo de Inversión',
  'Bono',
  'Cripto',
  'Índice',
  'Divisa',
  'Materia Prima',
];

const MANUAL_REGIONS: Region[] = [
  'Europa',
  'Norteamérica',
  'Asia-Pacífico',
  'Latinoamérica',
  'Global',
];

export const GlobalMarketsView: React.FC<GlobalMarketsViewProps> = ({
  assets,
  favorites,
  onAnalyzeAsset,
  onToggleFavorite,
  onImportAssets,
}) => {
  const [regionFilter, setRegionFilter] = useState<'Todas' | Region>('Todas');
  const [classFilter, setClassFilter] = useState<'Todos' | AssetClass>('Todos');
  const [query, setQuery] = useState('');

  // Asset addition & Broker/Group import workspace
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [importMode, setImportMode] = useState<ImportMode>('broker');
  const [selectedBrokerId, setSelectedBrokerId] = useState<string>('trade-republic');
  const [selectedGroupId, setSelectedGroupId] = useState<string>('vanguard');
  const [discoverAssetClass, setDiscoverAssetClass] = useState<'Todos' | AssetClass>('Todos');
  const [discoverQuery, setDiscoverQuery] = useState('');
  const [discoverResults, setDiscoverResults] = useState<AssetDiscoverCandidate[]>([]);
  const [selectedTickers, setSelectedTickers] = useState<Set<string>>(new Set());
  const [isDiscovering, setIsDiscovering] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);
  const [discoverMeta, setDiscoverMeta] = useState<{
    fetchedAt: string;
    liveCount: number;
    totalCount: number;
    totalAvailable?: number;
    providerLabel: string;
  } | null>(null);
  const [addToFavoritesOnImport, setAddToFavoritesOnImport] = useState(true);
  const [markPreferredOnImport, setMarkPreferredOnImport] = useState(false);
  const [importFeedback, setImportFeedback] = useState<string | null>(null);

  // Manual single-asset creation drawer inside Individual tab
  const [showManualForm, setShowManualForm] = useState(false);
  const [manualTicker, setManualTicker] = useState('');
  const [manualIsin, setManualIsin] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualAssetClass, setManualAssetClass] = useState<AssetClass>('Acción');
  const [manualExchange, setManualExchange] = useState('BME Madrid');
  const [manualCurrency, setManualCurrency] = useState('EUR');
  const [manualRegion, setManualRegion] = useState<Region>('Europa');
  const [manualError, setManualError] = useState<string | null>(null);

  const discoverAbortRef = useRef<AbortController | null>(null);

  const favoriteTickers = useMemo(
    () => new Set(favorites.map((f) => f.ticker.trim().toUpperCase())),
    [favorites]
  );

  const preferredTickers = useMemo(
    () =>
      new Set(
        favorites.filter((f) => f.isPreferred).map((f) => f.ticker.trim().toUpperCase())
      ),
    [favorites]
  );

  const classCounts = useMemo(() => {
    const counts: Record<string, number> = { Todos: assets.length };
    for (const a of assets) {
      counts[a.assetClass] = (counts[a.assetClass] || 0) + 1;
    }
    return counts;
  }, [assets]);

  const filteredAssets = useMemo(() => {
    const q = query.trim().toLowerCase();
    return assets.filter((a) => {
      if (regionFilter !== 'Todas' && a.region !== regionFilter) return false;
      if (classFilter !== 'Todos' && a.assetClass !== classFilter) return false;
      if (!q) return true;
      return (
        a.isin.toLowerCase().includes(q) ||
        a.ticker.toLowerCase().includes(q) ||
        a.name.toLowerCase().includes(q) ||
        a.sector.toLowerCase().includes(q) ||
        a.country.toLowerCase().includes(q) ||
        a.assetClass.toLowerCase().includes(q)
      );
    });
  }, [assets, regionFilter, classFilter, query]);

  const activeBroker = useMemo(
    () => BROKER_PLATFORMS.find((b) => b.id === selectedBrokerId) ?? BROKER_PLATFORMS[0],
    [selectedBrokerId]
  );

  const activeGroup = useMemo(
    () => ASSET_GROUPS.find((g) => g.id === selectedGroupId) ?? ASSET_GROUPS[0],
    [selectedGroupId]
  );

  const runLiveDiscovery = useCallback(
    async (opts?: {
      mode?: ImportMode;
      brokerId?: string;
      groupId?: string;
      assetClass?: 'Todos' | AssetClass;
      q?: string;
    }) => {
      const mode = opts?.mode ?? importMode;
      const brokerId = opts?.brokerId ?? selectedBrokerId;
      const groupId = opts?.groupId ?? selectedGroupId;
      const assetClass = opts?.assetClass ?? discoverAssetClass;
      const q = (opts?.q ?? discoverQuery).trim();

      if (discoverAbortRef.current) {
        discoverAbortRef.current.abort();
      }
      const controller = new AbortController();
      discoverAbortRef.current = controller;
      setIsDiscovering(true);
      setDiscoverError(null);

      try {
        const params = new URLSearchParams({
          mode,
          assetClass,
          fresh: '1',
        });
        if (mode === 'broker') params.set('brokerId', brokerId);
        if (mode === 'group') params.set('groupId', groupId);
        if (q) params.set('q', q);

        const res = await fetch(`/api/market/discover?${params.toString()}`, {
          signal: controller.signal,
        });
        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }
        const data = (await res.json()) as {
          results?: AssetDiscoverCandidate[];
          fetchedAt?: string;
          liveCount?: number;
          totalCount?: number;
          totalAvailable?: number;
          providerLabel?: string;
        };
        const incoming = deduplicateMarketCandidates(data.results || []);
        setDiscoverResults(incoming);
        setDiscoverMeta({
          fetchedAt: data.fetchedAt || new Date().toISOString(),
          liveCount: incoming.filter((i) => i.source === 'live' && typeof i.price === 'number' && i.price > 0).length,
          totalCount: incoming.length,
          totalAvailable: data.totalAvailable ?? incoming.length,
          providerLabel:
            data.providerLabel ||
            (mode === 'broker'
              ? BROKER_PLATFORMS.find((b) => b.id === brokerId)?.name || 'Bróker'
              : mode === 'group'
              ? ASSET_GROUPS.find((g) => g.id === groupId)?.name || 'Grupo'
              : 'Búsqueda en vivo'),
        });
        setSelectedTickers(new Set());
      } catch (err) {
        if ((err as Error).name === 'AbortError') return;
        const fallbackBase =
          mode === 'broker'
            ? BROKER_PLATFORMS.find((b) => b.id === brokerId)?.assets || []
            : mode === 'group'
            ? ASSET_GROUPS.find((g) => g.id === groupId)?.assets || []
            : deduplicateMarketCandidates([
                ...BROKER_PLATFORMS.flatMap((b) => b.assets),
                ...ASSET_GROUPS.flatMap((g) => g.assets),
              ]);
        const filtered = deduplicateMarketCandidates(
          filterDiscoverableAssets(fallbackBase, assetClass, q)
        );
        setDiscoverResults(filtered);
        setDiscoverMeta({
          fetchedAt: new Date().toISOString(),
          liveCount: 0,
          totalCount: filtered.length,
          totalAvailable: filtered.length,
          providerLabel:
            mode === 'broker'
              ? BROKER_PLATFORMS.find((b) => b.id === brokerId)?.name || 'Bróker'
              : mode === 'group'
              ? ASSET_GROUPS.find((g) => g.id === groupId)?.name || 'Grupo'
              : 'Catálogo',
        });
        setDiscoverError(
          'No se pudo contactar con el proveedor en vivo; mostrando catálogo base.'
        );
      } finally {
        if (!controller.signal.aborted) {
          setIsDiscovering(false);
        }
      }
    },
    [importMode, selectedBrokerId, selectedGroupId, discoverAssetClass, discoverQuery]
  );

  // Trigger fresh one-shot live lookup whenever import panel opens or broker/group/mode/assetClass changes
  useEffect(() => {
    if (!isImportOpen) return;
    void runLiveDiscovery();
    return () => {
      discoverAbortRef.current?.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isImportOpen, importMode, selectedBrokerId, selectedGroupId, discoverAssetClass]);

  const sendToFavorites = addToFavoritesOnImport || markPreferredOnImport;

  // Instant client-side refinement on top of downloaded universe so typing filters all 400+ rows immediately
  const visibleDiscoverResults = useMemo(() => {
    return filterDiscoverableAssets(discoverResults, discoverAssetClass, discoverQuery);
  }, [discoverResults, discoverAssetClass, discoverQuery]);

  const candidateStatusList = useMemo(() => {
    return visibleDiscoverResults.map((cand) => {
      const upper = cand.ticker.trim().toUpperCase();
      const alreadyInMarkets = isAssetAlreadyInList(cand, assets);
      const alreadyInFavorites = favoriteTickers.has(upper);
      const isPreferred = preferredTickers.has(upper);
      const canSelect =
        !alreadyInMarkets || (sendToFavorites && !alreadyInFavorites);
      return {
        cand,
        alreadyInMarkets,
        alreadyInFavorites,
        isPreferred,
        canSelect,
      };
    });
  }, [visibleDiscoverResults, assets, favoriteTickers, preferredTickers, sendToFavorites]);

  const selectableCandidates = useMemo(
    () => candidateStatusList.filter((item) => item.canSelect),
    [candidateStatusList]
  );

  const selectedValidCount = useMemo(() => {
    let count = 0;
    for (const item of selectableCandidates) {
      if (selectedTickers.has(item.cand.ticker.toUpperCase())) count++;
    }
    return count;
  }, [selectableCandidates, selectedTickers]);

  const handleToggleCandidate = (ticker: string) => {
    const upper = ticker.toUpperCase();
    setSelectedTickers((prev) => {
      const next = new Set(prev);
      if (next.has(upper)) next.delete(upper);
      else next.add(upper);
      return next;
    });
  };

  const handleSelectAllNew = () => {
    setSelectedTickers(
      new Set(selectableCandidates.map((item) => item.cand.ticker.toUpperCase()))
    );
  };

  const handleClearSelection = () => {
    setSelectedTickers(new Set());
  };

  const handleImportCandidates = (candidatesToImport: AssetDiscoverCandidate[]) => {
    if (candidatesToImport.length === 0) return;
    const profiles = candidatesToImport.map((c) => buildAssetProfileFromCandidate(c));
    const result = onImportAssets(profiles, {
      addToFavorites: sendToFavorites,
      markPreferred: markPreferredOnImport,
    });
    setSelectedTickers(new Set());
    const favAdded = result.addedFavoritesCount ?? 0;

    if (sendToFavorites && (favAdded > 0 || result.addedCount > 0)) {
      const parts: string[] = [];
      if (favAdded > 0) {
        parts.push(
          `${favAdded} ${favAdded === 1 ? 'activo añadido' : 'activos añadidos'} a Favoritos${
            markPreferredOnImport ? ' (★ Preferentes)' : ''
          }`
        );
      }
      if (result.addedCount > 0) {
        parts.push(
          `${result.addedCount} ${
            result.addedCount === 1 ? 'nuevo en Mercados' : 'nuevos en Mercados'
          }`
        );
      }
      setImportFeedback(`${parts.join(' · ')} (sin duplicados).`);
    } else if (result.addedCount > 0) {
      setImportFeedback(
        `${result.addedCount} ${
          result.addedCount === 1 ? 'activo incorporado' : 'activos incorporados'
        } a Mercados sin duplicados${
          result.skippedCount > 0 ? ` (${result.skippedCount} ya existentes omitidos)` : ''
        }.`
      );
    } else {
      setImportFeedback(
        'Los activos seleccionados ya figuraban registrados sin duplicados.'
      );
    }
  };

  const handleImportSelected = () => {
    const chosen = selectableCandidates
      .filter((item) => selectedTickers.has(item.cand.ticker.toUpperCase()))
      .map((item) => item.cand);
    handleImportCandidates(chosen);
  };

  const handleExportDiscoverCsv = () => {
    if (visibleDiscoverResults.length === 0) return;
    const esc = (v: string | number | null | undefined) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",;\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = [
      'Ticker',
      'ISIN',
      'Nombre',
      'Tipo',
      'Mercado',
      'Divisa',
      'Unidad_Precio',
      'Precio',
      'Rend_Actual_%',
      'Var_%',
      'Pais',
      'En_Favoritos',
      'Fuente',
    ].join(',');
    const rows = visibleDiscoverResults.map((c) => {
      const yieldPct = resolveAssetYieldPct(c);
      return [
        c.ticker,
        c.isin && c.isin !== 'SIN-ISIN' ? c.isin : '',
        c.name,
        c.assetClass,
        c.exchange,
        c.currency,
        isDirectBondQuotedInPercent(c) ? '% s/ nominal' : c.currency,
        c.price ?? '',
        yieldPct ?? '',
        c.changePercent ?? '',
        c.country,
        favoriteTickers.has(c.ticker.toUpperCase()) ? 'Si' : 'No',
        c.source === 'live' ? 'En vivo' : 'Catalogo',
      ]
        .map(esc)
        .join(',');
    });
    const csv = '\uFEFF' + [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const slug = (discoverMeta?.providerLabel || 'activos')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_');
    a.download = `meridian_${slug}_activos.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleManualAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setManualError(null);
    const ticker = manualTicker.trim().toUpperCase();
    const name = manualName.trim();
    const isin = manualIsin.trim().toUpperCase();

    if (!ticker || ticker.length < 1) {
      setManualError('Introduce un ticker válido (ej. NVDA, VWCE.DE, BTC-EUR).');
      return;
    }
    if (!name) {
      setManualError('Introduce el nombre del activo.');
      return;
    }
    const candidate: AssetDiscoverCandidate = {
      ticker,
      isin: isin || 'SIN-ISIN',
      name,
      exchange: manualExchange.trim() || 'Mercado Internacional',
      country: manualRegion === 'Europa' ? 'Europa' : 'Global',
      region: manualRegion,
      currency: manualCurrency.trim().toUpperCase() || 'EUR',
      sector: manualAssetClass,
      assetClass: manualAssetClass,
      providerHint: 'Alta manual',
    };
    if (isAssetAlreadyInList(candidate, assets)) {
      setManualError(`El activo ${ticker}${isin ? ` / ${isin}` : ''} ya existe en Mercados.`);
      return;
    }

    const profile = buildAssetProfileFromCandidate(candidate);
    const res = onImportAssets([profile], {
      addToFavorites: sendToFavorites,
      markPreferred: markPreferredOnImport,
    });
    if (res.addedCount > 0) {
      setImportFeedback(`${name} (${ticker}) incorporado a Mercados${sendToFavorites ? ' y Favoritos' : ''}.`);
      setManualTicker('');
      setManualIsin('');
      setManualName('');
      setShowManualForm(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    void runLiveDiscovery();
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-slate-800 pb-4">
        <div>
          <h1 className="text-lg font-display font-bold text-slate-50">
            Explorador Global de Activos
          </h1>
          <p className="text-xs text-slate-400">
            Renta variable internacional, ETFs, índices, bonos, fondos de inversión, divisas, materias primas y criptoactivos.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative w-full sm:w-64">
            <Search
              className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filtrar lista actual..."
              aria-label="Filtrar activos globales en tabla"
              className="w-full bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
          </div>

          <button
            type="button"
            data-testid="toggle-market-import-btn"
            aria-expanded={isImportOpen}
            onClick={() => {
              setIsImportOpen((v) => !v);
              setImportFeedback(null);
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              isImportOpen
                ? 'bg-blue-600 border-blue-500 text-white'
                : 'bg-blue-600/15 border-blue-500/45 text-blue-300 hover:bg-blue-600 hover:text-white'
            }`}
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{isImportOpen ? 'Cerrar Importador' : 'Añadir / Importar Activos'}</span>
          </button>
        </div>
      </div>

      {/* Add / Import Assets Workspace (Individual, Collective Groups, Banks & Brokers) */}
      {isImportOpen && (
        <section
          aria-label="Añadir o importar activos desde brókeres, grupos o búsqueda en vivo"
          data-testid="market-import-panel"
          className="bg-[#111827] border border-slate-700/80 rounded-lg p-4 space-y-4"
        >
          {/* Mode Tabs + Asset Type Selector */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-slate-800 pb-3">
            <div
              role="tablist"
              aria-label="Modo de incorporación de activos"
              className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#0B101B] border border-slate-800 rounded-md"
            >
              <button
                type="button"
                role="tab"
                aria-selected={importMode === 'broker'}
                data-testid="import-tab-broker"
                onClick={() => {
                  setImportMode('broker');
                  setImportFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  importMode === 'broker'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Bancos y Brókeres</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={importMode === 'group'}
                data-testid="import-tab-group"
                onClick={() => {
                  setImportMode('group');
                  setImportFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  importMode === 'group'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <Layers className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Por Grupo / Gestora</span>
              </button>

              <button
                type="button"
                role="tab"
                aria-selected={importMode === 'individual'}
                data-testid="import-tab-individual"
                onClick={() => {
                  setImportMode('individual');
                  setImportFeedback(null);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  importMode === 'individual'
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Individual / En vivo</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-400">
              {discoverMeta && (
                <span data-testid="discover-stats-badge" className="font-mono tabular-nums">
                  Actualizado {new Date(discoverMeta.fetchedAt).toLocaleTimeString('es-ES')} ·{' '}
                  <span className="text-emerald-400">{discoverMeta.liveCount} en vivo</span> ·{' '}
                  <span className="text-slate-100 font-semibold">
                    {visibleDiscoverResults.length}
                  </span>{' '}
                  activos descargados (carga completa)
                </span>
              )}
              {visibleDiscoverResults.length > 0 && (
                <button
                  type="button"
                  data-testid="discover-export-csv-btn"
                  onClick={handleExportDiscoverCsv}
                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-200 bg-[#0B101B] hover:bg-slate-800 border border-slate-700 rounded transition-colors cursor-pointer"
                >
                  <Download className="w-3 h-3" aria-hidden="true" />
                  <span>Exportar lista CSV</span>
                </button>
              )}
            </div>
          </div>

          {/* Institution Selector (Broker Mode) */}
          {importMode === 'broker' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Selecciona banco, neobanco o bróker (destacados Trade Republic y MyInvestor):
                </span>
                <span className="text-[11px] text-slate-400">
                  {activeBroker.country} · {activeBroker.tagline}
                </span>
              </div>

              <div
                role="group"
                aria-label="Selector de banco o bróker"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2"
              >
                {BROKER_PLATFORMS.map((broker) => {
                  const isSel = broker.id === selectedBrokerId;
                  return (
                    <button
                      key={broker.id}
                      type="button"
                      data-testid={`broker-btn-${broker.id}`}
                      aria-pressed={isSel}
                      onClick={() => {
                        setSelectedBrokerId(broker.id);
                        setImportFeedback(null);
                      }}
                      className={`px-2.5 py-2 text-left rounded-md border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-blue-600/20 border-blue-500 text-slate-50'
                          : broker.featured
                          ? 'bg-[#0B101B] border-amber-500/35 text-slate-200 hover:border-blue-500/60'
                          : 'bg-[#0B101B] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{broker.name}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {broker.featured ? 'Destacado' : broker.category === 'bank' ? 'Banco' : broker.category === 'neobank' ? 'Neobanco' : 'Bróker'}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Collective Group / Issuer Selector (Group Mode) */}
          {importMode === 'group' && (
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-200">
                  Incorporación colectiva por gestora o grupo de activos:
                </span>
                <span className="text-[11px] text-slate-400">{activeGroup.description}</span>
              </div>

              <div
                role="group"
                aria-label="Selector de grupo o gestora"
                className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-1.5"
              >
                {ASSET_GROUPS.map((grp) => {
                  const isSel = grp.id === selectedGroupId;
                  return (
                    <button
                      key={grp.id}
                      type="button"
                      data-testid={`group-btn-${grp.id}`}
                      aria-pressed={isSel}
                      onClick={() => {
                        setSelectedGroupId(grp.id);
                        setImportFeedback(null);
                      }}
                      className={`px-3 py-2 text-left rounded-md border transition-colors cursor-pointer ${
                        isSel
                          ? 'bg-blue-600/20 border-blue-500 text-slate-50'
                          : 'bg-[#0B101B] border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      <div className="text-xs font-semibold truncate">{grp.name}</div>
                      <div className="text-[10px] text-slate-400 truncate mt-0.5">
                        {grp.issuer} · {grp.assets.length} activos
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Prominent One-Shot Asset-Class Filter Chips + Live Query Search Bar */}
          <div className="space-y-2">
            <div
              role="group"
              aria-label="Filtrar descarga completa por tipo de activo"
              className="flex flex-wrap items-center gap-1.5"
            >
              <span className="text-[11px] font-medium text-slate-400 mr-1">
                Filtrar descarga completa:
              </span>
              {DISCOVER_ASSET_CLASS_OPTIONS.map((opt) => {
                const active = discoverAssetClass === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    data-testid={`discover-class-pill-${opt.id}`}
                    aria-pressed={active}
                    onClick={() => setDiscoverAssetClass(opt.id)}
                    className={`px-2.5 py-1 text-[11px] font-medium rounded-md border transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'bg-blue-600 border-blue-500 text-white'
                        : 'bg-[#0B101B] border-slate-800 text-slate-300 hover:border-slate-600 hover:text-slate-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <form
              onSubmit={handleSearchSubmit}
              className="flex flex-col md:flex-row md:items-center gap-2.5 bg-[#0B101B] border border-slate-800 rounded-md p-2.5"
            >
              <div className="flex items-center gap-2 shrink-0">
                <label
                  htmlFor="discover-asset-class"
                  className="text-[11px] font-medium text-slate-400 whitespace-nowrap"
                >
                  Tipo de activo:
                </label>
                <select
                  id="discover-asset-class"
                  data-testid="discover-asset-class-select"
                  value={discoverAssetClass}
                  onChange={(e) =>
                    setDiscoverAssetClass(e.target.value as 'Todos' | AssetClass)
                  }
                  className="bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs text-slate-100 focus:outline-none cursor-pointer"
                >
                  {DISCOVER_ASSET_CLASS_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>

            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                data-testid="discover-query-input"
                value={discoverQuery}
                onChange={(e) => setDiscoverQuery(e.target.value)}
                placeholder={
                  importMode === 'broker'
                    ? `Buscar en ${activeBroker.name} por ticker, ISIN o nombre (ej. MSCI, Vanguard, BTC)...`
                    : importMode === 'group'
                    ? `Filtrar o ampliar ${activeGroup.issuer} por ticker, ISIN o nombre...`
                    : 'Buscar cualquier acción, ETF, fondo, bono o cripto por ticker, ISIN o nombre (ej. PLTR, IE00BK5BQT80)...'
                }
                aria-label="Buscar activos actualizados"
                className="w-full bg-[#111827] border border-slate-700 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                disabled={isDiscovering}
                data-testid="discover-search-btn"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <RefreshCw
                  className={`w-3.5 h-3.5 ${isDiscovering ? 'animate-spin' : ''}`}
                  aria-hidden="true"
                />
                <span>{isDiscovering ? 'Consultando...' : 'Buscar datos actuales'}</span>
              </button>

              {importMode === 'individual' && (
                <button
                  type="button"
                  data-testid="toggle-manual-asset-btn"
                  onClick={() => setShowManualForm((v) => !v)}
                  className="px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  {showManualForm ? 'Ocultar alta manual' : '+ Alta manual'}
                </button>
              )}
            </div>
            </form>
          </div>

          {/* Optional Manual Asset Entry Form (Individual Mode) */}
          {importMode === 'individual' && showManualForm && (
            <form
              onSubmit={handleManualAddSubmit}
              data-testid="manual-asset-form"
              className="bg-[#0B101B] border border-slate-800 rounded-md p-3 space-y-3"
            >
              <div className="text-xs font-semibold text-slate-200">
                Registrar activo manualmente en Mercados (si no aparece en búsqueda en vivo)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2.5">
                <input
                  type="text"
                  value={manualTicker}
                  onChange={(e) => setManualTicker(e.target.value.toUpperCase())}
                  placeholder="Ticker (ej. PLTR)"
                  aria-label="Ticker manual"
                  className="bg-[#111827] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
                />
                <input
                  type="text"
                  value={manualIsin}
                  onChange={(e) => setManualIsin(e.target.value.toUpperCase())}
                  placeholder="ISIN (opcional)"
                  aria-label="ISIN manual"
                  className="bg-[#111827] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-100"
                />
                <input
                  type="text"
                  value={manualName}
                  onChange={(e) => setManualName(e.target.value)}
                  placeholder="Nombre completo del activo"
                  aria-label="Nombre manual"
                  className="sm:col-span-2 bg-[#111827] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                />
                <select
                  value={manualAssetClass}
                  onChange={(e) => setManualAssetClass(e.target.value as AssetClass)}
                  aria-label="Tipo de activo manual"
                  className="bg-[#111827] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                >
                  {MANUAL_ASSET_CLASSES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={manualCurrency}
                    onChange={(e) => setManualCurrency(e.target.value.toUpperCase())}
                    placeholder="Divisa"
                    aria-label="Divisa manual"
                    className="w-16 bg-[#111827] border border-slate-700 rounded px-2 py-1.5 text-xs font-mono text-slate-100"
                  />
                  <select
                    value={manualRegion}
                    onChange={(e) => setManualRegion(e.target.value as Region)}
                    aria-label="Región manual"
                    className="flex-1 min-w-0 bg-[#111827] border border-slate-700 rounded px-2 py-1.5 text-xs text-slate-100"
                  >
                    {MANUAL_REGIONS.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <input
                  type="text"
                  value={manualExchange}
                  onChange={(e) => setManualExchange(e.target.value)}
                  placeholder="Bolsa o entidad (ej. BME Madrid, XETRA, CNMV)"
                  aria-label="Bolsa o entidad manual"
                  className="w-full sm:w-72 bg-[#111827] border border-slate-700 rounded px-2.5 py-1.5 text-xs text-slate-100"
                />
                <button
                  type="submit"
                  className="px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 rounded-md cursor-pointer"
                >
                  Guardar activo manual
                </button>
              </div>
              {manualError && <p className="text-xs text-rose-400">{manualError}</p>}
            </form>
          )}

          {/* Selection Action Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <button
                type="button"
                data-testid="select-all-new-btn"
                disabled={selectableCandidates.length === 0}
                onClick={handleSelectAllNew}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-blue-500 disabled:opacity-40 cursor-pointer"
              >
                Seleccionar disponibles ({selectableCandidates.length})
              </button>
              <button
                type="button"
                disabled={selectedValidCount === 0}
                onClick={handleClearSelection}
                className="px-2.5 py-1 text-[11px] font-medium rounded border border-slate-800 bg-[#0B101B] text-slate-400 hover:text-slate-100 disabled:opacity-40 cursor-pointer"
              >
                Limpiar selección
              </button>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-200 cursor-pointer ml-1">
                <input
                  type="checkbox"
                  data-testid="send-to-favorites-checkbox"
                  checked={sendToFavorites}
                  onChange={(e) => setAddToFavoritesOnImport(e.target.checked)}
                  className="accent-blue-500"
                />
                <span>Añadir seleccionados a Favoritos</span>
              </label>

              <label className="inline-flex items-center gap-1.5 text-[11px] text-amber-300 cursor-pointer">
                <input
                  type="checkbox"
                  data-testid="mark-preferred-checkbox"
                  checked={markPreferredOnImport}
                  onChange={(e) => setMarkPreferredOnImport(e.target.checked)}
                  className="accent-amber-500"
                />
                <span>Marcar como Preferentes (★)</span>
              </label>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-testid="import-selected-assets-btn"
                disabled={selectedValidCount === 0}
                onClick={handleImportSelected}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 disabled:text-slate-500 rounded-md transition-colors whitespace-nowrap cursor-pointer"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {markPreferredOnImport
                    ? `Añadir como Preferentes (${selectedValidCount})`
                    : sendToFavorites
                    ? `Añadir a Favoritos y Mercados (${selectedValidCount})`
                    : `Incorporar a Mercados (${selectedValidCount})`}
                </span>
              </button>
            </div>
          </div>

          {discoverError && (
            <p className="text-[11px] text-amber-300">{discoverError}</p>
          )}

          {importFeedback && (
            <div
              role="status"
              data-testid="market-import-feedback"
              className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
            >
              {importFeedback}
            </div>
          )}

          {/* Discovery Results Table */}
          <div className="bg-[#0B101B] border border-slate-800 rounded-md overflow-hidden">
            {isDiscovering ? (
              <div className="p-8 flex items-center justify-center gap-2 text-xs text-slate-400">
                <Loader2 className="w-4 h-4 animate-spin text-blue-400" aria-hidden="true" />
                <span>
                  Descargando de una vez todos los activos ({
                    DISCOVER_ASSET_CLASS_OPTIONS.find((o) => o.id === discoverAssetClass)?.label ??
                    discoverAssetClass
                  }) y cotizaciones en vivo...
                </span>
              </div>
            ) : candidateStatusList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                No se encontraron activos para esa combinación de filtro y tipo de activo. Pulsa «Buscar datos actuales» o prueba otro término.
              </div>
            ) : (
              <div className="max-h-[460px] overflow-auto">
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-[#0D1320] border-b border-slate-800 text-[11px] text-slate-400 z-10">
                    <tr>
                      <th className="py-2 px-3 w-10 text-center">Sel.</th>
                      <th className="py-2 px-3">Ticker / ISIN</th>
                      <th className="py-2 px-3">Nombre / Tipo</th>
                      <th className="py-2 px-3">Mercado</th>
                      <th className="py-2 px-3 text-right">Precio actual</th>
                      <th className="py-2 px-3 text-right">Rend. actual</th>
                      <th className="py-2 px-3 text-right">Var %</th>
                      <th className="py-2 px-3 text-right">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60">
                    {candidateStatusList.map(
                      ({ cand, alreadyInMarkets, alreadyInFavorites, isPreferred, canSelect }) => {
                        const upper = cand.ticker.toUpperCase();
                        const isChecked = selectedTickers.has(upper);
                        const hasPrice = typeof cand.price === 'number' && cand.price > 0;
                        const isPos = (cand.changePercent ?? 0) >= 0;

                        return (
                          <tr
                            key={upper}
                            data-testid={`discover-row-${upper}`}
                            className={`transition-colors ${
                              !canSelect ? 'opacity-65' : 'hover:bg-slate-800/35'
                            }`}
                          >
                            <td className="py-2 px-3 text-center">
                              {!canSelect ? (
                                <span
                                  title="Ya registrado sin duplicados"
                                  className="inline-flex items-center justify-center text-emerald-400"
                                >
                                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  role="checkbox"
                                  aria-checked={isChecked}
                                  aria-label={`Seleccionar ${cand.ticker}`}
                                  data-testid={`discover-checkbox-${upper}`}
                                  onClick={() => handleToggleCandidate(upper)}
                                  className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
                                >
                                  {isChecked ? (
                                    <CheckSquare className="w-4 h-4 text-blue-400" aria-hidden="true" />
                                  ) : (
                                    <Square className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                  )}
                                </button>
                              )}
                            </td>
                            <td className="py-2 px-3 whitespace-nowrap">
                              <div className="flex items-center gap-1.5">
                                {isPreferred && (
                                  <Star
                                    className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0"
                                    aria-label="Preferente"
                                  />
                                )}
                                <span className="font-mono font-semibold text-blue-400">
                                  {upper}
                                </span>
                              </div>
                              <span className="font-mono text-[10px] text-slate-500 tabular-nums block">
                                {cand.isin && cand.isin !== 'SIN-ISIN' ? cand.isin : '—'}
                              </span>
                            </td>
                            <td className="py-2 px-3 max-w-[260px]">
                              <span className="font-medium text-slate-100 block truncate">
                                {cand.name}
                              </span>
                              <span className="text-[10px] text-slate-400 block truncate">
                                {cand.assetClass}
                                {cand.terPct !== undefined ? ` · TER ${cand.terPct}%` : ''}
                                {cand.source === 'live' ? ' · En vivo' : ''}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-slate-400 max-w-[160px]">
                              <span className="block truncate text-slate-300">{cand.exchange}</span>
                              <span className="text-[10px] text-slate-500 block truncate">
                                {cand.currency} · {cand.country}
                              </span>
                            </td>
                            <td className="py-2 px-3 text-right font-mono text-slate-100 tabular-nums whitespace-nowrap">
                              <div>
                                {hasPrice ? formatAssetPrice(cand.price!, cand) : '—'}
                              </div>
                              {hasPrice && isDirectBondQuotedInPercent(cand) && (
                                <span className="text-[10px] text-slate-400 block">
                                  % s/ nominal
                                </span>
                              )}
                            </td>
                            {(() => {
                              const yieldPct = resolveAssetYieldPct(cand);
                              return (
                                <td className="py-2 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                                  {yieldPct !== null ? formatPercent(yieldPct, false) : '—'}
                                  {cand.couponPct !== null && cand.couponPct !== undefined && (
                                    <span className="text-[10px] text-slate-500 block">
                                      Cupón {formatNumber(cand.couponPct, 2)}%
                                    </span>
                                  )}
                                </td>
                              );
                            })()}
                            <td
                              className={`py-2 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                                cand.changePercent === null || cand.changePercent === undefined
                                  ? 'text-slate-500'
                                  : isPos
                                  ? 'text-emerald-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {cand.changePercent !== null && cand.changePercent !== undefined
                                ? formatPercent(cand.changePercent)
                                : '—'}
                            </td>
                            <td className="py-2 px-3 text-right whitespace-nowrap">
                              {!canSelect ? (
                                <span className="text-[11px] font-medium text-emerald-400">
                                  {alreadyInFavorites ? 'En Favoritos' : 'Ya en Mercados'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => handleImportCandidates([cand])}
                                  className="px-2 py-1 text-[11px] font-medium text-blue-300 hover:text-white bg-blue-600/15 hover:bg-blue-600 rounded transition-colors cursor-pointer"
                                >
                                  {alreadyInMarkets && sendToFavorites
                                    ? '+ A Favoritos'
                                    : sendToFavorites
                                    ? '+ Favoritos'
                                    : '+ Añadir'}
                                </button>
                              )}
                            </td>
                          </tr>
                        );
                      }
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filtrar mercados por región"
            className="flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-md"
          >
            {REGION_FILTERS.map((reg) => (
              <button
                key={reg}
                type="button"
                onClick={() => setRegionFilter(reg)}
                aria-pressed={regionFilter === reg}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  regionFilter === reg
                    ? 'bg-blue-600 text-white'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {reg}
              </button>
            ))}
          </div>

          <span className="text-[11px] font-mono text-slate-400 tabular-nums">
            Mostrando {filteredAssets.length} de {assets.length} activos
          </span>
        </div>

        <div
          role="group"
          aria-label="Filtrar mercados por clase de activo"
          className="flex flex-wrap items-center gap-1 p-1 bg-[#111827] border border-slate-800 rounded-md"
        >
          {CLASS_FILTERS.map((cls) => (
            <button
              key={cls.id}
              type="button"
              onClick={() => setClassFilter(cls.id)}
              aria-pressed={classFilter === cls.id}
              className={`px-2.5 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                classFilter === cls.id
                  ? 'bg-slate-800 text-slate-50'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {cls.label} ({classCounts[cls.id] ?? 0})
            </button>
          ))}
        </div>
      </div>

      {/* Screener Table */}
      <div className="bg-[#111827] border border-slate-800 rounded-lg overflow-hidden">
        {filteredAssets.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-400">
            No se encontraron activos para los filtros seleccionados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-800 text-[11px] font-medium text-slate-400 bg-[#0D1320]">
                  <th className="py-2.5 px-3">Ticker / ISIN</th>
                  <th className="py-2.5 px-3">Nombre</th>
                  <th className="py-2.5 px-3">País · Bolsa</th>
                  <th className="py-2.5 px-3 text-right">Precio</th>
                  <th className="py-2.5 px-3 text-right">Var %</th>
                  <th className="py-2.5 px-3 text-right">Cap. / Tamaño</th>
                  <th className="py-2.5 px-3 text-right">PER</th>
                  <th className="py-2.5 px-3 text-right">PEG</th>
                  <th className="py-2.5 px-3 text-right">Rend. %</th>
                  <th className="py-2.5 px-3 text-right">RSI</th>
                  <th className="py-2.5 px-3">Señal</th>
                  <th className="py-2.5 px-3 text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/70 text-xs">
                {filteredAssets.map((asset) => {
                  const summary = computeTechnicalSummary(asset.history);
                  const isStarred = preferredTickers.has(asset.ticker.toUpperCase());
                  const isPos = asset.changePercent >= 0;
                  const signalColor =
                    summary.overallSignal.includes('Compra')
                      ? 'text-emerald-400'
                      : summary.overallSignal.includes('Venta')
                      ? 'text-rose-400'
                      : 'text-amber-400';

                  return (
                    <tr key={asset.ticker} className="hover:bg-slate-800/35 transition-colors">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="font-mono font-semibold text-blue-400 block">
                          {asset.ticker}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                          {asset.isin}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 max-w-[185px]">
                        <span className="font-medium text-slate-100 block truncate">
                          {asset.name}
                        </span>
                        <span className="text-[11px] text-slate-400 block truncate">
                          {asset.assetClass} · {asset.sector}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-slate-300 max-w-[155px]">
                        <span className="block truncate">{asset.country}</span>
                        <span className="text-[11px] text-slate-500 block truncate">
                          {asset.exchange}
                        </span>
                      </td>
                      <td
                        data-testid={`market-price-${asset.ticker}`}
                        className="py-2.5 px-3 text-right font-mono text-slate-100 tabular-nums whitespace-nowrap"
                      >
                        <div>{formatAssetPrice(asset.price, asset)}</div>
                        {isDirectBondQuotedInPercent(asset) && (
                          <span className="text-[10px] text-slate-400 block">
                            s/ nominal
                          </span>
                        )}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap ${
                          isPos ? 'text-emerald-400' : 'text-rose-400'
                        }`}
                      >
                        {formatPercent(asset.changePercent)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-300 tabular-nums whitespace-nowrap">
                        {formatCompactCurrency(asset.fundamentals.marketCap, asset.currency)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {asset.fundamentals.peRatio !== null
                          ? `${formatNumber(asset.fundamentals.peRatio, 1)}x`
                          : '—'}
                      </td>
                      {(() => {
                        const peg = resolvePegRatio(asset.fundamentals);
                        return (
                          <td
                            data-testid={`market-peg-${asset.ticker}`}
                            className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap"
                          >
                            {peg !== null ? `${formatNumber(peg, 2)}x` : '—'}
                          </td>
                        );
                      })()}
                      {(() => {
                        const yieldPct = resolveAssetYieldPct(asset);
                        return (
                          <td
                            data-testid={`market-yield-${asset.ticker}`}
                            className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap"
                          >
                            {yieldPct !== null ? formatPercent(yieldPct, false) : '—'}
                          </td>
                        );
                      })()}
                      <td className="py-2.5 px-3 text-right font-mono text-slate-200 tabular-nums whitespace-nowrap">
                        {summary.rsi14 !== null ? formatNumber(summary.rsi14, 1) : '—'}
                      </td>
                      <td className={`py-2.5 px-3 font-medium whitespace-nowrap ${signalColor}`}>
                        {summary.overallSignal}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(asset)}
                            aria-pressed={isStarred}
                            aria-label={
                              isStarred
                                ? `Quitar estrella de preferente a ${asset.ticker}`
                                : `Marcar ${asset.ticker} con estrella de preferente`
                            }
                            title={
                              isStarred
                                ? 'Marcado como preferente (clic para desmarcar)'
                                : 'Marcar como preferente (estrella amarilla)'
                            }
                            className={`p-1.5 rounded border transition-colors cursor-pointer ${
                              isStarred
                                ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                                : 'border-slate-800 text-slate-400 hover:text-amber-300 hover:border-slate-700'
                            }`}
                          >
                            <Star
                              className={`w-3.5 h-3.5 ${isStarred ? 'fill-amber-400 text-amber-400' : ''}`}
                              aria-hidden="true"
                            />
                          </button>
                          <button
                            type="button"
                            onClick={() => onAnalyzeAsset(asset.ticker)}
                            aria-label={`Analizar ${asset.name}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-medium text-blue-300 hover:text-white bg-blue-600/15 hover:bg-blue-600 rounded transition-colors cursor-pointer"
                          >
                            <LineChart className="w-3 h-3" aria-hidden="true" />
                            <span>Analizar</span>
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
};
