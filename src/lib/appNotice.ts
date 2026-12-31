export type AppNoticeTone = 'success' | 'info' | 'warning' | 'error' | 'victory' | 'defeat';

export interface AppToastPayload {
  id: string;
  tone: AppNoticeTone;
  title: string;
  body?: string;
  durationMs?: number;
}

export interface AppPopupPayload {
  id: string;
  tone: AppNoticeTone;
  badge?: string;
  title: string;
  body?: string;
  confirmLabel?: string;
}

type ToastListener = (item: AppToastPayload) => void;
type PopupListener = (item: AppPopupPayload) => void;

const toastListeners = new Set<ToastListener>();
const popupListeners = new Set<PopupListener>();

let counter = 0;
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}-${Date.now()}-${counter}`;
}

export function subscribeAppToasts(fn: ToastListener): () => void {
  toastListeners.add(fn);
  return () => toastListeners.delete(fn);
}

export function subscribeAppPopups(fn: PopupListener): () => void {
  popupListeners.add(fn);
  return () => popupListeners.delete(fn);
}

export function emitAppToast(
  tone: AppNoticeTone,
  title: string,
  body?: string,
  durationMs = 4200
) {
  const payload: AppToastPayload = { id: nextId('t'), tone, title, body, durationMs };
  toastListeners.forEach((fn) => fn(payload));
}

export function notifySuccess(title: string, body?: string) {
  emitAppToast('success', title, body);
}

export function notifyInfo(title: string, body?: string) {
  emitAppToast('info', title, body);
}

export function notifyWarning(title: string, body?: string) {
  emitAppToast('warning', title, body, 5200);
}

export function notifyError(title: string, body?: string) {
  emitAppToast('error', title, body, 5500);
}

export function showAppPopup(opts: Omit<AppPopupPayload, 'id'>) {
  const payload: AppPopupPayload = {
    id: nextId('p'),
    ...opts,
  };
  popupListeners.forEach((fn) => fn(payload));
}
