import React, { useEffect, useMemo, useState } from 'react';
import { Camera, Eye, Heart, Mail, MapPin, MessageCircle, Plus, Search, Smartphone, Tag } from 'lucide-react';
import { CATEGORY_LABELS, LA_CRUZ_ZONES } from '../constants/assets';
import { formatCOP } from '../lib/postMeta';
import { ParsedPost } from '../types';
import { StarRatingDisplay } from './StarRating';

interface MarketplaceViewProps {
  title: string;
  subtitle: string;
  posts: ParsedPost[];
  initialCategory?: string;
  initialQuery?: string;
  favorites: string[];
  postRatings?: Record<string, { avg: number; count: number }>;
  postViewCounts?: Record<string, number>;
  isGuest: boolean;
  currentUserId?: string | null;
  onToggleFavorite: (postId: string) => void;
  onSelectPost: (post: ParsedPost) => void;
  onPublishClick: () => void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    postId?: string;
    postTitle?: string;
  }) => void;
}

const FILTER_TABS = [
  { id: 'all', label: 'Todos' },
  { id: 'compra', label: 'Busco / Compro' },
  { id: 'venta', label: 'Vendo' },
  { id: 'compra_venta', label: 'Compra y Venta' },
  { id: 'anuncios', label: 'Anuncios' },
  { id: 'vehiculos', label: 'Vehículos' },
  { id: 'inmuebles', label: 'Inmuebles' },
  { id: 'campo', label: 'Campo' },
  { id: 'empleo', label: 'Empleo' },
  { id: 'servicios', label: 'Servicios' },
  { id: 'eventos', label: 'Eventos' },
  { id: 'lugares', label: 'Lugares' },
  { id: 'mascotas', label: 'Mascotas' },
  { id: 'perdidos', label: 'Perdidos' },
  { id: 'mall', label: 'Centro Comercial' },
  { id: 'farmacias_turno', label: 'Farmacias' },
  { id: 'directorio', label: 'Directorio' },
  { id: 'bolsa', label: 'Bolsa' },
];

function normalizeCategoryKey(raw: string): string {
  const clean = (raw || '').toLowerCase().trim();
  if (clean === 'compra / venta' || clean === 'compra/venta' || clean === 'compra y venta') {
    return 'compra_venta';
  }
  return clean;
}

export const MarketplaceView: React.FC<MarketplaceViewProps> = ({
  title,
  subtitle,
  posts,
  initialCategory = 'all',
  initialQuery = '',
  favorites,
  postRatings = {},
  postViewCounts = {},
  isGuest,
  currentUserId,
  onToggleFavorite,
  onSelectPost,
  onPublishClick,
  onOpenPrivateMessage,
}) => {
  const [category, setCategory] = useState(initialCategory);
  const [query, setQuery] = useState(initialQuery);
  const [zoneFilter, setZoneFilter] = useState('all');

  useEffect(() => {
    setCategory(initialCategory);
  }, [initialCategory]);

  useEffect(() => {
    setQuery(initialQuery);
  }, [initialQuery]);

  const filteredPosts = useMemo(() => {
    return posts.filter((p) => {
      const cat = normalizeCategoryKey(p.category);
      if (['bolsa_inbox', 'cinehoy', 'tocadisco', 'cinehoy_pedidos', 'mototaxi', 'carrera_completada', 'venta_registrada', 'encuesta', 'envivo_evento'].includes(cat) && category !== cat) {
        return false;
      }
      if (category === 'compra') {
        if (p.meta.intent !== 'compra') return false;
      } else if (category === 'venta') {
        if (p.meta.intent === 'compra') return false;
      } else if (category !== 'all') {
        if (cat !== normalizeCategoryKey(category)) return false;
      }

      if (zoneFilter !== 'all' && p.zone !== zoneFilter) return false;

      if (query.trim()) {
        const q = query.trim().toLowerCase();
        const hay = `${p.title} ${p.cleanDescription} ${p.zone} ${p.category}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [posts, category, query, zoneFilter]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {title}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">{subtitle}</p>
        </div>

        {!isGuest && (
          <button
            type="button"
            onClick={onPublishClick}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Publicar anuncio</span>
          </button>
        )}
      </div>

      {/* Filter Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {FILTER_TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setCategory(tab.id)}
            className={`min-h-[40px] px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              category === tab.id
                ? 'bg-[#16b84e] text-white shadow-sm'
                : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#16b84e]/50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Search & Zone Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-2 relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar productos, servicios, veredas..."
            className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] text-sm"
          />
        </div>
        <select
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value)}
          className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#161f27] text-sm"
        >
          <option value="all">Todas las zonas de La Cruz</option>
          {LA_CRUZ_ZONES.map((z) => (
            <option key={z} value={z}>
              {z}
            </option>
          ))}
        </select>
      </div>

      {/* Results */}
      {filteredPosts.length === 0 ? (
        <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center">
          <p className="font-display font-bold text-base text-slate-800 dark:text-slate-200">
            No encontramos anuncios con ese filtro
          </p>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Prueba otra categoría o publica lo que necesitas en La Cruz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredPosts.map((post) => {
            const thumb = post.meta.bannerImage || post.meta.images?.[0];
            const imgCount = post.meta.images?.length || 0;
            const isFav = favorites.includes(post.id);
            return (
              <div
                key={post.id}
                className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60 overflow-hidden shadow-sm transition-all flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectPost(post)}
                  className="text-left flex-1 flex flex-col cursor-pointer"
                >
                  <div className="relative h-44 w-full bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-emerald-950/40 dark:to-slate-900 overflow-hidden flex items-center justify-center">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-slate-400">
                        <Tag className="w-7 h-7 text-[#16b84e]" />
                        <span className="text-xs font-medium">
                          {CATEGORY_LABELS[post.category] || post.category}
                        </span>
                      </div>
                    )}
                    {imgCount > 1 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded-lg bg-black/70 text-white text-[11px] font-bold inline-flex items-center gap-1 tabular-nums">
                        <Camera className="w-3 h-3" />
                        {imgCount}
                      </span>
                    )}
                    {post.category === 'inmuebles' && (post.meta.propertyMode || post.meta.specs?.['Modalidad']) && (
                      <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-lg bg-[#16b84e] text-white text-[10px] font-extrabold uppercase tracking-wide shadow-sm">
                        {post.meta.specs?.['Modalidad'] || post.meta.propertyMode}
                      </span>
                    )}
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-2">
                    <div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 min-w-0">
                        <span className="truncate">
                          {CATEGORY_LABELS[post.category] || post.category}
                          {post.meta.intent === 'compra' ? ' · Busco' : ''}
                        </span>
                        {post.meta.authorName && (
                          <span className="inline-flex items-center gap-1.5 shrink-0 max-w-[55%]">
                            <span>·</span>
                            {post.meta.authorAvatar && (
                              <img
                                src={post.meta.authorAvatar}
                                alt={post.meta.authorName}
                                referrerPolicy="no-referrer"
                                className="w-5 h-5 rounded-full object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                              />
                            )}
                            <span className="truncate font-medium text-slate-600 dark:text-slate-300">
                              {post.meta.authorName}
                            </span>
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 font-display font-bold text-base text-slate-900 dark:text-white line-clamp-2">
                        {post.title}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                        {post.cleanDescription}
                      </p>
                    </div>
                  </div>
                </button>

                <div className="px-4 pb-4 pt-2 flex items-center justify-between gap-2 border-t border-slate-100 dark:border-slate-800/80">
                  <div className="min-w-0">
                    {post.category !== 'eventos' && (
                      <div className="flex items-center gap-2">
                        {isGuest ? (
                          <p className="text-xs font-semibold text-amber-700 dark:text-[#ffd62e]">
                            Inicia sesión para ver valor
                          </p>
                        ) : (
                          <>
                            <p className="font-display font-extrabold text-base text-[#16b84e] tabular-nums">
                              {formatCOP(post.price)}
                            </p>
                            {(post.meta.paymentMethods?.nequiNumber ||
                              post.meta.paymentMethods?.bankAccountNumber) && (
                              <span
                                title="Acepta transferencia Nequi o Banco"
                                className="inline-flex items-center gap-1 text-[10px] font-bold text-[#117a36] dark:text-[#16b84e]"
                              >
                                <Smartphone className="w-3 h-3" />
                                <span>Nequi</span>
                              </span>
                            )}
                          </>
                        )}
                      </div>
                    )}
                    <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                      <span className="inline-flex items-center gap-1 truncate max-w-[130px]">
                        <MapPin className="w-3 h-3 shrink-0" />
                        <span className="truncate">{post.zone}</span>
                      </span>
                      {postRatings[post.id] && (
                        <StarRatingDisplay
                          average={postRatings[post.id].avg}
                          count={postRatings[post.id].count}
                        />
                      )}
                      <span className="inline-flex items-center gap-1 text-[11px] text-slate-500 dark:text-slate-400 tabular-nums ml-auto">
                        <Eye className="w-3 h-3 text-[#16b84e]" />
                        {postViewCounts[post.id] || 0}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 dark:text-slate-500 tabular-nums mt-0.5">
                      Publicado el{' '}
                      {new Date(post.created_at).toLocaleDateString('es-CO', {
                        day: '2-digit',
                        month: 'short',
                        year: 'numeric',
                      })}
                    </p>
                  </div>

                  {!isGuest && (
                    <button
                      type="button"
                      onClick={() => onToggleFavorite(post.id)}
                      aria-label="Favorito"
                      className={`min-h-[40px] min-w-[40px] rounded-xl flex items-center justify-center border transition-colors cursor-pointer ${
                        isFav
                          ? 'bg-amber-50 border-amber-200 text-[#ffd62e] dark:bg-amber-950/40 dark:border-amber-800'
                          : 'border-slate-200 dark:border-slate-700 text-slate-400 hover:text-[#ffd62e]'
                      }`}
                    >
                      <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                    </button>
                  )}
                </div>

                {!isGuest && (post.contact || (post.owner_id && post.owner_id !== currentUserId)) && (
                  <div className="px-4 pb-3.5 grid grid-cols-2 gap-2">
                    {post.contact && (
                      <a
                        href={`https://wa.me/57${post.contact.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(
                          `Hola, vi tu anuncio "${post.title}" en Vértice Vivo`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[34px] px-2.5 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/35 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-emerald-300 text-[11px] font-bold inline-flex items-center justify-center gap-1"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp</span>
                      </a>
                    )}
                    {post.owner_id && post.owner_id !== currentUserId && onOpenPrivateMessage && (
                      <button
                        type="button"
                        onClick={() =>
                          onOpenPrivateMessage({
                            userId: post.owner_id!,
                            name: post.meta.authorName || 'Anunciante',
                            avatar: post.meta.authorAvatar || null,
                            postId: post.id,
                            postTitle: post.title,
                          })
                        }
                        className={`min-h-[34px] px-2.5 py-1.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-bold inline-flex items-center justify-center gap-1 cursor-pointer ${
                          !post.contact ? 'col-span-2' : ''
                        }`}
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>Mensaje privado</span>
                      </button>
                    )}
                  </div>
                )}
                {typeof post.meta.storeLat === 'number' && typeof post.meta.storeLng === 'number' && (
                  <div className="px-4 pb-3.5">
                    <a
                      href={`https://www.google.com/maps?q=${post.meta.storeLat},${post.meta.storeLng}`}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full min-h-[34px] px-2.5 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/35 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 text-[11px] font-bold inline-flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Abrir en Google Maps</span>
                    </a>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
