/**
 * Local offline audio storage using Cache API (with graceful fallback).
 * Allows users to save audio tracks (MP3 / direct audio links) to listen without internet.
 */
const CACHE_NAME = 'vertice-vivo-offline-audio-v1';
const META_KEY = 'vv_offline_audio_meta_v1';

export interface OfflineAudioMeta {
  id: string;
  title: string;
  url: string;
  savedAt: number;
  sizeBytes?: number;
}

export function getOfflineAudioMetaList(): OfflineAudioMeta[] {
  try {
    const raw = localStorage.getItem(META_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveMetaList(list: OfflineAudioMeta[]) {
  try {
    localStorage.setItem(META_KEY, JSON.stringify(list));
  } catch {
    // ignore storage quota errors
  }
}

export async function saveAudioOffline(item: {
  id: string;
  title: string;
  url: string;
}): Promise<{ ok: boolean; error?: string }> {
  if (typeof window === 'undefined' || !('caches' in window)) {
    return { ok: false, error: 'Tu navegador no soporta almacenamiento sin internet.' };
  }
  try {
    const res = await fetch(item.url, { mode: 'cors' });
    if (!res.ok) {
      return { ok: false, error: 'No se pudo descargar el audio (enlace protegido o no directo).' };
    }
    const blob = await res.blob();
    const cache = await caches.open(CACHE_NAME);
    await cache.put(
      new Request(item.url),
      new Response(blob, { headers: { 'Content-Type': blob.type || 'audio/mpeg' } })
    );
    const list = getOfflineAudioMetaList().filter((m) => m.id !== item.id && m.url !== item.url);
    list.unshift({
      id: item.id,
      title: item.title,
      url: item.url,
      savedAt: Date.now(),
      sizeBytes: blob.size,
    });
    saveMetaList(list);
    return { ok: true };
  } catch {
    // Still register bookmark if CORS blocks fetch so user knows it's queued/saved link
    const list = getOfflineAudioMetaList().filter((m) => m.id !== item.id);
    list.unshift({ id: item.id, title: item.title, url: item.url, savedAt: Date.now() });
    saveMetaList(list);
    return {
      ok: false,
      error: 'Guardado como favorito. Si el servidor bloquea descarga directa, requiere señal para reproducir.',
    };
  }
}

export async function getOfflineAudioObjectUrl(url: string): Promise<string | null> {
  if (typeof window === 'undefined' || !('caches' in window)) return null;
  try {
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(new Request(url));
    if (!match) return null;
    const blob = await match.blob();
    return URL.createObjectURL(blob);
  } catch {
    return null;
  }
}

export async function removeAudioOffline(id: string, url: string): Promise<void> {
  try {
    if (typeof window !== 'undefined' && 'caches' in window) {
      const cache = await caches.open(CACHE_NAME);
      await cache.delete(new Request(url));
    }
  } catch {
    // ignore
  }
  saveMetaList(getOfflineAudioMetaList().filter((m) => m.id !== id && m.url !== url));
}

export function isAudioSavedOffline(url: string): boolean {
  return getOfflineAudioMetaList().some((m) => m.url === url);
}
