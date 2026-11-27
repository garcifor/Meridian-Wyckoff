import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import type { AssetProfile } from '../../../types/market';
import {
  formatAssetPrice,
  formatNumber,
  formatPercent,
  formatPrice,
} from '../../../utils/formatters';
import type { EvaluatedPortfolioPosition } from '../engine';

interface SellPositionModalProps {
  sellTarget: EvaluatedPortfolioPosition | null;
  liveAsset?: AssetProfile;
  onConfirmSell: (target: EvaluatedPortfolioPosition, executionPrice: number, sellDate: string) => void;
  onClose: () => void;
}

export const SellPositionModal: React.FC<SellPositionModalProps> = ({
  sellTarget,
  liveAsset,
  onConfirmSell,
  onClose,
}) => {
  const [sellPriceOverride, setSellPriceOverride] = useState('');
  const [sellDate, setSellDate] = useState(() => new Date().toISOString().slice(0, 10));

  useEffect(() => {
    if (sellTarget) {
      setSellPriceOverride(String(sellTarget.livePrice));
      setSellDate(new Date().toISOString().slice(0, 10));
    }
  }, [sellTarget]);

  if (!sellTarget) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedPrice = Number(sellPriceOverride.replace(',', '.'));
    const executionPrice =
      Number.isFinite(parsedPrice) && parsedPrice > 0 ? parsedPrice : sellTarget.livePrice;
    onConfirmSell(sellTarget, executionPrice, sellDate);
  };

  const p = Number(sellPriceOverride.replace(',', '.')) || sellTarget.livePrice;
  const tBuy = Date.parse(`${sellTarget.position.boughtAt.slice(0, 10)}T00:00:00Z`);
  const tSell = Date.parse(
    `${(sellDate || new Date().toISOString().slice(0, 10)).slice(0, 10)}T00:00:00Z`
  );
  const daysToSell =
    Number.isFinite(tBuy) && Number.isFinite(tSell)
      ? Math.max(0, Math.round((tSell - tBuy) / 86400000))
      : sellTarget.daysHeld;
  const estPrincipal =
    sellTarget.isBondPercentQuoted && sellTarget.nominalAmount !== null
      ? sellTarget.nominalAmount * (p / 100)
      : sellTarget.position.shares * p;
  const estAccruedCoupon =
    sellTarget.isBondPercentQuoted && sellTarget.nominalAmount !== null
      ? sellTarget.nominalAmount * (sellTarget.couponPct / 100) * (daysToSell / 365)
      : 0;
  const estCustody =
    sellTarget.nativeInvested *
    ((sellTarget.position.custodyPct ?? 0) / 100) *
    (daysToSell / 365);
  const estSale = estPrincipal + estAccruedCoupon;
  const estPnL = estSale - sellTarget.nativeInvested - estCustody;
  const estPct = sellTarget.nativeInvested > 0 ? (estPnL / sellTarget.nativeInvested) * 100 : 0;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Vender activo y mover al histórico"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="bg-[#111827] border border-amber-500/40 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <h2 className="text-sm font-display font-bold text-slate-100">
            Vender {sellTarget.position.ticker} y pasar al Histórico
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar confirmación de venta"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800 text-xs space-y-1.5">
          <div className="flex justify-between">
            <span className="text-slate-400">Valor en tiempo real vigente:</span>
            <span className="font-mono font-bold text-slate-100">
              {formatAssetPrice(
                sellTarget.livePrice,
                liveAsset ?? {
                  assetClass: sellTarget.position.assetClass,
                  ticker: sellTarget.position.ticker,
                  name: sellTarget.position.assetName,
                  currency: sellTarget.position.currency,
                }
              )}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-400">
              {sellTarget.isBondPercentQuoted ? 'Importe nominal a vender:' : 'Acciones a vender:'}
            </span>
            <span className="font-mono text-slate-200">
              {sellTarget.isBondPercentQuoted && sellTarget.nominalAmount !== null
                ? formatPrice(
                    sellTarget.nominalAmount,
                    sellTarget.position.currency,
                    sellTarget.nominalAmount % 1 === 0 ? 0 : 2
                  )
                : formatNumber(
                    sellTarget.position.shares,
                    sellTarget.position.shares % 1 === 0 ? 0 : 4
                  )}
            </span>
          </div>
          {sellTarget.isBondPercentQuoted && (
            <div className="flex justify-between">
              <span className="text-slate-400">Cupón anual del bono:</span>
              <span className="font-mono text-emerald-300">
                {formatNumber(sellTarget.couponPct, 2)}% s/ nominal
              </span>
            </div>
          )}
          <div className="flex justify-between">
            <span className="text-slate-400">Inversión realizada:</span>
            <span className="font-mono text-slate-200">
              {formatPrice(sellTarget.nativeInvested, sellTarget.position.currency, 2)}
            </span>
          </div>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="sell-price-input"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                {sellTarget.isBondPercentQuoted
                  ? `% de valoración de venta (% s/ nominal · ${sellTarget.position.currency})`
                  : `Precio de venta (${sellTarget.position.currency})`}
              </label>
              <input
                id="sell-price-input"
                type="number"
                step="any"
                min="0.0001"
                value={sellPriceOverride}
                onChange={(e) => setSellPriceOverride(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label
                htmlFor="sell-date-input"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Fecha de venta
              </label>
              <input
                id="sell-date-input"
                type="date"
                value={sellDate}
                onChange={(e) => setSellDate(e.target.value)}
                className="w-full px-3 py-2 text-xs font-mono bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="p-3 rounded-lg bg-[#0D1320] border border-slate-800 space-y-1.5 text-xs">
            {sellTarget.isBondPercentQuoted && (
              <div className="flex items-center justify-between text-[11px] font-mono text-slate-400">
                <span>Principal ({formatNumber(p, 2)}%) + Cupón ({daysToSell}d):</span>
                <span>
                  {formatPrice(estPrincipal, sellTarget.position.currency, 2)}{' '}
                  <span className="text-emerald-300">
                    +{formatPrice(estAccruedCoupon, sellTarget.position.currency, 2)}
                  </span>
                </span>
              </div>
            )}
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Resultado realizado estimado:</span>
              <span
                data-testid="estimated-sale-pnl"
                className={`font-mono font-bold tabular-nums ${
                  estPnL >= 0 ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {estPnL > 0 ? '+' : ''}
                {formatPrice(estPnL, sellTarget.position.currency, 2)} (
                {formatPercent(estPct, true)})
              </span>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 rounded-md cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              data-testid="confirm-sell-position-btn"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-md cursor-pointer"
            >
              Confirmar Venta y Mover al Histórico
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
