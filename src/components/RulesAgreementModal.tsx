import React, { useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Check,
  FileCheck2,
  Handshake,
  LogOut,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface RulesAgreementModalProps {
  userName?: string | null;
  onAccept: () => void;
  onDecline: () => void;
}

const COMMUNITY_RULES: Array<{
  num: string;
  title: string;
  body: string;
  icon: React.ReactNode;
}> = [
  {
    num: '01',
    title: 'Respeto, lenguaje adecuado y buena moral',
    body: 'Queda estrictamente prohibido ofender, insultar o agredir verbalmente a otros integrantes de la comunidad, así como emplear lenguaje soez, vulgar o contenido que atente contra la dignidad humana y la buena moral. El incumplimiento será causal de eliminación definitiva y bloqueo permanente de por vida en la plataforma.',
    icon: <Ban className="w-4 h-4 text-[#ffd62e]" />,
  },
  {
    num: '02',
    title: 'Veracidad en publicaciones, eventos, empeños y subastas',
    body: 'Se prohíbe publicar artículos, bienes, servicios, actividades, eventos, empeños o subastas falsas, ficticias, engañosas o fraudulentas. Toda conducta que induzca a error a los usuarios dará lugar al bloqueo y eliminación inmediata de la cuenta.',
    icon: <AlertTriangle className="w-4 h-4 text-[#ffd62e]" />,
  },
  {
    num: '03',
    title: 'Cumplimiento obligatorio de negocios y acuerdos',
    body: 'Todo negocio, compraventa, permuta, alquiler, empeño o encargo pactado a través de la plataforma deberá cumplirse a cabalidad y de buena fe. El incumplimiento injustificado de los compromisos adquiridos frente a otros usuarios será causal de suspensión, bloqueo o eliminación.',
    icon: <Handshake className="w-4 h-4 text-[#16b84e]" />,
  },
  {
    num: '04',
    title: 'Prohibición absoluta de fines delictivos e ilícitos',
    body: 'Queda terminantemente prohibido hacer uso de la plataforma para actividades delictivas o contrarias a la ley vigente. No se permite ofrecer, promocionar ni comercializar estupefacientes, sustancias ilícitas, armas, servicios sexuales ilegales, actos de violencia ni ningún bien o servicio ilícito.',
    icon: <ShieldAlert className="w-4 h-4 text-[#ffd62e]" />,
  },
  {
    num: '05',
    title: 'Identidad real y prohibición de perfiles falsos',
    body: 'Todo usuario debe diligenciar y cargar únicamente información verídica, documentos legales y fotografías reales de su identidad. La creación de perfiles falsos o la suplantación de identidad será evaluada por la administración y sancionada con la eliminación y bloqueo de la cuenta.',
    icon: <UserCheck className="w-4 h-4 text-[#16b84e]" />,
  },
  {
    num: '06',
    title: 'Cero tolerancia al acoso y a las amenazas',
    body: 'Cualquier conducta de acoso, hostigamiento, intimidación o amenaza dirigida a otra persona —ya sea dentro de la app o reportada a través de canales internos, grupo oficial, WhatsApp o redes sociales— dará lugar a la investigación inmediata, expulsión y bloqueo definitivo de la cuenta infractora.',
    icon: <ShieldCheck className="w-4 h-4 text-[#ffd62e]" />,
  },
];

export const RulesAgreementModal: React.FC<RulesAgreementModalProps> = ({
  userName,
  onAccept,
  onDecline,
}) => {
  const [checked, setChecked] = useState(false);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="vv-rules-title"
      className="fixed inset-0 z-[100] bg-black/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-3xl bg-white dark:bg-[#131b22] text-slate-900 dark:text-slate-100 shadow-2xl border border-amber-200 dark:border-amber-900/60 overflow-hidden vv-pop-in">
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0d3b20] via-[#135c31] to-[#d97706] text-white px-5 py-4 sm:px-6 sm:py-5 flex items-center gap-3.5 shrink-0">
          <BrandLogo size="sm" />
          <div className="min-w-0">
            <p className="inline-flex items-center gap-1.5 text-[10px] sm:text-xs font-extrabold uppercase tracking-wider text-amber-100">
              <FileCheck2 className="w-3.5 h-3.5 shrink-0" />
              <span>Aviso obligatorio · Compromiso de ingreso</span>
            </p>
            <h2
              id="vv-rules-title"
              className="font-display text-lg sm:text-2xl font-extrabold leading-tight"
            >
              Reglas de Convivencia y Uso Legal
            </h2>
            <p className="text-xs text-white/85 mt-0.5 truncate">
              {userName ? `Hola, ${userName}. ` : ''}Lee y confirma este compromiso antes de acceder a Vértice Vivo.
            </p>
          </div>
        </div>

        {/* Scrollable Contract Body */}
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5 space-y-3">
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/70 px-4 py-3 text-xs sm:text-sm text-amber-950 dark:text-amber-100 leading-relaxed">
            Al registrarse e ingresar a <strong>Vértice Vivo — La Cruz, Nariño</strong>, usted suscribe el presente compromiso de conducta comunitaria, veracidad comercial y cumplimiento legal. La infracción de cualquiera de las siguientes disposiciones autoriza el bloqueo preventivo o definitivo de su cuenta.
          </div>

          <ol className="space-y-2.5">
            {COMMUNITY_RULES.map((rule) => (
              <li
                key={rule.num}
                className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 sm:p-4 flex items-start gap-3"
              >
                <div className="flex flex-col items-center gap-1 shrink-0 pt-0.5">
                  <span className="text-[10px] font-black tabular-nums px-1.5 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-[#d97706] dark:text-[#ffd62e]">
                    {rule.num}
                  </span>
                  {rule.icon}
                </div>
                <div className="min-w-0 space-y-1">
                  <h3 className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white leading-snug">
                    {rule.title}
                  </h3>
                  <p className="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                    {rule.body}
                  </p>
                </div>
              </li>
            ))}
          </ol>

          <p className="text-[11px] text-slate-500 dark:text-slate-400 text-center pt-1">
            Este acuerdo rige para todas las funciones de la plataforma: anuncios, directorio, subastas, empeños, movilidad, mensajería, foro, empleo, eventos y demás servicios comunitarios.
          </p>
        </div>

        {/* Footer Checkbox & Actions */}
        <div className="px-4 py-4 sm:px-6 sm:py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0f161c]/95 space-y-3 shrink-0">
          <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => setChecked((v) => !v)}
            className={`w-full text-left rounded-2xl p-3 border-2 flex items-start gap-3 transition-colors cursor-pointer ${
              checked
                ? 'border-[#16b84e] bg-emerald-50/80 dark:bg-emerald-950/35'
                : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 hover:border-[#ffd62e]'
            }`}
          >
            <span
              className={`mt-0.5 w-6 h-6 rounded-lg flex items-center justify-center shrink-0 border-2 transition-colors ${
                checked
                  ? 'bg-[#16b84e] border-[#16b84e] text-white'
                  : 'border-slate-400 dark:border-slate-500 bg-white dark:bg-slate-800'
              }`}
            >
              {checked && <Check className="w-4 h-4 stroke-[3]" />}
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-800 dark:text-slate-100 leading-snug">
              He leído, comprendido y acepto en su totalidad las normas anteriores, comprometiéndome a cumplirlas y a utilizar únicamente información y documentos reales.
            </span>
          </button>

          <div className="flex flex-col-reverse sm:flex-row items-stretch sm:items-center gap-2.5">
            <button
              type="button"
              onClick={onDecline}
              className="min-h-[44px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-slate-700 dark:text-slate-200 hover:text-[#d97706] text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>No acepto / salir</span>
            </button>
            <button
              type="button"
              disabled={!checked}
              onClick={onAccept}
              className="flex-1 min-h-[48px] px-5 py-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] disabled:bg-slate-300 disabled:dark:bg-slate-700 disabled:text-slate-500 disabled:dark:text-slate-400 text-white font-display font-extrabold text-sm sm:text-base shadow-md inline-flex items-center justify-center gap-2 transition-all cursor-pointer disabled:cursor-not-allowed"
            >
              <ShieldCheck className="w-5 h-5" />
              <span>Aceptar y confirmar ingreso</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
