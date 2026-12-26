const BASE_TITLE = 'Vértice Vivo — La Cruz, Nariño';
const DEFAULT_ICON_HREF = '/logo-preview.png';
const DEFAULT_SHORTCUT_ICON_HREF = '/favicon.ico';

let cachedLogoImg: HTMLImageElement | null = null;
let cachedLogoPromise: Promise<HTMLImageElement | null> | null = null;
let lastRenderedCount = -1;

type BadgingNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

function loadBaseLogo(): Promise<HTMLImageElement | null> {
  if (cachedLogoImg) return Promise.resolve(cachedLogoImg);
  if (cachedLogoPromise) return cachedLogoPromise;

  cachedLogoPromise = new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      cachedLogoImg = img;
      resolve(img);
    };
    img.onerror = () => {
      resolve(null);
    };
    img.src = DEFAULT_ICON_HREF;
  });

  return cachedLogoPromise;
}

function setFaviconLinks(iconHref: string, shortcutHref: string): void {
  if (typeof document === 'undefined') return;
  const iconEl = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (iconEl) {
    iconEl.href = iconHref;
    iconEl.type = iconHref.startsWith('data:') ? 'image/png' : 'image/png';
  }
  const shortcutEl = document.querySelector<HTMLLinkElement>('link[rel="shortcut icon"]');
  if (shortcutEl) {
    shortcutEl.href = shortcutHref;
  }
}

async function renderFaviconBadge(count: number): Promise<void> {
  if (typeof document === 'undefined') return;

  if (count <= 0) {
    setFaviconLinks(DEFAULT_ICON_HREF, DEFAULT_SHORTCUT_ICON_HREF);
    return;
  }

  const canvas = document.createElement('canvas');
  const size = 64;
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const img = await loadBaseLogo();
  // Ensure count hasn't changed while image was loading
  if (lastRenderedCount !== count) return;

  if (img) {
    ctx.drawImage(img, 0, 0, size, size);
  } else {
    ctx.fillStyle = '#16b84e';
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd62e';
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('V', size / 2, size / 2 + 2);
  }

  const label = count > 99 ? '99+' : String(count);
  const badgeRadius = label.length >= 3 ? 19 : label.length === 2 ? 17 : 15;
  const cx = size - badgeRadius - 1;
  const cy = badgeRadius + 1;

  // White ring behind red badge for contrast (WhatsApp style)
  ctx.beginPath();
  ctx.arc(cx, cy, badgeRadius + 2.5, 0, Math.PI * 2);
  ctx.fillStyle = '#ffffff';
  ctx.fill();

  // Solid red alert disc
  ctx.beginPath();
  ctx.arc(cx, cy, badgeRadius, 0, Math.PI * 2);
  ctx.fillStyle = '#dc2626';
  ctx.fill();

  // Crisp white count
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 ${label.length >= 3 ? 14 : label.length === 2 ? 17 : 20}px system-ui, -apple-system, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy + 1);

  try {
    const dataUrl = canvas.toDataURL('image/png');
    setFaviconLinks(dataUrl, dataUrl);
  } catch {
    // Ignore tainted canvas errors
  }
}

/**
 * Syncs WhatsApp-style unread count across:
 * 1. Browser tab title
 * 2. Installed PWA / Android / Desktop app icon (Badging API)
 * 3. Dynamic browser favicon with red circular alert badge
 */
export function syncAppUnreadBadge(rawCount: number): void {
  if (typeof document === 'undefined') return;
  const count = Math.max(0, Math.floor(Number(rawCount) || 0));

  document.title = count > 0 ? `(${count > 99 ? '99+' : count}) ${BASE_TITLE}` : BASE_TITLE;

  const nav = navigator as BadgingNavigator;
  try {
    if (count > 0 && typeof nav.setAppBadge === 'function') {
      nav.setAppBadge(count).catch(() => {});
    } else if (count === 0 && typeof nav.clearAppBadge === 'function') {
      nav.clearAppBadge().catch(() => {});
    }
  } catch {
    // Badging API not supported on this browser
  }

  if (lastRenderedCount !== count) {
    lastRenderedCount = count;
    void renderFaviconBadge(count);
  }
}
