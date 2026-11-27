import React, { useState } from 'react';
import {
  BookOpen,
  ChevronDown,
  ChevronRight,
  Cloud,
  FileText,
  FolderOpen,
  HelpCircle,
  Play,
  Plus,
  Trash2,
} from 'lucide-react';
import {
  PHASE_ROADMAPS,
  SETUP_OPTIONS,
  SETUP_RULES,
  SIX_CLUES,
} from '../engine/constants';
import type {
  AutoAnalyzeResult,
  RangeFootprints,
  TradeCalcInputs,
  UserPositionState,
  WyckoffBias,
  WyckoffContextState,
  WyckoffCurrentAsset,
  WyckoffDrawing,
  WyckoffJournalEntry,
  WyckoffPhaseLetter,
  WyckoffStructureType,
  WyckoffTradePlan,
  WyckoffWorkspaceSummary,
} from '../types';

export type RightPanelTab = 'context' | 'diagnostic' | 'trade' | 'journal' | 'help';

interface WyckoffRightPanelProps {
  activeTab: RightPanelTab;
  onChangeTab: (tab: RightPanelTab) => void;
  asset: WyckoffCurrentAsset;
  decimals: number;
  userPosition: UserPositionState;
  onChangeUserPosition: (pos: UserPositionState) => void;
  copilotResult: AutoAnalyzeResult | null;
  autoReplayCopilot: boolean;
  onToggleAutoReplayCopilot: (val: boolean) => void;
  onRunGuidedCopilot: () => void;
  onApplyPlanToTradeTab: (plan: WyckoffTradePlan, mode: 'auto' | 'guided') => void;
  context: WyckoffContextState;
  onUpdateContext: (patch: Partial<WyckoffContextState>) => void;
  onSetClueScore: (clueId: keyof WyckoffContextState['clueScores'], val: number) => void;
  drawings: WyckoffDrawing[];
  rangeFootprints: RangeFootprints | null;
  activeRange: { top: number; bottom: number } | null;
  tradeInputs: TradeCalcInputs;
  onUpdateTradeInputs: (patch: Partial<TradeCalcInputs>) => void;
  tradeOverlayActive: boolean;
  onToggleTradeOverlay: () => void;
  onAutoFillTrade: () => void;
  onLogTrade: () => void;
  journal: WyckoffJournalEntry[];
  workspaces: WyckoffWorkspaceSummary[];
  driveConnected: boolean;
  onDeleteJournal: (id: number) => void;
  onOpenWorkspace: (ws: WyckoffWorkspaceSummary) => void;
  onExportWorkspacePdf: (ws: WyckoffWorkspaceSummary) => void;
  onDeleteWorkspace: (key: string) => void;
  onOpenReferenceGuide: () => void;
}

const MiniDisclosure: React.FC<{ title: string; text: string }> = ({ title, text }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="mt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="inline-flex items-center gap-1 text-[10.5px] text-blue-400 hover:text-blue-300 cursor-pointer"
      >
        {open ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
        <span>{title}</span>
      </button>
      {open && (
        <p className="mt-1 text-[11px] text-slate-400 bg-[#0B101B] border border-slate-800/90 rounded-md p-2 leading-relaxed">
          {text}
        </p>
      )}
    </div>
  );
};

export const WyckoffRightPanel: React.FC<WyckoffRightPanelProps> = ({
  activeTab,
  onChangeTab,
  asset,
  decimals,
  userPosition,
  onChangeUserPosition,
  copilotResult,
  autoReplayCopilot,
  onToggleAutoReplayCopilot,
  onRunGuidedCopilot,
  onApplyPlanToTradeTab,
  context,
  onUpdateContext,
  onSetClueScore,
  drawings,
  rangeFootprints,
  activeRange,
  tradeInputs,
  onUpdateTradeInputs,
  tradeOverlayActive,
  onToggleTradeOverlay,
  onAutoFillTrade,
  onLogTrade,
  journal,
  workspaces,
  driveConnected,
  onDeleteJournal,
  onOpenWorkspace,
  onExportWorkspacePdf,
  onDeleteWorkspace,
  onOpenReferenceGuide,
}) => {
  // Phase proportionality calculation
  const phases = drawings
    .filter((d): d is Extract<typeof d, { type: 'phase' }> => d.type === 'phase')
    .sort((a, b) => a.idx - b.idx);
  const pA = phases.find((p) => p.label.includes('Fase A'));
  const pB = phases.find((p) => p.label.includes('Fase B'));
  const pC = phases.find((p) => p.label.includes('Fase C'));
  const pD = phases.find((p) => p.label.includes('Fase D'));

  let propStatus: { ok: boolean; text: string } | null = null;
  if (pA && pB && pC) {
    const durA = Math.max(1, pB.idx - pA.idx);
    const durB = Math.max(1, pC.idx - pB.idx);
    const durC = pD ? Math.max(1, pD.idx - pC.idx) : null;
    const ok = durB >= durA && (durC === null || durB >= durC);
    propStatus = {
      ok,
      text: ok
        ? `Proporcionalidad correcta: Fase A (${durA} v.) · Fase B (${durB} v.)${
            durC ? ` · Fase C (${durC} v.)` : ''
          }. Lista para buscar sacudida en Fase C.`
        : `Fase B corta: Fase A (${durA} v.) vs Fase B (${durB} v.). Si B < A puede indicar urgencia o falta de causa.`,
    };
  }

  // Control Meter score (-8 to +8)
  const totalScore = Object.values(context.clueScores).reduce((a, b) => a + b, 0);
  const meterPct = Math.min(50, (Math.abs(totalScore) / 8) * 50);

  // Trade calculator live metrics
  const entry = parseFloat(tradeInputs.entry);
  const sl = parseFloat(tradeInputs.sl);
  const tp1 = parseFloat(tradeInputs.tp1);
  const tp2 = parseFloat(tradeInputs.tp2);
  const partialPct = Math.max(0, Math.min(100, tradeInputs.partialPct || 50));
  const pointVal = tradeInputs.pointVal || 1;
  const riskMoney = (tradeInputs.capital || 0) * ((tradeInputs.riskPct || 0) / 100);
  const stopDist = Number.isFinite(entry) && Number.isFinite(sl) ? Math.abs(entry - sl) : 0;
  const posSize = stopDist > 0 ? riskMoney / (stopDist * pointVal) : 0;
  const sign = tradeInputs.dir === 'LARGO' ? 1 : -1;
  const distTP1 = Number.isFinite(entry) && Number.isFinite(tp1) ? (tp1 - entry) * sign : 0;
  const distTP2 = Number.isFinite(entry) && Number.isFinite(tp2) ? (tp2 - entry) * sign : distTP1;
  const rr1 = stopDist > 0 ? distTP1 / stopDist : 0;
  const rr2 = stopDist > 0 ? distTP2 / stopDist : 0;
  const blendedRR = rr1 * (partialPct / 100) + rr2 * (1 - partialPct / 100);
  const profitMoney = riskMoney * blendedRR;

  const roadmap = PHASE_ROADMAPS[context.phase] || PHASE_ROADMAPS.B;

  const verdictToneCls =
    copilotResult?.verdict.tone === 'bull'
      ? 'border-emerald-500/50 bg-emerald-500/10'
      : copilotResult?.verdict.tone === 'bear'
      ? 'border-rose-500/50 bg-rose-500/10'
      : copilotResult?.verdict.tone === 'warn'
      ? 'border-amber-500/50 bg-amber-500/10'
      : 'border-slate-700 bg-[#0B101B]';

  const tabs: Array<{ id: RightPanelTab; label: string }> = [
    { id: 'context', label: 'Contexto' },
    { id: 'diagnostic', label: '6 Huellas' },
    { id: 'trade', label: 'Operativa' },
    { id: 'journal', label: 'Diario' },
    { id: 'help', label: '❓ Ayuda' },
  ];

  return (
    <aside className="w-full xl:w-[370px] shrink-0 border-t xl:border-t-0 xl:border-l border-slate-800 bg-[#0F1523] flex flex-col min-h-0">
      {/* 5 Tabs */}
      <div className="grid grid-cols-5 border-b border-slate-800 bg-[#0B101B] shrink-0">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onChangeTab(t.id)}
            className={`py-2.5 px-1 text-[11px] font-semibold border-b-2 transition-colors truncate cursor-pointer ${
              activeTab === t.id
                ? 'border-blue-500 text-blue-400 bg-[#0F1523]'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Tab body */}
      <div className="flex-1 overflow-y-auto p-3 space-y-3">
        {/* TAB 1: CONTEXTO & COPILOTO */}
        {activeTab === 'context' && (
          <>
            <div className="rounded-lg border border-blue-500/30 bg-[#111827]/80 p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-100">🧠 Copiloto Wyckoff</span>
                <span
                  className={`text-[10px] font-mono px-2 py-0.5 rounded-full border ${
                    copilotResult?.verdict.confidence === 'ALTA'
                      ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                      : copilotResult?.verdict.confidence === 'MEDIA'
                      ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                      : 'bg-slate-800 border-slate-700 text-slate-400'
                  }`}
                >
                  {copilotResult ? `Confianza: ${copilotResult.verdict.confidence}` : 'Sin analizar'}
                </span>
              </div>

              <div
                className="grid grid-cols-3 gap-1 p-0.5 rounded-md bg-[#0B101B] border border-slate-800"
                title="Indica si ya estás dentro del activo para recibir consejos de salida/protección"
              >
                {(
                  [
                    { id: 'NONE', label: 'Sin posición' },
                    { id: 'LONG', label: 'Estoy Largo' },
                    { id: 'SHORT', label: 'Estoy Corto' },
                  ] as const
                ).map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => onChangeUserPosition(p.id)}
                    className={`py-1 text-[10.5px] font-semibold rounded transition-colors cursor-pointer ${
                      userPosition === p.id
                        ? 'bg-blue-600 text-white'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    {p.label}
                  </button>
                ))}
              </div>

              <div className={`rounded-lg border p-2.5 space-y-1.5 ${verdictToneCls}`}>
                {copilotResult ? (
                  <>
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold text-slate-50">
                        {copilotResult.verdict.badge}
                      </span>
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-800/90 text-slate-300">
                        {copilotResult.mode === 'guided'
                          ? `🎯 Tu contexto${copilotResult.usedManualRange ? ' · Tu Rango' : ''}`
                          : '🤖 Modo Automático'}
                      </span>
                    </div>
                    <p className="text-[11.5px] text-slate-200 leading-snug">
                      {copilotResult.verdict.headline}
                    </p>
                    <p className="text-[11px] text-slate-300 leading-snug">
                      <strong className="text-slate-100">Acción sugerida:</strong>{' '}
                      {copilotResult.verdict.nextStep}
                    </p>
                  </>
                ) : (
                  <>
                    <div className="text-xs font-bold text-slate-200">
                      Pulsa 🧠 Auto-Analizar o ▶ Analizar con mi contexto
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed">
                      <strong>Auto-Analizar</strong> detecta marco superior, rango, fases, eventos y 6 Huellas automáticamente. Si editas el contexto o dibujas tu propio rango, pulsa{' '}
                      <strong>Analizar con mi contexto</strong>.
                    </p>
                  </>
                )}
              </div>

              {copilotResult?.tradePlan && (
                <div className="rounded-md bg-[#0B101B] border border-slate-800 p-2.5 space-y-2">
                  <div className="text-[11px] font-bold text-slate-200">
                    Niveles propuestos ({copilotResult.tradePlan.dir} · R:R 1:
                    {copilotResult.tradePlan.rr1.toFixed(1)} / 1:
                    {copilotResult.tradePlan.rr2.toFixed(1)})
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] font-mono">
                    <span className="text-slate-300">
                      Entrada: <strong>{copilotResult.tradePlan.entry.toFixed(decimals)}</strong>
                    </span>
                    <span className="text-rose-400">
                      SL: <strong>{copilotResult.tradePlan.sl.toFixed(decimals)}</strong>
                    </span>
                    <span className="text-emerald-400">
                      TP1: <strong>{copilotResult.tradePlan.tp1.toFixed(decimals)}</strong>
                    </span>
                    <span className="text-emerald-300">
                      TP2: <strong>{copilotResult.tradePlan.tp2.toFixed(decimals)}</strong>
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onApplyPlanToTradeTab(copilotResult.tradePlan!, copilotResult.mode)
                    }
                    className="w-full py-1.5 text-[11px] font-semibold rounded border border-slate-700 bg-slate-800/60 hover:bg-slate-800 text-blue-300 cursor-pointer"
                  >
                    📐 Ajustar riesgo en Operativa
                  </button>
                </div>
              )}

              {copilotResult?.reasons && copilotResult.reasons.length > 0 && (
                <div className="rounded-md bg-[#0B101B] border border-slate-800/80 p-2.5">
                  <div className="text-[11px] font-bold text-slate-200 mb-1">
                    ¿Por qué dice esto?
                  </div>
                  <ul className="list-disc pl-4 space-y-1 text-[10.5px] text-slate-400 leading-snug">
                    {copilotResult.reasons.map((r, i) => (
                      <li key={i}>{r}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={onRunGuidedCopilot}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-[11px] font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
                >
                  <Play className="w-3 h-3" />
                  <span>Analizar con mi contexto</span>
                </button>
                <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoReplayCopilot}
                    onChange={(e) => onToggleAutoReplayCopilot(e.target.checked)}
                    className="rounded border-slate-600 bg-slate-900 accent-blue-500"
                  />
                  <span>Auto en Replay</span>
                </label>
              </div>
              <p className="text-[10px] text-slate-500">
                Asistente educativo basado en reglas del libro; no es asesoramiento financiero.
              </p>
            </div>

            {/* Contexto Multi-Temporal */}
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2.5">
              <div className="text-xs font-bold text-slate-100">
                Regla Vital: Contexto Multi-Temporal
              </div>
              <p className="text-[11px] text-slate-400">
                Operar siempre a favor de la estructura mayor (Parte 7 y 8).
              </p>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">
                    Temporalidad Mayor
                  </label>
                  <select
                    value={context.htf}
                    onChange={(e) => onUpdateContext({ htf: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    <option value="1M">Mensual</option>
                    <option value="1S">Semanal</option>
                    <option value="1D">Diario</option>
                    <option value="4H">4 Horas</option>
                    <option value="1H">1 Hora</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Sesgo Mayor</label>
                  <select
                    value={context.bias}
                    onChange={(e) => onUpdateContext({ bias: e.target.value as WyckoffBias })}
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    <option value="comprador">Comprador (Alcista)</option>
                    <option value="vendedor">Vendedor (Bajista)</option>
                    <option value="neutral">Neutral (Equilibrio)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">
                    Estructura Actual
                  </label>
                  <select
                    value={context.structure}
                    onChange={(e) =>
                      onUpdateContext({ structure: e.target.value as WyckoffStructureType })
                    }
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    <option value="acumulacion">Acumulación</option>
                    <option value="reacumulacion">Reacumulación</option>
                    <option value="distribucion">Distribución</option>
                    <option value="redistribucion">Redistribución</option>
                    <option value="tendencia_alcista">Tendencia Alcista</option>
                    <option value="tendencia_bajista">Tendencia Bajista</option>
                    <option value="aleatorio">Rango Aleatorio (No operar)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Fase Actual</label>
                  <select
                    value={context.phase}
                    onChange={(e) =>
                      onUpdateContext({ phase: e.target.value as WyckoffPhaseLetter })
                    }
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    <option value="A">Fase A — Parada</option>
                    <option value="B">Fase B — Causa</option>
                    <option value="C">Fase C — Test / Sacudida</option>
                    <option value="D">Fase D — Tendencia en rango</option>
                    <option value="E">Fase E — Tendencia fuera</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Mapa de Ruta Operativo */}
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-100">Mapa de Ruta Operativo</div>
              <div
                className={`text-[11px] p-2 rounded border-l-2 bg-[#0B101B] ${
                  context.bias === 'comprador'
                    ? 'border-emerald-500 text-emerald-200'
                    : context.bias === 'vendedor'
                    ? 'border-rose-500 text-rose-200'
                    : 'border-amber-500 text-amber-200'
                }`}
              >
                {context.bias === 'comprador'
                  ? 'Sesgo Mayor Comprador: Priorizar exclusivamente largos (acumulación / reacumulación).'
                  : context.bias === 'vendedor'
                  ? 'Sesgo Mayor Vendedor: Priorizar exclusivamente cortos (distribución / redistribución).'
                  : 'Sesgo Neutral: Esperar claridad en temporalidad superior o cambiar de activo.'}
              </div>
              <div className="text-[11.5px] font-bold text-blue-300">{roadmap.title}</div>
              <div className="space-y-1.5">
                {roadmap.steps.map((s, idx) => (
                  <div
                    key={idx}
                    className="text-[11px] text-slate-300 bg-[#0B101B] border-l-2 border-blue-500/60 px-2 py-1.5 rounded-r"
                  >
                    <strong className="text-slate-100">{s.label}</strong> {s.text}
                  </div>
                ))}
              </div>
            </div>

            {/* Proporcionalidad y Escenarios */}
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-100">
                Proporcionalidad y Escenarios
              </div>
              <div
                className={`text-[11px] p-2 rounded border ${
                  propStatus
                    ? propStatus.ok
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                      : 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-[#0B101B] border-slate-800 text-slate-400'
                }`}
              >
                {propStatus
                  ? propStatus.text
                  : 'Dibuja los separadores de Fase A, B y C en el gráfico para comprobar la proporcionalidad temporal.'}
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">
                  Escenario Principal (más probable)
                </label>
                <textarea
                  rows={2}
                  value={context.scenarioPrimary}
                  onChange={(e) => onUpdateContext({ scenarioPrimary: e.target.value })}
                  placeholder="Ej: Esperar test al Creek roto (BUEC) con bajo volumen y gatillo SOSbar..."
                  className="w-full p-2 text-[11px] rounded bg-[#0B101B] border border-slate-700 text-slate-100 placeholder:text-slate-500"
                />
              </div>
              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">
                  Escenario Alternativo (invalidación / giro)
                </label>
                <textarea
                  rows={2}
                  value={context.scenarioAlt}
                  onChange={(e) => onUpdateContext({ scenarioAlt: e.target.value })}
                  placeholder="Ej: Si reingresa al rango con SOWbar y volumen alto, tratar como potencial UTAD..."
                  className="w-full p-2 text-[11px] rounded bg-[#0B101B] border border-slate-700 text-slate-100 placeholder:text-slate-500"
                />
              </div>
            </div>

            {/* Info del Activo */}
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-1">
              <div className="text-xs font-bold text-slate-100">Información del Activo</div>
              <p className="text-[11px] text-slate-400 leading-relaxed">{asset.description}</p>
            </div>
          </>
        )}

        {/* TAB 2: 6 HUELLAS */}
        {activeTab === 'diagnostic' && (
          <>
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2.5">
              <div className="text-xs font-bold text-slate-100">
                Control del Mercado (Acumulación vs Distribución)
              </div>
              <div className="flex items-center justify-between text-[10.5px]">
                <span className="text-rose-400 font-semibold">Vendedores (Dist.)</span>
                <strong
                  className={
                    totalScore > 0
                      ? 'text-emerald-400'
                      : totalScore < 0
                      ? 'text-rose-400'
                      : 'text-slate-300'
                  }
                >
                  {totalScore > 0
                    ? `Acumulación (+${totalScore})`
                    : totalScore < 0
                    ? `Distribución (${totalScore})`
                    : 'Equilibrio (0)'}
                </strong>
                <span className="text-emerald-400 font-semibold">Compradores (Acum.)</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-800 relative overflow-hidden">
                <div
                  className="absolute top-0 bottom-0 transition-all"
                  style={{
                    left: totalScore >= 0 ? '50%' : `${50 - meterPct}%`,
                    width: `${meterPct}%`,
                    backgroundColor: totalScore >= 0 ? '#22c55e' : '#ef4444',
                  }}
                />
                <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-slate-300/70" />
              </div>

              <div className="text-[11px] bg-[#0B101B] border border-slate-800 rounded-md p-2.5 text-slate-300 space-y-1">
                {rangeFootprints && activeRange ? (
                  <>
                    <div>
                      <strong>Rango activo:</strong> {rangeFootprints.barsInRange} velas (Creek{' '}
                      <span className="font-mono">{activeRange.top.toFixed(decimals)}</span> / Ice{' '}
                      <span className="font-mono">{activeRange.bottom.toFixed(decimals)}</span>)
                    </div>
                    <div>• <strong>Huella 5 (Volumen):</strong> {rangeFootprints.volSummary}</div>
                    <div>• <strong>Huella 6 (Weis Wave):</strong> {rangeFootprints.weisSummary}</div>
                    <div>
                      • <strong>Calidad de velas:</strong> Ratio cuerpo alcista/bajista ={' '}
                      <strong>{rangeFootprints.spreadRatio.toFixed(2)}x</strong>
                    </div>
                    <div>
                      • <strong>Roturas de extremos:</strong> Arriba ({rangeFootprints.topBreaks}) · Abajo ({rangeFootprints.bottomBreaks})
                    </div>
                  </>
                ) : (
                  <span className="text-slate-400">
                    Dibuja un <strong>Rango</strong> (herramienta ▭) o pulsa <strong>🧠 Auto-Analizar</strong> para calcular automáticamente volumen, ondas Weis y balance de velas.
                  </span>
                )}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-3">
              <div className="text-xs font-bold text-slate-100">
                Las 6 Huellas del Libro (Parte 7)
              </div>
              {SIX_CLUES.map((clue) => {
                const currentVal = context.clueScores[clue.id];
                return (
                  <div key={clue.id} className="space-y-1.5 border-b border-slate-800/80 pb-2.5 last:border-b-0 last:pb-0">
                    <div className="text-[11px] font-semibold text-slate-200">{clue.title}</div>
                    <div className="grid grid-cols-3 gap-1">
                      {clue.opts.map((opt) => {
                        const selected = currentVal === opt.val;
                        const activeCls =
                          opt.tone === 'bull'
                            ? 'bg-emerald-600/25 border-emerald-500 text-emerald-200'
                            : opt.tone === 'bear'
                            ? 'bg-rose-600/25 border-rose-500 text-rose-200'
                            : 'bg-slate-700/70 border-slate-500 text-slate-100';
                        return (
                          <button
                            key={opt.label}
                            type="button"
                            onClick={() => onSetClueScore(clue.id, opt.val)}
                            className={`px-1.5 py-1.5 text-[10px] font-medium rounded border transition-colors cursor-pointer ${
                              selected
                                ? activeCls
                                : 'bg-[#0B101B] border-slate-800 text-slate-400 hover:border-slate-600'
                            }`}
                          >
                            {opt.label}
                          </button>
                        );
                      })}
                    </div>
                    <MiniDisclosure title="¿Qué evaluar aquí?" text={clue.help} />
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* TAB 3: OPERATIVA */}
        {activeTab === 'trade' && (
          <>
            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2.5">
              <div className="text-xs font-bold text-slate-100">Posición Primaria y Gatillo</div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Sentido</label>
                  <select
                    value={tradeInputs.dir}
                    onChange={(e) =>
                      onUpdateTradeInputs({
                        dir: e.target.value === 'CORTO' ? 'CORTO' : 'LARGO',
                      })
                    }
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    <option value="LARGO">LARGO (Compra)</option>
                    <option value="CORTO">CORTO (Venta)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">
                    Posición Primaria
                  </label>
                  <select
                    value={tradeInputs.setup}
                    onChange={(e) => onUpdateTradeInputs({ setup: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  >
                    {SETUP_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="text-[11px] p-2 rounded bg-[#0B101B] border border-slate-800 text-slate-300 leading-relaxed">
                {SETUP_RULES[tradeInputs.setup] || ''}
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2.5">
              <div className="text-xs font-bold text-slate-100">
                Calculadora por Riesgo Fijo &amp; Gestión Activa
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">
                    Capital Cuenta (€/$)
                  </label>
                  <input
                    type="number"
                    step={100}
                    value={tradeInputs.capital}
                    onChange={(e) => onUpdateTradeInputs({ capital: Number(e.target.value) || 0 })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">
                    Riesgo % (máx rec. 2%)
                  </label>
                  <input
                    type="number"
                    step={0.25}
                    min={0.1}
                    max={10}
                    value={tradeInputs.riskPct}
                    onChange={(e) => onUpdateTradeInputs({ riskPct: Number(e.target.value) || 1 })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
              </div>

              {tradeInputs.riskPct > 2 && (
                <div className="text-[11px] p-2 rounded bg-amber-500/15 border border-amber-500/40 text-amber-200">
                  ⚠ El libro recomienda no superar el 2% de riesgo por operación (Parte 8, p. 266).
                </div>
              )}

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Entrada</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeInputs.entry}
                    onChange={(e) => onUpdateTradeInputs({ entry: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Stop Loss</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeInputs.sl}
                    onChange={(e) => onUpdateTradeInputs({ sl: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Take Profit 1</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeInputs.tp1}
                    onChange={(e) => onUpdateTradeInputs({ tp1: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Take Profit 2</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeInputs.tp2}
                    onChange={(e) => onUpdateTradeInputs({ tp2: e.target.value })}
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Cierre TP1 (%)</label>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={10}
                    value={tradeInputs.partialPct}
                    onChange={(e) =>
                      onUpdateTradeInputs({ partialPct: Number(e.target.value) || 0 })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
                <div>
                  <label className="block text-[10.5px] text-slate-400 mb-1">Valor Punto</label>
                  <input
                    type="number"
                    step="any"
                    value={tradeInputs.pointVal}
                    onChange={(e) =>
                      onUpdateTradeInputs({ pointVal: Number(e.target.value) || 1 })
                    }
                    className="w-full px-2 py-1.5 text-xs font-mono rounded bg-[#0B101B] border border-slate-700 text-slate-100"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={onAutoFillTrade}
                  className="py-1.5 px-2 text-[11px] font-semibold rounded border border-slate-700 bg-[#0B101B] hover:border-blue-500 text-slate-200 cursor-pointer"
                >
                  ⚡ Sugerir desde gráfico
                </button>
                <button
                  type="button"
                  onClick={onToggleTradeOverlay}
                  className={`py-1.5 px-2 text-[11px] font-semibold rounded border transition-colors cursor-pointer ${
                    tradeOverlayActive
                      ? 'bg-blue-600 border-blue-500 text-white'
                      : 'bg-[#0B101B] border-slate-700 text-slate-200 hover:border-blue-500'
                  }`}
                >
                  {tradeOverlayActive ? '🙈 Ocultar en gráfico' : '👁 Mostrar en gráfico'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="p-2 rounded bg-[#0B101B] border border-slate-800">
                  <div className="text-[10px] text-slate-400">Riesgo Monetario</div>
                  <div className="font-mono text-xs font-bold text-rose-400">
                    -{riskMoney.toFixed(2)}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#0B101B] border border-slate-800">
                  <div className="text-[10px] text-slate-400">Tamaño Posición</div>
                  <div className="font-mono text-xs font-bold text-slate-100">
                    {posSize > 0 ? `${posSize.toFixed(3)} u.` : '—'}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#0B101B] border border-slate-800">
                  <div className="text-[10px] text-slate-400">Ratio R:R (TP1 / TP2)</div>
                  <div className="font-mono text-xs font-bold text-slate-100">
                    1:{rr1.toFixed(2)} / 1:{rr2.toFixed(2)}
                  </div>
                </div>
                <div className="p-2 rounded bg-[#0B101B] border border-slate-800">
                  <div className="text-[10px] text-slate-400">
                    Beneficio Est. ({partialPct}%/{100 - partialPct}%)
                  </div>
                  <div className="font-mono text-xs font-bold text-emerald-400">
                    +{profitMoney.toFixed(2)}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] text-slate-400 mb-1">
                  Notas de Gestión (Breakeven, Piramidar)
                </label>
                <input
                  type="text"
                  value={tradeInputs.notes}
                  onChange={(e) => onUpdateTradeInputs({ notes: e.target.value })}
                  placeholder="Ej: Cerrar 50% en TP1 (Creek/VPOC) y mover SL a Breakeven +1"
                  className="w-full px-2.5 py-1.5 text-xs rounded bg-[#0B101B] border border-slate-700 text-slate-100 placeholder:text-slate-500"
                />
              </div>

              <button
                type="button"
                onClick={onLogTrade}
                className="w-full inline-flex items-center justify-center gap-1.5 py-2 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Registrar Plan en Diario</span>
              </button>
            </div>
          </>
        )}

        {/* TAB 4: DIARIO Y ESPACIOS GUARDADOS */}
        {activeTab === 'journal' && (
          <>
            <div className="flex items-center justify-between px-2.5 py-2 rounded-md border border-slate-800 bg-[#0B101B] text-[11px]">
              <span className="inline-flex items-center gap-1.5 text-slate-300">
                <Cloud
                  className={`w-3.5 h-3.5 ${
                    driveConnected ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                />
                {driveConnected
                  ? 'Sincronizado con Google Drive (Wyckoff_Studio)'
                  : 'Guardado local (Drive no detectado)'}
              </span>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-100">
                Diario de Operaciones Wyckoff ({journal.length})
              </div>
              {journal.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Aún no hay operaciones registradas. Planifica una en la pestaña &quot;Operativa&quot;.
                </p>
              ) : (
                <div className="space-y-2">
                  {journal.map((t) => (
                    <div
                      key={t.id}
                      className="p-2.5 rounded-md bg-[#0B101B] border border-slate-800 space-y-1 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-100">
                          {t.symbol} ({t.timeframe}) · {t.phase}
                        </strong>
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${
                            t.direction === 'LARGO'
                              ? 'bg-emerald-500/20 text-emerald-300'
                              : 'bg-rose-500/20 text-rose-300'
                          }`}
                        >
                          {t.direction} · 1:{t.rr_ratio}
                        </span>
                      </div>
                      <div className="text-slate-400">{t.setup}</div>
                      <div className="font-mono text-[10.5px] text-slate-300">
                        E: {t.entry} · SL: {t.stop_loss} · TP1: {t.tp1} · TP2: {t.tp2}
                      </div>
                      {t.notes && <div className="italic text-slate-400">{t.notes}</div>}
                      <div className="flex justify-end pt-1">
                        <button
                          type="button"
                          onClick={() => onDeleteJournal(t.id)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 text-[10px] rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-2">
              <div className="text-xs font-bold text-slate-100">
                Espacios de Trabajo Guardados ({workspaces.length})
              </div>
              {workspaces.length === 0 ? (
                <p className="text-[11px] text-slate-400">
                  Usa el botón 💾 Guardar superior para conservar tus dibujos, etiquetas y escenarios.
                </p>
              ) : (
                <div className="space-y-2">
                  {workspaces.map((w) => (
                    <div
                      key={w.key}
                      className="p-2.5 rounded-md bg-[#0B101B] border border-slate-800 space-y-1.5 text-[11px]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <strong className="text-slate-100">
                          {w.symbol} ({w.timeframe})
                        </strong>
                        <span className="text-[10px] text-slate-500 font-mono">
                          {w.updated_at}
                        </span>
                      </div>
                      <div className="text-[10.5px] text-slate-400">
                        {w.name}
                        {w.exchange ? ` · ${w.exchange}` : ''}
                      </div>
                      <div className="flex flex-wrap gap-1.5 pt-0.5">
                        <button
                          type="button"
                          onClick={() => onOpenWorkspace(w)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-blue-600/20 hover:bg-blue-600/35 text-blue-300 cursor-pointer"
                        >
                          <FolderOpen className="w-3 h-3" />
                          <span>Abrir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onExportWorkspacePdf(w)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-slate-800 hover:bg-slate-700 text-slate-200 cursor-pointer"
                        >
                          <FileText className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteWorkspace(w.key)}
                          className="inline-flex items-center gap-1 px-2 py-1 text-[10.5px] font-medium rounded bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Eliminar</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}

        {/* TAB 5: MANUAL DE AYUDA */}
        {activeTab === 'help' && (
          <div className="space-y-3 text-[11px] text-slate-300">
            <div className="rounded-lg border border-blue-500/30 bg-blue-600/10 p-3 space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-100">
                <HelpCircle className="w-4 h-4 text-blue-400" />
                <span>Manual Rápido — Meridian Wyckoff Studio</span>
              </div>
              <p className="text-slate-300 leading-relaxed">
                Estación completa basada en <em>La Metodología Wyckoff en Profundidad</em> (Rubén Villahermosa) conectada a tus activos y Favoritos de Meridian.
              </p>
              <button
                type="button"
                onClick={onOpenReferenceGuide}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Abrir Tablas y Esquemas del Libro</span>
              </button>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-1.5">
              <div className="text-xs font-bold text-slate-100">
                1. Flujo de Análisis Paso a Paso
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 text-slate-300 leading-snug">
                <li>
                  <strong>Copiloto (Auto o Guiado):</strong> Pulsa <strong>🧠 Auto-Analizar</strong> para detectar estructura, fases, eventos y recomendación. Si ajustas manualmente el contexto o dibujas tu propio rango (▭), pulsa <strong>▶ Analizar con mi contexto</strong>.
                </li>
                <li>
                  <strong>Contexto Mayor:</strong> Revisa primero <code>1S</code> o <code>1D</code>. Opera siempre a favor de la estructura mayor.
                </li>
                <li>
                  <strong>Rango (▭):</strong> Dibuja Creek (resistencia) e Ice (soporte). El <strong>Volume Profile</strong> se anclará automáticamente a ese rango.
                </li>
                <li>
                  <strong>Las 6 Huellas:</strong> Verifica la puntuación automática de volumen y ondas <em>Weis Wave</em> para distinguir Acumulación de Distribución.
                </li>
                <li>
                  <strong>Operativa &amp; Riesgo:</strong> Calcula tamaño de posición manteniendo el riesgo ≤ 2% y regístralo en el Diario sincronizado con Drive.
                </li>
              </ol>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-1.5">
              <div className="text-xs font-bold text-slate-100">
                2. Indicadores y Siglas del Gráfico
              </div>
              <div className="space-y-1.5 text-slate-300">
                <div>
                  <strong className="text-emerald-400">SOSbar / SOWbar:</strong> Velas de intencionalidad (rango amplio, cierre en extremo y volumen alto).
                </div>
                <div>
                  <strong className="text-sky-400">NS / ND:</strong> <em>No Supply / No Demand</em> — vela estrecha con volumen menor a las 2 previas (test válido).
                </div>
                <div>
                  <strong className="text-rose-400">VPOC / VAH / VAL:</strong> Nivel más negociado y Área de Valor (70%) del Volume Profile.
                </div>
                <div>
                  <strong className="text-amber-400">VWAP:</strong> Precio medio institucional ponderado por volumen.
                </div>
                <div>
                  <strong className="text-fuchsia-400">Div. E/R &amp; SOT:</strong> Absorción y acortamiento del empuje (3+ impulsos perdiendo progreso).
                </div>
                <div>
                  <strong className="text-slate-100">Giro ↑/↓ (Bogomazov):</strong> Rotura del extremo de la última vela de intencionalidad.
                </div>
              </div>
            </div>

            <div className="rounded-lg border border-slate-800 bg-[#111827]/60 p-3 space-y-1.5">
              <div className="text-xs font-bold text-slate-100">3. Atajos Rápidos</div>
              <ul className="list-disc pl-4 space-y-1 text-slate-300">
                <li><strong>Mover / Zoom:</strong> Arrastra en modo Cursor (↖) y usa la rueda del ratón.</li>
                <li><strong>Eliminar un dibujo:</strong> Doble clic sobre el dibujo o <code>Ctrl + Z</code>.</li>
                <li><strong>Zonas de Liquidez (▤):</strong> Clic en modo Cursor para alternar <em>+ Pendiente</em> / <em>× Alcanzada</em>.</li>
                <li><strong>Cancelar herramienta:</strong> Tecla <code>Esc</code>.</li>
                <li><strong>En Bar Replay:</strong> Flechas <code>←</code> / <code>→</code> para retroceder o avanzar vela a vela.</li>
              </ul>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
