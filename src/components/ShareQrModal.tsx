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
      className="fixed inset-0 z-[140] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-3 gap-3"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Código QR de Vértice Vivo"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Cerrar código QR"
        className="fixed top-3.5 right-3.5 z-[145] w-10 h-10 rounded-full bg-white/15 hover:bg-white/30 border border-white/30 text-white flex items-center justify-center cursor-pointer shadow-lg"
      >
        <X className="w-5 h-5" />
      </button>

      {/* Solo QR image, big & centered for instant full-screen scanning */}
      <div
        className="rounded-3xl overflow-hidden bg-white p-2 sm:p-3 shadow-[0_0_50px_rgba(22,184,78,0.35)] flex items-center justify-center max-w-[94vw] max-h-[78dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        <img
          src={QR_IMAGE_SRC}
          alt="Código QR para compartir Vértice Vivo"
          className="max-w-[88vw] max-h-[74dvh] w-auto h-auto object-contain rounded-2xl block"
        />
      </div>

      {/* Tiny unobtrusive action pills */}
      <div
        className="flex items-center justify-center gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          type="button"
          onClick={handleNativeShare}
          className="min-h-[36px] px-3.5 rounded-full bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
        >
          <Share2 className="w-3.5 h-3.5" />
          <span>Compartir</span>
        </button>
        <button
          type="button"
          onClick={handleCopy}
          className="min-h-[36px] px-3.5 rounded-full bg-amber-400 hover:bg-amber-300 text-slate-950 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
        >
          {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
          <span>{copied ? 'Copiado' : 'Copiar link'}</span>
        </button>
        <a
          href={QR_IMAGE_SRC}
          download="Vertice-Vivo-QR.png"
          className="min-h-[36px] px-3.5 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Guardar</span>
        </a>
      </div>
    </div>
  );
};
