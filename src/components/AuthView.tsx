import React, { useState } from 'react';
import {
  ArrowLeft,
  Camera,
  Eye,
  LocateFixed,
  Lock,
  Mail,
  MapPin,
  Moon,
  ShieldCheck,
  Sun,
  User,
  UserPlus,
} from 'lucide-react';
import { ASSETS, LA_CRUZ_ZONES } from '../constants/assets';
import {
  isExclusiveGestorEmail,
  saveGestorEligibleFlag,
  verifyGestorPassword,
} from '../lib/gestorSecurity';
import {
  COLOMBIA_DEPARTMENTS,
  DEFAULT_LOCATION,
  detectColombiaLocationByGps,
  formatLocationLabel,
  getLocationKey,
  getMunicipalitiesByDepartment,
  LocationScope,
  saveActiveLocation,
  saveRegisteredLocation,
} from '../lib/locationScope';
import { uploadMediaFile } from '../lib/media';
import {
  canCreateNewProfile,
  getCreatedAccountCount,
  MAX_PROFILES_PER_DEVICE,
  recordCreatedAccountEmail,
} from '../lib/profileLimit';
import { supabase } from '../lib/supabase';
import { BrandLogo } from './BrandLogo';

interface AuthSuccessOptions {
  userId?: string;
  email?: string;
  gestorEligible?: boolean;
  isNewRegistration?: boolean;
}

interface AuthViewProps {
  darkMode: boolean;
  onToggleDark: () => void;
  onBack: () => void;
  onGuest: () => void;
  onAuthSuccess: (opts?: AuthSuccessOptions) => void;
}

export const AuthView: React.FC<AuthViewProps> = ({
  darkMode,
  onToggleDark,
  onBack,
  onGuest,
  onAuthSuccess,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Registration fields aligned with public.profiles
  const [displayName, setDisplayName] = useState('');
  const [cedula, setCedula] = useState('');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [regDepartment, setRegDepartment] = useState<string>(DEFAULT_LOCATION.department);
  const [regMunicipality, setRegMunicipality] = useState<string>(DEFAULT_LOCATION.municipality);
  const [gpsDetecting, setGpsDetecting] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [zone, setZone] = useState<string>(LA_CRUZ_ZONES[0]);
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);

  const availableMunicipalities = getMunicipalitiesByDepartment(regDepartment);
  const isLaCruzSelected =
    regDepartment === DEFAULT_LOCATION.department && regMunicipality === DEFAULT_LOCATION.municipality;

  const handleDetectRegistrationGps = async () => {
    setGpsDetecting(true);
    setGpsFeedback(null);
    const res = await detectColombiaLocationByGps();
    setGpsDetecting(false);
    if (res.location) {
      setRegDepartment(res.location.department);
      setRegMunicipality(res.location.municipality);
      if (res.location.address && !address.trim()) {
        setAddress(res.location.address);
      }
      setGpsFeedback(`Ubicación detectada: ${formatLocationLabel(res.location)}`);
    } else {
      setGpsFeedback(res.error || 'No pudimos detectar tu ubicación por GPS.');
    }
  };

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  const GESTOR_FALLBACK_UID = '00000000-0000-4000-8000-000000000001';

  const handleGoogleLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        setErrorMsg(
          `No se pudo iniciar con Google/Gmail: ${error.message}. Verifica tu conexión o usa correo y contraseña.`
        );
      }
    } catch {
      setErrorMsg('Ocurrió un error al conectar con Google.');
    } finally {
      setLoading(false);
    }
  };

  const handleFacebookLogin = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'facebook',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) {
        setErrorMsg(
          `No se pudo iniciar con Facebook: ${error.message}. Verifica tu conexión o ingresa con Google o correo.`
        );
      }
    } catch {
      setErrorMsg('Ocurrió un error al conectar con Facebook.');
    } finally {
      setLoading(false);
    }
  };

  const resolveGestorSupabaseSession = async (
    targetEmail: string,
    targetPassword: string
  ): Promise<string> => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: targetEmail,
        password: targetPassword,
      });
      if (data?.user?.id) return data.user.id;
      if (error) {
        const { data: signUpData } = await supabase.auth.signUp({
          email: targetEmail,
          password: targetPassword,
          options: {
            data: { display_name: 'Gestor Total', role: 'gestor_total' },
          },
        });
        if (signUpData?.user?.id) return signUpData.user.id;
      }
    } catch {
      // Fall back to deterministic owner ID if network/auth limits block Supabase sign-in
    }
    return GESTOR_FALLBACK_UID;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setInfoMsg(null);

    if (!email.trim() || !password.trim()) {
      setErrorMsg('Ingresa tu correo electrónico y contraseña.');
      return;
    }

    if (mode === 'register') {
      const limitCheck = canCreateNewProfile(email);
      if (!limitCheck.allowed) {
        setErrorMsg(
          limitCheck.message ||
            `Por seguridad comunitaria, ningún usuario puede crear más de ${MAX_PROFILES_PER_DEVICE} perfiles en este dispositivo.`
        );
        return;
      }

      const parsedAge = parseInt(age, 10);
      if (
        !displayName.trim() ||
        !phone.trim() ||
        !cedula.trim() ||
        !address.trim() ||
        Number.isNaN(parsedAge) ||
        parsedAge < 18 ||
        !gender
      ) {
        setErrorMsg(
          'Completa todos los campos obligatorios. Debes ser mayor de 18 años para registrarte.'
        );
        return;
      }
    }

    setLoading(true);
    try {
      if (mode === 'login') {
        const cleanEmail = email.trim().toLowerCase();
        const isGestorEmail = isExclusiveGestorEmail(cleanEmail);
        const gestorPassVerified = isGestorEmail && (await verifyGestorPassword(password));

        const { data, error } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (isGestorEmail && gestorPassVerified) {
          let resolvedUid = data?.user?.id || GESTOR_FALLBACK_UID;
          if (!data?.user) {
            resolvedUid = await resolveGestorSupabaseSession(cleanEmail, password);
          }
          const ownerEmail = data?.user?.email || cleanEmail;
          saveGestorEligibleFlag(ownerEmail, resolvedUid);
          onAuthSuccess({
            userId: resolvedUid,
            email: ownerEmail,
            gestorEligible: true,
          });
          return;
        }

        if (error) {
          const msgLower = error.message.toLowerCase();
          if (msgLower.includes('email not confirmed')) {
            setErrorMsg(
              'Tu correo aún no está confirmado en Supabase. Confírmalo en Supabase Auth (Auto Confirm), desactiva "Confirm email" o entra con "Continuar con Google / Gmail".'
            );
          } else if (msgLower.includes('invalid login credentials')) {
            setErrorMsg(
              'Correo o contraseña incorrectos. Si es tu primera vez o usabas Google, crea tu cuenta primero o usa "¿Olvidaste tu contraseña?".'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }

        if (data.user) {
          const { data: susp } = await supabase
            .from('user_suspensions')
            .select('suspended, reason')
            .eq('user_id', data.user.id)
            .maybeSingle();

          if (susp?.suspended) {
            await supabase.auth.signOut();
            setErrorMsg(
              `Esta cuenta fue suspendida por Gestor Total${susp.reason ? `: ${susp.reason}` : '.'}`
            );
            return;
          }

          onAuthSuccess({
            userId: data.user.id,
            email: data.user.email || cleanEmail,
            gestorEligible: false,
          });
        }
      } else {
        const parsedAge = parseInt(age, 10);
        const regLocation: LocationScope = {
          country: 'Colombia',
          department: regDepartment,
          municipality: regMunicipality,
          address: address.trim(),
        };
        const formattedZone = isLaCruzSelected
          ? zone
          : `${regMunicipality}, ${regDepartment}`;
        const locationKey = getLocationKey(regLocation);

        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              display_name: displayName.trim(),
              full_name: displayName.trim(),
              phone: phone.trim(),
              zone: formattedZone,
              country: 'Colombia',
              department: regDepartment,
              municipality: regMunicipality,
              locationKey,
              address: address.trim(),
            },
          },
        });
        if (error) {
          const msgLower = error.message.toLowerCase();
          if (msgLower.includes('already registered') || msgLower.includes('already exists')) {
            setErrorMsg(
              'Este correo ya está registrado en Supabase. Ingresa desde "iniciar sesión" o usa "¿Olvidaste tu contraseña?" para restablecerla.'
            );
          } else if (msgLower.includes('rate limit') || msgLower.includes('email_send')) {
            setErrorMsg(
              'Supabase alcanzó su límite temporal de envío de correos por hora. Para permitir registros ilimitados al instante, desactiva "Confirm email" o configura un SMTP propio en Supabase Auth.'
            );
          } else {
            setErrorMsg(error.message);
          }
          return;
        }

        if (data.user && data.session) {
          let uploadedAvatarUrl: string | null = null;
          if (avatarFile) {
            const { url } = await uploadMediaFile(avatarFile, 'avatars', data.user.id);
            if (url) uploadedAvatarUrl = url;
          }

          const { error: profErr } = await supabase.from('profiles').upsert({
            id: data.user.id,
            display_name: displayName.trim(),
            phone: phone.trim(),
            zone: formattedZone,
            cedula: cedula.trim(),
            address: address.trim(),
            age: parsedAge,
            gender,
            avatar_url: uploadedAvatarUrl,
          });
          if (profErr) {
            console.warn('Profile sync notice:', profErr.message);
          }

          saveRegisteredLocation(regLocation);
          saveActiveLocation(regLocation);

          const verifiedEmail = (data.user.email || email.trim()).toLowerCase();
          recordCreatedAccountEmail(verifiedEmail);
          const gestorPassOk =
            isExclusiveGestorEmail(verifiedEmail) && (await verifyGestorPassword(password));
          if (gestorPassOk) {
            saveGestorEligibleFlag(verifiedEmail, data.user.id);
          }
          onAuthSuccess({
            userId: data.user.id,
            email: verifiedEmail,
            gestorEligible: gestorPassOk,
            isNewRegistration: true,
          });
        } else if (data.user) {
          recordCreatedAccountEmail((data.user.email || email.trim()).toLowerCase());
          setInfoMsg(
            'Cuenta creada. Revisa tu correo electrónico para confirmar tu cuenta e iniciar sesión.'
          );
          setMode('login');
        }
      }
    } catch {
      setErrorMsg('No se pudo completar la autenticación. Intenta de nuevo.');
    } finally {
      setLoading(false);
    }
  };

  const handlePasswordRecovery = async () => {
    setErrorMsg(null);
    setInfoMsg(null);
    if (!email.trim()) {
      setErrorMsg('Escribe primero tu correo electrónico para enviarte el enlace de nueva contraseña.');
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: window.location.origin,
    });
    setLoading(false);
    if (error) {
      setErrorMsg(`No se pudo enviar el correo de recuperación: ${error.message}`);
      return;
    }
    setInfoMsg(
      'Te enviamos un enlace a tu correo para crear una nueva contraseña de forma segura.'
    );
  };

  return (
    <div className="relative min-h-screen w-full flex flex-col bg-[#0c2718] overflow-y-auto">
      {/* Pueblo background image requested for Login/Auth screen */}
      <img
        src={ASSETS.PUEBLO_BG}
        alt="La Cruz, Nariño"
        referrerPolicy="no-referrer"
        className="fixed inset-0 w-full h-full object-cover object-center pointer-events-none"
      />
      <div
        className="fixed inset-0 bg-gradient-to-b from-black/70 via-black/55 to-[#062914]/90 pointer-events-none"
        aria-hidden="true"
      />

      {/* Top navigation */}
      <div className="relative z-10 flex items-center justify-between px-4 py-4 max-w-2xl mx-auto w-full">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-4 py-2 rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-md text-white border border-white/20 text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Volver</span>
        </button>

        <button
          type="button"
          onClick={onToggleDark}
          aria-label={darkMode ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl bg-black/45 hover:bg-black/65 backdrop-blur-md border border-white/20 text-white transition-colors cursor-pointer"
        >
          {darkMode ? <Sun className="w-5 h-5 text-[#ffd62e]" /> : <Moon className="w-5 h-5" />}
        </button>
      </div>

      {/* Main Card */}
      <div className="relative z-10 flex-1 flex items-center justify-center px-4 pb-10 pt-2">
        <div className="w-full max-w-lg rounded-3xl bg-white/95 dark:bg-[#131b22]/95 backdrop-blur-xl shadow-2xl border border-white/30 dark:border-slate-700/70 p-6 sm:p-8 text-slate-900 dark:text-slate-100">
          <div className="flex items-center gap-3 mb-5">
            <BrandLogo size="md" />
            <div>
              <h1 className="font-display text-2xl font-extrabold tracking-tight">
                ¡Bienvenido a Vértice Vivo!
              </h1>
              <p className="text-sm text-slate-600 dark:text-slate-400">
                La Cruz, Nariño · Conecta con nuestra gente
              </p>
            </div>
          </div>

          <>
              {/* Segmented Tabs (Iniciar sesión & Crear cuenta) + Invitado */}
              <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80 mb-4">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    mode === 'login'
                      ? 'bg-white dark:bg-[#1c2833] text-[#16b84e] shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  iniciar sesión
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setErrorMsg(null);
                  }}
                  className={`min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap ${
                    mode === 'register'
                      ? 'bg-white dark:bg-[#1c2833] text-[#16b84e] shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  crear cuenta
                </button>
                <button
                  type="button"
                  onClick={onGuest}
                  className="min-h-[44px] px-2 rounded-lg text-xs sm:text-sm font-semibold text-[#d97706] dark:text-[#ffd62e] hover:bg-white/80 dark:hover:bg-[#1c2833]/80 inline-flex items-center justify-center gap-1.5 transition-all cursor-pointer whitespace-nowrap"
                >
                  <Eye className="w-3.5 h-3.5 shrink-0" />
                  <span>invitado</span>
                </button>
              </div>

              {errorMsg && (
                <div className="mb-4 p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200 text-sm">
                  {errorMsg}
                </div>
              )}

              {infoMsg && (
                <div className="mb-4 p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-sm">
                  {infoMsg}
                </div>
              )}

              {/* Google & Facebook OAuth Buttons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleLogin}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Google</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleFacebookLogin}
                  className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800/70 hover:bg-slate-50 dark:hover:bg-slate-800 font-semibold text-sm flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  <svg className="w-5 h-5 shrink-0 fill-[#1877F2]" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M22 12.07C22 6.51 17.52 2 12 2S2 6.51 2 12.07c0 5.02 3.66 9.18 8.44 9.93v-7.03H7.9v-2.9h2.54V9.85c0-2.52 1.49-3.91 3.78-3.91 1.09 0 2.24.2 2.24.2v2.47h-1.26c-1.24 0-1.63.78-1.63 1.57v1.89h2.77l-.44 2.9h-2.33V22c4.78-.75 8.43-4.91 8.43-9.93Z" />
                  </svg>
                  <span>Facebook</span>
                </button>
              </div>

              <div className="flex items-center gap-3 my-4 text-xs text-slate-400">
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
                <span>o con tu correo</span>
                <div className="h-px flex-1 bg-slate-200 dark:bg-slate-700" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-3.5">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Correo electrónico
                  </label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="tucorreo@gmail.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Contraseña
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Mínimo 6 caracteres"
                      className="w-full min-h-[44px] pl-10 pr-3.5 py-2.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                    />
                  </div>
                  {mode === 'login' && (
                    <div className="flex justify-end mt-1.5">
                      <button
                        type="button"
                        onClick={handlePasswordRecovery}
                        className="text-xs font-semibold text-[#16b84e] hover:underline cursor-pointer"
                      >
                        ¿Olvidaste tu contraseña?
                      </button>
                    </div>
                  )}
                </div>

                {mode === 'register' && (
                  <div className="space-y-3 pt-1">
                    <div className="flex items-center justify-between px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/80 dark:border-amber-800/60 text-[11px] font-semibold text-amber-800 dark:text-amber-200">
                      <span>Límite comunitario: máx. {MAX_PROFILES_PER_DEVICE} perfiles por usuario</span>
                      <span className="font-black tabular-nums">
                        {getCreatedAccountCount()} / {MAX_PROFILES_PER_DEVICE}
                      </span>
                    </div>
                    {/* Profile photo creation */}
                    <div className="flex items-center gap-3.5 p-3 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/80 dark:border-emerald-800/60">
                      {avatarPreview ? (
                        <img
                          src={avatarPreview}
                          alt="Vista previa de foto de perfil"
                          className="w-14 h-14 rounded-full object-cover border-2 border-[#16b84e] shrink-0"
                        />
                      ) : (
                        <div className="w-14 h-14 rounded-full bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-[#16b84e] shrink-0">
                          <User className="w-6 h-6" />
                        </div>
                      )}
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-bold text-slate-800 dark:text-slate-200">
                          Foto de tu perfil (identificación en Perfil y Publicar)
                        </p>
                        <label className="mt-1 inline-flex items-center gap-1.5 text-xs font-bold text-[#16b84e] hover:underline cursor-pointer">
                          <Camera className="w-3.5 h-3.5" />
                          <span>{avatarFile ? 'Cambiar foto seleccionada' : 'Subir o tomar foto'}</span>
                          <input
                            type="file"
                            accept="image/*"
                            onChange={(e) => {
                              const file = e.target.files?.[0];
                              if (!file) return;
                              setAvatarFile(file);
                              setAvatarPreview(URL.createObjectURL(file));
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Nombres y apellidos *
                        </label>
                        <input
                          type="text"
                          required
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Nombre completo"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Celular / WhatsApp *
                        </label>
                        <input
                          type="tel"
                          required
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Ej: 300 000 0000"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                    </div>

                    <div className="rounded-2xl bg-emerald-50/60 dark:bg-emerald-950/25 border border-emerald-200/80 dark:border-emerald-900/60 p-3 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-extrabold text-[#0d3b20] dark:text-emerald-300 inline-flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-[#16b84e]" />
                          <span>Ubicación oficial de tu cuenta *</span>
                        </p>
                        <button
                          type="button"
                          onClick={handleDetectRegistrationGps}
                          disabled={gpsDetecting}
                          className="min-h-[32px] px-2.5 py-1 rounded-lg bg-[#16b84e] hover:bg-[#13a043] disabled:opacity-60 text-white text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <LocateFixed className="w-3.5 h-3.5" />
                          <span>{gpsDetecting ? 'Ubicando...' : 'Detectar GPS'}</span>
                        </button>
                      </div>
                      {gpsFeedback && (
                        <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                          {gpsFeedback}
                        </p>
                      )}
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            País *
                          </label>
                          <input
                            type="text"
                            readOnly
                            value="Colombia"
                            className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Departamento *
                          </label>
                          <select
                            required
                            value={regDepartment}
                            onChange={(e) => {
                              const nextDept = e.target.value;
                              setRegDepartment(nextDept);
                              const munis = getMunicipalitiesByDepartment(nextDept);
                              if (munis.length > 0) setRegMunicipality(munis[0]);
                            }}
                            className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          >
                            {COLOMBIA_DEPARTMENTS.map((d) => (
                              <option key={d.departamento} value={d.departamento}>
                                {d.departamento}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Ciudad / Municipio *
                          </label>
                          <select
                            required
                            value={regMunicipality}
                            onChange={(e) => setRegMunicipality(e.target.value)}
                            className="w-full min-h-[42px] px-2.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                          >
                            {availableMunicipalities.map((m) => (
                              <option key={m} value={m}>
                                {m}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-slate-400">
                        Tu registro queda asignado exclusivamente a{' '}
                        <b>Vértice Vivo {formatLocationLabel({ department: regDepartment, municipality: regMunicipality })}</b>{' '}
                        para chats, ventas y publicaciones.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Cédula (uso privado) *
                        </label>
                        <input
                          type="text"
                          required
                          value={cedula}
                          onChange={(e) => setCedula(e.target.value)}
                          placeholder="Número de documento"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        />
                      </div>
                      {isLaCruzSelected ? (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Zona / Barrio / Vereda *
                          </label>
                          <select
                            value={zone}
                            onChange={(e) => setZone(e.target.value)}
                            className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                          >
                            {LA_CRUZ_ZONES.map((z) => (
                              <option key={z} value={z}>
                                {z}
                              </option>
                            ))}
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                            Municipio asignado
                          </label>
                          <input
                            type="text"
                            readOnly
                            value={`${regMunicipality}, ${regDepartment}`}
                            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-100 dark:bg-slate-800 text-sm text-slate-700 dark:text-slate-200"
                          />
                        </div>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                        Dirección (uso privado) *
                      </label>
                      <input
                        type="text"
                        required
                        value={address}
                        onChange={(e) => setAddress(e.target.value)}
                        placeholder={`Dirección o referencia en ${regMunicipality}`}
                        className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Edad (≥ 18) *
                        </label>
                        <input
                          type="number"
                          min={18}
                          max={120}
                          required
                          value={age}
                          onChange={(e) => setAge(e.target.value)}
                          placeholder="18+"
                          className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                          Sexo *
                        </label>
                        <select
                          required
                          value={gender}
                          onChange={(e) => setGender(e.target.value)}
                          className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                        >
                          <option value="">Seleccionar...</option>
                          <option value="Masculino">Masculino</option>
                          <option value="Femenino">Femenino</option>
                          <option value="Otro">Otro</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex items-start gap-2 text-xs text-slate-500 dark:text-slate-400 pt-1">
                      <ShieldCheck className="w-4 h-4 text-[#16b84e] shrink-0 mt-0.5" />
                      <span>
                        Tu cédula y dirección se protegen de forma privada y nunca se muestran públicamente en anuncios.
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] px-5 py-3 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-display font-bold text-base shadow-md transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
                >
                  {mode === 'register' && <UserPlus className="w-4 h-4" />}
                  <span>
                    {loading
                      ? 'Procesando...'
                      : mode === 'register'
                      ? 'crear cuenta y entrar'
                      : 'iniciar sesión'}
                  </span>
                </button>
              </form>
            </>
        </div>
      </div>
    </div>
  );
};
