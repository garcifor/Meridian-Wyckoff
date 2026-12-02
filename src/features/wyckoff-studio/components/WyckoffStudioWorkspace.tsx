import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Brain,
  FileText,
  FolderUp,
  Moon,
  Pause,
  Play,
  RefreshCw,
  Save,
  Scissors,
  Search,
  SkipBack,
  SkipForward,
  Sparkles,
  Sun,
  Trash2,
  Undo2,
} from 'lucide-react';
import type { OperativaLaunchRequest } from '../../operativa';
import {
  DetachableChartHost,
  DetachChartButton,
  useDetachableWindow,
  usePortalWindow,
} from '../../../components/DetachableChartWindow';
import {
  applyLiveQuoteToLastCandle,
  isSameSyncedAsset,
  type SharedLiveQuote,
} from '../../../shared/contracts/liveQuote';
import type { AssetProfile, FavoriteAsset } from '../../../types/market';
import {
  WyckoffCanvasChart,
  type WyckoffChartHoverHit,
} from '../chart/WyckoffCanvasChart';
import {
  getWyckoffGuideById,
  resolveWyckoffHoverHelp,
  type WyckoffHoverDescriptor,
} from '../data/wyckoffGuides';
import {
  SETUP_OPTIONS,
  TOOL_HINTS,
  WYCKOFF_EVENTS,
  WYCKOFF_TIMEFRAMES,
} from '../engine/constants';
import { autoAnalyzeWyckoff } from '../engine/copilot';
import { evaluateRangeFootprints } from '../engine/indicators';
import type {
  AutoAnalyzeResult,
  PnFTargetOverlay,
  RangeFootprints,
  TradeCalcInputs,
  UserPositionState,
  VwapMode,
  WyckoffCandle,
  WyckoffCatalogItem,
  WyckoffContextState,
  WyckoffCurrentAsset,
  WyckoffDrawing,
  WyckoffDrawingTool,
  WyckoffJournalEntry,
  WyckoffOverlaysState,
  WyckoffPresetSummary,
  WyckoffSuggestedAnnotations,
  WyckoffTradePlan,
  WyckoffWorkspaceSummary,
} from '../types';
import {
  isSyncableWyckoffAsset,
  normalizeAssetSyncKey,
} from '../utils/assetSync';
import { exportWyckoffReportPDF } from '../utils/reportPdf';
import { AssetSelectorModal } from './AssetSelectorModal';
import { PointAndFigureModal } from './PointAndFigureModal';
import { ReferenceGuideModal } from './ReferenceGuideModal';
import { WyckoffDeepDiveModal } from './WyckoffDeepDiveModal';
import {
  WyckoffFloatingHelpCard,
  WyckoffInlineHelpPopover,
} from './WyckoffHoverHelpCard';
import { WyckoffMethodologyGuideModal } from './WyckoffMethodologyGuideModal';
import { WyckoffRightPanel, type RightPanelTab } from './WyckoffRightPanel';

export interface WyckoffLaunchRequest {
  symbol: string;
  name?: string;
  exchange?: string;
  currency?: string;
  timeframe?: string;
  provider?: 'binance' | 'yahoo' | 'auto';
  requestId: number;
}

export interface WyckoffAssetSyncEvent {
  symbol: string;
  name: string;
  exchange?: string;
  currency?: string;
  isLive: boolean;
  workspaceKey: string;
}

interface WyckoffStudioWorkspaceProps {
  favorites: FavoriteAsset[];
  syncedAsset: Pick<AssetProfile, 'ticker' | 'name' | 'exchange' | 'currency'>;
  sharedLiveQuote?: SharedLiveQuote | null;
  isLiveStreaming?: boolean;
  isActive: boolean;
  onActiveAssetChange?: (asset: WyckoffAssetSyncEvent) => void;
  launchRequest?: WyckoffLaunchRequest | null;
  onSendToOperativa?: (payload: Omit<OperativaLaunchRequest, 'requestId'>) => void;
}

const DEFAULT_CONTEXT: WyckoffContextState = {
  htf: '1S',
  bias: 'neutral',
  structure: 'acumulacion',
  phase: 'B',
  scenarioPrimary: '',
  scenarioAlt: '',
  clueScores: { clue1: 0, clue2: 0, clue3: 0, clue4: 0, clue5: 0, clue6: 0 },
};

const DEFAULT_TRADE_INPUTS: TradeCalcInputs = {
  dir: 'LARGO',
  setup: SETUP_OPTIONS[1],
  capital: 10000,
  riskPct: 1.0,
  entry: '',
  sl: '',
  tp1: '',
  tp2: '',
  partialPct: 50,
  pointVal: 1,
  notes: '',
};

const INITIAL_ASSET: WyckoffCurrentAsset = {
  key: '',
  symbol: 'BTCUSDT',
  name: 'Bitcoin / USDT',
  exchange: 'Binance Spot',
  currency: 'USDT',
  timeframe: '4h',
  provider: 'binance',
  decimals: 2,
  source: 'Binance Live',
  isLive: false,
  description:
    'Usa el selector 🔍 para elegir cualquier activo real (cripto, futuros, acciones), tus Favoritos de Meridian o un Caso de Estudio del Libro.',
  suggestedAnnotations: null,
};

function higherTimeframeFor(tf: string): string {
  const map: Record<string, string> = {
    '1m': '15m',
    '5m': '1h',
    '15m': '4h',
    '30m': '4h',
    '1h': '1d',
    '2h': '1d',
    '4h': '1d',
    '8h': '1w',
    '1d': '1w',
    '1w': '1M',
  };
  return map[tf] || '1d';
}

function htfSelectToInterval(ctxHtf: string): string {
  const map: Record<string, string> = {
    '1M': '1M',
    '1S': '1w',
    '1D': '1d',
    '4H': '4h',
    '1H': '1h',
  };
  return map[ctxHtf] || '1d';
}

export const WyckoffStudioWorkspace: React.FC<WyckoffStudioWorkspaceProps> = ({
  favorites,
  syncedAsset,
  sharedLiveQuote = null,
  isLiveStreaming = true,
  isActive,
  onActiveAssetChange,
  launchRequest,
  onSendToOperativa,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const chartRef = useRef<WyckoffCanvasChart | null>(null);
  const fullCandlesRef = useRef<WyckoffCandle[]>([]);
  const cachedHtfRef = useRef<{ key: string | null; tf: string; candles: WyckoffCandle[] | null }>({
    key: null,
    tf: '1d',
    candles: null,
  });
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoRefreshTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const replayTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lastLaunchIdRef = useRef<number>(-1);
  const initializedRef = useRef<boolean>(false);
  const syncedAssetRef = useRef(syncedAsset);
  syncedAssetRef.current = syncedAsset;
  const onActiveAssetChangeRef = useRef(onActiveAssetChange);
  onActiveAssetChangeRef.current = onActiveAssetChange;

  const [catalog, setCatalog] = useState<WyckoffCatalogItem[]>([]);
  const [presets, setPresets] = useState<WyckoffPresetSummary[]>([]);
  const [currentAsset, setCurrentAsset] = useState<WyckoffCurrentAsset>(() => ({
    ...INITIAL_ASSET,
    symbol: syncedAsset.ticker || INITIAL_ASSET.symbol,
    name: syncedAsset.name || syncedAsset.ticker || INITIAL_ASSET.name,
    exchange: syncedAsset.exchange || INITIAL_ASSET.exchange,
    currency: syncedAsset.currency || INITIAL_ASSET.currency,
  }));
  const [symbolInput, setSymbolInput] = useState(syncedAsset.ticker || 'BTCUSDT');
  const [timeframe, setTimeframe] = useState(() => {
    const upper = (syncedAsset.ticker || '').toUpperCase();
    return (upper.endsWith('USDT') || upper.endsWith('BUSD')) && !upper.includes('-') ? '4h' : '1d';
  });
  const [visibleCandles, setVisibleCandles] = useState<WyckoffCandle[]>([]);
  const [isLoading, setIsLoading] = useState(false);

  // Chart & overlays
  const [chartTheme, setChartTheme] = useState<'dark' | 'light'>('dark');
  const [overlays, setOverlays] = useState<WyckoffOverlaysState>({
    volumeProfile: true,
    weisWave: true,
    vwap: false,
    vsaSignals: true,
    bogomazov: false,
    sot: false,
    cleanLevelsOnly: false,
  });
  const [weisSensitivity, setWeisSensitivity] = useState(1.6);
  const [vwapMode, setVwapMode] = useState<VwapMode>('weekly');

  // Drawing tools
  const [activeTool, setActiveTool] = useState<WyckoffDrawingTool>('cursor');
  const [activeEventTag, setActiveEventTag] = useState('Spring #2');
  const [activePhaseTag, setActivePhaseTag] = useState('Fase A');
  const [drawings, setDrawings] = useState<WyckoffDrawing[]>([]);
  const [suggestedLoaded, setSuggestedLoaded] = useState(false);

  // Right panel & methodology state
  const [rightTab, setRightTab] = useState<RightPanelTab>('context');
  const [context, setContext] = useState<WyckoffContextState>(DEFAULT_CONTEXT);
  const [userPosition, setUserPosition] = useState<UserPositionState>('NONE');
  const [lastAnalysisMode, setLastAnalysisMode] = useState<'auto' | 'guided'>('auto');
  const [copilotResult, setCopilotResult] = useState<AutoAnalyzeResult | null>(null);
  const [autoReplayCopilot, setAutoReplayCopilot] = useState(false);

  // Trade calculator
  const [tradeInputs, setTradeInputs] = useState<TradeCalcInputs>(DEFAULT_TRADE_INPUTS);
  const [tradeOverlayActive, setTradeOverlayActive] = useState(false);

  // Persistence
  const [journal, setJournal] = useState<WyckoffJournalEntry[]>([]);
  const [workspaces, setWorkspaces] = useState<WyckoffWorkspaceSummary[]>([]);
  const [driveConnected, setDriveConnected] = useState(false);

  // Live auto-refresh & Bar Replay
  const [autoRefreshOn, setAutoRefreshOn] = useState(true);
  const [replayActive, setReplayActive] = useState(false);
  const [replayIndex, setReplayIndex] = useState(0);
  const [replayPlaying, setReplayPlaying] = useState(false);
  const [replaySpeedMs, setReplaySpeedMs] = useState(500);

  // Readout & Toast
  const [ohlcvReadout, setOhlcvReadout] = useState('O: —  H: —  L: —  C: —  Vol: —');
  const [toastMsg, setToastMsg] = useState<string | null>(null);

  const portalWin = usePortalWindow();
  const chartPopout = useDetachableWindow({
    windowName: 'meridian-popout-wyckoff',
    title: `Meridian Wyckoff — Wyckoff Studio · ${currentAsset.symbol} (${currentAsset.timeframe})`,
    defaultWidth: 1320,
    defaultHeight: 860,
  });
  const effectivePopupWindow = chartPopout.popupWindow ?? portalWin;
  const effectiveActive = isActive || chartPopout.isDetached;

  // Modals
  const [assetModalOpen, setAssetModalOpen] = useState(false);
  const [pnfModalOpen, setPnfModalOpen] = useState(false);
  const [refModalOpen, setRefModalOpen] = useState(false);

  // Ayuda dinámica (hover sobre etiquetas/elementos del gráfico) + Informe completo
  const [dynamicHelpEnabled, setDynamicHelpEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('meridian_wyckoff_dynamic_help');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [fullGuideModalOpen, setFullGuideModalOpen] = useState(false);
  const [fullGuideFocusId, setFullGuideFocusId] = useState<string | null>(null);
  const [canvasHoverCard, setCanvasHoverCard] = useState<{
    hitId: string;
    descriptor: WyckoffHoverDescriptor;
    anchor: { x: number; y: number };
  } | null>(null);

  const dynamicHelpRef = useRef(dynamicHelpEnabled);
  dynamicHelpRef.current = dynamicHelpEnabled;
  const hoverOpenTimerRef = useRef<number | null>(null);
  const hoverCloseTimerRef = useRef<number | null>(null);
  const hoveringHelpCardRef = useRef(false);
  const dismissedHitIdRef = useRef<string | null>(null);
  const activeHoverHitIdRef = useRef<string | null>(null);
  activeHoverHitIdRef.current = canvasHoverCard?.hitId || null;

  const activeGuide = useMemo(
    () => (activeGuideId ? getWyckoffGuideById(activeGuideId) || null : null),
    [activeGuideId]
  );

  const handleOpenFullDocument = useCallback((focusId?: string) => {
    setFullGuideFocusId(focusId || null);
    setFullGuideModalOpen(true);
  }, []);

  const clearCanvasHoverTimers = useCallback(() => {
    if (hoverOpenTimerRef.current !== null) {
      window.clearTimeout(hoverOpenTimerRef.current);
      hoverOpenTimerRef.current = null;
    }
    if (hoverCloseTimerRef.current !== null) {
      window.clearTimeout(hoverCloseTimerRef.current);
      hoverCloseTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    try {
      window.localStorage.setItem('meridian_wyckoff_dynamic_help', String(dynamicHelpEnabled));
    } catch {
      // ignore storage errors
    }
    if (!dynamicHelpEnabled) {
      clearCanvasHoverTimers();
      setCanvasHoverCard(null);
    }
  }, [dynamicHelpEnabled, clearCanvasHoverTimers]);

  useEffect(() => () => clearCanvasHoverTimers(), [clearCanvasHoverTimers]);

  const handleCanvasHoverHit = useCallback(
    (hit: WyckoffChartHoverHit | null) => {
      if (!dynamicHelpRef.current) {
        clearCanvasHoverTimers();
        setCanvasHoverCard(null);
        return;
      }

      if (!hit) {
        dismissedHitIdRef.current = null;
        if (hoverOpenTimerRef.current !== null) {
          window.clearTimeout(hoverOpenTimerRef.current);
          hoverOpenTimerRef.current = null;
        }
        if (!hoveringHelpCardRef.current) {
          if (hoverCloseTimerRef.current !== null) {
            window.clearTimeout(hoverCloseTimerRef.current);
          }
          hoverCloseTimerRef.current = window.setTimeout(() => {
            if (!hoveringHelpCardRef.current) {
              setCanvasHoverCard(null);
            }
          }, 340);
        }
        return;
      }

      if (dismissedHitIdRef.current === hit.id) return;

      if (hoverCloseTimerRef.current !== null) {
        window.clearTimeout(hoverCloseTimerRef.current);
        hoverCloseTimerRef.current = null;
      }

      // Si ya estamos mostrando este mismo elemento, mantener la ventana fija para poder pulsar el botón cómodamente
      if (activeHoverHitIdRef.current === hit.id) {
        return;
      }

      if (hoverOpenTimerRef.current !== null) {
        window.clearTimeout(hoverOpenTimerRef.current);
      }
      hoverOpenTimerRef.current = window.setTimeout(() => {
        if (!dynamicHelpRef.current) return;
        const descriptor = resolveWyckoffHoverHelp(hit.kind, hit.rawTag);
        setCanvasHoverCard({
          hitId: hit.id,
          descriptor,
          anchor: { x: hit.clientX, y: hit.clientY },
        });
      }, 150);
    },
    [clearCanvasHoverTimers]
  );

  const handleCanvasHoverHitRef = useRef(handleCanvasHoverHit);
  handleCanvasHoverHitRef.current = handleCanvasHoverHit;

  // Refs for fresh state inside chart callbacks
  const assetRef = useRef(currentAsset);
  assetRef.current = currentAsset;
  const contextRef = useRef(context);
  contextRef.current = context;
  const userPosRef = useRef(userPosition);
  userPosRef.current = userPosition;
  const lastModeRef = useRef(lastAnalysisMode);
  lastModeRef.current = lastAnalysisMode;
  const autoReplayRef = useRef(autoReplayCopilot);
  autoReplayRef.current = autoReplayCopilot;
  const replayActiveRef = useRef(replayActive);
  replayActiveRef.current = replayActive;

  const showToast = useCallback((message: string) => {
    setToastMsg(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMsg(null), 3400);
  }, []);

  const refreshJournalAndWorkspaces = useCallback(async () => {
    try {
      const [jRes, wRes] = await Promise.all([
        fetch('/api/wyckoff/journal'),
        fetch('/api/wyckoff/workspaces'),
      ]);
      if (jRes.ok) {
        const jData = (await jRes.json()) as {
          trades?: WyckoffJournalEntry[];
          driveConnected?: boolean;
        };
        setJournal(jData.trades || []);
        if (jData.driveConnected !== undefined) setDriveConnected(Boolean(jData.driveConnected));
      }
      if (wRes.ok) {
        const wData = (await wRes.json()) as {
          workspaces?: WyckoffWorkspaceSummary[];
          driveConnected?: boolean;
        };
        setWorkspaces(wData.workspaces || []);
        if (wData.driveConnected !== undefined) setDriveConnected(Boolean(wData.driveConnected));
      }
    } catch {
      // Ignore transient errors
    }
  }, []);

  // Recompute range footprints & auto-sync clues 5 & 6 when drawings or candles change
  const activeRange = useMemo(() => {
    for (let i = drawings.length - 1; i >= 0; i--) {
      const d = drawings[i];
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
  }, [drawings]);

  const rangeFootprints: RangeFootprints | null = useMemo(() => {
    if (!activeRange || !chartRef.current || !visibleCandles.length) return null;
    return evaluateRangeFootprints(visibleCandles, activeRange, chartRef.current.weis);
  }, [activeRange, visibleCandles, weisSensitivity]);

  // Sync chart theme, overlays, tools, trade overlay
  useEffect(() => {
    chartRef.current?.setTheme(chartTheme);
  }, [chartTheme]);

  useEffect(() => {
    chartRef.current?.setOverlays(overlays);
  }, [overlays]);

  useEffect(() => {
    chartRef.current?.setWeisSensitivity(weisSensitivity);
  }, [weisSensitivity]);

  useEffect(() => {
    chartRef.current?.setVwapMode(vwapMode);
  }, [vwapMode]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.activeTool = activeTool;
    chartRef.current.draft = null;
    chartRef.current.render();
  }, [activeTool]);

  useEffect(() => {
    if (chartRef.current) chartRef.current.activeEventTag = activeEventTag;
  }, [activeEventTag]);

  useEffect(() => {
    if (chartRef.current) chartRef.current.activePhaseTag = activePhaseTag;
  }, [activePhaseTag]);

  useEffect(() => {
    if (!chartRef.current) return;
    chartRef.current.tradeOverlay = {
      active: tradeOverlayActive,
      dir: tradeInputs.dir,
      entry: parseFloat(tradeInputs.entry),
      sl: parseFloat(tradeInputs.sl),
      tp1: parseFloat(tradeInputs.tp1),
      tp2: parseFloat(tradeInputs.tp2),
    };
    chartRef.current.render();
  }, [
    tradeOverlayActive,
    tradeInputs.dir,
    tradeInputs.entry,
    tradeInputs.sl,
    tradeInputs.tp1,
    tradeInputs.tp2,
  ]);

  // Build suggested annotations drawings helper
  const buildSuggestedDrawings = useCallback(
    (sug: WyckoffSuggestedAnnotations, candles: WyckoffCandle[]): WyckoffDrawing[] => {
      const list: WyckoffDrawing[] = [];
      if (sug.range) {
        list.push({
          id: 'sug_range',
          type: 'range',
          startIdx: sug.range.startIdx,
          endIdx: sug.range.endIdx,
          top: sug.range.top,
          bottom: sug.range.bottom,
        });
      }
      sug.phases?.forEach((p, idx) => {
        list.push({ id: `sug_ph_${idx}`, type: 'phase', idx: p.idx, label: p.label });
      });
      sug.events?.forEach((ev, idx) => {
        const c = candles[Math.min(candles.length - 1, ev.idx)];
        if (!c) return;
        list.push({
          id: `sug_ev_${idx}`,
          type: 'event',
          idx: ev.idx,
          price: ev.pos === 'high' ? c.high : c.low,
          pos: ev.pos,
          tag: ev.tag,
        });
      });
      return list;
    },
    []
  );

  // Apply asset data
  const applyAssetData = useCallback(
    async (
      data: {
        symbol: string;
        name?: string;
        exchange?: string;
        currency?: string;
        timeframe?: string;
        provider?: 'binance' | 'yahoo' | 'auto';
        decimals?: number;
        source?: string;
        category?: string;
        isLive?: boolean;
        description?: string;
        candles?: WyckoffCandle[];
        suggested_annotations?: WyckoffSuggestedAnnotations;
      },
      workspaceKey: string,
      loadSuggestedByDefault = false,
      preserveView = false,
      notifyParent = true
    ) => {
      if (replayActiveRef.current && !preserveView) {
        setReplayActive(false);
        setReplayPlaying(false);
        if (replayTimerRef.current) clearInterval(replayTimerRef.current);
      }

      const candles = data.candles || [];
      fullCandlesRef.current = candles;
      const isLive = Boolean(data.isLive);
      const dec = data.decimals ?? 2;
      const tf = data.timeframe || '1d';

      const nextAsset: WyckoffCurrentAsset = {
        key: workspaceKey,
        symbol: data.symbol,
        name: data.name || data.symbol,
        exchange: data.exchange || (isLive ? data.source || 'Mercado' : 'Caso de Estudio (Libro)'),
        currency:
          data.currency ||
          (data.symbol?.endsWith('USDT')
            ? 'USDT'
            : data.symbol?.endsWith('.MC')
            ? 'EUR'
            : 'USD'),
        timeframe: tf,
        provider: data.provider || 'auto',
        decimals: dec,
        source: data.source || data.category || 'Caso de Estudio',
        isLive,
        description:
          data.description ||
          `Datos reales de ${data.name || data.symbol} (${tf}) obtenidos desde ${
            data.source || 'Mercado'
          }. Pulsa 🧠 Auto-Analizar o dibuja un Rango (▭) para anclar el Volume Profile y activar las métricas Wyckoff.`,
        suggestedAnnotations: data.suggested_annotations || null,
      };

      setCurrentAsset(nextAsset);
      setSymbolInput(nextAsset.symbol);
      if (WYCKOFF_TIMEFRAMES.some((t) => t.value === tf)) setTimeframe(tf);
      setVisibleCandles(candles);

      if (!isLive) {
        chartRef.current?.updateLiveQuote(null);
      }

      if (
        notifyParent &&
        !preserveView &&
        isSyncableWyckoffAsset(workspaceKey, nextAsset.symbol) &&
        normalizeAssetSyncKey(nextAsset.symbol) !==
          normalizeAssetSyncKey(syncedAssetRef.current.ticker)
      ) {
        onActiveAssetChangeRef.current?.({
          symbol: nextAsset.symbol,
          name: nextAsset.name,
          exchange: nextAsset.exchange,
          currency: nextAsset.currency,
          isLive: nextAsset.isLive,
          workspaceKey,
        });
      }

      if (preserveView) {
        chartRef.current?.setData(candles, dec, false);
        return;
      }

      setCopilotResult(null);
      setLastAnalysisMode('auto');
      if (chartRef.current) {
        chartRef.current.pnfTargets = [];
        chartRef.current.setData(candles, dec, true);
      }

      // Try restoring saved workspace
      let restored = false;
      try {
        const wRes = await fetch(`/api/wyckoff/workspaces?key=${encodeURIComponent(workspaceKey)}`);
        if (wRes.ok) {
          const wData = (await wRes.json()) as {
            found?: boolean;
            payload?: { drawings?: WyckoffDrawing[]; context?: WyckoffContextState };
          };
          if (wData.found && wData.payload) {
            const restoredDrawings = wData.payload.drawings || [];
            chartRef.current?.setDrawings(restoredDrawings, false);
            setDrawings(restoredDrawings);
            if (wData.payload.context) setContext(wData.payload.context);
            restored = true;
          }
        }
      } catch {
        // Ignore
      }

      if (!restored) {
        if (loadSuggestedByDefault && nextAsset.suggestedAnnotations) {
          const sugDrawings = buildSuggestedDrawings(nextAsset.suggestedAnnotations, candles);
          chartRef.current?.setDrawings(sugDrawings, false);
          setDrawings(sugDrawings);
          setSuggestedLoaded(true);
        } else {
          chartRef.current?.setDrawings([], false);
          setDrawings([]);
          setSuggestedLoaded(false);
        }
      }
    },
    [buildSuggestedDrawings]
  );

  const loadPreset = useCallback(
    async (presetId: string) => {
      setIsLoading(true);
      try {
        const res = await fetch(`/api/wyckoff/presets/${encodeURIComponent(presetId)}`);
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error cargando caso de estudio');
        await applyAssetData(data, presetId, true, false);
        showToast(`📚 Caso de estudio cargado: ${data.name}`);
      } catch (err) {
        showToast(err instanceof Error ? err.message : 'Error cargando caso');
      } finally {
        setIsLoading(false);
      }
    },
    [applyAssetData, showToast]
  );

  const loadLiveMarket = useCallback(
    async (
      symbol: string,
      interval: string,
      provider: 'binance' | 'yahoo' | 'auto' = 'auto',
      silent = false,
      suppressErrorToast = false,
      notifyParent = true
    ): Promise<boolean> => {
      if (!silent) {
        setIsLoading(true);
        showToast(`Cargando datos reales de ${symbol.toUpperCase()} (${interval})...`);
      }
      try {
        const res = await fetch(
          `/api/wyckoff/market?symbol=${encodeURIComponent(symbol)}&interval=${encodeURIComponent(
            interval
          )}&provider=${encodeURIComponent(provider)}`
        );
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Error obteniendo datos reales');
        await applyAssetData(data, `LIVE_${data.symbol}_${interval}`, false, silent, notifyParent);
        if (!silent) {
          showToast(`🟢 ${data.symbol} (${interval}) actualizado (${data.source}).`);
        }
        return true;
      } catch (err) {
        if (!suppressErrorToast) {
          showToast(err instanceof Error ? err.message : 'Error descargando datos');
        }
        return false;
      } finally {
        if (!silent) setIsLoading(false);
      }
    },
    [applyAssetData, showToast]
  );

  // Copilot runner
  const runAutoAnalyze = useCallback(
    async (
      silent = false,
      mode: 'auto' | 'guided' = 'auto',
      overridePos?: UserPositionState
    ) => {
      const chart = chartRef.current;
      const candles = chart?.candles || [];
      if (candles.length < 30) {
        if (!silent) showToast('Se necesitan al menos 30 velas visibles para analizar.');
        return;
      }

      const isGuided = mode === 'guided';
      setLastAnalysisMode(isGuided ? 'guided' : 'auto');
      const curAsset = assetRef.current;
      const curCtx = contextRef.current;
      const curPos = overridePos ?? userPosRef.current;
      const manualRange = isGuided ? chart?.getLatestRange() ?? null : null;
      const htf = isGuided
        ? htfSelectToInterval(curCtx.htf)
        : higherTimeframeFor(curAsset.timeframe);
      const htfKey = `${curAsset.symbol}_${htf}`;
      let htfCandles: WyckoffCandle[] | null = null;

      if (curAsset.isLive && !replayActiveRef.current && htf !== curAsset.timeframe) {
        if (cachedHtfRef.current.key === htfKey && cachedHtfRef.current.candles) {
          htfCandles = cachedHtfRef.current.candles;
        } else {
          if (!silent) {
            showToast(
              isGuided
                ? `Analizando ${curAsset.symbol} con tu contexto (marco ${curCtx.htf})...`
                : `Buscando parámetros óptimos de ${curAsset.symbol} + marco superior (${htf})...`
            );
          }
          try {
            const res = await fetch(
              `/api/wyckoff/market?symbol=${encodeURIComponent(
                curAsset.symbol
              )}&interval=${encodeURIComponent(htf)}&provider=${encodeURIComponent(
                curAsset.provider || 'auto'
              )}`
            );
            if (res.ok) {
              const hData = (await res.json()) as { candles?: WyckoffCandle[] };
              htfCandles = hData.candles || null;
              cachedHtfRef.current = { key: htfKey, tf: htf, candles: htfCandles };
            }
          } catch {
            // Ignore
          }
        }
      }

      const result = autoAnalyzeWyckoff(candles, {
        htfCandles,
        htfLabel: htf,
        userPosition: curPos,
        weisSensitivity: chart?.weisSensitivity ?? 1.6,
        decimals: curAsset.decimals,
        manualContext: isGuided ? curCtx : null,
        manualRange,
      });

      setCopilotResult(result);
      if (!result.ok) return;

      if (!isGuided && result.context) {
        chart?.setDrawings(result.drawings, false);
        setDrawings(result.drawings);
        setSuggestedLoaded(false);
        setContext(result.context);
      } else if (isGuided && result.context) {
        setContext((prev) => ({
          ...prev,
          scenarioPrimary: result.context?.scenarioPrimary || prev.scenarioPrimary,
          scenarioAlt: result.context?.scenarioAlt || prev.scenarioAlt,
        }));
      }

      if (result.tradePlan) {
        const showBox =
          result.verdict.action === 'ENTRAR_LARGO' || result.verdict.action === 'ENTRAR_CORTO';
        const dec = curAsset.decimals;
        const prefix = result.mode === 'guided' ? 'Copiloto (Tu contexto)' : 'Auto-Copiloto';
        setTradeInputs((prev) => ({
          ...prev,
          dir: result.tradePlan!.dir,
          setup: result.tradePlan!.setup,
          entry: result.tradePlan!.entry.toFixed(dec),
          sl: result.tradePlan!.sl.toFixed(dec),
          tp1: result.tradePlan!.tp1.toFixed(dec),
          tp2: result.tradePlan!.tp2.toFixed(dec),
          notes: `${prefix}: ${result.tradePlan!.setup} (Cerrar 50% en TP1 + Breakeven)`,
        }));
        setTradeOverlayActive(showBox);
      } else {
        setTradeOverlayActive(false);
      }

      if (!silent) {
        setRightTab('context');
        showToast(
          isGuided
            ? `🎯 Análisis con tu contexto: ${result.verdict.badge}`
            : `🧠 Auto-Análisis completado: ${result.verdict.badge}`
        );
      }
    },
    [showToast]
  );

  const runAutoAnalyzeRef = useRef(runAutoAnalyze);
  runAutoAnalyzeRef.current = runAutoAnalyze;

  // Replay helper
  const renderReplaySlice = useCallback((idx: number, resetView: boolean) => {
    const slice = fullCandlesRef.current.slice(0, idx);
    setVisibleCandles(slice);
    chartRef.current?.setData(slice, assetRef.current.decimals, resetView);
    if (autoReplayRef.current && slice.length >= 30) {
      void runAutoAnalyzeRef.current(true, lastModeRef.current || 'auto');
    }
  }, []);

  // Initialize Canvas chart once
  useEffect(() => {
    if (!canvasRef.current) return;
    const chart = new WyckoffCanvasChart(canvasRef.current, {
      onHoverCandle: (idx, c, sig, weisBar) => {
        const dec = assetRef.current.decimals;
        const tags: string[] = [];
        if (sig) {
          if (sig.sosBar) tags.push('SOSbar');
          if (sig.sowBar) tags.push('SOWbar');
          if (sig.noSupply) tags.push('No Supply');
          if (sig.noDemand) tags.push('No Demand');
          if (sig.climax) tags.push('Clímax Vol');
          if (sig.effortDivergence) tags.push('Div. E/R');
          if (sig.controlShift === 'bull') tags.push('Giro↑');
          if (sig.controlShift === 'bear') tags.push('Giro↓');
        }
        const wTxt = weisBar
          ? ` | Weis(${weisBar.dir === 'up' ? '↑' : '↓'}): ${Math.round(
              weisBar.cumVol
            ).toLocaleString('es-ES')}`
          : '';
        const tTxt = tags.length ? ` · [${tags.join(', ')}]` : '';
        setOhlcvReadout(
          `#${idx + 1}  O:${c.open.toFixed(dec)}  H:${c.high.toFixed(dec)}  L:${c.low.toFixed(
            dec
          )}  C:${c.close.toFixed(dec)}  Vol:${Math.round(c.volume).toLocaleString(
            'es-ES'
          )}${wTxt}${tTxt}`
        );
      },
      onHoverElement: (hit) => {
        handleCanvasHoverHitRef.current(hit);
      },
      onDrawingsChanged: (nextDrawings) => {
        setDrawings([...nextDrawings]);
        const latestRange = chart.getLatestRange();
        if (latestRange) {
          const stats = evaluateRangeFootprints(chart.candles, latestRange, chart.weis);
          if (stats) {
            setContext((prev) => ({
              ...prev,
              clueScores: {
                ...prev.clueScores,
                clue5: stats.volBias,
                clue6: stats.weisBias,
              },
            }));
          }
        }
      },
      onReplayCut: (idx) => {
        const clamped = Math.max(15, Math.min(fullCandlesRef.current.length - 1, idx));
        setReplayIndex(clamped);
        renderReplaySlice(clamped, true);
        showToast(`Replay posicionado en la vela ${clamped + 1}.`);
      },
    });
    chartRef.current = chart;

    return () => {
      chart.destroy();
      chartRef.current = null;
    };
  }, [renderReplaySlice, showToast]);

  // Re-attach existing chart instance seamlessly when moving between main window and floating popup
  useEffect(() => {
    const chart = chartRef.current;
    const canvas = canvasRef.current;
    if (!chart || !canvas) return;
    chart.attachCanvas(canvas);
    const rafId = requestAnimationFrame(() => chart.resize());
    return () => cancelAnimationFrame(rafId);
  }, [chartPopout.isDetached, portalWin]);

  // Initial catalog, presets, journal & initial asset load
  useEffect(() => {
    let cancelled = false;
    async function init() {
      try {
        const [catRes, preRes] = await Promise.all([
          fetch('/api/wyckoff/catalog'),
          fetch('/api/wyckoff/presets'),
        ]);
        if (cancelled) return;
        if (catRes.ok) {
          const cData = (await catRes.json()) as { assets?: WyckoffCatalogItem[] };
          setCatalog(cData.assets || []);
        }
        if (preRes.ok) {
          const pData = (await preRes.json()) as { presets?: WyckoffPresetSummary[] };
          setPresets(pData.presets || []);
        }
        await refreshJournalAndWorkspaces();

        const initialSymbol = (
          launchRequest?.symbol ||
          syncedAssetRef.current.ticker ||
          'BTCUSDT'
        ).trim();
        if (launchRequest) {
          lastLaunchIdRef.current = launchRequest.requestId;
        }
        const upper = initialSymbol.toUpperCase();
        const isBinance =
          (upper.endsWith('USDT') || upper.endsWith('BUSD') || upper.endsWith('USDC')) &&
          !upper.includes('-');
        const initialTf = launchRequest?.timeframe || (isBinance ? '4h' : '1d');
        const initialProv = launchRequest?.provider || (isBinance ? 'binance' : 'auto');

        initializedRef.current = true;
        const okLive = await loadLiveMarket(
          initialSymbol,
          initialTf,
          initialProv,
          false,
          true,
          false
        );
        if (!okLive && !cancelled) {
          await loadPreset('PRESET_BTC_ACC');
          showToast(
            'Sin conexión a datos en vivo: cargado caso de estudio offline. Pulsa "Live" al reconectar.'
          );
        }
      } catch {
        // Ignore
      }
    }
    void init();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // React to launchRequest from Meridian (explicit button)
  useEffect(() => {
    if (!launchRequest || launchRequest.requestId === lastLaunchIdRef.current) return;
    lastLaunchIdRef.current = launchRequest.requestId;
    const upper = launchRequest.symbol.toUpperCase();
    const isBinance =
      (upper.endsWith('USDT') || upper.endsWith('BUSD') || upper.endsWith('USDC')) &&
      !upper.includes('-');
    const tf = launchRequest.timeframe || (isBinance ? '4h' : '1d');
    const prov = launchRequest.provider || (isBinance ? 'binance' : 'auto');
    void loadLiveMarket(launchRequest.symbol, tf, prov, false, false, false);
  }, [launchRequest, loadLiveMarket]);

  // Bidirectional sync: when user changes asset in Terminal (or any Meridian tab)
  // and switches to Wyckoff Studio (or keeps its chart detached), automatically load that exact asset.
  useEffect(() => {
    if (!initializedRef.current || !effectiveActive) return;
    const targetTicker = (syncedAsset.ticker || '').trim();
    if (!targetTicker) return;
    if (normalizeAssetSyncKey(targetTicker) === normalizeAssetSyncKey(assetRef.current.symbol)) {
      return;
    }
    const upper = targetTicker.toUpperCase();
    const isBinance =
      (upper.endsWith('USDT') || upper.endsWith('BUSD') || upper.endsWith('USDC')) &&
      !upper.includes('-');
    const tf = isBinance ? '4h' : '1d';
    const prov = isBinance ? 'binance' : 'auto';
    void loadLiveMarket(targetTicker, tf, prov, false, false, false);
  }, [effectiveActive, syncedAsset.ticker, loadLiveMarket]);

  const activeLiveQuote = useMemo(() => {
    if (!currentAsset.isLive || replayActive || !autoRefreshOn || !isLiveStreaming) return null;
    if (!sharedLiveQuote || !isSameSyncedAsset(sharedLiveQuote.symbol, currentAsset.symbol)) {
      return null;
    }
    return sharedLiveQuote;
  }, [currentAsset.isLive, currentAsset.symbol, replayActive, autoRefreshOn, isLiveStreaming, sharedLiveQuote]);

  // Synchronize live tick & Bid/Ask directly onto Wyckoff canvas in real time
  useEffect(() => {
    if (!activeLiveQuote) {
      chartRef.current?.updateLiveQuote(null);
      return;
    }
    if (fullCandlesRef.current.length > 0) {
      fullCandlesRef.current = applyLiveQuoteToLastCandle(
        fullCandlesRef.current,
        activeLiveQuote.price
      );
    }
    chartRef.current?.updateLiveQuote(activeLiveQuote);
  }, [activeLiveQuote]);

  // Auto-refresh interval (30s)
  useEffect(() => {
    if (autoRefreshTimerRef.current) clearInterval(autoRefreshTimerRef.current);
    if (!autoRefreshOn || !effectiveActive) return;
    autoRefreshTimerRef.current = setInterval(() => {
      const a = assetRef.current;
      if (a.isLive && !replayActiveRef.current) {
        void loadLiveMarket(a.symbol, a.timeframe, a.provider, true, true);
      }
    }, 30000);
    return () => {
      if (autoRefreshTimerRef.current) clearInterval(autoRefreshTimerRef.current);
    };
  }, [autoRefreshOn, effectiveActive, loadLiveMarket]);

  // Replay playback timer
  useEffect(() => {
    if (replayTimerRef.current) clearInterval(replayTimerRef.current);
    if (!replayActive || !replayPlaying) return;
    replayTimerRef.current = setInterval(() => {
      setReplayIndex((prev) => {
        const next = Math.min(fullCandlesRef.current.length, prev + 1);
        renderReplaySlice(next, false);
        if (next >= fullCandlesRef.current.length) setReplayPlaying(false);
        return next;
      });
    }, replaySpeedMs);
    return () => {
      if (replayTimerRef.current) clearInterval(replayTimerRef.current);
    };
  }, [replayActive, replayPlaying, replaySpeedMs, renderReplaySlice]);

  // Keyboard shortcuts (main window + detached popup window)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const targetTag = (e.target as HTMLElement | null)?.tagName || '';
      const activeTag = (document.activeElement as HTMLElement | null)?.tagName || '';
      if (
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(targetTag) ||
        ['INPUT', 'TEXTAREA', 'SELECT'].includes(activeTag)
      ) {
        return;
      }
      if (e.key === 'Escape') {
        setActiveTool('cursor');
        setAssetModalOpen(false);
        setPnfModalOpen(false);
        setRefModalOpen(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        chartRef.current?.undoDrawing();
      } else if (replayActive && e.key === 'ArrowRight') {
        e.preventDefault();
        setReplayIndex((prev) => {
          const next = Math.min(fullCandlesRef.current.length, prev + 1);
          renderReplaySlice(next, false);
          return next;
        });
      } else if (replayActive && e.key === 'ArrowLeft') {
        e.preventDefault();
        setReplayIndex((prev) => {
          const next = Math.max(15, prev - 1);
          renderReplaySlice(next, false);
          return next;
        });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    const popWin = effectivePopupWindow;
    if (popWin && !popWin.closed) {
      popWin.addEventListener('keydown', onKeyDown);
    }
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      if (popWin && !popWin.closed) {
        popWin.removeEventListener('keydown', onKeyDown);
      }
    };
  }, [replayActive, renderReplaySlice, effectivePopupWindow]);

  // Actions
  const handleCsvUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    try {
      const res = await fetch('/api/wyckoff/upload-csv', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ csv: text, filename: file.name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error leyendo CSV');
      await applyAssetData(data, `CSV_${data.symbol}`, false, false);
      showToast(`CSV "${file.name}" cargado (${data.candles.length} velas).`);
    } catch (err) {
      showToast(`Error CSV: ${err instanceof Error ? err.message : 'Error desconocido'}`);
    }
    e.target.value = '';
  };

  const handleToggleSuggested = () => {
    const sug = currentAsset.suggestedAnnotations;
    if (!sug) {
      showToast(
        'Estás en un activo real: usa 🧠 Auto-Analizar o las herramientas de la barra izquierda.'
      );
      return;
    }
    if (suggestedLoaded) {
      chartRef.current?.setDrawings([], false);
      setDrawings([]);
      setSuggestedLoaded(false);
      showToast('Etiquetas didácticas ocultadas. ¡Practica tu propio análisis!');
      return;
    }
    const list = buildSuggestedDrawings(sug, fullCandlesRef.current);
    chartRef.current?.setDrawings(list, false);
    setDrawings(list);
    setSuggestedLoaded(true);
    showToast('Etiquetado Wyckoff del libro cargado (pulsa ✨ de nuevo para ocultarlo).');
  };

  const handleEnterReplay = () => {
    if (fullCandlesRef.current.length < 30) {
      showToast('Se necesitan al menos 30 velas para iniciar Bar Replay.');
      return;
    }
    const startIdx = Math.floor(fullCandlesRef.current.length * 0.55);
    setReplayActive(true);
    setReplayPlaying(false);
    setReplayIndex(startIdx);
    renderReplaySlice(startIdx, true);
    showToast('Modo Replay activado: avanza vela a vela con ⏭ o flecha →.');
  };

  const handleExitReplay = () => {
    setReplayActive(false);
    setReplayPlaying(false);
    if (replayTimerRef.current) clearInterval(replayTimerRef.current);
    setVisibleCandles(fullCandlesRef.current);
    chartRef.current?.setData(fullCandlesRef.current, currentAsset.decimals, true);
  };

  const handleAutoFillTrade = () => {
    const chart = chartRef.current;
    if (!chart || !chart.candles.length) return;
    const last = chart.candles[chart.candles.length - 1];
    const atr = chart.analysis.atr[chart.candles.length - 1] || last.close * 0.015;
    const range = chart.getLatestRange();
    const dec = currentAsset.decimals;
    const entryP = last.close;
    let slP: number;
    let tp1P: number;
    let tp2P: number;

    if (tradeInputs.dir === 'LARGO') {
      slP = range ? Math.min(entryP - atr * 1.2, range.bottom - atr * 0.35) : entryP - atr * 1.5;
      const risk = Math.max(atr * 0.5, entryP - slP);
      tp1P = range && range.top > entryP + risk * 0.8 ? range.top : entryP + risk * 2;
      tp2P = entryP + risk * 3.5;
    } else {
      slP = range ? Math.max(entryP + atr * 1.2, range.top + atr * 0.35) : entryP + atr * 1.5;
      const risk = Math.max(atr * 0.5, slP - entryP);
      tp1P = range && range.bottom < entryP - risk * 0.8 ? range.bottom : entryP - risk * 2;
      tp2P = entryP - risk * 3.5;
    }

    setTradeInputs((prev) => ({
      ...prev,
      entry: entryP.toFixed(dec),
      sl: slP.toFixed(dec),
      tp1: tp1P.toFixed(dec),
      tp2: tp2P.toFixed(dec),
    }));
    setTradeOverlayActive(true);
  };

  const computeTradeSummary = () => {
    const entry = parseFloat(tradeInputs.entry);
    const sl = parseFloat(tradeInputs.sl);
    const tp1 = parseFloat(tradeInputs.tp1);
    const tp2 = parseFloat(tradeInputs.tp2);
    const partialPct = Math.max(0, Math.min(100, tradeInputs.partialPct || 50));
    const pointVal = tradeInputs.pointVal || 1;
    const riskMoney = (tradeInputs.capital || 0) * ((tradeInputs.riskPct || 0) / 100);
    const stopDist = Number.isFinite(entry) && Number.isFinite(sl) ? Math.abs(entry - sl) : 0;
    const positionSize = stopDist > 0 ? riskMoney / (stopDist * pointVal) : 0;
    const sign = tradeInputs.dir === 'LARGO' ? 1 : -1;
    const distTP1 = Number.isFinite(entry) && Number.isFinite(tp1) ? (tp1 - entry) * sign : 0;
    const distTP2 = Number.isFinite(entry) && Number.isFinite(tp2) ? (tp2 - entry) * sign : distTP1;
    const rr1 = stopDist > 0 ? distTP1 / stopDist : 0;
    const rr2 = stopDist > 0 ? distTP2 / stopDist : 0;
    const rrRatio = Number((rr1 * (partialPct / 100) + rr2 * (1 - partialPct / 100)).toFixed(2));
    return { entry, sl, tp1, tp2, rrRatio, riskMoney, positionSize };
  };

  const handleLogTrade = async () => {
    const calc = computeTradeSummary();
    if (!Number.isFinite(calc.entry) || !Number.isFinite(calc.sl)) {
      showToast('Introduce al menos Entrada y Stop Loss (o pulsa "Sugerir desde gráfico").');
      return;
    }
    const res = await fetch('/api/wyckoff/journal', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        symbol: currentAsset.symbol,
        timeframe: currentAsset.timeframe,
        direction: tradeInputs.dir,
        phase: `Fase ${context.phase}`,
        setup: tradeInputs.setup,
        entry: calc.entry,
        stop_loss: calc.sl,
        tp1: Number.isFinite(calc.tp1) ? calc.tp1 : 0,
        tp2: Number.isFinite(calc.tp2) ? calc.tp2 : 0,
        rr_ratio: calc.rrRatio,
        risk_pct: tradeInputs.riskPct,
        position_size: Number(calc.positionSize.toFixed(4)),
        notes: tradeInputs.notes,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { driveSynced?: boolean };
      showToast(
        data.driveSynced
          ? 'Plan registrado en Diario y sincronizado con Google Drive.'
          : 'Plan de operación registrado en el Diario Wyckoff.'
      );
      await refreshJournalAndWorkspaces();
    }
  };

  const handleSaveWorkspace = async () => {
    if (!currentAsset.key) return;
    const payload = {
      meta: {
        name: currentAsset.name,
        exchange: currentAsset.exchange,
        currency: currentAsset.currency,
        provider: currentAsset.provider,
        source: currentAsset.source,
      },
      drawings,
      context,
    };
    const res = await fetch('/api/wyckoff/workspaces', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        key: currentAsset.key,
        symbol: currentAsset.symbol,
        timeframe: currentAsset.timeframe,
        payload,
      }),
    });
    if (res.ok) {
      const data = (await res.json()) as { driveSynced?: boolean };
      showToast(
        data.driveSynced
          ? `Análisis de ${currentAsset.symbol} (${currentAsset.timeframe}) guardado y sincronizado en Drive.`
          : `Análisis de ${currentAsset.symbol} (${currentAsset.timeframe}) guardado.`
      );
      await refreshJournalAndWorkspaces();
    }
  };

  const handleExportPdf = () => {
    if (!chartRef.current || !chartRef.current.candles.length) {
      showToast('No hay datos cargados para generar el informe PDF.');
      return;
    }
    chartRef.current.render();
    exportWyckoffReportPDF(
      {
        asset: currentAsset,
        candles: chartRef.current.candles,
        chart: chartRef.current,
        context,
        tradeInputs,
        tradeComputed: computeTradeSummary(),
        copilotResult,
        userPosition,
      },
      showToast
    );
  };

  const handleOpenSavedWorkspace = async (w: WyckoffWorkspaceSummary) => {
    if (w.key === currentAsset.key) {
      showToast(`Ya estás viendo el espacio guardado de ${w.symbol} (${w.timeframe}).`);
      return;
    }
    if (w.key.startsWith('PRESET_')) {
      await loadPreset(w.key);
    } else if (w.key.startsWith('CSV_')) {
      showToast(
        `El espacio ${w.symbol} pertenece a un CSV local: vuelve a importar el archivo CSV para restaurar sus dibujos.`
      );
      return;
    } else {
      await loadLiveMarket(
        w.symbol,
        w.timeframe,
        (w.provider as 'binance' | 'yahoo' | 'auto') || 'auto'
      );
    }
    setRightTab('context');
  };

  const drawingTools: Array<{ id: WyckoffDrawingTool; icon: string; label: string; title: string }> = [
    { id: 'cursor', icon: '↖', label: 'Cursor', title: 'Cursor / Navegar y seleccionar (Esc)' },
    { id: 'range', icon: '▭', label: 'Rango', title: 'Rango Horizontal (Creek / Ice + VP anclado)' },
    { id: 'channel', icon: '▱', label: 'Canal', title: 'Estructura con Pendiente (Canal)' },
    { id: 'phase', icon: '┆', label: 'Fase', title: 'Separador de Fase Wyckoff (A–E)' },
    { id: 'event', icon: '🏷', label: 'Evento', title: 'Etiquetar Evento Wyckoff' },
    { id: 'choch', icon: '⬚', label: 'CHoCH', title: 'Caja CHoCH (Cambio de Carácter)' },
    { id: 'liquidity', icon: '▤', label: 'Liquidez', title: 'Zona de Liquidez (+ / ×)' },
    { id: 'hline', icon: '―', label: 'Nivel', title: 'Nivel Horizontal (Creek, Ice, VPOC)' },
    { id: 'trendline', icon: '╱', label: 'Línea', title: 'Línea de Tendencia / SOT' },
    { id: 'scenario', icon: '⇢', label: 'Escen.', title: 'Flecha de Escenario' },
  ];

  const overlayChips: Array<{
    key: keyof WyckoffOverlaysState;
    label: string;
    title: string;
    helpKind: string;
  }> = [
    { key: 'volumeProfile', label: 'VP', title: 'Volume Profile (VPOC, VAH, VAL)', helpKind: 'volume_profile' },
    { key: 'weisWave', label: 'Weis', title: 'Indicador Weis Wave Volume', helpKind: 'weis_wave' },
    { key: 'vwap', label: 'VWAP', title: 'VWAP Institucional', helpKind: 'vwap' },
    { key: 'vsaSignals', label: 'VSA', title: 'Velas SOSbar, SOWbar, No Supply, No Demand', helpKind: 'vsa_signals' },
    { key: 'bogomazov', label: 'Giro', title: 'Giros de Control (Bogomazov)', helpKind: 'bogomazov' },
    { key: 'sot', label: 'SOT', title: 'Shortening of the Thrust (SOT)', helpKind: 'sot' },
    { key: 'cleanLevelsOnly', label: 'Solo Niveles', title: 'Limpiar vista dejando solo niveles', helpKind: 'clean_levels' },
  ];

  const eventGroups: Array<{ code: 'A' | 'B' | 'C' | 'D' | 'E' | 'CTX'; label: string }> = [
    { code: 'A', label: 'Fase A (Parada)' },
    { code: 'B', label: 'Fase B (Causa)' },
    { code: 'C', label: 'Fase C (Test/Sacudida)' },
    { code: 'D', label: 'Fase D (Rotura/Conf.)' },
    { code: 'E', label: 'Fase E (Tendencia)' },
    { code: 'CTX', label: 'Contexto Avanzado' },
  ];

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0B101B] text-slate-100">
      {/* SUB-BARRA SUPERIOR DE WYCKOFF STUDIO */}
      <div className="border-b border-slate-800 bg-[#0F1523] px-3 py-2 flex flex-wrap items-center justify-between gap-2 shrink-0">
        {/* Controles de Activo, Temporalidad, Live y CSV */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAssetModalOpen(true)}
            data-testid="wyckoff-asset-picker-btn"
            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-100 cursor-pointer"
          >
            <Search className="w-3.5 h-3.5 text-blue-400" />
            <span className="font-mono">{currentAsset.symbol}</span>
            <span className="text-slate-400">▾</span>
          </button>

          <div className="flex items-center rounded-md border border-slate-700 bg-[#0B101B] overflow-hidden">
            <input
              type="text"
              value={symbolInput}
              onChange={(e) => setSymbolInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && symbolInput.trim()) {
                  void loadLiveMarket(symbolInput.trim(), timeframe, 'auto');
                }
              }}
              placeholder="Ticker (AAPL, BTCUSDT...)"
              className="w-28 sm:w-36 px-2 py-1.5 text-xs font-mono bg-transparent text-slate-100 placeholder:text-slate-500 focus:outline-none"
            />
            <select
              value={timeframe}
              onChange={(e) => {
                const nextTf = e.target.value;
                setTimeframe(nextTf);
                const sym = symbolInput.trim() || currentAsset.symbol;
                if (sym) void loadLiveMarket(sym, nextTf, currentAsset.provider || 'auto');
              }}
              title="Temporalidad"
              className="px-1.5 py-1.5 text-xs font-mono bg-slate-900 border-l border-slate-700 text-slate-200 focus:outline-none"
            >
              {WYCKOFF_TIMEFRAMES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                if (symbolInput.trim()) void loadLiveMarket(symbolInput.trim(), timeframe, 'auto');
              }}
              disabled={isLoading}
              className="px-2.5 py-1.5 text-xs font-semibold bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white cursor-pointer"
            >
              Live
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              const next = !autoRefreshOn;
              setAutoRefreshOn(next);
              showToast(
                next
                  ? 'Actualización automática activada (cada 30s).'
                  : 'Actualización automática pausada.'
              );
            }}
            className={`inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border transition-colors cursor-pointer ${
              autoRefreshOn
                ? 'bg-emerald-500/15 border-emerald-500/50 text-emerald-300'
                : 'bg-[#0B101B] border-slate-700 text-slate-300 hover:border-slate-500'
            }`}
            title="Streaming de precio en tiempo real sincronizado (cada 3s) y velas cada 30s"
          >
            <RefreshCw className={`w-3 h-3 ${autoRefreshOn ? 'animate-spin' : ''}`} />
            <span>{autoRefreshOn ? 'Live 3s' : 'Live Off'}</span>
          </button>

          <label
            className="inline-flex items-center gap-1 px-2 py-1.5 text-[11px] font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-300 hover:border-slate-500 cursor-pointer"
            title="Importar archivo CSV OHLCV"
          >
            <FolderUp className="w-3 h-3" />
            <span>CSV</span>
            <input type="file" accept=".csv,.txt" className="hidden" onChange={handleCsvUpload} />
          </label>
        </div>

        {/* Chips de Indicadores Wyckoff */}
        <div className="flex flex-wrap items-center gap-1">
          {overlayChips.map((chip) => {
            const active = overlays[chip.key];
            return (
              <WyckoffInlineHelpPopover
                key={chip.key}
                kind={chip.helpKind}
                rawTag={chip.label}
                enabled={dynamicHelpEnabled}
                onOpenDeepDive={setActiveGuideId}
              >
                <button
                  type="button"
                  title={dynamicHelpEnabled ? undefined : chip.title}
                  onClick={() =>
                    setOverlays((prev) => ({ ...prev, [chip.key]: !prev[chip.key] }))
                  }
                  className={`px-2 py-1 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                    active
                      ? 'bg-blue-600/20 border-blue-500/60 text-blue-300'
                      : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {chip.label}
                </button>
              </WyckoffInlineHelpPopover>
            );
          })}
        </div>

        {/* Acciones de Estudio */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            data-testid="wyckoff-auto-analyze-btn"
            onClick={() => void runAutoAnalyze(false, 'auto')}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md bg-fuchsia-600 hover:bg-fuchsia-500 text-white cursor-pointer"
            title="Detecta automáticamente marco superior, rango, fases, eventos y 6 huellas"
          >
            <Brain className="w-3.5 h-3.5" />
            <span>Auto-Analizar</span>
          </button>

          <button
            type="button"
            onClick={() => (replayActive ? handleExitReplay() : handleEnterReplay())}
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
              replayActive
                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                : 'bg-[#0B101B] border-slate-700 text-slate-200 hover:border-amber-500/60'
            }`}
          >
            <Play className="w-3 h-3" />
            <span>Replay</span>
          </button>

          <button
            type="button"
            onClick={() => setPnfModalOpen(true)}
            className="px-2.5 py-1.5 text-xs font-semibold rounded-md border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-fuchsia-500/60 cursor-pointer"
            title="Gráfico de Punto y Figura y Conteo Causa/Efecto"
          >
            P&amp;F
          </button>

          {onSendToOperativa && (
            <button
              type="button"
              onClick={() => {
                const entry = parseFloat(tradeInputs.entry);
                const sl = parseFloat(tradeInputs.sl);
                const tp1 = parseFloat(tradeInputs.tp1);
                const tp2 = parseFloat(tradeInputs.tp2);
                onSendToOperativa({
                  symbol: currentAsset.symbol,
                  name: currentAsset.name,
                  currency: currentAsset.currency === 'USDT' ? 'USD' : currentAsset.currency,
                  side: tradeInputs.dir === 'CORTO' ? 'SELL' : 'BUY',
                  entry: Number.isFinite(entry) && entry > 0 ? entry : undefined,
                  sl: Number.isFinite(sl) && sl > 0 ? sl : undefined,
                  tp1: Number.isFinite(tp1) && tp1 > 0 ? tp1 : undefined,
                  tp2: Number.isFinite(tp2) && tp2 > 0 ? tp2 : undefined,
                  notes: tradeInputs.notes || `Desde Wyckoff Studio (${currentAsset.timeframe})`,
                });
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold rounded-md border border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25 cursor-pointer"
              title="Enviar activo y niveles Entrada/SL/TP a Operativa Paper Trading"
            >
              <span>Operar →</span>
            </button>
          )}

          <div className="inline-flex items-center rounded-md border border-sky-500/40 bg-sky-500/10 overflow-hidden">
            <label
              className="inline-flex items-center gap-1.5 px-2 py-1.5 text-[11px] font-mono text-slate-200 hover:bg-sky-500/15 cursor-pointer select-none border-r border-sky-500/30"
              title="Activar o desactivar la ventana de ayuda emergente al pasar el ratón por las etiquetas y elementos del gráfico"
            >
              <input
                type="checkbox"
                checked={dynamicHelpEnabled}
                onChange={(e) => setDynamicHelpEnabled(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-600 bg-[#0B101B] accent-sky-400 cursor-pointer"
              />
              <span className="hidden sm:inline">Ayuda dinámica</span>
            </label>

            <button
              type="button"
              onClick={() => handleOpenFullDocument()}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-mono font-semibold text-sky-200 hover:bg-sky-500/25 hover:text-white cursor-pointer"
              title="Abrir informe completo de la Metodología Wyckoff (Imprimir / PDF / Markdown)"
            >
              <BookOpen className="w-3.5 h-3.5 text-sky-300" />
              <span>Información</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => setRefModalOpen(true)}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-blue-500/60 cursor-pointer"
            title="Tablas y Esquemas Rápidos del Libro"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden lg:inline">Tablas</span>
          </button>

          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-blue-500/60 cursor-pointer"
            title="Exportar informe completo en PDF A4"
          >
            <FileText className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">PDF</span>
          </button>

          <button
            type="button"
            onClick={() => void handleSaveWorkspace()}
            className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium rounded-md border border-slate-700 bg-[#0B101B] text-slate-200 hover:border-emerald-500/60 cursor-pointer"
            title="Guardar análisis y sincronizar con Drive"
          >
            <Save className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            onClick={() => setChartTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            className="p-1.5 rounded-md border border-slate-700 bg-[#0B101B] text-slate-300 hover:text-white cursor-pointer"
            title="Cambiar tema del gráfico (Oscuro / Claro)"
          >
            {chartTheme === 'dark' ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
          </button>

          <DetachChartButton
            isDetached={chartPopout.isDetached}
            onDetach={chartPopout.detach}
            onReattach={chartPopout.reattach}
            accent="fuchsia"
            compact
          />
        </div>
      </div>

      {/* BARRA DE BAR REPLAY (visible solo si Replay está activo) */}
      {replayActive && (
        <div className="px-3 py-1.5 border-b border-amber-500/40 bg-amber-500/10 flex flex-wrap items-center justify-between gap-2 text-xs shrink-0">
          <div className="flex items-center gap-2">
            <span className="px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 font-bold text-[10.5px]">
              MODO REPLAY EN TIEMPO REAL
            </span>
            <span className="text-slate-300 hidden md:inline">
              &quot;Solo podemos plantear el siguiente movimiento, nunca más allá&quot; (Parte 7)
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                if (chartRef.current) chartRef.current.replayCutMode = true;
                showToast('Haz clic sobre cualquier vela del gráfico para iniciar el Replay ahí.');
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0B101B] border border-slate-700 text-slate-200 hover:border-amber-400 cursor-pointer"
            >
              <Scissors className="w-3 h-3" />
              <span>Cortar en vela</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.max(15, replayIndex - 1);
                setReplayIndex(next);
                renderReplaySlice(next, false);
              }}
              className="p-1.5 rounded bg-[#0B101B] border border-slate-700 text-slate-200 cursor-pointer"
              title="Vela anterior (←)"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setReplayPlaying((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-500 text-white font-semibold cursor-pointer"
            >
              {replayPlaying ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
              <span>{replayPlaying ? 'Pausar' : 'Reproducir'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                const next = Math.min(fullCandlesRef.current.length, replayIndex + 1);
                setReplayIndex(next);
                renderReplaySlice(next, false);
              }}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[#0B101B] border border-slate-700 text-slate-200 cursor-pointer"
              title="Siguiente vela (→)"
            >
              <SkipForward className="w-3.5 h-3.5" />
              <span>+1</span>
            </button>
            <select
              value={replaySpeedMs}
              onChange={(e) => setReplaySpeedMs(Number(e.target.value) || 500)}
              className="px-2 py-1 rounded bg-[#0B101B] border border-slate-700 text-slate-200 font-mono"
            >
              <option value={900}>0.5x</option>
              <option value={500}>1x</option>
              <option value={220}>2x</option>
              <option value={90}>5x</option>
            </select>
            <span className="font-mono text-amber-200 px-1.5">
              Vela {replayIndex} / {fullCandlesRef.current.length}
            </span>
            <button
              type="button"
              onClick={handleExitReplay}
              className="px-2.5 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-semibold cursor-pointer"
            >
              Salir Replay
            </button>
          </div>
        </div>
      )}

      {/* WORKSPACE PRINCIPAL DE 3 ZONAS */}
      <div className="flex-1 flex flex-col xl:flex-row min-h-0">
        <DetachableChartHost
          controller={chartPopout}
          moduleLabel="Wyckoff Studio"
          subtitle={`${currentAsset.symbol} · ${currentAsset.name} · ${currentAsset.timeframe}`}
          accent="fuchsia"
          placeholderClassName="flex-1 min-h-[380px] m-4"
        >
          <div className="flex-1 flex flex-col min-w-0 min-h-0">
            {chartPopout.isDetached && (
              <div className="px-3 py-1.5 border-b border-slate-800 bg-[#0F1523] flex flex-wrap items-center justify-between gap-2 shrink-0">
                <div className="flex flex-wrap items-center gap-1">
                  <select
                    value={timeframe}
                    onChange={(e) => {
                      const nextTf = e.target.value;
                      setTimeframe(nextTf);
                      const sym = symbolInput.trim() || currentAsset.symbol;
                      if (sym) void loadLiveMarket(sym, nextTf, currentAsset.provider || 'auto');
                    }}
                    title="Temporalidad"
                    className="px-2 py-1 text-[11px] font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-200 focus:outline-none"
                  >
                    {WYCKOFF_TIMEFRAMES.map((t) => (
                      <option key={t.value} value={t.value}>
                        {t.label}
                      </option>
                    ))}
                  </select>
                  {overlayChips.map((chip) => {
                    const active = overlays[chip.key];
                    return (
                      <button
                        key={chip.key}
                        type="button"
                        title={chip.title}
                        onClick={() =>
                          setOverlays((prev) => ({ ...prev, [chip.key]: !prev[chip.key] }))
                        }
                        className={`px-2 py-1 text-[10.5px] font-semibold rounded border transition-colors cursor-pointer ${
                          active
                            ? 'bg-blue-600/20 border-blue-500/60 text-blue-300'
                            : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                        }`}
                      >
                        {chip.label}
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={() => setChartTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                  className="p-1 rounded border border-slate-700 bg-[#0B101B] text-slate-300 hover:text-white cursor-pointer"
                  title="Cambiar tema del gráfico (Oscuro / Claro)"
                >
                  {chartTheme === 'dark' ? (
                    <Sun className="w-3.5 h-3.5" />
                  ) : (
                    <Moon className="w-3.5 h-3.5" />
                  )}
                </button>
              </div>
            )}
            <div className="flex-1 flex flex-col xl:flex-row min-w-0 min-h-0">
              {/* BARRA LATERAL IZQUIERDA: HERRAMIENTAS DE DIBUJO */}
              <aside className="flex xl:flex-col items-center gap-1 p-1.5 border-b xl:border-b-0 xl:border-r border-slate-800 bg-[#0F1523] overflow-x-auto xl:overflow-y-auto shrink-0 xl:w-[66px]">
          {drawingTools.map((tool) => (
            <button
              key={tool.id}
              type="button"
              title={tool.title}
              onClick={() => setActiveTool(tool.id)}
              className={`flex flex-col items-center justify-center w-12 h-11 rounded-md border text-[10px] transition-colors shrink-0 cursor-pointer ${
                activeTool === tool.id
                  ? 'bg-blue-600/25 border-blue-500 text-blue-300 font-semibold'
                  : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-100 hover:border-slate-600'
              }`}
            >
              <span className="text-sm leading-none">{tool.icon}</span>
              <span className="mt-0.5 leading-none">{tool.label}</span>
            </button>
          ))}

          <div className="w-px h-6 xl:w-8 xl:h-px bg-slate-800 my-0.5 shrink-0" />

          <button
            type="button"
            onClick={handleToggleSuggested}
            title="Cargar/Ocultar etiquetado didáctico en casos del libro"
            className={`flex flex-col items-center justify-center w-12 h-11 rounded-md border text-[10px] shrink-0 cursor-pointer ${
              suggestedLoaded
                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-amber-300'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span className="mt-0.5 leading-none">Solución</span>
          </button>

          <button
            type="button"
            onClick={() => chartRef.current?.undoDrawing()}
            title="Deshacer último dibujo (Ctrl+Z)"
            className="flex flex-col items-center justify-center w-12 h-11 rounded-md border border-slate-800 bg-[#0B101B] text-slate-400 hover:text-slate-100 text-[10px] shrink-0 cursor-pointer"
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span className="mt-0.5 leading-none">Deshacer</span>
          </button>

          <button
            type="button"
            onClick={() => {
              chartRef.current?.clearDrawings();
              setSuggestedLoaded(false);
              showToast('Dibujos y etiquetas eliminados.');
            }}
            title="Borrar todos los dibujos y etiquetas"
            className="flex flex-col items-center justify-center w-12 h-11 rounded-md border border-slate-800 bg-[#0B101B] text-slate-400 hover:text-rose-400 hover:border-rose-500/40 text-[10px] shrink-0 cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span className="mt-0.5 leading-none">Borrar</span>
          </button>
        </aside>

        {/* ÁREA CENTRAL DEL GRÁFICO */}
        <main className="flex-1 min-w-0 flex flex-col min-h-[540px] xl:min-h-0">
          {/* Cabecera del gráfico + Favoritos rápidos + Selectores inline */}
          <div className="px-3 py-1.5 border-b border-slate-800 bg-[#0F1523]/70 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <strong className="text-xs font-display text-slate-100 truncate">
                {currentAsset.name} · {currentAsset.timeframe}
              </strong>
              {activeLiveQuote && (
                <span
                  data-testid="wyckoff-live-price-pill"
                  className="inline-flex items-center gap-2 rounded border border-slate-700/80 bg-[#0B101B] px-2 py-0.5 text-[10.5px] font-mono tabular-nums"
                  title="Precio y Bid/Ask sincronizados en tiempo real con Terminal y Operativa"
                >
                  <span className="inline-flex items-center gap-1 text-white font-bold">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                    {activeLiveQuote.price.toFixed(currentAsset.decimals)}
                  </span>
                  <span className="text-rose-300">
                    BID <strong>{activeLiveQuote.bid.toFixed(currentAsset.decimals)}</strong>
                  </span>
                  <span className="text-emerald-300">
                    ASK <strong>{activeLiveQuote.ask.toFixed(currentAsset.decimals)}</strong>
                  </span>
                  <span className="text-[9.5px] text-slate-500">
                    {activeLiveQuote.bidAskSource === 'real' ? 'L1' : 'Est.'}
                  </span>
                </span>
              )}
              <span
                className={`text-[10px] px-2 py-0.5 rounded-full font-semibold shrink-0 ${
                  currentAsset.isLive
                    ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
                    : 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                }`}
              >
                {currentAsset.isLive ? `🟢 ${currentAsset.source}` : `📚 ${currentAsset.source}`}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Barra rápida de Favoritos de Meridian */}
              <div className="hidden md:flex items-center gap-1">
                {favorites.slice(0, 5).map((fav) => (
                  <button
                    key={fav.ticker}
                    type="button"
                    onClick={() => {
                      const upper = fav.ticker.toUpperCase();
                      const isBinance =
                        (upper.endsWith('USDT') || upper.endsWith('BUSD')) && !upper.includes('-');
                      void loadLiveMarket(
                        fav.ticker,
                        isBinance ? '4h' : '1d',
                        isBinance ? 'binance' : 'auto'
                      );
                    }}
                    className={`px-2 py-0.5 text-[10.5px] font-mono rounded border transition-colors cursor-pointer ${
                      fav.ticker.toUpperCase() === currentAsset.symbol.toUpperCase() &&
                      currentAsset.isLive
                        ? 'bg-blue-600/25 border-blue-500 text-blue-200'
                        : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:text-slate-200'
                    }`}
                    title={`Cargar favorito ${fav.name || fav.ticker}`}
                  >
                    {fav.ticker}
                  </button>
                ))}
              </div>

              {activeTool === 'event' && (
                <div className="flex items-center gap-1 text-[11px]">
                  <span className="text-slate-400">Etiqueta:</span>
                  <select
                    value={activeEventTag}
                    onChange={(e) => setActiveEventTag(e.target.value)}
                    className="px-1.5 py-0.5 rounded bg-[#0B101B] border border-blue-500/60 text-slate-100 text-[11px]"
                  >
                    {eventGroups.map((g) => (
                      <optgroup key={g.code} label={g.label}>
                        {WYCKOFF_EVENTS.filter((e) => e.phase === g.code).map((ev) => (
                          <option key={ev.tag} value={ev.tag}>
                            {ev.tag} — {ev.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>
              )}

              {activeTool === 'phase' && (
                <div className="flex items-center gap-1 text-[11px]">
                  <span className="text-slate-400">Fase:</span>
                  <select
                    value={activePhaseTag}
                    onChange={(e) => setActivePhaseTag(e.target.value)}
                    className="px-1.5 py-0.5 rounded bg-[#0B101B] border border-blue-500/60 text-slate-100 text-[11px]"
                  >
                    <option value="Fase A">Fase A (Parada)</option>
                    <option value="Fase B">Fase B (Causa)</option>
                    <option value="Fase C">Fase C (Test/Sacudida)</option>
                    <option value="Fase D">Fase D (Tendencia en rango)</option>
                    <option value="Fase E">Fase E (Tendencia fuera)</option>
                  </select>
                </div>
              )}

              <div
                className="flex items-center gap-1.5 text-[10.5px] text-slate-400"
                title="Sensibilidad de las ondas de Weis (múltiplo ATR)"
              >
                <span>Weis:</span>
                <input
                  type="range"
                  min={0.8}
                  max={3.5}
                  step={0.1}
                  value={weisSensitivity}
                  onChange={(e) => setWeisSensitivity(parseFloat(e.target.value))}
                  className="w-16 accent-blue-500"
                />
                <span className="font-mono text-slate-200 w-6">
                  {weisSensitivity.toFixed(1)}
                </span>
              </div>

              <select
                value={vwapMode}
                onChange={(e) => setVwapMode(e.target.value as VwapMode)}
                className="px-1.5 py-0.5 text-[10.5px] rounded bg-[#0B101B] border border-slate-700 text-slate-200"
                title="Período del VWAP"
              >
                <option value="weekly">VWAP Sem.</option>
                <option value="monthly">VWAP Men.</option>
                <option value="session">VWAP Ses.</option>
                <option value="all">VWAP Ancl.</option>
              </select>
            </div>
          </div>

          {/* Tira OHLCV / Weis / VSA */}
          <div className="px-3 py-1 border-b border-slate-800/80 bg-[#0B101B] font-mono text-[11px] text-slate-300 truncate shrink-0">
            {ohlcvReadout}
          </div>

          {/* Canvas Multi-Panel HiDPI */}
          <div className="flex-1 relative min-h-[420px] bg-[#0B101B]">
            <canvas ref={canvasRef} className="w-full h-full block cursor-crosshair" />

            {toastMsg && (
              <div className="absolute top-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-lg bg-slate-900/95 border border-blue-500/50 text-xs text-slate-100 shadow-lg max-w-[90%] text-center">
                {toastMsg}
              </div>
            )}

            {TOOL_HINTS[activeTool] && (
              <div className="absolute bottom-8 left-3 z-10 px-3 py-1.5 rounded-md bg-slate-900/90 border border-slate-700 text-[11px] text-blue-200 shadow">
                {TOOL_HINTS[activeTool]}
              </div>
            )}
          </div>

          {/* Leyenda inferior (con ayuda dinámica al pasar el ratón) */}
          <div className="px-3 py-1.5 border-t border-slate-800 bg-[#0F1523] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-slate-400 shrink-0">
            <div className="flex flex-wrap items-center gap-3">
              {[
                { kind: 'sosbar', label: 'SOSbar', dot: 'bg-emerald-500' },
                { kind: 'sowbar', label: 'SOWbar', dot: 'bg-rose-500' },
                { kind: 'no_supply', label: 'No Supply', dot: 'bg-sky-400' },
                { kind: 'no_demand', label: 'No Demand', dot: 'bg-orange-400' },
                { kind: 'vpoc', label: 'VPOC', dot: 'bg-red-500' },
                { kind: 'vwap', label: 'VWAP', dot: 'bg-amber-400' },
                { kind: 'effort_divergence', label: 'Div. E/R', dot: 'bg-purple-500' },
              ].map((item) => (
                <WyckoffInlineHelpPopover
                  key={item.kind}
                  kind={item.kind}
                  rawTag={item.label}
                  enabled={dynamicHelpEnabled}
                  onOpenDeepDive={setActiveGuideId}
                >
                  <span
                    className={`inline-flex items-center gap-1 ${
                      dynamicHelpEnabled ? 'hover:text-sky-300 cursor-help transition-colors' : ''
                    }`}
                  >
                    <i className={`w-2 h-2 rounded-full ${item.dot} inline-block`} /> {item.label}
                  </span>
                </WyckoffInlineHelpPopover>
              ))}
            </div>
            <span className="text-slate-500">
              {dynamicHelpEnabled
                ? 'Pasa el ratón por las etiquetas del gráfico para ver ayuda · '
                : ''}
              Arrastra para mover · Rueda para zoom · Doble clic en un dibujo para eliminarlo
            </span>
          </div>
        </main>
            </div>
          </div>
        </DetachableChartHost>

        {/* PANEL DERECHO: 5 PESTAÑAS METODOLÓGICAS */}
        <WyckoffRightPanel
          activeTab={rightTab}
          onChangeTab={(tab) => {
            setRightTab(tab);
            if (tab === 'journal') void refreshJournalAndWorkspaces();
          }}
          asset={currentAsset}
          decimals={currentAsset.decimals}
          userPosition={userPosition}
          onChangeUserPosition={(pos) => {
            setUserPosition(pos);
            if ((chartRef.current?.candles.length ?? 0) >= 30) {
              void runAutoAnalyze(true, lastAnalysisMode, pos);
            }
          }}
          copilotResult={copilotResult}
          autoReplayCopilot={autoReplayCopilot}
          onToggleAutoReplayCopilot={setAutoReplayCopilot}
          onRunGuidedCopilot={() => void runAutoAnalyze(false, 'guided')}
          onApplyPlanToTradeTab={(plan: WyckoffTradePlan, mode: 'auto' | 'guided') => {
            const dec = currentAsset.decimals;
            const prefix = mode === 'guided' ? 'Copiloto (Tu contexto)' : 'Auto-Copiloto';
            setTradeInputs((prev) => ({
              ...prev,
              dir: plan.dir,
              setup: plan.setup,
              entry: plan.entry.toFixed(dec),
              sl: plan.sl.toFixed(dec),
              tp1: plan.tp1.toFixed(dec),
              tp2: plan.tp2.toFixed(dec),
              notes: `${prefix}: ${plan.setup} (Cerrar 50% en TP1 + Breakeven)`,
            }));
            setTradeOverlayActive(true);
            setRightTab('trade');
          }}
          context={context}
          onUpdateContext={(patch) => setContext((prev) => ({ ...prev, ...patch }))}
          onSetClueScore={(clueId, val) =>
            setContext((prev) => ({
              ...prev,
              clueScores: { ...prev.clueScores, [clueId]: val },
            }))
          }
          drawings={drawings}
          rangeFootprints={rangeFootprints}
          activeRange={activeRange}
          tradeInputs={tradeInputs}
          onUpdateTradeInputs={(patch) => setTradeInputs((prev) => ({ ...prev, ...patch }))}
          tradeOverlayActive={tradeOverlayActive}
          onToggleTradeOverlay={() => setTradeOverlayActive((v) => !v)}
          onAutoFillTrade={handleAutoFillTrade}
          onLogTrade={() => void handleLogTrade()}
          journal={journal}
          workspaces={workspaces}
          driveConnected={driveConnected}
          onDeleteJournal={async (id) => {
            await fetch(`/api/wyckoff/journal/${id}`, { method: 'DELETE' });
            await refreshJournalAndWorkspaces();
          }}
          onOpenWorkspace={(w) => void handleOpenSavedWorkspace(w)}
          onExportWorkspacePdf={async (w) => {
            await handleOpenSavedWorkspace(w);
            setTimeout(() => handleExportPdf(), 300);
          }}
          onDeleteWorkspace={async (key) => {
            await fetch(`/api/wyckoff/workspaces?key=${encodeURIComponent(key)}`, {
              method: 'DELETE',
            });
            showToast('Espacio de trabajo eliminado.');
            await refreshJournalAndWorkspaces();
          }}
          onOpenReferenceGuide={() => setRefModalOpen(true)}
        />
      </div>

      {/* MODALES ESPECIALIZADOS */}
      <AssetSelectorModal
        isOpen={assetModalOpen}
        onClose={() => setAssetModalOpen(false)}
        catalog={catalog}
        presets={presets}
        favorites={favorites}
        onSelectLiveAsset={(item) =>
          void loadLiveMarket(item.symbol, item.timeframe, item.provider)
        }
        onSelectPreset={(id) => void loadPreset(id)}
      />

      <PointAndFigureModal
        isOpen={pnfModalOpen}
        onClose={() => setPnfModalOpen(false)}
        candles={visibleCandles}
        decimals={currentAsset.decimals}
        onProjectTargets={(targets: PnFTargetOverlay[]) => {
          if (chartRef.current) {
            chartRef.current.pnfTargets = targets;
            chartRef.current.render();
          }
          showToast('Objetivos P&F proyectados sobre el gráfico principal.');
        }}
      />

      <ReferenceGuideModal isOpen={refModalOpen} onClose={() => setRefModalOpen(false)} />

      {/* Ventana emergente de ayuda dinámica sobre el gráfico Canvas */}
      <WyckoffFloatingHelpCard
        descriptor={dynamicHelpEnabled ? canvasHoverCard?.descriptor || null : null}
        anchor={dynamicHelpEnabled ? canvasHoverCard?.anchor || null : null}
        targetWindow={effectivePopupWindow}
        onMouseEnterCard={() => {
          hoveringHelpCardRef.current = true;
          if (hoverCloseTimerRef.current !== null) {
            window.clearTimeout(hoverCloseTimerRef.current);
            hoverCloseTimerRef.current = null;
          }
        }}
        onMouseLeaveCard={() => {
          hoveringHelpCardRef.current = false;
          if (hoverCloseTimerRef.current !== null) {
            window.clearTimeout(hoverCloseTimerRef.current);
          }
          hoverCloseTimerRef.current = window.setTimeout(() => {
            if (!hoveringHelpCardRef.current) {
              setCanvasHoverCard(null);
            }
          }, 260);
        }}
        onDismiss={() => {
          hoveringHelpCardRef.current = false;
          clearCanvasHoverTimers();
          if (canvasHoverCard) {
            dismissedHitIdRef.current = canvasHoverCard.hitId;
          }
          setCanvasHoverCard(null);
        }}
        onOpenDeepDive={(guideId) => {
          hoveringHelpCardRef.current = false;
          clearCanvasHoverTimers();
          setCanvasHoverCard(null);
          setActiveGuideId(guideId);
        }}
      />

      {/* Modal de explicación extensa y ejemplos */}
      <WyckoffDeepDiveModal
        guide={activeGuide}
        onClose={() => setActiveGuideId(null)}
        onSelectGuide={(id) => setActiveGuideId(id)}
        onOpenFullDocument={(focusId) => handleOpenFullDocument(focusId)}
      />

      {/* Informe completo de la Metodología Wyckoff (botón Información) */}
      <WyckoffMethodologyGuideModal
        open={fullGuideModalOpen}
        initialSectionId={fullGuideFocusId}
        onClose={() => setFullGuideModalOpen(false)}
      />
    </div>
  );
};
