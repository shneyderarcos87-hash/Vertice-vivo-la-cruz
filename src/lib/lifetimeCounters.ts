import { supabase } from './supabase';

export interface LifetimeCounters {
  subastas: number;
  empenos: number;
  ventas: number;
}

const COUNTERS_KEY = 'vv_lifetime_counters_v1';
const POST_VIEWS_KEY = 'vv_post_views_v1';

export function readLifetimeCounters(): LifetimeCounters {
  try {
    const raw = localStorage.getItem(COUNTERS_KEY);
    if (!raw) return { subastas: 0, empenos: 0, ventas: 0 };
    const parsed = JSON.parse(raw) as Partial<LifetimeCounters>;
    return {
      subastas: Math.max(0, Number(parsed.subastas) || 0),
      empenos: Math.max(0, Number(parsed.empenos) || 0),
      ventas: Math.max(0, Number(parsed.ventas) || 0),
    };
  } catch {
    return { subastas: 0, empenos: 0, ventas: 0 };
  }
}

export function incrementLifetimeCounter(
  kind: keyof LifetimeCounters,
  actorId?: string | null,
  entityId?: string | null
): LifetimeCounters {
  const current = readLifetimeCounters();
  const next: LifetimeCounters = {
    ...current,
    [kind]: current[kind] + 1,
  };
  try {
    localStorage.setItem(COUNTERS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }

  const eventMap: Record<keyof LifetimeCounters, string> = {
    subastas: 'lifetime_auction',
    empenos: 'lifetime_pawn',
    ventas: 'lifetime_sale',
  };

  supabase
    .from('app_events')
    .insert({
      actor_id: actorId || null,
      event_type: eventMap[kind],
      entity_type: 'counter',
      entity_id: entityId || kind,
      metadata: { kind },
    })
    .then(() => {});

  return next;
}

export function readPostViewsCache(): Record<string, number> {
  try {
    const raw = localStorage.getItem(POST_VIEWS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, number>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function writePostViewsCache(map: Record<string, number>): void {
  try {
    localStorage.setItem(POST_VIEWS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}
