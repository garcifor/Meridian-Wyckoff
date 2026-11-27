import type {
  AssetClass,
  AssetProfile,
  MarketEquivalentCandidate,
  Region,
} from '../types/market';

export type WorldMarketFilterId =
  | 'all'
  | 'us'
  | 'es'
  | 'de'
  | 'fr'
  | 'nl'
  | 'uk'
  | 'ch'
  | 'jp'
  | 'hk'
  | 'latam'
  | 'indices'
  | 'fx'
  | 'commodities'
  | 'crypto';

export interface WorldMarketBenchmark {
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  assetClass: AssetClass;
  sector: string;
  isin?: string;
}

export interface WorldMarketOption {
  id: WorldMarketFilterId;
  label: string;
  shortLabel: string;
  benchmarks: WorldMarketBenchmark[];
}

export const WORLD_MARKET_OPTIONS: WorldMarketOption[] = [
  {
    id: 'all',
    label: 'Todos los mercados (Mercado nativo)',
    shortLabel: 'Global',
    benchmarks: [],
  },
  {
    id: 'us',
    label: 'EE. UU. (NASDAQ / NYSE)',
    shortLabel: 'EE. UU.',
    benchmarks: [
      { ticker: '^GSPC', name: 'S&P 500 Index', exchange: 'NYSE / S&P', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '^IXIC', name: 'NASDAQ Composite', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Índice', sector: 'Índice Tecnológico' },
      { ticker: 'JPM', name: 'JPMorgan Chase & Co.', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Banca y Finanzas' },
    ],
  },
  {
    id: 'es',
    label: 'España (BME Madrid / IBEX)',
    shortLabel: 'España BME',
    benchmarks: [
      { ticker: '^IBEX', name: 'IBEX 35 Index', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'SAB.MC', name: 'Banco de Sabadell, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', isin: 'ES0113860A34' },
      { ticker: 'SAN.MC', name: 'Banco Santander, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', isin: 'ES0113900J37' },
      { ticker: 'ITX.MC', name: 'Industria de Diseño Textil (Inditex)', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Consumo Discrecional', isin: 'ES0148396007' },
      { ticker: 'AMS.MC', name: 'Amadeus IT Group, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología y Software', isin: 'ES0109067019' },
    ],
  },
  {
    id: 'de',
    label: 'Alemania (XETRA / Fráncfort)',
    shortLabel: 'Alemania XETRA',
    benchmarks: [
      { ticker: '^GDAXI', name: 'DAX 40 Performance Index', exchange: 'XETRA', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'SAP.DE', name: 'SAP SE', exchange: 'XETRA', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología y Software', isin: 'DE0007164600' },
      { ticker: 'SIE.DE', name: 'Siemens AG', exchange: 'XETRA', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Industria y Automatización', isin: 'DE0007236101' },
      { ticker: 'DBK.DE', name: 'Deutsche Bank AG', exchange: 'XETRA', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', isin: 'DE0005140008' },
    ],
  },
  {
    id: 'fr',
    label: 'Francia (Euronext París / CAC 40)',
    shortLabel: 'Francia',
    benchmarks: [
      { ticker: '^FCHI', name: 'CAC 40 Index', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'MC.PA', name: 'LVMH Moët Hennessy Louis Vuitton', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Lujo y Consumo', isin: 'FR0000121014' },
      { ticker: 'AIR.PA', name: 'Airbus SE', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Aeroespacial', isin: 'NL0000235190' },
      { ticker: 'BNP.PA', name: 'BNP Paribas SA', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', isin: 'FR0000131104' },
    ],
  },
  {
    id: 'nl',
    label: 'Países Bajos (Euronext Ámsterdam)',
    shortLabel: 'Ámsterdam',
    benchmarks: [
      { ticker: '^AEX', name: 'AEX Index Ámsterdam', exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'ASML.AS', name: 'ASML Holding N.V.', exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Semiconductores', isin: 'NL0010273215' },
      { ticker: 'INGA.AS', name: 'ING Groep N.V.', exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', isin: 'NL0011821202' },
    ],
  },
  {
    id: 'uk',
    label: 'Reino Unido (LSE Londres / FTSE)',
    shortLabel: 'Reino Unido LSE',
    benchmarks: [
      { ticker: '^FTSE', name: 'FTSE 100 Index', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'HSBA.L', name: 'HSBC Holdings plc', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Acción', sector: 'Banca', isin: 'GB0005405286' },
      { ticker: 'VOD.L', name: 'Vodafone Group Plc', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Acción', sector: 'Telecomunicaciones', isin: 'GB00BH4HKS39' },
      { ticker: 'AZN.L', name: 'AstraZeneca PLC', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Acción', sector: 'Salud y Farmacia', isin: 'GB0009895292' },
    ],
  },
  {
    id: 'ch',
    label: 'Suiza (SIX Swiss / SMI)',
    shortLabel: 'Suiza SIX',
    benchmarks: [
      { ticker: '^SSMI', name: 'SMI Swiss Market Index', exchange: 'SIX Swiss', country: 'Suiza', region: 'Europa', currency: 'CHF', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'NESN.SW', name: 'Nestlé S.A.', exchange: 'SIX Swiss', country: 'Suiza', region: 'Europa', currency: 'CHF', assetClass: 'Acción', sector: 'Consumo Básico', isin: 'CH0038863350' },
      { ticker: 'UBSG.SW', name: 'UBS Group AG', exchange: 'SIX Swiss', country: 'Suiza', region: 'Europa', currency: 'CHF', assetClass: 'Acción', sector: 'Banca', isin: 'CH0244767585' },
    ],
  },
  {
    id: 'jp',
    label: 'Japón (TSE Tokio / Nikkei)',
    shortLabel: 'Japón TSE',
    benchmarks: [
      { ticker: '^N225', name: 'Nikkei 225 Index', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '7203.T', name: 'Toyota Motor Corporation', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Acción', sector: 'Automoción', isin: 'JP3633400001' },
      { ticker: '6758.T', name: 'Sony Group Corporation', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Acción', sector: 'Tecnología y Consumo' },
      { ticker: '8306.T', name: 'Mitsubishi UFJ Financial Group', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Acción', sector: 'Banca' },
    ],
  },
  {
    id: 'hk',
    label: 'Hong Kong / China (HKEX)',
    shortLabel: 'Hong Kong',
    benchmarks: [
      { ticker: '^HSI', name: 'Hang Seng Index', exchange: 'HKEX Hong Kong', country: 'Hong Kong', region: 'Asia-Pacífico', currency: 'HKD', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '9988.HK', name: 'Alibaba Group Holding Ltd.', exchange: 'HKEX Hong Kong', country: 'Hong Kong', region: 'Asia-Pacífico', currency: 'HKD', assetClass: 'Acción', sector: 'Tecnología y Comercio' },
      { ticker: '0700.HK', name: 'Tencent Holdings Limited', exchange: 'HKEX Hong Kong', country: 'Hong Kong', region: 'Asia-Pacífico', currency: 'HKD', assetClass: 'Acción', sector: 'Tecnología y Software' },
    ],
  },
  {
    id: 'latam',
    label: 'Latinoamérica (Brasil B3 / México BMV)',
    shortLabel: 'Latam',
    benchmarks: [
      { ticker: '^BVSP', name: 'IBOVESPA Brasil', exchange: 'B3 São Paulo', country: 'Brasil', region: 'Latinoamérica', currency: 'BRL', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: 'PETR4.SA', name: 'Petróleo Brasileiro S.A. (Petrobras)', exchange: 'B3 São Paulo', country: 'Brasil', region: 'Latinoamérica', currency: 'BRL', assetClass: 'Acción', sector: 'Energía' },
      { ticker: 'VALE3.SA', name: 'Vale S.A.', exchange: 'B3 São Paulo', country: 'Brasil', region: 'Latinoamérica', currency: 'BRL', assetClass: 'Acción', sector: 'Minería y Metales' },
      { ticker: 'AMXB.MX', name: 'América Móvil S.A.B. de C.V.', exchange: 'BMV México', country: 'México', region: 'Latinoamérica', currency: 'MXN', assetClass: 'Acción', sector: 'Telecomunicaciones' },
    ],
  },
  {
    id: 'indices',
    label: 'Índices Bursátiles Mundiales',
    shortLabel: 'Índices',
    benchmarks: [
      { ticker: '^GSPC', name: 'S&P 500 Index', exchange: 'NYSE / S&P', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '^IBEX', name: 'IBEX 35 Index', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '^GDAXI', name: 'DAX 40 Index', exchange: 'XETRA', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '^FTSE', name: 'FTSE 100 Index', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Índice', sector: 'Índice Bursátil' },
      { ticker: '^N225', name: 'Nikkei 225 Index', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Índice', sector: 'Índice Bursátil' },
    ],
  },
  {
    id: 'fx',
    label: 'Divisas Internacionales (Forex)',
    shortLabel: 'Divisas',
    benchmarks: [
      { ticker: 'EURUSD=X', name: 'EUR / USD', exchange: 'Forex FX', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Divisa', sector: 'Mercado de Divisas' },
      { ticker: 'GBPUSD=X', name: 'GBP / USD', exchange: 'Forex FX', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Divisa', sector: 'Mercado de Divisas' },
      { ticker: 'USDJPY=X', name: 'USD / JPY', exchange: 'Forex FX', country: 'Global', region: 'Global', currency: 'JPY', assetClass: 'Divisa', sector: 'Mercado de Divisas' },
    ],
  },
  {
    id: 'commodities',
    label: 'Materias Primas (COMEX / NYMEX)',
    shortLabel: 'Mat. Primas',
    benchmarks: [
      { ticker: 'GC=F', name: 'Oro Futuro (COMEX)', exchange: 'COMEX / CME', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Materia Prima', sector: 'Metales Preciosos' },
      { ticker: 'SI=F', name: 'Plata (Silver Futures)', exchange: 'COMEX', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Materia Prima', sector: 'Metales Preciosos' },
      { ticker: 'CL=F', name: 'Petróleo WTI (NYMEX)', exchange: 'NYMEX', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Materia Prima', sector: 'Energía' },
    ],
  },
  {
    id: 'crypto',
    label: 'Criptoactivos Globales 24/7',
    shortLabel: 'Cripto',
    benchmarks: [
      { ticker: 'BTC-USD', name: 'Bitcoin / USD', exchange: 'Cripto Spot', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Cripto', sector: 'Activos Digitales' },
      { ticker: 'BTC-EUR', name: 'Bitcoin / EUR', exchange: 'Cripto Spot EUR', country: 'Europa', region: 'Europa', currency: 'EUR', assetClass: 'Cripto', sector: 'Activos Digitales' },
      { ticker: 'ETH-USD', name: 'Ethereum / USD', exchange: 'Cripto Spot', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Cripto', sector: 'Activos Digitales' },
      { ticker: 'ETH-EUR', name: 'Ethereum / EUR', exchange: 'Cripto Spot EUR', country: 'Europa', region: 'Europa', currency: 'EUR', assetClass: 'Cripto', sector: 'Activos Digitales' },
    ],
  },
];

interface CrossListingEntry {
  market: WorldMarketFilterId;
  ticker: string;
  name: string;
  exchange: string;
  country: string;
  region: Region;
  currency: string;
  assetClass: AssetClass;
  sector: string;
  reason: string;
}

const CROSS_LISTING_GROUPS: CrossListingEntry[][] = [
  [
    { market: 'us', ticker: 'AAPL', name: 'Apple Inc.', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Tecnología de Consumo', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'APC.DE', name: 'Apple Inc. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología de Consumo', reason: 'Cotización directa de Apple en XETRA (EUR)' },
    { market: 'latam', ticker: 'AAPL34.SA', name: 'Apple Inc. BDR (B3)', exchange: 'B3 São Paulo', country: 'Brasil', region: 'Latinoamérica', currency: 'BRL', assetClass: 'Acción', sector: 'Tecnología de Consumo', reason: 'BDR oficial de Apple en Brasil (BRL)' },
  ],
  [
    { market: 'us', ticker: 'NVDA', name: 'NVIDIA Corporation', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Semiconductores', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'NVD.DE', name: 'NVIDIA Corp. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Semiconductores', reason: 'Cotización directa de NVIDIA en XETRA (EUR)' },
  ],
  [
    { market: 'us', ticker: 'MSFT', name: 'Microsoft Corporation', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Software y Nube', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'MSF.DE', name: 'Microsoft Corp. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Software y Nube', reason: 'Cotización directa de Microsoft en XETRA (EUR)' },
  ],
  [
    { market: 'us', ticker: 'GOOGL', name: 'Alphabet Inc.', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Tecnología y Publicidad', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'ABEA.DE', name: 'Alphabet Inc. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología y Publicidad', reason: 'Cotización directa de Alphabet en XETRA (EUR)' },
  ],
  [
    { market: 'us', ticker: 'AMZN', name: 'Amazon.com, Inc.', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Comercio y Nube', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'AMZ.DE', name: 'Amazon.com (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Comercio y Nube', reason: 'Cotización directa de Amazon en XETRA (EUR)' },
  ],
  [
    { market: 'us', ticker: 'TSLA', name: 'Tesla, Inc.', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Automoción Eléctrica', reason: 'Cotización principal en NASDAQ (USD)' },
    { market: 'de', ticker: 'TL0.DE', name: 'Tesla, Inc. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Automoción Eléctrica', reason: 'Cotización directa de Tesla en XETRA (EUR)' },
  ],
  [
    { market: 'es', ticker: 'ITX.MC', name: 'Inditex (BME Madrid)', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Consumo Discrecional', reason: 'Cotización principal en BME Madrid (EUR)' },
    { market: 'de', ticker: 'IXD1.DE', name: 'Inditex S.A. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Consumo Discrecional', reason: 'Cotización directa de Inditex en XETRA (EUR)' },
    { market: 'us', ticker: 'IDEXY', name: 'Inditex ADR (EE. UU.)', exchange: 'EE. UU. OTC', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Consumo Discrecional', reason: 'ADR de Inditex negociado en EE. UU. (USD)' },
    { market: 'latam', ticker: 'ITXN.MX', name: 'Inditex (BMV México)', exchange: 'BMV México', country: 'México', region: 'Latinoamérica', currency: 'MXN', assetClass: 'Acción', sector: 'Consumo Discrecional', reason: 'SIC de Inditex en Bolsa Mexicana (MXN)' },
  ],
  [
    { market: 'es', ticker: 'SAN.MC', name: 'Banco Santander, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', reason: 'Cotización principal en BME Madrid (EUR)' },
    { market: 'us', ticker: 'SAN', name: 'Banco Santander ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Banca', reason: 'ADR oficial de Banco Santander en NYSE (USD)' },
    { market: 'uk', ticker: 'BNC.L', name: 'Banco Santander (LSE Londres)', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Acción', sector: 'Banca', reason: 'Cotización de Banco Santander en Londres (GBP)' },
    { market: 'latam', ticker: 'SANB11.SA', name: 'Santander Brasil (B3)', exchange: 'B3 São Paulo', country: 'Brasil', region: 'Latinoamérica', currency: 'BRL', assetClass: 'Acción', sector: 'Banca', reason: 'Filial cotizada en B3 Brasil (BRL)' },
  ],
  [
    { market: 'es', ticker: 'BBVA.MC', name: 'BBVA (BME Madrid)', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Banca', reason: 'Cotización principal en BME Madrid (EUR)' },
    { market: 'us', ticker: 'BBVA', name: 'BBVA ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Banca', reason: 'ADR oficial de BBVA en NYSE (USD)' },
  ],
  [
    { market: 'es', ticker: 'IBE.MC', name: 'Iberdrola, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Utilities y Energía', reason: 'Cotización principal en BME Madrid (EUR)' },
    { market: 'us', ticker: 'IBDRY', name: 'Iberdrola ADR (EE. UU.)', exchange: 'EE. UU. OTC', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Utilities y Energía', reason: 'ADR de Iberdrola negociado en EE. UU. (USD)' },
    { market: 'de', ticker: 'IBE5.F', name: 'Iberdrola (Fráncfort)', exchange: 'Börse Frankfurt', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Utilities y Energía', reason: 'Cotización directa de Iberdrola en Fráncfort (EUR)' },
    { market: 'latam', ticker: 'IBEN.MX', name: 'Iberdrola (BMV México)', exchange: 'BMV México', country: 'México', region: 'Latinoamérica', currency: 'MXN', assetClass: 'Acción', sector: 'Utilities y Energía', reason: 'Listada en Bolsa Mexicana (MXN)' },
  ],
  [
    { market: 'es', ticker: 'TEF.MC', name: 'Telefónica, S.A.', exchange: 'BME Madrid', country: 'España', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Telecomunicaciones', reason: 'Cotización principal en BME Madrid (EUR)' },
    { market: 'us', ticker: 'TEF', name: 'Telefónica ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Telecomunicaciones', reason: 'ADR oficial de Telefónica en NYSE (USD)' },
    { market: 'de', ticker: 'TNE5.DE', name: 'Telefónica (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Telecomunicaciones', reason: 'Cotización de Telefónica en XETRA (EUR)' },
  ],
  [
    { market: 'nl', ticker: 'ASML.AS', name: 'ASML Holding N.V. (Ámsterdam)', exchange: 'Euronext Ámsterdam', country: 'Países Bajos', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Semiconductores', reason: 'Cotización principal en Ámsterdam (EUR)' },
    { market: 'us', ticker: 'ASML', name: 'ASML Holding N.V. (NASDAQ)', exchange: 'NASDAQ', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Semiconductores', reason: 'Cotización ADR oficial de ASML en NASDAQ (USD)' },
    { market: 'de', ticker: 'ASME.DE', name: 'ASML Holding N.V. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Semiconductores', reason: 'Cotización directa de ASML en XETRA (EUR)' },
  ],
  [
    { market: 'fr', ticker: 'AIR.PA', name: 'Airbus SE (París)', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Aeroespacial', reason: 'Cotización principal en Euronext París (EUR)' },
    { market: 'de', ticker: 'AIR.DE', name: 'Airbus SE (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Aeroespacial', reason: 'Cotización directa de Airbus en XETRA (EUR)' },
    { market: 'us', ticker: 'EADSY', name: 'Airbus SE ADR (EE. UU.)', exchange: 'EE. UU. OTC', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Aeroespacial', reason: 'ADR de Airbus en EE. UU. (USD)' },
  ],
  [
    { market: 'fr', ticker: 'MC.PA', name: 'LVMH (Euronext París)', exchange: 'Euronext París', country: 'Francia', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Lujo y Consumo', reason: 'Cotización principal en Euronext París (EUR)' },
    { market: 'de', ticker: 'MOH.DE', name: 'LVMH SE (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Lujo y Consumo', reason: 'Cotización directa de LVMH en XETRA (EUR)' },
    { market: 'us', ticker: 'LVMUY', name: 'LVMH ADR (EE. UU.)', exchange: 'EE. UU. OTC', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Lujo y Consumo', reason: 'ADR de LVMH negociado en EE. UU. (USD)' },
  ],
  [
    { market: 'de', ticker: 'SAP.DE', name: 'SAP SE (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología y Software', reason: 'Cotización principal en XETRA (EUR)' },
    { market: 'us', ticker: 'SAP', name: 'SAP SE ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Tecnología y Software', reason: 'ADR oficial de SAP en NYSE (USD)' },
  ],
  [
    { market: 'ch', ticker: 'NESN.SW', name: 'Nestlé S.A. (SIX Swiss)', exchange: 'SIX Swiss', country: 'Suiza', region: 'Europa', currency: 'CHF', assetClass: 'Acción', sector: 'Consumo Básico', reason: 'Cotización principal en Zúrich (CHF)' },
    { market: 'us', ticker: 'NSRGY', name: 'Nestlé ADR (EE. UU.)', exchange: 'EE. UU. OTC', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Consumo Básico', reason: 'ADR de Nestlé en EE. UU. (USD)' },
    { market: 'de', ticker: 'NESR.DE', name: 'Nestlé S.A. (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Consumo Básico', reason: 'Cotización de Nestlé en XETRA (EUR)' },
  ],
  [
    { market: 'jp', ticker: '7203.T', name: 'Toyota Motor (TSE Tokio)', exchange: 'TSE Tokio', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Acción', sector: 'Automoción', reason: 'Cotización principal en Bolsa de Tokio (JPY)' },
    { market: 'us', ticker: 'TM', name: 'Toyota Motor ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Automoción', reason: 'ADR oficial de Toyota en NYSE (USD)' },
    { market: 'uk', ticker: 'TYT.L', name: 'Toyota Motor (LSE Londres)', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Acción', sector: 'Automoción', reason: 'Cotización de Toyota en Londres (GBP)' },
    { market: 'de', ticker: 'TOM.F', name: 'Toyota Motor (Fráncfort)', exchange: 'Börse Frankfurt', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Automoción', reason: 'Cotización de Toyota en Fráncfort (EUR)' },
  ],
  [
    { market: 'hk', ticker: '9988.HK', name: 'Alibaba Group (HKEX)', exchange: 'HKEX Hong Kong', country: 'Hong Kong', region: 'Asia-Pacífico', currency: 'HKD', assetClass: 'Acción', sector: 'Tecnología y Comercio', reason: 'Cotización principal en Hong Kong (HKD)' },
    { market: 'us', ticker: 'BABA', name: 'Alibaba Group ADR (NYSE)', exchange: 'NYSE', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Acción', sector: 'Tecnología y Comercio', reason: 'ADR oficial de Alibaba en NYSE (USD)' },
    { market: 'de', ticker: 'AHLA.DE', name: 'Alibaba Group (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'Acción', sector: 'Tecnología y Comercio', reason: 'Cotización de Alibaba en XETRA (EUR)' },
  ],
  [
    { market: 'us', ticker: 'BTC-USD', name: 'Bitcoin / USD', exchange: 'Cripto Spot USD', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Cripto', sector: 'Activos Digitales', reason: 'Par Bitcoin frente a Dólar (USD)' },
    { market: 'es', ticker: 'BTC-EUR', name: 'Bitcoin / EUR (Europa)', exchange: 'Cripto Spot EUR', country: 'Europa', region: 'Europa', currency: 'EUR', assetClass: 'Cripto', sector: 'Activos Digitales', reason: 'Par equivalente de Bitcoin en Euros (EUR)' },
    { market: 'de', ticker: 'BTC-EUR', name: 'Bitcoin / EUR (Europa)', exchange: 'Cripto Spot EUR', country: 'Europa', region: 'Europa', currency: 'EUR', assetClass: 'Cripto', sector: 'Activos Digitales', reason: 'Par equivalente de Bitcoin en Euros (EUR)' },
    { market: 'uk', ticker: 'BTC-GBP', name: 'Bitcoin / GBP (Reino Unido)', exchange: 'Cripto Spot GBP', country: 'Reino Unido', region: 'Europa', currency: 'GBP', assetClass: 'Cripto', sector: 'Activos Digitales', reason: 'Par equivalente de Bitcoin en Libras (GBP)' },
    { market: 'jp', ticker: 'BTC-JPY', name: 'Bitcoin / JPY (Japón)', exchange: 'Cripto Spot JPY', country: 'Japón', region: 'Asia-Pacífico', currency: 'JPY', assetClass: 'Cripto', sector: 'Activos Digitales', reason: 'Par equivalente de Bitcoin en Yenes (JPY)' },
  ],
  [
    { market: 'commodities', ticker: 'GC=F', name: 'Oro Futuro (COMEX)', exchange: 'COMEX / CME', country: 'Global', region: 'Global', currency: 'USD', assetClass: 'Materia Prima', sector: 'Metales Preciosos', reason: 'Futuro de referencia en COMEX (USD)' },
    { market: 'us', ticker: 'GLD', name: 'SPDR Gold Shares ETF (NYSE)', exchange: 'NYSE Arca', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'ETF', sector: 'Metales Preciosos', reason: 'ETF físico equivalente del Oro en EE. UU.' },
    { market: 'uk', ticker: 'SGLD.L', name: 'Invesco Physical Gold ETC (LSE)', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'USD', assetClass: 'ETF', sector: 'Metales Preciosos', reason: 'ETC físico equivalente del Oro en Londres' },
    { market: 'de', ticker: '4GLD.DE', name: 'Xetra-Gold ETC (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'ETF', sector: 'Metales Preciosos', reason: 'ETC físico equivalente del Oro en Alemania (EUR)' },
  ],
  [
    { market: 'us', ticker: '^GSPC', name: 'S&P 500 Index', exchange: 'NYSE / S&P', country: 'Estados Unidos', region: 'Norteamérica', currency: 'USD', assetClass: 'Índice', sector: 'Índice Bursátil', reason: 'Índice principal de EE. UU.' },
    { market: 'uk', ticker: 'CSPX.L', name: 'iShares Core S&P 500 UCITS (LSE)', exchange: 'LSE Londres', country: 'Reino Unido', region: 'Europa', currency: 'USD', assetClass: 'ETF', sector: 'Índice Bursátil', reason: 'ETF UCITS réplica del S&P 500 en Londres' },
    { market: 'de', ticker: 'SXR8.DE', name: 'iShares Core S&P 500 UCITS (XETRA)', exchange: 'XETRA Fráncfort', country: 'Alemania', region: 'Europa', currency: 'EUR', assetClass: 'ETF', sector: 'Índice Bursátil', reason: 'ETF réplica del S&P 500 en Alemania (EUR)' },
  ],
];

export function matchesWorldMarketFilter(
  asset: Pick<AssetProfile, 'ticker' | 'country' | 'region' | 'assetClass' | 'exchange'>,
  filterId: WorldMarketFilterId
): boolean {
  if (filterId === 'all') return true;
  const upper = asset.ticker.toUpperCase();
  const country = asset.country.toLowerCase();
  const exch = asset.exchange.toLowerCase();

  switch (filterId) {
    case 'us':
      return (
        country.includes('estados unidos') ||
        exch.includes('nasdaq') ||
        exch.includes('nyse') ||
        exch.includes('ee. uu.')
      );
    case 'es':
      return country.includes('españa') || upper.endsWith('.MC') || exch.includes('madrid') || upper === '^IBEX';
    case 'de':
      return (
        country.includes('alemania') ||
        upper.endsWith('.DE') ||
        upper.endsWith('.F') ||
        exch.includes('xetra') ||
        exch.includes('frankfurt') ||
        exch.includes('fráncfort') ||
        upper === '^GDAXI'
      );
    case 'fr':
      return country.includes('francia') || upper.endsWith('.PA') || exch.includes('parís') || upper === '^FCHI';
    case 'nl':
      return country.includes('países bajos') || upper.endsWith('.AS') || exch.includes('ámsterdam') || upper === '^AEX';
    case 'uk':
      return (
        country.includes('reino unido') ||
        upper.endsWith('.L') ||
        upper === '^FTSE' ||
        exch.includes('londres') ||
        exch.includes('lse')
      );
    case 'ch':
      return country.includes('suiza') || upper.endsWith('.SW') || exch.includes('swiss') || upper === '^SSMI';
    case 'jp':
      return country.includes('japón') || upper.endsWith('.T') || upper === '^N225' || exch.includes('tokio');
    case 'hk':
      return (
        country.includes('hong kong') ||
        country.includes('china') ||
        upper.endsWith('.HK') ||
        upper.endsWith('.SS') ||
        upper === '^HSI'
      );
    case 'latam':
      return asset.region === 'Latinoamérica' || upper.endsWith('.SA') || upper.endsWith('.MX');
    case 'indices':
      return asset.assetClass === 'Índice' || (upper.startsWith('^') && asset.assetClass !== 'Bono');
    case 'fx':
      return asset.assetClass === 'Divisa' || upper.endsWith('=X');
    case 'commodities':
      return (
        asset.assetClass === 'Materia Prima' ||
        (upper.endsWith('=F') && asset.assetClass !== 'Bono')
      );
    case 'crypto':
      return (
        asset.assetClass === 'Cripto' ||
        upper.endsWith('-USD') ||
        upper.endsWith('-EUR') ||
        upper.endsWith('-GBP') ||
        upper.endsWith('-JPY')
      );
    default:
      return true;
  }
}

export function inferWorldMarketFilterForAsset(
  asset: Pick<AssetProfile, 'ticker' | 'country' | 'region' | 'assetClass' | 'exchange'>
): WorldMarketFilterId {
  if (matchesWorldMarketFilter(asset, 'fx')) return 'fx';
  if (matchesWorldMarketFilter(asset, 'commodities')) return 'commodities';
  if (matchesWorldMarketFilter(asset, 'es')) return 'es';
  if (matchesWorldMarketFilter(asset, 'de')) return 'de';
  if (matchesWorldMarketFilter(asset, 'fr')) return 'fr';
  if (matchesWorldMarketFilter(asset, 'nl')) return 'nl';
  if (matchesWorldMarketFilter(asset, 'uk')) return 'uk';
  if (matchesWorldMarketFilter(asset, 'ch')) return 'ch';
  if (matchesWorldMarketFilter(asset, 'jp')) return 'jp';
  if (matchesWorldMarketFilter(asset, 'hk')) return 'hk';
  if (matchesWorldMarketFilter(asset, 'latam')) return 'latam';
  if (matchesWorldMarketFilter(asset, 'us')) return 'us';
  if (matchesWorldMarketFilter(asset, 'crypto')) return 'crypto';
  if (matchesWorldMarketFilter(asset, 'indices')) return 'indices';
  return 'all';
}

function normalizeSectorBucket(sector: string, assetClass: AssetClass): string {
  const s = sector.toLowerCase();
  if (assetClass === 'Índice') return 'index';
  if (s.includes('banc') || s.includes('finanz') || s.includes('financ') || s.includes('bank')) return 'banking';
  if (
    s.includes('tec') ||
    s.includes('semicond') ||
    s.includes('software') ||
    s.includes('nube')
  ) {
    return 'tech';
  }
  if (s.includes('energ') || s.includes('utilit') || s.includes('petr')) return 'energy';
  if (s.includes('telecom')) return 'telecom';
  if (s.includes('salud') || s.includes('farma')) return 'health';
  if (s.includes('consumo') || s.includes('lujo') || s.includes('autom')) return 'consumer';
  if (s.includes('industr') || s.includes('aero')) return 'industrial';
  return 'general';
}

export function findCuratedEquivalentsInMarket(
  asset: Pick<
    AssetProfile,
    'ticker' | 'name' | 'country' | 'region' | 'assetClass' | 'exchange' | 'sector'
  >,
  targetMarket: WorldMarketFilterId,
  allAssets: AssetProfile[]
): MarketEquivalentCandidate[] {
  if (targetMarket === 'all' || matchesWorldMarketFilter(asset, targetMarket)) {
    return [];
  }

  const results: MarketEquivalentCandidate[] = [];
  const seen = new Set<string>();
  const upperTicker = asset.ticker.toUpperCase();

  // 1. Direct Cross-Listing / ADR / ETF / Currency-pair equivalent
  for (const group of CROSS_LISTING_GROUPS) {
    const matchesAsset = group.some((entry) => entry.ticker.toUpperCase() === upperTicker);
    if (!matchesAsset) continue;
    for (const entry of group) {
      if (entry.market === targetMarket && !seen.has(entry.ticker.toUpperCase())) {
        seen.add(entry.ticker.toUpperCase());
        results.push({
          ticker: entry.ticker,
          name: entry.name,
          exchange: entry.exchange,
          country: entry.country,
          region: entry.region,
          currency: entry.currency,
          sector: entry.sector,
          assetClass: entry.assetClass,
          equivalenceType: 'direct_listing',
          reason: entry.reason,
        });
      }
    }
  }

  // 2. Sector Peer inside targetMarket (from catalog + benchmarks)
  const sourceBucket = normalizeSectorBucket(asset.sector, asset.assetClass);
  const marketOption = WORLD_MARKET_OPTIONS.find((m) => m.id === targetMarket);
  const pool: WorldMarketBenchmark[] = [
    ...allAssets
      .filter((a) => matchesWorldMarketFilter(a, targetMarket))
      .map((a) => ({
        ticker: a.ticker,
        name: a.name,
        exchange: a.exchange,
        country: a.country,
        region: a.region,
        currency: a.currency,
        assetClass: a.assetClass,
        sector: a.sector,
        isin: a.isin,
      })),
    ...(marketOption?.benchmarks ?? []),
  ];

  const sectorMatch = pool.find(
    (cand) =>
      !seen.has(cand.ticker.toUpperCase()) &&
      cand.assetClass !== 'Índice' &&
      normalizeSectorBucket(cand.sector, cand.assetClass) === sourceBucket
  );
  if (sectorMatch) {
    seen.add(sectorMatch.ticker.toUpperCase());
    results.push({
      ...sectorMatch,
      equivalenceType: 'sector_peer',
      reason: `Equivalente sectorial (${sectorMatch.sector}) en ${marketOption?.shortLabel || targetMarket}`,
    });
  }

  // 3. Benchmark Index / Reference Asset of targetMarket
  const benchmark = pool.find(
    (cand) => !seen.has(cand.ticker.toUpperCase()) && cand.assetClass === 'Índice'
  ) ?? pool.find((cand) => !seen.has(cand.ticker.toUpperCase()));

  if (benchmark) {
    seen.add(benchmark.ticker.toUpperCase());
    results.push({
      ...benchmark,
      equivalenceType: 'market_benchmark',
      reason: `Referencia principal de ${marketOption?.shortLabel || targetMarket}`,
    });
  }

  return results;
}
