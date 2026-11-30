import React, { useEffect } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Compass,
  FileText,
  Lightbulb,
  Link2,
  X,
} from 'lucide-react';
import {
  MACRO_CAVA_GUIDES,
  MACRO_CAVA_GUIDE_ORDER,
  type MacroIndicatorGuide,
} from '../data/macroCavaGuides';

interface IndicatorDeepDiveModalProps {
  guide: MacroIndicatorGuide | null;
  onClose: () => void;
  onSelectGuide: (guideId: string) => void;
  onOpenFullDocument: (focusGuideId?: string) => void;
}

export const IndicatorDeepDiveModal: React.FC<IndicatorDeepDiveModalProps> = ({
  guide,
  onClose,
  onSelectGuide,
  onOpenFullDocument,
}) => {
  useEffect(() => {
    if (!guide) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [guide, onClose]);

  if (!guide) return null;

  const currentIdx = MACRO_CAVA_GUIDE_ORDER.indexOf(guide.id);
  const prevId =
    currentIdx > 0 ? MACRO_CAVA_GUIDE_ORDER[currentIdx - 1] : null;
  const nextId =
    currentIdx >= 0 && currentIdx < MACRO_CAVA_GUIDE_ORDER.length - 1
      ? MACRO_CAVA_GUIDE_ORDER[currentIdx + 1]
      : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-3 sm:p-5 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Guía extensa: ${guide.title}`}
    >
      <div
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0E1525] shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabecera */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-800 bg-[#0B101B] px-6 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
              <span className="rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-sky-300 uppercase tracking-wider">
                {guide.categoryLabel}
              </span>
              <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-slate-300">
                {guide.ticker}
              </span>
              <span className="text-slate-500">{guide.source}</span>
            </div>
            <h2 className="mt-2 text-lg sm:text-xl font-display font-bold text-white tracking-tight">
              {guide.title}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-slate-800 bg-[#0F1523] p-1.5 text-slate-400 hover:border-slate-600 hover:text-white cursor-pointer"
            title="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Cuerpo con scroll */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6 text-sm text-slate-200 leading-relaxed">
          {/* Qué es */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
              <BookOpen className="h-4 w-4" />
              1. ¿Qué es exactamente y qué mide?
            </h3>
            {guide.whatIsIt.map((paragraph, idx) => (
              <p key={idx} className="text-slate-300">
                {paragraph}
              </p>
            ))}
          </section>

          {/* Cómo funciona */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
              <Compass className="h-4 w-4" />
              2. Mecánica e interpretación en el gráfico
            </h3>
            {guide.howItWorks.map((paragraph, idx) => (
              <p key={idx} className="text-slate-300">
                {paragraph}
              </p>
            ))}
          </section>

          {/* Fórmula y fuente */}
          <section className="rounded-xl border border-slate-800 bg-[#090E19] p-4">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-emerald-400 mb-1.5">
              <Calculator className="h-3.5 w-3.5" />
              Fórmula, unidades y fuente oficial
            </div>
            <p className="text-xs font-mono text-slate-300 leading-relaxed">
              {guide.formulaAndData}
            </p>
          </section>

          {/* Reglas del semáforo */}
          <section className="space-y-2.5">
            <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
              3. Reglas de señalización (Semáforo Cava)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div className="rounded-xl border border-emerald-500/30 bg-emerald-950/25 p-3.5">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-emerald-400">
                  ● ALCISTA
                </div>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {guide.signalRules.alcista}
                </p>
              </div>
              <div className="rounded-xl border border-amber-500/30 bg-amber-950/25 p-3.5">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-amber-400">
                  ● NEUTRAL
                </div>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {guide.signalRules.neutral}
                </p>
              </div>
              <div className="rounded-xl border border-rose-500/30 bg-rose-950/25 p-3.5">
                <div className="text-[11px] font-mono font-bold uppercase tracking-wider text-rose-400">
                  ● ALERTA
                </div>
                <p className="mt-1.5 text-xs text-slate-300 leading-relaxed">
                  {guide.signalRules.alerta}
                </p>
              </div>
            </div>
          </section>

          {/* Cómo usarlo en tu operativa */}
          <section className="space-y-2.5">
            <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
              <CheckCircle2 className="h-4 w-4" />
              4. Cómo aplicarlo en tu operativa diaria
            </h3>
            <ul className="space-y-2">
              {guide.howToUseInTrading.map((tip, idx) => (
                <li
                  key={idx}
                  className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-[#0B101B]/70 px-3.5 py-2.5 text-xs text-slate-200"
                >
                  <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-sky-500/20 font-mono text-[10px] font-bold text-sky-300">
                    {idx + 1}
                  </span>
                  <span className="leading-relaxed">{tip}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Ejemplos prácticos e históricos */}
          <section className="space-y-3">
            <h3 className="flex items-center gap-2 text-xs font-mono font-bold uppercase tracking-widest text-amber-400">
              <Lightbulb className="h-4 w-4" />
              5. Ejemplos históricos y prácticos concretos
            </h3>
            <div className="grid grid-cols-1 gap-3.5">
              {guide.examples.map((ex, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-amber-500/25 bg-gradient-to-br from-amber-950/20 via-[#0B101B] to-[#0B101B] p-4 space-y-2"
                >
                  <h4 className="text-sm font-semibold text-amber-200">{ex.title}</h4>
                  <div className="space-y-1.5 text-xs leading-relaxed">
                    <p className="text-slate-300">
                      <strong className="font-mono text-slate-100">Escenario: </strong>
                      {ex.scenario}
                    </p>
                    <p className="text-slate-300">
                      <strong className="font-mono text-sky-300">Lectura en el panel: </strong>
                      {ex.reading}
                    </p>
                    <p className="text-slate-200">
                      <strong className="font-mono text-emerald-300">Desenlace: </strong>
                      {ex.outcome}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Sinergias */}
          <section className="rounded-xl border border-indigo-500/30 bg-indigo-950/20 p-4">
            <div className="flex items-center gap-2 text-xs font-mono font-semibold uppercase tracking-wider text-indigo-300 mb-1">
              <Link2 className="h-3.5 w-3.5" />
              Sinergias con el resto del panel
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">{guide.synergies}</p>
          </section>
        </div>

        {/* Pie de navegación */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 bg-[#0B101B] px-6 py-3">
          <div className="flex items-center gap-2">
            {prevId && (
              <button
                type="button"
                onClick={() => onSelectGuide(prevId)}
                className="rounded-lg border border-slate-700 bg-[#0F1523] px-3 py-1.5 text-xs font-mono text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
              >
                ← {MACRO_CAVA_GUIDES[prevId]?.shortTitle}
              </button>
            )}
            {nextId && (
              <button
                type="button"
                onClick={() => onSelectGuide(nextId)}
                className="rounded-lg border border-slate-700 bg-[#0F1523] px-3 py-1.5 text-xs font-mono text-slate-300 hover:border-slate-500 hover:text-white cursor-pointer"
              >
                {MACRO_CAVA_GUIDES[nextId]?.shortTitle} →
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => {
              const id = guide.id;
              onClose();
              onOpenFullDocument(id);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-500/15 px-3.5 py-1.5 text-xs font-mono font-semibold text-sky-200 hover:bg-sky-500/25 cursor-pointer"
          >
            <FileText className="h-3.5 w-3.5" />
            Abrir documento completo de todos los indicadores
          </button>
        </div>
      </div>
    </div>
  );
};
