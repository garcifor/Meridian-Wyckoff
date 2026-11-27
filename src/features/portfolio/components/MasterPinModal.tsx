import React, { useEffect, useState } from 'react';
import { KeyRound, X } from 'lucide-react';
import {
  DEFAULT_MASTER_PIN,
  isValidFourDigitPin,
  shouldPromptMasterPin,
} from '../engine';

interface MasterPinModalProps {
  isOpen: boolean;
  masterPin: string;
  onUpdateMasterPin: (newPin: string) => void;
  onClose: () => void;
}

export const MasterPinModal: React.FC<MasterPinModalProps> = ({
  isOpen,
  masterPin,
  onUpdateMasterPin,
  onClose,
}) => {
  const [currentInput, setCurrentInput] = useState('');
  const [nextInput, setNextInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setCurrentInput('');
      setNextInput('');
      setError(null);
      setFeedback(null);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const requiresCurrent = shouldPromptMasterPin(masterPin);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (requiresCurrent && currentInput.trim() !== masterPin.trim()) {
      setError('El código maestro actual no coincide.');
      setFeedback(null);
      return;
    }
    if (!isValidFourDigitPin(nextInput)) {
      setError('El nuevo código maestro debe tener exactamente 4 dígitos numéricos.');
      setFeedback(null);
      return;
    }
    onUpdateMasterPin(nextInput.trim());
    setCurrentInput('');
    setNextInput('');
    setError(null);
    setFeedback('Código maestro actualizado correctamente.');
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Configuración de la pestaña Carteras de Inversión"
      className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4"
    >
      <div className="bg-[#111827] border border-slate-700 rounded-xl w-full max-w-md p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-amber-400" aria-hidden="true" />
            <h2 className="text-sm font-display font-bold text-slate-100">
              Configuración de Pestaña · Código Maestro
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar configuración maestra"
            className="p-1 text-slate-400 hover:text-slate-100 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-3 rounded-lg bg-[#0B101B] border border-slate-800 text-xs space-y-1">
          <p className="text-slate-300">
            El <strong className="text-slate-100">Código Maestro</strong> protege la entrada a la pestaña de carteras (si es distinto de 0000) y permite desbloquear, cambiar el PIN o borrar cualquier cartera.
          </p>
          <p className="text-[11px] font-mono text-amber-300">
            {!requiresCurrent
              ? `Estado: Código maestro abierto (${DEFAULT_MASTER_PIN}) — acceso directo a la pestaña Carteras sin pedir clave (las carteras con PIN propio distinto de 0000 sí lo solicitan cada vez que entras).`
              : 'Estado: Código maestro personalizado — se solicitará cada vez que entres a la pestaña Carteras.'}
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-3">
          {requiresCurrent && (
            <div>
              <label
                htmlFor="master-current-pin"
                className="block text-[11px] font-medium text-slate-300 mb-1"
              >
                Código maestro actual
              </label>
              <input
                id="master-current-pin"
                type="password"
                inputMode="numeric"
                maxLength={4}
                value={currentInput}
                onChange={(e) => setCurrentInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
                placeholder="••••"
                className="w-full px-3 py-2 font-mono text-sm tracking-widest bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
              />
            </div>
          )}

          <div>
            <label
              htmlFor="master-next-pin"
              className="block text-[11px] font-medium text-slate-300 mb-1"
            >
              Nuevo código maestro (4 dígitos)
            </label>
            <input
              id="master-next-pin"
              type="password"
              inputMode="numeric"
              maxLength={4}
              value={nextInput}
              onChange={(e) => setNextInput(e.target.value.replace(/\D/g, '').slice(0, 4))}
              placeholder="••••"
              className="w-full px-3 py-2 font-mono text-sm tracking-widest bg-[#0B101B] border border-slate-700 rounded-md text-slate-100 focus:outline-none focus:border-blue-500"
            />
          </div>

          {error && (
            <p className="text-xs text-rose-400 bg-rose-500/10 border border-rose-500/30 rounded-md px-3 py-2">
              {error}
            </p>
          )}
          {feedback && (
            <p className="text-xs text-emerald-300 bg-emerald-500/10 border border-emerald-500/30 rounded-md px-3 py-2">
              {feedback}
            </p>
          )}

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs font-medium text-slate-300 bg-slate-800 rounded-md cursor-pointer"
            >
              Cerrar
            </button>
            <button
              type="submit"
              data-testid="save-master-pin-btn"
              className="px-4 py-1.5 text-xs font-semibold text-white bg-amber-600 hover:bg-amber-500 rounded-md cursor-pointer"
            >
              Actualizar Código Maestro
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
