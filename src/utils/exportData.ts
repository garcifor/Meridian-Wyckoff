import * as XLSX from 'xlsx';
import type { AssetProfile, CandleInterval, OHLCVBar } from '../types/market';
import {
  aggregateBarsByMinutes,
  aggregateDailyBars,
  CANDLE_INTERVAL_OPTIONS,
  isSecondLevelInterval,
  isSubDailyInterval,
  reconcileBarsWithLivePrice,
} from './realtimeSeries';

export type ExportFileFormat = 'csv' | 'excel' | 'txt';
export type CsvDelimiter = ',' | ';';
export type DateRangePreset = '1S' | '1M' | '3M' | '6M' | '1A' | '2A' | '5A' | 'Todo';

export interface ExportRow {
  time: string;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  changePct: number | null;
}

export interface ExportSummaryStats {
  count: number;
  firstTime: string | null;
  lastTime: string | null;
  minLow: number | null;
  maxHigh: number | null;
  latestClose: number | null;
  periodReturnPct: number | null;
  totalVolume: number;
}

export interface DownloadPayload {
  filename: string;
  mimeType: string;
  data: string | Uint8Array;
  rowCount: number;
}

export interface ExportCoverageAssessment {
  maxRetentionDays: number | null;
  minAllowedDate: string | null;
  requestedStartDate: string;
  requestedEndDate: string;
  actualStartDate: string | null;
  actualEndDate: string | null;
  isTruncatedByRetention: boolean;
  recommendedIntervalForFullRange: CandleInterval | null;
  warningTitle: string | null;
  warningMessage: string | null;
}

export const DOWNLOAD_INTERVAL_OPTIONS = CANDLE_INTERVAL_OPTIONS.filter(
  (opt) => !isSecondLevelInterval(opt.value)
);

export function getIntervalMaxRetentionDays(interval: CandleInterval): number | null {
  if (interval === '1m' || interval === '2m') return 7;
  if (['5m', '10m', '15m', '30m'].includes(interval)) return 60;
  if (['1h', '2h', '4h'].includes(interval)) return 730;
  return null;
}

export function computeEarliestDateForRetention(
  interval: CandleInterval,
  referenceTodayIso?: string
): string | null {
  const maxDays = getIntervalMaxRetentionDays(interval);
  if (maxDays === null) return null;
  const safeRef =
    referenceTodayIso && /^\d{4}-\d{2}-\d{2}$/.test(referenceTodayIso)
      ? referenceTodayIso
      : new Date().toISOString().slice(0, 10);
  const dt = new Date(`${safeRef}T12:00:00Z`);
  if (!Number.isFinite(dt.getTime())) return null;
  dt.setUTCDate(dt.getUTCDate() - maxDays);
  return dt.toISOString().slice(0, 10);
}

export function getIntervalRetentionHint(interval: CandleInterval): string | null {
  if (interval === '1m' || interval === '2m') {
    return 'Las velas de 1–2 minutos cubren hasta los últimos 7 días de mercado.';
  }
  if (['5m', '10m', '15m', '30m'].includes(interval)) {
    return 'Las velas de 5–30 minutos cubren hasta los últimos 60 días de mercado.';
  }
  if (['1h', '2h', '4h'].includes(interval)) {
    return 'Las velas horarias (1h–4h) cubren hasta los últimos 2 años (730 días) de mercado.';
  }
  return null;
}

export function getIntervalLabel(interval: CandleInterval): string {
  return CANDLE_INTERVAL_OPTIONS.find((o) => o.value === interval)?.fullLabel ?? interval;
}

function diffDaysBetweenIso(startIso: string, endIso: string): number {
  const s = Date.parse(`${startIso}T00:00:00Z`);
  const e = Date.parse(`${endIso}T00:00:00Z`);
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 0;
  return Math.round((e - s) / 86_400_000);
}

export function assessExportCoverage(params: {
  interval: CandleInterval;
  requestedStartDate: string;
  requestedEndDate: string;
  rows: ExportRow[];
  referenceTodayIso?: string;
}): ExportCoverageAssessment {
  const { interval, requestedStartDate, requestedEndDate, rows, referenceTodayIso } = params;
  const maxRetentionDays = getIntervalMaxRetentionDays(interval);
  const minAllowedDate = computeEarliestDateForRetention(interval, referenceTodayIso);
  const actualStartDate = rows.length > 0 ? rows[0].time.slice(0, 10) : null;
  const actualEndDate = rows.length > 0 ? rows[rows.length - 1].time.slice(0, 10) : null;

  const isStartBeforeRetention =
    Boolean(minAllowedDate && requestedStartDate) &&
    diffDaysBetweenIso(requestedStartDate, minAllowedDate!) > 1;
  const isActualNoticeablyLater =
    Boolean(maxRetentionDays !== null && actualStartDate && requestedStartDate) &&
    diffDaysBetweenIso(requestedStartDate, actualStartDate!) > 7;

  const isTruncatedByRetention =
    maxRetentionDays !== null && (isStartBeforeRetention || isActualNoticeablyLater);

  let recommendedIntervalForFullRange: CandleInterval | null = null;
  if (isTruncatedByRetention) {
    const requestedSpanDays = diffDaysBetweenIso(requestedStartDate, requestedEndDate);
    if (requestedSpanDays <= 60 && ['1m', '2m'].includes(interval)) {
      recommendedIntervalForFullRange = '5m';
    } else if (requestedSpanDays <= 730 && ['1m', '2m', '5m', '10m', '15m', '30m'].includes(interval)) {
      recommendedIntervalForFullRange = '1h';
    } else {
      recommendedIntervalForFullRange = '1d';
    }
  }

  let warningTitle: string | null = null;
  let warningMessage: string | null = null;
  if (isTruncatedByRetention && maxRetentionDays !== null) {
    const label = getIntervalLabel(interval);
    const retentionText =
      maxRetentionDays === 7
        ? '7 días'
        : maxRetentionDays === 60
        ? '60 días (~2 meses)'
        : '730 días (~2 años)';
    const effectiveFrom = actualStartDate ?? minAllowedDate ?? requestedStartDate;
    const effectiveTo = actualEndDate ?? requestedEndDate;

    warningTitle = `Cobertura parcial: las velas de ${label} solo llegan hasta los últimos ${retentionText}`;
    warningMessage =
      rows.length > 0
        ? `Has solicitado datos desde ${requestedStartDate} hasta ${requestedEndDate}, pero Yahoo Finance no almacena histórico intradía de ${label} anterior a ${retentionText}. La exportación actual contiene ${rows.length} registros del ${effectiveFrom} al ${effectiveTo}.`
        : `Has solicitado datos del ${requestedStartDate} al ${requestedEndDate}, pero las velas de ${label} solo existen para los últimos ${retentionText} (desde ${minAllowedDate}).`;
  }

  return {
    maxRetentionDays,
    minAllowedDate,
    requestedStartDate,
    requestedEndDate,
    actualStartDate,
    actualEndDate,
    isTruncatedByRetention,
    recommendedIntervalForFullRange,
    warningTitle,
    warningMessage,
  };
}

export function computeDatePresetRange(
  preset: DateRangePreset,
  anchorEndDate: string,
  earliestDate?: string
): { startDate: string; endDate: string } {
  const safeEnd =
    anchorEndDate && /^\d{4}-\d{2}-\d{2}$/.test(anchorEndDate)
      ? anchorEndDate
      : new Date().toISOString().slice(0, 10);

  if (preset === 'Todo') {
    const start =
      earliestDate && /^\d{4}-\d{2}-\d{2}$/.test(earliestDate)
        ? earliestDate
        : '2000-01-01';
    return {
      startDate: start <= safeEnd ? start : safeEnd,
      endDate: safeEnd,
    };
  }

  const endObj = new Date(`${safeEnd}T12:00:00Z`);
  if (!Number.isFinite(endObj.getTime())) {
    return { startDate: safeEnd, endDate: safeEnd };
  }

  const startObj = new Date(endObj.getTime());
  if (preset === '1S') startObj.setUTCDate(startObj.getUTCDate() - 7);
  else if (preset === '1M') startObj.setUTCMonth(startObj.getUTCMonth() - 1);
  else if (preset === '3M') startObj.setUTCMonth(startObj.getUTCMonth() - 3);
  else if (preset === '6M') startObj.setUTCMonth(startObj.getUTCMonth() - 6);
  else if (preset === '1A') startObj.setUTCFullYear(startObj.getUTCFullYear() - 1);
  else if (preset === '2A') startObj.setUTCFullYear(startObj.getUTCFullYear() - 2);
  else if (preset === '5A') startObj.setUTCFullYear(startObj.getUTCFullYear() - 5);

  const startDate = startObj.toISOString().slice(0, 10);
  return {
    startDate: startDate <= safeEnd ? startDate : safeEnd,
    endDate: safeEnd,
  };
}

export function filterBarsByDateRange(
  bars: OHLCVBar[],
  startDate: string,
  endDate: string
): OHLCVBar[] {
  if (!bars || bars.length === 0) return [];
  const hasStart = /^\d{4}-\d{2}-\d{2}$/.test(startDate);
  const hasEnd = /^\d{4}-\d{2}-\d{2}$/.test(endDate);
  if (hasStart && hasEnd && startDate > endDate) {
    return [];
  }

  return bars.filter((bar) => {
    const rawTime = bar.time.trim();
    // Monthly / quarterly bucket formatted as YYYY-MM
    if (/^\d{4}-\d{2}$/.test(rawTime)) {
      if (hasStart && rawTime < startDate.slice(0, 7)) return false;
      if (hasEnd && rawTime > endDate.slice(0, 7)) return false;
      return true;
    }
    // Annual bucket formatted as YYYY
    if (/^\d{4}$/.test(rawTime)) {
      if (hasStart && rawTime < startDate.slice(0, 4)) return false;
      if (hasEnd && rawTime > endDate.slice(0, 4)) return false;
      return true;
    }
    const barDay = rawTime.slice(0, 10);
    if (hasStart && barDay < startDate) return false;
    if (hasEnd && barDay > endDate) return false;
    return true;
  });
}

export function resolveExportBarsFromAsset(params: {
  asset: Pick<
    AssetProfile,
    'price' | 'dayHigh' | 'dayLow' | 'history' | 'intradayHistory'
  >;
  interval: CandleInterval;
  fetchedBars?: OHLCVBar[] | null;
}): OHLCVBar[] {
  const { asset, interval, fetchedBars } = params;
  const isDailyOrHigher = !isSubDailyInterval(interval);

  let raw: OHLCVBar[] = [];
  if (fetchedBars && fetchedBars.length > 0) {
    raw = fetchedBars;
  } else if (['1wk', '1mo', '3mo', '1y'].includes(interval)) {
    raw = aggregateDailyBars(
      asset.history,
      interval as '1wk' | '1mo' | '3mo' | '1y'
    );
  } else if (isSubDailyInterval(interval)) {
    const intra = asset.intradayHistory ?? [];
    if (interval === '10m') raw = aggregateBarsByMinutes(intra, 10);
    else if (interval === '15m') raw = aggregateBarsByMinutes(intra, 15);
    else if (interval === '30m') raw = aggregateBarsByMinutes(intra, 30);
    else if (interval === '1h') raw = aggregateBarsByMinutes(intra, 60);
    else if (interval === '2h') raw = aggregateBarsByMinutes(intra, 120);
    else if (interval === '4h') raw = aggregateBarsByMinutes(intra, 240);
    else raw = intra;
  } else {
    raw = asset.history;
  }

  return reconcileBarsWithLivePrice(raw, asset.price, {
    isDailyOrHigher,
    dayHigh: asset.dayHigh,
    dayLow: asset.dayLow,
  });
}

export function buildExportRows(bars: OHLCVBar[]): ExportRow[] {
  return bars.map((bar, index) => {
    const prevClose = index > 0 ? bars[index - 1].close : null;
    const changePct =
      prevClose !== null && prevClose > 0
        ? Number((((bar.close - prevClose) / prevClose) * 100).toFixed(2))
        : null;
    return {
      time: bar.time,
      open: bar.open,
      high: bar.high,
      low: bar.low,
      close: bar.close,
      volume: bar.volume,
      changePct,
    };
  });
}

export function computeExportSummaryStats(rows: ExportRow[]): ExportSummaryStats {
  if (!rows || rows.length === 0) {
    return {
      count: 0,
      firstTime: null,
      lastTime: null,
      minLow: null,
      maxHigh: null,
      latestClose: null,
      periodReturnPct: null,
      totalVolume: 0,
    };
  }

  const first = rows[0];
  const last = rows[rows.length - 1];
  const minLow = Math.min(...rows.map((r) => r.low));
  const maxHigh = Math.max(...rows.map((r) => r.high));
  const totalVolume = rows.reduce((acc, r) => acc + (r.volume || 0), 0);
  const periodReturnPct =
    first.close > 0
      ? Number((((last.close - first.close) / first.close) * 100).toFixed(2))
      : null;

  return {
    count: rows.length,
    firstTime: first.time,
    lastTime: last.time,
    minLow,
    maxHigh,
    latestClose: last.close,
    periodReturnPct,
    totalVolume,
  };
}

export function buildExportFilename(params: {
  ticker: string;
  interval: CandleInterval;
  startDate: string;
  endDate: string;
  format: ExportFileFormat;
}): string {
  const safeTicker =
    params.ticker
      .trim()
      .toUpperCase()
      .replace(/^\^/, '')
      .replace(/[^A-Z0-9._-]+/g, '_') || 'ACTIVO';
  const ext =
    params.format === 'excel' ? 'xlsx' : params.format === 'txt' ? 'txt' : 'csv';
  return `${safeTicker}_${params.interval}_${params.startDate}_${params.endDate}.${ext}`;
}

function escapeCsvCell(value: string | number, delimiter: CsvDelimiter): string {
  const str = String(value);
  if (str.includes(delimiter) || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function generateCsvContent(params: {
  asset: Pick<AssetProfile, 'ticker' | 'name' | 'isin' | 'exchange' | 'currency'>;
  rows: ExportRow[];
  delimiter?: CsvDelimiter;
  includeBom?: boolean;
}): string {
  const { asset, rows, delimiter = ',', includeBom = true } = params;
  const headers = [
    'Ticker',
    'ISIN',
    'Divisa',
    'Fecha_Hora',
    'Apertura',
    'Maximo',
    'Minimo',
    'Cierre',
    'Volumen',
    'Variacion_Pct',
  ];

  const lines: string[] = [headers.map((h) => escapeCsvCell(h, delimiter)).join(delimiter)];
  for (const row of rows) {
    lines.push(
      [
        asset.ticker,
        asset.isin || '',
        asset.currency,
        row.time,
        row.open,
        row.high,
        row.low,
        row.close,
        row.volume,
        row.changePct !== null ? row.changePct : '',
      ]
        .map((cell) => escapeCsvCell(cell, delimiter))
        .join(delimiter)
    );
  }

  const body = lines.join('\r\n');
  return includeBom ? `\uFEFF${body}` : body;
}

export function generateTextContent(params: {
  asset: Pick<AssetProfile, 'ticker' | 'name' | 'isin' | 'exchange' | 'currency'>;
  rows: ExportRow[];
  interval: CandleInterval;
  startDate: string;
  endDate: string;
  sourceLabel: string;
  coverage?: ExportCoverageAssessment;
}): string {
  const { asset, rows, interval, startDate, endDate, sourceLabel, coverage } = params;
  const actualSpan =
    rows.length > 0
      ? `${rows[0].time} a ${rows[rows.length - 1].time}`
      : 'Sin registros';
  const metaLines = [
    `# Meridian — Exportación de Serie Histórica`,
    `# Activo: ${asset.name} (${asset.ticker})`,
    `# ISIN: ${asset.isin || 'No disponible'} | Mercado: ${asset.exchange} | Divisa: ${asset.currency}`,
    `# Temporalidad: ${getIntervalLabel(interval)} (${interval})`,
    `# Rango solicitado: ${startDate} a ${endDate} | Registros: ${rows.length}`,
    `# Cobertura real exportada: ${actualSpan}`,
    ...(coverage?.isTruncatedByRetention && coverage.warningTitle
      ? [`# Aviso de cobertura: ${coverage.warningTitle}`]
      : []),
    `# Fuente: ${sourceLabel}`,
    `# Exportado: ${new Date().toISOString()}`,
  ];

  const colHeader = [
    'Fecha_Hora',
    'Apertura',
    'Maximo',
    'Minimo',
    'Cierre',
    'Volumen',
    'Variacion_Pct',
  ].join('\t');

  const dataLines = rows.map((row) =>
    [
      row.time,
      row.open,
      row.high,
      row.low,
      row.close,
      row.volume,
      row.changePct !== null ? row.changePct : '',
    ].join('\t')
  );

  return [...metaLines, colHeader, ...dataLines].join('\r\n');
}

export function generateExcelBuffer(params: {
  asset: Pick<AssetProfile, 'ticker' | 'name' | 'isin' | 'exchange' | 'currency'>;
  rows: ExportRow[];
  interval: CandleInterval;
  startDate: string;
  endDate: string;
  sourceLabel: string;
  coverage?: ExportCoverageAssessment;
}): Uint8Array {
  const { asset, rows, interval, startDate, endDate, sourceLabel, coverage } = params;
  const stats = computeExportSummaryStats(rows);
  const wb = XLSX.utils.book_new();

  const dataAoA: Array<Array<string | number | null>> = [
    [
      'Fecha / Hora',
      'Apertura',
      'Máximo',
      'Mínimo',
      'Cierre',
      'Volumen',
      'Variación (%)',
    ],
    ...rows.map((r) => [
      r.time,
      r.open,
      r.high,
      r.low,
      r.close,
      r.volume,
      r.changePct,
    ]),
  ];

  const dataSheet = XLSX.utils.aoa_to_sheet(dataAoA);
  dataSheet['!cols'] = [
    { wch: 18 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 13 },
    { wch: 15 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(wb, dataSheet, 'Datos');

  const summaryAoA: Array<Array<string | number | null>> = [
    ['Campo', 'Valor'],
    ['Activo', asset.name],
    ['Ticker', asset.ticker],
    ['ISIN', asset.isin || 'No disponible'],
    ['Mercado / Bolsa', asset.exchange],
    ['Divisa', asset.currency],
    ['Temporalidad', `${getIntervalLabel(interval)} (${interval})`],
    ['Fecha inicial solicitada', startDate],
    ['Fecha final solicitada', endDate],
    [
      'Cobertura real exportada',
      stats.firstTime && stats.lastTime ? `${stats.firstTime} → ${stats.lastTime}` : '—',
    ],
    ...(coverage?.isTruncatedByRetention && coverage.warningTitle
      ? [['Nota de cobertura', coverage.warningTitle]]
      : []),
    ['Registros exportados', stats.count],
    ['Primera barra', stats.firstTime ?? '—'],
    ['Última barra', stats.lastTime ?? '—'],
    ['Mínimo del periodo', stats.minLow],
    ['Máximo del periodo', stats.maxHigh],
    ['Último cierre', stats.latestClose],
    ['Rentabilidad del periodo (%)', stats.periodReturnPct],
    ['Volumen acumulado', stats.totalVolume],
    ['Fuente', sourceLabel],
    ['Fecha de exportación (UTC)', new Date().toISOString()],
  ];

  const summarySheet = XLSX.utils.aoa_to_sheet(summaryAoA);
  summarySheet['!cols'] = [{ wch: 28 }, { wch: 52 }];
  XLSX.utils.book_append_sheet(wb, summarySheet, 'Resumen');

  const buffer = XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
  return new Uint8Array(buffer);
}

export function buildDownloadPayload(params: {
  asset: Pick<AssetProfile, 'ticker' | 'name' | 'isin' | 'exchange' | 'currency'>;
  rows: ExportRow[];
  interval: CandleInterval;
  startDate: string;
  endDate: string;
  format: ExportFileFormat;
  csvDelimiter?: CsvDelimiter;
  sourceLabel?: string;
  coverage?: ExportCoverageAssessment;
}): DownloadPayload {
  const {
    asset,
    rows,
    interval,
    startDate,
    endDate,
    format,
    csvDelimiter = ',',
    sourceLabel = 'Meridian / Yahoo Finance',
    coverage,
  } = params;

  const filenameStart =
    coverage?.isTruncatedByRetention && coverage.actualStartDate
      ? coverage.actualStartDate
      : startDate;
  const filenameEnd =
    coverage?.isTruncatedByRetention && coverage.actualEndDate
      ? coverage.actualEndDate
      : endDate;

  const filename = buildExportFilename({
    ticker: asset.ticker,
    interval,
    startDate: filenameStart,
    endDate: filenameEnd,
    format,
  });

  if (format === 'excel') {
    return {
      filename,
      mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      data: generateExcelBuffer({
        asset,
        rows,
        interval,
        startDate,
        endDate,
        sourceLabel,
        coverage,
      }),
      rowCount: rows.length,
    };
  }

  if (format === 'txt') {
    return {
      filename,
      mimeType: 'text/plain;charset=utf-8',
      data: generateTextContent({
        asset,
        rows,
        interval,
        startDate,
        endDate,
        sourceLabel,
        coverage,
      }),
      rowCount: rows.length,
    };
  }

  return {
    filename,
    mimeType: 'text/csv;charset=utf-8',
    data: generateCsvContent({
      asset,
      rows,
      delimiter: csvDelimiter,
      includeBom: true,
    }),
    rowCount: rows.length,
  };
}
