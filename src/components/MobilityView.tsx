import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bike,
  Car,
  CheckCircle2,
  Compass,
  FileCheck,
  Heart,
  Inbox,
  Loader2,
  LocateFixed,
  Mail,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Radio,
  Send,
  ShieldCheck,
  Star,
  Trophy,
  Truck,
  Upload,
  UserCheck,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { uploadMediaFile } from '../lib/media';
import { encodeDirectMessageNotes, ParsedDirectMessage } from '../lib/messages';
import { encodePostDescription, formatCOP, publishPostDirectly } from '../lib/postMeta';
import { supabase } from '../lib/supabase';
import { DriverVehicleClass, DriverWorkStatus, ParsedPost, ProfileRecord } from '../types';
import { DRIVER_STATUS_META } from './DeliveryPickerModal';
import {
  buildGoogleEarthUrl,
  LaCruzGoogleMap,
  MapMarkerItem,
} from './LaCruzGoogleMap';

interface MobilityViewProps {
  initialTab?: 'mototaxi' | 'domicilios';
  posts: ParsedPost[];
  myPosts?: ParsedPost[];
  directMessages?: ParsedDirectMessage[];
  favorites?: string[];
  postRatings?: Record<string, { avg: number; count: number }>;
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  onToggleFavorite?: (postId: string) => void;
  onRefreshPosts: () => void;
  onRefreshMessages?: () => Promise<void> | void;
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

type MobilitySubTab = 'pedir' | 'conductor' | 'gps' | 'domicilios' | 'ranking';

const DRIVER_AWARD_GOAL = 50;

const VEHICLE_CLASSES: DriverVehicleClass[] = [
  'Mototaxi',
  'Automóvil Mazda',
  'Camioneta',
  'Piaggio',
  'Camión',
];

const MOBILITY_MODALITIES = [
  'Mandados',
  'Transporte de personas',
  'Transporte de objetos',
  'Transporte de carga',
  'Viajes externos del municipio',
  'Ir a recoger personas',
] as const;

const DRIVER_DOC_SLOTS: Array<{
  key: 'cedula' | 'pase' | 'tarjetaPropiedad' | 'seguro' | 'tecnomecanica' | 'vehiculo' | 'tarifaFoto';
  label: string;
  required?: boolean;
}> = [
  { key: 'cedula', label: 'Foto de la Cédula (Obligatorio)', required: true },
  { key: 'pase', label: 'Foto del Pase / Licencia (Obligatorio)', required: true },
  { key: 'tarjetaPropiedad', label: 'Foto Tarjeta de Propiedad (Obligatorio)', required: true },
  { key: 'vehiculo', label: 'Foto de la Moto / Carro / Camioneta (Obligatorio)', required: true },
  { key: 'seguro', label: 'Foto del Seguro / SOAT (Opcional)', required: false },
  { key: 'tecnomecanica', label: 'Foto Tecnomecánica (Opcional)', required: false },
  { key: 'tarifaFoto', label: 'Foto valor / tabla de viajes (Opcional)', required: false },
];

interface LiveGpsBeacon {
  driverId: string;
  driverName: string;
  vehicleType: string;
  lat: number;
  lng: number;
  accuracy: number;
  speedKmh: number | null;
  updatedAt: number;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const MobilityView: React.FC<MobilityViewProps> = ({
  initialTab = 'mototaxi',
  posts,
  myPosts = [],
  directMessages = [],
  favorites = [],
  postRatings = {},
  currentUserId,
  profile,
  isGuest,
  onToggleFavorite,
  onRefreshPosts,
  onRefreshMessages,
  onSelectPost,
  onRequireAuth,
  onOpenPrivateMessage,
}) => {
  const [subTab, setSubTab] = useState<MobilitySubTab>(
    initialTab === 'domicilios' ? 'domicilios' : 'pedir'
  );

  // Sync if outer navigation switches directly between Mototaxi and Domicilios
  useEffect(() => {
    setSubTab(initialTab === 'domicilios' ? 'domicilios' : 'pedir');
  }, [initialTab]);

  // 1. Pedir viaje / servicio state
  const [reqVehicle, setReqVehicle] = useState<DriverVehicleClass | 'Cualquiera'>('Mototaxi');
  const [reqScope, setReqScope] = useState<'Municipal' | 'Departamental'>('Municipal');
  const [reqModality, setReqModality] = useState<string>(MOBILITY_MODALITIES[1]);
  const [originZone, setOriginZone] = useState<string>(LA_CRUZ_ZONES[0]);
  const [destination, setDestination] = useState('');
  const [offeredFare, setOfferedFare] = useState('5000');
  const [reqDetails, setReqDetails] = useState('');
  const [contactPhone, setContactPhone] = useState(profile?.phone || '');
  const [submittingReq, setSubmittingReq] = useState(false);
  const [reqFeedback, setReqFeedback] = useState<string | null>(null);

  // 2. Soy Conductor (Rappi-style verification registration)
  const [drvVehicle, setDrvVehicle] = useState<DriverVehicleClass>('Mototaxi');
  const [drvScope, setDrvScope] = useState<
    'Municipal' | 'Departamental' | 'Municipal y Departamental'
  >('Municipal');
  const [drvModalities, setDrvModalities] = useState<string[]>([
    'Mandados',
    'Transporte de personas',
  ]);
  const [drvRate, setDrvRate] = useState('5000');
  const [drvPlate, setDrvPlate] = useState('');
  const [drvZone, setDrvZone] = useState<string>(profile?.zone || LA_CRUZ_ZONES[0]);
  const [drvPhone, setDrvPhone] = useState(profile?.phone || '');
  const [drvNotes, setDrvNotes] = useState('');
  const [drvDocs, setDrvDocs] = useState<Record<string, string>>({});
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [savingDriver, setSavingDriver] = useState(false);
  const [driverMsg, setDriverMsg] = useState<string | null>(null);

  // 3. Live GPS Tracking (Real navigator.geolocation + Supabase Realtime)
  const [liveBeacons, setLiveBeacons] = useState<Record<string, LiveGpsBeacon>>({});
  const [driverGpsActive, setDriverGpsActive] = useState(false);
  const [clientPos, setClientPos] = useState<{ lat: number; lng: number; acc: number } | null>(null);
  const [gpsStatusMsg, setGpsStatusMsg] = useState<string | null>(null);
  const driverWatchIdRef = useRef<number | null>(null);
  const clientWatchIdRef = useRef<number | null>(null);
  const gpsChannelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  // 4. Domicilios assignment + inbox state
  const [filterVehicleDom, setFilterVehicleDom] = useState<DriverVehicleClass | 'Todos'>('Todos');
  const [selectedDriver, setSelectedDriver] = useState<ParsedPost | null>(null);
  const [domModality, setDomModality] = useState<string>('Mandados');
  const [domPickup, setDomPickup] = useState<string>(LA_CRUZ_ZONES[0]);
  const [domDelivery, setDomDelivery] = useState('');
  const [domTaskDesc, setDomTaskDesc] = useState('');
  const [domOfferValue, setDomOfferValue] = useState('6000');
  const [sendingDomicilio, setSendingDomicilio] = useState(false);
  const [domFeedback, setDomFeedback] = useState<string | null>(null);
  const [liveDomAlert, setLiveDomAlert] = useState<string | null>(null);
  const [acceptingDealId, setAcceptingDealId] = useState<string | null>(null);
  const [recordingRideId, setRecordingRideId] = useState<string | null>(null);
  const [rankingFeedback, setRankingFeedback] = useState<string | null>(null);
  const [drvBaseCoords, setDrvBaseCoords] = useState<{ lat: number; lng: number } | null>(null);

  useEffect(() => {
    if (profile?.phone && !contactPhone) setContactPhone(profile.phone);
    if (profile?.phone && !drvPhone) setDrvPhone(profile.phone);
  }, [contactPhone, drvPhone, profile?.phone]);

  // Registered Drivers list (strictly drivers registered inside Mototaxis platform)
  const registeredDrivers = useMemo(() => {
    const merged = [...posts, ...myPosts];
    const seenOwnerOrId = new Set<string>();
    return merged.filter((p) => {
      if (p.category !== 'mototaxi' || !p.meta.driverProfile) return false;
      const key = p.owner_id || p.id;
      if (seenOwnerOrId.has(key)) return false;
      seenOwnerOrId.add(key);
      return true;
    });
  }, [myPosts, posts]);

  const myDriverProfilePost = useMemo(
    () =>
      currentUserId
        ? registeredDrivers.find((d) => d.owner_id === currentUserId) || null
        : null,
    [currentUserId, registeredDrivers]
  );

  // Domicilios inbox messages for the logged-in user/driver
  const domiciliosInbox = useMemo(() => {
    return directMessages.filter(
      (m) =>
        (m.postTitle && m.postTitle.toLowerCase().includes('domicilio')) ||
        m.text.includes('[DOMICILIO]')
    );
  }, [directMessages]);

  // Connect Supabase Realtime channel for GPS & instant Domicilio notifications
  useEffect(() => {
    const channel = supabase.channel('vv:gps:mobility', {
      config: { broadcast: { self: true } },
    });

    channel
      .on('broadcast', { event: 'gps:update' }, ({ payload }) => {
        const b = payload as LiveGpsBeacon | undefined;
        if (b && b.driverId && typeof b.lat === 'number' && typeof b.lng === 'number') {
          setLiveBeacons((prev) => ({ ...prev, [b.driverId]: b }));
        }
      })
      .on('broadcast', { event: 'gps:stop' }, ({ payload }) => {
        const p = payload as { driverId?: string } | undefined;
        if (p?.driverId) {
          setLiveBeacons((prev) => {
            const copy = { ...prev };
            delete copy[p.driverId!];
            return copy;
          });
        }
      })
      .on('broadcast', { event: 'domicilio:new' }, ({ payload }) => {
        const p = payload as {
          targetDriverId?: string;
          clientName?: string;
          summary?: string;
        };
        if (p?.targetDriverId && p.targetDriverId === currentUserId) {
          setLiveDomAlert(
            `¡Nuevo domicilio asignado por ${p.clientName || 'un cliente'}! ${p.summary || ''}`
          );
          if (onRefreshMessages) onRefreshMessages();
        }
      })
      .subscribe();

    gpsChannelRef.current = channel;
    return () => {
      if (driverWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(driverWatchIdRef.current);
      }
      if (clientWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(clientWatchIdRef.current);
      }
      supabase.removeChannel(channel);
      gpsChannelRef.current = null;
    };
  }, [currentUserId, onRefreshMessages]);

  // Start / stop real Driver GPS broadcast
  const toggleDriverGps = () => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (driverGpsActive) {
      if (driverWatchIdRef.current !== null && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(driverWatchIdRef.current);
        driverWatchIdRef.current = null;
      }
      setDriverGpsActive(false);
      setGpsStatusMsg('Transmisión GPS detenida.');
      gpsChannelRef.current?.send({
        type: 'broadcast',
        event: 'gps:stop',
        payload: { driverId: currentUserId },
      });
      return;
    }

    if (!('geolocation' in navigator)) {
      setGpsStatusMsg('Tu navegador o dispositivo no soporta geolocalización GPS.');
      return;
    }

    setGpsStatusMsg('Solicitando permiso GPS del dispositivo...');
    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        const beacon: LiveGpsBeacon = {
          driverId: currentUserId,
          driverName: profile?.display_name || 'Conductor La Cruz',
          vehicleType:
            myDriverProfilePost?.meta.driverProfile?.vehicleType || drvVehicle || 'Mototaxi',
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          accuracy: Math.round(pos.coords.accuracy || 15),
          speedKmh:
            typeof pos.coords.speed === 'number' && pos.coords.speed >= 0
              ? Math.round(pos.coords.speed * 3.6)
              : null,
          updatedAt: Date.now(),
        };
        setLiveBeacons((prev) => ({ ...prev, [currentUserId]: beacon }));
        setDriverGpsActive(true);
        setGpsStatusMsg(
          `GPS en vivo activo (${beacon.lat.toFixed(5)}, ${beacon.lng.toFixed(5)} · ±${beacon.accuracy} m).`
        );
        gpsChannelRef.current?.send({
          type: 'broadcast',
          event: 'gps:update',
          payload: beacon,
        });
      },
      (err) => {
        setDriverGpsActive(false);
        setGpsStatusMsg(`No se pudo leer tu GPS: ${err.message}. Activa la ubicación del teléfono.`);
      },
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 15000 }
    );
    driverWatchIdRef.current = watchId;
  };

  // Client device GPS for live distance & ETA
  const locateClientGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatusMsg('Tu navegador no admite GPS.');
      return;
    }
    setGpsStatusMsg('Ubicando tu punto GPS actual...');
    const wid = navigator.geolocation.watchPosition(
      (pos) => {
        setClientPos({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
          acc: Math.round(pos.coords.accuracy || 20),
        });
        setGpsStatusMsg('Tu ubicación GPS está sincronizada para medir distancia real.');
      },
      (err) => {
        setGpsStatusMsg(`Permiso de ubicación requerido: ${err.message}`);
      },
      { enableHighAccuracy: true, maximumAge: 8000, timeout: 15000 }
    );
    clientWatchIdRef.current = wid;
  };

  const handleUploadDriverDoc = async (
    slotKey: string,
    file: File | undefined
  ) => {
    if (!file) return;
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setUploadingSlot(slotKey);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
    setUploadingSlot(null);
    if (error || !url) {
      setDriverMsg(error || 'Error subiendo documento.');
      return;
    }
    setDrvDocs((prev) => ({ ...prev, [slotKey]: url }));
  };

  const toggleModality = (mod: string) => {
    setDrvModalities((prev) =>
      prev.includes(mod) ? prev.filter((m) => m !== mod) : [...prev, mod]
    );
  };

  const handleRegisterDriver = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (drvModalities.length === 0) {
      setDriverMsg('Selecciona al menos una modalidad de servicio.');
      return;
    }
    if (!drvPhone.trim()) {
      setDriverMsg('Ingresa tu número de celular.');
      return;
    }
    const missingDocs = DRIVER_DOC_SLOTS.filter((s) => s.required && !drvDocs[s.key]);
    if (missingDocs.length > 0) {
      setDriverMsg(
        `Debes subir los documentos obligatorios (faltan: ${missingDocs
          .map((d) => d.label.replace(' (Obligatorio)', ''))
          .join(', ')}). SOAT y tecnomecánica son opcionales.`
      );
      return;
    }

    setSavingDriver(true);
    setDriverMsg(null);

    const orderedImgs = DRIVER_DOC_SLOTS.map((s) => drvDocs[s.key]).filter(Boolean);
    const orderedLabels = DRIVER_DOC_SLOTS.map((s) => s.label);

    const title = `${drvVehicle} · ${profile?.display_name || 'Conductor'} (${drvScope})`;
    const desc =
      drvNotes.trim() ||
      `Conductor verificado en ${drvVehicle} con alcance ${drvScope}. Servicios: ${drvModalities.join(', ')}.`;

    const encoded = encodePostDescription(desc, {
      intent: 'servicio',
      authorName: profile?.display_name || 'Conductor',
      authorAvatar: profile?.avatar_url || undefined,
      driverStatus: 'activo',
      driverLat: drvBaseCoords?.lat,
      driverLng: drvBaseCoords?.lng,
      images: [drvDocs.vehiculo, ...orderedImgs.filter((u) => u !== drvDocs.vehiculo)].slice(0, 8),
      imageLabels: ['Foto del vehículo', ...orderedLabels].slice(0, 8),
      driverProfile: {
        vehicleType: drvVehicle,
        scope: drvScope,
        modalities: drvModalities,
        baseRate: drvRate.trim() || '5000',
        plate: drvPlate.trim() || undefined,
        docs: {
          cedula: drvDocs.cedula,
          pase: drvDocs.pase,
          tarjetaPropiedad: drvDocs.tarjetaPropiedad,
          seguro: drvDocs.seguro,
          tecnomecanica: drvDocs.tecnomecanica,
          vehiculo: drvDocs.vehiculo,
          tarifaFoto: drvDocs.tarifaFoto,
        },
      },
      specs: {
        Vehículo: drvVehicle,
        Alcance: drvScope,
        Modalidades: drvModalities.join(', '),
        'Tarifa base': formatCOP(drvRate),
        ...(drvPlate.trim() ? { Placa: drvPlate.trim().toUpperCase() } : {}),
        Documentación: `${DRIVER_DOC_SLOTS.filter((s) => Boolean(drvDocs[s.key])).length}/7 documentos adjuntos`,
      },
    });

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'mototaxi',
      title: title.slice(0, 120),
      description: encoded,
      price: drvRate.trim() || '5000',
      contact: drvPhone.trim(),
      zone: drvZone,
    });

    setSavingDriver(false);
    if (error) {
      setDriverMsg(`No se pudo registrar tu vehículo: ${error.message}`);
      return;
    }

    setDriverMsg(
      '¡Registro publicado! Ya apareces disponible en Mototaxis y Domicilios con tus documentos cargados.'
    );
    onRefreshPosts();
  };

  const handleRequestRideSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!destination.trim() || !contactPhone.trim()) {
      setReqFeedback('Indica el destino y tu celular de contacto.');
      return;
    }

    setSubmittingReq(true);
    setReqFeedback(null);

    const title = `Solicitud ${reqVehicle} · ${reqModality}: ${originZone} → ${destination.trim()}`;
    const encoded = encodePostDescription(
      reqDetails.trim() ||
        `Servicio ${reqScope} (${reqModality}) en ${reqVehicle} desde ${originZone} hasta ${destination.trim()}.`,
      {
        intent: 'servicio',
        authorName: profile?.display_name || 'Cliente',
        authorAvatar: profile?.avatar_url || undefined,
        specs: {
          Vehículo: reqVehicle,
          Alcance: reqScope,
          Modalidad: reqModality,
          Origen: originZone,
          Destino: destination.trim(),
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'mototaxi',
      title: title.slice(0, 120),
      description: encoded,
      price: offeredFare || '5000',
      contact: contactPhone.trim(),
      zone: originZone,
    });

    setSubmittingReq(false);
    if (error) {
      setReqFeedback(`Error enviando solicitud: ${error.message}`);
      return;
    }

    setDestination('');
    setReqDetails('');
    setReqFeedback('Solicitud publicada. También puedes asignar un domicilio directo a cualquier conductor en la pestaña "Domicilios".');
    onRefreshPosts();
  };

  const handleAssignDomicilio = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!selectedDriver || !selectedDriver.owner_id) {
      setDomFeedback('Selecciona un conductor registrado para asignar el domicilio.');
      return;
    }
    if (!domDelivery.trim() || !domTaskDesc.trim()) {
      setDomFeedback('Describe el mandado y el punto de entrega.');
      return;
    }

    setSendingDomicilio(true);
    setDomFeedback(null);

    const driverName = selectedDriver.meta.authorName || selectedDriver.title;
    const summaryText = `[DOMICILIO] Modalidad: ${domModality} | Recoger en: ${domPickup} | Entregar en: ${domDelivery.trim()} | Mandado: ${domTaskDesc.trim()} | Oferta: ${formatCOP(domOfferValue)}`;

    const encodedNotes = encodeDirectMessageNotes({
      senderId: currentUserId,
      senderName: profile?.display_name || 'Cliente',
      senderAvatar: profile?.avatar_url,
      recipientName: driverName,
      postTitle: `Domicilio asignado (${selectedDriver.meta.driverProfile?.vehicleType || 'Mototaxi'})`,
      text: summaryText,
    });

    const { error } = await supabase.from('deals').insert({
      post_id: selectedDriver.id,
      buyer_id: currentUserId,
      seller_id: selectedDriver.owner_id,
      agreed_value: Number(domOfferValue.replace(/[^0-9]/g, '')) || 5000,
      category: 'mensaje',
      status: 'reported',
      notes: encodedNotes,
    });

    setSendingDomicilio(false);
    if (error) {
      setDomFeedback(`Error enviando domicilio a bandeja: ${error.message}`);
      return;
    }

    gpsChannelRef.current?.send({
      type: 'broadcast',
      event: 'domicilio:new',
      payload: {
        targetDriverId: selectedDriver.owner_id,
        clientName: profile?.display_name || 'Cliente',
        summary: `${domModality}: ${domPickup} → ${domDelivery.trim()}`,
      },
    });

    setDomDelivery('');
    setDomTaskDesc('');
    setDomFeedback(
      `¡Domicilio asignado a ${driverName}! Llegó directo a su bandeja de mensajes de domicilios.`
    );
    if (onRefreshMessages) await onRefreshMessages();
  };

  const handleUpdateDriverStatus = async (nextStatus: DriverWorkStatus) => {
    if (!myDriverProfilePost || !currentUserId) return;
    const updatedDesc = encodePostDescription(myDriverProfilePost.cleanDescription, {
      ...myDriverProfilePost.meta,
      driverStatus: nextStatus,
    });
    const { error } = await supabase
      .from('posts')
      .update({ description: updatedDesc, updated_at: new Date().toISOString() })
      .eq('id', myDriverProfilePost.id);
    if (!error) {
      setDriverMsg(`Tu estado ahora es: ${DRIVER_STATUS_META[nextStatus].label}`);
      onRefreshPosts();
    }
  };

  const handleConfirmDomicilioInbox = async (dealId: string) => {
    setAcceptingDealId(dealId);
    // Single-confirmation lock: verify nobody else confirmed it already
    const { data: currentRow } = await supabase
      .from('deals')
      .select('status')
      .eq('id', dealId)
      .single();
    if (currentRow && (currentRow.status === 'confirmed' || currentRow.status === 'completed')) {
      setAcceptingDealId(null);
      setDomFeedback('Otro conductor ya confirmó este domicilio. Solo se acepta una confirmación.');
      if (onRefreshMessages) await onRefreshMessages();
      return;
    }
    const { error } = await supabase
      .from('deals')
      .update({ status: 'confirmed' })
      .eq('id', dealId)
      .eq('status', 'reported');
    setAcceptingDealId(null);
    if (error) {
      setDomFeedback(`No se pudo confirmar: ${error.message}`);
    } else {
      setDomFeedback('¡Domicilio confirmado! Quedó bloqueado exclusivamente para ti.');
    }
    if (onRefreshMessages) await onRefreshMessages();
  };

  const handleRecordCompletedRide = async (drv: ParsedPost) => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (drv.owner_id !== currentUserId) return;

    setRecordingRideId(drv.id);
    setRankingFeedback(null);
    const nextRides = (drv.meta.completedRides || 0) + 1;
    const updatedDesc = encodePostDescription(drv.cleanDescription, {
      ...drv.meta,
      completedRides: nextRides,
    });

    const { error } = await supabase
      .from('posts')
      .update({
        description: updatedDesc,
        updated_at: new Date().toISOString(),
      })
      .eq('id', drv.id);

    if (error) {
      setRecordingRideId(null);
      setRankingFeedback(`No se pudo registrar la carrera: ${error.message}`);
      return;
    }

    const numericFare = Number((drv.meta.driverProfile?.baseRate || drv.price || '5000').replace(/[^0-9]/g, '')) || 5000;
    await supabase.from('deals').insert({
      post_id: drv.id,
      buyer_id: currentUserId,
      seller_id: currentUserId,
      agreed_value: numericFare,
      category: 'carrera_completada',
      status: 'completed',
      notes: `Carrera #${nextRides} completada por ${drv.meta.authorName || drv.title}`,
    });

    setRecordingRideId(null);
    const pct = Math.min(100, Math.round((nextRides / DRIVER_AWARD_GOAL) * 100));
    setRankingFeedback(
      `¡Carrera #${nextRides} sumada al ranking! Llevas ${pct}% hacia la meta de premiación.`
    );
    onRefreshPosts();
  };

  const driverRanking = useMemo(() => {
    return [...registeredDrivers]
      .map((drv) => {
        const rides = drv.meta.completedRides || 0;
        const rating = postRatings[drv.id] || { avg: 0, count: 0 };
        const isFav = favorites.includes(drv.id);
        const pct = Math.min(100, Math.round((rides / DRIVER_AWARD_GOAL) * 100));
        return {
          drv,
          rides,
          ratingAvg: rating.avg,
          ratingCount: rating.count,
          isFav,
          pct,
          awardReady: pct >= 100,
        };
      })
      .sort((a, b) => {
        if (b.rides !== a.rides) return b.rides - a.rides;
        if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
        return (b.isFav ? 1 : 0) - (a.isFav ? 1 : 0);
      });
  }, [favorites, postRatings, registeredDrivers]);

  const matchingRequestDrivers = useMemo(() => {
    return registeredDrivers.filter((d) => {
      const dp = d.meta.driverProfile;
      if (!dp) return false;
      const vehOk = reqVehicle === 'Cualquiera' || dp.vehicleType === reqVehicle;
      const scopeOk = dp.scope === 'Municipal y Departamental' || dp.scope === reqScope;
      return vehOk && scopeOk;
    });
  }, [registeredDrivers, reqScope, reqVehicle]);

  const filteredDomDrivers = useMemo(() => {
    if (filterVehicleDom === 'Todos') return registeredDrivers;
    return registeredDrivers.filter(
      (d) => d.meta.driverProfile?.vehicleType === filterVehicleDom
    );
  }, [filterVehicleDom, registeredDrivers]);

  const activeBeaconList = useMemo(() => {
    const now = Date.now();
    return Object.values(liveBeacons).filter((b) => now - b.updatedAt < 180000);
  }, [liveBeacons]);

  const renderVehicleIcon = (v: string) => {
    if (v === 'Mototaxi') return <Bike className="w-4 h-4 text-[#16b84e]" />;
    if (v === 'Camión' || v === 'Camioneta') return <Truck className="w-4 h-4 text-amber-500" />;
    return <Car className="w-4 h-4 text-sky-500" />;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Bike className="w-6 h-6 text-[#16b84e]" />
            <span>Mototaxis, Vehículos, GPS y Domicilios</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Subplataforma con conductores verificados (Mototaxi, Mazda, Camioneta, Piaggio, Camión), rastreo GPS en vivo y bandeja de domicilios.
          </p>
        </div>

        {/* Driver Quick GPS Toggle if user is registered or wants to share GPS */}
        {!isGuest && (
          <button
            type="button"
            onClick={toggleDriverGps}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-2 cursor-pointer transition-colors ${
              driverGpsActive
                ? 'bg-[#ffd62e] text-slate-950'
                : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
            }`}
          >
            <Radio className={`w-4 h-4 ${driverGpsActive ? 'animate-pulse' : ''}`} />
            <span>{driverGpsActive ? 'detener mi gps en vivo' : 'activar mi gps conductor'}</span>
          </button>
        )}
      </div>

      {liveDomAlert && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-300 dark:border-emerald-700 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center justify-between gap-3">
          <span>{liveDomAlert}</span>
          <button
            type="button"
            onClick={() => {
              setLiveDomAlert(null);
              setSubTab('domicilios');
            }}
            className="px-3 py-1 rounded-lg bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
          >
            ver bandeja
          </button>
        </div>
      )}

      {/* 3 Independent Special Action Buttons */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {/* Pedir viajes */}
        <button
          type="button"
          onClick={() => setSubTab('pedir')}
          className={`group relative overflow-hidden rounded-3xl p-4 sm:p-5 text-left transition-all cursor-pointer border-2 shadow-sm hover:shadow-lg hover:-translate-y-0.5 ${
            subTab === 'pedir'
              ? 'bg-gradient-to-br from-[#16b84e] to-[#0f7d35] text-white border-[#16b84e] ring-4 ring-emerald-500/20'
              : 'bg-white dark:bg-[#161f27] text-slate-900 dark:text-white border-emerald-200 dark:border-emerald-800/70 hover:border-[#16b84e]'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                subTab === 'pedir'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-50 dark:bg-emerald-950/60 text-[#16b84e]'
              }`}
            >
              <Navigation className="w-6 h-6" />
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                subTab === 'pedir'
                  ? 'bg-white/20 text-white'
                  : 'bg-emerald-100 dark:bg-emerald-900/50 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              Rápido
            </span>
          </div>
          <h2 className="font-display font-extrabold text-base sm:text-lg mt-3">
            Pedir viajes
          </h2>
          <p
            className={`text-xs mt-1 leading-relaxed ${
              subTab === 'pedir' ? 'text-emerald-50' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Pide mototaxi, carro, camioneta o envío desde tu ubicación.
          </p>
        </button>

        {/* Domicilios */}
        <button
          type="button"
          onClick={() => setSubTab('domicilios')}
          className={`group relative overflow-hidden rounded-3xl p-4 sm:p-5 text-left transition-all cursor-pointer border-2 shadow-sm hover:shadow-lg hover:-translate-y-0.5 ${
            subTab === 'domicilios'
              ? 'bg-gradient-to-br from-amber-500 to-orange-600 text-white border-amber-500 ring-4 ring-amber-500/20'
              : 'bg-white dark:bg-[#161f27] text-slate-900 dark:text-white border-amber-200 dark:border-amber-800/70 hover:border-amber-500'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                subTab === 'domicilios'
                  ? 'bg-white/20 text-white'
                  : 'bg-amber-50 dark:bg-amber-950/60 text-amber-600 dark:text-amber-400'
              }`}
            >
              <Package className="w-6 h-6" />
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider tabular-nums ${
                subTab === 'domicilios'
                  ? 'bg-white/25 text-white'
                  : 'bg-amber-100 dark:bg-amber-900/50 text-amber-900 dark:text-amber-200'
              }`}
            >
              {domiciliosInbox.filter((m) => currentUserId && m.isUnreadFor(currentUserId)).length} nuevos
            </span>
          </div>
          <h2 className="font-display font-extrabold text-base sm:text-lg mt-3">
            Domicilios
          </h2>
          <p
            className={`text-xs mt-1 leading-relaxed ${
              subTab === 'domicilios' ? 'text-amber-50' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Bandeja en vivo de mandados, compras y entregas del Centro Comercial.
          </p>
        </button>

        {/* Registro de conductor */}
        <button
          type="button"
          onClick={() => setSubTab('conductor')}
          className={`group relative overflow-hidden rounded-3xl p-4 sm:p-5 text-left transition-all cursor-pointer border-2 shadow-sm hover:shadow-lg hover:-translate-y-0.5 ${
            subTab === 'conductor'
              ? 'bg-gradient-to-br from-sky-600 to-indigo-700 text-white border-sky-500 ring-4 ring-sky-500/20'
              : 'bg-white dark:bg-[#161f27] text-slate-900 dark:text-white border-sky-200 dark:border-sky-800/70 hover:border-sky-500'
          }`}
        >
          <div className="flex items-start justify-between gap-3">
            <div
              className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition-transform group-hover:scale-105 ${
                subTab === 'conductor'
                  ? 'bg-white/20 text-white'
                  : 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400'
              }`}
            >
              <UserCheck className="w-6 h-6" />
            </div>
            <span
              className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider ${
                subTab === 'conductor'
                  ? 'bg-white/20 text-white'
                  : 'bg-sky-100 dark:bg-sky-900/50 text-sky-800 dark:text-sky-200'
              }`}
            >
              7 fotos
            </span>
          </div>
          <h2 className="font-display font-extrabold text-base sm:text-lg mt-3">
            Registro de conductor
          </h2>
          <p
            className={`text-xs mt-1 leading-relaxed ${
              subTab === 'conductor' ? 'text-sky-50' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            Inscribe tu moto, carro o camioneta y recibe carreras verificadas.
          </p>
        </button>
      </div>

      {/* Secondary Quick Access: GPS en vivo & Ranking */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubTab('gps')}
          className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 border cursor-pointer transition-all whitespace-nowrap ${
            subTab === 'gps'
              ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent shadow-sm'
              : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-[#16b84e]'
          }`}
        >
          <Radio className={`w-4 h-4 ${activeBeaconList.length > 0 ? 'text-[#16b84e] animate-pulse' : ''}`} />
          <span>GPS en vivo ({activeBeaconList.length})</span>
        </button>
        <button
          type="button"
          onClick={() => setSubTab('ranking')}
          className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-extrabold inline-flex items-center gap-2 border cursor-pointer transition-all whitespace-nowrap ${
            subTab === 'ranking'
              ? 'bg-[#ffd62e] text-slate-950 border-amber-400 shadow-sm'
              : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:border-amber-400'
          }`}
        >
          <Trophy className="w-4 h-4 text-amber-500" />
          <span>Ranking y premios</span>
        </button>
      </div>

      {/* TAB 1: PEDIR VIAJE / ENVIO */}
      {subTab === 'pedir' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {isGuest ? (
            <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-3 shadow-sm">
              <Navigation className="w-10 h-10 text-[#16b84e] mx-auto" />
              <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
                Solicitar viaje o servicio · Solo usuarios registrados
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
                En modo invitado puedes observar los conductores verificados sin tarifas ni enlaces. Inicia sesión para pedir un vehículo o ver precios.
              </p>
              <button
                type="button"
                onClick={onRequireAuth}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
              >
                iniciar sesión
              </button>
            </div>
          ) : (
          <form
            onSubmit={handleRequestRideSubmit}
            className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
          >
            <h2 className="font-display font-bold text-base">
              Solicitar vehículo o mandado en La Cruz / Nariño
            </h2>

            {/* Vehicle Class Selector */}
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Clasificación del vehículo
              </label>
              <div className="flex flex-wrap gap-1.5">
                {(['Cualquiera', ...VEHICLE_CLASSES] as const).map((vc) => (
                  <button
                    key={vc}
                    type="button"
                    onClick={() => setReqVehicle(vc)}
                    className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                      reqVehicle === vc
                        ? 'bg-[#16b84e] border-[#16b84e] text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {vc !== 'Cualquiera' && renderVehicleIcon(vc)}
                    <span>{vc}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Scope & Modality */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Alcance del viaje
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['Municipal', 'Departamental'] as const).map((sc) => (
                    <button
                      key={sc}
                      type="button"
                      onClick={() => setReqScope(sc)}
                      className={`min-h-[42px] rounded-xl border text-xs font-bold cursor-pointer ${
                        reqScope === sc
                          ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-slate-900'
                          : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                      }`}
                    >
                      {sc}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Modalidad
                </label>
                <select
                  value={reqModality}
                  onChange={(e) => setReqModality(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
                >
                  {MOBILITY_MODALITIES.map((mod) => (
                    <option key={mod} value={mod}>
                      {mod}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Ubicación de recogida
                </label>
                <select
                  value={originZone}
                  onChange={(e) => setOriginZone(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  {LA_CRUZ_ZONES.map((z) => (
                    <option key={z} value={z}>
                      {z}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Destino exacto *
                </label>
                <input
                  type="text"
                  required
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Barrio, vereda o municipio (ej. Pasto, San Pablo)"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Tarifa ofrecida (COP)
                </label>
                <input
                  type="number"
                  value={offeredFare}
                  onChange={(e) => setOfferedFare(e.target.value)}
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Tu celular *
                </label>
                <input
                  type="tel"
                  required
                  value={contactPhone}
                  onChange={(e) => setContactPhone(e.target.value)}
                  placeholder="Ej: 300 000 0000"
                  className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                />
              </div>
            </div>

            <textarea
              rows={2}
              value={reqDetails}
              onChange={(e) => setReqDetails(e.target.value)}
              placeholder="Detalles de lo que necesitas transportar o punto de encuentro..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />

            <button
              type="submit"
              disabled={submittingReq}
              className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Navigation className="w-4 h-4" />
              <span>{submittingReq ? 'enviando...' : 'publicar solicitud de viaje'}</span>
            </button>

            {reqFeedback && (
              <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>{reqFeedback}</span>
              </p>
            )}
          </form>
          )}

          {/* Matching Registered Drivers */}
          <div className="lg:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="font-display font-bold text-base">
                Conductores verificados ({matchingRequestDrivers.length})
              </h2>
              {!isGuest && (
                <button
                  type="button"
                  onClick={() => setSubTab('conductor')}
                  className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer"
                >
                  + registrarme
                </button>
              )}
            </div>

            {matchingRequestDrivers.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 text-xs text-slate-500">
                Aún no hay conductores registrados en esta clasificación ({reqVehicle} · {reqScope}). Regístrate en "Registro conductor" o cambia el filtro.
              </div>
            ) : (
              matchingRequestDrivers.map((drv) => {
                const dp = drv.meta.driverProfile!;
                const beacon = drv.owner_id ? liveBeacons[drv.owner_id] : undefined;
                return (
                  <div
                    key={drv.id}
                    className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {dp.docs.vehiculo ? (
                          <img
                            src={dp.docs.vehiculo}
                            alt={dp.vehicleType}
                            referrerPolicy="no-referrer"
                            className="w-12 h-12 rounded-xl object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                          />
                        ) : (
                          <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center shrink-0">
                            {renderVehicleIcon(dp.vehicleType)}
                          </div>
                        )}
                        <div className="min-w-0">
                          <p className="font-display font-bold text-sm truncate">
                            {drv.meta.authorName || drv.title}
                          </p>
                          <p className="text-[11px] text-slate-500 truncate">
                            {dp.vehicleType} · {dp.scope} · {drv.zone}
                          </p>
                        </div>
                      </div>
                      <span className="font-display font-extrabold text-xs sm:text-sm text-[#16b84e] tabular-nums shrink-0">
                        {isGuest ? 'Tarifa reservada' : formatCOP(dp.baseRate || drv.price)}
                      </span>
                    </div>

                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      <b>Modalidades:</b> {dp.modalities.join(' · ')}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                      <div className="flex flex-wrap items-center gap-2">
                        {(() => {
                          const st: DriverWorkStatus = drv.meta.driverStatus || 'activo';
                          const stMeta = DRIVER_STATUS_META[st];
                          return (
                            <span
                              className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-lg border text-[10px] font-bold ${stMeta.badgeClass}`}
                            >
                              <span className={`w-2 h-2 rounded-full ${stMeta.dotClass}`} />
                              {stMeta.label}
                            </span>
                          );
                        })()}
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          Verificado {beacon ? '· GPS vivo' : ''}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectPost(drv)}
                          className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-bold cursor-pointer"
                        >
                          {isGuest ? 'ver perfil' : 'ver perfil y docs'}
                        </button>
                        {!isGuest && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedDriver(drv);
                              setSubTab('domicilios');
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-[#16b84e] text-white text-[11px] font-bold cursor-pointer"
                          >
                            asignar mandado
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 2: SOY CONDUCTOR (RAPPI-STYLE 7-PHOTO REGISTRATION) */}
      {subTab === 'conductor' && (
        isGuest ? (
          <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3 shadow-sm">
            <ShieldCheck className="w-10 h-10 text-[#16b84e] mx-auto" />
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Registro de Conductores · Solo usuarios registrados
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              Inicia sesión o crea tu cuenta para postularte como conductor verificado con tus documentos.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
            >
              iniciar sesión
            </button>
          </div>
        ) : (
        <form
          onSubmit={handleRegisterDriver}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
            <div>
              <h2 className="font-display font-bold text-lg flex items-center gap-2">
                <ShieldCheck className="w-5 h-5 text-[#16b84e]" />
                <span>Registro de Conductores · Plataforma Tipo Rappi</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Para brindar seguridad y confianza a los clientes, sube tus 7 fotos de verificación y habilita tu vehículo para Mototaxis y Domicilios.
              </p>
            </div>
            {myDriverProfilePost && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] text-xs font-bold">
                  Estado cuenta: {myDriverProfilePost.status}
                </span>
                <div className="flex flex-wrap items-center gap-1">
                  {(['activo', 'descansando', 'en_viaje', 'no_activo'] as DriverWorkStatus[]).map(
                    (st) => {
                      const current = myDriverProfilePost.meta.driverStatus || 'activo';
                      const info = DRIVER_STATUS_META[st];
                      const active = current === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => handleUpdateDriverStatus(st)}
                          className={`min-h-[32px] px-2.5 py-1 rounded-lg border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                            active
                              ? info.badgeClass + ' ring-1 ring-current'
                              : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400'
                          }`}
                        >
                          <span className={`w-2 h-2 rounded-full ${info.dotClass}`} />
                          <span>{st === 'en_viaje' ? 'En viaje' : st === 'no_activo' ? 'No activo' : st === 'descansando' ? 'Descansando' : 'Activo'}</span>
                        </button>
                      );
                    }
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tipo de vehículo *
              </label>
              <select
                value={drvVehicle}
                onChange={(e) => setDrvVehicle(e.target.value as DriverVehicleClass)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                {VEHICLE_CLASSES.map((vc) => (
                  <option key={vc} value={vc}>
                    {vc}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Cobertura de viajes *
              </label>
              <select
                value={drvScope}
                onChange={(e) =>
                  setDrvScope(
                    e.target.value as 'Municipal' | 'Departamental' | 'Municipal y Departamental'
                  )
                }
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="Municipal">Municipal (La Cruz y veredas)</option>
                <option value="Departamental">Departamental (otros municipios)</option>
                <option value="Municipal y Departamental">Municipal y Departamental</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Zona base *
              </label>
              <select
                value={drvZone}
                onChange={(e) => setDrvZone(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                {LA_CRUZ_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tarifa base / valor por viaje (COP) *
              </label>
              <input
                type="number"
                required
                value={drvRate}
                onChange={(e) => setDrvRate(e.target.value)}
                placeholder="Ej. 5000"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Placa del vehículo (opcional)
              </label>
              <input
                type="text"
                value={drvPlate}
                onChange={(e) => setDrvPlate(e.target.value)}
                placeholder="Ej. ABC-123"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs uppercase"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Celular / WhatsApp *
              </label>
              <input
                type="tel"
                required
                value={drvPhone}
                onChange={(e) => setDrvPhone(e.target.value)}
                placeholder="Ej: 300 000 0000"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
              />
            </div>
          </div>

          {/* 6 Modalities */}
          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-2">
              Modalidades en las que trabajas *
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
              {MOBILITY_MODALITIES.map((mod) => {
                const active = drvModalities.includes(mod);
                return (
                  <button
                    key={mod}
                    type="button"
                    onClick={() => toggleModality(mod)}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-xs font-semibold text-left flex items-center justify-between gap-2 cursor-pointer ${
                      active
                        ? 'bg-[#16b84e] border-[#16b84e] text-white'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    <span>{mod}</span>
                    {active && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7 Required Verification Photos */}
          <div className="space-y-2.5">
            <p className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
              <FileCheck className="w-4 h-4 text-[#16b84e]" />
              <span>7 Fotos obligatorias para credibilidad del conductor *</span>
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
              {DRIVER_DOC_SLOTS.map((slot) => {
                const url = drvDocs[slot.key];
                const isUp = uploadingSlot === slot.key;
                return (
                  <label
                    key={slot.key}
                    className={`relative rounded-xl border-2 border-dashed p-2 flex flex-col items-center justify-center text-center gap-1.5 min-h-[112px] cursor-pointer overflow-hidden transition-colors ${
                      url
                        ? 'border-[#16b84e] bg-emerald-50/40 dark:bg-emerald-950/20'
                        : 'border-slate-300 dark:border-slate-700 hover:border-[#16b84e]'
                    }`}
                  >
                    {url ? (
                      <img
                        src={url}
                        alt={slot.label}
                        referrerPolicy="no-referrer"
                        className="w-full h-16 object-cover rounded-lg"
                      />
                    ) : isUp ? (
                      <Loader2 className="w-5 h-5 text-[#16b84e] animate-spin" />
                    ) : (
                      <Upload className="w-5 h-5 text-slate-400" />
                    )}
                    <span className="text-[10px] font-bold leading-tight text-slate-700 dark:text-slate-300">
                      {slot.label}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => {
                        handleUploadDriverDoc(slot.key, e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                );
              })}
            </div>
          </div>

          {/* Driver base GPS pin */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-extrabold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-[#16b84e]" />
                  <span>Tu ubicación base en Google Maps / Google Earth (opcional)</span>
                </p>
                <p className="text-[11px] text-slate-500">
                  Así los clientes ven tu bolita verde activa y la distancia exacta para llegar o pedirte domicilio.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  if (!navigator.geolocation) return;
                  navigator.geolocation.getCurrentPosition(
                    (pos) =>
                      setDrvBaseCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
                    () => {},
                    { enableHighAccuracy: true, timeout: 8000 }
                  );
                }}
                className="min-h-[36px] px-3 py-1 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Usar mi GPS actual</span>
              </button>
            </div>
            {drvBaseCoords && (
              <p className="text-[11px] font-bold text-[#16b84e] tabular-nums">
                Coordenadas guardadas: {drvBaseCoords.lat.toFixed(5)}, {drvBaseCoords.lng.toFixed(5)}
              </p>
            )}
            <LaCruzGoogleMap
              items={[]}
              pickMode
              pickedCoords={drvBaseCoords}
              onPickCoords={(c) => setDrvBaseCoords(c)}
              heightClass="h-[240px]"
            />
          </div>

          <textarea
            rows={2}
            value={drvNotes}
            onChange={(e) => setDrvNotes(e.target.value)}
            placeholder="Horarios de atención o nota sobre tarifas intermunicipales..."
            className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />

          <button
            type="submit"
            disabled={savingDriver}
            className="w-full sm:w-auto min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <UserCheck className="w-4 h-4" />
            <span>{savingDriver ? 'registrando...' : 'enviar registro de conductor'}</span>
          </button>

          {driverMsg && (
            <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
              {driverMsg}
            </p>
          )}
        </form>
        )
      )}

      {/* TAB 3: LIVE GPS TRACKING */}
      {subTab === 'gps' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base flex items-center gap-2">
                  <Compass className="w-5 h-5 text-[#16b84e]" />
                  <span>Radar GPS en Vivo · La Cruz, Nariño</span>
                </h2>
                <p className="text-xs text-slate-500">
                  Movimiento real transmitido desde el GPS del celular de cada conductor.
                </p>
              </div>
              {!isGuest && (
                <button
                  type="button"
                  onClick={locateClientGps}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-[#16b84e] text-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <LocateFixed className="w-4 h-4" />
                  <span>mi ubicación gps</span>
                </button>
              )}
            </div>

            {/* Real Interactive Google Maps / Satellite GPS Locator */}
            {(() => {
              const liveDriverPins: MapMarkerItem[] = activeBeaconList.map((b, idx) => ({
                id: `live-${b.driverId || idx}`,
                kind: 'driver',
                title: b.driverName,
                subtitle: `${b.vehicleType} · GPS en vivo`,
                lat: b.lat,
                lng: b.lng,
                active: true,
                vehicleType: b.vehicleType,
                statusLabel: 'Activo ahora (en vivo)',
              }));
              const baseDriverPins: MapMarkerItem[] = registeredDrivers
                .filter(
                  (d) =>
                    typeof d.meta.driverLat === 'number' &&
                    typeof d.meta.driverLng === 'number' &&
                    !activeBeaconList.some((b) => b.driverId === d.owner_id)
                )
                .map((d) => ({
                  id: `base-${d.id}`,
                  kind: 'driver',
                  title: d.meta.authorName || d.title,
                  subtitle: `${d.meta.driverProfile?.vehicleType || 'Mototaxi'} · ${d.zone}`,
                  lat: d.meta.driverLat as number,
                  lng: d.meta.driverLng as number,
                  phone: d.contact || undefined,
                  zone: d.zone,
                  active: (d.meta.driverStatus || 'activo') === 'activo',
                  vehicleType: d.meta.driverProfile?.vehicleType,
                  statusLabel: DRIVER_STATUS_META[d.meta.driverStatus || 'activo'].label,
                }));
              const storePins: MapMarkerItem[] = posts
                .filter(
                  (p) =>
                    (p.category === 'mall' || p.category === 'directorio') &&
                    typeof p.meta.storeLat === 'number' &&
                    typeof p.meta.storeLng === 'number'
                )
                .map((s) => ({
                  id: `store-${s.id}`,
                  kind: 'store',
                  title: s.title,
                  subtitle: s.meta.storeCategory || 'Tienda registrada',
                  lat: s.meta.storeLat as number,
                  lng: s.meta.storeLng as number,
                  address: s.meta.storeAddress || s.zone,
                  phone: s.contact || undefined,
                  zone: s.zone,
                }));
              return (
                <div className="space-y-2">
                  <LaCruzGoogleMap
                    items={[...liveDriverPins, ...baseDriverPins, ...storePins]}
                    userPos={clientPos}
                    onRequestUserGps={locateClientGps}
                    heightClass="h-[360px]"
                  />
                  {gpsStatusMsg && (
                    <p className="text-xs font-semibold text-[#16b84e]">{gpsStatusMsg}</p>
                  )}
                  {clientPos && (
                    <a
                      href={buildGoogleEarthUrl(clientPos.lat, clientPos.lng)}
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-sky-600 dark:text-sky-400 underline inline-block"
                    >
                      Ver mi posición exacta en Google Earth 3D
                    </a>
                  )}
                </div>
              );
            })()}
          </div>

          <div className="lg:col-span-5 space-y-3">
            <h3 className="font-display font-bold text-base">
              Conductores transmitiendo ubicación GPS
            </h3>
            {activeBeaconList.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 text-xs text-slate-500 space-y-2">
                <p>No hay vehículos con el GPS encendido en este momento.</p>
                <p>
                  Los conductores registrados pueden encender el botón <b>"activar mi gps conductor"</b> en la parte superior para que el cliente siga su recorrido real hasta el punto.
                </p>
              </div>
            ) : (
              activeBeaconList.map((b) => {
                const distKm = clientPos
                  ? haversineKm(clientPos.lat, clientPos.lng, b.lat, b.lng)
                  : null;
                const etaMin =
                  distKm !== null ? Math.max(1, Math.round((distKm / 25) * 60)) : null;
                return (
                  <div
                    key={b.driverId}
                    className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 space-y-1.5 shadow-sm"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-display font-bold text-sm flex items-center gap-1.5">
                        {renderVehicleIcon(b.vehicleType)}
                        <span>{b.driverName}</span>
                      </p>
                      <span className="text-[11px] font-bold text-[#16b84e] uppercase">
                        {b.vehicleType}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 font-mono tabular-nums">
                      Lat: {b.lat.toFixed(5)} · Lng: {b.lng.toFixed(5)} (±{b.accuracy} m)
                    </p>
                    <div className="flex items-center justify-between text-xs pt-1">
                      <span className="text-slate-600 dark:text-slate-300">
                        Velocidad: <b>{b.speedKmh !== null ? `${b.speedKmh} km/h` : 'En ruta'}</b>
                      </span>
                      {distKm !== null && (
                        <span className="font-bold text-[#16b84e] tabular-nums">
                          A {distKm.toFixed(2)} km · ~{etaMin} min
                        </span>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: DOMICILIOS (ONLY REGISTERED MOTOTAXIS + DOMICILIOS INBOX) */}
      {subTab === 'domicilios' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* Left: Only Registered Drivers from Mototaxis */}
          <div className="lg:col-span-7 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display font-bold text-base">
                  Conductores y vehículos habilitados para Domicilios ({filteredDomDrivers.length})
                </h2>
                <p className="text-xs text-slate-500">
                  Haz clic en cualquier persona registrada en Mototaxis para asignarle un domicilio o mandado.
                </p>
              </div>
              <select
                value={filterVehicleDom}
                onChange={(e) =>
                  setFilterVehicleDom(e.target.value as DriverVehicleClass | 'Todos')
                }
                className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-semibold"
              >
                <option value="Todos">Todos los vehículos</option>
                {VEHICLE_CLASSES.map((vc) => (
                  <option key={vc} value={vc}>
                    {vc}
                  </option>
                ))}
              </select>
            </div>

            {filteredDomDrivers.length === 0 ? (
              <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500 space-y-2">
                <Package className="w-8 h-8 text-[#16b84e] mx-auto" />
                <p className="font-bold text-slate-800 dark:text-slate-200">
                  Aquí aparecen únicamente los conductores registrados en Mototaxis
                </p>
                <p className="text-xs">
                  Regístrate primero en la pestaña "Registro conductor (7 fotos)" para aparecer aquí y recibir domicilios.
                </p>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {filteredDomDrivers.map((drv) => {
                  const dp = drv.meta.driverProfile!;
                  const isSel = selectedDriver?.id === drv.id;
                  return (
                    <div
                      key={drv.id}
                      className={`rounded-2xl border p-3.5 space-y-2 transition-all ${
                        isSel
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-[#16b84e] ring-2 ring-[#16b84e]/30'
                          : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (isGuest) {
                            onRequireAuth();
                            return;
                          }
                          setSelectedDriver(drv);
                          setDomFeedback(null);
                        }}
                        className="w-full text-left space-y-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2.5">
                          {dp.docs.vehiculo ? (
                            <img
                              src={dp.docs.vehiculo}
                              alt={dp.vehicleType}
                              referrerPolicy="no-referrer"
                              className="w-12 h-12 rounded-xl object-cover shrink-0"
                            />
                          ) : (
                            <div className="w-12 h-12 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 flex items-center justify-center shrink-0">
                              {renderVehicleIcon(dp.vehicleType)}
                            </div>
                          )}
                          <div className="min-w-0 flex-1">
                            <p className="font-display font-bold text-sm truncate">
                              {drv.meta.authorName || drv.title}
                            </p>
                            <p className="text-[11px] text-[#16b84e] font-bold">
                              {dp.vehicleType} · {dp.scope}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">{drv.zone}</p>
                          </div>
                        </div>
                        <p className="text-[11px] text-slate-600 dark:text-slate-300 line-clamp-2">
                          {dp.modalities.join(' · ')}
                        </p>
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-100 dark:border-slate-800">
                          <span className="font-bold text-[#16b84e] tabular-nums">
                            {isGuest ? 'Tarifa reservada' : `Base ${formatCOP(dp.baseRate || drv.price)}`}
                          </span>
                          <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                            {isGuest ? 'iniciar sesión →' : 'asignar domicilio →'}
                          </span>
                        </div>
                      </button>

                      {!isGuest && (drv.contact || (drv.owner_id && drv.owner_id !== currentUserId)) && (
                        <div className="grid grid-cols-2 gap-1.5 pt-1">
                          {drv.contact && (
                            <a
                              href={`https://wa.me/57${drv.contact.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                                `Hola ${drv.meta.authorName || drv.title}, te contacto desde Mototaxis/Domicilios de Vértice Vivo`
                              )}`}
                              target="_blank"
                              rel="noreferrer"
                              className="min-h-[34px] px-2 py-1 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              <span>WhatsApp</span>
                            </a>
                          )}
                          {drv.owner_id && drv.owner_id !== currentUserId && onOpenPrivateMessage && (
                            <button
                              type="button"
                              onClick={() =>
                                onOpenPrivateMessage({
                                  userId: drv.owner_id!,
                                  name: drv.meta.authorName || drv.title,
                                  avatar: drv.meta.authorAvatar || null,
                                  postId: drv.id,
                                  postTitle: `Mototaxi / Domicilio · ${drv.meta.authorName || drv.title}`,
                                })
                              }
                              className={`min-h-[34px] px-2 py-1 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                                !drv.contact ? 'col-span-2' : ''
                              }`}
                            >
                              <Mail className="w-3.5 h-3.5" />
                              <span>Mensaje</span>
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Assign Domicilio Form when a driver is clicked */}
            {!isGuest && selectedDriver && (
              <form
                onSubmit={handleAssignDomicilio}
                className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e] p-5 space-y-3.5 shadow-md"
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display font-bold text-base text-slate-900 dark:text-white">
                    Asignar domicilio a {selectedDriver.meta.authorName || selectedDriver.title}
                  </h3>
                  <button
                    type="button"
                    onClick={() => setSelectedDriver(null)}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    cerrar
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Modalidad
                    </label>
                    <select
                      value={domModality}
                      onChange={(e) => setDomModality(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      {MOBILITY_MODALITIES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Recoger en
                    </label>
                    <input
                      type="text"
                      value={domPickup}
                      onChange={(e) => setDomPickup(e.target.value)}
                      placeholder="Barrio / local"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Entregar en *
                    </label>
                    <input
                      type="text"
                      required
                      value={domDelivery}
                      onChange={(e) => setDomDelivery(e.target.value)}
                      placeholder="Dirección o barrio de destino"
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Descripción exacta del mandado *
                    </label>
                    <textarea
                      required
                      rows={2}
                      value={domTaskDesc}
                      onChange={(e) => setDomTaskDesc(e.target.value)}
                      placeholder="Qué comprar, recoger o entregar..."
                      className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                      Valor ofrecido (COP)
                    </label>
                    <input
                      type="number"
                      value={domOfferValue}
                      onChange={(e) => setDomOfferValue(e.target.value)}
                      className="w-full min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={sendingDomicilio}
                  className="w-full min-h-[44px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                  <span>
                    {sendingDomicilio
                      ? 'enviando a bandeja...'
                      : 'enviar domicilio a bandeja del conductor'}
                  </span>
                </button>

                {domFeedback && (
                  <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    {domFeedback}
                  </p>
                )}
              </form>
            )}
          </div>

          {/* Right: Bandeja de Mensajes de Domicilios */}
          <div className="lg:col-span-5 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-sm">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
              <h2 className="font-display font-bold text-base flex items-center gap-2">
                <Inbox className="w-4 h-4 text-[#16b84e]" />
                <span>Bandeja de Domicilios</span>
              </h2>
              <span className="text-xs text-slate-500 tabular-nums">
                {domiciliosInbox.length} registro(s)
              </span>
            </div>

            {isGuest || !currentUserId ? (
              <div className="py-6 text-center space-y-2">
                <p className="text-xs text-slate-500">
                  Inicia sesión con tu cuenta registrada para ver los domicilios asignados en tu bandeja.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="px-4 py-2 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer"
                >
                  iniciar sesión
                </button>
              </div>
            ) : domiciliosInbox.length === 0 ? (
              <p className="py-6 text-center text-xs text-slate-500">
                No tienes domicilios asignados o enviados todavía. Cuando asignes uno a un conductor, aparecerá aquí y en su bandeja.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-[460px] overflow-y-auto">
                {domiciliosInbox.map((msg) => {
                  const isRecipient = msg.recipientId === currentUserId;
                  const isConfirmed = msg.rawDeal.status === 'confirmed';
                  return (
                    <div
                      key={msg.id}
                      className={`p-3 rounded-2xl border space-y-1.5 ${
                        isRecipient && !isConfirmed
                          ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-[#16b84e]'
                          : 'bg-slate-50 dark:bg-slate-900/50 border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-bold text-slate-900 dark:text-white truncate">
                          {isRecipient
                            ? `Cliente: ${msg.senderName}`
                            : `Para conductor: ${msg.recipientName}`}
                        </span>
                        <span className="text-[10px] text-slate-500 shrink-0">
                          {new Date(msg.createdAt).toLocaleString('es-CO', {
                            day: '2-digit',
                            month: 'short',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                      </div>
                      <p className="text-xs text-slate-700 dark:text-slate-200 whitespace-pre-wrap">
                        {msg.text.replace('[DOMICILIO]', '').trim()}
                      </p>
                      <div className="flex items-center justify-between pt-1">
                        <span className="text-[11px] font-bold text-[#16b84e]">
                          {isConfirmed ? 'Aceptado / En camino' : 'Pendiente por aceptar'}
                        </span>
                        {isRecipient && !isConfirmed && (
                          <button
                            type="button"
                            disabled={acceptingDealId === msg.id}
                            onClick={() => handleConfirmDomicilioInbox(msg.id)}
                            className="px-2.5 py-1 rounded-lg bg-[#16b84e] text-white text-[11px] font-bold cursor-pointer"
                          >
                            {acceptingDealId === msg.id ? 'confirmando...' : 'aceptar domicilio'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Registro Histórico de Domicilios y Viajes */}
          {!isGuest && currentUserId && domiciliosInbox.length > 0 && (
            <div className="lg:col-span-12 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-5 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-2.5">
                <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
                  Registro histórico de domicilios y carreras
                </h2>
                <span className="text-xs font-bold text-[#16b84e] tabular-nums">
                  {domiciliosInbox.length} movimiento(s)
                </span>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs min-w-[640px]">
                  <thead className="text-[11px] uppercase tracking-wider text-slate-500 border-b border-slate-200 dark:border-slate-800">
                    <tr>
                      <th className="py-2 pr-3">Fecha</th>
                      <th className="py-2 pr-3">Cliente</th>
                      <th className="py-2 pr-3">Conductor</th>
                      <th className="py-2 pr-3">Detalle / Origen y Destino</th>
                      <th className="py-2 pr-3">Valor</th>
                      <th className="py-2">Estado</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                    {domiciliosInbox.map((msg) => {
                      const isConfirmed = msg.rawDeal.status === 'confirmed';
                      return (
                        <tr key={`hist-${msg.id}`}>
                          <td className="py-2.5 pr-3 whitespace-nowrap tabular-nums text-slate-500">
                            {new Date(msg.createdAt).toLocaleString('es-CO', {
                              day: '2-digit',
                              month: 'short',
                              year: 'numeric',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                            {msg.senderName}
                          </td>
                          <td className="py-2.5 pr-3 font-semibold text-slate-800 dark:text-slate-200">
                            {msg.recipientName}
                          </td>
                          <td className="py-2.5 pr-3 text-slate-600 dark:text-slate-300 max-w-xs truncate">
                            {msg.text.replace('[DOMICILIO]', '').trim()}
                          </td>
                          <td className="py-2.5 pr-3 font-bold text-[#16b84e] tabular-nums whitespace-nowrap">
                            {msg.rawDeal.agreed_value ? formatCOP(String(msg.rawDeal.agreed_value)) : 'A convenir'}
                          </td>
                          <td className="py-2.5 whitespace-nowrap">
                            <span
                              className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${
                                isConfirmed
                                  ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#117a36] dark:text-emerald-300'
                                  : 'bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-[#ffd62e]'
                              }`}
                            >
                              {isConfirmed ? 'Confirmado' : 'Pendiente'}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: RANKING DE MOTOTAXISTAS Y PREMIACIÓN (META 100%) */}
      {subTab === 'ranking' && (
        <div className="space-y-4">
          <div className="rounded-3xl bg-gradient-to-br from-[#0d3b20] via-[#135c31] to-[#16b84e] text-white p-5 sm:p-6 flex flex-wrap items-center justify-between gap-4 shadow-md">
            <div className="space-y-1">
              <p className="text-xs font-bold uppercase tracking-wider text-[#ffd62e] flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                <span>Premiación al mejor mototaxista</span>
              </p>
              <h2 className="font-display text-xl sm:text-2xl font-extrabold">
                Ranking de carreras y favoritismo
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90 max-w-xl">
                Cada carrera completada y cada valoración del pueblo suma hacia la meta del <b>100% ({DRIVER_AWARD_GOAL} carreras)</b> para premiar al mejor conductor de La Cruz.
              </p>
            </div>
            {myDriverProfilePost && !isGuest && (
              <button
                type="button"
                disabled={recordingRideId === myDriverProfilePost.id}
                onClick={() => handleRecordCompletedRide(myDriverProfilePost)}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-extrabold text-xs sm:text-sm cursor-pointer shadow-sm whitespace-nowrap"
              >
                {recordingRideId === myDriverProfilePost.id ? 'Sumando...' : '+1 carrera completada'}
              </button>
            )}
          </div>

          {rankingFeedback && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs font-bold text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[#16b84e] shrink-0" />
              <span>{rankingFeedback}</span>
            </div>
          )}

          {driverRanking.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              Aún no hay conductores registrados en el ranking. Regístrate en <b>Registro conductor (7 fotos)</b> para empezar a sumar carreras.
            </div>
          ) : (
            <div className="space-y-3">
              {driverRanking.map((item, idx) => {
                const { drv, rides, ratingAvg, ratingCount, isFav, pct, awardReady } = item;
                const dp = drv.meta.driverProfile!;
                const isMine = Boolean(currentUserId && drv.owner_id === currentUserId);
                return (
                  <div
                    key={drv.id}
                    className={`rounded-2xl bg-white dark:bg-[#161f27] border p-4 space-y-3 shadow-sm ${
                      awardReady
                        ? 'border-amber-400 dark:border-amber-500 ring-1 ring-amber-400/40'
                        : 'border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <span
                          className={`w-10 h-10 rounded-xl font-display font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums ${
                            idx === 0
                              ? 'bg-[#ffd62e] text-slate-950'
                              : idx === 1
                                ? 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-white'
                                : idx === 2
                                  ? 'bg-amber-700 text-white'
                                  : 'bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e]'
                          }`}
                        >
                          #{idx + 1}
                        </span>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white truncate">
                              {drv.meta.authorName || drv.title}
                            </h3>
                            {awardReady && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-[#ffd62e] text-[10px] font-bold">
                                <Trophy className="w-3 h-3" />
                                Meta 100% · Listo para premiación
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                            {dp.vehicleType} · {drv.zone} ·{' '}
                            <span className="font-bold text-[#16b84e] tabular-nums">
                              {rides} carreras completadas
                            </span>
                            {ratingCount > 0 && (
                              <span className="inline-flex items-center gap-1 ml-2 text-amber-600 dark:text-[#ffd62e] font-bold">
                                <Star className="w-3 h-3 fill-current" />
                                {ratingAvg.toFixed(1)} ({ratingCount})
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {isMine && !isGuest && (
                          <button
                            type="button"
                            disabled={recordingRideId === drv.id}
                            onClick={() => handleRecordCompletedRide(drv)}
                            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
                          >
                            {recordingRideId === drv.id ? 'Sumando...' : '+1 carrera'}
                          </button>
                        )}
                        {!isGuest && onToggleFavorite && (
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(drv.id)}
                            className={`min-h-[38px] px-3 py-1.5 rounded-xl border text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                              isFav
                                ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-[#ffd62e]'
                                : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#ffd62e]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-current' : ''}`} />
                            <span>{isFav ? 'favorito' : 'apoyar'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onSelectPost(drv)}
                          className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer whitespace-nowrap"
                        >
                          ver perfil
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[11px] font-bold">
                        <span className="text-slate-500 dark:text-slate-400">
                          Progreso hacia premiación ({rides} / {DRIVER_AWARD_GOAL} carreras)
                        </span>
                        <span className={awardReady ? 'text-amber-600 dark:text-[#ffd62e] tabular-nums' : 'text-[#16b84e] tabular-nums'}>
                          {pct}%
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          style={{ width: `${Math.max(rides > 0 ? 4 : 0, pct)}%` }}
                          className={`h-full rounded-full transition-all duration-300 ${
                            awardReady ? 'bg-gradient-to-r from-amber-400 to-[#ffd62e]' : 'bg-[#16b84e]'
                          }`}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
