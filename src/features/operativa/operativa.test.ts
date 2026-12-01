import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  computeAccountMetrics,
  createInitialPaperStore,
  createPaperAccount,
  evaluateSymbolPrice,
  placePaperOrder,
  resetPaperAccount,
  updatePaperAccount,
} from '../../../server/trading/paperEngine';
import { evaluatePortfolioPosition } from '../portfolio/engine/valuation';
import type { PortfolioProfile } from '../portfolio/engine/types';
import { mergePaperProfilesIntoPortfolios } from './utils/paperPortfolioSync';

describe('Operativa Paper Trading — Motor de Órdenes Condicionales y Carteras', () => {
  it('permite crear cuenta, ajustar capital y comisiones, operar cortos y calcular P&L exacto', () => {
    const store = createInitialPaperStore();
    const acc = createPaperAccount(store, {
      name: 'Swing Cortos',
      baseCurrency: 'EUR',
      initialCapital: 10000,
      leverage: 2,
      commission: { mode: 'fixed', value: 2, minFee: 2, slippagePct: 0 },
    });

    // Ajustar capital inicial a 15000 (+5000 también en caja)
    updatePaperAccount(store, acc.id, { initialCapital: 15000 });
    assert.equal(acc.initialCapital, 15000);
    assert.equal(acc.cashBalance, 15000);

    // Abrir CORTO de 10 acciones a 100 € (comisión fija 2 €)
    const openRes = placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'AAPL',
      side: 'SELL',
      type: 'MARKET',
      quantity: 10,
      currentMarketPrice: 100,
    });
    assert.equal(openRes.executions.length, 1);
    assert.equal(openRes.executions[0].commission, 2);

    // Si el precio cae a 90 €, el CORTO gana +100 € no realizados
    const mMid = computeAccountMetrics(store, acc.id, { AAPL: 90 });
    assert.equal(mMid.unrealizedPnL, 100);
    assert.equal(mMid.equity, 15098); // 15000 - 2 comision + 100

    // Cerrar corto comprando 10 a 90 € (comisión 2 €) -> +100 realizado, -4 comisiones totales => 15096 €
    placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'AAPL',
      side: 'BUY',
      type: 'MARKET',
      quantity: 10,
      currentMarketPrice: 90,
    });
    const mAfter = computeAccountMetrics(store, acc.id, { AAPL: 90 });
    assert.equal(mAfter.realizedPnL, 100);
    assert.equal(mAfter.totalCommissions, 4);
    assert.equal(mAfter.equity, 15096);
    assert.equal(mAfter.winningTrades, 1);

    // Resetear devuelve exactamente al capital inicial
    resetPaperAccount(store, acc.id);
    const mReset = computeAccountMetrics(store, acc.id);
    assert.equal(mReset.equity, 15000);
    assert.equal(mReset.closedTradesCount, 0);
  });

  it('ejecuta Bracket con TP1 parcial (50%), mueve SL a Breakeven y cancela SL al tocar TP2', () => {
    const store = createInitialPaperStore();
    const acc = store.accounts[0];
    updatePaperAccount(store, acc.id, {
      commission: { mode: 'fixed', value: 0, minFee: 0, slippagePct: 0 },
    });

    // Limit BUY 10 @ 100 con SL 95, TP1 110 (50% + BE) y TP2 120
    const placed = placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'MSFT',
      side: 'BUY',
      type: 'LIMIT',
      orderClass: 'BRACKET',
      quantity: 10,
      limitPrice: 100,
      currentMarketPrice: 104,
      stopLossPrice: 95,
      takeProfitPrice: 110,
      takeProfit2Price: 120,
      partialTp1Pct: 50,
      breakevenOnTp1: true,
    });

    assert.equal(placed.orders.length, 4); // Entry + SL + TP1 + TP2
    const sl = placed.orders.find((o) => o.role === 'STOP_LOSS')!;
    const tp1 = placed.orders.find((o) => o.role === 'TAKE_PROFIT_1')!;
    const tp2 = placed.orders.find((o) => o.role === 'TAKE_PROFIT_2')!;
    assert.equal(sl.status, 'PENDING_TRIGGER');
    assert.equal(tp1.status, 'PENDING_TRIGGER');
    assert.equal(tp2.status, 'PENDING_TRIGGER');

    // Baja a 100 -> ejecuta Entry y promueve SL, TP1, TP2 a WORKING
    evaluateSymbolPrice(store, 'MSFT', 100, 101, 99.5);
    assert.equal(sl.status, 'WORKING');
    assert.equal(tp1.status, 'WORKING');
    assert.equal(tp2.status, 'WORKING');

    // Sube a 110 -> llena TP1 (5 unid), mueve SL a Breakeven (100) y reduce SL qty a 5; TP2 sigue WORKING
    evaluateSymbolPrice(store, 'MSFT', 110, 111, 108);
    assert.equal(tp1.status, 'FILLED');
    assert.equal(sl.status, 'WORKING');
    assert.equal(sl.stopPrice, 100);
    assert.equal(sl.quantity, 5);
    assert.equal(tp2.status, 'WORKING');

    // Sube a 120 -> llena TP2 (5 unid) y cancela automáticamente SL (OCO)
    evaluateSymbolPrice(store, 'MSFT', 120, 121, 118);
    assert.equal(tp2.status, 'FILLED');
    assert.equal(sl.status, 'CANCELLED');

    const m = computeAccountMetrics(store, acc.id, { MSFT: 120 });
    // 5*(110-100) + 5*(120-100) = 50 + 100 = +150
    assert.equal(m.realizedPnL, 150);
  });

  it('ejecuta órdenes OCO (cancela pareja), OTO (activa hija al llenarse padre) y Trailing Stop', () => {
    const store = createInitialPaperStore();
    const acc = store.accounts[0];
    updatePaperAccount(store, acc.id, {
      commission: { mode: 'fixed', value: 0, minFee: 0, slippagePct: 0 },
    });

    // 1. OCO: BUY LIMIT 95 vs BUY STOP 105 (si entra una, cancela la otra)
    const oco = placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'NVDA',
      side: 'BUY',
      type: 'LIMIT',
      orderClass: 'OCO',
      quantity: 5,
      limitPrice: 95,
      currentMarketPrice: 100,
      ocoLeg: { side: 'BUY', type: 'STOP', quantity: 5, stopPrice: 105 },
    });
    assert.equal(oco.orders.length, 2);
    evaluateSymbolPrice(store, 'NVDA', 106, 106, 104);
    assert.equal(oco.orders[1].status, 'FILLED');
    assert.equal(oco.orders[0].status, 'CANCELLED');

    // 2. OTO: Padre BUY LIMIT @ 50 -> Hija SELL TRAILING_STOP 5%
    const oto = placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'SAN.MC',
      side: 'BUY',
      type: 'LIMIT',
      orderClass: 'OTO',
      quantity: 20,
      limitPrice: 50,
      currentMarketPrice: 52,
      otoChild: { side: 'SELL', type: 'TRAILING_STOP', quantity: 20, trailPercent: 5 },
    });
    const parent = oto.orders[0];
    const child = oto.orders[1];
    assert.equal(child.status, 'PENDING_TRIGGER');

    // Precio cae a 50 -> entra padre y se activa trailing stop en 47.50 (50 * 0.95)
    evaluateSymbolPrice(store, 'SAN.MC', 50, 50, 49.8);
    assert.equal(parent.status, 'FILLED');
    assert.equal(child.status, 'WORKING');
    assert.equal(child.stopPrice, 47.5);

    // Precio sube a 60 -> el trailing stop sube automáticamente a 57.0 (60 * 0.95)
    evaluateSymbolPrice(store, 'SAN.MC', 60, 60, 58);
    assert.equal(child.status, 'WORKING');
    assert.equal(child.stopPrice, 57);

    // Precio corrige a 56.5 -> salta el trailing stop protegiendo ganancia
    evaluateSymbolPrice(store, 'SAN.MC', 56.5, 58, 56.5);
    assert.equal(child.status, 'FILLED');
  });

  it('fusiona carteras Paper Trading en Carteras de Inversión sin alterar carteras manuales y valora cortos', () => {
    const store = createInitialPaperStore();
    const acc = store.accounts[0];
    placePaperOrder(store, {
      accountId: acc.id,
      symbol: 'TSLA',
      side: 'SELL',
      type: 'MARKET',
      quantity: 4,
      currentMarketPrice: 200,
    });

    const manualProfile: PortfolioProfile = {
      id: 'manual_1',
      name: 'Mi Cartera Real',
      description: 'Cartera manual existente',
      pinCode: '0000',
      baseCurrency: 'EUR',
      createdAt: '2025-01-01T00:00:00.000Z',
      positions: [],
    };

    const merged = mergePaperProfilesIntoPortfolios(
      [manualProfile],
      [
        {
          account: acc,
          metrics: computeAccountMetrics(store, acc.id, { TSLA: 180 }),
          positions: store.positions.filter((p) => p.accountId === acc.id),
        },
      ]
    );

    assert.equal(merged.length, 2);
    assert.equal(merged[0].id, 'manual_1');
    assert.equal(merged[1].accountMode, 'paper');
    assert.equal(merged[1].positions.length, 1);
    assert.equal(merged[1].positions[0].positionSide, 'SHORT');

    // Valorar posición SHORT en el motor de Carteras cuando TSLA baja de 200 a 180 (+80 bruto)
    const evalPos = evaluatePortfolioPosition(
      merged[1].positions[0],
      {
        ticker: 'TSLA',
        name: 'Tesla',
        price: 180,
        currency: 'EUR',
        assetClass: 'Acción',
        fundamentals: {} as never,
      },
      { EUR: 1 }
    );
    assert.ok(evalPos.nativePnL > 75, `Se esperaba P&L positivo en corto, recibido ${evalPos.nativePnL}`);
  });
});
