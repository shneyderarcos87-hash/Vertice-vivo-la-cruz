import React, { useState } from 'react';
import { Calculator, Camera, CheckCircle2, FileText, Landmark, Plus } from 'lucide-react';
import { LA_CRUZ_ZONES } from '../constants/assets';
import { incrementLifetimeCounter } from '../lib/lifetimeCounters';
import { encodePostDescription, formatCOP, publishPostDirectly } from '../lib/postMeta';
import { ParsedPost, ProfileRecord } from '../types';
import {
  EMPTY_PHOTO_SLOTS,
  packPhotoSlots,
  PhotoSlots,
  SixPhotoUploader,
} from './SixPhotoUploader';

interface PawnViewProps {
  posts: ParsedPost[];
  pawnServiceEnabled?: boolean;
  pawnActiveDays?: string[];
  pawnScheduleText?: string;
  currentUserId: string | null;
  profile: ProfileRecord | null;
  isGuest: boolean;
  onRefreshPosts: () => void;
  onSelectPost: (post: ParsedPost) => void;
  onRequireAuth: () => void;
}

export const PawnView: React.FC<PawnViewProps> = ({
  posts,
  pawnServiceEnabled = true,
  pawnActiveDays = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  pawnScheduleText = 'Atención de lunes a sábado · Plazos de 15, 30 y 60 días',
  currentUserId,
  profile,
  isGuest,
  onRefreshPosts,
  onSelectPost,
  onRequireAuth,
}) => {
  const pawnPosts = posts.filter((p) => p.category === 'empenos');
  const [title, setTitle] = useState('');
  const [desc, setDesc] = useState('');
  const [requestedAmount, setRequestedAmount] = useState('300000');
  const [termDays, setTermDays] = useState('30');
  const [interestPct, setInterestPct] = useState('5');
  const [installmentsCount, setInstallmentsCount] = useState('3');
  const [paidInstallments, setPaidInstallments] = useState('0');
  const [objHeight, setObjHeight] = useState('');
  const [objDepth, setObjDepth] = useState('');
  const [objWidth, setObjWidth] = useState('');
  const [photoSlots, setPhotoSlots] = useState<PhotoSlots>(EMPTY_PHOTO_SLOTS);
  const [submitting, setSubmitting] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const amountNum = Number(requestedAmount) || 0;
  const pctNum = Math.max(0, Number(interestPct) || 0);
  const cuotasNum = Math.max(1, Math.min(60, Number(installmentsCount) || 1));
  const pagadasNum = Math.max(0, Math.min(cuotasNum, Number(paidInstallments) || 0));
  const monthlyArrendo = Math.round(amountNum * (pctNum / 100));
  const totalArrendo = monthlyArrendo * cuotasNum;
  const totalPayback = amountNum + totalArrendo;
  const monthlyPayment = Math.round(totalPayback / cuotasNum);
  const remainingCuotas = Math.max(0, cuotasNum - pagadasNum);
  const remainingBalance = Math.max(0, totalPayback - pagadasNum * monthlyPayment);

  const todayWeekdayNames = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
  const todayLabel = todayWeekdayNames[new Date().getDay()];
  const isTodayPawnActive = pawnServiceEnabled && pawnActiveDays.includes(todayLabel);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth();
      return;
    }
    if (!pawnServiceEnabled) {
      setMsg('El servicio de empeños está pausado temporalmente por el Gestor Total.');
      return;
    }

    setSubmitting(true);
    setMsg(null);

    const { images, imageLabels } = packPhotoSlots(photoSlots);
    const specs: Record<string, string> = {
      'Préstamo': formatCOP(amountNum),
      'Arrendo mensual (%)': `${pctNum}% (${formatCOP(monthlyArrendo)}/mes)`,
      'Plazo pactado': `${termDays} días`,
      'Total cuotas': `${cuotasNum} (${pagadasNum} pagadas · ${remainingCuotas} pendientes)`,
      'Cuota mensual': formatCOP(monthlyPayment),
      'Total a pagar': formatCOP(totalPayback),
      'Saldo pendiente': formatCOP(remainingBalance),
    };
    if (objHeight.trim()) specs['Altura'] = objHeight.trim();
    if (objDepth.trim()) specs['Profundidad'] = objDepth.trim();
    if (objWidth.trim()) specs['Ancho'] = objWidth.trim();

    const encoded = encodePostDescription(desc, {
      images,
      imageLabels,
      intent: 'empeno',
      authorName: profile?.display_name || 'Solicitante',
      authorAvatar: profile?.avatar_url || undefined,
      pawnTermDays: Number(termDays) || 30,
      pawnInterestPct: pctNum,
      specs,
    });

    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'empenos',
      title: title.trim(),
      description: encoded,
      price: String(amountNum),
      contact: profile?.phone || null,
      zone: profile?.zone || LA_CRUZ_ZONES[0],
    });

    setSubmitting(false);
    if (error) {
      setMsg(`No se pudo registrar el empeño: ${error.message}`);
      return;
    }

    incrementLifetimeCounter('empenos', currentUserId);
    setTitle('');
    setDesc('');
    setObjHeight('');
    setObjDepth('');
    setObjWidth('');
    setPhotoSlots(EMPTY_PHOTO_SLOTS);
    setMsg('Solicitud de empeño publicada con condiciones de contrato y fotos.');
    onRefreshPosts();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Empeños y Prendería
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            {pawnScheduleText} · Acuerdos claros con fotos de los 6 ángulos y contrato visible.
          </p>
        </div>
        <div
          className={`px-3.5 py-2 rounded-xl text-xs font-bold border ${
            isTodayPawnActive
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
              : 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-800 dark:text-amber-200'
          }`}
        >
          {!pawnServiceEnabled
            ? 'Jornada de empeño pausada'
            : isTodayPawnActive
            ? `Hoy (${todayLabel}): Empeño activo`
            : `Hoy (${todayLabel}): Solo recepción en revisión`}
        </div>
      </div>

      {pawnActiveDays.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-600 dark:text-slate-400 mr-1">
            Días activos de empeño:
          </span>
          {pawnActiveDays.map((day) => (
            <span
              key={day}
              className={`px-2.5 py-1 rounded-lg font-bold ${
                day === todayLabel && pawnServiceEnabled
                  ? 'bg-[#16b84e] text-white'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
              }`}
            >
              {day}
            </span>
          ))}
        </div>
      )}

      {/* Interactive Pawn Calculator */}
      <section className="rounded-3xl bg-gradient-to-br from-[#0e2d1b] via-[#132924] to-[#0f172a] border border-emerald-500/40 p-4 sm:p-5 text-white shadow-lg space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display font-extrabold text-base flex items-center gap-2 text-[#ffd62e]">
            <Calculator className="w-5 h-5" />
            <span>Calculadora de Empeño y Arrendos</span>
          </h2>
          <span className="text-[11px] font-bold text-emerald-200">
            Calcula cuotas, arrendo mensual y saldo pendiente
          </span>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
          <label className="text-[11px] font-bold text-emerald-100 space-y-1">
            <span>Préstamo (COP)</span>
            <input
              type="number"
              min={0}
              value={requestedAmount}
              onChange={(e) => setRequestedAmount(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-black/40 border border-white/25 text-white text-sm tabular-nums"
            />
          </label>
          <label className="text-[11px] font-bold text-emerald-100 space-y-1">
            <span>Arrendo mensual (%)</span>
            <input
              type="number"
              min={0}
              max={30}
              step="0.5"
              value={interestPct}
              onChange={(e) => setInterestPct(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-black/40 border border-white/25 text-white text-sm tabular-nums"
            />
          </label>
          <label className="text-[11px] font-bold text-emerald-100 space-y-1">
            <span>N.º de cuotas (meses)</span>
            <input
              type="number"
              min={1}
              max={60}
              value={installmentsCount}
              onChange={(e) => setInstallmentsCount(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-black/40 border border-white/25 text-white text-sm tabular-nums"
            />
          </label>
          <label className="text-[11px] font-bold text-emerald-100 space-y-1">
            <span>Cuotas ya pagadas</span>
            <input
              type="number"
              min={0}
              max={cuotasNum}
              value={paidInstallments}
              onChange={(e) => setPaidInstallments(e.target.value)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-black/40 border border-white/25 text-white text-sm tabular-nums"
            />
          </label>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center pt-1">
          <div className="rounded-2xl bg-black/35 border border-white/15 p-2.5">
            <p className="text-[10px] text-emerald-200 uppercase font-bold">Arrendo / mes</p>
            <p className="font-display font-black text-sm text-[#ffd62e] tabular-nums">{formatCOP(monthlyArrendo)}</p>
          </div>
          <div className="rounded-2xl bg-black/35 border border-white/15 p-2.5">
            <p className="text-[10px] text-emerald-200 uppercase font-bold">Cuota mensual</p>
            <p className="font-display font-black text-sm text-white tabular-nums">{formatCOP(monthlyPayment)}</p>
          </div>
          <div className="rounded-2xl bg-black/35 border border-white/15 p-2.5">
            <p className="text-[10px] text-emerald-200 uppercase font-bold">Total con arrendos</p>
            <p className="font-display font-black text-sm text-emerald-300 tabular-nums">{formatCOP(totalPayback)}</p>
          </div>
          <div className="rounded-2xl bg-black/35 border border-amber-400/35 p-2.5">
            <p className="text-[10px] text-amber-200 uppercase font-bold">Faltan ({remainingCuotas} cuotas)</p>
            <p className="font-display font-black text-sm text-amber-300 tabular-nums">{formatCOP(remainingBalance)}</p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {isGuest ? (
          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 text-center space-y-3 shadow-sm">
            <Landmark className="w-10 h-10 text-[#16b84e] mx-auto" />
            <h2 className="font-display font-bold text-lg text-slate-900 dark:text-white">
              Empeños y Prendería · Solo usuarios registrados
            </h2>
            <p className="text-sm text-slate-500 dark:text-slate-400 max-w-md mx-auto">
              En modo invitado puedes observar los artículos publicados sin valores. Inicia sesión para registrar un empeño o consultar condiciones.
            </p>
            <button
              type="button"
              onClick={onRequireAuth}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-sm cursor-pointer"
            >
              iniciar sesión
            </button>
          </div>
        ) : (
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm"
        >
          <h2 className="font-display font-bold text-base flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#16b84e]" />
            <span>Registrar artículo en empeño</span>
          </h2>

          {!pawnServiceEnabled && (
            <div className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 text-xs text-amber-900 dark:text-amber-200">
              Las nuevas solicitudes de empeño están pausadas por el Gestor Total en este momento.
            </div>
          )}

          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Artículo en garantía (ej. Televisor LG 43 pulgadas)"
            className="w-full min-h-[44px] px-3.5 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />

          <textarea
            required
            rows={3}
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Marca, estado físico, accesorios incluidos y número de serie..."
            className="w-full p-3.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
          />

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <input
              type="text"
              value={objHeight}
              onChange={(e) => setObjHeight(e.target.value)}
              placeholder="Altura (ej. 55 cm)"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={objDepth}
              onChange={(e) => setObjDepth(e.target.value)}
              placeholder="Profundidad (ej. 12 cm)"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
            <input
              type="text"
              value={objWidth}
              onChange={(e) => setObjWidth(e.target.value)}
              placeholder="Ancho (ej. 96 cm)"
              className="min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Monto solicitado (COP)
              </label>
              <input
                type="number"
                required
                value={requestedAmount}
                onChange={(e) => setRequestedAmount(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Plazo (días)
              </label>
              <select
                value={termDays}
                onChange={(e) => setTermDays(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
              >
                <option value="15">15 días</option>
                <option value="30">30 días</option>
                <option value="60">60 días</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Interés acordado (%)
              </label>
              <input
                type="number"
                min={1}
                max={20}
                value={interestPct}
                onChange={(e) => setInterestPct(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm tabular-nums"
              />
            </div>
          </div>

          <SixPhotoUploader
            userId={currentUserId}
            slots={photoSlots}
            onChange={setPhotoSlots}
            title="Fotos del artículo (6 ángulos: Frontal, Atrás, Arriba, Abajo, Izquierda y Derecha)"
            compact
          />

          {/* Visible Contract Summary */}
          <div className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-4 text-xs space-y-1.5">
            <p className="font-display font-bold text-sm flex items-center gap-1.5 text-slate-900 dark:text-white">
              <FileText className="w-4 h-4 text-[#16b84e]" />
              <span>Resumen de condiciones visibles</span>
            </p>
            <p className="text-slate-600 dark:text-slate-400">
              Valor prestado: <b className="tabular-nums">{formatCOP(amountNum)}</b> · Plazo:{' '}
              <b>{termDays} días</b> · Interés: <b>{pctNum}%</b>
            </p>
            <p className="text-slate-800 dark:text-slate-200 font-semibold">
              Total para recuperar la prenda: <span className="text-[#16b84e] tabular-nums">{formatCOP(totalPayback)}</span>
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full min-h-[48px] px-5 py-3 rounded-2xl bg-[#16b84e] hover:bg-[#13a043] text-white font-display font-bold text-sm transition-colors cursor-pointer"
          >
            {submitting ? 'Guardando...' : 'Publicar solicitud de empeño'}
          </button>

          {msg && (
            <p className="text-xs text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{msg}</span>
            </p>
          )}
        </form>
        )}

        <div className="lg:col-span-5 space-y-3">
          <h2 className="font-display font-bold text-base">Artículos publicados en empeño</h2>
          {pawnPosts.length === 0 ? (
            <div className="rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-6 text-center text-sm text-slate-500">
              <Landmark className="w-7 h-7 text-slate-400 mx-auto mb-2" />
              No hay empeños activos publicados en este momento.
            </div>
          ) : (
            pawnPosts.map((p) => {
              const thumb = p.meta.images?.[0];
              const imgCount = p.meta.images?.length || 0;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => onSelectPost(p)}
                  className="w-full text-left p-3.5 rounded-2xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60 transition-colors cursor-pointer flex items-center gap-3.5"
                >
                  <div className="relative w-16 h-16 rounded-xl bg-slate-100 dark:bg-slate-900 overflow-hidden flex items-center justify-center shrink-0">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Landmark className="w-6 h-6 text-slate-400" />
                    )}
                    {imgCount > 1 && (
                      <span className="absolute bottom-1 right-1 px-1 rounded bg-black/70 text-white text-[10px] font-bold inline-flex items-center gap-0.5 tabular-nums">
                        <Camera className="w-2.5 h-2.5" />
                        {imgCount}
                      </span>
                    )}
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white truncate">
                        {p.title}
                      </h3>
                      <span className="font-display font-bold text-xs sm:text-sm text-[#16b84e] tabular-nums shrink-0">
                        {isGuest ? 'Valor reservado' : formatCOP(p.price)}
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {p.cleanDescription}
                    </p>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
