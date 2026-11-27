import type { AssetProfile, CandleInterval } from '../types/market';

export interface FundamentalRatioExplanation {
  id: string;
  title: string;
  summary: string;
  interpretation: string;
}

export const FUNDAMENTAL_GLOSSARY: Record<string, FundamentalRatioExplanation> = {
  marketCap: {
    id: 'marketCap',
    title: 'Capitalización Bursátil',
    summary:
      'Valor total de mercado de todas las acciones en circulación de la empresa (Precio × Acciones).',
    interpretation:
      'Mide el tamaño y liquidez de la compañía (Large Cap >10.000M, Mid Cap, Small Cap). Mayor tamaño suele implicar menor volatilidad.',
  },
  peRatio: {
    id: 'peRatio',
    title: 'PER (Price-to-Earnings TTM)',
    summary:
      'Relación entre el precio actual de la acción y el beneficio por acción de los últimos 12 meses.',
    interpretation:
      'Indica cuántos años de beneficios actuales se pagan por la acción. Un PER bajo sugiere valoración atractiva frente a pares; uno alto descuenta fuerte crecimiento.',
  },
  forwardPe: {
    id: 'forwardPe',
    title: 'PER Estimado (Forward P/E)',
    summary:
      'Ratio precio / beneficio esperado por el consenso de analistas para los próximos 12 meses.',
    interpretation:
      'Si el PER Forward es menor que el PER TTM, el mercado anticipa expansión de beneficios.',
  },
  pegRatio: {
    id: 'pegRatio',
    title: 'Ratio PEG (PER / Crecimiento)',
    summary:
      'Divide el PER entre la tasa de crecimiento anual esperada del beneficio por acción.',
    interpretation:
      'Un PEG cercano o inferior a 1,0x suele indicar precio razonable respecto al crecimiento proyectado; por encima de 2,0x sugiere exigencia.',
  },
  pbRatio: {
    id: 'pbRatio',
    title: 'Precio / Valor Contable (P/VC)',
    summary:
      'Compara la cotización de mercado con el patrimonio neto contable por acción (activos menos pasivos).',
    interpretation:
      'Muy útil en banca y sectores intensivos en capital. Valores <1,0x implican cotizar con descuento sobre valor en libros.',
  },
  evToEbitda: {
    id: 'evToEbitda',
    title: 'EV / EBITDA',
    summary:
      'Valor de Empresa (capitalización + deuda neta) dividido entre el resultado operativo antes de amortizaciones.',
    interpretation:
      'Permite comparar compañías con distinta estructura de deuda e impuestos. Valores más bajos indican menor coste operativo relativo.',
  },
  psRatio: {
    id: 'psRatio',
    title: 'Precio / Ventas (P/S)',
    summary:
      'Capitalización bursátil dividida entre los ingresos totales de los últimos 12 meses.',
    interpretation:
      'Útil en empresas cíclicas o en expansión sin beneficios estables. Debe contrastarse siempre con el margen neto.',
  },
  eps: {
    id: 'eps',
    title: 'BPA (Beneficio por Acción / EPS)',
    summary:
      'Beneficio neto atribuible dividido entre el número medio ponderado de acciones diluidas.',
    interpretation:
      'Mide la rentabilidad neta que corresponde a cada título. Su crecimiento sostenido suele impulsar la cotización a largo plazo.',
  },
  roe: {
    id: 'roe',
    title: 'ROE (Return on Equity)',
    summary:
      'Rentabilidad obtenida sobre los fondos propios de los accionistas (Beneficio Neto / Patrimonio Neto).',
    interpretation:
      'Mide la eficiencia para generar beneficios con el capital propio. Valores >15% suelen reflejar ventajas competitivas sólidas.',
  },
  roa: {
    id: 'roa',
    title: 'ROA (Return on Assets)',
    summary:
      'Rentabilidad generada sobre el total de activos del balance (Beneficio Neto / Activos Totales).',
    interpretation:
      'Evalúa la eficiencia operativa sin distorsión por apalancamiento. En banca >1% es saludable; en tecnología o consumo suele superar el 8–10%.',
  },
  operatingMargin: {
    id: 'operatingMargin',
    title: 'Margen Operativo (EBIT / Ingresos)',
    summary:
      'Porcentaje de las ventas que queda tras cubrir costes de producción y gastos operativos.',
    interpretation:
      'Refleja poder de fijación de precios y disciplina de costes en el negocio principal.',
  },
  netMargin: {
    id: 'netMargin',
    title: 'Margen Neto',
    summary:
      'Porcentaje de los ingresos que se convierte en beneficio final después de intereses e impuestos.',
    interpretation:
      'Un margen neto elevado y estable ofrece colchón frente a desaceleraciones económicas.',
  },
  revenueGrowthYoY: {
    id: 'revenueGrowthYoY',
    title: 'Crecimiento de Ingresos (YoY)',
    summary:
      'Variación interanual de la facturación respecto al mismo periodo del ejercicio anterior.',
    interpretation:
      'Muestra la tracción comercial y ganancia de cuota de mercado del negocio.',
  },
  epsGrowthYoY: {
    id: 'epsGrowthYoY',
    title: 'Crecimiento del BPA (YoY)',
    summary:
      'Variación interanual del beneficio por acción frente al mismo periodo del año previo.',
    interpretation:
      'Indica si el crecimiento de ingresos se traslada a rentabilidad real por acción (apalancamiento operativo o recompras).',
  },
  debtToEquity: {
    id: 'debtToEquity',
    title: 'Deuda / Patrimonio (D/E)',
    summary:
      'Cociente entre la deuda financiera total y los fondos propios de la compañía.',
    interpretation:
      'Mide el apalancamiento y riesgo financiero. Valores elevados aumentan la sensibilidad a subidas de tipos de interés.',
  },
  freeCashFlow: {
    id: 'freeCashFlow',
    title: 'Flujo de Caja Libre (FCF)',
    summary:
      'Efectivo generado por las operaciones tras descontar las inversiones de capital (CapEx).',
    interpretation:
      'Es la caja real disponible para pagar dividendos, recomprar acciones o reducir deuda.',
  },
  targetPrice: {
    id: 'targetPrice',
    title: 'Precio Objetivo de Consenso',
    summary:
      'Valoración media a 12 meses publicada por las casas de análisis que cubren el valor.',
    interpretation:
      'Permite estimar el potencial alcista o bajista implícito frente al precio actual de mercado.',
  },
  dividendYield: {
    id: 'dividendYield',
    title: 'Rentabilidad por Dividendo',
    summary:
      'Porcentaje anual que representa el dividendo por acción sobre la cotización actual.',
    interpretation:
      'Mide el retorno directo en efectivo para el accionista. Conviene validar su sostenibilidad mediante el Payout y el FCF.',
  },
  currentYield: {
    id: 'currentYield',
    title: 'Rendimiento Actual (Current Yield %)',
    summary:
      'Rentabilidad anualizada por cupón o distribución respecto al precio actual de mercado del bono (Cupón anual / Precio % s/ nominal × 100).',
    interpretation:
      'Refleja el flujo de ingresos inmediato que genera el bono al precio de compra actual; debe analizarse junto a la TIR (YTM) y el plazo hasta vencimiento.',
  },
  payoutRatio: {
    id: 'payoutRatio',
    title: 'Ratio de Payout',
    summary:
      'Proporción del beneficio neto que la empresa destina al pago de dividendos.',
    interpretation:
      'Un payout entre 30% y 65% suele ser sostenible; por encima del 85% puede limitar la reinversión o anticipar recortes.',
  },
  recommendationMean: {
    id: 'recommendationMean',
    title: 'Índice de Consenso (1 a 5)',
    summary:
      'Media numérica de recomendaciones institucionales: 1,0 equivale a Compra Fuerte y 5,0 a Venta Fuerte.',
    interpretation:
      '≤2,4 indica sesgo comprador; 2,5–3,3 neutralidad/mantener; ≥3,4 presión vendedora o infraponderar.',
  },
  intrinsicValue: {
    id: 'intrinsicValue',
    title: 'Valor Intrínseco Estimado',
    summary:
      'Estimación del valor fundamental justo por acción combinando el Número de Graham, múltiplo por crecimiento del BPA y Flujo de Caja Libre por acción.',
    interpretation:
      'Un precio de mercado por debajo del Valor Intrínseco ofrece margen de seguridad (Infravalorada); por encima sugiere prima exigente.',
  },
};

export interface AssetSourceSummary {
  quoteShort: string;
  quoteDetail: string;
  consensusShort: string;
  consensusDetail: string;
  fundamentalsShort: string;
  fundamentalsDetail: string;
  quarterlyShort: string;
  historyChartShort: string;
  intradayChartShort: (hasRealIntraday: boolean) => string;
  mainChartSource: (candleInterval: CandleInterval) => {
    label: string;
    detail: string;
  };
}

export function getMainChartSourceInfo(
  candleInterval: CandleInterval,
  dataSource?: 'live' | 'catalog' | 'custom'
): {
  label: string;
  detail: string;
} {
  const isLive = dataSource === 'live';
  const isSecond = ['1s', '5s', '15s', '30s'].includes(candleInterval);
  if (isSecond) {
    return {
      label: isLive
        ? 'Stream local sobre cotización Yahoo Finance'
        : 'Stream local sobre precio de referencia',
      detail:
        'Velas en segundos generadas localmente en tiempo real ancladas a la última cotización recibida; indicadores técnicos (SMA, EMA, Bollinger, RSI, Estocástico, MACD y S/R) calculados en el navegador.',
    };
  }
  const isAggregated = ['10m', '2h', '4h', '1y'].includes(candleInterval);
  if (isLive) {
    return {
      label: isAggregated
        ? 'Yahoo Finance (/v8/chart) + agregación en servidor'
        : 'Yahoo Finance (/v8/finance/chart)',
      detail:
        'Velas OHLCV servidas desde Yahoo Finance (/v8/finance/chart); equivalencias mediante catálogo + /v1/finance/search e indicadores técnicos calculados localmente.',
    };
  }
  return {
    label: 'Catálogo histórico Meridian',
    detail:
      'Serie OHLCV de referencia del catálogo local Meridian; indicadores técnicos y soportes/resistencias calculados en el navegador.',
  };
}

export function getAssetSourceSummary(asset: AssetProfile): AssetSourceSummary {
  const isLive = asset.dataSource === 'live';
  const f = asset.fundamentals;
  const bd = f.consensusBreakdown;
  const hasAnalystBreakdown = Boolean(
    bd && bd.strongBuy + bd.buy + bd.hold + bd.sell + bd.strongSell > 0
  );
  const hasYahooDividendOrTarget = f.dividendYield !== null || f.targetPrice !== null;

  const upperTicker = asset.ticker.toUpperCase();
  const isOnvistaBond = /^[A-Z]{2}[A-Z0-9]{9}\d$/.test(upperTicker);
  const isTvcBond = upperTicker.startsWith('TVC:');

  const quoteShort = isLive
    ? isOnvistaBond
      ? 'Onvista / Gettex (en vivo)'
      : isTvcBond
      ? 'Mercado Soberano · Onvista (en vivo)'
      : 'Yahoo Finance (en vivo)'
    : asset.dataSource === 'custom'
    ? 'Entrada manual / Referencia'
    : 'Catálogo Meridian';

  const quoteDetail = isLive
    ? isOnvistaBond
      ? 'Cotización (% sobre nominal), cupón, rendimiento actual e histórico diario EOD en tiempo real procedentes de Onvista / Gettex.'
      : isTvcBond
      ? 'Cotización soberana en vivo (% sobre nominal) y rendimiento actual con serie histórica de referencia re-anclada en Onvista.'
      : 'Cotización, rango diario y volumen obtenidos en tiempo real mediante Yahoo Finance (/v8/finance/chart).'
    : 'Cotización base de referencia cargada desde el catálogo local Meridian.';

  const consensusShort = isLive
    ? hasAnalystBreakdown
      ? 'Yahoo Finance · quoteSummary'
      : hasYahooDividendOrTarget
      ? isOnvistaBond || isTvcBond
        ? 'Datos de emisión en vivo + modelo interno'
        : 'Yahoo Finance + modelo interno'
      : 'Cálculo interno Meridian'
    : 'Catálogo Meridian + modelo interno';

  const consensusDetail = isLive
    ? hasAnalystBreakdown
      ? 'Consenso, rango objetivo y dividendos de Yahoo Finance (módulos recommendationTrend, financialData y summaryDetail).'
      : isOnvistaBond || isTvcBond
      ? 'Rendimiento actual, TIR y cupón obtenidos del mercado de renta fija en vivo.'
      : 'Dividendos y precio objetivo de Yahoo Finance (summaryDetail/financialData); calificación derivada por modelo interno de valoración.'
    : 'Datos de referencia del catálogo Meridian con calificación derivada según múltiplos y potencial objetivo.';

  const fundamentalsShort = isLive
    ? isOnvistaBond
      ? 'Onvista · Renta fija'
      : isTvcBond
      ? 'Mercado Soberano · Renta fija'
      : 'Yahoo Finance · quoteSummary'
    : 'Catálogo de referencia Meridian';

  const fundamentalsDetail = isLive
    ? isOnvistaBond || isTvcBond
      ? 'Cotización % sobre nominal, rendimiento actual, TIR y vencimiento obtenidos en vivo para el bono.'
      : 'Múltiplos, rentabilidad y solvencia procedentes de Yahoo Finance (financialData, defaultKeyStatistics y summaryDetail).'
    : 'Ratios fundamentales de referencia almacenados en el catálogo local Meridian.';

  const quarterlyShort = isLive
    ? isOnvistaBond || isTvcBond
      ? 'Renta fija (sin informes trimestrales)'
      : 'Yahoo Finance · incomeStatementHistoryQuarterly'
    : 'Catálogo de referencia Meridian';

  const historyChartShort = isLive
    ? isOnvistaBond
      ? 'Fuente: Onvista / Gettex · Serie diaria (SMA y pivotes locales)'
      : isTvcBond
      ? 'Fuente: Mercado Soberano · Onvista (SMA y pivotes locales)'
      : 'Fuente: Yahoo Finance · Serie diaria (SMA y pivotes locales)'
    : 'Fuente: Catálogo Meridian · Serie diaria (SMA y pivotes locales)';

  const intradayChartShort = (hasRealIntraday: boolean) =>
    hasRealIntraday
      ? isOnvistaBond || isTvcBond
        ? 'Fuente: Onvista · Serie intradía derivada de OHLC diario'
        : 'Fuente: Yahoo Finance · Intradía en vivo'
      : 'Fuente: Flujo local sobre último cierre';

  const mainChartSource = (candleInterval: CandleInterval) =>
    getMainChartSourceInfo(candleInterval, asset.dataSource);

  return {
    quoteShort,
    quoteDetail,
    consensusShort,
    consensusDetail,
    fundamentalsShort,
    fundamentalsDetail,
    quarterlyShort,
    historyChartShort,
    intradayChartShort,
    mainChartSource,
  };
}
