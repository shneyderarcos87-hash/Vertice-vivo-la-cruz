import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';

export const DATA_SYNC_CHANNEL = 'vv:data:sync';
export const DATA_SYNC_EVENT = 'vv:data-sync';

export type DataSyncScope = 'posts' | 'profiles' | 'settings' | 'all';

export interface DataSyncPayload {
  scope: DataSyncScope;
  source?: string;
  ts: number;
}

type SyncCallback = (scope: DataSyncScope) => void;

const broadcastListeners = new Set<SyncCallback>();
let sharedBroadcastChannel: RealtimeChannel | null = null;
let sharedBroadcastReady = false;
let localWindowBound = false;

function handleWindowSync(ev: Event) {
  const detail = (ev as CustomEvent<DataSyncPayload>).detail;
  const scope: DataSyncScope = detail?.scope || 'all';
  broadcastListeners.forEach((cb) => {
    try {
      cb(scope);
    } catch {
      // ignore individual listener errors
    }
  });
}

function ensureSharedBroadcast(): RealtimeChannel {
  if (!localWindowBound && typeof window !== 'undefined') {
    window.addEventListener(DATA_SYNC_EVENT, handleWindowSync);
    localWindowBound = true;
  }

  if (!sharedBroadcastChannel) {
    sharedBroadcastChannel = supabase.channel(DATA_SYNC_CHANNEL, {
      config: { broadcast: { self: false, ack: false } },
    });
    sharedBroadcastChannel
      .on('broadcast', { event: 'data-sync' }, ({ payload }) => {
        const typed = payload as Partial<DataSyncPayload> | undefined;
        const scope: DataSyncScope = typed?.scope || 'all';
        broadcastListeners.forEach((cb) => {
          try {
            cb(scope);
          } catch {
            // ignore listener error
          }
        });
      })
      .subscribe((status) => {
        sharedBroadcastReady = status === 'SUBSCRIBED';
      });
  }

  return sharedBroadcastChannel;
}

/**
 * Notifies all views in the current tab immediately via CustomEvent AND
 * broadcasts across every connected device/tab via Supabase Realtime Broadcast
 * so inserts, edits, and deletions appear instantaneously even before
 * postgres_changes publication is enabled in the Supabase dashboard.
 */
export function emitGlobalDataSync(scope: DataSyncScope = 'all', source?: string): void {
  const payload: DataSyncPayload = {
    scope,
    source,
    ts: Date.now(),
  };

  if (typeof window !== 'undefined') {
    try {
      window.dispatchEvent(new CustomEvent<DataSyncPayload>(DATA_SYNC_EVENT, { detail: payload }));
    } catch {
      // ignore CustomEvent errors
    }
  }

  try {
    const ch = ensureSharedBroadcast();
    if (sharedBroadcastReady) {
      ch.send({ type: 'broadcast', event: 'data-sync', payload }).catch(() => {});
    } else {
      window.setTimeout(() => {
        ch.send({ type: 'broadcast', event: 'data-sync', payload }).catch(() => {});
      }, 350);
    }
  } catch {
    // ignore realtime send failures when offline
  }
}

/**
 * Subscribes a handler to local CustomEvent, the shared singleton Supabase
 * Broadcast channel, and optionally Supabase postgres_changes for posts,
 * comments, profiles, and app_settings.
 */
export function subscribeGlobalDataSync(
  onSync: SyncCallback,
  options?: { listenPostgres?: boolean; channelSuffix?: string }
): () => void {
  let disposed = false;
  let debounceTimer: number | null = null;
  let pendingScope: DataSyncScope | null = null;

  const schedule: SyncCallback = (scope) => {
    if (disposed) return;
    pendingScope = pendingScope && pendingScope !== scope ? 'all' : scope;
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
    }
    debounceTimer = window.setTimeout(() => {
      const next = pendingScope || 'all';
      pendingScope = null;
      debounceTimer = null;
      if (!disposed) onSync(next);
    }, 180);
  };

  broadcastListeners.add(schedule);
  ensureSharedBroadcast();

  let pgChannel: RealtimeChannel | null = null;
  if (options?.listenPostgres) {
    const suffix = options.channelSuffix || Math.random().toString(36).slice(2, 8);
    pgChannel = supabase
      .channel(`${DATA_SYNC_CHANNEL}:pg:${suffix}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () =>
        schedule('posts')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'comments' }, () =>
        schedule('posts')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'profiles' }, () =>
        schedule('profiles')
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'app_settings' }, () =>
        schedule('settings')
      )
      .subscribe();
  }

  return () => {
    disposed = true;
    broadcastListeners.delete(schedule);
    if (debounceTimer !== null) {
      window.clearTimeout(debounceTimer);
      debounceTimer = null;
    }
    if (pgChannel) {
      supabase.removeChannel(pgChannel).catch(() => {});
      pgChannel = null;
    }
  };
}
