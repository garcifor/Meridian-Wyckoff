import test from 'node:test';
import assert from 'node:assert/strict';
import { validateAlertInput, evaluateAlert, evaluateAllAlerts } from '../../utils/alertsEngine';
import type { PriceAlert } from '../../types/market';

test('alertsEngine validates inputs and evaluates price, RSI, SMA cross, and P/E triggers', () => {
  assert.equal(validateAlertInput({ ticker: 'AAPL', condition: 'price_above', threshold: -5 }).valid, false);
  assert.equal(validateAlertInput({ ticker: 'AAPL', condition: 'rsi_above', threshold: 105 }).valid, false);
  assert.equal(validateAlertInput({ ticker: 'AAPL', condition: 'sma_cross_bullish', threshold: 0 }).valid, true);

  const baseAlert: PriceAlert = {
    id: 'a1',
    assetTicker: 'AAPL',
    assetIsin: 'US0378331005',
    assetName: 'Apple Inc.',
    currency: 'USD',
    condition: 'price_above',
    threshold: 230,
    frequency: 'once',
    status: 'active',
    note: 'Target',
    createdAt: '2026-11-17T00:00:00Z',
  };

  const ctx = {
    ticker: 'AAPL',
    isin: 'US0378331005',
    name: 'Apple Inc.',
    price: 232,
    changePercent: 1.8,
    rsi14: 72.5,
    sma20: 225,
    sma50: 223,
    prevSma20: 222,
    prevSma50: 223,
    peRatio: 28.4,
  };

  assert.equal(evaluateAlert(baseAlert, ctx).triggered, true);
  assert.equal(
    evaluateAlert({ ...baseAlert, condition: 'rsi_above', threshold: 70 }, ctx).triggered,
    true
  );
  assert.equal(
    evaluateAlert({ ...baseAlert, condition: 'sma_cross_bullish', threshold: 0 }, ctx).triggered,
    true
  );
  assert.equal(
    evaluateAlert({ ...baseAlert, condition: 'pe_below', threshold: 30 }, ctx).triggered,
    true
  );

  const res = evaluateAllAlerts([baseAlert], { AAPL: ctx }, '2026-11-17T12:00:00Z');
  assert.equal(res.newlyTriggered.length, 1);
  assert.equal(res.updatedAlerts[0].status, 'triggered');
});
