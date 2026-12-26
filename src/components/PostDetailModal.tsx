import React, { useEffect, useState } from 'react';
import {
  Bike,
  Check,
  CheckCircle2,
  Copy,
  DollarSign,
  Eye,
  Heart,
  MapPin,
  MessageCircle,
  Phone,
  Send,
  ShoppingBag,
  Star,
  TrendingUp,
  X,
} from 'lucide-react';
import { CATEGORY_LABELS } from '../constants/assets';
import { encodeDirectMessageNotes } from '../lib/messages';
import {
  encodePostDescription,
  encodeStarComment,
  formatCOP,
  parsePriceNumber,
  parseStarComment,
  publishCommentDirectly,
} from '../lib/postMeta';
import { incrementLifetimeCounter } from '../lib/lifetimeCounters';
import { supabase } from '../lib/supabase';
import { buildUserWhatsAppLink } from '../lib/whatsappLink';
import { CommentRecord, FavoriteSellerItem, ParsedPost, ProfileRecord } from '../types';
import { DeliveryPickerModal } from './DeliveryPickerModal';
import { PaymentTransferCard } from './PaymentTransferCard';
import { StarRatingDisplay, StarRatingPicker } from './StarRating';

interface PostDetailModalProps {
  post: ParsedPost;
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  isFavorite: boolean;
  isSellerFavorite?: boolean;
  ratingInfo?: { avg: number; count: number };
  viewCount?: number;
  onToggleFavorite: (postId: string) => void;
  onToggleFavoriteSeller?: (seller: FavoriteSellerItem) => void;
  onCommentSubmitted?: (comment: CommentRecord) => void;
  onRefreshPosts?: () => void;
  onClose: () => void;
  onRequireAuth: () => void;
  onMessageSent: (target: {
    otherUserId: string;
    otherUserName: string;
    otherUserAvatar?: string;
    postId: string;
    postTitle: string;
  }) => void;
  allPosts?: ParsedPost[];
  onRefreshMessages?: () => Promise<void> | void;
}

export const PostDetailModal: React.FC<PostDetailModalProps> = ({
  post,
  currentUserId,
  profile,
  isGuest,
  isFavorite,
  isSellerFavorite = false,
  ratingInfo,
  viewCount = 0,
  onToggleFavorite,
  onToggleFavoriteSeller,
  onCommentSubmitted,
  onRefreshPosts,
  onClose,
  onRequireAuth,
  onMessageSent,
  allPosts,
  onRefreshMessages,
}) => {
  const images = post.meta.images || [];
  const imageLabels = post.meta.imageLabels || [];
  const [activeImage, setActiveImage] = useState(0);
  const [showDeliveryPicker, setShowDeliveryPicker] = useState(false);
  const [directMsg, setDirectMsg] = useState('');
  const [sendingDirect, setSendingDirect] = useState(false);
  const [directError, setDirectError] = useState<string | null>(null);

  // Comments & 1-5 Star Ratings backed by public.comments
  const [comments, setComments] = useState<CommentRecord[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [selectedStars, setSelectedStars] = useState<number>(5);
  const [commentFeedback, setCommentFeedback] = useState<string | null>(null);

  // Offer / negotiation backed by public.deals
  const [offerValue, setOfferValue] = useState('');
  const [offerNotes, setOfferNotes] = useState('');
  const [offerSending, setOfferSending] = useState(false);
  const [offerFeedback, setOfferFeedback] = useState<string | null>(null);
  const [copiedWaLink, setCopiedWaLink] = useState(false);
  const [recordingStat, setRecordingStat] = useState(false);
  const [statCountLocal, setStatCountLocal] = useState<number>(
    post.category === 'mototaxi' ? post.meta.completedRides || 0 : post.meta.salesCount || 0
  );
  const [statFeedback, setStatFeedback] = useState<string | null>(null);
  const [commentAuthors, setCommentAuthors] = useState<
    Record<string, { display_name: string; avatar_url?: string | null }>
  >({});

  useEffect(() => {
    let active = true;
    async function loadComments() {
      const { data } = await supabase
        .from('comments')
        .select('*')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true });
      if (active && data) {
        const list = data as CommentRecord[];
        setComments(list);
        const ids = Array.from(
          new Set(list.map((c) => c.owner_id).filter((id): id is string => Boolean(id)))
        );
        if (ids.length > 0) {
          const { data: profs } = await supabase
            .from('profiles')
            .select('id, display_name, avatar_url')
            .in('id', ids);
          if (active && profs) {
            const map: Record<string, { display_name: string; avatar_url?: string | null }> = {};
            for (const p of profs as Array<{ id: string; display_name: string; avatar_url?: string | null }>) {
              map[p.id] = { display_name: p.display_name, avatar_url: p.avatar_url };
            }
            setCommentAuthors(map);
          }
        }
      }
    }
    loadComments();
    return () => {
      active = false;
    };
  }, [post.id]);

  const handleSendComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!commentBody.trim() && selectedStars === 0) return;

    setCommentFeedback(null);
    const encodedBody = encodeStarComment(selectedStars || null, commentBody.trim());
    const { data, error } = await publishCommentDirectly({
      post_id: post.id,
      owner_id: currentUserId,
      body: encodedBody,
    });

    if (error) {
      setCommentFeedback(`No se pudo enviar la valoración: ${error.message}`);
      return;
    }

    if (data) {
      const record = data as CommentRecord;
      setComments((prev) => [...prev, record]);
      onCommentSubmitted?.(record);
    }
    setCommentBody('');
    setCommentFeedback('Valoración y comentario publicados.');
  };

  const handleSendOffer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setOfferSending(true);
    setOfferFeedback(null);

    const numericVal = offerValue
      ? Number(offerValue.replace(/[^0-9]/g, ''))
      : parsePriceNumber(post.price);

    const { error } = await supabase.from('deals').insert({
      post_id: post.id,
      buyer_id: currentUserId,
      seller_id: post.owner_id,
      agreed_value: numericVal || null,
      category: post.category,
      status: 'reported',
      notes: offerNotes.trim() || `Oferta enviada desde Vértice Vivo por ${post.title}`,
    });

    if (error) {
      setOfferSending(false);
      setOfferFeedback(`No se pudo registrar la oferta: ${error.message}`);
      return;
    }

    // Also deliver an internal inbox message so the recipient gets the unread badge in Bandeja, header envelope, and app icon
    if (post.owner_id && post.owner_id !== currentUserId) {
      const offerSummary = [
        `Oferta / solicitud en "${post.title}"`,
        numericVal ? `Valor: ${formatCOP(numericVal)}` : null,
        offerNotes.trim() ? `Nota: ${offerNotes.trim()}` : null,
      ]
        .filter(Boolean)
        .join(' · ');

      await supabase.from('deals').insert({
        post_id: post.id,
        buyer_id: currentUserId,
        seller_id: post.owner_id,
        category: 'mensaje',
        status: 'reported',
        notes: encodeDirectMessageNotes({
          senderId: currentUserId,
          senderName: profile?.display_name || 'Vecino de La Cruz',
          senderAvatar: profile?.avatar_url,
          recipientName: post.meta.authorName || 'Anunciante',
          postTitle: post.title,
          text: offerSummary,
        }),
      });
      await onRefreshMessages?.();
    }

    setOfferSending(false);
    setOfferValue('');
    setOfferNotes('');
    setOfferFeedback('¡Oferta enviada! También quedó registrada en la Bandeja del anunciante.');
  };

  const handleSendDirectMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!post.owner_id || !directMsg.trim()) return;

    setSendingDirect(true);
    setDirectError(null);
    const notes = encodeDirectMessageNotes({
      senderId: currentUserId,
      senderName: profile?.display_name || 'Vecino de La Cruz',
      senderAvatar: profile?.avatar_url,
      recipientName: post.meta.authorName || 'Anunciante',
      postTitle: post.title,
      text: directMsg.trim(),
    });

    const { error } = await supabase.from('deals').insert({
      post_id: post.id,
      buyer_id: currentUserId,
      seller_id: post.owner_id,
      category: 'mensaje',
      status: 'reported',
      notes,
    });

    setSendingDirect(false);
    if (error) {
      setDirectError(`No se pudo enviar el mensaje: ${error.message}`);
      return;
    }

    setDirectMsg('');
    onMessageSent({
      otherUserId: post.owner_id,
      otherUserName: post.meta.authorName || 'Anunciante',
      otherUserAvatar: post.meta.authorAvatar,
      postId: post.id,
      postTitle: post.title,
    });
  };

  const specsEntries = post.meta.specs ? Object.entries(post.meta.specs) : [];
  const waInfo = buildUserWhatsAppLink({
    phone: post.contact,
    name: post.meta.authorName || 'Anunciante',
    userId: post.owner_id || post.id,
    itemTitle: post.title,
  });
  const whatsappUrl = waInfo.url;

  const handleCopyWaLink = async () => {
    if (!whatsappUrl) return;
    try {
      await navigator.clipboard.writeText(whatsappUrl);
      setCopiedWaLink(true);
      setTimeout(() => setCopiedWaLink(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={post.title}
    >
      <div className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white dark:bg-[#131b22] text-slate-900 dark:text-slate-100 shadow-2xl border border-slate-200 dark:border-slate-800">
        {/* Top bar */}
        <div className="sticky top-0 z-20 flex items-center justify-between px-5 py-3.5 bg-white/95 dark:bg-[#131b22]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400 truncate">
            {CATEGORY_LABELS[post.category] || post.category} · {post.zone}
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onToggleFavorite(post.id)}
              aria-label="Guardar en favoritos"
              className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                isFavorite
                  ? 'bg-amber-50 border-amber-200 text-[#ffd62e] dark:bg-amber-950/40 dark:border-amber-800'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#ffd62e]'
              }`}
            >
              <Heart className={`w-4 h-4 ${isFavorite ? 'fill-current' : ''}`} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar ficha"
              className="min-h-[40px] min-w-[40px] rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 flex items-center justify-center cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-5">
          {/* Gallery / Banner */}
          {(images.length > 0 || post.meta.bannerImage) && (
            <div className="space-y-2.5">
              <div className="relative h-64 sm:h-72 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900">
                <img
                  src={images[activeImage] || post.meta.bannerImage}
                  alt={post.title}
                  referrerPolicy="no-referrer"
                  className={`w-full h-full ${post.category === 'eventos' ? 'object-contain' : 'object-cover'}`}
                />
                {imageLabels[activeImage] && (
                  <span className="absolute bottom-3 left-3 px-3 py-1 rounded-lg bg-black/75 text-white text-xs font-bold">
                    Vista: {imageLabels[activeImage]}
                  </span>
                )}
              </div>
              {images.length > 1 && (
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {images.map((imgUrl, idx) => (
                    <button
                      key={imgUrl + idx}
                      type="button"
                      onClick={() => setActiveImage(idx)}
                      className={`flex flex-col items-center gap-1 shrink-0 cursor-pointer ${
                        activeImage === idx ? 'opacity-100' : 'opacity-70 hover:opacity-100'
                      }`}
                    >
                      <div
                        className={`w-16 h-16 rounded-xl overflow-hidden border-2 ${
                          activeImage === idx ? 'border-[#16b84e]' : 'border-transparent'
                        }`}
                      >
                        <img
                          src={imgUrl}
                          alt={imageLabels[idx] || `Vista ${idx + 1}`}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                      </div>
                      {imageLabels[idx] && (
                        <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                          {imageLabels[idx]}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Main Info */}
          <div>
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <div className="space-y-1">
                {post.category === 'inmuebles' && (post.meta.propertyMode || post.meta.specs?.['Modalidad']) && (
                  <span className="inline-block px-2.5 py-0.5 rounded-lg bg-[#16b84e] text-white text-[11px] font-extrabold uppercase tracking-wide">
                    {post.meta.specs?.['Modalidad'] || post.meta.propertyMode}
                  </span>
                )}
                <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  {post.title}
                </h2>
              </div>
              {post.category !== 'eventos' && (
                isGuest ? (
                  <p className="text-xs font-bold text-amber-700 dark:text-[#ffd62e]">
                    Inicia sesión para ver valor
                  </p>
                ) : (
                  <p className="font-display text-2xl font-extrabold text-[#16b84e] tabular-nums">
                    {formatCOP(post.price)}
                  </p>
                )
              )}
            </div>
            <div className="mt-2 text-sm text-slate-500 dark:text-slate-400 flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-4 h-4 text-[#16b84e]" />
                {post.zone}
              </span>
              <span>·</span>
              <span className="inline-flex items-center gap-1 tabular-nums font-semibold text-slate-600 dark:text-slate-300">
                <Eye className="w-4 h-4 text-[#16b84e]" />
                {viewCount} {viewCount === 1 ? 'visita' : 'visitas'}
              </span>
              {ratingInfo && (
                <>
                  <span>·</span>
                  <StarRatingDisplay average={ratingInfo.avg} count={ratingInfo.count} size="md" />
                </>
              )}
              {post.meta.authorName && (
                <>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1.5">
                  <span>Publicado por</span>
                  {post.meta.authorAvatar && (
                    <img
                      src={post.meta.authorAvatar}
                      alt={post.meta.authorName}
                      referrerPolicy="no-referrer"
                      className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                    />
                  )}
                  <span className="font-semibold text-slate-700 dark:text-slate-200">
                    {post.meta.authorName}
                  </span>
                  </span>
                  {!isGuest && post.owner_id && onToggleFavoriteSeller && (
                    <button
                      type="button"
                      onClick={() =>
                        onToggleFavoriteSeller({
                          userId: post.owner_id!,
                          name: post.meta.authorName || 'Anunciante',
                          avatarUrl: post.meta.authorAvatar,
                          zone: post.zone,
                        })
                      }
                      className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold inline-flex items-center gap-1 border transition-colors cursor-pointer ${
                        isSellerFavorite
                          ? 'bg-amber-50 border-amber-200 text-[#ffd62e] dark:bg-amber-950/40 dark:border-amber-800'
                          : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#ffd62e]'
                      }`}
                    >
                      <Heart className={`w-3 h-3 ${isSellerFavorite ? 'fill-current' : ''}`} />
                      <span>{isSellerFavorite ? 'perfil favorito' : 'guardar perfil'}</span>
                    </button>
                  )}
                </>
              )}
              <span>·</span>
              <span>{new Date(post.created_at).toLocaleDateString('es-CO')}</span>
            </div>
            <p className="mt-4 text-sm sm:text-base leading-relaxed text-slate-700 dark:text-slate-300 whitespace-pre-line">
              {post.cleanDescription || 'Sin descripción adicional.'}
            </p>
            {typeof post.meta.storeLat === 'number' && typeof post.meta.storeLng === 'number' && (
              <a
                href={`https://www.google.com/maps?q=${post.meta.storeLat},${post.meta.storeLng}`}
                target="_blank"
                rel="noreferrer"
                className="mt-3 min-h-[42px] px-4 py-2 rounded-xl bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-xs sm:text-sm font-bold inline-flex items-center gap-2 hover:border-sky-400 transition-colors"
              >
                <MapPin className="w-4 h-4" />
                <span>Abrir ubicación en Google Maps</span>
              </a>
            )}
          </div>

          {/* Direct Nequi & Bank Transfer Card — hidden in guest mode */}
          {!isGuest && post.meta.paymentMethods && (
            <PaymentTransferCard
              payment={post.meta.paymentMethods}
              itemTitle={post.title}
              sellerPhone={post.contact}
            />
          )}

          {/* Technical / Category Specs (filter out prices/values/contact specs for guests) */}
          {specsEntries.length > 0 && (
            <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-4">
              <h3 className="font-display font-bold text-sm mb-3">Características</h3>
              <dl className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-sm">
                {specsEntries
                  .filter(([k]) =>
                    !isGuest ||
                    !/(monto|recuperaci|tarifa|valor|precio|salario|pago|celular|tel[eé]fono|correo|whatsapp|enlace|link|nequi|banco|cuenta|c[eé]dula|placa)/i.test(
                      k
                    )
                  )
                  .map(([k, v]) => (
                    <div key={k}>
                      <dt className="text-xs text-slate-500 dark:text-slate-400">{k}</dt>
                      <dd className="font-semibold text-slate-900 dark:text-white">{v}</dd>
                    </div>
                  ))}
              </dl>
            </div>
          )}

          {/* Owner stat logger (¡Vendí! / +1 carrera completada) */}
          {!isGuest && currentUserId && post.owner_id === currentUserId && (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    {post.category === 'mototaxi' ? (
                      <>
                        <TrendingUp className="w-4 h-4 text-[#16b84e]" />
                        <span>Sumar carrera al ranking</span>
                      </>
                    ) : (
                      <>
                        <ShoppingBag className="w-4 h-4 text-[#16b84e]" />
                        <span>Registrar venta realizada</span>
                      </>
                    )}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-0.5 tabular-nums">
                    {post.category === 'mototaxi'
                      ? `Carreras acumuladas: ${statCountLocal}`
                      : `Ventas acumuladas: ${statCountLocal}`}
                  </p>
                </div>
                <button
                  type="button"
                  disabled={recordingStat}
                  onClick={async () => {
                    setRecordingStat(true);
                    setStatFeedback(null);
                    const isMoto = post.category === 'mototaxi';
                    if (isMoto) {
                      const nextCount = statCountLocal + 1;
                      const updatedDesc = encodePostDescription(post.cleanDescription, {
                        ...post.meta,
                        completedRides: nextCount,
                      });
                      const { error } = await supabase
                        .from('posts')
                        .update({ description: updatedDesc })
                        .eq('id', post.id);
                      if (!error) {
                        await supabase.from('deals').insert({
                          post_id: post.id,
                          buyer_id: currentUserId,
                          seller_id: currentUserId,
                          category: 'carrera_completada',
                          agreed_value: post.price || null,
                          status: 'completed',
                          notes: `Carrera completada: ${post.title}`,
                        });
                        setStatCountLocal(nextCount);
                        setStatFeedback(`¡Carrera #${nextCount} sumada al ranking de mototaxis!`);
                        onRefreshPosts?.();
                      } else {
                        setStatFeedback(`No se pudo sumar: ${error.message}`);
                      }
                    } else {
                      const saleValue = parsePriceNumber(post.price) || 0;
                      const nextCount = statCountLocal + 1;
                      const nextTotal = (post.meta.salesTotal || 0) + saleValue;
                      const updatedDesc = encodePostDescription(post.cleanDescription, {
                        ...post.meta,
                        salesCount: nextCount,
                        salesTotal: nextTotal,
                      });
                      const { error } = await supabase
                        .from('posts')
                        .update({ description: updatedDesc })
                        .eq('id', post.id);
                      if (!error) {
                        await supabase.from('deals').insert({
                          post_id: post.id,
                          buyer_id: currentUserId,
                          seller_id: currentUserId,
                          category: 'venta_registrada',
                          agreed_value: saleValue > 0 ? saleValue : null,
                          status: 'completed',
                          notes: `Venta confirmada: ${post.title}`,
                        });
                        incrementLifetimeCounter('ventas', currentUserId, post.id);
                        setStatCountLocal(nextCount);
                        setStatFeedback(`¡Vendí! Venta #${nextCount} sumada al ranking del pueblo.`);
                        onRefreshPosts?.();
                      } else {
                        setStatFeedback(`No se pudo sumar: ${error.message}`);
                      }
                    }
                    setRecordingStat(false);
                  }}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  {post.category === 'mototaxi' ? (
                    <>
                      <TrendingUp className="w-4 h-4" />
                      <span>{recordingStat ? 'Sumando...' : '+1 carrera completada'}</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="w-4 h-4" />
                      <span>{recordingStat ? 'Sumando...' : '¡Vendí! (sumar al ranking)'}</span>
                    </>
                  )}
                </button>
              </div>
              {statFeedback && (
                <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-200 flex items-center gap-1.5">
                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                  <span>{statFeedback}</span>
                </p>
              )}
            </div>
          )}

          {/* Direct In-App Messaging */}
          {!isGuest && post.owner_id && post.owner_id !== currentUserId && (
            <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-2.5">
              <h3 className="font-display font-bold text-sm flex items-center gap-2 text-slate-900 dark:text-white">
                <MessageCircle className="w-4 h-4 text-[#16b84e]" />
                <span>Enviar mensaje directo al anunciante (Bandeja)</span>
              </h3>
              <form onSubmit={handleSendDirectMessage} className="flex gap-2">
                <input
                  type="text"
                  maxLength={550}
                  value={directMsg}
                  onChange={(e) => setDirectMsg(e.target.value)}
                  placeholder="Hola, ¿sigue disponible?..."
                  className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                />
                <button
                  type="submit"
                  disabled={sendingDirect}
                  className="min-h-[44px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                >
                  <Send className="w-4 h-4" />
                  <span>{sendingDirect ? 'Enviando...' : 'Mensaje'}</span>
                </button>
              </form>
              {directError && (
                <p className="text-xs text-amber-600 dark:text-amber-400">{directError}</p>
              )}
            </div>
          )}

          {/* Delivery / Domicilio CTA — shown on all products & stores EXCEPT inmuebles, servicios, lugares, foro, eventos, empleo, mototaxi, mascotas, perdidos */}
          {!['inmuebles', 'servicios', 'lugares', 'foro', 'eventos', 'empleo', 'mototaxi', 'mascotas', 'perdidos'].includes(
            post.category
          ) &&
            (allPosts && allPosts.length > 0) && (
              <div className="rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200 dark:border-emerald-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5">
                  <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <Bike className="w-4 h-4 text-[#16b84e]" />
                    <span>¿Lo quieres a domicilio?</span>
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    Elige un mototaxi o carro activo según cercanía GPS y tamaño de tu pedido.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowDeliveryPicker(true)}
                  className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Bike className="w-4 h-4" />
                  <span>Pedir domicilio</span>
                </button>
              </div>
            )}

          {/* Direct Contact — strictly masked in guest mode and HIDDEN on Fotos y lugares */}
          {post.contact && post.category !== 'lugares' && (
            isGuest ? (
              <div className="rounded-2xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 p-4 flex flex-wrap items-center justify-between gap-3">
                <p className="text-xs sm:text-sm text-amber-900 dark:text-amber-200">
                  Modo invitado: los teléfonos, enlaces de WhatsApp, medios de pago y precios son solo para usuarios registrados.
                </p>
                <button
                  type="button"
                  onClick={onRequireAuth}
                  className="min-h-[40px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer whitespace-nowrap"
                >
                  iniciar sesión
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Contacto de <b>{post.meta.authorName || 'Anunciante'}</b> ·{' '}
                  <span className="font-mono">ID: {waInfo.shortId}</span>
                </p>
                <div className="flex flex-wrap gap-2.5">
                  {whatsappUrl && (
                    <>
                      <a
                        href={whatsappUrl}
                        target="_blank"
                        rel="noreferrer"
                        onClick={() => {
                          supabase
                            .from('app_events')
                            .insert({
                              actor_id: currentUserId || null,
                              event_type: 'contact_whatsapp',
                              entity_type: 'post',
                              entity_id: post.id,
                              metadata: { category: post.category },
                            })
                            .then(() => {});
                        }}
                        className="flex-1 min-h-[48px] px-4 py-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm flex items-center justify-center gap-2 transition-colors whitespace-nowrap"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>whatsapp directo</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          handleCopyWaLink();
                          supabase
                            .from('app_events')
                            .insert({
                              actor_id: currentUserId || null,
                              event_type: 'contact_whatsapp_copy',
                              entity_type: 'post',
                              entity_id: post.id,
                              metadata: { category: post.category },
                            })
                            .then(() => {});
                        }}
                        className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#16b84e] font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
                      >
                        {copiedWaLink ? (
                          <>
                            <Check className="w-4 h-4 text-[#16b84e]" />
                            <span>¡enlace copiado!</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-4 h-4 text-[#16b84e]" />
                            <span>copiar enlace whatsapp</span>
                          </>
                        )}
                      </button>
                    </>
                  )}
                  <a
                    href={`tel:${post.contact}`}
                    onClick={() => {
                      supabase
                        .from('app_events')
                        .insert({
                          actor_id: currentUserId || null,
                          event_type: 'contact_phone',
                          entity_type: 'post',
                          entity_id: post.id,
                          metadata: { category: post.category },
                        })
                        .then(() => {});
                    }}
                    className="min-h-[48px] px-4 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm flex items-center justify-center gap-2 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                  >
                    <Phone className="w-4 h-4 text-[#16b84e]" />
                    <span className="tabular-nums">{post.contact}</span>
                  </a>
                </div>
              </div>
            )
          )}

          {/* Negotiation / Offer Form — HIDDEN on Fotos y lugares, mascotas y perdidos */}
          {!['lugares', 'mascotas', 'perdidos'].includes(post.category) && (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
            <h3 className="font-display font-bold text-sm flex items-center gap-2">
              <DollarSign className="w-4 h-4 text-[#16b84e]" />
              <span>Enviar oferta o propuesta</span>
            </h3>
            {isGuest ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="text-sm font-semibold text-[#16b84e] hover:underline cursor-pointer"
              >
                Inicia sesión para enviar una oferta formal al vendedor →
              </button>
            ) : (
              <form onSubmit={handleSendOffer} className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="number"
                    value={offerValue}
                    onChange={(e) => setOfferValue(e.target.value)}
                    placeholder="Valor propuesto en COP (opcional)"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                  />
                  <input
                    type="text"
                    value={offerNotes}
                    onChange={(e) => setOfferNotes(e.target.value)}
                    placeholder="Mensaje o condiciones de entrega"
                    className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <button
                  type="submit"
                  disabled={offerSending}
                  className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer"
                >
                  {offerSending ? 'Enviando...' : 'Enviar oferta'}
                </button>
                {offerFeedback && (
                  <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                    <span>{offerFeedback}</span>
                  </p>
                )}
              </form>
            )}
          </div>
          )}

          {/* Star Ratings & Comments backed by public.comments */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-slate-800">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-display font-bold text-sm">
                {post.category === 'eventos'
                  ? `Comentarios del evento (${comments.length})`
                  : `Valoraciones y preguntas (${comments.length})`}
              </h3>
              {ratingInfo && ratingInfo.count > 0 && (
                <StarRatingDisplay average={ratingInfo.avg} count={ratingInfo.count} size="md" />
              )}
            </div>
            {comments.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {post.category === 'eventos'
                  ? 'Sé el primero en comentar sobre este evento.'
                  : 'Aún no hay valoraciones ni preguntas en esta publicación.'}
              </p>
            ) : (
              <div className="space-y-2.5">
                {comments.map((c) => {
                  const parsed = parseStarComment(c.body);
                  const author =
                    (c.owner_id ? commentAuthors[c.owner_id] : undefined) ||
                    (c.owner_id && c.owner_id === currentUserId && profile
                      ? { display_name: profile.display_name, avatar_url: profile.avatar_url }
                      : undefined) ||
                    (c.owner_id && c.owner_id === post.owner_id && post.meta.authorName
                      ? { display_name: post.meta.authorName, avatar_url: post.meta.authorAvatar }
                      : undefined);
                  const authorName = author?.display_name || 'Vecino de La Cruz';
                  return (
                    <div
                      key={c.id}
                      className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200/70 dark:border-slate-800 text-sm space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          {author?.avatar_url ? (
                            <img
                              src={author.avatar_url}
                              alt={authorName}
                              referrerPolicy="no-referrer"
                              className="w-6 h-6 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-6 h-6 rounded-full bg-[#16b84e] text-white text-[10px] font-bold flex items-center justify-center shrink-0">
                              {authorName.slice(0, 1).toUpperCase()}
                            </div>
                          )}
                          <span className="text-xs font-bold text-slate-800 dark:text-slate-100 truncate">
                            {authorName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-400 shrink-0">
                          {new Date(c.created_at).toLocaleDateString('es-CO')}
                          {c.status !== 'published' ? ` · ${c.status}` : ''}
                        </p>
                      </div>
                      {parsed.stars && (
                        <div className="flex items-center gap-1" aria-label={`${parsed.stars} estrellas`}>
                          {[1, 2, 3, 4, 5].map((n) => (
                            <Star
                              key={n}
                              className={`w-3.5 h-3.5 ${
                                n <= parsed.stars!
                                  ? 'fill-[#ffd62e] text-[#ffd62e]'
                                  : 'text-slate-300 dark:text-slate-700'
                              }`}
                            />
                          ))}
                          <span className="text-[11px] font-bold text-amber-600 dark:text-[#ffd62e] ml-1 tabular-nums">
                            {parsed.stars}/5
                          </span>
                        </div>
                      )}
                      <p className="text-slate-800 dark:text-slate-200">{parsed.text}</p>
                    </div>
                  );
                })}
              </div>
            )}

            {isGuest ? (
              <button
                type="button"
                onClick={onRequireAuth}
                className="text-xs font-bold text-[#16b84e] hover:underline cursor-pointer"
              >
                Inicia sesión para calificar o comentar en esta publicación →
              </button>
            ) : (
              <form onSubmit={handleSendComment} className="space-y-2.5 rounded-2xl bg-slate-50 dark:bg-slate-900/40 border border-slate-200 dark:border-slate-800 p-3.5">
                <StarRatingPicker
                  value={selectedStars}
                  onChange={setSelectedStars}
                  label="Calificar con estrellas:"
                />
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={commentBody}
                    onChange={(e) => setCommentBody(e.target.value)}
                    placeholder="Escribe tu opinión o pregunta..."
                    className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                  <button
                    type="submit"
                    aria-label="Enviar valoración"
                    className="min-h-[44px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-semibold text-sm flex items-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-4 h-4" />
                    <span className="hidden sm:inline">enviar</span>
                  </button>
                </div>
              </form>
            )}
            {commentFeedback && (
              <p className="text-xs text-slate-600 dark:text-slate-300">{commentFeedback}</p>
            )}
          </div>
        </div>
      </div>

      {allPosts && (
        <DeliveryPickerModal
          open={showDeliveryPicker}
          onClose={() => setShowDeliveryPicker(false)}
          itemTitle={post.title}
          itemPrice={post.price}
          itemPostId={post.id}
          sellerName={post.meta.authorName || 'Anunciante'}
          posts={allPosts}
          currentUserId={currentUserId}
          isGuest={isGuest}
          profile={profile}
          onRequireAuth={onRequireAuth}
          onRefreshMessages={onRefreshMessages}
        />
      )}
    </div>
  );
};
