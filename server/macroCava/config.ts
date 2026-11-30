import 'dotenv/config';
import path from 'path';
import type { MacroSignalLevel } from './types';

export const FRED_OBSERVATIONS_URL = 'https://api.stlouisfed.org/fred/series/observations';
export const FRED_PUBLIC_CSV_URL = 'https://fred.stlouisfed.org/graph/fredgraph.csv';

export function getFredApiKey(): string {
  return (process.env.FRED_API_KEY || '').trim();
}

export const CACHE_TTL_HOURS = Number(process.env.CACHE_TTL_HOURS) || 4;
export const HISTORY_YEARS = Number(process.env.HISTORY_YEARS) || 6;
export const FRED_REVISION_LOOKBACK_DAYS = 45;
export const YAHOO_INCREMENTAL_LOOKBACK_DAYS = 10;
export const REQUEST_TIMEOUT_MS = 20000;

export function getMacroCachePath(): string {
  return path.resolve(process.cwd(), 'data', 'macro-cava-cache.json');
}

export const FRED_SERIES: Record<string, { name: string; unit: string; frequency: string }> = {
  WALCL: { name: 'Balance Total de la Fed', unit: 'millions_usd', frequency: 'weekly' },
  WTREGEN: { name: 'Cuenta General del Tesoro (TGA)', unit: 'millions_usd', frequency: 'weekly' },
  RRPONTSYD: { name: 'Overnight Reverse Repo (RRP)', unit: 'billions_usd', frequency: 'daily' },
  T10Y2Y: { name: 'Curva de Tipos 10Y - 2Y', unit: 'percent', frequency: 'daily' },
  DGS10: { name: 'Bono del Tesoro 10 Años (FRED)', unit: 'percent', frequency: 'daily' },
  WM2NS: { name: 'Masa Monetaria M2 (EE. UU.)', unit: 'billions_usd', frequency: 'weekly' },
  BAMLH0A0HYM2: { name: 'High Yield Credit Spread (OAS)', unit: 'percent', frequency: 'daily' },
};

export const YAHOO_SERIES: Record<string, { name: string; column: string }> = {
  '^GSPC': { name: 'S&P 500', column: 'sp500' },
  '^MOVE': { name: 'Índice MOVE', column: 'move' },
  '^TNX': { name: 'Bono EE. UU. 10 Años', column: 'tnx' },
  'DX-Y.NYB': { name: 'Índice Dólar (DXY)', column: 'dxy' },
  '^VIX': { name: 'Índice VIX', column: 'vix' },
  'GC=F': { name: 'Oro (Futuros)', column: 'gold' },
  'BTC-USD': { name: 'Bitcoin', column: 'btc' },
};

// Umbrales exactos de docs/cuaderno_cava.md
export const NET_LIQ_DELTA_1W_SESSIONS = 5;
export const NET_LIQ_DELTA_4W_SESSIONS = 20;
export const NET_LIQ_SMA_WINDOW = 20;
export const NET_LIQ_NEUTRAL_BAND_B = 30.0;
export const NET_LIQ_ALERT_DELTA_4W_B = -30.0;

export const MOVE_BULLISH_MAX = 95.0;
export const MOVE_ALERT_MIN = 110.0;
export const MOVE_CRITICAL_SYSTEMIC = 120.0;
export const MOVE_PREVENTIVE_5D_PCT = 10.0;

export const CURVE_DEEP_INVERSION_MAX = -0.2;
export const CURVE_FLAT_UPPER = 0.0;
export const TNX_BEAR_STEEPENING_20D_BPS = 25.0;
export const TNX_STABLE_MAX_20D_BPS = 15.0;

export const M2_YOY_WEEKS = 52;
export const M2_TREND_WEEKS = 4;
export const M2_BULLISH_MIN_PCT = 2.0;
export const M2_ALERT_MAX_PCT = 0.0;

export const HY_BULLISH_MAX_PCT = 3.75;
export const HY_ALERT_MIN_PCT = 4.5;
export const HY_SMA_WINDOW = 20;
export const HY_SPIKE_10D_BPS = 40.0;

export const DXY_BULLISH_MAX = 103.0;
export const DXY_ALERT_MIN = 106.0;
export const VIX_BULLISH_MAX = 16.0;
export const VIX_ALERT_MIN = 22.0;

export const SIGNAL_SCORES: Record<MacroSignalLevel, number> = {
  ALCISTA: 1,
  NEUTRAL: 0,
  ALERTA: -1,
};

export const REGIME_BULLISH_MIN_SCORE = 2;
export const REGIME_DEFENSIVE_MAX_SCORE = -2;
