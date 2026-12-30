export const MAX_PROFILES_PER_DEVICE = Number.POSITIVE_INFINITY;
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

export function canCreateNewProfile(_email: string): {
  allowed: boolean;
  count: number;
  limit: number;
  message?: string;
} {
  const list = readCreatedAccountEmails();
  // Unlimited accounts and profiles allowed on any device
  return { allowed: true, count: list.length, limit: MAX_PROFILES_PER_DEVICE };
}
