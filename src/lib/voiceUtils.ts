// Voice accessibility helpers for Vértice Vivo (Colombian Spanish es-CO)

export type EditableElement = HTMLInputElement | HTMLTextAreaElement | HTMLElement;

let cachedVoice: SpeechSynthesisVoice | null = null;

export function pickSpanishVoice(): SpeechSynthesisVoice | null {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return cachedVoice;
  const preferred =
    voices.find((v) => v.lang.toLowerCase() === 'es-co') ||
    voices.find((v) => v.lang.toLowerCase().startsWith('es-co')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('es-mx')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('es-419')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('es-us')) ||
    voices.find((v) => v.lang.toLowerCase().startsWith('es'));
  cachedVoice = preferred || null;
  return cachedVoice;
}

export function speakText(text: string, interrupt = true): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  const clean = text.trim();
  if (!clean) return;
  try {
    if (interrupt) window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(clean);
    const voice = pickSpanishVoice();
    utter.lang = voice?.lang || 'es-CO';
    if (voice) utter.voice = voice;
    utter.rate = 1.03;
    utter.pitch = 1.0;
    utter.volume = 1.0;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

export function stopSpeaking(): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // ignore
  }
}

export function normalizeSpeech(raw: string): string {
  return raw
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¡!¿?.,;:()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const SPANISH_UNITS: Record<string, number> = {
  cero: 0,
  un: 1,
  uno: 1,
  una: 1,
  dos: 2,
  tres: 3,
  cuatro: 4,
  cinco: 5,
  seis: 6,
  siete: 7,
  ocho: 8,
  nueve: 9,
  diez: 10,
  once: 11,
  doce: 12,
  trece: 13,
  catorce: 14,
  quince: 15,
  dieciseis: 16,
  diecisiete: 17,
  dieciocho: 18,
  diecinueve: 19,
  veinte: 20,
  veintiun: 21,
  veintiuno: 21,
  veintidos: 22,
  veintitres: 23,
  veinticuatro: 24,
  veinticinco: 25,
  veintiseis: 26,
  veintisiete: 27,
  veintiocho: 28,
  veintinueve: 29,
  treinta: 30,
  cuarenta: 40,
  cincuenta: 50,
  sesenta: 60,
  setenta: 70,
  ochenta: 80,
  noventa: 90,
  cien: 100,
  ciento: 100,
  doscientos: 200,
  doscientas: 200,
  trescientos: 300,
  trescientas: 300,
  cuatrocientos: 400,
  cuatrocientas: 400,
  quinientos: 500,
  quinientas: 500,
  seiscientos: 600,
  seiscientas: 600,
  setecientos: 700,
  setecientas: 700,
  ochocientos: 800,
  ochocientas: 800,
  novecientos: 900,
  novecientas: 900,
};

/**
 * Converts Spanish spoken numbers like "cincuenta mil" or "dos millones quinientos mil"
 * into numeric strings when filling prices, quantities, phone numbers, or values.
 */
export function spanishWordsToNumber(raw: string): string | null {
  const norm = normalizeSpeech(raw).replace(/\bpesos\b|\bcop\b|\bdolares\b/g, '').trim();
  if (!norm) return null;

  // Already contains digits (possibly formatted like "50 000" or "50 mil")
  const digitMil = norm.match(/^(\d+(?:[.,]\d+)?)\s*(mil|millon|millones)?$/);
  if (digitMil) {
    const base = Number(digitMil[1].replace(',', '.'));
    if (!Number.isFinite(base)) return null;
    const mult = digitMil[2] === 'mil' ? 1000 : digitMil[2]?.startsWith('millon') ? 1_000_000 : 1;
    return String(Math.round(base * mult));
  }

  // Strip spaces between plain digits ("tres uno cero ...")
  const onlyDigits = raw.replace(/[\s.,-]/g, '');
  if (/^\d+$/.test(onlyDigits)) return onlyDigits;

  const tokens = norm.split(' ').filter((t) => t && t !== 'y' && t !== 'de');
  if (tokens.length === 0) return null;

  let total = 0;
  let current = 0;
  let matchedAny = false;

  for (const t of tokens) {
    if (/^\d+$/.test(t)) {
      current += Number(t);
      matchedAny = true;
    } else if (t in SPANISH_UNITS) {
      current += SPANISH_UNITS[t];
      matchedAny = true;
    } else if (t === 'mil') {
      total += (current === 0 ? 1 : current) * 1000;
      current = 0;
      matchedAny = true;
    } else if (t === 'millon' || t === 'millones') {
      total += (current === 0 ? 1 : current) * 1_000_000;
      current = 0;
      matchedAny = true;
    } else {
      return null;
    }
  }

  if (!matchedAny) return null;
  return String(total + current);
}

export function isEditableElement(el: Element | null): el is EditableElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el.tagName === 'TEXTAREA') return !((el as HTMLTextAreaElement).disabled || (el as HTMLTextAreaElement).readOnly);
  if (el.tagName === 'INPUT') {
    const input = el as HTMLInputElement;
    if (input.disabled || input.readOnly) return false;
    const t = (input.type || 'text').toLowerCase();
    return !['checkbox', 'radio', 'button', 'submit', 'reset', 'file', 'hidden', 'color'].includes(t);
  }
  if (el.isContentEditable) return true;
  return false;
}

function looksLikeNumericField(el: EditableElement): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  const type = (el.type || '').toLowerCase();
  if (type === 'number' || type === 'tel' || type === 'range') return true;
  const meta = normalizeSpeech(
    `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute('aria-label') || ''}`
  );
  return /\b(precio|valor|monto|costo|cantidad|cupo|edad|telefono|celular|whatsapp|numero|peso|kilometro|distancia|puntaje)\b/.test(
    meta
  );
}

function looksLikeEmailField(el: EditableElement): boolean {
  if (!(el instanceof HTMLInputElement)) return false;
  if ((el.type || '').toLowerCase() === 'email') return true;
  const meta = normalizeSpeech(
    `${el.name} ${el.id} ${el.placeholder} ${el.getAttribute('aria-label') || ''}`
  );
  return /\b(correo|email|e mail)\b/.test(meta);
}

export function parseSpokenInputValue(rawTranscript: string, el: EditableElement): string {
  const trimmed = rawTranscript.trim();
  if (!trimmed) return '';

  if (el instanceof HTMLInputElement && (el.type || '').toLowerCase() === 'range') {
    const numStr = spanishWordsToNumber(trimmed);
    if (numStr !== null) {
      const min = Number(el.min || 0);
      const max = Number(el.max || 100);
      return String(Math.max(min, Math.min(max, Number(numStr))));
    }
    return trimmed;
  }

  if (looksLikeEmailField(el)) {
    return trimmed
      .toLowerCase()
      .replace(/\s*arroba\s*/g, '@')
      .replace(/\s*punto\s*/g, '.')
      .replace(/\s*guion bajo\s*/g, '_')
      .replace(/\s*guión bajo\s*/g, '_')
      .replace(/\s*guion\s*/g, '-')
      .replace(/\s*guión\s*/g, '-')
      .replace(/\s+/g, '')
      .replace(/[.,;!?]+$/g, '');
  }

  if (looksLikeNumericField(el)) {
    const converted = spanishWordsToNumber(trimmed);
    if (converted !== null) return converted;
    const digits = trimmed.replace(/[^\d.,]/g, '');
    if (digits) return digits;
  }

  return trimmed
    .replace(/\s+punto\s+final$/i, '.')
    .replace(/\s+nueva linea$/i, '\n')
    .replace(/\s+nueva línea$/i, '\n');
}

/**
 * Sets value on controlled React <input>/<textarea> or contentEditable element
 * so React onChange/onInput state updates immediately.
 */
export function setNativeInputValue(
  el: EditableElement,
  value: string,
  append = false
): void {
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const isRangeOrNumber =
      el instanceof HTMLInputElement && (el.type === 'number' || el.type === 'range' || el.type === 'date' || el.type === 'time');
    const nextValue = append && !isRangeOrNumber && el.value ? `${el.value} ${value}` : value;
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor?.set) {
      descriptor.set.call(el, nextValue);
    } else {
      el.value = nextValue;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (el.isContentEditable) {
    el.textContent = append && el.textContent ? `${el.textContent} ${value}` : value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
  }
}

export function describeEditableElement(el: EditableElement): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  if (el.id) {
    const label = document.querySelector(`label[for="${CSS.escape(el.id)}"]`);
    if (label?.textContent?.trim()) return label.textContent.trim();
  }
  const parentLabel = el.closest('label');
  if (parentLabel?.textContent?.trim()) {
    return parentLabel.textContent.trim().slice(0, 48);
  }
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    if (el.placeholder) return el.placeholder.slice(0, 48);
    if (el.name) return el.name;
  }
  return 'campo de texto';
}

function getAllVisibleEditables(): EditableElement[] {
  const nodes = Array.from(
    document.querySelectorAll<HTMLElement>('input, textarea, [contenteditable="true"]')
  );
  return nodes.filter((el) => {
    if (!isEditableElement(el)) return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 8 || rect.height < 8) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });
}

export function focusAdjacentField(current: EditableElement | null, direction: 1 | -1): EditableElement | null {
  const list = getAllVisibleEditables();
  if (list.length === 0) return null;
  if (!current) {
    const target = list[0];
    target.focus();
    target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    return target;
  }
  const idx = list.indexOf(current);
  const nextIdx = idx === -1 ? 0 : (idx + direction + list.length) % list.length;
  const target = list[nextIdx];
  target.focus();
  target.scrollIntoView({ behavior: 'smooth', block: 'center' });
  return target;
}

export function fillFieldBySpokenLabel(labelHint: string, rawValue: string): EditableElement | null {
  const normHint = normalizeSpeech(labelHint);
  if (!normHint) return null;
  const list = getAllVisibleEditables();
  let best: { el: EditableElement; score: number } | null = null;
  for (const el of list) {
    const desc = normalizeSpeech(describeEditableElement(el));
    if (!desc) continue;
    let score = 0;
    if (desc === normHint) score = 100;
    else if (desc.includes(normHint)) score = 80;
    else if (normHint.includes(desc)) score = 60;
    else {
      const words = normHint.split(' ');
      const hits = words.filter((w) => w.length > 2 && desc.includes(w)).length;
      if (hits > 0) score = hits * 20;
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { el, score };
    }
  }
  if (!best) return null;
  best.el.focus();
  best.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const parsed = parseSpokenInputValue(rawValue, best.el);
  setNativeInputValue(best.el, parsed, false);
  return best.el;
}

/**
 * Clicks any visible enabled button, link, or tab matching the spoken label.
 */
export function clickElementByVoice(rawPhrase: string): string | null {
  const target = normalizeSpeech(rawPhrase);
  if (!target || target.length < 2) return null;
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(
      'button, a[href], [role="button"], [role="tab"], [role="menuitem"], summary'
    )
  ).filter((el) => {
    if (el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true') return false;
    if (el.dataset.voiceIgnore === 'true') return false;
    const rect = el.getBoundingClientRect();
    if (rect.width < 4 || rect.height < 4) return false;
    const style = window.getComputedStyle(el);
    return style.visibility !== 'hidden' && style.display !== 'none';
  });

  let best: { el: HTMLElement; label: string; score: number } | null = null;
  for (const el of candidates) {
    const labelRaw = (el.getAttribute('aria-label') || el.innerText || el.title || '').trim();
    const label = normalizeSpeech(labelRaw);
    if (!label) continue;
    let score = 0;
    if (label === target) score = 120;
    else if (label.startsWith(target)) score = 95;
    else if (label.includes(target)) score = 78;
    else if (target.length >= 4 && target.includes(label) && label.length >= 3) score = 60;
    else {
      const targetWords = target.split(' ').filter((w) => w.length >= 3);
      if (targetWords.length > 0 && targetWords.every((w) => label.includes(w))) {
        score = 72;
      }
    }
    if (score > 0 && (!best || score > best.score)) {
      best = { el, label: labelRaw.slice(0, 48), score };
    }
  }

  if (!best) return null;
  best.el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  best.el.focus();
  best.el.click();
  return best.label;
}

export function readCurrentScreenSummary(): string {
  const headings = Array.from(document.querySelectorAll<HTMLElement>('main h1, main h2, [role="dialog"] h2, [role="dialog"] h3'))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && el.innerText.trim().length > 0;
    })
    .slice(0, 5)
    .map((el) => el.innerText.trim());

  const buttons = Array.from(document.querySelectorAll<HTMLElement>('main button, [role="dialog"] button'))
    .filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && !el.hasAttribute('disabled');
    })
    .slice(0, 6)
    .map((el) => (el.getAttribute('aria-label') || el.innerText || '').trim())
    .filter(Boolean);

  const parts: string[] = [];
  if (headings.length) parts.push(`En pantalla: ${headings.join('. ')}.`);
  if (buttons.length) parts.push(`Opciones principales: ${buttons.join(', ')}.`);
  return parts.join(' ') || 'Estás en Vértice Vivo. Usa el comando de voz para navegar o dictar.';
}
