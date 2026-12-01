import type { OrderSide } from '../../../../server/trading/types';
import { autoAnalyzeWyckoff } from '../../wyckoff-studio/engine/copilot';
import type { WyckoffCandle } from '../../wyckoff-studio/types';

export interface WyckoffOrderProposal {
  side: OrderSide;
  entry: number;
  sl: number;
  tp1: number;
  tp2: number;
  badge: string;
  setup: string;
  summary: string;
}

function roundPx(val: number, decimals: number): number {
  const f = 10 ** Math.max(0, Math.min(6, decimals));
  return Math.round(val * f) / f;
}

/**
 * Calcula una propuesta de orden (Entrada, Stop Loss, TP1 y TP2) basada en el motor
 * de Wyckoff Studio (`autoAnalyzeWyckoff`), tanto en modo automático como forzado a Compra o Venta,
 * dejando siempre los valores listos para ajustar manualmente en el gráfico o en el Ticket.
 */
export function buildWyckoffOrderProposal(
  candles: WyckoffCandle[],
  requestedSide: 'AUTO' | OrderSide,
  decimals = 2,
  livePrice?: number
): WyckoffOrderProposal {
  const lastClose =
    livePrice && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : candles.length > 0
      ? candles[candles.length - 1].close
      : 100;

  if (candles.length >= 30) {
    // 1. Si el usuario pide AUTO, evaluamos primero el Auto-Análisis puro
    const autoRes = autoAnalyzeWyckoff(candles, {
      htfLabel: '1D',
      userPosition: 'NONE',
      weisSensitivity: 1.6,
      decimals,
    });

    if (
      requestedSide === 'AUTO' &&
      autoRes.ok &&
      autoRes.tradePlan &&
      autoRes.tradePlan.entry > 0 &&
      autoRes.tradePlan.sl > 0 &&
      autoRes.tradePlan.tp1 > 0
    ) {
      const plan = autoRes.tradePlan;
      return {
        side: plan.dir === 'CORTO' ? 'SELL' : 'BUY',
        entry: roundPx(plan.entry, decimals),
        sl: roundPx(plan.sl, decimals),
        tp1: roundPx(plan.tp1, decimals),
        tp2: roundPx(plan.tp2 > 0 ? plan.tp2 : plan.tp1, decimals),
        badge: autoRes.verdict.badge,
        setup: plan.setup,
        summary: autoRes.verdict.headline,
      };
    }

    // 2. Si el usuario eligió explícitamente COMPRA o VENTA (o AUTO estaba en ESPERAR),
    // invocamos el Copiloto Wyckoff en modo guiado con el sesgo seleccionado para obtener SL/TP estructurales
    const desiredSide: OrderSide =
      requestedSide === 'AUTO'
        ? autoRes.context?.bias === 'vendedor'
          ? 'SELL'
          : 'BUY'
        : requestedSide;

    const guidedRes = autoAnalyzeWyckoff(candles, {
      htfLabel: '1D',
      userPosition: 'NONE',
      weisSensitivity: 1.6,
      decimals,
      manualContext: {
        htf: '1D',
        bias: desiredSide === 'BUY' ? 'comprador' : 'vendedor',
        structure: desiredSide === 'BUY' ? 'acumulacion' : 'distribucion',
        phase: 'D',
      },
    });

    if (
      guidedRes.ok &&
      guidedRes.tradePlan &&
      guidedRes.tradePlan.entry > 0 &&
      guidedRes.tradePlan.sl > 0 &&
      guidedRes.tradePlan.tp1 > 0
    ) {
      const plan = guidedRes.tradePlan;
      const sideMatches =
        (desiredSide === 'BUY' && plan.dir === 'LARGO') ||
        (desiredSide === 'SELL' && plan.dir === 'CORTO');
      if (sideMatches) {
        return {
          side: desiredSide,
          entry: roundPx(plan.entry, decimals),
          sl: roundPx(plan.sl, decimals),
          tp1: roundPx(plan.tp1, decimals),
          tp2: roundPx(plan.tp2 > 0 ? plan.tp2 : plan.tp1, decimals),
          badge: guidedRes.verdict.badge,
          setup: plan.setup,
          summary: guidedRes.verdict.headline,
        };
      }
    }

    // 3. Fallback estructural usando el rango detectado por Wyckoff + ATR de las últimas 14 velas
    const recent = candles.slice(-20);
    const rangeHigh = Math.max(...recent.map((c) => c.high));
    const rangeLow = Math.min(...recent.map((c) => c.low));
    const atr =
      recent.reduce((sum, c) => sum + (c.high - c.low), 0) / Math.max(1, recent.length);
    const minRisk = Math.max(atr * 1.2, lastClose * 0.015);

    if (desiredSide === 'BUY') {
      const sl = Math.min(lastClose - minRisk, rangeLow - atr * 0.35);
      const risk = Math.max(lastClose - sl, minRisk);
      return {
        side: 'BUY',
        entry: roundPx(lastClose, decimals),
        sl: roundPx(sl, decimals),
        tp1: roundPx(Math.max(rangeHigh, lastClose + risk * 1.8), decimals),
        tp2: roundPx(lastClose + risk * 3.0, decimals),
        badge: autoRes.verdict?.badge || 'WYCKOFF LARGO',
        setup: 'Propuesta Wyckoff (Soporte Ice + R:R 1:1.8 / 1:3)',
        summary:
          'Niveles calculados sobre soporte estructural reciente y ATR Wyckoff; ajústalos libremente arrastrando las líneas.',
      };
    }

    const sl = Math.max(lastClose + minRisk, rangeHigh + atr * 0.35);
    const risk = Math.max(sl - lastClose, minRisk);
    return {
      side: 'SELL',
      entry: roundPx(lastClose, decimals),
      sl: roundPx(sl, decimals),
      tp1: roundPx(Math.min(rangeLow, lastClose - risk * 1.8), decimals),
      tp2: roundPx(Math.max(0.0001, lastClose - risk * 3.0), decimals),
      badge: autoRes.verdict?.badge || 'WYCKOFF CORTO',
      setup: 'Propuesta Wyckoff (Resistencia Creek + R:R 1:1.8 / 1:3)',
      summary:
        'Niveles calculados sobre resistencia estructural reciente y ATR Wyckoff; ajústalos libremente arrastrando las líneas.',
    };
  }

  // Fallback si hay menos de 30 velas
  const side: OrderSide = requestedSide === 'SELL' ? 'SELL' : 'BUY';
  const risk = lastClose * 0.03;
  return {
    side,
    entry: roundPx(lastClose, decimals),
    sl: roundPx(side === 'BUY' ? lastClose - risk : lastClose + risk, decimals),
    tp1: roundPx(side === 'BUY' ? lastClose + risk * 2 : lastClose - risk * 2, decimals),
    tp2: roundPx(side === 'BUY' ? lastClose + risk * 3.2 : lastClose - risk * 3.2, decimals),
    badge: side === 'BUY' ? 'WYCKOFF COMPRA' : 'WYCKOFF VENTA',
    setup: 'Niveles base Wyckoff (editable)',
    summary: 'Ajusta libremente Entrada, SL y TP en el gráfico o el panel.',
  };
}
