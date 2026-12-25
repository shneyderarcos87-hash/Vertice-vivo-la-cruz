import { isExclusiveGestorEmail } from './gestorSecurity';

export const MAX_PROFILES_PER_DEVICE = 2;
const CREATED_ACCOUNTS_KEY = 'vv_created_accounts_v1';

export function readCreatedAccountEmails(): string[] {
  try {
    const raw = localStorage.getItem(CREATED_ACCOUNTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item) => String(item || '').trim().toLowerCase())
      .filter(Boolean);
  } catch {
    return [];
  }
}

export function recordCreatedAccountEmail(email: string): string[] {
  const clean = email.trim().toLowerCase();
  if (!clean) return readCreatedAccountEmails();
  const current = readCreatedAccountEmails();
  if (current.includes(clean)) return current;
  const next = [...current, clean];
  try {
    localStorage.setItem(CREATED_ACCOUNTS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function getCreatedAccountCount(): number {
  return readCreatedAccountEmails().length;
}

export function canCreateNewProfile(email: string): {
  allowed: boolean;
  count: number;
  limit: number;
  message?: string;
} {
  const clean = email.trim().toLowerCase();
  const list = readCreatedAccountEmails();

  // Gestor Total owner account is always allowed
  if (isExclusiveGestorEmail(clean)) {
    return { allowed: true, count: list.length, limit: MAX_PROFILES_PER_DEVICE };
  }

  // Already counted on this device (re-trying existing email)
  if (clean && list.includes(clean)) {
    return { allowed: true, count: list.length, limit: MAX_PROFILES_PER_DEVICE };
  }

  if (list.length >= MAX_PROFILES_PER_DEVICE) {
    return {
      allowed: false,
      count: list.length,
      limit: MAX_PROFILES_PER_DEVICE,
      message: `Por seguridad comunitaria, ningún usuario puede crear más de ${MAX_PROFILES_PER_DEVICE} perfiles en este dispositivo.`,
    };
  }

  return { allowed: true, count: list.length, limit: MAX_PROFILES_PER_DEVICE };
}
