export type AppScreen =
  | 'splash'
  | 'auth'
  | 'home'
  | 'marketplace'
  | 'publish'
  | 'mototaxi'
  | 'domicilios'
  | 'subastas'
  | 'empenos'
  | 'directorio'
  | 'foro'
  | 'empleo'
  | 'inmuebles'
  | 'vehiculos'
  | 'campo'
  | 'eventos'
  | 'calendario'
  | 'lugares'
  | 'emisoras'
  | 'info'
  | 'favoritos'
  | 'mensajes'
  | 'juegos'
  | 'perfil'
  | 'admin'
  | 'bolsa'
  | 'mall'
  | 'mascotas'
  | 'perdidos'
  | 'gps'
  | 'farmacias_turno'
  | 'encuestas'
  | 'vertice_box';

export type PostStatus =
  | 'pending'
  | 'draft'
  | 'published'
  | 'paused'
  | 'rejected'
  | 'removed';

export type CommentStatus = 'pending' | 'published' | 'hidden' | 'removed';

export type DealStatus =
  | 'reported'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'disputed';

export type PresenceStatus = 'activo' | 'ausente' | 'espera' | 'oculto';

export type DriverWorkStatus = 'activo' | 'descansando' | 'en_viaje' | 'no_activo';

export interface PaymentMethodsMeta {
  nequiNumber?: string;
  nequiHolder?: string;
  bankName?: string;
  bankAccountType?: 'Ahorros' | 'Corriente';
  bankAccountNumber?: string;
  bankHolder?: string;
  breBKey?: string;
}

export interface FavoriteSellerItem {
  userId: string;
  name: string;
  avatarUrl?: string;
  zone?: string;
}

export interface JobProfileMeta {
  personName: string;
  profession: string;
  activities: string;
  ratePerJob: string;
  workDays: string[];
}

export type DriverVehicleClass =
  | 'Mototaxi'
  | 'Automóvil Mazda'
  | 'Camioneta'
  | 'Piaggio'
  | 'Camión';

export interface DriverProfileMeta {
  vehicleType: DriverVehicleClass;
  scope: 'Municipal' | 'Departamental' | 'Municipal y Departamental';
  modalities: string[];
  baseRate: string;
  plate?: string;
  docs: {
    cedula?: string;
    pase?: string;
    tarjetaPropiedad?: string;
    seguro?: string;
    tecnomecanica?: string;
    vehiculo?: string;
    tarifaFoto?: string;
  };
}

export interface PostMeta {
  images?: string[];
  imageLabels?: string[];
  bannerImage?: string;
  intent?: 'compra' | 'venta' | 'servicio' | 'subasta' | 'empeno';
  specs?: Record<string, string>;
  authorName?: string;
  authorAvatar?: string;
  auctionDate?: string;
  auctionSchedule?: string;
  auctionEnd?: string;
  auctionActivatedAt?: string;
  auctionConfirmedBySeller?: boolean;
  auctionWinnerName?: string;
  auctionWinningBid?: number;
  minIncrement?: number;
  currentBid?: number;
  pawnTermDays?: number;
  pawnInterestPct?: number;
  businessActivity?: string;
  businessEmail?: string;
  completedRides?: number;
  salesCount?: number;
  salesTotal?: number;
  favoriteVotes?: number;
  paymentMethods?: PaymentMethodsMeta;
  jobInfo?: JobProfileMeta;
  driverProfile?: DriverProfileMeta;
  driverStatus?: DriverWorkStatus;
  driverLat?: number;
  driverLng?: number;
  storeType?: 'virtual' | 'fisica';
  storeCategory?: string;
  storeHours?: string;
  storeLat?: number;
  storeLng?: number;
  storeAddress?: string;
  propertyMode?: 'venta' | 'permuta' | 'alquiler';
  petInfo?: {
    animal: 'Perro' | 'Gato' | 'Otro';
    species?: string;
    breed: string;
    color: string;
    ageYears: string;
    vaccinated: boolean;
    petName: string;
  };
  lostItemInfo?: {
    itemType: string;
    color: string;
    dimensions: string;
    foundDate: string;
    foundPlace: string;
    finderPhone: string;
  };
  pharmacyInfo?: {
    is24h: boolean;
    scheduleText: string;
    dutyDate: string;
    address: string;
    phoneCall: string;
    whatsapp: string;
    deliveryAvailable?: boolean;
  };
}

export interface PostRecord {
  id: string;
  owner_id: string | null;
  category: string;
  title: string;
  description: string;
  price: string | null;
  contact: string | null;
  zone: string;
  status: PostStatus;
  created_at: string;
  updated_at: string;
}

export interface ParsedPost extends PostRecord {
  cleanDescription: string;
  meta: PostMeta;
}

export interface ProfileRecord {
  id: string;
  display_name: string;
  phone: string | null;
  zone: string;
  cedula: string | null;
  address: string | null;
  age: number | null;
  gender: string | null;
  avatar_url: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CommentRecord {
  id: string;
  post_id: string;
  owner_id: string;
  body: string;
  status: CommentStatus;
  moderated_by: string | null;
  moderated_at: string | null;
  created_at: string;
}

export interface DealRecord {
  id: string;
  post_id: string | null;
  buyer_id: string | null;
  seller_id: string | null;
  agreed_value: number | null;
  category: string;
  status: DealStatus;
  notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface AppEventRecord {
  id: number;
  actor_id: string | null;
  event_type: string;
  entity_type: string | null;
  entity_id: string | null;
  session_id: string | null;
  metadata: Record<string, unknown>;
  created_at: string;
}

export interface UserSuspensionRecord {
  user_id: string;
  suspended: boolean;
  reason: string;
  suspended_by: string | null;
  suspended_at: string;
  expires_at: string | null;
}

export interface RadioStationItem {
  id: string;
  name: string;
  dial: string;
  tagline: string;
  genres: string;
  streamUrl?: string;
  webUrl: string;
  altUrl?: string;
  whatsapp?: string;
  logoUrl?: string;
}

export type FontFamilyKey =
  | 'colonna'
  | 'dm_sans'
  | 'plus_jakarta'
  | 'cinzel'
  | 'playfair'
  | 'montserrat'
  | 'outfit'
  | 'syne'
  | 'bebas'
  | 'editorial'
  | 'mono'
  | 'system';

export type FontSizeKey = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

export interface ElementTypography {
  font?: FontFamilyKey;
  size?: FontSizeKey;
}

export interface TypographyConfig {
  buttons?: ElementTypography;
  headings?: ElementTypography;
  body?: ElementTypography;
  wordmark?: ElementTypography;
  cards?: ElementTypography;
}

export interface AppVisualSettings {
  brandTitle?: string;
  homeKicker?: string;
  dailySlogan: string;
  primaryColor: string;
  colorIntensity?: number;
  splashSubtitle: string;
  footerTagline?: string;
  whatsappOfficial: string;
  contactEmail?: string;
  socialFacebook?: string;
  socialInstagram?: string;
  socialTiktok?: string;
  socialYoutube?: string;
  socialX?: string;
  socialThreads?: string;
  auctionScheduleText: string;
  pawnServiceEnabled?: boolean;
  pawnActiveDays?: string[];
  pawnScheduleText?: string;
  buttonCase?: 'lowercase' | 'normal' | 'uppercase';
  fontStyle?: 'modern' | 'editorial' | 'classic' | 'mono';
  fontScale?: 'small' | 'normal' | 'large';
  typography?: TypographyConfig;
  visualConfigUpdatedAt?: string;
  ctaStartLabel?: string;
  ctaBuyLabel?: string;
  ctaSellLabel?: string;
  locationLabel?: string;
  heroBgUrl?: string;
  splashBgUrl?: string;
  appBgColor?: string;
  appBgImageUrl?: string;
  adminNoticeBanner?: string;
  disabledModules?: string[];
  moduleOrder?: string[];
  radioStations?: RadioStationItem[];
  bolsaManagerName?: string;
  bolsaManagerEmail?: string;
  bolsaManagerPassword?: string;
  bolsaMarketNotice?: string;
  cineHoyHeadline?: string;
  tocadiscoHeadline?: string;
  fbLiveUrl?: string;
  fbLiveTitle?: string;
  fbLiveDescription?: string;
  fbLiveActive?: boolean;
  locationSelectorEnabled?: boolean;
  storeLivesEnabled?: boolean;
}


