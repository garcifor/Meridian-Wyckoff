import path from 'path';
import type { WyckoffCandle, WyckoffMarketResponse } from './types';

function splitCsvLine(line: string, delimiter: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      if (inQuotes && line[i + 1] === '"') {
        current += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

function parseTimestamp(raw: string, fallback: number): number {
  const cleaned = raw.trim();
  if (!cleaned) return fallback;
  if (/^\d+$/.test(cleaned)) {
    const num = Number(cleaned);
    if (Number.isFinite(num)) {
      return num > 1e11 ? Math.floor(num / 1000) : Math.floor(num);
    }
  }

  // DD/MM/YYYY [HH:mm]
  const esMatch = cleaned.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (esMatch) {
    const [, dd, mm, yyyy, hh = '0', mi = '0', ss = '0'] = esMatch;
    const ts = Date.UTC(Number(yyyy), Number(mm) - 1, Number(dd), Number(hh), Number(mi), Number(ss));
    if (Number.isFinite(ts)) return Math.floor(ts / 1000);
  }

  // ISO / YYYY-MM-DD
  const normalized = cleaned.includes(' ') && !cleaned.includes('T')
    ? cleaned.replace(' ', 'T') + (cleaned.endsWith('Z') ? '' : 'Z')
    : cleaned;
  const parsed = Date.parse(normalized);
  if (Number.isFinite(parsed)) {
    return Math.floor(parsed / 1000);
  }
  return fallback;
}

export function parseCsvOhlcv(rawText: string, filename = 'CSV'): WyckoffMarketResponse {
  const trimmed = (rawText || '').replace(/^\uFEFF/, '').trim();
  if (!trimmed) {
    throw new Error('CSV vacío o sin cabeceras');
  }

  const lines = trimmed.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length < 2) {
    throw new Error('CSV vacío o sin filas de datos');
  }

  const headerLine = lines[0];
  const delimiter =
    (headerLine.match(/;/g)?.length ?? 0) > (headerLine.match(/,/g)?.length ?? 0) ? ';' : ',';

  const headers = splitCsvLine(headerLine, delimiter);
  const normIndex = new Map<string, number>();
  headers.forEach((h, idx) => {
    normIndex.set(h.trim().toLowerCase(), idx);
  });

  const pick = (...names: string[]): number => {
    for (const n of names) {
      const idx = normIndex.get(n);
      if (idx !== undefined) return idx;
    }
    return -1;
  };

  const tCol = pick('time', 'date', 'datetime', 'timestamp', 'fecha');
  const oCol = pick('open', 'apertura', 'o');
  const hCol = pick('high', 'max', 'maximo', 'máximo', 'h');
  const lCol = pick('low', 'min', 'minimo', 'mínimo', 'l');
  const cCol = pick('close', 'cierre', 'adj close', 'c');
  const vCol = pick('volume', 'vol', 'volumen', 'v');

  if (oCol < 0 || hCol < 0 || lCol < 0 || cCol < 0) {
    throw new Error(
      'El CSV debe incluir columnas Open, High, Low, Close (y opcionalmente Time/Date y Volume).'
    );
  }

  const parseNum = (val: string | undefined): number => {
    if (!val) return NaN;
    return Number(val.replace(/\s+/g, '').replace(',', '.'));
  };

  const candles: WyckoffCandle[] = [];
  const fallbackTs = 1704067200;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i], delimiter);
    const o = parseNum(cols[oCol]);
    const h = parseNum(cols[hCol]);
    const l = parseNum(cols[lCol]);
    const c = parseNum(cols[cCol]);
    if (![o, h, l, c].every((n) => Number.isFinite(n))) continue;

    const rawVol = vCol >= 0 ? parseNum(cols[vCol]) : 1000;
    const v = Number.isFinite(rawVol) ? Math.max(0, rawVol) : 1000;
    const fallback = fallbackTs + (i - 1) * 3600;
    const ts = tCol >= 0 && cols[tCol] ? parseTimestamp(cols[tCol], fallback) : fallback;

    candles.push({ time: ts, open: o, high: h, low: l, close: c, volume: v });
  }

  if (candles.length < 10) {
    throw new Error('Se necesitan al menos 10 velas válidas en el CSV.');
  }

  // Ensure chronological order
  candles.sort((a, b) => a.time - b.time);

  const lastP = candles[candles.length - 1].close;
  const decimals = lastP < 2 ? 5 : lastP < 10 ? 4 : 2;
  const stem = path.parse(filename).name.toUpperCase().slice(0, 16) || 'CSV';

  return {
    symbol: stem,
    name: `${filename} (Importado CSV)`,
    timeframe: 'custom',
    source: 'CSV Local',
    isLive: false,
    decimals,
    candles: candles.slice(-1000),
  };
}
