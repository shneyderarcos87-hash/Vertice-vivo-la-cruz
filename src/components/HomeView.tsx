import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Bike,
  Briefcase,
  Building2,
  Calendar,
  CalendarDays,
  Camera,
  Car,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CloudSun,
  Coins,
  Compass,
  Disc3,
  Film,
  Gamepad2,
  Gavel,
  Heart,
  Landmark,
  Mail,
  MapPin,
  Megaphone,
  MessageSquare,
  Navigation,
  Package,
  PackageSearch,
  Pause,
  PawPrint,
  Pill,
  Play,
  QrCode,
  Radio,
  Search,
  ShoppingCart,
  Sprout,
  Square,
  Store,
  Tag,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import { ASSETS, CATEGORY_LABELS } from '../constants/assets';
import { playSoftClick } from '../lib/appSounds';
import { getCelebrationOfToday } from '../lib/supabase';
import { AppScreen, AppVisualSettings, ParsedPost, RadioStationItem } from '../types';
import { FacebookLiveCard } from './FacebookLiveCard';
import { MunicipalThemeOverride } from '../lib/municipalSettings';
import { HelpTip } from './HelpTip';
import { ShareQrModal } from './ShareQrModal';
import { StarRatingDisplay } from './StarRating';
import { StationEmblem } from './StationEmblem';

const MODULE_HELP_TEXT: Partial<Record<AppScreen, string>> = {
  mototaxi: 'Pide carreras, consulta tarifas y revisa conductores verificados.',
  domicilios: 'Envía y recibe paquetes o encargos en todo el municipio.',
  subastas: 'Participa en pujas en vivo y lotes comunitarios.',
  empenos: 'Prendería y respaldo con acuerdo directo.',
  directorio: 'Encuentra negocios, tiendas y servicios locales con ubicación.',
  mall: 'Centro comercial virtual con tiendas independientes.',
  bolsa: 'Seguimiento referencial de bolsa e inquietudes con el gestor.',
  marketplace: 'Compra, vende e intercambia productos con vecinos.',
  mensajes: 'Bandeja privada de mensajes y pedidos.',
  juegos: 'Juegos retro online y vs CPU con ranking comunitario.',
  foro: 'Sala pública para conversar y conectar con la comunidad.',
  empleo: 'Ofertas de trabajo y perfiles de oficios disponibles.',
  inmuebles: 'Venta, permuta o alquiler de casas, lotes y locales.',
  vehiculos: 'Carros, motos y repuestos en compra o venta.',
  campo: 'Productos agrícolas, cosechas e insumos del campo.',
  eventos: 'Agenda comunitaria con comentarios y ubicación.',
  calendario: 'Fechas especiales, festivos y notas del mes.',
  lugares: 'Fotos y sitios turísticos recomendados.',
  mascotas: 'Adopción responsable de perros, gatos y otros animales.',
  perdidos: 'Reporta o reclama objetos extraviados.',
  gps: 'Mapa interactivo en vivo con rutas y georreferencia.',
  farmacias_turno: 'Droguerías abiertas 24h con WhatsApp y llamada.',
  encuestas: 'Crea encuestas y vota en tiempo real con tu comunidad.',
  emisoras: 'Escucha emisoras locales y en vivo.',
  favoritos: 'Tus anuncios, tiendas y perfiles guardados con foto.',
  info: 'Información oficial y canales de contacto de la comunidad.',
};

interface HomeViewProps {
  visualSettings: AppVisualSettings;
  posts: ParsedPost[];
  favorites?: string[];
  postRatings?: Record<string, { avg: number; count: number }>;
  isGuest: boolean;
  isAdmin?: boolean;
  isSuperAdmin?: boolean;
  currentUserId?: string | null;
  currentUserName?: string;
  activeMunicipality?: string;
  municipalOverride?: MunicipalThemeOverride | null;
  unreadMessagesCount?: number;
  forumTodayCount?: number;
  moduleCounts?: Partial<Record<AppScreen, number>>;
  radioStations: RadioStationItem[];
  activeRadio: RadioStationItem | null;
  radioPlaying: boolean;
  radioBuffering: boolean;
  radioError: string | null;
  onPlayRadio: (station: RadioStationItem) => void;
  onStopRadio: () => void;
  onNavigate: (screen: AppScreen, filterCategory?: string) => void;
  onSearch: (query: string) => void;
  onToggleFavorite?: (postId: string) => void;
  onSelectPost: (post: ParsedPost) => void;
  onOpenTokens?: () => void;
  onGoToAuth: () => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  visualSettings,
  posts,
  favorites = [],
  postRatings = {},
  isGuest,
  isAdmin = false,
  isSuperAdmin = false,
  currentUserId = null,
  currentUserName = 'Camarógrafo',
  activeMunicipality = 'La Cruz',
  municipalOverride = null,
  unreadMessagesCount = 0,
  forumTodayCount = 0,
  moduleCounts = {},
  radioStations,
  activeRadio,
  radioPlaying,
  radioBuffering,
  radioError,
  onPlayRadio,
  onStopRadio,
  onNavigate,
  onSearch,
  onToggleFavorite,
  onSelectPost,
  onOpenTokens,
  onGoToAuth,
}) => {
  const {
    homeKicker = 'Hoy en nuestra tierra',
    dailySlogan: baseDailySlogan,
    whatsappOfficial: baseWhatsappOfficial,
    contactEmail: baseContactEmail,
    socialFacebook = 'https://www.facebook.com',
    socialInstagram = 'https://www.instagram.com',
    socialTiktok = 'https://www.tiktok.com',
    socialYoutube,
    socialX,
    socialThreads,
    ctaBuyLabel = 'compro',
    ctaSellLabel = 'vendo',
    locationLabel: baseLocationLabel = 'La Cruz, Nariño · 18°C',
    footerTagline = 'Su tierra, su fuerza, su gente · Más que una app, nuestra comunidad conectada.',
    heroBgUrl: baseHeroBgUrl,
    adminNoticeBanner: baseAdminNoticeBanner,
    disabledModules = [],
    moduleOrder = [],
  } = visualSettings;

  const dailySlogan = municipalOverride?.slogan || baseDailySlogan;
  const heroBgUrl = municipalOverride?.bannerUrl || baseHeroBgUrl;
  const subBannerUrl = municipalOverride?.subBannerUrl || '';
  const locationLabel =
    municipalOverride?.weatherLabel ||
    (activeMunicipality && activeMunicipality !== 'La Cruz'
      ? `${activeMunicipality}`
      : baseLocationLabel);
  const adminNoticeBanner = municipalOverride?.bannerPhrase || baseAdminNoticeBanner;
  const whatsappOfficial = municipalOverride?.contactWhatsapp || baseWhatsappOfficial;
  const contactEmail = municipalOverride?.contactEmail || baseContactEmail;
  const [searchInput, setSearchInput] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [radioOpen, setRadioOpen] = useState(false);
  const [verticeBoxOpen, setVerticeBoxOpen] = useState(false);
  const [bannerIndex, setBannerIndex] = useState(0);
  const [bannerPaused, setBannerPaused] = useState(false);
  const [qrOpen, setQrOpen] = useState(false);
  const [weatherInfo, setWeatherInfo] = useState<{
    nowTemp?: number;
    tomorrowMin?: number;
    tomorrowMax?: number;
    tomorrowLabel?: string;
  } | null>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const celebration = getCelebrationOfToday();

  // Live geoclimatic forecast (Open-Meteo, La Cruz default coordinates)
  useEffect(() => {
    let alive = true;
    const wmoLabel = (code: number): string => {
      if (code === 0) return 'Soleado';
      if (code <= 2) return 'Parcialmente nublado';
      if (code === 3) return 'Nublado';
      if (code <= 48) return 'Neblina';
      if (code <= 67) return 'Día lluvioso';
      if (code <= 82) return 'Lluvias y chubascos';
      return 'Tormenta / vientos fuertes';
    };
    const fetchWeather = async () => {
      try {
        const res = await fetch(
          'https://api.open-meteo.com/v1/forecast?latitude=1.602&longitude=-76.971&current=temperature_2m,wind_speed_10m&daily=weather_code,temperature_2m_max,temperature_2m_min,wind_speed_10m_max&timezone=America/Bogota&forecast_days=2'
        );
        if (!res.ok) return;
        const data = (await res.json()) as {
          current?: { temperature_2m?: number };
          daily?: {
            weather_code?: number[];
            temperature_2m_max?: number[];
            temperature_2m_min?: number[];
            wind_speed_10m_max?: number[];
          };
        };
        if (!alive) return;
        const code = data.daily?.weather_code?.[1] ?? data.daily?.weather_code?.[0] ?? 2;
        const maxWind = data.daily?.wind_speed_10m_max?.[1] ?? 0;
        setWeatherInfo({
          nowTemp:
            typeof data.current?.temperature_2m === 'number'
              ? Math.round(data.current.temperature_2m)
              : undefined,
          tomorrowMin:
            typeof data.daily?.temperature_2m_min?.[1] === 'number'
              ? Math.round(data.daily.temperature_2m_min[1])
              : undefined,
          tomorrowMax:
            typeof data.daily?.temperature_2m_max?.[1] === 'number'
              ? Math.round(data.daily.temperature_2m_max[1])
              : undefined,
          tomorrowLabel:
            maxWind >= 28 ? 'Fuertes vientos' : wmoLabel(code),
        });
      } catch {
        // silent fallback to locationLabel
      }
    };
    void fetchWeather();
    return () => {
      alive = false;
    };
  }, [locationLabel]);

  const handleOpenSearch = () => {
    setSearchOpen(true);
    setTimeout(() => searchInputRef.current?.focus(), 40);
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchInput.trim()) return;
    onSearch(searchInput.trim());
  };

  const baseQuickModules: Array<{
    screen: AppScreen;
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    accentClass: string;
  }> = [
    {
      screen: 'mototaxi',
      title: 'mototaxi',
      subtitle: 'Carreras y mandados',
      icon: <Bike className="w-9 h-9 text-[#16b84e]" />,
      accentClass: 'bg-emerald-50 dark:bg-emerald-950/40',
    },
    {
      screen: 'domicilios',
      title: 'domicilios',
      subtitle: 'Tu pedido, a tiempo',
      icon: <Package className="w-9 h-9 text-[#ef3340]" />,
      accentClass: 'bg-red-50 dark:bg-red-950/35',
    },
    {
      screen: 'subastas',
      title: 'subastas',
      subtitle: 'Pujas y lotes en vivo',
      icon: <Gavel className="w-9 h-9 text-amber-600 dark:text-[#ffd62e]" />,
      accentClass: 'bg-amber-50 dark:bg-amber-950/35',
    },
    {
      screen: 'empenos',
      title: 'empeños',
      subtitle: 'Prendería y respaldo',
      icon: <Landmark className="w-9 h-9 text-slate-700 dark:text-slate-200" />,
      accentClass: 'bg-slate-100 dark:bg-slate-800/70',
    },
  ];

  const baseGridModules: Array<{
    screen: AppScreen;
    category?: string;
    label: string;
    icon: React.ReactNode;
    accentClass: string;
    badge?: number;
    highlight?: boolean;
  }> = [
    { screen: 'directorio', label: 'directorio', icon: <Store className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20' },
    {
      screen: 'mall',
      label: 'centro comercial',
      accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
      icon: (
        <svg
          viewBox="0 0 40 36"
          className="w-8 h-7"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4 11L9 4h22l5 7"
            fill="#16b84e"
            fillOpacity="0.16"
            stroke="#16b84e"
            strokeWidth="2"
            strokeLinejoin="round"
          />
          <rect
            x="6"
            y="11"
            width="28"
            height="22"
            rx="3"
            fill="#0d3b20"
            fillOpacity="0.08"
            stroke="#16b84e"
            strokeWidth="2"
          />
          <path d="M6 11h28" stroke="#ffd62e" strokeWidth="2.2" />
          <path
            d="M14 33V19a6 6 0 0 1 12 0v14"
            fill="#16b84e"
            fillOpacity="0.18"
            stroke="#16b84e"
            strokeWidth="2"
          />
          <line x1="20" y1="13" x2="20" y2="33" stroke="#16b84e" strokeWidth="1.5" />
          <circle cx="17.8" cy="25" r="1.1" fill="#ffd62e" />
          <circle cx="22.2" cy="25" r="1.1" fill="#ffd62e" />
          <rect x="9" y="16" width="3" height="6" rx="0.8" fill="#16b84e" fillOpacity="0.35" />
          <rect x="28" y="16" width="3" height="6" rx="0.8" fill="#16b84e" fillOpacity="0.35" />
          <path d="M2 33h36" stroke="#16b84e" strokeWidth="2" strokeLinecap="round" />
        </svg>
      ),
    },
    { screen: 'bolsa', label: 'bolsa · prox.', icon: <TrendingUp className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    { screen: 'marketplace', label: 'anuncios', icon: <Megaphone className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    {
      screen: 'mensajes',
      label: 'bandeja',
      icon: <Mail className="w-6 h-6 text-[#16b84e]" />,
      accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
      badge: unreadMessagesCount,
    },
    { screen: 'juegos', label: 'juegos online', icon: <Gamepad2 className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-violet-500/15 dark:bg-violet-500/20' },
    {
      screen: 'foro',
      label: 'foro & chat',
      icon: <MessageSquare className="w-6 h-6 text-sky-600 dark:text-sky-400" />,
      accentClass: 'bg-sky-500/15 dark:bg-sky-500/20',
      badge: forumTodayCount,
    },
    { screen: 'empleo', category: 'empleo', label: 'empleo', icon: <Briefcase className="w-6 h-6 text-indigo-600 dark:text-indigo-400" />, accentClass: 'bg-indigo-500/15 dark:bg-indigo-500/20' },
    { screen: 'inmuebles', category: 'inmuebles', label: 'inmuebles', icon: <Building2 className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    { screen: 'vehiculos', category: 'vehiculos', label: 'vehículos', icon: <Car className="w-6 h-6 text-slate-700 dark:text-slate-300" />, accentClass: 'bg-slate-500/15 dark:bg-slate-400/20' },
    { screen: 'campo', category: 'campo', label: 'campo', icon: <Sprout className="w-6 h-6 text-emerald-600 dark:text-emerald-400" />, accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20' },
    { screen: 'eventos', category: 'eventos', label: 'eventos', icon: <Calendar className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    { screen: 'calendario', label: 'calendario', icon: <CalendarDays className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20' },
    { screen: 'lugares', category: 'lugares', label: 'lugares y fotos', icon: <Camera className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-teal-500/15 dark:bg-teal-500/20' },
    { screen: 'mascotas', category: 'mascotas', label: 'adopta mascotas', icon: <PawPrint className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-orange-500/15 dark:bg-orange-500/20' },
    { screen: 'perdidos', category: 'perdidos', label: 'objetos perdidos', icon: <PackageSearch className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    {
      screen: 'gps',
      label: 'GPS',
      highlight: true,
      accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
      icon: <MapPin className="w-7 h-7 text-[#16b84e]" />,
    },
    {
      screen: 'farmacias_turno',
      label: 'farmacias de turno',
      accentClass: 'bg-amber-500/15 dark:bg-amber-500/20',
      icon: <Pill className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />,
    },
    {
      screen: 'encuestas',
      label: 'encuestas',
      accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20',
      icon: <BarChart3 className="w-6 h-6 text-[#16b84e]" />,
    },
    { screen: 'emisoras', label: 'emisoras', icon: <Radio className="w-6 h-6 text-[#16b84e]" />, accentClass: 'bg-emerald-500/15 dark:bg-emerald-500/20' },
    { screen: 'favoritos', label: 'favoritos', icon: <Heart className="w-6 h-6 text-amber-600 dark:text-[#ffd62e]" />, accentClass: 'bg-amber-500/15 dark:bg-amber-500/20' },
    { screen: 'info', label: 'info local', icon: <Compass className="w-6 h-6 text-teal-600 dark:text-teal-400" />, accentClass: 'bg-teal-500/15 dark:bg-teal-500/20' },
  ];

  const sortByOrder = <T extends { screen: AppScreen }>(items: T[]) => {
    const visible = items.filter((item) => !disabledModules.includes(item.screen));
    if (!moduleOrder || moduleOrder.length === 0) return visible;
    return [...visible].sort((a, b) => {
      const ia = moduleOrder.indexOf(a.screen);
      const ib = moduleOrder.indexOf(b.screen);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
  };

  const quickModules = sortByOrder(baseQuickModules);
  const gridModules = sortByOrder(baseGridModules);

  const auctionShowcase = useMemo(
    () => posts.filter((p) => p.category === 'subastas').slice(0, 4),
    [posts]
  );

  const featuredCineHoy = useMemo(() => {
    const list = posts
      .filter((p) => p.category === 'cinehoy' && p.status !== 'removed')
      .map((p, i) => {
        const rawRank = Number(p.meta.specs?.['Posición'] || '');
        return { post: p, rank: Number.isFinite(rawRank) && rawRank > 0 ? rawRank : i + 1 };
      })
      .sort((a, b) => a.rank - b.rank || new Date(b.post.created_at).getTime() - new Date(a.post.created_at).getTime());
    return list[0]?.post || null;
  }, [posts]);

  const bannerSlides = useMemo(() => {
    const baseSlides: Array<{
      id: string;
      kicker: string;
      title: string;
      subtitle: string;
      dateText: string;
      actionLabel: string;
      bgClass: string;
      post?: ParsedPost;
      targetScreen: AppScreen;
    }> = [
      {
        id: 'fecha-hoy',
        kicker: 'Fecha y celebración de hoy',
        title: celebration,
        subtitle: 'La Cruz, Nariño · Clima fresco 18°C · Comercio y servicios activos en todo el municipio.',
        dateText: new Date().toLocaleDateString('es-CO', {
          weekday: 'long',
          day: 'numeric',
          month: 'long',
        }),
        actionLabel: 'Ver eventos locales',
        bgClass: 'from-[#0d3b20] via-[#135c31] to-[#16b84e]',
        targetScreen: 'eventos',
      },
      {
        id: 'info-cruz',
        kicker: 'Información y guía local',
        title: 'Turismo, termales de Tajumbina y líneas de atención',
        subtitle: 'Consulta números de emergencia, rutas locales, mercado campesino y soporte directo.',
        dateText: 'Disponible 24 horas',
        actionLabel: 'Abrir Info Local',
        bgClass: 'from-[#111820] via-[#1a2c38] to-[#0e4926]',
        targetScreen: 'info',
      },
    ];

    const dynamicEventSlides = posts
      .filter((p) => p.category === 'eventos' || p.category === 'anuncios')
      .slice(0, 4)
      .map((p) => ({
        id: `evt-${p.id}`,
        kicker: CATEGORY_LABELS[p.category] || 'Evento destacado',
        title: p.title,
        subtitle: p.cleanDescription || `Publicado en ${p.zone}`,
        dateText: `${p.zone} · ${new Date(p.created_at).toLocaleDateString('es-CO')}`,
        actionLabel: 'Ver detalle',
        bgClass: 'from-[#0c351d] via-[#154d2b] to-[#1b6d3c]',
        post: p,
        targetScreen: 'eventos' as AppScreen,
      }));

    return [...dynamicEventSlides, ...baseSlides];
  }, [posts, celebration]);

  useEffect(() => {
    if (bannerPaused || bannerSlides.length <= 1) return;
    const timer = setInterval(() => {
      setBannerIndex((prev) => (prev + 1) % bannerSlides.length);
    }, 5000);
    return () => clearInterval(timer);
  }, [bannerPaused, bannerSlides.length]);

  const activeSlide = bannerSlides[bannerIndex % bannerSlides.length] || bannerSlides[0];

  return (
    <div
      className="space-y-6 rounded-3xl"
      style={
        municipalOverride?.generalBgColor || municipalOverride?.generalBgImageUrl
          ? {
              backgroundColor: municipalOverride.generalBgColor || undefined,
              backgroundImage: municipalOverride.generalBgImageUrl
                ? `url("${municipalOverride.generalBgImageUrl}")`
                : undefined,
              backgroundSize: municipalOverride.generalBgImageUrl ? 'cover' : undefined,
              backgroundPosition: municipalOverride.generalBgImageUrl ? 'center' : undefined,
              padding: '0.5rem',
            }
          : undefined
      }
    >
      {/* Top Portada con la Iglesia de La Cruz — edge-to-edge full photo, zero sidebars */}
      <section className="relative rounded-3xl overflow-hidden shadow-xl border border-white/40 dark:border-slate-700/60 text-white">
        <div className="relative w-full overflow-hidden">
          {heroBgUrl && (/^data:video\//i.test(heroBgUrl) || /\.(mp4|webm|mov|m4v)(\?|$)/i.test(heroBgUrl)) ? (
            <video
              src={heroBgUrl}
              autoPlay
              muted
              loop
              playsInline
              className="block w-full h-auto max-h-[75vh] object-cover object-center"
            />
          ) : (
            <img
              src={heroBgUrl || ASSETS.IGLESIA_HERO}
              alt="Iglesia de La Cruz, Nariño — Vértice Vivo"
              referrerPolicy="no-referrer"
              className="block w-full h-auto object-center"
            />
          )}

          {/* Subtle top & bottom gradient scrims strictly for text legibility */}
          <div
            className="absolute inset-x-0 top-0 h-16 sm:h-20 bg-gradient-to-b from-black/45 via-black/15 to-transparent pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="hidden sm:block absolute inset-x-0 bottom-0 h-44 bg-gradient-to-t from-black/75 via-black/30 to-transparent pointer-events-none"
            aria-hidden="true"
          />

          {/* Top Location & Weather Strip (with tomorrow forecast) */}
          <div className="absolute top-0 inset-x-0 z-10 flex items-center justify-between gap-2 px-3 sm:px-6 pt-3 sm:pt-4 text-[11px] sm:text-sm font-semibold text-white/95">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 drop-shadow min-w-0">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[#ffd62e] shrink-0" />
                <span>
                  {weatherInfo?.nowTemp !== undefined
                    ? `${locationLabel.replace(/\d+°C/i, '').replace(/·\s*$/, '').trim()} · ${weatherInfo.nowTemp}°C`
                    : locationLabel}
                </span>
              </span>
              {weatherInfo?.tomorrowLabel && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-black/35 backdrop-blur-xs text-[10px] sm:text-[11px] text-[#ffd62e] font-bold">
                  <CloudSun className="w-3 h-3 shrink-0" />
                  <span>
                    Mañana: {weatherInfo.tomorrowLabel}
                    {weatherInfo.tomorrowMin !== undefined && weatherInfo.tomorrowMax !== undefined
                      ? ` (${weatherInfo.tomorrowMin}°/${weatherInfo.tomorrowMax}°)`
                      : ''}
                  </span>
                </span>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <span className="hidden md:inline text-right text-emerald-100 drop-shadow truncate max-w-[200px]">
                {celebration}
              </span>
              <button
                type="button"
                onClick={() => setQrOpen(true)}
                aria-label="Compartir Vértice Vivo con QR"
                title="Compartir con código QR"
                className="w-8 h-8 rounded-full bg-black/40 hover:bg-[#16b84e] border border-white/35 text-white flex items-center justify-center backdrop-blur-md transition-colors cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {/* Bottom Focal Anchor: Slogan + Search + Compro/Vendo (no blue strip, no Publicar button) */}
        <div className="sm:absolute sm:bottom-0 sm:inset-x-0 z-10 px-4 py-4 sm:px-6 sm:pb-5 sm:pt-12 space-y-3 bg-gradient-to-b from-[#0b3a1f] to-[#0e4b27] sm:bg-none">
          <div className="max-w-2xl">
            <p className="text-[11px] sm:text-xs uppercase tracking-wider font-bold text-[#ffd62e] drop-shadow">
              {homeKicker}
            </p>
            <h1 className="font-display text-xl sm:text-3xl font-extrabold tracking-tight text-white text-balance drop-shadow">
              {dailySlogan}
            </h1>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
            <div className="flex items-center gap-2 shrink-0">
              {!searchOpen ? (
                <button
                  type="button"
                  onClick={() => {
                    playSoftClick();
                    handleOpenSearch();
                  }}
                  aria-label="Abrir buscador"
                  className="w-10 h-10 rounded-full bg-white/20 hover:bg-white/30 backdrop-blur-md border border-white/35 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <Search className="w-4 h-4" />
                </button>
              ) : (
                <form
                  onSubmit={handleSearchSubmit}
                  className="relative flex items-center w-full sm:w-64 transition-all"
                >
                  <Search className="w-3.5 h-3.5 text-white/80 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    ref={searchInputRef}
                    type="search"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar..."
                    className="w-full h-10 pl-8 pr-16 rounded-full bg-white/20 hover:bg-white/25 focus:bg-white/30 backdrop-blur-md text-white placeholder:text-white/80 text-xs border border-white/35 transition-colors"
                  />
                  <button
                    type="submit"
                    aria-label="Buscar"
                    className="absolute right-8 top-1/2 -translate-y-1/2 h-6 px-2 rounded-full bg-[#16b84e]/90 hover:bg-[#16b84e] text-white text-[11px] font-semibold transition-colors cursor-pointer"
                  >
                    ir
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      playSoftClick();
                      setSearchOpen(false);
                      setSearchInput('');
                    }}
                    aria-label="Cerrar buscador"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full text-white/80 hover:text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>

            <div className="flex-1 grid grid-cols-2 gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => onNavigate('marketplace', 'compra')}
                className="min-h-[46px] sm:min-h-[48px] px-3 sm:px-4 py-2.5 rounded-2xl bg-[#16b84e]/95 hover:bg-[#13a043] backdrop-blur-md text-white font-display font-bold text-sm sm:text-base shadow-lg border border-white/20 flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>{ctaBuyLabel}</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate(isGuest ? 'marketplace' : 'publish', 'venta')}
                className="min-h-[46px] sm:min-h-[48px] px-3 sm:px-4 py-2.5 rounded-2xl bg-white/95 hover:bg-white backdrop-blur-md text-[#117a36] font-display font-bold text-sm sm:text-base shadow-lg border border-white/40 flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Tag className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
                <span>{ctaSellLabel}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {adminNoticeBanner?.trim() && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/70 px-4 py-3 text-sm font-medium text-emerald-950 dark:text-emerald-100">
          {adminNoticeBanner}
        </div>
      )}

      {isGuest && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/70 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-amber-950 dark:text-amber-100">
            Estás explorando en modo invitado. Inicia sesión o crea tu cuenta para publicar, ofertar o comentar.
          </p>
          <button
            type="button"
            onClick={onGoToAuth}
            className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] text-white text-xs font-bold hover:bg-[#13a043] transition-colors cursor-pointer whitespace-nowrap"
          >
            iniciar sesión
          </button>
        </div>
      )}

      {/* Quick Services — centered circular buttons with larger icons */}
      {quickModules.length > 0 && (
        <section aria-label="Servicios rápidos" className="space-y-2">
          <div className="flex items-center justify-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400">
            <span>Servicios rápidos</span>
            <HelpTip
              side="bottom"
              title="Servicios rápidos"
              text="Accesos directos a mototaxi, domicilios, subastas y empeños. Pasa el cursor por cada botón o pulsa para abrirlo."
            />
          </div>
          <div className="max-w-lg mx-auto grid grid-cols-4 gap-2 sm:gap-5 justify-items-center">
            {quickModules.map((item) => (
              <button
                key={item.screen}
                type="button"
                onClick={() => onNavigate(item.screen)}
                title={item.subtitle}
                className="group relative flex flex-col items-center justify-center gap-1.5 p-1.5 text-center cursor-pointer transition-transform active:scale-95"
              >
                <div
                  className={`relative w-16 h-16 sm:w-[74px] sm:h-[74px] rounded-full ${item.accentClass} border border-slate-200 dark:border-slate-700/80 group-hover:border-[#16b84e] shadow-sm flex items-center justify-center transition-colors`}
                >
                  {item.icon}
                </div>
                <h2 className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white group-hover:text-[#16b84e] transition-colors whitespace-nowrap">
                  {item.title}
                </h2>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Standalone Emisoras Launcher with Instant Play/Pause + Dropdown for 3 Stations */}
      <section aria-label="Emisoras de La Cruz en vivo">
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden">
          <div className="w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors">
            <button
              type="button"
              onClick={() => setRadioOpen((prev) => !prev)}
              aria-expanded={radioOpen}
              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              {/* Custom Radio Emblem Logo */}
              <div className="relative w-12 h-12 rounded-2xl bg-gradient-to-br from-[#0d3b20] via-[#136936] to-[#16b84e] text-white flex items-center justify-center shadow-sm shrink-0">
                <svg viewBox="0 0 32 32" className="w-7 h-7" fill="none" aria-hidden="true">
                  <path
                    d="M7.5 18.5a9.5 9.5 0 0 1 0-9m17 9a9.5 9.5 0 0 0 0-9"
                    stroke="#ffd62e"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <path
                    d="M11 16a5 5 0 0 1 0-4m10 4a5 5 0 0 0 0-4"
                    stroke="#ffffff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                  <circle cx="16" cy="14" r="2.4" fill="#ffd62e" />
                  <path
                    d="M16 16.5V25m-4 0h8"
                    stroke="#ffffff"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                  />
                </svg>
                {radioPlaying && (
                  <span
                    aria-hidden="true"
                    className="absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-[#ffd62e] border-2 border-white dark:border-[#161f27] animate-pulse"
                  />
                )}
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    Emisoras de La Cruz
                  </span>
                  <span className="text-[11px] font-bold text-[#16b84e] tabular-nums shrink-0">
                    {radioPlaying ? 'EN VIVO' : `${radioStations.length} ${radioStations.length === 1 ? 'señal' : 'señales'}`}
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {radioBuffering
                    ? 'Conectando señal de audio...'
                    : radioPlaying && activeRadio
                      ? `Sonando ahora: ${activeRadio.name} (${activeRadio.dial})`
                      : 'Dale Play directo o despliega para elegir emisora'}
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              {radioPlaying && (
                <Volume2 className="w-4 h-4 text-[#16b84e] animate-pulse hidden sm:block" />
              )}
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  const targetStation = activeRadio || radioStations[0];
                  if (targetStation) onPlayRadio(targetStation);
                }}
                aria-label={radioPlaying ? 'Pausar emisora' : 'Reproducir emisora'}
                className={`min-h-[40px] px-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
                  radioPlaying
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                    : 'bg-[#16b84e] hover:bg-[#13a043] text-white'
                }`}
              >
                {radioBuffering ? (
                  <>
                    <Radio className="w-3.5 h-3.5 animate-spin" />
                    <span>...</span>
                  </>
                ) : radioPlaying ? (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>pause</span>
                  </>
                ) : (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>play</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={() => setRadioOpen((prev) => !prev)}
                aria-expanded={radioOpen}
                aria-label="Desplegar emisoras"
                className={`w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/60 flex items-center justify-center text-[#16b84e] transition-transform duration-200 cursor-pointer ${
                  radioOpen ? 'rotate-180' : ''
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {radioOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-2 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-[#111920]/60 space-y-2.5">
              {radioError && (
                <p className="text-xs text-amber-700 dark:text-amber-300 px-1">{radioError}</p>
              )}

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {radioStations.slice(0, 3).map((station) => {
                  const isCurrent = activeRadio?.id === station.id;
                  const isStationPlaying = isCurrent && radioPlaying;
                  const isStationBuffering = isCurrent && radioBuffering;

                  return (
                    <div
                      key={station.id}
                      className={`rounded-2xl p-3 bg-white dark:bg-[#161f27] border flex items-center justify-between gap-3 transition-colors ${
                        isCurrent
                          ? 'border-[#16b84e] ring-2 ring-[#16b84e]/15'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <StationEmblem station={station} size="sm" isPlaying={isStationPlaying} />
                        <div className="min-w-0">
                          <p className="text-[11px] font-extrabold text-[#16b84e] tabular-nums">
                            {station.dial}
                          </p>
                          <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                            {station.name}
                          </h3>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
                            {station.tagline}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onPlayRadio(station)}
                        aria-label={
                          isStationPlaying ? `Pausar ${station.name}` : `Reproducir ${station.name}`
                        }
                        className={`min-h-[42px] px-3.5 rounded-xl font-bold text-xs inline-flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                          isStationPlaying
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-[#16b84e] hover:bg-[#13a043] text-white'
                        }`}
                      >
                        {isStationPlaying ? (
                          <>
                            <Pause className="w-3.5 h-3.5 fill-current" />
                            <span>Pausar</span>
                          </>
                        ) : isStationBuffering ? (
                          <>
                            <Radio className="w-3.5 h-3.5 animate-spin" />
                            <span>...</span>
                          </>
                        ) : (
                          <>
                            <Play className="w-3.5 h-3.5 fill-current" />
                            <span>Play</span>
                          </>
                        )}
                      </button>
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                {activeRadio ? (
                  <button
                    type="button"
                    onClick={onStopRadio}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" />
                    <span>Detener radio</span>
                  </button>
                ) : (
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Suenan directo aquí en la plataforma
                  </span>
                )}

                <button
                  type="button"
                  onClick={() => onNavigate('emisoras')}
                  className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer"
                >
                  {isGuest ? 'Abrir reproductor de emisoras →' : 'Abrir cabina y agregar emisora →'}
                </button>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Automatic CineHoy Promo Banner when Gestor Total publishes a movie */}
      {featuredCineHoy && (
        <section aria-label="Estreno destacado de CineHoy">
          <button
            type="button"
            onClick={() => onNavigate('vertice_box', 'cinehoy')}
            className="w-full text-left rounded-3xl bg-gradient-to-r from-[#1f0a12] via-[#450d1b] to-[#1a0a0d] border-2 border-[#ef3340] p-4 sm:p-5 text-white shadow-xl flex flex-wrap sm:flex-nowrap items-center justify-between gap-4 hover:brightness-110 transition-all cursor-pointer"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              {featuredCineHoy.meta.images?.[0] ? (
                <img
                  src={featuredCineHoy.meta.images[0]}
                  alt={featuredCineHoy.title}
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 sm:w-20 sm:h-20 rounded-2xl object-cover border-2 border-[#ef3340]/80 shrink-0"
                />
              ) : (
                <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[#ef3340]/15 border border-[#ef3340] text-[#ff5a66] flex items-center justify-center shrink-0">
                  <Film className="w-7 h-7" />
                </div>
              )}
              <div className="min-w-0 space-y-0.5">
                <span className="inline-block text-[10px] font-black uppercase tracking-wider text-[#ff5a66]">
                  Aviso importante · CineHoy ({featuredCineHoy.meta.specs?.['Tipo'] || 'Película'})
                </span>
                <h2 className="font-display font-extrabold text-base sm:text-lg truncate">
                  {featuredCineHoy.title}
                </h2>
                <p className="text-xs text-red-100/90 truncate">
                  {[featuredCineHoy.meta.specs?.['Día'], featuredCineHoy.meta.specs?.['Horario']]
                    .filter(Boolean)
                    .join(' · ') || 'Ya disponible en el Top 10 de Vértice Box'}
                </p>
              </div>
            </div>
            <span className="min-h-[40px] px-4 rounded-xl bg-[#ef3340] text-white font-black text-xs inline-flex items-center gap-1.5 shrink-0">
              <Play className="w-3.5 h-3.5 fill-current" />
              <span>Ver en CineHoy</span>
            </span>
          </button>
        </section>
      )}

      {/* Transmisiones y Eventos en Vivo (Facebook Live / YouTube Live) filtrados por municipio */}
      {subBannerUrl && (
        <div className="rounded-3xl overflow-hidden border border-white/25 shadow-md">
          <img
            src={subBannerUrl}
            alt={`Banner secundario · ${activeMunicipality}`}
            referrerPolicy="no-referrer"
            className="w-full max-h-44 object-cover"
          />
        </div>
      )}
      <FacebookLiveCard
        visualSettings={visualSettings}
        isAdmin={isAdmin}
        isSuperAdmin={isSuperAdmin}
        currentUserId={currentUserId}
        currentUserName={currentUserName}
        activeMunicipality={activeMunicipality}
        mode="home"
        onGoToEvents={() => onNavigate('eventos', 'eventos')}
      />

      {/* Banco de tokens (fichas) — Próximamente */}
      {onOpenTokens && (
        <section aria-label="Banco de tokens (fichas)">
          <button
            type="button"
            onClick={onOpenTokens}
            className="w-full rounded-3xl bg-gradient-to-r from-[#0f172a] via-[#133520] to-[#3a2c04] hover:brightness-110 border-2 border-[#ffd62e]/75 px-4 sm:px-5 py-3.5 text-left text-white flex flex-wrap items-center justify-between gap-3 shadow-lg transition-all cursor-pointer active:scale-[0.99]"
          >
            <div className="flex items-center gap-3.5 min-w-0">
              <div className="w-12 h-12 rounded-2xl bg-[#ffd62e]/20 border border-[#ffd62e]/70 text-[#ffd62e] flex items-center justify-center shrink-0">
                <Coins className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-display font-extrabold text-sm sm:text-base truncate">
                    Banco de tokens (fichas)
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#ffd62e] text-slate-950 text-[10px] font-black uppercase tracking-wide shrink-0">
                    Próximamente
                  </span>
                </div>
                <p className="text-xs text-amber-100/90 truncate">
                  Compraventa de tokens para juegos, apuestas, cambios, compras, ventas y domicilios · Nequi, bancos y carteras virtuales
                </p>
              </div>
            </div>
            <span className="min-h-[36px] px-3.5 rounded-xl bg-[#ffd62e] text-slate-950 text-xs font-black inline-flex items-center shrink-0">
              Ver detalles
            </span>
          </button>
        </section>
      )}

      {/* Vértice Box (Active module launcher) */}
      <section aria-label="Vértice Box">
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 shadow-sm">
          <div className={`w-full px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3 hover:bg-slate-50/70 dark:hover:bg-slate-800/40 transition-colors ${verticeBoxOpen ? 'rounded-t-3xl' : 'rounded-3xl'}`}>
            <button
              type="button"
              onClick={() => setVerticeBoxOpen((prev) => !prev)}
              aria-expanded={verticeBoxOpen}
              className="flex items-center gap-3.5 min-w-0 flex-1 text-left cursor-pointer"
            >
              <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#2a0e13] via-[#3f141c] to-[#1a0a0d] text-[#ff5a66] flex items-center justify-center shadow-sm shrink-0">
                <Film className="w-6 h-6" />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display font-extrabold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                    Vértice Box
                  </span>
                  <span className="text-[11px] font-bold text-[#16b84e] uppercase shrink-0">
                    activo
                  </span>
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  CineHoy · Top 10 y TocadiscosHoy · Top 100
                </p>
              </div>
            </button>

            <div className="flex items-center gap-2 shrink-0">
              <HelpTip
                title="Vértice Box"
                text="Despliega para entrar a CineHoy (Top 10 películas y tráilers con horarios) o TocadiscosHoy (Top 100 discos en tabla)."
              />
              <button
                type="button"
                onClick={() => setVerticeBoxOpen((prev) => !prev)}
                aria-expanded={verticeBoxOpen}
                aria-label="Desplegar Vértice Box"
                className={`w-9 h-9 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-[#16b84e]/40 flex items-center justify-center text-[#16b84e] transition-transform duration-200 cursor-pointer ${
                  verticeBoxOpen ? 'rotate-180' : ''
                }`}
              >
                <ChevronDown className="w-4 h-4" />
              </button>
            </div>
          </div>

          {verticeBoxOpen && (
            <div className="px-4 sm:px-5 pb-4 pt-3 border-t border-slate-100 dark:border-slate-800 bg-slate-50/60 dark:bg-[#111920]/60 rounded-b-3xl grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => onNavigate('vertice_box', 'cinehoy')}
                className="rounded-2xl p-4 bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#ef3340] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-red-50 dark:bg-red-950/40 text-[#ef3340] dark:text-[#ff5a66] flex items-center justify-center shrink-0">
                    <Film className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                      Cine Vértice · CineHoy
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Películas, cortos y ranking diario
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#16b84e] shrink-0">
                  Entrar →
                </span>
              </button>

              <button
                type="button"
                onClick={() => onNavigate('vertice_box', 'tocadisco')}
                className="rounded-2xl p-4 bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e] text-left flex items-center justify-between gap-3 transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e] flex items-center justify-center shrink-0">
                    <Disc3 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                      Vértice Tocadisco · TocadiscosHoy
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400">
                      Música en vivo y ranking diario
                    </p>
                  </div>
                </div>
                <span className="text-xs font-extrabold text-[#16b84e] shrink-0">
                  Entrar →
                </span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Main Modules Directory */}
      <section aria-label="Módulos de la comunidad">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
              Explora La Cruz
            </h2>
            <HelpTip
              title="Explora La Cruz"
              text="Pasa el cursor sobre cualquier módulo para ver para qué sirve, o tócalo para entrar directamente."
            />
          </div>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            Todos los módulos comunitarios
          </span>
        </div>

        <div className="grid grid-cols-3 sm:grid-cols-4 lg:grid-cols-6 gap-2.5 sm:gap-3.5">
          {gridModules.map((mod) => {
            // Bare translucent counter badges strictly on: anuncios (marketplace), bandeja (mensajes), and foro & chat (foro - daily)
            const showBadge =
              mod.screen === 'marketplace' ||
              mod.screen === 'mensajes' ||
              mod.screen === 'foro';
            const displayCount = showBadge
              ? mod.screen === 'marketplace'
                ? moduleCounts.marketplace ?? 0
                : typeof mod.badge === 'number'
                  ? mod.badge
                  : 0
              : 0;
            const badgeTitle =
              mod.screen === 'mensajes'
                ? `${displayCount} sin leer`
                : mod.screen === 'foro'
                  ? `${displayCount} chats hoy`
                  : `${displayCount} registros`;
            const badgeColorClass =
              mod.screen === 'mensajes'
                ? 'text-[#16b84e]/85 dark:text-[#4ade80]/85'
                : mod.screen === 'foro'
                  ? 'text-sky-600/80 dark:text-sky-400/85'
                  : 'text-amber-600/80 dark:text-[#ffd62e]/85';

            return (
              <button
                key={mod.label}
                type="button"
                onClick={() => onNavigate(mod.screen, mod.category)}
                title={`${MODULE_HELP_TEXT[mod.screen] || mod.label}${showBadge && displayCount > 0 ? ` · ${badgeTitle}` : ''}`}
                className={`group relative min-h-[104px] p-3 rounded-3xl flex flex-col items-center justify-center gap-2 text-center transition-all cursor-pointer backdrop-blur-md active:scale-95 ${
                  mod.highlight
                    ? 'bg-white/45 dark:bg-[#161f27]/45 hover:bg-white/75 dark:hover:bg-[#161f27]/70 border-2 border-[#16b84e] shadow-sm hover:shadow-emerald-500/20 hover:shadow-md'
                    : 'bg-white/45 dark:bg-[#161f27]/40 hover:bg-white/75 dark:hover:bg-[#161f27]/70 border border-white/65 dark:border-slate-700/55 hover:border-[#16b84e]/60 shadow-sm hover:shadow-md'
                }`}
              >
                <span
                  className={`relative w-12 h-12 rounded-full ${mod.accentClass} border border-white/50 dark:border-slate-600/40 group-hover:scale-105 group-hover:border-[#16b84e]/60 flex items-center justify-center transition-all shadow-inner`}
                >
                  {mod.icon}
                </span>
                <span
                  className={`relative text-[11px] sm:text-xs leading-tight text-center ${
                    mod.highlight
                      ? 'font-display font-extrabold tracking-wider text-slate-900 dark:text-white'
                      : 'font-semibold text-slate-800 dark:text-slate-100 group-hover:text-[#16b84e]'
                  }`}
                >
                  {mod.label}
                </span>
                {mod.highlight && (
                  <span className="relative text-[9px] font-bold uppercase tracking-wide text-[#16b84e] leading-none">
                    en vivo
                  </span>
                )}
                {showBadge && displayCount > 0 ? (
                  <span
                    title={badgeTitle}
                    className={`absolute top-2 right-2.5 text-lg sm:text-xl font-black tracking-wide tabular-nums leading-none pointer-events-none select-none ${badgeColorClass}`}
                  >
                    {displayCount}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </section>

      {/* Moving Banner of Events, Dates & Info + Recent Published Announcements */}
      <section aria-label="Eventos, fechas e información">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Eventos, fechas e información
          </h2>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('calendario')}
              className="text-sm font-semibold text-slate-700 dark:text-slate-200 hover:text-[#16b84e] inline-flex items-center gap-1 cursor-pointer"
            >
              <CalendarDays className="w-4 h-4 text-[#16b84e]" />
              <span>ver calendario</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigate('eventos')}
              className="text-sm font-semibold text-[#16b84e] hover:underline cursor-pointer"
            >
              Ver agenda ({posts.length})
            </button>
          </div>
        </div>

        {/* Enlarged Moving Banner */}
        <div
          onMouseEnter={() => setBannerPaused(true)}
          onMouseLeave={() => setBannerPaused(false)}
          className={`relative rounded-3xl overflow-hidden bg-gradient-to-br ${activeSlide.bgClass} text-white min-h-[220px] sm:min-h-[250px] p-6 sm:p-8 flex flex-col justify-between shadow-md border border-white/10 transition-all duration-300`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs font-bold uppercase tracking-wider text-[#ffd62e]">
              {activeSlide.kicker}
            </span>
            <span className="text-xs text-emerald-100 tabular-nums capitalize">
              {activeSlide.dateText}
            </span>
          </div>

          <div className="my-4 max-w-2xl space-y-2">
            <h3 className="font-display text-2xl sm:text-3xl font-extrabold leading-tight text-balance">
              {activeSlide.title}
            </h3>
            <p className="text-sm sm:text-base text-emerald-50/90 line-clamp-3">
              {activeSlide.subtitle}
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
            <button
              type="button"
              onClick={() =>
                activeSlide.post ? onSelectPost(activeSlide.post) : onNavigate(activeSlide.targetScreen)
              }
              className="min-h-[42px] px-5 py-2 rounded-xl bg-white text-[#0d3b20] hover:bg-emerald-50 font-bold text-xs sm:text-sm transition-colors cursor-pointer"
            >
              {activeSlide.actionLabel}
            </button>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1.5 mr-1">
                {bannerSlides.map((s, idx) => (
                  <button
                    key={s.id}
                    type="button"
                    aria-label={`Ir al aviso ${idx + 1}`}
                    onClick={() => setBannerIndex(idx)}
                    className={`h-2 rounded-full transition-all cursor-pointer ${
                      idx === bannerIndex % bannerSlides.length
                        ? 'w-6 bg-[#ffd62e]'
                        : 'w-2 bg-white/40 hover:bg-white/70'
                    }`}
                  />
                ))}
              </div>
              <button
                type="button"
                aria-label="Aviso anterior"
                onClick={() =>
                  setBannerIndex((prev) => (prev - 1 + bannerSlides.length) % bannerSlides.length)
                }
                className="w-9 h-9 rounded-full bg-black/25 hover:bg-black/40 border border-white/20 flex items-center justify-center cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Siguiente aviso"
                onClick={() => setBannerIndex((prev) => (prev + 1) % bannerSlides.length)}
                className="w-9 h-9 rounded-full bg-black/25 hover:bg-black/40 border border-white/20 flex items-center justify-center cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>

        {auctionShowcase.length > 0 && (
          <div className="mt-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Gavel className="w-4 h-4 text-amber-500" />
                <span>Objetos a subastar</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('subastas')}
                className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer"
              >
                Ver subastas →
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {auctionShowcase.map((post) => {
                const thumb = post.meta.images?.[0];
                const rawDate = post.meta.auctionDate || '';
                let dayLabel = '';
                let dateLabel = '';
                if (rawDate) {
                  const parsed = new Date(`${rawDate}T12:00:00`);
                  if (!Number.isNaN(parsed.getTime())) {
                    dayLabel = parsed.toLocaleDateString('es-CO', { weekday: 'long' });
                    dateLabel = parsed.toLocaleDateString('es-CO', {
                      day: 'numeric',
                      month: 'long',
                      year: 'numeric',
                    });
                  } else {
                    dateLabel = rawDate;
                  }
                } else {
                  const fallback = new Date(post.created_at);
                  dayLabel = fallback.toLocaleDateString('es-CO', { weekday: 'long' });
                  dateLabel = fallback.toLocaleDateString('es-CO', {
                    day: 'numeric',
                    month: 'long',
                    year: 'numeric',
                  });
                }

                return (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onNavigate('subastas')}
                    className="text-left rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-amber-400/70 overflow-hidden shadow-sm transition-all flex flex-col cursor-pointer"
                  >
                    <div className="h-36 w-full bg-gradient-to-br from-amber-50 to-slate-100 dark:from-amber-950/30 dark:to-slate-900 flex items-center justify-center overflow-hidden">
                      {thumb ? (
                        <img
                          src={thumb}
                          alt={post.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Gavel className="w-8 h-8 text-amber-500" />
                      )}
                    </div>
                    <div className="p-3.5 space-y-1">
                      <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white line-clamp-2">
                        {post.title}
                      </h4>
                      <p className="text-xs font-semibold text-amber-700 dark:text-[#ffd62e] capitalize">
                        {dayLabel}
                        {dateLabel ? ` · ${dateLabel}` : ''}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Territorial Banner + Share QR */}
      <section className="rounded-3xl bg-gradient-to-r from-[#0e3a21] to-[#16b84e] text-white p-6 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-extrabold">
            {locationLabel.split('·')[0].trim() || 'La Cruz, Nariño'}
          </h2>
          <p className="text-emerald-50 text-sm mt-1">
            {footerTagline}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setQrOpen(true)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shadow-sm"
          >
            <QrCode className="w-4 h-4" />
            <span>Compartir QR</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('info')}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white text-[#0e3a21] font-bold text-sm hover:bg-emerald-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            Guía local y emergencias
          </button>
        </div>
      </section>

      <ShareQrModal
        open={qrOpen}
        onClose={() => setQrOpen(false)}
        locationLabel={locationLabel.split('·')[0].trim() || 'La Cruz, Nariño'}
      />

      {/* Transparent Contact & Social Links at Bottom — hidden in guest mode (no external links allowed) */}
      {!isGuest && (() => {
        const safeUrl = (raw?: string) => {
          const val = (raw || '').trim();
          if (!val) return '';
          if (/^https?:\/\//i.test(val)) return val;
          return `https://${val}`;
        };
        const fbUrl = safeUrl(socialFacebook);
        const igUrl = safeUrl(socialInstagram);
        const ttUrl = safeUrl(socialTiktok);
        const ytUrl = safeUrl(socialYoutube);
        const xUrl = safeUrl(socialX);
        const thUrl = safeUrl(socialThreads);
        const cleanEmail = (contactEmail || '').trim();
        const cleanWa = (whatsappOfficial || '').replace(/[^0-9]/g, '');

        return (
          <footer
            aria-label="Contacto y redes sociales de Vértice Vivo"
            className="pt-2 pb-4 flex flex-wrap items-center justify-center gap-2.5"
          >
            {fbUrl && (
              <a
                href={fbUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Facebook"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-[#1877F2] dark:hover:text-[#60a5fa] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M22 12.07C22 6.51 17.52 2 12 2S2 6.51 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.77l-.44 2.9h-2.33V22c4.78-.75 8.43-4.91 8.43-9.93Z" />
                </svg>
                <span>Facebook</span>
              </a>
            )}

            {igUrl && (
              <a
                href={igUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Instagram"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-[#E4405F] dark:hover:text-[#fb7185] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M7.75 2h8.5A5.75 5.75 0 0 1 22 7.75v8.5A5.75 5.75 0 0 1 16.25 22h-8.5A5.75 5.75 0 0 1 2 16.25v-8.5A5.75 5.75 0 0 1 7.75 2Zm0 1.8A3.95 3.95 0 0 0 3.8 7.75v8.5a3.95 3.95 0 0 0 3.95 3.95h8.5a3.95 3.95 0 0 0 3.95-3.95v-8.5a3.95 3.95 0 0 0-3.95-3.95h-8.5Zm9.15 1.4a1.1 1.1 0 1 1 0 2.2 1.1 1.1 0 0 1 0-2.2ZM12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10Zm0 1.8A3.2 3.2 0 1 0 12 15.2 3.2 3.2 0 0 0 12 8.8Z" />
                </svg>
                <span>Instagram</span>
              </a>
            )}

            {ttUrl && (
              <a
                href={ttUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="TikTok"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M19.59 6.69a4.83 4.83 0 0 1-3.77-4.25V2h-3.45v13.67a2.89 2.89 0 0 1-5.2 1.74 2.89 2.89 0 0 1 2.31-4.64c.298 0 .594.046.88.13V9.4a6.33 6.33 0 0 0-1-.08A6.34 6.34 0 0 0 5 20.1a6.34 6.34 0 0 0 10.86-4.43v-7a8.16 8.16 0 0 0 4.77 1.52v-3.4a4.85 4.85 0 0 1-1.04-.1Z" />
                </svg>
                <span>TikTok</span>
              </a>
            )}

            {ytUrl && (
              <a
                href={ytUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="YouTube"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-[#FF0000] dark:hover:text-[#f87171] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M23.5 6.2a3.02 3.02 0 0 0-2.12-2.14C19.5 3.55 12 3.55 12 3.55s-7.5 0-9.38.51A3.02 3.02 0 0 0 .5 6.2C0 8.08 0 12 0 12s0 3.92.5 5.8a3.02 3.02 0 0 0 2.12 2.14c1.88.51 9.38.51 9.38.51s7.5 0 9.38-.51a3.02 3.02 0 0 0 2.12-2.14C24 15.92 24 12 24 12s0-3.92-.5-5.8ZM9.6 15.56V8.44L15.82 12 9.6 15.56Z" />
                </svg>
                <span>YouTube</span>
              </a>
            )}

            {xUrl && (
              <a
                href={xUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="X"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-3.5 h-3.5 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M18.244 2H21.5l-7.11 8.126L22.75 22h-6.54l-5.12-6.7L5.22 22H1.96l7.6-8.69L1.5 2h6.71l4.63 6.12L18.244 2Zm-1.14 18h1.8L7.23 3.9H5.3L17.104 20Z" />
                </svg>
                <span>X</span>
              </a>
            )}

            {thUrl && (
              <a
                href={thUrl}
                target="_blank"
                rel="noreferrer"
                aria-label="Threads"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-slate-950 dark:hover:text-white text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <span className="font-black text-sm leading-none">@</span>
                <span>Threads</span>
              </a>
            )}

            {cleanEmail && (
              <a
                href={`mailto:${cleanEmail}`}
                aria-label="Correo oficial"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-[#16b84e] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <Mail className="w-4 h-4 shrink-0" />
                <span>{cleanEmail}</span>
              </a>
            )}

            {cleanWa && (
              <a
                href={`https://wa.me/57${cleanWa}?text=${encodeURIComponent(
                  'Hola Vértice Vivo La Cruz'
                )}`}
                target="_blank"
                rel="noreferrer"
                aria-label="WhatsApp"
                className="min-h-[40px] px-4 py-2 rounded-full bg-transparent hover:bg-slate-900/5 dark:hover:bg-white/10 border border-slate-300/60 dark:border-slate-700/60 text-slate-600 dark:text-slate-300 hover:text-[#16b84e] text-xs font-semibold inline-flex items-center gap-2 transition-colors"
              >
                <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2 22l5.26-1.38c1.45.79 3.08 1.21 4.78 1.21 5.46 0 9.91-4.45 9.91-9.91C21.95 6.45 17.5 2 12.04 2Zm5.78 14.07c-.24.68-1.42 1.3-1.97 1.38-.51.07-1.15.1-1.85-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.27-5.06-4.47-.15-.2-1.21-1.61-1.21-3.07 0-1.46.76-2.18 1.04-2.48.27-.3.59-.37.79-.37h.57c.18 0 .43-.07.67.51.24.59.84 2.04.91 2.19.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.44.52-.15.15-.3.31-.13.61.17.3.76 1.26 1.64 2.04 1.13 1.01 2.08 1.32 2.38 1.47.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.39-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.34.07.12.07.7-.17 1.38Z" />
                </svg>
                <span>WhatsApp</span>
              </a>
            )}
          </footer>
        );
      })()}
    </div>
  );
};
