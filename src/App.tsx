import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Heart,
  HelpCircle,
  Home,
  Mail,
  Megaphone,
  MessageSquare,
  Moon,
  Palette,
  Pause,
  Play,
  PlusSquare,
  Radio,
  RotateCcw,
  Shield,
  Square,
  Sun,
  Target,
  TrendingUp,
  Upload,
  User,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AdminView } from './components/AdminView';
import { AuctionsView } from './components/AuctionsView';
import { AuthView } from './components/AuthView';
import { BolsaView } from './components/BolsaView';
import { BrandLogo } from './components/BrandLogo';
import { CalendarNoteItem, CalendarView } from './components/CalendarView';
import { DirectoryView } from './components/DirectoryView';
import { ForumView } from './components/ForumView';
import { GamesView } from './components/GamesView';
import { GestorTotalGate } from './components/GestorTotalGate';
import { GpsDirectoryView } from './components/GpsDirectoryView';
import { HelpTip } from './components/HelpTip';
import { HomeView } from './components/HomeView';
import { InfoView } from './components/InfoView';
import { LostFoundView } from './components/LostFoundView';
import { MallView } from './components/MallView';
import { MarketplaceView } from './components/MarketplaceView';
import { ActiveThreadTarget, MessagesView } from './components/MessagesView';
import { MobilityView } from './components/MobilityView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PawnView } from './components/PawnView';
import { PetAdoptionView } from './components/PetAdoptionView';
import { PharmaciesOnDutyView } from './components/PharmaciesOnDutyView';
import { PhotoPlacesView } from './components/PhotoPlacesView';
import { PostDetailModal } from './components/PostDetailModal';
import { ProfileView } from './components/ProfileView';
import { PublishView } from './components/PublishView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RadioView } from './components/RadioView';
import { RulesAgreementModal } from './components/RulesAgreementModal';
import { SplashView } from './components/SplashView';
import { VerticeBoxTab, VerticeBoxView } from './components/VerticeBoxView';
import { CATEGORY_LABELS, DEFAULT_RADIO_STATIONS } from './constants/assets';
import {
  clearGestorSessionFlag,
  isExclusiveGestorEmail,
  readGestorEligibleFlag,
  readGestorSessionFlag,
  tryAutoRegisterAdminRole,
} from './lib/gestorSecurity';
import {
  playModuleSound,
  playSoftClick,
  readGlobalMuted,
  setGlobalMutedFlag,
} from './lib/appSounds';
import {
  countTodayForumMessages,
  FORUM_COUNT_EVENT,
} from './lib/forumDaily';
import {
  computeModuleCounts,
  getModuleUnitLabel,
} from './lib/moduleCounts';
import { readPostViewsCache, writePostViewsCache } from './lib/lifetimeCounters';
import { uploadMediaFile } from './lib/media';
import { encodeDirectMessageNotes, parseDirectMessage, ParsedDirectMessage } from './lib/messages';
import { parsePostRecord, parseStarComment } from './lib/postMeta';
import { supabase } from './lib/supabase';
import {
  AppScreen,
  AppVisualSettings,
  CommentRecord,
  DealRecord,
  FavoriteSellerItem,
  ParsedPost,
  PaymentMethodsMeta,
  PostRecord,
  PresenceStatus,
  ProfileRecord,
  RadioStationItem,
} from './types';

const DEFAULT_SETTINGS: AppVisualSettings = {
  brandTitle: 'Vértice Vivo',
  homeKicker: 'Hoy en nuestra tierra',
  dailySlogan: 'Todo se mueve con nuestra gente',
  primaryColor: '#16b84e',
  colorIntensity: 100,
  splashSubtitle: 'Empecemos hoy, todo se mueve con nuestra gente',
  footerTagline: 'Su tierra, su fuerza, su gente · Más que una app, nuestra comunidad conectada.',
  whatsappOfficial: '',
  auctionScheduleText: 'Jornadas semanales · Jueves y Sábados',
  pawnServiceEnabled: true,
  pawnActiveDays: ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  pawnScheduleText: 'Atención de lunes a sábado · Plazos de 15, 30 y 60 días',
  buttonCase: 'lowercase',
  ctaStartLabel: 'comenzar',
  ctaBuyLabel: 'compro',
  ctaSellLabel: 'vendo',
  locationLabel: 'La Cruz, Nariño · 18°C',
  disabledModules: [],
  moduleOrder: [],
};

export default function App() {
  const [screen, setScreen] = useState<AppScreen>('splash');
  const [marketFilter, setMarketFilter] = useState<string>('all');
  const [marketQuery, setMarketQuery] = useState<string>('');
  const [publishCategory, setPublishCategory] = useState<string>('compra_venta');
  const [publishIntent, setPublishIntent] = useState<'compra' | 'venta' | 'servicio'>('venta');
  const [verticeBoxTab, setVerticeBoxTab] = useState<VerticeBoxTab>('cinehoy');

  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vv_theme') === 'dark';
    } catch {
      return false;
    }
  });

  const [presence, setPresence] = useState<PresenceStatus>(() => {
    try {
      return (localStorage.getItem('vv_presence') as PresenceStatus) || 'activo';
    } catch {
      return 'activo';
    }
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('vv_favs') || '[]');
    } catch {
      return [];
    }
  });

  const [favoriteSellers, setFavoriteSellers] = useState<FavoriteSellerItem[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('vv_fav_sellers') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [userPaymentMethods, setUserPaymentMethods] = useState<PaymentMethodsMeta>(() => {
    try {
      return JSON.parse(localStorage.getItem('vv_payment_methods') || '{}') || {};
    } catch {
      return {};
    }
  });

  const [calendarNotes, setCalendarNotes] = useState<CalendarNoteItem[]>(() => {
    try {
      const parsed = JSON.parse(localStorage.getItem('vv_calendar_notes') || '[]');
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [userEmail, setUserEmail] = useState<string | null>(null);
  const [isGuest, setIsGuest] = useState<boolean>(false);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [hasDbAdminRole, setHasDbAdminRole] = useState<boolean>(false);
  const [gestorUnlocked, setGestorUnlocked] = useState<boolean>(false);
  const [pendingAccessKeyAttempt, setPendingAccessKeyAttempt] = useState<string | null>(null);
  const [recoveryOpen, setRecoveryOpen] = useState<boolean>(false);
  const [recoveryPassword, setRecoveryPassword] = useState<string>('');
  const [recoveryMsg, setRecoveryMsg] = useState<string | null>(null);
  const [profile, setProfile] = useState<ProfileRecord | null>(null);
  const [forumTodayCount, setForumTodayCount] = useState<number>(() => countTodayForumMessages());

  useEffect(() => {
    const onForumCount = (e: Event) => {
      const val = (e as CustomEvent<number>).detail;
      if (typeof val === 'number' && Number.isFinite(val)) {
        setForumTodayCount(val);
      } else {
        setForumTodayCount(countTodayForumMessages());
      }
    };
    const onSync = () => setForumTodayCount(countTodayForumMessages());
    window.addEventListener(FORUM_COUNT_EVENT, onForumCount);
    window.addEventListener('storage', onSync);
    document.addEventListener('visibilitychange', onSync);
    const interval = window.setInterval(onSync, 60_000);
    return () => {
      window.removeEventListener(FORUM_COUNT_EVENT, onForumCount);
      window.removeEventListener('storage', onSync);
      document.removeEventListener('visibilitychange', onSync);
      window.clearInterval(interval);
    };
  }, []);

  useEffect(() => {
    setForumTodayCount(countTodayForumMessages());
  }, [screen]);
  const [rulesModalOpen, setRulesModalOpen] = useState<boolean>(false);

  const getRulesStorageKey = (uid?: string | null, mail?: string | null) => {
    const id = (uid || mail || '').trim().toLowerCase();
    return id ? `vv_rules_accepted_v1_${id}` : '';
  };

  const hasAcceptedRules = (uid?: string | null, mail?: string | null) => {
    const key = getRulesStorageKey(uid, mail);
    if (!key) return false;
    try {
      return localStorage.getItem(key) === 'true';
    } catch {
      return false;
    }
  };

  const handleAcceptRules = async () => {
    const key = getRulesStorageKey(currentUserId, userEmail);
    if (key) {
      try {
        localStorage.setItem(key, 'true');
      } catch {
        // ignore storage errors
      }
    }
    setRulesModalOpen(false);
    try {
      await supabase.auth.updateUser({
        data: {
          rules_accepted_v1: true,
          rules_accepted_at: new Date().toISOString(),
        },
      });
    } catch {
      // ignore if offline or guest fallback session
    }
  };

  const handleDeclineRules = async () => {
    setRulesModalOpen(false);
    await handleLogout();
    setScreen('splash');
  };

  const [posts, setPosts] = useState<ParsedPost[]>([]);
  const [myPosts, setMyPosts] = useState<ParsedPost[]>([]);
  const [allComments, setAllComments] = useState<CommentRecord[]>([]);
  const [selectedPost, setSelectedPost] = useState<ParsedPost | null>(null);
  const [postViewCounts, setPostViewCounts] = useState<Record<string, number>>(() =>
    readPostViewsCache()
  );
  const [directMessages, setDirectMessages] = useState<ParsedDirectMessage[]>([]);
  const [initialMessageThread, setInitialMessageThread] = useState<ActiveThreadTarget | null>(null);
  const [incomingMsgToast, setIncomingMsgToast] = useState<ParsedDirectMessage | null>(null);
  const seenUnreadIdsRef = useRef<Set<string>>(new Set());
  const hasLoadedMsgsOnceRef = useRef<boolean>(false);
  const [visualSettings, setVisualSettings] = useState<AppVisualSettings>(DEFAULT_SETTINGS);
  const [localThemeOverride, setLocalThemeOverride] = useState<{
    primaryColor?: string;
    appBgColor?: string;
    appBgImageUrl?: string;
  }>(() => {
    try {
      const raw = localStorage.getItem('vv_local_theme_override');
      if (!raw) return {};
      const parsed = JSON.parse(raw);
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  });
  const [themeModalOpen, setThemeModalOpen] = useState(false);
  const [infoModalOpen, setInfoModalOpen] = useState(false);
  const [themePrimaryDraft, setThemePrimaryDraft] = useState('#16b84e');
  const [themeBgColorDraft, setThemeBgColorDraft] = useState('');
  const [themeBgImageDraft, setThemeBgImageDraft] = useState('');
  const [themeUploading, setThemeUploading] = useState(false);
  const [themeStatusMsg, setThemeStatusMsg] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    let active = true;
    supabase
      .from('app_events')
      .select('entity_id')
      .eq('event_type', 'post_view')
      .order('created_at', { ascending: false })
      .limit(1000)
      .then(({ data }) => {
        if (!active || !data) return;
        const dbCounts: Record<string, number> = {};
        for (const row of data as Array<{ entity_id: string | null }>) {
          if (row.entity_id) {
            dbCounts[row.entity_id] = (dbCounts[row.entity_id] || 0) + 1;
          }
        }
        setPostViewCounts((prev) => {
          const merged: Record<string, number> = { ...prev };
          for (const [id, cnt] of Object.entries(dbCounts)) {
            merged[id] = Math.max(merged[id] || 0, cnt);
          }
          writePostViewsCache(merged);
          return merged;
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const effectiveVisualSettings = useMemo<AppVisualSettings>(
    () => ({
      ...visualSettings,
      primaryColor: localThemeOverride.primaryColor || visualSettings.primaryColor || '#16b84e',
      appBgColor:
        localThemeOverride.appBgColor !== undefined
          ? localThemeOverride.appBgColor
          : visualSettings.appBgColor,
      appBgImageUrl:
        localThemeOverride.appBgImageUrl !== undefined
          ? localThemeOverride.appBgImageUrl
          : visualSettings.appBgImageUrl,
    }),
    [localThemeOverride, visualSettings]
  );

  const openThemeModal = () => {
    setThemePrimaryDraft(effectiveVisualSettings.primaryColor || '#16b84e');
    setThemeBgColorDraft(effectiveVisualSettings.appBgColor || '');
    setThemeBgImageDraft(effectiveVisualSettings.appBgImageUrl || '');
    setThemeStatusMsg(null);
    setThemeModalOpen(true);
  };

  const [copiedHomeId, setCopiedHomeId] = useState(false);

  // Persistent In-App Radio Player State
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [customRadios, setCustomRadios] = useState<RadioStationItem[]>(() => {
    try {
      const raw = localStorage.getItem('vv_custom_radios_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [activeRadioId, setActiveRadioId] = useState<string | null>(null);
  const [radioPlaying, setRadioPlaying] = useState(false);
  const [radioBuffering, setRadioBuffering] = useState(false);
  const [radioError, setRadioError] = useState<string | null>(null);
  const [radioMuted, setRadioMuted] = useState(false);
  const [radioVolume, setRadioVolume] = useState(0.85);
  const [globalMuted, setGlobalMuted] = useState<boolean>(() => readGlobalMuted());
  const [activeMediaOwner, setActiveMediaOwner] = useState<'radio' | 'cinehoy' | 'tocadisco' | null>(null);
  const [mediaConflictMsg, setMediaConflictMsg] = useState<string | null>(null);

  const toggleGlobalMuted = () => {
    setGlobalMuted((prev) => {
      const next = !prev;
      setGlobalMutedFlag(next);
      if (!next) {
        setTimeout(() => playSoftClick(), 30);
      }
      return next;
    });
  };

  const allRadios = useMemo(() => {
    const base =
      visualSettings.radioStations && visualSettings.radioStations.length > 0
        ? visualSettings.radioStations.map((st) => {
            const fallback = DEFAULT_RADIO_STATIONS.find((d) => d.id === st.id);
            return {
              ...st,
              streamUrl: st.streamUrl || fallback?.streamUrl,
            };
          })
        : DEFAULT_RADIO_STATIONS;
    return [...base, ...customRadios];
  }, [visualSettings.radioStations, customRadios]);

  const activeRadio = useMemo(
    () => allRadios.find((s) => s.id === activeRadioId) || null,
    [allRadios, activeRadioId]
  );

  useEffect(() => {
    try {
      localStorage.setItem('vv_custom_radios_v1', JSON.stringify(customRadios));
    } catch {
      // ignore storage errors
    }
  }, [customRadios]);

  useEffect(() => {
    if (audioRef.current) {
      audioRef.current.muted = globalMuted || radioMuted;
      audioRef.current.volume = globalMuted || radioMuted ? 0 : radioVolume;
    }
  }, [radioVolume, radioMuted, globalMuted]);

  const showMediaConflict = useCallback((first: string, second: string) => {
    setMediaConflictMsg(`Ya se está reproduciendo ${first}. Pausa primero para escuchar ${second}.`);
    window.setTimeout(() => {
      setMediaConflictMsg((cur) =>
        cur && cur.includes(first) && cur.includes(second) ? null : cur
      );
    }, 4500);
  }, []);

  const handlePlayRadio = async (station: RadioStationItem) => {
    if (!station) return;
    setRadioError(null);

    if (activeMediaOwner === 'cinehoy' || activeMediaOwner === 'tocadisco') {
      showMediaConflict(
        activeMediaOwner === 'cinehoy' ? 'CineHoy' : 'TocadiscosHoy',
        'la emisora'
      );
      return;
    }

    if (!station.streamUrl) {
      setActiveRadioId(station.id);
      setRadioPlaying(false);
      setRadioBuffering(false);
      setRadioError('Esta emisora aún no tiene una señal directa de audio configurada.');
      return;
    }

    const audio = audioRef.current;
    if (!audio) return;

    if (activeRadioId === station.id && radioPlaying) {
      audio.pause();
      setRadioPlaying(false);
      setActiveMediaOwner((cur) => (cur === 'radio' ? null : cur));
      return;
    }

    try {
      setActiveRadioId(station.id);
      setRadioBuffering(true);
      if (audio.src !== station.streamUrl) {
        audio.src = station.streamUrl;
        audio.load();
      }
      audio.muted = globalMuted || radioMuted;
      audio.volume = globalMuted || radioMuted ? 0 : radioVolume;
      await audio.play();
      setActiveMediaOwner('radio');
      setRadioPlaying(true);
      setRadioBuffering(false);
      trackAppEvent('radio_play', 'radio', station.id, { name: station.name });
    } catch {
      setRadioBuffering(false);
      setRadioPlaying(false);
      setActiveMediaOwner((cur) => (cur === 'radio' ? null : cur));
      setRadioError('No se pudo conectar con la señal de audio en este momento. Intenta nuevamente.');
    }
  };

  const handleStopRadio = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setActiveRadioId(null);
    setRadioPlaying(false);
    setRadioBuffering(false);
    setRadioError(null);
    setActiveMediaOwner((cur) => (cur === 'radio' ? null : cur));
  };

  // Sync dark mode class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('vv_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  // Sync button casing, typography, primary color & intensity from Administrador Total & Editar tema
  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-btn-case', effectiveVisualSettings.buttonCase || 'lowercase');
    root.setAttribute('data-font-style', effectiveVisualSettings.fontStyle || 'modern');
    root.setAttribute('data-font-scale', effectiveVisualSettings.fontScale || 'normal');
    root.style.setProperty('--vv-green', effectiveVisualSettings.primaryColor || '#16b84e');
    const intensity =
      typeof effectiveVisualSettings.colorIntensity === 'number'
        ? effectiveVisualSettings.colorIntensity
        : 100;
    root.style.setProperty('--vv-intensity', String(intensity / 100));
  }, [
    effectiveVisualSettings.buttonCase,
    effectiveVisualSettings.fontStyle,
    effectiveVisualSettings.fontScale,
    effectiveVisualSettings.primaryColor,
    effectiveVisualSettings.colorIntensity,
  ]);

  const trackAppEvent = useCallback(
    (
      eventType: string,
      entityType?: string,
      entityId?: string,
      metadata: Record<string, unknown> = {}
    ) => {
      supabase
        .from('app_events')
        .insert({
          actor_id: currentUserId || null,
          event_type: eventType,
          entity_type: entityType || null,
          entity_id: entityId || null,
          metadata,
        })
        .then(() => {});
    },
    [currentUserId]
  );

  const toggleDark = () => setDarkMode((d) => !d);

  const handlePresenceChange = (next: PresenceStatus) => {
    setPresence(next);
    try {
      localStorage.setItem('vv_presence', next);
    } catch {
      // ignore
    }
  };

  const toggleFavorite = (postId: string) => {
    if (isGuest || !currentUserId) {
      setScreen('auth');
      return;
    }
    setFavorites((prev) => {
      const next = prev.includes(postId)
        ? prev.filter((id) => id !== postId)
        : [...prev, postId];
      try {
        localStorage.setItem('vv_favs', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (currentUserId && !isGuest) {
        supabase.auth.updateUser({ data: { vv_favorites: next } }).then(() => {});
      }
      return next;
    });
  };

  const toggleFavoriteSeller = (seller: FavoriteSellerItem) => {
    if (isGuest || !currentUserId) {
      setScreen('auth');
      return;
    }
    setFavoriteSellers((prev) => {
      const exists = prev.some((s) => s.userId === seller.userId);
      const next = exists
        ? prev.filter((s) => s.userId !== seller.userId)
        : [seller, ...prev];
      try {
        localStorage.setItem('vv_fav_sellers', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (currentUserId && !isGuest) {
        supabase.auth.updateUser({ data: { vv_fav_sellers: next } }).then(() => {});
      }
      return next;
    });
  };

  const handleSavePaymentMethods = async (pm: PaymentMethodsMeta) => {
    setUserPaymentMethods(pm);
    try {
      localStorage.setItem('vv_payment_methods', JSON.stringify(pm));
    } catch {
      // ignore
    }
    if (currentUserId && !isGuest) {
      await supabase.auth.updateUser({ data: { vv_payment_methods: pm } });
    }
  };

  const handleAddCalendarNote = async (note: CalendarNoteItem) => {
    if (isGuest || !currentUserId) return;
    setCalendarNotes((prev) => {
      const next = [note, ...prev];
      try {
        localStorage.setItem('vv_calendar_notes', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (currentUserId && !isGuest) {
        supabase.auth.updateUser({ data: { vv_calendar_notes: next } }).then(() => {});
      }
      return next;
    });
    // Also send a reminder alert directly to the user's Bandeja
    supabase
      .from('deals')
      .insert({
        post_id: null,
        buyer_id: currentUserId,
        seller_id: currentUserId,
        category: 'mensaje',
        status: 'reported',
        notes: encodeDirectMessageNotes({
          senderId: currentUserId,
          senderName: 'Calendario Vértice Vivo',
          recipientName: profile?.display_name || 'Vecino de La Cruz',
          postTitle: `Recordatorio (${note.date}${note.time ? ` · ${note.time}` : ''})`,
          text: `${note.title}${note.notes ? ` — ${note.notes}` : ''}`,
        }),
      })
      .then(() => {
        fetchDirectMessages(currentUserId);
      });
  };

  const handleDeleteCalendarNote = async (noteId: string) => {
    if (isGuest || !currentUserId) return;
    setCalendarNotes((prev) => {
      const next = prev.filter((n) => n.id !== noteId);
      try {
        localStorage.setItem('vv_calendar_notes', JSON.stringify(next));
      } catch {
        // ignore
      }
      if (currentUserId && !isGuest) {
        supabase.auth.updateUser({ data: { vv_calendar_notes: next } }).then(() => {});
      }
      return next;
    });
  };

  const fetchSettings = useCallback(async () => {
    let merged: Partial<AppVisualSettings> = {};
    try {
      const cached = localStorage.getItem('vv_visual_config_backup');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') {
          merged = parsed as Partial<AppVisualSettings>;
        }
      }
    } catch {
      // ignore storage errors
    }

    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'visual_config')
      .maybeSingle();

    if (data?.setting_value && typeof data.setting_value === 'object') {
      merged = { ...merged, ...(data.setting_value as Partial<AppVisualSettings>) };
    }

    if (Object.keys(merged).length > 0) {
      setVisualSettings((prev) => ({
        ...prev,
        ...merged,
      }));
    }
  }, []);

  const fetchPosts = useCallback(async (uid: string | null) => {
    const commentsQuery = uid
      ? supabase
          .from('comments')
          .select('*')
          .or(`status.eq.published,owner_id.eq.${uid}`)
          .order('created_at', { ascending: false })
          .limit(400)
      : supabase
          .from('comments')
          .select('*')
          .eq('status', 'published')
          .order('created_at', { ascending: false })
          .limit(400);

    const [postsRes, commentsRes] = await Promise.all([
      supabase
        .from('posts')
        .select('*')
        .eq('status', 'published')
        .order('created_at', { ascending: false })
        .limit(120),
      commentsQuery,
    ]);

    if (postsRes.data) {
      setPosts((postsRes.data as PostRecord[]).map(parsePostRecord));
    }

    if (commentsRes.data) {
      setAllComments(commentsRes.data as CommentRecord[]);
    }

    if (uid) {
      const { data: ownData } = await supabase
        .from('posts')
        .select('*')
        .eq('owner_id', uid)
        .order('created_at', { ascending: false })
        .limit(60);

      if (ownData) {
        setMyPosts((ownData as PostRecord[]).map(parsePostRecord));
      }
    } else {
      setMyPosts([]);
    }
  }, []);

  const postRatings = useMemo(() => {
    const acc: Record<string, { sum: number; count: number }> = {};
    allComments.forEach((c) => {
      const parsed = parseStarComment(c.body);
      if (parsed.stars !== null) {
        if (!acc[c.post_id]) acc[c.post_id] = { sum: 0, count: 0 };
        acc[c.post_id].sum += parsed.stars;
        acc[c.post_id].count += 1;
      }
    });
    const out: Record<string, { avg: number; count: number }> = {};
    Object.entries(acc).forEach(([postId, { sum, count }]) => {
      out[postId] = { avg: sum / count, count };
    });
    return out;
  }, [allComments]);

  const myProfileRating = useMemo(() => {
    const myIds = new Set(myPosts.map((p) => p.id));
    let sum = 0;
    let count = 0;
    allComments.forEach((c) => {
      if (!myIds.has(c.post_id)) return;
      const parsed = parseStarComment(c.body);
      if (parsed.stars !== null) {
        sum += parsed.stars;
        count += 1;
      }
    });
    return { avg: count > 0 ? sum / count : 0, count };
  }, [allComments, myPosts]);

  const fetchDirectMessages = useCallback(async (uid: string | null) => {
    if (!uid) {
      setDirectMessages([]);
      seenUnreadIdsRef.current = new Set();
      hasLoadedMsgsOnceRef.current = false;
      setIncomingMsgToast(null);
      return;
    }
    const { data } = await supabase
      .from('deals')
      .select('*')
      .eq('category', 'mensaje')
      .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`)
      .order('created_at', { ascending: true })
      .limit(200);

    if (data) {
      const parsed = (data as DealRecord[]).map(parseDirectMessage);
      setDirectMessages(parsed);
      const unreadList = parsed.filter((m) => m.isUnreadFor(uid));
      if (!hasLoadedMsgsOnceRef.current) {
        unreadList.forEach((m) => seenUnreadIdsRef.current.add(m.id));
        hasLoadedMsgsOnceRef.current = true;
      } else {
        const brandNew = unreadList.filter((m) => !seenUnreadIdsRef.current.has(m.id));
        if (brandNew.length > 0) {
          brandNew.forEach((m) => seenUnreadIdsRef.current.add(m.id));
          setIncomingMsgToast(brandNew[brandNew.length - 1]);
        }
      }
    }
  }, []);

  const unreadMessagesCount = useMemo(() => {
    if (!currentUserId) return 0;
    return directMessages.filter((m) => m.isUnreadFor(currentUserId)).length;
  }, [directMessages, currentUserId]);

  const moduleCountsData = useMemo(
    () =>
      computeModuleCounts({
        posts,
        radioStationsCount: allRadios.length,
        calendarNotesCount: calendarNotes.length,
        favoritesCount: favorites.length,
        unreadMessagesCount,
        forumTodayCount,
      }),
    [posts, allRadios.length, calendarNotes.length, favorites.length, unreadMessagesCount, forumTodayCount]
  );

  const syncUserAccount = useCallback(
    async (uid: string | null, email: string | null) => {
      setCurrentUserId(uid);
      setUserEmail(email);

      if (!uid) {
        setIsAdmin(false);
        setHasDbAdminRole(false);
        setGestorUnlocked(false);
        setProfile(null);
        setDirectMessages([]);
        await fetchPosts(null);
        return;
      }

      setIsGuest(false);

      const [profileRes, adminRes, userRes, suspRes] = await Promise.all([
        supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
        supabase.from('admin_users').select('user_id').eq('user_id', uid).maybeSingle(),
        supabase.auth.getUser(),
        supabase.from('user_suspensions').select('suspended').eq('user_id', uid).maybeSingle(),
      ]);

      const exclusiveAllowed = isExclusiveGestorEmail(email);
      if (suspRes.data?.suspended && !exclusiveAllowed) {
        await supabase.auth.signOut();
        setIsAdmin(false);
        setGestorUnlocked(false);
        setProfile(null);
        setCurrentUserId(null);
        setUserEmail(null);
        setScreen('auth');
        return;
      }

      const meta = (userRes.data?.user?.user_metadata || {}) as Record<string, unknown>;
      if (meta.rules_accepted_v1 === true) {
        const key = getRulesStorageKey(uid, email);
        if (key) {
          try {
            localStorage.setItem(key, 'true');
          } catch {
            // ignore
          }
        }
        setRulesModalOpen(false);
      } else if (!hasAcceptedRules(uid, email)) {
        setRulesModalOpen(true);
      }
      if (Array.isArray(meta.vv_favorites)) {
        const cloudFavs = meta.vv_favorites as string[];
        setFavorites(cloudFavs);
        try {
          localStorage.setItem('vv_favs', JSON.stringify(cloudFavs));
        } catch {
          // ignore
        }
      }
      if (Array.isArray(meta.vv_fav_sellers)) {
        const cloudSellers = meta.vv_fav_sellers as FavoriteSellerItem[];
        setFavoriteSellers(cloudSellers);
        try {
          localStorage.setItem('vv_fav_sellers', JSON.stringify(cloudSellers));
        } catch {
          // ignore
        }
      }
      if (meta.vv_payment_methods && typeof meta.vv_payment_methods === 'object') {
        const cloudPm = meta.vv_payment_methods as PaymentMethodsMeta;
        setUserPaymentMethods(cloudPm);
        try {
          localStorage.setItem('vv_payment_methods', JSON.stringify(cloudPm));
        } catch {
          // ignore
        }
      }
      if (Array.isArray(meta.vv_calendar_notes)) {
        const cloudCal = meta.vv_calendar_notes as CalendarNoteItem[];
        setCalendarNotes(cloudCal);
        try {
          localStorage.setItem('vv_calendar_notes', JSON.stringify(cloudCal));
        } catch {
          // ignore
        }
      }

      if (profileRes.data) {
        setProfile(profileRes.data as ProfileRecord);
      } else {
        setProfile({
          id: uid,
          display_name: email ? email.split('@')[0] : 'Vecino de La Cruz',
          phone: null,
          zone: 'La Cruz',
          cedula: null,
          address: null,
          age: null,
          gender: null,
          avatar_url: null,
        });
      }

      // Single exclusive Gestor Total lock: shneyderarcos87@gmail.com
      const gestorOwner = isExclusiveGestorEmail(email);
      setIsAdmin(gestorOwner);
      let dbAdminOk = Boolean(adminRes.data?.user_id);
      if (gestorOwner && !dbAdminOk) {
        dbAdminOk = await tryAutoRegisterAdminRole(uid);
      }
      setHasDbAdminRole(dbAdminOk);
      const activeGestorFlag = readGestorSessionFlag();
      if (gestorOwner && activeGestorFlag) {
        setGestorUnlocked(true);
      }

      if (email) {
        try {
          const syncKey = `vv_dir_sync_${uid}`;
          if (!sessionStorage.getItem(syncKey)) {
            sessionStorage.setItem(syncKey, '1');
            supabase
              .from('app_events')
              .insert({
                actor_id: uid,
                event_type: 'user_directory_sync',
                entity_type: 'user',
                entity_id: uid,
                metadata: { email: email.trim().toLowerCase() },
              })
              .then(() => {});
          }
        } catch {
          // ignore sessionStorage error
        }
      }

      await Promise.all([fetchPosts(uid), fetchDirectMessages(uid)]);
    },
    [fetchDirectMessages, fetchPosts]
  );

  useEffect(() => {
    if (!currentUserId || isGuest) return;
    const timer = setInterval(() => {
      fetchDirectMessages(currentUserId);
    }, 10000);
    return () => clearInterval(timer);
  }, [currentUserId, isGuest, fetchDirectMessages]);

  // Initialize Supabase session + listener
  useEffect(() => {
    fetchSettings();

    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (session?.user) {
        syncUserAccount(session.user.id, session.user.email || null);
        setScreen('home');
      } else {
        const gestorFlag = readGestorSessionFlag();
        const eligibleFlag = readGestorEligibleFlag();
        const activeFallback = gestorFlag || eligibleFlag;
        if (activeFallback) {
          setCurrentUserId(activeFallback.userId);
          setUserEmail(activeFallback.email);
          setIsAdmin(true);
          setGestorUnlocked(Boolean(gestorFlag));
          setIsGuest(false);
          setProfile({
            id: activeFallback.userId,
            display_name: 'Gestor Total',
            phone: null,
            zone: 'La Cruz',
            cedula: null,
            address: null,
            age: null,
            gender: null,
            avatar_url: null,
          });
          fetchPosts(activeFallback.userId);
          setScreen('home');
        } else {
          fetchPosts(null);
        }
      }
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true);
      }
      if (session?.user) {
        syncUserAccount(session.user.id, session.user.email || null);
      } else if (!readGestorSessionFlag() && !readGestorEligibleFlag()) {
        syncUserAccount(null, null);
      }
    });

    // Log unique visitor event once per browser device/day in app_events
    try {
      const todayKey = `vv_unique_visit_${new Date().toISOString().slice(0, 10)}`;
      if (!localStorage.getItem(todayKey)) {
        localStorage.setItem(todayKey, new Date().toISOString());
        supabase
          .from('app_events')
          .insert({
            event_type: 'unique_visit',
            entity_type: 'session',
            metadata: { path: window.location.pathname, enteredAt: new Date().toISOString() },
          })
          .then(() => {});
      }
    } catch {
      // ignore storage errors
    }

    // Log visit event quietly in app_events
    supabase
      .from('app_events')
      .insert({
        event_type: 'app_visit',
        entity_type: 'session',
        metadata: { path: window.location.pathname },
      })
      .then(() => {});

    return () => {
      subscription.unsubscribe();
    };
  }, [fetchPosts, fetchSettings, syncUserAccount]);

  const handleNavigate = (next: AppScreen, filterCategory?: string) => {
    playModuleSound(next);
    if (screen === 'vertice_box' && next !== 'vertice_box') {
      setActiveMediaOwner((cur) => (cur === 'cinehoy' || cur === 'tocadisco' ? null : cur));
    }
    if (next === 'marketplace') {
      setMarketFilter(filterCategory || 'all');
      setMarketQuery('');
    } else if (next === 'publish') {
      setPublishCategory(filterCategory === 'venta' ? 'compra_venta' : filterCategory || 'compra_venta');
      setPublishIntent(filterCategory === 'compra' ? 'compra' : 'venta');
    } else if (next === 'vertice_box') {
      setVerticeBoxTab(filterCategory === 'tocadisco' ? 'tocadisco' : 'cinehoy');
    }
    if (next !== 'mensajes') {
      setInitialMessageThread(null);
    }
    setScreen(next);
    trackAppEvent('screen_view', 'screen', next, filterCategory ? { category: filterCategory } : {});
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectPost = (post: ParsedPost) => {
    setSelectedPost(post);
    setPostViewCounts((prev) => {
      const next = { ...prev, [post.id]: (prev[post.id] || 0) + 1 };
      writePostViewsCache(next);
      return next;
    });
    trackAppEvent('post_view', 'post', post.id, { category: post.category, zone: post.zone });
  };

  const handleHomeSearch = (query: string) => {
    setMarketFilter('all');
    setMarketQuery(query);
    setScreen('marketplace');
    trackAppEvent('search', 'marketplace', query, { query });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    clearGestorSessionFlag();
    await supabase.auth.signOut();
    setIsGuest(false);
    setIsAdmin(false);
    setHasDbAdminRole(false);
    setGestorUnlocked(false);
    setPendingAccessKeyAttempt(null);
    setProfile(null);
    setCurrentUserId(null);
    setUserEmail(null);
    setScreen('splash');
  };

  const categoryScreenConfig = useMemo(() => {
    const map: Record<string, { title: string; subtitle: string; cat: string }> = {
      empleo: {
        title: 'Empleo en La Cruz',
        subtitle: 'Vacantes, oficios y oportunidades laborales locales.',
        cat: 'empleo',
      },
      inmuebles: {
        title: 'Inmuebles',
        subtitle: 'Casas, locales comerciales, habitaciones, fincas y lotes.',
        cat: 'inmuebles',
      },
      vehiculos: {
        title: 'Vehículos',
        subtitle: 'Motos, automóviles y maquinaria en La Cruz y zonas cercanas.',
        cat: 'vehiculos',
      },
      campo: {
        title: 'Productos del Campo',
        subtitle: 'Café, cosechas, insumos agropecuarios y producción directa de nuestras veredas.',
        cat: 'campo',
      },
      eventos: {
        title: 'Eventos y Agenda Local',
        subtitle: 'Ferias, cultura, deporte y encuentros comunitarios.',
        cat: 'eventos',
      },
    };
    return map[screen] || null;
  }, [screen]);

  if (screen === 'splash') {
    return (
      <SplashView
        brandTitle={visualSettings.brandTitle || 'Vértice Vivo'}
        subtitle={visualSettings.splashSubtitle}
        startLabel={visualSettings.ctaStartLabel}
        backgroundUrl={visualSettings.splashBgUrl}
        darkMode={darkMode}
        onToggleDark={toggleDark}
        onStart={() => setScreen('auth')}
      />
    );
  }

  if (screen === 'auth') {
    return (
      <AuthView
        darkMode={darkMode}
        onToggleDark={toggleDark}
        onBack={() => setScreen('splash')}
        onGuest={() => {
          setIsAdmin(false);
          setGestorUnlocked(false);
          setIsGuest(true);
          setScreen('home');
        }}
        onAuthSuccess={(opts) => {
          const resolvedUid = opts?.userId || null;
          const resolvedEmail = opts?.email || null;
          if (opts?.userId) {
            setCurrentUserId(opts.userId);
          }
          if (opts?.email) {
            setUserEmail(opts.email);
            const allowed = isExclusiveGestorEmail(opts.email);
            setIsAdmin(allowed && opts.gestorEligible !== false);
          }
          setIsGuest(false);
          setGestorUnlocked(false);
          if (opts?.isNewRegistration || !hasAcceptedRules(resolvedUid, resolvedEmail)) {
            setRulesModalOpen(true);
          }
          setScreen('home');
        }}
      />
    );
  }

  const isAppBgVideo = Boolean(
    effectiveVisualSettings.appBgImageUrl &&
      (/^data:video\//i.test(effectiveVisualSettings.appBgImageUrl) ||
        /\.(mp4|webm|mov|m4v)(\?|$)/i.test(effectiveVisualSettings.appBgImageUrl))
  );

  const customBgStyle: React.CSSProperties | undefined =
    effectiveVisualSettings.appBgColor || (effectiveVisualSettings.appBgImageUrl && !isAppBgVideo)
      ? {
          ...(effectiveVisualSettings.appBgColor
            ? { backgroundColor: effectiveVisualSettings.appBgColor }
            : {}),
          ...(effectiveVisualSettings.appBgImageUrl && !isAppBgVideo
            ? {
                backgroundImage: `linear-gradient(${
                  darkMode ? 'rgba(10, 16, 20, 0.72)' : 'rgba(248, 250, 252, 0.78)'
                }, ${
                  darkMode ? 'rgba(10, 16, 20, 0.78)' : 'rgba(248, 250, 252, 0.84)'
                }), url("${effectiveVisualSettings.appBgImageUrl}")`,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
                backgroundAttachment: 'fixed',
              }
            : {}),
        }
      : undefined;

  return (
    <div
      style={customBgStyle}
      className="relative min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-[#0e1419] text-slate-900 dark:text-slate-100 transition-colors"
    >
      {gmpQuotaExceeded && (
        <div className="bg-red-50 border-b border-red-200 text-red-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm flex items-center justify-center gap-3">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-red-950 hover:text-red-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}
      {isAppBgVideo && effectiveVisualSettings.appBgImageUrl && (
        <video
          src={effectiveVisualSettings.appBgImageUrl}
          autoPlay
          muted
          loop
          playsInline
          aria-hidden="true"
          className="fixed inset-0 w-full h-full object-cover opacity-20 pointer-events-none z-0"
        />
      )}
      {/* Desktop / Tablet Top Bar (compact mobile fit, green & yellow wordmark, global mute) */}
      <header className="sticky top-0 z-30 w-full bg-white/80 dark:bg-[#0e1419]/80 backdrop-blur-lg border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="max-w-[1600px] w-full mx-auto px-2 sm:px-5 h-16 sm:h-20 flex items-center justify-between gap-1 sm:gap-3 min-w-0">
          {/* Zone 1: Expressive Brand Wordmark — always shows full "Vértice VIVO" without clipping */}
          <button
            type="button"
            onClick={() => handleNavigate('home')}
            className="flex items-center gap-1 sm:gap-2.5 text-left whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BrandLogo size="sm" />
            {(!visualSettings.brandTitle ||
              visualSettings.brandTitle.trim().toLowerCase() === 'vértice vivo' ||
              visualSettings.brandTitle.trim().toLowerCase() === 'vertice vivo') ? (
              <span className="inline-flex items-baseline gap-1 leading-none select-none whitespace-nowrap">
                <span className="vv-wordmark font-extrabold text-[12px] sm:text-xl bg-gradient-to-r from-[#0d7a33] via-[#16b84e] to-[#f59e0b] dark:from-[#4ade80] dark:via-[#22c55e] dark:to-[#ffd62e] bg-clip-text text-transparent flex items-baseline">
                  <span className="text-[1.18em] leading-[0.88] font-black -mr-[0.03em] bg-gradient-to-b from-[#ffd62e] via-[#16b84e] to-[#0a5c26] dark:from-[#ffe066] dark:via-[#4ade80] dark:to-[#16b84e] bg-clip-text text-transparent">
                    V
                  </span>
                  <span>értice</span>
                </span>
                <span className="vv-wordmark-vivo font-black text-[10.5px] sm:text-base uppercase bg-gradient-to-r from-[#d97706] via-[#f59e0b] to-[#ffd62e] bg-clip-text text-transparent">
                  <span className="text-[1.12em] leading-[0.88] inline-block -mr-[0.01em]">V</span>IVO
                </span>
              </span>
            ) : (
              <span className="vv-wordmark font-extrabold text-[12px] sm:text-lg tracking-tight bg-gradient-to-r from-[#16b84e] to-[#f59e0b] bg-clip-text text-transparent whitespace-nowrap">
                {visualSettings.brandTitle}
              </span>
            )}
          </button>

          {/* Zone 2: Concise single-line nav links */}
          <nav className="hidden md:flex items-center gap-5 lg:gap-6 text-sm font-semibold text-slate-600 dark:text-slate-300">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              className={`hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'home' ? 'text-[#16b84e] font-bold' : ''
              }`}
            >
              Inicio
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('marketplace')}
              className={`hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'marketplace' ? 'text-[#16b84e] font-bold' : ''
              }`}
            >
              Anuncios
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('mototaxi')}
              className={`hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'mototaxi' || screen === 'domicilios' ? 'text-[#16b84e] font-bold' : ''
              }`}
            >
              Movilidad
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('foro')}
              className={`hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'foro' ? 'text-[#16b84e] font-bold' : ''
              }`}
            >
              Foro
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('perfil')}
              className={`hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                screen === 'perfil' ? 'text-[#16b84e] font-bold' : ''
              }`}
            >
              Perfil
            </button>
          </nav>

          {/* Zone 3: Global Mute + Inbox + Admin/Auth (compact on mobile so full wordmark fits) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={toggleGlobalMuted}
              aria-label={globalMuted ? 'Activar sonidos de la app' : 'Silenciar toda la app'}
              title={globalMuted ? 'Sonidos silenciados (toca para activar)' : 'Silenciar sonidos, emisora y juegos'}
              className={`min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] px-1 sm:px-2 flex items-center justify-center gap-1 rounded-xl border transition-colors cursor-pointer ${
                globalMuted
                  ? 'border-amber-300 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/40 text-amber-600 dark:text-[#ffd62e]'
                  : 'border-slate-200/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/50 text-[#16b84e] hover:border-[#16b84e]'
              }`}
            >
              {globalMuted ? <VolumeX className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Volume2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
              <span className="hidden xl:inline text-[11px] font-bold">
                {globalMuted ? 'Silencio' : 'Audio'}
              </span>
            </button>
            <button
              type="button"
              onClick={toggleDark}
              aria-label={darkMode ? 'Modo claro' : 'Modo oscuro'}
              className="md:hidden min-h-[34px] min-w-[34px] flex items-center justify-center rounded-xl border border-slate-200/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/50 cursor-pointer"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5 text-[#ffd62e]" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => handleNavigate('mensajes')}
              aria-label="Bandeja de mensajería"
              title="Bandeja de mensajería"
              className={`relative min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] px-1 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl border transition-colors cursor-pointer ${
                screen === 'mensajes'
                  ? 'border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e]'
                  : 'border-slate-200/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/50 hover:border-[#16b84e]'
              }`}
            >
              <Mail className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#16b84e]" />
              <span className="hidden lg:inline text-xs font-semibold">Bandeja</span>
              {unreadMessagesCount > 0 && (
                <span className="absolute -top-1.5 -right-1 text-xs sm:text-sm font-black leading-none tabular-nums text-amber-600/90 dark:text-[#ffd62e]/90 pointer-events-none select-none">
                  {unreadMessagesCount}
                </span>
              )}
            </button>
            {isAdmin && !isGuest && (
              <button
                type="button"
                onClick={() => handleNavigate('admin')}
                aria-label="Gestor Total"
                title="Control total · Gestor Total"
                className={`hidden sm:flex min-h-[40px] min-w-[40px] sm:px-3 items-center justify-center gap-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                  screen === 'admin'
                    ? 'border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e]'
                    : 'border-slate-200/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/50 hover:border-[#16b84e]'
                }`}
              >
                <Shield className="w-4 h-4 text-[#16b84e] shrink-0" />
                <span className="hidden lg:inline">Gestor Total</span>
              </button>
            )}
            {isGuest && (
              <button
                type="button"
                onClick={() => setScreen('auth')}
                className="min-h-[36px] sm:min-h-[40px] px-2.5 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-[11px] sm:text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Ingresar
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 pt-4 pb-24 md:pb-10">
        {screen === 'home' && !isGuest && currentUserId && (
          <div className="mb-4 flex flex-col items-center justify-center text-center px-4 py-3">
            <button
              type="button"
              onClick={() => handleNavigate('perfil')}
              className="flex flex-col items-center gap-2 cursor-pointer group"
            >
              {profile?.avatar_url ? (
                <img
                  src={profile.avatar_url}
                  alt={profile.display_name || 'Mi perfil'}
                  referrerPolicy="no-referrer"
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover ring-4 shadow-lg group-hover:scale-[1.03] transition-transform ${
                    presence === 'activo' ? 'ring-[#16b84e]' : 'ring-white'
                  }`}
                />
              ) : (
                <div
                  className={`w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-white/80 dark:bg-slate-800/80 backdrop-blur-sm ring-4 flex items-center justify-center shadow-lg ${
                    presence === 'activo' ? 'ring-[#16b84e]' : 'ring-white'
                  }`}
                >
                  <User className="w-10 h-10 text-[#16b84e]" />
                </div>
              )}
              <span className="font-display font-extrabold text-lg sm:text-xl text-slate-900 dark:text-white leading-tight drop-shadow-xs">
                {profile?.display_name || 'Mi perfil'}
              </span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (navigator.clipboard) {
                  navigator.clipboard.writeText(currentUserId).catch(() => {});
                }
                setCopiedHomeId(true);
                window.setTimeout(() => setCopiedHomeId(false), 2000);
              }}
              title="Copiar ID de usuario"
              className="mt-1.5 inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/70 dark:bg-slate-900/60 hover:bg-white/90 dark:hover:bg-slate-900/80 backdrop-blur-sm border border-slate-200/80 dark:border-slate-700/80 text-[11px] font-mono text-slate-700 dark:text-slate-200 cursor-pointer transition-colors"
            >
              <span className="truncate max-w-[230px] sm:max-w-none">
                {copiedHomeId ? 'ID copiado' : `ID: ${currentUserId}`}
              </span>
              {copiedHomeId ? (
                <Check className="w-3 h-3 text-[#16b84e] shrink-0" />
              ) : (
                <Copy className="w-3 h-3 text-[#16b84e] shrink-0" />
              )}
            </button>
          </div>
        )}

        <div className={`mb-4 flex items-center gap-2 ${screen !== 'home' ? 'justify-between' : 'justify-end'}`}>
          {screen !== 'home' && (
            <>
              <button
                type="button"
                onClick={() => handleNavigate('home')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/95 dark:bg-[#161f27]/95 border border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/50 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#16b84e]" />
                <span>Volver al inicio</span>
              </button>
              {screen === 'admin' ? (
                <span className="min-h-[34px] px-3 py-1 rounded-full bg-[#16b84e]/15 border border-[#16b84e]/40 text-[#0f8f3b] dark:text-[#4ade80] text-xs font-extrabold inline-flex items-center gap-1.5 tabular-nums">
                  <span className="font-semibold">Número de registros:</span>
                  <span>{moduleCountsData.totalRecords}</span>
                </span>
              ) : typeof moduleCountsData.byScreen[screen] === 'number' ? (
                <span className="min-h-[34px] px-3 py-1 rounded-full bg-white/95 dark:bg-[#161f27]/95 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs font-extrabold inline-flex items-center gap-1.5 tabular-nums shadow-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    Número de registros:
                  </span>
                  <span className="text-[#16b84e]">{moduleCountsData.byScreen[screen]}</span>
                  <span className="hidden sm:inline font-semibold text-slate-500 dark:text-slate-400">
                    {getModuleUnitLabel(screen, moduleCountsData.byScreen[screen] || 0)}
                  </span>
                </span>
              ) : null}
            </>
          )}
          {screen === 'home' && (
            <div className="flex items-center gap-2 flex-wrap">
              <PWAInstallButton variant="compact" />
              {isAdmin && !isGuest && (
                <button
                  type="button"
                  onClick={() => handleNavigate('admin')}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-[#16b84e] dark:hover:bg-[#16b84e] dark:hover:text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Shield className="w-4 h-4 text-[#16b84e] shrink-0" />
                  <span>Gestor Total</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setInfoModalOpen(true)}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#161f27]/95 border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
              >
                <HelpCircle className="w-4 h-4 text-[#16b84e]" />
                <span>ayuda / información</span>
              </button>
              {!isGuest && (
                <button
                  type="button"
                  onClick={openThemeModal}
                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/95 dark:bg-[#161f27]/95 border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer"
                >
                  <Palette className="w-4 h-4 text-[#16b84e]" />
                  <span>editar tema</span>
                </button>
              )}
            </div>
          )}
        </div>

        {screen === 'home' && (
          <HomeView
            visualSettings={effectiveVisualSettings}
            posts={posts}
            favorites={favorites}
            postRatings={postRatings}
            isGuest={isGuest}
            unreadMessagesCount={unreadMessagesCount}
            forumTodayCount={forumTodayCount}
            moduleCounts={moduleCountsData.byScreen}
            radioStations={allRadios}
            activeRadio={activeRadio}
            radioPlaying={radioPlaying}
            radioBuffering={radioBuffering}
            radioError={radioError}
            onPlayRadio={handlePlayRadio}
            onStopRadio={handleStopRadio}
            onNavigate={handleNavigate}
            onSearch={handleHomeSearch}
            onToggleFavorite={toggleFavorite}
            onSelectPost={handleSelectPost}
            onGoToAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'marketplace' && (
          <MarketplaceView
            title="Compra, Venta y Anuncios"
            subtitle="Publicaciones verificadas de la comunidad en La Cruz, Nariño."
            posts={posts}
            initialCategory={marketFilter}
            initialQuery={marketQuery}
            favorites={favorites}
            postRatings={postRatings}
            postViewCounts={postViewCounts}
            isGuest={isGuest}
            currentUserId={currentUserId}
            onToggleFavorite={toggleFavorite}
            onSelectPost={handleSelectPost}
            onPublishClick={() => handleNavigate('publish')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || 'Anuncio en Vértice Vivo',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {categoryScreenConfig && (
          <MarketplaceView
            key={screen}
            title={categoryScreenConfig.title}
            subtitle={categoryScreenConfig.subtitle}
            posts={posts}
            initialCategory={categoryScreenConfig.cat}
            favorites={favorites}
            postRatings={postRatings}
            postViewCounts={postViewCounts}
            isGuest={isGuest}
            currentUserId={currentUserId}
            onToggleFavorite={toggleFavorite}
            onSelectPost={handleSelectPost}
            onPublishClick={() => handleNavigate('publish', categoryScreenConfig.cat)}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || categoryScreenConfig.title,
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'favoritos' && (() => {
          const favPosts = [...posts.filter((p) => favorites.includes(p.id))].sort(
            (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
          );
          const groupedByCat = favPosts.reduce<Record<string, typeof favPosts>>((acc, item) => {
            const key = item.category || 'otros';
            if (!acc[key]) acc[key] = [];
            acc[key].push(item);
            return acc;
          }, {});
          const catEntries = Object.entries(groupedByCat);

          return (
            <div className="space-y-6">
              {favoriteSellers.length > 0 && (
                <section className="space-y-3">
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    Perfiles y tiendas favoritas ({favoriteSellers.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                    {favoriteSellers.map((seller) => (
                      <div
                        key={seller.userId}
                        className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3 shadow-sm"
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] font-bold flex items-center justify-center shrink-0">
                            {seller.name.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-display font-bold text-sm truncate">{seller.name}</p>
                            <p className="text-xs text-slate-500 truncate">
                              {seller.zone || 'La Cruz, Nariño'}
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleFavoriteSeller(seller)}
                          aria-label="Quitar perfil de favoritos"
                          className="min-h-[40px] min-w-[40px] rounded-xl text-amber-500 dark:text-[#ffd62e] flex items-center justify-center cursor-pointer"
                        >
                          <Heart className="w-4 h-4 fill-current" />
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                    Mis Favoritos
                  </h1>
                  <HelpTip
                    title="Mis Favoritos"
                    text="Aquí ves con su imagen todos los anuncios, negocios y perfiles en los que tocaste el corazón, ordenados por categoría y fecha."
                  />
                </div>
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Organizados por categoría y ordenados de la publicación más reciente a la más antigua.
                </p>
              </div>

              {catEntries.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center">
                  <p className="font-display font-bold text-base text-slate-800 dark:text-slate-200">
                    Todavía no tienes publicaciones guardadas
                  </p>
                  <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
                    Toca el corazón en cualquier anuncio, tienda o publicación para guardarla aquí.
                  </p>
                </div>
              ) : (
                <div className="space-y-6">
                  {catEntries.map(([catKey, items]) => (
                    <section key={catKey} className="space-y-3">
                      <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-2">
                        <h2 className="font-display text-base sm:text-lg font-extrabold text-slate-900 dark:text-white">
                          {CATEGORY_LABELS[catKey] || catKey}
                        </h2>
                        <span className="text-xs font-bold text-[#16b84e] tabular-nums">
                          {items.length} {items.length === 1 ? 'guardado' : 'guardados'}
                        </span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5">
                        {items.map((post) => {
                          const thumb = post.meta.bannerImage || post.meta.images?.[0];
                          return (
                            <div
                              key={post.id}
                              className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col justify-between hover:border-[#16b84e]/60 transition-colors"
                            >
                              <button
                                type="button"
                                onClick={() => handleSelectPost(post)}
                                className="text-left flex-1 cursor-pointer"
                              >
                                {thumb ? (
                                  <img
                                    src={thumb}
                                    alt={post.title}
                                    referrerPolicy="no-referrer"
                                    className="w-full h-40 object-cover bg-slate-100 dark:bg-slate-800"
                                  />
                                ) : (
                                  <div className="w-full h-40 bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-emerald-950/30 dark:to-slate-900 flex flex-col items-center justify-center gap-1 text-slate-400">
                                    <Heart className="w-7 h-7 text-[#16b84e]/60" />
                                    <span className="text-[11px] font-semibold">Sin imagen</span>
                                  </div>
                                )}
                                <div className="p-3.5 space-y-1">
                                  <p className="text-[10px] font-bold uppercase tracking-wide text-[#16b84e] tabular-nums">
                                    {new Date(post.created_at).toLocaleDateString('es-CO', {
                                      day: '2-digit',
                                      month: 'short',
                                      year: 'numeric',
                                    })}{' '}
                                    · {post.zone}
                                  </p>
                                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                                    {post.title}
                                  </h3>
                                  <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                    {post.cleanDescription}
                                  </p>
                                </div>
                              </button>
                              <div className="px-3.5 pb-3 pt-1 flex items-center justify-between border-t border-slate-100 dark:border-slate-800/80">
                                <button
                                  type="button"
                                  onClick={() => handleSelectPost(post)}
                                  className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer"
                                >
                                  Ver detalle
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleFavorite(post.id)}
                                  aria-label="Quitar de favoritos"
                                  className="min-h-[34px] min-w-[34px] rounded-xl text-amber-500 dark:text-[#ffd62e] hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center justify-center cursor-pointer"
                                >
                                  <Heart className="w-4 h-4 fill-current" />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          );
        })()}

        {screen === 'publish' && (
          <PublishView
            currentUserId={currentUserId}
            profile={profile}
            savedPaymentMethods={userPaymentMethods}
            initialCategory={publishCategory}
            initialIntent={publishIntent}
            onPublished={() => fetchPosts(currentUserId)}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {(screen === 'mototaxi' || screen === 'domicilios') && (
          <MobilityView
            initialTab={screen === 'domicilios' ? 'domicilios' : 'mototaxi'}
            posts={posts}
            myPosts={myPosts}
            directMessages={directMessages}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            favorites={favorites}
            postRatings={postRatings}
            onToggleFavorite={toggleFavorite}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onRefreshMessages={() => fetchDirectMessages(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || 'Servicio de movilidad / domicilio',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'subastas' && (
          <AuctionsView
            posts={posts}
            myPosts={myPosts}
            scheduleText={visualSettings.auctionScheduleText}
            currentUserId={currentUserId}
            profile={profile}
            isAdmin={isAdmin && gestorUnlocked}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'empenos' && (
          <PawnView
            posts={posts}
            pawnServiceEnabled={visualSettings.pawnServiceEnabled ?? true}
            pawnActiveDays={
              visualSettings.pawnActiveDays || [
                'Lunes',
                'Martes',
                'Miércoles',
                'Jueves',
                'Viernes',
                'Sábado',
              ]
            }
            pawnScheduleText={visualSettings.pawnScheduleText}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'directorio' && (
          <DirectoryView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            savedPaymentMethods={userPaymentMethods}
            favorites={favorites}
            postRatings={postRatings}
            isGuest={isGuest}
            onToggleFavorite={toggleFavorite}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'foro' && (
          <ForumView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onBack={() => handleNavigate('home')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postTitle: 'Mensaje privado (Foro Chat)',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'bolsa' && (
          <BolsaView
            visualSettings={visualSettings}
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onRequireAuth={() => setScreen('auth')}
            onUpdateBolsaNotice={async (notice: string) => {
              const nextSettings = { ...visualSettings, bolsaMarketNotice: notice.trim() || undefined };
              setVisualSettings(nextSettings);
              try {
                localStorage.setItem('vv_visual_config_backup', JSON.stringify(nextSettings));
              } catch {
                // ignore
              }
              await supabase.from('app_settings').upsert({
                setting_key: 'visual_config',
                setting_value: nextSettings,
                updated_by: currentUserId || null,
                updated_at: new Date().toISOString(),
              });
            }}
            onBack={() => handleNavigate('home')}
          />
        )}

        {screen === 'mall' && (
          <MallView
            posts={posts}
            currentUserId={currentUserId}
            isGuest={isGuest}
            profile={profile}
            onRequireAuth={() => setScreen('auth')}
            onSelectPost={handleSelectPost}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onRefreshMessages={() => fetchDirectMessages(currentUserId)}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || 'Tienda en Centro Comercial Virtual',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'mascotas' && (
          <PetAdoptionView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postTitle: 'Adopción de mascotas',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'perdidos' && (
          <LostFoundView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postTitle: 'Objetos perdidos',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'gps' && (
          <GpsDirectoryView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || 'Mapa GPS Vértice Vivo',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'farmacias_turno' && (
          <PharmaciesOnDutyView
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onRequireAuth={() => setScreen('auth')}
            onOpenPrivateMessage={(target) => {
              setInitialMessageThread({
                otherUserId: target.userId,
                otherUserName: target.name,
                otherUserAvatar: target.avatar || undefined,
                postId: target.postId,
                postTitle: target.postTitle || 'Farmacias de Turno',
              });
              handleNavigate('mensajes');
            }}
          />
        )}

        {screen === 'vertice_box' && (
          <VerticeBoxView
            initialTab={verticeBoxTab}
            visualSettings={visualSettings}
            posts={posts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            isAdmin={isAdmin}
            globalMuted={globalMuted}
            activeMediaOwner={activeMediaOwner}
            onMediaOwnerChange={setActiveMediaOwner}
            onMediaConflict={showMediaConflict}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onUpdateVerticeBoxSettings={async (patch) => {
              const nextSettings = { ...visualSettings, ...patch };
              setVisualSettings(nextSettings);
              try {
                localStorage.setItem('vv_visual_config_backup', JSON.stringify(nextSettings));
              } catch {
                // ignore
              }
              await supabase.from('app_settings').upsert({
                setting_key: 'visual_config',
                setting_value: nextSettings,
                updated_by: currentUserId || null,
                updated_at: new Date().toISOString(),
              });
            }}
            onRequireAuth={() => setScreen('auth')}
            onBack={() => handleNavigate('home')}
          />
        )}

        {screen === 'emisoras' && (
          <RadioView
            stations={allRadios}
            activeStation={activeRadio}
            isPlaying={radioPlaying}
            isBuffering={radioBuffering}
            playerError={radioError}
            muted={radioMuted}
            volume={radioVolume}
            whatsappOfficial={visualSettings.whatsappOfficial}
            isGuest={isGuest}
            onPlayStation={handlePlayRadio}
            onStop={handleStopRadio}
            onToggleMute={() => setRadioMuted((m) => !m)}
            onChangeVolume={(v) => {
              setRadioMuted(false);
              setRadioVolume(v);
            }}
            onAddCustomStation={(item) => setCustomRadios((prev) => [item, ...prev])}
            onRemoveCustomStation={(id) => {
              if (activeRadioId === id) handleStopRadio();
              setCustomRadios((prev) => prev.filter((r) => r.id !== id));
            }}
          />
        )}

        {screen === 'info' && (
          <InfoView
            whatsappOfficial={visualSettings.whatsappOfficial}
            contactEmail={visualSettings.contactEmail}
            socialFacebook={visualSettings.socialFacebook}
            socialInstagram={visualSettings.socialInstagram}
            socialTiktok={visualSettings.socialTiktok}
            socialYoutube={visualSettings.socialYoutube}
            socialX={visualSettings.socialX}
            socialThreads={visualSettings.socialThreads}
            isGuest={isGuest}
            onOpenRadio={() => handleNavigate('emisoras')}
          />
        )}

        {screen === 'calendario' && (
          <CalendarView
            posts={posts}
            notes={calendarNotes}
            auctionScheduleText={visualSettings.auctionScheduleText}
            isGuest={isGuest}
            onAddNote={handleAddCalendarNote}
            onDeleteNote={handleDeleteCalendarNote}
            onSelectPost={handleSelectPost}
            onNavigate={handleNavigate}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'lugares' && (
          <PhotoPlacesView
            posts={posts}
            myPosts={myPosts}
            currentUserId={currentUserId}
            profile={profile}
            favorites={favorites}
            postRatings={postRatings}
            isGuest={isGuest}
            onToggleFavorite={toggleFavorite}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'mensajes' && (
          <MessagesView
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            messages={directMessages}
            initialThread={initialMessageThread}
            onRefreshMessages={() => fetchDirectMessages(currentUserId)}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'juegos' && (
          <GamesView
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            globalMuted={globalMuted}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'perfil' && (
          <ProfileView
            currentUserId={currentUserId}
            userEmail={userEmail}
            profile={profile}
            myPosts={myPosts}
            allPublishedPosts={posts}
            favorites={favorites}
            favoriteSellers={favoriteSellers}
            savedPaymentMethods={userPaymentMethods}
            userRating={myProfileRating}
            isAdmin={isAdmin}
            isGuest={isGuest}
            darkMode={darkMode}
            presence={presence}
            unreadMessagesCount={unreadMessagesCount}
            onChangePresence={handlePresenceChange}
            onToggleDark={toggleDark}
            onProfileUpdated={setProfile}
            onSavePaymentMethods={handleSavePaymentMethods}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onToggleFavorite={toggleFavorite}
            onToggleFavoriteSeller={toggleFavoriteSeller}
            onSelectPost={handleSelectPost}
            onOpenAdmin={() => handleNavigate('admin')}
            onOpenMessages={() => handleNavigate('mensajes')}
            onOpenGames={() => handleNavigate('juegos')}
            onLogout={handleLogout}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'admin' && currentUserId && (
          !gestorUnlocked ? (
            <GestorTotalGate
              currentUserId={currentUserId}
              userEmail={userEmail}
              pendingAccessKeyAttempt={pendingAccessKeyAttempt}
              onConsumePendingAttempt={() => setPendingAccessKeyAttempt(null)}
              onUnlocked={() => setGestorUnlocked(true)}
              onCancel={() => handleNavigate('home')}
            />
          ) : isAdmin ? (
            <AdminView
              currentUserId={currentUserId}
              userEmail={userEmail}
              hasDbAdminRole={hasDbAdminRole}
              visualSettings={visualSettings}
              moduleBreakdown={moduleCountsData.breakdown}
              totalAllModuleRecords={moduleCountsData.totalRecords}
              onSettingsUpdated={setVisualSettings}
              onRefreshPublicPosts={() => fetchPosts(currentUserId)}
              onRefreshAdminStatus={async () => {
                const { data } = await supabase.auth.getSession();
                const sessionUser = data.session?.user;
                if (sessionUser) {
                  await syncUserAccount(sessionUser.id, sessionUser.email || null);
                  return;
                }
                if (currentUserId) {
                  const ok = await tryAutoRegisterAdminRole(currentUserId);
                  setHasDbAdminRole(ok);
                }
              }}
            />
          ) : null
        )}
      </main>

      {/* Persistent In-App Audio Element */}
      <audio
        ref={audioRef}
        preload="none"
        onPlaying={() => {
          setRadioPlaying(true);
          setRadioBuffering(false);
          setRadioError(null);
          setActiveMediaOwner('radio');
        }}
        onPause={() => {
          setRadioPlaying(false);
          setActiveMediaOwner((cur) => (cur === 'radio' ? null : cur));
        }}
        onWaiting={() => setRadioBuffering(true)}
        onError={() => {
          setRadioBuffering(false);
          setRadioPlaying(false);
          setActiveMediaOwner((cur) => (cur === 'radio' ? null : cur));
          setRadioError('La transmisión de audio se interrumpió. Pulsa Play para reconectar.');
        }}
      />

      {/* Audio exclusivity toast */}
      {mediaConflictMsg && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 max-w-md w-[calc(100%-24px)] rounded-2xl bg-slate-950/95 text-white border border-[#ffd62e]/80 px-4 py-3 shadow-2xl flex items-center justify-between gap-3 vv-pop-in"
        >
          <p className="text-xs font-semibold leading-snug">{mediaConflictMsg}</p>
          <button
            type="button"
            onClick={() => setMediaConflictMsg(null)}
            aria-label="Cerrar aviso de audio"
            className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Compact Persistent Mini Radio Bar across other screens */}
      {activeRadio && screen !== 'emisoras' && (
        <div className="fixed bottom-18 md:bottom-4 right-3 left-3 md:left-auto md:w-96 z-40 rounded-2xl bg-[#0d3b20] text-white shadow-xl border border-white/15 px-3.5 py-2.5 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => handleNavigate('emisoras')}
            className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
          >
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <Radio className={`w-4 h-4 text-[#ffd62e] ${radioPlaying ? 'animate-pulse' : ''}`} />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-wider text-[#ffd62e]">
                {radioBuffering ? 'Conectando...' : radioPlaying ? 'Sonando en vivo' : 'En pausa'}
              </p>
              <p className="text-xs font-bold truncate">{activeRadio.name}</p>
            </div>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => handlePlayRadio(activeRadio)}
              aria-label={radioPlaying ? 'Pausar emisora' : 'Reproducir emisora'}
              className="w-9 h-9 rounded-xl bg-white text-[#0d3b20] flex items-center justify-center cursor-pointer"
            >
              {radioPlaying ? (
                <Pause className="w-4 h-4 fill-current" />
              ) : (
                <Play className="w-4 h-4 fill-current ml-0.5" />
              )}
            </button>
            <button
              type="button"
              onClick={handleStopRadio}
              aria-label="Detener emisora"
              className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer"
            >
              <Square className="w-3.5 h-3.5 fill-current" />
            </button>
          </div>
        </div>
      )}

      {/* Floating Incoming Private Message Alert Toast */}
      {incomingMsgToast && screen !== 'mensajes' && (
        <div
          role="alert"
          className="fixed top-20 right-3 left-3 sm:left-auto sm:w-96 z-50 rounded-2xl bg-[#0d3b20] text-white border-2 border-[#ffd62e] shadow-2xl p-3.5 flex items-start gap-3 vv-pop-in"
        >
          {incomingMsgToast.senderAvatar ? (
            <img
              src={incomingMsgToast.senderAvatar}
              alt={incomingMsgToast.senderName}
              referrerPolicy="no-referrer"
              className="w-10 h-10 rounded-full object-cover ring-2 ring-[#ffd62e] shrink-0"
            />
          ) : (
            <div className="w-10 h-10 rounded-full bg-[#16b84e] text-white font-display font-extrabold text-sm flex items-center justify-center shrink-0">
              {incomingMsgToast.senderName.slice(0, 1).toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0 space-y-1.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[10px] font-bold uppercase tracking-wider text-[#ffd62e]">
                  Nuevo mensaje privado
                </p>
                <p className="text-sm font-extrabold truncate">{incomingMsgToast.senderName}</p>
              </div>
              <button
                type="button"
                aria-label="Cerrar alerta de mensaje"
                onClick={() => setIncomingMsgToast(null)}
                className="w-7 h-7 rounded-full hover:bg-white/15 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-emerald-50/90 line-clamp-2">{incomingMsgToast.text}</p>
            <div className="flex items-center gap-2 pt-0.5">
              <button
                type="button"
                onClick={() => {
                  const target = incomingMsgToast;
                  setIncomingMsgToast(null);
                  setInitialMessageThread({
                    otherUserId: target.senderId,
                    otherUserName: target.senderName,
                    otherUserAvatar: target.senderAvatar,
                    postId: target.postId || undefined,
                    postTitle: target.postTitle || 'Mensaje privado',
                  });
                  handleNavigate('mensajes');
                }}
                className="min-h-[34px] px-3.5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                Leerlo
              </button>
              <button
                type="button"
                onClick={() => setIncomingMsgToast(null)}
                className="min-h-[34px] px-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory Community Rules & Legal Commitment Modal */}
      {rulesModalOpen && !isGuest && (
        <RulesAgreementModal
          userName={profile?.display_name || userEmail}
          onAccept={handleAcceptRules}
          onDecline={handleDeclineRules}
        />
      )}

      {/* Mobile Bottom Tab Bar (Thumb Zone, <= 15% viewport height) */}
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-safe bg-white/95 dark:bg-[#131b22]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {[
          { id: 'home' as AppScreen, label: 'Inicio', icon: Home },
          { id: 'marketplace' as AppScreen, label: 'Anuncios', icon: Megaphone },
          { id: 'publish' as AppScreen, label: 'Publicar', icon: PlusSquare },
          { id: 'mensajes' as AppScreen, label: 'Bandeja', icon: Mail, badge: unreadMessagesCount },
          { id: 'perfil' as AppScreen, label: 'Perfil', icon: User },
        ].map((item) => {
          const Icon = item.icon;
          const active = screen === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavigate(item.id)}
              className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors cursor-pointer ${
                active ? 'text-[#16b84e]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span>{item.label}</span>
              {item.badge && item.badge > 0 ? (
                <span className="absolute top-0.5 right-3 text-sm font-black leading-none tabular-nums text-amber-600/90 dark:text-[#ffd62e]/90 pointer-events-none select-none">
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>

      {/* Post Detail Modal */}
      {selectedPost && (
        <PostDetailModal
          post={selectedPost}
          currentUserId={currentUserId}
          profile={profile}
          isGuest={isGuest}
          isFavorite={favorites.includes(selectedPost.id)}
          isSellerFavorite={Boolean(
            selectedPost.owner_id &&
              favoriteSellers.some((s) => s.userId === selectedPost.owner_id)
          )}
          ratingInfo={postRatings[selectedPost.id]}
          viewCount={postViewCounts[selectedPost.id] || 0}
          onToggleFavorite={toggleFavorite}
          onToggleFavoriteSeller={toggleFavoriteSeller}
          onCommentSubmitted={(comment) =>
            setAllComments((prev) => [comment, ...prev])
          }
          onRefreshPosts={() => fetchPosts(currentUserId)}
          onClose={() => setSelectedPost(null)}
          onRequireAuth={() => {
            setSelectedPost(null);
            setScreen('auth');
          }}
          onMessageSent={(target) => {
            setSelectedPost(null);
            setInitialMessageThread(target);
            fetchDirectMessages(currentUserId);
            setScreen('mensajes');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          allPosts={posts}
          onRefreshMessages={() => fetchDirectMessages(currentUserId)}
        />
      )}
      {recoveryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Establecer nueva contraseña"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl">
            <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Crear nueva contraseña
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Ingresa tu nueva contraseña segura para volver a ingresar a tu cuenta.
            </p>
            <input
              type="password"
              minLength={6}
              value={recoveryPassword}
              onChange={(e) => setRecoveryPassword(e.target.value)}
              placeholder="Nueva contraseña (mínimo 6 caracteres)"
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            {recoveryMsg && (
              <p className="text-xs font-semibold text-[#16b84e]">{recoveryMsg}</p>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setRecoveryOpen(false);
                  setRecoveryPassword('');
                  setRecoveryMsg(null);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                cerrar
              </button>
              <button
                type="button"
                onClick={async () => {
                  if (recoveryPassword.trim().length < 6) {
                    setRecoveryMsg('La contraseña debe tener al menos 6 caracteres.');
                    return;
                  }
                  const { error } = await supabase.auth.updateUser({
                    password: recoveryPassword.trim(),
                  });
                  if (error) {
                    setRecoveryMsg(`Error al actualizar: ${error.message}`);
                    return;
                  }
                  setRecoveryMsg('¡Contraseña actualizada correctamente!');
                  setTimeout(() => {
                    setRecoveryOpen(false);
                    setRecoveryPassword('');
                    setRecoveryMsg(null);
                  }, 1400);
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
              >
                guardar nueva contraseña
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Global Editar Tema Modal */}
      {themeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Editar tema de la aplicación"
        >
          <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Palette className="w-5 h-5 text-[#16b84e]" />
                <span>Editar tema de la aplicación</span>
              </h2>
              <button
                type="button"
                onClick={() => setThemeModalOpen(false)}
                aria-label="Cerrar editor de tema"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Color principal de botones y acentos
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={themePrimaryDraft}
                    onChange={(e) => setThemePrimaryDraft(e.target.value)}
                    className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                  {['#16b84e', '#0d9488', '#2563eb', '#d97706', '#dc2626'].map((hex) => (
                    <button
                      key={hex}
                      type="button"
                      onClick={() => setThemePrimaryDraft(hex)}
                      style={{ backgroundColor: hex }}
                      className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                        themePrimaryDraft.toLowerCase() === hex ? 'border-slate-900 dark:border-white scale-110' : 'border-transparent'
                      }`}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1.5">
                  Color de fondo de toda la app
                </label>
                <div className="flex items-center gap-2">
                  <input
                    type="color"
                    value={themeBgColorDraft || (darkMode ? '#0e1419' : '#f8fafc')}
                    onChange={(e) => setThemeBgColorDraft(e.target.value)}
                    className="w-11 h-10 rounded-xl border border-slate-300 dark:border-slate-700 cursor-pointer"
                  />
                  <input
                    type="text"
                    value={themeBgColorDraft}
                    onChange={(e) => setThemeBgColorDraft(e.target.value)}
                    placeholder="Ej. #ecfdf5 o vacío por defecto"
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                  />
                  {themeBgColorDraft && (
                    <button
                      type="button"
                      onClick={() => setThemeBgColorDraft('')}
                      className="min-h-[38px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs cursor-pointer"
                    >
                      limpiar
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300">
                  Imagen de fondo para toda la aplicación
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="min-h-[40px] px-3.5 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#16b84e] inline-flex items-center gap-1.5 cursor-pointer">
                    <Upload className="w-4 h-4" />
                    <span>{themeUploading ? 'subiendo...' : 'subir imagen de fondo'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      disabled={themeUploading}
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        setThemeUploading(true);
                        setThemeStatusMsg(null);
                        if (currentUserId && !isGuest) {
                          const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
                          setThemeUploading(false);
                          if (error || !url) {
                            setThemeStatusMsg(error || 'No se pudo subir la imagen.');
                            return;
                          }
                          setThemeBgImageDraft(url);
                        } else {
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result === 'string') {
                              setThemeBgImageDraft(reader.result);
                            }
                            setThemeUploading(false);
                          };
                          reader.readAsDataURL(file);
                        }
                      }}
                    />
                  </label>
                  {themeBgImageDraft && (
                    <button
                      type="button"
                      onClick={() => setThemeBgImageDraft('')}
                      className="min-h-[38px] px-3 rounded-xl border border-amber-200 dark:border-amber-900/50 text-xs font-semibold text-amber-700 dark:text-amber-300 cursor-pointer"
                    >
                      quitar imagen
                    </button>
                  )}
                </div>
                {themeBgImageDraft && (
                  <div className="h-24 rounded-2xl overflow-hidden border border-slate-200 dark:border-slate-700">
                    <img
                      src={themeBgImageDraft}
                      alt="Vista previa de fondo"
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}
              </div>
            </div>

            {themeStatusMsg && (
              <p className="text-xs font-semibold text-[#16b84e]">{themeStatusMsg}</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={async () => {
                  setLocalThemeOverride({});
                  try {
                    localStorage.removeItem('vv_local_theme_override');
                  } catch {
                    // ignore
                  }
                  setThemePrimaryDraft(visualSettings.primaryColor || '#16b84e');
                  setThemeBgColorDraft('');
                  setThemeBgImageDraft('');
                  if (isAdmin && currentUserId) {
                    const nextGlobal: AppVisualSettings = {
                      ...visualSettings,
                      appBgColor: undefined,
                      appBgImageUrl: undefined,
                    };
                    await supabase.from('app_settings').upsert({
                      setting_key: 'visual_config',
                      setting_value: nextGlobal,
                      updated_by: currentUserId,
                      updated_at: new Date().toISOString(),
                    });
                    setVisualSettings(nextGlobal);
                  }
                  setThemeStatusMsg('Tema restablecido.');
                }}
                className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>restablecer</span>
              </button>

              <button
                type="button"
                onClick={async () => {
                  const nextOverride = {
                    primaryColor: themePrimaryDraft || '#16b84e',
                    appBgColor: themeBgColorDraft.trim() || '',
                    appBgImageUrl: themeBgImageDraft.trim() || '',
                  };
                  setLocalThemeOverride(nextOverride);
                  try {
                    localStorage.setItem('vv_local_theme_override', JSON.stringify(nextOverride));
                  } catch {
                    // ignore
                  }
                  if (isAdmin && currentUserId) {
                    const nextGlobal: AppVisualSettings = {
                      ...visualSettings,
                      primaryColor: nextOverride.primaryColor,
                      appBgColor: nextOverride.appBgColor || undefined,
                      appBgImageUrl: nextOverride.appBgImageUrl || undefined,
                    };
                    await supabase.from('app_settings').upsert({
                      setting_key: 'visual_config',
                      setting_value: nextGlobal,
                      updated_by: currentUserId,
                      updated_at: new Date().toISOString(),
                    });
                    setVisualSettings(nextGlobal);
                  }
                  setThemeModalOpen(false);
                }}
                className="min-h-[42px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer"
              >
                aplicar tema
              </button>
            </div>
          </div>
        </div>
      )}
      {/* Global Ayuda e Información Modal */}
      {infoModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Ayuda e información de Vértice Vivo"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
              <div className="flex items-center gap-4">
                <BrandLogo size="md" />
                <div>
                  <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    Vértice Vivo · La Cruz, Nariño
                  </h2>
                  <p className="text-xs font-bold text-[#16b84e] mt-0.5">
                    Vértice Vivo 0.1.0 · Versión 1.0
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                    Su tierra, su fuerza, su gente · Plataforma comunitaria integral
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Cerrar ayuda e información"
                className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div className="rounded-2xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 p-4 space-y-1.5">
                <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-[#16b84e]" />
                  <span>¿Por qué se creó la aplicación? (Objeto)</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  Vértice Vivo nació con el propósito de ayudar a mover el dinero en La Cruz, Nariño: impulsar el comercio, dar visibilidad a los negocios y emprendimientos locales para el crecimiento comunitario, facilitar encontrar todo lo que necesitas en un solo lugar y ayudarnos a mover con más facilidad por el municipio.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#16b84e]" />
                    <span>Misión</span>
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Conectar de forma directa a vendedores, compradores, campesinos, trabajadores, conductores verificados y familias de La Cruz a través de anuncios, directorio comercial, subastas en vivo, empeños, mototaxis con GPS, domicilios, empleo, eventos, emisoras y foro comunitario.
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-amber-500 dark:text-[#ffd62e]" />
                    <span>Visión</span>
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Convertirse en la red digital de referencia en La Cruz y el norte de Nariño para fortalecer la economía local, generar oportunidades reales de ingreso y hacer crecer unidos a toda nuestra comunidad.
                  </p>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-600 dark:text-slate-300 space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">
                  ¿Qué puedes hacer en Vértice Vivo 0.1.0 (Versión 1.0)?
                </p>
                <p>
                  Comprar y vender · Registrar negocios en el Directorio · Pedir o prestar servicio en Mototaxis y Domicilios con GPS · Participar en Subastas de sábado y domingo · Consultar Empeños, Empleo, Inmuebles, Vehículos, Campo, Eventos y Calendario · Escuchar las 3 emisoras locales · Chatear en el Foro y jugar en línea.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setInfoModalOpen(false);
                  handleNavigate('info');
                }}
                className="min-h-[40px] px-4 py-2 rounded-xl border border-[#16b84e] text-[#16b84e] text-xs font-bold cursor-pointer"
              >
                ver líneas de emergencia y guía local
              </button>
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                className="min-h-[40px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer"
              >
                entendido
              </button>
            </div>
          </div>
        </div>
      )}
      <OfflineIndicator />
    </div>
  );
}
