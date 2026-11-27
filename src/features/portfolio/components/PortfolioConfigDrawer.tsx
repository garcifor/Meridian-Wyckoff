import React, { useEffect, useState } from 'react';
import { Edit3, KeyRound, Trash2, X } from 'lucide-react';
import {
  isValidFourDigitPin,
  NO_LOCK_PROFILE_PIN,
  shouldPromptPinForProfile,
  verifyProfileAccessPin,
  type PortfolioProfile,
} from '../engine';

interface PortfolioConfigDrawerProps {
  profile: PortfolioProfile;
  masterPin: string;
  onSaveConfig: (updatedProfile: PortfolioProfile) => void;
  onRequestDeleteProfile: (profile: PortfolioProfile) => void;
  onClose: () => void;
}

export const PortfolioConfigDrawer: React.FC<PortfolioConfigDrawerProps> = ({
  profile,
  masterPin,
  onSaveConfig,
  onRequestDeleteProfile,
  onClose,
}) => {
  const [name, setName] = useState(profile.name);
  const [description, setDescription] = useState(profile.description);
  const [authPin, setAuthPin] = useState('');
  const [newPin, setNewPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const requiresPin = shouldPromptPinForProfile(profile.pinCode);

  useEffect(() => {
    setName(profile.name);
    setDescription(profile.description);
    setAuthPin('');
    setNewPin('');
    setError(null);
    setSuccess(null);
  }, [profile.id]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (cleanName.length < 2) {
      setError('El nombre del perfil es obligatorio.');
      return;
    }

    let nextPin = profile.pinCode;
    if (newPin.trim().length > 0) {
      if (requiresPin) {
        const auth = verifyProfileAccessPin(authPin, profile.pinCode, masterPin);
        if (!auth) {
          setError(
            'Para cambiar el PIN debes validar con el PIN actual del perfil o con el Código Maestro.'
          );
          return;
        }
      }
      if (!isValidFourDigitPin(newPin)) {
        setError('El nuevo PIN del perfil debe tener exactamente 4 dígitos.');
        return;
      }
      nextPin = newPin.trim();
    }

    const updatedProfile: PortfolioProfile = {
      ...profile,
      name: cleanName,
      description: description.trim(),
      pinCode: nextPin,
    };

    onSaveConfig(updatedProfile);
    setAuthPin('');
    setNewPin('');
    setError(null);
    setSuccess(
      nextPin !== profile.pinCode
        ? nextPin === NO_LOCK_PROFILE_PIN
          ? 'Perfil actualizado con código 0000 (acceso directo sin contraseña).'
          : 'Perfil y código PIN de 4 dígitos actualizados.'
        : 'Datos del perfil actualizados.'
    );
  };

  return (
    <section
      aria-label="Configuración del perfil"
      data-testid="profile-config-panel"
      className="bg-[#111827] border border-blue-500/40 rounded-lg p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 pb-3">
        <div className="flex items-center gap-2">
          <Edit3 className="w-4 h-4 text-blue-400" aria-hidden="true" />
          <h3 className="text-sm font-display font-bold text-slate-100">
            Configuración del Perfil: {profile.name}
          </h3>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Cerrar configuración del perfil"
          className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="space-y-3">
          <div>
            <label
              htmlFor="edit-profile-name"
              className="block text-[11px] font-medium text-slate-300 mb-1"
            >
              Nombre del perfil
            </label>
            <input
              id="edit-profile-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
          <div>
            <label
              htmlFor="edit-profile-desc"
              className="block text-[11px] font-medium text-slate-300 mb-1"
            >
              Descripción del perfil
            </label>
            <textarea
              id="edit-profile-desc"
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>
        </div>

        <div className="space-y-3 bg-[#0B101B]/70 border border-slate-800 rounded-lg p-3.5">
          <p className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
            <KeyRound className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
            <span>Código de acceso individual (4 dígitos)</span>
          </p>
          <p className="text-[11px] text-slate-400">
            {requiresPin ? (
              <>
                Para modificar el PIN del perfil, introduce el PIN actual del perfil o el Código Maestro. Si pones{' '}
                <span className="font-mono text-emerald-300">0000</span>, el perfil se abrirá sin pedir código.
              </>
            ) : (
              <>
                Este perfil tiene el código abierto{' '}
                <span className="font-mono text-emerald-300">0000</span>, por lo que no solicita contraseña actual para definir un nuevo PIN.
              </>
            )}
          </p>
          <div className={`grid grid-cols-1 ${requiresPin ? 'sm:grid-cols-2' : ''} gap-3`}>
            {requiresPin && (
              <div>
                <label
                  htmlFor="edit-profile-auth-pin"
                  className="block text-[11px] text-slate-400 mb-1"
                >
                  PIN actual o Código Maestro
                </label>
                <input
                  id="edit-profile-auth-pin"
                  type="password"
                  inputMode="numeric"
                  maxLength={4}
                  value={authPin}
                  onChange={(e) => setAuthPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                  placeholder="••••"
                  className="w-full px-3 py-1.5 font-mono text-sm tracking-widest bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>
            )}
            <div>
              <label
                htmlFor="edit-profile-new-pin"
                className="block text-[11px] text-slate-400 mb-1"
              >
                Nuevo PIN (4 dígitos)
              </label>
              <input
                id="edit-profile-new-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={newPin}
                onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="Opcional"
                className="w-full px-3 py-1.5 font-mono text-sm tracking-widest bg-[#111827] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>
        </div>

        {error && (
          <div className="md:col-span-2 text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
            {error}
          </div>
        )}
        {success && (
          <div className="md:col-span-2 text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-3 py-2">
            {success}
          </div>
        )}

        <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3 pt-1">
          <button
            type="button"
            onClick={() => onRequestDeleteProfile(profile)}
            data-testid="config-delete-profile-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-rose-300 hover:text-rose-200 bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 rounded-md transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {requiresPin
                ? 'Eliminar este perfil (requiere PIN o maestro)'
                : 'Eliminar este perfil'}
            </span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 hover:text-white bg-slate-800 rounded-md cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="submit"
              data-testid="save-profile-config-btn"
              className="px-3.5 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-md cursor-pointer"
            >
              Guardar cambios
            </button>
          </div>
        </div>
      </form>
    </section>
  );
};
