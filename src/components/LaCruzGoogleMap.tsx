import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  MapMouseEvent,
  useMap,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  Compass,
  ExternalLink,
  Footprints,
  Globe2,
  LocateFixed,
  MapPin,
  MessageCircle,
  Navigation,
  Store,
} from 'lucide-react';

export interface MapMarkerItem {
  id: string;
  kind: 'store' | 'driver' | 'user';
  title: string;
  subtitle: string;
  lat: number;
  lng: number;
  address?: string;
  phone?: string;
  zone?: string;
  active?: boolean;
  vehicleType?: string;
  statusLabel?: string;
  avatarUrl?: string | null;
}

interface LaCruzGoogleMapProps {
  items: MapMarkerItem[];
  userPos?: { lat: number; lng: number } | null;
  onRequestUserGps?: () => void;
  pickMode?: boolean;
  pickTarget?: 'store' | 'origin' | 'dest';
  pickedCoords?: { lat: number; lng: number } | null;
  onPickCoords?: (coords: { lat: number; lng: number }) => void;
  originPoint?: { lat: number; lng: number; label?: string } | null;
  destPoint?: { lat: number; lng: number; label?: string } | null;
  heightClass?: string;
  defaultMapType?: 'hybrid' | 'roadmap' | 'satellite';
}

const LA_CRUZ_CENTER = { lat: 1.602, lng: -76.971 };

const RoutePolylineLayer: React.FC<{
  origin?: { lat: number; lng: number } | null;
  dest?: { lat: number; lng: number } | null;
  userPos?: { lat: number; lng: number } | null;
}> = ({ origin, dest, userPos }) => {
  const map = useMap();

  useEffect(() => {
    const gmaps = (window as unknown as {
      google?: {
        maps?: {
          Polyline: new (opts: Record<string, unknown>) => { setMap: (m: unknown) => void };
          LatLngBounds: new () => { extend: (pt: { lat: number; lng: number }) => void };
        };
      };
    }).google?.maps;
    if (!map || !origin || !dest || !gmaps) return;

    const line = new gmaps.Polyline({
      path: [origin, dest],
      geodesic: true,
      strokeColor: '#16b84e',
      strokeOpacity: 0.92,
      strokeWeight: 5,
      map,
    });

    let progressLine: { setMap: (m: unknown) => void } | null = null;
    if (userPos) {
      progressLine = new gmaps.Polyline({
        path: [userPos, dest],
        geodesic: true,
        strokeColor: '#ffd62e',
        strokeOpacity: 0.9,
        strokeWeight: 3,
        map,
      });
    }

    const bounds = new gmaps.LatLngBounds();
    bounds.extend(origin);
    bounds.extend(dest);
    if (userPos) bounds.extend(userPos);
    (map as unknown as { fitBounds?: (b: unknown, padding?: number) => void }).fitBounds?.(bounds, 56);

    return () => {
      line.setMap(null);
      if (progressLine) progressLine.setMap(null);
    };
  }, [map, origin, dest, userPos]);

  return null;
};

export function haversineDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLng = ((lng2 - lng1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  return R * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function buildGoogleEarthUrl(lat: number, lng: number): string {
  return `https://earth.google.com/web/search/${lat.toFixed(6)},${lng.toFixed(6)}`;
}

export function buildGoogleMapsDirectionsUrl(
  lat: number,
  lng: number,
  travelMode: 'walking' | 'bicycling' | 'driving' = 'walking'
): string {
  return `https://www.google.com/maps/dir/?api=1&destination=${lat.toFixed(6)},${lng.toFixed(
    6
  )}&travelmode=${travelMode}`;
}

export const LaCruzGoogleMap: React.FC<LaCruzGoogleMapProps> = ({
  items,
  userPos,
  onRequestUserGps,
  pickMode = false,
  pickTarget = 'store',
  pickedCoords = null,
  onPickCoords,
  originPoint = null,
  destPoint = null,
  heightClass = 'h-[360px] sm:h-[430px]',
  defaultMapType = 'hybrid',
}) => {
  const apiKey = import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '';
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [mapType, setMapType] = useState<'hybrid' | 'roadmap' | 'satellite'>(defaultMapType);

  const selectedItem = useMemo(
    () => items.find((i) => i.id === selectedId) || null,
    [items, selectedId]
  );

  const mapCenter = useMemo(() => {
    if (pickedCoords) return pickedCoords;
    if (userPos) return userPos;
    if (items.length > 0) return { lat: items[0].lat, lng: items[0].lng };
    return LA_CRUZ_CENTER;
  }, [items, pickedCoords, userPos]);

  const handleMapClick = useCallback(
    (ev: MapMouseEvent) => {
      if (!pickMode || !onPickCoords) return;
      const latLng = ev.detail.latLng;
      if (!latLng) return;
      onPickCoords({ lat: latLng.lat, lng: latLng.lng });
    },
    [onPickCoords, pickMode]
  );

  const getDistances = (lat: number, lng: number) => {
    const ref = userPos || LA_CRUZ_CENTER;
    const km = haversineDistanceKm(ref.lat, ref.lng, lat, lng);
    return {
      km,
      walkMin: Math.max(1, Math.round((km / 4.8) * 60)),
      bikeMin: Math.max(1, Math.round((km / 14.5) * 60)),
      motoMin: Math.max(1, Math.round((km / 26) * 60)),
    };
  };

  if (!apiKey) {
    return (
      <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-5 text-xs text-amber-900 dark:text-amber-200 space-y-2">
        <p className="font-bold">Mapa satelital GPS pendiente de clave.</p>
        <p>
          Aún puedes abrir ubicaciones directamente en{' '}
          <a
            href={buildGoogleEarthUrl(LA_CRUZ_CENTER.lat, LA_CRUZ_CENTER.lng)}
            target="_blank"
            rel="noreferrer"
            className="underline font-bold"
          >
            Google Earth (La Cruz, Nariño)
          </a>
          .
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {([
            { id: 'hybrid', label: 'Satélite + calles' },
            { id: 'satellite', label: 'Satélite' },
            { id: 'roadmap', label: 'Mapa vial' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setMapType(t.id)}
              className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-bold border cursor-pointer whitespace-nowrap ${
                mapType === t.id
                  ? 'bg-[#16b84e] text-white border-[#16b84e]'
                  : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onRequestUserGps && (
            <button
              type="button"
              onClick={onRequestUserGps}
              className="min-h-[34px] px-3 py-1 rounded-xl border border-[#16b84e] text-[#16b84e] text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              <LocateFixed className="w-3.5 h-3.5" />
              <span>Mi GPS</span>
            </button>
          )}
          <a
            href={buildGoogleEarthUrl(
              pickedCoords?.lat ?? userPos?.lat ?? LA_CRUZ_CENTER.lat,
              pickedCoords?.lng ?? userPos?.lng ?? LA_CRUZ_CENTER.lng
            )}
            target="_blank"
            rel="noreferrer"
            className="min-h-[34px] px-3 py-1 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold inline-flex items-center gap-1 whitespace-nowrap"
          >
            <Globe2 className="w-3.5 h-3.5" />
            <span>Abrir Google Earth</span>
          </a>
        </div>
      </div>

      {/* Interactive Google Map */}
      <div className={`w-full ${heightClass} rounded-2xl overflow-hidden border-2 border-slate-200 dark:border-slate-700 shadow-sm relative`}>
        <APIProvider apiKey={apiKey} language="es" region="CO">
          <GoogleMap
            defaultCenter={mapCenter}
            defaultZoom={15}
            mapId="DEMO_MAP_ID"
            mapTypeId={mapType}
            gestureHandling="greedy"
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={handleMapClick}
            style={{ width: '100%', height: '100%' }}
          >
            {/* User live position marker */}
            {userPos && (
              <AdvancedMarker position={userPos} title="Tu ubicación actual">
                <div className="w-5 h-5 rounded-full bg-sky-500 border-2 border-white shadow-[0_0_12px_rgba(14,165,233,0.9)]" />
              </AdvancedMarker>
            )}

            {/* Route polyline connecting origin -> destination (+ live progress) */}
            <RoutePolylineLayer origin={originPoint} dest={destPoint} userPos={userPos} />

            {/* Route Origin (A) marker */}
            {originPoint && (
              <AdvancedMarker position={{ lat: originPoint.lat, lng: originPoint.lng }} title={originPoint.label || 'Origen'}>
                <div className="flex flex-col items-center">
                  <div className="w-7 h-7 rounded-full bg-emerald-600 border-2 border-white shadow-lg flex items-center justify-center text-white text-xs font-black">
                    A
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {/* Route Destination (B) marker */}
            {destPoint && (
              <AdvancedMarker position={{ lat: destPoint.lat, lng: destPoint.lng }} title={destPoint.label || 'Destino'}>
                <div className="flex flex-col items-center">
                  <div className="w-7 h-7 rounded-full bg-[#ffd62e] border-2 border-white shadow-lg flex items-center justify-center text-slate-950 text-xs font-black">
                    B
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {/* Registration picker pin */}
            {pickMode && pickTarget === 'store' && pickedCoords && (
              <AdvancedMarker position={pickedCoords} title="Punto seleccionado para el registro">
                <div className="flex flex-col items-center">
                  <div className="w-7 h-7 rounded-full bg-[#ffd62e] border-2 border-white shadow-lg flex items-center justify-center text-slate-950">
                    <MapPin className="w-4 h-4" />
                  </div>
                </div>
              </AdvancedMarker>
            )}

            {/* Stores, Active Drivers & Active Users */}
            {items.map((item) => {
              const isDriver = item.kind === 'driver';
              const isUser = item.kind === 'user';
              return (
                <AdvancedMarker
                  key={item.id}
                  position={{ lat: item.lat, lng: item.lng }}
                  title={item.title}
                  onClick={() => setSelectedId(item.id)}
                >
                  {isUser ? (
                    <div className="flex flex-col items-center cursor-pointer select-none">
                      <div className="relative">
                        {item.avatarUrl ? (
                          <img
                            src={item.avatarUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-9 h-9 rounded-full object-cover border-2 border-white shadow-lg bg-slate-800"
                          />
                        ) : (
                          <div className="w-9 h-9 rounded-full bg-emerald-700 border-2 border-white shadow-lg flex items-center justify-center text-white font-black text-xs">
                            {(item.title || 'U').slice(0, 1).toUpperCase()}
                          </div>
                        )}
                        <span className="w-3.5 h-3.5 rounded-full bg-[#16b84e] border-2 border-white absolute -bottom-0.5 -right-0.5 shadow" />
                      </div>
                      <span className="mt-0.5 px-1.5 py-0.5 rounded-md bg-slate-900/90 text-white text-[10px] font-bold leading-none shadow whitespace-nowrap max-w-[110px] truncate">
                        {item.title}
                      </span>
                    </div>
                  ) : isDriver ? (
                    <div className="relative flex items-center justify-center cursor-pointer">
                      <div
                        className={`relative w-7 h-7 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white ${
                          item.active !== false ? 'bg-[#16b84e]' : 'bg-slate-500'
                        }`}
                      >
                        {item.vehicleType === 'Mototaxi' ? (
                          <Bike className="w-3.5 h-3.5" />
                        ) : (
                          <Car className="w-3.5 h-3.5" />
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="w-8 h-8 rounded-xl bg-amber-500 border-2 border-white shadow-lg flex items-center justify-center text-slate-950 cursor-pointer">
                      <Store className="w-4 h-4" />
                    </div>
                  )}
                </AdvancedMarker>
              );
            })}

            {/* InfoWindow with distances, walking/biking/moto ETAs & Google Earth link */}
            {selectedItem && (() => {
              const dist = getDistances(selectedItem.lat, selectedItem.lng);
              const cleanPhone = (selectedItem.phone || '').replace(/[^0-9]/g, '');
              return (
                <InfoWindow
                  position={{ lat: selectedItem.lat, lng: selectedItem.lng }}
                  onCloseClick={() => setSelectedId(null)}
                >
                  <div className="text-slate-900 max-w-[230px] space-y-2 p-1">
                    <div>
                      <p className="text-[10px] font-black uppercase tracking-wide text-emerald-700 inline-flex items-center gap-1">
                        {(selectedItem.kind === 'driver' || selectedItem.kind === 'user') && selectedItem.active !== false && (
                          <span className="w-2 h-2 rounded-full bg-[#16b84e] inline-block" />
                        )}
                        {selectedItem.kind === 'user'
                          ? selectedItem.statusLabel || 'Activo en Vértice Vivo'
                          : selectedItem.kind === 'driver'
                            ? selectedItem.statusLabel || 'Conductor activo'
                            : 'Tienda registrada'}
                      </p>
                      <h4 className="font-bold text-sm leading-tight">{selectedItem.title}</h4>
                      <p className="text-[11px] text-slate-600">{selectedItem.subtitle}</p>
                      {(selectedItem.address || selectedItem.zone) && (
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {selectedItem.address || selectedItem.zone}
                        </p>
                      )}
                    </div>

                    <div className="rounded-lg bg-slate-100 p-2 text-[11px] space-y-1">
                      <p className="font-bold text-slate-800 inline-flex items-center gap-1">
                        <Compass className="w-3.5 h-3.5 text-emerald-600" />
                        Distancia {userPos ? 'desde tu GPS' : 'al parque'}: {dist.km.toFixed(2)} km
                      </p>
                      <div className="flex flex-wrap gap-2 text-slate-600">
                        <span className="inline-flex items-center gap-0.5">
                          <Footprints className="w-3 h-3" /> {dist.walkMin} min
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Bike className="w-3 h-3" /> {dist.bikeMin} min
                        </span>
                        <span className="inline-flex items-center gap-0.5">
                          <Car className="w-3 h-3" /> {dist.motoMin} min
                        </span>
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      <a
                        href={buildGoogleMapsDirectionsUrl(selectedItem.lat, selectedItem.lng, 'walking')}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-emerald-600 text-white text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <Navigation className="w-3 h-3" /> Cómo llegar
                      </a>
                      <a
                        href={buildGoogleEarthUrl(selectedItem.lat, selectedItem.lng)}
                        target="_blank"
                        rel="noreferrer"
                        className="px-2 py-1 rounded-md bg-sky-600 text-white text-[10px] font-bold inline-flex items-center gap-1"
                      >
                        <ExternalLink className="w-3 h-3" /> Google Earth
                      </a>
                      {cleanPhone && (
                        <a
                          href={`https://wa.me/57${cleanPhone}?text=${encodeURIComponent(
                            `Hola ${selectedItem.title}, te encontré en el mapa GPS de Vértice Vivo.`
                          )}`}
                          target="_blank"
                          rel="noreferrer"
                          className="px-2 py-1 rounded-md bg-slate-900 text-white text-[10px] font-bold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3 h-3" /> WhatsApp
                        </a>
                      )}
                    </div>
                  </div>
                </InfoWindow>
              );
            })()}
          </GoogleMap>
        </APIProvider>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-3 text-[11px] font-semibold text-slate-600 dark:text-slate-300">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-[#16b84e] border border-white inline-block" /> Persona / conductor activo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" /> Tienda registrada
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-full bg-sky-500 inline-block" /> Tu ubicación GPS
        </span>
        {pickMode && (
          <span className="text-[#ffd62e] font-bold">
            ·{' '}
            {pickTarget === 'origin'
              ? 'Toca el mapa para fijar el Punto de Origen (A)'
              : pickTarget === 'dest'
                ? 'Toca el mapa para fijar el Punto de Destino (B)'
                : 'Toca cualquier punto del mapa para fijar tu dirección exacta'}
          </span>
        )}
        {originPoint && destPoint && (
          <span className="inline-flex items-center gap-1.5 text-emerald-700 dark:text-emerald-300 font-bold">
            · Ruta activa: A → B
          </span>
        )}
      </div>
    </div>
  );
};
