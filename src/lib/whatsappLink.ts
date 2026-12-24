export function formatShortUserId(userId?: string | null): string {
  if (!userId) return 'VV-INVITADO';
  return `VV-${userId.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8).toUpperCase()}`;
}

export function normalizeColombianPhone(phone?: string | null): string {
  const digits = (phone || '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (digits.startsWith('57') && digits.length >= 12) return digits;
  return `57${digits}`;
}

export function buildUserWhatsAppLink(params: {
  phone?: string | null;
  name?: string | null;
  userId?: string | null;
  itemTitle?: string | null;
  customNote?: string | null;
}): {
  shortId: string;
  cleanDigits: string;
  url: string | null;
  shareText: string;
} {
  const shortId = formatShortUserId(params.userId);
  const cleanName = (params.name || 'Vecino de La Cruz').trim();
  const cleanDigits = normalizeColombianPhone(params.phone);

  const lines = [
    `Hola ${cleanName} (ID: ${shortId})`,
    params.itemTitle ? `Te escribo desde Vértice Vivo por: "${params.itemTitle}".` : 'Te contacto desde Vértice Vivo La Cruz.',
    params.customNote?.trim() ? `Detalle: ${params.customNote.trim()}` : '',
  ].filter(Boolean);

  const url = cleanDigits
    ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(lines.join(' · '))}`
    : null;

  const shareText = [
    `Nombre: ${cleanName}`,
    `ID: ${shortId}`,
    params.phone ? `WhatsApp: ${params.phone}` : '',
    url ? `Enlace directo: ${url}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  return {
    shortId,
    cleanDigits,
    url,
    shareText,
  };
}
