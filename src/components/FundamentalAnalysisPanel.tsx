import React, { useId, useMemo, useState } from 'react';
import { Info } from 'lucide-react';
import type { AssetProfile } from '../types/market';
import {
  formatAssetPrice,
  formatCompactCurrency,
  formatNumber,
  formatPercent,
  formatPrice,
  resolveAssetYieldPct,
} from '../utils/formatters';
import {
  FUNDAMENTAL_GLOSSARY,
  getAssetSourceSummary,
} from '../utils/fundamentalGlossary';
import {
  computeSectorBenchmarks,
  evaluateMetricComparison,
  type ComparisonVerdict,
  type MetricDirection,
} from '../utils/sectorBenchmarks';
import { computeIntrinsicValue, resolvePegRatio } from '../utils/fundamentals';

interface FundamentalAnalysisPanelProps {
  asset: AssetProfile;
  allAssets?: AssetProfile[];
}

interface RatioTooltipProps {
  label: string;
  glossaryKey: string;
  placement?: 'top' | 'bottom';
  align?: 'left' | 'right';
}

const RatioTooltipLabel: React.FC<RatioTooltipProps> = ({
  label,
  glossaryKey,
  placement = 'top',
  align = 'left',
}) => {
  const [open, setOpen] = useState(false);
  const tooltipId = useId();
  const entry = FUNDAMENTAL_GLOSSARY[glossaryKey];

  if (!entry) {
    return <span className="text-slate-400">{label}</span>;
  }

  return (
    <span
      className="relative inline-flex items-center gap-1.5"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-describedby={open ? tooltipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen((v) => !v)}
        data-testid={`ratio-help-${glossaryKey}`}
        className="group inline-flex items-center gap-1 text-left text-slate-400 hover:text-slate-100 focus-visible:text-slate-100 focus:outline-none cursor-help"
      >
        <span className="underline decoration-dotted decoration-slate-600 underline-offset-4 group-hover:decoration-blue-400">
          {label}
        </span>
        <Info
          className="w-3 h-3 text-slate-500 group-hover:text-blue-400 shrink-0 transition-colors"
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          id={tooltipId}
          role="tooltip"
          data-testid={`ratio-tooltip-${glossaryKey}`}
          className={`absolute z-40 w-72 sm:w-80 p-3 rounded-lg bg-[#0B101B] border border-slate-700 shadow-2xl text-left pointer-events-none ${
            placement === 'bottom' ? 'top-full mt-2' : 'bottom-full mb-2'
          } ${align === 'right' ? 'right-0' : 'left-0'}`}
        >
          <p className="text-xs font-display font-semibold text-blue-300 mb-1">
            {entry.title}
          </p>
          <p className="text-[11px] leading-relaxed text-slate-200 mb-1.5">
            {entry.summary}
          </p>
          <p className="text-[10px] leading-relaxed text-slate-400 border-t border-slate-800 pt-1.5">
            <strong className="text-slate-300 font-medium">Cómo interpretarlo:</strong>{' '}
            {entry.interpretation}
          </p>
        </div>
      )}
    </span>
  );
};

function comparisonColorClass(verdict: ComparisonVerdict): string {
  if (verdict === 'better') return 'text-emerald-400';
  if (verdict === 'worse') return 'text-rose-400';
  return 'text-slate-100';
}

function comparisonTitle(verdict: ComparisonVerdict, sectorFormatted: string): string | undefined {
  if (verdict === 'better') return `Mejor que el promedio del sector (${sectorFormatted})`;
  if (verdict === 'worse') return `Peor que el promedio del sector (${sectorFormatted})`;
  return undefined;
}

interface ComparisonRow {
  key: string;
  label: string;
  assetFormatted: string;
  sectorFormatted: string;
  verdict: ComparisonVerdict;
}

export const FundamentalAnalysisPanel: React.FC<FundamentalAnalysisPanelProps> = ({
  asset,
  allAssets,
}) => {
  const f = asset.fundamentals;
  const sources = getAssetSourceSummary(asset);
  const [showConsensusSourceTip, setShowConsensusSourceTip] = useState(false);

  const sectorBenchmarks = useMemo(
    () => computeSectorBenchmarks(asset, allAssets && allAssets.length > 0 ? allAssets : [asset]),
    [asset, allAssets]
  );
  const avg = sectorBenchmarks.averages;

  const resolvedPeg = useMemo(() => resolvePegRatio(f), [f]);

  const intrinsic = useMemo(
    () =>
      computeIntrinsicValue({
        price: asset.price,
        assetClass: asset.assetClass,
        fundamentals: f,
      }),
    [asset.price, asset.assetClass, f]
  );

  const targetUpside =
    f.targetPrice !== null && asset.price > 0
      ? ((f.targetPrice - asset.price) / asset.price) * 100
      : null;

  const bd = f.consensusBreakdown;
  const totalAnalysts = bd
    ? bd.strongBuy + bd.buy + bd.hold + bd.sell + bd.strongSell
    : f.analystCount ?? 0;
  const buyTotal = bd ? bd.strongBuy + bd.buy : 0;
  const holdTotal = bd ? bd.hold : 0;
  const sellTotal = bd ? bd.sell + bd.strongSell : 0;

  const ratingColor =
    f.analystRating === 'Compra Fuerte' || f.analystRating === 'Compra'
      ? 'text-emerald-400'
      : f.analystRating === 'Infraponderar' ||
        f.analystRating === 'Venta' ||
        f.analystRating === 'Venta Fuerte'
      ? 'text-rose-400'
      : 'text-amber-400';

  const buildRow = (
    key: string,
    label: string,
    assetRaw: number | null | undefined,
    sectorRaw: number | null | undefined,
    direction: MetricDirection,
    formatter: (v: number | null | undefined) => string
  ): ComparisonRow => {
    const verdict = evaluateMetricComparison(assetRaw, sectorRaw, direction);
    return {
      key,
      label,
      assetFormatted: formatter(assetRaw),
      sectorFormatted: formatter(sectorRaw),
      verdict,
    };
  };

  const fmtX = (digits: number) => (v: number | null | undefined) =>
    v !== null && v !== undefined && Number.isFinite(v) ? `${formatNumber(v, digits)}x` : '—';

  const valuationMetrics: ComparisonRow[] = [
    buildRow(
      'marketCap',
      'Capitalización Bursátil',
      f.marketCap,
      avg.marketCap,
      'higher_is_better',
      (v) => formatCompactCurrency(v ?? null, asset.currency)
    ),
    buildRow('peRatio', 'PER (P/E TTM)', f.peRatio, avg.peRatio, 'lower_positive_is_better', fmtX(1)),
    buildRow(
      'forwardPe',
      'PER Estimado (Forward)',
      f.forwardPe,
      avg.forwardPe,
      'lower_positive_is_better',
      fmtX(1)
    ),
    buildRow('pegRatio', 'Ratio PEG', resolvedPeg, avg.pegRatio, 'lower_positive_is_better', fmtX(2)),
    buildRow(
      'pbRatio',
      'Precio / Valor Contable (P/VC)',
      f.pbRatio,
      avg.pbRatio,
      'lower_positive_is_better',
      fmtX(2)
    ),
    buildRow(
      'evToEbitda',
      'EV / EBITDA',
      f.evToEbitda,
      avg.evToEbitda,
      'lower_positive_is_better',
      fmtX(1)
    ),
    buildRow(
      'psRatio',
      'Precio / Ventas (P/S)',
      f.psRatio,
      avg.psRatio,
      'lower_positive_is_better',
      fmtX(2)
    ),
    buildRow('eps', 'BPA (EPS)', f.eps, null, 'none', (v) =>
      v !== null && v !== undefined ? formatPrice(v, asset.currency) : '—'
    ),
    {
      key: 'intrinsicValue',
      label: 'Valor Intrínseco Est.',
      assetFormatted: intrinsic ? formatAssetPrice(intrinsic.intrinsicValue, asset) : '—',
      sectorFormatted: '—',
      verdict: intrinsic
        ? intrinsic.upsidePct >= 10
          ? 'better'
          : intrinsic.upsidePct <= -10
          ? 'worse'
          : 'neutral'
        : 'neutral',
    },
  ];

  const qualityMetrics: ComparisonRow[] = [
    buildRow('roe', 'ROE (Rentabilidad Financiera)', f.roe, avg.roe, 'higher_is_better', (v) =>
      formatPercent(v ?? null, false)
    ),
    buildRow('roa', 'ROA (Rentabilidad s/ Activos)', f.roa, avg.roa, 'higher_is_better', (v) =>
      formatPercent(v ?? null, false)
    ),
    buildRow(
      'operatingMargin',
      'Margen Operativo',
      f.operatingMargin,
      avg.operatingMargin,
      'higher_is_better',
      (v) => formatPercent(v ?? null, false)
    ),
    buildRow('netMargin', 'Margen Neto', f.netMargin, avg.netMargin, 'higher_is_better', (v) =>
      formatPercent(v ?? null, false)
    ),
    buildRow(
      'revenueGrowthYoY',
      'Crecimiento Ingresos (YoY)',
      f.revenueGrowthYoY,
      avg.revenueGrowthYoY,
      'higher_is_better',
      (v) => formatPercent(v ?? null, true)
    ),
    buildRow(
      'epsGrowthYoY',
      'Crecimiento BPA (YoY)',
      f.epsGrowthYoY,
      avg.epsGrowthYoY,
      'higher_is_better',
      (v) => formatPercent(v ?? null, true)
    ),
    buildRow(
      'debtToEquity',
      'Deuda / Patrimonio',
      f.debtToEquity,
      avg.debtToEquity,
      'lower_is_better',
      fmtX(2)
    ),
    buildRow(
      'freeCashFlow',
      'Flujo de Caja Libre (FCF)',
      f.freeCashFlow,
      avg.freeCashFlow,
      'higher_is_better',
      (v) => formatCompactCurrency(v ?? null, asset.currency)
    ),
  ];

  const upsideVerdict = evaluateMetricComparison(
    targetUpside,
    avg.targetUpsidePct,
    'higher_is_better'
  );
  const dividendVerdict = evaluateMetricComparison(
    f.dividendYield,
    avg.dividendYield,
    'higher_is_better'
  );
  const recMeanVerdict = evaluateMetricComparison(
    f.recommendationMean,
    avg.recommendationMean,
    'lower_is_better'
  );

  const maxRev = Math.max(
    1,
    ...f.quarterlyFinancials.map((q) => Math.max(q.revenue, Math.abs(q.netIncome)))
  );

  return (
    <div className="space-y-5">
      {/* Asset Profile & Analyst Consensus */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-5">
        <div className="xl:col-span-2 bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-2 flex flex-col justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-display font-semibold text-slate-100">
                Perfil Fundamental y Tesis del Activo
              </h2>
              <span className="text-xs font-mono text-slate-400">
                {asset.sector} · {asset.country}
              </span>
            </div>
            <p className="text-xs leading-relaxed text-slate-300">{asset.description}</p>
            {f.macroLabel && (
              <div className="pt-2 border-t border-slate-800/80 space-y-1">
                <p className="text-xs font-medium text-blue-300">{f.macroLabel}</p>
                {f.macroNote && <p className="text-xs text-slate-400">{f.macroNote}</p>}
              </div>
            )}

            {/* Calculated Intrinsic Value Sub-panel */}
            {intrinsic ? (
              <div
                data-testid="fundamental-intrinsic-card"
                className="mt-2 pt-2.5 border-t border-slate-800/80 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <RatioTooltipLabel
                      label="Valor Intrínseco Calculado"
                      glossaryKey="intrinsicValue"
                      placement="bottom"
                    />
                    <span className="text-[10px] font-mono text-slate-500">
                      · {intrinsic.methodLabel}
                    </span>
                  </div>
                  <span
                    data-testid="fundamental-intrinsic-verdict"
                    className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                      intrinsic.verdict === 'Infravalorada'
                        ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/35'
                        : intrinsic.verdict === 'Sobrevalorada'
                        ? 'bg-rose-500/15 text-rose-300 border-rose-500/35'
                        : 'bg-amber-500/15 text-amber-300 border-amber-500/35'
                    }`}
                  >
                    {intrinsic.verdict}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 bg-[#0B101B] border border-slate-800/80 rounded-md p-2.5 text-xs">
                  <div>
                    <span className="text-[10px] text-slate-400 block">Valor Intrínseco</span>
                    <span
                      data-testid="fundamental-intrinsic-value"
                      className="font-mono text-sm font-bold text-slate-50 tabular-nums"
                    >
                      {formatAssetPrice(intrinsic.intrinsicValue, asset)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Cotización actual</span>
                    <span className="font-mono text-sm font-semibold text-slate-300 tabular-nums">
                      {formatAssetPrice(intrinsic.currentPrice, asset)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Potencial vs Intrínseco</span>
                    <span
                      data-testid="fundamental-intrinsic-upside"
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        intrinsic.upsidePct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercent(intrinsic.upsidePct, true)}
                    </span>
                  </div>
                  <div>
                    <span className="text-[10px] text-slate-400 block">Margen de seguridad</span>
                    <span
                      className={`font-mono text-sm font-semibold tabular-nums ${
                        intrinsic.marginOfSafetyPct >= 0 ? 'text-emerald-400' : 'text-rose-400'
                      }`}
                    >
                      {formatPercent(intrinsic.marginOfSafetyPct, true)}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400">
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                    {intrinsic.components.map((c) => (
                      <span key={c.id}>
                        {c.label}:{' '}
                        <span className="text-slate-200 font-semibold">
                          {formatAssetPrice(c.value, asset)}
                        </span>{' '}
                        <span className="text-slate-500">
                          ({Math.round(c.weight * 100)}%)
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div
                data-testid="fundamental-intrinsic-unavailable"
                className="mt-2 pt-2 border-t border-slate-800/80 text-[11px] text-slate-500"
              >
                Valor Intrínseco: No aplicable para {asset.assetClass} (calculado únicamente para acciones con BPA o FCF positivo).
              </div>
            )}
          </div>
          <div className="pt-2 border-t border-slate-800/60 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
            <span>
              Fuente perfil y métricas:{' '}
              <span className="text-slate-400">{sources.fundamentalsShort}</span>
            </span>
            {sectorBenchmarks.hasFundamentalBenchmark && (
              <span data-testid="sector-benchmark-summary">
                Comparativa: <span className="text-emerald-400">verde mejor</span> ·{' '}
                <span className="text-rose-400">rojo peor</span> vs sector ({sectorBenchmarks.groupLabel})
              </span>
            )}
          </div>
        </div>

        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 flex flex-col justify-between space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              {asset.assetClass === 'Bono' ? 'Consenso y Rendimiento' : 'Consenso y Dividendo'}
            </h3>
            <span
              data-testid="fundamental-analyst-rating"
              className={`text-xs font-semibold ${ratingColor}`}
            >
              {f.analystRating}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <RatioTooltipLabel label="Precio Objetivo" glossaryKey="targetPrice" placement="bottom" />
              <span className="font-mono text-sm font-semibold text-slate-100 tabular-nums block mt-0.5">
                {formatAssetPrice(f.targetPrice, asset)}
              </span>
              {targetUpside !== null && (
                <span
                  data-testid="consensus-upside-value"
                  data-comparison={upsideVerdict}
                  title={
                    avg.targetUpsidePct !== null
                      ? comparisonTitle(upsideVerdict, formatPercent(avg.targetUpsidePct, true))
                      : undefined
                  }
                  className={`block font-mono text-[11px] tabular-nums ${
                    upsideVerdict !== 'neutral'
                      ? comparisonColorClass(upsideVerdict)
                      : targetUpside >= 0
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                >
                  Potencial {formatPercent(targetUpside)}
                  {avg.targetUpsidePct !== null && (
                    <span className="text-slate-500">
                      {' '}
                      (Sec: {formatPercent(avg.targetUpsidePct, true)})
                    </span>
                  )}
                </span>
              )}
              {f.targetLow !== undefined &&
                f.targetLow !== null &&
                f.targetHigh !== undefined &&
                f.targetHigh !== null && (
                  <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                    Rango: {formatAssetPrice(f.targetLow, asset)} –{' '}
                    {formatAssetPrice(f.targetHigh, asset)}
                  </span>
                )}
            </div>
            <div>
              {(() => {
                const isBond = asset.assetClass === 'Bono';
                const resolvedYield = resolveAssetYieldPct(asset);
                return (
                  <>
                    <RatioTooltipLabel
                      label={isBond ? 'Rendimiento Actual' : 'Rentab. Dividendo'}
                      glossaryKey={isBond ? 'currentYield' : 'dividendYield'}
                      placement="bottom"
                      align="right"
                    />
                    <span
                      data-testid={isBond ? 'fundamental-current-yield' : 'fundamental-dividend-yield'}
                      data-comparison={dividendVerdict}
                      title={
                        avg.dividendYield !== null
                          ? comparisonTitle(dividendVerdict, formatPercent(avg.dividendYield, false))
                          : undefined
                      }
                      className={`font-mono text-sm font-semibold tabular-nums block mt-0.5 ${
                        isBond
                          ? resolvedYield !== null
                            ? 'text-emerald-300'
                            : 'text-slate-100'
                          : comparisonColorClass(dividendVerdict)
                      }`}
                    >
                      {resolvedYield !== null ? formatPercent(resolvedYield, false) : '—'}
                    </span>
                    {!isBond && avg.dividendYield !== null && (
                      <span className="block font-mono text-[10px] text-slate-500 tabular-nums">
                        Prom. sector: {formatPercent(avg.dividendYield, false)}
                      </span>
                    )}
                    {f.dividendRate !== undefined && f.dividendRate !== null && f.dividendRate > 0 && (
                      <span className="block font-mono text-[11px] text-slate-300 tabular-nums">
                        {formatPrice(f.dividendRate, asset.currency)} / año
                      </span>
                    )}
                    {isBond ? (
                      <div className="space-y-0.5 mt-1 text-[11px] font-mono text-slate-400 tabular-nums">
                        {f.couponPct !== undefined && f.couponPct !== null && (
                          <div>Cupón nominal: {formatPercent(f.couponPct, false)}</div>
                        )}
                        {f.yieldToMaturityPct !== undefined && f.yieldToMaturityPct !== null && (
                          <div>TIR (YTM): {formatPercent(f.yieldToMaturityPct, false)}</div>
                        )}
                        {f.maturityDate && <div>Vencimiento: {f.maturityDate}</div>}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1 mt-0.5 text-[11px] text-slate-400">
                        <RatioTooltipLabel
                          label="Payout:"
                          glossaryKey="payoutRatio"
                          placement="bottom"
                          align="right"
                        />
                        <span className="font-mono tabular-nums">
                          {f.payoutRatio !== null ? formatPercent(f.payoutRatio, false) : '—'}
                        </span>
                        {avg.payoutRatio !== null && (
                          <span className="font-mono text-[10px] text-slate-500 tabular-nums">
                            (Sec: {formatPercent(avg.payoutRatio, false)})
                          </span>
                        )}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>

          {/* Analyst Consensus Vote Distribution when available */}
          {bd && totalAnalysts > 0 ? (
            <div className="pt-2 border-t border-slate-800/80 space-y-1.5">
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400 tabular-nums">
                <span>{totalAnalysts} analistas</span>
                {f.recommendationMean !== null && f.recommendationMean !== undefined && (
                  <span className="inline-flex items-center gap-1 font-sans">
                    <RatioTooltipLabel
                      label="Índice:"
                      glossaryKey="recommendationMean"
                      placement="top"
                      align="right"
                    />
                    <span
                      data-testid="consensus-mean-value"
                      data-comparison={recMeanVerdict}
                      title={
                        avg.recommendationMean !== null
                          ? comparisonTitle(recMeanVerdict, `${formatNumber(avg.recommendationMean, 2)} / 5`)
                          : undefined
                      }
                      className={`font-mono font-semibold ${comparisonColorClass(recMeanVerdict)}`}
                    >
                      {formatNumber(f.recommendationMean, 2)} / 5
                    </span>
                    {avg.recommendationMean !== null && (
                      <span className="font-mono text-[10px] text-slate-500">
                        (Sec: {formatNumber(avg.recommendationMean, 2)})
                      </span>
                    )}
                  </span>
                )}
              </div>
              <div
                className="h-1.5 w-full rounded-full overflow-hidden flex bg-slate-800"
                aria-label={`Distribución de consenso: ${buyTotal} compra, ${holdTotal} mantener, ${sellTotal} venta`}
              >
                {buyTotal > 0 && (
                  <div
                    className="bg-emerald-500 h-full"
                    style={{ width: `${(buyTotal / totalAnalysts) * 100}%` }}
                  />
                )}
                {holdTotal > 0 && (
                  <div
                    className="bg-amber-400 h-full"
                    style={{ width: `${(holdTotal / totalAnalysts) * 100}%` }}
                  />
                )}
                {sellTotal > 0 && (
                  <div
                    className="bg-rose-500 h-full"
                    style={{ width: `${(sellTotal / totalAnalysts) * 100}%` }}
                  />
                )}
              </div>
              <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-slate-400">
                <span className="text-emerald-400">Compra: {buyTotal}</span>
                <span className="text-amber-400">Mantener: {holdTotal}</span>
                <span className="text-rose-400">Venta: {sellTotal}</span>
              </div>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-800/80 text-[10px] font-mono text-slate-500">
              {asset.dataSource === 'live'
                ? 'Sin cobertura de consenso de analistas para este instrumento'
                : 'Estimación de referencia según múltiplos actuales'}
            </div>
          )}

          {/* Discrete Source Line for Consensus & Dividend */}
          <div
            data-testid="consensus-source-line"
            className="relative pt-1.5 border-t border-slate-800/60 flex items-center justify-between gap-2 text-[10px] font-mono text-slate-500"
          >
            <span className="truncate">
              Fuente: <span className="text-slate-400">{sources.consensusShort}</span>
            </span>
            <button
              type="button"
              onMouseEnter={() => setShowConsensusSourceTip(true)}
              onMouseLeave={() => setShowConsensusSourceTip(false)}
              onFocus={() => setShowConsensusSourceTip(true)}
              onBlur={() => setShowConsensusSourceTip(false)}
              onClick={() => setShowConsensusSourceTip((v) => !v)}
              aria-label="Detalle de fuentes de consenso y dividendo"
              className="text-slate-500 hover:text-blue-400 shrink-0 cursor-help"
            >
              <Info className="w-3 h-3" aria-hidden="true" />
            </button>
            {showConsensusSourceTip && (
              <div
                role="tooltip"
                className="absolute right-0 bottom-full mb-1.5 z-40 w-72 p-2.5 rounded-lg bg-[#0B101B] border border-slate-700 shadow-2xl text-[11px] font-sans text-slate-300 leading-relaxed"
              >
                {sources.consensusDetail}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Valuation & Profitability Grids (no overflow-hidden so hover tooltips never clip) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Card 1: Valuation Multiples vs Sector Average */}
        <div className="bg-[#111827] border border-slate-800 rounded-lg">
          <div className="px-4 py-3 border-b border-slate-800 rounded-t-lg flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Múltiplos de Valoración
            </h3>
            <span
              title={sources.fundamentalsDetail}
              className="text-[10px] font-mono text-slate-500"
            >
              Fuente: {sources.fundamentalsShort}
            </span>
          </div>

          <div className="px-4 py-2 bg-[#0D1320] border-b border-slate-800 grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.9fr)] gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-500">
            <span>Indicador</span>
            <span className="text-right font-mono">{asset.ticker}</span>
            <span className="text-right">Prom. Sector</span>
          </div>

          <div className="divide-y divide-slate-800/70">
            {valuationMetrics.map((m, idx) => (
              <div
                key={m.key}
                className="px-4 py-2.5 grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.9fr)] items-center gap-2 text-xs hover:bg-slate-800/30"
              >
                <div className="min-w-0">
                  <RatioTooltipLabel
                    label={m.label}
                    glossaryKey={m.key}
                    placement={idx < 3 ? 'bottom' : 'top'}
                  />
                </div>
                <span
                  data-testid={`metric-value-${m.key}`}
                  data-comparison={m.verdict}
                  title={comparisonTitle(m.verdict, m.sectorFormatted)}
                  className={`text-right font-mono font-semibold tabular-nums ${comparisonColorClass(
                    m.verdict
                  )}`}
                >
                  {m.assetFormatted}
                </span>
                <span
                  data-testid={`sector-avg-${m.key}`}
                  className="text-right font-mono text-slate-400 tabular-nums"
                >
                  {m.sectorFormatted}
                </span>
              </div>
            ))}
          </div>

          <div className="px-4 py-2 border-t border-slate-800/70 rounded-b-lg bg-[#0D1320]/60 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
            <span>{sectorBenchmarks.sourceNote}</span>
            <span>
              <span className="text-emerald-400">Verde</span> mejor ·{' '}
              <span className="text-rose-400">Rojo</span> peor
            </span>
          </div>
        </div>

        {/* Card 2: Profitability, Growth & Solvency vs Sector Average */}
        <div className="bg-[#111827] border border-slate-800 rounded-lg">
          <div className="px-4 py-3 border-b border-slate-800 rounded-t-lg flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Rentabilidad, Crecimiento y Solvencia
            </h3>
            <span
              title={sources.fundamentalsDetail}
              className="text-[10px] font-mono text-slate-500"
            >
              Fuente: {sources.fundamentalsShort}
            </span>
          </div>

          <div className="px-4 py-2 bg-[#0D1320] border-b border-slate-800 grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.9fr)] gap-2 text-[10px] font-medium uppercase tracking-wider text-slate-500">
            <span>Indicador</span>
            <span className="text-right font-mono">{asset.ticker}</span>
            <span className="text-right">Prom. Sector</span>
          </div>

          <div className="divide-y divide-slate-800/70">
            {qualityMetrics.map((m, idx) => (
              <div
                key={m.key}
                className="px-4 py-2.5 grid grid-cols-[minmax(0,1.4fr)_minmax(0,0.85fr)_minmax(0,0.9fr)] items-center gap-2 text-xs hover:bg-slate-800/30"
              >
                <div className="min-w-0">
                  <RatioTooltipLabel
                    label={m.label}
                    glossaryKey={m.key}
                    placement={idx < 3 ? 'bottom' : 'top'}
                  />
                </div>
                <span
                  data-testid={`metric-value-${m.key}`}
                  data-comparison={m.verdict}
                  title={comparisonTitle(m.verdict, m.sectorFormatted)}
                  className={`text-right font-mono font-semibold tabular-nums ${comparisonColorClass(
                    m.verdict
                  )}`}
                >
                  {m.assetFormatted}
                </span>
                <span
                  data-testid={`sector-avg-${m.key}`}
                  className="text-right font-mono text-slate-400 tabular-nums"
                >
                  {m.sectorFormatted}
                </span>
              </div>
            ))}
          </div>

          <div className="px-4 py-2 border-t border-slate-800/70 rounded-b-lg bg-[#0D1320]/60 flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-500">
            <span>{sectorBenchmarks.sourceNote}</span>
            <span>
              <span className="text-emerald-400">Verde</span> mejor ·{' '}
              <span className="text-rose-400">Rojo</span> peor
            </span>
          </div>
        </div>
      </div>

      {/* Quarterly Revenue & Net Income Chart */}
      {f.quarterlyFinancials.length > 0 && (
        <div className="bg-[#111827] border border-slate-800 rounded-lg p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Evolución Trimestral de Ingresos y Beneficio Neto
              </h3>
              <p className="text-xs text-slate-400">
                Cifras en miles de millones ({asset.currency}) · Fuente:{' '}
                <span className="font-mono text-[11px] text-slate-400">{sources.quarterlyShort}</span>
              </p>
            </div>
            <div className="flex items-center gap-4 text-xs text-slate-300">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-blue-500 inline-block" aria-hidden="true" />
                Ingresos
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-xs bg-emerald-500 inline-block" aria-hidden="true" />
                Beneficio Neto
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2">
            {f.quarterlyFinancials.map((q) => {
              const revHeight = Math.max(8, (q.revenue / maxRev) * 100);
              const netHeight = Math.max(4, (Math.max(0, q.netIncome) / maxRev) * 100);
              return (
                <div key={q.period} className="space-y-2">
                  <div className="h-28 flex items-end justify-center gap-2 border-b border-slate-800 pb-1">
                    <div
                      className="w-7 bg-blue-500/85 rounded-t-xs transition-all"
                      style={{ height: `${revHeight}%` }}
                      title={`Ingresos ${q.period}: ${formatNumber(q.revenue, 2)} MM`}
                    />
                    <div
                      className="w-7 bg-emerald-500/85 rounded-t-xs transition-all"
                      style={{ height: `${netHeight}%` }}
                      title={`Beneficio ${q.period}: ${formatNumber(q.netIncome, 2)} MM`}
                    />
                  </div>
                  <div className="text-center space-y-0.5">
                    <p className="text-xs font-medium text-slate-200">{q.period}</p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums">
                      Ing: {formatNumber(q.revenue, 1)} · BN: {formatNumber(q.netIncome, 2)}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
