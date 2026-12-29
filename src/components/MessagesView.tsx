import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Bluetooth,
  Check,
  CheckCheck,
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
} from 'lucide-react';
import { encodeDirectMessageNotes, ParsedDirectMessage } from '../lib/messages';
import { supabase } from '../lib/supabase';
import { ProfileRecord } from '../types';
import { useBackInterceptor } from '../lib/backInterceptor';
import { ConfirmDeleteModal } from './ConfirmDeleteModal';
import { addPermDeletedMessageIds, getPermDeletedMessageIds } from '../lib/municipalSettings';
import { recordAuditEvent } from '../lib/auditLog';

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

function loadStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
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
  const [channelTab, setChannelTab] = useState<'none' | 'sms' | 'bluetooth' | 'wifi'>('none');
  const [smsPhone, setSmsPhone] = useState('');
  const [smsText, setSmsText] = useState('');
  const [channelNote, setChannelNote] = useState<string | null>(null);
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

  if (!currentUserId || isGuest) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
        <Inbox className="w-12 h-12 text-[#16b84e] mx-auto" />
        <h1 className="font-display text-2xl font-extrabold">Bandeja de entrada</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Inicia sesión con tu cuenta para leer y responder mensajes privados, domicilios y alertas de subastas.
        </p>
        <button
          type="button"
          onClick={onRequireAuth}
          className="min-h-[48px] px-6 py-3 rounded-xl bg-[#16b84e] text-white font-bold text-sm hover:bg-[#13a043] cursor-pointer"
        >
          Iniciar sesión o crear cuenta
        </button>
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
    if (!activeThread || !replyText.trim()) return;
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
      return;
    }
    setReplyText('');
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
          <span>Bandeja</span>
        </div>

        <div className="relative flex-1 min-w-[180px] max-w-xl">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Buscar en correos, domicilios o avisos..."
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 rounded-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs sm:text-sm"
          />
        </div>

        <button
          type="button"
          onClick={handleManualRefresh}
          aria-label="Actualizar bandeja"
          className="min-h-[38px] px-3 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className={`w-3.5 h-3.5 text-[#16b84e] ${refreshing ? 'animate-spin' : ''}`} />
          <span className="hidden sm:inline">Actualizar</span>
        </button>
      </div>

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

          {/* External messaging channels (SMS / Bluetooth / Wi-Fi CRM) */}
          <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5">
            <p className="px-2 text-[10px] font-extrabold uppercase tracking-wider text-slate-400">
              Otros canales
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
                onClick={() => setChannelTab(channelTab === 'bluetooth' ? 'none' : 'bluetooth')}
                className={`min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                  channelTab === 'bluetooth' ? 'bg-indigo-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Bluetooth className="w-3.5 h-3.5" />
                <span>Bluetooth</span>
              </button>
              <button
                type="button"
                onClick={() => setChannelTab(channelTab === 'wifi' ? 'none' : 'wifi')}
                className={`min-h-[32px] px-2.5 py-1 rounded-xl text-[11px] font-bold flex items-center gap-1.5 cursor-pointer ${
                  channelTab === 'wifi' ? 'bg-emerald-600 text-white' : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700'
                }`}
              >
                <Wifi className="w-3.5 h-3.5" />
                <span>Wi-Fi / CRM</span>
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
                  {channelTab === 'bluetooth' && (
                    <div className="space-y-2">
                      <p className="font-bold text-indigo-700 dark:text-indigo-300 flex items-center gap-1.5">
                        <Bluetooth className="w-4 h-4" />
                        <span>Bluetooth cercano</span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        Los navegadores permiten buscar dispositivos Bluetooth compatibles cercanos, aunque el envío de mensajes offline directo requiere permisos nativos del sistema.
                      </p>
                      <button
                        type="button"
                        onClick={async () => {
                          const nav = navigator as Navigator & { bluetooth?: { requestDevice: (opts: { acceptAllDevices: boolean }) => Promise<{ name?: string }> } };
                          if (!nav.bluetooth) {
                            setChannelNote('Tu navegador/dispositivo no soporta Web Bluetooth directo.');
                            return;
                          }
                          try {
                            const device = await nav.bluetooth.requestDevice({ acceptAllDevices: true });
                            setChannelNote(`Dispositivo encontrado: ${device.name || 'Dispositivo cercano'}.`);
                          } catch {
                            setChannelNote('Búsqueda Bluetooth cancelada o sin permisos.');
                          }
                        }}
                        className="min-h-[34px] px-3 py-1 rounded-xl bg-indigo-600 text-white font-bold cursor-pointer"
                      >
                        Buscar dispositivo Bluetooth
                      </button>
                      {channelNote && <p className="text-[11px] font-semibold text-indigo-600 dark:text-indigo-300">{channelNote}</p>}
                    </div>
                  )}
                  {channelTab === 'wifi' && (
                    <div className="space-y-1.5">
                      <p className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                        <Wifi className="w-4 h-4" />
                        <span>Red Wi-Fi Local / CRM</span>
                      </p>
                      <p className="text-slate-600 dark:text-slate-300">
                        Para compartir un mensaje rápido en tu misma red Wi-Fi o con tu CRM, usa el botón de copiar o compartir del navegador. La mensajería offline punto-a-punto requiere una extensión nativa del sistema operativo.
                      </p>
                    </div>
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
