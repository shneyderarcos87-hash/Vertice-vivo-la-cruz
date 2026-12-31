import * as THREE from 'three';
import { AppScreen, ParsedPost } from '../../../types';
import { LocationScope, getLocationKey } from '../../../lib/locationScope';
import type { WorldStoreEdits } from './avatarStorage';
import {
  OpenWorldTownConfig,
  WorldBanditNpc,
  WorldCatItem,
  WorldDogFoodItem,
  WorldDoorItem,
  WorldDriverNpc,
  WorldKeyItem,
  WorldLotItem,
  WorldMoneyPickup,
  WorldMountainPeak,
  WorldPuppyItem,
  WorldSector,
  WorldStore,
  WorldVehicle,
} from './types';

const LA_CRUZ_COORDS = { lat: 1.602, lng: -76.971 };
export const WORLD_RADIUS = 155;
export const STREET_LINES = [-66, -33, 0, 33, 66];
export const ROAD_HALF_WIDTH = 5.4;

export function isOnStreet(x: number, z: number, pad = 0): boolean {
  if (Math.abs(x) > 108 || Math.abs(z) > 108) return false;
  const hw = ROAD_HALF_WIDTH - pad;
  return (
    STREET_LINES.some((s) => Math.abs(x - s) <= hw) ||
    STREET_LINES.some((s) => Math.abs(z - s) <= hw)
  );
}

const WALL_PALETTE = [
  '#f4efe4',
  '#f7ead3',
  '#e7efe9',
  '#f2e2dc',
  '#e4ebf3',
  '#efe7d8',
];

const ROOF_PALETTE = ['#b4532a', '#9c3f22', '#7a3520', '#4f5d6b', '#a85b30'];

function hashString(s: string): number {
  let h = 0;
  for (let i = 0; i < s.length; i += 1) h = (h * 31 + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

export function latLngToWorld(
  lat: number,
  lng: number,
  centerLat: number,
  centerLng: number
): { x: number; z: number } {
  // Approximate meters-to-game-units around La Cruz, Nariño (1 deg lat ~ 111km)
  const dx = (lng - centerLng) * 111320 * Math.cos((centerLat * Math.PI) / 180) * 0.14;
  const dz = -(lat - centerLat) * 111320 * 0.14;
  return {
    x: THREE.MathUtils.clamp(dx, -118, 118),
    z: THREE.MathUtils.clamp(dz, -118, 118),
  };
}

export function worldToLatLng(
  x: number,
  z: number,
  centerLat: number,
  centerLng: number
): { lat: number; lng: number } {
  const lat = centerLat + (-z) / (111320 * 0.14);
  const lng = centerLng + x / (111320 * Math.cos((centerLat * Math.PI) / 180) * 0.14);
  return {
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
  };
}

export const APP_MODULE_LABELS: Record<AppScreen, string> = {
  splash: 'Inicio',
  auth: 'Acceso',
  home: 'Inicio Vértice Vivo',
  marketplace: 'Mercado Virtual',
  publish: 'Publicar Anuncio',
  mototaxi: 'Mototaxis',
  domicilios: 'Domicilios',
  subastas: 'Subastas',
  empenos: 'Empeños',
  directorio: 'Directorio Local',
  foro: 'Foro Vecinal',
  empleo: 'Bolsa de Empleo',
  inmuebles: 'Inmuebles',
  vehiculos: 'Vehículos',
  campo: 'El Campo',
  eventos: 'Eventos',
  calendario: 'Calendario',
  lugares: 'Lugares Turísticos',
  emisoras: 'Emisoras en Vivo',
  info: 'Guía y Ayuda',
  favoritos: 'Favoritos',
  mensajes: 'Mensajería',
  juegos: 'Zona Juegos',
  perfil: 'Mi Perfil',
  admin: 'Panel Gestor Total',
  bolsa: 'Bolsa y Finanzas',
  mall: 'Centro Comercial Virtual',
  mascotas: 'Mascotas',
  perdidos: 'Perdidos y Hallados',
  gps: 'Mapa GPS Vivo',
  farmacias_turno: 'Farmacias de Turno',
  encuestas: 'Encuestas',
  vertice_box: 'Vértice Box · Cine & Rocola',
};

interface CubicleBlueprint {
  id: string;
  name: string;
  category: string;
  district: string;
  linkedScreen: AppScreen;
  x: number;
  z: number;
  w?: number;
  d?: number;
  h?: number;
  wallColor: string;
  roofColor: string;
  description: string;
  hubKind?: WorldStore['hubKind'];
}

export const APP_CUBICLE_BLUEPRINTS: CubicleBlueprint[] = [
  // Distrito 1 · Comercio & Finanzas (Paseo Norte z = -84)
  { id: 'cub-mall', name: 'Centro Comercial', category: 'Comercio Virtual', district: 'Comercio & Finanzas', linkedScreen: 'mall', x: -54.5, z: -84, wallColor: '#ecfdf5', roofColor: '#059669', description: 'Todas las tiendas virtuales y catálogos del municipio.' },
  { id: 'cub-marketplace', name: 'Mercado Virtual', category: 'Compra y Venta', district: 'Comercio & Finanzas', linkedScreen: 'marketplace', x: -44.5, z: -84, wallColor: '#f0fdf4', roofColor: '#16a34a', description: 'Compra y vende productos directamente con vecinos.' },
  { id: 'cub-subastas', name: 'Subastas', category: 'Pujas en Vivo', district: 'Comercio & Finanzas', linkedScreen: 'subastas', x: -21.5, z: -84, wallColor: '#fefce8', roofColor: '#ca8a04', description: 'Participa en subastas locales con ofertas reales.' },
  { id: 'cub-empenos', name: 'Empeños', category: 'Créditos Locales', district: 'Comercio & Finanzas', linkedScreen: 'empenos', x: -11.5, z: -84, wallColor: '#fff7ed', roofColor: '#c2410c', description: 'Gestiona empeños y oportunidades comerciales.' },
  { id: 'cub-bolsa', name: 'Bolsa & Finanzas', category: 'Economía Local', district: 'Comercio & Finanzas', linkedScreen: 'bolsa', x: 11.5, z: -84, wallColor: '#f0fdfa', roofColor: '#0f766e', description: 'Ahorro, inversiones y movimientos financieros locales.' },
  { id: 'cub-inmuebles', name: 'Inmuebles', category: 'Arriendo y Venta', district: 'Comercio & Finanzas', linkedScreen: 'inmuebles', x: 21.5, z: -84, wallColor: '#f8fafc', roofColor: '#334155', description: 'Casas, apartamentos, lotes y fincas en la región.' },
  { id: 'cub-vehiculos', name: 'Vehículos', category: 'Motos y Carros', district: 'Comercio & Finanzas', linkedScreen: 'vehiculos', x: 44.5, z: -84, wallColor: '#eff6ff', roofColor: '#1d4ed8', description: 'Compra y venta de carros, motos, camiones y bicicletas.' },
  { id: 'cub-campo', name: 'El Campo', category: 'Agro & Fincas', district: 'Comercio & Finanzas', linkedScreen: 'campo', x: 54.5, z: -84, wallColor: '#f7fee7', roofColor: '#4d7c0f', description: 'Cosechas, insumos, ganado y mercado campesino.' },

  // Distrito 2 · Servicios & Directorio (Paseo Occidente x = -84)
  { id: 'cub-directorio', name: 'Directorio Local', category: 'Servicios y Negocios', district: 'Servicios & Directorio', linkedScreen: 'directorio', x: -84, z: -54.5, wallColor: '#fffbeb', roofColor: '#b45309', description: 'Teléfonos, horarios y direcciones de negocios reales.' },
  { id: 'cub-empleo', name: 'Bolsa de Empleo', category: 'Trabajo Local', district: 'Servicios & Directorio', linkedScreen: 'empleo', x: -84, z: -44.5, wallColor: '#fef3c7', roofColor: '#d97706', description: 'Ofertas laborales y perfiles de oficios en tu pueblo.' },
  { id: 'cub-publish', name: 'Publicar Anuncio', category: 'Crear Publicación', district: 'Servicios & Directorio', linkedScreen: 'publish', x: -84, z: -21.5, wallColor: '#ecfdf5', roofColor: '#047857', description: 'Sube productos, negocios, empleos o avisos en segundos.' },
  { id: 'cub-favoritos', name: 'Mis Favoritos', category: 'Guardados', district: 'Servicios & Directorio', linkedScreen: 'favoritos', x: -84, z: -11.5, wallColor: '#fdf2f8', roofColor: '#db2777', description: 'Consulta rápido todo lo que guardaste en Vértice Vivo.' },
  { id: 'cub-mascotas', name: 'Mascotas', category: 'Adopción y Cuidado', district: 'Servicios & Directorio', linkedScreen: 'mascotas', x: -84, z: 11.5, wallColor: '#fff7ed', roofColor: '#ea580c', description: 'Adopción, cuidado animal y veterinarias del pueblo.' },
  { id: 'cub-perdidos', name: 'Perdidos y Hallados', category: 'Reportes Vecinales', district: 'Servicios & Directorio', linkedScreen: 'perdidos', x: -84, z: 21.5, wallColor: '#fef2f2', roofColor: '#b91c1c', description: 'Reporta objetos, documentos o mascotas extraviadas.' },
  { id: 'cub-home', name: 'Portal Principal', category: 'Inicio de la App', district: 'Servicios & Directorio', linkedScreen: 'home', x: -84, z: 44.5, wallColor: '#f0fdf4', roofColor: '#15803d', description: 'Regresa al menú principal y noticias de Vértice Vivo.' },
  { id: 'cub-info', name: 'Guía y Ayuda', category: 'Manual & Libreto', district: 'Servicios & Directorio', linkedScreen: 'info', x: -84, z: 54.5, wallColor: '#f1f5f9', roofColor: '#475569', description: 'Descarga la guía completa y el libreto de video.' },

  // Distrito 3 · Movilidad, Salud & Entretenimiento (Paseo Oriente x = 84)
  { id: 'cub-mototaxi', name: 'Mototaxis', category: 'Transporte Urbano', district: 'Movilidad & Salud', linkedScreen: 'mototaxi', x: 84, z: -54.5, wallColor: '#ecfdf5', roofColor: '#16b84e', description: 'Solicita o regístrate como conductor de mototaxi.' },
  { id: 'cub-domicilios', name: 'Domicilios', category: 'Envíos y Mandados', district: 'Movilidad & Salud', linkedScreen: 'domicilios', x: 84, z: -44.5, wallColor: '#fff7ed', roofColor: '#f97316', description: 'Pide comida, compras o encargos a tu puerta.' },
  { id: 'cub-farmacias', name: 'Farmacias de Turno', category: 'Salud 24/7', district: 'Movilidad & Salud', linkedScreen: 'farmacias_turno', hubKind: 'farmacia', x: 84, z: -21.5, wallColor: '#fff1f2', roofColor: '#e11d48', description: 'Droguerías abiertas hoy y turnos de emergencia.' },
  { id: 'cub-gps', name: 'Mapa GPS Vivo', category: 'Ubicación Real', district: 'Movilidad & Salud', linkedScreen: 'gps', x: 84, z: -11.5, wallColor: '#eff6ff', roofColor: '#0284c7', description: 'Vecinos activos, tiendas y rutas satelitales en vivo.' },
  { id: 'cub-emisoras', name: 'Emisoras en Vivo', category: 'Radio Regional', district: 'Movilidad & Salud', linkedScreen: 'emisoras', x: 84, z: 11.5, wallColor: '#f5f3ff', roofColor: '#7c3aed', description: 'Escucha las estaciones de radio locales en directo.' },
  { id: 'cub-box', name: 'Vértice Box', category: 'Cine & La Rocola', district: 'Movilidad & Salud', linkedScreen: 'vertice_box', x: 84, z: 21.5, wallColor: '#eef2ff', roofColor: '#4338ca', description: 'Películas por sagas y música guardada sin conexión.' },
  { id: 'cub-juegos', name: 'Zona Juegos', category: 'Arcade y Torneos', district: 'Movilidad & Salud', linkedScreen: 'juegos', x: 84, z: 44.5, wallColor: '#ecfeff', roofColor: '#0891b2', description: 'Arena Mortal, torneos y todos los minijuegos.' },
  { id: 'cub-perfil', name: 'Mi Perfil', category: 'Cuenta y Ajustes', district: 'Movilidad & Salud', linkedScreen: 'perfil', x: 84, z: 54.5, wallColor: '#f8fafc', roofColor: '#0f172a', description: 'Edita tu foto, datos, ubicación y preferencias.' },

  // Distrito 4 · Comunidad, Cultura & Gestión (Paseo Sur z = 84)
  { id: 'cub-foro', name: 'Foro Vecinal', category: 'Conversaciones', district: 'Comunidad & Gestión', linkedScreen: 'foro', x: -54.5, z: 84, wallColor: '#f5f3ff', roofColor: '#6d28d9', description: 'Debates, reportes y opiniones de toda la comunidad.' },
  { id: 'cub-mensajes', name: 'Mensajería', category: 'CRM / BT / Wi-Fi', district: 'Comunidad & Gestión', linkedScreen: 'mensajes', x: -44.5, z: 84, wallColor: '#eff6ff', roofColor: '#2563eb', description: 'Chats CRM, Bluetooth y red local sin internet.' },
  { id: 'cub-eventos', name: 'Eventos', category: 'Agenda Cultural', district: 'Comunidad & Gestión', linkedScreen: 'eventos', x: -21.5, z: 84, wallColor: '#fdf4ff', roofColor: '#c026d3', description: 'Fiestas, ferias, conciertos y jornadas del pueblo.' },
  { id: 'cub-calendario', name: 'Calendario', category: 'Fechas Clave', district: 'Comunidad & Gestión', linkedScreen: 'calendario', x: -11.5, z: 84, wallColor: '#ecfeff', roofColor: '#0e7490', description: 'Organiza recordatorios y fechas comunitarias.' },
  { id: 'cub-lugares', name: 'Lugares Turísticos', category: 'Turismo Local', district: 'Comunidad & Gestión', linkedScreen: 'lugares', x: 11.5, z: 84, wallColor: '#f0fdf4', roofColor: '#15803d', description: 'Miradores, ríos, senderos y sitios emblemáticos.' },
  { id: 'cub-encuestas', name: 'Encuestas', category: 'Voz Ciudadana', district: 'Comunidad & Gestión', linkedScreen: 'encuestas', x: 21.5, z: 84, wallColor: '#fefce8', roofColor: '#a16207', description: 'Vota en consultas y encuestas de tu municipio.' },
  { id: 'cub-admin', name: 'Panel Gestor Total', category: 'Administración', district: 'Comunidad & Gestión', linkedScreen: 'admin', x: 49.5, z: 84, w: 11.5, d: 8.5, h: 7.4, wallColor: '#fef9c3', roofColor: '#111827', description: 'Control exclusivo del Gestor Total sobre toda la app y The Cross Matrix.' },
];

// Keep streets unobstructed when auto-placing buildings
function snapOffStreet(x: number, z: number): { x: number; z: number } {
  const streetLines = [-66, -33, 0, 33, 66];
  let nx = x;
  let nz = z;
  for (const s of streetLines) {
    if (Math.abs(nx - s) < 8.5) nx = nx >= s ? s + 10.5 : s - 10.5;
    if (Math.abs(nz - s) < 8.5) nz = nz >= s ? s + 10.5 : s - 10.5;
  }
  // Keep Parque Principal open
  if (Math.abs(nx) < 18 && Math.abs(nz) < 18) {
    nx = nx >= 0 ? 22 : -22;
    nz = nz >= 0 ? 22 : -22;
  }
  return { x: nx, z: nz };
}

export function buildTownConfig(
  activeLocation: LocationScope,
  posts: ParsedPost[],
  storeEdits?: WorldStoreEdits
): OpenWorldTownConfig {
  const townKey = getLocationKey(activeLocation);
  const municipality = activeLocation.municipality || 'La Cruz';
  const department = activeLocation.department || 'Nariño';
  const townLabel = `${municipality}, ${department}`;
  const centerLat = LA_CRUZ_COORDS.lat;
  const centerLng = LA_CRUZ_COORDS.lng;

  const storeSlots: Array<{ x: number; z: number; w: number; d: number; h: number }> = [
    { x: -22, z: -22, w: 12, d: 10, h: 7.5 },
    { x: 22, z: -22, w: 13, d: 10, h: 8.5 },
    { x: -22, z: 22, w: 12, d: 10, h: 6.8 },
    { x: 22, z: 22, w: 12, d: 10, h: 7.2 },
    { x: -50, z: -22, w: 11, d: 9, h: 6.2 },
    { x: 50, z: -22, w: 12, d: 10, h: 7.0 },
    { x: -50, z: 22, w: 12, d: 9, h: 6.0 },
    { x: 50, z: 22, w: 11, d: 9, h: 6.5 },
    { x: -22, z: -50, w: 13, d: 10, h: 7.8 },
    { x: 22, z: -50, w: 11, d: 9, h: 6.2 },
    { x: -22, z: 50, w: 12, d: 9, h: 6.4 },
    { x: 22, z: 50, w: 13, d: 10, h: 7.0 },
    { x: -50, z: -50, w: 11, d: 10, h: 5.8 },
    { x: 50, z: -50, w: 12, d: 9, h: 6.4 },
    { x: -50, z: 50, w: 11, d: 9, h: 5.6 },
    { x: 50, z: 50, w: 11, d: 10, h: 6.0 },
  ];

  // Pull real registered stores / supermarkets / pharmacies / mall businesses
  const realStorePosts = posts.filter(
    (p) =>
      p.category === 'mall' ||
      p.category === 'directorio' ||
      p.category === 'gps' ||
      p.category === 'farmacias_turno'
  );

  const stores: WorldStore[] = [];
  const usedSlots = new Set<number>();

  realStorePosts.slice(0, 14).forEach((p, idx) => {
    const slot = storeSlots[idx % storeSlots.length];
    let x = slot.x;
    let z = slot.z;
    if (typeof p.meta.storeLat === 'number' && typeof p.meta.storeLng === 'number') {
      const projected = latLngToWorld(p.meta.storeLat, p.meta.storeLng, centerLat, centerLng);
      const snapped = snapOffStreet(projected.x, projected.z);
      // Avoid crowding identical coordinates
      const crowded = stores.some((s) => Math.hypot(s.x - snapped.x, s.z - snapped.z) < 12);
      if (!crowded) {
        x = snapped.x;
        z = snapped.z;
      }
    }
    usedSlots.add(idx % storeSlots.length);
    const seed = hashString(p.id + p.title);
    const cat =
      p.meta.storeCategory ||
      (p.category === 'farmacias_turno'
        ? 'Droguería'
        : p.category === 'mall'
          ? 'Tienda Virtual'
          : 'Comercio Local');
    const isSupermarket = /super|mercado|fruver|tienda|mini|abasto/i.test(`${cat} ${p.title}`);

    stores.push({
      id: p.id,
      name: p.title.slice(0, 28),
      category: cat,
      address: p.meta.storeAddress || p.zone || municipality,
      phone: p.contact || undefined,
      zone: p.zone || municipality,
      x,
      z,
      w: slot.w,
      d: slot.d,
      h: isSupermarket ? Math.max(slot.h, 7.6) : slot.h,
      wallColor: WALL_PALETTE[seed % WALL_PALETTE.length],
      roofColor: ROOF_PALETTE[seed % ROOF_PALETTE.length],
      isSupermarket,
      isRealRegistered: true,
      logoUrl: p.meta.images?.[0] || null,
    });
  });

  // Always include iconic real La Cruz, Nariño landmarks & Vértice Vivo hubs
  const forcedLandmarks: Array<WorldStore> = [
    {
      id: 'hub-iglesia',
      name: 'Parroquia Ntra. Sra. de la Cruz',
      category: 'Iglesia / Patrimonio',
      address: 'Costado Parque Principal Bolívar · La Cruz, Nariño',
      zone: municipality,
      x: 22,
      z: -22,
      w: 15,
      d: 13,
      h: 15.5,
      wallColor: '#f8fafc',
      roofColor: '#9ca3af',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'iglesia',
      noCommerce: true,
      photos: ['/assets/aistudio/iglesia.png_a9fdf3d9.png', '/assets/aistudio/pueblo.png_7044268c.jpg'],
      description: 'Templo emblemático de La Cruz, Nariño. Espacio cultural y arquitectónico frente a la Plaza Bolívar.',
    },
    {
      id: 'hub-ropa',
      name: 'Tienda Cross Style',
      category: 'Boutique & Ropa',
      address: 'Cra. 5ª con Calle 5ª · Centro',
      zone: municipality,
      x: -22,
      z: -22,
      w: 13,
      d: 11,
      h: 8.2,
      wallColor: '#f5e1ee',
      roofColor: '#be185d',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'ropa',
    },
    {
      id: 'hub-banco',
      name: 'Banco Cross Matrix',
      category: 'Banco & Préstamos',
      address: 'Cra. 6ª #5-20 · Centro',
      zone: municipality,
      x: -22,
      z: 22,
      w: 13,
      d: 11,
      h: 9.2,
      wallColor: '#e2f1e8',
      roofColor: '#0f766e',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'banco',
    },
    {
      id: 'hub-plaza-mercado',
      name: 'Plaza de Mercado',
      category: 'Mercado Municipal',
      address: 'Calle 7ª · Sector Comercial',
      zone: municipality,
      x: 22,
      z: 22,
      w: 15,
      d: 12,
      h: 7.5,
      wallColor: '#fef3c7',
      roofColor: '#b45309',
      isSupermarket: true,
      isRealRegistered: false,
      hubKind: 'plaza_mercado',
      linkedScreen: 'marketplace',
      description: 'Mercado tradicional campesino y enlace directo con el Mercado Virtual de Vértice Vivo.',
    },
    {
      id: 'hub-alcaldia',
      name: 'Alcaldía Municipal',
      category: 'Institución Pública',
      address: 'Parque Principal Bolívar',
      zone: municipality,
      x: -50,
      z: -22,
      w: 14,
      d: 11,
      h: 9.8,
      wallColor: '#f1f5f9',
      roofColor: '#334155',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'alcaldia',
      noCommerce: true,
      photos: ['/assets/aistudio/pueblo.png_7044268c.jpg'],
      description: 'Sede administrativa municipal de La Cruz, Nariño.',
    },
    {
      id: 'hub-poli',
      name: 'Polideportivo El Poli',
      category: 'Deporte & Recreación',
      address: 'Zona Deportiva Norte',
      zone: municipality,
      x: 50,
      z: -22,
      w: 16,
      d: 12,
      h: 6.2,
      wallColor: '#dcfce7',
      roofColor: '#15803d',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'estadio',
      noCommerce: true,
      description: 'Cancha múltiple y escenario comunitario del municipio.',
    },
    {
      id: 'hub-estadio',
      name: 'Estadio Municipal',
      category: 'Escenario Deportivo',
      address: 'Barrio Norte · La Cruz',
      zone: municipality,
      x: -22,
      z: -50,
      w: 18,
      d: 13,
      h: 5.8,
      wallColor: '#bbf7d0',
      roofColor: '#166534',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'estadio',
      noCommerce: true,
      description: 'Estadio de fútbol local de La Cruz, Nariño.',
    },
    {
      id: 'hub-normal',
      name: 'Normal Superior',
      category: 'Institución Educativa',
      address: 'Av. El Norte · La Cruz',
      zone: municipality,
      x: 22,
      z: -50,
      w: 16,
      d: 11,
      h: 8.8,
      wallColor: '#fef9c3',
      roofColor: '#854d0e',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'colegio',
      noCommerce: true,
      description: 'Institución Educativa Escuela Normal Superior de La Cruz.',
    },
    {
      id: 'hub-sanfrancisco',
      name: 'I.E. San Francisco',
      category: 'Institución Educativa',
      address: 'Barrio Occidente · La Cruz',
      zone: municipality,
      x: -50,
      z: 22,
      w: 15,
      d: 11,
      h: 8.4,
      wallColor: '#e0f2fe',
      roofColor: '#1d4ed8',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'colegio',
      noCommerce: true,
      description: 'Institución Educativa San Francisco de Asís.',
    },
    {
      id: 'hub-cine',
      name: 'Vértice Cine',
      category: 'Cine & Sagas',
      address: 'Cra. 6ª #7-12 · La Cruz',
      zone: municipality,
      x: 50,
      z: 22,
      w: 14,
      d: 11,
      h: 9.0,
      wallColor: '#1e1b4b',
      roofColor: '#4c1d95',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'cine',
      linkedScreen: 'vertice_box',
      description: 'Sala virtual de películas y sagas de Vértice Vivo.',
    },
    {
      id: 'hub-rocola',
      name: 'La Rocola',
      category: 'Música & Discoteca',
      address: 'Calle 7ª · Zona Rosa',
      zone: municipality,
      x: -22,
      z: 50,
      w: 13,
      d: 10,
      h: 7.8,
      wallColor: '#312e81',
      roofColor: '#be123c',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'rocola',
      linkedScreen: 'vertice_box',
      description: 'Música sin conexión y éxitos favoritos de La Rocola.',
    },
    {
      id: 'hub-actividades',
      name: 'Club Actividades',
      category: 'Rifa & Turismo',
      address: 'Parque Sur · La Cruz',
      zone: municipality,
      x: 22,
      z: 50,
      w: 13,
      d: 10,
      h: 7.2,
      wallColor: '#e0f2fe',
      roofColor: '#0369a1',
      isSupermarket: false,
      isRealRegistered: false,
      hubKind: 'actividades',
    },
  ];

  // Keep real registered stores from Vértice Vivo, shifting any slot colliding with a forced landmark to outer blocks
  const outerSlots: Array<{ x: number; z: number }> = [
    { x: -50, z: -50 },
    { x: 50, z: -50 },
    { x: -50, z: 50 },
    { x: 50, z: 50 },
    { x: -82, z: -22 },
    { x: -82, z: 22 },
    { x: -82, z: 50 },
    { x: -82, z: -50 },
    { x: 82, z: -22 },
    { x: 82, z: 22 },
    { x: 82, z: -50 },
    { x: 82, z: 50 },
    { x: -22, z: -82 },
    { x: 22, z: -82 },
  ];
  const finalStores: WorldStore[] = [...forcedLandmarks];
  stores.forEach((st, idx) => {
    const collides = finalStores.some((f) => Math.hypot(f.x - st.x, f.z - st.z) < 13);
    if (collides) {
      const alt = outerSlots[idx % outerSlots.length];
      finalStores.push({ ...st, x: alt.x, z: alt.z, linkedScreen: st.linkedScreen || 'mall' });
    } else {
      finalStores.push({ ...st, linkedScreen: st.linkedScreen || 'mall' });
    }
  });

  // Add ALL Vértice Vivo App modules organized as neat 3D cubículos by district
  APP_CUBICLE_BLUEPRINTS.forEach((bp) => {
    finalStores.push({
      id: bp.id,
      name: bp.name,
      category: bp.category,
      address: `Distrito ${bp.district} · The Cross Matrix`,
      zone: municipality,
      x: bp.x,
      z: bp.z,
      w: bp.w ?? 8.2,
      d: bp.d ?? 7.4,
      h: bp.h ?? 5.6,
      wallColor: bp.wallColor,
      roofColor: bp.roofColor,
      isSupermarket: bp.linkedScreen === 'marketplace',
      isRealRegistered: false,
      hubKind: bp.hubKind ?? 'cubiculo',
      linkedScreen: bp.linkedScreen,
      district: bp.district,
      description: bp.description,
    });
  });

  // Append custom stores/cubículos created directly inside The Cross Matrix by Gestor Total
  const deletedSet = new Set(storeEdits?.deletedIds ?? []);
  const overrides = storeEdits?.overrides ?? {};
  (storeEdits?.customStores ?? []).forEach((cs) => {
    finalStores.push({ ...cs });
  });

  // Apply deletions, overrides & two-way GPS lat/lng synchronization
  const processedStores: WorldStore[] = finalStores
    .filter((st) => !deletedSet.has(st.id))
    .map((st) => {
      const ov = overrides[st.id];
      let nextX = ov?.x ?? st.x;
      let nextZ = ov?.z ?? st.z;
      let nextLat = ov?.lat ?? st.lat;
      let nextLng = ov?.lng ?? st.lng;

      if (typeof ov?.lat === 'number' && typeof ov?.lng === 'number' && ov.x === undefined && ov.z === undefined) {
        const proj = latLngToWorld(ov.lat, ov.lng, centerLat, centerLng);
        nextX = proj.x;
        nextZ = proj.z;
      } else if (typeof nextLat !== 'number' || typeof nextLng !== 'number') {
        const coords = worldToLatLng(nextX, nextZ, centerLat, centerLng);
        nextLat = coords.lat;
        nextLng = coords.lng;
      }

      return {
        ...st,
        ...(ov ? {
          name: ov.name ?? st.name,
          category: ov.category ?? st.category,
          address: ov.address ?? st.address,
          phone: ov.phone !== undefined ? ov.phone : st.phone,
          wallColor: ov.wallColor ?? st.wallColor,
          roofColor: ov.roofColor ?? st.roofColor,
          linkedScreen: ov.linkedScreen ?? st.linkedScreen,
          description: ov.description ?? st.description,
        } : {}),
        x: nextX,
        z: nextZ,
        lat: nextLat,
        lng: nextLng,
      };
    });

  stores.length = 0;
  stores.push(...processedStores);

  // Real registered mototaxis/drivers from Vértice Vivo
  const realDrivers = posts.filter((p) => p.category === 'mototaxi').slice(0, 6);
  const drivers: WorldDriverNpc[] = realDrivers.map((p, idx) => {
    const angle = (idx / Math.max(1, realDrivers.length)) * Math.PI * 2;
    const fallbackX = Math.cos(angle) * 29;
    const fallbackZ = Math.sin(angle) * 29;
    let x = fallbackX;
    let z = fallbackZ;
    if (typeof p.meta.driverLat === 'number' && typeof p.meta.driverLng === 'number') {
      const proj = latLngToWorld(p.meta.driverLat, p.meta.driverLng, centerLat, centerLng);
      x = proj.x;
      z = proj.z;
    }
    return {
      id: `drv-${p.id}`,
      name: (p.meta.authorName || p.title).slice(0, 22),
      vehicleType: /carro|camion/i.test(p.meta.driverProfile?.vehicleType || '') ? 'carro' : 'moto',
      phone: p.contact || undefined,
      x,
      z,
      angle,
      color: idx % 2 === 0 ? '#16b84e' : '#ffd62e',
      isRealRegistered: true,
    };
  });

  // Add default mototaxis if none are registered in the current location yet
  if (drivers.length === 0) {
    drivers.push(
      {
        id: 'drv-default-1',
        name: 'Mototaxi El Parque',
        vehicleType: 'moto',
        x: -14,
        z: 14,
        angle: 0.4,
        color: '#16b84e',
        isRealRegistered: false,
      },
      {
        id: 'drv-default-2',
        name: 'Mototaxi Avenida',
        vehicleType: 'moto',
        x: 33,
        z: -6,
        angle: 1.5,
        color: '#ef3340',
        isRealRegistered: false,
      }
    );
  }

  // 9 named sectors to explore (Mission 5: Recorrer todo el pueblo)
  const sectors: WorldSector[] = [
    { id: 'parque', label: 'Parque Principal', x: 0, z: 0, radius: 18 },
    { id: 'norte', label: 'Barrio Norte', x: 0, z: -55, radius: 22 },
    { id: 'sur', label: 'Barrio Sur', x: 0, z: 55, radius: 22 },
    { id: 'oriente', label: 'Zona Comercial Oriente', x: 55, z: 0, radius: 22 },
    { id: 'occidente', label: 'Barrio Occidente', x: -55, z: 0, radius: 22 },
    { id: 'nororiente', label: 'Alto Mirador', x: 52, z: -52, radius: 24 },
    { id: 'noroccidente', label: 'Sector Supermercados', x: -52, z: -52, radius: 24 },
    { id: 'suroriente', label: 'Estación Transporte', x: 52, z: 52, radius: 24 },
    { id: 'suroccidente', label: 'Paseo de la Quebrada', x: -52, z: 52, radius: 24 },
  ];

  // Mission 1: 5 Golden Keys scattered across town
  const keys: WorldKeyItem[] = [
    { id: 'key-1', label: 'Llave del Parque', x: 10, z: -10, collected: false },
    { id: 'key-2', label: 'Llave del Norte', x: -33, z: -58, collected: false },
    { id: 'key-3', label: 'Llave Comercial', x: 64, z: -12, collected: false },
    { id: 'key-4', label: 'Llave del Sur', x: 14, z: 66, collected: false },
    { id: 'key-5', label: 'Llave de la Quebrada', x: -64, z: 42, collected: false },
  ];

  // Money pickups scattered around streets + aerial rooftop bonuses (reward flying!)
  const moneyPickups: WorldMoneyPickup[] = [
    { id: 'cash-1', label: 'Billetes del Parque', amount: 15000, x: -9, z: 9, y: 0.2, collectedAt: null },
    { id: 'cash-2', label: 'Bolsa Comercial', amount: 20000, x: 33, z: -10, y: 0.2, collectedAt: null },
    { id: 'cash-3', label: 'Fajo del Norte', amount: 15000, x: -4, z: -52, y: 0.2, collectedAt: null },
    { id: 'cash-4', label: 'Billetes Avenida', amount: 10000, x: 58, z: 4, y: 0.2, collectedAt: null },
    { id: 'cash-5', label: 'Fajo del Sur', amount: 20000, x: -16, z: 64, y: 0.2, collectedAt: null },
    { id: 'cash-6', label: 'Billetes Occidente', amount: 15000, x: -60, z: -8, y: 0.2, collectedAt: null },
    { id: 'cash-7', label: 'Tesoro Quebrada', amount: 25000, x: -58, z: 58, y: 0.2, collectedAt: null },
    { id: 'cash-8', label: 'Billetes Estación', amount: 15000, x: 56, z: 56, y: 0.2, collectedAt: null },
    { id: 'cash-9', label: 'Fajo Mirador', amount: 25000, x: 52, z: -52, y: 0.2, collectedAt: null },
    // High aerial bonuses reachable in Fly Mode!
    { id: 'cash-air-1', label: 'Bono Aéreo Parque', amount: 40000, x: 0, z: 0, y: 12.5, collectedAt: null },
    { id: 'cash-air-2', label: 'Techo Cross Style', amount: 35000, x: -22, z: -22, y: 10.5, collectedAt: null },
    { id: 'cash-air-3', label: 'Cúpula Banco Cross', amount: 50000, x: 22, z: -22, y: 12.0, collectedAt: null },
  ];

  // Dog food bags scattered around La Cruz (pick up to feed puppies!)
  const dogFoods: WorldDogFoodItem[] = [
    { id: 'food-1', label: 'Croquetas Parque', x: 8, z: 14, collectedAt: null },
    { id: 'food-2', label: 'Alimento Norte', x: -28, z: -38, collectedAt: null },
    { id: 'food-3', label: 'Alimento Oriente', x: 40, z: -12, collectedAt: null },
    { id: 'food-4', label: 'Alimento Sur', x: -6, z: 44, collectedAt: null },
    { id: 'food-5', label: 'Croquetas Quebrada', x: -50, z: 36, collectedAt: null },
    { id: 'food-6', label: 'Alimento Mirador', x: 46, z: 40, collectedAt: null },
  ];

  // Mission 2: 5 Doors to unlock with keys
  const doors: WorldDoorItem[] = [
    { id: 'door-1', label: 'Puerta del Parque', x: -16, z: -3, angle: Math.PI / 2, opened: false },
    { id: 'door-2', label: 'Puerta Real Norte', x: 0, z: -40, angle: 0, opened: false },
    { id: 'door-3', label: 'Puerta Comercial', x: 40, z: 0, angle: Math.PI / 2, opened: false },
    { id: 'door-4', label: 'Puerta del Sur', x: 0, z: 40, angle: 0, opened: false },
    { id: 'door-5', label: 'Puerta del Mirador', x: 42, z: -42, angle: Math.PI / 4, opened: false },
  ];

  // Mission 3: 5 Rival NPC Bandits patrolling town (arcade non-graphic K.O.)
  const bandits: WorldBanditNpc[] = [
    { id: 'ban-1', name: 'Bandido Sombra', x: -33, z: -18, homeX: -33, homeZ: -18, patrolAngle: 0, hp: 2, maxHp: 2, defeated: false, hitFlash: 0 },
    { id: 'ban-2', name: 'Bandido Norte', x: 33, z: -46, homeX: 33, homeZ: -46, patrolAngle: 1.1, hp: 2, maxHp: 2, defeated: false, hitFlash: 0 },
    { id: 'ban-3', name: 'Bandido Esquina', x: 62, z: 24, homeX: 62, homeZ: 24, patrolAngle: 2.3, hp: 2, maxHp: 2, defeated: false, hitFlash: 0 },
    { id: 'ban-4', name: 'Bandido Sur', x: -24, z: 66, homeX: -24, homeZ: 66, patrolAngle: 3.4, hp: 2, maxHp: 2, defeated: false, hitFlash: 0 },
    { id: 'ban-5', name: 'Bandido Quebrada', x: -66, z: -30, homeX: -66, homeZ: -30, patrolAngle: 4.5, hp: 2, maxHp: 2, defeated: false, hitFlash: 0 },
  ];

  // Mission 4: 5 Puppies to adopt (they follow behind your avatar!)
  const puppies: WorldPuppyItem[] = [
    { id: 'pup-1', name: 'Toby', color: '#c49052', collarColor: '#ef3340', x: 6, z: 9, angle: 0.2, adopted: false },
    { id: 'pup-2', name: 'Luna', color: '#e5e7eb', collarColor: '#0284c7', x: -38, z: -33, angle: 1.2, adopted: false },
    { id: 'pup-3', name: 'Max', color: '#7c4d25', collarColor: '#ffd62e', x: 36, z: -16, angle: 2.4, adopted: false },
    { id: 'pup-4', name: 'Canela', color: '#d9914b', collarColor: '#16b84e', x: -12, z: 48, angle: 3.1, adopted: false },
    { id: 'pup-5', name: 'Nube', color: '#f3f4f6', collarColor: '#ec4899', x: 58, z: 42, angle: 4.8, adopted: false },
  ];

  // Cats wandering La Cruz
  const cats: WorldCatItem[] = [
    { id: 'cat-1', name: 'Michi', color: '#f97316', x: -10, z: -8, angle: 0.5 },
    { id: 'cat-2', name: 'Luna Felina', color: '#1e293b', x: 18, z: -8, angle: 1.7 },
    { id: 'cat-3', name: 'Pelusa', color: '#f8fafc', x: -34, z: 22, angle: 2.9 },
    { id: 'cat-4', name: 'Tigrillo', color: '#ca8a04', x: 38, z: 18, angle: 4.1 },
  ];

  // Sellable green zone expansion lots (buy to build new stores/locales!)
  const lots: WorldLotItem[] = [
    { id: 'lot-1', label: 'Lote Verde 1 · Oriente', x: 112, z: -38, w: 14, d: 12, price: 45000 },
    { id: 'lot-2', label: 'Lote Verde 2 · Oriente', x: 112, z: -12, w: 14, d: 12, price: 55000 },
    { id: 'lot-3', label: 'Lote Verde 3 · Oriente', x: 112, z: 16, w: 14, d: 12, price: 50000 },
    { id: 'lot-4', label: 'Lote Verde 4 · Oriente', x: 112, z: 42, w: 14, d: 12, price: 40000 },
    { id: 'lot-5', label: 'Lote Norte Mirador', x: 24, z: -112, w: 16, d: 12, price: 65000 },
    { id: 'lot-6', label: 'Lote Alto Petacas', x: -24, z: -112, w: 16, d: 12, price: 70000 },
  ];

  // Named Andean Mountain Peaks surrounding La Cruz, Nariño
  const mountains: WorldMountainPeak[] = [
    { id: 'mtn-pulpito', name: 'El Púlpito', x: 0, z: -195, radius: 52, height: 68, color: '#2d5336' },
    { id: 'mtn-cruz', name: 'Cruz de Piedra', x: 175, z: -135, radius: 48, height: 64, color: '#335a3c' },
    { id: 'mtn-chimayoy', name: 'Cerro Chimayoy', x: -180, z: -125, radius: 50, height: 62, color: '#30543a' },
    { id: 'mtn-petacas', name: 'Volcán Petacas', x: 185, z: 95, radius: 58, height: 82, color: '#3e5348' },
    { id: 'mtn-animas', name: 'Las Ánimas', x: -185, z: 115, radius: 56, height: 78, color: '#394f46' },
  ];

  // Rideable vehicles placed strictly on streets (roads at -66, -33, 0, 33, 66)
  const vehicles: WorldVehicle[] = [
    { id: 'veh-bici-1', kind: 'bicicleta', label: 'Bicicleta Verde', color: '#16b84e', x: 0, z: -18, angle: 0, speed: 0, maxSpeed: 16, turnRate: 2.7 },
    { id: 'veh-bici-2', kind: 'bicicleta', label: 'Bicicleta Roja', color: '#ef3340', x: -33, z: 18, angle: Math.PI / 2, speed: 0, maxSpeed: 16, turnRate: 2.7 },
    { id: 'veh-moto-1', kind: 'moto', label: 'Moto Urbana', color: '#ffd62e', x: 0, z: 24, angle: 0, speed: 0, maxSpeed: 28, turnRate: 2.5 },
    { id: 'veh-moto-2', kind: 'moto', label: 'Mototaxi Oficial', color: '#16b84e', x: 33, z: 0, angle: -Math.PI / 2, speed: 0, maxSpeed: 29, turnRate: 2.5, isDriverStation: true },
    { id: 'veh-carro-1', kind: 'carro', label: 'Carro Deportivo', color: '#0284c7', x: 33, z: 18, angle: Math.PI, speed: 0, maxSpeed: 33, turnRate: 2.1 },
    { id: 'veh-carro-2', kind: 'carro', label: 'Sedán Dorado', color: '#f59e0b', x: -33, z: 0, angle: 0, speed: 0, maxSpeed: 32, turnRate: 2.1 },
    { id: 'veh-camion-1', kind: 'camion', label: 'Camión de Carga', color: '#e2e8f0', x: 0, z: -33, angle: Math.PI / 2, speed: 0, maxSpeed: 23, turnRate: 1.5 },
    { id: 'veh-camion-2', kind: 'camion', label: 'Camión Rural', color: '#0f766e', x: -66, z: 0, angle: 0, speed: 0, maxSpeed: 23, turnRate: 1.5 },
    { id: 'veh-volq-1', kind: 'volqueta', label: 'Volqueta Amarilla', color: '#eab308', x: 66, z: -33, angle: Math.PI, speed: 0, maxSpeed: 21, turnRate: 1.35 },
    { id: 'veh-volq-2', kind: 'volqueta', label: 'Volqueta Naranja', color: '#ea580c', x: -33, z: 66, angle: Math.PI / 2, speed: 0, maxSpeed: 21, turnRate: 1.35 },
  ];

  return {
    townKey,
    townLabel,
    municipality,
    department,
    centerLat,
    centerLng,
    worldRadius: WORLD_RADIUS,
    stores,
    drivers,
    sectors,
    keys,
    moneyPickups,
    dogFoods,
    doors,
    bandits,
    puppies,
    cats,
    lots,
    mountains,
    vehicles,
  };
}

// High-resolution procedural satellite/aerial texture of La Cruz, Nariño (zero CORS / zero 404)
export function createSatelliteGroundTexture(maxAnisotropy: number): THREE.CanvasTexture {
  const size = 1024;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Base Andean mountainside satellite green gradient
  const grad = ctx.createRadialGradient(size / 2, size / 2, 120, size / 2, size / 2, size * 0.62);
  grad.addColorStop(0, '#5a6e4b');
  grad.addColorStop(0.58, '#4a663d');
  grad.addColorStop(0.84, '#365432');
  grad.addColorStop(1, '#263d28');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Subtle patchwork agricultural terraces / fincas like Google Earth around La Cruz
  for (let i = 0; i < 190; i += 1) {
    const px = ((i * 73) % size);
    const py = ((i * 137) % size);
    const rw = 26 + (i % 5) * 18;
    const rh = 20 + (i % 4) * 16;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(104, 134, 70, 0.28)' : i % 3 === 1 ? 'rgba(42, 74, 38, 0.30)' : 'rgba(128, 122, 78, 0.20)';
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(((i % 7) - 3) * 0.14);
    ctx.fillRect(-rw / 2, -rh / 2, rw, rh);
    ctx.restore();
  }

  // Natural quebrada / stream slicing through the south-west edge
  ctx.strokeStyle = 'rgba(56, 132, 168, 0.72)';
  ctx.lineWidth = 18;
  ctx.beginPath();
  ctx.moveTo(0, size * 0.72);
  ctx.bezierCurveTo(size * 0.22, size * 0.78, size * 0.34, size * 0.9, size * 0.45, size);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(116, 186, 214, 0.45)';
  ctx.lineWidth = 6;
  ctx.stroke();

  // Convert world coordinates [-WORLD_RADIUS, WORLD_RADIUS] -> canvas pixels
  const toPx = (v: number) => ((v + WORLD_RADIUS) / (WORLD_RADIUS * 2)) * size;

  // Urban blocks concrete base around streets
  ctx.fillStyle = 'rgba(126, 122, 114, 0.55)';
  ctx.fillRect(toPx(-74), toPx(-74), toPx(74) - toPx(-74), toPx(74) - toPx(-74));

  // Street grid (-66, -33, 0, 33, 66)
  const streets = [-66, -33, 0, 33, 66];
  const roadPx = (10 / (WORLD_RADIUS * 2)) * size;

  // Sidewalks
  ctx.fillStyle = '#aba69c';
  streets.forEach((s) => {
    const p = toPx(s);
    ctx.fillRect(toPx(-110), p - roadPx * 0.65, toPx(110) - toPx(-110), roadPx * 1.3);
    ctx.fillRect(p - roadPx * 0.65, toPx(-110), roadPx * 1.3, toPx(110) - toPx(-110));
  });

  // Asphalt roads
  ctx.fillStyle = '#3b4148';
  streets.forEach((s) => {
    const p = toPx(s);
    ctx.fillRect(toPx(-112), p - roadPx * 0.48, toPx(112) - toPx(-112), roadPx * 0.96);
    ctx.fillRect(p - roadPx * 0.48, toPx(-112), roadPx * 0.96, toPx(112) - toPx(-112));
  });

  // Dashed yellow road centerlines
  ctx.strokeStyle = 'rgba(255, 214, 46, 0.85)';
  ctx.lineWidth = 2;
  ctx.setLineDash([12, 10]);
  streets.forEach((s) => {
    const p = toPx(s);
    ctx.beginPath();
    ctx.moveTo(toPx(-108), p);
    ctx.lineTo(toPx(108), p);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(p, toPx(-108));
    ctx.lineTo(p, toPx(108));
    ctx.stroke();
  });
  ctx.setLineDash([]);

  // Parque Principal (central emerald garden + diagonal paths + fountain ring)
  const pk = toPx(0);
  const pkHalf = (15 / (WORLD_RADIUS * 2)) * size;
  ctx.fillStyle = '#d4ccb8';
  ctx.fillRect(pk - pkHalf, pk - pkHalf, pkHalf * 2, pkHalf * 2);
  ctx.fillStyle = '#3f8c47';
  ctx.fillRect(pk - pkHalf * 0.86, pk - pkHalf * 0.86, pkHalf * 1.72, pkHalf * 1.72);
  ctx.strokeStyle = '#dfd8c7';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(pk - pkHalf, pk - pkHalf);
  ctx.lineTo(pk + pkHalf, pk + pkHalf);
  ctx.moveTo(pk + pkHalf, pk - pkHalf);
  ctx.lineTo(pk - pkHalf, pk + pkHalf);
  ctx.stroke();
  ctx.fillStyle = '#3aa0c9';
  ctx.beginPath();
  ctx.arc(pk, pk, pkHalf * 0.24, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#ebe5d8';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Authentic La Cruz, Nariño street labels drawn crisply on asphalt
  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = 'bold 13px system-ui, sans-serif';
  ctx.textAlign = 'center';
  const hNames: Record<number, string> = {
    [-66]: 'Av. El Norte',
    [-33]: 'Calle 5ª',
    0: 'Calle 6ª · Plaza Bolívar',
    33: 'Calle 7ª',
    66: 'Vía La Quebrada',
  };
  const vNames: Record<number, string> = {
    [-66]: 'Cra. 3ª',
    [-33]: 'Cra. 4ª',
    0: 'Cra. 5ª · Centro',
    33: 'Cra. 6ª',
    66: 'Cra. 7ª',
  };
  streets.forEach((s) => {
    const p = toPx(s);
    if (hNames[s]) ctx.fillText(hNames[s], toPx(-50), p + 4);
    if (vNames[s]) {
      ctx.save();
      ctx.translate(p + 4, toPx(50));
      ctx.rotate(-Math.PI / 2);
      ctx.fillText(vNames[s], 0, 0);
      ctx.restore();
    }
  });

  // Subtle satellite rooftop noise inside town blocks
  for (let i = 0; i < 650; i += 1) {
    const rx = toPx(-72 + ((i * 29) % 144));
    const rz = toPx(-72 + ((i * 47) % 144));
    ctx.fillStyle = i % 3 === 0 ? 'rgba(176,84,48,0.18)' : 'rgba(60,68,74,0.16)';
    ctx.fillRect(rx, rz, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, maxAnisotropy);
  tex.needsUpdate = true;
  return tex;
}
