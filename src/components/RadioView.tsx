import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Headphones,
  MessageCircle,
  Pause,
  Play,
  Plus,
  Radio,
  Square,
  Star,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { RadioStationItem } from '../types';
import { StationEmblem } from './StationEmblem';

interface RadioViewProps {
  stations: RadioStationItem[];
  activeStation: RadioStationItem | null;
  isPlaying: boolean;
  isBuffering: boolean;
  playerError: string | null;
  muted: boolean;
  volume: number;
  whatsappOfficial: string;
  isGuest?: boolean;
  onPlayStation: (station: RadioStationItem) => void;
  onStop: () => void;
  onToggleMute: () => void;
  onChangeVolume: (vol: number) => void;
  onAddCustomStation: (station: RadioStationItem) => void;
  onRemoveCustomStation: (id: string) => void;
}

function isSafeHttpUrl(url: string): boolean {
  try {
    const parsed = new URL(url.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export const RadioView: React.FC<RadioViewProps> = ({
  stations,
  activeStation,
  isPlaying,
  isBuffering,
  playerError,
  muted,
  volume,
  whatsappOfficial,
  isGuest = false,
  onPlayStation,
  onStop,
  onToggleMute,
  onChangeVolume,
  onAddCustomStation,
  onRemoveCustomStation,
}) => {
  const [showAddForm, setShowAddForm] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDial, setNewDial] = useState('');
  const [newStreamUrl, setNewStreamUrl] = useState('');
  const [newLogoUrl, setNewLogoUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('vv_radio_favs_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [orderIds, setOrderIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('vv_radio_order_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('vv_radio_favs_v1', JSON.stringify(favoriteIds));
    } catch {
      // ignore
    }
  }, [favoriteIds]);

  useEffect(() => {
    try {
      localStorage.setItem('vv_radio_order_v1', JSON.stringify(orderIds));
    } catch {
      // ignore
    }
  }, [orderIds]);

  const orderedStations = useMemo(() => {
    const base = [...stations];
    base.sort((a, b) => {
      const fa = favoriteIds.includes(a.id) ? 0 : 1;
      const fb = favoriteIds.includes(b.id) ? 0 : 1;
      if (fa !== fb) return fa - fb;
      const ia = orderIds.indexOf(a.id);
      const ib = orderIds.indexOf(b.id);
      if (ia === -1 && ib === -1) return 0;
      if (ia === -1) return 1;
      if (ib === -1) return -1;
      return ia - ib;
    });
    return base;
  }, [stations, favoriteIds, orderIds]);

  const toggleFavoriteStation = (id: string) => {
    setFavoriteIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [id, ...prev]
    );
  };

  const moveStation = (id: string, dir: -1 | 1) => {
    const ids = orderedStations.map((s) => s.id);
    const idx = ids.indexOf(id);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= ids.length) return;
    [ids[idx], ids[targetIdx]] = [ids[targetIdx], ids[idx]];
    setOrderIds(ids);
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);

    const trimmedName = newName.trim();
    const trimmedUrl = newStreamUrl.trim();
    if (!trimmedName || !trimmedUrl) {
      setFormError('Ingresa el nombre de la emisora y su enlace directo de audio.');
      return;
    }
    if (!isSafeHttpUrl(trimmedUrl)) {
      setFormError('El enlace debe comenzar por https:// o http://.');
      return;
    }

    const trimmedLogo = newLogoUrl.trim();
    if (trimmedLogo && !isSafeHttpUrl(trimmedLogo)) {
      setFormError('El enlace del logotipo debe comenzar por https:// o http://.');
      return;
    }

    const item: RadioStationItem = {
      id: `custom-${Date.now()}`,
      name: trimmedName,
      dial: newDial.trim() || 'Online',
      tagline: 'Emisora agregada en este dispositivo',
      genres: 'Transmisión directa en la app',
      streamUrl: trimmedUrl,
      webUrl: trimmedUrl,
      logoUrl: trimmedLogo || undefined,
    };

    onAddCustomStation(item);
    onPlayStation(item);
    setNewName('');
    setNewDial('');
    setNewStreamUrl('');
    setNewLogoUrl('');
    setShowAddForm(false);
  };

  const cleanSupportPhone = whatsappOfficial.replace(/[^0-9]/g, '');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5">
            <Radio className="w-6 h-6 text-[#16b84e]" />
            <span>Emisoras de La Cruz en línea</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Presiona Play para escuchar en vivo directamente aquí en Vértice Vivo, sin salir de la app.
          </p>
        </div>

        {!isGuest && (
          <button
            type="button"
            onClick={() => setShowAddForm((prev) => !prev)}
            className="min-h-[42px] px-4 py-2 rounded-xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4 text-[#16b84e]" />
            <span>{showAddForm ? 'Cerrar formulario' : 'Agregar señal de audio'}</span>
          </button>
        )}
      </div>

      {/* In-App Live Player */}
      <section
        aria-label="Reproductor de radio en vivo"
        className="rounded-3xl bg-gradient-to-br from-[#0d3b20] via-[#124d2b] to-[#16b84e] text-white p-5 sm:p-6 shadow-md border border-white/10"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            {activeStation ? (
              <StationEmblem station={activeStation} size="lg" isPlaying={isPlaying} />
            ) : (
              <div className="w-14 h-14 rounded-2xl bg-white/15 backdrop-blur-md border border-white/25 flex items-center justify-center shrink-0 relative">
                <Headphones className="w-7 h-7 text-[#ffd62e]" />
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-bold uppercase tracking-wider text-[#ffd62e]">
                {isBuffering
                  ? 'Conectando audio...'
                  : isPlaying
                    ? 'Sonando en vivo'
                    : activeStation
                      ? 'En pausa'
                      : 'Listo para escuchar'}
              </p>
              <h2 className="font-display text-xl font-extrabold truncate">
                {activeStation
                  ? `${activeStation.name} (${activeStation.dial})`
                  : 'Elige una emisora de La Cruz'}
              </h2>
              <p className="text-xs sm:text-sm text-emerald-50/90 truncate">
                {activeStation
                  ? activeStation.tagline
                  : 'Toca Play en cualquier tarjeta para reproducir dentro de la aplicación'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onPlayStation(activeStation || stations[0])}
              disabled={!activeStation && stations.length === 0}
              className="min-h-[44px] px-5 py-2 rounded-xl bg-white text-[#0d3b20] hover:bg-emerald-50 font-bold text-xs sm:text-sm inline-flex items-center gap-2 transition-colors cursor-pointer"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-current" /> : <Play className="w-4 h-4 fill-current" />}
              <span>{isPlaying ? 'Pausar' : activeStation ? 'Reanudar' : 'Play'}</span>
            </button>

            {activeStation && (
              <button
                type="button"
                onClick={onStop}
                aria-label="Detener reproducción"
                className="min-h-[44px] min-w-[44px] rounded-xl bg-black/25 hover:bg-black/40 border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
              >
                <Square className="w-4 h-4 fill-current" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleMute}
              aria-label={muted ? 'Activar sonido' : 'Silenciar'}
              className="min-h-[44px] min-w-[44px] rounded-xl bg-black/25 hover:bg-black/40 border border-white/20 flex items-center justify-center transition-colors cursor-pointer"
            >
              {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
            </button>

            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={muted ? 0 : volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              aria-label="Volumen"
              className="w-24 accent-[#ffd62e] cursor-pointer"
            />
          </div>
        </div>

        {playerError && (
          <div className="mt-4 p-3 rounded-2xl bg-black/25 border border-white/15 text-xs text-emerald-50 flex items-start gap-2">
            <AlertCircle className="w-4 h-4 text-[#ffd62e] shrink-0 mt-0.5" />
            <span>{playerError}</span>
          </div>
        )}
      </section>

      {/* Optional Add Custom Audio Stream Form */}
      {!isGuest && showAddForm && (
        <form
          onSubmit={handleAddSubmit}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <div>
            <h2 className="font-display font-bold text-base text-slate-900 dark:text-white">
              Agregar emisora con señal directa de audio
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Pega el enlace directo de streaming (MP3, AAC, Icecast/Shoutcast) para escucharla con Play aquí mismo.
            </p>
          </div>

          {formError && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-300">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Nombre de la emisora
              </label>
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Ej. Estéreo Tajumbina"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Dial / Frecuencia
              </label>
              <input
                type="text"
                value={newDial}
                onChange={(e) => setNewDial(e.target.value)}
                placeholder="Ej. 98.5 FM"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Enlace de audio (https://...)
              </label>
              <input
                type="url"
                value={newStreamUrl}
                onChange={(e) => setNewStreamUrl(e.target.value)}
                placeholder="https://servidor:puerto/stream"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Logotipo (URL opcional)
              </label>
              <input
                type="url"
                value={newLogoUrl}
                onChange={(e) => setNewLogoUrl(e.target.value)}
                placeholder="https://.../logo.png"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm cursor-pointer transition-colors"
          >
            Guardar y reproducir
          </button>
        </form>
      )}

      {/* Stations Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {orderedStations.map((station, stationIdx) => {
          const isCurrent = activeStation?.id === station.id;
          const isStationPlaying = isCurrent && isPlaying;
          const isStationBuffering = isCurrent && isBuffering;
          const isCustom = station.id.startsWith('custom-');
          const isFav = favoriteIds.includes(station.id);
          const cleanStationPhone = station.whatsapp?.replace(/[^0-9]/g, '');

          return (
            <article
              key={station.id}
              className={`rounded-3xl bg-white dark:bg-[#161f27] border p-5 flex flex-col justify-between gap-4 shadow-sm transition-colors ${
                isCurrent
                  ? 'border-[#16b84e] ring-2 ring-[#16b84e]/20'
                  : 'border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/50'
              }`}
            >
              <div className="space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => onPlayStation(station)}
                      aria-label={isStationPlaying ? `Pausar ${station.name}` : `Reproducir ${station.name}`}
                      className="relative shrink-0 cursor-pointer transition-transform active:scale-95"
                    >
                      <StationEmblem station={station} size="md" isPlaying={isStationPlaying} />
                    </button>
                    <div className="min-w-0">
                      <span className="text-xs font-extrabold text-[#16b84e] tabular-nums">
                        {station.dial}
                      </span>
                      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white leading-snug truncate">
                        {station.name}
                      </h3>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => toggleFavoriteStation(station.id)}
                      aria-label={isFav ? `Quitar ${station.name} de favoritas` : `Marcar ${station.name} como favorita`}
                      title={isFav ? 'Favorita' : 'Marcar favorita'}
                      className={`min-h-[32px] min-w-[32px] rounded-xl flex items-center justify-center cursor-pointer ${
                        isFav
                          ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                          : 'text-slate-400 hover:text-amber-500'
                      }`}
                    >
                      <Star className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      type="button"
                      disabled={stationIdx === 0}
                      onClick={() => moveStation(station.id, -1)}
                      aria-label={`Subir ${station.name}`}
                      className="min-h-[32px] min-w-[28px] rounded-lg text-slate-400 hover:text-[#16b84e] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={stationIdx === orderedStations.length - 1}
                      onClick={() => moveStation(station.id, 1)}
                      aria-label={`Bajar ${station.name}`}
                      className="min-h-[32px] min-w-[28px] rounded-lg text-slate-400 hover:text-[#16b84e] disabled:opacity-30 flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    {isCustom && (
                      <button
                        type="button"
                        onClick={() => onRemoveCustomStation(station.id)}
                        aria-label={`Eliminar ${station.name}`}
                        className="min-h-[32px] min-w-[32px] rounded-xl text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center justify-center transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>

                <p className="text-sm font-medium text-slate-700 dark:text-slate-300">
                  {station.tagline}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  {station.genres}
                </p>
              </div>

              <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => onPlayStation(station)}
                  className={`w-full min-h-[44px] px-4 py-2.5 rounded-xl font-bold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer ${
                    isStationPlaying
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90'
                      : 'bg-[#16b84e] hover:bg-[#13a043] text-white'
                  }`}
                >
                  {isStationPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>Pausar emisora</span>
                    </>
                  ) : isStationBuffering ? (
                    <>
                      <Radio className="w-4 h-4 animate-spin" />
                      <span>Conectando señal...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>Play · Escuchar en vivo</span>
                    </>
                  )}
                </button>

                {!isGuest && cleanStationPhone && (
                  <a
                    href={`https://wa.me/57${cleanStationPhone}?text=${encodeURIComponent(
                      `Hola ${station.name}, escuchando desde Vértice Vivo La Cruz`
                    )}`}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full min-h-[38px] px-3 py-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800/70 bg-emerald-50/70 dark:bg-emerald-950/30 text-[#117a36] dark:text-emerald-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Enviar saludo a cabina (WhatsApp)</span>
                  </a>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* Community Broadcaster Note */}
      <div className="rounded-2xl bg-slate-100/80 dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-400">
          ¿Representas otra emisora comunitaria de La Cruz, Nariño? Puedes enviarnos su señal de audio directa para que suene aquí.
        </p>
        {!isGuest && cleanSupportPhone && (
          <a
            href={`https://wa.me/57${cleanSupportPhone}?text=${encodeURIComponent(
              'Hola Vértice Vivo, quiero incluir la señal de audio de una emisora de La Cruz.'
            )}`}
            target="_blank"
            rel="noreferrer"
            className="min-h-[40px] px-4 py-2 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] text-xs font-bold text-slate-800 dark:text-slate-200 inline-flex items-center justify-center gap-1.5 shrink-0 whitespace-nowrap"
          >
            <MessageCircle className="w-4 h-4 text-[#16b84e]" />
            <span>Contactar soporte</span>
          </a>
        )}
      </div>
    </div>
  );
};
