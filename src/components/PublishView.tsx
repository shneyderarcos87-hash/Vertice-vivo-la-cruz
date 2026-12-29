import React, { useEffect, useState } from 'react';
import { Briefcase, CheckCircle2, ImagePlus, Landmark, LocateFixed, Lock, MapPin, Smartphone, Sparkles, Trash2, User } from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import {
  DEFAULT_LOCATION,
  formatLocationLabel,
  getLocationKey,
  isSameLocation,
  LocationScope,
} from '../lib/locationScope';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, formatCOP, publishPostDirectly } from '../lib/postMeta';
import { AppScreen, PaymentMethodsMeta, PostRecord, ProfileRecord } from '../types';
import {
  EMPTY_PHOTO_SLOTS,
  packPhotoSlots,
  PhotoSlots,
  SixPhotoUploader,
} from './SixPhotoUploader';

interface PublishViewProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  savedPaymentMethods?: PaymentMethodsMeta;
  initialCategory?: string;
  initialIntent?: 'compra' | 'venta' | 'servicio';
  activeLocation?: LocationScope;
  registeredLocation?: LocationScope | null;
  onReturnHomeLocation?: () => void;
  onPublished: (created?: PostRecord | null, category?: string) => void;
  onNavigate?: (screen: AppScreen, filterCategory?: string) => void;
  onRequireAuth: () => void;
}

const PUBLISH_CATEGORIES = [
  { id: 'compra_venta', label: 'Productos / Objetos (Compra y Venta)', screen: 'marketplace' as AppScreen },
  { id: 'anuncios', label: 'Anuncios de Hoy', screen: 'marketplace' as AppScreen },
  { id: 'empleo', label: 'Empleo', screen: 'empleo' as AppScreen },
  { id: 'inmuebles', label: 'Inmuebles (Predios, Casas y Propiedades)', screen: 'inmuebles' as AppScreen },
  { id: 'vehiculos', label: 'Vehículos (Automóviles, Motos y Carros)', screen: 'vehiculos' as AppScreen },
  { id: 'campo', label: 'Productos del Campo', screen: 'campo' as AppScreen },
  { id: 'eventos', label: 'Eventos y Turismo', screen: 'eventos' as AppScreen },
  { id: 'calendario', label: 'Calendario (Fechas y Agenda)', screen: 'calendario' as AppScreen },
  { id: 'lugares', label: 'Lugares y Fotos', screen: 'lugares' as AppScreen },
  { id: 'mall', label: 'Centro Comercial Virtual', screen: 'mall' as AppScreen },
  { id: 'farmacias_turno', label: 'Farmacias de Turno', screen: 'farmacias_turno' as AppScreen },
  { id: 'bolsa', label: 'Bolsa de Valores', screen: 'bolsa' as AppScreen },
  { id: 'mascotas', label: 'Adopta Mascotas', screen: 'mascotas' as AppScreen },
  { id: 'perdidos', label: 'Objetos Perdidos', screen: 'perdidos' as AppScreen },
  { id: 'servicios', label: 'Servicios', screen: 'marketplace' as AppScreen },
  { id: 'directorio', label: 'Directorio Comercial', screen: 'directorio' as AppScreen },
];

const WORK_DAYS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo'];

export const PublishView: React.FC<PublishViewProps> = ({
  currentUserId,
  profile,
  savedPaymentMethods,
  initialCategory = 'compra_venta',
  initialIntent = 'venta',
  activeLocation = DEFAULT_LOCATION,
  registeredLocation = null,
  onReturnHomeLocation,
  onPublished,
  onNavigate,
  onRequireAuth,
}) => {
  const isLockedOutOfLocation = Boolean(
    registeredLocation && !isSameLocation(registeredLocation, activeLocation)
  );
  const [category, setCategory] = useState(
    PUBLISH_CATEGORIES.some((c) => c.id === initialCategory) ? initialCategory : 'compra_venta'
  );
  const [intent, setIntent] = useState<'compra' | 'venta' | 'servicio'>(initialIntent);

  useEffect(() => {
    if (initialCategory && PUBLISH_CATEGORIES.some((c) => c.id === initialCategory)) {
      setCategory(initialCategory);
    }
  }, [initialCategory]);

  useEffect(() => {
    if (initialIntent) setIntent(initialIntent);
  }, [initialIntent]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState('');
  const [contact, setContact] = useState('');
  const [zone, setZone] = useState(profile?.zone || LA_CRUZ_ZONES[0]);
  const [lastPublishedCategory, setLastPublishedCategory] = useState<string | null>(null);

  // Specialized quick metadata for Mascotas, Perdidos, Lugares, Mall, Farmacias
  const [petAnimal, setPetAnimal] = useState<'Perro' | 'Gato' | 'Otro'>('Perro');
  const [petName, setPetName] = useState('');
  const [petBreed, setPetBreed] = useState('');
  const [petColor, setPetColor] = useState('');
  const [petAge, setPetAge] = useState('');
  const [petVaccinated, setPetVaccinated] = useState(true);
  const [lostItemType, setLostItemType] = useState('Llaves');
  const [lostColor, setLostColor] = useState('');
  const [lostPlace, setLostPlace] = useState('');
  const [lostDate, setLostDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [placeCategory, setPlaceCategory] = useState('Lugares turísticos');
  const [pharmacyAddress, setPharmacyAddress] = useState('');
  const [pharmacy24h, setPharmacy24h] = useState(true);
  const [mallStoreType, setMallStoreType] = useState<'virtual' | 'fisica'>('virtual');

  // Object & General specs (hidden for eventos and empleo)
  const [brandModel, setBrandModel] = useState('');
  const [itemCondition, setItemCondition] = useState('');
  const [objHeight, setObjHeight] = useState('');
  const [objDepth, setObjDepth] = useState('');
  const [objWidth, setObjWidth] = useState('');
  const [objExtra, setObjExtra] = useState('');

  // Property (Predios / Inmuebles) specs
  const [propMode, setPropMode] = useState<'venta' | 'permuta' | 'alquiler'>('venta');
  const [propType, setPropType] = useState('Casa');
  const [propHeight, setPropHeight] = useState('');
  const [propDepth, setPropDepth] = useState('');
  const [propWidth, setPropWidth] = useState('');
  const [propFloors, setPropFloors] = useState('');
  const [propImprovements, setPropImprovements] = useState('');

  // Vehicle (Automóviles, Motos, Carros) specs
  const [vehType, setVehType] = useState('Moto');
  const [vehModel, setVehModel] = useState('');
  const [vehYear, setVehYear] = useState('');
  const [vehCC, setVehCC] = useState('');
  const [vehColor, setVehColor] = useState('');
  const [vehPapers, setVehPapers] = useState('');
  const [vehLuxuries, setVehLuxuries] = useState('');

  // Event / Banner / GIF specs
  const [eventDate, setEventDate] = useState('');
  const [eventTime, setEventTime] = useState('');
  const [eventBannerUrl, setEventBannerUrl] = useState('');
  const [uploadingBanner, setUploadingBanner] = useState(false);

  // Employment (Empleo) specs — intentionally empty until user types or opts into autofill
  const [jobPersonName, setJobPersonName] = useState('');
  const [jobProfession, setJobProfession] = useState('');
  const [jobActivities, setJobActivities] = useState('');
  const [jobRate, setJobRate] = useState('');
  const [jobDays, setJobDays] = useState<string[]>([]);
  const [jobPhotoUrl, setJobPhotoUrl] = useState('');
  const [uploadingJobPhoto, setUploadingJobPhoto] = useState(false);

  // Nequi / Bank Payment Transfer Info
  const [includePayment, setIncludePayment] = useState(
    Boolean(savedPaymentMethods?.nequiNumber || savedPaymentMethods?.bankAccountNumber)
  );
  const [nequiNumber, setNequiNumber] = useState(savedPaymentMethods?.nequiNumber || '');
  const [nequiHolder, setNequiHolder] = useState(savedPaymentMethods?.nequiHolder || '');
  const [bankName, setBankName] = useState(savedPaymentMethods?.bankName || 'Bancolombia');
  const [bankAccountType, setBankAccountType] = useState<'Ahorros' | 'Corriente'>(
    savedPaymentMethods?.bankAccountType || 'Ahorros'
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    savedPaymentMethods?.bankAccountNumber || ''
  );
  const [bankHolder, setBankHolder] = useState(savedPaymentMethods?.bankHolder || '');

  // Optional GPS coordinates (inmuebles, directorio, servicios)
  const [postCoords, setPostCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);

  // 6 angle photo slots
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const capturePostGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Tu navegador no permite capturar GPS.');
      return;
    }
    setGpsStatus('Obteniendo ubicación GPS...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPostCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus(`GPS guardado: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
      },
      () => setGpsStatus('No pudimos leer tu GPS. Revisa los permisos de ubicación.'),
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  if (!currentUserId) {
    return (
      <div className="max-w-xl mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
        <h1 className="font-display text-2xl font-extrabold">Publicar en Vértice Vivo</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Para proteger a la comunidad de La Cruz, necesitas iniciar sesión o crear tu cuenta antes de publicar.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#16b84e] text-white font-bold text-sm hover:bg-[#13a043] transition-colors cursor-pointer"
        >
          Iniciar sesión o registrarse
        </button>
      </div>
    );
  }

  const isEvento = category === 'eventos';
  const isEmpleo = category === 'empleo';
  const isCalendario = category === 'calendario';
  const isMascota = category === 'mascotas';
  const isPerdido = category === 'perdidos';
  const isLugar = category === 'lugares';
  const isFarmacia = category === 'farmacias_turno';
  const isMall = category === 'mall';
  const isContactOptional = isEvento || isCalendario || isLugar || category === 'bolsa';

  const toggleJobDay = (day: string) => {
    setJobDays((prev) => (prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]));
  };

  const handleUploadSingleMedia = async (
    file: File,
    kind: 'banner' | 'job'
  ) => {
    if (!currentUserId) return;
    setErrorMsg(null);
    if (kind === 'banner') setUploadingBanner(true);
    else setUploadingJobPhoto(true);

    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);

    if (kind === 'banner') setUploadingBanner(false);
    else setUploadingJobPhoto(false);

    if (error || !url) {
      setErrorMsg(error || 'No se pudo subir la imagen.');
      return;
    }

    if (kind === 'banner') setEventBannerUrl(url);
    else setJobPhotoUrl(url);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (isLockedOutOfLocation) {
      setErrorMsg(
        `Tu cuenta está registrada en ${formatLocationLabel(
          registeredLocation
        )}. Regresa a tu ciudad para publicar.`
      );
      return;
    }

    if (!title.trim() || !description.trim()) {
      setErrorMsg('Completa el título y la descripción.');
      return;
    }

    if (isEmpleo) {
      if (!jobPhotoUrl.trim()) {
        setErrorMsg('Sube una foto del rostro de la persona para publicar en Empleo.');
        return;
      }
      if (!jobPersonName.trim() || !jobProfession.trim() || !jobActivities.trim()) {
        setErrorMsg('Completa nombre, profesión y actividades que realiza para el empleo.');
        return;
      }
      if (!contact.trim()) {
        setErrorMsg('Ingresa un número celular o WhatsApp de contacto.');
        return;
      }
    }

    const targetLocation = registeredLocation || activeLocation;
    const specs: Record<string, string> = {
      Departamento: targetLocation.department,
      Municipio: targetLocation.municipality,
      'Ubicación clave': getLocationKey(targetLocation),
    };
    let images: string[] = [];
    let imageLabels: string[] = [];

    if (isEvento) {
      if (eventDate.trim()) specs['Fecha del evento'] = eventDate.trim();
      if (eventTime.trim()) specs['Hora'] = eventTime.trim();
      if (eventBannerUrl.trim()) {
        images = [eventBannerUrl.trim()];
        imageLabels = ['Banner / GIF'];
      }
    } else if (isEmpleo) {
      specs['Nombre'] = jobPersonName.trim();
      specs['Profesión'] = jobProfession.trim();
      specs['Actividades'] = jobActivities.trim();
      if (jobRate.trim()) specs['Valor por trabajo'] = formatCOP(jobRate.trim());
      if (jobDays.length > 0) specs['Días disponibles'] = jobDays.join(', ');
      if (jobPhotoUrl.trim()) {
        images = [jobPhotoUrl.trim()];
        imageLabels = ['Foto del rostro / persona'];
      }
    } else if (category === 'vehiculos') {
      if (vehType) specs['Tipo'] = vehType;
      if (vehModel.trim()) specs['Modelo / Línea'] = vehModel.trim();
      if (vehYear.trim()) specs['Año'] = vehYear.trim();
      if (vehCC.trim()) specs['Cilindraje'] = vehCC.trim();
      if (vehColor.trim()) specs['Color'] = vehColor.trim();
      if (vehPapers.trim()) specs['Tarjetas y papeles'] = vehPapers.trim();
      if (vehLuxuries.trim()) specs['Lujos y accesorios'] = vehLuxuries.trim();
    } else if (category === 'inmuebles') {
      const modeLabel =
        propMode === 'permuta' ? 'Permuta' : propMode === 'alquiler' ? 'Alquiler' : 'Venta';
      specs['Modalidad'] = modeLabel;
      if (propType) specs['Tipo de predio'] = propType;
      if (propHeight.trim()) specs['Altura'] = propHeight.trim();
      if (propDepth.trim()) specs['Profundidad'] = propDepth.trim();
      if (propWidth.trim()) specs['Ancho'] = propWidth.trim();
      if (propFloors.trim()) specs['Pisos'] = propFloors.trim();
      if (propImprovements.trim()) specs['Adecuaciones'] = propImprovements.trim();
    } else {
      if (brandModel.trim()) specs['Marca / Referencia'] = brandModel.trim();
      if (itemCondition.trim()) specs['Estado'] = itemCondition.trim();
      if (objHeight.trim()) specs['Altura'] = objHeight.trim();
      if (objDepth.trim()) specs['Profundidad'] = objDepth.trim();
      if (objWidth.trim()) specs['Ancho'] = objWidth.trim();
      if (objExtra.trim()) specs['Detalle adicional'] = objExtra.trim();
      if (category === 'anuncios' && eventDate.trim()) {
        specs['Fecha del evento'] = eventDate.trim();
      }
      if (category === 'anuncios' && eventTime.trim()) {
        specs['Hora'] = eventTime.trim();
      }
    }

    const allowSixPhotos = [
      'compra_venta',
      'vehiculos',
      'inmuebles',
      'campo',
      'directorio',
      'mascotas',
      'perdidos',
      'lugares',
      'mall',
      'anuncios',
      'servicios',
      'farmacias_turno',
      'bolsa',
    ].includes(category);
    if (allowSixPhotos) {
      const packed = packPhotoSlots(photoSlots);
      images = packed.images;
      imageLabels = packed.imageLabels;
    }

    if (isCalendario) {
      if (eventDate.trim()) specs['Fecha del evento'] = eventDate.trim();
      if (eventTime.trim()) specs['Hora'] = eventTime.trim();
    }
    if (isLugar) {
      specs['Categoría'] = placeCategory;
    }
    if (isMascota) {
      specs['Especie'] = petAnimal;
      if (petName.trim()) specs['Nombre mascota'] = petName.trim();
      if (petBreed.trim()) specs['Raza'] = petBreed.trim();
      if (petColor.trim()) specs['Color'] = petColor.trim();
      if (petAge.trim()) specs['Edad'] = petAge.trim();
      specs['Vacunado'] = petVaccinated ? 'Sí' : 'No';
    }
    if (isPerdido) {
      specs['Tipo de objeto'] = lostItemType;
      if (lostColor.trim()) specs['Color'] = lostColor.trim();
      if (lostPlace.trim()) specs['Lugar'] = lostPlace.trim();
      if (lostDate.trim()) specs['Fecha'] = lostDate.trim();
    }
    if (isFarmacia) {
      specs['Turno'] = pharmacy24h ? '24 Horas' : 'Turno especial';
      specs['Dirección'] = pharmacyAddress.trim() || zone;
    }
    if (isMall) {
      specs['Modalidad tienda'] = mallStoreType === 'virtual' ? 'Virtual' : 'Física';
    }

    const paymentMethods: PaymentMethodsMeta | undefined =
      !isEvento && includePayment && (nequiNumber.trim() || bankAccountNumber.trim())
        ? {
            nequiNumber: nequiNumber.trim() || undefined,
            nequiHolder: nequiHolder.trim() || undefined,
            bankName: bankAccountNumber.trim() ? bankName : undefined,
            bankAccountType: bankAccountNumber.trim() ? bankAccountType : undefined,
            bankAccountNumber: bankAccountNumber.trim() || undefined,
            bankHolder: bankAccountNumber.trim() ? bankHolder.trim() || undefined : undefined,
          }
        : undefined;

    const encodedDescription = encodePostDescription(description, {
      images,
      imageLabels,
      bannerImage: isEvento && eventBannerUrl.trim() ? eventBannerUrl.trim() : undefined,
      intent: isEmpleo ? 'servicio' : intent,
      specs,
      authorName: profile?.display_name || 'Vecino de La Cruz',
      authorAvatar: profile?.avatar_url || undefined,
      propertyMode: category === 'inmuebles' ? propMode : undefined,
      storeType: isMall ? mallStoreType : undefined,
      storeLat: ['inmuebles', 'directorio', 'servicios', 'farmacias_turno', 'mall'].includes(category) ? postCoords?.lat : undefined,
      storeLng: ['inmuebles', 'directorio', 'servicios', 'farmacias_turno', 'mall'].includes(category) ? postCoords?.lng : undefined,
      storeAddress: isFarmacia ? pharmacyAddress.trim() || zone : undefined,
      paymentMethods,
      jobInfo: isEmpleo
        ? {
            personName: jobPersonName.trim(),
            profession: jobProfession.trim(),
            activities: jobActivities.trim(),
            ratePerJob: jobRate.trim(),
            workDays: jobDays,
          }
        : undefined,
      petInfo: isMascota
        ? {
            animal: petAnimal,
            petName: petName.trim() || title.trim(),
            breed: petBreed.trim() || 'Por confirmar',
            color: petColor.trim() || 'Por confirmar',
            ageYears: petAge.trim() || 'Por confirmar',
            vaccinated: petVaccinated,
          }
        : undefined,
      lostItemInfo: isPerdido
        ? {
            itemType: lostItemType,
            color: lostColor.trim() || 'Por confirmar',
            dimensions: objWidth.trim() || 'Estándar',
            foundDate: lostDate || new Date().toISOString().slice(0, 10),
            foundPlace: lostPlace.trim() || zone,
            finderPhone: contact.trim() || profile?.phone || '',
          }
        : undefined,
      pharmacyInfo: isFarmacia
        ? {
            is24h: pharmacy24h,
            scheduleText: pharmacy24h ? '24 horas' : 'Turno especial',
            dutyDate: new Date().toISOString().slice(0, 10),
            address: pharmacyAddress.trim() || zone,
            phoneCall: contact.trim() || profile?.phone || '',
            whatsapp: contact.trim() || profile?.phone || '',
            deliveryAvailable: true,
          }
        : undefined,
    });

    setSubmitting(true);
    const { error, record } = await publishPostDirectly({
      owner_id: currentUserId,
      category,
      title: title.trim().slice(0, 120),
      description: encodedDescription,
      price: isEvento || isCalendario || isLugar ? null : isEmpleo ? jobRate.trim() || null : isMascota ? 'Adopción responsable' : isPerdido ? 'Encontrado / Perdido' : price.trim() || null,
      contact: isEvento ? null : contact.trim() || profile?.phone || null,
      zone,
    });
    setSubmitting(false);

    if (error) {
      setErrorMsg(
        `No se pudo guardar la publicación: ${error.message}. Verifica tu conexión o inicia sesión de nuevo.`
      );
      return;
    }

    const savedCat = category;
    setLastPublishedCategory(savedCat);
    const savedCatLabel = PUBLISH_CATEGORIES.find((c) => c.id === savedCat)?.label || savedCat;
    setSuccessMsg(
      `¡Publicado en "${savedCatLabel}"! Ya aparece en vivo para toda la comunidad y en otros celulares.`
    );
    setTitle('');
    setDescription('');
    setPrice('');
    setEventDate('');
    setEventTime('');
    setEventBannerUrl('');
    setJobProfession('');
    setJobActivities('');
    setJobRate('');
    setJobPhotoUrl('');
    setPetName('');
    setPetBreed('');
    setPetColor('');
    setPetAge('');
    setLostColor('');
    setLostPlace('');
    setPharmacyAddress('');
    setPhotoSlots(EMPTY_PHOTO_SLOTS);
    onPublished(record, savedCat);
  };

  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div>
        <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          Publicar anuncio
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Publicando como <b>{profile?.display_name || 'Vecino de La Cruz'}</b> en{' '}
          <b>{formatLocationLabel(registeredLocation || activeLocation)}</b> · Tu publicación sale en vivo de inmediato.
        </p>
      </div>

      {isLockedOutOfLocation && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-300 dark:border-amber-800 text-sm text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-2">
            <Lock className="w-5 h-5 shrink-0 mt-0.5" />
            <span>
              Estás explorando <b>{formatLocationLabel(activeLocation)}</b>, pero tu cuenta está registrada en{' '}
              <b>{formatLocationLabel(registeredLocation)}</b>. No puedes publicar en otro municipio.
            </span>
          </div>
          {onReturnHomeLocation && (
            <button
              type="button"
              onClick={onReturnHomeLocation}
              className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] text-white text-xs font-bold cursor-pointer whitespace-nowrap"
            >
              Regresar a {formatLocationLabel(registeredLocation)}
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 rounded-2xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-sm text-amber-800 dark:text-amber-200">
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-start gap-2.5">
            <CheckCircle2 className="w-5 h-5 text-[#16b84e] shrink-0 mt-0.5" />
            <span>{successMsg}</span>
          </div>
          {onNavigate && lastPublishedCategory && (() => {
            const catMeta = PUBLISH_CATEGORIES.find((c) => c.id === lastPublishedCategory);
            if (!catMeta) return null;
            return (
              <button
                type="button"
                onClick={() => onNavigate(catMeta.screen, catMeta.screen === 'marketplace' ? lastPublishedCategory : undefined)}
                className="min-h-[36px] px-3.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold cursor-pointer whitespace-nowrap"
              >
                Ver en {catMeta.label.split(' (')[0]}
              </button>
            );
          })()}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm"
      >
        {/* Intent selector (not needed for Eventos) */}
        {!isEvento && (
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
              ¿Qué deseas hacer?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {[
                { id: 'venta' as const, label: 'Vender / Ofrecer' },
                { id: 'compra' as const, label: 'Busco / Compro' },
                { id: 'servicio' as const, label: 'Prestar Servicio' },
              ].map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setIntent(opt.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                    intent === opt.id
                      ? 'bg-[#16b84e] border-[#16b84e] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Categoría *
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {PUBLISH_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Zona / Vereda *
            </label>
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {LA_CRUZ_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {isEmpleo
              ? 'Nombre del trabajo o vacante *'
              : isEvento
                ? 'Título del evento o eslogan *'
                : 'Título del anuncio *'}
          </label>
          <input
            type="text"
            required
            maxLength={120}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isEmpleo
                ? 'Ej. Maestro de obra, Recolector de café, Estilista a domicilio...'
                : isEvento
                  ? 'Ej. Gran Festival Campesino de La Cruz · ¡Te esperamos!'
                  : 'Ej. Moto Yamaha FZ 150, Casa esquinera en La Pola, Nevera Samsung...'
            }
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            {isEvento ? 'Descripción y eslogan del evento *' : 'Descripción detallada *'}
          </label>
          <textarea
            required
            rows={3}
            maxLength={1800}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isEvento
                ? 'Escribe el eslogan, lugar exacto, invitados y detalle del evento...'
                : isEmpleo
                  ? 'Describe en qué consiste el trabajo o tu experiencia...'
                  : 'Describe estado, historia, horarios o condiciones...'
            }
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />
        </div>

        {/* EVENTOS: Fecha, Hora + Banner / GIF / Imagen */}
        {isEvento && (
          <div className="space-y-4">
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
                Fecha y hora del evento
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Fecha del evento *
                  </label>
                  <input
                    type="date"
                    value={eventDate}
                    onChange={(e) => setEventDate(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Hora
                  </label>
                  <input
                    type="time"
                    value={eventTime}
                    onChange={(e) => setEventTime(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e] flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4" />
                  <span>Banner, GIF animado o Imagen del evento / eslogan</span>
                </p>
                {eventBannerUrl && (
                  <button
                    type="button"
                    onClick={() => setEventBannerUrl('')}
                    className="text-xs font-semibold text-amber-600 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>quitar</span>
                  </button>
                )}
              </div>

              {eventBannerUrl ? (
                <div className="rounded-2xl overflow-hidden border border-emerald-200 dark:border-emerald-800 bg-white dark:bg-slate-900 max-h-64 flex items-center justify-center">
                  <img
                    src={eventBannerUrl}
                    alt="Banner del evento"
                    className="w-full max-h-64 object-contain"
                  />
                </div>
              ) : (
                <label className="flex flex-col items-center justify-center gap-2 min-h-[130px] rounded-2xl border-2 border-dashed border-emerald-300 dark:border-emerald-800 bg-white/80 dark:bg-slate-900/60 p-4 text-center cursor-pointer hover:border-[#16b84e] transition-colors">
                  <ImagePlus className="w-8 h-8 text-[#16b84e]" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {uploadingBanner
                      ? 'Subiendo banner / GIF...'
                      : 'Toca aquí para subir tu Banner, GIF o Imagen'}
                  </span>
                  <span className="text-[11px] text-slate-500">
                    Admite JPG, PNG, WEBP o GIF animado (hasta 6 MB)
                  </span>
                  <input
                    type="file"
                    accept="image/*,.gif"
                    className="hidden"
                    disabled={uploadingBanner}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadSingleMedia(file, 'banner');
                    }}
                  />
                </label>
              )}
            </div>
          </div>
        )}

        {/* EMPLEO: Características dedicadas — campos vacíos por defecto, foto del rostro obligatoria */}
        {isEmpleo && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e] flex items-center gap-1.5">
                <Briefcase className="w-4 h-4" />
                <span>Características del empleo y trabajador</span>
              </p>
              {(profile?.display_name || profile?.phone) && (
                <button
                  type="button"
                  onClick={() => {
                    if (profile?.display_name) setJobPersonName(profile.display_name);
                    if (profile?.phone) setContact(profile.phone);
                  }}
                  className="min-h-[30px] px-2.5 py-1 rounded-lg border border-[#16b84e]/50 bg-emerald-50 dark:bg-emerald-950/35 text-[#117a36] dark:text-[#16b84e] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                >
                  <User className="w-3 h-3" />
                  <span>Usar mis datos (autollenado)</span>
                </button>
              )}
            </div>

            {/* Foto del rostro / persona */}
            <div className="space-y-1.5">
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-200">
                Foto del rostro / persona *
              </label>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Obligatorio: sube una foto clara del rostro de la persona que ofrece o solicita el empleo.
              </p>
              {jobPhotoUrl ? (
                <div className="relative h-48 w-48 mx-auto rounded-2xl overflow-hidden border-2 border-[#16b84e] bg-white dark:bg-slate-900">
                  <img
                    src={jobPhotoUrl}
                    alt="Foto del rostro / persona"
                    className="w-full h-full object-cover object-top"
                  />
                  <button
                    type="button"
                    onClick={() => setJobPhotoUrl('')}
                    aria-label="Quitar foto del rostro"
                    className="absolute top-2 right-2 w-8 h-8 rounded-xl bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ) : (
                <label className="min-h-[112px] rounded-2xl border-2 border-dashed border-[#16b84e]/60 bg-white dark:bg-slate-900 flex flex-col items-center justify-center gap-1.5 p-3 cursor-pointer hover:border-[#16b84e] transition-colors">
                  <User className="w-7 h-7 text-[#16b84e]" />
                  <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                    {uploadingJobPhoto ? 'Subiendo foto...' : 'Subir foto del rostro de la persona'}
                  </span>
                  <span className="text-[10px] text-slate-500">JPG, PNG o WEBP · rostro visible</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    disabled={uploadingJobPhoto}
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleUploadSingleMedia(file, 'job');
                    }}
                  />
                </label>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Nombre completo *
                </label>
                <input
                  type="text"
                  required
                  value={jobPersonName}
                  onChange={(e) => setJobPersonName(e.target.value)}
                  placeholder="Escribe el nombre completo"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Profesión / Oficio *
                </label>
                <input
                  type="text"
                  required
                  value={jobProfession}
                  onChange={(e) => setJobProfession(e.target.value)}
                  placeholder="Escribe la profesión u oficio"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Actividades que realiza *
                </label>
                <textarea
                  rows={2}
                  required
                  value={jobActivities}
                  onChange={(e) => setJobActivities(e.target.value)}
                  placeholder="Describe las labores, experiencia o tareas que realizas"
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Valor que cobra por trabajo o jornada (COP, opcional)
                </label>
                <input
                  type="number"
                  value={jobRate}
                  onChange={(e) => setJobRate(e.target.value)}
                  placeholder="Valor en pesos colombianos"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400">
                Días que puede trabajar
              </label>
              <div className="flex flex-wrap gap-1.5">
                {WORK_DAYS.map((day) => {
                  const selected = jobDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleJobDay(day)}
                      className={`min-h-[34px] px-3 py-1 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#16b84e] border-[#16b84e] text-white'
                          : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Vehicle specs */}
        {category === 'vehiculos' && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Características de Automóvil, Moto o Carro
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Tipo de vehículo
                </label>
                <select
                  value={vehType}
                  onChange={(e) => setVehType(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="Moto">Moto</option>
                  <option value="Automóvil">Automóvil</option>
                  <option value="Camioneta">Camioneta</option>
                  <option value="Camión / Carga">Camión / Carga</option>
                  <option value="Maquinaria">Maquinaria agrícola / vial</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Modelo / Marca y línea
                </label>
                <input
                  type="text"
                  value={vehModel}
                  onChange={(e) => setVehModel(e.target.value)}
                  placeholder="Ej. Yamaha FZ 2.0 / Mazda 3"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Año
                </label>
                <input
                  type="text"
                  value={vehYear}
                  onChange={(e) => setVehYear(e.target.value)}
                  placeholder="Ej. 2022"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Cilindraje
                </label>
                <input
                  type="text"
                  value={vehCC}
                  onChange={(e) => setVehCC(e.target.value)}
                  placeholder="Ej. 150 cc / 1.600 cc"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Color
                </label>
                <input
                  type="text"
                  value={vehColor}
                  onChange={(e) => setVehColor(e.target.value)}
                  placeholder="Ej. Negro mate / Rojo"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Tarjetas y papeles
                </label>
                <input
                  type="text"
                  value={vehPapers}
                  onChange={(e) => setVehPapers(e.target.value)}
                  placeholder="Tarjeta de propiedad, SOAT, Tecno al día"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Lujos y accesorios
                </label>
                <input
                  type="text"
                  value={vehLuxuries}
                  onChange={(e) => setVehLuxuries(e.target.value)}
                  placeholder="Ej. Rines de lujo, exploradoras LED, alarma, maletero, vidrios eléctricos..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* Property specs */}
        {category === 'inmuebles' && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Características del Predio o Propiedad
            </p>
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                Modalidad del inmueble *
              </label>
              <div className="grid grid-cols-3 gap-2">
                {([
                  { id: 'venta', label: 'Venta' },
                  { id: 'permuta', label: 'Permuta' },
                  { id: 'alquiler', label: 'Alquiler' },
                ] as const).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPropMode(opt.id)}
                    className={`min-h-[42px] px-3 py-2 rounded-xl text-xs font-bold border transition-colors cursor-pointer ${
                      propMode === opt.id
                        ? 'bg-[#16b84e] border-[#16b84e] text-white'
                        : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Tipo de predio
                </label>
                <select
                  value={propType}
                  onChange={(e) => setPropType(e.target.value)}
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="Casa">Casa</option>
                  <option value="Apartamento">Apartamento</option>
                  <option value="Local comercial">Local comercial</option>
                  <option value="Lote">Lote</option>
                  <option value="Finca / Terreno">Finca / Terreno</option>
                  <option value="Bodega / Habitación">Bodega / Habitación</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Pisos
                </label>
                <input
                  type="text"
                  value={propFloors}
                  onChange={(e) => setPropFloors(e.target.value)}
                  placeholder="Ej. 2 pisos · cerámica"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Altura
                </label>
                <input
                  type="text"
                  value={propHeight}
                  onChange={(e) => setPropHeight(e.target.value)}
                  placeholder="Ej. 2.80 m por planta"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Profundidad
                </label>
                <input
                  type="text"
                  value={propDepth}
                  onChange={(e) => setPropDepth(e.target.value)}
                  placeholder="Ej. 20 m de fondo"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Ancho
                </label>
                <input
                  type="text"
                  value={propWidth}
                  onChange={(e) => setPropWidth(e.target.value)}
                  placeholder="Ej. 8 m de frente"
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Adecuaciones
                </label>
                <input
                  type="text"
                  value={propImprovements}
                  onChange={(e) => setPropImprovements(e.target.value)}
                  placeholder="Cocina integral, patio, servicios, garaje..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {category === 'anuncios' && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Fecha y hora en el Calendario (opcional)
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>
        )}

        {isCalendario && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Fecha y hora en el Calendario
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="date"
                required
                value={eventDate}
                onChange={(e) => setEventDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
              <input
                type="time"
                value={eventTime}
                onChange={(e) => setEventTime(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>
        )}

        {isMascota && (
          <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/70 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Datos de la mascota en adopción
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={petAnimal}
                onChange={(e) => setPetAnimal(e.target.value as 'Perro' | 'Gato' | 'Otro')}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="Perro">Perro</option>
                <option value="Gato">Gato</option>
                <option value="Otro">Otro animal</option>
              </select>
              <input
                type="text"
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="Nombre de la mascota"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="text"
                value={petBreed}
                onChange={(e) => setPetBreed(e.target.value)}
                placeholder="Raza"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="text"
                value={petColor}
                onChange={(e) => setPetColor(e.target.value)}
                placeholder="Color"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="text"
                value={petAge}
                onChange={(e) => setPetAge(e.target.value)}
                placeholder="Edad (ej. 6 meses)"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <button
                type="button"
                onClick={() => setPetVaccinated((v) => !v)}
                className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                  petVaccinated
                    ? 'bg-[#16b84e] border-[#16b84e] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                }`}
              >
                {petVaccinated ? 'Vacunado: Sí' : 'Vacunado: No / pendiente'}
              </button>
            </div>
          </div>
        )}

        {isPerdido && (
          <div className="rounded-2xl bg-amber-50/70 dark:bg-amber-950/25 border border-amber-200 dark:border-amber-800/70 p-4 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-amber-700 dark:text-[#ffd62e]">
              Detalles del objeto perdido o encontrado
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <select
                value={lostItemType}
                onChange={(e) => setLostItemType(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="Llaves">Llaves</option>
                <option value="Celular">Celular</option>
                <option value="Billetera">Billetera</option>
                <option value="Documentos / Cédula">Documentos / Cédula</option>
                <option value="Bolso / Mochila">Bolso / Mochila</option>
                <option value="Ropa / Accesorios">Ropa / Accesorios</option>
                <option value="Otro objeto">Otro objeto</option>
              </select>
              <input
                type="text"
                value={lostColor}
                onChange={(e) => setLostColor(e.target.value)}
                placeholder="Color del objeto"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="text"
                value={lostPlace}
                onChange={(e) => setLostPlace(e.target.value)}
                placeholder="Lugar donde se perdió o encontró"
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
              <input
                type="date"
                value={lostDate}
                onChange={(e) => setLostDate(e.target.value)}
                className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>
        )}

        {isLugar && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <label className="block text-xs font-bold uppercase tracking-wider text-[#16b84e]">
              Categoría del lugar o fotografía
            </label>
            <select
              value={placeCategory}
              onChange={(e) => setPlaceCategory(e.target.value)}
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="Lugares turísticos">Lugares turísticos</option>
              <option value="Paisajes">Paisajes</option>
              <option value="Ocasos">Ocasos</option>
              <option value="Montañas">Montañas</option>
            </select>
          </div>
        )}

        {isFarmacia && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              value={pharmacyAddress}
              onChange={(e) => setPharmacyAddress(e.target.value)}
              placeholder="Dirección exacta de la farmacia"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <button
              type="button"
              onClick={() => setPharmacy24h((v) => !v)}
              className={`min-h-[42px] px-3 py-2 rounded-xl border text-xs font-bold cursor-pointer ${
                pharmacy24h
                  ? 'bg-[#16b84e] border-[#16b84e] text-white'
                  : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
              }`}
            >
              {pharmacy24h ? 'Atención: 24 horas' : 'Atención: Horario de turno'}
            </button>
          </div>
        )}

        {isMall && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-2">
            <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">Tipo de tienda</p>
            <div className="grid grid-cols-2 gap-2">
              {([
                { id: 'virtual' as const, label: 'Tienda virtual' },
                { id: 'fisica' as const, label: 'Local físico' },
              ]).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMallStoreType(opt.id)}
                  className={`min-h-[40px] rounded-xl border text-xs font-bold cursor-pointer ${
                    mallStoreType === opt.id
                      ? 'bg-[#16b84e] border-[#16b84e] text-white'
                      : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Generic Object Measures (excluded for specialized modules) */}
        {category !== 'vehiculos' &&
          category !== 'inmuebles' &&
          !isEvento &&
          !isEmpleo &&
          !isCalendario &&
          !isMascota &&
          !isLugar &&
          !isFarmacia &&
          !isMall && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#16b84e]">
                Medidas y características del objeto o artículo
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  type="text"
                  value={brandModel}
                  onChange={(e) => setBrandModel(e.target.value)}
                  placeholder="Marca / Referencia"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={itemCondition}
                  onChange={(e) => setItemCondition(e.target.value)}
                  placeholder="Estado (Nuevo / Usado)"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={objExtra}
                  onChange={(e) => setObjExtra(e.target.value)}
                  placeholder="Color / Material / Peso"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={objHeight}
                  onChange={(e) => setObjHeight(e.target.value)}
                  placeholder="Altura (ej. 80 cm)"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={objDepth}
                  onChange={(e) => setObjDepth(e.target.value)}
                  placeholder="Profundidad (ej. 50 cm)"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <input
                  type="text"
                  value={objWidth}
                  onChange={(e) => setObjWidth(e.target.value)}
                  placeholder="Ancho (ej. 60 cm)"
                  className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>
          )}

        {/* Valor COP & Celular (hidden on Eventos/Calendario/Lugares; Valor COP hidden on Empleo/Mascotas/Perdidos) */}
        {!isEvento && (
          <div className={`grid grid-cols-1 ${isEmpleo || isCalendario || isLugar || isMascota || isPerdido ? '' : 'sm:grid-cols-2'} gap-3`}>
            {!isEmpleo && !isCalendario && !isLugar && !isMascota && !isPerdido && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Valor en COP (opcional)
                </label>
                <input
                  type="text"
                  value={price}
                  onChange={(e) => setPrice(e.target.value)}
                  placeholder="Ej. 6500000"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                Celular / WhatsApp de contacto {isContactOptional ? '(opcional)' : '*'}
              </label>
              <input
                type="tel"
                required={!isContactOptional}
                value={contact}
                onChange={(e) => setContact(e.target.value)}
                placeholder="Número de WhatsApp (10 dígitos)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>
        )}

        {/* Optional Nequi & Bank Account (hidden on Eventos) */}
        {!isEvento && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Smartphone className="w-4 h-4 text-[#16b84e]" />
                <span className="text-xs font-bold text-slate-900 dark:text-white">
                  Enlace Nequi y cuenta bancaria para transferencias
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIncludePayment((v) => !v)}
                className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                  includePayment
                    ? 'bg-[#16b84e] text-white'
                    : 'bg-white dark:bg-slate-800 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {includePayment ? 'incluido en anuncio' : 'agregar nequi / banco'}
              </button>
            </div>

            {includePayment && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Número Nequi (10 dígitos)
                  </label>
                  <input
                    type="tel"
                    value={nequiNumber}
                    onChange={(e) => setNequiNumber(e.target.value)}
                    placeholder="Tu número Nequi (10 dígitos)"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Titular Nequi
                  </label>
                  <input
                    type="text"
                    value={nequiHolder}
                    onChange={(e) => setNequiHolder(e.target.value)}
                    placeholder="Nombre del titular"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    <Landmark className="w-3.5 h-3.5 inline mr-1 text-[#16b84e]" />
                    Banco
                  </label>
                  <select
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="Bancolombia">Bancolombia</option>
                    <option value="Banco Agrario">Banco Agrario</option>
                    <option value="Davivienda">Davivienda / Daviplata</option>
                    <option value="Banco de Bogotá">Banco de Bogotá</option>
                    <option value="BBVA">BBVA</option>
                    <option value="Otro banco">Otro banco</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Tipo y número de cuenta
                  </label>
                  <div className="flex gap-1.5">
                    <select
                      value={bankAccountType}
                      onChange={(e) => setBankAccountType(e.target.value as 'Ahorros' | 'Corriente')}
                      className="min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="Ahorros">Ahorros</option>
                      <option value="Corriente">Corriente</option>
                    </select>
                    <input
                      type="text"
                      value={bankAccountNumber}
                      onChange={(e) => setBankAccountNumber(e.target.value)}
                      placeholder="Número de cuenta"
                      className="flex-1 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                    />
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <input
                    type="text"
                    value={bankHolder}
                    onChange={(e) => setBankHolder(e.target.value)}
                    placeholder="Titular de la cuenta bancaria"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {/* Optional GPS location attach (Inmuebles, Directorio / Negocios, Servicios) */}
        {['inmuebles', 'directorio', 'servicios'].includes(category) && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-sky-50/70 dark:bg-sky-950/25 border border-sky-200 dark:border-sky-800/60 p-3.5">
            <div className="space-y-0.5 text-xs">
              <p className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#16b84e]" />
                <span>Adjuntar ubicación GPS (para Google Maps)</span>
              </p>
              <p className="text-[11px] text-slate-600 dark:text-slate-300">
                {gpsStatus || 'Permite que los vecinos abran la ubicación exacta en Google Maps.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={capturePostGps}
                className="min-h-[38px] px-3.5 py-1.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Usar mi GPS</span>
              </button>
              {postCoords && (
                <button
                  type="button"
                  onClick={() => {
                    setPostCoords(null);
                    setGpsStatus(null);
                  }}
                  className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>
        )}

        {/* 6 Angle Photos for all visual categories */}
        {[
          'compra_venta',
          'vehiculos',
          'inmuebles',
          'campo',
          'directorio',
          'mascotas',
          'perdidos',
          'lugares',
          'mall',
          'anuncios',
          'servicios',
          'farmacias_turno',
          'bolsa',
        ].includes(category) && (
          <SixPhotoUploader
            userId={currentUserId}
            slots={photoSlots}
            onChange={setPhotoSlots}
          />
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[50px] px-6 py-3 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-display font-bold text-base shadow-md transition-colors cursor-pointer disabled:opacity-60"
        >
          {submitting ? 'Enviando a Supabase...' : 'Publicar anuncio'}
        </button>
      </form>
    </div>
  );
};
