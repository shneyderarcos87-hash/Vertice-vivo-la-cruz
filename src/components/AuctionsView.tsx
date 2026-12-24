import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Calendar,
  Camera,
  CheckCircle2,
  Clock,
  Gavel,
  Play,
  Plus,
  ShieldCheck,
  Trophy,
  UserCheck,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { incrementLifetimeCounter } from '../lib/lifetimeCounters';
import {
  encodePostDescription,
  formatCOP,
  parsePostRecord,
  parsePriceNumber,
} from '../lib/postMeta';
import { supabase } from '../lib/supabase';
import { ParsedPost, PostRecord, ProfileRecord } from '../types';
import {
  EMPTY_PHOTO_SLOTS,
  packPhotoSlots,
  PhotoSlots,
  SixPhotoUploader,
} from './SixPhotoUploader';

interface AuctionsViewProps {
  posts: ParsedPost[];
  myPosts?: ParsedPost[];
  scheduleText: string;
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isAdmin?: boolean;
  isGuest: boolean;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
}

interface AuctionBidItem {
  id: string;
  postId: string;
  bidderId: string;
  bidderName: string;
  amount: number;
  status: 'reported' | 'confirmed';
  createdAt: string;
}

const BIDS_CACHE_KEY = 'vv_auction_bids_v1';

const loadCachedBids = (): Record<string, AuctionBidItem[]> => {
  try {
    const raw = localStorage.getItem(BIDS_CACHE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
};

export const AuctionsView: React.FC<AuctionsViewProps> = ({
  posts,
  myPosts = [],
  scheduleText,
  currentUserId,
  profile,
  isAdmin = false,
  isGuest,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
}) => {
  const auctionPosts = useMemo(
    () => posts.filter((p) => p.category === 'subastas'),
    [posts]
  );

  const [adminPendingLots, setAdminPendingLots] = useState<ParsedPost[]>([]);
  const pendingLotsToShow = useMemo(() => {
    const map = new Map<string, ParsedPost>();
    if (isAdmin) {
      adminPendingLots.forEach((p) => {
        if (!auctionPosts.some((ap) => ap.id === p.id)) map.set(p.id, p);
      });
    }
    myPosts.forEach((p) => {
      if (
        p.category === 'subastas' &&
        p.status !== 'published' &&
        !auctionPosts.some((ap) => ap.id === p.id)
      ) {
        map.set(p.id, p);
      }
    });
    return Array.from(map.values());
  }, [adminPendingLots, auctionPosts, isAdmin, myPosts]);

  const [lotScheduleDrafts, setLotScheduleDrafts] = useState<
    Record<string, { date: string; schedule: string }>
  >({});

  const [showCreate, setShowCreate] = useState(false);
  const [nowMs, setNowMs] = useState(Date.now());
  const [bidsByPost, setBidsByPost] = useState<Record<string, AuctionBidItem[]>>(loadCachedBids);
  const [activatedOverrides, setActivatedOverrides] = useState<
    Record<string, { auctionEnd: string; activatedAt: string }>
  >({});
  const [confirmedOverrides, setConfirmedOverrides] = useState<
    Record<string, { winnerName: string; amount: number }>
  >({});

  const [bidValues, setBidValues] = useState<Record<string, string>>({});
  const [bidFeedback, setBidFeedback] = useState<Record<string, string>>({});
  const [confirmingKey, setConfirmingKey] = useState<string | null>(null);
  const [activatingId, setActivatingId] = useState<string | null>(null);

  // Create lot state
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [basePrice, setBasePrice] = useState('');
  const [minInc, setMinInc] = useState('10000');
  const [preferredDate, setPreferredDate] = useState('');
  const [preferredSchedule, setPreferredSchedule] = useState('');
  const [objHeight, setObjHeight] = useState('');
  const [objDepth, setObjDepth] = useState('');
  const [objWidth, setObjWidth] = useState('');
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const [submitting, setSubmitting] = useState(false);
  const [createMsg, setCreateMsg] = useState<string | null>(null);

  const loadAdminPendingLots = useCallback(async () => {
    if (!isAdmin) return;
    const { data } = await supabase
      .from('posts')
      .select('*')
      .eq('category', 'subastas')
      .neq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(80);
    if (data) {
      setAdminPendingLots((data as PostRecord[]).map(parsePostRecord));
    }
  }, [isAdmin]);

  useEffect(() => {
    loadAdminPendingLots();
  }, [loadAdminPendingLots, posts]);

  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(BIDS_CACHE_KEY, JSON.stringify(bidsByPost));
    } catch {
      // ignore storage errors
    }
  }, [bidsByPost]);

  const mergeBid = useCallback((bid: AuctionBidItem) => {
    setBidsByPost((prev) => {
      const existing = prev[bid.postId] || [];
      const idx = existing.findIndex((b) => b.id === bid.id);
      let nextList: AuctionBidItem[];
      if (idx >= 0) {
        nextList = existing.map((b, i) => (i === idx ? { ...b, ...bid } : b));
      } else {
        nextList = [bid, ...existing];
      }
      nextList.sort((a, b) => b.amount - a.amount);
      return { ...prev, [bid.postId]: nextList.slice(0, 40) };
    });
  }, []);

  // Load persisted deals for seller / bidder / admin
  useEffect(() => {
    if (!currentUserId || isGuest) return;
    supabase
      .from('deals')
      .select('id, post_id, buyer_id, agreed_value, status, notes, created_at')
      .eq('category', 'subastas')
      .order('agreed_value', { ascending: false })
      .limit(120)
      .then(({ data }) => {
        if (!data) return;
        data.forEach((d: any) => {
          if (!d.post_id || !d.agreed_value) return;
          const nameMatch = typeof d.notes === 'string' ? d.notes.match(/Pujador:\s*([^|]+)/i) : null;
          mergeBid({
            id: d.id,
            postId: d.post_id,
            bidderId: d.buyer_id,
            bidderName: nameMatch?.[1]?.trim() || 'Participante',
            amount: Number(d.agreed_value),
            status: d.status === 'confirmed' || d.status === 'completed' ? 'confirmed' : 'reported',
            createdAt: d.created_at,
          });
        });
      });
  }, [currentUserId, isGuest, mergeBid]);

  // Realtime auction channel
  useEffect(() => {
    const channel = supabase.channel('vv:subastas:live', {
      config: { broadcast: { self: false } },
    });

    channel
      .on('broadcast', { event: 'subasta:bid' }, ({ payload }) => {
        const bid = payload as AuctionBidItem | undefined;
        if (bid && bid.postId && bid.amount) {
          mergeBid(bid);
        }
      })
      .on('broadcast', { event: 'subasta:activate' }, ({ payload }) => {
        const p = payload as { postId: string; auctionEnd: string; activatedAt: string } | undefined;
        if (p?.postId && p?.auctionEnd) {
          setActivatedOverrides((prev) => ({
            ...prev,
            [p.postId]: { auctionEnd: p.auctionEnd, activatedAt: p.activatedAt },
          }));
          onRefreshPosts();
        }
      })
      .on('broadcast', { event: 'subasta:confirm' }, ({ payload }) => {
        const p = payload as { postId: string; winnerName: string; amount: number; bidId?: string } | undefined;
        if (p?.postId && p?.winnerName) {
          setConfirmedOverrides((prev) => ({
            ...prev,
            [p.postId]: { winnerName: p.winnerName, amount: p.amount },
          }));
          if (p.bidId) {
            setBidsByPost((prev) => ({
              ...prev,
              [p.postId]: (prev[p.postId] || []).map((b) =>
                b.id === p.bidId ? { ...b, status: 'confirmed' } : b
              ),
            }));
          }
          onRefreshPosts();
        }
      })
      .subscribe();

    channelRef.current = channel;
    return () => {
      supabase.removeChannel(channel);
      channelRef.current = null;
    };
  }, [mergeBid, onRefreshPosts]);

  const currentDay = new Date(nowMs).getDay(); // 0 = Domingo, 6 = Sábado
  const isWeekend = currentDay === 0 || currentDay === 6;

  const getAuctionEndIso = (post: ParsedPost) =>
    activatedOverrides[post.id]?.auctionEnd || post.meta.auctionEnd;

  const formatCountdown = (post: ParsedPost) => {
    const endIso = getAuctionEndIso(post);
    if (!endIso) return 'Esperando activación (60 min)';
    const diff = new Date(endIso).getTime() - nowMs;
    if (diff <= 0) return 'Tiempo cumplido (1 hora)';
    const mins = Math.floor(diff / 60000);
    const secs = Math.floor((diff % 60000) / 1000);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} restantes`;
  };

  const isAuctionExpired = (post: ParsedPost) => {
    const endIso = getAuctionEndIso(post);
    if (!endIso) return false;
    return new Date(endIso).getTime() <= nowMs;
  };

  const handlePlaceBid = async (post: ParsedPost) => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }

    const confirmed = confirmedOverrides[post.id] || (post.meta.auctionConfirmedBySeller ? { winnerName: post.meta.auctionWinnerName || 'Ganador', amount: post.meta.auctionWinningBid || 0 } : null);
    if (confirmed) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: 'Esta subasta ya fue cerrada y confirmada por el vendedor.',
      }));
      return;
    }

    if (isAuctionExpired(post)) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: 'El tiempo máximo de 1 hora ya finalizó. El vendedor y Gestor Total evaluarán las ofertas.',
      }));
      return;
    }

    const bids = bidsByPost[post.id] || [];
    const highestFromList = bids.length > 0 ? bids[0].amount : 0;
    const currentTop = Math.max(
      highestFromList,
      post.meta.currentBid || 0,
      parsePriceNumber(post.price)
    );
    const minStep = post.meta.minIncrement || 5000;
    const raw = bidValues[post.id] || String(currentTop + minStep);
    const bidNum = Number(raw.replace(/[^0-9]/g, ''));

    if (!bidNum || bidNum < currentTop + minStep) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: `Tu oferta debe ser al menos ${formatCOP(currentTop + minStep)}.`,
      }));
      return;
    }

    const bidderName = profile?.display_name || 'Vecino de La Cruz';
    const { data: inserted, error } = await supabase
      .from('deals')
      .insert({
        post_id: post.id,
        buyer_id: currentUserId,
        seller_id: post.owner_id,
        agreed_value: bidNum,
        category: 'subastas',
        status: 'reported',
        notes: `Pujador: ${bidderName} | Oferta en subasta: ${formatCOP(bidNum)}`,
      })
      .select('id, created_at')
      .single();

    if (error) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: `Error al registrar oferta: ${error.message}`,
      }));
      return;
    }

    const newBid: AuctionBidItem = {
      id: inserted?.id || `bid-${Date.now()}`,
      postId: post.id,
      bidderId: currentUserId,
      bidderName,
      amount: bidNum,
      status: 'reported',
      createdAt: inserted?.created_at || new Date().toISOString(),
    };

    mergeBid(newBid);
    setBidValues((prev) => ({ ...prev, [post.id]: String(bidNum + minStep) }));
    channelRef.current?.send({
      type: 'broadcast',
      event: 'subasta:bid',
      payload: newBid,
    });

    setBidFeedback((prev) => ({
      ...prev,
      [post.id]: `¡Oferta de ${formatCOP(bidNum)} enviada en vivo! El vendedor y Gestor Total podrán aceptarla.`,
    }));
  };

  const getDraftForLot = (post: ParsedPost) =>
    lotScheduleDrafts[post.id] || {
      date: post.meta.auctionDate || '',
      schedule: post.meta.auctionSchedule || '',
    };

  const handleSaveLotSchedule = async (post: ParsedPost) => {
    if (!isAdmin) return;
    const draft = getDraftForLot(post);
    const updatedSpecs = { ...(post.meta.specs || {}) };
    if (draft.date.trim()) updatedSpecs['Fecha de subasta'] = draft.date.trim();
    if (draft.schedule.trim()) updatedSpecs['Horario'] = draft.schedule.trim();

    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      auctionDate: draft.date.trim() || undefined,
      auctionSchedule: draft.schedule.trim() || undefined,
      specs: updatedSpecs,
    });

    const { error } = await supabase
      .from('posts')
      .update({ description: updatedDesc, updated_at: new Date().toISOString() })
      .eq('id', post.id);

    if (error) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: `No se pudo guardar la fecha/horario: ${error.message}`,
      }));
      return;
    }

    setBidFeedback((prev) => ({
      ...prev,
      [post.id]: 'Fecha y horario asignados al artículo.',
    }));
    await loadAdminPendingLots();
    onRefreshPosts();
  };

  const handleActivateOneHour = async (post: ParsedPost) => {
    if (!isAdmin) return;
    setActivatingId(post.id);
    const nowIso = new Date().toISOString();
    const endIso = new Date(Date.now() + 60 * 60000).toISOString();
    const draft = getDraftForLot(post);
    const finalDate = draft.date.trim() || new Date().toISOString().slice(0, 10);
    const finalSchedule = draft.schedule.trim() || post.meta.auctionSchedule || '1 hora en vivo';

    const updatedSpecs = { ...(post.meta.specs || {}) };
    updatedSpecs['Fecha de subasta'] = finalDate;
    updatedSpecs['Horario'] = finalSchedule;

    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      auctionDate: finalDate,
      auctionSchedule: finalSchedule,
      auctionActivatedAt: nowIso,
      auctionEnd: endIso,
      specs: updatedSpecs,
    });

    const { error } = await supabase
      .from('posts')
      .update({
        status: 'published',
        description: updatedDesc,
        updated_at: nowIso,
      })
      .eq('id', post.id);

    setActivatingId(null);
    if (error) {
      setBidFeedback((prev) => ({
        ...prev,
        [post.id]: `Error al comenzar subasta: ${error.message}`,
      }));
      return;
    }

    setActivatedOverrides((prev) => ({
      ...prev,
      [post.id]: { auctionEnd: endIso, activatedAt: nowIso },
    }));
    channelRef.current?.send({
      type: 'broadcast',
      event: 'subasta:activate',
      payload: { postId: post.id, auctionEnd: endIso, activatedAt: nowIso },
    });
    setBidFeedback((prev) => ({
      ...prev,
      [post.id]: 'Subasta aprobada e iniciada: reloj de 1 hora (60 min) corriendo.',
    }));
    await loadAdminPendingLots();
    onRefreshPosts();
  };

  const handleConfirmWinningBid = async (post: ParsedPost, bid: AuctionBidItem) => {
    const canConfirm = isAdmin || (currentUserId && post.owner_id === currentUserId);
    if (!canConfirm) return;

    setConfirmingKey(bid.id);
    if (bid.id && !bid.id.startsWith('bid-')) {
      await supabase
        .from('deals')
        .update({
          status: 'confirmed',
          notes: `Vendido y confirmado (${bid.bidderName}) por ${formatCOP(bid.amount)}`,
        })
        .eq('id', bid.id);
    }

    const updatedDesc = encodePostDescription(post.cleanDescription, {
      ...post.meta,
      currentBid: bid.amount,
      auctionConfirmedBySeller: true,
      auctionWinnerName: bid.bidderName,
      auctionWinningBid: bid.amount,
    });

    await supabase
      .from('posts')
      .update({
        description: updatedDesc,
        updated_at: new Date().toISOString(),
      })
      .eq('id', post.id);

    setConfirmingKey(null);
    setConfirmedOverrides((prev) => ({
      ...prev,
      [post.id]: { winnerName: bid.bidderName, amount: bid.amount },
    }));
    setBidsByPost((prev) => ({
      ...prev,
      [post.id]: (prev[post.id] || []).map((b) =>
        b.id === bid.id ? { ...b, status: 'confirmed' } : b
      ),
    }));
    channelRef.current?.send({
      type: 'broadcast',
      event: 'subasta:confirm',
      payload: {
        postId: post.id,
        winnerName: bid.bidderName,
        amount: bid.amount,
        bidId: bid.id,
      },
    });
    setBidFeedback((prev) => ({
      ...prev,
      [post.id]: `Venta confirmada a ${bid.bidderName} por ${formatCOP(bid.amount)}.`,
    }));
    onRefreshPosts();
  };

  const handleCreateLot = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setSubmitting(true);
    setCreateMsg(null);

    const { images, imageLabels } = packPhotoSlots(photoSlots);

    const specs: Record<string, string> = {
      'Jornada oficial': 'Sábados y Domingos',
      'Duración máxima': '1 hora (60 min al comenzar)',
      'Incremento mínimo': formatCOP(minInc),
    };
    if (preferredDate.trim()) specs['Fecha de subasta'] = preferredDate.trim();
    if (preferredSchedule.trim()) specs['Horario'] = preferredSchedule.trim();
    if (objHeight.trim()) specs['Altura'] = objHeight.trim();
    if (objDepth.trim()) specs['Profundidad'] = objDepth.trim();
    if (objWidth.trim()) specs['Ancho'] = objWidth.trim();

    const encoded = encodePostDescription(desc, {
      images,
      imageLabels,
      intent: 'subasta',
      authorName: profile?.display_name || 'Propietario',
      authorAvatar: profile?.avatar_url || undefined,
      auctionDate: preferredDate.trim() || undefined,
      auctionSchedule: preferredSchedule.trim() || undefined,
      minIncrement: Number(minInc) || 10000,
      specs,
    });

    const { error } = await supabase.from('posts').insert({
      owner_id: currentUserId,
      category: 'subastas',
      title: title.trim(),
      description: encoded,
      price: basePrice.trim() || '50000',
      contact: profile?.phone || null,
      zone: profile?.zone || LA_CRUZ_ZONES[0],
      status: 'pending',
    });

    setSubmitting(false);
    if (error) {
      setCreateMsg(`No se pudo enviar el lote: ${error.message}`);
      return;
    }

    incrementLifetimeCounter('subastas', currentUserId);
    setTitle('');
    setDesc('');
    setBasePrice('');
    setPreferredDate('');
    setPreferredSchedule('');
    setObjHeight('');
    setObjDepth('');
    setObjWidth('');
    setPhotoSlots(EMPTY_PHOTO_SLOTS);
    setShowCreate(false);
    setCreateMsg(
      'Objeto enviado. El Gestor Total revisará el artículo, definirá su fecha/horario (sábado o domingo) y presionará "comenzar" para iniciar la hora.'
    );
    await loadAdminPendingLots();
    onRefreshPosts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
            <Gavel className="w-6 h-6 text-amber-500" />
            <span>Subastas Comunitarias · Sábados y Domingos</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {scheduleText} · Cada remate dura 1 hora máxima tras activación del Gestor Total. El vendedor decide si acepta la oferta ganadora.
          </p>
        </div>
        {!isGuest && (
          <button
            type="button"
            onClick={() => setShowCreate(!showCreate)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>postular objeto</span>
          </button>
        )}
      </div>

      {/* Weekend Rule Banner */}
      <div className="rounded-2xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200 dark:border-amber-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <Calendar className="w-5 h-5 text-amber-600 dark:text-[#ffd62e] shrink-0 mt-0.5" />
          <div className="text-xs sm:text-sm text-amber-950 dark:text-amber-100">
            <p className="font-bold">
              Jornadas: Sábados y Domingos (máximo 1 hora activa por objeto)
            </p>
            <p className="text-amber-800 dark:text-amber-200/80 mt-0.5">
              1) Cualquier usuario registrado sube su objeto al valor que desee · 2) El Gestor Total valida y activa el reloj de 1 hora · 3) Compradores pujan en vivo y el vendedor confirma si vende al mejor precio.
            </p>
          </div>
        </div>
        <span
          className={`px-3 py-1 rounded-xl text-xs font-bold shrink-0 ${
            isWeekend
              ? 'bg-[#16b84e] text-white'
              : 'bg-white dark:bg-slate-900 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-700'
          }`}
        >
          {isWeekend ? 'Jornada fin de semana activa' : 'Próxima jornada: sábado / domingo'}
        </span>
      </div>

      {createMsg && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{createMsg}</span>
        </div>
      )}

      {showCreate && (
        <form
          onSubmit={handleCreateLot}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-display font-bold text-base">
              Subastar objeto (tú defines el valor base)
            </h2>
            <span className="text-xs font-semibold text-amber-600 dark:text-[#ffd62e]">
              Tiempo asignado al activar: 1 hora máx.
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Artículo (ej. Bicicleta GW Rin 29)"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="number"
              required
              value={basePrice}
              onChange={(e) => setBasePrice(e.target.value)}
              placeholder="Valor inicial que deseas en COP"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <input
              type="number"
              value={minInc}
              onChange={(e) => setMinInc(e.target.value)}
              placeholder="Incremento mínimo (ej. 10000)"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Fecha sugerida (sábado o domingo)
              </label>
              <input
                type="date"
                value={preferredDate}
                onChange={(e) => setPreferredDate(e.target.value)}
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Horario sugerido (ej. Sábado 2:00 PM - 3:00 PM)
              </label>
              <input
                type="text"
                value={preferredSchedule}
                onChange={(e) => setPreferredSchedule(e.target.value)}
                placeholder="Ej: Sábado 2:00 PM - 3:00 PM"
                className="w-full min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={objHeight}
              onChange={(e) => setObjHeight(e.target.value)}
              placeholder="Altura (opcional)"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={objDepth}
              onChange={(e) => setObjDepth(e.target.value)}
              placeholder="Profundidad (opcional)"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={objWidth}
              onChange={(e) => setObjWidth(e.target.value)}
              placeholder="Ancho (opcional)"
              className="min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <textarea
            required
            rows={3}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Estado, detalles y condiciones de entrega en La Cruz..."
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />

          <SixPhotoUploader
            userId={currentUserId}
            slots={photoSlots}
            onChange={setPhotoSlots}
            title="Fotos del objeto (Frontal, Atrás, Arriba, Abajo, Izquierda y Derecha)"
            compact
          />

          <button
            type="submit"
            disabled={submitting}
            className="w-full sm:w-auto min-h-[44px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
          >
            {submitting ? 'enviando...' : 'enviar objeto para aprobación'}
          </button>
        </form>
      )}

      {/* Pending lots awaiting Gestor Total approval & schedule + comenzar */}
      {pendingLotsToShow.length > 0 && (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
          <p className="text-xs font-bold uppercase tracking-wide text-slate-500">
            {isAdmin
              ? `Objetos por aprobar y programar fecha/horario (${pendingLotsToShow.length})`
              : 'Mis objetos pendientes de aprobación y horario (1 hora)'}
          </p>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingLotsToShow.map((lot) => {
              const draft = getDraftForLot(lot);
              return (
                <div
                  key={lot.id}
                  className="p-3.5 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => onSelectPost(lot)}
                      className="min-w-0 text-left cursor-pointer"
                    >
                      <p className="font-bold text-sm truncate hover:text-[#16b84e]">
                        {lot.title}
                      </p>
                      <p className="text-xs text-slate-500">
                        Base: <b className="text-[#16b84e]">{formatCOP(lot.price)}</b> ·{' '}
                        {lot.meta.authorName || 'Propietario'}
                        {lot.meta.auctionDate ? ` · ${lot.meta.auctionDate}` : ''}
                        {lot.meta.auctionSchedule ? ` · ${lot.meta.auctionSchedule}` : ''}
                      </p>
                    </button>
                    {lot.meta.images?.[0] && (
                      <img
                        src={lot.meta.images[0]}
                        alt={lot.title}
                        referrerPolicy="no-referrer"
                        className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                      />
                    )}
                  </div>

                  {isAdmin && (
                    <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <input
                          type="date"
                          value={draft.date}
                          onChange={(e) =>
                            setLotScheduleDrafts((prev) => ({
                              ...prev,
                              [lot.id]: { ...draft, date: e.target.value },
                            }))
                          }
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                        <input
                          type="text"
                          value={draft.schedule}
                          onChange={(e) =>
                            setLotScheduleDrafts((prev) => ({
                              ...prev,
                              [lot.id]: { ...draft, schedule: e.target.value },
                            }))
                          }
                          placeholder="Horario (ej: Sáb 3:00 PM)"
                          className="min-h-[36px] px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                        />
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveLotSchedule(lot)}
                          className="min-h-[36px] px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                        >
                          guardar fecha/horario
                        </button>
                        <button
                          type="button"
                          disabled={activatingId === lot.id}
                          onClick={() => handleActivateOneHour(lot)}
                          className="flex-1 min-h-[36px] px-3 py-1.5 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>
                            {activatingId === lot.id ? 'iniciando...' : 'comenzar (1 hora)'}
                          </span>
                        </button>
                      </div>
                    </div>
                  )}

                  {bidFeedback[lot.id] && (
                    <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                      {bidFeedback[lot.id]}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {auctionPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center">
          <Gavel className="w-8 h-8 text-amber-500 mx-auto mb-2" />
          <p className="font-display font-bold text-base">No hay lotes en subasta activos ahora</p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Postula tu objeto al valor que quieras; el Gestor Total lo activará por 1 hora el sábado o domingo.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {auctionPosts.map((post) => {
            const bids = bidsByPost[post.id] || [];
            const highestBid = bids.length > 0 ? bids[0] : null;
            const currentTop = Math.max(
              highestBid?.amount || 0,
              post.meta.currentBid || 0,
              parsePriceNumber(post.price)
            );
            const minIncNum = post.meta.minIncrement || 5000;
            const thumb = post.meta.images?.[0];
            const imgCount = post.meta.images?.length || 0;
            const isSeller = Boolean(currentUserId && post.owner_id === currentUserId);
            const confirmed =
              confirmedOverrides[post.id] ||
              (post.meta.auctionConfirmedBySeller
                ? {
                    winnerName: post.meta.auctionWinnerName || highestBid?.bidderName || 'Comprador',
                    amount: post.meta.auctionWinningBid || currentTop,
                  }
                : null);

            return (
              <div
                key={post.id}
                className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectPost(post)}
                  className="relative h-44 w-full bg-gradient-to-br from-amber-50 to-slate-100 dark:from-amber-950/30 dark:to-slate-900 flex items-center justify-center overflow-hidden cursor-pointer"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={post.title}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <Gavel className="w-8 h-8 text-amber-500" />
                  )}
                  {imgCount > 0 && (
                    <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums">
                      <Camera className="w-3 h-3" />
                      {imgCount}
                    </span>
                  )}
                </button>

                <div className="p-4 space-y-3 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectPost(post)}
                        className="text-left cursor-pointer"
                      >
                        <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white hover:text-[#16b84e]">
                          {post.title}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {post.meta.authorName || 'Propietario'} · {post.zone}
                          {!isGuest ? ` · Puja mín. ${formatCOP(minIncNum)}` : ''}
                        </p>
                      </button>
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-amber-700 dark:text-[#ffd62e] tabular-nums shrink-0">
                        <Clock className="w-3.5 h-3.5" />
                        {confirmed ? 'Venta confirmada' : formatCountdown(post)}
                      </span>
                    </div>

                    <div className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2">
                      {post.cleanDescription}
                    </div>
                    {(post.meta.auctionDate || post.meta.auctionSchedule) && (
                      <p className="text-xs font-semibold text-amber-700 dark:text-[#ffd62e]">
                        Programación: {[post.meta.auctionDate, post.meta.auctionSchedule].filter(Boolean).join(' · ')}
                      </p>
                    )}
                  </div>

                  <div className="space-y-3">
                    <div className="flex items-baseline justify-between pt-2 border-t border-slate-100 dark:border-slate-800">
                      <span className="text-xs text-slate-500">
                        {highestBid ? 'Mayor oferta actual' : 'Valor inicial del vendedor'}
                      </span>
                      {isGuest ? (
                        <span className="text-xs font-bold text-amber-700 dark:text-[#ffd62e]">
                          Inicia sesión para ver valor
                        </span>
                      ) : (
                        <span className="font-display text-xl font-extrabold text-[#16b84e] tabular-nums">
                          {formatCOP(currentTop)}
                        </span>
                      )}
                    </div>

                    {confirmed ? (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-900 dark:text-emerald-200 flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-[#ffd62e] shrink-0" />
                        <span>
                          Vendido a <b>{confirmed.winnerName}</b>
                          {!isGuest ? (
                            <>
                              {' '}por <b className="tabular-nums">{formatCOP(confirmed.amount)}</b>
                            </>
                          ) : null}{' '}
                          (confirmado por vendedor y Gestor Total).
                        </span>
                      </div>
                    ) : isGuest ? (
                      <button
                        type="button"
                        onClick={onRequireAuth}
                        className="w-full min-h-[42px] px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 text-amber-800 dark:text-[#ffd62e] font-bold text-xs cursor-pointer"
                      >
                        Inicia sesión para ver precios y pujar
                      </button>
                    ) : (
                      <div className="flex gap-2">
                        <input
                          type="number"
                          value={bidValues[post.id] ?? String(currentTop + minIncNum)}
                          onChange={(e) =>
                            setBidValues((prev) => ({ ...prev, [post.id]: e.target.value }))
                          }
                          className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                        />
                        <button
                          type="button"
                          onClick={() => handlePlaceBid(post)}
                          className="min-h-[44px] px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 font-bold text-sm cursor-pointer whitespace-nowrap"
                        >
                          pujar ahora
                        </button>
                      </div>
                    )}

                    {/* Gestor Total 1-hour timer activator */}
                    {isAdmin && !confirmed && (
                      <button
                        type="button"
                        disabled={activatingId === post.id}
                        onClick={() => handleActivateOneHour(post)}
                        className="w-full min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4 text-[#16b84e]" />
                        <span>
                          {activatingId === post.id
                            ? 'iniciando reloj...'
                            : 'comenzar / reiniciar hora de subasta (60 min)'}
                        </span>
                      </button>
                    )}

                    {/* Live Offers List + Seller & Gestor Total Confirmation */}
                    {!isGuest && bids.length > 0 && (
                      <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wide text-slate-500">
                          Ofertas recibidas ({bids.length})
                        </p>
                        <div className="space-y-1.5 max-h-40 overflow-y-auto">
                          {bids.slice(0, 6).map((b, i) => (
                            <div
                              key={b.id}
                              className="flex items-center justify-between gap-2 text-xs"
                            >
                              <div className="min-w-0 truncate">
                                <span className="font-bold text-slate-900 dark:text-white">
                                  #{i + 1} {b.bidderName}
                                </span>{' '}
                                <span className="text-[#16b84e] font-extrabold tabular-nums">
                                  {formatCOP(b.amount)}
                                </span>
                              </div>
                              {(isSeller || isAdmin) && !confirmed && (
                                <button
                                  type="button"
                                  disabled={confirmingKey === b.id}
                                  onClick={() => handleConfirmWinningBid(post, b)}
                                  className="px-2.5 py-1 rounded-lg bg-[#16b84e] hover:bg-[#13a043] text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
                                >
                                  <UserCheck className="w-3 h-3" />
                                  <span>
                                    {confirmingKey === b.id ? 'confirmando...' : 'aceptar y vender'}
                                  </span>
                                </button>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}

                    {bidFeedback[post.id] && (
                      <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                        {bidFeedback[post.id]}
                      </p>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
