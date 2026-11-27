import React from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { AssetProfile, SupportResistanceLevel } from '../../../../types/market';
import { formatAssetPrice, formatNumber } from '../../../../utils/formatters';

interface SupportResistanceBarProps {
  visibleBarsCount: number;
  srLevelsPerSide: 1 | 2 | 3;
  autoSupports: SupportResistanceLevel[];
  autoResistances: SupportResistanceLevel[];
  manualLevels: SupportResistanceLevel[];
  manualSrInput: string;
  price: number;
  priceQuoteAsset: Pick<
    AssetProfile,
    'ticker' | 'name' | 'country' | 'region' | 'assetClass' | 'exchange' | 'sector'
  > & { currency: string; quoteUnit?: 'PCT' | 'CURRENCY' };
  onChangeLevelsPerSide: (count: 1 | 2 | 3) => void;
  onChangeManualInput: (value: string) => void;
  onAddManualSr: (kind: 'support' | 'resistance') => void;
  onRemoveManualSr: (id: string) => void;
  onClearManualSr: () => void;
}

export const SupportResistanceBar: React.FC<SupportResistanceBarProps> = ({
  visibleBarsCount,
  srLevelsPerSide,
  autoSupports,
  autoResistances,
  manualLevels,
  manualSrInput,
  price,
  priceQuoteAsset,
  onChangeLevelsPerSide,
  onChangeManualInput,
  onAddManualSr,
  onRemoveManualSr,
  onClearManualSr,
}) => {
  return (
    <div
      data-testid="sr-control-bar"
      className="px-4 py-1.5 border-b border-slate-800/70 bg-[#0C121E] flex flex-wrap items-center justify-between gap-2 text-[11px]"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-slate-400 font-medium">
          Niveles en periodo visualizado ({visibleBarsCount} velas):
        </span>
        <div
          role="group"
          aria-label="Número de soportes y resistencias automáticos"
          className="flex items-center bg-[#0B101B] border border-slate-800 rounded p-0.5"
        >
          {([1, 2, 3] as const).map((cnt) => (
            <button
              key={cnt}
              type="button"
              onClick={() => onChangeLevelsPerSide(cnt)}
              aria-pressed={srLevelsPerSide === cnt}
              className={`px-1.5 py-0.5 text-[10px] font-mono rounded cursor-pointer ${
                srLevelsPerSide === cnt
                  ? 'bg-slate-700 text-slate-100'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {cnt}N
            </button>
          ))}
        </div>

        {autoSupports.map((s) => (
          <span
            key={s.id}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/10 border border-emerald-500/30 text-emerald-300"
          >
            {s.label}: {formatAssetPrice(s.price, priceQuoteAsset)}
          </span>
        ))}
        {autoResistances.map((r) => (
          <span
            key={r.id}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded bg-rose-500/10 border border-rose-500/30 text-rose-300"
          >
            {r.label}: {formatAssetPrice(r.price, priceQuoteAsset)}
          </span>
        ))}

        {manualLevels.map((m) => (
          <span
            key={m.id}
            className={`inline-flex items-center gap-1 font-mono text-[10px] px-1.5 py-0.5 rounded border ${
              m.kind === 'support'
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200'
                : 'bg-rose-500/20 border-rose-400/60 text-rose-200'
            }`}
          >
            {m.label}: {formatAssetPrice(m.price, priceQuoteAsset)}
            <button
              type="button"
              onClick={() => onRemoveManualSr(m.id)}
              aria-label={`Eliminar nivel ${m.label}`}
              className="hover:text-white cursor-pointer"
            >
              ×
            </button>
          </span>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        <input
          type="text"
          inputMode="decimal"
          value={manualSrInput}
          onChange={(e) => onChangeManualInput(e.target.value)}
          placeholder={`Precio (${formatNumber(price, price < 5 ? 4 : 2)})`}
          aria-label="Precio para soporte o resistencia manual"
          className="w-32 bg-[#0B101B] border border-slate-700/80 rounded px-2 py-0.5 text-[11px] font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-blue-500"
        />
        <button
          type="button"
          onClick={() => onAddManualSr('support')}
          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-emerald-600/20 hover:bg-emerald-600/35 border border-emerald-500/40 text-emerald-300 text-[10px] font-medium cursor-pointer"
        >
          <Plus className="w-2.5 h-2.5" aria-hidden="true" />
          Soporte
        </button>
        <button
          type="button"
          onClick={() => onAddManualSr('resistance')}
          className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded bg-rose-600/20 hover:bg-rose-600/35 border border-rose-500/40 text-rose-300 text-[10px] font-medium cursor-pointer"
        >
          <Plus className="w-2.5 h-2.5" aria-hidden="true" />
          Resistencia
        </button>
        {manualLevels.length > 0 && (
          <button
            type="button"
            onClick={onClearManualSr}
            title="Borrar niveles manuales"
            aria-label="Borrar niveles manuales"
            className="p-1 text-slate-400 hover:text-rose-300 cursor-pointer"
          >
            <Trash2 className="w-3 h-3" aria-hidden="true" />
          </button>
        )}
      </div>
    </div>
  );
};
