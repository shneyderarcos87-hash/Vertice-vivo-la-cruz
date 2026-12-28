import { supabase } from './supabase';
import { emitGlobalDataSync } from './realtimeSync';
import { ParsedPost, PostMeta, PostRecord } from '../types';

const META_OPEN = '[VV_DATA]';
const META_CLOSE = '[/VV_DATA]';

export function encodePostDescription(cleanText: string, meta?: PostMeta): string {
  const trimmed = cleanText.trim();
  if (!meta) return trimmed.slice(0, 3000);

  const compact: PostMeta = {};
  if (meta.images && meta.images.length > 0) compact.images = meta.images.slice(0, 8);
  if (meta.imageLabels && meta.imageLabels.length > 0) compact.imageLabels = meta.imageLabels.slice(0, 8);
  if (meta.bannerImage) compact.bannerImage = meta.bannerImage;
  if (meta.intent) compact.intent = meta.intent;
  if (meta.authorName) compact.authorName = meta.authorName;
  if (meta.authorAvatar) compact.authorAvatar = meta.authorAvatar;
  if (meta.auctionDate) compact.auctionDate = meta.auctionDate;
  if (meta.auctionSchedule) compact.auctionSchedule = meta.auctionSchedule;
  if (meta.auctionEnd) compact.auctionEnd = meta.auctionEnd;
  if (meta.auctionActivatedAt) compact.auctionActivatedAt = meta.auctionActivatedAt;
  if (meta.auctionConfirmedBySeller) compact.auctionConfirmedBySeller = meta.auctionConfirmedBySeller;
  if (meta.auctionWinnerName) compact.auctionWinnerName = meta.auctionWinnerName;
  if (meta.auctionWinningBid) compact.auctionWinningBid = meta.auctionWinningBid;
  if (meta.minIncrement) compact.minIncrement = meta.minIncrement;
  if (meta.currentBid) compact.currentBid = meta.currentBid;
  if (meta.pawnTermDays) compact.pawnTermDays = meta.pawnTermDays;
  if (meta.pawnInterestPct) compact.pawnInterestPct = meta.pawnInterestPct;
  if (meta.businessActivity) compact.businessActivity = meta.businessActivity;
  if (meta.businessEmail) compact.businessEmail = meta.businessEmail;
  if (typeof meta.completedRides === 'number' && meta.completedRides > 0) {
    compact.completedRides = meta.completedRides;
  }
  if (typeof meta.salesCount === 'number' && meta.salesCount > 0) {
    compact.salesCount = meta.salesCount;
  }
  if (typeof meta.salesTotal === 'number' && meta.salesTotal > 0) {
    compact.salesTotal = meta.salesTotal;
  }
  if (typeof meta.favoriteVotes === 'number' && meta.favoriteVotes > 0) {
    compact.favoriteVotes = meta.favoriteVotes;
  }
  if (meta.jobInfo) compact.jobInfo = meta.jobInfo;
  if (meta.driverProfile) compact.driverProfile = meta.driverProfile;
  if (meta.driverStatus) compact.driverStatus = meta.driverStatus;
  if (typeof meta.driverLat === 'number') compact.driverLat = meta.driverLat;
  if (typeof meta.driverLng === 'number') compact.driverLng = meta.driverLng;
  if (meta.storeType) compact.storeType = meta.storeType;
  if (meta.storeCategory) compact.storeCategory = meta.storeCategory;
  if (meta.storeHours) compact.storeHours = meta.storeHours;
  if (typeof meta.storeLat === 'number') compact.storeLat = meta.storeLat;
  if (typeof meta.storeLng === 'number') compact.storeLng = meta.storeLng;
  if (meta.storeAddress) compact.storeAddress = meta.storeAddress;
  if (meta.propertyMode) compact.propertyMode = meta.propertyMode;
  if (meta.petInfo) compact.petInfo = meta.petInfo;
  if (meta.lostItemInfo) compact.lostItemInfo = meta.lostItemInfo;
  if (meta.pharmacyInfo) compact.pharmacyInfo = meta.pharmacyInfo;
  if (meta.paymentMethods) {
    const pm = meta.paymentMethods;
    const cleanPm: NonNullable<PostMeta['paymentMethods']> = {};
    if (pm.nequiNumber?.trim()) cleanPm.nequiNumber = pm.nequiNumber.trim();
    if (pm.nequiHolder?.trim()) cleanPm.nequiHolder = pm.nequiHolder.trim();
    if (pm.bankName?.trim()) cleanPm.bankName = pm.bankName.trim();
    if (pm.bankAccountType) cleanPm.bankAccountType = pm.bankAccountType;
    if (pm.bankAccountNumber?.trim()) cleanPm.bankAccountNumber = pm.bankAccountNumber.trim();
    if (pm.bankHolder?.trim()) cleanPm.bankHolder = pm.bankHolder.trim();
    if (pm.breBKey?.trim()) cleanPm.breBKey = pm.breBKey.trim();
    if (Object.keys(cleanPm).length > 0) compact.paymentMethods = cleanPm;
  }
  if (meta.specs && Object.keys(meta.specs).length > 0) {
    const cleanSpecs: Record<string, string> = {};
    for (const [k, v] of Object.entries(meta.specs)) {
      if (v && v.trim()) cleanSpecs[k] = v.trim();
    }
    if (Object.keys(cleanSpecs).length > 0) compact.specs = cleanSpecs;
  }

  if (Object.keys(compact).length === 0) return trimmed.slice(0, 3000);

  const payload = `${META_OPEN}${JSON.stringify(compact)}${META_CLOSE}`;
  const maxDescLength = Math.max(120, 2980 - payload.length);
  return `${trimmed.slice(0, maxDescLength)}\n\n${payload}`;
}

export function encodeStarComment(stars: number | null, text: string): string {
  const clean = text.trim();
  if (!stars || stars < 1 || stars > 5) return clean;
  const clamped = Math.round(stars);
  return `[VV_STAR:${clamped}] ${clean || `Valoración de ${clamped} estrellas`}`;
}

export function parseStarComment(body: string): { stars: number | null; text: string } {
  const match = (body || '').match(/^\[VV_STAR:([1-5])\]\s*(.*)$/s);
  if (!match) return { stars: null, text: body || '' };
  return {
    stars: Number(match[1]),
    text: match[2].trim(),
  };
}

export function parsePostRecord(post: PostRecord): ParsedPost {
  const raw = post.description || '';
  const startIdx = raw.indexOf(META_OPEN);
  const endIdx = raw.indexOf(META_CLOSE);

  if (startIdx !== -1 && endIdx > startIdx) {
    const cleanDescription = raw.slice(0, startIdx).trim();
    const jsonStr = raw.slice(startIdx + META_OPEN.length, endIdx);
    try {
      const parsed = JSON.parse(jsonStr) as PostMeta;
      return {
        ...post,
        cleanDescription,
        meta: parsed || {},
      };
    } catch {
      return { ...post, cleanDescription: raw, meta: {} };
    }
  }

  return { ...post, cleanDescription: raw, meta: {} };
}

export function formatCOP(raw: string | number | null | undefined): string {
  if (raw === null || raw === undefined || raw === '') return 'A convenir';
  const str = String(raw).trim();
  const digits = str.replace(/[^0-9]/g, '');
  if (!digits) return str;
  const num = Number(digits);
  if (Number.isNaN(num) || num === 0) return str;
  return new Intl.NumberFormat('es-CO', {
    style: 'currency',
    currency: 'COP',
    maximumFractionDigits: 0,
  }).format(num);
}

export function parsePriceNumber(raw: string | null | undefined): number {
  if (!raw) return 0;
  const digits = String(raw).replace(/[^0-9]/g, '');
  return digits ? Number(digits) : 0;
}

export async function publishPostDirectly(payload: {
  owner_id: string;
  category: string;
  title: string;
  description: string;
  price?: string | null;
  contact?: string | null;
  zone: string;
}): Promise<{ id: string | null; error: { message: string } | null }> {
  const direct = await supabase
    .from('posts')
    .insert({
      ...payload,
      status: 'published',
    })
    .select('id')
    .single();

  if (!direct.error && direct.data?.id) {
    emitGlobalDataSync('posts', 'publishPostDirectly');
    return { id: direct.data.id, error: null };
  }

  // Fallback for RLS policies that only allow insert with status='pending' then owner update to 'published'
  const pendingRes = await supabase
    .from('posts')
    .insert({
      ...payload,
      status: 'pending',
    })
    .select('id')
    .single();

  if (pendingRes.error) {
    return { id: null, error: pendingRes.error };
  }

  if (pendingRes.data?.id) {
    await supabase
      .from('posts')
      .update({ status: 'published' })
      .eq('id', pendingRes.data.id);
    emitGlobalDataSync('posts', 'publishPostDirectly');
    return { id: pendingRes.data.id, error: null };
  }

  return { id: null, error: direct.error };
}

export async function publishCommentDirectly(payload: {
  post_id: string;
  owner_id: string;
  body: string;
}): Promise<{ data: unknown; error: { message: string } | null }> {
  const direct = await supabase
    .from('comments')
    .insert({
      ...payload,
      status: 'published',
    })
    .select()
    .single();

  if (!direct.error && direct.data) {
    emitGlobalDataSync('posts', 'publishCommentDirectly');
    return { data: direct.data, error: null };
  }

  const pendingRes = await supabase
    .from('comments')
    .insert({
      ...payload,
      status: 'pending',
    })
    .select()
    .single();

  if (pendingRes.error) {
    return { data: null, error: pendingRes.error };
  }

  if (pendingRes.data?.id) {
    const upd = await supabase
      .from('comments')
      .update({ status: 'published' })
      .eq('id', pendingRes.data.id)
      .select()
      .single();
    emitGlobalDataSync('posts', 'publishCommentDirectly');
    return { data: upd.data || pendingRes.data, error: null };
  }

  return { data: null, error: direct.error };
}
