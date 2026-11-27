# Meridian — Plataforma de Trading y Análisis Global

Aplicación full-stack (React 19, Vite 8, Tailwind CSS 4, TypeScript y Express) para análisis técnico y fundamental de activos financieros globales, gestión de favoritos por ISIN/ticker/nombre, alertas personalizables, mercados globales, centro de descargas y carteras de inversión con sincronización local y en Google Drive.

## Comandos principales

```powershell
# Instalar dependencias
npm install --legacy-peer-deps

# Arrancar servidor local (Express + Vite en http://localhost:3000)
npm run dev          # en PowerShell con scripts restringidos: npm.cmd run dev

# Comprobación completa (tipos + todos los tests + build de producción)
npm run check

# Ejecutar únicamente los tests de un módulo concreto
npx tsx --test src/features/portfolio/portfolio.test.ts
npx tsx --test src/features/terminal/realtimeSeries.test.ts
```

## Arquitectura modular del proyecto

El proyecto está organizado por dominio funcional para que los cambios en un área queden aislados en pocos archivos pequeños:

```text
server.ts                            # Punto de entrada Express + Vite (~64 líneas)
server/
  cache.ts                           # Caché TTL compartida
  httpClient.ts                      # Fetch con timeout y utilidades de fecha/redondeo
  metadata.ts                        # Inferencia de país, divisa y tipo de activo/bono
  providers/
    yahoo.ts                         # Sesión/crumb, charts, screener y fundamentales Yahoo
    onvista.ts                       # Búsqueda, snapshot e histórico EOD de bonos
    tradingviewBonds.ts              # Bonos soberanos TVC e históricos de referencia
  services/
    liveQuoteService.ts              # Coordinación de cotizaciones rápidas (TVC/Onvista/Yahoo)
  routes/
    health.ts                        # GET /api/health
    discover.ts                      # GET /api/market/search, /discover, /equivalent
    quotes.ts                        # GET /api/market/quotes, /quote/:ticker
    candles.ts                       # GET /api/market/candles/:ticker

src/
  App.tsx                            # Layout principal, navegación y modales globales (~250 líneas)
  shared/
    contracts/marketApi.ts           # Contratos TypeScript compartidos cliente-servidor
    utils/storage.ts                 # Lectura/escritura segura de localStorage
  data/
    catalog/                         # Catálogo global partido por región/clase + builders + catalog.test.ts
  features/
    terminal/                        # Streaming/velas (hooks/, series/), gráfico (components/chart/) y tests
    watchlist/                       # Estado de favoritos/selección (hooks/) y favorites.test.ts
    alerts/                          # Estado de alertas (hooks/), banner y alertsEngine.test.ts
    markets/                         # Catálogo de brókers, grupos, query plans (catalog/) y markets.test.ts
    portfolio/                       # Motor financiero (engine/), storage sync (hooks/), UI modular y portfolio.test.ts
    downloads/                       # Tests y utilidades de exportación CSV/TXT/XLSX
```
