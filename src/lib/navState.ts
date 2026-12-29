import { AppScreen } from '../types';
import type { VerticeBoxTab } from '../components/VerticeBoxView';

export interface NavEntry {
  screen: AppScreen;
  marketFilter: string;
  marketQuery: string;
  publishCategory: string;
  publishIntent: 'compra' | 'venta' | 'servicio';
  verticeBoxTab: VerticeBoxTab;
}

interface PersistedNavState {
  current: NavEntry;
  stack: NavEntry[];
}

export const NAV_STORAGE_KEY = 'vv_nav_state_v1';
const MAX_STACK = 30;

const VALID_SCREENS = new Set<AppScreen>([
  'splash',
  'auth',
  'home',
  'mototaxi',
  'domicilios',
  'subastas',
  'empenos',
  'directorio',
  'mall',
  'bolsa',
  'marketplace',
  'publish',
  'mensajes',
  'juegos',
  'foro',
  'empleo',
  'inmuebles',
  'vehiculos',
  'campo',
  'eventos',
  'calendario',
  'lugares',
  'mascotas',
  'perdidos',
  'gps',
  'farmacias_turno',
  'encuestas',
  'vertice_box',
  'emisoras',
  'favoritos',
  'info',
  'perfil',
  'admin',
]);

export const DEFAULT_NAV_ENTRY: NavEntry = {
  screen: 'splash',
  marketFilter: 'all',
  marketQuery: '',
  publishCategory: 'compra_venta',
  publishIntent: 'venta',
  verticeBoxTab: 'cinehoy',
};

export function isValidAppScreen(value: unknown): value is AppScreen {
  return typeof value === 'string' && VALID_SCREENS.has(value as AppScreen);
}

export function normalizeNavEntry(raw: Partial<NavEntry> | null | undefined): NavEntry {
  const screen = isValidAppScreen(raw?.screen) ? raw!.screen : 'splash';
  const publishIntent: NavEntry['publishIntent'] =
    raw?.publishIntent === 'compra' || raw?.publishIntent === 'servicio' ? raw.publishIntent : 'venta';
  const verticeBoxTab: VerticeBoxTab =
    raw?.verticeBoxTab === 'tocadisco' ? 'tocadisco' : 'cinehoy';
  return {
    screen,
    marketFilter: typeof raw?.marketFilter === 'string' && raw.marketFilter ? raw.marketFilter : 'all',
    marketQuery: typeof raw?.marketQuery === 'string' ? raw.marketQuery : '',
    publishCategory:
      typeof raw?.publishCategory === 'string' && raw.publishCategory
        ? raw.publishCategory
        : 'compra_venta',
    publishIntent,
    verticeBoxTab,
  };
}

export function isSameNavEntry(a: NavEntry, b: NavEntry): boolean {
  return (
    a.screen === b.screen &&
    a.marketFilter === b.marketFilter &&
    a.marketQuery === b.marketQuery &&
    a.publishCategory === b.publishCategory &&
    a.publishIntent === b.publishIntent &&
    a.verticeBoxTab === b.verticeBoxTab
  );
}

export function screenToHash(entry: NavEntry): string {
  if (entry.screen === 'splash') return '#/';
  return `#/${entry.screen}`;
}

function readScreenFromHash(): AppScreen | null {
  try {
    const rawHash = window.location.hash || '';
    if (!rawHash.startsWith('#/')) return null;
    const candidate = rawHash.slice(2).split('?')[0].split('/')[0].trim();
    if (!candidate) return null;
    return isValidAppScreen(candidate) ? candidate : null;
  } catch {
    return null;
  }
}

export function readInitialNavState(): PersistedNavState {
  try {
    const raw = sessionStorage.getItem(NAV_STORAGE_KEY);
    const hashScreen = readScreenFromHash();
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<PersistedNavState>;
      const current = normalizeNavEntry(parsed?.current);
      const stack = Array.isArray(parsed?.stack)
        ? parsed.stack.map((item) => normalizeNavEntry(item)).slice(-MAX_STACK)
        : [];
      // If user explicitly reloaded or navigated to a hash matching another valid screen, honor it
      if (hashScreen && hashScreen !== 'splash' && hashScreen !== current.screen) {
        return {
          current: { ...current, screen: hashScreen },
          stack: [...stack, current].slice(-MAX_STACK),
        };
      }
      return { current, stack };
    }
    if (hashScreen && hashScreen !== 'splash') {
      return {
        current: normalizeNavEntry({ screen: hashScreen }),
        stack: [],
      };
    }
  } catch {
    // ignore storage errors
  }
  return { current: DEFAULT_NAV_ENTRY, stack: [] };
}

export function saveNavState(current: NavEntry, stack: NavEntry[]): void {
  try {
    const payload: PersistedNavState = {
      current,
      stack: stack.slice(-MAX_STACK),
    };
    sessionStorage.setItem(NAV_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // ignore storage errors
  }
}

export function clearNavState(): void {
  try {
    sessionStorage.removeItem(NAV_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function pushStackEntry(stack: NavEntry[], entry: NavEntry): NavEntry[] {
  const last = stack[stack.length - 1];
  if (last && isSameNavEntry(last, entry)) return stack;
  return [...stack, entry].slice(-MAX_STACK);
}
