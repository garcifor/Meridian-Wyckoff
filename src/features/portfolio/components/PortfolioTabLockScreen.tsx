import React, { useState } from 'react';
import { KeyRound, Lock } from 'lucide-react';
import { verifyMasterPin } from '../engine';

interface PortfolioTabLockScreenProps {
  masterPin: string;
  onUnlock: () => void;
}

export const PortfolioTabLockScreen: React.FC<PortfolioTabLockScreenProps> = ({
  masterPin,
  onUnlock,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!verifyMasterPin(pinInput, masterPin)) {
      setError('Código Maestro incorrecto. Introduce el PIN de 4 dígitos para acceder a Carteras.');
      return;
    }
    setPinInput('');
    setError(null);
    onUnlock();
  };

  return (
    <div className="p-4 lg:p-6 max-w-7xl mx-auto w-full">
      <section
        aria-label="Acceso protegido a Carteras de Inversión"
        data-testid="portfolio-tab-lock-screen"
        className="bg-[#111827] border border-slate-800 rounded-xl p-6 sm:p-8 max-w-md mx-auto my-12 text-center space-y-5 shadow-xl"
      >
        <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
          <Lock className="w-5 h-5 text-amber-400" aria-hidden="true" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-base font-display font-bold text-slate-100">
            Carteras de Inversión
          </h1>
          <p className="text-xs text-slate-400">
            Esta pestaña está protegida con Código Maestro. Introduce el código de 4 dígitos para acceder.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3 text-left">
          <div>
            <label
              htmlFor="unlock-portfolio-tab-pin"
              className="flex items-center gap-1.5 text-[11px] font-medium text-slate-300 mb-1"
            >
              <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
              <span>Código Maestro (4 dígitos)</span>
            </label>
            <input
              id="unlock-portfolio-tab-pin"
              data-testid="tab-master-pin-input"
              type="password"
              inputMode="numeric"
              maxLength={4}
              autoFocus
              value={pinInput}
              onChange={(e) => {
                setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                setError(null);
              }}
              placeholder="••••"
              className="w-full px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em] bg-[#0B101B] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-amber-500"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {error}
            </p>
          )}

          <button
            type="submit"
            data-testid="unlock-portfolio-tab-submit"
            className="w-full py-2.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-lg transition-colors cursor-pointer"
          >
            Entrar en Carteras
          </button>
        </form>
      </section>
    </div>
  );
};
