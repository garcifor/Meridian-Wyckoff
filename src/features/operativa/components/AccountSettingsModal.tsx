import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  FlaskConical,
  Plug,
  Plus,
  RotateCcw,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BrokerCapabilities,
  CreateAccountRequest,
  TradingAccount,
  TradingCurrency,
  UpdateAccountRequest,
} from '../../../../server/trading/types';

interface AccountSettingsModalProps {
  open: boolean;
  mode: 'edit' | 'create' | 'brokers';
  account: TradingAccount | null;
  brokers: BrokerCapabilities[];
  canDelete: boolean;
  onClose: () => void;
  onCreateAccount: (req: CreateAccountRequest) => Promise<void>;
  onUpdateAccount: (accountId: string, req: UpdateAccountRequest) => Promise<void>;
  onResetAccount: (accountId: string) => Promise<void>;
  onDeleteAccount: (accountId: string) => Promise<void>;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({
  open,
  mode,
  account,
  brokers,
  canDelete,
  onClose,
  onCreateAccount,
  onUpdateAccount,
  onResetAccount,
  onDeleteAccount,
}) => {
  const [tab, setTab] = useState<'edit' | 'create' | 'brokers'>(mode);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [baseCurrency, setBaseCurrency] = useState<TradingCurrency>('EUR');
  const [initialCapital, setInitialCapital] = useState('25000');
  const [leverage, setLeverage] = useState('2');
  const [commMode, setCommMode] = useState<'fixed' | 'percent'>('percent');
  const [commValue, setCommValue] = useState('0.05');
  const [minFee, setMinFee] = useState('1.00');
  const [slippagePct, setSlippagePct] = useState('0.02');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTab(mode);
    setErr(null);
    if (mode === 'edit' && account) {
      setName(account.name);
      setDescription(account.description);
      setBaseCurrency(account.baseCurrency);
      setInitialCapital(String(account.initialCapital));
      setLeverage(String(account.leverage));
      setCommMode(account.commission.mode);
      setCommValue(String(account.commission.value));
      setMinFee(String(account.commission.minFee));
      setSlippagePct(String(account.commission.slippagePct));
    } else if (mode === 'create') {
      setName('Paper Trading Estrategia');
      setDescription('Cuenta ficticia vinculada a Carteras de Inversión');
      setBaseCurrency('EUR');
      setInitialCapital('25000');
      setLeverage('2');
      setCommMode('percent');
      setCommValue('0.05');
      setMinFee('1.00');
      setSlippagePct('0.02');
    }
  }, [open, mode, account]);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const cap = Number(initialCapital);
      if (!Number.isFinite(cap) || cap <= 0) {
        throw new Error('Introduce un capital inicial válido mayor que 0.');
      }
      const payload = {
        name: name.trim() || 'Cuenta Paper',
        description: description.trim(),
        baseCurrency,
        initialCapital: cap,
        leverage: Number(leverage) || 1,
        commission: {
          mode: commMode,
          value: Math.max(0, Number(commValue) || 0),
          minFee: Math.max(0, Number(minFee) || 0),
          slippagePct: Math.max(0, Number(slippagePct) || 0),
        },
      };

      if (tab === 'create') {
        await onCreateAccount(payload);
      } else if (tab === 'edit' && account) {
        await onUpdateAccount(account.id, payload);
      }
      onClose();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'No se pudo guardar la cuenta.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-xl border border-slate-700 bg-[#0F1523] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5 bg-[#0B101B]">
          <div className="flex items-center gap-2">
            <FlaskConical className="w-4 h-4 text-fuchsia-400" />
            <h3 className="text-sm font-display font-bold text-white">
              Gestión de Cuentas Paper Trading y Conectores Broker API
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex border-b border-slate-800 bg-[#0B101B]/60 px-5 gap-2">
          <button
            type="button"
            onClick={() => setTab('edit')}
            disabled={!account}
            className={`inline-flex items-center gap-1.5 py-2.5 px-3 text-xs font-medium border-b-2 cursor-pointer ${
              tab === 'edit'
                ? 'border-fuchsia-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Settings className="w-3.5 h-3.5" />
            Ajustar Cuenta Actual
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('create');
              setName('Nueva Cuenta Paper');
              setInitialCapital('25000');
            }}
            className={`inline-flex items-center gap-1.5 py-2.5 px-3 text-xs font-medium border-b-2 cursor-pointer ${
              tab === 'create'
                ? 'border-fuchsia-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plus className="w-3.5 h-3.5" />
            Nueva Cuenta Paper
          </button>
          <button
            type="button"
            onClick={() => setTab('brokers')}
            className={`inline-flex items-center gap-1.5 py-2.5 px-3 text-xs font-medium border-b-2 cursor-pointer ${
              tab === 'brokers'
                ? 'border-emerald-500 text-white'
                : 'border-transparent text-slate-400 hover:text-slate-200'
            }`}
          >
            <Plug className="w-3.5 h-3.5" />
            Brokers API (Futuro Real)
          </button>
        </div>

        {tab === 'brokers' ? (
          <div className="p-5 space-y-3 max-h-[70vh] overflow-y-auto">
            <p className="text-xs text-slate-300 leading-relaxed">
              Toda la operativa de Meridian Wyckoff funciona sobre la interfaz estándar{' '}
              <code className="text-sky-300">ExecutionBrokerAdapter</code>. Actualmente está activo el
              motor local de <strong>Paper Trading</strong>; los conectores de brokers reales con API
              oficial se conectarán aquí sin cambiar ni el gráfico ni las carteras:
            </p>
            <div className="space-y-2.5">
              {brokers.map((b) => (
                <div
                  key={b.provider}
                  className={`rounded-lg border p-3.5 ${
                    b.connected
                      ? 'border-emerald-500/40 bg-emerald-950/20'
                      : 'border-slate-800 bg-[#0B101B]'
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-semibold text-white">{b.displayName}</span>
                      <span
                        className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded border ${
                          b.connected
                            ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300'
                            : 'bg-slate-800 border-slate-700 text-slate-400'
                        }`}
                      >
                        {b.connected ? 'CONECTADO' : 'PREPARADO (PRÓXIMAMENTE)'}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1 text-[10px] font-mono text-slate-400">
                      {b.supportsShortSelling && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80">Cortos</span>
                      )}
                      {b.supportsBracket && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80">Bracket</span>
                      )}
                      {b.supportsOco && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80">OCO</span>
                      )}
                      {b.supportsOto && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80">OTO</span>
                      )}
                      {b.supportsTrailingStop && (
                        <span className="px-1.5 py-0.5 rounded bg-slate-800/80">Trailing</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-1.5 text-xs text-slate-400">{b.notes}</p>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)} className="p-5 space-y-4">
            {err && (
              <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
                {err}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Nombre de la cuenta / cartera
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-2 text-xs text-white focus:border-fuchsia-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Divisa base
                </label>
                <select
                  value={baseCurrency}
                  onChange={(e) => setBaseCurrency(e.target.value as TradingCurrency)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-2 text-xs font-mono text-white focus:border-fuchsia-500 focus:outline-none"
                >
                  <option value="EUR">EUR (€)</option>
                  <option value="USD">USD ($)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-[11px] font-mono text-slate-400 mb-1">
                Descripción
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="w-full rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-2 text-xs text-slate-200 focus:border-fuchsia-500 focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Capital Inicial Ficticio ({baseCurrency})
                </label>
                <input
                  type="number"
                  step="100"
                  min="100"
                  value={initialCapital}
                  onChange={(e) => setInitialCapital(e.target.value)}
                  required
                  className="w-full rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-2 text-xs font-mono text-white focus:border-fuchsia-500 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-mono text-slate-400 mb-1">
                  Apalancamiento / Margen
                </label>
                <select
                  value={leverage}
                  onChange={(e) => setLeverage(e.target.value)}
                  className="w-full rounded-lg border border-slate-700 bg-[#0B101B] px-3 py-2 text-xs font-mono text-white focus:border-fuchsia-500 focus:outline-none"
                >
                  <option value="1">1x (Sin apalancamiento / Contado)</option>
                  <option value="2">2x (Margen estándar acciones)</option>
                  <option value="4">4x (Intradía / CFD moderado)</option>
                  <option value="5">5x (Margen activo)</option>
                  <option value="10">10x (Futuros / Alta beta)</option>
                </select>
              </div>
            </div>

            <div className="rounded-xl border border-slate-800 bg-[#0B101B] p-3.5 space-y-3">
              <div className="text-[11px] font-mono font-semibold uppercase tracking-wider text-sky-400">
                Configuración de Comisiones y Slippage Simulado
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    Tipo comisión
                  </label>
                  <select
                    value={commMode}
                    onChange={(e) => setCommMode(e.target.value as 'fixed' | 'percent')}
                    className="w-full rounded border border-slate-700 bg-[#0F1523] px-2 py-1.5 text-xs font-mono text-white"
                  >
                    <option value="percent">Porcentaje (%)</option>
                    <option value="fixed">Fija ({baseCurrency})</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    {commMode === 'percent' ? 'Comisión (%)' : `Fija (${baseCurrency})`}
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={commValue}
                    onChange={(e) => setCommValue(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-[#0F1523] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    Mínimo ({baseCurrency})
                  </label>
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    value={minFee}
                    onChange={(e) => setMinFee(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-[#0F1523] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-mono text-slate-400 mb-1">
                    Slippage (%)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={slippagePct}
                    onChange={(e) => setSlippagePct(e.target.value)}
                    className="w-full rounded border border-slate-700 bg-[#0F1523] px-2 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              {tab === 'edit' && account ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        await onResetAccount(account.id);
                        onClose();
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-1.5 text-xs font-mono text-amber-200 hover:bg-amber-500/20 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    Resetear cuenta
                  </button>
                  {canDelete && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          await onDeleteAccount(account.id);
                          onClose();
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-xs font-mono text-rose-200 hover:bg-rose-500/20 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Eliminar
                    </button>
                  )}
                </div>
              ) : (
                <span className="text-[11px] font-mono text-slate-500">
                  Se vinculará automáticamente en Carteras de Inversión como PAPER TRADING.
                </span>
              )}

              <button
                type="submit"
                disabled={busy}
                className="inline-flex items-center gap-1.5 rounded-lg bg-fuchsia-600 hover:bg-fuchsia-500 px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {tab === 'create' ? 'Crear Cuenta Paper' : 'Guardar Cambios'}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
};
