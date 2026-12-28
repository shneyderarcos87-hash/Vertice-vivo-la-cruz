import React, { useState } from 'react';
import { Bell, MessageSquare, Send, User, X } from 'lucide-react';
import { encodeDirectMessageNotes, ParsedDirectMessage } from '../lib/messages';
import { supabase } from '../lib/supabase';
import { ProfileRecord } from '../types';

interface FloatingChatBubbleProps {
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  directMessages: ParsedDirectMessage[];
  unreadCount: number;
  forumTodayCount: number;
  hasBottomMiniBar?: boolean;
  notificationPermission: 'default' | 'granted' | 'denied' | 'unsupported';
  onRequestNotifications: () => Promise<void>;
  onRefreshMessages: () => Promise<void> | void;
  onOpenForum: () => void;
  onOpenInbox: () => void;
  onRequireAuth: () => void;
}

export const FloatingChatBubble: React.FC<FloatingChatBubbleProps> = ({
  currentUserId,
  profile,
  isGuest,
  directMessages,
  unreadCount,
  forumTodayCount,
  hasBottomMiniBar = false,
  notificationPermission,
  onRequestNotifications,
  onRefreshMessages,
  onOpenForum,
  onOpenInbox,
  onRequireAuth,
}) => {
  const [open, setOpen] = useState(false);
  const [replyText, setReplyText] = useState('');
  const [sending, setSending] = useState(false);
  const [sentNotice, setSentNotice] = useState<string | null>(null);
  const [dismissedAtCount, setDismissedAtCount] = useState<number>(0);

  // Pick the most recent incoming unread direct message
  const incomingMessages = directMessages
    .filter((m) => currentUserId && m.senderId !== currentUserId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

  const latestUnread = currentUserId
    ? incomingMessages.find((m) => m.isUnreadFor(currentUserId))
    : undefined;
  const latestMsg = latestUnread || incomingMessages[0] || null;
  const totalBubbleCount = unreadCount;

  // Reset dismissal whenever a newer unread message arrives
  React.useEffect(() => {
    if (unreadCount === 0) {
      setDismissedAtCount(0);
    } else if (unreadCount > dismissedAtCount) {
      // keep visible for newly arrived message
    }
  }, [unreadCount, dismissedAtCount]);

  // Only show the bubble when an unread message has arrived (or user currently has it open)
  if (!open && (unreadCount <= 0 || unreadCount <= dismissedAtCount)) {
    return null;
  }

  const handleQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!latestMsg || !replyText.trim()) return;
    setSending(true);
    setSentNotice(null);
    const { error } = await supabase.from('deals').insert({
      post_id: latestMsg.postId || null,
      buyer_id: currentUserId,
      seller_id: latestMsg.senderId,
      category: 'mensaje',
      status: 'reported',
      notes: encodeDirectMessageNotes({
        senderId: currentUserId,
        senderName: profile?.display_name || 'Vecino de La Cruz',
        senderAvatar: profile?.avatar_url,
        recipientName: latestMsg.senderName,
        postTitle: latestMsg.postTitle || 'Respuesta rápida (Chat)',
        text: replyText.trim(),
      }),
    });
    setSending(false);
    if (!error) {
      setReplyText('');
      setSentNotice('¡Mensaje enviado por interno!');
      await onRefreshMessages();
    } else {
      setSentNotice(`No se pudo enviar: ${error.message}`);
    }
  };

  const bubbleBottomClass = hasBottomMiniBar
    ? 'bottom-[196px] md:bottom-[134px]'
    : 'bottom-[128px] md:bottom-[72px]';

  const panelBottomClass = hasBottomMiniBar
    ? 'bottom-[248px] md:bottom-[186px]'
    : 'bottom-[180px] md:bottom-[124px]';

  return (
    <>
      {/* Floating Chathead Bubble (visible only when a message arrives) */}
      <button
        type="button"
        onClick={() => {
          setSentNotice(null);
          setOpen((v) => !v);
        }}
        aria-label="Burbuja de mensajes privados nuevos"
        title={
          latestMsg
            ? `Nuevo mensaje de ${latestMsg.senderName} · Toca para responder`
            : 'Nuevo mensaje privado'
        }
        className={`vv-keep-size fixed right-3 sm:right-5 z-40 w-11 h-11 rounded-full bg-white dark:bg-[#161f27] border-2 border-red-500 ring-2 ring-red-400/40 shadow-xl flex items-center justify-center cursor-pointer transition-transform active:scale-95 hover:scale-105 vv-pop-in ${bubbleBottomClass}`}
      >
        {latestMsg?.senderAvatar ? (
          <img
            src={latestMsg.senderAvatar}
            alt={latestMsg.senderName}
            referrerPolicy="no-referrer"
            className="w-full h-full rounded-full object-cover"
          />
        ) : latestMsg ? (
          <User className="w-5 h-5 text-[#16b84e]" />
        ) : (
          <MessageSquare className="w-5 h-5 text-red-500" />
        )}
        {totalBubbleCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[19px] h-[19px] px-1 rounded-full bg-red-600 text-white text-[10px] font-black leading-none tabular-nums flex items-center justify-center shadow ring-2 ring-white dark:ring-[#161f27] animate-pulse">
            {totalBubbleCount > 99 ? '99+' : totalBubbleCount}
          </span>
        )}
      </button>

      {/* Expandable quick-message & forum popover */}
      {open && (
        <div
          role="dialog"
          aria-label="Mensajes internos rápidos"
          className={`fixed right-3 sm:right-5 z-50 w-[calc(100vw-24px)] max-w-xs rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e]/60 shadow-2xl overflow-hidden vv-pop-in ${panelBottomClass}`}
        >
          <div className="px-3.5 py-2.5 bg-gradient-to-r from-[#0d5c29] to-[#16b84e] text-white flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              {latestMsg?.senderAvatar ? (
                <img
                  src={latestMsg.senderAvatar}
                  alt={latestMsg.senderName}
                  className="w-8 h-8 rounded-full object-cover border border-white/80 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center shrink-0">
                  <MessageSquare className="w-4 h-4" />
                </div>
              )}
              <div className="min-w-0">
                <p className="font-display font-extrabold text-xs truncate">
                  {latestMsg ? latestMsg.senderName : 'Chat Foro y Privados'}
                </p>
                <p className="text-[10px] text-emerald-100 truncate">
                  {unreadCount > 0
                    ? `${unreadCount} sin leer`
                    : `${forumTodayCount} mensajes hoy en foro`}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Cerrar burbuja"
              className="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="p-3 space-y-2.5">
            {notificationPermission === 'default' && (
              <button
                type="button"
                onClick={onRequestNotifications}
                className="w-full px-3 py-2 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-300 dark:border-amber-700 text-amber-900 dark:text-[#ffd62e] text-[11px] font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Bell className="w-3.5 h-3.5" />
                <span>Activar avisos en el celular</span>
              </button>
            )}

            {latestMsg ? (
              <>
                <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-2.5 text-xs">
                  {latestMsg.postTitle && (
                    <p className="text-[10px] font-bold text-[#16b84e] truncate mb-0.5">
                      {latestMsg.postTitle}
                    </p>
                  )}
                  <p className="text-slate-800 dark:text-slate-100 line-clamp-3 leading-snug">
                    {latestMsg.text}
                  </p>
                </div>

                <form onSubmit={handleQuickReply} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Responder a ${latestMsg.senderName}...`}
                    className="flex-1 min-h-[36px] px-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                  <button
                    type="submit"
                    disabled={sending || !replyText.trim()}
                    aria-label="Enviar respuesta"
                    className="w-9 h-9 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
                {sentNotice && (
                  <p className="text-[11px] font-bold text-[#16b84e] text-center">{sentNotice}</p>
                )}
              </>
            ) : (
              <p className="text-xs text-slate-600 dark:text-slate-300 text-center py-2">
                No tienes mensajes privados recientes. Entra al Foro & Chat para conversar con la comunidad.
              </p>
            )}

            <div className="grid grid-cols-2 gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenForum();
                }}
                className="min-h-[36px] px-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-extrabold cursor-pointer"
              >
                Ir a Chat Foro
              </button>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenInbox();
                }}
                className="min-h-[36px] px-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-[#16b84e]/50 text-[#16b84e] text-[11px] font-extrabold cursor-pointer"
              >
                Abrir Bandeja
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
