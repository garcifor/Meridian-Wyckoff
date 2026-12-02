import type { SharedLiveQuote } from '../../../shared/contracts/liveQuote';
import {
  computeVisiblePriceCenter,
  lockPriceRangeForTimeZoom,
  scaleCenteredPriceRange,
  type PriceAxisDragState,
  type PriceRange,
} from '../../../shared/utils/chartPriceScale';
import type {
  CandleSignal,
  CandleSignalsAnalysis,
  PnFTargetOverlay,
  SotEvent,
  TradeOverlayState,
  VwapMode,
  WeisWaveBar,
  WeisWaveResult,
  WyckoffCandle,
  WyckoffDrawing,
  WyckoffDrawingTool,
  WyckoffOverlaysState,
} from '../types';
import {
  analyzeCandleSignals,
  computeVolumeProfile,
  computeVWAP,
  computeWeisWave,
  detectSOT,
} from '../engine/indicators';

export interface WyckoffChartHoverHit {
  id: string;
  kind: string;
  rawTag?: string;
  clientX: number;
  clientY: number;
}

interface HitRegion {
  id: string;
  kind: string;
  rawTag?: string;
  priority: number;
  shape: 'rect' | 'line';
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  tolerance?: number;
}

export interface WyckoffChartCallbacks {
  onHoverCandle?: (
    idx: number,
    candle: WyckoffCandle,
    signal: CandleSignal | undefined,
    weisBar: WeisWaveBar | undefined
  ) => void;
  onHoverElement?: (hit: WyckoffChartHoverHit | null) => void;
  onDrawingsChanged?: (drawings: WyckoffDrawing[]) => void;
  onIndicatorsUpdated?: () => void;
  onReplayCut?: (idx: number) => void;
}

interface ChartLayout {
  axisW: number;
  timeH: number;
  plotW: number;
  priceTop: number;
  priceH: number;
  volTop: number;
  volH: number;
  weisTop: number;
  weisH: number;
  startIdx: number;
  endIdx: number;
  minP: number;
  maxP: number;
}

export class WyckoffCanvasChart {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  callbacks: WyckoffChartCallbacks;

  candles: WyckoffCandle[] = [];
  decimals = 2;
  theme: 'dark' | 'light' = 'dark';
  overlays: WyckoffOverlaysState = {
    volumeProfile: true,
    weisWave: true,
    vwap: false,
    vsaSignals: true,
    bogomazov: false,
    sot: false,
    cleanLevelsOnly: false,
  };
  weisSensitivity = 1.6;
  vwapMode: VwapMode = 'weekly';

  viewStart = 0;
  viewCount = 110;
  rightPadBars = 12;

  analysis: CandleSignalsAnalysis = { signals: [], atr: [], vma: [] };
  weis: WeisWaveResult = { bars: [], waves: [] };
  sotEvents: SotEvent[] = [];
  vwapData: Array<number | null> = [];

  drawings: WyckoffDrawing[] = [];
  pnfTargets: PnFTargetOverlay[] = [];
  tradeOverlay: TradeOverlayState | null = null;
  liveQuote: SharedLiveQuote | null = null;

  activeTool: WyckoffDrawingTool = 'cursor';
  activeEventTag = 'Spring #2';
  activePhaseTag = 'Fase A';
  replayCutMode = false;

  mouse = { x: -1, y: -1, inside: false };
  isPanning = false;
  panOriginX = 0;
  panStartView = 0;
  draft: WyckoffDrawing | null = null;

  width = 0;
  height = 0;
  layout: ChartLayout = {
    axisW: 78,
    timeH: 24,
    plotW: 600,
    priceTop: 0,
    priceH: 300,
    volTop: 300,
    volH: 80,
    weisTop: 380,
    weisH: 90,
    startIdx: 0,
    endIdx: 0,
    minP: 0,
    maxP: 100,
  };

  private resizeObserver: ResizeObserver | null = null;
  private boundHandlers: Array<() => void> = [];
  private hitRegions: HitRegion[] = [];
  private lastHoverHitId: string | null = null;
  private manualPriceRange: PriceRange | null = null;
  private priceScaleDrag: PriceAxisDragState | null = null;
  private lastAutoPriceRange: PriceRange = { min: 0, max: 100 };
  private renderRafId: number | null = null;
  private pendingFullRender = false;
  private lastHoverCandleIdx: number | null = null;
  private baseCanvas: HTMLCanvasElement | null = null;
  private baseCtx: CanvasRenderingContext2D | null = null;
  private baseDirty = true;
  private cachedVolumeProfile: {
    key: string;
    vp: ReturnType<typeof computeVolumeProfile>;
  } | null = null;

  constructor(canvas: HTMLCanvasElement, callbacks: WyckoffChartCallbacks = {}) {
    this.canvas = canvas;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context not available');
    this.ctx = context;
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
      this._drawCrosshair(ctx, this._themeColors(), this.layout);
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
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Canvas 2D context not available');
    this.canvas = canvas;
    this.ctx = context;
    this.baseCanvas = null;
    this.baseCtx = null;
    this.baseDirty = true;
    this.isPanning = false;
    this.draft = null;
    this.priceScaleDrag = null;
    this.mouse.inside = false;
    this._bindEvents();
    this.resize();
  }

  setTheme(theme: 'dark' | 'light') {
    this.theme = theme;
    this.render();
  }

  setData(candles: WyckoffCandle[], decimals = 2, resetView = true) {
    this.candles = candles || [];
    this.decimals = decimals;
    this.lastHoverCandleIdx = null;
    this.cachedVolumeProfile = null;
    this.recomputeIndicators();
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

  updateLiveQuote(quote: SharedLiveQuote | null) {
    this.liveQuote = quote;
    if (quote && Number.isFinite(quote.price) && quote.price > 0 && this.candles.length > 0) {
      const last = this.candles[this.candles.length - 1];
      const nextHigh = Math.max(last.high, quote.price);
      const nextLow = Math.min(last.low, quote.price);
      if (last.close !== quote.price || last.high !== nextHigh || last.low !== nextLow) {
        this.candles[this.candles.length - 1] = {
          ...last,
          close: quote.price,
          high: nextHigh,
          low: nextLow,
        };
      }
    }
    this.render();
  }

  recomputeIndicators() {
    this.analysis = analyzeCandleSignals(this.candles);
    this.weis = computeWeisWave(this.candles, this.weisSensitivity);
    this.sotEvents = detectSOT(this.weis.waves);
    this.vwapData = computeVWAP(this.candles, this.vwapMode);
  }

  setOverlays(next: WyckoffOverlaysState) {
    this.overlays = { ...next };
    this.render();
  }

  setWeisSensitivity(val: number) {
    this.weisSensitivity = val;
    this.weis = computeWeisWave(this.candles, this.weisSensitivity);
    this.sotEvents = detectSOT(this.weis.waves);
    this.render();
    this.callbacks.onIndicatorsUpdated?.();
  }

  setVwapMode(mode: VwapMode) {
    this.vwapMode = mode;
    this.vwapData = computeVWAP(this.candles, this.vwapMode);
    this.render();
  }

  setDrawings(drawings: WyckoffDrawing[], notify = true) {
    this.drawings = drawings ? drawings.map((d) => ({ ...d })) : [];
    this.render();
    if (notify) this.callbacks.onDrawingsChanged?.(this.drawings);
  }

  addDrawing(d: WyckoffDrawing) {
    const withId = { ...d, id: d.id || `${Date.now()}_${Math.random().toString(36).slice(2, 6)}` };
    this.drawings = [...this.drawings, withId];
    this.render();
    this.callbacks.onDrawingsChanged?.(this.drawings);
  }

  undoDrawing() {
    if (!this.drawings.length) return;
    this.drawings = this.drawings.slice(0, -1);
    this.render();
    this.callbacks.onDrawingsChanged?.(this.drawings);
  }

  clearDrawings() {
    this.drawings = [];
    this.pnfTargets = [];
    this.render();
    this.callbacks.onDrawingsChanged?.(this.drawings);
  }

  getLatestRange(): { startIdx: number; endIdx: number; top: number; bottom: number } | null {
    for (let i = this.drawings.length - 1; i >= 0; i--) {
      const d = this.drawings[i];
      if (d.type === 'range') {
        return {
          startIdx: Math.min(d.startIdx, d.endIdx),
          endIdx: Math.max(d.startIdx, d.endIdx),
          top: Math.max(d.top, d.bottom),
          bottom: Math.min(d.top, d.bottom),
        };
      }
    }
    return null;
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

  private _themeColors() {
    const isLight = this.theme === 'light';
    return {
      bg: isLight ? '#ffffff' : '#0B101B',
      paneSep: isLight ? '#cbd5e1' : '#1e293b',
      grid: isLight ? 'rgba(148,163,184,0.22)' : 'rgba(51,65,85,0.28)',
      text: isLight ? '#334155' : '#94a3b8',
      textStrong: isLight ? '#0f172a' : '#e2e8f0',
      bull: isLight ? '#16a34a' : '#22c55e',
      bear: isLight ? '#dc2626' : '#ef4444',
      bullSoft: isLight ? 'rgba(22,163,74,0.38)' : 'rgba(34,197,94,0.42)',
      bearSoft: isLight ? 'rgba(220,38,38,0.38)' : 'rgba(239,68,68,0.42)',
      vpBar: isLight ? 'rgba(37,99,235,0.22)' : 'rgba(56,189,248,0.20)',
      vpVA: isLight ? 'rgba(37,99,235,0.42)' : 'rgba(56,189,248,0.44)',
      vpoc: '#ef4444',
      vwap: '#f59e0b',
      crosshair: isLight ? 'rgba(15,23,42,0.45)' : 'rgba(148,163,184,0.52)',
      axisBg: isLight ? '#f1f5f9' : '#0F1523',
    };
  }

  private _computeLayout() {
    const axisW = 78;
    const timeH = 24;
    const plotW = Math.max(100, this.width - axisW);
    const availH = Math.max(140, this.height - timeH);

    const showWeis = this.overlays.weisWave;
    const priceH = Math.floor(availH * (showWeis ? 0.63 : 0.78));
    const volH = Math.floor(availH * (showWeis ? 0.16 : 0.22));
    const weisH = showWeis ? availH - priceH - volH : 0;

    const startIdx = Math.max(0, Math.floor(this.viewStart));
    const endIdx = Math.min(this.candles.length - 1, Math.ceil(this.viewStart + this.viewCount));

    let minP = Infinity;
    let maxP = -Infinity;
    for (let i = startIdx; i <= endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      if (c.low < minP) minP = c.low;
      if (c.high > maxP) maxP = c.high;
    }

    if (this.tradeOverlay && this.tradeOverlay.active) {
      [
        this.tradeOverlay.entry,
        this.tradeOverlay.sl,
        this.tradeOverlay.tp1,
        this.tradeOverlay.tp2,
      ].forEach((p) => {
        if (Number.isFinite(p) && p > 0) {
          if (p < minP) minP = p;
          if (p > maxP) maxP = p;
        }
      });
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
      volTop: priceH,
      volH,
      weisTop: priceH + volH,
      weisH,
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

  private _formatPrice(p: number) {
    return Number.isFinite(p) ? p.toFixed(this.decimals) : '—';
  }

  private _formatVol(v: number) {
    if (!Number.isFinite(v)) return '0';
    if (v >= 1e9) return (v / 1e9).toFixed(2) + 'B';
    if (v >= 1e6) return (v / 1e6).toFixed(2) + 'M';
    if (v >= 1e3) return (v / 1e3).toFixed(1) + 'K';
    return v.toFixed(0);
  }

  private _formatTime(ts: number) {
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

  private _addRectHit(
    id: string,
    kind: string,
    x: number,
    y: number,
    w: number,
    h: number,
    priority: number,
    rawTag?: string
  ) {
    this.hitRegions.push({
      id,
      kind,
      rawTag,
      priority,
      shape: 'rect',
      x1: x,
      y1: y,
      x2: x + w,
      y2: y + h,
    });
  }

  private _addLineHit(
    id: string,
    kind: string,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    priority: number,
    tolerance = 6,
    rawTag?: string
  ) {
    this.hitRegions.push({
      id,
      kind,
      rawTag,
      priority,
      shape: 'line',
      x1,
      y1,
      x2,
      y2,
      tolerance,
    });
  }

  private _hitTest(mx: number, my: number): HitRegion | null {
    let best: HitRegion | null = null;
    for (let i = this.hitRegions.length - 1; i >= 0; i--) {
      const r = this.hitRegions[i];
      if (best && r.priority < best.priority) continue;

      let hit = false;
      if (r.shape === 'rect') {
        const minX = Math.min(r.x1, r.x2);
        const maxX = Math.max(r.x1, r.x2);
        const minY = Math.min(r.y1, r.y2);
        const maxY = Math.max(r.y1, r.y2);
        hit = mx >= minX && mx <= maxX && my >= minY && my <= maxY;
      } else {
        const tol = r.tolerance ?? 6;
        const dx = r.x2 - r.x1;
        const dy = r.y2 - r.y1;
        const lenSq = dx * dx + dy * dy;
        let t = 0;
        if (lenSq > 0) {
          t = Math.max(0, Math.min(1, ((mx - r.x1) * dx + (my - r.y1) * dy) / lenSq));
        }
        const px = r.x1 + t * dx;
        const py = r.y1 + t * dy;
        const dist = Math.hypot(mx - px, my - py);
        hit = dist <= tol;
      }

      if (hit && (!best || r.priority > best.priority)) {
        best = r;
      }
    }
    return best;
  }

  render() {
    if (!this.width || !this.height) return;
    this._computeLayout();
    this.hitRegions = [];
    const dpr = this._getWin().devicePixelRatio || 1;
    const bCtx = this._ensureBaseCanvas();
    const targetCtx = bCtx || this.ctx;
    targetCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const C = this._themeColors();
    const L = this.layout;

    targetCtx.fillStyle = C.bg;
    targetCtx.fillRect(0, 0, this.width, this.height);

    if (!this.candles.length) {
      targetCtx.fillStyle = C.text;
      targetCtx.font = '14px DM Sans, Inter, sans-serif';
      targetCtx.textAlign = 'center';
      targetCtx.fillText('Cargando datos financieros...', this.width / 2, this.height / 2);
      this.baseDirty = false;
      if (bCtx && this.baseCanvas) {
        this.ctx.setTransform(1, 0, 0, 1, 0, 0);
        this.ctx.drawImage(this.baseCanvas, 0, 0);
        this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
      return;
    }

    this._drawGridAndAxes(targetCtx, C, L);
    if (this.overlays.volumeProfile) this._drawVolumeProfile(targetCtx, C, L);
    this._drawBackgroundDrawings(targetCtx, C, L);
    if (this.tradeOverlay && this.tradeOverlay.active) this._drawTradeOverlay(targetCtx, L);
    if (this.pnfTargets.length) this._drawPnFTargets(targetCtx, L);
    this._drawCandles(targetCtx, C, L);
    if (this.overlays.vwap) this._drawVWAP(targetCtx, C, L);

    if (!this.overlays.cleanLevelsOnly) {
      if (this.overlays.vsaSignals) this._drawVSASignals(targetCtx, L);
      if (this.overlays.bogomazov) this._drawBogomazov(targetCtx, L);
      if (this.overlays.sot) this._drawSOT(targetCtx, L);
    }

    this._drawForegroundDrawings(targetCtx, C, L);
    if (this.draft) this._drawSingleDrawing(targetCtx, this.draft, L, true);
    if (this.liveQuote && this.liveQuote.price > 0) {
      this._drawLiveQuoteBidAsk(targetCtx, C, L);
    }

    this._drawVolumePane(targetCtx, C, L);
    if (this.overlays.weisWave) this._drawWeisWavePane(targetCtx, C, L);

    targetCtx.strokeStyle = C.paneSep;
    targetCtx.lineWidth = 1;
    targetCtx.beginPath();
    targetCtx.moveTo(0, L.volTop);
    targetCtx.lineTo(this.width, L.volTop);
    if (this.overlays.weisWave) {
      targetCtx.moveTo(0, L.weisTop);
      targetCtx.lineTo(this.width, L.weisTop);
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
      this._drawCrosshair(this.ctx, C, L);
    }
  }

  private _drawGridAndAxes(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    ctx.fillStyle = C.axisBg;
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
      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();

      ctx.fillStyle = C.text;
      ctx.fillText(this._formatPrice(p), L.plotW + 6, y);
    }

    const stepBars = Math.max(4, Math.floor(this.viewCount / 8));
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (let i = L.startIdx; i <= L.endIdx; i += stepBars) {
      const c = this.candles[i];
      if (!c) continue;
      const x = this.idxToX(i);
      if (x < 24 || x > L.plotW - 24) continue;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, this.height - L.timeH);
      ctx.stroke();

      ctx.fillStyle = C.text;
      ctx.fillText(this._formatTime(c.time), x, this.height - L.timeH / 2);
    }

    const last = this.candles[this.candles.length - 1];
    if (last) {
      const displayPrice =
        this.liveQuote && this.liveQuote.price > 0 ? this.liveQuote.price : last.close;
      const yLast = this.priceToY(displayPrice);
      if (yLast >= 0 && yLast <= L.priceH) {
        const isUp = displayPrice >= last.open;
        ctx.fillStyle = isUp ? C.bull : C.bear;
        ctx.fillRect(L.plotW + 1, yLast - 9, L.axisW - 2, 18);
        ctx.fillStyle = '#fff';
        ctx.font = 'bold 10.5px JetBrains Mono, monospace';
        ctx.textAlign = 'left';
        ctx.fillText(this._formatPrice(displayPrice), L.plotW + 5, yLast);
      }
    }
  }

  private _drawLiveQuoteBidAsk(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    const q = this.liveQuote;
    if (!q || !Number.isFinite(q.price) || q.price <= 0) return;

    const last = this.candles[this.candles.length - 1];
    const isUp = last ? q.price >= last.open : true;
    const liveColor = isUp ? C.bull : C.bear;
    const yPrice = this.priceToY(q.price);
    const yAsk = this.priceToY(q.ask);
    const yBid = this.priceToY(q.bid);

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    if (yPrice >= L.priceTop && yPrice <= L.priceTop + L.priceH) {
      ctx.strokeStyle = isUp ? 'rgba(34,197,94,0.58)' : 'rgba(239,68,68,0.58)';
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(0, yPrice);
      ctx.lineTo(L.plotW, yPrice);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const microStart = Math.max(0, L.plotW - 118);
    if (yAsk >= L.priceTop && yAsk <= L.priceTop + L.priceH) {
      ctx.strokeStyle = 'rgba(16,185,129,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(microStart, yAsk);
      ctx.lineTo(L.plotW, yAsk);
      ctx.stroke();
    }
    if (yBid >= L.priceTop && yBid <= L.priceTop + L.priceH) {
      ctx.strokeStyle = 'rgba(244,63,94,0.5)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(microStart, yBid);
      ctx.lineTo(L.plotW, yBid);
      ctx.stroke();
    }

    const askTxt = `ASK ${this._formatPrice(q.ask)}`;
    const bidTxt = `BID ${this._formatPrice(q.bid)}`;
    ctx.font = 'bold 9.5px JetBrains Mono, monospace';
    const boxW = Math.max(ctx.measureText(askTxt).width, ctx.measureText(bidTxt).width) + 18;
    const boxH = 30;
    const boxX = L.plotW - boxW - 6;
    const boxY = Math.max(L.priceTop + 6, Math.min(L.priceTop + L.priceH - boxH - 6, yPrice - boxH / 2));

    ctx.fillStyle = this.theme === 'light' ? 'rgba(255,255,255,0.94)' : 'rgba(11,16,27,0.92)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = liveColor;
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, boxH);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#10b981';
    ctx.fillText(askTxt, boxX + 7, boxY + 9);
    ctx.fillStyle = '#f43f5e';
    ctx.fillText(bidTxt, boxX + 7, boxY + 21);

    ctx.restore();
  }

  private _drawVolumeProfile(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    const activeRange = this.getLatestRange();
    const s = activeRange ? activeRange.startIdx : L.startIdx;
    const e = activeRange ? activeRange.endIdx : L.endIdx;
    const lastC = this.candles[e];
    const vpKey = `${this.candles.length}:${s}:${e}:${lastC?.close ?? 0}:${lastC?.volume ?? 0}`;
    let vp: ReturnType<typeof computeVolumeProfile>;
    if (this.cachedVolumeProfile && this.cachedVolumeProfile.key === vpKey) {
      vp = this.cachedVolumeProfile.vp;
    } else {
      vp = computeVolumeProfile(this.candles, s, e, 38);
      this.cachedVolumeProfile = { key: vpKey, vp };
    }
    if (!vp || !vp.maxBinVol) return;

    const maxBarW = Math.min(125, L.plotW * 0.19);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    for (const bin of vp.bins) {
      const yTop = this.priceToY(bin.priceHigh);
      const yBot = this.priceToY(bin.priceLow);
      const barH = Math.max(1.5, yBot - yTop - 1);
      const barW = (bin.volume / vp.maxBinVol) * maxBarW;
      ctx.fillStyle = bin.inValueArea ? C.vpVA : C.vpBar;
      ctx.fillRect(L.plotW - barW, yTop, barW, barH);
    }
    this._addRectHit(
      'vp_histogram',
      'volume_profile',
      L.plotW - maxBarW,
      L.priceTop + 26,
      maxBarW,
      Math.max(40, L.priceH - 30),
      20,
      activeRange ? 'Volume Profile (Rango Anclado)' : 'Volume Profile (Rango Visible)'
    );

    const yPoc = this.priceToY(vp.vpoc);
    const pocStartX = activeRange ? Math.max(0, this.idxToX(s)) : 0;
    ctx.strokeStyle = C.vpoc;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(pocStartX, yPoc);
    ctx.lineTo(L.plotW, yPoc);
    ctx.stroke();
    this._addLineHit('vp_vpoc_line', 'vpoc', pocStartX, yPoc, L.plotW, yPoc, 65, 6, 'VPOC');

    ctx.fillStyle = C.vpoc;
    ctx.fillRect(L.plotW - 52, yPoc - 8, 50, 15);
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 9.5px DM Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('VPOC', L.plotW - 27, yPoc);
    this._addRectHit('vp_vpoc_badge', 'vpoc', L.plotW - 54, yPoc - 10, 54, 20, 105, 'VPOC');

    ctx.setLineDash([4, 4]);
    ctx.strokeStyle = 'rgba(56,189,248,0.65)';
    ctx.lineWidth = 1;
    const yVah = this.priceToY(vp.vah);
    const yVal = this.priceToY(vp.val);
    ctx.beginPath();
    ctx.moveTo(L.plotW - maxBarW - 20, yVah);
    ctx.lineTo(L.plotW, yVah);
    ctx.moveTo(L.plotW - maxBarW - 20, yVal);
    ctx.lineTo(L.plotW, yVal);
    ctx.stroke();
    ctx.setLineDash([]);
    this._addLineHit('vp_vah_line', 'vah', L.plotW - maxBarW - 20, yVah, L.plotW, yVah, 62, 6, 'VAH');
    this._addLineHit('vp_val_line', 'val', L.plotW - maxBarW - 20, yVal, L.plotW, yVal, 62, 6, 'VAL');

    ctx.fillStyle = '#38bdf8';
    ctx.font = '9px DM Sans, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText('VAH', L.plotW - 4, yVah - 6);
    ctx.fillText('VAL', L.plotW - 4, yVal + 7);
    this._addRectHit('vp_vah_lbl', 'vah', L.plotW - 38, yVah - 14, 36, 16, 102, 'VAH');
    this._addRectHit('vp_val_lbl', 'val', L.plotW - 38, yVal - 2, 36, 16, 102, 'VAL');

    const vpTitle = activeRange ? 'VP: Rango Anclado' : 'VP: Rango Visible';
    ctx.fillStyle = 'rgba(15,23,42,0.72)';
    ctx.fillRect(L.plotW - 118, 6, 112, 16);
    ctx.fillStyle = '#93c5fd';
    ctx.font = '9.5px DM Sans, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(vpTitle, L.plotW - 62, 14);
    this._addRectHit('vp_header', 'volume_profile', L.plotW - 120, 4, 116, 20, 104, vpTitle);
    ctx.restore();
  }

  private _drawCandles(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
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
      const col = isBull ? C.bull : C.bear;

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

      if (this.overlays.vsaSignals && !this.overlays.cleanLevelsOnly) {
        const sig = this.analysis.signals[i];
        if (sig && (sig.sosBar || sig.sowBar)) {
          ctx.strokeStyle = this.theme === 'light' ? '#0f172a' : '#ffffff';
          ctx.lineWidth = 1.1;
          ctx.strokeRect(x - bodyW / 2 - 0.5, top - 0.5, bodyW + 1, h + 1);
        }
      }
    }
    ctx.restore();
  }

  private _drawVWAP(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    ctx.strokeStyle = C.vwap;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    let started = false;
    let prevX = 0;
    let prevY = 0;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const v = this.vwapData[i];
      if (v === null || !Number.isFinite(v)) continue;
      const x = this.idxToX(i);
      const y = this.priceToY(v);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
        this._addLineHit('vwap_line', 'vwap', prevX, prevY, x, y, 58, 7, 'VWAP');
      }
      prevX = x;
      prevY = y;
    }
    ctx.stroke();
    ctx.restore();
  }

  private _drawVSASignals(ctx: CanvasRenderingContext2D, L: ChartLayout) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    ctx.font = 'bold 9px DM Sans, sans-serif';
    ctx.textAlign = 'center';

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const c = this.candles[i];
      const s = this.analysis.signals[i];
      if (!c || !s) continue;
      const x = this.idxToX(i);

      if (s.sosBar) {
        const y = this.priceToY(c.low) + 12;
        ctx.fillStyle = '#22c55e';
        ctx.fillText('▲', x, y);
        if (this.viewCount < 115) ctx.fillText('SOSb', x, y + 9);
        this._addRectHit(`vsa_sos_${i}`, 'sosbar', x - 14, y - 8, 28, 22, 95, 'SOSb');
      } else if (s.sowBar) {
        const y = this.priceToY(c.high) - 9;
        ctx.fillStyle = '#ef4444';
        ctx.fillText('▼', x, y);
        if (this.viewCount < 115) ctx.fillText('SOWb', x, y - 9);
        this._addRectHit(`vsa_sow_${i}`, 'sowbar', x - 14, y - 18, 28, 22, 95, 'SOWb');
      }

      if (s.noSupply) {
        const y = this.priceToY(c.low) + 10;
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        if (this.viewCount < 90) ctx.fillText('NS', x, y + 10);
        this._addRectHit(`vsa_ns_${i}`, 'no_supply', x - 10, y - 6, 20, 20, 92, 'NS');
      } else if (s.noDemand) {
        const y = this.priceToY(c.high) - 10;
        ctx.fillStyle = '#fb923c';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
        if (this.viewCount < 90) ctx.fillText('ND', x, y - 8);
        this._addRectHit(`vsa_nd_${i}`, 'no_demand', x - 10, y - 16, 20, 20, 92, 'ND');
      }

      if (s.effortDivergence) {
        const y = this.priceToY(c.high) - 20;
        ctx.fillStyle = '#a855f7';
        ctx.beginPath();
        ctx.arc(x, y, 3.2, 0, Math.PI * 2);
        ctx.fill();
        this._addRectHit(`vsa_er_${i}`, 'effort_divergence', x - 8, y - 8, 16, 16, 94, 'Div. E/R');
      }
    }
    ctx.restore();
  }

  private _drawBogomazov(ctx: CanvasRenderingContext2D, L: ChartLayout) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    ctx.font = 'bold 9.5px DM Sans, sans-serif';
    ctx.textAlign = 'center';

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const s = this.analysis.signals[i];
      const c = this.candles[i];
      if (!s || !s.controlShift || !c) continue;
      const x = this.idxToX(i);
      if (s.controlShift === 'bull') {
        const y = this.priceToY(c.low) + 26;
        ctx.fillStyle = 'rgba(34,197,94,0.22)';
        ctx.fillRect(x - 24, y - 7, 48, 14);
        ctx.fillStyle = '#4ade80';
        ctx.fillText('Giro ↑', x, y + 3);
        this._addRectHit(`bog_bull_${i}`, 'bogomazov', x - 26, y - 9, 52, 18, 98, 'Giro ↑');
      } else {
        const y = this.priceToY(c.high) - 26;
        ctx.fillStyle = 'rgba(239,68,68,0.22)';
        ctx.fillRect(x - 24, y - 7, 48, 14);
        ctx.fillStyle = '#f87171';
        ctx.fillText('Giro ↓', x, y + 3);
        this._addRectHit(`bog_bear_${i}`, 'bogomazov', x - 26, y - 9, 52, 18, 98, 'Giro ↓');
      }
    }
    ctx.restore();
  }

  private _drawSOT(ctx: CanvasRenderingContext2D, L: ChartLayout) {
    if (!this.sotEvents.length) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    for (const ev of this.sotEvents) {
      if (ev.idx < L.startIdx - 10 || ev.idx > L.endIdx + 10) continue;
      ctx.strokeStyle = ev.type === 'bull' ? '#22c55e' : '#ef4444';
      ctx.lineWidth = 1.6;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ev.points.forEach((pt, idx) => {
        const x = this.idxToX(pt.idx);
        const y = this.priceToY(pt.price);
        if (idx === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      });
      ctx.stroke();
      ctx.setLineDash([]);

      const lastPt = ev.points[ev.points.length - 1];
      const lx = this.idxToX(lastPt.idx);
      const ly = this.priceToY(lastPt.price) + (ev.type === 'bull' ? 18 : -16);
      ctx.fillStyle = ev.type === 'bull' ? 'rgba(34,197,94,0.88)' : 'rgba(239,68,68,0.88)';
      ctx.fillRect(lx - 22, ly - 7, 44, 14);
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 9.5px DM Sans, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('SOT', lx, ly + 3);
      this._addRectHit(`sot_${ev.idx}`, 'sot', lx - 24, ly - 9, 48, 18, 99, 'SOT');
    }
    ctx.restore();
  }

  private _drawBackgroundDrawings(
    ctx: CanvasRenderingContext2D,
    _C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    const bgTypes = new Set(['range', 'channel', 'choch', 'liquidity', 'phase']);
    for (const d of this.drawings) {
      if (!bgTypes.has(d.type)) continue;
      if (this.overlays.cleanLevelsOnly && d.type !== 'range' && d.type !== 'channel') continue;
      this._drawSingleDrawing(ctx, d, L, false);
    }
  }

  private _drawForegroundDrawings(
    ctx: CanvasRenderingContext2D,
    _C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    const fgTypes = new Set(['event', 'hline', 'trendline', 'scenario']);
    for (const d of this.drawings) {
      if (!fgTypes.has(d.type)) continue;
      if (this.overlays.cleanLevelsOnly && d.type !== 'hline') continue;
      this._drawSingleDrawing(ctx, d, L, false);
    }
  }

  private _drawSingleDrawing(
    ctx: CanvasRenderingContext2D,
    d: WyckoffDrawing,
    L: ChartLayout,
    isDraft: boolean
  ) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    if (isDraft) ctx.globalAlpha = 0.85;

    if (d.type === 'range') {
      const x1 = this.idxToX(Math.min(d.startIdx, d.endIdx));
      const x2 = this.idxToX(Math.max(d.startIdx, d.endIdx));
      const yTop = this.priceToY(Math.max(d.top, d.bottom));
      const yBot = this.priceToY(Math.min(d.top, d.bottom));

      ctx.fillStyle = 'rgba(59, 130, 246, 0.06)';
      ctx.fillRect(x1, yTop, x2 - x1, yBot - yTop);

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, yTop);
      ctx.lineTo(x2, yTop);
      ctx.stroke();

      ctx.strokeStyle = '#22c55e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x1, yBot);
      ctx.lineTo(x2, yBot);
      ctx.stroke();

      const yMid = (yTop + yBot) / 2;
      ctx.strokeStyle = 'rgba(148,163,184,0.35)';
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, yMid);
      ctx.lineTo(x2, yMid);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.font = 'bold 10px DM Sans, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillStyle = '#ef4444';
      ctx.fillText('Creek / Resistencia', x2 - 4, yTop - 6);
      ctx.fillStyle = '#22c55e';
      ctx.fillText('Ice / Soporte', x2 - 4, yBot + 12);
      if (!isDraft) {
        this._addLineHit(`rng_top_${d.id}`, 'creek', x1, yTop, x2, yTop, 66, 6, 'Creek / Resistencia');
        this._addLineHit(`rng_bot_${d.id}`, 'ice', x1, yBot, x2, yBot, 66, 6, 'Ice / Soporte');
        this._addLineHit(`rng_mid_${d.id}`, 'range_mid', x1, yMid, x2, yMid, 52, 5, '50% Equilibrio');
        this._addRectHit(`rng_top_lbl_${d.id}`, 'creek', x2 - 115, yTop - 16, 114, 15, 102, 'Creek / Resistencia');
        this._addRectHit(`rng_bot_lbl_${d.id}`, 'ice', x2 - 86, yBot + 2, 85, 16, 102, 'Ice / Soporte');
      }
    } else if (d.type === 'channel') {
      const x1 = this.idxToX(d.idx1);
      const y1 = this.priceToY(d.price1);
      const x2 = this.idxToX(d.idx2);
      const y2 = this.priceToY(d.price2);
      const offsetP = d.offsetPrice || (L.maxP - L.minP) * 0.14;
      const y1b = this.priceToY(d.price1 - offsetP);
      const y2b = this.priceToY(d.price2 - offsetP);

      ctx.fillStyle = 'rgba(168, 85, 247, 0.07)';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.lineTo(x2, y2b);
      ctx.lineTo(x1, y1b);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();

      ctx.strokeStyle = '#22c55e';
      ctx.beginPath();
      ctx.moveTo(x1, y1b);
      ctx.lineTo(x2, y2b);
      ctx.stroke();
      if (!isDraft) {
        this._addLineHit(`ch_top_${d.id}`, 'channel', x1, y1, x2, y2, 60, 7, 'Canal');
        this._addLineHit(`ch_bot_${d.id}`, 'channel', x1, y1b, x2, y2b, 60, 7, 'Canal');
      }
    } else if (d.type === 'phase') {
      const x = this.idxToX(d.idx);
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, L.priceH);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = 'rgba(30, 41, 59, 0.92)';
      ctx.fillRect(x + 4, 8, 56, 18);
      ctx.strokeStyle = 'rgba(148,163,184,0.45)';
      ctx.strokeRect(x + 4, 8, 56, 18);
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10.5px DM Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(d.label || 'Fase', x + 10, 17);
      if (!isDraft) {
        this._addRectHit(`ph_lbl_${d.id}`, 'phase', x + 2, 6, 60, 22, 108, d.label || 'Fase');
        this._addLineHit(`ph_line_${d.id}`, 'phase', x, 26, x, L.priceH, 48, 5, d.label || 'Fase');
      }
    } else if (d.type === 'choch') {
      const x1 = this.idxToX(Math.min(d.startIdx, d.endIdx));
      const x2 = this.idxToX(Math.max(d.startIdx, d.endIdx));
      const y1 = this.priceToY(Math.max(d.top, d.bottom));
      const y2 = this.priceToY(Math.min(d.top, d.bottom));
      ctx.fillStyle = 'rgba(245, 158, 11, 0.08)';
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      ctx.fillStyle = '#f59e0b';
      ctx.font = 'bold 10.5px DM Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('CHoCH', x1 + 5, y1 + 12);
      if (!isDraft) {
        this._addRectHit(`choch_lbl_${d.id}`, 'choch', x1, y1, 56, 20, 101, 'CHoCH');
        this._addLineHit(`choch_top_${d.id}`, 'choch', x1, y1, x2, y1, 55, 5, 'CHoCH');
        this._addLineHit(`choch_bot_${d.id}`, 'choch', x1, y2, x2, y2, 55, 5, 'CHoCH');
      }
    } else if (d.type === 'liquidity') {
      const x1 = this.idxToX(Math.min(d.startIdx, d.endIdx));
      const x2 = this.idxToX(Math.max(d.startIdx, d.endIdx));
      const y1 = this.priceToY(Math.max(d.top, d.bottom));
      const y2 = this.priceToY(Math.min(d.top, d.bottom));
      const reached = Boolean(d.reached);
      const liqLabel = reached ? '× Liquidez Alcanzada' : '+ Zona de Liquidez';
      ctx.fillStyle = reached ? 'rgba(148,163,184,0.16)' : 'rgba(239, 68, 68, 0.16)';
      ctx.fillRect(x1, y1, x2 - x1, y2 - y1);
      ctx.strokeStyle = reached ? '#94a3b8' : '#f87171';
      ctx.lineWidth = 1;
      ctx.strokeRect(x1, y1, x2 - x1, y2 - y1);
      ctx.fillStyle = reached ? '#94a3b8' : '#fca5a5';
      ctx.font = 'bold 10px DM Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(liqLabel, x1 + 6, (y1 + y2) / 2);
      if (!isDraft) {
        this._addRectHit(`liq_${d.id}`, 'liquidity', x1, y1, Math.max(12, x2 - x1), Math.max(12, y2 - y1), 72, liqLabel);
      }
    } else if (d.type === 'hline') {
      const y = this.priceToY(d.price);
      const hLabel = `${d.label || 'Nivel'} (${this._formatPrice(d.price)})`;
      ctx.strokeStyle = d.color || '#38bdf8';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = d.color || '#38bdf8';
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(hLabel, 8, y - 5);
      if (!isDraft) {
        this._addLineHit(`hl_${d.id}`, 'hline', 0, y, L.plotW, y, 60, 6, hLabel);
        this._addRectHit(`hl_lbl_${d.id}`, 'hline', 6, y - 15, 130, 14, 96, hLabel);
      }
    } else if (d.type === 'trendline') {
      const x1 = this.idxToX(d.idx1);
      const y1 = this.priceToY(d.price1);
      const x2 = this.idxToX(d.idx2);
      const y2 = this.priceToY(d.price2);
      ctx.strokeStyle = '#60a5fa';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      if (!isDraft) {
        this._addLineHit(`tl_${d.id}`, 'trendline', x1, y1, x2, y2, 62, 7, 'Línea de Tendencia');
      }
    } else if (d.type === 'scenario') {
      const x1 = this.idxToX(d.idx1);
      const y1 = this.priceToY(d.price1);
      const x2 = this.idxToX(d.idx2);
      const y2 = this.priceToY(d.price2);
      const isUp = d.price2 >= d.price1;
      const col = isUp ? '#22c55e' : '#ef4444';
      ctx.strokeStyle = col;
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      ctx.setLineDash([]);
      const angle = Math.atan2(y2 - y1, x2 - x1);
      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.moveTo(x2, y2);
      ctx.lineTo(x2 - 10 * Math.cos(angle - 0.45), y2 - 10 * Math.sin(angle - 0.45));
      ctx.lineTo(x2 - 10 * Math.cos(angle + 0.45), y2 - 10 * Math.sin(angle + 0.45));
      ctx.closePath();
      ctx.fill();
      if (!isDraft) {
        this._addLineHit(`scn_${d.id}`, 'scenario', x1, y1, x2, y2, 68, 8, 'Escenario');
      }
    } else if (d.type === 'event') {
      const x = this.idxToX(d.idx);
      const y = this.priceToY(d.price);
      const tag = d.tag || 'Evento';
      const isBear = /(PSY|BC|UT|UTAD|SOW|MSOW|LPSY|Buying Exhaustion|Upthrust|Debilidad)/i.test(tag);
      const isBull =
        /(PS|SC|Spring|Shakeout|SOS|JAC|BU|BUEC|LPS|UA|Selling Exhaustion|Fortaleza)/i.test(tag) &&
        !isBear;
      const col = isBull ? '#22c55e' : isBear ? '#ef4444' : '#f59e0b';

      ctx.fillStyle = col;
      ctx.beginPath();
      ctx.arc(x, y, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.font = 'bold 10px DM Sans, sans-serif';
      const tw = ctx.measureText(tag).width + 12;
      const offsetY = d.pos === 'high' ? -18 : 18;
      ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
      ctx.fillRect(x - tw / 2, y + offsetY - 8, tw, 16);
      ctx.strokeStyle = col;
      ctx.lineWidth = 1;
      ctx.strokeRect(x - tw / 2, y + offsetY - 8, tw, 16);
      ctx.fillStyle = '#f8fafc';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(tag, x, y + offsetY);
      if (!isDraft) {
        this._addRectHit(`ev_box_${d.id}`, 'event', x - tw / 2 - 2, y + offsetY - 10, tw + 4, 20, 112, tag);
        this._addRectHit(`ev_dot_${d.id}`, 'event', x - 7, y - 7, 14, 14, 110, tag);
      }
    }

    ctx.restore();
  }

  private _drawTradeOverlay(ctx: CanvasRenderingContext2D, L: ChartLayout) {
    const t = this.tradeOverlay;
    if (!t || !Number.isFinite(t.entry) || !Number.isFinite(t.sl)) return;
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();

    const xStart = Math.max(20, this.idxToX(Math.max(0, this.candles.length - 18)));
    const xEnd = L.plotW - 8;
    const yEntry = this.priceToY(t.entry);
    const ySL = this.priceToY(t.sl);

    ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
    ctx.fillRect(xStart, Math.min(yEntry, ySL), xEnd - xStart, Math.abs(ySL - yEntry));

    const tpTarget = Number.isFinite(t.tp2) && t.tp2 > 0 ? t.tp2 : t.tp1;
    if (Number.isFinite(tpTarget) && tpTarget > 0) {
      const yTP = this.priceToY(tpTarget);
      ctx.fillStyle = 'rgba(34, 197, 94, 0.14)';
      ctx.fillRect(xStart, Math.min(yEntry, yTP), xEnd - xStart, Math.abs(yTP - yEntry));
    }

    const drawLine = (price: number, label: string, color: string) => {
      if (!Number.isFinite(price) || price <= 0) return;
      const y = this.priceToY(price);
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(xStart, y);
      ctx.lineTo(xEnd, y);
      ctx.stroke();

      ctx.fillStyle = color;
      ctx.font = 'bold 10px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.fillText(`${label}: ${this._formatPrice(price)}`, xStart + 6, y - 4);
      this._addLineHit(`trade_${label}`, 'trade_overlay', xStart, y, xEnd, y, 74, 6, label);
      this._addRectHit(`trade_lbl_${label}`, 'trade_overlay', xStart + 4, y - 14, 150, 14, 100, label);
    };

    drawLine(t.entry, `ENTRADA (${t.dir})`, '#3b82f6');
    drawLine(t.sl, 'STOP LOSS', '#ef4444');
    drawLine(t.tp1, 'TP1 (Parcial + BE)', '#22c55e');
    drawLine(t.tp2, 'TP2 (Objetivo Final)', '#10b981');

    ctx.restore();
  }

  private _drawPnFTargets(ctx: CanvasRenderingContext2D, L: ChartLayout) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.priceTop, L.plotW, L.priceH);
    ctx.clip();
    for (const pt of this.pnfTargets) {
      const y = this.priceToY(pt.price);
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([6, 3]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(L.plotW, y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#c084fc';
      ctx.font = 'bold 10px DM Sans, sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`P&F ${pt.label}: ${this._formatPrice(pt.price)}`, 10, y - 5);
      this._addLineHit(`pnf_${pt.label}`, 'pnf', 0, y, L.plotW, y, 64, 6, pt.label);
      this._addRectHit(`pnf_lbl_${pt.label}`, 'pnf', 8, y - 15, 160, 15, 97, pt.label);
    }
    ctx.restore();
  }

  private _drawVolumePane(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    let maxV = 1;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      if (this.candles[i] && this.candles[i].volume > maxV) maxV = this.candles[i].volume;
    }
    const barSpacing = L.plotW / this.viewCount;
    const barW = Math.max(1.5, Math.min(14, barSpacing * 0.65));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.volTop, L.plotW, L.volH);
    ctx.clip();

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const c = this.candles[i];
      if (!c) continue;
      const x = this.idxToX(i);
      const h = (c.volume / maxV) * (L.volH - 16);
      const isBull = c.close >= c.open;
      const sig = this.analysis.signals[i];
      if (sig && sig.climax) {
        ctx.fillStyle = isBull ? '#22c55e' : '#ef4444';
      } else {
        ctx.fillStyle = isBull ? C.bullSoft : C.bearSoft;
      }
      ctx.fillRect(x - barW / 2, L.volTop + L.volH - h, barW, h);
    }

    ctx.strokeStyle = '#94a3b8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    let started = false;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const vm = this.analysis.vma[i];
      if (!vm) continue;
      const x = this.idxToX(i);
      const y = L.volTop + L.volH - (vm / maxV) * (L.volH - 16);
      if (!started) {
        ctx.moveTo(x, y);
        started = true;
      } else {
        ctx.lineTo(x, y);
      }
    }
    ctx.stroke();

    ctx.fillStyle = C.text;
    ctx.font = 'bold 10px DM Sans, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('VOLUMEN (MA20 · Clímax resaltado)', 8, L.volTop + 12);
    this._addRectHit('vol_title', 'volume_pane', 4, L.volTop + 2, 215, 18, 100, 'VOLUMEN (MA20 · Clímax)');
    this._addRectHit('vol_pane_area', 'volume_pane', 0, L.volTop, L.plotW, L.volH, 15, 'Panel de Volumen');
    ctx.restore();

    ctx.fillStyle = C.text;
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(this._formatVol(maxV), L.plotW + 6, L.volTop + 14);
  }

  private _drawWeisWavePane(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    let maxW = 1;
    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const wb = this.weis.bars[i];
      if (wb && wb.cumVol > maxW) maxW = wb.cumVol;
    }
    const barSpacing = L.plotW / this.viewCount;
    const barW = Math.max(2, Math.min(14, barSpacing * 0.72));

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, L.weisTop, L.plotW, L.weisH);
    ctx.clip();

    for (let i = L.startIdx; i <= L.endIdx; i++) {
      const wb = this.weis.bars[i];
      if (!wb) continue;
      const x = this.idxToX(i);
      const h = (wb.cumVol / maxW) * (L.weisH - 22);
      const y = L.weisTop + L.weisH - h;
      ctx.fillStyle = wb.dir === 'up' ? 'rgba(34, 197, 94, 0.72)' : 'rgba(239, 68, 68, 0.72)';
      ctx.fillRect(x - barW / 2, y, barW, h);

      if (wb.isPeak && this.viewCount < 150) {
        ctx.fillStyle = wb.dir === 'up' ? '#86efac' : '#fca5a5';
        ctx.font = 'bold 9px JetBrains Mono, monospace';
        ctx.textAlign = 'center';
        ctx.fillText(this._formatVol(wb.cumVol), x, Math.max(L.weisTop + 14, y - 4));
      }
    }

    ctx.fillStyle = C.text;
    ctx.font = 'bold 10px DM Sans, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(`WEIS WAVE VOLUME (Umbral ${this.weisSensitivity.toFixed(1)}×ATR)`, 8, L.weisTop + 12);
    this._addRectHit('weis_title', 'weis_wave', 4, L.weisTop + 2, 240, 18, 100, 'WEIS WAVE VOLUME');
    this._addRectHit('weis_pane_area', 'weis_wave', 0, L.weisTop, L.plotW, L.weisH, 15, 'Weis Wave Volume');
    ctx.restore();

    ctx.fillStyle = C.text;
    ctx.font = '9.5px JetBrains Mono, monospace';
    ctx.textAlign = 'left';
    ctx.fillText(this._formatVol(maxW), L.plotW + 6, L.weisTop + 14);
  }

  private _drawCrosshair(
    ctx: CanvasRenderingContext2D,
    C: ReturnType<WyckoffCanvasChart['_themeColors']>,
    L: ChartLayout
  ) {
    const { x, y } = this.mouse;
    if (x < 0 || x > L.plotW || y < 0 || y > this.height - L.timeH) return;

    ctx.save();
    ctx.strokeStyle = C.crosshair;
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
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(L.plotW + 1, y - 9, L.axisW - 2, 18);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 10.5px JetBrains Mono, monospace';
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(this._formatPrice(p), L.plotW + 5, y);
    }

    const idx = Math.max(0, Math.min(this.candles.length - 1, this.xToIdx(x)));
    const c = this.candles[idx];
    if (c) {
      const tLabel = this._formatTime(c.time);
      const badgeW = 90;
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
        this.callbacks.onHoverCandle?.(idx, c, this.analysis.signals[idx], this.weis.bars[idx]);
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

      if (this.isPanning) {
        const dx = this.mouse.x - this.panOriginX;
        const barsDelta = (dx / this.layout.plotW) * this.viewCount;
        const maxStart = Math.max(0, this.candles.length - 10);
        this.viewStart = Math.max(-10, Math.min(maxStart, this.panStartView - barsDelta));
        this.scheduleRender(false);
      } else if (this.draft) {
        this._updateDraft(this.mouse.x, this.mouse.y);
        this.scheduleRender(false);
      } else {
        el.style.cursor = this._isOnPriceAxis(this.mouse.x, this.mouse.y) ? 'ns-resize' : '';
        this.scheduleRender(true);
      }

      if (this.isPanning || this.draft) {
        if (this.lastHoverHitId !== null) {
          this.lastHoverHitId = null;
          this.callbacks.onHoverElement?.(null);
        }
      } else if (this.callbacks.onHoverElement) {
        const hit = this._hitTest(this.mouse.x, this.mouse.y);
        if (hit) {
          if (hit.id !== this.lastHoverHitId) {
            this.lastHoverHitId = hit.id;
            this.callbacks.onHoverElement({
              id: hit.id,
              kind: hit.kind,
              rawTag: hit.rawTag,
              clientX: e.clientX,
              clientY: e.clientY,
            });
          }
        } else if (this.lastHoverHitId !== null) {
          this.lastHoverHitId = null;
          this.callbacks.onHoverElement(null);
        }
      }
    };
    el.addEventListener('mousemove', onMouseMove);
    this.boundHandlers.push(() => el.removeEventListener('mousemove', onMouseMove));

    const onWinMouseMove = (e: MouseEvent) => {
      if (!this.priceScaleDrag) return;
      this.manualPriceRange = scaleCenteredPriceRange(this.priceScaleDrag, e.clientY);
      this.scheduleRender(false);
    };
    win.addEventListener('mousemove', onWinMouseMove);
    this.boundHandlers.push(() => win.removeEventListener('mousemove', onWinMouseMove));

    const onMouseLeave = () => {
      this.mouse.inside = false;
      this.isPanning = false;
      this.lastHoverCandleIdx = null;
      if (this.lastHoverHitId !== null) {
        this.lastHoverHitId = null;
        this.callbacks.onHoverElement?.(null);
      }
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

      const idx = Math.max(0, Math.min(this.candles.length - 1, this.xToIdx(x)));
      const price = this.yToPrice(y);

      if (this.replayCutMode) {
        this.replayCutMode = false;
        this.callbacks.onReplayCut?.(idx);
        return;
      }

      if (this.activeTool === 'cursor') {
        const hitLiq = this._findLiquidityHit(idx, price);
        if (hitLiq && hitLiq.type === 'liquidity') {
          hitLiq.reached = !hitLiq.reached;
          this.render();
          this.callbacks.onDrawingsChanged?.(this.drawings);
          return;
        }
        this.isPanning = true;
        this.panOriginX = x;
        this.panStartView = this.viewStart;
        return;
      }

      if (this.activeTool === 'event') {
        const c = this.candles[idx];
        const snapHigh = Math.abs(price - c.high) < Math.abs(price - c.low);
        this.addDrawing({
          id: '',
          type: 'event',
          idx,
          price: snapHigh ? c.high : c.low,
          pos: snapHigh ? 'high' : 'low',
          tag: this.activeEventTag,
        });
        return;
      }

      if (this.activeTool === 'phase') {
        this.addDrawing({
          id: '',
          type: 'phase',
          idx,
          label: this.activePhaseTag,
        });
        return;
      }

      if (this.activeTool === 'hline') {
        this.addDrawing({
          id: '',
          type: 'hline',
          price,
          label: 'Nivel',
        });
        return;
      }

      if (!this.draft) {
        if (
          this.activeTool === 'range' ||
          this.activeTool === 'choch' ||
          this.activeTool === 'liquidity'
        ) {
          this.draft = {
            id: '',
            type: this.activeTool,
            startIdx: idx,
            endIdx: idx,
            top: price,
            bottom: price,
          };
        } else if (
          this.activeTool === 'trendline' ||
          this.activeTool === 'scenario' ||
          this.activeTool === 'channel'
        ) {
          this.draft =
            this.activeTool === 'channel'
              ? {
                  id: '',
                  type: 'channel',
                  idx1: idx,
                  price1: price,
                  idx2: idx,
                  price2: price,
                  offsetPrice: (this.layout.maxP - this.layout.minP) * 0.14,
                }
              : {
                  id: '',
                  type: this.activeTool,
                  idx1: idx,
                  price1: price,
                  idx2: idx,
                  price2: price,
                };
        }
      } else {
        this._updateDraft(x, y);
        this.addDrawing(this.draft);
        this.draft = null;
      }
    };
    el.addEventListener('mousedown', onMouseDown);
    this.boundHandlers.push(() => el.removeEventListener('mousedown', onMouseDown));

    const onMouseUp = () => {
      if (this.priceScaleDrag) {
        this.priceScaleDrag = null;
        this.render();
        return;
      }
      if (this.isPanning) this.isPanning = false;
      if (this.draft) {
        const movedIdx =
          this.draft.type === 'range' ||
          this.draft.type === 'choch' ||
          this.draft.type === 'liquidity'
            ? Math.abs(this.draft.endIdx - this.draft.startIdx)
            : this.draft.type === 'trendline' ||
              this.draft.type === 'scenario' ||
              this.draft.type === 'channel'
            ? Math.abs(this.draft.idx2 - this.draft.idx1)
            : 0;
        if (movedIdx >= 2) {
          this.addDrawing(this.draft);
          this.draft = null;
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
        return;
      }
      const idx = this.xToIdx(x);
      const price = this.yToPrice(y);
      const tolP = (this.layout.maxP - this.layout.minP) * 0.04;

      for (let i = this.drawings.length - 1; i >= 0; i--) {
        const d = this.drawings[i];
        let hit = false;
        if (d.type === 'event' && Math.abs(d.idx - idx) <= 2 && Math.abs(d.price - price) <= tolP * 1.5) {
          hit = true;
        } else if (d.type === 'phase' && Math.abs(d.idx - idx) <= 2) {
          hit = true;
        } else if (d.type === 'hline' && Math.abs(d.price - price) <= tolP) {
          hit = true;
        } else if (d.type === 'range' || d.type === 'choch' || d.type === 'liquidity') {
          const minI = Math.min(d.startIdx, d.endIdx);
          const maxI = Math.max(d.startIdx, d.endIdx);
          const minP = Math.min(d.top, d.bottom);
          const maxP = Math.max(d.top, d.bottom);
          if (idx >= minI && idx <= maxI && price >= minP && price <= maxP) hit = true;
        } else if (d.type === 'trendline' || d.type === 'scenario' || d.type === 'channel') {
          const minI = Math.min(d.idx1, d.idx2) - 2;
          const maxI = Math.max(d.idx1, d.idx2) + 2;
          if (idx >= minI && idx <= maxI) hit = true;
        }
        if (hit) {
          this.drawings = [...this.drawings.slice(0, i), ...this.drawings.slice(i + 1)];
          this.render();
          this.callbacks.onDrawingsChanged?.(this.drawings);
          break;
        }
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
      const nextCount = Math.max(
        24,
        Math.min(Math.max(220, this.candles.length + 25), this.viewCount * factor)
      );
      this.viewCount = nextCount;
      this.viewStart = anchorIdx - frac * this.viewCount;
      this.scheduleRender(false);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    this.boundHandlers.push(() => el.removeEventListener('wheel', onWheel));
  }

  private _updateDraft(x: number, y: number) {
    if (!this.draft) return;
    const idx = Math.max(0, Math.min(this.candles.length - 1, this.xToIdx(x)));
    const price = this.yToPrice(y);
    if (this.draft.type === 'range' || this.draft.type === 'choch' || this.draft.type === 'liquidity') {
      this.draft.endIdx = idx;
      this.draft.bottom = price;
    } else if (
      this.draft.type === 'trendline' ||
      this.draft.type === 'scenario' ||
      this.draft.type === 'channel'
    ) {
      this.draft.idx2 = idx;
      this.draft.price2 = price;
    }
  }

  private _findLiquidityHit(idx: number, price: number): WyckoffDrawing | null {
    for (let i = this.drawings.length - 1; i >= 0; i--) {
      const d = this.drawings[i];
      if (d.type !== 'liquidity') continue;
      const minI = Math.min(d.startIdx, d.endIdx);
      const maxI = Math.max(d.startIdx, d.endIdx);
      const minP = Math.min(d.top, d.bottom);
      const maxP = Math.max(d.top, d.bottom);
      if (idx >= minI && idx <= maxI && price >= minP && price <= maxP) return d;
    }
    return null;
  }
}
