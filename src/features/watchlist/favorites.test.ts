import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_FAVORITES, GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import {
  classifyFavoriteScope,
  countPreferredFavorites,
  filterFavoritesList,
  isAssetFavorite,
  isAssetPreferred,
  mergeFavoritesFromAssets,
  mergeSeedFavorites,
  toggleFavoritePreferred,
  togglePreferredFavoriteAsset,
} from '../../utils/favorites';

test('favorites preferred marking, scope classification, seed merging, and filtering work deterministically', () => {
  const initialCount = countPreferredFavorites(DEFAULT_FAVORITES);
  assert.ok(initialCount >= 5);

  // Toggle preferred on an unmarked Spanish company (ACS.MC)
  const acsBefore = DEFAULT_FAVORITES.find((f) => f.ticker === 'ACS.MC')!;
  assert.equal(Boolean(acsBefore.isPreferred), false);

  const afterToggle = toggleFavoritePreferred(DEFAULT_FAVORITES, 'acs.mc');
  const acsAfter = afterToggle.find((f) => f.ticker === 'ACS.MC')!;
  assert.equal(acsAfter.isPreferred, true);
  assert.equal(countPreferredFavorites(afterToggle), initialCount + 1);

  // Filter only preferred
  const onlyPref = filterFavoritesList(afterToggle, { onlyPreferred: true });
  assert.equal(onlyPref.length, initialCount + 1);
  assert.ok(onlyPref.every((f) => f.isPreferred === true));
  assert.ok(onlyPref.some((f) => f.ticker === 'ACS.MC'));

  // Scope classification & combined filtering
  assert.equal(classifyFavoriteScope(acsAfter), 'spain');
  assert.equal(classifyFavoriteScope(afterToggle.find((f) => f.ticker === '^IBEX')!), 'indices');
  assert.equal(classifyFavoriteScope(afterToggle.find((f) => f.ticker === 'AAPL')!), 'international');

  const spainPreferred = filterFavoritesList(afterToggle, {
    onlyPreferred: true,
    scope: 'spain',
  });
  assert.ok(spainPreferred.length >= 2);
  assert.ok(spainPreferred.every((f) => classifyFavoriteScope(f) === 'spain' && f.isPreferred));

  const indicesOnly = filterFavoritesList(afterToggle, { scope: 'indices', query: 'IBEX' });
  assert.equal(indicesOnly.length, 1);
  assert.equal(indicesOnly[0].ticker, '^IBEX');

  // Seed merging preserves user's custom notes and preferred status without duplication
  const existingSubset = [
    { ...acsAfter, notes: 'Nota personalizada usuario', isPreferred: true },
  ];
  const merged = mergeSeedFavorites(existingSubset, DEFAULT_FAVORITES);
  assert.equal(merged.length, DEFAULT_FAVORITES.length);
  const preservedAcs = merged.find((f) => f.ticker === 'ACS.MC')!;
  assert.equal(preservedAcs.notes, 'Nota personalizada usuario');
  assert.equal(preservedAcs.isPreferred, true);
});

test('togglePreferredFavoriteAsset stars existing unmarked favorites, unstars marked ones, and adds new assets already starred', () => {
  const es10y = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ES10Y')!;
  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;

  // 1. Existing favorite without star (ES10Y) gets marked with isPreferred: true without duplicating
  const beforeEs10y = DEFAULT_FAVORITES.find((f) => f.ticker === 'ES10Y')!;
  assert.equal(Boolean(beforeEs10y.isPreferred), false);

  const afterMarkEs10y = togglePreferredFavoriteAsset(DEFAULT_FAVORITES, es10y);
  assert.equal(afterMarkEs10y.length, DEFAULT_FAVORITES.length);
  assert.equal(afterMarkEs10y.find((f) => f.ticker === 'ES10Y')?.isPreferred, true);

  // 2. Existing starred favorite (AAPL) gets unmarked (stays in favorites with isPreferred: false)
  const afterUnmarkAapl = togglePreferredFavoriteAsset(afterMarkEs10y, aapl);
  assert.equal(afterUnmarkAapl.length, DEFAULT_FAVORITES.length);
  assert.equal(afterUnmarkAapl.find((f) => f.ticker === 'AAPL')?.isPreferred, false);

  // 3. Asset not yet in favorites list gets added and immediately marked with isPreferred: true
  const withoutEs10y = DEFAULT_FAVORITES.filter((f) => f.ticker !== 'ES10Y');
  const afterAddNew = togglePreferredFavoriteAsset(withoutEs10y, es10y, '2026-11-19T12:00:00.000Z');
  assert.equal(afterAddNew.length, withoutEs10y.length + 1);
  const addedEs10y = afterAddNew.find((f) => f.ticker === 'ES10Y')!;
  assert.equal(addedEs10y.isPreferred, true);
  assert.equal(addedEs10y.addedAt, '2026-11-19T12:00:00.000Z');
});

test('unified preferred star helpers keep favorites synchronized and deduplicated across views', () => {
  const baseFavs = DEFAULT_FAVORITES.slice(0, 3).map((f) => ({
    ...f,
    isPreferred: false,
  }));
  const firstTicker = baseFavs[0].ticker;

  assert.equal(isAssetFavorite(baseFavs, firstTicker.toLowerCase()), true);
  assert.equal(isAssetPreferred(baseFavs, firstTicker), false);

  const toggled = togglePreferredFavoriteAsset(baseFavs, {
    ...baseFavs[0],
  });
  assert.equal(isAssetPreferred(toggled, firstTicker), true);
  assert.equal(countPreferredFavorites(toggled), 1);

  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const batchMerged = mergeFavoritesFromAssets(
    toggled,
    [
      { ...baseFavs[0] }, // already present
      { ...baseFavs[1] }, // already present, should get isPreferred=true
      aapl, // new, or if in baseFavs, starred
    ],
    { markPreferred: true, nowIso: '2026-11-20T10:00:00.000Z' }
  );

  // No duplicate tickers
  const uniqueTickers = new Set(batchMerged.map((f) => f.ticker.toUpperCase()));
  assert.equal(uniqueTickers.size, batchMerged.length);
  assert.equal(isAssetPreferred(batchMerged, baseFavs[1].ticker), true);
  assert.equal(isAssetPreferred(batchMerged, 'AAPL'), true);
});
