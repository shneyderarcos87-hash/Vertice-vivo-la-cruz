import React, { useEffect, useMemo, useRef, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import {
  ArrowLeft,
  CheckCircle2,
  Flag,
  ImagePlus,
  Lock,
  Mail,
  MessageSquare,
  Mic,
  Send,
  Smile,
  Square,
  User,
  Users,
  Video,
  Wifi,
  X,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import {
  emitForumCountChanged,
  filterTodayForumMessages,
  FORUM_CHAT_STORAGE_KEY,
  loadTodayForumMessages,
} from '../lib/forumDaily';
import { uploadMediaFile } from '../lib/media';
import { supabase } from '../lib/supabase';
import { ParsedPost, ProfileRecord } from '../types';

interface ForumViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  channelName?: string;
  locationLabel?: string;
  isLockedOutOfLocation?: boolean;
  registeredLocationLabel?: string;
  onReturnHomeLocation?: () => void;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
  onBack?: () => void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    zone?: string;
  }) => void;
}

interface LatinChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  zone: string;
  text: string;
  sticker?: { emoji: string; label: string };
  imageUrl?: string;
  videoUrl?: string;
  audioUrl?: string;
  createdAt: string;
}

interface OnlineNeighbor {
  id: string;
  name: string;
  zone: string;
  avatar?: string | null;
}

const EMOTICON_LIST = [
  '😀', '😂', '🤣', '😍', '🥰', '😎', '🤩',
  '👏', '🙌', '👍', '❤️', '💚', '🔥', '🎉',
  '🇨🇴', '☕', '🏔️', '🏍️', '🙏', '🥳', '✨',
  '💬', '🤝', '😮', '😢', '🤔', '🌟', '🛒',
];

const STICKER_LIST = [
  { emoji: '👋😄', label: '¡Qué más pues!' },
  { emoji: '💚🇨🇴', label: 'La Cruz presente' },
  { emoji: '🔥💯', label: '¡Qué buen dato!' },
  { emoji: '🤝✨', label: '¡Trato hecho!' },
  { emoji: '🙏❤️', label: '¡Mil gracias!' },
  { emoji: '🏍️💨', label: 'Ya voy en camino' },
  { emoji: '☕🏔️', label: 'Tómese un tinto' },
  { emoji: '🥳🎉', label: '¡A celebrar pues!' },
];

function loadCachedMessages(): LatinChatMessage[] {
  return loadTodayForumMessages<LatinChatMessage>(120);
}

export const ForumView: React.FC<ForumViewProps> = ({
  posts,
  currentUserId,
  profile,
  isGuest,
  channelName = 'vv:foro:latinchat',
  locationLabel = 'La Cruz',
  isLockedOutOfLocation = false,
  registeredLocationLabel,
  onReturnHomeLocation,
  onSelectPost,
  onRequireAuth,
  onBack,
  onOpenPrivateMessage,
}) => {
  const [messages, setMessages] = useState<LatinChatMessage[]>(() => loadCachedMessages());
  const [onlineUsers, setOnlineUsers] = useState<OnlineNeighbor[]>([]);
  const [connected, setConnected] = useState(false);
  const [showOnlineList, setShowOnlineList] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 640 : false
  );
  const [inputText, setInputText] = useState('');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [pickerTab, setPickerTab] = useState<'emojis' | 'stickers'>('stickers');
  const [attachedImage, setAttachedImage] = useState<string | null>(null);
  const [attachedVideo, setAttachedVideo] = useState<string | null>(null);
  const [attachedAudio, setAttachedAudio] = useState<string | null>(null);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordSeconds, setRecordSeconds] = useState(0);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [chatNotice, setChatNotice] = useState<string | null>(null);
  const [showExitConfirm, setShowExitConfirm] = useState(false);
  const [customStickers, setCustomStickers] = useState<Array<{ id: string; dataUrl: string; name: string }>>(() => {
    try {
      const raw = localStorage.getItem('vv_custom_stickers_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [selectedUser, setSelectedUser] = useState<{
    id: string;
    name: string;
    avatar?: string | null;
    zone: string;
  } | null>(null);
  const [showFullProfileCard, setShowFullProfileCard] = useState(false);
  const [reportStatus, setReportStatus] = useState<string | null>(null);

  const channelRef = useRef<RealtimeChannel | null>(null);
  const messagesRef = useRef<LatinChatMessage[]>(messages);
  const endOfChatRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordChunksRef = useRef<Blob[]>([]);
  const recordTimerRef = useRef<number | null>(null);

  const mySenderId = currentUserId || 'anon-' + Math.random().toString(36).slice(2, 7);
  const mySenderName = profile?.display_name || (isGuest ? 'Visitante' : 'Vecino de La Cruz');
  const myZone = profile?.zone || LA_CRUZ_ZONES[0];

  const pinnedForumPosts = useMemo(
    () => posts.filter((p) => p.category === 'foro').slice(0, 6),
    [posts]
  );

  // Auto-prune anything from previous day (reset at 4:00 AM Colombia time) & persist + emit count
  useEffect(() => {
    const clean = filterTodayForumMessages(messages).slice(-150);
    messagesRef.current = clean;
    try {
      if (clean.length === 0) {
        localStorage.removeItem(FORUM_CHAT_STORAGE_KEY);
      } else {
        localStorage.setItem(FORUM_CHAT_STORAGE_KEY, JSON.stringify(clean.slice(-120)));
      }
    } catch {
      // ignore storage quota errors
    }
    emitForumCountChanged(clean.length);
  }, [messages]);

  // Periodically check if 4:00 AM Colombia time has passed so open chat clears automatically
  useEffect(() => {
    const timer = window.setInterval(() => {
      setMessages((prev) => {
        const clean = filterTodayForumMessages(prev);
        return clean.length === prev.length ? prev : clean;
      });
    }, 60_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    endOfChatRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  useEffect(() => {
    return () => {
      if (recordTimerRef.current) window.clearInterval(recordTimerRef.current);
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.stop();
      }
    };
  }, []);

  useEffect(() => {
    const channel = supabase.channel(channelName, {
      config: {
        broadcast: { self: false },
        presence: { key: currentUserId || `guest-${Math.random().toString(36).slice(2, 8)}` },
      },
    });

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState() as Record<string, Array<OnlineNeighbor>>;
        const list: OnlineNeighbor[] = [];
        const seen = new Set<string>();
        Object.values(state).forEach((entries) => {
          entries.forEach((entry) => {
            if (entry?.id && !seen.has(entry.id)) {
              seen.add(entry.id);
              list.push(entry);
            }
          });
        });
        setOnlineUsers(list);
      })
      .on('broadcast', { event: 'latinchat:msg' }, ({ payload }) => {
        const incoming = payload as LatinChatMessage;
        if (!incoming?.id) return;
        setMessages((prev) => {
          const filtered = filterTodayForumMessages(prev);
          if (filtered.some((m) => m.id === incoming.id)) return filtered;
          return filterTodayForumMessages([...filtered, incoming]).slice(-150);
        });
      })
      .on('broadcast', { event: 'latinchat:sync_req' }, () => {
        const recent = filterTodayForumMessages(messagesRef.current);
        if (recent.length > 0) {
          channel.send({
            type: 'broadcast',
            event: 'latinchat:sync_res',
            payload: { history: recent.slice(-30) },
          });
        }
      })
      .on('broadcast', { event: 'latinchat:sync_res' }, ({ payload }) => {
        const history = (payload as { history?: LatinChatMessage[] })?.history;
        if (!Array.isArray(history) || history.length === 0) return;
        setMessages((prev) => {
          const map = new Map<string, LatinChatMessage>();
          filterTodayForumMessages(prev).forEach((m) => map.set(m.id, m));
          filterTodayForumMessages(history).forEach((m) => {
            if (m?.id) map.set(m.id, m);
          });
          return Array.from(map.values())
            .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())
            .slice(-150);
        });
      })
      .on('broadcast', { event: 'latinchat:delete' }, ({ payload }) => {
        const targetId = (payload as { id?: string })?.id;
        if (!targetId) return;
        setMessages((prev) => prev.filter((m) => m.id !== targetId));
      })
      .on('broadcast', { event: 'latinchat:clear' }, () => {
        setMessages([]);
        try {
          localStorage.removeItem(FORUM_CHAT_STORAGE_KEY);
        } catch {
          // ignore
        }
        emitForumCountChanged(0);
      })
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          setConnected(true);
          await channel.track({
            id: mySenderId,
            name: mySenderName,
            zone: myZone,
            avatar: profile?.avatar_url || null,
          });
          channel.send({
            type: 'broadcast',
            event: 'latinchat:sync_req',
            payload: { from: mySenderId },
          });
        }
      });

    channelRef.current = channel;
    return () => {
      setConnected(false);
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [channelName, currentUserId, mySenderId, mySenderName, myZone, profile?.avatar_url]);

  const handleUploadImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setUploadingMedia(true);
    setChatNotice(null);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
    setUploadingMedia(false);
    if (error || !url) {
      setChatNotice(error || 'No se pudo subir la imagen.');
      return;
    }
    setAttachedImage(url);
    inputRef.current?.focus();
  };

  const handleUploadVideo = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setChatNotice('Porfa sube un video corto (máximo 15 MB).');
      return;
    }
    setUploadingMedia(true);
    setChatNotice(null);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId, { allowVideo: true });
    setUploadingMedia(false);
    if (error || !url) {
      setChatNotice(error || 'No se pudo subir el video corto.');
      return;
    }
    setAttachedVideo(url);
    inputRef.current?.focus();
  };

  const handleToggleVoiceRecord = async () => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (isRecording && mediaRecorderRef.current) {
      mediaRecorderRef.current.stop();
      setIsRecording(false);
      if (recordTimerRef.current) {
        window.clearInterval(recordTimerRef.current);
        recordTimerRef.current = null;
      }
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      setChatNotice('Tu navegador no soporta grabación de notas de voz.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recordChunksRef.current = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) recordChunksRef.current.push(ev.data);
      };
      recorder.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recordChunksRef.current, { type: recorder.mimeType || 'audio/webm' });
        if (blob.size < 200) return;
        const ext = (recorder.mimeType || '').includes('mp4') ? 'm4a' : 'webm';
        const file = new File([blob], `nota-voz-${Date.now()}.${ext}`, {
          type: blob.type || 'audio/webm',
        });
        setUploadingMedia(true);
        setChatNotice(null);
        const { url } = await uploadMediaFile(file, 'posts', currentUserId, { allowAudio: true });
        if (url) {
          setAttachedAudio(url);
        } else if (blob.size <= 350 * 1024) {
          const reader = new FileReader();
          reader.onload = () => {
            if (typeof reader.result === 'string') setAttachedAudio(reader.result);
          };
          reader.readAsDataURL(blob);
        } else {
          setChatNotice('No se pudo subir la nota de voz (muy larga o sin permiso de almacenamiento).');
        }
        setUploadingMedia(false);
        setRecordSeconds(0);
      };
      mediaRecorderRef.current = recorder;
      recorder.start();
      setIsRecording(true);
      setRecordSeconds(0);
      recordTimerRef.current = window.setInterval(() => {
        setRecordSeconds((s) => s + 1);
      }, 1000);
    } catch {
      setChatNotice('Activa el permiso del micrófono para grabar notas de voz.');
    }
  };

  const handleAppendEmoji = (emoji: string) => {
    setInputText((prev) => `${prev}${emoji}`);
    inputRef.current?.focus();
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (isLockedOutOfLocation) {
      setChatNotice(
        `Tu cuenta pertenece a ${registeredLocationLabel || 'tu municipio registrado'}. Solo puedes escribir en tu propia sala.`
      );
      return;
    }
    const cleanText = inputText.trim();
    if (!cleanText && !attachedImage && !attachedVideo && !attachedAudio) return;

    const msg: LatinChatMessage = {
      id: `${currentUserId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      senderId: currentUserId,
      senderName: mySenderName,
      senderAvatar: profile?.avatar_url || null,
      zone: myZone,
      text: cleanText,
      imageUrl: attachedImage || undefined,
      videoUrl: attachedVideo || undefined,
      audioUrl: attachedAudio || undefined,
      createdAt: new Date().toISOString(),
    };

    setMessages((prev) => filterTodayForumMessages([...prev, msg]).slice(-150));
    setInputText('');
    setAttachedImage(null);
    setAttachedVideo(null);
    setAttachedAudio(null);
    setShowEmojiPicker(false);
    setChatNotice(null);

    await channelRef.current?.send({
      type: 'broadcast',
      event: 'latinchat:msg',
      payload: msg,
    });
  };

  const handleOpenProfilePopover = (u: {
    id: string;
    name: string;
    avatar?: string | null;
    zone: string;
  }) => {
    setSelectedUser(u);
    setShowFullProfileCard(false);
    setReportStatus(null);
  };

  const handleReportUser = async (target: { id: string; name: string; zone: string }) => {
    try {
      await supabase.from('app_events').insert({
        event_type: 'chat_user_report',
        actor_id: currentUserId || null,
        metadata: {
          reported_user_id: target.id,
          reported_user_name: target.name,
          reported_user_zone: target.zone,
          reporter_name: mySenderName,
          channel: 'foro_chat',
        },
      });
    } catch {
      // ignore if offline / RLS blocks
    }
    setReportStatus(`Reporte enviado sobre ${target.name}. Gestor Total lo revisará.`);
  };

  if (isGuest) {
    return (
      <div className="fixed inset-0 z-50 h-dvh w-screen bg-[#0b141a] flex items-center justify-center p-4">
        <button
          type="button"
          onClick={() => setShowExitConfirm(true)}
          aria-label="Salir del foro"
          className="fixed top-4 left-4 z-50 w-11 h-11 rounded-full border border-white/50 bg-transparent text-white flex items-center justify-center hover:bg-white/15 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5 stroke-[2]" />
        </button>

        <div className="max-w-lg w-full rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-7 text-center space-y-4 shadow-xl vv-pop-in">
          <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] mx-auto flex items-center justify-center">
            <Lock className="w-6 h-6" />
          </div>
          <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Foro Chat · Solo usuarios registrados
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            En modo invitado puedes chismosear anuncios y escuchar radio, pero pa&apos; entrar al
            Foro Chat en vivo inicia sesión o crea tu cuenta.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
          >
            iniciar sesión o registrarme
          </button>
        </div>

        {showExitConfirm && (
          <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
            <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 text-center shadow-2xl vv-pop-in">
              <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                ¿Seguro que quieres salir de la sala de chat foro?
              </h2>
              <div className="flex items-center justify-center gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowExitConfirm(false)}
                  className="flex-1 min-h-[42px] rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-xs cursor-pointer"
                >
                  Quedarme
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setShowExitConfirm(false);
                    onBack?.();
                  }}
                  className="flex-1 min-h-[42px] rounded-xl bg-[#ffd62e] text-slate-950 font-bold text-xs cursor-pointer"
                >
                  Sí, salir
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[70] h-[100dvh] w-full flex flex-col bg-[#efeae2] dark:bg-[#0b141a] overflow-hidden">
      {/* Fullscreen Top Room Header with inline Back arrow */}
      <div className="px-3 sm:px-5 py-2.5 bg-[#0d3b20] text-white flex items-center justify-between gap-2 shrink-0 pt-safe">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setShowExitConfirm(true)}
            aria-label="Regresar de la sala de chat foro"
            title="Salir del foro"
            className="w-9 h-9 rounded-full border border-white/50 bg-white/10 text-white hover:bg-white/20 flex items-center justify-center cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-5 h-5 stroke-[2]" />
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <h1 className="font-display font-extrabold text-sm sm:text-base truncate">
                Foro Chat · {locationLabel}
              </h1>
              <span className="inline-flex items-center gap-1 text-[10px] font-bold text-[#ffd62e] shrink-0">
                <Wifi className={`w-3 h-3 ${connected ? 'text-[#16b84e]' : 'text-amber-300'}`} />
                <span>{connected ? 'En línea' : 'Conectando...'}</span>
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-white/15 text-[10px] font-extrabold text-white tabular-nums shrink-0">
                {messages.length} hoy
              </span>
            </div>
            <p className="hidden sm:block text-[10px] text-emerald-100/85 truncate">
              Se borra automáticamente cada día a las 4:00 a. m. · Toca un nombre para ver perfil o chatear en privado
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setShowOnlineList((v) => !v)}
          aria-expanded={showOnlineList}
          title={showOnlineList ? 'Ocultar lista de personas en sala' : 'Mostrar lista de personas en sala'}
          className="min-h-[36px] px-2.5 sm:px-3 py-1 rounded-xl bg-white/15 hover:bg-white/25 text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer border border-white/20"
        >
          <Users className="w-4 h-4 text-[#ffd62e]" />
          <span className="hidden sm:inline">{showOnlineList ? 'Ocultar sala' : 'Ver sala'}</span>
          <span className="tabular-nums">({Math.max(1, onlineUsers.length)})</span>
        </button>
      </div>

      {/* Body with Left Connected Names Sidebar + Chat Stream */}
      <div className="flex-1 min-h-0 flex">
        {showOnlineList && (
          <aside
            aria-label="Personas conectadas en el chat"
            className="w-36 sm:w-48 shrink-0 border-r border-slate-300/70 dark:border-slate-800 bg-white/95 dark:bg-[#101920] flex flex-col overflow-hidden"
          >
            <div className="px-2.5 py-2 border-b border-slate-200 dark:border-slate-800 bg-emerald-50/70 dark:bg-[#15241c] flex items-center justify-between gap-1 shrink-0">
              <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#0d3b20] dark:text-[#16b84e] truncate">
                En sala ({Math.max(1, onlineUsers.length)})
              </span>
              <button
                type="button"
                onClick={() => setShowOnlineList(false)}
                aria-label="Ocultar barra lateral"
                className="w-6 h-6 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 flex items-center justify-center cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-1.5 space-y-1">
              {(onlineUsers.length > 0
                ? onlineUsers
                : [
                    {
                      id: mySenderId,
                      name: mySenderName,
                      zone: myZone,
                      avatar: profile?.avatar_url || null,
                    },
                  ]
              ).map((u) => (
                <button
                  key={u.id}
                  type="button"
                  onClick={() =>
                    handleOpenProfilePopover({
                      id: u.id,
                      name: u.name,
                      avatar: u.avatar,
                      zone: u.zone,
                    })
                  }
                  className="w-full text-left px-2 py-2 rounded-lg text-xs font-semibold text-slate-800 dark:text-slate-100 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 hover:text-[#117a36] dark:hover:text-[#16b84e] transition-colors truncate cursor-pointer"
                  title={`Opciones para ${u.name}`}
                >
                  {u.name}
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Full-Window Real-Time Chat Stream */}
        <div className="flex-1 min-w-0 overflow-y-auto p-3 sm:p-5 space-y-3">
        {pinnedForumPosts.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-1">
            {pinnedForumPosts.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => onSelectPost(p)}
                className="shrink-0 max-w-[260px] text-left rounded-2xl bg-white/95 dark:bg-[#16222a] border border-emerald-200/80 dark:border-slate-700 px-3 py-2 shadow-xs hover:border-[#16b84e] cursor-pointer"
              >
                <p className="text-[10px] font-bold uppercase text-[#16b84e] truncate">
                  Aviso fijado · {p.zone}
                </p>
                <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  {p.title}
                </p>
              </button>
            ))}
          </div>
        )}

        {messages.length === 0 ? (
          <div className="h-full min-h-[240px] flex flex-col items-center justify-center text-center px-4">
            <div className="max-w-sm rounded-3xl bg-white/90 dark:bg-[#16222a]/90 border border-slate-200 dark:border-slate-800 p-6 space-y-2 shadow-sm">
              <MessageSquare className="w-9 h-9 text-[#16b84e] mx-auto" />
              <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                ¡Qué más pues! Bienvenido a la sala
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                Saluda a tus vecinos, manda notas de voz, videos cortos, fotos o emoticons en tiempo real.
              </p>
            </div>
          </div>
        ) : (
          messages.map((msg) => {
            const mine = Boolean(currentUserId && msg.senderId === currentUserId);
            const openUser = () =>
              handleOpenProfilePopover({
                id: msg.senderId,
                name: msg.senderName,
                avatar: msg.senderAvatar,
                zone: msg.zone,
              });
            return (
              <div
                key={msg.id}
                className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
              >
                {!mine && (
                  <button
                    type="button"
                    onClick={openUser}
                    title={`Ver perfil o enviar mensaje a ${msg.senderName}`}
                    className="cursor-pointer shrink-0 rounded-full"
                  >
                    {msg.senderAvatar ? (
                      <img
                        src={msg.senderAvatar}
                        alt={msg.senderName}
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full object-cover border border-[#16b84e]/60"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-[#16b84e] text-white font-bold text-xs flex items-center justify-center">
                        {msg.senderName.slice(0, 1).toUpperCase()}
                      </div>
                    )}
                  </button>
                )}

                <div
                  className={`max-w-[84%] sm:max-w-[68%] rounded-2xl px-3.5 py-2.5 shadow-xs space-y-1.5 ${
                    mine
                      ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-white rounded-br-sm'
                      : 'bg-white dark:bg-[#1b2730] text-slate-900 dark:text-slate-100 rounded-bl-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 text-[11px]">
                    <button
                      type="button"
                      onClick={openUser}
                      className={`font-bold hover:underline cursor-pointer ${
                        mine ? 'text-[#0d6832] dark:text-emerald-200' : 'text-[#16b84e]'
                      }`}
                    >
                      {mine ? 'Tú' : msg.senderName}
                    </button>
                    <span className="text-[10px] text-slate-500 dark:text-slate-300/80 truncate">
                      {msg.zone}
                    </span>
                  </div>

                  {msg.imageUrl && (
                    <button
                      type="button"
                      onClick={() => setLightboxImage(msg.imageUrl || null)}
                      className="block rounded-xl overflow-hidden border border-black/10 max-w-full cursor-pointer"
                    >
                      <img
                        src={msg.imageUrl}
                        alt="Imagen compartida en el foro"
                        referrerPolicy="no-referrer"
                        className="max-h-64 w-auto object-contain bg-black/5"
                      />
                    </button>
                  )}

                  {msg.videoUrl && (
                    <video
                      src={msg.videoUrl}
                      controls
                      playsInline
                      className="max-h-64 w-full rounded-xl bg-black border border-black/15"
                    />
                  )}

                  {msg.audioUrl && (
                    <audio
                      src={msg.audioUrl}
                      controls
                      preload="metadata"
                      className="w-full min-w-[210px] max-w-[300px] h-9"
                    />
                  )}

                  {msg.sticker ? (
                    <div className="px-2 py-2 flex flex-col items-center justify-center text-center gap-1 select-none">
                      <span className="text-4xl leading-none drop-shadow-xs">{msg.sticker.emoji}</span>
                      <span className="text-xs font-extrabold tracking-tight opacity-90">
                        {msg.sticker.label}
                      </span>
                    </div>
                  ) : msg.text ? (
                    (() => {
                      const matchedSticker = STICKER_LIST.find(
                        (s) => msg.text === `${s.emoji}  ${s.label}`
                      );
                      if (matchedSticker) {
                        return (
                          <div className="px-2 py-2 flex flex-col items-center justify-center text-center gap-1 select-none">
                            <span className="text-4xl leading-none drop-shadow-xs">
                              {matchedSticker.emoji}
                            </span>
                            <span className="text-xs font-extrabold tracking-tight opacity-90">
                              {matchedSticker.label}
                            </span>
                          </div>
                        );
                      }
                      return (
                        <p className="text-sm whitespace-pre-wrap break-words leading-relaxed">
                          {msg.text}
                        </p>
                      );
                    })()
                  ) : null}

                  <p className="text-[10px] text-right text-slate-500 dark:text-slate-300/75 tabular-nums">
                    {new Date(msg.createdAt).toLocaleTimeString('es-CO', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </p>
                </div>

                {mine &&
                  ((msg.senderAvatar || profile?.avatar_url) ? (
                    <img
                      src={msg.senderAvatar || profile?.avatar_url || ''}
                      alt={profile?.display_name || msg.senderName}
                      referrerPolicy="no-referrer"
                      className="w-8 h-8 rounded-full object-cover border border-[#16b84e]/50 shrink-0"
                    />
                  ) : (
                    <div className="w-8 h-8 rounded-full bg-[#16b84e] text-white font-bold text-xs flex items-center justify-center shrink-0">
                      {(profile?.display_name || msg.senderName).slice(0, 1).toUpperCase()}
                    </div>
                  ))}
              </div>
            );
          })
        )}
        <div ref={endOfChatRef} />
        </div>
      </div>

      {/* Bottom Sticky Composer Bar */}
      <div className="relative border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] p-2.5 sm:p-3 pb-safe shrink-0 space-y-2">
        {chatNotice && (
          <p className="text-xs text-amber-600 dark:text-amber-400 px-1">{chatNotice}</p>
        )}

        {(attachedImage || attachedVideo || attachedAudio) && (
          <div className="flex flex-wrap items-center gap-2">
            {attachedImage && (
              <div className="flex items-center gap-2 p-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <img src={attachedImage} alt="Adjunto" className="w-10 h-10 rounded-lg object-cover" />
                <span className="text-xs font-semibold">Imagen</span>
                <button
                  type="button"
                  onClick={() => setAttachedImage(null)}
                  className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {attachedVideo && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700">
                <Video className="w-4 h-4 text-[#16b84e]" />
                <span className="text-xs font-semibold">Video listo</span>
                <button
                  type="button"
                  onClick={() => setAttachedVideo(null)}
                  className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
            {attachedAudio && (
              <div className="flex items-center gap-2 px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800">
                <audio src={attachedAudio} controls className="h-7 max-w-[180px]" />
                <button
                  type="button"
                  onClick={() => setAttachedAudio(null)}
                  className="w-6 h-6 rounded-lg bg-slate-200 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            )}
          </div>
        )}

        {showEmojiPicker && (
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 overflow-hidden">
            <div className="grid grid-cols-2 border-b border-slate-200 dark:border-slate-700 text-xs font-extrabold">
              <button
                type="button"
                onClick={() => setPickerTab('stickers')}
                className={`py-2 cursor-pointer transition-colors ${
                  pickerTab === 'stickers'
                    ? 'bg-[#16b84e] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Stickers
              </button>
              <button
                type="button"
                onClick={() => setPickerTab('emojis')}
                className={`py-2 cursor-pointer transition-colors ${
                  pickerTab === 'emojis'
                    ? 'bg-[#16b84e] text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                Emoticons
              </button>
            </div>
            {pickerTab === 'stickers' ? (
              <div className="p-2 space-y-2 max-h-56 overflow-y-auto">
                <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                  <span className="text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                    Stickers locales y de tu galería / carpeta de WhatsApp
                  </span>
                  <label className="min-h-[28px] px-2.5 py-1 rounded-lg bg-[#16b84e] text-white text-[10.5px] font-bold cursor-pointer inline-flex items-center gap-1 shrink-0">
                    <ImagePlus className="w-3 h-3" />
                    <span>Importar stickers</span>
                    <input
                      type="file"
                      accept="image/webp,image/png,image/gif"
                      multiple
                      className="hidden"
                      onChange={(e) => {
                        const files = Array.from(e.target.files || []).slice(0, 12);
                        e.target.value = '';
                        files.forEach((file) => {
                          if (file.size > 380 * 1024) {
                            setChatNotice(`"${file.name}" pesa mucho (>380 KB). Usa stickers ligeros.`);
                            return;
                          }
                          const reader = new FileReader();
                          reader.onload = () => {
                            if (typeof reader.result !== 'string') return;
                            const nextItem = {
                              id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                              dataUrl: reader.result,
                              name: file.name.replace(/\.[^.]+$/, ''),
                            };
                            setCustomStickers((prev) => {
                              const next = [nextItem, ...prev].slice(0, 30);
                              try {
                                localStorage.setItem('vv_custom_stickers_v1', JSON.stringify(next));
                              } catch {
                                setChatNotice('Espacio local de stickers lleno.');
                              }
                              return next;
                            });
                          };
                          reader.readAsDataURL(file);
                        });
                      }}
                    />
                  </label>
                </div>

                {customStickers.length > 0 && (
                  <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                    {customStickers.map((cs) => (
                      <div key={cs.id} className="relative group">
                        <button
                          type="button"
                          onClick={() => {
                            const msg: LatinChatMessage = {
                              id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                              senderId: mySenderId,
                              senderName: mySenderName,
                              senderAvatar: profile?.avatar_url || null,
                              zone: myZone,
                              text: '',
                              imageUrl: cs.dataUrl,
                              createdAt: new Date().toISOString(),
                            };
                            setMessages((prev) => filterTodayForumMessages([...prev, msg]).slice(-120));
                            channelRef.current?.send({
                              type: 'broadcast',
                              event: 'latinchat:msg',
                              payload: msg,
                            });
                            setShowEmojiPicker(false);
                          }}
                          className="w-full aspect-square p-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] cursor-pointer flex items-center justify-center"
                          title={cs.name}
                        >
                          <img src={cs.dataUrl} alt={cs.name} className="w-full h-full object-contain" />
                        </button>
                        <button
                          type="button"
                          aria-label="Quitar sticker"
                          onClick={() => {
                            setCustomStickers((prev) => {
                              const next = prev.filter((x) => x.id !== cs.id);
                              try {
                                localStorage.setItem('vv_custom_stickers_v1', JSON.stringify(next));
                              } catch {
                                // ignore
                              }
                              return next;
                            });
                          }}
                          className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-rose-600 text-white text-[9px] font-bold flex items-center justify-center opacity-0 group-hover:opacity-100 cursor-pointer"
                        >
                          ×
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                  {STICKER_LIST.map((st) => (
                    <button
                      key={st.label}
                      type="button"
                      onClick={() => {
                        const stickerText = `${st.emoji}  ${st.label}`;
                        const msg: LatinChatMessage = {
                          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
                          senderId: mySenderId,
                          senderName: mySenderName,
                          senderAvatar: profile?.avatar_url || null,
                          zone: myZone,
                          text: stickerText,
                          sticker: { emoji: st.emoji, label: st.label },
                          createdAt: new Date().toISOString(),
                        };
                        setMessages((prev) => filterTodayForumMessages([...prev, msg]).slice(-120));
                        channelRef.current?.send({
                          type: 'broadcast',
                          event: 'latinchat:msg',
                          payload: msg,
                        });
                        setShowEmojiPicker(false);
                      }}
                      className="p-2.5 rounded-xl bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 border border-slate-200 dark:border-slate-700 text-center cursor-pointer flex flex-col items-center gap-0.5"
                    >
                      <span className="text-2xl leading-none">{st.emoji}</span>
                      <span className="text-[10.5px] font-bold text-slate-700 dark:text-slate-200 leading-tight">
                        {st.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="p-2.5 grid grid-cols-7 sm:grid-cols-14 gap-1.5 max-h-44 overflow-y-auto">
                {EMOTICON_LIST.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => handleAppendEmoji(em)}
                    className="h-9 rounded-xl hover:bg-white dark:hover:bg-slate-800 text-lg flex items-center justify-center cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Two-row mobile-friendly toolbar so Stickers, Foto/GIF, Video corto, Audio & Texto are ALWAYS visible */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => {
              setPickerTab('stickers');
              setShowEmojiPicker((v) => !v);
            }}
            aria-label="Elegir sticker o emoticon"
            className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
              showEmojiPicker
                ? 'border-[#16b84e] bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e]'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200'
            }`}
          >
            <Smile className="w-4 h-4 text-[#16b84e]" />
            <span>Stickers</span>
          </button>

          <label className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
            <ImagePlus className={`w-4 h-4 ${uploadingMedia ? 'animate-pulse text-[#16b84e]' : 'text-sky-600'}`} />
            <span>Foto/GIF</span>
            <input
              type="file"
              accept="image/*,.gif"
              className="hidden"
              disabled={uploadingMedia}
              onChange={handleUploadImage}
            />
          </label>

          <label className="min-h-[36px] px-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200 text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0">
            <Video className="w-4 h-4 text-rose-500" />
            <span>Video corto</span>
            <input
              type="file"
              accept="video/*"
              className="hidden"
              disabled={uploadingMedia}
              onChange={handleUploadVideo}
            />
          </label>

          <button
            type="button"
            onClick={handleToggleVoiceRecord}
            aria-label={isRecording ? 'Detener grabación' : 'Grabar nota de voz'}
            className={`min-h-[36px] px-2.5 rounded-xl border text-[11px] font-bold inline-flex items-center gap-1.5 cursor-pointer shrink-0 ${
              isRecording
                ? 'border-amber-500 bg-amber-500 text-slate-950 animate-pulse'
                : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 text-slate-700 dark:text-slate-200'
            }`}
          >
            {isRecording ? <Square className="w-3.5 h-3.5 fill-current" /> : <Mic className="w-4 h-4 text-amber-600 dark:text-[#ffd62e]" />}
            <span>{isRecording ? `${recordSeconds}s · Detener` : 'Audio'}</span>
          </button>
        </div>

        {isLockedOutOfLocation ? (
          <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-800 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Lock className="w-4 h-4 shrink-0" />
              <span>
                Solo lectura en <b>{locationLabel}</b>. Tu cuenta pertenece a{' '}
                <b>{registeredLocationLabel || 'tu municipio registrado'}</b>.
              </span>
            </span>
            {onReturnHomeLocation && (
              <button
                type="button"
                onClick={onReturnHomeLocation}
                className="min-h-[34px] px-3 py-1 rounded-xl bg-[#16b84e] text-white font-bold cursor-pointer whitespace-nowrap"
              >
                Ir a mi chat
              </button>
            )}
          </div>
        ) : (
          <form onSubmit={handleSendMessage} className="flex items-center gap-2">
            <input
              ref={inputRef}
              type="text"
              maxLength={600}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              placeholder="Escribe aquí tu mensaje..."
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm"
            />

            <button
              type="submit"
              disabled={
                uploadingMedia ||
                (!inputText.trim() && !attachedImage && !attachedVideo && !attachedAudio)
              }
              className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Send className="w-4 h-4" />
              <span>Enviar</span>
            </button>
          </form>
        )}
      </div>

      {/* User Action Menu: Ver perfil / Enviar mensaje privado / Reportar */}
      {selectedUser && (
        <div
          className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4"
          onClick={() => setSelectedUser(null)}
        >
          <div
            className="w-full max-w-xs rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 text-center space-y-3.5 shadow-2xl vv-pop-in"
            onClick={(e) => e.stopPropagation()}
          >
            {selectedUser.avatar ? (
              <img
                src={selectedUser.avatar}
                alt={selectedUser.name}
                referrerPolicy="no-referrer"
                className="w-16 h-16 rounded-full object-cover mx-auto ring-4 ring-[#16b84e]"
              />
            ) : (
              <div className="w-16 h-16 rounded-full bg-[#16b84e] text-white font-display font-extrabold text-2xl flex items-center justify-center mx-auto">
                {selectedUser.name.slice(0, 1).toUpperCase()}
              </div>
            )}
            <div>
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                {selectedUser.name}
              </h3>
              <p className="text-xs text-slate-500">{selectedUser.zone}</p>
            </div>

            {showFullProfileCard && (
              <div className="rounded-2xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800/60 p-3 text-left text-xs space-y-1">
                <p className="font-bold text-[#0d3b20] dark:text-[#16b84e]">Ficha de perfil</p>
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">Nombre:</span> {selectedUser.name}
                </p>
                <p className="text-slate-700 dark:text-slate-200">
                  <span className="font-semibold">Sector:</span> {selectedUser.zone}
                </p>
                <p className="text-slate-600 dark:text-slate-300 font-mono text-[11px]">
                  ID: {selectedUser.id.slice(0, 10)}
                </p>
              </div>
            )}

            {reportStatus && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 px-3 py-2 text-[11px] font-semibold text-amber-800 dark:text-amber-200 flex items-center justify-center gap-1.5">
                <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                <span>{reportStatus}</span>
              </div>
            )}

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => setShowFullProfileCard((v) => !v)}
                className="w-full min-h-[42px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-900 dark:text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <User className="w-4 h-4 text-[#16b84e]" />
                <span>{showFullProfileCard ? 'Ocultar perfil' : 'Ver perfil'}</span>
              </button>

              {selectedUser.id !== currentUserId && onOpenPrivateMessage && (
                <button
                  type="button"
                  onClick={() => {
                    onOpenPrivateMessage({
                      userId: selectedUser.id,
                      name: selectedUser.name,
                      avatar: selectedUser.avatar,
                      zone: selectedUser.zone,
                    });
                    setSelectedUser(null);
                  }}
                  className="w-full min-h-[42px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Mail className="w-4 h-4" />
                  <span>Enviar mensaje privado</span>
                </button>
              )}

              {selectedUser.id !== currentUserId && (
                <button
                  type="button"
                  onClick={() => handleReportUser(selectedUser)}
                  className="w-full min-h-[42px] rounded-xl bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800 text-[#ffd62e] dark:text-amber-300 font-bold text-xs inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Flag className="w-4 h-4" />
                  <span>Reportar</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="w-full min-h-[38px] rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Always-shown Exit Confirmation Modal */}
      {showExitConfirm && (
        <div
          className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 space-y-4 text-center shadow-2xl vv-pop-in">
            <h2 className="font-display font-extrabold text-lg text-slate-900 dark:text-white">
              ¿Seguro que quieres salir de la sala de chat foro?
            </h2>
            <p className="text-xs text-slate-500">
              Recuerda que los mensajes de la sala se reinician automáticamente todos los días después de las 4:00 a. m.
            </p>
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => setShowExitConfirm(false)}
                className="flex-1 min-h-[44px] rounded-xl border border-slate-300 dark:border-slate-700 font-bold text-xs sm:text-sm cursor-pointer"
              >
                Seguir aquí
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowExitConfirm(false);
                  onBack?.();
                }}
                className="flex-1 min-h-[44px] rounded-xl bg-[#ffd62e] hover:bg-amber-600 text-slate-950 font-bold text-xs sm:text-sm cursor-pointer"
              >
                Sí, salir
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Image Lightbox */}
      {lightboxImage && (
        <div
          className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4"
          onClick={() => setLightboxImage(null)}
        >
          <img
            src={lightboxImage}
            alt="Imagen ampliada del chat"
            className="max-w-full max-h-[88vh] rounded-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
