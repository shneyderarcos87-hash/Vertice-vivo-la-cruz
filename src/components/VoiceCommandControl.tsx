import React, { useCallback, useEffect, useRef, useState } from 'react';
import { HelpCircle, Mic, MicOff, Volume2, VolumeX, X } from 'lucide-react';
import type { AppScreen } from '../types';
import { useBackInterceptor } from '../lib/backInterceptor';
import {
  clickElementByVoice,
  describeEditableElement,
  EditableElement,
  fillFieldBySpokenLabel,
  focusAdjacentField,
  isEditableElement,
  normalizeSpeech,
  parseSpokenInputValue,
  readCurrentScreenSummary,
  setNativeInputValue,
  speakText,
  stopSpeaking,
} from '../lib/voiceUtils';

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  0: { transcript: string };
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  abort: () => void;
  onstart: (() => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error?: string }) => void) | null;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

interface VoiceCommandControlProps {
  currentScreen: AppScreen;
  onNavigate: (screen: AppScreen, filterCategory?: string) => void;
  onGoBack: () => void;
  onToggleDark?: () => void;
  hasBottomMiniBar?: boolean;
}

const SCREEN_VOICE_MAP: Array<{ phrases: string[]; screen: AppScreen; label: string; filter?: string }> = [
  { phrases: ['inicio', 'casa', 'menu principal', 'pantalla principal', 'home'], screen: 'home', label: 'Inicio' },
  { phrases: ['anuncio', 'anuncios', 'mercado', 'tienda', 'comprar', 'ventas', 'compra venta', 'clasificados'], screen: 'marketplace', label: 'Anuncios y Mercado' },
  { phrases: ['publicar', 'vender', 'nueva publicacion', 'crear anuncio', 'subir anuncio'], screen: 'publish', label: 'Publicar' },
  { phrases: ['movilidad', 'mototaxi', 'moto taxi', 'moto', 'transporte', 'carrera'], screen: 'mototaxi', label: 'Movilidad y Mototaxi' },
  { phrases: ['domicilio', 'domicilios', 'mandado', 'comida', 'envio'], screen: 'domicilios', label: 'Domicilios' },
  { phrases: ['subasta', 'subastas', 'remate'], screen: 'subastas', label: 'Subastas' },
  { phrases: ['empeno', 'empenos', 'casa de empeno'], screen: 'empenos', label: 'Empeños' },
  { phrases: ['directorio', 'negocios', 'locales', 'comercio'], screen: 'directorio', label: 'Directorio' },
  { phrases: ['centro comercial', 'mall'], screen: 'mall', label: 'Mall' },
  { phrases: ['bolsa', 'bolsa de valores', 'billetera', 'wallet', 'inversion'], screen: 'bolsa', label: 'Bolsa' },
  { phrases: ['mensaje', 'mensajes', 'chat', 'bandeja', 'conversaciones'], screen: 'mensajes', label: 'Mensajes' },
  { phrases: ['foro', 'muro', 'comunidad'], screen: 'foro', label: 'Foro' },
  { phrases: ['juego', 'juegos', 'arcade', 'jugar'], screen: 'juegos', label: 'Juegos' },
  { phrases: ['empleo', 'trabajo', 'vacantes', 'ofertas de trabajo'], screen: 'empleo', label: 'Empleo' },
  { phrases: ['inmueble', 'inmuebles', 'casa en arriendo', 'arriendo', 'arriendos', 'propiedades'], screen: 'inmuebles', label: 'Inmuebles' },
  { phrases: ['vehiculo', 'vehiculos', 'carros', 'motos'], screen: 'vehiculos', label: 'Vehículos' },
  { phrases: ['campo', 'agro', 'productos del campo', 'cosecha'], screen: 'campo', label: 'Campo' },
  { phrases: ['evento', 'eventos', 'fiestas'], screen: 'eventos', label: 'Eventos' },
  { phrases: ['calendario', 'agenda'], screen: 'calendario', label: 'Calendario' },
  { phrases: ['lugar', 'lugares', 'turismo', 'fotos'], screen: 'lugares', label: 'Lugares' },
  { phrases: ['mascota', 'mascotas', 'adopcion', 'perros', 'gatos'], screen: 'mascotas', label: 'Mascotas' },
  { phrases: ['perdido', 'perdidos', 'objetos perdidos'], screen: 'perdidos', label: 'Objetos perdidos' },
  { phrases: ['gps', 'mapa', 'ubicacion'], screen: 'gps', label: 'GPS y Mapa' },
  { phrases: ['farmacia', 'farmacias', 'drogueria', 'droguerias'], screen: 'farmacias_turno', label: 'Farmacias de turno' },
  { phrases: ['encuesta', 'encuestas', 'votacion', 'votaciones', 'sondeo'], screen: 'encuestas', label: 'Encuestas' },
  { phrases: ['cine', 'peliculas', 'vertice box', 'video'], screen: 'vertice_box', label: 'Vértice Box' },
  { phrases: ['musica', 'tocadisco', 'canciones'], screen: 'vertice_box', label: 'Tocadisco', filter: 'tocadisco' },
  { phrases: ['emisora', 'emisoras', 'radio'], screen: 'emisoras', label: 'Emisoras' },
  { phrases: ['favorito', 'favoritos', 'guardados'], screen: 'favoritos', label: 'Favoritos' },
  { phrases: ['perfil', 'mi cuenta', 'cuenta', 'mi perfil'], screen: 'perfil', label: 'Perfil' },
  { phrases: ['informacion', 'info', 'emergencias', 'telefonos'], screen: 'info', label: 'Información' },
  { phrases: ['gestor', 'administrador', 'panel gestor'], screen: 'admin', label: 'Gestor' },
];

const QUICK_ACCESS_PHRASES = [
  'Hola, me interesa',
  '¿Cuál es el precio?',
  '¿Está disponible?',
  'Necesito ayuda',
  'Ya voy en camino',
  'Gracias',
];

const GAME_NAMES: Array<{ phrases: string[]; matchLabel: string }> = [
  { phrases: ['billar', 'pool', '8 bolas', 'ocho bolas', 'tres bandas', '3 bandas'], matchLabel: 'Billar' },
  { phrases: ['bingo'], matchLabel: 'Bingo' },
  { phrases: ['world war worms', 'worms', 'gusanos'], matchLabel: 'World War Worms' },
  { phrases: ['ajedrez', 'chess'], matchLabel: 'Ajedrez' },
  { phrases: ['tragamonedas', 'slots', 'maquinita'], matchLabel: 'Tragamonedas' },
  { phrases: ['arena mortal', 'mortal', 'pelea', 'lucha'], matchLabel: 'Arena mortal' },
  { phrases: ['velocidad al vertice', 'carreras', 'carros'], matchLabel: 'Velocidad al vértice' },
  { phrases: ['poker', 'poquer'], matchLabel: 'Poker' },
  { phrases: ['blackjack', 'veintiuno', '21'], matchLabel: 'Blackjack' },
  { phrases: ['triqui', 'tres en raya'], matchLabel: 'Triqui' },
  { phrases: ['pong'], matchLabel: 'Pong' },
];

const FIELD_PREFIXES: Array<{ prefix: RegExp; hint: string }> = [
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:el\s+)?(?:nombre|usuario)\s+(.+)$/i, hint: 'nombre' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:el\s+)?(?:titulo|título)\s+(.+)$/i, hint: 'titulo' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:el\s+)?(?:precio|valor|costo|monto)\s+(.+)$/i, hint: 'precio' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:la\s+)?(?:descripcion|descripción|detalle|caracteristicas|características|info|informacion|información)\s+(.+)$/i, hint: 'descripcion' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:la\s+)?(?:direccion|dirección|barrio)\s+(.+)$/i, hint: 'direccion' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:el\s+)?(?:telefono|teléfono|celular|whatsapp)\s+(.+)$/i, hint: 'telefono' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:el\s+)?(?:correo|email)\s+(.+)$/i, hint: 'correo' },
  { prefix: /^(?:escribe|pon|coloca|ingresa|llena)?\s*(?:la\s+)?(?:cantidad|cupo)\s+(.+)$/i, hint: 'cantidad' },
  { prefix: /^(?:buscar|busca)\s+(.+)$/i, hint: 'buscar' },
];

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export const VoiceCommandControl: React.FC<VoiceCommandControlProps> = ({
  currentScreen,
  onNavigate,
  onGoBack,
  onToggleDark,
  hasBottomMiniBar = false,
}) => {
  const [supported, setSupported] = useState(true);
  const [listening, setListening] = useState(false);
  const [speakEnabled, setSpeakEnabled] = useState<boolean>(() => {
    try {
      return localStorage.getItem('vv_voice_feedback') !== '0';
    } catch {
      return true;
    }
  });
  const [showHelp, setShowHelp] = useState(false);
  const [liveTranscript, setLiveTranscript] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [focusedFieldLabel, setFocusedFieldLabel] = useState('');

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const lastEditableRef = useRef<EditableElement | null>(null);
  const shouldKeepListeningRef = useRef(false);
  const clearTimerRef = useRef<number | null>(null);

  useBackInterceptor(showHelp, () => setShowHelp(false));

  const announce = useCallback(
    (msg: string, alsoSpeak = true) => {
      setStatusMessage(msg);
      if (clearTimerRef.current) window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = window.setTimeout(() => {
        setStatusMessage('');
        setLiveTranscript('');
      }, 4200);
      if (alsoSpeak && speakEnabled) {
        speakText(msg, true);
      }
    },
    [speakEnabled]
  );

  // Track the last focused editable element across the whole app
  useEffect(() => {
    setSupported(Boolean(getRecognitionCtor()));
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as Element | null;
      if (isEditableElement(target)) {
        lastEditableRef.current = target;
        setFocusedFieldLabel(describeEditableElement(target));
      }
    };
    const onFocusOut = () => {
      window.setTimeout(() => {
        const active = document.activeElement;
        if (isEditableElement(active)) {
          lastEditableRef.current = active;
          setFocusedFieldLabel(describeEditableElement(active));
        }
      }, 60);
    };
    document.addEventListener('focusin', onFocusIn, true);
    document.addEventListener('focusout', onFocusOut, true);
    return () => {
      document.removeEventListener('focusin', onFocusIn, true);
      document.removeEventListener('focusout', onFocusOut, true);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem('vv_voice_feedback', speakEnabled ? '1' : '0');
    } catch {
      // ignore
    }
    if (!speakEnabled) stopSpeaking();
  }, [speakEnabled]);

  const stopListening = useCallback(() => {
    shouldKeepListeningRef.current = false;
    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore
    }
    setListening(false);
  }, []);

  const handleGameKey = useCallback((key: string, label: string) => {
    window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    window.setTimeout(() => {
      window.dispatchEvent(new KeyboardEvent('keyup', { key, bubbles: true }));
    }, 180);
    announce(label);
  }, [announce]);

  const processTranscript = useCallback(
    (rawText: string) => {
      const trimmed = rawText.trim();
      if (!trimmed) return;
      const norm = normalizeSpeech(trimmed);
      setLiveTranscript(trimmed);

      // 1. Direct control / stop listening / help / read screen
      if (/^(apagar voz|detener voz|dejar de escuchar|silenciar microfono|parar escucha|callate|silencio)$/.test(norm)) {
        stopListening();
        announce('Comando de voz pausado.');
        return;
      }
      if (/^(ayuda|que puedo decir|comandos|comandos de voz|instrucciones)$/.test(norm)) {
        setShowHelp(true);
        announce(
          'Comandos disponibles: di regresar, inicio, mercado, publicar, juegos, mensajes, perfil. Para dictar, toca cualquier campo y habla, o di precio, nombre, título, dirección o buscar seguido del dato. También puedes decir tocar y el nombre de cualquier botón.'
        );
        return;
      }
      if (/^(cerrar aplicacion|cerrar la aplicacion|cerrar app|cerrar la app|salir de la app|salir de la aplicacion|salir)$/.test(norm)) {
        if (showHelp) setShowHelp(false);
        stopListening();
        onNavigate('splash');
        announce('Volviendo a la pantalla inicial. Para cerrar totalmente, desliza la app en tu celular.');
        return;
      }
      if (/^(cerrar|cerrar ventana|salir de la ventana)$/.test(norm)) {
        if (showHelp) {
          setShowHelp(false);
          announce('Ayuda cerrada.');
          return;
        }
        onGoBack();
        announce('Ventana cerrada.');
        return;
      }
      if (/^(leer|leer pantalla|donde estoy|que hay en pantalla|resumen)$/.test(norm)) {
        const summary = readCurrentScreenSummary();
        announce(summary, true);
        return;
      }

      // 2. Regresar (single action / single window back)
      if (/^(regresar|regresa|atras|anterior|paso atras|ventana anterior|volver)$/.test(norm)) {
        onGoBack();
        announce('Regresando un paso atrás.');
        return;
      }

      // 3. Scroll & field movement
      if (/^(bajar|baja|scroll abajo|desplazar abajo|ir abajo)$/.test(norm)) {
        window.scrollBy({ top: Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
        announce('Bajando.');
        return;
      }
      if (/^(subir|sube|scroll arriba|desplazar arriba|ir arriba)$/.test(norm)) {
        window.scrollBy({ top: -Math.round(window.innerHeight * 0.65), behavior: 'smooth' });
        announce('Subiendo.');
        return;
      }
      if (/^(siguiente campo|proximo campo|avanzar campo|tab)$/.test(norm)) {
        const next = focusAdjacentField(lastEditableRef.current, 1);
        if (next) {
          lastEditableRef.current = next;
          const desc = describeEditableElement(next);
          setFocusedFieldLabel(desc);
          announce(`Campo: ${desc}`);
        } else {
          announce('No hay campos de texto en esta pantalla.');
        }
        return;
      }
      if (/^(campo anterior|anterior campo)$/.test(norm)) {
        const prev = focusAdjacentField(lastEditableRef.current, -1);
        if (prev) {
          lastEditableRef.current = prev;
          const desc = describeEditableElement(prev);
          setFocusedFieldLabel(desc);
          announce(`Campo: ${desc}`);
        }
        return;
      }

      // 4. Editing helpers on currently focused field
      const activeTarget = isEditableElement(document.activeElement)
        ? document.activeElement
        : lastEditableRef.current && document.body.contains(lastEditableRef.current)
          ? lastEditableRef.current
          : null;

      if (activeTarget && /^(borrar|borrar todo|limpiar|limpiar campo|vaciar)$/.test(norm)) {
        setNativeInputValue(activeTarget, '', false);
        announce('Campo borrado.');
        return;
      }
      if (/^(enviar|publicar formulario|guardar cambios|guardar|confirmar|aceptar)$/.test(norm)) {
        const labelMap: Record<string, string> = {
          enviar: 'enviar',
          guardar: 'guardar',
          'guardar cambios': 'guardar',
          'publicar formulario': 'publicar',
          confirmar: 'confirmar',
          aceptar: 'aceptar',
        };
        const clicked = clickElementByVoice(labelMap[norm] || norm);
        if (clicked) {
          announce(`Listo: ${clicked}`);
          return;
        }
      }

      // 5. Explicit theme toggle
      if (/^(modo oscuro|modo claro|cambiar tema|tema oscuro|tema claro)$/.test(norm) && onToggleDark) {
        onToggleDark();
        announce('Tema cambiado.');
        return;
      }

      // 6. Explicit labeled field dictation ("precio cincuenta mil", "nombre Juan", "buscar pan")
      const explicitDictate = trimmed.match(/^(?:dictar|escribe|escribir|ingresar|poner)\s+(.+)$/i);
      if (explicitDictate && activeTarget && !/^(?:el|la)\s+(?:nombre|titulo|título|precio|valor|direccion|dirección|telefono|teléfono|correo|descripcion|descripción|cantidad)\b/i.test(explicitDictate[1])) {
        const parsed = parseSpokenInputValue(explicitDictate[1], activeTarget);
        activeTarget.focus();
        setNativeInputValue(activeTarget, parsed, false);
        announce(`Escrito: ${parsed}`);
        return;
      }
      for (const rule of FIELD_PREFIXES) {
        const m = trimmed.match(rule.prefix);
        if (m && m[1]?.trim()) {
          const filled = fillFieldBySpokenLabel(rule.hint, m[1].trim());
          if (filled) {
            lastEditableRef.current = filled;
            const desc = describeEditableElement(filled);
            setFocusedFieldLabel(desc);
            announce(`${desc}: ${m[1].trim()}`);
            return;
          }
        }
      }

      // 7. Explicit navigation ("ir a mercado", "abrir juegos", "entrar a perfil")
      const navMatch = norm.match(/^(?:ir a|abrir|abre|entrar a|mostrar|ve a|llévame a|llevame a)\s+(.+)$/);
      if (navMatch) {
        const dest = navMatch[1].trim();
        const foundScreen = SCREEN_VOICE_MAP.find((item) =>
          item.phrases.some((p) => dest === p || dest.includes(p))
        );
        if (foundScreen) {
          onNavigate(foundScreen.screen, foundScreen.filter);
          announce(`Abriendo ${foundScreen.label}`);
          return;
        }
        const foundGame = GAME_NAMES.find((g) => g.phrases.some((p) => dest.includes(p)));
        if (foundGame) {
          if (currentScreen !== 'juegos') onNavigate('juegos');
          window.setTimeout(() => {
            clickElementByVoice(foundGame.matchLabel);
          }, 260);
          announce(`Abriendo juego ${foundGame.matchLabel}`);
          return;
        }
        const clicked = clickElementByVoice(dest);
        if (clicked) {
          announce(`Abriendo ${clicked}`);
          return;
        }
      }

      // 8. Explicit click button ("tocar publicar", "clic en billar", "pulsar girar", "presionar bingo")
      const clickMatch = norm.match(/^(?:tocar|toca|pulsar|pulsa|presionar|presiona|clic en|click en|seleccionar|elegir)\s+(.+)$/);
      if (clickMatch) {
        const clicked = clickElementByVoice(clickMatch[1].trim());
        if (clicked) {
          announce(`Pulsado ${clicked}`);
          return;
        }
        announce(`No encontré el botón ${clickMatch[1].trim()}`);
        return;
      }

      // 9. Game actions when in Juegos
      if (currentScreen === 'juegos') {
        if (/^(disparar|dispara|tirar|tira|lanzar|lanza|fuego|fire)$/.test(norm)) {
          const hit =
            clickElementByVoice('tirar') ||
            clickElementByVoice('disparar') ||
            clickElementByVoice('lanzar') ||
            clickElementByVoice('detonar');
          if (hit) {
            announce(hit);
            return;
          }
          handleGameKey(' ', 'Acción ejecutada.');
          return;
        }
        if (/^(girar|gira|spin|jugar)$/.test(norm)) {
          const hit = clickElementByVoice('girar') || clickElementByVoice('spin') || clickElementByVoice('jugar') || clickElementByVoice('iniciar');
          if (hit) {
            announce(hit);
            return;
          }
        }
        if (/^(bingo|cantar bingo)$/.test(norm)) {
          const hit = clickElementByVoice('bingo');
          if (hit) {
            announce('Cantando bingo.');
            return;
          }
        }
        if (/^(sacar bola|otra bola|siguiente bola)$/.test(norm)) {
          const hit = clickElementByVoice('sacar bola');
          if (hit) {
            announce('Sacando bola.');
            return;
          }
        }
        if (/^(mover izquierda|izquierda)$/.test(norm)) {
          handleGameKey('ArrowLeft', 'Izquierda.');
          return;
        }
        if (/^(mover derecha|derecha)$/.test(norm)) {
          handleGameKey('ArrowRight', 'Derecha.');
          return;
        }
        if (/^(mover arriba|arriba|saltar)$/.test(norm)) {
          handleGameKey('ArrowUp', 'Arriba.');
          return;
        }
        if (/^(mover abajo|abajo|agacharse)$/.test(norm)) {
          handleGameKey('ArrowDown', 'Abajo.');
          return;
        }
        if (/^(pedir carta|otra carta|pedir|carta)$/.test(norm)) {
          const hit = clickElementByVoice('pedir');
          if (hit) { announce('Carta pedida.'); return; }
        }
        if (/^(plantarse|plantar|quedarse|paso)$/.test(norm)) {
          const hit = clickElementByVoice('plantarse') || clickElementByVoice('plantar');
          if (hit) { announce('Te plantaste.'); return; }
        }
        if (/^(pausar tiempo|detener tiempo|pausa)$/.test(norm)) {
          const hit = clickElementByVoice('detener tiempo') || clickElementByVoice('pausa');
          if (hit) { announce('Tiempo detenido.'); return; }
        }
        if (/^(activar tiempo|reanudar tiempo|reanudar)$/.test(norm)) {
          const hit = clickElementByVoice('activar tiempo') || clickElementByVoice('auto');
          if (hit) { announce('Tiempo activado.'); return; }
        }
      }

      // 10. If an input/textarea is currently focused, dictate directly into it!
      if (activeTarget) {
        const append =
          norm.startsWith('agregar ') || norm.startsWith('añadir ') || norm.startsWith('anadir ');
        const content = append ? trimmed.replace(/^(?:agregar|añadir|anadir)\s+/i, '') : trimmed;
        const parsed = parseSpokenInputValue(content, activeTarget);
        activeTarget.focus();
        setNativeInputValue(activeTarget, parsed, append);
        announce(`Dictado: ${parsed}`);
        return;
      }

      // 11. Bare screen name navigation
      const directScreen = SCREEN_VOICE_MAP.find((item) => item.phrases.includes(norm));
      if (directScreen) {
        onNavigate(directScreen.screen, directScreen.filter);
        announce(`Abriendo ${directScreen.label}`);
        return;
      }

      // 12. Bare game name
      const directGame = GAME_NAMES.find((g) => g.phrases.includes(norm));
      if (directGame) {
        if (currentScreen !== 'juegos') onNavigate('juegos');
        window.setTimeout(() => clickElementByVoice(directGame.matchLabel), 260);
        announce(`Abriendo ${directGame.matchLabel}`);
        return;
      }

      // 13. Fallback: try clicking any matching visible button/link
      const fallbackClick = clickElementByVoice(norm);
      if (fallbackClick) {
        announce(`Pulsado ${fallbackClick}`);
      } else {
        announce(`Escuché: "${trimmed}". Toca un campo para dictar o di "ayuda" para ver comandos.`);
      }
    },
    [announce, currentScreen, handleGameKey, onGoBack, onNavigate, onToggleDark, showHelp, stopListening]
  );

  const startListening = useCallback(() => {
    const Ctor = getRecognitionCtor();
    if (!Ctor) {
      announce('Tu navegador no admite reconocimiento de voz. Usa Chrome o Edge en Android o PC.');
      setShowHelp(true);
      return;
    }

    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }

    const rec = new Ctor();
    rec.lang = 'es-CO';
    rec.continuous = false;
    rec.interimResults = true;
    rec.maxAlternatives = 1;

    rec.onstart = () => {
      setListening(true);
      const activeDesc = lastEditableRef.current && document.body.contains(lastEditableRef.current)
        ? `Dictado activo en: ${describeEditableElement(lastEditableRef.current)}`
        : 'Escuchando comando de voz...';
      setStatusMessage(activeDesc);
    };

    rec.onresult = (event) => {
      let interim = '';
      let finalStr = '';
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const res = event.results[i];
        const txt = res[0]?.transcript || '';
        if (res.isFinal) finalStr += txt;
        else interim += txt;
      }
      if (interim) setLiveTranscript(interim);
      if (finalStr.trim()) {
        processTranscript(finalStr);
      }
    };

    rec.onerror = (err) => {
      const code = err?.error || '';
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        shouldKeepListeningRef.current = false;
        announce('Permite el acceso al micrófono en tu navegador para usar el comando de voz.');
      } else if (code === 'no-speech') {
        setStatusMessage('No escuché audio. Toca el micrófono para hablar de nuevo.');
      } else if (code && code !== 'aborted') {
        setStatusMessage('Voz interrumpida. Intenta de nuevo.');
      }
      setListening(false);
    };

    rec.onend = () => {
      setListening(false);
      if (shouldKeepListeningRef.current) {
        window.setTimeout(() => {
          try {
            rec.start();
          } catch {
            shouldKeepListeningRef.current = false;
          }
        }, 220);
      }
    };

    recognitionRef.current = rec;
    shouldKeepListeningRef.current = false;
    try {
      rec.start();
    } catch {
      announce('No se pudo iniciar el micrófono.');
    }
  }, [announce, processTranscript]);

  const toggleVoice = useCallback(() => {
    if (listening) {
      stopListening();
      setStatusMessage('Micrófono detenido.');
      return;
    }
    startListening();
  }, [listening, startListening, stopListening]);

  // Global keyboard shortcut: Alt + V toggles Voice Command for blind/keyboard users
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.altKey && (e.key === 'v' || e.key === 'V')) {
        e.preventDefault();
        toggleVoice();
      } else if (e.altKey && (e.key === 'h' || e.key === 'H')) {
        e.preventDefault();
        setShowHelp((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [toggleVoice]);

  const bottomOffsetClass = hasBottomMiniBar
    ? 'bottom-36 md:bottom-20'
    : 'bottom-[74px] md:bottom-5';

  return (
    <>
      {/* Persistent Accessible Voice Command Button (Bottom-Left) */}
      <div
        className={`fixed left-3 sm:left-5 z-[65] flex flex-col items-start gap-2 pointer-events-none ${bottomOffsetClass}`}
      >
        {(listening || statusMessage || liveTranscript) && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto max-w-[270px] sm:max-w-xs rounded-2xl bg-slate-950/95 text-white border-2 border-[#ffd62e] px-3 py-2 shadow-2xl space-y-1 text-xs"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-extrabold text-[#ffd62e] flex items-center gap-1.5">
                <span
                  className={`w-2 h-2 rounded-full ${
                    listening ? 'bg-red-500 animate-ping' : 'bg-[#16b84e]'
                  }`}
                />
                {listening ? 'Escuchando...' : 'Comando de voz'}
              </span>
              <button
                type="button"
                data-voice-ignore="true"
                onClick={() => {
                  setStatusMessage('');
                  setLiveTranscript('');
                }}
                aria-label="Ocultar aviso de voz"
                className="p-0.5 text-slate-300 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            {statusMessage && <p className="text-[11px] text-slate-200 leading-snug">{statusMessage}</p>}
            {liveTranscript && (
              <p className="text-[11px] font-semibold text-emerald-300 italic leading-snug">
                “{liveTranscript}”
              </p>
            )}
          </div>
        )}

        <div className="pointer-events-auto flex items-center gap-1">
          <button
            type="button"
            data-voice-ignore="true"
            onClick={toggleVoice}
            aria-pressed={listening}
            aria-label={
              listening
                ? 'Detener comando de voz'
                : focusedFieldLabel
                  ? `Comando de voz y dictar en ${focusedFieldLabel} (atajo Alt+V)`
                  : 'Activar comando de voz y dictado (atajo Alt+V)'
            }
            title="Comando de voz, dictado y accesibilidad (Alt+V)"
            className={`vv-keep-size min-h-[36px] px-2.5 py-1.5 rounded-full border shadow-lg backdrop-blur-md inline-flex items-center gap-1 font-extrabold text-[11px] cursor-pointer transition-all active:scale-95 ${
              listening
                ? 'bg-red-600/95 hover:bg-red-500 border-white text-white animate-pulse'
                : 'bg-[#0f172a]/75 hover:bg-[#0f172a]/95 border-[#ffd62e]/80 text-[#ffd62e]'
            }`}
          >
            {listening ? <MicOff className="w-3.5 h-3.5 shrink-0" /> : <Mic className="w-3.5 h-3.5 shrink-0" />}
            <span className="hidden sm:inline">{listening ? 'Escuchando' : 'Voz'}</span>
          </button>

          <button
            type="button"
            data-voice-ignore="true"
            onClick={() => setShowHelp(true)}
            aria-label="Abrir guía de comandos de voz y accesibilidad"
            title="Ayuda de voz y frases rápidas (Alt+H)"
            className="vv-keep-size w-7 h-7 rounded-full bg-slate-900/70 hover:bg-slate-900 backdrop-blur-md border border-white/25 text-white flex items-center justify-center shadow cursor-pointer"
          >
            <HelpCircle className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Accessible Voice Help & Settings Modal */}
      {showHelp && (
        <div
          className="fixed inset-0 z-[120] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Guía de comandos de voz y accesibilidad"
          onClick={() => setShowHelp(false)}
        >
          <div
            className="w-full max-w-md max-h-[85vh] overflow-y-auto rounded-3xl bg-white dark:bg-[#141c24] border-2 border-[#ffd62e] p-5 text-slate-900 dark:text-slate-100 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-10 h-10 rounded-2xl bg-[#0f172a] border border-[#ffd62e] text-[#ffd62e] flex items-center justify-center shrink-0">
                  <Mic className="w-5 h-5" />
                </span>
                <div>
                  <h2 className="font-display font-extrabold text-base leading-tight">
                    Comando de voz y dictado
                  </h2>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Accesibilidad total para personas ciegas y uso manos libres (Alt+V)
                  </p>
                </div>
              </div>
              <button
                type="button"
                data-voice-ignore="true"
                onClick={() => setShowHelp(false)}
                aria-label="Cerrar guía de voz"
                className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {!supported && (
              <div className="rounded-xl bg-amber-100 dark:bg-amber-950/60 border border-amber-400 p-2.5 text-xs text-amber-900 dark:text-amber-200">
                Tu navegador actual no soporta reconocimiento de voz. Usa Google Chrome o Microsoft Edge.
              </div>
            )}

            <div className="flex items-center justify-between gap-2 rounded-2xl bg-slate-100 dark:bg-slate-900 p-3">
              <span className="text-xs font-bold">Respuestas leídas en voz alta</span>
              <button
                type="button"
                data-voice-ignore="true"
                onClick={() => setSpeakEnabled((s) => !s)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-extrabold inline-flex items-center gap-1.5 cursor-pointer ${
                  speakEnabled ? 'bg-[#16b84e] text-white' : 'bg-slate-300 dark:bg-slate-700 text-slate-800 dark:text-slate-200'
                }`}
              >
                {speakEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
                <span>{speakEnabled ? 'Activada' : 'Silenciada'}</span>
              </button>
            </div>

            <div className="space-y-2.5 text-xs leading-relaxed">
              {/* Quick communication chips for mute/non-verbal & deaf users */}
              <div className="rounded-xl border border-[#16b84e]/40 bg-emerald-50/70 dark:bg-emerald-950/25 p-2.5 space-y-2">
                <p className="font-extrabold text-[#16b84e]">
                  Frases rápidas (personas mudas / sin voz)
                </p>
                <p className="text-[11px] text-slate-600 dark:text-slate-300">
                  Toca una frase para hablarla en voz alta, copiarla o escribirla en el campo activo.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {QUICK_ACCESS_PHRASES.map((phrase) => (
                    <button
                      key={phrase}
                      type="button"
                      data-voice-ignore="true"
                      onClick={() => {
                        const target =
                          lastEditableRef.current && document.body.contains(lastEditableRef.current)
                            ? lastEditableRef.current
                            : null;
                        if (target) {
                          target.focus();
                          setNativeInputValue(target, phrase, false);
                        } else if (navigator.clipboard) {
                          navigator.clipboard.writeText(phrase).catch(() => {});
                        }
                        speakText(phrase, true);
                        announce(`Frase: "${phrase}"`, false);
                      }}
                      className="min-h-[30px] px-2.5 py-1 rounded-lg bg-white dark:bg-slate-900 border border-[#16b84e]/40 text-slate-900 dark:text-white text-[11px] font-bold hover:bg-[#16b84e] hover:text-white transition-colors cursor-pointer"
                    >
                      {phrase}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                <p className="font-extrabold text-[#16b84e] mb-1">1. Llenar cualquier formulario o chat</p>
                <p className="text-slate-600 dark:text-slate-300">
                  Toca cualquier campo (precio, título, nombre, dirección, correo, teléfono, chat), pulsa <strong>Voz</strong> y habla. Di <em>«Enviar»</em> para enviar mensajes.
                  <br />• <em>«Precio cincuenta mil»</em> · <em>«Título bicicleta»</em>
                  <br />• <em>«Siguiente campo»</em> · <em>«Borrar»</em> · <em>«Guardar»</em>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                <p className="font-extrabold text-[#16b84e] mb-1">2. Navegar y pulsar botones</p>
                <p className="text-slate-600 dark:text-slate-300">
                  • <em>«Regresar»</em> (solo una ventana atrás)
                  <br />• <em>«Anuncios»</em>, <em>«Movilidad»</em>, <em>«Encuestas»</em>, <em>«Publicar»</em>, <em>«Mensajes»</em>, <em>«Juegos»</em>, <em>«Perfil»</em>
                  <br />• <em>«Tocar...»</em> seguido del botón · <em>«Leer pantalla»</em> · <em>«Cerrar aplicación»</em>
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-2.5">
                <p className="font-extrabold text-[#16b84e] mb-1">3. Juegos por voz</p>
                <p className="text-slate-600 dark:text-slate-300">
                  • <em>«Abrir billar»</em>, <em>«Abrir bingo»</em>, <em>«Abrir worms»</em>, <em>«Abrir ajedrez»</em>
                  <br />• <em>«Girar»</em>, <em>«Tirar»</em>, <em>«Disparar»</em>, <em>«Sacar bola»</em>, <em>«Bingo»</em>
                  <br />• <em>«Izquierda»</em>, <em>«Derecha»</em>, <em>«Arriba»</em>, <em>«Abajo»</em>, <em>«Pausar tiempo»</em>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                data-voice-ignore="true"
                onClick={() => {
                  const summary = readCurrentScreenSummary();
                  speakText(summary, true);
                  setShowHelp(false);
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-[#0f172a] border border-[#ffd62e] text-[#ffd62e] font-bold text-xs cursor-pointer"
              >
                Leer pantalla actual
              </button>
              <button
                type="button"
                data-voice-ignore="true"
                onClick={() => {
                  setShowHelp(false);
                  startListening();
                }}
                className="flex-1 min-h-[40px] rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs cursor-pointer"
              >
                Probar micrófono
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
