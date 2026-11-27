export interface WyckoffCandle {
  time: number; // Unix seconds
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export interface WyckoffEventMeta {
  tag: string;
  name: string;
  phase: 'A' | 'B' | 'C' | 'D' | 'E' | 'CTX';
  side: 'bull' | 'bear' | 'neutral';
  desc: string;
}

export interface CandleSignal {
  sosBar: boolean;
  sowBar: boolean;
  noSupply: boolean;
  noDemand: boolean;
  climax: boolean;
  effortDivergence: boolean;
  controlShift: 'bull' | 'bear' | null;
  effortState: 'harmony' | 'divergence' | 'neutral';
}

export interface CandleSignalsAnalysis {
  signals: CandleSignal[];
  atr: number[];
  vma: number[];
}

export interface WeisWaveBar {
  dir: 'up' | 'down';
  cumVol: number;
  isPeak: boolean;
  waveIndex: number;
}

export interface WeisWaveSegment {
  waveIndex: number;
  startIdx: number;
  endIdx: number;
  startPrice: number;
  endPrice: number;
  dir: 'up' | 'down';
  totalVol: number;
  priceDelta: number;
  barsCount: number;
}

export interface WeisWaveResult {
  bars: WeisWaveBar[];
  waves: WeisWaveSegment[];
}

export interface SotEvent {
  type: 'bull' | 'bear';
  idx: number;
  price: number;
  points: Array<{ idx: number; price: number }>;
  volMode: string;
}

export interface VolumeProfileBin {
  priceLow: number;
  priceHigh: number;
  priceMid: number;
  volume: number;
  bullVol: number;
  bearVol: number;
  inValueArea: boolean;
}

export interface VolumeProfileResult {
  bins: VolumeProfileBin[];
  maxBinVol: number;
  totalVol: number;
  vpoc: number;
  vpocIdx: number;
  vah: number;
  val: number;
  startIdx: number;
  endIdx: number;
}

export type VwapMode = 'weekly' | 'monthly' | 'session' | 'all';

export interface PnFColumn {
  type: 'X' | 'O';
  startBox: number;
  endBox: number;
  startIdx: number;
  endIdx: number;
  time: number;
}

export interface PnFResult {
  columns: PnFColumn[];
  boxSize: number;
  reversal: number;
}

export interface PnFProjection {
  columnsCount: number;
  move: number;
  classicTarget: number;
  moderateTarget: number;
}

export interface PnFTargetOverlay {
  label: string;
  price: number;
}

export type WyckoffDrawingTool =
  | 'cursor'
  | 'range'
  | 'channel'
  | 'phase'
  | 'event'
  | 'choch'
  | 'liquidity'
  | 'hline'
  | 'trendline'
  | 'scenario';

export type WyckoffDrawing =
  | { id: string; type: 'range'; startIdx: number; endIdx: number; top: number; bottom: number }
  | { id: string; type: 'choch'; startIdx: number; endIdx: number; top: number; bottom: number }
  | {
      id: string;
      type: 'liquidity';
      startIdx: number;
      endIdx: number;
      top: number;
      bottom: number;
      reached?: boolean;
    }
  | {
      id: string;
      type: 'channel';
      idx1: number;
      price1: number;
      idx2: number;
      price2: number;
      offsetPrice?: number;
    }
  | { id: string; type: 'phase'; idx: number; label: string }
  | { id: string; type: 'event'; idx: number; price: number; pos: 'high' | 'low'; tag: string }
  | { id: string; type: 'hline'; price: number; label?: string; color?: string }
  | { id: string; type: 'trendline'; idx1: number; price1: number; idx2: number; price2: number }
  | { id: string; type: 'scenario'; idx1: number; price1: number; idx2: number; price2: number };

export interface WyckoffOverlaysState {
  volumeProfile: boolean;
  weisWave: boolean;
  vwap: boolean;
  vsaSignals: boolean;
  bogomazov: boolean;
  sot: boolean;
  cleanLevelsOnly: boolean;
}

export interface TradeOverlayState {
  active: boolean;
  dir: 'LARGO' | 'CORTO';
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
}

export interface RangeFootprints {
  barsInRange: number;
  volChangePct: number;
  volSpikes: number;
  volBias: -1 | 0 | 1;
  volSummary: string;
  weisUpPct: number;
  weisBias: -1 | 0 | 1;
  weisSummary: string;
  spreadRatio: number;
  topBreaks: number;
  bottomBreaks: number;
  pricePosPct: number;
}

export type WyckoffBias = 'comprador' | 'vendedor' | 'neutral';
export type WyckoffStructureType =
  | 'acumulacion'
  | 'reacumulacion'
  | 'distribucion'
  | 'redistribucion'
  | 'tendencia_alcista'
  | 'tendencia_bajista'
  | 'aleatorio';
export type WyckoffPhaseLetter = 'A' | 'B' | 'C' | 'D' | 'E';
export type UserPositionState = 'NONE' | 'LONG' | 'SHORT';

export interface ClueScores {
  clue1: number;
  clue2: number;
  clue3: number;
  clue4: number;
  clue5: number;
  clue6: number;
}

export interface WyckoffContextState {
  htf: string;
  bias: WyckoffBias;
  structure: WyckoffStructureType;
  phase: WyckoffPhaseLetter;
  scenarioPrimary: string;
  scenarioAlt: string;
  clueScores: ClueScores;
}

export interface WyckoffCopilotVerdict {
  action:
    | 'ENTRAR_LARGO'
    | 'ENTRAR_CORTO'
    | 'ESPERAR'
    | 'SALIR'
    | 'SALIR_PARCIAL'
    | 'PROTEGER'
    | 'MANTENER'
    | 'NO_OPERAR';
  badge: string;
  tone: 'bull' | 'bear' | 'warn' | 'neutral';
  confidence: 'ALTA' | 'MEDIA' | 'BAJA';
  headline: string;
  nextStep: string;
}

export interface WyckoffTradePlan {
  dir: 'LARGO' | 'CORTO';
  setup: string;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  rr1: number;
  rr2: number;
}

export interface WyckoffDetectedRange {
  priorDir: 'up' | 'down';
  stopWaveIdx: number;
  stopIdx: number;
  arIdx: number;
  startIdx: number;
  endIdx: number;
  top: number;
  bottom: number;
  height: number;
  breakoutDir: 'up' | 'down' | null;
  breakoutIdx: number | null;
  barsAfter: number;
  containRatio: number;
  isManualRange?: boolean;
  isWeakFallback?: boolean;
}

export interface AutoAnalyzeResult {
  ok: boolean;
  mode: 'auto' | 'guided';
  usedManualRange?: boolean;
  verdict: WyckoffCopilotVerdict;
  reasons: string[];
  macro?: { bias: WyckoffBias; tfLabel: string; summary: string };
  context?: WyckoffContextState;
  detected?: {
    bias: WyckoffBias;
    structure: WyckoffStructureType;
    phase: WyckoffPhaseLetter;
  };
  range?: WyckoffDetectedRange | null;
  vpoc?: number;
  totalScore?: number;
  tradePlan?: WyckoffTradePlan | null;
  drawings: WyckoffDrawing[];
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

export interface WyckoffCurrentAsset {
  key: string;
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  timeframe: string;
  provider: 'binance' | 'yahoo' | 'auto';
  decimals: number;
  source: string;
  isLive: boolean;
  description: string;
  suggestedAnnotations: WyckoffSuggestedAnnotations | null;
}

export interface WyckoffCatalogItem {
  symbol: string;
  name: string;
  category: string;
  provider: 'binance' | 'yahoo' | 'auto';
  exchange: string;
  defaultTf: string;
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

export interface TradeCalcInputs {
  dir: 'LARGO' | 'CORTO';
  setup: string;
  capital: number;
  riskPct: number;
  entry: string;
  sl: string;
  tp1: string;
  tp2: string;
  partialPct: number;
  pointVal: number;
  notes: string;
}
