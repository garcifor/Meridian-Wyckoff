import type { AssetProfile, FundamentalMetrics, OHLCVBar } from '../../types/market';
import type { AssetDiscoverCandidate } from '../../utils/brokerCatalog';

export interface HealthResponse {
  status: 'ok';
  timestamp: string;
}

export interface MarketSearchItem {
  isin: string;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: AssetProfile['region'];
  currency: string;
  sector: string;
  assetClass: AssetProfile['assetClass'];
  price: number | null;
  changePercent: number | null;
  source: 'catalog' | 'live';
}

export interface MarketSearchResponse {
  results: MarketSearchItem[];
}

export interface MarketDiscoverResponse {
  mode: string;
  providerLabel: string;
  assetClass: 'Todos' | AssetProfile['assetClass'];
  fetchedAt: string;
  liveCount: number;
  totalCount: number;
  totalAvailable: number;
  page: number;
  hasMore: boolean;
  results: AssetDiscoverCandidate[];
}

export interface MarketEquivalentItem {
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: AssetProfile['region'];
  currency: string;
  sector: string;
  assetClass: AssetProfile['assetClass'];
  equivalenceType: 'direct_listing';
  reason: string;
}

export interface MarketEquivalentResponse {
  equivalents: MarketEquivalentItem[];
}

export interface MarketQuoteSummary {
  source: 'live' | 'catalog';
  ticker: string;
  currency: string;
  exchange: string;
  quoteUnit?: 'PCT' | 'CURRENCY';
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  week52High: number;
  week52Low: number;
  volume: number;
  fundamentals?: Partial<FundamentalMetrics> | null;
}

export interface MarketQuotesBatchResponse {
  quotes: Record<string, MarketQuoteSummary>;
  fetchedAt: string;
}

export interface MarketFullQuoteResponse extends MarketQuoteSummary {
  exchangeTimezone?: string;
  marketTime?: string;
  fetchedAt?: string;
  history: OHLCVBar[];
  intradayHistory: OHLCVBar[];
}

export interface MarketCandlesResponse {
  source: 'live';
  ticker: string;
  range: string;
  interval: string;
  currency: string;
  exchange: string;
  exchangeTimezone: string;
  marketTime: string;
  price: number;
  bars: OHLCVBar[];
}
