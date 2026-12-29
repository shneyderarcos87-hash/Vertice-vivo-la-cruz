import { supabase } from './supabase';

export interface HumanAuditEntry {
  id: string;
  at: string; // ISO
  actor: string;
  category:
    | 'publicacion'
    | 'eliminacion'
    | 'musica'
    | 'subasta'
    | 'compra'
    | 'venta'
    | 'juego'
    | 'usuario'
    | 'configuracion'
    | 'modulo'
    | 'envivo';
  description: string; // Plain Spanish sentence — no codes!
  location?: string;
}

const LOCAL_AUDIT_KEY = 'vv_human_audit_log_v1';
const SETTING_KEY = 'human_audit_log_v1';
const MAX_LOCAL_ENTRIES = 180;

let syncTimer: number | null = null;

export function readAuditLog(): HumanAuditEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_AUDIT_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export async function syncAuditLogFromCloud(): Promise<HumanAuditEntry[]> {
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', SETTING_KEY)
      .maybeSingle();
    if (Array.isArray(data?.setting_value)) {
      const cloudEntries = data.setting_value as HumanAuditEntry[];
      const localEntries = readAuditLog();
      const map = new Map<string, HumanAuditEntry>();
      [...cloudEntries, ...localEntries].forEach((entry) => {
        if (entry && entry.id && entry.description) map.set(entry.id, entry);
      });
      const merged = Array.from(map.values())
        .sort((a, b) => (b.at || '').localeCompare(a.at || ''))
        .slice(0, MAX_LOCAL_ENTRIES);
      localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // fallback to local
  }
  return readAuditLog();
}

export function recordAuditEvent(
  description: string,
  category: HumanAuditEntry['category'],
  actor?: string,
  location?: string
): void {
  const entry: HumanAuditEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    at: new Date().toISOString(),
    actor: (actor || 'Usuario').trim(),
    category,
    description: description.trim(),
    location: location?.trim() || undefined,
  };
  const next = [entry, ...readAuditLog()].slice(0, MAX_LOCAL_ENTRIES);
  try {
    localStorage.setItem(LOCAL_AUDIT_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }

  // Debounced cloud sync so we don't spam Supabase during rapid actions
  if (syncTimer) window.clearTimeout(syncTimer);
  syncTimer = window.setTimeout(async () => {
    try {
      await supabase.from('app_settings').upsert(
        {
          setting_key: SETTING_KEY,
          setting_value: next.slice(0, 120),
          updated_at: new Date().toISOString(),
        },
        { onConflict: 'setting_key' }
      );
    } catch {
      // ignore RLS errors on anonymous sessions
    }
  }, 900);
}

export function formatAuditTimestamp(iso: string): string {
  try {
    return new Date(iso).toLocaleString('es-CO', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

export const AUDIT_CATEGORY_LABEL: Record<HumanAuditEntry['category'], string> = {
  publicacion: 'Publicación',
  eliminacion: 'Eliminación',
  musica: 'Música / Cine',
  subasta: 'Subasta',
  compra: 'Compra',
  venta: 'Venta',
  juego: 'Juego',
  usuario: 'Usuario',
  configuracion: 'Configuración',
  modulo: 'Navegación',
  envivo: 'En vivo',
};
