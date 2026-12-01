import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  BookOpen,
  Check,
  Clock,
  Code2,
  Copy,
  Database,
  RefreshCw,
  Terminal,
  X,
} from 'lucide-react';
import type { MacroDashboardResponse } from '../../../../server/macroCava/types';
import { getMacroGuideById } from '../data/macroCavaGuides';
import { IndicatorCard } from './IndicatorCard';
import { IndicatorDeepDiveModal } from './IndicatorDeepDiveModal';
import { MacroCavaGuideModal } from './MacroCavaGuideModal';
import { NetLiquidityChart } from './NetLiquidityChart';
import { RegimeBanner } from './RegimeBanner';

interface MacroCavaViewProps {
  onAnalyzeTicker?: (ticker: string, title: string) => void;
}

function formatDateTime(isoStr: string | undefined): string {
  if (!isoStr) return '—';
  try {
    const dt = new Date(isoStr);
    return dt.toLocaleString('es-ES', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return isoStr;
  }
}

export const MacroCavaView: React.FC<MacroCavaViewProps> = ({ onAnalyzeTicker }) => {
  const [data, setData] = useState<MacroDashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [activeGuideId, setActiveGuideId] = useState<string | null>(null);
  const [showFullDocModal, setShowFullDocModal] = useState(false);
  const [fullDocFocusId, setFullDocFocusId] = useState<string | null>(null);
  const [dynamicHelpEnabled, setDynamicHelpEnabled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return true;
    try {
      const saved = window.localStorage.getItem('meridian_macro_cava_dynamic_help');
      return saved === null ? true : saved === 'true';
    } catch {
      return true;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(
        'meridian_macro_cava_dynamic_help',
        String(dynamicHelpEnabled)
      );
    } catch {
      // ignore storage errors
    }
  }, [dynamicHelpEnabled]);

  const activeGuide = useMemo(
    () => (activeGuideId ? getMacroGuideById(activeGuideId) || null : null),
    [activeGuideId]
  );

  const handleOpenFullDocument = useCallback((focusId?: string) => {
    setFullDocFocusId(focusId || null);
    setShowFullDocModal(true);
  }, []);

  const loadDashboard = useCallback(async (isRefresh = false) => {
    try {
      setError(null);
      if (isRefresh) setRefreshing(true);
      else setLoading(true);

      const endpoint = isRefresh ? '/api/macro-cava/refresh' : '/api/macro-cava/dashboard';
      const response = await fetch(endpoint, { method: isRefresh ? 'POST' : 'GET' });

      if (!response.ok) {
        let detail = `HTTP ${response.status}`;
        try {
          const errJson = (await response.json()) as { detail?: string };
          if (errJson?.detail) detail = errJson.detail;
        } catch {
          // keep generic HTTP message
        }
        throw new Error(detail);
      }

      const json = (await response.json()) as MacroDashboardResponse;
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'No se pudieron descargar los datos macroeconómicos (FRED / Yahoo Finance).'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  const groupedIndicators = useMemo(() => {
    const list = data?.indicators || [];
    return {
      pillars: list.filter((i) => i.category === 'pillar'),
      macro: list.filter((i) => i.category === 'macro'),
      reference: list.filter((i) => i.category === 'reference'),
    };
  }, [data]);

  const handleCopyJson = async () => {
    if (!data?.signals_summary) return;
    try {
      await navigator.clipboard.writeText(JSON.stringify(data.signals_summary, null, 2));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div className="flex-1 flex flex-col min-h-0 bg-[#0B101B] text-slate-100 overflow-y-auto">
      {/* Sub-barra de cabecera Macro Cava */}
      <div className="border-b border-slate-800 bg-[#0F1523] px-4 lg:px-6 py-3 shrink-0">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-emerald-500/35 bg-emerald-500/10 text-emerald-400">
              <Terminal className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-sm sm:text-base font-display font-bold tracking-tight text-white flex items-center gap-2">
                INDICADORES CAVA
                <span className="hidden sm:inline-block rounded border border-slate-700 bg-[#0B101B] px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400">
                  MACRO &amp; LIQUIDEZ
                </span>
              </h1>
              <p className="text-[11px] font-mono text-slate-400">
                FRED API + Yahoo Finance · Alineación S&amp;P 500 (ffill)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {data?.metadata && (
              <div className="hidden md:flex items-center gap-3 rounded-lg border border-slate-800 bg-[#0B101B] px-3 py-1.5 text-[11px] font-mono text-slate-400">
                <span className="inline-flex items-center gap-1.5">
                  <Database className="h-3.5 w-3.5 text-sky-400" />
                  {data.metadata.cache_hit ? 'Caché local (4h)' : 'Sync Live'}
                </span>
                <span className="text-slate-600">|</span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5 text-slate-400" />
                  {formatDateTime(data.metadata.last_updated)}
                </span>
              </div>
            )}

            <div className="inline-flex items-center rounded-lg border border-sky-500/40 bg-sky-500/10 overflow-hidden">
              <label
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-mono text-slate-200 hover:bg-sky-500/15 cursor-pointer select-none border-r border-sky-500/30"
                title="Activar o desactivar la ventana de ayuda emergente al pasar el ratón por los gráficos"
              >
                <input
                  type="checkbox"
                  checked={dynamicHelpEnabled}
                  onChange={(e) => setDynamicHelpEnabled(e.target.checked)}
                  className="h-3.5 w-3.5 rounded border-slate-600 bg-[#0B101B] accent-sky-400 cursor-pointer"
                />
                <span>Ayuda dinámica</span>
              </label>

              <button
                type="button"
                onClick={() => handleOpenFullDocument()}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-sky-200 transition hover:bg-sky-500/25 hover:text-white cursor-pointer"
                title="Abrir documento completo con la guía detallada de cada indicador"
              >
                <BookOpen className="h-3.5 w-3.5 text-sky-300" />
                Información
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowJsonModal(true)}
              disabled={!data?.signals_summary}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-1.5 text-xs font-mono text-slate-300 transition hover:border-slate-500 hover:text-white disabled:opacity-40 cursor-pointer"
            >
              <Code2 className="h-3.5 w-3.5 text-sky-400" />
              signals_summary
            </button>

            <button
              type="button"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing || loading}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-3.5 py-1.5 text-xs font-mono font-semibold text-emerald-300 transition hover:bg-emerald-500/25 disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {refreshing ? 'Actualizando...' : 'Actualizar Datos'}
            </button>
          </div>
        </div>
      </div>

      {/* Contenido principal */}
      <div className="mx-auto w-full max-w-[1440px] flex-1 space-y-6 px-4 lg:px-6 py-6">
        {error && (
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-rose-500/40 bg-rose-950/40 p-4 text-sm text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 text-rose-400 mt-0.5" />
              <div>
                <div className="font-semibold text-rose-100">
                  Error al cargar datos macroeconómicos
                </div>
                <p className="text-xs font-mono text-rose-300 mt-0.5">{error}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => void loadDashboard(false)}
              className="shrink-0 rounded-lg border border-rose-400/40 bg-rose-500/20 px-3 py-1.5 text-xs font-mono font-semibold text-rose-100 hover:bg-rose-500/30 cursor-pointer"
            >
              Reintentar
            </button>
          </div>
        )}

        {data?.metadata?.warnings && data.metadata.warnings.length > 0 && (
          <div className="rounded-lg border border-amber-500/35 bg-amber-950/30 px-4 py-2.5 text-xs font-mono text-amber-200">
            <strong className="text-amber-300">Avisos de descarga:</strong>{' '}
            {data.metadata.warnings.join(' · ')}
          </div>
        )}

        {loading && !data ? (
          <div className="space-y-6 animate-pulse">
            <div className="h-40 rounded-xl border border-slate-800 bg-[#0F1523] p-6 flex flex-col justify-center gap-3">
              <div className="h-4 w-56 rounded bg-slate-800" />
              <div className="h-7 w-96 rounded bg-slate-800" />
              <p className="text-xs font-mono text-slate-400 mt-2">
                Descargando series oficiales de FRED y Yahoo Finance (la primera carga inicializa la caché local de 6 años)...
              </p>
            </div>
            <div className="h-[460px] rounded-xl border border-slate-800 bg-[#0F1523]/70" />
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="h-56 rounded-xl border border-slate-800 bg-[#0F1523]/70" />
              <div className="h-56 rounded-xl border border-slate-800 bg-[#0F1523]/70" />
              <div className="h-56 rounded-xl border border-slate-800 bg-[#0F1523]/70" />
            </div>
          </div>
        ) : data ? (
          <>
            <RegimeBanner
              regimeDetail={data.regime_detail}
              signalsSummary={data.signals_summary}
              onOpenGuide={setActiveGuideId}
              dynamicHelpEnabled={dynamicHelpEnabled}
            />

            <NetLiquidityChart
              series={data.chart_series}
              components={data.net_liquidity_components}
              onOpenGuide={setActiveGuideId}
              dynamicHelpEnabled={dynamicHelpEnabled}
            />

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-semibold uppercase tracking-widest text-slate-400">
                  01 · Pilares Críticos del Semáforo Global
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Puntuación: ALCISTA (+1) · NEUTRAL (0) · ALERTA (−1)
                  {dynamicHelpEnabled
                    ? ' · Pasa el ratón sobre cada gráfico para ver la ayuda'
                    : ''}
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedIndicators.pillars.map((ind) => (
                  <IndicatorCard
                    key={ind.id}
                    indicator={ind}
                    onOpenGuide={setActiveGuideId}
                    dynamicHelpEnabled={dynamicHelpEnabled}
                  />
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-semibold uppercase tracking-widest text-slate-400">
                  02 · Entorno Macro, Curva de Tipos y Masa Monetaria M2
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  FRED + Bono 10Y (^TNX)
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {groupedIndicators.macro.map((ind) => (
                  <IndicatorCard
                    key={ind.id}
                    indicator={ind}
                    onOpenGuide={setActiveGuideId}
                    dynamicHelpEnabled={dynamicHelpEnabled}
                  />
                ))}
              </div>
            </section>

            <section className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-mono font-semibold uppercase tracking-widest text-slate-400">
                  03 · Activos de Referencia y Termómetros de Liquidez Global
                </h3>
                <span className="text-[11px] font-mono text-slate-500">
                  Contraste de precios y condiciones financieras (clic en «Analizar» para abrir en Terminal)
                </span>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4">
                {groupedIndicators.reference.map((ind) => (
                  <IndicatorCard
                    key={ind.id}
                    indicator={ind}
                    onAnalyzeTicker={onAnalyzeTicker}
                    onOpenGuide={setActiveGuideId}
                    dynamicHelpEnabled={dynamicHelpEnabled}
                  />
                ))}
              </div>
            </section>
          </>
        ) : null}
      </div>

      {/* Modal JSON signals_summary */}
      {showJsonModal && data?.signals_summary && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={() => setShowJsonModal(false)}
        >
          <div
            className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0F1523] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
              <div className="flex items-center gap-2">
                <Code2 className="h-4 w-4 text-sky-400" />
                <h3 className="text-sm font-mono font-semibold text-white">
                  signals_summary (Exportación Cuantitativa JSON)
                </h3>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopyJson()}
                  className="inline-flex items-center gap-1.5 rounded border border-slate-700 bg-[#0B101B] px-2.5 py-1 text-xs font-mono text-slate-300 hover:text-white cursor-pointer"
                >
                  {copied ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-400" />
                      Copiado
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5" />
                      Copiar
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowJsonModal(false)}
                  className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
            <pre className="max-h-[70vh] overflow-auto bg-[#0B101B] p-5 text-xs font-mono text-emerald-300 leading-relaxed">
              {JSON.stringify(data.signals_summary, null, 2)}
            </pre>
          </div>
        </div>
      )}

      {/* Modal de explicación extensa y ejemplos de un indicador concreto */}
      <IndicatorDeepDiveModal
        guide={activeGuide}
        onClose={() => setActiveGuideId(null)}
        onSelectGuide={(id) => setActiveGuideId(id)}
        onOpenFullDocument={(focusId) => handleOpenFullDocument(focusId)}
      />

      {/* Documento completo de referencia (botón Información) */}
      <MacroCavaGuideModal
        open={showFullDocModal}
        initialSectionId={fullDocFocusId}
        onClose={() => setShowFullDocModal(false)}
      />
    </div>
  );
};
