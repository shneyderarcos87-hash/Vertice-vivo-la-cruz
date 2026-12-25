import React, { useEffect, useMemo, useState } from 'react';
import {
  Bike,
  Car,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Navigation,
  Package,
  Truck,
  X,
} from 'lucide-react';
import { DriverWorkStatus, ParsedPost, ProfileRecord } from '../types';
import { supabase } from '../lib/supabase';
import { encodeDirectMessageNotes } from '../lib/messages';
import { formatCOP } from '../lib/postMeta';

export const DRIVER_STATUS_META: Record<
  DriverWorkStatus,
  { label: string; dotClass: string; badgeClass: string; priority: number }
> = {
  activo: {
    label: 'Activo · listo',
    dotClass: 'bg-[#16b84e]',
    badgeClass:
      'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
    priority: 1,
  },
  descansando: {
    label: 'Descansando',
    dotClass: 'bg-amber-400',
    badgeClass:
      'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800',
    priority: 2,
  },
  en_viaje: {
    label: 'En viaje',
    dotClass: 'bg-orange-500',
    badgeClass:
      'bg-orange-50 dark:bg-orange-950/40 text-orange-700 dark:text-orange-300 border-orange-200 dark:border-orange-800',
    priority: 3,
  },
  no_activo: {
    label: 'No activo',
    dotClass: 'bg-slate-400',
    badgeClass:
      'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700',
    priority: 4,
  },
};

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const toRad = (v: number) => (v * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function normalizeWaPhone(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const digits = raw.replace(/[^0-9]/g, '');
  if (!digits) return null;
  if (digits.startsWith('57') && digits.length >= 12) return digits;
  if (digits.length === 10) return `57${digits}`;
  return digits.length >= 7 ? digits : null;
}

interface DeliveryPickerModalProps {
  open: boolean;
  onClose: () => void;
  itemTitle: string;
  itemPrice?: string | number | null;
  itemPostId?: string | null;
  sellerName?: string;
  posts: ParsedPost[];
  currentUserId: string | null;
  isGuest: boolean;
  profile: ProfileRecord | null;
  onRequireAuth: () => void;
  onRefreshMessages?: () => Promise<void> | void;
}

export const DeliveryPickerModal: React.FC<DeliveryPickerModalProps> = ({
  open,
  onClose,
  itemTitle,
  itemPrice,
  itemPostId,
  sellerName,
  posts,
  currentUserId,
  isGuest,
  profile,
  onRequireAuth,
  onRefreshMessages,
}) => {
  const [userCoords, setUserCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [gpsStatus, setGpsStatus] = useState<string>('Sin GPS (puedes activar tu ubicación)');
  const [selectedDriverId, setSelectedDriverId] = useState<string>('');
  const [vehicleFilter, setVehicleFilter] = useState<'todos' | 'Mototaxi' | 'Carro'>('todos');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [packageSize, setPackageSize] = useState<'pequeno' | 'mediano' | 'grande'>('pequeno');
  const [orderNotes, setOrderNotes] = useState('');
  const [sending, setSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [sentResult, setSentResult] = useState<{
    driverName: string;
    waUrl: string | null;
    fareText: string;
  } | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    setSentResult(null);
  }, [open, itemTitle]);

  const requestUserGps = () => {
    if (!('geolocation' in navigator)) {
      setGpsStatus('Tu navegador no soporta GPS.');
      return;
    }
    setGpsStatus('Buscando tu ubicación...');
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setGpsStatus('GPS activo · ordenado por cercanía.');
      },
      () => {
        setGpsStatus('No se pudo obtener GPS. Igual puedes elegir conductor.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const drivers = useMemo(() => {
    return posts
      .filter((p) => p.category === 'mototaxi' && Boolean(p.meta.driverProfile))
      .filter((p) => {
        if (vehicleFilter === 'todos') return true;
        const vt = p.meta.driverProfile?.vehicleType || 'Mototaxi';
        if (vehicleFilter === 'Mototaxi') return vt === 'Mototaxi' || vt === 'Piaggio';
        return vt !== 'Mototaxi' && vt !== 'Piaggio';
      })
      .map((drv) => {
        const status: DriverWorkStatus = drv.meta.driverStatus || 'activo';
        const lat = drv.meta.driverLat;
        const lng = drv.meta.driverLng;
        const distanceKm =
          userCoords && typeof lat === 'number' && typeof lng === 'number'
            ? haversineKm(userCoords.lat, userCoords.lng, lat, lng)
            : null;
        return { drv, status, distanceKm };
      })
      .sort((a, b) => {
        const pDiff = DRIVER_STATUS_META[a.status].priority - DRIVER_STATUS_META[b.status].priority;
        if (pDiff !== 0) return pDiff;
        if (a.distanceKm !== null && b.distanceKm !== null) return a.distanceKm - b.distanceKm;
        if (a.distanceKm !== null) return -1;
        if (b.distanceKm !== null) return 1;
        return (b.drv.meta.completedRides || 0) - (a.drv.meta.completedRides || 0);
      });
  }, [posts, userCoords, vehicleFilter]);

  const selectedEntry = useMemo(
    () => drivers.find((d) => d.drv.id === selectedDriverId) || drivers[0] || null,
    [drivers, selectedDriverId]
  );

  if (!open) return null;

  const handleConfirmRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUserId) {
      onRequireAuth();
      return;
    }
    if (!selectedEntry) {
      setErrorMsg('Selecciona un mototaxi o carro disponible.');
      return;
    }
    if (!deliveryAddress.trim()) {
      setErrorMsg('Escribe la dirección o barrio donde entregamos tu pedido.');
      return;
    }

    setSending(true);
    setErrorMsg(null);
    const drv = selectedEntry.drv;
    const driverOwnerId = drv.owner_id;
    const driverName = drv.meta.authorName || drv.title;
    const vehicleType = drv.meta.driverProfile?.vehicleType || 'Mototaxi';
    const buyerName = profile?.display_name || 'Vecino de La Cruz';
    const fareText = formatCOP(drv.meta.driverProfile?.baseRate || drv.price || '5000');
    const numericFare =
      Number(String(drv.meta.driverProfile?.baseRate || drv.price || '5000').replace(/[^0-9]/g, '')) ||
      5000;

    const summaryText = `Domicilio: ${itemTitle}${sellerName ? ` (${sellerName})` : ''} · Tamaño: ${packageSize} · Entrega: ${deliveryAddress.trim()}${orderNotes.trim() ? ` · Nota: ${orderNotes.trim()}` : ''}`;

    // Record the delivery request in deals (only ONE driver can confirm it later)
    const { error: dealErr } = await supabase.from('deals').insert({
      post_id: itemPostId || drv.id,
      buyer_id: currentUserId,
      seller_id: driverOwnerId || currentUserId,
      agreed_value: numericFare,
      category: 'domicilio_mall',
      status: 'reported',
      notes: summaryText,
    });

    if (dealErr) {
      setSending(false);
      setErrorMsg(`No se pudo enviar el domicilio: ${dealErr.message}`);
      return;
    }

    // Also send an inbox message so driver gets the unread badge in Bandeja
    if (driverOwnerId) {
      await supabase.from('deals').insert({
        post_id: itemPostId || drv.id,
        buyer_id: currentUserId,
        seller_id: driverOwnerId,
        agreed_value: null,
        category: 'mensaje',
        status: 'reported',
        notes: encodeDirectMessageNotes({
          senderId: currentUserId,
          senderName: buyerName,
          senderAvatar: profile?.avatar_url || undefined,
          recipientName: driverName,
          postTitle: `Nuevo domicilio (${vehicleType})`,
          text: summaryText,
        }),
      });
    }

    const phone = normalizeWaPhone(drv.contact);
    const waText = encodeURIComponent(
      `Hola ${driverName}, te pedí un domicilio por Vértice Vivo:\n• Pedido: ${itemTitle}\n• Tamaño: ${packageSize}\n• Entregar en: ${deliveryAddress.trim()}\n• Cliente: ${buyerName}${orderNotes.trim() ? `\n• Nota: ${orderNotes.trim()}` : ''}`
    );
    const waUrl = phone ? `https://wa.me/${phone}?text=${waText}` : null;

    setSending(false);
    setSentResult({ driverName, waUrl, fareText });
    await onRefreshMessages?.();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pedir domicilio"
    >
      <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#111820] border border-slate-200 dark:border-slate-800 shadow-2xl vv-pop-in">
        <div className="sticky top-0 z-10 flex items-center justify-between gap-3 px-5 py-4 bg-white/95 dark:bg-[#111820]/95 backdrop-blur border-b border-slate-200 dark:border-slate-800">
          <div className="min-w-0">
            <h2 className="font-display font-extrabold text-base sm:text-lg text-slate-900 dark:text-white flex items-center gap-2">
              <Package className="w-5 h-5 text-[#16b84e] shrink-0" />
              <span className="truncate">Pedir domicilio</span>
            </h2>
            <p className="text-xs text-slate-500 truncate">
              {itemTitle} {itemPrice ? `· ${formatCOP(itemPrice)}` : ''}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="w-9 h-9 rounded-full border border-slate-200 dark:border-slate-700 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          {sentResult ? (
            <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-5 text-center space-y-3">
              <CheckCircle2 className="w-10 h-10 text-[#16b84e] mx-auto" />
              <h3 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
                ¡Listo, parce! Domicilio solicitado
              </h3>
              <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-300">
                Le enviamos la solicitud a <b>{sentResult.driverName}</b> (tarifa ref.{' '}
                <b>{sentResult.fareText}</b>). Solo un conductor podrá confirmar tu pedido para
                evitar duplicados.
              </p>
              <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                {sentResult.waUrl && (
                  <a
                    href={sentResult.waUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Avisar por WhatsApp</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-xs sm:text-sm cursor-pointer"
                >
                  Cerrar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleConfirmRequest} className="space-y-4">
              {/* GPS + vehicle filter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: 'todos', label: 'Todos', icon: Truck },
                      { id: 'Mototaxi', label: 'Mototaxis', icon: Bike },
                      { id: 'Carro', label: 'Carros / carga', icon: Car },
                    ] as const
                  ).map((opt) => {
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setVehicleFilter(opt.id)}
                        className={`min-h-[36px] px-3 py-1.5 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer ${
                          vehicleFilter === opt.id
                            ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                        <span>{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
                <button
                  type="button"
                  onClick={requestUserGps}
                  className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Navigation className="w-3.5 h-3.5" />
                  <span>Usar mi GPS</span>
                </button>
              </div>
              <p className="text-[11px] text-slate-500 flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-[#16b84e]" />
                <span>{gpsStatus}</span>
              </p>

              {/* Drivers list */}
              <div className="space-y-2 max-h-56 overflow-y-auto pr-1">
                {drivers.length === 0 ? (
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 text-xs text-slate-500 text-center">
                    No hay conductores registrados en este filtro todavía. Cambia a “Todos”.
                  </div>
                ) : (
                  drivers.map(({ drv, status, distanceKm }) => {
                    const meta = DRIVER_STATUS_META[status];
                    const dp = drv.meta.driverProfile!;
                    const isSelected = selectedEntry?.drv.id === drv.id;
                    return (
                      <button
                        key={drv.id}
                        type="button"
                        onClick={() => setSelectedDriverId(drv.id)}
                        className={`w-full text-left rounded-2xl p-3 border flex items-center justify-between gap-3 cursor-pointer ${
                          isSelected
                            ? 'bg-emerald-50/75 dark:bg-emerald-950/35 border-[#16b84e]'
                            : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/50'
                        }`}
                      >
                        <div className="min-w-0 flex items-center gap-2.5">
                          <span
                            className={`w-3 h-3 rounded-full shrink-0 ${meta.dotClass}`}
                            title={meta.label}
                          />
                          <div className="min-w-0">
                            <p className="font-display font-bold text-sm truncate text-slate-900 dark:text-white">
                              {drv.meta.authorName || drv.title}
                            </p>
                            <p className="text-[11px] text-slate-500 truncate">
                              {dp.vehicleType} · {drv.zone}
                              {distanceKm !== null ? ` · a ${distanceKm.toFixed(1)} km` : ''}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-lg border text-[10px] font-bold ${meta.badgeClass}`}
                          >
                            {meta.label}
                          </span>
                          <p className="text-xs font-extrabold text-[#16b84e] tabular-nums">
                            {isGuest ? 'Tarifa oculta' : formatCOP(dp.baseRate || drv.price)}
                          </p>
                        </div>
                      </button>
                    );
                  })
                )}
              </div>

              {/* Delivery details */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    ¿A dónde te lo llevamos? *
                  </label>
                  <input
                    type="text"
                    required
                    value={deliveryAddress}
                    onChange={(e) => setDeliveryAddress(e.target.value)}
                    placeholder="Barrio, dirección o referencia exacta en La Cruz"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Tamaño / peso del paquete
                  </label>
                  <select
                    value={packageSize}
                    onChange={(e) =>
                      setPackageSize(e.target.value as 'pequeno' | 'mediano' | 'grande')
                    }
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="pequeno">Pequeño (ideal Mototaxi)</option>
                    <option value="mediano">Mediano / bolsas mercado (Mototaxi / Piaggio)</option>
                    <option value="grande">Grande / pesado (Carro / Camioneta)</option>
                  </select>
                </div>
                <div>
                  <label className="text-xs font-bold text-slate-700 dark:text-slate-300 block mb-1">
                    Nota para el conductor (opcional)
                  </label>
                  <input
                    type="text"
                    value={orderNotes}
                    onChange={(e) => setOrderNotes(e.target.value)}
                    placeholder="Ej. llevar cambio de $20.000"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>

              {errorMsg && (
                <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">{errorMsg}</p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-sm cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={sending || (!isGuest && drivers.length === 0)}
                  className="min-h-[44px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-50 text-white font-bold text-sm inline-flex items-center gap-2 cursor-pointer"
                >
                  <Bike className="w-4 h-4" />
                  <span>{sending ? 'Enviando...' : 'Confirmar y pedir domicilio'}</span>
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
