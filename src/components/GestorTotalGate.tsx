import React, { useEffect, useRef, useState } from 'react';
import { KeyRound, Shield, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  GESTOR_TOTAL_EMAIL,
  isExclusiveGestorEmail,
  loadStoredGestorAccessKey,
  saveGestorSessionFlag,
  StoredGestorAccessKey,
  verifyStoredAccessKey,
} from '../lib/gestorSecurity';

interface GestorTotalGateProps {
  currentUserId: string;
  userEmail: string | null;
  pendingAccessKeyAttempt: string | null;
  onConsumePendingAttempt: () => void;
  onUnlocked: () => void;
  onCancel: () => void;
}

export const GestorTotalGate: React.FC<GestorTotalGateProps> = ({
  currentUserId,
  userEmail,
  pendingAccessKeyAttempt,
  onConsumePendingAttempt,
  onUnlocked,
  onCancel,
}) => {
  const [loading, setLoading] = useState(true);
  const [storedKey, setStoredKey] = useState<StoredGestorAccessKey | null>(null);
  const [keyInput, setKeyInput] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const onUnlockedRef = useRef(onUnlocked);
  const onConsumeRef = useRef(onConsumePendingAttempt);
  onUnlockedRef.current = onUnlocked;
  onConsumeRef.current = onConsumePendingAttempt;

  const isAllowedOwner = isExclusiveGestorEmail(userEmail);

  useEffect(() => {
    let active = true;
    async function loadSecurityConfig() {
      setLoading(true);
      setErrorMsg(null);
      const found = await loadStoredGestorAccessKey();

      if (!active) return;
      setStoredKey(found);

      if (isAllowedOwner && pendingAccessKeyAttempt && pendingAccessKeyAttempt.trim().length >= 3) {
        const valid = await verifyStoredAccessKey(pendingAccessKeyAttempt, found);
        onConsumeRef.current();
        if (valid && active) {
          if (userEmail) saveGestorSessionFlag(userEmail, currentUserId);
          onUnlockedRef.current();
          return;
        }
        if (active) {
          setErrorMsg('La llave de acceso ingresada no coincide. Verifícala e intenta nuevamente.');
        }
      }

      setLoading(false);
    }

    loadSecurityConfig();
    return () => {
      active = false;
    };
  }, [currentUserId, isAllowedOwner, pendingAccessKeyAttempt, userEmail]);

  if (!isAllowedOwner) {
    return (
      <div className="max-w-md mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-amber-200 dark:border-amber-900/60 p-6 text-center space-y-4 shadow-sm">
        <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-950/50 text-amber-600 mx-auto flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
          Acceso Exclusivo Denegado
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          El panel de <b>Gestor Total</b> pertenece únicamente a una sola cuenta autorizada (
          <span className="font-mono">{GESTOR_TOTAL_EMAIL}</span>). No pueden existir dos cuentas de Gestor Total.
        </p>
        <button
          type="button"
          onClick={onCancel}
          className="min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-sm font-bold cursor-pointer"
        >
          Volver al inicio
        </button>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="max-w-md mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
        Verificando seguridad exclusiva de Gestor Total...
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (keyInput.trim().length < 3) {
      setErrorMsg('Ingresa tu llave de acceso.');
      return;
    }

    setSubmitting(true);
    try {
      const valid = await verifyStoredAccessKey(keyInput, storedKey);
      if (!valid) {
        setErrorMsg('Llave de acceso incorrecta. Verifica que esté escrita en minúsculas.');
        setSubmitting(false);
        return;
      }
      if (userEmail) saveGestorSessionFlag(userEmail, currentUserId);
      onUnlockedRef.current();
    } catch {
      setErrorMsg('No se pudo verificar la llave de acceso. Intenta nuevamente.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-7 sm:p-8 space-y-6 shadow-md">
      <div className="flex items-center gap-4">
        <div className="w-14 h-14 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[#16b84e] shrink-0">
          <Shield className="w-7 h-7" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Gestor Total · Llave de Acceso
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cuenta única autorizada: <b>{userEmail}</b>
          </p>
        </div>
      </div>

      {errorMsg && (
        <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-sm text-amber-700 dark:text-amber-300">
          {errorMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label className="block text-sm font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
            Ingresa la llave de acceso para abrir Control Total
          </label>
          <div className="relative">
            <KeyRound className="w-5 h-5 text-[#16b84e] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="password"
              required
              autoFocus
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Llave de acceso en minúsculas"
              autoComplete="current-password"
              className="w-full min-h-[52px] pl-11 pr-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-base"
            />
          </div>
        </div>

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[48px] px-5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-sm font-semibold cursor-pointer"
          >
            cancelar
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="flex-1 min-h-[48px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-base inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <ShieldCheck className="w-5 h-5" />
            <span>{submitting ? 'Verificando...' : 'abrir gestor total'}</span>
          </button>
        </div>
      </form>
    </div>
  );
};
