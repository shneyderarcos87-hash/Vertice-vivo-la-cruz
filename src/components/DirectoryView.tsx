import React, { useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Heart,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  Smartphone,
  Store,
  Trophy,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { encodePostDescription, formatCOP, parsePriceNumber, publishPostDirectly } from '../lib/postMeta';
import { supabase } from '../lib/supabase';
import { ParsedPost, PaymentMethodsMeta, ProfileRecord } from '../types';
import {
  EMPTY_PHOTO_SLOTS,
  packPhotoSlots,
  PhotoSlots,
  SixPhotoUploader,
} from './SixPhotoUploader';
import { StarRatingDisplay } from './StarRating';

const STORE_AWARD_GOAL = 30;

interface DirectoryViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  savedPaymentMethods?: PaymentMethodsMeta;
  favorites: string[];
  postRatings?: Record<string, { avg: number; count: number }>;
  isGuest: boolean;
  onToggleFavorite: (postId: string) => void;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
}

export const DirectoryView: React.FC<DirectoryViewProps> = ({
  posts,
  currentUserId,
  profile,
  savedPaymentMethods,
  favorites,
  postRatings = {},
  isGuest,
  onToggleFavorite,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
}) => {
  const [viewTab, setViewTab] = useState<'comercios' | 'ranking'>('comercios');
  const [query, setQuery] = useState('');
  const [showAdd, setShowAdd] = useState(false);

  const [bizName, setBizName] = useState('');
  const [activity, setActivity] = useState('');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [zone, setZone] = useState(profile?.zone || LA_CRUZ_ZONES[0]);
  const [email, setEmail] = useState('');
  const [nequiNumber, setNequiNumber] = useState(savedPaymentMethods?.nequiNumber || '');
  const [bankName, setBankName] = useState(savedPaymentMethods?.bankName || 'Bancolombia');
  const [bankAccountNumber, setBankAccountNumber] = useState(
    savedPaymentMethods?.bankAccountNumber || ''
  );
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Sales logger ("¡Vendí!") state
  const [salePostId, setSalePostId] = useState('');
  const [saleAmount, setSaleAmount] = useState('');
  const [recordingSaleId, setRecordingSaleId] = useState<string | null>(null);
  const [saleFeedback, setSaleFeedback] = useState<string | null>(null);

  const businesses = useMemo(() => {
    return posts
      .filter((p) => p.category === 'directorio')
      .filter((p) => {
        if (!query.trim()) return true;
        const q = query.trim().toLowerCase();
        return `${p.title} ${p.cleanDescription} ${p.meta.businessActivity || ''} ${p.zone}`
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => a.title.localeCompare(b.title, 'es'));
  }, [posts, query]);

  const mySellablePosts = useMemo(() => {
    if (!currentUserId || isGuest) return [];
    return posts.filter(
      (p) => p.owner_id === currentUserId && p.category !== 'mototaxi'
    );
  }, [currentUserId, isGuest, posts]);

  const salesRanking = useMemo(() => {
    type SellerAgg = {
      key: string;
      name: string;
      typeLabel: 'Comercio' | 'Vendedor';
      zone: string;
      salesCount: number;
      salesTotal: number;
      ratingSum: number;
      ratingWeight: number;
      primaryPost: ParsedPost;
      hasOwnPost: boolean;
      favoriteId: string;
      isFavorite: boolean;
    };

    const map = new Map<string, SellerAgg>();

    for (const p of posts) {
      if (p.category === 'mototaxi') continue;
      const count = p.meta.salesCount || 0;
      const isBusiness = p.category === 'directorio';
      if (!isBusiness && count <= 0) continue;

      const key = p.owner_id || p.id;
      const rating = postRatings[p.id];
      const existing = map.get(key);

      if (!existing) {
        map.set(key, {
          key,
          name: isBusiness ? p.title : p.meta.authorName || p.title,
          typeLabel: isBusiness ? 'Comercio' : 'Vendedor',
          zone: p.zone,
          salesCount: count,
          salesTotal: p.meta.salesTotal || 0,
          ratingSum: rating && rating.count > 0 ? rating.avg * rating.count : 0,
          ratingWeight: rating?.count || 0,
          primaryPost: p,
          hasOwnPost: Boolean(currentUserId && p.owner_id === currentUserId),
          favoriteId: p.id,
          isFavorite: favorites.includes(p.id),
        });
      } else {
        existing.salesCount += count;
        existing.salesTotal += p.meta.salesTotal || 0;
        if (rating && rating.count > 0) {
          existing.ratingSum += rating.avg * rating.count;
          existing.ratingWeight += rating.count;
        }
        if (isBusiness && existing.typeLabel !== 'Comercio') {
          existing.name = p.title;
          existing.typeLabel = 'Comercio';
          existing.primaryPost = p;
          existing.favoriteId = p.id;
          existing.isFavorite = favorites.includes(p.id);
        }
        if (favorites.includes(p.id)) {
          existing.isFavorite = true;
        }
        if (currentUserId && p.owner_id === currentUserId) {
          existing.hasOwnPost = true;
        }
      }
    }

    return Array.from(map.values())
      .map((item) => {
        const ratingAvg = item.ratingWeight > 0 ? item.ratingSum / item.ratingWeight : 0;
        const progressPct = Math.min(
          100,
          Math.round((item.salesCount / STORE_AWARD_GOAL) * 100)
        );
        return {
          ...item,
          ratingAvg,
          progressPct,
          awardReady: item.salesCount >= STORE_AWARD_GOAL,
        };
      })
      .sort((a, b) => {
        if (b.salesCount !== a.salesCount) return b.salesCount - a.salesCount;
        if (b.salesTotal !== a.salesTotal) return b.salesTotal - a.salesTotal;
        if (b.ratingAvg !== a.ratingAvg) return b.ratingAvg - a.ratingAvg;
        return a.name.localeCompare(b.name, 'es');
      });
  }, [currentUserId, favorites, postRatings, posts]);

  const handleRecordSale = async (targetPost: ParsedPost, customAmountStr?: string) => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (targetPost.owner_id !== currentUserId) {
      setSaleFeedback('Solo el dueño del negocio o anuncio puede registrar sus ventas.');
      return;
    }

    const parsedCustom = customAmountStr
      ? Number(customAmountStr.replace(/[^\d]/g, '')) || 0
      : 0;
    const saleValue =
      parsedCustom > 0 ? parsedCustom : parsePriceNumber(targetPost.price) || 0;
    const nextCount = (targetPost.meta.salesCount || 0) + 1;
    const nextTotal = (targetPost.meta.salesTotal || 0) + saleValue;

    setRecordingSaleId(targetPost.id);
    setSaleFeedback(null);

    const updatedDesc = encodePostDescription(targetPost.cleanDescription, {
      ...targetPost.meta,
      salesCount: nextCount,
      salesTotal: nextTotal,
    });

    const { error } = await supabase
      .from('posts')
      .update({ description: updatedDesc })
      .eq('id', targetPost.id);

    if (error) {
      setRecordingSaleId(null);
      setSaleFeedback(`No se pudo registrar la venta: ${error.message}`);
      return;
    }

    await supabase.from('deals').insert({
      post_id: targetPost.id,
      buyer_id: currentUserId,
      seller_id: currentUserId,
      category: 'venta_registrada',
      agreed_value: saleValue > 0 ? saleValue : null,
      status: 'completed',
      notes: `Venta confirmada: ${targetPost.title}${
        saleValue > 0 ? ` (${formatCOP(saleValue)})` : ''
      }`,
    });

    setRecordingSaleId(null);
    setSaleAmount('');
    const reachedGoal = nextCount >= STORE_AWARD_GOAL;
    setSaleFeedback(
      reachedGoal
        ? `¡Venta #${nextCount} sumada en "${targetPost.title}"! Meta 100% alcanzada: listo para premiación.`
        : `¡Vendí! Venta #${nextCount} sumada al ranking de "${targetPost.title}".`
    );
    onRefreshPosts();
  };

  const handleQuickFormSale = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetId = salePostId || mySellablePosts[0]?.id;
    const target = mySellablePosts.find((p) => p.id === targetId);
    if (!target) {
      setSaleFeedback('Primero publica un producto o registra tu comercio para sumar ventas.');
      return;
    }
    await handleRecordSale(target, saleAmount);
  };

  const handleAddBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }

    setSaving(true);
    setMsg(null);
    const { images, imageLabels } = packPhotoSlots(photoSlots);
    const paymentMethods: PaymentMethodsMeta | undefined =
      nequiNumber.trim() || bankAccountNumber.trim()
        ? {
            nequiNumber: nequiNumber.trim() || undefined,
            nequiHolder: bizName.trim(),
            bankName: bankAccountNumber.trim() ? bankName : undefined,
            bankAccountType: 'Ahorros',
            bankAccountNumber: bankAccountNumber.trim() || undefined,
            bankHolder: bizName.trim(),
          }
        : undefined;

    const encoded = encodePostDescription(
      `Actividad comercial: ${activity.trim()} · Zona: ${zone}`,
      {
        images,
        imageLabels,
        authorName: profile?.display_name || bizName.trim(),
        authorAvatar: profile?.avatar_url || undefined,
        businessActivity: activity.trim(),
        businessEmail: email.trim() || undefined,
        paymentMethods,
        salesCount: 0,
        salesTotal: 0,
        specs: {
          Actividad: activity.trim(),
          Sector: zone,
          ...(email.trim() ? { Correo: email.trim() } : {}),
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'directorio',
      title: bizName.trim(),
      description: encoded,
      contact: phone.trim(),
      zone,
    });

    setSaving(false);
    if (error) {
      setMsg(`Error al registrar comercio: ${error.message}`);
      return;
    }

    setBizName('');
    setActivity('');
    setEmail('');
    setPhotoSlots(EMPTY_PHOTO_SLOTS);
    setShowAdd(false);
    setMsg('¡Comercio publicado en el Directorio Comercial de La Cruz!');
    onRefreshPosts();
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Directorio Comercial
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Comercios, almacenes y negocios locales de La Cruz, Nariño.
          </p>
        </div>

        {!isGuest && (
          <button
            type="button"
            onClick={() => setShowAdd(!showAdd)}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4" />
            <span>Registrar comercio</span>
          </button>
        )}
      </div>

      {(msg || saleFeedback) && (
        <div className="p-3.5 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{saleFeedback || msg}</span>
        </div>
      )}

      {showAdd && viewTab === 'comercios' && (
        <form
          onSubmit={handleAddBusiness}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-3 shadow-sm"
        >
          <h2 className="font-display font-bold text-base">Agregar negocio al directorio</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              value={bizName}
              onChange={(e) => setBizName(e.target.value)}
              placeholder="Nombre del comercio *"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              required
              value={activity}
              onChange={(e) => setActivity(e.target.value)}
              placeholder="Actividad (ej. Ferretería, Café, Taller) *"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="Teléfono / WhatsApp *"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <select
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              {LA_CRUZ_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Correo electrónico (opcional)"
              className="sm:col-span-2 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="tel"
              value={nequiNumber}
              onChange={(e) => setNequiNumber(e.target.value)}
              placeholder="Nequi de la tienda (opcional)"
              className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
            />
            <div className="flex gap-2">
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              >
                <option value="Bancolombia">Bancolombia</option>
                <option value="Banco Agrario">Banco Agrario</option>
                <option value="Davivienda">Davivienda</option>
                <option value="Banco de Bogotá">Banco de Bogotá</option>
              </select>
              <input
                type="text"
                value={bankAccountNumber}
                onChange={(e) => setBankAccountNumber(e.target.value)}
                placeholder="Cuenta bancaria (opcional)"
                className="flex-1 min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>
          <SixPhotoUploader
            userId={currentUserId}
            slots={photoSlots}
            onChange={setPhotoSlots}
            title="Fotos del local o servicio (6 ángulos)"
            compact
          />
          <button
            type="submit"
            disabled={saving}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] text-white font-bold text-sm cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar en Supabase'}
          </button>
        </form>
      )}

      {viewTab === 'comercios' && (
        <>
          <div className="relative max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Buscar por nombre, actividad o sector..."
              className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] text-sm"
            />
          </div>

          <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm">
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-semibold">Comercio</th>
                    <th className="py-3 px-4 font-semibold">Actividad</th>
                    <th className="py-3 px-4 font-semibold">Contacto</th>
                    <th className="py-3 px-4 font-semibold text-right">Favorito</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {businesses.length === 0 ? (
                    <tr>
                      <td colSpan={4} className="py-8 px-4 text-center text-slate-500">
                        <Store className="w-7 h-7 mx-auto mb-2 text-slate-400" />
                        Aún no hay comercios registrados.
                      </td>
                    </tr>
                  ) : (
                    businesses.map((b) => {
                      const thumb = b.meta.images?.[0];
                      const isFav = favorites.includes(b.id);
                      const hasPay = Boolean(
                        b.meta.paymentMethods?.nequiNumber || b.meta.paymentMethods?.bankAccountNumber
                      );
                      return (
                        <tr
                          key={b.id}
                          onClick={() => onSelectPost(b)}
                          className="hover:bg-slate-50 dark:hover:bg-slate-800/40 cursor-pointer transition-colors"
                        >
                          <td className="py-3.5 px-4 font-semibold text-slate-900 dark:text-white">
                            <div className="flex items-center gap-2.5">
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={b.title}
                                  referrerPolicy="no-referrer"
                                  className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                                />
                              ) : (
                                <div className="w-9 h-9 rounded-lg bg-emerald-50 dark:bg-emerald-950/40 flex items-center justify-center shrink-0">
                                  <Store className="w-4 h-4 text-[#16b84e]" />
                                </div>
                              )}
                              <div>
                                <p className="font-bold">{b.title}</p>
                                <p className="text-[11px] font-normal text-slate-500">{b.zone}</p>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4 text-slate-600 dark:text-slate-300">
                            <div>
                              <p>{b.meta.businessActivity || b.cleanDescription}</p>
                              {!isGuest && hasPay && (
                                <p className="text-[11px] text-[#16b84e] font-semibold inline-flex items-center gap-1 mt-0.5">
                                  <Smartphone className="w-3 h-3" />
                                  <span>Acepta Nequi / Banco</span>
                                </p>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-4 tabular-nums">
                            {isGuest ? (
                              <span className="text-xs font-semibold text-amber-700 dark:text-[#ffd62e]">
                                Inicia sesión para ver
                              </span>
                            ) : b.contact ? (
                              <span className="inline-flex items-center gap-1.5 text-[#16b84e] font-semibold">
                                <Phone className="w-3.5 h-3.5" />
                                {b.contact}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td
                            className="py-3.5 px-4 text-right"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <div className="inline-flex items-center gap-2 justify-end">
                              {!isGuest && (
                                <button
                                  type="button"
                                  onClick={() => onToggleFavorite(b.id)}
                                  aria-label="Guardar tienda en favoritos"
                                  className={`min-h-[38px] min-w-[38px] rounded-xl inline-flex items-center justify-center border transition-colors cursor-pointer ${
                                    isFav
                                      ? 'bg-amber-50 border-amber-200 text-[#ffd62e] dark:bg-amber-950/40 dark:border-amber-800'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-[#ffd62e]'
                                  }`}
                                >
                                  <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {viewTab === 'ranking' && (
        <div className="space-y-4">
          {/* Quick "¡Vendí!" form for owners (businesses or natural-person sellers) */}
          {!isGuest && mySellablePosts.length > 0 && (
            <form
              onSubmit={handleQuickFormSale}
              className="rounded-2xl bg-white dark:bg-[#161f27] border border-emerald-200 dark:border-emerald-800/60 p-4 space-y-3 shadow-sm"
            >
              <div>
                <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-[#16b84e]" />
                  <span>Registrar una venta realizada</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Cada vez que vendas un producto o atiendas un cliente, pulsa «¡Vendí!» para sumar en el ranking del pueblo (meta {STORE_AWARD_GOAL} ventas = 100%).
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-[1fr_180px_auto] gap-2.5">
                <select
                  value={salePostId || mySellablePosts[0]?.id || ''}
                  onChange={(e) => setSalePostId(e.target.value)}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {mySellablePosts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.category === 'directorio' ? 'Comercio: ' : 'Anuncio: '}
                      {p.title}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  inputMode="numeric"
                  value={saleAmount}
                  onChange={(e) => setSaleAmount(e.target.value)}
                  placeholder="Valor COP (opcional)"
                  className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
                <button
                  type="submit"
                  disabled={Boolean(recordingSaleId)}
                  className="min-h-[44px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm inline-flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
                >
                  <ShoppingBag className="w-4 h-4" />
                  <span>{recordingSaleId ? 'Sumando...' : '¡Vendí! (sumar al ranking)'}</span>
                </button>
              </div>
            </form>
          )}

          {/* Leaderboard list */}
          {salesRanking.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center text-sm text-slate-500">
              <Trophy className="w-8 h-8 mx-auto mb-2 text-amber-500" />
              Aún no hay ventas registradas en el ranking. Los comercios y vendedores pueden pulsar «¡Vendí!» para empezar a sumar.
            </div>
          ) : (
            <div className="space-y-3">
              {salesRanking.map((row, idx) => {
                const pos = idx + 1;
                const posBadgeClass =
                  pos === 1
                    ? 'bg-amber-400 text-slate-950'
                    : pos === 2
                    ? 'bg-slate-300 text-slate-900'
                    : pos === 3
                    ? 'bg-orange-400 text-slate-950'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300';

                return (
                  <div
                    key={row.key}
                    onClick={() => onSelectPost(row.primaryPost)}
                    className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 space-y-3 cursor-pointer hover:border-[#16b84e]/60 transition-colors shadow-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div
                          className={`w-9 h-9 rounded-xl font-display font-extrabold text-sm flex items-center justify-center shrink-0 tabular-nums ${posBadgeClass}`}
                        >
                          #{pos}
                        </div>
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                              {row.name}
                            </h3>
                            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                              {row.typeLabel}
                            </span>
                            {row.awardReady && (
                              <span className="text-[11px] font-bold px-2 py-0.5 rounded-lg bg-amber-100 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 inline-flex items-center gap-1">
                                <Award className="w-3.5 h-3.5" />
                                Meta 100% · Listo para premiación
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {row.zone}
                          </p>
                        </div>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <StarRatingDisplay average={row.ratingAvg} count={row.ratingWeight} />
                        {row.hasOwnPost && row.primaryPost.owner_id === currentUserId && (
                          <button
                            type="button"
                            disabled={recordingSaleId === row.primaryPost.id}
                            onClick={() => handleRecordSale(row.primaryPost)}
                            className="min-h-[38px] px-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <ShoppingBag className="w-3.5 h-3.5" />
                            <span>¡Vendí!</span>
                          </button>
                        )}
                        {!isGuest && (
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(row.favoriteId)}
                            aria-label="Apoyar como favorito"
                            className={`min-h-[38px] px-3 rounded-xl inline-flex items-center gap-1.5 border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                              row.isFavorite
                                ? 'bg-amber-50 border-amber-200 text-[#ffd62e] dark:bg-amber-950/40 dark:border-amber-800'
                                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#ffd62e]'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${row.isFavorite ? 'fill-current' : ''}`} />
                            <span>{row.isFavorite ? 'Favorito' : 'Apoyar'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Stats + 100% award progress bar */}
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-700 dark:text-slate-200 tabular-nums">
                          <b>{row.salesCount}</b> {row.salesCount === 1 ? 'venta' : 'ventas'}
                          {!isGuest && row.salesTotal > 0 ? (
                            <span className="text-[#16b84e] ml-2">
                              · {formatCOP(row.salesTotal)}
                            </span>
                          ) : null}
                        </span>
                        <span className="font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                          {row.progressPct}% / 100% ({Math.min(row.salesCount, STORE_AWARD_GOAL)}/{STORE_AWARD_GOAL})
                        </span>
                      </div>
                      <div className="h-2.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${
                            row.awardReady ? 'bg-amber-400' : 'bg-[#16b84e]'
                          }`}
                          style={{ width: `${row.progressPct}%` }}
                        />
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};

