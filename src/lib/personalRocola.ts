import { supabase } from './supabase';

export type PersonalTrackKind = 'mp3' | 'video';

export interface PersonalRocolaTrack {
  id: string;
  title: string;
  artist: string;
  kind: PersonalTrackKind;
  url: string;
  createdAt: string;
}

const MAX_PERSONAL_TRACKS = 80;

function getStorageKey(userId: string): string {
  return `vv_personal_rocola_v1_${userId}`;
}

export function loadLocalPersonalRocola(userId: string | null): PersonalRocolaTrack[] {
  if (!userId) return [];
  try {
    const raw = localStorage.getItem(getStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.url === 'string')
      .map((t) => ({
        id: String(t.id),
        title: String(t.title),
        artist: typeof t.artist === 'string' ? t.artist : 'Mi colección',
        kind: t.kind === 'video' ? ('video' as const) : ('mp3' as const),
        url: String(t.url),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
      }))
      .slice(0, MAX_PERSONAL_TRACKS);
  } catch {
    return [];
  }
}

export function saveLocalPersonalRocola(userId: string | null, items: PersonalRocolaTrack[]): void {
  if (!userId) return;
  try {
    localStorage.setItem(getStorageKey(userId), JSON.stringify(items.slice(0, MAX_PERSONAL_TRACKS)));
  } catch {
    // ignore storage quota errors
  }
}

/**
 * Loads the authenticated user's isolated private Rocola library from
 * Supabase user_metadata (merged safely with local per-user backup).
 * Completely independent from Gestor Total's catalog and from all other users.
 */
export async function syncPersonalRocolaFromAccount(
  userId: string | null
): Promise<PersonalRocolaTrack[]> {
  if (!userId) return [];
  const local = loadLocalPersonalRocola(userId);
  try {
    const { data, error } = await supabase.auth.getUser();
    if (error || !data?.user || data.user.id !== userId) {
      return local;
    }
    const remoteRaw = data.user.user_metadata?.vv_personal_rocola;
    if (!Array.isArray(remoteRaw)) {
      return local;
    }
    const remote: PersonalRocolaTrack[] = remoteRaw
      .filter((t) => t && typeof t.id === 'string' && typeof t.title === 'string' && typeof t.url === 'string')
      .map((t) => ({
        id: String(t.id),
        title: String(t.title),
        artist: typeof t.artist === 'string' ? t.artist : 'Mi colección',
        kind: t.kind === 'video' ? ('video' as const) : ('mp3' as const),
        url: String(t.url),
        createdAt: typeof t.createdAt === 'string' ? t.createdAt : new Date().toISOString(),
      }));

    // Merge by id keeping newest first
    const byId = new Map<string, PersonalRocolaTrack>();
    [...remote, ...local].forEach((t) => {
      if (!byId.has(t.id)) byId.set(t.id, t);
    });
    const merged = Array.from(byId.values())
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .slice(0, MAX_PERSONAL_TRACKS);
    saveLocalPersonalRocola(userId, merged);
    return merged;
  } catch {
    return local;
  }
}

export async function savePersonalRocolaToAccount(
  userId: string | null,
  items: PersonalRocolaTrack[]
): Promise<{ savedRemote: boolean }> {
  if (!userId) return { savedRemote: false };
  const trimmed = items.slice(0, MAX_PERSONAL_TRACKS);
  saveLocalPersonalRocola(userId, trimmed);
  try {
    const { data } = await supabase.auth.getUser();
    if (!data?.user || data.user.id !== userId) {
      return { savedRemote: false };
    }
    const { error } = await supabase.auth.updateUser({
      data: { vv_personal_rocola: trimmed },
    });
    return { savedRemote: !error };
  } catch {
    return { savedRemote: false };
  }
}
