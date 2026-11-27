import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowUpRight,
  Calendar,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  Info,
  Loader2,
  Search,
  Star,
} from 'lucide-react';
import type {
  AssetProfile,
  CandleInterval,
  FavoriteAsset,
  OHLCVBar,
} from '../types/market';
import { formatAssetPrice, formatNumber, formatPercent } from '../utils/formatters';
import {
  assessExportCoverage,
  buildDownloadPayload,
  buildExportRows,
  computeDatePresetRange,
  computeExportSummaryStats,
  DOWNLOAD_INTERVAL_OPTIONS,
  filterBarsByDateRange,
  getIntervalLabel,
  getIntervalMaxRetentionDays,
  getIntervalRetentionHint,
  resolveExportBarsFromAsset,
  type CsvDelimiter,
  type DateRangePreset,
  type ExportFileFormat,
} from '../utils/exportData';
import { mapPeriodAndIntervalToYahoo } from '../utils/realtimeSeries';

interface DownloadCenterViewProps {
  assets: AssetProfile[];
  favorites: FavoriteAsset[];
  selectedTicker: string;
  onSelectAssetInTerminal: (ticker: string) => void;
  onTogglePreferred?: (asset: AssetProfile) => void;
  onOpenAddFavorite: () => void;
}

const DATE_PRESETS: Array<{ id: DateRangePreset; label: string }> = [
  { id: '1S', label: '1S' },
  { id: '1M', label: '1M' },
  { id: '3M', label: '3M' },
  { id: '6M', label: '6M' },
  { id: '1A', label: '1A' },
  { id: '2A', label: '2A' },
  { id: '5A', label: '5A' },
  { id: 'Todo', label: 'Todo' },
];

function inferYahooRangeForDates(startDate: string, endDate: string): string {
  const startMs = Date.parse(`${startDate}T00:00:00Z`);
  const endMs = Date.parse(`${endDate}T23:59:59Z`);
  if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) return '1y';
  const days = Math.max(1, Math.ceil((endMs - startMs) / 86_400_000));
  if (days <= 5) return '5d';
  if (days <= 30) return '1mo';
  if (days <= 92) return '3mo';
  if (days <= 185) return '6mo';
  if (days <= 370) return '1y';
  if (days <= 740) return '2y';
  if (days <= 1850) return '5y';
  return 'max';
}

export const DownloadCenterView: React.FC<DownloadCenterViewProps> = ({
  assets,
  favorites,
  selectedTicker,
  onSelectAssetInTerminal,
  onTogglePreferred,
  onOpenAddFavorite,
}) => {
  const favoriteAssets = useMemo(() => {
    const favByTicker = new Map<string, FavoriteAsset>();
    for (const fav of favorites) {
      favByTicker.set(fav.ticker.toUpperCase(), fav);
    }
    const ordered: Array<{ favorite: FavoriteAsset; asset: AssetProfile }> = [];
    const assetMap = new Map<string, AssetProfile>();
    for (const a of assets) {
      assetMap.set(a.ticker.toUpperCase(), a);
    }
    for (const fav of favorites) {
      const asset = assetMap.get(fav.ticker.toUpperCase());
      if (asset) {
        ordered.push({ favorite: fav, asset });
      }
    }
    return ordered;
  }, [assets, favorites]);

  const preferredCount = useMemo(
    () => favoriteAssets.filter((item) => item.favorite.isPreferred).length,
    [favoriteAssets]
  );

  const [favQuery, setFavQuery] = useState('');
  const [onlyPreferred, setOnlyPreferred] = useState(false);

  const filteredFavoriteAssets = useMemo(() => {
    const q = favQuery.trim().toLowerCase();
    return favoriteAssets.filter(({ favorite, asset }) => {
      if (onlyPreferred && !favorite.isPreferred) return false;
      if (!q) return true;
      return (
        asset.ticker.toLowerCase().includes(q) ||
        asset.name.toLowerCase().includes(q) ||
        asset.isin.toLowerCase().includes(q) ||
        asset.assetClass.toLowerCase().includes(q) ||
        asset.country.toLowerCase().includes(q)
      );
    });
  }, [favoriteAssets, favQuery, onlyPreferred]);

  const [downloadTicker, setDownloadTicker] = useState<string>(() => {
    const upperSelected = selectedTicker.toUpperCase();
    const inFavs = favorites.some((f) => f.ticker.toUpperCase() === upperSelected);
    if (inFavs) return upperSelected;
    return favorites[0]?.ticker.toUpperCase() ?? '';
  });

  useEffect(() => {
    if (filteredFavoriteAssets.length === 0) return;
    const stillVisible = filteredFavoriteAssets.some(
      (item) => item.asset.ticker.toUpperCase() === downloadTicker.toUpperCase()
    );
    if (!stillVisible) {
      setDownloadTicker(filteredFavoriteAssets[0].asset.ticker.toUpperCase());
    }
  }, [filteredFavoriteAssets, downloadTicker]);

  const selectedEntry = useMemo(() => {
    return (
      favoriteAssets.find(
        (item) => item.asset.ticker.toUpperCase() === downloadTicker.toUpperCase()
      ) ?? favoriteAssets[0] ?? null
    );
  }, [favoriteAssets, downloadTicker]);

  const selectedAsset = selectedEntry?.asset ?? null;

  const anchorDates = useMemo(() => {
    const todayIso = new Date().toISOString().slice(0, 10);
    if (!selectedAsset || selectedAsset.history.length === 0) {
      return { earliest: '2020-01-01', latest: todayIso };
    }
    const first =
      selectedAsset.dataSource === 'live'
        ? '1995-01-01'
        : selectedAsset.history[0].time.slice(0, 10);
    const last = selectedAsset.history[selectedAsset.history.length - 1].time.slice(0, 10);
    return {
      earliest: first,
      latest: last > todayIso ? last : todayIso,
    };
  }, [selectedAsset]);

  const [interval, setIntervalValue] = useState<CandleInterval>('1d');
  const [activePreset, setActivePreset] = useState<DateRangePreset | null>('6M');
  const [startDate, setStartDate] = useState<string>(() =>
    computeDatePresetRange('6M', anchorDates.latest, anchorDates.earliest).startDate
  );
  const [endDate, setEndDate] = useState<string>(() =>
    computeDatePresetRange('6M', anchorDates.latest, anchorDates.earliest).endDate
  );
  const [format, setFormat] = useState<ExportFileFormat>('csv');
  const [csvDelimiter, setCsvDelimiter] = useState<CsvDelimiter>(',');
  const [showAllPreviewRows, setShowAllPreviewRows] = useState(false);

  const [fetchedSeries, setFetchedSeries] = useState<{
    key: string;
    bars: OHLCVBar[];
    source: 'live' | 'catalog';
  } | null>(null);
  const [isLoadingBars, setIsLoadingBars] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);
  const [lastDownloadInfo, setLastDownloadInfo] = useState<{
    filename: string;
    rowCount: number;
    format: ExportFileFormat;
    timestamp: string;
  } | null>(null);

  const isDateRangeInvalid =
    Boolean(startDate && endDate) && startDate > endDate;

  const handleApplyPreset = (preset: DateRangePreset) => {
    const nextRange = computeDatePresetRange(
      preset,
      anchorDates.latest,
      anchorDates.earliest
    );
    setActivePreset(preset);
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);
  };

  // Re-sync preset window when changing asset if a preset is active
  useEffect(() => {
    if (!activePreset) return;
    const nextRange = computeDatePresetRange(
      activePreset,
      anchorDates.latest,
      anchorDates.earliest
    );
    setStartDate(nextRange.startDate);
    setEndDate(nextRange.endDate);
  }, [selectedAsset?.ticker, anchorDates.latest, anchorDates.earliest, activePreset]);

  const requestKey = selectedAsset
    ? `${selectedAsset.ticker.toUpperCase()}:${interval}:${startDate}:${endDate}`
    : '';

  useEffect(() => {
    if (!selectedAsset || isDateRangeInvalid || !startDate || !endDate) return;
    const upper = selectedAsset.ticker.toUpperCase();
    const controller = new AbortController();
    const timer = window.setTimeout(async () => {
      setIsLoadingBars(true);
      setFetchError(null);
      try {
        const range = inferYahooRangeForDates(startDate, endDate);
        const mapped = mapPeriodAndIntervalToYahoo('6M', interval);
        const apiInterval =
          interval === '10m' || interval === '2h' || interval === '4h' || interval === '1y'
            ? interval
            : mapped.yahooInterval;

        const resp = await fetch(
          `/api/market/candles/${encodeURIComponent(
            upper
          )}?range=${encodeURIComponent(range)}&interval=${encodeURIComponent(
            apiInterval
          )}&startDate=${encodeURIComponent(startDate)}&endDate=${encodeURIComponent(
            endDate
          )}`,
          { signal: controller.signal }
        );
        if (resp.ok) {
          const data = (await resp.json()) as {
            source?: 'live' | 'catalog';
            bars?: OHLCVBar[];
          };
          if (data.bars && data.bars.length > 0) {
            setFetchedSeries({
              key: requestKey,
              bars: data.bars,
              source: data.source === 'live' ? 'live' : 'catalog',
            });
            setIsLoadingBars(false);
            return;
          }
        }
        // Fallback to local asset series cleanly
        setFetchedSeries(null);
      } catch (err) {
        if ((err as Error).name !== 'AbortError') {
          setFetchedSeries(null);
          setFetchError('No se pudo actualizar desde proveedor en vivo; usando serie local disponible.');
        }
      } finally {
        if (!controller.signal.aborted) {
          setIsLoadingBars(false);
        }
      }
    }, 180);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [selectedAsset, interval, startDate, endDate, isDateRangeInvalid, requestKey]);

  const { resolvedSourceLabel, fullIntervalBars, filteredBars, rows, summaryStats } =
    useMemo(() => {
      if (!selectedAsset) {
        return {
          resolvedSourceLabel: 'Sin activo seleccionado',
          fullIntervalBars: [] as OHLCVBar[],
          filteredBars: [] as OHLCVBar[],
          rows: [],
          summaryStats: computeExportSummaryStats([]),
        };
      }

      const hasMatchingLive =
        fetchedSeries && fetchedSeries.key === requestKey && fetchedSeries.bars.length > 0;
      const baseBars = resolveExportBarsFromAsset({
        asset: selectedAsset,
        interval,
        fetchedBars: hasMatchingLive ? fetchedSeries.bars : null,
      });

      const filtered = isDateRangeInvalid
        ? []
        : filterBarsByDateRange(baseBars, startDate, endDate);
      const exportRows = buildExportRows(filtered);
      const stats = computeExportSummaryStats(exportRows);

      const sourceLabel = hasMatchingLive
        ? 'Yahoo Finance (en vivo)'
        : selectedAsset.dataSource === 'live'
        ? 'Yahoo Finance / Serie reconciliada'
        : 'Catálogo histórico Meridian';

      return {
        resolvedSourceLabel: sourceLabel,
        fullIntervalBars: baseBars,
        filteredBars: filtered,
        rows: exportRows,
        summaryStats: stats,
      };
    }, [selectedAsset, fetchedSeries, requestKey, interval, startDate, endDate, isDateRangeInvalid]);

  const retentionHint = getIntervalRetentionHint(interval);
  const maxRetentionDays = getIntervalMaxRetentionDays(interval);

  const coverage = useMemo(
    () =>
      assessExportCoverage({
        interval,
        requestedStartDate: startDate,
        requestedEndDate: endDate,
        rows,
        referenceTodayIso: anchorDates.latest,
      }),
    [interval, startDate, endDate, rows, anchorDates.latest]
  );

  const previewRows = useMemo(() => {
    if (showAllPreviewRows || rows.length <= 200) return rows;
    return rows.slice(-200);
  }, [rows, showAllPreviewRows]);

  const handleAdjustToAvailableRange = () => {
    if (fullIntervalBars.length === 0) return;
    const first = fullIntervalBars[0].time.slice(0, 10);
    const last = fullIntervalBars[fullIntervalBars.length - 1].time.slice(0, 10);
    const normalizeDate = (s: string, fallbackEnd: boolean) => {
      if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
      if (/^\d{4}-\d{2}$/.test(s)) return fallbackEnd ? `${s}-28` : `${s}-01`;
      return anchorDates.latest;
    };
    setActivePreset(null);
    setStartDate(normalizeDate(first, false));
    setEndDate(normalizeDate(last, true));
  };

  const handleDownload = () => {
    if (!selectedAsset || rows.length === 0 || isDateRangeInvalid) return;
    const payload = buildDownloadPayload({
      asset: selectedAsset,
      rows,
      interval,
      startDate,
      endDate,
      format,
      csvDelimiter,
      sourceLabel: resolvedSourceLabel,
      coverage,
    });

    const blobPart: BlobPart =
      payload.data instanceof Uint8Array
        ? new Uint8Array(payload.data)
        : payload.data;
    const blob = new Blob([blobPart], { type: payload.mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = payload.filename;
    link.style.display = 'none';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1500);

    setLastDownloadInfo({
      filename: payload.filename,
      rowCount: payload.rowCount,
      format,
      timestamp: new Date().toLocaleTimeString('es-ES'),
    });
  };

  if (favoriteAssets.length === 0) {
    return (
      <div className="p-4 lg:p-6 max-w-4xl mx-auto w-full">
        <div className="bg-[#111827] border border-slate-800 rounded-lg p-8 text-center space-y-4">
          <Download className="w-8 h-8 text-slate-500 mx-auto" aria-hidden="true" />
          <div className="space-y-1">
            <h1 className="text-lg font-display font-bold text-slate-100">
              Centro de Descarga de Datos
            </h1>
            <p className="text-xs text-slate-400">
              No tienes activos guardados en Favoritos. Añade al menos un activo favorito para exportar sus series históricas en CSV, Excel o texto.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAddFavorite}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
          >
            Añadir Favorito
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="p-4 lg:px-6 lg:py-4 max-w-7xl mx-auto w-full space-y-4">
      {/* Page Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="space-y-0.5">
          <h1 className="text-lg font-display font-bold text-slate-50">
            Descarga de Series Históricas y Datos de Mercado
          </h1>
          <p className="text-xs text-slate-400">
            Elige un activo de tu lista de favoritos, define el rango de fechas y la temporalidad de las velas, y exporta los datos en CSV, Excel (.xlsx) o Texto (.txt).
          </p>
        </div>
        {selectedAsset && (
          <button
            type="button"
            onClick={() => onSelectAssetInTerminal(selectedAsset.ticker)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#111827] hover:bg-slate-800 border border-slate-700 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>Abrir {selectedAsset.ticker} en Terminal</span>
            <ArrowUpRight className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Configuration Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Configuration Column */}
        <section
          aria-label="Parámetros de exportación"
          className="lg:col-span-5 bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-3.5"
        >
          {/* 1. Favorite Asset Selection */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="download-asset-select"
                className="text-xs font-semibold text-slate-200"
              >
                1. Activo favorito ({filteredFavoriteAssets.length} disponibles)
              </label>
              <button
                type="button"
                onClick={() => setOnlyPreferred((v) => !v)}
                aria-pressed={onlyPreferred}
                className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                  onlyPreferred
                    ? 'bg-amber-500/15 border-amber-500/50 text-amber-300'
                    : 'bg-[#0B101B] border-slate-700 text-slate-400 hover:text-slate-200'
                }`}
              >
                <Star
                  className={`w-3 h-3 ${onlyPreferred ? 'fill-amber-400 text-amber-400' : ''}`}
                  aria-hidden="true"
                />
                <span>Preferentes ({preferredCount})</span>
              </button>
            </div>

            <div className="relative">
              <Search
                className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={favQuery}
                onChange={(e) => setFavQuery(e.target.value)}
                placeholder="Filtrar favoritos por ticker, nombre o ISIN..."
                aria-label="Filtrar activos favoritos para descargar"
                className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md pl-8 pr-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none"
              />
            </div>

            <select
              id="download-asset-select"
              aria-label="Seleccionar activo de favoritos"
              value={selectedAsset?.ticker.toUpperCase() ?? ''}
              onChange={(e) => setDownloadTicker(e.target.value)}
              className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none cursor-pointer"
            >
              {filteredFavoriteAssets.map(({ favorite, asset }) => (
                <option key={asset.ticker} value={asset.ticker.toUpperCase()}>
                  {favorite.isPreferred ? '★ ' : ''}
                  {asset.ticker} — {asset.name} ({asset.assetClass} · {asset.currency})
                </option>
              ))}
            </select>

            {selectedAsset && (
              <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-slate-400">
                {(() => {
                  const isSelPref = Boolean(selectedEntry?.favorite.isPreferred);
                  return onTogglePreferred ? (
                    <button
                      type="button"
                      onClick={() => onTogglePreferred(selectedAsset)}
                      aria-pressed={isSelPref}
                      data-testid="download-preferred-toggle"
                      title={isSelPref ? 'Preferente (clic para quitar)' : 'Marcar como preferente'}
                      className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded border transition-colors cursor-pointer ${
                        isSelPref
                          ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                          : 'bg-[#0B101B] border-slate-700 text-slate-400 hover:text-amber-300'
                      }`}
                    >
                      <Star
                        className={`w-3 h-3 ${isSelPref ? 'fill-amber-400 text-amber-400' : ''}`}
                        aria-hidden="true"
                      />
                      <span>{isSelPref ? 'Preferente' : 'Preferente'}</span>
                    </button>
                  ) : (
                    isSelPref && (
                      <Star
                        className="w-3 h-3 fill-amber-400 text-amber-400 shrink-0"
                        aria-label="Preferente"
                      />
                    )
                  );
                })()}
                <span className="font-mono font-semibold text-slate-200">
                  {selectedAsset.ticker}
                </span>
                <span aria-hidden="true">·</span>
                <span>{selectedAsset.assetClass}</span>
                <span aria-hidden="true">·</span>
                <span>{selectedAsset.exchange}</span>
                {selectedAsset.isin && selectedAsset.isin !== 'SIN-ISIN' && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">ISIN {selectedAsset.isin}</span>
                  </>
                )}
                <span aria-hidden="true">·</span>
                <span className="font-mono text-slate-200 tabular-nums">
                  {formatAssetPrice(selectedAsset.price, selectedAsset)}
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-800/80" />

          {/* 2. Date Range */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-blue-400" aria-hidden="true" />
                2. Rango de fechas
              </span>
              <span className="text-[11px] text-slate-400 font-mono tabular-nums">
                {startDate} → {endDate}
              </span>
            </div>

            <div
              role="group"
              aria-label="Rangos rápidos de fechas"
              className="grid grid-cols-4 sm:grid-cols-8 gap-1 p-1 bg-[#0B101B] border border-slate-800 rounded-md"
            >
              {DATE_PRESETS.map((preset) => {
                const presetDays =
                  preset.id === '1S'
                    ? 7
                    : preset.id === '1M'
                    ? 31
                    : preset.id === '3M'
                    ? 92
                    : preset.id === '6M'
                    ? 184
                    : preset.id === '1A'
                    ? 365
                    : preset.id === '2A'
                    ? 730
                    : preset.id === '5A'
                    ? 1826
                    : 3650;
                const exceedsRetention =
                  maxRetentionDays !== null && presetDays > maxRetentionDays;

                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleApplyPreset(preset.id)}
                    aria-pressed={activePreset === preset.id}
                    title={
                      exceedsRetention
                        ? `Supera el límite del proveedor (${maxRetentionDays} días) para ${getIntervalLabel(interval)}`
                        : undefined
                    }
                    className={`py-1 text-[11px] font-medium rounded transition-colors cursor-pointer ${
                      activePreset === preset.id
                        ? exceedsRetention
                          ? 'bg-amber-600 text-white'
                          : 'bg-blue-600 text-white'
                        : exceedsRetention
                        ? 'text-slate-500 hover:text-amber-300'
                        : 'text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label
                  htmlFor="download-start-date"
                  className="block text-[11px] font-medium text-slate-400"
                >
                  Fecha inicial
                </label>
                <input
                  id="download-start-date"
                  type="date"
                  value={startDate}
                  max={endDate || undefined}
                  onChange={(e) => {
                    setActivePreset(null);
                    setStartDate(e.target.value);
                  }}
                  className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor="download-end-date"
                  className="block text-[11px] font-medium text-slate-400"
                >
                  Fecha final
                </label>
                <input
                  id="download-end-date"
                  type="date"
                  value={endDate}
                  min={startDate || undefined}
                  onChange={(e) => {
                    setActivePreset(null);
                    setEndDate(e.target.value);
                  }}
                  className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100 focus:outline-none"
                />
              </div>
            </div>

            {isDateRangeInvalid && (
              <div
                role="alert"
                className="flex items-start gap-2 rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <span>
                  La fecha inicial no puede ser posterior a la fecha final. Corrige el rango para previsualizar y exportar.
                </span>
              </div>
            )}
          </div>

          <div className="border-t border-slate-800/80" />

          {/* 3. Timeframe / Interval */}
          <div className="space-y-2.5">
            <label
              htmlFor="download-interval-select"
              className="block text-xs font-semibold text-slate-200"
            >
              3. Temporalidad de los datos
            </label>
            <select
              id="download-interval-select"
              aria-label="Seleccionar temporalidad de descarga"
              value={interval}
              onChange={(e) => setIntervalValue(e.target.value as CandleInterval)}
              className="w-full bg-[#0B101B] border border-slate-700 focus:border-blue-500 rounded-md px-3 py-2 text-xs text-slate-100 focus:outline-none cursor-pointer"
            >
              {DOWNLOAD_INTERVAL_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.fullLabel} ({opt.label}) — {opt.group}
                </option>
              ))}
            </select>

            <div
              role="group"
              aria-label="Temporalidades frecuentes de descarga"
              className="flex flex-wrap gap-1.5"
            >
              {(['5m', '15m', '1h', '1d', '1wk', '1mo'] as CandleInterval[]).map((iv) => (
                <button
                  key={iv}
                  type="button"
                  onClick={() => setIntervalValue(iv)}
                  aria-pressed={interval === iv}
                  className={`px-2.5 py-1 text-[11px] font-medium rounded border transition-colors cursor-pointer ${
                    interval === iv
                      ? 'bg-blue-600/20 border-blue-500 text-blue-300'
                      : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {iv === '1d' ? '1D' : iv === '1wk' ? '1Sem' : iv === '1mo' ? '1Mes' : iv}
                </button>
              ))}
            </div>

            {retentionHint && (
              <p className="flex items-start gap-1.5 text-[11px] text-slate-400">
                <Info className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                <span>{retentionHint}</span>
              </p>
            )}
          </div>

          <div className="border-t border-slate-800/80" />

          {/* 4. Output Format */}
          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-200">
              4. Formato de archivo
            </span>

            <div
              role="radiogroup"
              aria-label="Seleccionar formato de exportación"
              className="grid grid-cols-3 gap-2"
            >
              <button
                type="button"
                role="radio"
                aria-checked={format === 'csv'}
                onClick={() => setFormat('csv')}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  format === 'csv'
                    ? 'bg-blue-600/20 border-blue-500 text-blue-200'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>CSV (.csv)</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={format === 'excel'}
                onClick={() => setFormat('excel')}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  format === 'excel'
                    ? 'bg-emerald-600/20 border-emerald-500 text-emerald-200'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileSpreadsheet className="w-4 h-4" aria-hidden="true" />
                <span>Excel (.xlsx)</span>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={format === 'txt'}
                onClick={() => setFormat('txt')}
                className={`flex flex-col items-center justify-center gap-1 py-2 px-2 rounded-md border text-xs font-medium transition-colors cursor-pointer ${
                  format === 'txt'
                    ? 'bg-slate-700/60 border-slate-400 text-slate-100'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                <FileText className="w-4 h-4" aria-hidden="true" />
                <span>Texto (.txt)</span>
              </button>
            </div>

            {format === 'csv' && (
              <div className="flex items-center justify-between gap-3 pt-1">
                <span className="text-[11px] text-slate-400">Separador CSV:</span>
                <div
                  role="group"
                  aria-label="Separador de columnas CSV"
                  className="inline-flex items-center gap-1 p-0.5 bg-[#0B101B] border border-slate-800 rounded"
                >
                  <button
                    type="button"
                    onClick={() => setCsvDelimiter(',')}
                    aria-pressed={csvDelimiter === ','}
                    className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer ${
                      csvDelimiter === ','
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Coma (,)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCsvDelimiter(';')}
                    aria-pressed={csvDelimiter === ';'}
                    className={`px-2 py-0.5 text-[11px] font-mono rounded cursor-pointer ${
                      csvDelimiter === ';'
                        ? 'bg-slate-700 text-slate-100'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Punto y coma (;)
                  </button>
                </div>
              </div>
            )}

            <p className="text-[11px] text-slate-400">
              {format === 'csv' &&
                'Archivo CSV UTF-8 con BOM compatible con Excel, Python (pandas), R y hojas de cálculo.'}
              {format === 'excel' &&
                'Libro Excel nativo (.xlsx) con dos pestañas: «Datos» (OHLCV numérico) y «Resumen» del activo.'}
              {format === 'txt' &&
                'Archivo de texto UTF-8 delimitado por tabuladores con cabecera de metadatos del activo.'}
            </p>
          </div>

          {/* Primary Download Action */}
          <div className="pt-1 space-y-2.5">
            <button
              type="button"
              onClick={handleDownload}
              disabled={isDateRangeInvalid || rows.length === 0 || isLoadingBars}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 disabled:bg-slate-800 disabled:text-slate-500 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400"
            >
              {isLoadingBars ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Cargando serie...</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {coverage.isTruncatedByRetention
                      ? `Descargar ${format === 'excel' ? 'Excel (.xlsx)' : format === 'txt' ? 'Texto (.txt)' : 'CSV (.csv)'} — cobertura parcial (${rows.length} reg.)`
                      : `Descargar ${format === 'excel' ? 'Excel (.xlsx)' : format === 'txt' ? 'Texto (.txt)' : 'CSV (.csv)'} (${rows.length} registros)`}
                  </span>
                </>
              )}
            </button>

            {lastDownloadInfo && (
              <div
                role="status"
                data-testid="download-confirmation"
                className="flex items-start gap-2 rounded-md border border-emerald-500/35 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-200"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" aria-hidden="true" />
                <div className="min-w-0">
                  <p className="font-medium truncate">
                    Descargado: {lastDownloadInfo.filename}
                  </p>
                  <p className="text-[11px] text-emerald-300/80 font-mono tabular-nums">
                    {lastDownloadInfo.rowCount} filas · {lastDownloadInfo.timestamp}
                  </p>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* Right Preview Column */}
        <section
          aria-label="Vista previa de datos a exportar"
          className="lg:col-span-7 bg-[#111827] border border-slate-800 rounded-lg overflow-hidden flex flex-col"
        >
          {/* Preview Header & Summary Bar */}
          <div className="p-4 border-b border-slate-800 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-display font-bold text-slate-100">
                  Vista previa de exportación {selectedAsset ? `— ${selectedAsset.ticker}` : ''}
                </h2>
                <p className="text-[11px] text-slate-400">
                  {getIntervalLabel(interval)} · Fuente: {resolvedSourceLabel}
                </p>
              </div>
              <div className="text-right font-mono text-xs text-slate-300 tabular-nums">
                <span data-testid="download-row-count">{summaryStats.count}</span> registros filtrados
              </div>
            </div>

            {fetchError && (
              <p className="text-[11px] text-amber-300">{fetchError}</p>
            )}

            {/* Compact KPI strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1 border-t border-slate-800/70">
              <div>
                <div className="text-[11px] text-slate-400">Mínimo periodo</div>
                <div className="text-xs font-mono font-semibold text-slate-100 tabular-nums">
                  {summaryStats.minLow !== null && selectedAsset
                    ? formatAssetPrice(summaryStats.minLow, selectedAsset)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Máximo periodo</div>
                <div className="text-xs font-mono font-semibold text-slate-100 tabular-nums">
                  {summaryStats.maxHigh !== null && selectedAsset
                    ? formatAssetPrice(summaryStats.maxHigh, selectedAsset)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Último cierre</div>
                <div className="text-xs font-mono font-semibold text-slate-100 tabular-nums">
                  {summaryStats.latestClose !== null && selectedAsset
                    ? formatAssetPrice(summaryStats.latestClose, selectedAsset)
                    : '—'}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">Retorno periodo</div>
                <div
                  className={`text-xs font-mono font-semibold tabular-nums ${
                    summaryStats.periodReturnPct === null
                      ? 'text-slate-400'
                      : summaryStats.periodReturnPct >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  {summaryStats.periodReturnPct !== null
                    ? formatPercent(summaryStats.periodReturnPct)
                    : '—'}
                </div>
              </div>
            </div>

            {coverage.isTruncatedByRetention && !isDateRangeInvalid && (
              <div
                role="alert"
                data-testid="coverage-truncation-warning"
                className="rounded-md border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs text-amber-100"
              >
                <div className="flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1 min-w-0">
                    <p className="font-semibold text-amber-200">{coverage.warningTitle}</p>
                    <p className="text-[11px] text-amber-100/85 leading-relaxed">
                      {coverage.warningMessage}
                    </p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pl-6">
                  {coverage.recommendedIntervalForFullRange && (
                    <button
                      type="button"
                      onClick={() => setIntervalValue(coverage.recommendedIntervalForFullRange!)}
                      className="px-2.5 py-1 text-[11px] font-semibold bg-amber-500 hover:bg-amber-400 text-slate-950 rounded transition-colors cursor-pointer"
                    >
                      Cambiar a {getIntervalLabel(coverage.recommendedIntervalForFullRange)} (cubre todo el rango)
                    </button>
                  )}
                  {fullIntervalBars.length > 0 && (
                    <button
                      type="button"
                      onClick={handleAdjustToAvailableRange}
                      className="px-2.5 py-1 text-[11px] font-medium bg-[#0B101B] hover:bg-slate-800 border border-amber-500/40 text-amber-200 rounded transition-colors cursor-pointer"
                    >
                      Ajustar rango a {coverage.actualStartDate ?? coverage.minAllowedDate} →{' '}
                      {coverage.actualEndDate ?? endDate}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Preview Table / States */}
          {isLoadingBars && rows.length === 0 ? (
            <div className="p-10 flex flex-col items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-5 h-5 animate-spin text-blue-400" aria-hidden="true" />
              <span>Descargando velas para {selectedAsset?.ticker}...</span>
            </div>
          ) : isDateRangeInvalid ? (
            <div className="p-10 text-center text-xs text-rose-300">
              Ajusta el rango de fechas para visualizar los datos.
            </div>
          ) : rows.length === 0 ? (
            <div className="p-10 text-center space-y-3">
              <p className="text-xs text-slate-300">
                No hay velas disponibles entre <span className="font-mono">{startDate}</span> y{' '}
                <span className="font-mono">{endDate}</span> para la temporalidad{' '}
                <span className="font-semibold">{getIntervalLabel(interval)}</span>.
              </p>
              {fullIntervalBars.length > 0 && (
                <button
                  type="button"
                  onClick={handleAdjustToAvailableRange}
                  className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md transition-colors cursor-pointer"
                >
                  Ajustar al rango disponible ({fullIntervalBars[0].time.slice(0, 10)} →{' '}
                  {fullIntervalBars[fullIntervalBars.length - 1].time.slice(0, 10)})
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="max-h-[460px] overflow-auto">
                <table className="w-full text-left border-collapse">
                  <thead className="sticky top-0 bg-[#0B101B] border-b border-slate-800 text-[11px] text-slate-400">
                    <tr>
                      <th scope="col" className="py-2.5 px-3 font-medium whitespace-nowrap">
                        Fecha / Hora
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Apertura
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Máximo
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Mínimo
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Cierre
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Volumen
                      </th>
                      <th scope="col" className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        Var. %
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/60 text-xs font-mono tabular-nums">
                    {previewRows.map((row) => (
                      <tr
                        key={row.time}
                        className="hover:bg-slate-800/35 transition-colors"
                      >
                        <td className="py-2 px-3 text-slate-200 whitespace-nowrap">
                          {row.time}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-300 whitespace-nowrap">
                          {selectedAsset ? formatAssetPrice(row.open, selectedAsset) : row.open}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-300 whitespace-nowrap">
                          {selectedAsset ? formatAssetPrice(row.high, selectedAsset) : row.high}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-300 whitespace-nowrap">
                          {selectedAsset ? formatAssetPrice(row.low, selectedAsset) : row.low}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-slate-100 whitespace-nowrap">
                          {selectedAsset ? formatAssetPrice(row.close, selectedAsset) : row.close}
                        </td>
                        <td className="py-2 px-3 text-right text-slate-400 whitespace-nowrap">
                          {formatNumber(row.volume, 0)}
                        </td>
                        <td
                          className={`py-2 px-3 text-right whitespace-nowrap ${
                            row.changePct === null
                              ? 'text-slate-500'
                              : row.changePct >= 0
                              ? 'text-emerald-400'
                              : 'text-rose-400'
                          }`}
                        >
                          {row.changePct !== null ? formatPercent(row.changePct) : '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="px-4 py-2.5 border-t border-slate-800 bg-[#0B101B]/60 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
                <span>
                  {rows.length > 200 && !showAllPreviewRows
                    ? `Mostrando los últimos 200 de ${rows.length} registros (la descarga incluye todos).`
                    : `Mostrando ${rows.length} de ${rows.length} registros (${summaryStats.firstTime} → ${summaryStats.lastTime}).`}
                </span>
                {rows.length > 200 && (
                  <button
                    type="button"
                    onClick={() => setShowAllPreviewRows((v) => !v)}
                    className="text-blue-400 hover:text-blue-300 font-medium cursor-pointer"
                  >
                    {showAllPreviewRows ? 'Mostrar últimos 200' : `Ver todos (${rows.length})`}
                  </button>
                )}
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
