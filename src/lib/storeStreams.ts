import { supabase } from './supabase';

export type StoreStreamKind = 'tiktok_live' | 'video_live' | 'podcast';

export interface StoreLiveStream {
  id: string;
  storeId?: string;
  storeName: string;
  ownerId: string;
  ownerName: string;
  ownerAvatar?: string;
  title: string;
  description: string;
  kind: StoreStreamKind;
  externalUrl?: string;
  locationKey?: string;
  locationLabel?: string;
  active: boolean;
  startedAt: string;
}

const STORAGE_KEY = 'vv_store_lives_v1';
export const STORE_LIVES_CHANNEL = 'vv:store:lives';

export function loadStoreLivesLocal(): StoreLiveStream[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as StoreLiveStream[]) : [];
  } catch {
    return [];
  }
}

export function saveStoreLivesLocal(items: StoreLiveStream[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items.slice(0, 40)));
  } catch {
    // ignore storage errors
  }
}

export async function fetchStoreLives(): Promise<StoreLiveStream[]> {
  const local = loadStoreLivesLocal();
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'store_lives')
      .maybeSingle();
    if (!error && data?.setting_value && Array.isArray(data.setting_value)) {
      const mergedMap = new Map<string, StoreLiveStream>();
      for (const item of [...(data.setting_value as StoreLiveStream[]), ...local]) {
        if (item?.id) mergedMap.set(item.id, item);
      }
      const list = Array.from(mergedMap.values()).sort(
        (a, b) => new Date(b.startedAt).getTime() - new Date(a.startedAt).getTime()
      );
      saveStoreLivesLocal(list);
      return list;
    }
  } catch {
    // fallback to local
  }
  return local;
}

export async function persistStoreLives(items: StoreLiveStream[]): Promise<void> {
  saveStoreLivesLocal(items);
  try {
    await supabase.from('app_settings').upsert(
      {
        setting_key: 'store_lives',
        setting_value: items.slice(0, 40),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // broadcast + local storage still notify viewers in real time
  }
}

export function normalizeTikTokUrl(raw?: string): string | null {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  if (trimmed.startsWith('@')) {
    return `https://www.tiktok.com/${trimmed}/live`;
  }
  return `https://${trimmed}`;
}

export function extractTikTokHandle(url?: string): string | null {
  if (!url) return null;
  const match = url.match(/tiktok\.com\/(@[A-Za-z0-9._-]+)/i);
  return match ? match[1] : null;
}

export function extractYouTubeEmbedUrl(url?: string): string | null {
  if (!url) return null;
  const m = url.match(/(?:youtube\.com\/(?:watch\?v=|live\/|embed\/)|youtu\.be\/)([A-Za-z0-9_-]{6,})/i);
  return m ? `https://www.youtube.com/embed/${m[1]}?autoplay=1&rel=0` : null;
}
