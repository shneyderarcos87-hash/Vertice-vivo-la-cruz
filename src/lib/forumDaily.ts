export const FORUM_CHAT_STORAGE_KEY = 'vv_latinchat_msgs_v1';
export const FORUM_COUNT_EVENT = 'vv-forum-count';

// Colombia (La Cruz, Nariño) is fixed UTC-5 with no DST.
const CO_OFFSET_MS = -5 * 60 * 60 * 1000;
const RESET_HOUR_CO = 4; // Reset daily right after "la madrugada" (4:00 a. m. Colombia time)

/**
 * Returns the UTC timestamp (ms) of the start of the current daily forum cycle
 * (most recent 4:00 a. m. in Colombia time, UTC-5).
 */
export function getForumCycleStartMs(now: number = Date.now()): number {
  const coNow = new Date(now + CO_OFFSET_MS);
  const year = coNow.getUTCFullYear();
  const month = coNow.getUTCMonth();
  const day = coNow.getUTCDate();
  const hour = coNow.getUTCHours();

  const cycleDay = hour < RESET_HOUR_CO ? day - 1 : day;
  // 04:00 AM Colombia (UTC-5) === 09:00 UTC
  return Date.UTC(year, month, cycleDay, RESET_HOUR_CO, 0, 0, 0) - CO_OFFSET_MS;
}

export function filterTodayForumMessages<T extends { createdAt: string }>(
  list: T[],
  now: number = Date.now()
): T[] {
  const cutoff = getForumCycleStartMs(now);
  return list.filter((m) => {
    const t = new Date(m.createdAt).getTime();
    return Number.isFinite(t) && t >= cutoff;
  });
}

export function loadTodayForumMessages<T extends { createdAt: string }>(
  maxKeep = 120
): T[] {
  try {
    const raw = localStorage.getItem(FORUM_CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const today = filterTodayForumMessages(parsed as T[]);
    if (today.length !== parsed.length) {
      if (today.length === 0) {
        localStorage.removeItem(FORUM_CHAT_STORAGE_KEY);
      } else {
        localStorage.setItem(FORUM_CHAT_STORAGE_KEY, JSON.stringify(today.slice(-maxKeep)));
      }
    }
    return today.slice(-maxKeep);
  } catch {
    return [];
  }
}

export function countTodayForumMessages(): number {
  return loadTodayForumMessages(200).length;
}

export function emitForumCountChanged(count: number): void {
  try {
    window.dispatchEvent(new CustomEvent<number>(FORUM_COUNT_EVENT, { detail: count }));
  } catch {
    // ignore in non-browser environments
  }
}
