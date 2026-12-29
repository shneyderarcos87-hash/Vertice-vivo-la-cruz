import React from 'react';
import {
  ArrowLeftRight,
  Bike,
  Clock,
  Coins,
  Gamepad2,
  Landmark,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';

interface TokenBankModalProps {
  open: boolean;
  onClose: () => void;
}

export const TokenBankModal: React.FC<TokenBankModalProps> = ({ open, onClose }) => {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Banco de tokens (fichas)"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#ffd62e]/70 shadow-2xl overflow-hidden vv-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-br from-[#0f172a] via-[#133520] to-[#3a2c04] p-5 text-white flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#ffd62e]/20 border border-[#ffd62e]/60 text-[#ffd62e] flex items-center justify-center shrink-0">
              <Coins className="w-7 h-7" />
            </div>
            <div className="min-w-0">
              <span className="inline-flex items-center gap-1 text-[10px] font-black uppercase tracking-wider text-[#ffd62e]">
                <Clock className="w-3 h-3" />
                <span>Próximamente · Aún no activo</span>
              </span>
              <h2 className="font-display text-lg sm:text-xl font-extrabold leading-tight">
                Banco de tokens (fichas)
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar Banco de tokens"
            className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 space-y-4">
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-300/70 dark:border-amber-700/60 p-4 text-center space-y-1.5">
            <p className="inline-flex items-center gap-1.5 text-xs font-black uppercase tracking-wide text-amber-800 dark:text-[#ffd62e]">
              <Sparkles className="w-4 h-4" />
              <span>¡Muy pronto en Vértice Vivo!</span>
            </p>
            <p className="text-sm text-slate-800 dark:text-slate-100 leading-relaxed font-medium">
              Próximamente compraventa de <strong>tokens (fichas)</strong> para tus{' '}
              <strong>juegos</strong>, <strong>apuestas</strong>, <strong>cambios</strong>,{' '}
              <strong>ventas</strong>, <strong>compras</strong> y <strong>domicilios</strong>,
              recargando por <strong>Nequi</strong>, <strong>bancos</strong> y{' '}
              <strong>carteras virtuales</strong>.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            {[
              { icon: Gamepad2, label: 'Juegos y apuestas', color: 'text-violet-600 dark:text-violet-400' },
              { icon: ShoppingBag, label: 'Compras y ventas', color: 'text-[#16b84e]' },
              { icon: ArrowLeftRight, label: 'Cambios seguros', color: 'text-amber-600 dark:text-[#ffd62e]' },
              { icon: Bike, label: 'Pago de domicilios', color: 'text-red-500' },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.label}
                  className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 flex items-center gap-2.5"
                >
                  <Icon className={`w-4 h-4 shrink-0 ${item.color}`} />
                  <span className="font-bold text-slate-700 dark:text-slate-200">{item.label}</span>
                </div>
              );
            })}
          </div>

          <div className="space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Medios de recarga planeados
            </p>
            <div className="flex flex-wrap gap-2 text-xs font-bold">
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-fuchsia-50 dark:bg-fuchsia-950/30 border border-fuchsia-200 dark:border-fuchsia-800 text-fuchsia-700 dark:text-fuchsia-300">
                <Smartphone className="w-3.5 h-3.5" />
                Nequi
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800 text-[#16b84e]">
                <Landmark className="w-3.5 h-3.5" />
                Bancos
              </span>
              <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/30 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300">
                <Wallet className="w-3.5 h-3.5" />
                Carteras virtuales
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-1">
            <button
              type="button"
              disabled
              className="min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-extrabold cursor-not-allowed"
            >
              Comprar tokens (próx.)
            </button>
            <button
              type="button"
              disabled
              className="min-h-[44px] rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-400 dark:text-slate-500 text-xs font-extrabold cursor-not-allowed"
            >
              Canjear fichas (próx.)
            </button>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-sm font-extrabold cursor-pointer"
          >
            Entendido, regresar
          </button>
        </div>
      </div>
    </div>
  );
};
