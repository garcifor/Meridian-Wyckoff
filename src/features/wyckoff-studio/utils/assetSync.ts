import type { AssetClass } from '../../../types/market';

const BINANCE_QUOTES = ['USDT', 'BUSD', 'USDC'] as const;

/**
 * Converts Binance spot crypto pairs (e.g. BTCUSDT, ETHUSDT) into Yahoo/Meridian tickers (BTC-USD, ETH-USD).
 * Equities, ETFs, futures, indices and already-formatted Yahoo tickers pass through unchanged.
 */
export function toMeridianTicker(symbol: string): string {
  const clean = (symbol || '').trim().toUpperCase();
  if (!clean) return '';
  if (!clean.includes('-') && !clean.includes('=') && !clean.includes('.') && !clean.includes('^')) {
    for (const quote of BINANCE_QUOTES) {
      if (clean.endsWith(quote) && clean.length > quote.length + 1) {
        const base = clean.slice(0, -quote.length);
        return `${base}-USD`;
      }
    }
  }
  return clean;
}

/**
 * Normalized canonical key used to decide whether Terminal and Wyckoff Studio
 * are already looking at the same underlying financial instrument.
 */
export function normalizeAssetSyncKey(symbol: string): string {
  return toMeridianTicker(symbol);
}

/**
 * Returns false for local CSV uploads whose synthetic filenames do not exist on market data providers.
 */
export function isSyncableWyckoffAsset(workspaceKey: string, symbol: string): boolean {
  if (!symbol || !symbol.trim()) return false;
  if (workspaceKey.startsWith('CSV_')) return false;
  return true;
}

export function inferAssetClassForWyckoffSymbol(symbol: string): AssetClass {
  const upper = symbol.trim().toUpperCase();
  if (upper.startsWith('^')) return 'Índice';
  if (upper.endsWith('-USD') || BINANCE_QUOTES.some((q) => upper.endsWith(q))) return 'Cripto';
  if (upper.endsWith('=F')) return 'Materia Prima';
  return 'Acción';
}
