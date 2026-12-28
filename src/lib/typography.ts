import { AppVisualSettings, FontFamilyKey, FontSizeKey, TypographyConfig } from '../types';

export interface FontOption {
  id: FontFamilyKey;
  label: string;
  cssFamily: string;
}

export interface FontSizeOption {
  id: FontSizeKey;
  label: string;
  scale: number;
  btnPx: string;
  headingScale: number;
  bodyPx: string;
  wordmarkScale: number;
  cardScale: number;
}

export const FONT_OPTIONS: FontOption[] = [
  { id: 'colonna', label: 'Colonna (Clásica)', cssFamily: "'Colonna MT', 'Colonna', 'Cinzel', Georgia, serif" },
  { id: 'dm_sans', label: 'DM Sans (Moderna)', cssFamily: "'DM Sans', system-ui, -apple-system, sans-serif" },
  { id: 'plus_jakarta', label: 'Plus Jakarta Sans', cssFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif" },
  { id: 'cinzel', label: 'Cinzel (Elegante)', cssFamily: "'Cinzel', Georgia, serif" },
  { id: 'playfair', label: 'Playfair Serif', cssFamily: "'Playfair Display', Georgia, serif" },
  { id: 'montserrat', label: 'Montserrat', cssFamily: "'Montserrat', system-ui, sans-serif" },
  { id: 'outfit', label: 'Outfit Bold', cssFamily: "'Outfit', system-ui, sans-serif" },
  { id: 'syne', label: 'Syne Display', cssFamily: "'Syne', system-ui, sans-serif" },
  { id: 'bebas', label: 'Bebas Neue (Alta)', cssFamily: "'Bebas Neue', 'Outfit', sans-serif" },
  { id: 'editorial', label: 'Georgia Editorial', cssFamily: "Georgia, 'Times New Roman', serif" },
  { id: 'mono', label: 'Space Mono', cssFamily: "'Space Mono', ui-monospace, monospace" },
  { id: 'system', label: 'Sistema / Celular', cssFamily: "system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif" },
];

export const FONT_SIZE_OPTIONS: FontSizeOption[] = [
  { id: 'xs', label: 'Muy pequeño', scale: 0.86, btnPx: '11px', headingScale: 0.88, bodyPx: '13px', wordmarkScale: 0.85, cardScale: 0.9 },
  { id: 'sm', label: 'Pequeño', scale: 0.93, btnPx: '12px', headingScale: 0.94, bodyPx: '14px', wordmarkScale: 0.93, cardScale: 0.95 },
  { id: 'md', label: 'Normal', scale: 1, btnPx: '13.5px', headingScale: 1, bodyPx: '15.5px', wordmarkScale: 1, cardScale: 1 },
  { id: 'lg', label: 'Grande', scale: 1.1, btnPx: '15px', headingScale: 1.12, bodyPx: '17px', wordmarkScale: 1.12, cardScale: 1.08 },
  { id: 'xl', label: 'Extra grande', scale: 1.22, btnPx: '16.5px', headingScale: 1.24, bodyPx: '18.5px', wordmarkScale: 1.24, cardScale: 1.15 },
];

export const DEFAULT_TYPOGRAPHY: Required<TypographyConfig> = {
  buttons: { font: 'colonna', size: 'md' },
  headings: { font: 'plus_jakarta', size: 'md' },
  body: { font: 'dm_sans', size: 'md' },
  wordmark: { font: 'cinzel', size: 'md' },
  cards: { font: 'dm_sans', size: 'md' },
};

export function getFontCss(fontId?: FontFamilyKey, fallback: FontFamilyKey = 'dm_sans'): string {
  const found = FONT_OPTIONS.find((f) => f.id === fontId) || FONT_OPTIONS.find((f) => f.id === fallback);
  return found ? found.cssFamily : FONT_OPTIONS[1].cssFamily;
}

export function getSizeOption(sizeId?: FontSizeKey): FontSizeOption {
  return FONT_SIZE_OPTIONS.find((s) => s.id === sizeId) || FONT_SIZE_OPTIONS[2];
}

export function resolveTypography(settings: AppVisualSettings): Required<TypographyConfig> {
  const legacyMap: Record<string, FontFamilyKey> = {
    modern: 'dm_sans',
    editorial: 'editorial',
    classic: 'system',
    mono: 'mono',
  };
  const legacyFont = settings.fontStyle ? legacyMap[settings.fontStyle] : undefined;
  const legacySize: FontSizeKey | undefined =
    settings.fontScale === 'small' ? 'sm' : settings.fontScale === 'large' ? 'lg' : undefined;

  const t = settings.typography || {};
  return {
    buttons: {
      font: t.buttons?.font || DEFAULT_TYPOGRAPHY.buttons.font,
      size: t.buttons?.size || legacySize || DEFAULT_TYPOGRAPHY.buttons.size,
    },
    headings: {
      font: t.headings?.font || legacyFont || DEFAULT_TYPOGRAPHY.headings.font,
      size: t.headings?.size || legacySize || DEFAULT_TYPOGRAPHY.headings.size,
    },
    body: {
      font: t.body?.font || legacyFont || DEFAULT_TYPOGRAPHY.body.font,
      size: t.body?.size || legacySize || DEFAULT_TYPOGRAPHY.body.size,
    },
    wordmark: {
      font: t.wordmark?.font || DEFAULT_TYPOGRAPHY.wordmark.font,
      size: t.wordmark?.size || DEFAULT_TYPOGRAPHY.wordmark.size,
    },
    cards: {
      font: t.cards?.font || legacyFont || DEFAULT_TYPOGRAPHY.cards.font,
      size: t.cards?.size || legacySize || DEFAULT_TYPOGRAPHY.cards.size,
    },
  };
}
