import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Car,
  CheckCircle2,
  Compass,
  ExternalLink,
  Eye,
  EyeOff,
  Flag,
  Footprints,
  LocateFixed,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Plus,
  Route,
  Search,
  Store,
  Users,
  X,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { OnlinePlatformUser } from '../lib/globalPresence';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { notifyInfo, notifySuccess } from '../lib/appNotice';
import { ParsedPost, ProfileRecord } from '../types';
import {
  buildGoogleEarthUrl,
  buildGoogleMapsDirectionsUrl,
  haversineDistanceKm,
  LaCruzGoogleMap,
  MapMarkerItem,
} from './LaCruzGoogleMap';

interface GpsDirectoryViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  onlineUsers?: OnlinePlatformUser[];
  gpsVisible?: boolean;
  onToggleGpsVisible?: () => void;
  onUpdateLiveCoords?: (coords: { lat: number; lng: number } | null) => void;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    postId?: string;
    postTitle?: string;
  }) => void;
}

const GPS_CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'Restaurante', label: 'Restaurantes' },
  { id: 'Asadero', label: 'Asaderos' },
  { id: 'Tienda', label: 'Tiendas' },
  { id: 'Supermercado', label: 'Supermercados' },
  { id: 'Hotel', label: 'Hoteles' },
  { id: 'Hospedaje', label: 'Hospedajes' },
  { id: 'Farmacia', label: 'Farmacias' },
  { id: 'Droguería', label: 'Droguerías' },
  { id: 'Taller', label: 'Talleres' },
  { id: 'Repuestos', label: 'Repuestos' },
  { id: 'Servicio', label: 'Servicios' },
  { id: 'Oficina', label: 'Oficinas' },
  { id: 'Fábrica', label: 'Fábricas' },
  { id: 'Planta', label: 'Plantas' },
  { id: 'Conductor', label: 'Conductores' },
];

const REGISTER_CATEGORIES = [
  'Restaurante',
  'Asadero',
  'Tienda',
  'Supermercado',
  'Hotel',
  'Hospedaje',
  'Farmacia',
  'Droguería',
  'Taller',
  'Repuestos',
  'Servicio',
  'Oficina',
  'Fábrica',
  'Planta',
];

const LA_CRUZ_DEFAULT = { lat: 1.602, lng: -76.971 };

function parseGeorefInput(raw: string): { lat: number; lng: number } | null {
  const cleaned = raw.trim().replace(/[;|]/g, ',');
  const match = cleaned.match(/(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)/);
  if (!match) return null;
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return null;
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return null;
  return { lat, lng };
}

export const GpsDirectoryView: React.FC<GpsDirectoryViewProps> = ({
  posts,
  currentUserId,
  profile,
  isGuest,
  onlineUsers = [],
  gpsVisible = true,
  onToggleGpsVisible,
  onUpdateLiveCoords,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
  onOpenPrivateMessage,
}) => {
  const [filterCat, setFilterCat] = useState('all');
  const [query, setQuery] = useState('');
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [trackingLive, setTrackingLive] = useState(false);
  const watchIdRef = useRef<number | null>(null);

  // Add new business pin state
  const [showAddForm, setShowAddForm] = useState(false);
  const [bizName, setBizName] = useState('');
  const [bizCategory, setBizCategory] = useState('Restaurante');
  const [bizAddress, setBizAddress] = useState('');
  const [bizZone, setBizZone] = useState<string>(profile?.zone || LA_CRUZ_ZONES[0]);
  const [bizPhone, setBizPhone] = useState('');
  const [bizDesc, setBizDesc] = useState('');
  const [georefText, setGeorefText] = useState('');
  const [pickedCoords, setPickedCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [saving, setSaving] = useState(false);
  const [formMsg, setFormMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  // Route planner (Origin -> Destination)
  const [showRoutePlanner, setShowRoutePlanner] = useState(false);
  const [pickTarget, setPickTarget] = useState<'store' | 'origin' | 'dest'>('store');
  const [originPoint, setOriginPoint] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [destPoint, setDestPoint] = useState<{ lat: number; lng: number; label: string } | null>(null);
  const [originGeoref, setOriginGeoref] = useState('');
  const [destGeoref, setDestGeoref] = useState('');

  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  const requestUserGps = (asOrigin = false) => {
    if (!navigator.geolocation) {
      setGpsStatus('Tu navegador no permite geolocalización.');
      return;
    }
    setGpsStatus('Obteniendo tu ubicación GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        onUpdateLiveCoords?.(coords);
        if (asOrigin) {
          setOriginPoint({ ...coords, label: 'Mi ubicación GPS' });
          setOriginGeoref(`${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`);
        } else if (showAddForm && !pickedCoords) {
          setPickedCoords(coords);
          setGeorefText(`${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`);
        }
        setGpsStatus(`Ubicación GPS activa (${coords.lat.toFixed(5)}, ${coords.lng.toFixed(5)}).`);
      },
      () => {
        setGpsStatus('No se pudo obtener el GPS. Puedes tocar el mapa o escribir el punto de georreferencia.');
      },
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const toggleLiveTracking = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Tu navegador no permite seguimiento GPS en vivo.');
      return;
    }
    if (trackingLive) {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
      setTrackingLive(false);
      setGpsStatus('Seguimiento en vivo detenido.');
      return;
    }
    setTrackingLive(true);
    setGpsStatus('Seguimiento en vivo activo: tu punto azul se moverá en la ruta.');
    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        onUpdateLiveCoords?.(coords);
        if (!originPoint) {
          setOriginPoint({ ...coords, label: 'Mi ubicación GPS' });
        }
      },
      () => {
        setGpsStatus('No se pudo mantener el seguimiento GPS en vivo.');
        setTrackingLive(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 }
    );
  };

  const applyStoreGeoref = () => {
    const parsed = parseGeorefInput(georefText);
    if (!parsed) {
      setFormMsg({
        text: 'Formato inválido. Ejemplo: 1.60245, -76.97120',
        isError: true,
      });
      return;
    }
    setPickedCoords(parsed);
    setFormMsg({ text: `Punto de georreferencia fijado: ${parsed.lat.toFixed(5)}, ${parsed.lng.toFixed(5)}` });
  };

  // Build unified pins from gps posts, mall stores with coordinates, and drivers with coordinates
  const allEntries = useMemo(() => {
    const entries: Array<{
      id: string;
      kind: 'store' | 'driver';
      title: string;
      categoryLabel: string;
      subtitle: string;
      address?: string;
      zone: string;
      phone?: string;
      lat: number;
      lng: number;
      active?: boolean;
      vehicleType?: string;
      post: ParsedPost;
    }> = [];

    for (const p of posts) {
      if (
        (p.category === 'gps' || p.category === 'mall' || p.category === 'directorio') &&
        typeof p.meta.storeLat === 'number' &&
        typeof p.meta.storeLng === 'number'
      ) {
        entries.push({
          id: p.id,
          kind: 'store',
          title: p.title,
          categoryLabel: p.meta.storeCategory || (p.category === 'mall' ? 'Tienda' : 'Negocio'),
          subtitle: p.meta.storeCategory || p.meta.businessActivity || 'Comercio registrado',
          address: p.meta.storeAddress || p.meta.specs?.['Dirección'],
          zone: p.zone,
          phone: p.contact || undefined,
          lat: p.meta.storeLat,
          lng: p.meta.storeLng,
          post: p,
        });
      } else if (
        p.category === 'mototaxi' &&
        typeof p.meta.driverLat === 'number' &&
        typeof p.meta.driverLng === 'number'
      ) {
        entries.push({
          id: p.id,
          kind: 'driver',
          title: p.meta.authorName || p.title,
          categoryLabel: 'Conductor',
          subtitle: `${p.meta.driverProfile?.vehicleType || 'Mototaxi'} · ${
            p.meta.driverStatus === 'activo' ? 'Disponible' : 'En pausa'
          }`,
          address: p.zone,
          zone: p.zone,
          phone: p.contact || undefined,
          lat: p.meta.driverLat,
          lng: p.meta.driverLng,
          active: p.meta.driverStatus !== 'no_activo' && p.meta.driverStatus !== 'descansando',
          vehicleType: p.meta.driverProfile?.vehicleType,
          post: p,
        });
      }
    }

    const ref = originPoint || userPos || LA_CRUZ_DEFAULT;
    return entries
      .map((e) => ({
        ...e,
        distanceKm: haversineDistanceKm(ref.lat, ref.lng, e.lat, e.lng),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [posts, userPos, originPoint]);

  const filteredEntries = useMemo(() => {
    return allEntries.filter((e) => {
      if (filterCat !== 'all') {
        if (filterCat === 'Conductor') {
          if (e.kind !== 'driver') return false;
        } else {
          const hayCat = `${e.categoryLabel} ${e.subtitle}`.toLowerCase();
          if (!hayCat.includes(filterCat.toLowerCase())) return false;
        }
      }
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${e.title} ${e.subtitle} ${e.address || ''} ${e.zone} ${e.categoryLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allEntries, filterCat, query]);

  const visibleActiveUsers = useMemo(() => {
    const hashSeed = (s: string) => {
      let h = 0;
      for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
      return Math.abs(h);
    };
    return onlineUsers
      .filter((u) => u.gpsVisible !== false)
      .map((u, idx) => {
        const hasRealCoords = typeof u.lat === 'number' && typeof u.lng === 'number';
        const seed = hashSeed(u.userId || u.presenceKey || String(idx));
        const angle = ((seed % 360) * Math.PI) / 180;
        const radius = 0.00055 + (seed % 5) * 0.00028;
        const lat = hasRealCoords ? u.lat! : LA_CRUZ_DEFAULT.lat + Math.sin(angle) * radius;
        const lng = hasRealCoords ? u.lng! : LA_CRUZ_DEFAULT.lng + Math.cos(angle) * radius;
        return {
          ...u,
          lat,
          lng,
          hasRealCoords,
        };
      });
  }, [onlineUsers]);

  const markers: MapMarkerItem[] = useMemo(() => {
    const base: MapMarkerItem[] = filteredEntries.map((e) => ({
      id: e.id,
      kind: e.kind,
      title: e.title,
      subtitle: e.subtitle,
      lat: e.lat,
      lng: e.lng,
      address: e.address,
      phone: e.phone,
      zone: e.zone,
      active: e.active,
      vehicleType: e.vehicleType,
    }));
    const userPins: MapMarkerItem[] = visibleActiveUsers.map((u) => ({
      id: `user-${u.presenceKey}`,
      kind: 'user',
      title: u.displayName,
      subtitle: u.hasRealCoords ? `${u.zone} · GPS en vivo` : `${u.zone} · Activo en la app`,
      lat: u.lat,
      lng: u.lng,
      zone: u.zone,
      active: true,
      avatarUrl: u.avatarUrl,
      statusLabel: u.hasRealCoords ? 'Activo · GPS en vivo' : 'Activo · Zona aproximada',
    }));
    return [...base, ...userPins];
  }, [filteredEntries, visibleActiveUsers]);

  // Route metrics between origin & destination (or remaining from live userPos to dest)
  const routeStats = useMemo(() => {
    if (!originPoint || !destPoint) return null;
    const totalKm = haversineDistanceKm(originPoint.lat, originPoint.lng, destPoint.lat, destPoint.lng);
    const liveKm = userPos
      ? haversineDistanceKm(userPos.lat, userPos.lng, destPoint.lat, destPoint.lng)
      : totalKm;
    const calcEtas = (km: number) => ({
      walkMin: Math.max(1, Math.round((km / 4.8) * 60)),
      motoMin: Math.max(1, Math.round((km / 28) * 60)),
      carMin: Math.max(1, Math.round((km / 34) * 60)),
    });
    return {
      totalKm,
      liveKm,
      ...calcEtas(liveKm),
    };
  }, [originPoint, destPoint, userPos]);

  const handleMapPick = (coords: { lat: number; lng: number }) => {
    const coordStr = `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`;
    if (pickTarget === 'origin') {
      setOriginPoint({ ...coords, label: `Origen (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})` });
      setOriginGeoref(coordStr);
      setGpsStatus('Punto de Origen (A) fijado en el mapa.');
      setPickTarget('dest');
    } else if (pickTarget === 'dest') {
      setDestPoint({ ...coords, label: `Destino (${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)})` });
      setDestGeoref(coordStr);
      setGpsStatus('Punto de Destino (B) fijado en el mapa. Ruta trazada.');
      setPickTarget('store');
    } else {
      setPickedCoords(coords);
      setGeorefText(coordStr);
      setFormMsg(null);
    }
  };

  const handleCreatePin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!bizName.trim()) {
      setFormMsg({ text: 'Escribe el nombre de tu negocio o punto GPS.', isError: true });
      return;
    }
    const coords = pickedCoords || parseGeorefInput(georefText) || userPos;
    if (!coords) {
      setFormMsg({
        text: 'Toca el mapa, escribe el punto de georreferencia o pulsa "Usar mi GPS actual".',
        isError: true,
      });
      return;
    }

    setSaving(true);
    setFormMsg(null);
    const encoded = encodePostDescription(
      bizDesc.trim() || `${bizCategory} ubicado en ${bizAddress.trim() || bizZone}.`,
      {
        intent: 'servicio',
        authorName: profile?.display_name || 'Comerciante de La Cruz',
        authorAvatar: profile?.avatar_url || undefined,
        storeCategory: bizCategory,
        storeAddress: bizAddress.trim() || bizZone,
        storeLat: coords.lat,
        storeLng: coords.lng,
        specs: {
          Categoría: bizCategory,
          Dirección: bizAddress.trim() || bizZone,
          Georreferencia: `${coords.lat.toFixed(6)}, ${coords.lng.toFixed(6)}`,
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'gps',
      title: bizName.trim().slice(0, 120),
      description: encoded,
      price: null,
      contact: bizPhone.trim() || null,
      zone: bizZone,
    });

    setSaving(false);
    if (error) {
      setFormMsg({ text: `No se pudo guardar en el mapa: ${error.message}`, isError: true });
      return;
    }

    setBizName('');
    setBizAddress('');
    setBizPhone('');
    setBizDesc('');
    setGeorefText('');
    setPickedCoords(null);
    setShowAddForm(false);
    setFormMsg({ text: '¡Tu negocio ya aparece geolocalizado en el Mapa GPS!' });
    onRefreshPosts();
  };

  const isPickActive = showAddForm || pickTarget === 'origin' || pickTarget === 'dest';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-full bg-[#16b84e] text-white flex items-center justify-center shadow-sm">
              <Navigation className="w-5 h-5 text-[#ffd62e]" />
            </span>
            <span>Mapa GPS · La Cruz, Nariño</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Restaurantes, asaderos, tiendas, supermercados, hoteles, droguerías, talleres, fábricas, plantas y rutas punto a punto en vivo.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => requestUserGps(false)}
            className="min-h-[42px] px-3.5 py-2 rounded-xl border border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/35 text-[#117a36] dark:text-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <LocateFixed className="w-4 h-4" />
            <span>Mi GPS</span>
          </button>
          {onToggleGpsVisible && (
            <button
              type="button"
              onClick={() => {
                const next = !gpsVisible;
                onToggleGpsVisible();
                if (next) {
                  notifySuccess('Visible en GPS', 'Tu puntito verde y nombre ahora aparecen para la comunidad.');
                } else {
                  notifyInfo('Oculto en GPS', 'Ya no eres visible en el mapa GPS hasta que lo reactives.');
                }
              }}
              className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
                gpsVisible
                  ? 'bg-[#16b84e] text-white border-[#16b84e]'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-300 dark:border-slate-700'
              }`}
            >
              {gpsVisible ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
              <span>{gpsVisible ? 'Visible en GPS' : 'Oculto en GPS'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setShowRoutePlanner((v) => !v);
              if (showRoutePlanner) setPickTarget('store');
            }}
            className={`min-h-[42px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 border cursor-pointer ${
              showRoutePlanner
                ? 'bg-sky-600 text-white border-sky-600'
                : 'bg-white dark:bg-[#161f27] border-sky-400 text-sky-700 dark:text-sky-300'
            }`}
          >
            <Route className="w-4 h-4" />
            <span>{showRoutePlanner ? 'Ocultar ruta' : 'Origen / Destino'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (!currentUserId || isGuest) {
                onRequireAuth();
                return;
              }
              setShowAddForm((v) => !v);
              setPickTarget('store');
              setFormMsg(null);
            }}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            {showAddForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
            <span>{showAddForm ? 'Cerrar formulario' : 'Agregar mi negocio'}</span>
          </button>
        </div>
      </div>

      {gpsStatus && (
        <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-300 bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 rounded-xl px-3.5 py-2">
          {gpsStatus}
        </p>
      )}

      {formMsg && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
            formMsg.isError
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{formMsg.text}</span>
        </div>
      )}

      {/* Route Planner (Origin -> Destination + live tracking + ETAs) */}
      {showRoutePlanner && (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-sky-400/70 p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
              <Route className="w-4 h-4 text-sky-600" />
              <span>Trazar ruta: Origen (A) → Destino (B)</span>
            </h2>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleLiveTracking}
                className={`min-h-[34px] px-3 rounded-xl text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                  trackingLive
                    ? 'bg-[#ffd62e] text-slate-950 animate-pulse'
                    : 'bg-emerald-600 hover:bg-emerald-500 text-white'
                }`}
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>{trackingLive ? 'Detener recorrido en vivo' : 'Seguir donde voy en vivo'}</span>
              </button>
              {(originPoint || destPoint) && (
                <button
                  type="button"
                  onClick={() => {
                    setOriginPoint(null);
                    setDestPoint(null);
                    setOriginGeoref('');
                    setDestGeoref('');
                    setPickTarget('store');
                  }}
                  className="min-h-[34px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-[11px] font-bold text-slate-600 dark:text-slate-300 cursor-pointer"
                >
                  Limpiar ruta
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Origin */}
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-emerald-800 dark:text-emerald-300 inline-flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-emerald-600 text-white text-[10px] inline-flex items-center justify-center font-black">
                    A
                  </span>
                  <span>Punto de Origen</span>
                </span>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => requestUserGps(true)}
                    className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold cursor-pointer"
                  >
                    Mi GPS
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPickTarget('origin');
                      setGpsStatus('Toca el mapa satelital para elegir el Punto de Origen (A).');
                    }}
                    className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                      pickTarget === 'origin'
                        ? 'bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-900 text-emerald-700 dark:text-emerald-300 border-emerald-300'
                    }`}
                  >
                    Marcar en mapa
                  </button>
                </div>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={originGeoref}
                  onChange={(e) => setOriginGeoref(e.target.value)}
                  placeholder="Punto de georreferencia (lat, lng)"
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const p = parseGeorefInput(originGeoref);
                    if (p) setOriginPoint({ ...p, label: `Origen (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})` });
                  }}
                  className="px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold cursor-pointer"
                >
                  Fijar
                </button>
              </div>
              {originPoint && (
                <p className="text-[11px] font-semibold text-emerald-800 dark:text-emerald-300 truncate">
                  {originPoint.label}
                </p>
              )}
            </div>

            {/* Destination */}
            <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/60 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-amber-800 dark:text-amber-300 inline-flex items-center gap-1.5">
                  <span className="w-5 h-5 rounded-full bg-[#ffd62e] text-slate-950 text-[10px] inline-flex items-center justify-center font-black">
                    B
                  </span>
                  <span>Punto de Destino</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPickTarget('dest');
                    setGpsStatus('Toca el mapa satelital para elegir el Punto de Destino (B).');
                  }}
                  className={`px-2 py-1 rounded-lg text-[10px] font-bold cursor-pointer border ${
                    pickTarget === 'dest'
                      ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e]'
                      : 'bg-white dark:bg-slate-900 text-amber-700 dark:text-amber-300 border-amber-300'
                  }`}
                >
                  Marcar en mapa
                </button>
              </div>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={destGeoref}
                  onChange={(e) => setDestGeoref(e.target.value)}
                  placeholder="Punto de georreferencia (lat, lng)"
                  className="flex-1 min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
                />
                <button
                  type="button"
                  onClick={() => {
                    const p = parseGeorefInput(destGeoref);
                    if (p) setDestPoint({ ...p, label: `Destino (${p.lat.toFixed(4)}, ${p.lng.toFixed(4)})` });
                  }}
                  className="px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold cursor-pointer"
                >
                  Fijar
                </button>
              </div>
              {destPoint && (
                <p className="text-[11px] font-semibold text-amber-800 dark:text-amber-300 truncate">
                  {destPoint.label}
                </p>
              )}
            </div>
          </div>

          {routeStats && destPoint && (
            <div className="rounded-2xl bg-slate-900 text-white p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-0.5">
                <p className="text-[11px] uppercase tracking-wider font-bold text-[#ffd62e]">
                  {trackingLive ? 'Distancia restante desde donde vas' : 'Distancia estimada de la ruta'}
                </p>
                <p className="font-display font-black text-xl tabular-nums">
                  {routeStats.liveKm.toFixed(2)} km
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10">
                  <Footprints className="w-4 h-4 text-[#ffd62e]" />
                  <span>A pie: ~{routeStats.walkMin} min</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10">
                  <Bike className="w-4 h-4 text-[#16b84e]" />
                  <span>Moto: ~{routeStats.motoMin} min</span>
                </span>
                <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white/10">
                  <Car className="w-4 h-4 text-sky-400" />
                  <span>Carro: ~{routeStats.carMin} min</span>
                </span>
              </div>
              <a
                href={buildGoogleMapsDirectionsUrl(destPoint.lat, destPoint.lng, 'driving')}
                target="_blank"
                rel="noreferrer"
                className="min-h-[36px] px-3.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Abrir navegación</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Add Business Geolocator Form */}
      {showAddForm && (
        <form
          onSubmit={handleCreatePin}
          className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/60 p-5 space-y-3 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#ffd62e]" />
                <span>Registrar ubicación GPS de mi negocio</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Toca el mapa satelital, escribe el punto de georreferencia o pulsa &quot;Usar mi GPS actual&quot;.
              </p>
            </div>
            <button
              type="button"
              onClick={() => requestUserGps(false)}
              className="min-h-[36px] px-3 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>Usar mi GPS actual</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              placeholder="Nombre del negocio o local *"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <select
              value={bizCategory}
              onChange={(e) => setBizCategory(e.target.value)}
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {REGISTER_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={bizZone}
              onChange={(e) => setBizZone(e.target.value)}
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {LA_CRUZ_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={bizAddress}
              onChange={(e) => setBizAddress(e.target.value)}
              placeholder="Dirección / referencia"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="tel"
              value={bizPhone}
              onChange={(e) => setBizPhone(e.target.value)}
              placeholder="WhatsApp de contacto (opcional)"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <input
              type="text"
              value={bizDesc}
              onChange={(e) => setBizDesc(e.target.value)}
              placeholder="Horario o detalle breve"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          {/* Explicit Punto de Georreferencia input */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-700 p-3 flex flex-col sm:flex-row sm:items-center gap-2">
            <label className="text-xs font-bold text-slate-700 dark:text-slate-200 whitespace-nowrap inline-flex items-center gap-1.5">
              <Compass className="w-4 h-4 text-[#16b84e]" />
              <span>Punto de georreferencia:</span>
            </label>
            <input
              type="text"
              value={georefText}
              onChange={(e) => setGeorefText(e.target.value)}
              placeholder="Ej: 1.60245, -76.97120 (o toca el mapa abajo)"
              className="flex-1 min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs font-mono"
            />
            <button
              type="button"
              onClick={applyStoreGeoref}
              className="min-h-[38px] px-4 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Ubicar punto
            </button>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-xs font-mono text-slate-600 dark:text-slate-300">
              {pickedCoords
                ? `Coordenadas fijadas: ${pickedCoords.lat.toFixed(6)}, ${pickedCoords.lng.toFixed(6)}`
                : 'Aún sin punto marcado — toca el mapa, usa GPS o ingresa georreferencia.'}
            </span>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Guardando...' : 'Publicar pin en el mapa GPS'}
            </button>
          </div>
        </form>
      )}

      {/* Interactive Satellite Map */}
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 shadow-sm space-y-3">
        <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-extrabold text-emerald-900 dark:text-emerald-200 inline-flex items-center gap-1.5">
              <Users className="w-4 h-4 text-[#16b84e]" />
              <span>Personas activas en GPS ({visibleActiveUsers.length})</span>
            </span>
            <span className="text-[11px] font-semibold text-emerald-800/80 dark:text-emerald-300/80">
              {gpsVisible ? 'Tú apareces visible con puntito verde' : 'Estás oculto del mapa'}
            </span>
          </div>
          {visibleActiveUsers.length === 0 ? (
            <p className="text-[11px] text-slate-600 dark:text-slate-400">
              No hay personas visibles en este momento. Pulsa &quot;Visible en GPS&quot; para aparecer en el mapa.
            </p>
          ) : (
            <div className="flex gap-2 overflow-x-auto pb-1">
              {visibleActiveUsers.map((u) => (
                <div
                  key={u.presenceKey}
                  className="shrink-0 flex items-center gap-2 rounded-full bg-white dark:bg-[#161f27] border border-emerald-200 dark:border-emerald-800 pl-1.5 pr-3 py-1 shadow-xs"
                >
                  <div className="relative">
                    {u.avatarUrl ? (
                      <img
                        src={u.avatarUrl}
                        alt={u.displayName}
                        referrerPolicy="no-referrer"
                        className="w-7 h-7 rounded-full object-cover border border-emerald-300"
                      />
                    ) : (
                      <div className="w-7 h-7 rounded-full bg-emerald-700 text-white text-xs font-black flex items-center justify-center">
                        {(u.displayName || 'U').slice(0, 1).toUpperCase()}
                      </div>
                    )}
                    <span className="w-2.5 h-2.5 rounded-full bg-[#16b84e] border border-white absolute -bottom-0.5 -right-0.5" />
                  </div>
                  <div className="min-w-0 leading-tight">
                    <p className="text-[11px] font-bold text-slate-900 dark:text-white truncate max-w-[120px]">
                      {u.displayName}
                    </p>
                    <p className="text-[10px] text-slate-500 truncate max-w-[120px]">
                      {u.hasRealCoords ? 'GPS en vivo' : u.zone}
                    </p>
                  </div>
                  {!isGuest && u.userId && u.userId !== currentUserId && onOpenPrivateMessage && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPrivateMessage({
                          userId: u.userId!,
                          name: u.displayName,
                          avatar: u.avatarUrl,
                          postTitle: 'Mapa GPS Vértice Vivo',
                        })
                      }
                      aria-label={`Escribir a ${u.displayName}`}
                      className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-[#16b84e] flex items-center justify-center cursor-pointer"
                    >
                      <Mail className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>

        <LaCruzGoogleMap
          items={markers}
          userPos={userPos}
          onRequestUserGps={() => requestUserGps(false)}
          pickMode={isPickActive}
          pickTarget={pickTarget}
          pickedCoords={pickedCoords}
          onPickCoords={handleMapPick}
          originPoint={originPoint}
          destPoint={destPoint}
          heightClass="h-[380px] sm:h-[460px]"
        />
      </div>

      {/* Filters */}
      <div className="space-y-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {GPS_CATEGORIES.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => setFilterCat(c.id)}
              className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                filterCat === c.id
                  ? 'bg-[#16b84e] text-white'
                  : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar restaurante, asadero, droguería, taller, fábrica, planta o conductor..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] text-sm"
          />
        </div>
      </div>

      {/* Directory List sorted by distance */}
      {filteredEntries.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-1">
          <Store className="w-7 h-7 text-[#16b84e] mx-auto" />
          <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
            No hay negocios geolocalizados en este filtro todavía
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Usa el botón &quot;Agregar mi negocio&quot; para marcar el primero en el mapa de La Cruz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {filteredEntries.map((item) => {
            const cleanPhone = (item.phone || '').replace(/[^0-9]/g, '');
            const walkMin = Math.max(1, Math.round((item.distanceKm / 4.8) * 60));
            const motoMin = Math.max(1, Math.round((item.distanceKm / 28) * 60));
            const carMin = Math.max(1, Math.round((item.distanceKm / 34) * 60));
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3 shadow-sm"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[10px] font-extrabold uppercase tracking-wide text-[#16b84e]">
                      {item.categoryLabel}
                    </span>
                    <span className="text-[11px] font-bold text-slate-500 tabular-nums inline-flex items-center gap-1">
                      <Compass className="w-3 h-3 text-[#16b84e]" />
                      {item.distanceKm.toFixed(2)} km
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectPost(item.post)}
                    className="font-display font-bold text-base text-slate-900 dark:text-white hover:text-[#16b84e] text-left cursor-pointer"
                  >
                    {item.title}
                  </button>
                  <p className="text-xs text-slate-500 dark:text-slate-400">{item.address || item.zone}</p>
                  <div className="flex flex-wrap gap-2 text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    <span className="inline-flex items-center gap-0.5"><Footprints className="w-3 h-3" /> {walkMin}m</span>
                    <span className="inline-flex items-center gap-0.5"><Bike className="w-3 h-3" /> {motoMin}m</span>
                    <span className="inline-flex items-center gap-0.5"><Car className="w-3 h-3" /> {carMin}m</span>
                  </div>
                </div>

                <div className="flex flex-wrap gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => {
                      setShowRoutePlanner(true);
                      if (!originPoint && userPos) {
                        setOriginPoint({ ...userPos, label: 'Mi ubicación GPS' });
                        setOriginGeoref(`${userPos.lat.toFixed(6)}, ${userPos.lng.toFixed(6)}`);
                      } else if (!originPoint) {
                        setOriginPoint({ ...LA_CRUZ_DEFAULT, label: 'Parque Principal La Cruz' });
                        setOriginGeoref(`${LA_CRUZ_DEFAULT.lat.toFixed(6)}, ${LA_CRUZ_DEFAULT.lng.toFixed(6)}`);
                      }
                      setDestPoint({ lat: item.lat, lng: item.lng, label: item.title });
                      setDestGeoref(`${item.lat.toFixed(6)}, ${item.lng.toFixed(6)}`);
                      setGpsStatus(`Ruta trazada hacia ${item.title}.`);
                      window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                    className="min-h-[32px] px-2.5 rounded-xl bg-sky-600 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Flag className="w-3 h-3" />
                    <span>Destino</span>
                  </button>
                  <a
                    href={buildGoogleMapsDirectionsUrl(item.lat, item.lng, 'walking')}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[32px] px-2.5 rounded-xl bg-[#16b84e] text-white text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <Navigation className="w-3 h-3" />
                    <span>Ruta</span>
                  </a>
                  <a
                    href={buildGoogleEarthUrl(item.lat, item.lng)}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[32px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>Earth</span>
                  </a>
                  {!isGuest && cleanPhone && (
                    <a
                      href={`https://wa.me/57${cleanPhone}?text=${encodeURIComponent(
                        `Hola ${item.title}, te encontré en el Mapa GPS de Vértice Vivo.`
                      )}`}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[32px] px-2.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3 h-3" />
                      <span>WhatsApp</span>
                    </a>
                  )}
                  {!isGuest && item.post.owner_id && item.post.owner_id !== currentUserId && onOpenPrivateMessage && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPrivateMessage({
                          userId: item.post.owner_id!,
                          name: item.post.meta.authorName || item.title,
                          avatar: item.post.meta.authorAvatar || null,
                          postId: item.post.id,
                          postTitle: item.title,
                        })
                      }
                      className="min-h-[32px] px-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3 h-3" />
                      <span>Mensaje</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
