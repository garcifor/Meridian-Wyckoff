export type WyckoffStructureType =
  | 'accumulation'
  | 'reaccumulation'
  | 'distribution'
  | 'redistribution'
  | 'markup'
  | 'markdown'
  | 'undefined';

export type WyckoffPhase = 'A' | 'B' | 'C' | 'D' | 'E' | 'N/A';

export type WyckoffEventCode =
  | 'PS'
  | 'SC'
  | 'PSY'
  | 'BC'
  | 'AR'
  | 'ST'
  | 'Spring'
  | 'UTAD'
  | 'Test'
  | 'SOS'
  | 'SOW'
  | 'LPS'
  | 'LPSY';

export interface WyckoffEventMarker {
  id: string;
  code: WyckoffEventCode;
  label: string;
  description: string;
  phase: WyckoffPhase;
  barIndex: number;
  time: string;
  price: number;
  position: 'above' | 'below';
  tone: 'bullish' | 'bearish' | 'neutral';
  volumeRatio: number | null;
}

export interface WyckoffVolumeAnomaly {
  barIndex: number;
  time: string;
  price: number;
  kind: 'climax_down' | 'climax_up' | 'absorption' | 'dry_up';
  label: string;
  detail: string;
  volumeRatio: number;
  spreadRatio: number;
}

export interface WyckoffTradingRange {
  startIndex: number;
  endIndex: number;
  startTime: string;
  endTime: string;
  support: number;
  resistance: number;
  midpoint: number;
  height: number;
  widthPct: number;
  durationBars: number;
  touchesSupport: number;
  touchesResistance: number;
}

export interface WyckoffLawsAssessment {
  supplyDemand: {
    bias: 'demand' | 'supply' | 'balanced';
    label: string;
    summary: string;
    upDownVolumeRatio: number | null;
  };
  causeEffect: {
    causeBars: number;
    rangePct: number | null;
    projectedUpsideTarget: number | null;
    projectedDownsideTarget: number | null;
    summary: string;
  };
  effortResult: {
    hasReliableVolume: boolean;
    anomaliesCount: number;
    recentAnomalies: WyckoffVolumeAnomaly[];
    summary: string;
  };
}

export interface WyckoffOperatingZones {
  bias: 'bullish' | 'bearish' | 'neutral';
  idealEntryZone: { low: number; high: number; label: string } | null;
  invalidationPrice: number | null;
  targetPrice: number | null;
  riskRewardRatio: number | null;
  cautionNote: string;
}

export interface WyckoffConfig {
  minBars: number;
  climaxVolumeMultiplier: number;
  absorptionVolumeMultiplier: number;
  dryVolumeMultiplier: number;
  maxFalseBreakPct: number;
}

export type WyckoffActionType =
  | 'buy_entry'
  | 'prepare_buy'
  | 'sell_or_take_profit'
  | 'prepare_sell'
  | 'wait';

export interface WyckoffActionRecommendation {
  action: WyckoffActionType;
  badge: string;
  headline: string;
  summary: string;
  currentPrice: number | null;
  triggerZoneLabel: string;
  triggerPriceLow: number | null;
  triggerPriceHigh: number | null;
  stopLossPrice: number | null;
  takeProfitPrice: number | null;
  upsidePct: number | null;
  downsideRiskPct: number | null;
  steps: string[];
  disclaimer: string;
}

export interface WyckoffAnalysisResult {
  structure: WyckoffStructureType;
  structureLabel: string;
  phase: WyckoffPhase;
  phaseLabel: string;
  confidencePct: number;
  priorTrend: 'up' | 'down' | 'sideways';
  hasReliableVolume: boolean;
  tradingRange: WyckoffTradingRange | null;
  events: WyckoffEventMarker[];
  laws: WyckoffLawsAssessment;
  operatingZones: WyckoffOperatingZones;
  actionRecommendation: WyckoffActionRecommendation;
  reasons: string[];
  nextWatchNote: string;
  barsAnalyzed: number;
}
