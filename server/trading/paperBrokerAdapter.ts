import fs from 'fs';
import path from 'path';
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

export class PaperBrokerAdapter implements ExecutionBrokerAdapter {
  readonly capabilities: BrokerCapabilities = AVAILABLE_BROKER_PROFILES[0];
  private storePath: string;
  private store: PaperTradingStore;

  constructor(storePath?: string) {
    this.storePath =
      storePath || path.resolve(process.cwd(), 'data', 'paper-trading.json');
    this.store = this.loadStore();
  }

  private loadStore(): PaperTradingStore {
    try {
      if (fs.existsSync(this.storePath)) {
        const raw = fs.readFileSync(this.storePath, 'utf-8');
        const parsed = JSON.parse(raw) as PaperTradingStore;
        if (parsed && Array.isArray(parsed.accounts) && parsed.accounts.length > 0) {
          return {
            version: parsed.version || 1,
            accounts: parsed.accounts,
            orders: Array.isArray(parsed.orders) ? parsed.orders : [],
            positions: Array.isArray(parsed.positions) ? parsed.positions : [],
            executions: Array.isArray(parsed.executions) ? parsed.executions : [],
            equityHistory: parsed.equityHistory || {},
          };
        }
      }
    } catch {
      // Fallback to clean initial store
    }
    const fresh = createInitialPaperStore();
    this.persistStore(fresh);
    return fresh;
  }

  private persistStore(target = this.store) {
    try {
      const dir = path.dirname(this.storePath);
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.writeFileSync(this.storePath, JSON.stringify(target, null, 2), 'utf-8');
    } catch (err) {
      console.error('[PaperBrokerAdapter] Error persistiendo store:', err);
    }
  }

  async listAccounts(): Promise<TradingAccount[]> {
    return this.store.accounts;
  }

  async createAccount(req: CreateAccountRequest): Promise<TradingAccount> {
    const acc = createPaperAccount(this.store, req);
    this.persistStore();
    return acc;
  }

  async updateAccount(
    accountId: string,
    req: UpdateAccountRequest
  ): Promise<TradingAccount> {
    const acc = updatePaperAccount(this.store, accountId, req);
    this.persistStore();
    return acc;
  }

  async resetAccount(accountId: string): Promise<TradingAccount> {
    const acc = resetPaperAccount(this.store, accountId);
    this.persistStore();
    return acc;
  }

  async deleteAccount(accountId: string): Promise<boolean> {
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
    const res = placePaperOrder(this.store, req);
    this.persistStore();
    return res;
  }

  async modifyOrder(orderId: string, patch: ModifyOrderRequest): Promise<TradingOrder> {
    const updated = modifyPaperOrder(this.store, orderId, patch);
    this.persistStore();
    return updated;
  }

  async cancelOrder(orderId: string): Promise<TradingOrder[]> {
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
    const res = closePaperPosition(this.store, accountId, positionId, marketPrice, closePct);
    this.persistStore();
    return res;
  }

  async evaluateMarketPrices(
    ticks: Array<{ symbol: string; price: number; high?: number; low?: number }>
  ): Promise<{ filledOrders: TradingOrder[]; executions: TradingExecution[] }> {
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
