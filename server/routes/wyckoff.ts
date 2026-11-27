import type { Express } from 'express';
import { fetchWithTimeout } from '../httpClient';
import { getYahooSession } from '../providers/yahoo';
import { parseCsvOhlcv } from '../wyckoff/csvParser';
import { getWyckoffPresets, getWyckoffPresetSummaries } from '../wyckoff/presets';
import {
  addJournalEntry,
  deleteJournalEntry,
  deleteWorkspaceByKey,
  getWorkspaceByKey,
  listJournalEntries,
  listWorkspaces,
  resolveWyckoffDriveFilePath,
  upsertWorkspace,
} from '../wyckoff/storage';
import type {
  WyckoffAssetCatalogItem,
  WyckoffCandle,
  WyckoffMarketResponse,
} from '../wyckoff/types';

export const WYCKOFF_ASSET_CATALOG: WyckoffAssetCatalogItem[] = [
  // Criptomonedas (Binance Spot — volumen real 24/7)
  { symbol: 'BTCUSDT', name: 'Bitcoin / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'ETHUSDT', name: 'Ethereum / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'SOLUSDT', name: 'Solana / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'BNBUSDT', name: 'BNB / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'XRPUSDT', name: 'XRP / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'LINKUSDT', name: 'Chainlink / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'ADAUSDT', name: 'Cardano / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },
  { symbol: 'AVAXUSDT', name: 'Avalanche / USDT', category: 'Cripto', provider: 'binance', exchange: 'Binance', defaultTf: '4h' },

  // Futuros CME e Índices
  { symbol: 'ES=F', name: 'Futuro S&P 500 ($ES)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CME', defaultTf: '1d' },
  { symbol: 'NQ=F', name: 'Futuro Nasdaq 100 ($NQ)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CME', defaultTf: '1d' },
  { symbol: 'YM=F', name: 'Futuro Dow Jones ($YM)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CBOT', defaultTf: '1d' },
  { symbol: 'GC=F', name: 'Futuro Oro ($GC)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'COMEX', defaultTf: '4h' },
  { symbol: 'CL=F', name: 'Futuro Petróleo WTI ($CL)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'NYMEX', defaultTf: '4h' },
  { symbol: '6E=F', name: 'Futuro Euro / Dólar ($6E)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CME', defaultTf: '4h' },
  { symbol: '6B=F', name: 'Futuro Libra / Dólar ($6B)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CME', defaultTf: '4h' },
  { symbol: '6A=F', name: 'Futuro Dólar Australiano ($6A)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'CME', defaultTf: '1h' },
  { symbol: '^GSPC', name: 'Índice S&P 500', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'SNP', defaultTf: '1d' },
  { symbol: '^GDAXI', name: 'Índice DAX 40 (Alemania)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'XETRA', defaultTf: '1d' },
  { symbol: '^IBEX', name: 'Índice IBEX 35 (España)', category: 'Futuros e Índices', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },

  // Acciones y ETFs EE.UU.
  { symbol: 'AAPL', name: 'Apple Inc.', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'GOOGL', name: 'Alphabet (Google)', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'MSFT', name: 'Microsoft Corp.', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'NVDA', name: 'NVIDIA Corp.', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'AMZN', name: 'Amazon.com Inc.', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'META', name: 'Meta Platforms', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'TSLA', name: 'Tesla Inc.', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },
  { symbol: 'SPY', name: 'SPDR S&P 500 ETF', category: 'Acciones US', provider: 'yahoo', exchange: 'NYSE Arca', defaultTf: '1d' },
  { symbol: 'QQQ', name: 'Invesco QQQ (Nasdaq 100 ETF)', category: 'Acciones US', provider: 'yahoo', exchange: 'NASDAQ', defaultTf: '1d' },

  // Acciones España y Europa
  { symbol: 'ITX.MC', name: 'Inditex ($ITX)', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'SAN.MC', name: 'Banco Santander', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'BBVA.MC', name: 'BBVA', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'IBE.MC', name: 'Iberdrola', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'TEF.MC', name: 'Telefónica', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'REP.MC', name: 'Repsol', category: 'España y Europa', provider: 'yahoo', exchange: 'BME', defaultTf: '1d' },
  { symbol: 'ASML.AS', name: 'ASML Holding', category: 'España y Europa', provider: 'yahoo', exchange: 'Euronext', defaultTf: '1d' },
  { symbol: 'MC.PA', name: 'LVMH Moët Hennessy', category: 'España y Europa', provider: 'yahoo', exchange: 'Euronext', defaultTf: '1d' },
];

const marketCache = new Map<string, { expiresAt: number; data: WyckoffMarketResponse }>();

function cacheGet(key: string): WyckoffMarketResponse | null {
  const entry = marketCache.get(key);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    marketCache.delete(key);
    return null;
  }
  return entry.data;
}

function cacheSet(key: string, data: WyckoffMarketResponse, ttlSeconds: number) {
  marketCache.set(key, { expiresAt: Date.now() + ttlSeconds * 1000, data });
}

function resampleCandles(candles: WyckoffCandle[], factor: number): WyckoffCandle[] {
  if (factor <= 1 || !candles.length) return candles;
  const out: WyckoffCandle[] = [];
  for (let i = 0; i < candles.length; i += factor) {
    const chunk = candles.slice(i, i + factor);
    if (!chunk.length) continue;
    out.push({
      time: chunk[0].time,
      open: chunk[0].open,
      high: Math.max(...chunk.map((c) => c.high)),
      low: Math.min(...chunk.map((c) => c.low)),
      close: chunk[chunk.length - 1].close,
      volume: Number(chunk.reduce((a, c) => a + c.volume, 0).toFixed(2)),
    });
  }
  return out;
}

function toStooqSymbol(symbol: string): string | null {
  const s = symbol.trim().toUpperCase();
  const special: Record<string, string> = {
    '^GSPC': '^spx',
    '^GDAXI': '^dax',
    '^IBEX': '^ibex',
    '^NDX': '^ndx',
    '^DJI': '^dji',
    'ES=F': '^spx',
    'NQ=F': '^ndx',
    'YM=F': '^dji',
    'GC=F': 'xauusd',
    '6E=F': 'eurusd',
    '6B=F': 'gbpusd',
    '6A=F': 'audusd',
  };
  if (special[s]) return special[s];
  if (s.endsWith('.MC')) return s.slice(0, -3).toLowerCase() + '.es';
  if (s.endsWith('.PA')) return s.slice(0, -3).toLowerCase() + '.fr';
  if (s.endsWith('.AS')) return s.slice(0, -3).toLowerCase() + '.nl';
  if (s.endsWith('.DE')) return s.slice(0, -3).toLowerCase() + '.de';
  if (s.endsWith('.L')) return s.slice(0, -2).toLowerCase() + '.uk';
  if (!s.includes('=') && !s.includes('^') && !s.includes('.')) {
    return s.toLowerCase() + '.us';
  }
  return null;
}

async function fetchStooqFallback(symbol: string, interval: string): Promise<WyckoffMarketResponse | null> {
  if (!['1d', '1w', '1M', '1mo'].includes(interval)) return null;
  const stooqSym = toStooqSymbol(symbol);
  if (!stooqSym) return null;
  const stooqI = interval === '1M' || interval === '1mo' ? 'm' : interval === '1w' ? 'w' : 'd';
  const url = `https://stooq.com/q/d/l/?s=${encodeURIComponent(stooqSym)}&i=${stooqI}`;
  const res = await fetchWithTimeout(url, 8000, { Accept: 'text/csv,*/*' });
  if (!res.ok) return null;
  const rawCsv = await res.text();
  if (rawCsv.includes('No data') || rawCsv.split(/\r?\n/).length < 12) return null;
  const parsed = parseCsvOhlcv(rawCsv, symbol);
  return {
    ...parsed,
    symbol: symbol.toUpperCase(),
    name: symbol.toUpperCase(),
    timeframe: interval,
    provider: 'yahoo',
    source: 'Stooq Live (Respaldo)',
    isLive: true,
    candles: parsed.candles.slice(-450),
  };
}

export async function fetchBinanceOhlcv(
  symbol: string,
  interval: string,
  limit = 350
): Promise<WyckoffMarketResponse> {
  const tfMap: Record<string, string> = {
    '1m': '1m',
    '5m': '5m',
    '15m': '15m',
    '30m': '30m',
    '1h': '1h',
    '2h': '2h',
    '4h': '4h',
    '8h': '8h',
    '1d': '1d',
    '1w': '1w',
    '1M': '1M',
    '1mo': '1M',
  };
  const bInt = tfMap[interval] || '4h';
  const cleanSym = symbol.toUpperCase().replace(/[-/]/g, '');
  const cacheKey = `binance:${cleanSym}:${bInt}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const endpoints = [
    `https://data-api.binance.vision/api/v3/klines?symbol=${encodeURIComponent(cleanSym)}&interval=${bInt}&limit=${limit}`,
    `https://api.binance.com/api/v3/klines?symbol=${encodeURIComponent(cleanSym)}&interval=${bInt}&limit=${limit}`,
  ];

  let raw: unknown[] | null = null;
  let lastErr: unknown = null;
  for (const url of endpoints) {
    try {
      const res = await fetchWithTimeout(url, 8500);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      raw = (await res.json()) as unknown[];
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!raw || !Array.isArray(raw)) {
    throw new Error(`Binance no disponible: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
  }

  const candles: WyckoffCandle[] = raw.map((row) => {
    const r = row as Array<string | number>;
    return {
      time: Math.floor(Number(r[0]) / 1000),
      open: Number(r[1]),
      high: Number(r[2]),
      low: Number(r[3]),
      close: Number(r[4]),
      volume: Number(r[5]),
    };
  });

  const lastP = candles.length ? candles[candles.length - 1].close : 100;
  const decimals = lastP < 1 ? 5 : lastP < 10 ? 4 : 2;
  const result: WyckoffMarketResponse = {
    symbol: cleanSym,
    name: `${cleanSym} (Binance Spot)`,
    exchange: 'Binance Spot',
    currency: cleanSym.endsWith('USDT') ? 'USDT' : 'USD',
    timeframe: interval,
    provider: 'binance',
    source: 'Binance Live',
    isLive: true,
    decimals,
    candles,
  };
  cacheSet(cacheKey, result, 20);
  return result;
}

async function fetchYahooJson(pathAndQuery: string, timeoutMs = 9000): Promise<Record<string, unknown>> {
  const hosts = ['query2.finance.yahoo.com', 'query1.finance.yahoo.com'];
  let lastErr: unknown = null;

  for (let attempt = 0; attempt < 2; attempt++) {
    const session = await getYahooSession(attempt > 0);
    const sep = pathAndQuery.includes('?') ? '&' : '?';
    const crumbPart = session?.crumb ? `${sep}crumb=${encodeURIComponent(session.crumb)}` : '';
    const host = hosts[attempt % hosts.length];
    const url = `https://${host}${pathAndQuery}${crumbPart}`;
    try {
      const headers: Record<string, string> = {
        Origin: 'https://finance.yahoo.com',
        Referer: 'https://finance.yahoo.com/',
      };
      if (session?.cookie) headers.Cookie = session.cookie;
      const res = await fetchWithTimeout(url, timeoutMs, headers);
      if (res.status === 401 || res.status === 403 || res.status === 429) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as Record<string, unknown>;
    } catch (err) {
      lastErr = err;
    }
  }
  throw new Error(`Yahoo Finance no disponible: ${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}

export async function fetchYahooWyckoffOhlcv(
  symbol: string,
  interval: string
): Promise<WyckoffMarketResponse> {
  const cacheKey = `yahoo:${symbol.toUpperCase()}:${interval}`;
  const cached = cacheGet(cacheKey);
  if (cached) return cached;

  const yahooMap: Record<string, [string, string, number]> = {
    '1m': ['1m', '5d', 1],
    '5m': ['5m', '1mo', 1],
    '15m': ['15m', '1mo', 1],
    '30m': ['30m', '2mo', 1],
    '1h': ['60m', '6mo', 1],
    '2h': ['60m', '6mo', 2],
    '4h': ['60m', '1y', 4],
    '8h': ['60m', '1y', 8],
    '1d': ['1d', '2y', 1],
    '1w': ['1wk', '5y', 1],
    '1M': ['1mo', '10y', 1],
    '1mo': ['1mo', '10y', 1],
  };
  const [yInt, yRange, resampleN] = yahooMap[interval] ?? ['1d', '2y', 1];
  const pathQ = `/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${yInt}&range=${yRange}&includePrePost=false`;
  const ttl = ['1m', '5m', '15m', '30m'].includes(interval)
    ? 30
    : ['1h', '2h', '4h', '8h'].includes(interval)
    ? 75
    : 300;

  let data: Record<string, unknown>;
  try {
    data = await fetchYahooJson(pathQ, 9500);
  } catch (primaryErr) {
    try {
      const stooq = await fetchStooqFallback(symbol, interval);
      if (stooq) {
        cacheSet(cacheKey, stooq, ttl);
        return stooq;
      }
    } catch {
      // Ignore fallback error
    }
    throw primaryErr;
  }

  const chart = (data.chart as Record<string, unknown>) || {};
  const errObj = chart.error as { description?: string } | undefined;
  if (errObj) {
    throw new Error(errObj.description || 'Error de Yahoo Finance');
  }
  const results = (chart.result as Array<Record<string, unknown>>) || [];
  if (!results.length) {
    throw new Error(`No se encontraron datos para ${symbol}`);
  }

  const res0 = results[0];
  const meta = (res0.meta as Record<string, string>) || {};
  const timestamps = (res0.timestamp as number[]) || [];
  const indicators = (res0.indicators as { quote?: Array<Record<string, Array<number | null>>> }) || {};
  const quote = indicators.quote?.[0] || {};
  const opens = quote.open || [];
  const highs = quote.high || [];
  const lows = quote.low || [];
  const closes = quote.close || [];
  const volumes = quote.volume || [];

  let candles: WyckoffCandle[] = [];
  for (let i = 0; i < timestamps.length; i++) {
    const o = opens[i];
    const c = closes[i];
    if (o === null || o === undefined || c === null || c === undefined) continue;
    candles.push({
      time: Math.floor(timestamps[i]),
      open: Number(o),
      high: highs[i] !== null && highs[i] !== undefined ? Number(highs[i]) : Number(c),
      low: lows[i] !== null && lows[i] !== undefined ? Number(lows[i]) : Number(c),
      close: Number(c),
      volume: volumes[i] !== null && volumes[i] !== undefined ? Number(volumes[i]) : 0,
    });
  }

  if (resampleN > 1) {
    candles = resampleCandles(candles, resampleN);
  }

  const lastPrice = candles.length ? candles[candles.length - 1].close : 100;
  const decimals = lastPrice < 2 ? 5 : lastPrice < 10 ? 4 : 2;
  const exch = meta.fullExchangeName || meta.exchangeName || 'Mercado';
  const result: WyckoffMarketResponse = {
    symbol: symbol.toUpperCase(),
    name: meta.longName || meta.shortName || symbol.toUpperCase(),
    exchange: exch,
    timeframe: interval,
    provider: 'yahoo',
    source: `Yahoo Live (${exch})`,
    currency: meta.currency || 'USD',
    isLive: true,
    decimals,
    candles: candles.slice(-450),
  };
  cacheSet(cacheKey, result, ttl);
  return result;
}

async function searchWyckoffAssets(query: string): Promise<WyckoffAssetCatalogItem[]> {
  const q = (query || '').trim();
  const qLow = q.toLowerCase();
  const results: WyckoffAssetCatalogItem[] = [];
  const seen = new Set<string>();

  for (const item of WYCKOFF_ASSET_CATALOG) {
    if (
      !qLow ||
      item.symbol.toLowerCase().includes(qLow) ||
      item.name.toLowerCase().includes(qLow) ||
      item.category.toLowerCase().includes(qLow)
    ) {
      results.push(item);
      seen.add(item.symbol.toUpperCase());
    }
  }

  if (q.length >= 2) {
    try {
      const data = await fetchYahooJson(
        `/v1/finance/search?q=${encodeURIComponent(q)}&quotesCount=10&newsCount=0`,
        5500
      );
      const quotes = (data.quotes as Array<Record<string, string>>) || [];
      for (const qt of quotes) {
        const sym = (qt.symbol || '').toUpperCase();
        if (!sym || seen.has(sym)) continue;
        const qtype = qt.quoteType || '';
        if (!['EQUITY', 'ETF', 'FUTURE', 'INDEX', 'CRYPTOCURRENCY', 'CURRENCY'].includes(qtype)) {
          continue;
        }
        results.push({
          symbol: sym,
          name: qt.shortname || qt.longname || sym,
          category: qtype.charAt(0) + qtype.slice(1).toLowerCase(),
          provider: 'yahoo',
          exchange: qt.exchDisp || qt.exchange || 'Yahoo',
          defaultTf: '1d',
        });
        seen.add(sym);
      }
    } catch {
      // Offline: return local matches cleanly
    }
  }

  return results.slice(0, 25);
}

export function registerWyckoffRoutes(app: Express) {
  app.get('/api/wyckoff/catalog', (_req, res) => {
    res.json({ assets: WYCKOFF_ASSET_CATALOG });
  });

  app.get('/api/wyckoff/search', async (req, res) => {
    const q = String(req.query.q ?? '');
    const results = await searchWyckoffAssets(q);
    res.json({ results });
  });

  app.get('/api/wyckoff/presets', (_req, res) => {
    res.json({ presets: getWyckoffPresetSummaries() });
  });

  app.get('/api/wyckoff/presets/:id', (req, res) => {
    const presets = getWyckoffPresets();
    const preset = presets[req.params.id];
    if (!preset) {
      res.status(404).json({ error: 'Caso de estudio no encontrado' });
      return;
    }
    res.json(preset);
  });

  app.get('/api/wyckoff/market', async (req, res) => {
    const symbol = String(req.query.symbol ?? 'BTCUSDT').trim() || 'BTCUSDT';
    const interval = String(req.query.interval ?? '4h').trim() || '4h';
    const provider = String(req.query.provider ?? 'auto').trim().toLowerCase();

    try {
      const upper = symbol.toUpperCase();
      const isCryptoBinance =
        (upper.endsWith('USDT') || upper.endsWith('BUSD') || upper.endsWith('USDC')) &&
        !upper.includes('=') &&
        !upper.includes('-');

      const result =
        provider === 'binance' || (provider === 'auto' && isCryptoBinance)
          ? await fetchBinanceOhlcv(symbol, interval)
          : await fetchYahooWyckoffOhlcv(symbol, interval);
      res.json(result);
    } catch (err) {
      res.status(502).json({
        error: `No se pudieron descargar datos reales para ${symbol} (${
          err instanceof Error ? err.message : String(err)
        }). Verifica tu conexión o abre un Caso de Estudio / CSV local.`,
        symbol,
        interval,
      });
    }
  });

  app.post('/api/wyckoff/upload-csv', (req, res) => {
    try {
      const csv = String(req.body?.csv ?? '');
      const filename = String(req.body?.filename ?? 'datos.csv');
      const parsed = parseCsvOhlcv(csv, filename);
      res.json(parsed);
    } catch (err) {
      res.status(400).json({ error: err instanceof Error ? err.message : 'Error leyendo CSV' });
    }
  });

  app.get('/api/wyckoff/workspaces', (req, res) => {
    const key = String(req.query.key ?? '').trim();
    if (key) {
      const found = getWorkspaceByKey(key);
      if (!found) {
        res.json({ found: false, payload: null });
        return;
      }
      res.json({ found: true, updated_at: found.updated_at, payload: found.payload });
      return;
    }
    res.json({
      workspaces: listWorkspaces(),
      driveConnected: Boolean(resolveWyckoffDriveFilePath()),
    });
  });

  app.post('/api/wyckoff/workspaces', (req, res) => {
    const key = String(req.body?.key ?? '').trim();
    if (!key) {
      res.status(400).json({ error: 'Falta parámetro key' });
      return;
    }
    const symbol = String(req.body?.symbol ?? 'UNKNOWN');
    const timeframe = String(req.body?.timeframe ?? '1d');
    const payload = (req.body?.payload as Record<string, unknown>) ?? {};
    const saved = upsertWorkspace({ key, symbol, timeframe, payload });
    res.json(saved);
  });

  app.delete('/api/wyckoff/workspaces', (req, res) => {
    const key = String(req.query.key ?? '').trim();
    if (!key) {
      res.status(400).json({ error: 'Falta parámetro key' });
      return;
    }
    res.json(deleteWorkspaceByKey(key));
  });

  app.get('/api/wyckoff/journal', (_req, res) => {
    res.json({
      trades: listJournalEntries(),
      driveConnected: Boolean(resolveWyckoffDriveFilePath()),
    });
  });

  app.post('/api/wyckoff/journal', (req, res) => {
    const body = req.body ?? {};
    const saved = addJournalEntry({
      symbol: String(body.symbol ?? ''),
      timeframe: String(body.timeframe ?? ''),
      direction: body.direction === 'CORTO' ? 'CORTO' : 'LARGO',
      phase: String(body.phase ?? 'Fase C'),
      setup: String(body.setup ?? ''),
      entry: Number(body.entry) || 0,
      stop_loss: Number(body.stop_loss) || 0,
      tp1: Number(body.tp1) || 0,
      tp2: Number(body.tp2) || 0,
      rr_ratio: Number(body.rr_ratio) || 0,
      risk_pct: Number(body.risk_pct) || 1.0,
      position_size: Number(body.position_size) || 0,
      status: String(body.status ?? 'PLANIFICADA'),
      pnl: Number(body.pnl) || 0,
      notes: String(body.notes ?? ''),
    });
    res.json(saved);
  });

  app.delete('/api/wyckoff/journal/:id', (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isFinite(id)) {
      res.status(400).json({ error: 'ID inválido' });
      return;
    }
    res.json(deleteJournalEntry(id));
  });
}
