export type MacroSignalLevel = 'ALCISTA' | 'NEUTRAL' | 'ALERTA';

export interface MacroMetricItem {
  label: string;
  value: number | null;
  prefix?: string;
  suffix?: string;
  signed: boolean;
  invert_color?: boolean;
}

export interface MacroSparklinePoint {
  date: string;
  value: number | null;
}

export interface MacroIndicatorCard {
  id: string;
  category: 'pillar' | 'macro' | 'reference';
  is_pillar: boolean;
  title: string;
  subtitle: string;
  ticker: string;
  source: string;
  value: number | null;
  unit: string;
  prefix?: string;
  decimals: number;
  signal: MacroSignalLevel;
  reason: string;
  warnings: string[];
  threshold_hint: string;
  metrics: MacroMetricItem[];
  sparkline: MacroSparklinePoint[];
}

export interface MacroPillarScore {
  id: string;
  name: string;
  signal: MacroSignalLevel;
  points: number;
}

export interface MacroRegimeDetail {
  regime: MacroSignalLevel;
  title: string;
  short_label: string;
  color: 'green' | 'amber' | 'red';
  score: number;
  max_score: number;
  min_score: number;
  interpretation: string;
  pillars: MacroPillarScore[];
}

export interface MacroSignalsSummary {
  as_of_date: string;
  regime: MacroSignalLevel;
  score: number;
  variables: {
    net_liquidity_billions: number | null;
    net_liquidity_4w_change: number | null;
    net_liquidity_signal: MacroSignalLevel;
    move_index: number | null;
    move_signal: MacroSignalLevel;
    yield_curve_10y2y: number | null;
    yield_curve_signal: MacroSignalLevel;
    m2_yoy_pct: number | null;
    hy_spread_pct: number | null;
    dxy: number | null;
  };
  backtest_flags: {
    macro_risk_on: boolean;
    liquidity_expanding: boolean;
    bond_stress_safe: boolean;
  };
}

export interface NetLiquidityComponents {
  as_of_date: string;
  walcl_billions: number | null;
  tga_billions: number | null;
  rrp_billions: number | null;
  net_liquidity_billions: number | null;
  liq_sma_20: number | null;
  liq_delta_1w: number | null;
  liq_delta_4w: number | null;
  signal: MacroSignalLevel;
  formula: string;
}

export interface MacroChartPoint {
  date: string;
  net_liquidity: number | null;
  liq_sma_20: number | null;
  walcl_b: number | null;
  tga_b: number | null;
  rrp_b: number | null;
  sp500: number | null;
  move: number | null;
  hy_spread: number | null;
  t10y2y: number | null;
  tnx: number | null;
  m2_yoy: number | null;
  dxy: number | null;
  vix: number | null;
  gold: number | null;
  btc: number | null;
}

export interface SeriesFreshnessEntry {
  source: string;
  last_updated: string;
  last_obs_date: string | null;
}

export interface MacroDashboardMetadata {
  cache_hit: boolean;
  last_updated: string;
  cache_path: string;
  warnings: string[];
  series_freshness: Record<string, SeriesFreshnessEntry>;
}

export interface MacroDashboardResponse {
  signals_summary: MacroSignalsSummary;
  regime_detail: MacroRegimeDetail;
  net_liquidity_components: NetLiquidityComponents;
  indicators: MacroIndicatorCard[];
  chart_series: MacroChartPoint[];
  metadata: MacroDashboardMetadata;
}

export interface DateValuePoint {
  date: string; // YYYY-MM-DD
  value: number;
}

export interface AlignedMacroRow {
  date: string;
  walcl: number | null;
  wtregen: number | null;
  rrpontsyd: number | null;
  t10y2y: number | null;
  dgs10: number | null;
  wm2ns: number | null;
  hy_spread: number | null;
  sp500: number | null;
  move: number | null;
  tnx: number | null;
  dxy: number | null;
  vix: number | null;
  gold: number | null;
  btc: number | null;

  // Derived metrics
  walcl_b: number | null;
  tga_b: number | null;
  rrp_b: number | null;
  net_liquidity: number | null;
  liq_delta_1w: number | null;
  liq_delta_4w: number | null;
  liq_sma_20: number | null;
  liq_vs_sma20: number | null;
  move_pct_5d: number | null;
  move_delta_5d: number | null;
  move_delta_20d: number | null;
  t10y2y_change_5d_bps: number | null;
  t10y2y_change_20d: number | null;
  t10y2y_change_20d_bps: number | null;
  tnx_change_5d_bps: number | null;
  tnx_change_20d_bps: number | null;
  m2_yoy: number | null;
  m2_yoy_4w_change: number | null;
  hy_sma_20: number | null;
  hy_change_5d_bps: number | null;
  hy_change_10d_bps: number | null;
  hy_change_20d_bps: number | null;
  sp500_pct_1d: number | null;
  sp500_pct_5d: number | null;
  sp500_pct_20d: number | null;
  sp500_sma_20: number | null;
  sp500_sma_50: number | null;
  dxy_sma_20: number | null;
  dxy_pct_5d: number | null;
  dxy_pct_20d: number | null;
  vix_delta_5d: number | null;
  vix_delta_20d: number | null;
  gold_pct_5d: number | null;
  gold_pct_20d: number | null;
  gold_sma_20: number | null;
  btc_pct_5d: number | null;
  btc_pct_20d: number | null;
  btc_sma_20: number | null;
}
