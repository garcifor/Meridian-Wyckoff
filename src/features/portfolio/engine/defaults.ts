import type { AssetProfile } from '../../../types/market';
import type { PortfolioPosition, PortfolioProfile } from './types';

export function createDefaultPortfolioProfiles(assets: AssetProfile[]): PortfolioProfile[] {
  const findAsset = (ticker: string) =>
    assets.find((a) => a.ticker.toUpperCase() === ticker.toUpperCase());

  const aapl = findAsset('AAPL');
  const itx = findAsset('ITX.MC');
  const san = findAsset('SAN.MC');
  const nvda = findAsset('NVDA');
  const ibe = findAsset('IBE.MC');
  const bbva = findAsset('BBVA.MC');
  const tef = findAsset('TEF.MC');

  const today = new Date();
  const isoDaysAgo = (days: number) => {
    const d = new Date(today.getTime());
    d.setUTCDate(d.getUTCDate() - days);
    return d.toISOString().slice(0, 10);
  };

  const mainPositions: PortfolioPosition[] = [];
  if (aapl) {
    const buyPrice = Number((aapl.price * 0.88).toFixed(2));
    const shares = 20;
    mainPositions.push({
      id: 'pos-seed-aapl',
      ticker: aapl.ticker,
      assetName: aapl.name,
      isin: aapl.isin,
      currency: aapl.currency,
      assetClass: aapl.assetClass,
      status: 'active',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(140),
      includedInTotals: true,
    });
  }
  if (itx) {
    const buyPrice = Number((itx.price * 0.91).toFixed(2));
    const investedAmount = 3000;
    const shares = Number((investedAmount / buyPrice).toFixed(6));
    mainPositions.push({
      id: 'pos-seed-itx',
      ticker: itx.ticker,
      assetName: itx.name,
      isin: itx.isin,
      currency: itx.currency,
      assetClass: itx.assetClass,
      status: 'active',
      inputMode: 'amount',
      shares,
      buyPrice,
      investedAmount,
      boughtAt: isoDaysAgo(95),
      includedInTotals: true,
    });
  }
  if (san) {
    const buyPrice = Number((san.price * 0.84).toFixed(3));
    const shares = 500;
    mainPositions.push({
      id: 'pos-seed-san',
      ticker: san.ticker,
      assetName: san.name,
      isin: san.isin,
      currency: san.currency,
      assetClass: san.assetClass,
      status: 'active',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(60),
      includedInTotals: true,
    });
  }
  if (nvda) {
    const buyPrice = Number((nvda.price * 0.78).toFixed(2));
    const salePrice = Number((nvda.price * 0.96).toFixed(2));
    const shares = 25;
    mainPositions.push({
      id: 'pos-seed-nvda-sold',
      ticker: nvda.ticker,
      assetName: nvda.name,
      isin: nvda.isin,
      currency: nvda.currency,
      assetClass: nvda.assetClass,
      status: 'sold',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(170),
      soldAt: isoDaysAgo(42),
      salePrice,
      saleAmount: Number((shares * salePrice).toFixed(2)),
      includedInTotals: true,
    });
  }
  if (tef) {
    const buyPrice = Number((tef.price * 1.07).toFixed(3));
    const salePrice = Number((tef.price * 0.99).toFixed(3));
    const shares = 400;
    mainPositions.push({
      id: 'pos-seed-tef-sold',
      ticker: tef.ticker,
      assetName: tef.name,
      isin: tef.isin,
      currency: tef.currency,
      assetClass: tef.assetClass,
      status: 'sold',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(110),
      soldAt: isoDaysAgo(21),
      salePrice,
      saleAmount: Number((shares * salePrice).toFixed(2)),
      includedInTotals: true,
    });
  }

  const dividendPositions: PortfolioPosition[] = [];
  if (ibe) {
    const buyPrice = Number((ibe.price * 0.92).toFixed(2));
    const shares = 220;
    dividendPositions.push({
      id: 'pos-seed-ibe',
      ticker: ibe.ticker,
      assetName: ibe.name,
      isin: ibe.isin,
      currency: ibe.currency,
      assetClass: ibe.assetClass,
      status: 'active',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(120),
      includedInTotals: true,
    });
  }
  if (bbva) {
    const buyPrice = Number((bbva.price * 0.87).toFixed(2));
    const shares = 260;
    dividendPositions.push({
      id: 'pos-seed-bbva',
      ticker: bbva.ticker,
      assetName: bbva.name,
      isin: bbva.isin,
      currency: bbva.currency,
      assetClass: bbva.assetClass,
      status: 'active',
      inputMode: 'shares',
      shares,
      buyPrice,
      investedAmount: Number((shares * buyPrice).toFixed(2)),
      boughtAt: isoDaysAgo(80),
      includedInTotals: true,
    });
  }

  return [
    {
      id: 'profile-core-global',
      name: 'Cartera Core Global',
      description: 'Crecimiento tecnológico EEUU + líderes IBEX 35 con rotación táctica.',
      pinCode: '0000',
      baseCurrency: 'EUR',
      createdAt: isoDaysAgo(170),
      positions: mainPositions,
    },
    {
      id: 'profile-dividendos-es',
      name: 'Cartera Dividendos España',
      description: 'Estrategia defensiva de rentas periódicas en valores españoles.',
      pinCode: '0000',
      baseCurrency: 'EUR',
      createdAt: isoDaysAgo(120),
      positions: dividendPositions,
    },
  ];
}
