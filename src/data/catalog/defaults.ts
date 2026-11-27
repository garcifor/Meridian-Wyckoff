import type { AssetProfile, FavoriteAsset, PriceAlert } from '../../types/market';
import { buildAssetFromSeed, type AssetSeed } from './builders';
import { ASIA_LATAM_SEEDS } from './seeds/asiaLatam';
import { BONDS_SEEDS } from './seeds/bonds';
import { ETFS_AND_INDICES_SEEDS, ETFS_EXTRA_SEEDS } from './seeds/etfsAndIndices';
import { FUNDS_SEEDS } from './seeds/funds';
import { FX_COMMODITIES_CRYPTO_SEEDS } from './seeds/fxCommoditiesCrypto';
import { GLOBAL_LEADERS_SEEDS } from './seeds/globalLeaders';
import { IBEX35_EXTRA_SEEDS } from './seeds/ibex35Extra';
import { NORTH_AMERICA_SEEDS } from './seeds/northAmerica';
import { SPAIN_AND_EURO_SEEDS } from './seeds/spainAndEuro';

const ASSET_SEEDS: AssetSeed[] = [
  ...NORTH_AMERICA_SEEDS,
  ...SPAIN_AND_EURO_SEEDS,
  ...ASIA_LATAM_SEEDS,
  ...IBEX35_EXTRA_SEEDS,
  ...GLOBAL_LEADERS_SEEDS,
  ...ETFS_AND_INDICES_SEEDS,
  ...FX_COMMODITIES_CRYPTO_SEEDS,
  ...ETFS_EXTRA_SEEDS,
  ...BONDS_SEEDS,
  ...FUNDS_SEEDS,
];

export const GLOBAL_ASSET_CATALOG: AssetProfile[] = ASSET_SEEDS.map((s) =>
  buildAssetFromSeed(s, 'catalog')
);

const PREFERRED_DEFAULT_TICKERS = new Set([
  'AAPL',
  'ITX.MC',
  'ASML.AS',
  'NVDA',
  'MSFT',
  'SAN.MC',
  'IBE.MC',
  '^IBEX',
  '^GSPC',
  'IWDA.AS',
]);

const DEFAULT_FAVORITE_NOTES: Record<string, string> = {
  AAPL: 'Seguimiento margen bruto de servicios y soporte SMA50',
  'ITX.MC': 'Líder consumo europeo, fuerte generación de caja libre',
  'ASML.AS': 'Monopolio EUV · Vigilar RSI < 35 para acumulación',
  'IWDA.AS': 'Posición estructural global',
  '^IBEX': 'Referencia principal renta variable española',
  '^GSPC': 'Referencia principal EE. UU. (500 mayores empresas)',
  'SAN.MC': 'Banca internacional diversificada y dividendo creciente',
  'IBE.MC': 'Referente europeo en redes eléctricas y renovables',
  ES10Y: 'Referencia rentabilidad soberana española a 10 años',
  BESTINT: 'Fondo value internacional de referencia en España',
};

export const DEFAULT_FAVORITES: FavoriteAsset[] = GLOBAL_ASSET_CATALOG.map((asset, index) => ({
  isin: asset.isin,
  ticker: asset.ticker,
  name: asset.name,
  exchange: asset.exchange,
  country: asset.country,
  region: asset.region,
  currency: asset.currency,
  assetClass: asset.assetClass,
  sector: asset.sector,
  addedAt: new Date(Date.UTC(2026, 9, 1 + (index % 28), 9, 0, 0)).toISOString(),
  ...(DEFAULT_FAVORITE_NOTES[asset.ticker] ? { notes: DEFAULT_FAVORITE_NOTES[asset.ticker] } : {}),
  isPreferred: PREFERRED_DEFAULT_TICKERS.has(asset.ticker.toUpperCase()),
}));

export const DEFAULT_ALERTS: PriceAlert[] = [
  {
    id: 'al-seed-1',
    assetTicker: 'AAPL',
    assetIsin: 'US0378331005',
    assetName: 'Apple Inc.',
    currency: 'USD',
    condition: 'price_above',
    threshold: 235.0,
    frequency: 'once',
    status: 'active',
    note: 'Ruptura de resistencia técnica trimestral',
    createdAt: '2026-11-10T10:00:00.000Z',
  },
  {
    id: 'al-seed-2',
    assetTicker: 'ITX.MC',
    assetIsin: 'ES0148396007',
    assetName: 'Industria de Diseño Textil (Inditex)',
    currency: 'EUR',
    condition: 'rsi_below',
    threshold: 35,
    frequency: 'recurring',
    status: 'active',
    note: 'Zona de sobreventa para entrada escalonada',
    createdAt: '2026-11-12T12:20:00.000Z',
  },
  {
    id: 'al-seed-3',
    assetTicker: 'ASML.AS',
    assetIsin: 'NL0010273215',
    assetName: 'ASML Holding N.V.',
    currency: 'EUR',
    condition: 'pe_below',
    threshold: 32,
    frequency: 'once',
    status: 'active',
    note: 'Múltiplo PER atractivo respecto a media histórica',
    createdAt: '2026-11-14T09:15:00.000Z',
  },
];

