import type {
  OrderSide,
  TradingOrder,
  TradingPosition,
} from '../../../../server/trading/types';
import type { OHLCVBar } from '../../../types/market';
import {
  computeVisiblePriceCenter,
  lockPriceRangeForTimeZoom,
  scaleCenteredPriceRange,
  type PriceAxisDragState,
  type PriceRange,
} from '../../../shared/utils/chartPriceScale';
import {
  calculateBollingerBands,
  calculateEMA,
  calculateMACD,
  calculateRSI,
  calculateSMA,
  calculateStochastic,
} from '../../../utils/technicalAnalysis';
import { computeVWAP } from '../../wyckoff-studio/engine/indicators';
import type { WyckoffCandle } from '../../wyckoff-studio/types';

export interface OperativaIndicatorsState {
  sma20: boolean;
  sma50: boolean;
  sma200: boolean;
  ema21: boolean;
  bollinger: boolean;
  vwap: boolean;
  volume: boolean;
  rsi: boolean;
  macd: boolean;
  stochastic: boolean;
}

export type DraftLineKey = 'entry' | 'sl' | 'tp1' | 'tp2' | 'child';

export interface OperativaDraftOrderOverlay {
  active: boolean;
  side: OrderSide;
  quantity: number;
  currencySymbol: string;
  entryPrice?: number;
  stopLossPrice?: number;
  takeProfitPrice?: number;
  takeProfit2Price?: number;
  childPrice?: number;
  childLabel?: string;
}

export interface OperativaLiveQuote {
  price: number;
  bid: number;
  ask: number;
  spread: number;
  spreadPct: number;
  bidAskSource: 'real' | 'estimated';
  changePct?: number;
  timestamp: string;
}

export interface OperativaChartCallbacks {
  onHoverCandle?: (info: {
    idx: number;
    candle: WyckoffCandle;
    rsi: number | null;
    macd: number | null;
    stochK: number | null;
    sma20: number | null;
    ema21: number | null;
  }) => void;
  onClickPrice?: (price: number) => void;
  onDragDraftLine?: (key: DraftLineKey, newPrice: number) => void;
  onDragActiveOrder?: (orderId: string, newPrice: number) => void;
}

interface DraggableHandle {
  kind: 'draft' | 'order';
  key: string; // DraftLineKey or orderId
  y: number;
}

interface SubPaneRect {
  id: 'volume' | 'rsi' | 'macd' | 'stochastic';
  top: number;
  height: number;
}

interface Layout {
  axisW: number;
  timeH: number;
  plotW: number;
  priceTop: number;
  priceH: number;
  subPanes: SubPaneRect[];
  startIdx: number;
  endIdx: number;
  minP: number;
  maxP: number;
}

export class OperativaCanvasChart {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  callbacks: OperativaChartCallbacks;

  candles: WyckoffCandle[] = [];
  decimals = 2;
  indicators: OperativaIndicatorsState = {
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

  draftOverlay: OperativaDraftOrderOverlay | null = null;
  activeOrders: TradingOrder[] = [];
  openPosition: TradingPosition | null = null;
  liveQuote: OperativaLiveQuote | null = null;
  clickToPlaceMode = false;

  // Computed indicator caches
  private sma20: Array<number | null> = [];
  private sma50: Array<number | null> = [];
  private sma200: Array<number | null> = [];
  private ema21: Array<number | null> = [];
  private bb: {
    upper: Array<number | null>;
    middle: Array<number | null>;
    lower: Array<number | null>;
  } = { upper: [], middle: [], lower: [] };
  private vwap: Array<number | null> = [];
  private rsi: Array<number | null> = [];
  private macd: {
    macd: Array<number | null>;
    signal: Array<number | null>;
    histogram: Array<number | null>;
  } = { macd: [], signal: [], histogram: [] };
  private stoch: { k: Array<number | null>; d: Array<number | null> } = { k: [], d: [] };

  viewStart = 0;
  viewCount = 110;
  rightPadBars = 14;

  width = 0;
  height = 0;
  layout: Layout = {
    axisW: 82,
    timeH: 24,
    plotW: 600,
    priceTop: 0,
    priceH: 360,
    subPanes: [],
    startIdx: 0,
    endIdx: 0,
    minP: 0,
    maxP: 100,
  };

  private mouse = { x: -1, y: -1, inside: false };
  private isPanning = false;
  private panOriginX = 0;
  private panStartView = 0;
  private mouseMovedDuringDown = false;

  private draggableHandles: DraggableHandle[] = [];
  private draggingHandle: DraggableHandle | null = null;
  private draggingPreviewPrice: number | null = null;
  private manualPriceRange: PriceRange | null = null;
  private priceScaleDrag: PriceAxisDragState | null = null;
  private lastAutoPriceRange: PriceRange = { min: 0, max: 100 };

  private resizeObserver: ResizeObserver | null = null;
  private boundHandlers: Array<() => void> = [];
  private renderRafId: number | null = null;
  private pendingFullRender = false;
  private lastHoverCandleIdx: number | null = null;
  private baseCanvas: HTMLCanvasElement | null = null;
  private baseCtx: CanvasRenderingContext2D | null = null;
  private baseDirty = true;

  constructor(canvas: HTMLCanvasElement, callbacks: OperativaChartCallbacks = {}) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this._bindEvents();
    this.resize();
  }

  destroy() {
    if (this.renderRafId !== null) {
      this._getWin().cancelAnimationFrame(this.renderRafId);
      this.renderRafId = null;
    }
    this.boundHandlers.forEach((off) => off());
    this.boundHandlers = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
  }

  private scheduleRender(crosshairOnly = false) {
    if (!crosshairOnly) {
      this.pendingFullRender = true;
    }
    if (this.renderRafId !== null) return;
    const win = this._getWin();
    this.renderRafId = win.requestAnimationFrame(() => {
      this.renderRafId = null;
      const doFull = this.pendingFullRender || this.baseDirty || !this.baseCanvas;
      this.pendingFullRender = false;
      if (doFull) {
        this.render();
      } else {
        this._presentCrosshairOnly();
      }
    });
  }

  private _ensureBaseCanvas(): CanvasRenderingContext2D | null {
    const doc = this.canvas.ownerDocument || document;
    if (!this.baseCanvas || this.baseCanvas.ownerDocument !== doc) {
      this.baseCanvas = doc.createElement('canvas');
      this.baseCtx = this.baseCanvas.getContext('2d');
      this.baseDirty = true;
    }
    if (
      this.baseCanvas.width !== this.canvas.width ||
      this.baseCanvas.height !== this.canvas.height
    ) {
      this.baseCanvas.width = this.canvas.width;
      this.baseCanvas.height = this.canvas.height;
      this.baseDirty = true;
    }
    return this.baseCtx;
  }

  private _presentCrosshairOnly() {
    if (!this.width || !this.height || !this.baseCanvas) return;
    const ctx = this.ctx;
    const dpr = this._getWin().devicePixelRatio || 1;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.baseCanvas, 0, 0);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    if (this.mouse.inside && this.candles.length) {
      this._drawCrosshair(ctx, this.layout);
    }
  }

  private _getWin(): Window {
    return this.canvas.ownerDocument?.defaultView || window;
  }

  attachCanvas(canvas: HTMLCanvasElement) {
    if (this.canvas === canvas) {
      this.resize();
      return;
    }
    this.destroy();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context not available');
    this.canvas = canvas;
    this.ctx = ctx;
    this.baseCanvas = null;
    this.baseCtx = null;
    this.baseDirty = true;
    this.isPanning = false;
    this.draggingHandle = null;
    this.draggingPreviewPrice = null;
    this.priceScaleDrag = null;
    this.mouse.inside = false;
    this._bindEvents();
    this.resize();
  }

  setData(candles: WyckoffCandle[], decimals = 2, resetView = true) {
    this.candles = candles || [];
    this.decimals = decimals;
    this.lastHoverCandleIdx = null;
    this._recomputeIndicators();
    if (resetView) {
      this.viewCount = Math.min(Math.max(55, this.candles.length + 8), 140);
      this.viewStart = Math.max(0, this.candles.length - this.viewCount + this.rightPadBars);
      this.manualPriceRange = null;
      this.priceScaleDrag = null;
    } else {
      const maxStart = Math.max(0, this.candles.length - this.viewCount + this.rightPadBars);
      if (this.viewStart + this.viewCount < this.candles.length + 2) {
        this.viewStart = maxStart;
      }
    }
    this.render();
  }

  setIndicators(next: OperativaIndicatorsState) {
    this.indicators = { ...next };
    this.render();
  }

  setTradingState(
    draftOverlay: OperativaDraftOrderOverlay | null,
    activeOrders: TradingOrder[],
    openPosition: TradingPosition | null,
    clickToPlaceMode: boolean
  ) {
    this.draftOverlay = draftOverlay;
    this.activeOrders = activeOrders;
    this.openPosition = openPosition;
    this.clickToPlaceMode = clickToPlaceMode;
    this.render();
  }

  updateLiveQuote(quote: OperativaLiveQuote | null) {
    this.liveQuote = quote;
    if (quote && Number.isFinite(quote.price) && quote.price > 0 && this.candles.length > 0) {
      const last = this.candles[this.candles.length - 1];
      const updated = {
        ...last,
        close: quote.price,
        high: Math.max(last.high, quote.price),
        low: Math.min(last.low, quote.price),
      };
      this.candles[this.candles.length - 1] = updated;
    }
    this.render();
  }

  resize() {
    const parent = this.canvas.parentElement;
    if (!parent) return;
    const dpr = this._getWin().devicePixelRatio || 1;
    const w = parent.clientWidth;
    const h = parent.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.canvas.width = Math.max(1, Math.floor(w * dpr));
    this.canvas.height = Math.max(1, Math.floor(h * dpr));
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    this.width = w;
    this.height = h;
    this.render();
  }

  private _recomputeIndicators() {
    const closes = this.candles.map((c) => c.close);
    const ohlcv: OHLCVBar[] = this.candles.map((c) => ({
      time: new Date(c.time * 1000).toISOString(),
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
    }));

    this.sma20 = calculateSMA(closes, 20);
    this.sma50 = calculateSMA(closes, 50);
    this.sma200 = calculateSMA(closes, 200);
    this.ema21 = calculateEMA(closes, 21);
    this.bb = calculateBollingerBands(closes, 20, 2);
    this.vwap = computeVWAP(this.candles, 'weekly');
    this.rsi = calculateRSI(closes, 14);
    this.macd = calculateMACD(closes, 12, 26, 9);
    this.stoch = calculateStochastic(ohlcv, 14, 3, 3);
  }

  private _computeLayout() {
    const axisW = 84;
    const timeH = 24;
    const plotW = Math.max(120, this.width - axisW);
    const availH = Math.max(200, this.height - timeH);

    const activeSubs: Array<SubPaneRect['id']> = [];
    if (this.indicators.volume) activeSubs.push('volume');
    if (this.indicators.rsi) activeSubs.push('rsi');
    if (this.indicators.macd) activeSubs.push('macd');
    if (this.indicators.stochastic) activeSubs.push('stochastic');

    // Mantener el gráfico de precio como protagonista (al menos 52% incluso con los 4 subpaneles)
    const subShare =
      activeSubs.length === 0
        ? 0
        : activeSubs.length === 1
        ? 0.17
        : activeSubs.length === 2
        ? 0.30
        : activeSubs.length === 3
        ? 0.40
        : 0.47;

    const priceH = Math.floor(availH * (1 - subShare));
    const totalSubH = availH - priceH;
    const eachSubH = activeSubs.length > 0 ? Math.floor(totalSubH / activeSubs.length) : 0;

    const subPanes: SubPaneRect[] = activeSubs.map((id, idx) => ({
      id,
      top: priceH + idx * eachSubH,
      height: idx === activeSubs.length - 1 ? availH - (priceH + idx * eachSubH) : eachSubH,
    }));

    const startIdx = Math.max(0, Math.floor(this.viewStart));
    const endIdx = Math.min(this.candles.length - 1, Math.ceil(this.viewStart + this.viewCount));

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
      if (this.indicators.bollinger) {
        const up = this.bb.upper[i];
        const lo = this.bb.lower[i];
        if (up !== null && up > maxP) maxP = up;
        if (lo !== null && lo < minP) minP = lo;
      }
    }

    // Incluir precios de borrador, órdenes activas y posición en el auto-escalado si están cerca
    const includePrice = (p?: number) => {
      if (p === undefined || !Number.isFinite(p) || p <= 0) return;
      if (!Number.isFinite(minP) || !Number.isFinite(maxP)) return;
      const span = Math.max(maxP - minP, maxP * 0.05);
      if (p >= minP - span * 0.8 && p <= maxP + span * 0.8) {
        if (p < minP) minP = p;
        if (p > maxP) maxP = p;
      }
    };

    if (this.draftOverlay?.active) {
      includePrice(this.draftOverlay.entryPrice);
      includePrice(this.draftOverlay.stopLossPrice);
      includePrice(this.draftOverlay.takeProfitPrice);
      includePrice(this.draftOverlay.takeProfit2Price);
      includePrice(this.draftOverlay.childPrice);
    }
    for (const o of this.activeOrders) {
      includePrice(o.limitPrice ?? o.stopPrice);
    }
    if (this.openPosition) {
      includePrice(this.openPosition.avgEntryPrice);
    }

    if (!Number.isFinite(minP) || !Number.isFinite(maxP) || maxP <= minP) {
      minP = 0;
      maxP = 100;
    }
    const pad = (maxP - minP) * 0.1;
    minP -= pad;
    maxP += pad;
    this.lastAutoPriceRange = { min: minP, max: maxP };

    if (this.manualPriceRange) {
      minP = this.manualPriceRange.min;
      maxP = this.manualPriceRange.max;
    }

    this.layout = {
      axisW,
      timeH,
      plotW,
      priceTop: 0,
      priceH,
      subPanes,
      startIdx,
      endIdx,
      minP,
      maxP,
    };
  }

  idxToX(idx: number) {
    return ((idx - this.viewStart + 0.5) / this.viewCount) * this.layout.plotW;
  }

  xToIdx(x: number) {
    return Math.round((x / this.layout.plotW) * this.viewCount + this.viewStart - 0.5);
  }

  priceToY(price: number) {
    const { priceTop, priceH, minP, maxP } = this.layout;
    return priceTop + (1 - (price - minP) / (maxP - minP)) * priceH;
  }

  yToPrice(y: number) {
    const { priceTop, priceH, minP, maxP } = this.layout;
    return maxP - ((y - priceTop) / priceH) * (maxP - minP);
  }

  private _fmt(p: number) {
    return Number.isFinite(p) ? p.toFixed(this.decimals) : '—';
  }

  private _fmtVol(v: number) {
    if (!Number.isFinite(v)) return '0';
    if (v >= 1e9) return `${(v / 1e9).toFixed(2)}B`;
    if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`;
    if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`;
    return v.toFixed(0);
  }

  private _fmtTime(ts: number) {
    const d = new Date(ts * 1000);
    const dd = String(d.getUTCDate()).padStart(2, '0');
    const mm = String(d.getUTCMonth() + 1).padStart(2, '0');
    const hh = String(d.getUTCHours()).padStart(2, '0');
    const mi = String(d.getUTCMinutes()).padStart(2, '0');
    if (hh === '00' && mi === '00') {
      return `${dd}/${mm}/${String(d.getUTCFullYear()).slice(-2)}`;
    }
    return `${dd}/${mm} ${hh}:${mi}`;
  }

  render() {
    if (!this.width || !this.height) return;
    this._computeLayout();
    this.draggableHandles = [];

    const dpr = this._getWin().devicePixelRatio || 1;
    const bCtx = this._ensureBaseCanvas();
    const targetCtx = bCtx || this.ctx;
    targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const L = this.layout;

    targetCtx.fillStyle = '#0B101B';
    targetCtx.fillRect(0, 0, this.width, this.height);

    if (!this.candles.length) {
      targetCtx.fillStyle = '#94a3b8';
      targetCtx.font = '13px DM Sans, sans-serif';
      targetCtx.textAlign = 'center';
      targetCtx.fillText('Cargando gráfico de mercado...', this.width / 2, this.height / 2);
      this.baseDirty = false;
      if (bCtx && this.baseCanvas) {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.drawImage(this.baseCanvas, 0, 0);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return;
    }

    this._drawGridAndAxes(targetCtx, L);
    if (this.indicators.bollinger) this._drawBollinger(targetCtx, L);
    this._drawCandles(targetCtx, L);

    // Overlays de medias / VWAP
    if (this.indicators.sma20) this._drawLineSeries(targetCtx, L, this.sma20, '#38bdf8', 1.4);
    if (this.indicators.sma50) this._drawLineSeries(targetCtx, L, this.sma50, '#f59e0b', 1.5);
    if (this.indicators.sma200) this._drawLineSeries(targetCtx, L, this.sma200, '#c084fc', 1.6);
    if (this.indicators.ema21) this._drawLineSeries(targetCtx, L, this.ema21, '#22d3ee', 1.3, [4, 3]);
    if (this.indicators.vwap) this._drawLineSeries(targetCtx, L, this.vwap, '#fb923c', 1.6);

    // Posición abierta, órdenes activas, precio live + Bid/Ask y borrador interactivo
    this._drawLiveQuoteBidAsk(targetCtx, L);
    this._drawOpenPosition(targetCtx, L);
    this._drawActiveOrders(targetCtx, L);
    this._drawDraftOrder(targetCtx, L);

    // Subpaneles técnicos
    for (const pane of L.subPanes) {
      if (pane.id === 'volume') this._drawVolumePane(targetCtx, L, pane);
      else if (pane.id === 'rsi') this._drawRsiPane(targetCtx, L, pane);
      else if (pane.id === 'macd') this._drawMacdPane(targetCtx, L, pane);
      else if (pane.id === 'stochastic') this._drawStochasticPane(targetCtx, L, pane);
    }

    // Separadores de paneles
    targetCtx.strokeStyle = '#1e293b';
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    for (const pane of L.subPanes) {
      targetCtx.moveTo(0, pane.top);
      targetCtx.lineTo(this.width, pane.top);
    }
    targetCtx.moveTo(L.plotW, 0);
    targetCtx.lineTo(L.plotW, this.height - L.timeH);
    targetCtx.moveTo(0, this.height - L.timeH);
    targetCtx.lineTo(this.width, this.height - L.timeH);
    targetCtx.stroke();

    this.baseDirty = false;
    if (bCtx && this.baseCanvas) {
      this._presentCrosshairOnly();
    } else if (this.mouse.inside) {
      this._drawCrosshair(this.ctx, L);
    }
  }

  private _drawGridAndAxes(ctx: CanvasRenderingContext2D, L: Layout) {
    ctx.fillStyle = '#0F1523';
    ctx.fillRect(L.plotW, 0, L.axisW, this.height);
    ctx.fillRect(0, this.height - L.timeH, this.width, L.timeH);

    const ticks = 7;
    ctx.font = '10.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';

    for (let i = 0; i <= ticks; i++) {
      const p = L.minP + ((L.maxP - L.minP) * i) / ticks;
      const y = this.priceToY(p);
      if (y < 10 || y > L.priceH - 10) continue;
      ctx.strokeStyle = 'rgba(51,65,85,0.28)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(this._fmt(p), L.plotW + 6, y);
    }

    const stepBars = Math.max(4, Math.floor(this.viewCount / 8));
    ctx.textAlign = 'center';
    for (let i = L.startIdx; i <= L.endIdx; i += stepBars) {
      const c = this.candles[i];
      if (!c) continue;
      const x = this.idxToX(i);
      if (x < 26 || x > L.plotW - 26) continue;
      ctx.strokeStyle = 'rgba(51,65,85,0.25)';
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height - L.timeH);
      ctx.stroke();

      ctx.fillStyle = '#94a3b8';
      ctx.fillText(this._fmtTime(c.time), x, this.height - L.timeH / 2);
    }

    const last = this.candles[this.candles.length - 1];
    const livePrice = this.liveQuote?.price ?? last?.close;
    if (last && livePrice !== undefined && Number.isFinite(livePrice)) {
      const yLast = this.priceToY(livePrice);
      if (yLast >= 0 && yLast <= L.priceH) {
        const isUp = livePrice >= last.open;
        ctx.fillStyle = isUp ? '#16a34a' : '#dc2626';
        ctx.fillRect(L.plotW + 1, yLast - 9, L.axisW - 2, 18);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 10.5px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(this._fmt(livePrice), L.plotW + 6, yLast);
      }
    }
  }

  private _drawLiveQuoteBidAsk(ctx: CanvasRenderingContext2D, L: Layout) {
    const last = this.candles[this.candles.length - 1];
    if (!last) return;
    const price = this.liveQuote?.price ?? last.close;
    if (!Number.isFinite(price) || price <= 0) return;

    const halfSpreadEst = Math.max(price * 0.0002, price >= 100 ? 0.01 : 0.001);
    const bid = this.liveQuote?.bid ?? Number((price - halfSpreadEst).toFixed(this.decimals));
    const ask = this.liveQuote?.ask ?? Number((price + halfSpreadEst).toFixed(this.decimals));
    const isUp = price >= last.open;
    const priceCol = isUp ? '#22c55e' : '#ef4444';

    const yPrice = this.priceToY(price);
    const yAsk = this.priceToY(ask);
    const yBid = this.priceToY(bid);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    // Línea horizontal del precio actual en tiempo real
    if (yPrice >= 0 && yPrice <= L.priceH) {
      ctx.strokeStyle = isUp ? 'rgba(34, 197, 94, 0.55)' : 'rgba(239, 68, 68, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, yPrice);
      ctx.lineTo(L.plotW, yPrice);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Líneas finas de ASK (verde) y BID (rojo) en el tramo derecho del gráfico
    const segStartX = Math.max(0, L.plotW - 150);
    if (yAsk >= 0 && yAsk <= L.priceH) {
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(segStartX, yAsk);
      ctx.lineTo(L.plotW, yAsk);
      ctx.stroke();
    }
    if (yBid >= 0 && yBid <= L.priceH) {
      ctx.strokeStyle = 'rgba(244, 63, 94, 0.78)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(segStartX, yBid);
      ctx.lineTo(L.plotW, yBid);
      ctx.stroke();
    }

    // Etiqueta compacta ASK / BID anclada justo al lado del precio actual
    const boxW = 148;
    const boxH = 38;
    const bx = Math.max(8, L.plotW - boxW - 6);
    const clampedY = Math.max(8, Math.min(L.priceH - boxH - 8, yPrice - boxH / 2));

    ctx.fillStyle = 'rgba(11, 16, 27, 0.92)';
    ctx.fillRect(bx, clampedY, boxW, boxH);
    ctx.strokeStyle = priceCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(bx, clampedY, boxW, boxH);

    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    ctx.textBaseline = 'middle';

    // Fila ASK (Compra)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#34d399';
    ctx.fillText('ASK', bx + 7, clampedY + 11);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ecfdf5';
    ctx.fillText(this._fmt(ask), bx + boxW - 7, clampedY + 11);

    // Separador sutil
    ctx.strokeStyle = 'rgba(51, 65, 85, 0.65)';
    ctx.beginPath();
    ctx.moveTo(bx + 5, clampedY + 19);
    ctx.lineTo(bx + boxW - 5, clampedY + 19);
    ctx.stroke();

    // Fila BID (Venta)
    ctx.textAlign = 'left';
    ctx.fillStyle = '#fb7185';
    ctx.fillText('BID', bx + 7, clampedY + 28);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#fff1f2';
    ctx.fillText(this._fmt(bid), bx + boxW - 7, clampedY + 28);

    ctx.restore();
  }

  private _drawBollinger(ctx: CanvasRenderingContext2D, L: Layout) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    const ptsUp: Array<{ x: number; y: number }> = [];
    const ptsLo: Array<{ x: number; y: number }> = [];
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const u = this.bb.upper[i];
      const l = this.bb.lower[i];
      if (u === null || l === null) continue;
      const x = this.idxToX(i);
      ptsUp.push({ x, y: this.priceToY(u) });
      ptsLo.push({ x, y: this.priceToY(l) });
    }
    if (ptsUp.length >= 2) {
      ctx.fillStyle = 'rgba(56, 189, 248, 0.07)';
      ctx.beginPath();
      ptsUp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      for (let i = ptsLo.length - 1; i >= 0; i--) {
        ctx.lineTo(ptsLo[i].x, ptsLo[i].y);
      }
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ptsUp.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
      ctx.beginPath();
      ptsLo.forEach((p, idx) => (idx === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
      ctx.stroke();
    }
    ctx.restore();
  }

  private _drawLineSeries(
    ctx: CanvasRenderingContext2D,
    L: Layout,
    values: Array<number | null>,
    color: string,
    width = 1.4,
    dash: number[] = []
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    if (dash.length) ctx.setLineDash(dash);
    ctx.beginPath();
    let started = false;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const v = values[i];
      if (v === null || v === undefined || !Number.isFinite(v)) continue;
      const x = this.idxToX(i);
      const y = this.priceToY(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }

  private _drawCandles(ctx: CanvasRenderingContext2D, L: Layout) {
    const barSpacing = L.plotW / this.viewCount;
    const bodyW = Math.max(2, Math.min(16, barSpacing * 0.68));
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      const x = this.idxToX(i);
      const yO = this.priceToY(c.open);
      const yC = this.priceToY(c.close);
      const yH = this.priceToY(c.high);
      const yL = this.priceToY(c.low);
      const isBull = c.close >= c.open;
      const col = isBull ? '#22c55e' : '#ef4444';

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, yH);
      ctx.lineTo(x, yL);
      ctx.stroke();

      const top = Math.min(yO, yC);
      const h = Math.max(1.5, Math.abs(yC - yO));
      ctx.fillStyle = col;
      ctx.fillRect(x - bodyW / 2, top, bodyW, h);
    }
    ctx.restore();
  }

  private _drawOpenPosition(ctx: CanvasRenderingContext2D, L: Layout) {
    const pos = this.openPosition;
    if (!pos || pos.status !== 'OPEN') return;
    const y = this.priceToY(pos.avgEntryPrice);
    if (y < 0 || y > L.priceH) return;

    const lastPx = this.candles[this.candles.length - 1]?.close ?? pos.lastPrice;
    const diff = pos.side === 'LONG' ? lastPx - pos.avgEntryPrice : pos.avgEntryPrice - lastPx;
    const pnl = diff * pos.quantity;
    const isPos = pnl >= 0;
    const col = pos.side === 'LONG' ? '#3b82f6' : '#f43f5e';

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    ctx.strokeStyle = col;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(L.plotW, y);
    ctx.stroke();

    const label = `${pos.side} ${pos.quantity} @ ${this._fmt(pos.avgEntryPrice)}  |  ${
      isPos ? '+' : ''
    }${pnl.toFixed(2)} ${pos.currency}`;
    ctx.font = 'bold 10.5px JetBrains Mono, monospace';
    const tw = ctx.measureText(label).width + 16;
    ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
    ctx.fillRect(10, y - 10, tw, 20);
    ctx.strokeStyle = col;
    ctx.lineWidth = 1.2;
    ctx.strokeRect(10, y - 10, tw, 20);
    ctx.fillStyle = isPos ? '#4ade80' : '#fb7185';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(label, 18, y);

    ctx.restore();
  }

  private _drawActiveOrders(ctx: CanvasRenderingContext2D, L: Layout) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    for (const order of this.activeOrders) {
      if (order.status !== 'WORKING' && order.status !== 'PENDING_TRIGGER') continue;
      let price = order.limitPrice ?? order.stopPrice;
      if (
        this.draggingHandle &&
        this.draggingHandle.kind === 'order' &&
        this.draggingHandle.key === order.id &&
        this.draggingPreviewPrice !== null
      ) {
        price = this.draggingPreviewPrice;
      }
      if (!price || !Number.isFinite(price)) continue;

      const y = this.priceToY(price);
      if (y < -4 || y > L.priceH + 4) continue;

      const isPending = order.status === 'PENDING_TRIGGER';
      const col =
        order.role === 'STOP_LOSS'
          ? '#ef4444'
          : order.role === 'TAKE_PROFIT_1' || order.role === 'TAKE_PROFIT_2'
          ? '#10b981'
          : order.role === 'OTO_CHILD'
          ? '#c084fc'
          : order.side === 'BUY'
          ? '#38bdf8'
          : '#fb7185';

      ctx.strokeStyle = col;
      ctx.lineWidth = 1.4;
      ctx.setLineDash(isPending ? [3, 4] : [6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      const roleTag =
        order.role === 'STOP_LOSS'
          ? 'SL'
          : order.role === 'TAKE_PROFIT_1'
          ? 'TP1'
          : order.role === 'TAKE_PROFIT_2'
          ? 'TP2'
          : order.role === 'OTO_CHILD'
          ? 'OTO'
          : order.type;
      const prefix = isPending ? '⏳ ' : '↕ ';
      const text = `${prefix}${roleTag} ${order.side} ${order.quantity} @ ${this._fmt(price)}`;
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      const tw = ctx.measureText(text).width + 14;
      const bx = Math.max(10, L.plotW - tw - 12);

      ctx.fillStyle = 'rgba(11, 16, 27, 0.93)';
      ctx.fillRect(bx, y - 9, tw, 18);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.strokeRect(bx, y - 9, tw, 18);
      ctx.fillStyle = col;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 7, y);

      this.draggableHandles.push({ kind: 'order', key: order.id, y });
    }
    ctx.restore();
  }

  private _drawDraftOrder(ctx: CanvasRenderingContext2D, L: Layout) {
    const d = this.draftOverlay;
    if (!d || !d.active) return;

    const resolvePrice = (key: DraftLineKey, val?: number) => {
      if (
        this.draggingHandle &&
        this.draggingHandle.kind === 'draft' &&
        this.draggingHandle.key === key &&
        this.draggingPreviewPrice !== null
      ) {
        return this.draggingPreviewPrice;
      }
      return val;
    };

    const entry = resolvePrice('entry', d.entryPrice);
    const sl = resolvePrice('sl', d.stopLossPrice);
    const tp1 = resolvePrice('tp1', d.takeProfitPrice);
    const tp2 = resolvePrice('tp2', d.takeProfit2Price);
    const child = resolvePrice('child', d.childPrice);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    const xShadeStart = Math.max(20, L.plotW * 0.45);
    const xShadeEnd = L.plotW - 6;

    // Zonas sombreadas de riesgo y recompensa
    if (entry && sl) {
      const yE = this.priceToY(entry);
      const yS = this.priceToY(sl);
      ctx.fillStyle = 'rgba(239, 68, 68, 0.13)';
      ctx.fillRect(xShadeStart, Math.min(yE, yS), xShadeEnd - xShadeStart, Math.abs(yS - yE));
    }
    const topReward = tp2 || tp1;
    if (entry && topReward) {
      const yE = this.priceToY(entry);
      const yT = this.priceToY(topReward);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.13)';
      ctx.fillRect(xShadeStart, Math.min(yE, yT), xShadeEnd - xShadeStart, Math.abs(yT - yE));
    }

    const riskPerUnit = entry && sl ? Math.abs(entry - sl) : 0;

    const drawDraftLine = (
      key: DraftLineKey,
      price: number | undefined,
      label: string,
      color: string,
      extra?: string
    ) => {
      if (!price || !Number.isFinite(price)) return;
      const y = this.priceToY(price);
      if (y < -4 || y > L.priceH + 4) return;

      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.setLineDash([7, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);

      const fullText = `↕ ${label}: ${this._fmt(price)}${extra ? `  (${extra})` : ''}`;
      ctx.font = 'bold 10.5px JetBrains Mono, monospace';
      const tw = ctx.measureText(fullText).width + 16;
      const bx = 12;

      ctx.fillStyle = 'rgba(15, 23, 42, 0.95)';
      ctx.fillRect(bx, y - 10, tw, 20);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.strokeRect(bx, y - 10, tw, 20);
      ctx.fillStyle = color;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(fullText, bx + 8, y);

      this.draggableHandles.push({ kind: 'draft', key, y });
    };

    drawDraftLine(
      'entry',
      entry,
      `BORRADOR ${d.side === 'BUY' ? 'COMPRA' : 'VENTA'}`,
      '#38bdf8'
    );

    if (sl && entry) {
      const riskAmt = Math.abs(entry - sl) * d.quantity;
      const riskPct = ((sl - entry) / entry) * 100;
      drawDraftLine(
        'sl',
        sl,
        'STOP LOSS',
        '#f43f5e',
        `${riskPct >= 0 ? '+' : ''}${riskPct.toFixed(2)}% · −${riskAmt.toFixed(2)} ${d.currencySymbol}`
      );
    } else if (sl) {
      drawDraftLine('sl', sl, 'STOP LOSS', '#f43f5e');
    }

    if (tp1 && entry) {
      const rewAmt = Math.abs(tp1 - entry) * d.quantity;
      const rr = riskPerUnit > 0 ? Math.abs(tp1 - entry) / riskPerUnit : 0;
      drawDraftLine(
        'tp1',
        tp1,
        tp2 ? 'TP1' : 'TAKE PROFIT',
        '#10b981',
        `+${rewAmt.toFixed(2)} ${d.currencySymbol}${rr > 0 ? ` · R:R 1:${rr.toFixed(1)}` : ''}`
      );
    } else if (tp1) {
      drawDraftLine('tp1', tp1, tp2 ? 'TP1' : 'TAKE PROFIT', '#10b981');
    }

    if (tp2 && entry) {
      const rewAmt = Math.abs(tp2 - entry) * d.quantity;
      const rr = riskPerUnit > 0 ? Math.abs(tp2 - entry) / riskPerUnit : 0;
      drawDraftLine(
        'tp2',
        tp2,
        'TP2 FINAL',
        '#34d399',
        `+${rewAmt.toFixed(2)} ${d.currencySymbol}${rr > 0 ? ` · R:R 1:${rr.toFixed(1)}` : ''}`
      );
    }

    if (child) {
      drawDraftLine('child', child, d.childLabel || 'CONDICIONADA', '#c084fc');
    }

    ctx.restore();
  }

  private _drawVolumePane(ctx: CanvasRenderingContext2D, L: Layout, pane: SubPaneRect) {
    let maxV = 1;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      if (this.candles[i] && this.candles[i].volume > maxV) maxV = this.candles[i].volume;
    }
    const barSpacing = L.plotW / this.viewCount;
    const barW = Math.max(1.5, Math.min(14, barSpacing * 0.65));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, pane.top, L.plotW, pane.height);
    ctx.clip();

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      const x = this.idxToX(i);
      const h = (c.volume / maxV) * (pane.height - 16);
      ctx.fillStyle = c.close >= c.open ? 'rgba(34,197,94,0.45)' : 'rgba(239,68,68,0.45)';
      ctx.fillRect(x - barW / 2, pane.top + pane.height - h, barW, h);
    }

    ctx.fillStyle = '#94a3b8';
    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('VOLUMEN', 8, pane.top + 11);
    ctx.restore();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(this._fmtVol(maxV), L.plotW + 6, pane.top + 13);
  }

  private _drawRsiPane(ctx: CanvasRenderingContext2D, L: Layout, pane: SubPaneRect) {
    const valToY = (v: number) => pane.top + 14 + ((100 - v) / 100) * (pane.height - 20);
    const y70 = valToY(70);
    const y30 = valToY(30);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, pane.top, L.plotW, pane.height);
    ctx.clip();

    ctx.fillStyle = 'rgba(139, 92, 246, 0.08)';
    ctx.fillRect(0, y70, L.plotW, y30 - y70);

    ctx.strokeStyle = 'rgba(148, 163, 184, 0.32)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y70);
    ctx.lineTo(L.plotW, y70);
    ctx.moveTo(0, y30);
    ctx.lineTo(L.plotW, y30);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.strokeStyle = '#a78bfa';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    let started = false;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const v = this.rsi[i];
      if (v === null || v === undefined) continue;
      const x = this.idxToX(i);
      const y = valToY(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    const lastRsi = this.rsi[this.candles.length - 1];
    ctx.fillStyle = '#c4b5fd';
    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `RSI (14): ${lastRsi !== null && lastRsi !== undefined ? lastRsi.toFixed(1) : '—'}`,
      8,
      pane.top + 11
    );
    ctx.restore();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('70', L.plotW + 6, y70);
    ctx.fillText('30', L.plotW + 6, y30);
  }

  private _drawMacdPane(ctx: CanvasRenderingContext2D, L: Layout, pane: SubPaneRect) {
    let maxAbs = 0.0001;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const m = this.macd.macd[i];
      const s = this.macd.signal[i];
      const h = this.macd.histogram[i];
      if (m !== null && Math.abs(m) > maxAbs) maxAbs = Math.abs(m);
      if (s !== null && Math.abs(s) > maxAbs) maxAbs = Math.abs(s);
      if (h !== null && Math.abs(h) > maxAbs) maxAbs = Math.abs(h);
    }
    const midY = pane.top + pane.height / 2 + 4;
    const scale = (pane.height - 22) / (2 * maxAbs);
    const valToY = (v: number) => midY - v * scale;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, pane.top, L.plotW, pane.height);
    ctx.clip();

    ctx.strokeStyle = 'rgba(148,163,184,0.28)';
    ctx.beginPath();
    ctx.moveTo(0, midY);
    ctx.lineTo(L.plotW, midY);
    ctx.stroke();

    const barSpacing = L.plotW / this.viewCount;
    const barW = Math.max(1.5, Math.min(10, barSpacing * 0.55));
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const h = this.macd.histogram[i];
      if (h === null || h === undefined) continue;
      const x = this.idxToX(i);
      const y = valToY(h);
      ctx.fillStyle = h >= 0 ? 'rgba(34,197,94,0.5)' : 'rgba(239,68,68,0.5)';
      ctx.fillRect(x - barW / 2, Math.min(midY, y), barW, Math.abs(y - midY));
    }

    const drawCurve = (arr: Array<number | null>, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      let started = false;
      for (let i = L.startIdx; i <= L.endIdx; i++) {
        const v = arr[i];
        if (v === null || v === undefined) continue;
        const x = this.idxToX(i);
        const y = valToY(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    };
    drawCurve(this.macd.macd, '#38bdf8');
    drawCurve(this.macd.signal, '#f59e0b');

    ctx.fillStyle = '#7dd3fc';
    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('MACD (12, 26, 9)', 8, pane.top + 11);
    ctx.restore();
  }

  private _drawStochasticPane(ctx: CanvasRenderingContext2D, L: Layout, pane: SubPaneRect) {
    const valToY = (v: number) => pane.top + 14 + ((100 - v) / 100) * (pane.height - 20);
    const y80 = valToY(80);
    const y20 = valToY(20);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, pane.top, L.plotW, pane.height);
    ctx.clip();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.06)';
    ctx.fillRect(0, y80, L.plotW, y20 - y80);

    ctx.strokeStyle = 'rgba(148,163,184,0.32)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(0, y80);
    ctx.lineTo(L.plotW, y80);
    ctx.moveTo(0, y20);
    ctx.lineTo(L.plotW, y20);
    ctx.stroke();
    ctx.setLineDash([]);

    const drawCurve = (arr: Array<number | null>, color: string) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      let started = false;
      for (let i = L.startIdx; i <= L.endIdx; i++) {
        const v = arr[i];
        if (v === null || v === undefined) continue;
        const x = this.idxToX(i);
        const y = valToY(v);
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
    };
    drawCurve(this.stoch.k, '#22d3ee');
    drawCurve(this.stoch.d, '#fb923c');

    const lastK = this.stoch.k[this.candles.length - 1];
    const lastD = this.stoch.d[this.candles.length - 1];
    ctx.fillStyle = '#67e8f9';
    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(
      `ESTOCÁSTICO (14,3,3)  %K:${lastK?.toFixed(1) ?? '—'}  %D:${lastD?.toFixed(1) ?? '—'}`,
      8,
      pane.top + 11
    );
    ctx.restore();

    ctx.fillStyle = '#94a3b8';
    ctx.font = '9px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText('80', L.plotW + 6, y80);
    ctx.fillText('20', L.plotW + 6, y20);
  }

  private _drawCrosshair(ctx: CanvasRenderingContext2D, L: Layout) {
    const { x, y } = this.mouse;
    if (x < 0 || x > L.plotW || y < 0 || y > this.height - L.timeH) return;

    ctx.save();
    ctx.strokeStyle = 'rgba(148,163,184,0.48)';
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, this.height - L.timeH);
    ctx.moveTo(0, y);
    ctx.lineTo(L.plotW, y);
    ctx.stroke();
    ctx.setLineDash([]);

    if (y <= L.priceH) {
      const p = this.yToPrice(y);
      ctx.fillStyle = this.clickToPlaceMode ? '#0284c7' : '#2563eb';
      ctx.fillRect(L.plotW + 1, y - 9, L.axisW - 2, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10.5px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(this._fmt(p), L.plotW + 6, y);
    }

    const idx = Math.max(0, Math.min(this.candles.length - 1, this.xToIdx(x)));
    const c = this.candles[idx];
    if (c) {
      const tLabel = this._fmtTime(c.time);
      const badgeW = 92;
      const bx = Math.max(2, Math.min(L.plotW - badgeW - 2, x - badgeW / 2));
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(bx, this.height - L.timeH + 2, badgeW, L.timeH - 4);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tLabel, bx + badgeW / 2, this.height - L.timeH / 2);

      if (idx !== this.lastHoverCandleIdx) {
        this.lastHoverCandleIdx = idx;
        this.callbacks.onHoverCandle?.({
          idx,
          candle: c,
          rsi: this.rsi[idx] ?? null,
          macd: this.macd.macd[idx] ?? null,
          stochK: this.stoch.k[idx] ?? null,
          sma20: this.sma20[idx] ?? null,
          ema21: this.ema21[idx] ?? null,
        });
      }
    }
    ctx.restore();
  }

  private _getVisibleCandlePriceCenter(): number {
    const startIdx = Math.max(0, Math.floor(this.viewStart));
    const endIdx = Math.min(this.candles.length - 1, Math.ceil(this.viewStart + this.viewCount));
    let vMin = Infinity;
    let vMax = -Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      if (c.low < vMin) vMin = c.low;
      if (c.high > vMax) vMax = c.high;
    }
    const center = computeVisiblePriceCenter(vMin, vMax);
    if (center !== null) return center;
    return (this.lastAutoPriceRange.min + this.lastAutoPriceRange.max) / 2;
  }

  private _isOnPriceAxis(x: number, y: number): boolean {
    return x > this.layout.plotW && y >= this.layout.priceTop && y <= this.layout.priceH;
  }

  private _findHandleNearY(y: number): DraggableHandle | null {
    let best: DraggableHandle | null = null;
    let bestDist = 9;
    for (let i = this.draggableHandles.length - 1; i >= 0; i--) {
      const h = this.draggableHandles[i];
      const dist = Math.abs(h.y - y);
      if (dist <= bestDist) {
        bestDist = dist;
        best = h;
      }
    }
    return best;
  }

  private _bindEvents() {
    const el = this.canvas;
    const win = this._getWin();
    const onResize = () => this.resize();
    win.addEventListener('resize', onResize);
    this.boundHandlers.push(() => win.removeEventListener('resize', onResize));

    const ResizeObs =
      (win as Window & typeof globalThis).ResizeObserver ||
      (typeof ResizeObserver !== 'undefined' ? ResizeObserver : null);
    if (ResizeObs && el.parentElement) {
      const ro = new ResizeObs(() => this.resize());
      ro.observe(el.parentElement);
      this.resizeObserver = ro;
    }

    const onMouseMove = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      this.mouse.x = e.clientX - rect.left;
      this.mouse.y = e.clientY - rect.top;
      this.mouse.inside = true;

      if (this.priceScaleDrag) {
        // Handled cleanly once per animation frame in onWinMouseMove
        return;
      }

      if (this.draggingHandle) {
        this.mouseMovedDuringDown = true;
        const clampedY = Math.max(6, Math.min(this.layout.priceH - 6, this.mouse.y));
        const px = Number(this.yToPrice(clampedY).toFixed(this.decimals));
        this.draggingPreviewPrice = px;
        if (this.draggingHandle.kind === 'draft') {
          this.callbacks.onDragDraftLine?.(this.draggingHandle.key as DraftLineKey, px);
        }
        this.scheduleRender();
        return;
      }

      if (this.isPanning) {
        if (Math.abs(this.mouse.x - this.panOriginX) > 4) {
          this.mouseMovedDuringDown = true;
        }
        const dx = this.mouse.x - this.panOriginX;
        const barsDelta = (dx / this.layout.plotW) * this.viewCount;
        const maxStart = Math.max(0, this.candles.length - 10);
        this.viewStart = Math.max(-10, Math.min(maxStart, this.panStartView - barsDelta));
        this.scheduleRender();
        return;
      }

      // Actualizar cursor visual si estamos sobre la escala de precios o una línea arrastrable
      if (this._isOnPriceAxis(this.mouse.x, this.mouse.y)) {
        el.style.cursor = 'ns-resize';
      } else if (this.mouse.y <= this.layout.priceH && this.mouse.x <= this.layout.plotW) {
        const handle = this._findHandleNearY(this.mouse.y);
        el.style.cursor = handle
          ? 'ns-resize'
          : this.clickToPlaceMode
          ? 'cell'
          : 'crosshair';
      } else {
        el.style.cursor = 'crosshair';
      }

      this.scheduleRender(true);
    };
    el.addEventListener('mousemove', onMouseMove);
    this.boundHandlers.push(() => el.removeEventListener('mousemove', onMouseMove));

    const onWinMouseMove = (e: MouseEvent) => {
      if (!this.priceScaleDrag) return;
      this.manualPriceRange = scaleCenteredPriceRange(this.priceScaleDrag, e.clientY);
      this.scheduleRender();
    };
    win.addEventListener('mousemove', onWinMouseMove);
    this.boundHandlers.push(() => win.removeEventListener('mousemove', onWinMouseMove));

    const onMouseLeave = () => {
      this.mouse.inside = false;
      this.isPanning = false;
      this.lastHoverCandleIdx = null;
      this.scheduleRender(true);
    };
    el.addEventListener('mouseleave', onMouseLeave);
    this.boundHandlers.push(() => el.removeEventListener('mouseleave', onMouseLeave));

    const onMouseDown = (e: MouseEvent) => {
      if (e.button !== 0 || !this.candles.length) return;
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;

      if (this._isOnPriceAxis(x, y)) {
        e.preventDefault();
        this.priceScaleDrag = {
          startY: e.clientY,
          startSpan: Math.max(1e-6, this.layout.maxP - this.layout.minP),
          centerPrice: this._getVisibleCandlePriceCenter(),
          baseAutoSpan: Math.max(
            1e-6,
            this.lastAutoPriceRange.max - this.lastAutoPriceRange.min
          ),
        };
        this.manualPriceRange = scaleCenteredPriceRange(this.priceScaleDrag, e.clientY);
        el.style.cursor = 'ns-resize';
        this.render();
        return;
      }

      if (x > this.layout.plotW || y > this.layout.priceH) return;

      this.mouseMovedDuringDown = false;
      const handle = this._findHandleNearY(y);
      if (handle) {
        this.draggingHandle = handle;
        this.draggingPreviewPrice = Number(this.yToPrice(y).toFixed(this.decimals));
        return;
      }

      this.isPanning = true;
      this.panOriginX = x;
      this.panStartView = this.viewStart;
    };
    el.addEventListener('mousedown', onMouseDown);
    this.boundHandlers.push(() => el.removeEventListener('mousedown', onMouseDown));

    const onMouseUp = (e: MouseEvent) => {
      if (this.priceScaleDrag) {
        this.priceScaleDrag = null;
        this.render();
        return;
      }

      if (this.draggingHandle) {
        const finished = this.draggingHandle;
        const finalPx = this.draggingPreviewPrice;
        this.draggingHandle = null;
        this.draggingPreviewPrice = null;
        if (finished.kind === 'order' && finalPx !== null && Number.isFinite(finalPx)) {
          this.callbacks.onDragActiveOrder?.(finished.key, finalPx);
        }
        this.render();
        return;
      }

      if (this.isPanning) {
        this.isPanning = false;
        if (!this.mouseMovedDuringDown && this.clickToPlaceMode) {
          const rect = el.getBoundingClientRect();
          const x = e.clientX - rect.left;
          const y = e.clientY - rect.top;
          if (x >= 0 && x <= this.layout.plotW && y >= 0 && y <= this.layout.priceH) {
            const clickedPrice = Number(this.yToPrice(y).toFixed(this.decimals));
            this.callbacks.onClickPrice?.(clickedPrice);
          }
        }
      }
    };
    win.addEventListener('mouseup', onMouseUp);
    this.boundHandlers.push(() => win.removeEventListener('mouseup', onMouseUp));

    const onDblClick = (e: MouseEvent) => {
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (this._isOnPriceAxis(x, y)) {
        this.manualPriceRange = null;
        this.render();
      }
    };
    el.addEventListener('dblclick', onDblClick);
    this.boundHandlers.push(() => el.removeEventListener('dblclick', onDblClick));

    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Zoom en eje de tiempo: mantener el eje de precio fijo sin recentrarlo
      this.manualPriceRange = lockPriceRangeForTimeZoom(this.manualPriceRange, {
        min: this.layout.minP,
        max: this.layout.maxP,
      });
      const rect = el.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const frac = Math.max(0, Math.min(1, x / this.layout.plotW));
      const anchorIdx = this.viewStart + frac * this.viewCount;
      const factor = e.deltaY > 0 ? 1.14 : 0.88;
      this.viewCount = Math.max(
        24,
        Math.min(Math.max(240, this.candles.length + 25), this.viewCount * factor)
      );
      this.viewStart = anchorIdx - frac * this.viewCount;
      this.scheduleRender();
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    this.boundHandlers.push(() => el.removeEventListener('wheel', onWheel));
  }
}
