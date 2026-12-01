import { fetchWithTimeout } from '../httpClient';
import { getYahooSession } from '../providers/yahoo';

export interface LiveBookQuote {
  symbol: string;
  price: number;
  bid: number;
  ask: number;
  spread: number;
  spreadPct: number;
  bidSize?: number;
  askSize?: number;
  previousClose?: number;
  changePct?: number;
  marketState?: string;
  bidAskSource: 'real' | 'estimated';
  provider: 'binance' | 'yahoo';
  timestamp: string;
}

function toBinancePairIfCrypto(symbol: string): string | null {
  const upper = symbol.trim().toUpperCase();
  if (/^[A-Z0-9]{2,12}(USDT|BUSD|USDC)$/.test(upper) && !upper.includes('-')) {
    return upper;
  }
  const m = upper.match(/^([A-Z0-9]{2,10})-USD$/);
  if (m) {
    return `${m[1]}USDT`;
  }
  return null;
}

async function fetchBinanceBookQuote(
  originalSymbol: string,
  binancePair: string
): Promise<LiveBookQuote | null> {
  try {
    const [bookRes, statsRes] = await Promise.all([
      fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/bookTicker?symbol=${encodeURIComponent(binancePair)}`,
        4500
      ),
      fetchWithTimeout(
        `https://api.binance.com/api/v3/ticker/24hr?symbol=${encodeURIComponent(binancePair)}`,
        4500
      ),
    ]);
    if (!bookRes.ok) return null;
    const book = (await bookRes.json()) as {
      bidPrice?: string;
      askPrice?: string;
      bidQty?: string;
      askQty?: string;
    };
    const bid = Number(book.bidPrice);
    const ask = Number(book.askPrice);
    if (!Number.isFinite(bid) || !Number.isFinite(ask) || bid <= 0 || ask <= 0) {
      return null;
    }

    let lastPrice = (bid + ask) / 2;
    let changePct: number | undefined;
    let prevClose: number | undefined;

    if (statsRes.ok) {
      const st = (await statsRes.json()) as {
        lastPrice?: string;
        priceChangePercent?: string;
        prevClosePrice?: string;
      };
      const lp = Number(st.lastPrice);
      if (Number.isFinite(lp) && lp > 0) lastPrice = lp;
      const cp = Number(st.priceChangePercent);
      if (Number.isFinite(cp)) changePct = Number(cp.toFixed(2));
      const pc = Number(st.prevClosePrice);
      if (Number.isFinite(pc) && pc > 0) prevClose = pc;
    }

    const spread = Math.max(0, ask - bid);
    const spreadPct = lastPrice > 0 ? Number(((spread / lastPrice) * 100).toFixed(4)) : 0;

    return {
      symbol: originalSymbol.toUpperCase(),
      price: lastPrice,
      bid,
      ask,
      spread,
      spreadPct,
      bidSize: Number(book.bidQty) || undefined,
      askSize: Number(book.askQty) || undefined,
      previousClose: prevClose,
      changePct,
      marketState: 'REGULAR',
      bidAskSource: 'real',
      provider: 'binance',
      timestamp: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

function buildEstimatedBidAsk(price: number): { bid: number; ask: number } {
  const halfSpread = Math.max(price * 0.0002, price >= 100 ? 0.01 : 0.001);
  return {
    bid: Number((price - halfSpread).toFixed(price >= 100 ? 2 : 4)),
    ask: Number((price + halfSpread).toFixed(price >= 100 ? 2 : 4)),
  };
}

async function fetchYahooBookQuote(symbol: string): Promise<LiveBookQuote | null> {
  const upper = symbol.trim().toUpperCase();
  try {
    const session = await getYahooSession();
    if (session) {
      const url = `https://query1.finance.yahoo.com/v7/finance/quote?symbols=${encodeURIComponent(
        upper
      )}&crumb=${encodeURIComponent(session.crumb)}`;
      const res = await fetchWithTimeout(url, 4500, {
        Cookie: session.cookie,
        Accept: 'application/json',
      });
      if (res.ok) {
        const json = (await res.json()) as {
          quoteResponse?: {
            result?: Array<{
              regularMarketPrice?: number;
              postMarketPrice?: number;
              preMarketPrice?: number;
              regularMarketPreviousClose?: number;
              regularMarketChangePercent?: number;
              bid?: number;
              ask?: number;
              bidSize?: number;
              askSize?: number;
              marketState?: string;
            }>;
          };
        };
        const q = json.quoteResponse?.result?.[0];
        const price =
          q?.regularMarketPrice ?? q?.postMarketPrice ?? q?.preMarketPrice;
        if (q && typeof price === 'number' && Number.isFinite(price) && price > 0) {
          const hasRealBidAsk =
            typeof q.bid === 'number' &&
            typeof q.ask === 'number' &&
            Number.isFinite(q.bid) &&
            Number.isFinite(q.ask) &&
            q.bid > 0 &&
            q.ask > 0 &&
            q.ask >= q.bid;

          const { bid, ask } = hasRealBidAsk
            ? { bid: q.bid!, ask: q.ask! }
            : buildEstimatedBidAsk(price);

          const spread = Math.max(0, ask - bid);
          const spreadPct = price > 0 ? Number(((spread / price) * 100).toFixed(4)) : 0;

          return {
            symbol: upper,
            price,
            bid,
            ask,
            spread,
            spreadPct,
            bidSize: hasRealBidAsk ? q.bidSize : undefined,
            askSize: hasRealBidAsk ? q.askSize : undefined,
            previousClose: q.regularMarketPreviousClose,
            changePct:
              typeof q.regularMarketChangePercent === 'number'
                ? Number(q.regularMarketChangePercent.toFixed(2))
                : undefined,
            marketState: q.marketState,
            bidAskSource: hasRealBidAsk ? 'real' : 'estimated',
            provider: 'yahoo',
            timestamp: new Date().toISOString(),
          };
        }
      }
    }
  } catch {
    // Fallback to v8 chart meta below
  }

  // Fallback ligero a Yahoo v8 chart meta
  try {
    const res = await fetchWithTimeout(
      `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
        upper
      )}?range=1d&interval=1m`,
      4500
    );
    if (!res.ok) return null;
    const json = (await res.json()) as {
      chart?: {
        result?: Array<{
          meta?: {
            regularMarketPrice?: number;
            chartPreviousClose?: number;
            previousClose?: number;
          };
        }>;
      };
    };
    const meta = json.chart?.result?.[0]?.meta;
    const price = meta?.regularMarketPrice;
    if (typeof price !== 'number' || !Number.isFinite(price) || price <= 0) return null;
    const prev = meta?.previousClose ?? meta?.chartPreviousClose;
    const changePct =
      prev && prev > 0 ? Number((((price - prev) / prev) * 100).toFixed(2)) : undefined;
    const { bid, ask } = buildEstimatedBidAsk(price);
    const spread = Math.max(0, ask - bid);
    return {
      symbol: upper,
      price,
      bid,
      ask,
      spread,
      spreadPct: Number(((spread / price) * 100).toFixed(4)),
      previousClose: prev,
      changePct,
      bidAskSource: 'estimated',
      provider: 'yahoo',
      timestamp: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export async function fetchLiveBookQuote(symbol: string): Promise<LiveBookQuote | null> {
  const clean = symbol.trim().toUpperCase();
  if (!clean) return null;

  const binancePair = toBinancePairIfCrypto(clean);
  if (binancePair) {
    const bq = await fetchBinanceBookQuote(clean, binancePair);
    if (bq) return bq;
  }
  return fetchYahooBookQuote(clean);
}
