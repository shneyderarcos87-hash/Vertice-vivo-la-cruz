import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  CheckCircle2,
  Clock,
  ExternalLink,
  Globe2,
  Headphones,
  Heart,
  LocateFixed,
  Mail,
  MapPin,
  MessageCircle,
  Plus,
  Radio,
  Search,
  ShoppingBag,
  Store,
  Trophy,
  Wifi,
} from 'lucide-react';
import { ParsedPost, ProfileRecord } from '../types';
import { LA_CRUZ_ZONES } from '../constants/assets';
import {
  DEFAULT_LOCATION,
  formatLocationLabel,
  getLocationKey,
  isDefaultLaCruz,
  LocationScope,
} from '../lib/locationScope';
import { encodePostDescription, formatCOP, publishPostDirectly } from '../lib/postMeta';
import {
  fetchStoreLives,
  persistStoreLives,
  STORE_LIVES_CHANNEL,
  StoreLiveStream,
} from '../lib/storeStreams';
import { supabase } from '../lib/supabase';
import { DeliveryPickerModal } from './DeliveryPickerModal';
import {
  buildGoogleEarthUrl,
  LaCruzGoogleMap,
  MapMarkerItem,
} from './LaCruzGoogleMap';
import { StoreLiveRoomModal } from './StoreLiveRoomModal';

const STORE_CATEGORIES = [
  'Tecnología',
  'Ferretería',
  'Tienda de ropa / Moda',
  'Abarrotes / Granero',
  'Peluquería / Barbería',
  'Carnicería',
  'Heladería',
  'Discoteca / Bar',
  'Supermercado',
  'Tienda de zapatos',
  'Asadero',
  'Restaurante',
  'Electrodomésticos',
  'Farmacia',
  'Papelería y tecnología',
  'Panadería / café',
  'Otro',
] as const;

const STORE_SUBCATEGORIES: Record<string, string[]> = {
  Tecnología: [
    'Celulares',
    'Televisores',
    'Sonido',
    'MP3',
    'Relojes',
    'Smartwatch',
    'iPhone',
    'Videojuegos',
    'Tecnologías',
    'Audífonos Bluetooth',
    'Gafas Bluetooth',
  ],
  Ferretería: [
    'Herramientas',
    'Eléctricos',
    'Plomería',
    'Pinturas',
    'Tornillería',
    'Construcción',
    'Seguridad',
    'Jardinería',
  ],
  'Tienda de ropa / Moda': [
    'Jeans',
    'Buzos',
    'Chaquetas',
    'Medias',
    'Ropa interior',
    'Ropa femenina',
    'Calzado',
    'Accesorios',
  ],
  'Abarrotes / Granero': [
    'Alimentación',
    'Dulcería',
    'Bebidas',
    'Hidratación',
    'Gaseosas',
    'Jugos',
    'Galletas',
    'Pan',
    'Granos',
    'Aseo',
  ],
  'Peluquería / Barbería': [
    'Cortes',
    'Precios',
    'Turnos disponibles',
    'Pedir turno por enlace',
  ],
  Carnicería: [
    'Pollo',
    'Cerdo',
    'Res',
    'Pescado',
    'Chorizos',
    'Punta de anca',
    'Costilla',
  ],
  Heladería: [
    'Vaso pequeño',
    'Vaso mediano',
    'Vaso grande',
    'Aderezos',
    'Sabor del helado',
  ],
  'Discoteca / Bar': [
    'Reservaciones',
    'Precio del trago',
    'Mesa cumpleaños / especial',
    'Saludos',
  ],
};

function getColombiaHour(): number {
  try {
    const formatter = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Bogota',
      hour: '2-digit',
      hour12: false,
    });
    const h = Number(formatter.format(new Date()));
    return Number.isNaN(h) ? new Date().getHours() : h % 24;
  } catch {
    return new Date().getHours();
  }
}

interface MallViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  isGuest: boolean;
  profile: ProfileRecord | null;
  activeLocation?: LocationScope;
  registeredLocation?: LocationScope | null;
  storeLivesEnabled?: boolean;
  favorites?: string[];
  onToggleFavorite?: (postId: string) => void;
  onReturnHomeLocation?: () => void;
  onRequireAuth: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRefreshPosts: () => void;
  onRefreshMessages?: () => Promise<void> | void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    postId?: string;
    postTitle?: string;
  }) => void;
}

export const MallView: React.FC<MallViewProps> = ({
  posts,
  currentUserId,
  isGuest,
  profile,
  activeLocation = DEFAULT_LOCATION,
  registeredLocation = null,
  storeLivesEnabled = true,
  favorites = [],
  onToggleFavorite,
  onReturnHomeLocation,
  onRequireAuth,
  onSelectPost,
  onRefreshPosts,
  onRefreshMessages,
  onOpenPrivateMessage,
}) => {
  const [mallTab, setMallTab] = useState<'virtual' | 'fisica' | 'mapa' | 'ranking' | 'registrar'>('virtual');
  const [selectedCategory, setSelectedCategory] = useState<string>('todas');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>('todas');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [deliveryTarget, setDeliveryTarget] = useState<ParsedPost | null>(null);
  const [userGps, setUserGps] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsMsg, setGpsMsg] = useState<string | null>(null);
  const [liveStreams, setLiveStreams] = useState<StoreLiveStream[]>([]);
  const [liveModalOpen, setLiveModalOpen] = useState(false);
  const [activeLiveStream, setActiveLiveStream] = useState<StoreLiveStream | null>(null);
  const [defaultLiveStore, setDefaultLiveStore] = useState<ParsedPost | null>(null);

  // Store registration form
  const [storeName, setStoreName] = useState('');
  const [razonSocial, setRazonSocial] = useState('');
  const [storeType, setStoreType] = useState<'virtual' | 'fisica'>('fisica');
  const [storeCategory, setStoreCategory] = useState<string>('Supermercado');
  const [storeZone, setStoreZone] = useState<string>(LA_CRUZ_ZONES[0]);
  const [storeAddress, setStoreAddress] = useState('');
  const [storeCoords, setStoreCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [storePhone, setStorePhone] = useState(profile?.phone || '');
  const [storeDesc, setStoreDesc] = useState('');
  const [storeBasePrice, setStoreBasePrice] = useState('');
  const [ownerFullName, setOwnerFullName] = useState(profile?.display_name || '');
  const [ownerCedula, setOwnerCedula] = useState('');
  const [ownerEmail, setOwnerEmail] = useState('');
  const [storeLogoUrl, setStoreLogoUrl] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('Domicilios en todo el casco urbano y veredas cercanas');
  const [paymentInfo, setPaymentInfo] = useState('Efectivo, Nequi o transferencia');
  const [selectedStoreSubcats, setSelectedStoreSubcats] = useState<string[]>([]);
  const [bookingUrl, setBookingUrl] = useState('');
  const [specialPricesNote, setSpecialPricesNote] = useState('');
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const playMallChime = () => {
    try {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      const ctx = new AudioCtx();
      const notes = [
        { freq: 880, start: 0.0, dur: 0.16, gain: 0.09 }, // tin
        { freq: 659.25, start: 0.18, dur: 0.14, gain: 0.08 }, // du
        { freq: 783.99, start: 0.31, dur: 0.14, gain: 0.08 }, // ru
        { freq: 1046.5, start: 0.44, dur: 0.38, gain: 0.11 }, // rún!
      ];
      notes.forEach((n) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(n.freq, ctx.currentTime + n.start);
        g.gain.setValueAtTime(0.0001, ctx.currentTime + n.start);
        g.gain.exponentialRampToValueAtTime(n.gain, ctx.currentTime + n.start + 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + n.start + n.dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(ctx.currentTime + n.start);
        osc.stop(ctx.currentTime + n.start + n.dur + 0.02);
      });
      window.setTimeout(() => {
        ctx.close().catch(() => {});
      }, 1200);
    } catch {
      // ignore if autoplay blocked
    }
  };

  useEffect(() => {
    playMallChime();
  }, []);

  useEffect(() => {
    if (!storeLivesEnabled) return;
    let mounted = true;
    fetchStoreLives().then((items) => {
      if (mounted) setLiveStreams(items.filter((s) => s.active));
    });

    const channel = supabase
      .channel(STORE_LIVES_CHANNEL)
      .on('broadcast', { event: 'lives:update' }, ({ payload }) => {
        const next = (payload as { streams?: StoreLiveStream[] })?.streams;
        if (Array.isArray(next)) {
          setLiveStreams(next.filter((s) => s.active));
        }
      })
      .subscribe();

    return () => {
      mounted = false;
      supabase.removeChannel(channel);
    };
  }, [storeLivesEnabled]);

  const activeLocationKey = getLocationKey(activeLocation);
  const visibleLiveStreams = useMemo(
    () =>
      liveStreams.filter((s) => {
        if (!s.active) return false;
        if (!s.locationKey) return isDefaultLaCruz(activeLocation);
        return s.locationKey === activeLocationKey;
      }),
    [liveStreams, activeLocation, activeLocationKey]
  );

  const handleBroadcastLives = async (nextAll: StoreLiveStream[]) => {
    setLiveStreams(nextAll.filter((s) => s.active));
    await persistStoreLives(nextAll);
    supabase.channel(STORE_LIVES_CHANNEL).send({
      type: 'broadcast',
      event: 'lives:update',
      payload: { streams: nextAll },
    });
  };

  const handleStreamCreated = async (created: StoreLiveStream) => {
    const nextAll = [created, ...liveStreams.filter((s) => s.id !== created.id)];
    await handleBroadcastLives(nextAll);
    setActiveLiveStream(created);
  };

  const handleStreamEnded = async (streamId: string) => {
    const nextAll = liveStreams.map((s) => (s.id === streamId ? { ...s, active: false } : s));
    await handleBroadcastLives(nextAll);
    setActiveLiveStream(null);
    setLiveModalOpen(false);
  };

  const captureGps = (target: 'viewer' | 'form') => {
    if (!navigator.geolocation) {
      setGpsMsg('Tu dispositivo no soporta GPS en el navegador.');
      return;
    }
    setGpsMsg('Obteniendo ubicación GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        if (target === 'viewer') setUserGps(coords);
        else setStoreCoords(coords);
        setGpsMsg(`GPS listo: ${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}`);
      },
      () => setGpsMsg('No se pudo obtener tu GPS. Puedes tocar el mapa para fijar el punto.'),
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const coHour = getColombiaHour();
  const isMallOpen = coHour >= 7 && coHour < 18;

  const mallStores = useMemo(
    () =>
      posts.filter(
        (p) =>
          p.category === 'mall' ||
          (p.category === 'directorio' && Boolean(p.meta.storeType))
      ),
    [posts]
  );

  const filteredStores = useMemo(() => {
    const mode = mallTab === 'fisica' ? 'fisica' : 'virtual';
    return mallStores.filter((store) => {
      const st = store.meta.storeType || 'fisica';
      if (st !== mode) return false;
      if (selectedCategory !== 'todas') {
        const cat = store.meta.storeCategory || store.meta.businessActivity || '';
        if (cat.toLowerCase() !== selectedCategory.toLowerCase()) return false;
      }
      if (selectedSubcategory !== 'todas') {
        const hay = `${store.title} ${store.cleanDescription} ${JSON.stringify(store.meta.specs || {})}`.toLowerCase();
        if (!hay.includes(selectedSubcategory.toLowerCase())) return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.trim().toLowerCase();
        const hay = `${store.title} ${store.zone} ${store.meta.storeCategory || ''} ${store.meta.specs?.['Razón social'] || ''} ${store.cleanDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }).sort((a, b) => {
      const ra = (a.meta.specs?.['Razón social'] || a.meta.storeCategory || '').toLowerCase();
      const rb = (b.meta.specs?.['Razón social'] || b.meta.storeCategory || '').toLowerCase();
      return ra.localeCompare(rb, 'es');
    });
  }, [mallStores, mallTab, selectedCategory, selectedSubcategory, searchQuery]);

  const mallRanking = useMemo(() => {
    return [...mallStores]
      .map((s) => ({
        store: s,
        sales: s.meta.salesCount || 0,
        votes: s.meta.favoriteVotes || 0,
      }))
      .sort((a, b) => b.sales - a.sales || b.votes - a.votes);
  }, [mallStores]);

  // Build pins for Google Maps / Earth locator (registered stores + active drivers)
  const mapItems = useMemo<MapMarkerItem[]>(() => {
    const storePins: MapMarkerItem[] = mallStores
      .filter((s) => typeof s.meta.storeLat === 'number' && typeof s.meta.storeLng === 'number')
      .map((s) => ({
        id: `store-${s.id}`,
        kind: 'store' as const,
        title: s.title,
        subtitle: `${s.meta.storeCategory || 'Tienda'} · ${
          s.meta.storeType === 'virtual' ? '100% Virtual' : 'Tienda física'
        }`,
        lat: s.meta.storeLat as number,
        lng: s.meta.storeLng as number,
        address: s.meta.storeAddress || s.zone,
        zone: s.zone,
        phone: s.contact || undefined,
      }));

    const driverPins: MapMarkerItem[] = posts
      .filter(
        (p) =>
          p.category === 'mototaxi' &&
          p.meta.driverProfile &&
          typeof p.meta.driverLat === 'number' &&
          typeof p.meta.driverLng === 'number'
      )
      .map((d) => ({
        id: `drv-${d.id}`,
        kind: 'driver' as const,
        title: d.meta.authorName || d.title,
        subtitle: `${d.meta.driverProfile?.vehicleType || 'Mototaxi'} · ${d.zone}`,
        lat: d.meta.driverLat as number,
        lng: d.meta.driverLng as number,
        phone: d.contact || undefined,
        zone: d.zone,
        active: (d.meta.driverStatus || 'activo') === 'activo',
        vehicleType: d.meta.driverProfile?.vehicleType,
        statusLabel:
          d.meta.driverStatus === 'en_viaje'
            ? 'En viaje'
            : d.meta.driverStatus === 'descansando'
              ? 'Descansando'
              : d.meta.driverStatus === 'no_activo'
                ? 'No activo'
                : 'Conductor activo',
      }));

    return [...storePins, ...driverPins];
  }, [mallStores, posts]);

  const handleRegisterStore = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUserId) {
      onRequireAuth();
      return;
    }
    if (!storeName.trim() || !storeDesc.trim()) {
      setErrorMsg('Completa el nombre de la tienda y lo que vendes.');
      return;
    }

    setSaving(true);
    setErrorMsg(null);
    setFeedback(null);

    const cleanLogo = storeLogoUrl.trim();
    const safeLogo =
      cleanLogo && (cleanLogo.startsWith('https://') || cleanLogo.startsWith('http://'))
        ? cleanLogo
        : undefined;

    const description = encodePostDescription(storeDesc.trim(), {
      authorName: ownerFullName.trim() || profile?.display_name || storeName.trim(),
      authorAvatar: profile?.avatar_url || undefined,
      images: safeLogo ? [safeLogo] : undefined,
      storeType,
      storeCategory,
      storeHours: '7:00 a. m. - 6:00 p. m.',
      storeAddress: storeAddress.trim() || undefined,
      storeLat: storeCoords?.lat,
      storeLng: storeCoords?.lng,
      businessActivity: storeCategory,
      specs: {
        Tipo: storeType === 'virtual' ? 'Tienda 100% Virtual' : 'Tienda Física',
        Categoría: storeCategory,
        ...(razonSocial.trim() ? { 'Razón social': razonSocial.trim() } : { 'Razón social': storeCategory }),
        Horario: '7:00 a. m. – 6:00 p. m.',
        ...(ownerFullName.trim() ? { Propietario: ownerFullName.trim() } : {}),
        ...(ownerCedula.trim() ? { Documento: ownerCedula.trim() } : {}),
        ...(ownerEmail.trim() ? { Correo: ownerEmail.trim() } : {}),
        ...(storeAddress.trim() ? { Dirección: storeAddress.trim() } : {}),
        ...(selectedStoreSubcats.length > 0 ? { Especialidades: selectedStoreSubcats.join(', ') } : {}),
        ...(bookingUrl.trim() ? { 'Enlace turnos / reservas': bookingUrl.trim() } : {}),
        ...(specialPricesNote.trim() ? { 'Detalles / Precios': specialPricesNote.trim() } : {}),
        Domicilios: deliveryNotes.trim() || 'Activos en La Cruz',
        'Medios de pago': paymentInfo.trim() || 'Efectivo / Nequi',
      },
    });

    const res = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'mall',
      title: storeName.trim(),
      description,
      price: storeBasePrice.trim() || null,
      contact: storePhone.trim() || profile?.phone || null,
      zone: storeZone,
    });

    setSaving(false);
    if (res.error) {
      setErrorMsg(`No se pudo publicar la tienda: ${res.error.message}`);
      return;
    }

    setStoreName('');
    setStoreDesc('');
    setStoreBasePrice('');
    setStoreAddress('');
    setOwnerCedula('');
    setOwnerEmail('');
    setStoreLogoUrl('');
    setStoreCoords(null);
    setSelectedStoreSubcats([]);
    setBookingUrl('');
    setSpecialPricesNote('');
    setFeedback('¡Qué bacano! Tu tienda ya quedó abierta en el Centro Comercial Virtual y en el mapa GPS.');
    setMallTab(storeType);
    onRefreshPosts();
  };

  return (
    <div className="space-y-5 vv-fade-up">
      {/* Header / Schedule */}
      <section className="rounded-3xl bg-gradient-to-br from-[#073a1c] via-[#0f582d] to-[#111820] text-white p-5 sm:p-6 shadow-md space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1 max-w-2xl">
            <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e]">
              Vértice Vivo · Comercio local y digital
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Centro Comercial Virtual
            </h1>
            <p className="text-xs sm:text-sm text-emerald-50/90">
              Encuentra tiendas <b>100% virtuales</b> y <b>tiendas físicas</b> de{' '}
              <b>{formatLocationLabel(activeLocation)}</b>. Pide tu domicilio directo con mototaxi
              o carro según el tamaño de tu compra.
            </p>
          </div>
          <div className="flex flex-col items-end gap-2 shrink-0">
            <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-right">
              <p className="text-[11px] uppercase font-bold inline-flex items-center gap-1.5">
                <span
                  className={`w-2.5 h-2.5 rounded-full ${
                    isMallOpen ? 'bg-[#16b84e]' : 'bg-amber-400'
                  }`}
                />
                {isMallOpen ? 'Abierto ahora' : 'Cerrado · abre 7 a. m.'}
              </p>
              <p className="text-xs text-emerald-100 mt-0.5 flex items-center justify-end gap-1">
                <Clock className="w-3.5 h-3.5" />
                7:00 a. m. – 6:00 p. m.
              </p>
            </div>
            {storeLivesEnabled && (
              <button
                type="button"
                onClick={() => {
                  setDefaultLiveStore(null);
                  setActiveLiveStream(null);
                  setLiveModalOpen(true);
                }}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer shadow-md"
              >
                <Radio className="w-3.5 h-3.5 animate-pulse" />
                <span>En vivo / Podcast</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Active Store Lives / Podcasts Strip */}
      {storeLivesEnabled && (
        <section className="rounded-3xl bg-gradient-to-r from-rose-50 via-white to-amber-50 dark:from-rose-950/30 dark:via-[#161f27] dark:to-amber-950/20 border border-rose-200/80 dark:border-rose-900/50 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="w-8 h-8 rounded-xl bg-rose-600 text-white flex items-center justify-center shrink-0">
                <Radio className="w-4 h-4 animate-pulse" />
              </span>
              <div>
                <h2 className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
                  En Vivos y Podcasts de Tiendas
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Enlaza tu TikTok Live o transmite directo mostrando productos, promos y subastas.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setDefaultLiveStore(null);
                setActiveLiveStream(null);
                setLiveModalOpen(true);
              }}
              className="min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Publicar en vivo</span>
            </button>
          </div>

          {visibleLiveStreams.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400 bg-white/70 dark:bg-slate-900/40 rounded-2xl px-3.5 py-2.5 border border-dashed border-rose-200 dark:border-rose-900/50">
              Aún no hay tiendas transmitiendo en este momento. ¿Tienes tienda? Toca{' '}
              <b>Publicar en vivo</b> para enlazar tu TikTok Live o abrir un podcast con chat y reacciones.
            </p>
          ) : (
            <div className="flex gap-3 overflow-x-auto pb-1">
              {visibleLiveStreams.map((ls) => (
                <button
                  key={ls.id}
                  type="button"
                  onClick={() => {
                    setActiveLiveStream(ls);
                    setLiveModalOpen(true);
                  }}
                  className="min-w-[235px] max-w-[260px] rounded-2xl bg-white dark:bg-[#111920] border border-rose-200 dark:border-rose-900/70 p-3 text-left shadow-xs hover:border-rose-500 transition-colors cursor-pointer shrink-0 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-black uppercase">
                      {ls.kind === 'podcast' ? (
                        <Headphones className="w-3 h-3" />
                      ) : (
                        <Radio className="w-3 h-3 animate-pulse" />
                      )}
                      <span>
                        {ls.kind === 'tiktok_live'
                          ? 'TikTok Live'
                          : ls.kind === 'podcast'
                          ? 'Podcast'
                          : 'En vivo'}
                      </span>
                    </span>
                    <span className="text-[10px] font-bold text-[#16b84e] truncate">{ls.storeName}</span>
                  </div>
                  <p className="font-display font-bold text-xs text-slate-900 dark:text-white line-clamp-1">
                    {ls.title}
                  </p>
                  <p className="text-[11px] text-slate-500 line-clamp-2">{ls.description}</p>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: 'virtual' as const, label: 'Tiendas 100% virtuales', icon: Wifi },
          { id: 'fisica' as const, label: 'Tiendas físicas', icon: Store },
          { id: 'mapa' as const, label: 'Mapa GPS / Earth', icon: Globe2 },
          { id: 'ranking' as const, label: 'Ranking del centro comercial', icon: Trophy },
          { id: 'registrar' as const, label: 'Crear mi tienda', icon: Plus },
        ].map((t) => {
          const Icon = t.icon;
          const active = mallTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setMallTab(t.id)}
              className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer border ${
                active
                  ? 'bg-[#16b84e] text-white border-[#16b84e] shadow-sm'
                  : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {feedback && (
        <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-3.5 text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Stores listing (Virtual or Física) */}
      {(mallTab === 'virtual' || mallTab === 'fisica') && (
        <div className="space-y-4">
          {/* Magnifying glass search bar */}
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Buscar tiendas, razón social, heladería, ropa, celulares..."
              className="w-full min-h-[42px] pl-10 pr-4 rounded-2xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161f27] text-sm focus:outline-none focus:border-[#16b84e]"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {['todas', ...STORE_CATEGORIES].map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setSelectedSubcategory('todas');
                }}
                className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap shrink-0 cursor-pointer border ${
                  selectedCategory === cat
                    ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                    : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                }`}
              >
                {cat === 'todas' ? 'Todas' : cat}
              </button>
            ))}
          </div>

          {selectedCategory !== 'todas' && STORE_SUBCATEGORIES[selectedCategory] && (
            <div className="flex flex-wrap gap-1.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-900/50 p-2.5">
              <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#0d6832] dark:text-[#16b84e] self-center mr-1">
                Filtrar en {selectedCategory}:
              </span>
              {['todas', ...STORE_SUBCATEGORIES[selectedCategory]].map((sub) => (
                <button
                  key={sub}
                  type="button"
                  onClick={() => setSelectedSubcategory(sub)}
                  className={`min-h-[28px] px-2.5 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer border ${
                    selectedSubcategory === sub
                      ? 'bg-[#16b84e] text-white border-[#16b84e]'
                      : 'bg-white dark:bg-[#111920] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {sub === 'todas' ? 'Todos' : sub}
                </button>
              ))}
            </div>
          )}

          {filteredStores.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
              <ShoppingBag className="w-8 h-8 text-[#16b84e] mx-auto" />
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                Todavía no hay {mallTab === 'virtual' ? 'tiendas 100% virtuales' : 'tiendas físicas'} aquí
              </p>
              <p className="text-xs text-slate-500 max-w-md mx-auto">
                ¡Anímate, sumercé! Registra tu supermercado, asadero, heladería, tienda de ropa,
                zapatos o electrodomésticos y empieza a recibir domicilios.
              </p>
              <button
                type="button"
                onClick={() => {
                  setStoreType(mallTab);
                  setMallTab('registrar');
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer inline-flex items-center gap-1.5"
              >
                <Plus className="w-4 h-4" />
                <span>Registrar primera tienda</span>
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredStores.map((store) => (
                <article
                  key={store.id}
                  className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col"
                >
                  {store.meta.images?.[0] ? (
                    <img
                      src={store.meta.images[0]}
                      alt={store.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-36 object-cover bg-slate-100 dark:bg-slate-800"
                    />
                  ) : (
                    <div className="w-full h-24 bg-gradient-to-br from-emerald-500/15 to-amber-400/15 flex items-center justify-center">
                      {store.meta.storeType === 'virtual' ? (
                        <Wifi className="w-8 h-8 text-[#16b84e]" />
                      ) : (
                        <Store className="w-8 h-8 text-[#16b84e]" />
                      )}
                    </div>
                  )}
                  <div className="p-4 flex-1 flex flex-col gap-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#16b84e]">
                          {store.meta.storeCategory || store.meta.businessActivity || 'Tienda'}
                        </p>
                        <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white truncate">
                          {store.title}
                        </h3>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {onToggleFavorite && (
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(store.id)}
                            aria-label="Guardar tienda en favoritos"
                            className={`w-7 h-7 rounded-lg flex items-center justify-center cursor-pointer border ${
                              favorites.includes(store.id)
                                ? 'bg-amber-50 border-amber-300 text-amber-500'
                                : 'bg-slate-50 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-400 hover:text-amber-500'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${favorites.includes(store.id) ? 'fill-current' : ''}`} />
                          </button>
                        )}
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 shrink-0">
                          {store.meta.storeType === 'virtual' ? 'Virtual' : 'Física'}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 flex-1">
                      {store.cleanDescription}
                    </p>
                    <p className="text-[11px] text-slate-500 flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 shrink-0 text-[#16b84e]" />
                      <span className="truncate">{store.zone} · 7 a. m. – 6 p. m.</span>
                    </p>
                    {store.price && !isGuest && (
                      <p className="text-xs font-extrabold text-[#16b84e] tabular-nums">
                        Desde {formatCOP(store.price)}
                      </p>
                    )}
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => onSelectPost(store)}
                        className="min-h-[40px] px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
                      >
                        Ver tienda
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeliveryTarget(store)}
                        className="min-h-[40px] px-3 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Bike className="w-3.5 h-3.5" />
                        <span>Domicilio</span>
                      </button>
                    </div>
                    {storeLivesEnabled && (
                      <button
                        type="button"
                        onClick={() => {
                          const existing = visibleLiveStreams.find(
                            (ls) => ls.storeId === store.id || ls.storeName === store.title
                          );
                          setDefaultLiveStore(store);
                          setActiveLiveStream(existing || null);
                          setLiveModalOpen(true);
                        }}
                        className="w-full min-h-[36px] px-3 py-1.5 rounded-xl bg-rose-50 dark:bg-rose-950/35 border border-rose-200 dark:border-rose-900/70 text-rose-700 dark:text-rose-300 text-[11px] font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer hover:bg-rose-100 dark:hover:bg-rose-950/60"
                      >
                        <Radio className="w-3.5 h-3.5" />
                        <span>
                          {visibleLiveStreams.some((ls) => ls.storeId === store.id || ls.storeName === store.title)
                            ? 'Ver en vivo ahora'
                            : 'Iniciar en vivo / TikTok'}
                        </span>
                      </button>
                    )}
                    {!isGuest && (
                      <div className="grid grid-cols-2 gap-2">
                        {store.contact && (
                          <a
                            href={`https://wa.me/57${store.contact.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                              `Hola ${store.title}, te escribo desde el Centro Comercial de Vértice Vivo`
                            )}`}
                            target="_blank"
                            rel="noreferrer"
                            className="min-h-[36px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span>WhatsApp</span>
                          </a>
                        )}
                        {store.owner_id && store.owner_id !== currentUserId && onOpenPrivateMessage && (
                          <button
                            type="button"
                            onClick={() =>
                              onOpenPrivateMessage({
                                userId: store.owner_id!,
                                name: store.meta.authorName || store.title,
                                avatar: store.meta.authorAvatar || null,
                                postId: store.id,
                                postTitle: store.title,
                              })
                            }
                            className={`min-h-[36px] px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                              !store.contact ? 'col-span-2' : ''
                            }`}
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Mensaje privado</span>
                          </button>
                        )}
                      </div>
                    )}
                    {typeof store.meta.storeLat === 'number' && typeof store.meta.storeLng === 'number' && (
                      <div className="grid grid-cols-2 gap-2">
                        <a
                          href={`https://www.google.com/maps?q=${store.meta.storeLat},${store.meta.storeLng}`}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[34px] px-2.5 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          <span>Google Maps</span>
                        </a>
                        <a
                          href={buildGoogleEarthUrl(store.meta.storeLat, store.meta.storeLng)}
                          target="_blank"
                          rel="noreferrer"
                          className="min-h-[34px] px-2.5 py-1 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>Google Earth</span>
                        </a>
                      </div>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Mapa GPS Satelital + Google Earth */}
      {mallTab === 'mapa' && (
        <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
          <div className="space-y-1">
            <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Globe2 className="w-5 h-5 text-[#16b84e]" />
              <span>Mapa GPS de Tiendas y Conductores Activos</span>
            </h2>
            <p className="text-xs text-slate-500">
              Toca cualquier pin para ver la distancia exacta, cuánto tardas a pie, en bicicleta o en moto/carro, y abrirlo en Google Earth.
            </p>
            {gpsMsg && <p className="text-[11px] font-bold text-[#16b84e]">{gpsMsg}</p>}
          </div>

          <LaCruzGoogleMap
            items={mapItems}
            userPos={userGps}
            onRequestUserGps={() => captureGps('viewer')}
          />

          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 text-xs text-slate-600 dark:text-slate-300">
            <b>Consejo:</b> guardar la ubicación GPS directamente al registrar tu tienda o vehículo es mejor que enviarla solo por WhatsApp, porque así queda fijada en el mapa satelital, calcula distancias automáticas y se abre en un toque en Google Earth y Google Maps.
          </div>
        </section>
      )}

      {/* Ranking del Centro Comercial */}
      {mallTab === 'ranking' && (
        <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Trophy className="w-5 h-5 text-amber-500" />
            <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white">
              Ranking del Centro Comercial Virtual
            </h2>
          </div>
          {mallRanking.length === 0 ? (
            <p className="text-xs text-slate-500">
              Aún no hay tiendas registradas para rankear en este módulo.
            </p>
          ) : (
            <div className="space-y-2.5">
              {mallRanking.map((row, idx) => (
                <div
                  key={row.store.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-[#ffd62e] font-display font-extrabold text-sm flex items-center justify-center shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                        {row.store.title}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate">
                        {row.store.meta.storeCategory || 'Tienda'} ·{' '}
                        {row.store.meta.storeType === 'virtual' ? '100% Virtual' : 'Física'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-display font-extrabold text-sm text-[#16b84e] tabular-nums">
                      {row.sales} ventas
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">{row.votes} fav.</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Registrar tienda */}
      {mallTab === 'registrar' && (
        <form
          onSubmit={handleRegisterStore}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <h2 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
            Publica tu tienda en el Centro Comercial Virtual
          </h2>
          {isGuest && (
            <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 p-3.5 text-xs text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>Inicia sesión para registrar y publicar tu tienda.</span>
              <button
                type="button"
                onClick={onRequireAuth}
                className="px-3 py-1.5 rounded-xl bg-[#16b84e] text-white font-bold cursor-pointer whitespace-nowrap"
              >
                Iniciar sesión
              </button>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="text-xs font-bold block mb-1">Nombre de la tienda *</label>
              <input
                type="text"
                required
                value={storeName}
                onChange={(e) => setStoreName(e.target.value)}
                placeholder="Ej. Asadero El Parcero / Moda Nariño"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Razón social (ej. Heladería, Tienda de ropa, Celulares)</label>
              <input
                type="text"
                value={razonSocial}
                onChange={(e) => setRazonSocial(e.target.value)}
                placeholder="Ej. Heladería, Tienda de ropa, Electrodomésticos..."
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Modalidad *</label>
              <select
                value={storeType}
                onChange={(e) => setStoreType(e.target.value as 'virtual' | 'fisica')}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="virtual">Tienda 100% virtual</option>
                <option value="fisica">Tienda física (local en La Cruz)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Categoría *</label>
              <select
                value={storeCategory}
                onChange={(e) => {
                  setStoreCategory(e.target.value);
                  setSelectedStoreSubcats([]);
                }}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {STORE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            {STORE_SUBCATEGORIES[storeCategory] && (
              <div className="sm:col-span-2 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-900/60 p-3.5 space-y-2.5">
                <p className="text-xs font-extrabold text-[#0d3b20] dark:text-emerald-300">
                  Características y productos de tu {storeCategory}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {STORE_SUBCATEGORIES[storeCategory].map((sub) => {
                    const active = selectedStoreSubcats.includes(sub);
                    return (
                      <button
                        key={sub}
                        type="button"
                        onClick={() =>
                          setSelectedStoreSubcats((prev) =>
                            active ? prev.filter((x) => x !== sub) : [...prev, sub]
                          )
                        }
                        className={`min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold border cursor-pointer ${
                          active
                            ? 'bg-[#16b84e] text-white border-[#16b84e]'
                            : 'bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        {sub}
                      </button>
                    );
                  })}
                </div>
                {(storeCategory === 'Peluquería / Barbería' || storeCategory === 'Discoteca / Bar') && (
                  <input
                    type="url"
                    value={bookingUrl}
                    onChange={(e) => setBookingUrl(e.target.value)}
                    placeholder={
                      storeCategory === 'Peluquería / Barbería'
                        ? 'Enlace para pedir turno (ej. WhatsApp / Calendly)'
                        : 'Enlace para reservaciones o mesa cumpleaños'
                    }
                    className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                )}
                <input
                  type="text"
                  value={specialPricesNote}
                  onChange={(e) => setSpecialPricesNote(e.target.value)}
                  placeholder={
                    storeCategory === 'Heladería'
                      ? 'Ej. Pequeño $5.000 · Mediano $8.000 · Grande $12.000 · Sabores y aderezos'
                      : storeCategory === 'Discoteca / Bar'
                        ? 'Ej. Trago desde $8.000 · Mesa cumpleaños $120.000 · Saludos en vivo'
                        : storeCategory === 'Peluquería / Barbería'
                          ? 'Ej. Corte caballero $15.000 · Barba $10.000 · Turnos 9 a. m. - 7 p. m.'
                          : 'Ej. Precios, tallas, referencias o combos destacados'
                  }
                  className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            )}
            <div>
              <label className="text-xs font-bold block mb-1">Barrio / Zona</label>
              <select
                value={storeZone}
                onChange={(e) => setStoreZone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {LA_CRUZ_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">WhatsApp / teléfono pedidos</label>
              <input
                type="tel"
                value={storePhone}
                onChange={(e) => setStorePhone(e.target.value)}
                placeholder="Ej: 300 000 0000"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-bold block mb-1">Precio referencia desde (COP)</label>
              <input
                type="number"
                value={storeBasePrice}
                onChange={(e) => setStoreBasePrice(e.target.value)}
                placeholder="Opcional, ej. 15000"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="text-xs font-bold block mb-1">
                Dirección exacta del local (referencia)
              </label>
              <input
                type="text"
                value={storeAddress}
                onChange={(e) => setStoreAddress(e.target.value)}
                placeholder="Ej. Carrera 5 # 4-18, frente al Parque Principal"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div className="sm:col-span-2 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/20 border border-emerald-200/80 dark:border-emerald-900/60 p-3.5 space-y-3">
              <p className="text-xs font-extrabold text-[#0d3b20] dark:text-emerald-300">
                Datos del propietario y operación de la tienda
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-bold block mb-1">Nombre completo del dueño *</label>
                  <input
                    type="text"
                    required
                    value={ownerFullName}
                    onChange={(e) => setOwnerFullName(e.target.value)}
                    placeholder="Nombre y apellidos"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Cédula / documento</label>
                  <input
                    type="text"
                    value={ownerCedula}
                    onChange={(e) => setOwnerCedula(e.target.value)}
                    placeholder="Número de identificación"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Correo electrónico</label>
                  <input
                    type="email"
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Foto o logo de la tienda (URL)</label>
                  <input
                    type="url"
                    value={storeLogoUrl}
                    onChange={(e) => setStoreLogoUrl(e.target.value)}
                    placeholder="https://.../logo-tienda.jpg"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Domicilios y cobertura</label>
                  <input
                    type="text"
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Ej. Domicilio gratis en el centro"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold block mb-1">Medios de pago aceptados</label>
                  <input
                    type="text"
                    value={paymentInfo}
                    onChange={(e) => setPaymentInfo(e.target.value)}
                    placeholder="Ej. Efectivo, Nequi, Daviplata"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="sm:col-span-2 space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <MapPin className="w-4 h-4 text-[#16b84e]" />
                    <span>Ubicación GPS para el mapa satelital y Google Earth</span>
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Pulsa &quot;Usar mi GPS actual&quot; o toca el punto exacto en el mapa.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => captureGps('form')}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-3.5 h-3.5" />
                  <span>Usar mi GPS actual</span>
                </button>
              </div>
              {storeCoords && (
                <p className="text-[11px] font-bold text-[#16b84e] tabular-nums">
                  Ubicación fijada: {storeCoords.lat.toFixed(5)}, {storeCoords.lng.toFixed(5)}
                </p>
              )}
              <LaCruzGoogleMap
                items={mapItems}
                pickMode
                pickedCoords={storeCoords}
                onPickCoords={(c) => setStoreCoords(c)}
                heightClass="h-[260px]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="text-xs font-bold block mb-1">
                ¿Qué productos vendes? *
              </label>
              <textarea
                rows={3}
                required
                value={storeDesc}
                onChange={(e) => setStoreDesc(e.target.value)}
                placeholder="Describe tus productos principales, combos, promociones y horario (7 a. m. - 6 p. m.)."
                className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          {errorMsg && (
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">{errorMsg}</p>
          )}

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-60 text-white font-bold text-sm cursor-pointer inline-flex items-center gap-2"
          >
            <Store className="w-4 h-4" />
            <span>{saving ? 'Publicando...' : 'Publicar mi tienda'}</span>
          </button>
        </form>
      )}

      <DeliveryPickerModal
        open={Boolean(deliveryTarget)}
        onClose={() => setDeliveryTarget(null)}
        itemTitle={deliveryTarget?.title || ''}
        itemPrice={deliveryTarget?.price}
        itemPostId={deliveryTarget?.id}
        sellerName={deliveryTarget?.meta.authorName || deliveryTarget?.title}
        posts={posts}
        currentUserId={currentUserId}
        isGuest={isGuest}
        profile={profile}
        onRequireAuth={onRequireAuth}
        onRefreshMessages={onRefreshMessages}
      />

      <StoreLiveRoomModal
        open={liveModalOpen}
        stream={activeLiveStream}
        stores={mallStores}
        defaultStore={defaultLiveStore}
        currentUserId={currentUserId}
        profile={profile}
        isGuest={isGuest}
        activeLocation={activeLocation}
        registeredLocation={registeredLocation}
        onRequireAuth={onRequireAuth}
        onReturnHomeLocation={onReturnHomeLocation}
        onStreamCreated={handleStreamCreated}
        onStreamEnded={handleStreamEnded}
        onClose={() => {
          setLiveModalOpen(false);
          setActiveLiveStream(null);
          setDefaultLiveStore(null);
        }}
      />
    </div>
  );
};
