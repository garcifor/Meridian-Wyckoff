import test from 'node:test';
import assert from 'node:assert/strict';
import { validateIsin, computeIsinCheckDigit } from '../../utils/isin';
import { DEFAULT_FAVORITES, GLOBAL_ASSET_CATALOG } from './';
import { classifyFavoriteScope, countFavoritesByClass, filterFavoritesList } from '../../utils/favorites';

test('every asset in GLOBAL_ASSET_CATALOG has a valid ISO 6166 ISIN', () => {
  assert.ok(GLOBAL_ASSET_CATALOG.length >= 15);
  for (const asset of GLOBAL_ASSET_CATALOG) {
    const res = validateIsin(asset.isin);
    assert.equal(
      res.valid,
      true,
      `Expected valid ISIN for ${asset.ticker} (${asset.isin}): ${res.error ?? ''}`
    );
  }
});

test('validateIsin accepts valid ISINs and rejects malformed or wrong check digit ISINs', () => {
  assert.equal(validateIsin('US0378331005').valid, true);
  assert.equal(validateIsin('es0148396007').normalized, 'ES0148396007');
  assert.equal(validateIsin('es0148396007').valid, true);
  assert.equal(validateIsin('US0378331009').valid, false);
  assert.equal(validateIsin('INVALID').valid, false);
  assert.equal(validateIsin('').valid, false);
  assert.equal(computeIsinCheckDigit('DE000716460'), 0);
});

test('expanded catalog and DEFAULT_FAVORITES include Spanish, international companies and indices with valid ISINs', () => {
  assert.ok(GLOBAL_ASSET_CATALOG.length >= 50);
  assert.equal(DEFAULT_FAVORITES.length, GLOBAL_ASSET_CATALOG.length);

  for (const asset of GLOBAL_ASSET_CATALOG) {
    const check = validateIsin(asset.isin);
    assert.equal(check.valid, true, `Invalid ISIN for ${asset.ticker}: ${asset.isin} (${check.error})`);
  }

  const tickers = new Set(DEFAULT_FAVORITES.map((f) => f.ticker));
  // Major Spanish companies
  for (const esTicker of ['ITX.MC', 'SAN.MC', 'IBE.MC', 'BBVA.MC', 'SAB.MC', 'CABK.MC', 'ACS.MC', 'CLNX.MC', 'IAG.MC']) {
    assert.ok(tickers.has(esTicker), `Missing Spanish company ${esTicker}`);
  }
  // Major international companies
  for (const intlTicker of ['AAPL', 'MSFT', 'NVDA', 'BRK-B', 'JPM', 'LLY', 'ASML.AS', 'SAP.DE', 'MC.PA', 'NESN.SW', 'AZN.L', '7203.T']) {
    assert.ok(tickers.has(intlTicker), `Missing international company ${intlTicker}`);
  }
  // Major indices
  for (const idxTicker of ['^IBEX', '^GSPC', '^IXIC', '^DJI', '^GDAXI', '^STOXX50E', '^FCHI', '^FTSE', '^N225', '^HSI']) {
    assert.ok(tickers.has(idxTicker), `Missing index ${idxTicker}`);
  }
});

test('catalog includes Bonos and Fondos de Inversión, and favorites filter cleanly by assetClass', () => {
  const classCounts = countFavoritesByClass(DEFAULT_FAVORITES);
  assert.ok(classCounts['Acción'] >= 40);
  assert.ok(classCounts['Índice'] >= 12);
  assert.ok(classCounts['ETF'] >= 4);
  assert.ok(classCounts['Bono'] >= 8);
  assert.ok(classCounts['Fondo de Inversión'] >= 8);
  assert.ok(classCounts['Divisa'] >= 1);
  assert.ok(classCounts['Materia Prima'] >= 1);
  assert.ok(classCounts['Cripto'] >= 1);

  // Bond yield indices (^TNX) stay in Spain/International scope rather than equity indices scope
  const tnx = DEFAULT_FAVORITES.find((f) => f.ticker === '^TNX')!;
  assert.equal(tnx.assetClass, 'Bono');
  assert.equal(classifyFavoriteScope(tnx), 'international');

  const es10y = DEFAULT_FAVORITES.find((f) => f.ticker === 'ES10Y')!;
  assert.equal(es10y.assetClass, 'Bono');
  assert.equal(classifyFavoriteScope(es10y), 'spain');

  const bestinver = DEFAULT_FAVORITES.find((f) => f.ticker === 'BESTINT')!;
  assert.equal(bestinver.assetClass, 'Fondo de Inversión');
  assert.equal(classifyFavoriteScope(bestinver), 'spain');

  // Filter by each asset class
  const onlyBonds = filterFavoritesList(DEFAULT_FAVORITES, { assetClass: 'Bono' });
  assert.equal(onlyBonds.length, classCounts['Bono']);
  assert.ok(onlyBonds.every((f) => f.assetClass === 'Bono'));

  const onlyFunds = filterFavoritesList(DEFAULT_FAVORITES, { assetClass: 'Fondo de Inversión' });
  assert.equal(onlyFunds.length, classCounts['Fondo de Inversión']);
  assert.ok(onlyFunds.every((f) => f.assetClass === 'Fondo de Inversión'));

  const onlyEtfs = filterFavoritesList(DEFAULT_FAVORITES, { assetClass: 'ETF' });
  assert.equal(onlyEtfs.length, classCounts['ETF']);
  assert.ok(onlyEtfs.every((f) => f.assetClass === 'ETF'));

  const onlyIndices = filterFavoritesList(DEFAULT_FAVORITES, { assetClass: 'Índice' });
  assert.equal(onlyIndices.length, classCounts['Índice']);
  assert.ok(onlyIndices.every((f) => f.assetClass === 'Índice'));

  // Combined filter: Spain + Fondos de Inversión
  const spanishFunds = filterFavoritesList(DEFAULT_FAVORITES, {
    scope: 'spain',
    assetClass: 'Fondo de Inversión',
  });
  assert.ok(spanishFunds.length >= 3);
  assert.ok(spanishFunds.some((f) => f.ticker === 'BESTINT'));
  assert.ok(spanishFunds.some((f) => f.ticker === 'COBASSEL'));
  assert.ok(spanishFunds.some((f) => f.ticker === 'AZVALINT'));
});
