import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  CheckCircle2,
  Download,
  Lightbulb,
  Link2,
  Printer,
  Search,
  X,
} from 'lucide-react';
import {
  buildMacroCavaMarkdownDocument,
  MACRO_CAVA_GUIDES,
  MACRO_CAVA_GUIDE_ORDER,
} from '../data/macroCavaGuides';

interface MacroCavaGuideModalProps {
  open: boolean;
  initialSectionId?: string | null;
  onClose: () => void;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const MacroCavaGuideModal: React.FC<MacroCavaGuideModalProps> = ({
  open,
  initialSectionId,
  onClose,
}) => {
  const [search, setSearch] = useState('');
  const [activeId, setActiveId] = useState<string>(MACRO_CAVA_GUIDE_ORDER[0]);
  const contentRef = useRef<HTMLDivElement>(null);

  const orderedGuides = useMemo(
    () =>
      MACRO_CAVA_GUIDE_ORDER.map((id) => MACRO_CAVA_GUIDES[id]).filter(Boolean),
    []
  );

  const filteredGuides = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orderedGuides;
    return orderedGuides.filter(
      (g) =>
        g.title.toLowerCase().includes(q) ||
        g.shortTitle.toLowerCase().includes(q) ||
        g.ticker.toLowerCase().includes(q) ||
        g.categoryLabel.toLowerCase().includes(q) ||
        g.hoverSummary.toLowerCase().includes(q)
    );
  }, [orderedGuides, search]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    if (initialSectionId && MACRO_CAVA_GUIDES[initialSectionId]) {
      setActiveId(initialSectionId);
      window.setTimeout(() => {
        const el = document.getElementById(`cava-doc-${initialSectionId}`);
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 60);
    } else if (contentRef.current) {
      contentRef.current.scrollTop = 0;
      setActiveId(MACRO_CAVA_GUIDE_ORDER[0]);
    }
  }, [open, initialSectionId]);

  if (!open) return null;

  const jumpToSection = (id: string) => {
    setActiveId(id);
    const el = document.getElementById(`cava-doc-${id}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleDownloadMarkdown = () => {
    const md = buildMacroCavaMarkdownDocument();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'Guia-Completa-Indicadores-Cava.md';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => {
    const printWin = window.open('', '_blank', 'width=960,height=780');
    if (!printWin) return;

    const sectionsHtml = orderedGuides
      .map(
        (g, idx) => `
      <article class="chapter">
        <div class="meta">${idx + 1}. ${escapeHtml(g.categoryLabel)} · <code>${escapeHtml(g.ticker)}</code> · ${escapeHtml(g.source)}</div>
        <h2>${escapeHtml(g.title)}</h2>
        <h3>Qué es y qué mide</h3>
        ${g.whatIsIt.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
        <h3>Mecánica e interpretación</h3>
        ${g.howItWorks.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
        <div class="formula"><strong>Fórmula y fuente:</strong> ${escapeHtml(g.formulaAndData)}</div>
        <h3>Reglas del semáforo</h3>
        <ul>
          <li><strong>ALCISTA:</strong> ${escapeHtml(g.signalRules.alcista)}</li>
          <li><strong>NEUTRAL:</strong> ${escapeHtml(g.signalRules.neutral)}</li>
          <li><strong>ALERTA:</strong> ${escapeHtml(g.signalRules.alerta)}</li>
        </ul>
        <h3>Aplicación práctica en tu operativa</h3>
        <ul>${g.howToUseInTrading.map((t) => `<li>${escapeHtml(t)}</li>`).join('')}</ul>
        <h3>Ejemplos históricos y prácticos</h3>
        ${g.examples
          .map(
            (ex) => `
          <div class="example">
            <h4>${escapeHtml(ex.title)}</h4>
            <p><strong>Escenario:</strong> ${escapeHtml(ex.scenario)}</p>
            <p><strong>Lectura en el panel:</strong> ${escapeHtml(ex.reading)}</p>
            <p><strong>Desenlace:</strong> ${escapeHtml(ex.outcome)}</p>
          </div>`
          )
          .join('')}
        <p class="synergy"><strong>Sinergias:</strong> ${escapeHtml(g.synergies)}</p>
      </article>`
      )
      .join('');

    printWin.document.write(`<!doctype html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Guía Completa de Indicadores Cava — Meridian Wyckoff</title>
  <style>
    body { font-family: "Segoe UI", Arial, sans-serif; color: #111827; line-height: 1.55; margin: 28px 36px; font-size: 13px; }
    h1 { font-size: 22px; border-bottom: 2px solid #0f172a; padding-bottom: 8px; margin-bottom: 6px; }
    .subtitle { color: #475569; margin-bottom: 22px; }
    .chapter { page-break-inside: avoid; border-bottom: 1px solid #cbd5e1; padding: 14px 0 18px; }
    .meta { font-size: 11px; color: #0369a1; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
    h2 { font-size: 17px; margin: 4px 0 10px; color: #0f172a; }
    h3 { font-size: 13px; margin: 12px 0 4px; color: #1e293b; text-transform: uppercase; letter-spacing: 0.03em; }
    h4 { font-size: 13px; margin: 0 0 4px; color: #92400e; }
    p { margin: 0 0 7px; }
    ul { margin: 4px 0 8px 18px; padding: 0; }
    li { margin-bottom: 4px; }
    .formula { background: #f1f5f9; border-left: 3px solid #0284c7; padding: 8px 10px; margin: 10px 0; font-family: Consolas, monospace; font-size: 12px; }
    .example { background: #fffbeb; border: 1px solid #fde68a; border-radius: 6px; padding: 8px 11px; margin: 8px 0; }
    .synergy { color: #312e81; margin-top: 8px; }
  </style>
</head>
<body>
  <h1>Guía Completa de Indicadores Cava — Macro &amp; Liquidez</h1>
  <p class="subtitle">Recopilación didáctica y operativa de todos los gráficos e indicadores del módulo Macro Cava en Meridian Wyckoff (FRED API + Yahoo Finance).</p>
  ${sectionsHtml}
</body>
</html>`);
    printWin.document.close();
    printWin.focus();
    printWin.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-2 sm:p-4 backdrop-blur-sm"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Documento completo de Indicadores Cava"
    >
      <div
        className="flex h-[92vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-slate-700 bg-[#0D1424] shadow-2xl shadow-black/80"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Barra superior del documento */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 bg-[#090E1A] px-5 py-3.5 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-sky-500/35 bg-sky-500/10 text-sky-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="truncate text-base font-display font-bold text-white">
                Manual Completo de Indicadores Cava (Macro &amp; Liquidez)
              </h2>
              <p className="text-[11px] font-mono text-slate-400">
                Recopilación técnica y práctica de los {orderedGuides.length} gráficos e indicadores del módulo
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0F1523] px-3 py-1.5 text-xs font-mono text-slate-300 transition hover:border-slate-500 hover:text-white cursor-pointer"
              title="Imprimir o guardar como PDF"
            >
              <Printer className="h-3.5 w-3.5 text-sky-400" />
              Imprimir / PDF
            </button>
            <button
              type="button"
              onClick={handleDownloadMarkdown}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-3 py-1.5 text-xs font-mono font-semibold text-emerald-300 transition hover:bg-emerald-500/20 cursor-pointer"
              title="Descargar documento completo en formato Markdown (.md)"
            >
              <Download className="h-3.5 w-3.5" />
              Descargar .md
            </button>
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-800 bg-[#0F1523] p-1.5 text-slate-400 hover:border-slate-600 hover:text-white cursor-pointer"
              title="Cerrar documento"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Cuerpo: Índice lateral + Documento completo */}
        <div className="flex flex-1 min-h-0">
          {/* Índice lateral */}
          <aside className="hidden md:flex w-72 shrink-0 flex-col border-r border-slate-800 bg-[#0A0F1C]">
            <div className="p-3 border-b border-slate-800/80">
              <div className="relative">
                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-500" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar indicador..."
                  className="w-full rounded-lg border border-slate-800 bg-[#0F1523] pl-8 pr-3 py-1.5 text-xs text-slate-200 placeholder-slate-500 focus:border-sky-500/50 focus:outline-none"
                />
              </div>
            </div>

            <nav className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {filteredGuides.map((g, idx) => {
                const isActive = activeId === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => jumpToSection(g.id)}
                    className={`w-full rounded-lg px-3 py-2 text-left transition cursor-pointer ${
                      isActive
                        ? 'border border-sky-500/40 bg-sky-500/15 text-white'
                        : 'border border-transparent text-slate-400 hover:bg-slate-800/50 hover:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-xs font-semibold">
                        {String(idx + 1).padStart(2, '0')}. {g.shortTitle}
                      </span>
                      <span className="shrink-0 text-[10px] font-mono text-slate-500">
                        {g.ticker}
                      </span>
                    </div>
                    <div className="mt-0.5 truncate text-[10px] font-mono text-slate-500">
                      {g.categoryLabel}
                    </div>
                  </button>
                );
              })}
            </nav>
          </aside>

          {/* Contenido del documento */}
          <div
            ref={contentRef}
            className="flex-1 overflow-y-auto px-5 sm:px-8 py-6 space-y-10 scroll-smooth"
          >
            {/* Portada / Introducción del documento */}
            <div className="rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-950/35 via-[#0B101B] to-[#0B101B] p-6 space-y-3">
              <div className="text-[11px] font-mono uppercase tracking-widest text-sky-400">
                Documento de Referencia · Metodología José Luis Cava
              </div>
              <h1 className="text-xl sm:text-2xl font-display font-bold text-white">
                Guía Completa de los Indicadores Macro y de Liquidez
              </h1>
              <p className="text-sm text-slate-300 leading-relaxed">
                Este documento recopila de forma detallada cada uno de los gráficos e indicadores
                integrados en la pestaña <strong className="text-white">Macro Cava</strong> de
                Meridian Wyckoff. Su objetivo es servir como manual de consulta rápida y profunda:
                explica qué mide cada serie oficial (FRED y Yahoo Finance), por qué mueve el mercado,
                cómo interpretar el semáforo de tres colores y cómo aplicar cada lectura mediante
                ejemplos reales e históricos.
              </p>
              <div className="flex flex-wrap gap-2 pt-1">
                {orderedGuides.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => jumpToSection(g.id)}
                    className="rounded-md border border-slate-700/80 bg-[#0F1523] px-2.5 py-1 text-[11px] font-mono text-slate-300 hover:border-sky-500/50 hover:text-sky-200 cursor-pointer"
                  >
                    {g.shortTitle}
                  </button>
                ))}
              </div>
            </div>

            {/* Capítulos por indicador */}
            {filteredGuides.map((guide, index) => (
              <article
                key={guide.id}
                id={`cava-doc-${guide.id}`}
                className="scroll-mt-6 rounded-2xl border border-slate-800 bg-[#0B101B]/80 p-6 space-y-5 shadow-lg shadow-black/25"
              >
                {/* Encabezado de capítulo */}
                <header className="border-b border-slate-800 pb-4">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono">
                    <span className="rounded border border-sky-500/35 bg-sky-500/10 px-2 py-0.5 text-sky-300 font-semibold">
                      CAPÍTULO {String(index + 1).padStart(2, '0')}
                    </span>
                    <span className="rounded border border-slate-700 bg-slate-800/80 px-2 py-0.5 text-slate-300">
                      {guide.categoryLabel}
                    </span>
                    <span className="rounded border border-slate-800 bg-[#0F1523] px-2 py-0.5 text-emerald-300">
                      {guide.ticker}
                    </span>
                    <span className="text-slate-500">{guide.source}</span>
                  </div>
                  <h2 className="mt-2.5 text-lg sm:text-xl font-display font-bold text-white">
                    {guide.title}
                  </h2>
                </header>

                {/* Qué es */}
                <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
                    Qué es y por qué importa
                  </h3>
                  {guide.whatIsIt.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

                {/* Cómo funciona */}
                <div className="space-y-2.5 text-sm text-slate-300 leading-relaxed">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
                    Mecánica e interpretación del gráfico
                  </h3>
                  {guide.howItWorks.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>

                {/* Fórmula */}
                <div className="rounded-xl border border-slate-800 bg-[#070B14] px-4 py-3">
                  <div className="flex items-center gap-1.5 text-[11px] font-mono font-semibold uppercase tracking-wider text-emerald-400">
                    <Calculator className="h-3.5 w-3.5" />
                    Fórmula, métricas y fuente oficial
                  </div>
                  <p className="mt-1 text-xs font-mono text-slate-300 leading-relaxed">
                    {guide.formulaAndData}
                  </p>
                </div>

                {/* Reglas del semáforo */}
                <div className="space-y-2">
                  <h3 className="text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
                    Reglas del Semáforo
                  </h3>
                  <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
                    <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/20 p-3">
                      <div className="text-[11px] font-mono font-bold text-emerald-400">
                        ● ALCISTA
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {guide.signalRules.alcista}
                      </p>
                    </div>
                    <div className="rounded-lg border border-amber-500/30 bg-amber-950/20 p-3">
                      <div className="text-[11px] font-mono font-bold text-amber-400">
                        ● NEUTRAL
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {guide.signalRules.neutral}
                      </p>
                    </div>
                    <div className="rounded-lg border border-rose-500/30 bg-rose-950/20 p-3">
                      <div className="text-[11px] font-mono font-bold text-rose-400">
                        ● ALERTA
                      </div>
                      <p className="mt-1 text-xs text-slate-300 leading-relaxed">
                        {guide.signalRules.alerta}
                      </p>
                    </div>
                  </div>
                </div>

                {/* Aplicación operativa */}
                <div className="space-y-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-sky-400">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    Aplicación práctica en tu operativa
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-300 leading-relaxed">
                    {guide.howToUseInTrading.map((tip, i) => (
                      <li key={i} className="flex items-start gap-2">
                        <span className="mt-0.5 font-mono text-sky-400">▸</span>
                        <span>{tip}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                {/* Ejemplos */}
                <div className="space-y-2.5">
                  <h3 className="flex items-center gap-1.5 text-xs font-mono font-bold uppercase tracking-widest text-amber-400">
                    <Lightbulb className="h-3.5 w-3.5" />
                    Ejemplos históricos y prácticos
                  </h3>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {guide.examples.map((ex, i) => (
                      <div
                        key={i}
                        className="rounded-xl border border-amber-500/25 bg-amber-950/15 p-3.5 space-y-1.5 text-xs leading-relaxed"
                      >
                        <h4 className="font-semibold text-amber-200">{ex.title}</h4>
                        <p className="text-slate-300">
                          <strong className="font-mono text-slate-100">Escenario:</strong>{' '}
                          {ex.scenario}
                        </p>
                        <p className="text-slate-300">
                          <strong className="font-mono text-sky-300">Lectura:</strong>{' '}
                          {ex.reading}
                        </p>
                        <p className="text-slate-200">
                          <strong className="font-mono text-emerald-300">Desenlace:</strong>{' '}
                          {ex.outcome}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Sinergias */}
                <div className="flex items-start gap-2 rounded-lg border border-indigo-500/25 bg-indigo-950/20 px-3.5 py-2.5 text-xs text-slate-300">
                  <Link2 className="h-4 w-4 shrink-0 text-indigo-400 mt-0.5" />
                  <div>
                    <strong className="font-mono text-indigo-300">Sinergias: </strong>
                    {guide.synergies}
                  </div>
                </div>
              </article>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
