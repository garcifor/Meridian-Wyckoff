import {
  HY_SMA_WINDOW,
  M2_TREND_WEEKS,
  M2_YOY_WEEKS,
  NET_LIQ_DELTA_1W_SESSIONS,
  NET_LIQ_DELTA_4W_SESSIONS,
  NET_LIQ_SMA_WINDOW,
} from './config';
import type {
  AlignedMacroRow,
  DateValuePoint,
  MacroChartPoint,
  MacroSparklinePoint,
} from './types';

export function safeFloat(value: number | null | undefined, decimals = 2): number | null {
  if (value === null || value === undefined || !Number.isFinite(value)) return null;
  const f = Math.pow(10, decimals);
  return Math.round(value * f) / f;
}

/**
 * Forward-fills a sorted (date -> value) series onto masterDates using union + ffill semantics.
 */
export function forwardFillOntoDates(
  series: DateValuePoint[],
  masterDates: string[]
): Array<number | null> {
  if (!series.length) return masterDates.map(() => null);
  const sorted = [...series].sort((a, b) => a.date.localeCompare(b.date));
  const out = new Array<number | null>(masterDates.length).fill(null);

  let sIdx = 0;
  let lastVal: number | null = null;
  for (let i = 0; i < masterDates.length; i++) {
    const target = masterDates[i];
    while (sIdx < sorted.length && sorted[sIdx].date <= target) {
      lastVal = sorted[sIdx].value;
      sIdx++;
    }
    out[i] = lastVal;
  }
  return out;
}

function addDaysIso(dateStr: string, days: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + days));
  return dt.toISOString().slice(0, 10);
}

/**
 * Maps a YYYY-MM-DD date to the next/same Monday (pandas resample('W-MON') right-labeled bin).
 */
function toMondayBucket(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay(); // 0=Sun, 1=Mon, ... 6=Sat
  const offset = (1 - dow + 7) % 7;
  return addDaysIso(dateStr, offset);
}

/**
 * Exact port of _compute_m2_yoy_aligned:
 * Resamples WM2NS onto a weekly Monday grid (W-MON), forward-fills missing weeks,
 * computes 52-week YoY (%) and 4-week change in YoY (pp), then forward-fills to masterDates.
 */
export function computeM2YoYAligned(
  rawWm2ns: DateValuePoint[],
  masterDates: string[]
): { m2Yoy: Array<number | null>; m2Yoy4wChange: Array<number | null> } {
  if (!rawWm2ns.length || !masterDates.length) {
    return {
      m2Yoy: masterDates.map(() => null),
      m2Yoy4wChange: masterDates.map(() => null),
    };
  }

  const sorted = [...rawWm2ns].sort((a, b) => a.date.localeCompare(b.date));
  const bucketMap = new Map<string, number>();
  for (const pt of sorted) {
    bucketMap.set(toMondayBucket(pt.date), pt.value);
  }

  const bucketKeys = Array.from(bucketMap.keys()).sort();
  const firstMonday = bucketKeys[0];
  const lastMonday = bucketKeys[bucketKeys.length - 1];

  const weeklyDates: string[] = [];
  const weeklyVals: number[] = [];
  let cur = firstMonday;
  let lastVal = bucketMap.get(firstMonday)!;
  while (cur <= lastMonday) {
    const v = bucketMap.get(cur);
    if (v !== undefined) lastVal = v;
    weeklyDates.push(cur);
    weeklyVals.push(lastVal);
    cur = addDaysIso(cur, 7);
  }

  const yoyPts: DateValuePoint[] = [];
  const yoyArr: Array<number | null> = weeklyVals.map((val, i) => {
    if (i < M2_YOY_WEEKS) return null;
    const prev = weeklyVals[i - M2_YOY_WEEKS];
    if (!prev || prev === 0) return null;
    const pct = (val / prev - 1) * 100;
    yoyPts.push({ date: weeklyDates[i], value: pct });
    return pct;
  });

  const yoy4wPts: DateValuePoint[] = [];
  for (let i = M2_TREND_WEEKS; i < yoyArr.length; i++) {
    const curY = yoyArr[i];
    const prevY = yoyArr[i - M2_TREND_WEEKS];
    if (curY !== null && prevY !== null) {
      yoy4wPts.push({ date: weeklyDates[i], value: curY - prevY });
    }
  }

  return {
    m2Yoy: forwardFillOntoDates(yoyPts, masterDates),
    m2Yoy4wChange: forwardFillOntoDates(yoy4wPts, masterDates),
  };
}

function rollingMean(values: Array<number | null>, window: number): Array<number | null> {
  const out = new Array<number | null>(values.length).fill(null);
  for (let i = 0; i < values.length; i++) {
    const start = Math.max(0, i - window + 1);
    let sum = 0;
    let cnt = 0;
    for (let j = start; j <= i; j++) {
      const v = values[j];
      if (v !== null && Number.isFinite(v)) {
        sum += v;
        cnt++;
      }
    }
    out[i] = cnt > 0 ? sum / cnt : null;
  }
  return out;
}

function diffShift(values: Array<number | null>, shift: number): Array<number | null> {
  return values.map((v, i) => {
    if (i < shift || v === null) return null;
    const prev = values[i - shift];
    if (prev === null) return null;
    return v - prev;
  });
}

function pctShift(values: Array<number | null>, shift: number): Array<number | null> {
  return values.map((v, i) => {
    if (i < shift || v === null) return null;
    const prev = values[i - shift];
    if (prev === null || prev === 0) return null;
    return (v / prev - 1) * 100;
  });
}

export function alignAndCalculateIndicators(
  rawSeries: Record<string, DateValuePoint[]>,
  warnings: string[] = []
): AlignedMacroRow[] {
  const sp500Raw = (rawSeries['^GSPC'] || []).sort((a, b) => a.date.localeCompare(b.date));
  if (!sp500Raw.length) {
    throw new Error(
      'No se pudieron obtener datos históricos del S&P 500 (^GSPC). Verifica la conexión a internet y vuelve a intentarlo.'
    );
  }

  // Deduplicated ascending master trading calendar (S&P 500 trading days)
  const masterDateSet = new Set<string>();
  const masterDates: string[] = [];
  for (const pt of sp500Raw) {
    if (!masterDateSet.has(pt.date)) {
      masterDateSet.add(pt.date);
      masterDates.push(pt.date);
    }
  }

  const walcl = forwardFillOntoDates(rawSeries.WALCL || [], masterDates);
  const wtregen = forwardFillOntoDates(rawSeries.WTREGEN || [], masterDates);
  const rrpontsyd = forwardFillOntoDates(rawSeries.RRPONTSYD || [], masterDates);
  const t10y2y = forwardFillOntoDates(rawSeries.T10Y2Y || [], masterDates);
  const dgs10 = forwardFillOntoDates(rawSeries.DGS10 || [], masterDates);
  const wm2ns = forwardFillOntoDates(rawSeries.WM2NS || [], masterDates);
  const hySpread = forwardFillOntoDates(rawSeries.BAMLH0A0HYM2 || [], masterDates);
  const sp500 = forwardFillOntoDates(sp500Raw, masterDates);
  const move = forwardFillOntoDates(rawSeries['^MOVE'] || [], masterDates);
  const tnxRaw = forwardFillOntoDates(rawSeries['^TNX'] || [], masterDates);
  const dxy = forwardFillOntoDates(rawSeries['DX-Y.NYB'] || [], masterDates);
  const vix = forwardFillOntoDates(rawSeries['^VIX'] || [], masterDates);
  const gold = forwardFillOntoDates(rawSeries['GC=F'] || [], masterDates);
  const btc = forwardFillOntoDates(rawSeries['BTC-USD'] || [], masterDates);

  // Respaldo de ^TNX con DGS10 (FRED) si faltan datos
  const tnxAllNull = tnxRaw.every((v) => v === null);
  const dgsHasAny = dgs10.some((v) => v !== null);
  const tnx = tnxRaw.map((v, i) => (v !== null ? v : dgs10[i]));
  if (tnxAllNull && dgsHasAny) {
    warnings.push('Usando DGS10 (FRED) como respaldo para el Bono a 10 años (^TNX).');
  }

  // 2.1 Liquidez Neta (billions USD)
  const walclB = walcl.map((v) => (v !== null ? v / 1000 : null));
  const tgaB = wtregen.map((v) => (v !== null ? v / 1000 : null));
  const rrpB = rrpontsyd;
  const netLiquidity = masterDates.map((_, i) => {
    const w = walcl[i];
    const t = wtregen[i];
    const r = rrpontsyd[i];
    if (w === null || t === null || r === null) return null;
    return (w - t) / 1000 - r;
  });

  const liqDelta1w = diffShift(netLiquidity, NET_LIQ_DELTA_1W_SESSIONS);
  const liqDelta4w = diffShift(netLiquidity, NET_LIQ_DELTA_4W_SESSIONS);
  const liqSma20 = rollingMean(netLiquidity, NET_LIQ_SMA_WINDOW);
  const liqVsSma20 = netLiquidity.map((v, i) =>
    v !== null && liqSma20[i] !== null ? v - liqSma20[i]! : null
  );

  // 2.2 MOVE
  const movePct5d = pctShift(move, 5);
  const moveDelta5d = diffShift(move, 5);
  const moveDelta20d = diffShift(move, 20);

  // 2.3 Curva 10Y-2Y & Bono 10Y
  const t10y2yChg5d = diffShift(t10y2y, 5).map((v) => (v !== null ? v * 100 : null));
  const t10y2yChg20d = diffShift(t10y2y, 20);
  const t10y2yChg20dBps = t10y2yChg20d.map((v) => (v !== null ? v * 100 : null));
  const tnxChg5dBps = diffShift(tnx, 5).map((v) => (v !== null ? v * 100 : null));
  const tnxChg20dBps = diffShift(tnx, 20).map((v) => (v !== null ? v * 100 : null));

  // 2.4 M2 YoY
  const { m2Yoy, m2Yoy4wChange } = computeM2YoYAligned(rawSeries.WM2NS || [], masterDates);

  // 2.5 High Yield Spread
  const hySma20 = rollingMean(hySpread, HY_SMA_WINDOW);
  const hyChg5dBps = diffShift(hySpread, 5).map((v) => (v !== null ? v * 100 : null));
  const hyChg10dBps = diffShift(hySpread, 10).map((v) => (v !== null ? v * 100 : null));
  const hyChg20dBps = diffShift(hySpread, 20).map((v) => (v !== null ? v * 100 : null));

  // 2.6 Activos de Referencia
  const sp500Pct1d = pctShift(sp500, 1);
  const sp500Pct5d = pctShift(sp500, 5);
  const sp500Pct20d = pctShift(sp500, 20);
  const sp500Sma20 = rollingMean(sp500, 20);
  const sp500Sma50 = rollingMean(sp500, 50);

  const dxySma20 = rollingMean(dxy, 20);
  const dxyPct5d = pctShift(dxy, 5);
  const dxyPct20d = pctShift(dxy, 20);

  const vixDelta5d = diffShift(vix, 5);
  const vixDelta20d = diffShift(vix, 20);

  const goldPct5d = pctShift(gold, 5);
  const goldPct20d = pctShift(gold, 20);
  const goldSma20 = rollingMean(gold, 20);

  const btcPct5d = pctShift(btc, 5);
  const btcPct20d = pctShift(btc, 20);
  const btcSma20 = rollingMean(btc, 20);

  return masterDates.map((date, i) => ({
    date,
    walcl: walcl[i],
    wtregen: wtregen[i],
    rrpontsyd: rrpontsyd[i],
    t10y2y: t10y2y[i],
    dgs10: dgs10[i],
    wm2ns: wm2ns[i],
    hy_spread: hySpread[i],
    sp500: sp500[i],
    move: move[i],
    tnx: tnx[i],
    dxy: dxy[i],
    vix: vix[i],
    gold: gold[i],
    btc: btc[i],
    walcl_b: walclB[i],
    tga_b: tgaB[i],
    rrp_b: rrpB[i],
    net_liquidity: netLiquidity[i],
    liq_delta_1w: liqDelta1w[i],
    liq_delta_4w: liqDelta4w[i],
    liq_sma_20: liqSma20[i],
    liq_vs_sma20: liqVsSma20[i],
    move_pct_5d: movePct5d[i],
    move_delta_5d: moveDelta5d[i],
    move_delta_20d: moveDelta20d[i],
    t10y2y_change_5d_bps: t10y2yChg5d[i],
    t10y2y_change_20d: t10y2yChg20d[i],
    t10y2y_change_20d_bps: t10y2yChg20dBps[i],
    tnx_change_5d_bps: tnxChg5dBps[i],
    tnx_change_20d_bps: tnxChg20dBps[i],
    m2_yoy: m2Yoy[i],
    m2_yoy_4w_change: m2Yoy4wChange[i],
    hy_sma_20: hySma20[i],
    hy_change_5d_bps: hyChg5dBps[i],
    hy_change_10d_bps: hyChg10dBps[i],
    hy_change_20d_bps: hyChg20dBps[i],
    sp500_pct_1d: sp500Pct1d[i],
    sp500_pct_5d: sp500Pct5d[i],
    sp500_pct_20d: sp500Pct20d[i],
    sp500_sma_20: sp500Sma20[i],
    sp500_sma_50: sp500Sma50[i],
    dxy_sma_20: dxySma20[i],
    dxy_pct_5d: dxyPct5d[i],
    dxy_pct_20d: dxyPct20d[i],
    vix_delta_5d: vixDelta5d[i],
    vix_delta_20d: vixDelta20d[i],
    gold_pct_5d: goldPct5d[i],
    gold_pct_20d: goldPct20d[i],
    gold_sma_20: goldSma20[i],
    btc_pct_5d: btcPct5d[i],
    btc_pct_20d: btcPct20d[i],
    btc_sma_20: btcSma20[i],
  }));
}

export function buildChartSeries(rows: AlignedMacroRow[]): MacroChartPoint[] {
  const valid = rows.filter((r) => r.net_liquidity !== null && r.sp500 !== null);
  const src = valid.length ? valid : rows;
  return src.map((r) => ({
    date: r.date,
    net_liquidity: safeFloat(r.net_liquidity, 2),
    liq_sma_20: safeFloat(r.liq_sma_20, 2),
    walcl_b: safeFloat(r.walcl_b, 2),
    tga_b: safeFloat(r.tga_b, 2),
    rrp_b: safeFloat(r.rrp_b, 2),
    sp500: safeFloat(r.sp500, 2),
    move: safeFloat(r.move, 2),
    hy_spread: safeFloat(r.hy_spread, 2),
    t10y2y: safeFloat(r.t10y2y, 3),
    tnx: safeFloat(r.tnx, 3),
    m2_yoy: safeFloat(r.m2_yoy, 2),
    dxy: safeFloat(r.dxy, 2),
    vix: safeFloat(r.vix, 2),
    gold: safeFloat(r.gold, 2),
    btc: safeFloat(r.btc, 2),
  }));
}

export function extractSparkline(
  rows: AlignedMacroRow[],
  column: keyof AlignedMacroRow,
  points = 60,
  decimals = 2
): MacroSparklinePoint[] {
  const valid: MacroSparklinePoint[] = [];
  for (const r of rows) {
    const val = r[column];
    if (typeof val === 'number' && Number.isFinite(val)) {
      valid.push({ date: r.date, value: safeFloat(val, decimals) });
    }
  }
  return valid.slice(-points);
}
