import type {
  AutoAnalyzeResult,
  UserPositionState,
  WyckoffBias,
  WyckoffCandle,
  WyckoffContextState,
  WyckoffCopilotVerdict,
  WyckoffDetectedRange,
  WyckoffDrawing,
  WyckoffPhaseLetter,
  WyckoffStructureType,
  WyckoffTradePlan,
} from '../types';
import { STRUCT_LABELS } from './constants';
import {
  analyzeCandleSignals,
  analyzeMacroTrend,
  computePointAndFigure,
  computeVolumeProfile,
  computeWeisWave,
  detectSOT,
  evaluateRangeFootprints,
} from './indicators';

export interface AutoAnalyzeOptions {
  htfCandles?: WyckoffCandle[] | null;
  htfLabel?: string;
  userPosition?: UserPositionState;
  weisSensitivity?: number;
  decimals?: number;
  manualContext?: Partial<WyckoffContextState> | null;
  manualRange?: { startIdx: number; endIdx: number; top: number; bottom: number } | null;
}

export function autoAnalyzeWyckoff(
  candles: WyckoffCandle[],
  options: AutoAnalyzeOptions = {}
): AutoAnalyzeResult {
  const {
    htfCandles = null,
    htfLabel = '1D',
    userPosition = 'NONE',
    weisSensitivity = 1.6,
    decimals = 2,
    manualContext = null,
    manualRange = null,
  } = options;

  const isGuided = Boolean(manualContext);
  const n = candles ? candles.length : 0;

  if (n < 30) {
    return {
      ok: false,
      mode: isGuided ? 'guided' : 'auto',
      verdict: {
        action: 'NO_OPERAR',
        badge: '⚪ NO OPERAR',
        tone: 'neutral',
        confidence: 'BAJA',
        headline: 'Se necesitan al menos 30 velas para un análisis Wyckoff fiable.',
        nextStep: 'Carga un histórico mayor o cambia de temporalidad.',
      },
      reasons: ['Histórico insuficiente para construir causa y efecto.'],
      drawings: [],
    };
  }

  const fmt = (p: number) => (Number.isFinite(p) ? p.toFixed(decimals) : '—');
  const { signals, atr, vma } = analyzeCandleSignals(candles);
  const weis = computeWeisWave(candles, weisSensitivity);
  const sotEvents = detectSOT(weis.waves);
  const macro = analyzeMacroTrend(
    htfCandles && htfCandles.length >= 20 ? htfCandles : candles,
    htfCandles ? htfLabel : 'Actual'
  );

  const lastIdx = n - 1;
  const lastCandle = candles[lastIdx];
  const lastAtr = Math.max(1e-6, atr[lastIdx] || lastCandle.high - lastCandle.low);

  const scanStartBar = Math.max(0, n - 165);
  const activeWaves = weis.waves.filter((w) => w.endIdx >= scanStartBar);

  let bestRange: WyckoffDetectedRange | null = null;
  let bestScore = -Infinity;

  if (
    isGuided &&
    manualRange &&
    Number.isFinite(manualRange.top) &&
    Number.isFinite(manualRange.bottom) &&
    manualRange.top > manualRange.bottom
  ) {
    const mStart = Math.max(0, Math.min(lastIdx - 5, Math.round(manualRange.startIdx ?? 0)));
    const mEnd = Math.max(mStart + 4, Math.min(lastIdx, Math.round(manualRange.endIdx ?? lastIdx)));
    const mHeight = Math.max(lastAtr * 0.5, manualRange.top - manualRange.bottom);
    const priorRefIdx = Math.max(0, mStart - 12);
    const mPriorDir: 'up' | 'down' = candles[priorRefIdx].close >= candles[mStart].close ? 'down' : 'up';

    let mBreakoutDir: 'up' | 'down' | null = null;
    let mBreakoutIdx: number | null = null;
    let streak = 0;
    const scanFrom = Math.min(lastIdx, mEnd);
    for (let i = Math.max(mStart + 4, scanFrom - 8); i <= lastIdx; i++) {
      const c = candles[i];
      if (c.close > manualRange.top + mHeight * 0.08) {
        streak = streak > 0 ? streak + 1 : 1;
      } else if (c.close < manualRange.bottom - mHeight * 0.08) {
        streak = streak < 0 ? streak - 1 : -1;
      } else {
        streak = 0;
      }
      if (Math.abs(streak) >= 2) {
        mBreakoutDir = streak > 0 ? 'up' : 'down';
        mBreakoutIdx = Math.max(mStart + 4, i - 1);
        break;
      }
    }
    if (!mBreakoutDir) {
      if (lastCandle.close > manualRange.top + mHeight * 0.06) {
        mBreakoutDir = 'up';
        mBreakoutIdx = lastIdx;
      } else if (lastCandle.close < manualRange.bottom - mHeight * 0.06) {
        mBreakoutDir = 'down';
        mBreakoutIdx = lastIdx;
      }
    }

    bestRange = {
      priorDir: mPriorDir,
      stopWaveIdx: Math.max(0, activeWaves.findIndex((w) => w.endIdx >= mStart)),
      stopIdx: mStart,
      arIdx: Math.min(mEnd, mStart + Math.max(3, Math.floor((mEnd - mStart) * 0.16))),
      startIdx: mStart,
      endIdx: mEnd,
      top: manualRange.top,
      bottom: manualRange.bottom,
      height: mHeight,
      breakoutDir: mBreakoutDir,
      breakoutIdx: mBreakoutIdx,
      barsAfter: lastIdx - mEnd,
      containRatio: 0.85,
      isManualRange: true,
    };
  }

  if (!bestRange) {
    for (let wi = 1; wi < activeWaves.length - 2; wi++) {
      const wStop = activeWaves[wi];
      const wReact = activeWaves[wi + 1];
      if (!wStop || !wReact) continue;

      const priorDir: 'up' | 'down' = wStop.dir === 'down' ? 'down' : 'up';
      const stopIdx = wStop.endIdx;
      const arIdx = wReact.endIdx;
      const rawTop = Math.max(wStop.endPrice, wReact.endPrice);
      const rawBot = Math.min(wStop.endPrice, wReact.endPrice);
      const rangeH = rawTop - rawBot;
      const localAtr = Math.max(1e-6, atr[stopIdx] || lastAtr);

      if (rangeH < localAtr * 2.1 || rangeH > localAtr * 26) continue;

      let endIdx = arIdx;
      let insideBars = 0;
      let totalBars = 0;
      let outsideStreak = 0;
      let breakoutDir: 'up' | 'down' | null = null;
      let breakoutIdx: number | null = null;
      let topTouches = 0;
      let botTouches = 0;

      for (let i = arIdx; i < n; i++) {
        const c = candles[i];
        totalBars++;
        const tol = rangeH * 0.28;
        const inLoose = c.close <= rawTop + tol && c.close >= rawBot - tol;
        if (c.high >= rawTop - rangeH * 0.14) topTouches++;
        if (c.low <= rawBot + rangeH * 0.14) botTouches++;

        if (c.close > rawTop + rangeH * 0.12) {
          outsideStreak = outsideStreak > 0 ? outsideStreak + 1 : 1;
        } else if (c.close < rawBot - rangeH * 0.12) {
          outsideStreak = outsideStreak < 0 ? outsideStreak - 1 : -1;
        } else {
          outsideStreak = 0;
        }

        if (inLoose) {
          insideBars++;
          endIdx = i;
        }

        if (Math.abs(outsideStreak) >= 3 && i - stopIdx >= 16) {
          breakoutDir = outsideStreak > 0 ? 'up' : 'down';
          breakoutIdx = i - 2;
          endIdx = breakoutIdx;
          break;
        }
      }

      const dur = endIdx - stopIdx;
      if (dur < 14 || dur > 120) continue;
      const containRatio = insideBars / Math.max(1, totalBars - Math.abs(outsideStreak));
      if (containRatio < 0.68) continue;

      const barsAfter = lastIdx - endIdx;
      if (barsAfter > 42) continue;

      const recencyBonus = Math.max(0, 35 - barsAfter * 0.9);
      const touchBonus = Math.min(24, (Math.min(topTouches, 8) + Math.min(botTouches, 8)) * 1.5);
      const durScore = dur >= 22 && dur <= 85 ? 16 : 8;
      const climaxBonus = signals[stopIdx]?.climax ? 8 : 0;
      const score = recencyBonus + touchBonus + durScore + climaxBonus + containRatio * 15;

      if (score > bestScore) {
        bestScore = score;
        bestRange = {
          priorDir,
          stopWaveIdx: wi,
          stopIdx,
          arIdx,
          startIdx: stopIdx,
          endIdx,
          top: rawTop,
          bottom: rawBot,
          height: rangeH,
          breakoutDir,
          breakoutIdx,
          barsAfter,
          containRatio,
        };
      }
    }
  }

  if (!bestRange) {
    const winStart = Math.max(0, n - 55);
    const winSlice = candles.slice(winStart);
    const hi = Math.max(...winSlice.map((c) => c.high));
    const lo = Math.min(...winSlice.map((c) => c.low));
    bestRange = {
      priorDir: candles[winStart].close > lastCandle.close ? 'down' : 'up',
      stopWaveIdx: Math.max(0, activeWaves.length - 4),
      stopIdx: winStart,
      arIdx: Math.min(lastIdx, winStart + 10),
      startIdx: winStart,
      endIdx: lastIdx,
      top: hi,
      bottom: lo,
      height: Math.max(lastAtr * 2, hi - lo),
      breakoutDir: null,
      breakoutIdx: null,
      barsAfter: 0,
      containRatio: 0.5,
      isWeakFallback: true,
    };
  }

  const R = bestRange;
  const events: Array<{ idx: number; tag: string; pos: 'high' | 'low' }> = [];
  const phases: Array<{ label: string; idx: number }> = [];
  const drawings: WyckoffDrawing[] = [];

  const isDownPrior = R.priorDir === 'down';
  const stopClimax =
    signals[R.stopIdx]?.climax || (candles[R.stopIdx].volume || 0) >= (vma[R.stopIdx] || 1) * 1.45;
  const stopTag = isDownPrior
    ? stopClimax
      ? 'SC'
      : 'Selling Exhaustion'
    : stopClimax
    ? 'BC'
    : 'Buying Exhaustion';

  if (R.stopWaveIdx >= 2) {
    const psWave = activeWaves[R.stopWaveIdx - 2];
    if (psWave && R.stopIdx - psWave.endIdx >= 3 && R.stopIdx - psWave.endIdx <= 18) {
      events.push({
        idx: psWave.endIdx,
        tag: isDownPrior ? 'PS' : 'PSY',
        pos: isDownPrior ? 'low' : 'high',
      });
    }
  }

  events.push({ idx: R.stopIdx, tag: stopTag, pos: isDownPrior ? 'low' : 'high' });
  events.push({ idx: R.arIdx, tag: 'AR', pos: isDownPrior ? 'high' : 'low' });
  phases.push({ label: 'Fase A', idx: Math.max(0, R.stopIdx - 2) });

  let stIdx = Math.min(R.endIdx, R.arIdx + 5);
  let stPrice = candles[stIdx].close;
  for (let wi = R.stopWaveIdx + 2; wi < activeWaves.length; wi++) {
    const w = activeWaves[wi];
    if (w.startIdx >= R.arIdx && w.endIdx <= R.endIdx) {
      stIdx = w.endIdx;
      stPrice = w.endPrice;
      break;
    }
  }
  events.push({ idx: stIdx, tag: 'ST', pos: isDownPrior ? 'low' : 'high' });

  const phaseBStart = Math.min(R.endIdx, stIdx + 1);
  if (R.endIdx - phaseBStart >= 5) {
    phases.push({ label: 'Fase B', idx: phaseBStart });
  }

  const stRelPos = (stPrice - R.bottom) / Math.max(1e-9, R.height);
  let clue1 = 0;
  if (isDownPrior) {
    if (stRelPos >= 0.55) clue1 = 1;
    else if (stRelPos < -0.02) clue1 = -1;
  } else {
    if (stRelPos <= 0.45) clue1 = -1;
    else if (stRelPos > 1.02) clue1 = 1;
  }

  const phaseBLen = Math.max(1, R.endIdx - phaseBStart);
  const phaseCSearchStart = phaseBStart + Math.floor(phaseBLen * 0.48);

  let hasTopTestB = false;
  let hasBotTestB = false;
  let springEvt: { idx: number; price: number; tag: string; relVol: number } | null = null;
  let utadEvt: { idx: number; price: number; tag: string; relVol: number } | null = null;

  for (let i = phaseBStart + 1; i <= R.endIdx; i++) {
    const c = candles[i];
    const relVol = (c.volume || 0) / Math.max(1e-9, vma[i] || 1);

    if (i < phaseCSearchStart) {
      if (c.high > R.top + R.height * 0.03 && c.close <= R.top + R.height * 0.08 && !hasTopTestB) {
        hasTopTestB = true;
        events.push({ idx: i, tag: 'UA', pos: 'high' });
      }
      if (c.low < R.bottom - R.height * 0.03 && c.close >= R.bottom - R.height * 0.08 && !hasBotTestB) {
        hasBotTestB = true;
        events.push({ idx: i, tag: 'ST as SOW', pos: 'low' });
      }
    } else {
      if (c.low < R.bottom - R.height * 0.02) {
        const reenter = candles.slice(i, Math.min(n, i + 5)).some((k) => k.close > R.bottom);
        if (reenter) {
          const depth = (R.bottom - c.low) / R.height;
          const sTag =
            depth > 0.22 && relVol >= 1.4
              ? 'Spring #1 (TSO)'
              : relVol <= 0.85 && depth <= 0.12
              ? 'Spring #3'
              : 'Spring #2';
          if (!springEvt || c.low < springEvt.price) {
            springEvt = { idx: i, price: c.low, tag: sTag, relVol };
          }
        }
      }
      if (c.high > R.top + R.height * 0.02) {
        const reenter = candles.slice(i, Math.min(n, i + 5)).some((k) => k.close < R.top);
        if (reenter) {
          if (!utadEvt || c.high > utadEvt.price) {
            utadEvt = { idx: i, price: c.high, tag: 'UTAD', relVol };
          }
        }
      }
    }
  }

  let dominantShakeout: {
    idx: number;
    price: number;
    tag: string;
    relVol: number;
    side: 'bull' | 'bear';
  } | null = null;
  if (springEvt && utadEvt) {
    dominantShakeout =
      springEvt.idx >= utadEvt.idx
        ? { ...springEvt, side: 'bull' }
        : { ...utadEvt, side: 'bear' };
  } else if (springEvt) {
    dominantShakeout = { ...springEvt, side: 'bull' };
  } else if (utadEvt) {
    dominantShakeout = { ...utadEvt, side: 'bear' };
  }

  let shakeoutTest: { idx: number; price: number; side: 'bull' | 'bear' } | null = null;
  if (dominantShakeout) {
    events.push({
      idx: dominantShakeout.idx,
      tag: dominantShakeout.tag,
      pos: dominantShakeout.side === 'bull' ? 'low' : 'high',
    });
    phases.push({ label: 'Fase C', idx: Math.max(phaseBStart + 1, dominantShakeout.idx - 2) });

    for (let i = dominantShakeout.idx + 2; i <= Math.min(lastIdx, dominantShakeout.idx + 12); i++) {
      const c = candles[i];
      const s = signals[i];
      if (dominantShakeout.side === 'bull') {
        if (
          c.low > dominantShakeout.price &&
          c.low <= R.bottom + R.height * 0.35 &&
          (s.noSupply || (c.volume || 0) < (vma[i] || 1) * 0.82)
        ) {
          shakeoutTest = { idx: i, price: c.low, side: 'bull' };
          events.push({ idx: i, tag: 'Test', pos: 'low' });
          break;
        }
      } else {
        if (
          c.high < dominantShakeout.price &&
          c.high >= R.top - R.height * 0.35 &&
          (s.noDemand || (c.volume || 0) < (vma[i] || 1) * 0.82)
        ) {
          shakeoutTest = { idx: i, price: c.high, side: 'bear' };
          events.push({ idx: i, tag: 'Test', pos: 'high' });
          break;
        }
      }
    }
  }

  let currentPhase: WyckoffPhaseLetter = 'B';
  let buecEvt: { idx: number; price: number } | null = null;
  let lpsyEvt: { idx: number; price: number } | null = null;

  if (R.breakoutDir === 'up' && R.breakoutIdx) {
    currentPhase = 'D';
    const dStart = dominantShakeout
      ? Math.min(R.breakoutIdx, dominantShakeout.idx + 2)
      : Math.max(phaseBStart + 2, R.breakoutIdx - 4);
    phases.push({ label: 'Fase D', idx: dStart });

    let jacIdx = R.breakoutIdx;
    for (let i = R.breakoutIdx; i <= Math.min(lastIdx, R.breakoutIdx + 12); i++) {
      if (candles[i].high >= candles[jacIdx].high) jacIdx = i;
      else if (candles[i].close < candles[jacIdx].low) break;
    }
    events.push({ idx: jacIdx, tag: 'SOS / JAC', pos: 'high' });

    for (let i = jacIdx + 1; i <= lastIdx; i++) {
      const c = candles[i];
      if (c.low <= R.top + R.height * 0.25 && c.close >= R.top - R.height * 0.12) {
        if (!buecEvt || c.low < buecEvt.price) buecEvt = { idx: i, price: c.low };
      }
    }
    if (buecEvt) {
      events.push({ idx: buecEvt.idx, tag: 'BU / BUEC', pos: 'low' });
      if (lastIdx > buecEvt.idx + 1 && lastCandle.close > candles[jacIdx].high * 0.995) {
        currentPhase = 'E';
        phases.push({ label: 'Fase E', idx: Math.min(lastIdx, buecEvt.idx + 1) });
      }
    } else if (lastCandle.close > R.top + R.height * 0.75) {
      currentPhase = 'E';
      phases.push({ label: 'Fase E', idx: Math.min(lastIdx, jacIdx + 2) });
    }
  } else if (R.breakoutDir === 'down' && R.breakoutIdx) {
    currentPhase = 'D';
    const dStart = dominantShakeout
      ? Math.min(R.breakoutIdx, dominantShakeout.idx + 2)
      : Math.max(phaseBStart + 2, R.breakoutIdx - 4);
    phases.push({ label: 'Fase D', idx: dStart });

    let msowIdx = R.breakoutIdx;
    for (let i = R.breakoutIdx; i <= Math.min(lastIdx, R.breakoutIdx + 12); i++) {
      if (candles[i].low <= candles[msowIdx].low) msowIdx = i;
      else if (candles[i].close > candles[msowIdx].high) break;
    }
    events.push({ idx: msowIdx, tag: 'MSOW', pos: 'low' });

    for (let i = msowIdx + 1; i <= lastIdx; i++) {
      const c = candles[i];
      if (c.high >= R.bottom - R.height * 0.25 && c.close <= R.bottom + R.height * 0.12) {
        if (!lpsyEvt || c.high > lpsyEvt.price) lpsyEvt = { idx: i, price: c.high };
      }
    }
    if (lpsyEvt) {
      events.push({ idx: lpsyEvt.idx, tag: 'FTI / LPSY', pos: 'high' });
      if (lastIdx > lpsyEvt.idx + 1 && lastCandle.close < candles[msowIdx].low * 1.005) {
        currentPhase = 'E';
        phases.push({ label: 'Fase E', idx: Math.min(lastIdx, lpsyEvt.idx + 1) });
      }
    } else if (lastCandle.close < R.bottom - R.height * 0.75) {
      currentPhase = 'E';
      phases.push({ label: 'Fase E', idx: Math.min(lastIdx, msowIdx + 2) });
    }
  } else if (dominantShakeout && lastIdx - dominantShakeout.idx <= 14) {
    currentPhase = 'C';
  } else if (lastIdx - stIdx <= 4) {
    currentPhase = 'A';
  } else {
    currentPhase = 'B';
  }

  const footprints = evaluateRangeFootprints(
    candles,
    { startIdx: R.startIdx, endIdx: R.endIdx, top: R.top, bottom: R.bottom },
    weis
  );
  const vp = computeVolumeProfile(candles, R.startIdx, R.endIdx, 36);
  const vpoc = vp ? vp.vpoc : (R.top + R.bottom) / 2;

  let clue2 = 0;
  if (hasTopTestB && !hasBotTestB) clue2 = 1;
  else if (hasBotTestB && !hasTopTestB) clue2 = -1;

  const clue3 = dominantShakeout ? (dominantShakeout.side === 'bull' ? 2 : -2) : 0;

  let clue4 = 0;
  if (R.breakoutDir === 'up') clue4 = 2;
  else if (R.breakoutDir === 'down') clue4 = -2;
  else {
    const recentSig = signals.slice(-6);
    const sosCnt = recentSig.filter((s) => s.sosBar).length;
    const sowCnt = recentSig.filter((s) => s.sowBar).length;
    if (sosCnt > sowCnt) clue4 = 1;
    else if (sowCnt > sosCnt) clue4 = -1;
  }

  const clue5 = footprints ? footprints.volBias : 0;
  const clue6 = footprints ? footprints.weisBias : 0;
  const clueScores = { clue1, clue2, clue3, clue4, clue5, clue6 };
  const totalScore = clue1 + clue2 + clue3 + clue4 + clue5 + clue6;

  let structure: WyckoffStructureType = 'aleatorio';
  if (R.isWeakFallback && Math.abs(totalScore) < 3) {
    if (macro.bias === 'comprador') structure = 'tendencia_alcista';
    else if (macro.bias === 'vendedor') structure = 'tendencia_bajista';
    else structure = 'aleatorio';
  } else if (totalScore >= 2) {
    structure = isDownPrior ? 'acumulacion' : 'reacumulacion';
  } else if (totalScore <= -2) {
    structure = isDownPrior ? 'redistribucion' : 'distribucion';
  } else {
    structure = isDownPrior ? 'acumulacion' : 'distribucion';
  }

  if (structure === 'distribucion' || structure === 'redistribucion') {
    events.forEach((ev) => {
      if (ev.tag === 'UA') ev.tag = 'UT';
      if (ev.tag === 'ST as SOW') ev.tag = 'mSOW';
    });
  }

  const recent5 = signals.slice(-5);
  const recentSOS = recent5.some((s) => s.sosBar);
  const recentSOW = recent5.some((s) => s.sowBar);
  const recentNS = recent5.some((s) => s.noSupply);
  const recentND = recent5.some((s) => s.noDemand);
  const recentClimax = signals.slice(-3).some((s) => s.climax);
  const recentBogomazovBear = signals.slice(-4).some((s) => s.controlShift === 'bear');
  const recentBogomazovBull = signals.slice(-4).some((s) => s.controlShift === 'bull');
  const recentSotBear = sotEvents.some((ev) => ev.type === 'bear' && lastIdx - ev.idx <= 6);
  const recentSotBull = sotEvents.some((ev) => ev.type === 'bull' && lastIdx - ev.idx <= 6);

  const pnf = computePointAndFigure(candles.slice(R.startIdx), null, 3);
  const pnfMove = Math.max(
    R.height * 1.15,
    Math.min(R.height * 2.8, pnf.columns.length * pnf.boxSize * 3 * 0.55)
  );

  const detectedPhase = currentPhase;
  const detectedStructure = structure;
  const effBias: WyckoffBias = isGuided && manualContext?.bias ? manualContext.bias : macro.bias;
  const effStructure: WyckoffStructureType =
    isGuided && manualContext?.structure ? manualContext.structure : structure;
  const effPhase: WyckoffPhaseLetter =
    isGuided && manualContext?.phase ? manualContext.phase : currentPhase;

  const autoHtfCode =
    htfLabel === '1M' || htfLabel === '1mo'
      ? '1M'
      : htfLabel === '1w'
      ? '1S'
      : htfLabel === '1d'
      ? '1D'
      : htfLabel === '4h'
      ? '4H'
      : htfLabel === '1h'
      ? '1H'
      : '1D';
  const effHtfCode = isGuided && manualContext?.htf ? manualContext.htf : autoHtfCode;

  const isBullStruct = ['acumulacion', 'reacumulacion', 'tendencia_alcista'].includes(effStructure);
  const isBearStruct = ['distribucion', 'redistribucion', 'tendencia_bajista'].includes(effStructure);
  const effStructLabel = STRUCT_LABELS[effStructure] || effStructure;

  const reasons: string[] = [];
  if (isGuided) {
    reasons.push(
      `Modo guiado por tu contexto: Marco ${effHtfCode} · Sesgo ${effBias} · ${effStructLabel} · Fase ${effPhase}${
        R.isManualRange ? ' (usando tu Rango dibujado)' : ''
      }.`
    );
    if (manualContext?.bias && macro.bias !== 'neutral' && manualContext.bias !== macro.bias) {
      reasons.push(
        `⚠ Nota didáctica (Marco ${htfLabel}): los datos cuantitativos del marco superior apuntan a sesgo "${macro.bias}", distinto a tu sesgo manual ("${effBias}").`
      );
    }
    if (
      manualContext?.structure &&
      ((isBullStruct && totalScore <= -2) || (isBearStruct && totalScore >= 2))
    ) {
      reasons.push(
        `⚠ Nota didáctica (6 Huellas): el balance cuantitativo del rango (${
          totalScore > 0 ? '+' : ''
        }${totalScore}) contradice la estructura elegida; exige confirmación extra.`
      );
    }
    if (manualContext?.phase && manualContext.phase !== detectedPhase) {
      reasons.push(
        `ℹ Nota didáctica (Fase): el detector automático estima Fase ${detectedPhase}, pero el plan se calcula respetando tu Fase ${effPhase}.`
      );
    }
  }
  reasons.push(`Contexto macro (${htfLabel}): ${macro.summary}`);
  if (!R.isWeakFallback) {
    reasons.push(
      `${R.isManualRange ? 'Rango manual activo' : 'Estructura detectada'} entre Creek ${fmt(
        R.top
      )} e Ice ${fmt(R.bottom)} (${R.endIdx - R.startIdx} velas, VPOC en ${fmt(vpoc)}).`
    );
  } else {
    reasons.push('No se aprecia un rango lateral clásico limpio; se evalúa la dinámica tendencial reciente.');
  }
  if (footprints) {
    reasons.push(`Volumen del rango: ${footprints.volSummary}.`);
    reasons.push(`Weis Wave: ${footprints.weisSummary}.`);
  }
  if (dominantShakeout) {
    reasons.push(
      `Sacudida detectada en Fase C (${dominantShakeout.tag} en ${fmt(dominantShakeout.price)})${
        shakeoutTest ? ' con Test posterior confirmado' : ' — pendiente de test o confirmación'
      }.`
    );
  }
  if (recentSOS) reasons.push('Gatillo institucional reciente: vela SOSbar (fortaleza compradora).');
  if (recentSOW) reasons.push('Gatillo institucional reciente: vela SOWbar (agresividad vendedora).');
  if (recentNS) reasons.push('Test de falta de oferta reciente (No Supply).');
  if (recentND) reasons.push('Test de falta de demanda reciente (No Demand).');
  if (recentSotBear) reasons.push('Alerta SOT alcista: los últimos empujes al alza pierden recorrido.');
  if (recentSotBull) reasons.push('Alerta SOT bajista: los últimos empujes a la baja pierden recorrido.');

  let verdict: WyckoffCopilotVerdict;
  let tradePlan: WyckoffTradePlan | null = null;
  let scenarioPrimary = '';
  let scenarioAlt = '';
  let scenarioArrow: { idx1: number; price1: number; idx2: number; price2: number } | null = null;

  if (userPosition === 'LONG' || userPosition === 'SHORT') {
    const isLong = userPosition === 'LONG';
    const againstShakeout =
      dominantShakeout &&
      ((isLong && dominantShakeout.side === 'bear') || (!isLong && dominantShakeout.side === 'bull'));
    const againstBreakout =
      (isLong && R.breakoutDir === 'down') || (!isLong && R.breakoutDir === 'up');
    const againstGiro = (isLong && recentBogomazovBear) || (!isLong && recentBogomazovBull);
    const againstSot = (isLong && recentSotBear) || (!isLong && recentSotBull);
    const againstTrigger = (isLong && recentSOW) || (!isLong && recentSOS);
    const againstManualStruct =
      isGuided &&
      ((isLong && isBearStruct && ['C', 'D', 'E'].includes(effPhase)) ||
        (!isLong && isBullStruct && ['C', 'D', 'E'].includes(effPhase)));
    const manualPhaseAStop = isGuided && effPhase === 'A';

    if (
      againstBreakout ||
      (againstShakeout && lastIdx - dominantShakeout!.idx <= 8) ||
      againstManualStruct
    ) {
      verdict = {
        action: 'SALIR',
        badge: '🔴 SALIR DE LA POSICIÓN',
        tone: 'bear',
        confidence: 'ALTA',
        headline: againstManualStruct
          ? `Tu contexto marca ${effStructLabel} en Fase ${effPhase} en contra de tu posición ${
              isLong ? 'larga' : 'corta'
            }.`
          : isLong
          ? 'Señal definitiva de salida en largos: desequilibrio bajista / UTAD en contra.'
          : 'Señal definitiva de salida en cortos: desequilibrio alcista / Spring en contra.',
        nextStep:
          'Cerrar posición por completo (Parte 8, p. 278: no mantener posición contra potencial Fase C o rotura contraria).',
      };
    } else if (
      manualPhaseAStop ||
      (recentClimax && ((isLong && lastCandle.close > R.top) || (!isLong && lastCandle.close < R.bottom)))
    ) {
      verdict = {
        action: 'SALIR_PARCIAL',
        badge: manualPhaseAStop ? '🟠 TOMAR BENEFICIOS (FASE A)' : '🟠 TOMAR BENEFICIOS (CLÍMAX)',
        tone: 'warn',
        confidence: 'MEDIA',
        headline: manualPhaseAStop
          ? 'Has marcado Fase A de parada de la tendencia previa: zona clásica de recogida de beneficios.'
          : 'Volumen climático en zona extendida: posible inicio de Fase A de parada.',
        nextStep: 'Cerrar 50%–100% de la posición y proteger el resto en Breakeven +1 (Parte 8, p. 276).',
      };
    } else if (againstGiro || againstSot || againstTrigger) {
      verdict = {
        action: 'PROTEGER',
        badge: '🟠 PROTEGER / REDUCIR',
        tone: 'warn',
        confidence: 'MEDIA',
        headline: 'Indicios de agotamiento o giro de control a corto plazo en contra de tu posición.',
        nextStep: isLong
          ? `Asegurar beneficios parciales y ajustar Stop Loss bajo ${fmt(Math.min(lastCandle.low, vpoc))}.`
          : `Asegurar beneficios parciales y ajustar Stop Loss sobre ${fmt(Math.max(lastCandle.high, vpoc))}.`,
      };
    } else {
      const trailLevel = isLong
        ? Math.max(R.bottom, lastCandle.low - lastAtr * 1.4)
        : Math.min(R.top, lastCandle.high + lastAtr * 1.4);
      verdict = {
        action: 'MANTENER',
        badge: '🟢 MANTENER POSICIÓN',
        tone: 'bull',
        confidence: Math.abs(totalScore) >= 3 ? 'ALTA' : 'MEDIA',
        headline: `Sin evidencias claras de parada contraria (${
          effPhase === 'E' ? 'Fase E activa' : `Fase ${effPhase} · ${effStructLabel}`
        }).`,
        nextStep: `Dejar correr hacia zona de liquidez / objetivo y situar Stop de protección en ${fmt(trailLevel)}.`,
      };
    }
    scenarioPrimary = verdict.nextStep;
    scenarioAlt = isLong
      ? `Cerrar si aparece SOWbar cerrando por debajo de ${fmt(R.top)} o nueva Fase A.`
      : `Cerrar si aparece SOSbar cerrando por encima de ${fmt(R.bottom)} o nueva Fase A.`;
  } else {
    const entryPrice = lastCandle.close;

    const buildLongPlan = (
      setupName: string,
      slPrice: number,
      tp1Price: number,
      tp2Price: number
    ): WyckoffTradePlan => {
      const safeSl = Math.min(slPrice, entryPrice - lastAtr * 0.6);
      const risk = Math.max(1e-6, entryPrice - safeSl);
      const safeTp1 = Math.max(tp1Price, entryPrice + risk * 1.5);
      const safeTp2 = Math.max(tp2Price, safeTp1 + risk * 1.0);
      return {
        dir: 'LARGO',
        setup: setupName,
        entry: entryPrice,
        sl: safeSl,
        tp1: safeTp1,
        tp2: safeTp2,
        rr1: (safeTp1 - entryPrice) / risk,
        rr2: (safeTp2 - entryPrice) / risk,
      };
    };

    const buildShortPlan = (
      setupName: string,
      slPrice: number,
      tp1Price: number,
      tp2Price: number
    ): WyckoffTradePlan => {
      const safeSl = Math.max(slPrice, entryPrice + lastAtr * 0.6);
      const risk = Math.max(1e-6, safeSl - entryPrice);
      const safeTp1 = Math.min(tp1Price, entryPrice - risk * 1.5);
      const safeTp2 = Math.min(tp2Price, safeTp1 - risk * 1.0);
      return {
        dir: 'CORTO',
        setup: setupName,
        entry: entryPrice,
        sl: safeSl,
        tp1: safeTp1,
        tp2: safeTp2,
        rr1: (entryPrice - safeTp1) / risk,
        rr2: (entryPrice - safeTp2) / risk,
      };
    };

    const nearCreekAfterBreak =
      R.breakoutDir === 'up' &&
      buecEvt &&
      lastIdx - buecEvt.idx <= 6 &&
      lastCandle.close >= R.top - R.height * 0.08 &&
      (recentSOS || recentNS || lastCandle.close > lastCandle.open);

    const nearIceAfterBreak =
      R.breakoutDir === 'down' &&
      lpsyEvt &&
      lastIdx - lpsyEvt.idx <= 6 &&
      lastCandle.close <= R.bottom + R.height * 0.08 &&
      (recentSOW || recentND || lastCandle.close < lastCandle.open);

    const validSpringEntry =
      dominantShakeout &&
      dominantShakeout.side === 'bull' &&
      lastIdx - dominantShakeout.idx <= 10 &&
      lastCandle.close >= R.bottom &&
      (dominantShakeout.tag === 'Spring #3' || shakeoutTest || recentSOS || recentNS);

    const validUtadEntry =
      dominantShakeout &&
      dominantShakeout.side === 'bear' &&
      lastIdx - dominantShakeout.idx <= 10 &&
      lastCandle.close <= R.top &&
      (dominantShakeout.relVol <= 0.9 || shakeoutTest || recentSOW || recentND);

    const validPhaseELong =
      effPhase === 'E' &&
      (R.breakoutDir === 'up' || isGuided) &&
      (recentNS || recentSOS) &&
      !recentClimax &&
      !recentSotBear;
    const validPhaseEShort =
      effPhase === 'E' &&
      (R.breakoutDir === 'down' || isGuided) &&
      (recentND || recentSOW) &&
      !recentClimax &&
      !recentSotBull;

    if (isGuided) {
      const biasConflict =
        (effBias === 'comprador' && isBearStruct) || (effBias === 'vendedor' && isBullStruct);

      if (effStructure === 'aleatorio') {
        verdict = {
          action: 'NO_OPERAR',
          badge: '⚪ NO OPERAR (RANGO ALEATORIO)',
          tone: 'neutral',
          confidence: 'ALTA',
          headline: 'Has clasificado la estructura como Rango Aleatorio: sin ventaja estadística.',
          nextStep: 'Permanece fuera, sube de temporalidad o cambia a otro activo de tus Favoritos.',
        };
        scenarioPrimary = 'Mantenerse al margen hasta observar una estructura clara con causa definida.';
        scenarioAlt = 'Cambiar a un activo con mejor claridad estructural.';
      } else if (biasConflict) {
        verdict = {
          action: 'NO_OPERAR',
          badge: '⚪ NO OPERAR (CONTRA SESGO MAYOR)',
          tone: 'neutral',
          confidence: 'ALTA',
          headline: `Regla Vital: tu Estructura (${effStructLabel}) va en contra del Sesgo Mayor (${effBias}).`,
          nextStep:
            'El método Wyckoff (Parte 8) prohíbe operar contra el marco superior. Espera alineación o ajusta tu lectura del contexto.',
        };
        scenarioPrimary = `Esperar a que la estructura menor se alinee con el sesgo mayor (${effBias}).`;
        scenarioAlt = `Revisar el marco superior (${effHtfCode}) para verificar si el sesgo mayor realmente ha girado.`;
      } else if (effPhase === 'A' || effPhase === 'B') {
        verdict = {
          action: 'ESPERAR',
          badge: `🟡 ESPERAR EN EXTREMOS (FASE ${effPhase})`,
          tone: 'warn',
          confidence: 'MEDIA',
          headline:
            effPhase === 'A'
              ? `En Fase A (${effStructLabel}) el mercado está frenando la tendencia previa: aún es pronto para entrar.`
              : `Construcción de causa en Fase B (${effStructLabel}): no operar en la zona media del rango.`,
          nextStep: isBullStruct
            ? `Poner alerta en el Ice (${fmt(R.bottom)}) para vigilar Spring/Test en Fase C o rotura del Creek (${fmt(R.top)}) con volumen.`
            : `Poner alerta en el Creek (${fmt(R.top)}) para vigilar UTAD/Test en Fase C o rotura bajista del Ice (${fmt(R.bottom)}).`,
        };
        scenarioPrimary = isBullStruct
          ? `Esperar visita al soporte Ice (${fmt(R.bottom)}) para posible Spring/LPS antes de buscar largos.`
          : `Esperar visita a la resistencia Creek (${fmt(R.top)}) para posible UTAD/LPSY antes de buscar cortos.`;
        scenarioAlt = 'Si el precio permanece errático sin intención en el centro del rango, descartar operación.';
      } else if (effPhase === 'C') {
        if (isBullStruct) {
          const slRef =
            dominantShakeout?.side === 'bull'
              ? dominantShakeout.price - lastAtr * 0.35
              : R.bottom - lastAtr * 0.35;
          tradePlan = buildLongPlan(
            shakeoutTest || recentNS
              ? 'Fase C - En el test de la sacudida'
              : 'Fase C - En la sacudida (Spring #3 / UT sin vol)',
            slRef,
            R.top,
            R.top + R.height * 0.9
          );
          if (validSpringEntry || recentSOS || recentNS) {
            verdict = {
              action: 'ENTRAR_LARGO',
              badge: '🟢 POSIBLE COMPRA (FASE C · SPRING/TEST)',
              tone: 'bull',
              confidence: effBias === 'comprador' && totalScore >= 2 ? 'ALTA' : 'MEDIA',
              headline: `Fase C en ${effStructLabel} con señal de apoyo comprador (Spring/Test o SOS/No Supply).`,
              nextStep: `Buscar entrada largo con Stop Loss bajo ${fmt(tradePlan.sl)}, TP1 en Creek (${fmt(tradePlan.tp1)}) y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR GATILLO (FASE C LARGO)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Has situado el activo en Fase C (${effStructLabel}), pero falta la vela gatillo de entrada.`,
              nextStep: `Esperar test con bajo volumen (No Supply) o vela SOSbar sobre el Ice (${fmt(R.bottom)}) antes de activar el plan (SL ref. ${fmt(tradePlan.sl)}).`,
            };
          }
          scenarioPrimary = `Impulso alcista de Fase D desde la zona de soporte (${fmt(R.bottom)}) hacia el Creek (${fmt(R.top)}).`;
          scenarioAlt = `Invalidación si pierde ${fmt(tradePlan.sl)} con volumen vendedor (SOWbar).`;
          scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
        } else {
          const slRef =
            dominantShakeout?.side === 'bear'
              ? dominantShakeout.price + lastAtr * 0.35
              : R.top + lastAtr * 0.35;
          tradePlan = buildShortPlan(
            shakeoutTest || recentND
              ? 'Fase C - En el test de la sacudida'
              : 'Fase C - En la sacudida (Spring #3 / UT sin vol)',
            slRef,
            R.bottom,
            R.bottom - R.height * 0.9
          );
          if (validUtadEntry || recentSOW || recentND) {
            verdict = {
              action: 'ENTRAR_CORTO',
              badge: '🔴 POSIBLE VENTA (FASE C · UTAD/TEST)',
              tone: 'bear',
              confidence: effBias === 'vendedor' && totalScore <= -2 ? 'ALTA' : 'MEDIA',
              headline: `Fase C en ${effStructLabel} con señal vendedora (UTAD/Test o SOW/No Demand).`,
              nextStep: `Buscar entrada corto con Stop Loss sobre ${fmt(tradePlan.sl)}, TP1 en Ice (${fmt(tradePlan.tp1)}) y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR GATILLO (FASE C CORTO)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Has situado el activo en Fase C (${effStructLabel}), pero aún falta el gatillo bajista.`,
              nextStep: `Esperar test con poco volumen (No Demand) o vela SOWbar bajo el Creek (${fmt(R.top)}) antes de entrar (SL ref. ${fmt(tradePlan.sl)}).`,
            };
          }
          scenarioPrimary = `Impulso bajista de Fase D desde el Creek (${fmt(R.top)}) hacia el soporte Ice (${fmt(R.bottom)}).`;
          scenarioAlt = `Invalidación si supera ${fmt(tradePlan.sl)} con fuerte volumen comprador.`;
          scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
        }
      } else if (effPhase === 'D') {
        if (isBullStruct) {
          const slRef = buecEvt
            ? Math.min(buecEvt.price, R.top) - lastAtr * 0.4
            : Math.min(entryPrice - lastAtr * 1.1, R.top - lastAtr * 0.35);
          tradePlan = buildLongPlan(
            'Fase D - Test tras la rotura (BUEC / LPSY)',
            slRef,
            R.top + R.height,
            R.top + pnfMove
          );
          if (nearCreekAfterBreak || recentSOS || recentNS) {
            verdict = {
              action: 'ENTRAR_LARGO',
              badge: '🟢 POSIBLE COMPRA (FASE D · BUEC)',
              tone: 'bull',
              confidence: effBias === 'comprador' && totalScore >= 2 ? 'ALTA' : 'MEDIA',
              headline: `Fase D en ${effStructLabel} con confirmación compradora (BUEC / SOSbar / No Supply).`,
              nextStep: `Entrada en largo con Stop Loss en ${fmt(tradePlan.sl)}, TP1 en ${fmt(tradePlan.tp1)} (50% + Breakeven) y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR TEST (FASE D · BUEC)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Fase D en ${effStructLabel}: regla del libro — no perseguir la rotura sin test de confirmación.`,
              nextStep: `Esperar retroceso ordenado hacia Creek (${fmt(R.top)}) / VPOC (${fmt(vpoc)}) con bajo volumen y gatillo SOSbar.`,
            };
          }
          scenarioPrimary = `Confirmación sobre Creek (${fmt(R.top)}) para despegar a Fase E hacia ${fmt(tradePlan.tp1)}.`;
          scenarioAlt = `Invalidación si reingresa al rango cerrando bajo ${fmt(R.top)} con volumen alto.`;
          scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
        } else {
          const slRef = lpsyEvt
            ? Math.max(lpsyEvt.price, R.bottom) + lastAtr * 0.4
            : Math.max(entryPrice + lastAtr * 1.1, R.bottom + lastAtr * 0.35);
          tradePlan = buildShortPlan(
            'Fase D - Test tras la rotura (BUEC / LPSY)',
            slRef,
            R.bottom - R.height,
            R.bottom - pnfMove
          );
          if (nearIceAfterBreak || recentSOW || recentND) {
            verdict = {
              action: 'ENTRAR_CORTO',
              badge: '🔴 POSIBLE VENTA (FASE D · LPSY)',
              tone: 'bear',
              confidence: effBias === 'vendedor' && totalScore <= -2 ? 'ALTA' : 'MEDIA',
              headline: `Fase D en ${effStructLabel} con confirmación vendedora (LPSY / SOWbar / No Demand).`,
              nextStep: `Entrada en corto con Stop Loss en ${fmt(tradePlan.sl)}, TP1 en ${fmt(tradePlan.tp1)} (50% + Breakeven) y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR TEST (FASE D · LPSY)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Fase D en ${effStructLabel}: no vender en la rotura sin test de confirmación.`,
              nextStep: `Esperar rebote débil hacia Ice (${fmt(R.bottom)}) / VPOC (${fmt(vpoc)}) con bajo volumen y gatillo SOWbar.`,
            };
          }
          scenarioPrimary = `Rechazo bajo Ice (${fmt(R.bottom)}) para iniciar tendencia bajista en Fase E hacia ${fmt(tradePlan.tp1)}.`;
          scenarioAlt = `Invalidación si recupera ${fmt(R.bottom)} con fuerte demanda.`;
          scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
        }
      } else {
        if (isBullStruct) {
          tradePlan = buildLongPlan(
            'Fase E - Test / Estructura menor / Ordinary',
            lastCandle.low - lastAtr * 1.1,
            entryPrice + lastAtr * 2.4,
            entryPrice + lastAtr * 4.2
          );
          if (validPhaseELong) {
            verdict = {
              action: 'ENTRAR_LARGO',
              badge: '🟢 CONTINUACIÓN LARGO (FASE E)',
              tone: 'bull',
              confidence: effBias === 'comprador' ? 'ALTA' : 'MEDIA',
              headline: `Fase E alcista (${effStructLabel}) con test sano / vela SOSbar a favor.`,
              nextStep: `Incorporación en tendencia con Stop Loss en ${fmt(tradePlan.sl)}, TP1 en ${fmt(tradePlan.tp1)} y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR RETROCESO (FASE E ALCISTA)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Tendencia alcista en Fase E (${effStructLabel}): no entrar persiguiendo sin retroceso.`,
              nextStep: `Esperar retroceso con poco volumen (No Supply), reacumulación menor u Ordinary Shakeout antes de entrar (SL ref. ${fmt(tradePlan.sl)}).`,
            };
          }
          scenarioPrimary = `Continuación alcista hacia ${fmt(tradePlan.tp1)} tras retroceso sano.`;
          scenarioAlt = 'Detener compras si aparece volumen climático o inicio de nueva Fase A.';
        } else {
          tradePlan = buildShortPlan(
            'Fase E - Test / Estructura menor / Ordinary',
            lastCandle.high + lastAtr * 1.1,
            entryPrice - lastAtr * 2.4,
            entryPrice - lastAtr * 4.2
          );
          if (validPhaseEShort) {
            verdict = {
              action: 'ENTRAR_CORTO',
              badge: '🔴 CONTINUACIÓN CORTO (FASE E)',
              tone: 'bear',
              confidence: effBias === 'vendedor' ? 'ALTA' : 'MEDIA',
              headline: `Fase E bajista (${effStructLabel}) con test débil / vela SOWbar a favor.`,
              nextStep: `Incorporación en cortos con Stop Loss en ${fmt(tradePlan.sl)}, TP1 en ${fmt(tradePlan.tp1)} y TP2 en ${fmt(tradePlan.tp2)}.`,
            };
          } else {
            verdict = {
              action: 'ESPERAR',
              badge: '🟡 ESPERAR RETROCESO (FASE E BAJISTA)',
              tone: 'warn',
              confidence: 'MEDIA',
              headline: `Tendencia bajista en Fase E (${effStructLabel}): no vender persiguiendo el precio.`,
              nextStep: `Esperar rebote débil (No Demand), redistribución menor u Ordinary Upthrust antes de entrar (SL ref. ${fmt(tradePlan.sl)}).`,
            };
          }
          scenarioPrimary = `Continuación bajista hacia ${fmt(tradePlan.tp1)} tras rebote débil.`;
          scenarioAlt = 'Detener ventas si aparece Selling Climax o fallo estructural alcista.';
        }
      }
    } else if (nearCreekAfterBreak && macro.bias !== 'vendedor') {
      tradePlan = buildLongPlan(
        'Fase D - Test tras la rotura (BUEC / LPSY)',
        Math.min(buecEvt!.price, R.top) - lastAtr * 0.4,
        R.top + R.height,
        R.top + pnfMove
      );
      verdict = {
        action: 'ENTRAR_LARGO',
        badge: '🟢 POSIBLE COMPRA (FASE D · BUEC)',
        tone: 'bull',
        confidence: macro.bias === 'comprador' && totalScore >= 4 ? 'ALTA' : 'MEDIA',
        headline: `Confirmación alcista sobre el Creek roto (${fmt(R.top)}) sin reingreso al rango.`,
        nextStep: `Buscar entrada largo con Stop Loss bajo el Creek/BUEC (${fmt(tradePlan.sl)}), TP1 en ${fmt(tradePlan.tp1)} (50% + Breakeven) y TP2 en ${fmt(tradePlan.tp2)}.`,
      };
      scenarioPrimary = `Continuación alcista en Fase E hacia ${fmt(tradePlan.tp1)} y ${fmt(tradePlan.tp2)}.`;
      scenarioAlt = `Invalidación si el precio reingresa al rango cerrando bajo ${fmt(R.top)} con volumen alto (posible acumulación fallida).`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: Math.min(lastIdx + 12, n + 10), price2: tradePlan.tp1 };
    } else if (nearIceAfterBreak && macro.bias !== 'comprador') {
      tradePlan = buildShortPlan(
        'Fase D - Test tras la rotura (BUEC / LPSY)',
        Math.max(lpsyEvt!.price, R.bottom) + lastAtr * 0.4,
        R.bottom - R.height,
        R.bottom - pnfMove
      );
      verdict = {
        action: 'ENTRAR_CORTO',
        badge: '🔴 POSIBLE VENTA (FASE D · LPSY)',
        tone: 'bear',
        confidence: macro.bias === 'vendedor' && totalScore <= -4 ? 'ALTA' : 'MEDIA',
        headline: `Confirmación bajista bajo el Ice roto (${fmt(R.bottom)}) con rechazo vendedor.`,
        nextStep: `Buscar entrada corto con Stop Loss sobre el Ice/LPSY (${fmt(tradePlan.sl)}), TP1 en ${fmt(tradePlan.tp1)} (50% + Breakeven) y TP2 en ${fmt(tradePlan.tp2)}.`,
      };
      scenarioPrimary = `Desarrollo bajista en Fase E hacia ${fmt(tradePlan.tp1)} y ${fmt(tradePlan.tp2)}.`;
      scenarioAlt = `Invalidación si reingresa al rango cerrando sobre ${fmt(R.bottom)} con fuerte demanda.`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: Math.min(lastIdx + 12, n + 10), price2: tradePlan.tp1 };
    } else if (validSpringEntry && macro.bias !== 'vendedor') {
      tradePlan = buildLongPlan(
        shakeoutTest
          ? 'Fase C - En el test de la sacudida'
          : 'Fase C - En la sacudida (Spring #3 / UT sin vol)',
        dominantShakeout!.price - lastAtr * 0.35,
        R.top,
        R.top + R.height * 0.9
      );
      verdict = {
        action: 'ENTRAR_LARGO',
        badge: '🟢 POSIBLE COMPRA (FASE C · SPRING)',
        tone: 'bull',
        confidence: shakeoutTest && totalScore >= 2 ? 'ALTA' : 'MEDIA',
        headline: `${dominantShakeout!.tag} detectado bajo el Ice (${fmt(R.bottom)}) con reingreso al rango (mejor R:R).`,
        nextStep: `Entrada en largo con Stop Loss bajo el mínimo del Spring (${fmt(tradePlan.sl)}). Objetivo mínimo: visita al Creek (${fmt(tradePlan.tp1)}).`,
      };
      scenarioPrimary = `Impulso alcista de Fase D hacia el extremo superior (Creek ${fmt(R.top)}) y posterior rotura.`;
      scenarioAlt = `Invalidación si pierde el mínimo del Spring (${fmt(dominantShakeout!.price)}) sin rechazo comprador.`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: R.top };
    } else if (validUtadEntry && macro.bias !== 'comprador') {
      tradePlan = buildShortPlan(
        shakeoutTest
          ? 'Fase C - En el test de la sacudida'
          : 'Fase C - En la sacudida (Spring #3 / UT sin vol)',
        dominantShakeout!.price + lastAtr * 0.35,
        R.bottom,
        R.bottom - R.height * 0.9
      );
      verdict = {
        action: 'ENTRAR_CORTO',
        badge: '🔴 POSIBLE VENTA (FASE C · UTAD)',
        tone: 'bear',
        confidence: shakeoutTest && totalScore <= -2 ? 'ALTA' : 'MEDIA',
        headline: `Sacudida alcista (UTAD) sobre el Creek (${fmt(R.top)}) con reingreso al rango.`,
        nextStep: `Entrada en corto con Stop Loss sobre el máximo del UTAD (${fmt(tradePlan.sl)}). Objetivo mínimo: visita al Ice (${fmt(tradePlan.tp1)}).`,
      };
      scenarioPrimary = `Impulso bajista de Fase D hacia el soporte del rango (Ice ${fmt(R.bottom)}) y rotura bajista.`;
      scenarioAlt = `Invalidación si supera el máximo del UTAD (${fmt(dominantShakeout!.price)}) con volumen comprador.`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: R.bottom };
    } else if (validPhaseELong && macro.bias !== 'vendedor') {
      tradePlan = buildLongPlan(
        'Fase E - Test / Estructura menor / Ordinary',
        lastCandle.low - lastAtr * 1.1,
        entryPrice + lastAtr * 2.4,
        entryPrice + lastAtr * 4.2
      );
      verdict = {
        action: 'ENTRAR_LARGO',
        badge: '🟢 CONTINUACIÓN LARGO (FASE E)',
        tone: 'bull',
        confidence: 'MEDIA',
        headline: 'Tendencia alcista confirmada tras acumulación con test / vela SOSbar a favor.',
        nextStep: `Incorporación en tendencia con Stop Loss en ${fmt(tradePlan.sl)} y TP1 en ${fmt(tradePlan.tp1)}.`,
      };
      scenarioPrimary = `Continuación de máximos y mínimos crecientes hacia ${fmt(tradePlan.tp1)}.`;
      scenarioAlt = 'Detener compras si aparece volumen climático extremo o inicio de nueva Fase A.';
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
    } else if (validPhaseEShort && macro.bias !== 'comprador') {
      tradePlan = buildShortPlan(
        'Fase E - Test / Estructura menor / Ordinary',
        lastCandle.high + lastAtr * 1.1,
        entryPrice - lastAtr * 2.4,
        entryPrice - lastAtr * 4.2
      );
      verdict = {
        action: 'ENTRAR_CORTO',
        badge: '🔴 CONTINUACIÓN CORTO (FASE E)',
        tone: 'bear',
        confidence: 'MEDIA',
        headline: 'Tendencia bajista confirmada tras distribución con test / vela SOWbar a favor.',
        nextStep: `Incorporación en cortos con Stop Loss en ${fmt(tradePlan.sl)} y TP1 en ${fmt(tradePlan.tp1)}.`,
      };
      scenarioPrimary = `Continuación bajista hacia ${fmt(tradePlan.tp1)}.`;
      scenarioAlt = 'Detener ventas si aparece Selling Climax o fallo estructural alcista.';
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 10, price2: tradePlan.tp1 };
    } else if (R.breakoutDir === 'up' && !buecEvt) {
      tradePlan = buildLongPlan(
        'Fase D - Test tras la rotura (BUEC / LPSY)',
        R.top - lastAtr * 0.8,
        R.top + R.height,
        R.top + pnfMove
      );
      verdict = {
        action: 'ESPERAR',
        badge: '🟡 ESPERAR TEST (NO PERSEGUIR ROTURA)',
        tone: 'warn',
        confidence: 'MEDIA',
        headline: `El precio acaba de romper el Creek (${fmt(R.top)}), pero aún falta el test de confirmación (BUEC).`,
        nextStep: `Esperar retroceso con poco volumen hacia ${fmt(R.top)}–${fmt(vpoc)} y aparición de SOSbar antes de comprar (Parte 4, p. 130).`,
      };
      scenarioPrimary = `Retroceso ordenado hacia el Creek roto (${fmt(R.top)}) para formar BUEC y subir.`;
      scenarioAlt = `Si reingresa con fuerza bajo ${fmt(R.top)}, la rotura habrá sido una sacudida (UTAD).`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 6, price2: R.top };
    } else if (R.breakoutDir === 'down' && !lpsyEvt) {
      tradePlan = buildShortPlan(
        'Fase D - Test tras la rotura (BUEC / LPSY)',
        R.bottom + lastAtr * 0.8,
        R.bottom - R.height,
        R.bottom - pnfMove
      );
      verdict = {
        action: 'ESPERAR',
        badge: '🟡 ESPERAR TEST (NO PERSEGUIR ROTURA)',
        tone: 'warn',
        confidence: 'MEDIA',
        headline: `El precio ha roto el Ice (${fmt(R.bottom)}), pero aún no ha hecho el test de confirmación (LPSY).`,
        nextStep: `Esperar rebote débil hacia ${fmt(R.bottom)} con vela No Demand / SOWbar antes de vender en corto.`,
      };
      scenarioPrimary = `Retroceso débil al Ice roto (${fmt(R.bottom)}) para formar LPSY y continuar cayendo.`;
      scenarioAlt = `Si recupera ${fmt(R.bottom)} con fuerte volumen, habría sido un Spring/Shakeout.`;
      scenarioArrow = { idx1: lastIdx, price1: entryPrice, idx2: lastIdx + 6, price2: R.bottom };
    } else if (R.isWeakFallback && Math.abs(totalScore) <= 1) {
      verdict = {
        action: 'NO_OPERAR',
        badge: '⚪ NO OPERAR (SIN CLARIDAD)',
        tone: 'neutral',
        confidence: 'BAJA',
        headline: 'Contexto poco definido o rango aleatorio sin huellas institucionales claras.',
        nextStep: 'Sube de temporalidad (1D/1S) o cambia a otro activo de tus Favoritos (Parte 7, p. 244).',
      };
      scenarioPrimary = 'Mantenerse fuera del mercado hasta observar parada clara y construcción de causa.';
      scenarioAlt = 'Cambiar a un activo con estructura más limpia.';
    } else if (currentPhase === 'E') {
      const isUpE = R.breakoutDir === 'up' || totalScore >= 0;
      verdict = {
        action: 'ESPERAR',
        badge: `🟡 ESPERAR RETROCESO (FASE E ${isUpE ? 'ALCISTA' : 'BAJISTA'})`,
        tone: 'warn',
        confidence: 'MEDIA',
        headline: isUpE
          ? 'Tendencia alcista ya en marcha fuera del rango: no entrar tarde persiguiendo el precio.'
          : 'Tendencia bajista ya en marcha fuera del rango: no vender tarde persiguiendo el precio.',
        nextStep: isUpE
          ? `Esperar retroceso ordenado con poco volumen (LPS / No Supply), estructura menor de reacumulación o Ordinary Shakeout sobre ${fmt(R.top)}.`
          : `Esperar rebote débil con poco volumen (LPSY / No Demand), estructura menor de redistribución u Ordinary Upthrust bajo ${fmt(R.bottom)}.`,
      };
      scenarioPrimary = isUpE
        ? 'Esperar nuevo retroceso / reacumulación menor para incorporarse en largos a favor de la tendencia.'
        : 'Esperar nuevo retroceso alcista débil / redistribución menor para incorporarse en cortos.';
      scenarioAlt = 'Vigilar posible evento climático o inicio de Fase A de parada si la tendencia está muy extendida.';
    } else {
      verdict = {
        action: 'ESPERAR',
        badge: `🟡 ESPERAR EN EXTREMOS (FASE ${currentPhase})`,
        tone: 'warn',
        confidence: 'MEDIA',
        headline:
          currentPhase === 'A'
            ? 'El mercado está deteniendo la tendencia previa (Fase A). Incertidumbre alta.'
            : `Estructura construyendo causa en Fase B (${
                totalScore >= 1
                  ? 'ligero sesgo comprador'
                  : totalScore <= -1
                  ? 'ligero sesgo vendedor'
                  : 'equilibrio'
              }).`,
        nextStep: `Poner alertas en los extremos: vigilar posible Spring bajo ${fmt(
          R.bottom
        )} o rotura/UTAD sobre ${fmt(R.top)}. No operar en mitad del rango.`,
      };
      scenarioPrimary =
        totalScore >= 0
          ? `Esperar visita/sacudida al soporte Ice (${fmt(R.bottom)}) o rotura con volumen sobre Creek (${fmt(R.top)}).`
          : `Esperar visita/sacudida a la resistencia Creek (${fmt(R.top)}) o rotura bajista bajo Ice (${fmt(R.bottom)}).`;
      scenarioAlt = 'Si el precio queda errático en la parte media sin volumen direccional, descartar el activo.';
    }
  }

  if (!R.isWeakFallback) {
    drawings.push({
      id: 'auto_range',
      type: 'range',
      startIdx: R.startIdx,
      endIdx: R.endIdx,
      top: R.top,
      bottom: R.bottom,
    });
    drawings.push({
      id: 'auto_choch_a',
      type: 'choch',
      startIdx: R.stopIdx,
      endIdx: Math.min(R.endIdx, stIdx),
      top: R.top,
      bottom: R.bottom,
    });
  }
  phases.forEach((p, idx) => {
    drawings.push({ id: `auto_ph_${idx}`, type: 'phase', idx: p.idx, label: p.label });
  });
  events.forEach((ev, idx) => {
    const c = candles[Math.max(0, Math.min(lastIdx, ev.idx))];
    if (!c) return;
    drawings.push({
      id: `auto_ev_${idx}`,
      type: 'event',
      idx: ev.idx,
      price: ev.pos === 'high' ? c.high : c.low,
      pos: ev.pos,
      tag: ev.tag,
    });
  });
  if (scenarioArrow) {
    drawings.push({ id: 'auto_scenario', type: 'scenario', ...scenarioArrow });
  }

  return {
    ok: true,
    mode: isGuided ? 'guided' : 'auto',
    usedManualRange: Boolean(R.isManualRange),
    verdict,
    reasons,
    macro,
    context: {
      htf: effHtfCode,
      bias: effBias,
      structure: effStructure,
      phase: effPhase,
      scenarioPrimary,
      scenarioAlt,
      clueScores,
    },
    detected: {
      bias: macro.bias,
      structure: detectedStructure,
      phase: detectedPhase,
    },
    range: R.isWeakFallback ? null : R,
    vpoc,
    totalScore,
    tradePlan,
    drawings,
  };
}
