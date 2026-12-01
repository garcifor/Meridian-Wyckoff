import React, { useMemo } from 'react';
import {
  Brain,
  Crosshair,
  GitBranch,
  Layers,
  Send,
  ShieldAlert,
  TrendingDown,
  TrendingUp,
  X,
} from 'lucide-react';
import type {
  AccountMetrics,
  OrderClass,
  OrderSide,
  OrderType,
  TimeInForce,
  TradingAccount,
} from '../../../../server/trading/types';
import type { DraftLineKey, OperativaLiveQuote } from '../chart/OperativaCanvasChart';

export interface OrderDraftFormState {
  side: OrderSide;
  type: OrderType;
  orderClass: OrderClass;
  sizeMode: 'units' | 'amount' | 'risk_pct';
  units: string;
  amount: string;
  riskPct: string;
  limitPrice: string;
  stopPrice: string;
  trailMode: 'percent' | 'amount';
  trailValue: string;
  timeInForce: TimeInForce;
  // Bracket
  useStopLoss: boolean;
  stopLossPrice: string;
  useTakeProfit: boolean;
  takeProfitPrice: string;
  useTakeProfit2: boolean;
  takeProfit2Price: string;
  partialTp1Pct: string;
  breakevenOnTp1: boolean;
  // OCO / OTO child
  childSide: OrderSide;
  childType: OrderType;
  childPrice: string;
  childStopPrice: string;
  childQuantity: string;
  notes: string;
}

interface OrderTicketDrawerProps {
  open: boolean;
  symbol: string;
  assetName: string;
  currentPrice: number;
  liveQuote?: OperativaLiveQuote | null;
  decimals: number;
  account: TradingAccount | null;
  metrics: AccountMetrics | null;
  form: OrderDraftFormState;
  pickTarget: DraftLineKey | null;
  submitting: boolean;
  wyckoffBanner?: { badge: string; setup: string } | null;
  onClose: () => void;
  onChangeForm: (patch: Partial<OrderDraftFormState>) => void;
  onTogglePickTarget: (target: DraftLineKey | null) => void;
  onApplyWyckoffProposal: (side: 'AUTO' | OrderSide) => void;
  onSubmitOrder: () => void;
}

export function computeResolvedOrderQty(
  form: OrderDraftFormState,
  entryRefPrice: number,
  equity: number
): number {
  if (!Number.isFinite(entryRefPrice) || entryRefPrice <= 0) return 0;
  if (form.sizeMode === 'units') {
    const u = Number(form.units);
    return Number.isFinite(u) && u > 0 ? u : 0;
  }
  if (form.sizeMode === 'amount') {
    const amt = Number(form.amount);
    return Number.isFinite(amt) && amt > 0 ? Number((amt / entryRefPrice).toFixed(4)) : 0;
  }
  // risk_pct
  const pct = Number(form.riskPct);
  const sl = Number(form.stopLossPrice);
  if (!Number.isFinite(pct) || pct <= 0 || !Number.isFinite(sl) || sl <= 0) return 0;
  const dist = Math.abs(entryRefPrice - sl);
  if (dist <= 0) return 0;
  const riskMoney = (equity * pct) / 100;
  return Number((riskMoney / dist).toFixed(4));
}

export const OrderTicketDrawer: React.FC<OrderTicketDrawerProps> = ({
  open,
  symbol,
  assetName,
  currentPrice,
  liveQuote,
  decimals,
  account,
  metrics,
  form,
  pickTarget,
  submitting,
  wyckoffBanner,
  onClose,
  onChangeForm,
  onTogglePickTarget,
  onApplyWyckoffProposal,
  onSubmitOrder,
}) => {
  const entryRefPrice = useMemo(() => {
    if (form.type === 'LIMIT' || form.type === 'STOP_LIMIT') {
      const lp = Number(form.limitPrice);
      if (Number.isFinite(lp) && lp > 0) return lp;
    }
    if (form.type === 'STOP') {
      const sp = Number(form.stopPrice);
      if (Number.isFinite(sp) && sp > 0) return sp;
    }
    return currentPrice;
  }, [form.type, form.limitPrice, form.stopPrice, currentPrice]);

  const resolvedQty = useMemo(
    () => computeResolvedOrderQty(form, entryRefPrice, metrics?.equity ?? account?.initialCapital ?? 25000),
    [form, entryRefPrice, metrics?.equity, account?.initialCapital]
  );

  const notional = resolvedQty * entryRefPrice;
  const marginReq = notional / Math.max(1, account?.leverage ?? 1);
  const estCommission = useMemo(() => {
    if (!account || notional <= 0) return 0;
    const raw =
      account.commission.mode === 'fixed'
        ? account.commission.value
        : notional * (account.commission.value / 100);
    return Math.max(account.commission.minFee, raw);
  }, [account, notional]);

  const slNum = Number(form.stopLossPrice);
  const tp1Num = Number(form.takeProfitPrice);
  const riskMoney =
    form.orderClass === 'BRACKET' && form.useStopLoss && Number.isFinite(slNum) && slNum > 0
      ? Math.abs(entryRefPrice - slNum) * resolvedQty
      : null;
  const rewardMoney =
    form.orderClass === 'BRACKET' && form.useTakeProfit && Number.isFinite(tp1Num) && tp1Num > 0
      ? Math.abs(tp1Num - entryRefPrice) * resolvedQty
      : null;
  const rrRatio =
    riskMoney && riskMoney > 0 && rewardMoney && rewardMoney > 0
      ? rewardMoney / riskMoney
      : null;

  if (!open) return null;

  const curr = account?.baseCurrency || 'EUR';

  return (
    <aside className="w-full sm:w-[360px] shrink-0 border-l border-slate-800 bg-[#0E1525] flex flex-col max-h-full overflow-hidden shadow-2xl">
      {/* Cabecera */}
      <div className="flex items-center justify-between border-b border-slate-800 bg-[#0B101B] px-4 py-2.5 shrink-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span className="font-mono text-sm font-bold text-white">{symbol}</span>
            <span className="rounded bg-fuchsia-500/15 border border-fuchsia-500/35 px-1.5 py-0.5 text-[10px] font-mono font-bold text-fuchsia-300">
              PAPER
            </span>
          </div>
          <p className="truncate text-[11px] text-slate-400">
            {assetName} · Live:{' '}
            <strong className="font-mono text-white">
              {(liveQuote?.price ?? currentPrice).toFixed(decimals)}
            </strong>
          </p>
          {liveQuote && (
            <div className="mt-1 flex items-center gap-2 text-[10px] font-mono">
              <span className="text-rose-300">
                BID <strong>{liveQuote.bid.toFixed(decimals)}</strong>
              </span>
              <span className="text-slate-600">|</span>
              <span className="text-emerald-300">
                ASK <strong>{liveQuote.ask.toFixed(decimals)}</strong>
              </span>
              <span className="text-slate-500">
                ({liveQuote.bidAskSource === 'real' ? 'Libro' : 'Est.'})
              </span>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          title="Ocultar ventana de orden (ampliar gráfico)"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Cuerpo */}
      <div className="flex-1 overflow-y-auto p-3.5 space-y-3.5 text-xs">
        {/* Propuesta Wyckoff Studio (SL + TP1 + TP2 precargados y ajustables) */}
        <div className="rounded-lg border border-fuchsia-500/35 bg-fuchsia-950/20 p-2.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[10.5px] font-mono font-bold uppercase tracking-wider text-fuchsia-300">
              <Brain className="w-3.5 h-3.5" />
              Propuesta Wyckoff (SL + TP)
            </span>
            {wyckoffBanner && (
              <span className="rounded bg-fuchsia-500/20 px-1.5 py-0.5 text-[9.5px] font-mono text-fuchsia-200 truncate max-w-[130px]">
                {wyckoffBanner.badge}
              </span>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5 text-[10.5px] font-mono">
            <button
              type="button"
              onClick={() => onApplyWyckoffProposal('AUTO')}
              className="rounded border border-fuchsia-500/45 bg-fuchsia-600/20 hover:bg-fuchsia-600/35 py-1 text-fuchsia-100 font-semibold cursor-pointer"
              title="Usar la dirección, SL y TP propuestos automáticamente por Wyckoff Studio"
            >
              Auto Wyckoff
            </button>
            <button
              type="button"
              onClick={() => onApplyWyckoffProposal('BUY')}
              className="rounded border border-emerald-500/45 bg-emerald-600/15 hover:bg-emerald-600/30 py-1 text-emerald-200 font-semibold cursor-pointer"
              title="Precargar Compra (Largo) con SL y TP1/TP2 de Wyckoff Studio"
            >
              Compra SL/TP
            </button>
            <button
              type="button"
              onClick={() => onApplyWyckoffProposal('SELL')}
              className="rounded border border-rose-500/45 bg-rose-600/15 hover:bg-rose-600/30 py-1 text-rose-200 font-semibold cursor-pointer"
              title="Precargar Venta (Corto) con SL y TP1/TP2 de Wyckoff Studio"
            >
              Venta SL/TP
            </button>
          </div>
          {wyckoffBanner && (
            <p className="text-[10px] text-slate-300 leading-snug">
              {wyckoffBanner.setup} — puedes arrastrar cualquier línea o editar los precios abajo.
            </p>
          )}
        </div>

        {/* Compra (Largo) / Venta (Corto) */}
        <div className="grid grid-cols-2 gap-1.5 rounded-lg bg-[#0B101B] p-1 border border-slate-800">
          <button
            type="button"
            onClick={() => onChangeForm({ side: 'BUY' })}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md font-semibold transition cursor-pointer ${
              form.side === 'BUY'
                ? 'bg-emerald-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingUp className="w-3.5 h-3.5" />
            COMPRA (Largo)
          </button>
          <button
            type="button"
            onClick={() => onChangeForm({ side: 'SELL' })}
            className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-md font-semibold transition cursor-pointer ${
              form.side === 'SELL'
                ? 'bg-rose-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <TrendingDown className="w-3.5 h-3.5" />
            VENTA (Corto)
          </button>
        </div>

        {/* Tipo de orden + Validez */}
        <div className="grid grid-cols-3 gap-2">
          <div className="col-span-2">
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Tipo de Orden
            </label>
            <select
              value={form.type}
              onChange={(e) => onChangeForm({ type: e.target.value as OrderType })}
              className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs font-mono text-white"
            >
              <option value="MARKET">Mercado (Market)</option>
              <option value="LIMIT">Limitada (Limit)</option>
              <option value="STOP">Stop (Stop Market)</option>
              <option value="STOP_LIMIT">Stop-Limit</option>
              <option value="TRAILING_STOP">Trailing Stop</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
              Validez
            </label>
            <select
              value={form.timeInForce}
              onChange={(e) => onChangeForm({ timeInForce: e.target.value as TimeInForce })}
              className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2 py-1.5 text-xs font-mono text-white"
            >
              <option value="GTC">GTC</option>
              <option value="DAY">DAY</option>
              <option value="IOC">IOC</option>
            </select>
          </div>
        </div>

        {/* Precios de activación / límite + selector gráfico */}
        {(form.type === 'LIMIT' || form.type === 'STOP_LIMIT') && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">
                Precio Límite
              </label>
              <button
                type="button"
                onClick={() => onTogglePickTarget(pickTarget === 'entry' ? null : 'entry')}
                className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                  pickTarget === 'entry'
                    ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                    : 'border-slate-700 text-slate-400 hover:text-sky-300'
                }`}
              >
                <Crosshair className="w-3 h-3" />
                {pickTarget === 'entry' ? 'Clic en gráfico...' : 'Fijar en gráfico'}
              </button>
            </div>
            <input
              type="number"
              step="any"
              value={form.limitPrice}
              onChange={(e) => onChangeForm({ limitPrice: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
        )}

        {(form.type === 'STOP' || form.type === 'STOP_LIMIT') && (
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] font-mono uppercase text-slate-400">
                Precio Stop (Disparo)
              </label>
              {form.type === 'STOP' && (
                <button
                  type="button"
                  onClick={() => onTogglePickTarget(pickTarget === 'entry' ? null : 'entry')}
                  className={`inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                    pickTarget === 'entry'
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'border-slate-700 text-slate-400 hover:text-sky-300'
                  }`}
                >
                  <Crosshair className="w-3 h-3" />
                  {pickTarget === 'entry' ? 'Clic en gráfico...' : 'Fijar en gráfico'}
                </button>
              )}
            </div>
            <input
              type="number"
              step="any"
              value={form.stopPrice}
              onChange={(e) => onChangeForm({ stopPrice: e.target.value })}
              className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 font-mono text-xs text-white"
            />
          </div>
        )}

        {form.type === 'TRAILING_STOP' && (
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                Modo Trailing
              </label>
              <select
                value={form.trailMode}
                onChange={(e) =>
                  onChangeForm({ trailMode: e.target.value as 'percent' | 'amount' })
                }
                className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2 py-1.5 text-xs font-mono text-white"
              >
                <option value="percent">Porcentaje (%)</option>
                <option value="amount">Distancia precio</option>
              </select>
            </div>
            <div>
              <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
                {form.trailMode === 'percent' ? 'Trail (%)' : 'Distancia'}
              </label>
              <input
                type="number"
                step="0.1"
                min="0.05"
                value={form.trailValue}
                onChange={(e) => onChangeForm({ trailValue: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 font-mono text-xs text-white"
              />
            </div>
          </div>
        )}

        {/* Tamaño de posición */}
        <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-mono uppercase text-slate-400">Tamaño</span>
            <div className="inline-flex rounded border border-slate-800 bg-[#0F1523] p-0.5 text-[10px] font-mono">
              {(
                [
                  { id: 'units', label: 'Unid.' },
                  { id: 'amount', label: curr },
                  { id: 'risk_pct', label: '% Riesgo' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeForm({ sizeMode: m.id })}
                  className={`px-2 py-0.5 rounded cursor-pointer ${
                    form.sizeMode === m.id ? 'bg-blue-600 text-white' : 'text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {form.sizeMode === 'units' && (
            <input
              type="number"
              step="any"
              min="0"
              value={form.units}
              onChange={(e) => onChangeForm({ units: e.target.value })}
              className="w-full rounded border border-slate-700 bg-[#0F1523] px-2.5 py-1.5 font-mono text-xs text-white"
              placeholder="Ej. 10"
            />
          )}
          {form.sizeMode === 'amount' && (
            <input
              type="number"
              step="10"
              min="0"
              value={form.amount}
              onChange={(e) => onChangeForm({ amount: e.target.value })}
              className="w-full rounded border border-slate-700 bg-[#0F1523] px-2.5 py-1.5 font-mono text-xs text-white"
              placeholder={`Importe en ${curr}`}
            />
          )}
          {form.sizeMode === 'risk_pct' && (
            <div className="space-y-1">
              <input
                type="number"
                step="0.25"
                min="0.1"
                max="20"
                value={form.riskPct}
                onChange={(e) => onChangeForm({ riskPct: e.target.value })}
                className="w-full rounded border border-slate-700 bg-[#0F1523] px-2.5 py-1.5 font-mono text-xs text-white"
                placeholder="% de capital a arriesgar (ej. 1.0)"
              />
              <p className="text-[10px] text-slate-500">
                Requiere Stop Loss activo en modo Bracket para calcular unidades exactas.
              </p>
            </div>
          )}

          <div className="flex items-center justify-between text-[10.5px] font-mono text-slate-400">
            <span>Unidades calculadas:</span>
            <strong className="text-slate-100">{resolvedQty.toFixed(4)}</strong>
          </div>
        </div>

        {/* Selector de Condicionalidad: Simple / Bracket / OCO / OTO */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase text-sky-400 font-semibold">
            <GitBranch className="w-3.5 h-3.5" />
            Condicionalidad / Encadenamiento
          </div>
          <div className="grid grid-cols-4 gap-1 rounded-lg bg-[#0B101B] p-1 border border-slate-800 text-[10.5px] font-mono">
            {(
              [
                { id: 'SIMPLE', label: 'Simple' },
                { id: 'BRACKET', label: 'Bracket' },
                { id: 'OCO', label: 'OCO' },
                { id: 'OTO', label: 'OTO' },
              ] as const
            ).map((cls) => (
              <button
                key={cls.id}
                type="button"
                onClick={() => onChangeForm({ orderClass: cls.id })}
                className={`py-1.5 rounded font-semibold cursor-pointer transition ${
                  form.orderClass === cls.id
                    ? 'bg-sky-600 text-white'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                {cls.label}
              </button>
            ))}
          </div>

          {/* Configuración BRACKET (SL + TP1 + TP2 opcional + Breakeven) */}
          {form.orderClass === 'BRACKET' && (
            <div className="rounded-lg border border-slate-800 bg-[#0B101B] p-3 space-y-2.5">
              {/* Stop Loss */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-rose-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.useStopLoss}
                      onChange={(e) => onChangeForm({ useStopLoss: e.target.checked })}
                      className="accent-rose-500"
                    />
                    Stop Loss (SL)
                  </label>
                  {form.useStopLoss && (
                    <button
                      type="button"
                      onClick={() => onTogglePickTarget(pickTarget === 'sl' ? null : 'sl')}
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                        pickTarget === 'sl'
                          ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                          : 'border-slate-700 text-slate-400 hover:text-rose-300'
                      }`}
                    >
                      {pickTarget === 'sl' ? 'Clic gráfico...' : 'En gráfico'}
                    </button>
                  )}
                </div>
                {form.useStopLoss && (
                  <input
                    type="number"
                    step="any"
                    value={form.stopLossPrice}
                    onChange={(e) => onChangeForm({ stopLossPrice: e.target.value })}
                    className="w-full rounded border border-rose-500/40 bg-[#0F1523] px-2.5 py-1 font-mono text-xs text-white"
                  />
                )}
              </div>

              {/* Take Profit 1 */}
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={form.useTakeProfit}
                      onChange={(e) => onChangeForm({ useTakeProfit: e.target.checked })}
                      className="accent-emerald-500"
                    />
                    Take Profit {form.useTakeProfit2 ? '1 (Parcial)' : '(TP)'}
                  </label>
                  {form.useTakeProfit && (
                    <button
                      type="button"
                      onClick={() => onTogglePickTarget(pickTarget === 'tp1' ? null : 'tp1')}
                      className={`text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                        pickTarget === 'tp1'
                          ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                          : 'border-slate-700 text-slate-400 hover:text-emerald-300'
                      }`}
                    >
                      {pickTarget === 'tp1' ? 'Clic gráfico...' : 'En gráfico'}
                    </button>
                  )}
                </div>
                {form.useTakeProfit && (
                  <input
                    type="number"
                    step="any"
                    value={form.takeProfitPrice}
                    onChange={(e) => onChangeForm({ takeProfitPrice: e.target.value })}
                    className="w-full rounded border border-emerald-500/40 bg-[#0F1523] px-2.5 py-1 font-mono text-xs text-white"
                  />
                )}
              </div>

              {/* Take Profit 2 opcional + Breakeven */}
              {form.useTakeProfit && (
                <div className="space-y-1.5 pt-1 border-t border-slate-800/80">
                  <div className="flex items-center justify-between">
                    <label className="inline-flex items-center gap-1.5 text-[11px] text-teal-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.useTakeProfit2}
                        onChange={(e) => onChangeForm({ useTakeProfit2: e.target.checked })}
                        className="accent-teal-400"
                      />
                      Añadir TP2 (Parcial + Breakeven)
                    </label>
                    {form.useTakeProfit2 && (
                      <button
                        type="button"
                        onClick={() => onTogglePickTarget(pickTarget === 'tp2' ? null : 'tp2')}
                        className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-slate-700 text-slate-400 hover:text-teal-300 cursor-pointer"
                      >
                        En gráfico
                      </button>
                    )}
                  </div>
                  {form.useTakeProfit2 && (
                    <div className="space-y-1.5">
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          step="any"
                          value={form.takeProfit2Price}
                          onChange={(e) => onChangeForm({ takeProfit2Price: e.target.value })}
                          placeholder="Precio TP2"
                          className="rounded border border-teal-500/40 bg-[#0F1523] px-2 py-1 font-mono text-xs text-white"
                        />
                        <input
                          type="number"
                          min="10"
                          max="90"
                          value={form.partialTp1Pct}
                          onChange={(e) => onChangeForm({ partialTp1Pct: e.target.value })}
                          placeholder="% en TP1 (50)"
                          className="rounded border border-slate-700 bg-[#0F1523] px-2 py-1 font-mono text-xs text-white"
                          title="Porcentaje a cerrar en TP1"
                        />
                      </div>
                      <label className="inline-flex items-center gap-1.5 text-[10.5px] text-slate-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={form.breakevenOnTp1}
                          onChange={(e) => onChangeForm({ breakevenOnTp1: e.target.checked })}
                          className="accent-sky-400"
                        />
                        Mover SL a Breakeven automáticamente al tocar TP1
                      </label>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {/* Configuración OCO o OTO */}
          {(form.orderClass === 'OCO' || form.orderClass === 'OTO') && (
            <div className="rounded-lg border border-purple-500/35 bg-purple-950/15 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-purple-200 flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5" />
                  {form.orderClass === 'OCO'
                    ? 'Orden Pareja OCO (cancela la otra)'
                    : 'Orden Hija OTO (se activa tras la 1ª)'}
                </span>
                <button
                  type="button"
                  onClick={() => onTogglePickTarget(pickTarget === 'child' ? null : 'child')}
                  className={`text-[10px] font-mono px-1.5 py-0.5 rounded border cursor-pointer ${
                    pickTarget === 'child'
                      ? 'bg-purple-500/25 border-purple-400 text-purple-100'
                      : 'border-slate-700 text-slate-400 hover:text-purple-200'
                  }`}
                >
                  {pickTarget === 'child' ? 'Clic gráfico...' : 'En gráfico'}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <select
                  value={form.childSide}
                  onChange={(e) => onChangeForm({ childSide: e.target.value as OrderSide })}
                  className="rounded border border-slate-700 bg-[#0B101B] px-2 py-1 text-xs font-mono text-white"
                >
                  <option value="BUY">COMPRA</option>
                  <option value="SELL">VENTA</option>
                </select>
                <select
                  value={form.childType}
                  onChange={(e) => onChangeForm({ childType: e.target.value as OrderType })}
                  className="rounded border border-slate-700 bg-[#0B101B] px-2 py-1 text-xs font-mono text-white"
                >
                  <option value="LIMIT">Limitada</option>
                  <option value="STOP">Stop</option>
                  <option value="TRAILING_STOP">Trailing Stop</option>
                </select>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-0.5">
                    {form.childType === 'TRAILING_STOP' ? 'Trail (%)' : 'Precio 2ª orden'}
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={form.childPrice}
                    onChange={(e) => onChangeForm({ childPrice: e.target.value })}
                    className="w-full rounded border border-purple-500/40 bg-[#0B101B] px-2 py-1 font-mono text-xs text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-0.5">
                    Unidades (vacío=igual)
                  </label>
                  <input
                    type="number"
                    step="any"
                    value={form.childQuantity}
                    onChange={(e) => onChangeForm({ childQuantity: e.target.value })}
                    placeholder={String(resolvedQty || '')}
                    className="w-full rounded border border-slate-700 bg-[#0B101B] px-2 py-1 font-mono text-xs text-white"
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Nota */}
        <div>
          <label className="block text-[10px] font-mono uppercase text-slate-400 mb-1">
            Nota / Setup (opcional)
          </label>
          <input
            type="text"
            value={form.notes}
            onChange={(e) => onChangeForm({ notes: e.target.value })}
            placeholder="Ej. BUEC sobre Creek + RSI > 50"
            className="w-full rounded-md border border-slate-700 bg-[#0B101B] px-2.5 py-1.5 text-xs text-slate-200"
          />
        </div>

        {/* Resumen pre-ejecución */}
        <div className="rounded-lg border border-slate-800 bg-[#090E1A] p-3 space-y-1.5 font-mono text-[11px]">
          <div className="flex justify-between text-slate-400">
            <span>Valor nocional:</span>
            <span className="text-slate-100">
              {notional.toFixed(2)} {curr}
            </span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Margen req. ({account?.leverage ?? 1}x):</span>
            <span className="text-slate-100">
              {marginReq.toFixed(2)} {curr}
            </span>
          </div>
          <div className="flex justify-between text-slate-400">
            <span>Comisión estimada:</span>
            <span className="text-amber-300">
              {estCommission.toFixed(2)} {curr}
            </span>
          </div>
          {riskMoney !== null && (
            <div className="flex justify-between text-rose-300">
              <span>Riesgo máx. (SL):</span>
              <span>
                −{riskMoney.toFixed(2)} {curr}
              </span>
            </div>
          )}
          {rrRatio !== null && (
            <div className="flex justify-between text-emerald-300 font-bold">
              <span>Ratio Riesgo/Beneficio:</span>
              <span>1 : {rrRatio.toFixed(2)}</span>
            </div>
          )}
          {metrics && notional > metrics.buyingPower && (
            <div className="flex items-center gap-1.5 text-rose-400 pt-1">
              <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
              <span>Supera el poder de compra ({metrics.buyingPower.toFixed(2)} {curr})</span>
            </div>
          )}
        </div>
      </div>

      {/* Botón de envío */}
      <div className="border-t border-slate-800 bg-[#0B101B] p-3 shrink-0">
        <button
          type="button"
          disabled={submitting || resolvedQty <= 0 || !account}
          onClick={onSubmitOrder}
          className={`w-full inline-flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs font-bold text-white transition cursor-pointer disabled:opacity-45 ${
            form.side === 'BUY'
              ? 'bg-emerald-600 hover:bg-emerald-500'
              : 'bg-rose-600 hover:bg-rose-500'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          {submitting
            ? 'Enviando orden...'
            : `Lanzar ${form.side === 'BUY' ? 'COMPRA' : 'VENTA'} ${form.type} (${form.orderClass})`}
        </button>
      </div>
    </aside>
  );
};
