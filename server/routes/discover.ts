import type { Express } from 'express';
import { GLOBAL_ASSET_CATALOG } from '../../src/data/globalAssetsCatalog';
import type {
  MarketDiscoverResponse,
  MarketEquivalentResponse,
  MarketSearchItem,
  MarketSearchResponse,
} from '../../src/shared/contracts/marketApi';
import type { AssetProfile } from '../../src/types/market';
import {
  ASSET_GROUPS,
  BROKER_PLATFORMS,
  deduplicateMarketCandidates,
  filterDiscoverableAssets,
  getBrokerLiveQueryPlan,
  getGroupLiveQueryPlan,
  mergeLiveQuoteIntoCandidate,
  yahooQuoteToDiscoverCandidate,
  type AssetDiscoverCandidate,
  type BrokerScreenerQuerySpec,
} from '../../src/utils/brokerCatalog';
import {
  matchesWorldMarketFilter,
  type WorldMarketFilterId,
} from '../../src/utils/worldMarkets';
import { fetchWithTimeout } from '../httpClient';
import { inferBondIssuerGeo, inferGlobalMarketMetadata } from '../metadata';
import { fetchOnvistaBondSearch, fetchOnvistaBondsForTerms } from '../providers/onvista';
import { fetchTradingViewSovereignBonds } from '../providers/tradingviewBonds';
import { fetchLiveBatchQuotes, fetchYahooScreenerAllPages } from '../providers/yahoo';
import { fetchLiveSummaryQuote } from '../services/liveQuoteService';

export function registerDiscoverRoutes(app: Express): void {
  // Search global assets by ISIN, Ticker, or Name (catalog + live Yahoo lookup)
  app.get('/api/market/search', async (req, res) => {
    const query = String(req.query.q || '').trim();
    const qLower = query.toLowerCase();

    const localMatches: MarketSearchItem[] = GLOBAL_ASSET_CATALOG.filter((asset) => {
      if (!qLower) return true;
      return (
        asset.isin.toLowerCase().includes(qLower) ||
        asset.ticker.toLowerCase().includes(qLower) ||
        asset.name.toLowerCase().includes(qLower) ||
        asset.exchange.toLowerCase().includes(qLower) ||
        asset.country.toLowerCase().includes(qLower) ||
        asset.sector.toLowerCase().includes(qLower)
      );
    }).map((a) => ({
      isin: a.isin,
      ticker: a.ticker,
      name: a.name,
      exchange: a.exchange,
      country: a.country,
      region: a.region,
      currency: a.currency,
      sector: a.sector,
      assetClass: a.assetClass,
      price: a.price,
      changePercent: a.changePercent,
      source: 'catalog' as const,
    }));

    if (!query || query.length < 2) {
      const payload: MarketSearchResponse = { results: localMatches.slice(0, 15) };
      res.json(payload);
      return;
    }

    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        query
      )}&quotesCount=8&newsCount=0`;
      const [upstream, bondHits] = await Promise.all([
        fetchWithTimeout(url, 2500).catch(() => null),
        fetchOnvistaBondSearch(query, 4).catch(() => []),
      ]);

      const existingTickers = new Set(localMatches.map((m) => m.ticker.toUpperCase()));
      const liveMatches: MarketSearchItem[] = [];

      if (upstream && upstream.ok) {
        const json = (await upstream.json()) as {
          quotes?: Array<{
            symbol?: string;
            shortname?: string;
            longname?: string;
            exchDisp?: string;
            quoteType?: string;
          }>;
        };
        for (const q of json.quotes || []) {
          if (!q.symbol) continue;
          const sym = q.symbol.toUpperCase();
          if (existingTickers.has(sym)) continue;
          existingTickers.add(sym);
          const meta = inferGlobalMarketMetadata(sym, q.quoteType, q.exchDisp);
          liveMatches.push({
            isin: '',
            ticker: sym,
            name: q.longname || q.shortname || sym,
            exchange: q.exchDisp || 'Mercado Global',
            country: meta.country,
            region: meta.region,
            currency: meta.currency,
            sector: q.quoteType || meta.assetClass,
            assetClass: meta.assetClass,
            price: null,
            changePercent: null,
            source: 'live',
          });
          if (liveMatches.length >= 6) break;
        }
      }

      for (const b of bondHits) {
        const isin = (b.isin || '').trim().toUpperCase();
        if (!isin || existingTickers.has(isin)) continue;
        existingTickers.add(isin);
        const geo = inferBondIssuerGeo(b.name || isin, isin);
        liveMatches.push({
          isin,
          ticker: isin,
          name: b.name || b.tinyName || isin,
          exchange: 'Gettex / Fráncfort',
          country: geo.country,
          region: geo.region,
          currency: geo.currency,
          sector: geo.sector,
          assetClass: 'Bono',
          price: null,
          changePercent: null,
          source: 'live',
        });
      }

      const payload: MarketSearchResponse = {
        results: [...localMatches, ...liveMatches].slice(0, 15),
      };
      res.json(payload);
      return;
    } catch {
      // Fallback cleanly to catalog matches
    }

    const payload: MarketSearchResponse = { results: localMatches.slice(0, 15) };
    res.json(payload);
  });

  // Live discovery endpoint for complete one-shot bank/broker universes filtered by asset type,
  // collective groups (Vanguard, iShares, Bonds, etc.), and live sovereign/corporate bonds
  app.get('/api/market/discover', async (req, res) => {
    const mode = String(req.query.mode || 'broker').trim();
    const brokerId = String(req.query.brokerId || '').trim();
    const groupId = String(req.query.groupId || '').trim();
    const q = String(req.query.q || '').trim();
    const assetClassParam = String(req.query.assetClass || 'Todos').trim() as
      | 'Todos'
      | AssetProfile['assetClass'];

    let baseCandidates: AssetDiscoverCandidate[] = [];
    let screenerQueries: BrokerScreenerQuerySpec[] = [];
    let liveSearchQueries: string[] = [];
    let bondSearchTerms: string[] = [];
    let tvcSovereignTickers: string[] = [];
    let providerLabel = '';

    if (mode === 'broker') {
      const broker = BROKER_PLATFORMS.find((b) => b.id === brokerId) ?? BROKER_PLATFORMS[0];
      providerLabel = broker.name;
      baseCandidates = broker.assets;
      const plan = getBrokerLiveQueryPlan(broker.id, assetClassParam);
      screenerQueries = plan.screenerQueries;
      liveSearchQueries = q.length >= 2 ? [q, ...plan.searchTerms.slice(0, 2)] : plan.searchTerms;
      bondSearchTerms = plan.bondSearchTerms ?? [];
      tvcSovereignTickers = plan.tvcSovereignTickers ?? [];
    } else if (mode === 'group') {
      const group = ASSET_GROUPS.find((g) => g.id === groupId) ?? ASSET_GROUPS[0];
      providerLabel = group.name;
      baseCandidates = group.assets;
      const plan = getGroupLiveQueryPlan(group.id, assetClassParam);
      screenerQueries = plan.screenerQueries;
      liveSearchQueries =
        q.length >= 2
          ? [`${group.issuer.split('/')[0].trim()} ${q}`, q]
          : plan.searchTerms;
      bondSearchTerms = plan.bondSearchTerms ?? [];
      tvcSovereignTickers = plan.tvcSovereignTickers ?? [];
    } else {
      providerLabel = 'Búsqueda en vivo';
      const catalogAsCandidates: AssetDiscoverCandidate[] = GLOBAL_ASSET_CATALOG.map((a) => ({
        ticker: a.ticker,
        isin: a.isin,
        name: a.name,
        exchange: a.exchange,
        country: a.country,
        region: a.region,
        currency: a.currency,
        sector: a.sector,
        assetClass: a.assetClass,
        price: a.price,
        previousClose: a.previousClose,
        change: a.change,
        changePercent: a.changePercent,
        dayHigh: a.dayHigh,
        dayLow: a.dayLow,
        week52High: a.week52High,
        week52Low: a.week52Low,
        volume: a.volume,
        source: 'catalog',
      }));
      const brokerPool = BROKER_PLATFORMS.flatMap((b) => b.assets);
      const groupPool = ASSET_GROUPS.flatMap((g) => g.assets);
      baseCandidates = deduplicateMarketCandidates([
        ...catalogAsCandidates,
        ...brokerPool,
        ...groupPool,
      ]);
      const ibPlan = getBrokerLiveQueryPlan('interactive-brokers', assetClassParam);
      if (q.length >= 2) {
        liveSearchQueries = [q];
        if (assetClassParam === 'Bono' || assetClassParam === 'Todos') {
          bondSearchTerms = [q];
        }
      } else {
        screenerQueries = ibPlan.screenerQueries;
        bondSearchTerms = ibPlan.bondSearchTerms ?? [];
        tvcSovereignTickers = ibPlan.tvcSovereignTickers ?? [];
      }
    }

    if (q.length >= 2 && assetClassParam === 'Bono' && !bondSearchTerms.includes(q)) {
      bondSearchTerms = [q, ...bondSearchTerms.slice(0, 8)];
    }

    const fetchedAt = new Date().toISOString();
    const looksLikeIsin = /^[A-Z]{2}[A-Z0-9]{9}\d$/i.test(q);
    const maxPagesPerSpec = assetClassParam === 'Todos' ? 4 : 12;

    let totalScreenerAvailable = 0;
    const screenerCandidates: AssetDiscoverCandidate[] = [];

    const [screenerResults, liveTvcBonds, liveOnvistaBonds] = await Promise.all([
      screenerQueries.length > 0 && !looksLikeIsin
        ? Promise.all(
            screenerQueries.map((spec) => fetchYahooScreenerAllPages(spec, maxPagesPerSpec))
          )
        : Promise.resolve([]),
      tvcSovereignTickers.length > 0
        ? fetchTradingViewSovereignBonds(tvcSovereignTickers, providerLabel, fetchedAt)
        : Promise.resolve([]),
      bondSearchTerms.length > 0 ||
      (looksLikeIsin && (assetClassParam === 'Bono' || assetClassParam === 'Todos'))
        ? fetchOnvistaBondsForTerms(
            looksLikeIsin ? [q, ...bondSearchTerms.slice(0, 6)] : bondSearchTerms,
            providerLabel,
            fetchedAt
          )
        : Promise.resolve([]),
    ]);

    for (let idx = 0; idx < screenerResults.length; idx++) {
      const resBlock = screenerResults[idx];
      const spec = screenerQueries[idx];
      totalScreenerAvailable += resBlock.total;
      for (const raw of resBlock.quotes) {
        const cand = yahooQuoteToDiscoverCandidate(raw, providerLabel, spec.forceAssetClass);
        if (cand) {
          screenerCandidates.push({ ...cand, fetchedAt });
        }
      }
    }

    const searchCandidates: AssetDiscoverCandidate[] = [];
    if (liveSearchQueries.length > 0) {
      const searchSlices = liveSearchQueries.slice(0, 10);
      const searchResponses = await Promise.all(
        searchSlices.map(async (term) => {
          try {
            const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
              term
            )}&quotesCount=20&newsCount=0`;
            const upstream = await fetchWithTimeout(url, 3200);
            if (!upstream.ok) return [];
            const json = (await upstream.json()) as {
              quotes?: Array<{
                symbol?: string;
                shortname?: string;
                longname?: string;
                exchDisp?: string;
                quoteType?: string;
                sectorDisp?: string;
                industryDisp?: string;
              }>;
            };
            return json.quotes || [];
          } catch {
            return [];
          }
        })
      );

      for (const quotesArr of searchResponses) {
        for (const item of quotesArr) {
          if (!item.symbol) continue;
          const sym = item.symbol.toUpperCase();
          const meta = inferGlobalMarketMetadata(sym, item.quoteType, item.exchDisp);
          searchCandidates.push({
            ticker: sym,
            isin: looksLikeIsin ? q.toUpperCase() : '',
            name: item.longname || item.shortname || sym,
            exchange: item.exchDisp || 'Mercado Global',
            country: meta.country,
            region: meta.region,
            currency: meta.currency,
            sector: item.sectorDisp || item.industryDisp || meta.assetClass,
            assetClass: meta.assetClass,
            providerHint: providerLabel,
            source: 'live',
          });
        }
      }
    }

    const filteredBase =
      assetClassParam === 'Todos'
        ? baseCandidates
        : baseCandidates.filter((c) => c.assetClass === assetClassParam);

    const tvcLiveMap = new Map(liveTvcBonds.map((b) => [b.ticker.toUpperCase(), b]));
    const onvistaLiveMap = new Map(liveOnvistaBonds.map((b) => [b.ticker.toUpperCase(), b]));

    const unpricedYahooTickers = deduplicateMarketCandidates([
      ...filteredBase,
      ...searchCandidates,
    ])
      .filter(
        (c) =>
          (!c.price || c.source !== 'live') &&
          !c.ticker.toUpperCase().startsWith('TVC:') &&
          !/^[A-Z]{2}[A-Z0-9]{9}\d$/.test(c.ticker.toUpperCase())
      )
      .map((c) => c.ticker);

    const liveBatchMap = await fetchLiveBatchQuotes(unpricedYahooTickers);

    const hydrateOne = (cand: AssetDiscoverCandidate): AssetDiscoverCandidate => {
      const upper = cand.ticker.toUpperCase();
      const tvcMatch = tvcLiveMap.get(upper);
      if (tvcMatch) {
        return { ...cand, ...tvcMatch, providerHint: cand.providerHint || tvcMatch.providerHint };
      }
      const onvMatch = onvistaLiveMap.get(upper);
      if (onvMatch) {
        return { ...cand, ...onvMatch, providerHint: cand.providerHint || onvMatch.providerHint };
      }
      const raw = liveBatchMap.get(upper);
      return raw ? mergeLiveQuoteIntoCandidate(cand, raw, fetchedAt) : cand;
    };

    const hydratedBase = filteredBase.map(hydrateOne);
    const hydratedSearch = searchCandidates.map(hydrateOne);

    const combined = deduplicateMarketCandidates([
      ...hydratedBase,
      ...liveTvcBonds,
      ...liveOnvistaBonds,
      ...hydratedSearch,
      ...screenerCandidates,
    ]);

    const filtered = filterDiscoverableAssets(combined, assetClassParam, q);

    const missingPriceTargets = filtered
      .map((cand, idx) => ({ cand, idx }))
      .filter(({ cand }) => !cand.price)
      .slice(0, 24);

    if (missingPriceTargets.length > 0) {
      await Promise.all(
        missingPriceTargets.map(async ({ cand, idx }) => {
          try {
            const qLive = await fetchLiveSummaryQuote(cand.ticker, true);
            if (qLive && typeof qLive.price === 'number' && qLive.price > 0) {
              const qFund = qLive.fundamentals ?? undefined;
              filtered[idx] = {
                ...cand,
                price: qLive.price,
                previousClose: qLive.previousClose,
                change: qLive.change,
                changePercent: qLive.changePercent,
                dayHigh: qLive.dayHigh,
                dayLow: qLive.dayLow,
                week52High: qLive.week52High,
                week52Low: qLive.week52Low,
                volume: qLive.volume,
                currency: qLive.currency || cand.currency,
                exchange: qLive.exchange || cand.exchange,
                ...(qLive.quoteUnit ? { quoteUnit: qLive.quoteUnit } : {}),
                ...(qFund?.currentYieldPct !== undefined
                  ? { currentYieldPct: qFund.currentYieldPct }
                  : {}),
                ...(qFund?.yieldToMaturityPct !== undefined
                  ? { yieldToMaturityPct: qFund.yieldToMaturityPct }
                  : {}),
                ...(qFund?.couponPct !== undefined ? { couponPct: qFund.couponPct } : {}),
                ...(qFund?.maturityDate ? { maturityDate: qFund.maturityDate } : {}),
                source: 'live',
                fetchedAt,
              };
              return;
            }
          } catch {
            // Keep catalog fallback below
          }
          const catalogFallback = GLOBAL_ASSET_CATALOG.find(
            (a) => a.ticker.toUpperCase() === cand.ticker.toUpperCase()
          );
          if (catalogFallback && !filtered[idx].price) {
            filtered[idx] = {
              ...cand,
              price: catalogFallback.price,
              previousClose: catalogFallback.previousClose,
              change: catalogFallback.change,
              changePercent: catalogFallback.changePercent,
              dayHigh: catalogFallback.dayHigh,
              dayLow: catalogFallback.dayLow,
              week52High: catalogFallback.week52High,
              week52Low: catalogFallback.week52Low,
              volume: catalogFallback.volume,
              source: 'catalog',
              fetchedAt,
            };
          }
        })
      );
    }

    const liveCount = filtered.filter(
      (c) => c.source === 'live' && typeof c.price === 'number' && c.price > 0
    ).length;
    const totalAvailable = Math.max(filtered.length, totalScreenerAvailable);

    const payload: MarketDiscoverResponse = {
      mode,
      providerLabel,
      assetClass: assetClassParam,
      fetchedAt,
      liveCount,
      totalCount: filtered.length,
      totalAvailable,
      page: 0,
      hasMore: false,
      results: filtered,
    };
    res.json(payload);
  });

  // Lookup live cross-listing / ADR equivalents in a target world market
  app.get('/api/market/equivalent', async (req, res) => {
    const ticker = String(req.query.ticker || '').trim().toUpperCase();
    const name = String(req.query.name || '').trim();
    const market = String(req.query.market || '').trim() as WorldMarketFilterId;
    if (!market || market === 'all') {
      const payload: MarketEquivalentResponse = { equivalents: [] };
      res.json(payload);
      return;
    }

    const baseName = name
      .replace(/\(.*?\)/g, '')
      .replace(
        /\b(Inc\.|Corp\.|Corporation|S\.A\.|S\.A\.B\.|N\.V\.|AG|SE|PLC|Plc|Ltd\.|Limited|Group|Holding|Holdings)\b/gi,
        ''
      )
      .trim();
    const tickerStem = ticker.split('.')[0].split('-')[0].replace(/^\^/, '');
    const searchQuery = baseName.length >= 3 ? baseName : tickerStem;

    if (!searchQuery) {
      const payload: MarketEquivalentResponse = { equivalents: [] };
      res.json(payload);
      return;
    }

    try {
      const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
        searchQuery
      )}&quotesCount=14&newsCount=0`;
      const upstream = await fetchWithTimeout(url, 2600);
      if (upstream.ok) {
        const json = (await upstream.json()) as {
          quotes?: Array<{
            symbol?: string;
            shortname?: string;
            longname?: string;
            exchDisp?: string;
            quoteType?: string;
          }>;
        };
        const matches = (json.quotes || [])
          .filter((q) => q.symbol && q.symbol.toUpperCase() !== ticker)
          .map((q) => {
            const sym = q.symbol!.toUpperCase();
            const meta = inferGlobalMarketMetadata(sym, q.quoteType, q.exchDisp);
            return {
              ticker: sym,
              name: q.longname || q.shortname || sym,
              exchange: q.exchDisp || 'Mercado Global',
              country: meta.country,
              region: meta.region,
              currency: meta.currency,
              sector: q.quoteType || meta.assetClass,
              assetClass: meta.assetClass,
              equivalenceType: 'direct_listing' as const,
              reason: `Cotización en ${q.exchDisp || meta.country} (${meta.currency})`,
            };
          })
          .filter(
            (cand) => !cand.ticker.includes('=F') && matchesWorldMarketFilter(cand, market)
          )
          .slice(0, 4);

        const payload: MarketEquivalentResponse = { equivalents: matches };
        res.json(payload);
        return;
      }
    } catch {
      // Ignore upstream errors and return empty list so curated fallback still works
    }

    const payload: MarketEquivalentResponse = { equivalents: [] };
    res.json(payload);
  });
}
