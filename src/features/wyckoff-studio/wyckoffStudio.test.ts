import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseCsvOhlcv } from '../../../server/wyckoff/csvParser';
import { getWyckoffPresets, getWyckoffPresetSummaries } from '../../../server/wyckoff/presets';
import {
  buildWyckoffMarkdownDocument,
  getWyckoffGuideById,
  resolveWyckoffHoverHelp,
  WYCKOFF_GUIDE_ORDER,
} from './data/wyckoffGuides';
import { WYCKOFF_EVENTS } from './engine/constants';
import { autoAnalyzeWyckoff } from './engine/copilot';
import {
  analyzeCandleSignals,
  computePnFProjection,
  computePointAndFigure,
  computeVolumeProfile,
  computeVWAP,
  computeWeisWave,
  detectSOT,
  evaluateRangeFootprints,
} from './engine/indicators';

import {
  inferAssetClassForWyckoffSymbol,
  isSyncableWyckoffAsset,
  normalizeAssetSyncKey,
  toMeridianTicker,
} from './utils/assetSync';

describe('Wyckoff Studio — Sincronización de Activo con Terminal', () => {
  it('normaliza pares Binance USDT y tickers Yahoo como el mismo activo subyacente', () => {
    assert.equal(toMeridianTicker('BTCUSDT'), 'BTC-USD');
    assert.equal(toMeridianTicker('ETHUSDT'), 'ETH-USD');
    assert.equal(toMeridianTicker('ITX.MC'), 'ITX.MC');
    assert.equal(toMeridianTicker('ES=F'), 'ES=F');
    assert.equal(normalizeAssetSyncKey('BTCUSDT'), normalizeAssetSyncKey('BTC-USD'));
    assert.equal(normalizeAssetSyncKey('aapl'), normalizeAssetSyncKey('AAPL'));
  });

  it('omite sincronización en archivos CSV locales y clasifica clases de activo', () => {
    assert.equal(isSyncableWyckoffAsset('CSV_MIS_DATOS', 'MIS_DATOS'), false);
    assert.equal(isSyncableWyckoffAsset('LIVE_AAPL_1d', 'AAPL'), true);
    assert.equal(isSyncableWyckoffAsset('PRESET_ITX_DIST', 'ITX.MC'), true);
    assert.equal(inferAssetClassForWyckoffSymbol('BTC-USD'), 'Cripto');
    assert.equal(inferAssetClassForWyckoffSymbol('^IBEX'), 'Índice');
    assert.equal(inferAssetClassForWyckoffSymbol('ES=F'), 'Materia Prima');
    assert.equal(inferAssetClassForWyckoffSymbol('ITX.MC'), 'Acción');
  });
});

describe('Wyckoff Studio — Presets y CSV Parser', () => {
  it('genera los 6 casos de estudio del libro con velas válidas y anotaciones sugeridas', () => {
    const summaries = getWyckoffPresetSummaries();
    assert.equal(summaries.length, 6);
    const presets = getWyckoffPresets();
    for (const s of summaries) {
      const p = presets[s.id];
      assert.ok(p, `Preset ${s.id} debe existir`);
      assert.ok(p.candles.length >= 60, `Preset ${s.id} debe tener suficientes velas`);
      assert.ok(p.suggested_annotations?.range, `Preset ${s.id} debe incluir rango sugerido`);
      assert.ok((p.suggested_annotations?.events?.length ?? 0) >= 6);
    }
  });

  it('parsea CSV OHLCV con cabeceras en español y decimales con coma', () => {
    const rows = [
      'Fecha;Apertura;Máximo;Mínimo;Cierre;Volumen',
      ...Array.from({ length: 15 }, (_, i) => {
        const day = String(i + 1).padStart(2, '0');
        const base = 100 + i;
        return `${day}/01/2025;${base},5;${base + 2},0;${base - 1},2;${base + 1},1;${1000 + i * 50}`;
      }),
    ].join('\n');

    const parsed = parseCsvOhlcv(rows, 'inditex_prueba.csv');
    assert.equal(parsed.symbol, 'INDITEX_PRUEBA');
    assert.equal(parsed.candles.length, 15);
    assert.equal(parsed.candles[0].open, 100.5);
    assert.equal(parsed.candles[14].close, 115.1);
  });

  it('rechaza CSV sin columnas OHLC requeridas', () => {
    assert.throws(() => parseCsvOhlcv('Date,Price\n2025-01-01,100', 'bad.csv'));
  });
});

describe('Wyckoff Studio — Motor Cuantitativo e Indicadores', () => {
  const btcCandles = getWyckoffPresets().PRESET_BTC_ACC.candles;
  const itxCandles = getWyckoffPresets().PRESET_ITX_DIST.candles;

  it('detecta señales VSA (SOSbar, SOWbar, No Supply, No Demand, Clímax)', () => {
    const { signals, atr, vma } = analyzeCandleSignals(btcCandles);
    assert.equal(signals.length, btcCandles.length);
    assert.ok(atr[atr.length - 1] > 0);
    assert.ok(vma[vma.length - 1] > 0);
    assert.ok(signals.some((s) => s.sosBar), 'Debe detectar al menos una SOSbar en BTC');
    assert.ok(signals.some((s) => s.noSupply), 'Debe detectar No Supply en BTC');
    assert.ok(signals.some((s) => s.climax), 'Debe detectar volumen climático');

    const itxSig = analyzeCandleSignals(itxCandles);
    assert.ok(itxSig.signals.some((s) => s.sowBar), 'Debe detectar SOWbar en Inditex distribución');
    assert.ok(itxSig.signals.some((s) => s.noDemand), 'Debe detectar No Demand en Inditex');
  });

  it('calcula Weis Wave Volume, SOT, Volume Profile (VPOC/VAH/VAL) y VWAP', () => {
    const weis = computeWeisWave(btcCandles, 1.6);
    assert.equal(weis.bars.length, btcCandles.length);
    assert.ok(weis.waves.length >= 6);

    const sot = detectSOT(weis.waves);
    assert.ok(Array.isArray(sot));

    const vp = computeVolumeProfile(btcCandles, 20, 92, 36);
    assert.ok(vp !== null);
    assert.ok(vp.vah >= vp.vpoc && vp.vpoc >= vp.val);

    const vwap = computeVWAP(btcCandles, 'weekly');
    assert.equal(vwap.length, btcCandles.length);
    assert.ok(vwap.every((v) => v !== null && Number.isFinite(v)));
  });

  it('construye Punto y Figura y proyecta objetivos Clásico y Moderado', () => {
    const pnf = computePointAndFigure(btcCandles, null, 3);
    assert.ok(pnf.columns.length >= 4);
    assert.ok(pnf.boxSize > 0);

    const proj = computePnFProjection({
      columnsCount: 8,
      boxSize: pnf.boxSize,
      reversal: 3,
      lpsPrice: 7200,
      extremePrice: 6780,
      direction: 'up',
    });
    assert.ok(proj.classicTarget > 7200);
    assert.ok(proj.moderateTarget > 6780);
    assert.ok(proj.classicTarget > proj.moderateTarget);
  });

  it('evalúa las 6 Huellas sobre un rango dibujado', () => {
    const weis = computeWeisWave(btcCandles, 1.6);
    const stats = evaluateRangeFootprints(
      btcCandles,
      { startIdx: 20, endIdx: 92, top: 7760, bottom: 6780 },
      weis
    );
    assert.ok(stats !== null);
    assert.equal(stats.barsInRange, 73);
    assert.equal(stats.volBias, 1, 'El rango de acumulación BTC debe mostrar volumen decreciente');
  });
});

describe('Wyckoff Studio — Copiloto Automático y Guiado', () => {
  const btcCandles = getWyckoffPresets().PRESET_BTC_ACC.candles;

  it('ejecuta Auto-Análisis completo devolviendo dibujos, contexto y veredicto', () => {
    const res = autoAnalyzeWyckoff(btcCandles, {
      htfLabel: '1D',
      userPosition: 'NONE',
      weisSensitivity: 1.6,
      decimals: 2,
    });
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'auto');
    assert.ok(res.verdict.badge.length > 0);
    assert.ok(res.reasons.length >= 2);
    assert.ok(res.drawings.length >= 4);
    assert.ok(res.context !== undefined);
  });

  it('respeta el contexto manual y el rango dibujado en modo guiado', () => {
    const res = autoAnalyzeWyckoff(btcCandles, {
      userPosition: 'NONE',
      manualContext: {
        htf: '1S',
        bias: 'comprador',
        structure: 'acumulacion',
        phase: 'D',
      },
      manualRange: { startIdx: 20, endIdx: 92, top: 7760, bottom: 6780 },
    });
    assert.equal(res.ok, true);
    assert.equal(res.mode, 'guided');
    assert.equal(res.usedManualRange, true);
    assert.equal(res.context?.phase, 'D');
    assert.equal(res.context?.structure, 'acumulacion');
    assert.ok(res.tradePlan !== null && res.tradePlan !== undefined);
  });

  it('evalúa gestión de salida cuando el usuario está en posición LONG', () => {
    const res = autoAnalyzeWyckoff(btcCandles, {
      userPosition: 'LONG',
      manualContext: {
        htf: '1S',
        bias: 'vendedor',
        structure: 'distribucion',
        phase: 'D',
      },
    });
    assert.equal(res.ok, true);
    assert.equal(res.verdict.action, 'SALIR');
  });
});

describe('Wyckoff Studio — Ayuda Dinámica e Informe Metodológico', () => {
  it('dispone de guía extensa (≥ media página) y ejemplos para los 18 capítulos de la metodología', () => {
    assert.equal(WYCKOFF_GUIDE_ORDER.length, 18);

    for (const id of WYCKOFF_GUIDE_ORDER) {
      const guide = getWyckoffGuideById(id);
      assert.ok(guide, `Falta capítulo Wyckoff para ${id}`);
      assert.ok(guide.hoverSummary.length >= 80, `Resumen hover corto en ${id}`);
      assert.ok(guide.examples.length >= 2, `Se esperan al menos 2 ejemplos en ${id}`);

      const combinedText = [
        ...guide.whatIsIt,
        ...guide.howItWorks,
        guide.formulaAndRules,
        guide.readingKeys.alcista,
        guide.readingKeys.neutral,
        guide.readingKeys.alerta,
        ...guide.howToUseInTrading,
        ...guide.examples.flatMap((e) => [e.title, e.scenario, e.reading, e.outcome]),
        guide.synergies,
      ].join(' ');
      const wordCount = combinedText.trim().split(/\s+/).length;
      assert.ok(
        wordCount >= 280,
        `El capítulo ${id} tiene solo ${wordCount} palabras (mínimo esperado ≥ 280)`
      );
    }

    const md = buildWyckoffMarkdownDocument();
    assert.ok(md.includes('# Guía Completa de la Metodología Wyckoff'));
    assert.ok(md.length > 35_000, 'El informe completo debería superar 35.000 caracteres');
  });

  it('resuelve ayuda específica para las 35 etiquetas de eventos y todos los elementos del gráfico', () => {
    for (const ev of WYCKOFF_EVENTS) {
      const desc = resolveWyckoffHoverHelp('event', ev.tag);
      assert.ok(getWyckoffGuideById(desc.guideId), `guideId inválido para evento ${ev.tag}`);
      assert.ok(desc.title.includes(ev.tag), `Título no incluye ${ev.tag}`);
      assert.ok(desc.summary.length >= 40, `Resumen demasiado corto para ${ev.tag}`);
    }

    const canvasKinds = [
      ['phase', 'Fase C'],
      ['vpoc', 'VPOC'],
      ['vah', 'VAH'],
      ['val', 'VAL'],
      ['volume_profile', 'VP: Rango Anclado'],
      ['creek', 'Creek / Resistencia'],
      ['ice', 'Ice / Soporte'],
      ['range_mid', '50% Equilibrio'],
      ['sosbar', 'SOSb'],
      ['sowbar', 'SOWb'],
      ['no_supply', 'NS'],
      ['no_demand', 'ND'],
      ['effort_divergence', 'Div. E/R'],
      ['bogomazov', 'Giro ↑'],
      ['sot', 'SOT'],
      ['vwap', 'VWAP'],
      ['channel', 'Canal'],
      ['trendline', 'Línea'],
      ['hline', 'Nivel'],
      ['choch', 'CHoCH'],
      ['liquidity', '+ Zona de Liquidez'],
      ['scenario', 'Escenario'],
      ['pnf', 'Clásico'],
      ['trade_overlay', 'STOP LOSS'],
      ['volume_pane', 'VOLUMEN'],
      ['weis_wave', 'WEIS WAVE'],
    ];

    for (const [kind, tag] of canvasKinds) {
      const desc = resolveWyckoffHoverHelp(kind, tag);
      assert.ok(getWyckoffGuideById(desc.guideId), `guideId inválido para ${kind}`);
      assert.ok(desc.summary.length >= 60, `Resumen demasiado corto para ${kind}`);
    }
  });
});
