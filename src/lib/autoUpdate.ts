// Automatic production Service Worker update manager.
// Checks for newly deployed versions and refreshes installed PWAs cleanly
// so delivered apps automatically receive updates without reinstalling.

const RELOAD_GUARD_KEY = 'vv_sw_auto_reloaded_at';
const UPDATE_INTERVAL_MS = 2 * 60 * 1000;

export const APP_UPDATE_EVENT = 'vv:app-updated';

function canAutoReload(): boolean {
  try {
    const last = Number(sessionStorage.getItem(RELOAD_GUARD_KEY) || '0');
    // Prevent reload loops if a browser fires controllerchange repeatedly
    if (Date.now() - last < 30_000) return false;
    sessionStorage.setItem(RELOAD_GUARD_KEY, String(Date.now()));
    return true;
  } catch {
    return true;
  }
}

export function initAutoUpdate(): void {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  if (!import.meta.env.PROD) return;

  let refreshing = false;

  const checkForUpdates = (registration: ServiceWorkerRegistration) => {
    try {
      void registration.update();
    } catch {
      // ignore transient offline errors
    }
  };

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    if (!canAutoReload()) return;
    refreshing = true;
    try {
      window.dispatchEvent(new CustomEvent(APP_UPDATE_EVENT));
    } catch {
      // ignore
    }
    window.location.reload();
  });

  const registerServiceWorker = () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then((registration) => {
        // Check immediately on boot
        checkForUpdates(registration);

        // Activate waiting worker immediately if one is already staged
        if (registration.waiting) {
          registration.waiting.postMessage({ type: 'SKIP_WAITING' });
        }

        registration.addEventListener('updatefound', () => {
          const newWorker = registration.installing;
          if (!newWorker) return;
          newWorker.addEventListener('statechange', () => {
            if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
              newWorker.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });

        // Poll periodically while open
        window.setInterval(() => checkForUpdates(registration), UPDATE_INTERVAL_MS);

        // Check immediately whenever user switches back to the app or reconnects
        const onWake = () => {
          if (document.visibilityState === 'visible') {
            checkForUpdates(registration);
          }
        };
        document.addEventListener('visibilitychange', onWake);
        window.addEventListener('focus', () => checkForUpdates(registration));
        window.addEventListener('online', () => checkForUpdates(registration));
      })
      .catch(() => {
        // Ignore if SW registration is blocked by browser privacy settings
      });
  };

  if (document.readyState === 'complete') {
    registerServiceWorker();
  } else {
    window.addEventListener('load', registerServiceWorker, { once: true });
  }
}
