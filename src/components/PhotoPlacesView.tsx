import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Heart,
  Image as ImageIcon,
  MapPin,
  MessageSquare,
  Mountain,
  Plus,
  Smartphone,
  Sun,
  User,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { ParsedPost, ProfileRecord } from '../types';
import { StarRatingDisplay } from './StarRating';

interface PhotoPlacesViewProps {
  posts: ParsedPost[];
  myPosts: ParsedPost[];
  currentUserId: string | null;
  profile: ProfileRecord | null;
  favorites: string[];
  postRatings: Record<string, { avg: number; count: number }>;
  isGuest: boolean;
  onToggleFavorite: (postId: string) => void;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
}

const PHOTO_CATEGORIES = [
  { id: 'all', label: 'Todos' },
  { id: 'Lugares turísticos', label: 'Lugares turísticos' },
  { id: 'Paisajes', label: 'Paisajes' },
  { id: 'Ocasos', label: 'Ocasos' },
  { id: 'Montañas', label: 'Montañas' },
] as const;

function detectPhoneHint(): string {
  if (typeof navigator === 'undefined') return '';
  const ua = navigator.userAgent || '';
  if (/iPhone/i.test(ua)) return 'iPhone';
  if (/SM-[A-Z0-9]+/i.test(ua)) {
    const m = ua.match(/SM-[A-Z0-9]+/i);
    return m ? `Samsung ${m[0]}` : 'Samsung Galaxy';
  }
  if (/Xiaomi|Redmi|POCO/i.test(ua)) return 'Xiaomi / Redmi';
  if (/moto|Motorola/i.test(ua)) return 'Motorola';
  if (/Android/i.test(ua)) return 'Celular Android';
  return '';
}

function getTodayDate(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function getCurrentTime(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const PhotoPlacesView: React.FC<PhotoPlacesViewProps> = ({
  posts,
  myPosts,
  currentUserId,
  profile,
  favorites,
  postRatings,
  isGuest,
  onToggleFavorite,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'public' | 'my_gallery'>('public');
  const [showUploadForm, setShowUploadForm] = useState(false);

  const [photoTitle, setPhotoTitle] = useState('');
  const [photoSubCat, setPhotoSubCat] = useState<string>('Lugares turísticos');
  const [photoDate, setPhotoDate] = useState<string>(getTodayDate);
  const [photoTime, setPhotoTime] = useState<string>(getCurrentTime);
  const [phoneModel, setPhoneModel] = useState<string>(detectPhoneHint);
  const [zone, setZone] = useState<string>(profile?.zone || LA_CRUZ_ZONES[0]);
  const [exactLocation, setExactLocation] = useState('');
  const [photographer, setPhotographer] = useState<string>(profile?.display_name || '');
  const [caption, setCaption] = useState('');

  const [photoUrl, setPhotoUrl] = useState('');
  const [uploadingImage, setUploadingImage] = useState(false);
  const [savingPost, setSavingPost] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const FIVE_DAYS_MS = 5 * 24 * 60 * 60 * 1000;

  const galleryPosts = useMemo(() => {
    const merged = new Map<string, ParsedPost>();
    posts
      .filter((p) => p.category === 'lugares')
      .forEach((p) => merged.set(p.id, p));
    myPosts
      .filter((p) => p.category === 'lugares')
      .forEach((p) => {
        if (!merged.has(p.id)) merged.set(p.id, p);
      });

    const now = Date.now();
    const list = Array.from(merged.values())
      .filter((p) => {
        if (viewMode === 'my_gallery') {
          return Boolean(currentUserId && p.owner_id === currentUserId);
        }
        // Public gallery photos stay visible for 5 days, then remain only in author's personal gallery
        const ageMs = now - new Date(p.created_at).getTime();
        return ageMs <= FIVE_DAYS_MS;
      })
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime());

    if (selectedCategory === 'all') return list;
    return list.filter((p) => p.meta.specs?.['Categoría'] === selectedCategory);
  }, [posts, myPosts, selectedCategory, viewMode, currentUserId]);

  const myGalleryCount = useMemo(() => {
    if (!currentUserId) return 0;
    const ids = new Set<string>();
    posts.forEach((p) => {
      if (p.category === 'lugares' && p.owner_id === currentUserId) ids.add(p.id);
    });
    myPosts.forEach((p) => {
      if (p.category === 'lugares' && p.owner_id === currentUserId) ids.add(p.id);
    });
    return ids.size;
  }, [posts, myPosts, currentUserId]);

  const handleOpenUpload = () => {
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setPhotoDate(getTodayDate());
    setPhotoTime(getCurrentTime());
    if (!photographer && profile?.display_name) {
      setPhotographer(profile.display_name);
    }
    setShowUploadForm((prev) => !prev);
  };

  const handleFilePick = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setUploadingImage(true);
    const { url, error } = await uploadMediaFile(file, 'posts', currentUserId);
    setUploadingImage(false);
    if (error || !url) {
      setErrorMsg(error || 'No se pudo subir la foto.');
      return;
    }
    setPhotoUrl(url);
  };

  const handleSubmitPhoto = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    setErrorMsg(null);
    setFeedback(null);

    if (!photoUrl) {
      setErrorMsg('Toma o selecciona una foto primero.');
      return;
    }
    if (!photoTitle.trim()) {
      setErrorMsg('Escribe el nombre de la foto o lugar.');
      return;
    }

    const locationText = exactLocation.trim() ? `${exactLocation.trim()} (${zone})` : zone;
    const specs: Record<string, string> = {
      Categoría: photoSubCat,
      Fecha: photoDate || getTodayDate(),
      Hora: photoTime || getCurrentTime(),
      Celular: phoneModel.trim() || 'Cámara celular',
      Locación: locationText,
      Fotógrafo: photographer.trim() || profile?.display_name || 'Vecino de La Cruz',
    };

    const encodedDescription = encodePostDescription(
      caption.trim() || `Fotografía capturada en ${locationText}.`,
      {
        images: [photoUrl],
        imageLabels: [photoSubCat],
        specs,
        authorName: profile?.display_name || photographer.trim() || 'Fotógrafo de La Cruz',
        authorAvatar: profile?.avatar_url || undefined,
      }
    );

    setSavingPost(true);
    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'lugares',
      title: photoTitle.trim().slice(0, 120),
      description: encodedDescription,
      price: null,
      contact: profile?.phone || null,
      zone,
    });
    setSavingPost(false);

    if (error) {
      setErrorMsg(`No se pudo publicar la foto: ${error.message}`);
      return;
    }

    setFeedback(
      '¡Foto publicada! Ya aparece en la galería de Mejores Lugares de La Cruz.'
    );
    setPhotoTitle('');
    setExactLocation('');
    setCaption('');
    setPhotoUrl('');
    setShowUploadForm(false);
    onRefreshPosts();
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5 text-balance">
            <Mountain className="w-7 h-7 text-[#16b84e] shrink-0" />
            <span>Mejores Lugares y Fotos de La Cruz</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Las mejores fotos se destacan públicamente por <b>5 días</b> y quedan guardadas para siempre en <b>tu galería personal</b>.
          </p>
        </div>

        {!isGuest && (
          <button
            type="button"
            onClick={handleOpenUpload}
            className="min-h-[46px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs sm:text-sm inline-flex items-center justify-center gap-2 whitespace-nowrap shrink-0 shadow-sm cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <span>{showUploadForm ? 'cerrar cámara' : 'tomar o subir foto'}</span>
          </button>
        )}
      </div>

      {feedback && (
        <div className="p-4 rounded-2xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
          <CheckCircle2 className="w-5 h-5 text-[#16b84e] shrink-0" />
          <span>{feedback}</span>
        </div>
      )}

      {/* Camera Capture & Photo Metadata Form */}
      {showUploadForm && (
        <form
          onSubmit={handleSubmitPhoto}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-5 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Nueva fotografía de La Cruz
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Usa la cámara de tu celular o elige una foto y completa los datos del disparo.
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-xs text-amber-700 dark:text-amber-300">
              {errorMsg}
            </div>
          )}

          {/* Camera / Gallery Pickers + Preview */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
            <div className="md:col-span-5">
              <div className="h-52 rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex flex-col items-center justify-center text-slate-400">
                {photoUrl ? (
                  <img
                    src={photoUrl}
                    alt={photoTitle || 'Vista previa'}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="text-center px-4 space-y-1.5">
                    <Sun className="w-8 h-8 text-[#ffd62e] mx-auto" />
                    <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
                      {uploadingImage ? 'Subiendo fotografía...' : 'Aquí verás tu fotografía'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="md:col-span-7 space-y-3">
              <div className="flex flex-wrap gap-2.5">
                <label className="min-h-[46px] px-4 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>{uploadingImage ? 'subiendo...' : 'tomar foto con cámara'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    disabled={uploadingImage}
                    onChange={handleFilePick}
                    className="hidden"
                  />
                </label>

                <label className="min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#16b84e] text-xs font-bold inline-flex items-center gap-2 cursor-pointer">
                  <ImageIcon className="w-4 h-4 text-[#16b84e]" />
                  <span>elegir de galería</span>
                  <input
                    type="file"
                    accept="image/*"
                    disabled={uploadingImage}
                    onChange={handleFilePick}
                    className="hidden"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Nombre de la foto / lugar *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={photoTitle}
                    onChange={(e) => setPhotoTitle(e.target.value)}
                    placeholder="Ej: Ocaso en el Cerro La Cruz"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Tipo de lugar *
                  </label>
                  <select
                    value={photoSubCat}
                    onChange={(e) => setPhotoSubCat(e.target.value)}
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  >
                    <option value="Lugares turísticos">Lugares turísticos</option>
                    <option value="Paisajes">Paisajes</option>
                    <option value="Ocasos">Ocasos</option>
                    <option value="Montañas">Montañas</option>
                  </select>
                </div>
              </div>
            </div>
          </div>

          {/* Shot EXIF-like details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Fecha *
              </label>
              <input
                type="date"
                required
                value={photoDate}
                onChange={(e) => setPhotoDate(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Hora *
              </label>
              <input
                type="time"
                required
                value={photoTime}
                onChange={(e) => setPhotoTime(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tipo de celular *
              </label>
              <input
                type="text"
                required
                value={phoneModel}
                onChange={(e) => setPhoneModel(e.target.value)}
                placeholder="Ej: Samsung A54 / iPhone 13 / Redmi Note"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Zona / Vereda
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                {LA_CRUZ_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Locación exacta *
              </label>
              <input
                type="text"
                required
                value={exactLocation}
                onChange={(e) => setExactLocation(e.target.value)}
                placeholder="Ej: Mirador El Calvario / Termales"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Fotógrafo *
              </label>
              <input
                type="text"
                required
                value={photographer}
                onChange={(e) => setPhotographer(e.target.value)}
                placeholder="Tu nombre como fotógrafo"
                className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
              Descripción o historia del lugar (opcional)
            </label>
            <textarea
              rows={2}
              value={caption}
              onChange={(e) => setCaption(e.target.value)}
              placeholder="Cómo llegar, qué hora recomiendas o qué hace especial este lugar..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <div className="flex flex-wrap items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowUploadForm(false)}
              className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
            >
              cancelar
            </button>
            <button
              type="submit"
              disabled={savingPost || uploadingImage}
              className="min-h-[44px] px-6 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer"
            >
              {savingPost ? 'publicando...' : 'publicar foto del lugar'}
            </button>
          </div>
        </form>
      )}

      {/* Mode Tabs: Public 5-day Gallery vs Personal Permanent Gallery */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setViewMode('public')}
          className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-extrabold border inline-flex items-center gap-2 cursor-pointer ${
            viewMode === 'public'
              ? 'bg-[#16b84e] text-white border-[#16b84e]'
              : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <Mountain className="w-4 h-4" />
          <span>Mejores fotos (últimos 5 días)</span>
        </button>
        <button
          type="button"
          onClick={() => {
            if (!currentUserId || isGuest) {
              onRequireAuth();
              return;
            }
            setViewMode('my_gallery');
          }}
          className={`min-h-[42px] px-4 py-2 rounded-2xl text-xs font-extrabold border inline-flex items-center gap-2 cursor-pointer ${
            viewMode === 'my_gallery'
              ? 'bg-[#ffd62e] text-slate-950 border-[#ffd62e]'
              : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
          }`}
        >
          <ImageIcon className="w-4 h-4" />
          <span>Mi galería personal ({myGalleryCount})</span>
        </button>
      </div>

      {/* Filter Bar */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {PHOTO_CATEGORIES.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`min-h-[40px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#16b84e] text-white'
                : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300 hover:border-[#16b84e]/50'
            }`}
          >
            {cat.label}
          </button>
        ))}
      </div>

      {/* Photography Grid */}
      {galleryPosts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-8 text-center space-y-3">
          <Camera className="w-10 h-10 text-[#16b84e] mx-auto" />
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Aún no hay fotos en esta categoría
          </h2>
          <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
            Sé el primero en capturar paisajes, ocasos, montañas o miradores de La Cruz con tu celular.
          </p>
          <button
            type="button"
            onClick={handleOpenUpload}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>subir primera foto</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {galleryPosts.map((post) => {
            const thumb = post.meta.images?.[0];
            const isFav = favorites.includes(post.id);
            const rating = postRatings[post.id];
            const specs = post.meta.specs || {};
            const subCat = specs['Categoría'] || 'Lugar de La Cruz';
            const shotDate = specs['Fecha'] || new Date(post.created_at).toLocaleDateString('es-CO');
            const shotTime = specs['Hora'] || '';
            const phone = specs['Celular'] || '';
            const location = specs['Locación'] || post.zone;
            const author = specs['Fotógrafo'] || post.meta.authorName || 'Fotógrafo local';

            return (
              <article
                key={post.id}
                className="relative rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60 overflow-hidden shadow-sm transition-all flex flex-col"
              >
                {!isGuest && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onToggleFavorite(post.id);
                    }}
                    aria-label={isFav ? 'Quitar de favoritos' : 'Guardar foto en favoritos'}
                    className={`absolute top-3 right-3 z-10 w-9 h-9 rounded-full flex items-center justify-center shadow cursor-pointer ${
                      isFav
                        ? 'bg-[#ffd62e] text-slate-950'
                        : 'bg-white/90 dark:bg-slate-900/90 text-slate-600 dark:text-slate-300 hover:text-[#ffd62e]'
                    }`}
                  >
                    <Heart className={`w-4 h-4 ${isFav ? 'fill-current' : ''}`} />
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onSelectPost(post)}
                  className="text-left flex-1 flex flex-col cursor-pointer"
                >
                  <div className="relative aspect-[4/3] w-full bg-gradient-to-br from-emerald-50 to-slate-100 dark:from-emerald-950/40 dark:to-slate-900 overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-slate-400">
                        <Mountain className="w-8 h-8 text-[#16b84e]" />
                        <span className="text-xs font-medium">{subCat}</span>
                      </div>
                    )}
                    <div
                      className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/75 to-transparent pointer-events-none"
                      aria-hidden="true"
                    />
                    <div className="absolute bottom-2.5 left-3 right-3 flex items-center justify-between gap-2 text-xs text-white font-semibold">
                      <span className="truncate">{subCat}</span>
                      {(() => {
                        const ageMs = Date.now() - new Date(post.created_at).getTime();
                        const daysLeft = Math.ceil((FIVE_DAYS_MS - ageMs) / (24 * 60 * 60 * 1000));
                        if (post.status === 'pending') {
                          return <span className="text-[11px] text-[#ffd62e] shrink-0">Pendiente</span>;
                        }
                        if (daysLeft <= 0) {
                          return <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/60 text-amber-300 shrink-0">Solo en tu galería</span>;
                        }
                        return (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-black/60 text-emerald-300 shrink-0">
                            {daysLeft}d pública
                          </span>
                        );
                      })()}
                    </div>
                  </div>

                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <h2 className="font-display font-extrabold text-base text-slate-900 dark:text-white line-clamp-2">
                        {post.title}
                      </h2>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1 text-slate-700 dark:text-slate-300 font-medium">
                          <MapPin className="w-3.5 h-3.5 text-[#16b84e] shrink-0" />
                          <span className="truncate max-w-[180px]">{location}</span>
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Clock className="w-3.5 h-3.5 shrink-0" />
                          {shotDate}
                          {shotTime ? ` ${shotTime}` : ''}
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
                        <span className="inline-flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                          {post.meta.authorAvatar ? (
                            <img
                              src={post.meta.authorAvatar}
                              alt={`Foto de ${author}`}
                              referrerPolicy="no-referrer"
                              className="w-7 h-7 rounded-full object-cover border border-[#16b84e]/60 shrink-0"
                            />
                          ) : (
                            <span className="w-7 h-7 rounded-full bg-emerald-50 dark:bg-emerald-950/60 border border-[#16b84e]/40 flex items-center justify-center shrink-0">
                              <User className="w-3.5 h-3.5 text-[#16b84e]" />
                            </span>
                          )}
                          <span>{author}</span>
                        </span>
                        {phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1">
                              <Smartphone className="w-3.5 h-3.5 shrink-0" />
                              <span>{phone}</span>
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2">
                      <StarRatingDisplay
                        average={rating?.avg || 0}
                        count={rating?.count || 0}
                        size="sm"
                      />
                      <span className="inline-flex items-center gap-1 text-xs font-bold text-[#16b84e]">
                        <MessageSquare className="w-3.5 h-3.5" />
                        <span>calificar y comentar</span>
                      </span>
                    </div>
                  </div>
                </button>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
