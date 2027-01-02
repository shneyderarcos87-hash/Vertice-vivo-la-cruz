import { emitGlobalDataSync } from './realtimeSync';
import { supabase } from './supabase';

export type CredentialRequestKind = 'password' | 'email' | 'both';
export type CredentialRequestStatus = 'pending' | 'approved' | 'rejected';

export interface CredentialChangeRequest {
  id: string;
  userId?: string | null;
  userName: string;
  currentEmail: string;
  requestedEmail?: string;
  kind: CredentialRequestKind;
  note?: string;
  status: CredentialRequestStatus;
  createdAt: string;
  resolvedAt?: string;
  resolvedBy?: string;
  resolutionNote?: string;
}

const SETTING_KEY = 'credential_change_requests_v1';
const LOCAL_KEY = 'vv_credential_change_requests_v1';
const EVENT_REQ = 'credential_change_request';
const EVENT_DECISION = 'credential_change_decision';

function readLocalRequests(): CredentialChangeRequest[] {
  try {
    const raw = localStorage.getItem(LOCAL_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CredentialChangeRequest[]) : [];
  } catch {
    return [];
  }
}

function writeLocalRequests(list: CredentialChangeRequest[]): void {
  try {
    localStorage.setItem(LOCAL_KEY, JSON.stringify(list.slice(0, 120)));
  } catch {
    // ignore storage errors
  }
}

function normalizeEmail(value?: string | null): string {
  return String(value || '').trim().toLowerCase();
}

export async function submitCredentialChangeRequest(input: {
  userId?: string | null;
  userName: string;
  currentEmail: string;
  requestedEmail?: string;
  kind: CredentialRequestKind;
  note?: string;
}): Promise<{ ok: boolean; request?: CredentialChangeRequest; error?: string }> {
  const cleanCurrent = normalizeEmail(input.currentEmail);
  const cleanRequested = normalizeEmail(input.requestedEmail);
  const cleanName = input.userName.trim() || cleanCurrent.split('@')[0] || 'Usuario';

  if (!cleanCurrent || !cleanCurrent.includes('@')) {
    return { ok: false, error: 'Escribe un correo electrónico actual válido.' };
  }
  if ((input.kind === 'email' || input.kind === 'both') && (!cleanRequested || !cleanRequested.includes('@'))) {
    return { ok: false, error: 'Escribe el nuevo correo electrónico válido que deseas usar.' };
  }

  const req: CredentialChangeRequest = {
    id: `cred_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    userId: input.userId || null,
    userName: cleanName,
    currentEmail: cleanCurrent,
    requestedEmail: cleanRequested || undefined,
    kind: input.kind,
    note: input.note?.trim() || undefined,
    status: 'pending',
    createdAt: new Date().toISOString(),
  };

  // Save locally immediately
  const localNext = [req, ...readLocalRequests().filter((r) => r.id !== req.id)];
  writeLocalRequests(localNext);

  // 1) Write to app_events (allowed even before login so locked-out users can reach Gestor Total)
  let savedToCloud = false;
  try {
    const { error } = await supabase.from('app_events').insert({
      actor_id: input.userId || null,
      event_type: EVENT_REQ,
      entity_type: 'credential_request',
      entity_id: req.id,
      metadata: req,
    });
    if (!error) savedToCloud = true;
  } catch {
    // ignore transient error
  }

  // 2) Mirror into app_settings when permitted (authenticated/admin)
  try {
    const { data: existingSetting } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', SETTING_KEY)
      .maybeSingle();
    const prevList = Array.isArray(existingSetting?.setting_value)
      ? (existingSetting.setting_value as CredentialChangeRequest[])
      : [];
    const merged = [req, ...prevList.filter((r) => r.id !== req.id)].slice(0, 120);
    const { error: setErr } = await supabase.from('app_settings').upsert(
      {
        setting_key: SETTING_KEY,
        setting_value: merged,
        updated_by: input.userId || null,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'setting_key' }
    );
    if (!setErr) savedToCloud = true;
  } catch {
    // app_events fallback already succeeded
  }

  emitGlobalDataSync('all', 'credential:request_submitted');

  return {
    ok: true,
    request: req,
    error: savedToCloud ? undefined : 'Guardado localmente. Verifica conexión para sincronizar con Gestor Total.',
  };
}

export async function loadCredentialChangeRequests(): Promise<CredentialChangeRequest[]> {
  const byId = new Map<string, CredentialChangeRequest>();
  const decisions = new Map<
    string,
    { status: CredentialRequestStatus; resolvedAt?: string; resolvedBy?: string; resolutionNote?: string }
  >();

  const upsertReq = (item: Partial<CredentialChangeRequest> | null | undefined) => {
    if (!item?.id || !item.currentEmail) return;
    const prev = byId.get(item.id);
    const merged: CredentialChangeRequest = {
      id: item.id,
      userId: item.userId ?? prev?.userId ?? null,
      userName: item.userName || prev?.userName || item.currentEmail.split('@')[0],
      currentEmail: normalizeEmail(item.currentEmail),
      requestedEmail: item.requestedEmail ? normalizeEmail(item.requestedEmail) : prev?.requestedEmail,
      kind: (item.kind as CredentialRequestKind) || prev?.kind || 'password',
      note: item.note ?? prev?.note,
      status: (item.status as CredentialRequestStatus) || prev?.status || 'pending',
      createdAt: item.createdAt || prev?.createdAt || new Date().toISOString(),
      resolvedAt: item.resolvedAt ?? prev?.resolvedAt,
      resolvedBy: item.resolvedBy ?? prev?.resolvedBy,
      resolutionNote: item.resolutionNote ?? prev?.resolutionNote,
    };
    if (prev?.resolvedAt && (!merged.resolvedAt || prev.resolvedAt > merged.resolvedAt)) {
      merged.status = prev.status;
      merged.resolvedAt = prev.resolvedAt;
      merged.resolvedBy = prev.resolvedBy;
      merged.resolutionNote = prev.resolutionNote;
    }
    byId.set(merged.id, merged);
  };

  // Seed with local cache
  readLocalRequests().forEach(upsertReq);

  // Pull from app_settings
  try {
    const { data } = await supabase
      .from('app_settings')
      .select('setting_value')
      .eq('setting_key', SETTING_KEY)
      .maybeSingle();
    if (Array.isArray(data?.setting_value)) {
      (data.setting_value as CredentialChangeRequest[]).forEach(upsertReq);
    }
  } catch {
    // ignore
  }

  // Pull from app_events (captures unauthenticated requests + admin decisions)
  try {
    const { data: evData } = await supabase
      .from('app_events')
      .select('event_type, entity_id, metadata, created_at')
      .in('event_type', [EVENT_REQ, EVENT_DECISION])
      .order('created_at', { ascending: false })
      .limit(200);

    if (Array.isArray(evData)) {
      evData.forEach((row) => {
        const meta = (row.metadata || {}) as Record<string, unknown>;
        if (row.event_type === EVENT_REQ) {
          upsertReq({
            ...(meta as unknown as CredentialChangeRequest),
            id: String(meta.id || row.entity_id || ''),
            createdAt: String(meta.createdAt || row.created_at || new Date().toISOString()),
          });
        } else if (row.event_type === EVENT_DECISION) {
          const reqId = String(meta.requestId || row.entity_id || '');
          const resolvedAt = String(meta.resolvedAt || row.created_at || '');
          if (!reqId) return;
          const cur = decisions.get(reqId);
          if (!cur || (resolvedAt && (!cur.resolvedAt || resolvedAt > cur.resolvedAt))) {
            decisions.set(reqId, {
              status: (meta.status as CredentialRequestStatus) || 'approved',
              resolvedAt,
              resolvedBy: meta.resolvedBy ? String(meta.resolvedBy) : undefined,
              resolutionNote: meta.resolutionNote ? String(meta.resolutionNote) : undefined,
            });
          }
        }
      });
    }
  } catch {
    // ignore
  }

  // Apply latest decisions
  decisions.forEach((dec, reqId) => {
    const existing = byId.get(reqId);
    if (!existing) return;
    if (!existing.resolvedAt || (dec.resolvedAt && dec.resolvedAt >= existing.resolvedAt)) {
      byId.set(reqId, {
        ...existing,
        status: dec.status,
        resolvedAt: dec.resolvedAt,
        resolvedBy: dec.resolvedBy,
        resolutionNote: dec.resolutionNote,
      });
    }
  });

  const sorted = Array.from(byId.values()).sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  writeLocalRequests(sorted);
  return sorted;
}

export async function decideCredentialChangeRequest(input: {
  requestId: string;
  status: 'approved' | 'rejected';
  resolvedBy: string;
  actorId?: string | null;
  resolutionNote?: string;
}): Promise<CredentialChangeRequest[]> {
  const nowIso = new Date().toISOString();
  const current = await loadCredentialChangeRequests();
  const next = current.map((item) =>
    item.id === input.requestId
      ? {
          ...item,
          status: input.status,
          resolvedAt: nowIso,
          resolvedBy: input.resolvedBy,
          resolutionNote: input.resolutionNote?.trim() || undefined,
        }
      : item
  );
  writeLocalRequests(next);

  try {
    await supabase.from('app_events').insert({
      actor_id: input.actorId || null,
      event_type: EVENT_DECISION,
      entity_type: 'credential_request',
      entity_id: input.requestId,
      metadata: {
        requestId: input.requestId,
        status: input.status,
        resolvedAt: nowIso,
        resolvedBy: input.resolvedBy,
        resolutionNote: input.resolutionNote?.trim() || '',
      },
    });
  } catch {
    // ignore
  }

  try {
    await supabase.from('app_settings').upsert(
      {
        setting_key: SETTING_KEY,
        setting_value: next.slice(0, 120),
        updated_by: input.actorId || null,
        updated_at: nowIso,
      },
      { onConflict: 'setting_key' }
    );
  } catch {
    // ignore
  }

  emitGlobalDataSync('all', 'credential:request_decided');
  return next;
}

function escapeSqlLiteral(val: string): string {
  return val.replace(/'/g, "''");
}

/**
 * Generates a safe SQL block for Gestor Total to run in Supabase SQL Editor
 * when directly changing a user's email or password in auth.users.
 * Never executes privileged writes from the browser anon client.
 */
export function buildSupabaseCredentialSql(opts: {
  currentEmail: string;
  newEmail?: string;
  newPassword?: string;
}): string {
  const targetEmail = escapeSqlLiteral(normalizeEmail(opts.currentEmail));
  const cleanNewEmail = opts.newEmail ? escapeSqlLiteral(normalizeEmail(opts.newEmail)) : '';
  const cleanNewPass = opts.newPassword ? escapeSqlLiteral(opts.newPassword) : '';

  const lines: string[] = [
    '-- Ejecutar en Supabase → SQL Editor (Gestor Total)',
    'CREATE EXTENSION IF NOT EXISTS pgcrypto;',
  ];

  const updates: string[] = [];
  if (cleanNewPass) {
    updates.push(`  encrypted_password = crypt('${cleanNewPass}', gen_salt('bf'))`);
  }
  if (cleanNewEmail) {
    updates.push(`  email = '${cleanNewEmail}'`);
    updates.push(`  email_change = ''`);
    updates.push(`  email_confirmed_at = COALESCE(email_confirmed_at, now())`);
  } else {
    updates.push(`  email_confirmed_at = COALESCE(email_confirmed_at, now())`);
  }
  updates.push(`  updated_at = now()`);

  lines.push('UPDATE auth.users');
  lines.push('SET');
  lines.push(updates.join(',\n'));
  lines.push(`WHERE lower(email) = '${targetEmail}';`);

  if (cleanNewEmail) {
    lines.push('');
    lines.push('-- Sincronizar identidad de correo');
    lines.push('UPDATE auth.identities');
    lines.push(`SET identity_data = jsonb_set(identity_data, '{email}', to_jsonb('${cleanNewEmail}'::text)),`);
    lines.push(`    updated_at = now()`);
    lines.push(`WHERE user_id = (SELECT id FROM auth.users WHERE lower(email) = '${cleanNewEmail}' LIMIT 1)`);
    lines.push(`  AND provider = 'email';`);
  }

  return lines.join('\n');
}
