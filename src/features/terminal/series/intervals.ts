import type { CandleInterval, ChartPeriod, OHLCVBar } from '../../../types/market';

export interface ChartPeriodOption {
  value: ChartPeriod;
  label: string;
  group: 'Corto plazo' | 'Medio plazo' | 'Largo plazo';
  description: string;
}

export const CHART_PERIOD_OPTIONS: ChartPeriodOption[] = [
  { value: '1H', label: '1 Hora (1H)', group: 'Corto plazo', description: 'Última hora de negociación' },
  { value: '4H', label: '4 Horas (4H)', group: 'Corto plazo', description: 'Últimas 4 horas de negociación' },
  { value: '1D', label: '1 Día (1D)', group: 'Corto plazo', description: 'Sesión diaria actual' },
  { value: '2D', label: '2 Días (2D)', group: 'Corto plazo', description: 'Últimas 2 sesiones' },
  { value: '5D', label: '5 Días (5D)', group: 'Corto plazo', description: 'Última semana bursátil' },
  { value: '2S', label: '2 Semanas (2S)', group: 'Corto plazo', description: 'Últimas 2 semanas' },
  { value: '1M', label: '1 Mes (1M)', group: 'Medio plazo', description: 'Último mes' },
  { value: '3M', label: '3 Meses (3M)', group: 'Medio plazo', description: 'Último trimestre' },
  { value: '6M', label: '6 Meses (6M)', group: 'Medio plazo', description: 'Último semestre' },
  { value: 'YTD', label: 'Año actual (YTD)', group: 'Medio plazo', description: 'Desde el 1 de enero' },
  { value: '1A', label: '1 Año (1A)', group: 'Medio plazo', description: 'Últimos 12 meses' },
  { value: '2A', label: '2 Años (2A)', group: 'Largo plazo', description: 'Últimos 2 años' },
  { value: '3A', label: '3 Años (3A)', group: 'Largo plazo', description: 'Últimos 3 años' },
  { value: '5A', label: '5 Años (5A)', group: 'Largo plazo', description: 'Últimos 5 años' },
  { value: '10A', label: '10 Años (10A)', group: 'Largo plazo', description: 'Última década' },
  { value: 'Todo', label: 'Máximo histórico (Todo)', group: 'Largo plazo', description: 'Toda la serie disponible' },
];

export interface CandleIntervalOption {
  value: CandleInterval;
  label: string;
  fullLabel: string;
  group: 'Segundos (en vivo)' | 'Intradía' | 'Diario y superior';
  description: string;
}

export const CANDLE_INTERVAL_OPTIONS: CandleIntervalOption[] = [
  { value: '1s', label: '1s', fullLabel: '1 segundo (en vivo)', group: 'Segundos (en vivo)', description: 'Velas en vivo de 1 segundo' },
  { value: '5s', label: '5s', fullLabel: '5 segundos (en vivo)', group: 'Segundos (en vivo)', description: 'Velas en vivo de 5 segundos' },
  { value: '15s', label: '15s', fullLabel: '15 segundos (en vivo)', group: 'Segundos (en vivo)', description: 'Velas en vivo de 15 segundos' },
  { value: '30s', label: '30s', fullLabel: '30 segundos (en vivo)', group: 'Segundos (en vivo)', description: 'Velas en vivo de 30 segundos' },
  { value: '1m', label: '1m', fullLabel: '1 minuto', group: 'Intradía', description: 'Velas de 1 minuto' },
  { value: '2m', label: '2m', fullLabel: '2 minutos', group: 'Intradía', description: 'Velas de 2 minutos' },
  { value: '5m', label: '5m', fullLabel: '5 minutos', group: 'Intradía', description: 'Velas de 5 minutos' },
  { value: '10m', label: '10m', fullLabel: '10 minutos', group: 'Intradía', description: 'Velas de 10 minutos' },
  { value: '15m', label: '15m', fullLabel: '15 minutos', group: 'Intradía', description: 'Velas de 15 minutos' },
  { value: '30m', label: '30m', fullLabel: '30 minutos', group: 'Intradía', description: 'Velas de 30 minutos' },
  { value: '1h', label: '1h', fullLabel: '1 hora', group: 'Intradía', description: 'Velas de 1 hora' },
  { value: '2h', label: '2h', fullLabel: '2 horas', group: 'Intradía', description: 'Velas de 2 horas' },
  { value: '4h', label: '4h', fullLabel: '4 horas', group: 'Intradía', description: 'Velas de 4 horas' },
  { value: '1d', label: '1D', fullLabel: '1 día (diaria)', group: 'Diario y superior', description: 'Velas diarias' },
  { value: '1wk', label: '1Sem', fullLabel: '1 semana (semanal)', group: 'Diario y superior', description: 'Velas semanales' },
  { value: '1mo', label: '1Mes', fullLabel: '1 mes (mensual)', group: 'Diario y superior', description: 'Velas mensuales' },
  { value: '3mo', label: '3Mes', fullLabel: '1 trimestre (3 meses)', group: 'Diario y superior', description: 'Velas trimestrales' },
  { value: '1y', label: '1Año', fullLabel: '1 año (anual)', group: 'Diario y superior', description: 'Velas anuales' },
];

export const DEFAULT_RECENT_PERIODS: ChartPeriod[] = ['1D', '1M', '3M', '6M', '1A'];
export const DEFAULT_RECENT_INTERVALS: CandleInterval[] = ['1s', '5m', '1h', '1d', '1wk'];

export function isSecondLevelInterval(interval: CandleInterval): boolean {
  return interval === '1s' || interval === '5s' || interval === '15s' || interval === '30s';
}

export function isSubDailyInterval(interval: CandleInterval): boolean {
  return (
    isSecondLevelInterval(interval) ||
    ['1m', '2m', '5m', '10m', '15m', '30m', '1h', '2h', '4h'].includes(interval)
  );
}

const VALID_PERIODS_BY_INTERVAL: Record<CandleInterval, ChartPeriod[]> = {
  '1s': ['1H', '4H', '1D'],
  '5s': ['1H', '4H', '1D'],
  '15s': ['1H', '4H', '1D'],
  '30s': ['1H', '4H', '1D'],
  '1m': ['1H', '4H', '1D', '2D', '5D'],
  '2m': ['1H', '4H', '1D', '2D', '5D'],
  '5m': ['1H', '4H', '1D', '2D', '5D', '2S', '1M'],
  '10m': ['1H', '4H', '1D', '2D', '5D', '2S', '1M'],
  '15m': ['1H', '4H', '1D', '2D', '5D', '2S', '1M'],
  '30m': ['4H', '1D', '2D', '5D', '2S', '1M'],
  '1h': ['4H', '1D', '2D', '5D', '2S', '1M', '3M', '6M', 'YTD', '1A'],
  '2h': ['1D', '2D', '5D', '2S', '1M', '3M', '6M', 'YTD', '1A'],
  '4h': ['2D', '5D', '2S', '1M', '3M', '6M', 'YTD', '1A'],
  '1d': ['2S', '1M', '3M', '6M', 'YTD', '1A', '2A', '3A', '5A', '10A', 'Todo'],
  '1wk': ['3M', '6M', 'YTD', '1A', '2A', '3A', '5A', '10A', 'Todo'],
  '1mo': ['1A', '2A', '3A', '5A', '10A', 'Todo'],
  '3mo': ['3A', '5A', '10A', 'Todo'],
  '1y': ['5A', '10A', 'Todo'],
};

const DEFAULT_PERIOD_FOR_INTERVAL: Record<CandleInterval, ChartPeriod> = {
  '1s': '1H',
  '5s': '1H',
  '15s': '4H',
  '30s': '1D',
  '1m': '1D',
  '2m': '2D',
  '5m': '5D',
  '10m': '5D',
  '15m': '2S',
  '30m': '1M',
  '1h': '3M',
  '2h': '3M',
  '4h': '6M',
  '1d': '6M',
  '1wk': '3A',
  '1mo': '10A',
  '3mo': 'Todo',
  '1y': 'Todo',
};

const DEFAULT_INTERVAL_FOR_PERIOD: Record<ChartPeriod, CandleInterval> = {
  '1H': '1m',
  '4H': '5m',
  '1D': '1m',
  '2D': '5m',
  '5D': '5m',
  '2S': '15m',
  '1M': '1d',
  '3M': '1d',
  '6M': '1d',
  YTD: '1d',
  '1A': '1d',
  '2A': '1d',
  '3A': '1d',
  '5A': '1wk',
  '10A': '1wk',
  Todo: '1mo',
};

export function resolveCompatiblePeriodAndInterval(
  currentPeriod: ChartPeriod,
  currentInterval: CandleInterval,
  changed: { period?: ChartPeriod; interval?: CandleInterval }
): { period: ChartPeriod; interval: CandleInterval } {
  if (changed.interval) {
    const allowedPeriods = VALID_PERIODS_BY_INTERVAL[changed.interval];
    const period = allowedPeriods.includes(currentPeriod)
      ? currentPeriod
      : DEFAULT_PERIOD_FOR_INTERVAL[changed.interval];
    return { period, interval: changed.interval };
  }

  if (changed.period) {
    const allowedPeriods = VALID_PERIODS_BY_INTERVAL[currentInterval];
    if (allowedPeriods.includes(changed.period)) {
      return { period: changed.period, interval: currentInterval };
    }
    return {
      period: changed.period,
      interval: DEFAULT_INTERVAL_FOR_PERIOD[changed.period],
    };
  }

  return { period: currentPeriod, interval: currentInterval };
}

export function recordRecentSelection<T extends string>(
  displayed: T[],
  mruOrder: T[],
  selected: T,
  maxCount = 5
): { displayed: T[]; mruOrder: T[] } {
  const nextMru = [selected, ...mruOrder.filter((item) => item !== selected)];
  if (displayed.includes(selected)) {
    return {
      displayed: displayed.slice(0, maxCount),
      mruOrder: nextMru,
    };
  }
  const kept = displayed.slice(0, maxCount);
  if (kept.length < maxCount) {
    return {
      displayed: [selected, ...kept],
      mruOrder: nextMru,
    };
  }
  // Evict whichever displayed item was least recently used
  let evictIdx = kept.length - 1;
  let worstRank = -1;
  kept.forEach((item, idx) => {
    const rank = mruOrder.indexOf(item);
    const effectiveRank = rank === -1 ? Number.MAX_SAFE_INTEGER : rank;
    if (effectiveRank > worstRank) {
      worstRank = effectiveRank;
      evictIdx = idx;
    }
  });
  const nextDisplayed = kept.filter((_, idx) => idx !== evictIdx);
  return {
    displayed: [selected, ...nextDisplayed],
    mruOrder: nextMru,
  };
}

export function mapPeriodAndIntervalToYahoo(
  period: ChartPeriod,
  interval: CandleInterval
): { range: string; yahooInterval: string } {
  const rangeMap: Record<ChartPeriod, string> = {
    '1H': '1d',
    '4H': '1d',
    '1D': '1d',
    '2D': '5d',
    '5D': '5d',
    '2S': '1mo',
    '1M': '1mo',
    '3M': '3mo',
    '6M': '6mo',
    YTD: 'ytd',
    '1A': '1y',
    '2A': '2y',
    '3A': '5y',
    '5A': '5y',
    '10A': '10y',
    Todo: 'max',
  };
  let yahooInterval: string = interval;
  if (isSecondLevelInterval(interval)) yahooInterval = '1m';
  else if (interval === '10m') yahooInterval = '5m';
  else if (interval === '2h' || interval === '4h') yahooInterval = '1h';
  else if (interval === '1y') yahooInterval = '1mo';

  let range = rangeMap[period] || '6mo';
  if ((yahooInterval === '1m' || yahooInterval === '2m') && !['1d', '5d'].includes(range)) {
    range = '5d';
  }
  if (
    ['5m', '15m', '30m'].includes(yahooInterval) &&
    !['1d', '5d', '1mo'].includes(range)
  ) {
    range = '1mo';
  }
  if (yahooInterval === '1h' && ['2y', '5y', '10y', 'max'].includes(range)) {
    range = '1y';
  }
  return { range, yahooInterval };
}

export const DAILY_BAR_COUNT_BY_PERIOD: Record<ChartPeriod, number> = {
  '1H': 100000,
  '4H': 100000,
  '1D': 100000,
  '2D': 2,
  '5D': 5,
  '2S': 10,
  '1M': 22,
  '3M': 65,
  '6M': 130,
  YTD: 220,
  '1A': 252,
  '2A': 504,
  '3A': 756,
  '5A': 1260,
  '10A': 2520,
  Todo: 100000,
};

export function filterBarsForChartPeriod(
  bars: OHLCVBar[],
  period: ChartPeriod,
  interval: CandleInterval
): OHLCVBar[] {
  if (!bars || bars.length === 0) return [];
  if (isSecondLevelInterval(interval)) {
    return bars;
  }

  const lastBar = bars[bars.length - 1];
  if (period === '1H' || period === '4H') {
    const hours = period === '1H' ? 1 : 4;
    if (lastBar.time.length >= 16) {
      const lastDate = new Date(lastBar.time.replace(' ', 'T') + ':00Z');
      if (Number.isFinite(lastDate.getTime())) {
        const cutoffMs = lastDate.getTime() - hours * 3600_000;
        const sliced = bars.filter((b) => {
          const t = new Date((b.time.length === 16 ? b.time + ':00Z' : b.time.replace(' ', 'T') + 'Z')).getTime();
          return Number.isFinite(t) && t >= cutoffMs;
        });
        if (sliced.length >= 3) return sliced;
      }
    }
    return bars.slice(-Math.min(bars.length, period === '1H' ? 60 : 240));
  }

  if (period === '1D' && lastBar.time.length >= 10) {
    const lastDay = lastBar.time.slice(0, 10);
    const sameDay = bars.filter((b) => b.time.slice(0, 10) === lastDay);
    if (sameDay.length >= 3) return sameDay;
    return bars;
  }

  if (period === '2D') {
    const distinctDays = Array.from(new Set(bars.map((b) => b.time.slice(0, 10)))).slice(-2);
    const set = new Set(distinctDays);
    const filtered = bars.filter((b) => set.has(b.time.slice(0, 10)));
    return filtered.length > 0 ? filtered : bars;
  }

  if (period === '2S') {
    const lastDay = new Date(`${lastBar.time.slice(0, 10)}T12:00:00Z`);
    if (Number.isFinite(lastDay.getTime())) {
      const cutoff = new Date(lastDay.getTime() - 14 * 86400_000).toISOString().slice(0, 10);
      const filtered = bars.filter((b) => b.time.slice(0, 10) >= cutoff);
      if (filtered.length >= 3) return filtered;
    }
  }

  if (period === 'YTD') {
    const yearPrefix = `${lastBar.time.slice(0, 4)}-01-01`;
    const filtered = bars.filter((b) => b.time.slice(0, 10) >= yearPrefix);
    if (filtered.length >= 2) return filtered;
  }

  if (period === '3A') {
    const lastDay = new Date(`${lastBar.time.slice(0, 10)}T12:00:00Z`);
    if (Number.isFinite(lastDay.getTime())) {
      const cutoff = new Date(lastDay.getTime() - 3 * 365 * 86400_000).toISOString().slice(0, 10);
      const filtered = bars.filter((b) => b.time.slice(0, 10) >= cutoff);
      if (filtered.length >= 2) return filtered;
    }
  }

  return bars;
}

export function getInitialVisibleBarCount(
  period: ChartPeriod,
  interval: CandleInterval,
  seriesLength: number,
  isExactRangeSeries: boolean
): number {
  if (seriesLength <= 0) return 0;
  if (isSecondLevelInterval(interval) || isExactRangeSeries) {
    return seriesLength;
  }
  if (interval === '1d') {
    return Math.min(seriesLength, DAILY_BAR_COUNT_BY_PERIOD[period] ?? seriesLength);
  }
  if (interval === '1wk') {
    const weeksMap: Partial<Record<ChartPeriod, number>> = {
      '3M': 13,
      '6M': 26,
      YTD: 48,
      '1A': 52,
      '2A': 104,
      '3A': 156,
      '5A': 260,
      '10A': 520,
    };
    return Math.min(seriesLength, weeksMap[period] ?? seriesLength);
  }
  if (interval === '1mo' || interval === '3mo' || interval === '1y') {
    const monthsMap: Partial<Record<ChartPeriod, number>> = {
      '1A': 12,
      '2A': 24,
      '3A': 36,
      '5A': 60,
      '10A': 120,
    };
    return Math.min(seriesLength, monthsMap[period] ?? seriesLength);
  }
  return seriesLength;
}

