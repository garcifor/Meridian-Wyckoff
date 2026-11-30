import fs from 'fs';
import path from 'path';
import { fetchWithTimeout } from '../httpClient';
import { getYahooSession } from '../providers/yahoo';
import {
  CACHE_TTL_HOURS,
  FRED_OBSERVATIONS_URL,
  FRED_PUBLIC_CSV_URL,
  FRED_REVISION_LOOKBACK_DAYS,
  FRED_SERIES,
  getFredApiKey,
  getMacroCachePath,
  HISTORY_YEARS,
  REQUEST_TIMEOUT_MS,
  YAHOO_INCREMENTAL_LOOKBACK_DAYS,
  YAHOO_SERIES,
} from './config';
import type { DateValuePoint, SeriesFreshnessEntry } from './types';

interface MacroCacheFile {
  schemaVersion: number;
  series: Record<string, Record<string, number>>; // seriesId -> { 'YYYY-MM-DD': value }
  meta: Record<string, SeriesFreshnessEntry>;
}

function emptyCache(): MacroCacheFile {
  return { schemaVersion: 1, series: {}, meta: {} };
}

function readCache(cachePath: string): MacroCacheFile {
  try {
    if (!fs.existsSync(cachePath)) return emptyCache();
    const raw = fs.readFileSync(cachePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<MacroCacheFile>;
    return {
      schemaVersion: 1,
      series: parsed.series && typeof parsed.series === 'object' ? parsed.series : {},
      meta: parsed.meta && typeof parsed.meta === 'object' ? parsed.meta : {},
    };
  } catch {
    return emptyCache();
  }
}

function writeCacheAtomic(cachePath: string, data: MacroCacheFile): void {
  const dir = path.dirname(cachePath);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = `${cachePath}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data), 'utf-8');
  fs.renameSync(tmp, cachePath);
}

function defaultStartDate(): string {
  const ms = Date.now() - (365 * HISTORY_YEARS + 90) * 86400_000;
  return new Date(ms).toISOString().slice(0, 10);
}

function incrementalStartDate(
  metaEntry: SeriesFreshnessEntry | undefined,
  lookbackDays: number
): string {
  if (!metaEntry?.last_obs_date) return defaultStartDate();
  const ts = Date.parse(`${metaEntry.last_obs_date}T00:00:00Z`);
  if (!Number.isFinite(ts)) return defaultStartDate();
  return new Date(ts - lookbackDays * 86400_000).toISOString().slice(0, 10);
}

function isCacheFresh(meta: Record<string, SeriesFreshnessEntry>): boolean {
  const expected = [...Object.keys(FRED_SERIES), ...Object.keys(YAHOO_SERIES)];
  const ttlMs = CACHE_TTL_HOURS * 3600_000;
  const now = Date.now();
  for (const id of expected) {
    const entry = meta[id];
    if (!entry?.last_updated) return false;
    const updatedMs = Date.parse(entry.last_updated);
    if (!Number.isFinite(updatedMs) || now - updatedMs > ttlMs) return false;
  }
  return true;
}

async function fetchFredViaApi(
  seriesId: string,
  startDate: string,
  apiKey: string
): Promise<DateValuePoint[]> {
  const url = `${FRED_OBSERVATIONS_URL}?series_id=${encodeURIComponent(
    seriesId
  )}&api_key=${encodeURIComponent(apiKey)}&file_type=json&observation_start=${encodeURIComponent(
    startDate
  )}&sort_order=asc`;
  const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const payload = (await res.json()) as {
    error_message?: string;
    observations?: Array<{ date?: string; value?: string }>;
  };
  if (payload.error_message) {
    throw new Error(`FRED API (${seriesId}): ${payload.error_message}`);
  }
  const out: DateValuePoint[] = [];
  for (const obs of payload.observations || []) {
    if (!obs.date || !obs.value || obs.value === '.') continue;
    const num = Number(obs.value);
    if (Number.isFinite(num)) out.push({ date: obs.date.slice(0, 10), value: num });
  }
  return out;
}

async function fetchFredViaPublicCsv(
  seriesId: string,
  startDate: string
): Promise<DateValuePoint[]> {
  const url = `${FRED_PUBLIC_CSV_URL}?id=${encodeURIComponent(seriesId)}&cosd=${encodeURIComponent(
    startDate
  )}`;
  const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS, { Accept: 'text/csv,*/*' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const text = await res.text();
  const lines = text.trim().split(/\r?\n/);
  const out: DateValuePoint[] = [];
  for (let i = 1; i < lines.length; i++) {
    const parts = lines[i].split(',');
    if (parts.length < 2) continue;
    const date = parts[0].trim();
    const rawVal = parts[1].trim();
    if (!date || !rawVal || rawVal === '.') continue;
    const num = Number(rawVal);
    if (Number.isFinite(num)) out.push({ date: date.slice(0, 10), value: num });
  }
  return out;
}

async function fetchFredSeries(seriesId: string, startDate: string): Promise<DateValuePoint[]> {
  const apiKey = getFredApiKey();
  if (apiKey) {
    try {
      return await fetchFredViaApi(seriesId, startDate, apiKey);
    } catch {
      // Fallback to public FRED CSV if API key fails or rate-limits
      return await fetchFredViaPublicCsv(seriesId, startDate);
    }
  }
  return await fetchFredViaPublicCsv(seriesId, startDate);
}

async function fetchYahooDailySeries(
  ticker: string,
  startDate: string
): Promise<DateValuePoint[]> {
  const startSec = Math.floor(Date.parse(`${startDate}T00:00:00Z`) / 1000);
  const endSec = Math.floor(Date.now() / 1000) + 86400;
  const pathQ = `/v8/finance/chart/${encodeURIComponent(
    ticker
  )}?interval=1d&period1=${startSec}&period2=${endSec}&includePrePost=false`;

  const hosts = ['query2.finance.yahoo.com', 'query1.finance.yahoo.com'];
  let data: Record<string, unknown> | null = null;
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await getYahooSession(attempt > 0);
    const crumbPart = session?.crumb ? `&crumb=${encodeURIComponent(session.crumb)}` : '';
    const url = `https://${hosts[attempt % hosts.length]}${pathQ}${crumbPart}`;
    try {
      const headers: Record<string, string> = {
        Origin: 'https://finance.yahoo.com',
        Referer: 'https://finance.yahoo.com/',
      };
      if (session?.cookie) headers.Cookie = session.cookie;
      const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS, headers);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      data = (await res.json()) as Record<string, unknown>;
      break;
    } catch (err) {
      lastErr = err;
    }
  }

  if (!data) {
    throw new Error(
      `Yahoo Finance (${ticker}): ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`
    );
  }

  const chart = (data.chart as Record<string, unknown>) || {};
  const results = (chart.result as Array<Record<string, unknown>>) || [];
  if (!results.length) return [];

  const res0 = results[0];
  const timestamps = (res0.timestamp as number[]) || [];
  const indicators =
    (res0.indicators as {
      quote?: Array<{ close?: Array<number | null> }>;
      adjclose?: Array<{ adjclose?: Array<number | null> }>;
    }) || {};
  const closes = indicators.quote?.[0]?.close || indicators.adjclose?.[0]?.adjclose || [];

  const byDate = new Map<string, number>();
  for (let i = 0; i < timestamps.length; i++) {
    const c = closes[i];
    if (c === null || c === undefined || !Number.isFinite(c)) continue;
    const dateStr = new Date(timestamps[i] * 1000).toISOString().slice(0, 10);
    byDate.set(dateStr, Number(c));
  }

  let points = Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, value]) => ({ date, value }));

  // Protección de escala para ^TNX (si llegase en décimas de punto porcentual)
  if (ticker === '^TNX' && points.length > 0) {
    const sortedVals = points.map((p) => p.value).sort((a, b) => a - b);
    const median = sortedVals[Math.floor(sortedVals.length / 2)];
    if (median > 25.0) {
      points = points.map((p) => ({ date: p.date, value: p.value / 10.0 }));
    }
  }

  return points;
}

function mergeIntoCache(
  cache: MacroCacheFile,
  seriesId: string,
  source: string,
  points: DateValuePoint[]
) {
  if (!points.length) return;
  const bucket = cache.series[seriesId] ?? {};
  for (const pt of points) {
    bucket[pt.date] = pt.value;
  }
  cache.series[seriesId] = bucket;
  const allDates = Object.keys(bucket).sort();
  cache.meta[seriesId] = {
    source,
    last_updated: new Date().toISOString(),
    last_obs_date: allDates[allDates.length - 1] ?? null,
  };
}

let inFlightPromise: Promise<{
  rawSeries: Record<string, DateValuePoint[]>;
  cacheHit: boolean;
  lastUpdated: string;
  cachePath: string;
  warnings: string[];
  freshness: Record<string, SeriesFreshnessEntry>;
}> | null = null;

export async function fetchAllMacroSeries(forceRefresh = false) {
  if (inFlightPromise && !forceRefresh) return inFlightPromise;

  const task = (async () => {
    const cachePath = getMacroCachePath();
    const cache = readCache(cachePath);
    const warnings: string[] = [];
    const cacheHit = !forceRefresh && isCacheFresh(cache.meta);

    if (!cacheHit) {
      const fredJobs = Object.keys(FRED_SERIES).map(async (seriesId) => {
        const startDate = incrementalStartDate(cache.meta[seriesId], FRED_REVISION_LOOKBACK_DAYS);
        try {
          const pts = await fetchFredSeries(seriesId, startDate);
          if (pts.length) {
            mergeIntoCache(cache, seriesId, 'FRED', pts);
          } else {
            warnings.push(`FRED ${seriesId} no devolvió observaciones nuevas.`);
          }
        } catch (err) {
          warnings.push(
            `Error actualizando FRED ${seriesId}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      });

      const yahooJobs = Object.keys(YAHOO_SERIES).map(async (ticker) => {
        const startDate = incrementalStartDate(cache.meta[ticker], YAHOO_INCREMENTAL_LOOKBACK_DAYS);
        try {
          const pts = await fetchYahooDailySeries(ticker, startDate);
          if (pts.length) {
            mergeIntoCache(cache, ticker, 'Yahoo Finance', pts);
          } else {
            warnings.push(`Yahoo Finance ${ticker} no devolvió datos nuevos.`);
          }
        } catch (err) {
          warnings.push(
            `Error actualizando Yahoo ${ticker}: ${err instanceof Error ? err.message : String(err)}`
          );
        }
      });

      await Promise.all([...fredJobs, ...yahooJobs]);

      try {
        writeCacheAtomic(cachePath, cache);
      } catch (err) {
        console.warn('[MacroCava] No se pudo guardar caché JSON:', err);
      }
    }

    const rawSeries: Record<string, DateValuePoint[]> = {};
    for (const id of [...Object.keys(FRED_SERIES), ...Object.keys(YAHOO_SERIES)]) {
      const map = cache.series[id] || {};
      rawSeries[id] = Object.entries(map)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([date, value]) => ({ date, value }));
    }

    const latestUpdate =
      Object.values(cache.meta)
        .map((m) => m.last_updated)
        .filter(Boolean)
        .sort()
        .pop() || new Date().toISOString();

    return {
      rawSeries,
      cacheHit,
      lastUpdated: latestUpdate,
      cachePath,
      warnings,
      freshness: cache.meta,
    };
  })();

  if (!forceRefresh) {
    inFlightPromise = task;
    try {
      return await task;
    } finally {
      inFlightPromise = null;
    }
  }
  return await task;
}
