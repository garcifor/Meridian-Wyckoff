import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import { registerCandleRoutes } from './server/routes/candles';
import { registerDiscoverRoutes } from './server/routes/discover';
import { registerDriveSyncRoutes } from './server/routes/driveSync';
import { registerHealthRoutes } from './server/routes/health';
import { registerMacroCavaRoutes } from './server/routes/macroCava';
import { registerQuoteRoutes } from './server/routes/quotes';
import { registerTradingRoutes } from './server/routes/trading';
import { registerWyckoffRoutes } from './server/routes/wyckoff';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3001;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  registerHealthRoutes(app);
  registerDiscoverRoutes(app);
  registerQuoteRoutes(app);
  registerCandleRoutes(app);
  registerDriveSyncRoutes(app);
  registerWyckoffRoutes(app);
  registerMacroCavaRoutes(app);
  registerTradingRoutes(app);

  const httpServer = http.createServer(app);

  if (process.env.NODE_ENV !== 'production') {
    const vitePromise = createViteServer({
      plugins: [
        {
          name: 'meridian-attach-hmr-to-http-server',
          config(userConfig) {
            userConfig.server = userConfig.server ?? {};
            userConfig.server.hmr =
              process.env.DISABLE_HMR === 'true' ? false : { server: httpServer };
          },
        },
      ],
      server: {
        middlewareMode: true,
        watch: process.env.DISABLE_HMR === 'true' ? null : undefined,
      },
      appType: 'spa',
    });

    app.use((req, res, next) => {
      vitePromise
        .then((vite) => {
          vite.middlewares(req, res, next);
        })
        .catch(next);
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Meridian trading server listening on http://0.0.0.0:${PORT}`);
    });

    await vitePromise;
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });

    httpServer.listen(PORT, '0.0.0.0', () => {
      console.log(`Meridian trading server listening on http://0.0.0.0:${PORT}`);
    });
  }
}

startServer().catch((err) => {
  console.error('Failed to start Meridian server:', err);
  process.exit(1);
});
