import type { AssetClass, AssetProfile, Region } from '../../../types/market';

export interface AssetDiscoverCandidate {
  ticker: string;
  isin: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  sector: string;
  assetClass: AssetClass;
  providerHint?: string;
  terPct?: number;
  quoteUnit?: 'PCT' | 'CURRENCY';
  currentYieldPct?: number | null;
  yieldToMaturityPct?: number | null;
  couponPct?: number | null;
  maturityDate?: string;
  price?: number | null;
  previousClose?: number | null;
  change?: number | null;
  changePercent?: number | null;
  dayHigh?: number | null;
  dayLow?: number | null;
  week52High?: number | null;
  week52Low?: number | null;
  volume?: number | null;
  source?: 'live' | 'catalog';
  fetchedAt?: string;
  onvistaId?: string;
  idNotation?: string;
}

export interface BrokerPlatformDefinition {
  id: string;
  name: string;
  category: 'neobank' | 'broker' | 'bank';
  featured?: boolean;
  country: string;
  tagline: string;
  supportedClasses: AssetClass[];
  defaultKeywords: string[];
  assets: AssetDiscoverCandidate[];
}

export interface AssetGroupPack {
  id: string;
  name: string;
  issuer: string;
  description: string;
  assets: AssetDiscoverCandidate[];
}

export const DISCOVER_ASSET_CLASS_OPTIONS: Array<{
  id: 'Todos' | AssetClass;
  label: string;
}> = [
  { id: 'Todos', label: 'Todos los tipos' },
  { id: 'Acción', label: 'Acciones' },
  { id: 'ETF', label: 'ETFs' },
  { id: 'Fondo de Inversión', label: 'Fondos de Inversión' },
  { id: 'Bono', label: 'Bonos y Renta Fija' },
  { id: 'Cripto', label: 'Criptoactivos' },
  { id: 'Índice', label: 'Índices' },
  { id: 'Divisa', label: 'Divisas' },
  { id: 'Materia Prima', label: 'Materias Primas' },
];

export interface YahooScreenerQuoteRaw {
  symbol?: string;
  shortName?: string;
  longName?: string;
  quoteType?: string;
  exchange?: string;
  fullExchangeName?: string;
  currency?: string;
  regularMarketPrice?: number;
  regularMarketPreviousClose?: number;
  regularMarketChange?: number;
  regularMarketChangePercent?: number;
  regularMarketDayHigh?: number;
  regularMarketDayLow?: number;
  fiftyTwoWeekHigh?: number;
  fiftyTwoWeekLow?: number;
  regularMarketVolume?: number;
  marketCap?: number;
  sectorDisp?: string;
  industryDisp?: string;
  fundFamily?: string;
  netExpenseRatio?: number;
  annualReportExpenseRatio?: number;
  trailingAnnualDividendYield?: number;
  dividendYield?: number;
}

export interface BrokerScreenerQuerySpec {
  quoteType: 'EQUITY' | 'ETF' | 'MUTUALFUND' | 'CRYPTOCURRENCY';
  sortField: string;
  sortType: 'DESC' | 'ASC';
  size: number;
  query: Record<string, unknown>;
  forceAssetClass?: AssetClass;
}

export interface BrokerLiveQueryPlan {
  screenerQueries: BrokerScreenerQuerySpec[];
  searchTerms: string[];
  bondSearchTerms?: string[];
  tvcSovereignTickers?: string[];
}

