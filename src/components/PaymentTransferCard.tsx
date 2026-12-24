import React, { useState } from 'react';
import { Check, Copy, ExternalLink, Landmark, MessageCircle, Smartphone } from 'lucide-react';
import { PaymentMethodsMeta } from '../types';

interface PaymentTransferCardProps {
  payment: PaymentMethodsMeta;
  itemTitle?: string;
  sellerPhone?: string | null;
}

export const PaymentTransferCard: React.FC<PaymentTransferCardProps> = ({
  payment,
  itemTitle,
  sellerPhone,
}) => {
  const [copiedField, setCopiedField] = useState<'nequi' | 'bank' | 'breb' | null>(null);

  const hasNequi = Boolean(payment.nequiNumber?.trim());
  const hasBank = Boolean(payment.bankName?.trim() && payment.bankAccountNumber?.trim());
  const hasBreB = Boolean(payment.breBKey?.trim());

  if (!hasNequi && !hasBank && !hasBreB) return null;

  const copyText = async (val: string, field: 'nequi' | 'bank' | 'breb') => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedField(field);
      setTimeout(() => setCopiedField(null), 2200);
    } catch {
      // ignore clipboard restrictions
    }
  };

  const whatsappReceiptUrl = sellerPhone
    ? `https://wa.me/57${sellerPhone.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
        `Hola, te envío el comprobante de transferencia por "${itemTitle || 'mi compra en Vértice Vivo'}".`
      )}`
    : null;

  return (
    <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
          Medios de transferencia directa
        </h3>
        <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          Copia los datos y paga desde tu celular
        </span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        {hasNequi && (
          <div className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#200020] text-white flex items-center justify-center shrink-0">
                  <Smartphone className="w-4 h-4 text-[#da0081]" />
                </div>
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white">Nequi</p>
                  {payment.nequiHolder && (
                    <p className="text-[11px] text-slate-500 truncate max-w-[140px]">
                      {payment.nequiHolder}
                    </p>
                  )}
                </div>
              </div>
              <p className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums">
                {payment.nequiNumber}
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => copyText(payment.nequiNumber!, 'nequi')}
                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedField === 'nequi' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16b84e]" />
                    <span>¡copiado!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>copiar nequi</span>
                  </>
                )}
              </button>

              <a
                href="https://www.nequi.com.co/"
                target="_blank"
                rel="noreferrer"
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-[#200020] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 hover:opacity-90"
              >
                <span>abrir nequi</span>
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          </div>
        )}

        {hasBank && (
          <div className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-[#16b84e] flex items-center justify-center shrink-0">
                  <Landmark className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white truncate">
                    {payment.bankName} · {payment.bankAccountType || 'Ahorros'}
                  </p>
                  {payment.bankHolder && (
                    <p className="text-[11px] text-slate-500 truncate">{payment.bankHolder}</p>
                  )}
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <p className="font-mono text-sm font-extrabold text-slate-900 dark:text-white tabular-nums truncate">
                {payment.bankAccountNumber}
              </p>
              <button
                type="button"
                onClick={() => copyText(payment.bankAccountNumber!, 'bank')}
                className="min-h-[36px] px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
              >
                {copiedField === 'bank' ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#16b84e]" />
                    <span>¡copiada!</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>copiar cuenta</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>

      {hasBreB && (
        <div className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
          <div>
            <span className="text-slate-500">Llave Bre-B / Transferencia: </span>
            <b className="font-mono text-slate-900 dark:text-white">{payment.breBKey}</b>
          </div>
          <button
            type="button"
            onClick={() => copyText(payment.breBKey!, 'breb')}
            className="min-h-[32px] px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            {copiedField === 'breb' ? (
              <>
                <Check className="w-3.5 h-3.5 text-[#16b84e]" />
                <span>copiado</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>copiar</span>
              </>
            )}
          </button>
        </div>
      )}

      {whatsappReceiptUrl && (
        <a
          href={whatsappReceiptUrl}
          target="_blank"
          rel="noreferrer"
          className="w-full min-h-[40px] px-4 py-2 rounded-xl border border-[#16b84e]/40 text-[#117a36] dark:text-[#16b84e] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-bold flex items-center justify-center gap-2 transition-colors"
        >
          <MessageCircle className="w-4 h-4" />
          <span>enviar comprobante de transferencia por whatsapp</span>
        </a>
      )}
    </div>
  );
};
