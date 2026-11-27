import type { WyckoffCandle, WyckoffPreset, WyckoffPresetSummary } from './types';

interface Waypoint {
  start?: number;
  bars: number;
  target: number;
  vol_mult?: number;
  vol_trend?: 'down' | 'up' | 'flat' | 'spiky';
  climax?: 'start' | 'end' | 'none';
  noise?: number;
  force_sos?: boolean;
  force_sow?: boolean;
  force_test?: 'no_supply' | 'no_demand' | null;
  pin_bar?: 'bull' | 'bear' | null;
}

function createSeededRng(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    random: next,
    uniform: (min: number, max: number) => min + (max - min) * next(),
  };
}

function roundTo(val: number, decimals: number): number {
  const f = Math.pow(10, decimals);
  return Math.round(val * f) / f;
}

function generatePathCandles(
  waypoints: Waypoint[],
  startTs: number,
  stepSeconds: number,
  baseVol: number,
  volatility: number,
  seed: number,
  decimals = 2
): WyckoffCandle[] {
  const rng = createSeededRng(seed);
  const candles: WyckoffCandle[] = [];
  let curPrice = waypoints[0].start ?? 100;
  let ts = startTs;

  for (const wp of waypoints) {
    const bars = wp.bars;
    const target = wp.target;
    const volMult = wp.vol_mult ?? 1.0;
    const volTrend = wp.vol_trend ?? 'flat';
    const climax = wp.climax ?? 'none';
    const noise = wp.noise ?? 1.0;
    const forceSos = Boolean(wp.force_sos);
    const forceSow = Boolean(wp.force_sow);
    const forceTest = wp.force_test ?? null;
    const pinBar = wp.pin_bar ?? null;

    const startPrice = curPrice;
    for (let i = 0; i < bars; i++) {
      const frac = (i + 1) / bars;
      const idealClose = startPrice + (target - startPrice) * frac;
      const jitterScale = Math.sin(Math.PI * frac) * volatility * noise;
      let rawClose = idealClose + rng.uniform(-jitterScale, jitterScale);
      if (i === bars - 1) rawClose = target;

      let openP = curPrice;
      const closeP = rawClose;

      let vm = volMult;
      if (volTrend === 'down') {
        vm *= 1.25 - 0.65 * frac;
      } else if (volTrend === 'up') {
        vm *= 0.75 + 0.75 * frac;
      } else if (volTrend === 'spiky') {
        vm *= rng.random() < 0.35 ? rng.uniform(0.75, 1.95) : rng.uniform(0.75, 1.2);
      }

      if (climax === 'end' && i >= bars - 2) {
        vm *= i === bars - 1 ? 2.4 : 1.55;
      } else if (climax === 'start' && i <= 1) {
        vm *= i === 0 ? 2.1 : 1.45;
      }

      let vol = baseVol * vm * rng.uniform(0.82, 1.22);

      const body = Math.abs(closeP - openP);
      const minSpread = volatility * rng.uniform(0.28, 0.75) * noise;
      const upperWick = Math.max(minSpread * rng.uniform(0.2, 0.9), body * rng.uniform(0.08, 0.45));
      const lowerWick = Math.max(minSpread * rng.uniform(0.2, 0.9), body * rng.uniform(0.08, 0.45));

      let highP = Math.max(openP, closeP) + upperWick;
      let lowP = Math.min(openP, closeP) - lowerWick;

      if (i === bars - 1) {
        if (forceSos) {
          openP = Math.min(openP, closeP - volatility * 1.45);
          lowP = openP - volatility * 0.15;
          highP = closeP + volatility * 0.12;
          vol = baseVol * Math.max(volMult, 1.85) * rng.uniform(1.05, 1.3);
        } else if (forceSow) {
          openP = Math.max(openP, closeP + volatility * 1.45);
          highP = openP + volatility * 0.15;
          lowP = closeP - volatility * 0.12;
          vol = baseVol * Math.max(volMult, 1.85) * rng.uniform(1.05, 1.3);
        } else if (forceTest === 'no_supply') {
          openP = closeP + volatility * 0.22;
          highP = openP + volatility * 0.12;
          lowP = closeP - volatility * 0.15;
          const prevVols =
            candles.length >= 2 ? candles.slice(-2).map((c) => c.volume) : [baseVol];
          vol = Math.min(...prevVols) * rng.uniform(0.42, 0.65);
        } else if (forceTest === 'no_demand') {
          openP = closeP - volatility * 0.22;
          lowP = openP - volatility * 0.12;
          highP = closeP + volatility * 0.15;
          const prevVols =
            candles.length >= 2 ? candles.slice(-2).map((c) => c.volume) : [baseVol];
          vol = Math.min(...prevVols) * rng.uniform(0.42, 0.65);
        } else if (pinBar === 'bull') {
          lowP = closeP - volatility * 2.1;
          openP = closeP - volatility * 0.25;
          highP = closeP + volatility * 0.18;
          vol = baseVol * Math.max(volMult, 1.9);
        } else if (pinBar === 'bear') {
          highP = closeP + volatility * 2.1;
          openP = closeP + volatility * 0.25;
          lowP = closeP - volatility * 0.18;
          vol = baseVol * Math.max(volMult, 1.9);
        }
      }

      candles.push({
        time: ts,
        open: roundTo(openP, decimals),
        high: roundTo(highP, decimals),
        low: roundTo(lowP, decimals),
        close: roundTo(closeP, decimals),
        volume: roundTo(Math.max(1, vol), 2),
      });
      curPrice = closeP;
      ts += stepSeconds;
    }
  }

  return candles;
}

let cachedPresets: Record<string, WyckoffPreset> | null = null;

export function getWyckoffPresets(): Record<string, WyckoffPreset> {
  if (cachedPresets) return cachedPresets;

  const baseDate = Math.floor(Date.UTC(2024, 0, 1, 9, 0, 0) / 1000);

  const btcCandles = generatePathCandles(
    [
      { start: 9450, bars: 12, target: 8350, vol_mult: 1.15, vol_trend: 'up' },
      { bars: 4, target: 7850, vol_mult: 1.75, climax: 'end' },
      { bars: 4, target: 8220, vol_mult: 0.9 },
      { bars: 6, target: 6780, vol_mult: 2.3, climax: 'end' },
      { bars: 6, target: 7760, vol_mult: 1.45, vol_trend: 'down' },
      { bars: 6, target: 6980, vol_mult: 0.85, vol_trend: 'down', force_test: 'no_supply' },
      { bars: 7, target: 7690, vol_mult: 0.95 },
      { bars: 8, target: 7020, vol_mult: 0.8 },
      { bars: 7, target: 7650, vol_mult: 0.85 },
      { bars: 7, target: 6640, vol_mult: 1.25, climax: 'end' },
      { bars: 7, target: 7480, vol_mult: 0.9, vol_trend: 'down' },
      { bars: 8, target: 7140, vol_mult: 0.65, vol_trend: 'down' },
      { bars: 6, target: 7460, vol_mult: 0.68 },
      { bars: 5, target: 6880, vol_mult: 1.35, pin_bar: 'bull' },
      { bars: 4, target: 7250, vol_mult: 1.15 },
      { bars: 3, target: 7060, vol_mult: 0.55, force_test: 'no_supply' },
      { bars: 8, target: 8260, vol_mult: 1.85, vol_trend: 'up', force_sos: true },
      { bars: 6, target: 7820, vol_mult: 0.62, vol_trend: 'down', force_test: 'no_supply' },
      { bars: 8, target: 8890, vol_mult: 1.65, vol_trend: 'up', force_sos: true },
      { bars: 5, target: 8540, vol_mult: 0.68, vol_trend: 'down' },
      { bars: 8, target: 9520, vol_mult: 1.35 },
    ],
    baseDate,
    8 * 3600,
    48000,
    125,
    101,
    2
  );

  const itxCandles = generatePathCandles(
    [
      { start: 32.8, bars: 14, target: 35.6, vol_mult: 1.0, vol_trend: 'up' },
      { bars: 4, target: 36.25, vol_mult: 1.65, climax: 'end' },
      { bars: 3, target: 35.95, vol_mult: 0.9 },
      { bars: 5, target: 36.68, vol_mult: 2.35, climax: 'end' },
      { bars: 6, target: 35.62, vol_mult: 1.65, vol_trend: 'down' },
      { bars: 5, target: 36.52, vol_mult: 1.05, force_test: 'no_demand' },
      { bars: 7, target: 35.42, vol_mult: 1.45, vol_trend: 'spiky' },
      { bars: 7, target: 36.74, vol_mult: 1.55, vol_trend: 'spiky' },
      { bars: 7, target: 35.75, vol_mult: 1.25, vol_trend: 'spiky' },
      { bars: 6, target: 36.45, vol_mult: 1.2 },
      { bars: 5, target: 36.96, vol_mult: 1.35, pin_bar: 'bear' },
      { bars: 4, target: 36.12, vol_mult: 1.55 },
      { bars: 4, target: 36.6, vol_mult: 0.72, force_test: 'no_demand' },
      { bars: 8, target: 34.72, vol_mult: 2.05, vol_trend: 'up', force_sow: true },
      { bars: 5, target: 35.58, vol_mult: 0.65, vol_trend: 'down', force_test: 'no_demand' },
      { bars: 9, target: 33.95, vol_mult: 1.85, force_sow: true },
      { bars: 5, target: 34.35, vol_mult: 0.75 },
      { bars: 8, target: 33.25, vol_mult: 1.6 },
    ],
    baseDate,
    2 * 3600,
    950000,
    0.14,
    202,
    2
  );

  const esCandles = generatePathCandles(
    [
      { start: 2380, bars: 16, target: 2860, vol_mult: 1.05, vol_trend: 'down' },
      { bars: 4, target: 2895, vol_mult: 0.85 },
      { bars: 5, target: 2545, vol_mult: 1.55 },
      { bars: 5, target: 2805, vol_mult: 0.95 },
      { bars: 8, target: 2610, vol_mult: 0.85, vol_trend: 'down' },
      { bars: 8, target: 2948, vol_mult: 0.92, vol_trend: 'down' },
      { bars: 9, target: 2345, vol_mult: 2.1, climax: 'end', pin_bar: 'bull' },
      { bars: 9, target: 2935, vol_mult: 1.35, vol_trend: 'up' },
      { bars: 5, target: 2745, vol_mult: 0.72, force_test: 'no_supply' },
      { bars: 7, target: 3045, vol_mult: 1.55, force_sos: true },
      { bars: 5, target: 2865, vol_mult: 0.65, force_test: 'no_supply' },
      { bars: 12, target: 3340, vol_mult: 0.95, vol_trend: 'down' },
    ],
    baseDate,
    7 * 86400,
    8200000,
    32,
    303,
    2
  );

  const googCandles = generatePathCandles(
    [
      { start: 1120, bars: 10, target: 1255, vol_mult: 1.0 },
      { bars: 3, target: 1288, vol_mult: 2.05, climax: 'end' },
      { bars: 4, target: 1218, vol_mult: 1.45 },
      { bars: 4, target: 1272, vol_mult: 1.05 },
      { bars: 6, target: 1205, vol_mult: 1.35, vol_trend: 'spiky' },
      { bars: 5, target: 1262, vol_mult: 1.25, pin_bar: 'bear' },
      { bars: 7, target: 1142, vol_mult: 1.95, force_sow: true },
      { bars: 5, target: 1208, vol_mult: 0.78, force_test: 'no_demand' },
      { bars: 10, target: 1045, vol_mult: 1.45, vol_trend: 'up' },
      { bars: 4, target: 1015, vol_mult: 1.65 },
      { bars: 4, target: 995, vol_mult: 2.25, climax: 'end' },
      { bars: 5, target: 1102, vol_mult: 1.35, vol_trend: 'down' },
      { bars: 5, target: 1022, vol_mult: 0.85, force_test: 'no_supply' },
      { bars: 7, target: 1114, vol_mult: 0.92 },
      { bars: 7, target: 1004, vol_mult: 0.82 },
      { bars: 6, target: 1085, vol_mult: 0.72, vol_trend: 'down' },
      { bars: 5, target: 976, vol_mult: 1.45, pin_bar: 'bull' },
      { bars: 3, target: 1002, vol_mult: 0.55, force_test: 'no_supply' },
      { bars: 7, target: 1098, vol_mult: 1.35 },
      { bars: 4, target: 1058, vol_mult: 0.65 },
      { bars: 6, target: 1152, vol_mult: 1.85, force_sos: true },
      { bars: 5, target: 1106, vol_mult: 0.62, force_test: 'no_supply' },
      { bars: 10, target: 1255, vol_mult: 1.5 },
    ],
    baseDate,
    3 * 3600,
    125000,
    9.5,
    404,
    2
  );

  const eurCandles = generatePathCandles(
    [
      { start: 1.094, bars: 12, target: 1.0845, vol_mult: 1.15 },
      { bars: 4, target: 1.0808, vol_mult: 2.2, climax: 'end' },
      { bars: 5, target: 1.0852, vol_mult: 1.35 },
      { bars: 5, target: 1.0803, vol_mult: 0.92 },
      { bars: 7, target: 1.0842, vol_mult: 0.88 },
      { bars: 7, target: 1.0796, vol_mult: 0.82 },
      { bars: 6, target: 1.0832, vol_mult: 0.78 },
      { bars: 6, target: 1.0791, vol_mult: 1.35, pin_bar: 'bull' },
      { bars: 6, target: 1.0834, vol_mult: 1.38 },
      { bars: 5, target: 1.0814, vol_mult: 0.6, force_test: 'no_supply' },
      { bars: 7, target: 1.0878, vol_mult: 1.9, force_sos: true },
      { bars: 5, target: 1.0838, vol_mult: 0.62, force_test: 'no_supply' },
      { bars: 9, target: 1.0915, vol_mult: 1.45 },
    ],
    baseDate,
    30 * 60,
    42000,
    0.0007,
    505,
    5
  );

  const audCandles = generatePathCandles(
    [
      { start: 0.6745, bars: 12, target: 0.6695, vol_mult: 1.2 },
      { bars: 4, target: 0.6678, vol_mult: 2.15, climax: 'end' },
      { bars: 5, target: 0.6712, vol_mult: 1.35 },
      { bars: 5, target: 0.6684, vol_mult: 0.9 },
      { bars: 7, target: 0.6717, vol_mult: 0.85 },
      { bars: 7, target: 0.669, vol_mult: 0.76 },
      { bars: 6, target: 0.672, vol_mult: 0.72 },
      { bars: 5, target: 0.6686, vol_mult: 1.45, pin_bar: 'bull' },
      { bars: 4, target: 0.6704, vol_mult: 0.62, force_test: 'no_supply' },
      { bars: 7, target: 0.6742, vol_mult: 1.85, force_sos: true },
      { bars: 6, target: 0.6723, vol_mult: 0.68, force_test: 'no_supply' },
      { bars: 6, target: 0.6754, vol_mult: 1.45 },
      { bars: 4, target: 0.6736, vol_mult: 1.35, pin_bar: 'bull' },
      { bars: 7, target: 0.6776, vol_mult: 1.55, force_sos: true },
    ],
    baseDate,
    15 * 60,
    14000,
    0.00045,
    606,
    5
  );

  cachedPresets = {
    PRESET_BTC_ACC: {
      id: 'PRESET_BTC_ACC',
      symbol: 'BTCUSDT',
      name: 'Bitcoin ($BTCUSDT) — Acumulación + Shakeout menor',
      timeframe: '8h',
      category: 'Caso de Estudio (Libro Parte 9)',
      description:
        'Estructura clásica de acumulación con disminución de volumen, ST as SOW en Fase B, estructura menor sobre VPOC con Shakeout en Fase C, MSOS y BUEC.',
      decimals: 2,
      candles: btcCandles,
      suggested_annotations: {
        range: { startIdx: 20, endIdx: 92, top: 7760, bottom: 6780, type: 'accumulation' },
        phases: [
          { label: 'Fase A', idx: 20 },
          { label: 'Fase B', idx: 38 },
          { label: 'Fase C', idx: 84 },
          { label: 'Fase D', idx: 96 },
          { label: 'Fase E', idx: 110 },
        ],
        events: [
          { idx: 15, tag: 'PS', pos: 'low' },
          { idx: 25, tag: 'SC', pos: 'low' },
          { idx: 31, tag: 'AR', pos: 'high' },
          { idx: 37, tag: 'ST', pos: 'low' },
          { idx: 65, tag: 'ST as SOW', pos: 'low' },
          { idx: 90, tag: 'minor Spring', pos: 'low' },
          { idx: 97, tag: 'Test', pos: 'low' },
          { idx: 105, tag: 'SOS / JAC', pos: 'high' },
          { idx: 111, tag: 'BU / BUEC', pos: 'low' },
          { idx: 119, tag: 'SOS', pos: 'high' },
        ],
      },
    },
    PRESET_ITX_DIST: {
      id: 'PRESET_ITX_DIST',
      symbol: 'ITX.MC',
      name: 'Inditex ($ITX) — Distribución clásica con UTAD',
      timeframe: '2h',
      category: 'Caso de Estudio (Libro Parte 9)',
      description:
        'Distribución con PSY, BC climático, AR definiendo el ICE, picos de volumen en Fase B (mSOW y UT), sacudida UTAD en Fase C, MSOW y test de confirmación LPSY.',
      decimals: 2,
      candles: itxCandles,
      suggested_annotations: {
        range: { startIdx: 21, endIdx: 69, top: 36.68, bottom: 35.62, type: 'distribution' },
        phases: [
          { label: 'Fase A', idx: 17 },
          { label: 'Fase B', idx: 37 },
          { label: 'Fase C', idx: 64 },
          { label: 'Fase D', idx: 76 },
          { label: 'Fase E', idx: 89 },
        ],
        events: [
          { idx: 17, tag: 'PSY', pos: 'high' },
          { idx: 25, tag: 'BC', pos: 'high' },
          { idx: 31, tag: 'AR', pos: 'low' },
          { idx: 36, tag: 'ST', pos: 'high' },
          { idx: 43, tag: 'mSOW', pos: 'low' },
          { idx: 50, tag: 'UT', pos: 'high' },
          { idx: 68, tag: 'UTAD', pos: 'high' },
          { idx: 76, tag: 'LPSY', pos: 'high' },
          { idx: 84, tag: 'MSOW', pos: 'low' },
          { idx: 89, tag: 'FTI / LPSY', pos: 'high' },
        ],
      },
    },
    PRESET_ES_REACC: {
      id: 'PRESET_ES_REACC',
      symbol: 'ES=F',
      name: 'S&P 500 ($ES) — Reacumulación con Buying Exhaustion',
      timeframe: '1w',
      category: 'Caso de Estudio (Libro Parte 9)',
      description:
        'Reacumulación semanal con parada por agotamiento (Buying Exhaustion), UA en Fase B, Shakeout profundo en Fase C, mSOS, LPS, MSOS y Fase E por ausencia de oferta.',
      decimals: 2,
      candles: esCandles,
      suggested_annotations: {
        range: { startIdx: 19, endIdx: 60, top: 2895, bottom: 2545, type: 'accumulation' },
        phases: [
          { label: 'Fase A', idx: 19 },
          { label: 'Fase B', idx: 30 },
          { label: 'Fase C', idx: 46 },
          { label: 'Fase D', idx: 56 },
          { label: 'Fase E', idx: 81 },
        ],
        events: [
          { idx: 19, tag: 'Buying Exhaustion', pos: 'high' },
          { idx: 24, tag: 'AR', pos: 'low' },
          { idx: 29, tag: 'ST', pos: 'high' },
          { idx: 45, tag: 'UA', pos: 'high' },
          { idx: 54, tag: 'Spring #1 (TSO)', pos: 'low' },
          { idx: 63, tag: 'mSOS', pos: 'high' },
          { idx: 68, tag: 'LPS', pos: 'low' },
          { idx: 75, tag: 'SOS / JAC', pos: 'high' },
          { idx: 80, tag: 'BU / BUEC', pos: 'low' },
        ],
      },
    },
    PRESET_GOOGL_CYCLE: {
      id: 'PRESET_GOOGL_CYCLE',
      symbol: 'GOOGL',
      name: 'Google ($GOOGL) — Ciclo Completo del Precio',
      timeframe: '3h',
      category: 'Caso de Estudio (Libro Parte 9)',
      description:
        'Ciclo Wyckoff completo: Distribución (BC-AR-ST-mSOW-UTAD menor-MSOW-LPSY), tendencia bajista, Acumulación clásica (PS-SC-AR-ST-Spring-JAC-BUEC) y nueva tendencia alcista.',
      decimals: 2,
      candles: googCandles,
      suggested_annotations: {
        range: { startIdx: 56, endIdx: 97, top: 1102, bottom: 995, type: 'accumulation' },
        phases: [
          { label: 'Fase A', idx: 55 },
          { label: 'Fase B', idx: 70 },
          { label: 'Fase C', idx: 90 },
          { label: 'Fase D', idx: 98 },
          { label: 'Fase E', idx: 120 },
        ],
        events: [
          { idx: 12, tag: 'BC', pos: 'high' },
          { idx: 16, tag: 'AR', pos: 'low' },
          { idx: 31, tag: 'minor UTAD', pos: 'high' },
          { idx: 38, tag: 'MSOW', pos: 'low' },
          { idx: 43, tag: 'FTI / LPSY', pos: 'high' },
          { idx: 57, tag: 'PS', pos: 'low' },
          { idx: 61, tag: 'SC', pos: 'low' },
          { idx: 66, tag: 'AR', pos: 'high' },
          { idx: 71, tag: 'ST', pos: 'low' },
          { idx: 96, tag: 'Spring #2', pos: 'low' },
          { idx: 99, tag: 'Test', pos: 'low' },
          { idx: 116, tag: 'SOS / JAC', pos: 'high' },
          { idx: 121, tag: 'BU / BUEC', pos: 'low' },
        ],
      },
    },
    PRESET_6E_SLOPED_DOWN: {
      id: 'PRESET_6E_SLOPED_DOWN',
      symbol: '6E=F',
      name: 'Euro/Dólar ($6E) — Acumulación Pendiente Bajista + SOT',
      timeframe: '30m',
      category: 'Estructuras con Pendiente (Parte 6 & 7)',
      description:
        'Estructura acumulativa con pendiente bajista donde se observa Shortening of the Thrust (SOT) en mínimos, Shakeout, mSOS y Fallo Estructural de Fortaleza (LPS) antes del JAC y BUEC.',
      decimals: 5,
      candles: eurCandles,
      suggested_annotations: {
        range: { startIdx: 15, endIdx: 65, top: 1.0852, bottom: 1.0796, type: 'accumulation' },
        phases: [
          { label: 'Fase A', idx: 15 },
          { label: 'Fase B', idx: 26 },
          { label: 'Fase C', idx: 46 },
          { label: 'Fase D', idx: 53 },
          { label: 'Fase E', idx: 75 },
        ],
        events: [
          { idx: 15, tag: 'SC', pos: 'low' },
          { idx: 20, tag: 'AR', pos: 'high' },
          { idx: 25, tag: 'ST', pos: 'low' },
          { idx: 39, tag: 'ST as SOW', pos: 'low' },
          { idx: 51, tag: 'SOT', pos: 'low' },
          { idx: 57, tag: 'mSOS', pos: 'high' },
          { idx: 62, tag: 'Fallo Estructural (Fortaleza)', pos: 'low' },
          { idx: 69, tag: 'SOS / JAC', pos: 'high' },
          { idx: 74, tag: 'BU / BUEC', pos: 'low' },
        ],
      },
    },
    PRESET_6A_SLOPED_UP: {
      id: 'PRESET_6A_SLOPED_UP',
      symbol: '6A=F',
      name: 'Dólar Australiano ($6A) — Pendiente Alcista + Ordinary Shakeout',
      timeframe: '15m',
      category: 'Caso de Estudio (Libro Parte 9)',
      description:
        'Acumulación intradiaria con pendiente alcista (fortaleza de fondo), Spring sobre el canal, JAC, BUEC y posterior Ordinary Shakeout durante la Fase E.',
      decimals: 5,
      candles: audCandles,
      suggested_annotations: {
        range: { startIdx: 15, endIdx: 55, top: 0.672, bottom: 0.6678, type: 'accumulation' },
        phases: [
          { label: 'Fase A', idx: 15 },
          { label: 'Fase B', idx: 26 },
          { label: 'Fase C', idx: 46 },
          { label: 'Fase D', idx: 55 },
          { label: 'Fase E', idx: 68 },
        ],
        events: [
          { idx: 15, tag: 'SC', pos: 'low' },
          { idx: 20, tag: 'AR', pos: 'high' },
          { idx: 25, tag: 'ST', pos: 'low' },
          { idx: 32, tag: 'UA', pos: 'high' },
          { idx: 50, tag: 'Spring #2', pos: 'low' },
          { idx: 54, tag: 'Test', pos: 'low' },
          { idx: 61, tag: 'SOS / JAC', pos: 'high' },
          { idx: 67, tag: 'BU / BUEC', pos: 'low' },
          { idx: 77, tag: 'Ordinary Shakeout', pos: 'low' },
        ],
      },
    },
  };

  return cachedPresets;
}

export function getWyckoffPresetSummaries(): WyckoffPresetSummary[] {
  return Object.values(getWyckoffPresets()).map((p) => ({
    id: p.id,
    symbol: p.symbol,
    name: p.name,
    timeframe: p.timeframe,
    category: p.category,
    description: p.description,
    bars: p.candles.length,
  }));
}
