import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Award,
  BarChart3,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  DollarSign,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  Landmark,
  LayoutGrid,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Palette,
  Pause,
  PhoneCall,
  Plus,
  Radio,
  RefreshCw,
  RotateCcw,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Sliders,
  Star,
  Trash2,
  TrendingUp,
  Trophy,
  Type,
  Upload,
  UserCheck,
  UserX,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  CATEGORY_LABELS,
  DEFAULT_RADIO_STATIONS,
  LA_CRUZ_ZONES,
  STATUS_LABELS,
} from '../constants/assets';
import {
  approvePinRequestByAdmin,
  loadPinActivationRequests,
  PinActivationRequest,
} from '../lib/accountControl';
import {
  buildSupabaseCredentialSql,
  CredentialChangeRequest,
  decideCredentialChangeRequest,
  loadCredentialChangeRequests,
} from '../lib/credentialRequests';
import {
  createStoredAccessKey,
  GESTOR_FALLBACK_UID,
  GESTOR_TOTAL_EMAIL,
} from '../lib/gestorSecurity';
import { readLifetimeCounters } from '../lib/lifetimeCounters';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, formatCOP, parsePostRecord, parseStarComment } from '../lib/postMeta';
import { emitGlobalDataSync, subscribeGlobalDataSync } from '../lib/realtimeSync';
import { supabase } from '../lib/supabase';
import {
  DEFAULT_TYPOGRAPHY,
  FONT_OPTIONS,
  FONT_SIZE_OPTIONS,
  getFontCss,
  resolveTypography,
} from '../lib/typography';
import {
  AppEventRecord,
  AppVisualSettings,
  CommentRecord,
  DealRecord,
  DealStatus,
  FontFamilyKey,
  FontSizeKey,
  ParsedPost,
  PostRecord,
  PostStatus,
  ProfileRecord,
  RadioStationItem,
  TypographyConfig,
  UserSuspensionRecord,
} from '../types';

import type { ModuleCountBreakdownItem } from '../lib/moduleCounts';
import {
  AUDIT_CATEGORY_LABEL,
  formatAuditTimestamp,
  HumanAuditEntry,
  readAuditLog,
  recordAuditEvent,
  syncAuditLogFromCloud,
} from '../lib/auditLog';
import {
  getMunicipalOverride,
  getPermDeletedUserIds,
  addPermDeletedUserId,
  syncPermDeletedUsersFromCloud,
  MunicipalOverridesMap,
  saveMunicipalOverride,
} from '../lib/municipalSettings';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';

interface AdminViewProps {
  currentUserId: string;
  userEmail?: string | null;
  hasDbAdminRole?: boolean;
  isSuperAdmin?: boolean;
  activeMunicipality?: string;
  municipalOverrides?: MunicipalOverridesMap;
  onMunicipalOverridesUpdated?: (next: MunicipalOverridesMap) => void;
  visualSettings: AppVisualSettings;
  moduleBreakdown?: ModuleCountBreakdownItem[];
  totalAllModuleRecords?: number;
  onSettingsUpdated: (next: AppVisualSettings) => void;
  onRefreshPublicPosts: () => void;
  onRefreshAdminStatus?: () => Promise<void>;
}

type AdminTab = 'stats' | 'posts' | 'users' | 'modules' | 'comments' | 'deals' | 'history' | 'settings';
type StatsRange = 'hora' | 'hoy' | 'semana' | 'mes' | 'ano';

const WEEKDAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

type ModuleSector =
  | 'Barra Superior / Navegación'
  | 'Inicio · Botones Rápidos'
  | 'Comercio y Negocios'
  | 'Servicios y Utilidad'
  | 'Comunidad y Entretenimiento';

const MODULE_SECTORS: ModuleSector[] = [
  'Barra Superior / Navegación',
  'Inicio · Botones Rápidos',
  'Comercio y Negocios',
  'Servicios y Utilidad',
  'Comunidad y Entretenimiento',
];

const ALL_HOME_MODULES: Array<{
  id: string;
  label: string;
  sector: ModuleSector;
  where: string;
}> = [
  // Barra Superior / Navegación
  {
    id: 'mi_ubicacion',
    label: 'Botón "Mi ubicación" (Colombia)',
    sector: 'Barra Superior / Navegación',
    where: 'Barra superior tras "Empecemos hoy" · Filtra departamentos y municipios',
  },
  // Inicio · Botones Rápidos
  {
    id: 'mototaxi',
    label: 'Mototaxi',
    sector: 'Inicio · Botones Rápidos',
    where: 'Inicio (cuadrícula rápida) y menú Movilidad',
  },
  {
    id: 'domicilios',
    label: 'Domicilios',
    sector: 'Inicio · Botones Rápidos',
    where: 'Inicio (cuadrícula rápida) y menú Movilidad',
  },
  {
    id: 'subastas',
    label: 'Subastas',
    sector: 'Inicio · Botones Rápidos',
    where: 'Inicio (cuadrícula rápida) · Jornadas en vivo',
  },
  {
    id: 'empenos',
    label: 'Empeños',
    sector: 'Inicio · Botones Rápidos',
    where: 'Inicio (cuadrícula rápida) · Prendería comunitaria',
  },
  // Comercio y Negocios
  {
    id: 'mall',
    label: 'Centro Comercial Virtual',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Tiendas virtuales y físicas',
  },
  {
    id: 'tiendas_en_vivo',
    label: 'Tiendas en Vivo / Podcasts (TikTok y directo)',
    sector: 'Comercio y Negocios',
    where: 'Dentro de Centro Comercial Virtual · Transmisiones y chat en vivo',
  },
  {
    id: 'marketplace',
    label: 'Anuncios (Compra y Venta)',
    sector: 'Comercio y Negocios',
    where: 'Inicio, Barra superior y Navegación inferior',
  },
  {
    id: 'directorio',
    label: 'Directorio Comercial',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Negocios locales',
  },
  {
    id: 'bolsa',
    label: 'Bolsa de Valores',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Indicadores referenciales',
  },
  {
    id: 'inmuebles',
    label: 'Inmuebles',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Venta, permuta y alquiler',
  },
  {
    id: 'vehiculos',
    label: 'Vehículos',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Carros y motos',
  },
  {
    id: 'campo',
    label: 'Campo',
    sector: 'Comercio y Negocios',
    where: 'Inicio · Sección Comunidad · Cosechas y productos rurales',
  },
  // Servicios y Utilidad
  {
    id: 'gps',
    label: 'GPS en vivo',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Mapa satelital local',
  },
  {
    id: 'farmacias_turno',
    label: 'Farmacias de Turno',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Droguerías 24h',
  },
  {
    id: 'empleo',
    label: 'Empleo',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Vacantes y oficios',
  },
  {
    id: 'mascotas',
    label: 'Adopta Mascotas',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad',
  },
  {
    id: 'perdidos',
    label: 'Objetos Perdidos',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad',
  },
  {
    id: 'calendario',
    label: 'Calendario',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Festivos y notas',
  },
  {
    id: 'encuestas',
    label: 'Encuestas Comunitarias',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Votaciones en tiempo real',
  },
  {
    id: 'info',
    label: 'Info local',
    sector: 'Servicios y Utilidad',
    where: 'Inicio · Sección Comunidad · Guía del municipio',
  },
  // Comunidad y Entretenimiento
  {
    id: 'mensajes',
    label: 'Mensajería (CRM / BT / Wi-Fi)',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio, Barra superior (cartica) y Burbuja flotante',
  },
  {
    id: 'foro',
    label: 'Foro & Chat en vivo',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio y Barra superior · Pantalla completa',
  },
  {
    id: 'juegos',
    label: 'Juegos online',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad · VS CPU y Multijugador',
  },
  {
    id: 'eventos',
    label: 'Eventos y En vivos FB',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad · Portada principal',
  },
  {
    id: 'lugares',
    label: 'Lugares y Fotos',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad · Turismo',
  },
  {
    id: 'emisoras',
    label: 'Emisoras en vivo',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad · Radio con mini barra',
  },
  {
    id: 'vertice_box',
    label: 'Vértice Box (Cine y Tocadisco)',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad · Películas, Tráilers y Rocola',
  },
  {
    id: 'favoritos',
    label: 'Favoritos',
    sector: 'Comunidad y Entretenimiento',
    where: 'Inicio · Sección Comunidad y Perfil',
  },
];

const DEFAULT_MODULE_IDS = ALL_HOME_MODULES.map((m) => m.id);

const COLOR_PRESETS = [
  { name: 'Verde La Cruz', hex: '#16b84e' },
  { name: 'Esmeralda Profundo', hex: '#0d9488' },
  { name: 'Azul Cordillera', hex: '#2563eb' },
  { name: 'Dorado Café', hex: '#d97706' },
  { name: 'Rojo Feria', hex: '#dc2626' },
];

export const AdminView: React.FC<AdminViewProps> = ({
  currentUserId,
  userEmail,
  hasDbAdminRole = true,
  isSuperAdmin,
  activeMunicipality = 'La Cruz',
  municipalOverrides = {},
  onMunicipalOverridesUpdated,
  visualSettings,
  moduleBreakdown = [],
  totalAllModuleRecords = 0,
  onSettingsUpdated,
  onRefreshPublicPosts,
  onRefreshAdminStatus,
}) => {
  const effectiveSuperAdmin = Boolean(
    isSuperAdmin ??
      (userEmail && userEmail.trim().toLowerCase() === GESTOR_TOTAL_EMAIL.toLowerCase())
  );
  const isMunicipalOnly = !effectiveSuperAdmin;

  const [sqlCopied, setSqlCopied] = useState(false);
  const [checkingSync, setCheckingSync] = useState(false);
  const [tab, setTab] = useState<AdminTab>(effectiveSuperAdmin ? 'stats' : 'posts');
  const [statsRange, setStatsRange] = useState<StatsRange>('hoy');
  const [showUniqueVisitorsModal, setShowUniqueVisitorsModal] = useState(false);

  // Plain-Spanish Human-Readable Audit Log state
  const [auditEntries, setAuditEntries] = useState<HumanAuditEntry[]>(() => readAuditLog());
  const [auditCategoryFilter, setAuditCategoryFilter] = useState<'all' | HumanAuditEntry['category']>('all');
  const [auditSearch, setAuditSearch] = useState('');

  // Per-municipality visual theme editor state
  const [editMuni, setEditMuni] = useState<string>(activeMunicipality || 'La Cruz');
  const [muniBgColor, setMuniBgColor] = useState('');
  const [muniBgImageUrl, setMuniBgImageUrl] = useState('');
  const [muniBannerUrl, setMuniBannerUrl] = useState('');
  const [muniSubBannerUrl, setMuniSubBannerUrl] = useState('');
  const [muniSlogan, setMuniSlogan] = useState('');
  const [muniBannerPhrase, setMuniBannerPhrase] = useState('');
  const [muniWeatherLabel, setMuniWeatherLabel] = useState('');
  const [muniWhatsapp, setMuniWhatsapp] = useState('');
  const [muniEmail, setMuniEmail] = useState('');
  const [savingMuniTheme, setSavingMuniTheme] = useState(false);

  // Reusable ConfirmDeleteModal state
  const [pendingAdminDelete, setPendingAdminDelete] = useState<
    | { kind: 'user'; id: string; label: string }
    | { kind: 'post'; id: string; label: string }
    | { kind: 'comment'; id: string; label: string }
    | null
  >(null);
  const [adminDeleteBusy, setAdminDeleteBusy] = useState(false);

  useEffect(() => {
    const ov = getMunicipalOverride(municipalOverrides, editMuni);
    setMuniBgColor(ov?.generalBgColor || '');
    setMuniBgImageUrl(ov?.generalBgImageUrl || '');
    setMuniBannerUrl(ov?.bannerUrl || '');
    setMuniSubBannerUrl(ov?.subBannerUrl || '');
    setMuniSlogan(ov?.slogan || '');
    setMuniBannerPhrase(ov?.bannerPhrase || '');
    setMuniWeatherLabel(ov?.weatherLabel || '');
    setMuniWhatsapp(ov?.contactWhatsapp || '');
    setMuniEmail(ov?.contactEmail || '');
  }, [editMuni, municipalOverrides]);

  useEffect(() => {
    if (isMunicipalOnly && (tab === 'stats' || tab === 'modules' || tab === 'deals')) {
      setTab('posts');
    }
  }, [isMunicipalOnly, tab]);

  const handleSaveMunicipalTheme = async () => {
    setSavingMuniTheme(true);
    try {
      const next = await saveMunicipalOverride(
        {
          municipality: editMuni,
          generalBgColor: muniBgColor.trim() || undefined,
          generalBgImageUrl: muniBgImageUrl.trim() || undefined,
          bannerUrl: muniBannerUrl.trim() || undefined,
          subBannerUrl: muniSubBannerUrl.trim() || undefined,
          slogan: muniSlogan.trim() || undefined,
          bannerPhrase: muniBannerPhrase.trim() || undefined,
          weatherLabel: muniWeatherLabel.trim() || undefined,
          contactWhatsapp: muniWhatsapp.trim() || undefined,
          contactEmail: muniEmail.trim() || undefined,
        },
        currentUserId
      );
      onMunicipalOverridesUpdated?.(next);
      recordAuditEvent(
        `${effectiveSuperAdmin ? 'Gestor Total' : 'Gestor Municipal'} actualizó la apariencia y datos locales de ${editMuni}.`,
        'configuracion',
        userEmail || 'Gestor',
        editMuni
      );
      setAuditEntries(readAuditLog());
      notify(`Diseño y datos locales de ${editMuni} guardados correctamente.`);
    } finally {
      setSavingMuniTheme(false);
    }
  };
  const [postFilter, setPostFilter] = useState<'all' | PostStatus>('all');
  const [postCategoryFilter, setPostCategoryFilter] = useState<
    'all' | 'subastas' | 'empenos' | 'eventos' | 'mototaxi'
  >('all');
  const [postQuery, setPostQuery] = useState('');
  const [userQuery, setUserQuery] = useState('');

  const [allPosts, setAllPosts] = useState<ParsedPost[]>([]);
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [events, setEvents] = useState<AppEventRecord[]>([]);
  const [profiles, setProfiles] = useState<ProfileRecord[]>([]);
  const [suspensions, setSuspensions] = useState<UserSuspensionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionMsg, setActionMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Direct post / date / announcement / auction / pawn publisher for Gestor Total
  const [showDirectPublish, setShowDirectPublish] = useState(false);
  const [newPostCategory, setNewPostCategory] = useState('anuncios');
  const [newPostTitle, setNewPostTitle] = useState('');
  const [newPostDesc, setNewPostDesc] = useState('');
  const [newPostPrice, setNewPostPrice] = useState('');
  const [newPostZone, setNewPostZone] = useState<string>(LA_CRUZ_ZONES[0]);
  const [newPostDate, setNewPostDate] = useState('');
  const [newPostTime, setNewPostTime] = useState('');
  const [newPostImageUrl, setNewPostImageUrl] = useState('');
  const [publishingDirect, setPublishingDirect] = useState(false);

  // Inline post editor
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [editPostTitle, setEditPostTitle] = useState('');
  const [editPostPrice, setEditPostPrice] = useState('');
  const [editPostCategory, setEditPostCategory] = useState('compra_venta');
  const [editPostZone, setEditPostZone] = useState('La Cruz');

  // Inline user editor / suspension / password help / delete confirmation state
  const [editingUserId, setEditingUserId] = useState<string | null>(null);
  const [editUserName, setEditUserName] = useState('');
  const [editUserPhone, setEditUserPhone] = useState('');
  const [editUserZone, setEditUserZone] = useState('');
  const [suspendTargetId, setSuspendTargetId] = useState<string | null>(null);
  const [suspendReason, setSuspendReason] = useState('Incumplimiento de normas comunitarias');
  const [passwordHelpUserId, setPasswordHelpUserId] = useState<string | null>(null);
  const [passwordHelpEmail, setPasswordHelpEmail] = useState('');
  const [deleteUserConfirmId, setDeleteUserConfirmId] = useState<string | null>(null);
  const [showDeletedProfiles, setShowDeletedProfiles] = useState(false);

  // Per-lot auction date & schedule drafts
  const [auctionScheduleDrafts, setAuctionScheduleDrafts] = useState<
    Record<string, { date: string; schedule: string }>
  >({});

  // Manual accounting entry inside deals
  const [manualDealNotes, setManualDealNotes] = useState('');
  const [manualDealAmount, setManualDealAmount] = useState('');
  const [manualDealCategory, setManualDealCategory] = useState('compra_venta');
  const [savingManualDeal, setSavingManualDeal] = useState(false);

  // Global settings + texts + modules + pawn days + access key rotation state
  const [brandTitle, setBrandTitle] = useState(visualSettings.brandTitle || 'Vértice Vivo');
  const [homeKicker, setHomeKicker] = useState(visualSettings.homeKicker || 'Hoy en nuestra tierra');
  const [slogan, setSlogan] = useState(visualSettings.dailySlogan);
  const [splashSub, setSplashSub] = useState(visualSettings.splashSubtitle);
  const [footerTagline, setFooterTagline] = useState(
    visualSettings.footerTagline ||
      'Su tierra, su fuerza, su gente · Más que una app, nuestra comunidad conectada.'
  );
  const [waOfficial, setWaOfficial] = useState(visualSettings.whatsappOfficial);
  const [contactEmail, setContactEmail] = useState(
    visualSettings.contactEmail || ''
  );
  const [socialFacebook, setSocialFacebook] = useState(
    visualSettings.socialFacebook || 'https://www.facebook.com'
  );
  const [socialInstagram, setSocialInstagram] = useState(
    visualSettings.socialInstagram || 'https://www.instagram.com'
  );
  const [socialTiktok, setSocialTiktok] = useState(
    visualSettings.socialTiktok || 'https://www.tiktok.com'
  );
  const [socialYoutube, setSocialYoutube] = useState(visualSettings.socialYoutube || '');
  const [socialX, setSocialX] = useState(visualSettings.socialX || '');
  const [socialThreads, setSocialThreads] = useState(visualSettings.socialThreads || '');
  const [bolsaManagerName, setBolsaManagerName] = useState(
    visualSettings.bolsaManagerName || ''
  );
  const [bolsaManagerEmail, setBolsaManagerEmail] = useState(
    visualSettings.bolsaManagerEmail || ''
  );
  const [bolsaManagerPassword, setBolsaManagerPassword] = useState(
    visualSettings.bolsaManagerPassword || ''
  );
  const [auctionSched, setAuctionSched] = useState(visualSettings.auctionScheduleText);
  const [pawnServiceEnabled, setPawnServiceEnabled] = useState(
    visualSettings.pawnServiceEnabled ?? true
  );
  const [pawnActiveDays, setPawnActiveDays] = useState<string[]>(
    visualSettings.pawnActiveDays || ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']
  );
  const [pawnSched, setPawnSched] = useState(
    visualSettings.pawnScheduleText || 'Atención de lunes a sábado · Plazos de 15, 30 y 60 días'
  );
  const [primaryColor, setPrimaryColor] = useState(visualSettings.primaryColor || '#16b84e');
  const [colorIntensity, setColorIntensity] = useState(visualSettings.colorIntensity ?? 100);
  const [buttonCase, setButtonCase] = useState<'lowercase' | 'normal' | 'uppercase'>(
    visualSettings.buttonCase || 'lowercase'
  );
  const [fontStyle, setFontStyle] = useState<'modern' | 'editorial' | 'classic' | 'mono'>(
    visualSettings.fontStyle || 'modern'
  );
  const [fontScale, setFontScale] = useState<'small' | 'normal' | 'large'>(
    visualSettings.fontScale || 'normal'
  );
  const [typography, setTypography] = useState<Required<TypographyConfig>>(() =>
    resolveTypography(visualSettings)
  );
  const [ctaStartLabel, setCtaStartLabel] = useState(visualSettings.ctaStartLabel || 'comenzar');
  const [ctaBuyLabel, setCtaBuyLabel] = useState(visualSettings.ctaBuyLabel || 'compro');
  const [ctaSellLabel, setCtaSellLabel] = useState(visualSettings.ctaSellLabel || 'vendo');
  const [locationLabel, setLocationLabel] = useState(
    visualSettings.locationLabel || 'La Cruz, Nariño · 18°C'
  );
  const [heroBgUrl, setHeroBgUrl] = useState(visualSettings.heroBgUrl || '');
  const [splashBgUrl, setSplashBgUrl] = useState(visualSettings.splashBgUrl || '');
  const [appBgColor, setAppBgColor] = useState(visualSettings.appBgColor || '');
  const [appBgImageUrl, setAppBgImageUrl] = useState(visualSettings.appBgImageUrl || '');
  const [adminNoticeBanner, setAdminNoticeBanner] = useState(visualSettings.adminNoticeBanner || '');
  const [disabledModules, setDisabledModules] = useState<string[]>(
    visualSettings.disabledModules || []
  );
  // Multi-municipality "Mi ubicación" starts OFF by default until Gestor activates expansion
  const [locationSelectorEnabled, setLocationSelectorEnabled] = useState<boolean>(
    visualSettings.locationSelectorEnabled === true
  );
  const [storeLivesEnabled, setStoreLivesEnabled] = useState<boolean>(
    visualSettings.storeLivesEnabled !== false
  );
  const [moduleOrder, setModuleOrder] = useState<string[]>(() => {
    const saved = visualSettings.moduleOrder || [];
    const missing = DEFAULT_MODULE_IDS.filter((id) => !saved.includes(id));
    return [...saved.filter((id) => DEFAULT_MODULE_IDS.includes(id)), ...missing];
  });
  const [radioStations, setRadioStations] = useState<RadioStationItem[]>(
    visualSettings.radioStations && visualSettings.radioStations.length > 0
      ? visualSettings.radioStations
      : DEFAULT_RADIO_STATIONS
  );
  const [newStationName, setNewStationName] = useState('');
  const [newStationDial, setNewStationDial] = useState('');
  const [newStationWebUrl, setNewStationWebUrl] = useState('');
  const [newStationStreamUrl, setNewStationStreamUrl] = useState('');
  const [newStationTagline, setNewStationTagline] = useState('');
  const [statsDetailModal, setStatsDetailModal] = useState<
    null | 'revenue' | 'contacts' | 'deals' | 'profiles' | 'visitors' | 'posts'
  >(null);
  const [statsResetAt, setStatsResetAt] = useState<string | null>(() => {
    try {
      return localStorage.getItem('vv_stats_reset_at_v1') || null;
    } catch {
      return null;
    }
  });
  const [confirmResetStats, setConfirmResetStats] = useState(false);
  const [confirmDeleteDealId, setConfirmDeleteDealId] = useState<string | null>(null);
  const [confirmDeleteAllDeals, setConfirmDeleteAllDeals] = useState(false);
  const [deletingDeals, setDeletingDeals] = useState(false);
  const [newAccessKey, setNewAccessKey] = useState('');
  const [confirmNewAccessKey, setConfirmNewAccessKey] = useState('');
  const [savingSettings, setSavingSettings] = useState(false);

  // Media uploaders & extra Gestor Total repair/chat controls
  const [uploadingDirectMedia, setUploadingDirectMedia] = useState(false);
  const [uploadingHeroBg, setUploadingHeroBg] = useState(false);
  const [uploadingSplashBg, setUploadingSplashBg] = useState(false);
  const [uploadingAppBg, setUploadingAppBg] = useState(false);
  const [restoreUserId, setRestoreUserId] = useState('');
  const [restoreUserName, setRestoreUserName] = useState('');
  const [forumChatMessages, setForumChatMessages] = useState<
    Array<{ id: string; senderName: string; zone?: string; text: string; createdAt: string }>
  >(() => {
    try {
      const raw = localStorage.getItem('vv_latinchat_msgs_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [pinRequests, setPinRequests] = useState<PinActivationRequest[]>([]);
  const [copiedPinUserId, setCopiedPinUserId] = useState<string | null>(null);
  const [credentialRequests, setCredentialRequests] = useState<CredentialChangeRequest[]>([]);
  const [credNewPassDrafts, setCredNewPassDrafts] = useState<Record<string, string>>({});
  const [credNewEmailDrafts, setCredNewEmailDrafts] = useState<Record<string, string>>({});
  const [directUserNewPassword, setDirectUserNewPassword] = useState('');
  const [directUserNewEmail, setDirectUserNewEmail] = useState('');
  const [copiedSqlId, setCopiedSqlId] = useState<string | null>(null);
  const [adminLocationFilter, setAdminLocationFilter] = useState<string>('todas');
  const [secondaryColor, setSecondaryColor] = useState<string>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_admin_extra_palette_v1') || '{}');
      return raw.secondaryColor || '#ffd62e';
    } catch {
      return '#ffd62e';
    }
  });
  const [accentColor, setAccentColor] = useState<string>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_admin_extra_palette_v1') || '{}');
      return raw.accentColor || '#0d3b20';
    } catch {
      return '#0d3b20';
    }
  });
  const [cardBgColor, setCardBgColor] = useState<string>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_admin_extra_palette_v1') || '{}');
      return raw.cardBgColor || '#ffffff';
    } catch {
      return '#ffffff';
    }
  });
  const [textToneColor, setTextToneColor] = useState<string>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_admin_extra_palette_v1') || '{}');
      return raw.textToneColor || '#0f172a';
    } catch {
      return '#0f172a';
    }
  });
  const [buttonToneColor, setButtonToneColor] = useState<string>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_admin_extra_palette_v1') || '{}');
      return raw.buttonToneColor || '#16b84e';
    } catch {
      return '#16b84e';
    }
  });
  const [localManagers, setLocalManagers] = useState<
    Array<{ id: string; name: string; email: string; cedula: string; municipality: string; role: 'gestor_total' | 'gestor' | 'gestor_bolsa' }>
  >(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_local_managers_v1') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });
  const [mgrName, setMgrName] = useState('');
  const [mgrEmail, setMgrEmail] = useState('');
  const [mgrCedula, setMgrCedula] = useState('');
  const [mgrMunicipality, setMgrMunicipality] = useState('La Cruz, Nariño');
  const [mgrRole, setMgrRole] = useState<'gestor_total' | 'gestor' | 'gestor_bolsa'>('gestor');
  const [blockedIps, setBlockedIps] = useState<string[]>(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('vv_blocked_ips_v1') || '[]');
      return Array.isArray(raw) ? raw : [];
    } catch {
      return [];
    }
  });
  const [newBlockedIp, setNewBlockedIp] = useState('');

  const loadAdminData = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    else setRefreshing(true);

    const [postsRes, commentsRes, dealsRes, eventsRes, profilesRes, suspRes, pinsList, credReqs, delUsers, cloudAudit] = await Promise.all([
      supabase.from('posts').select('*').order('created_at', { ascending: false }),
      supabase.from('comments').select('*').order('created_at', { ascending: false }),
      supabase.from('deals').select('*').order('created_at', { ascending: false }),
      supabase.from('app_events').select('*').order('created_at', { ascending: false }),
      supabase.from('profiles').select('*').order('created_at', { ascending: false }),
      supabase.from('user_suspensions').select('*'),
      loadPinActivationRequests(),
      loadCredentialChangeRequests(),
      syncPermDeletedUsersFromCloud(),
      syncAuditLogFromCloud(),
    ]);

    if (postsRes.data) {
      setAllPosts((postsRes.data as PostRecord[]).map(parsePostRecord));
    }
    if (commentsRes.data) setComments(commentsRes.data as CommentRecord[]);
    if (dealsRes.data) setDeals(dealsRes.data as DealRecord[]);
    if (eventsRes.data) setEvents(eventsRes.data as AppEventRecord[]);
    if (profilesRes.data) {
      const deletedIds = delUsers || getPermDeletedUserIds();
      setProfiles(
        (profilesRes.data as ProfileRecord[]).filter(
          (p) => !deletedIds.has(String(p.id))
        )
      );
    }
    if (suspRes.data) setSuspensions(suspRes.data as UserSuspensionRecord[]);
    setPinRequests(pinsList);
    setCredentialRequests(credReqs);
    if (cloudAudit) setAuditEntries(cloudAudit);

    setLoading(false);
    setRefreshing(false);
  }, []);

  useEffect(() => {
    loadAdminData();
    const unsub = subscribeGlobalDataSync(
      () => {
        loadAdminData(true);
      },
      { listenPostgres: false, channelSuffix: 'admin' }
    );
    const timer = setInterval(() => {
      loadAdminData(true);
    }, 30000);
    return () => {
      unsub();
      clearInterval(timer);
    };
  }, [loadAdminData]);

  const notify = (msg: string, isError = false) => {
    if (isError) {
      setErrorMsg(msg);
      setActionMsg(null);
    } else {
      setActionMsg(msg);
      setErrorMsg(null);
    }
  };

  // Posts actions
  const updatePostStatus = async (postId: string, status: PostStatus) => {
    const { data, error } = await supabase
      .from('posts')
      .update({ status })
      .eq('id', postId)
      .select('id');
    if (error) {
      notify(`Error actualizando publicación: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify(
        'Supabase bloqueó el cambio de estado (0 filas afectadas). Inicia sesión con tu cuenta real de Supabase con rol admin en lugar del acceso offline.',
        true
      );
      return;
    }
    notify(`Publicación actualizada a "${STATUS_LABELS[status] || status}".`);
    emitGlobalDataSync('posts', 'admin:updatePostStatus');
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const getAuctionDraft = (post: ParsedPost) => {
    const draft = auctionScheduleDrafts[post.id];
    return {
      date: draft?.date ?? post.meta.auctionDate ?? '',
      schedule: draft?.schedule ?? post.meta.auctionSchedule ?? '',
    };
  };

  const setAuctionDraftField = (post: ParsedPost, field: 'date' | 'schedule', value: string) => {
    setAuctionScheduleDrafts((prev) => {
      const current = prev[post.id] ?? {
        date: post.meta.auctionDate ?? '',
        schedule: post.meta.auctionSchedule ?? '',
      };
      return {
        ...prev,
        [post.id]: {
          ...current,
          [field]: value,
        },
      };
    });
  };

  const saveAuctionSchedule = async (post: ParsedPost) => {
    const draft = getAuctionDraft(post);
    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      auctionDate: draft.date.trim() || undefined,
      auctionSchedule: draft.schedule.trim() || undefined,
    });
    const { error } = await supabase
      .from('posts')
      .update({
        description: updatedDesc,
        updated_at: new Date().toISOString(),
      })
      .eq('id', post.id);
    if (error) {
      notify(`Error guardando fecha/horario de subasta: ${error.message}`, true);
      return;
    }
    notify(`Fecha y horario guardados para "${post.title}".`);
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const activateAuctionOneHour = async (post: ParsedPost) => {
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 60 * 60000).toISOString();
    const draft = getAuctionDraft(post);
    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      auctionDate: draft.date.trim() || undefined,
      auctionSchedule: draft.schedule.trim() || undefined,
      auctionActivatedAt: nowIso,
      auctionEnd: endIso,
    });
    const { error } = await supabase
      .from('posts')
      .update({
        status: 'published',
        description: updatedDesc,
        updated_at: nowIso,
      })
      .eq('id', post.id);
    if (error) {
      notify(`Error al comenzar subasta 1 hora: ${error.message}`, true);
      return;
    }
    notify(`Subasta "${post.title}" iniciada: reloj de 1 hora (60 min) en vivo.`);
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const closeAuctionNow = async (post: ParsedPost) => {
    const nowIso = new Date().toISOString();
    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      auctionEnd: nowIso,
    });
    const { error } = await supabase
      .from('posts')
      .update({
        status: 'paused',
        description: updatedDesc,
        updated_at: nowIso,
      })
      .eq('id', post.id);
    if (error) {
      notify(`Error cerrando subasta: ${error.message}`, true);
      return;
    }
    notify(`Subasta "${post.title}" cerrada correctamente.`);
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const handleUploadAdminMedia = async (
    file: File,
    onDone: (url: string) => void,
    setBusy: (v: boolean) => void
  ) => {
    setBusy(true);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId, {
      allowVideo: true,
    });
    setBusy(false);
    if (url) {
      onDone(url);
      notify('Archivo multimedia subido correctamente.');
      return;
    }
    // Local DataURL fallback for images/GIFs under 2.5MB if storage RLS isn't active
    if (file.type.startsWith('image/') && file.size <= 2.5 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          onDone(reader.result);
          notify('Imagen / GIF cargado para guardar en la configuración.');
        }
      };
      reader.readAsDataURL(file);
      return;
    }
    notify(error || 'No se pudo subir el archivo.', true);
  };

  const startEditPost = (p: ParsedPost) => {
    setEditingPostId(p.id);
    setEditPostTitle(p.title);
    setEditPostPrice(p.price || '');
    setEditPostCategory(p.category);
    setEditPostZone(p.zone);
  };

  const saveEditPost = async (postId: string) => {
    const { data, error } = await supabase
      .from('posts')
      .update({
        title: editPostTitle.trim(),
        price: editPostPrice.trim() || null,
        category: editPostCategory,
        zone: editPostZone,
        updated_at: new Date().toISOString(),
      })
      .eq('id', postId)
      .select('id');

    if (error) {
      notify(`Error editando publicación: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify(
        'Supabase bloqueó la edición (0 filas afectadas). Ejecuta el SQL de permisos de Gestor Total en Supabase → SQL Editor.',
        true
      );
      return;
    }
    setEditingPostId(null);
    notify('Publicación editada correctamente.');
    emitGlobalDataSync('posts', 'admin:saveEditPost');
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const deletePost = async (postId: string) => {
    await supabase.from('comments').delete().eq('post_id', postId);
    await supabase.from('deals').delete().eq('post_id', postId);
    const { data, error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)
      .select('id');
    if (error) {
      notify(`Error eliminando publicación: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      // Fallback: try soft-removing status='removed' if hard delete is restricted by RLS
      const { data: softData } = await supabase
        .from('posts')
        .update({ status: 'removed' })
        .eq('id', postId)
        .select('id');
      if (!softData || softData.length === 0) {
        notify(
          'No se pudo eliminar en Supabase (permiso RLS bloqueado o sesión sin autenticar). Ejecuta el SQL de permisos en Supabase → SQL Editor y vuelve a entrar con tu correo de Gestor.',
          true
        );
        return;
      }
      setAllPosts((prev) => prev.filter((item) => item.id !== postId));
      notify('Publicación marcada como retirada (RLS impidió borrado físico).');
      emitGlobalDataSync('posts', 'admin:softDeletePost');
      await loadAdminData(true);
      onRefreshPublicPosts();
      return;
    }
    setAllPosts((prev) => prev.filter((item) => item.id !== postId));
    notify('Publicación / artículo eliminado definitivamente.');
    emitGlobalDataSync('posts', 'admin:deletePost');
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  // Direct publish (insert as pending, then auto-approve to published for clean RLS)
  const handleDirectPublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPostTitle.trim() || !newPostDesc.trim()) return;
    setPublishingDirect(true);

    const specs: Record<string, string> = {};
    if (newPostDate.trim()) specs['Fecha del evento'] = newPostDate.trim();
    if (newPostTime.trim()) specs['Hora'] = newPostTime.trim();

    const encoded = encodePostDescription(newPostDesc.trim(), {
      images: newPostImageUrl.trim() ? [newPostImageUrl.trim()] : [],
      specs,
      authorName: 'Gestor Total · La Cruz',
      auctionDate: newPostCategory === 'subastas' && newPostDate.trim() ? newPostDate.trim() : undefined,
      auctionSchedule:
        newPostCategory === 'subastas' && newPostTime.trim() ? newPostTime.trim() : undefined,
    });

    const { data: created, error } = await supabase
      .from('posts')
      .insert({
        owner_id: currentUserId,
        category: newPostCategory,
        title: newPostTitle.trim().slice(0, 120),
        description: encoded,
        price: newPostPrice.trim() || null,
        contact: waOfficial.trim() || null,
        zone: newPostZone,
        status: 'pending',
      })
      .select('id')
      .single();

    if (error) {
      setPublishingDirect(false);
      notify(`No se pudo publicar: ${error.message}`, true);
      return;
    }

    if (created?.id && newPostCategory !== 'subastas') {
      await supabase.from('posts').update({ status: 'published' }).eq('id', created.id);
    }

    setPublishingDirect(false);
    setNewPostTitle('');
    setNewPostDesc('');
    setNewPostPrice('');
    setNewPostDate('');
    setNewPostTime('');
    setNewPostImageUrl('');
    setShowDirectPublish(false);
    notify(
      newPostCategory === 'subastas'
        ? 'Subasta registrada. Programa fecha/horario y presiona "comenzar" cuando esté lista.'
        : 'Publicación / fecha subida y activada en la plataforma.'
    );
    emitGlobalDataSync('posts', 'admin:handleDirectPublish');
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  // Users & suspensions actions
  const startEditUser = (u: ProfileRecord) => {
    setEditingUserId(u.id);
    setEditUserName(u.display_name || '');
    setEditUserPhone(u.phone || '');
    setEditUserZone(u.zone || 'La Cruz');
  };

  const saveEditUser = async (userId: string) => {
    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: editUserName.trim() || 'Usuario',
        phone: editUserPhone.trim() || null,
        zone: editUserZone.trim() || 'La Cruz',
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId)
      .select('id');

    if (error) {
      notify(`Error actualizando usuario: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify(
        'Supabase bloqueó la edición de este perfil (0 filas afectadas). Ejecuta el SQL de permisos de Gestor Total en Supabase → SQL Editor.',
        true
      );
      return;
    }
    setEditingUserId(null);
    notify('Datos de usuario actualizados.');
    emitGlobalDataSync('profiles', 'admin:saveEditUser');
    await loadAdminData(true);
  };

  const toggleUserSuspension = async (userId: string, shouldSuspend: boolean, reasonText: string) => {
    const safeActorId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const { error } = await supabase.from('user_suspensions').upsert({
      user_id: userId,
      suspended: shouldSuspend,
      reason: reasonText.trim() || 'Moderación administrativa',
      suspended_by: safeActorId,
      suspended_at: new Date().toISOString(),
      expires_at: null,
    });

    if (error) {
      notify(`Error cambiando estado del usuario: ${error.message}`, true);
      return;
    }
    setSuspendTargetId(null);
    notify(shouldSuspend ? 'Cuenta bloqueada/suspendida correctamente.' : 'Cuenta activada.');
    emitGlobalDataSync('profiles', 'admin:toggleUserSuspension');
    await loadAdminData(true);
  };

  const sendUserPasswordReset = async (emailTarget: string) => {
    const cleaned = emailTarget.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@')) {
      notify('Ingresa un correo electrónico válido para enviar el enlace de cambio de clave.', true);
      return;
    }
    const { error } = await supabase.auth.resetPasswordForEmail(cleaned, {
      redirectTo: window.location.origin,
    });
    if (error) {
      notify(`No se pudo enviar el enlace de contraseña: ${error.message}`, true);
      return;
    }
    setPasswordHelpUserId(null);
    notify(`Enlace seguro para cambiar contraseña enviado a ${cleaned}.`);
  };

  const removeUserProfile = async (userId: string) => {
    const targetEmail = (userEmailMap.get(userId) || '').trim().toLowerCase();
    if (userId === currentUserId || targetEmail === GESTOR_TOTAL_EMAIL.toLowerCase()) {
      notify('La cuenta exclusiva de Gestor Total está protegida y no puede eliminarse.', true);
      return;
    }

    const targetProfile = profiles.find((p) => p.id === userId);
    const safeActorId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;

    // Remove comments, deals/chats, and posts owned by the profile (checking real affected rows)
    await supabase.from('comments').delete().eq('owner_id', userId).select('id');
    await supabase.from('deals').delete().or(`buyer_id.eq.${userId},seller_id.eq.${userId}`).select('id');
    await supabase.from('posts').delete().eq('owner_id', userId).select('id');

    // Attempt profile row deletion and VERIFY affected rows (.select('id') catches silent RLS 0-row blocks!)
    const { data: delRows, error: delErr } = await supabase
      .from('profiles')
      .delete()
      .eq('id', userId)
      .select('id');

    const physicallyDeleted = !delErr && Array.isArray(delRows) && delRows.length > 0;

    // Always record permanent tombstone so deleted profiles NEVER reappear across sessions/devices
    await addPermDeletedUserId(userId);

    setProfiles((prev) => prev.filter((item) => item.id !== userId));
    setAllPosts((prev) => prev.filter((item) => item.owner_id !== userId));
    setDeleteUserConfirmId(null);

    recordAuditEvent(
      `${effectiveSuperAdmin ? 'Gestor Total' : 'Gestor Municipal'} eliminó definitivamente el perfil de ${targetProfile?.display_name || 'un usuario'}.`,
      'usuario',
      userEmail || 'Gestor',
      targetProfile?.zone || activeMunicipality
    );
    setAuditEntries(readAuditLog());

    if (physicallyDeleted) {
      await supabase.from('user_suspensions').delete().eq('user_id', userId);
      notify(
        'Cuenta, perfil, publicaciones y chats eliminados del panel. Si necesitas volver a registrar ese mismo correo, elimínalo también en Supabase → Authentication → Users.'
      );
      emitGlobalDataSync('all', 'admin:removeUserProfile');
      await loadAdminData(true);
      onRefreshPublicPosts();
      return;
    }

    // Fallback: neutralize profile data and suspend account so the user can no longer enter
    await supabase
      .from('profiles')
      .update({
        display_name: '[Cuenta eliminada]',
        phone: null,
        cedula: null,
        address: null,
        avatar_url: null,
        updated_at: new Date().toISOString(),
      })
      .eq('id', userId);

    await supabase
      .from('user_suspensions')
      .upsert({
        user_id: userId,
        suspended: true,
        reason: 'Perfil eliminado definitivamente por administración',
        suspended_by: safeActorId,
        suspended_at: new Date().toISOString(),
        expires_at: null,
      });

    notify(
      'Perfil eliminado de la vista y bloqueado permanentemente. (Nota: si deseas borrado físico total en el servidor, habilita permisos DELETE para administradores en Supabase SQL Editor).'
    );
    emitGlobalDataSync('all', 'admin:removeUserProfile');
    await loadAdminData(true);
    onRefreshPublicPosts();
  };

  const executePendingAdminDelete = async () => {
    if (!pendingAdminDelete) return;
    setAdminDeleteBusy(true);
    try {
      if (pendingAdminDelete.kind === 'user') {
        await removeUserProfile(pendingAdminDelete.id);
      } else if (pendingAdminDelete.kind === 'post') {
        await deletePost(pendingAdminDelete.id);
        recordAuditEvent(
          `${effectiveSuperAdmin ? 'Gestor Total' : 'Gestor Municipal'} eliminó la publicación "${pendingAdminDelete.label}".`,
          'eliminacion',
          userEmail || 'Gestor',
          activeMunicipality
        );
        setAuditEntries(readAuditLog());
      } else if (pendingAdminDelete.kind === 'comment') {
        await deleteComment(pendingAdminDelete.id);
        recordAuditEvent(
          `${effectiveSuperAdmin ? 'Gestor Total' : 'Gestor Municipal'} eliminó un comentario ("${pendingAdminDelete.label.slice(0, 50)}").`,
          'eliminacion',
          userEmail || 'Gestor',
          activeMunicipality
        );
        setAuditEntries(readAuditLog());
      }
    } finally {
      setAdminDeleteBusy(false);
      setPendingAdminDelete(null);
    }
  };

  const repairOrRestoreUser = async (u: ProfileRecord) => {
    const safeActorId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const cleanName =
      !u.display_name || u.display_name.includes('eliminada')
        ? userEmailMap.get(u.id)?.split('@')[0] || 'Usuario Restaurado'
        : u.display_name;

    await supabase.from('user_suspensions').upsert({
      user_id: u.id,
      suspended: false,
      reason: 'Cuenta reparada y restaurada por Gestor Total',
      suspended_by: safeActorId,
      suspended_at: new Date().toISOString(),
      expires_at: null,
    });

    const { data, error } = await supabase
      .from('profiles')
      .update({
        display_name: cleanName,
        zone: u.zone || 'La Cruz',
        updated_at: new Date().toISOString(),
      })
      .eq('id', u.id)
      .select('id');

    if (error) {
      notify(`No se pudo reparar el perfil: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify(
        'Supabase bloqueó la restauración del perfil (0 filas afectadas). Verifica tus permisos RLS con el SQL de Gestor Total.',
        true
      );
      return;
    }
    notify(`Cuenta y perfil de "${cleanName}" reparados y restaurados.`);
    emitGlobalDataSync('profiles', 'admin:repairOrRestoreUser');
    await loadAdminData(true);
  };

  const restoreProfileById = async (e: React.FormEvent) => {
    e.preventDefault();
    const uid = restoreUserId.trim();
    if (!uid || uid.length < 10) {
      notify('Ingresa el UUID completo del usuario a restaurar.', true);
      return;
    }
    const safeActorId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const cleanName = restoreUserName.trim() || 'Vecino Restaurado';
    await supabase.from('user_suspensions').upsert({
      user_id: uid,
      suspended: false,
      reason: 'Restaurado por Gestor Total',
      suspended_by: safeActorId,
      suspended_at: new Date().toISOString(),
      expires_at: null,
    });
    const { error } = await supabase.from('profiles').upsert({
      id: uid,
      display_name: cleanName,
      zone: 'La Cruz',
      updated_at: new Date().toISOString(),
    });
    if (error) {
      notify(`Error restaurando perfil: ${error.message}`, true);
      return;
    }
    setRestoreUserId('');
    setRestoreUserName('');
    notify(`Perfil "${cleanName}" restaurado y reactivado.`);
    await loadAdminData(true);
  };

  // Comments actions
  const updateCommentStatus = async (
    commentId: string,
    status: 'published' | 'hidden' | 'removed'
  ) => {
    const safeActorId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const { error } = await supabase
      .from('comments')
      .update({
        status,
        moderated_by: safeActorId,
        moderated_at: new Date().toISOString(),
      })
      .eq('id', commentId);
    if (error) {
      notify(`Error moderando comentario: ${error.message}`, true);
      return;
    }
    notify('Comentario actualizado.');
    await loadAdminData(true);
  };

  const deleteComment = async (commentId: string) => {
    const { data, error } = await supabase
      .from('comments')
      .delete()
      .eq('id', commentId)
      .select('id');
    if (error) {
      notify(`Error eliminando comentario: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('Supabase bloqueó eliminar el comentario (verifica sesión admin / RLS).', true);
      return;
    }
    setComments((prev) => prev.filter((item) => item.id !== commentId));
    notify('Comentario eliminado.');
    await loadAdminData(true);
  };

  const deletePrivateDeal = async (dealId: string) => {
    const { data, error } = await supabase
      .from('deals')
      .delete()
      .eq('id', dealId)
      .select('id');
    if (error) {
      notify(`Error eliminando chat privado: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('Supabase bloqueó eliminar el mensaje (verifica sesión admin / RLS).', true);
      return;
    }
    setDeals((prev) => prev.filter((item) => item.id !== dealId));
    notify('Mensaje / chat privado eliminado.');
    await loadAdminData(true);
  };

  const clearAllPrivateChats = async () => {
    const { data, error } = await supabase
      .from('deals')
      .delete()
      .eq('category', 'mensaje')
      .select('id');
    if (error) {
      notify(`Error eliminando todos los chats privados: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('No se eliminó ningún chat (sin registros o RLS bloqueado).', true);
      return;
    }
    setDeals((prev) => prev.filter((item) => item.category !== 'mensaje'));
    notify('Todos los chats privados han sido eliminados.');
    await loadAdminData(true);
  };

  const deleteForumChatMessage = async (msgId: string) => {
    const next = forumChatMessages.filter((m) => m.id !== msgId);
    setForumChatMessages(next);
    try {
      localStorage.setItem('vv_latinchat_msgs_v1', JSON.stringify(next));
    } catch {
      // ignore
    }
    const ch = supabase.channel('vv:foro:latinchat');
    await ch.subscribe();
    await ch.send({
      type: 'broadcast',
      event: 'latinchat:delete',
      payload: { id: msgId },
    });
    await supabase.removeChannel(ch);
    notify('Mensaje eliminado del Foro en tiempo real.');
  };

  const clearForumChatMessages = async () => {
    setForumChatMessages([]);
    try {
      localStorage.removeItem('vv_latinchat_msgs_v1');
    } catch {
      // ignore
    }
    const ch = supabase.channel('vv:foro:latinchat');
    await ch.subscribe();
    await ch.send({
      type: 'broadcast',
      event: 'latinchat:clear',
      payload: {},
    });
    await supabase.removeChannel(ch);
    notify('Sala de Foro Chat limpiada completamente.');
  };

  // Deals & accounting actions
  const updateDealStatus = async (dealId: string, status: DealStatus) => {
    const { data, error } = await supabase
      .from('deals')
      .update({ status, updated_at: new Date().toISOString() })
      .eq('id', dealId)
      .select('id');
    if (error) {
      notify(`Error actualizando negocio: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('Supabase bloqueó la actualización del negocio (verifica sesión admin / RLS).', true);
      return;
    }
    notify('Estado contable del negocio actualizado.');
    await loadAdminData(true);
  };

  const deleteDeal = async (dealId: string) => {
    const { data, error } = await supabase
      .from('deals')
      .delete()
      .eq('id', dealId)
      .select('id');
    if (error) {
      notify(`Error eliminando registro: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('Supabase bloqueó eliminar el registro (verifica sesión admin / RLS).', true);
      return;
    }
    setDeals((prev) => prev.filter((item) => item.id !== dealId));
    setConfirmDeleteDealId(null);
    notify('Registro eliminado del historial contable.');
  };

  const deleteAllBusinessDeals = async () => {
    setDeletingDeals(true);
    const { data, error } = await supabase
      .from('deals')
      .delete()
      .neq('category', 'mensaje')
      .select('id');
    setDeletingDeals(false);
    if (error) {
      notify(`Error eliminando registros: ${error.message}`, true);
      return;
    }
    if (!data || data.length === 0) {
      notify('No se eliminó ningún registro (sin datos o RLS bloqueado).', true);
      return;
    }
    setDeals((prev) => prev.filter((item) => item.category === 'mensaje'));
    setConfirmDeleteAllDeals(false);
    notify('Todos los registros de ingresos y negocios fueron eliminados. Los contadores históricos acumulados siguen intactos.');
  };

  const handleAddManualDeal = async (e: React.FormEvent) => {
    e.preventDefault();
    const numericVal = Number(manualDealAmount.replace(/[^0-9]/g, ''));
    if (!manualDealNotes.trim() || !numericVal) {
      notify('Indica concepto y valor en COP.', true);
      return;
    }
    setSavingManualDeal(true);
    const { error } = await supabase.from('deals').insert({
      buyer_id: currentUserId,
      seller_id: currentUserId,
      agreed_value: numericVal,
      category: manualDealCategory,
      status: 'completed',
      notes: manualDealNotes.trim(),
    });
    setSavingManualDeal(false);
    if (error) {
      notify(`No se pudo registrar el ingreso: ${error.message}`, true);
      return;
    }
    setManualDealNotes('');
    setManualDealAmount('');
    notify('Ingreso registrado en el libro contable.');
    await loadAdminData(true);
  };

  // Module ordering & visibility
  const moveModule = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= moduleOrder.length) return;
    setModuleOrder((prev) => {
      const next = [...prev];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return next;
    });
  };

  const toggleModuleVisibility = (moduleId: string) => {
    setDisabledModules((prev) =>
      prev.includes(moduleId) ? prev.filter((id) => id !== moduleId) : [...prev, moduleId]
    );
  };

  const togglePawnDay = (day: string) => {
    setPawnActiveDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  // Save all visual / texts / pawn days / module / button / radio settings
  const saveGlobalSettings = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    setSavingSettings(true);

    const nextSettings: AppVisualSettings = {
      ...visualSettings,
      brandTitle: brandTitle.trim() || 'Vértice Vivo',
      homeKicker: homeKicker.trim() || 'Hoy en nuestra tierra',
      dailySlogan: slogan.trim() || visualSettings.dailySlogan,
      splashSubtitle: splashSub.trim() || visualSettings.splashSubtitle,
      footerTagline:
        footerTagline.trim() ||
        'Su tierra, su fuerza, su gente · Más que una app, nuestra comunidad conectada.',
      whatsappOfficial: waOfficial.trim() || visualSettings.whatsappOfficial,
      contactEmail: contactEmail.trim() || undefined,
      socialFacebook: socialFacebook.trim() || undefined,
      socialInstagram: socialInstagram.trim() || undefined,
      socialTiktok: socialTiktok.trim() || undefined,
      socialYoutube: socialYoutube.trim() || undefined,
      socialX: socialX.trim() || undefined,
      socialThreads: socialThreads.trim() || undefined,
      bolsaManagerName: bolsaManagerName.trim() || undefined,
      bolsaManagerEmail: bolsaManagerEmail.trim() || undefined,
      bolsaManagerPassword: bolsaManagerPassword.trim() || undefined,
      auctionScheduleText: auctionSched.trim() || visualSettings.auctionScheduleText,
      pawnServiceEnabled,
      pawnActiveDays,
      pawnScheduleText: pawnSched.trim() || 'Atención de lunes a sábado · Plazos de 15, 30 y 60 días',
      primaryColor: primaryColor.trim() || '#16b84e',
      colorIntensity: Number(colorIntensity) || 100,
      buttonCase,
      fontStyle,
      fontScale,
      typography,
      visualConfigUpdatedAt: new Date().toISOString(),
      ctaStartLabel: ctaStartLabel.trim() || 'comenzar',
      ctaBuyLabel: ctaBuyLabel.trim() || 'compro',
      ctaSellLabel: ctaSellLabel.trim() || 'vendo',
      locationLabel: locationLabel.trim() || 'La Cruz, Nariño · 18°C',
      heroBgUrl: heroBgUrl.trim() || undefined,
      splashBgUrl: splashBgUrl.trim() || undefined,
      appBgColor: appBgColor.trim() || undefined,
      appBgImageUrl: appBgImageUrl.trim() || undefined,
      adminNoticeBanner: adminNoticeBanner.trim() || undefined,
      disabledModules,
      moduleOrder,
      locationSelectorEnabled,
      storeLivesEnabled,
      radioStations: radioStations.map((st) => ({
        ...st,
        streamUrl: st.streamUrl?.trim() || undefined,
      })),
    };

    try {
      localStorage.setItem('vv_visual_config_backup', JSON.stringify(nextSettings));
    } catch {
      // ignore storage errors
    }

    const safeUpdaterId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const { error } = await supabase.from('app_settings').upsert(
      {
        setting_key: 'visual_config',
        setting_value: nextSettings,
        updated_by: safeUpdaterId,
        updated_at: nextSettings.visualConfigUpdatedAt,
      },
      { onConflict: 'setting_key' }
    );

    setSavingSettings(false);
    onSettingsUpdated(nextSettings);
    if (error) {
      notify(
        `SOLO guardado en este dispositivo (Supabase rechazó el guardado global: ${error.message}). Inicia sesión con tu correo real de Supabase con rol admin para guardar para todos.`,
        true
      );
      return;
    }

    notify('Configuración total guardada en Supabase y aplicada en toda la plataforma.');
    emitGlobalDataSync('settings', 'admin:saveGlobalSettings');
  };

  const handleRotateAccessKey = async () => {
    if (!newAccessKey.trim() || newAccessKey.trim().length < 3) {
      notify('La nueva llave de acceso debe tener al menos 3 caracteres.', true);
      return;
    }
    if (newAccessKey.trim() !== confirmNewAccessKey.trim()) {
      notify('Las dos llaves de acceso no coinciden.', true);
      return;
    }
    const digest = await createStoredAccessKey(newAccessKey);
    try {
      localStorage.setItem('vv_gestor_security_cache', JSON.stringify(digest));
    } catch {
      // ignore
    }
    const safeUpdaterId = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
    const { error } = await supabase.from('app_settings').upsert(
      {
        setting_key: 'gestor_security',
        setting_value: digest,
        updated_by: safeUpdaterId,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
    if (error) {
      notify(`No se pudo actualizar la llave en Supabase: ${error.message}`, true);
      return;
    }
    setNewAccessKey('');
    setConfirmNewAccessKey('');
    notify('Subcontraseña / llave de acceso de Gestor Total actualizada correctamente.');
  };

  // Statistics calculations by range (hora, hoy, semana, mes, año)
  const statsSummary = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    let cutoffMs = startOfToday;
    if (statsRange === 'hora') cutoffMs = now.getTime() - 60 * 60 * 1000;
    else if (statsRange === 'hoy') cutoffMs = startOfToday;
    else if (statsRange === 'semana') cutoffMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    else if (statsRange === 'mes') cutoffMs = now.getTime() - 30 * 24 * 60 * 60 * 1000;
    else if (statsRange === 'ano') cutoffMs = now.getTime() - 365 * 24 * 60 * 60 * 1000;

    const resetMs = statsResetAt ? new Date(statsResetAt).getTime() : 0;
    const isAfterReset = (iso?: string) => {
      if (!resetMs || Number.isNaN(resetMs)) return true;
      if (!iso) return false;
      const ms = new Date(iso).getTime();
      return !Number.isNaN(ms) && ms >= resetMs;
    };

    const inRange = (iso?: string) => {
      if (!iso) return false;
      const ms = new Date(iso).getTime();
      return !Number.isNaN(ms) && ms >= Math.max(cutoffMs, resetMs || 0);
    };

    const activeEvents = events.filter((ev) => isAfterReset(ev.created_at));
    const activePosts = allPosts.filter((p) => isAfterReset(p.created_at));
    const activeDeals = deals.filter((d) => isAfterReset(d.created_at));

    const periodEvents = activeEvents.filter((ev) => inRange(ev.created_at));
    const periodPosts = activePosts.filter((p) => inRange(p.created_at));
    const periodProfiles = profiles.filter((u) => inRange(u.created_at));
    const periodDeals = activeDeals.filter((d) => inRange(d.created_at));

    const businessDeals = activeDeals.filter((d) => d.category !== 'mensaje');
    const messageDeals = activeDeals.filter((d) => d.category === 'mensaje');
    const periodBusinessDeals = periodDeals.filter((d) => d.category !== 'mensaje');
    const periodMessageDeals = periodDeals.filter((d) => d.category === 'mensaje');

    const uniqueActors = new Set(
      periodEvents.map((e) => e.actor_id || e.session_id || `ev-${e.id}`)
    ).size;

    // Chart buckets
    let buckets: Array<{ label: string; events: number; posts: number }> = [];

    if (statsRange === 'hora' || statsRange === 'hoy') {
      buckets = Array.from({ length: 24 }, (_, hour) => ({
        label: `${String(hour).padStart(2, '0')}h`,
        events: 0,
        posts: 0,
      }));
      activeEvents
        .filter((e) => new Date(e.created_at).getTime() >= startOfToday)
        .forEach((e) => {
          const h = new Date(e.created_at).getHours();
          if (buckets[h]) buckets[h].events += 1;
        });
      activePosts
        .filter((p) => new Date(p.created_at).getTime() >= startOfToday)
        .forEach((p) => {
          const h = new Date(p.created_at).getHours();
          if (buckets[h]) buckets[h].posts += 1;
        });
    } else if (statsRange === 'semana') {
      const dayNames = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
      buckets = Array.from({ length: 7 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
        return {
          label: `${dayNames[d.getDay()]} ${d.getDate()}`,
          events: 0,
          posts: 0,
          dayKey: `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`,
        };
      }).map(({ label, events: ev, posts: po }) => ({ label, events: ev, posts: po }));

      const keyMap = new Map<string, number>();
      for (let i = 0; i < 7; i += 1) {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (6 - i));
        keyMap.set(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`, i);
      }
      periodEvents.forEach((e) => {
        const d = new Date(e.created_at);
        const idx = keyMap.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
        if (idx !== undefined) buckets[idx].events += 1;
      });
      periodPosts.forEach((p) => {
        const d = new Date(p.created_at);
        const idx = keyMap.get(`${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`);
        if (idx !== undefined) buckets[idx].posts += 1;
      });
    } else if (statsRange === 'mes') {
      // 15 2-day buckets across last 30 days
      buckets = Array.from({ length: 15 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - (28 - i * 2));
        return {
          label: `${d.getDate()}/${d.getMonth() + 1}`,
          events: 0,
          posts: 0,
        };
      });
      periodEvents.forEach((e) => {
        const diffDays = Math.floor((now.getTime() - new Date(e.created_at).getTime()) / 86400000);
        const idx = Math.max(0, Math.min(14, 14 - Math.floor(diffDays / 2)));
        buckets[idx].events += 1;
      });
      periodPosts.forEach((p) => {
        const diffDays = Math.floor((now.getTime() - new Date(p.created_at).getTime()) / 86400000);
        const idx = Math.max(0, Math.min(14, 14 - Math.floor(diffDays / 2)));
        buckets[idx].posts += 1;
      });
    } else {
      const monthNames = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'];
      buckets = Array.from({ length: 12 }, (_, i) => {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        return {
          label: monthNames[d.getMonth()],
          events: 0,
          posts: 0,
        };
      });
      const mMap = new Map<string, number>();
      for (let i = 0; i < 12; i += 1) {
        const d = new Date(now.getFullYear(), now.getMonth() - (11 - i), 1);
        mMap.set(`${d.getFullYear()}-${d.getMonth()}`, i);
      }
      periodEvents.forEach((e) => {
        const d = new Date(e.created_at);
        const idx = mMap.get(`${d.getFullYear()}-${d.getMonth()}`);
        if (idx !== undefined) buckets[idx].events += 1;
      });
      periodPosts.forEach((p) => {
        const d = new Date(p.created_at);
        const idx = mMap.get(`${d.getFullYear()}-${d.getMonth()}`);
        if (idx !== undefined) buckets[idx].posts += 1;
      });
    }

    const maxBucket = Math.max(1, ...buckets.map((b) => b.events + b.posts));

    // Top modules/categories breakdown
    const moduleCounts = new Map<string, number>();
    activePosts.forEach((p) => {
      moduleCounts.set(p.category, (moduleCounts.get(p.category) || 0) + 1);
    });
    periodEvents.forEach((ev) => {
      const key =
        (typeof ev.metadata?.category === 'string' && ev.metadata.category) ||
        (ev.entity_type === 'screen' && ev.entity_id) ||
        ev.event_type;
      if (key) {
        moduleCounts.set(key, (moduleCounts.get(key) || 0) + 1);
      }
    });
    const topModules = Array.from(moduleCounts.entries())
      .map(([key, count]) => ({
        key,
        label: CATEGORY_LABELS[key] || key,
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 6);
    const maxModuleCount = Math.max(1, ...topModules.map((m) => m.count));

    const contactEventsAll = activeEvents.filter((e) =>
      ['contact_whatsapp', 'contact_whatsapp_copy', 'contact_phone'].includes(e.event_type)
    );
    const periodContactEvents = periodEvents.filter((e) =>
      ['contact_whatsapp', 'contact_whatsapp_copy', 'contact_phone'].includes(e.event_type)
    );

    const confirmedDealsAll = businessDeals.filter(
      (d) => d.status === 'completed' || d.status === 'confirmed'
    );
    const completedRevenueAll = confirmedDealsAll.reduce(
      (sum, d) => sum + (Number(d.agreed_value) || 0),
      0
    );
    const periodRevenue = periodBusinessDeals
      .filter((d) => d.status === 'completed' || d.status === 'confirmed')
      .reduce((sum, d) => sum + (Number(d.agreed_value) || 0), 0);
    const pipelineVolumeAll = businessDeals
      .filter((d) => d.status === 'reported')
      .reduce((sum, d) => sum + (Number(d.agreed_value) || 0), 0);

    return {
      totalUsers: profiles.length,
      newUsersInPeriod: periodProfiles.length,
      suspendedUsers: suspensions.filter((s) => s.suspended).length,
      periodEventsCount: periodEvents.length,
      uniqueActors,
      totalPosts: activePosts.length,
      activePostsList: activePosts,
      newPostsInPeriod: periodPosts.length,
      publishedPosts: activePosts.filter((p) => p.status === 'published').length,
      pendingPosts: activePosts.filter((p) => p.status === 'pending').length,
      totalBusinessDeals: businessDeals.length,
      businessDealsList: businessDeals,
      confirmedDealsList: confirmedDealsAll,
      periodBusinessDeals: periodBusinessDeals.length,
      totalMessages: messageDeals.length,
      periodMessages: periodMessageDeals.length,
      contactEventsList: contactEventsAll,
      messageDealsList: messageDeals,
      totalContacts: contactEventsAll.length + messageDeals.length,
      periodContacts: periodContactEvents.length + periodMessageDeals.length,
      completedRevenueAll,
      periodRevenue,
      pipelineVolumeAll,
      buckets,
      maxBucket,
      topModules,
      maxModuleCount,
    };
  }, [allPosts, deals, events, profiles, statsRange, statsResetAt, suspensions]);

  // Cumulative independent counters that keep growing even if posts or auctions are deleted
  const lifetimeTotals = useMemo(() => {
    const cached = readLifetimeCounters();
    const evAuctions = events.filter((e) => e.event_type === 'lifetime_auction').length;
    const evPawns = events.filter((e) => e.event_type === 'lifetime_pawn').length;
    const evSales = events.filter((e) => e.event_type === 'lifetime_sale').length;

    const currentAuctions = allPosts.filter((p) => p.category === 'subastas').length;
    const currentPawns = allPosts.filter((p) => p.category === 'empenos').length;
    const currentSales = deals.filter(
      (d) =>
        d.category === 'venta_registrada' ||
        (d.category !== 'mensaje' && (d.status === 'completed' || d.status === 'confirmed'))
    ).length;

    return {
      subastas: Math.max(cached.subastas, evAuctions, currentAuctions),
      empenos: Math.max(cached.empenos, evPawns, currentPawns),
      ventas: Math.max(cached.ventas, evSales, currentSales),
    };
  }, [allPosts, deals, events]);

  const audienceStats = useMemo(() => {
    const resetMs = statsResetAt ? new Date(statsResetAt).getTime() : 0;
    const afterResetEvents =
      resetMs && !Number.isNaN(resetMs)
        ? events.filter((e) => new Date(e.created_at).getTime() >= resetMs)
        : events;
    const uniqueVisits = afterResetEvents.filter((e) => e.event_type === 'unique_visit');
    const fallbackVisits =
      uniqueVisits.length > 0 ? uniqueVisits : afterResetEvents.filter((e) => e.event_type === 'app_visit');
    const observerVisits = fallbackVisits.filter((e) => !e.actor_id).length;

    let women = 0;
    let men = 0;
    let otherGender = 0;
    const ageBuckets: Record<string, number> = {
      '18–25': 0,
      '26–35': 0,
      '36–45': 0,
      '46–60': 0,
      '60+': 0,
      'Sin dato': 0,
    };

    profiles.forEach((p) => {
      const g = (p.gender || '').toLowerCase();
      if (g.includes('femen') || g.includes('mujer') || g === 'f') women += 1;
      else if (g.includes('mascul') || g.includes('hombre') || g === 'm') men += 1;
      else otherGender += 1;

      const a = typeof p.age === 'number' ? p.age : 0;
      if (a >= 18 && a <= 25) ageBuckets['18–25'] += 1;
      else if (a >= 26 && a <= 35) ageBuckets['26–35'] += 1;
      else if (a >= 36 && a <= 45) ageBuckets['36–45'] += 1;
      else if (a >= 46 && a <= 60) ageBuckets['46–60'] += 1;
      else if (a > 60) ageBuckets['60+'] += 1;
      else ageBuckets['Sin dato'] += 1;
    });

    return {
      uniqueVisitsCount: fallbackVisits.length,
      visitLog: fallbackVisits.slice(0, 120),
      observerVisits,
      women,
      men,
      otherGender,
      ageBuckets,
    };
  }, [events, profiles, statsResetAt]);

  const userNameMap = useMemo(() => {
    const map = new Map<string, string>();
    profiles.forEach((p) => {
      if (p.id && p.display_name) map.set(p.id, p.display_name);
    });
    return map;
  }, [profiles]);

  const userEmailMap = useMemo(() => {
    const map = new Map<string, string>();
    events.forEach((ev) => {
      if (ev.actor_id && ev.event_type === 'user_directory_sync') {
        const em = typeof ev.metadata?.email === 'string' ? ev.metadata.email : '';
        if (em && !map.has(ev.actor_id)) {
          map.set(ev.actor_id, em);
        }
      }
    });
    return map;
  }, [events]);

  const suspensionMap = useMemo(() => {
    const map = new Map<string, UserSuspensionRecord>();
    suspensions.forEach((s) => map.set(s.user_id, s));
    return map;
  }, [suspensions]);

  const userPostCounts = useMemo(() => {
    const map = new Map<string, number>();
    allPosts.forEach((p) => {
      if (p.owner_id) map.set(p.owner_id, (map.get(p.owner_id) || 0) + 1);
    });
    return map;
  }, [allPosts]);

  const visiblePosts = useMemo(() => {
    const q = postQuery.trim().toLowerCase();
    return allPosts.filter((p) => {
      const statusOk = postFilter === 'all' || p.status === postFilter;
      if (!statusOk) return false;
      const catOk = postCategoryFilter === 'all' || p.category === postCategoryFilter;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.cleanDescription.toLowerCase().includes(q) ||
        p.zone.toLowerCase().includes(q) ||
        (CATEGORY_LABELS[p.category] || p.category).toLowerCase().includes(q)
      );
    });
  }, [allPosts, postCategoryFilter, postFilter, postQuery]);

  const deletedProfileCount = useMemo(
    () => profiles.filter((u) => u.display_name === '[Cuenta eliminada]').length,
    [profiles]
  );

  const visibleUsers = useMemo(() => {
    const q = userQuery.trim().toLowerCase();
    return profiles.filter((u) => {
      if (!showDeletedProfiles && u.display_name === '[Cuenta eliminada]' && !q.includes('eliminad')) {
        return false;
      }
      if (!q) return true;
      const em = userEmailMap.get(u.id) || '';
      return (
        u.display_name.toLowerCase().includes(q) ||
        (u.phone || '').toLowerCase().includes(q) ||
        (u.zone || '').toLowerCase().includes(q) ||
        (u.cedula || '').toLowerCase().includes(q) ||
        em.toLowerCase().includes(q)
      );
    });
  }, [profiles, showDeletedProfiles, userEmailMap, userQuery]);

  const businessDealsOnly = useMemo(
    () => deals.filter((d) => d.category !== 'mensaje'),
    [deals]
  );

  const pendingAuctionsCount = allPosts.filter(
    (p) => p.category === 'subastas' && p.status === 'pending'
  ).length;
  const activeProfileCount = profiles.length - deletedProfileCount;

  const DRIVER_AWARD_GOAL = 50;
  const STORE_AWARD_GOAL = 30;

  const adminDriverRanking = useMemo(() => {
    const seen = new Set<string>();
    return allPosts
      .filter((p) => {
        if (p.category !== 'mototaxi' || !p.meta.driverProfile) return false;
        const k = p.owner_id || p.id;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      .map((drv) => {
        const rides = drv.meta.completedRides || 0;
        const pct = Math.min(100, Math.round((rides / DRIVER_AWARD_GOAL) * 100));
        return {
          id: drv.id,
          name: drv.meta.authorName || drv.title,
          zone: drv.zone,
          plate: drv.meta.driverProfile?.plate || '',
          rides,
          pct,
          awardReady: rides >= DRIVER_AWARD_GOAL,
        };
      })
      .sort((a, b) => b.rides - a.rides || a.name.localeCompare(b.name, 'es'));
  }, [allPosts]);

  const adminSalesRanking = useMemo(() => {
    const map = new Map<
      string,
      {
        key: string;
        name: string;
        typeLabel: 'Comercio' | 'Vendedor';
        zone: string;
        salesCount: number;
        salesTotal: number;
      }
    >();
    for (const p of allPosts) {
      if (p.category === 'mototaxi') continue;
      const count = p.meta.salesCount || 0;
      const isBusiness = p.category === 'directorio';
      if (!isBusiness && count <= 0) continue;
      const key = p.owner_id || p.id;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          key,
          name: isBusiness ? p.title : p.meta.authorName || p.title,
          typeLabel: isBusiness ? 'Comercio' : 'Vendedor',
          zone: p.zone,
          salesCount: count,
          salesTotal: p.meta.salesTotal || 0,
        });
      } else {
        existing.salesCount += count;
        existing.salesTotal += p.meta.salesTotal || 0;
        if (isBusiness && existing.typeLabel !== 'Comercio') {
          existing.name = p.title;
          existing.typeLabel = 'Comercio';
        }
      }
    }
    return Array.from(map.values())
      .map((item) => ({
        ...item,
        pct: Math.min(100, Math.round((item.salesCount / STORE_AWARD_GOAL) * 100)),
        awardReady: item.salesCount >= STORE_AWARD_GOAL,
      }))
      .sort(
        (a, b) =>
          b.salesCount - a.salesCount ||
          b.salesTotal - a.salesTotal ||
          a.name.localeCompare(b.name, 'es')
      );
  }, [allPosts]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Shield className="w-6 h-6 text-[#16b84e]" />
            <span>Gestor Total · Acceso Único</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Cuenta exclusiva: <b>{userEmail || GESTOR_TOTAL_EMAIL}</b> · Control absoluto de ingresos, usuarios, textos, subastas, empeños y diseño.
          </p>
        </div>

        <button
          type="button"
          onClick={() => loadAdminData(true)}
          disabled={refreshing}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 text-[#16b84e] ${refreshing ? 'animate-spin' : ''}`} />
          <span>{refreshing ? 'actualizando...' : 'actualizar datos'}</span>
        </button>
      </div>

      {!hasDbAdminRole && (() => {
        const isFallback = currentUserId === GESTOR_FALLBACK_UID;
        const targetEmail = userEmail || GESTOR_TOTAL_EMAIL;
        const syncSql = `-- 1) Confirmar correo y asignar rol de Gestor Total
UPDATE auth.users
SET email_confirmed_at = COALESCE(email_confirmed_at, now())
WHERE email = '${targetEmail}';

INSERT INTO public.admin_users (user_id)
SELECT id FROM auth.users
WHERE email = '${targetEmail}'
ON CONFLICT (user_id) DO NOTHING;

-- 2) Políticas RLS de control total (ver, editar y ELIMINAR) para Gestor Total
DROP POLICY IF EXISTS "admin_full_posts" ON public.posts;
CREATE POLICY "admin_full_posts" ON public.posts FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "admin_full_profiles" ON public.profiles;
CREATE POLICY "admin_full_profiles" ON public.profiles FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "admin_full_comments" ON public.comments;
CREATE POLICY "admin_full_comments" ON public.comments FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "admin_full_deals" ON public.deals;
CREATE POLICY "admin_full_deals" ON public.deals FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "admin_full_suspensions" ON public.user_suspensions;
CREATE POLICY "admin_full_suspensions" ON public.user_suspensions FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "admin_full_settings" ON public.app_settings;
CREATE POLICY "admin_full_settings" ON public.app_settings FOR ALL
  USING (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()))
  WITH CHECK (EXISTS (SELECT 1 FROM public.admin_users WHERE user_id = auth.uid()));

DROP POLICY IF EXISTS "public_read_settings" ON public.app_settings;
CREATE POLICY "public_read_settings" ON public.app_settings FOR SELECT
  USING (true);

DROP POLICY IF EXISTS "community_write_allowed_settings" ON public.app_settings;
CREATE POLICY "community_write_allowed_settings" ON public.app_settings FOR INSERT
  TO authenticated
  WITH CHECK (setting_key IN (
    'vv_community_surveys',
    'live_event_streams_v1',
    'human_audit_log_v1',
    'municipal_overrides_v1',
    'perm_deleted_messages_v1',
    'perm_deleted_users_v1',
    'store_lives'
  ));

DROP POLICY IF EXISTS "community_update_allowed_settings" ON public.app_settings;
CREATE POLICY "community_update_allowed_settings" ON public.app_settings FOR UPDATE
  TO authenticated
  USING (setting_key IN (
    'vv_community_surveys',
    'live_event_streams_v1',
    'human_audit_log_v1',
    'municipal_overrides_v1',
    'perm_deleted_messages_v1',
    'perm_deleted_users_v1',
    'store_lives'
  ))
  WITH CHECK (setting_key IN (
    'vv_community_surveys',
    'live_event_streams_v1',
    'human_audit_log_v1',
    'municipal_overrides_v1',
    'perm_deleted_messages_v1',
    'perm_deleted_users_v1',
    'store_lives'
  ));

-- 3) Activar actualización en tiempo real (Supabase Realtime)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.posts;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.comments;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.app_settings;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;`;

        return (
          <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 space-y-2.5 text-xs text-amber-950 dark:text-amber-100">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="font-bold text-sm">
                {isFallback
                  ? `Falta confirmar o sincronizar la sesión real de ${targetEmail} en Supabase`
                  : 'Falta habilitar permisos totales en la tabla admin_users de Supabase'}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(syncSql);
                      setSqlCopied(true);
                      setTimeout(() => setSqlCopied(false), 2500);
                    } catch {
                      notify('Copia el bloque SQL manualmente.', true);
                    }
                  }}
                  className="min-h-[34px] px-3 py-1.5 rounded-lg bg-amber-900 dark:bg-amber-200 text-white dark:text-amber-950 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  {sqlCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{sqlCopied ? 'SQL copiado' : 'Copiar SQL para Supabase'}</span>
                </button>
                {onRefreshAdminStatus && (
                  <button
                    type="button"
                    disabled={checkingSync}
                    onClick={async () => {
                      setCheckingSync(true);
                      await onRefreshAdminStatus();
                      await loadAdminData(true);
                      setCheckingSync(false);
                    }}
                    className="min-h-[34px] px-3 py-1.5 rounded-lg border border-amber-400 dark:border-amber-700 font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${checkingSync ? 'animate-spin' : ''}`} />
                    <span>{checkingSync ? 'Verificando...' : 'Verificar permisos'}</span>
                  </button>
                )}
              </div>
            </div>
            <p className="leading-relaxed">
              {isFallback
                ? `Actualmente estás en sesión local porque Supabase no inició sesión con ${targetEmail} (puede faltar crear la cuenta con ese correo en "crear cuenta" o confirmar el correo). Pega este SQL en Supabase → SQL Editor, luego cierra sesión y vuelve a entrar:`
                : `Tu ID real en Supabase es ${currentUserId}. Pega y ejecuta este SQL en Supabase → SQL Editor para activar escritura total en toda la base de datos:`}
            </p>
            <pre className="p-2.5 rounded-xl bg-white/80 dark:bg-black/40 border border-amber-200 dark:border-amber-800/70 font-mono text-[11px] overflow-x-auto select-all">
              {syncSql}
            </pre>
          </div>
        );
      })()}

      {actionMsg && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{actionMsg}</span>
          </div>
          <button type="button" onClick={() => setActionMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
          <button type="button" onClick={() => setErrorMsg(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Admin Navigation Tabs — strict RBAC hides Gestor Total-only sections from Gestor Municipal */}
      <div className="flex items-center gap-2 mb-1">
        <span
          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-extrabold ${
            effectiveSuperAdmin
              ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-400/40'
              : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-400/40'
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>
            {effectiveSuperAdmin
              ? 'Acceso Total · Gestor Total'
              : `Gestor Municipal · ${activeMunicipality} (algunas áreas 🔒 Solo Gestor Total)`}
          </span>
        </span>
      </div>
      {credentialRequests.filter((r) => r.status === 'pending').length > 0 && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/45 border-2 border-[#ffd62e] p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 font-bold text-amber-950 dark:text-amber-100">
            <KeyRound className="w-4 h-4 text-[#16b84e] shrink-0" />
            <span>
              Tienes {credentialRequests.filter((r) => r.status === 'pending').length} solicitud(es) pendiente(s) de cambio de correo o contraseña.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setTab('users')}
            className="min-h-[34px] px-3 rounded-lg bg-[#16b84e] text-white font-bold cursor-pointer whitespace-nowrap"
          >
            Revisar y aprobar
          </button>
        </div>
      )}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          ...(effectiveSuperAdmin
            ? [{ id: 'stats' as const, label: 'contabilidad y estadísticas', icon: BarChart3 }]
            : []),
          {
            id: 'posts' as const,
            label: `subastas y publicaciones (${pendingAuctionsCount} sub. pend.)`,
            icon: Megaphone,
          },
          { id: 'users' as const, label: `perfiles y usuarios (${activeProfileCount})`, icon: Users },
          ...(effectiveSuperAdmin
            ? [{ id: 'modules' as const, label: 'módulos y botones', icon: LayoutGrid }]
            : []),
          { id: 'comments' as const, label: `comentarios y chats (${comments.length})`, icon: MessageSquare },
          ...(effectiveSuperAdmin
            ? [{ id: 'deals' as const, label: `ingresos y negocios (${businessDealsOnly.length})`, icon: DollarSign }]
            : []),
          { id: 'history' as const, label: `registro histórico (${auditEntries.length})`, icon: Clock },
          {
            id: 'settings' as const,
            label: effectiveSuperAdmin ? 'textos, colores y llave' : 'diseño municipal y emisoras',
            icon: Palette,
          },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer inline-flex items-center gap-1.5 transition-colors ${
                tab === t.id
                  ? 'bg-[#16b84e] text-white shadow-sm'
                  : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#16b84e]/50'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
          Cargando datos administrativos desde Supabase...
        </div>
      ) : (
        <>
          {/* 1. REAL-TIME STATISTICS & ACCOUNTING */}
          {tab === 'stats' && (
            <div className="space-y-5">
              {/* Time-range selector */}
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-600 dark:text-slate-300">
                  <Clock className="w-4 h-4 text-[#16b84e]" />
                  <span>Periodo de análisis:</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'hora', label: 'última hora' },
                      { id: 'hoy', label: 'hoy (por horas)' },
                      { id: 'semana', label: 'semana (7 días)' },
                      { id: 'mes', label: 'mes (30 días)' },
                      { id: 'ano', label: 'año (12 meses)' },
                    ] as const
                  ).map((r) => (
                    <button
                      key={r.id}
                      type="button"
                      onClick={() => setStatsRange(r.id)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer transition-colors ${
                        statsRange === r.id
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                      }`}
                    >
                      {r.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => loadAdminData(true)}
                    disabled={refreshing}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-[#16b84e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                    <span>Refrescar</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmResetStats(true)}
                    className="min-h-[36px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Poner cifras en cero</span>
                  </button>
                </div>
              </div>

              {confirmResetStats && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-950 dark:text-amber-100 space-y-0.5">
                    <p className="font-extrabold">¿Seguro que deseas poner las cifras y contabilidad en cero?</p>
                    <p>Esto reinicia los contadores de ingresos, negocios, contactos y visitas desde hoy. Los perfiles de usuarios registrados NO se eliminan.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmResetStats(false)}
                      className="min-h-[36px] px-3 rounded-xl border border-amber-300 dark:border-amber-700 text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const iso = new Date().toISOString();
                        setStatsResetAt(iso);
                        try {
                          localStorage.setItem('vv_stats_reset_at_v1', iso);
                        } catch {
                          // ignore
                        }
                        setConfirmResetStats(false);
                        notify('Cifras reiniciadas en cero desde ahora. Perfiles intactos.');
                      }}
                      className="min-h-[36px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      Sí, reiniciar cifras
                    </button>
                  </div>
                </div>
              )}

              {statsResetAt && (
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300">
                  <span>
                    Contadores contando desde el último reinicio: {new Date(statsResetAt).toLocaleString('es-CO')} (perfiles registrados intactos).
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setStatsResetAt(null);
                      try {
                        localStorage.removeItem('vv_stats_reset_at_v1');
                      } catch {
                        // ignore
                      }
                      notify('Mostrando historial completo nuevamente.');
                    }}
                    className="font-bold text-[#16b84e] hover:underline cursor-pointer"
                  >
                    Ver historial completo
                  </button>
                </div>
              )}

              {/* Financial + Operational KPI Cards (All 6 clickable!) */}
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                <button
                  type="button"
                  onClick={() => setStatsDetailModal('revenue')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <DollarSign className="w-4 h-4 text-[#16b84e]" />
                    <span>Ingresos confirmados (ver)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-[#16b84e]">
                    {formatCOP(statsSummary.completedRevenueAll)}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    +{formatCOP(statsSummary.periodRevenue)} en periodo · Toca para ver quién pagó
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsDetailModal('contacts')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <PhoneCall className="w-4 h-4 text-[#16b84e]" />
                    <span>Contactos y llamadas (ver)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                    {statsSummary.totalContacts}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    +{statsSummary.periodContacts} en periodo · Toca para ver detalle
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsDetailModal('deals')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#ffd62e] p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <TrendingUp className="w-4 h-4 text-[#ffd62e]" />
                    <span>Transacciones / negocios (ver)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                    {statsSummary.totalBusinessDeals}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    +{statsSummary.periodBusinessDeals} nuevas · Toca para abrir lista
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsDetailModal('profiles')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Users className="w-4 h-4 text-[#16b84e]" />
                    <span>Perfiles registrados (ver correos)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums">
                    {statsSummary.totalUsers}
                  </p>
                  <p className="text-[11px] font-semibold text-[#16b84e] tabular-nums">
                    +{statsSummary.newUsersInPeriod} nuevos · {statsSummary.suspendedUsers} bloqueados
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsDetailModal('visitors')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-sky-200 dark:border-sky-800/70 hover:border-[#16b84e] p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-sky-500" />
                    <span>Visitantes únicos (ver nombres)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
                    {audienceStats.uniqueVisitsCount}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    {statsSummary.periodEventsCount} eventos · Toca para ver día y hora
                  </p>
                </button>

                <button
                  type="button"
                  onClick={() => setStatsDetailModal('posts')}
                  className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-amber-400 p-4 space-y-1 cursor-pointer transition-colors"
                >
                  <p className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Megaphone className="w-4 h-4 text-amber-500" />
                    <span>Publicaciones (ver todas)</span>
                  </p>
                  <p className="font-display text-2xl sm:text-3xl font-extrabold tabular-nums text-[#16b84e]">
                    {statsSummary.totalPosts}
                  </p>
                  <p className="text-[11px] text-slate-500 tabular-nums">
                    +{statsSummary.newPostsInPeriod} en periodo · Toca para ver lista
                  </p>
                </button>
              </div>

              {/* Total de registros independientes por módulo */}
              {moduleBreakdown.length > 0 && (
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-emerald-200 dark:border-emerald-900/60 p-5 space-y-4 shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                        Registros por módulo (suma total)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Conteo independiente de publicaciones, fotos y chats diarios de hoy en cada botón.
                      </p>
                    </div>
                    <div className="px-4 py-2 rounded-2xl bg-[#16b84e] text-white text-right shrink-0">
                      <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
                        Total general
                      </p>
                      <p className="font-display text-2xl font-extrabold leading-none tabular-nums">
                        {totalAllModuleRecords}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
                    {moduleBreakdown.map((item) => (
                      <div
                        key={item.screen}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3 py-2.5 flex flex-col justify-between gap-1"
                      >
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-slate-300 leading-tight truncate">
                          {item.label}
                        </span>
                        <div className="flex items-baseline gap-1.5">
                          <span className="font-display text-lg font-extrabold text-slate-900 dark:text-white tabular-nums">
                            {item.count}
                          </span>
                          <span className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                            {item.unit}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Audience & Demographics */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Audiencia: observadores, género y rangos de edad
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500">Observadores (invitados)</p>
                    <p className="font-display text-xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                      {audienceStats.observerVisits}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-rose-50/70 dark:bg-rose-950/25 border border-rose-200 dark:border-rose-800/60 p-3">
                    <p className="text-[11px] text-rose-700 dark:text-rose-300">Mujeres</p>
                    <p className="font-display text-xl font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                      {audienceStats.women}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 p-3">
                    <p className="text-[11px] text-sky-700 dark:text-sky-300">Hombres</p>
                    <p className="font-display text-xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
                      {audienceStats.men}
                    </p>
                  </div>
                  <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
                    <p className="text-[11px] text-slate-500">Otro / sin dato</p>
                    <p className="font-display text-xl font-extrabold tabular-nums">
                      {audienceStats.otherGender}
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                  {Object.entries(audienceStats.ageBuckets).map(([range, count]) => (
                    <div
                      key={range}
                      className="rounded-xl bg-emerald-50/50 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/50 px-3 py-2 text-center"
                    >
                      <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">{range}</p>
                      <p className="font-display font-extrabold text-base text-[#16b84e] tabular-nums">
                        {count}
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Unified KPI Detail Modal */}
              {(statsDetailModal || showUniqueVisitorsModal) && (
                <div
                  className="fixed inset-0 z-50 bg-black/65 backdrop-blur-xs flex items-center justify-center p-4"
                  role="dialog"
                  aria-modal="true"
                  onClick={() => {
                    setStatsDetailModal(null);
                    setShowUniqueVisitorsModal(false);
                  }}
                >
                  <div
                    className="w-full max-w-2xl max-h-[82vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-2xl vv-pop-in"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="flex items-center justify-between gap-2 pb-2 border-b border-slate-200 dark:border-slate-800">
                      <h3 className="font-display font-extrabold text-base">
                        {statsDetailModal === 'profiles' && `Perfiles registrados (${profiles.length}) · Nombres y correos`}
                        {statsDetailModal === 'posts' && `Publicaciones (${statsSummary.activePostsList.length})`}
                        {statsDetailModal === 'deals' && `Transacciones y negocios (${statsSummary.businessDealsList.length})`}
                        {statsDetailModal === 'revenue' && `Ingresos confirmados (${statsSummary.confirmedDealsList.length})`}
                        {statsDetailModal === 'contacts' && `Contactos, llamadas y mensajes (${statsSummary.totalContacts})`}
                        {(statsDetailModal === 'visitors' || (!statsDetailModal && showUniqueVisitorsModal)) &&
                          `Visitantes únicos (${audienceStats.uniqueVisitsCount}) · Nombres, día y hora`}
                      </h3>
                      <button
                        type="button"
                        onClick={() => {
                          setStatsDetailModal(null);
                          setShowUniqueVisitorsModal(false);
                        }}
                        className="w-8 h-8 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center cursor-pointer shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>

                    {statsDetailModal === 'profiles' && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {profiles.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Aún no hay perfiles registrados.</p>
                        ) : (
                          profiles.map((u) => (
                            <div key={u.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate">{u.display_name}</p>
                                <p className="text-slate-500 truncate">
                                  {userEmailMap.get(u.id) || 'Correo protegido / no sincronizado'} · {u.zone || 'La Cruz'}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {u.created_at
                                  ? new Date(u.created_at).toLocaleDateString('es-CO')
                                  : '—'}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {(statsDetailModal === 'visitors' || (!statsDetailModal && showUniqueVisitorsModal)) && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {audienceStats.visitLog.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Aún no hay registros de ingreso único.</p>
                        ) : (
                          audienceStats.visitLog.map((v) => (
                            <div key={v.id} className="py-2.5 flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {v.actor_id
                                  ? userNameMap.get(v.actor_id) || `Usuario (${v.actor_id.slice(0, 8)})`
                                  : 'Observador / invitado'}
                              </span>
                              <span className="text-slate-500 tabular-nums shrink-0">
                                {new Date(v.created_at).toLocaleString('es-CO', {
                                  day: '2-digit',
                                  month: 'short',
                                  year: 'numeric',
                                  hour: '2-digit',
                                  minute: '2-digit',
                                })}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {statsDetailModal === 'posts' && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {statsSummary.activePostsList.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Sin publicaciones en este periodo.</p>
                        ) : (
                          statsSummary.activePostsList.slice(0, 120).map((p) => (
                            <div key={p.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate">{p.title}</p>
                                <p className="text-slate-500 truncate">
                                  {CATEGORY_LABELS[p.category] || p.category} · {userNameMap.get(p.owner_id || '') || 'Vecino'} · {p.zone}
                                </p>
                              </div>
                              <span className="text-[11px] text-slate-400 tabular-nums">
                                {new Date(p.created_at).toLocaleDateString('es-CO')}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {statsDetailModal === 'deals' && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {statsSummary.businessDealsList.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Sin transacciones registradas en este periodo.</p>
                        ) : (
                          statsSummary.businessDealsList.map((d) => (
                            <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate">
                                  {d.notes || CATEGORY_LABELS[d.category || ''] || 'Transacción'}
                                </p>
                                <p className="text-slate-500 truncate">
                                  {userNameMap.get(d.buyer_id || '') || 'Comprador'} ↔ {userNameMap.get(d.seller_id || '') || 'Vendedor'} · Estado: {d.status}
                                </p>
                              </div>
                              <span className="font-extrabold text-[#16b84e] tabular-nums">
                                {formatCOP(Number(d.agreed_value) || 0)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {statsDetailModal === 'revenue' && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {statsSummary.confirmedDealsList.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Aún no hay ingresos confirmados en este periodo.</p>
                        ) : (
                          statsSummary.confirmedDealsList.map((d) => (
                            <div key={d.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                              <div className="min-w-0">
                                <p className="font-bold text-slate-900 dark:text-white truncate">
                                  {userNameMap.get(d.buyer_id || '') || 'Cliente registrado'} → {userNameMap.get(d.seller_id || '') || 'Vendedor'}
                                </p>
                                <p className="text-slate-500 truncate">
                                  {d.notes || 'Ingreso confirmado'} · {new Date(d.created_at).toLocaleString('es-CO')}
                                </p>
                              </div>
                              <span className="font-extrabold text-[#16b84e] tabular-nums">
                                {formatCOP(Number(d.agreed_value) || 0)}
                              </span>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {statsDetailModal === 'contacts' && (
                      <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                        {statsSummary.contactEventsList.length === 0 && statsSummary.messageDealsList.length === 0 ? (
                          <p className="py-4 text-center text-slate-500">Sin contactos o llamadas en este periodo.</p>
                        ) : (
                          <>
                            {statsSummary.contactEventsList.slice(0, 80).map((e) => (
                              <div key={e.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  {e.event_type === 'contact_phone' ? 'Llamada' : 'WhatsApp'} ·{' '}
                                  {e.actor_id ? userNameMap.get(e.actor_id) || `Usuario (${e.actor_id.slice(0, 8)})` : 'Invitado'}
                                </span>
                                <span className="text-slate-500 tabular-nums">
                                  {new Date(e.created_at).toLocaleString('es-CO')}
                                </span>
                              </div>
                            ))}
                            {statsSummary.messageDealsList.slice(0, 60).map((m) => (
                              <div key={m.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                                  Mensaje privado · {userNameMap.get(m.buyer_id || '') || 'Usuario'} → {userNameMap.get(m.seller_id || '') || 'Destinatario'}
                                </span>
                                <span className="text-slate-500 tabular-nums">
                                  {new Date(m.created_at).toLocaleString('es-CO')}
                                </span>
                              </div>
                            ))}
                          </>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* Activity Bar Chart + Top Modules */}
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                <div className="lg:col-span-2 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-base">
                        Curva de actividad ({statsRange === 'ano' ? 'últimos 12 meses' : statsRange === 'mes' ? 'últimos 30 días' : statsRange === 'semana' ? 'últimos 7 días' : 'hoy por hora'})
                      </h2>
                      <p className="text-xs text-slate-500">
                        Visitas, clics de módulos y nuevas publicaciones registradas.
                      </p>
                    </div>
                    <div className="flex items-center gap-3 text-[11px] font-semibold">
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#16b84e]" /> Eventos
                      </span>
                      <span className="inline-flex items-center gap-1">
                        <span className="w-2.5 h-2.5 rounded-sm bg-[#ffd62e]" /> Anuncios
                      </span>
                    </div>
                  </div>

                  <div className="h-48 flex items-end gap-1 sm:gap-1.5 pt-4 border-b border-slate-200 dark:border-slate-800 pb-2 overflow-x-auto">
                    {statsSummary.buckets.map((b, idx) => {
                      const total = b.events + b.posts;
                      const heightPct = total === 0 ? 3 : Math.max(8, Math.round((total / statsSummary.maxBucket) * 100));
                      const postsPct = total === 0 ? 0 : Math.round((b.posts / total) * 100);
                      return (
                        <div
                          key={`${b.label}-${idx}`}
                          title={`${b.label}: ${b.events} eventos, ${b.posts} anuncios`}
                          className="flex-1 min-w-[14px] h-full flex flex-col items-center justify-end gap-1 group"
                        >
                          <span className="text-[10px] font-bold text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity tabular-nums">
                            {total}
                          </span>
                          <div
                            style={{ height: `${heightPct}%` }}
                            className="w-full max-w-[26px] rounded-t-md bg-[#16b84e] overflow-hidden flex flex-col justify-start transition-all"
                          >
                            {postsPct > 0 && (
                              <div
                                style={{ height: `${postsPct}%` }}
                                className="w-full bg-[#ffd62e]"
                              />
                            )}
                          </div>
                          <span className="text-[9px] text-slate-500 dark:text-slate-400 tabular-nums truncate max-w-full">
                            {b.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Top Modules Breakdown */}
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <h2 className="font-display font-bold text-base">Módulos con más movimiento</h2>
                  {statsSummary.topModules.length === 0 ? (
                    <p className="text-xs text-slate-500">Aún no hay actividad categorizada.</p>
                  ) : (
                    <div className="space-y-3">
                      {statsSummary.topModules.map((m) => (
                        <div key={m.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-semibold text-slate-700 dark:text-slate-200 truncate">
                              {m.label}
                            </span>
                            <span className="font-bold text-[#16b84e] tabular-nums">{m.count}</span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{
                                width: `${Math.max(8, Math.round((m.count / statsSummary.maxModuleCount) * 100))}%`,
                              }}
                              className="h-full rounded-full bg-[#16b84e]"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Rankings & Award Readiness (Mototaxis + Comercios/Vendedores) */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <span>Ranking Mototaxis (meta {DRIVER_AWARD_GOAL} carreras)</span>
                    </h2>
                    <span className="text-xs font-bold text-slate-500 tabular-nums">
                      {adminDriverRanking.filter((d) => d.awardReady).length} listos
                    </span>
                  </div>
                  {adminDriverRanking.length === 0 ? (
                    <p className="text-xs text-slate-500">Aún no hay mototaxistas registrados.</p>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {adminDriverRanking.slice(0, 10).map((d, i) => (
                        <div key={d.id} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                              #{i + 1} {d.name}
                              {d.plate ? ` · ${d.plate}` : ''}
                            </span>
                            <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums font-bold">
                              {d.awardReady && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] inline-flex items-center gap-1">
                                  <Award className="w-3 h-3" /> Premiar
                                </span>
                              )}
                              <span className="text-[#16b84e]">{d.rides} carr.</span>
                              <span className="text-slate-500">({d.pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${d.pct}%` }}
                              className={`h-full rounded-full ${
                                d.awardReady ? 'bg-amber-400' : 'bg-[#16b84e]'
                              }`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display font-bold text-base flex items-center gap-2">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <span>Ranking Comercios y Ventas (meta {STORE_AWARD_GOAL})</span>
                    </h2>
                    <span className="text-xs font-bold text-slate-500 tabular-nums">
                      {adminSalesRanking.filter((s) => s.awardReady).length} listos
                    </span>
                  </div>
                  {adminSalesRanking.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Aún no hay ventas ni comercios en el ranking.
                    </p>
                  ) : (
                    <div className="space-y-3 max-h-72 overflow-y-auto pr-1">
                      {adminSalesRanking.slice(0, 10).map((s, i) => (
                        <div key={s.key} className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                              #{i + 1} {s.name}{' '}
                              <span className="text-slate-400 font-normal">({s.typeLabel})</span>
                            </span>
                            <span className="inline-flex items-center gap-1.5 shrink-0 tabular-nums font-bold">
                              {s.awardReady && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-[10px] inline-flex items-center gap-1">
                                  <Award className="w-3 h-3" /> Premiar
                                </span>
                              )}
                              <span className="text-[#16b84e]">{s.salesCount} v.</span>
                              {s.salesTotal > 0 && (
                                <span className="text-slate-600 dark:text-slate-300">
                                  {formatCOP(s.salesTotal)}
                                </span>
                              )}
                              <span className="text-slate-500">({s.pct}%)</span>
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              style={{ width: `${s.pct}%` }}
                              className={`h-full rounded-full ${
                                s.awardReady ? 'bg-amber-400' : 'bg-[#16b84e]'
                              }`}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Recent Live App Events */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <h2 className="font-display font-bold text-base">Últimos eventos en vivo (app_events)</h2>
                {events.length === 0 ? (
                  <p className="text-xs text-slate-500">Sin eventos recientes registrados.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                    {events.slice(0, 20).map((ev) => (
                      <div
                        key={ev.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="px-2 py-0.5 rounded-md bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] font-bold">
                            {ev.event_type}
                          </span>
                          <span className="text-slate-600 dark:text-slate-300 truncate">
                            {ev.entity_type || 'general'} {ev.entity_id ? `· ${ev.entity_id}` : ''}
                          </span>
                        </div>
                        <span className="text-slate-400 tabular-nums">
                          {new Date(ev.created_at).toLocaleString('es-CO')}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. POSTS, DATES, AUCTIONS & PAWN CONTROL */}
          {tab === 'posts' && (
            <div className="space-y-4">
              {/* Pawn Days & Direct Publish Action Bar */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
                      <Landmark className="w-4 h-4 text-[#16b84e]" />
                      <span>Días de empeño, subastas y carga directa</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Activa o pausa el servicio de empeño, habilita días de atención o sube anuncios y fechas al calendario.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setPawnServiceEnabled((v) => !v)}
                      className={`min-h-[38px] px-3.5 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                        pawnServiceEnabled
                          ? 'bg-[#16b84e] text-white'
                          : 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {pawnServiceEnabled ? 'empeños activos' : 'empeños pausados'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowDirectPublish((v) => !v)}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>subir anuncio / fecha</span>
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                  <span className="font-bold text-slate-600 dark:text-slate-300">Municipio activo en gestor:</span>
                  <select
                    value={adminLocationFilter}
                    onChange={(e) => {
                      setAdminLocationFilter(e.target.value);
                    }}
                    className="min-h-[34px] px-3 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                  >
                    <option value="todas">Todos los municipios / zonas</option>
                    <option value="La Cruz">La Cruz, Nariño</option>
                    <option value="El Tambo">El Tambo, Nariño</option>
                    <option value="Pasto">Pasto, Nariño</option>
                    <option value="Popayán">Popayán, Cauca</option>
                    <option value="Cali">Cali, Valle del Cauca</option>
                    {LA_CRUZ_ZONES.map((z) => (
                      <option key={z} value={z}>
                        {z}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Toggle Active Pawn Days */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-800">
                  <span className="text-xs font-semibold text-slate-600 dark:text-slate-400 mr-1">
                    Días de empeño:
                  </span>
                  {WEEKDAYS.map((day) => {
                    const active = pawnActiveDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => togglePawnDay(day)}
                        className={`min-h-[32px] px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                          active
                            ? 'bg-[#16b84e] text-white'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                        }`}
                      >
                        {day}
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => saveGlobalSettings()}
                    disabled={savingSettings}
                    className="ml-auto min-h-[32px] px-3 py-1 rounded-lg border border-[#16b84e] text-[#16b84e] hover:bg-emerald-50 dark:hover:bg-emerald-950/30 text-xs font-bold cursor-pointer"
                  >
                    {savingSettings ? 'guardando...' : 'guardar días de empeño'}
                  </button>
                </div>

                {/* Direct Publish Form (Announcements, Dates, Auctions, Pawn, Products) */}
                {showDirectPublish && (
                  <form
                    onSubmit={handleDirectPublish}
                    className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3"
                  >
                    <p className="text-xs font-bold text-[#16b84e] flex items-center gap-1.5">
                      <CalendarDays className="w-4 h-4" />
                      <span>Publicación directa aprobada (sale al aire y en el Calendario de inmediato)</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <select
                        value={newPostCategory}
                        onChange={(e) => setNewPostCategory(e.target.value)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        <option value="anuncios">Anuncio oficial / portada</option>
                        <option value="eventos">Evento / fecha de calendario</option>
                        <option value="subastas">Subasta</option>
                        <option value="empenos">Empeño</option>
                        <option value="compra_venta">Producto / Compra y venta</option>
                        <option value="directorio">Tienda en Directorio</option>
                        <option value="empleo">Empleo</option>
                        <option value="foro">Aviso en Foro</option>
                      </select>
                      <select
                        value={newPostZone}
                        onChange={(e) => setNewPostZone(e.target.value)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      >
                        {LA_CRUZ_ZONES.map((z) => (
                          <option key={z} value={z}>
                            {z}
                          </option>
                        ))}
                      </select>
                      <input
                        type="text"
                        value={newPostPrice}
                        onChange={(e) => setNewPostPrice(e.target.value)}
                        placeholder="Precio COP (opcional)"
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                      />
                    </div>
                    <input
                      type="text"
                      required
                      value={newPostTitle}
                      onChange={(e) => setNewPostTitle(e.target.value)}
                      placeholder="Título del anuncio, evento o fecha"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <textarea
                      required
                      rows={2}
                      value={newPostDesc}
                      onChange={(e) => setNewPostDesc(e.target.value)}
                      placeholder="Descripción completa..."
                      className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                      <input
                        type="date"
                        value={newPostDate}
                        onChange={(e) => setNewPostDate(e.target.value)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="time"
                        value={newPostTime}
                        onChange={(e) => setNewPostTime(e.target.value)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <div className="flex items-center gap-1.5">
                        <input
                          type="url"
                          value={newPostImageUrl}
                          onChange={(e) => setNewPostImageUrl(e.target.value)}
                          placeholder="URL foto / GIF / video"
                          className="flex-1 min-w-0 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <label className="min-h-[40px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#16b84e] inline-flex items-center gap-1 cursor-pointer shrink-0">
                          <Upload className="w-3.5 h-3.5" />
                          <span>{uploadingDirectMedia ? '...' : 'subir'}</span>
                          <input
                            type="file"
                            accept="image/*,.gif,video/*"
                            className="hidden"
                            disabled={uploadingDirectMedia}
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              e.target.value = '';
                              if (file) {
                                handleUploadAdminMedia(file, setNewPostImageUrl, setUploadingDirectMedia);
                              }
                            }}
                          />
                        </label>
                      </div>
                    </div>
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowDirectPublish(false)}
                        className="min-h-[38px] px-3.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                      >
                        cerrar
                      </button>
                      <button
                        type="submit"
                        disabled={publishingDirect}
                        className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
                      >
                        {publishingDirect ? 'publicando...' : 'publicar ahora'}
                      </button>
                    </div>
                  </form>
                )}
              </div>

              <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 text-xs text-emerald-900 dark:text-emerald-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#16b84e] shrink-0 mt-0.5" />
                <span>
                  <b>Publicación libre para anuncios y artículos:</b> los anuncios, empleos, transporte, empeños, directorio y comentarios salen en vivo automáticamente sin pedir tu aprobación. <b>Solo las Subastas</b> esperan tu revisión: define la <b>fecha</b> y el <b>horario</b> de cada artículo (sábados y domingos) y presiona <b>comenzar</b> para arrancar su reloj de 1 hora. Puedes editar o eliminar cualquier publicación aquí.
                </span>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex flex-wrap gap-1.5">
                  {(['all', 'pending', 'published', 'paused', 'rejected'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setPostFilter(st)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        postFilter === st
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st === 'all' ? 'todos' : (STATUS_LABELS[st] || st).toLowerCase()}
                    </button>
                  ))}
                  {(['all', 'subastas', 'empenos', 'eventos', 'mototaxi'] as const).map((cat) => (
                    <button
                      key={`cat-${cat}`}
                      type="button"
                      onClick={() => setPostCategoryFilter(cat)}
                      className={`min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                        postCategoryFilter === cat
                          ? 'bg-[#16b84e] text-white'
                          : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {cat === 'all' ? 'todas cat.' : cat}
                    </button>
                  ))}
                </div>

                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={postQuery}
                    onChange={(e) => setPostQuery(e.target.value)}
                    placeholder="Buscar anuncio o zona..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              {visiblePosts.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                  No hay publicaciones con este filtro.
                </div>
              ) : (
                <div className="space-y-3">
                  {visiblePosts.map((p) => {
                    const isEditing = editingPostId === p.id;
                    const isAuction = p.category === 'subastas';
                    const auctionDraft = isAuction ? getAuctionDraft(p) : null;
                    const auctionRunning =
                      isAuction &&
                      p.meta.auctionEnd &&
                      new Date(p.meta.auctionEnd).getTime() > Date.now() &&
                      p.status === 'published';

                    return (
                      <div
                        key={p.id}
                        className={`rounded-2xl bg-white dark:bg-[#161f27] border p-4 space-y-3 ${
                          isAuction && p.status === 'pending'
                            ? 'border-amber-300 dark:border-amber-700'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                          <div className="space-y-1 min-w-0">
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                              {CATEGORY_LABELS[p.category] || p.category} · {p.zone} ·{' '}
                              <b>{STATUS_LABELS[p.status] || p.status}</b>
                              {auctionRunning && (
                                <span className="ml-2 px-2 py-0.5 rounded-md bg-emerald-100 dark:bg-emerald-950/60 text-[#16b84e] font-bold">
                                  En vivo hasta {new Date(p.meta.auctionEnd!).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                                </span>
                              )}
                            </p>
                            <h3 className="font-display font-bold text-base truncate">{p.title}</h3>
                            <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                              {p.cleanDescription}
                            </p>
                            <p className="text-xs font-semibold text-[#16b84e] tabular-nums">
                              {formatCOP(p.price)} {p.contact ? `· Tel: ${p.contact}` : ''}
                            </p>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {isAuction && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => activateAuctionOneHour(p)}
                                  className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                                >
                                  <Clock className="w-3.5 h-3.5" />
                                  <span>comenzar (1 hora)</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => closeAuctionNow(p)}
                                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <X className="w-3.5 h-3.5" />
                                  <span>cerrar subasta</span>
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              onClick={() => updatePostStatus(p.id, 'paused')}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Pause className="w-3.5 h-3.5" />
                              <span>pausar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingPostId(null) : startEditPost(p))}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>editar</span>
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                setPendingAdminDelete({
                                  kind: 'post',
                                  id: p.id,
                                  label: p.title || 'esta publicación',
                                })
                              }
                              aria-label="Eliminar publicación o artículo"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>eliminar</span>
                            </button>
                          </div>
                        </div>

                        {isAuction && auctionDraft && (
                          <div className="pt-3 border-t border-amber-200/70 dark:border-amber-800/50 grid grid-cols-1 sm:grid-cols-3 gap-2 items-end">
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                Fecha de subasta (sáb/dom)
                              </label>
                              <input
                                type="date"
                                value={auctionDraft.date}
                                onChange={(e) => setAuctionDraftField(p, 'date', e.target.value)}
                                className="w-full min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            <div>
                              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                Horario asignado al artículo
                              </label>
                              <input
                                type="text"
                                value={auctionDraft.schedule}
                                onChange={(e) => setAuctionDraftField(p, 'schedule', e.target.value)}
                                placeholder="Ej: Sábado 2:00 PM - 3:00 PM"
                                className="w-full min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            </div>
                            <button
                              type="button"
                              onClick={() => saveAuctionSchedule(p)}
                              className="min-h-[36px] px-3 py-1.5 rounded-xl border border-amber-400 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 text-xs font-bold cursor-pointer whitespace-nowrap"
                            >
                              guardar fecha y horario
                            </button>
                          </div>
                        )}

                        {isEditing && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                            <input
                              type="text"
                              value={editPostTitle}
                              onChange={(e) => setEditPostTitle(e.target.value)}
                              placeholder="Título"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:col-span-2"
                            />
                            <input
                              type="text"
                              value={editPostPrice}
                              onChange={(e) => setEditPostPrice(e.target.value)}
                              placeholder="Precio COP"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                            <select
                              value={editPostCategory}
                              onChange={(e) => setEditPostCategory(e.target.value)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            >
                              {Object.entries(CATEGORY_LABELS).map(([k, lbl]) => (
                                <option key={k} value={k}>
                                  {lbl}
                                </option>
                              ))}
                            </select>
                            <select
                              value={editPostZone}
                              onChange={(e) => setEditPostZone(e.target.value)}
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs sm:col-span-2"
                            >
                              {LA_CRUZ_ZONES.map((z) => (
                                <option key={z} value={z}>
                                  {z}
                                </option>
                              ))}
                            </select>
                            <div className="sm:col-span-2 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => setEditingPostId(null)}
                                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                              >
                                cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => saveEditPost(p.id)}
                                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
                              >
                                guardar cambios
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 3. USERS MANAGEMENT, PASSWORD RESET & ACCOUNT REMOVAL */}
          {tab === 'users' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-xs text-slate-500">
                    Todos los perfiles registrados en la app: bloquea, suspende con motivo, edita o elimina cuentas y todo su contenido.
                  </p>
                  {deletedProfileCount > 0 && (
                    <button
                      type="button"
                      onClick={() => setShowDeletedProfiles((v) => !v)}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      {showDeletedProfiles
                        ? 'ocultar cuentas eliminadas'
                        : `ver cuentas eliminadas (${deletedProfileCount})`}
                    </button>
                  )}
                </div>
                <div className="relative w-full sm:w-72">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={userQuery}
                    onChange={(e) => setUserQuery(e.target.value)}
                    placeholder="Buscar por nombre, correo, cédula, tel..."
                    className="w-full min-h-[38px] pl-9 pr-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>
              </div>

              <form
                onSubmit={restoreProfileById}
                className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
              >
                <span className="text-xs font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-1.5 shrink-0">
                  <RotateCcw className="w-3.5 h-3.5 text-[#16b84e]" />
                  <span>Restaurar cuenta por ID:</span>
                </span>
                <input
                  type="text"
                  value={restoreUserId}
                  onChange={(e) => setRestoreUserId(e.target.value)}
                  placeholder="UUID del usuario"
                  className="flex-1 min-h-[36px] px-3 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
                <input
                  type="text"
                  value={restoreUserName}
                  onChange={(e) => setRestoreUserName(e.target.value)}
                  placeholder="Nombre para restaurar"
                  className="sm:w-44 min-h-[36px] px-3 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
                <button
                  type="submit"
                  className="min-h-[36px] px-3.5 py-1 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer shrink-0"
                >
                  restaurar perfil
                </button>
              </form>

              {credentialRequests.length > 0 && (
                <div className="rounded-2xl bg-sky-50/90 dark:bg-sky-950/35 border-2 border-sky-400/70 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display font-extrabold text-sm text-sky-950 dark:text-sky-100 flex items-center gap-2">
                      <KeyRound className="w-4 h-4 text-[#16b84e]" />
                      <span>
                        Solicitudes de cambio de correo y contraseña ({credentialRequests.filter((r) => r.status === 'pending').length} pend.)
                      </span>
                    </h3>
                    <span className="text-[11px] text-sky-800 dark:text-sky-300 font-semibold">
                      Aprueba, envía enlace o copia SQL de cambio directo para Supabase
                    </span>
                  </div>
                  <div className="space-y-2.5">
                    {credentialRequests.slice(0, 20).map((req) => {
                      const draftPass = credNewPassDrafts[req.id] || '';
                      const draftEmail = credNewEmailDrafts[req.id] ?? req.requestedEmail ?? '';
                      const sqlText = buildSupabaseCredentialSql({
                        currentEmail: req.currentEmail,
                        newEmail: (req.kind === 'email' || req.kind === 'both') ? draftEmail : undefined,
                        newPassword: (req.kind === 'password' || req.kind === 'both') ? draftPass : undefined,
                      });
                      const kindLabel =
                        req.kind === 'both'
                          ? 'Correo y contraseña'
                          : req.kind === 'email'
                          ? 'Cambio de correo'
                          : 'Cambio de contraseña';
                      return (
                        <div
                          key={req.id}
                          className="rounded-xl bg-white dark:bg-[#161f27] border border-sky-200 dark:border-sky-800 p-3 space-y-2 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">
                                {req.userName} · <span className="text-[#16b84e]">{kindLabel}</span>
                              </p>
                              <p className="text-[11px] text-slate-600 dark:text-slate-300 break-all">
                                Actual: <b>{req.currentEmail}</b>
                                {req.requestedEmail ? <> → Nuevo: <b>{req.requestedEmail}</b></> : null}
                              </p>
                              {req.note && (
                                <p className="text-[11px] text-slate-500 italic">Nota: {req.note}</p>
                              )}
                              <p className="text-[10px] text-slate-400">
                                {new Date(req.createdAt).toLocaleString('es-CO')}
                              </p>
                            </div>
                            <span
                              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                                req.status === 'approved'
                                  ? 'bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-200'
                                  : req.status === 'rejected'
                                  ? 'bg-rose-100 dark:bg-rose-900/60 text-rose-800 dark:text-rose-200'
                                  : 'bg-amber-100 dark:bg-amber-900/60 text-amber-900 dark:text-amber-200'
                              }`}
                            >
                              {req.status === 'approved'
                                ? 'Aprobada'
                                : req.status === 'rejected'
                                ? 'Rechazada'
                                : 'Pendiente'}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(req.kind === 'email' || req.kind === 'both') && (
                              <input
                                type="email"
                                value={draftEmail}
                                onChange={(e) =>
                                  setCredNewEmailDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                                }
                                placeholder="Nuevo correo para aplicar"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            )}
                            {(req.kind === 'password' || req.kind === 'both') && (
                              <input
                                type="password"
                                autoComplete="new-password"
                                value={draftPass}
                                onChange={(e) =>
                                  setCredNewPassDrafts((prev) => ({ ...prev, [req.id]: e.target.value }))
                                }
                                placeholder="Nueva clave (para SQL directo opcional)"
                                className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                            )}
                          </div>

                          <div className="flex flex-wrap gap-2">
                            <button
                              type="button"
                              onClick={async () => {
                                const safeActor = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
                                await decideCredentialChangeRequest({
                                  requestId: req.id,
                                  status: 'approved',
                                  resolvedBy: userEmail || GESTOR_TOTAL_EMAIL,
                                  actorId: safeActor,
                                  resolutionNote: 'Aprobado por Gestor Total',
                                });
                                if (req.kind === 'password' || req.kind === 'both') {
                                  await sendUserPasswordReset(req.currentEmail);
                                } else {
                                  notify(`Solicitud de ${req.userName} aprobada. Copia el SQL para actualizar el correo en Supabase Auth.`);
                                }
                                await loadAdminData(true);
                              }}
                              className="min-h-[34px] px-3 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-[11px] font-bold cursor-pointer"
                            >
                              {req.kind === 'email' ? 'Aprobar cambio' : 'Aprobar y enviar enlace'}
                            </button>

                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await navigator.clipboard.writeText(sqlText);
                                  setCopiedSqlId(req.id);
                                  setTimeout(() => setCopiedSqlId(null), 2200);
                                  notify('SQL copiado. Pégalo en Supabase → SQL Editor para aplicar el cambio directo.');
                                } catch {
                                  notify('No se pudo copiar automáticamente el SQL.', true);
                                }
                              }}
                              className="min-h-[34px] px-3 rounded-lg bg-slate-900 dark:bg-slate-700 text-[#ffd62e] text-[11px] font-bold cursor-pointer"
                            >
                              {copiedSqlId === req.id ? 'SQL copiado ✓' : 'Copiar SQL cambio directo'}
                            </button>

                            {req.status === 'pending' && (
                              <button
                                type="button"
                                onClick={async () => {
                                  const safeActor = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
                                  await decideCredentialChangeRequest({
                                    requestId: req.id,
                                    status: 'rejected',
                                    resolvedBy: userEmail || GESTOR_TOTAL_EMAIL,
                                    actorId: safeActor,
                                    resolutionNote: 'Rechazado por Gestor Total',
                                  });
                                  notify(`Solicitud de ${req.userName} marcada como rechazada.`);
                                  await loadAdminData(true);
                                }}
                                className="min-h-[34px] px-3 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-300 text-[11px] font-bold cursor-pointer"
                              >
                                Rechazar
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {pinRequests.length > 0 && (
                <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border-2 border-[#ffd62e] p-4 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-display font-extrabold text-sm text-amber-950 dark:text-amber-200 flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#16b84e]" />
                      <span>Solicitudes de PIN de activación ({pinRequests.length})</span>
                    </h3>
                    <span className="text-[11px] text-amber-800 dark:text-amber-300 font-semibold">
                      Comparte el PIN o activa la cuenta aquí mismo
                    </span>
                  </div>
                  <div className="space-y-2">
                    {pinRequests.map((req) => (
                      <div
                        key={req.userId}
                        className="rounded-xl bg-white dark:bg-[#161f27] border border-amber-200 dark:border-amber-800 p-3 flex flex-wrap items-center justify-between gap-3"
                      >
                        <div className="min-w-0">
                          <p className="font-bold text-xs text-slate-900 dark:text-white truncate">
                            {req.displayName} {req.email ? `· ${req.email}` : ''}
                          </p>
                          <p className="text-[10px] text-slate-500">
                            Solicitado: {new Date(req.requestedAt).toLocaleString('es-CO')}
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-3 py-1 rounded-lg bg-slate-900 text-[#ffd62e] font-mono text-sm font-black tracking-widest tabular-nums">
                            {req.pin}
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await navigator.clipboard.writeText(req.pin);
                                setCopiedPinUserId(req.userId);
                                setTimeout(() => setCopiedPinUserId(null), 1800);
                              } catch {
                                // ignore clipboard errors
                              }
                            }}
                            className="min-h-[34px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            {copiedPinUserId === req.userId ? 'Copiado ✓' : 'Copiar PIN'}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              const safeActor = currentUserId === GESTOR_FALLBACK_UID ? null : currentUserId;
                              const res = await approvePinRequestByAdmin(req.userId, safeActor);
                              if (res.ok) {
                                notify(`Cuenta de ${req.displayName} activada correctamente.`);
                              } else {
                                notify(`Error activando cuenta: ${res.error}`, true);
                              }
                              await loadAdminData(true);
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-[11px] font-bold cursor-pointer"
                          >
                            Activar cuenta ahora
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {visibleUsers.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                  No se encontraron usuarios registrados.
                </div>
              ) : (
                <div className="space-y-3">
                  {visibleUsers.map((u) => {
                    const susp = suspensionMap.get(u.id);
                    const isSuspended = Boolean(susp?.suspended);
                    const postCount = userPostCounts.get(u.id) || 0;
                    const syncedEmail = userEmailMap.get(u.id) || '';
                    const isEditing = editingUserId === u.id;
                    const isSuspending = suspendTargetId === u.id;
                    const isPasswordHelp = passwordHelpUserId === u.id;
                    const isDeleteConfirm = deleteUserConfirmId === u.id;

                    return (
                      <div
                        key={u.id}
                        className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-11 h-11 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] font-bold flex items-center justify-center shrink-0">
                              {(u.display_name || 'U').slice(0, 1).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h3 className="font-display font-bold text-sm truncate">
                                  {u.display_name}
                                </h3>
                                <span
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                                    isSuspended
                                      ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                      : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e]'
                                  }`}
                                >
                                  {isSuspended ? 'Bloqueado / Suspendido' : 'Activo'}
                                </span>
                              </div>
                              <p className="text-xs text-slate-500 truncate">
                                {syncedEmail ? `${syncedEmail} · ` : ''}
                                {u.zone || 'La Cruz'} · Tel: {u.phone || 'Sin teléfono'}
                                {u.cedula ? ` · C.C. ${u.cedula}` : ''} · {postCount} anuncios
                              </p>
                              <p className="text-[10px] font-mono text-slate-400 truncate">
                                ID: {u.id}{u.address ? ` · Dir: ${u.address}` : ''}
                              </p>
                              {isSuspended && susp?.reason && (
                                <p className="text-[11px] text-amber-600 dark:text-amber-400">
                                  Motivo: {susp.reason}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                            {syncedEmail.toLowerCase() === GESTOR_TOTAL_EMAIL.toLowerCase() && isMunicipalOnly ? (
                              <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 text-xs font-extrabold">
                                <ShieldCheck className="w-3.5 h-3.5" />
                                <span>🔒 Gestor Total protegido</span>
                              </span>
                            ) : (
                              <>
                            <button
                              type="button"
                              onClick={() => repairOrRestoreUser(u)}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/60 text-[#16b84e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>reparar</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => (isEditing ? setEditingUserId(null) : startEditUser(u))}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              <span>editar</span>
                            </button>

                            {effectiveSuperAdmin && (
                            <button
                              type="button"
                              onClick={() => {
                                if (isPasswordHelp) {
                                  setPasswordHelpUserId(null);
                                } else {
                                  setPasswordHelpUserId(u.id);
                                  setPasswordHelpEmail(syncedEmail);
                                }
                              }}
                              className="min-h-[36px] px-2.5 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/60 text-[#16b84e] text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                            >
                              <KeyRound className="w-3.5 h-3.5" />
                              <span>clave</span>
                            </button>
                            )}

                            {u.id !== currentUserId && syncedEmail.toLowerCase() !== GESTOR_TOTAL_EMAIL.toLowerCase() && (
                              <>
                                {isSuspended ? (
                                  <button
                                    type="button"
                                    onClick={() => toggleUserSuspension(u.id, false, 'Activado por administración')}
                                    className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                  >
                                    <UserCheck className="w-3.5 h-3.5" />
                                    <span>activar</span>
                                  </button>
                                ) : (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        toggleUserSuspension(u.id, true, 'Cuenta bloqueada por administración')
                                      }
                                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <UserX className="w-3.5 h-3.5" />
                                      <span>bloquear</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setSuspendTargetId(isSuspending ? null : u.id)
                                      }
                                      className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-100 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                    >
                                      <Pause className="w-3.5 h-3.5" />
                                      <span>suspender</span>
                                    </button>
                                  </>
                                )}

                                <button
                                  type="button"
                                  onClick={() =>
                                    setPendingAdminDelete({
                                      kind: 'user',
                                      id: u.id,
                                      label: u.display_name || syncedEmail || 'este usuario',
                                    })
                                  }
                                  aria-label="Eliminar perfil"
                                  className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 text-xs font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                  <span>eliminar</span>
                                </button>
                              </>
                            )}
                              </>
                            )}
                          </div>
                        </div>

                        {isEditing && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-4 gap-2">
                            <input
                              type="text"
                              value={editUserName}
                              onChange={(e) => setEditUserName(e.target.value)}
                              placeholder="Nombre visible"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                            <input
                              type="text"
                              value={editUserPhone}
                              onChange={(e) => setEditUserPhone(e.target.value)}
                              placeholder="Teléfono"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                            <input
                              type="text"
                              value={editUserZone}
                              onChange={(e) => setEditUserZone(e.target.value)}
                              placeholder="Zona / vereda"
                              className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => saveEditUser(u.id)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
                            >
                              guardar usuario
                            </button>
                          </div>
                        )}

                        {isPasswordHelp && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5">
                            <p className="text-[11px] text-slate-600 dark:text-slate-400">
                              Envía un enlace seguro al correo del usuario, o genera el SQL directo para cambiar su correo o contraseña desde Supabase → SQL Editor:
                            </p>
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="email"
                                value={passwordHelpEmail}
                                onChange={(e) => setPasswordHelpEmail(e.target.value)}
                                placeholder="Correo actual del usuario"
                                className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                              <button
                                type="button"
                                onClick={() => sendUserPasswordReset(passwordHelpEmail)}
                                className="min-h-[38px] px-4 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                              >
                                <Mail className="w-3.5 h-3.5" />
                                <span>enviar enlace de nueva clave</span>
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                              <input
                                type="email"
                                value={directUserNewEmail}
                                onChange={(e) => setDirectUserNewEmail(e.target.value)}
                                placeholder="Nuevo correo (opcional)"
                                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                              <input
                                type="text"
                                value={directUserNewPassword}
                                onChange={(e) => setDirectUserNewPassword(e.target.value)}
                                placeholder="Nueva contraseña (opcional)"
                                className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                              />
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!passwordHelpEmail.trim()) {
                                    notify('Escribe primero el correo actual del usuario.', true);
                                    return;
                                  }
                                  const sql = buildSupabaseCredentialSql({
                                    currentEmail: passwordHelpEmail,
                                    newEmail: directUserNewEmail.trim() || undefined,
                                    newPassword: directUserNewPassword.trim() || undefined,
                                  });
                                  try {
                                    await navigator.clipboard.writeText(sql);
                                    setCopiedSqlId(u.id);
                                    setTimeout(() => setCopiedSqlId(null), 2200);
                                    notify('SQL copiado. Pégalo en Supabase → SQL Editor para cambiar correo o clave.');
                                  } catch {
                                    notify('No se pudo copiar el SQL.', true);
                                  }
                                }}
                                className="min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-slate-700 text-[#ffd62e] text-[11px] font-bold cursor-pointer"
                              >
                                {copiedSqlId === u.id ? 'SQL copiado ✓' : 'Copiar SQL clave/correo'}
                              </button>
                            </div>
                          </div>
                        )}

                        {isSuspending && (
                          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-col sm:flex-row gap-2">
                            <input
                              type="text"
                              value={suspendReason}
                              onChange={(e) => setSuspendReason(e.target.value)}
                              placeholder="Motivo del bloqueo..."
                              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-amber-300 dark:border-amber-800 bg-white dark:bg-slate-900 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => toggleUserSuspension(u.id, true, suspendReason)}
                              className="min-h-[38px] px-4 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer"
                            >
                              confirmar bloqueo
                            </button>
                          </div>
                        )}

                        {isDeleteConfirm && (
                          <div className="pt-3 border-t border-amber-200 dark:border-amber-900/50 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-700 dark:text-amber-300">
                            <span>
                              ¿Eliminar perfil y publicaciones de <b>{u.display_name}</b> para que vuelva a registrarse?
                            </span>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setDeleteUserConfirmId(null)}
                                className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold cursor-pointer"
                              >
                                cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => removeUserProfile(u.id)}
                                className="min-h-[34px] px-3 rounded-lg bg-amber-600 text-white font-bold cursor-pointer"
                              >
                                sí, eliminar perfil
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {/* 4. MODULES ORDER, VISIBILITY & BUTTONS ("MOVER TODO") */}
          {tab === 'modules' && (
            <div className="space-y-5">
              {/* Expansion & Live Stream Master Switches */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-emerald-200 dark:border-emerald-900/70 p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm flex items-center gap-1.5 text-slate-900 dark:text-white">
                      <MapPin className="w-4 h-4 text-[#16b84e]" />
                      <span>Botón &quot;Mi ubicación&quot; (Colombia)</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Activa el selector de departamentos y municipios con GPS en la barra superior.
                      <b> Permanece oculto por defecto</b> mientras arrancas solo en La Cruz, Nariño.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationSelectorEnabled((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition-colors ${
                      locationSelectorEnabled
                        ? 'bg-[#16b84e] text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {locationSelectorEnabled ? 'Activado' : 'Desactivado'}
                  </button>
                </div>

                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-rose-200 dark:border-rose-900/70 p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <p className="font-display font-bold text-sm flex items-center gap-1.5 text-slate-900 dark:text-white">
                      <Radio className="w-4 h-4 text-rose-500" />
                      <span>Tiendas en Vivo / Podcasts</span>
                    </p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug">
                      Permite que las tiendas virtuales publiquen enlaces de TikTok Live o salas
                      en vivo/podcast con chat y reacciones en el Centro Comercial Virtual.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setStoreLivesEnabled((v) => !v)}
                    className={`min-h-[36px] px-3 rounded-xl text-xs font-extrabold shrink-0 cursor-pointer transition-colors ${
                      storeLivesEnabled
                        ? 'bg-rose-600 text-white'
                        : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {storeLivesEnabled ? 'Activado' : 'Desactivado'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Reorder & Show/Hide Modules organized by sector */}
                <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display font-bold text-base flex items-center gap-2">
                        <LayoutGrid className="w-4 h-4 text-[#16b84e]" />
                        <span>Botones y módulos organizados por sector</span>
                      </h2>
                      <p className="text-xs text-slate-500">
                        Identifica en qué ventana aparece cada botón, cambia su orden o actívalo/ocúltalo.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setModuleOrder(DEFAULT_MODULE_IDS);
                        setDisabledModules([]);
                      }}
                      className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer shrink-0"
                    >
                      restablecer
                    </button>
                  </div>

                  <div className="space-y-4 max-h-[540px] overflow-y-auto pr-1">
                    {MODULE_SECTORS.map((sectorName) => {
                      const sectorItems = moduleOrder
                        .map((id, idx) => ({
                          id,
                          idx,
                          info: ALL_HOME_MODULES.find((m) => m.id === id),
                        }))
                        .filter(
                          (entry): entry is { id: string; idx: number; info: (typeof ALL_HOME_MODULES)[number] } =>
                            Boolean(entry.info && entry.info.sector === sectorName)
                        );
                      if (sectorItems.length === 0) return null;

                      return (
                        <div key={sectorName} className="space-y-2">
                          <div className="flex items-center justify-between px-1 border-b border-slate-200/80 dark:border-slate-800 pb-1">
                            <p className="text-[11px] font-extrabold uppercase tracking-wider text-[#16b84e]">
                              {sectorName}
                            </p>
                            <span className="text-[10px] font-bold text-slate-400 tabular-nums">
                              {sectorItems.length} botones
                            </span>
                          </div>

                          <div className="space-y-1.5">
                            {sectorItems.map(({ id: modId, idx: index, info }) => {
                              const isSpecialLocation = modId === 'mi_ubicacion';
                              const isSpecialLive = modId === 'tiendas_en_vivo';
                              const isHidden = isSpecialLocation
                                ? !locationSelectorEnabled
                                : isSpecialLive
                                ? !storeLivesEnabled
                                : disabledModules.includes(modId);

                              return (
                                <div
                                  key={modId}
                                  className={`rounded-xl border px-3 py-2 flex items-center justify-between gap-2 ${
                                    isHidden
                                      ? 'bg-slate-50 dark:bg-slate-900/40 border-slate-200 dark:border-slate-800 opacity-70'
                                      : 'bg-white dark:bg-[#111920] border-slate-200 dark:border-slate-700'
                                  }`}
                                >
                                  <div className="min-w-0">
                                    <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                      {info.label}
                                    </p>
                                    <p className="text-[10px] text-slate-500 leading-snug">
                                      {info.where}
                                    </p>
                                  </div>

                                  <div className="flex items-center gap-1 shrink-0">
                                    {!isSpecialLocation && !isSpecialLive && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => moveModule(index, -1)}
                                          disabled={index === 0}
                                          aria-label={`Subir ${info.label}`}
                                          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                        >
                                          <ArrowUp className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => moveModule(index, 1)}
                                          disabled={index === moduleOrder.length - 1}
                                          aria-label={`Bajar ${info.label}`}
                                          className="w-7 h-7 rounded-lg border border-slate-200 dark:border-slate-700 flex items-center justify-center disabled:opacity-30 cursor-pointer"
                                        >
                                          <ArrowDown className="w-3.5 h-3.5" />
                                        </button>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => {
                                        if (isSpecialLocation) setLocationSelectorEnabled((v) => !v);
                                        else if (isSpecialLive) setStoreLivesEnabled((v) => !v);
                                        else toggleModuleVisibility(modId);
                                      }}
                                      className={`min-h-[30px] px-2.5 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer ${
                                        isHidden
                                          ? 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                          : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e]'
                                      }`}
                                    >
                                      {isHidden ? (
                                        <>
                                          <EyeOff className="w-3.5 h-3.5" />
                                          <span>oculto</span>
                                        </>
                                      ) : (
                                        <>
                                          <Eye className="w-3.5 h-3.5" />
                                          <span>visible</span>
                                        </>
                                      )}
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

              {/* Buttons, Labels & Notice Banner */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-[#16b84e]" />
                  <span>Botones, textos y aviso global</span>
                </h2>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                    Formato de letras en todos los botones
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { id: 'lowercase' as const, label: 'minúsculas' },
                      { id: 'normal' as const, label: 'Normal' },
                      { id: 'uppercase' as const, label: 'MAYÚSCULAS' },
                    ].map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setButtonCase(opt.id)}
                        className={`min-h-[40px] px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                          buttonCase === opt.id
                            ? 'bg-[#16b84e] text-white border-[#16b84e]'
                            : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Botón portada
                    </label>
                    <input
                      type="text"
                      value={ctaStartLabel}
                      onChange={(e) => setCtaStartLabel(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Botón comprar
                    </label>
                    <input
                      type="text"
                      value={ctaBuyLabel}
                      onChange={(e) => setCtaBuyLabel(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Botón vender
                    </label>
                    <input
                      type="text"
                      value={ctaSellLabel}
                      onChange={(e) => setCtaSellLabel(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Aviso destacado del administrador en Inicio (opcional)
                  </label>
                  <textarea
                    rows={3}
                    value={adminNoticeBanner}
                    onChange={(e) => setAdminNoticeBanner(e.target.value)}
                    placeholder="Ej: Hoy jornada especial de subastas ganaderas desde las 2:00 PM..."
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => saveGlobalSettings()}
                  disabled={savingSettings}
                  className="w-full min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
                >
                  {savingSettings ? 'guardando cambios...' : 'guardar módulos y botones'}
                </button>
              </div>
            </div>
            </div>
          )}

          {/* 5. COMMENTS MODERATION */}
          {tab === 'comments' && (
            <div className="space-y-3">
              {comments.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                  No hay comentarios registrados.
                </div>
              ) : (
                comments.map((c) => {
                  const parsed = parseStarComment(c.body);
                  return (
                    <div
                      key={c.id}
                      className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                          <span>
                            Estado: <b>{c.status}</b> · {new Date(c.created_at).toLocaleString('es-CO')}
                          </span>
                          {parsed.stars !== null && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 font-bold tabular-nums">
                              <Star className="w-3 h-3 fill-[#ffd62e] text-[#ffd62e]" />
                              {parsed.stars}/5
                            </span>
                          )}
                        </div>
                        <p className="text-sm mt-1">{parsed.text || 'Valoración con estrellas'}</p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => updateCommentStatus(c.id, 'published')}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Check className="w-3.5 h-3.5" />
                          <span>publicar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => updateCommentStatus(c.id, 'hidden')}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>ocultar</span>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPendingAdminDelete({
                              kind: 'comment',
                              id: c.id,
                              label: c.body || 'comentario',
                            })
                          }
                          aria-label="Eliminar comentario"
                          className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-600 text-xs font-bold flex items-center gap-1 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>eliminar</span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Forum Live LatinChat Moderation */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3 mt-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Foro en Vivo (LatinChat) · Moderación en tiempo real ({forumChatMessages.length})
                    </h3>
                    <p className="text-xs text-slate-500">
                      Elimina mensajes individuales o limpia la sala en vivo para todos los conectados.
                    </p>
                  </div>
                  {forumChatMessages.length > 0 && (
                    <button
                      type="button"
                      onClick={clearForumChatMessages}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      limpiar foro chat
                    </button>
                  )}
                </div>
                {forumChatMessages.length === 0 ? (
                  <p className="text-xs text-slate-500">No hay mensajes guardados en el Foro Chat.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {forumChatMessages.slice(-40).reverse().map((fm) => (
                      <div key={fm.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                        <div className="min-w-0">
                          <p className="font-bold text-slate-800 dark:text-slate-200">
                            {fm.senderName} {fm.zone ? `· ${fm.zone}` : ''}
                          </p>
                          <p className="text-slate-600 dark:text-slate-400 truncate">
                            {fm.text || '[Imagen adjunta]'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => deleteForumChatMessage(fm.id)}
                          className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 font-bold cursor-pointer shrink-0 whitespace-nowrap"
                        >
                          eliminar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Private Chats Moderation */}
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Chats Privados entre usuarios ({deals.filter((d) => d.category === 'mensaje').length})
                  </h3>
                  {deals.filter((d) => d.category === 'mensaje').length > 0 && (
                    <button
                      type="button"
                      onClick={clearAllPrivateChats}
                      className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-amber-600 text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      eliminar todos los chats privados
                    </button>
                  )}
                </div>
                {deals.filter((d) => d.category === 'mensaje').length === 0 ? (
                  <p className="text-xs text-slate-500">Sin mensajes privados registrados.</p>
                ) : (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-64 overflow-y-auto">
                    {deals
                      .filter((d) => d.category === 'mensaje')
                      .slice(0, 40)
                      .map((m) => (
                        <div key={m.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                          <div className="min-w-0">
                            <p className="font-mono text-[10px] text-slate-400 truncate">
                              De: {m.buyer_id || '-'} → Para: {m.seller_id || '-'} ·{' '}
                              {new Date(m.created_at).toLocaleString('es-CO')}
                            </p>
                            <p className="text-slate-700 dark:text-slate-200 truncate">{m.notes}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => deletePrivateDeal(m.id)}
                            className="min-h-[34px] px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 font-bold cursor-pointer shrink-0 whitespace-nowrap"
                          >
                            eliminar chat
                          </button>
                        </div>
                      ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 6. DEALS, ACCOUNTING & MANUAL INCOME ENTRY */}
          {tab === 'deals' && (
            <div className="space-y-4">
              {/* Cumulative lifetime counters independent of deletions */}
              <div className="rounded-2xl bg-gradient-to-br from-[#0d3b20] to-[#135c31] text-white p-4 space-y-3 border border-white/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold uppercase tracking-wider text-[#ffd62e]">
                      Contadores históricos acumulados
                    </p>
                    <p className="text-[11px] text-emerald-100/90">
                      Siguen sumando aunque elimines una publicación, subasta o empeño.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const iso = new Date().toISOString();
                        setStatsResetAt(iso);
                        try {
                          localStorage.setItem('vv_stats_reset_at_v1', iso);
                        } catch {
                          // ignore
                        }
                        notify('Cifras contables reiniciadas en cero desde ahora. Perfiles y contadores históricos intactos.');
                      }}
                      className="min-h-[34px] px-3 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Poner cifras en cero</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllDeals(true)}
                      disabled={businessDealsOnly.length === 0}
                      className="min-h-[34px] px-3 rounded-xl bg-amber-600 hover:bg-amber-500 disabled:opacity-40 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar todos</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2.5">
                  <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 text-center">
                    <p className="text-[11px] text-emerald-100 font-semibold">Subastas hechas</p>
                    <p className="font-display text-2xl sm:text-3xl font-black text-[#ffd62e] tabular-nums">
                      {lifetimeTotals.subastas}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 text-center">
                    <p className="text-[11px] text-emerald-100 font-semibold">Empeños hechos</p>
                    <p className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums">
                      {lifetimeTotals.empenos}
                    </p>
                  </div>
                  <div className="rounded-xl bg-white/10 backdrop-blur-sm border border-white/15 p-3 text-center">
                    <p className="text-[11px] text-emerald-100 font-semibold">Ventas cerradas</p>
                    <p className="font-display text-2xl sm:text-3xl font-black text-[#7df9a8] tabular-nums">
                      {lifetimeTotals.ventas}
                    </p>
                  </div>
                </div>
              </div>

              {confirmDeleteAllDeals && (
                <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border-2 border-amber-400 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="text-xs text-amber-900 dark:text-amber-100">
                    <p className="font-extrabold">¿Eliminar todos los {businessDealsOnly.length} registros de ingresos y negocios?</p>
                    <p>Los mensajes privados, perfiles y contadores históricos acumulados NO se borran.</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteAllDeals(false)}
                      className="min-h-[34px] px-3 rounded-xl border border-amber-300 text-xs font-bold cursor-pointer"
                    >
                      Cancelar
                    </button>
                    <button
                      type="button"
                      disabled={deletingDeals}
                      onClick={deleteAllBusinessDeals}
                      className="min-h-[34px] px-4 rounded-xl bg-amber-600 hover:bg-amber-500 text-slate-950 text-xs font-extrabold cursor-pointer"
                    >
                      {deletingDeals ? 'Eliminando...' : 'Sí, eliminar todos'}
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs text-slate-500">Ingresos completados / confirmados</p>
                  <p className="font-display text-2xl font-extrabold text-[#16b84e] tabular-nums">
                    {formatCOP(statsSummary.completedRevenueAll)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs text-slate-500">En negociación / pujas abiertas</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums">
                    {formatCOP(statsSummary.pipelineVolumeAll)}
                  </p>
                </div>
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4">
                  <p className="text-xs text-slate-500">Mensajes privados registrados</p>
                  <p className="font-display text-2xl font-extrabold tabular-nums">
                    {statsSummary.totalMessages}
                  </p>
                </div>
              </div>

              <form
                onSubmit={handleAddManualDeal}
                className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
              >
                <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  Registrar ingreso o movimiento contable manual
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                  <input
                    type="text"
                    required
                    value={manualDealNotes}
                    onChange={(e) => setManualDealNotes(e.target.value)}
                    placeholder="Concepto (ej. Comisión subasta, pauta comercial)"
                    className="sm:col-span-2 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    type="number"
                    required
                    value={manualDealAmount}
                    onChange={(e) => setManualDealAmount(e.target.value)}
                    placeholder="Valor COP"
                    className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                  />
                  <div className="flex gap-2">
                    <select
                      value={manualDealCategory}
                      onChange={(e) => setManualDealCategory(e.target.value)}
                      className="flex-1 min-h-[38px] px-2.5 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="compra_venta">Comercio</option>
                      <option value="subastas">Subastas</option>
                      <option value="empenos">Empeños</option>
                      <option value="anuncios">Pauta</option>
                    </select>
                    <button
                      type="submit"
                      disabled={savingManualDeal}
                      className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                    >
                      {savingManualDeal ? '...' : 'registrar'}
                    </button>
                  </div>
                </div>
              </form>

              {businessDealsOnly.length === 0 ? (
                <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                  No hay negocios u ofertas registradas.
                </div>
              ) : (
                businessDealsOnly.map((d) => (
                  <div
                    key={d.id}
                    className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-xs text-slate-500">
                        {CATEGORY_LABELS[d.category] || d.category} · Estado: <b>{d.status}</b> ·{' '}
                        {new Date(d.created_at).toLocaleDateString('es-CO')}
                      </p>
                      <p className="text-sm mt-1">{d.notes || 'Sin notas'}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                      <p className="font-display font-bold text-base text-[#16b84e] tabular-nums">
                        {d.agreed_value ? formatCOP(d.agreed_value) : 'A convenir'}
                      </p>
                      <select
                        value={d.status}
                        onChange={(e) => updateDealStatus(d.id, e.target.value as DealStatus)}
                        className="min-h-[36px] px-2.5 py-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                      >
                        <option value="reported">reportado</option>
                        <option value="confirmed">confirmado</option>
                        <option value="completed">completado</option>
                        <option value="disputed">en disputa</option>
                        <option value="cancelled">cancelado</option>
                      </select>
                      {confirmDeleteDealId === d.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => deleteDeal(d.id)}
                            className="min-h-[34px] px-2.5 rounded-xl bg-amber-600 text-white text-[11px] font-bold cursor-pointer"
                          >
                            Sí
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteDealId(null)}
                            className="min-h-[34px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                          >
                            No
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteDealId(d.id)}
                          aria-label="Eliminar registro"
                          title="Eliminar este registro"
                          className="min-h-[36px] px-2.5 rounded-xl border border-amber-200 dark:border-amber-900 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 6B. FULL HISTORICAL RECORD (Eventos, domicilios, negocios y acciones) */}
          {tab === 'history' && (
            <div className="space-y-4">
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                      <Clock className="w-4 h-4 text-[#16b84e]" />
                      <span>Registro histórico en lenguaje claro</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cada movimiento explicado de forma sencilla: publicaciones, eliminaciones, música, subastas, compras, juegos, transmisiones en vivo y cambios de configuración.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void syncAuditLogFromCloud().then(setAuditEntries)}
                    className="min-h-[34px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>Actualizar</span>
                  </button>
                </div>

                {/* Search + Category Pills */}
                <div className="space-y-2.5">
                  <div className="relative">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      value={auditSearch}
                      onChange={(e) => setAuditSearch(e.target.value)}
                      placeholder="Buscar por persona, municipio o acción..."
                      className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {(['all', ...Object.keys(AUDIT_CATEGORY_LABEL)] as Array<'all' | HumanAuditEntry['category']>).map(
                      (cat) => (
                        <button
                          key={cat}
                          type="button"
                          onClick={() => setAuditCategoryFilter(cat)}
                          className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer transition ${
                            auditCategoryFilter === cat
                              ? 'bg-[#16b84e] text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {cat === 'all' ? 'Todos' : AUDIT_CATEGORY_LABEL[cat]}
                        </button>
                      )
                    )}
                  </div>
                </div>

                {(() => {
                  const q = auditSearch.trim().toLowerCase();
                  const filtered = auditEntries.filter((e) => {
                    if (auditCategoryFilter !== 'all' && e.category !== auditCategoryFilter) return false;
                    if (q) {
                      const hay = `${e.description} ${e.actor} ${e.location || ''} ${AUDIT_CATEGORY_LABEL[e.category]}`.toLowerCase();
                      if (!hay.includes(q)) return false;
                    }
                    return true;
                  });
                  if (filtered.length === 0) {
                    return (
                      <p className="text-xs text-slate-500 py-8 text-center">
                        No hay movimientos registrados con ese filtro todavía. Las próximas acciones aparecerán aquí en español claro.
                      </p>
                    );
                  }
                  return (
                    <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
                      {filtered.map((entry) => (
                        <div
                          key={entry.id}
                          className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 space-y-0.5">
                            <p className="font-semibold text-slate-900 dark:text-white leading-snug">
                              {entry.description}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-slate-400">
                              <span className="font-bold text-[#16b84e]">{AUDIT_CATEGORY_LABEL[entry.category]}</span>
                              {' · '}
                              {entry.actor}
                              {entry.location ? ` · ${entry.location}` : ''}
                            </p>
                          </div>
                          <span className="text-[11px] text-slate-500 whitespace-nowrap shrink-0 tabular-nums">
                            {formatAuditTimestamp(entry.at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  );
                })()}
              </div>
            </div>
          )}

          {/* 7. VISUAL DESIGN, ALL MAIN TEXTS, IMAGES, SCHEDULES & ACCESS KEY */}
          {tab === 'settings' && (
            <div className="max-w-3xl space-y-5">
              {/* Personalización visual por municipio — disponible para Gestor Municipal (su pueblo) y Gestor Total (cualquiera) */}
              <section className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/40 p-5 sm:p-6 space-y-4 shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display font-bold text-base flex items-center gap-2 text-slate-900 dark:text-white">
                      <MapPin className="w-4 h-4 text-[#16b84e]" />
                      <span>Personalización visual por municipio</span>
                    </h2>
                    <p className="text-xs text-slate-500">
                      Cambia el fondo, portada, sub-banner, slogan, clima, WhatsApp y correo de cada municipio de forma independiente.
                    </p>
                  </div>
                  <select
                    value={editMuni}
                    onChange={(e) => setEditMuni(e.target.value)}
                    disabled={isMunicipalOnly}
                    className="min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-bold disabled:opacity-70"
                  >
                    {Array.from(
                      new Set([
                        activeMunicipality,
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
                      ])
                    ).map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>Color de fondo general (opcional)</span>
                    <div className="flex gap-2">
                      <input
                        type="color"
                        value={muniBgColor || '#0f172a'}
                        onChange={(e) => setMuniBgColor(e.target.value)}
                        className="w-10 h-9 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={muniBgColor}
                        onChange={(e) => setMuniBgColor(e.target.value)}
                        placeholder="#0f172a o vacío"
                        className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                      />
                    </div>
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>Imagen de fondo general (URL)</span>
                    <input
                      type="url"
                      value={muniBgImageUrl}
                      onChange={(e) => setMuniBgImageUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>Portada / Banner principal (URL)</span>
                    <input
                      type="url"
                      value={muniBannerUrl}
                      onChange={(e) => setMuniBannerUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>Sub-banner (URL)</span>
                    <input
                      type="url"
                      value={muniSubBannerUrl}
                      onChange={(e) => setMuniSubBannerUrl(e.target.value)}
                      placeholder="https://..."
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                    <span>Slogan de la portada</span>
                    <input
                      type="text"
                      value={muniSlogan}
                      onChange={(e) => setMuniSlogan(e.target.value)}
                      placeholder={`Ej: Bienvenidos a ${editMuni}, tierra de emprendedores`}
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                    <span>Frase del banner / aviso local</span>
                    <input
                      type="text"
                      value={muniBannerPhrase}
                      onChange={(e) => setMuniBannerPhrase(e.target.value)}
                      placeholder="Ej: ¡Este fin de semana grandes fiestas en el parque!"
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>Ubicación y clima</span>
                    <input
                      type="text"
                      value={muniWeatherLabel}
                      onChange={(e) => setMuniWeatherLabel(e.target.value)}
                      placeholder={`${editMuni}, Nariño · 18°C`}
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200">
                    <span>WhatsApp del municipio</span>
                    <input
                      type="text"
                      value={muniWhatsapp}
                      onChange={(e) => setMuniWhatsapp(e.target.value)}
                      placeholder="57300..."
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                  <label className="space-y-1 font-semibold text-slate-700 dark:text-slate-200 sm:col-span-2">
                    <span>Correo del municipio</span>
                    <input
                      type="email"
                      value={muniEmail}
                      onChange={(e) => setMuniEmail(e.target.value)}
                      placeholder={`contacto@${editMuni.toLowerCase().replace(/\s+/g, '')}.com`}
                      className="w-full min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                    />
                  </label>
                </div>

                <div className="flex justify-end">
                  <button
                    type="button"
                    disabled={savingMuniTheme}
                    onClick={handleSaveMunicipalTheme}
                    className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
                  >
                    <ShieldCheck className="w-4 h-4" />
                    <span>{savingMuniTheme ? 'Guardando...' : `Guardar diseño de ${editMuni}`}</span>
                  </button>
                </div>
              </section>

              {isMunicipalOnly && (
                <div className="rounded-2xl border border-amber-400/40 bg-amber-50 dark:bg-amber-950/35 px-4 py-3 text-xs font-semibold text-amber-800 dark:text-amber-200">
                  🔒 Los colores base de la app, logos, nombres globales, redes sociales, bolsa, gestores y contraseñas son exclusivos de <strong>Gestor Total</strong>. Puedes agregar nuevas emisoras abajo.
                </div>
              )}

              <form
                onSubmit={saveGlobalSettings}
                className={`rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm ${
                  isMunicipalOnly ? 'opacity-90' : ''
                }`}
              >
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <Settings className="w-4 h-4 text-[#16b84e]" />
                  <span>
                    {isMunicipalOnly
                      ? 'Emisoras locales (solo agregar)'
                      : 'Diseño, colores, textos globales, horarios y emisoras'}
                  </span>
                </h2>

                {/* Primary color + intensity */}
                <div className={`rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3 ${isMunicipalOnly ? 'hidden' : ''}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-bold text-slate-700 dark:text-slate-200">
                      Color principal e intensidad
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {COLOR_PRESETS.map((cp) => (
                        <button
                          key={cp.hex}
                          type="button"
                          onClick={() => setPrimaryColor(cp.hex)}
                          title={cp.name}
                          className={`w-7 h-7 rounded-full border-2 cursor-pointer ${
                            primaryColor.toLowerCase() === cp.hex.toLowerCase()
                              ? 'border-slate-900 dark:border-white scale-110'
                              : 'border-white/60'
                          }`}
                          style={{ backgroundColor: cp.hex }}
                        />
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="w-11 h-10 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={primaryColor}
                        onChange={(e) => setPrimaryColor(e.target.value)}
                        className="flex-1 min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </div>
                    <div>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="font-semibold text-slate-600 dark:text-slate-400">
                          Intensidad visual
                        </span>
                        <span className="font-bold text-[#16b84e] tabular-nums">{colorIntensity}%</span>
                      </div>
                      <input
                        type="range"
                        min={50}
                        max={130}
                        value={colorIntensity}
                        onChange={(e) => setColorIntensity(Number(e.target.value))}
                        className="w-full accent-[#16b84e] cursor-pointer"
                      />
                    </div>
                  </div>

                  {/* Extended Full Theme Palette (secondary, accent, bg, card, text, buttons) */}
                  <div className="pt-3 border-t border-slate-200 dark:border-slate-700/70 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        Paleta completa del tema (previsualización en vivo)
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          const payload = { secondaryColor, accentColor, cardBgColor, textToneColor, buttonToneColor };
                          try {
                            localStorage.setItem('vv_admin_extra_palette_v1', JSON.stringify(payload));
                            document.documentElement.style.setProperty('--vv-secondary', secondaryColor);
                            document.documentElement.style.setProperty('--vv-accent', accentColor);
                            document.documentElement.style.setProperty('--vv-card-bg', cardBgColor);
                            document.documentElement.style.setProperty('--vv-text-tone', textToneColor);
                            document.documentElement.style.setProperty('--vv-btn-tone', buttonToneColor);
                            document.documentElement.style.setProperty('--vv-primary', primaryColor);
                          } catch {
                            // ignore
                          }
                          setAppBgColor(appBgColor || cardBgColor);
                          notify('Paleta completa aplicada y guardada en tu navegador.');
                        }}
                        className="min-h-[30px] px-3 rounded-lg bg-[#16b84e] text-white text-[11px] font-bold cursor-pointer"
                      >
                        Aplicar paleta ahora
                      </button>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                      {[
                        { label: 'Secundario', value: secondaryColor, setter: setSecondaryColor },
                        { label: 'Acento', value: accentColor, setter: setAccentColor },
                        { label: 'Tarjetas', value: cardBgColor, setter: setCardBgColor },
                        { label: 'Texto', value: textToneColor, setter: setTextToneColor },
                        { label: 'Botones', value: buttonToneColor, setter: setButtonToneColor },
                      ].map((item) => (
                        <label key={item.label} className="space-y-1 text-[10.5px] font-semibold text-slate-600 dark:text-slate-300">
                          <span className="block">{item.label}</span>
                          <div className="flex items-center gap-1.5">
                            <input
                              type="color"
                              value={item.value}
                              onChange={(e) => item.setter(e.target.value)}
                              className="w-8 h-8 rounded border border-slate-300 dark:border-slate-700 cursor-pointer shrink-0"
                            />
                            <span className="font-mono text-[10px] truncate">{item.value}</span>
                          </div>
                        </label>
                      ))}
                    </div>
                  </div>
                </div>

                {effectiveSuperAdmin && (
                  <>
                {/* Typography Style & Scale */}
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-slate-200">
                    <Type className="w-4 h-4 text-[#16b84e]" />
                    <span>Estilo y tamaño de letra en toda la plataforma</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                        Estilo tipográfico
                      </label>
                      <div className="grid grid-cols-2 gap-1.5">
                        {[
                          { id: 'modern' as const, label: 'Moderna' },
                          { id: 'editorial' as const, label: 'Editorial Serif' },
                          { id: 'classic' as const, label: 'Clásica' },
                          { id: 'mono' as const, label: 'Monospace' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFontStyle(opt.id)}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                              fontStyle === opt.id
                                ? 'bg-[#16b84e] text-white border-[#16b84e]'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold text-slate-500 mb-1.5">
                        Tamaño de letra global
                      </label>
                      <div className="grid grid-cols-3 gap-1.5">
                        {[
                          { id: 'small' as const, label: 'Pequeño' },
                          { id: 'normal' as const, label: 'Normal' },
                          { id: 'large' as const, label: 'Grande' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() => setFontScale(opt.id)}
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl text-xs font-bold border cursor-pointer ${
                              fontScale === opt.id
                                ? 'bg-[#16b84e] text-white border-[#16b84e]'
                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Per-Element Font Family & Size Controls */}
                <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-800/50 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 text-xs font-bold text-slate-800 dark:text-slate-100">
                      <Type className="w-4 h-4 text-[#16b84e]" />
                      <span>Tipo de letra y tamaño independiente para cada parte</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => setTypography(DEFAULT_TYPOGRAPHY)}
                      className="px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                    >
                      restablecer (botones en colonna)
                    </button>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {(
                      [
                        { key: 'buttons' as const, label: 'Botones (global y celular)', sample: 'Botón de ejemplo' },
                        { key: 'wordmark' as const, label: 'Letrero superior Vértice Vivo', sample: 'Vértice VIVO' },
                        { key: 'headings' as const, label: 'Títulos y encabezados', sample: 'Título principal' },
                        { key: 'body' as const, label: 'Textos generales', sample: 'Texto de lectura normal' },
                        { key: 'cards' as const, label: 'Tarjetas y anuncios', sample: 'Tarjeta de anuncio' },
                      ] as const
                    ).map((item) => {
                      const current = typography[item.key] || { font: 'dm_sans', size: 'md' };
                      return (
                        <div
                          key={item.key}
                          className="rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3 space-y-2"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-extrabold text-slate-700 dark:text-slate-200">
                              {item.label}
                            </span>
                            <span
                              className="text-xs font-bold text-[#16b84e] truncate"
                              style={{ fontFamily: getFontCss(current.font) }}
                            >
                              {item.sample}
                            </span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <select
                              value={current.font || 'dm_sans'}
                              onChange={(e) =>
                                setTypography((prev) => ({
                                  ...prev,
                                  [item.key]: {
                                    ...prev[item.key],
                                    font: e.target.value as FontFamilyKey,
                                  },
                                }))
                              }
                              aria-label={`Fuente para ${item.label}`}
                              className="min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-semibold"
                            >
                              {FONT_OPTIONS.map((f) => (
                                <option key={f.id} value={f.id}>
                                  {f.label}
                                </option>
                              ))}
                            </select>
                            <select
                              value={current.size || 'md'}
                              onChange={(e) =>
                                setTypography((prev) => ({
                                  ...prev,
                                  [item.key]: {
                                    ...prev[item.key],
                                    size: e.target.value as FontSizeKey,
                                  },
                                }))
                              }
                              aria-label={`Tamaño para ${item.label}`}
                              className="min-h-[36px] px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-[11px] font-semibold"
                            >
                              {FONT_SIZE_OPTIONS.map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.label}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* All Editable Main Texts */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Nombre de la plataforma (barra y portada)
                    </label>
                    <input
                      type="text"
                      value={brandTitle}
                      onChange={(e) => setBrandTitle(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Etiqueta superior de portada (Kicker)
                    </label>
                    <input
                      type="text"
                      value={homeKicker}
                      onChange={(e) => setHomeKicker(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Eslogan principal del día en portada
                    </label>
                    <input
                      type="text"
                      value={slogan}
                      onChange={(e) => setSlogan(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Ubicación y clima cabecera
                    </label>
                    <input
                      type="text"
                      value={locationLabel}
                      onChange={(e) => setLocationLabel(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Frase de pantalla de bienvenida (Splash)
                    </label>
                    <input
                      type="text"
                      value={splashSub}
                      onChange={(e) => setSplashSub(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Frase banner inferior La Cruz
                    </label>
                    <input
                      type="text"
                      value={footerTagline}
                      onChange={(e) => setFooterTagline(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Banner portada Inicio (foto, GIF o video)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={heroBgUrl}
                        onChange={(e) => setHeroBgUrl(e.target.value)}
                        placeholder="Por defecto: Iglesia de La Cruz"
                        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <label className="min-h-[42px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#16b84e] inline-flex items-center gap-1 cursor-pointer shrink-0">
                        <Video className="w-3.5 h-3.5" />
                        <span>{uploadingHeroBg ? '...' : 'subir'}</span>
                        <input
                          type="file"
                          accept="image/*,.gif,video/*"
                          className="hidden"
                          disabled={uploadingHeroBg}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleUploadAdminMedia(f, setHeroBgUrl, setUploadingHeroBg);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Fondo pantalla Splash (foto, GIF o video)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={splashBgUrl}
                        onChange={(e) => setSplashBgUrl(e.target.value)}
                        placeholder="Por defecto: Panorámica del pueblo"
                        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <label className="min-h-[42px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#16b84e] inline-flex items-center gap-1 cursor-pointer shrink-0">
                        <Video className="w-3.5 h-3.5" />
                        <span>{uploadingSplashBg ? '...' : 'subir'}</span>
                        <input
                          type="file"
                          accept="image/*,.gif,video/*"
                          className="hidden"
                          disabled={uploadingSplashBg}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleUploadAdminMedia(f, setSplashBgUrl, setUploadingSplashBg);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Color de fondo general de la app (opcional)
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={appBgColor || '#f4f7f5'}
                        onChange={(e) => setAppBgColor(e.target.value)}
                        className="w-11 h-10 rounded-lg border border-slate-300 dark:border-slate-700 cursor-pointer"
                      />
                      <input
                        type="text"
                        value={appBgColor}
                        onChange={(e) => setAppBgColor(e.target.value)}
                        placeholder="Por defecto (vacío)"
                        className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Fondo general de toda la app (foto o GIF)
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="url"
                        value={appBgImageUrl}
                        onChange={(e) => setAppBgImageUrl(e.target.value)}
                        placeholder="https://... (tapiz de fondo)"
                        className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <label className="min-h-[42px] px-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-[#16b84e] inline-flex items-center gap-1 cursor-pointer shrink-0">
                        <Upload className="w-3.5 h-3.5" />
                        <span>{uploadingAppBg ? '...' : 'subir'}</span>
                        <input
                          type="file"
                          accept="image/*,.gif"
                          className="hidden"
                          disabled={uploadingAppBg}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) handleUploadAdminMedia(f, setAppBgImageUrl, setUploadingAppBg);
                          }}
                        />
                      </label>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Correo oficial de contacto
                    </label>
                    <input
                      type="email"
                      value={contactEmail}
                      onChange={(e) => setContactEmail(e.target.value)}
                      placeholder="correo@ejemplo.com"
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      WhatsApp oficial de soporte
                    </label>
                    <input
                      type="text"
                      value={waOfficial}
                      onChange={(e) => setWaOfficial(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Horario de subastas
                    </label>
                    <input
                      type="text"
                      value={auctionSched}
                      onChange={(e) => setAuctionSched(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Horario y condiciones de empeños
                    </label>
                    <input
                      type="text"
                      value={pawnSched}
                      onChange={(e) => setPawnSched(e.target.value)}
                      className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                {/* Official Social Network Links */}
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Enlaces oficiales de redes sociales (pie de página)
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Facebook
                      </label>
                      <input
                        type="url"
                        value={socialFacebook}
                        onChange={(e) => setSocialFacebook(e.target.value)}
                        placeholder="https://facebook.com/..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Instagram
                      </label>
                      <input
                        type="url"
                        value={socialInstagram}
                        onChange={(e) => setSocialInstagram(e.target.value)}
                        placeholder="https://instagram.com/..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        TikTok
                      </label>
                      <input
                        type="url"
                        value={socialTiktok}
                        onChange={(e) => setSocialTiktok(e.target.value)}
                        placeholder="https://tiktok.com/@..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        YouTube
                      </label>
                      <input
                        type="url"
                        value={socialYoutube}
                        onChange={(e) => setSocialYoutube(e.target.value)}
                        placeholder="https://youtube.com/@..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        X (Twitter)
                      </label>
                      <input
                        type="url"
                        value={socialX}
                        onChange={(e) => setSocialX(e.target.value)}
                        placeholder="https://x.com/..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Threads
                      </label>
                      <input
                        type="url"
                        value={socialThreads}
                        onChange={(e) => setSocialThreads(e.target.value)}
                        placeholder="https://threads.net/@..."
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Gestor de Bolsa Credentials (scoped exclusively to BolsaView) */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#16b84e]" />
                      <span>Doble gestor · Módulo Bolsa de Valores</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Asigna las 3 credenciales (usuario, correo y contraseña) para que únicamente el encargado designado administre el módulo de Bolsa e inversiones.
                    </p>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Nombre / Usuario gestor
                      </label>
                      <input
                        type="text"
                        value={bolsaManagerName}
                        onChange={(e) => setBolsaManagerName(e.target.value)}
                        placeholder="Ej: Nombre Completo"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Correo del gestor de bolsa
                      </label>
                      <input
                        type="email"
                        value={bolsaManagerEmail}
                        onChange={(e) => setBolsaManagerEmail(e.target.value)}
                        placeholder="correo@ejemplo.com"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                        Contraseña de acceso
                      </label>
                      <input
                        type="password"
                        value={bolsaManagerPassword}
                        onChange={(e) => setBolsaManagerPassword(e.target.value)}
                        placeholder="Asigna una clave segura"
                        className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                    </div>
                  </div>
                </div>

                {/* Gestores Municipales y Lista de Bloqueos (IP / Identificador) */}
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div>
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[#ffd62e]" />
                      <span>Gestores municipales (verificación) y bloqueos IP</span>
                    </h3>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Asigna gestores locales por municipio (con cédula y correo) y gestiona identificadores o IPs bloqueadas.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={mgrName}
                      onChange={(e) => setMgrName(e.target.value)}
                      placeholder="Nombre completo del gestor"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="email"
                      value={mgrEmail}
                      onChange={(e) => setMgrEmail(e.target.value)}
                      placeholder="Correo electrónico"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      value={mgrCedula}
                      onChange={(e) => setMgrCedula(e.target.value)}
                      placeholder="Número de cédula"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <input
                      type="text"
                      value={mgrMunicipality}
                      onChange={(e) => setMgrMunicipality(e.target.value)}
                      placeholder="Municipio (ej. La Cruz, Nariño)"
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                    <select
                      value={mgrRole}
                      onChange={(e) => setMgrRole(e.target.value as 'gestor_total' | 'gestor' | 'gestor_bolsa')}
                      className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="gestor">Gestor local municipal</option>
                      <option value="gestor_bolsa">Gestor de Bolsa</option>
                      <option value="gestor_total">Apoyo Gestor Total</option>
                    </select>
                    <button
                      type="button"
                      onClick={async () => {
                        if (!mgrName.trim() || !mgrEmail.trim()) return;
                        const entry = {
                          id: `${Date.now()}`,
                          name: mgrName.trim(),
                          email: mgrEmail.trim().toLowerCase(),
                          cedula: mgrCedula.trim(),
                          municipality: mgrMunicipality.trim() || 'La Cruz, Nariño',
                          role: mgrRole,
                        };
                        const next = [entry, ...localManagers];
                        setLocalManagers(next);
                        setMgrName('');
                        setMgrEmail('');
                        setMgrCedula('');
                        try {
                          localStorage.setItem('vv_local_managers_v1', JSON.stringify(next));
                        } catch {
                          // ignore
                        }
                        await supabase.from('app_settings').upsert(
                          {
                            setting_key: 'local_managers_registry',
                            setting_value: { managers: next, blockedIps },
                          },
                          { onConflict: 'setting_key' }
                        );
                        notify('Gestor municipal registrado correctamente.');
                      }}
                      className="min-h-[38px] px-4 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
                    >
                      Agregar gestor
                    </button>
                  </div>

                  {localManagers.length > 0 && (
                    <div className="space-y-1.5">
                      {localManagers.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold truncate">
                              {m.name} · <span className="text-[#16b84e]">{m.role}</span>
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {m.email} · CC {m.cedula || '—'} · {m.municipality}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={async () => {
                              const next = localManagers.filter((x) => x.id !== m.id);
                              setLocalManagers(next);
                              try {
                                localStorage.setItem('vv_local_managers_v1', JSON.stringify(next));
                              } catch {
                                // ignore
                              }
                              await supabase.from('app_settings').upsert(
                                {
                                  setting_key: 'local_managers_registry',
                                  setting_value: { managers: next, blockedIps },
                                },
                                { onConflict: 'setting_key' }
                              );
                            }}
                            className="text-rose-600 text-[11px] font-bold cursor-pointer"
                          >
                            Quitar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* IP / Identifier Blocklist */}
                  <div className="pt-2 space-y-2">
                    <div className="flex gap-2">
                      <input
                        type="text"
                        value={newBlockedIp}
                        onChange={(e) => setNewBlockedIp(e.target.value)}
                        placeholder="IP, correo o ID a bloquear..."
                        className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          const v = newBlockedIp.trim();
                          if (!v || blockedIps.includes(v)) return;
                          const next = [v, ...blockedIps];
                          setBlockedIps(next);
                          setNewBlockedIp('');
                          try {
                            localStorage.setItem('vv_blocked_ips_v1', JSON.stringify(next));
                          } catch {
                            // ignore
                          }
                          await supabase.from('app_settings').upsert(
                            {
                              setting_key: 'local_managers_registry',
                              setting_value: { managers: localManagers, blockedIps: next },
                            },
                            { onConflict: 'setting_key' }
                          );
                          notify(`"${v}" agregado a la lista de bloqueos.`);
                        }}
                        className="min-h-[38px] px-3.5 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
                      >
                        Bloquear
                      </button>
                    </div>
                    {blockedIps.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {blockedIps.map((ip) => (
                          <span
                            key={ip}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 text-[11px] font-mono text-rose-700 dark:text-rose-300"
                          >
                            <span>{ip}</span>
                            <button
                              type="button"
                              onClick={async () => {
                                const next = blockedIps.filter((x) => x !== ip);
                                setBlockedIps(next);
                                try {
                                  localStorage.setItem('vv_blocked_ips_v1', JSON.stringify(next));
                                } catch {
                                  // ignore
                                }
                                await supabase.from('app_settings').upsert(
                                  {
                                    setting_key: 'local_managers_registry',
                                    setting_value: { managers: localManagers, blockedIps: next },
                                  },
                                  { onConflict: 'setting_key' }
                                );
                              }}
                              className="font-bold hover:text-rose-900 cursor-pointer"
                            >
                              ×
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                  </>
                )}

                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <h3 className="font-display font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                    <Radio className="w-4 h-4 text-[#16b84e]" />
                    <span>Emisoras de La Cruz en línea (añadir, enlaces y stream directo)</span>
                  </h3>

                  {/* Add New Station Form for Gestor Total */}
                  <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 p-3.5 space-y-2.5">
                    <p className="text-xs font-bold text-[#0d3b20] dark:text-[#16b84e] flex items-center gap-1.5">
                      <Plus className="w-4 h-4" />
                      <span>Añadir nueva emisora</span>
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                      <input
                        type="text"
                        value={newStationName}
                        onChange={(e) => setNewStationName(e.target.value)}
                        placeholder="Nombre de la emisora"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="text"
                        value={newStationDial}
                        onChange={(e) => setNewStationDial(e.target.value)}
                        placeholder="Dial (ej: 102.5 FM)"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="text"
                        value={newStationTagline}
                        onChange={(e) => setNewStationTagline(e.target.value)}
                        placeholder="Descripción corta"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="url"
                        value={newStationWebUrl}
                        onChange={(e) => setNewStationWebUrl(e.target.value)}
                        placeholder="URL página web (https://...)"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <input
                        type="url"
                        value={newStationStreamUrl}
                        onChange={(e) => setNewStationStreamUrl(e.target.value)}
                        placeholder="URL stream audio MP3/AAC"
                        className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          if (!newStationName.trim()) {
                            notify('Escribe el nombre de la nueva emisora.', true);
                            return;
                          }
                          const created: RadioStationItem = {
                            id: `st-${Date.now()}`,
                            name: newStationName.trim(),
                            dial: newStationDial.trim() || 'Online',
                            tagline: newStationTagline.trim() || 'Señal comunitaria en vivo',
                            genres: 'Variada · Comunitaria',
                            webUrl: newStationWebUrl.trim() || newStationStreamUrl.trim() || '',
                            streamUrl: newStationStreamUrl.trim() || '',
                            whatsapp: waOfficial || '',
                          };
                          setRadioStations((prev) => [...prev, created]);
                          setNewStationName('');
                          setNewStationDial('');
                          setNewStationTagline('');
                          setNewStationWebUrl('');
                          setNewStationStreamUrl('');
                          notify(`Emisora "${created.name}" añadida. Pulsa "guardar configuración total" para publicarla.`);
                        }}
                        className="min-h-[38px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Agregar emisora</span>
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {radioStations.map((st, idx) => (
                      <div
                        key={st.id}
                        className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                            {st.name} · {st.dial}
                          </p>
                          {effectiveSuperAdmin ? (
                            <button
                              type="button"
                              onClick={() =>
                                setRadioStations((prev) => prev.filter((_, i) => i !== idx))
                              }
                              className="min-h-[30px] px-2.5 rounded-lg bg-amber-50 dark:bg-amber-950/35 text-[#ffd62e] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                              <span>Quitar</span>
                            </button>
                          ) : (
                            <span className="text-[10px] font-bold text-slate-400">🔒 Solo Gestor Total edita/elimina</span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              URL de página oficial
                            </label>
                            <input
                              type="url"
                              value={st.webUrl}
                              disabled={isMunicipalOnly}
                              onChange={(e) =>
                                setRadioStations((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, webUrl: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs disabled:opacity-60"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                              URL stream audio directo (MP3/AAC)
                            </label>
                            <input
                              type="url"
                              value={st.streamUrl || ''}
                              disabled={isMunicipalOnly}
                              placeholder="https://... (para sonar dentro de la app)"
                              onChange={(e) =>
                                setRadioStations((prev) =>
                                  prev.map((item, i) =>
                                    i === idx ? { ...item, streamUrl: e.target.value } : item
                                  )
                                )
                              }
                              className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs disabled:opacity-60"
                            />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={savingSettings}
                  className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer inline-flex items-center gap-2"
                >
                  <ShieldCheck className="w-4 h-4" />
                  <span>{savingSettings ? 'guardando...' : 'guardar configuración total'}</span>
                </button>
              </form>

              {/* Rotate Gestor Total Access Key — strictly exclusive */}
              {effectiveSuperAdmin && (
              <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-3 shadow-sm">
                <h3 className="font-display font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                  <KeyRound className="w-4 h-4 text-[#16b84e]" />
                  <span>Cambiar subcontraseña / llave de acceso de Gestor Total</span>
                </h3>
                <p className="text-xs text-slate-500">
                  La llave se cifra de forma irreversible antes de guardarse en Supabase. Úsala junto con tu correo exclusivo y contraseña.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="password"
                    value={newAccessKey}
                    onChange={(e) => setNewAccessKey(e.target.value)}
                    placeholder="Nueva llave de acceso"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <input
                    type="password"
                    value={confirmNewAccessKey}
                    onChange={(e) => setConfirmNewAccessKey(e.target.value)}
                    placeholder="Confirmar nueva llave"
                    className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleRotateAccessKey}
                    className="min-h-[40px] px-4 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer"
                  >
                    actualizar llave
                  </button>
                </div>
              </div>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDeleteModal
        open={Boolean(pendingAdminDelete)}
        title={
          pendingAdminDelete?.kind === 'user'
            ? '¿Eliminar perfil definitivamente?'
            : pendingAdminDelete?.kind === 'comment'
              ? '¿Eliminar comentario?'
              : '¿Eliminar publicación?'
        }
        itemLabel={pendingAdminDelete?.label}
        message={
          pendingAdminDelete?.kind === 'user'
            ? 'Se eliminará este perfil, sus publicaciones y dejará de aparecer en la plataforma.'
            : 'Esta acción quitará el registro seleccionado de forma permanente.'
        }
        confirmText="Sí, eliminar"
        loading={adminDeleteBusy}
        onCancel={() => setPendingAdminDelete(null)}
        onConfirm={executePendingAdminDelete}
      />
    </div>
  );
};
