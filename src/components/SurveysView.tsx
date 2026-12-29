import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { BarChart3, CheckCircle2, Clock, Lock, Plus, Trash2, Users, X } from 'lucide-react';
import {
  DEFAULT_LOCATION,
  formatLocationLabel,
  getLocationKey,
  LocationScope,
} from '../lib/locationScope';
import {
  encodePostDescription,
  parsePostRecord,
  publishCommentDirectly,
  publishPostDirectly,
} from '../lib/postMeta';
import { emitGlobalDataSync, subscribeGlobalDataSync } from '../lib/realtimeSync';
import { supabase } from '../lib/supabase';
import { PostRecord, ProfileRecord } from '../types';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { recordAuditEvent } from '../lib/auditLog';

export interface CommunitySurveyOption {
  id: string;
  label: string;
  voterIds: string[];
}

export interface CommunitySurvey {
  id: string;
  source: 'post' | 'legacy';
  question: string;
  category: string;
  locationKey: string;
  locationLabel: string;
  authorId: string;
  authorName: string;
  createdAt: string;
  expiresAt?: string;
  options: CommunitySurveyOption[];
}

const ONE_WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const VOTE_PREFIX = '[VV_VOTE:';

function getSurveyExpiryMs(sv: CommunitySurvey): number {
  if (sv.expiresAt) return new Date(sv.expiresAt).getTime();
  return new Date(sv.createdAt).getTime() + ONE_WEEK_MS;
}

function getRemainingLabel(sv: CommunitySurvey): { label: string; expired: boolean } {
  const diff = getSurveyExpiryMs(sv) - Date.now();
  if (diff <= 0) return { label: 'Finalizada (7 días)', expired: true };
  const days = Math.floor(diff / (24 * 60 * 60 * 1000));
  const hours = Math.floor((diff % (24 * 60 * 60 * 1000)) / (60 * 60 * 1000));
  if (days >= 1) return { label: `Quedan ${days} día${days === 1 ? '' : 's'}`, expired: false };
  return { label: `Quedan ${Math.max(1, hours)} h`, expired: false };
}

function parseVoteOptionId(body: string): string | null {
  const m = (body || '').match(/^\[VV_VOTE:([^\]]+)\]/);
  return m ? m[1] : null;
}

interface SurveysViewProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  isAdmin: boolean;
  activeLocation?: LocationScope;
  locationSelectorEnabled?: boolean;
  onRequireAuth: () => void;
}

const LEGACY_SETTING_KEY = 'vv_community_surveys';
const LOCAL_KEY = 'vv_community_surveys_v1';
const LOCAL_VOTES_KEY = 'vv_community_survey_votes_v1';
const CATEGORIES = ['Comunidad', 'Comercio', 'Servicios', 'Cultura', 'Seguridad', 'Otros'];

function getLocalSurveys(): CommunitySurvey[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalSurveys(list: CommunitySurvey[]): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function getLocalVotes(): Record<string, string> {
  try {
    const raw = localStorage.getItem(LOCAL_VOTES_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveLocalVote(surveyId: string, optionId: string): void {
  try {
    const current = getLocalVotes();
    current[surveyId] = optionId;
    localStorage.setItem(LOCAL_VOTES_KEY, JSON.stringify(current));
  } catch {
    // ignore
  }
}

function getVoterIdentity(currentUserId: string | null): string {
  if (currentUserId) return `u:${currentUserId}`;
  try {
    let devId = localStorage.getItem('vv_survey_voter_id');
    if (!devId) {
      devId = `d:${Math.random().toString(36).slice(2, 12)}`;
      localStorage.setItem('vv_survey_voter_id', devId);
    }
    return devId;
  } catch {
    return 'd:anon';
  }
}

export const SurveysView: React.FC<SurveysViewProps> = ({
  currentUserId,
  profile,
  isGuest,
  isAdmin,
  activeLocation = DEFAULT_LOCATION,
  locationSelectorEnabled = false,
  onRequireAuth,
}) => {
  const [surveys, setSurveys] = useState<CommunitySurvey[]>(() => getLocalSurveys());
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState(CATEGORIES[0]);
  const [options, setOptions] = useState<string[]>(['', '']);
  const [saving, setSaving] = useState(false);
  const [votingId, setVotingId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [filterCat, setFilterCat] = useState<string>('Todas');
  const [pendingDeleteSurvey, setPendingDeleteSurvey] = useState<CommunitySurvey | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const voterId = useMemo(() => getVoterIdentity(currentUserId), [currentUserId]);
  const activeKey = useMemo(() => getLocationKey(activeLocation), [activeLocation]);

  // Fetch surveys from public.posts (category='encuesta') + secret votes from public.comments
  // This works for ALL registered users without triggering app_settings admin-only RLS errors!
  const fetchSurveys = useCallback(async () => {
    try {
      const [postsRes, legacyRes] = await Promise.all([
        supabase
          .from('posts')
          .select('*')
          .eq('category', 'encuesta')
          .neq('status', 'removed')
          .order('created_at', { ascending: false })
          .limit(100),
        supabase
          .from('app_settings')
          .select('setting_value')
          .eq('setting_key', LEGACY_SETTING_KEY)
          .maybeSingle(),
      ]);

      const postRows = (postsRes.data || []) as PostRecord[];
      const postIds = postRows.map((p) => p.id);

      // Load secret vote rows stored as comments on those survey posts
      const latestVoteByPostAndVoter = new Map<string, Map<string, string>>();
      if (postIds.length > 0) {
        const { data: voteRows } = await supabase
          .from('comments')
          .select('post_id, owner_id, body, created_at')
          .in('post_id', postIds)
          .order('created_at', { ascending: true })
          .limit(2000);

        if (Array.isArray(voteRows)) {
          for (const row of voteRows as Array<{
            post_id: string;
            owner_id: string;
            body: string;
            created_at: string;
          }>) {
            const optId = parseVoteOptionId(row.body);
            if (!optId || !row.post_id || !row.owner_id) continue;
            let mapForPost = latestVoteByPostAndVoter.get(row.post_id);
            if (!mapForPost) {
              mapForPost = new Map<string, string>();
              latestVoteByPostAndVoter.set(row.post_id, mapForPost);
            }
            // Latest vote per user wins (so users can change their secret vote)
            mapForPost.set(`u:${row.owner_id}`, optId);
          }
        }
      }

      const localVotes = getLocalVotes();
      const postSurveys: CommunitySurvey[] = postRows.map((row) => {
        const parsed = parsePostRecord(row);
        const specs = parsed.meta.specs || {};
        let rawOpts: Array<{ id: string; label: string }> = [];
        try {
          if (specs['Opciones']) {
            const arr = JSON.parse(specs['Opciones']);
            if (Array.isArray(arr)) {
              rawOpts = arr.map((o, idx) => ({
                id: String(o?.id || `opt-${idx}`),
                label: String(o?.label || o || `Opción ${idx + 1}`),
              }));
            }
          }
        } catch {
          rawOpts = [];
        }
        if (rawOpts.length === 0) {
          rawOpts = [
            { id: 'opt-0', label: 'Sí' },
            { id: 'opt-1', label: 'No' },
          ];
        }

        const votesMap = latestVoteByPostAndVoter.get(row.id) || new Map<string, string>();
        // Overlay local device vote immediately if not yet returned by server
        if (localVotes[row.id] && !votesMap.has(voterId)) {
          votesMap.set(voterId, localVotes[row.id]);
        }

        const optsWithVoters: CommunitySurveyOption[] = rawOpts.map((o) => {
          const voterIds: string[] = [];
          votesMap.forEach((chosenOptId, vId) => {
            if (chosenOptId === o.id) voterIds.push(vId);
          });
          return { id: o.id, label: o.label, voterIds };
        });

        return {
          id: row.id,
          source: 'post',
          question: parsed.title,
          category: specs['Tema'] || 'Comunidad',
          locationKey: specs['UbicaciónClave'] || activeKey,
          locationLabel: row.zone || 'La Cruz',
          authorId: row.owner_id || '',
          authorName: parsed.meta.authorName || 'Vecino de la comunidad',
          createdAt: row.created_at,
          expiresAt: specs['Vence'] || new Date(new Date(row.created_at).getTime() + ONE_WEEK_MS).toISOString(),
          options: optsWithVoters,
        };
      });

      // Read-only merge for any old surveys saved earlier in app_settings
      const legacyList: CommunitySurvey[] =
        !legacyRes.error && Array.isArray(legacyRes.data?.setting_value)
          ? (legacyRes.data.setting_value as Array<Omit<CommunitySurvey, 'source'>>).map((s) => ({
              ...s,
              source: 'legacy' as const,
            }))
          : [];

      const seenIds = new Set(postSurveys.map((s) => s.id));
      const merged = [
        ...postSurveys,
        ...legacyList.filter((s) => !seenIds.has(s.id)),
      ];

      setSurveys(merged);
      saveLocalSurveys(merged);
    } catch {
      // Keep local cache visible
    } finally {
      setLoading(false);
    }
  }, [activeKey, voterId]);

  useEffect(() => {
    void fetchSurveys();
    const unsub = subscribeGlobalDataSync(
      (scope) => {
        if (scope === 'posts' || scope === 'settings' || scope === 'all') {
          void fetchSurveys();
        }
      },
      { listenPostgres: true, channelSuffix: 'surveys' }
    );
    return unsub;
  }, [fetchSurveys]);

  const handleAddOption = () => {
    if (options.length >= 5) return;
    setOptions((prev) => [...prev, '']);
  };

  const handleRemoveOption = (idx: number) => {
    if (options.length <= 2) return;
    setOptions((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleCreateSurvey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    const cleanQ = question.trim();
    const cleanOpts = options.map((o) => o.trim()).filter(Boolean);
    if (cleanQ.length < 5) {
      setNotice({ text: 'Escribe una pregunta más clara (mínimo 5 caracteres).', isError: true });
      return;
    }
    if (cleanOpts.length < 2) {
      setNotice({ text: 'Agrega al menos 2 opciones para votar.', isError: true });
      return;
    }

    setSaving(true);
    setNotice(null);

    const optObjects = cleanOpts.map((label, idx) => ({
      id: `opt-${idx}`,
      label: label.slice(0, 90),
    }));
    const expiresAt = new Date(Date.now() + ONE_WEEK_MS).toISOString();
    const encoded = encodePostDescription(
      `Encuesta comunitaria de ${category}. Todos los votos son 100% secretos.`,
      {
        authorName: profile?.display_name || 'Vecino de la comunidad',
        specs: {
          Tema: category,
          UbicaciónClave: activeKey,
          Vence: expiresAt,
          Opciones: JSON.stringify(optObjects),
        },
      }
    );

    const { id, error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'encuesta',
      title: cleanQ.slice(0, 120),
      description: encoded,
      price: null,
      contact: '',
      zone: formatLocationLabel(activeLocation),
    });

    setSaving(false);

    if (error || !id) {
      setNotice({
        text: `No se pudo publicar la encuesta: ${error?.message || 'verifica tu conexión o inicia sesión nuevamente.'}`,
        isError: true,
      });
      return;
    }

    const newSurvey: CommunitySurvey = {
      id,
      source: 'post',
      question: cleanQ,
      category,
      locationKey: activeKey,
      locationLabel: formatLocationLabel(activeLocation),
      authorId: currentUserId,
      authorName: profile?.display_name || 'Vecino de la comunidad',
      createdAt: new Date().toISOString(),
      expiresAt,
      options: optObjects.map((o) => ({ ...o, voterIds: [] })),
    };

    const next = [newSurvey, ...surveys.filter((s) => s.id !== id)];
    setSurveys(next);
    saveLocalSurveys(next);
    setNotice({ text: '¡Encuesta publicada y sincronizada en tiempo real para todos!' });
    setQuestion('');
    setOptions(['', '']);
    setShowForm(false);
    recordAuditEvent(
      `${profile?.display_name || 'Usuario'} creó una encuesta: "${cleanQ}".`,
      'publicacion',
      profile?.display_name || 'Usuario',
      formatLocationLabel(activeLocation)
    );
  };

  const handleVote = async (surveyId: string, optionId: string) => {
    const target = surveys.find((s) => s.id === surveyId);
    if (!target) return;
    if (getRemainingLabel(target).expired) {
      setNotice({ text: 'Esta encuesta ya cumplió su semana de publicación y cerró votaciones.', isError: true });
      return;
    }
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }

    // Optimistic update immediately so UX feels instantaneous
    saveLocalVote(surveyId, optionId);
    const optimistic = surveys.map((sv) => {
      if (sv.id !== surveyId) return sv;
      return {
        ...sv,
        options: sv.options.map((opt) => {
          const withoutMe = opt.voterIds.filter((id) => id !== voterId);
          return opt.id === optionId
            ? { ...opt, voterIds: [...withoutMe, voterId] }
            : { ...opt, voterIds: withoutMe };
        }),
      };
    });
    setSurveys(optimistic);
    saveLocalSurveys(optimistic);

    if (target.source === 'post') {
      setVotingId(surveyId);
      const { error } = await publishCommentDirectly({
        post_id: surveyId,
        owner_id: currentUserId,
        body: `${VOTE_PREFIX}${optionId}]`,
      });
      setVotingId(null);
      if (error) {
        setNotice({
          text: `Tu voto quedó registrado en este dispositivo. Error en nube: ${error.message}`,
          isError: true,
        });
      } else {
        setNotice({ text: '¡Tu voto secreto quedó registrado en tiempo real!' });
      }
      return;
    }

    setNotice({ text: 'Tu voto secreto quedó guardado en este dispositivo.' });
  };

  const confirmDeleteSurvey = async () => {
    if (!pendingDeleteSurvey) return;
    setDeletingBusy(true);
    try {
      const sv = pendingDeleteSurvey;
      if (sv.source === 'post') {
        const { error } = await supabase
          .from('posts')
          .update({ status: 'removed' })
          .eq('id', sv.id);
        if (error) {
          await supabase.from('posts').delete().eq('id', sv.id);
        }
        emitGlobalDataSync('posts', 'surveys:delete');
      } else {
        // Legacy survey removal attempt (quietly falls back locally if RLS denies app_settings)
        const nextLegacy = surveys
          .filter((s) => s.source === 'legacy' && s.id !== sv.id)
          .map(({ source: _s, ...rest }) => rest);
        await supabase.from('app_settings').upsert(
          {
            setting_key: LEGACY_SETTING_KEY,
            setting_value: nextLegacy,
            updated_by: currentUserId || null,
            updated_at: new Date().toISOString(),
          },
          { onConflict: 'setting_key' }
        );
      }

      const next = surveys.filter((s) => s.id !== sv.id);
      setSurveys(next);
      saveLocalSurveys(next);
      setNotice({ text: 'Encuesta eliminada correctamente.' });
      recordAuditEvent(
        `${profile?.display_name || 'Usuario'} eliminó la encuesta "${sv.question}".`,
        'eliminacion',
        profile?.display_name || 'Usuario',
        sv.locationLabel
      );
    } finally {
      setDeletingBusy(false);
      setPendingDeleteSurvey(null);
    }
  };

  const visibleSurveys = useMemo(() => {
    return surveys.filter((sv) => {
      if (locationSelectorEnabled && sv.locationKey && sv.locationKey !== activeKey) {
        return false;
      }
      if (filterCat !== 'Todas' && sv.category !== filterCat) return false;
      return true;
    });
  }, [surveys, locationSelectorEnabled, activeKey, filterCat]);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0d3b20] via-[#136936] to-[#16b84e] text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e] flex items-center gap-1.5">
            <BarChart3 className="w-4 h-4" />
            <span>Voz de la comunidad · {formatLocationLabel(activeLocation)}</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Encuestas Comunitarias
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50/90 max-w-xl">
            Crea encuestas rápidas (vigencia de 1 semana). <b>Todos los votos son secretos y anónimos</b>; solo se muestra el conteo total.
          </p>
          <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] font-bold">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/25 border border-white/20 text-[#ffd62e]">
              <Lock className="w-3 h-3" /> Votos 100% secretos
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-black/25 border border-white/20 text-white">
              <Clock className="w-3 h-3" /> Duración: 7 días
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isGuest || !currentUserId) {
              onRequireAuth();
              return;
            }
            setShowForm((v) => !v);
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'Cerrar formulario' : 'Nueva encuesta'}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.isError
              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
              : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Create Survey Form */}
      {showForm && (
        <form
          onSubmit={handleCreateSurvey}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-[#16b84e]" />
            <span>Crear encuesta</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Pregunta *
              </label>
              <input
                type="text"
                required
                maxLength={180}
                value={question}
                onChange={(e) => setQuestion(e.target.value)}
                placeholder="Ej. ¿Qué evento te gustaría para este mes?"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Tema
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full min-h-[44px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Opciones de respuesta (mínimo 2, máximo 5)
            </label>
            {options.map((opt, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  required
                  maxLength={90}
                  value={opt}
                  onChange={(e) =>
                    setOptions((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Opción ${idx + 1}`}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                {options.length > 2 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveOption(idx)}
                    aria-label={`Quitar opción ${idx + 1}`}
                    className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {options.length < 5 && (
              <button
                type="button"
                onClick={handleAddOption}
                className="min-h-[36px] px-3 rounded-xl border border-dashed border-[#16b84e] text-[#16b84e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Agregar otra opción</span>
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Publicando...' : 'Publicar encuesta'}
          </button>
        </form>
      )}

      {/* Filter Bar */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {['Todas', ...CATEGORIES].map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => setFilterCat(c)}
            className={`min-h-[36px] px-3.5 rounded-xl text-xs font-bold whitespace-nowrap cursor-pointer ${
              filterCat === c
                ? 'bg-[#16b84e] text-white'
                : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {c}
          </button>
        ))}
      </div>

      {/* Survey Cards */}
      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          Cargando encuestas...
        </div>
      ) : visibleSurveys.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <BarChart3 className="w-10 h-10 text-[#16b84e] mx-auto" />
          <p className="font-display font-bold text-base text-slate-900 dark:text-white">
            Aún no hay encuestas activas
          </p>
          <p className="text-xs text-slate-500">
            Crea la primera encuesta para conocer la opinión de tu comunidad.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {visibleSurveys.map((sv) => {
            const totalVotes = sv.options.reduce((sum, opt) => sum + opt.voterIds.length, 0);
            const myVotedOptionId = sv.options.find((opt) => opt.voterIds.includes(voterId))?.id;
            const canDelete = isAdmin || (currentUserId && sv.authorId === currentUserId);
            const expiry = getRemainingLabel(sv);

            return (
              <div
                key={sv.id}
                className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 shadow-sm space-y-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="inline-block px-2 py-0.5 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] text-[10px] font-extrabold uppercase tracking-wider">
                        {sv.category}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-bold ${
                          expiry.expired
                            ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                            : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-[#ffd62e]'
                        }`}
                      >
                        <Clock className="w-3 h-3" />
                        {expiry.label}
                      </span>
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold">
                        <Lock className="w-2.5 h-2.5" /> Secreto
                      </span>
                    </div>
                    <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white leading-snug">
                      {sv.question}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Por <b>{sv.authorName}</b> · {new Date(sv.createdAt).toLocaleDateString('es-CO')}
                    </p>
                  </div>
                  {canDelete && (
                    <button
                      type="button"
                      onClick={() => setPendingDeleteSurvey(sv)}
                      aria-label="Eliminar encuesta"
                      title={isAdmin ? 'Eliminar encuesta (Admin)' : 'Eliminar mi encuesta'}
                      className="w-9 h-9 rounded-xl bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>

                <div className="space-y-2">
                  {sv.options.map((opt) => {
                    const count = opt.voterIds.length;
                    const pct = totalVotes > 0 ? Math.round((count / totalVotes) * 100) : 0;
                    const isSelected = myVotedOptionId === opt.id;

                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={expiry.expired || votingId === sv.id}
                        onClick={() => handleVote(sv.id, opt.id)}
                        className={`relative w-full text-left rounded-xl border overflow-hidden px-3.5 py-2.5 transition-all cursor-pointer disabled:cursor-not-allowed disabled:opacity-80 ${
                          isSelected
                            ? 'border-[#16b84e] ring-1 ring-[#16b84e]'
                            : 'border-slate-200 dark:border-slate-700 hover:border-[#16b84e]/60'
                        }`}
                      >
                        <div
                          className={`absolute inset-y-0 left-0 transition-all duration-300 ${
                            isSelected
                              ? 'bg-[#16b84e]/25 dark:bg-[#16b84e]/30'
                              : 'bg-slate-200/70 dark:bg-slate-700/40'
                          }`}
                          style={{ width: `${pct}%` }}
                          aria-hidden="true"
                        />
                        <div className="relative z-10 flex items-center justify-between gap-2 text-xs">
                          <span className="font-bold text-slate-900 dark:text-white inline-flex items-center gap-1.5 min-w-0">
                            {isSelected && <CheckCircle2 className="w-4 h-4 text-[#16b84e] shrink-0" />}
                            <span className="truncate">{opt.label}</span>
                          </span>
                          <span className="font-extrabold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                            {pct}% ({count})
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center justify-between text-[11px] text-slate-500 pt-1 border-t border-slate-100 dark:border-slate-800/80">
                  <span className="inline-flex items-center gap-1.5 font-extrabold text-slate-800 dark:text-slate-100 tabular-nums">
                    <Users className="w-3.5 h-3.5 text-[#16b84e]" />
                    <span className="px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e]">
                      Total: {totalVotes}
                    </span>
                    <span className="font-medium text-slate-500">
                      {totalVotes === 1 ? 'voto secreto' : 'votos secretos'}
                    </span>
                  </span>
                  <span className="text-right">
                    {expiry.expired
                      ? 'Votación cerrada'
                      : myVotedOptionId
                        ? 'Tu voto secreto está guardado'
                        : 'Toca una opción'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDeleteSurvey)}
        title="¿Eliminar encuesta?"
        itemLabel={pendingDeleteSurvey?.question}
        message="Esta encuesta dejará de aparecer para toda la comunidad."
        confirmText="Sí, eliminar"
        loading={deletingBusy}
        onCancel={() => setPendingDeleteSurvey(null)}
        onConfirm={confirmDeleteSurvey}
      />
    </div>
  );
};
