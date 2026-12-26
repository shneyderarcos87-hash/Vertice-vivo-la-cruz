import React, { useEffect, useState } from 'react';
import { ExternalLink, Radio, Save, Trash2, Tv } from 'lucide-react';
import { buildFacebookEmbedSrc, normalizeFacebookLiveUrl } from '../lib/facebookLive';
import { AppVisualSettings } from '../types';

interface FacebookLiveCardProps {
  visualSettings: AppVisualSettings;
  isAdmin?: boolean;
  mode: 'home' | 'eventos';
  onGoToEvents?: () => void;
  onUpdateSettings?: (patch: Partial<AppVisualSettings>) => Promise<void>;
}

export const FacebookLiveCard: React.FC<FacebookLiveCardProps> = ({
  visualSettings,
  isAdmin = false,
  mode,
  onGoToEvents,
  onUpdateSettings,
}) => {
  const [urlDraft, setUrlDraft] = useState(visualSettings.fbLiveUrl || '');
  const [titleDraft, setTitleDraft] = useState(visualSettings.fbLiveTitle || 'Evento en vivo · La Cruz');
  const [descDraft, setDescDraft] = useState(visualSettings.fbLiveDescription || '');
  const [activeDraft, setActiveDraft] = useState(Boolean(visualSettings.fbLiveActive));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    setUrlDraft(visualSettings.fbLiveUrl || '');
    setTitleDraft(visualSettings.fbLiveTitle || 'Evento en vivo · La Cruz');
    setDescDraft(visualSettings.fbLiveDescription || '');
    setActiveDraft(Boolean(visualSettings.fbLiveActive));
  }, [
    visualSettings.fbLiveUrl,
    visualSettings.fbLiveTitle,
    visualSettings.fbLiveDescription,
    visualSettings.fbLiveActive,
  ]);

  const activeUrl = visualSettings.fbLiveActive ? normalizeFacebookLiveUrl(visualSettings.fbLiveUrl || '') : null;
  const embedSrc = activeUrl ? buildFacebookEmbedSrc(activeUrl) : null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateSettings) return;
    const trimmed = urlDraft.trim();
    if (trimmed && !normalizeFacebookLiveUrl(trimmed)) {
      setFeedback({
        text: 'Pega un enlace válido de Facebook Live (por ejemplo https://www.facebook.com/... o https://fb.watch/...).',
        isError: true,
      });
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateSettings({
        fbLiveUrl: trimmed || '',
        fbLiveTitle: titleDraft.trim() || 'Evento en vivo · La Cruz',
        fbLiveDescription: descDraft.trim(),
        fbLiveActive: Boolean(trimmed && activeDraft),
      });
      setFeedback({
        text:
          trimmed && activeDraft
            ? '¡En vivo guardado! Ya aparece en la portada principal y en Eventos.'
            : 'Configuración de Facebook Live guardada.',
      });
    } catch {
      setFeedback({ text: 'No se pudo guardar el enlace. Intenta de nuevo.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const handleClear = async () => {
    if (!onUpdateSettings) return;
    setSaving(true);
    setFeedback(null);
    try {
      await onUpdateSettings({
        fbLiveUrl: '',
        fbLiveDescription: '',
        fbLiveActive: false,
      });
      setUrlDraft('');
      setDescDraft('');
      setActiveDraft(false);
      setFeedback({ text: 'En vivo retirado de la portada principal.' });
    } finally {
      setSaving(false);
    }
  };

  // On Home portada: render only when active (so portada stays clean when no live event is running)
  if (mode === 'home') {
    if (!embedSrc || !activeUrl) return null;
    return (
      <section
        aria-label="En vivo de Facebook"
        className="rounded-3xl bg-gradient-to-br from-[#0b1729] via-[#13294a] to-[#0b1d2e] border-2 border-blue-500/70 shadow-xl overflow-hidden text-white"
      >
        <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
              <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
              <span>En vivo</span>
            </span>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-sm sm:text-base truncate">
                {visualSettings.fbLiveTitle || 'Evento en vivo · Facebook Live'}
              </h2>
              {visualSettings.fbLiveDescription && (
                <p className="text-[11px] text-blue-100/85 truncate">
                  {visualSettings.fbLiveDescription}
                </p>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {isAdmin && onGoToEvents && (
              <button
                type="button"
                onClick={onGoToEvents}
                className="min-h-[34px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold cursor-pointer"
              >
                Administrar en Eventos
              </button>
            )}
            <a
              href={activeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Abrir en Facebook</span>
            </a>
          </div>
        </div>
        <div className="relative aspect-video bg-black">
          <iframe
            key={embedSrc}
            src={embedSrc}
            title={visualSettings.fbLiveTitle || 'Facebook Live'}
            className="w-full h-full border-0"
            allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
            allowFullScreen
          />
        </div>
      </section>
    );
  }

  // On Eventos screen: Gestor Total controls + live preview for everyone
  if (!isAdmin && (!embedSrc || !activeUrl)) return null;

  return (
    <section
      aria-label="Transmisión en vivo de Facebook"
      className="mb-5 rounded-3xl bg-white dark:bg-[#161f27] border border-blue-200 dark:border-blue-900/70 shadow-sm overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-blue-600/10 via-sky-500/10 to-emerald-500/10 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-blue-600/15 border border-blue-500/40 text-blue-600 dark:text-blue-400 flex items-center justify-center shrink-0">
            <Tv className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
              <span>En vivo de Facebook (Eventos)</span>
              {activeUrl && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase">
                  <Radio className="w-3 h-3 animate-pulse" />
                  <span>Al aire</span>
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {isAdmin
                ? 'Carga aquí el enlace del en vivo de Facebook para reflejarlo en la portada principal.'
                : 'Transmisión comunitaria conectada desde Facebook Live.'}
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-4">
        {isAdmin && (
          <form onSubmit={handleSave} className="space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
                <span>Enlace de Facebook Live (facebook.com/... o fb.watch/...)</span>
                <input
                  type="url"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="https://www.facebook.com/pagina/videos/..."
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>Título del evento en vivo</span>
                <input
                  type="text"
                  value={titleDraft}
                  onChange={(e) => setTitleDraft(e.target.value)}
                  placeholder="Ej: Fiestas de La Cruz en vivo"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>Descripción breve (opcional)</span>
                <input
                  type="text"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
                  placeholder="Ej: Transmisión desde el parque principal"
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                />
              </label>
            </div>

            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={activeDraft}
                onChange={(e) => setActiveDraft(e.target.checked)}
                className="w-4 h-4 accent-[#16b84e] cursor-pointer"
              />
              <span>Mostrar ventana del en vivo en la portada principal</span>
            </label>

            {feedback && (
              <p
                className={`text-xs font-bold ${
                  feedback.isError ? 'text-red-600 dark:text-red-400' : 'text-[#16b84e]'
                }`}
              >
                {feedback.text}
              </p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Guardando...' : 'Guardar y reflejar en portada'}</span>
              </button>
              {visualSettings.fbLiveUrl && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleClear}
                  className="min-h-[40px] px-4 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 border border-red-200 dark:border-red-800 text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Quitar en vivo</span>
                </button>
              )}
            </div>
          </form>
        )}

        {embedSrc && activeUrl && (
          <div className="space-y-2">
            <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800">
              <iframe
                key={embedSrc}
                src={embedSrc}
                title={visualSettings.fbLiveTitle || 'Facebook Live'}
                className="w-full h-full border-0"
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
            <div className="flex justify-end">
              <a
                href={activeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-extrabold text-blue-600 dark:text-blue-400 inline-flex items-center gap-1 hover:underline"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Abrir transmisión directamente en Facebook</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
