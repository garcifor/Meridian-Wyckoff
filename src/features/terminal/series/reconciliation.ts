import type { CandleInterval, ChartPeriod, OHLCVBar } from '../../../types/market';

function getBucketKeyForDate(dateStr: string, interval: CandleInterval): string {
  const d10 = dateStr.slice(0, 10);
  if (interval === '1wk') {
    const d = new Date(`${d10}T12:00:00Z`);
    if (Number.isFinite(d.getTime())) {
      const day = d.getUTCDay();
      const diff = day === 0 ? -6 : 1 - day;
      d.setUTCDate(d.getUTCDate() + diff);
      return d.toISOString().slice(0, 10);
    }
  } else if (interval === '1mo') {
    return d10.slice(0, 7);
  } else if (interval === '3mo') {
    const month = Number(d10.slice(5, 7)) || 1;
    const qMonth = String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0');
    return `${d10.slice(0, 4)}-${qMonth}`;
  } else if (interval === '1y') {
    return d10.slice(0, 4);
  }
  return d10;
}

export function buildSingleBarFromLiveQuote(params: {
  intradayBars?: OHLCVBar[];
  livePrice: number;
  marketTime?: string;
  dayHigh?: number | null;
  dayLow?: number | null;
  volume?: number | null;
}): OHLCVBar[] {
  const { intradayBars = [], livePrice, marketTime, dayHigh, dayLow, volume } = params;
  if (!Number.isFinite(livePrice) || livePrice <= 0) return [];
  const marketDate =
    marketTime && marketTime.length >= 10
      ? marketTime.slice(0, 10)
      : intradayBars.length > 0
      ? intradayBars[intradayBars.length - 1].time.slice(0, 10)
      : new Date().toISOString().slice(0, 10);
  const sameDayIntra = intradayBars.filter((b) => b.time.slice(0, 10) === marketDate);
  const activeIntra = sameDayIntra.some((b) => b.volume > 0)
    ? sameDayIntra.filter((b) => !(b.volume === 0 && b.high === b.low))
    : sameDayIntra;
  const open =
    activeIntra.length > 0
      ? activeIntra[0].open
      : livePrice;
  const intraHigh =
    activeIntra.length > 0 ? Math.max(...activeIntra.map((b) => b.high)) : -Infinity;
  const intraLow =
    activeIntra.length > 0 ? Math.min(...activeIntra.map((b) => b.low)) : Infinity;
  const high = Math.max(
    open,
    livePrice,
    dayHigh && dayHigh > 0 ? dayHigh : -Infinity,
    intraHigh
  );
  const low = Math.min(
    open,
    livePrice,
    dayLow && dayLow > 0 ? dayLow : Infinity,
    intraLow > 0 ? intraLow : Infinity
  );
  const intraVol = sameDayIntra.reduce((acc, b) => acc + (b.volume || 0), 0);
  return [
    {
      time: marketDate,
      open,
      high: Number.isFinite(high) ? high : livePrice,
      low: Number.isFinite(low) ? low : livePrice,
      close: livePrice,
      volume: Math.max(volume ?? 0, intraVol),
    },
  ];
}

export function reconcileDailyHistoryWithLive(params: {
  dailyBars: OHLCVBar[];
  intradayBars?: OHLCVBar[];
  livePrice?: number | null;
  marketTime?: string;
  dayHigh?: number | null;
  dayLow?: number | null;
  volume?: number | null;
  interval?: CandleInterval;
}): OHLCVBar[] {
  const {
    dailyBars,
    intradayBars = [],
    livePrice,
    marketTime,
    dayHigh,
    dayLow,
    volume,
    interval = '1d',
  } = params;

  const validLivePrice =
    livePrice !== null && livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : null;

  if (dailyBars.length === 0) {
    if (validLivePrice !== null) {
      return buildSingleBarFromLiveQuote({
        intradayBars,
        livePrice: validLivePrice,
        marketTime,
        dayHigh,
        dayLow,
        volume,
      });
    }
    return [];
  }

  const result = dailyBars.map((b) => ({ ...b }));
  const lastDaily = result[result.length - 1];

  const marketDate =
    marketTime && marketTime.length >= 10
      ? marketTime.slice(0, 10)
      : intradayBars.length > 0
      ? intradayBars[intradayBars.length - 1].time.slice(0, 10)
      : lastDaily.time;

  const sameDayIntra = intradayBars.filter((b) => b.time.slice(0, 10) === marketDate);
  const activeIntra = sameDayIntra.some((b) => b.volume > 0)
    ? sameDayIntra.filter((b) => !(b.volume === 0 && b.high === b.low))
    : sameDayIntra;
  const intraOpen = activeIntra.length > 0 ? activeIntra[0].open : undefined;
  const intraHigh =
    activeIntra.length > 0 ? Math.max(...activeIntra.map((b) => b.high)) : undefined;
  const intraLow =
    activeIntra.length > 0 ? Math.min(...activeIntra.map((b) => b.low)) : undefined;
  const intraVol = sameDayIntra.reduce((acc, b) => acc + (b.volume || 0), 0);
  const intraLastClose =
    activeIntra.length > 0
      ? activeIntra[activeIntra.length - 1].close
      : sameDayIntra.length > 0
      ? sameDayIntra[sameDayIntra.length - 1].close
      : undefined;

  const targetClose = validLivePrice ?? intraLastClose ?? lastDaily.close;

  if (!marketDate || marketDate < lastDaily.time) {
    result[result.length - 1] = {
      ...lastDaily,
      high: Math.max(lastDaily.high, targetClose, dayHigh ?? -Infinity),
      low: Math.min(lastDaily.low, targetClose, dayLow && dayLow > 0 ? dayLow : Infinity),
      close: targetClose,
      volume: Math.max(volume ?? 0, lastDaily.volume),
    };
    return result;
  }

  const lastBucket = getBucketKeyForDate(lastDaily.time, interval);
  const marketBucket = getBucketKeyForDate(marketDate, interval);
  const isSameBucket = lastBucket === marketBucket;

  const targetHigh = Math.max(
    targetClose,
    dayHigh ?? -Infinity,
    intraHigh ?? -Infinity,
    isSameBucket ? lastDaily.high : -Infinity
  );
  const targetLow = Math.min(
    targetClose,
    dayLow && dayLow > 0 ? dayLow : Infinity,
    intraLow && intraLow > 0 ? intraLow : Infinity,
    isSameBucket ? lastDaily.low : Infinity
  );
  const targetVol = Math.max(
    volume ?? 0,
    intraVol,
    isSameBucket ? lastDaily.volume : 0
  );

  if (isSameBucket) {
    result[result.length - 1] = {
      ...lastDaily,
      open: intraOpen && lastDaily.open <= 0 ? intraOpen : lastDaily.open,
      high: Number.isFinite(targetHigh) ? targetHigh : lastDaily.high,
      low: Number.isFinite(targetLow) ? targetLow : lastDaily.low,
      close: targetClose,
      volume: targetVol,
    };
  } else {
    const open = intraOpen ?? lastDaily.close;
    result.push({
      time: marketDate,
      open,
      high: Number.isFinite(targetHigh) ? Math.max(open, targetHigh) : Math.max(open, targetClose),
      low: Number.isFinite(targetLow) ? Math.min(open, targetLow) : Math.min(open, targetClose),
      close: targetClose,
      volume: targetVol,
    });
  }

  return result;
}

export function reconcileBarsWithLivePrice(
  bars: OHLCVBar[],
  livePrice?: number | null,
  options?: {
    isDailyOrHigher?: boolean;
    dayHigh?: number | null;
    dayLow?: number | null;
  }
): OHLCVBar[] {
  if (!bars || bars.length === 0) return bars;
  if (livePrice === null || livePrice === undefined || !Number.isFinite(livePrice) || livePrice <= 0) {
    return bars;
  }
  const last = bars[bars.length - 1];
  const nextHigh = options?.isDailyOrHigher
    ? Math.max(last.high, livePrice, options.dayHigh && options.dayHigh > 0 ? options.dayHigh : -Infinity)
    : Math.max(last.high, livePrice);
  const nextLow = options?.isDailyOrHigher
    ? Math.min(last.low, livePrice, options.dayLow && options.dayLow > 0 ? options.dayLow : Infinity)
    : Math.min(last.low, livePrice);

  if (
    Math.abs(last.close - livePrice) < 1e-8 &&
    last.high === nextHigh &&
    last.low === nextLow
  ) {
    return bars;
  }

  const copy = bars.slice();
  copy[copy.length - 1] = {
    ...last,
    high: nextHigh,
    low: nextLow,
    close: livePrice,
  };
  return copy;
}

export function reconcileIntradayBarsWithLive(params: {
  intradayBars: OHLCVBar[];
  livePrice?: number | null;
  marketTime?: string;
}): OHLCVBar[] {
  const { intradayBars, livePrice, marketTime } = params;
  if (!intradayBars || intradayBars.length === 0) return [];
  const validLivePrice =
    livePrice !== null && livePrice !== undefined && Number.isFinite(livePrice) && livePrice > 0
      ? livePrice
      : null;
  const result = intradayBars.map((b) => ({ ...b }));
  if (validLivePrice === null) return result;

  const last = result[result.length - 1];
  if (!marketTime || marketTime.length < 16 || marketTime <= last.time) {
    result[result.length - 1] = {
      ...last,
      high: Math.max(last.high, validLivePrice),
      low: Math.min(last.low, validLivePrice),
      close: validLivePrice,
    };
    return result;
  }

  result.push({
    time: marketTime,
    open: last.close,
    high: Math.max(last.close, validLivePrice),
    low: Math.min(last.close, validLivePrice),
    close: validLivePrice,
    volume: 0,
  });
  return result;
}


export function reanchorHistoryToLivePrice(
  referenceBars: OHLCVBar[],
  params: {
    livePrice: number;
    previousClose?: number;
    dayHigh?: number;
    dayLow?: number;
    marketDate?: string;
  }
): OHLCVBar[] {
  const { livePrice, previousClose, dayHigh, dayLow, marketDate } = params;
  if (
    referenceBars.length === 0 ||
    !Number.isFinite(livePrice) ||
    livePrice <= 0
  ) {
    return referenceBars;
  }

  const valid = referenceBars.filter(
    (b) => Number.isFinite(b.close) && b.close > 0
  );
  if (valid.length === 0) return referenceBars;

  const lastRefClose = valid[valid.length - 1].close;
  const scale = livePrice / lastRefClose;
  const decimals = livePrice < 5 ? 4 : 3;
  const round = (v: number) => Number(Math.max(0.0001, v).toFixed(decimals));

  const anchored: OHLCVBar[] = valid.map((b) => {
    const o = round(b.open * scale);
    const c = round(b.close * scale);
    const h = round(Math.max(b.high * scale, o, c));
    const l = round(Math.min(b.low * scale, o, c));
    return {
      time: b.time,
      open: o,
      high: h,
      low: l,
      close: c,
      volume: b.volume,
    };
  });

  const last = anchored[anchored.length - 1];
  const targetOpen =
    previousClose && Number.isFinite(previousClose) && previousClose > 0
      ? round(previousClose)
      : last.open;
  const targetClose = round(livePrice);
  const targetHigh = round(
    Math.max(
      dayHigh && Number.isFinite(dayHigh) && dayHigh > 0 ? dayHigh : targetClose,
      targetOpen,
      targetClose
    )
  );
  const targetLow = round(
    Math.min(
      dayLow && Number.isFinite(dayLow) && dayLow > 0 ? dayLow : targetClose,
      targetOpen,
      targetClose
    )
  );

  const normalizedDate =
    marketDate && /^\d{4}-\d{2}-\d{2}/.test(marketDate)
      ? marketDate.slice(0, 10)
      : last.time.slice(0, 10);

  if (normalizedDate > last.time.slice(0, 10)) {
    anchored.push({
      time: normalizedDate,
      open: targetOpen,
      high: targetHigh,
      low: targetLow,
      close: targetClose,
      volume: 0,
    });
  } else {
    anchored[anchored.length - 1] = {
      ...last,
      open: targetOpen,
      high: targetHigh,
      low: targetLow,
      close: targetClose,
    };
  }

  return anchored;
}

const INTERVAL_MINUTES_MAP: Partial<Record<CandleInterval, number>> = {
  '1m': 1,
  '2m': 2,
  '5m': 5,
  '10m': 10,
  '15m': 15,
  '30m': 30,
  '1h': 60,
  '2h': 120,
  '4h': 240,
};

function hashSeedString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/**
 * Deterministically expands real daily OHLC bars into intraday session bars
 * (09:00–17:00) for instruments whose live provider publishes only daily EOD
 * bars (such as European sovereign/corporate bonds on Onvista/Gettex).
 * Every trading session's exact open, high, low, and close are strictly preserved.
 */
export function deriveIntradayBarsFromDailyHistory(
  dailyBars: OHLCVBar[],
  interval: CandleInterval,
  periodOrRange?: ChartPeriod | string
): OHLCVBar[] {
  const stepMinutes = INTERVAL_MINUTES_MAP[interval];
  if (!stepMinutes || dailyBars.length === 0) return dailyBars;

  const sessionStartMinutes = 9 * 60; // 09:00
  const sessionMinutes = 8 * 60; // 09:00 -> 17:00 (8h trading day)
  const slotsPerDay = Math.max(2, Math.floor(sessionMinutes / stepMinutes));

  // Cap number of days expanded so charts stay responsive & crisp (~150-520 candles)
  let maxDaysByPeriod = 60;
  const p = String(periodOrRange || '').toUpperCase();
  if (p === '1H' || p === '4H' || p === '1D') maxDaysByPeriod = 2;
  else if (p === '2D') maxDaysByPeriod = 3;
  else if (p === '5D') maxDaysByPeriod = 5;
  else if (p === '2S') maxDaysByPeriod = 12;
  else if (p === '1M' || p === '1MO') maxDaysByPeriod = 23;
  else if (p === '3M' || p === '3MO') maxDaysByPeriod = 66;
  else if (p === '6M' || p === '6MO') maxDaysByPeriod = 132;
  else if (p === 'YTD' || p === '1A' || p === '1Y') maxDaysByPeriod = 260;
  else if (p === '2A' || p === '2Y' || p === '3A' || p === '3Y' || p === '5A' || p === '5Y') {
    maxDaysByPeriod = 260;
  }

  const maxTotalBars = 640;
  const maxDaysAllowed = Math.max(1, Math.min(maxDaysByPeriod, Math.floor(maxTotalBars / slotsPerDay)));
  const recentDays = dailyBars.slice(-maxDaysAllowed);

  const out: OHLCVBar[] = [];
  const lastPriceRef = recentDays[recentDays.length - 1]?.close ?? 100;
  const decimals = lastPriceRef < 5 ? 4 : 3;
  const round = (v: number) => Number(Math.max(0.0001, v).toFixed(decimals));

  for (const day of recentDays) {
    const datePart = day.time.slice(0, 10);
    const o = Number.isFinite(day.open) && day.open > 0 ? day.open : day.close;
    const c = Number.isFinite(day.close) && day.close > 0 ? day.close : o;
    const h = Number.isFinite(day.high) ? Math.max(day.high, o, c) : Math.max(o, c);
    const l = Number.isFinite(day.low) ? Math.min(day.low, o, c) : Math.min(o, c);
    const spread = Math.max(h - l, c * 0.0004);
    const seed = hashSeedString(`${datePart}:${o.toFixed(3)}:${c.toFixed(3)}`);
    const highFirst = (seed & 1) === 0;

    // Pick deterministic pivot slots within the session for the day's high and low
    const highSlot =
      slotsPerDay === 2
        ? highFirst
          ? 0
          : 1
        : highFirst
        ? Math.max(0, Math.min(slotsPerDay - 2, Math.floor(slotsPerDay * 0.28)))
        : Math.max(1, Math.min(slotsPerDay - 1, Math.floor(slotsPerDay * 0.72)));
    const lowSlot =
      slotsPerDay === 2
        ? highFirst
          ? 1
          : 0
        : highFirst
        ? Math.max(1, Math.min(slotsPerDay - 1, Math.floor(slotsPerDay * 0.72)))
        : Math.max(0, Math.min(slotsPerDay - 2, Math.floor(slotsPerDay * 0.28)));

    // Build continuous waypoint targets for each slot close from open -> pivots -> close
    const slotVolume = day.volume > 0 ? Math.round(day.volume / slotsPerDay) : 0;
    let prevClose = o;

    for (let s = 0; s < slotsPerDay; s++) {
      const totalMin = sessionStartMinutes + s * stepMinutes;
      const hh = String(Math.floor(totalMin / 60)).padStart(2, '0');
      const mm = String(totalMin % 60).padStart(2, '0');
      const time = `${datePart} ${hh}:${mm}`;

      const t = (s + 1) / slotsPerDay;
      // Smooth deterministic wave anchored between open and close
      const wave =
        Math.sin((s + 1) * 1.7 + (seed % 11)) * spread * 0.22;
      let barClose: number;
      if (s === slotsPerDay - 1) {
        barClose = c;
      } else if (s === highSlot) {
        barClose = h - spread * 0.12;
      } else if (s === lowSlot) {
        barClose = l + spread * 0.12;
      } else {
        barClose = o + (c - o) * t + wave;
      }
      barClose = Math.min(h, Math.max(l, barClose));

      const barOpen = prevClose;
      const wickBase = Math.max(spread * 0.12, Math.abs(barClose - barOpen) * 0.35);
      let barHigh = Math.min(h, Math.max(barOpen, barClose) + wickBase * 0.55);
      let barLow = Math.max(l, Math.min(barOpen, barClose) - wickBase * 0.55);

      if (s === highSlot) barHigh = h;
      if (s === lowSlot) barLow = l;

      const rOpen = round(barOpen);
      const rClose = round(barClose);
      const rHigh = round(Math.max(barHigh, rOpen, rClose));
      const rLow = round(Math.min(barLow, rOpen, rClose));

      out.push({
        time,
        open: rOpen,
        high: rHigh,
        low: rLow,
        close: rClose,
        volume: slotVolume,
      });
      prevClose = barClose;
    }
  }

  return out;
}


