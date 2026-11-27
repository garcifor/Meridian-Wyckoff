import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import {
  ASSET_GROUPS,
  BROKER_PLATFORMS,
  buildAssetProfileFromCandidate,
  deduplicateMarketCandidates,
  DISCOVER_ASSET_CLASS_OPTIONS,
  filterDiscoverableAssets,
  getBrokerLiveQueryPlan,
  getGroupLiveQueryPlan,
  inferDiscoverAssetClass,
  isAssetAlreadyInList,
  isSameAssetIdentity,
  mergeLiveQuoteIntoCandidate,
  mergeNewCustomAssetsWithoutDuplicates,
  yahooQuoteToDiscoverCandidate,
} from './catalog';
import { findCuratedEquivalentsInMarket, inferWorldMarketFilterForAsset, matchesWorldMarketFilter } from '../../utils/worldMarkets';

test('worldMarkets filters classify international exchanges accurately', () => {
  const sabadell = {
    ticker: 'SAB.MC',
    country: 'España',
    region: 'Europa' as const,
    assetClass: 'Acción' as const,
    exchange: 'BME Madrid',
  };
  const vodafone = {
    ticker: 'VOD.L',
    country: 'Reino Unido',
    region: 'Europa' as const,
    assetClass: 'Acción' as const,
    exchange: 'LSE Londres',
  };
  const nikkei = {
    ticker: '^N225',
    country: 'Japón',
    region: 'Asia-Pacífico' as const,
    assetClass: 'Índice' as const,
    exchange: 'TSE Tokio',
  };

  assert.equal(matchesWorldMarketFilter(sabadell, 'es'), true);
  assert.equal(matchesWorldMarketFilter(sabadell, 'uk'), false);
  assert.equal(matchesWorldMarketFilter(vodafone, 'uk'), true);
  assert.equal(matchesWorldMarketFilter(vodafone, 'es'), false);
  assert.equal(matchesWorldMarketFilter(nikkei, 'jp'), true);
  assert.equal(matchesWorldMarketFilter(nikkei, 'indices'), true);
  assert.equal(inferWorldMarketFilterForAsset(sabadell), 'es');
  assert.equal(inferWorldMarketFilterForAsset(vodafone), 'uk');
  assert.equal(inferWorldMarketFilterForAsset(nikkei), 'jp');
});

test('findCuratedEquivalentsInMarket suggests direct cross-listings, sector peers, and market benchmarks', () => {
  const apple = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const sabadell = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'SAB.MC')!;

  // AAPL in US market has no mismatch -> empty equivalents
  assert.deepEqual(findCuratedEquivalentsInMarket(apple, 'us', GLOBAL_ASSET_CATALOG), []);

  // AAPL viewed under Germany ('de') resolves direct listing APC.DE plus DAX benchmark
  const appleInDe = findCuratedEquivalentsInMarket(apple, 'de', GLOBAL_ASSET_CATALOG);
  assert.ok(appleInDe.length >= 2);
  assert.equal(appleInDe[0].ticker, 'APC.DE');
  assert.equal(appleInDe[0].equivalenceType, 'direct_listing');
  assert.ok(appleInDe.some((c) => c.equivalenceType === 'market_benchmark' && c.ticker === '^GDAXI'));

  // SAB.MC viewed under UK ('uk') falls back to banking sector peer (HSBA.L) and FTSE 100 benchmark
  const sabadellInUk = findCuratedEquivalentsInMarket(sabadell, 'uk', GLOBAL_ASSET_CATALOG);
  assert.ok(sabadellInUk.some((c) => c.equivalenceType === 'sector_peer' && c.ticker === 'HSBA.L'));
  assert.ok(sabadellInUk.some((c) => c.equivalenceType === 'market_benchmark' && c.ticker === '^FTSE'));
});

test('brokerCatalog includes Trade Republic, MyInvestor, major brokers, and Vanguard/iShares collective packs across asset classes', () => {
  const tr = BROKER_PLATFORMS.find((b) => b.id === 'trade-republic');
  const my = BROKER_PLATFORMS.find((b) => b.id === 'myinvestor');
  assert.ok(tr && tr.featured);
  assert.ok(my && my.featured);
  assert.ok(BROKER_PLATFORMS.some((b) => b.id === 'degiro'));
  assert.ok(BROKER_PLATFORMS.some((b) => b.id === 'interactive-brokers'));
  assert.ok(BROKER_PLATFORMS.some((b) => b.id === 'xtb'));
  assert.ok(BROKER_PLATFORMS.some((b) => b.id === 'renta4'));

  // Trade Republic covers Acciones, ETFs, Bonos, Cripto
  const trClasses = new Set(tr.assets.map((a) => a.assetClass));
  assert.ok(trClasses.has('ETF'));
  assert.ok(trClasses.has('Acción'));
  assert.ok(trClasses.has('Bono'));
  assert.ok(trClasses.has('Cripto'));

  // MyInvestor covers Fondos de Inversión, ETFs, Acciones
  const myClasses = new Set(my.assets.map((a) => a.assetClass));
  assert.ok(myClasses.has('Fondo de Inversión'));
  assert.ok(myClasses.has('ETF'));

  // Collective packs include Vanguard & iShares
  assert.ok(ASSET_GROUPS.some((g) => g.id === 'vanguard' && g.assets.length >= 8));
  assert.ok(ASSET_GROUPS.some((g) => g.id === 'ishares' && g.assets.length >= 6));
  assert.ok(DISCOVER_ASSET_CLASS_OPTIONS.some((o) => o.id === 'Fondo de Inversión'));
});

test('filterDiscoverableAssets filters accurately by assetClass and query/ISIN', () => {
  const vanguard = ASSET_GROUPS.find((g) => g.id === 'vanguard')!;
  const fundsOnly = filterDiscoverableAssets(vanguard.assets, 'Fondo de Inversión', '');
  assert.ok(fundsOnly.length >= 3);
  assert.ok(fundsOnly.every((a) => a.assetClass === 'Fondo de Inversión'));

  const byIsin = filterDiscoverableAssets(vanguard.assets, 'ETF', 'IE00BK5BQT80');
  assert.equal(byIsin.length, 1);
  assert.equal(byIsin[0].ticker, 'VWCE.DE');

  const myInvestor = BROKER_PLATFORMS.find((b) => b.id === 'myinvestor')!;
  const myBondsOrCrypto = filterDiscoverableAssets(myInvestor.assets, 'Fondo de Inversión', 'Vanguard');
  assert.ok(myBondsOrCrypto.length >= 1);
});

test('brokerCatalog deduplicates by ticker and ISIN+exchange while preserving cross-exchange listings', () => {
  const candidates = [
    {
      ticker: 'vwce.de',
      isin: 'IE00BK5BQT80',
      name: 'Vanguard FTSE All-World',
      exchange: 'XETRA Fráncfort',
      country: 'Europa',
      region: 'Europa' as const,
      currency: 'EUR',
      sector: 'ETF Global',
      assetClass: 'ETF' as const,
    },
    {
      // Same ticker duplicate
      ticker: 'VWCE.DE',
      isin: 'IE00BK5BQT80',
      name: 'Vanguard FTSE All-World Dup',
      exchange: 'XETRA Fráncfort',
      country: 'Europa',
      region: 'Europa' as const,
      currency: 'EUR',
      sector: 'ETF Global',
      assetClass: 'ETF' as const,
    },
    {
      // Different ticker, same ISIN & same exchange -> duplicate
      ticker: 'VWCE_ALT.DE',
      isin: 'IE00BK5BQT80',
      name: 'Vanguard FTSE All-World Same Venue',
      exchange: 'XETRA Fráncfort',
      country: 'Europa',
      region: 'Europa' as const,
      currency: 'EUR',
      sector: 'ETF Global',
      assetClass: 'ETF' as const,
    },
    {
      // Same ISIN but different exchange & different ticker -> valid cross-listing
      ticker: 'VWRA.L',
      isin: 'IE00BK5BQT80',
      name: 'Vanguard FTSE All-World USD (LSE)',
      exchange: 'Bolsa de Londres (LSE)',
      country: 'Reino Unido',
      region: 'Europa' as const,
      currency: 'USD',
      sector: 'ETF Global',
      assetClass: 'ETF' as const,
    },
  ];

  const deduped = deduplicateMarketCandidates(candidates);
  assert.equal(deduped.length, 2);
  assert.deepEqual(
    deduped.map((c) => c.ticker),
    ['VWCE.DE', 'VWRA.L']
  );

  assert.equal(
    isSameAssetIdentity(
      { ticker: 'IWDA.AS', isin: 'IE00B4L5Y983', exchange: 'Euronext Ámsterdam' },
      { ticker: 'EUNL.DE', isin: 'IE00B4L5Y983', exchange: 'XETRA Fráncfort' }
    ),
    false
  );
  assert.equal(
    isAssetAlreadyInList(
      { ticker: 'aapl', isin: 'US0378331005', exchange: 'NASDAQ' },
      GLOBAL_ASSET_CATALOG
    ),
    true
  );
});

test('buildAssetProfileFromCandidate and mergeNewCustomAssetsWithoutDuplicates preserve live quotes and prevent duplicates', () => {
  const liveProfile = buildAssetProfileFromCandidate({
    ticker: 'vwce.de',
    isin: 'IE00BK5BQT80',
    name: 'Vanguard FTSE All-World UCITS ETF',
    exchange: 'XETRA Fráncfort',
    country: 'Irlanda / Europa',
    region: 'Europa',
    currency: 'EUR',
    sector: 'ETF Renta Variable Global',
    assetClass: 'ETF',
    providerHint: 'Trade Republic',
    terPct: 0.22,
    price: 132.45,
    previousClose: 130.0,
    source: 'live',
  });

  assert.equal(liveProfile.ticker, 'VWCE.DE');
  assert.equal(liveProfile.price, 132.45);
  assert.equal(liveProfile.dataSource, 'live');
  assert.ok(liveProfile.description.includes('Trade Republic'));
  assert.ok(liveProfile.description.includes('0.22%'));

  const existingCustom = [liveProfile];
  const aaplFromCatalog = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const newProfile = buildAssetProfileFromCandidate({
    ticker: 'EUNL.DE',
    isin: 'IE00B4L5Y983',
    name: 'iShares Core MSCI World UCITS ETF',
    exchange: 'XETRA Fráncfort',
    country: 'Irlanda / Europa',
    region: 'Global',
    currency: 'EUR',
    sector: 'ETF Renta Variable Global',
    assetClass: 'ETF',
    price: 104.2,
    source: 'live',
  });

  const merged = mergeNewCustomAssetsWithoutDuplicates({
    allExistingAssets: [...existingCustom, aaplFromCatalog],
    existingCustomAssets: existingCustom,
    incomingProfiles: [
      liveProfile, // duplicate of existing custom
      { ...aaplFromCatalog }, // duplicate of global catalog
      newProfile, // genuinely new
      { ...newProfile }, // duplicate inside incoming batch
    ],
  });

  assert.equal(merged.added.length, 1);
  assert.equal(merged.added[0].ticker, 'EUNL.DE');
  assert.equal(merged.skippedCount, 3);
  assert.equal(merged.nextCustomAssets.length, 2);
});

test('broker live query plans and Yahoo screener quote mappers produce rich full-universe candidates', () => {
  const trPlan = getBrokerLiveQueryPlan('trade-republic', 'Todos');
  assert.ok(trPlan.screenerQueries.length >= 3);
  assert.ok(trPlan.screenerQueries.some((q) => q.quoteType === 'ETF' && q.size >= 150));
  assert.ok(trPlan.screenerQueries.some((q) => q.quoteType === 'EQUITY' && q.size >= 150));
  assert.ok(trPlan.screenerQueries.some((q) => q.quoteType === 'CRYPTOCURRENCY'));

  const myFundsPlan = getBrokerLiveQueryPlan('myinvestor', 'Fondo de Inversión');
  assert.ok(myFundsPlan.screenerQueries.every((q) => q.quoteType === 'MUTUALFUND'));
  assert.ok(myFundsPlan.searchTerms.some((t) => t.includes('Vanguard')));

  const vanguardGroup = getGroupLiveQueryPlan('vanguard', 'Todos');
  assert.ok(vanguardGroup.searchTerms.length >= 2);

  assert.equal(
    inferDiscoverAssetClass('EUN5.DE', 'ETF', 'iShares Core EUR Govt Bond UCITS ETF'),
    'Bono'
  );
  assert.equal(
    inferDiscoverAssetClass('VWCE.DE', 'ETF', 'Vanguard FTSE All-World UCITS ETF'),
    'ETF'
  );
  assert.equal(
    inferDiscoverAssetClass('0P00000RQC.F', 'MUTUALFUND', 'Vanguard Global Stock Index'),
    'Fondo de Inversión'
  );

  const mapped = yahooQuoteToDiscoverCandidate(
    {
      symbol: 'SPYI.DE',
      shortName: 'SPDR MSCI ACWI IMI UCITS ETF',
      quoteType: 'ETF',
      exchange: 'GER',
      currency: 'EUR',
      regularMarketPrice: 222.45,
      regularMarketPreviousClose: 225.0,
      regularMarketChangePercent: -1.13,
      netExpenseRatio: 0.17,
    },
    'Trade Republic'
  );
  assert.ok(mapped);
  assert.equal(mapped.ticker, 'SPYI.DE');
  assert.equal(mapped.assetClass, 'ETF');
  assert.equal(mapped.exchange, 'XETRA Fráncfort');
  assert.equal(mapped.currency, 'EUR');
  assert.equal(mapped.terPct, 0.17);
  assert.equal(mapped.source, 'live');

  const invalid = yahooQuoteToDiscoverCandidate({ symbol: 'BAD', regularMarketPrice: 0 });
  assert.equal(invalid, null);

  const enriched = mergeLiveQuoteIntoCandidate(
    {
      ticker: 'VWCE.DE',
      isin: 'IE00BK5BQT80',
      name: 'Vanguard FTSE All-World',
      exchange: 'XETRA Fráncfort',
      country: 'Alemania',
      region: 'Europa',
      currency: 'EUR',
      sector: 'ETF Global',
      assetClass: 'ETF',
    },
    {
      symbol: 'VWCE.DE',
      regularMarketPrice: 162.5,
      regularMarketPreviousClose: 160.0,
      currency: 'EUR',
    },
    '2026-11-20T15:30:00.000Z'
  );
  assert.equal(enriched.price, 162.5);
  assert.equal(enriched.change, 2.5);
  assert.equal(enriched.source, 'live');
});

test('brokerCatalog includes sovereign and corporate bonds and isolates Bond vs ETF query plans', () => {
  const bondPack = ASSET_GROUPS.find((g) => g.id === 'bonos-estados-empresas');
  assert.ok(bondPack && bondPack.assets.length >= 15);
  assert.ok(bondPack.assets.some((a) => a.country === 'España' && a.assetClass === 'Bono'));
  assert.ok(bondPack.assets.some((a) => a.name.includes('Apple') && a.assetClass === 'Bono'));
  assert.ok(bondPack.assets.some((a) => a.name.includes('Telefónica') && a.assetClass === 'Bono'));

  const tr = BROKER_PLATFORMS.find((b) => b.id === 'trade-republic')!;
  const trBonds = tr.assets.filter((a) => a.assetClass === 'Bono');
  assert.ok(trBonds.length >= 10);

  // Filtering by 'Bono' must NOT issue equity ETF screeners, and must include TVC sovereign & Onvista bond terms
  const bondPlan = getBrokerLiveQueryPlan('trade-republic', 'Bono');
  assert.equal(
    bondPlan.screenerQueries.some((q) => q.quoteType === 'ETF' && q.forceAssetClass === 'ETF'),
    false
  );
  assert.ok((bondPlan.tvcSovereignTickers ?? []).includes('TVC:ES10'));
  assert.ok((bondPlan.bondSearchTerms ?? []).includes('Apple'));
  assert.ok((bondPlan.bondSearchTerms ?? []).includes('Bundesanleihe'));

  // ISIN and TVC sovereign ticker class inference
  assert.equal(inferDiscoverAssetClass('TVC:ES10', 'INDEX', 'Spain 10Y'), 'Bono');
  assert.equal(inferDiscoverAssetClass('XS3103696087', 'BOND', 'Telefonica Emisiones 3.7%'), 'Bono');
});
