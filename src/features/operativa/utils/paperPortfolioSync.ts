import type {
  AccountMetrics,
  TradingAccount,
  TradingPosition,
} from '../../../../server/trading/types';
import type { AssetClass } from '../../../types/market';
import type {
  PortfolioPosition,
  PortfolioProfile,
} from '../../portfolio/engine/types';

export interface PaperAccountSnapshotPayload {
  account: TradingAccount;
  metrics: AccountMetrics;
  positions: TradingPosition[];
}

function normalizeAssetClass(raw?: string): AssetClass {
  const valid: AssetClass[] = [
    'Acción',
    'Índice',
    'Cripto',
    'Divisa',
    'Materia Prima',
    'ETF',
    'Bono',
    'Fondo de Inversión',
  ];
  if (raw && (valid as string[]).includes(raw)) {
    return raw as AssetClass;
  }
  return 'Acción';
}

export function mapPaperAccountToPortfolioProfile(
  snapshot: PaperAccountSnapshotPayload,
  existing?: PortfolioProfile
): PortfolioProfile {
  const { account, metrics, positions } = snapshot;

  const mappedPositions: PortfolioPosition[] = positions.map((pos) => {
    const isClosed = pos.status === 'CLOSED';
    const gross = Number((pos.quantity * pos.avgEntryPrice).toFixed(4));
    const commission = Number((pos.totalCommission || 0).toFixed(4));
    const invested = Number((gross + commission).toFixed(4));
    const exitPrice = isClosed ? pos.closePrice ?? pos.lastPrice : undefined;
    const saleAmount =
      isClosed && exitPrice !== undefined
        ? Number((pos.quantity * exitPrice).toFixed(4))
        : undefined;

    return {
      id: `paperpos_${pos.id}`,
      ticker: pos.symbol,
      assetName: pos.assetName || pos.symbol,
      isin: '',
      currency: pos.currency || account.baseCurrency,
      assetClass: normalizeAssetClass(pos.assetClass),
      status: isClosed ? 'sold' : 'active',
      inputMode: 'shares',
      shares: pos.quantity,
      buyPrice: pos.avgEntryPrice,
      grossInvestedAmount: gross,
      investedAmount: invested,
      commissionMode: account.commission.mode,
      commissionInput: account.commission.value,
      commissionCurrency: account.baseCurrency,
      commissionAmount: commission,
      boughtAt: (pos.openedAt || account.createdAt).slice(0, 10),
      soldAt: isClosed ? (pos.closedAt || account.updatedAt).slice(0, 10) : undefined,
      salePrice: exitPrice,
      saleAmount,
      includedInTotals: true,
      notes: pos.notes || `${pos.side === 'SHORT' ? '[CORTO]' : '[LARGO]'} Paper Trading`,
      positionSide: pos.side,
      origin: account.mode === 'live_broker' ? 'broker_api' : 'paper_order',
      tradingOrderId: pos.entryOrderId,
    };
  });

  return {
    id: account.linkedPortfolioId || `portfolio_${account.id}`,
    name: account.name,
    description:
      account.description ||
      `Cartera vinculada a ${account.name} (${account.baseCurrency})`,
    pinCode: existing?.pinCode || '0000',
    baseCurrency: account.baseCurrency,
    accountMode: account.mode === 'live_broker' ? 'live_broker' : 'paper',
    brokerProvider: account.provider,
    initialCash: account.initialCapital,
    cashBalance: metrics.cashBalance,
    leverage: account.leverage,
    linkedTradingAccountId: account.id,
    createdAt: account.createdAt,
    updatedAt: account.updatedAt,
    revision: (existing?.revision ?? 0) + 1,
    positions: mappedPositions,
    storage: existing?.storage,
  };
}

/**
 * Fusiona los snapshots de cuentas Paper Trading con las carteras existentes del usuario
 * sin modificar nunca las carteras manuales/reales.
 */
export function mergePaperProfilesIntoPortfolios(
  existingProfiles: PortfolioProfile[],
  paperSnapshots: PaperAccountSnapshotPayload[]
): PortfolioProfile[] {
  const existingById = new Map<string, PortfolioProfile>();
  for (const p of existingProfiles) {
    existingById.set(p.id, p);
  }

  const manualProfiles = existingProfiles.filter(
    (p) => !p.linkedTradingAccountId && p.accountMode !== 'paper'
  );

  const syncedPaperProfiles = paperSnapshots.map((snap) => {
    const targetId = snap.account.linkedPortfolioId || `portfolio_${snap.account.id}`;
    return mapPaperAccountToPortfolioProfile(snap, existingById.get(targetId));
  });

  return [...manualProfiles, ...syncedPaperProfiles];
}
