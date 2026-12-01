import type {
  AccountMetrics,
  CommissionConfig,
  CreateAccountRequest,
  EquitySnapshot,
  ModifyOrderRequest,
  OrderSide,
  PaperTradingStore,
  PlaceOrderRequest,
  TradingAccount,
  TradingExecution,
  TradingOrder,
  TradingPosition,
  UpdateAccountRequest,
} from './types';

export const DEFAULT_COMMISSION: CommissionConfig = {
  mode: 'percent',
  value: 0.05, // 0.05% por operación
  minFee: 1.0,
  slippagePct: 0.02,
};

function uid(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function roundNum(val: number, decimals = 6): number {
  const factor = 10 ** decimals;
  return Math.round(val * factor) / factor;
}

export function calculateCommission(
  notional: number,
  config: CommissionConfig
): number {
  const absNotional = Math.abs(notional);
  if (absNotional <= 0) return 0;
  const raw =
    config.mode === 'fixed'
      ? Math.max(0, config.value)
      : absNotional * (Math.max(0, config.value) / 100);
  return roundNum(Math.max(Math.max(0, config.minFee || 0), raw), 4);
}

export function applySlippage(
  price: number,
  side: OrderSide,
  slippagePct: number
): number {
  const pct = Math.max(0, slippagePct || 0) / 100;
  if (pct === 0) return price;
  return roundNum(side === 'BUY' ? price * (1 + pct) : price * (1 - pct), 6);
}

export function createInitialPaperStore(): PaperTradingStore {
  const now = new Date().toISOString();
  const defaultAccount: TradingAccount = {
    id: 'paper_main',
    name: 'Paper Trading Principal',
    description: 'Cuenta simulada inicial para probar operativa en largos, cortos y órdenes condicionales.',
    mode: 'paper',
    provider: 'paper_engine',
    baseCurrency: 'EUR',
    initialCapital: 25000,
    cashBalance: 25000,
    leverage: 2,
    commission: { ...DEFAULT_COMMISSION },
    linkedPortfolioId: 'portfolio_paper_main',
    createdAt: now,
    updatedAt: now,
  };

  return {
    version: 1,
    accounts: [defaultAccount],
    orders: [],
    positions: [],
    executions: [],
    equityHistory: {
      [defaultAccount.id]: [
        {
          timestamp: now,
          equity: defaultAccount.initialCapital,
          cash: defaultAccount.initialCapital,
          unrealizedPnL: 0,
          realizedPnL: 0,
        },
      ],
    },
  };
}

export function createPaperAccount(
  store: PaperTradingStore,
  req: CreateAccountRequest
): TradingAccount {
  const capital = Number(req.initialCapital);
  if (!Number.isFinite(capital) || capital <= 0) {
    throw new Error('El capital inicial debe ser un número mayor que 0.');
  }
  const now = new Date().toISOString();
  const id = uid('paper');
  const account: TradingAccount = {
    id,
    name: (req.name || 'Cuenta Paper').trim(),
    description: (req.description || 'Cuenta de Paper Trading en Meridian Wyckoff').trim(),
    mode: 'paper',
    provider: 'paper_engine',
    baseCurrency: req.baseCurrency === 'USD' ? 'USD' : 'EUR',
    initialCapital: roundNum(capital, 2),
    cashBalance: roundNum(capital, 2),
    leverage: Math.max(1, Math.min(20, Number(req.leverage) || 1)),
    commission: {
      mode: req.commission?.mode === 'fixed' ? 'fixed' : 'percent',
      value: Math.max(0, Number(req.commission?.value ?? DEFAULT_COMMISSION.value)),
      minFee: Math.max(0, Number(req.commission?.minFee ?? DEFAULT_COMMISSION.minFee)),
      slippagePct: Math.max(
        0,
        Number(req.commission?.slippagePct ?? DEFAULT_COMMISSION.slippagePct)
      ),
    },
    linkedPortfolioId: `portfolio_${id}`,
    createdAt: now,
    updatedAt: now,
  };

  store.accounts.push(account);
  store.equityHistory[account.id] = [
    {
      timestamp: now,
      equity: account.initialCapital,
      cash: account.cashBalance,
      unrealizedPnL: 0,
      realizedPnL: 0,
    },
  ];
  return account;
}

export function updatePaperAccount(
  store: PaperTradingStore,
  accountId: string,
  req: UpdateAccountRequest
): TradingAccount {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error(`Cuenta no encontrada: ${accountId}`);

  if (req.name !== undefined && req.name.trim()) account.name = req.name.trim();
  if (req.description !== undefined) account.description = req.description.trim();
  if (req.baseCurrency === 'EUR' || req.baseCurrency === 'USD') {
    account.baseCurrency = req.baseCurrency;
  }
  if (req.leverage !== undefined) {
    account.leverage = Math.max(1, Math.min(20, Number(req.leverage) || 1));
  }
  if (req.initialCapital !== undefined) {
    const nextCap = Number(req.initialCapital);
    if (!Number.isFinite(nextCap) || nextCap <= 0) {
      throw new Error('El capital inicial debe ser mayor que 0.');
    }
    const delta = nextCap - account.initialCapital;
    account.initialCapital = roundNum(nextCap, 2);
    account.cashBalance = roundNum(Math.max(0, account.cashBalance + delta), 2);
  }
  if (req.commission) {
    account.commission = {
      mode: req.commission.mode ?? account.commission.mode,
      value: Math.max(0, Number(req.commission.value ?? account.commission.value)),
      minFee: Math.max(0, Number(req.commission.minFee ?? account.commission.minFee)),
      slippagePct: Math.max(
        0,
        Number(req.commission.slippagePct ?? account.commission.slippagePct)
      ),
    };
  }
  account.updatedAt = new Date().toISOString();
  recordEquitySnapshot(store, account.id);
  return account;
}

export function resetPaperAccount(
  store: PaperTradingStore,
  accountId: string
): TradingAccount {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error(`Cuenta no encontrada: ${accountId}`);

  const now = new Date().toISOString();
  account.cashBalance = account.initialCapital;
  account.updatedAt = now;

  store.orders = store.orders.filter((o) => o.accountId !== accountId);
  store.positions = store.positions.filter((p) => p.accountId !== accountId);
  store.executions = store.executions.filter((e) => e.accountId !== accountId);
  store.equityHistory[accountId] = [
    {
      timestamp: now,
      equity: account.initialCapital,
      cash: account.initialCapital,
      unrealizedPnL: 0,
      realizedPnL: 0,
    },
  ];
  return account;
}

export function computePositionUnrealizedPnL(
  pos: TradingPosition,
  currentPrice?: number
): number {
  if (pos.status !== 'OPEN') return 0;
  const px = currentPrice ?? pos.lastPrice ?? pos.avgEntryPrice;
  const diff = pos.side === 'LONG' ? px - pos.avgEntryPrice : pos.avgEntryPrice - px;
  return roundNum(diff * pos.quantity, 4);
}

export function computeAccountMetrics(
  store: PaperTradingStore,
  accountId: string,
  livePrices: Record<string, number> = {}
): AccountMetrics {
  const account = store.accounts.find((a) => a.id === accountId);
  if (!account) throw new Error(`Cuenta no encontrada: ${accountId}`);

  const positions = store.positions.filter((p) => p.accountId === accountId);
  const executions = store.executions.filter((e) => e.accountId === accountId);

  let openMarketExposure = 0;
  let unrealizedPnL = 0;

  for (const pos of positions) {
    if (pos.status !== 'OPEN') continue;
    const px = livePrices[pos.symbol.toUpperCase()] ?? pos.lastPrice ?? pos.avgEntryPrice;
    openMarketExposure += Math.abs(px * pos.quantity);
    unrealizedPnL += computePositionUnrealizedPnL(pos, px);
  }

  const realizedPnL = positions.reduce((acc, p) => acc + (p.realizedPnL || 0), 0);
  const totalCommissions = executions.reduce((acc, e) => acc + (e.commission || 0), 0);

  // En nuestro modelo contable:
  // Al abrir LONG o SHORT reservamos margen = (notional / leverage) NO descontando todo el notional en cortos;
  // Simplificado y consistente para Long & Short con margen:
  // cashBalance = initialCapital + realizedPnL - totalCommissions (efectivo libre + margen = cashBalance;
  // equity = cashBalance + unrealizedPnL)
  const usedMargin = roundNum(openMarketExposure / Math.max(1, account.leverage), 2);
  const equity = roundNum(account.cashBalance + unrealizedPnL, 2);
  const freeMargin = Math.max(0, equity - usedMargin);
  const buyingPower = roundNum(freeMargin * Math.max(1, account.leverage), 2);

  const totalPnL = roundNum(equity - account.initialCapital, 2);
  const totalPnLPct =
    account.initialCapital > 0 ? roundNum((totalPnL / account.initialCapital) * 100, 2) : 0;

  // Estadísticas de operaciones cerradas
  const closedPositions = positions.filter((p) => p.status === 'CLOSED');
  let winningTrades = 0;
  let losingTrades = 0;
  let grossWins = 0;
  let grossLosses = 0;

  for (const cp of closedPositions) {
    const net = cp.realizedPnL - cp.totalCommission;
    if (net > 0) {
      winningTrades++;
      grossWins += net;
    } else if (net < 0) {
      losingTrades++;
      grossLosses += Math.abs(net);
    }
  }

  const closedTradesCount = closedPositions.length;
  const winRatePct =
    closedTradesCount > 0 ? roundNum((winningTrades / closedTradesCount) * 100, 1) : 0;
  const profitFactor =
    grossLosses > 0 ? roundNum(grossWins / grossLosses, 2) : grossWins > 0 ? 99 : null;

  const history = store.equityHistory[accountId] || [];
  let peak = account.initialCapital;
  let maxDd = 0;
  for (const pt of [...history, { equity }]) {
    if (pt.equity > peak) peak = pt.equity;
    if (peak > 0) {
      const dd = ((peak - pt.equity) / peak) * 100;
      if (dd > maxDd) maxDd = dd;
    }
  }

  return {
    accountId,
    initialCapital: account.initialCapital,
    cashBalance: roundNum(account.cashBalance, 2),
    openMarketExposure: roundNum(openMarketExposure, 2),
    usedMargin,
    buyingPower,
    unrealizedPnL: roundNum(unrealizedPnL, 2),
    realizedPnL: roundNum(realizedPnL, 2),
    totalPnL,
    totalPnLPct,
    equity,
    totalCommissions: roundNum(totalCommissions, 2),
    closedTradesCount,
    winningTrades,
    losingTrades,
    winRatePct,
    profitFactor,
    maxDrawdownPct: roundNum(maxDd, 2),
  };
}

function recordEquitySnapshot(
  store: PaperTradingStore,
  accountId: string,
  livePrices: Record<string, number> = {}
) {
  const m = computeAccountMetrics(store, accountId, livePrices);
  const list = store.equityHistory[accountId] || [];
  const snap: EquitySnapshot = {
    timestamp: new Date().toISOString(),
    equity: m.equity,
    cash: m.cashBalance,
    unrealizedPnL: m.unrealizedPnL,
    realizedPnL: m.realizedPnL,
  };
  list.push(snap);
  // Conservar hasta 500 puntos históricos
  store.equityHistory[accountId] = list.length > 500 ? list.slice(-500) : list;
}

/**
 * Aplica la ejecución de una orden (compra o venta) a las posiciones abiertas (LONG o SHORT),
 * calculando P&L realizado, comisiones, cierre parcial/total o giro de posición,
 * y disparando reglas OCO / OTO / Breakeven.
 */
export function fillOrderAtPrice(
  store: PaperTradingStore,
  order: TradingOrder,
  rawPrice: number,
  executedAt = new Date().toISOString()
): TradingExecution {
  const account = store.accounts.find((a) => a.id === order.accountId);
  if (!account) throw new Error(`Cuenta no encontrada: ${order.accountId}`);

  // Aplicamos slippage a órdenes de mercado / stop; las limitadas ejecutan al mejor precio (limitPrice o rawPrice)
  let fillPrice = rawPrice;
  if (order.type === 'MARKET' || order.type === 'STOP' || order.type === 'TRAILING_STOP') {
    fillPrice = applySlippage(rawPrice, order.side, account.commission.slippagePct);
  } else if (order.type === 'LIMIT' || order.type === 'STOP_LIMIT') {
    if (order.limitPrice !== undefined) {
      fillPrice =
        order.side === 'BUY'
          ? Math.min(rawPrice, order.limitPrice)
          : Math.max(rawPrice, order.limitPrice);
    }
  }
  fillPrice = roundNum(fillPrice, 6);

  const qty = roundNum(order.quantity, 6);
  const notional = roundNum(qty * fillPrice, 4);
  const commission = calculateCommission(notional, account.commission);

  const symbolUpper = order.symbol.toUpperCase();
  const openPos = store.positions.find(
    (p) =>
      p.accountId === account.id &&
      p.symbol.toUpperCase() === symbolUpper &&
      p.status === 'OPEN'
  );

  let realizedPnL = 0;
  let remainingOpenQtyAfterFill = 0;
  let resultingAvgEntry = fillPrice;

  if (!openPos) {
    // Abrir nueva posición LONG o SHORT
    const newPos: TradingPosition = {
      id: uid('pos'),
      accountId: account.id,
      symbol: symbolUpper,
      assetName: order.assetName || symbolUpper,
      currency: order.currency || account.baseCurrency,
      assetClass: order.assetClass || 'Acción',
      side: order.side === 'BUY' ? 'LONG' : 'SHORT',
      quantity: qty,
      avgEntryPrice: fillPrice,
      lastPrice: fillPrice,
      realizedPnL: 0,
      totalCommission: commission,
      status: 'OPEN',
      openedAt: executedAt,
      entryOrderId: order.id,
      notes: order.notes,
    };
    store.positions.push(newPos);
    remainingOpenQtyAfterFill = qty;
    resultingAvgEntry = fillPrice;
  } else {
    const isSameDirection =
      (openPos.side === 'LONG' && order.side === 'BUY') ||
      (openPos.side === 'SHORT' && order.side === 'SELL');

    if (isSameDirection) {
      // Añadir a la posición existente (promediando precio de entrada)
      const totalQty = roundNum(openPos.quantity + qty, 6);
      const weightedEntry =
        (openPos.avgEntryPrice * openPos.quantity + fillPrice * qty) / totalQty;
      openPos.quantity = totalQty;
      openPos.avgEntryPrice = roundNum(weightedEntry, 6);
      openPos.lastPrice = fillPrice;
      openPos.totalCommission = roundNum(openPos.totalCommission + commission, 4);
      remainingOpenQtyAfterFill = totalQty;
      resultingAvgEntry = openPos.avgEntryPrice;
    } else {
      // Reducir, cerrar o girar la posición existente
      const closingQty = Math.min(openPos.quantity, qty);
      const pnlPerUnit =
        openPos.side === 'LONG'
          ? fillPrice - openPos.avgEntryPrice
          : openPos.avgEntryPrice - fillPrice;
      realizedPnL = roundNum(pnlPerUnit * closingQty, 4);

      if (qty < openPos.quantity - 1e-8) {
        // Cierre parcial: creamos registro histórico cerrado para el parcial y dejamos viva la parte restante
        const closedPortion: TradingPosition = {
          ...openPos,
          id: uid('pos'),
          quantity: roundNum(closingQty, 6),
          lastPrice: fillPrice,
          closePrice: fillPrice,
          realizedPnL,
          totalCommission: commission,
          status: 'CLOSED',
          closedAt: executedAt,
          notes: order.notes || `Cierre parcial (${order.role || order.type})`,
        };
        store.positions.push(closedPortion);

        openPos.quantity = roundNum(openPos.quantity - closingQty, 6);
        openPos.lastPrice = fillPrice;
        remainingOpenQtyAfterFill = openPos.quantity;
        resultingAvgEntry = openPos.avgEntryPrice;
      } else if (Math.abs(qty - openPos.quantity) <= 1e-8) {
        // Cierre total exacto
        openPos.status = 'CLOSED';
        openPos.closePrice = fillPrice;
        openPos.lastPrice = fillPrice;
        openPos.closedAt = executedAt;
        openPos.realizedPnL = roundNum(openPos.realizedPnL + realizedPnL, 4);
        openPos.totalCommission = roundNum(openPos.totalCommission + commission, 4);
        remainingOpenQtyAfterFill = 0;
      } else {
        // Giro de posición (flip): cierra actual y abre el exceso en sentido contrario
        const excessQty = roundNum(qty - openPos.quantity, 6);
        openPos.status = 'CLOSED';
        openPos.closePrice = fillPrice;
        openPos.lastPrice = fillPrice;
        openPos.closedAt = executedAt;
        openPos.realizedPnL = roundNum(openPos.realizedPnL + realizedPnL, 4);
        openPos.totalCommission = roundNum(openPos.totalCommission + commission, 4);

        const flippedPos: TradingPosition = {
          id: uid('pos'),
          accountId: account.id,
          symbol: symbolUpper,
          assetName: order.assetName || symbolUpper,
          currency: order.currency || account.baseCurrency,
          assetClass: order.assetClass || 'Acción',
          side: order.side === 'BUY' ? 'LONG' : 'SHORT',
          quantity: excessQty,
          avgEntryPrice: fillPrice,
          lastPrice: fillPrice,
          realizedPnL: 0,
          totalCommission: 0,
          status: 'OPEN',
          openedAt: executedAt,
          entryOrderId: order.id,
          notes: order.notes,
        };
        store.positions.push(flippedPos);
        remainingOpenQtyAfterFill = excessQty;
        resultingAvgEntry = fillPrice;
      }
    }
  }

  // Actualizar caja neta de la cuenta: suma P&L realizado y descuenta comisión
  account.cashBalance = roundNum(account.cashBalance + realizedPnL - commission, 4);
  account.updatedAt = executedAt;

  // Marcar orden como FILLED
  order.status = 'FILLED';
  order.filledPrice = fillPrice;
  order.filledAt = executedAt;
  order.commissionPaid = commission;
  order.updatedAt = executedAt;

  const execution: TradingExecution = {
    id: uid('exec'),
    accountId: account.id,
    orderId: order.id,
    symbol: symbolUpper,
    side: order.side,
    orderType: order.type,
    quantity: qty,
    price: fillPrice,
    notional,
    commission,
    realizedPnL,
    executedAt,
    role: order.role,
    notes: order.notes,
  };
  store.executions.unshift(execution);

  // 1. Si tiene ocoGroupId, cancelar hermanos OCO (excepto si fue TP1 parcial con TP2 pendiente)
  if (order.ocoGroupId) {
    for (const sibling of store.orders) {
      if (sibling.id === order.id) continue;
      if (sibling.ocoGroupId !== order.ocoGroupId) continue;
      if (sibling.status !== 'WORKING' && sibling.status !== 'PENDING_TRIGGER') continue;

      // Caso especial Bracket con TP1 parcial + TP2 + SL:
      if (order.role === 'TAKE_PROFIT_1' && remainingOpenQtyAfterFill > 0) {
        if (sibling.role === 'STOP_LOSS') {
          // Ajustar cantidad del SL a lo que queda abierto y mover a Breakeven si está activado
          sibling.quantity = remainingOpenQtyAfterFill;
          if (order.breakevenOnFill) {
            sibling.stopPrice = resultingAvgEntry;
            sibling.notes = `${sibling.notes || 'Stop Loss'} [Breakeven tras TP1]`.trim();
          }
          sibling.updatedAt = executedAt;
          continue;
        }
        if (sibling.role === 'TAKE_PROFIT_2') {
          // TP2 permanece vivo para cerrar el resto
          continue;
        }
      }

      // En cualquier otro caso OCO (SL tocado, TP único o TP2 tocado, o pareja OCO): cancelar hermanos
      sibling.status = 'CANCELLED';
      sibling.updatedAt = executedAt;
    }
  }

  // 2. Promover órdenes hijas OTO / Bracket (parentOrderId === order.id) de PENDING_TRIGGER -> WORKING
  for (const child of store.orders) {
    if (child.parentOrderId === order.id && child.status === 'PENDING_TRIGGER') {
      child.status = 'WORKING';
      child.updatedAt = executedAt;
      if (child.type === 'TRAILING_STOP') {
        child.trailRefPrice = fillPrice;
        child.stopPrice = computeTrailingStopPrice(child, fillPrice);
      }
    }
  }

  recordEquitySnapshot(store, account.id, { [symbolUpper]: fillPrice });
  return execution;
}

export function computeTrailingStopPrice(
  order: TradingOrder,
  refPrice: number
): number {
  const dist =
    order.trailPercent && order.trailPercent > 0
      ? refPrice * (order.trailPercent / 100)
      : Math.max(0, order.trailAmount || 0);
  return roundNum(order.side === 'SELL' ? refPrice - dist : refPrice + dist, 6);
}

export function placePaperOrder(
  store: PaperTradingStore,
  req: PlaceOrderRequest
): { orders: TradingOrder[]; executions: TradingExecution[] } {
  const account = store.accounts.find((a) => a.id === req.accountId);
  if (!account) throw new Error(`Cuenta no encontrada: ${req.accountId}`);

  const qty = Number(req.quantity);
  if (!Number.isFinite(qty) || qty <= 0) {
    throw new Error('La cantidad debe ser mayor que 0.');
  }
  const mktPx = Number(req.currentMarketPrice);
  if (!Number.isFinite(mktPx) || mktPx <= 0) {
    throw new Error('Precio de mercado no válido.');
  }

  // Validación básica de buying power para entradas
  const refPrice = req.limitPrice || req.stopPrice || mktPx;
  const estNotional = qty * refPrice;
  const metrics = computeAccountMetrics(store, account.id, {
    [req.symbol.toUpperCase()]: mktPx,
  });
  const openSame = store.positions.find(
    (p) =>
      p.accountId === account.id &&
      p.symbol.toUpperCase() === req.symbol.toUpperCase() &&
      p.status === 'OPEN'
  );
  const isReducing =
    openSame &&
    ((openSame.side === 'LONG' && req.side === 'SELL') ||
      (openSame.side === 'SHORT' && req.side === 'BUY'));

  if (!isReducing && estNotional > metrics.buyingPower * 1.001) {
    throw new Error(
      `Poder de compra insuficiente (${metrics.buyingPower.toFixed(2)} ${account.baseCurrency} disponibles frente a ${estNotional.toFixed(2)} nocional).`
    );
  }

  const now = new Date().toISOString();
  const groupId = uid('grp');
  const orderClass =
    req.orderClass ||
    (req.stopLossPrice || req.takeProfitPrice
      ? 'BRACKET'
      : req.ocoLeg
      ? 'OCO'
      : req.otoChild
      ? 'OTO'
      : 'SIMPLE');

  const symbolUpper = req.symbol.toUpperCase();
  const createdOrders: TradingOrder[] = [];
  const createdExecutions: TradingExecution[] = [];

  // Orden principal
  const mainOrder: TradingOrder = {
    id: uid('ord'),
    clientOrderId: uid('cli'),
    accountId: account.id,
    symbol: symbolUpper,
    assetName: req.assetName || symbolUpper,
    currency: req.currency || account.baseCurrency,
    assetClass: req.assetClass || 'Acción',
    side: req.side,
    type: req.type,
    orderClass,
    quantity: roundNum(qty, 6),
    limitPrice: req.limitPrice,
    stopPrice: req.stopPrice,
    trailPercent: req.trailPercent,
    trailAmount: req.trailAmount,
    trailRefPrice: req.type === 'TRAILING_STOP' ? mktPx : undefined,
    timeInForce: req.timeInForce || 'GTC',
    status: 'WORKING',
    groupId,
    role: orderClass === 'OCO' ? 'OCO_LEG' : 'ENTRY',
    notes: req.notes,
    createdAt: now,
    updatedAt: now,
  };

  if (mainOrder.type === 'TRAILING_STOP') {
    mainOrder.stopPrice = computeTrailingStopPrice(mainOrder, mktPx);
  }

  store.orders.unshift(mainOrder);
  createdOrders.push(mainOrder);

  // Patas Bracket (Stop Loss + Take Profit 1 / Take Profit 2)
  const exitSide: OrderSide = req.side === 'BUY' ? 'SELL' : 'BUY';
  if (req.stopLossPrice || req.takeProfitPrice) {
    const ocoBracketId = uid('oco');

    if (req.stopLossPrice && Number.isFinite(req.stopLossPrice)) {
      const slOrder: TradingOrder = {
        id: uid('ord'),
        clientOrderId: uid('cli'),
        accountId: account.id,
        symbol: symbolUpper,
        assetName: mainOrder.assetName,
        currency: mainOrder.currency,
        assetClass: mainOrder.assetClass,
        side: exitSide,
        type: 'STOP',
        orderClass: 'BRACKET',
        quantity: roundNum(qty, 6),
        stopPrice: roundNum(req.stopLossPrice, 6),
        timeInForce: 'GTC',
        status: 'PENDING_TRIGGER',
        groupId,
        parentOrderId: mainOrder.id,
        ocoGroupId: ocoBracketId,
        role: 'STOP_LOSS',
        notes: 'Stop Loss (Bracket)',
        createdAt: now,
        updatedAt: now,
      };
      store.orders.unshift(slOrder);
      createdOrders.push(slOrder);
    }

    if (req.takeProfitPrice && Number.isFinite(req.takeProfitPrice)) {
      const hasTp2 = Boolean(req.takeProfit2Price && Number.isFinite(req.takeProfit2Price));
      const tp1Ratio = hasTp2
        ? Math.max(10, Math.min(90, Number(req.partialTp1Pct) || 50)) / 100
        : 1;
      const tp1Qty = roundNum(qty * tp1Ratio, 6);
      const tp2Qty = roundNum(qty - tp1Qty, 6);

      const tp1Order: TradingOrder = {
        id: uid('ord'),
        clientOrderId: uid('cli'),
        accountId: account.id,
        symbol: symbolUpper,
        assetName: mainOrder.assetName,
        currency: mainOrder.currency,
        assetClass: mainOrder.assetClass,
        side: exitSide,
        type: 'LIMIT',
        orderClass: 'BRACKET',
        quantity: tp1Qty,
        limitPrice: roundNum(req.takeProfitPrice, 6),
        timeInForce: 'GTC',
        status: 'PENDING_TRIGGER',
        groupId,
        parentOrderId: mainOrder.id,
        ocoGroupId: ocoBracketId,
        role: 'TAKE_PROFIT_1',
        breakevenOnFill: Boolean(hasTp2 && req.breakevenOnTp1),
        notes: hasTp2 ? 'TP1 Parcial (Bracket)' : 'Take Profit (Bracket)',
        createdAt: now,
        updatedAt: now,
      };
      store.orders.unshift(tp1Order);
      createdOrders.push(tp1Order);

      if (hasTp2 && tp2Qty > 0 && req.takeProfit2Price) {
        const tp2Order: TradingOrder = {
          id: uid('ord'),
          clientOrderId: uid('cli'),
          accountId: account.id,
          symbol: symbolUpper,
          assetName: mainOrder.assetName,
          currency: mainOrder.currency,
          assetClass: mainOrder.assetClass,
          side: exitSide,
          type: 'LIMIT',
          orderClass: 'BRACKET',
          quantity: tp2Qty,
          limitPrice: roundNum(req.takeProfit2Price, 6),
          timeInForce: 'GTC',
          status: 'PENDING_TRIGGER',
          groupId,
          parentOrderId: mainOrder.id,
          ocoGroupId: ocoBracketId,
          role: 'TAKE_PROFIT_2',
          notes: 'TP2 Objetivo Final (Bracket)',
          createdAt: now,
          updatedAt: now,
        };
        store.orders.unshift(tp2Order);
        createdOrders.push(tp2Order);
      }
    }
  }

  // Pata OCO (pareja mutua: si entra una, cancela la otra)
  if (orderClass === 'OCO' && req.ocoLeg) {
    const ocoId = uid('oco');
    mainOrder.ocoGroupId = ocoId;
    const secondLeg: TradingOrder = {
      id: uid('ord'),
      clientOrderId: uid('cli'),
      accountId: account.id,
      symbol: symbolUpper,
      assetName: mainOrder.assetName,
      currency: mainOrder.currency,
      assetClass: mainOrder.assetClass,
      side: req.ocoLeg.side,
      type: req.ocoLeg.type,
      orderClass: 'OCO',
      quantity: roundNum(req.ocoLeg.quantity || qty, 6),
      limitPrice: req.ocoLeg.limitPrice,
      stopPrice: req.ocoLeg.stopPrice,
      trailPercent: req.ocoLeg.trailPercent,
      trailAmount: req.ocoLeg.trailAmount,
      trailRefPrice: req.ocoLeg.type === 'TRAILING_STOP' ? mktPx : undefined,
      timeInForce: req.timeInForce || 'GTC',
      status: 'WORKING',
      groupId,
      ocoGroupId: ocoId,
      role: 'OCO_LEG',
      notes: req.ocoLeg.notes || 'Orden Pareja OCO',
      createdAt: now,
      updatedAt: now,
    };
    if (secondLeg.type === 'TRAILING_STOP') {
      secondLeg.stopPrice = computeTrailingStopPrice(secondLeg, mktPx);
    }
    store.orders.unshift(secondLeg);
    createdOrders.push(secondLeg);
  }

  // Pata OTO (orden hija encadenada: solo se activa cuando se ejecuta la orden padre)
  if (req.otoChild) {
    const childOrder: TradingOrder = {
      id: uid('ord'),
      clientOrderId: uid('cli'),
      accountId: account.id,
      symbol: symbolUpper,
      assetName: mainOrder.assetName,
      currency: mainOrder.currency,
      assetClass: mainOrder.assetClass,
      side: req.otoChild.side,
      type: req.otoChild.type,
      orderClass: 'OTO',
      quantity: roundNum(req.otoChild.quantity || qty, 6),
      limitPrice: req.otoChild.limitPrice,
      stopPrice: req.otoChild.stopPrice,
      trailPercent: req.otoChild.trailPercent,
      trailAmount: req.otoChild.trailAmount,
      timeInForce: req.timeInForce || 'GTC',
      status: 'PENDING_TRIGGER',
      groupId,
      parentOrderId: mainOrder.id,
      role: 'OTO_CHILD',
      notes: req.otoChild.notes || 'Orden Condicionada (OTO)',
      createdAt: now,
      updatedAt: now,
    };
    store.orders.unshift(childOrder);
    createdOrders.push(childOrder);
  }

  // Si la orden principal es MARKET (o una LIMIT que ya es ejecutable inmediatamente), ejecutarla ahora
  if (mainOrder.type === 'MARKET') {
    const exec = fillOrderAtPrice(store, mainOrder, mktPx, now);
    createdExecutions.push(exec);
  } else {
    const evalRes = evaluateSymbolPrice(store, symbolUpper, mktPx, mktPx, mktPx, now);
    createdExecutions.push(...evalRes.executions);
  }

  return { orders: createdOrders, executions: createdExecutions };
}

export function modifyPaperOrder(
  store: PaperTradingStore,
  orderId: string,
  patch: ModifyOrderRequest
): TradingOrder {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) throw new Error(`Orden no encontrada: ${orderId}`);
  if (order.status !== 'WORKING' && order.status !== 'PENDING_TRIGGER') {
    throw new Error(`No se puede modificar una orden en estado ${order.status}.`);
  }

  if (patch.quantity !== undefined && patch.quantity > 0) {
    order.quantity = roundNum(patch.quantity, 6);
  }
  if (patch.limitPrice !== undefined) {
    order.limitPrice = roundNum(patch.limitPrice, 6);
  }
  if (patch.stopPrice !== undefined) {
    order.stopPrice = roundNum(patch.stopPrice, 6);
    order.stopTriggered = false;
  }
  if (patch.trailPercent !== undefined) {
    order.trailPercent = patch.trailPercent;
    if (order.trailRefPrice) {
      order.stopPrice = computeTrailingStopPrice(order, order.trailRefPrice);
    }
  }
  if (patch.trailAmount !== undefined) {
    order.trailAmount = patch.trailAmount;
    if (order.trailRefPrice) {
      order.stopPrice = computeTrailingStopPrice(order, order.trailRefPrice);
    }
  }
  if (patch.notes !== undefined) order.notes = patch.notes;
  order.updatedAt = new Date().toISOString();
  return order;
}

export function cancelPaperOrder(
  store: PaperTradingStore,
  orderId: string
): TradingOrder[] {
  const order = store.orders.find((o) => o.id === orderId);
  if (!order) throw new Error(`Orden no encontrada: ${orderId}`);

  const now = new Date().toISOString();
  const cancelled: TradingOrder[] = [];

  if (order.status === 'WORKING' || order.status === 'PENDING_TRIGGER') {
    order.status = 'CANCELLED';
    order.updatedAt = now;
    cancelled.push(order);
  }

  // Cancelar también órdenes hijas que dependían de esta orden padre (que aún estaban en PENDING_TRIGGER)
  for (const child of store.orders) {
    if (child.parentOrderId === order.id && child.status === 'PENDING_TRIGGER') {
      child.status = 'CANCELLED';
      child.updatedAt = now;
      cancelled.push(child);
    }
  }

  return cancelled;
}

export function closePaperPosition(
  store: PaperTradingStore,
  accountId: string,
  positionId: string,
  marketPrice: number,
  closePct = 100
): { executions: TradingExecution[]; position: TradingPosition } {
  const pos = store.positions.find(
    (p) => p.id === positionId && p.accountId === accountId && p.status === 'OPEN'
  );
  if (!pos) throw new Error('Posición abierta no encontrada.');

  const pct = Math.max(1, Math.min(100, Number(closePct) || 100)) / 100;
  const qtyToClose = pct >= 0.999 ? pos.quantity : roundNum(pos.quantity * pct, 6);
  const exitSide: OrderSide = pos.side === 'LONG' ? 'SELL' : 'BUY';

  const { executions } = placePaperOrder(store, {
    accountId,
    symbol: pos.symbol,
    assetName: pos.assetName,
    currency: pos.currency,
    assetClass: pos.assetClass,
    side: exitSide,
    type: 'MARKET',
    orderClass: 'SIMPLE',
    quantity: qtyToClose,
    currentMarketPrice: marketPrice,
    notes: pct < 0.999 ? `Cierre parcial manual (${Math.round(pct * 100)}%)` : 'Cierre manual a mercado',
  });

  // Si se cerró al 100%, cancelar órdenes SL/TP huérfanas de este símbolo que pertenecieran a esta entrada
  if (pct >= 0.999 && pos.entryOrderId) {
    const now = new Date().toISOString();
    for (const o of store.orders) {
      if (
        o.accountId === accountId &&
        o.parentOrderId === pos.entryOrderId &&
        (o.status === 'WORKING' || o.status === 'PENDING_TRIGGER')
      ) {
        o.status = 'CANCELLED';
        o.updatedAt = now;
      }
    }
  }

  return { executions, position: pos };
}

/**
 * Evalúa todas las órdenes WORKING de un símbolo contra el último tick (price, high, low).
 * Repite hasta estabilidad para soportar cadenas OTO instantáneas si se cumplen en el mismo tick.
 */
export function evaluateSymbolPrice(
  store: PaperTradingStore,
  symbol: string,
  price: number,
  high = price,
  low = price,
  timestamp = new Date().toISOString()
): { filledOrders: TradingOrder[]; executions: TradingExecution[] } {
  const symbolUpper = symbol.toUpperCase();
  const hi = Math.max(price, high);
  const lo = Math.min(price, low);

  // Actualizar último precio de posiciones abiertas
  for (const pos of store.positions) {
    if (pos.status === 'OPEN' && pos.symbol.toUpperCase() === symbolUpper) {
      pos.lastPrice = price;
    }
  }

  const filledOrders: TradingOrder[] = [];
  const executions: TradingExecution[] = [];

  for (let pass = 0; pass < 4; pass++) {
    let anyFillThisPass = false;
    const working = store.orders.filter(
      (o) => o.symbol.toUpperCase() === symbolUpper && o.status === 'WORKING'
    );

    for (const order of working) {
      if (order.status !== 'WORKING') continue;

      let shouldFill = false;
      let fillPx = price;

      if (order.type === 'LIMIT' && order.limitPrice !== undefined) {
        if (order.side === 'BUY' && lo <= order.limitPrice) {
          shouldFill = true;
          fillPx = Math.min(price, order.limitPrice);
        } else if (order.side === 'SELL' && hi >= order.limitPrice) {
          shouldFill = true;
          fillPx = Math.max(price, order.limitPrice);
        }
      } else if (order.type === 'STOP' && order.stopPrice !== undefined) {
        if (order.side === 'BUY' && hi >= order.stopPrice) {
          shouldFill = true;
          fillPx = Math.max(price, order.stopPrice);
        } else if (order.side === 'SELL' && lo <= order.stopPrice) {
          shouldFill = true;
          fillPx = Math.min(price, order.stopPrice);
        }
      } else if (
        order.type === 'STOP_LIMIT' &&
        order.stopPrice !== undefined &&
        order.limitPrice !== undefined
      ) {
        if (!order.stopTriggered) {
          if (
            (order.side === 'BUY' && hi >= order.stopPrice) ||
            (order.side === 'SELL' && lo <= order.stopPrice)
          ) {
            order.stopTriggered = true;
            order.updatedAt = timestamp;
          }
        }
        if (order.stopTriggered) {
          if (order.side === 'BUY' && lo <= order.limitPrice) {
            shouldFill = true;
            fillPx = Math.min(price, order.limitPrice);
          } else if (order.side === 'SELL' && hi >= order.limitPrice) {
            shouldFill = true;
            fillPx = Math.max(price, order.limitPrice);
          }
        }
      } else if (order.type === 'TRAILING_STOP') {
        const ref = order.trailRefPrice ?? price;
        if (order.side === 'SELL') {
          // Trailing stop de venta (protege un LONG): sube la referencia si hay nuevo máximo
          if (hi > ref) {
            order.trailRefPrice = hi;
            order.stopPrice = computeTrailingStopPrice(order, hi);
            order.updatedAt = timestamp;
          }
          if (order.stopPrice !== undefined && lo <= order.stopPrice) {
            shouldFill = true;
            fillPx = Math.min(price, order.stopPrice);
          }
        } else {
          // Trailing stop de compra (protege un SHORT): baja la referencia si hay nuevo mínimo
          if (lo < ref) {
            order.trailRefPrice = lo;
            order.stopPrice = computeTrailingStopPrice(order, lo);
            order.updatedAt = timestamp;
          }
          if (order.stopPrice !== undefined && hi >= order.stopPrice) {
            shouldFill = true;
            fillPx = Math.max(price, order.stopPrice);
          }
        }
      }

      if (shouldFill) {
        const exec = fillOrderAtPrice(store, order, fillPx, timestamp);
        filledOrders.push(order);
        executions.push(exec);
        anyFillThisPass = true;
      }
    }

    if (!anyFillThisPass) break;
  }

  return { filledOrders, executions };
}
