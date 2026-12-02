import fs from 'fs';
import path from 'path';
import { DEFAULT_DRIVE_ROOT_FOLDER_NAME } from '../../src/utils/portfolioStorage';
import { detectCloudDriveMounts } from '../routes/driveSync';
import {
  cancelPaperOrder,
  closePaperPosition,
  computeAccountMetrics,
  createInitialPaperStore,
  createPaperAccount,
  evaluateSymbolPrice,
  modifyPaperOrder,
  placePaperOrder,
  resetPaperAccount,
  updatePaperAccount,
} from './paperEngine';
import type {
  AccountMetrics,
  BrokerCapabilities,
  CreateAccountRequest,
  EquitySnapshot,
  ExecutionBrokerAdapter,
  ModifyOrderRequest,
  PaperTradingStore,
  PlaceOrderRequest,
  TradingAccount,
  TradingExecution,
  TradingOrder,
  TradingPosition,
  UpdateAccountRequest,
} from './types';

export const AVAILABLE_BROKER_PROFILES: BrokerCapabilities[] = [
  {
    provider: 'paper_engine',
    displayName: 'Paper Trading Local (Meridian Engine)',
    mode: 'paper',
    supportsShortSelling: true,
    supportsBracket: true,
    supportsOco: true,
    supportsOto: true,
    supportsTrailingStop: true,
    connected: true,
    notes: 'Motor simulado en vivo con cotizaciones reales, comisiones configurables y persistencia local.',
  },
  {
    provider: 'ibkr',
    displayName: 'Interactive Brokers (IBKR Client Portal / TWS)',
    mode: 'live_broker',
    supportsShortSelling: true,
    supportsBracket: true,
    supportsOco: true,
    supportsOto: true,
    supportsTrailingStop: true,
    connected: false,
    notes: 'Adaptador preparado para conectar vía IBKR Client Portal Gateway o TWS API (acciones, ETFs, futuros).',
  },
  {
    provider: 'alpaca',
    displayName: 'Alpaca Trading API v2',
    mode: 'live_broker',
    supportsShortSelling: true,
    supportsBracket: true,
    supportsOco: true,
    supportsOto: true,
    supportsTrailingStop: true,
    connected: false,
    notes: 'Adaptador preparado para conectar API Key/Secret de Alpaca (Paper y Real en EE. UU.).',
  },
  {
    provider: 'ig',
    displayName: 'IG Markets / Saxo / cTrader (Brokers Europeos API)',
    mode: 'live_broker',
    supportsShortSelling: true,
    supportsBracket: true,
    supportsOco: true,
    supportsOto: false,
    supportsTrailingStop: true,
    connected: false,
    notes: 'Adaptador preparado para APIs europeas reguladas (IG REST, Saxo OpenAPI, cTrader Open API).',
  },
];

const PAPER_TRADING_DRIVE_SUBFOLDER = 'Paper_Trading';
const PAPER_TRADING_DRIVE_FILE = 'paper-trading.json';

export interface PaperBrokerAdapterOptions {
  drivePath?: string | null;
  disableDriveSync?: boolean;
}

export interface PaperTradingSyncStatus {
  driveSynced: boolean;
  drivePath: string | null;
  localPath: string;
  updatedAt?: string;
}

export function resolvePaperTradingDriveFilePath(): string | null {
  try {
    const mounts = detectCloudDriveMounts(false);
    const primary = mounts.find((m) => m.provider === 'google_drive') ?? mounts[0];
    if (!primary || !fs.existsSync(primary.basePath)) return null;
    const driveRoot = path.join(primary.basePath, DEFAULT_DRIVE_ROOT_FOLDER_NAME);
    return path.join(driveRoot, PAPER_TRADING_DRIVE_SUBFOLDER, PAPER_TRADING_DRIVE_FILE);
  } catch {
    return null;
  }
}

function normalizePaperStore(parsed: Partial<PaperTradingStore> | null): PaperTradingStore | null {
  if (!parsed || !Array.isArray(parsed.accounts) || parsed.accounts.length === 0) {
    return null;
  }
  return {
    version: typeof parsed.version === 'number' ? parsed.version : 1,
    updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : undefined,
    revision: typeof parsed.revision === 'number' ? parsed.revision : undefined,
    accounts: parsed.accounts,
    orders: Array.isArray(parsed.orders) ? parsed.orders : [],
    positions: Array.isArray(parsed.positions) ? parsed.positions : [],
    executions: Array.isArray(parsed.executions) ? parsed.executions : [],
    equityHistory:
      parsed.equityHistory && typeof parsed.equityHistory === 'object' ? parsed.equityHistory : {},
  };
}

export function isUntouchedDefaultPaperStore(store: PaperTradingStore): boolean {
  if (typeof store.revision === 'number' && store.revision > 0) return false;
  if (store.orders.length > 0 || store.positions.length > 0 || store.executions.length > 0) {
    return false;
  }
  if (store.accounts.length !== 1) return false;
  const acc = store.accounts[0];
  if (
    acc.id !== 'paper_main' ||
    acc.name !== 'Paper Trading Principal' ||
    acc.baseCurrency !== 'EUR' ||
    acc.initialCapital !== 25000 ||
    acc.cashBalance !== 25000 ||
    acc.leverage !== 2
  ) {
    return false;
  }
  if (acc.createdAt !== acc.updatedAt) return false;
  if (store.updatedAt && store.updatedAt !== acc.createdAt) return false;
  return true;
}

export function getPaperStoreEffectiveTimestamp(store: PaperTradingStore): number {
  let maxTs = 0;
  const consider = (iso?: string) => {
    if (!iso) return;
    const ts = Date.parse(iso);
    if (Number.isFinite(ts) && ts > maxTs) maxTs = ts;
  };

  consider(store.updatedAt);
  for (const acc of store.accounts) {
    consider(acc.updatedAt);
    consider(acc.createdAt);
  }
  for (const ord of store.orders) {
    consider(ord.updatedAt);
    consider(ord.filledAt);
    consider(ord.createdAt);
  }
  for (const pos of store.positions) {
    consider(pos.closedAt);
    consider(pos.openedAt);
  }
  for (const exec of store.executions) {
    consider(exec.executedAt);
  }
  for (const snaps of Object.values(store.equityHistory || {})) {
    if (Array.isArray(snaps) && snaps.length > 0) {
      consider(snaps[snaps.length - 1]?.timestamp);
    }
  }
  return maxTs;
}

export function selectPreferredPaperStore(
  localStore: PaperTradingStore,
  driveStore: PaperTradingStore
): { winner: PaperTradingStore; source: 'local' | 'drive' } {
  const localUntouched = isUntouchedDefaultPaperStore(localStore);
  const driveUntouched = isUntouchedDefaultPaperStore(driveStore);

  if (localUntouched && !driveUntouched) {
    return { winner: driveStore, source: 'drive' };
  }
  if (!localUntouched && driveUntouched) {
    return { winner: localStore, source: 'local' };
  }

  const localTs = getPaperStoreEffectiveTimestamp(localStore);
  const driveTs = getPaperStoreEffectiveTimestamp(driveStore);

  if (driveTs > localTs) {
    return { winner: driveStore, source: 'drive' };
  }
  if (localTs > driveTs) {
    return { winner: localStore, source: 'local' };
  }

  const localRev = typeof localStore.revision === 'number' ? localStore.revision : 0;
  const driveRev = typeof driveStore.revision === 'number' ? driveStore.revision : 0;
  return driveRev >= localRev
    ? { winner: driveStore, source: 'drive' }
    : { winner: localStore, source: 'local' };
}

function readPaperStoreFile(filePath: string): PaperTradingStore | null {
  try {
    if (!fs.existsSync(filePath)) return null;
    const raw = fs.readFileSync(filePath, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PaperTradingStore>;
    return normalizePaperStore(parsed);
  } catch {
    return null;
  }
}

function writeJsonAtomic(filePath: string, data: PaperTradingStore): void {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  const content = JSON.stringify(data, null, 2);
  const tmpPath = `${filePath}.${Date.now()}.tmp`;
  try {
    fs.writeFileSync(tmpPath, content, 'utf-8');
    fs.renameSync(tmpPath, filePath);
  } catch {
    try {
      if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    } catch {
      // Ignore cleanup error
    }
    fs.writeFileSync(filePath, content, 'utf-8');
  }
}

function getFileSignature(filePath: string | null): string | null {
  if (!filePath) return null;
  try {
    if (!fs.existsSync(filePath)) return null;
    const stat = fs.statSync(filePath);
    return `${stat.mtimeMs}:${stat.size}`;
  } catch {
    return null;
  }
}

export class PaperBrokerAdapter implements ExecutionBrokerAdapter {
  readonly capabilities: BrokerCapabilities = AVAILABLE_BROKER_PROFILES[0];
  private storePath: string;
  private drivePath: string | null;
  private driveSyncEnabled: boolean;
  private explicitDrivePath: boolean;
  private lastLocalSig: string | null = null;
  private lastDriveSig: string | null = null;
  private lastDriveSynced = false;
  private store: PaperTradingStore;

  constructor(storePath?: string, options?: PaperBrokerAdapterOptions) {
    this.storePath =
      storePath || path.resolve(process.cwd(), 'data', 'paper-trading.json');
    this.driveSyncEnabled = !options?.disableDriveSync;
    this.explicitDrivePath = options?.drivePath !== undefined;
    this.drivePath = this.driveSyncEnabled
      ? this.explicitDrivePath
        ? options?.drivePath ?? null
        : resolvePaperTradingDriveFilePath()
      : null;
    this.store = this.loadStore();
  }

  private getActiveDrivePath(): string | null {
    if (!this.driveSyncEnabled) return null;
    if (!this.explicitDrivePath && !this.drivePath) {
      this.drivePath = resolvePaperTradingDriveFilePath();
    }
    return this.drivePath;
  }

  private writeLocalOnly(target: PaperTradingStore): void {
    try {
      writeJsonAtomic(this.storePath, target);
      this.lastLocalSig = getFileSignature(this.storePath);
    } catch (err) {
      console.error('[PaperBrokerAdapter] Error persistiendo store local:', err);
    }
  }

  private writeDriveOnly(target: PaperTradingStore): boolean {
    const drivePath = this.getActiveDrivePath();
    if (!drivePath) return false;
    try {
      writeJsonAtomic(drivePath, target);
      this.lastDriveSig = getFileSignature(drivePath);
      this.lastDriveSynced = true;
      return true;
    } catch (err) {
      console.warn('[PaperBrokerAdapter] No se pudo sincronizar con Google Drive:', err);
      return false;
    }
  }

  private loadStore(): PaperTradingStore {
    const localStore = readPaperStoreFile(this.storePath);
    const drivePath = this.getActiveDrivePath();
    const driveStore = drivePath ? readPaperStoreFile(drivePath) : null;

    this.lastLocalSig = getFileSignature(this.storePath);
    this.lastDriveSig = getFileSignature(drivePath);

    if (localStore && driveStore) {
      const { winner, source } = selectPreferredPaperStore(localStore, driveStore);
      this.lastDriveSynced = true;
      if (source === 'drive') {
        this.writeLocalOnly(winner);
      } else if (!isUntouchedDefaultPaperStore(winner)) {
        this.writeDriveOnly(winner);
      }
      return winner;
    }

    if (driveStore) {
      this.lastDriveSynced = true;
      this.writeLocalOnly(driveStore);
      return driveStore;
    }

    if (localStore) {
      // If this PC already has real Paper Trading data (e.g. prior trades before Drive sync existed),
      // push it to Google Drive immediately so other PCs receive it.
      if (!isUntouchedDefaultPaperStore(localStore)) {
        this.writeDriveOnly(localStore);
      }
      return localStore;
    }

    // Fresh PC with no data anywhere yet: persist locally only, never push an untouched default to Drive.
    const fresh = createInitialPaperStore();
    this.writeLocalOnly(fresh);
    return fresh;
  }

  private syncFromExternalIfNeeded(): void {
    const drivePath = this.getActiveDrivePath();
    const currentDriveSig = getFileSignature(drivePath);
    if (drivePath && currentDriveSig && currentDriveSig !== this.lastDriveSig) {
      this.lastDriveSig = currentDriveSig;
      const driveStore = readPaperStoreFile(drivePath);
      if (driveStore) {
        const { winner, source } = selectPreferredPaperStore(this.store, driveStore);
        this.lastDriveSynced = true;
        if (source === 'drive') {
          this.store = winner;
          this.writeLocalOnly(winner);
        } else if (!isUntouchedDefaultPaperStore(this.store)) {
          this.writeDriveOnly(this.store);
        }
      }
    }

    const currentLocalSig = getFileSignature(this.storePath);
    if (currentLocalSig && currentLocalSig !== this.lastLocalSig) {
      this.lastLocalSig = currentLocalSig;
      const localStore = readPaperStoreFile(this.storePath);
      if (localStore) {
        const { winner, source } = selectPreferredPaperStore(localStore, this.store);
        if (source === 'local') {
          this.store = winner;
          if (!isUntouchedDefaultPaperStore(winner)) {
            this.writeDriveOnly(winner);
          }
        }
      }
    }
  }

  private persistStore(target = this.store, markMutated = true) {
    if (markMutated) {
      target.updatedAt = new Date().toISOString();
      target.revision = (typeof target.revision === 'number' ? target.revision : 0) + 1;
    }
    this.writeLocalOnly(target);
    if (markMutated || !isUntouchedDefaultPaperStore(target)) {
      this.writeDriveOnly(target);
    }
  }

  getSyncStatus(): PaperTradingSyncStatus {
    const drivePath = this.getActiveDrivePath();
    return {
      driveSynced: Boolean(drivePath) && (this.lastDriveSynced || Boolean(getFileSignature(drivePath))),
      drivePath,
      localPath: this.storePath,
      updatedAt: this.store.updatedAt,
    };
  }

  async listAccounts(): Promise<TradingAccount[]> {
    this.syncFromExternalIfNeeded();
    return this.store.accounts;
  }

  async createAccount(req: CreateAccountRequest): Promise<TradingAccount> {
    this.syncFromExternalIfNeeded();
    const acc = createPaperAccount(this.store, req);
    this.persistStore();
    return acc;
  }

  async updateAccount(
    accountId: string,
    req: UpdateAccountRequest
  ): Promise<TradingAccount> {
    this.syncFromExternalIfNeeded();
    const acc = updatePaperAccount(this.store, accountId, req);
    this.persistStore();
    return acc;
  }

  async resetAccount(accountId: string): Promise<TradingAccount> {
    this.syncFromExternalIfNeeded();
    const acc = resetPaperAccount(this.store, accountId);
    this.persistStore();
    return acc;
  }

  async deleteAccount(accountId: string): Promise<boolean> {
    this.syncFromExternalIfNeeded();
    if (this.store.accounts.length <= 1) {
      throw new Error('Debe existir al menos una cuenta de Paper Trading.');
    }
    const prevLen = this.store.accounts.length;
    this.store.accounts = this.store.accounts.filter((a) => a.id !== accountId);
    if (this.store.accounts.length === prevLen) return false;
    this.store.orders = this.store.orders.filter((o) => o.accountId !== accountId);
    this.store.positions = this.store.positions.filter((p) => p.accountId !== accountId);
    this.store.executions = this.store.executions.filter((e) => e.accountId !== accountId);
    delete this.store.equityHistory[accountId];
    this.persistStore();
    return true;
  }

  async getAccountState(
    accountId: string,
    livePrices: Record<string, number> = {}
  ): Promise<{
    account: TradingAccount;
    metrics: AccountMetrics;
    positions: TradingPosition[];
    orders: TradingOrder[];
    executions: TradingExecution[];
    equityHistory: EquitySnapshot[];
  }> {
    this.syncFromExternalIfNeeded();
    const account = this.store.accounts.find((a) => a.id === accountId);
    if (!account) {
      throw new Error(`Cuenta no encontrada: ${accountId}`);
    }
    const metrics = computeAccountMetrics(this.store, accountId, livePrices);
    const positions = this.store.positions.filter((p) => p.accountId === accountId);
    const orders = this.store.orders.filter((o) => o.accountId === accountId);
    const executions = this.store.executions.filter((e) => e.accountId === accountId);
    const equityHistory = this.store.equityHistory[accountId] || [];
    return { account, metrics, positions, orders, executions, equityHistory };
  }

  async getAllAccountsSnapshot(): Promise<
    Array<{
      account: TradingAccount;
      metrics: AccountMetrics;
      positions: TradingPosition[];
      orders: TradingOrder[];
    }>
  > {
    this.syncFromExternalIfNeeded();
    return this.store.accounts.map((account) => ({
      account,
      metrics: computeAccountMetrics(this.store, account.id),
      positions: this.store.positions.filter((p) => p.accountId === account.id),
      orders: this.store.orders.filter((o) => o.accountId === account.id),
    }));
  }

  async placeOrder(
    req: PlaceOrderRequest
  ): Promise<{ orders: TradingOrder[]; executions: TradingExecution[] }> {
    this.syncFromExternalIfNeeded();
    const res = placePaperOrder(this.store, req);
    this.persistStore();
    return res;
  }

  async modifyOrder(orderId: string, patch: ModifyOrderRequest): Promise<TradingOrder> {
    this.syncFromExternalIfNeeded();
    const updated = modifyPaperOrder(this.store, orderId, patch);
    this.persistStore();
    return updated;
  }

  async cancelOrder(orderId: string): Promise<TradingOrder[]> {
    this.syncFromExternalIfNeeded();
    const cancelled = cancelPaperOrder(this.store, orderId);
    this.persistStore();
    return cancelled;
  }

  async closePosition(
    accountId: string,
    positionId: string,
    marketPrice: number,
    closePct = 100
  ): Promise<{ executions: TradingExecution[]; position: TradingPosition }> {
    this.syncFromExternalIfNeeded();
    const res = closePaperPosition(this.store, accountId, positionId, marketPrice, closePct);
    this.persistStore();
    return res;
  }

  async evaluateMarketPrices(
    ticks: Array<{ symbol: string; price: number; high?: number; low?: number }>
  ): Promise<{ filledOrders: TradingOrder[]; executions: TradingExecution[] }> {
    this.syncFromExternalIfNeeded();
    const filledOrders: TradingOrder[] = [];
    const executions: TradingExecution[] = [];
    let touched = false;

    for (const tick of ticks) {
      if (!tick.symbol || !Number.isFinite(tick.price) || tick.price <= 0) continue;
      const res = evaluateSymbolPrice(
        this.store,
        tick.symbol,
        tick.price,
        tick.high ?? tick.price,
        tick.low ?? tick.price
      );
      if (res.filledOrders.length > 0) {
        filledOrders.push(...res.filledOrders);
        executions.push(...res.executions);
        touched = true;
      }
    }

    if (touched) {
      this.persistStore();
    }
    return { filledOrders, executions };
  }
}

let singletonAdapter: PaperBrokerAdapter | null = null;

export function getPaperBrokerAdapter(): PaperBrokerAdapter {
  if (!singletonAdapter) {
    singletonAdapter = new PaperBrokerAdapter();
  }
  return singletonAdapter;
}
