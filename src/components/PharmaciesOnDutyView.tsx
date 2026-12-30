import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Eye,
  LocateFixed,
  MapPin,
  MessageCircle,
  Phone,
  Pill,
  Plus,
  Search,
  Truck,
  X,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { ParsedPost, ProfileRecord } from '../types';

interface PharmaciesOnDutyViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  onRefreshPosts: () => void;
  onRequireAuth: () => void;
  onOpenPost?: (post: ParsedPost) => void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    postId?: string;
    postTitle?: string;
  }) => void;
}

export const PharmaciesOnDutyView: React.FC<PharmaciesOnDutyViewProps> = ({
  posts,
  currentUserId,
  profile,
  isGuest,
  onRefreshPosts,
  onRequireAuth,
  onOpenPost,
  onOpenPrivateMessage,
}) => {
  const [filter24hOnly, setFilter24hOnly] = useState(false);
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Registration form
  const todayStr = new Date().toISOString().slice(0, 10);
  const [pharmacyName, setPharmacyName] = useState('');
  const [address, setAddress] = useState('');
  const [zone, setZone] = useState<string>(profile?.zone || LA_CRUZ_ZONES[0]);
  const [is24h, setIs24h] = useState(true);
  const [dutyDate, setDutyDate] = useState(todayStr);
  const [scheduleText, setScheduleText] = useState('Atención continua 24 horas');
  const [whatsapp, setWhatsapp] = useState('');
  const [phoneCall, setPhoneCall] = useState('');
  const [deliveryAvailable, setDeliveryAvailable] = useState(true);
  const [notes, setNotes] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [pharmacyCoords, setPharmacyCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const [uploadingPhoto, setUploadingPhoto] = useState(false);

  const handlePhotoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !currentUserId) return;
    setUploadingPhoto(true);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
    setUploadingPhoto(false);
    if (error || !url) {
      setFeedback({ text: error || 'No se pudo subir la foto. Prueba con otra imagen.', isError: true });
      return;
    }
    setPhotoDataUrl(url);
  };

  const capturePharmacyGps = () => {
    if (!navigator.geolocation) {
      setGpsStatus('Tu navegador no permite capturar ubicación GPS.');
      return;
    }
    setGpsStatus('Obteniendo ubicación...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setPharmacyCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus(`GPS fijado: ${pos.coords.latitude.toFixed(5)}, ${pos.coords.longitude.toFixed(5)}`);
      },
      () => setGpsStatus('No pudimos leer tu GPS. Revisa los permisos de ubicación.'),
      { enableHighAccuracy: true, timeout: 9000 }
    );
  };

  const pharmacies = useMemo(() => {
    const list = posts
      .filter((p) => p.category === 'farmacias_turno')
      .sort((a, b) => {
        const a24 = a.meta.pharmacyInfo?.is24h ? 1 : 0;
        const b24 = b.meta.pharmacyInfo?.is24h ? 1 : 0;
        if (b24 !== a24) return b24 - a24;
        return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
      });

    return list.filter((p) => {
      if (filter24hOnly && !p.meta.pharmacyInfo?.is24h) return false;
      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${p.title} ${p.zone} ${p.meta.pharmacyInfo?.address || ''} ${p.cleanDescription}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, filter24hOnly, query]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!pharmacyName.trim()) {
      setFeedback({ text: 'Escribe el nombre de la farmacia o droguería.', isError: true });
      return;
    }
    if (!whatsapp.trim() && !phoneCall.trim()) {
      setFeedback({ text: 'Agrega al menos un número de WhatsApp o teléfono para llamar.', isError: true });
      return;
    }

    setSaving(true);
    setFeedback(null);

    const encoded = encodePostDescription(
      notes.trim() || `${is24h ? 'Farmacia de turno 24 horas' : scheduleText.trim() || 'Farmacia de turno'} en ${address.trim() || zone}.`,
      {
        intent: 'servicio',
        images: photoDataUrl ? [photoDataUrl] : undefined,
        authorName: profile?.display_name || 'Farmacia de La Cruz',
        authorAvatar: profile?.avatar_url || undefined,
        storeLat: pharmacyCoords?.lat,
        storeLng: pharmacyCoords?.lng,
        storeAddress: address.trim() || zone,
        pharmacyInfo: {
          is24h,
          scheduleText: is24h ? '24 horas' : scheduleText.trim() || 'Horario de turno',
          dutyDate: dutyDate || todayStr,
          address: address.trim() || zone,
          phoneCall: phoneCall.trim() || whatsapp.trim(),
          whatsapp: whatsapp.trim() || phoneCall.trim(),
          deliveryAvailable,
        },
        specs: {
          Turno: is24h ? '24 Horas' : scheduleText.trim() || 'Turno especial',
          Fecha: dutyDate || todayStr,
          Dirección: address.trim() || zone,
          Domicilio: deliveryAvailable ? 'Sí' : 'No',
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'farmacias_turno',
      title: pharmacyName.trim().slice(0, 120),
      description: encoded,
      price: null,
      contact: (whatsapp.trim() || phoneCall.trim()).slice(0, 40),
      zone,
    });

    setSaving(false);
    if (error) {
      setFeedback({ text: `No se pudo publicar el turno: ${error.message}`, isError: true });
      return;
    }

    setPharmacyName('');
    setAddress('');
    setWhatsapp('');
    setPhoneCall('');
    setNotes('');
    setPhotoDataUrl(null);
    setPharmacyCoords(null);
    setGpsStatus(null);
    setIs24h(true);
    setScheduleText('Atención continua 24 horas');
    setShowForm(false);
    setFeedback({ text: '¡Farmacia de turno publicada! Ya aparece visible para toda la comunidad.' });
    onRefreshPosts();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <span className="w-10 h-10 rounded-2xl bg-gradient-to-br from-[#ffd62e] to-amber-500 text-slate-950 flex items-center justify-center shadow-sm">
              <Pill className="w-5 h-5" />
            </span>
            <span>Farmacias de Turno</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Consulta qué farmacia o droguería está de turno hoy, si atiende las 24 horas, su WhatsApp y teléfono directo.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (!currentUserId || isGuest) {
              onRequireAuth();
              return;
            }
            setShowForm((v) => !v);
            setFeedback(null);
          }}
          className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'Cerrar formulario' : 'Publicar farmacia de turno'}</span>
        </button>
      </div>

      {feedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 border ${
            feedback.isError
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Register Pharmacy on Duty Form */}
      {showForm && (
        <form
          onSubmit={handlePublish}
          className="rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#ffd62e]/50 p-5 space-y-3.5 shadow-sm"
        >
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <Pill className="w-4 h-4 text-[#ffd62e]" />
            <span>Registrar farmacia o droguería de turno</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={pharmacyName}
              onChange={(e) => setPharmacyName(e.target.value)}
              placeholder="Nombre de la farmacia / droguería *"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Dirección exacta o punto de referencia"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {LA_CRUZ_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <input
              type="tel"
              value={whatsapp}
              onChange={(e) => setWhatsapp(e.target.value)}
              placeholder="WhatsApp para escribir *"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <input
              type="tel"
              value={phoneCall}
              onChange={(e) => setPhoneCall(e.target.value)}
              placeholder="Teléfono para llamar"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <label className="flex items-center gap-2 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm">
              <Calendar className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="date"
                value={dutyDate}
                onChange={(e) => setDutyDate(e.target.value)}
                className="w-full bg-transparent text-sm outline-none"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-4 pt-1">
            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={is24h}
                onChange={(e) => {
                  setIs24h(e.target.checked);
                  if (e.target.checked) setScheduleText('Atención continua 24 horas');
                  else setScheduleText('');
                }}
                className="w-4 h-4 accent-[#16b84e]"
              />
              <span>Abierta las 24 horas</span>
            </label>

            <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100 cursor-pointer">
              <input
                type="checkbox"
                checked={deliveryAvailable}
                onChange={(e) => setDeliveryAvailable(e.target.checked)}
                className="w-4 h-4 accent-[#16b84e]"
              />
              <span>Tiene servicio a domicilio</span>
            </label>
          </div>

          {!is24h && (
            <input
              type="text"
              value={scheduleText}
              onChange={(e) => setScheduleText(e.target.value)}
              placeholder="Horario del turno (ej: 7:00 a.m. a 11:00 p.m.)"
              className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          )}

          <input
            type="text"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Nota adicional (opcional: medicamentos, urgencias, punto cercano...)"
            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />

          {/* Optional photo upload */}
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 px-3.5 py-2.5">
            <div className="flex items-center gap-3">
              {photoDataUrl ? (
                <img
                  src={photoDataUrl}
                  alt="Vista previa farmacia"
                  className="w-14 h-14 rounded-xl object-cover border border-emerald-300"
                />
              ) : (
                <div className="w-12 h-12 rounded-xl bg-emerald-500/15 text-[#16b84e] flex items-center justify-center">
                  <Camera className="w-5 h-5" />
                </div>
              )}
              <div className="text-xs">
                <p className="font-bold text-slate-800 dark:text-white">Foto de la fachada exterior (para identificar la droguería)</p>
                <p className="text-[11px] text-slate-500">Ayuda a ubicarla más fácil en la noche.</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <label className="min-h-[36px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                <Camera className="w-3.5 h-3.5" />
                <span>{uploadingPhoto ? 'Subiendo...' : photoDataUrl ? 'Cambiar foto' : 'Subir foto'}</span>
                <input type="file" accept="image/*" disabled={uploadingPhoto} onChange={handlePhotoChange} className="hidden" />
              </label>
              {photoDataUrl && (
                <button
                  type="button"
                  onClick={() => setPhotoDataUrl(null)}
                  className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 px-3.5 py-2.5">
            <div className="text-xs text-slate-600 dark:text-slate-300">
              <p className="font-bold text-slate-800 dark:text-white flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#16b84e]" />
                <span>Ubicación GPS para Google Maps (opcional)</span>
              </p>
              {gpsStatus && <p className="text-[11px] font-semibold text-[#16b84e] mt-0.5">{gpsStatus}</p>}
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={capturePharmacyGps}
                className="min-h-[36px] px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <LocateFixed className="w-3.5 h-3.5" />
                <span>Usar mi GPS</span>
              </button>
              {pharmacyCoords && (
                <button
                  type="button"
                  onClick={() => {
                    setPharmacyCoords(null);
                    setGpsStatus(null);
                  }}
                  className="min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                >
                  Quitar
                </button>
              )}
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="min-h-[42px] px-6 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm cursor-pointer disabled:opacity-60"
            >
              {saving ? 'Publicando...' : 'Publicar turno ahora'}
            </button>
          </div>
        </form>
      )}

      {/* Search & 24h Filter */}
      <div className="flex flex-col sm:flex-row gap-2.5">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar farmacia, barrio o dirección..."
            className="w-full min-h-[42px] pl-10 pr-4 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] text-sm"
          />
        </div>
        <button
          type="button"
          onClick={() => setFilter24hOnly((v) => !v)}
          className={`min-h-[42px] px-4 rounded-xl text-xs font-extrabold border inline-flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
            filter24hOnly
              ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e]'
              : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Clock className="w-4 h-4" />
          <span>Solo 24 horas</span>
        </button>
      </div>

      {/* Pharmacies List */}
      {pharmacies.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center space-y-2">
          <Pill className="w-8 h-8 text-[#ffd62e] mx-auto" />
          <p className="font-display font-bold text-sm text-slate-800 dark:text-slate-200">
            Aún no hay farmacias de turno publicadas
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Usa el botón &quot;Publicar farmacia de turno&quot; para informar qué droguería atiende hoy y si es 24 horas.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {pharmacies.map((p) => {
            const info = p.meta.pharmacyInfo;
            const rawWa = (info?.whatsapp || p.contact || '').replace(/[^0-9]/g, '');
            const waNumber = rawWa.startsWith('57') ? rawWa : rawWa ? `57${rawWa}` : '';
            const rawCall = (info?.phoneCall || info?.whatsapp || p.contact || '').replace(/[^0-9+]/g, '');
            const isFull24 = Boolean(info?.is24h);

            return (
              <article
                key={p.id}
                onClick={() => onOpenPost?.(p)}
                className={`rounded-2xl bg-white dark:bg-[#161f27] border-2 p-4 flex flex-col justify-between gap-3 shadow-sm transition-transform hover:-translate-y-0.5 ${
                  onOpenPost ? 'cursor-pointer' : ''
                } ${
                  isFull24
                    ? 'border-[#16b84e]/70'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="space-y-2">
                  {p.meta.images && p.meta.images[0] && (
                    <div className="w-full h-36 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                      <img
                        src={p.meta.images[0]}
                        alt={p.title}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-md inline-flex items-center gap-1 ${
                        isFull24
                          ? 'bg-[#16b84e] text-white'
                          : 'bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-[#ffd62e]'
                      }`}
                    >
                      <Clock className="w-3 h-3" />
                      <span>{isFull24 ? 'Turno 24 horas' : info?.scheduleText || 'Turno'}</span>
                    </span>
                    {info?.dutyDate && (
                      <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                        {info.dutyDate}
                      </span>
                    )}
                  </div>

                  <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white leading-tight">
                    {p.title}
                  </h3>

                  <p className="text-xs text-slate-600 dark:text-slate-300 inline-flex items-start gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-[#ffd62e] shrink-0 mt-0.5" />
                    <span>
                      {info?.address || p.zone}
                      {info?.address && info.address !== p.zone ? ` · ${p.zone}` : ''}
                    </span>
                  </p>

                  {info?.deliveryAvailable && (
                    <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <Truck className="w-3.5 h-3.5" />
                      <span>Servicio a domicilio disponible</span>
                    </p>
                  )}

                  {p.cleanDescription && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {p.cleanDescription}
                    </p>
                  )}
                  {onOpenPost && (
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#16b84e]">
                      <Eye className="w-3 h-3" /> Ver detalles y foto
                    </span>
                  )}
                </div>

                {/* Direct Call & WhatsApp Buttons */}
                <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800" onClick={(e) => e.stopPropagation()}>
                  <div className="grid grid-cols-2 gap-2">
                    {rawCall ? (
                      <a
                        href={`tel:${rawCall}`}
                        className="min-h-[42px] px-3 rounded-xl bg-slate-900 hover:bg-slate-800 dark:bg-white dark:hover:bg-slate-100 text-white dark:text-slate-900 text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <Phone className="w-3.5 h-3.5" />
                        <span>Llamar</span>
                      </a>
                    ) : (
                      <span className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold inline-flex items-center justify-center">
                        Sin tel.
                      </span>
                    )}

                    {waNumber ? (
                      <a
                        href={`https://wa.me/${waNumber}?text=${encodeURIComponent(
                          `Hola ${p.title}, los vi en Farmacias de Turno de Vértice Vivo. ¿Tienen disponibilidad?`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[42px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    ) : (
                      <span className="min-h-[42px] px-3 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-400 text-xs font-bold inline-flex items-center justify-center">
                        Sin WA
                      </span>
                    )}
                  </div>

                  {!isGuest && p.owner_id && p.owner_id !== currentUserId && onOpenPrivateMessage && (
                    <button
                      type="button"
                      onClick={() =>
                        onOpenPrivateMessage({
                          userId: p.owner_id!,
                          name: p.meta.authorName || p.title,
                          avatar: p.meta.authorAvatar || null,
                          postId: p.id,
                          postTitle: p.title,
                        })
                      }
                      className="w-full min-h-[36px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#16b84e] cursor-pointer"
                    >
                      Enviar mensaje interno
                    </button>
                  )}

                  {typeof p.meta.storeLat === 'number' && typeof p.meta.storeLng === 'number' && (
                    <a
                      href={`https://www.google.com/maps?q=${p.meta.storeLat},${p.meta.storeLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full min-h-[36px] px-3 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Abrir en Google Maps</span>
                    </a>
                  )}

                  {(info?.phoneCall || info?.whatsapp) && (
                    <p className="text-[11px] font-mono text-center text-slate-500 tabular-nums">
                      Tel: {info?.phoneCall || info?.whatsapp}
                    </p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
