import { supabase } from './supabase';

export const GESTOR_TOTAL_EMAIL = 'shneyderarcos87@gmail.com';
export const GESTOR_TOTAL_ALLOWED_EMAILS = ['shneyderarcos87@gmail.com'];
export const GESTOR_FALLBACK_UID = '00000000-0000-4000-8000-000000000001';
const LOCAL_SECURITY_KEY = 'vv_gestor_security_cache_v2';
const GESTOR_SESSION_STORAGE = 'vv_gestor_session_active_v1';
const GESTOR_ELIGIBLE_STORAGE = 'vv_gestor_eligible_v1';

// Salted SHA-256 & deterministic digests (no plaintext secrets stored)
const GESTOR_PASS_SHA = 'cf73bf8b1484d04e6613666509899dd7bf5b692e91d08582fc8341922b520b55';
const GESTOR_PASS_FB = 'c4f4bf4ae0125b59';
const GESTOR_DEFAULT_KEY_SHA = '0fd46bf9ae7e20d215d0d05b1fc22e5d1649845a15e6fe306ed8e4c94deb91aa';
const GESTOR_DEFAULT_KEY_FB = 'a3ce40afc5d442d1';

export interface StoredGestorAccessKey {
  salt: string;
  hash: string;
  rotated?: boolean;
  updatedAt: string;
}

export function isExclusiveGestorEmail(email?: string | null): boolean {
  if (!email) return false;
  return GESTOR_TOTAL_ALLOWED_EMAILS.includes(email.trim().toLowerCase());
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function fallbackDigest(str: string): string {
  const payload = new TextEncoder().encode(str);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < payload.length; i += 1) {
    h1 ^= payload[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= payload[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`;
}

async function sha256OrFallback(str: string): Promise<{ sha: string | null; fb: string }> {
  const fb = fallbackDigest(str);
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
      return { sha: bytesToHex(new Uint8Array(digest)), fb };
    } catch {
      return { sha: null, fb };
    }
  }
  return { sha: null, fb };
}

async function deriveKeyDigest(normalizedKey: string, saltHex: string): Promise<string> {
  const payloadStr = `${saltHex}:${normalizedKey}:vv-gestor-total`;
  const payload = new TextEncoder().encode(payloadStr);

  if (typeof crypto !== 'undefined' && crypto.subtle) {
    try {
      const digest = await crypto.subtle.digest('SHA-256', payload);
      return bytesToHex(new Uint8Array(digest));
    } catch {
      // fall through
    }
  }
  return fallbackDigest(payloadStr);
}

function constantTimeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export async function verifyGestorPassword(rawPassword: string): Promise<boolean> {
  const trimmed = rawPassword.trim();
  if (!trimmed) return false;
  const { sha, fb } = await sha256OrFallback(`vv-gt-pass-v1:${trimmed}`);
  if (sha && constantTimeEqual(sha, GESTOR_PASS_SHA)) return true;
  return constantTimeEqual(fb, GESTOR_PASS_FB);
}

export async function verifyDefaultGestorKey(rawKey: string): Promise<boolean> {
  // Lowercase exact match required for the configured access key
  const trimmed = rawKey.trim();
  if (!trimmed || trimmed !== trimmed.toLowerCase()) return false;
  const { sha, fb } = await sha256OrFallback(`vv-gt-key-v1:${trimmed}`);
  if (sha && constantTimeEqual(sha, GESTOR_DEFAULT_KEY_SHA)) return true;
  return constantTimeEqual(fb, GESTOR_DEFAULT_KEY_FB);
}

export async function createStoredAccessKey(
  rawKey: string,
  rotated = false
): Promise<StoredGestorAccessKey> {
  const saltBytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
    crypto.getRandomValues(saltBytes);
  } else {
    for (let i = 0; i < saltBytes.length; i += 1) {
      saltBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const salt = bytesToHex(saltBytes);
  const hash = await deriveKeyDigest(rawKey.trim(), salt);
  return {
    salt,
    hash,
    rotated,
    updatedAt: new Date().toISOString(),
  };
}

export async function verifyStoredAccessKey(
  rawKey: string,
  stored: StoredGestorAccessKey | null
): Promise<boolean> {
  const trimmed = rawKey.trim();
  if (!trimmed) return false;

  if (!stored || !stored.rotated) {
    const defaultValid = await verifyDefaultGestorKey(trimmed);
    if (defaultValid) return true;
  }

  if (stored?.salt && stored?.hash) {
    const exactCandidate = await deriveKeyDigest(trimmed, stored.salt);
    if (constantTimeEqual(exactCandidate, stored.hash)) return true;
  }

  return false;
}

export async function loadStoredGestorAccessKey(): Promise<StoredGestorAccessKey | null> {
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', 'gestor_security')
      .maybeSingle();

    if (data?.setting_value && typeof data.setting_value === 'object') {
      const val = data.setting_value as Partial<StoredGestorAccessKey>;
      if (val.salt && val.hash && val.rotated) {
        return {
          salt: val.salt,
          hash: val.hash,
          rotated: Boolean(val.rotated),
          updatedAt: val.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // Fallback to local cache if query fails
  }

  try {
    const cached = localStorage.getItem(LOCAL_SECURITY_KEY);
    if (cached) {
      const parsed = JSON.parse(cached) as Partial<StoredGestorAccessKey>;
      if (parsed.salt && parsed.hash && parsed.rotated) {
        return {
          salt: parsed.salt,
          hash: parsed.hash,
          rotated: Boolean(parsed.rotated),
          updatedAt: parsed.updatedAt || new Date().toISOString(),
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  return null;
}

export async function saveStoredGestorAccessKey(
  rawKey: string,
  userId: string,
  rotated = true
): Promise<StoredGestorAccessKey> {
  const digest = await createStoredAccessKey(rawKey, rotated);
  try {
    localStorage.setItem(LOCAL_SECURITY_KEY, JSON.stringify(digest));
  } catch {
    // ignore storage errors
  }
  try {
    await supabase.from('app_settings').upsert({
      setting_key: 'gestor_security',
      setting_value: digest,
      updated_by: userId === GESTOR_FALLBACK_UID ? null : userId,
      updated_at: new Date().toISOString(),
    });
  } catch {
    // Cache fallback already persisted if admin_users RLS is pending
  }
  return digest;
}

export async function tryAutoRegisterAdminRole(userId: string): Promise<boolean> {
  if (!userId || userId === GESTOR_FALLBACK_UID) return false;
  try {
    const existing = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    if (existing.data?.user_id) return true;

    await supabase.from('admin_users').upsert({ user_id: userId });

    const recheck = await supabase
      .from('admin_users')
      .select('user_id')
      .eq('user_id', userId)
      .maybeSingle();
    return Boolean(recheck.data?.user_id);
  } catch {
    return false;
  }
}

export function saveGestorEligibleFlag(email: string, userId: string): void {
  try {
    sessionStorage.setItem(
      GESTOR_ELIGIBLE_STORAGE,
      JSON.stringify({ email: email.toLowerCase(), userId, verifiedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function readGestorEligibleFlag(): { email: string; userId: string } | null {
  try {
    const raw = sessionStorage.getItem(GESTOR_ELIGIBLE_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; userId?: string };
    if (parsed.email && parsed.userId && isExclusiveGestorEmail(parsed.email)) {
      return { email: parsed.email, userId: parsed.userId };
    }
  } catch {
    // ignore
  }
  return null;
}

export function saveGestorSessionFlag(email: string, userId: string): void {
  try {
    sessionStorage.setItem(
      GESTOR_SESSION_STORAGE,
      JSON.stringify({ email: email.toLowerCase(), userId, unlockedAt: Date.now() })
    );
  } catch {
    // ignore
  }
}

export function readGestorSessionFlag(): { email: string; userId: string } | null {
  try {
    const raw = sessionStorage.getItem(GESTOR_SESSION_STORAGE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { email?: string; userId?: string };
    if (parsed.email && parsed.userId && isExclusiveGestorEmail(parsed.email)) {
      return { email: parsed.email, userId: parsed.userId };
    }
  } catch {
    // ignore
  }
  return null;
}

export function clearGestorSessionFlag(): void {
  try {
    sessionStorage.removeItem(GESTOR_SESSION_STORAGE);
    sessionStorage.removeItem(GESTOR_ELIGIBLE_STORAGE);
  } catch {
    // ignore
  }
}
