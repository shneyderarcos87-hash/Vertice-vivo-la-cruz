import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Camera,
  Mail,
  MapPin,
  MessageCircle,
  PackageSearch,
  Phone,
  Plus,
  Ruler,
  Search,
  X,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { ParsedPost, ProfileRecord } from '../types';

interface LostFoundViewProps {
  posts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
  onOpenPrivateMessage?: (target: {
    userId: string;
    name: string;
    avatar?: string | null;
    zone?: string;
  }) => void;
}

const ITEM_TYPES = [
  'Llaves',
  'Celular',
  'Billetera',
  'Documentos / Cédula',
  'Bolso / Mochila',
  'Ropa / Accesorios',
  'Otro objeto',
];

function buildWaLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.length === 10 ? `57${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const LostFoundView: React.FC<LostFoundViewProps> = ({
  posts,
  currentUserId,
  profile,
  isGuest,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
  onOpenPrivateMessage,
}) => {
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Form fields
  const [itemType, setItemType] = useState(ITEM_TYPES[0]);
  const [title, setTitle] = useState('');
  const [color, setColor] = useState('');
  const [dimensions, setDimensions] = useState('');
  const [foundDate, setFoundDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [foundPlace, setFoundPlace] = useState('');
  const [finderPhone, setFinderPhone] = useState(profile?.phone || '');
  const [zone, setZone] = useState(profile?.zone || LA_CRUZ_ZONES[0]);
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const lostPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (p.category !== 'perdidos') return false;
      const info = p.meta.lostItemInfo;
      if (typeFilter !== 'all' && info?.itemType !== typeFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.cleanDescription.toLowerCase().includes(q) ||
        (info?.itemType || '').toLowerCase().includes(q) ||
        (info?.color || '').toLowerCase().includes(q) ||
        (info?.foundPlace || '').toLowerCase().includes(q) ||
        p.zone.toLowerCase().includes(q)
      );
    });
  }, [posts, typeFilter, query]);

  const handleUploadPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    if (files.length === 0) return;
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    const remaining = Math.max(0, 4 - images.length);
    if (remaining === 0) {
      setNotice({ text: 'Máximo 4 fotos por reporte.', isError: true });
      return;
    }
    setUploading(true);
    setNotice(null);
    const uploaded: string[] = [];
    for (const file of files.slice(0, remaining)) {
      const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
      if (url) uploaded.push(url);
      else if (error) setNotice({ text: error, isError: true });
    }
    setUploading(false);
    if (uploaded.length > 0) {
      setImages((prev) => [...prev, ...uploaded].slice(0, 4));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !foundPlace.trim() || !finderPhone.trim()) {
      setNotice({
        text: 'Completa qué objeto es, lugar donde se encontró y celular de contacto.',
        isError: true,
      });
      return;
    }

    setSaving(true);
    setNotice(null);
    const encoded = encodePostDescription(
      description.trim() || `Objeto encontrado en ${foundPlace.trim()}.`,
      {
        images,
        authorName: profile?.display_name || 'Vecino de La Cruz',
        authorAvatar: profile?.avatar_url || undefined,
        lostItemInfo: {
          itemType,
          color: color.trim() || 'Por confirmar',
          dimensions: dimensions.trim() || 'Estándar',
          foundDate,
          foundPlace: foundPlace.trim(),
          finderPhone: finderPhone.trim(),
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'perdidos',
      title: `${itemType}: ${title.trim()}`,
      description: encoded,
      price: 'Encontrado / Perdido',
      contact: finderPhone.trim(),
      zone,
    });

    setSaving(false);
    if (error) {
      setNotice({ text: `No se pudo publicar: ${error.message}`, isError: true });
      return;
    }

    setTitle('');
    setColor('');
    setDimensions('');
    setFoundPlace('');
    setDescription('');
    setImages([]);
    setShowForm(false);
    setNotice({ text: '¡Objeto publicado! Esperamos que pronto vuelva a su dueño.' });
    onRefreshPosts();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#111820] via-[#1b3a28] to-[#16b84e] text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e] flex items-center gap-1.5">
            <PackageSearch className="w-4 h-4" />
            <span>Servicio comunitario · La Cruz</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Objetos Perdidos
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50/90 max-w-xl">
            Publica llaves, celulares, billeteras, documentos u otros objetos encontrados con foto, color, dimensiones, día, lugar y celular de contacto.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            if (isGuest || !currentUserId) {
              onRequireAuth();
              return;
            }
            setShowForm((v) => !v);
          }}
          className="min-h-[44px] px-5 py-2.5 rounded-2xl bg-[#ffd62e] hover:bg-[#f59e0b] text-slate-950 font-extrabold text-sm inline-flex items-center gap-2 shadow cursor-pointer"
        >
          {showForm ? <X className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
          <span>{showForm ? 'Cerrar formulario' : 'Reportar objeto'}</span>
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border ${
            notice.isError
              ? 'bg-amber-50 dark:bg-amber-950/35 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Report Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <PackageSearch className="w-5 h-5 text-[#16b84e]" />
            <span>Detalles del objeto encontrado</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Tipo de objeto
              </label>
              <select
                value={itemType}
                onChange={(e) => setItemType(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {ITEM_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Descripción corta / título *
              </label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Ej: Manojo de 3 llaves con llavero rojo"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Colores
              </label>
              <input
                type="text"
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Ej: Negro con borde azul"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Dimensiones / tamaño
              </label>
              <input
                type="text"
                value={dimensions}
                onChange={(e) => setDimensions(e.target.value)}
                placeholder="Ej: 15x8 cm / pequeño"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Día que se encontró
              </label>
              <input
                type="date"
                value={foundDate}
                onChange={(e) => setFoundDate(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Lugar donde se encontró *
              </label>
              <input
                type="text"
                required
                value={foundPlace}
                onChange={(e) => setFoundPlace(e.target.value)}
                placeholder="Ej: Parque Principal frente a la iglesia"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Barrio / vereda
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {LA_CRUZ_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Celular de contacto (WhatsApp) *
              </label>
              <input
                type="tel"
                required
                value={finderPhone}
                onChange={(e) => setFinderPhone(e.target.value)}
                placeholder="Número celular (10 dígitos)"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Características adicionales
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Marca, estado, señales particulares para identificar al verdadero dueño..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          {/* Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Fotos del objeto ({images.length}/4)
              </span>
              {images.length < 4 && (
                <label className="min-h-[38px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-[#117a36] dark:text-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>{uploading ? 'Subiendo...' : 'Subir foto'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    disabled={uploading}
                    onChange={handleUploadPhotos}
                    className="hidden"
                  />
                </label>
              )}
            </div>
            {images.length > 0 && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {images.map((url, idx) => (
                  <div key={idx} className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-slate-700 aspect-square bg-slate-100">
                    <img src={url} alt={`Objeto ${idx + 1}`} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() => setImages((prev) => prev.filter((_, i) => i !== idx))}
                      className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <button
            type="submit"
            disabled={saving || uploading}
            className="min-h-[46px] px-6 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-extrabold text-sm cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Publicando...' : 'Publicar objeto perdido'}
          </button>
        </form>
      )}

      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {['all', ...ITEM_TYPES].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTypeFilter(t)}
              className={`shrink-0 min-h-[36px] px-3 rounded-xl text-xs font-bold cursor-pointer ${
                typeFilter === t
                  ? 'bg-[#16b84e] text-white'
                  : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {t === 'all' ? 'Todos' : t}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar objeto, lugar o color..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161f27] text-xs"
          />
        </div>
      </div>

      {/* Lost Item Cards */}
      {lostPosts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <PackageSearch className="w-10 h-10 text-[#16b84e] mx-auto" />
          <p className="font-display font-bold text-base text-slate-900 dark:text-white">
            No hay objetos reportados con este filtro
          </p>
          <p className="text-xs text-slate-500">
            Si encontraste algo en La Cruz, repórtalo aquí para ayudar a encontrar a su dueño.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {lostPosts.map((post) => {
            const info = post.meta.lostItemInfo;
            const imgs = post.meta.images || [];
            const phone = info?.finderPhone || post.contact;
            const wa = buildWaLink(
              phone,
              `Hola, vi el objeto "${post.title}" en Objetos Perdidos (Vértice Vivo) y creo que es mío.`
            );
            return (
              <div
                key={post.id}
                className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm flex flex-col"
              >
                <button
                  type="button"
                  onClick={() => onSelectPost(post)}
                  className="text-left flex-1 flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-slate-900 overflow-hidden">
                    {imgs[0] ? (
                      <img
                        src={imgs[0]}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <PackageSearch className="w-12 h-12" />
                      </div>
                    )}
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#0d3b20]/90 text-[#ffd62e] text-[11px] font-extrabold">
                      {info?.itemType || 'Objeto'}
                    </span>
                  </div>

                  <div className="p-4 space-y-1.5 flex-1">
                    <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white line-clamp-1">
                      {post.title}
                    </h3>
                    <div className="space-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                      <p>
                        <span className="font-bold">Color:</span> {info?.color || '—'}
                      </p>
                      <p className="inline-flex items-center gap-1">
                        <Ruler className="w-3.5 h-3.5 text-[#16b84e]" />
                        <span><span className="font-bold">Dimensiones:</span> {info?.dimensions || '—'}</span>
                      </p>
                      <p className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5 text-[#16b84e]" />
                        <span><span className="font-bold">Encontrado el:</span> {info?.foundDate || '—'}</span>
                      </p>
                      <p className="inline-flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#ffd62e]" />
                        <span className="line-clamp-1"><span className="font-bold">Lugar:</span> {info?.foundPlace || post.zone}</span>
                      </p>
                      {phone && (
                        <p className="inline-flex items-center gap-1">
                          <Phone className="w-3.5 h-3.5 text-[#16b84e]" />
                          <span className="tabular-nums font-semibold">{phone}</span>
                        </p>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2 pt-0.5">{post.cleanDescription}</p>
                  </div>
                </button>

                <div className="px-4 pb-4 pt-1 flex items-center gap-2">
                  {wa && (
                    <a
                      href={wa}
                      target="_blank"
                      rel="noreferrer"
                      className="flex-1 min-h-[40px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center justify-center gap-1.5"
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
                          name: post.meta.authorName || 'Publicador',
                          avatar: post.meta.authorAvatar || null,
                          zone: post.zone,
                        })
                      }
                      className="flex-1 min-h-[40px] rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                    >
                      <Mail className="w-3.5 h-3.5" />
                      <span>Mensaje</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
