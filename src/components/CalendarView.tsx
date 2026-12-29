import React, { useMemo, useState } from 'react';
import {
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gavel,
  MapPin,
  MessageCircle,
  Plus,
  Trash2,
} from 'lucide-react';
import { syncAppUnreadBadge } from '../lib/appBadge';
import { AppScreen, ParsedPost } from '../types';

export interface CalendarNoteItem {
  id: string;
  date: string; // YYYY-MM-DD
  title: string;
  time?: string;
  kind:
    | 'personal'
    | 'especial'
    | 'festivo'
    | 'comunidad'
    | 'feria'
    | 'pago'
    | 'cita'
    | 'subasta'
    | 'empeno';
  notes?: string;
  alarmEnabled?: boolean;
  createdAt: string;
}

interface CalendarViewProps {
  posts: ParsedPost[];
  notes: CalendarNoteItem[];
  auctionScheduleText: string;
  isGuest: boolean;
  onAddNote: (note: CalendarNoteItem) => Promise<void>;
  onDeleteNote: (noteId: string) => Promise<void>;
  onSelectPost: (post: ParsedPost) => void;
  onNavigate: (screen: AppScreen, filterCategory?: string) => void;
  onRequireAuth: () => void;
}

const MONTH_NAMES = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
];

const WEEKDAYS_SHORT = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];

const NOTE_KIND_LABELS: Record<CalendarNoteItem['kind'], string> = {
  personal: 'Recordatorio azul',
  especial: 'Fecha especial',
  festivo: 'Festivo',
  comunidad: 'Evento de comunidad',
  feria: 'Feria / Evento',
  pago: 'Pago / Cobro',
  cita: 'Cita / Mandado',
  subasta: 'Subasta / Remate',
  empeno: 'Empeño / Vencimiento',
};

const NOTE_KIND_DOT_COLOR: Record<CalendarNoteItem['kind'], string> = {
  personal: 'bg-sky-500',
  cita: 'bg-sky-500',
  pago: 'bg-sky-500',
  empeno: 'bg-sky-500',
  especial: 'bg-[#ffd62e]',
  festivo: 'bg-[#ffd62e]',
  subasta: 'bg-amber-500',
  comunidad: 'bg-[#16b84e]',
  feria: 'bg-[#16b84e]',
};

const NOTE_KIND_TEXT_COLOR: Record<CalendarNoteItem['kind'], string> = {
  personal: 'text-sky-600 dark:text-sky-400',
  cita: 'text-sky-600 dark:text-sky-400',
  pago: 'text-sky-600 dark:text-sky-400',
  empeno: 'text-sky-600 dark:text-sky-400',
  especial: 'text-[#ffd62e]',
  festivo: 'text-[#ffd62e]',
  subasta: 'text-amber-600 dark:text-[#ffd62e]',
  comunidad: 'text-[#16b84e]',
  feria: 'text-[#16b84e]',
};

const COLOMBIA_FIXED_EVENTS: Record<string, string> = {
  '1-1': 'Año Nuevo',
  '1-5': 'Carnaval de Negros y Blancos · Día de Negros',
  '1-6': 'Día de Reyes y Carnaval de Blancos',
  '3-19': 'San José',
  '5-1': 'Día del Trabajo',
  '5-15': 'San Isidro Labrador · Patrono del Campo',
  '6-2': 'Día del Campesino en Nariño',
  '7-20': 'Independencia de Colombia',
  '8-7': 'Batalla de Boyacá',
  '8-15': 'Asunción',
  '10-12': 'Día de la Diversidad Étnica y Cultural',
  '11-1': 'Todos los Santos',
  '11-11': 'Independencia de Cartagena',
  '12-8': 'Inmaculada Concepción · Velitas',
  '12-24': 'Nochebuena',
  '12-25': 'Navidad',
  '12-31': 'Fin de Año',
};

function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

function normalizeEventDateKey(post: ParsedPost): string {
  const specDate = post.meta.specs?.['Fecha del evento']?.trim();
  if (specDate && /^\d{4}-\d{2}-\d{2}$/.test(specDate)) {
    return specDate;
  }
  const dt = new Date(post.created_at);
  return Number.isNaN(dt.getTime()) ? toDateKey(new Date()) : toDateKey(dt);
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  posts,
  notes,
  auctionScheduleText,
  isGuest,
  onAddNote,
  onDeleteNote,
  onSelectPost,
  onNavigate,
  onRequireAuth,
}) => {
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [viewYear, setViewYear] = useState(today.getFullYear());
  const [viewMonth, setViewMonth] = useState(today.getMonth());
  const [selectedKey, setSelectedKey] = useState(todayKey);

  // Add reminder form state
  const [showAddForm, setShowAddForm] = useState(false);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteTime, setNoteTime] = useState('');
  const [noteKind, setNoteKind] = useState<CalendarNoteItem['kind']>('personal');
  const [noteDetails, setNoteDetails] = useState('');
  const [noteAlarm, setNoteAlarm] = useState(true);
  const [savingNote, setSavingNote] = useState(false);

  const eventPostsByDate = useMemo(() => {
    const map: Record<string, ParsedPost[]> = {};
    posts
      .filter((p) => p.category === 'eventos' || p.category === 'anuncios')
      .forEach((p) => {
        const key = normalizeEventDateKey(p);
        if (!map[key]) map[key] = [];
        map[key].push(p);
      });
    return map;
  }, [posts]);

  const notesByDate = useMemo(() => {
    const map: Record<string, CalendarNoteItem[]> = {};
    notes.forEach((n) => {
      if (!map[n.date]) map[n.date] = [];
      map[n.date].push(n);
    });
    return map;
  }, [notes]);

  const monthCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    // Monday-first index (0 = Mon ... 6 = Sun)
    const leadingEmpty = (firstDayOfMonth.getDay() + 6) % 7;

    const cells: Array<{
      key: string;
      day: number;
      date: Date;
      inCurrentMonth: boolean;
    }> = [];

    // Previous month trailing days for visual alignment
    const prevMonthLastDay = new Date(viewYear, viewMonth, 0).getDate();
    for (let i = leadingEmpty - 1; i >= 0; i -= 1) {
      const d = new Date(viewYear, viewMonth - 1, prevMonthLastDay - i);
      cells.push({
        key: toDateKey(d),
        day: d.getDate(),
        date: d,
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= totalDays; day += 1) {
      const d = new Date(viewYear, viewMonth, day);
      cells.push({
        key: toDateKey(d),
        day,
        date: d,
        inCurrentMonth: true,
      });
    }

    // Trailing days to complete 6 rows max or full week
    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const needed = 7 - remainder;
      for (let i = 1; i <= needed; i += 1) {
        const d = new Date(viewYear, viewMonth + 1, i);
        cells.push({
          key: toDateKey(d),
          day: d.getDate(),
          date: d,
          inCurrentMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11);
      setViewYear((y) => y - 1);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0);
      setViewYear((y) => y + 1);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    setViewYear(today.getFullYear());
    setViewMonth(today.getMonth());
    setSelectedKey(todayKey);
  };

  const selectedDateObj = useMemo(() => parseDateKey(selectedKey), [selectedKey]);
  const selectedFormatted = useMemo(
    () =>
      selectedDateObj.toLocaleDateString('es-CO', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }),
    [selectedDateObj]
  );

  const selectedFixedHoliday =
    COLOMBIA_FIXED_EVENTS[`${selectedDateObj.getMonth() + 1}-${selectedDateObj.getDate()}`] || null;
  const selectedIsAuctionDay = selectedDateObj.getDay() === 4 || selectedDateObj.getDay() === 6;
  const selectedEvents = eventPostsByDate[selectedKey] || [];
  const selectedNotes = notesByDate[selectedKey] || [];

  const monthSummaryItems = useMemo(() => {
    const items: Array<{ key: string; day: number; label: string; dotColor: string; kindLabel: string }> = [];
    const totalDays = new Date(viewYear, viewMonth + 1, 0).getDate();
    const monthPrefix = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    for (let d = 1; d <= totalDays; d += 1) {
      const label = COLOMBIA_FIXED_EVENTS[`${viewMonth + 1}-${d}`];
      if (label) {
        items.push({
          key: `${monthPrefix}-${String(d).padStart(2, '0')}`,
          day: d,
          label,
          dotColor: 'bg-[#ffd62e]',
          kindLabel: 'Festivo',
        });
      }
    }
    Object.entries(eventPostsByDate).forEach(([k, evts]) => {
      if (k.startsWith(monthPrefix)) {
        const d = Number(k.slice(8, 10));
        evts.forEach((evt) => {
          items.push({
            key: k,
            day: d,
            label: evt.title,
            dotColor: 'bg-[#16b84e]',
            kindLabel: 'Evento comunidad',
          });
        });
      }
    });
    notes.forEach((n) => {
      if (n.date.startsWith(monthPrefix)) {
        const d = Number(n.date.slice(8, 10));
        items.push({
          key: n.date,
          day: d,
          label: n.title,
          dotColor: NOTE_KIND_DOT_COLOR[n.kind] || 'bg-sky-500',
          kindLabel: NOTE_KIND_LABELS[n.kind] || 'Recordatorio',
        });
      }
    });
    return items.sort((a, b) => a.day - b.day);
  }, [viewYear, viewMonth, eventPostsByDate, notes]);

  const handleCreateNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim()) return;
    setSavingNote(true);
    const newItem: CalendarNoteItem = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      date: selectedKey,
      title: noteTitle.trim(),
      time: noteTime.trim() || undefined,
      kind: noteKind,
      notes: noteDetails.trim() || undefined,
      alarmEnabled: noteAlarm,
      createdAt: new Date().toISOString(),
    };
    await onAddNote(newItem);
    if (noteAlarm) {
      // Update OS app icon badge with pending alarms/reminders count for today/upcoming
      try {
        const upcomingAlarms = [...notes, newItem].filter(
          (n) => n.alarmEnabled !== false && n.date >= todayKey
        ).length;
        syncAppUnreadBadge(upcomingAlarms);
        if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
          void Notification.requestPermission().catch(() => {});
        }
        // Persist local inbox reminder so it appears in Mensajes / alarmas
        const key = 'vv_calendar_alarms_inbox_v1';
        const existing = JSON.parse(localStorage.getItem(key) || '[]');
        localStorage.setItem(
          key,
          JSON.stringify([
            {
              id: newItem.id,
              title: `Alarma: ${newItem.title}`,
              body: `Programada para el ${newItem.date}${newItem.time ? ` a las ${newItem.time}` : ''}. ${newItem.notes || ''}`,
              date: newItem.date,
              time: newItem.time || '08:00',
              createdAt: newItem.createdAt,
            },
            ...(Array.isArray(existing) ? existing : []).slice(0, 29),
          ])
        );
      } catch {
        // ignore notification errors
      }
    }
    setSavingNote(false);
    setNoteTitle('');
    setNoteTime('');
    setNoteDetails('');
    setNoteAlarm(true);
    setShowAddForm(false);
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white flex items-center gap-2.5 text-balance">
            <CalendarIcon className="w-7 h-7 text-[#16b84e] shrink-0" />
            <span>Calendario de La Cruz</span>
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Eventos comunitarios, fechas especiales, jornadas de subastas y tus recordatorios personales.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={jumpToToday}
            className="min-h-[42px] px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#161f27] hover:border-[#16b84e] text-xs font-bold text-slate-800 dark:text-slate-100 whitespace-nowrap shrink-0 cursor-pointer"
          >
            ir a hoy
          </button>
          {!isGuest && (
            <button
              type="button"
              onClick={() => onNavigate('publish', 'eventos')}
              className="min-h-[42px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>publicar evento</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Monthly Calendar Grid */}
        <section className="lg:col-span-7 rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-4 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-900 dark:text-white tabular-nums">
              {MONTH_NAMES[viewMonth]} {viewYear}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={goPrevMonth}
                aria-label="Mes anterior"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                onClick={goNextMonth}
                aria-label="Mes siguiente"
                className="min-h-[44px] min-w-[44px] rounded-xl border border-slate-200 dark:border-slate-700 hover:border-[#16b84e] flex items-center justify-center text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Weekday headings */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5 text-center">
            {WEEKDAYS_SHORT.map((wd) => (
              <div
                key={wd}
                className="py-1.5 text-xs font-bold text-slate-500 dark:text-slate-400"
              >
                {wd}
              </div>
            ))}
          </div>

          {/* Day cells */}
          <div className="grid grid-cols-7 gap-1 sm:gap-1.5">
            {monthCells.map((cell) => {
              const isSelected = cell.key === selectedKey;
              const isToday = cell.key === todayKey;
              const holiday =
                COLOMBIA_FIXED_EVENTS[`${cell.date.getMonth() + 1}-${cell.date.getDate()}`];
              const isAuction = cell.date.getDay() === 4 || cell.date.getDay() === 6;
              const dayEvents = eventPostsByDate[cell.key] || [];
              const dayNotes = notesByDate[cell.key] || [];

              return (
                <button
                  key={cell.key}
                  type="button"
                  onClick={() => {
                    setSelectedKey(cell.key);
                    if (!cell.inCurrentMonth) {
                      setViewYear(cell.date.getFullYear());
                      setViewMonth(cell.date.getMonth());
                    }
                  }}
                  aria-label={`${cell.day} de ${MONTH_NAMES[cell.date.getMonth()]}`}
                  className={`min-h-[52px] sm:min-h-[60px] p-1.5 rounded-2xl flex flex-col items-center justify-between transition-colors cursor-pointer border ${
                    isSelected
                      ? 'bg-[#16b84e] text-white border-[#16b84e] shadow-sm'
                      : isToday
                        ? 'bg-emerald-50 dark:bg-emerald-950/40 text-[#117a36] dark:text-[#16b84e] border-[#16b84e]/60'
                        : cell.inCurrentMonth
                          ? 'bg-slate-50/70 dark:bg-slate-900/50 text-slate-900 dark:text-slate-100 border-slate-200/70 dark:border-slate-800 hover:border-[#16b84e]/50'
                          : 'bg-transparent text-slate-400 dark:text-slate-600 border-transparent hover:border-slate-200 dark:hover:border-slate-800'
                  }`}
                >
                  <span className="text-xs sm:text-sm font-bold tabular-nums">{cell.day}</span>

                  <div className="flex items-center gap-1 min-h-[8px]">
                    {holiday && (
                      <span
                        title={holiday}
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-[#ffd62e]'
                        }`}
                      />
                    )}
                    {isAuction && (
                      <span
                        title="Jornada de subastas"
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-[#ffd62e]' : 'bg-amber-500'
                        }`}
                      />
                    )}
                    {dayEvents.length > 0 && (
                      <span
                        title={`${dayEvents.length} evento(s) publicado(s)`}
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : 'bg-[#16b84e]'
                        }`}
                      />
                    )}
                    {dayNotes.slice(0, 3).map((n) => (
                      <span
                        key={n.id}
                        title={`${NOTE_KIND_LABELS[n.kind]}: ${n.title}`}
                        className={`w-1.5 h-1.5 rounded-full ${
                          isSelected ? 'bg-white' : NOTE_KIND_DOT_COLOR[n.kind] || 'bg-sky-500'
                        }`}
                      />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Quiet text legend */}
          <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-500 dark:text-slate-400">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#ffd62e]" />
              Festivo / fecha especial
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-500" />
              Subastas (Jue y Sáb)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-[#16b84e]" />
              Eventos comunidad
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-sky-500" />
              Mis recordatorios
            </span>
          </div>
        </section>

        {/* Right: Selected Day Details & Reminders */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
              <div>
                <p className="text-xs font-semibold text-[#16b84e]">Agenda del día seleccionado</p>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white capitalize">
                  {selectedFormatted}
                </h2>
              </div>
              {!isGuest && (
                <button
                  type="button"
                  onClick={() => setShowAddForm((prev) => !prev)}
                  className="min-h-[40px] px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5 text-[#16b84e]" />
                  <span>{showAddForm ? 'cerrar' : 'agregar recordatorio'}</span>
                </button>
              )}
            </div>

            {showAddForm && (
              <form
                onSubmit={handleCreateNote}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 space-y-3"
              >
                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Título del recordatorio o cita *
                  </label>
                  <input
                    type="text"
                    required
                    value={noteTitle}
                    onChange={(e) => setNoteTitle(e.target.value)}
                    placeholder="Ej: Mercado campesino / Entrega de café"
                    className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Tipo
                    </label>
                    <select
                      value={noteKind}
                      onChange={(e) => setNoteKind(e.target.value as CalendarNoteItem['kind'])}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                    >
                      <option value="personal">Recordatorio azul</option>
                      <option value="especial">Fecha especial (rojo)</option>
                      <option value="festivo">Festivo (rojo)</option>
                      <option value="comunidad">Evento de comunidad (verde)</option>
                      <option value="feria">Feria / Evento (verde)</option>
                      <option value="subasta">Subasta / Remate (amarillo)</option>
                      <option value="empeno">Empeño / Vencimiento</option>
                      <option value="pago">Pago / Cobro</option>
                      <option value="cita">Cita / Mandado</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                      Hora (opcional)
                    </label>
                    <input
                      type="time"
                      value={noteTime}
                      onChange={(e) => setNoteTime(e.target.value)}
                      className="w-full min-h-[42px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-600 dark:text-slate-400 mb-1">
                    Notas (opcional)
                  </label>
                  <input
                    type="text"
                    value={noteDetails}
                    onChange={(e) => setNoteDetails(e.target.value)}
                    placeholder="Lugar, valor o detalle rápido..."
                    className="w-full min-h-[40px] px-3 py-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
                  />
                </div>

                <label className="flex items-center gap-2.5 rounded-xl bg-amber-50/70 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 px-3 py-2 text-xs font-bold text-slate-800 dark:text-amber-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={noteAlarm}
                    onChange={(e) => setNoteAlarm(e.target.checked)}
                    className="w-4 h-4 accent-[#16b84e]"
                  />
                  <Bell className="w-3.5 h-3.5 text-amber-500 shrink-0" />
                  <span>Activar alarma y enviar recordatorio a mensajes + ícono de la app</span>
                </label>

                <button
                  type="submit"
                  disabled={savingNote}
                  className="w-full min-h-[44px] px-4 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white text-xs font-bold cursor-pointer"
                >
                  {savingNote ? 'guardando...' : 'guardar en calendario'}
                </button>
              </form>
            )}

            {/* Day Activities */}
            <div className="space-y-3">
              {selectedFixedHoliday && (
                <div className="py-2.5 border-b border-slate-100 dark:border-slate-800">
                  <p className="text-xs font-semibold text-[#ffd62e]">
                    Fecha especial · Colombia / La Cruz
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                    {selectedFixedHoliday}
                  </p>
                </div>
              )}

              {selectedIsAuctionDay && (
                <div className="py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-amber-600 dark:text-[#ffd62e]">
                      Jornada comercial
                    </p>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      Subastas y remates en vivo
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      {auctionScheduleText}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onNavigate('subastas')}
                    className="min-h-[38px] px-3 py-1.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-[#ffd62e] text-xs font-bold inline-flex items-center gap-1.5 shrink-0 cursor-pointer"
                  >
                    <Gavel className="w-3.5 h-3.5" />
                    <span>ver subastas</span>
                  </button>
                </div>
              )}

              {selectedEvents.map((evt) => (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => onSelectPost(evt)}
                  className="w-full text-left py-2.5 border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-900/50 rounded-xl px-2 transition-colors cursor-pointer"
                >
                  <p className="text-xs text-[#16b84e] font-semibold">
                    Evento comunitario · {evt.zone}
                    {evt.meta.specs?.['Hora'] ? ` · ${evt.meta.specs['Hora']}` : ''}
                  </p>
                  <p className="font-display font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                    {evt.title}
                  </p>
                  {evt.cleanDescription && (
                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 mt-0.5">
                      {evt.cleanDescription}
                    </p>
                  )}
                </button>
              ))}

              {selectedNotes.map((n) => (
                <div
                  key={n.id}
                  className="py-2.5 border-b border-slate-100 dark:border-slate-800 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className={`text-xs font-semibold flex items-center gap-1.5 ${NOTE_KIND_TEXT_COLOR[n.kind] || 'text-sky-600 dark:text-sky-400'}`}>
                      <span className={`w-2 h-2 rounded-full ${NOTE_KIND_DOT_COLOR[n.kind] || 'bg-sky-500'}`} />
                      <span>{NOTE_KIND_LABELS[n.kind]}</span>
                      {n.time && (
                        <>
                          <span aria-hidden="true">·</span>
                          <Clock className="w-3 h-3 inline" />
                          <span className="tabular-nums">{n.time}</span>
                        </>
                      )}
                      {n.alarmEnabled !== false && (
                        <Bell className="w-3 h-3 text-amber-500 shrink-0" />
                      )}
                    </p>
                    <p className="font-display font-bold text-sm text-slate-900 dark:text-white mt-0.5">
                      {n.title}
                    </p>
                    {n.notes && (
                      <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{n.notes}</p>
                    )}
                  </div>
                  {!isGuest && (
                    <div className="flex items-center gap-1 shrink-0">
                      <a
                        href={`https://wa.me/?text=${encodeURIComponent(
                          `Recordatorio Vértice Vivo (${n.date}${n.time ? ` ${n.time}` : ''}): ${n.title}${n.notes ? ` · ${n.notes}` : ''}`
                        )}`}
                        target="_blank"
                        rel="noreferrer"
                        aria-label="Enviar recordatorio por WhatsApp"
                        title="Recordar por WhatsApp"
                        className="min-h-[36px] min-w-[36px] rounded-xl text-[#16b84e] hover:bg-emerald-50 dark:hover:bg-emerald-950/40 flex items-center justify-center"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => onDeleteNote(n.id)}
                        aria-label="Eliminar recordatorio"
                        className="min-h-[36px] min-w-[36px] rounded-xl text-slate-400 hover:text-[#ffd62e] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  )}
                </div>
              ))}

              {!selectedFixedHoliday &&
                !selectedIsAuctionDay &&
                selectedEvents.length === 0 &&
                selectedNotes.length === 0 && (
                  <p className="py-4 text-center text-xs text-slate-500 dark:text-slate-400">
                    No hay actividades registradas para este día. Puedes agregar un recordatorio arriba.
                  </p>
                )}
            </div>
          </div>

          {/* Month summary legend of all marked dates */}
          {monthSummaryItems.length > 0 && (
            <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-2.5 shadow-sm">
              <h3 className="font-display font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#16b84e]" />
                <span>Leyenda y fechas marcadas de {MONTH_NAMES[viewMonth]}</span>
              </h3>
              <div className="divide-y divide-slate-100 dark:divide-slate-800 max-h-72 overflow-y-auto">
                {monthSummaryItems.map((h, i) => (
                  <button
                    key={`${h.key}-${i}`}
                    type="button"
                    onClick={() => setSelectedKey(h.key)}
                    className="w-full py-2 text-left flex items-center justify-between gap-3 text-xs hover:text-[#16b84e] transition-colors cursor-pointer"
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${h.dotColor}`} />
                      <span className="min-w-0">
                        <span className="font-semibold text-slate-800 dark:text-slate-200 block truncate">
                          {h.label}
                        </span>
                        <span className="text-[10px] text-slate-500">{h.kindLabel}</span>
                      </span>
                    </span>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
                      {h.day} {MONTH_NAMES[viewMonth].slice(0, 3)}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
};
