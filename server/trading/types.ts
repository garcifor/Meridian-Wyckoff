export type TradingAccountMode = 'paper' | 'live_broker';

export type TradingBrokerProvider =
  | 'paper_engine'
  | 'ibkr'
  | 'alpaca'
  | 'ig'
  | 'saxo'
  | 'ctrader';

export type TradingCurrency = 'EUR' | 'USD';

export type OrderSide = 'BUY' | 'SELL';

export type PositionSide = 'LONG' | 'SHORT';

export type OrderType = 'MARKET' | 'LIMIT' | 'STOP' | 'STOP_LIMIT' | 'TRAILING_STOP';

export type OrderClass = 'SIMPLE' | 'BRACKET' | 'OCO' | 'OTO';

export type TimeInForce = 'GTC' | 'DAY' | 'IOC';

export type OrderStatus =
  | 'PENDING_TRIGGER'
  | 'WORKING'
  | 'FILLED'
  | 'CANCELLED'
  | 'REJECTED';

export interface CommissionConfig {
  mode: 'fixed' | 'percent';
  value: number; // EUR/USD fijo por orden, o % sobre el nocional (ej. 0.1 = 0.10%)
  minFee: number; // Comisión mínima en divisa de cuenta
  slippagePct: number; // Deslizamiento simulado opcional en % (ej. 0.02 = 0.02%)
}

export interface TradingAccount {
  id: string;
  name: string;
  description: string;
  mode: TradingAccountMode;
  provider: TradingBrokerProvider;
  baseCurrency: TradingCurrency;
  initialCapital: number;
  cashBalance: number;
  leverage: number; // 1 = contado, 2/4/5 = margen simulado
  commission: CommissionConfig;
  linkedPortfolioId: string;
  createdAt: string;
  updatedAt: string;
}

export interface TradingOrder {
  id: string;
  clientOrderId: string;
  brokerOrderId?: string;
  accountId: string;
  symbol: string;
  assetName: string;
  currency: string;
  assetClass: string;
  side: OrderSide;
  type: OrderType;
  orderClass: OrderClass;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  stopTriggered?: boolean; // para STOP_LIMIT cuando ya tocó stopPrice
  trailPercent?: number; // ej. 2.5 => 2.5%
  trailAmount?: number; // distancia fija en precio
  trailRefPrice?: number; // extremo favorable alcanzado para trailing stop
  timeInForce: TimeInForce;
  status: OrderStatus;
  groupId?: string;
  parentOrderId?: string;
  ocoGroupId?: string;
  role?: 'ENTRY' | 'STOP_LOSS' | 'TAKE_PROFIT_1' | 'TAKE_PROFIT_2' | 'OCO_LEG' | 'OTO_CHILD';
  breakevenOnFill?: boolean; // Si se llena (ej. TP1), mueve el SL hermano a breakeven
  filledPrice?: number;
  filledAt?: string;
  commissionPaid?: number;
  rejectReason?: string;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface TradingPosition {
  id: string;
  accountId: string;
  symbol: string;
  assetName: string;
  currency: string;
  assetClass: string;
  side: PositionSide;
  quantity: number;
  avgEntryPrice: number;
  lastPrice: number;
  realizedPnL: number;
  totalCommission: number;
  status: 'OPEN' | 'CLOSED';
  openedAt: string;
  closedAt?: string;
  closePrice?: number;
  entryOrderId?: string;
  notes?: string;
}

export interface TradingExecution {
  id: string;
  accountId: string;
  orderId: string;
  symbol: string;
  side: OrderSide;
  orderType: OrderType;
  quantity: number;
  price: number;
  notional: number;
  commission: number;
  realizedPnL: number;
  executedAt: string;
  role?: TradingOrder['role'];
  notes?: string;
}

export interface EquitySnapshot {
  timestamp: string;
  equity: number;
  cash: number;
  unrealizedPnL: number;
  realizedPnL: number;
}

export interface AccountMetrics {
  accountId: string;
  initialCapital: number;
  cashBalance: number;
  openMarketExposure: number;
  usedMargin: number;
  buyingPower: number;
  unrealizedPnL: number;
  realizedPnL: number;
  totalPnL: number;
  totalPnLPct: number;
  equity: number;
  totalCommissions: number;
  closedTradesCount: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  profitFactor: number | null;
  maxDrawdownPct: number;
}

export interface CreateAccountRequest {
  name: string;
  description?: string;
  baseCurrency?: TradingCurrency;
  initialCapital: number;
  leverage?: number;
  commission?: Partial<CommissionConfig>;
}

export interface UpdateAccountRequest {
  name?: string;
  description?: string;
  baseCurrency?: TradingCurrency;
  initialCapital?: number;
  leverage?: number;
  commission?: Partial<CommissionConfig>;
}

export interface ConditionalChildLegInput {
  side: OrderSide;
  type: OrderType;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  trailPercent?: number;
  trailAmount?: number;
  notes?: string;
}

export interface PlaceOrderRequest {
  accountId: string;
  symbol: string;
  assetName?: string;
  currency?: string;
  assetClass?: string;
  side: OrderSide;
  type: OrderType;
  orderClass?: OrderClass;
  quantity: number;
  limitPrice?: number;
  stopPrice?: number;
  trailPercent?: number;
  trailAmount?: number;
  timeInForce?: TimeInForce;
  currentMarketPrice: number;
  // Bracket legs (SL + TP1/TP2)
  stopLossPrice?: number;
  takeProfitPrice?: number;
  takeProfit2Price?: number;
  partialTp1Pct?: number; // ej. 50 => cierra 50% en TP1 y 50% en TP2
  breakevenOnTp1?: boolean;
  // OCO second leg
  ocoLeg?: ConditionalChildLegInput;
  // OTO chained child leg
  otoChild?: ConditionalChildLegInput;
  notes?: string;
}

export interface ModifyOrderRequest {
  quantity?: number;
  limitPrice?: number;
  stopPrice?: number;
  trailPercent?: number;
  trailAmount?: number;
  notes?: string;
}

export interface PaperTradingStore {
  version: number;
  updatedAt?: string;
  revision?: number;
  accounts: TradingAccount[];
  orders: TradingOrder[];
  positions: TradingPosition[];
  executions: TradingExecution[];
  equityHistory: Record<string, EquitySnapshot[]>;
}

export interface BrokerCapabilities {
  provider: TradingBrokerProvider;
  displayName: string;
  mode: TradingAccountMode;
  supportsShortSelling: boolean;
  supportsBracket: boolean;
  supportsOco: boolean;
  supportsOto: boolean;
  supportsTrailingStop: boolean;
  connected: boolean;
  notes: string;
}

/**
 * Contrato agnóstico de ejecución de órdenes.
 * Hoy implementado por PaperBrokerAdapter; mañana por IBKR, Alpaca, IG, Saxo o cTrader.
 */
export interface ExecutionBrokerAdapter {
  readonly capabilities: BrokerCapabilities;
  listAccounts(): Promise<TradingAccount[]>;
  createAccount(req: CreateAccountRequest): Promise<TradingAccount>;
  updateAccount(accountId: string, req: UpdateAccountRequest): Promise<TradingAccount>;
  resetAccount(accountId: string): Promise<TradingAccount>;
  deleteAccount(accountId: string): Promise<boolean>;
  getAccountState(
    accountId: string,
    livePrices?: Record<string, number>
  ): Promise<{
    account: TradingAccount;
    metrics: AccountMetrics;
    positions: TradingPosition[];
    orders: TradingOrder[];
    executions: TradingExecution[];
    equityHistory: EquitySnapshot[];
  }>;
  placeOrder(req: PlaceOrderRequest): Promise<{ orders: TradingOrder[]; executions: TradingExecution[] }>;
  modifyOrder(orderId: string, patch: ModifyOrderRequest): Promise<TradingOrder>;
  cancelOrder(orderId: string): Promise<TradingOrder[]>;
  closePosition(
    accountId: string,
    positionId: string,
    marketPrice: number,
    closePct?: number
  ): Promise<{ executions: TradingExecution[]; position: TradingPosition }>;
  evaluateMarketPrices(
    ticks: Array<{ symbol: string; price: number; high?: number; low?: number }>
  ): Promise<{ filledOrders: TradingOrder[]; executions: TradingExecution[] }>;
}
