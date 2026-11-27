import type { Express } from 'express';
import type { HealthResponse } from '../../src/shared/contracts/marketApi';

export function registerHealthRoutes(app: Express): void {
  app.get('/api/health', (_req, res) => {
    const payload: HealthResponse = {
      status: 'ok',
      timestamp: new Date().toISOString(),
    };
    res.json(payload);
  });
}
