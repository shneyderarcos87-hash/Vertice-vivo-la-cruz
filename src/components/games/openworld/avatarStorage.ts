import { AvatarConfig, MissionProgress, WalletState } from './types';

const AVATAR_KEY_PREFIX = 'vv_cm_avatar_v2_';
const MISSION_KEY_PREFIX = 'vv_cm_missions_v2_';
const WALLET_KEY_PREFIX = 'vv_cm_wallet_v2_';

export function getDefaultAvatar(displayName: string): AvatarConfig {
  return {
    displayName: (displayName || 'Vecino').slice(0, 24),
    gender: 'masculino',
    ageGroup: 'adulto',
    photoUrl: null,
    skinColor: '#e0a87e',
    face: 'feliz',
    hairStyle: 'corto',
    hairColor: '#1f1b18',
    outfitStyle: 'hoodie',
    shirtColor: '#16b84e',
    pantsColor: '#1e293b',
    shoeColor: '#f8fafc',
    accessory: 'gorra',
    accessoryColor: '#ffd62e',
    equippedStick: 'madera',
  };
}

export function loadSavedAvatar(userId: string | null, displayName: string): AvatarConfig {
  const fallback = getDefaultAvatar(displayName);
  try {
    const raw =
      localStorage.getItem(`${AVATAR_KEY_PREFIX}${userId || 'guest'}`) ||
      localStorage.getItem(`vv_ow_avatar_v1_${userId || 'guest'}`);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<AvatarConfig>;
    return {
      ...fallback,
      ...parsed,
      gender: parsed.gender === 'femenino' ? 'femenino' : 'masculino',
      ageGroup: parsed.ageGroup === 'joven' || parsed.ageGroup === 'mayor' ? parsed.ageGroup : 'adulto',
      equippedStick: parsed.equippedStick || 'madera',
      displayName: displayName ? displayName.slice(0, 24) : (parsed.displayName || fallback.displayName),
    };
  } catch {
    return fallback;
  }
}

export function saveAvatarConfig(userId: string | null, config: AvatarConfig): void {
  try {
    localStorage.setItem(`${AVATAR_KEY_PREFIX}${userId || 'guest'}`, JSON.stringify(config));
  } catch {
    // ignore storage errors
  }
}

export function getDefaultMissionProgress(): MissionProgress {
  return {
    keysFound: 0,
    doorsOpened: 0,
    banditsDefeated: 0,
    puppiesAdopted: 0,
    visitedSectorIds: ['parque'],
    allCompleteAnnounced: false,
  };
}

export function loadMissionProgress(userId: string | null, townKey: string): MissionProgress {
  try {
    const raw =
      localStorage.getItem(`${MISSION_KEY_PREFIX}${userId || 'guest'}_${townKey}`) ||
      localStorage.getItem(`vv_ow_missions_v1_${userId || 'guest'}_${townKey}`);
    if (!raw) return getDefaultMissionProgress();
    const parsed = JSON.parse(raw) as Partial<MissionProgress>;
    return {
      keysFound: Number(parsed.keysFound) || 0,
      doorsOpened: Number(parsed.doorsOpened) || 0,
      banditsDefeated: Number(parsed.banditsDefeated) || 0,
      puppiesAdopted: Number(parsed.puppiesAdopted) || 0,
      visitedSectorIds: Array.isArray(parsed.visitedSectorIds) ? parsed.visitedSectorIds : ['parque'],
      allCompleteAnnounced: Boolean(parsed.allCompleteAnnounced),
    };
  } catch {
    return getDefaultMissionProgress();
  }
}

export function saveMissionProgress(
  userId: string | null,
  townKey: string,
  progress: MissionProgress
): void {
  try {
    localStorage.setItem(
      `${MISSION_KEY_PREFIX}${userId || 'guest'}_${townKey}`,
      JSON.stringify(progress)
    );
  } catch {
    // ignore storage errors
  }
}

export function getDefaultWallet(): WalletState {
  return {
    balance: 50000,
    foodCount: 2,
    ownedItemIds: ['stick:madera'],
    loans: [],
    transactions: [
      {
        id: 'init-bonus',
        kind: 'mission',
        label: 'Bono de bienvenida The Cross Matrix',
        amount: 50000,
        createdAt: Date.now(),
      },
    ],
  };
}

export function loadWalletState(userId: string | null, townKey: string): WalletState {
  try {
    const raw = localStorage.getItem(`${WALLET_KEY_PREFIX}${userId || 'guest'}_${townKey}`);
    if (!raw) return getDefaultWallet();
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    const owned = Array.isArray(parsed.ownedItemIds) ? parsed.ownedItemIds : ['stick:madera'];
    if (!owned.includes('stick:madera')) owned.push('stick:madera');
    return {
      balance: typeof parsed.balance === 'number' && Number.isFinite(parsed.balance) ? Math.max(0, Math.round(parsed.balance)) : 50000,
      foodCount: typeof parsed.foodCount === 'number' && Number.isFinite(parsed.foodCount) ? Math.max(0, Math.round(parsed.foodCount)) : 2,
      ownedItemIds: owned,
      loans: Array.isArray(parsed.loans) ? parsed.loans : [],
      transactions: Array.isArray(parsed.transactions) ? parsed.transactions.slice(0, 40) : [],
    };
  } catch {
    return getDefaultWallet();
  }
}

export function saveWalletState(
  userId: string | null,
  townKey: string,
  wallet: WalletState
): void {
  try {
    localStorage.setItem(
      `${WALLET_KEY_PREFIX}${userId || 'guest'}_${townKey}`,
      JSON.stringify({
        ...wallet,
        transactions: wallet.transactions.slice(0, 40),
      })
    );
  } catch {
    // ignore storage errors
  }
}

export interface SavedLotRecord {
  lotId: string;
  ownerId?: string;
  builtName: string;
  builtCategory: string;
}

export function loadSavedLots(userId: string | null, townKey: string): SavedLotRecord[] {
  try {
    const raw = localStorage.getItem(`vv_cm_lots_${userId || 'guest'}_${townKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveOwnedLots(userId: string | null, townKey: string, lots: SavedLotRecord[]): void {
  try {
    localStorage.setItem(`vv_cm_lots_${userId || 'guest'}_${townKey}`, JSON.stringify(lots));
  } catch {
    // ignore
  }
}

export function loadPetCare(userId: string | null, townKey: string) {
  const fallback = {
    adoptedDogId: null as string | null,
    adoptedDogName: null as string | null,
    hunger: 80,
    hygiene: 85,
    energy: 85,
    affection: 75,
    sleeping: false,
  };
  try {
    const raw = localStorage.getItem(`vv_cm_pet_${userId || 'guest'}_${townKey}`);
    if (!raw) return fallback;
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

export function savePetCare(userId: string | null, townKey: string, pet: ReturnType<typeof loadPetCare>): void {
  try {
    localStorage.setItem(`vv_cm_pet_${userId || 'guest'}_${townKey}`, JSON.stringify(pet));
  } catch {
    // ignore
  }
}

export interface WorldStoreOverride {
  id: string;
  name?: string;
  category?: string;
  address?: string;
  phone?: string;
  x?: number;
  z?: number;
  lat?: number;
  lng?: number;
  wallColor?: string;
  roofColor?: string;
  linkedScreen?: import('../../../types').AppScreen;
  description?: string;
}

export interface WorldStoreEdits {
  deletedIds: string[];
  overrides: Record<string, WorldStoreOverride>;
  customStores: Array<import('./types').WorldStore>;
}

const DEFAULT_EDITS: WorldStoreEdits = {
  deletedIds: [],
  overrides: {},
  customStores: [],
};

export function loadWorldStoreEdits(townKey: string): WorldStoreEdits {
  try {
    const raw = localStorage.getItem(`vv_cm_gestor_edits_${townKey}`);
    if (!raw) return DEFAULT_EDITS;
    const parsed = JSON.parse(raw) as Partial<WorldStoreEdits>;
    return {
      deletedIds: Array.isArray(parsed.deletedIds) ? parsed.deletedIds : [],
      overrides: parsed.overrides && typeof parsed.overrides === 'object' ? parsed.overrides : {},
      customStores: Array.isArray(parsed.customStores) ? parsed.customStores : [],
    };
  } catch {
    return DEFAULT_EDITS;
  }
}

export function saveWorldStoreEdits(townKey: string, edits: WorldStoreEdits): void {
  try {
    localStorage.setItem(`vv_cm_gestor_edits_${townKey}`, JSON.stringify(edits));
  } catch {
    // ignore
  }
}
