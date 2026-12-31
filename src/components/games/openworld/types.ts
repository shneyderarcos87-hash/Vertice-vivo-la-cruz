import { AppScreen } from '../../../types';

export type HairStyle =
  | 'corto'
  | 'afro'
  | 'largo'
  | 'cola'
  | 'crestas'
  | 'ondulado';

export type OutfitStyle =
  | 'camiseta'
  | 'hoodie'
  | 'chaqueta'
  | 'deportivo'
  | 'urbano';

export type AccessoryStyle =
  | 'ninguno'
  | 'gorra'
  | 'gafas'
  | 'audifonos'
  | 'mochila'
  | 'sombrero'
  | 'corona';

export type FaceExpression =
  | 'feliz'
  | 'serio'
  | 'guino'
  | 'sorprendido'
  | 'cool';

export type VehicleKind =
  | 'bicicleta'
  | 'moto'
  | 'carro'
  | 'camion'
  | 'volqueta';

export type StickKind = 'madera' | 'neon' | 'dorado' | 'titanio';

export type AvatarGender = 'masculino' | 'femenino';
export type AvatarAgeGroup = 'joven' | 'adulto' | 'mayor';

export interface AvatarConfig {
  displayName: string;
  gender: AvatarGender;
  ageGroup: AvatarAgeGroup;
  photoUrl?: string | null;
  skinColor: string;
  face: FaceExpression;
  hairStyle: HairStyle;
  hairColor: string;
  outfitStyle: OutfitStyle;
  shirtColor: string;
  pantsColor: string;
  shoeColor: string;
  accessory: AccessoryStyle;
  accessoryColor: string;
  equippedStick: StickKind;
}

export interface WorldStore {
  id: string;
  name: string;
  category: string;
  address: string;
  phone?: string;
  zone: string;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  wallColor: string;
  roofColor: string;
  isSupermarket: boolean;
  isRealRegistered: boolean;
  logoUrl?: string | null;
  hubKind?: 'ropa' | 'banco' | 'actividades' | 'iglesia' | 'parque' | 'plaza_mercado' | 'colegio' | 'estadio' | 'alcaldia' | 'cine' | 'rocola' | 'farmacia' | 'cubiculo';
  linkedScreen?: AppScreen;
  district?: string;
  lat?: number;
  lng?: number;
  noCommerce?: boolean;
  photos?: string[];
  description?: string;
}

export interface WorldDriverNpc {
  id: string;
  name: string;
  vehicleType: 'moto' | 'carro';
  phone?: string;
  x: number;
  z: number;
  angle: number;
  color: string;
  isRealRegistered: boolean;
}

export interface WorldVehicle {
  id: string;
  kind: VehicleKind;
  label: string;
  color: string;
  x: number;
  z: number;
  angle: number;
  speed: number;
  maxSpeed: number;
  turnRate: number;
  isDriverStation?: boolean;
}

export interface WorldKeyItem {
  id: string;
  label: string;
  x: number;
  z: number;
  collected: boolean;
}

export interface WorldMoneyPickup {
  id: string;
  label: string;
  amount: number;
  x: number;
  y: number;
  z: number;
  collectedAt: number | null;
  dynamic?: boolean;
}

export interface WorldDogFoodItem {
  id: string;
  label: string;
  x: number;
  z: number;
  collectedAt: number | null;
}

export interface WorldDoorItem {
  id: string;
  label: string;
  x: number;
  z: number;
  angle: number;
  opened: boolean;
}

export interface WorldBanditNpc {
  id: string;
  name: string;
  x: number;
  z: number;
  homeX: number;
  homeZ: number;
  patrolAngle: number;
  hp: number;
  maxHp: number;
  defeated: boolean;
  hitFlash: number;
}

export interface WorldPuppyItem {
  id: string;
  name: string;
  color: string;
  collarColor: string;
  x: number;
  z: number;
  angle: number;
  adopted: boolean;
}

export interface WorldCatItem {
  id: string;
  name: string;
  color: string;
  x: number;
  z: number;
  angle: number;
}

export interface WorldLotItem {
  id: string;
  label: string;
  x: number;
  z: number;
  w: number;
  d: number;
  price: number;
  ownerId?: string | null;
  builtName?: string | null;
  builtCategory?: string | null;
}

export interface WorldMountainPeak {
  id: string;
  name: string;
  x: number;
  z: number;
  radius: number;
  height: number;
  color: string;
}

export interface PetCareState {
  adoptedDogId: string | null;
  adoptedDogName: string | null;
  hunger: number; // 0..100
  hygiene: number; // 0..100
  energy: number; // 0..100
  affection: number; // 0..100
  sleeping: boolean;
}

export interface WorldSector {
  id: string;
  label: string;
  x: number;
  z: number;
  radius: number;
}

export interface MissionProgress {
  keysFound: number;
  doorsOpened: number;
  banditsDefeated: number;
  puppiesAdopted: number;
  visitedSectorIds: string[];
  allCompleteAnnounced?: boolean;
}

export interface LoanRecord {
  id: string;
  direction: 'lent' | 'borrowed';
  counterpartyId: string;
  counterpartyName: string;
  principal: number;
  totalDue: number;
  createdAt: number;
  isNpc?: boolean;
  settled?: boolean;
}

export interface MoneyTransaction {
  id: string;
  kind: 'pickup' | 'mission' | 'gift_sent' | 'gift_received' | 'loan_given' | 'loan_taken' | 'loan_repaid' | 'loan_collected' | 'purchase' | 'activity' | 'raffle_win';
  label: string;
  amount: number; // positive = credit, negative = debit
  createdAt: number;
}

export interface WalletState {
  balance: number;
  foodCount: number;
  ownedItemIds: string[];
  loans: LoanRecord[];
  transactions: MoneyTransaction[];
}

export interface RemoteWorldPlayer {
  id: string;
  name: string;
  avatar: AvatarConfig;
  x: number;
  y: number;
  z: number;
  angle: number;
  flying?: boolean;
  vehicleKind: VehicleKind | null;
  chatText?: string;
  chatAt?: number;
  updatedAt: number;
}

export interface WorldChatMessage {
  id: string;
  senderId: string;
  senderName: string;
  text: string;
  createdAt: number;
}

export interface WorldMoneyEvent {
  id: string;
  kind: 'gift' | 'loan' | 'repay';
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
  loanId?: string;
  createdAt: number;
}

export interface OpenWorldTownConfig {
  townKey: string;
  townLabel: string;
  municipality: string;
  department: string;
  centerLat: number;
  centerLng: number;
  worldRadius: number;
  stores: WorldStore[];
  drivers: WorldDriverNpc[];
  sectors: WorldSector[];
  keys: WorldKeyItem[];
  moneyPickups: WorldMoneyPickup[];
  dogFoods: WorldDogFoodItem[];
  doors: WorldDoorItem[];
  bandits: WorldBanditNpc[];
  puppies: WorldPuppyItem[];
  cats: WorldCatItem[];
  lots: WorldLotItem[];
  mountains: WorldMountainPeak[];
  vehicles: WorldVehicle[];
}

export interface ShopClothingItem {
  id: string;
  name: string;
  category: 'ropa' | 'accesorio' | 'peinado';
  price: number;
  description: string;
  swatch: string;
  apply: Partial<AvatarConfig>;
}

export interface ShopStickItem {
  id: StickKind;
  name: string;
  price: number;
  damage: number;
  color: string;
  description: string;
}

export interface ActivityOption {
  id: 'mototaxi' | 'turbo' | 'cafe' | 'rifa' | 'cachorros' | 'radar' | 'fuegos';
  name: string;
  price: number;
  description: string;
}

export const NPC_NEIGHBORS: Array<{ id: string; name: string; role: string }> = [
  { id: 'npc-rosa', name: 'Doña Rosa', role: 'Tendera del Parque' },
  { id: 'npc-carlos', name: 'Don Carlos', role: 'Mototaxi Oficial' },
  { id: 'npc-mateo', name: 'Mateo Cruz', role: 'Estudiante Matrix' },
  { id: 'npc-lucia', name: 'Lucía P.', role: 'Diseñadora Cross Style' },
];

export const STICK_CATALOG: ShopStickItem[] = [
  {
    id: 'madera',
    name: 'Palo Clásico',
    price: 0,
    damage: 1,
    color: '#a16207',
    description: 'Bate de madera tradicional (incluido gratis).',
  },
  {
    id: 'neon',
    name: 'Bate Neón Cross',
    price: 25000,
    damage: 2,
    color: '#16b84e',
    description: 'Energía verde Matrix: derrota bandidos más rápido.',
  },
  {
    id: 'dorado',
    name: 'Bastón Dorado',
    price: 45000,
    damage: 3,
    color: '#ffd62e',
    description: 'Palo real dorado con destello de estrellas.',
  },
  {
    id: 'titanio',
    name: 'Bate de Titanio',
    price: 75000,
    damage: 4,
    color: '#38bdf8',
    description: 'Máxima potencia arcade + extra de dinero al ganar.',
  },
];

export const CLOTHING_SHOP_CATALOG: ShopClothingItem[] = [
  {
    id: 'outfit-matrix-hoodie',
    name: 'Hoodie Matrix Verde',
    category: 'ropa',
    price: 18000,
    description: 'Estilo urbano oficial de The Cross Matrix.',
    swatch: '#16b84e',
    apply: { outfitStyle: 'hoodie', shirtColor: '#16b84e', pantsColor: '#0f172a' },
  },
  {
    id: 'outfit-chaqueta-roja',
    name: 'Chaqueta Fuego Cruz',
    category: 'ropa',
    price: 24000,
    description: 'Chaqueta de cuero roja con cremallera metálica.',
    swatch: '#ef3340',
    apply: { outfitStyle: 'chaqueta', shirtColor: '#ef3340', pantsColor: '#111827' },
  },
  {
    id: 'outfit-deportivo-dorado',
    name: 'Conjunto Oro VIP',
    category: 'ropa',
    price: 32000,
    description: 'Uniforme deportivo edición dorada de lujo.',
    swatch: '#ffd62e',
    apply: { outfitStyle: 'deportivo', shirtColor: '#ffd62e', pantsColor: '#1e293b', shoeColor: '#ffd62e' },
  },
  {
    id: 'outfit-urbano-cyan',
    name: 'Streetwear Neo Cyan',
    category: 'ropa',
    price: 28000,
    description: 'Pinta moderna futurista azul eléctrica.',
    swatch: '#0284c7',
    apply: { outfitStyle: 'urbano', shirtColor: '#0284c7', pantsColor: '#f8fafc', shoeColor: '#0284c7' },
  },
  {
    id: 'outfit-rosa-pop',
    name: 'Chaqueta Neo Rosa',
    category: 'ropa',
    price: 26000,
    description: 'Look brillante para destacar en el parque.',
    swatch: '#ec4899',
    apply: { outfitStyle: 'chaqueta', shirtColor: '#ec4899', pantsColor: '#1e1b4b', shoeColor: '#f8fafc' },
  },
  {
    id: 'acc-gafas-pro',
    name: 'Gafas Neo Matrix',
    category: 'accesorio',
    price: 12000,
    description: 'Lentes oscuros reflejantes de última moda.',
    swatch: '#0f172a',
    apply: { accessory: 'gafas', accessoryColor: '#16b84e', face: 'cool' },
  },
  {
    id: 'acc-audifonos-pro',
    name: 'Audífonos Studio',
    category: 'accesorio',
    price: 15000,
    description: 'Diadema gamer para volar con estilo.',
    swatch: '#38bdf8',
    apply: { accessory: 'audifonos', accessoryColor: '#38bdf8' },
  },
  {
    id: 'acc-mochila-viajero',
    name: 'Mochila Explorador',
    category: 'accesorio',
    price: 14000,
    description: 'Ideal para recorrer todos los sectores.',
    swatch: '#f97316',
    apply: { accessory: 'mochila', accessoryColor: '#f97316' },
  },
  {
    id: 'acc-sombrero-narino',
    name: 'Sombrero Regional',
    category: 'accesorio',
    price: 16000,
    description: 'Tradición nariñense con elegancia.',
    swatch: '#d6d3d1',
    apply: { accessory: 'sombrero', accessoryColor: '#e7e5e4' },
  },
  {
    id: 'acc-corona-vip',
    name: 'Corona Rey Matrix',
    category: 'accesorio',
    price: 55000,
    description: 'La joya más exclusiva de todo el pueblo.',
    swatch: '#ffd62e',
    apply: { accessory: 'corona', accessoryColor: '#ffd62e' },
  },
  {
    id: 'hair-crestas-pro',
    name: 'Crestas Eléctricas',
    category: 'peinado',
    price: 11000,
    description: 'Peinado moderno con tono azul neón.',
    swatch: '#2c5ea6',
    apply: { hairStyle: 'crestas', hairColor: '#2c5ea6' },
  },
  {
    id: 'hair-largo-plata',
    name: 'Cabello Plata Matrix',
    category: 'peinado',
    price: 13000,
    description: 'Cabello largo platinado de colección.',
    swatch: '#f1f5f9',
    apply: { hairStyle: 'largo', hairColor: '#f1f5f9' },
  },
];

export const ACTIVITY_CATALOG: ActivityOption[] = [
  {
    id: 'mototaxi',
    name: 'Viaje en Mototaxi Express',
    price: 12000,
    description: 'Te lleva rápido al Parque Principal o a la zona de la siguiente llave.',
  },
  {
    id: 'turbo',
    name: 'Turbo Aéreo (45 s)',
    price: 15000,
    description: 'Multiplica tu velocidad al volar y caminar durante 45 segundos.',
  },
  {
    id: 'cafe',
    name: 'Café & Pan de La Cruz',
    price: 8000,
    description: 'Recarga energía con destello dorado y suma puntos al ranking.',
  },
  {
    id: 'rifa',
    name: 'Rifa Rápida Matrix',
    price: 10000,
    description: 'Prueba tu suerte y gana entre $0 y $60.000 al instante.',
  },
  {
    id: 'cachorros',
    name: 'Premio para Cachorros',
    price: 9000,
    description: 'Alimenta y alegra a tus perritos con lluvia de corazones.',
  },
  {
    id: 'radar',
    name: 'Radar de Llaves y Dinero',
    price: 18000,
    description: 'Te indica la dirección exacta y distancia de la llave o billete más cercano.',
  },
  {
    id: 'fuegos',
    name: 'Fuegos Artificiales',
    price: 20000,
    description: 'Lanza un espectáculo de fuegos artificiales 3D sobre el Parque Principal.',
  },
];

export const SKIN_TONES = [
  '#fde2cc',
  '#f4c7a1',
  '#e0a87e',
  '#c68642',
  '#8d5524',
  '#5c3317',
];

export const HAIR_COLORS = [
  '#1f1b18',
  '#4a2e19',
  '#8c5a2b',
  '#d4a84f',
  '#a62c2c',
  '#2c5ea6',
  '#7e3aa6',
  '#f1f5f9',
];

export const OUTFIT_COLORS = [
  '#16b84e',
  '#ef3340',
  '#0284c7',
  '#ffd62e',
  '#7c3aed',
  '#f97316',
  '#111827',
  '#f8fafc',
  '#ec4899',
  '#14b8a6',
];

export const HAIR_STYLE_OPTIONS: Array<{ id: HairStyle; label: string }> = [
  { id: 'corto', label: 'Corto' },
  { id: 'ondulado', label: 'Ondulado' },
  { id: 'largo', label: 'Largo' },
  { id: 'cola', label: 'Cola' },
  { id: 'afro', label: 'Afro' },
  { id: 'crestas', label: 'Crestas' },
];

export const OUTFIT_STYLE_OPTIONS: Array<{ id: OutfitStyle; label: string }> = [
  { id: 'camiseta', label: 'Camiseta' },
  { id: 'hoodie', label: 'Hoodie' },
  { id: 'chaqueta', label: 'Chaqueta' },
  { id: 'deportivo', label: 'Deportivo' },
  { id: 'urbano', label: 'Urbano' },
];

export const ACCESSORY_OPTIONS: Array<{ id: AccessoryStyle; label: string }> = [
  { id: 'ninguno', label: 'Ninguno' },
  { id: 'gorra', label: 'Gorra' },
  { id: 'gafas', label: 'Gafas' },
  { id: 'audifonos', label: 'Audífonos' },
  { id: 'mochila', label: 'Mochila' },
  { id: 'sombrero', label: 'Sombrero' },
  { id: 'corona', label: 'Corona' },
];

export const FACE_OPTIONS: Array<{ id: FaceExpression; label: string }> = [
  { id: 'feliz', label: 'Feliz' },
  { id: 'cool', label: 'Cool' },
  { id: 'guino', label: 'Guiño' },
  { id: 'serio', label: 'Serio' },
  { id: 'sorprendido', label: 'Asombro' },
];

export const VEHICLE_LABELS: Record<VehicleKind, string> = {
  bicicleta: 'Bicicleta',
  moto: 'Moto',
  carro: 'Carro',
  camion: 'Camión',
  volqueta: 'Volqueta',
};

export function formatMoney(amount: number): string {
  const safe = Math.round(Number(amount) || 0);
  return `$${safe.toLocaleString('es-CO')}`;
}
