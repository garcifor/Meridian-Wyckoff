import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import {
  PaperBrokerAdapter,
  isUntouchedDefaultPaperStore,
  selectPreferredPaperStore,
} from '../../../server/trading/paperBrokerAdapter';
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
import type { WyckoffCandle } from '../wyckoff-studio/types';
import {
  applyLiveQuoteToLastCandle,
  isSameSyncedAsset,
  normalizeQuoteSyncKey,
} from '../../shared/contracts/liveQuote';
import { mergePaperProfilesIntoPortfolios } from './utils/paperPortfolioSync';
import { buildWyckoffOrderProposal } from './utils/wyckoffProposal';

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

    // Al hacer Reset Cero, la cartera Paper vinculada queda completamente limpia y la manual intacta
    resetPaperAccount(store, acc.id);
    const mergedAfterReset = mergePaperProfilesIntoPortfolios(merged, [
      {
        account: acc,
        metrics: computeAccountMetrics(store, acc.id),
        positions: store.positions.filter((p) => p.accountId === acc.id),
      },
    ]);
    assert.equal(mergedAfterReset.length, 2);
    assert.equal(mergedAfterReset[0].id, 'manual_1');
    assert.equal(mergedAfterReset[1].positions.length, 0);
    assert.equal(mergedAfterReset[1].cashBalance, acc.initialCapital);
  });

  it('genera propuestas Wyckoff editables de Compra, Venta y Auto con SL y TP1/TP2 coherentes', () => {
    const candles: WyckoffCandle[] = [];
    const baseTime = Date.UTC(2025, 0, 1);
    for (let i = 0; i < 60; i++) {
      // Caída inicial seguida de rango lateral de acumulación y ruptura alcista
      const base =
        i < 15
          ? 120 - i * 1.3
          : i < 48
          ? 100 + Math.sin(i * 0.7) * 4 + (i === 42 ? -4.5 : 0)
          : 103 + (i - 48) * 0.9;
      candles.push({
        time: baseTime + i * 86400 * 1000,
        open: base - 0.5,
        high: base + 1.8,
        low: base - 1.7,
        close: base + 0.4,
        volume: i === 42 || i === 52 ? 4500 : 1200 + (i % 5) * 100,
      });
    }

    const lastClose = candles[candles.length - 1].close;
    const autoProp = buildWyckoffOrderProposal(candles, 'AUTO', 2, lastClose);
    const buyProp = buildWyckoffOrderProposal(candles, 'BUY', 2, lastClose);
    const sellProp = buildWyckoffOrderProposal(candles, 'SELL', 2, lastClose);

    assert.ok(autoProp, 'Debe devolver propuesta AUTO');
    assert.ok(buyProp, 'Debe devolver propuesta BUY');
    assert.ok(sellProp, 'Debe devolver propuesta SELL');

    assert.equal(buyProp.side, 'BUY');
    assert.ok(buyProp.sl < buyProp.entry, `BUY SL (${buyProp.sl}) < entry (${buyProp.entry})`);
    assert.ok(buyProp.tp1 > buyProp.entry, `BUY TP1 (${buyProp.tp1}) > entry (${buyProp.entry})`);
    assert.ok(buyProp.tp2 >= buyProp.tp1, `BUY TP2 (${buyProp.tp2}) >= TP1 (${buyProp.tp1})`);

    assert.equal(sellProp.side, 'SELL');
    assert.ok(sellProp.sl > sellProp.entry, `SELL SL (${sellProp.sl}) > entry (${sellProp.entry})`);
    assert.ok(sellProp.tp1 < sellProp.entry, `SELL TP1 (${sellProp.tp1}) < entry (${sellProp.entry})`);
    assert.ok(sellProp.tp2 <= sellProp.tp1, `SELL TP2 (${sellProp.tp2}) <= TP1 (${sellProp.tp1})`);
  });

  it('sincroniza claves de activo (BTC-USD <-> BTCUSDT) y aplica ticks live a la última vela sin mutar el array origen', () => {
    assert.equal(normalizeQuoteSyncKey('BTCUSDT'), 'BTC-USD');
    assert.equal(isSameSyncedAsset('BTC-USD', 'BTCUSDT'), true);
    assert.equal(isSameSyncedAsset('ETHUSDC', 'eth-usd'), true);
    assert.equal(isSameSyncedAsset('AAPL', 'MSFT'), false);

    const bars = [
      { open: 100, high: 105, low: 98, close: 102 },
      { open: 102, high: 104, low: 101, close: 103 },
    ];
    const updatedUp = applyLiveQuoteToLastCandle(bars, 107.5);
    assert.equal(bars[1].close, 103); // inmutable
    assert.equal(updatedUp[1].close, 107.5);
    assert.equal(updatedUp[1].high, 107.5);
    assert.equal(updatedUp[1].low, 101);

    const updatedDown = applyLiveQuoteToLastCandle(updatedUp, 99.2);
    assert.equal(updatedDown[1].close, 99.2);
    assert.equal(updatedDown[1].low, 99.2);
    assert.equal(updatedDown[1].high, 107.5);
  });

  it('sincroniza Paper Trading con Google Drive entre dos PCs sin que un PC nuevo vacio sobrescriba operaciones reales', async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'meridian-paper-sync-'));
    try {
      const pcALocal = path.join(tmpRoot, 'pc-a', 'paper-trading.json');
      const pcBLocal = path.join(tmpRoot, 'pc-b', 'paper-trading.json');
      const sharedDrive = path.join(tmpRoot, 'drive', 'Paper_Trading', 'paper-trading.json');

      // 1. PC A arranca recién instalado (sin operaciones): NO debe subir un store vacío por defecto a Drive
      const adapterA = new PaperBrokerAdapter(pcALocal, { drivePath: sharedDrive });
      assert.equal(fs.existsSync(sharedDrive), false);
      const stateA0 = await adapterA.getAccountState('paper_main');
      assert.equal(stateA0.positions.length, 0);

      // 2. PC B ya tenía 2 operaciones previas guardadas localmente (formato legacy sin revision ni store.updatedAt)
      const legacyStore = createInitialPaperStore();
      legacyStore.accounts[0].createdAt = '2025-01-01T10:00:00.000Z';
      legacyStore.accounts[0].updatedAt = '2025-01-01T10:00:00.000Z';
      placePaperOrder(legacyStore, {
        accountId: 'paper_main',
        symbol: 'AAPL',
        side: 'BUY',
        type: 'MARKET',
        quantity: 5,
        currentMarketPrice: 200,
      });
      placePaperOrder(legacyStore, {
        accountId: 'paper_main',
        symbol: 'MSFT',
        side: 'BUY',
        type: 'MARKET',
        quantity: 3,
        currentMarketPrice: 400,
      });
      fs.mkdirSync(path.dirname(pcBLocal), { recursive: true });
      fs.writeFileSync(pcBLocal, JSON.stringify(legacyStore, null, 2), 'utf-8');

      // Confirmar que untouched default nunca gana contra un store con operaciones aunque el default tenga fecha más nueva
      const newerUntouched = createInitialPaperStore();
      assert.equal(isUntouchedDefaultPaperStore(newerUntouched), true);
      assert.equal(isUntouchedDefaultPaperStore(legacyStore), false);
      const pref = selectPreferredPaperStore(newerUntouched, legacyStore);
      assert.equal(pref.source, 'drive');

      // 3. Al iniciar PC B, sube automáticamente sus 2 operaciones a Google Drive
      const adapterB = new PaperBrokerAdapter(pcBLocal, { drivePath: sharedDrive });
      assert.equal(fs.existsSync(sharedDrive), true);
      const stateB = await adapterB.getAccountState('paper_main');
      assert.equal(stateB.positions.length, 2);

      // 4. PC A (ya en ejecución, sin reiniciar) recoge automáticamente las 2 operaciones desde Drive
      const stateA1 = await adapterA.getAccountState('paper_main');
      assert.equal(stateA1.positions.length, 2);
      assert.equal(stateA1.executions.length, 2);
      assert.equal(adapterA.getSyncStatus().driveSynced, true);

      // 5. Una nueva orden en PC A se sincroniza hacia Drive y aparece en PC B
      await adapterA.placeOrder({
        accountId: 'paper_main',
        symbol: 'NVDA',
        side: 'BUY',
        type: 'MARKET',
        quantity: 2,
        currentMarketPrice: 120,
      });
      const stateB2 = await adapterB.getAccountState('paper_main');
      assert.equal(stateB2.positions.length, 3);

      // 6. Un Reset Cero explícito en PC B sí se propaga a Drive y a PC A (no se confunde con default sin tocar)
      await adapterB.resetAccount('paper_main');
      const stateA2 = await adapterA.getAccountState('paper_main');
      assert.equal(stateA2.positions.length, 0);
      assert.equal(stateA2.executions.length, 0);
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });
});
