import React, { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  ArrowDownCircle,
  ArrowUpCircle,
  ChevronDown,
  Clock,
  Compass,
  Eye,
  HelpCircle,
  Layers,
  Scale,
  ShieldAlert,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import type { AssetProfile, CandleInterval, ChartPeriod } from '../../../types/market';
import { formatPrice, isDirectBondQuotedInPercent } from '../../../utils/formatters';
import type { WyckoffAnalysisResult, WyckoffEventCode, WyckoffPhase } from './types';
import {
  WYCKOFF_EVENT_GLOSSARY,
  WYCKOFF_PHASE_DESCRIPTIONS,
  WYCKOFF_SECTION_HELP,
} from './wyckoffGlossary';

interface WyckoffAnalysisPanelProps {
  asset: AssetProfile;
  analysis: WyckoffAnalysisResult;
  chartPeriod: ChartPeriod;
  candleInterval: CandleInterval;
  showWyckoffOverlay: boolean;
  onToggleWyckoffOverlay: () => void;
}

const PHASES: Array<{ id: WyckoffPhase; short: string; title: string }> = [
  { id: 'A', short: 'Fase A', title: 'Parada' },
  { id: 'B', short: 'Fase B', title: 'Causa' },
  { id: 'C', short: 'Fase C', title: 'Test / Sacudida' },
  { id: 'D', short: 'Fase D', title: 'Rotura' },
  { id: 'E', short: 'Fase E', title: 'Tendencia' },
];

const HelpDisclosure: React.FC<{
  label: string;
  children: React.ReactNode;
  testId?: string;
}> = ({ label, children, testId }) => {
  const [open, setOpen] = useState(false);
  return (
    <div className="pt-1">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid={testId}
        className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-300/90 hover:text-sky-200 transition-colors cursor-pointer"
      >
        <HelpCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span>{label}</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
          aria-hidden="true"
        />
      </button>
      {open && (
        <div className="mt-2 rounded-md bg-[#0B101B] border border-sky-500/25 px-3 py-2.5 text-[11px] text-slate-300 leading-relaxed space-y-1.5">
          {children}
        </div>
      )}
    </div>
  );
};

export const WyckoffAnalysisPanel: React.FC<WyckoffAnalysisPanelProps> = ({
  asset,
  analysis,
  chartPeriod,
  candleInterval,
  showWyckoffOverlay,
  onToggleWyckoffOverlay,
}) => {
  const isBullish =
    analysis.structure === 'accumulation' ||
    analysis.structure === 'reaccumulation' ||
    analysis.structure === 'markup';
  const isBearish =
    analysis.structure === 'distribution' ||
    analysis.structure === 'redistribution' ||
    analysis.structure === 'markdown';

  const isPercentBond = isDirectBondQuotedInPercent(asset);
  const fmt = (val: number | null) =>
    val === null ? '—' : formatPrice(val, isPercentBond ? '%' : asset.currency);
  const activePhaseIdx = PHASES.findIndex((p) => p.id === analysis.phase);

  const rec = analysis.actionRecommendation;
  const recTone =
    rec.action === 'buy_entry'
      ? 'emerald'
      : rec.action === 'prepare_buy'
      ? 'sky'
      : rec.action === 'sell_or_take_profit'
      ? 'rose'
      : rec.action === 'prepare_sell'
      ? 'amber'
      : 'slate';

  const glossaryCodes: WyckoffEventCode[] = [
    'SC',
    'BC',
    'AR',
    'ST',
    'Spring',
    'UTAD',
    'Test',
    'SOS',
    'SOW',
    'LPS',
    'LPSY',
    'PS',
    'PSY',
  ];

  return (
    <div className="space-y-4" data-testid="wyckoff-analysis-panel">
      {/* Main Structural Verdict Header */}
      <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <Compass className="w-4 h-4 text-fuchsia-400 shrink-0" aria-hidden="true" />
              <h2 className="text-sm font-display font-bold text-slate-50">
                Lectura Estructural Wyckoff · {asset.ticker}
              </h2>
              <span
                data-testid="wyckoff-structure-badge"
                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded text-[11px] font-semibold border ${
                  isBullish
                    ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                    : isBearish
                    ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                    : 'bg-slate-800 border-slate-700 text-slate-300'
                }`}
              >
                {isBullish ? (
                  <TrendingUp className="w-3 h-3" aria-hidden="true" />
                ) : isBearish ? (
                  <TrendingDown className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Activity className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{analysis.structureLabel}</span>
              </span>
              <span className="text-[11px] font-mono px-2 py-0.5 rounded bg-[#0B101B] border border-slate-800 text-slate-300">
                {chartPeriod} · {candleInterval} ({analysis.barsAnalyzed} velas)
              </span>
            </div>
            <p className="text-xs text-slate-300">{analysis.phaseLabel}</p>
            <HelpDisclosure
              label={WYCKOFF_SECTION_HELP.overview.title}
              testId="wyckoff-help-overview"
            >
              <p>{WYCKOFF_SECTION_HELP.overview.body}</p>
            </HelpDisclosure>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="text-right">
              <span className="block text-[10px] uppercase tracking-wider text-slate-500">
                Confianza estructural
              </span>
              <div className="flex items-center gap-2 mt-0.5">
                <div className="w-24 h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      isBullish ? 'bg-emerald-500' : isBearish ? 'bg-rose-500' : 'bg-blue-500'
                    }`}
                    style={{ width: `${analysis.confidencePct}%` }}
                  />
                </div>
                <span className="font-mono text-xs font-bold text-slate-100 tabular-nums">
                  {analysis.confidencePct}%
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={onToggleWyckoffOverlay}
              data-testid="panel-toggle-wyckoff-overlay-btn"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-md border transition-colors cursor-pointer ${
                showWyckoffOverlay
                  ? 'bg-fuchsia-600/20 border-fuchsia-500/60 text-fuchsia-200 hover:bg-fuchsia-600/30'
                  : 'bg-[#0B101B] border-slate-700 text-slate-200 hover:border-fuchsia-500/50 hover:text-fuchsia-200'
              }`}
            >
              <Eye className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {showWyckoffOverlay ? 'Ocultar en gráfico' : 'Ver rango y eventos en gráfico'}
              </span>
            </button>
          </div>
        </div>

        {/* 5-Phase Wyckoff Progress Bar + Collapsible Guide */}
        <div className="space-y-1.5">
          <div className="grid grid-cols-5 gap-1.5">
            {PHASES.map((ph, idx) => {
              const isCurrent = ph.id === analysis.phase;
              const isPassed = activePhaseIdx > idx;
              return (
                <div
                  key={ph.id}
                  title={WYCKOFF_PHASE_DESCRIPTIONS[ph.id]}
                  className={`rounded-md px-2.5 py-2 border text-center transition-colors ${
                    isCurrent
                      ? isBullish
                        ? 'bg-emerald-500/15 border-emerald-500/60 text-emerald-200'
                        : isBearish
                        ? 'bg-rose-500/15 border-rose-500/60 text-rose-200'
                        : 'bg-fuchsia-500/15 border-fuchsia-500/60 text-fuchsia-200'
                      : isPassed
                      ? 'bg-[#0B101B] border-slate-700 text-slate-300'
                      : 'bg-[#0B101B]/60 border-slate-800/80 text-slate-500'
                  }`}
                >
                  <div className="text-[11px] font-mono font-bold">{ph.short}</div>
                  <div className="text-[10px] truncate">{ph.title}</div>
                </div>
              );
            })}
          </div>
          <HelpDisclosure
            label={WYCKOFF_SECTION_HELP.phases.title}
            testId="wyckoff-help-phases"
          >
            <ul className="space-y-1.5">
              {WYCKOFF_SECTION_HELP.phases.items.map((item) => (
                <li key={item.code}>
                  <strong className="text-slate-100 font-mono">{item.code}:</strong> {item.text}
                </li>
              ))}
            </ul>
          </HelpDisclosure>
        </div>

        {!analysis.hasReliableVolume && (
          <div className="flex items-start gap-2 rounded-md bg-amber-500/10 border border-amber-500/30 px-3 py-2 text-xs text-amber-200">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Este activo no reporta volumen real fiable en origen; la lectura Wyckoff se calcula únicamente sobre estructura de precio (sin Ley de Esfuerzo/Resultado por volumen).
            </span>
          </div>
        )}

        {/* Next watch note */}
        <div className="bg-[#0B101B] border border-slate-800 rounded-md px-3.5 py-2.5 text-xs text-slate-200">
          <span className="font-semibold text-fuchsia-300">Qué vigilar ahora: </span>
          {analysis.nextWatchNote}
        </div>
      </section>

      {/* The 3 Fundamental Laws of Wyckoff */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Law 1: Supply & Demand */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              <Scale className="w-3.5 h-3.5 text-sky-400" aria-hidden="true" />
              <span>1. Oferta y Demanda</span>
            </div>
            <span
              className={`text-[10px] font-mono px-2 py-0.5 rounded border ${
                analysis.laws.supplyDemand.bias === 'demand'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                  : analysis.laws.supplyDemand.bias === 'supply'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-300'
                  : 'bg-slate-800 border-slate-700 text-slate-300'
              }`}
            >
              {analysis.laws.supplyDemand.label}
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {analysis.laws.supplyDemand.summary}
          </p>
          <HelpDisclosure label={WYCKOFF_SECTION_HELP.lawSupplyDemand.title}>
            <p>{WYCKOFF_SECTION_HELP.lawSupplyDemand.body}</p>
          </HelpDisclosure>
        </section>

        {/* Law 2: Cause & Effect */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              <Layers className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>2. Causa y Efecto</span>
            </div>
            {analysis.tradingRange && (
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/30 text-amber-300">
                {analysis.tradingRange.durationBars} velas · {analysis.tradingRange.widthPct}%
              </span>
            )}
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {analysis.laws.causeEffect.summary}
          </p>
          {analysis.tradingRange && (
            <div className="flex items-center justify-between text-[11px] font-mono text-slate-300 pt-1 border-t border-slate-800/80">
              <span>Soporte: {fmt(analysis.tradingRange.support)}</span>
              <span>Techo: {fmt(analysis.tradingRange.resistance)}</span>
            </div>
          )}
          <HelpDisclosure label={WYCKOFF_SECTION_HELP.lawCauseEffect.title}>
            <p>{WYCKOFF_SECTION_HELP.lawCauseEffect.body}</p>
          </HelpDisclosure>
        </section>

        {/* Law 3: Effort & Result */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-100">
              <Activity className="w-3.5 h-3.5 text-fuchsia-400" aria-hidden="true" />
              <span>3. Esfuerzo y Resultado</span>
            </div>
            <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-300">
              {analysis.laws.effortResult.anomaliesCount} anomalías
            </span>
          </div>
          <p className="text-xs text-slate-400 leading-relaxed">
            {analysis.laws.effortResult.summary}
          </p>
          {analysis.laws.effortResult.recentAnomalies.length > 0 && (
            <ul className="space-y-1 pt-1 border-t border-slate-800/80">
              {analysis.laws.effortResult.recentAnomalies.slice(0, 2).map((anom) => (
                <li
                  key={`${anom.barIndex}-${anom.kind}`}
                  className="text-[11px] font-mono text-slate-300 flex items-center justify-between gap-2"
                  title={anom.detail}
                >
                  <span className="truncate">{anom.label}</span>
                  <span className="text-slate-400 shrink-0">
                    {anom.time.slice(0, 10)} · {anom.volumeRatio}x
                  </span>
                </li>
              ))}
            </ul>
          )}
          <HelpDisclosure label={WYCKOFF_SECTION_HELP.lawEffortResult.title}>
            <p>{WYCKOFF_SECTION_HELP.lawEffortResult.body}</p>
          </HelpDisclosure>
        </section>
      </div>

      {/* Operating Zones & Detected Events */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Structural Operating Zones */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-100">
            <Target className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Zonas Estructurales y Gestión del Riesgo</span>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs font-mono">
            <div className="bg-[#0B101B] border border-slate-800 rounded-md p-2.5">
              <span className="block text-[10px] text-slate-500">Zona de vigilancia</span>
              <span className="text-slate-100 font-semibold">
                {analysis.operatingZones.idealEntryZone
                  ? `${fmt(analysis.operatingZones.idealEntryZone.low)} – ${fmt(
                      analysis.operatingZones.idealEntryZone.high
                    )}`
                  : 'Esperar estructura'}
              </span>
              {analysis.operatingZones.idealEntryZone && (
                <span className="block text-[10px] text-slate-400 font-sans mt-0.5">
                  {analysis.operatingZones.idealEntryZone.label}
                </span>
              )}
            </div>

            <div className="bg-[#0B101B] border border-slate-800 rounded-md p-2.5">
              <span className="block text-[10px] text-slate-500">Invalidación estructural</span>
              <span className="text-rose-300 font-semibold">
                {fmt(analysis.operatingZones.invalidationPrice)}
              </span>
            </div>

            <div className="bg-[#0B101B] border border-slate-800 rounded-md p-2.5">
              <span className="block text-[10px] text-slate-500">Proyección Causa-Efecto</span>
              <span className="text-emerald-300 font-semibold">
                {fmt(analysis.operatingZones.targetPrice)}
              </span>
            </div>

            <div className="bg-[#0B101B] border border-slate-800 rounded-md p-2.5">
              <span className="block text-[10px] text-slate-500">Ratio Riesgo / Beneficio</span>
              <span className="text-blue-300 font-semibold">
                {analysis.operatingZones.riskRewardRatio !== null
                  ? `1 : ${analysis.operatingZones.riskRewardRatio}`
                  : '—'}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            {analysis.reasons.map((r, i) => (
              <p key={i} className="text-[11px] text-slate-300 leading-relaxed">
                • {r}
              </p>
            ))}
          </div>

          <HelpDisclosure label={WYCKOFF_SECTION_HELP.operatingZones.title}>
            <p>{WYCKOFF_SECTION_HELP.operatingZones.body}</p>
          </HelpDisclosure>
        </section>

        {/* Detected Wyckoff Events Timeline */}
        <section className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-100">
              Eventos Wyckoff detectados ({analysis.events.length})
            </span>
            <span className="text-[10px] font-mono text-slate-500">
              Tendencia previa:{' '}
              {analysis.priorTrend === 'up'
                ? 'Alcista'
                : analysis.priorTrend === 'down'
                ? 'Bajista'
                : 'Lateral'}
            </span>
          </div>

          <HelpDisclosure
            label={WYCKOFF_SECTION_HELP.eventsGuide.title}
            testId="wyckoff-help-events"
          >
            <p className="text-slate-400">{WYCKOFF_SECTION_HELP.eventsGuide.body}</p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
              {glossaryCodes.map((code) => (
                <div key={code} className="text-[11px]">
                  <strong className="font-mono text-fuchsia-300">{code}</strong>{' '}
                  <span className="text-slate-200">({WYCKOFF_EVENT_GLOSSARY[code].name}):</span>{' '}
                  <span className="text-slate-400">{WYCKOFF_EVENT_GLOSSARY[code].meaning}</span>
                </div>
              ))}
            </div>
          </HelpDisclosure>

          {analysis.events.length === 0 ? (
            <p className="text-xs text-slate-400 py-4 text-center">
              No se han identificado eventos de parada o sacudida claros en este rango temporal. Prueba con velas diarias (`1D`) en 6M o 1A.
            </p>
          ) : (
            <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
              {analysis.events.map((ev) => (
                <div
                  key={ev.id}
                  className="bg-[#0B101B] border border-slate-800 rounded-md px-3 py-2 flex items-start justify-between gap-3"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`text-[10px] font-mono font-bold px-1.5 py-0.5 rounded border ${
                          ev.tone === 'bullish'
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : ev.tone === 'bearish'
                            ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                            : 'bg-slate-800 border-slate-700 text-slate-200'
                        }`}
                      >
                        {ev.code}
                      </span>
                      <span className="text-xs font-medium text-slate-100">{ev.label}</span>
                      <span className="text-[10px] font-mono text-slate-500">
                        Fase {ev.phase}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-400">{ev.description}</p>
                  </div>
                  <div className="text-right font-mono text-[11px] shrink-0">
                    <div className="text-slate-200">{fmt(ev.price)}</div>
                    <div className="text-[10px] text-slate-500">{ev.time.slice(0, 10)}</div>
                    {ev.volumeRatio !== null && (
                      <div className="text-[10px] text-fuchsia-300">Vol {ev.volumeRatio}x</div>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Final Actionable Recommendation: Entry / Exit Point */}
      <section
        data-testid="wyckoff-action-recommendation"
        className={`rounded-xl border p-4 sm:p-5 space-y-4 ${
          recTone === 'emerald'
            ? 'bg-emerald-950/25 border-emerald-500/45'
            : recTone === 'sky'
            ? 'bg-sky-950/25 border-sky-500/40'
            : recTone === 'rose'
            ? 'bg-rose-950/25 border-rose-500/45'
            : recTone === 'amber'
            ? 'bg-amber-950/25 border-amber-500/45'
            : 'bg-[#111827] border-slate-700'
        }`}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              {recTone === 'emerald' || recTone === 'sky' ? (
                <ArrowUpCircle
                  className={`w-5 h-5 shrink-0 ${
                    recTone === 'emerald' ? 'text-emerald-400' : 'text-sky-400'
                  }`}
                  aria-hidden="true"
                />
              ) : recTone === 'rose' || recTone === 'amber' ? (
                <ArrowDownCircle
                  className={`w-5 h-5 shrink-0 ${
                    recTone === 'rose' ? 'text-rose-400' : 'text-amber-400'
                  }`}
                  aria-hidden="true"
                />
              ) : (
                <Clock className="w-5 h-5 shrink-0 text-slate-400" aria-hidden="true" />
              )}
              <span
                data-testid="wyckoff-recommendation-badge"
                className={`text-[11px] font-mono font-bold px-2.5 py-0.5 rounded border ${
                  recTone === 'emerald'
                    ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                    : recTone === 'sky'
                    ? 'bg-sky-500/20 border-sky-400/50 text-sky-200'
                    : recTone === 'rose'
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : recTone === 'amber'
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-200'
                }`}
              >
                {rec.badge}
              </span>
              <h3 className="text-sm font-display font-bold text-slate-50">
                Recomendación de Entrada / Salida
              </h3>
            </div>
            <p className="text-xs font-semibold text-slate-100">{rec.headline}</p>
            <p className="text-xs text-slate-300 leading-relaxed">{rec.summary}</p>
          </div>
        </div>

        {/* Key Numeric Levels for Entry / Exit */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5 text-xs font-mono">
          <div className="bg-[#0B101B]/90 border border-slate-800 rounded-lg p-3">
            <span className="block text-[10px] text-slate-500">Precio actual</span>
            <span className="text-sm font-bold text-slate-100">{fmt(rec.currentPrice)}</span>
          </div>

          <div className="bg-[#0B101B]/90 border border-slate-800 rounded-lg p-3">
            <span className="block text-[10px] text-slate-500">{rec.triggerZoneLabel}</span>
            <span className="text-sm font-bold text-sky-300">
              {rec.triggerPriceLow !== null && rec.triggerPriceHigh !== null
                ? rec.triggerPriceLow === rec.triggerPriceHigh
                  ? fmt(rec.triggerPriceLow)
                  : `${fmt(rec.triggerPriceLow)} – ${fmt(rec.triggerPriceHigh)}`
                : fmt(rec.triggerPriceLow ?? rec.triggerPriceHigh)}
            </span>
          </div>

          <div className="bg-[#0B101B]/90 border border-slate-800 rounded-lg p-3">
            <span className="block text-[10px] text-slate-500">
              Stop de protección / invalidación
            </span>
            <span className="text-sm font-bold text-rose-300">{fmt(rec.stopLossPrice)}</span>
            {rec.downsideRiskPct !== null && (
              <span className="block text-[10px] text-rose-400/90 mt-0.5">
                Distancia: {rec.downsideRiskPct}%
              </span>
            )}
          </div>

          <div className="bg-[#0B101B]/90 border border-slate-800 rounded-lg p-3">
            <span className="block text-[10px] text-slate-500">Objetivo orientativo</span>
            <span className="text-sm font-bold text-emerald-300">{fmt(rec.takeProfitPrice)}</span>
            {rec.upsidePct !== null && (
              <span
                className={`block text-[10px] mt-0.5 ${
                  rec.upsidePct >= 0 ? 'text-emerald-400/90' : 'text-rose-400/90'
                }`}
              >
                Recorrido: {rec.upsidePct >= 0 ? `+${rec.upsidePct}%` : `${rec.upsidePct}%`}
              </span>
            )}
          </div>
        </div>

        {/* Step-by-step Action Plan */}
        <div className="bg-[#0B101B]/80 border border-slate-800/90 rounded-lg p-3.5 space-y-1.5">
          <span className="block text-[11px] font-semibold text-slate-200">
            Pasos sugeridos según Wyckoff:
          </span>
          <ol className="list-decimal list-inside space-y-1 text-xs text-slate-300">
            {rec.steps.map((step, idx) => (
              <li key={idx} className="leading-relaxed">
                {step}
              </li>
            ))}
          </ol>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-800/70">
          <HelpDisclosure
            label={WYCKOFF_SECTION_HELP.recommendation.title}
            testId="wyckoff-help-recommendation"
          >
            <p>{WYCKOFF_SECTION_HELP.recommendation.body}</p>
          </HelpDisclosure>
          <p className="inline-flex items-start gap-1.5 text-[10px] text-slate-400 max-w-xl">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5 text-slate-500" aria-hidden="true" />
            <span>{rec.disclaimer}</span>
          </p>
        </div>
      </section>
    </div>
  );
};
