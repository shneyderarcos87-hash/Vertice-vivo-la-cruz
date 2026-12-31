import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  CalendarClock,
  Clapperboard,
  Disc3,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  Film,
  FolderHeart,
  Layers,
  Lock,
  MessageSquare,
  Music2,
  Pause,
  Pencil,
  Play,
  Plus,
  Save,
  Send,
  ShieldCheck,
  SkipBack,
  SkipForward,
  Trash2,
  Volume2,
  VolumeX,
  WifiOff,
  X,
} from 'lucide-react';
import {
  getOfflineAudioMetaList,
  getOfflineAudioObjectUrl,
  isAudioSavedOffline,
  OfflineAudioMeta,
  removeAudioOffline,
  saveAudioOffline,
} from '../lib/offlineAudio';
import {
  notifyError,
  notifyInfo,
  notifySuccess,
  notifyWarning,
  showAppPopup,
} from '../lib/appNotice';
import {
  loadLocalPersonalRocola,
  PersonalRocolaTrack,
  PersonalTrackKind,
  savePersonalRocolaToAccount,
  syncPersonalRocolaFromAccount,
} from '../lib/personalRocola';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { supabase } from '../lib/supabase';
import { AppVisualSettings, ParsedPost, ProfileRecord } from '../types';
import { HelpTip } from './HelpTip';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { recordAuditEvent } from '../lib/auditLog';

export type VerticeBoxTab = 'cinehoy' | 'tocadisco';

interface VerticeBoxViewProps {
  initialTab?: VerticeBoxTab;
  visualSettings: AppVisualSettings;
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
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
      for (const seg of ['embed', 'shorts', 'live', 'v']) {
        const idx = parts.indexOf(seg);
        if (idx >= 0 && parts[idx + 1] && /^[a-zA-Z0-9_-]{6,15}$/.test(parts[idx + 1])) {
          return parts[idx + 1];
        }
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

interface CineEmbedInfo {
  mode: 'video' | 'iframe' | 'none';
  src: string;
  youtubeId: string | null;
  providerLabel: string;
  isGenericExternal: boolean;
}

function getYtOriginParam(): string {
  try {
    if (typeof window !== 'undefined' && window.location?.origin?.startsWith('http')) {
      return `&origin=${encodeURIComponent(window.location.origin)}`;
    }
  } catch {
    // ignore
  }
  return '';
}

function resolveCineEmbed(rawUrl: string, autoplay: boolean): CineEmbedInfo {
  const cleaned = (rawUrl || '').trim();
  if (!cleaned || !isSafeHttpUrl(cleaned)) {
    return { mode: 'none', src: '', youtubeId: null, providerLabel: '', isGenericExternal: false };
  }

  // YouTube (watch, youtu.be, shorts, live, embed)
  const ytId = extractYouTubeId(cleaned);
  if (ytId) {
    return {
      mode: 'iframe',
      src: `https://www.youtube.com/embed/${ytId}?rel=0&enablejsapi=1&playsinline=1${getYtOriginParam()}${autoplay ? '&autoplay=1' : ''}`,
      youtubeId: ytId,
      providerLabel: 'YouTube',
      isGenericExternal: false,
    };
  }

  // Direct video file (.mp4, .webm, .mov, .m4v, .ogg)
  if (isDirectVideoUrl(cleaned)) {
    return {
      mode: 'video',
      src: cleaned,
      youtubeId: null,
      providerLabel: 'Video directo',
      isGenericExternal: false,
    };
  }

  try {
    const u = new URL(cleaned);
    const host = u.hostname.toLowerCase().replace(/^www\./, '');
    const p = u.pathname;

    // Dropbox direct raw stream
    if (host.includes('dropbox.com')) {
      const raw = new URL(cleaned);
      raw.searchParams.delete('dl');
      raw.searchParams.set('raw', '1');
      if (isDirectVideoUrl(p)) {
        return {
          mode: 'video',
          src: raw.toString(),
          youtubeId: null,
          providerLabel: 'Dropbox Video',
          isGenericExternal: false,
        };
      }
      return {
        mode: 'iframe',
        src: raw.toString(),
        youtubeId: null,
        providerLabel: 'Dropbox',
        isGenericExternal: false,
      };
    }

    // Google Drive (/file/d/<ID>/view or ?id=<ID>)
    if (host.includes('drive.google.com')) {
      const m = p.match(/\/file\/d\/([^/]+)/);
      const id = m?.[1] || u.searchParams.get('id');
      if (id) {
        return {
          mode: 'iframe',
          src: `https://drive.google.com/file/d/${id}/preview`,
          youtubeId: null,
          providerLabel: 'Google Drive',
          isGenericExternal: false,
        };
      }
    }

    // Vimeo
    if (host === 'vimeo.com' || host === 'player.vimeo.com') {
      const m = p.match(/\/(?:video\/)?(\d+)/);
      if (m?.[1]) {
        return {
          mode: 'iframe',
          src: `https://player.vimeo.com/video/${m[1]}${autoplay ? '?autoplay=1' : ''}`,
          youtubeId: null,
          providerLabel: 'Vimeo',
          isGenericExternal: false,
        };
      }
    }

    // Dailymotion
    if (host.includes('dailymotion.com') || host === 'dai.ly') {
      const m =
        host === 'dai.ly'
          ? p.match(/^\/([a-zA-Z0-9]+)/)
          : p.match(/\/(?:video|embed\/video)\/([a-zA-Z0-9]+)/);
      if (m?.[1]) {
        return {
          mode: 'iframe',
          src: `https://www.dailymotion.com/embed/video/${m[1]}${autoplay ? '?autoplay=1' : ''}`,
          youtubeId: null,
          providerLabel: 'Dailymotion',
          isGenericExternal: false,
        };
      }
    }

    // Internet Archive (archive.org/details/<id>)
    if (host.includes('archive.org')) {
      const m = p.match(/\/(?:details|embed|download)\/([^/?#]+)/);
      if (m?.[1]) {
        return {
          mode: 'iframe',
          src: `https://archive.org/embed/${m[1]}`,
          youtubeId: null,
          providerLabel: 'Archive.org',
          isGenericExternal: false,
        };
      }
    }

    // OK.ru / Odnoklassniki
    if (host.includes('ok.ru') || host.includes('odnoklassniki.ru')) {
      const m = p.match(/\/(?:video|videoembed)\/(\d+)/);
      if (m?.[1]) {
        return {
          mode: 'iframe',
          src: `https://ok.ru/videoembed/${m[1]}${autoplay ? '?autoplay=1' : ''}`,
          youtubeId: null,
          providerLabel: 'OK.ru',
          isGenericExternal: false,
        };
      }
    }

    // MEGA
    if (host === 'mega.nz' || host === 'mega.co.nz') {
      if (p.startsWith('/file/')) {
        return {
          mode: 'iframe',
          src: `https://mega.nz/embed/${p.slice('/file/'.length)}${u.hash}`,
          youtubeId: null,
          providerLabel: 'MEGA',
          isGenericExternal: false,
        };
      }
      if (u.hash.startsWith('#!')) {
        return {
          mode: 'iframe',
          src: `https://mega.nz/embed#!${u.hash.slice(2)}`,
          youtubeId: null,
          providerLabel: 'MEGA',
          isGenericExternal: false,
        };
      }
    }

    // Facebook Video
    if (host.includes('facebook.com') || host === 'fb.watch') {
      return {
        mode: 'iframe',
        src: `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(cleaned)}&show_text=false&width=1280`,
        youtubeId: null,
        providerLabel: 'Facebook Video',
        isGenericExternal: false,
      };
    }

    // TikTok Video
    if (host.includes('tiktok.com')) {
      const m = p.match(/\/video\/(\d+)/);
      if (m?.[1]) {
        return {
          mode: 'iframe',
          src: `https://www.tiktok.com/embed/v2/${m[1]}`,
          youtubeId: null,
          providerLabel: 'TikTok',
          isGenericExternal: false,
        };
      }
    }

    // Generic external streaming/movie site (Streamtape, Dood, Filemoon, Cuevana, etc.):
    // Embed directly in-app so users always try playback inside Vértice Vivo first.
    return {
      mode: 'iframe',
      src: cleaned,
      youtubeId: null,
      providerLabel: host,
      isGenericExternal: true,
    };
  } catch {
    return { mode: 'none', src: '', youtubeId: null, providerLabel: '', isGenericExternal: false };
  }
}

function sendYtCommand(
  iframe: HTMLIFrameElement | null | undefined,
  func: string,
  args: Array<string | number | boolean> = []
) {
  try {
    iframe?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args }),
      '*'
    );
  } catch {
    // ignore cross-origin postMessage errors
  }
}

function applyYtAudioSettings(
  iframe: HTMLIFrameElement | null | undefined,
  volume01: number,
  muted: boolean
) {
  if (!iframe) return;
  const pct = Math.max(0, Math.min(100, Math.round(volume01 * 100)));
  sendYtCommand(iframe, 'setVolume', [muted ? 0 : pct]);
  sendYtCommand(iframe, muted ? 'mute' : 'unMute', []);
}

function getRankOf(post: ParsedPost, fallbackIdx: number): number {
  const raw = Number(post.meta.specs?.['Posición'] || '');
  return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : fallbackIdx + 1;
}

const CINE_GENRES = [
  'Acción',
  'Comedia',
  'Drama',
  'Terror',
  'Navidad',
  'Zombies',
  'Thrillers psicológicos',
  'Mentes',
  'Gore',
  'Ciencia ficción',
  'Animación',
  'Romance',
  'Documental',
  'Suspenso',
  'Aventura',
  'Familia',
  'Clásicos',
] as const;

function splitTags(raw?: string): string[] {
  if (!raw) return [];
  return Array.from(
    new Set(
      raw
        .split(/[,;|/]+/)
        .map((s) => s.trim())
        .filter(Boolean)
    )
  );
}

function getMovieGenres(post: ParsedPost): string[] {
  const multi = splitTags(post.meta.specs?.['Géneros']);
  const single = splitTags(post.meta.specs?.['Género']);
  const all = Array.from(new Set([...multi, ...single]));
  return all.length > 0 ? all : ['Acción'];
}

function getMovieSubgenres(post: ParsedPost): string[] {
  return splitTags(post.meta.specs?.['Subgéneros']);
}

function getMovieSaga(post: ParsedPost): string {
  return (post.meta.specs?.['Saga'] || '').trim();
}

function getMovieSagaPart(post: ParsedPost): string {
  return (post.meta.specs?.['Parte'] || '').trim();
}

function formatBytesShort(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Enlace';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const VerticeBoxView: React.FC<VerticeBoxViewProps> = ({
  initialTab = 'cinehoy',
  visualSettings,
  posts,
  currentUserId,
  profile,
  isGuest,
  isAdmin = false,
  isSuperAdmin = false,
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
  const [cineSubTab, setCineSubTab] = useState<'peliculas' | 'trailers'>('peliculas');
  const [selectedGenre, setSelectedGenre] = useState<string>('Todos');
  const [selectedSaga, setSelectedSaga] = useState<string>('Todas');
  const [movieGenre, setMovieGenre] = useState<string>(CINE_GENRES[0]);
  const [movieGenres, setMovieGenres] = useState<string[]>([CINE_GENRES[0]]);
  const [movieSubgenres, setMovieSubgenres] = useState<string>('');
  const [movieSaga, setMovieSaga] = useState<string>('');
  const [movieSagaPart, setMovieSagaPart] = useState<string>('');
  const [adShieldOn, setAdShieldOn] = useState<boolean>(true);
  const [externalStartedId, setExternalStartedId] = useState<string | null>(null);
  const [customGenres, setCustomGenres] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('vv_custom_cine_genres_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [newGenreInput, setNewGenreInput] = useState('');
  const [offlineMsg, setOfflineMsg] = useState<string | null>(null);
  const [offlineList, setOfflineList] = useState<OfflineAudioMeta[]>(() =>
    getOfflineAudioMetaList()
  );
  const [savingOfflineId, setSavingOfflineId] = useState<string | null>(null);
  const [activeSavedUrl, setActiveSavedUrl] = useState<string | null>(null);
  const allGenres = useMemo(
    () => Array.from(new Set([...CINE_GENRES, ...customGenres])),
    [customGenres]
  );
  const handleAddCustomGenre = () => {
    const clean = newGenreInput.trim();
    if (!clean) return;
    if (!allGenres.includes(clean)) {
      const next = [...customGenres, clean];
      setCustomGenres(next);
      try {
        localStorage.setItem('vv_custom_cine_genres_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
    }
    setMovieGenre(clean);
    setMovieGenres((prev) => (prev.includes(clean) ? prev : [...prev, clean]));
    setNewGenreInput('');
    notifySuccess('Género agregado', `"${clean}" ya está disponible para clasificar tus películas.`);
  };
  const toggleMovieGenre = (g: string) => {
    setMovieGenres((prev) => {
      if (prev.includes(g)) {
        const next = prev.filter((x) => x !== g);
        return next.length > 0 ? next : [g];
      }
      return [...prev, g];
    });
    setMovieGenre(g);
  };
  const [musicSubTab, setMusicSubTab] = useState<'mp3' | 'saved' | 'personal'>('mp3');
  const [audioOnlyRocola, setAudioOnlyRocola] = useState(false);
  const [audioOnlyPersonal, setAudioOnlyPersonal] = useState(false);
  const [activeCineId, setActiveCineId] = useState<string | null>(null);
  const [activeTrackId, setActiveTrackId] = useState<string | null>(null);
  const [activePersonalId, setActivePersonalId] = useState<string | null>(null);
  const [cinePlayNonce, setCinePlayNonce] = useState(0);
  const [trackPlayNonce, setTrackPlayNonce] = useState(0);
  const [personalPlayNonce, setPersonalPlayNonce] = useState(0);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);
  const [audioMuted, setAudioMuted] = useState(false);
  const [audioVolume, setAudioVolume] = useState(0.8);
  const [audioError, setAudioError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const trackVideoRef = useRef<HTMLVideoElement | null>(null);
  const personalVideoRef = useRef<HTMLVideoElement | null>(null);
  const ytIframeRef = useRef<HTMLIFrameElement | null>(null);
  const trackYtIframeRef = useRef<HTMLIFrameElement | null>(null);
  const personalYtIframeRef = useRef<HTMLIFrameElement | null>(null);

  // Private per-user Mi rocola personalizada state
  const [personalTracks, setPersonalTracks] = useState<PersonalRocolaTrack[]>(() =>
    loadLocalPersonalRocola(currentUserId)
  );
  const [pTitle, setPTitle] = useState('');
  const [pArtist, setPArtist] = useState('');
  const [pUrl, setPUrl] = useState('');
  const [pKind, setPKind] = useState<PersonalTrackKind>('mp3');
  const [pSaving, setPSaving] = useState(false);
  const [pFeedback, setPFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  useEffect(() => {
    let alive = true;
    if (!currentUserId || isGuest) {
      setPersonalTracks([]);
      return;
    }
    setPersonalTracks(loadLocalPersonalRocola(currentUserId));
    void syncPersonalRocolaFromAccount(currentUserId).then((loaded) => {
      if (alive) setPersonalTracks(loaded);
    });
    return () => {
      alive = false;
    };
  }, [currentUserId, isGuest]);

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
  const [musicFormat, setMusicFormat] = useState<'MP3' | 'Video'>('MP3');
  const [scheduleDay, setScheduleDay] = useState('');
  const [scheduleTime, setScheduleTime] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [coverUrl, setCoverUrl] = useState('');
  const [duration, setDuration] = useState('');
  const [synopsis, setSynopsis] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  // User movie suggestion comment
  const [requestText, setRequestText] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  // In-app delete confirmation modal
  const [pendingDelete, setPendingDelete] = useState<
    | { kind: 'post'; item: ParsedPost; label: string }
    | { kind: 'personal'; id: string; label: string }
    | null
  >(null);
  const [deletingBusy, setDeletingBusy] = useState(false);

  const canDeleteItem = (item: ParsedPost): boolean =>
    Boolean(isSuperAdmin || (currentUserId && item.owner_id === currentUserId));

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
    const mutedAll = globalMuted || audioMuted;
    const effVol = mutedAll ? 0 : Math.max(0, Math.min(1, audioVolume));
    if (audioRef.current) {
      audioRef.current.muted = mutedAll;
      audioRef.current.volume = effVol;
    }
    if (videoRef.current) {
      videoRef.current.muted = globalMuted;
      videoRef.current.volume = globalMuted ? 0 : Math.max(0, Math.min(1, audioVolume));
    }
    if (trackVideoRef.current) {
      trackVideoRef.current.muted = mutedAll;
      trackVideoRef.current.volume = effVol;
    }
    if (personalVideoRef.current) {
      personalVideoRef.current.muted = mutedAll;
      personalVideoRef.current.volume = effVol;
    }
    applyYtAudioSettings(trackYtIframeRef.current, audioVolume, mutedAll);
    applyYtAudioSettings(personalYtIframeRef.current, audioVolume, mutedAll);
    applyYtAudioSettings(ytIframeRef.current, audioVolume, globalMuted);
  }, [audioVolume, audioMuted, globalMuted]);

  // Pause movies & music automatically when leaving tab/app or unmounting this screen
  useEffect(() => {
    const pauseAllMedia = () => {
      if (videoRef.current && !videoRef.current.paused) {
        videoRef.current.pause();
      }
      if (trackVideoRef.current && !trackVideoRef.current.paused) {
        trackVideoRef.current.pause();
      }
      if (personalVideoRef.current && !personalVideoRef.current.paused) {
        personalVideoRef.current.pause();
      }
      sendYtCommand(ytIframeRef.current, 'pauseVideo');
      sendYtCommand(trackYtIframeRef.current, 'pauseVideo');
      sendYtCommand(personalYtIframeRef.current, 'pauseVideo');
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

  const canManage = Boolean(isAdmin || isSuperAdmin);

  const allMoviePosts = useMemo(() => {
    return posts
      .filter((p) => p.category === 'cinehoy' && p.status !== 'removed' && p.meta.specs?.['Tipo'] !== 'Tráiler')
      .map((p, i) => ({ post: p, rank: getRankOf(p, i) }))
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
      .map((x) => x.post);
  }, [posts]);

  const allSagas = useMemo(() => {
    const set = new Set<string>();
    allMoviePosts.forEach((p) => {
      const s = getMovieSaga(p);
      if (s) set.add(s);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'es'));
  }, [allMoviePosts]);

  const movieItems = useMemo(() => {
    return allMoviePosts.filter((p) => {
      if (selectedSaga !== 'Todas' && getMovieSaga(p).toLowerCase() !== selectedSaga.toLowerCase()) {
        return false;
      }
      if (selectedGenre === 'Todos') return true;
      const gList = getMovieGenres(p).map((g) => g.toLowerCase());
      const subList = getMovieSubgenres(p).map((g) => g.toLowerCase());
      const needle = selectedGenre.toLowerCase();
      return gList.includes(needle) || subList.includes(needle);
    });
  }, [allMoviePosts, selectedGenre, selectedSaga]);

  const trailerItems = useMemo(() => {
    return posts
      .filter((p) => p.category === 'cinehoy' && p.status !== 'removed' && p.meta.specs?.['Tipo'] === 'Tráiler')
      .map((p, i) => ({ post: p, rank: getRankOf(p, i) }))
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
      .map((x) => x.post);
  }, [posts]);

  const cineItems = cineSubTab === 'trailers' ? trailerItems : movieItems;

  const mp3MusicItems = useMemo(() => {
    return posts
      .filter((p) => p.category === 'tocadisco' && p.status !== 'removed')
      .map((p, i) => ({ post: p, rank: getRankOf(p, i) }))
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime())
      .map((x) => x.post);
  }, [posts]);

  const musicItems = mp3MusicItems;

  const totalOfflineBytes = useMemo(
    () => offlineList.reduce((acc, item) => acc + (item.sizeBytes || 0), 0),
    [offlineList]
  );

  const handleSaveDiscoOffline = async (item: { id: string; title: string; url: string }) => {
    if (!item.url) {
      notifyWarning('Enlace no disponible', 'Esta canción no tiene un enlace válido para guardar.');
      return;
    }
    setSavingOfflineId(item.id);
    setOfflineMsg('Guardando disco en tu carpeta sin internet...');
    const res = await saveAudioOffline(item);
    setSavingOfflineId(null);
    setOfflineList(getOfflineAudioMetaList());
    if (res.ok) {
      setOfflineMsg('¡Disco guardado! Ya aparece en "Música guardada".');
      notifySuccess('¡Disco guardado sin internet!', `"${item.title}" quedó en tu carpeta Música guardada.`);
    } else {
      setOfflineMsg(res.error || 'Guardado en tu lista de favoritos.');
      notifyInfo('Guardado en tu carpeta', res.error || `"${item.title}" quedó registrado en Música guardada.`);
    }
  };

  const handlePlayOfflineTrack = async (item: OfflineAudioMeta) => {
    setAudioError(null);
    const localUrl = await getOfflineAudioObjectUrl(item.url);
    const playSrc = localUrl || item.url;
    setActiveSavedUrl(item.url);
    setActiveTrackId(item.id);
    if (audioRef.current) {
      audioRef.current.src = playSrc;
      audioRef.current.muted = globalMuted || audioMuted;
      audioRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
      void audioRef.current
        .play()
        .then(() => {
          setIsPlayingAudio(true);
          onMediaOwnerChange?.('tocadisco');
          if (localUrl) {
            notifySuccess('Reproduciendo sin internet', item.title);
          }
        })
        .catch(() => {
          setIsPlayingAudio(false);
          notifyError('No se pudo reproducir', 'Verifica que el enlace sea audio directo MP3 o conéctate a internet.');
        });
    }
  };

  const handleRemoveOfflineTrack = async (item: OfflineAudioMeta) => {
    await removeAudioOffline(item.id, item.url);
    setOfflineList(getOfflineAudioMetaList());
    if (activeSavedUrl === item.url) {
      setActiveSavedUrl(null);
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    }
    notifyInfo('Disco eliminado de guardados', `"${item.title}" se quitó de tu carpeta sin internet.`);
  };

  const movieRequests = useMemo(() => {
    return posts
      .filter((p) => p.category === 'cinehoy_pedidos' && p.status !== 'removed')
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());
  }, [posts]);

  const activeCine = cineItems.find((i) => i.id === activeCineId) || cineItems[0] || null;
  const activeTrack = musicItems.find((i) => i.id === activeTrackId) || musicItems[0] || null;
  const activePersonalTrack = personalTracks.find((t) => t.id === activePersonalId) || personalTracks[0] || null;

  const activeCineUrl = activeCine?.meta.specs?.['URL'] || '';
  const activeCineYtId = extractYouTubeId(activeCineUrl);
  const activeTrackUrl = activeTrack?.meta.specs?.['URL'] || '';
  const activeTrackYtId = extractYouTubeId(activeTrackUrl);
  const activePersonalYtId = activePersonalTrack ? extractYouTubeId(activePersonalTrack.url) : null;

  const resetForm = () => {
    setEditingPostId(null);
    setTitle('');
    setArtist('');
    setMediaUrl('');
    setCoverUrl('');
    setDuration('');
    setSynopsis('');
    setMediaKind(cineSubTab === 'trailers' ? 'Tráiler' : 'Película');
    setMusicFormat('MP3');
    setScheduleDay('');
    setScheduleTime('');
    setMovieSaga('');
    setMovieSagaPart('');
    setMovieSubgenres('');
    setMovieGenres([CINE_GENRES[0]]);
    setMovieGenre(CINE_GENRES[0]);
    setRankNum(
      tab === 'cinehoy'
        ? cineSubTab === 'trailers'
          ? trailerItems.length + 1
          : movieItems.length + 1
        : musicItems.length + 1
    );
  };

  const openEditForm = (item: ParsedPost, fallbackRank: number) => {
    setEditingPostId(item.id);
    setTitle(item.title);
    setArtist(item.meta.specs?.['Artista'] || '');
    setRankNum(getRankOf(item, fallbackRank - 1));
    setMediaKind(item.meta.specs?.['Tipo'] === 'Tráiler' ? 'Tráiler' : 'Película');
    const parsedGenres = getMovieGenres(item);
    setMovieGenres(parsedGenres);
    setMovieGenre(parsedGenres[0] || CINE_GENRES[0]);
    setMovieSubgenres(item.meta.specs?.['Subgéneros'] || '');
    setMovieSaga(item.meta.specs?.['Saga'] || '');
    setMovieSagaPart(item.meta.specs?.['Parte'] || '');
    setMusicFormat('MP3');
    setScheduleDay(item.meta.specs?.['Día'] || '');
    setScheduleTime(item.meta.specs?.['Horario'] || '');
    setMediaUrl(item.meta.specs?.['URL'] || '');
    setCoverUrl(item.meta.images?.[0] || '');
    setDuration(item.meta.specs?.['Duración'] || '');
    setSynopsis(item.cleanDescription || '');
    setShowForm(true);
    setFeedback(null);
  };

  const handleSaveHeadline = async () => {
    if (!canManage || !onUpdateVerticeBoxSettings) return;
    setSavingHeadline(true);
    try {
      await onUpdateVerticeBoxSettings(
        tab === 'cinehoy'
          ? { cineHoyHeadline: cineHeadlineDraft.trim() || 'Películas, Sagas y Tráilers' }
          : { tocadiscoHeadline: musicHeadlineDraft.trim() || 'Las mejores canciones' }
      );
      setFeedback({ text: '¡Encabezado actualizado para toda la comunidad!' });
      notifySuccess('Encabezado actualizado', 'El nuevo título ya es visible para todos.');
    } finally {
      setSavingHeadline(false);
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canManage || !currentUserId) return;
    if (!title.trim() || !mediaUrl.trim()) {
      setFeedback({ text: 'Escribe el título y agrega un enlace o archivo.', isError: true });
      notifyError('Faltan datos', 'Escribe el título y agrega un enlace válido.');
      return;
    }
    if (!isSafeHttpUrl(mediaUrl)) {
      setFeedback({ text: 'El enlace debe empezar por https:// o http://', isError: true });
      notifyError('Enlace inválido', 'El enlace debe empezar por https:// o http://');
      return;
    }
    if (coverUrl.trim() && !isSafeHttpUrl(coverUrl)) {
      setFeedback({ text: 'La portada debe empezar por https:// o http://', isError: true });
      notifyError('Portada inválida', 'La URL de portada debe empezar por https:// o http://');
      return;
    }

    if (tab === 'cinehoy' && mediaKind === 'Tráiler' && !extractYouTubeId(mediaUrl)) {
      setFeedback({ text: 'Los tráilers de próximos estrenos deben ser enlaces válidos de YouTube.', isError: true });
      notifyError('Enlace de tráiler inválido', 'Los tráilers deben ser enlaces de YouTube.');
      return;
    }

    const clampedRank = Math.max(1, Math.round(rankNum || 1));
    const chosenGenres = movieGenres.length > 0 ? movieGenres : [movieGenre || CINE_GENRES[0]];
    const primaryGenre = chosenGenres[0];

    setSaving(true);
    setFeedback(null);

    const encoded = encodePostDescription(
      synopsis.trim() ||
        (tab === 'cinehoy'
          ? mediaKind === 'Tráiler'
            ? 'Tráiler oficial de próximo estreno.'
            : `Película${movieSaga.trim() ? ` de la saga ${movieSaga.trim()}` : ''} (${chosenGenres.join(', ')}) en CineHoy.`
          : 'Canción destacada en Las mejores canciones.'),
      {
        authorName: profile?.display_name || 'Gestor Total',
        authorAvatar: profile?.avatar_url || undefined,
        images: coverUrl.trim() ? [coverUrl.trim()] : [],
        specs:
          tab === 'cinehoy'
            ? {
                Posición: String(clampedRank),
                Tipo: mediaKind,
                Género: mediaKind === 'Película' ? primaryGenre : 'Tráiler YouTube',
                Géneros: mediaKind === 'Película' ? chosenGenres.join(', ') : '',
                Subgéneros: mediaKind === 'Película' ? movieSubgenres.trim() : '',
                Saga: mediaKind === 'Película' ? movieSaga.trim() : '',
                Parte: mediaKind === 'Película' ? movieSagaPart.trim() : '',
                URL: mediaUrl.trim(),
                Día: scheduleDay.trim(),
                Horario: scheduleTime.trim(),
                Duración: duration.trim(),
              }
            : {
                Posición: String(clampedRank),
                Formato: 'MP3',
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
      notifyError('No se pudo guardar', errMsg);
      return;
    }

    const savedTitle = title.trim();
    const wasEdit = Boolean(editingPostId);
    if (tab === 'cinehoy') {
      setCineSubTab(mediaKind === 'Tráiler' ? 'trailers' : 'peliculas');
    } else {
      setMusicSubTab('mp3');
    }
    setShowForm(false);
    resetForm();
    const okMsg = wasEdit
      ? `¡"${savedTitle}" actualizado correctamente!`
      : tab === 'cinehoy'
        ? mediaKind === 'Tráiler'
          ? `¡Tráiler "${savedTitle}" agregado!`
          : `¡Película "${savedTitle}" publicada${movieSaga.trim() ? ` en saga ${movieSaga.trim()}` : ''}!`
        : `¡Canción "${savedTitle}" agregada!`;
    setFeedback({ text: okMsg });
    showAppPopup({
      tone: 'success',
      badge: wasEdit ? 'Actualizado' : 'Publicado',
      title: wasEdit ? '¡Cambios guardados!' : '¡Agregado con éxito!',
      body: okMsg,
    });
    recordAuditEvent(
      wasEdit
        ? `${profile?.display_name || 'Gestor'} editó "${savedTitle}" en ${tab === 'cinehoy' ? 'CineHoy' : 'TocadiscosHoy'}.`
        : `${profile?.display_name || 'Gestor'} publicó "${savedTitle}" en ${tab === 'cinehoy' ? `CineHoy (${mediaKind === 'Tráiler' ? 'Tráiler' : chosenGenres.join(', ')})` : 'TocadiscosHoy'}.`,
      'musica',
      profile?.display_name || 'Gestor',
      profile?.zone || 'La Cruz'
    );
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

  const requestDeletePost = (item: ParsedPost) => {
    if (!canDeleteItem(item)) return;
    setPendingDelete({
      kind: 'post',
      item,
      label: item.title || item.cleanDescription.slice(0, 60),
    });
  };

  const confirmDeleteAction = async () => {
    if (!pendingDelete) return;
    setDeletingBusy(true);
    try {
      if (pendingDelete.kind === 'post') {
        const item = pendingDelete.item;
        if (!canDeleteItem(item)) return;
        const { error } = await supabase.from('posts').update({ status: 'removed' }).eq('id', item.id);
        if (error) {
          await supabase.from('posts').delete().eq('id', item.id);
        }
        if (activeCineId === item.id) setActiveCineId(null);
        if (activeTrackId === item.id) {
          setActiveTrackId(null);
          audioRef.current?.pause();
          setIsPlayingAudio(false);
        }
        recordAuditEvent(
          `${profile?.display_name || 'Usuario'} eliminó "${pendingDelete.label}" de ${item.category === 'cinehoy' ? 'CineHoy' : 'TocadiscosHoy'}.`,
          'eliminacion',
          profile?.display_name || 'Usuario',
          profile?.zone || 'La Cruz'
        );
        onRefreshPosts();
      } else {
        await executeDeletePersonalTrack(pendingDelete.id, pendingDelete.label);
      }
    } finally {
      setDeletingBusy(false);
      setPendingDelete(null);
    }
  };

  const handleSelectTrack = (track: ParsedPost) => {
    setAudioError(null);
    const url = track.meta.specs?.['URL'] || '';
    const ytId = extractYouTubeId(url);
    const isVideoFile = isDirectVideoUrl(url);

    if (activeMediaOwner === 'radio' || activeMediaOwner === 'cinehoy') {
      onMediaConflict?.(
        activeMediaOwner === 'radio' ? 'la emisora' : 'CineHoy',
        'TocadiscosHoy'
      );
      return;
    }

    // Toggle play/pause when tapping the already active track (YouTube, video, or MP3)
    if (activeTrackId === track.id) {
      if (ytId) {
        if (isPlayingAudio) {
          sendYtCommand(trackYtIframeRef.current, 'pauseVideo');
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
          applyYtAudioSettings(trackYtIframeRef.current, audioVolume, globalMuted || audioMuted);
          sendYtCommand(trackYtIframeRef.current, 'playVideo');
          setIsPlayingAudio(true);
          onMediaOwnerChange?.('tocadisco');
        }
        return;
      }
      if (isVideoFile && trackVideoRef.current) {
        if (isPlayingAudio) {
          trackVideoRef.current.pause();
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
          trackVideoRef.current.muted = globalMuted || audioMuted;
          trackVideoRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
          void trackVideoRef.current.play().catch(() => {});
          setIsPlayingAudio(true);
          onMediaOwnerChange?.('tocadisco');
        }
        return;
      }
      if (!ytId && !isVideoFile && audioRef.current) {
        if (isPlayingAudio) {
          audioRef.current.pause();
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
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
    }

    setActiveTrackId(track.id);
    if (ytId) {
      audioRef.current?.pause();
      setIsPlayingAudio(true);
      setTrackPlayNonce((n) => n + 1);
      onMediaOwnerChange?.('tocadisco');
      return;
    }
    if (isVideoFile && isSafeHttpUrl(url)) {
      audioRef.current?.pause();
      setIsPlayingAudio(true);
      setTrackPlayNonce((n) => n + 1);
      onMediaOwnerChange?.('tocadisco');
      setTimeout(() => {
        if (!trackVideoRef.current) return;
        trackVideoRef.current.muted = globalMuted || audioMuted;
        trackVideoRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
        void trackVideoRef.current.play().catch(() => {});
      }, 60);
      return;
    }
    if (isSafeHttpUrl(url)) {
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
      onMediaOwnerChange?.(null);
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

  const handleAddPersonalTrack = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    const cleanUrl = pUrl.trim();
    const cleanTitle = pTitle.trim();
    if (!cleanTitle || !cleanUrl) {
      setPFeedback({ text: 'Escribe el nombre y pega el enlace de YouTube, MP3 o video.', isError: true });
      return;
    }
    if (!isSafeHttpUrl(cleanUrl)) {
      setPFeedback({ text: 'El enlace debe empezar por https:// o http://', isError: true });
      return;
    }
    setPSaving(true);
    setPFeedback(null);
    const newItem: PersonalRocolaTrack = {
      id: `pr-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: cleanTitle.slice(0, 90),
      artist: pArtist.trim().slice(0, 60) || 'Mi rocola',
      kind: pKind,
      url: cleanUrl,
      createdAt: new Date().toISOString(),
    };
    const nextList = [newItem, ...personalTracks];
    setPersonalTracks(nextList);
    setActivePersonalId(newItem.id);
    const { savedRemote } = await savePersonalRocolaToAccount(currentUserId, nextList);
    setPSaving(false);
    setPTitle('');
    setPArtist('');
    setPUrl('');
    const msg = savedRemote
      ? '¡Guardado en tu rocola privada y sincronizado con tu cuenta! (Ilimitado ∞)'
      : '¡Guardado en tu rocola privada en este dispositivo! (Ilimitado ∞)';
    setPFeedback({ text: msg });
    notifySuccess('Canción guardada', `"${cleanTitle}" agregada a Mi rocola.`);
  };

  const executeDeletePersonalTrack = async (id: string, label?: string) => {
    if (!currentUserId) return;
    const nextList = personalTracks.filter((t) => t.id !== id);
    setPersonalTracks(nextList);
    if (activePersonalId === id) {
      setActivePersonalId(nextList[0]?.id || null);
      audioRef.current?.pause();
      setIsPlayingAudio(false);
    }
    await savePersonalRocolaToAccount(currentUserId, nextList);
    recordAuditEvent(
      `${profile?.display_name || 'Usuario'} eliminó "${label || 'una canción'}" de su rocola personal.`,
      'eliminacion',
      profile?.display_name || 'Usuario',
      profile?.zone || 'La Cruz'
    );
  };

  const handleDeletePersonalTrack = (id: string, label?: string) => {
    if (!currentUserId) return;
    setPendingDelete({
      kind: 'personal',
      id,
      label: label || 'esta canción de tu rocola',
    });
  };

  const handlePlayPersonalTrack = (track: PersonalRocolaTrack) => {
    setAudioError(null);
    const ytId = extractYouTubeId(track.url);
    const isVideoFile = isDirectVideoUrl(track.url);
    if (activePersonalId === track.id) {
      if (ytId) {
        if (isPlayingAudio) {
          sendYtCommand(personalYtIframeRef.current, 'pauseVideo');
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
          applyYtAudioSettings(personalYtIframeRef.current, audioVolume, globalMuted || audioMuted);
          sendYtCommand(personalYtIframeRef.current, 'playVideo');
          setIsPlayingAudio(true);
          onMediaOwnerChange?.('tocadisco');
        }
        return;
      }
      if (isVideoFile && personalVideoRef.current) {
        if (isPlayingAudio) {
          personalVideoRef.current.pause();
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
          personalVideoRef.current.muted = globalMuted || audioMuted;
          personalVideoRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
          void personalVideoRef.current.play().catch(() => {});
          setIsPlayingAudio(true);
          onMediaOwnerChange?.('tocadisco');
        }
        return;
      }
      if (track.kind === 'mp3' && audioRef.current) {
        if (isPlayingAudio) {
          audioRef.current.pause();
          setIsPlayingAudio(false);
          onMediaOwnerChange?.(null);
        } else {
          audioRef.current.muted = globalMuted || audioMuted;
          audioRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
          void audioRef.current.play().then(() => {
            setIsPlayingAudio(true);
            onMediaOwnerChange?.('tocadisco');
          }).catch(() => {});
        }
        return;
      }
    }
    setActivePersonalId(track.id);
    if (ytId) {
      audioRef.current?.pause();
      setIsPlayingAudio(true);
      setPersonalPlayNonce((n) => n + 1);
      onMediaOwnerChange?.('tocadisco');
      return;
    }
    if (isVideoFile && isSafeHttpUrl(track.url)) {
      audioRef.current?.pause();
      setIsPlayingAudio(true);
      setPersonalPlayNonce((n) => n + 1);
      onMediaOwnerChange?.('tocadisco');
      setTimeout(() => {
        if (!personalVideoRef.current) return;
        personalVideoRef.current.muted = globalMuted || audioMuted;
        personalVideoRef.current.volume = globalMuted || audioMuted ? 0 : audioVolume;
        void personalVideoRef.current.play().catch(() => {});
      }, 60);
      return;
    }
    if (track.kind === 'mp3' && isSafeHttpUrl(track.url)) {
      setTimeout(() => {
        if (!audioRef.current) return;
        audioRef.current.src = track.url;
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
            setAudioError('No se pudo reproducir el enlace MP3. Verifica que sea audio directo o usa un link de YouTube.');
          });
      }, 40);
    } else {
      audioRef.current?.pause();
      setIsPlayingAudio(false);
      onMediaOwnerChange?.(null);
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
              aria-label="Regresar"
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
                  text="Aquí encuentras CineHoy (organizado por sagas, géneros, subgéneros y posición, sin límite) y TocadiscosHoy (música ilimitada con guardado temporal sin internet). Solo el Gestor Total sube o edita el catálogo oficial; la comunidad reproduce con Play y guarda sus discos."
                />
              </div>
              <p className="text-xs sm:text-sm text-emerald-100/85 truncate">
                {tab === 'cinehoy'
                  ? 'Cine Vértice · CineHoy — Sagas, géneros y estreno directo en el centro'
                  : 'Vértice Tocadisco · TocadiscosHoy — Canciones ilimitadas y escucha sin internet'}
              </p>
            </div>
          </div>

          {isAdmin && !(tab === 'tocadisco' && musicSubTab === 'personal') && (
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
                    ? cineSubTab === 'trailers'
                      ? 'Agregar tráiler YouTube'
                      : 'Agregar enlace de película'
                    : 'Agregar a Las mejores canciones'}
              </span>
            </button>
          )}
        </div>

        {/* Gestor Total: 3 link-only quick-add buttons (no file uploads, no video jukebox) */}
        {isAdmin && (
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                setTab('tocadisco');
                setMusicSubTab('mp3');
                setMusicFormat('MP3');
                setEditingPostId(null);
                setTitle('');
                setArtist('');
                setMediaUrl('');
                setCoverUrl('');
                setDuration('');
                setSynopsis('');
                setRankNum(Math.min(100, mp3MusicItems.length + 1));
                setShowForm(true);
                setFeedback(null);
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#16b84e]/25 hover:bg-[#16b84e]/40 border border-[#16b84e]/60 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Music2 className="w-3.5 h-3.5 text-[#4ade80] shrink-0" />
              <span>+ Las mejores canciones</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('cinehoy');
                setCineSubTab('peliculas');
                setMediaKind('Película');
                setEditingPostId(null);
                setTitle('');
                setArtist('');
                setMediaUrl('');
                setCoverUrl('');
                setDuration('');
                setSynopsis('');
                setScheduleDay('');
                setScheduleTime('');
                setRankNum(Math.min(10, movieItems.length + 1));
                setShowForm(true);
                setFeedback(null);
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-red-600/25 hover:bg-red-600/40 border border-red-300/60 text-white text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Film className="w-3.5 h-3.5 text-[#ff5a66] shrink-0" />
              <span>+ Link Película (por género)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTab('cinehoy');
                setCineSubTab('trailers');
                setMediaKind('Tráiler');
                setEditingPostId(null);
                setTitle('');
                setArtist('');
                setMediaUrl('');
                setCoverUrl('');
                setDuration('');
                setSynopsis('');
                setScheduleDay('');
                setScheduleTime('');
                setRankNum(Math.min(10, trailerItems.length + 1));
                setShowForm(true);
                setFeedback(null);
              }}
              className="min-h-[38px] px-2.5 py-1.5 rounded-xl bg-[#ffd62e]/25 hover:bg-[#ffd62e]/40 border border-[#ffd62e]/70 text-[#ffd62e] text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Clapperboard className="w-3.5 h-3.5 shrink-0" />
              <span>+ Link Tráiler YouTube</span>
            </button>
          </div>
        )}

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
            <span className="truncate">CineHoy · Sagas y Cine</span>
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
            <span className="truncate">TocadiscosHoy · Ilimitado</span>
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
            title={tab === 'cinehoy' ? 'Cartelera por Sagas' : 'Lista musical ilimitada'}
            text={
              tab === 'cinehoy'
                ? 'Solo el Gestor Total puede publicar y editar películas o tráilers sin límite, asignando saga, parte, múltiples géneros, subgéneros y posición.'
                : 'Solo el Gestor Total administra la lista oficial sin límite de canciones. Cualquier persona puede guardar sus discos en Música guardada para oírlos sin internet.'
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

      {/* Gestor Total Exclusive Upload / Edit Centered Modal */}
      {canManage && showForm && (
        <div
          className="fixed inset-0 z-[110] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
          role="dialog"
          aria-modal="true"
        >
        <form
          onSubmit={handleSaveItem}
          className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e] p-5 space-y-4 shadow-2xl my-auto"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
            <h3 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
              {editingPostId
                ? `Editar ${tab === 'cinehoy' ? 'película / tráiler' : 'canción'} (Gestor Total)`
                : tab === 'cinehoy'
                  ? 'Agregar película, saga o tráiler (Ilimitado ∞)'
                  : 'Agregar disco / canción (Ilimitado ∞)'}
            </h3>
            <button
              type="button"
              onClick={() => {
                setShowForm(false);
                setEditingPostId(null);
              }}
              className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              aria-label="Cerrar editor"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-2">
              <span>{tab === 'cinehoy' ? 'Nombre de la película o tráiler *' : 'Título de la canción / disco *'}</span>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={tab === 'cinehoy' ? 'Ej: Gremlins 2 / Volver al Futuro I' : 'Ej: Canción X'}
                className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
              />
            </label>

            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
              <span>Posición (Ilimitada ∞)</span>
              <input
                type="number"
                min={1}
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

                {mediaKind === 'Película' && (
                  <>
                    <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <span>Saga / Colección</span>
                      <input
                        type="text"
                        list="vv-sagas-datalist"
                        value={movieSaga}
                        onChange={(e) => setMovieSaga(e.target.value)}
                        placeholder="Ej: Gremlins, Terminator..."
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                      />
                      <datalist id="vv-sagas-datalist">
                        {allSagas.map((s) => (
                          <option key={s} value={s} />
                        ))}
                      </datalist>
                    </label>

                    <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                      <span>Parte / Orden en saga</span>
                      <input
                        type="text"
                        value={movieSagaPart}
                        onChange={(e) => setMovieSagaPart(e.target.value)}
                        placeholder="Ej: 1, 2, 3..."
                        className="w-full min-h-[42px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                      />
                    </label>

                    <div className="sm:col-span-3 space-y-1.5">
                      <span className="text-xs font-bold text-slate-700 dark:text-slate-200 block">
                        Géneros (elige todos los que apliquen, ej: Terror + Comedia + Navidad):
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {allGenres.map((g) => {
                          const active = movieGenres.includes(g);
                          return (
                            <button
                              key={g}
                              type="button"
                              onClick={() => toggleMovieGenre(g)}
                              className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold border cursor-pointer transition-colors ${
                                active
                                  ? 'bg-[#ef3340] text-white border-[#ef3340]'
                                  : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700'
                              }`}
                            >
                              {active ? `✓ ${g}` : g}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-3">
                      <span>Subgéneros (separados por comas)</span>
                      <input
                        type="text"
                        value={movieSubgenres}
                        onChange={(e) => setMovieSubgenres(e.target.value)}
                        placeholder="Ej: Navidad, Ochentera, Monstruos, Culto, Viajes en el tiempo..."
                        className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                      />
                    </label>
                  </>
                )}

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

            <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200 sm:col-span-3">
              <span>
                {tab === 'cinehoy'
                  ? mediaKind === 'Tráiler'
                    ? 'Enlace de YouTube (https://youtube.com/... o https://youtu.be/...) *'
                    : 'Enlace de película (YouTube, Google Drive, Vimeo, OK.ru, MP4 o web https://...) *'
                  : 'Enlace de canción (MP3/stream o YouTube https://...) *'}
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

          <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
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
              disabled={saving}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold cursor-pointer disabled:opacity-50"
            >
              {saving ? 'Guardando...' : editingPostId ? 'Guardar cambios' : 'Publicar'}
            </button>
          </div>
        </form>
        </div>
      )}

      {/* ==================== CINEHOY (PELÍCULAS + TOP 5 TRAILERS) ==================== */}
      {tab === 'cinehoy' && (
        <div className="space-y-5">
          {/* Separate Películas / Trailers buttons */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setCineSubTab('peliculas');
                setActiveCineId(null);
                setShowForm(false);
                setEditingPostId(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                cineSubTab === 'peliculas'
                  ? 'bg-[#ef3340] text-white border-[#ef3340] shadow-md'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#ef3340]/60'
              }`}
            >
              <Film className="w-4 h-4 shrink-0" />
              <span>Películas ({movieItems.length})</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setCineSubTab('trailers');
                setActiveCineId(null);
                setShowForm(false);
                setEditingPostId(null);
              }}
              className={`min-h-[44px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                cineSubTab === 'trailers'
                  ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e] shadow-md'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#ffd62e]'
              }`}
            >
              <Clapperboard className="w-4 h-4 shrink-0" />
              <span>Trailers YouTube ({trailerItems.length})</span>
            </button>
          </div>

          {/* Cine Hoy Genres Filter (up to 10 links per genre) */}
          {cineSubTab === 'peliculas' && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {['Todos', ...allGenres].map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => {
                    setSelectedGenre(g);
                    setActiveCineId(null);
                  }}
                  className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
                    selectedGenre === g
                      ? 'bg-[#ef3340] text-white border-[#ef3340]'
                      : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {g}
                </button>
              ))}
              {isSuperAdmin && (
                <div className="flex items-center gap-1 shrink-0 ml-1">
                  <input
                    type="text"
                    value={newGenreInput}
                    onChange={(e) => setNewGenreInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomGenre();
                      }
                    }}
                    placeholder="+ Nuevo género"
                    className="min-h-[34px] w-28 px-2.5 rounded-xl text-[11px] font-bold bg-white dark:bg-[#161f27] border border-slate-300 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:border-[#ffd62e]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomGenre}
                    className="min-h-[34px] px-2.5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 text-[11px] font-black cursor-pointer shrink-0"
                    title="Agregar género personalizado"
                  >
                    +
                  </button>
                </div>
              )}
            </div>
          )}

          {/* CineHoy Sagas Filter */}
          {cineSubTab === 'peliculas' && allSagas.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-black uppercase text-amber-600 dark:text-[#ffd62e] shrink-0 pr-1">
                <Layers className="w-3.5 h-3.5" />
                Sagas:
              </span>
              {['Todas', ...allSagas].map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => {
                    setSelectedSaga(s);
                    setActiveCineId(null);
                  }}
                  className={`min-h-[32px] px-3 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
                    selectedSaga === s
                      ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e]'
                      : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {s}
                </button>
              ))}
            </div>
          )}

          {activeCine ? (() => {
            const cineEmbed = resolveCineEmbed(activeCineUrl, cinePlayNonce > 0);
            const showPrePlayOverlay =
              cineEmbed.isGenericExternal && externalStartedId !== `${activeCine.id}-${cinePlayNonce}`;
            return (
            <section className="max-w-3xl mx-auto rounded-3xl bg-slate-950 border border-slate-800 overflow-hidden shadow-xl text-white">
              <div className="relative aspect-video bg-black flex items-center justify-center">
                {showPrePlayOverlay ? (
                  <div className="w-full h-full flex flex-col items-center justify-center gap-4 p-6 bg-gradient-to-br from-slate-950 via-[#0d1b2a] to-black text-center">
                    <button
                      type="button"
                      onClick={() => setExternalStartedId(`${activeCine.id}-${cinePlayNonce}`)}
                      className="w-20 h-20 rounded-full bg-[#16b84e] hover:bg-[#1ed45b] text-white shadow-[0_0_40px_rgba(22,184,78,0.55)] flex items-center justify-center transition-transform hover:scale-105 cursor-pointer"
                      aria-label="Reproducir película ahora"
                    >
                      <Play className="w-9 h-9 fill-current ml-1" />
                    </button>
                    <div className="space-y-1">
                      <p className="font-display font-extrabold text-base text-white">
                        {activeCine.title}
                      </p>
                      <p className="text-xs text-emerald-300 flex items-center justify-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>
                          {adShieldOn
                            ? 'Escudo anti-ventanas activo · Pulsa Play para iniciar directo'
                            : 'Pulsa Play para cargar el reproductor integrado'}
                        </span>
                      </p>
                    </div>
                  </div>
                ) : cineEmbed.mode === 'iframe' && cineEmbed.src ? (
                  <iframe
                    ref={cineEmbed.youtubeId ? ytIframeRef : undefined}
                    key={`${cineEmbed.src}-${cinePlayNonce}-${adShieldOn ? 'sb' : 'full'}`}
                    src={cineEmbed.src}
                    title={activeCine.title}
                    className="w-full h-full border-0 bg-black"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; fullscreen"
                    referrerPolicy="no-referrer-when-downgrade"
                    sandbox={
                      cineEmbed.isGenericExternal && adShieldOn
                        ? 'allow-scripts allow-same-origin allow-presentation allow-forms'
                        : undefined
                    }
                    onLoad={() => {
                      if (cineEmbed.youtubeId) {
                        applyYtAudioSettings(ytIframeRef.current, audioVolume, globalMuted);
                      }
                    }}
                    allowFullScreen
                  />
                ) : cineEmbed.mode === 'video' && cineEmbed.src ? (
                  <video
                    ref={videoRef}
                    key={`${cineEmbed.src}-${cinePlayNonce}`}
                    src={cineEmbed.src}
                    controls
                    autoPlay={cinePlayNonce > 0}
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
                      if (videoRef.current) {
                        videoRef.current.volume = globalMuted ? 0 : audioVolume;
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
                    {getMovieSaga(activeCine) && (
                      <span className="text-[#ffd62e]">
                        · Saga {getMovieSaga(activeCine)}
                        {getMovieSagaPart(activeCine) ? ` #${getMovieSagaPart(activeCine)}` : ''}
                      </span>
                    )}
                    {cineEmbed.providerLabel && (
                      <span className="text-emerald-300">· {cineEmbed.providerLabel}</span>
                    )}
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
                  <div className="flex flex-wrap gap-1.5">
                    {getMovieGenres(activeCine).map((g) => (
                      <span key={g} className="text-[10px] font-bold text-rose-200 bg-rose-500/20 px-2 py-0.5 rounded">
                        {g}
                      </span>
                    ))}
                    {getMovieSubgenres(activeCine).map((sg) => (
                      <span key={sg} className="text-[10px] font-bold text-amber-200 bg-amber-500/20 px-2 py-0.5 rounded">
                        {sg}
                      </span>
                    ))}
                  </div>
                  <p className="text-xs text-slate-300">{activeCine.cleanDescription}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {cineEmbed.isGenericExternal && (
                    <button
                      type="button"
                      onClick={() => setAdShieldOn((v) => !v)}
                      className={`min-h-[36px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                        adShieldOn
                          ? 'bg-emerald-500/20 border-emerald-400/50 text-emerald-200'
                          : 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                      }`}
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>{adShieldOn ? 'Escudo ON' : 'Escudo OFF'}</span>
                    </button>
                  )}
                  {isSafeHttpUrl(activeCineUrl) && cineEmbed.isGenericExternal && (
                    <a
                      href={activeCineUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="min-h-[36px] px-3 rounded-xl bg-white/10 hover:bg-white/20 border border-white/20 text-slate-100 font-bold text-xs inline-flex items-center gap-1.5 shrink-0"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Abrir aparte</span>
                    </a>
                  )}
                </div>
              </div>
            </section>
            );
          })() : (
            <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
              {cineSubTab === 'trailers' ? (
                <Clapperboard className="w-11 h-11 text-amber-500 mx-auto" />
              ) : (
                <Film className="w-11 h-11 text-red-500 mx-auto" />
              )}
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                {cineSubTab === 'trailers'
                  ? isAdmin
                    ? 'Aún no has agregado tráilers al Top 5'
                    : 'Top 5 de tráilers próximamente'
                  : isAdmin
                    ? 'Aún no has cargado películas en la cartelera'
                    : 'Próxima función por anunciar en CineHoy'}
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {cineSubTab === 'trailers'
                  ? isAdmin
                    ? 'Pulsa "Agregar tráiler Top 5" para armar tu ranking de las 5 mejores películas.'
                    : 'Aquí verás el Top 5 de tráilers elegidos por el Gestor Total.'
                  : isAdmin
                    ? 'Pulsa "Subir película" para publicar la #1 y mostrarla como aviso importante en el inicio.'
                    : 'Deja abajo qué película te gustaría ver en la próxima programación.'}
              </p>
            </div>
          )}

          {/* Movies / Top 5 Trailers List */}
          {cineItems.length > 0 && (
            <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
              <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  {cineSubTab === 'trailers'
                    ? `Top 5 Tráilers (${cineItems.length}/5)`
                    : `Películas · Cartelera (${cineItems.length}/10)`}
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
                            {getMovieSaga(item)
                              ? `Saga ${getMovieSaga(item)}${getMovieSagaPart(item) ? ` #${getMovieSagaPart(item)}` : ''} · `
                              : ''}
                            {getMovieGenres(item).join(', ')}
                            {getMovieSubgenres(item).length > 0 ? ` · ${getMovieSubgenres(item).join(', ')}` : ''}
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
                            setExternalStartedId(null);
                            setCinePlayNonce((n) => n + 1);
                            onMediaOwnerChange?.('cinehoy');
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          className="min-h-[36px] px-3.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5 fill-current" />
                          <span>Play</span>
                        </button>
                        {canManage && (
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
                              className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] flex items-center justify-center cursor-pointer"
                              aria-label="Editar película"
                              title="Editar título, saga, géneros y enlace"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          </>
                        )}
                        {canDeleteItem(item) && (
                          <button
                            type="button"
                            onClick={() => requestDeletePost(item)}
                            className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                            aria-label="Eliminar"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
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
                    {canDeleteItem(req) && (
                      <button
                        type="button"
                        onClick={() => requestDeletePost(req)}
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

      {/* ==================== ROCOLA: MP3 + VIDEOS + MI ROCOLA PERSONALIZADA ==================== */}
      {tab === 'tocadisco' && (
        <div className="space-y-4">
          {/* 3 Clean Rocola Mode Buttons: Comunitaria, Música guardada (Offline), Mi rocola privada */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMusicSubTab('mp3');
                setActiveTrackId(null);
                setShowForm(false);
                setEditingPostId(null);
              }}
              className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                musicSubTab === 'mp3'
                  ? 'bg-[#16b84e] text-white border-[#16b84e] shadow-md'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#16b84e]/60'
              }`}
            >
              <Music2 className="w-4 h-4 shrink-0" />
              <span>Las mejores canciones ({mp3MusicItems.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setOfflineList(getOfflineAudioMetaList());
                setMusicSubTab('saved');
                setShowForm(false);
                setEditingPostId(null);
              }}
              className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                musicSubTab === 'saved'
                  ? 'bg-sky-600 text-white border-sky-600 shadow-md'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-sky-500'
              }`}
            >
              <FolderHeart className="w-4 h-4 shrink-0" />
              <span>Música guardada ({offlineList.length})</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setMusicSubTab('personal');
                setShowForm(false);
                setEditingPostId(null);
              }}
              className={`min-h-[46px] px-3 py-2 rounded-2xl border text-xs sm:text-sm font-extrabold inline-flex items-center justify-center gap-2 transition-all cursor-pointer ${
                musicSubTab === 'personal'
                  ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e] shadow-md'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:border-[#ffd62e]'
              }`}
            >
              <Lock className="w-4 h-4 shrink-0" />
              <span>Mi rocola ({personalTracks.length})</span>
            </button>
          </div>

          {/* ===== SUBCARPETA: MÚSICA GUARDADA POR EL USUARIO (SIN INTERNET) ===== */}
          {musicSubTab === 'saved' && (
            <section className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-sky-400/50 overflow-hidden shadow-sm">
              <div className="px-4 py-3 bg-gradient-to-r from-sky-950 to-slate-900 text-white flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <WifiOff className="w-4 h-4 text-[#ffd62e]" />
                  <h3 className="font-display font-extrabold text-sm">
                    Música guardada por el usuario (Sin internet)
                  </h3>
                </div>
                <span className="text-[11px] font-bold text-sky-200 tabular-nums">
                  {offlineList.length} discos · {formatBytesShort(totalOfflineBytes)} aprox.
                </span>
              </div>
              {offlineList.length === 0 ? (
                <div className="p-8 text-center space-y-2 text-xs text-slate-500 dark:text-slate-400">
                  <FolderHeart className="w-10 h-10 text-sky-500/70 mx-auto" />
                  <p className="font-bold text-slate-700 dark:text-slate-200">
                    Aún no has guardado discos para escuchar sin internet.
                  </p>
                  <p>
                    En «Las mejores canciones», pulsa el botón <strong>Guardar disco</strong> en cualquier canción para agregarla aquí y escucharla incluso sin señal.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-slate-200 dark:divide-slate-800">
                  {offlineList.map((item, idx) => {
                    const isPlayingThis = activeSavedUrl === item.url && isPlayingAudio;
                    return (
                      <div key={item.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0 flex-1">
                          <span className="w-7 h-7 rounded-lg bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 font-mono text-xs font-black flex items-center justify-center shrink-0">
                            {idx + 1}
                          </span>
                          <div className="min-w-0">
                            <p className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                              {item.title}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              {item.sizeBytes ? `Temporal ligero: ${formatBytesShort(item.sizeBytes)} · Lista sin internet` : 'Enlace guardado (requiere señal si el origen bloquea descarga)'}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => handlePlayOfflineTrack(item)}
                            className="min-h-[34px] px-3.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {isPlayingThis ? <Pause className="w-3.5 h-3.5 fill-current" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                            <span>{isPlayingThis ? 'Pausa' : 'Escuchar'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRemoveOfflineTrack(item)}
                            className="w-8 h-8 rounded-lg bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                            aria-label="Quitar de música guardada"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}

          {/* ===== PRIVATE PER-USER MI ROCOLA PERSONALIZADA ===== */}
          {musicSubTab === 'personal' && (
            <div className="space-y-4">
              {!currentUserId || isGuest ? (
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-amber-300 dark:border-amber-700/60 p-8 text-center space-y-3">
                  <Lock className="w-10 h-10 text-amber-500 mx-auto" />
                  <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                    Inicia sesión para crear Mi rocola personalizada
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 max-w-md mx-auto">
                    Cada usuario tiene su propia base de datos de música totalmente privada e independiente de los demás y del Gestor Total.
                  </p>
                  <button
                    type="button"
                    onClick={onRequireAuth}
                    className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold cursor-pointer"
                  >
                    Iniciar sesión / Crear cuenta
                  </button>
                </div>
              ) : (
                <>
                  {/* Add personal track form */}
                  <form
                    onSubmit={handleAddPersonalTrack}
                    className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#ffd62e]/70 p-4 sm:p-5 space-y-3 shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                          <Lock className="w-4 h-4 text-amber-600 dark:text-[#ffd62e]" />
                          <span>Mi rocola personalizada (Privada)</span>
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Solo tú ves y escuchas esta lista. Guarda tus links de YouTube o MP3/MP4 como audio o video.
                        </p>
                      </div>
                      <span className="px-2.5 py-1 rounded-full bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-[#ffd62e] text-[10px] font-black uppercase">
                        Base de datos individual
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                      <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span>Nombre de la canción *</span>
                        <input
                          type="text"
                          required
                          value={pTitle}
                          onChange={(e) => setPTitle(e.target.value)}
                          placeholder="Ej: Mi canción favorita"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span>Artista (opcional)</span>
                        <input
                          type="text"
                          value={pArtist}
                          onChange={(e) => setPArtist(e.target.value)}
                          placeholder="Ej: Artista"
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                        />
                      </label>
                      <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span>Guardar como</span>
                        <select
                          value={pKind}
                          onChange={(e) => setPKind(e.target.value === 'video' ? 'video' : 'mp3')}
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                        >
                          <option value="mp3">MP3 (Audio / YouTube audio)</option>
                          <option value="video">Video (YouTube / MP4)</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-xs font-bold text-slate-700 dark:text-slate-200">
                        <span>Link de YouTube o MP3/MP4 *</span>
                        <input
                          type="url"
                          required
                          value={pUrl}
                          onChange={(e) => setPUrl(e.target.value)}
                          placeholder="https://youtube.com/..."
                          className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-normal"
                        />
                      </label>
                    </div>

                    {pFeedback && (
                      <p
                        className={`text-xs font-bold ${
                          pFeedback.isError ? 'text-red-600 dark:text-red-400' : 'text-[#16b84e]'
                        }`}
                      >
                        {pFeedback.text}
                      </p>
                    )}

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={pSaving}
                        className="min-h-[40px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <Plus className="w-4 h-4" />
                        <span>{pSaving ? 'Guardando...' : 'Guardar en Mi rocola'}</span>
                      </button>
                    </div>
                  </form>

                  {/* Active Personal Player */}
                  {activePersonalTrack && (
                    <section className="rounded-3xl bg-gradient-to-br from-[#0f172a] via-[#132920] to-[#2c2203] border border-[#ffd62e]/50 p-4 sm:p-5 text-white shadow-xl space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="text-[10px] font-black uppercase text-[#ffd62e]">
                            Mi rocola · {activePersonalTrack.kind === 'video' ? 'Video' : 'MP3 Audio'}
                          </span>
                          <h3 className="font-display font-extrabold text-base sm:text-lg truncate">
                            {activePersonalTrack.title}
                          </h3>
                          <p className="text-xs text-slate-300 truncate">{activePersonalTrack.artist}</p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setAudioOnlyPersonal((v) => !v)}
                            className="min-h-[36px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {audioOnlyPersonal ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            <span>{audioOnlyPersonal ? 'Mostrar video' : 'Solo audio (más rápido)'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePlayPersonalTrack(activePersonalTrack)}
                            className="min-h-[36px] px-4 rounded-full bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            {isPlayingAudio ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
                            <span>{isPlayingAudio ? 'Pausar' : 'Reproducir'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setAudioMuted((m) => !m)}
                            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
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
                              const next = Number(e.target.value);
                              setAudioMuted(next === 0);
                              setAudioVolume(next);
                            }}
                            className="w-20 accent-[#ffd62e] cursor-pointer"
                            aria-label="Volumen Mi rocola"
                          />
                          <span className="text-[11px] font-bold text-emerald-200 tabular-nums w-8">
                            {audioMuted ? '0%' : `${Math.round(audioVolume * 100)}%`}
                          </span>
                        </div>
                      </div>

                      {activePersonalYtId ? (
                        audioOnlyPersonal ? (
                          <div className="rounded-xl bg-black/45 border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-100">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Music2 className="w-4 h-4 text-[#16b84e]" />
                              Modo solo audio activo (sin video visible)
                            </span>
                            <iframe
                              ref={personalYtIframeRef}
                              key={`${activePersonalYtId}-${activePersonalTrack.kind}-${personalPlayNonce}`}
                              src={`https://www.youtube.com/embed/${activePersonalYtId}?rel=0&enablejsapi=1&playsinline=1${getYtOriginParam()}${personalPlayNonce > 0 ? '&autoplay=1' : ''}`}
                              title={activePersonalTrack.title}
                              onLoad={() => applyYtAudioSettings(personalYtIframeRef.current, audioVolume, globalMuted || audioMuted)}
                              className="sr-only w-px h-px border-0 pointer-events-none"
                              allow="autoplay; encrypted-media"
                            />
                          </div>
                        ) : (
                          <div
                            className={`mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black transition-all ${
                              activePersonalTrack.kind === 'video'
                                ? 'aspect-video max-w-2xl'
                                : 'aspect-video max-w-xl'
                            }`}
                          >
                            <iframe
                              ref={personalYtIframeRef}
                              key={`${activePersonalYtId}-${activePersonalTrack.kind}-${personalPlayNonce}`}
                              src={`https://www.youtube.com/embed/${activePersonalYtId}?rel=0&enablejsapi=1&playsinline=1${getYtOriginParam()}${personalPlayNonce > 0 ? '&autoplay=1' : ''}`}
                              title={activePersonalTrack.title}
                              onLoad={() => applyYtAudioSettings(personalYtIframeRef.current, audioVolume, globalMuted || audioMuted)}
                              className="w-full h-full border-0"
                              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                              allowFullScreen
                            />
                          </div>
                        )
                      ) : activePersonalTrack.kind === 'video' && isDirectVideoUrl(activePersonalTrack.url) ? (
                        audioOnlyPersonal ? (
                          <div className="rounded-xl bg-black/45 border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-100">
                            <span className="inline-flex items-center gap-1.5 font-bold">
                              <Music2 className="w-4 h-4 text-[#16b84e]" />
                              Reproduciendo solo audio (sin video)
                            </span>
                            <video
                              ref={personalVideoRef}
                              key={`${activePersonalTrack.url}-${personalPlayNonce}`}
                              src={activePersonalTrack.url}
                              autoPlay={personalPlayNonce > 0}
                              muted={globalMuted || audioMuted}
                              onLoadedMetadata={(e) => {
                                e.currentTarget.volume = globalMuted || audioMuted ? 0 : audioVolume;
                              }}
                              onPlay={() => setIsPlayingAudio(true)}
                              onPause={() => setIsPlayingAudio(false)}
                              className="sr-only w-px h-px"
                            />
                          </div>
                        ) : (
                          <video
                            ref={personalVideoRef}
                            key={`${activePersonalTrack.url}-${personalPlayNonce}`}
                            src={activePersonalTrack.url}
                            controls
                            autoPlay={personalPlayNonce > 0}
                            muted={globalMuted || audioMuted}
                            onLoadedMetadata={(e) => {
                              e.currentTarget.volume = globalMuted || audioMuted ? 0 : audioVolume;
                            }}
                            onPlay={() => setIsPlayingAudio(true)}
                            onPause={() => setIsPlayingAudio(false)}
                            className="w-full mx-auto rounded-2xl bg-black max-w-2xl aspect-video"
                          />
                        )
                      ) : audioError ? (
                        <p className="text-xs text-red-300 font-semibold">{audioError}</p>
                      ) : null}
                    </section>
                  )}

                  {/* Personal tracks list */}
                  <section className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
                    <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold">
                      <span>Mis canciones y videos ({personalTracks.length} · sin límite)</span>
                      <span className="text-[11px] font-normal text-slate-500">Privado · Solo tú</span>
                    </div>
                    {personalTracks.length === 0 ? (
                      <div className="py-10 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
                        Tu rocola está vacía. Pega arriba un link de YouTube o MP3/MP4 para armar tu propia colección.
                      </div>
                    ) : (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800">
                        {personalTracks.map((t, idx) => {
                          const isAct = activePersonalTrack?.id === t.id;
                          return (
                            <div
                              key={t.id}
                              className={`px-4 py-3 flex flex-wrap items-center justify-between gap-2 ${
                                isAct ? 'bg-amber-50/70 dark:bg-amber-950/20' : ''
                              }`}
                            >
                              <div className="flex items-center gap-3 min-w-0 flex-1">
                                <span className="w-7 h-7 rounded-lg bg-slate-100 dark:bg-slate-800 font-mono text-xs font-black flex items-center justify-center shrink-0">
                                  {idx + 1}
                                </span>
                                <div className="min-w-0">
                                  <p className="font-bold text-sm text-slate-900 dark:text-white truncate">
                                    {t.title}
                                  </p>
                                  <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                    {t.kind === 'video' ? 'Video' : 'MP3 Audio'} · {t.artist}
                                  </p>
                                </div>
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => handlePlayPersonalTrack(t)}
                                  className="min-h-[34px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                                >
                                  <Play className="w-3 h-3 fill-current" />
                                  <span>Play</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleDeletePersonalTrack(t.id, t.title)}
                                  className="w-8 h-8 rounded-xl bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                                  aria-label="Eliminar de mi rocola"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </section>
                </>
              )}
            </div>
          )}

          {musicSubTab !== 'personal' && activeTrack && (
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
                        const next = Number(e.target.value);
                        setAudioMuted(next === 0);
                        setAudioVolume(next);
                      }}
                      className="w-24 accent-[#ef3340] cursor-pointer"
                      aria-label="Volumen"
                    />
                    <span className="text-[11px] font-bold text-emerald-200 tabular-nums w-8">
                      {audioMuted ? '0%' : `${Math.round(audioVolume * 100)}%`}
                    </span>
                    <button
                      type="button"
                      onClick={() => setAudioOnlyRocola((v) => !v)}
                      className="min-h-[34px] px-3 rounded-full bg-white/15 hover:bg-white/25 border border-white/25 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {audioOnlyRocola ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                      <span>{audioOnlyRocola ? 'Ver video' : 'Solo audio'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!activeTrackUrl) return;
                        setOfflineMsg('Guardando en Música guardada...');
                        const res = await saveAudioOffline({
                          id: activeTrack.id,
                          title: activeTrack.title,
                          url: activeTrackUrl,
                        });
                        setOfflineList(getOfflineAudioMetaList());
                        if (res.ok) {
                          const msg = 'Guardado en tu dispositivo. Suena sin internet.';
                          setOfflineMsg(msg);
                          notifySuccess('Disco guardado', `"${activeTrack.title}" quedó en Música guardada.`);
                        } else {
                          setOfflineMsg(res.error || 'No se pudo guardar sin internet.');
                          notifyError('No se pudo guardar', res.error || 'Revisa tu conexión o el enlace.');
                        }
                      }}
                      className="min-h-[34px] px-3 rounded-full bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-400/50 text-emerald-200 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {activeTrackUrl && isAudioSavedOffline(activeTrackUrl) ? (
                        <WifiOff className="w-3.5 h-3.5" />
                      ) : (
                        <Download className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {activeTrackUrl && isAudioSavedOffline(activeTrackUrl)
                          ? 'Sin internet ✓'
                          : 'Guardar offline'}
                      </span>
                    </button>
                  </div>
                  {offlineMsg && <p className="text-xs text-emerald-300 font-semibold">{offlineMsg}</p>}
                  {audioError && <p className="text-xs text-red-300 font-semibold">{audioError}</p>}
                </div>
              </div>

              {activeTrackYtId ? (
                audioOnlyRocola ? (
                  <div className="rounded-xl bg-black/45 border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-100">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Music2 className="w-4 h-4 text-[#16b84e]" />
                      Modo solo audio activo (sin video visible)
                    </span>
                    <iframe
                      ref={trackYtIframeRef}
                      key={`${activeTrackYtId}-${trackPlayNonce}`}
                      src={`https://www.youtube.com/embed/${activeTrackYtId}?rel=0&enablejsapi=1&playsinline=1${getYtOriginParam()}${trackPlayNonce > 0 ? '&autoplay=1' : ''}`}
                      title={activeTrack.title}
                      onLoad={() => applyYtAudioSettings(trackYtIframeRef.current, audioVolume, globalMuted || audioMuted)}
                      className="sr-only w-px h-px border-0 pointer-events-none"
                      allow="autoplay; encrypted-media"
                    />
                  </div>
                ) : (
                  <div className="mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black transition-all aspect-video max-w-xl">
                    <iframe
                      ref={trackYtIframeRef}
                      key={`${activeTrackYtId}-${trackPlayNonce}`}
                      src={`https://www.youtube.com/embed/${activeTrackYtId}?rel=0&enablejsapi=1&playsinline=1${getYtOriginParam()}${trackPlayNonce > 0 ? '&autoplay=1' : ''}`}
                      title={activeTrack.title}
                      onLoad={() => applyYtAudioSettings(trackYtIframeRef.current, audioVolume, globalMuted || audioMuted)}
                      className="w-full h-full border-0"
                      allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                      allowFullScreen
                    />
                  </div>
                )
              ) : isDirectVideoUrl(activeTrackUrl) && isSafeHttpUrl(activeTrackUrl) ? (
                audioOnlyRocola ? (
                  <div className="rounded-xl bg-black/45 border border-emerald-400/35 px-3 py-2 flex items-center justify-between gap-2 text-xs text-emerald-100">
                    <span className="inline-flex items-center gap-1.5 font-bold">
                      <Music2 className="w-4 h-4 text-[#16b84e]" />
                      Modo solo audio activo (sin video visible)
                    </span>
                    <video
                      ref={trackVideoRef}
                      key={`${activeTrackUrl}-${trackPlayNonce}`}
                      src={activeTrackUrl}
                      autoPlay={trackPlayNonce > 0}
                      muted={globalMuted || audioMuted}
                      onLoadedMetadata={(e) => {
                        e.currentTarget.volume = globalMuted || audioMuted ? 0 : audioVolume;
                      }}
                      onPlay={() => {
                        setIsPlayingAudio(true);
                        onMediaOwnerChange?.('tocadisco');
                      }}
                      onPause={() => setIsPlayingAudio(false)}
                      onEnded={() => handleNextPrevTrack(1)}
                      className="sr-only w-px h-px"
                    />
                  </div>
                ) : (
                  <div className="mx-auto rounded-2xl overflow-hidden border border-white/15 bg-black transition-all aspect-video max-w-xl">
                    <video
                      ref={trackVideoRef}
                      key={`${activeTrackUrl}-${trackPlayNonce}`}
                      src={activeTrackUrl}
                      controls
                      autoPlay={trackPlayNonce > 0}
                      muted={globalMuted || audioMuted}
                      onLoadedMetadata={(e) => {
                        e.currentTarget.volume = globalMuted || audioMuted ? 0 : audioVolume;
                      }}
                      onPlay={() => {
                        setIsPlayingAudio(true);
                        onMediaOwnerChange?.('tocadisco');
                      }}
                      onPause={() => setIsPlayingAudio(false)}
                      onEnded={() => handleNextPrevTrack(1)}
                      className="w-full h-full bg-black"
                    />
                  </div>
                )
              ) : null}
            </section>
          )}

          {/* Excel-Style Unlimited Songs Table */}
          {musicSubTab === 'mp3' && (
          <section className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-300 dark:border-slate-700 overflow-hidden shadow-sm">
            <div className="px-4 py-2.5 bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-700 flex items-center justify-between text-xs font-extrabold text-slate-700 dark:text-slate-200">
              <span>{`Las mejores canciones (${musicItems.length} · ilimitadas ∞)`}</span>
              <span className="text-[11px] font-normal text-slate-500">
                {canManage ? 'Modo edición Gestor Total' : 'Pulsa «Guardar disco» para escuchar sin internet'}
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
                    <th className="py-2.5 px-3 w-44 text-center">Play / Guardar disco</th>
                    {(isSuperAdmin || isAdmin || musicItems.some((m) => canDeleteItem(m))) && (
                      <th className="py-2.5 px-3 border-l border-slate-200 dark:border-slate-700 w-36 text-center">
                        {isSuperAdmin ? 'Gestor Total' : isAdmin ? 'Gestor' : 'Acciones'}
                      </th>
                    )}
                  </tr>
                </thead>
                <tbody>
                  {musicItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={isSuperAdmin || isAdmin ? 6 : 5}
                        className="py-10 px-4 text-center text-slate-500 dark:text-slate-400 text-xs"
                      >
                        {canManage
                          ? 'Aún no hay discos cargados. Pulsa "Agregar disco" para subir un MP3 o pegar un enlace.'
                          : 'El Gestor Total aún no ha cargado canciones.'}
                      </td>
                    </tr>
                  ) : (
                    musicItems.map((track, idx) => {
                      const isActive = activeTrack?.id === track.id;
                      const tUrl = track.meta.specs?.['URL'] || '';
                      const alreadySaved = Boolean(tUrl && isAudioSavedOffline(tUrl));
                      const showActionsCol = isSuperAdmin || isAdmin || musicItems.some((m) => canDeleteItem(m));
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
                          <td className="py-2 px-2 text-center">
                            <div className="flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleSelectTrack(track)}
                                className="min-h-[32px] px-2.5 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                              >
                                {isActive && isPlayingAudio ? (
                                  <Pause className="w-3 h-3 fill-current" />
                                ) : (
                                  <Play className="w-3 h-3 fill-current" />
                                )}
                                <span>{isActive && isPlayingAudio ? 'Pausa' : 'Play'}</span>
                              </button>
                              <button
                                type="button"
                                disabled={savingOfflineId === track.id}
                                onClick={() =>
                                  handleSaveDiscoOffline({
                                    id: track.id,
                                    title: track.title,
                                    url: tUrl,
                                  })
                                }
                                title="Guardar disco para escuchar sin internet"
                                className={`min-h-[32px] px-2 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer border ${
                                  alreadySaved
                                    ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-400/60'
                                    : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 border-slate-300 dark:border-slate-700 hover:border-sky-400'
                                }`}
                              >
                                {alreadySaved ? <WifiOff className="w-3 h-3" /> : <Download className="w-3 h-3" />}
                                <span>{alreadySaved ? 'Guardado' : savingOfflineId === track.id ? '...' : 'Guardar disco'}</span>
                              </button>
                            </div>
                          </td>
                          {showActionsCol && (
                            <td className="py-2 px-2 border-l border-slate-200 dark:border-slate-800">
                              <div className="flex items-center justify-center gap-1">
                                {isAdmin && (
                                  <>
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
                                  </>
                                )}
                                {canDeleteItem(track) ? (
                                  <button
                                    type="button"
                                    onClick={() => requestDeletePost(track)}
                                    className="w-7 h-7 rounded bg-red-50 dark:bg-red-950/40 text-red-600 flex items-center justify-center cursor-pointer"
                                    aria-label="Eliminar"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                ) : (
                                  !isAdmin && <span className="text-[10px] text-slate-400">Solo autor</span>
                                )}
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
          )}
        </div>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingDelete)}
        title="¿Confirmas eliminar esto?"
        itemLabel={pendingDelete?.label}
        message="Esta acción eliminará el elemento seleccionado. ¿Deseas continuar?"
        confirmText="Sí, eliminar"
        loading={deletingBusy}
        onCancel={() => setPendingDelete(null)}
        onConfirm={confirmDeleteAction}
      />
    </div>
  );
};
