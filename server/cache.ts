import type { FundamentalMetrics, OHLCVBar } from '../src/types/market';
import type {
  MarketCandlesResponse,
  MarketFullQuoteResponse,
  MarketQuoteSummary,
} from '../src/shared/contracts/marketApi';

export interface CachedEntry<T> {
  expiresAt: number;
  data: T;
}

export class TtlCache<T> {
  private readonly store = new Map<string, CachedEntry<T>>();

  getFresh(key: string): T | undefined {
    const entry = this.store.get(key);
    if (!entry) return undefined;
    if (entry.expiresAt <= Date.now()) {
      this.store.delete(key);
      return undefined;
    }
    return entry.data;
  }

  getEntry(key: string): CachedEntry<T> | undefined {
    return this.store.get(key);
  }

  set(key: string, data: T, ttlMs: number): void {
    this.store.set(key, {
      expiresAt: Date.now() + ttlMs,
      data,
    });
  }
}

export const fullQuoteCache = new TtlCache<MarketFullQuoteResponse>();
export const candlesCache = new TtlCache<MarketCandlesResponse>();
export const summaryQuoteCache = new TtlCache<MarketQuoteSummary>();
export const fundamentalsCache = new TtlCache<Partial<FundamentalMetrics> | null>();
export const tvcBenchmarkHistoryCache = new TtlCache<OHLCVBar[]>();
