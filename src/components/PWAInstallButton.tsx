import React, { useState } from 'react';
import { Download, PlusSquare, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  variant?: 'compact' | 'hero';
  className?: string;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  variant = 'compact',
  className = '',
}) => {
  const { isInstallable, isInstalled, isIOS, installApp } = usePWAInstall();
  const [showInstructions, setShowInstructions] = useState(false);

  // Already running as an installed app — hide completely
  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      await installApp();
      return;
    }
    setShowInstructions(true);
  };

  const buttonClasses =
    variant === 'hero'
      ? `min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-display font-extrabold text-sm inline-flex items-center justify-center gap-2 shadow-lg transition-colors cursor-pointer whitespace-nowrap ${className}`
      : `min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap ${className}`;

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        aria-label="Instalar aplicación Vértice Vivo"
        className={buttonClasses}
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>instalar app</span>
      </button>

      {showInstructions && (
        <div
          className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cómo instalar Vértice Vivo"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161f27] border border-amber-300 dark:border-amber-700/60 p-6 shadow-2xl space-y-4 vv-pop-in text-slate-900 dark:text-slate-100">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-[#ffd62e] text-slate-950 flex items-center justify-center shrink-0">
                  <Download className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display font-extrabold text-base leading-tight">
                    Instalar Vértice Vivo
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Úsala como app en tu celular o PC
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowInstructions(false)}
                aria-label="Cerrar instrucciones de instalación"
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {isIOS ? (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    En <strong>Safari</strong>, toca el botón <strong>Compartir</strong>{' '}
                    <Share className="w-3.5 h-3.5 inline -mt-0.5 text-[#16b84e]" /> en la barra inferior.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Selecciona <strong>&laquo;Agregar a pantalla de inicio&raquo;</strong>{' '}
                    <PlusSquare className="w-3.5 h-3.5 inline -mt-0.5 text-[#16b84e]" />.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>
                    Toca <strong>&laquo;Agregar&raquo;</strong> y ya tendrás el ícono de Vértice Vivo en tu inicio.
                  </span>
                </li>
              </ol>
            ) : (
              <ol className="space-y-2.5 text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    1
                  </span>
                  <span>
                    Abre el menú de tu navegador (los <strong>3 puntos ⋮</strong> en Chrome o Edge).
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    2
                  </span>
                  <span>
                    Elige <strong>&laquo;Instalar aplicación&raquo;</strong> o{' '}
                    <strong>&laquo;Agregar a pantalla principal&raquo;</strong>.
                  </span>
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] font-black text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    3
                  </span>
                  <span>Confirma y ábrela en pantalla completa cuando quieras.</span>
                </li>
                <li className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/50 p-2.5 text-[11px] text-amber-900 dark:text-amber-200 leading-snug">
                  <strong>¿Te sale error instalando un archivo .apk?</strong> Desinstala cualquier versión anterior, permite{' '}
                  <strong>«Instalar apps desconocidas»</strong> y en Play Protect toca{' '}
                  <strong>«Más detalles → Instalar de todos modos»</strong>.
                </li>
              </ol>
            )}

            <button
              type="button"
              onClick={() => setShowInstructions(false)}
              className="w-full min-h-[42px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer"
            >
              entendido
            </button>
          </div>
        </div>
      )}
    </>
  );
};
