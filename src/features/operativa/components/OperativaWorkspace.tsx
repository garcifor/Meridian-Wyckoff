import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Brain,
  Briefcase,
  ChevronDown,
  ChevronUp,
  ClipboardList,
  FlaskConical,
  GitBranch,
  Plug,
  RefreshCw,
  RotateCcw,
  Settings,
  SlidersHorizontal,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AccountMetrics,
  BrokerCapabilities,
  CreateAccountRequest,
  EquitySnapshot,
  PlaceOrderRequest,
  TradingAccount,
  TradingExecution,
  TradingOrder,
  TradingPosition,
  UpdateAccountRequest,
} from '../../../../server/trading/types';
import type { AssetProfile, FavoriteAsset } from '../../../types/market';
import {
  DetachableChartHost,
  DetachChartButton,
  useDetachableWindow,
  usePortalWindow,
} from '../../../components/DetachableChartWindow';
import {
  isSameSyncedAsset,
  type SharedLiveQuote,
} from '../../../shared/contracts/liveQuote';
import type { WyckoffCandle } from '../../wyckoff-studio/types';
import { normalizeAssetSyncKey } from '../../wyckoff-studio/utils/assetSync';
import {
  OperativaCanvasChart,
  type DraftLineKey,
  type OperativaDraftOrderOverlay,
  type OperativaIndicatorsState,
  type OperativaLiveQuote,
} from '../chart/OperativaCanvasChart';
import type { PaperAccountSnapshotPayload } from '../utils/paperPortfolioSync';
import { buildWyckoffOrderProposal } from '../utils/wyckoffProposal';
import { AccountSettingsModal } from './AccountSettingsModal';
import {
  computeResolvedOrderQty,
  OrderTicketDrawer,
  type OrderDraftFormState,
} from './OrderTicketDrawer';

export interface OperativaLaunchRequest {
  symbol: string;
  name?: string;
  currency?: string;
  side?: 'BUY' | 'SELL';
  entry?: number;
  sl?: number;
  tp1?: number;
  tp2?: number;
  notes?: string;
  accountId?: string;
  requestId: number;
}

interface OperativaWorkspaceProps {
  favorites: FavoriteAsset[];
  syncedAsset: Pick<AssetProfile, 'ticker' | 'name' | 'exchange' | 'currency' | 'assetClass'>;
  sharedLiveQuote?: SharedLiveQuote | null;
  isLiveStreaming?: boolean;
  isActive: boolean;
  launchRequest?: OperativaLaunchRequest | null;
  onActiveSymbolChange?: (symbol: string, name?: string) => void;
  onLiveQuoteReceived?: (quote: SharedLiveQuote) => void;
  onPaperSnapshotsChanged?: (snapshots: PaperAccountSnapshotPayload[]) => void;
  onOpenCarteras?: (portfolioId?: string) => void;
}

const TIMEFRAMES = [
  { value: '5m', label: '5m' },
  { value: '15m', label: '15m' },
  { value: '1h', label: '1H' },
  { value: '4h', label: '4H' },
  { value: '1d', label: '1D' },
  { value: '1w', label: '1S' },
];

const DEFAULT_INDICATORS: OperativaIndicatorsState = {
  sma20: true,
  sma50: true,
  sma200: false,
  ema21: false,
  bollinger: false,
  vwap: false,
  volume: true,
  rsi: true,
  macd: false,
  stochastic: false,
};

function makeInitialForm(spotPrice: number, decimals = 2): OrderDraftFormState {
  const px = Number.isFinite(spotPrice) && spotPrice > 0 ? spotPrice : 100;
  return {
    side: 'BUY',
    type: 'LIMIT',
    orderClass: 'BRACKET',
    sizeMode: 'amount',
    units: '10',
    amount: '2500',
    riskPct: '1.0',
    limitPrice: px.toFixed(decimals),
    stopPrice: (px * 1.01).toFixed(decimals),
    trailMode: 'percent',
    trailValue: '2.0',
    timeInForce: 'GTC',
    useStopLoss: true,
    stopLossPrice: (px * 0.96).toFixed(decimals),
    useTakeProfit: true,
    takeProfitPrice: (px * 1.08).toFixed(decimals),
    useTakeProfit2: false,
    takeProfit2Price: (px * 1.14).toFixed(decimals),
    partialTp1Pct: '50',
    breakevenOnTp1: true,
    childSide: 'SELL',
    childType: 'LIMIT',
    childPrice: (px * 1.05).toFixed(decimals),
    childStopPrice: '',
    childQuantity: '',
    notes: '',
  };
}

export const OperativaWorkspace: React.FC<OperativaWorkspaceProps> = ({
  favorites,
  syncedAsset,
  sharedLiveQuote = null,
  isLiveStreaming = true,
  isActive,
  launchRequest,
  onActiveSymbolChange,
  onLiveQuoteReceived,
  onPaperSnapshotsChanged,
  onOpenCarteras,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<OperativaCanvasChart | null>(null);
  const lastLaunchRef = useRef<number>(-1);
  const initializedRef = useRef(false);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Market state
  const [symbol, setSymbol] = useState(syncedAsset.ticker || 'AAPL');
  const [symbolInput, setSymbolInput] = useState(syncedAsset.ticker || 'AAPL');
  const [assetName, setAssetName] = useState(syncedAsset.name || syncedAsset.ticker || 'Apple Inc.');
  const [assetCurrency, setAssetCurrency] = useState(syncedAsset.currency || 'USD');
  const [timeframe, setTimeframe] = useState('1d');
  const [decimals, setDecimals] = useState(2);
  const [candles, setCandles] = useState<WyckoffCandle[]>([]);
  const [liveQuote, setLiveQuote] = useState<OperativaLiveQuote | null>(null);
  const [loadingChart, setLoadingChart] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [readout, setReadout] = useState('O: —  H: —  L: —  C: —');

  // Indicators
  const [indicators, setIndicators] = useState<OperativaIndicatorsState>(DEFAULT_INDICATORS);

  // Trading accounts & ledger
  const [brokers, setBrokers] = useState<BrokerCapabilities[]>([]);
  const [accounts, setAccounts] = useState<TradingAccount[]>([]);
  const [selectedAccountId, setSelectedAccountId] = useState<string>('paper_main');
  const [metrics, setMetrics] = useState<AccountMetrics | null>(null);
  const [positions, setPositions] = useState<TradingPosition[]>([]);
  const [orders, setOrders] = useState<TradingOrder[]>([]);
  const [executions, setExecutions] = useState<TradingExecution[]>([]);
  const [equityHistory, setEquityHistory] = useState<EquitySnapshot[]>([]);

  // Order drawer & graphical interaction
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [form, setForm] = useState<OrderDraftFormState>(() => makeInitialForm(100, 2));
  const [pickTarget, setPickTarget] = useState<DraftLineKey | null>(null);
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [wyckoffBanner, setWyckoffBanner] = useState<{ badge: string; setup: string } | null>(null);
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [resettingPaper, setResettingPaper] = useState(false);

  // Account modal & bottom panel
  const [accountModalMode, setAccountModalMode] = useState<'edit' | 'create' | 'brokers' | null>(null);
  const [bottomTab, setBottomTab] = useState<'positions' | 'orders' | 'history' | 'metrics'>(
    'orders'
  );
  const [orderStatusFilter, setOrderStatusFilter] = useState<
    'all' | 'pending' | 'filled' | 'cancelled'
  >('all');
  const [bottomCollapsed, setBottomCollapsed] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const portalWin = usePortalWindow();
  const chartPopout = useDetachableWindow({
    windowName: 'meridian-popout-operativa',
    title: `Meridian Wyckoff — Operativa · ${symbol} (${timeframe})`,
    defaultWidth: 1320,
    defaultHeight: 840,
  });
  const effectiveActive = isActive || chartPopout.isDetached;

  const currentPrice = useMemo(
    () => liveQuote?.price ?? (candles.length ? candles[candles.length - 1].close : 0),
    [liveQuote?.price, candles]
  );

  const selectedAccount = useMemo(
    () => accounts.find((a) => a.id === selectedAccountId) ?? accounts[0] ?? null,
    [accounts, selectedAccountId]
  );

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3600);
  }, []);

  // Load accounts & sync to Carteras de Inversión
  const fetchAccountsAndState = useCallback(
    async (targetAccountId?: string, livePriceOverride?: Record<string, number>) => {
      try {
        const [accRes, brkRes] = await Promise.all([
          fetch('/api/trading/accounts'),
          fetch('/api/trading/brokers'),
        ]);
        if (brkRes.ok) {
          const bData = (await brkRes.json()) as { brokers?: BrokerCapabilities[] };
          setBrokers(bData.brokers || []);
        }
        if (!accRes.ok) return;
        const aData = (await accRes.json()) as {
          accounts?: TradingAccount[];
          snapshots?: PaperAccountSnapshotPayload[];
        };
        const accList = aData.accounts || [];
        setAccounts(accList);
        if (aData.snapshots && onPaperSnapshotsChanged) {
          onPaperSnapshotsChanged(aData.snapshots);
        }

        const effectiveId =
          targetAccountId && accList.some((a) => a.id === targetAccountId)
            ? targetAccountId
            : accList.some((a) => a.id === selectedAccountId)
            ? selectedAccountId
            : accList[0]?.id;

        if (!effectiveId) return;
        if (effectiveId !== selectedAccountId) setSelectedAccountId(effectiveId);

        const priceQuery =
          livePriceOverride && Object.keys(livePriceOverride).length
            ? `?prices=${encodeURIComponent(JSON.stringify(livePriceOverride))}`
            : '';
        const stRes = await fetch(
          `/api/trading/accounts/${encodeURIComponent(effectiveId)}/state${priceQuery}`
        );
        if (stRes.ok) {
          const st = (await stRes.json()) as {
            account: TradingAccount;
            metrics: AccountMetrics;
            positions: TradingPosition[];
            orders: TradingOrder[];
            executions: TradingExecution[];
            equityHistory: EquitySnapshot[];
          };
          setMetrics(st.metrics);
          setPositions(st.positions || []);
          setOrders(st.orders || []);
          setExecutions(st.executions || []);
          setEquityHistory(st.equityHistory || []);
        }
      } catch {
        // ignore transient network errors
      }
    },
    [selectedAccountId, onPaperSnapshotsChanged]
  );

  // Load candles for symbol + evaluate pending orders against latest bar
  const loadMarketData = useCallback(
    async (
      sym: string,
      tf: string,
      resetView = true,
      notifyParent = true,
      keepFormPrices = false
    ) => {
      const cleanSym = sym.trim().toUpperCase();
      if (!cleanSym) return;
      if (resetView) setLoadingChart(true);
      try {
        const res = await fetch(
          `/api/wyckoff/market?symbol=${encodeURIComponent(cleanSym)}&interval=${encodeURIComponent(
            tf
          )}&provider=auto`
        );
        const data = (await res.json()) as {
          symbol?: string;
          name?: string;
          currency?: string;
          decimals?: number;
          candles?: WyckoffCandle[];
          error?: string;
        };
        if (!res.ok || !data.candles?.length) {
          throw new Error(data.error || `No se encontraron datos para ${cleanSym}`);
        }
        const loadedSym = (data.symbol || cleanSym).toUpperCase();
        const dec = data.decimals ?? 2;
        if (resetView) {
          setLiveQuote(null);
          setWyckoffBanner(null);
          chartRef.current?.updateLiveQuote(null);
        }
        setSymbol(loadedSym);
        setSymbolInput(loadedSym);
        setAssetName(data.name || loadedSym);
        setAssetCurrency(data.currency || (loadedSym.endsWith('.MC') ? 'EUR' : 'USD'));
        setDecimals(dec);
        setCandles(data.candles);
        chartRef.current?.setData(data.candles, dec, resetView);

        const lastBar = data.candles[data.candles.length - 1];
        if (!keepFormPrices && resetView) {
          setForm((prev) => {
            const fresh = makeInitialForm(lastBar.close, dec);
            return {
              ...fresh,
              sizeMode: prev.sizeMode,
              amount: prev.amount,
              riskPct: prev.riskPct,
            };
          });
        }

        if (notifyParent && onActiveSymbolChange) {
          onActiveSymbolChange(loadedSym, data.name || loadedSym);
        }

        // Evaluar órdenes activas contra el precio más reciente
        const evalRes = await fetch('/api/trading/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticks: [
              {
                symbol: loadedSym,
                price: lastBar.close,
                high: lastBar.high,
                low: lastBar.low,
              },
            ],
          }),
        });
        if (evalRes.ok) {
          const evData = (await evalRes.json()) as { filledOrders?: TradingOrder[] };
          if (evData.filledOrders && evData.filledOrders.length > 0) {
            showToast(
              `✅ ${evData.filledOrders.length} orden(es) ejecutada(s) en ${loadedSym} @ ${lastBar.close.toFixed(
                dec
              )}`
            );
          }
        }
        await fetchAccountsAndState(undefined, { [loadedSym]: lastBar.close });
      } catch (err) {
        if (resetView) {
          showToast(err instanceof Error ? err.message : 'Error cargando velas');
        }
      } finally {
        if (resetView) setLoadingChart(false);
      }
    },
    [fetchAccountsAndState, onActiveSymbolChange, showToast]
  );

  // Refs for fresh callbacks inside canvas
  const pickTargetRef = useRef(pickTarget);
  pickTargetRef.current = pickTarget;
  const formRef = useRef(form);
  formRef.current = form;
  const decimalsRef = useRef(decimals);
  decimalsRef.current = decimals;

  const handleModifyOrderPrice = useCallback(
    async (orderId: string, newPrice: number) => {
      const targetOrder = orders.find((o) => o.id === orderId);
      if (!targetOrder) return;
      const patch =
        targetOrder.type === 'LIMIT'
          ? { limitPrice: newPrice }
          : targetOrder.type === 'STOP' || targetOrder.type === 'TRAILING_STOP'
          ? { stopPrice: newPrice }
          : { limitPrice: newPrice };

      try {
        const res = await fetch(`/api/trading/orders/${encodeURIComponent(orderId)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(patch),
        });
        if (!res.ok) throw new Error('No se pudo modificar la orden');
        showToast(`↕ Orden modificada a ${newPrice.toFixed(decimalsRef.current)}`);
        await fetchAccountsAndState(undefined, currentPrice ? { [symbol]: currentPrice } : undefined);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error modificando orden');
      }
    },
    [orders, fetchAccountsAndState, currentPrice, symbol, showToast]
  );

  const handleModifyOrderPriceRef = useRef(handleModifyOrderPrice);
  handleModifyOrderPriceRef.current = handleModifyOrderPrice;

  // Initialize canvas once
  useEffect(() => {
    if (!canvasRef.current) return;
    const chart = new OperativaCanvasChart(canvasRef.current, {
      onHoverCandle: ({ candle, rsi, macd, stochK, sma20, ema21 }) => {
        const d = decimalsRef.current;
        const extras: string[] = [];
        if (sma20 !== null) extras.push(`SMA20:${sma20.toFixed(d)}`);
        if (ema21 !== null) extras.push(`EMA21:${ema21.toFixed(d)}`);
        if (rsi !== null) extras.push(`RSI:${rsi.toFixed(1)}`);
        if (macd !== null) extras.push(`MACD:${macd.toFixed(2)}`);
        if (stochK !== null) extras.push(`%K:${stochK.toFixed(1)}`);
        setReadout(
          `O:${candle.open.toFixed(d)}  H:${candle.high.toFixed(d)}  L:${candle.low.toFixed(
            d
          )}  C:${candle.close.toFixed(d)}  Vol:${Math.round(candle.volume).toLocaleString(
            'es-ES'
          )}${extras.length ? `  ·  ${extras.join('  ')}` : ''}`
        );
      },
      onClickPrice: (price) => {
        const target = pickTargetRef.current;
        const strPx = price.toFixed(decimalsRef.current);
        setDrawerOpen(true);
        if (!target || target === 'entry') {
          setForm((prev) => ({
            ...prev,
            limitPrice: prev.type === 'LIMIT' || prev.type === 'STOP_LIMIT' ? strPx : prev.limitPrice,
            stopPrice: prev.type === 'STOP' ? strPx : prev.stopPrice,
            type: prev.type === 'MARKET' ? 'LIMIT' : prev.type,
          }));
        } else if (target === 'sl') {
          setForm((prev) => ({ ...prev, orderClass: 'BRACKET', useStopLoss: true, stopLossPrice: strPx }));
        } else if (target === 'tp1') {
          setForm((prev) => ({ ...prev, orderClass: 'BRACKET', useTakeProfit: true, takeProfitPrice: strPx }));
        } else if (target === 'tp2') {
          setForm((prev) => ({ ...prev, orderClass: 'BRACKET', useTakeProfit2: true, takeProfit2Price: strPx }));
        } else if (target === 'child') {
          setForm((prev) => ({ ...prev, childPrice: strPx }));
        }
        setPickTarget(null);
      },
      onDragDraftLine: (key, newPrice) => {
        const strPx = newPrice.toFixed(decimalsRef.current);
        setForm((prev) => {
          if (key === 'entry') {
            return prev.type === 'STOP'
              ? { ...prev, stopPrice: strPx }
              : { ...prev, limitPrice: strPx };
          }
          if (key === 'sl') return { ...prev, stopLossPrice: strPx };
          if (key === 'tp1') return { ...prev, takeProfitPrice: strPx };
          if (key === 'tp2') return { ...prev, takeProfit2Price: strPx };
          if (key === 'child') return { ...prev, childPrice: strPx };
          return prev;
        });
      },
      onDragActiveOrder: (orderId, newPrice) => {
        void handleModifyOrderPriceRef.current(orderId, newPrice);
      },
    });
    chartRef.current = chart;
    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, []);

  // Re-attach existing chart instance seamlessly when moving between main window and floating popup
  useEffect(() => {
    const chart = chartRef.current;
    const canvas = canvasRef.current;
    if (!chart || !canvas) return;
    chart.attachCanvas(canvas);
    const rafId = requestAnimationFrame(() => chart.resize());
    return () => cancelAnimationFrame(rafId);
  }, [chartPopout.isDetached, portalWin]);

  // Sync indicators to chart
  useEffect(() => {
    chartRef.current?.setIndicators(indicators);
  }, [indicators]);

  // Build draft overlay & sync trading state to chart
  const symbolOpenPosition = useMemo(
    () =>
      positions.find(
        (p) => p.status === 'OPEN' && p.symbol.toUpperCase() === symbol.toUpperCase()
      ) || null,
    [positions, symbol]
  );

  const symbolActiveOrders = useMemo(
    () =>
      orders.filter(
        (o) =>
          o.symbol.toUpperCase() === symbol.toUpperCase() &&
          (o.status === 'WORKING' || o.status === 'PENDING_TRIGGER')
      ),
    [orders, symbol]
  );

  useEffect(() => {
    const entryRef =
      form.type === 'LIMIT' || form.type === 'STOP_LIMIT'
        ? Number(form.limitPrice) || currentPrice
        : form.type === 'STOP'
        ? Number(form.stopPrice) || currentPrice
        : currentPrice;

    const qty = computeResolvedOrderQty(
      form,
      entryRef,
      metrics?.equity ?? selectedAccount?.initialCapital ?? 25000
    );

    const draftOverlay: OperativaDraftOrderOverlay | null = drawerOpen
      ? {
          active: true,
          side: form.side,
          quantity: qty,
          currencySymbol: selectedAccount?.baseCurrency || 'EUR',
          entryPrice: entryRef > 0 ? entryRef : undefined,
          stopLossPrice:
            form.orderClass === 'BRACKET' && form.useStopLoss
              ? Number(form.stopLossPrice) || undefined
              : undefined,
          takeProfitPrice:
            form.orderClass === 'BRACKET' && form.useTakeProfit
              ? Number(form.takeProfitPrice) || undefined
              : undefined,
          takeProfit2Price:
            form.orderClass === 'BRACKET' && form.useTakeProfit && form.useTakeProfit2
              ? Number(form.takeProfit2Price) || undefined
              : undefined,
          childPrice:
            (form.orderClass === 'OCO' || form.orderClass === 'OTO') &&
            form.childType !== 'TRAILING_STOP'
              ? Number(form.childPrice) || undefined
              : undefined,
          childLabel: form.orderClass === 'OCO' ? 'PAREJA OCO' : 'HIJA OTO',
        }
      : null;

    chartRef.current?.setTradingState(
      draftOverlay,
      symbolActiveOrders,
      symbolOpenPosition,
      Boolean(pickTarget)
    );
  }, [
    drawerOpen,
    form,
    currentPrice,
    metrics?.equity,
    selectedAccount,
    symbolActiveOrders,
    symbolOpenPosition,
    pickTarget,
  ]);

  // Initial load
  useEffect(() => {
    if (initializedRef.current) return;
    initializedRef.current = true;
    void fetchAccountsAndState();
    void loadMarketData(syncedAsset.ticker || 'AAPL', '1d', true, false);
  }, [fetchAccountsAndState, loadMarketData, syncedAsset.ticker]);

  // Sync when user changes asset in Terminal or Wyckoff Studio
  useEffect(() => {
    if (!effectiveActive || !initializedRef.current) return;
    if (
      syncedAsset.ticker &&
      normalizeAssetSyncKey(syncedAsset.ticker) !== normalizeAssetSyncKey(symbol)
    ) {
      void loadMarketData(syncedAsset.ticker, timeframe, true, false);
    }
  }, [effectiveActive, syncedAsset.ticker, symbol, timeframe, loadMarketData]);

  // Handle launchRequest (from Terminal, Wyckoff Studio, or Carteras)
  useEffect(() => {
    if (!launchRequest || launchRequest.requestId === lastLaunchRef.current) return;
    lastLaunchRef.current = launchRequest.requestId;

    if (launchRequest.accountId) {
      setSelectedAccountId(launchRequest.accountId);
      void fetchAccountsAndState(launchRequest.accountId);
    }

    if (launchRequest.symbol) {
      const hasBracketLevels = Boolean(launchRequest.entry || launchRequest.sl || launchRequest.tp1);
      void loadMarketData(launchRequest.symbol, timeframe, true, false, hasBracketLevels).then(
        () => {
          if (hasBracketLevels) {
            const dec = decimalsRef.current;
            setDrawerOpen(true);
            setForm((prev) => ({
              ...prev,
              side: launchRequest.side || 'BUY',
              type: 'LIMIT',
              orderClass: 'BRACKET',
              limitPrice: launchRequest.entry
                ? launchRequest.entry.toFixed(dec)
                : prev.limitPrice,
              useStopLoss: Boolean(launchRequest.sl),
              stopLossPrice: launchRequest.sl
                ? launchRequest.sl.toFixed(dec)
                : prev.stopLossPrice,
              useTakeProfit: Boolean(launchRequest.tp1),
              takeProfitPrice: launchRequest.tp1
                ? launchRequest.tp1.toFixed(dec)
                : prev.takeProfitPrice,
              useTakeProfit2: Boolean(launchRequest.tp2),
              takeProfit2Price: launchRequest.tp2
                ? launchRequest.tp2.toFixed(dec)
                : prev.takeProfit2Price,
              notes: launchRequest.notes || prev.notes,
            }));
          }
        }
      );
    }
  }, [launchRequest, timeframe, fetchAccountsAndState, loadMarketData]);

  // Evaluar órdenes condicionales Paper contra un tick en vivo
  const sharedTickCounterRef = useRef(0);
  const evaluateLiveQuoteOrders = useCallback(
    async (targetSym: string, quote: OperativaLiveQuote) => {
      const clean = targetSym.trim().toUpperCase();
      if (!clean || !quote.price || quote.price <= 0) return;
      try {
        const evalRes = await fetch('/api/trading/evaluate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            ticks: [
              {
                symbol: clean,
                price: quote.price,
                high: quote.ask,
                low: quote.bid,
              },
            ],
          }),
        });
        if (evalRes.ok) {
          const evData = (await evalRes.json()) as { filledOrders?: TradingOrder[] };
          if (evData.filledOrders && evData.filledOrders.length > 0) {
            showToast(
              `✅ ${evData.filledOrders.length} orden(es) ejecutada(s) en ${clean} @ ${quote.price.toFixed(
                decimalsRef.current
              )}`
            );
            await fetchAccountsAndState(undefined, { [clean]: quote.price });
          }
        }
      } catch {
        // ignore transient evaluation error
      }
    },
    [fetchAccountsAndState, showToast]
  );

  // Sincronización directa desde el hub único de precios (Terminal + Wyckoff Studio + Operativa)
  useEffect(() => {
    if (!sharedLiveQuote || !symbol) return;
    if (!isSameSyncedAsset(sharedLiveQuote.symbol, symbol)) return;
    setLiveQuote(sharedLiveQuote);
    chartRef.current?.updateLiveQuote(sharedLiveQuote);

    if (effectiveActive && autoRefresh) {
      sharedTickCounterRef.current += 1;
      if (sharedTickCounterRef.current % 2 === 0) {
        void evaluateLiveQuoteOrders(symbol, sharedLiveQuote);
      }
    }
  }, [sharedLiveQuote, symbol, effectiveActive, autoRefresh, evaluateLiveQuoteOrders]);

  // Cotización ligera en tiempo real (fallback cuando el símbolo difiere del hub o live hub está pausado)
  const fetchLiveQuoteTick = useCallback(
    async (targetSym: string, evaluateOrders = false) => {
      const clean = targetSym.trim().toUpperCase();
      if (!clean) return;
      try {
        const res = await fetch(`/api/trading/quote?symbol=${encodeURIComponent(clean)}`);
        if (!res.ok) return;
        const data = (await res.json()) as { quote?: SharedLiveQuote };
        if (!data.quote) return;
        setLiveQuote(data.quote);
        chartRef.current?.updateLiveQuote(data.quote);
        onLiveQuoteReceived?.(data.quote);

        if (evaluateOrders && data.quote.price > 0) {
          await evaluateLiveQuoteOrders(clean, data.quote);
        }
      } catch {
        // ignore transient quote error
      }
    },
    [evaluateLiveQuoteOrders, onLiveQuoteReceived]
  );

  // Auto-refresh en tiempo real: reutiliza el hub 3s cuando el activo coincide y refresca velas cada 15s
  useEffect(() => {
    if (!effectiveActive || !autoRefresh || !symbol) return;
    const hubCoversSymbol = isLiveStreaming && isSameSyncedAsset(syncedAsset.ticker, symbol);
    let tickCount = 0;
    let quoteTimer: number | null = null;
    if (!hubCoversSymbol) {
      void fetchLiveQuoteTick(symbol, false);
      quoteTimer = window.setInterval(() => {
        tickCount++;
        void fetchLiveQuoteTick(symbol, tickCount % 2 === 0);
      }, 3000);
    }
    const candleTimer = window.setInterval(() => {
      void loadMarketData(symbol, timeframe, false, false, true);
    }, 15000);
    return () => {
      if (quoteTimer !== null) window.clearInterval(quoteTimer);
      window.clearInterval(candleTimer);
    };
  }, [
    effectiveActive,
    autoRefresh,
    isLiveStreaming,
    syncedAsset.ticker,
    symbol,
    timeframe,
    fetchLiveQuoteTick,
    loadMarketData,
  ]);

  // Resize canvas when drawer or bottom panel toggles
  useEffect(() => {
    const id = requestAnimationFrame(() => chartRef.current?.resize());
    return () => cancelAnimationFrame(id);
  }, [drawerOpen, bottomCollapsed, effectiveActive]);

  // Submit order
  const handleSubmitOrder = async () => {
    if (!selectedAccount || !currentPrice) return;
    const marketExecPrice =
      form.side === 'BUY'
        ? liveQuote?.ask ?? currentPrice
        : liveQuote?.bid ?? currentPrice;
    const entryRef =
      form.type === 'LIMIT' || form.type === 'STOP_LIMIT'
        ? Number(form.limitPrice) || currentPrice
        : form.type === 'STOP'
        ? Number(form.stopPrice) || currentPrice
        : marketExecPrice;
    const qty = computeResolvedOrderQty(
      form,
      entryRef,
      metrics?.equity ?? selectedAccount.initialCapital
    );
    if (qty <= 0) {
      showToast('Introduce una cantidad o % de riesgo válido.');
      return;
    }

    const req: PlaceOrderRequest = {
      accountId: selectedAccount.id,
      symbol,
      assetName,
      currency: assetCurrency,
      assetClass: syncedAsset.assetClass || 'Acción',
      side: form.side,
      type: form.type,
      orderClass: form.orderClass,
      quantity: qty,
      limitPrice:
        form.type === 'LIMIT' || form.type === 'STOP_LIMIT'
          ? Number(form.limitPrice) || undefined
          : undefined,
      stopPrice:
        form.type === 'STOP' || form.type === 'STOP_LIMIT'
          ? Number(form.stopPrice) || undefined
          : undefined,
      trailPercent:
        form.type === 'TRAILING_STOP' && form.trailMode === 'percent'
          ? Number(form.trailValue) || 2
          : undefined,
      trailAmount:
        form.type === 'TRAILING_STOP' && form.trailMode === 'amount'
          ? Number(form.trailValue) || undefined
          : undefined,
      timeInForce: form.timeInForce,
      currentMarketPrice: form.type === 'MARKET' ? marketExecPrice : currentPrice,
      notes: form.notes.trim() || undefined,
    };

    if (form.orderClass === 'BRACKET') {
      if (form.useStopLoss && Number(form.stopLossPrice) > 0) {
        req.stopLossPrice = Number(form.stopLossPrice);
      }
      if (form.useTakeProfit && Number(form.takeProfitPrice) > 0) {
        req.takeProfitPrice = Number(form.takeProfitPrice);
      }
      if (form.useTakeProfit && form.useTakeProfit2 && Number(form.takeProfit2Price) > 0) {
        req.takeProfit2Price = Number(form.takeProfit2Price);
        req.partialTp1Pct = Number(form.partialTp1Pct) || 50;
        req.breakevenOnTp1 = form.breakevenOnTp1;
      }
    } else if (form.orderClass === 'OCO') {
      const childQty = Number(form.childQuantity) || qty;
      req.ocoLeg = {
        side: form.childSide,
        type: form.childType,
        quantity: childQty,
        limitPrice: form.childType === 'LIMIT' ? Number(form.childPrice) || undefined : undefined,
        stopPrice: form.childType === 'STOP' ? Number(form.childPrice) || undefined : undefined,
        trailPercent:
          form.childType === 'TRAILING_STOP' ? Number(form.childPrice) || 2 : undefined,
      };
    } else if (form.orderClass === 'OTO') {
      const childQty = Number(form.childQuantity) || qty;
      req.otoChild = {
        side: form.childSide,
        type: form.childType,
        quantity: childQty,
        limitPrice: form.childType === 'LIMIT' ? Number(form.childPrice) || undefined : undefined,
        stopPrice: form.childType === 'STOP' ? Number(form.childPrice) || undefined : undefined,
        trailPercent:
          form.childType === 'TRAILING_STOP' ? Number(form.childPrice) || 2 : undefined,
      };
    }

    setSubmittingOrder(true);
    try {
      const res = await fetch('/api/trading/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req),
      });
      const data = (await res.json()) as {
        orders?: TradingOrder[];
        executions?: TradingExecution[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'Error al lanzar la orden.');

      const filledCount = data.executions?.length || 0;
      const totalOrders = data.orders?.length || 1;
      setBottomCollapsed(false);
      setBottomTab('orders');
      setOrderStatusFilter('all');
      showToast(
        filledCount > 0
          ? `✅ Orden ejecutada (${symbol} × ${qty.toFixed(2)}). ${
              totalOrders > 1 ? `Activadas ${totalOrders - 1} orden(es) asociadas.` : ''
            }`
          : `📌 ${totalOrders} orden(es) enviada(s) al libro (${form.orderClass}).`
      );
      await fetchAccountsAndState(selectedAccount.id, { [symbol]: currentPrice });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error lanzando orden.');
    } finally {
      setSubmittingOrder(false);
    }
  };

  const handleCancelOrder = async (orderId: string) => {
    try {
      const res = await fetch(`/api/trading/orders/${encodeURIComponent(orderId)}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('No se pudo cancelar la orden.');
      showToast('Orden cancelada.');
      await fetchAccountsAndState(selectedAccountId, currentPrice ? { [symbol]: currentPrice } : undefined);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error cancelando orden.');
    }
  };

  const handleClosePosition = async (pos: TradingPosition, closePct = 100) => {
    if (!selectedAccount) return;
    const closePx =
      pos.symbol.toUpperCase() === symbol.toUpperCase() && currentPrice > 0
        ? currentPrice
        : pos.lastPrice || pos.avgEntryPrice;
    try {
      const res = await fetch(
        `/api/trading/accounts/${encodeURIComponent(selectedAccount.id)}/positions/${encodeURIComponent(
          pos.id
        )}/close`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ marketPrice: closePx, closePct }),
        }
      );
      if (!res.ok) throw new Error('Error cerrando posición.');
      showToast(
        closePct < 100
          ? `Cerrado ${closePct}% de ${pos.symbol} @ ${closePx.toFixed(decimals)}`
          : `Posición ${pos.symbol} cerrada @ ${closePx.toFixed(decimals)}`
      );
      await fetchAccountsAndState(selectedAccount.id, { [pos.symbol]: closePx });
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error cerrando posición.');
    }
  };

  const openQuickTicket = (side: 'BUY' | 'SELL') => {
    const px =
      side === 'BUY'
        ? liveQuote?.ask ?? currentPrice ?? 100
        : liveQuote?.bid ?? currentPrice ?? 100;
    setWyckoffBanner(null);
    setForm((prev) => ({
      ...prev,
      side,
      limitPrice: px.toFixed(decimals),
      stopPrice: (side === 'BUY' ? px * 1.01 : px * 0.99).toFixed(decimals),
      stopLossPrice: (side === 'BUY' ? px * 0.96 : px * 1.04).toFixed(decimals),
      takeProfitPrice: (side === 'BUY' ? px * 1.08 : px * 0.92).toFixed(decimals),
      takeProfit2Price: (side === 'BUY' ? px * 1.14 : px * 0.86).toFixed(decimals),
      childSide: side === 'BUY' ? 'SELL' : 'BUY',
      childPrice: (side === 'BUY' ? px * 1.05 : px * 0.95).toFixed(decimals),
    }));
    setDrawerOpen(true);
  };

  const handleApplyWyckoffProposal = (requestedSide: 'AUTO' | 'BUY' | 'SELL' = 'AUTO') => {
    const proposal = buildWyckoffOrderProposal(candles, requestedSide, decimals, currentPrice);
    if (!proposal) {
      showToast('Se necesitan al menos 15 velas cargadas para calcular la propuesta Wyckoff.');
      return;
    }
    setForm((prev) => ({
      ...prev,
      side: proposal.side,
      type: 'LIMIT',
      orderClass: 'BRACKET',
      limitPrice: proposal.entry.toFixed(decimals),
      stopPrice: proposal.entry.toFixed(decimals),
      useStopLoss: true,
      stopLossPrice: proposal.sl.toFixed(decimals),
      useTakeProfit: true,
      takeProfitPrice: proposal.tp1.toFixed(decimals),
      useTakeProfit2: true,
      takeProfit2Price: proposal.tp2.toFixed(decimals),
      partialTp1Pct: '50',
      breakevenOnTp1: true,
      notes: `Wyckoff (${proposal.side === 'BUY' ? 'Largo' : 'Corto'}): ${proposal.setup}`,
    }));
    setWyckoffBanner({ badge: proposal.badge, setup: proposal.setup });
    setDrawerOpen(true);
    showToast(
      `🧠 Propuesta Wyckoff ${proposal.side === 'BUY' ? 'COMPRA' : 'VENTA'} cargada (SL ${proposal.sl.toFixed(
        decimals
      )} / TP1 ${proposal.tp1.toFixed(decimals)}). Ajusta en gráfico o ticket.`
    );
  };

  const handleConfirmResetPaper = async () => {
    if (!selectedAccount) return;
    setResettingPaper(true);
    try {
      const res = await fetch(
        `/api/trading/accounts/${encodeURIComponent(selectedAccount.id)}/reset`,
        { method: 'POST' }
      );
      const data = (await res.json()) as {
        account?: TradingAccount;
        snapshots?: PaperAccountSnapshotPayload[];
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || 'No se pudo resetear la cuenta Paper.');

      if (data.snapshots && onPaperSnapshotsChanged) {
        onPaperSnapshotsChanged(data.snapshots);
      }
      setConfirmResetOpen(false);
      setDrawerOpen(false);
      setPickTarget(null);
      setWyckoffBanner(null);
      await fetchAccountsAndState(
        selectedAccount.id,
        currentPrice ? { [symbol]: currentPrice } : undefined
      );
      showToast(
        `🔄 Escenario Paper «${selectedAccount.name}» reseteado de cero (órdenes, posiciones y cartera limpias).`
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Error reseteando escenario Paper.');
    } finally {
      setResettingPaper(false);
    }
  };

  const openPositions = useMemo(() => positions.filter((p) => p.status === 'OPEN'), [positions]);
  const activeOrdersAll = useMemo(
    () => orders.filter((o) => o.status === 'WORKING' || o.status === 'PENDING_TRIGGER'),
    [orders]
  );
  const filledOrdersAll = useMemo(
    () => orders.filter((o) => o.status === 'FILLED'),
    [orders]
  );
  const cancelledOrdersAll = useMemo(
    () => orders.filter((o) => o.status === 'CANCELLED' || o.status === 'REJECTED'),
    [orders]
  );
  const visibleOrders = useMemo(() => {
    if (orderStatusFilter === 'pending') return activeOrdersAll;
    if (orderStatusFilter === 'filled') return filledOrdersAll;
    if (orderStatusFilter === 'cancelled') return cancelledOrdersAll;
    return orders;
  }, [orders, activeOrdersAll, filledOrdersAll, cancelledOrdersAll, orderStatusFilter]);

  const indicatorChips: Array<{ key: keyof OperativaIndicatorsState; label: string }> = [
    { key: 'sma20', label: 'SMA 20' },
    { key: 'sma50', label: 'SMA 50' },
    { key: 'sma200', label: 'SMA 200' },
    { key: 'ema21', label: 'EMA 21' },
    { key: 'bollinger', label: 'Bollinger' },
    { key: 'vwap', label: 'VWAP' },
    { key: 'volume', label: 'Volumen' },
    { key: 'rsi', label: 'RSI' },
    { key: 'macd', label: 'MACD' },
    { key: 'stochastic', label: 'Estoc.' },
  ];

  const curr = selectedAccount?.baseCurrency || 'EUR';

  return (
    <div className="h-[calc(100vh-56px)] flex flex-col overflow-hidden bg-[#0B101B] text-slate-100">
      {/* BARRA SUPERIOR 1: CUENTA PAPER + MÉTRICAS EN VIVO + ACCIONES DE CUENTA */}
      <div className="border-b border-slate-800 bg-[#0F1523] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex items-center gap-1.5 rounded-md border border-fuchsia-500/40 bg-fuchsia-500/10 px-2.5 py-1 text-xs font-mono">
            <FlaskConical className="w-3.5 h-3.5 text-fuchsia-400" />
            <select
              value={selectedAccount?.id || ''}
              onChange={(e) => {
                setSelectedAccountId(e.target.value);
                void fetchAccountsAndState(
                  e.target.value,
                  currentPrice ? { [symbol]: currentPrice } : undefined
                );
              }}
              className="bg-transparent text-fuchsia-100 font-semibold focus:outline-none cursor-pointer"
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id} className="bg-[#0F1523] text-slate-100">
                  {a.name} ({a.baseCurrency})
                </option>
              ))}
            </select>
          </div>

          {metrics && (
            <div className="hidden lg:flex items-center gap-4 rounded-md border border-slate-800 bg-[#0B101B] px-3 py-1 text-[11px] font-mono tabular-nums">
              <span>
                Equity:{' '}
                <strong className="text-white">
                  {metrics.equity.toLocaleString('es-ES', { minimumFractionDigits: 2 })} {curr}
                </strong>
              </span>
              <span>
                Caja:{' '}
                <strong className="text-sky-300">
                  {metrics.cashBalance.toLocaleString('es-ES', { minimumFractionDigits: 2 })} {curr}
                </strong>
              </span>
              <span>
                P&amp;L:{' '}
                <strong
                  className={metrics.totalPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'}
                >
                  {metrics.totalPnL >= 0 ? '+' : ''}
                  {metrics.totalPnL.toFixed(2)} {curr} ({metrics.totalPnLPct >= 0 ? '+' : ''}
                  {metrics.totalPnLPct.toFixed(2)}%)
                </strong>
              </span>
              <span className="text-slate-400">
                Poder compra:{' '}
                <strong className="text-slate-200">
                  {metrics.buyingPower.toLocaleString('es-ES', { maximumFractionDigits: 0 })} {curr}
                </strong>
              </span>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setBottomTab('orders');
              setBottomCollapsed(false);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-mono font-semibold cursor-pointer transition ${
              bottomTab === 'orders' && !bottomCollapsed
                ? 'border-sky-500/60 bg-sky-500/20 text-sky-100'
                : 'border-slate-700 bg-[#0B101B] text-slate-200 hover:border-sky-500/60'
            }`}
            title="Ver listado de órdenes pendientes, condicionadas y realizadas"
          >
            <ClipboardList className="w-3.5 h-3.5 text-sky-400" />
            <span>Órdenes</span>
            <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] text-sky-300">
              {activeOrdersAll.length} pend · {filledOrdersAll.length} real
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAccountModalMode('edit')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs font-mono text-slate-200 hover:border-fuchsia-500/60 cursor-pointer"
            title="Ajustar capital inicial, comisiones, apalancamiento o crear nueva cuenta"
          >
            <Settings className="w-3.5 h-3.5 text-fuchsia-400" />
            <span>Capital / Comisiones</span>
          </button>

          <button
            type="button"
            onClick={() => setAccountModalMode('brokers')}
            className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs font-mono text-slate-300 hover:border-emerald-500/60 cursor-pointer"
            title="Ver conectores Broker API (IBKR, Alpaca, IG/Saxo)"
          >
            <Plug className="w-3.5 h-3.5 text-emerald-400" />
            <span className="hidden sm:inline">Brokers API</span>
          </button>

          {selectedAccount?.mode === 'paper' && (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-md border border-amber-500/45 bg-amber-500/10 px-2.5 py-1.5 text-xs font-mono font-semibold text-amber-200 hover:bg-amber-500/20 cursor-pointer"
              title="Resetear todo el escenario Paper Trading a cero (órdenes, posiciones, historial y cartera vinculada)"
            >
              <RotateCcw className="w-3.5 h-3.5 text-amber-300" />
              <span>Reset Cero</span>
            </button>
          )}

          {onOpenCarteras && selectedAccount && (
            <button
              type="button"
              onClick={() => onOpenCarteras(selectedAccount.linkedPortfolioId)}
              className="inline-flex items-center gap-1.5 rounded-md border border-blue-500/35 bg-blue-500/10 px-2.5 py-1.5 text-xs font-mono text-blue-200 hover:bg-blue-500/20 cursor-pointer"
              title="Ver evolución de esta cartera Paper en Carteras de Inversión"
            >
              <Briefcase className="w-3.5 h-3.5" />
              <span className="hidden md:inline">Ver Cartera</span>
            </button>
          )}
        </div>
      </div>

      {/* BARRA SUPERIOR 2: ACTIVO + TEMPORALIDAD + INDICADORES TÉCNICOS + LANZAR ORDEN */}
      <div className="border-b border-slate-800 bg-[#0D1321] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex items-center rounded-md border border-slate-700 bg-[#0B101B] overflow-hidden">
            <input
              type="text"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && symbolInput.trim()) {
                  void loadMarketData(symbolInput.trim(), timeframe, true, true);
                }
              }}
              placeholder="Ticker (AAPL, BTCUSDT...)"
              className="w-28 sm:w-32 px-2 py-1 text-xs font-mono bg-transparent text-white focus:outline-none"
            />
            <select
              value={timeframe}
              onChange={(e) => {
                const nextTf = e.target.value;
                setTimeframe(nextTf);
                void loadMarketData(symbol, nextTf, true, false, true);
              }}
              className="px-1.5 py-1 text-xs font-mono bg-slate-900 border-l border-slate-700 text-slate-200 focus:outline-none"
            >
              {TIMEFRAMES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => void loadMarketData(symbolInput || symbol, timeframe, true, true)}
              disabled={loadingChart}
              className="px-2.5 py-1 text-xs font-semibold bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              Ir
            </button>
          </div>

          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1 px-2 py-1 text-[11px] font-mono rounded border cursor-pointer ${
              autoRefresh
                ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300'
                : 'border-slate-700 bg-[#0B101B] text-slate-400'
            }`}
            title="Streaming de precio en tiempo real (Last + Bid/Ask cada 3s) y velas cada 15s"
          >
            <RefreshCw className={`w-3 h-3 ${autoRefresh ? 'animate-spin' : ''}`} />
            <span>Live 3s</span>
          </button>

          <div className="hidden xl:flex items-center gap-1">
            {favorites.slice(0, 4).map((f) => (
              <button
                key={f.ticker}
                type="button"
                onClick={() => void loadMarketData(f.ticker, timeframe, true, true)}
                className={`px-2 py-0.5 text-[10.5px] font-mono rounded border cursor-pointer ${
                  f.ticker.toUpperCase() === symbol.toUpperCase()
                    ? 'border-blue-500 bg-blue-600/20 text-blue-200'
                    : 'border-slate-800 bg-[#0B101B] text-slate-400 hover:text-slate-200'
                }`}
              >
                {f.ticker}
              </button>
            ))}
          </div>
        </div>

        {/* Chips de Indicadores Técnicos */}
        <div className="flex flex-wrap items-center gap-1">
          {indicatorChips.map((chip) => {
            const on = indicators[chip.key];
            return (
              <button
                key={chip.key}
                type="button"
                onClick={() => setIndicators((prev) => ({ ...prev, [chip.key]: !prev[chip.key] }))}
                className={`px-2 py-1 text-[10.5px] font-mono font-semibold rounded border transition cursor-pointer ${
                  on
                    ? 'bg-sky-600/20 border-sky-500/60 text-sky-200'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {chip.label}
              </button>
            );
          })}
        </div>

        {/* Botones rápidos de Compra / Venta / Propuesta Wyckoff / Desplegar Ticket */}
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => handleApplyWyckoffProposal('AUTO')}
            className="inline-flex items-center gap-1 rounded-md border border-fuchsia-500/50 bg-fuchsia-600/20 hover:bg-fuchsia-600/35 px-2.5 py-1 text-xs font-bold text-fuchsia-200 cursor-pointer"
            title="Cargar propuesta automática Wyckoff Studio (Entrada + Stop Loss + TP1/TP2 editables)"
          >
            <Brain className="w-3.5 h-3.5 text-fuchsia-300" />
            <span>Wyckoff SL/TP</span>
          </button>
          <button
            type="button"
            onClick={() => openQuickTicket('BUY')}
            className="inline-flex items-center gap-1 rounded-md bg-emerald-600 hover:bg-emerald-500 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
          >
            <TrendingUp className="w-3.5 h-3.5" />
            Compra
          </button>
          <button
            type="button"
            onClick={() => openQuickTicket('SELL')}
            className="inline-flex items-center gap-1 rounded-md bg-rose-600 hover:bg-rose-500 px-2.5 py-1 text-xs font-bold text-white cursor-pointer"
          >
            <TrendingDown className="w-3.5 h-3.5" />
            Venta
          </button>
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-mono font-semibold cursor-pointer ${
              drawerOpen
                ? 'border-sky-500 bg-sky-500/20 text-sky-200'
                : 'border-slate-700 bg-[#0B101B] text-slate-200 hover:border-sky-500/60'
            }`}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span>Ticket</span>
          </button>
          <DetachChartButton
            isDetached={chartPopout.isDetached}
            onDetach={chartPopout.detach}
            onReattach={chartPopout.reattach}
            accent="emerald"
            compact
          />
        </div>
      </div>

      {/* ZONA CENTRAL: GRAN GRÁFICO + VENTANA DESPLEGABLE DE AJUSTE FINAL */}
      <div className="flex-1 flex min-h-0 relative overflow-hidden">
        <DetachableChartHost
          controller={chartPopout}
          moduleLabel="Operativa"
          subtitle={`${symbol} · ${assetName} · ${timeframe}`}
          accent="emerald"
          placeholderClassName="flex-1 min-h-[280px] m-4"
        >
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {chartPopout.isDetached && (
              <div className="px-3 py-1.5 border-b border-slate-800 bg-[#0F1523] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-1">
                  {TIMEFRAMES.map((tf) => (
                    <button
                      key={tf.value}
                      type="button"
                      onClick={() => {
                        setTimeframe(tf.value);
                        void loadMarketData(symbol, tf.value, true, false);
                      }}
                      className={`px-2 py-0.5 text-[11px] font-mono rounded border cursor-pointer ${
                        timeframe === tf.value
                          ? 'bg-blue-600/25 border-blue-500 text-blue-200 font-semibold'
                          : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {tf.label}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap items-center gap-1">
                  {indicatorChips.map((chip) => {
                    const on = indicators[chip.key];
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        onClick={() =>
                          setIndicators((prev) => ({ ...prev, [chip.key]: !prev[chip.key] }))
                        }
                        className={`px-2 py-0.5 text-[10.5px] font-mono font-semibold rounded border transition cursor-pointer ${
                          on
                            ? 'bg-sky-600/20 border-sky-500/60 text-sky-200'
                            : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
            {/* Tira de lectura OHLCV + Precio en tiempo real + Bid / Ask */}
          <div className="px-3 py-1 border-b border-slate-800/80 bg-[#0B101B] flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-slate-300 shrink-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <strong className="text-white">
                {symbol} ({timeframe})
              </strong>
              {currentPrice > 0 && (
                <span className="inline-flex items-center gap-2 rounded border border-slate-700/80 bg-[#0F172A] px-2 py-0.5 text-[10.5px] tabular-nums">
                  <span className="inline-flex items-center gap-1 text-white font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {currentPrice.toFixed(decimals)}
                  </span>
                  {liveQuote && (
                    <>
                      <span className="text-rose-300">
                        BID <strong>{liveQuote.bid.toFixed(decimals)}</strong>
                      </span>
                      <span className="text-emerald-300">
                        ASK <strong>{liveQuote.ask.toFixed(decimals)}</strong>
                      </span>
                      <span
                        className="text-[9.5px] text-slate-500"
                        title={
                          liveQuote.bidAskSource === 'real'
                            ? 'Bid/Ask en tiempo real del libro de órdenes'
                            : 'Spread estimado (mercado fuera de horario o sin libro L1)'
                        }
                      >
                        {liveQuote.bidAskSource === 'real' ? 'L1' : 'Est.'}
                      </span>
                    </>
                  )}
                </span>
              )}
              <span className="truncate text-slate-400">{readout}</span>
            </div>
            <span className="text-[10px] text-slate-500">
              {pickTarget
                ? `🎯 Haz clic en el gráfico para fijar precio de ${pickTarget.toUpperCase()}`
                : 'Arrastra líneas ↕ en el gráfico para ajustar borrador u órdenes activas'}
            </span>
          </div>

          <div className="flex-1 relative min-h-0 bg-[#0B101B]">
            <canvas ref={canvasRef} className="w-full h-full block" />
            {toastMsg && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 rounded-lg border border-sky-500/50 bg-slate-900/95 px-4 py-1.5 text-xs text-slate-100 shadow-xl">
                {toastMsg}
              </div>
            )}
          </div>
          </div>
        </DetachableChartHost>

        {/* Ventana desplegable de ajuste final */}
        <OrderTicketDrawer
          open={drawerOpen}
          symbol={symbol}
          assetName={assetName}
          currentPrice={currentPrice}
          liveQuote={liveQuote}
          decimals={decimals}
          account={selectedAccount}
          metrics={metrics}
          form={form}
          pickTarget={pickTarget}
          wyckoffBanner={wyckoffBanner}
          submitting={submittingOrder}
          onClose={() => {
            setDrawerOpen(false);
            setPickTarget(null);
          }}
          onChangeForm={(patch) => setForm((prev) => ({ ...prev, ...patch }))}
          onTogglePickTarget={setPickTarget}
          onApplyWyckoffProposal={handleApplyWyckoffProposal}
          onSubmitOrder={() => void handleSubmitOrder()}
        />
      </div>

      {/* PANEL INFERIOR PLEGABLE: POSICIONES, ÓRDENES CONDICIONALES, HISTORIAL, MÉTRICAS */}
      <section className="border-t border-slate-800 bg-[#0F1523] shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-1.5 border-b border-slate-800/80">
          <div className="flex flex-wrap items-center gap-1 text-xs">
            {(
              [
                {
                  id: 'orders',
                  label: `Órdenes (${orders.length}) · ${activeOrdersAll.length} pend. / ${filledOrdersAll.length} real.`,
                },
                { id: 'positions', label: `Posiciones Abiertas (${openPositions.length})` },
                { id: 'history', label: `Libro de Ejecuciones (${executions.length})` },
                { id: 'metrics', label: 'Evolución y Métricas' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  setBottomTab(t.id);
                  setBottomCollapsed(false);
                }}
                className={`px-2.5 py-1 rounded font-mono text-[11px] font-semibold transition cursor-pointer ${
                  bottomTab === t.id && !bottomCollapsed
                    ? 'bg-blue-600/20 border border-blue-500/50 text-blue-200'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setBottomCollapsed((v) => !v)}
            className="inline-flex items-center gap-1 text-[11px] font-mono text-slate-400 hover:text-white cursor-pointer"
          >
            {bottomCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" /> Expandir panel
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" /> Plegar
              </>
            )}
          </button>
        </div>

        {!bottomCollapsed && (
          <div className="h-[225px] overflow-auto px-3 py-2">
            {bottomTab === 'positions' && (
              openPositions.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                  No hay posiciones abiertas en {selectedAccount?.name}. Usa Compra / Venta para lanzar tu primera orden Paper.
                </div>
              ) : (
                <table className="w-full text-xs font-mono text-left">
                  <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Activo</th>
                      <th className="py-1.5 pr-3">Lado</th>
                      <th className="py-1.5 pr-3">Unid.</th>
                      <th className="py-1.5 pr-3">Entrada Media</th>
                      <th className="py-1.5 pr-3">Precio Actual</th>
                      <th className="py-1.5 pr-3">P&amp;L Flotante</th>
                      <th className="py-1.5 text-right">Acciones</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {openPositions.map((p) => {
                      const spot =
                        p.symbol.toUpperCase() === symbol.toUpperCase() && currentPrice > 0
                          ? currentPrice
                          : p.lastPrice;
                      const pnl =
                        (p.side === 'LONG' ? spot - p.avgEntryPrice : p.avgEntryPrice - spot) *
                        p.quantity;
                      const pnlPct =
                        p.avgEntryPrice > 0
                          ? ((p.side === 'LONG' ? spot - p.avgEntryPrice : p.avgEntryPrice - spot) /
                              p.avgEntryPrice) *
                            100
                          : 0;
                      return (
                        <tr key={p.id} className="hover:bg-slate-800/30">
                          <td className="py-1.5 pr-3">
                            <button
                              type="button"
                              onClick={() => void loadMarketData(p.symbol, timeframe, true, true)}
                              className="font-bold text-sky-300 hover:underline cursor-pointer"
                            >
                              {p.symbol}
                            </button>
                          </td>
                          <td className="py-1.5 pr-3">
                            <span
                              className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                                p.side === 'LONG'
                                  ? 'bg-emerald-500/15 text-emerald-300'
                                  : 'bg-rose-500/15 text-rose-300'
                              }`}
                            >
                              {p.side}
                            </span>
                          </td>
                          <td className="py-1.5 pr-3">{p.quantity}</td>
                          <td className="py-1.5 pr-3">{p.avgEntryPrice.toFixed(decimals)}</td>
                          <td className="py-1.5 pr-3">{spot.toFixed(decimals)}</td>
                          <td
                            className={`py-1.5 pr-3 font-semibold ${
                              pnl >= 0 ? 'text-emerald-400' : 'text-rose-400'
                            }`}
                          >
                            {pnl >= 0 ? '+' : ''}
                            {pnl.toFixed(2)} {p.currency} ({pnlPct >= 0 ? '+' : ''}
                            {pnlPct.toFixed(2)}%)
                          </td>
                          <td className="py-1.5 text-right space-x-1.5">
                            <button
                              type="button"
                              onClick={() => void handleClosePosition(p, 50)}
                              className="px-2 py-0.5 rounded border border-amber-500/40 bg-amber-500/10 text-amber-200 hover:bg-amber-500/20 text-[10.5px] cursor-pointer"
                            >
                              Cerrar 50%
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleClosePosition(p, 100)}
                              className="px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/15 text-rose-200 hover:bg-rose-500/25 text-[10.5px] cursor-pointer"
                            >
                              Cerrar 100%
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )
            )}

            {bottomTab === 'orders' && (
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="inline-flex items-center rounded-md border border-slate-800 bg-[#0B101B] p-0.5 text-[10.5px] font-mono">
                    {(
                      [
                        { id: 'all', label: `Todas (${orders.length})` },
                        { id: 'pending', label: `Pendientes / Activas (${activeOrdersAll.length})` },
                        { id: 'filled', label: `Realizadas (${filledOrdersAll.length})` },
                        { id: 'cancelled', label: `Canceladas (${cancelledOrdersAll.length})` },
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setOrderStatusFilter(f.id)}
                        className={`px-2.5 py-1 rounded cursor-pointer transition ${
                          orderStatusFilter === f.id
                            ? 'bg-sky-600/25 text-sky-200 font-semibold'
                            : 'text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    Haz clic en cualquier ticker para abrirlo en el gráfico · Arrastra las líneas pendientes para modificar precio
                  </span>
                </div>

                {visibleOrders.length === 0 ? (
                  <div className="py-10 flex items-center justify-center text-xs text-slate-500 font-mono">
                    No hay órdenes en este filtro. Pulsa Compra o Venta arriba para lanzar tu primera orden.
                  </div>
                ) : (
                  <table className="w-full text-xs font-mono text-left">
                    <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
                      <tr>
                        <th className="py-1.5 pr-3">Fecha</th>
                        <th className="py-1.5 pr-3">Activo</th>
                        <th className="py-1.5 pr-3">Estado</th>
                        <th className="py-1.5 pr-3">Clase / Rol</th>
                        <th className="py-1.5 pr-3">Lado · Tipo</th>
                        <th className="py-1.5 pr-3">Unid.</th>
                        <th className="py-1.5 pr-3">Precio / Trigger / Fill</th>
                        <th className="py-1.5 pr-3">Comisión</th>
                        <th className="py-1.5 text-right">Acción</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {visibleOrders.map((o) => {
                        const isPending = o.status === 'WORKING' || o.status === 'PENDING_TRIGGER';
                        const isFilled = o.status === 'FILLED';
                        const ts = o.filledAt || o.updatedAt || o.createdAt;
                        return (
                          <tr key={o.id} className="hover:bg-slate-800/30">
                            <td className="py-1.5 pr-3 text-slate-400 whitespace-nowrap">
                              {new Date(ts).toLocaleString('es-ES', {
                                day: '2-digit',
                                month: '2-digit',
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </td>
                            <td className="py-1.5 pr-3">
                              <button
                                type="button"
                                onClick={() => void loadMarketData(o.symbol, timeframe, true, true)}
                                className="font-bold text-sky-300 hover:underline cursor-pointer"
                              >
                                {o.symbol}
                              </button>
                            </td>
                            <td className="py-1.5 pr-3">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap ${
                                  o.status === 'PENDING_TRIGGER'
                                    ? 'bg-purple-500/15 text-purple-300 border border-purple-500/30'
                                    : o.status === 'WORKING'
                                    ? 'bg-sky-500/15 text-sky-300 border border-sky-500/30'
                                    : isFilled
                                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35'
                                    : 'bg-slate-800 text-slate-400 border border-slate-700'
                                }`}
                              >
                                {o.status === 'PENDING_TRIGGER'
                                  ? '⏳ CONDICIONADA'
                                  : o.status === 'WORKING'
                                  ? 'PENDIENTE'
                                  : isFilled
                                  ? '✅ REALIZADA'
                                  : 'CANCELADA'}
                              </span>
                            </td>
                            <td className="py-1.5 pr-3 text-slate-300 whitespace-nowrap">
                              <span className="inline-flex items-center gap-1">
                                {(o.parentOrderId || o.ocoGroupId) && (
                                  <GitBranch className="w-3 h-3 text-purple-400" />
                                )}
                                {o.orderClass} · {o.role || 'ENTRY'}
                              </span>
                            </td>
                            <td className="py-1.5 pr-3 whitespace-nowrap">
                              <span className={o.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                                {o.side}
                              </span>{' '}
                              {o.type}
                            </td>
                            <td className="py-1.5 pr-3">{o.quantity}</td>
                            <td className="py-1.5 pr-3 text-amber-200 whitespace-nowrap">
                              {isFilled && o.filledPrice !== undefined ? (
                                <span className="text-emerald-300 font-semibold">
                                  Fill {o.filledPrice.toFixed(decimals)}
                                </span>
                              ) : (
                                <>
                                  {o.limitPrice !== undefined
                                    ? `Lim ${o.limitPrice.toFixed(decimals)} `
                                    : ''}
                                  {o.stopPrice !== undefined
                                    ? `Stop ${o.stopPrice.toFixed(decimals)} `
                                    : ''}
                                  {o.trailPercent ? `(Trail ${o.trailPercent}%)` : ''}
                                </>
                              )}
                            </td>
                            <td className="py-1.5 pr-3 text-slate-400">
                              {o.commissionPaid !== undefined
                                ? `−${o.commissionPaid.toFixed(2)}`
                                : '—'}
                            </td>
                            <td className="py-1.5 text-right">
                              {isPending ? (
                                <button
                                  type="button"
                                  onClick={() => void handleCancelOrder(o.id)}
                                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded border border-rose-500/40 bg-rose-500/10 text-rose-300 hover:bg-rose-500/20 text-[10.5px] cursor-pointer"
                                >
                                  <X className="w-3 h-3" /> Cancelar
                                </button>
                              ) : (
                                <span className="text-[10px] text-slate-500 truncate max-w-[140px] inline-block">
                                  {o.notes || '—'}
                                </span>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            )}

            {bottomTab === 'history' && (
              executions.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-slate-500 font-mono">
                  Aún no hay ejecuciones registradas en esta cuenta Paper.
                </div>
              ) : (
                <table className="w-full text-xs font-mono text-left">
                  <thead className="text-[10px] uppercase text-slate-500 border-b border-slate-800">
                    <tr>
                      <th className="py-1.5 pr-3">Fecha</th>
                      <th className="py-1.5 pr-3">Activo</th>
                      <th className="py-1.5 pr-3">Operación</th>
                      <th className="py-1.5 pr-3">Unid.</th>
                      <th className="py-1.5 pr-3">Precio Fill</th>
                      <th className="py-1.5 pr-3">Comisión</th>
                      <th className="py-1.5 pr-3">P&amp;L Realizado</th>
                      <th className="py-1.5">Notas</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {executions.slice(0, 50).map((ex) => (
                      <tr key={ex.id}>
                        <td className="py-1.5 pr-3 text-slate-400">
                          {new Date(ex.executedAt).toLocaleString('es-ES', {
                            day: '2-digit',
                            month: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </td>
                        <td className="py-1.5 pr-3 font-bold text-white">{ex.symbol}</td>
                        <td className="py-1.5 pr-3">
                          <span className={ex.side === 'BUY' ? 'text-emerald-400' : 'text-rose-400'}>
                            {ex.side}
                          </span>{' '}
                          {ex.orderType}
                        </td>
                        <td className="py-1.5 pr-3">{ex.quantity}</td>
                        <td className="py-1.5 pr-3">{ex.price.toFixed(decimals)}</td>
                        <td className="py-1.5 pr-3 text-amber-300">−{ex.commission.toFixed(2)}</td>
                        <td
                          className={`py-1.5 pr-3 font-semibold ${
                            ex.realizedPnL > 0
                              ? 'text-emerald-400'
                              : ex.realizedPnL < 0
                              ? 'text-rose-400'
                              : 'text-slate-400'
                          }`}
                        >
                          {ex.realizedPnL !== 0
                            ? `${ex.realizedPnL > 0 ? '+' : ''}${ex.realizedPnL.toFixed(2)}`
                            : '—'}
                        </td>
                        <td className="py-1.5 text-slate-400 truncate max-w-[200px]">
                          {ex.notes || ex.role || '—'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )
            )}

            {bottomTab === 'metrics' && metrics && (
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 h-full items-center">
                <div className="lg:col-span-2 grid grid-cols-2 sm:grid-cols-4 gap-2.5 font-mono text-xs">
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">CAPITAL INICIAL</div>
                    <div className="mt-0.5 font-bold text-white">
                      {metrics.initialCapital.toLocaleString('es-ES')} {curr}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">EQUITY ACTUAL</div>
                    <div className="mt-0.5 font-bold text-sky-300">
                      {metrics.equity.toLocaleString('es-ES')} {curr}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">WIN RATE</div>
                    <div className="mt-0.5 font-bold text-emerald-300">
                      {metrics.winRatePct.toFixed(1)}% ({metrics.winningTrades}G / {metrics.losingTrades}P)
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">PROFIT FACTOR</div>
                    <div className="mt-0.5 font-bold text-white">
                      {metrics.profitFactor !== null ? metrics.profitFactor.toFixed(2) : '—'}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">P&amp;L REALIZADO</div>
                    <div
                      className={`mt-0.5 font-bold ${
                        metrics.realizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {metrics.realizedPnL >= 0 ? '+' : ''}
                      {metrics.realizedPnL.toFixed(2)} {curr}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">P&amp;L FLOTANTE</div>
                    <div
                      className={`mt-0.5 font-bold ${
                        metrics.unrealizedPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {metrics.unrealizedPnL >= 0 ? '+' : ''}
                      {metrics.unrealizedPnL.toFixed(2)} {curr}
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">MAX DRAWDOWN</div>
                    <div className="mt-0.5 font-bold text-rose-300">
                      −{metrics.maxDrawdownPct.toFixed(2)}%
                    </div>
                  </div>
                  <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5">
                    <div className="text-[10px] text-slate-500">COMISIONES TOTALES</div>
                    <div className="mt-0.5 font-bold text-amber-300">
                      −{metrics.totalCommissions.toFixed(2)} {curr}
                    </div>
                  </div>
                </div>

                {/* Mini Curva Equity SVG */}
                <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-3 h-full flex flex-col justify-between">
                  <div className="flex items-center justify-between text-[10px] font-mono text-slate-400">
                    <span className="inline-flex items-center gap-1">
                      <Activity className="w-3.5 h-3.5 text-emerald-400" />
                      CURVA DE EQUITY ({equityHistory.length} pts)
                    </span>
                    <span className={metrics.totalPnLPct >= 0 ? 'text-emerald-400' : 'text-rose-400'}>
                      {metrics.totalPnLPct >= 0 ? '+' : ''}
                      {metrics.totalPnLPct.toFixed(2)}%
                    </span>
                  </div>
                  {equityHistory.length >= 2 ? (
                    (() => {
                      const vals = equityHistory.map((e) => e.equity);
                      const min = Math.min(...vals);
                      const max = Math.max(...vals);
                      const span = max - min || 1;
                      const pts = vals
                        .map((v, i) => {
                          const x = (i / (vals.length - 1)) * 280;
                          const y = 95 - ((v - min) / span) * 85;
                          return `${x.toFixed(1)},${y.toFixed(1)}`;
                        })
                        .join(' ');
                      const stroke = metrics.totalPnL >= 0 ? '#10b981' : '#f43f5e';
                      return (
                        <svg viewBox="0 0 280 100" className="w-full h-24 overflow-visible">
                          <polyline
                            fill="none"
                            stroke={stroke}
                            strokeWidth="2"
                            points={pts}
                          />
                        </svg>
                      );
                    })()
                  ) : (
                    <div className="flex-1 flex items-center justify-center text-[11px] font-mono text-slate-600">
                      Ejecuta operaciones para trazar la curva de capital.
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* Modal de configuración de cuenta / comisiones / conectores Broker API */}
      <AccountSettingsModal
        open={accountModalMode !== null}
        mode={accountModalMode || 'edit'}
        account={selectedAccount}
        brokers={brokers}
        canDelete={accounts.length > 1}
        onClose={() => setAccountModalMode(null)}
        onCreateAccount={async (req: CreateAccountRequest) => {
          const res = await fetch('/api/trading/accounts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req),
          });
          const data = (await res.json()) as { account?: TradingAccount; error?: string };
          if (!res.ok || !data.account) throw new Error(data.error || 'Error creando cuenta.');
          setSelectedAccountId(data.account.id);
          await fetchAccountsAndState(data.account.id);
          showToast(`✅ Cuenta Paper «${data.account.name}» creada y vinculada a Carteras.`);
        }}
        onUpdateAccount={async (id: string, req: UpdateAccountRequest) => {
          const res = await fetch(`/api/trading/accounts/${encodeURIComponent(id)}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(req),
          });
          if (!res.ok) throw new Error('Error actualizando la cuenta.');
          await fetchAccountsAndState(id);
          showToast('✅ Configuración de capital y comisiones actualizada.');
        }}
        onResetAccount={async (id: string) => {
          const res = await fetch(`/api/trading/accounts/${encodeURIComponent(id)}/reset`, {
            method: 'POST',
          });
          const data = (await res.json()) as {
            snapshots?: PaperAccountSnapshotPayload[];
            error?: string;
          };
          if (!res.ok) throw new Error(data.error || 'Error reseteando la cuenta.');
          if (data.snapshots && onPaperSnapshotsChanged) {
            onPaperSnapshotsChanged(data.snapshots);
          }
          await fetchAccountsAndState(id);
          showToast('🔄 Cuenta Paper y cartera vinculada reseteadas a cero.');
        }}
        onDeleteAccount={async (id: string) => {
          const res = await fetch(`/api/trading/accounts/${encodeURIComponent(id)}`, {
            method: 'DELETE',
          });
          if (!res.ok) throw new Error('Error eliminando cuenta.');
          await fetchAccountsAndState();
          showToast('Cuenta Paper eliminada.');
        }}
      />

      {/* Modal de confirmación de Reset a Cero (Paper Trading + Cartera vinculada) */}
      {confirmResetOpen && selectedAccount && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-md rounded-xl border border-amber-500/40 bg-[#0F1523] shadow-2xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-800 flex items-center gap-2 bg-amber-500/10">
              <RotateCcw className="w-4 h-4 text-amber-300" />
              <h3 className="text-sm font-bold text-amber-100">
                Resetear escenario Paper Trading a cero
              </h3>
            </div>
            <div className="p-4 space-y-2.5 text-xs text-slate-300">
              <p>
                Vas a dejar completamente limpio el escenario de{' '}
                <strong className="text-white">{selectedAccount.name}</strong>:
              </p>
              <ul className="list-disc pl-5 space-y-1 text-slate-400">
                <li>Se eliminarán todas las órdenes pendientes, condicionadas y ejecutadas.</li>
                <li>Se borrarán todas las posiciones abiertas e historial de ejecuciones.</li>
                <li>
                  El saldo volverá a{' '}
                  <strong className="text-emerald-300">
                    {selectedAccount.initialCapital.toLocaleString('es-ES')}{' '}
                    {selectedAccount.baseCurrency}
                  </strong>{' '}
                  y se reiniciará la curva de equity.
                </li>
                <li>
                  La cartera generada en <strong className="text-sky-300">Carteras de Inversión</strong>{' '}
                  también quedará vacía y lista para comenzar de cero.
                </li>
              </ul>
            </div>
            <div className="px-4 py-3 border-t border-slate-800 flex items-center justify-end gap-2 bg-[#0B101B]">
              <button
                type="button"
                disabled={resettingPaper}
                onClick={() => setConfirmResetOpen(false)}
                className="px-3 py-1.5 rounded-md border border-slate-700 text-xs font-mono text-slate-300 hover:bg-slate-800 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={resettingPaper}
                onClick={() => void handleConfirmResetPaper()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-amber-600 hover:bg-amber-500 disabled:opacity-50 text-xs font-bold text-white cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {resettingPaper ? 'Reseteando...' : 'Sí, resetear todo a cero'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
