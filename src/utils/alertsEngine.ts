import type { AlertConditionType, PriceAlert } from '../types/market';

export interface AssetEvaluationContext {
  ticker: string;
  isin: string;
  name: string;
  price: number;
  changePercent: number;
  rsi14: number | null;
  sma20: number | null;
  sma50: number | null;
  prevSma20: number | null;
  prevSma50: number | null;
  peRatio: number | null;
}

export const ALERT_CONDITION_LABELS: Record<AlertConditionType, string> = {
  price_above: 'Precio supera',
  price_below: 'Precio cae por debajo de',
  change_pct_above: 'Variación diaria supera (%)',
  change_pct_below: 'Variación diaria cae por debajo (%)',
  rsi_above: 'RSI (14) supera (Sobrecompra)',
  rsi_below: 'RSI (14) cae por debajo de (Sobreventa)',
  sma_cross_bullish: 'Cruce dorado (SMA 20 supera SMA 50)',
  sma_cross_bearish: 'Cruce bajista (SMA 20 cae bajo SMA 50)',
  pe_below: 'Ratio PER cae por debajo de',
};

export function conditionRequiresThreshold(condition: AlertConditionType): boolean {
  return condition !== 'sma_cross_bullish' && condition !== 'sma_cross_bearish';
}

export function validateAlertInput(input: {
  ticker: string;
  condition: AlertConditionType;
  threshold: number;
}): { valid: boolean; error?: string } {
  if (!input.ticker.trim()) {
    return { valid: false, error: 'Selecciona un activo válido para la alerta.' };
  }
  if (conditionRequiresThreshold(input.condition)) {
    if (!Number.isFinite(input.threshold)) {
      return { valid: false, error: 'Introduce un valor umbral numérico válido.' };
    }
    if (
      (input.condition === 'price_above' ||
        input.condition === 'price_below' ||
        input.condition === 'pe_below') &&
      input.threshold <= 0
    ) {
      return { valid: false, error: 'El umbral debe ser mayor que cero.' };
    }
    if (
      (input.condition === 'rsi_above' || input.condition === 'rsi_below') &&
      (input.threshold < 0 || input.threshold > 100)
    ) {
      return { valid: false, error: 'El umbral de RSI debe estar entre 0 y 100.' };
    }
  }
  return { valid: true };
}

export function evaluateAlert(
  alert: PriceAlert,
  ctx: AssetEvaluationContext
): { triggered: boolean; currentValue: number | null; message: string } {
  switch (alert.condition) {
    case 'price_above': {
      const triggered = ctx.price >= alert.threshold;
      return {
        triggered,
        currentValue: ctx.price,
        message: `${ctx.ticker} alcanzó ${ctx.price.toFixed(2)} (umbral ≥ ${alert.threshold.toFixed(2)})`,
      };
    }
    case 'price_below': {
      const triggered = ctx.price <= alert.threshold;
      return {
        triggered,
        currentValue: ctx.price,
        message: `${ctx.ticker} cayó a ${ctx.price.toFixed(2)} (umbral ≤ ${alert.threshold.toFixed(2)})`,
      };
    }
    case 'change_pct_above': {
      const triggered = ctx.changePercent >= alert.threshold;
      return {
        triggered,
        currentValue: ctx.changePercent,
        message: `${ctx.ticker} sube un ${ctx.changePercent.toFixed(2)}% (umbral ≥ ${alert.threshold.toFixed(2)}%)`,
      };
    }
    case 'change_pct_below': {
      const triggered = ctx.changePercent <= alert.threshold;
      return {
        triggered,
        currentValue: ctx.changePercent,
        message: `${ctx.ticker} cae un ${ctx.changePercent.toFixed(2)}% (umbral ≤ ${alert.threshold.toFixed(2)}%)`,
      };
    }
    case 'rsi_above': {
      if (ctx.rsi14 === null) {
        return { triggered: false, currentValue: null, message: '' };
      }
      const triggered = ctx.rsi14 >= alert.threshold;
      return {
        triggered,
        currentValue: ctx.rsi14,
        message: `RSI(14) de ${ctx.ticker} en ${ctx.rsi14.toFixed(1)} (umbral ≥ ${alert.threshold})`,
      };
    }
    case 'rsi_below': {
      if (ctx.rsi14 === null) {
        return { triggered: false, currentValue: null, message: '' };
      }
      const triggered = ctx.rsi14 <= alert.threshold;
      return {
        triggered,
        currentValue: ctx.rsi14,
        message: `RSI(14) de ${ctx.ticker} en ${ctx.rsi14.toFixed(1)} (umbral ≤ ${alert.threshold})`,
      };
    }
    case 'sma_cross_bullish': {
      if (
        ctx.sma20 === null ||
        ctx.sma50 === null ||
        ctx.prevSma20 === null ||
        ctx.prevSma50 === null
      ) {
        return { triggered: false, currentValue: ctx.sma20, message: '' };
      }
      const crossed = ctx.prevSma20 <= ctx.prevSma50 && ctx.sma20 > ctx.sma50;
      return {
        triggered: crossed,
        currentValue: ctx.sma20,
        message: `Cruce alcista SMA20 (${ctx.sma20.toFixed(2)}) > SMA50 (${ctx.sma50.toFixed(2)}) en ${ctx.ticker}`,
      };
    }
    case 'sma_cross_bearish': {
      if (
        ctx.sma20 === null ||
        ctx.sma50 === null ||
        ctx.prevSma20 === null ||
        ctx.prevSma50 === null
      ) {
        return { triggered: false, currentValue: ctx.sma20, message: '' };
      }
      const crossed = ctx.prevSma20 >= ctx.prevSma50 && ctx.sma20 < ctx.sma50;
      return {
        triggered: crossed,
        currentValue: ctx.sma20,
        message: `Cruce bajista SMA20 (${ctx.sma20.toFixed(2)}) < SMA50 (${ctx.sma50.toFixed(2)}) en ${ctx.ticker}`,
      };
    }
    case 'pe_below': {
      if (ctx.peRatio === null) {
        return { triggered: false, currentValue: null, message: '' };
      }
      const triggered = ctx.peRatio <= alert.threshold;
      return {
        triggered,
        currentValue: ctx.peRatio,
        message: `PER de ${ctx.ticker} en ${ctx.peRatio.toFixed(1)}x (umbral ≤ ${alert.threshold.toFixed(1)}x)`,
      };
    }
  }
}

export function evaluateAllAlerts(
  alerts: PriceAlert[],
  contextsByTicker: Record<string, AssetEvaluationContext>,
  nowIso: string
): { updatedAlerts: PriceAlert[]; newlyTriggered: PriceAlert[] } {
  const newlyTriggered: PriceAlert[] = [];
  const updatedAlerts = alerts.map((alert) => {
    if (alert.status !== 'active') return alert;
    const ctx = contextsByTicker[alert.assetTicker];
    if (!ctx) return alert;

    const result = evaluateAlert(alert, ctx);
    if (!result.triggered) return alert;

    const updated: PriceAlert = {
      ...alert,
      status: alert.frequency === 'once' ? 'triggered' : 'active',
      triggeredAt: nowIso,
      triggeredValue: result.currentValue ?? undefined,
      triggeredMessage: result.message,
    };
    newlyTriggered.push(updated);
    return updated;
  });

  return { updatedAlerts, newlyTriggered };
}
