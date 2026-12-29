import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  Camera,
  CameraOff,
  ExternalLink,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Radio,
  Send,
  ShoppingBag,
  Square,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  formatLocationLabel,
  getLocationKey,
  isSameLocation,
  LocationScope,
} from '../lib/locationScope';
import {
  extractTikTokHandle,
  extractYouTubeEmbedUrl,
  normalizeTikTokUrl,
  StoreLiveStream,
  StoreStreamKind,
} from '../lib/storeStreams';
import { supabase } from '../lib/supabase';
import { ParsedPost, ProfileRecord } from '../types';

interface LiveChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: string;
}

interface FloatingReaction {
  id: string;
  emoji: string;
  leftPct: number;
}

const LIVE_EMOTIONS = ['🔥', '❤️', '👏', '😍', '🛒', '💸', '🎉', '👍'];

interface StoreLiveRoomModalProps {
  open: boolean;
  stream: StoreLiveStream | null;
  stores: ParsedPost[];
  defaultStore?: ParsedPost | null;
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  activeLocation: LocationScope;
  registeredLocation: LocationScope | null;
  onRequireAuth: () => void;
  onReturnHomeLocation?: () => void;
  onStreamCreated: (created: StoreLiveStream) => void;
  onStreamEnded: (streamId: string) => void;
  onClose: () => void;
}

export const StoreLiveRoomModal: React.FC<StoreLiveRoomModalProps> = ({
  open,
  stream,
  stores,
  defaultStore,
  currentUserId,
  profile,
  isGuest,
  activeLocation,
  registeredLocation,
  onRequireAuth,
  onReturnHomeLocation,
  onStreamCreated,
  onStreamEnded,
  onClose,
}) => {
  // Create form state
  const [selectedStoreId, setSelectedStoreId] = useState<string>('');
  const [customStoreName, setCustomStoreName] = useState('');
  const [kind, setKind] = useState<StoreStreamKind>('tiktok_live');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [externalUrl, setExternalUrl] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  // Live room state
  const [messages, setMessages] = useState<LiveChatMessage[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [viewers, setViewers] = useState(1);
  const [reactions, setReactions] = useState<FloatingReaction[]>([]);
  const [broadcastActive, setBroadcastActive] = useState(false);
  const [micMuted, setMicMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [mediaError, setMediaError] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const isLockedOutOfLocation = Boolean(
    registeredLocation && !isSameLocation(registeredLocation, activeLocation)
  );
  const isOwner = Boolean(stream && currentUserId && stream.ownerId === currentUserId);
  const senderId = currentUserId || 'guest-' + Math.random().toString(36).slice(2, 7);
  const senderName = profile?.display_name || (isGuest ? 'Invitado' : 'Vecino');

  const safeExternalUrl = useMemo(
    () => (stream?.externalUrl ? normalizeTikTokUrl(stream.externalUrl) : null),
    [stream?.externalUrl]
  );
  const tiktokHandle = useMemo(
    () => extractTikTokHandle(safeExternalUrl || undefined),
    [safeExternalUrl]
  );
  const ytEmbedUrl = useMemo(
    () => extractYouTubeEmbedUrl(safeExternalUrl || undefined),
    [safeExternalUrl]
  );

  // Pre-fill default store when opening create dialog
  useEffect(() => {
    if (!open || stream) return;
    if (defaultStore) {
      setSelectedStoreId(defaultStore.id);
      setCustomStoreName(defaultStore.title);
    } else if (stores.length > 0 && !selectedStoreId) {
      setSelectedStoreId(stores[0].id);
      setCustomStoreName(stores[0].title);
    }
    setFormError(null);
  }, [open, stream, defaultStore, stores, selectedStoreId]);

  const stopMediaTracks = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((t) => t.stop());
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setBroadcastActive(false);
    setMicMuted(false);
    setCamOff(false);
  };

  // Stop media whenever modal closes or stream changes
  useEffect(() => {
    if (!open) {
      stopMediaTracks();
      setMessages([]);
      setReactions([]);
      setMediaError(null);
    }
    return () => {
      stopMediaTracks();
    };
  }, [open, stream?.id]);

  // Attach media stream to video element when broadcasting video_live
  useEffect(() => {
    if (videoRef.current && mediaStreamRef.current && stream?.kind === 'video_live') {
      videoRef.current.srcObject = mediaStreamRef.current;
    }
  }, [broadcastActive, stream?.kind]);

  // Auto scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  // Realtime chat, reactions & viewer presence
  useEffect(() => {
    if (!open || !stream) return;

    const channel = supabase.channel(`vv:live:${stream.id}`, {
      config: {
        broadcast: { self: false },
        presence: { key: senderId },
      },
    });

    const spawnReaction = (emoji: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const leftPct = 14 + Math.round(Math.random() * 72);
      setReactions((prev) => [...prev.slice(-18), { id, emoji, leftPct }]);
      window.setTimeout(() => {
        setReactions((prev) => prev.filter((r) => r.id !== id));
      }, 2400);
    };

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const total = Object.keys(state).length;
        setViewers(Math.max(1, total));
      })
      .on('broadcast', { event: 'live:chat' }, ({ payload }) => {
        const msg = payload as LiveChatMessage;
        if (!msg?.id) return;
        setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev.slice(-90), msg]));
      })
      .on('broadcast', { event: 'live:reaction' }, ({ payload }) => {
        const emoji = (payload as { emoji?: string })?.emoji;
        if (emoji) spawnReaction(emoji);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            id: senderId,
            name: senderName,
            joinedAt: new Date().toISOString(),
          });
        }
      });

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [open, stream, senderId, senderName]);

  if (!open) return null;

  const handleCreateStream = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUserId) {
      onRequireAuth();
      return;
    }
    if (isLockedOutOfLocation) {
      setFormError(
        `Tu cuenta está registrada en ${formatLocationLabel(
          registeredLocation
        )}. Regresa a tu ciudad para transmitir.`
      );
      return;
    }

    const pickedStore = stores.find((s) => s.id === selectedStoreId);
    const resolvedStoreName = (pickedStore?.title || customStoreName).trim();
    if (!resolvedStoreName) {
      setFormError('Escribe o selecciona el nombre de tu tienda.');
      return;
    }
    if (!title.trim()) {
      setFormError('Ponle un título llamativo a tu en vivo o podcast.');
      return;
    }

    let normalizedLink: string | undefined;
    if (kind === 'tiktok_live') {
      const clean = normalizeTikTokUrl(externalUrl);
      if (!clean) {
        setFormError('Pega el enlace de TikTok Live (ej. @tutienda o https://www.tiktok.com/@tutienda/live) o YouTube Live.');
        return;
      }
      normalizedLink = clean;
    }

    const created: StoreLiveStream = {
      id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      storeId: pickedStore?.id,
      storeName: resolvedStoreName,
      ownerId: currentUserId,
      ownerName: profile?.display_name || resolvedStoreName,
      ownerAvatar: profile?.avatar_url || undefined,
      title: title.trim(),
      description: description.trim() || 'Mostrando productos, promociones y sorpresas en vivo.',
      kind,
      externalUrl: normalizedLink,
      locationKey: getLocationKey(activeLocation),
      locationLabel: formatLocationLabel(activeLocation),
      active: true,
      startedAt: new Date().toISOString(),
    };

    setTitle('');
    setDescription('');
    setExternalUrl('');
    setFormError(null);
    onStreamCreated(created);
  };

  const handleStartLocalBroadcast = async () => {
    if (!stream || stream.kind === 'tiktok_live') return;
    setMediaError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setMediaError('Tu dispositivo no permite usar cámara/micrófono desde el navegador.');
      return;
    }
    try {
      const constraints =
        stream.kind === 'podcast'
          ? { audio: true, video: false }
          : { video: { facingMode: 'user' }, audio: true };
      const media = await navigator.mediaDevices.getUserMedia(constraints);
      mediaStreamRef.current = media;
      if (videoRef.current && stream.kind === 'video_live') {
        videoRef.current.srcObject = media;
      }
      setBroadcastActive(true);
    } catch {
      setMediaError('Activa el permiso de cámara/micrófono en tu celular o navegador.');
    }
  };

  const handleToggleMic = () => {
    if (!mediaStreamRef.current) return;
    const next = !micMuted;
    mediaStreamRef.current.getAudioTracks().forEach((t) => {
      t.enabled = !next;
    });
    setMicMuted(next);
  };

  const handleToggleCam = () => {
    if (!mediaStreamRef.current) return;
    const next = !camOff;
    mediaStreamRef.current.getVideoTracks().forEach((t) => {
      t.enabled = !next;
    });
    setCamOff(next);
  };

  const handleSendReaction = (emoji: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const leftPct = 14 + Math.round(Math.random() * 72);
    setReactions((prev) => [...prev.slice(-18), { id, emoji, leftPct }]);
    window.setTimeout(() => {
      setReactions((prev) => prev.filter((r) => r.id !== id));
    }, 2400);

    channelRef.current?.send({
      type: 'broadcast',
      event: 'live:reaction',
      payload: { emoji },
    });
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (isGuest || !currentUserId) {
      onRequireAuth();
      return;
    }
    if (isLockedOutOfLocation) return;
    const clean = chatInput.trim();
    if (!clean) return;

    const msg: LiveChatMessage = {
      id: `${senderId}-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      senderId,
      senderName,
      text: clean,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev.slice(-90), msg]);
    setChatInput('');

    channelRef.current?.send({
      type: 'broadcast',
      event: 'live:chat',
      payload: msg,
    });
  };

  return (
    <div
      className="fixed inset-0 z-[72] bg-black/75 backdrop-blur-xs flex items-center justify-center p-2.5 sm:p-5 overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="w-full max-w-3xl max-h-[92dvh] rounded-3xl bg-white dark:bg-[#101820] border border-slate-200 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col vv-pop-in"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top bar */}
        <div className="px-4 sm:px-5 py-3.5 bg-gradient-to-r from-[#08381b] via-[#115c30] to-[#1a1f28] text-white flex items-center justify-between gap-3 shrink-0">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-[10px] font-black uppercase tracking-wider shrink-0">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>{stream ? 'En vivo' : 'Transmitir'}</span>
              </span>
              {stream && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#ffd62e] tabular-nums shrink-0">
                  <Users className="w-3.5 h-3.5" />
                  <span>{viewers} viendo</span>
                </span>
              )}
            </div>
            <h2 className="font-display font-extrabold text-sm sm:text-base truncate mt-0.5">
              {stream ? `${stream.storeName} · ${stream.title}` : 'Iniciar En Vivo o Podcast de Tienda'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="w-9 h-9 rounded-xl bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode 1: Create new Live / Podcast */}
        {!stream ? (
          <form onSubmit={handleCreateStream} className="p-4 sm:p-6 space-y-4 overflow-y-auto">
            {isLockedOutOfLocation && (
              <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Estás visitando <b>{formatLocationLabel(activeLocation)}</b>. Tu cuenta pertenece a{' '}
                    <b>{formatLocationLabel(registeredLocation)}</b> y solo puedes transmitir allí.
                  </span>
                </div>
                {onReturnHomeLocation && (
                  <button
                    type="button"
                    onClick={onReturnHomeLocation}
                    className="px-3 py-1.5 rounded-xl bg-[#16b84e] text-white font-bold cursor-pointer whitespace-nowrap"
                  >
                    Ir a mi ciudad
                  </button>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {[
                {
                  id: 'tiktok_live' as const,
                  title: 'Enlace TikTok / YT Live',
                  desc: 'Pega tu link en vivo y chatea aquí',
                  icon: ExternalLink,
                },
                {
                  id: 'video_live' as const,
                  title: 'Video en vivo directo',
                  desc: 'Cámara y micrófono desde la app',
                  icon: Video,
                },
                {
                  id: 'podcast' as const,
                  title: 'Podcast de audio',
                  desc: 'Habla de ofertas y subastas',
                  icon: Headphones,
                },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = kind === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setKind(opt.id)}
                    className={`rounded-2xl p-3 text-left border transition-all cursor-pointer ${
                      active
                        ? 'border-[#16b84e] bg-emerald-50/80 dark:bg-emerald-950/35 ring-1 ring-[#16b84e]'
                        : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40'
                    }`}
                  >
                    <Icon
                      className={`w-5 h-5 mb-1.5 ${
                        active ? 'text-[#16b84e]' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    />
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">{opt.title}</p>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-snug mt-0.5">
                      {opt.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {stores.length > 0 && (
                <div>
                  <label className="text-xs font-bold block mb-1">Selecciona tu tienda</label>
                  <select
                    value={selectedStoreId}
                    onChange={(e) => {
                      const id = e.target.value;
                      setSelectedStoreId(id);
                      const found = stores.find((s) => s.id === id);
                      if (found) setCustomStoreName(found.title);
                    }}
                    className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="">-- Escribir nombre manual --</option>
                    {stores.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div>
                <label className="text-xs font-bold block mb-1">Nombre de la tienda *</label>
                <input
                  type="text"
                  required
                  value={customStoreName}
                  onChange={(e) => setCustomStoreName(e.target.value)}
                  placeholder="Ej. Moda Nariño / Asadero El Parcero"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="text-xs font-bold block mb-1">Título del en vivo o podcast *</label>
                <input
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Ej. Remate nocturno de calzado · Descuentos en vivo"
                  className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>

              {kind === 'tiktok_live' && (
                <div className="sm:col-span-2">
                  <label className="text-xs font-bold block mb-1">
                    Enlace de TikTok Live o YouTube Live *
                  </label>
                  <input
                    type="text"
                    required
                    value={externalUrl}
                    onChange={(e) => setExternalUrl(e.target.value)}
                    placeholder="Ej. https://www.tiktok.com/@tutienda/live o @tutienda"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="text-xs font-bold block mb-1">
                  ¿Qué productos, promociones o subastas muestras hoy?
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Cuenta brevemente las promos, precios o dinámicas para que la gente se conecte."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
              </div>
            </div>

            {formError && (
              <p className="text-xs font-semibold text-amber-600 dark:text-amber-400">{formError}</p>
            )}

            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={isLockedOutOfLocation}
                className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer shadow-sm"
              >
                <Radio className="w-4 h-4" />
                <span>{kind === 'tiktok_live' ? 'Publicar en vivo ahora' : 'Abrir sala en vivo'}</span>
              </button>
            </div>
          </form>
        ) : (
          /* Mode 2: Live Room Player + Real-time Chat & Floating Reactions */
          <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-5 overflow-hidden">
            {/* Stage */}
            <div className="md:col-span-3 relative bg-slate-950 text-white flex flex-col justify-between min-h-[250px] md:min-h-[420px] overflow-hidden">
              {/* Floating reactions overlay */}
              <div className="pointer-events-none absolute inset-0 overflow-hidden z-20">
                {reactions.map((r) => (
                  <span
                    key={r.id}
                    style={{ left: `${r.leftPct}%` }}
                    className="absolute bottom-6 text-2xl sm:text-3xl animate-bounce drop-shadow-lg transition-all duration-1000"
                  >
                    {r.emoji}
                  </span>
                ))}
              </div>

              {stream.kind === 'tiktok_live' ? (
                ytEmbedUrl ? (
                  <iframe
                    src={ytEmbedUrl}
                    title={stream.title}
                    allow="autoplay; encrypted-media; picture-in-picture"
                    allowFullScreen
                    className="w-full h-full min-h-[250px] border-0"
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-gradient-to-br from-[#0e0f14] via-[#17212a] to-[#0a2f1a]">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-[#25f4ee] via-[#111] to-[#fe2c55] p-[2px] shadow-lg">
                      <div className="w-full h-full rounded-[14px] bg-slate-950 flex items-center justify-center">
                        <Radio className="w-7 h-7 text-rose-500 animate-pulse" />
                      </div>
                    </div>
                    <div className="space-y-1">
                      <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e]">
                        Transmisión externa de tienda
                      </p>
                      <h3 className="font-display font-extrabold text-lg">{stream.storeName}</h3>
                      {tiktokHandle && (
                        <p className="text-xs font-bold text-emerald-300">{tiktokHandle}</p>
                      )}
                      <p className="text-xs text-slate-300 max-w-sm mx-auto">{stream.description}</p>
                    </div>
                    {safeExternalUrl && (
                      <a
                        href={safeExternalUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-extrabold inline-flex items-center gap-2 shadow-lg"
                      >
                        <ExternalLink className="w-4 h-4" />
                        <span>Abrir TikTok Live</span>
                      </a>
                    )}
                    <p className="text-[11px] text-slate-400">
                      Mientras ves la transmisión, chatea y manda reacciones aquí en vivo.
                    </p>
                  </div>
                )
              ) : stream.kind === 'video_live' && isOwner && broadcastActive ? (
                <div className="relative flex-1 bg-black flex items-center justify-center">
                  <video
                    ref={videoRef}
                    autoPlay
                    muted
                    playsInline
                    className={`w-full h-full object-cover ${camOff ? 'opacity-20' : ''}`}
                  />
                  {camOff && (
                    <span className="absolute text-xs font-bold text-slate-300">
                      Cámara pausada
                    </span>
                  )}
                </div>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-3 bg-gradient-to-br from-[#072615] via-[#0f3d23] to-[#111820]">
                  <div className="w-20 h-20 rounded-full bg-white/10 border-2 border-[#16b84e] flex items-center justify-center shadow-inner">
                    {stream.kind === 'podcast' ? (
                      <Headphones className={`w-9 h-9 text-[#ffd62e] ${broadcastActive ? 'animate-pulse' : ''}`} />
                    ) : (
                      <ShoppingBag className="w-9 h-9 text-[#16b84e]" />
                    )}
                  </div>
                  <div className="space-y-1 max-w-sm">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e]">
                      {stream.kind === 'podcast' ? 'Podcast en vivo de tienda' : 'Sala en vivo de tienda'}
                    </p>
                    <h3 className="font-display font-extrabold text-lg">{stream.storeName}</h3>
                    <p className="text-xs text-emerald-50/90">{stream.description}</p>
                    {stream.locationLabel && (
                      <p className="text-[11px] text-emerald-200/80">{stream.locationLabel}</p>
                    )}
                  </div>
                  {mediaError && (
                    <p className="text-[11px] font-semibold text-amber-300 max-w-xs">{mediaError}</p>
                  )}
                  {isOwner && !broadcastActive && (
                    <button
                      type="button"
                      onClick={handleStartLocalBroadcast}
                      className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold inline-flex items-center gap-2 cursor-pointer"
                    >
                      {stream.kind === 'podcast' ? <Mic className="w-4 h-4" /> : <Camera className="w-4 h-4" />}
                      <span>
                        {stream.kind === 'podcast'
                          ? 'Activar micrófono del podcast'
                          : 'Activar cámara y micrófono'}
                      </span>
                    </button>
                  )}
                  {!isOwner && (
                    <p className="text-[11px] text-emerald-100/75 max-w-xs">
                      Sala comunitaria interactiva: envía preguntas, pedidos y reacciones al instante.
                    </p>
                  )}
                </div>
              )}

              {/* Bottom Stage Controls & Reactions */}
              <div className="p-2.5 sm:p-3 bg-black/80 border-t border-white/10 space-y-2 z-10">
                <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
                  {LIVE_EMOTIONS.map((emoji) => (
                    <button
                      key={emoji}
                      type="button"
                      onClick={() => handleSendReaction(emoji)}
                      className="min-w-[36px] h-9 rounded-xl bg-white/10 hover:bg-white/25 text-lg flex items-center justify-center cursor-pointer transition-transform active:scale-125 shrink-0"
                      title={`Reaccionar con ${emoji}`}
                    >
                      {emoji}
                    </button>
                  ))}
                </div>

                {isOwner && (
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-white/10">
                    <div className="flex items-center gap-1.5">
                      {broadcastActive && (
                        <>
                          <button
                            type="button"
                            onClick={handleToggleMic}
                            className="min-h-[34px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                          >
                            {micMuted ? <MicOff className="w-3.5 h-3.5 text-amber-300" /> : <Mic className="w-3.5 h-3.5 text-[#16b84e]" />}
                            <span>{micMuted ? 'Silenciado' : 'Mic activo'}</span>
                          </button>
                          {stream.kind === 'video_live' && (
                            <button
                              type="button"
                              onClick={handleToggleCam}
                              className="min-h-[34px] px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                            >
                              {camOff ? <CameraOff className="w-3.5 h-3.5 text-amber-300" /> : <Camera className="w-3.5 h-3.5 text-[#16b84e]" />}
                              <span>{camOff ? 'Sin cam' : 'Cámara'}</span>
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        stopMediaTracks();
                        onStreamEnded(stream.id);
                      }}
                      className="min-h-[34px] px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-extrabold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>Finalizar en vivo</span>
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Live Chat column */}
            <div className="md:col-span-2 flex flex-col min-h-[240px] max-h-[420px] md:max-h-full bg-white dark:bg-[#111920] border-t md:border-t-0 md:border-l border-slate-200 dark:border-slate-800">
              <div className="px-3 py-2 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-bold">
                <span className="text-slate-900 dark:text-white">Chat del en vivo</span>
                <span className="text-[11px] text-[#16b84e] tabular-nums">{messages.length} msgs</span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-2">
                {messages.length === 0 ? (
                  <p className="text-[11px] text-slate-400 text-center py-6">
                    Sé el primero en saludar, preguntar precios o reaccionar a esta tienda.
                  </p>
                ) : (
                  messages.map((m) => (
                    <div
                      key={m.id}
                      className="rounded-xl bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1.5 text-xs"
                    >
                      <span className="font-extrabold text-[#16b84e] mr-1.5">{m.senderName}:</span>
                      <span className="text-slate-800 dark:text-slate-100 break-words">{m.text}</span>
                    </div>
                  ))
                )}
                <div ref={chatEndRef} />
              </div>

              {isLockedOutOfLocation ? (
                <div className="p-2.5 border-t border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/40 text-[11px] text-amber-900 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>Solo puedes chatear en tu ciudad registrada.</span>
                  {onReturnHomeLocation && (
                    <button
                      type="button"
                      onClick={onReturnHomeLocation}
                      className="px-2 py-1 rounded-lg bg-[#16b84e] text-white font-bold cursor-pointer shrink-0"
                    >
                      Regresar
                    </button>
                  )}
                </div>
              ) : (
                <form
                  onSubmit={handleSendChat}
                  className="p-2.5 border-t border-slate-200 dark:border-slate-800 flex items-center gap-1.5"
                >
                  <input
                    type="text"
                    maxLength={240}
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    placeholder={isGuest ? 'Inicia sesión para chatear' : 'Escribe al en vivo...'}
                    className="flex-1 min-w-0 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="submit"
                    className="w-9 h-9 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white flex items-center justify-center cursor-pointer shrink-0"
                    aria-label="Enviar mensaje"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
