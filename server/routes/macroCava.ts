import type { Express } from 'express';
import { alignAndCalculateIndicators, buildChartSeries } from '../macroCava/calculator';
import { getFredApiKey, getMacroCachePath } from '../macroCava/config';
import { fetchAllMacroSeries } from '../macroCava/fetcher';
import { buildSignalsPayload } from '../macroCava/signals';
import type { MacroDashboardResponse } from '../macroCava/types';

async function buildMacroDashboard(forceRefresh = false): Promise<MacroDashboardResponse> {
  const bundle = await fetchAllMacroSeries(forceRefresh);
  const warnings = [...bundle.warnings];
  const rows = alignAndCalculateIndicators(bundle.rawSeries, warnings);
  const signalsPayload = buildSignalsPayload(rows);
  const chartSeries = buildChartSeries(rows);

  return {
    signals_summary: signalsPayload.signals_summary,
    regime_detail: signalsPayload.regime_detail,
    net_liquidity_components: signalsPayload.net_liquidity_components,
    indicators: signalsPayload.indicators,
    chart_series: chartSeries,
    metadata: {
      cache_hit: bundle.cacheHit,
      last_updated: bundle.lastUpdated,
      cache_path: bundle.cachePath,
      warnings,
      series_freshness: bundle.freshness,
    },
  };
}

export function registerMacroCavaRoutes(app: Express) {
  app.get('/api/macro-cava/health', (_req, res) => {
    res.json({
      status: 'ok',
      fred_api_key_configured: Boolean(getFredApiKey()),
      cache_path: getMacroCachePath(),
    });
  });

  app.get('/api/macro-cava/dashboard', async (req, res) => {
    const force = String(req.query.force ?? '').toLowerCase() === 'true';
    try {
      const payload = await buildMacroDashboard(force);
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        detail: err instanceof Error ? err.message : 'Error calculando dashboard Macro Cava',
      });
    }
  });

  const handleRefresh = async (_req: unknown, res: { json: (v: unknown) => void; status: (c: number) => { json: (v: unknown) => void } }) => {
    try {
      const payload = await buildMacroDashboard(true);
      res.json(payload);
    } catch (err) {
      res.status(500).json({
        detail: err instanceof Error ? err.message : 'Error actualizando datos Macro Cava',
      });
    }
  };

  app.post('/api/macro-cava/refresh', handleRefresh);
  app.get('/api/macro-cava/refresh', handleRefresh);

  app.get('/api/macro-cava/signals', async (_req, res) => {
    try {
      const payload = await buildMacroDashboard(false);
      res.json(payload.signals_summary);
    } catch (err) {
      res.status(500).json({
        detail: err instanceof Error ? err.message : 'Error obteniendo signals_summary',
      });
    }
  });
}
