import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  Briefcase,
  CheckCircle2,
  Globe,
  Inbox,
  Info,
  Lock,
  LogOut,
  Send,
  ShieldCheck,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { encodePostDescription, publishPostDirectly } from '../lib/postMeta';
import { AppVisualSettings, ParsedPost, ProfileRecord } from '../types';

interface MarketIndex {
  id: string;
  region: 'colombia' | 'eeuu' | 'europa';
  symbol: string;
  name: string;
  exchange: string;
  currency: string;
  points: number[];
  labels: string[];
  changePct: number;
  note: string;
}

const MARKET_INDICES: MarketIndex[] = [
  {
    id: 'colcap',
    region: 'colombia',
    symbol: 'MSCI COLCAP',
    name: 'Bolsa de Valores de Colombia',
    exchange: 'BVC · Bogotá',
    currency: 'PTS',
    points: [1312, 1326, 1319, 1344, 1358, 1351, 1372, 1388, 1379, 1402, 1418, 1431],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 9.07,
    note: 'Principales emisores colombianos (Bancolombia, Ecopetrol, ISA, Grupo Argos).',
  },
  {
    id: 'bvc-ecopetrol',
    region: 'colombia',
    symbol: 'ECOPETROL / BVC',
    name: 'Referencia Energía & Finanzas CO',
    exchange: 'BVC · Referencia',
    currency: 'IDX',
    points: [100, 103, 101, 98, 104, 107, 105, 109, 112, 110, 114, 117],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 17.0,
    note: 'Índice ilustrativo del comportamiento del sector energético y bancario nacional.',
  },
  {
    id: 'sp500',
    region: 'eeuu',
    symbol: 'S&P 500',
    name: 'Standard & Poor’s 500',
    exchange: 'NYSE / NASDAQ · EE. UU.',
    currency: 'PTS',
    points: [4845, 4960, 5120, 5035, 5210, 5340, 5415, 5380, 5590, 5710, 5865, 5942],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 22.64,
    note: 'Las 500 empresas más grandes que cotizan en bolsas estadounidenses.',
  },
  {
    id: 'nasdaq',
    region: 'eeuu',
    symbol: 'NASDAQ 100',
    name: 'Índice Tecnológico NASDAQ',
    exchange: 'NASDAQ · EE. UU.',
    currency: 'PTS',
    points: [17120, 17640, 18110, 17590, 18620, 19380, 19240, 19110, 19980, 20340, 20920, 21450],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 25.29,
    note: 'Sector tecnológico, semiconductores, software y economía digital global.',
  },
  {
    id: 'dow',
    region: 'eeuu',
    symbol: 'DOW JONES',
    name: 'Dow Jones Industrial Average',
    exchange: 'NYSE · EE. UU.',
    currency: 'PTS',
    points: [38150, 38620, 39180, 38490, 39240, 39510, 40420, 40960, 41890, 42410, 43680, 44120],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 15.65,
    note: '30 compañías industriales, comerciales y de consumo líderes en EE. UU.',
  },
  {
    id: 'eurostoxx',
    region: 'europa',
    symbol: 'EURO STOXX 50',
    name: 'Zona Euro Blue Chips',
    exchange: 'Euronext / Europa',
    currency: 'PTS',
    points: [4620, 4790, 4980, 4910, 5020, 4950, 4880, 4940, 5010, 4960, 4895, 5042],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 9.13,
    note: 'Las 50 empresas de mayor capitalización bursátil en la Eurozona.',
  },
  {
    id: 'dax',
    region: 'europa',
    symbol: 'DAX 40',
    name: 'Bolsa de Fráncfort',
    exchange: 'XETRA · Alemania',
    currency: 'PTS',
    points: [16910, 17420, 18160, 17930, 18590, 18340, 18520, 18890, 19240, 19410, 19620, 20110],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 18.92,
    note: 'Industria automotriz, ingeniería, seguros y química alemana.',
  },
  {
    id: 'ftse100',
    region: 'europa',
    symbol: 'FTSE 100',
    name: 'Bolsa de Londres',
    exchange: 'LSE · Reino Unido',
    currency: 'PTS',
    points: [7610, 7640, 7890, 8110, 8290, 8180, 8240, 8310, 8270, 8190, 8260, 8345],
    labels: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
    changePct: 9.66,
    note: 'Principales corporaciones multinacionales listadas en Londres.',
  },
];

interface BolsaViewProps {
  visualSettings?: AppVisualSettings;
  posts?: ParsedPost[];
  currentUserId?: string | null;
  profile?: ProfileRecord | null;
  isGuest?: boolean;
  onRefreshPosts?: () => void;
  onRequireAuth?: () => void;
  onUpdateBolsaNotice?: (notice: string) => void;
  onBack?: () => void;
}

const REGION_META = {
  colombia: { label: 'Colombia (BVC)', flag: 'CO', color: '#ffd62e', stroke: '#16b84e' },
  eeuu: { label: 'Estados Unidos', flag: 'US', color: '#38bdf8', stroke: '#0ea5e9' },
  europa: { label: 'Europa', flag: 'EU', color: '#a78bfa', stroke: '#8b5cf6' },
} as const;

const BOLSA_OVERRIDES_KEY = 'vv_bolsa_index_overrides_v1';

export const BolsaView: React.FC<BolsaViewProps> = ({
  visualSettings,
  posts = [],
  currentUserId = null,
  profile = null,
  isGuest = false,
  onRefreshPosts,
  onRequireAuth,
  onUpdateBolsaNotice,
  onBack,
}) => {
  const [region, setRegion] = useState<'colombia' | 'eeuu' | 'europa'>('colombia');
  const [selectedId, setSelectedId] = useState<string>('colcap');

  // Gestor de Bolsa (scoped strictly to BolsaView)
  const expectedName = (visualSettings?.bolsaManagerName || '').trim();
  const expectedEmail = (visualSettings?.bolsaManagerEmail || '').trim().toLowerCase();
  const expectedPass = (visualSettings?.bolsaManagerPassword || '').trim();

  const [gestorModalOpen, setGestorModalOpen] = useState(false);
  const [gestorUnlocked, setGestorUnlocked] = useState(false);
  const [loginName, setLoginName] = useState('');
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPass, setLoginPass] = useState('');
  const [loginError, setLoginError] = useState<string | null>(null);

  // Market reference overrides edited by Gestor de Bolsa
  const [overrides, setOverrides] = useState<Record<string, { lastVal?: number; changePct?: number; note?: string }>>(() => {
    try {
      const raw = localStorage.getItem(BOLSA_OVERRIDES_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch {
      return {};
    }
  });
  const [editVal, setEditVal] = useState('');
  const [editPct, setEditPct] = useState('');
  const [editNote, setEditNote] = useState('');
  const [managerNoticeDraft, setManagerNoticeDraft] = useState(visualSettings?.bolsaMarketNotice || '');
  const [managerSavedMsg, setManagerSavedMsg] = useState<string | null>(null);

  // User inquiry form
  const [inquiryOpen, setInquiryOpen] = useState(false);
  const [inquiryType, setInquiryType] = useState('Invertir');
  const [inquiryAmount, setInquiryAmount] = useState('');
  const [inquiryPhone, setInquiryPhone] = useState(profile?.phone || '');
  const [inquiryMessage, setInquiryMessage] = useState('');
  const [sendingInquiry, setSendingInquiry] = useState(false);
  const [inquiryFeedback, setInquiryFeedback] = useState<{ text: string; isError?: boolean } | null>(null);

  const effectiveIndices = useMemo(
    () =>
      MARKET_INDICES.map((item) => {
        const ov = overrides[item.id];
        if (!ov) return item;
        const pts = [...item.points];
        if (typeof ov.lastVal === 'number' && ov.lastVal > 0) {
          pts[pts.length - 1] = ov.lastVal;
        }
        return {
          ...item,
          points: pts,
          changePct: typeof ov.changePct === 'number' ? ov.changePct : item.changePct,
          note: ov.note?.trim() ? ov.note : item.note,
        };
      }),
    [overrides]
  );

  const inboxMessages = useMemo(
    () =>
      posts
        .filter((p) => p.category === 'bolsa_inbox')
        .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()),
    [posts]
  );

  const regionIndices = useMemo(
    () => effectiveIndices.filter((item) => item.region === region),
    [effectiveIndices, region]
  );

  const activeIndex = useMemo(() => {
    const match = regionIndices.find((item) => item.id === selectedId);
    return match || regionIndices[0];
  }, [regionIndices, selectedId]);

  const handleGestorLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(null);
    if (!expectedEmail || !expectedPass) {
      setLoginError(
        `El acceso para ${expectedName} aún no tiene correo y contraseña asignados. El Gestor Total debe configurarlos primero en el panel de administración.`
      );
      return;
    }
    const nameMatch = loginName.trim().toLowerCase() === expectedName.toLowerCase();
    const emailMatch = loginEmail.trim().toLowerCase() === expectedEmail;
    const passMatch = loginPass === expectedPass;
    if (!nameMatch || !emailMatch || !passMatch) {
      setLoginError('Datos incorrectos. Verifica nombre de usuario, correo y contraseña.');
      return;
    }
    setGestorUnlocked(true);
    setGestorModalOpen(false);
    setLoginPass('');
    setEditVal(String(activeIndex.points[activeIndex.points.length - 1]));
    setEditPct(String(activeIndex.changePct));
    setEditNote(activeIndex.note);
  };

  const handleSaveOverride = (e: React.FormEvent) => {
    e.preventDefault();
    const parsedVal = Number(editVal);
    const parsedPct = Number(editPct);
    const next = {
      ...overrides,
      [activeIndex.id]: {
        lastVal: Number.isFinite(parsedVal) && parsedVal > 0 ? parsedVal : undefined,
        changePct: Number.isFinite(parsedPct) ? parsedPct : undefined,
        note: editNote.trim() || activeIndex.note,
      },
    };
    setOverrides(next);
    try {
      localStorage.setItem(BOLSA_OVERRIDES_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    if (onUpdateBolsaNotice) {
      onUpdateBolsaNotice(managerNoticeDraft.trim());
    }
    setManagerSavedMsg(`¡Actualizado ${activeIndex.symbol} y comunicado de Bolsa!`);
    setTimeout(() => setManagerSavedMsg(null), 3500);
  };

  const handleSendInquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUserId || isGuest) {
      onRequireAuth?.();
      return;
    }
    if (!inquiryMessage.trim()) {
      setInquiryFeedback({ text: 'Escribe tu consulta o interés de inversión.', isError: true });
      return;
    }
    setSendingInquiry(true);
    setInquiryFeedback(null);
    const encoded = encodePostDescription(inquiryMessage.trim(), {
      authorName: profile?.display_name || 'Inversionista',
      authorAvatar: profile?.avatar_url || undefined,
      specs: {
        Tipo: inquiryType,
        Índice: activeIndex.symbol,
        MontoRef: inquiryAmount.trim() || 'Por definir',
        Teléfono: inquiryPhone.trim() || profile?.phone || 'Sin teléfono',
      },
    });
    const { error } = await publishPostDirectly({
      owner_id: currentUserId,
      category: 'bolsa_inbox',
      title: `${inquiryType} · ${activeIndex.symbol}`,
      description: encoded,
      price: inquiryAmount.trim() || null,
      contact: inquiryPhone.trim() || profile?.phone || null,
      zone: profile?.zone || 'La Cruz',
    });
    setSendingInquiry(false);
    if (error) {
      setInquiryFeedback({ text: `No se pudo enviar: ${error.message}`, isError: true });
      return;
    }
    setInquiryMessage('');
    setInquiryAmount('');
    setInquiryOpen(false);
    setInquiryFeedback({ text: `Tu solicitud fue enviada al Gestor de Bolsa (${expectedName}).` });
    onRefreshPosts?.();
  };

  const handleSelectRegion = (next: 'colombia' | 'eeuu' | 'europa') => {
    setRegion(next);
    const first = MARKET_INDICES.find((i) => i.region === next);
    if (first) setSelectedId(first.id);
  };

  // Build SVG path for the selected index
  const chartGeom = useMemo(() => {
    const pts = activeIndex.points;
    const min = Math.min(...pts);
    const max = Math.max(...pts);
    const pad = Math.max((max - min) * 0.14, 1);
    const yMin = min - pad;
    const yMax = max + pad;
    const width = 640;
    const height = 220;
    const coords = pts.map((val, idx) => {
      const x = 36 + (idx / Math.max(pts.length - 1, 1)) * (width - 56);
      const y = height - 28 - ((val - yMin) / (yMax - yMin)) * (height - 48);
      return { x, y, val, label: activeIndex.labels[idx] };
    });
    const linePath = coords
      .map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L ${coords[coords.length - 1].x.toFixed(1)} ${height - 28} L ${coords[0].x.toFixed(1)} ${height - 28} Z`;
    return { coords, linePath, areaPath, width, height, min, max };
  }, [activeIndex]);

  const lastValue = activeIndex.points[activeIndex.points.length - 1];
  const strokeColor = REGION_META[activeIndex.region].stroke;

  return (
    <div className="space-y-5 vv-fade-up">
      {/* Banner Próximamente */}
      <section className="rounded-3xl overflow-hidden border border-emerald-200 dark:border-emerald-900/60 bg-gradient-to-br from-[#072d17] via-[#0d4a26] to-[#111820] text-white p-5 sm:p-7 shadow-md">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="flex items-center gap-2">
              {onBack && (
                <button
                  type="button"
                  onClick={onBack}
                  aria-label="Volver al inicio"
                  className="w-9 h-9 rounded-full border border-white/30 bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#ffd62e]">
                <Lock className="w-3.5 h-3.5" />
                Módulo en preparación · Próximamente
              </span>
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight">
              Próximamente invertiremos en la bolsa de valores
            </h1>
            <p className="text-sm text-emerald-50/90 leading-relaxed">
              ¡Parce, ya estamos cuadrando este módulo! Por ahora puedes revisar el mapa de
              referencia de los principales índices de <b>Colombia</b>, <b>Estados Unidos</b> y{' '}
              <b>Europa</b>. Las funciones de compra, venta e inversión estarán habilitadas muy
              pronto.
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 border border-white/20 px-4 py-3 text-right shrink-0">
            <p className="text-[11px] text-emerald-100 uppercase font-semibold">Mercados</p>
            <p className="font-display text-xl font-extrabold text-[#ffd62e] tabular-nums">
              CO · EE. UU. · EU
            </p>
            <p className="text-[11px] text-white/75">Vista solo lectura</p>
          </div>
        </div>
      </section>

      {/* Selector de región */}
      <div className="flex flex-wrap items-center gap-2">
        {(['colombia', 'eeuu', 'europa'] as const).map((key) => {
          const active = region === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => handleSelectRegion(key)}
              className={`min-h-[44px] px-4 py-2 rounded-2xl text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer whitespace-nowrap shrink-0 border ${
                active
                  ? 'bg-[#16b84e] text-white border-[#16b84e] shadow-sm'
                  : 'bg-white dark:bg-[#161f27] text-slate-700 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/60'
              }`}
            >
              <Globe className="w-4 h-4" />
              <span>{REGION_META[key].label}</span>
            </button>
          );
        })}
      </div>

      {/* Tarjetas de índices */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {regionIndices.map((idx) => {
          const current = idx.points[idx.points.length - 1];
          const isPositive = idx.changePct >= 0;
          const isSelected = activeIndex.id === idx.id;
          return (
            <button
              key={idx.id}
              type="button"
              onClick={() => setSelectedId(idx.id)}
              className={`text-left rounded-2xl p-4 border cursor-pointer space-y-2 ${
                isSelected
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-[#16b84e] shadow-sm'
                  : 'bg-white dark:bg-[#161f27] border-slate-200 dark:border-slate-800 hover:border-[#16b84e]/50'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    {idx.exchange}
                  </p>
                  <p className="font-display font-extrabold text-sm text-slate-900 dark:text-white">
                    {idx.symbol}
                  </p>
                </div>
                <span
                  className={`inline-flex items-center gap-1 text-xs font-extrabold tabular-nums ${
                    isPositive
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isPositive ? (
                    <TrendingUp className="w-3.5 h-3.5" />
                  ) : (
                    <TrendingDown className="w-3.5 h-3.5" />
                  )}
                  {isPositive ? '+' : ''}
                  {idx.changePct.toFixed(2)}%
                </span>
              </div>
              <p className="font-display text-2xl font-extrabold tabular-nums text-slate-900 dark:text-white">
                {current.toLocaleString('es-CO')}{' '}
                <span className="text-xs font-semibold text-slate-500">{idx.currency}</span>
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">{idx.name}</p>
            </button>
          );
        })}
      </div>

      {/* Gráfica principal SVG */}
      <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Mapa de valores · {activeIndex.exchange}
            </p>
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-900 dark:text-white">
              {activeIndex.symbol} — {activeIndex.name}
            </h2>
          </div>
          <div className="text-left sm:text-right">
            <p className="font-display text-2xl font-extrabold tabular-nums text-[#16b84e]">
              {lastValue.toLocaleString('es-CO')} {activeIndex.currency}
            </p>
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 tabular-nums">
              Variación anual ref.: {activeIndex.changePct >= 0 ? '+' : ''}
              {activeIndex.changePct.toFixed(2)}%
            </p>
          </div>
        </div>

        <div className="w-full overflow-x-auto">
          <svg
            viewBox={`0 0 ${chartGeom.width} ${chartGeom.height}`}
            className="w-full min-w-[320px] h-auto"
            role="img"
            aria-label={`Gráfica de referencia de ${activeIndex.symbol}`}
          >
            <defs>
              <linearGradient id={`bolsaGrad-${activeIndex.id}`} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={strokeColor} stopOpacity="0.35" />
                <stop offset="100%" stopColor={strokeColor} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 0.25, 0.5, 0.75, 1].map((t) => {
              const y = 20 + t * (chartGeom.height - 48);
              const val = Math.round(chartGeom.max - t * (chartGeom.max - chartGeom.min));
              return (
                <g key={t}>
                  <line
                    x1="36"
                    y1={y}
                    x2={chartGeom.width - 20}
                    y2={y}
                    stroke="currentColor"
                    strokeOpacity="0.1"
                    strokeDasharray="4 4"
                  />
                  <text
                    x="32"
                    y={y + 4}
                    textAnchor="end"
                    fontSize="9"
                    fill="currentColor"
                    fillOpacity="0.55"
                  >
                    {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                  </text>
                </g>
              );
            })}
            <path d={chartGeom.areaPath} fill={`url(#bolsaGrad-${activeIndex.id})`} />
            <path
              d={chartGeom.linePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            {chartGeom.coords.map((c, idx) => (
              <g key={idx}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={idx === chartGeom.coords.length - 1 ? 5 : 3}
                  fill={strokeColor}
                  stroke="#fff"
                  strokeWidth="1.5"
                />
                <text
                  x={c.x}
                  y={chartGeom.height - 10}
                  textAnchor="middle"
                  fontSize="10"
                  fill="currentColor"
                  fillOpacity="0.6"
                >
                  {c.label}
                </text>
              </g>
            ))}
          </svg>
        </div>

        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-start gap-2">
          <Info className="w-4 h-4 shrink-0 mt-0.5 text-[#16b84e]" />
          <span>
            {activeIndex.note} Gráfica construida con valores históricos de referencia solo con
            fines informativos; no constituye recomendación ni operación financiera en tiempo real.
          </span>
        </p>
      </section>

      {visualSettings?.bolsaMarketNotice?.trim() && (
        <div className="rounded-2xl bg-amber-50 dark:bg-amber-950/35 border border-amber-300 dark:border-amber-800 px-4 py-3 text-xs sm:text-sm text-amber-900 dark:text-amber-100">
          <span className="font-extrabold">Comunicado del Gestor de Bolsa ({expectedName}): </span>
          {visualSettings.bolsaMarketNotice}
        </div>
      )}

      {inquiryFeedback && (
        <div
          className={`rounded-2xl px-4 py-3 text-xs font-semibold border flex items-center gap-2 ${
            inquiryFeedback.isError
              ? 'bg-amber-50 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800 text-amber-700 dark:text-amber-300'
              : 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{inquiryFeedback.text}</span>
        </div>
      )}

      {/* Acciones / Solicitud de inversión al Gestor de Bolsa */}
      <section className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display font-bold text-sm sm:text-base text-slate-900 dark:text-white">
              Solicitudes y consultas de inversión
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Envía tu interés directamente al gestor asignado ({expectedName}).
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              if (!currentUserId || isGuest) {
                onRequireAuth?.();
                return;
              }
              setInquiryOpen((v) => !v);
            }}
            className="min-h-[40px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{inquiryOpen ? 'Cerrar' : 'Escribir al Gestor'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Invertir', icon: TrendingUp },
            { label: 'Comprar acciones', icon: ShoppingCart },
            { label: 'Portafolio', icon: Briefcase },
            { label: 'Alertas', icon: Bell },
          ].map((btn) => {
            const Icon = btn.icon;
            return (
              <button
                key={btn.label}
                type="button"
                onClick={() => {
                  if (!currentUserId || isGuest) {
                    onRequireAuth?.();
                    return;
                  }
                  setInquiryType(btn.label);
                  setInquiryOpen(true);
                }}
                className="min-h-[60px] rounded-2xl border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] bg-slate-50 dark:bg-slate-900/60 text-slate-800 dark:text-slate-100 px-3 py-3 flex flex-col items-center justify-center gap-1 cursor-pointer transition-colors"
              >
                <Icon className="w-4 h-4 text-[#16b84e]" />
                <span className="text-xs font-bold">{btn.label}</span>
                <span className="text-[10px] text-[#16b84e] font-semibold">Consultar</span>
              </button>
            );
          })}
        </div>

        {inquiryOpen && (
          <form
            onSubmit={handleSendInquiry}
            className="rounded-2xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 p-4 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Tema
                </label>
                <select
                  value={inquiryType}
                  onChange={(e) => setInquiryType(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                >
                  <option value="Invertir">Invertir en bolsa</option>
                  <option value="Comprar acciones">Comprar acciones</option>
                  <option value="Portafolio">Armar portafolio</option>
                  <option value="Alertas">Alertas de mercado</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Monto estimado (opcional)
                </label>
                <input
                  type="text"
                  value={inquiryAmount}
                  onChange={(e) => setInquiryAmount(e.target.value)}
                  placeholder="Ej: $500.000 COP"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                  WhatsApp / Teléfono
                </label>
                <input
                  type="tel"
                  value={inquiryPhone}
                  onChange={(e) => setInquiryPhone(e.target.value)}
                  placeholder="Número de contacto"
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
                Mensaje para {expectedName} *
              </label>
              <textarea
                rows={3}
                required
                value={inquiryMessage}
                onChange={(e) => setInquiryMessage(e.target.value)}
                placeholder={`Escribe tu consulta sobre ${activeIndex.symbol}, plazos o dudas...`}
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={sendingInquiry}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
            >
              {sendingInquiry ? 'Enviando...' : `Enviar solicitud a ${expectedName}`}
            </button>
          </form>
        )}
      </section>

      {/* Panel exclusivo del Gestor de Bolsa (desbloqueado solo con 3 campos correctos) */}
      {gestorUnlocked && (
        <section className="rounded-3xl bg-gradient-to-br from-[#0d2818] to-[#111920] text-white border-2 border-[#ffd62e] p-5 space-y-5 shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-[#ffd62e] inline-flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>Panel exclusivo · Gestor de Bolsa</span>
              </p>
              <h3 className="font-display text-lg font-extrabold">
                Bienvenido, {expectedName}
              </h3>
              <p className="text-xs text-emerald-100/80">
                Acceso limitado únicamente al módulo de Bolsa de Valores.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setGestorUnlocked(false)}
              className="min-h-[38px] px-3.5 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>

          {managerSavedMsg && (
            <div className="rounded-xl bg-emerald-500/20 border border-emerald-400/50 px-3 py-2 text-xs font-semibold text-emerald-100">
              {managerSavedMsg}
            </div>
          )}

          {/* Editar referencia del índice activo y comunicado */}
          <form onSubmit={handleSaveOverride} className="space-y-3 rounded-2xl bg-white/5 border border-white/10 p-4">
            <h4 className="font-display font-bold text-sm text-[#ffd62e]">
              Editar referencia de {activeIndex.symbol}
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] text-emerald-100 mb-1">Valor actual ref.</label>
                <input
                  type="number"
                  step="any"
                  value={editVal}
                  onChange={(e) => setEditVal(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 border border-white/20 text-white text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] text-emerald-100 mb-1">Variación anual (%)</label>
                <input
                  type="number"
                  step="any"
                  value={editPct}
                  onChange={(e) => setEditPct(e.target.value)}
                  className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 border border-white/20 text-white text-xs"
                />
              </div>
            </div>
            <div>
              <label className="block text-[11px] text-emerald-100 mb-1">Nota informativa del índice</label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 border border-white/20 text-white text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] text-emerald-100 mb-1">
                Comunicado general visible en Bolsa
              </label>
              <input
                type="text"
                value={managerNoticeDraft}
                onChange={(e) => setManagerNoticeDraft(e.target.value)}
                placeholder="Ej: Esta semana recomendamos revisar acciones del sector energético..."
                className="w-full min-h-[38px] px-3 rounded-xl bg-slate-900 border border-white/20 text-white text-xs"
              />
            </div>
            <button
              type="submit"
              className="min-h-[40px] px-4 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer"
            >
              Guardar cambios de Bolsa
            </button>
          </form>

          {/* Bandeja de entrada de interesados en invertir */}
          <div className="space-y-2.5">
            <h4 className="font-display font-bold text-sm text-white inline-flex items-center gap-2">
              <Inbox className="w-4 h-4 text-[#ffd62e]" />
              <span>Bandeja de solicitudes ({inboxMessages.length})</span>
            </h4>
            {inboxMessages.length === 0 ? (
              <p className="text-xs text-emerald-100/70 rounded-xl bg-white/5 p-4 text-center">
                Aún no han llegado solicitudes de inversión.
              </p>
            ) : (
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {inboxMessages.map((msg) => {
                  const waDigits = (msg.contact || '').replace(/\D/g, '');
                  const waUrl = waDigits
                    ? `https://wa.me/${waDigits.length === 10 ? `57${waDigits}` : waDigits}?text=${encodeURIComponent(
                        `Hola ${msg.meta.authorName || ''}, soy ${expectedName}, Gestor de Bolsa de Vértice Vivo. Recibí tu consulta sobre ${msg.title}.`
                      )}`
                    : null;
                  return (
                    <div
                      key={msg.id}
                      className="rounded-2xl bg-white/10 border border-white/15 p-3.5 space-y-1.5 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-[#ffd62e]">{msg.title}</span>
                        <span className="text-[10px] text-emerald-100/70">
                          {new Date(msg.created_at).toLocaleString('es-CO')}
                        </span>
                      </div>
                      <p className="text-white/95">{msg.cleanDescription}</p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px] text-emerald-100/80">
                        <span>
                          De: <b>{msg.meta.authorName || 'Usuario'}</b> · Monto:{' '}
                          <b>{msg.meta.specs?.MontoRef || msg.price || 'Por definir'}</b>
                        </span>
                        {waUrl && (
                          <a
                            href={waUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="px-2.5 py-1 rounded-lg bg-[#16b84e] text-white font-bold"
                          >
                            Responder WhatsApp
                          </a>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>
      )}

      {/* Botón Gestor en la parte inferior */}
      <div className="pt-2 flex justify-center">
        <button
          type="button"
          onClick={() => {
            if (gestorUnlocked) {
              setGestorUnlocked(false);
            } else {
              setLoginError(null);
              setGestorModalOpen((v) => !v);
            }
          }}
          className="min-h-[42px] px-5 rounded-2xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#161f27] hover:border-[#16b84e] text-xs font-extrabold text-slate-700 dark:text-slate-200 inline-flex items-center gap-2 shadow-sm cursor-pointer"
        >
          <ShieldCheck className="w-4 h-4 text-[#16b84e]" />
          <span>{gestorUnlocked ? 'Cerrar sesión de Gestor' : 'Gestor'}</span>
        </button>
      </div>

      {/* Formulario de ingreso Gestor (3 campos: Usuario, Correo, Contraseña) */}
      {gestorModalOpen && !gestorUnlocked && (
        <form
          onSubmit={handleGestorLogin}
          className="max-w-md mx-auto rounded-3xl bg-white dark:bg-[#161f27] border-2 border-[#16b84e] p-5 space-y-3 shadow-lg"
        >
          <div className="text-center space-y-0.5">
            <h4 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
              Acceso Gestor de Bolsa
            </h4>
            <p className="text-[11px] text-slate-500">
              Asignado exclusivamente por el Gestor Total para administrar este módulo.
            </p>
          </div>
          {loginError && (
            <p className="text-xs font-semibold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 rounded-xl px-3 py-2">
              {loginError}
            </p>
          )}
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Usuario (nombre completo)
            </label>
            <input
              type="text"
              required
              value={loginName}
              onChange={(e) => setLoginName(e.target.value)}
              placeholder="Ej: Nombre del gestor"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Correo electrónico
            </label>
            <input
              type="email"
              required
              value={loginEmail}
              onChange={(e) => setLoginEmail(e.target.value)}
              placeholder="correo@ejemplo.com"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300 mb-1">
              Contraseña
            </label>
            <input
              type="password"
              required
              value={loginPass}
              onChange={(e) => setLoginPass(e.target.value)}
              placeholder="Contraseña asignada"
              className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={() => setGestorModalOpen(false)}
              className="flex-1 min-h-[40px] rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-bold cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              className="flex-1 min-h-[40px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-extrabold cursor-pointer"
            >
              Ingresar
            </button>
          </div>
        </form>
      )}
    </div>
  );
};
