import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Crown,
  Info,
  ShieldAlert,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  AppNoticeTone,
  AppPopupPayload,
  AppToastPayload,
  subscribeAppPopups,
  subscribeAppToasts,
} from '../lib/appNotice';

function getToneStyles(tone: AppNoticeTone) {
  switch (tone) {
    case 'victory':
      return {
        toast: 'bg-gradient-to-r from-[#073a1c] to-[#16b84e] border-[#ffd62e] text-white',
        popup: 'from-[#073a1c] via-[#0f582d] to-[#0f172a] border-[#ffd62e]',
        badge: 'bg-[#ffd62e] text-[#0f172a]',
        icon: <Trophy className="w-6 h-6 text-[#ffd62e]" />,
      };
    case 'defeat':
      return {
        toast: 'bg-gradient-to-r from-rose-950 to-slate-900 border-rose-400 text-white',
        popup: 'from-rose-950 via-slate-900 to-slate-950 border-rose-400',
        badge: 'bg-rose-500 text-white',
        icon: <ShieldAlert className="w-6 h-6 text-rose-300" />,
      };
    case 'success':
      return {
        toast: 'bg-[#073a1c]/95 border-[#16b84e] text-white',
        popup: 'from-[#073a1c] via-[#0f3d23] to-[#0f172a] border-[#16b84e]',
        badge: 'bg-[#16b84e] text-white',
        icon: <CheckCircle2 className="w-5 h-5 text-emerald-300" />,
      };
    case 'warning':
      return {
        toast: 'bg-amber-950/95 border-[#ffd62e] text-amber-50',
        popup: 'from-amber-950 via-slate-900 to-slate-950 border-[#ffd62e]',
        badge: 'bg-[#ffd62e] text-slate-950',
        icon: <AlertTriangle className="w-5 h-5 text-[#ffd62e]" />,
      };
    case 'error':
      return {
        toast: 'bg-rose-950/95 border-rose-500 text-rose-50',
        popup: 'from-rose-950 via-slate-900 to-slate-950 border-rose-500',
        badge: 'bg-rose-500 text-white',
        icon: <ShieldAlert className="w-5 h-5 text-rose-300" />,
      };
    default:
      return {
        toast: 'bg-slate-900/95 border-sky-400 text-white',
        popup: 'from-slate-900 via-[#0f172a] to-slate-950 border-sky-400',
        badge: 'bg-sky-500 text-white',
        icon: <Info className="w-5 h-5 text-sky-300" />,
      };
  }
}

export const AppNoticeHost: React.FC = () => {
  const [toasts, setToasts] = useState<AppToastPayload[]>([]);
  const [popupQueue, setPopupQueue] = useState<AppPopupPayload[]>([]);

  useEffect(() => {
    const unsubToast = subscribeAppToasts((item) => {
      setToasts((prev) => [item, ...prev].slice(0, 4));
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, item.durationMs ?? 4200);
    });
    const unsubPopup = subscribeAppPopups((item) => {
      setPopupQueue((prev) => [...prev, item]);
    });
    return () => {
      unsubToast();
      unsubPopup();
    };
  }, []);

  const activePopup = popupQueue[0] || null;
  const closePopup = () => setPopupQueue((prev) => prev.slice(1));

  return (
    <>
      {/* Top-center floating toast notifications */}
      {toasts.length > 0 && (
        <div
          className="fixed top-16 left-1/2 -translate-x-1/2 z-[120] w-[min(92vw,420px)] flex flex-col gap-2 pointer-events-none"
          role="status"
          aria-live="polite"
        >
          {toasts.map((t) => {
            const st = getToneStyles(t.tone);
            return (
              <div
                key={t.id}
                className={`pointer-events-auto rounded-2xl border-2 px-4 py-3 shadow-2xl flex items-start gap-3 backdrop-blur-md transition-all ${st.toast}`}
              >
                <div className="shrink-0 mt-0.5">{st.icon}</div>
                <div className="flex-1 min-w-0">
                  <p className="font-display font-extrabold text-sm leading-tight">{t.title}</p>
                  {t.body && (
                    <p className="text-xs opacity-90 leading-snug mt-0.5 break-words">{t.body}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => setToasts((prev) => prev.filter((x) => x.id !== t.id))}
                  aria-label="Cerrar aviso"
                  className="shrink-0 opacity-75 hover:opacity-100 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      {/* Centered high-visibility alert / approval / game outcome modal */}
      {activePopup && (() => {
        const st = getToneStyles(activePopup.tone);
        return (
          <div
            className="fixed inset-0 z-[130] bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="vv-global-popup-title"
          >
            <div
              className={`w-full max-w-sm rounded-3xl bg-gradient-to-br border-2 p-6 text-white text-center shadow-[0_24px_80px_rgba(0,0,0,0.65)] space-y-4 ${st.popup}`}
            >
              <div className="w-16 h-16 mx-auto rounded-full bg-white/10 border border-white/25 flex items-center justify-center shadow-inner">
                {activePopup.tone === 'victory' ? (
                  <Crown className="w-8 h-8 text-[#ffd62e]" />
                ) : activePopup.tone === 'success' ? (
                  <Sparkles className="w-8 h-8 text-emerald-300" />
                ) : (
                  st.icon
                )}
              </div>
              {activePopup.badge && (
                <span className={`inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider ${st.badge}`}>
                  {activePopup.badge}
                </span>
              )}
              <div className="space-y-1.5">
                <h2
                  id="vv-global-popup-title"
                  className="font-display text-2xl font-black tracking-tight"
                >
                  {activePopup.title}
                </h2>
                {activePopup.body && (
                  <p className="text-sm text-slate-200 leading-relaxed">{activePopup.body}</p>
                )}
              </div>
              <button
                type="button"
                onClick={closePopup}
                className="w-full min-h-[46px] rounded-2xl bg-[#ffd62e] hover:bg-amber-300 text-slate-950 font-extrabold text-sm cursor-pointer transition-colors shadow-lg"
              >
                {activePopup.confirmLabel || 'Aceptar'}
              </button>
            </div>
          </div>
        );
      })()}
    </>
  );
};
