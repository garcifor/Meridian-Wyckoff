import test from 'node:test';
import assert from 'node:assert/strict';
import { GLOBAL_ASSET_CATALOG } from '../../data/catalog';
import {
  buildPortfolioFileName,
  buildRegistryEntryFromProfile,
  evaluatePortfolioAccessStatus,
  mergeCrossDevicePortfolioRegistries,
  normalizeProfileStorage,
  sanitizeFolderSegment,
  summarizePortfolioStorageStatuses,
} from '../../utils/portfolioStorage';
import {
  buildActivePortfolioEvolutionSeries,
  buildFxRatesToBase,
  buildHistoricalPnLEvolutionSeries,
  computePortfolioSummary,
  computePositionAmounts,
  createDefaultPortfolioProfiles,
  DEFAULT_MASTER_PIN,
  detectPortfolioProductCostProfile,
  evaluatePortfolioPosition,
  extractTerFromMacroLabel,
  getCrossFxRate,
  getDefaultHabitualCostsForType,
  isValidFourDigitPin,
  PREFERRED_COMMISSION_CURRENCIES,
  removePortfolioPosition,
  resolveBondCouponPct,
  SUPPORTED_COMMISSION_CURRENCIES,
  sellPortfolioPosition,
  shouldPromptMasterPin,
  shouldPromptPinForProfile,
  verifyMasterPin,
  verifyProfileAccessPin,
  type PortfolioPosition,
  type PortfolioProfile,
} from './engine';
import type { AssetProfile } from '../../types/market';

test('portfolioEngine validates 4-digit PIN/Master code, computes shares vs amount, sells at live price, and simulates totals via checkboxes', () => {
  // 1. PIN & Master code validation
  assert.equal(isValidFourDigitPin('1234'), true);
  assert.equal(isValidFourDigitPin('0000'), true);
  assert.equal(isValidFourDigitPin('123'), false);
  assert.equal(isValidFourDigitPin('abcd'), false);
  assert.equal(shouldPromptPinForProfile('0000'), false);
  assert.equal(shouldPromptPinForProfile('1234'), true);
  assert.equal(shouldPromptPinForProfile('5678'), true);
  assert.equal(verifyProfileAccessPin('1234', '1234', DEFAULT_MASTER_PIN), 'profile_pin');
  assert.equal(verifyProfileAccessPin('0000', '1234', DEFAULT_MASTER_PIN), 'master_pin');
  assert.equal(verifyProfileAccessPin('9999', '1234', DEFAULT_MASTER_PIN), null);

  // 2. Shares vs Amount calculations
  const byShares = computePositionAmounts({ inputMode: 'shares', value: 10, buyPrice: 150 });
  assert.equal(byShares.valid, true);
  assert.equal(byShares.shares, 10);
  assert.equal(byShares.investedAmount, 1500);

  const byAmount = computePositionAmounts({ inputMode: 'amount', value: 3000, buyPrice: 50 });
  assert.equal(byAmount.valid, true);
  assert.equal(byAmount.shares, 60);
  assert.equal(byAmount.investedAmount, 3000);

  assert.equal(computePositionAmounts({ inputMode: 'shares', value: 0, buyPrice: 50 }).valid, false);

  // 3. Summary, Sale at Live Price, Removal from History & Individual Checkboxes
  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const itx = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ITX.MC')!;
  const assetsByTicker = {
    [aapl.ticker.toUpperCase()]: { ...aapl, price: 250 },
    [itx.ticker.toUpperCase()]: { ...itx, price: 50 },
    'EURUSD=X': { ...aapl, ticker: 'EURUSD=X', price: 1.0 }, // 1:1 parity for clean arithmetic verification
  };
  const fxMap = buildFxRatesToBase(Object.values(assetsByTicker), 'EUR');

  const posA: PortfolioPosition = {
    id: 'p1',
    ticker: 'AAPL',
    assetName: aapl.name,
    isin: aapl.isin,
    currency: 'USD',
    assetClass: aapl.assetClass,
    status: 'active',
    inputMode: 'shares',
    shares: 10,
    buyPrice: 200,
    investedAmount: 2000,
    boughtAt: '2026-09-01',
    includedInTotals: true,
  };
  const posB: PortfolioPosition = {
    id: 'p2',
    ticker: 'ITX.MC',
    assetName: itx.name,
    isin: itx.isin,
    currency: 'EUR',
    assetClass: itx.assetClass,
    status: 'active',
    inputMode: 'amount',
    shares: 25,
    buyPrice: 40,
    investedAmount: 1000,
    boughtAt: '2026-10-01',
    includedInTotals: true,
  };

  const sumBothActive = computePortfolioSummary({
    positions: [posA, posB],
    assetsByTicker,
    fxMap,
    baseCurrency: 'EUR',
  });
  assert.equal(sumBothActive.activeTotals.count, 2);
  assert.equal(sumBothActive.activeTotals.invested, 3000);
  assert.equal(sumBothActive.activeTotals.currentValue, 3750); // 10*250 + 25*50
  assert.equal(sumBothActive.activeTotals.pnl, 750);
  assert.equal(sumBothActive.currencyBreakdown.length, 2);

  // Uncheck posA individually -> only posB computes in totals
  const sumOnlyB = computePortfolioSummary({
    positions: [{ ...posA, includedInTotals: false }, posB],
    assetsByTicker,
    fxMap,
    baseCurrency: 'EUR',
  });
  assert.equal(sumOnlyB.activeTotals.count, 1);
  assert.equal(sumOnlyB.activeTotals.invested, 1000);
  assert.equal(sumOnlyB.activeTotals.currentValue, 1250);
  assert.equal(sumOnlyB.activeTotals.pnl, 250);

  // Sell posA using live market price (250) -> moves to soldTotals and realizes +500 profit
  const soldA = sellPortfolioPosition(posA, assetsByTicker.AAPL.price, '2026-11-18');
  assert.equal(soldA.status, 'sold');
  assert.equal(soldA.salePrice, 250);
  assert.equal(soldA.saleAmount, 2500);

  const sumAfterSale = computePortfolioSummary({
    positions: [soldA, posB],
    assetsByTicker,
    fxMap,
    baseCurrency: 'EUR',
  });
  assert.equal(sumAfterSale.activeTotals.count, 1);
  assert.equal(sumAfterSale.activeTotals.pnl, 250);
  assert.equal(sumAfterSale.soldTotals.count, 1);
  assert.equal(sumAfterSale.soldTotals.pnl, 500);
  assert.equal(sumAfterSale.combinedTotals.pnl, 750);

  // Historical P&L & Active Evolution charts build valid series
  const activeSeries = buildActivePortfolioEvolutionSeries({
    evaluatedPositions: sumAfterSale.evaluatedPositions,
    assetsByTicker,
    fxMap,
  });
  assert.ok(activeSeries.length >= 1);
  assert.equal(activeSeries[activeSeries.length - 1].marketValue, 1250);

  const histSeries = buildHistoricalPnLEvolutionSeries({
    evaluatedPositions: sumAfterSale.evaluatedPositions,
    includeActiveUnrealized: true,
  });
  assert.equal(histSeries.length, 2);
  assert.equal(histSeries[0].tradePnL, 500);
  assert.equal(histSeries[1].cumulativePnL, 750);

  // Delete soldA from Histórico -> no longer computes in soldTotals or combinedTotals
  const remaining = removePortfolioPosition([soldA, posB], soldA.id);
  const sumAfterDelete = computePortfolioSummary({
    positions: remaining,
    assetsByTicker,
    fxMap,
    baseCurrency: 'EUR',
  });
  assert.equal(sumAfterDelete.soldTotals.count, 0);
  assert.equal(sumAfterDelete.combinedTotals.invested, 1000);

  // Default seed profiles are valid
  const seeds = createDefaultPortfolioProfiles(GLOBAL_ASSET_CATALOG);
  assert.equal(seeds.length, 2);
  assert.ok(isValidFourDigitPin(seeds[0].pinCode));
  assert.ok(seeds[0].positions.some((p) => p.status === 'active'));
  assert.ok(seeds[0].positions.some((p) => p.status === 'sold'));
});

test('portfolioEngine handles fixed/% commissions, auto-detects ETFs/Bonds/Funds with TER & ongoing costs, and aggregates cost metrics', () => {
  // 1. Fixed vs % purchase commissions + entry fees
  const fixedComm = computePositionAmounts({
    inputMode: 'shares',
    value: 10,
    buyPrice: 100,
    commissionMode: 'fixed',
    commissionValue: 5,
    entryFeePct: 0,
  });
  assert.equal(fixedComm.valid, true);
  assert.equal(fixedComm.grossInvestedAmount, 1000);
  assert.equal(fixedComm.commissionAmount, 5);
  assert.equal(fixedComm.investedAmount, 1005);

  const pctCommWithEntry = computePositionAmounts({
    inputMode: 'amount',
    value: 2000,
    buyPrice: 50,
    commissionMode: 'percent',
    commissionValue: 0.5, // 10 EUR
    entryFeePct: 1.0, // 20 EUR
  });
  assert.equal(pctCommWithEntry.valid, true);
  assert.equal(pctCommWithEntry.shares, 40);
  assert.equal(pctCommWithEntry.grossInvestedAmount, 2000);
  assert.equal(pctCommWithEntry.commissionAmount, 10);
  assert.equal(pctCommWithEntry.entryFeeAmount, 20);
  assert.equal(pctCommWithEntry.totalUpfrontCosts, 30);
  assert.equal(pctCommWithEntry.investedAmount, 2030);

  assert.equal(
    computePositionAmounts({
      inputMode: 'shares',
      value: 10,
      buyPrice: 100,
      commissionMode: 'fixed',
      commissionValue: -1,
    }).valid,
    false
  );

  // 2. TER extraction & automatic ETF / Bond / Fund detection
  assert.equal(extractTerFromMacroLabel('TER 0,20% · Acumulación · Réplica Física'), 0.2);
  assert.equal(extractTerFromMacroLabel('NAV $207,45 · TER 0,015% · Fondo S&P 500'), 0.015);
  assert.equal(extractTerFromMacroLabel('Sin dato de gastos'), null);

  const iwda = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'IWDA.AS')!;
  const detectedEtf = detectPortfolioProductCostProfile({
    ticker: iwda.ticker,
    name: iwda.name,
    assetClass: iwda.assetClass,
    sector: iwda.sector,
    macroLabel: iwda.fundamentals.macroLabel,
  });
  assert.equal(detectedEtf.productType, 'etf');
  assert.equal(detectedEtf.detectionSource, 'auto_class');
  assert.equal(detectedEtf.suggestedTerPct, 0.2);

  const bestint = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'BESTINT')!;
  const detectedFund = detectPortfolioProductCostProfile({
    ticker: bestint.ticker,
    name: bestint.name,
    assetClass: bestint.assetClass,
    sector: bestint.sector,
    macroLabel: bestint.fundamentals.macroLabel,
  });
  assert.equal(detectedFund.productType, 'fund');
  assert.equal(detectedFund.suggestedTerPct, 1.75);

  const es10y = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ES10Y')!;
  const detectedBond = detectPortfolioProductCostProfile({
    ticker: es10y.ticker,
    name: es10y.name,
    assetClass: es10y.assetClass,
    sector: es10y.sector,
    macroLabel: es10y.fundamentals.macroLabel,
  });
  assert.equal(detectedBond.productType, 'bond');
  assert.equal(detectedBond.suggestedCustodyPct, 0.15);
  assert.equal(detectedBond.suggestedEntryFeePct, 0.05);

  const eunh = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'EUNH.DE')!;
  const detectedBondEtf = detectPortfolioProductCostProfile({
    ticker: eunh.ticker,
    name: eunh.name,
    assetClass: eunh.assetClass,
    sector: eunh.sector,
    macroLabel: eunh.fundamentals.macroLabel,
  });
  assert.equal(detectedBondEtf.productType, 'bond');
  assert.equal(detectedBondEtf.suggestedTerPct, 0.07);

  // Heuristic fallback for custom asset with assetClass='Acción'
  const customEtf = detectPortfolioProductCostProfile({
    ticker: 'VUSA.L',
    name: 'Vanguard S&P 500 UCITS ETF',
    assetClass: 'Acción',
  });
  assert.equal(customEtf.productType, 'etf');
  assert.equal(customEtf.detectionSource, 'auto_heuristic');
  assert.equal(customEtf.suggestedTerPct, 0.07);

  // Regular stock is unclassified so user can manually indicate if needed
  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const detectedStock = detectPortfolioProductCostProfile({
    ticker: aapl.ticker,
    name: aapl.name,
    assetClass: aapl.assetClass,
  });
  assert.equal(detectedStock.productType, 'standard');
  assert.equal(detectedStock.detectionSource, 'unclassified');
  assert.equal(getDefaultHabitualCostsForType('etf').terPct, 0.2);
  assert.equal(getDefaultHabitualCostsForType('bond').custodyPct, 0.15);
  assert.equal(getDefaultHabitualCostsForType('fund').terPct, 1.25);

  // 3. Evaluate position & summary with upfront commissions + annual TER & custody over 365 days
  const assetsByTicker = {
    'IWDA.AS': { ...iwda, price: 110 },
    ES10Y: { ...es10y, price: 100 },
  };
  const fxMap = buildFxRatesToBase(Object.values(assetsByTicker), 'EUR');

  const etfPos: PortfolioPosition = {
    id: 'pos-etf-fee',
    ticker: 'IWDA.AS',
    assetName: iwda.name,
    isin: iwda.isin,
    currency: 'EUR',
    assetClass: 'ETF',
    status: 'active',
    inputMode: 'shares',
    shares: 10,
    buyPrice: 100,
    grossInvestedAmount: 1000,
    commissionMode: 'fixed',
    commissionInput: 5,
    commissionAmount: 5,
    entryFeePct: 0,
    entryFeeAmount: 0,
    investedAmount: 1005,
    productCostType: 'etf',
    productDetectionSource: 'auto_class',
    terPct: 0.2,
    custodyPct: 0,
    boughtAt: '2025-11-20',
    includedInTotals: true,
  };

  const bondPos: PortfolioPosition = {
    id: 'pos-bond-fee',
    ticker: 'ES10Y',
    assetName: es10y.name,
    isin: es10y.isin,
    currency: 'EUR',
    assetClass: 'Bono',
    status: 'active',
    inputMode: 'amount',
    shares: 10,
    buyPrice: 100,
    grossInvestedAmount: 1000,
    commissionMode: 'percent',
    commissionInput: 0.2,
    commissionAmount: 2,
    entryFeePct: 0.1,
    entryFeeAmount: 1,
    investedAmount: 1003,
    productCostType: 'bond',
    productDetectionSource: 'auto_class',
    terPct: 0,
    custodyPct: 0.5, // 0.5% annual custody over 365 days on 1003 = 5.015 EUR accrued
    couponPct: 0, // Zero-coupon bond to isolate custody accrual assertion
    boughtAt: '2025-11-20',
    includedInTotals: true,
  };

  const evalEtf = evaluatePortfolioPosition(
    etfPos,
    assetsByTicker['IWDA.AS'],
    fxMap,
    '2026-11-20'
  );
  assert.equal(evalEtf.nativeInvested, 1005);
  assert.equal(evalEtf.nativeCurrentOrSaleValue, 1100);
  assert.equal(evalEtf.nativePnL, 95); // 1100 - 1005
  assert.equal(evalEtf.annualOngoingCostPct, 0.2);
  assert.equal(evalEtf.annualOngoingCostNative, 2.2); // 0.2% of 1100

  const summary = computePortfolioSummary({
    positions: [etfPos, bondPos],
    assetsByTicker,
    fxMap,
    baseCurrency: 'EUR',
    referenceDateIso: '2026-11-20',
  });
  assert.equal(summary.activeTotals.upfrontCosts, 8); // 5 + (2 + 1)
  assert.equal(summary.activeTotals.annualOngoingCost, 7.2); // 2.20 + 5.00
  assert.ok(summary.activeTotals.pnl < 95); // bond accrued custody reduced net PnL
});

test('portfolioEngine converts fixed broker commissions from EUR, USD, or any currency into asset currency cleanly', () => {
  assert.deepEqual([...PREFERRED_COMMISSION_CURRENCIES], ['EUR', 'USD']);
  assert.ok(SUPPORTED_COMMISSION_CURRENCIES.includes('GBP'));
  assert.ok(SUPPORTED_COMMISSION_CURRENCIES.includes('CHF'));

  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const fxMap = buildFxRatesToBase(
    [{ ticker: 'EURUSD=X', price: 1.1 }],
    'EUR'
  );

  // Cross FX rates
  assert.equal(getCrossFxRate('EUR', 'EUR', fxMap), 1);
  assert.equal(getCrossFxRate('EUR', 'USD', fxMap), 1.1);
  assert.ok(Math.abs(getCrossFxRate('USD', 'EUR', fxMap) - 1 / 1.1) < 0.0001);

  // 1) USD asset (AAPL) bought with a 10 EUR fixed broker commission -> 11 USD in asset currency
  const aaplEurComm = computePositionAmounts({
    inputMode: 'shares',
    value: 10,
    buyPrice: 200,
    commissionMode: 'fixed',
    commissionValue: 10,
    commissionCurrency: 'EUR',
    assetCurrency: 'USD',
    fxMap,
  });
  assert.equal(aaplEurComm.valid, true);
  assert.equal(aaplEurComm.commissionCurrency, 'EUR');
  assert.equal(aaplEurComm.commissionOriginalAmount, 10);
  assert.equal(aaplEurComm.commissionFxRateToAsset, 1.1);
  assert.equal(aaplEurComm.commissionAmount, 11);
  assert.equal(aaplEurComm.investedAmount, 2011);

  // 2) EUR asset bought with a 11 USD fixed broker commission -> 10 EUR in asset currency
  const eurAssetUsdComm = computePositionAmounts({
    inputMode: 'amount',
    value: 1000,
    buyPrice: 100,
    commissionMode: 'fixed',
    commissionValue: 11,
    commissionCurrency: 'USD',
    assetCurrency: 'EUR',
    fxMap,
  });
  assert.equal(eurAssetUsdComm.valid, true);
  assert.equal(eurAssetUsdComm.commissionCurrency, 'USD');
  assert.equal(eurAssetUsdComm.commissionOriginalAmount, 11);
  assert.ok(Math.abs(eurAssetUsdComm.commissionAmount - 10) < 0.01);
  assert.ok(Math.abs(eurAssetUsdComm.investedAmount - 1010) < 0.01);

  // 3) EUR asset bought with a 10 GBP fixed broker commission (GBP=1.27 USD, EUR=1.10 USD => 10*1.27/1.10 = 11.5455 EUR)
  const eurAssetGbpComm = computePositionAmounts({
    inputMode: 'shares',
    value: 10,
    buyPrice: 100,
    commissionMode: 'fixed',
    commissionValue: 10,
    commissionCurrency: 'GBP',
    assetCurrency: 'EUR',
    fxMap,
  });
  assert.equal(eurAssetGbpComm.valid, true);
  assert.equal(eurAssetGbpComm.commissionCurrency, 'GBP');
  assert.ok(Math.abs(eurAssetGbpComm.commissionAmount - (10 * 1.27) / 1.1) < 0.02);

  // 4) Round-trip in EUR portfolio summary: 10 EUR commission on AAPL contributes exactly 10 EUR to upfrontCosts
  const pos: PortfolioPosition = {
    id: 'pos-cross-eur',
    ticker: 'AAPL',
    assetName: aapl.name,
    isin: aapl.isin,
    currency: 'USD',
    assetClass: 'Acción',
    status: 'active',
    inputMode: 'shares',
    shares: aaplEurComm.shares,
    buyPrice: 200,
    grossInvestedAmount: aaplEurComm.grossInvestedAmount,
    investedAmount: aaplEurComm.investedAmount,
    commissionMode: 'fixed',
    commissionInput: 10,
    commissionCurrency: aaplEurComm.commissionCurrency,
    commissionFxRateToAsset: aaplEurComm.commissionFxRateToAsset,
    commissionAmount: aaplEurComm.commissionAmount,
    boughtAt: '2026-11-20',
    includedInTotals: true,
  };
  const summaryEur = computePortfolioSummary({
    positions: [pos],
    assetsByTicker: { AAPL: { ...aapl, price: 200 } },
    fxMap,
    baseCurrency: 'EUR',
  });
  assert.equal(summaryEur.activeTotals.upfrontCosts, 10);
});

test('computePortfolioSummary calculates weightPct for active included positions and null for sold or excluded ones', () => {
  const san = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'SAN.MC')!;
  const aapl = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'AAPL')!;
  const fxMap: Record<string, number> = { EUR: 1, USD: 0.9 };

  const activeEur: PortfolioPosition = {
    id: 'w-eur',
    ticker: 'SAN.MC',
    assetName: san.name,
    isin: san.isin,
    currency: 'EUR',
    assetClass: 'Acción',
    status: 'active',
    inputMode: 'shares',
    shares: 100,
    buyPrice: 4,
    investedAmount: 400,
    boughtAt: '2026-01-10',
    includedInTotals: true,
  };
  const activeUsd: PortfolioPosition = {
    id: 'w-usd',
    ticker: 'AAPL',
    assetName: aapl.name,
    isin: aapl.isin,
    currency: 'USD',
    assetClass: 'Acción',
    status: 'active',
    inputMode: 'shares',
    shares: 10,
    buyPrice: 100,
    investedAmount: 1000,
    boughtAt: '2026-01-12',
    includedInTotals: true,
  };
  const soldPos: PortfolioPosition = {
    id: 'w-sold',
    ticker: 'AAPL',
    assetName: aapl.name,
    isin: aapl.isin,
    currency: 'USD',
    assetClass: 'Acción',
    status: 'sold',
    inputMode: 'shares',
    shares: 5,
    buyPrice: 100,
    investedAmount: 500,
    salePrice: 120,
    saleAmount: 600,
    boughtAt: '2025-10-01',
    soldAt: '2026-02-01',
    includedInTotals: true,
  };
  const excludedActive: PortfolioPosition = {
    ...activeEur,
    id: 'w-excl',
    includedInTotals: false,
  };

  // SAN.MC at 5 EUR => 500 EUR (35.71%); AAPL at 100 USD * 0.9 => 900 EUR (64.29%)
  const summary = computePortfolioSummary({
    positions: [activeEur, activeUsd, soldPos, excludedActive],
    assetsByTicker: {
      'SAN.MC': { ...san, price: 5 },
      AAPL: { ...aapl, price: 100 },
    },
    fxMap,
    baseCurrency: 'EUR',
  });

  const wEur = summary.evaluatedPositions.find((p) => p.position.id === 'w-eur')!;
  const wUsd = summary.evaluatedPositions.find((p) => p.position.id === 'w-usd')!;
  const wSold = summary.evaluatedPositions.find((p) => p.position.id === 'w-sold')!;
  const wExcl = summary.evaluatedPositions.find((p) => p.position.id === 'w-excl')!;

  assert.ok(wEur.weightPct !== null && Math.abs(wEur.weightPct - 35.71) < 0.05);
  assert.ok(wUsd.weightPct !== null && Math.abs(wUsd.weightPct - 64.29) < 0.05);
  assert.equal(wSold.weightPct, null);
  assert.equal(wExcl.weightPct, null);
});

test('portfolio 0000 PIN never prompts for tab or profile, while non-0000 master/profile PINs validate cleanly', () => {
  assert.equal(shouldPromptPinForProfile('0000'), false);
  assert.equal(shouldPromptPinForProfile(''), false);
  assert.equal(shouldPromptPinForProfile('1234'), true);
  assert.equal(shouldPromptPinForProfile('5678'), true);

  assert.equal(shouldPromptMasterPin('0000'), false);
  assert.equal(shouldPromptMasterPin(''), false);
  assert.equal(shouldPromptMasterPin('9999'), true);

  assert.equal(verifyMasterPin('9999', '9999'), true);
  assert.equal(verifyMasterPin('0000', '9999'), false);
  assert.equal(verifyMasterPin('999', '9999'), false);

  assert.equal(verifyProfileAccessPin('', '0000', '1111'), null);
  assert.equal(verifyProfileAccessPin('', '1234', '9999'), null);
  assert.equal(verifyProfileAccessPin('1234', '1234', '9999'), 'profile_pin');
  assert.equal(verifyProfileAccessPin('9999', '1234', '9999'), 'master_pin');
  assert.equal(verifyProfileAccessPin('0000', '1234', '0000'), 'master_pin');
});

test('direct bonds enforce nominal-only purchase, % acquisition cost, and valuation with price variation + prorated coupon', () => {
  const es10y = GLOBAL_ASSET_CATALOG.find((a) => a.ticker === 'ES10Y')!;
  const fxMap = buildFxRatesToBase([{ ticker: 'EURUSD=X', price: 1.1 }], 'EUR');

  // 1. Purchase by nominal enforces nominal * (% / 100) even if inputMode='shares' was passed
  const bondCalc = computePositionAmounts({
    inputMode: 'shares',
    value: 1000,
    buyPrice: 95.44,
    commissionMode: 'fixed',
    commissionValue: 0,
    commissionCurrency: 'EUR',
    assetCurrency: 'EUR',
    fxMap,
    isBondPercentQuoted: true,
  });
  assert.equal(bondCalc.valid, true);
  assert.equal(bondCalc.nominalAmount, 1000);
  assert.equal(bondCalc.grossInvestedAmount, 954.4);
  assert.equal(bondCalc.investedAmount, 954.4);
  assert.equal(bondCalc.shares, 10);

  // 2. Valuation after 100 days: 1000 nominal bought at 95% (950 EUR), now at 97% (970 EUR principal), 3.65% coupon -> +10 EUR prorated
  const bondPos: PortfolioPosition = {
    id: 'pos-es-bond-coupon',
    ticker: 'ES10Y',
    assetName: es10y.name,
    isin: es10y.isin,
    currency: 'EUR',
    assetClass: 'Bono',
    status: 'active',
    inputMode: 'amount',
    isBondPercentQuoted: true,
    nominalAmount: 1000,
    couponPct: 3.65,
    shares: 10,
    buyPrice: 95,
    grossInvestedAmount: 950,
    investedAmount: 950,
    commissionMode: 'fixed',
    commissionInput: 0,
    commissionAmount: 0,
    productCostType: 'bond',
    productDetectionSource: 'auto_class',
    terPct: 0,
    custodyPct: 0,
    entryFeePct: 0,
    entryFeeAmount: 0,
    boughtAt: '2026-01-01',
    includedInTotals: true,
  };

  const liveBond: AssetProfile = {
    ...es10y,
    price: 97,
    history: [
      { time: '2026-01-01', open: 95, high: 95.2, low: 94.8, close: 95, volume: 0 },
      { time: '2026-02-20', open: 96, high: 96.3, low: 95.8, close: 96, volume: 0 },
      { time: '2026-04-11', open: 96.8, high: 97.1, low: 96.7, close: 97, volume: 0 },
    ],
  };

  // 2026-01-01 -> 2026-04-11 is exactly 100 days (31 + 28 + 31 + 10 = 100)
  const evaluated = evaluatePortfolioPosition(bondPos, liveBond, fxMap, '2026-04-11');
  assert.equal(evaluated.isBondPercentQuoted, true);
  assert.equal(evaluated.nominalAmount, 1000);
  assert.equal(evaluated.couponPct, 3.65);
  assert.equal(evaluated.daysHeld, 100);
  assert.equal(evaluated.principalMarketValueNative, 970);
  assert.equal(evaluated.annualCouponNative, 36.5);
  assert.equal(evaluated.accruedCouponNative, 10);
  assert.equal(evaluated.nativeCurrentOrSaleValue, 980);
  assert.equal(evaluated.nativePnL, 30);

  // 3. Portfolio summary aggregates accruedCoupon in activeTotals and combinedTotals
  const summary = computePortfolioSummary({
    positions: [bondPos],
    assetsByTicker: { ES10Y: liveBond },
    fxMap,
    baseCurrency: 'EUR',
    referenceDateIso: '2026-04-11',
  });
  assert.equal(summary.activeTotals.invested, 950);
  assert.equal(summary.activeTotals.currentValue, 980);
  assert.equal(summary.activeTotals.accruedCoupon, 10);
  assert.equal(summary.activeTotals.pnl, 30);

  // 4. Active evolution series values bond at nominal * (histClose / 100) + prorated coupon at each date
  const evolution = buildActivePortfolioEvolutionSeries({
    evaluatedPositions: summary.evaluatedPositions,
    assetsByTicker: { ES10Y: liveBond },
    fxMap,
  });
  assert.ok(evolution.length >= 3);
  const midPt = evolution.find((p) => p.date === '2026-02-20');
  assert.ok(midPt, 'Expected evolution point on 2026-02-20');
  // 50 days elapsed (31 in Jan + 19 in Feb = 50): 960 principal + 5 EUR coupon = 965 EUR
  assert.equal(midPt.marketValue, 965);
  assert.equal(midPt.pnl, 15);

  // 5. Selling the bond locks in principal at sale % + prorated coupon up to soldAt
  const soldBond = sellPortfolioPosition(bondPos, 98, '2026-04-11', liveBond);
  assert.equal(soldBond.status, 'sold');
  assert.equal(soldBond.salePrice, 98);
  assert.equal(soldBond.accruedCouponAtSale, 10);
  assert.equal(soldBond.saleAmount, 990); // 1000 * 0.98 + 10 = 990
  const soldEval = evaluatePortfolioPosition(soldBond, liveBond, fxMap, '2026-05-01');
  assert.equal(soldEval.nativeCurrentOrSaleValue, 990);
  assert.equal(soldEval.nativePnL, 40);

  // 6. resolveBondCouponPct extracts coupon from fundamentals, macroLabel, name, or yield fallback
  assert.equal(
    resolveBondCouponPct({
      ...es10y,
      fundamentals: { ...es10y.fundamentals, couponPct: 3.45 },
    }),
    3.45
  );
  assert.equal(
    resolveBondCouponPct({
      ...es10y,
      name: 'Bono del Estado Español 3,25% 2034',
      fundamentals: { ...es10y.fundamentals, couponPct: undefined, macroLabel: 'Cupón 3,25% · Vto 2034' },
    }),
    3.25
  );
  assert.equal(
    resolveBondCouponPct({
      ...es10y,
      name: 'Obligación del Estado 2.80% 2031',
      fundamentals: { ...es10y.fundamentals, couponPct: undefined, macroLabel: 'Soberano' },
    }),
    2.8
  );
});

test('portfolioStorage evaluates all 6 folder accessibility states, merges cross-device Drive & Local registries, and summarizes statuses', () => {
  assert.equal(sanitizeFolderSegment('  Carteras: 2026 / Bonos*? '), 'Carteras 2026 Bonos');
  assert.equal(
    buildPortfolioFileName('Cartera Bonos España', 'prof-1234567890'),
    'meridian-cartera-cartera-bonos-espana-34567890.json'
  );

  const deviceA = { id: 'dev-macbook-a', label: 'macOS · Chrome' };
  const deviceB = { id: 'dev-ipad-b', label: 'iPadOS · Safari' };

  const baseProfile: PortfolioProfile = {
    id: 'prof-drive-1',
    name: 'Cartera Nube Global',
    description: 'Sincronizada en Drive',
    pinCode: '0000',
    baseCurrency: 'EUR',
    createdAt: '2026-11-20T10:00:00.000Z',
    positions: [],
    storage: {
      type: 'drive',
      folderName: 'Inversiones_2026',
      folderPath: 'Google Drive / Inversiones_2026',
      fileName: 'meridian-cartera-nube-1.json',
      driveFolderId: 'drv-folder-1',
      driveFileId: 'drv-file-1',
      ownerDeviceId: deviceA.id,
      ownerDeviceLabel: deviceA.label,
    },
  };

  // 1. Drive accessible when connected and folder check passes
  const driveOk = evaluatePortfolioAccessStatus({
    profile: baseProfile,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: true,
    driveFolderAccessible: true,
  });
  assert.equal(driveOk.status, 'drive_accessible');
  assert.equal(driveOk.accessible, true);
  assert.equal(driveOk.canOpenDirectly, true);

  // 2. Drive needs auth when user is signed out
  const driveAuth = evaluatePortfolioAccessStatus({
    profile: baseProfile,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: false,
  });
  assert.equal(driveAuth.status, 'drive_needs_auth');
  assert.equal(driveAuth.accessible, false);

  // 3. Drive inaccessible when folder is deleted/missing
  const driveMissing = evaluatePortfolioAccessStatus({
    profile: baseProfile,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: true,
    driveFolderAccessible: false,
  });
  assert.equal(driveMissing.status, 'drive_inaccessible');
  assert.equal(driveMissing.accessible, false);

  // 4. Local folder on THIS device -> direct access with distinct local_this_device status
  const localProfileOnA: PortfolioProfile = {
    id: 'prof-local-a',
    name: 'Cartera Privada Mac',
    description: 'Solo local',
    pinCode: '1234',
    baseCurrency: 'EUR',
    createdAt: '2026-11-20T11:00:00.000Z',
    positions: [
      {
        id: 'pos-1',
        ticker: 'AAPL',
        assetName: 'Apple Inc.',
        isin: 'US0378331005',
        currency: 'USD',
        assetClass: 'Acción',
        status: 'active',
        inputMode: 'shares',
        shares: 5,
        buyPrice: 200,
        investedAmount: 1000,
        boughtAt: '2026-11-01',
        includedInTotals: true,
      },
    ],
    storage: {
      type: 'local',
      folderName: 'Mis_Carteras_Mac',
      folderPath: 'Local / Mis_Carteras_Mac',
      fileName: 'meridian-cartera-privada.json',
      localBackend: 'fsa',
      localHandleKey: 'handle-mac-1',
      ownerDeviceId: deviceA.id,
      ownerDeviceLabel: deviceA.label,
    },
  };

  const localSameDevice = evaluatePortfolioAccessStatus({
    profile: localProfileOnA,
    currentDeviceId: deviceA.id,
    currentDeviceLabel: deviceA.label,
    isDriveConnected: false,
    localHandleState: 'granted',
  });
  assert.equal(localSameDevice.status, 'local_this_device');
  assert.equal(localSameDevice.accessible, true);
  assert.equal(localSameDevice.canOpenDirectly, true);

  // 5. Local folder on THIS device needing folder permission re-authorization
  const localNeedsPerm = evaluatePortfolioAccessStatus({
    profile: localProfileOnA,
    currentDeviceId: deviceA.id,
    currentDeviceLabel: deviceA.label,
    isDriveConnected: false,
    localHandleState: 'prompt',
  });
  assert.equal(localNeedsPerm.status, 'local_needs_permission');
  assert.equal(localNeedsPerm.accessible, false);

  // 6. Local folder from Device A viewed on Device B -> unavailable with clear device & folder warning
  const localOtherDevice = evaluatePortfolioAccessStatus({
    profile: localProfileOnA,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: true,
    localHandleState: 'other_device',
  });
  assert.equal(localOtherDevice.status, 'local_other_device');
  assert.equal(localOtherDevice.accessible, false);
  assert.equal(localOtherDevice.canOpenDirectly, false);
  assert.ok(localOtherDevice.detailMessage.includes('Mis_Carteras_Mac'));
  assert.ok(localOtherDevice.detailMessage.includes('macOS · Chrome'));

  // 7. normalizeProfileStorage fills default local folder for legacy profiles without storage metadata
  const legacyNorm = normalizeProfileStorage(
    { ...localProfileOnA, storage: undefined },
    deviceA.id,
    deviceA.label
  );
  assert.equal(legacyNorm.type, 'local');
  assert.equal(legacyNorm.ownerDeviceId, deviceA.id);
  assert.ok(legacyNorm.folderName.length > 0);

  // 8. Cross-device registry merge: Device B discovers both Device A's Drive profile (full positions)
  //    and Device A's Local profile (metadata stub flagged as local_other_device)
  const driveWithPos: PortfolioProfile = {
    ...baseProfile,
    positions: localProfileOnA.positions,
  };
  const remoteRegistry = [
    buildRegistryEntryFromProfile(driveWithPos, deviceA.id, deviceA.label),
    buildRegistryEntryFromProfile(localProfileOnA, deviceA.id, deviceA.label),
  ];

  const mergedOnDeviceB = mergeCrossDevicePortfolioRegistries({
    localProfiles: [],
    remoteRegistry,
    remoteLoadedDriveProfiles: { [driveWithPos.id]: driveWithPos },
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
  });
  assert.equal(mergedOnDeviceB.length, 2);
  const discoveredDrive = mergedOnDeviceB.find((p) => p.id === driveWithPos.id)!;
  const discoveredLocalStub = mergedOnDeviceB.find((p) => p.id === localProfileOnA.id)!;
  assert.equal(discoveredDrive.positions.length, 1);
  assert.equal(discoveredLocalStub.positions.length, 0);
  assert.equal(discoveredLocalStub.remotePositionsCountHint, 1);

  const checkDriveOnB = evaluatePortfolioAccessStatus({
    profile: discoveredDrive,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: true,
    driveFolderAccessible: true,
  });
  const checkLocalOnB = evaluatePortfolioAccessStatus({
    profile: discoveredLocalStub,
    currentDeviceId: deviceB.id,
    currentDeviceLabel: deviceB.label,
    isDriveConnected: true,
    localHandleState: 'other_device',
  });
  assert.equal(checkDriveOnB.status, 'drive_accessible');
  assert.equal(checkLocalOnB.status, 'local_other_device');

  // 9. Summary counts match each status bucket
  const summary = summarizePortfolioStorageStatuses({
    [driveOk.profileId]: driveOk,
    [localSameDevice.profileId]: localSameDevice,
    'other-dev': localOtherDevice,
    'needs-auth': driveAuth,
  });
  assert.deepEqual(summary, {
    total: 4,
    driveAccessible: 1,
    localThisDevice: 1,
    unavailable: 1,
    needsAction: 1,
  });
});
