import { generateDeterministicHistory } from '../../src/data/globalAssetsCatalog';
import type { MarketQuoteSummary } from '../../src/shared/contracts/marketApi';
import type { AssetProfile, OHLCVBar } from '../../src/types/market';
import type { AssetDiscoverCandidate } from '../../src/utils/brokerCatalog';
import { computeBondCurrentYieldPct } from '../../src/utils/formatters';
import {
  reanchorHistoryToLivePrice,
  reconcileDailyHistoryWithLive,
} from '../../src/utils/realtimeSeries';
import { fetchWithTimeout } from '../httpClient';
import { inferBondIssuerGeo } from '../metadata';

export interface OnvistaBondMeta {
  entityValue: string;
  isin: string;
  name: string;
  exchange: string;
  currency: string;
  idNotation?: string;
  country: string;
  region: AssetProfile['region'];
  sector: string;
  quoteUnit?: 'PCT' | 'CURRENCY';
  currentYieldPct?: number | null;
  yieldToMaturityPct?: number | null;
  couponPct?: number | null;
  maturityDate?: string;
}

export interface OnvistaSearchItemRaw {
  entityType?: string;
  entityValue?: string;
  isin?: string;
  name?: string;
  tinyName?: string;
  symbol?: string;
}

export interface OnvistaSnapshotRaw {
  instrument?: {
    entityValue?: string;
    isin?: string;
    name?: string;
    tinyName?: string;
  };
  quote?: {
    last?: number;
    previousLast?: number;
    performance?: number;
    performancePct?: number;
    high?: number;
    low?: number;
    highPrice1Year?: number;
    lowPrice1Year?: number;
    bid?: number;
    ask?: number;
    isoCurrency?: string;
    unitType?: string;
    displayUnit?: string;
    volumeDay?: number;
    market?: {
      name?: string;
      nameExchange?: string;
      idNotation?: number | string;
    };
  };
  bondsDetails?: {
    coupon?: number;
    nominal?: number;
    nameTypeBond?: string;
  };
  bondsBaseData?: {
    datetimeMaturity?: string;
  };
  bondsFigures?: {
    currentYield?: number;
    yieldToMaturity?: number;
  };
}

export const onvistaBondMetaCache = new Map<string, OnvistaBondMeta>();

export async function fetchOnvistaBondSearch(
  term: string,
  maxBonds = 6
): Promise<OnvistaSearchItemRaw[]> {
  try {
    const url = `https://api.onvista.de/api/v1/main/search?searchValue=${encodeURIComponent(
      term
    )}&perPage=25`;
    const resp = await fetchWithTimeout(url, 3200);
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      instrumentList?: { list?: OnvistaSearchItemRaw[] };
    };
    const bonds = (json.instrumentList?.list || []).filter(
      (item) => item.entityType === 'BOND' && item.entityValue && item.isin
    );
    return bonds.slice(0, maxBonds);
  } catch {
    return [];
  }
}

export async function fetchOnvistaBondSnapshot(
  entityValue: string
): Promise<OnvistaSnapshotRaw | null> {
  try {
    const url = `https://api.onvista.de/api/v1/bonds/${encodeURIComponent(entityValue)}/snapshot`;
    const resp = await fetchWithTimeout(url, 3200);
    if (!resp.ok) return null;
    return (await resp.json()) as OnvistaSnapshotRaw;
  } catch {
    return null;
  }
}

export async function fetchOnvistaBondEodBars(
  entityValue: string,
  idNotation: string,
  range = 'Y5'
): Promise<OHLCVBar[]> {
  try {
    const normalized = String(range || 'Y5').toUpperCase();
    const isTenYear = normalized === 'Y10' || normalized === '10Y' || normalized === 'MAX';
    const onvistaRange = isTenYear ? 'Y10' : 'Y5';
    const lookbackYears = isTenYear ? 10 : 5;
    const startDateObj = new Date();
    startDateObj.setUTCFullYear(startDateObj.getUTCFullYear() - lookbackYears);
    const startDate = startDateObj.toISOString().slice(0, 10);

    const url = `https://api.onvista.de/api/v1/instruments/BOND/${encodeURIComponent(
      entityValue
    )}/eod_history?idNotation=${encodeURIComponent(idNotation)}&startDate=${encodeURIComponent(
      startDate
    )}&range=${encodeURIComponent(onvistaRange)}`;
    const resp = await fetchWithTimeout(url, 4200);
    if (!resp.ok) return [];
    const json = (await resp.json()) as {
      datetimeLast?: number[];
      first?: number[];
      high?: number[];
      low?: number[];
      last?: number[];
      volume?: number[];
    };
    const tsArr = json.datetimeLast || [];
    const byDate = new Map<string, OHLCVBar>();
    for (let i = 0; i < tsArr.length; i++) {
      const close = json.last?.[i];
      if (typeof close !== 'number' || !Number.isFinite(close) || close <= 0) continue;
      const open = json.first?.[i] ?? close;
      const high = json.high?.[i] ?? Math.max(open, close);
      const low = json.low?.[i] ?? Math.min(open, close);
      const volume = json.volume?.[i] ?? 0;
      const time = new Date(tsArr[i] * 1000).toISOString().slice(0, 10);
      byDate.set(time, {
        time,
        open: Number(open.toFixed(3)),
        high: Number(Math.max(high, open, close).toFixed(3)),
        low: Number(Math.min(low, open, close).toFixed(3)),
        close: Number(close.toFixed(3)),
        volume: typeof volume === 'number' && Number.isFinite(volume) ? volume : 0,
      });
    }
    return Array.from(byDate.values()).sort((a, b) => a.time.localeCompare(b.time));
  } catch {
    return [];
  }
}

export async function fetchOnvistaBondsForTerms(
  terms: string[],
  providerHint: string,
  fetchedAt: string
): Promise<AssetDiscoverCandidate[]> {
  if (terms.length === 0) return [];
  const searchBatches = await Promise.all(terms.map((t) => fetchOnvistaBondSearch(t, 5)));
  const uniqueByIsin = new Map<string, OnvistaSearchItemRaw>();
  for (const list of searchBatches) {
    for (const item of list) {
      const isin = (item.isin || '').trim().toUpperCase();
      if (!isin || uniqueByIsin.has(isin)) continue;
      uniqueByIsin.set(isin, item);
    }
  }
  const items = Array.from(uniqueByIsin.values()).slice(0, 85);
  const candidates: AssetDiscoverCandidate[] = [];

  const batchSize = 14;
  for (let i = 0; i < items.length; i += batchSize) {
    const slice = items.slice(i, i + batchSize);
    const snaps = await Promise.all(
      slice.map(async (item) => {
        const snap = await fetchOnvistaBondSnapshot(item.entityValue!);
        return { item, snap };
      })
    );
    for (const { item, snap } of snaps) {
      const isin = (snap?.instrument?.isin || item.isin || '').toUpperCase();
      const entityValue = String(snap?.instrument?.entityValue || item.entityValue || '');
      const rawName = snap?.instrument?.name || item.name || item.tinyName || isin;
      const q = snap?.quote;
      const price = q?.last ?? q?.bid ?? q?.ask ?? q?.previousLast ?? null;
      if (!isin || !entityValue || !price || !Number.isFinite(price) || price <= 0) continue;

      const geo = inferBondIssuerGeo(rawName, isin);
      const currency = (q?.isoCurrency || geo.currency || 'EUR').toUpperCase();
      const exchange = q?.market?.name || q?.market?.nameExchange || 'Gettex / Fráncfort';
      const idNotation = q?.market?.idNotation ? String(q.market.idNotation) : undefined;
      const prevClose = q?.previousLast && q.previousLast > 0 ? q.previousLast : price;
      const change =
        typeof q?.performance === 'number' && Number.isFinite(q.performance)
          ? Number(q.performance.toFixed(3))
          : Number((price - prevClose).toFixed(3));
      const changePercent =
        typeof q?.performancePct === 'number' && Number.isFinite(q.performancePct)
          ? Number(q.performancePct.toFixed(2))
          : prevClose > 0
          ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
          : 0;

      const quoteUnit: 'PCT' | 'CURRENCY' =
        q?.unitType === 'CURRENCY' || q?.displayUnit === 'CURRENCY' ? 'CURRENCY' : 'PCT';
      const couponPct =
        typeof snap?.bondsDetails?.coupon === 'number' && Number.isFinite(snap.bondsDetails.coupon)
          ? Number(snap.bondsDetails.coupon.toFixed(2))
          : null;
      const rawCurrentYield = snap?.bondsFigures?.currentYield;
      const currentYieldPct =
        typeof rawCurrentYield === 'number' &&
        Number.isFinite(rawCurrentYield) &&
        rawCurrentYield >= 0
          ? Number(rawCurrentYield.toFixed(2))
          : quoteUnit === 'PCT'
          ? computeBondCurrentYieldPct(couponPct, price)
          : null;
      const rawYtm = snap?.bondsFigures?.yieldToMaturity;
      const yieldToMaturityPct =
        typeof rawYtm === 'number' && Number.isFinite(rawYtm)
          ? Number(rawYtm.toFixed(2))
          : null;
      const maturityDate =
        typeof snap?.bondsBaseData?.datetimeMaturity === 'string' &&
        snap.bondsBaseData.datetimeMaturity.length >= 10
          ? snap.bondsBaseData.datetimeMaturity.slice(0, 10)
          : undefined;

      onvistaBondMetaCache.set(isin, {
        entityValue,
        isin,
        name: rawName,
        exchange,
        currency,
        idNotation,
        country: geo.country,
        region: geo.region,
        sector: geo.sector,
        quoteUnit,
        currentYieldPct,
        yieldToMaturityPct,
        couponPct,
        maturityDate,
      });

      candidates.push({
        ticker: isin,
        isin,
        name: rawName,
        exchange,
        country: geo.country,
        region: geo.region,
        currency,
        sector: geo.sector,
        assetClass: 'Bono',
        providerHint,
        quoteUnit,
        currentYieldPct,
        yieldToMaturityPct,
        couponPct,
        maturityDate,
        price: Number(price.toFixed(3)),
        previousClose: Number(prevClose.toFixed(3)),
        change,
        changePercent,
        dayHigh: q?.high && q.high > 0 ? Number(q.high.toFixed(3)) : Number(price.toFixed(3)),
        dayLow: q?.low && q.low > 0 ? Number(q.low.toFixed(3)) : Number(price.toFixed(3)),
        week52High:
          q?.highPrice1Year && q.highPrice1Year > 0
            ? Number(q.highPrice1Year.toFixed(3))
            : Number(price.toFixed(3)),
        week52Low:
          q?.lowPrice1Year && q.lowPrice1Year > 0
            ? Number(q.lowPrice1Year.toFixed(3))
            : Number(price.toFixed(3)),
        volume: q?.volumeDay ?? 0,
        source: 'live',
        fetchedAt,
        onvistaId: entityValue,
        idNotation,
      });
    }
  }

  return candidates;
}

export async function resolveOnvistaBondLiveData(
  tickerOrIsin: string,
  historyRange = 'Y5'
): Promise<{
  summary: MarketQuoteSummary;
  history: OHLCVBar[];
  meta: { name: string; exchange: string; currency: string };
} | null> {
  const upper = tickerOrIsin.trim().toUpperCase();
  if (!/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(upper)) return null;

  let cachedMeta = onvistaBondMetaCache.get(upper);
  if (!cachedMeta) {
    const found = await fetchOnvistaBondSearch(upper, 3);
    const exact = found.find((b) => (b.isin || '').toUpperCase() === upper) ?? found[0];
    if (!exact?.entityValue) return null;
    const geo = inferBondIssuerGeo(exact.name || upper, upper);
    cachedMeta = {
      entityValue: String(exact.entityValue),
      isin: upper,
      name: exact.name || upper,
      exchange: 'Gettex / Fráncfort',
      currency: geo.currency,
      country: geo.country,
      region: geo.region,
      sector: geo.sector,
    };
    onvistaBondMetaCache.set(upper, cachedMeta);
  }

  const snap = await fetchOnvistaBondSnapshot(cachedMeta.entityValue);
  const q = snap?.quote;
  const price = q?.last ?? q?.bid ?? q?.ask ?? q?.previousLast;
  if (!price || !Number.isFinite(price) || price <= 0) return null;

  const idNotation = q?.market?.idNotation
    ? String(q.market.idNotation)
    : cachedMeta.idNotation;
  if (idNotation) cachedMeta.idNotation = idNotation;

  const currency = (q?.isoCurrency || cachedMeta.currency || 'EUR').toUpperCase();
  const exchange = q?.market?.name || q?.market?.nameExchange || cachedMeta.exchange;
  const prevClose = q?.previousLast && q.previousLast > 0 ? q.previousLast : price;
  const change =
    typeof q?.performance === 'number' && Number.isFinite(q.performance)
      ? Number(q.performance.toFixed(3))
      : Number((price - prevClose).toFixed(3));
  const changePercent =
    typeof q?.performancePct === 'number' && Number.isFinite(q.performancePct)
      ? Number(q.performancePct.toFixed(2))
      : prevClose > 0
      ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
      : 0;

  const quoteUnit: 'PCT' | 'CURRENCY' =
    q?.unitType === 'CURRENCY' || q?.displayUnit === 'CURRENCY' ? 'CURRENCY' : 'PCT';
  const couponPct =
    typeof snap?.bondsDetails?.coupon === 'number' && Number.isFinite(snap.bondsDetails.coupon)
      ? Number(snap.bondsDetails.coupon.toFixed(2))
      : cachedMeta.couponPct ?? null;
  const rawCurrentYield = snap?.bondsFigures?.currentYield;
  const currentYieldPct =
    typeof rawCurrentYield === 'number' &&
    Number.isFinite(rawCurrentYield) &&
    rawCurrentYield >= 0
      ? Number(rawCurrentYield.toFixed(2))
      : quoteUnit === 'PCT'
      ? computeBondCurrentYieldPct(couponPct, price) ?? cachedMeta.currentYieldPct ?? null
      : cachedMeta.currentYieldPct ?? null;
  const rawYtm = snap?.bondsFigures?.yieldToMaturity;
  const yieldToMaturityPct =
    typeof rawYtm === 'number' && Number.isFinite(rawYtm)
      ? Number(rawYtm.toFixed(2))
      : cachedMeta.yieldToMaturityPct ?? null;
  const maturityDate =
    typeof snap?.bondsBaseData?.datetimeMaturity === 'string' &&
    snap.bondsBaseData.datetimeMaturity.length >= 10
      ? snap.bondsBaseData.datetimeMaturity.slice(0, 10)
      : cachedMeta.maturityDate;

  const macroParts: string[] = [];
  if (currentYieldPct !== null) {
    macroParts.push(`Rend. actual ${currentYieldPct.toFixed(2).replace('.', ',')}%`);
  }
  if (yieldToMaturityPct !== null) {
    macroParts.push(`TIR ${yieldToMaturityPct.toFixed(2).replace('.', ',')}%`);
  }
  if (couponPct !== null) {
    macroParts.push(`Cupón ${couponPct.toFixed(2).replace('.', ',')}%`);
  }
  if (maturityDate) macroParts.push(`Vto. ${maturityDate}`);
  if (quoteUnit === 'PCT') macroParts.push('Cotiz. % s/ nominal');

  const rawHistory = idNotation
    ? await fetchOnvistaBondEodBars(cachedMeta.entityValue, idNotation, historyRange)
    : [];

  const todayIso = new Date().toISOString().slice(0, 10);
  const roundedPrice = Number(price.toFixed(3));
  const roundedPrev = Number(prevClose.toFixed(3));
  const roundedHigh = q?.high && q.high > 0 ? Number(q.high.toFixed(3)) : roundedPrice;
  const roundedLow = q?.low && q.low > 0 ? Number(q.low.toFixed(3)) : roundedPrice;

  const history =
    rawHistory.length >= 2
      ? reconcileDailyHistoryWithLive({
          dailyBars: rawHistory,
          intradayBars: [],
          livePrice: roundedPrice,
          marketTime: todayIso,
          dayHigh: roundedHigh,
          dayLow: roundedLow,
          volume: q?.volumeDay ?? 0,
        })
      : reanchorHistoryToLivePrice(
          generateDeterministicHistory(upper, roundedPrice, 0.004, 0.01, 0),
          {
            livePrice: roundedPrice,
            previousClose: roundedPrev,
            dayHigh: roundedHigh,
            dayLow: roundedLow,
            marketDate: todayIso,
          }
        );

  const last252 = history.slice(-252);
  const computed52High = last252.length > 0 ? Math.max(...last252.map((b) => b.high)) : roundedPrice;
  const computed52Low = last252.length > 0 ? Math.min(...last252.map((b) => b.low)) : roundedPrice;

  return {
    meta: { name: snap?.instrument?.name || cachedMeta.name, exchange, currency },
    history,
    summary: {
      source: 'live',
      ticker: upper,
      currency,
      exchange,
      quoteUnit,
      price: roundedPrice,
      previousClose: roundedPrev,
      change,
      changePercent,
      dayHigh: roundedHigh,
      dayLow: roundedLow,
      week52High:
        q?.highPrice1Year && q.highPrice1Year > 0
          ? Number(q.highPrice1Year.toFixed(3))
          : Number(computed52High.toFixed(3)),
      week52Low:
        q?.lowPrice1Year && q.lowPrice1Year > 0
          ? Number(q.lowPrice1Year.toFixed(3))
          : Number(computed52Low.toFixed(3)),
      volume: q?.volumeDay ?? 0,
      fundamentals: {
        currentYieldPct,
        yieldToMaturityPct,
        couponPct,
        ...(maturityDate ? { maturityDate } : {}),
        dividendYield: currentYieldPct ?? yieldToMaturityPct ?? null,
        ...(macroParts.length > 0 ? { macroLabel: macroParts.join(' · ') } : {}),
      },
    },
  };
}
