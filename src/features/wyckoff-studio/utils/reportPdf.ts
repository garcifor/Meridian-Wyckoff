import type { WyckoffCanvasChart } from '../chart/WyckoffCanvasChart';
import { BIAS_LABELS, STRUCT_LABELS } from '../engine/constants';
import { autoAnalyzeWyckoff } from '../engine/copilot';
import { computeVolumeProfile, evaluateRangeFootprints } from '../engine/indicators';
import type {
  AutoAnalyzeResult,
  TradeCalcInputs,
  UserPositionState,
  WyckoffCandle,
  WyckoffContextState,
  WyckoffCurrentAsset,
} from '../types';

const CLUE_NAMES: Record<string, string> = {
  clue1: '1. Tipo de Test en Fase A (Secondary Test)',
  clue2: '2. Tipo de Test en Fase B y Reacción',
  clue3: '3. Sacudida en Fase C (Evento Dominante)',
  clue4: '4. Acción Precio y Volumen en Fase D',
  clue5: '5. Volumen General durante el Rango',
  clue6: '6. Indicador Weis Wave',
};

function esc(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtDateTime(ts: number | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  return d.toLocaleString('es-ES', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function fmtDateOnly(ts: number | undefined): string {
  if (!ts) return '—';
  const d = new Date(ts * 1000);
  return d.toLocaleDateString('es-ES', { year: 'numeric', month: '2-digit', day: '2-digit' });
}

function scoreTag(val: number): string {
  if (val > 0) return `<span class="pill pill-bull">Alcista (+${val})</span>`;
  if (val < 0) return `<span class="pill pill-bear">Bajista (${val})</span>`;
  return '<span class="pill pill-neutral">Neutral (0)</span>';
}

export interface ExportReportParams {
  asset: WyckoffCurrentAsset;
  candles: WyckoffCandle[];
  chart: WyckoffCanvasChart;
  context: WyckoffContextState;
  tradeInputs: TradeCalcInputs;
  tradeComputed: {
    entry: number;
    sl: number;
    tp1: number;
    tp2: number;
    rrRatio: number;
    riskMoney: number;
    positionSize: number;
  };
  copilotResult: AutoAnalyzeResult | null;
  userPosition: UserPositionState;
}

export function buildWyckoffReportHTML(params: ExportReportParams): string {
  const {
    asset,
    candles,
    chart,
    context,
    tradeInputs,
    tradeComputed,
    copilotResult,
    userPosition,
  } = params;

  const nowStr = new Date().toLocaleString('es-ES', {
    dateStyle: 'full',
    timeStyle: 'medium',
  });
  const dec = asset.decimals ?? 2;
  const fmt = (p: number | undefined) =>
    p !== undefined && Number.isFinite(p) ? p.toFixed(dec) : '—';

  const n = candles.length;
  const firstC = candles[0];
  const lastC = candles[n - 1];
  const visStartIdx = Math.max(0, Math.min(n - 1, Math.floor(chart.viewStart)));
  const visEndIdx = Math.max(0, Math.min(n - 1, Math.ceil(chart.viewStart + chart.viewCount)));
  const visFirst = candles[visStartIdx] || firstC;
  const visLast = candles[visEndIdx] || lastC;

  const periodHigh = Math.max(...candles.map((c) => c.high));
  const periodLow = Math.min(...candles.map((c) => c.low));
  const pctChange = firstC && firstC.open ? ((lastC.close - firstC.open) / firstC.open) * 100 : 0;
  const lastAtr = chart.analysis.atr[n - 1] || 0;
  const atrPct = lastC && lastC.close ? (lastAtr / lastC.close) * 100 : 0;
  const lastVolMa = chart.analysis.vma[n - 1] || 0;

  const activeRange = chart.getLatestRange();
  const vpStart = activeRange ? activeRange.startIdx : visStartIdx;
  const vpEnd = activeRange ? activeRange.endIdx : visEndIdx;
  const vp = computeVolumeProfile(candles, vpStart, vpEnd, 36);
  const rangeStats = activeRange ? evaluateRangeFootprints(candles, activeRange, chart.weis) : null;

  const copilot =
    copilotResult ||
    autoAnalyzeWyckoff(candles, {
      userPosition,
      weisSensitivity: chart.weisSensitivity,
      decimals: dec,
    });

  const chartImage = chart.canvas.toDataURL('image/png');

  const phases = chart.drawings
    .filter((d): d is Extract<typeof d, { type: 'phase' }> => d.type === 'phase')
    .sort((a, b) => a.idx - b.idx);
  const pA = phases.find((p) => p.label.includes('Fase A'));
  const pB = phases.find((p) => p.label.includes('Fase B'));
  const pC = phases.find((p) => p.label.includes('Fase C'));
  const pD = phases.find((p) => p.label.includes('Fase D'));
  let phasePropText = 'No se han marcado separadores de Fase A, B y C.';
  if (pA && pB && pC) {
    const durA = Math.max(1, pB.idx - pA.idx);
    const durB = Math.max(1, pC.idx - pB.idx);
    const durC = pD ? Math.max(1, pD.idx - pC.idx) : null;
    const ok = durB >= durA && (durC === null || durB >= durC);
    phasePropText = `${ok ? 'Correcta' : 'Fase B corta / urgencia'}: Fase A (${durA} velas) · Fase B (${durB} velas)${
      durC ? ` · Fase C (${durC} velas)` : ''
    }.`;
  }

  const events = chart.drawings
    .filter((d): d is Extract<typeof d, { type: 'event' }> => d.type === 'event')
    .sort((a, b) => a.idx - b.idx);
  const liqZones = chart.drawings.filter(
    (d): d is Extract<typeof d, { type: 'liquidity' }> => d.type === 'liquidity'
  );
  const hlines = chart.drawings.filter(
    (d): d is Extract<typeof d, { type: 'hline' }> => d.type === 'hline'
  );

  const scores = context.clueScores;
  const totalScore = Object.values(scores).reduce((a, b) => a + (Number(b) || 0), 0);
  const controlText =
    totalScore > 0
      ? `Control Comprador / Acumulación (+${totalScore} / +8)`
      : totalScore < 0
      ? `Control Vendedor / Distribución (${totalScore} / -8)`
      : 'Equilibrio entre Oferta y Demanda (0)';

  const overlaysActive = [
    chart.overlays.volumeProfile ? 'Volume Profile (VPOC/VAH/VAL)' : null,
    chart.overlays.weisWave ? `Weis Wave (${chart.weisSensitivity.toFixed(1)}×ATR)` : null,
    chart.overlays.vwap ? `VWAP (${chart.vwapMode})` : null,
    chart.overlays.vsaSignals ? 'Señales VSA (SOSb/SOWb/NS/ND)' : null,
    chart.overlays.bogomazov ? 'Giros Bogomazov' : null,
    chart.overlays.sot ? 'SOT' : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const hasTrade = Number.isFinite(tradeComputed.entry) && Number.isFinite(tradeComputed.sl);
  const safeFile = `Informe_Meridian_Wyckoff_${(asset.symbol || 'ACTIVO').replace(/[^A-Za-z0-9_-]/g, '_')}_${
    asset.timeframe || 'TF'
  }`;

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="UTF-8" />
  <title>${esc(safeFile)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: 'DM Sans', 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #0f172a; background: #f1f5f9; font-size: 11px; line-height: 1.45;
      -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important;
    }
    .toolbar-print {
      position: sticky; top: 0; z-index: 50; background: #0B101B; color: #f8fafc;
      padding: 10px 18px; display: flex; align-items: center; justify-content: space-between;
      border-bottom: 2px solid #2563eb;
    }
    .toolbar-print button {
      border: none; border-radius: 6px; padding: 7px 14px; font-weight: 700; font-size: 12px;
      cursor: pointer; margin-left: 8px;
    }
    .btn-print { background: #2563eb; color: #fff; }
    .btn-dl { background: #1e293b; color: #e2e8f0; border: 1px solid #475569 !important; }
    .btn-close { background: #dc2626; color: #fff; }
    .report-sheet {
      width: 100%; max-width: 900px; margin: 16px auto; background: #ffffff;
      padding: 24px 28px; border-radius: 10px; box-shadow: 0 10px 30px rgba(15,23,42,0.12);
    }
    .report-header {
      border-bottom: 2.5px solid #1e3a8a; padding-bottom: 12px; margin-bottom: 14px;
      display: flex; justify-content: space-between; align-items: flex-start; gap: 16px;
    }
    .rh-brand { font-size: 10px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.08em; color: #2563eb; }
    .rh-title { font-size: 20px; font-weight: 800; color: #0f172a; margin-top: 2px; }
    .rh-sub { font-size: 11px; color: #475569; margin-top: 2px; }
    .rh-right { text-align: right; font-size: 10.5px; color: #334155; flex-shrink: 0; }
    .rh-price { font-family: 'JetBrains Mono', monospace; font-size: 18px; font-weight: 800; color: #0f172a; }
    .meta-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .meta-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 7px 9px; }
    .meta-lbl { font-size: 9px; font-weight: 700; text-transform: uppercase; color: #64748b; letter-spacing: 0.04em; }
    .meta-val { font-size: 11.5px; font-weight: 700; color: #0f172a; margin-top: 2px; }
    .mono { font-family: 'JetBrains Mono', ui-monospace, monospace; }
    .section { margin-bottom: 14px; break-inside: avoid; page-break-inside: avoid; }
    .sec-title { font-size: 12px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.04em; color: #1e3a8a; border-bottom: 1px solid #cbd5e1; padding-bottom: 4px; margin-bottom: 8px; }
    .chart-frame { border: 1px solid #94a3b8; border-radius: 8px; overflow: hidden; background: #0B101B; }
    .chart-frame img { display: block; width: 100%; height: auto; }
    .chart-caption { background: #f8fafc; border-top: 1px solid #cbd5e1; padding: 5px 10px; font-size: 9.5px; color: #475569; display: flex; justify-content: space-between; }
    .verdict { border-radius: 8px; padding: 10px 12px; border: 1.5px solid #cbd5e1; background: #f8fafc; }
    .verdict-bull { border-color: #16a34a; background: #f0fdf4; }
    .verdict-bear { border-color: #dc2626; background: #fef2f2; }
    .verdict-warn { border-color: #d97706; background: #fffbeb; }
    .verdict-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .verdict-badge { font-size: 13px; font-weight: 800; }
    .verdict ul { padding-left: 16px; margin-top: 5px; }
    .verdict li { margin-bottom: 2px; color: #334155; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
    .card-box { background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 6px; padding: 9px 11px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
    th, td { border: 1px solid #cbd5e1; padding: 5px 7px; text-align: left; }
    th { background: #eff6ff; color: #1e3a8a; font-weight: 700; }
    .pill { display: inline-block; padding: 1px 6px; border-radius: 4px; font-size: 9.5px; font-weight: 700; }
    .pill-bull { background: #dcfce7; color: #166534; }
    .pill-bear { background: #fee2e2; color: #991b1b; }
    .pill-neutral { background: #e2e8f0; color: #334155; }
    .text-bull { color: #15803d; font-weight: 700; }
    .text-bear { color: #b91c1c; font-weight: 700; }
    .meter-bar { height: 10px; background: #e2e8f0; border-radius: 99px; position: relative; overflow: hidden; margin: 6px 0 8px; }
    .meter-mid { position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: #475569; }
    .meter-fill { position: absolute; top: 0; bottom: 0; }
    .footer-legal { margin-top: 16px; padding-top: 8px; border-top: 1px solid #cbd5e1; font-size: 9px; color: #64748b; display: flex; justify-content: space-between; gap: 12px; }
    @media print {
      body { background: #fff; }
      .toolbar-print { display: none !important; }
      .report-sheet { max-width: none; margin: 0; padding: 0; box-shadow: none; border-radius: 0; }
    }
  </style>
</head>
<body>
  <div class="toolbar-print">
    <div><strong>Meridian Wyckoff — Vista previa del Informe PDF</strong> · En el diálogo de impresión elige <em>"Guardar como PDF"</em>.</div>
    <div>
      <button class="btn-print" onclick="window.print()">🖨 Guardar / Imprimir PDF</button>
      <button class="btn-dl" id="btnDownloadHtml">💾 Descargar HTML</button>
      <button class="btn-close" onclick="window.close()">✕ Cerrar</button>
    </div>
  </div>

  <div class="report-sheet">
    <header class="report-header">
      <div>
        <div class="rh-brand">Meridian Wyckoff · Informe de Análisis Técnico</div>
        <div class="rh-title">${esc(asset.name || asset.symbol)} (${esc(asset.symbol)})</div>
        <div class="rh-sub">
          Bolsa / Mercado: <strong>${esc(asset.exchange || asset.source || 'Mercado Centralizado')}</strong>
          · Moneda: <strong>${esc(asset.currency || 'USD')}</strong>
          · Temporalidad: <strong>${esc(asset.timeframe)}</strong>
          · Fuente: <strong>${esc(asset.source)}</strong>
        </div>
      </div>
      <div class="rh-right">
        <div class="rh-price">${fmt(lastC?.close)} <span style="font-size:11px;font-weight:600;color:${pctChange >= 0 ? '#15803d' : '#b91c1c'}">(${pctChange >= 0 ? '+' : ''}${pctChange.toFixed(2)}%)</span></div>
        <div><strong>Fecha del informe:</strong> ${esc(nowStr)}</div>
        <div><strong>Estado analizado:</strong> ${userPosition === 'LONG' ? 'Posición Larga abierta' : userPosition === 'SHORT' ? 'Posición Corta abierta' : 'Búsqueda de oportunidad (sin posición)'}</div>
      </div>
    </header>

    <div class="meta-grid">
      <div class="meta-box">
        <div class="meta-lbl">Fechas del Histórico (${n} velas)</div>
        <div class="meta-val mono">${fmtDateOnly(firstC?.time)} → ${fmtDateOnly(lastC?.time)}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Ventana Visible en Gráfico</div>
        <div class="meta-val mono">${fmtDateOnly(visFirst?.time)} → ${fmtDateOnly(visLast?.time)}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Rango del Período (Mín / Máx)</div>
        <div class="meta-val mono">${fmt(periodLow)} / ${fmt(periodHigh)}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Volatilidad ATR(14) · Vol. Medio</div>
        <div class="meta-val mono">${fmt(lastAtr)} (${atrPct.toFixed(2)}%) · ${Math.round(lastVolMa).toLocaleString('es-ES')}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">VPOC (Nivel Más Negociado)</div>
        <div class="meta-val mono">${vp ? fmt(vp.vpoc) : '—'}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Área de Valor (VAL / VAH 70%)</div>
        <div class="meta-val mono">${vp ? `${fmt(vp.val)} / ${fmt(vp.vah)}` : '—'}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Rango Wyckoff (Ice / Creek)</div>
        <div class="meta-val mono">${activeRange ? `${fmt(activeRange.bottom)} / ${fmt(activeRange.top)}` : 'Sin rango dibujado'}</div>
      </div>
      <div class="meta-box">
        <div class="meta-lbl">Fechas de la Estructura</div>
        <div class="meta-val mono">${
          activeRange && candles[activeRange.startIdx] && candles[activeRange.endIdx]
            ? `${fmtDateOnly(candles[activeRange.startIdx].time)} → ${fmtDateOnly(candles[activeRange.endIdx].time)}`
            : 'N/A'
        }</div>
      </div>
    </div>

    <section class="section">
      <div class="sec-title">1. Representación Gráfica — Precio, Volumen, Volume Profile y Ondas de Weis</div>
      <div class="chart-frame">
        <img src="${chartImage}" alt="Gráfico Wyckoff de ${esc(asset.symbol)}" />
        <div class="chart-caption">
          <span><strong>Indicadores activos:</strong> ${esc(overlaysActive || 'Velas y Volumen')}</span>
          <span>Última vela: ${fmtDateTime(lastC?.time)}</span>
        </div>
      </div>
    </section>

    ${
      copilot?.verdict
        ? `<section class="section">
      <div class="sec-title">2. Diagnóstico y Acción Sugerida (Copiloto Wyckoff)</div>
      <div class="verdict verdict-${esc(copilot.verdict.tone || 'neutral')}">
        <div class="verdict-head">
          <div class="verdict-badge">${esc(copilot.verdict.badge)}</div>
          <span class="pill pill-neutral">Confianza: ${esc(copilot.verdict.confidence)}</span>
        </div>
        <div><strong>Conclusión:</strong> ${esc(copilot.verdict.headline)}</div>
        <div style="margin-top:3px"><strong>Acción recomendada:</strong> ${esc(copilot.verdict.nextStep)}</div>
        ${copilot.reasons?.length ? `<ul>${copilot.reasons.map((r) => `<li>${esc(r)}</li>`).join('')}</ul>` : ''}
      </div>
    </section>`
        : ''
    }

    <section class="section">
      <div class="sec-title">3. Contexto Multi-Temporal, Fases y Planteamiento de Escenarios</div>
      <div class="grid-2">
        <div class="card-box">
          <div><strong>Temporalidad Mayor:</strong> ${esc(context.htf || '1S')}</div>
          <div><strong>Sesgo Mayor:</strong> ${esc(BIAS_LABELS[context.bias] || context.bias)}</div>
          <div><strong>Estructura:</strong> ${esc(STRUCT_LABELS[context.structure] || context.structure)}</div>
          <div><strong>Fase Actual:</strong> Fase ${esc(context.phase || 'B')}</div>
          <div style="margin-top:4px"><strong>Proporcionalidad de Fases:</strong> ${esc(phasePropText)}</div>
        </div>
        <div class="card-box">
          <div><strong>Escenario Principal (siguiente movimiento):</strong></div>
          <p style="color:#334155;margin-bottom:6px">${esc(context.scenarioPrimary || 'Sin especificar.')}</p>
          <div><strong>Escenario Alternativo (invalidación):</strong></div>
          <p style="color:#334155">${esc(context.scenarioAlt || 'Sin especificar.')}</p>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="sec-title">4. Acumulación vs Distribución — Las 6 Huellas (Parte 7)</div>
      <div class="card-box" style="margin-bottom:8px">
        <div style="display:flex;justify-content:space-between;font-weight:700">
          <span class="text-bear">Vendedores (Distribución)</span>
          <span>${esc(controlText)}</span>
          <span class="text-bull">Compradores (Acumulación)</span>
        </div>
        <div class="meter-bar">
          <div class="meter-fill" style="left:${totalScore >= 0 ? 50 : 50 - Math.min(50, (Math.abs(totalScore) / 8) * 50)}%;width:${Math.min(50, (Math.abs(totalScore) / 8) * 50)}%;background:${totalScore >= 0 ? '#16a34a' : '#dc2626'}"></div>
          <div class="meter-mid"></div>
        </div>
        ${
          rangeStats
            ? `<div style="font-size:10.5px;color:#334155">
                <strong>Métricas cuantitativas del rango (${rangeStats.barsInRange} velas):</strong>
                Volumen: ${esc(rangeStats.volSummary)} · Weis Wave: ${esc(rangeStats.weisSummary)} ·
                Ratio cuerpo alcista/bajista: <strong>${rangeStats.spreadRatio.toFixed(2)}x</strong> ·
                Roturas arriba/abajo: ${rangeStats.topBreaks}/${rangeStats.bottomBreaks}.
              </div>`
            : '<div style="font-size:10.5px;color:#64748b">No hay un rango horizontal dibujado para métricas automáticas internas.</div>'
        }
      </div>
      <table>
        <thead><tr><th>Huella Wyckoff</th><th style="width:140px">Evaluación</th></tr></thead>
        <tbody>
          ${Object.entries(CLUE_NAMES)
            .map(([k, label]) => `<tr><td>${esc(label)}</td><td>${scoreTag(Number(scores[k as keyof typeof scores] || 0))}</td></tr>`)
            .join('')}
        </tbody>
      </table>
    </section>

    <section class="section">
      <div class="sec-title">5. Eventos Wyckoff Etiquetados, Zonas de Liquidez y Punto y Figura</div>
      <div class="grid-2">
        <div>
          <table>
            <thead><tr><th>Evento</th><th>Fecha</th><th>Precio</th></tr></thead>
            <tbody>
              ${
                events.length
                  ? events
                      .map((ev) => {
                        const c = candles[Math.max(0, Math.min(n - 1, ev.idx))];
                        return `<tr><td><strong>${esc(ev.tag)}</strong></td><td class="mono">${fmtDateTime(c?.time)}</td><td class="mono">${fmt(ev.price)}</td></tr>`;
                      })
                      .join('')
                  : '<tr><td colspan="3" style="color:#64748b">No hay eventos etiquetados en el gráfico.</td></tr>'
              }
            </tbody>
          </table>
        </div>
        <div class="card-box">
          <div style="font-weight:700;margin-bottom:4px">Zonas de Liquidez y Niveles Clave</div>
          ${
            liqZones.length || hlines.length
              ? `<ul style="padding-left:15px;margin-bottom:8px">
                  ${liqZones
                    .map(
                      (z) =>
                        `<li>Liquidez (${z.reached ? '× Alcanzada' : '+ Pendiente'}): <span class="mono">${fmt(Math.min(z.top, z.bottom))} – ${fmt(Math.max(z.top, z.bottom))}</span></li>`
                    )
                    .join('')}
                  ${hlines.map((h) => `<li>${esc(h.label || 'Nivel')}: <span class="mono">${fmt(h.price)}</span></li>`).join('')}
                </ul>`
              : '<p style="color:#64748b;margin-bottom:8px">Sin zonas de liquidez ni niveles manuales añadidos.</p>'
          }
          <div style="font-weight:700;margin-bottom:4px">Proyecciones de Punto y Figura (Ley de Causa y Efecto)</div>
          ${
            chart.pnfTargets.length
              ? `<ul style="padding-left:15px">${chart.pnfTargets
                  .map((pt) => `<li>Objetivo ${esc(pt.label)}: <strong class="mono">${fmt(pt.price)}</strong></li>`)
                  .join('')}</ul>`
              : '<p style="color:#64748b">Abre la herramienta P&amp;F y pulsa "Proyectar Objetivos al Gráfico" para fijarlos aquí.</p>'
          }
        </div>
      </div>
    </section>

    <section class="section">
      <div class="sec-title">6. Plan Operativo y Gestión de la Posición (Parte 8)</div>
      ${
        hasTrade
          ? `<table>
              <thead>
                <tr>
                  <th>Sentido</th><th>Posición Primaria</th><th>Entrada</th><th>Stop Loss</th>
                  <th>TP1 (${tradeInputs.partialPct}% + BE)</th><th>TP2 (Final)</th>
                  <th>Ratio R:R</th><th>Riesgo (${tradeInputs.riskPct}%)</th><th>Tamaño</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td><span class="pill ${tradeInputs.dir === 'LARGO' ? 'pill-bull' : 'pill-bear'}">${esc(tradeInputs.dir)}</span></td>
                  <td>${esc(tradeInputs.setup)}</td>
                  <td class="mono"><strong>${fmt(tradeComputed.entry)}</strong></td>
                  <td class="mono text-bear">${fmt(tradeComputed.sl)}</td>
                  <td class="mono text-bull">${fmt(tradeComputed.tp1)}</td>
                  <td class="mono text-bull">${fmt(tradeComputed.tp2)}</td>
                  <td class="mono"><strong>1:${tradeComputed.rrRatio.toFixed(2)}</strong></td>
                  <td class="mono text-bear">-${tradeComputed.riskMoney.toFixed(2)}</td>
                  <td class="mono">${tradeComputed.positionSize.toFixed(3)} u.</td>
                </tr>
              </tbody>
            </table>
            ${tradeInputs.notes ? `<p style="margin-top:6px;color:#334155"><strong>Notas de gestión activa:</strong> ${esc(tradeInputs.notes)}</p>` : ''}`
          : '<div class="card-box" style="color:#64748b">No se ha definido todavía un plan operativo de entrada/salida para este activo.</div>'
      }
    </section>

    <footer class="footer-legal">
      <span>Generado con <strong>Meridian Wyckoff Studio</strong> · Basado en <em>La Metodología Wyckoff en Profundidad</em> (Rubén Villahermosa).</span>
      <span>Documento exclusivamente educativo y analítico. No constituye asesoramiento financiero ni recomendación de inversión.</span>
    </footer>
  </div>

  <script>
    document.getElementById('btnDownloadHtml').addEventListener('click', function () {
      const blob = new Blob([document.documentElement.outerHTML], { type: 'text/html;charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = '${esc(safeFile)}.html';
      a.click();
    });
    window.addEventListener('load', function () {
      setTimeout(function () { window.print(); }, 350);
    });
  </script>
</body>
</html>`;
}

export function exportWyckoffReportPDF(
  params: ExportReportParams,
  showToast?: (msg: string) => void
): void {
  const html = buildWyckoffReportHTML(params);
  const win = window.open('', '_blank', 'width=1024,height=860');
  if (win) {
    win.document.open();
    win.document.write(html);
    win.document.close();
    showToast?.('Informe PDF preparado. Elige "Guardar como PDF" en el diálogo de impresión.');
    return;
  }

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);
  iframe.contentDocument?.open();
  iframe.contentDocument?.write(html);
  iframe.contentDocument?.close();
  setTimeout(() => {
    iframe.contentWindow?.focus();
    iframe.contentWindow?.print();
    setTimeout(() => iframe.remove(), 3000);
  }, 400);
  showToast?.('Generando impresión a PDF...');
}
