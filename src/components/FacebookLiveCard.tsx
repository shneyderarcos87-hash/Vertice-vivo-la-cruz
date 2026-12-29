import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, MapPin, Plus, Radio, Save, Trash2, Tv, Video, X } from 'lucide-react';
import { buildFacebookEmbedSrc, normalizeFacebookLiveUrl } from '../lib/facebookLive';
import { AppVisualSettings } from '../types';
import { supabase } from '../lib/supabase';
import {
  encodePostDescription,
  parsePostRecord,
  publishPostDirectly,
} from '../lib/postMeta';
import { normalizeMunicipalityKey } from '../lib/municipalSettings';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { recordAuditEvent } from '../lib/auditLog';
import type { PostRecord } from '../types';

export interface LiveEventStream {
  id: string;
  title: string;
  description?: string;
  municipality: string;
  url: string;
  platform: 'facebook' | 'youtube';
  authorId?: string | null;
  authorName: string;
  active: boolean;
  createdAt: string;
}

const LIVE_LOCAL_KEY = 'vv_live_event_streams_v1';
const LIVE_SETTING_KEY = 'live_event_streams_v1';

const COMMON_MUNICIPALITIES = [
  'La Cruz',
  'Belén',
  'San Pablo',
  'Pasto',
  'Popayán',
  'Cali',
  'Génova',
  'Colón',
  'San Bernardo',
  'Albán',
  'La Unión',
  'Todos los municipios',
];

function extractYouTubeLiveId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl.trim());
    if (u.hostname.includes('youtu.be')) {
      const id = u.pathname.replace(/^\//, '').split('/')[0];
      return /^[a-zA-Z0-9_-]{6,15}$/.test(id) ? id : null;
    }
    if (u.hostname.includes('youtube.com')) {
      const v = u.searchParams.get('v');
      if (v && /^[a-zA-Z0-9_-]{6,15}$/.test(v)) return v;
      const parts = u.pathname.split('/').filter(Boolean);
      const liveIdx = parts.indexOf('live');
      if (liveIdx >= 0 && parts[liveIdx + 1]) return parts[liveIdx + 1];
      const embedIdx = parts.indexOf('embed');
      if (embedIdx >= 0 && parts[embedIdx + 1]) return parts[embedIdx + 1];
    }
  } catch {
    return null;
  }
  return null;
}

function readLocalStreams(): LiveEventStream[] {
  try {
    const raw = localStorage.getItem(LIVE_LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function syncStreamsFromCloud(): Promise<LiveEventStream[]> {
  try {
    const [postsRes, legacyRes] = await Promise.all([
      supabase
        .from('posts')
        .select('*')
        .eq('category', 'envivo_evento')
        .neq('status', 'removed')
        .order('created_at', { ascending: false })
        .limit(40),
      supabase
        .from('app_settings')
        .select('setting_value')
        .eq('setting_key', LIVE_SETTING_KEY)
        .maybeSingle(),
    ]);

    const fromPosts: LiveEventStream[] = ((postsRes.data || []) as PostRecord[])
      .map((row) => {
        const parsed = parsePostRecord(row);
        const specs = parsed.meta.specs || {};
        const url = specs['LiveURL'] || '';
        if (!url) return null;
        return {
          id: row.id,
          title: parsed.title,
          description: parsed.cleanDescription || undefined,
          municipality: row.zone || 'La Cruz',
          url,
          platform: specs['Plataforma'] === 'youtube' ? 'youtube' : 'facebook',
          authorId: row.owner_id,
          authorName: parsed.meta.authorName || 'Camarógrafo',
          active: true,
          createdAt: row.created_at,
        } as LiveEventStream;
      })
      .filter((x): x is LiveEventStream => Boolean(x));

    const legacy: LiveEventStream[] = Array.isArray(legacyRes.data?.setting_value)
      ? (legacyRes.data!.setting_value as LiveEventStream[])
      : [];

    const seen = new Set(fromPosts.map((s) => s.id));
    const merged = [...fromPosts, ...legacy.filter((s) => !seen.has(s.id))];
    localStorage.setItem(LIVE_LOCAL_KEY, JSON.stringify(merged));
    return merged;
  } catch {
    return readLocalStreams();
  }
}

function saveLocalStreams(list: LiveEventStream[]): void {
  try {
    localStorage.setItem(LIVE_LOCAL_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

interface FacebookLiveCardProps {
  visualSettings: AppVisualSettings;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  currentUserId?: string | null;
  currentUserName?: string;
  activeMunicipality?: string;
  mode: 'home' | 'eventos';
  onGoToEvents?: () => void;
  onUpdateSettings?: (patch: Partial<AppVisualSettings>) => Promise<void>;
}

export const FacebookLiveCard: React.FC<FacebookLiveCardProps> = ({
  visualSettings,
  isAdmin = false,
  isSuperAdmin = false,
  currentUserId = null,
  currentUserName = 'Camarógrafo',
  activeMunicipality = 'La Cruz',
  mode,
  onGoToEvents,
  onUpdateSettings,
}) => {
  const [streams, setStreams] = useState<LiveEventStream[]>(() => readLocalStreams());
  const [showCommunityForm, setShowCommunityForm] = useState(false);

  // Community / cameraman live form
  const [streamTitle, setStreamTitle] = useState('');
  const [streamDesc, setStreamDesc] = useState('');
  const [streamUrl, setStreamUrl] = useState('');
  const [streamMuni, setStreamMuni] = useState(activeMunicipality || 'La Cruz');

  // Legacy single featured live (Gestor)
  const [urlDraft, setUrlDraft] = useState(visualSettings.fbLiveUrl || '');
  const [titleDraft, setTitleDraft] = useState(
    visualSettings.fbLiveTitle || `Evento en vivo · ${activeMunicipality}`
  );
  const [descDraft, setDescDraft] = useState(visualSettings.fbLiveDescription || '');
  const [activeDraft, setActiveDraft] = useState(Boolean(visualSettings.fbLiveActive));
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);
  const [pendingDelete, setPendingDelete] = useState<LiveEventStream | null>(null);

  useEffect(() => {
    setStreamMuni(activeMunicipality || 'La Cruz');
  }, [activeMunicipality]);

  useEffect(() => {
    let alive = true;
    void syncStreamsFromCloud().then((list) => {
      if (alive) setStreams(list);
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    setUrlDraft(visualSettings.fbLiveUrl || '');
    setTitleDraft(visualSettings.fbLiveTitle || `Evento en vivo · ${activeMunicipality}`);
    setDescDraft(visualSettings.fbLiveDescription || '');
    setActiveDraft(Boolean(visualSettings.fbLiveActive));
  }, [
    visualSettings.fbLiveUrl,
    visualSettings.fbLiveTitle,
    visualSettings.fbLiveDescription,
    visualSettings.fbLiveActive,
    activeMunicipality,
  ]);

  const activeUrl = visualSettings.fbLiveActive
    ? normalizeFacebookLiveUrl(visualSettings.fbLiveUrl || '')
    : null;
  const legacyEmbedSrc = activeUrl ? buildFacebookEmbedSrc(activeUrl) : null;

  const filteredStreams = useMemo(() => {
    const activeKey = normalizeMunicipalityKey(activeMunicipality);
    return streams.filter((s) => {
      if (!s.active) return false;
      const sk = normalizeMunicipalityKey(s.municipality);
      return sk === activeKey || sk === normalizeMunicipalityKey('Todos los municipios');
    });
  }, [streams, activeMunicipality]);

  const buildEmbedFor = (s: LiveEventStream): { src: string; label: string } | null => {
    if (s.platform === 'youtube') {
      const id = extractYouTubeLiveId(s.url);
      if (!id) return null;
      return {
        src: `https://www.youtube.com/embed/${id}?autoplay=0&rel=0`,
        label: 'Abrir en YouTube',
      };
    }
    const norm = normalizeFacebookLiveUrl(s.url);
    if (!norm) return null;
    const fb = buildFacebookEmbedSrc(norm);
    return fb ? { src: fb, label: 'Abrir en Facebook' } : null;
  };

  const handlePublishCommunityLive = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = streamTitle.trim();
    const cleanUrl = streamUrl.trim();
    if (!cleanTitle || !cleanUrl) {
      setFeedback({ text: 'Escribe el título y el enlace del en vivo.', isError: true });
      return;
    }
    const ytId = extractYouTubeLiveId(cleanUrl);
    const fbNorm = normalizeFacebookLiveUrl(cleanUrl);
    if (!ytId && !fbNorm) {
      setFeedback({
        text: 'Pega un enlace válido de Facebook Live (facebook.com/... / fb.watch/...) o YouTube Live (youtube.com/... / youtu.be/...).',
        isError: true,
      });
      return;
    }

    setSaving(true);
    setFeedback(null);
    const platform: 'youtube' | 'facebook' = ytId ? 'youtube' : 'facebook';
    const finalUrl = ytId ? cleanUrl : fbNorm || cleanUrl;
    const targetMuni = streamMuni || activeMunicipality || 'La Cruz';

    let savedId = `live-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    if (currentUserId) {
      const encoded = encodePostDescription(streamDesc.trim().slice(0, 180) || '', {
        authorName: currentUserName || 'Camarógrafo',
        specs: {
          EnVivo: '1',
          Plataforma: platform,
          LiveURL: finalUrl,
        },
      });
      const { id, error } = await publishPostDirectly({
        owner_id: currentUserId,
        category: 'envivo_evento',
        title: cleanTitle.slice(0, 110),
        description: encoded,
        price: null,
        contact: '',
        zone: targetMuni,
      });
      if (id && !error) {
        savedId = id;
      }
    }

    const item: LiveEventStream = {
      id: savedId,
      title: cleanTitle.slice(0, 110),
      description: streamDesc.trim().slice(0, 180) || undefined,
      municipality: targetMuni,
      url: finalUrl,
      platform,
      authorId: currentUserId,
      authorName: currentUserName || 'Camarógrafo',
      active: true,
      createdAt: new Date().toISOString(),
    };
    const next = [item, ...streams.filter((s) => s.id !== savedId)].slice(0, 40);
    setStreams(next);
    saveLocalStreams(next);
    setSaving(false);
    setStreamTitle('');
    setStreamDesc('');
    setStreamUrl('');
    setShowCommunityForm(false);
    setFeedback({
      text: currentUserId
        ? `¡En vivo publicado para ${item.municipality}! Ya se ve en la portada principal de ese municipio.`
        : `Guardado localmente para ${item.municipality}. Inicia sesión para compartirlo con toda la comunidad.`,
    });
    recordAuditEvent(
      `${item.authorName} lanzó una transmisión en vivo ("${item.title}") para ${item.municipality}.`,
      'envivo',
      item.authorName,
      item.municipality
    );
  };

  const confirmDeleteStream = async () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    if (!target.id.startsWith('live-')) {
      const { error } = await supabase
        .from('posts')
        .update({ status: 'removed' })
        .eq('id', target.id);
      if (error) {
        await supabase.from('posts').delete().eq('id', target.id);
      }
    } else {
      const legacyRemaining = streams.filter((s) => s.id !== target.id && s.id.startsWith('live-'));
      await supabase.from('app_settings').upsert(
        {
          setting_key: LIVE_SETTING_KEY,
          setting_value: legacyRemaining,
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      );
    }
    const next = streams.filter((s) => s.id !== target.id);
    setStreams(next);
    saveLocalStreams(next);
    recordAuditEvent(
      `${currentUserName || 'Usuario'} finalizó y eliminó el en vivo "${target.title}" (${target.municipality}).`,
      'eliminacion',
      currentUserName || 'Usuario',
      target.municipality
    );
    setPendingDelete(null);
  };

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
        fbLiveTitle: titleDraft.trim() || `Evento en vivo · ${activeMunicipality}`,
        fbLiveDescription: descDraft.trim(),
        fbLiveActive: Boolean(trimmed && activeDraft),
      });
      setFeedback({
        text:
          trimmed && activeDraft
            ? '¡En vivo principal guardado! Ya aparece en la portada principal.'
            : 'Configuración de transmisión guardada.',
      });
      recordAuditEvent(
        `${currentUserName || 'Gestor'} actualizó el en vivo principal "${titleDraft.trim() || 'Evento en vivo'}".`,
        'envivo',
        currentUserName || 'Gestor',
        activeMunicipality
      );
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
      setFeedback({ text: 'En vivo principal retirado de la portada.' });
    } finally {
      setSaving(false);
    }
  };

  // ==================== PORTADA / HOME VIEW ====================
  if (mode === 'home') {
    const hasLegacy = Boolean(legacyEmbedSrc && activeUrl);
    const hasStreams = filteredStreams.length > 0;

    return (
      <section aria-label="Transmisiones y eventos en vivo" className="space-y-3">
        {/* Compact launcher bar so cameramen / community can publish Carnavales or Eventos right from Home */}
        <div className="rounded-2xl bg-gradient-to-r from-[#0b1729] via-[#13294a] to-[#0b2e1d] border border-red-500/35 px-4 py-2.5 text-white flex flex-wrap items-center justify-between gap-2 shadow-md">
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
              <Radio className="w-3 h-3 animate-pulse" />
              <span>En Vivo</span>
            </span>
            <p className="text-xs font-bold text-slate-100 truncate">
              Eventos y carnavales en vivo · <span className="text-emerald-300">{activeMunicipality}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowCommunityForm((v) => !v)}
            className="min-h-[34px] px-3 rounded-xl bg-red-600 hover:bg-red-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
          >
            {showCommunityForm ? <X className="w-3.5 h-3.5" /> : <Video className="w-3.5 h-3.5" />}
            <span>{showCommunityForm ? 'Cerrar' : 'Transmitir en vivo'}</span>
          </button>
        </div>

        {showCommunityForm && (
          <form
            onSubmit={handlePublishCommunityLive}
            className="rounded-2xl bg-white dark:bg-[#161f27] border-2 border-red-500/40 p-4 space-y-3 shadow-lg"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
                Lanzar en vivo o podcast de evento (Facebook Live / YouTube Live)
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300">
                Camarógrafos y comunidad
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                type="text"
                value={streamTitle}
                onChange={(e) => setStreamTitle(e.target.value)}
                placeholder="Título (ej: Carnaval de La Cruz en vivo)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
                required
              />
              <select
                value={streamMuni}
                onChange={(e) => setStreamMuni(e.target.value)}
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm"
              >
                {Array.from(new Set([activeMunicipality, ...COMMON_MUNICIPALITIES])).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
              <input
                type="url"
                value={streamUrl}
                onChange={(e) => setStreamUrl(e.target.value)}
                placeholder="Enlace de Facebook Live o YouTube Live..."
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm sm:col-span-2"
                required
              />
              <input
                type="text"
                value={streamDesc}
                onChange={(e) => setStreamDesc(e.target.value)}
                placeholder="Descripción corta (ej: Desfile desde la plaza principal)"
                className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:text-sm sm:col-span-2"
              />
            </div>
            {feedback && (
              <p className={`text-xs font-bold ${feedback.isError ? 'text-rose-600' : 'text-[#16b84e]'}`}>
                {feedback.text}
              </p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowCommunityForm(false)}
                className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={saving}
                className="min-h-[38px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{saving ? 'Publicando...' : 'Publicar en vivo'}</span>
              </button>
            </div>
          </form>
        )}

        {/* Active municipal streams */}
        {hasStreams &&
          filteredStreams.map((s) => {
            const embed = buildEmbedFor(s);
            if (!embed) return null;
            const canRemove = Boolean(
              isSuperAdmin || isAdmin || (currentUserId && s.authorId === currentUserId)
            );
            return (
              <div
                key={s.id}
                className="rounded-3xl bg-gradient-to-br from-[#0b1729] via-[#13294a] to-[#0b1d2e] border-2 border-red-500/65 shadow-xl overflow-hidden text-white"
              >
                <div className="px-4 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-2 border-b border-white/10">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-red-600 text-white text-[10px] font-black uppercase tracking-wider shrink-0">
                      <span className="w-2 h-2 rounded-full bg-white animate-pulse" />
                      <span>{s.platform === 'youtube' ? 'YouTube Live' : 'Facebook Live'}</span>
                    </span>
                    <div className="min-w-0">
                      <h2 className="font-display font-extrabold text-sm sm:text-base truncate">
                        {s.title}
                      </h2>
                      <p className="text-[11px] text-blue-100/85 truncate flex items-center gap-1.5">
                        <MapPin className="w-3 h-3 shrink-0 text-emerald-300" />
                        <span>{s.municipality}</span>
                        <span>· por {s.authorName}</span>
                        {s.description ? <span>· {s.description}</span> : null}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => setPendingDelete(s)}
                        className="min-h-[34px] px-2.5 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        title="Finalizar / eliminar en vivo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">Quitar</span>
                      </button>
                    )}
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[34px] px-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>{embed.label}</span>
                    </a>
                  </div>
                </div>
                <div className="relative aspect-video bg-black">
                  <iframe
                    key={embed.src}
                    src={embed.src}
                    title={s.title}
                    className="w-full h-full border-0"
                    allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                    allowFullScreen
                  />
                </div>
              </div>
            );
          })}

        {/* Featured Gestor Facebook Live stream */}
        {hasLegacy && (
          <div className="rounded-3xl bg-gradient-to-br from-[#0b1729] via-[#13294a] to-[#0b1d2e] border-2 border-blue-500/70 shadow-xl overflow-hidden text-white">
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
                  href={activeUrl!}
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
                key={legacyEmbedSrc!}
                src={legacyEmbedSrc!}
                title={visualSettings.fbLiveTitle || 'Facebook Live'}
                className="w-full h-full border-0"
                allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
                allowFullScreen
              />
            </div>
          </div>
        )}

        <ConfirmDeleteModal
          open={Boolean(pendingDelete)}
          title="¿Quitar esta transmisión en vivo?"
          itemLabel={pendingDelete?.title}
          message="Esta transmisión dejará de mostrarse en la portada principal del municipio."
          confirmText="Sí, quitar"
          onCancel={() => setPendingDelete(null)}
          onConfirm={confirmDeleteStream}
        />
      </section>
    );
  }

  // ==================== EVENTOS SCREEN ====================
  return (
    <section
      aria-label="Transmisiones en vivo de eventos y carnavales"
      className="mb-5 rounded-3xl bg-white dark:bg-[#161f27] border border-blue-200 dark:border-blue-900/70 shadow-sm overflow-hidden"
    >
      <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-red-600/10 via-blue-600/10 to-emerald-500/10 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-red-600/15 border border-red-500/40 text-red-600 dark:text-red-400 flex items-center justify-center shrink-0">
            <Tv className="w-5 h-5" />
          </div>
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
              <span>En Vivo y Podcast de Eventos</span>
              {(activeUrl || filteredStreams.length > 0) && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-600 text-white text-[10px] font-black uppercase">
                  <Radio className="w-3 h-3 animate-pulse" />
                  <span>Al aire</span>
                </span>
              )}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Camarógrafos, comunidad y gestores pueden transmitir eventos y carnavales desde Facebook Live o YouTube Live.
            </p>
          </div>
        </div>
      </div>

      <div className="p-4 sm:p-5 space-y-5">
        {/* Community & Cameraman form */}
        <form onSubmit={handlePublishCommunityLive} className="space-y-3 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4">
          <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
            Publicar nueva transmisión por municipio
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={streamTitle}
              onChange={(e) => setStreamTitle(e.target.value)}
              placeholder="Ej: Carnaval de Negros y Blancos en vivo"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              required
            />
            <select
              value={streamMuni}
              onChange={(e) => setStreamMuni(e.target.value)}
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {Array.from(new Set([activeMunicipality, ...COMMON_MUNICIPALITIES])).map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
            <input
              type="url"
              value={streamUrl}
              onChange={(e) => setStreamUrl(e.target.value)}
              placeholder="Enlace de Facebook Live o YouTube Live"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:col-span-2"
              required
            />
            <input
              type="text"
              value={streamDesc}
              onChange={(e) => setStreamDesc(e.target.value)}
              placeholder="Descripción breve (opcional)"
              className="min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm sm:col-span-2"
            />
          </div>
          {feedback && (
            <p
              className={`text-xs font-bold ${
                feedback.isError ? 'text-red-600 dark:text-red-400' : 'text-[#16b84e]'
              }`}
            >
              {feedback.text}
            </p>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] px-4 rounded-xl bg-red-600 hover:bg-red-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Video className="w-3.5 h-3.5" />
            <span>{saving ? 'Publicando...' : 'Lanzar en vivo en portada'}</span>
          </button>
        </form>

        {/* Active streams list */}
        {streams.length > 0 && (
          <div className="space-y-2.5">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
              Transmisiones activas ({streams.length})
            </h3>
            {streams.map((s) => {
              const canRemove = Boolean(
                isSuperAdmin || isAdmin || (currentUserId && s.authorId === currentUserId)
              );
              return (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 dark:text-white truncate">{s.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      {s.municipality} · {s.platform === 'youtube' ? 'YouTube Live' : 'Facebook Live'} · por {s.authorName}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <a
                      href={s.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-2.5 py-1.5 rounded-lg bg-blue-600 text-white font-bold inline-flex items-center gap-1"
                    >
                      <ExternalLink className="w-3 h-3" />
                      <span>Abrir</span>
                    </a>
                    {canRemove && (
                      <button
                        type="button"
                        onClick={() => setPendingDelete(s)}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-50 dark:bg-rose-950/40 text-rose-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Quitar</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Featured Gestor main live stream */}
        {isAdmin && (
          <form onSubmit={handleSave} className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
            <h3 className="text-xs font-extrabold uppercase tracking-wider text-blue-700 dark:text-blue-300">
              En vivo destacado del Gestor (Facebook Live)
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
                <span>Enlace de Facebook Live</span>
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
                  className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                />
              </label>
              <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                <span>Descripción breve (opcional)</span>
                <input
                  type="text"
                  value={descDraft}
                  onChange={(e) => setDescDraft(e.target.value)}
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
              <span>Mostrar ventana destacada en la portada principal</span>
            </label>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="submit"
                disabled={saving}
                className="min-h-[40px] px-4 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Guardando...' : 'Guardar en vivo destacado'}</span>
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

        {legacyEmbedSrc && activeUrl && (
          <div className="relative aspect-video rounded-2xl overflow-hidden bg-black border border-slate-200 dark:border-slate-800">
            <iframe
              key={legacyEmbedSrc}
              src={legacyEmbedSrc}
              title={visualSettings.fbLiveTitle || 'Facebook Live'}
              className="w-full h-full border-0"
              allow="autoplay; clipboard-write; encrypted-media; picture-in-picture; web-share"
              allowFullScreen
            />
          </div>
        )}
      </div>

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="¿Quitar esta transmisión en vivo?"
        itemLabel={pendingDelete?.title}
        message="Esta transmisión dejará de mostrarse en la portada principal."
        confirmText="Sí, quitar"
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDeleteStream}
      />
    </section>
  );
};
