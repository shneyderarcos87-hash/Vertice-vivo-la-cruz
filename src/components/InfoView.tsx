import React, { useState } from 'react';
import {
  CheckCircle2,
  Compass,
  Download,
  Eye,
  FileText,
  HelpCircle,
  Loader2,
  MessageCircle,
  Mountain,
  PhoneCall,
  Radio,
  Shield,
  Target,
  TrendingUp,
} from 'lucide-react';
import { BrandLogo } from './BrandLogo';

interface InfoViewProps {
  whatsappOfficial: string;
  contactEmail?: string;
  socialFacebook?: string;
  socialInstagram?: string;
  socialTiktok?: string;
  socialYoutube?: string;
  socialX?: string;
  socialThreads?: string;
  isGuest?: boolean;
  onOpenRadio?: () => void;
}

const normalizeUrl = (raw?: string): string => {
  const val = (raw || '').trim();
  if (!val) return '';
  return /^https?:\/\//i.test(val) ? val : `https://${val}`;
};

export const InfoView: React.FC<InfoViewProps> = ({
  whatsappOfficial,
  contactEmail,
  socialFacebook = 'https://www.facebook.com',
  socialInstagram = 'https://www.instagram.com',
  socialTiktok = 'https://www.tiktok.com',
  socialYoutube,
  socialX,
  socialThreads,
  isGuest = false,
  onOpenRadio,
}) => {
  const cleanPhone = whatsappOfficial.replace(/[^0-9]/g, '');
  const fbUrl = normalizeUrl(socialFacebook);
  const igUrl = normalizeUrl(socialInstagram);
  const ttUrl = normalizeUrl(socialTiktok);
  const ytUrl = normalizeUrl(socialYoutube);
  const xUrl = normalizeUrl(socialX);
  const thUrl = normalizeUrl(socialThreads);
  const [guideStatus, setGuideStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [scriptStatus, setScriptStatus] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');

  const triggerBlobDownload = async (
    path: string,
    filename: string,
    mimeType: string,
    setStatus: React.Dispatch<React.SetStateAction<'idle' | 'loading' | 'done' | 'error'>>
  ) => {
    try {
      setStatus('loading');
      const res = await fetch(path, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const buffer = await res.arrayBuffer();
      const blob = new Blob([buffer], { type: mimeType });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      link.style.display = 'none';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      setStatus('done');
      setTimeout(() => setStatus('idle'), 5000);
    } catch {
      setStatus('error');
    }
  };

  const handleDownloadGuide = () =>
    triggerBlobDownload(
      '/Guia_Completa_Vertice_Vivo.docx',
      'Guia_Completa_Vertice_Vivo.docx',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      setGuideStatus
    );

  const handleDownloadScript = () =>
    triggerBlobDownload(
      '/Libreto_Video_Vertice_Vivo.txt',
      'Libreto_Video_Vertice_Vivo.txt',
      'text/plain;charset=utf-8',
      setScriptStatus
    );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
          <HelpCircle className="w-6 h-6 text-[#16b84e]" />
          <span>Ayuda e Información · La Cruz, Nariño</span>
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Propósito, misión, visión, líneas de atención, turismo regional y soporte oficial.
        </p>
      </div>

      {/* Identity, Logo, Version, Mission, Vision & Purpose Card */}
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm">
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-slate-100 dark:border-slate-800 pb-4">
          <BrandLogo size="md" />
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                Vértice Vivo · La Cruz, Nariño
              </h2>
              <span className="text-xs font-bold text-[#16b84e]">
                Vértice Vivo 0.1.0 · Versión 1.0
              </span>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Su tierra, su fuerza, su gente · Plataforma comunitaria integral de comercio, servicios y movilidad.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60 p-4 space-y-1.5">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <TrendingUp className="w-4 h-4 text-[#16b84e]" />
              <span>Objeto de la aplicación</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              Ayudar a mover el dinero en La Cruz, Nariño; impulsar el comercio y los negocios locales para el crecimiento comunitario, facilitar encontrar todo más rápido y permitir que nuestra gente se mueva con mayor facilidad.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Target className="w-4 h-4 text-[#16b84e]" />
              <span>Misión</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              Conectar en un solo lugar a comerciantes, campesinos, trabajadores, conductores y familias de La Cruz mediante herramientas digitales transparentes de compra, venta, subastas, empeños, empleo, mototaxis con GPS, domicilios y comunicación en tiempo real.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
            <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Eye className="w-4 h-4 text-amber-500" />
              <span>Visión</span>
            </h3>
            <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
              Consolidar a Vértice Vivo como el motor económico y social de La Cruz y el norte de Nariño, fortaleciendo la economía circular local para que cada peso invertido dinamice los negocios y oportunidades de nuestra tierra.
            </p>
          </div>
        </div>
      </div>

      {/* Downloadable Official Word Guide */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#0d3b20] to-[#16b84e] text-white p-5 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center gap-4 border border-emerald-400/30">
        <div className="w-12 h-12 rounded-2xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
          <FileText className="w-6 h-6 text-[#ffd62e]" />
        </div>
        <div className="flex-1 space-y-1">
          <h2 className="font-display text-lg font-extrabold text-white">
            Guía Oficial Completa de Vértice Vivo (.docx)
          </h2>
          <p className="text-xs sm:text-sm text-emerald-50/90 leading-relaxed">
            Documento de Word actualizado con fotos reales de La Cruz: misión, roles, comercio, GPS activos, mensajería CRM/Bluetooth/Wi-Fi, llamadas, CineHoy por sagas, La Rocola offline, 12 juegos y The Cross Matrix 3D completo.
          </p>
          {guideStatus === 'done' && (
            <p className="text-xs font-bold text-[#ffd62e] flex items-center gap-1.5 pt-0.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>¡Descarga iniciada! Revisa tu carpeta de Descargas.</span>
            </p>
          )}
          {guideStatus === 'error' && (
            <p className="text-xs font-semibold text-amber-200 pt-0.5">
              No se pudo iniciar la descarga automática. Intenta nuevamente.
            </p>
          )}
        </div>
        <div className="flex flex-col sm:items-end gap-2 shrink-0">
          <button
            type="button"
            onClick={handleDownloadGuide}
            disabled={guideStatus === 'loading'}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#ffd62e] hover:bg-amber-300 text-[#0f172a] font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-75"
          >
            {guideStatus === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{guideStatus === 'loading' ? 'Descargando...' : 'Descargar Word (.docx)'}</span>
          </button>
          <p className="text-[11px] font-semibold text-emerald-100 text-center">
            Descarga directa sin redirecciones
          </p>
        </div>
      </div>

      {/* Downloadable Video Script (.txt) */}
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/40 p-5 sm:p-6 shadow-sm flex flex-col sm:flex-row sm:items-center gap-4">
        <div className="w-12 h-12 rounded-2xl bg-emerald-100 dark:bg-emerald-950/60 flex items-center justify-center shrink-0">
          <FileText className="w-6 h-6 text-[#16b84e]" />
        </div>
        <div className="flex-1 space-y-1">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Libreto Completo para Video (.txt)
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            Guion narrado escena por escena (6 min 30 s) con tiempos, tomas en pantalla y texto sugerido para explicar todas las funciones, el enfoque del proyecto y The Cross Matrix 3D.
          </p>
          {scriptStatus === 'done' && (
            <p className="text-xs font-bold text-[#16b84e] flex items-center gap-1.5 pt-0.5">
              <CheckCircle2 className="w-4 h-4" />
              <span>¡Libreto descargado en tu carpeta de Descargas!</span>
            </p>
          )}
          {scriptStatus === 'error' && (
            <p className="text-xs font-semibold text-rose-600 pt-0.5">
              No se pudo iniciar la descarga automática. Intenta de nuevo.
            </p>
          )}
        </div>
        <div className="shrink-0">
          <button
            type="button"
            onClick={handleDownloadScript}
            disabled={scriptStatus === 'loading'}
            className="min-h-[46px] px-5 py-2.5 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm inline-flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer disabled:opacity-75 w-full sm:w-auto"
          >
            {scriptStatus === 'loading' ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Download className="w-4 h-4" />
            )}
            <span>{scriptStatus === 'loading' ? 'Descargando...' : 'Descargar Libreto (.txt)'}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <PhoneCall className="w-5 h-5 text-[#ffd62e]" />
            <span>Líneas de emergencia y atención</span>
          </h2>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300 tabular-nums">
            <li className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span>Policía Nacional</span>
              <span className="font-bold">123</span>
            </li>
            <li className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span>Bomberos / Emergencias</span>
              <span className="font-bold">119</span>
            </li>
            <li className="flex justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
              <span>Hospital El Buen Samaritano</span>
              <span className="font-bold">Urgencias 24h</span>
            </li>
            <li className="flex justify-between py-1.5">
              <span>Defensa Civil</span>
              <span className="font-bold">144</span>
            </li>
          </ul>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Mountain className="w-5 h-5 text-[#16b84e]" />
            <span>Turismo y sitios emblemáticos</span>
          </h2>
          <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
            <li>Iglesia Nuestra Señora del Carmen y Parque Principal</li>
            <li>Complejo Volcánico Doña Juana — Cascabel y senderos de Tajumbina</li>
            <li>Aguas Termales de Tajumbina</li>
            <li>Miradores de La Estancia y rutas cafeteras locales</li>
          </ul>
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Radio className="w-5 h-5 text-amber-500" />
            <span>Cultura y comunidad</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Mantente al día con las emisoras locales, ferias agropecuarias, mercados campesinos y programación cultural del municipio.
          </p>
          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <Compass className="w-4 h-4 text-[#16b84e]" />
            <span>Clima promedio: 16°C – 19°C · Altitud: 2.370 m s. n. m.</span>
          </div>
          {onOpenRadio && (
            <button
              type="button"
              onClick={onOpenRadio}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Radio className="w-4 h-4" />
              <span>Escuchar emisoras en línea</span>
            </button>
          )}
        </div>

        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Shield className="w-5 h-5 text-[#16b84e]" />
            <span>Soporte oficial Vértice Vivo</span>
          </h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            ¿Necesitas ayuda con una publicación, verificación o reporte en La Cruz?
          </p>
          {cleanPhone && (
            isGuest ? (
              <p className="text-xs font-semibold text-amber-700 dark:text-[#ffd62e]">
                Inicia sesión para ver la línea y enlace directo de WhatsApp y redes oficiales.
              </p>
            ) : (
              <div className="space-y-3">
                <a
                  href={`https://wa.me/57${cleanPhone}?text=${encodeURIComponent(
                    'Hola Vértice Vivo La Cruz, necesito ayuda con la plataforma.'
                  )}`}
                  target="_blank"
                  rel="noreferrer"
                  className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Escribir por WhatsApp ({whatsappOfficial})</span>
                </a>

                {contactEmail && (
                  <p className="text-xs text-slate-600 dark:text-slate-300 text-center">
                    Correo oficial:{' '}
                    <a
                      href={`mailto:${contactEmail}`}
                      className="font-bold text-[#16b84e] hover:underline"
                    >
                      {contactEmail}
                    </a>
                  </p>
                )}

                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
                    Redes oficiales
                  </p>
                  <div className="flex flex-wrap gap-2">
                    {fbUrl && (
                      <a
                        href={fbUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-[#1877F2] text-xs font-bold text-[#1877F2] dark:text-sky-400 inline-flex items-center gap-1.5"
                      >
                        Facebook
                      </a>
                    )}
                    {igUrl && (
                      <a
                        href={igUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-pink-500 text-xs font-bold text-pink-600 dark:text-pink-400 inline-flex items-center gap-1.5"
                      >
                        Instagram
                      </a>
                    )}
                    {ttUrl && (
                      <a
                        href={ttUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-slate-900 text-xs font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5"
                      >
                        TikTok
                      </a>
                    )}
                    {ytUrl && (
                      <a
                        href={ytUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:border-amber-600 text-xs font-bold text-amber-600 dark:text-amber-400 inline-flex items-center gap-1.5"
                      >
                        YouTube
                      </a>
                    )}
                    {xUrl && (
                      <a
                        href={xUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        X
                      </a>
                    )}
                    {thUrl && (
                      <a
                        href={thUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[38px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-1.5"
                      >
                        Threads
                      </a>
                    )}
                  </div>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  );
};
