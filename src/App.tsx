import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowLeft,
  Check,
  Copy,
  Eye,
  Gamepad2,
  Heart,
  HelpCircle,
  Home,
  Mail,
  MapPin,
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
import { AppNoticeHost } from './components/AppNoticeHost';
import { AuctionsView } from './components/AuctionsView';
import { AuthView } from './components/AuthView';
import { BolsaView } from './components/BolsaView';
import { BrandLogo } from './components/BrandLogo';
import { CalendarNoteItem, CalendarView } from './components/CalendarView';
import { DirectoryView } from './components/DirectoryView';
import { ForumView } from './components/ForumView';
import { FloatingChatBubble } from './components/FloatingChatBubble';
import { GameKind, GamesView, PendingAutoRoom } from './components/GamesView';
import { GestorTotalGate } from './components/GestorTotalGate';
import { GpsDirectoryView } from './components/GpsDirectoryView';
import { HelpTip } from './components/HelpTip';
import { HomeView } from './components/HomeView';
import { InfoView } from './components/InfoView';
import { LocationSelectorModal } from './components/LocationSelectorModal';
import { LostFoundView } from './components/LostFoundView';
import { MallView } from './components/MallView';
import { MarketplaceView } from './components/MarketplaceView';
import { ActiveThreadTarget, MessagesView } from './components/MessagesView';
import { MobilityView } from './components/MobilityView';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PawnView } from './components/PawnView';
import { PetAdoptionView } from './components/PetAdoptionView';
import { PharmaciesOnDutyView } from './components/PharmaciesOnDutyView';
import { normalizePhoneActionTarget, PhoneActionModal, PhoneActionTarget } from './components/PhoneActionModal';
import { PhotoPlacesView } from './components/PhotoPlacesView';
import { PostDetailModal } from './components/PostDetailModal';
import { ProfileView } from './components/ProfileView';
import { PublishView } from './components/PublishView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { RadioView } from './components/RadioView';
import { RulesAgreementModal } from './components/RulesAgreementModal';
import { SplashView } from './components/SplashView';
import { SurveysView } from './components/SurveysView';
import { FacebookLiveCard } from './components/FacebookLiveCard';
import { TokenBankModal } from './components/TokenBankModal';
import { VerticeBoxTab, VerticeBoxView } from './components/VerticeBoxView';
import { VerticeChatbot } from './components/VerticeChatbot';
import { CATEGORY_LABELS, DEFAULT_RADIO_STATIONS } from './constants/assets';
import { emitGlobalDataSync, subscribeGlobalDataSync } from './lib/realtimeSync';
import {
  getMunicipalOverride,
  getPermDeletedMessageIds,
  loadMunicipalOverridesFromCloud,
  MunicipalOverridesMap,
  readMunicipalOverrides,
  syncPermDeletedMessagesFromCloud,
} from './lib/municipalSettings';
import { recordAuditEvent } from './lib/auditLog';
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
  emitForumCountChanged,
  filterTodayForumMessages,
  FORUM_CHAT_STORAGE_KEY,
  FORUM_COUNT_EVENT,
  loadTodayForumMessages,
} from './lib/forumDaily';
import {
  DEFAULT_LOCATION,
  formatLocationLabel,
  getForumChannelForLocation,
  isDefaultLaCruz,
  isSameLocation,
  loadActiveLocation,
  loadRegisteredLocation,
  LocationScope,
  postMatchesActiveLocation,
  saveActiveLocation,
  saveRegisteredLocation,
} from './lib/locationScope';
import { syncAppUnreadBadge } from './lib/appBadge';
import {
  clearNavState,
  isSameNavEntry,
  NavEntry,
  normalizeNavEntry,
  pushStackEntry,
  readInitialNavState,
  saveNavState,
  screenToHash,
} from './lib/navState';
import { runTopBackInterceptor } from './lib/backInterceptor';
import { VoiceCommandControl } from './components/VoiceCommandControl';
import { getFontCss, resolveTypography } from './lib/typography';
import {
  computeModuleCounts,
  getModuleUnitLabel,
} from './lib/moduleCounts';
import {
  getNotificationPermission,
  requestDeviceNotificationPermission,
  showDeviceNotification,
} from './lib/pushAlerts';
import {
  getOrCreateTabPresenceKey,
  OnlinePlatformUser,
  PLATFORM_PRESENCE_CHANNEL,
  PlatformGameInvite,
} from './lib/globalPresence';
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
  locationSelectorEnabled: false,
  storeLivesEnabled: true,
};

export default function App() {
  const initialNavRef = useRef(readInitialNavState());
  const navStackRef = useRef<NavEntry[]>(initialNavRef.current.stack);
  const selectedPostRef = useRef<ParsedPost | null>(null);
  const recoveryOpenRef = useRef<boolean>(false);
  const currentUserIdRef = useRef<string | null>(null);
  const isGuestRef = useRef<boolean>(false);
  const isHandlingPopRef = useRef<boolean>(false);

  const [screen, setScreen] = useState<AppScreen>(initialNavRef.current.current.screen);
  const [marketFilter, setMarketFilter] = useState<string>(initialNavRef.current.current.marketFilter);
  const [marketQuery, setMarketQuery] = useState<string>(initialNavRef.current.current.marketQuery);
  const [publishCategory, setPublishCategory] = useState<string>(initialNavRef.current.current.publishCategory);
  const [publishIntent, setPublishIntent] = useState<'compra' | 'venta' | 'servicio'>(initialNavRef.current.current.publishIntent);
  const [verticeBoxTab, setVerticeBoxTab] = useState<VerticeBoxTab>(initialNavRef.current.current.verticeBoxTab);

  const currentNavEntry: NavEntry = useMemo(
    () => ({
      screen,
      marketFilter,
      marketQuery,
      publishCategory,
      publishIntent,
      verticeBoxTab,
    }),
    [screen, marketFilter, marketQuery, publishCategory, publishIntent, verticeBoxTab]
  );
  const currentNavEntryRef = useRef<NavEntry>(currentNavEntry);
  const pushNavEntryRef = useRef<((nextEntry: NavEntry, shouldScroll?: boolean) => void) | null>(null);
  useEffect(() => {
    currentNavEntryRef.current = currentNavEntry;
    saveNavState(currentNavEntry, navStackRef.current);
  }, [currentNavEntry]);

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

  const [tokenBankOpen, setTokenBankOpen] = useState(false);
  const tokenBankOpenRef = useRef(false);
  useEffect(() => {
    tokenBankOpenRef.current = tokenBankOpen;
  }, [tokenBankOpen]);

  const [phoneActionTarget, setPhoneActionTarget] = useState<PhoneActionTarget | null>(null);
  const phoneActionTargetRef = useRef<PhoneActionTarget | null>(null);
  useEffect(() => {
    phoneActionTargetRef.current = phoneActionTarget;
  }, [phoneActionTarget]);

  const [notificationPermission, setNotificationPermission] = useState<
    'default' | 'granted' | 'denied' | 'unsupported'
  >(() => getNotificationPermission());

  const handleRequestNotifications = useCallback(async () => {
    const next = await requestDeviceNotificationPermission();
    setNotificationPermission(next);
  }, []);

  // Real-time platform presence (active users count + cross-screen game invites)
  const [onlineUsers, setOnlineUsers] = useState<OnlinePlatformUser[]>([]);
  const [gpsVisible, setGpsVisible] = useState<boolean>(() => {
    try {
      const raw = localStorage.getItem('vv_gps_visible_v1');
      return raw === null ? true : raw === '1';
    } catch {
      return true;
    }
  });
  const [myLiveCoords, setMyLiveCoords] = useState<{ lat: number; lng: number } | null>(null);
  const gpsVisibleRef = useRef<boolean>(gpsVisible);
  const myLiveCoordsRef = useRef<{ lat: number; lng: number } | null>(myLiveCoords);
  useEffect(() => {
    gpsVisibleRef.current = gpsVisible;
    try {
      localStorage.setItem('vv_gps_visible_v1', gpsVisible ? '1' : '0');
    } catch {
      // ignore
    }
  }, [gpsVisible]);
  useEffect(() => {
    myLiveCoordsRef.current = myLiveCoords;
  }, [myLiveCoords]);
  const [incomingPlatformInvite, setIncomingPlatformInvite] = useState<PlatformGameInvite | null>(null);
  const [pendingAutoRoom, setPendingAutoRoom] = useState<PendingAutoRoom | null>(null);
  const [platformNotice, setPlatformNotice] = useState<string | null>(null);
  const platformChannelRef = useRef<RealtimeChannel | null>(null);
  const presenceKeyRef = useRef<string>(getOrCreateTabPresenceKey(null));

  // Global delegated click listener for phone numbers (offers Call or WhatsApp choice)
  useEffect(() => {
    const onDocumentClick = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      const targetEl = e.target as HTMLElement | null;
      if (!targetEl) return;
      // Do not intercept links inside the PhoneActionModal itself
      if (targetEl.closest('[role="dialog"][aria-label="Elegir cómo contactar"]')) return;
      const anchor = targetEl.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor) return;
      const rawHref = anchor.getAttribute('href') || '';
      const lower = rawHref.toLowerCase();
      if (
        !lower.startsWith('tel:') &&
        !lower.includes('wa.me/') &&
        !lower.includes('api.whatsapp.com/send')
      ) {
        return;
      }
      const parsed = normalizePhoneActionTarget(rawHref);
      if (!parsed) return;
      e.preventDefault();
      e.stopPropagation();
      setPhoneActionTarget(parsed);
    };
    document.addEventListener('click', onDocumentClick, true);
    return () => document.removeEventListener('click', onDocumentClick, true);
  }, []);

  // Keep daily forum message count updated in real time even when outside the Forum screen
  useEffect(() => {
    if (screen === 'foro') return;
    const channel = supabase.channel('vv:foro:latinchat', {
      config: { broadcast: { self: false } },
    });
    channel
      .on('broadcast', { event: 'latinchat:msg' }, ({ payload }) => {
        const incoming = payload as { id?: string; createdAt?: string };
        if (!incoming?.id || !incoming?.createdAt) return;
        try {
          const existing = loadTodayForumMessages<{ id: string; createdAt: string }>(200);
          if (existing.some((m) => m.id === incoming.id)) return;
          const next = filterTodayForumMessages([...existing, incoming as { id: string; createdAt: string }]).slice(-120);
          localStorage.setItem(FORUM_CHAT_STORAGE_KEY, JSON.stringify(next));
          emitForumCountChanged(next.length);
        } catch {
          // ignore storage errors
        }
      })
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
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
  const [municipalOverrides, setMunicipalOverrides] = useState<MunicipalOverridesMap>(() =>
    readMunicipalOverrides()
  );
  useEffect(() => {
    let alive = true;
    void loadMunicipalOverridesFromCloud().then((ov) => {
      if (alive) setMunicipalOverrides(ov);
    });
    return () => {
      alive = false;
    };
  }, []);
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
  const infoModalOpenRef = useRef(false);
  useEffect(() => {
    infoModalOpenRef.current = infoModalOpen;
  }, [infoModalOpen]);
  const [activeLocation, setActiveLocation] = useState<LocationScope>(() => loadActiveLocation());
  const [registeredLocation, setRegisteredLocation] = useState<LocationScope | null>(() =>
    loadRegisteredLocation()
  );
  const [locationModalOpen, setLocationModalOpen] = useState(false);
  const locationModalOpenRef = useRef(false);
  useEffect(() => {
    locationModalOpenRef.current = locationModalOpen;
  }, [locationModalOpen]);
  const [devEmailCopied, setDevEmailCopied] = useState(false);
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

  const isLocationSelectorActive = effectiveVisualSettings.locationSelectorEnabled === true;
  const effectiveActiveLocation = isLocationSelectorActive ? activeLocation : DEFAULT_LOCATION;
  const effectiveLocationLabel = formatLocationLabel(effectiveActiveLocation);
  const isCustomCityActive = isLocationSelectorActive && !isDefaultLaCruz(effectiveActiveLocation);
  const isLockedOutOfLocation = Boolean(
    isLocationSelectorActive &&
      registeredLocation &&
      !isSameLocation(registeredLocation, effectiveActiveLocation)
  );
  const locationFilteredPosts = useMemo(() => {
    if (!isLocationSelectorActive) return posts;
    return posts.filter((p) =>
      postMatchesActiveLocation(p.zone, p.meta?.specs, effectiveActiveLocation)
    );
  }, [isLocationSelectorActive, posts, effectiveActiveLocation]);

  const handleSelectActiveLocation = useCallback((next: LocationScope) => {
    setActiveLocation(next);
    saveActiveLocation(next);
  }, []);

  const handleReturnHomeLocation = useCallback(() => {
    if (!registeredLocation) return;
    setActiveLocation(registeredLocation);
    saveActiveLocation(registeredLocation);
  }, [registeredLocation]);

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

  // Sync button casing, per-element typography, primary color & intensity from Administrador Total
  useEffect(() => {
    const root = document.documentElement;
    const typo = resolveTypography(effectiveVisualSettings);
    root.setAttribute('data-btn-case', effectiveVisualSettings.buttonCase || 'lowercase');
    root.setAttribute('data-font-style', effectiveVisualSettings.fontStyle || 'modern');
    root.setAttribute('data-font-scale', effectiveVisualSettings.fontScale || 'normal');
    root.setAttribute('data-btn-size', typo.buttons.size || 'md');
    root.setAttribute('data-heading-size', typo.headings.size || 'md');
    root.setAttribute('data-body-size', typo.body.size || 'md');
    root.setAttribute('data-wordmark-size', typo.wordmark.size || 'md');
    root.setAttribute('data-card-size', typo.cards.size || 'md');
    root.style.setProperty('--vv-font-buttons', getFontCss(typo.buttons.font, 'colonna'));
    root.style.setProperty('--vv-font-headings', getFontCss(typo.headings.font, 'plus_jakarta'));
    root.style.setProperty('--vv-font-body', getFontCss(typo.body.font, 'dm_sans'));
    root.style.setProperty('--vv-font-wordmark', getFontCss(typo.wordmark.font, 'cinzel'));
    root.style.setProperty('--vv-font-cards', getFontCss(typo.cards.font, 'dm_sans'));
    root.style.setProperty('--vv-green', effectiveVisualSettings.primaryColor || '#16b84e');
    const intensity =
      typeof effectiveVisualSettings.colorIntensity === 'number'
        ? effectiveVisualSettings.colorIntensity
        : 100;
    root.style.setProperty('--vv-intensity', String(intensity / 100));
  }, [
    effectiveVisualSettings,
    effectiveVisualSettings.buttonCase,
    effectiveVisualSettings.fontStyle,
    effectiveVisualSettings.fontScale,
    effectiveVisualSettings.typography,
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

    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value, updated_at')
      .eq('setting_key', 'visual_config')
      .maybeSingle();

    if (!error && data?.setting_value && typeof data.setting_value === 'object') {
      const remote = data.setting_value as Partial<AppVisualSettings>;
      const remoteTs = Date.parse(remote.visualConfigUpdatedAt || data.updated_at || '') || 0;
      const localTs = Date.parse(merged.visualConfigUpdatedAt || '') || 0;
      // Always prefer newer remote config; only keep local unsynced fields if strictly newer
      if (localTs > remoteTs && merged.visualConfigUpdatedAt) {
        merged = { ...remote, ...merged };
      } else {
        merged = { ...merged, ...remote };
      }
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
      : supabase
          .from('comments')
          .select('*')
          .eq('status', 'published')
          .order('created_at', { ascending: false });

    const [postsRes, commentsRes] = await Promise.all([
      supabase
        .from('posts')
        .select('*')
        .eq('status', 'published')
        .order('created_at', { ascending: false }),
      commentsQuery,
    ]);

    if (postsRes.error) {
      console.warn('Error cargando publicaciones:', postsRes.error.message);
    } else if (postsRes.data) {
      setPosts((postsRes.data as PostRecord[]).map(parsePostRecord));
    }

    if (commentsRes.data) {
      setAllComments(commentsRes.data as CommentRecord[]);
    }

    if (uid) {
      const { data: ownData, error: ownErr } = await supabase
        .from('posts')
        .select('*')
        .eq('owner_id', uid)
        .order('created_at', { ascending: false });

      if (ownErr) {
        console.warn('Error cargando mis publicaciones:', ownErr.message);
      } else if (ownData) {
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
    const [res, deletedIds] = await Promise.all([
      supabase
        .from('deals')
        .select('*')
        .eq('category', 'mensaje')
        .or(`buyer_id.eq.${uid},seller_id.eq.${uid}`)
        .order('created_at', { ascending: true }),
      syncPermDeletedMessagesFromCloud(),
    ]);
    const data = res.data;

    if (data) {
      const tombstones = deletedIds || getPermDeletedMessageIds();
      const parsed = (data as DealRecord[])
        .filter((row) => !tombstones.has(String(row.id)))
        .map(parseDirectMessage);
      setDirectMessages(parsed);
      const unreadList = parsed.filter((m) => m.isUnreadFor(uid));
      if (!hasLoadedMsgsOnceRef.current) {
        unreadList.forEach((m) => seenUnreadIdsRef.current.add(m.id));
        hasLoadedMsgsOnceRef.current = true;
      } else {
        const brandNew = unreadList.filter((m) => !seenUnreadIdsRef.current.has(m.id));
        if (brandNew.length > 0) {
          brandNew.forEach((m) => seenUnreadIdsRef.current.add(m.id));
          const latest = brandNew[brandNew.length - 1];
          setIncomingMsgToast(latest);
          showDeviceNotification({
            title: `Nuevo mensaje de ${latest.senderName}`,
            body: latest.postTitle ? `${latest.postTitle}: ${latest.text}` : latest.text,
            tag: `vv-msg-${latest.id}`,
            onClick: () => {
              setInitialMessageThread(null);
              pushNavEntryRef.current?.({ ...currentNavEntryRef.current, screen: 'mensajes' }, true);
            },
          });
        }
      }
    }
  }, []);

  const unreadMessagesCount = useMemo(() => {
    if (!currentUserId) return 0;
    return directMessages.filter((m) => m.isUnreadFor(currentUserId)).length;
  }, [directMessages, currentUserId]);

  useEffect(() => {
    syncAppUnreadBadge(unreadMessagesCount);
  }, [unreadMessagesCount]);

  useEffect(() => {
    selectedPostRef.current = selectedPost;
  }, [selectedPost]);

  useEffect(() => {
    recoveryOpenRef.current = recoveryOpen;
  }, [recoveryOpen]);

  useEffect(() => {
    currentUserIdRef.current = currentUserId;
    isGuestRef.current = isGuest;
  }, [currentUserId, isGuest]);

  // Global real-time synchronization: updates posts, photos, pets, lost items, events,
  // profiles, and visual settings immediately across tabs and devices.
  useEffect(() => {
    const unsubscribe = subscribeGlobalDataSync(
      (scope) => {
        if (scope === 'posts' || scope === 'all') {
          fetchPosts(currentUserIdRef.current);
        }
        if (scope === 'settings' || scope === 'all') {
          fetchSettings();
        }
      },
      { listenPostgres: true, channelSuffix: 'app' }
    );
    return unsubscribe;
  }, [fetchPosts, fetchSettings]);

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
      if (typeof meta.department === 'string' && typeof meta.municipality === 'string') {
        const regLoc: LocationScope = {
          country: 'Colombia',
          department: meta.department,
          municipality: meta.municipality,
          address: typeof meta.address === 'string' ? meta.address : undefined,
        };
        setRegisteredLocation(regLoc);
        saveRegisteredLocation(regLoc);
      }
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
    const refresh = () => fetchDirectMessages(currentUserId);
    const timer = setInterval(refresh, 8000);
    const onVisible = () => {
      if (document.visibilityState === 'visible') refresh();
    };
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [currentUserId, isGuest, fetchDirectMessages]);

  // Global Supabase Realtime Presence channel for live "personas activas" count & cross-screen game invites
  const profileRef = useRef<ProfileRecord | null>(profile);
  useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const buildPresencePayload = useCallback(
    (pKey: string): OnlinePlatformUser => ({
      presenceKey: pKey,
      userId: currentUserIdRef.current,
      displayName: profileRef.current?.display_name || (isGuestRef.current ? 'Visitante' : 'Vecino de La Cruz'),
      avatarUrl: profileRef.current?.avatar_url || null,
      zone: profileRef.current?.zone || 'La Cruz',
      isGuest: Boolean(isGuestRef.current || !currentUserIdRef.current),
      screen: currentNavEntryRef.current.screen,
      joinedAt: new Date().toISOString(),
      gpsVisible: gpsVisibleRef.current,
      lat: gpsVisibleRef.current ? myLiveCoordsRef.current?.lat ?? null : null,
      lng: gpsVisibleRef.current ? myLiveCoordsRef.current?.lng ?? null : null,
    }),
    []
  );

  useEffect(() => {
    const pKey = getOrCreateTabPresenceKey(currentUserId);
    presenceKeyRef.current = pKey;
    const channel = supabase.channel(PLATFORM_PRESENCE_CHANNEL, {
      config: {
        presence: { key: pKey },
        broadcast: { self: false },
      },
    });
    platformChannelRef.current = channel;

    const syncOnlineUsers = () => {
      const state = channel.presenceState<OnlinePlatformUser>();
      const byUnique = new Map<string, OnlinePlatformUser>();
      Object.entries(state).forEach(([key, entries]) => {
        if (!entries || entries.length === 0) return;
        const entry = entries[0];
        const dedupId = entry.userId && !entry.isGuest ? `u:${entry.userId}` : `p:${key}`;
        if (!byUnique.has(dedupId)) {
          byUnique.set(dedupId, {
            ...entry,
            presenceKey: entry.presenceKey || key,
          });
        }
      });
      setOnlineUsers(Array.from(byUnique.values()));
    };

    channel
      .on('presence', { event: 'sync' }, syncOnlineUsers)
      .on('presence', { event: 'join' }, syncOnlineUsers)
      .on('presence', { event: 'leave' }, syncOnlineUsers)
      .on('broadcast', { event: 'platform:game_invite' }, ({ payload }) => {
        const invite = payload as PlatformGameInvite | undefined;
        const myId = currentUserIdRef.current;
        if (!invite || !myId || invite.toUserId !== myId) return;
        // GamesView already listens to vv:arcade:lobby when active; show global popup outside Juegos
        if (currentNavEntryRef.current.screen !== 'juegos') {
          setIncomingPlatformInvite(invite);
        }
        showDeviceNotification({
          title: `Reto 1v1 de ${invite.fromName}`,
          body: `Te invitó a jugar ${invite.gameTitle}. Toca para aceptar o rechazar.`,
          tag: `vv-invite-${invite.roomCode}`,
        });
      })
      .on('broadcast', { event: 'platform:game_accept' }, ({ payload }) => {
        const data = payload as {
          toUserId?: string;
          fromUserId?: string;
          fromName?: string;
          game?: string;
          roomCode?: string;
        } | null;
        const myId = currentUserIdRef.current;
        if (!data || !myId || data.toUserId !== myId || !data.roomCode) return;
        const game = (data.game as GameKind) || 'pong';
        setPendingAutoRoom({
          roomCode: String(data.roomCode),
          game,
          role: 'host',
          opponentId: String(data.fromUserId || ''),
          opponentName: String(data.fromName || 'Rival'),
        });
        setPlatformNotice(`${data.fromName || 'Tu rival'} aceptó el reto. ¡Entrando a la sala!`);
        window.setTimeout(() => setPlatformNotice(null), 3500);
        if (currentNavEntryRef.current.screen !== 'juegos') {
          pushNavEntryRef.current?.({ ...currentNavEntryRef.current, screen: 'juegos' }, true);
        }
      })
      .on('broadcast', { event: 'platform:game_decline' }, ({ payload }) => {
        const data = payload as { toUserId?: string; fromName?: string } | null;
        const myId = currentUserIdRef.current;
        if (!data || !myId || data.toUserId !== myId) return;
        setPlatformNotice(`${data.fromName || 'El jugador'} no pudo aceptar el reto ahora.`);
        window.setTimeout(() => setPlatformNotice(null), 4000);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track(buildPresencePayload(pKey));
        }
      });

    const handleLeave = () => {
      try {
        channel.untrack();
      } catch {
        // ignore
      }
    };
    window.addEventListener('pagehide', handleLeave);
    window.addEventListener('beforeunload', handleLeave);

    return () => {
      window.removeEventListener('pagehide', handleLeave);
      window.removeEventListener('beforeunload', handleLeave);
      handleLeave();
      supabase.removeChannel(channel);
      if (platformChannelRef.current === channel) {
        platformChannelRef.current = null;
      }
    };
  }, [currentUserId, buildPresencePayload]);

  // Keep presence metadata in sync when user navigates, updates profile, or toggles GPS visibility
  useEffect(() => {
    const channel = platformChannelRef.current;
    if (!channel) return;
    channel.track(buildPresencePayload(presenceKeyRef.current)).catch(() => {});
  }, [screen, profile?.display_name, profile?.avatar_url, profile?.zone, isGuest, gpsVisible, myLiveCoords, buildPresencePayload]);

  const activeUsersCount = useMemo(() => Math.max(1, onlineUsers.length), [onlineUsers.length]);

  const handleSendPlatformGameInvite = useCallback(async (invite: PlatformGameInvite) => {
    const channel = platformChannelRef.current;
    if (!channel) return;
    await channel.send({
      type: 'broadcast',
      event: 'platform:game_invite',
      payload: invite,
    });
  }, []);

  const handleAcceptPlatformInvite = useCallback(async () => {
    if (!incomingPlatformInvite || !currentUserId) return;
    const inv = incomingPlatformInvite;
    setIncomingPlatformInvite(null);
    await platformChannelRef.current?.send({
      type: 'broadcast',
      event: 'platform:game_accept',
      payload: {
        toUserId: inv.fromUserId,
        fromUserId: currentUserId,
        fromName: profile?.display_name || 'Vecino de La Cruz',
        game: inv.game,
        roomCode: inv.roomCode,
      },
    });
    setPendingAutoRoom({
      roomCode: inv.roomCode,
      game: (inv.game as GameKind) || 'pong',
      role: 'guest',
      opponentId: inv.fromUserId,
      opponentName: inv.fromName,
    });
    pushNavEntryRef.current?.({ ...currentNavEntryRef.current, screen: 'juegos' }, true);
  }, [incomingPlatformInvite, currentUserId, profile?.display_name]);

  const handleDeclinePlatformInvite = useCallback(async () => {
    if (!incomingPlatformInvite) return;
    const inv = incomingPlatformInvite;
    setIncomingPlatformInvite(null);
    await platformChannelRef.current?.send({
      type: 'broadcast',
      event: 'platform:game_decline',
      payload: {
        toUserId: inv.fromUserId,
        fromName: profile?.display_name || 'Vecino de La Cruz',
      },
    });
  }, [incomingPlatformInvite, profile?.display_name]);

  // Initialize Supabase session + listener
  useEffect(() => {
    fetchSettings();

    // Seed browser history entry so hardware/browser Back button stays inside the app
    try {
      const startEntry = currentNavEntryRef.current;
      if (!window.history.state?.vvNav) {
        window.history.replaceState({ vvNav: startEntry, vvIdx: navStackRef.current.length }, '', screenToHash(startEntry));
      }
    } catch {
      // ignore history errors
    }

    supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (session?.user) {
        syncUserAccount(session.user.id, session.user.email || null);
        // Preserve the user's current screen on refresh; only redirect away from splash/auth
        if (currentNavEntryRef.current.screen === 'splash' || currentNavEntryRef.current.screen === 'auth') {
          const homeEntry: NavEntry = { ...currentNavEntryRef.current, screen: 'home' };
          navStackRef.current = [];
          setScreen('home');
          try {
            window.history.replaceState({ vvNav: homeEntry, vvIdx: 0 }, '', screenToHash(homeEntry));
          } catch {
            // ignore
          }
        }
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
          if (currentNavEntryRef.current.screen === 'splash' || currentNavEntryRef.current.screen === 'auth') {
            const homeEntry: NavEntry = { ...currentNavEntryRef.current, screen: 'home' };
            navStackRef.current = [];
            setScreen('home');
            try {
              window.history.replaceState({ vvNav: homeEntry, vvIdx: 0 }, '', screenToHash(homeEntry));
            } catch {
              // ignore
            }
          }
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

  const applyNavEntry = useCallback((entry: NavEntry, shouldScroll = true) => {
    const prevScreen = currentNavEntryRef.current.screen;
    if (prevScreen === 'vertice_box' && entry.screen !== 'vertice_box') {
      setActiveMediaOwner((cur) => (cur === 'cinehoy' || cur === 'tocadisco' ? null : cur));
    }
    if (entry.screen !== 'mensajes') {
      setInitialMessageThread(null);
    }
    setMarketFilter(entry.marketFilter);
    setMarketQuery(entry.marketQuery);
    setPublishCategory(entry.publishCategory);
    setPublishIntent(entry.publishIntent);
    setVerticeBoxTab(entry.verticeBoxTab);
    setScreen(entry.screen);
    currentNavEntryRef.current = entry;
    saveNavState(entry, navStackRef.current);
    if (shouldScroll) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const pushNavEntry = useCallback(
    (nextEntry: NavEntry, shouldScroll = true) => {
      const prevEntry = currentNavEntryRef.current;
      if (!isSameNavEntry(prevEntry, nextEntry)) {
        navStackRef.current = pushStackEntry(navStackRef.current, prevEntry);
        try {
          window.history.pushState(
            { vvNav: nextEntry, vvIdx: navStackRef.current.length },
            '',
            screenToHash(nextEntry)
          );
        } catch {
          // ignore history errors
        }
      }
      applyNavEntry(nextEntry, shouldScroll);
    },
    [applyNavEntry]
  );
  pushNavEntryRef.current = pushNavEntry;

  const handleGoBack = useCallback(() => {
    // Step 1: Close the topmost open overlay/modal first (one action back)
    if (phoneActionTargetRef.current) {
      setPhoneActionTarget(null);
      return;
    }
    if (locationModalOpenRef.current) {
      setLocationModalOpen(false);
      return;
    }
    if (infoModalOpenRef.current) {
      setInfoModalOpen(false);
      return;
    }
    if (tokenBankOpenRef.current) {
      setTokenBankOpen(false);
      return;
    }
    if (selectedPostRef.current) {
      setSelectedPost(null);
      return;
    }
    if (recoveryOpenRef.current) {
      setRecoveryOpen(false);
      return;
    }
    // Step 2: Undo strictly one internal action/panel/sub-view registered by active child views
    if (runTopBackInterceptor()) {
      playSoftClick();
      return;
    }

    const current = currentNavEntryRef.current;
    const stack = [...navStackRef.current];
    const loggedIn = Boolean(currentUserIdRef.current) && !isGuestRef.current;

    let target: NavEntry | null = null;
    while (stack.length > 0) {
      const candidate = stack.pop()!;
      if (isSameNavEntry(candidate, current)) continue;
      // Do not send an authenticated user back to splash/auth on back button
      if (loggedIn && (candidate.screen === 'splash' || candidate.screen === 'auth')) {
        continue;
      }
      target = candidate;
      break;
    }

    navStackRef.current = stack;
    if (!target) {
      if (current.screen === 'auth' && !loggedIn) {
        target = { ...current, screen: 'splash' };
      } else if (current.screen !== 'home') {
        target = { ...current, screen: 'home' };
      } else {
        return;
      }
    }

    try {
      window.history.replaceState(
        { vvNav: target, vvIdx: navStackRef.current.length },
        '',
        screenToHash(target)
      );
    } catch {
      // ignore
    }
    playSoftClick();
    applyNavEntry(target, true);
  }, [applyNavEntry]);

  // Intercept browser & Android hardware Back button to step one action/window back
  useEffect(() => {
    const onPopState = (event: PopStateEvent) => {
      if (isHandlingPopRef.current) return;

      // Close open modal first instead of leaving the current screen
      if (phoneActionTargetRef.current) {
        setPhoneActionTarget(null);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (locationModalOpenRef.current) {
        setLocationModalOpen(false);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (infoModalOpenRef.current) {
        setInfoModalOpen(false);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (tokenBankOpenRef.current) {
        setTokenBankOpen(false);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (selectedPostRef.current) {
        setSelectedPost(null);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (recoveryOpenRef.current) {
        setRecoveryOpen(false);
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }
      if (runTopBackInterceptor()) {
        try {
          window.history.pushState(
            { vvNav: currentNavEntryRef.current, vvIdx: navStackRef.current.length },
            '',
            screenToHash(currentNavEntryRef.current)
          );
        } catch {
          // ignore
        }
        return;
      }

      const loggedIn = Boolean(currentUserIdRef.current) && !isGuestRef.current;
      const rawNav = event.state?.vvNav as Partial<NavEntry> | undefined;
      if (rawNav) {
        const nextEntry = normalizeNavEntry(rawNav);
        if (loggedIn && (nextEntry.screen === 'splash' || nextEntry.screen === 'auth')) {
          const homeEntry: NavEntry = { ...nextEntry, screen: 'home' };
          navStackRef.current = [];
          try {
            window.history.replaceState({ vvNav: homeEntry, vvIdx: 0 }, '', screenToHash(homeEntry));
          } catch {
            // ignore
          }
          applyNavEntry(homeEntry, true);
          return;
        }
        // Keep internal stack synchronized with browser history index
        const idx = typeof event.state?.vvIdx === 'number' ? event.state.vvIdx : -1;
        if (idx >= 0 && idx < navStackRef.current.length) {
          navStackRef.current = navStackRef.current.slice(0, idx);
        } else if (navStackRef.current.length > 0) {
          navStackRef.current = navStackRef.current.slice(0, -1);
        }
        applyNavEntry(nextEntry, true);
        return;
      }

      // Fallback to internal history stack
      handleGoBack();
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, [applyNavEntry, handleGoBack]);

  const handleNavigate = (next: AppScreen, filterCategory?: string) => {
    playModuleSound(next);
    const prev = currentNavEntryRef.current;
    const nextEntry: NavEntry = {
      ...prev,
      screen: next,
      marketFilter: next === 'marketplace' ? filterCategory || 'all' : prev.marketFilter,
      marketQuery: next === 'marketplace' ? '' : prev.marketQuery,
      publishCategory:
        next === 'publish'
          ? filterCategory === 'venta'
            ? 'compra_venta'
            : filterCategory || 'compra_venta'
          : prev.publishCategory,
      publishIntent:
        next === 'publish'
          ? filterCategory === 'compra'
            ? 'compra'
            : 'venta'
          : prev.publishIntent,
      verticeBoxTab:
        next === 'vertice_box'
          ? filterCategory === 'tocadisco'
            ? 'tocadisco'
            : 'cinehoy'
          : prev.verticeBoxTab,
    };
    pushNavEntry(nextEntry, true);
    trackAppEvent('screen_view', 'screen', next, filterCategory ? { category: filterCategory } : {});
    if (next !== 'home' && next !== 'splash') {
      const screenLabel: Record<string, string> = {
        marketplace: 'Mercado',
        subastas: 'Subastas',
        empenos: 'Empeños',
        eventos: 'Eventos',
        juegos: 'Juegos',
        vertice_box: filterCategory === 'tocadisco' ? 'TocadiscosHoy' : 'CineHoy',
        emisoras: 'Emisoras',
        foro: 'Foro y Chat',
        bolsa: 'Bolsa de Valores',
        admin: 'Panel de Gestión',
        profile: 'Perfil',
        mensajes: 'Mensajes',
        publish: 'Publicar',
        mototaxi: 'Mototaxi / Domicilios',
      };
      const friendly = screenLabel[next];
      if (friendly) {
        recordAuditEvent(
          `${profile?.display_name || (isGuest ? 'Visitante' : 'Usuario')} ingresó a ${friendly}.`,
          'modulo',
          profile?.display_name || 'Visitante',
          effectiveActiveLocation.municipality
        );
      }
    }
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
    const nextEntry: NavEntry = {
      ...currentNavEntryRef.current,
      screen: 'marketplace',
      marketFilter: 'all',
      marketQuery: query,
    };
    pushNavEntry(nextEntry, true);
    trackAppEvent('search', 'marketplace', query, { query });
  };

  const handleLogout = async () => {
    clearGestorSessionFlag();
    clearNavState();
    navStackRef.current = [];
    await supabase.auth.signOut();
    setIsGuest(false);
    setIsAdmin(false);
    setHasDbAdminRole(false);
    setGestorUnlocked(false);
    setPendingAccessKeyAttempt(null);
    setProfile(null);
    setCurrentUserId(null);
    setUserEmail(null);
    const splashEntry: NavEntry = { ...currentNavEntryRef.current, screen: 'splash' };
    try {
      window.history.replaceState({ vvNav: splashEntry, vvIdx: 0 }, '', '#/');
    } catch {
      // ignore
    }
    applyNavEntry(splashEntry, true);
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
      <>
        <SplashView
          brandTitle={visualSettings.brandTitle || 'Vértice Vivo'}
          subtitle={visualSettings.splashSubtitle}
          startLabel={visualSettings.ctaStartLabel}
          backgroundUrl={visualSettings.splashBgUrl}
          darkMode={darkMode}
          onToggleDark={toggleDark}
          onStart={() => pushNavEntry({ ...currentNavEntryRef.current, screen: 'auth' }, true)}
        />
        <VoiceCommandControl
          currentScreen={screen}
          onNavigate={handleNavigate}
          onGoBack={handleGoBack}
          onToggleDark={toggleDark}
        />
      </>
    );
  }

  if (screen === 'auth') {
    return (
      <>
        <AuthView
          darkMode={darkMode}
          locationSelectorEnabled={isLocationSelectorActive}
          activeLocation={effectiveActiveLocation}
          onSelectLocation={handleSelectActiveLocation}
          onToggleDark={toggleDark}
          onBack={handleGoBack}
          onGuest={() => {
            setIsAdmin(false);
            setGestorUnlocked(false);
            setIsGuest(true);
            navStackRef.current = [];
            const homeEntry: NavEntry = { ...currentNavEntryRef.current, screen: 'home' };
            try {
              window.history.replaceState({ vvNav: homeEntry, vvIdx: 0 }, '', screenToHash(homeEntry));
            } catch {
              // ignore
            }
            applyNavEntry(homeEntry, true);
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
            navStackRef.current = [];
            const homeEntry: NavEntry = { ...currentNavEntryRef.current, screen: 'home' };
            try {
              window.history.replaceState({ vvNav: homeEntry, vvIdx: 0 }, '', screenToHash(homeEntry));
            } catch {
              // ignore
            }
            applyNavEntry(homeEntry, true);
          }}
        />
        <VoiceCommandControl
          currentScreen={screen}
          onNavigate={handleNavigate}
          onGoBack={handleGoBack}
          onToggleDark={toggleDark}
        />
      </>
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
      {/* Desktop / Tablet Top Bar (hidden when inside full-screen Chat Foro) */}
      {screen !== 'foro' && (
      <header className="sticky top-0 z-30 w-full bg-white/80 dark:bg-[#0e1419]/80 backdrop-blur-lg border-b border-slate-200/60 dark:border-slate-800/60">
        <div className="max-w-[1600px] w-full mx-auto px-2 sm:px-5 h-[76px] sm:h-24 flex items-center justify-between gap-1 sm:gap-3 min-w-0">
          {/* Zone 1: Enlarged Expressive Brand Wordmark — opens About Vértice Vivo modal */}
          <div className="flex items-center gap-1.5 sm:gap-2.5 min-w-0 shrink-0">
            <button
              type="button"
              onClick={() => {
                playSoftClick();
                setInfoModalOpen(true);
              }}
              title="¿Qué es Vértice Vivo? Toca para conocer la plataforma"
              aria-label="Conoce qué es Vértice Vivo y su desarrollador"
              className="flex items-center gap-1.5 sm:gap-3 text-left whitespace-nowrap shrink-0 cursor-pointer group"
            >
              <BrandLogo size="sm" />
              {isCustomCityActive ? (
                <span className="flex flex-col leading-none">
                  <span className="vv-wordmark-group inline-flex items-baseline gap-1 sm:gap-1.5 select-none whitespace-nowrap">
                    <span className="vv-wordmark vv-brand-outlined font-black text-[15px] sm:text-xl lg:text-[24px] flex items-baseline">
                      <span className="text-[1.15em] leading-[0.88] font-black -mr-[0.02em]">
                        V
                      </span>
                      <span>értice</span>
                    </span>
                    <span className="vv-wordmark-vivo vv-brand-outlined-vivo font-black text-[11px] sm:text-base lg:text-lg uppercase">
                      <span className="text-[1.1em] leading-[0.88] inline-block -mr-[0.01em]">V</span>IVO
                    </span>
                  </span>
                  <span className="text-[9.5px] sm:text-[11px] font-extrabold text-[#16b84e] dark:text-[#ffd62e] tracking-tight truncate max-w-[140px] sm:max-w-[240px]">
                    {effectiveLocationLabel}
                  </span>
                </span>
              ) : !visualSettings.brandTitle ||
                visualSettings.brandTitle.trim().toLowerCase() === 'vértice vivo' ||
                visualSettings.brandTitle.trim().toLowerCase() === 'vertice vivo' ? (
                <span className="vv-wordmark-group inline-flex items-baseline gap-1 sm:gap-1.5 leading-none select-none whitespace-nowrap">
                  <span className="vv-wordmark vv-brand-outlined font-black text-[17px] sm:text-2xl lg:text-[27px] flex items-baseline">
                    <span className="text-[1.15em] leading-[0.88] font-black -mr-[0.02em]">
                      V
                    </span>
                    <span>értice</span>
                  </span>
                  <span className="vv-wordmark-vivo vv-brand-outlined-vivo font-black text-[13px] sm:text-lg lg:text-xl uppercase">
                    <span className="text-[1.1em] leading-[0.88] inline-block -mr-[0.01em]">V</span>IVO
                  </span>
                </span>
              ) : (
                <span className="vv-wordmark-group vv-wordmark vv-brand-outlined font-black text-[15px] sm:text-xl lg:text-2xl tracking-tight whitespace-nowrap">
                  {visualSettings.brandTitle}
                </span>
              )}
            </button>

            {isLocationSelectorActive && (
              <button
                type="button"
                onClick={() => {
                  playSoftClick();
                  setLocationModalOpen(true);
                }}
                title="Cambiar departamento o municipio de Colombia"
                className="min-h-[34px] px-2 sm:px-2.5 py-1 rounded-xl border border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/85 dark:bg-emerald-950/40 hover:border-[#16b84e] text-[#0d4d25] dark:text-emerald-200 text-[10.5px] sm:text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0"
              >
                <MapPin className="w-3.5 h-3.5 text-[#16b84e] shrink-0" />
                <span className="hidden sm:inline">Mi ubicación:</span>
                <span className="max-w-[78px] sm:max-w-[120px] truncate">
                  {effectiveActiveLocation.municipality}
                </span>
              </button>
            )}
          </div>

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
              className="hover:text-[#16b84e] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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

          {/* Zone 3: Active Users Count (green number only) + Global Mute + Inbox + Admin/Auth */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <div
              title={`${activeUsersCount} personas activas en la plataforma`}
              aria-label={`${activeUsersCount} personas activas`}
              className="hidden md:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-emerald-200/90 dark:border-emerald-800/70 bg-emerald-50/75 dark:bg-emerald-950/35 whitespace-nowrap shrink-0 select-none"
            >
              <span className="w-2 h-2 rounded-full bg-[#16b84e] animate-pulse shrink-0" />
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                personas activas
              </span>
              <span className="text-sm font-black text-[#16b84e] tabular-nums leading-none">
                {activeUsersCount}
              </span>
            </div>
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
              aria-label="Mensajería"
              title="Mensajería (CRM, Bluetooth y Wi-Fi)"
              className={`relative min-h-[34px] min-w-[34px] sm:min-h-[40px] sm:min-w-[40px] px-1 sm:px-2.5 flex items-center justify-center gap-1.5 rounded-xl border transition-colors cursor-pointer ${
                screen === 'mensajes'
                  ? 'border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e]'
                  : unreadMessagesCount > 0
                    ? 'border-red-400/80 dark:border-red-500/70 bg-red-50/70 dark:bg-red-950/30 hover:border-red-500'
                    : 'border-slate-200/80 dark:border-slate-700/80 bg-white/60 dark:bg-slate-800/50 hover:border-[#16b84e]'
              }`}
            >
              <Mail className={`w-3.5 h-3.5 sm:w-4 sm:h-4 ${unreadMessagesCount > 0 ? 'text-red-600 dark:text-red-400' : 'text-[#16b84e]'}`} />
              <span className="hidden lg:inline text-xs font-semibold">Mensajería</span>
              {unreadMessagesCount > 0 && (
                <span
                  title={`${unreadMessagesCount} mensaje${unreadMessagesCount === 1 ? '' : 's'} sin leer`}
                  className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black leading-none tabular-nums flex items-center justify-center shadow-md ring-2 ring-white dark:ring-[#131b22] animate-pulse pointer-events-none select-none"
                >
                  {unreadMessagesCount > 99 ? '99+' : unreadMessagesCount}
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
        {/* Compact mobile strip displaying only the green count of personas activas */}
        <div className="md:hidden border-t border-slate-200/50 dark:border-slate-800/50 bg-emerald-50/55 dark:bg-emerald-950/25 px-3 py-1 flex items-center justify-center gap-1.5 select-none">
          <span className="w-1.5 h-1.5 rounded-full bg-[#16b84e] animate-pulse shrink-0" />
          <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-300">
            personas activas:
          </span>
          <span className="text-[11.5px] font-black text-[#16b84e] tabular-nums leading-none">
            {activeUsersCount}
          </span>
        </div>
      </header>
      )}

      {/* Main Content */}
      <main
        className={
          screen === 'foro'
            ? 'flex-1 w-full h-[100dvh] overflow-hidden'
            : 'flex-1 max-w-[1600px] w-full mx-auto px-3 sm:px-5 pt-4 pb-24 md:pb-10'
        }
      >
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
                onClick={handleGoBack}
                aria-label="Regresar una acción o ventana atrás"
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-white/95 dark:bg-[#161f27]/95 border border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/50 text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4 text-[#16b84e]" />
                <span>Regresar</span>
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
            visualSettings={
              isLocationSelectorActive
                ? { ...effectiveVisualSettings, locationLabel: effectiveLocationLabel }
                : effectiveVisualSettings
            }
            posts={locationFilteredPosts}
            favorites={favorites}
            postRatings={postRatings}
            isGuest={isGuest}
            isAdmin={isAdmin}
            isSuperAdmin={isExclusiveGestorEmail(userEmail)}
            currentUserId={currentUserId}
            currentUserName={profile?.display_name || (isGuest ? 'Visitante' : 'Camarógrafo')}
            activeMunicipality={effectiveActiveLocation.municipality}
            municipalOverride={getMunicipalOverride(
              municipalOverrides,
              effectiveActiveLocation.municipality
            )}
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
            onOpenTokens={() => setTokenBankOpen(true)}
            onGoToAuth={() => setScreen('auth')}
          />
        )}

        {screen === 'marketplace' && (
          <MarketplaceView
            title="Compra, Venta y Anuncios"
            subtitle={`Publicaciones verificadas de la comunidad en ${effectiveLocationLabel}.`}
            posts={locationFilteredPosts}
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
          <>
            {screen === 'eventos' && (
              <FacebookLiveCard
                visualSettings={visualSettings}
                isAdmin={isAdmin}
                isSuperAdmin={isExclusiveGestorEmail(userEmail)}
                currentUserId={currentUserId}
                currentUserName={profile?.display_name || 'Camarógrafo'}
                activeMunicipality={effectiveActiveLocation.municipality}
                mode="eventos"
                onUpdateSettings={async (patch) => {
                  const nextSettings = { ...visualSettings, ...patch };
                  setVisualSettings(nextSettings);
                  try {
                    localStorage.setItem('vv_visual_config_backup', JSON.stringify(nextSettings));
                  } catch {
                    // ignore
                  }
                  await supabase.from('app_settings').upsert(
                    {
                      setting_key: 'visual_config',
                      setting_value: nextSettings,
                      updated_by: currentUserId || null,
                      updated_at: new Date().toISOString(),
                    },
                    { onConflict: 'setting_key' }
                  );
                }}
              />
            )}
            <MarketplaceView
              key={screen}
              title={categoryScreenConfig.title}
              subtitle={categoryScreenConfig.subtitle}
              posts={locationFilteredPosts}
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
          </>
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
            activeLocation={effectiveActiveLocation}
            registeredLocation={isLocationSelectorActive ? registeredLocation : null}
            onReturnHomeLocation={handleReturnHomeLocation}
            onPublished={(created) => {
              if (created) {
                const parsed = parsePostRecord(created);
                if (created.status === 'published') {
                  setPosts((prev) => [parsed, ...prev.filter((p) => p.id !== parsed.id)]);
                }
                setMyPosts((prev) => [parsed, ...prev.filter((p) => p.id !== parsed.id)]);
              }
              emitGlobalDataSync('posts', 'publishView');
              fetchPosts(currentUserId);
            }}
            onNavigate={handleNavigate}
            onRequireAuth={() => setScreen('auth')}
          />
        )}

        {(screen === 'mototaxi' || screen === 'domicilios') && (
          <MobilityView
            initialTab={screen === 'domicilios' ? 'domicilios' : 'mototaxi'}
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            channelName={getForumChannelForLocation(effectiveActiveLocation)}
            locationLabel={effectiveLocationLabel}
            isLockedOutOfLocation={isLockedOutOfLocation}
            registeredLocationLabel={
              registeredLocation ? formatLocationLabel(registeredLocation) : undefined
            }
            onReturnHomeLocation={handleReturnHomeLocation}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onSelectPost={handleSelectPost}
            onRequireAuth={() => setScreen('auth')}
            onBack={handleGoBack}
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
            posts={locationFilteredPosts}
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
              await supabase.from('app_settings').upsert(
                {
                  setting_key: 'visual_config',
                  setting_value: nextSettings,
                  updated_by: currentUserId || null,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'setting_key' }
              );
            }}
            onBack={handleGoBack}
          />
        )}

        {screen === 'mall' && (
          <MallView
            posts={locationFilteredPosts}
            currentUserId={currentUserId}
            isGuest={isGuest}
            profile={profile}
            activeLocation={effectiveActiveLocation}
            registeredLocation={isLocationSelectorActive ? registeredLocation : null}
            storeLivesEnabled={effectiveVisualSettings.storeLivesEnabled !== false}
            favorites={favorites}
            onToggleFavorite={toggleFavorite}
            onReturnHomeLocation={handleReturnHomeLocation}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onlineUsers={onlineUsers}
            gpsVisible={gpsVisible}
            onToggleGpsVisible={() => setGpsVisible((v) => !v)}
            onUpdateLiveCoords={(coords) => setMyLiveCoords(coords)}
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
            posts={locationFilteredPosts}
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            onRefreshPosts={() => fetchPosts(currentUserId)}
            onRequireAuth={() => setScreen('auth')}
            onOpenPost={(p) => setSelectedPost(p)}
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

        {screen === 'encuestas' && (
          <SurveysView
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            isAdmin={isAdmin}
            activeLocation={effectiveActiveLocation}
            locationSelectorEnabled={isLocationSelectorActive}
            onRequireAuth={() => setScreen('auth')}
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
            isSuperAdmin={isExclusiveGestorEmail(userEmail)}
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
              await supabase.from('app_settings').upsert(
                {
                  setting_key: 'visual_config',
                  setting_value: nextSettings,
                  updated_by: currentUserId || null,
                  updated_at: new Date().toISOString(),
                },
                { onConflict: 'setting_key' }
              );
            }}
            onRequireAuth={() => setScreen('auth')}
            onBack={handleGoBack}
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
            posts={locationFilteredPosts}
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
            posts={locationFilteredPosts}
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
            userEmail={userEmail}
            profile={profile}
            isGuest={isGuest}
            globalMuted={globalMuted}
            posts={locationFilteredPosts}
            activeLocation={effectiveActiveLocation}
            radioStations={allRadios}
            activeRadio={activeRadio}
            radioPlaying={radioPlaying}
            onPlayRadio={handlePlayRadio}
            onStopRadio={handleStopRadio}
            onNavigate={handleNavigate}
            onRequireAuth={() => setScreen('auth')}
            onOpenTokens={() => setTokenBankOpen(true)}
            platformUsers={onlineUsers}
            onSendPlatformGameInvite={handleSendPlatformGameInvite}
            pendingAutoRoom={pendingAutoRoom}
            onConsumePendingAutoRoom={() => setPendingAutoRoom(null)}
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
              onCancel={handleGoBack}
            />
          ) : isAdmin ? (
            <AdminView
              currentUserId={currentUserId}
              userEmail={userEmail}
              hasDbAdminRole={hasDbAdminRole}
              isSuperAdmin={isExclusiveGestorEmail(userEmail)}
              activeMunicipality={effectiveActiveLocation.municipality}
              municipalOverrides={municipalOverrides}
              onMunicipalOverridesUpdated={setMunicipalOverrides}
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
      {mediaConflictMsg && screen !== 'foro' && (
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
      {activeRadio && screen !== 'emisoras' && screen !== 'foro' && (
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
      {incomingMsgToast && screen !== 'mensajes' && screen !== 'foro' && (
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

      {/* Mobile Bottom Tab Bar (hidden inside full-screen Chat Foro) */}
      {screen !== 'foro' && (
      <nav
        aria-label="Navegación principal"
        className="md:hidden fixed bottom-0 left-0 right-0 z-40 min-h-16 pb-safe bg-white/95 dark:bg-[#131b22]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 items-center"
      >
        {[
          { id: 'home' as AppScreen, label: 'Inicio', icon: Home },
          { id: 'marketplace' as AppScreen, label: 'Anuncios', icon: Megaphone },
          { id: 'publish' as AppScreen, label: 'Publicar', icon: PlusSquare },
          { id: 'mensajes' as AppScreen, label: 'Mensajería', icon: Mail, badge: unreadMessagesCount },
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
                <span className="absolute top-1 right-2.5 min-w-[17px] h-[17px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black leading-none tabular-nums flex items-center justify-center shadow-sm ring-2 ring-white dark:ring-[#131b22] pointer-events-none select-none">
                  {item.badge > 99 ? '99+' : item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </nav>
      )}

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
            pushNavEntry({ ...currentNavEntryRef.current, screen: 'mensajes' }, true);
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
                    await supabase.from('app_settings').upsert(
                      {
                        setting_key: 'visual_config',
                        setting_value: nextGlobal,
                        updated_by: currentUserId,
                        updated_at: new Date().toISOString(),
                      },
                      { onConflict: 'setting_key' }
                    );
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
                    await supabase.from('app_settings').upsert(
                      {
                        setting_key: 'visual_config',
                        setting_value: nextGlobal,
                        updated_by: currentUserId,
                        updated_at: new Date().toISOString(),
                      },
                      { onConflict: 'setting_key' }
                    );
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
      {/* Global About Vértice Vivo Modal (opened from top-bar logo / wordmark) */}
      {infoModalOpen && (
        <div
          className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="¿Qué es Vértice Vivo?"
          onClick={() => setInfoModalOpen(false)}
        >
          <div
            className="w-full max-w-2xl max-h-[88dvh] overflow-y-auto rounded-3xl bg-white dark:bg-[#141c24] border border-slate-200 dark:border-slate-800 shadow-2xl vv-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hero Header: Big centered logo FIRST */}
            <div className="relative bg-gradient-to-b from-[#0b3b20] via-[#0f5130] to-[#132920] px-6 pt-7 pb-6 text-center rounded-t-3xl overflow-hidden">
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_38%,rgba(22,184,78,0.38),transparent_62%)]"
              />
              <button
                type="button"
                onClick={() => setInfoModalOpen(false)}
                aria-label="Cerrar ventana de Vértice Vivo"
                className="absolute top-4 right-4 z-10 w-9 h-9 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer transition-colors"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="relative z-10 flex flex-col items-center">
                <div className="p-2 flex items-center justify-center">
                  <BrandLogo size="md" animated="alive" />
                </div>
                <h2 className="mt-2 inline-flex items-baseline gap-1.5 leading-none select-none">
                  <span className="vv-wordmark vv-brand-outlined font-black text-3xl sm:text-4xl flex items-baseline">
                    <span className="text-[1.12em] leading-[0.88] font-black -mr-[0.02em]">
                      V
                    </span>
                    <span>értice</span>
                  </span>
                  <span className="vv-wordmark-vivo vv-brand-outlined-vivo font-black text-2xl sm:text-3xl uppercase">
                    <span className="text-[1.08em] leading-[0.88] inline-block -mr-[0.01em]">
                      V
                    </span>
                    IVO
                  </span>
                </h2>
                <p className="mt-2 text-xs sm:text-sm font-bold tracking-wide text-emerald-200">
                  La Cruz, Nariño · Su tierra, su fuerza, su gente
                </p>
                <p className="mt-1 text-[11px] text-white/75">
                  El punto de encuentro digital donde la economía y la comunidad se mueven juntas
                </p>
              </div>
            </div>

            {/* Body */}
            <div className="p-5 sm:p-6 space-y-4">
              {/* Qué es Vértice Vivo */}
              <div className="rounded-2xl bg-emerald-50/80 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-800/60 p-4 space-y-2">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <Heart className="w-4 h-4 text-[#16b84e] shrink-0" />
                  <span>¿Qué es Vértice Vivo?</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  Es la <strong>plaza digital viva de La Cruz, Nariño</strong>: un solo lugar hecho a la medida de nuestra gente para que el comercio, el trabajo, la movilidad, la comunicación y la cultura del municipio estén conectados todos los días.
                </p>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  No es solo una cartelera de anuncios ni un chat más. Es un <strong>ecosistema comunitario completo</strong> que une necesidades reales con soluciones locales: desde comprar o vender un producto, pedir un mototaxi o un domicilio, hasta enterarse de un evento en vivo, disfrutar de música y cine o saludar a los vecinos.
                </p>
              </div>

              {/* Intención / mover el dinero */}
              <div className="rounded-2xl bg-amber-50/85 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-700/50 p-4 space-y-2">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white flex items-center gap-2">
                  <TrendingUp className="w-4 h-4 text-amber-600 dark:text-[#ffd62e] shrink-0" />
                  <span>Su verdadera intención: mover el dinero en nuestra comunidad</span>
                </h3>
                <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                  Vértice Vivo nació con una idea clara y poderosa: <strong>hacer que la plata circule de manera continua entre la gente de La Cruz</strong>. Cuando le compras a un vecino, contratas a un trabajador local, pides una carrera o un domicilio, mueves una cosecha o participas en una subasta dentro de la app, ese dinero se queda fortaleciendo hogares, negocios y emprendimientos de nuestra propia tierra.
                </p>
              </div>

              {/* Qué puedes hacer */}
              <div className="space-y-2.5">
                <h3 className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white">
                  ¿Para qué sirve y qué encuentras aquí?
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-xs font-extrabold text-[#16b84e] uppercase tracking-wide">
                      Comercio y economía
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      Compra y venta, Anuncios, Directorio comercial, Centro Comercial (Mall virtual), Subastas en vivo, Empeños, Empleo, Inmuebles, Vehículos, Campo y Bolsa (próx.).
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-xs font-extrabold text-[#16b84e] uppercase tracking-wide">
                      Movilidad y servicios
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      Mototaxis verificados con GPS en vivo, Domicilios y encargos, Mapa GPS interactivo, Farmacias de turno y líneas de emergencia locales.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-xs font-extrabold text-[#16b84e] uppercase tracking-wide">
                      Conexión directa
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      Foro & Chat en pantalla completa (stickers, audios, videos cortos y texto), Mensajería (CRM, Bluetooth y Wi-Fi / red local), burbuja flotante, alertas en el celular y contacto directo por llamada o WhatsApp.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                    <p className="text-xs font-extrabold text-[#16b84e] uppercase tracking-wide">
                      Entretenimiento y cultura
                    </p>
                    <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                      Vértice Box con Películas, Top 5 Tráilers, Rocola MP3 y Videos, Mi rocola personalizada privada, Eventos con en vivos de Facebook, Emisoras en vivo, Calendario, Mascotas y Perdidos.
                    </p>
                  </div>
                </div>
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <strong className="text-slate-900 dark:text-white">Además:</strong> Juegos online 1v1 (con retos en vivo a personas conectadas), Chatbot guía que conoce toda la app, contador en verde de personas activas, actualizaciones automáticas y próximamente el <strong>Banco de tokens (fichas)</strong> para juegos, apuestas, cambios, ventas, compras y domicilios.
                </div>
              </div>

              {/* Misión y Visión */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#16b84e]" />
                    <span>Misión</span>
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Conectar de forma directa a familias, comerciantes, campesinos, trabajadores, emprendedores y conductores de La Cruz para que encuentren oportunidades reales, se comuniquen rápido y hagan crecer juntos la economía local.
                  </p>
                </div>

                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Eye className="w-4 h-4 text-amber-500 dark:text-[#ffd62e]" />
                    <span>Visión</span>
                  </h3>
                  <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                    Ser el motor digital de referencia en La Cruz y el norte de Nariño: una plataforma cercana, segura y en constante evolución donde cada persona tenga herramientas reales para vender, trabajar, aprender y compartir.
                  </p>
                </div>
              </div>

              {/* Créditos del Desarrollador */}
              <div className="rounded-2xl bg-gradient-to-r from-[#0d3b20] to-[#124d2b] text-white border border-emerald-500/40 p-4 space-y-2.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                      Desarrollador de Vértice Vivo
                    </p>
                    <p className="text-base sm:text-lg font-black text-white mt-0.5">
                      Shneyder Arcos
                    </p>
                  </div>
                  <span className="text-[11px] font-bold text-amber-300">
                    Versión 1.0
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-white/15">
                  <a
                    href="mailto:shneyderarcos@gmail.com"
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-semibold text-emerald-100 hover:text-white underline underline-offset-2 break-all"
                  >
                    <Mail className="w-4 h-4 text-[#ffd62e] shrink-0" />
                    <span>shneyderarcos@gmail.com</span>
                  </a>
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText('shneyderarcos@gmail.com').then(() => {
                        setDevEmailCopied(true);
                        window.setTimeout(() => setDevEmailCopied(false), 2000);
                      }).catch(() => {});
                    }}
                    className="ml-auto inline-flex items-center gap-1 min-h-[32px] px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-white text-[11px] font-bold cursor-pointer transition-colors"
                  >
                    {devEmailCopied ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-[#ffd62e]" />
                        <span>Copiado</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copiar correo</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Footer buttons */}
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => {
                    setInfoModalOpen(false);
                    handleNavigate('info');
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-[#16b84e] text-[#16b84e] text-xs font-bold cursor-pointer"
                >
                  ver líneas de emergencia y guía local
                </button>
                <button
                  type="button"
                  onClick={() => setInfoModalOpen(false)}
                  className="min-h-[42px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer"
                >
                  entendido
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
      {/* Global incoming game invitation popup (works anywhere inside the app) */}
      {incomingPlatformInvite && (
        <div
          role="dialog"
          aria-label="Solicitud de juego en línea"
          className="fixed top-24 left-1/2 -translate-x-1/2 z-[75] w-[calc(100vw-24px)] max-w-md rounded-3xl bg-[#0d3b20] text-white border-2 border-[#16b84e] shadow-2xl p-4 space-y-3 vv-pop-in"
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#16b84e]/25 border border-[#16b84e] flex items-center justify-center shrink-0">
              <Gamepad2 className="w-6 h-6 text-[#ffd62e]" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-[10px] font-black uppercase tracking-wider text-[#ffd62e]">
                Solicitud de juego 1v1
              </p>
              <p className="font-display font-extrabold text-sm truncate">
                {incomingPlatformInvite.fromName} te reta a {incomingPlatformInvite.gameTitle}
              </p>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleAcceptPlatformInvite}
              className="min-h-[42px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>Aprobar</span>
            </button>
            <button
              type="button"
              onClick={handleDeclinePlatformInvite}
              className="min-h-[42px] px-3 rounded-xl bg-white/10 hover:bg-white/20 text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <X className="w-4 h-4" />
              <span>Rechazar</span>
            </button>
          </div>
        </div>
      )}

      {platformNotice && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-[74] px-4 py-2.5 rounded-2xl bg-slate-900 text-white text-xs font-bold shadow-xl border border-[#16b84e]/60">
          {platformNotice}
        </div>
      )}

      <PhoneActionModal target={phoneActionTarget} onClose={() => setPhoneActionTarget(null)} />
      <TokenBankModal open={tokenBankOpen} onClose={() => setTokenBankOpen(false)} />
      <LocationSelectorModal
        open={locationModalOpen}
        activeLocation={activeLocation}
        registeredLocation={registeredLocation}
        onSelectLocation={handleSelectActiveLocation}
        onClose={() => setLocationModalOpen(false)}
      />
      {screen !== 'foro' && screen !== 'juegos' && (
        <>
          <FloatingChatBubble
            currentUserId={currentUserId}
            profile={profile}
            isGuest={isGuest}
            directMessages={directMessages}
            unreadCount={unreadMessagesCount}
            forumTodayCount={forumTodayCount}
            hasBottomMiniBar={Boolean(activeRadio)}
            notificationPermission={notificationPermission}
            onRequestNotifications={handleRequestNotifications}
            onRefreshMessages={() => fetchDirectMessages(currentUserId)}
            onOpenForum={() => handleNavigate('foro')}
            onOpenInbox={() => handleNavigate('mensajes')}
            onRequireAuth={() => setScreen('auth')}
          />
          <VerticeChatbot
            onNavigate={handleNavigate}
            onOpenTokens={() => setTokenBankOpen(true)}
            hasBottomMiniBar={Boolean(activeRadio)}
          />
        </>
      )}
      {screen !== 'juegos' && (
        <VoiceCommandControl
          currentScreen={screen}
          onNavigate={handleNavigate}
          onGoBack={handleGoBack}
          onToggleDark={toggleDark}
          hasBottomMiniBar={Boolean(activeRadio)}
        />
      )}
      <OfflineIndicator />
      <AppNoticeHost />
    </div>
  );
}
