export function normalizeFacebookLiveUrl(rawUrl: string): string | null {
  const trimmed = (rawUrl || '').trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed.startsWith('http') ? trimmed : `https://${trimmed}`);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
    const host = u.hostname.toLowerCase();
    const isFb =
      host === 'facebook.com' ||
      host.endsWith('.facebook.com') ||
      host === 'fb.watch' ||
      host.endsWith('.fb.watch') ||
      host === 'fb.com' ||
      host.endsWith('.fb.com');
    if (!isFb) return null;
    return u.toString();
  } catch {
    return null;
  }
}

export function buildFacebookEmbedSrc(rawUrl: string): string | null {
  const clean = normalizeFacebookLiveUrl(rawUrl);
  if (!clean) return null;
  return `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(clean)}&show_text=false&width=560&t=0`;
}
