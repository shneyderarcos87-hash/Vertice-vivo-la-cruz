import { AppScreen, ParsedPost } from '../types';

export interface ModuleCountBreakdownItem {
  screen: AppScreen;
  label: string;
  count: number;
  unit: string;
}

export interface ComputedModuleCounts {
  byScreen: Partial<Record<AppScreen, number>>;
  totalRecords: number;
  breakdown: ModuleCountBreakdownItem[];
}

export function computeModuleCounts(params: {
  posts: ParsedPost[];
  radioStationsCount: number;
  calendarNotesCount: number;
  favoritesCount: number;
  unreadMessagesCount: number;
  forumTodayCount: number;
}): ComputedModuleCounts {
  const {
    posts,
    radioStationsCount,
    calendarNotesCount,
    favoritesCount,
    unreadMessagesCount,
    forumTodayCount,
  } = params;

  const active = posts.filter((p) => p.status !== 'removed' && p.status !== 'rejected');

  const countCat = (cats: string[]) =>
    active.filter((p) => cats.includes(p.category)).length;

  // Lugares y fotos counts total uploaded photos (e.g., 5 photos + 2 photos = 7 photos)
  const lugaresPhotosCount = active
    .filter((p) => p.category === 'lugares')
    .reduce((sum, p) => {
      const imgs = Array.isArray(p.meta?.images) ? p.meta.images.filter(Boolean).length : 0;
      return sum + (imgs > 0 ? imgs : 1);
    }, 0);

  const mototaxi = countCat(['mototaxi']);
  const domicilios = countCat(['domicilios', 'domicilio_mall']);
  const subastas = countCat(['subastas']);
  const empenos = countCat(['empenos']);
  const directorio = countCat(['directorio']);
  const mall = countCat(['mall']);
  const bolsa = countCat(['bolsa']);
  const marketplace = countCat(['compra_venta', 'anuncios', 'servicios']);
  const empleo = countCat(['empleo']);
  const inmuebles = countCat(['inmuebles']);
  const vehiculos = countCat(['vehiculos']);
  const campo = countCat(['campo']);
  const eventos = countCat(['eventos']);
  const calendario = calendarNotesCount + countCat(['calendario']);
  const lugares = lugaresPhotosCount;
  const mascotas = countCat(['mascotas']);
  const perdidos = countCat(['perdidos']);
  const gps = countCat(['gps']);
  const farmacias_turno = countCat(['farmacias_turno']);
  const vertice_box = countCat(['cinehoy', 'tocadisco', 'vertice_box']);
  const emisoras = radioStationsCount;
  const foro = forumTodayCount;

  const byScreen: Partial<Record<AppScreen, number>> = {
    mototaxi,
    domicilios,
    subastas,
    empenos,
    directorio,
    mall,
    bolsa,
    marketplace,
    mensajes: unreadMessagesCount,
    foro,
    empleo,
    inmuebles,
    vehiculos,
    campo,
    eventos,
    calendario,
    lugares,
    mascotas,
    perdidos,
    gps,
    farmacias_turno,
    emisoras,
    vertice_box,
    favoritos: favoritesCount,
  };

  const breakdown: ModuleCountBreakdownItem[] = [
    { screen: 'mototaxi', label: 'Mototaxi', count: mototaxi, unit: 'registros' },
    { screen: 'domicilios', label: 'Domicilios', count: domicilios, unit: 'registros' },
    { screen: 'subastas', label: 'Subastas', count: subastas, unit: 'registros' },
    { screen: 'empenos', label: 'Empeños', count: empenos, unit: 'registros' },
    { screen: 'directorio', label: 'Directorio', count: directorio, unit: 'registros' },
    { screen: 'mall', label: 'Centro Comercial', count: mall, unit: 'registros' },
    { screen: 'bolsa', label: 'Bolsa', count: bolsa, unit: 'registros' },
    { screen: 'marketplace', label: 'Anuncios', count: marketplace, unit: 'registros' },
    { screen: 'foro', label: 'Foro & Chat (hoy)', count: foro, unit: 'mensajes hoy' },
    { screen: 'empleo', label: 'Empleo', count: empleo, unit: 'registros' },
    { screen: 'inmuebles', label: 'Inmuebles', count: inmuebles, unit: 'registros' },
    { screen: 'vehiculos', label: 'Vehículos', count: vehiculos, unit: 'registros' },
    { screen: 'campo', label: 'Campo', count: campo, unit: 'registros' },
    { screen: 'eventos', label: 'Eventos', count: eventos, unit: 'registros' },
    { screen: 'calendario', label: 'Calendario', count: calendario, unit: 'registros' },
    { screen: 'lugares', label: 'Lugares y Fotos', count: lugares, unit: 'fotos' },
    { screen: 'mascotas', label: 'Adopta Mascotas', count: mascotas, unit: 'registros' },
    { screen: 'perdidos', label: 'Objetos Perdidos', count: perdidos, unit: 'registros' },
    { screen: 'gps', label: 'GPS', count: gps, unit: 'registros' },
    { screen: 'farmacias_turno', label: 'Farmacias de Turno', count: farmacias_turno, unit: 'registros' },
    { screen: 'emisoras', label: 'Emisoras', count: emisoras, unit: 'emisoras' },
    { screen: 'vertice_box', label: 'Vértice Box', count: vertice_box, unit: 'registros' },
  ];

  const totalRecords = breakdown.reduce((sum, item) => sum + item.count, 0);

  return { byScreen, totalRecords, breakdown };
}

export function getModuleUnitLabel(screen: AppScreen, count: number): string {
  if (screen === 'lugares') return count === 1 ? 'foto' : 'fotos';
  if (screen === 'foro') return count === 1 ? 'mensaje hoy' : 'mensajes hoy';
  if (screen === 'mensajes') return count === 1 ? 'sin leer' : 'sin leer';
  if (screen === 'emisoras') return count === 1 ? 'emisora' : 'emisoras';
  if (screen === 'favoritos') return count === 1 ? 'guardado' : 'guardados';
  return count === 1 ? 'registro' : 'registros';
}
