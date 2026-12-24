import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Disc3,
  ExternalLink,
  Film,
  MessageSquare,
  Pause,
  Pencil,
  Play,
  Plus,
  Save,
  Send,
  SkipBack,
  SkipForward,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { supabase } from '../lib/supabase';
import { AppVisualSettings, ParsedPost, ProfileRecord } from '../types';
import { HelpTip } from './HelpTip';

export type VerticeBoxTab = 'cinehoy' | 'tocadisco';

interface VerticeBoxViewProps {
  initialTab?: VerticeBoxTab;
  visualSettings: AppVisualSettings;
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  isAdmin?: boolean;
  globalMuted?: boolean;
  activeMediaOwner?: 'radio' | 'cinehoy' | 'tocadisco' | null;
  onMediaOwnerChange?: (owner: 'radio' | 'cinehoy' | 'tocadisco' | null) => void;
  onMediaConflict?: (first: string, second: string) => void;
  onRefreshPosts: () => void;
  onUpdateVerticeBoxSettings?: (patch: Partial<AppVisualSettings>) => Promise<void>;
  onRequireAuth: () => void;
  onBack: () => void;
}

function extractYouTubeId(rawUrl: string): string | null {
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
      const embedIdx = parts.indexOf('embed');
      if (embedIdx >= 0 && parts[embedIdx + 1] && /^[a-zA-Z0-9_-]{6,15}$/.test(parts[embedIdx + 1])) {
        return parts[embedIdx + 1];
      }
      const shortsIdx = parts.indexOf('shorts');
      if (shortsIdx >= 0 && parts[shortsIdx + 1] && /^[a-zA-Z0-9_-]{6,15}$/.test(parts[shortsIdx + 1])) {
        return parts[shortsIdx + 1];
      }
    }
  } catch {
    return null;
  }
  return null;
}

function isDirectVideoUrl(url: string): boolean {
  return /\.(mp4|webm|mov|m4v|ogg)(\?|$)/i.test(url.trim());
}

function isSafeHttpUrl(rawUrl: string): boolean {
  try {
    const u = new URL(rawUrl.trim());
    return u.protocol === 'https:' || u.protocol === 'http:';
  } catch {
    return false;
  }
}

function getRankOf(post: ParsedPost, fallbackIdx: number): number {
  const raw = Number(post.meta.specs?.['Posición'] || '');
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallbackIdx + 1;
}

export const VerticeBoxView: React.FC<VerticeBoxViewProps> = ({
  initialTab = 'cinehoy',
  visualSettings,
  posts,
  currentUserId,
  profile,
  isGuest,
  isAdmin = false,
  globalMuted = false,
  activeMediaOwner = null,
  onMediaOwnerChange,
  onMediaConflict,
  onRefreshPosts,
  onUpdateVerticeBoxSettings,
  onRequireAuth,
  onBack,
}) => {
  const [tab, setTab] = useState<VerticeBoxTab>(initialTab);
  const [activeCineId, setActiveCineId] = useState<string | null>(null);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.8);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Gestor Total editable top headlines
  const [cineHeadlineDraft, setCineHeadlineDraft] = useState(
    visualSettings.cineHoyHeadline || 'Top 10 Películas y Tráilers'
  );
  const [musicHeadlineDraft, setMusicHeadlineDraft] = useState(
    visualSettings.tocadiscoHeadline || 'Top 100 Discos de la Semana'
  );
  const [savingHeadline, setSavingHeadline] = useState(false);

  // Gestor Total upload/edit modal
  const [showForm, setShowForm] = useState(false);
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('');
  const [rankNum, setRankNum] = useState<number>(1);
  const [mediaKind, setMediaKind] = useState<'Película' | 'Tráiler'>('Película');
  const [scheduleDay, setScheduleDay] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [duration, setDuration] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // User movie suggestion comment
  const [requestText, setRequestText] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  useEffect(() => {
    setTab(initialTab);
    setShowForm(false);
    setEditingPostId(null);
    setFeedback(null);
  }, [initialTab]);

  useEffect(() => {
    setCineHeadlineDraft(visualSettings.cineHoyHeadline || 'Top 10 Películas y Tráilers');
  }, [visualSettings.cineHoyHeadline]);

  useEffect(() => {
    setMusicHeadlineDraft(visualSettings.tocadiscoHeadline || 'Top 100 Discos de la Semana');
  }, [visualSettings.tocadiscoHeadline]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = globalMuted || audioMuted;
      audioRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
    }
    if (videoRef.current) {
      videoRef.current.muted = globalMuted;
    }
  }, [audioVolume, audioMuted, globalMuted]);

  // Pause movies & music automatically when leaving tab/app or unmounting this screen
  useEffect(() => {
    const pauseAllMedia = () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      if (ytIframeRef.current?.contentWindow) {
        ytIframeRef.current.contentWindow.postMessage(
          JSON.stringify({ event: 'command', func: 'pauseVideo', args: [] }),
          '*'
        );
      }
      if (audioRef.current && !audioRef.current.paused) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
      }
      onMediaOwnerChange?.(null);
    };
    const handleVisibility = () => {
      if (document.hidden) {
        pauseAllMedia();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('pagehide', pauseAllMedia);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('pagehide', pauseAllMedia);
      pauseAllMedia();
    };
  }, [onMediaOwnerChange]);

  const cineItems = useMemo(() => {
    return posts
      .filter((p) => p.category === 'cinehoy' && p.status !== 'removed')
      .map((p, i) => ({ post: p, rank: getRankOf(p, i) }))
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
      .map((x) => x.post)
      .slice(0, 10);
  }, [posts]);

  const musicItems = useMemo(() => {
    return posts
      .filter((p) => p.category === 'tocadisco' && p.status !== 'removed')
      .map((p, i) => ({ post: p, rank: getRankOf(p, i) }))
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
      .map((x) => x.post)
      .slice(0, 100);
  }, [posts]);

  const movieRequests = useMemo(() => {
    return posts
      .filter((p) => p.category === 'cinehoy_pedidos' && p.status !== 'removed')
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [posts]);

  const activeCine = cineItems.find((i) => i.id === activeCineId) || cineItems[0] || null;
  const activeTrack = musicItems.find((i) => i.id === activeTrackId) || musicItems[0] || null;

  const activeCineUrl = activeCine?.meta.specs?.['URL'] || '';
  const activeCineYtId = extractYouTubeId(activeCineUrl);
  const activeTrackUrl = activeTrack?.meta.specs?.['URL'] || '';
  const activeTrackYtId = extractYouTubeId(activeTrackUrl);

  const resetForm = () => {
    setEditingPostId(null);
    setTitle('');
    setArtist('');
    setMediaUrl('');
    setCoverUrl('');
    setDuration('');
    setSynopsis('');
    setMediaKind('Película');
    setScheduleDay('');
    setScheduleTime('');
    setRankNum(tab === 'cinehoy' ? Math.min(10, cineItems.length + 1) : Math.min(100, musicItems.length + 1));
  };

  const openEditForm = (item: ParsedPost, fallbackRank: number) => {
    setEditingPostId(item.id);
    setTitle(item.title);
    setArtist(item.meta.specs?.['Artista'] || '');
    setRankNum(getRankOf(item, fallbackRank - 1));
    setMediaKind(item.meta.specs?.['Tipo'] === 'Tráiler' ? 'Tráiler' : 'Película');
    setScheduleDay(item.meta.specs?.['Día'] || '');
    setScheduleTime(item.meta.specs?.['Horario'] || '');
    setMediaUrl(item.meta.specs?.['URL'] || '');
    setCoverUrl(item.meta.images?.[0] || '');
    setDuration(item.meta.specs?.['Duración'] || '');
    setSynopsis(item.cleanDescription || '');
    setShowForm(true);
    setFeedback(null);
  };

  const handleUploadMediaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUserId) return;
    setUploadingFile(true);
    setFeedback(null);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId, {
      allowVideo: tab === 'cinehoy',
      allowAudio: tab === 'tocadisco',
    });
    setUploadingFile(false);
    if (error || !url) {
      setFeedback({ text: error || 'No se pudo subir el archivo.', isError: true });
      return;
    }
    setMediaUrl(url);
    if (!title.trim()) {
      setTitle(file.name.replace(/\.[^.]+$/, '').slice(0, 80));
    }
    setFeedback({ text: '¡Archivo subido! Completa los datos y pulsa Guardar.' });
  };

  const handleSaveHeadline = async () => {
    if (!isAdmin || !onUpdateVerticeBoxSettings) return;
    setSavingHeadline(true);
    try {
      await onUpdateVerticeBoxSettings(
        tab === 'cinehoy'
          ? { cineHoyHeadline: cineHeadlineDraft.trim() || 'Top 10 Películas y Tráilers' }
          : { tocadiscoHeadline: musicHeadlineDraft.trim() || 'Top 100 Discos de la Semana' }
      );
      setFeedback({ text: '¡Encabezado actualizado para toda la comunidad!' });
    } finally {
      setSavingHeadline(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAdmin || !currentUserId) return;
    if (!title.trim() || !mediaUrl.trim()) {
      setFeedback({ text: 'Escribe el título y agrega un enlace o archivo.', isError: true });
      return;
    }
    if (!isSafeHttpUrl(mediaUrl)) {
      setFeedback({ text: 'El enlace debe empezar por https:// o http://', isError: true });
      return;
    }
    if (coverUrl.trim() && !isSafeHttpUrl(coverUrl)) {
      setFeedback({ text: 'La portada debe empezar por https:// o http://', isError: true });
      return;
    }

    const maxRank = tab === 'cinehoy' ? 10 : 100;
    const clampedRank = Math.max(1, Math.min(maxRank, Math.round(rankNum || 1)));

    setSaving(true);
    setFeedback(null);

    const encoded = encodePostDescription(
      synopsis.trim() || (tab === 'cinehoy' ? 'Disponible en Cine Vértice · CineHoy.' : 'Pista del Top 100 en TocadiscosHoy.'),
      {
        authorName: profile?.display_name || 'Gestor Total',
        authorAvatar: profile?.avatar_url || undefined,
        images: coverUrl.trim() ? [coverUrl.trim()] : [],
        specs:
          tab === 'cinehoy'
            ? {
                Posición: String(clampedRank),
                Tipo: mediaKind,
                URL: mediaUrl.trim(),
                Día: scheduleDay.trim(),
                Horario: scheduleTime.trim(),
                Duración: duration.trim(),
              }
            : {
                Posición: String(clampedRank),
                Artista: artist.trim() || 'Por definir',
                URL: mediaUrl.trim(),
                Duración: duration.trim() || '--:--',
              },
      }
    );

    let errMsg: string | null = null;
    if (editingPostId) {
      const { error } = await supabase
        .from('posts')
        .update({
          title: title.trim().slice(0, 120),
          description: encoded,
        })
        .eq('id', editingPostId);
      errMsg = error?.message || null;
    } else {
      const { error } = await publishPostDirectly({
        owner_id: currentUserId,
        category: tab,
        title: title.trim().slice(0, 120),
        description: encoded,
        price: null,
        contact: '',
        zone: 'La Cruz',
      });
      errMsg = error?.message || null;
    }

    setSaving(false);
    if (errMsg) {
      setFeedback({ text: `No se pudo guardar: ${errMsg}`, isError: true });
      return;
    }

    setShowForm(false);
    resetForm();
    setFeedback({
      text: editingPostId
        ? '¡Cambios guardados en el ranking!'
        : tab === 'cinehoy'
          ? '¡Película publicada! Ya aparece en el Top 10 y en el aviso de inicio.'
          : '¡Disco agregado al Top 100!',
    });
    onRefreshPosts();
  };

  const handleReorder = async (list: ParsedPost[], idx: number, dir: -1 | 1) => {
    if (!isAdmin) return;
    const swapIdx = idx + dir;
    if (swapIdx < 0 || swapIdx >= list.length) return;
    const a = list[idx];
    const b = list[swapIdx];
    const rankA = swapIdx + 1;
    const rankB = idx + 1;

    const encA = encodePostDescription(a.cleanDescription, {
      ...a.meta,
      specs: { ...(a.meta.specs || {}), Posición: String(rankA) },
    });
    const encB = encodePostDescription(b.cleanDescription, {
      ...b.meta,
      specs: { ...(b.meta.specs || {}), Posición: String(rankB) },
    });

    await Promise.all([
      supabase.from('posts').update({ description: encA }).eq('id', a.id),
      supabase.from('posts').update({ description: encB }).eq('id', b.id),
    ]);
    onRefreshPosts();
  };

  const handleDelete = async (item: ParsedPost) => {
    if (!isAdmin) return;
    await supabase.from('posts').update({ status: 'removed' }).eq('id', item.id);
    if (activeCineId === item.id) setActiveCineId(null);
    if (activeTrackId === item.id) {
      setActiveTrackId(null);
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    }
    onRefreshPosts();
  };

  const handleSelectTrack = (track: ParsedPost) => {
    setAudioError(null);
    const url = track.meta.specs?.['URL'] || '';
    const ytId = extractYouTubeId(url);
    if (activeTrackId === track.id && !ytId && audioRef.current) {
      if (isPlayingAudio) {
        audioRef.current.pause();
        setIsPlayingAudio(false);
        onMediaOwnerChange?.(null);
      } else {
        if (activeMediaOwner === 'radio' || activeMediaOwner === 'cinehoy') {
          onMediaConflict?.(
            activeMediaOwner === 'radio' ? 'la emisora' : 'CineHoy',
            'TocadiscosHoy'
          );
          return;
        }
        audioRef.current.muted = globalMuted || audioMuted;
        audioRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
        void audioRef.current
          .play()
          .then(() => {
            setIsPlayingAudio(true);
            onMediaOwnerChange?.('tocadisco');
          })
          .catch(() => setAudioError('No se pudo reproducir este enlace de audio.'));
      }
      return;
    }
    if (activeMediaOwner === 'radio' || activeMediaOwner === 'cinehoy') {
      onMediaConflict?.(
        activeMediaOwner === 'radio' ? 'la emisora' : 'CineHoy',
        'TocadiscosHoy'
      );
      return;
    }
    setActiveTrackId(track.id);
    if (!ytId && isSafeHttpUrl(url)) {
      setTimeout(() => {
        if (!audioRef.current) return;
        audioRef.current.src = url;
        audioRef.current.muted = globalMuted || audioMuted;
        audioRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
        void audioRef.current
          .play()
          .then(() => {
            setIsPlayingAudio(true);
            onMediaOwnerChange?.('tocadisco');
          })
          .catch(() => {
            setIsPlayingAudio(false);
            setAudioError('Pulsa de nuevo Play o revisa que el enlace sea audio directo (MP3/stream).');
          });
      }, 40);
    } else {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
      onMediaOwnerChange?.(ytId ? 'tocadisco' : null);
    }
  };

  const handleNextPrevTrack = (dir: -1 | 1) => {
    if (musicItems.length === 0) return;
    const idx = Math.max(0, musicItems.findIndex((t) => t.id === activeTrack?.id));
    const nextIdx = (idx + dir + musicItems.length) % musicItems.length;
    handleSelectTrack(musicItems[nextIdx]);
  };

  const handleSendMovieRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!requestText.trim()) return;
    setSendingRequest(true);
    const encoded = encodePostDescription(requestText.trim(), {
      authorName: profile?.display_name || 'Vecino de La Cruz',
      authorAvatar: profile?.avatar_url || undefined,
    });
    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'cinehoy_pedidos',
      title: `Sugerencia: ${requestText.trim().slice(0, 60)}`,
      description: encoded,
      price: null,
      contact: '',
      zone: profile?.zone || 'La Cruz',
    });
    setSendingRequest(false);
    if (!error) {
      setRequestText('');
      setFeedback({ text: '¡Sugerencia enviada! El Gestor Total verá qué película pide la comunidad.' });
      onRefreshPosts();
    }
  };

  return (
    <div className="space-y-5 pb-20">
      <audio
        ref={audioRef}
        onEnded={() => handleNextPrevTrack(1)}
        onError={() => {
          setIsPlayingAudio(false);
          setAudioError('No se pudo cargar el archivo o enlace de audio.');
        }}
      />

      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-br from-[#0b1724] via-[#132535] to-[#0d3b20] border border-[#16b84e]/40 p-5 sm:p-6 text-white shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onBack}
              className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 flex items-center justify-center shrink-0 cursor-pointer"
              aria-label="Volver al inicio"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <div className="w-12 h-12 rounded-2xl bg-[#ef3340]/15 border border-[#ef3340]/50 text-[#ff5a66] flex items-center justify-center shrink-0">
              {tab === 'cinehoy' ? <Film className="w-6 h-6" /> : <Disc3 className="w-6 h-6" />}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h1 className="font-display text-xl sm:text-2xl font-extrabold truncate">
                  Vértice Box
                </h1>
                <HelpTip
                  side="bottom"
                  title="¿Cómo funciona Vértice Box?"
                  text="Aquí encuentras el Top 10 de CineHoy y el Top 100 de TocadiscosHoy. Solo el Gestor Total sube o edita el contenido; la comunidad reproduce con Play y sugiere películas en los comentarios."
                />
              </div>
              <p className="text-xs sm:text-sm text-emerald-100/85 truncate">
                {tab === 'cinehoy'
                  ? 'Cine Vértice · CineHoy — Top 10 exclusivo con horarios y tráilers'
                  : 'Vértice Tocadisco · TocadiscosHoy — Top 100 discos en tabla'}
              </p>
            </div>
          </div>

          {isAdmin && (
            <button
              type="button"
              onClick={() => {
                if (showForm) {
                  setShowForm(false);
                  setEditingPostId(null);
                } else {
                  resetForm();
                  setShowForm(true);
                }
                setFeedback(null);
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs sm:text-sm font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
              <span>
                {showForm
                  ? 'Cerrar'
                  : tab === 'cinehoy'
                    ? 'Subir película / tráiler'
                    : 'Agregar disco al Top 100'}
              </span>
            </button>
          )}
        </div>

        {/* Dual Tabs */}
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setTab('cinehoy');
              setShowForm(false);
              setEditingPostId(null);
              setFeedback(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              tab === 'cinehoy'
                ? 'bg-[#ef3340] text-white border-white shadow-md'
                : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
            }`}
          >
            <Film className="w-4 h-4 shrink-0" />
            <span className="truncate">CineHoy · Top 10</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('tocadisco');
              setShowForm(false);
              setEditingPostId(null);
              setFeedback(null);
            }}
            className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
              tab === 'tocadisco'
                ? 'bg-[#16b84e] text-white border-emerald-200 shadow-md'
                : 'bg-white/10 text-white border-white/15 hover:bg-white/15'
            }`}
          >
            <Disc3 className="w-4 h-4 shrink-0" />
            <span className="truncate">TocadiscosHoy · Top 100</span>
          </button>
        </div>
      </div>

      {/* Feedback Banner */}
      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-bold border ${
            feedback.isError
              ? 'bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300 border-red-200 dark:border-red-800'
              : 'bg-emerald-50 dark:bg-emerald-950/40 text-[#0d5c29] dark:text-emerald-200 border-[#16b84e]/40'
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Gestor Total Exclusive Editable Heading */}
      <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {isAdmin ? (
            <input
              type="text"
              value={tab === 'cinehoy' ? cineHeadlineDraft : musicHeadlineDraft}
              onChange={(e) =>
                tab === 'cinehoy'
                  ? setCineHeadlineDraft(e.target.value)
                  : setMusicHeadlineDraft(e.target.value)
              }
              placeholder={
                tab === 'cinehoy'
                  ? 'Ej: Ciclo especial de la semana'
                  : 'Ej: Música programada para hoy'
              }
              className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white"
            />
          ) : (
            <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white truncate">
              {tab === 'cinehoy'
                ? visualSettings.cineHoyHeadline || 'Top 10 Películas y Tráilers'
                : visualSettings.tocadiscoHeadline || 'Top 100 Discos de la Semana'}
            </h2>
          )}
          <HelpTip
            title={tab === 'cinehoy' ? 'Cartelera Top 10' : 'Título musical del Top 100'}
            text={
              tab === 'cinehoy'
                ? 'Solo el Gestor Total puede publicar hasta 10 películas o tráilers y programar el día y horario. Todo estreno aparece como aviso importante en el inicio.'
                : 'Solo el Gestor Total define qué tipo de música suena hoy y administra la lista numerada del 1 al 100.'
            }
          />
        </div>
        {isAdmin && (
          <button
            type="button"
            disabled={savingHeadline}
            onClick={handleSaveHeadline}
            className="min-h-[40px] px-4 rounded-xl bg-slate-900 dark:bg-[#ef3340] text-white dark:text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingHeadline ? 'Guardando...' : 'Guardar título'}</span>
          </button>
        )}
      </div>

      {/* Gestor Total Exclusive Upload / Edit Form */}
      {isAdmin && showForm && (
        <form
          onSubmit={handleSaveItem}
          className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/50 p-5 space-y-4 shadow-md"
        >
          <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
            {editingPostId
              ? 'Editar elemento (Gestor Total)'
              : tab === 'cinehoy'
                ? 'Agregar al Top 10 de CineHoy (Gestor Total)'
                : 'Agregar al Top 100 de TocadiscosHoy (Gestor Total)'}
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
              <span>{tab === 'cinehoy' ? 'Nombre de la película o tráiler *' : 'Título de la canción / disco *'}</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tab === 'cinehoy' ? 'Ej: Título de estreno X' : 'Ej: Canción X'}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span>{tab === 'cinehoy' ? 'Posición (1 a 10)' : 'Posición (1 a 100)'}</span>
              <input
                type="number"
                min={1}
                max={tab === 'cinehoy' ? 10 : 100}
                value={rankNum}
                onChange={(e) => setRankNum(Number(e.target.value))}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal tabular-nums"
              />
            </label>

            {tab === 'cinehoy' ? (
              <>
                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Tipo</span>
                  <select
                    value={mediaKind}
                    onChange={(e) => setMediaKind(e.target.value === 'Tráiler' ? 'Tráiler' : 'Película')}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  >
                    <option value="Película">Película</option>
                    <option value="Tráiler">Tráiler</option>
                  </select>
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Día de proyección</span>
                  <input
                    type="text"
                    value={scheduleDay}
                    onChange={(e) => setScheduleDay(e.target.value)}
                    placeholder="Ej: Viernes / Sábado / Hoy"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Horario</span>
                  <input
                    type="text"
                    value={scheduleTime}
                    onChange={(e) => setScheduleTime(e.target.value)}
                    placeholder="Ej: 10:00 PM a 12:00 AM"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>
              </>
            ) : (
              <>
                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Artista / Intérprete</span>
                  <input
                    type="text"
                    value={artist}
                    onChange={(e) => setArtist(e.target.value)}
                    placeholder="Ej: Artista X"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Duración</span>
                  <input
                    type="text"
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                    placeholder="Ej: 03:45"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>
              </>
            )}

            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
              <span>
                {tab === 'cinehoy'
                  ? 'Enlace de YouTube, MP4 o página web (https://...) *'
                  : 'Enlace MP3/stream o YouTube (https://...) *'}
              </span>
              <input
                type="url"
                required
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder="https://..."
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span>{tab === 'cinehoy' ? 'O subir video (máx. 18 MB)' : 'O subir MP3 / audio (máx. 8 MB)'}</span>
              <span className="flex items-center justify-center gap-2 min-h-[42px] px-3 rounded-xl border border-dashed border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/30 text-[#16b84e] text-xs font-extrabold cursor-pointer">
                <Upload className="w-4 h-4" />
                <span>{uploadingFile ? 'Subiendo...' : tab === 'cinehoy' ? 'Cargar video' : 'Cargar MP3'}</span>
                <input
                  type="file"
                  accept={tab === 'cinehoy' ? 'video/*' : 'audio/*,.mp3'}
                  className="hidden"
                  onChange={handleUploadMediaFile}
                  disabled={uploadingFile}
                />
              </span>
            </label>

            {tab === 'cinehoy' && (
              <>
                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                  <span>Portada URL (opcional)</span>
                  <input
                    type="url"
                    value={coverUrl}
                    onChange={(e) => setCoverUrl(e.target.value)}
                    placeholder="https://..."
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>

                <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
                  <span>Nota / sinopsis breve</span>
                  <input
                    type="text"
                    value={synopsis}
                    onChange={(e) => setSynopsis(e.target.value)}
                    placeholder="Descripción o mensaje de la función"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                  />
                </label>
              </>
            )}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPostId(null);
              }}
              className="min-h-[42px] px-4 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving || uploadingFile}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingPostId ? 'Actualizar' : 'Publicar'}
            </button>
          </div>
        </form>
      )}

      {/* ==================== CINEHOY TOP 10 ==================== */}
      {tab === 'cinehoy' && (
        <div className="space-y-5">
          {activeCine ? (
            <section className="rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-xl text-white">
              <div className="relative aspect-video bg-black flex items-center justify-center">
                {activeCineYtId ? (
                  <iframe
                    ref={ytIframeRef}
                    key={activeCineYtId}
                    src={`https://www.youtube.com/embed/${activeCineYtId}?rel=0&enablejsapi=1`}
                    title={activeCine.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                ) : isDirectVideoUrl(activeCineUrl) && isSafeHttpUrl(activeCineUrl) ? (
                  <video
                    ref={videoRef}
                    key={activeCineUrl}
                    src={activeCineUrl}
                    controls
                    muted={globalMuted}
                    onPlay={() => {
                      if (activeMediaOwner === 'radio' || activeMediaOwner === 'tocadisco') {
                        videoRef.current?.pause();
                        onMediaConflict?.(
                          activeMediaOwner === 'radio' ? 'la emisora' : 'TocadiscosHoy',
                          'CineHoy'
                        );
                        return;
                      }
                      onMediaOwnerChange?.('cinehoy');
                    }}
                    onPause={() => {
                      if (activeMediaOwner === 'cinehoy') onMediaOwnerChange?.(null);
                    }}
                    onEnded={() => {
                      if (activeMediaOwner === 'cinehoy') onMediaOwnerChange?.(null);
                    }}
                    className="w-full h-full bg-black"
                  />
                ) : isSafeHttpUrl(activeCineUrl) ? (
                  <div className="text-center p-6 space-y-3">
                    <Film className="w-12 h-12 text-[#ff5a66] mx-auto" />
                    <p className="text-sm text-slate-200">
                      Este enlace proviene de una página externa. Ábrelo directamente para reproducirlo:
                    </p>
                    <a
                      href={activeCineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm"
                    >
                      <ExternalLink className="w-4 h-4" />
                      <span>Reproducir en ventana externa</span>
                    </a>
                  </div>
                ) : (
                  <div className="text-center p-6 text-slate-400 text-sm">Enlace no disponible.</div>
                )}
              </div>
              <div className="p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                    <span className="text-[#ff5a66] uppercase">
                      {activeCine.meta.specs?.['Tipo'] || 'Película'}
                    </span>
                    {(activeCine.meta.specs?.['Día'] || activeCine.meta.specs?.['Horario']) && (
                      <span className="inline-flex items-center gap-1 text-emerald-300">
                        <CalendarClock className="w-3.5 h-3.5" />
                        {[activeCine.meta.specs?.['Día'], activeCine.meta.specs?.['Horario']]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    )}
                  </div>
                  <h3 className="font-display font-extrabold text-lg sm:text-xl truncate">
                    {activeCine.title}
                  </h3>
                  <p className="text-xs text-slate-300">{activeCine.cleanDescription}</p>
                </div>
                {isSafeHttpUrl(activeCineUrl) && !activeCineYtId && !isDirectVideoUrl(activeCineUrl) && (
                  <a
                    href={activeCineUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[40px] px-4 rounded-xl bg-[#ef3340] text-white font-extrabold text-xs inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Abrir enlace</span>
                  </a>
                )}
              </div>
            </section>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
              <Film className="w-11 h-11 text-red-500 mx-auto" />
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                {isAdmin
                  ? 'Aún no has cargado películas en el Top 10'
                  : 'Próxima función por anunciar en CineHoy'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {isAdmin
                  ? 'Pulsa "Subir película / tráiler" para publicar la #1 y mostrarla como aviso importante en el inicio.'
                  : 'Deja abajo qué película te gustaría ver en la próxima programación.'}
              </p>
            </div>
          )}

          {/* Top 10 List */}
          {cineItems.length > 0 && (
            <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  Top 10 · Cartelera ({cineItems.length}/10)
                </h3>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {cineItems.map((item, idx) => {
                  const isActive = activeCine?.id === item.id;
                  const kind = item.meta.specs?.['Tipo'] || 'Película';
                  const schedule = [item.meta.specs?.['Día'], item.meta.specs?.['Horario']]
                    .filter(Boolean)
                    .join(' · ');
                  return (
                    <div
                      key={item.id}
                      className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                        isActive ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : ''
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0 flex-1">
                        <span
                          className={`w-8 h-8 rounded-lg font-mono text-xs font-black flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-[#ef3340] text-white'
                              : idx === 1
                                ? 'bg-slate-200 text-slate-950'
                                : idx === 2
                                  ? 'bg-red-700 text-white'
                                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                            {item.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {kind}
                            {schedule ? ` · ${schedule}` : ''}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            if (activeMediaOwner === 'radio' || activeMediaOwner === 'tocadisco') {
                              onMediaConflict?.(
                                activeMediaOwner === 'radio' ? 'la emisora' : 'TocadiscosHoy',
                                'CineHoy'
                              );
                              return;
                            }
                            setActiveCineId(item.id);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="min-h-[36px] px-3.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play</span>
                        </button>
                        {isAdmin && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReorder(cineItems, idx, -1)}
                              disabled={idx === 0}
                              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                              aria-label="Subir posición"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleReorder(cineItems, idx, 1)}
                              disabled={idx === cineItems.length - 1}
                              className="w-8 h-8 rounded-lg bg-slate-100 dark:bg-slate-800 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                              aria-label="Bajar posición"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditForm(item, idx + 1)}
                              className="w-8 h-8 rounded-lg bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-[#ff5a66] flex items-center justify-center cursor-pointer"
                              aria-label="Editar"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(item)}
                              className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                              aria-label="Eliminar"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          )}

          {/* Community Movie Requests / Comments */}
          <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#16b84e]" />
              <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                ¿Qué película quieres ver? (Comentarios)
              </h3>
              <HelpTip
                title="Sugerencias de películas"
                text="Escribe aquí el nombre de la película o tráiler que te gustaría ver en la próxima cartelera del Gestor Total."
              />
            </div>

            <form onSubmit={handleSendMovieRequest} className="flex gap-2">
              <input
                type="text"
                maxLength={220}
                value={requestText}
                onChange={(e) => setRequestText(e.target.value)}
                placeholder="Escribe qué película o saga quieres ver..."
                className="flex-1 min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="submit"
                disabled={sendingRequest || !requestText.trim()}
                className="min-h-[42px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Enviar</span>
              </button>
            </form>

            {movieRequests.length === 0 ? (
              <p className="text-xs text-slate-500">Sé el primero en sugerir una película.</p>
            ) : (
              <div className="space-y-2 max-h-60 overflow-y-auto">
                {movieRequests.map((req) => (
                  <div
                    key={req.id}
                    className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3 py-2 flex items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-bold text-slate-900 dark:text-white">
                        {req.meta.authorName || 'Usuario'}{' '}
                        <span className="font-normal text-[10px] text-slate-400">
                          · {new Date(req.created_at).toLocaleDateString('es-CO')}
                        </span>
                      </p>
                      <p className="text-slate-700 dark:text-slate-300">{req.cleanDescription}</p>
                    </div>
                    {isAdmin && (
                      <button
                        type="button"
                        onClick={() => handleDelete(req)}
                        className="text-red-500 hover:text-red-400 p-1 cursor-pointer shrink-0"
                        aria-label="Eliminar comentario"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* ==================== TOCADISCOSHOY TOP 100 (EXCEL TABLE) ==================== */}
      {tab === 'tocadisco' && (
        <div className="space-y-4">
          {activeTrack && (
            <section className="rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#132920] to-[#052e16] border border-[#16b84e]/45 p-5 text-white shadow-xl space-y-4">
              <div className="flex flex-col sm:flex-row items-center gap-4">
                <div
                  className={`w-24 h-24 rounded-full bg-gradient-to-br from-slate-900 via-black to-slate-800 border-4 border-slate-700 shadow-2xl flex items-center justify-center shrink-0 ${
                    isPlayingAudio ? 'animate-spin' : ''
                  }`}
                  style={{ animationDuration: '5s' }}
                >
                  <div className="w-10 h-10 rounded-full bg-gradient-to-br from-[#16b84e] to-[#ef3340] flex items-center justify-center border-2 border-slate-900">
                    <div className="w-2.5 h-2.5 rounded-full bg-slate-950" />
                  </div>
                </div>
                <div className="flex-1 min-w-0 text-center sm:text-left space-y-2">
                  <p className="text-[11px] font-black uppercase text-[#ff5a66]">
                    Reproduciendo · {activeTrack.meta.specs?.['Artista'] || 'Por definir'}
                  </p>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold truncate">
                    {activeTrack.title}
                  </h3>
                  <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2">
                    <button
                      type="button"
                      onClick={() => handleNextPrevTrack(-1)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      aria-label="Anterior"
                    >
                      <SkipBack className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleSelectTrack(activeTrack)}
                      className="min-h-[40px] px-5 rounded-full bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {isPlayingAudio ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                      <span>{isPlayingAudio ? 'Pausar' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleNextPrevTrack(1)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      aria-label="Siguiente"
                    >
                      <SkipForward className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setAudioMuted((m) => !m)}
                      className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                      aria-label="Silenciar"
                    >
                      {audioMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
                    </button>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.05}
                      value={audioMuted ? 0 : audioVolume}
                      onChange={(e) => {
                        setAudioMuted(false);
                        setAudioVolume(Number(e.target.value));
                      }}
                      className="w-20 accent-[#ef3340] cursor-pointer"
                      aria-label="Volumen"
                    />
                  </div>
                  {audioError && <p className="text-xs text-red-300 font-semibold">{audioError}</p>}
                </div>
              </div>

              {activeTrackYtId && (
                <div className="aspect-video max-w-xl mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black">
                  <iframe
                    key={activeTrackYtId}
                    src={`https://www.youtube.com/embed/${activeTrackYtId}?rel=0`}
                    title={activeTrack.title}
                    className="w-full h-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                    allowFullScreen
                  />
                </div>
              )}
            </section>
          )}

          {/* Excel-Style Top 100 Table */}
          <section className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-300 dark:border-slate-700 overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-700 flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <span>Tabla Top 100 Discos ({musicItems.length}/100 cargados)</span>
              <span className="text-[11px] font-normal text-slate-500">
                {isAdmin ? 'Modo edición Gestor Total' : 'Solo reproducción'}
              </span>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs sm:text-sm">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-800/80 border-b border-slate-300 dark:border-slate-700 text-[11px] uppercase tracking-wider text-slate-600 dark:text-slate-300">
                    <th className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 w-12 text-center">#</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700">Título / Disco</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700">Artista</th>
                    <th className="py-2.5 px-3 border-r border-slate-200 dark:border-slate-700 w-20 text-center">Tiempo</th>
                    <th className="py-2.5 px-3 w-24 text-center">Play</th>
                    {isAdmin && <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700 w-36 text-center">Gestor</th>}
                  </tr>
                </thead>
                <tbody>
                  {musicItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isAdmin ? 6 : 5}
                        className="py-10 px-4 text-center text-slate-500 dark:text-slate-400 text-xs"
                      >
                        {isAdmin
                          ? 'Aún no hay discos en el Top 100. Pulsa "Agregar disco al Top 100" para subir un MP3 o pegar un enlace.'
                          : 'El Gestor Total aún no ha cargado la programación del Top 100.'}
                      </td>
                    </tr>
                  ) : (
                    musicItems.map((track, idx) => {
                      const isActive = activeTrack?.id === track.id;
                      return (
                        <tr
                          key={track.id}
                          className={`border-b border-slate-200 dark:border-slate-800 ${
                            isActive
                              ? 'bg-emerald-50/90 dark:bg-emerald-950/35'
                              : idx % 2 === 0
                                ? 'bg-white dark:bg-[#161f27]'
                                : 'bg-slate-50/60 dark:bg-slate-900/35'
                          }`}
                        >
                          <td className="py-2 px-3 border-r border-slate-200 dark:border-slate-800 font-mono font-black text-center tabular-nums text-slate-700 dark:text-slate-200">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-200 dark:border-slate-800 font-semibold text-slate-900 dark:text-white">
                            {track.title}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300">
                            {track.meta.specs?.['Artista'] || 'Por definir'}
                          </td>
                          <td className="py-2 px-3 border-r border-slate-200 dark:border-slate-800 text-center font-mono text-xs text-slate-500 tabular-nums">
                            {track.meta.specs?.['Duración'] || '--:--'}
                          </td>
                          <td className="py-2 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => handleSelectTrack(track)}
                              className="min-h-[32px] px-3 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {isActive && isPlayingAudio ? (
                                <Pause className="w-3 h-3 fill-current" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              <span>{isActive && isPlayingAudio ? 'Pausa' : 'Play'}</span>
                            </button>
                          </td>
                          {isAdmin && (
                            <td className="py-2 px-2 border-l border-slate-200 dark:border-slate-800">
                              <div className="flex items-center justify-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleReorder(musicItems, idx, -1)}
                                  disabled={idx === 0}
                                  className="w-7 h-7 rounded bg-slate-200 dark:bg-slate-800 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  aria-label="Subir"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleReorder(musicItems, idx, 1)}
                                  disabled={idx === musicItems.length - 1}
                                  className="w-7 h-7 rounded bg-slate-200 dark:bg-slate-800 disabled:opacity-30 flex items-center justify-center cursor-pointer"
                                  aria-label="Bajar"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditForm(track, idx + 1)}
                                  className="w-7 h-7 rounded bg-red-100 dark:bg-red-950/50 text-red-700 dark:text-[#ff5a66] flex items-center justify-center cursor-pointer"
                                  aria-label="Editar"
                                >
                                  <Pencil className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(track)}
                                  className="w-7 h-7 rounded bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                                  aria-label="Eliminar"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </td>
                          )}
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
