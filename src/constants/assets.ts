import { RadioStationItem } from '../types';

export const ASSETS = {
  PUEBLO_BG: '/assets/aistudio/pueblo.png_7044268c.jpg',
  IGLESIA_HERO: '/assets/aistudio/iglesia.png_a9fdf3d9.png',
  BRAND_POSTER: '/assets/aistudio/me_la_diste_tu_2_34d2f8b9.png',
  APP_LOGO: '/assets/aistudio/50b6e00c-d4c1-42bd-90f2-7180be46c968__1_.png_23382e91.webp',
} as const;

export const LA_CRUZ_ZONES = [
  'Barrio Centro',
  'Barrio San Antonio',
  'Barrio Villa del Norte',
  'Barrio La Floresta',
  'Barrio Belén',
  'Barrio Granada',
  'Barrio Santander',
  'Barrio Santander Alto',
  'Barrio Pablo Sexto',
  'Barrio Morochillo',
  'Barrio Madrigal',
  'Urbanización Llanogrande',
  'Barrio Chorrillo',
  'Barrio Sultana del Mayo',
  'Barrio La Pola',
  'Barrio Fenelón Ordóñez',
  'Corregimiento Cabuyales',
  'Corregimiento Escandoy',
  'Corregimiento La Estancia',
  'Corregimiento San Gerardo',
  'Corregimiento San Rafael',
  'Vereda Tajumbina',
  'Otra vereda / sector',
] as const;

export const CATEGORY_LABELS: Record<string, string> = {
  compra_venta: 'Compra y Venta',
  anuncios: 'Anuncios de Hoy',
  empleo: 'Empleo',
  inmuebles: 'Inmuebles',
  vehiculos: 'Vehículos',
  servicios: 'Servicios',
  campo: 'Productos del Campo',
  eventos: 'Eventos y Turismo',
  calendario: 'Calendario',
  lugares: 'Lugares y Fotos',
  directorio: 'Directorio Comercial',
  mototaxi: 'Mototaxi',
  domicilios: 'Domicilios',
  subastas: 'Subastas',
  empenos: 'Empeños / Prendería',
  foro: 'Comunidad / Foro',
  juegos: 'Juegos Online',
  mall: 'Centro Comercial Virtual',
  domicilio_mall: 'Domicilio Centro Comercial',
  bolsa: 'Bolsa de Valores',
  mascotas: 'Adopción de Mascotas',
  perdidos: 'Objetos Perdidos',
  gps: 'Mapa GPS',
  farmacias_turno: 'Farmacias de Turno',
  encuestas: 'Encuestas Comunitarias',
  vertice_box: 'Vértice Box',
  cinehoy: 'Cine Vértice · CineHoy',
  tocadisco: 'Vértice Tocadisco',
};

export const STATUS_LABELS: Record<string, string> = {
  pending: 'Pendiente de revisión',
  draft: 'Borrador',
  published: 'Publicado',
  paused: 'Pausado',
  rejected: 'Rechazado',
  removed: 'Eliminado',
};

export interface StationEmblemSpec {
  kind: 'mic' | 'waves' | 'disc' | 'spark' | 'mountain' | 'antenna';
  bgClass: string;
  accentHex: string;
  shortLabel: string;
}

export function getStationEmblemSpec(station: RadioStationItem): StationEmblemSpec {
  const hay = `${station.id} ${station.name} ${station.dial}`.toLowerCase();
  if (hay.includes('la-mia') || hay.includes('la mía') || hay.includes('la mia') || hay.includes('106.1')) {
    return {
      kind: 'mic',
      bgClass: 'from-amber-500 via-yellow-500 to-amber-600',
      accentHex: '#fef08a',
      shortLabel: 'LM',
    };
  }
  if (hay.includes('vive') || hay.includes('101.7')) {
    return {
      kind: 'waves',
      bgClass: 'from-emerald-700 via-[#16b84e] to-teal-400',
      accentHex: '#ffd62e',
      shortLabel: 'VF',
    };
  }
  if (hay.includes('ecos') || hay.includes('pasto') || hay.includes('740')) {
    return {
      kind: 'mountain',
      bgClass: 'from-sky-700 via-blue-600 to-indigo-600',
      accentHex: '#bae6fd',
      shortLabel: 'EP',
    };
  }
  const palette: StationEmblemSpec[] = [
    { kind: 'disc', bgClass: 'from-violet-700 via-purple-600 to-fuchsia-500', accentHex: '#fef08a', shortLabel: 'FM' },
    { kind: 'antenna', bgClass: 'from-amber-600 via-yellow-500 to-amber-700', accentHex: '#fef9c3', shortLabel: 'ON' },
    { kind: 'spark', bgClass: 'from-cyan-700 via-teal-600 to-emerald-500', accentHex: '#e0f2fe', shortLabel: 'RD' },
  ];
  let hash = 0;
  for (let i = 0; i < hay.length; i += 1) {
    hash = (hash * 31 + hay.charCodeAt(i)) >>> 0;
  }
  return palette[hash % palette.length];
}

export const DEFAULT_RADIO_STATIONS: RadioStationItem[] = [
  {
    id: 'la-mia-1061',
    name: 'La Mía 106.1 FM',
    dial: '106.1 FM',
    tagline: 'Éxitos todo el día · La Cruz, Nariño',
    genres: 'Crossover, noticias locales, Las Mañanas de La Mía y Viejoteca',
    streamUrl: 'https://radio.aloja.co:8034/stream',
    webUrl: 'https://lamiafm.com.co/',
    whatsapp: '3117901751',
  },
  {
    id: 'vive-fm-1017',
    name: 'Vive FM La Cruz',
    dial: '101.7 FM',
    tagline: 'Música, cultura y actualidad local · La Cruz',
    genres: 'Variada, programación regional y contenidos comunitarios',
    streamUrl: 'https://radio.aloja.co:8040/live',
    webUrl: 'https://lacruz.com.co/radio/',
  },
  {
    id: 'ecos-pasto-740',
    name: 'Ecos de Pasto · Nariño',
    dial: '740 AM',
    tagline: 'Noticias y música regional de Nariño',
    genres: 'Información departamental, música popular y actualidad',
    streamUrl: 'https://mediacp15.rootservers.co:8052/stream',
    webUrl: 'https://onlineradiobox.com/co/ecosdepasto/',
  },
];

