import { supabase } from './supabase';

export interface MunicipalThemeOverride {
  municipality: string;
  generalBgColor?: string;
  generalBgImageUrl?: string;
  bannerUrl?: string;
  subBannerUrl?: string;
  slogan?: string;
  bannerPhrase?: string;
  weatherLabel?: string;
  contactWhatsapp?: string;
  contactEmail?: string;
  updatedBy?: string;
  updatedAt?: string;
}

export type MunicipalOverridesMap = Record<string, MunicipalThemeOverride>;

const LOCAL_KEY = 'vv_municipal_overrides_v1';
const SETTING_KEY = 'municipal_overrides_v1';

export function normalizeMunicipalityKey(name?: string | null): string {
  return (name || 'La Cruz')
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

export function readMunicipalOverrides(): MunicipalOverridesMap {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as MunicipalOverridesMap) : {};
  } catch {
    return {};
  }
}

export async function loadMunicipalOverridesFromCloud(): Promise<MunicipalOverridesMap> {
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', SETTING_KEY)
      .maybeSingle();
    if (data?.setting_value && typeof data.setting_value === 'object') {
      const merged = {
        ...readMunicipalOverrides(),
        ...(data.setting_value as MunicipalOverridesMap),
      };
      localStorage.setItem(LOCAL_KEY, JSON.stringify(merged));
      return merged;
    }
  } catch {
    // ignore
  }
  return readMunicipalOverrides();
}

export async function saveMunicipalOverride(
  override: MunicipalThemeOverride,
  updatedByUserId?: string | null
): Promise<MunicipalOverridesMap> {
  const key = normalizeMunicipalityKey(override.municipality);
  const current = readMunicipalOverrides();
  const next: MunicipalOverridesMap = {
    ...current,
    [key]: {
      ...current[key],
      ...override,
      municipality: override.municipality.trim(),
      updatedAt: new Date().toISOString(),
    },
  };
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  try {
    await supabase.from('app_settings').upsert(
      {
        setting_key: SETTING_KEY,
        setting_value: next,
        updated_by: updatedByUserId || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // local cache already saved
  }
  return next;
}

export function getMunicipalOverride(
  map: MunicipalOverridesMap,
  municipality?: string | null
): MunicipalThemeOverride | null {
  if (!municipality) return null;
  const key = normalizeMunicipalityKey(municipality);
  return map[key] || null;
}

// Permanent deletion tombstones shared across app + devices via app_settings
const DEL_MSGS_LOCAL = 'vv_perm_deleted_msgs_v1';
const DEL_MSGS_KEY = 'perm_deleted_messages_v1';
const DEL_USERS_LOCAL = 'vv_perm_deleted_users_v1';
const DEL_USERS_KEY = 'perm_deleted_users_v1';

function readIdSetLocal(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return new Set();
    const arr = JSON.parse(raw);
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

function writeIdSetLocal(key: string, set: Set<string>): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(set).slice(-800)));
  } catch {
    // ignore
  }
}

export function getPermDeletedMessageIds(): Set<string> {
  return readIdSetLocal(DEL_MSGS_LOCAL);
}

export async function syncPermDeletedMessagesFromCloud(): Promise<Set<string>> {
  const local = readIdSetLocal(DEL_MSGS_LOCAL);
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', DEL_MSGS_KEY)
      .maybeSingle();
    if (Array.isArray(data?.setting_value)) {
      data.setting_value.forEach((id) => local.add(String(id)));
      writeIdSetLocal(DEL_MSGS_LOCAL, local);
    }
  } catch {
    // ignore
  }
  return local;
}

export async function addPermDeletedMessageIds(ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  const set = readIdSetLocal(DEL_MSGS_LOCAL);
  ids.forEach((id) => {
    if (id) set.add(String(id));
  });
  writeIdSetLocal(DEL_MSGS_LOCAL, set);
  try {
    await supabase.from('app_settings').upsert(
      {
        setting_key: DEL_MSGS_KEY,
        setting_value: Array.from(set).slice(-800),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // local tombstone already saved
  }
}

export function getPermDeletedUserIds(): Set<string> {
  return readIdSetLocal(DEL_USERS_LOCAL);
}

export async function syncPermDeletedUsersFromCloud(): Promise<Set<string>> {
  const local = readIdSetLocal(DEL_USERS_LOCAL);
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', DEL_USERS_KEY)
      .maybeSingle();
    if (Array.isArray(data?.setting_value)) {
      data.setting_value.forEach((id) => local.add(String(id)));
      writeIdSetLocal(DEL_USERS_LOCAL, local);
    }
  } catch {
    // ignore
  }
  return local;
}

export async function addPermDeletedUserId(userId: string): Promise<void> {
  if (!userId) return;
  const set = readIdSetLocal(DEL_USERS_LOCAL);
  set.add(String(userId));
  writeIdSetLocal(DEL_USERS_LOCAL, set);
  try {
    await supabase.from('app_settings').upsert(
      {
        setting_key: DEL_USERS_KEY,
        setting_value: Array.from(set).slice(-800),
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // local tombstone already saved
  }
}
