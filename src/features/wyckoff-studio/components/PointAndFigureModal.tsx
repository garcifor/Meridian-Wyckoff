import React, { useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { computePnFProjection, computePointAndFigure } from '../engine/indicators';
import type { PnFProjection, PnFResult, PnFTargetOverlay, WyckoffCandle } from '../types';

interface PointAndFigureModalProps {
  isOpen: boolean;
  onClose: () => void;
  candles: WyckoffCandle[];
  decimals: number;
  onProjectTargets: (targets: PnFTargetOverlay[]) => void;
}

export const PointAndFigureModal: React.FC<PointAndFigureModalProps> = ({
  isOpen,
  onClose,
  candles,
  decimals,
  onProjectTargets,
}) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [boxSizeInput, setBoxSizeInput] = useState<string>('');
  const [reversal, setReversal] = useState<number>(3);
  const [direction, setDirection] = useState<'up' | 'down'>('up');
  const [startCol, setStartCol] = useState<number>(0);
  const [endCol, setEndCol] = useState<number>(10);
  const [pnfResult, setPnfResult] = useState<PnFResult | null>(null);
  const [projection, setProjection] = useState<PnFProjection | null>(null);
  const [levels, setLevels] = useState<{ lps: number; extreme: number }>({ lps: 0, extreme: 0 });

  const recalculate = (autoEstimate: boolean) => {
    if (!candles.length) return;
    const rev = Math.max(1, Math.min(5, reversal || 3));
    const customBox = autoEstimate ? null : parseFloat(boxSizeInput) || null;
    const res = computePointAndFigure(candles, customBox, rev);
    setPnfResult(res);

    let sCol = startCol;
    let eCol = endCol;
    if (autoEstimate) {
      setBoxSizeInput(String(res.boxSize));
      const totalCols = res.columns.length;
      sCol = Math.max(0, Math.floor(totalCols * 0.2));
      eCol = Math.max(1, Math.floor(totalCols * 0.75));
      setStartCol(sCol);
      setEndCol(eCol);
    }

    const cols = res.columns;
    if (!cols.length) return;
    const clampedS = Math.max(0, Math.min(cols.length - 1, sCol));
    const clampedE = Math.max(clampedS, Math.min(cols.length - 1, eCol));
    const sliceCols = cols.slice(clampedS, clampedE + 1);
    const lpsCol = cols[clampedE];
    const lpsPrice = lpsCol ? lpsCol.endBox : candles[candles.length - 1].close;
    const extremePrice =
      direction === 'up'
        ? Math.min(...sliceCols.map((c) => Math.min(c.startBox, c.endBox)))
        : Math.max(...sliceCols.map((c) => Math.max(c.startBox, c.endBox)));

    const columnsCount = Math.max(1, clampedE - clampedS + 1);
    const proj = computePnFProjection({
      columnsCount,
      boxSize: res.boxSize,
      reversal: rev,
      lpsPrice,
      extremePrice,
      direction,
    });
    setProjection(proj);
    setLevels({ lps: lpsPrice, extreme: extremePrice });
  };

  useEffect(() => {
    if (isOpen && candles.length >= 5) {
      recalculate(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, candles]);

  useEffect(() => {
    if (!isOpen || !pnfResult || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const wrap = canvas.parentElement;
    if (!wrap) return;
    const dpr = window.devicePixelRatio || 1;
    const w = wrap.clientWidth || 840;
    const h = wrap.clientHeight || 340;
    canvas.width = w * dpr;
    canvas.height = h * dpr;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    ctx.fillStyle = '#0B101B';
    ctx.fillRect(0, 0, w, h);

    const cols = pnfResult.columns;
    const boxSize = pnfResult.boxSize;
    if (!cols.length) return;

    const sCol = Math.max(0, Math.min(cols.length - 1, startCol));
    const eCol = Math.max(sCol, Math.min(cols.length - 1, endCol));

    let minB = Infinity;
    let maxB = -Infinity;
    for (const c of cols) {
      minB = Math.min(minB, c.startBox, c.endBox);
      maxB = Math.max(maxB, c.startBox, c.endBox);
    }
    const rows = Math.max(6, Math.round((maxB - minB) / boxSize) + 3);
    const padL = 66;
    const padB = 26;
    const padT = 16;
    const cellW = Math.max(12, Math.min(24, (w - padL - 20) / Math.max(1, cols.length)));
    const cellH = Math.max(10, Math.min(20, (h - padT - padB) / rows));
    const boxToY = (b: number) => h - padB - ((b - minB) / boxSize + 1) * cellH;

    const xStart = padL + sCol * cellW;
    const xEnd = padL + (eCol + 1) * cellW;
    ctx.fillStyle = 'rgba(168, 85, 247, 0.14)';
    ctx.fillRect(xStart, padT, xEnd - xStart, h - padT - padB);
    ctx.strokeStyle = '#a855f7';
    ctx.strokeRect(xStart, padT, xEnd - xStart, h - padT - padB);

    ctx.font = '10px JetBrains Mono, monospace';
    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const stepR = Math.max(1, Math.floor(rows / 10));
    for (let r = 0; r <= rows; r += stepR) {
      const p = minB + r * boxSize;
      const y = boxToY(p);
      ctx.strokeStyle = 'rgba(51,65,85,0.28)';
      ctx.beginPath();
      ctx.moveTo(padL, y);
      ctx.lineTo(w - 10, y);
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.fillText(p.toFixed(decimals), padL - 6, y);
    }

    ctx.font = `bold ${Math.max(10, Math.floor(cellH * 0.82))}px JetBrains Mono, monospace`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    cols.forEach((col, ci) => {
      const x = padL + ci * cellW + cellW / 2;
      const lo = Math.min(col.startBox, col.endBox);
      const hi = Math.max(col.startBox, col.endBox);
      const steps = Math.round((hi - lo) / boxSize);
      ctx.fillStyle = col.type === 'X' ? '#22c55e' : '#ef4444';
      for (let s = 0; s <= steps; s++) {
        ctx.fillText(col.type, x, boxToY(lo + s * boxSize));
      }
      if (ci % Math.max(1, Math.floor(cols.length / 15)) === 0 || ci === sCol || ci === eCol) {
        ctx.fillStyle = ci === sCol || ci === eCol ? '#c084fc' : '#64748b';
        ctx.font = '9.5px JetBrains Mono, monospace';
        ctx.fillText(String(ci), x, h - 10);
        ctx.font = `bold ${Math.max(10, Math.floor(cellH * 0.82))}px JetBrains Mono, monospace`;
      }
    });
  }, [isOpen, pnfResult, startCol, endCol, decimals]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-5xl max-h-[90vh] flex flex-col rounded-xl border border-slate-700 bg-[#0F1523] text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-slate-800">
          <div>
            <h3 className="text-base font-display font-bold text-slate-50">
              Gráfico de Punto y Figura (Ley de Causa y Efecto — Parte 2)
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Cuantifica la causa mediante el conteo horizontal de columnas para proyectar el efecto Clásico (desde LPS/LPSY) y Moderado (desde el extremo).
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-slate-400 hover:text-slate-100 hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 overflow-y-auto flex-1">
          <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Tamaño Caja (Box)</label>
              <input
                type="number"
                step="any"
                value={boxSizeInput}
                onChange={(e) => setBoxSizeInput(e.target.value)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#0B101B] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Reversión</label>
              <input
                type="number"
                min={1}
                max={5}
                value={reversal}
                onChange={(e) => setReversal(Number(e.target.value) || 3)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#0B101B] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Dirección</label>
              <select
                value={direction}
                onChange={(e) => setDirection(e.target.value === 'down' ? 'down' : 'up')}
                className="w-full px-2 py-1.5 text-xs rounded-md bg-[#0B101B] border border-slate-700 text-slate-100"
              >
                <option value="up">Acumulación (Alza)</option>
                <option value="down">Distribución (Baja)</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Col. Inicio (SC/AR)</label>
              <input
                type="number"
                min={0}
                value={startCol}
                onChange={(e) => setStartCol(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#0B101B] border border-slate-700 text-slate-100"
              />
            </div>
            <div>
              <label className="block text-[11px] text-slate-400 mb-1">Col. Fin (LPS/LPSY)</label>
              <input
                type="number"
                min={0}
                value={endCol}
                onChange={(e) => setEndCol(Number(e.target.value) || 0)}
                className="w-full px-2.5 py-1.5 text-xs font-mono rounded-md bg-[#0B101B] border border-slate-700 text-slate-100"
              />
            </div>
            <button
              type="button"
              onClick={() => recalculate(false)}
              className="px-3 py-1.5 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 text-white cursor-pointer"
            >
              Recalcular
            </button>
          </div>

          <div className="w-full h-[340px] rounded-lg border border-slate-800 overflow-hidden bg-[#0B101B]">
            <canvas ref={canvasRef} className="w-full h-full block" />
          </div>

          {projection && pnfResult && (
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400">
                  Causa (Cols × Caja × Rev)
                </div>
                <div className="font-mono text-xs font-bold text-slate-100 mt-1">
                  {projection.columnsCount} × {pnfResult.boxSize} × {pnfResult.reversal} ={' '}
                  {projection.move.toFixed(decimals)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400">LPS / Extremo</div>
                <div className="font-mono text-xs font-bold text-slate-100 mt-1">
                  {levels.lps.toFixed(decimals)} · {levels.extreme.toFixed(decimals)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400">
                  Objetivo Clásico (desde LPS)
                </div>
                <div className="font-mono text-sm font-bold text-emerald-400 mt-1">
                  {projection.classicTarget.toFixed(decimals)}
                </div>
              </div>
              <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800">
                <div className="text-[10px] uppercase text-slate-400">
                  Objetivo Moderado (Extremo)
                </div>
                <div className="font-mono text-sm font-bold text-fuchsia-400 mt-1">
                  {projection.moderateTarget.toFixed(decimals)}
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="px-5 py-3 border-t border-slate-800 flex items-center justify-end gap-2 bg-[#0B101B]">
          <button
            type="button"
            disabled={!projection}
            onClick={() => {
              if (!projection) return;
              onProjectTargets([
                { label: 'Clásico (LPS)', price: projection.classicTarget },
                { label: 'Moderado (Extremo)', price: projection.moderateTarget },
              ]);
              onClose();
            }}
            className="px-4 py-2 text-xs font-semibold rounded-md bg-blue-600 hover:bg-blue-500 disabled:opacity-50 text-white cursor-pointer"
          >
            📍 Proyectar Objetivos al Gráfico Principal
          </button>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-2 text-xs font-medium rounded-md border border-slate-700 text-slate-300 hover:text-white cursor-pointer"
          >
            Cerrar
          </button>
        </div>
      </div>
    </div>
  );
};
