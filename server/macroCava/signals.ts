import {
  CURVE_DEEP_INVERSION_MAX,
  CURVE_FLAT_UPPER,
  DXY_ALERT_MIN,
  DXY_BULLISH_MAX,
  HY_ALERT_MIN_PCT,
  HY_BULLISH_MAX_PCT,
  HY_SPIKE_10D_BPS,
  M2_ALERT_MAX_PCT,
  M2_BULLISH_MIN_PCT,
  MOVE_ALERT_MIN,
  MOVE_BULLISH_MAX,
  MOVE_CRITICAL_SYSTEMIC,
  MOVE_PREVENTIVE_5D_PCT,
  NET_LIQ_ALERT_DELTA_4W_B,
  NET_LIQ_NEUTRAL_BAND_B,
  REGIME_BULLISH_MIN_SCORE,
  REGIME_DEFENSIVE_MAX_SCORE,
  SIGNAL_SCORES,
  TNX_BEAR_STEEPENING_20D_BPS,
  TNX_STABLE_MAX_20D_BPS,
  VIX_ALERT_MIN,
  VIX_BULLISH_MAX,
} from './config';
import { extractSparkline, safeFloat } from './calculator';
import type {
  AlignedMacroRow,
  MacroIndicatorCard,
  MacroRegimeDetail,
  MacroSignalLevel,
  MacroSignalsSummary,
  NetLiquidityComponents,
} from './types';

function fmtSigned(val: number, decimals = 1): string {
  const sign = val > 0 ? '+' : '';
  return `${sign}${val.toFixed(decimals)}`;
}

function fmtComma(val: number, decimals = 1): string {
  return val.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function evalNetLiquidity(row: AlignedMacroRow) {
  const val = safeFloat(row.net_liquidity, 2);
  const sma20 = safeFloat(row.liq_sma_20, 2);
  const d1w = safeFloat(row.liq_delta_1w, 2);
  const d4w = safeFloat(row.liq_delta_4w, 2);

  if (val === null || sma20 === null || d4w === null) {
    return {
      signal: 'NEUTRAL' as MacroSignalLevel,
      reason: 'Datos insuficientes para calcular Liquidez Neta.',
      warnings: [] as string[],
    };
  }

  let signal: MacroSignalLevel;
  let reason: string;
  if (val < sma20 && d4w < NET_LIQ_ALERT_DELTA_4W_B) {
    signal = 'ALERTA';
    reason = `Liquidez (${fmtComma(val, 1)}B) < SMA20 (${fmtComma(sma20, 1)}B) y drenaje 4S (${fmtSigned(d4w, 1)}B < -30B).`;
  } else if (d4w >= -NET_LIQ_NEUTRAL_BAND_B && d4w <= NET_LIQ_NEUTRAL_BAND_B) {
    signal = 'NEUTRAL';
    reason = `Variación 4S (${fmtSigned(d4w, 1)}B) dentro de la banda neutral (±30B USD).`;
  } else if (val > sma20 && d4w > 0) {
    signal = 'ALCISTA';
    reason = `Liquidez (${fmtComma(val, 1)}B) > SMA20 (${fmtComma(sma20, 1)}B) con expansión 4S (${fmtSigned(d4w, 1)}B).`;
  } else {
    signal = 'NEUTRAL';
    reason = 'Cruce reciente respecto a la SMA20 pendiente de confirmación 4S.';
  }

  return { signal, reason, warnings: [] as string[], d1w, d4w, sma20 };
}

function evalMove(row: AlignedMacroRow) {
  const val = safeFloat(row.move, 2);
  const pct5d = safeFloat(row.move_pct_5d, 2);
  const warnings: string[] = [];

  if (val === null) {
    return {
      signal: 'NEUTRAL' as MacroSignalLevel,
      reason: 'Sin datos recientes del Índice MOVE.',
      warnings,
      preventive_warning: false,
      critical_systemic: false,
    };
  }

  const criticalSystemic = val > MOVE_CRITICAL_SYSTEMIC;
  const preventiveWarning = pct5d !== null && pct5d > MOVE_PREVENTIVE_5D_PCT;

  let signal: MacroSignalLevel;
  let reason: string;
  if (val > MOVE_ALERT_MIN) {
    signal = 'ALERTA';
    if (criticalSystemic) {
      reason = `MOVE en ${val.toFixed(2)} (> 120): nivel crítico de peligro sistémico.`;
      warnings.push('Peligro sistémico crítico: MOVE > 120');
    } else {
      reason = `MOVE en ${val.toFixed(2)} (> 110): estrés financiero y riesgo de colateral.`;
    }
  } else if (val < MOVE_BULLISH_MAX) {
    signal = 'ALCISTA';
    reason = `MOVE en ${val.toFixed(2)} (< 95): calma en bonos y viento de cola.`;
  } else {
    signal = 'NEUTRAL';
    reason = `MOVE en ${val.toFixed(2)} (entre 95 y 110): zona de vigilancia.`;
  }

  if (preventiveWarning && pct5d !== null) {
    warnings.push(`Aviso preventivo: repunte de +${pct5d.toFixed(1)}% en 5 sesiones (> +10%).`);
  }

  return {
    signal,
    reason,
    warnings,
    preventive_warning: preventiveWarning,
    critical_systemic: criticalSystemic,
  };
}

function evalYieldCurve(row: AlignedMacroRow) {
  const curve = safeFloat(row.t10y2y, 3);
  const curveChg20d = safeFloat(row.t10y2y_change_20d, 3);
  const tnx = safeFloat(row.tnx, 3);
  const tnxChg20dBps = safeFloat(row.tnx_change_20d_bps, 1);
  const warnings: string[] = [];

  if (curve === null) {
    return {
      signal: 'NEUTRAL' as MacroSignalLevel,
      reason: 'Sin datos recientes de la curva 10Y-2Y (T10Y2Y).',
      warnings,
      bear_steepening: false,
    };
  }

  const bearSteepening =
    tnxChg20dBps !== null &&
    tnxChg20dBps > TNX_BEAR_STEEPENING_20D_BPS &&
    curveChg20d !== null &&
    curveChg20d > 0;

  let signal: MacroSignalLevel;
  let reason: string;

  if (curve < CURVE_DEEP_INVERSION_MAX) {
    signal = 'ALERTA';
    reason = `Inversión profunda de la curva (${fmtSigned(curve, 2)}% < -0.20%).`;
  } else if (bearSteepening && tnxChg20dBps !== null) {
    signal = 'ALERTA';
    reason = `Desinversión brusca (bear steepening): 10Y sube ${fmtSigned(tnxChg20dBps, 0)} pb en 20 sesiones (> +25 pb).`;
    warnings.push(`Bear steepening activo: ^TNX ${fmtSigned(tnxChg20dBps, 0)} pb en 20 sesiones`);
  } else if (curve <= CURVE_FLAT_UPPER) {
    signal = 'NEUTRAL';
    reason = `Curva plana (${fmtSigned(curve, 2)}%, entre -0.20% y 0.00%).`;
  } else if (tnxChg20dBps !== null && tnxChg20dBps > TNX_STABLE_MAX_20D_BPS) {
    signal = 'NEUTRAL';
    reason = `Curva positiva (${fmtSigned(curve, 2)}%), pero ^TNX repunta ${fmtSigned(tnxChg20dBps, 0)} pb en 20 sesiones.`;
    if (tnxChg20dBps > TNX_BEAR_STEEPENING_20D_BPS) {
      warnings.push(`Repunte rápido de ^TNX (${fmtSigned(tnxChg20dBps, 0)} pb / 20S)`);
    }
  } else {
    signal = 'ALCISTA';
    const tnxStr = tnx !== null ? `${tnx.toFixed(2)}%` : 'N/D';
    reason = `Curva positiva (${fmtSigned(curve, 2)}%) con Bono 10Y (${tnxStr}) estable/moderado.`;
  }

  return { signal, reason, warnings, bear_steepening: bearSteepening };
}

function evalM2(row: AlignedMacroRow) {
  const m2Yoy = safeFloat(row.m2_yoy, 2);
  const m24w = safeFloat(row.m2_yoy_4w_change, 2);

  if (m2Yoy === null) {
    return {
      signal: 'NEUTRAL' as MacroSignalLevel,
      reason: 'Histórico insuficiente (< 52 semanas) para calcular M2 YoY.',
      warnings: [] as string[],
    };
  }

  let signal: MacroSignalLevel;
  let reason: string;
  if (m2Yoy < M2_ALERT_MAX_PCT) {
    signal = 'ALERTA';
    reason = `Contracción monetaria interanual: M2 YoY en ${fmtSigned(m2Yoy, 2)}% (< 0%).`;
  } else if (m2Yoy > M2_BULLISH_MIN_PCT && (m24w === null || m24w > 0)) {
    signal = 'ALCISTA';
    const trend = m24w !== null ? ` (${fmtSigned(m24w, 2)} pp vs 4S)` : '';
    reason = `Expansión monetaria: M2 YoY en ${fmtSigned(m2Yoy, 2)}% > 2.0% con tendencia alcista${trend}.`;
  } else if (m2Yoy > M2_BULLISH_MIN_PCT && m24w !== null) {
    signal = 'NEUTRAL';
    reason = `M2 YoY en ${fmtSigned(m2Yoy, 2)}% (> 2.0%), pero desacelerando (${fmtSigned(m24w, 2)} pp vs hace 4 semanas).`;
  } else {
    signal = 'NEUTRAL';
    reason = `Crecimiento monetario moderado: M2 YoY en ${fmtSigned(m2Yoy, 2)}% (0%–2%).`;
  }

  return { signal, reason, warnings: [] as string[] };
}

function evalHySpread(row: AlignedMacroRow) {
  const hy = safeFloat(row.hy_spread, 2);
  const sma20 = safeFloat(row.hy_sma_20, 2);
  const chg10dBps = safeFloat(row.hy_change_10d_bps, 1);
  const warnings: string[] = [];

  if (hy === null) {
    return {
      signal: 'NEUTRAL' as MacroSignalLevel,
      reason: 'Sin datos recientes del diferencial High Yield.',
      warnings,
    };
  }

  const rapidWidening = chg10dBps !== null && chg10dBps > HY_SPIKE_10D_BPS;

  let signal: MacroSignalLevel;
  let reason: string;
  if (hy > HY_ALERT_MIN_PCT || rapidWidening) {
    signal = 'ALERTA';
    if (rapidWidening && chg10dBps !== null) {
      warnings.push(`Ampliación acelerada: ${fmtSigned(chg10dBps, 0)} pb en 10 sesiones (> +40 pb).`);
      reason = `Tensión crediticia: HY Spread en ${hy.toFixed(2)}% con repunte de ${fmtSigned(chg10dBps, 0)} pb en 10 sesiones.`;
    } else {
      reason = `Estrés en crédito corporativo: HY Spread en ${hy.toFixed(2)}% (> 4.50%).`;
    }
  } else if (hy < HY_BULLISH_MAX_PCT && (sma20 === null || hy < sma20)) {
    signal = 'ALCISTA';
    const smaStr = sma20 !== null ? `${sma20.toFixed(2)}%` : 'N/D';
    reason = `Apetito por riesgo sano: HY Spread ${hy.toFixed(2)}% < 3.75% y < SMA20 (${smaStr}).`;
  } else if (hy < HY_BULLISH_MAX_PCT && sma20 !== null) {
    signal = 'NEUTRAL';
    reason = `HY Spread contenido (${hy.toFixed(2)}% < 3.75%), pero por encima de su SMA20 (${sma20.toFixed(2)}%).`;
  } else {
    signal = 'NEUTRAL';
    reason = `HY Spread en zona neutral (${hy.toFixed(2)}%, entre 3.75% y 4.50%).`;
  }

  return { signal, reason, warnings };
}

function evalDxy(row: AlignedMacroRow) {
  const dxy = safeFloat(row.dxy, 2);
  const sma20 = safeFloat(row.dxy_sma_20, 2);
  const pct20d = safeFloat(row.dxy_pct_20d, 2);

  if (dxy === null) {
    return { signal: 'NEUTRAL' as MacroSignalLevel, reason: 'Sin datos recientes de DXY.' };
  }

  const downtrend = sma20 !== null && dxy < sma20 && pct20d !== null && pct20d < -0.75;
  if (dxy > DXY_ALERT_MIN && (sma20 === null || dxy >= sma20)) {
    return {
      signal: 'ALERTA' as MacroSignalLevel,
      reason: `Dólar fuerte (${dxy.toFixed(2)} > 106): endurecimiento financiero global.`,
    };
  }
  if (dxy < DXY_BULLISH_MAX || (dxy <= DXY_ALERT_MIN && downtrend)) {
    return {
      signal: 'ALCISTA' as MacroSignalLevel,
      reason:
        dxy < DXY_BULLISH_MAX
          ? `DXY en ${dxy.toFixed(2)} (< 103): relaja condiciones financieras globales.`
          : `DXY en tendencia bajista (${dxy.toFixed(2)}, ${fmtSigned(pct20d ?? 0, 2)}% 20S).`,
    };
  }
  return {
    signal: 'NEUTRAL' as MacroSignalLevel,
    reason: `DXY en rango intermedio (${dxy.toFixed(2)}, entre 103 y 106).`,
  };
}

function evalVix(row: AlignedMacroRow) {
  const vix = safeFloat(row.vix, 2);
  if (vix === null) {
    return { signal: 'NEUTRAL' as MacroSignalLevel, reason: 'Sin datos recientes de VIX.' };
  }
  if (vix < VIX_BULLISH_MAX) {
    return {
      signal: 'ALCISTA' as MacroSignalLevel,
      reason: `VIX en ${vix.toFixed(2)} (< 16): volatilidad contenida en renta variable.`,
    };
  }
  if (vix > VIX_ALERT_MIN) {
    return {
      signal: 'ALERTA' as MacroSignalLevel,
      reason: `VIX en ${vix.toFixed(2)} (> 22): aversión al riesgo elevada en S&P 500.`,
    };
  }
  return {
    signal: 'NEUTRAL' as MacroSignalLevel,
    reason: `VIX en ${vix.toFixed(2)} (16–22): volatilidad moderada.`,
  };
}

function evalTrendAsset(
  price: number | null,
  sma20: number | null,
  pct20d: number | null,
  label: string
) {
  if (price === null) {
    return { signal: 'NEUTRAL' as MacroSignalLevel, reason: `Sin datos recientes de ${label}.` };
  }
  if (sma20 !== null && price > sma20 && (pct20d === null || pct20d > 0)) {
    return {
      signal: 'ALCISTA' as MacroSignalLevel,
      reason: `${label} por encima de su SMA20 con momentum 20S positivo.`,
    };
  }
  if (sma20 !== null && price < sma20 && pct20d !== null && pct20d < -3.0) {
    return {
      signal: 'ALERTA' as MacroSignalLevel,
      reason: `${label} por debajo de su SMA20 con debilidad en 20 sesiones.`,
    };
  }
  return {
    signal: 'NEUTRAL' as MacroSignalLevel,
    reason: `${label} en consolidación cerca de su media de 20 sesiones.`,
  };
}

export function evaluateGlobalRegime(
  netLiqSignal: MacroSignalLevel,
  moveSignal: MacroSignalLevel,
  hySignal: MacroSignalLevel,
  moveValue: number | null
): MacroRegimeDetail {
  const pLiq = SIGNAL_SCORES[netLiqSignal] ?? 0;
  const pMove = SIGNAL_SCORES[moveSignal] ?? 0;
  const pHy = SIGNAL_SCORES[hySignal] ?? 0;
  const score = pLiq + pMove + pHy;

  const moveAbove110 = moveValue !== null && moveValue > MOVE_ALERT_MIN;

  let regime: MacroSignalLevel;
  let title: string;
  let shortLabel: string;
  let color: 'green' | 'amber' | 'red';
  let interpretation: string;

  if (score <= REGIME_DEFENSIVE_MAX_SCORE || (netLiqSignal === 'ALERTA' && moveAbove110)) {
    regime = 'ALERTA';
    title = 'RÉGIMEN RESTRICTIVO / DEFENSIVO';
    shortLabel = 'DEFENSIVO';
    color = 'red';
    interpretation =
      'Drenaje de liquidez y tensión en bonos. Priorizar preservación de capital, liquidez/monetarios y activos refugio.';
  } else if (score >= REGIME_BULLISH_MIN_SCORE && !moveAbove110) {
    regime = 'ALCISTA';
    title = 'RÉGIMEN EXPANSIVO / ALCISTA';
    shortLabel = 'EXPANSIVO';
    color = 'green';
    interpretation =
      'Viento de cola de liquidez. Favorable para mantener exposición a renta variable y activos de crecimiento.';
  } else {
    regime = 'NEUTRAL';
    title = 'RÉGIMEN DE TRANSICIÓN / CAUTELA';
    shortLabel = 'TRANSICIÓN';
    color = 'amber';
    interpretation =
      netLiqSignal === 'ALCISTA' && moveAbove110
        ? 'Liquidez Neta expansiva pero el Índice MOVE supera 110. Señales mixtas: exigir mayor margen de seguridad y ajustar stops.'
        : 'Señales mixtas entre liquidez, volatilidad de bonos y crédito. Exigir mayor margen de seguridad y ajustar stops.';
  }

  return {
    regime,
    title,
    short_label: shortLabel,
    color,
    score,
    max_score: 3,
    min_score: -3,
    interpretation,
    pillars: [
      { id: 'net_liquidity', name: 'Liquidez Neta Fed', signal: netLiqSignal, points: pLiq },
      { id: 'move', name: 'Índice MOVE', signal: moveSignal, points: pMove },
      { id: 'hy_spread', name: 'HY Credit Spread', signal: hySignal, points: pHy },
    ],
  };
}

export function buildSignalsPayload(rows: AlignedMacroRow[]): {
  signals_summary: MacroSignalsSummary;
  regime_detail: MacroRegimeDetail;
  net_liquidity_components: NetLiquidityComponents;
  indicators: MacroIndicatorCard[];
} {
  const validRows = rows.filter((r) => r.sp500 !== null);
  if (!validRows.length) {
    throw new Error('No hay filas válidas para evaluar señales macro.');
  }
  const latest = validRows[validRows.length - 1];
  const asOfDate = latest.date;

  const netLiqEval = evalNetLiquidity(latest);
  const moveEval = evalMove(latest);
  const curveEval = evalYieldCurve(latest);
  const m2Eval = evalM2(latest);
  const hyEval = evalHySpread(latest);
  const dxyEval = evalDxy(latest);
  const vixEval = evalVix(latest);

  const sp500Eval = evalTrendAsset(
    safeFloat(latest.sp500, 2),
    safeFloat(latest.sp500_sma_20, 2),
    safeFloat(latest.sp500_pct_20d, 2),
    'S&P 500'
  );
  const goldEval = evalTrendAsset(
    safeFloat(latest.gold, 2),
    safeFloat(latest.gold_sma_20, 2),
    safeFloat(latest.gold_pct_20d, 2),
    'Oro'
  );
  const btcEval = evalTrendAsset(
    safeFloat(latest.btc, 2),
    safeFloat(latest.btc_sma_20, 2),
    safeFloat(latest.btc_pct_20d, 2),
    'Bitcoin'
  );

  const moveVal = safeFloat(latest.move, 2);
  const regimeDetail = evaluateGlobalRegime(
    netLiqEval.signal,
    moveEval.signal,
    hyEval.signal,
    moveVal
  );

  const signalsSummary: MacroSignalsSummary = {
    as_of_date: asOfDate,
    regime: regimeDetail.regime,
    score: regimeDetail.score,
    variables: {
      net_liquidity_billions: safeFloat(latest.net_liquidity, 2),
      net_liquidity_4w_change: safeFloat(latest.liq_delta_4w, 2),
      net_liquidity_signal: netLiqEval.signal,
      move_index: moveVal,
      move_signal: moveEval.signal,
      yield_curve_10y2y: safeFloat(latest.t10y2y, 2),
      yield_curve_signal: curveEval.signal,
      m2_yoy_pct: safeFloat(latest.m2_yoy, 2),
      hy_spread_pct: safeFloat(latest.hy_spread, 2),
      dxy: safeFloat(latest.dxy, 2),
    },
    backtest_flags: {
      macro_risk_on: regimeDetail.regime === 'ALCISTA',
      liquidity_expanding: netLiqEval.signal === 'ALCISTA',
      bond_stress_safe: moveVal !== null && moveVal <= MOVE_ALERT_MIN,
    },
  };

  const netLiquidityComponents: NetLiquidityComponents = {
    as_of_date: asOfDate,
    walcl_billions: safeFloat(latest.walcl_b, 2),
    tga_billions: safeFloat(latest.tga_b, 2),
    rrp_billions: safeFloat(latest.rrp_b, 2),
    net_liquidity_billions: safeFloat(latest.net_liquidity, 2),
    liq_sma_20: safeFloat(latest.liq_sma_20, 2),
    liq_delta_1w: safeFloat(latest.liq_delta_1w, 2),
    liq_delta_4w: safeFloat(latest.liq_delta_4w, 2),
    signal: netLiqEval.signal,
    formula: '((WALCL - WTREGEN) / 1000) - RRPONTSYD',
  };

  const tnxChg20d = safeFloat(latest.tnx_change_20d_bps, 1);
  const tnxSignal: MacroSignalLevel =
    tnxChg20d !== null && tnxChg20d > TNX_BEAR_STEEPENING_20D_BPS
      ? 'ALERTA'
      : tnxChg20d !== null && tnxChg20d <= 0
      ? 'ALCISTA'
      : 'NEUTRAL';
  const tnxReason =
    tnxChg20d !== null && tnxChg20d > TNX_BEAR_STEEPENING_20D_BPS
      ? 'Repunte rápido de rentabilidades (> +25 pb en 20 sesiones).'
      : 'Rentabilidad del Tesoro a 10 años sin aceleración disruptiva.';

  const indicators: MacroIndicatorCard[] = [
    // --- 01 · Pilares Críticos ---
    {
      id: 'net_liquidity',
      category: 'pillar',
      is_pillar: true,
      title: 'Liquidez Neta Fed',
      subtitle: 'Indicador Director',
      ticker: 'WALCL · TGA · RRP',
      source: 'FRED',
      value: safeFloat(latest.net_liquidity, 2),
      unit: 'B USD',
      prefix: '$',
      decimals: 2,
      signal: netLiqEval.signal,
      reason: netLiqEval.reason,
      warnings: netLiqEval.warnings,
      threshold_hint: 'Alcista: > SMA20 y Δ4S > +30B | Alerta: < SMA20 y Δ4S < -30B',
      metrics: [
        { label: 'Δ 1S (5D)', value: safeFloat(latest.liq_delta_1w, 2), suffix: 'B', signed: true },
        { label: 'Δ 4S (20D)', value: safeFloat(latest.liq_delta_4w, 2), suffix: 'B', signed: true },
        { label: 'SMA 20', value: safeFloat(latest.liq_sma_20, 2), prefix: '$', suffix: 'B', signed: false },
      ],
      sparkline: extractSparkline(rows, 'net_liquidity', 60, 2),
    },
    {
      id: 'move',
      category: 'pillar',
      is_pillar: true,
      title: 'Índice MOVE',
      subtitle: 'Termómetro de Estrés Sistémico',
      ticker: '^MOVE',
      source: 'Yahoo Finance',
      value: moveVal,
      unit: 'pts',
      decimals: 2,
      signal: moveEval.signal,
      reason: moveEval.reason,
      warnings: moveEval.warnings,
      threshold_hint: '< 95 Alcista | 95–110 Neutral | > 110 Alerta (>120 Crítico)',
      metrics: [
        { label: 'Δ 5S (%)', value: safeFloat(latest.move_pct_5d, 2), suffix: '%', signed: true, invert_color: true },
        { label: 'Δ 5S (pts)', value: safeFloat(latest.move_delta_5d, 2), signed: true, invert_color: true },
        { label: 'Δ 20S (pts)', value: safeFloat(latest.move_delta_20d, 2), signed: true, invert_color: true },
      ],
      sparkline: extractSparkline(rows, 'move', 60, 2),
    },
    {
      id: 'hy_spread',
      category: 'pillar',
      is_pillar: true,
      title: 'High Yield Spread',
      subtitle: 'Diferencial Crédito Corporativo',
      ticker: 'BAMLH0A0HYM2',
      source: 'FRED',
      value: safeFloat(latest.hy_spread, 2),
      unit: '%',
      decimals: 2,
      signal: hyEval.signal,
      reason: hyEval.reason,
      warnings: hyEval.warnings,
      threshold_hint: '< 3.75% y < SMA20 Alcista | > 4.50% o +40 pb/10S Alerta',
      metrics: [
        { label: 'Δ 10S', value: safeFloat(latest.hy_change_10d_bps, 0), suffix: ' pb', signed: true, invert_color: true },
        { label: 'SMA 20', value: safeFloat(latest.hy_sma_20, 2), suffix: '%', signed: false },
        { label: 'Δ 20S', value: safeFloat(latest.hy_change_20d_bps, 0), suffix: ' pb', signed: true, invert_color: true },
      ],
      sparkline: extractSparkline(rows, 'hy_spread', 60, 2),
    },
    // --- 02 · Entorno Macro y Monetario ---
    {
      id: 'yield_curve',
      category: 'macro',
      is_pillar: false,
      title: 'Curva de Tipos 10Y–2Y',
      subtitle: 'Expectativas de Ciclo Económico',
      ticker: 'T10Y2Y',
      source: 'FRED',
      value: safeFloat(latest.t10y2y, 2),
      unit: '%',
      decimals: 2,
      signal: curveEval.signal,
      reason: curveEval.reason,
      warnings: curveEval.warnings,
      threshold_hint: '> 0% estable Alcista | -0.20%..0% Neutral | < -0.20% o Bear Steepening Alerta',
      metrics: [
        { label: 'Δ 20S', value: safeFloat(latest.t10y2y_change_20d_bps, 0), suffix: ' pb', signed: true },
        { label: 'Bono 10Y', value: safeFloat(latest.tnx, 2), suffix: '%', signed: false },
        { label: 'Δ 10Y 20S', value: safeFloat(latest.tnx_change_20d_bps, 0), suffix: ' pb', signed: true, invert_color: true },
      ],
      sparkline: extractSparkline(rows, 't10y2y', 60, 3),
    },
    {
      id: 'tnx',
      category: 'macro',
      is_pillar: false,
      title: 'Bono EE. UU. 10 Años',
      subtitle: 'Rentabilidad de Referencia',
      ticker: '^TNX / DGS10',
      source: 'Yahoo / FRED',
      value: safeFloat(latest.tnx, 2),
      unit: '%',
      decimals: 2,
      signal: tnxSignal,
      reason: tnxReason,
      warnings: [],
      threshold_hint: 'Alerta bear steepening si sube > +25 pb en 20 sesiones',
      metrics: [
        { label: 'Δ 5S', value: safeFloat(latest.tnx_change_5d_bps, 0), suffix: ' pb', signed: true, invert_color: true },
        { label: 'Δ 20S', value: safeFloat(latest.tnx_change_20d_bps, 0), suffix: ' pb', signed: true, invert_color: true },
      ],
      sparkline: extractSparkline(rows, 'tnx', 60, 3),
    },
    {
      id: 'm2_yoy',
      category: 'macro',
      is_pillar: false,
      title: 'Masa Monetaria M2 YoY',
      subtitle: 'Expansión Monetaria Amplia',
      ticker: 'WM2NS',
      source: 'FRED',
      value: safeFloat(latest.m2_yoy, 2),
      unit: '%',
      decimals: 2,
      signal: m2Eval.signal,
      reason: m2Eval.reason,
      warnings: m2Eval.warnings,
      threshold_hint: '> 2.0% ascendente Alcista | 0%–2% Neutral | < 0% Alerta',
      metrics: [
        { label: 'Δ 4S YoY', value: safeFloat(latest.m2_yoy_4w_change, 2), suffix: ' pp', signed: true },
        { label: 'M2 Nivel', value: safeFloat(latest.wm2ns, 0), prefix: '$', suffix: 'B', signed: false },
      ],
      sparkline: extractSparkline(rows, 'm2_yoy', 60, 2),
    },
    // --- 03 · Activos de Referencia y Correlación ---
    {
      id: 'sp500',
      category: 'reference',
      is_pillar: false,
      title: 'S&P 500',
      subtitle: 'Índice Bursátil de Referencia',
      ticker: '^GSPC',
      source: 'Yahoo Finance',
      value: safeFloat(latest.sp500, 2),
      unit: 'pts',
      decimals: 2,
      signal: sp500Eval.signal,
      reason: sp500Eval.reason,
      warnings: [],
      threshold_hint: 'Contraste directo frente a la tendencia de Liquidez Neta',
      metrics: [
        { label: 'Δ 1D', value: safeFloat(latest.sp500_pct_1d, 2), suffix: '%', signed: true },
        { label: 'Δ 5S', value: safeFloat(latest.sp500_pct_5d, 2), suffix: '%', signed: true },
        { label: 'Δ 20S', value: safeFloat(latest.sp500_pct_20d, 2), suffix: '%', signed: true },
      ],
      sparkline: extractSparkline(rows, 'sp500', 60, 2),
    },
    {
      id: 'dxy',
      category: 'reference',
      is_pillar: false,
      title: 'Índice Dólar (DXY)',
      subtitle: 'Condiciones Financieras Globales',
      ticker: 'DX-Y.NYB',
      source: 'Yahoo Finance',
      value: safeFloat(latest.dxy, 2),
      unit: 'pts',
      decimals: 2,
      signal: dxyEval.signal,
      reason: dxyEval.reason,
      warnings: [],
      threshold_hint: '< 103 o bajista Alcista riesgo | > 106 Alerta endurecimiento',
      metrics: [
        { label: 'Δ 5S', value: safeFloat(latest.dxy_pct_5d, 2), suffix: '%', signed: true, invert_color: true },
        { label: 'Δ 20S', value: safeFloat(latest.dxy_pct_20d, 2), suffix: '%', signed: true, invert_color: true },
        { label: 'SMA 20', value: safeFloat(latest.dxy_sma_20, 2), signed: false },
      ],
      sparkline: extractSparkline(rows, 'dxy', 60, 2),
    },
    {
      id: 'vix',
      category: 'reference',
      is_pillar: false,
      title: 'Índice VIX',
      subtitle: 'Volatilidad Implícita S&P 500',
      ticker: '^VIX',
      source: 'Yahoo Finance',
      value: safeFloat(latest.vix, 2),
      unit: 'pts',
      decimals: 2,
      signal: vixEval.signal,
      reason: vixEval.reason,
      warnings: [],
      threshold_hint: '< 16 Alcista | 16–22 Neutral | > 22 Alerta',
      metrics: [
        { label: 'Δ 5S', value: safeFloat(latest.vix_delta_5d, 2), signed: true, invert_color: true },
        { label: 'Δ 20S', value: safeFloat(latest.vix_delta_20d, 2), signed: true, invert_color: true },
      ],
      sparkline: extractSparkline(rows, 'vix', 60, 2),
    },
    {
      id: 'gold',
      category: 'reference',
      is_pillar: false,
      title: 'Oro',
      subtitle: 'Termómetro Liquidez y Cobertura',
      ticker: 'GC=F',
      source: 'Yahoo Finance',
      value: safeFloat(latest.gold, 2),
      unit: 'USD',
      prefix: '$',
      decimals: 2,
      signal: goldEval.signal,
      reason: goldEval.reason,
      warnings: [],
      threshold_hint: 'Cobertura frente a expansión monetaria y fiscal',
      metrics: [
        { label: 'Δ 5S', value: safeFloat(latest.gold_pct_5d, 2), suffix: '%', signed: true },
        { label: 'Δ 20S', value: safeFloat(latest.gold_pct_20d, 2), suffix: '%', signed: true },
      ],
      sparkline: extractSparkline(rows, 'gold', 60, 2),
    },
    {
      id: 'btc',
      category: 'reference',
      is_pillar: false,
      title: 'Bitcoin',
      subtitle: 'Termómetro Liquidez Fiduciaria',
      ticker: 'BTC-USD',
      source: 'Yahoo Finance',
      value: safeFloat(latest.btc, 0),
      unit: 'USD',
      prefix: '$',
      decimals: 0,
      signal: btcEval.signal,
      reason: btcEval.reason,
      warnings: [],
      threshold_hint: 'Activo de alta sensibilidad a flujos de liquidez global',
      metrics: [
        { label: 'Δ 5S', value: safeFloat(latest.btc_pct_5d, 2), suffix: '%', signed: true },
        { label: 'Δ 20S', value: safeFloat(latest.btc_pct_20d, 2), suffix: '%', signed: true },
      ],
      sparkline: extractSparkline(rows, 'btc', 60, 0),
    },
  ];

  return {
    signals_summary: signalsSummary,
    regime_detail: regimeDetail,
    net_liquidity_components: netLiquidityComponents,
    indicators,
  };
}
