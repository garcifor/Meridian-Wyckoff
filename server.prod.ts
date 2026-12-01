import express from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { registerCandleRoutes } from './server/routes/candles';
import { registerDiscoverRoutes } from './server/routes/discover';
import { registerDriveSyncRoutes } from './server/routes/driveSync';
import { registerHealthRoutes } from './server/routes/health';
import { registerMacroCavaRoutes } from './server/routes/macroCava';
import { registerQuoteRoutes } from './server/routes/quotes';
import { registerTradingRoutes } from './server/routes/trading';
import { registerWyckoffRoutes } from './server/routes/wyckoff';

const PORT = Number(process.env.PORT) || 3001;
const HOST = process.env.HOST || '127.0.0.1';

function resolveDistDir(): string {
  if (process.env.MERIDIAN_DIST_DIR) {
    return path.resolve(process.env.MERIDIAN_DIST_DIR);
  }
  const nextToBundle = path.resolve(__dirname, 'dist');
  if (fs.existsSync(nextToBundle)) return nextToBundle;
  return path.resolve(process.cwd(), 'dist');
}

function startPortableServer() {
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

  const distPath = resolveDistDir();
  if (!fs.existsSync(path.join(distPath, 'index.html'))) {
    console.error(`[Meridian Portable] No se encontro dist/index.html en: ${distPath}`);
    process.exit(1);
  }

  app.use(express.static(distPath));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });

  const httpServer = http.createServer(app);

  httpServer.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE') {
      console.error(`[Meridian Portable] El puerto ${PORT} ya esta en uso.`);
    } else {
      console.error('[Meridian Portable] Error iniciando el servidor:', err);
    }
    process.exit(1);
  });

  httpServer.listen(PORT, HOST, () => {
    console.log(`Meridian Portable escuchando en http://localhost:${PORT}`);
  });

  const shutdown = () => {
    httpServer.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startPortableServer();
