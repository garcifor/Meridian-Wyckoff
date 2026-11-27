export function formatPrice(
  value: number | null | undefined,
  currency = 'USD',
  forcedDecimals?: number
): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const decimals =
    forcedDecimals !== undefined
      ? forcedDecimals
      : Math.abs(value) > 0 && Math.abs(value) < 2
      ? 4
      : 2;
  const absFormatted = new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(value));

  if (currency === '%') {
    const sign = value < 0 ? '-' : '';
    return `${sign}${absFormatted}%`;
  }

  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CHF: 'CHF ',
    DKK: 'kr ',
    PTS: '',
    IDX: '',
  };
  const prefix = symbolMap[currency] ?? `${currency} `;
  const sign = value < 0 ? '-' : '';
  return `${sign}${prefix}${absFormatted}`;
}

export function formatNumber(value: number | null | undefined, decimals = 2): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return new Intl.NumberFormat('es-ES', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

export function formatCompactCurrency(value: number | null | undefined, currency = 'USD'): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const abs = Math.abs(value);
  const symbolMap: Record<string, string> = {
    USD: '$',
    EUR: '€',
    GBP: '£',
    JPY: '¥',
    CHF: 'CHF ',
    DKK: 'kr ',
  };
  const prefix = symbolMap[currency] ?? `${currency} `;
  const sign = value < 0 ? '-' : '';
  if (abs >= 1e12) return `${sign}${prefix}${formatNumber(abs / 1e12, 2)} B`;
  if (abs >= 1e9) return `${sign}${prefix}${formatNumber(abs / 1e9, 2)} MM`;
  if (abs >= 1e6) return `${sign}${prefix}${formatNumber(abs / 1e6, 2)} M`;
  return `${sign}${prefix}${formatNumber(abs, 0)}`;
}

export function formatVolume(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  if (value >= 1e9) return `${formatNumber(value / 1e9, 2)}B`;
  if (value >= 1e6) return `${formatNumber(value / 1e6, 2)}M`;
  if (value >= 1e3) return `${formatNumber(value / 1e3, 1)}K`;
  return formatNumber(value, 0);
}

export function formatPercent(value: number | null | undefined, signed = true): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  const prefix = signed && value > 0 ? '+' : '';
  return `${prefix}${formatNumber(value, 2)}%`;
}

const KNOWN_BOND_ETF_TICKERS = new Set([
  'TLT',
  'BND',
  'AGG',
  'LQD',
  'IEF',
  'SHY',
  'HYG',
  'JNK',
  'MBB',
  'TIP',
  'SCHP',
  'VCSH',
  'VCIT',
  'VGSH',
  'VGIT',
  'VGLT',
  'BNDX',
  'EUNH.DE',
  'EUN5.DE',
  'ERNX.DE',
  'EUNA.DE',
  'AGGH.DE',
  'XEON.DE',
  'VGOV.DE',
  'VUTY.DE',
  'IBTM.L',
  'DTLA.L',
  'IEAC.L',
  'SYBM.DE',
]);

const NON_DIRECT_BOND_RE =
  /\b(ETF|UCITS|ISHARES|VANGUARD|SPDR|XTRACKERS|AMUNDI|LYXOR|WISDOMTREE|INVESCO|PIMCO|ETC|ETN|FUTURO|FUTURE)\b/i;

export interface BondQuoteLike {
  assetClass?: string | null;
  quoteUnit?: 'PCT' | 'CURRENCY' | string | null;
  ticker?: string | null;
  name?: string | null;
  currency?: string | null;
}

export function isDirectBondQuotedInPercent(asset?: BondQuoteLike | null): boolean {
  if (!asset) return false;
  if (asset.quoteUnit === 'PCT') return true;
  if (asset.quoteUnit === 'CURRENCY') return false;
  if (asset.assetClass !== 'Bono') return false;
  if (asset.currency === '%') return false;
  const upperTicker = (asset.ticker || '').trim().toUpperCase();
  if (!upperTicker) return true;
  if (upperTicker.endsWith('=F')) return false;
  if (KNOWN_BOND_ETF_TICKERS.has(upperTicker)) return false;
  const label = `${upperTicker} ${asset.name || ''}`;
  if (NON_DIRECT_BOND_RE.test(label)) return false;
  return true;
}

export function formatAssetPrice(
  value: number | null | undefined,
  asset?: BondQuoteLike | null,
  forcedDecimals?: number
): string {
  if (isDirectBondQuotedInPercent(asset)) {
    return formatPrice(value, '%', forcedDecimals);
  }
  return formatPrice(value, asset?.currency || 'USD', forcedDecimals);
}

export function computeBondCurrentYieldPct(
  couponPct: number | null | undefined,
  pricePct: number | null | undefined
): number | null {
  if (
    couponPct === null ||
    couponPct === undefined ||
    pricePct === null ||
    pricePct === undefined ||
    !Number.isFinite(couponPct) ||
    !Number.isFinite(pricePct) ||
    pricePct <= 0 ||
    couponPct < 0
  ) {
    return null;
  }
  return Number(((couponPct / pricePct) * 100).toFixed(2));
}

export function resolveAssetYieldPct(asset?: {
  assetClass?: string | null;
  quoteUnit?: 'PCT' | 'CURRENCY' | string | null;
  ticker?: string | null;
  name?: string | null;
  currency?: string | null;
  price?: number | null;
  currentYieldPct?: number | null;
  yieldToMaturityPct?: number | null;
  couponPct?: number | null;
  fundamentals?: {
    dividendYield?: number | null;
    currentYieldPct?: number | null;
    yieldToMaturityPct?: number | null;
    couponPct?: number | null;
  } | null;
} | null): number | null {
  if (!asset) return null;
  const f = asset.fundamentals;
  const explicitCurrent = f?.currentYieldPct ?? asset.currentYieldPct;
  if (typeof explicitCurrent === 'number' && Number.isFinite(explicitCurrent) && explicitCurrent >= 0) {
    return Number(explicitCurrent.toFixed(2));
  }
  if (isDirectBondQuotedInPercent(asset)) {
    const computed = computeBondCurrentYieldPct(
      f?.couponPct ?? asset.couponPct,
      asset.price
    );
    if (computed !== null) return computed;
  }
  const ytm = f?.yieldToMaturityPct ?? asset.yieldToMaturityPct;
  if (typeof ytm === 'number' && Number.isFinite(ytm) && ytm >= 0) {
    return Number(ytm.toFixed(2));
  }
  const div = f?.dividendYield;
  if (typeof div === 'number' && Number.isFinite(div) && div >= 0) {
    return Number(div.toFixed(2));
  }
  return null;
}

