import { DealRecord } from '../types';

const MSG_PREFIX = '[VV_MSG]';

export interface ParsedDirectMessage {
  id: string;
  postId: string | null;
  senderId: string;
  recipientId: string;
  senderName: string;
  senderAvatar?: string;
  recipientName: string;
  postTitle?: string;
  text: string;
  isUnreadFor: (uid: string) => boolean;
  createdAt: string;
  rawDeal: DealRecord;
}

export function encodeDirectMessageNotes(payload: {
  senderId: string;
  senderName: string;
  senderAvatar?: string | null;
  recipientName: string;
  postTitle?: string;
  text: string;
}): string {
  const cleanText = payload.text.trim().slice(0, 560);
  const compact = {
    s: payload.senderId,
    sn: payload.senderName.trim().slice(0, 60) || 'Vecino',
    ...(payload.senderAvatar ? { sa: payload.senderAvatar.slice(0, 220) } : {}),
    rn: payload.recipientName.trim().slice(0, 60) || 'Vecino',
    ...(payload.postTitle ? { pt: payload.postTitle.trim().slice(0, 90) } : {}),
    m: cleanText,
  };
  return `${MSG_PREFIX}${JSON.stringify(compact)}`.slice(0, 995);
}

export function parseDirectMessage(deal: DealRecord): ParsedDirectMessage {
  const notes = deal.notes || '';
  if (notes.startsWith(MSG_PREFIX)) {
    try {
      const parsed = JSON.parse(notes.slice(MSG_PREFIX.length)) as {
        s?: string;
        sn?: string;
        sa?: string;
        rn?: string;
        pt?: string;
        m?: string;
      };
      const senderId = parsed.s || deal.buyer_id || '';
      const recipientId =
        senderId === deal.buyer_id ? deal.seller_id || '' : deal.buyer_id || '';

      return {
        id: deal.id,
        postId: deal.post_id,
        senderId,
        recipientId,
        senderName: parsed.sn || 'Vecino de La Cruz',
        senderAvatar: parsed.sa,
        recipientName: parsed.rn || 'Anunciante',
        postTitle: parsed.pt,
        text: parsed.m || '',
        isUnreadFor: (uid: string) =>
          deal.status === 'reported' && recipientId === uid,
        createdAt: deal.created_at,
        rawDeal: deal,
      };
    } catch {
      // fallback below
    }
  }

  return {
    id: deal.id,
    postId: deal.post_id,
    senderId: deal.buyer_id || '',
    recipientId: deal.seller_id || '',
    senderName: 'Usuario',
    recipientName: 'Usuario',
    text: notes || 'Mensaje comercial',
    isUnreadFor: (uid: string) =>
      deal.status === 'reported' && deal.seller_id === uid,
    createdAt: deal.created_at,
    rawDeal: deal,
  };
}
