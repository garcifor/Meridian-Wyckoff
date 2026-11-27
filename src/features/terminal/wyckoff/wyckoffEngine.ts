import type { OHLCVBar } from '../../../types/market';
import { calculateATR, calculateSMA } from '../../../utils/technicalAnalysis';
import type {
  WyckoffActionRecommendation,
  WyckoffAnalysisResult,
  WyckoffConfig,
  WyckoffEventMarker,
  WyckoffOperatingZones,
  WyckoffPhase,
  WyckoffStructureType,
  WyckoffTradingRange,
  WyckoffVolumeAnomaly,
} from './types';

export const DEFAULT_WYCKOFF_CONFIG: WyckoffConfig = {
  minBars: 24,
  climaxVolumeMultiplier: 1.75,
  absorptionVolumeMultiplier: 1.5,
  dryVolumeMultiplier: 0.72,
  maxFalseBreakPct: 0.055,
};

interface SwingPoint {
  index: number;
  price: number;
  kind: 'high' | 'low';
}

function roundPrice(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Number(val.toFixed(val < 5 ? 4 : 2));
}

function detectSwings(bars: OHLCVBar[], lookback: number): SwingPoint[] {
  const swings: SwingPoint[] = [];
  const n = bars.length;
  if (n < lookback * 2 + 1) return swings;

  for (let i = lookback; i < n - lookback; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (bars[j].high > bars[i].high) isHigh = false;
      if (bars[j].low < bars[i].low) isLow = false;
    }
    if (isHigh) swings.push({ index: i, price: bars[i].high, kind: 'high' });
    if (isLow) swings.push({ index: i, price: bars[i].low, kind: 'low' });
  }
  return swings;
}

function evaluateVolumeReliability(bars: OHLCVBar[]): boolean {
  if (bars.length === 0) return false;
  let positiveCount = 0;
  let minVol = Infinity;
  let maxVol = -Infinity;
  for (const b of bars) {
    if (b.volume > 0) {
      positiveCount++;
      if (b.volume < minVol) minVol = b.volume;
      if (b.volume > maxVol) maxVol = b.volume;
    }
  }
  return positiveCount / bars.length >= 0.6 && maxVol > minVol;
}

function computeRollingAverage(values: number[], window: number): number[] {
  const out = new Array<number>(values.length).fill(0);
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= window) sum -= values[i - window];
    const count = Math.min(i + 1, window);
    out[i] = count > 0 ? sum / count : 0;
  }
  return out;
}

function detectVolumeAnomalies(
  bars: OHLCVBar[],
  volAvg: number[],
  spreadAvg: number[],
  hasReliableVolume: boolean,
  cfg: WyckoffConfig
): WyckoffVolumeAnomaly[] {
  if (!hasReliableVolume) return [];
  const anomalies: WyckoffVolumeAnomaly[] = [];

  for (let i = 5; i < bars.length; i++) {
    const b = bars[i];
    const avgV = volAvg[i] || 1;
    const avgS = spreadAvg[i] || 0.0001;
    const volRatio = b.volume / avgV;
    const spread = Math.max(0.00001, b.high - b.low);
    const spreadRatio = spread / avgS;
    const body = Math.abs(b.close - b.open);
    const isUp = b.close >= b.open;
    const upperWickRatio = (b.high - Math.max(b.open, b.close)) / spread;
    const lowerWickRatio = (Math.min(b.open, b.close) - b.low) / spread;

    if (volRatio >= cfg.climaxVolumeMultiplier && spreadRatio >= 1.2) {
      anomalies.push({
        barIndex: i,
        time: b.time,
        price: isUp ? b.high : b.low,
        kind: isUp ? 'climax_up' : 'climax_down',
        label: isUp ? 'Volumen climático alcista' : 'Volumen climático bajista',
        detail: isUp
          ? `Volumen ${volRatio.toFixed(1)}x media con expansión alcista: posible clímax de compra o euforia.`
          : `Volumen ${volRatio.toFixed(1)}x media con caída amplia: posible clímax de venta / capitulación.`,
        volumeRatio: Number(volRatio.toFixed(2)),
        spreadRatio: Number(spreadRatio.toFixed(2)),
      });
    } else if (
      volRatio >= cfg.absorptionVolumeMultiplier &&
      (spreadRatio <= 0.78 || body / spread <= 0.32 || upperWickRatio >= 0.55 || lowerWickRatio >= 0.55)
    ) {
      anomalies.push({
        barIndex: i,
        time: b.time,
        price: b.close,
        kind: 'absorption',
        label: 'Esfuerzo sin resultado (Absorción)',
        detail: `Volumen alto (${volRatio.toFixed(1)}x) con poco desplazamiento neto: señal clásica de absorción institucional.`,
        volumeRatio: Number(volRatio.toFixed(2)),
        spreadRatio: Number(spreadRatio.toFixed(2)),
      });
    } else if (volRatio <= cfg.dryVolumeMultiplier && spreadRatio <= 0.85 && i >= bars.length - 18) {
      anomalies.push({
        barIndex: i,
        time: b.time,
        price: b.close,
        kind: 'dry_up',
        label: 'Secado de volumen',
        detail: `Volumen reducido (${volRatio.toFixed(2)}x media) con rango estrecho: ausencia de presión contraria.`,
        volumeRatio: Number(volRatio.toFixed(2)),
        spreadRatio: Number(spreadRatio.toFixed(2)),
      });
    }
  }

  return anomalies;
}

function detectPriorTrend(
  bars: OHLCVBar[],
  endExclusive: number
): 'up' | 'down' | 'sideways' {
  const sliceEnd = Math.max(8, Math.min(bars.length, endExclusive));
  const sliceStart = Math.max(0, sliceEnd - Math.max(20, Math.floor(bars.length * 0.45)));
  const seg = bars.slice(sliceStart, sliceEnd);
  if (seg.length < 6) return 'sideways';

  const firstAvg =
    seg.slice(0, Math.min(4, seg.length)).reduce((s, b) => s + b.close, 0) /
    Math.min(4, seg.length);
  const lastAvg =
    seg.slice(-Math.min(4, seg.length)).reduce((s, b) => s + b.close, 0) /
    Math.min(4, seg.length);
  const pctMove = firstAvg > 0 ? (lastAvg - firstAvg) / firstAvg : 0;

  if (pctMove >= 0.045) return 'up';
  if (pctMove <= -0.045) return 'down';
  return 'sideways';
}

function detectTradingRange(
  bars: OHLCVBar[],
  swings: SwingPoint[],
  atr14: number | null
): WyckoffTradingRange | null {
  const n = bars.length;
  if (n < 20) return null;

  const candidateStarts = [
    Math.floor(n * 0.25),
    Math.floor(n * 0.38),
    Math.floor(n * 0.5),
    Math.floor(n * 0.62),
  ].filter((idx) => n - idx >= 12);

  let bestRange: WyckoffTradingRange | null = null;
  let bestScore = -Infinity;

  for (const startIdx of candidateStarts) {
    // Allow range to end slightly before last bar if a Phase D/E breakout just happened
    const windowBars = bars.slice(startIdx);
    const coreEndOffset = Math.max(12, Math.floor(windowBars.length * 0.82));
    const coreBars = windowBars.slice(0, coreEndOffset);
    const coreSwings = swings.filter(
      (s) => s.index >= startIdx && s.index < startIdx + coreEndOffset
    );

    const highCandidates = coreSwings.filter((s) => s.kind === 'high').map((s) => s.price);
    const lowCandidates = coreSwings.filter((s) => s.kind === 'low').map((s) => s.price);

    const sortedHighs = (highCandidates.length >= 2
      ? highCandidates
      : coreBars.map((b) => b.high)
    )
      .slice()
      .sort((a, b) => a - b);
    const sortedLows = (lowCandidates.length >= 2
      ? lowCandidates
      : coreBars.map((b) => b.low)
    )
      .slice()
      .sort((a, b) => a - b);

    const resistance = sortedHighs[Math.min(sortedHighs.length - 1, Math.floor(sortedHighs.length * 0.85))];
    const support = sortedLows[Math.max(0, Math.floor(sortedLows.length * 0.15))];
    if (!Number.isFinite(support) || !Number.isFinite(resistance) || resistance <= support) {
      continue;
    }

    const height = resistance - support;
    const midpoint = (resistance + support) / 2;
    const widthPct = midpoint > 0 ? (height / midpoint) * 100 : 0;

    // A genuine Wyckoff range must have reasonable width (not a flat line, not a runaway 60% trend)
    if (widthPct < 2.2 || widthPct > 36) continue;
    if (atr14 !== null && height < atr14 * 1.4) continue;

    // Measure containment & horizontal drift inside the core window
    const tol = height * 0.14;
    let insideCount = 0;
    let touchesSupport = 0;
    let touchesResistance = 0;
    let lastSupTouch = -10;
    let lastResTouch = -10;

    for (let i = 0; i < coreBars.length; i++) {
      const b = coreBars[i];
      if (b.close >= support - tol && b.close <= resistance + tol) insideCount++;
      if (b.low <= support + tol && b.low >= support - tol * 1.6 && i - lastSupTouch >= 3) {
        touchesSupport++;
        lastSupTouch = i;
      }
      if (b.high >= resistance - tol && b.high <= resistance + tol * 1.6 && i - lastResTouch >= 3) {
        touchesResistance++;
        lastResTouch = i;
      }
    }

    const containmentRatio = insideCount / Math.max(1, coreBars.length);
    if (containmentRatio < 0.68 || touchesSupport < 2 || touchesResistance < 2) continue;

    // Reject monotonic trending segments masquerading as a box
    const firstThirdAvg =
      coreBars.slice(0, Math.max(3, Math.floor(coreBars.length / 3))).reduce((s, b) => s + b.close, 0) /
      Math.max(3, Math.floor(coreBars.length / 3));
    const lastThirdAvg =
      coreBars.slice(-Math.max(3, Math.floor(coreBars.length / 3))).reduce((s, b) => s + b.close, 0) /
      Math.max(3, Math.floor(coreBars.length / 3));
    const netDriftRatio = Math.abs(lastThirdAvg - firstThirdAvg) / Math.max(1e-8, height);
    if (netDriftRatio > 0.62) continue;

    const score =
      containmentRatio * 40 +
      Math.min(touchesSupport, 4) * 8 +
      Math.min(touchesResistance, 4) * 8 +
      Math.min(coreBars.length, 45) * 0.4 -
      netDriftRatio * 20;

    if (score > bestScore) {
      bestScore = score;
      bestRange = {
        startIndex: startIdx,
        endIndex: n - 1,
        startTime: bars[startIdx].time,
        endTime: bars[n - 1].time,
        support: roundPrice(support),
        resistance: roundPrice(resistance),
        midpoint: roundPrice(midpoint),
        height: roundPrice(height),
        widthPct: Number(widthPct.toFixed(2)),
        durationBars: n - startIdx,
        touchesSupport,
        touchesResistance,
      };
    }
  }

  return bestRange;
}

function getPhaseLabel(phase: WyckoffPhase, structure: WyckoffStructureType): string {
  if (structure === 'markup') return 'Fase E · Tendencia alcista (Markup)';
  if (structure === 'markdown') return 'Fase E · Tendencia bajista (Markdown)';
  switch (phase) {
    case 'A':
      return 'Fase A · Parada de la tendencia previa';
    case 'B':
      return 'Fase B · Construcción de la causa (absorción)';
    case 'C':
      return 'Fase C · Test / Sacudida (Spring o UTAD)';
    case 'D':
      return 'Fase D · Tendencia dentro del rango (rotura)';
    case 'E':
      return 'Fase E · Desarrollo tendencial fuera del rango';
    default:
      return 'Sin estructura clara';
  }
}

function getStructureLabel(structure: WyckoffStructureType): string {
  switch (structure) {
    case 'accumulation':
      return 'Posible Acumulación';
    case 'reaccumulation':
      return 'Posible Reacumulación';
    case 'distribution':
      return 'Posible Distribución';
    case 'redistribution':
      return 'Posible Redistribución';
    case 'markup':
      return 'Tendencia Alcista (Markup)';
    case 'markdown':
      return 'Tendencia Bajista (Markdown)';
    default:
      return 'Estructura en transición';
  }
}

function buildActionRecommendation(params: {
  structure: WyckoffStructureType;
  phase: WyckoffPhase;
  currentPrice: number | null;
  tradingRange: WyckoffTradingRange | null;
  operatingZones: WyckoffOperatingZones;
  hasClimaxWarning: boolean;
  confidencePct: number;
}): WyckoffActionRecommendation {
  const {
    structure,
    phase,
    currentPrice,
    tradingRange,
    operatingZones,
    hasClimaxWarning,
    confidencePct,
  } = params;

  const disclaimer =
    'Orientación técnica basada en reglas Wyckoff (no constituye asesoramiento financiero). Confirma en una temporalidad superior y ajusta el tamaño de posición a tu riesgo.';

  const calcPct = (from: number | null, to: number | null): number | null => {
    if (from === null || to === null || from <= 0) return null;
    return Number((((to - from) / from) * 100).toFixed(2));
  };

  const entryZone = operatingZones.idealEntryZone;
  const stop = operatingZones.invalidationPrice;
  const target = operatingZones.targetPrice;

  // 1. Bullish range structures (Accumulation / Reaccumulation)
  if ((structure === 'accumulation' || structure === 'reaccumulation') && tradingRange && currentPrice !== null) {
    const inOrNearEntryZone =
      entryZone !== null &&
      currentPrice >= entryZone.low * 0.985 &&
      currentPrice <= entryZone.high * 1.02;
    const upsidePct = calcPct(currentPrice, target);
    const downsideRiskPct =
      stop !== null && currentPrice > stop ? Number((((currentPrice - stop) / currentPrice) * 100).toFixed(2)) : null;

    if ((phase === 'C' || phase === 'D') && inOrNearEntryZone) {
      return {
        action: 'buy_entry',
        badge: 'PUNTO DE ENTRADA (COMPRA)',
        headline:
          phase === 'C'
            ? 'Zona favorable de entrada alcista tras sacudida (Fase C)'
            : 'Zona favorable de entrada alcista en apoyo LPS / Creek (Fase D)',
        summary: `El precio actual (${currentPrice}) está dentro de la zona operativa Wyckoff (${entryZone!.low} – ${entryZone!.high}) con estructura de ${structure === 'accumulation' ? 'acumulación' : 'reacumulación'} (${confidencePct}% confianza).`,
        currentPrice,
        triggerZoneLabel: 'Zona recomendada de entrada',
        triggerPriceLow: entryZone!.low,
        triggerPriceHigh: entryZone!.high,
        stopLossPrice: stop,
        takeProfitPrice: target,
        upsidePct,
        downsideRiskPct,
        steps: [
          `Valorar entrada escalonada entre ${entryZone!.low} y ${entryZone!.high} tras vela de confirmación alcista.`,
          stop !== null
            ? `Colocar Stop Loss estructural por debajo de ${stop} (invalidaría la acumulación).`
            : 'Definir un Stop Loss por debajo del último mínimo relevante.',
          target !== null
            ? `Objetivo orientativo de toma parcial/total de beneficios cerca de ${target} (proyección Causa-Efecto).`
            : 'Gestionar salida escalonada si aparece volumen climático de compra (BC).',
        ],
        disclaimer,
      };
    }

    if (phase === 'C' || phase === 'D' || phase === 'E') {
      return {
        action: 'prepare_buy',
        badge: 'ESPERAR RETROCESO PARA ENTRAR',
        headline: 'Estructura alcista confirmada, pero el precio se alejó de la zona ideal',
        summary: `La estructura favorece subidas, pero comprar ahora (${currentPrice}) aumenta la distancia al Stop (${stop ?? '—'}). Conviene esperar un apoyo ordenado (LPS) hacia ${entryZone ? `${entryZone.low} – ${entryZone.high}` : tradingRange.resistance}.`,
        currentPrice,
        triggerZoneLabel: 'Esperar retroceso (entrada óptima)',
        triggerPriceLow: entryZone?.low ?? tradingRange.resistance,
        triggerPriceHigh: entryZone?.high ?? tradingRange.resistance,
        stopLossPrice: stop,
        takeProfitPrice: target,
        upsidePct,
        downsideRiskPct,
        steps: [
          `Evitar perseguir el precio en ${currentPrice}; poner alerta de precio en ${entryZone?.high ?? tradingRange.resistance}.`,
          'Esperar retroceso con velas pequeñas y secado de volumen (LPS/BU).',
          target !== null
            ? `Si ya estás comprado, mantener mientras no pierda ${stop ?? tradingRange.support} con vista en ${target}.`
            : 'Si ya estás comprado, ir subiendo el Stop de protección bajo cada mínimo creciente.',
        ],
        disclaimer,
      };
    }

    // Phase A / B accumulation
    return {
      action: 'prepare_buy',
      badge: 'PREPARAR COMPRA (ESPERAR FASE C/D)',
      headline: `Posible suelo en formación (${phase === 'A' ? 'Fase A' : 'Fase B'}): aún sin gatillo de entrada`,
      summary: `El rango entre ${tradingRange.support} y ${tradingRange.resistance} está construyendo causa, pero todavía no se ha confirmado un Spring ni una ruptura clara (SOS).`,
      currentPrice,
      triggerZoneLabel: 'Zonas clave a vigilar para entrar',
      triggerPriceLow: tradingRange.support,
      triggerPriceHigh: tradingRange.resistance,
      stopLossPrice: stop,
      takeProfitPrice: target,
      upsidePct,
      downsideRiskPct,
      steps: [
        `Esperar una falsa ruptura con recuperación rápida en ${tradingRange.support} (Spring) o una ruptura alcista con volumen por encima de ${tradingRange.resistance} (SOS).`,
        'No anticiparse en mitad del rango lateral para evitar quedar atrapado en ruido.',
        `Revisar si el volumen en velas verdes supera al de velas rojas antes de entrar.`,
      ],
      disclaimer,
    };
  }

  // 2. Bearish range structures (Distribution / Redistribution)
  if ((structure === 'distribution' || structure === 'redistribution') && tradingRange && currentPrice !== null) {
    const downsidePct =
      target !== null && currentPrice > 0
        ? Number((((currentPrice - target) / currentPrice) * 100).toFixed(2))
        : null;
    const stopRiskPct =
      stop !== null && currentPrice > 0 && stop > currentPrice
        ? Number((((stop - currentPrice) / currentPrice) * 100).toFixed(2))
        : null;

    if (phase === 'C' || phase === 'D' || phase === 'E') {
      return {
        action: 'sell_or_take_profit',
        badge: 'PUNTO DE SALIDA / PROTEGER',
        headline:
          phase === 'C'
            ? 'Señal de alerta en techo (UTAD · Fase C): zona de salida / toma de beneficios'
            : 'Ruptura bajista confirmada (SOW · Fase D/E): salida recomendada si estás comprado',
        summary: `La estructura apunta a ${structure === 'distribution' ? 'distribución' : 'redistribución'} institucional (${confidencePct}% confianza). No es zona de compra; conviene asegurar beneficios o reducir exposición.`,
        currentPrice,
        triggerZoneLabel: 'Zona de salida / reducción',
        triggerPriceLow: entryZone?.low ?? tradingRange.support,
        triggerPriceHigh: entryZone?.high ?? tradingRange.resistance,
        stopLossPrice: stop,
        takeProfitPrice: target,
        upsidePct: downsidePct !== null ? -downsidePct : null,
        downsideRiskPct: stopRiskPct,
        steps: [
          `Si tienes posición abierta, valorar venta o toma parcial de beneficios en la zona ${entryZone ? `${entryZone.low} – ${entryZone.high}` : currentPrice}.`,
          `Evitar nuevas compras mientras el precio no recupere con fuerza ${stop ?? tradingRange.resistance}.`,
          target !== null
            ? `Riesgo de caída estructural hacia ${target} si la oferta mantiene el control.`
            : 'Proteger con Stop ajustado bajo el último mínimo relevante.',
        ],
        disclaimer,
      };
    }

    // Phase A / B distribution
    return {
      action: 'prepare_sell',
      badge: 'VIGILAR SALIDA (FASE A/B)',
      headline: 'Posible techo lateral en formación: extremar cautela y ajustar protección',
      summary: `El activo se mueve lateralmente entre ${tradingRange.support} y ${tradingRange.resistance} tras una subida previa. Aún no rompe el soporte, pero hay señales de enfriamiento.`,
      currentPrice,
      triggerZoneLabel: 'Soporte crítico de salida',
      triggerPriceLow: tradingRange.support,
      triggerPriceHigh: tradingRange.resistance,
      stopLossPrice: stop,
      takeProfitPrice: target,
      upsidePct: downsidePct !== null ? -downsidePct : null,
      downsideRiskPct: stopRiskPct,
      steps: [
        `Si estás comprado, vigilar muy de cerca el soporte ${tradingRange.support}: su pérdida con volumen confirmaría salida (SOW).`,
        `Evitar abrir nuevas compras pegadas a la resistencia ${tradingRange.resistance}.`,
        'Si rompe al alza con volumen sólido y consolida arriba, pasaría a ser una reacumulación alcista.',
      ],
      disclaimer,
    };
  }

  // 3. Clean Trend (Markup / Markdown)
  if (structure === 'markup' && currentPrice !== null) {
    return {
      action: hasClimaxWarning ? 'prepare_sell' : 'wait',
      badge: hasClimaxWarning ? 'VIGILAR AGOTAMIENTO / PROTEGER' : 'MANTENER / NO PERSEGUIR',
      headline: hasClimaxWarning
        ? 'Tendencia alcista avanzada con volumen climático: proteger beneficios'
        : 'Tendencia alcista activa (Fase E): mantener si estás dentro, esperar retroceso para entrar',
      summary: hasClimaxWarning
        ? `El activo está en tendencia alcista pero ha aparecido volumen climático reciente, posible antesala de una pausa o distribución.`
        : `El movimiento alcista ya está en marcha sin rango lateral reciente. Entrar en medio de un impulso eleva el riesgo de corrección.`,
      currentPrice,
      triggerZoneLabel: 'Soporte estructural de referencia',
      triggerPriceLow: stop,
      triggerPriceHigh: currentPrice,
      stopLossPrice: stop,
      takeProfitPrice: null,
      upsidePct: null,
      downsideRiskPct:
        stop !== null && currentPrice > stop
          ? Number((((currentPrice - stop) / currentPrice) * 100).toFixed(2))
          : null,
      steps: [
        stop !== null
          ? `Si ya estás comprado, mantener y proteger beneficios con Stop dinámico bajo ${stop}.`
          : 'Si ya estás comprado, dejar correr la tendencia ajustando Stop tras cada mínimo creciente.',
        'Si buscas entrar, esperar una corrección ordenada o un nuevo rango de reacumulación.',
        'Vigilar si aparece un Clímax de Compra (BC) + giro brusco como señal de salida.',
      ],
      disclaimer,
    };
  }

  if (structure === 'markdown' && currentPrice !== null) {
    return {
      action: 'sell_or_take_profit',
      badge: 'EVITAR COMPRA / SALIDA',
      headline: 'Tendencia bajista activa (Fase E): no intentar atrapar el cuchillo cayendo',
      summary: `La oferta domina el movimiento y todavía no hay rango de acumulación ni clímax de parada confirmado.`,
      currentPrice,
      triggerZoneLabel: 'Resistencia de invalidación bajista',
      triggerPriceLow: currentPrice,
      triggerPriceHigh: stop,
      stopLossPrice: stop,
      takeProfitPrice: null,
      upsidePct: null,
      downsideRiskPct: null,
      steps: [
        'Evitar compras prematuras hasta ver una parada clara (Clímax de Venta SC + Rally Automático AR).',
        stop !== null
          ? `La debilidad solo empezaría a remitir recuperando ${stop} con volumen comprador.`
          : 'Esperar formación de suelo lateral (Fase B/C) antes de plantear entrada.',
        'Si mantienes posición perdedora, revisar tu nivel máximo de riesgo.',
      ],
      disclaimer,
    };
  }

  // Fallback: undefined / insufficient bars
  return {
    action: 'wait',
    badge: 'ESPERAR (SIN SEÑAL CLARA)',
    headline: 'Sin punto claro de entrada ni salida en este marco temporal',
    summary:
      'No se aprecia una estructura Wyckoff suficientemente limpia en las velas actuales. Prueba con un horizonte de 6M o 1A en velas diarias (1D).',
    currentPrice,
    triggerZoneLabel: 'Sin zona operativa definida',
    triggerPriceLow: null,
    triggerPriceHigh: null,
    stopLossPrice: null,
    takeProfitPrice: null,
    upsidePct: null,
    downsideRiskPct: null,
    steps: [
      'Cambia el periodo a 6M o 1A con velas 1D para dar contexto institucional al gráfico.',
      'Activa el botón «Wyckoff» del gráfico para comprobar visualmente si existe un rango lateral.',
      'Espera a que el precio muestre un rango o tendencia más definidos antes de operar.',
    ],
    disclaimer,
  };
}

/**
 * Pure, deterministic Wyckoff structural analyzer based on:
 * - Market waves & consolidation ranges (Law of Cause & Effect)
 * - Relative volume vs candle spread (Law of Effort & Result)
 * - Up-bar vs down-bar volume balance (Law of Supply & Demand)
 * - Phases A-E & key Wyckoff events (PS/SC/PSY/BC/AR/ST/Spring/UTAD/Test/SOS/SOW/LPS/LPSY)
 */
export function analyzeWyckoffStructure(
  bars: OHLCVBar[],
  configOverrides: Partial<WyckoffConfig> = {}
): WyckoffAnalysisResult {
  const cfg: WyckoffConfig = { ...DEFAULT_WYCKOFF_CONFIG, ...configOverrides };
  const n = bars.length;

  if (n < cfg.minBars) {
    return {
      structure: 'undefined',
      structureLabel: 'Datos insuficientes',
      phase: 'N/A',
      phaseLabel: `Se necesitan al menos ${cfg.minBars} velas para lectura Wyckoff`,
      confidencePct: 0,
      priorTrend: 'sideways',
      hasReliableVolume: evaluateVolumeReliability(bars),
      tradingRange: null,
      events: [],
      laws: {
        supplyDemand: {
          bias: 'balanced',
          label: 'Sin muestra suficiente',
          summary: 'Amplía el periodo del gráfico para analizar la relación entre oferta y demanda.',
          upDownVolumeRatio: null,
        },
        causeEffect: {
          causeBars: 0,
          rangePct: null,
          projectedUpsideTarget: null,
          projectedDownsideTarget: null,
          summary: 'Aún no hay suficientes sesiones para medir causa acumulada.',
        },
        effortResult: {
          hasReliableVolume: false,
          anomaliesCount: 0,
          recentAnomalies: [],
          summary: 'Se requieren más velas para calcular volumen relativo y esfuerzo/resultado.',
        },
      },
      operatingZones: {
        bias: 'neutral',
        idealEntryZone: null,
        invalidationPrice: null,
        targetPrice: null,
        riskRewardRatio: null,
        cautionNote: 'Selecciona un periodo más amplio (p. ej. 3M, 6M o 1A en velas 1D).',
      },
      actionRecommendation: buildActionRecommendation({
        structure: 'undefined',
        phase: 'N/A',
        currentPrice: bars[n - 1]?.close ?? null,
        tradingRange: null,
        operatingZones: {
          bias: 'neutral',
          idealEntryZone: null,
          invalidationPrice: null,
          targetPrice: null,
          riskRewardRatio: null,
          cautionNote: '',
        },
        hasClimaxWarning: false,
        confidencePct: 0,
      }),
      reasons: [`Solo hay ${n} velas visibles; amplía el periodo para detectar rangos y fases.`],
      nextWatchNote: 'Aumenta el horizonte temporal para permitir la detección de estructura Wyckoff.',
      barsAnalyzed: n,
    };
  }

  const hasReliableVolume = evaluateVolumeReliability(bars);
  const volumes = bars.map((b) => b.volume);
  const spreads = bars.map((b) => Math.max(0.00001, b.high - b.low));
  const volAvg = computeRollingAverage(volumes, 20);
  const spreadAvg = computeRollingAverage(spreads, 14);
  const atr14 = calculateATR(bars, 14);
  const closes = bars.map((b) => b.close);
  const sma20 = calculateSMA(closes, 20);
  const sma50 = calculateSMA(closes, 50);

  const lookback = n < 45 ? 2 : n < 140 ? 3 : 4;
  const swings = detectSwings(bars, lookback);
  const anomalies = detectVolumeAnomalies(bars, volAvg, spreadAvg, hasReliableVolume, cfg);

  // Law 1: Supply vs Demand over last 15 bars
  const recentWindow = bars.slice(-15);
  let upVol = 0;
  let downVol = 0;
  let upBarsCount = 0;
  let downBarsCount = 0;
  for (const b of recentWindow) {
    if (b.close >= b.open) {
      upVol += b.volume;
      upBarsCount++;
    } else {
      downVol += b.volume;
      downBarsCount++;
    }
  }
  const upDownVolumeRatio =
    hasReliableVolume && downVol > 0 ? Number((upVol / downVol).toFixed(2)) : null;

  let supplyDemandBias: 'demand' | 'supply' | 'balanced' = 'balanced';
  if (upDownVolumeRatio !== null) {
    if (upDownVolumeRatio >= 1.25) supplyDemandBias = 'demand';
    else if (upDownVolumeRatio <= 0.8) supplyDemandBias = 'supply';
  } else {
    if (upBarsCount >= downBarsCount + 4) supplyDemandBias = 'demand';
    else if (downBarsCount >= upBarsCount + 4) supplyDemandBias = 'supply';
  }

  const tradingRange = detectTradingRange(bars, swings, atr14);
  const lastBar = bars[n - 1];

  const getVolRatio = (idx: number): number | null =>
    hasReliableVolume && volAvg[idx] > 0 ? Number((bars[idx].volume / volAvg[idx]).toFixed(2)) : null;

  // =========================================================================
  // CASE 1: TRADING RANGE DETECTED -> Evaluate Accumulation vs Distribution
  // =========================================================================
  if (tradingRange) {
    const priorTrend = detectPriorTrend(bars, tradingRange.startIndex + 4);
    const { startIndex, support, resistance, midpoint, height } = tradingRange;
    const rangeEndSearch = Math.min(n - 1, startIndex + Math.max(10, Math.floor(tradingRange.durationBars * 0.45)));

    // --- Candidate Accumulation events ---
    const accEvents: WyckoffEventMarker[] = [];
    let accScore = 0;
    if (priorTrend === 'down') accScore += 28;
    else if (priorTrend === 'up') accScore += 10; // Could be reaccumulation

    // SC: lowest low in first 45% of range
    let scIdx = startIndex;
    for (let i = startIndex; i <= rangeEndSearch; i++) {
      if (bars[i].low < bars[scIdx].low) scIdx = i;
    }
    const scVolRatio = getVolRatio(scIdx);
    if (scVolRatio !== null && scVolRatio >= 1.3) accScore += 12;

    // Optional PS before SC
    for (let i = Math.max(2, scIdx - 8); i < scIdx - 1; i++) {
      const vr = getVolRatio(i);
      const sp = Math.max(0.00001, bars[i].high - bars[i].low);
      const lowerWick = (Math.min(bars[i].open, bars[i].close) - bars[i].low) / sp;
      if (bars[i].close < bars[i].open && ((vr !== null && vr >= 1.45) || lowerWick >= 0.45)) {
        accEvents.push({
          id: `wy-ps-${i}`,
          code: 'PS',
          label: 'Soporte Preliminar',
          description: 'Primer intento institucional de frenar la caída antes del clímax.',
          phase: 'A',
          barIndex: i,
          time: bars[i].time,
          price: bars[i].low,
          position: 'below',
          tone: 'neutral',
          volumeRatio: vr,
        });
        break;
      }
    }

    accEvents.push({
      id: `wy-sc-${scIdx}`,
      code: 'SC',
      label: 'Clímax de Venta',
      description: 'Mínimo climático que marca el límite inferior (soporte) del rango.',
      phase: 'A',
      barIndex: scIdx,
      time: bars[scIdx].time,
      price: bars[scIdx].low,
      position: 'below',
      tone: 'bullish',
      volumeRatio: scVolRatio,
    });

    // AR (Automatic Rally): highest high shortly after SC
    let arAccIdx = Math.min(n - 1, scIdx + 1);
    const arAccLimit = Math.min(n - 1, scIdx + Math.max(8, Math.floor(tradingRange.durationBars * 0.35)));
    for (let i = scIdx + 1; i <= arAccLimit; i++) {
      if (bars[i].high > bars[arAccIdx].high) arAccIdx = i;
    }
    if (arAccIdx > scIdx) {
      accEvents.push({
        id: `wy-ar-acc-${arAccIdx}`,
        code: 'AR',
        label: 'Rally Automático',
        description: 'Rebote brusco tras el clímax que define el techo (Creek) del rango.',
        phase: 'A',
        barIndex: arAccIdx,
        time: bars[arAccIdx].time,
        price: bars[arAccIdx].high,
        position: 'above',
        tone: 'neutral',
        volumeRatio: getVolRatio(arAccIdx),
      });
    }

    // ST (Secondary Test): return near support after AR
    let stAccIdx: number | null = null;
    for (let i = arAccIdx + 2; i < n - 1; i++) {
      if (bars[i].low <= support + height * 0.25 && bars[i].close >= support - height * 0.08) {
        stAccIdx = i;
        break;
      }
    }
    if (stAccIdx !== null) {
      const stVr = getVolRatio(stAccIdx);
      if (stVr !== null && scVolRatio !== null && stVr < scVolRatio) accScore += 10;
      accEvents.push({
        id: `wy-st-acc-${stAccIdx}`,
        code: 'ST',
        label: 'Test Secundario',
        description: 'Retorno a la zona de soporte confirmando menor presión vendedora (inicio Fase B).',
        phase: 'B',
        barIndex: stAccIdx,
        time: bars[stAccIdx].time,
        price: bars[stAccIdx].low,
        position: 'below',
        tone: 'neutral',
        volumeRatio: stVr,
      });
    }

    // Spring (Phase C): false break below support after ST/AR with fast recovery back inside range
    let springIdx: number | null = null;
    const springSearchStart = (stAccIdx ?? arAccIdx) + 2;
    for (let i = springSearchStart; i < n; i++) {
      const b = bars[i];
      const next = bars[i + 1];
      const brokeBelow =
        b.low < support && (support - b.low) / Math.max(1e-8, support) <= cfg.maxFalseBreakPct;
      const recoveredSameBar = b.close >= support - height * 0.05;
      const recoveredNextBar = next ? next.close >= support + height * 0.04 : false;
      if (brokeBelow && (recoveredSameBar || recoveredNextBar)) {
        springIdx = i;
        break;
      }
    }
    if (springIdx !== null) {
      accScore += 24;
      accEvents.push({
        id: `wy-spring-${springIdx}`,
        code: 'Spring',
        label: 'Spring / Sacudida (Fase C)',
        description:
          'Falsa ruptura por debajo del soporte para barrer stops y absorber oferta antes del giro alcista.',
        phase: 'C',
        barIndex: springIdx,
        time: bars[springIdx].time,
        price: bars[springIdx].low,
        position: 'below',
        tone: 'bullish',
        volumeRatio: getVolRatio(springIdx),
      });

      // Optional dry-volume Test after Spring
      for (let i = springIdx + 1; i < Math.min(n, springIdx + 8); i++) {
        const b = bars[i];
        const vr = getVolRatio(i);
        if (
          b.low > bars[springIdx].low &&
          b.low <= support + height * 0.3 &&
          (vr === null || vr <= 0.95)
        ) {
          accScore += 8;
          accEvents.push({
            id: `wy-test-acc-${i}`,
            code: 'Test',
            label: 'Test del Spring',
            description: 'Prueba secundaria con menor volumen validando la ausencia de oferta.',
            phase: 'C',
            barIndex: i,
            time: b.time,
            price: b.low,
            position: 'below',
            tone: 'bullish',
            volumeRatio: vr,
          });
          break;
        }
      }
    }

    // SOS (Sign of Strength / Phase D): decisive close above resistance
    let sosIdx: number | null = null;
    const sosSearchStart = (springIdx ?? stAccIdx ?? arAccIdx) + 1;
    for (let i = sosSearchStart; i < n; i++) {
      const b = bars[i];
      const vr = getVolRatio(i);
      const spRatio = (b.high - b.low) / Math.max(1e-8, spreadAvg[i] || 1);
      if (b.close > resistance && b.close > b.open && (spRatio >= 0.95 || (vr !== null && vr >= 1.15))) {
        sosIdx = i;
        break;
      }
    }
    if (sosIdx !== null) {
      accScore += 22;
      accEvents.push({
        id: `wy-sos-${sosIdx}`,
        code: 'SOS',
        label: 'Señal de Fortaleza (SOS)',
        description: 'Ruptura alcista del techo (Creek) confirmando dominio de la demanda.',
        phase: 'D',
        barIndex: sosIdx,
        time: bars[sosIdx].time,
        price: bars[sosIdx].high,
        position: 'above',
        tone: 'bullish',
        volumeRatio: getVolRatio(sosIdx),
      });

      // LPS (Last Point of Support / BU): pullback holding near/above resistance
      for (let i = sosIdx + 1; i < n; i++) {
        const b = bars[i];
        if (b.low <= resistance + height * 0.25 && b.close >= resistance - height * 0.12) {
          accScore += 8;
          accEvents.push({
            id: `wy-lps-${i}`,
            code: 'LPS',
            label: 'Último Punto de Soporte (LPS/BU)',
            description: 'Retroceso ordenado sobre el antiguo techo convertido en soporte.',
            phase: 'D',
            barIndex: i,
            time: b.time,
            price: b.low,
            position: 'below',
            tone: 'bullish',
            volumeRatio: getVolRatio(i),
          });
          break;
        }
      }
    }

    if (supplyDemandBias === 'demand') accScore += 12;
    if (lastBar.close > midpoint) accScore += 8;

    // --- Candidate Distribution events (mirror) ---
    const distEvents: WyckoffEventMarker[] = [];
    let distScore = 0;
    if (priorTrend === 'up') distScore += 28;
    else if (priorTrend === 'down') distScore += 10; // Could be redistribution

    // BC: highest high in first 45% of range
    let bcIdx = startIndex;
    for (let i = startIndex; i <= rangeEndSearch; i++) {
      if (bars[i].high > bars[bcIdx].high) bcIdx = i;
    }
    const bcVolRatio = getVolRatio(bcIdx);
    if (bcVolRatio !== null && bcVolRatio >= 1.3) distScore += 12;

    // Optional PSY before BC
    for (let i = Math.max(2, bcIdx - 8); i < bcIdx - 1; i++) {
      const vr = getVolRatio(i);
      const sp = Math.max(0.00001, bars[i].high - bars[i].low);
      const upperWick = (bars[i].high - Math.max(bars[i].open, bars[i].close)) / sp;
      if (bars[i].close > bars[i].open && ((vr !== null && vr >= 1.45) || upperWick >= 0.45)) {
        distEvents.push({
          id: `wy-psy-${i}`,
          code: 'PSY',
          label: 'Oferta Preliminar',
          description: 'Primera aparición de ventas institucionales frenando la subida.',
          phase: 'A',
          barIndex: i,
          time: bars[i].time,
          price: bars[i].high,
          position: 'above',
          tone: 'neutral',
          volumeRatio: vr,
        });
        break;
      }
    }

    distEvents.push({
      id: `wy-bc-${bcIdx}`,
      code: 'BC',
      label: 'Clímax de Compra',
      description: 'Máximo climático de euforia que fija el techo del rango.',
      phase: 'A',
      barIndex: bcIdx,
      time: bars[bcIdx].time,
      price: bars[bcIdx].high,
      position: 'above',
      tone: 'bearish',
      volumeRatio: bcVolRatio,
    });

    // AR (Automatic Reaction): lowest low shortly after BC
    let arDistIdx = Math.min(n - 1, bcIdx + 1);
    const arDistLimit = Math.min(n - 1, bcIdx + Math.max(8, Math.floor(tradingRange.durationBars * 0.35)));
    for (let i = bcIdx + 1; i <= arDistLimit; i++) {
      if (bars[i].low < bars[arDistIdx].low) arDistIdx = i;
    }
    if (arDistIdx > bcIdx) {
      distEvents.push({
        id: `wy-ar-dist-${arDistIdx}`,
        code: 'AR',
        label: 'Reacción Automática',
        description: 'Caída rápida tras el clímax que define el soporte inferior del rango.',
        phase: 'A',
        barIndex: arDistIdx,
        time: bars[arDistIdx].time,
        price: bars[arDistIdx].low,
        position: 'below',
        tone: 'neutral',
        volumeRatio: getVolRatio(arDistIdx),
      });
    }

    // ST (Secondary Test): return near resistance after AR
    let stDistIdx: number | null = null;
    for (let i = arDistIdx + 2; i < n - 1; i++) {
      if (bars[i].high >= resistance - height * 0.25 && bars[i].close <= resistance + height * 0.08) {
        stDistIdx = i;
        break;
      }
    }
    if (stDistIdx !== null) {
      const stVr = getVolRatio(stDistIdx);
      if (stVr !== null && bcVolRatio !== null && stVr < bcVolRatio) distScore += 10;
      distEvents.push({
        id: `wy-st-dist-${stDistIdx}`,
        code: 'ST',
        label: 'Test Secundario',
        description: 'Prueba en la zona alta del rango con menor empuje comprador (Fase B).',
        phase: 'B',
        barIndex: stDistIdx,
        time: bars[stDistIdx].time,
        price: bars[stDistIdx].high,
        position: 'above',
        tone: 'neutral',
        volumeRatio: stVr,
      });
    }

    // UTAD (Phase C): false breakout above resistance with rejection back inside range
    let utadIdx: number | null = null;
    const utadSearchStart = (stDistIdx ?? arDistIdx) + 2;
    for (let i = utadSearchStart; i < n; i++) {
      const b = bars[i];
      const next = bars[i + 1];
      const brokeAbove =
        b.high > resistance && (b.high - resistance) / Math.max(1e-8, resistance) <= cfg.maxFalseBreakPct;
      const rejectedSameBar = b.close <= resistance + height * 0.05;
      const rejectedNextBar = next ? next.close <= resistance - height * 0.04 : false;
      if (brokeAbove && (rejectedSameBar || rejectedNextBar)) {
        utadIdx = i;
        break;
      }
    }
    if (utadIdx !== null) {
      distScore += 24;
      distEvents.push({
        id: `wy-utad-${utadIdx}`,
        code: 'UTAD',
        label: 'UTAD / Trampa alcista (Fase C)',
        description:
          'Falsa ruptura sobre la resistencia para atraer compradores tardíos antes de la caída.',
        phase: 'C',
        barIndex: utadIdx,
        time: bars[utadIdx].time,
        price: bars[utadIdx].high,
        position: 'above',
        tone: 'bearish',
        volumeRatio: getVolRatio(utadIdx),
      });
    }

    // SOW (Sign of Weakness / Phase D): decisive close below support
    let sowIdx: number | null = null;
    const sowSearchStart = (utadIdx ?? stDistIdx ?? arDistIdx) + 1;
    for (let i = sowSearchStart; i < n; i++) {
      const b = bars[i];
      const vr = getVolRatio(i);
      const spRatio = (b.high - b.low) / Math.max(1e-8, spreadAvg[i] || 1);
      if (b.close < support && b.close < b.open && (spRatio >= 0.95 || (vr !== null && vr >= 1.15))) {
        sowIdx = i;
        break;
      }
    }
    if (sowIdx !== null) {
      distScore += 22;
      distEvents.push({
        id: `wy-sow-${sowIdx}`,
        code: 'SOW',
        label: 'Señal de Debilidad (SOW)',
        description: 'Ruptura bajista del soporte confirmando control de la oferta.',
        phase: 'D',
        barIndex: sowIdx,
        time: bars[sowIdx].time,
        price: bars[sowIdx].low,
        position: 'below',
        tone: 'bearish',
        volumeRatio: getVolRatio(sowIdx),
      });

      // LPSY (Last Point of Supply): weak bounce failing near support
      for (let i = sowIdx + 1; i < n; i++) {
        const b = bars[i];
        if (b.high >= support - height * 0.25 && b.close <= support + height * 0.12) {
          distScore += 8;
          distEvents.push({
            id: `wy-lpsy-${i}`,
            code: 'LPSY',
            label: 'Último Punto de Oferta (LPSY)',
            description: 'Rebote débil rechazado en el antiguo soporte ahora resistencia.',
            phase: 'D',
            barIndex: i,
            time: b.time,
            price: b.high,
            position: 'above',
            tone: 'bearish',
            volumeRatio: getVolRatio(i),
          });
          break;
        }
      }
    }

    if (supplyDemandBias === 'supply') distScore += 12;
    if (lastBar.close < midpoint) distScore += 8;

    const isBullishStructure = accScore >= distScore;
    const chosenEvents = (isBullishStructure ? accEvents : distEvents).sort(
      (a, b) => a.barIndex - b.barIndex
    );

    const structure: WyckoffStructureType = isBullishStructure
      ? priorTrend === 'up'
        ? 'reaccumulation'
        : 'accumulation'
      : priorTrend === 'down'
      ? 'redistribution'
      : 'distribution';

    // Determine Phase A-E
    const recent3 = bars.slice(-3);
    const sustainedAbove = recent3.every((b) => b.close > resistance);
    const sustainedBelow = recent3.every((b) => b.close < support);

    let phase: WyckoffPhase = 'B';
    if (isBullishStructure) {
      if (sustainedAbove && sosIdx !== null) phase = 'E';
      else if (sosIdx !== null) phase = 'D';
      else if (springIdx !== null) phase = 'C';
      else if (stAccIdx !== null || tradingRange.durationBars >= 12) phase = 'B';
      else phase = 'A';
    } else {
      if (sustainedBelow && sowIdx !== null) phase = 'E';
      else if (sowIdx !== null) phase = 'D';
      else if (utadIdx !== null) phase = 'C';
      else if (stDistIdx !== null || tradingRange.durationBars >= 12) phase = 'B';
      else phase = 'A';
    }

    const winningScore = Math.max(accScore, distScore);
    const margin = Math.abs(accScore - distScore);
    const rawConfidence = Math.min(
      92,
      Math.max(38, Math.round(35 + winningScore * 0.45 + margin * 0.45 - (hasReliableVolume ? 0 : 12)))
    );

    const causeMultiplier = tradingRange.durationBars >= 35 ? 1.25 : 1.0;
    const projectedUpsideTarget = roundPrice(resistance + height * causeMultiplier);
    const projectedDownsideTarget = roundPrice(Math.max(0.01, support - height * causeMultiplier));

    const reasons: string[] = [
      `Rango lateral detectado de ${tradingRange.durationBars} velas entre ${support} y ${resistance} (${tradingRange.widthPct}% de amplitud).`,
      priorTrend === 'down'
        ? 'Contexto previo bajista, compatible con proceso de absorción/acumulación.'
        : priorTrend === 'up'
        ? 'Contexto previo alcista, compatible con distribución o reacumulación.'
        : 'Contexto previo lateral sin tendencia dominante marcada.',
    ];
    if (isBullishStructure && springIdx !== null) {
      reasons.push(`Sacudida tipo Spring detectada en ${bars[springIdx].time} con recuperación dentro del rango.`);
    }
    if (isBullishStructure && sosIdx !== null) {
      reasons.push(`Señal de fortaleza (SOS) rompiendo la resistencia ${resistance} en ${bars[sosIdx].time}.`);
    }
    if (!isBullishStructure && utadIdx !== null) {
      reasons.push(`Falsa ruptura alcista (UTAD) detectada sobre ${resistance} en ${bars[utadIdx].time}.`);
    }
    if (!isBullishStructure && sowIdx !== null) {
      reasons.push(`Señal de debilidad (SOW) perdiendo el soporte ${support} en ${bars[sowIdx].time}.`);
    }
    if (!hasReliableVolume) {
      reasons.push('Aviso: este activo no reporta volumen real fiable; la lectura se basa en estructura de precio.');
    }

    const atrPad = atr14 ?? height * 0.18;
    const operatingZones = isBullishStructure
      ? (() => {
          const entryLow = phase === 'D' || phase === 'E' ? roundPrice(resistance - height * 0.08) : support;
          const entryHigh = phase === 'D' || phase === 'E' ? roundPrice(resistance + height * 0.12) : roundPrice(support + height * 0.22);
          const springLow = springIdx !== null ? bars[springIdx].low : support;
          const invalidation = roundPrice(Math.max(0.01, Math.min(springLow, support) - atrPad * 0.5));
          const midEntry = (entryLow + entryHigh) / 2;
          const risk = Math.max(0.0001, midEntry - invalidation);
          const reward = Math.max(0, projectedUpsideTarget - midEntry);
          return {
            bias: 'bullish' as const,
            idealEntryZone: {
              low: entryLow,
              high: entryHigh,
              label:
                phase === 'D' || phase === 'E'
                  ? 'Zona de apoyo LPS / Back Up sobre el Creek'
                  : 'Zona baja del rango / Test del Spring (Fase C)',
            },
            invalidationPrice: invalidation,
            targetPrice: projectedUpsideTarget,
            riskRewardRatio: Number((reward / risk).toFixed(2)),
            cautionNote:
              'Referencia estructural educativa: espera confirmación de giro y secado de volumen antes de actuar.',
          };
        })()
      : (() => {
          const entryLow = phase === 'D' || phase === 'E' ? roundPrice(support - height * 0.12) : roundPrice(resistance - height * 0.22);
          const entryHigh = phase === 'D' || phase === 'E' ? roundPrice(support + height * 0.08) : resistance;
          const utadHigh = utadIdx !== null ? bars[utadIdx].high : resistance;
          const invalidation = roundPrice(Math.max(utadHigh, resistance) + atrPad * 0.5);
          const midEntry = (entryLow + entryHigh) / 2;
          const risk = Math.max(0.0001, invalidation - midEntry);
          const reward = Math.max(0, midEntry - projectedDownsideTarget);
          return {
            bias: 'bearish' as const,
            idealEntryZone: {
              low: entryLow,
              high: entryHigh,
              label:
                phase === 'D' || phase === 'E'
                  ? 'Zona de rebote LPSY bajo el soporte perdido'
                  : 'Zona alta del rango / Test tras UTAD (Fase C)',
            },
            invalidationPrice: invalidation,
            targetPrice: projectedDownsideTarget,
            riskRewardRatio: Number((reward / risk).toFixed(2)),
            cautionNote:
              'Referencia estructural educativa: vigila riesgo de caída o protección de beneficios si estás comprado.',
          };
        })();

    const nextWatchNote = isBullishStructure
      ? phase === 'B'
        ? `Vigilar posible sacudida (Spring) por debajo de ${support} o ruptura alcista con volumen por encima de ${resistance}.`
        : phase === 'C'
        ? `Confirmar continuación hacia ${resistance} con velas alcistas amplias y volumen creciente (SOS).`
        : `Vigilar retrocesos con volumen seco sobre ${resistance} (LPS) manteniendo invalidación bajo ${operatingZones.invalidationPrice}.`
      : phase === 'B'
      ? `Vigilar posible trampa alcista (UTAD) sobre ${resistance} o pérdida del soporte ${support} con volumen (SOW).`
      : phase === 'C'
      ? `Confirmar debilidad hacia ${support} tras el rechazo en zona alta.`
      : `Vigilar rebotes débiles hacia ${support} (LPSY); la estructura bajista se invalidaría recuperando ${operatingZones.invalidationPrice}.`;

    return {
      structure,
      structureLabel: getStructureLabel(structure),
      phase,
      phaseLabel: getPhaseLabel(phase, structure),
      confidencePct: rawConfidence,
      priorTrend,
      hasReliableVolume,
      tradingRange,
      events: chosenEvents,
      laws: {
        supplyDemand: {
          bias: supplyDemandBias,
          label:
            supplyDemandBias === 'demand'
              ? 'Predomina la Demanda'
              : supplyDemandBias === 'supply'
              ? 'Predomina la Oferta'
              : 'Equilibrio Oferta / Demanda',
          summary:
            upDownVolumeRatio !== null
              ? `Ratio volumen alcista/bajista (15 velas): ${upDownVolumeRatio}x.`
              : `Balance de velas (15 sesiones): ${upBarsCount} alcistas frente a ${downBarsCount} bajistas.`,
          upDownVolumeRatio,
        },
        causeEffect: {
          causeBars: tradingRange.durationBars,
          rangePct: tradingRange.widthPct,
          projectedUpsideTarget,
          projectedDownsideTarget,
          summary: `Causa construida durante ${tradingRange.durationBars} velas (${tradingRange.widthPct}% de amplitud). Proyección 1:1 orientativa: ${
            isBullishStructure ? projectedUpsideTarget : projectedDownsideTarget
          }.`,
        },
        effortResult: {
          hasReliableVolume,
          anomaliesCount: anomalies.length,
          recentAnomalies: anomalies.slice(-4).reverse(),
          summary: !hasReliableVolume
            ? 'Activo sin volumen real en origen: evaluación de esfuerzo/resultado no disponible.'
            : anomalies.length > 0
            ? `${anomalies.length} anomalía(s) de volumen/desplazamiento detectadas en el periodo.`
            : 'Volumen proporcionado al desplazamiento de las velas (sin anomalías extremas recientes).',
        },
      },
      operatingZones,
      actionRecommendation: buildActionRecommendation({
        structure,
        phase,
        currentPrice: roundPrice(lastBar.close),
        tradingRange,
        operatingZones,
        hasClimaxWarning: anomalies.some(
          (a) => a.barIndex >= n - 6 && (a.kind === 'climax_up' || a.kind === 'climax_down')
        ),
        confidencePct: rawConfidence,
      }),
      reasons,
      nextWatchNote,
      barsAnalyzed: n,
    };
  }

  // =========================================================================
  // CASE 2: NO CONSOLIDATION RANGE -> Clean Trend (Markup / Markdown Phase E)
  // =========================================================================
  const lastSma20 = sma20[n - 1];
  const lastSma50 = sma50[n - 1];
  const overallTrend = detectPriorTrend(bars, n);

  const isUpTrend =
    overallTrend === 'up' ||
    (lastSma20 !== null && lastSma50 !== null && lastBar.close > lastSma20 && lastSma20 > lastSma50);
  const isDownTrend =
    overallTrend === 'down' ||
    (lastSma20 !== null && lastSma50 !== null && lastBar.close < lastSma20 && lastSma20 < lastSma50);

  const structure: WyckoffStructureType = isUpTrend
    ? 'markup'
    : isDownTrend
    ? 'markdown'
    : 'undefined';
  const phase: WyckoffPhase = structure === 'markup' || structure === 'markdown' ? 'E' : 'N/A';

  const recentHighs = swings.filter((s) => s.kind === 'high').slice(-2);
  const recentLows = swings.filter((s) => s.kind === 'low').slice(-2);
  const lastSwingLow = recentLows[recentLows.length - 1]?.price ?? null;
  const lastSwingHigh = recentHighs[recentHighs.length - 1]?.price ?? null;

  const trendEvents: WyckoffEventMarker[] = [];
  const lastClimax = anomalies
    .slice()
    .reverse()
    .find((a) => a.kind === 'climax_up' || a.kind === 'climax_down');
  if (lastClimax) {
    trendEvents.push({
      id: `wy-trend-climax-${lastClimax.barIndex}`,
      code: lastClimax.kind === 'climax_up' ? 'BC' : 'SC',
      label: lastClimax.kind === 'climax_up' ? 'Posible Clímax de Compra' : 'Posible Clímax de Venta',
      description: lastClimax.detail,
      phase: 'A',
      barIndex: lastClimax.barIndex,
      time: lastClimax.time,
      price: lastClimax.price,
      position: lastClimax.kind === 'climax_up' ? 'above' : 'below',
      tone: lastClimax.kind === 'climax_up' ? 'bearish' : 'bullish',
      volumeRatio: lastClimax.volumeRatio,
    });
  }

  const trendOperatingZones: WyckoffOperatingZones = {
    bias: structure === 'markup' ? 'bullish' : structure === 'markdown' ? 'bearish' : 'neutral',
    idealEntryZone: null,
    invalidationPrice:
      structure === 'markup'
        ? lastSwingLow !== null
          ? roundPrice(lastSwingLow)
          : null
        : structure === 'markdown'
        ? lastSwingHigh !== null
          ? roundPrice(lastSwingHigh)
          : null
        : null,
    targetPrice: null,
    riskRewardRatio: null,
    cautionNote:
      'En tendencia activa (Fase E), Wyckoff recomienda evitar perseguir el precio y esperar retrocesos o una nueva estructura de reacumulación/redistribución.',
  };

  const trendConfidence = structure === 'undefined' ? 35 : hasReliableVolume ? 68 : 56;

  return {
    structure,
    structureLabel: getStructureLabel(structure),
    phase,
    phaseLabel: getPhaseLabel(phase, structure),
    confidencePct: trendConfidence,
    priorTrend: overallTrend,
    hasReliableVolume,
    tradingRange: null,
    events: trendEvents,
    laws: {
      supplyDemand: {
        bias: supplyDemandBias,
        label:
          supplyDemandBias === 'demand'
            ? 'Predomina la Demanda'
            : supplyDemandBias === 'supply'
            ? 'Predomina la Oferta'
            : 'Equilibrio Oferta / Demanda',
        summary:
          upDownVolumeRatio !== null
            ? `Ratio volumen alcista/bajista (15 velas): ${upDownVolumeRatio}x.`
            : `Balance de velas (15 sesiones): ${upBarsCount} alcistas frente a ${downBarsCount} bajistas.`,
        upDownVolumeRatio,
      },
      causeEffect: {
        causeBars: 0,
        rangePct: null,
        projectedUpsideTarget: null,
        projectedDownsideTarget: null,
        summary: 'El precio está en desplazamiento tendencial (sin rango lateral activo en este marco).',
      },
      effortResult: {
        hasReliableVolume,
        anomaliesCount: anomalies.length,
        recentAnomalies: anomalies.slice(-4).reverse(),
        summary: !hasReliableVolume
          ? 'Activo sin volumen real en origen: evaluación de esfuerzo/resultado no disponible.'
          : anomalies.length > 0
          ? `${anomalies.length} anomalía(s) de volumen detectadas; vigilar posible agotamiento de tendencia.`
          : 'Sin anomalías climáticas de volumen: la tendencia mantiene continuidad saludable.',
      },
    },
    operatingZones: trendOperatingZones,
    actionRecommendation: buildActionRecommendation({
      structure,
      phase,
      currentPrice: roundPrice(lastBar.close),
      tradingRange: null,
      operatingZones: trendOperatingZones,
      hasClimaxWarning: Boolean(lastClimax && lastClimax.barIndex >= n - 8),
      confidencePct: trendConfidence,
    }),
    reasons: [
      structure === 'markup'
        ? 'No se detecta rango lateral reciente: el precio desarrolla impulso alcista (Fase E).'
        : structure === 'markdown'
        ? 'No se detecta rango lateral reciente: el precio desarrolla impulso bajista (Fase E).'
        : 'Sin rango definido ni tendencia clara en las velas visibles.',
      lastClimax
        ? `Alerta de volumen climático reciente (${lastClimax.time}): vigilar si inicia una Fase A de parada.`
        : 'Sin señal de clímax que anticipe parada inminente.',
    ],
    nextWatchNote:
      structure === 'markup'
        ? 'Vigilar aparición de volumen climático alcista (BC) o pérdida del último mínimo relevante para detectar fin de tendencia.'
        : structure === 'markdown'
        ? 'Vigilar aparición de volumen climático bajista (SC) + rebote automático (AR) para detectar posible inicio de acumulación.'
        : 'Cambiar de temporalidad (p. ej. 4H o 1D) para identificar la estructura dominante.',
    barsAnalyzed: n,
  };
}
