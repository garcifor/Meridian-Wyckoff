import type {
  AssetClass,
  AssetProfile,
  FundamentalMetrics,
  OHLCVBar,
  Region,
} from '../../types/market';
import { computeIsinCheckDigit } from '../../utils/isin';
import { isDirectBondQuotedInPercent } from '../../utils/formatters';

export interface AssetSeed {
  isin: string;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  sector: string;
  assetClass: AssetClass;
  description: string;
  basePrice: number;
  volatility: number;
  drift: number;
  avgVolume: number;
  quoteUnit?: 'PCT' | 'CURRENCY';
  fundamentals: FundamentalMetrics;
}

function makeSeededRandom(seedStr: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seedStr.length; i++) {
    h ^= seedStr.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return () => {
    h += 0x6d2b79f5;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateTradingDates(
  count: number,
  endDateStr = new Date().toISOString().slice(0, 10)
): string[] {
  const dates: string[] = [];
  const end = new Date(`${endDateStr}T12:00:00Z`);
  let cursor = new Date(end);
  while (dates.length < count) {
    const day = cursor.getUTCDay();
    if (day !== 0 && day !== 6) {
      dates.push(cursor.toISOString().slice(0, 10));
    }
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return dates.reverse();
}

const TRADING_DATES_260 = generateTradingDates(260);


export function generateDeterministicHistory(
  seedKey: string,
  targetLastClose: number,
  dailyVolatility: number,
  annualDrift: number,
  avgVolume: number
): OHLCVBar[] {
  const rand = makeSeededRandom(seedKey);
  const n = TRADING_DATES_260.length;
  const rawCloses: number[] = new Array(n);
  rawCloses[0] = 100;

  const dailyDrift = annualDrift / 252;
  for (let i = 1; i < n; i++) {
    // Box-Muller approximation using sum of uniforms
    const u = rand() + rand() + rand() + rand() - 2;
    const ret = dailyDrift + dailyVolatility * u * 0.85;
    rawCloses[i] = Math.max(1, rawCloses[i - 1] * (1 + ret));
  }

  const scale = targetLastClose / rawCloses[n - 1];
  const bars: OHLCVBar[] = [];
  const decimals = targetLastClose < 5 ? 4 : 2;
  const round = (v: number) => Number(v.toFixed(decimals));

  for (let i = 0; i < n; i++) {
    const close = round(rawCloses[i] * scale);
    const prevClose = i > 0 ? bars[i - 1].close : round(close * (1 - (rand() - 0.5) * dailyVolatility));
    const gap = (rand() - 0.5) * dailyVolatility * 0.45 * prevClose;
    const open = round(Math.max(0.0001, prevClose + gap));
    const bodyMax = Math.max(open, close);
    const bodyMin = Math.min(open, close);
    const upperWick = rand() * dailyVolatility * 0.75 * close;
    const lowerWick = rand() * dailyVolatility * 0.75 * close;
    const high = round(bodyMax + upperWick);
    const low = round(Math.max(0.0001, bodyMin - lowerWick));
    const volMultiplier = 0.65 + rand() * 0.95 + (Math.abs(close - open) / close > dailyVolatility ? 0.5 : 0);
    const volume = Math.round(avgVolume * volMultiplier);

    bars.push({
      time: TRADING_DATES_260[i],
      open,
      high,
      low,
      close,
      volume,
    });
  }
  return bars;
}

export function buildAssetFromSeed(seed: AssetSeed, dataSource: 'catalog' | 'custom' = 'catalog'): AssetProfile {
  const history = generateDeterministicHistory(
    `${seed.ticker}:${seed.isin}`,
    seed.basePrice,
    seed.volatility,
    seed.drift,
    seed.avgVolume
  );
  const last = history[history.length - 1];
  const prev = history[history.length - 2] ?? last;
  const decimals = seed.basePrice < 5 ? 4 : 2;
  const change = Number((last.close - prev.close).toFixed(decimals));
  const changePercent = Number((((last.close - prev.close) / prev.close) * 100).toFixed(2));
  const week52High = Math.max(...history.map((b) => b.high));
  const week52Low = Math.min(...history.map((b) => b.low));

  return {
    id: seed.ticker,
    isin: seed.isin,
    ticker: seed.ticker,
    name: seed.name,
    exchange: seed.exchange,
    country: seed.country,
    region: seed.region,
    currency: seed.currency,
    sector: seed.sector,
    assetClass: seed.assetClass,
    description: seed.description,
    price: last.close,
    previousClose: prev.close,
    change,
    changePercent,
    dayHigh: last.high,
    dayLow: last.low,
    week52High,
    week52Low,
    volume: last.volume,
    avgVolume: seed.avgVolume,
    fundamentals: seed.fundamentals,
    history,
    quoteUnit:
      seed.quoteUnit ??
      (isDirectBondQuotedInPercent({
        assetClass: seed.assetClass,
        ticker: seed.ticker,
        name: seed.name,
        currency: seed.currency,
      })
        ? 'PCT'
        : 'CURRENCY'),
    isCustom: dataSource === 'custom',
    dataSource,
  };
}

export function validIsinWithPrefix(prefix11: string): string {
  return `${prefix11}${computeIsinCheckDigit(prefix11)}`;
}


export function buildCustomAssetProfile(params: {
  isin: string;
  ticker: string;
  name: string;
  exchange?: string;
  country?: string;
  region?: Region;
  currency?: string;
  sector?: string;
  assetClass?: AssetClass;
}): AssetProfile {
  const cleanTicker = params.ticker.trim().toUpperCase();
  const cleanIsin = params.isin.trim().toUpperCase();
  const rand = makeSeededRandom(`${cleanTicker}:${cleanIsin}`);
  const basePrice =
    params.assetClass === 'Bono'
      ? Number((94 + rand() * 11).toFixed(2))
      : Number((25 + rand() * 195).toFixed(2));
  const pe = Number((12 + rand() * 24).toFixed(1));
  const pb = Number((1.2 + rand() * 4.5).toFixed(2));
  const roe = Number((8 + rand() * 22).toFixed(1));
  const netMargin = Number((6 + rand() * 18).toFixed(1));

  return buildAssetFromSeed(
    {
      isin: cleanIsin,
      ticker: cleanTicker,
      name: params.name.trim(),
      exchange: params.exchange?.trim() || 'Mercado Internacional',
      country: params.country?.trim() || 'Global',
      region: params.region || 'Global',
      currency: params.currency?.trim().toUpperCase() || 'USD',
      sector: params.sector?.trim() || 'Multisectorial',
      assetClass: params.assetClass || 'Acción',
      description: `Activo registrado manualmente en cartera por ISIN (${cleanIsin}) y ticker (${cleanTicker}).`,
      basePrice,
      volatility: 0.017,
      drift: 0.12,
      avgVolume: 1850000,
      fundamentals: {
        marketCap: Math.round(basePrice * 180000000),
        peRatio:
          params.assetClass === 'Divisa' ||
          params.assetClass === 'Materia Prima' ||
          params.assetClass === 'Cripto' ||
          params.assetClass === 'Bono'
            ? null
            : pe,
        forwardPe:
          params.assetClass === 'Divisa' ||
          params.assetClass === 'Materia Prima' ||
          params.assetClass === 'Cripto' ||
          params.assetClass === 'Bono'
            ? null
            : Number((pe * 0.9).toFixed(1)),
        pegRatio: 1.5,
        pbRatio: pb,
        psRatio: 2.8,
        evToEbitda: 11.4,
        roe,
        roa: Number((roe * 0.48).toFixed(1)),
        operatingMargin: Number((netMargin * 1.32).toFixed(1)),
        netMargin,
        revenueGrowthYoY: 8.4,
        epsGrowthYoY: 11.2,
        debtToEquity: 0.68,
        currentRatio: 1.42,
        freeCashFlow: Math.round(basePrice * 11000000),
        dividendYield: null,
        dividendRate: null,
        payoutRatio: null,
        eps: Number((basePrice / pe).toFixed(2)),
        targetPrice: null,
        analystRating: 'Neutral',
        quarterlyFinancials: [],
      },
    },
    'custom'
  );
}

