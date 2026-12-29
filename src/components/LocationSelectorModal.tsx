import React, { useMemo, useState } from 'react';
import { Check, LocateFixed, Lock, MapPin, Search, X } from 'lucide-react';
import {
  COLOMBIA_DEPARTMENTS,
  detectColombiaLocationByGps,
  formatLocationLabel,
  formatVerticeBrandForLocation,
  getMunicipalitiesByDepartment,
  isSameLocation,
  LocationScope,
  normalizeGeoText,
} from '../lib/locationScope';

interface LocationSelectorModalProps {
  open: boolean;
  activeLocation: LocationScope;
  registeredLocation: LocationScope | null;
  onSelectLocation: (loc: LocationScope) => void;
  onClose: () => void;
}

export const LocationSelectorModal: React.FC<LocationSelectorModalProps> = ({
  open,
  activeLocation,
  registeredLocation,
  onSelectLocation,
  onClose,
}) => {
  const [selectedDept, setSelectedDept] = useState<string>(activeLocation.department);
  const [query, setQuery] = useState<string>('');
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);

  const municipalities = useMemo(
    () => getMunicipalitiesByDepartment(selectedDept),
    [selectedDept]
  );

  const filteredMunicipalities = useMemo(() => {
    const q = normalizeGeoText(query);
    if (!q) return municipalities;
    return municipalities.filter((m) => normalizeGeoText(m).includes(q));
  }, [municipalities, query]);

  if (!open) return null;

  const handleDetectGps = async () => {
    setGpsLoading(true);
    setGpsFeedback(null);
    const res = await detectColombiaLocationByGps();
    setGpsLoading(false);
    if (res.location) {
      setSelectedDept(res.location.department);
      setQuery('');
      setGpsFeedback(`GPS detectado: ${formatVerticeBrandForLocation(res.location)}`);
      onSelectLocation(res.location);
      onClose();
    } else {
      setGpsFeedback(res.error || 'No se pudo detectar tu ubicación.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-[75] bg-black/70 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Mi ubicación en Colombia"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg max-h-[88dvh] flex flex-col rounded-3xl bg-white dark:bg-[#141c24] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden vv-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="bg-gradient-to-r from-[#0b3b20] to-[#16b84e] px-5 py-4 text-white flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 flex items-center justify-center shrink-0">
              <MapPin className="w-5 h-5 text-[#ffd62e]" />
            </div>
            <div className="min-w-0">
              <h2 className="font-display font-extrabold text-base truncate">
                Mi ubicación · Colombia
              </h2>
              <p className="text-[11px] text-emerald-100 truncate">
                Actual: {formatVerticeBrandForLocation(activeLocation)}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar selector de ubicación"
            className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto flex-1">
          {/* GPS auto-detect */}
          <button
            type="button"
            onClick={handleDetectGps}
            disabled={gpsLoading}
            className="w-full min-h-[44px] px-4 py-2.5 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-60 text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm"
          >
            <LocateFixed className={`w-4 h-4 ${gpsLoading ? 'animate-spin' : ''}`} />
            <span>
              {gpsLoading ? 'Detectando tu ubicación GPS...' : 'Detectar mi municipio por GPS'}
            </span>
          </button>

          {gpsFeedback && (
            <p className="text-xs font-semibold text-amber-700 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 rounded-xl px-3 py-2">
              {gpsFeedback}
            </p>
          )}

          {registeredLocation && (
            <div className="rounded-xl bg-emerald-50/75 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <Lock className="w-3.5 h-3.5 text-[#16b84e] shrink-0" />
                <span className="text-slate-700 dark:text-slate-200 truncate">
                  Tu registro es en <b>{formatLocationLabel(registeredLocation)}</b>
                </span>
              </div>
              {!isSameLocation(activeLocation, registeredLocation) && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectLocation(registeredLocation);
                    onClose();
                  }}
                  className="text-[11px] font-bold text-[#16b84e] hover:underline whitespace-nowrap cursor-pointer"
                >
                  regresar a mi ciudad
                </button>
              )}
            </div>
          )}

          {/* Department selector */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              1. Selecciona el departamento
            </label>
            <select
              value={selectedDept}
              onChange={(e) => {
                setSelectedDept(e.target.value);
                setQuery('');
              }}
              className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-semibold"
            >
              {COLOMBIA_DEPARTMENTS.map((d) => (
                <option key={d.departamento} value={d.departamento}>
                  {d.departamento} ({d.ciudades.length})
                </option>
              ))}
            </select>
          </div>

          {/* Municipality search */}
          <div className="space-y-1">
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300">
              2. Elige la ciudad o municipio en {selectedDept}
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={`Buscar ciudad o municipio en ${selectedDept}...`}
                className="w-full min-h-[42px] pl-9 pr-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          {/* Municipality list */}
          <div className="max-h-60 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 gap-1.5 pr-1">
            {filteredMunicipalities.length === 0 ? (
              <p className="text-xs text-slate-500 col-span-full py-4 text-center">
                No encontramos ese municipio en {selectedDept}.
              </p>
            ) : (
              filteredMunicipalities.map((muni) => {
                const candidate: LocationScope = {
                  country: 'Colombia',
                  department: selectedDept,
                  municipality: muni,
                };
                const isSelected = isSameLocation(activeLocation, candidate);
                const isHome = isSameLocation(registeredLocation, candidate);
                return (
                  <button
                    key={`${selectedDept}-${muni}`}
                    type="button"
                    onClick={() => {
                      onSelectLocation(candidate);
                      onClose();
                    }}
                    className={`min-h-[40px] px-3 py-2 rounded-xl border text-left text-xs font-bold flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      isSelected
                        ? 'bg-[#16b84e] text-white border-[#16b84e]'
                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-100 hover:border-[#16b84e]'
                    }`}
                  >
                    <span className="truncate">{muni}</span>
                    <span className="flex items-center gap-1 shrink-0">
                      {isHome && (
                        <span
                          className={`text-[9px] px-1.5 py-0.5 rounded font-black ${
                            isSelected ? 'bg-white/25 text-white' : 'bg-emerald-100 text-[#16b84e]'
                          }`}
                        >
                          MI CIUDAD
                        </span>
                      )}
                      {isSelected && <Check className="w-3.5 h-3.5" />}
                    </span>
                  </button>
                );
              })
            )}
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Al elegir un municipio entrarás a su plataforma propia (por ejemplo <b>Vértice Vivo Popayán, Cauca</b> o <b>Vértice Vivo San Pablo, Nariño</b>). Solo podrás publicar, vender o chatear en el municipio donde estás registrado.
          </p>
        </div>
      </div>
    </div>
  );
};
