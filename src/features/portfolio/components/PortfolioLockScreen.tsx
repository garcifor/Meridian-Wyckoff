import React, { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { verifyProfileAccessPin, type PortfolioProfile } from '../engine';

interface PortfolioLockScreenProps {
  profile: PortfolioProfile;
  masterPin: string;
  onUnlock: (method: 'profile_pin' | 'master_pin') => void;
  onOpenDeleteProfile: (profile: PortfolioProfile) => void;
  onOpenMasterPinSettings: () => void;
}

export const PortfolioLockScreen: React.FC<PortfolioLockScreenProps> = ({
  profile,
  masterPin,
  onUnlock,
  onOpenDeleteProfile,
  onOpenMasterPinSettings,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPinInput('');
    setError(null);
  }, [profile.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const method = verifyProfileAccessPin(pinInput, profile.pinCode, masterPin);
    if (!method) {
      setError(
        'Código incorrecto. Introduce el PIN de 4 dígitos del perfil o el código maestro de la pestaña.'
      );
      return;
    }
    setPinInput('');
    setError(null);
    onUnlock(method);
  };

  return (
    <section
      aria-label="Acceso restringido al perfil"
      data-testid="profile-lock-screen"
      className="bg-[#111827] border border-slate-800 rounded-xl p-6 sm:p-8 max-w-md mx-auto my-6 text-center space-y-5"
    >
      <div className="w-12 h-12 rounded-full bg-amber-500/10 border border-amber-500/30 flex items-center justify-center mx-auto">
        <Lock className="w-5 h-5 text-amber-400" aria-hidden="true" />
      </div>

      <div className="space-y-1.5">
        <h2 className="text-base font-display font-bold text-slate-100">{profile.name}</h2>
        <p className="text-xs text-slate-400">{profile.description}</p>
        <p className="text-[11px] text-slate-500 pt-1">
          Introduce el código PIN individual de 4 dígitos o el código maestro para acceder a este perfil.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-3 text-left">
        <div>
          <label
            htmlFor="unlock-profile-pin"
            className="block text-[11px] font-medium text-slate-300 mb-1"
          >
            Código de acceso (4 dígitos) o Código Maestro
          </label>
          <input
            id="unlock-profile-pin"
            type="password"
            inputMode="numeric"
            maxLength={4}
            autoFocus
            value={pinInput}
            onChange={(e) => {
              const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 4);
              setPinInput(digitsOnly);
              setError(null);
            }}
            placeholder="••••"
            className="w-full px-3.5 py-2.5 text-center font-mono text-lg tracking-[0.5em] bg-[#0B101B] border border-slate-700 rounded-lg text-slate-100 focus:outline-none focus:border-blue-500"
          />
        </div>

        {error && (
          <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
            {error}
          </p>
        )}

        <button
          type="submit"
          data-testid="unlock-profile-submit"
          className="w-full py-2.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors cursor-pointer"
        >
          Desbloquear Perfil
        </button>
      </form>

      <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between text-[11px] text-slate-500">
        <button
          type="button"
          onClick={() => onOpenDeleteProfile(profile)}
          data-testid="delete-locked-profile-btn"
          className="text-rose-400 hover:text-rose-300 underline cursor-pointer"
        >
          Borrar perfil
        </button>
        <button
          type="button"
          onClick={onOpenMasterPinSettings}
          className="text-amber-400 hover:text-amber-300 underline cursor-pointer"
        >
          Ver / Cambiar Código Maestro
        </button>
      </div>
    </section>
  );
};
