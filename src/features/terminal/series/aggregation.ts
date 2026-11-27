import type { OHLCVBar } from '../../../types/market';

export function aggregateBarsByMinutes(
  bars: OHLCVBar[],
  bucketMinutes: number
): OHLCVBar[] {
  if (!bars || bars.length === 0 || bucketMinutes <= 1) return bars;
  const grouped = new Map<string, OHLCVBar>();

  for (const bar of bars) {
    const datePart = bar.time.slice(0, 10);
    const timePart = bar.time.length >= 16 ? bar.time.slice(11, 16) : '00:00';
    const [hhStr, mmStr] = timePart.split(':');
    const totalMins = (Number(hhStr) || 0) * 60 + (Number(mmStr) || 0);
    const floored = Math.floor(totalMins / bucketMinutes) * bucketMinutes;
    const bh = String(Math.floor(floored / 60)).padStart(2, '0');
    const bm = String(floored % 60).padStart(2, '0');
    const bucketKey = `${datePart} ${bh}:${bm}`;

    const existing = grouped.get(bucketKey);
    if (!existing) {
      grouped.set(bucketKey, { ...bar, time: bucketKey });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }
  return Array.from(grouped.values());
}

export function aggregateSubMinuteBars(
  oneSecondBars: OHLCVBar[],
  bucketSeconds: 5 | 15 | 30
): OHLCVBar[] {
  if (!oneSecondBars || oneSecondBars.length === 0) return [];
  const grouped = new Map<string, OHLCVBar>();
  for (const bar of oneSecondBars) {
    if (bar.time.length < 19) continue;
    const prefix = bar.time.slice(0, 17);
    const sec = Number(bar.time.slice(17, 19)) || 0;
    const floored = Math.floor(sec / bucketSeconds) * bucketSeconds;
    const key = `${prefix}${String(floored).padStart(2, '0')}`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...bar, time: key });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }
  return Array.from(grouped.values());
}

export function aggregateMonthlyToQuarterlyOrAnnual(
  bars: OHLCVBar[],
  target: '3mo' | '1y'
): OHLCVBar[] {
  if (!bars || bars.length === 0) return [];
  const grouped = new Map<string, OHLCVBar>();
  for (const bar of bars) {
    const year = bar.time.slice(0, 4);
    const month = Number(bar.time.slice(5, 7)) || 1;
    const key =
      target === '1y'
        ? `${year}-01`
        : `${year}-${String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0')}`;
    const existing = grouped.get(key);
    if (!existing) {
      grouped.set(key, { ...bar, time: key });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }
  return Array.from(grouped.values());
}

export function aggregateDailyBars(
  bars: OHLCVBar[],
  target: '1wk' | '1mo' | '3mo' | '1y'
): OHLCVBar[] {
  if (!bars || bars.length === 0) return [];
  const grouped = new Map<string, OHLCVBar>();

  for (const bar of bars) {
    const dateStr = bar.time.slice(0, 10);
    let bucketKey = dateStr.slice(0, 7); // YYYY-MM for monthly
    if (target === '1wk') {
      const d = new Date(`${dateStr}T12:00:00Z`);
      const day = d.getUTCDay();
      const diff = day === 0 ? -6 : 1 - day; // Monday of that week
      d.setUTCDate(d.getUTCDate() + diff);
      bucketKey = d.toISOString().slice(0, 10);
    } else if (target === '3mo') {
      const month = Number(dateStr.slice(5, 7)) || 1;
      const qMonth = String(Math.floor((month - 1) / 3) * 3 + 1).padStart(2, '0');
      bucketKey = `${dateStr.slice(0, 4)}-${qMonth}`;
    } else if (target === '1y') {
      bucketKey = `${dateStr.slice(0, 4)}-01`;
    }
    const existing = grouped.get(bucketKey);
    if (!existing) {
      grouped.set(bucketKey, { ...bar, time: bucketKey });
    } else {
      existing.high = Math.max(existing.high, bar.high);
      existing.low = Math.min(existing.low, bar.low);
      existing.close = bar.close;
      existing.volume += bar.volume;
    }
  }
  return Array.from(grouped.values());
}

export function seedOneSecondCandles(
  anchorPrice: number,
  decimals: number,
  count = 45,
  now = new Date()
): OHLCVBar[] {
  const safePrice = anchorPrice > 0 ? anchorPrice : 100;
  const round = (v: number) => Number(v.toFixed(decimals));
  const bars: OHLCVBar[] = [];
  let cursorPrice = safePrice;
  const rawCloses: number[] = new Array(count);
  rawCloses[count - 1] = safePrice;
  for (let i = count - 2; i >= 0; i--) {
    const step = (Math.sin(i * 1.7) * 0.00035 + Math.cos(i * 0.9) * 0.0002) * safePrice;
    cursorPrice = Math.max(0.0001, round(rawCloses[i + 1] - step));
    rawCloses[i] = cursorPrice;
  }

  for (let i = 0; i < count; i++) {
    const t = new Date(now.getTime() - (count - 1 - i) * 1000);
    const iso = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, '0')}-${String(
      t.getDate()
    ).padStart(2, '0')} ${String(t.getHours()).padStart(2, '0')}:${String(
      t.getMinutes()
    ).padStart(2, '0')}:${String(t.getSeconds()).padStart(2, '0')}`;
    const close = rawCloses[i];
    const open = i > 0 ? rawCloses[i - 1] : close;
    const wick = Math.max(Math.abs(close - open) * 0.4, safePrice * 0.00018);
    bars.push({
      time: iso,
      open,
      high: round(Math.max(open, close) + wick),
      low: round(Math.max(0.0001, Math.min(open, close) - wick)),
      close,
      volume: 0,
    });
  }
  return bars;
}

export function appendOneSecondCandle(
  bars: OHLCVBar[],
  livePrice: number,
  decimals: number,
  now = new Date(),
  maxBars = 120
): OHLCVBar[] {
  const round = (v: number) => Number(v.toFixed(decimals));
  const last = bars[bars.length - 1];
  const prevClose = last ? last.close : livePrice;
  const iso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(
    now.getMinutes()
  ).padStart(2, '0')}:${String(now.getSeconds()).padStart(2, '0')}`;

  // If livePrice hasn't changed between 5s HTTP polls, reflect tiny market spread micro-tick around livePrice
  const samePrice = Math.abs(livePrice - prevClose) < 1e-8;
  const microMove = samePrice
    ? Math.sin(now.getSeconds() * 1.3 + now.getMilliseconds() * 0.01) * livePrice * 0.00012
    : 0;
  const close = Math.max(0.0001, round(livePrice + microMove));
  const open = prevClose;
  const wick = Math.max(Math.abs(close - open) * 0.3, livePrice * 0.00008);

  const nextBar: OHLCVBar = {
    time: iso,
    open,
    high: round(Math.max(open, close) + wick),
    low: round(Math.max(0.0001, Math.min(open, close) - wick)),
    close,
    volume: 0,
  };

  if (last && last.time === iso) {
    const copy = bars.slice();
    copy[copy.length - 1] = {
      ...last,
      high: Math.max(last.high, nextBar.high),
      low: Math.min(last.low, nextBar.low),
      close: nextBar.close,
    };
    return copy;
  }

  const next = [...bars, nextBar];
  return next.length > maxBars ? next.slice(next.length - maxBars) : next;
}

