import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bluetooth,
  Check,
  CheckCheck,
  Copy,
  Edit3,
  Inbox,
  Mail,
  MailOpen,
  Phone,
  RefreshCw,
  RotateCcw,
  Search,
  Send,
  Star,
  Trash2,
  User,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { encodeDirectMessageNotes, ParsedDirectMessage } from '../lib/messages';
import { supabase } from '../lib/supabase';
import { ProfileRecord } from '../types';
import { useBackInterceptor } from '../lib/backInterceptor';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { addPermDeletedMessageIds, getPermDeletedMessageIds } from '../lib/municipalSettings';
import { recordAuditEvent } from '../lib/auditLog';
import { notifyError, notifyInfo, notifySuccess, notifyWarning } from '../lib/appNotice';

export interface ActiveThreadTarget {
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar?: string;
  postId?: string | null;
  postTitle?: string;
}

interface MessagesViewProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  messages: ParsedDirectMessage[];
  initialThread?: ActiveThreadTarget | null;
  onRefreshMessages: () => Promise<void> | void;
  onRequireAuth: () => void;
}

type MailFolder = 'recibidos' | 'no_leidos' | 'enviados' | 'destacados' | 'papelera';

interface ThreadSummary {
  threadKey: string;
  otherUserId: string;
  otherUserName: string;
  otherUserAvatar?: string;
  postId: string | null;
  postTitle?: string;
  items: ParsedDirectMessage[];
  unreadCount: number;
  hasIncoming: boolean;
  hasOutgoing: boolean;
  lastMessageAt: string;
  lastPreview: string;
}

const STARS_STORAGE_KEY = 'vv_mail_stars_v1';
const TRASH_STORAGE_KEY = 'vv_mail_trash_v1';
const BT_QUEUE_STORAGE_KEY = 'vv_bt_queue_v1';
const WIFI_CHAT_STORAGE_KEY = 'vv_wifi_local_chat_v1';

interface LocalMeshMessage {
  id: string;
  sender: string;
  text: string;
  room: string;
  createdAt: string;
  channel: 'wifi' | 'bluetooth';
}

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function loadLocalMeshMessages(key: string): LocalMeshMessage[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export const MessagesView: React.FC<MessagesViewProps> = ({
  currentUserId,
  profile,
  isGuest,
  messages,
  initialThread,
  onRefreshMessages,
  onRequireAuth,
}) => {
  const [folder, setFolder] = useState<MailFolder>('recibidos');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [checkedKeys, setCheckedKeys] = useState<string[]>([]);
  const [starredKeys, setStarredKeys] = useState<string[]>(() => loadStringArray(STARS_STORAGE_KEY));
  const [trashedKeys, setTrashedKeys] = useState<string[]>(() => loadStringArray(TRASH_STORAGE_KEY));
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [composeOpen, setComposeOpen] = useState(false);
  const [permDeletedTick, setPermDeletedTick] = useState(0);
  const [pendingDeleteKeys, setPendingDeleteKeys] = useState<string[] | null>(null);
  const [deletingBusy, setDeletingBusy] = useState(false);
  const [mode, setMode] = useState<'crm' | 'bluetooth' | 'wifi'>('crm');
  const [channelTab, setChannelTab] = useState<'none' | 'sms'>('none');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsText, setSmsText] = useState('');
  const [channelNote, setChannelNote] = useState<string | null>(null);
  const [btDeviceName, setBtDeviceName] = useState<string | null>(null);
  const [btDraft, setBtDraft] = useState('');
  const [btQueue, setBtQueue] = useState<LocalMeshMessage[]>(() =>
    loadLocalMeshMessages(BT_QUEUE_STORAGE_KEY)
  );
  const [wifiRoom, setWifiRoom] = useState('LA-CRUZ-LOCAL');
  const [wifiDraft, setWifiDraft] = useState('');
  const [wifiMessages, setWifiMessages] = useState<LocalMeshMessage[]>(() =>
    loadLocalMeshMessages(WIFI_CHAT_STORAGE_KEY)
  );
  const wifiChannelRef = useRef<BroadcastChannel | null>(null);
  const hasWebBluetooth =
    typeof navigator !== 'undefined' &&
    'bluetooth' in navigator &&
    typeof (navigator as Navigator & { bluetooth?: unknown }).bluetooth === 'object';
  const [calendarAlarms, setCalendarAlarms] = useState<Array<{ id: string; title: string; date: string; time?: string }>>(() => {
    try {
      const raw = localStorage.getItem('vv_calendar_alarms_inbox_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const endRef = useRef<HTMLDivElement | null>(null);

  useBackInterceptor(composeOpen || selectedKey !== null, () => {
    if (composeOpen) {
      setComposeOpen(false);
      return;
    }
    setSelectedKey(null);
  });

  useEffect(() => {
    try {
      localStorage.setItem(STARS_STORAGE_KEY, JSON.stringify(starredKeys));
    } catch {
      // ignore
    }
  }, [starredKeys]);

  useEffect(() => {
    try {
      localStorage.setItem(TRASH_STORAGE_KEY, JSON.stringify(trashedKeys));
    } catch {
      // ignore
    }
  }, [trashedKeys]);

  useEffect(() => {
    try {
      localStorage.setItem(BT_QUEUE_STORAGE_KEY, JSON.stringify(btQueue.slice(-100)));
    } catch {
      // ignore
    }
  }, [btQueue]);

  useEffect(() => {
    try {
      localStorage.setItem(WIFI_CHAT_STORAGE_KEY, JSON.stringify(wifiMessages.slice(-200)));
    } catch {
      // ignore
    }
  }, [wifiMessages]);

  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    const ch = new BroadcastChannel('vv-local-mesh-v1');
    wifiChannelRef.current = ch;
    ch.onmessage = (ev) => {
      const msg = ev.data as LocalMeshMessage | undefined;
      if (!msg || !msg.id || !msg.text) return;
      setWifiMessages((prev) => {
        if (prev.some((m) => m.id === msg.id)) return prev;
        return [...prev.slice(-199), msg];
      });
      notifyInfo('Mensaje local recibido', `${msg.sender} (${msg.room}): ${msg.text.slice(0, 50)}`);
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === WIFI_CHAT_STORAGE_KEY) {
        setWifiMessages(loadLocalMeshMessages(WIFI_CHAT_STORAGE_KEY));
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      ch.close();
      wifiChannelRef.current = null;
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const threads = useMemo<ThreadSummary[]>(() => {
    if (!currentUserId) return [];
    const map = new Map<string, ThreadSummary>();

    const permDeleted = getPermDeletedMessageIds();
    const sorted = [...messages]
      .filter((m) => !permDeleted.has(String(m.id)))
      .sort(
        (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
      );

    for (const msg of sorted) {
      const iAmSender = msg.senderId === currentUserId;
      const otherId = iAmSender ? msg.recipientId : msg.senderId;
      if (!otherId) continue;

      const key = `${otherId}::${msg.postId || 'general'}`;
      const otherName = iAmSender ? msg.recipientName : msg.senderName;
      const otherAvatar = iAmSender ? undefined : msg.senderAvatar;

      const existing = map.get(key);
      if (!existing) {
        map.set(key, {
          threadKey: key,
          otherUserId: otherId,
          otherUserName: otherName,
          otherUserAvatar: otherAvatar,
          postId: msg.postId,
          postTitle: msg.postTitle,
          items: [msg],
          unreadCount: msg.isUnreadFor(currentUserId) ? 1 : 0,
          hasIncoming: !iAmSender,
          hasOutgoing: iAmSender,
          lastMessageAt: msg.createdAt,
          lastPreview: msg.text,
        });
      } else {
        existing.items.push(msg);
        if (otherAvatar) existing.otherUserAvatar = otherAvatar;
        if (otherName && otherName !== 'Anunciante' && otherName !== 'Vecino') {
          existing.otherUserName = otherName;
        }
        if (msg.postTitle && !existing.postTitle) existing.postTitle = msg.postTitle;
        if (msg.isUnreadFor(currentUserId)) existing.unreadCount += 1;
        if (!iAmSender) existing.hasIncoming = true;
        if (iAmSender) existing.hasOutgoing = true;
        existing.lastMessageAt = msg.createdAt;
        existing.lastPreview = msg.text;
      }
    }

    if (initialThread && initialThread.otherUserId !== currentUserId) {
      const initKey = `${initialThread.otherUserId}::${initialThread.postId || 'general'}`;
      if (!map.has(initKey)) {
        map.set(initKey, {
          threadKey: initKey,
          otherUserId: initialThread.otherUserId,
          otherUserName: initialThread.otherUserName,
          otherUserAvatar: initialThread.otherUserAvatar,
          postId: initialThread.postId || null,
          postTitle: initialThread.postTitle,
          items: [],
          unreadCount: 0,
          hasIncoming: false,
          hasOutgoing: true,
          lastMessageAt: new Date().toISOString(),
          lastPreview: 'Nueva conversación',
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => new Date(b.lastMessageAt).getTime() - new Date(a.lastMessageAt).getTime()
    );
  }, [messages, currentUserId, initialThread, permDeletedTick]);

  const folderCounts = useMemo(() => {
    const active = threads.filter((t) => !trashedKeys.includes(t.threadKey));
    return {
      recibidos: active.filter((t) => t.hasIncoming || t.items.length === 0).length,
      no_leidos: active.reduce((sum, t) => sum + (t.unreadCount > 0 ? 1 : 0), 0),
      enviados: active.filter((t) => t.hasOutgoing).length,
      destacados: active.filter((t) => starredKeys.includes(t.threadKey)).length,
      papelera: threads.filter((t) => trashedKeys.includes(t.threadKey)).length,
    };
  }, [threads, starredKeys, trashedKeys]);

  const filteredThreads = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return threads.filter((t) => {
      const inTrash = trashedKeys.includes(t.threadKey);
      if (folder === 'papelera') {
        if (!inTrash) return false;
      } else {
        if (inTrash) return false;
        if (folder === 'no_leidos' && t.unreadCount === 0) return false;
        if (folder === 'enviados' && !t.hasOutgoing) return false;
        if (folder === 'destacados' && !starredKeys.includes(t.threadKey)) return false;
      }
      if (!q) return true;
      return `${t.otherUserName} ${t.postTitle || ''} ${t.lastPreview}`.toLowerCase().includes(q);
    });
  }, [threads, folder, trashedKeys, starredKeys, searchQuery]);

  useEffect(() => {
    if (initialThread && currentUserId) {
      const initKey = `${initialThread.otherUserId}::${initialThread.postId || 'general'}`;
      setSelectedKey(initKey);
      setFolder('recibidos');
    }
  }, [initialThread, currentUserId]);

  const activeThread = useMemo(
    () => threads.find((t) => t.threadKey === selectedKey) || null,
    [threads, selectedKey]
  );

  // Auto mark incoming messages as read when opening a thread
  useEffect(() => {
    if (!currentUserId || !activeThread) return;
    const unreadIds = activeThread.items
      .filter((m) => m.isUnreadFor(currentUserId))
      .map((m) => m.id);
    if (unreadIds.length === 0) return;

    supabase
      .from('deals')
      .update({ status: 'confirmed' })
      .in('id', unreadIds)
      .then(() => {
        onRefreshMessages();
      });
  }, [activeThread, currentUserId, onRefreshMessages]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [activeThread?.items.length]);

  const senderLabel = profile?.display_name || 'Vecino (Local)';

  const handleSendWifiMessage = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = wifiDraft.trim();
    const roomClean = wifiRoom.trim().toUpperCase() || 'LA-CRUZ-LOCAL';
    if (!clean) return;
    const msg: LocalMeshMessage = {
      id: `wifi_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: senderLabel,
      text: clean,
      room: roomClean,
      createdAt: new Date().toISOString(),
      channel: 'wifi',
    };
    setWifiMessages((prev) => [...prev.slice(-199), msg]);
    wifiChannelRef.current?.postMessage(msg);
    setWifiDraft('');
    notifySuccess('Enviado en Red Local', `Mensaje publicado en la sala ${roomClean} (sin internet).`);
  };

  const handleAddBtQueue = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = btDraft.trim();
    if (!clean) return;
    const msg: LocalMeshMessage = {
      id: `bt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      sender: senderLabel,
      text: clean,
      room: btDeviceName || 'Pendiente de emparejar',
      createdAt: new Date().toISOString(),
      channel: 'bluetooth',
    };
    setBtQueue((prev) => [...prev.slice(-99), msg]);
    setBtDraft('');
    notifySuccess('Nota guardada para Bluetooth', 'Quedó en tu cola sin conexión lista para compartir.');
  };

  const handleScanBluetooth = async () => {
    const nav = navigator as Navigator & {
      bluetooth?: { requestDevice: (opts: { acceptAllDevices: boolean }) => Promise<{ name?: string }> };
    };
    if (!nav.bluetooth) {
      const msg = 'Este navegador no tiene Web Bluetooth habilitado. Usa Chrome/Edge en HTTPS o la app Android nativa para emparejar.';
      setChannelNote(msg);
      notifyWarning('Bluetooth no disponible aquí', msg);
      return;
    }
    try {
      const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
      const dName = device.name || 'Dispositivo cercano';
      setBtDeviceName(dName);
      setChannelNote(`Dispositivo detectado: ${dName}.`);
      notifySuccess('Bluetooth emparejado', `Se detectó "${dName}".`);
    } catch {
      const msg = 'Búsqueda cancelada o sin permisos de Bluetooth.';
      setChannelNote(msg);
      notifyInfo('Búsqueda cancelada', msg);
    }
  };

  const copyTextHelper = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      notifySuccess('Copiado', `${label} copiado al portapapeles.`);
    } catch {
      notifyWarning('No se pudo copiar', 'Selecciona el texto y cópialo manualmente.');
    }
  };

  const visibleWifiMessages = wifiMessages.filter(
    (m) => m.room === (wifiRoom.trim().toUpperCase() || 'LA-CRUZ-LOCAL')
  );

  const renderModeSwitcher = () => (
    <div className="px-3 sm:px-4 py-2.5 border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-[#131b22] grid grid-cols-3 gap-2">
      <button
        type="button"
        onClick={() => setMode('crm')}
        className={`min-h-[42px] px-2 sm:px-3 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
          mode === 'crm'
            ? 'bg-[#16b84e] text-white border-emerald-300 shadow-sm'
            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#16b84e]'
        }`}
      >
        <Mail className="w-4 h-4 shrink-0" />
        <span className="truncate">CRM</span>
      </button>
      <button
        type="button"
        onClick={() => setMode('bluetooth')}
        className={`min-h-[42px] px-2 sm:px-3 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
          mode === 'bluetooth'
            ? 'bg-indigo-600 text-white border-indigo-300 shadow-sm'
            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
        }`}
      >
        <Bluetooth className="w-4 h-4 shrink-0" />
        <span className="truncate">Bluetooth</span>
      </button>
      <button
        type="button"
        onClick={() => setMode('wifi')}
        className={`min-h-[42px] px-2 sm:px-3 rounded-2xl border text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
          mode === 'wifi'
            ? 'bg-sky-600 text-white border-sky-300 shadow-sm'
            : 'bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-sky-400'
        }`}
      >
        <Wifi className="w-4 h-4 shrink-0" />
        <span className="truncate">Wi-Fi / Red Local</span>
      </button>
    </div>
  );

  const renderBluetoothPane = () => (
    <div className="p-4 sm:p-5 space-y-4">
      <div className="rounded-2xl bg-indigo-50/80 dark:bg-indigo-950/35 border border-indigo-200 dark:border-indigo-800/70 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display font-extrabold text-sm text-indigo-800 dark:text-indigo-200">
            <Bluetooth className="w-5 h-5" />
            <span>Mensajería por Bluetooth</span>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
            {hasWebBluetooth ? 'Web Bluetooth disponible' : 'Requiere navegador compatible / APK'}
          </span>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          Sin internet puedes preparar y guardar mensajes en tu cola local o buscar dispositivos Bluetooth compatibles. Nota honesta: en navegador web, Web Bluetooth solo permite emparejar dispositivos desde Chrome/Edge en HTTPS; el envío directo teléfono a teléfono sin internet requiere Bluetooth nativo en la APK.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={handleScanBluetooth}
            className="min-h-[38px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Bluetooth className="w-4 h-4" />
            <span>Buscar dispositivo Bluetooth</span>
          </button>
          {btDeviceName && (
            <span className="text-xs font-bold text-indigo-700 dark:text-indigo-300">
              Detectado: {btDeviceName}
            </span>
          )}
        </div>
        {channelNote && (
          <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">{channelNote}</p>
        )}
      </div>

      <form onSubmit={handleAddBtQueue} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          maxLength={400}
          value={btDraft}
          onChange={(e) => setBtDraft(e.target.value)}
          placeholder="Escribe un mensaje offline para guardar en cola Bluetooth..."
          className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
        <button
          type="submit"
          disabled={!btDraft.trim()}
          className="min-h-[42px] px-4 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>Guardar en cola</span>
        </button>
      </form>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold">
          <span>Cola offline Bluetooth ({btQueue.length})</span>
          {btQueue.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setBtQueue([]);
                notifyInfo('Cola limpiada', 'Se borró la cola offline de Bluetooth.');
              }}
              className="text-rose-600 hover:underline cursor-pointer"
            >
              Limpiar
            </button>
          )}
        </div>
        {btQueue.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            No hay mensajes en cola. Escribe uno arriba para guardarlo sin conexión.
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-[300px] overflow-y-auto">
            {[...btQueue].reverse().map((m) => (
              <div key={m.id} className="p-3 flex items-start justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-bold text-slate-900 dark:text-white break-words">{m.text}</p>
                  <p className="text-[10.5px] text-slate-500 mt-0.5">
                    {m.room} · {new Date(m.createdAt).toLocaleString('es-CO', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => copyTextHelper(m.text, 'Mensaje Bluetooth')}
                  className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copiar</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );

  const renderWifiPane = () => (
    <div className="p-4 sm:p-5 space-y-4">
      <div className="rounded-2xl bg-sky-50/80 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800/70 p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-display font-extrabold text-sm text-sky-800 dark:text-sky-200">
            <WifiOff className="w-5 h-5" />
            <span>Mensajería Wi-Fi / Red Local (Sin internet)</span>
          </div>
          <span className="text-[11px] font-bold px-2.5 py-0.5 rounded-full bg-white/80 dark:bg-slate-900/70 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800">
            Canal local activo
          </span>
        </div>
        <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
          Esta sala funciona <b>gratis y sin datos móviles</b> usando almacenamiento local y BroadcastChannel (sincroniza al instante pestañas y ventanas abiertas en este mismo equipo). Para chatear directo entre dos celulares distintos sin internet se requiere red mesh/Wi-Fi Direct nativa en la APK.
        </p>
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <label className="text-xs font-bold text-slate-700 dark:text-slate-300">Sala local:</label>
          <input
            type="text"
            maxLength={24}
            value={wifiRoom}
            onChange={(e) => setWifiRoom(e.target.value.toUpperCase())}
            className="min-h-[34px] px-3 rounded-xl border border-sky-300 dark:border-sky-700 bg-white dark:bg-slate-900 text-xs font-mono font-bold"
          />
          <button
            type="button"
            onClick={() => copyTextHelper(wifiRoom.trim().toUpperCase() || 'LA-CRUZ-LOCAL', 'Código de sala')}
            className="min-h-[34px] px-3 rounded-xl bg-sky-600/15 hover:bg-sky-600/25 text-sky-800 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>Copiar sala</span>
          </button>
        </div>
      </div>

      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-50/60 dark:bg-[#0e1419]/60">
        <div className="px-4 py-2.5 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold">
          <span>Sala #{wifiRoom.trim().toUpperCase() || 'LA-CRUZ-LOCAL'} ({visibleWifiMessages.length})</span>
          {visibleWifiMessages.length > 0 && (
            <button
              type="button"
              onClick={() => {
                const roomClean = wifiRoom.trim().toUpperCase() || 'LA-CRUZ-LOCAL';
                setWifiMessages((prev) => prev.filter((m) => m.room !== roomClean));
                notifyInfo('Sala vaciada', `Se limpiaron los mensajes locales de ${roomClean}.`);
              }}
              className="text-rose-600 hover:underline cursor-pointer"
            >
              Limpiar sala
            </button>
          )}
        </div>
        <div className="p-3 space-y-2 max-h-[300px] overflow-y-auto">
          {visibleWifiMessages.length === 0 ? (
            <p className="py-8 text-center text-xs text-slate-500">
              No hay mensajes aún en esta sala local. Escribe abajo para probar el envío inmediato sin internet.
            </p>
          ) : (
            visibleWifiMessages.map((m) => {
              const mine = m.sender === senderLabel;
              return (
                <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
                  <div
                    className={`max-w-[82%] rounded-2xl px-3.5 py-2 text-xs shadow-xs ${
                      mine
                        ? 'bg-sky-600 text-white rounded-br-sm'
                        : 'bg-white dark:bg-[#1b2630] text-slate-900 dark:text-white border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                    }`}
                  >
                    <p className={`text-[10px] font-bold mb-0.5 ${mine ? 'text-sky-100' : 'text-sky-600 dark:text-sky-400'}`}>
                      {m.sender}
                    </p>
                    <p className="break-words">{m.text}</p>
                    <p className={`text-[9.5px] mt-0.5 text-right ${mine ? 'text-sky-100/90' : 'text-slate-400'}`}>
                      {new Date(m.createdAt).toLocaleTimeString('es-CO', { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      <form onSubmit={handleSendWifiMessage} className="flex flex-col sm:flex-row gap-2">
        <input
          type="text"
          maxLength={400}
          value={wifiDraft}
          onChange={(e) => setWifiDraft(e.target.value)}
          placeholder="Escribir mensaje sin internet en la sala local..."
          className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
        />
        <button
          type="submit"
          disabled={!wifiDraft.trim()}
          className="min-h-[42px] px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-extrabold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-4 h-4" />
          <span>Enviar local</span>
        </button>
      </form>
    </div>
  );

  if ((!currentUserId || isGuest) && mode === 'crm') {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden vv-fade-up">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2 bg-slate-50/70 dark:bg-[#111820]">
          <Mail className="w-5 h-5 text-[#16b84e]" />
          <h1 className="font-display text-lg font-extrabold">Mensajería</h1>
        </div>
        {renderModeSwitcher()}
        <div className="max-w-lg mx-auto p-6 text-center space-y-4">
          <Inbox className="w-12 h-12 text-[#16b84e] mx-auto" />
          <h2 className="font-display text-xl font-extrabold">CRM privado</h2>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inicia sesión para leer y responder tus mensajes CRM, domicilios y alertas. También puedes usar <b>Bluetooth</b> o <b>Wi-Fi / Red Local</b> sin iniciar sesión.
          </p>
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] text-white font-bold text-sm hover:bg-[#13a043] cursor-pointer"
          >
            Iniciar sesión o crear cuenta
          </button>
        </div>
      </div>
    );
  }

  if (mode !== 'crm') {
    return (
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden vv-fade-up">
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-2 bg-slate-50/70 dark:bg-[#111820]">
          <div className="flex items-center gap-2">
            <Mail className="w-5 h-5 text-[#16b84e]" />
            <h1 className="font-display text-lg font-extrabold">Mensajería</h1>
          </div>
          <span className="text-[11px] font-bold text-slate-500">
            {mode === 'bluetooth' ? 'Modo Bluetooth' : 'Modo Wi-Fi / Red Local'}
          </span>
        </div>
        {renderModeSwitcher()}
        {mode === 'bluetooth' ? renderBluetoothPane() : renderWifiPane()}
      </div>
    );
  }

  const toggleStar = (key: string) => {
    setStarredKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [key, ...prev]));
  };

  const toggleCheck = (key: string) => {
    setCheckedKeys((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const handleBulkTrash = () => {
    if (checkedKeys.length === 0) return;
    if (folder === 'papelera') {
      setTrashedKeys((prev) => prev.filter((k) => !checkedKeys.includes(k)));
    } else {
      setTrashedKeys((prev) => Array.from(new Set([...prev, ...checkedKeys])));
      if (selectedKey && checkedKeys.includes(selectedKey)) setSelectedKey(null);
    }
    setCheckedKeys([]);
  };

  const requestPermanentDelete = (targetKeys: string[]) => {
    if (targetKeys.length === 0) return;
    setPendingDeleteKeys(targetKeys);
  };

  const executePermanentDelete = async () => {
    const targetKeys = pendingDeleteKeys || [];
    if (targetKeys.length === 0) return;
    setDeletingBusy(true);
    setErrorMsg(null);
    try {
      const targetThreads = threads.filter((t) => targetKeys.includes(t.threadKey));
      const msgIds: string[] = [];
      targetThreads.forEach((t) => t.items.forEach((m) => msgIds.push(m.id)));
      if (msgIds.length > 0) {
        const { error } = await supabase.from('deals').delete().in('id', msgIds);
        if (error) {
          console.warn('[MessagesView] RLS impidió borrar físicamente deals, guardando lápida permanente:', error.message);
        }
        await addPermDeletedMessageIds(msgIds);
      }
      setTrashedKeys((prev) => prev.filter((k) => !targetKeys.includes(k)));
      setCheckedKeys((prev) => prev.filter((k) => !targetKeys.includes(k)));
      if (selectedKey && targetKeys.includes(selectedKey)) setSelectedKey(null);
      setPermDeletedTick((t) => t + 1);
      recordAuditEvent(
        `${profile?.display_name || 'Usuario'} eliminó definitivamente ${targetKeys.length} conversación(es) de la papelera.`,
        'eliminacion',
        profile?.display_name || 'Usuario',
        profile?.zone || 'La Cruz'
      );
      await onRefreshMessages();
    } catch {
      setErrorMsg('No se pudo completar la eliminación. Intenta de nuevo.');
    } finally {
      setDeletingBusy(false);
      setPendingDeleteKeys(null);
    }
  };

  const handleBulkMarkRead = async (asRead: boolean) => {
    const ids: string[] = [];
    threads
      .filter((t) => checkedKeys.includes(t.threadKey))
      .forEach((t) => {
        t.items.forEach((m) => {
          if (m.recipientId === currentUserId) ids.push(m.id);
        });
      });
    if (ids.length === 0) return;
    await supabase
      .from('deals')
      .update({ status: asRead ? 'confirmed' : 'reported' })
      .in('id', ids);
    setCheckedKeys([]);
    await onRefreshMessages();
  };

  const handleManualRefresh = async () => {
    setRefreshing(true);
    await onRefreshMessages();
    setRefreshing(false);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !currentUserId || !replyText.trim()) return;
    setSending(true);
    setErrorMsg(null);

    const encodedNotes = encodeDirectMessageNotes({
      senderId: currentUserId,
      senderName: profile?.display_name || 'Vecino de La Cruz',
      senderAvatar: profile?.avatar_url,
      recipientName: activeThread.otherUserName,
      postTitle: activeThread.postTitle,
      text: replyText.trim(),
    });

    const { error } = await supabase.from('deals').insert({
      post_id: activeThread.postId,
      buyer_id: currentUserId,
      seller_id: activeThread.otherUserId,
      category: 'mensaje',
      status: 'reported',
      notes: encodedNotes,
    });

    setSending(false);
    if (error) {
      setErrorMsg(`No se pudo enviar: ${error.message}`);
      notifyError('Error al enviar', error.message);
      return;
    }
    setReplyText('');
    notifySuccess('Mensaje enviado', `Tu respuesta llegó a ${activeThread.otherUserName}.`);
    await onRefreshMessages();
  };

  const folderItems: Array<{ id: MailFolder; label: string; icon: React.FC<{ className?: string }>; count: number }> = [
    { id: 'recibidos', label: 'Recibidos', icon: Inbox, count: folderCounts.recibidos },
    { id: 'no_leidos', label: 'No leídos', icon: Mail, count: folderCounts.no_leidos },
    { id: 'enviados', label: 'Enviados', icon: Send, count: folderCounts.enviados },
    { id: 'destacados', label: 'Destacados', icon: Star, count: folderCounts.destacados },
    { id: 'papelera', label: 'Papelera', icon: Trash2, count: folderCounts.papelera },
  ];

  return (
    <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 shadow-sm overflow-hidden vv-fade-up">
      {/* Gmail-style top search & actions bar */}
      <div className="px-3 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center gap-2.5 bg-slate-50/70 dark:bg-[#111820]">
        <div className="flex items-center gap-2 font-display font-extrabold text-base text-slate-900 dark:text-white pr-2">
          <Mail className="w-5 h-5 text-[#16b84e]" />
          <span>Mensajería</span>
        </div>

        <div className="relative flex-1 min-w-[180px] max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar en CRM, domicilios o avisos..."
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
          />
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          aria-label="Actualizar mensajería"
          className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#16b84e] ${refreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Actualizar</span>
        </button>
      </div>

      {renderModeSwitcher()}

      <div className="grid grid-cols-1 md:grid-cols-12 min-h-[520px]">
        {/* Left Gmail Sidebar */}
        <aside className="md:col-span-3 lg:col-span-2 border-b md:border-b-0 md:border-r border-slate-200 dark:border-slate-800 p-2.5 space-y-2 bg-slate-50/40 dark:bg-[#111820]/60">
          <button
            type="button"
            onClick={() => setComposeOpen((v) => !v)}
            className="w-full min-h-[42px] px-3 py-2 rounded-2xl bg-[#c2e7ff] dark:bg-emerald-900/60 text-slate-900 dark:text-white font-bold text-xs inline-flex items-center justify-center gap-2 shadow-xs cursor-pointer"
          >
            <Edit3 className="w-4 h-4" />
            <span>Redactar</span>
          </button>

          <nav className="flex md:flex-col gap-1 overflow-x-auto pb-1 md:pb-0">
            {folderItems.map((item) => {
              const Icon = item.icon;
              const active = folder === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setFolder(item.id);
                    setSelectedKey(null);
                    setCheckedKeys([]);
                  }}
                  className={`min-h-[36px] px-3 py-1.5 rounded-full text-xs font-bold flex items-center justify-between gap-2 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-emerald-100 dark:bg-emerald-950/60 text-[#0d6832] dark:text-[#16b84e]'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800'
                  }`}
                >
                  <span className="inline-flex items-center gap-2">
                    <Icon className="w-4 h-4" />
                    <span>{item.label}</span>
                  </span>
                  {item.count > 0 && (
                    <span className="tabular-nums text-[11px] font-extrabold">{item.count}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {composeOpen && (
            <div className="rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 p-2.5 text-[11px] text-emerald-900 dark:text-emerald-200">
              Para escribirle a un vecino nuevo, abre su publicación, tienda o perfil en el Foro Chat y pulsa <b>Enviar mensaje</b>.
            </div>
          )}

          {/* External SMS launcher */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Acceso rápido
            </p>
            <div className="grid grid-cols-3 md:grid-cols-1 gap-1">
              <button
                type="button"
                onClick={() => setChannelTab(channelTab === 'sms' ? 'none' : 'sms')}
                className={`min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                  channelTab === 'sms' ? 'bg-sky-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Phone className="w-3.5 h-3.5" />
                <span>SMS</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('bluetooth')}
                className="min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <Bluetooth className="w-3.5 h-3.5 text-indigo-500" />
                <span>Bluetooth</span>
              </button>
              <button
                type="button"
                onClick={() => setMode('wifi')}
                className="min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700"
              >
                <Wifi className="w-3.5 h-3.5 text-sky-500" />
                <span>Wi-Fi Local</span>
              </button>
            </div>
          </div>

          {calendarAlarms.length > 0 && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1">
              <div className="flex items-center justify-between px-1">
                <span className="text-[10px] font-extrabold uppercase text-amber-600 dark:text-[#ffd62e] inline-flex items-center gap-1">
                  <Bell className="w-3 h-3" />
                  <span>Alarmas ({calendarAlarms.length})</span>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setCalendarAlarms([]);
                    try {
                      localStorage.removeItem('vv_calendar_alarms_inbox_v1');
                    } catch {
                      // ignore
                    }
                  }}
                  className="text-[10px] text-slate-400 hover:text-rose-500 cursor-pointer"
                >
                  Limpiar
                </button>
              </div>
              {calendarAlarms.slice(0, 3).map((al) => (
                <div
                  key={al.id}
                  className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 px-2 py-1.5 text-[10.5px]"
                >
                  <p className="font-bold text-slate-900 dark:text-white truncate">{al.title}</p>
                  <p className="text-amber-700 dark:text-amber-300 tabular-nums">
                    {al.date}{al.time ? ` · ${al.time}` : ''}
                  </p>
                </div>
              ))}
            </div>
          )}
        </aside>

        {/* Main Content: Either Thread List (Gmail rows) or Reading Pane */}
        <section className="md:col-span-9 lg:col-span-10 flex flex-col">
          {!activeThread ? (
            <>
              {/* Bulk Toolbar */}
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-slate-600 dark:text-slate-400">
                  <input
                    type="checkbox"
                    checked={
                      filteredThreads.length > 0 &&
                      filteredThreads.every((t) => checkedKeys.includes(t.threadKey))
                    }
                    onChange={(e) =>
                      setCheckedKeys(
                        e.target.checked ? filteredThreads.map((t) => t.threadKey) : []
                      )
                    }
                    className="rounded"
                  />
                  <span>Seleccionar todo</span>
                </label>
                {checkedKeys.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 ml-2">
                    <button
                      type="button"
                      onClick={() => handleBulkMarkRead(true)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <MailOpen className="w-3.5 h-3.5" />
                      <span>Leído</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleBulkMarkRead(false)}
                      className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>No leído</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleBulkTrash}
                      className="px-2.5 py-1 rounded-lg bg-amber-50 dark:bg-amber-950/40 text-amber-600 font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      {folder === 'papelera' ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restaurar</span>
                        </>
                      ) : (
                        <>
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Papelera</span>
                        </>
                      )}
                    </button>
                    {folder === 'papelera' && (
                      <button
                        type="button"
                        onClick={() => requestPermanentDelete(checkedKeys)}
                        className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-bold inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Eliminar definitivamente</span>
                      </button>
                    )}
                  </div>
                )}
              </div>

              {channelTab !== 'none' && (
                <div className="m-3 rounded-2xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 p-3.5 space-y-2.5 text-xs">
                  {channelTab === 'sms' && (
                    <>
                      <p className="font-bold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
                        <Phone className="w-4 h-4" />
                        <span>Enviar mensaje SMS nativo desde tu teléfono</span>
                      </p>
                      <div className="flex flex-wrap gap-2">
                        <input
                          type="tel"
                          value={smsPhone}
                          onChange={(e) => setSmsPhone(e.target.value)}
                          placeholder="Número celular (ej. 3001234567)"
                          className="min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <input
                          type="text"
                          value={smsText}
                          onChange={(e) => setSmsText(e.target.value)}
                          placeholder="Escribe el texto del SMS..."
                          className="flex-1 min-w-[160px] min-h-[36px] px-3 py-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-xs"
                        />
                        <a
                          href={`sms:${smsPhone.replace(/[^0-9+]/g, '')}?body=${encodeURIComponent(smsText)}`}
                          className="min-h-[36px] px-3.5 py-1.5 rounded-xl bg-sky-600 text-white font-bold inline-flex items-center gap-1"
                        >
                          <Send className="w-3.5 h-3.5" />
                          <span>Abrir SMS</span>
                        </a>
                      </div>
                    </>
                  )}
                </div>
              )}

              {/* Rows */}
              <div className="divide-y divide-slate-100 dark:divide-slate-800 overflow-y-auto flex-1">
                {filteredThreads.length === 0 ? (
                  <div className="p-10 text-center space-y-2">
                    <Inbox className="w-9 h-9 text-slate-400 mx-auto" />
                    <p className="font-display font-bold text-sm text-slate-700 dark:text-slate-300">
                      No hay mensajes en “{folder.replace('_', ' ')}”
                    </p>
                  </div>
                ) : (
                  filteredThreads.map((t) => {
                    const isUnread = t.unreadCount > 0;
                    const isStarred = starredKeys.includes(t.threadKey);
                    const isChecked = checkedKeys.includes(t.threadKey);
                    return (
                      <div
                        key={t.threadKey}
                        className={`flex items-center gap-2 sm:gap-3 px-3 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors ${
                          isUnread ? 'bg-emerald-50/45 dark:bg-emerald-950/15' : ''
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleCheck(t.threadKey)}
                          className="rounded shrink-0 cursor-pointer"
                        />
                        <button
                          type="button"
                          onClick={() => toggleStar(t.threadKey)}
                          aria-label={isStarred ? 'Quitar destacado' : 'Destacar mensaje'}
                          className={`p-1 cursor-pointer shrink-0 ${
                            isStarred ? 'text-amber-500' : 'text-slate-300 hover:text-amber-400'
                          }`}
                        >
                          <Star className={`w-4 h-4 ${isStarred ? 'fill-current' : ''}`} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setSelectedKey(t.threadKey)}
                          className="flex-1 min-w-0 text-left flex flex-col sm:flex-row sm:items-center gap-1 sm:gap-3 cursor-pointer"
                        >
                          <div className="flex items-center gap-2 sm:w-44 shrink-0 min-w-0">
                            {t.otherUserAvatar ? (
                              <img
                                src={t.otherUserAvatar}
                                alt={t.otherUserName}
                                referrerPolicy="no-referrer"
                                className="w-6 h-6 rounded-full object-cover shrink-0"
                              />
                            ) : (
                              <div className="w-6 h-6 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-[#16b84e] flex items-center justify-center shrink-0">
                                <User className="w-3.5 h-3.5" />
                              </div>
                            )}
                            <span
                              className={`text-xs sm:text-sm truncate ${
                                isUnread
                                  ? 'font-extrabold text-slate-900 dark:text-white'
                                  : 'font-semibold text-slate-700 dark:text-slate-300'
                              }`}
                            >
                              {t.otherUserName}
                            </span>
                          </div>
                          <div className="flex-1 min-w-0 flex items-center gap-1.5 text-xs sm:text-sm truncate">
                            {t.postTitle && (
                              <span
                                className={`truncate shrink-0 max-w-[180px] ${
                                  isUnread
                                    ? 'font-extrabold text-[#0d6832] dark:text-[#16b84e]'
                                    : 'font-semibold text-slate-700 dark:text-slate-200'
                                }`}
                              >
                                {t.postTitle} —
                              </span>
                            )}
                            <span className="text-slate-500 dark:text-slate-400 truncate">
                              {t.lastPreview}
                            </span>
                          </div>
                          <span className="text-[11px] text-slate-400 tabular-nums shrink-0">
                            {new Date(t.lastMessageAt).toLocaleDateString('es-CO', {
                              day: '2-digit',
                              month: 'short',
                            })}
                          </span>
                        </button>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          ) : (
            /* Reading & Reply Pane */
            <div className="flex flex-col h-full flex-1">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSelectedKey(null)}
                    aria-label="Regresar a la lista"
                    className="w-9 h-9 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-4 h-4" />
                  </button>
                  <div className="min-w-0">
                    <h2 className="font-display font-extrabold text-sm sm:text-base truncate text-slate-900 dark:text-white">
                      {activeThread.postTitle || activeThread.otherUserName}
                    </h2>
                    <p className="text-xs text-slate-500 truncate">{activeThread.otherUserName}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => toggleStar(activeThread.threadKey)}
                    className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer ${
                      starredKeys.includes(activeThread.threadKey)
                        ? 'text-amber-500 bg-amber-50 dark:bg-amber-950/40'
                        : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Star
                      className={`w-4 h-4 ${
                        starredKeys.includes(activeThread.threadKey) ? 'fill-current' : ''
                      }`}
                    />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const k = activeThread.threadKey;
                      setTrashedKeys((prev) =>
                        prev.includes(k) ? prev.filter((x) => x !== k) : [...prev, k]
                      );
                      setSelectedKey(null);
                    }}
                    title={folder === 'papelera' ? 'Restaurar mensaje' : 'Mover a papelera'}
                    className="w-9 h-9 rounded-full text-slate-400 hover:text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40 flex items-center justify-center cursor-pointer"
                  >
                    {folder === 'papelera' ? <RotateCcw className="w-4 h-4" /> : <Trash2 className="w-4 h-4" />}
                  </button>
                  {folder === 'papelera' && (
                    <button
                      type="button"
                      onClick={() => requestPermanentDelete([activeThread.threadKey])}
                      title="Eliminar definitivamente"
                      className="min-h-[34px] px-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-[11px] font-bold flex items-center gap-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Eliminar definitivo</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 p-4 space-y-2.5 overflow-y-auto max-h-[400px] bg-slate-50/70 dark:bg-[#0e1419]/60">
                {activeThread.items.map((msg) => {
                  const mine = msg.senderId === currentUserId;
                  return (
                    <div
                      key={msg.id}
                      className={`flex items-end gap-2 ${mine ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`max-w-[82%] rounded-2xl px-3.5 py-2.5 text-sm shadow-xs ${
                          mine
                            ? 'bg-[#16b84e] text-white rounded-br-sm'
                            : 'bg-white dark:bg-[#1b2630] text-slate-800 dark:text-slate-100 border border-slate-200 dark:border-slate-700 rounded-bl-sm'
                        }`}
                      >
                        <p className="whitespace-pre-wrap break-words">{msg.text}</p>
                        <div
                          className={`mt-1 flex items-center justify-end gap-1 text-[10px] ${
                            mine ? 'text-emerald-100' : 'text-slate-400'
                          }`}
                        >
                          <span>
                            {new Date(msg.createdAt).toLocaleString('es-CO', {
                              day: '2-digit',
                              month: 'short',
                              hour: '2-digit',
                              minute: '2-digit',
                            })}
                          </span>
                          {mine &&
                            (msg.rawDeal.status === 'confirmed' ? (
                              <CheckCheck className="w-3 h-3" />
                            ) : (
                              <Check className="w-3 h-3" />
                            ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endRef} />
              </div>

              {errorMsg && (
                <p className="px-4 py-2 text-xs text-amber-600 dark:text-amber-400">{errorMsg}</p>
              )}

              <form
                onSubmit={handleSend}
                className="p-3 border-t border-slate-100 dark:border-slate-800 flex items-center gap-2"
              >
                <input
                  type="text"
                  maxLength={550}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Responder mensaje..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  disabled={sending || !replyText.trim()}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span className="hidden sm:inline">Enviar</span>
                </button>
              </form>
            </div>
          )}
        </section>
      </div>

      <ConfirmDeleteModal
        open={Boolean(pendingDeleteKeys && pendingDeleteKeys.length > 0)}
        title="¿Eliminar definitivamente?"
        itemLabel={
          pendingDeleteKeys
            ? `${pendingDeleteKeys.length} conversación(es) de la papelera`
            : undefined
        }
        message="Estas conversaciones dejarán de aparecer en tu buzón (Recibidos, Enviados y Papelera) de manera permanente."
        confirmText="Sí, eliminar definitivo"
        loading={deletingBusy}
        onCancel={() => setPendingDeleteKeys(null)}
        onConfirm={executePermanentDelete}
      />
    </div>
  );
};
