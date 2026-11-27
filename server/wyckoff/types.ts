export interface WyckoffCandle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface WyckoffAssetCatalogItem {
  symbol: string;
  name: string;
  category: string;
  provider: 'binance' | 'yahoo' | 'auto';
  exchange: string;
  defaultTf: string;
}

export interface WyckoffSuggestedAnnotations {
  range?: {
    startIdx: number;
    endIdx: number;
    top: number;
    bottom: number;
    type?: 'accumulation' | 'distribution';
  };
  phases?: Array<{ label: string; idx: number }>;
  events?: Array<{ idx: number; tag: string; pos: 'high' | 'low' }>;
}

export interface WyckoffPreset {
  id: string;
  symbol: string;
  name: string;
  timeframe: string;
  category: string;
  description: string;
  decimals: number;
  candles: WyckoffCandle[];
  suggested_annotations?: WyckoffSuggestedAnnotations;
}

export interface WyckoffPresetSummary {
  id: string;
  symbol: string;
  name: string;
  timeframe: string;
  category: string;
  description: string;
  bars: number;
}

export interface WyckoffMarketResponse {
  symbol: string;
  name: string;
  exchange?: string;
  currency?: string;
  timeframe: string;
  provider?: 'binance' | 'yahoo' | 'auto';
  source: string;
  isLive: boolean;
  decimals: number;
  candles: WyckoffCandle[];
  description?: string;
  suggested_annotations?: WyckoffSuggestedAnnotations;
}

export interface WyckoffWorkspaceSummary {
  key: string;
  symbol: string;
  timeframe: string;
  updated_at: string;
  name: string;
  exchange: string;
  provider: string;
  source: string;
}

export interface WyckoffWorkspaceStored {
  key: string;
  symbol: string;
  timeframe: string;
  updated_at: string;
  payload: Record<string, unknown>;
}

export interface WyckoffJournalEntry {
  id: number;
  created_at: string;
  symbol: string;
  timeframe: string;
  direction: 'LARGO' | 'CORTO';
  phase: string;
  setup: string;
  entry: number;
  stop_loss: number;
  tp1: number;
  tp2: number;
  rr_ratio: number;
  risk_pct: number;
  position_size: number;
  status: string;
  pnl: number;
  notes: string;
}
