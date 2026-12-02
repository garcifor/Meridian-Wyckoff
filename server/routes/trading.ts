import type { Express, Request, Response } from 'express';
import { fetchLiveBookQuote } from '../trading/liveBookQuote';
import {
  AVAILABLE_BROKER_PROFILES,
  getPaperBrokerAdapter,
} from '../trading/paperBrokerAdapter';
import type {
  CreateAccountRequest,
  ModifyOrderRequest,
  PlaceOrderRequest,
  UpdateAccountRequest,
} from '../trading/types';

function sendErr(res: Response, err: unknown, status = 400) {
  const msg = err instanceof Error ? err.message : 'Error en el motor de operativa.';
  res.status(status).json({ error: msg });
}

export function registerTradingRoutes(app: Express): void {
  const adapter = getPaperBrokerAdapter();

  app.get('/api/trading/brokers', (_req: Request, res: Response) => {
    res.json({ brokers: AVAILABLE_BROKER_PROFILES });
  });

  app.get('/api/trading/quote', async (req: Request, res: Response) => {
    try {
      const sym = String(req.query.symbol || '').trim();
      if (!sym) {
        res.status(400).json({ error: 'Parámetro symbol obligatorio.' });
        return;
      }
      const quote = await fetchLiveBookQuote(sym);
      if (!quote) {
        res.status(404).json({ error: `Sin cotización en tiempo real para ${sym}` });
        return;
      }
      res.json({ quote });
    } catch (err) {
      sendErr(res, err, 500);
    }
  });

  app.get('/api/trading/accounts', async (_req: Request, res: Response) => {
    try {
      const accounts = await adapter.listAccounts();
      const snapshots = await adapter.getAllAccountsSnapshot();
      res.json({ accounts, snapshots, syncStatus: adapter.getSyncStatus() });
    } catch (err) {
      sendErr(res, err, 500);
    }
  });

  app.post('/api/trading/accounts', async (req: Request, res: Response) => {
    try {
      const account = await adapter.createAccount(req.body as CreateAccountRequest);
      res.status(201).json({ account });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.patch('/api/trading/accounts/:accountId', async (req: Request, res: Response) => {
    try {
      const account = await adapter.updateAccount(
        req.params.accountId,
        req.body as UpdateAccountRequest
      );
      res.json({ account });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.post('/api/trading/accounts/:accountId/reset', async (req: Request, res: Response) => {
    try {
      const account = await adapter.resetAccount(req.params.accountId);
      const snapshots = await adapter.getAllAccountsSnapshot();
      res.json({ account, snapshots });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.delete('/api/trading/accounts/:accountId', async (req: Request, res: Response) => {
    try {
      const deleted = await adapter.deleteAccount(req.params.accountId);
      res.json({ deleted });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.get('/api/trading/accounts/:accountId/state', async (req: Request, res: Response) => {
    try {
      let livePrices: Record<string, number> = {};
      if (typeof req.query.prices === 'string' && req.query.prices.trim()) {
        try {
          livePrices = JSON.parse(req.query.prices) as Record<string, number>;
        } catch {
          livePrices = {};
        }
      }
      const state = await adapter.getAccountState(req.params.accountId, livePrices);
      res.json(state);
    } catch (err) {
      sendErr(res, err, 404);
    }
  });

  app.post('/api/trading/orders', async (req: Request, res: Response) => {
    try {
      const result = await adapter.placeOrder(req.body as PlaceOrderRequest);
      res.status(201).json(result);
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.patch('/api/trading/orders/:orderId', async (req: Request, res: Response) => {
    try {
      const order = await adapter.modifyOrder(
        req.params.orderId,
        req.body as ModifyOrderRequest
      );
      res.json({ order });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.delete('/api/trading/orders/:orderId', async (req: Request, res: Response) => {
    try {
      const cancelled = await adapter.cancelOrder(req.params.orderId);
      res.json({ cancelled });
    } catch (err) {
      sendErr(res, err, 400);
    }
  });

  app.post(
    '/api/trading/accounts/:accountId/positions/:positionId/close',
    async (req: Request, res: Response) => {
      try {
        const { marketPrice, closePct } = req.body as {
          marketPrice: number;
          closePct?: number;
        };
        const result = await adapter.closePosition(
          req.params.accountId,
          req.params.positionId,
          Number(marketPrice),
          closePct ? Number(closePct) : 100
        );
        res.json(result);
      } catch (err) {
        sendErr(res, err, 400);
      }
    }
  );

  app.post('/api/trading/evaluate', async (req: Request, res: Response) => {
    try {
      const ticks = Array.isArray(req.body?.ticks)
        ? (req.body.ticks as Array<{
            symbol: string;
            price: number;
            high?: number;
            low?: number;
          }>)
        : [];
      const result = await adapter.evaluateMarketPrices(ticks);
      res.json(result);
    } catch (err) {
      sendErr(res, err, 400);
    }
  });
}
