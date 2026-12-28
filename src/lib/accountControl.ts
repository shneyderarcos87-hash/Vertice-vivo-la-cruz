import { emitGlobalDataSync } from './realtimeSync';
import { supabase } from './supabase';

export type AccountLifecycleState = 'active' | 'paused' | 'closed';

export interface PinActivationRequest {
  userId: string;
  displayName: string;
  email: string;
  pin: string;
  requestedAt: string;
}

const PIN_SETTING_KEY = 'pin_activation_requests';
const LOCAL_PIN_KEY = 'vv_pin_activation_requests_v1';
const LOCAL_STATUS_PREFIX = 'vv_account_state_';

function readLocalPinRequests(): PinActivationRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_PIN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as PinActivationRequest[]) : [];
  } catch {
    return [];
  }
}

function writeLocalPinRequests(list: PinActivationRequest[]) {
  try {
    localStorage.setItem(LOCAL_PIN_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

function readLocalAccountState(userId: string): AccountLifecycleState | null {
  try {
    const raw = localStorage.getItem(`${LOCAL_STATUS_PREFIX}${userId}`);
    if (raw === 'active' || raw === 'paused' || raw === 'closed') return raw;
    return null;
  } catch {
    return null;
  }
}

function writeLocalAccountState(userId: string, state: AccountLifecycleState) {
  try {
    localStorage.setItem(`${LOCAL_STATUS_PREFIX}${userId}`, state);
  } catch {
    // ignore storage errors
  }
}

export async function loadAccountStatus(userId: string): Promise<{
  state: AccountLifecycleState;
  reason?: string;
}> {
  try {
    const { data, error } = await supabase
      .from('user_suspensions')
      .select('suspended, reason')
      .eq('user_id', userId)
      .maybeSingle();

    if (!error && data) {
      if (!data.suspended) {
        writeLocalAccountState(userId, 'active');
        return { state: 'active' };
      }
      const r = String(data.reason || '');
      if (r.startsWith('[CERRADA]')) {
        writeLocalAccountState(userId, 'closed');
        return { state: 'closed', reason: r };
      }
      if (r.startsWith('[PAUSADA]')) {
        writeLocalAccountState(userId, 'paused');
        return { state: 'paused', reason: r };
      }
      return { state: 'paused', reason: r };
    }
  } catch {
    // fallback to local cache below
  }

  return { state: readLocalAccountState(userId) || 'active' };
}

export async function pauseUserAccount(userId: string): Promise<{ ok: boolean; warning?: string }> {
  writeLocalAccountState(userId, 'paused');
  const { error } = await supabase.from('user_suspensions').upsert({
    user_id: userId,
    suspended: true,
    reason: '[PAUSADA] Cuenta pausada por el propio usuario',
    suspended_by: userId,
    suspended_at: new Date().toISOString(),
    expires_at: null,
  });
  emitGlobalDataSync('profiles', 'account:paused');
  if (error) {
    return {
      ok: true,
      warning: `Pausada localmente (Supabase reportó: ${error.message}).`,
    };
  }
  return { ok: true };
}

export async function closeUserAccount(userId: string): Promise<{ ok: boolean; warning?: string }> {
  writeLocalAccountState(userId, 'closed');
  const { error } = await supabase.from('user_suspensions').upsert({
    user_id: userId,
    suspended: true,
    reason: '[CERRADA] Cuenta cerrada por el propio usuario',
    suspended_by: userId,
    suspended_at: new Date().toISOString(),
    expires_at: null,
  });
  emitGlobalDataSync('profiles', 'account:closed');
  if (error) {
    return {
      ok: true,
      warning: `Cerrada localmente (Supabase reportó: ${error.message}).`,
    };
  }
  return { ok: true };
}

export async function reactivateUserAccount(
  userId: string,
  actorId?: string | null
): Promise<{ ok: boolean; error?: string }> {
  writeLocalAccountState(userId, 'active');
  const { error } = await supabase.from('user_suspensions').upsert({
    user_id: userId,
    suspended: false,
    reason: 'Cuenta reactivada',
    suspended_by: actorId ?? userId,
    suspended_at: new Date().toISOString(),
    expires_at: null,
  });
  emitGlobalDataSync('profiles', 'account:reactivated');
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true };
}

export async function loadPinActivationRequests(): Promise<PinActivationRequest[]> {
  try {
    const { data, error } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', PIN_SETTING_KEY)
      .maybeSingle();

    if (!error && data && Array.isArray(data.setting_value)) {
      const remote = data.setting_value as PinActivationRequest[];
      writeLocalPinRequests(remote);
      return remote;
    }
  } catch {
    // fallback below
  }
  return readLocalPinRequests();
}

async function persistPinActivationRequests(
  nextList: PinActivationRequest[],
  updatedBy: string | null
): Promise<{ ok: boolean; warning?: string }> {
  writeLocalPinRequests(nextList);
  const { error } = await supabase.from('app_settings').upsert(
    {
      setting_key: PIN_SETTING_KEY,
      setting_value: nextList,
      updated_by: updatedBy,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'setting_key' }
  );
  emitGlobalDataSync('profiles', 'account:pin_requests_updated');
  if (error) {
    return { ok: true, warning: error.message };
  }
  return { ok: true };
}

export async function requestActivationPin(
  userId: string,
  displayName: string,
  email: string
): Promise<{ ok: boolean; warning?: string }> {
  const existing = await loadPinActivationRequests();
  const pin = String(Math.floor(100000 + Math.random() * 900000));
  const entry: PinActivationRequest = {
    userId,
    displayName: displayName || 'Vecino de Vértice Vivo',
    email: email || '',
    pin,
    requestedAt: new Date().toISOString(),
  };
  const nextList = [entry, ...existing.filter((r) => r.userId !== userId)];
  return persistPinActivationRequests(nextList, userId);
}

export async function verifyAndConsumeActivationPin(
  userId: string,
  enteredPin: string
): Promise<{ ok: boolean; message: string }> {
  const trimmed = enteredPin.trim();
  if (trimmed.length !== 6) {
    return { ok: false, message: 'Ingresa el PIN de 6 dígitos que te envió el Gestor Total.' };
  }
  const list = await loadPinActivationRequests();
  const match = list.find((r) => r.userId === userId);
  if (!match) {
    return { ok: false, message: 'No hay una solicitud de PIN activa. Pulsa primero "Solicitar PIN".' };
  }
  if (match.pin !== trimmed) {
    return { ok: false, message: 'El PIN no coincide. Verifica con el Gestor Total e intenta de nuevo.' };
  }
  await reactivateUserAccount(userId, userId);
  const remaining = list.filter((r) => r.userId !== userId);
  await persistPinActivationRequests(remaining, userId);
  return { ok: true, message: '¡Tu cuenta fue activada nuevamente con éxito!' };
}

export async function approvePinRequestByAdmin(
  targetUserId: string,
  adminUserId: string | null
): Promise<{ ok: boolean; error?: string }> {
  const reactRes = await reactivateUserAccount(targetUserId, adminUserId);
  const list = await loadPinActivationRequests();
  const remaining = list.filter((r) => r.userId !== targetUserId);
  await persistPinActivationRequests(remaining, adminUserId);
  if (!reactRes.ok) {
    return { ok: false, error: reactRes.error };
  }
  return { ok: true };
}
