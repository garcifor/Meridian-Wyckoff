export const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export async function fetchWithTimeout(
  url: string,
  timeoutMs = 3500,
  extraHeaders: Record<string, string> = {}
): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'application/json',
        ...extraHeaders,
      },
    });
  } finally {
    clearTimeout(timer);
  }
}

export function roundOpt(v: number | undefined | null, decimals = 2): number | null {
  if (v === undefined || v === null || !Number.isFinite(v)) return null;
  return Number(v.toFixed(decimals));
}

export function formatUnixInOffset(
  unixSeconds: number,
  gmtoffsetSec: number,
  withTime: boolean
): string {
  const shifted = new Date((unixSeconds + gmtoffsetSec) * 1000);
  const iso = shifted.toISOString();
  return withTime ? `${iso.slice(0, 10)} ${iso.slice(11, 16)}` : iso.slice(0, 10);
}
