import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  alignAndCalculateIndicators,
  buildChartSeries,
  computeM2YoYAligned,
} from '../../../server/macroCava/calculator';
import { buildSignalsPayload, evaluateGlobalRegime } from '../../../server/macroCava/signals';
import type { DateValuePoint } from '../../../server/macroCava/types';
import {
  buildMacroCavaMarkdownDocument,
  getMacroGuideById,
  MACRO_CAVA_GUIDE_ORDER,
} from './data/macroCavaGuides';

function makeDailySeries(
  startIso: string,
  count: number,
  valFn: (i: number) => number
): DateValuePoint[] {
  const [y, m, d] = startIso.split('-').map(Number);
  const out: DateValuePoint[] = [];
  let cur = new Date(Date.UTC(y, m - 1, d));
  let i = 0;
  while (out.length < count) {
    const dow = cur.getUTCDay();
    if (dow !== 0 && dow !== 6) {
      out.push({ date: cur.toISOString().slice(0, 10), value: valFn(i) });
      i++;
    }
    cur = new Date(cur.getTime() + 86400_000);
  }
  return out;
}

describe('Indicadores Cava — Cálculos y Semáforo Global', () => {
  it('calcula Liquidez Neta exacta ((WALCL - WTREGEN)/1000 - RRPONTSYD) y genera 11 tarjetas', () => {
    const sp500 = makeDailySeries('2024-01-02', 65, (i) => 5000 + i * 5);
    const walcl = sp500.map((p, i) => ({ date: p.date, value: 7_000_000 + i * 5_000 })); // millones
    const wtregen = sp500.map((p) => ({ date: p.date, value: 700_000 })); // millones
    const rrp = sp500.map((p) => ({ date: p.date, value: 200 })); // billions
    const move = sp500.map((p) => ({ date: p.date, value: 88 }));
    const hy = sp500.map((p, i) => ({ date: p.date, value: 3.5 - i * 0.005 }));
    const t10y2y = sp500.map((p) => ({ date: p.date, value: 0.25 }));
    const tnx = sp500.map((p) => ({ date: p.date, value: 4.1 }));
    const dxy = sp500.map((p) => ({ date: p.date, value: 101.5 }));
    const vix = sp500.map((p) => ({ date: p.date, value: 14.2 }));
    const gold = sp500.map((p, i) => ({ date: p.date, value: 2400 + i * 2 }));
    const btc = sp500.map((p, i) => ({ date: p.date, value: 65000 + i * 100 }));

    // 60 semanas de WM2NS para validar M2 YoY
    const wm2ns: DateValuePoint[] = Array.from({ length: 65 }, (_, w) => {
      const dt = new Date(Date.UTC(2023, 0, 2 + w * 7));
      return { date: dt.toISOString().slice(0, 10), value: 20_500 + w * 18 };
    });

    const rows = alignAndCalculateIndicators({
      '^GSPC': sp500,
      WALCL: walcl,
      WTREGEN: wtregen,
      RRPONTSYD: rrp,
      '^MOVE': move,
      BAMLH0A0HYM2: hy,
      T10Y2Y: t10y2y,
      '^TNX': tnx,
      'DX-Y.NYB': dxy,
      '^VIX': vix,
      'GC=F': gold,
      'BTC-USD': btc,
      WM2NS: wm2ns,
    });

    const last = rows[rows.length - 1];
    const expectedNetLiq = (walcl[64].value - wtregen[64].value) / 1000 - rrp[64].value;
    assert.equal(Number(last.net_liquidity!.toFixed(2)), Number(expectedNetLiq.toFixed(2)));

    const payload = buildSignalsPayload(rows);
    assert.equal(payload.indicators.length, 11);
    assert.equal(payload.regime_detail.regime, 'ALCISTA');
    assert.equal(payload.regime_detail.score, 3);
    assert.equal(payload.signals_summary.backtest_flags.macro_risk_on, true);
    assert.equal(payload.signals_summary.backtest_flags.bond_stress_safe, true);

    const chart = buildChartSeries(rows);
    assert.equal(chart.length, 65);
  });

  it('aplica exactamente las reglas de veto del Semáforo Global cuando MOVE > 110', () => {
    // Liquidez ALCISTA (+1), MOVE ALERTA (-1), HY ALCISTA (+1) => score = +1 -> NEUTRAL (Transición)
    const mixed = evaluateGlobalRegime('ALCISTA', 'ALERTA', 'ALCISTA', 115);
    assert.equal(mixed.regime, 'NEUTRAL');
    assert.equal(mixed.score, 1);

    // Aunque score fuese >= 2 hipotéticamente, MOVE > 110 veta el régimen ALCISTA
    const vetoed = evaluateGlobalRegime('ALCISTA', 'NEUTRAL', 'ALCISTA', 112);
    assert.equal(vetoed.regime, 'NEUTRAL');

    // Liquidez ALERTA y MOVE > 110 => ALERTA (Defensivo)
    const defensive = evaluateGlobalRegime('ALERTA', 'ALERTA', 'ALCISTA', 118);
    assert.equal(defensive.regime, 'ALERTA');
    assert.equal(defensive.short_label, 'DEFENSIVO');
  });

  it('calcula M2 YoY exacto a 52 semanas con alineación semanal W-MON', () => {
    // Crecimiento constante de +5% en 52 semanas: 20,000 -> 21,000
    const wm2ns: DateValuePoint[] = Array.from({ length: 60 }, (_, w) => {
      const dt = new Date(Date.UTC(2023, 0, 2 + w * 7)); // lunes
      const val = w < 52 ? 20_000 : 21_000;
      return { date: dt.toISOString().slice(0, 10), value: val };
    });
    const lastDate = wm2ns[wm2ns.length - 1].date;
    const { m2Yoy } = computeM2YoYAligned(wm2ns, [lastDate]);
    assert.equal(Number(m2Yoy[0]!.toFixed(2)), 5.0);
  });

  it('dispone de guía extensa (≥ media página) y ejemplos para cada gráfico e indicador', () => {
    const requiredIds = [
      'regime_banner',
      'net_liquidity_chart',
      'net_liquidity',
      'move',
      'hy_spread',
      'yield_curve',
      'tnx',
      'm2_yoy',
      'sp500',
      'dxy',
      'vix',
      'gold',
      'btc',
    ];

    assert.equal(MACRO_CAVA_GUIDE_ORDER.length, requiredIds.length);

    for (const id of requiredIds) {
      const guide = getMacroGuideById(id);
      assert.ok(guide, `Falta guía para ${id}`);
      assert.ok(guide.hoverSummary.length >= 80, `Resumen hover demasiado corto en ${id}`);
      assert.ok(guide.examples.length >= 2, `Se esperan al menos 2 ejemplos en ${id}`);

      const combinedText = [
        ...guide.whatIsIt,
        ...guide.howItWorks,
        guide.formulaAndData,
        guide.signalRules.alcista,
        guide.signalRules.neutral,
        guide.signalRules.alerta,
        ...guide.howToUseInTrading,
        ...guide.examples.flatMap((e) => [e.title, e.scenario, e.reading, e.outcome]),
        guide.synergies,
      ].join(' ');
      const wordCount = combinedText.trim().split(/\s+/).length;
      assert.ok(
        wordCount >= 280,
        `La guía de ${id} tiene solo ${wordCount} palabras (mínimo esperado ≥ 280 ≈ media página)`
      );
    }

    const mdDoc = buildMacroCavaMarkdownDocument();
    assert.ok(mdDoc.includes('# Guía Completa de Indicadores Cava'));
    assert.ok(mdDoc.length > 25_000, 'El documento recopilatorio debería superar 25.000 caracteres');
  });
});
