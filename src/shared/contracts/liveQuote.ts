export interface SharedLiveQuote {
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

export function normalizeQuoteSyncKey(symbol: string): string {
  const upper = (symbol || '').trim().toUpperCase();
  if (!upper) return '';
  if (/^[A-Z0-9]{2,12}(USDT|BUSD|USDC)$/.test(upper) && !upper.includes('-')) {
    return upper.replace(/(USDT|BUSD|USDC)$/, '-USD');
  }
  return upper;
}

export function isSameSyncedAsset(symA: string | undefined | null, symB: string | undefined | null): boolean {
  if (!symA || !symB) return false;
  return normalizeQuoteSyncKey(symA) === normalizeQuoteSyncKey(symB);
}

export function applyLiveQuoteToLastCandle<
  T extends { open: number; high: number; low: number; close: number }
>(candles: T[], price: number): T[] {
  if (!candles.length || !Number.isFinite(price) || price <= 0) return candles;
  const last = candles[candles.length - 1];
  const nextHigh = Math.max(last.high, price);
  const nextLow = Math.min(last.low, price);
  if (last.close === price && last.high === nextHigh && last.low === nextLow) {
    return candles;
  }
  const copy = candles.slice();
  copy[copy.length - 1] = {
    ...last,
    close: price,
    high: nextHigh,
    low: nextLow,
  };
  return copy;
}
