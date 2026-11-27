import React, { useEffect, useState } from 'react';
import { Cloud, Trash2, X } from 'lucide-react';
import {
  shouldPromptPinForProfile,
  verifyProfileAccessPin,
  type PortfolioProfile,
} from '../engine';

interface DeleteProfileModalProps {
  profile: PortfolioProfile | null;
  masterPin: string;
  onConfirmDelete: (profile: PortfolioProfile, options: { trashDriveFolder: boolean }) => void;
  onClose: () => void;
}

export const DeleteProfileModal: React.FC<DeleteProfileModalProps> = ({
  profile,
  masterPin,
  onConfirmDelete,
  onClose,
}) => {
  const [pinInput, setPinInput] = useState('');
  const [trashDriveFolder, setTrashDriveFolder] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setPinInput('');
    setTrashDriveFolder(false);
    setError(null);
  }, [profile?.id]);

  if (!profile) return null;

  const requiresPin = shouldPromptPinForProfile(profile.pinCode);
  const isDriveProfile = profile.storage?.type === 'drive';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requiresPin) {
      const auth = verifyProfileAccessPin(pinInput, profile.pinCode, masterPin);
      if (!auth) {
        setError(
          'Contraseña incorrecta. Introduce el PIN de 4 dígitos del perfil o el Código Maestro para borrarlo.'
        );
        return;
      }
    }
    onConfirmDelete(profile, { trashDriveFolder: isDriveProfile && trashDriveFolder });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Confirmar borrado de perfil"
      data-testid="delete-profile-modal"
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
    >
      <div className="bg-[#111827] border border-rose-500/40 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <Trash2 className="w-4 h-4 text-rose-400" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-slate-100">
              Borrar perfil: {profile.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar confirmación de borrado"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3 rounded-lg bg-rose-500/10 border border-rose-500/25 text-xs text-rose-200 space-y-1">
          <p>
            Esta acción eliminará el perfil <strong>{profile.name}</strong> y sus{' '}
            {profile.positions.length} posiciones registradas.
          </p>
          <p className="text-[11px] text-rose-300/90">
            {requiresPin
              ? 'Introduce la contraseña de 4 dígitos del perfil o el Código Maestro para confirmar.'
              : 'Este perfil tiene el PIN abierto 0000; pulsa Confirmar Borrado para eliminarlo sin contraseña.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {isDriveProfile && (
            <div className="bg-[#0B101B] border border-slate-800 rounded-lg p-3 space-y-2 text-xs">
              <div className="flex items-center gap-1.5 font-semibold text-slate-200">
                <Cloud className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                <span>¿Qué hacemos con la carpeta en Google Drive?</span>
              </div>
              <p className="text-[11px] font-mono text-slate-400 truncate">
                {profile.storage?.folderPath || profile.storage?.folderName}
              </p>

              <label className="flex items-start gap-2.5 p-2 rounded-md border border-slate-800 hover:border-slate-700 cursor-pointer">
                <input
                  type="radio"
                  name="drive-delete-mode"
                  checked={!trashDriveFolder}
                  onChange={() => setTrashDriveFolder(false)}
                  data-testid="keep-drive-folder-radio"
                  className="mt-0.5 accent-emerald-500 cursor-pointer"
                />
                <span>
                  <strong className="text-slate-100 block">
                    Mantener la carpeta y los archivos en Google Drive
                  </strong>
                  <span className="text-[11px] text-slate-400">
                    Solo elimina la cartera de Meridian; tus datos permanecen intactos en Drive.
                  </span>
                </span>
              </label>

              <label className="flex items-start gap-2.5 p-2 rounded-md border border-rose-500/25 hover:border-rose-500/45 cursor-pointer">
                <input
                  type="radio"
                  name="drive-delete-mode"
                  checked={trashDriveFolder}
                  onChange={() => setTrashDriveFolder(true)}
                  data-testid="trash-drive-folder-radio"
                  className="mt-0.5 accent-rose-500 cursor-pointer"
                />
                <span>
                  <strong className="text-rose-200 block">
                    Mover la carpeta de Drive a la Papelera
                  </strong>
                  <span className="text-[11px] text-slate-400">
                    Envía la carpeta de esta cartera a la Papelera de Google Drive (recuperable durante 30 días).
                  </span>
                </span>
              </label>
            </div>
          )}

          {requiresPin && (
            <div>
              <label
                htmlFor="delete-profile-pin"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Contraseña del perfil o Código Maestro (4 dígitos)
              </label>
              <input
                id="delete-profile-pin"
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
                className="w-full px-3.5 py-2 text-center font-mono text-base tracking-[0.45em] bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-rose-500"
              />
            </div>
          )}

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {error}
            </p>
          )}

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
              data-testid="confirm-delete-profile-btn"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-md cursor-pointer"
            >
              Confirmar Borrado
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
