import React, { useEffect, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Gamepad2,
  Heart,
  KeyRound,
  Landmark,
  LogOut,
  Mail,
  MessageCircle,
  Moon,
  Music,
  PauseCircle,
  Play,
  PlayCircle,
  Plus,
  Radio,
  Shield,
  ShoppingBag,
  Smartphone,
  Sun,
  Trash2,
  TrendingUp,
  User,
  UserX,
} from 'lucide-react';
import { CATEGORY_LABELS, LA_CRUZ_ZONES, STATUS_LABELS } from '../constants/assets';
import {
  AccountLifecycleState,
  closeUserAccount,
  loadAccountStatus,
  pauseUserAccount,
  requestActivationPin,
  verifyAndConsumeActivationPin,
} from '../lib/accountControl';
import {
  CredentialRequestKind,
  submitCredentialChangeRequest,
} from '../lib/credentialRequests';
import { uploadMediaFile } from '../lib/media';
import { encodePostDescription, formatCOP, parsePriceNumber } from '../lib/postMeta';
import {
  loadLocalPersonalRocola,
  PersonalRocolaTrack,
  savePersonalRocolaToAccount,
  syncPersonalRocolaFromAccount,
} from '../lib/personalRocola';
import { supabase } from '../lib/supabase';
import { buildUserWhatsAppLink } from '../lib/whatsappLink';
import {
  DealRecord,
  FavoriteSellerItem,
  ParsedPost,
  PaymentMethodsMeta,
  PresenceStatus,
  ProfileRecord,
} from '../types';
import { PaymentTransferCard } from './PaymentTransferCard';
import { StarRatingDisplay } from './StarRating';

interface ProfileViewProps {
  currentUserId: string | null;
  userEmail: string | null;
  profile: ProfileRecord | null;
  myPosts: ParsedPost[];
  allPublishedPosts: ParsedPost[];
  favorites: string[];
  favoriteSellers?: FavoriteSellerItem[];
  savedPaymentMethods?: PaymentMethodsMeta;
  userRating?: { avg: number; count: number };
  isAdmin: boolean;
  isGuest: boolean;
  darkMode: boolean;
  presence: PresenceStatus;
  unreadMessagesCount?: number;
  onChangePresence: (p: PresenceStatus) => void;
  onToggleDark: () => void;
  onProfileUpdated: (p: ProfileRecord) => void;
  onSavePaymentMethods?: (pm: PaymentMethodsMeta) => Promise<void>;
  onRefreshPosts: () => void;
  onToggleFavorite: (postId: string) => void;
  onToggleFavoriteSeller?: (seller: FavoriteSellerItem) => void;
  onSelectPost: (post: ParsedPost) => void;
  onOpenAdmin: () => void;
  onOpenMessages?: () => void;
  onOpenGames?: () => void;
  onLogout: () => void;
  onRequireAuth: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  currentUserId,
  userEmail,
  profile,
  myPosts,
  allPublishedPosts,
  favorites,
  favoriteSellers = [],
  savedPaymentMethods,
  userRating,
  isAdmin,
  isGuest,
  darkMode,
  presence,
  unreadMessagesCount = 0,
  onChangePresence,
  onToggleDark,
  onProfileUpdated,
  onSavePaymentMethods,
  onRefreshPosts,
  onToggleFavorite,
  onToggleFavoriteSeller,
  onSelectPost,
  onOpenAdmin,
  onOpenMessages,
  onOpenGames,
  onLogout,
  onRequireAuth,
}) => {
  const [tab, setTab] = useState<'datos' | 'anuncios' | 'negocios' | 'favoritos' | 'musica'>('datos');
  const [deals, setDeals] = useState<DealRecord[]>([]);
  const [favFilter, setFavFilter] = useState<'todos' | 'empleo' | 'directorio' | 'inmueble' | 'vehiculo' | 'mall' | 'emisoras'>('todos');
  const [radioFavIds, setRadioFavIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('vv_radio_favs_v1');
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [personalTracks, setPersonalTracks] = useState<PersonalRocolaTrack[]>(() =>
    loadLocalPersonalRocola(currentUserId)
  );
  const [newTrackTitle, setNewTrackTitle] = useState('');
  const [newTrackArtist, setNewTrackArtist] = useState('');
  const [newTrackUrl, setNewTrackUrl] = useState('');
  const [activeTrackUrl, setActiveTrackUrl] = useState<string | null>(null);
  const [musicFeedback, setMusicFeedback] = useState<string | null>(null);

  const [displayName, setDisplayName] = useState(profile?.display_name || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [zone, setZone] = useState(profile?.zone || LA_CRUZ_ZONES[0]);
  const [cedula, setCedula] = useState(profile?.cedula || '');
  const [address, setAddress] = useState(profile?.address || '');
  const [age, setAge] = useState(profile?.age ? String(profile.age) : '');
  const [gender, setGender] = useState(profile?.gender || '');
  const [avatarUrl, setAvatarUrl] = useState(profile?.avatar_url || '');

  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [recordingPostId, setRecordingPostId] = useState<string | null>(null);
  const [statFeedback, setStatFeedback] = useState<string | null>(null);
  const [showCredChangeBox, setShowCredChangeBox] = useState(false);
  const [credKind, setCredKind] = useState<CredentialRequestKind>('email');
  const [credNewEmail, setCredNewEmail] = useState('');
  const [credNote, setCredNote] = useState('');
  const [credSending, setCredSending] = useState(false);

  // Payment methods (Nequi / Bank generator)
  const [nequiNumber, setNequiNumber] = useState(savedPaymentMethods?.nequiNumber || '');
  const [nequiHolder, setNequiHolder] = useState(savedPaymentMethods?.nequiHolder || '');
  const [bankName, setBankName] = useState(savedPaymentMethods?.bankName || 'Bancolombia');
  const [bankAccountType, setBankAccountType] = useState(
    savedPaymentMethods?.bankAccountType || 'Ahorros'
  );
  const [bankAccountNumber, setBankAccountNumber] = useState(
    savedPaymentMethods?.bankAccountNumber || ''
  );
  const [bankHolder, setBankHolder] = useState(savedPaymentMethods?.bankHolder || '');
  const [breBKey, setBreBKey] = useState(savedPaymentMethods?.breBKey || '');
  const [savingPayments, setSavingPayments] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<string | null>(null);
  const [waCustomNote, setWaCustomNote] = useState('Ventas, servicios y contacto directo');
  const [waCopiedMode, setWaCopiedMode] = useState<'url' | 'all' | null>(null);

  // Account lifecycle controls (Pause / Close / Activate with PIN sent to Gestor Total)
  const [accountState, setAccountState] = useState<AccountLifecycleState>('active');
  const [accountBusy, setAccountBusy] = useState(false);
  const [accountNotice, setAccountNotice] = useState<{ text: string; isError?: boolean } | null>(null);
  const [confirmModal, setConfirmModal] = useState<'pause' | 'close' | null>(null);
  const [pinInput, setPinInput] = useState('');
  const [pinSent, setPinSent] = useState(false);

  useEffect(() => {
    if (!currentUserId || isGuest) return;
    loadAccountStatus(currentUserId).then(({ state }) => setAccountState(state));
    syncPersonalRocolaFromAccount(currentUserId).then((tracks) => setPersonalTracks(tracks));
  }, [currentUserId, isGuest]);

  useEffect(() => {
    if (profile) {
      setDisplayName(profile.display_name || '');
      setPhone(profile.phone || '');
      setZone(profile.zone || LA_CRUZ_ZONES[0]);
      setCedula(profile.cedula || '');
      setAddress(profile.address || '');
      setAge(profile.age ? String(profile.age) : '');
      setGender(profile.gender || '');
      setAvatarUrl(profile.avatar_url || '');
    }
  }, [profile]);

  useEffect(() => {
    if (savedPaymentMethods) {
      setNequiNumber(savedPaymentMethods.nequiNumber || '');
      setNequiHolder(savedPaymentMethods.nequiHolder || '');
      setBankName(savedPaymentMethods.bankName || 'Bancolombia');
      setBankAccountType(savedPaymentMethods.bankAccountType || 'Ahorros');
      setBankAccountNumber(savedPaymentMethods.bankAccountNumber || '');
      setBankHolder(savedPaymentMethods.bankHolder || '');
      setBreBKey(savedPaymentMethods.breBKey || '');
    }
  }, [savedPaymentMethods]);

  useEffect(() => {
    if (!currentUserId) return;
    supabase
      .from('deals')
      .select('*')
      .neq('category', 'mensaje')
      .or(`buyer_id.eq.${currentUserId},seller_id.eq.${currentUserId}`)
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        if (data) setDeals(data as DealRecord[]);
      });
  }, [currentUserId]);

  if (!currentUserId || isGuest) {
    return (
      <div className="max-w-lg mx-auto rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center space-y-4">
        <User className="w-12 h-12 text-[#16b84e] mx-auto" />
        <h1 className="font-display text-2xl font-extrabold">Modo Invitado</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Inicia sesión con tu cuenta o Google/Gmail para gestionar tu perfil, publicaciones, favoritos y negocios.
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            type="button"
            onClick={onRequireAuth}
            className="min-h-[48px] px-6 py-3 rounded-xl bg-[#16b84e] text-white font-bold text-sm cursor-pointer"
          >
            Iniciar sesión o registrarse
          </button>
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[48px] px-5 py-3 rounded-xl border border-slate-300 dark:border-slate-700 font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4 text-[#ffd62e]" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Modo Claro' : 'Modo Oscuro'}</span>
          </button>
        </div>
      </div>
    );
  }

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingAvatar(true);
    setFeedback(null);
    const { url, error } = await uploadMediaFile(file, 'avatars', currentUserId);
    setUploadingAvatar(false);
    if (error) {
      setFeedback(`Error subiendo foto: ${error}`);
      return;
    }
    if (url) {
      setAvatarUrl(url);
      const { data } = await supabase
        .from('profiles')
        .update({ avatar_url: url })
        .eq('id', currentUserId)
        .select()
        .single();
      if (data) onProfileUpdated(data as ProfileRecord);
      setFeedback('Foto de perfil actualizada en Supabase Storage.');
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsedAge = age ? parseInt(age, 10) : null;
    if (parsedAge !== null && parsedAge < 18) {
      setFeedback('La edad debe ser de 18 años o mayor.');
      return;
    }

    setSaving(true);
    setFeedback(null);

    const payload = {
      id: currentUserId,
      display_name: displayName.trim() || 'Usuario La Cruz',
      phone: phone.trim() || null,
      zone,
      cedula: cedula.trim() || null,
      address: address.trim() || null,
      age: parsedAge,
      gender: gender || null,
      avatar_url: avatarUrl || null,
    };

    const { data, error } = await supabase
      .from('profiles')
      .upsert(payload)
      .select()
      .single();

    setSaving(false);
    if (error) {
      setFeedback(`No se pudo actualizar el perfil: ${error.message}`);
      return;
    }

    if (data) onProfileUpdated(data as ProfileRecord);
    setFeedback('Perfil guardado correctamente en Supabase.');
  };

  const handleTogglePostPause = async (post: ParsedPost) => {
    const nextStatus = post.status === 'paused' ? 'pending' : 'paused';
    const { data, error } = await supabase
      .from('posts')
      .update({ status: nextStatus })
      .eq('id', post.id)
      .select('id');
    if (error) {
      setFeedback(`No se pudo actualizar la publicación: ${error.message}`);
      return;
    }
    if (!data || data.length === 0) {
      setFeedback('Supabase no permitió modificar esta publicación (sesión o permisos RLS).');
      return;
    }
    onRefreshPosts();
  };

  const handleDeletePost = async (postId: string) => {
    const { data, error } = await supabase
      .from('posts')
      .delete()
      .eq('id', postId)
      .select('id');
    if (error) {
      setFeedback(`No se pudo eliminar la publicación: ${error.message}`);
      return;
    }
    if (!data || data.length === 0) {
      setFeedback('Supabase bloqueó la eliminación (verifica que iniciaste sesión con tu cuenta real).');
      return;
    }
    setFeedback('Publicación eliminada.');
    onRefreshPosts();
  };

  const handleSavePayments = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSavePaymentMethods) return;
    setSavingPayments(true);
    setPaymentFeedback(null);
    const payload: PaymentMethodsMeta = {
      nequiNumber: nequiNumber.trim() || undefined,
      nequiHolder: nequiHolder.trim() || displayName.trim() || undefined,
      bankName: bankAccountNumber.trim() ? bankName.trim() || 'Bancolombia' : undefined,
      bankAccountType: bankAccountNumber.trim() ? bankAccountType : undefined,
      bankAccountNumber: bankAccountNumber.trim() || undefined,
      bankHolder: bankHolder.trim() || displayName.trim() || undefined,
      breBKey: breBKey.trim() || undefined,
    };
    await onSavePaymentMethods(payload);
    setSavingPayments(false);
    setPaymentFeedback('Tarjeta Nequi y cuenta bancaria guardadas en tu cuenta Supabase.');
  };

  const draftPaymentPreview: PaymentMethodsMeta = {
    nequiNumber: nequiNumber.trim() || undefined,
    nequiHolder: nequiHolder.trim() || displayName.trim() || undefined,
    bankName: bankAccountNumber.trim() ? bankName.trim() || 'Bancolombia' : undefined,
    bankAccountType: bankAccountNumber.trim() ? bankAccountType : undefined,
    bankAccountNumber: bankAccountNumber.trim() || undefined,
    bankHolder: bankHolder.trim() || displayName.trim() || undefined,
    breBKey: breBKey.trim() || undefined,
  };

  const favoritePosts = allPublishedPosts.filter((p) => favorites.includes(p.id));

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      {/* Centered Single Portrait Card: Photo + Full Name + ID */}
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 flex flex-col items-center text-center gap-4 shadow-sm">
        <div className="relative">
          {avatarUrl ? (
            <img
              src={avatarUrl}
              alt={displayName || 'Perfil'}
              referrerPolicy="no-referrer"
              className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl object-cover border-2 border-[#16b84e] shadow-md"
            />
          ) : (
            <div className="w-28 h-28 sm:w-32 sm:h-32 rounded-3xl bg-emerald-50 dark:bg-emerald-950/50 border-2 border-emerald-200 dark:border-emerald-800 flex items-center justify-center text-[#16b84e] shadow-sm">
              <User className="w-12 h-12" />
            </div>
          )}
          <label
            aria-label="Cambiar foto de perfil"
            title={uploadingAvatar ? 'Subiendo...' : 'Cambiar fotografía'}
            className="absolute -bottom-2 -right-2 w-9 h-9 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white flex items-center justify-center shadow-md cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            <input
              type="file"
              accept="image/*"
              disabled={uploadingAvatar}
              onChange={handleAvatarChange}
              className="hidden"
            />
          </label>
        </div>

        <div className="space-y-1.5 max-w-full">
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white break-words">
            {displayName || 'Mi Perfil'}
          </h1>
          {currentUserId && (
            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono text-slate-600 dark:text-slate-300 max-w-full">
              <span className="truncate">ID: {currentUserId}</span>
              <button
                type="button"
                aria-label="Copiar ID"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(currentUserId);
                    setCopiedId(true);
                    setTimeout(() => setCopiedId(false), 2000);
                  } catch {
                    // ignore
                  }
                }}
                className="text-[#16b84e] hover:text-[#13a043] cursor-pointer shrink-0"
              >
                {copiedId ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          )}
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {userEmail} · {zone}
          </p>
          <div className="flex justify-center pt-0.5">
            <StarRatingDisplay
              average={userRating?.avg || 0}
              count={userRating?.count || 0}
              size="sm"
            />
          </div>
          <div className="pt-1 flex items-center justify-center gap-2">
            <label className="text-xs text-slate-500 dark:text-slate-400">Estado:</label>
            <select
              value={presence}
              onChange={(e) => onChangePresence(e.target.value as PresenceStatus)}
              className="text-xs font-semibold px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900"
            >
              <option value="activo">Activo</option>
              <option value="ausente">Ausente</option>
              <option value="espera">En espera</option>
              <option value="oculto">Ocultar presencia</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {onOpenMessages && (
            <button
              type="button"
              onClick={onOpenMessages}
              className="relative min-h-[44px] px-4 py-2 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-[#117a36] dark:text-[#16b84e] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Bandeja</span>
              {unreadMessagesCount > 0 && (
                <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#ffd62e] text-slate-950 text-[10px] font-bold flex items-center justify-center tabular-nums">
                  {unreadMessagesCount}
                </span>
              )}
            </button>
          )}
          {onOpenGames && (
            <button
              type="button"
              onClick={onOpenGames}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-white dark:bg-[#111920] border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] text-slate-800 dark:text-slate-100 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Gamepad2 className="w-4 h-4 text-[#16b84e]" />
              <span>juegos online</span>
            </button>
          )}
          {isAdmin && !isGuest && (
            <button
              type="button"
              onClick={onOpenAdmin}
              className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-xs flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Shield className="w-4 h-4 text-[#16b84e]" />
              <span>Gestor Total</span>
            </button>
          )}
          <button
            type="button"
            onClick={onToggleDark}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4 text-[#ffd62e]" /> : <Moon className="w-4 h-4" />}
            <span>{darkMode ? 'Claro' : 'Oscuro'}</span>
          </button>
          <button
            type="button"
            onClick={onLogout}
            className="min-h-[44px] px-3.5 py-2 rounded-xl border border-amber-200 dark:border-amber-900/60 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            <span>Salir</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {[
          { id: 'datos' as const, label: 'Mis datos y cobros' },
          { id: 'anuncios' as const, label: `Mis anuncios (${myPosts.length})` },
          { id: 'negocios' as const, label: `Negocios y ofertas (${deals.length})` },
          {
            id: 'favoritos' as const,
            label: `Favoritos (${favoritePosts.length + favoriteSellers.length + radioFavIds.length})`,
          },
          {
            id: 'musica' as const,
            label: `Mi música (${personalTracks.length})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[42px] px-4 py-2 rounded-xl text-xs font-semibold whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-[#16b84e] text-white'
                : 'bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'datos' && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          {feedback && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{feedback}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Nombre completo *
              </label>
              <input
                type="text"
                required
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Celular / WhatsApp
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Zona / Vereda
              </label>
              <select
                value={zone}
                onChange={(e) => setZone(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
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
                Cédula (privada)
              </label>
              <input
                type="text"
                value={cedula}
                onChange={(e) => setCedula(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Dirección (privada)
              </label>
              <input
                type="text"
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Edad
                </label>
                <input
                  type="number"
                  min={18}
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Sexo
                </label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  <option value="">—</option>
                  <option value="Masculino">Masculino</option>
                  <option value="Femenino">Femenino</option>
                  <option value="Otro">Otro</option>
                </select>
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={saving}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
          >
            {saving ? 'Guardando...' : 'Guardar cambios'}
          </button>
        </form>
      )}

      {tab === 'datos' && (
        <form
          onSubmit={handleSavePayments}
          className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-[#16b84e]" />
                <span>Generar enlace Nequi y cuenta bancaria</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Guarda tus datos para transferir y prellenarlos automáticamente en tus ventas o tienda.
              </p>
            </div>
            {phone && !nequiNumber && (
              <button
                type="button"
                onClick={() => {
                  setNequiNumber(phone);
                  if (!nequiHolder) setNequiHolder(displayName);
                }}
                className="min-h-[36px] px-3 py-1.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 text-[#16b84e] text-xs font-bold cursor-pointer"
              >
                usar mi celular como nequi
              </button>
            )}
          </div>

          {paymentFeedback && (
            <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{paymentFeedback}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Número Nequi (10 dígitos)
              </label>
              <input
                type="tel"
                value={nequiNumber}
                onChange={(e) => setNequiNumber(e.target.value)}
                placeholder="Tu número Nequi (10 dígitos)"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Titular Nequi
              </label>
              <input
                type="text"
                value={nequiHolder}
                onChange={(e) => setNequiHolder(e.target.value)}
                placeholder={displayName || 'Nombre del titular'}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Banco
              </label>
              <select
                value={bankName}
                onChange={(e) => setBankName(e.target.value)}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="Bancolombia">Bancolombia</option>
                <option value="Banco Agrario">Banco Agrario</option>
                <option value="Davivienda / Daviplata">Davivienda / Daviplata</option>
                <option value="Banco de Bogotá">Banco de Bogotá</option>
                <option value="BBVA">BBVA</option>
                <option value="Otro banco">Otro banco</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Tipo y número de cuenta bancaria
              </label>
              <div className="flex gap-2">
                <select
                  value={bankAccountType}
                  onChange={(e) => setBankAccountType(e.target.value as 'Ahorros' | 'Corriente')}
                  className="min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="Ahorros">Ahorros</option>
                  <option value="Corriente">Corriente</option>
                </select>
                <input
                  type="text"
                  value={bankAccountNumber}
                  onChange={(e) => setBankAccountNumber(e.target.value)}
                  placeholder="Número de cuenta"
                  className="flex-1 min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Titular cuenta bancaria
              </label>
              <input
                type="text"
                value={bankHolder}
                onChange={(e) => setBankHolder(e.target.value)}
                placeholder={displayName || 'Titular de la cuenta'}
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Llave Bre-B / Otro enlace (opcional)
              </label>
              <input
                type="text"
                value={breBKey}
                onChange={(e) => setBreBKey(e.target.value)}
                placeholder="@llave o celular Bre-B"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              />
            </div>
          </div>

          <PaymentTransferCard
            payment={draftPaymentPreview}
            itemTitle={displayName || 'Mi cuenta'}
            sellerPhone={phone || undefined}
          />

          <button
            type="submit"
            disabled={savingPayments}
            className="min-h-[46px] px-6 py-2.5 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-bold text-sm cursor-pointer inline-flex items-center gap-2"
          >
            <Landmark className="w-4 h-4 text-[#16b84e]" />
            <span>{savingPayments ? 'guardando medios...' : 'guardar nequi y cuenta bancaria'}</span>
          </button>
        </form>
      )}

      {tab === 'datos' && (() => {
        const waLinkInfo = buildUserWhatsAppLink({
          phone,
          name: displayName || 'Mi Perfil',
          userId: currentUserId,
          customNote: waCustomNote,
        });

        const copyWaField = async (text: string, mode: 'url' | 'all') => {
          try {
            await navigator.clipboard.writeText(text);
            setWaCopiedMode(mode);
            setTimeout(() => setWaCopiedMode(null), 2200);
          } catch {
            // ignore clipboard errors
          }
        };

        return (
          <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                  <MessageCircle className="w-5 h-5 text-[#16b84e]" />
                  <span>Enlace a mi WhatsApp con Nombre e ID</span>
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Comparte o copia tu enlace directo con nombre e identificador para ventas, fotos, servicios o citas.
                </p>
              </div>
              <span className="font-mono text-xs font-bold text-[#16b84e] tabular-nums">
                ID: {waLinkInfo.shortId}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 p-3">
                <p className="text-slate-500 dark:text-slate-400">Nombre e ID incluidos</p>
                <p className="font-bold text-slate-900 dark:text-white mt-0.5 truncate">
                  {displayName || 'Usuario La Cruz'} · {waLinkInfo.shortId}
                </p>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Herramienta / motivo en el mensaje
                </label>
                <input
                  type="text"
                  value={waCustomNote}
                  onChange={(e) => setWaCustomNote(e.target.value)}
                  placeholder="Ej: Ventas, servicios, fotografías..."
                  className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>

            {!waLinkInfo.url ? (
              <p className="text-xs text-amber-700 dark:text-amber-300">
                Escribe arriba tu número de Celular / WhatsApp y guarda tus datos para generar tu enlace automático.
              </p>
            ) : (
              <div className="space-y-3">
                <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 font-mono text-[11px] text-slate-700 dark:text-slate-300 break-all">
                  {waLinkInfo.url}
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => copyWaField(waLinkInfo.url!, 'url')}
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {waCopiedMode === 'url' ? (
                      <>
                        <Check className="w-4 h-4" />
                        <span>¡enlace copiado!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4" />
                        <span>copiar enlace whatsapp</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => copyWaField(waLinkInfo.shareText, 'all')}
                    className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#16b84e] text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    {waCopiedMode === 'all' ? (
                      <>
                        <Check className="w-4 h-4 text-[#16b84e]" />
                        <span>¡nombre, id y enlace copiados!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-4 h-4 text-[#16b84e]" />
                        <span>copiar nombre, id y enlace</span>
                      </>
                    )}
                  </button>

                  <a
                    href={waLinkInfo.url}
                    target="_blank"
                    rel="noreferrer"
                    className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5"
                  >
                    <span>abrir whatsapp</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>
            )}
          </div>
        );
      })()}

      {tab === 'datos' && (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-[#16b84e]" />
                <span>Control de cuenta</span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Pausa, cierra o reactiva tu cuenta. Para volver a activarla, envía un PIN de 6 dígitos al Gestor Total.
              </p>
            </div>
            <span
              className={`px-3 py-1 rounded-full text-xs font-black uppercase ${
                accountState === 'active'
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : accountState === 'paused'
                    ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300'
              }`}
            >
              {accountState === 'active' ? 'Cuenta Activa' : accountState === 'paused' ? 'Cuenta Pausada' : 'Cuenta Cerrada'}
            </span>
          </div>

          {accountNotice && (
            <div
              className={`p-3 rounded-xl border text-xs font-semibold ${
                accountNotice.isError
                  ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-800 text-rose-700 dark:text-rose-200'
                  : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              }`}
            >
              {accountNotice.text}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            {accountState === 'active' && (
              <>
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={() => setConfirmModal('pause')}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <PauseCircle className="w-4 h-4" />
                  <span>Pausar cuenta</span>
                </button>
                <button
                  type="button"
                  disabled={accountBusy}
                  onClick={() => setConfirmModal('close')}
                  className="min-h-[42px] px-4 py-2 rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <UserX className="w-4 h-4" />
                  <span>Cerrar cuenta</span>
                </button>
              </>
            )}

            <button
              type="button"
              disabled={accountBusy}
              onClick={async () => {
                if (!currentUserId) return;
                setAccountBusy(true);
                setAccountNotice(null);
                const res = await requestActivationPin(
                  currentUserId,
                  displayName || profile?.display_name || 'Vecino de Vértice Vivo',
                  userEmail || ''
                );
                setAccountBusy(false);
                setPinSent(true);
                setAccountNotice({
                  text: res.warning
                    ? `PIN enviado localmente al panel del Gestor Total (aviso Supabase: ${res.warning}).`
                    : '¡PIN de 6 dígitos enviado al Gestor Total! Cuando te lo comparta, ingrésalo aquí para activar tu cuenta.',
                });
              }}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <PlayCircle className="w-4 h-4" />
              <span>Activar cuenta (Enviar PIN al Gestor)</span>
            </button>

            <button
              type="button"
              disabled={accountBusy}
              onClick={() => setShowCredChangeBox((v) => !v)}
              className="min-h-[42px] px-4 py-2 rounded-xl border border-sky-300 dark:border-sky-700 bg-sky-50 dark:bg-sky-950/40 text-sky-800 dark:text-sky-200 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>Cambiar correo o contraseña</span>
            </button>
          </div>

          {showCredChangeBox && (
            <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
              <p className="font-bold text-slate-800 dark:text-slate-100">
                Enviar solicitud de cambio al Gestor Total (aviso inmediato)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <select
                  value={credKind}
                  onChange={(e) => setCredKind(e.target.value as CredentialRequestKind)}
                  className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="email">Cambiar correo electrónico</option>
                  <option value="password">Cambiar contraseña</option>
                  <option value="both">Cambiar correo y contraseña</option>
                </select>
                {(credKind === 'email' || credKind === 'both') && (
                  <input
                    type="email"
                    value={credNewEmail}
                    onChange={(e) => setCredNewEmail(e.target.value)}
                    placeholder="Nuevo correo deseado"
                    className="min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                )}
              </div>
              <input
                type="text"
                value={credNote}
                onChange={(e) => setCredNote(e.target.value)}
                placeholder="Motivo o mensaje para el Gestor Total (opcional)"
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={credSending}
                  onClick={async () => {
                    setCredSending(true);
                    const res = await submitCredentialChangeRequest({
                      userId: currentUserId,
                      userName: displayName || profile?.display_name || 'Usuario',
                      currentEmail: userEmail || '',
                      requestedEmail: credNewEmail,
                      kind: credKind,
                      note: credNote,
                    });
                    setCredSending(false);
                    if (!res.ok) {
                      setAccountNotice({ text: res.error || 'No se pudo enviar.', isError: true });
                      return;
                    }
                    setShowCredChangeBox(false);
                    setCredNewEmail('');
                    setCredNote('');
                    setAccountNotice({
                      text: '¡Aviso enviado al Gestor Total! Pronto aprobará tu cambio de correo o contraseña.',
                    });
                  }}
                  className="min-h-[38px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
                >
                  {credSending ? 'Enviando...' : 'Enviar solicitud al Gestor Total'}
                </button>
                {(credKind === 'password' || credKind === 'both') && userEmail && (
                  <button
                    type="button"
                    onClick={async () => {
                      const { error } = await supabase.auth.resetPasswordForEmail(userEmail, {
                        redirectTo: window.location.origin,
                      });
                      setAccountNotice(
                        error
                          ? { text: `Error enviando enlace: ${error.message}`, isError: true }
                          : { text: `Enlace de nueva contraseña enviado a ${userEmail}.` }
                      );
                    }}
                    className="min-h-[38px] px-3.5 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Enviar enlace a mi correo ahora
                  </button>
                )}
              </div>
            </div>
          )}

          {(accountState !== 'active' || pinSent) && (
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
              <input
                type="text"
                inputMode="numeric"
                maxLength={6}
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="PIN de 6 dígitos"
                className="w-44 min-h-[42px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 font-mono text-sm tracking-widest text-center"
              />
              <button
                type="button"
                disabled={accountBusy || pinInput.length !== 6}
                onClick={async () => {
                  if (!currentUserId) return;
                  setAccountBusy(true);
                  const res = await verifyAndConsumeActivationPin(currentUserId, pinInput);
                  setAccountBusy(false);
                  if (res.ok) {
                    setAccountState('active');
                    setPinInput('');
                    setPinSent(false);
                    setAccountNotice({ text: res.message });
                  } else {
                    setAccountNotice({ text: res.message, isError: true });
                  }
                }}
                className="min-h-[42px] px-4 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold cursor-pointer disabled:opacity-45"
              >
                Confirmar PIN
              </button>
            </div>
          )}

          {confirmModal && (
            <div className="fixed inset-0 z-[120] bg-black/70 backdrop-blur-xs flex items-center justify-center p-4">
              <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-700 p-5 space-y-4 shadow-2xl">
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {confirmModal === 'pause' ? '¿Pausar tu cuenta?' : '¿Cerrar tu cuenta?'}
                </h3>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {confirmModal === 'pause'
                    ? 'Tu cuenta quedará pausada hasta que envíes el PIN al Gestor Total para volverla a activar.'
                    : 'Se marcará tu cuenta como cerrada y se cerrará tu sesión. Podrás pedir activación con PIN al Gestor Total.'}
                </p>
                <div className="flex gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setConfirmModal(null)}
                    className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!currentUserId) return;
                      const action = confirmModal;
                      setConfirmModal(null);
                      setAccountBusy(true);
                      if (action === 'pause') {
                        const res = await pauseUserAccount(currentUserId);
                        setAccountState('paused');
                        setAccountNotice({
                          text: res.warning || 'Tu cuenta ha sido pausada. Pulsa "Activar cuenta" cuando quieras volver.',
                        });
                      } else {
                        const res = await closeUserAccount(currentUserId);
                        setAccountState('closed');
                        setAccountNotice({
                          text: res.warning || 'Tu cuenta ha sido cerrada. Cerrando sesión...',
                        });
                        window.setTimeout(() => onLogout(), 1200);
                      }
                      setAccountBusy(false);
                    }}
                    className={`min-h-[40px] px-4 rounded-xl text-white text-xs font-bold cursor-pointer ${
                      confirmModal === 'pause' ? 'bg-amber-600 hover:bg-amber-500' : 'bg-rose-600 hover:bg-rose-500'
                    }`}
                  >
                    {confirmModal === 'pause' ? 'Sí, pausar' : 'Sí, cerrar'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === 'anuncios' && (
        <div className="space-y-3">
          {statFeedback && (
            <div className="p-3 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 text-xs sm:text-sm text-emerald-800 dark:text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{statFeedback}</span>
            </div>
          )}
          {myPosts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
              Aún no has creado publicaciones.
            </div>
          ) : (
            myPosts.map((p) => {
              const isMoto = p.category === 'mototaxi';
              const statCount = isMoto ? p.meta.completedRides || 0 : p.meta.salesCount || 0;
              return (
                <div
                  key={p.id}
                  className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {CATEGORY_LABELS[p.category] || p.category} ·{' '}
                      <span className="font-semibold text-slate-700 dark:text-slate-200">
                        {STATUS_LABELS[p.status] || p.status}
                      </span>
                      {statCount > 0 ? (
                        <span className="ml-1.5 text-[#16b84e] font-bold tabular-nums">
                          · {statCount} {isMoto ? (statCount === 1 ? 'carrera' : 'carreras') : (statCount === 1 ? 'venta' : 'ventas')}
                        </span>
                      ) : null}
                    </p>
                    <h3 className="font-display font-bold text-base">{p.title}</h3>
                    <p className="text-sm font-semibold text-[#16b84e] tabular-nums">
                      {formatCOP(p.price)}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={recordingPostId === p.id}
                      onClick={async () => {
                        if (!currentUserId) return;
                        setRecordingPostId(p.id);
                        setStatFeedback(null);
                        if (isMoto) {
                          const nextRides = (p.meta.completedRides || 0) + 1;
                          const desc = encodePostDescription(p.cleanDescription, {
                            ...p.meta,
                            completedRides: nextRides,
                          });
                          const { error } = await supabase
                            .from('posts')
                            .update({ description: desc })
                            .eq('id', p.id);
                          if (!error) {
                            await supabase.from('deals').insert({
                              post_id: p.id,
                              buyer_id: currentUserId,
                              seller_id: currentUserId,
                              category: 'carrera_completada',
                              agreed_value: p.price || null,
                              status: 'completed',
                              notes: `Carrera completada: ${p.title}`,
                            });
                            setStatFeedback(`¡Carrera #${nextRides} sumada al ranking de mototaxis!`);
                            onRefreshPosts();
                          } else {
                            setStatFeedback(`No se pudo sumar: ${error.message}`);
                          }
                        } else {
                          const saleValue = parsePriceNumber(p.price) || 0;
                          const nextSales = (p.meta.salesCount || 0) + 1;
                          const nextTotal = (p.meta.salesTotal || 0) + saleValue;
                          const desc = encodePostDescription(p.cleanDescription, {
                            ...p.meta,
                            salesCount: nextSales,
                            salesTotal: nextTotal,
                          });
                          const { error } = await supabase
                            .from('posts')
                            .update({ description: desc })
                            .eq('id', p.id);
                          if (!error) {
                            await supabase.from('deals').insert({
                              post_id: p.id,
                              buyer_id: currentUserId,
                              seller_id: currentUserId,
                              category: 'venta_registrada',
                              agreed_value: saleValue > 0 ? saleValue : null,
                              status: 'completed',
                              notes: `Venta confirmada: ${p.title}`,
                            });
                            setStatFeedback(`¡Vendí! Venta #${nextSales} sumada al ranking de "${p.title}".`);
                            onRefreshPosts();
                          } else {
                            setStatFeedback(`No se pudo sumar: ${error.message}`);
                          }
                        }
                        setRecordingPostId(null);
                      }}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {isMoto ? (
                        <>
                          <TrendingUp className="w-3.5 h-3.5" />
                          <span>{recordingPostId === p.id ? '...' : '+1 carrera'}</span>
                        </>
                      ) : (
                        <>
                          <ShoppingBag className="w-3.5 h-3.5" />
                          <span>{recordingPostId === p.id ? '...' : '¡Vendí!'}</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleTogglePostPause(p)}
                      className="min-h-[40px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold flex items-center gap-1.5 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      {p.status === 'paused' ? (
                        <>
                          <PlayCircle className="w-4 h-4 text-[#16b84e]" />
                          <span>Reactivar</span>
                        </>
                      ) : (
                        <>
                          <PauseCircle className="w-4 h-4 text-amber-500" />
                          <span>Pausar</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeletePost(p.id)}
                      aria-label="Eliminar anuncio"
                      className="min-h-[40px] min-w-[40px] rounded-xl border border-amber-200 dark:border-amber-900/60 text-amber-600 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {tab === 'negocios' && (
        <div className="space-y-3">
          {deals.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
              No tienes ofertas o acuerdos registrados todavía.
            </div>
          ) : (
            deals.map((d) => (
              <div
                key={d.id}
                className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-2"
              >
                <div>
                  <p className="text-xs text-slate-500">
                    {CATEGORY_LABELS[d.category] || d.category} · Estado: <b>{d.status}</b>
                  </p>
                  <p className="text-sm font-semibold mt-1">{d.notes || 'Acuerdo comercial'}</p>
                </div>
                <p className="font-display font-bold text-base text-[#16b84e] tabular-nums">
                  {d.agreed_value ? formatCOP(d.agreed_value) : 'A convenir'}
                </p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'favoritos' && (() => {
        const filteredFavPosts = favoritePosts.filter((p) => {
          if (favFilter === 'todos') return true;
          if (favFilter === 'emisoras') return false;
          if (favFilter === 'mall') return p.category === 'mall' || Boolean(p.meta.storeType);
          return p.category === favFilter;
        });
        return (
          <div className="space-y-4">
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {[
                { id: 'todos' as const, label: 'Todos' },
                { id: 'empleo' as const, label: 'Empleos' },
                { id: 'directorio' as const, label: 'Directorio' },
                { id: 'inmueble' as const, label: 'Inmuebles' },
                { id: 'vehiculo' as const, label: 'Vehículos' },
                { id: 'mall' as const, label: 'Tiendas' },
                { id: 'emisoras' as const, label: `Emisoras (${radioFavIds.length})` },
              ].map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  onClick={() => setFavFilter(cat.id)}
                  className={`min-h-[34px] px-3 py-1 rounded-xl text-[11px] font-bold whitespace-nowrap cursor-pointer border ${
                    favFilter === cat.id
                      ? 'bg-slate-900 dark:bg-white text-white dark:text-slate-900 border-transparent'
                      : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {cat.label}
                </button>
              ))}
            </div>

            {favFilter === 'emisoras' ? (
              <div className="space-y-2.5">
                <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Radio className="w-4 h-4 text-[#16b84e]" />
                  <span>Emisoras favoritas ({radioFavIds.length})</span>
                </h2>
                {radioFavIds.length === 0 ? (
                  <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-xs text-slate-500">
                    Marca emisoras con la estrella en la sección de Radio para verlas aquí.
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {radioFavIds.map((rid) => (
                      <div
                        key={rid}
                        className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <Radio className="w-4 h-4 text-[#16b84e] shrink-0" />
                          <span className="font-bold text-xs truncate">{rid}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            const next = radioFavIds.filter((x) => x !== rid);
                            setRadioFavIds(next);
                            try {
                              localStorage.setItem('vv_radio_favs_v1', JSON.stringify(next));
                            } catch {
                              // ignore
                            }
                          }}
                          className="text-xs text-amber-600 font-bold cursor-pointer"
                        >
                          Quitar
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <>
                {favFilter === 'todos' && (
                  <div className="space-y-2.5">
                    <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Perfiles y tiendas favoritas ({favoriteSellers.length})
                    </h2>
                    {favoriteSellers.length === 0 ? (
                      <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 text-center text-xs text-slate-500">
                        Aún no has guardado perfiles o vendedores con el corazón.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {favoriteSellers.map((seller) => (
                          <div
                            key={seller.userId}
                            className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-3"
                          >
                            <div className="flex items-center gap-3 min-w-0">
                              <div className="w-10 h-10 rounded-full bg-emerald-50 dark:bg-emerald-950/50 text-[#16b84e] font-bold flex items-center justify-center shrink-0">
                                {seller.name.slice(0, 1).toUpperCase()}
                              </div>
                              <div className="min-w-0">
                                <p className="font-display font-bold text-sm truncate">{seller.name}</p>
                                <p className="text-xs text-slate-500 truncate">
                                  {seller.zone || 'La Cruz, Nariño'}
                                </p>
                              </div>
                            </div>
                            {onToggleFavoriteSeller && (
                              <button
                                type="button"
                                onClick={() => onToggleFavoriteSeller(seller)}
                                aria-label="Quitar perfil de favoritos"
                                className="min-h-[40px] min-w-[40px] rounded-xl text-[#ffd62e] flex items-center justify-center cursor-pointer"
                              >
                                <Heart className="w-4 h-4 fill-current" />
                              </button>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="space-y-2.5">
                  <h2 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                    Publicaciones favoritas ({filteredFavPosts.length})
                  </h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredFavPosts.length === 0 ? (
                      <div className="sm:col-span-2 rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
                        No hay favoritos en esta categoría todavía.
                      </div>
                    ) : (
                      filteredFavPosts.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectPost(p)}
                            className="text-left flex-1 cursor-pointer min-w-0"
                          >
                            <p className="text-[10px] font-bold uppercase text-[#16b84e]">
                              {CATEGORY_LABELS[p.category] || p.category}
                            </p>
                            <h3 className="font-display font-bold text-sm truncate">{p.title}</h3>
                            <p className="text-xs text-[#16b84e] font-semibold tabular-nums">
                              {formatCOP(p.price)}
                            </p>
                          </button>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(p.id)}
                            aria-label="Quitar de favoritos"
                            className="min-h-[40px] min-w-[40px] rounded-xl text-[#ffd62e] flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Heart className="w-4 h-4 fill-current" />
                          </button>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        );
      })()}

      {tab === 'musica' && (
        <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 shadow-sm">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
              <Music className="w-5 h-5 text-[#16b84e]" />
              <span>Mi música guardada (solo enlaces)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Guarda tus canciones favoritas por enlace (MP3 o YouTube) en tu perfil para escucharlas en cualquier momento.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newTrackTitle.trim() || !newTrackUrl.trim()) return;
              const url = newTrackUrl.trim();
              if (!url.startsWith('http://') && !url.startsWith('https://')) {
                setMusicFeedback('El enlace debe empezar por https:// o http://');
                return;
              }
              const track: PersonalRocolaTrack = {
                id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
                title: newTrackTitle.trim(),
                artist: newTrackArtist.trim() || 'Mi colección',
                kind: 'mp3',
                url,
                createdAt: new Date().toISOString(),
              };
              const next = [track, ...personalTracks].slice(0, 80);
              setPersonalTracks(next);
              setNewTrackTitle('');
              setNewTrackArtist('');
              setNewTrackUrl('');
              await savePersonalRocolaToAccount(currentUserId, next);
              setMusicFeedback('Canción guardada en tu perfil personal.');
            }}
            className="grid grid-cols-1 sm:grid-cols-3 gap-2.5"
          >
            <input
              type="text"
              required
              value={newTrackTitle}
              onChange={(e) => setNewTrackTitle(e.target.value)}
              placeholder="Título de la canción"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <input
              type="text"
              value={newTrackArtist}
              onChange={(e) => setNewTrackArtist(e.target.value)}
              placeholder="Artista (opcional)"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
            <div className="flex gap-2">
              <input
                type="url"
                required
                value={newTrackUrl}
                onChange={(e) => setNewTrackUrl(e.target.value)}
                placeholder="https://... enlace de audio o YouTube"
                className="flex-1 min-w-0 min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
              <button
                type="submit"
                className="min-h-[42px] px-3.5 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-4 h-4" />
                <span>Guardar</span>
              </button>
            </div>
          </form>

          {musicFeedback && (
            <p className="text-xs font-bold text-[#16b84e]">{musicFeedback}</p>
          )}

          {activeTrackUrl && (
            <div className="rounded-2xl bg-slate-900 p-3 space-y-2 text-white">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-[#ffd62e]">Reproduciendo ahora</span>
                <button
                  type="button"
                  onClick={() => setActiveTrackUrl(null)}
                  className="text-[11px] text-slate-300 hover:text-white cursor-pointer"
                >
                  Cerrar reproductor
                </button>
              </div>
              {activeTrackUrl.includes('youtube.com') || activeTrackUrl.includes('youtu.be') ? (
                <p className="text-xs text-slate-300">
                  Enlace de YouTube:{' '}
                  <a
                    href={activeTrackUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="underline text-[#16b84e]"
                  >
                    Abrir en YouTube o escúchalo desde Mi Rocola
                  </a>
                </p>
              ) : (
                <audio src={activeTrackUrl} controls autoPlay className="w-full h-10" />
              )}
            </div>
          )}

          {personalTracks.length === 0 ? (
            <p className="text-xs text-slate-500 text-center py-4">
              Aún no has guardado canciones en tu perfil.
            </p>
          ) : (
            <div className="space-y-2">
              {personalTracks.map((tr) => (
                <div
                  key={tr.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm truncate">{tr.title}</p>
                    <p className="text-[11px] text-slate-500 truncate">{tr.artist}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setActiveTrackUrl(tr.url)}
                      className="min-h-[36px] px-3 rounded-xl bg-[#16b84e] text-white text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Escuchar</span>
                    </button>
                    <button
                      type="button"
                      aria-label="Eliminar canción"
                      onClick={async () => {
                        const next = personalTracks.filter((x) => x.id !== tr.id);
                        setPersonalTracks(next);
                        await savePersonalRocolaToAccount(currentUserId, next);
                      }}
                      className="w-9 h-9 rounded-xl border border-amber-200 dark:border-amber-900/60 text-amber-600 flex items-center justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
