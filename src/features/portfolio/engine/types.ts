import type { AssetClass } from '../../../types/market';
import type { PortfolioStorageLocation } from '../../../utils/portfolioStorage';

export type PortfolioPositionStatus = 'active' | 'sold';
export type PortfolioPositionSide = 'LONG' | 'SHORT';
export type PortfolioAccountMode = 'manual' | 'paper' | 'live_broker';
export type PortfolioPositionOrigin = 'manual' | 'paper_order' | 'broker_api';
export type PortfolioInputMode = 'shares' | 'amount';
export type PortfolioListFilter = 'all' | 'active' | 'sold';
export type PortfolioBaseCurrency = 'EUR' | 'USD';
export type PortfolioCommissionMode = 'fixed' | 'percent';
export type PortfolioProductCostType = 'standard' | 'etf' | 'bond' | 'fund';
export type PortfolioProductDetectionSource =
  | 'auto_class'
  | 'auto_heuristic'
  | 'manual'
  | 'unclassified';

export interface PortfolioPosition {
  id: string;
  ticker: string;
  assetName: string;
  isin: string;
  currency: string;
  assetClass: AssetClass;
  status: PortfolioPositionStatus;
  inputMode: PortfolioInputMode;
  shares: number;
  isBondPercentQuoted?: boolean;
  nominalAmount?: number;
  couponPct?: number;
  buyPrice: number;
  investedAmount: number;
  grossInvestedAmount?: number;
  commissionMode?: PortfolioCommissionMode;
  commissionInput?: number;
  commissionCurrency?: string;
  commissionFxRateToAsset?: number;
  commissionAmount?: number;
  productCostType?: PortfolioProductCostType;
  productDetectionSource?: PortfolioProductDetectionSource;
  terPct?: number;
  custodyPct?: number;
  entryFeePct?: number;
  entryFeeAmount?: number;
  boughtAt: string; // YYYY-MM-DD
  soldAt?: string; // YYYY-MM-DD
  salePrice?: number;
  saleAmount?: number;
  accruedCouponAtSale?: number;
  includedInTotals: boolean;
  notes?: string;
  positionSide?: PortfolioPositionSide;
  origin?: PortfolioPositionOrigin;
  tradingOrderId?: string;
}

export interface PortfolioProfile {
  id: string;
  name: string;
  description: string;
  pinCode: string; // 4-digit PIN
  baseCurrency: PortfolioBaseCurrency;
  accountMode?: PortfolioAccountMode;
  brokerProvider?: string;
  initialCash?: number;
  cashBalance?: number;
  leverage?: number;
  linkedTradingAccountId?: string;
  createdAt: string;
  updatedAt?: string;
  revision?: number;
  lastSyncedRevision?: number;
  positions: PortfolioPosition[];
  storage?: PortfolioStorageLocation;
  remotePositionsCountHint?: number;
}

export interface EvaluatedPortfolioPosition {
  position: PortfolioPosition;
  isBondPercentQuoted: boolean;
  nominalAmount: number | null;
  couponPct: number;
  livePrice: number;
  effectiveExitOrCurrentPrice: number;
  grossInvested: number;
  upfrontCommission: number;
  upfrontEntryFee: number;
  totalUpfrontCosts: number;
  nativeInvested: number;
  principalMarketValueNative: number;
  annualCouponNative: number;
  accruedCouponNative: number;
  nativeCurrentOrSaleValue: number;
  nativePnL: number;
  pnlPct: number;
  annualOngoingCostPct: number;
  annualOngoingCostNative: number;
  accruedOngoingCostNative: number;
  accruedCustodyCostNative: number;
  daysHeld: number;
  fxRateToBase: number;
  baseInvested: number;
  baseCurrentOrSaleValue: number;
  baseAccruedCoupon: number;
  basePnL: number;
  baseUpfrontCosts: number;
  baseAnnualOngoingCost: number;
  baseAccruedOngoingCost: number;
  weightPct: number | null;
}

export interface PortfolioTotalsBucket {
  count: number;
  invested: number;
  currentValue: number;
  pnl: number;
  pnlPct: number;
  upfrontCosts?: number;
  annualOngoingCost?: number;
  accruedCoupon?: number;
}

export interface PortfolioCurrencyBreakdown {
  currency: string;
  activeCount: number;
  soldCount: number;
  invested: number;
  currentValue: number;
  pnl: number;
}

export interface PortfolioSummaryResult {
  baseCurrency: PortfolioBaseCurrency;
  activeTotals: PortfolioTotalsBucket;
  soldTotals: PortfolioTotalsBucket;
  combinedTotals: PortfolioTotalsBucket;
  evaluatedPositions: EvaluatedPortfolioPosition[];
  currencyBreakdown: PortfolioCurrencyBreakdown[];
}

export interface ActiveEvolutionPoint {
  date: string;
  invested: number;
  marketValue: number;
  pnl: number;
  pnlPct: number;
}

export interface HistoricalPnLPoint {
  label: string;
  date: string;
  ticker: string;
  status: 'sold' | 'active_unrealized';
  tradePnL: number;
  cumulativePnL: number;
  invested: number;
}

export interface DetectedProductCostProfile {
  productType: PortfolioProductCostType;
  detectionSource: PortfolioProductDetectionSource;
  detectionReason: string;
  suggestedTerPct: number;
  suggestedCustodyPct: number;
  suggestedEntryFeePct: number;
}
