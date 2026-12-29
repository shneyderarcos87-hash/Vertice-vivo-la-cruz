import React, { useState } from 'react';
import { Check, Copy, Download, Share2, X } from 'lucide-react';

interface ShareQrModalProps {
  open: boolean;
  onClose: () => void;
  locationLabel?: string;
  shareUrl?: string;
}

const QR_IMAGE_SRC = '/assets/aistudio/Codigo_Qr_cace78be.png';

export const ShareQrModal: React.FC<ShareQrModalProps> = ({
  open,
  onClose,
  locationLabel = 'La Cruz, Nariño',
  shareUrl,
}) => {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const targetUrl =
    shareUrl || (typeof window !== 'undefined' ? window.location.origin : 'https://verticevivo.app');

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(targetUrl);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback ignored if clipboard unavailable
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && navigator.share) {
      try {
        await navigator.share({
          title: `Vértice Vivo · ${locationLabel}`,
          text: `Conecta, compra, vende y descubre en Vértice Vivo (${locationLabel}). ¡Escanea o entra aquí!`,
          url: targetUrl,
        });
        return;
      } catch {
        // user cancelled share
      }
    }
    await handleCopy();
  };

  return (
    <div
      className="fixed inset-0 z-[130] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Compartir Vértice Vivo con código QR"
    >
      <div
        className="w-full max-w-sm rounded-[2rem] overflow-hidden border border-emerald-400/35 bg-gradient-to-b from-[#0b2318] via-[#0e1f18] to-[#081510] shadow-[0_24px_60px_rgba(0,0,0,0.65)] text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Tricolor accent bar matching the QR card aesthetic */}
        <div className="px-5 pt-4 pb-3 bg-[#0d2219] border-b border-white/10 relative">
          <div className="h-1.5 w-full rounded-full bg-amber-400 mb-1.5" />
          <div className="flex gap-1.5 w-1/2 mb-3">
            <span className="h-1.5 flex-1 rounded-full bg-emerald-500" />
            <span className="h-1.5 flex-1 rounded-full bg-rose-500" />
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar código QR"
            className="absolute top-3.5 right-3.5 w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer transition-colors"
          >
            <X className="w-4 h-4 text-white" />
          </button>
          <p className="text-center font-display text-xl font-black tracking-wide text-white leading-tight">
            VÉRTICE VIVO
          </p>
          <p className="text-center text-[11px] font-bold uppercase tracking-[0.18em] text-amber-300 mt-0.5">
            {locationLabel}
          </p>
        </div>

        {/* Integrated QR card body */}
        <div className="p-5 flex flex-col items-center gap-3.5">
          <p className="text-xs font-black uppercase tracking-[0.16em] text-emerald-200">
            Escanea y entra
          </p>
          <div className="w-full max-w-[260px] rounded-[1.5rem] overflow-hidden bg-white p-2 shadow-[0_12px_30px_rgba(0,0,0,0.45)] ring-4 ring-emerald-500/25">
            <img
              src={QR_IMAGE_SRC}
              alt="Código QR para compartir Vértice Vivo"
              className="w-full h-auto rounded-xl object-contain block"
            />
          </div>
          <p className="text-[11px] text-emerald-100/80 text-center font-medium">
            Conecta • Compra • Vende • Descubre
          </p>

          <div className="grid grid-cols-3 gap-2 w-full pt-1">
            <button
              type="button"
              onClick={handleNativeShare}
              className="py-2.5 px-2 rounded-2xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-[11px] flex flex-col items-center justify-center gap-1 shadow-md cursor-pointer transition-colors"
            >
              <Share2 className="w-4 h-4" />
              Compartir
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="py-2.5 px-2 rounded-2xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex flex-col items-center justify-center gap-1 shadow-md cursor-pointer transition-colors"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copiado' : 'Copiar link'}
            </button>
            <a
              href={QR_IMAGE_SRC}
              download="Vertice-Vivo-QR.png"
              className="py-2.5 px-2 rounded-2xl bg-white/12 hover:bg-white/20 border border-white/20 text-white font-black text-[11px] flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              Guardar QR
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
