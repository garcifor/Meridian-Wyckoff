import type { AssetClass, AssetProfile } from '../../../types/market';
import type { BrokerLiveQueryPlan, BrokerScreenerQuerySpec } from './types';

export const DEFAULT_SOVEREIGN_BOND_TVC_TICKERS = [
  'TVC:ES02',
  'TVC:ES05',
  'TVC:ES10',
  'TVC:ES30',
  'TVC:DE02',
  'TVC:DE05',
  'TVC:DE10',
  'TVC:DE30',
  'TVC:FR02',
  'TVC:FR10',
  'TVC:IT02',
  'TVC:IT10',
  'TVC:US02',
  'TVC:US05',
  'TVC:US10',
  'TVC:US30',
  'TVC:GB02',
  'TVC:GB10',
];

export const DEFAULT_ONVISTA_BOND_ISSUERS = [
  // Bonos soberanos (Estados)
  'Spanien',
  'Bundesanleihe',
  'Frankreich',
  'Italien',
  'U.S. Treasury',
  // Bonos corporativos de grandes empresas
  'Apple',
  'Microsoft',
  'Telefonica',
  'Santander',
  'Iberdrola',
  'BBVA',
  'Amazon',
  'Volkswagen',
  'Siemens',
  'LVMH',
  'Mercedes-Benz',
  'BMW',
  'TotalEnergies',
  'Repsol',
];

export function getBrokerLiveQueryPlan(
  brokerId: string,
  assetClassFilter: 'Todos' | AssetClass = 'Todos'
): BrokerLiveQueryPlan {
  const wantAll = assetClassFilter === 'Todos';
  const wantEquity = wantAll || assetClassFilter === 'Acción';
  const wantEtf = wantAll || assetClassFilter === 'ETF';
  const wantBond = wantAll || assetClassFilter === 'Bono';
  const wantFund = wantAll || assetClassFilter === 'Fondo de Inversión';
  const wantCrypto = wantAll || assetClassFilter === 'Cripto';
  const wantCommodity = wantAll || assetClassFilter === 'Materia Prima';
  const wantCurrency = wantAll || assetClassFilter === 'Divisa';

  const screenerQueries: BrokerScreenerQuerySpec[] = [];
  const searchTerms: string[] = [];
  const bondSearchTerms: string[] = wantBond ? [...DEFAULT_ONVISTA_BOND_ISSUERS] : [];
  const tvcSovereignTickers: string[] = wantBond ? [...DEFAULT_SOVEREIGN_BOND_TVC_TICKERS] : [];

  if (brokerId === 'trade-republic') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 200,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 120,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 200,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
    if (wantBond) {
      searchTerms.push(
        'iShares Euro Government Bond UCITS',
        'Xtrackers II EUR Overnight Rate',
        'iShares Core EUR Corp Bond UCITS',
        'Vanguard USD Treasury Bond UCITS'
      );
    }
    if (wantCrypto) {
      screenerQueries.push({
        quoteType: 'CRYPTOCURRENCY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 60,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'EUR'] }] },
      });
    }
  } else if (brokerId === 'myinvestor') {
    if (wantFund) {
      screenerQueries.push({
        quoteType: 'MUTUALFUND',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 100,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['currency', 'EUR'] },
                { operator: 'eq', operands: ['region', 'es'] },
              ],
            },
          ],
        },
      });
      screenerQueries.push({
        quoteType: 'MUTUALFUND',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 100,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['region', 'us'] }] },
      });
      searchTerms.push(
        'Vanguard Global Stock Index EUR',
        'iShares Developed World Index',
        'Amundi Index MSCI World',
        'Fidelity MSCI World Index',
        'Cobas',
        'Bestinver',
        'Azvalor',
        'Magallanes'
      );
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 150,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 150,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'MCE'] }] },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 120,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
    }
    if (wantBond) {
      searchTerms.push('Vanguard Euro Government Bond Index', 'iShares Euro Bond UCITS');
    }
  } else if (brokerId === 'degiro') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 150,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'AMS'] },
                { operator: 'eq', operands: ['exchange', 'PAR'] },
                { operator: 'eq', operands: ['exchange', 'GER'] },
                { operator: 'eq', operands: ['exchange', 'MCE'] },
              ],
            },
          ],
        },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 150,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 180,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
  } else if (brokerId === 'interactive-brokers') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 200,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 120,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'GER'] },
                { operator: 'eq', operands: ['exchange', 'LSE'] },
                { operator: 'eq', operands: ['exchange', 'AMS'] },
              ],
            },
          ],
        },
      });
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 180,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['region', 'us'] }] },
      });
    }
    if (wantCrypto) {
      screenerQueries.push({
        quoteType: 'CRYPTOCURRENCY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 40,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'USD'] }] },
      });
    }
    if (wantBond) {
      searchTerms.push('iShares 20+ Year Treasury Bond', 'Vanguard Total Bond Market', 'iShares Core Global Aggregate Bond');
    }
  } else if (brokerId === 'xtb') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 160,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 120,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'GER'] },
                { operator: 'eq', operands: ['exchange', 'MCE'] },
              ],
            },
          ],
        },
      });
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 160,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
    if (wantCrypto) {
      screenerQueries.push({
        quoteType: 'CRYPTOCURRENCY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 40,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'USD'] }] },
      });
    }
    if (wantCommodity) searchTerms.push('Gold Futures', 'Crude Oil Futures', 'Silver Futures');
    if (wantCurrency) searchTerms.push('EURUSD=X', 'GBPUSD=X', 'USDJPY=X');
  } else if (brokerId === 'renta4' || brokerId === 'bankinter-openbank') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 160,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'MCE'] }] },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 120,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'GER'] },
                { operator: 'eq', operands: ['exchange', 'PAR'] },
              ],
            },
          ],
        },
      });
    }
    if (wantFund) {
      screenerQueries.push({
        quoteType: 'MUTUALFUND',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 100,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['currency', 'EUR'] },
                { operator: 'eq', operands: ['region', 'es'] },
              ],
            },
          ],
        },
      });
      searchTerms.push(
        brokerId === 'renta4' ? 'Renta 4' : 'Bankinter',
        'Vanguard Global Stock Index EUR',
        'Amundi Index MSCI World',
        'Fidelity MSCI World'
      );
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 140,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
  } else if (brokerId === 'revolut') {
    if (wantEquity) {
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 200,
        query: {
          operator: 'and',
          operands: [
            {
              operator: 'or',
              operands: [
                { operator: 'eq', operands: ['exchange', 'NMS'] },
                { operator: 'eq', operands: ['exchange', 'NYQ'] },
              ],
            },
          ],
        },
      });
      screenerQueries.push({
        quoteType: 'EQUITY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 100,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['exchange', 'GER'] }] },
      });
    }
    if (wantEtf) {
      screenerQueries.push({
        quoteType: 'ETF',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 150,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['region', 'us'] }] },
      });
    }
    if (wantCrypto) {
      screenerQueries.push({
        quoteType: 'CRYPTOCURRENCY',
        sortField: 'intradaymarketcap',
        sortType: 'DESC',
        size: 80,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'EUR'] }] },
      });
    }
  }

  return { screenerQueries, searchTerms, bondSearchTerms, tvcSovereignTickers };
}

export function getGroupLiveQueryPlan(
  groupId: string,
  assetClassFilter: 'Todos' | AssetClass = 'Todos'
): BrokerLiveQueryPlan {
  const screenerQueries: BrokerScreenerQuerySpec[] = [];
  const searchTerms: string[] = [];
  let bondSearchTerms: string[] = [];
  let tvcSovereignTickers: string[] = [];

  if (groupId === 'vanguard') {
    searchTerms.push('Vanguard UCITS ETF', 'Vanguard Index Fund EUR', 'Vanguard ETF');
    if (assetClassFilter === 'Fondo de Inversión' || assetClassFilter === 'Todos') {
      screenerQueries.push({
        quoteType: 'MUTUALFUND',
        sortField: 'fundnetassets',
        sortType: 'DESC',
        size: 120,
        query: { operator: 'and', operands: [{ operator: 'eq', operands: ['region', 'us'] }] },
      });
    }
  } else if (groupId === 'ishares') {
    searchTerms.push('iShares Core UCITS ETF', 'iShares MSCI UCITS', 'iShares Bond UCITS');
  } else if (groupId === 'amundi') {
    searchTerms.push('Amundi UCITS ETF', 'Amundi Index MSCI', 'Lyxor UCITS ETF');
  } else if (groupId === 'xtrackers') {
    searchTerms.push('Xtrackers MSCI UCITS', 'Xtrackers EUR', 'Xtrackers S&P 500');
  } else if (groupId === 'spdr-invesco') {
    searchTerms.push('SPDR S&P', 'SPDR MSCI ACWI', 'Invesco EQQQ', 'Invesco FTSE');
  } else if (groupId === 'fidelity-value') {
    searchTerms.push('Fidelity MSCI World', 'Bestinver', 'Cobas', 'Azvalor', 'Magallanes');
  } else if (groupId === 'crypto-pack') {
    screenerQueries.push({
      quoteType: 'CRYPTOCURRENCY',
      sortField: 'intradaymarketcap',
      sortType: 'DESC',
      size: 150,
      query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'EUR'] }] },
    });
    screenerQueries.push({
      quoteType: 'CRYPTOCURRENCY',
      sortField: 'intradaymarketcap',
      sortType: 'DESC',
      size: 100,
      query: { operator: 'and', operands: [{ operator: 'eq', operands: ['currency', 'USD'] }] },
    });
  } else if (groupId === 'bonos-estados-empresas') {
    bondSearchTerms = [...DEFAULT_ONVISTA_BOND_ISSUERS];
    tvcSovereignTickers = [...DEFAULT_SOVEREIGN_BOND_TVC_TICKERS];
    searchTerms.push('iShares Euro Government Bond UCITS', 'iShares Core EUR Corp Bond UCITS', 'Vanguard Total Bond Market');
  }

  return { screenerQueries, searchTerms, bondSearchTerms, tvcSovereignTickers };
}


