export type AssetClass =
  | 'Acción'
  | 'ETF'
  | 'Índice'
  | 'Bono'
  | 'Fondo de Inversión'
  | 'Divisa'
  | 'Materia Prima'
  | 'Cripto';

export type Region =
  | 'Norteamérica'
  | 'Europa'
  | 'Asia-Pacífico'
  | 'Latinoamérica'
  | 'Global';

export interface OHLCVBar {
  time: string; // YYYY-MM-DD
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface QuarterlyFinancial {
  period: string;
  revenue: number; // in billions of currency
  netIncome: number; // in billions of currency
}

export interface FundamentalMetrics {
  marketCap: number | null; // in currency units
  peRatio: number | null;
  forwardPe: number | null;
  pegRatio: number | null;
  pbRatio: number | null;
  psRatio: number | null;
  evToEbitda: number | null;
  roe: number | null; // percentage e.g. 28.4
  roa: number | null; // percentage
  operatingMargin: number | null; // percentage
  netMargin: number | null; // percentage
  revenueGrowthYoY: number | null; // percentage
  epsGrowthYoY: number | null; // percentage
  debtToEquity: number | null; // ratio e.g. 1.45
  currentRatio: number | null;
  freeCashFlow: number | null; // in currency units
  dividendYield: number | null; // percentage
  dividendRate?: number | null; // annual dividend per share in currency
  currentYieldPct?: number | null; // bond current yield (annual coupon / clean price %)
  yieldToMaturityPct?: number | null; // bond yield to maturity (TIR %)
  couponPct?: number | null; // annual nominal coupon rate %
  maturityDate?: string; // bond maturity date YYYY-MM-DD
  payoutRatio: number | null; // percentage
  eps: number | null;
  targetPrice: number | null;
  targetHigh?: number | null;
  targetLow?: number | null;
  analystCount?: number | null;
  recommendationMean?: number | null; // 1.0 (Strong Buy) to 5.0 (Strong Sell)
  consensusBreakdown?: {
    strongBuy: number;
    buy: number;
    hold: number;
    sell: number;
    strongSell: number;
  } | null;
  analystRating:
    | 'Compra Fuerte'
    | 'Compra'
    | 'Mantener'
    | 'Infraponderar'
    | 'Venta'
    | 'Venta Fuerte'
    | 'Neutral';
  nextEarningsDate?: string;
  quarterlyFinancials: QuarterlyFinancial[];
  // Optional macro / non-equity fields
  macroLabel?: string;
  macroNote?: string;
}

export interface AssetProfile {
  id: string;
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
  price: number;
  previousClose: number;
  change: number;
  changePercent: number;
  dayHigh: number;
  dayLow: number;
  week52High: number;
  week52Low: number;
  volume: number;
  avgVolume: number;
  fundamentals: FundamentalMetrics;
  history: OHLCVBar[];
  intradayHistory?: OHLCVBar[];
  exchangeTimezone?: string;
  marketTime?: string;
  lastUpdatedAt?: string;
  quoteUnit?: 'PCT' | 'CURRENCY';
  isCustom?: boolean;
  dataSource?: 'live' | 'catalog' | 'custom';
}

export interface FavoriteAsset {
  isin: string;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  assetClass: AssetClass;
  sector: string;
  addedAt: string;
  notes?: string;
  isCustom?: boolean;
  isPreferred?: boolean;
}

export type AlertConditionType =
  | 'price_above'
  | 'price_below'
  | 'change_pct_above'
  | 'change_pct_below'
  | 'rsi_above'
  | 'rsi_below'
  | 'sma_cross_bullish'
  | 'sma_cross_bearish'
  | 'pe_below';

export type AlertFrequency = 'once' | 'recurring';
export type AlertStatus = 'active' | 'triggered' | 'paused';

export interface PriceAlert {
  id: string;
  assetTicker: string;
  assetIsin: string;
  assetName: string;
  currency: string;
  condition: AlertConditionType;
  threshold: number;
  frequency: AlertFrequency;
  status: AlertStatus;
  note: string;
  createdAt: string;
  triggeredAt?: string;
  triggeredValue?: number;
  triggeredMessage?: string;
}

export type TechnicalSignalLabel =
  | 'Compra Fuerte'
  | 'Compra'
  | 'Neutral'
  | 'Venta'
  | 'Venta Fuerte';

export interface TechnicalSummary {
  rsi14: number | null;
  rsiSignal: 'Sobrecompra' | 'Sobreventa' | 'Neutral';
  stochK: number | null;
  stochD: number | null;
  stochSignal: 'Sobrecompra' | 'Sobreventa' | 'Neutral';
  macdLine: number | null;
  macdSignalLine: number | null;
  macdHistogram: number | null;
  macdTrend: 'Alcista' | 'Bajista' | 'Neutral';
  sma20: number | null;
  sma50: number | null;
  ema200: number | null;
  bbUpper: number | null;
  bbMiddle: number | null;
  bbLower: number | null;
  atr14: number | null;
  pivots: {
    s2: number;
    s1: number;
    pivot: number;
    r1: number;
    r2: number;
  };
  buyCount: number;
  neutralCount: number;
  sellCount: number;
  overallSignal: TechnicalSignalLabel;
}

export type CandleInterval =
  | '1s'
  | '5s'
  | '15s'
  | '30s'
  | '1m'
  | '2m'
  | '5m'
  | '10m'
  | '15m'
  | '30m'
  | '1h'
  | '2h'
  | '4h'
  | '1d'
  | '1wk'
  | '1mo'
  | '3mo'
  | '1y';

export type ChartPeriod =
  | '1H'
  | '4H'
  | '1D'
  | '2D'
  | '5D'
  | '2S'
  | '1M'
  | '3M'
  | '6M'
  | 'YTD'
  | '1A'
  | '2A'
  | '3A'
  | '5A'
  | '10A'
  | 'Todo';

export interface SupportResistanceLevel {
  id: string;
  label: string;
  price: number;
  kind: 'support' | 'resistance';
  touches: number;
  isManual?: boolean;
}

export interface MarketEquivalentCandidate {
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  sector: string;
  assetClass: AssetClass;
  isin?: string;
  equivalenceType: 'direct_listing' | 'sector_peer' | 'market_benchmark';
  reason: string;
}
