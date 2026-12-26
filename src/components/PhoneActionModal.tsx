import React, { useState } from 'react';
import { Check, Copy, MessageCircle, Phone, X } from 'lucide-react';

export interface PhoneActionTarget {
  rawPhone: string;
  displayPhone: string;
  telHref: string;
  waHref: string;
}

interface PhoneActionModalProps {
  target: PhoneActionTarget | null;
  onClose: () => void;
}

export function normalizePhoneActionTarget(rawHref: string): PhoneActionTarget | null {
  try {
    const trimmed = rawHref.trim();
    let digits = '';
    let waText = '';

    if (trimmed.toLowerCase().startsWith('tel:')) {
      digits = trimmed.slice(4).replace(/[^0-9]/g, '');
    } else if (trimmed.includes('wa.me/') || trimmed.includes('api.whatsapp.com/send')) {
      const u = new URL(trimmed, window.location.origin);
      if (u.hostname.includes('wa.me')) {
        digits = u.pathname.replace(/[^0-9]/g, '');
      } else {
        digits = (u.searchParams.get('phone') || '').replace(/[^0-9]/g, '');
      }
      waText = u.searchParams.get('text') || '';
    } else {
      return null;
    }

    if (digits.length < 7) return null;
    // Normalize 10-digit Colombian mobile numbers with country code 57
    const waDigits = digits.length === 10 && digits.startsWith('3') ? `57${digits}` : digits;
    const localDigits = digits.startsWith('57') && digits.length === 12 ? digits.slice(2) : digits;
    const displayPhone =
      localDigits.length === 10
        ? `${localDigits.slice(0, 3)} ${localDigits.slice(3, 6)} ${localDigits.slice(6)}`
        : `+${waDigits}`;

    return {
      rawPhone: localDigits,
      displayPhone,
      telHref: `tel:+${waDigits}`,
      waHref: waText
        ? `https://wa.me/${waDigits}?text=${encodeURIComponent(waText)}`
        : `https://wa.me/${waDigits}`,
    };
  } catch {
    return null;
  }
}

export const PhoneActionModal: React.FC<PhoneActionModalProps> = ({ target, onClose }) => {
  const [copied, setCopied] = useState(false);

  if (!target) return null;

  const handleCopy = () => {
    try {
      navigator.clipboard?.writeText(target.rawPhone).catch(() => {});
    } catch {
      // ignore
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-[80] bg-black/65 backdrop-blur-xs flex items-end sm:items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Elegir cómo contactar"
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl vv-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-black uppercase tracking-wider text-[#16b84e]">
              Contactar número
            </p>
            <h3 className="font-display font-extrabold text-xl text-slate-900 dark:text-white tabular-nums">
              {target.displayPhone}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 gap-2.5">
          <a
            href={target.telHref}
            onClick={() => window.setTimeout(onClose, 120)}
            className="min-h-[48px] px-4 rounded-2xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm hover:opacity-95 transition-opacity"
          >
            <Phone className="w-4 h-4" />
            <span>Llamar por celular</span>
          </a>

          <a
            href={target.waHref}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => window.setTimeout(onClose, 120)}
            className="min-h-[48px] px-4 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm flex items-center justify-center gap-2.5 shadow-sm transition-colors"
          >
            <MessageCircle className="w-4 h-4" />
            <span>Abrir WhatsApp</span>
          </a>

          <button
            type="button"
            onClick={handleCopy}
            className="min-h-[40px] px-4 rounded-2xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center justify-center gap-2 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#16b84e]" /> : <Copy className="w-3.5 h-3.5" />}
            <span>{copied ? '¡Número copiado!' : 'Copiar número'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
