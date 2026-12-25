import React, { useMemo, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Mail,
  MapPin,
  MessageCircle,
  PawPrint,
  Plus,
  Search,
  Syringe,
  X,
} from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { ParsedPost, ProfileRecord } from '../types';

interface PetAdoptionViewProps {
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

function buildWaLink(phone: string | null | undefined, text: string): string | null {
  const digits = (phone || '').replace(/\D/g, '');
  if (!digits) return null;
  const normalized = digits.length === 10 ? `57${digits}` : digits;
  return `https://wa.me/${normalized}?text=${encodeURIComponent(text)}`;
}

export const PetAdoptionView: React.FC<PetAdoptionViewProps> = ({
  posts,
  currentUserId,
  profile,
  isGuest,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
  onOpenPrivateMessage,
}) => {
  const [animalFilter, setAnimalFilter] = useState<'all' | 'Perro' | 'Gato' | 'Otro'>('all');
  const [query, setQuery] = useState('');
  const [showForm, setShowForm] = useState(false);

  // Publish form fields
  const [animal, setAnimal] = useState<'Perro' | 'Gato' | 'Otro'>('Perro');
  const [otherSpecies, setOtherSpecies] = useState('');
  const [petName, setPetName] = useState('');
  const [breed, setBreed] = useState('');
  const [color, setColor] = useState('');
  const [ageYears, setAgeYears] = useState('');
  const [vaccinated, setVaccinated] = useState<boolean>(true);
  const [zone, setZone] = useState(profile?.zone || LA_CRUZ_ZONES[0]);
  const [phone, setPhone] = useState(profile?.phone || '');
  const [description, setDescription] = useState('');
  const [images, setImages] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; isError?: boolean } | null>(null);

  const petPosts = useMemo(() => {
    const q = query.trim().toLowerCase();
    return posts.filter((p) => {
      if (p.category !== 'mascotas') return false;
      const info = p.meta.petInfo;
      if (animalFilter !== 'all' && info?.animal !== animalFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.cleanDescription.toLowerCase().includes(q) ||
        (info?.petName || '').toLowerCase().includes(q) ||
        (info?.species || '').toLowerCase().includes(q) ||
        (info?.breed || '').toLowerCase().includes(q) ||
        (info?.color || '').toLowerCase().includes(q) ||
        p.zone.toLowerCase().includes(q)
      );
    });
  }, [posts, animalFilter, query]);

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
      setNotice({ text: 'Máximo 4 fotos por mascota.', isError: true });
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
    if (!petName.trim() || !breed.trim() || !color.trim()) {
      setNotice({ text: 'Completa nombre, raza y color de la mascota.', isError: true });
      return;
    }

    const labelAnimal = animal === 'Otro' && otherSpecies.trim() ? otherSpecies.trim() : animal;
    setSaving(true);
    setNotice(null);
    const encoded = encodePostDescription(
      description.trim() || `${labelAnimal} en adopción responsable en ${zone}.`,
      {
        images,
        authorName: profile?.display_name || 'Vecino de La Cruz',
        authorAvatar: profile?.avatar_url || undefined,
        petInfo: {
          animal,
          species: animal === 'Otro' ? labelAnimal : undefined,
          petName: petName.trim(),
          breed: breed.trim(),
          color: color.trim(),
          ageYears: ageYears.trim() || 'Por confirmar',
          vaccinated,
        },
      }
    );

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'mascotas',
      title: `${labelAnimal} en adopción: ${petName.trim()} (${breed.trim()})`,
      description: encoded,
      price: 'Adopción responsable',
      contact: phone.trim() || profile?.phone || null,
      zone,
    });

    setSaving(false);
    if (error) {
      setNotice({ text: `No se pudo publicar: ${error.message}`, isError: true });
      return;
    }

    setPetName('');
    setOtherSpecies('');
    setBreed('');
    setColor('');
    setAgeYears('');
    setDescription('');
    setImages([]);
    setShowForm(false);
    setNotice({ text: '¡Mascota publicada en adopción! Gracias por ayudar.' });
    onRefreshPosts();
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="rounded-3xl bg-gradient-to-r from-[#0d3b20] via-[#136936] to-[#16b84e] text-white p-5 sm:p-6 shadow-md flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e] flex items-center gap-1.5">
            <PawPrint className="w-4 h-4" />
            <span>Comunidad solidaria · La Cruz</span>
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold">
            Adopción de Mascotas
          </h1>
          <p className="text-xs sm:text-sm text-emerald-50/90 max-w-xl">
            Perros, gatos y otros animales (aves, cerdos, conejos, etc.) buscando hogar responsable en nuestro municipio. Publica hasta 4 fotos y contacta por WhatsApp o bandeja privada.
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
          <span>{showForm ? 'Cerrar formulario' : 'Publicar mascota'}</span>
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

      {/* Publish Form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <h2 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <PawPrint className="w-5 h-5 text-[#16b84e]" />
            <span>Datos de la mascota en adopción</span>
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Animal
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(['Perro', 'Gato', 'Otro'] as const).map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setAnimal(opt)}
                    className={`min-h-[42px] rounded-xl font-bold text-xs border cursor-pointer ${
                      animal === opt
                        ? 'bg-[#16b84e] border-[#16b84e] text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
              {animal === 'Otro' && (
                <input
                  type="text"
                  value={otherSpecies}
                  onChange={(e) => setOtherSpecies(e.target.value)}
                  placeholder="¿Qué animal? Ej: Ave, cerdo, conejo"
                  className="mt-2 w-full min-h-[40px] px-3 rounded-xl border border-emerald-400 dark:border-emerald-700 bg-white dark:bg-slate-900 text-xs"
                />
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Nombre de la mascota *
              </label>
              <input
                type="text"
                required
                value={petName}
                onChange={(e) => setPetName(e.target.value)}
                placeholder="Ej: Luna, Rocky, Michi"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Raza *
              </label>
              <input
                type="text"
                required
                value={breed}
                onChange={(e) => setBreed(e.target.value)}
                placeholder="Ej: Criollo, Labrador, Siamés"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Color *
              </label>
              <input
                type="text"
                required
                value={color}
                onChange={(e) => setColor(e.target.value)}
                placeholder="Ej: Negro con blanco"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Edad (años o meses)
              </label>
              <input
                type="text"
                value={ageYears}
                onChange={(e) => setAgeYears(e.target.value)}
                placeholder="Ej: 1 año / 6 meses"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                ¿Está vacunado?
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { val: true, label: 'Sí, vacunado' },
                  { val: false, label: 'No / pendiente' },
                ].map((opt) => (
                  <button
                    key={String(opt.val)}
                    type="button"
                    onClick={() => setVaccinated(opt.val)}
                    className={`min-h-[42px] rounded-xl font-bold text-xs border cursor-pointer ${
                      vaccinated === opt.val
                        ? 'bg-[#16b84e] border-[#16b84e] text-white'
                        : 'bg-slate-50 dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
                Barrio o vereda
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
                WhatsApp de contacto
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Número celular (10 dígitos)"
                className="w-full min-h-[42px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-600 dark:text-slate-300 mb-1">
              Historia, carácter y cuidados
            </label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Cuéntanos cómo es su carácter, si convive bien con niños u otras mascotas..."
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          {/* Up to 4 Photos */}
          <div className="space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                Fotos de la mascota ({images.length}/4)
              </span>
              {images.length < 4 && (
                <label className="min-h-[38px] px-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-300 dark:border-emerald-700 text-[#117a36] dark:text-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer">
                  <Camera className="w-4 h-4" />
                  <span>{uploading ? 'Subiendo...' : 'Agregar fotos'}</span>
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
                    <img src={url} alt={`Foto ${idx + 1}`} className="w-full h-full object-cover" />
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
            {saving ? 'Publicando...' : 'Publicar en adopción'}
          </button>
        </form>
      )}

      {/* Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: 'all', label: 'Todos' },
              { id: 'Perro', label: 'Perros' },
              { id: 'Gato', label: 'Gatos' },
              { id: 'Otro', label: 'Otros' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setAnimalFilter(f.id)}
              className={`min-h-[38px] px-4 rounded-xl text-xs font-bold cursor-pointer ${
                animalFilter === f.id
                  ? 'bg-[#16b84e] text-white'
                  : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="relative w-full sm:w-64">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar raza, nombre o color..."
            className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161f27] text-xs"
          />
        </div>
      </div>

      {/* Pet Cards */}
      {petPosts.length === 0 ? (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-2">
          <PawPrint className="w-10 h-10 text-[#16b84e] mx-auto" />
          <p className="font-display font-bold text-base text-slate-900 dark:text-white">
            Aún no hay mascotas publicadas en esta categoría
          </p>
          <p className="text-xs text-slate-500">
            Sé el primero en ayudar a un perro o gato a encontrar una familia en La Cruz.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {petPosts.map((post) => {
            const info = post.meta.petInfo;
            const imgs = post.meta.images || [];
            const wa = buildWaLink(
              post.contact,
              `Hola, vi a ${info?.petName || post.title} en Adopción de Mascotas (Vértice Vivo) y me gustaría adoptarlo.`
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
                        alt={info?.petName || post.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center text-slate-400">
                        <PawPrint className="w-12 h-12" />
                      </div>
                    )}
                    <span className="absolute top-2.5 left-2.5 px-2.5 py-1 rounded-lg bg-[#0d3b20]/90 text-[#ffd62e] text-[11px] font-extrabold">
                      {info?.animal === 'Otro' && info?.species
                        ? info.species
                        : info?.animal || 'Mascota'}
                    </span>
                    {imgs.length > 1 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/65 text-white text-[10px] font-bold">
                        {imgs.length} fotos
                      </span>
                    )}
                  </div>

                  <div className="p-4 space-y-2 flex-1">
                    <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white line-clamp-1">
                      {info?.petName || post.title}
                    </h3>
                    <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-slate-300">
                      <p><span className="font-bold">Raza:</span> {info?.breed || '—'}</p>
                      <p><span className="font-bold">Color:</span> {info?.color || '—'}</p>
                      <p><span className="font-bold">Edad:</span> {info?.ageYears || '—'}</p>
                      <p className="inline-flex items-center gap-1 font-semibold">
                        {info?.vaccinated ? (
                          <>
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#16b84e]" />
                            <span>Vacunado</span>
                          </>
                        ) : (
                          <>
                            <Syringe className="w-3.5 h-3.5 text-amber-500" />
                            <span>Sin vacuna</span>
                          </>
                        )}
                      </p>
                    </div>
                    <p className="text-xs text-slate-500 line-clamp-2">{post.cleanDescription}</p>
                    <p className="text-[11px] text-slate-500 inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#16b84e]" />
                      <span>{post.zone}</span>
                    </p>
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
