import {
  buildCustomAssetProfile,
  generateDeterministicHistory,
} from '../../../data/catalog';
import type { AssetClass, AssetProfile, Region } from '../../../types/market';
import { computeBondCurrentYieldPct, isDirectBondQuotedInPercent } from '../../../utils/formatters';
import type { AssetDiscoverCandidate, YahooScreenerQuoteRaw } from './types';

export function normalizeIsinKey(isin?: string | null): string {
  const clean = (isin || '').trim().toUpperCase();
  if (!clean || clean === 'SIN-ISIN' || clean === '—') return '';
  return clean;
}

function normalizeExchangeKey(exchange?: string | null): string {
  return (exchange || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

export function isSameAssetIdentity(
  a: Pick<AssetDiscoverCandidate, 'ticker' | 'isin' | 'exchange'>,
  b: Pick<AssetDiscoverCandidate, 'ticker' | 'isin' | 'exchange'>
): boolean {
  const tickerA = a.ticker.trim().toUpperCase();
  const tickerB = b.ticker.trim().toUpperCase();
  if (tickerA && tickerB && tickerA === tickerB) return true;

  const isinA = normalizeIsinKey(a.isin);
  const isinB = normalizeIsinKey(b.isin);
  if (isinA && isinB && isinA === isinB) {
    const exA = normalizeExchangeKey(a.exchange);
    const exB = normalizeExchangeKey(b.exchange);
    if (!exA || !exB || exA === exB) return true;
  }
  return false;
}

export function isAssetAlreadyInList(
  candidate: Pick<AssetDiscoverCandidate, 'ticker' | 'isin' | 'exchange'>,
  existingAssets: Array<Pick<AssetProfile, 'ticker' | 'isin' | 'exchange'>>
): boolean {
  return existingAssets.some((item) => isSameAssetIdentity(candidate, item));
}

export function deduplicateMarketCandidates(
  candidates: AssetDiscoverCandidate[]
): AssetDiscoverCandidate[] {
  const seenTickers = new Set<string>();
  const seenIsinExchange = new Set<string>();
  const result: AssetDiscoverCandidate[] = [];

  for (const cand of candidates) {
    const upperTicker = cand.ticker.trim().toUpperCase();
    if (!upperTicker || seenTickers.has(upperTicker)) continue;
    const upperIsin = normalizeIsinKey(cand.isin);
    const exKey = normalizeExchangeKey(cand.exchange);
    const isinExKey = upperIsin && exKey ? `${upperIsin}|${exKey}` : '';
    if (isinExKey && seenIsinExchange.has(isinExKey)) continue;

    seenTickers.add(upperTicker);
    if (isinExKey) seenIsinExchange.add(isinExKey);
    result.push({
      ...cand,
      ticker: upperTicker,
      isin: upperIsin || 'SIN-ISIN',
    });
  }

  return result;
}

export function filterDiscoverableAssets(
  candidates: AssetDiscoverCandidate[],
  assetClassFilter: 'Todos' | AssetClass = 'Todos',
  query: string = ''
): AssetDiscoverCandidate[] {
  const q = query.trim().toLowerCase();
  return candidates.filter((cand) => {
    if (assetClassFilter !== 'Todos' && cand.assetClass !== assetClassFilter) {
      return false;
    }
    if (!q) return true;
    return (
      cand.ticker.toLowerCase().includes(q) ||
      cand.isin.toLowerCase().includes(q) ||
      cand.name.toLowerCase().includes(q) ||
      cand.exchange.toLowerCase().includes(q) ||
      cand.sector.toLowerCase().includes(q) ||
      cand.country.toLowerCase().includes(q)
    );
  });
}

export function buildAssetProfileFromCandidate(cand: AssetDiscoverCandidate): AssetProfile {
  const cleanTicker = cand.ticker.trim().toUpperCase();
  const cleanIsin = normalizeIsinKey(cand.isin) || 'SIN-ISIN';
  const base = buildCustomAssetProfile({
    isin: cleanIsin,
    ticker: cleanTicker,
    name: cand.name.trim() || cleanTicker,
    exchange: cand.exchange || 'Mercado Global',
    country: cand.country || 'Global',
    region: cand.region || 'Global',
    currency: (cand.currency || 'USD').toUpperCase(),
    sector: cand.sector || cand.assetClass,
    assetClass: cand.assetClass || 'Acción',
  });

  const quoteUnit: 'PCT' | 'CURRENCY' =
    cand.quoteUnit ??
    (isDirectBondQuotedInPercent({
      assetClass: cand.assetClass || 'Acción',
      ticker: cleanTicker,
      name: cand.name,
      currency: cand.currency,
    })
      ? 'PCT'
      : 'CURRENCY');

  const resolvedPrice =
    cand.price && Number.isFinite(cand.price) && cand.price > 0
      ? cand.price
      : base.price;

  const currentYieldPct =
    cand.currentYieldPct !== undefined && cand.currentYieldPct !== null
      ? Number(cand.currentYieldPct.toFixed(2))
      : quoteUnit === 'PCT'
      ? computeBondCurrentYieldPct(cand.couponPct, resolvedPrice)
      : null;

  const yieldToMaturityPct =
    cand.yieldToMaturityPct !== undefined && cand.yieldToMaturityPct !== null
      ? Number(cand.yieldToMaturityPct.toFixed(2))
      : null;

  const couponPct =
    cand.couponPct !== undefined && cand.couponPct !== null
      ? Number(cand.couponPct.toFixed(2))
      : null;

  const bondMacroParts: string[] = [];
  if (currentYieldPct !== null) {
    bondMacroParts.push(`Rend. actual ${currentYieldPct.toFixed(2).replace('.', ',')}%`);
  }
  if (yieldToMaturityPct !== null) {
    bondMacroParts.push(`TIR ${yieldToMaturityPct.toFixed(2).replace('.', ',')}%`);
  }
  if (couponPct !== null) {
    bondMacroParts.push(`Cupón ${couponPct.toFixed(2).replace('.', ',')}%`);
  }
  if (cand.maturityDate) {
    bondMacroParts.push(`Vto. ${cand.maturityDate}`);
  }
  if (quoteUnit === 'PCT') {
    bondMacroParts.push('Cotiz. % s/ nominal');
  } else if (cand.terPct !== undefined) {
    bondMacroParts.push(`TER ${cand.terPct.toFixed(2).replace('.', ',')}%`);
  }

  const enrichedFundamentals = {
    ...base.fundamentals,
    ...(currentYieldPct !== null ? { currentYieldPct } : {}),
    ...(yieldToMaturityPct !== null ? { yieldToMaturityPct } : {}),
    ...(couponPct !== null ? { couponPct } : {}),
    ...(cand.maturityDate ? { maturityDate: cand.maturityDate } : {}),
    ...(currentYieldPct !== null || yieldToMaturityPct !== null
      ? { dividendYield: currentYieldPct ?? yieldToMaturityPct ?? base.fundamentals.dividendYield }
      : {}),
    ...(bondMacroParts.length > 0 ? { macroLabel: bondMacroParts.join(' · ') } : {}),
  };

  if (cand.price && Number.isFinite(cand.price) && cand.price > 0) {
    const decimals = cand.price < 5 ? 4 : 2;
    const price = Number(cand.price.toFixed(decimals));
    const prevClose =
      cand.previousClose && Number.isFinite(cand.previousClose) && cand.previousClose > 0
        ? Number(cand.previousClose.toFixed(decimals))
        : price;
    const change =
      cand.change !== undefined && cand.change !== null && Number.isFinite(cand.change)
        ? Number(cand.change.toFixed(decimals))
        : Number((price - prevClose).toFixed(decimals));
    const changePercent =
      cand.changePercent !== undefined &&
      cand.changePercent !== null &&
      Number.isFinite(cand.changePercent)
        ? Number(cand.changePercent.toFixed(2))
        : prevClose > 0
        ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
        : 0;
    const history = generateDeterministicHistory(
      `${cleanTicker}:${cleanIsin}`,
      price,
      0.015,
      0.1,
      cand.volume && cand.volume > 0 ? cand.volume : base.avgVolume
    );

    return {
      ...base,
      quoteUnit,
      price,
      previousClose: prevClose,
      change,
      changePercent,
      dayHigh: cand.dayHigh && cand.dayHigh > 0 ? cand.dayHigh : price,
      dayLow: cand.dayLow && cand.dayLow > 0 ? cand.dayLow : price,
      week52High: cand.week52High && cand.week52High > 0 ? cand.week52High : Math.max(price, ...history.map((b) => b.high)),
      week52Low: cand.week52Low && cand.week52Low > 0 ? cand.week52Low : Math.min(price, ...history.map((b) => b.low)),
      volume: cand.volume && cand.volume >= 0 ? cand.volume : base.volume,
      fundamentals: enrichedFundamentals,
      history,
      lastUpdatedAt: cand.fetchedAt || new Date().toISOString(),
      dataSource: cand.source === 'live' ? 'live' : 'custom',
      description: cand.providerHint
        ? `Activo incorporado desde ${cand.providerHint}${cand.terPct !== undefined ? ` · TER est. ${cand.terPct}%` : ''}.`
        : base.description,
    };
  }

  return {
    ...base,
    quoteUnit,
    fundamentals: enrichedFundamentals,
    description: cand.providerHint
      ? `Activo incorporado desde ${cand.providerHint}${cand.terPct !== undefined ? ` · TER est. ${cand.terPct}%` : ''}.`
      : base.description,
  };
}

export function mergeNewCustomAssetsWithoutDuplicates(params: {
  allExistingAssets: Array<Pick<AssetProfile, 'ticker' | 'isin' | 'exchange'>>;
  existingCustomAssets: AssetProfile[];
  incomingProfiles: AssetProfile[];
}): {
  added: AssetProfile[];
  skippedCount: number;
  nextCustomAssets: AssetProfile[];
} {
  const { allExistingAssets, existingCustomAssets, incomingProfiles } = params;
  const currentPool: Array<Pick<AssetProfile, 'ticker' | 'isin' | 'exchange'>> = [
    ...allExistingAssets,
  ];

  const added: AssetProfile[] = [];
  let skippedCount = 0;

  for (const profile of incomingProfiles) {
    const upperTicker = profile.ticker.trim().toUpperCase();
    const upperIsin = normalizeIsinKey(profile.isin) || 'SIN-ISIN';
    if (!upperTicker || isAssetAlreadyInList({ ...profile, ticker: upperTicker, isin: upperIsin }, currentPool)) {
      skippedCount++;
      continue;
    }
    const cleanProfile: AssetProfile = {
      ...profile,
      ticker: upperTicker,
      isin: upperIsin,
    };
    currentPool.push(cleanProfile);
    added.push(cleanProfile);
  }

  return {
    added,
    skippedCount,
    nextCustomAssets: [...added, ...existingCustomAssets],
  };
}


const BOND_KEYWORDS_RE =
  /\b(bond|treasury|sovereign|gilt|bund|bundesanleihe|btp|oat|corporate bond|govt|government|aggregate|overnight|ultrashort|floating rate|tips|inflation[- ]linked|renta fija|bono|obligaci[oó]n|letras del tesoro|deuda)\b/i;

export function inferDiscoverAssetClass(
  symbol: string,
  quoteType?: string,
  name?: string
): AssetClass {
  const upper = symbol.toUpperCase();
  const qt = (quoteType || '').toUpperCase();
  const label = (name || '').trim();

  if (
    qt === 'BOND' ||
    upper.startsWith('TVC:') ||
    /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(upper) ||
    ['^TNX', '^TYX', '^FVX', '^IRX', 'ZN=F', 'ZB=F', 'ZF=F', 'BND', 'AGG', 'TLT', 'XEON.DE', 'EUN5.DE', 'ERNX.DE', 'EUNA.DE', 'AGGH.DE'].includes(
      upper
    )
  ) {
    return 'Bono';
  }
  if (qt === 'ETF') {
    if (BOND_KEYWORDS_RE.test(label)) return 'Bono';
    return 'ETF';
  }
  if (qt === 'MUTUALFUND') {
    return 'Fondo de Inversión';
  }
  if (qt === 'INDEX' || upper.startsWith('^')) return 'Índice';
  if (qt === 'CURRENCY' || upper.endsWith('=X')) return 'Divisa';
  if (qt === 'FUTURE' || upper.endsWith('=F')) return 'Materia Prima';
  if (qt === 'CRYPTOCURRENCY' || upper.includes('-USD') || upper.includes('-EUR')) {
    return 'Cripto';
  }
  return 'Acción';
}

const EXCHANGE_DISPLAY_MAP: Record<
  string,
  { exchange: string; country: string; region: Region; defaultCurrency: string }
> = {
  GER: { exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', defaultCurrency: 'EUR' },
  FRA: { exchange: 'Bolsa de Fráncfort', country: 'Alemania', region: 'Europa', defaultCurrency: 'EUR' },
  MCE: { exchange: 'BME Madrid', country: 'España', region: 'Europa', defaultCurrency: 'EUR' },
  NMS: { exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  NGM: { exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  NCM: { exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  NYQ: { exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  PCX: { exchange: 'NYSE Arca', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  ASE: { exchange: 'NYSE American', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  BTS: { exchange: 'Cboe BZX', country: 'Estados Unidos', region: 'Norteamérica', defaultCurrency: 'USD' },
  AMS: { exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', defaultCurrency: 'EUR' },
  PAR: { exchange: 'Euronext París', country: 'Francia', region: 'Europa', defaultCurrency: 'EUR' },
  MIL: { exchange: 'Borsa Italiana', country: 'Italia', region: 'Europa', defaultCurrency: 'EUR' },
  LSE: { exchange: 'Bolsa de Londres (LSE)', country: 'Reino Unido', region: 'Europa', defaultCurrency: 'GBP' },
  IOB: { exchange: 'Bolsa de Londres (IOB)', country: 'Reino Unido', region: 'Europa', defaultCurrency: 'USD' },
  EBS: { exchange: 'SIX Swiss Exchange', country: 'Suiza', region: 'Europa', defaultCurrency: 'CHF' },
  JPX: { exchange: 'Bolsa de Tokio (TSE)', country: 'Japón', region: 'Asia-Pacífico', defaultCurrency: 'JPY' },
  HKG: { exchange: 'Bolsa de Hong Kong', country: 'Hong Kong', region: 'Asia-Pacífico', defaultCurrency: 'HKD' },
  CCC: { exchange: 'Mercado Cripto 24/7', country: 'Global', region: 'Global', defaultCurrency: 'USD' },
};

function resolveExchangeAndGeo(
  symbol: string,
  exCode?: string,
  fullExName?: string,
  assetClass?: AssetClass
): { exchange: string; country: string; region: Region; currency: string } {
  const code = (exCode || '').trim().toUpperCase();
  if (code && EXCHANGE_DISPLAY_MAP[code]) {
    const m = EXCHANGE_DISPLAY_MAP[code];
    return {
      exchange: m.exchange,
      country: m.country,
      region: m.region,
      currency: m.defaultCurrency,
    };
  }
  const upper = symbol.toUpperCase();
  if (upper.endsWith('.MC')) return { exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.DE')) return { exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.F')) {
    return {
      exchange: assetClass === 'Fondo de Inversión' ? 'Fondos UCITS EUR' : 'Bolsa de Fráncfort',
      country: assetClass === 'Fondo de Inversión' ? 'Europa / UCITS' : 'Alemania',
      region: 'Europa',
      currency: 'EUR',
    };
  }
  if (upper.endsWith('.AS')) return { exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.PA')) return { exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.MI')) return { exchange: 'Borsa Italiana', country: 'Italia', region: 'Europa', currency: 'EUR' };
  if (upper.endsWith('.L')) return { exchange: 'Bolsa de Londres (LSE)', country: 'Reino Unido', region: 'Europa', currency: 'GBP' };
  if (upper.endsWith('.SW')) return { exchange: 'SIX Swiss Exchange', country: 'Suiza', region: 'Europa', currency: 'CHF' };
  if (upper.endsWith('.CO')) return { exchange: 'Nasdaq Copenhague', country: 'Dinamarca', region: 'Europa', currency: 'DKK' };
  if (upper.endsWith('.T')) return { exchange: 'Bolsa de Tokio (TSE)', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY' };
  if (assetClass === 'Cripto' || assetClass === 'Divisa' || assetClass === 'Materia Prima') {
    return {
      exchange: fullExName || 'Mercado Global 24/7',
      country: 'Global',
      region: 'Global',
      currency: upper.endsWith('-EUR') ? 'EUR' : 'USD',
    };
  }
  return {
    exchange: fullExName || 'Mercado Global',
    country: 'Estados Unidos',
    region: 'Norteamérica',
    currency: 'USD',
  };
}

export function yahooQuoteToDiscoverCandidate(
  raw: YahooScreenerQuoteRaw,
  providerHint?: string,
  forcedAssetClass?: AssetClass
): AssetDiscoverCandidate | null {
  const symbol = (raw.symbol || '').trim().toUpperCase();
  if (!symbol) return null;
  // Filter noisy fractional/warrant Frankfurt sub-listings ending in 8.F or containing '=' other than =X/=F
  if (symbol.length > 16) return null;

  const price =
    typeof raw.regularMarketPrice === 'number' && Number.isFinite(raw.regularMarketPrice) && raw.regularMarketPrice > 0
      ? raw.regularMarketPrice
      : null;
  if (price === null) return null;

  const name = (raw.longName || raw.shortName || '').trim() || symbol;
  const assetClass =
    forcedAssetClass ?? inferDiscoverAssetClass(symbol, raw.quoteType, name);
  const geo = resolveExchangeAndGeo(symbol, raw.exchange, raw.fullExchangeName, assetClass);
  const currency = (raw.currency || geo.currency || 'USD').toUpperCase();

  const decimals = price < 5 ? 4 : 2;
  const prevClose =
    typeof raw.regularMarketPreviousClose === 'number' &&
    Number.isFinite(raw.regularMarketPreviousClose) &&
    raw.regularMarketPreviousClose > 0
      ? Number(raw.regularMarketPreviousClose.toFixed(decimals))
      : null;

  const change =
    typeof raw.regularMarketChange === 'number' && Number.isFinite(raw.regularMarketChange)
      ? Number(raw.regularMarketChange.toFixed(decimals))
      : prevClose !== null
      ? Number((price - prevClose).toFixed(decimals))
      : null;

  const changePercent =
    typeof raw.regularMarketChangePercent === 'number' &&
    Number.isFinite(raw.regularMarketChangePercent)
      ? Number(raw.regularMarketChangePercent.toFixed(2))
      : prevClose !== null && prevClose > 0
      ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
      : null;

  const rawEr = raw.netExpenseRatio ?? raw.annualReportExpenseRatio;
  const terPct =
    typeof rawEr === 'number' && Number.isFinite(rawEr) && rawEr > 0
      ? Number((rawEr < 0.05 ? rawEr * 100 : rawEr).toFixed(2))
      : undefined;

  const rawYield =
    typeof raw.trailingAnnualDividendYield === 'number' && Number.isFinite(raw.trailingAnnualDividendYield)
      ? raw.trailingAnnualDividendYield * 100
      : typeof raw.dividendYield === 'number' && Number.isFinite(raw.dividendYield)
      ? raw.dividendYield > 0.25
        ? raw.dividendYield
        : raw.dividendYield * 100
      : null;
  const currentYieldPct =
    rawYield !== null && Number.isFinite(rawYield) && rawYield >= 0 && rawYield <= 40
      ? Number(rawYield.toFixed(2))
      : null;

  const quoteUnit: 'PCT' | 'CURRENCY' = isDirectBondQuotedInPercent({
    assetClass,
    ticker: symbol,
    name,
    currency,
  })
    ? 'PCT'
    : 'CURRENCY';

  return {
    ticker: symbol,
    isin: '',
    name,
    exchange: geo.exchange,
    country: geo.country,
    region: geo.region,
    currency,
    sector: raw.sectorDisp || raw.industryDisp || raw.fundFamily || assetClass,
    assetClass,
    providerHint,
    terPct,
    quoteUnit,
    currentYieldPct,
    price: Number(price.toFixed(decimals)),
    previousClose: prevClose,
    change,
    changePercent,
    dayHigh:
      typeof raw.regularMarketDayHigh === 'number' && raw.regularMarketDayHigh > 0
        ? Number(raw.regularMarketDayHigh.toFixed(decimals))
        : null,
    dayLow:
      typeof raw.regularMarketDayLow === 'number' && raw.regularMarketDayLow > 0
        ? Number(raw.regularMarketDayLow.toFixed(decimals))
        : null,
    week52High:
      typeof raw.fiftyTwoWeekHigh === 'number' && raw.fiftyTwoWeekHigh > 0
        ? Number(raw.fiftyTwoWeekHigh.toFixed(decimals))
        : null,
    week52Low:
      typeof raw.fiftyTwoWeekLow === 'number' && raw.fiftyTwoWeekLow > 0
        ? Number(raw.fiftyTwoWeekLow.toFixed(decimals))
        : null,
    volume:
      typeof raw.regularMarketVolume === 'number' && raw.regularMarketVolume >= 0
        ? raw.regularMarketVolume
        : null,
    source: 'live',
    fetchedAt: new Date().toISOString(),
  };
}

export function mergeLiveQuoteIntoCandidate(
  base: AssetDiscoverCandidate,
  raw: YahooScreenerQuoteRaw,
  fetchedAt: string
): AssetDiscoverCandidate {
  const price =
    typeof raw.regularMarketPrice === 'number' && Number.isFinite(raw.regularMarketPrice) && raw.regularMarketPrice > 0
      ? raw.regularMarketPrice
      : null;
  if (price === null) return base;

  const decimals = price < 5 ? 4 : 2;
  const prevClose =
    typeof raw.regularMarketPreviousClose === 'number' &&
    Number.isFinite(raw.regularMarketPreviousClose) &&
    raw.regularMarketPreviousClose > 0
      ? Number(raw.regularMarketPreviousClose.toFixed(decimals))
      : base.previousClose ?? price;

  const change =
    typeof raw.regularMarketChange === 'number' && Number.isFinite(raw.regularMarketChange)
      ? Number(raw.regularMarketChange.toFixed(decimals))
      : Number((price - prevClose).toFixed(decimals));

  const changePercent =
    typeof raw.regularMarketChangePercent === 'number' &&
    Number.isFinite(raw.regularMarketChangePercent)
      ? Number(raw.regularMarketChangePercent.toFixed(2))
      : prevClose > 0
      ? Number((((price - prevClose) / prevClose) * 100).toFixed(2))
      : 0;

  const rawYield =
    typeof raw.trailingAnnualDividendYield === 'number' && Number.isFinite(raw.trailingAnnualDividendYield)
      ? raw.trailingAnnualDividendYield * 100
      : typeof raw.dividendYield === 'number' && Number.isFinite(raw.dividendYield)
      ? raw.dividendYield > 0.25
        ? raw.dividendYield
        : raw.dividendYield * 100
      : null;
  const currentYieldPct =
    base.currentYieldPct ??
    (rawYield !== null && Number.isFinite(rawYield) && rawYield >= 0 && rawYield <= 40
      ? Number(rawYield.toFixed(2))
      : null);

  return {
    ...base,
    quoteUnit:
      base.quoteUnit ??
      (isDirectBondQuotedInPercent(base) ? 'PCT' : 'CURRENCY'),
    ...(currentYieldPct !== null ? { currentYieldPct } : {}),
    price: Number(price.toFixed(decimals)),
    previousClose: prevClose,
    change,
    changePercent,
    dayHigh:
      typeof raw.regularMarketDayHigh === 'number' && raw.regularMarketDayHigh > 0
        ? Number(raw.regularMarketDayHigh.toFixed(decimals))
        : price,
    dayLow:
      typeof raw.regularMarketDayLow === 'number' && raw.regularMarketDayLow > 0
        ? Number(raw.regularMarketDayLow.toFixed(decimals))
        : price,
    week52High:
      typeof raw.fiftyTwoWeekHigh === 'number' && raw.fiftyTwoWeekHigh > 0
        ? Number(raw.fiftyTwoWeekHigh.toFixed(decimals))
        : base.week52High ?? price,
    week52Low:
      typeof raw.fiftyTwoWeekLow === 'number' && raw.fiftyTwoWeekLow > 0
        ? Number(raw.fiftyTwoWeekLow.toFixed(decimals))
        : base.week52Low ?? price,
    volume:
      typeof raw.regularMarketVolume === 'number' && raw.regularMarketVolume >= 0
        ? raw.regularMarketVolume
        : base.volume ?? 0,
    currency: (raw.currency || base.currency || 'USD').toUpperCase(),
    source: 'live',
    fetchedAt,
  };
}

