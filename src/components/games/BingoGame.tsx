import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { showAppPopup } from '../../lib/appNotice';
import {
  Grid3X3,
  LayoutGrid,
  MessageCircle,
  Pause,
  Play,
  RotateCcw,
  Send,
  Shuffle,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DpadDirection, GamepadActionButton, RetroGamepad } from './RetroGamepad';
import { useBackInterceptor } from '../../lib/backInterceptor';

import { recordAuditEvent } from '../../lib/auditLog';

interface BingoGameProps {
  onMatchFinish: (result: 'win' | 'loss' | 'draw', score: number) => void;
  playerName?: string;
  fullscreen?: boolean;
  muted?: boolean;
}

type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';

interface BingoCard {
  id: number; // 1..100
  label: string; // #001..#100
  grid: (number | null)[][]; // 5 rows x 5 cols, [2][2] is null (FREE)
}

interface WinStatus {
  cardId: number;
  line: boolean;
  corners: boolean;
  full: boolean;
  missingOne: boolean;
}

const CHIPS_STORAGE_KEY = 'vv_bingo_chips_v1';
const INITIAL_CHIPS = 100;
const LETTERS: BingoLetter[] = ['B', 'I', 'N', 'G', 'O'];
const LETTER_META: Record<BingoLetter, { bg: string; ring: string; text: string; range: [number, number] }> = {
  B: { bg: 'from-sky-400 to-sky-700', ring: 'border-sky-200', text: 'text-sky-300', range: [1, 15] },
  I: { bg: 'from-emerald-400 to-emerald-700', ring: 'border-emerald-200', text: 'text-emerald-300', range: [16, 30] },
  N: { bg: 'from-[#ffd62e] to-amber-600', ring: 'border-amber-100', text: 'text-[#ffd62e]', range: [31, 45] },
  G: { bg: 'from-orange-400 to-orange-700', ring: 'border-orange-200', text: 'text-orange-300', range: [46, 60] },
  O: { bg: 'from-purple-400 to-purple-700', ring: 'border-purple-200', text: 'text-purple-300', range: [61, 75] },
};

const MIN_BALL_SEC = 1.2;
const MAX_BALL_SEC = 5.5;
const DEFAULT_BALL_SEC = 2.9;

const BINGO_QUICK_CHAT = [
  '¡Buena suerte a todos!',
  '¡Casi línea!',
  '¡Qué buena ronda!',
  '¡Vamos por ese Bingo!',
];

const BANNED_CHAT_WORDS = ['tonto', 'idiota', 'estupido', 'estúpido', 'mierda', 'puta', 'maldito', 'basura'];

function isFriendlyChat(text: string): boolean {
  const lower = text.toLowerCase();
  return !BANNED_CHAT_WORDS.some((w) => lower.includes(w));
}

function getBallLetter(n: number): BingoLetter {
  if (n <= 15) return 'B';
  if (n <= 30) return 'I';
  if (n <= 45) return 'N';
  if (n <= 60) return 'G';
  return 'O';
}

// Deterministic seeded PRNG (Mulberry32) so cards #001-#100 are unique and stable
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function fisherYates<T>(arr: T[], rand: () => number): T[] {
  const out = [...arr];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

function generateAll100Cards(): BingoCard[] {
  const cards: BingoCard[] = [];
  for (let id = 1; id <= 100; id++) {
    const rand = mulberry32(20250901 + id * 7919);
    const cols: (number | null)[][] = LETTERS.map((letter, colIdx) => {
      const [start, end] = LETTER_META[letter].range;
      const pool: number[] = [];
      for (let v = start; v <= end; v++) pool.push(v);
      const picked = fisherYates(pool, rand).slice(0, 5);
      return picked.map((val, rowIdx) => (colIdx === 2 && rowIdx === 2 ? null : val));
    });
    const grid: (number | null)[][] = Array.from({ length: 5 }, (_, r) =>
      Array.from({ length: 5 }, (_, c) => cols[c][r])
    );
    cards.push({
      id,
      label: `#${String(id).padStart(3, '0')}`,
      grid,
    });
  }
  return cards;
}

function buildFairDeck(): number[] {
  const deck = Array.from({ length: 75 }, (_, i) => i + 1);
  // Use crypto randomness when available for truly fair, non-repeating draws
  const cryptoObj = typeof window !== 'undefined' ? window.crypto : undefined;
  for (let i = deck.length - 1; i > 0; i--) {
    let r = Math.random();
    if (cryptoObj?.getRandomValues) {
      const buf = new Uint32Array(1);
      cryptoObj.getRandomValues(buf);
      r = buf[0] / (0xffffffff + 1);
    }
    const j = Math.floor(r * (i + 1));
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}

function evaluateCard(card: BingoCard, drawnSet: Set<number>): WinStatus {
  const hit = (r: number, c: number) => {
    const v = card.grid[r][c];
    return v === null || drawnSet.has(v);
  };

  let line = false;
  let missingOne = false;

  // Rows & columns
  for (let i = 0; i < 5; i++) {
    let rCount = 0;
    let cCount = 0;
    for (let j = 0; j < 5; j++) {
      if (hit(i, j)) rCount++;
      if (hit(j, i)) cCount++;
    }
    if (rCount === 5 || cCount === 5) line = true;
    if (rCount === 4 || cCount === 4) missingOne = true;
  }

  // Diagonals
  let d1 = 0;
  let d2 = 0;
  for (let i = 0; i < 5; i++) {
    if (hit(i, i)) d1++;
    if (hit(i, 4 - i)) d2++;
  }
  if (d1 === 5 || d2 === 5) line = true;
  if (d1 === 4 || d2 === 4) missingOne = true;

  const corners = hit(0, 0) && hit(0, 4) && hit(4, 0) && hit(4, 4);

  let totalHits = 0;
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 5; c++) {
      if (hit(r, c)) totalHits++;
    }
  }
  const full = totalHits === 25;
  if (totalHits === 24) missingOne = true;

  return { cardId: card.id, line, corners, full, missingOne };
}

function readStoredChips(): number {
  try {
    const raw = localStorage.getItem(CHIPS_STORAGE_KEY);
    if (raw === null) return INITIAL_CHIPS;
    const parsed = Number.parseInt(raw, 10);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : INITIAL_CHIPS;
  } catch {
    return INITIAL_CHIPS;
  }
}

export const BingoGame: React.FC<BingoGameProps> = ({
  onMatchFinish,
  playerName = 'Jugador',
  fullscreen = false,
  muted = false,
}) => {
  const allCards = useMemo(() => generateAll100Cards(), []);

  const [chips, setChips] = useState<number>(() => readStoredChips());
  const [betPerCard, setBetPerCard] = useState<number>(2);
  const [selectedCardIds, setSelectedCardIds] = useState<number[]>([1, 2]);
  const [focusedCardIdx, setFocusedCardIdx] = useState<number>(0);

  const [phase, setPhase] = useState<'lobby' | 'playing' | 'won' | 'gameover'>('lobby');
  const [deck, setDeck] = useState<number[]>([]);
  const [drawn, setDrawn] = useState<number[]>([]);
  const [isSpinning, setIsSpinning] = useState(false);
  const [spinPreviewNum, setSpinPreviewNum] = useState<number>(42);
  const [autoCall, setAutoCall] = useState(true);
  const [ballIntervalSec, setBallIntervalSec] = useState<number>(DEFAULT_BALL_SEC);
  const [autoMark, setAutoMark] = useState(true);
  const [manualMarked, setManualMarked] = useState<Set<number>>(() => new Set());
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showMasterBoard, setShowMasterBoard] = useState(false);
  const [showCardPicker, setShowCardPicker] = useState(false);
  const [autoSortBest, setAutoSortBest] = useState(true);
  const [statusBanner, setStatusBanner] = useState('Elige de 1 a 10 tablas y empieza el sorteo');
  const [claimedLine, setClaimedLine] = useState<Record<number, boolean>>({});
  const [claimedCorners, setClaimedCorners] = useState<Record<number, boolean>>({});
  const [chatMessages, setChatMessages] = useState<{ id: number; sender: string; text: string }[]>([
    { id: 1, sender: 'Sala La Cruz', text: '¡Bienvenidos! Recuerden mantener un chat positivo.' },
  ]);
  const [chatInput, setChatInput] = useState('');

  useBackInterceptor(showCardPicker, () => setShowCardPicker(false));
  const [lastPayout, setLastPayout] = useState<number>(0);
  const [roundBonusTotal, setRoundBonusTotal] = useState<number>(0);

  const audioCtxRef = useRef<AudioContext | null>(null);
  const selectedVoiceRef = useRef<SpeechSynthesisVoice | null>(null);
  const drawTimerRef = useRef<number | null>(null);
  const spinTimeoutRef = useRef<number | null>(null);

  // Persist chips balance
  useEffect(() => {
    try {
      localStorage.setItem(CHIPS_STORAGE_KEY, String(Math.max(0, chips)));
    } catch {
      // ignore storage errors
    }
  }, [chips]);

  // Select best Spanish speech synthesis voice
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    const pickVoice = () => {
      const voices = window.speechSynthesis.getVoices();
      const esVoice =
        voices.find((v) => v.lang.toLowerCase().startsWith('es-co')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es-mx')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es-us')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es-es')) ||
        voices.find((v) => v.lang.toLowerCase().startsWith('es'));
      if (esVoice) selectedVoiceRef.current = esVoice;
    };
    pickVoice();
    window.speechSynthesis.addEventListener?.('voiceschanged', pickVoice);
    return () => {
      window.speechSynthesis.removeEventListener?.('voiceschanged', pickVoice);
      window.speechSynthesis.cancel();
    };
  }, []);

  // Cancel speech on mute or unmount
  useEffect(() => {
    if ((muted || !voiceEnabled) && typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
  }, [muted, voiceEnabled]);

  const speakSpanish = useCallback(
    (text: string, urgent = false) => {
      if (muted || !voiceEnabled) return;
      if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
      try {
        if (urgent) window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        utter.lang = selectedVoiceRef.current?.lang || 'es-CO';
        if (selectedVoiceRef.current) utter.voice = selectedVoiceRef.current;
        utter.rate = ballIntervalSec <= 1.8 ? 1.18 : ballIntervalSec >= 4.2 ? 0.88 : 1.0;
        utter.pitch = 1.05;
        utter.volume = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech errors
      }
    },
    [muted, voiceEnabled, ballIntervalSec]
  );

  const playPopSfx = useCallback(
    (kind: 'ball' | 'hit' | 'win' | 'lose') => {
      if (muted) return;
      try {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtx) return;
        if (!audioCtxRef.current) audioCtxRef.current = new AudioCtx();
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') void ctx.resume();
        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.connect(gain);
        gain.connect(ctx.destination);
        if (kind === 'ball') {
          osc.type = 'sine';
          osc.frequency.setValueAtTime(520, now);
          osc.frequency.exponentialRampToValueAtTime(780, now + 0.09);
          gain.gain.setValueAtTime(0.12, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
          osc.start(now);
          osc.stop(now + 0.12);
        } else if (kind === 'hit') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(660, now);
          osc.frequency.exponentialRampToValueAtTime(990, now + 0.12);
          gain.gain.setValueAtTime(0.15, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
          osc.start(now);
          osc.stop(now + 0.14);
        } else if (kind === 'win') {
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(523, now);
          osc.frequency.setValueAtTime(659, now + 0.12);
          osc.frequency.setValueAtTime(784, now + 0.24);
          osc.frequency.setValueAtTime(1046, now + 0.36);
          gain.gain.setValueAtTime(0.22, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.56);
          osc.start(now);
          osc.stop(now + 0.58);
        } else {
          osc.type = 'sawtooth';
          osc.frequency.setValueAtTime(240, now);
          osc.frequency.exponentialRampToValueAtTime(110, now + 0.35);
          gain.gain.setValueAtTime(0.14, now);
          gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
          osc.start(now);
          osc.stop(now + 0.4);
        }
      } catch {
        // ignore audio errors
      }
    },
    [muted]
  );

  const selectedCards = useMemo(
    () => selectedCardIds.map((id) => allCards[id - 1]).filter(Boolean),
    [selectedCardIds, allCards]
  );

  const drawnSet = useMemo(() => new Set(drawn), [drawn]);
  const effectiveMarkedSet = useMemo(() => {
    if (autoMark) return drawnSet;
    const synced = new Set<number>();
    manualMarked.forEach((n) => {
      if (drawnSet.has(n)) synced.add(n);
    });
    return synced;
  }, [autoMark, drawnSet, manualMarked]);

  const currentBall = drawn.length > 0 ? drawn[drawn.length - 1] : null;
  const totalBet = selectedCardIds.length * betPerCard;

  const evaluations = useMemo(
    () => selectedCards.map((c) => evaluateCard(c, effectiveMarkedSet)),
    [selectedCards, effectiveMarkedSet]
  );

  const hasMissingOne = evaluations.some((ev) => ev.missingOne && !ev.full);
  const hasFullBingo = evaluations.some((ev) => ev.full);

  const handleManualMarkNumber = useCallback(
    (num: number) => {
      if (autoMark || phase !== 'playing') return;
      if (!drawnSet.has(num)) {
        setStatusBanner(`La balota ${getBallLetter(num)}-${num} aún no ha salido.`);
        return;
      }
      setManualMarked((prev) => {
        if (prev.has(num)) return prev;
        const next = new Set(prev);
        next.add(num);
        return next;
      });
      playPopSfx('hit');
      const count = selectedCards.filter((card) =>
        card.grid.some((row) => row.includes(num))
      ).length;
      setStatusBanner(
        `Marcado ${getBallLetter(num)}-${num} en ${count} ${count === 1 ? 'cartón' : 'cartones'} a la vez`
      );
    },
    [autoMark, phase, drawnSet, playPopSfx, selectedCards]
  );

  const sendChatMessage = useCallback(
    (rawText?: string) => {
      const msg = (rawText ?? chatInput).trim();
      if (!msg) return;
      if (!isFriendlyChat(msg)) {
        setStatusBanner('Mantengamos un ambiente positivo en el chat de mesa.');
        return;
      }
      setChatMessages((prev) => [...prev.slice(-11), { id: Date.now(), sender: 'Tú', text: msg }]);
      if (!rawText) setChatInput('');
    },
    [chatInput]
  );

  // Stop timers helper
  const clearTimers = () => {
    if (drawTimerRef.current) {
      window.clearInterval(drawTimerRef.current);
      drawTimerRef.current = null;
    }
    if (spinTimeoutRef.current) {
      window.clearTimeout(spinTimeoutRef.current);
      spinTimeoutRef.current = null;
    }
  };

  useEffect(() => () => clearTimers(), []);

  const drawNextBall = useCallback(() => {
    if (phase !== 'playing' || isSpinning) return;
    if (drawn.length >= deck.length) {
      setStatusBanner('¡Salieron las 75 balotas! Ronda finalizada.');
      setPhase(chips <= 0 ? 'gameover' : 'won');
      onMatchFinish(roundBonusTotal > 0 ? 'win' : 'loss', Math.max(40, roundBonusTotal));
      return;
    }

    setIsSpinning(true);
    const spinInterval = window.setInterval(() => {
      setSpinPreviewNum(1 + Math.floor(Math.random() * 75));
    }, 55);
    spinTimeoutRef.current = window.setTimeout(() => {
      window.clearInterval(spinInterval);
      const nextBall = deck[drawn.length];
      const nextDrawn = [...drawn, nextBall];
      const letter = getBallLetter(nextBall);
      const nextSet = new Set(nextDrawn);

      setDrawn(nextDrawn);
      setIsSpinning(false);
      playPopSfx('ball');
      speakSpanish(`${letter}... ${nextBall}`, true);

      // Check if any selected card matched this number
      let hitCount = 0;
      let newBonus = 0;
      const newLineClaims: Record<number, boolean> = {};
      const newCornerClaims: Record<number, boolean> = {};
      let fullHit = false;
      let lineJustHit = false;
      let cornerJustHit = false;

      for (const card of selectedCards) {
        if (card.grid.some((row) => row.includes(nextBall))) hitCount++;
        const ev = evaluateCard(card, nextSet);
        if (ev.line && !claimedLine[card.id]) {
          newLineClaims[card.id] = true;
          newBonus += betPerCard * 4;
          lineJustHit = true;
        }
        if (ev.corners && !claimedCorners[card.id]) {
          newCornerClaims[card.id] = true;
          newBonus += betPerCard * 6;
          cornerJustHit = true;
        }
        if (ev.full) {
          fullHit = true;
          newBonus += betPerCard * 20 + 25;
        }
      }

      if (hitCount > 0) playPopSfx('hit');

      if (Object.keys(newLineClaims).length > 0) {
        setClaimedLine((prev) => ({ ...prev, ...newLineClaims }));
      }
      if (Object.keys(newCornerClaims).length > 0) {
        setClaimedCorners((prev) => ({ ...prev, ...newCornerClaims }));
      }

      if (newBonus > 0) {
        setChips((prev) => prev + newBonus);
        setLastPayout(newBonus);
        setRoundBonusTotal((prev) => prev + newBonus);
        playPopSfx('win');
      }

      if (fullHit) {
        setStatusBanner(`¡BINGO! Ganó ${playerName} · Cartón lleno (+${newBonus} fichas)`);
        speakSpanish(`¡Bingo! ¡Ganó ${playerName}! ¡Cartón lleno! ¡Felicitaciones!`);
        recordAuditEvent(`${playerName} ganó en Bingo La Cruz (+${newBonus} fichas)`, 'juego', playerName);
        setPhase('won');
        onMatchFinish('win', Math.max(200, newBonus + totalBet * 5));
        return;
      }

      if (lineJustHit) {
        setStatusBanner(`¡Línea de ${playerName}! +${newBonus} fichas`);
        speakSpanish(`¡Línea para ${playerName}!`);
      } else if (cornerJustHit) {
        setStatusBanner(`¡Cuatro esquinas de ${playerName}! +${newBonus} fichas`);
        speakSpanish(`¡Cuatro esquinas para ${playerName}!`);
      } else if (hitCount > 0) {
        setStatusBanner(`¡Salió ${letter}-${nextBall}! Marcado en ${hitCount} ${hitCount === 1 ? 'cartón' : 'cartones'}`);
      } else {
        setStatusBanner(`Balota ${letter}-${nextBall} · Faltan ${75 - nextDrawn.length}`);
      }

      if (nextDrawn.length >= 75) {
        setPhase(chips + newBonus <= 0 ? 'gameover' : 'won');
        if (chips + newBonus <= 0) {
          playPopSfx('lose');
        }
        onMatchFinish(roundBonusTotal + newBonus > 0 ? 'win' : 'loss', Math.max(30, roundBonusTotal + newBonus));
      }
    }, 340);
  }, [
    phase,
    isSpinning,
    drawn,
    deck,
    playPopSfx,
    speakSpanish,
    selectedCards,
    claimedLine,
    claimedCorners,
    betPerCard,
    onMatchFinish,
    chips,
    roundBonusTotal,
    totalBet,
  ]);

  // Auto-caller loop
  useEffect(() => {
    if (phase !== 'playing' || !autoCall) {
      if (drawTimerRef.current) {
        window.clearInterval(drawTimerRef.current);
        drawTimerRef.current = null;
      }
      return;
    }
    drawTimerRef.current = window.setInterval(() => {
      drawNextBall();
    }, Math.round(ballIntervalSec * 1000));
    return () => {
      if (drawTimerRef.current) {
        window.clearInterval(drawTimerRef.current);
        drawTimerRef.current = null;
      }
    };
  }, [phase, autoCall, ballIntervalSec, drawNextBall]);

  const startRound = () => {
    if (chips <= 0) {
      setPhase('gameover');
      setStatusBanner('Se acabaron tus fichas · ¡Reclama tu bono de 100 fichas!');
      return;
    }
    if (selectedCardIds.length === 0) {
      setStatusBanner('Selecciona al menos 1 cartón para jugar.');
      return;
    }
    if (totalBet > chips) {
      setStatusBanner(`Tu apuesta (${totalBet}) supera tus fichas (${chips}). Baja la apuesta o quita cartones.`);
      return;
    }

    setChips((prev) => prev - totalBet);
    setDeck(buildFairDeck());
    setDrawn([]);
    setManualMarked(new Set());
    setClaimedLine({});
    setClaimedCorners({});
    setLastPayout(0);
    setRoundBonusTotal(0);
    setAutoCall(true);
    setPhase('playing');
    setStatusBanner('¡Sorteo iniciado! Que empiece la suerte.');
    speakSpanish('¡Empieza el sorteo de Bingo La Cruz! ¡Mucha suerte!', true);
  };

  const claimBingoAction = () => {
    if (phase !== 'playing') return;
    if (hasFullBingo) {
      const bonus = 100;
      setChips((prev) => prev + bonus);
      setLastPayout(bonus);
      setPhase('won');
      playPopSfx('win');
      setStatusBanner(`¡BINGO! ¡Ganó ${playerName}! (+${bonus} fichas extra)`);
      speakSpanish(`¡Bingo confirmado! ¡Ganó ${playerName} el premio mayor!`, true);
      showAppPopup({
        tone: 'victory',
        badge: '¡BINGO!',
        title: `¡Ganó ${playerName}!`,
        body: `Cartón lleno confirmado. Premio extra: +${bonus} fichas.`,
      });
      recordAuditEvent(`${playerName} cantó ¡BINGO! y ganó el premio mayor (+${bonus} fichas)`, 'juego', playerName);
      onMatchFinish('win', Math.max(300, bonus + roundBonusTotal));
      return;
    }
    const anyLine = evaluations.some((ev) => ev.line);
    if (anyLine) {
      setStatusBanner('¡Ya tienes línea ganadora! Sigue por el cartón lleno.');
      speakSpanish('¡Tienes línea! Sigue jugando por el cartón lleno.', true);
    } else if (hasMissingOne) {
      setStatusBanner('¡Ánimo! Te falta solo 1 número para completar.');
      speakSpanish('¡Te falta solo uno!', true);
    } else {
      setStatusBanner('Aún no completas línea ni cartón lleno.');
    }
  };

  const claimBonusRestart = () => {
    setChips(INITIAL_CHIPS);
    setPhase('lobby');
    setDrawn([]);
    setDeck([]);
    setStatusBanner('¡Bono de 100 fichas activado! Elige tus cartones.');
    speakSpanish('¡Bono de cien fichas listo para jugar!', true);
  };

  const setCardCount = (count: number) => {
    const safe = Math.max(1, Math.min(10, count));
    setSelectedCardIds((prev) => {
      if (prev.length === safe) return prev;
      if (prev.length > safe) return prev.slice(0, safe);
      const next = [...prev];
      let candidate = 1;
      while (next.length < safe && candidate <= 100) {
        if (!next.includes(candidate)) next.push(candidate);
        candidate++;
      }
      return next;
    });
    setFocusedCardIdx(0);
  };

  const randomizeCards = () => {
    const count = Math.max(1, selectedCardIds.length);
    const pool = Array.from({ length: 100 }, (_, i) => i + 1);
    const picked = fisherYates(pool, Math.random).slice(0, count).sort((a, b) => a - b);
    setSelectedCardIds(picked);
    setFocusedCardIdx(0);
    setStatusBanner(`Tablas aleatorias listas (${picked.length})`);
  };

  const toggleCardId = (id: number) => {
    setSelectedCardIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 10) return [...prev.slice(1), id].sort((a, b) => a - b);
      return [...prev, id].sort((a, b) => a - b);
    });
  };

  const handleDpadPress = (dir: DpadDirection) => {
    if (dir === 'left') {
      if (phase === 'playing') {
        setFocusedCardIdx((i) => (i - 1 + selectedCards.length) % selectedCards.length);
      } else {
        setBetPerCard((b) => Math.max(1, b - 1));
      }
    } else if (dir === 'right') {
      if (phase === 'playing') {
        setFocusedCardIdx((i) => (i + 1) % selectedCards.length);
      } else {
        setBetPerCard((b) => Math.min(5, b + 1));
      }
    } else if (dir === 'up') {
      setBallIntervalSec((s) => Math.max(MIN_BALL_SEC, Number((s - 0.3).toFixed(1))));
    } else if (dir === 'down') {
      setBallIntervalSec((s) => Math.min(MAX_BALL_SEC, Number((s + 0.3).toFixed(1))));
    }
  };

  const gamepadActions: GamepadActionButton[] = useMemo(
    () => [
      {
        id: 'draw',
        label: phase === 'playing' ? 'Bola' : 'Jugar',
        icon: <Play className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-[#16b84e]/55 hover:bg-[#16b84e]/85 border-emerald-200/80 text-white'
          : 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
        onPress: phase === 'playing' ? drawNextBall : phase === 'gameover' ? claimBonusRestart : startRound,
      },
      {
        id: 'auto',
        label: autoCall ? 'Pausa' : 'Auto',
        icon: autoCall ? <Pause className="w-4 h-4" /> : <RotateCcw className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-sky-600/55 hover:bg-sky-500/85 border-sky-200/80 text-white'
          : 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white',
        disabled: phase !== 'playing',
        active: autoCall,
        onPress: () => setAutoCall((a) => !a),
      },
      {
        id: 'voice',
        label: voiceEnabled ? 'Voz' : 'Sin Voz',
        icon: voiceEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-purple-600/55 hover:bg-purple-500/85 border-purple-200/80 text-white'
          : 'bg-purple-600 hover:bg-purple-500 border-purple-200 text-white',
        onPress: () => setVoiceEnabled((v) => !v),
      },
      {
        id: 'cards',
        label: 'Cartones',
        icon: <LayoutGrid className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-orange-600/55 hover:bg-orange-500/85 border-orange-200/80 text-white'
          : 'bg-orange-500 hover:bg-orange-400 border-orange-200 text-white',
        onPress: () => setShowCardPicker((s) => !s),
      },
      {
        id: 'bingo',
        label: '¡Bingo!',
        icon: <Sparkles className="w-4 h-4" />,
        colorClass: fullscreen
          ? 'bg-[#ffd62e]/65 hover:bg-[#ffd62e]/95 border-white text-slate-950'
          : 'bg-gradient-to-b from-[#ffd62e] to-amber-400 hover:brightness-110 border-white text-slate-950',
        onPress: claimBingoAction,
      },
    ],
    [phase, autoCall, voiceEnabled, fullscreen, drawNextBall]
  );

  const curLetter = currentBall ? getBallLetter(currentBall) : null;
  const curMeta = curLetter ? LETTER_META[curLetter] : null;
  const recentBalls = drawn.slice(-8).reverse();

  return (
    <div
      className={
        fullscreen
          ? 'w-full h-full flex flex-col justify-between bg-gradient-to-b from-[#2f3542] via-[#1c202a] to-[#0d1016] px-1.5 pt-1.5 pb-0 text-white gap-1.5 overflow-hidden'
          : 'rounded-3xl bg-gradient-to-b from-[#343b49] via-[#1f2430] to-[#0e1118] border-2 border-[#facc15]/65 p-3 sm:p-4 text-white space-y-3 shadow-[0_16px_42px_rgba(0,0,0,0.65)]'
      }
    >
      <div className={fullscreen ? 'flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5 pb-32' : 'space-y-3'}>
      {/* Top Bar: Golden B Coin, Chips, Live Players & Cards Count, Controls & Speed */}
      <div className={`flex flex-wrap items-center justify-between gap-2 ${fullscreen ? 'pr-24' : ''}`}>
        <div className="flex items-center gap-2 flex-wrap">
          <div className="w-9 h-9 rounded-full bg-gradient-to-b from-[#ffe57f] via-[#f5b41e] to-[#c47c07] border-2 border-[#fff3bd] shadow-[0_3px_10px_rgba(245,180,30,0.45)] flex items-center justify-center font-display font-black text-lg text-[#7a4b00] shrink-0">
            B
          </div>
          <div className="px-3 py-1.5 rounded-full bg-gradient-to-b from-[#ffe46b] to-[#efa80d] text-[#3a2200] font-display font-black text-xs sm:text-sm flex items-center gap-1.5 border-2 border-[#fff3c2] shadow-md tabular-nums">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{chips} fichas</span>
          </div>
          <div className="px-2.5 py-1 rounded-full bg-slate-900/80 border border-slate-400/50 text-[10px] sm:text-[11px] font-black text-slate-100 tabular-nums">
            Jugadores: 7 · Cartones: {selectedCardIds.length}
          </div>
          {lastPayout > 0 && (
            <div className="px-2.5 py-1 rounded-full bg-[#4ade80]/25 border border-[#4ade80] text-[11px] font-black text-emerald-200 animate-pulse tabular-nums">
              +{lastPayout}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1a224d]/85 border border-white/20 text-[10px] font-black text-blue-100">
            <span>Ritmo</span>
            <input
              type="range"
              min={MIN_BALL_SEC}
              max={MAX_BALL_SEC}
              step={0.1}
              value={ballIntervalSec}
              onChange={(e) => setBallIntervalSec(Number(e.target.value))}
              aria-label="Velocidad de salida de balotas"
              className="w-20 sm:w-24 accent-[#ffd62e] cursor-pointer"
            />
            <span className="text-[#ffe370] tabular-nums min-w-[44px] text-right">
              {ballIntervalSec.toFixed(1)}s/b
            </span>
          </label>
          <button
            type="button"
            onClick={() => setAutoMark((v) => !v)}
            className={`min-h-[30px] px-2.5 rounded-full text-[10px] font-black cursor-pointer border transition-colors ${
              autoMark
                ? 'bg-[#16b84e] border-emerald-200 text-white shadow'
                : 'bg-amber-500 border-amber-100 text-slate-950 shadow'
            }`}
            title="Cambiar entre marcado automático o manual (al tocar un número se marca en todos tus cartones)"
          >
            {autoMark ? 'Auto-marcar' : 'Manual'}
          </button>
          <button
            type="button"
            onClick={() => setShowMasterBoard((v) => !v)}
            className="min-h-[30px] px-2.5 rounded-full bg-[#1a224d]/80 hover:bg-[#273270] border border-white/25 text-[10px] font-black text-sky-200 inline-flex items-center gap-1 cursor-pointer lg:hidden"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>75</span>
          </button>
        </div>
      </div>

      {/* Status + Action Pill */}
      <div className="rounded-2xl bg-[#111942]/80 border border-white/15 px-3 py-2 flex flex-wrap items-center justify-between gap-2 shadow-inner">
        <p className="font-display font-black text-xs sm:text-sm text-[#ffe370] leading-snug">
          {statusBanner}
        </p>
        <div className="flex items-center gap-2 shrink-0">
          {phase === 'lobby' && (
            <button
              type="button"
              onClick={startRound}
              className="w-[74px] h-[74px] rounded-full bg-gradient-to-b from-[#6ce84c] via-[#1ea82e] to-[#11631c] border-[3px] border-[#fef08a] text-white font-display font-black text-[11px] leading-tight cursor-pointer shadow-[0_6px_18px_rgba(35,156,37,0.6),inset_0_2px_6px_rgba(255,255,255,0.45)] flex flex-col items-center justify-center active:scale-95 transition-transform"
            >
              <span>INICIAR</span>
              <span className="text-[9px] text-[#fef08a] tabular-nums">-{totalBet}</span>
            </button>
          )}
          {phase === 'playing' && (
            <>
              <button
                type="button"
                onClick={() => setAutoCall((a) => !a)}
                className={`min-h-[36px] px-3.5 rounded-full border-2 font-display font-black text-xs inline-flex items-center gap-1 cursor-pointer shadow ${
                  autoCall
                    ? 'bg-sky-600 hover:bg-sky-500 border-sky-200 text-white'
                    : 'bg-emerald-500 hover:bg-emerald-400 border-emerald-100 text-slate-950'
                }`}
              >
                {autoCall ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                <span>{autoCall ? 'Pausa' : 'Reanudar'}</span>
              </button>
              <button
                type="button"
                onClick={drawNextBall}
                disabled={isSpinning}
                className="min-h-[36px] px-4 rounded-full bg-gradient-to-b from-[#ffe46b] to-[#f0a50a] border-2 border-white text-[#3a2200] font-display font-black text-xs cursor-pointer disabled:opacity-50 shadow"
              >
                Sacar bola
              </button>
            </>
          )}
          {(phase === 'won' || phase === 'gameover') && (
            <button
              type="button"
              onClick={phase === 'gameover' ? claimBonusRestart : startRound}
              className="min-h-[36px] px-4 rounded-full bg-gradient-to-b from-[#ffe46b] to-[#f0a50a] border-2 border-white text-[#3a2200] font-display font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{phase === 'gameover' ? 'Bono 100 fichas' : 'Nueva ronda'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Lobby Configurator */}
      {phase === 'lobby' && (
        <div className="rounded-2xl bg-[#10173d]/75 border border-white/15 p-2.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="px-2 py-0.5 rounded-lg bg-[#ffd62e]/20 border border-[#ffd62e]/60 text-[11px] font-black text-[#fef08a]">
              Cartones: {selectedCardIds.length}/10
            </span>
            {[1, 2, 3, 4, 5, 6, 8, 10].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setCardCount(cnt)}
                className={`min-w-[30px] h-8 px-1.5 rounded-full font-black text-xs cursor-pointer border transition-transform ${
                  selectedCardIds.length === cnt
                    ? 'bg-[#ffd62e] text-slate-950 border-white shadow scale-105'
                    : 'bg-slate-800/90 text-slate-100 border-slate-500/50 hover:border-white/70'
                }`}
              >
                {cnt}
              </button>
            ))}
            <button
              type="button"
              onClick={randomizeCards}
              className="min-h-[28px] px-2.5 rounded-full bg-[#1c265a] hover:bg-[#2a387d] border border-emerald-300/40 text-[10px] font-bold text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              <span>Azar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCardPicker(true)}
              className="min-h-[28px] px-2.5 rounded-full bg-[#1c265a] hover:bg-[#2a387d] border border-[#ffd62e]/50 text-[10px] font-bold text-[#ffd62e] inline-flex items-center gap-1 cursor-pointer"
            >
              <LayoutGrid className="w-3 h-3" />
              <span>100 tablas</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black text-blue-100">Apuesta:</span>
            {[1, 2, 3, 4, 5].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBetPerCard(b)}
                className={`w-7 h-7 rounded-full font-black text-xs cursor-pointer border tabular-nums ${
                  betPerCard === b
                    ? 'bg-[#48c437] text-white border-[#c8ffbe]'
                    : 'bg-[#1c265a] text-blue-100 border-white/20'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Missing-1 Alert */}
      {phase === 'playing' && hasMissingOne && (
        <div className="px-3 py-1 rounded-full bg-[#d94646]/90 border-2 border-[#ffe370] text-white text-center text-xs font-black animate-pulse shadow-lg">
          ¡ATENCIÓN! ¡TE FALTA SOLO 1 NÚMERO!
        </div>
      )}

      {/* 3-Column Arcade Bingo Stage matching Reference: Left (Balls + Master Board) | Center (Cream Playable Cards) | Right (Other Players Mini-Cards) */}
      <div className="grid grid-cols-1 lg:grid-cols-[175px_1fr_148px] gap-3 items-start">
        {/* LEFT COLUMN: Big Glossy Current Ball + 3 Recent Balls + Remaining + Master 75 Board */}
        <div className="flex lg:flex-col items-center gap-2.5">
          {/* Big Glossy Current Ball */}
          <div className="flex flex-col items-center gap-2 shrink-0">
            <div className="relative w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-gradient-to-b from-[#ff7a6e] via-[#de372d] to-[#981812] p-1.5 shadow-[0_6px_22px_rgba(230,57,46,0.55),inset_0_3px_6px_rgba(255,255,255,0.45)] flex items-center justify-center">
              {isSpinning && (
                <div className="absolute inset-0 rounded-full border-4 border-dashed border-[#ffe370] animate-spin" />
              )}
              <div className="w-full h-full rounded-full bg-gradient-to-b from-[#fffdf7] to-[#efe7d8] border-[3px] border-[#c42920] flex flex-col items-center justify-center shadow-inner overflow-hidden">
                {isSpinning ? (
                  <>
                    <span className="text-[10px] font-display font-black text-amber-600 leading-none animate-pulse">
                      {getBallLetter(spinPreviewNum)}
                    </span>
                    <span className="text-2xl sm:text-3xl font-display font-black text-slate-900 leading-none tabular-nums blur-[0.5px]">
                      {spinPreviewNum}
                    </span>
                  </>
                ) : currentBall ? (
                  <>
                    <span className="text-[11px] font-display font-black text-[#c42920] leading-none">
                      {curLetter}
                    </span>
                    <span className="text-2xl sm:text-3xl font-display font-black text-[#2b180e] leading-none tabular-nums">
                      {currentBall}
                    </span>
                  </>
                ) : (
                  <span className="font-display font-black text-xs text-[#981812] text-center leading-tight">
                    BINGO
                    <br />
                    75
                  </span>
                )}
              </div>
              <div className="absolute top-1.5 left-3 w-5 h-2 rounded-full bg-white/50 -rotate-12 pointer-events-none" />
            </div>

            {/* 3 Small Glossy Recent Balls */}
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((slotIdx) => {
                const n = recentBalls[slotIdx + 1];
                const ringGrads = [
                  'from-[#ffe05c] via-[#e69f0f] to-[#a96b00]',
                  'from-[#cf8cf5] via-[#983ec9] to-[#631c8c]',
                  'from-[#62cbff] via-[#1c85d6] to-[#0c4d8f]',
                ];
                return (
                  <div
                    key={slotIdx}
                    className={`w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-gradient-to-b ${ringGrads[slotIdx]} p-0.5 shadow-md flex items-center justify-center`}
                  >
                    <div className="w-full h-full rounded-full bg-[#fffaf0] flex flex-col items-center justify-center">
                      {n ? (
                        <>
                          <span className="text-[8px] font-black leading-none text-slate-700">
                            {getBallLetter(n)}
                          </span>
                          <span className="text-xs font-display font-black leading-none text-[#2b180e] tabular-nums">
                            {n}
                          </span>
                        </>
                      ) : (
                        <span className="text-[9px] font-bold text-slate-400">–</span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <span className="px-2.5 py-0.5 rounded-full bg-[#0d1233]/85 border border-white/20 text-[11px] font-display font-black text-white tabular-nums">
              {75 - drawn.length} bolas restan
            </span>
          </div>

          {/* Official Compact 75-Number Master Board (always visible on lg+, toggleable on mobile) */}
          <div className={`${showMasterBoard ? 'block' : 'hidden'} lg:block w-full rounded-2xl bg-[#0d1330]/95 border-2 border-white/75 p-1.5 shadow-lg`}>
            <div className="grid grid-cols-5 gap-0.5 mb-1">
              {LETTERS.map((l) => {
                const bgMap: Record<BingoLetter, string> = {
                  B: 'bg-[#e35d52]',
                  I: 'bg-[#f4be37]',
                  N: 'bg-[#7ccf48]',
                  G: 'bg-[#36b99f]',
                  O: 'bg-[#b372d9]',
                };
                return (
                  <div
                    key={l}
                    className={`h-5 rounded font-display font-black text-[11px] text-white flex items-center justify-center drop-shadow ${bgMap[l]}`}
                  >
                    {l}
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-5 gap-0.5">
              {Array.from({ length: 15 }, (_, rowIdx) =>
                LETTERS.map((letter) => {
                  const num = LETTER_META[letter].range[0] + rowIdx;
                  const called = drawnSet.has(num);
                  const latest = currentBall === num;
                  return (
                    <span
                      key={num}
                      className={`h-4 rounded text-[9px] font-black flex items-center justify-center tabular-nums ${
                        latest
                          ? 'bg-[#ffe35b] text-slate-950 ring-1 ring-white'
                          : called
                            ? 'bg-white text-[#121942]'
                            : 'text-slate-400/75'
                      }`}
                    >
                      {num}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* CENTER COLUMN: Compact Responsive Playable Cards (up to 10 visible at once, auto-sorted by closest win) */}
        <div className="space-y-2 min-w-0">
          {selectedCards.length >= 3 && (
            <div className="flex flex-wrap items-center justify-between gap-2 px-2 py-1 rounded-xl bg-[#0e1538]/80 border border-white/15 text-[10px]">
              <span className="font-bold text-blue-100">
                Vista compacta: {selectedCards.length} tablas en pantalla
              </span>
              <button
                type="button"
                onClick={() => setAutoSortBest((v) => !v)}
                className={`px-2 py-0.5 rounded-full font-black cursor-pointer border ${
                  autoSortBest
                    ? 'bg-[#16b84e] border-emerald-200 text-white'
                    : 'bg-slate-800 border-white/20 text-slate-200'
                }`}
              >
                {autoSortBest ? 'Orden: más cerca primero' : 'Orden: numérico'}
              </button>
            </div>
          )}

          {!autoMark && phase === 'playing' && (
            <div className="px-2.5 py-1 rounded-xl bg-amber-500/20 border border-amber-300/60 text-[10px] font-bold text-amber-100">
              Modo manual activo: toca cualquier número que ya salió para marcarlo en todos tus cartones a la vez.
            </div>
          )}

          <div
            className={`max-h-[430px] overflow-y-auto pr-1 grid gap-2 ${
              selectedCards.length === 1
                ? 'grid-cols-1 max-w-xs mx-auto w-full'
                : selectedCards.length === 2
                  ? 'grid-cols-2 max-w-xl mx-auto w-full'
                  : selectedCards.length <= 4
                    ? 'grid-cols-2 md:grid-cols-3 lg:grid-cols-4'
                    : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4'
            }`}
          >
            {selectedCards
              .map((card, idx) => {
                const ev = evaluations[idx];
                const hits = card.grid.reduce(
                  (acc, row) => acc + row.filter((n) => n === null || effectiveMarkedSet.has(n)).length,
                  0
                );
                const priority =
                  (ev.full ? 1000 : 0) +
                  (ev.line ? 400 : 0) +
                  (ev.corners ? 250 : 0) +
                  (ev.missingOne ? 120 : 0) +
                  hits;
                return { card, idx, ev, hits, priority };
              })
              .sort((a, b) => (autoSortBest && phase === 'playing' ? b.priority - a.priority : a.idx - b.idx))
              .map(({ card, idx, ev, hits }) => {
                const isFocused = idx === focusedCardIdx;
                const isDense = selectedCards.length >= 3;
                const isUltraDense = selectedCards.length >= 5;
                const colHeaders: Record<BingoLetter, string> = {
                  B: 'from-[#f2786d] to-[#cc4338]',
                  I: 'from-[#ffdc63] to-[#e09d12]',
                  N: 'from-[#a0e65c] to-[#4fa827]',
                  G: 'from-[#5ad9be] to-[#1e917d]',
                  O: 'from-[#cf92ec] to-[#8f44b8]',
                };
                const dabRings = [
                  'bg-gradient-to-b from-[#ff7a6b] to-[#c92820] border-[#ffd3ce] text-white',
                  'bg-gradient-to-b from-[#ffe259] to-[#d99109] border-[#fff4bf] text-[#3a2200]',
                  'bg-gradient-to-b from-[#89ee4c] to-[#32991e] border-[#dcffd0] text-white',
                  'bg-gradient-to-b from-[#54c8ff] to-[#1d75c9] border-[#cfefff] text-white',
                  'bg-gradient-to-b from-[#da88ff] to-[#8b30bd] border-[#f4d8ff] text-white',
                ];
                return (
                  <div
                    key={card.id}
                    className={`rounded-2xl bg-white ${isUltraDense ? 'p-1' : 'p-1.5'} shadow-md border-2 transition-all ${
                      ev.full
                        ? 'border-[#ffd62e] ring-2 ring-[#ffd62e]'
                        : ev.line || ev.corners
                          ? 'border-[#4ade80] ring-2 ring-[#4ade80]/60'
                          : ev.missingOne
                            ? 'border-amber-400 ring-1 ring-amber-300'
                            : isFocused
                              ? 'border-[#ff9c42]'
                              : 'border-[#e85d52]'
                    }`}
                  >
                    <div className="flex items-center justify-between px-0.5 mb-0.5 gap-1">
                      <span className={`${isUltraDense ? 'text-[9px]' : 'text-[10px]'} font-display font-black text-[#472c18] tabular-nums`}>
                        {card.label} · {hits}/25
                      </span>
                      <div className="flex items-center gap-0.5">
                        {ev.full && (
                          <span className="px-1 py-px rounded bg-[#ffd62e] text-slate-950 text-[7.5px] font-black">
                            BINGO
                          </span>
                        )}
                        {!ev.full && ev.line && (
                          <span className="px-1 py-px rounded bg-[#16b84e] text-white text-[7.5px] font-black">
                            LÍNEA
                          </span>
                        )}
                        {!ev.full && ev.corners && (
                          <span className="px-1 py-px rounded bg-sky-500 text-white text-[7.5px] font-black">
                            4E
                          </span>
                        )}
                        {!ev.full && ev.missingOne && (
                          <span className="px-1 py-px rounded bg-amber-500 text-slate-950 text-[7.5px] font-black">
                            -1
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Compact Colorful B I N G O Header */}
                    <div className={`grid grid-cols-5 ${isDense ? 'gap-0.5 mb-0.5' : 'gap-1 mb-1'}`}>
                      {LETTERS.map((l) => (
                        <div
                          key={l}
                          className={`${isUltraDense ? 'h-4 text-[10px] rounded' : isDense ? 'h-5 text-xs rounded-md' : 'h-7 text-sm rounded-lg'} bg-gradient-to-b ${colHeaders[l]} text-white font-display font-black flex items-center justify-center shadow-inner`}
                        >
                          {l}
                        </div>
                      ))}
                    </div>

                    {/* Compact 5x5 Cream Grid */}
                    <div className={`grid grid-cols-5 ${isDense ? 'gap-0.5' : 'gap-1'}`}>
                      {card.grid.map((row, r) =>
                        row.map((num, c) => {
                          const isFree = num === null;
                          const marked = isFree || effectiveMarkedSet.has(num);
                          const calledPending = !autoMark && num !== null && drawnSet.has(num) && !marked;
                          const isLatest = num !== null && num === currentBall;
                          return (
                            <button
                              key={`${r}-${c}`}
                              type="button"
                              disabled={isFree || autoMark || phase !== 'playing'}
                              onClick={() => {
                                if (num !== null) handleManualMarkNumber(num);
                              }}
                              className={`aspect-square ${isUltraDense ? 'rounded-[4px]' : 'rounded-md'} bg-gradient-to-b from-[#f3e7c9] to-[#dfcea6] border flex items-center justify-center relative ${
                                calledPending
                                  ? 'border-amber-500 ring-2 ring-amber-400/90 animate-pulse cursor-pointer'
                                  : isLatest
                                    ? 'border-[#cfbc90] ring-1 ring-[#ffe35b]'
                                    : 'border-[#cfbc90]'
                              } ${!autoMark && !isFree && phase === 'playing' ? 'cursor-pointer active:scale-95' : 'cursor-default'}`}
                            >
                              {isFree ? (
                                <span className={`w-[82%] h-[82%] rounded-full bg-gradient-to-b from-[#9ef55a] to-[#3ca621] border border-[#e2ffd1] flex items-center justify-center text-white font-black ${isUltraDense ? 'text-[7px]' : 'text-[9px]'}`}>
                                  ★
                                </span>
                              ) : marked ? (
                                <span
                                  className={`w-[88%] h-[88%] rounded-full border flex items-center justify-center font-display font-black tabular-nums ${
                                    isUltraDense ? 'text-[8.5px] sm:text-[10px]' : isDense ? 'text-[10px] sm:text-xs' : 'text-xs sm:text-sm'
                                  } ${dabRings[c % dabRings.length]} ${isLatest ? 'scale-110 animate-pulse' : ''}`}
                                >
                                  {num}
                                </span>
                              ) : (
                                <span className={`font-display font-black text-[#2d1a0d] tabular-nums ${isUltraDense ? 'text-[8.5px] sm:text-[10px]' : isDense ? 'text-[10px] sm:text-xs' : 'text-xs sm:text-sm'}`}>
                                  {num}
                                </span>
                              )}
                            </button>
                          );
                        })
                      )}
                    </div>
                  </div>
                );
              })}
          </div>
        </div>

        {/* RIGHT COLUMN: "Otros jugadores" Mini-Cards Strip */}
        <div className="hidden lg:flex flex-col gap-1.5 rounded-2xl bg-[#111842]/80 border-2 border-white/25 p-2 shadow-lg">
          <p className="font-display font-black text-[11px] uppercase tracking-wide text-center text-white drop-shadow">
            Otros jugadores
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {['Mateo', 'Sofía', 'Andrés', 'Valentina', 'Camila', 'Diego'].map((name, pIdx) => {
              const isYouSlot = pIdx === 4;
              const fillRatio = Math.min(24, Math.floor((drawn.length / 75) * (17 + (pIdx % 5) * 2)));
              return (
                <div
                  key={name}
                  className="rounded-lg bg-white p-1 border border-slate-300 shadow-xs"
                  title={isYouSlot ? 'Tu cartón' : name}
                >
                  <div className="grid grid-cols-5 gap-px mb-0.5">
                    {['#e35d52', '#f4be37', '#7ccf48', '#36b99f', '#b372d9'].map((col, ci) => (
                      <div key={ci} className="h-1.5 rounded-[1px]" style={{ backgroundColor: col }} />
                    ))}
                  </div>
                  {isYouSlot ? (
                    <div className="h-11 rounded bg-gradient-to-br from-[#fde047] via-[#f472b6] to-[#60a5fa] flex items-center justify-center font-display font-black text-[9px] text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.65)]">
                      ¡TUYO!
                    </div>
                  ) : (
                    <div className="grid grid-cols-5 gap-px">
                      {Array.from({ length: 25 }, (_, cellIdx) => {
                        const hashed = ((cellIdx * 7 + pIdx * 13 + 3) % 25);
                        const lit = cellIdx === 12 || hashed < fillRatio;
                        return (
                          <div
                            key={cellIdx}
                            className={`h-2 rounded-[1px] ${lit ? 'bg-[#e89ec0]' : 'bg-[#eadfbc]'}`}
                          />
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Compact Positive-Only Chat de mesa */}
      <div className="rounded-2xl bg-[#111942]/80 border border-white/15 p-2 space-y-1.5">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-1.5 text-[10px] font-black text-sky-200 uppercase tracking-wide">
            <MessageCircle className="w-3.5 h-3.5 text-[#ffe370]" />
            <span>Chat de mesa</span>
          </div>
          <div className="flex items-center gap-1 flex-wrap">
            {BINGO_QUICK_CHAT.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => sendChatMessage(phrase)}
                className="px-2 py-0.5 rounded-full bg-[#1c265a] hover:bg-[#2a387d] border border-white/15 text-[10px] font-bold text-blue-100 cursor-pointer"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>
        <div className="max-h-16 overflow-y-auto space-y-0.5 pr-1">
          {chatMessages.map((m) => (
            <p key={m.id} className="text-[11px] leading-snug text-blue-100">
              <span className="font-black text-[#ffe370]">{m.sender}: </span>
              <span>{m.text}</span>
            </p>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendChatMessage();
          }}
          className="flex items-center gap-1.5"
        >
          <input
            type="text"
            value={chatInput}
            onChange={(e) => setChatInput(e.target.value)}
            maxLength={90}
            placeholder="Escribe un saludo o ánimo positivo..."
            className="flex-1 min-h-[32px] px-3 rounded-full bg-[#0d1233] border border-white/20 text-[11px] text-white placeholder:text-slate-400 focus:outline-none focus:border-[#ffe370]"
          />
          <button
            type="submit"
            aria-label="Enviar mensaje al chat de mesa"
            className="min-h-[32px] px-3 rounded-full bg-[#16b84e] hover:bg-[#1ed45b] text-white text-[11px] font-black inline-flex items-center gap-1 cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span className="hidden sm:inline">Enviar</span>
          </button>
        </form>
      </div>

      {/* Game Over / Win Overlay Banner */}
      {phase === 'gameover' && (
        <div className="rounded-2xl bg-slate-950/95 border-2 border-[#ffd62e] p-5 text-center space-y-2.5">
          <Trophy className="w-10 h-10 text-[#ffd62e] mx-auto" />
          <h3 className="font-display text-2xl font-black text-[#ffd62e]">GAME OVER · 0 FICHAS</h3>
          <p className="text-xs text-slate-300">
            Se agotaron tus fichas de apuesta. Reclama tu bono gratuito de 100 fichas para seguir jugando.
          </p>
          <button
            type="button"
            onClick={claimBonusRestart}
            className="min-h-[44px] px-6 py-2.5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-display font-black text-sm cursor-pointer"
          >
            Reclamar bono de 100 fichas
          </button>
        </div>
      )}

      </div>

      {/* 100-Card Selector Modal */}
      {showCardPicker && (
        <div className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-xs flex items-center justify-center p-3">
          <div className="w-full max-w-2xl max-h-[82vh] rounded-3xl bg-[#0f172a] border-2 border-[#ffd62e]/60 p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-base text-[#ffd62e]">
                  Los 100 cartones oficiales de Bingo La Cruz
                </h3>
                <p className="text-[11px] text-slate-300">
                  Seleccionadas: {selectedCardIds.length} / 10 ({selectedCardIds.map((id) => `#${String(id).padStart(3, '0')}`).join(', ')})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowCardPicker(false)}
                className="w-9 h-9 rounded-xl bg-slate-800 hover:bg-slate-700 text-white flex items-center justify-center cursor-pointer"
                aria-label="Cerrar selector"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-5 sm:grid-cols-10 gap-1.5 overflow-y-auto pr-1">
              {allCards.map((card) => {
                const picked = selectedCardIds.includes(card.id);
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => toggleCardId(card.id)}
                    className={`min-h-[38px] rounded-xl font-black text-xs border cursor-pointer tabular-nums transition-all ${
                      picked
                        ? 'bg-[#16b84e] border-white text-white scale-105'
                        : 'bg-slate-900 border-white/15 text-slate-300 hover:border-[#ffd62e]/60'
                    }`}
                  >
                    {card.label}
                  </button>
                );
              })}
            </div>
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                onClick={randomizeCards}
                className="min-h-[40px] px-4 rounded-xl bg-slate-800 hover:bg-slate-700 text-emerald-300 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Shuffle className="w-3.5 h-3.5" />
                <span>Escoger al azar</span>
              </button>
              <button
                type="button"
                onClick={() => setShowCardPicker(false)}
                className="min-h-[40px] px-5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-black text-xs cursor-pointer"
              >
                Listo
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        fullscreen={fullscreen}
        paused={phase === 'playing' && !autoCall}
        centerLabel={
          phase === 'playing' && !autoCall
            ? 'EN PAUSA'
            : `${chips} FICHAS · ${selectedCards.length} CART.`
        }
        onStart={() => {
          if (phase === 'playing') {
            setAutoCall(true);
          } else if (phase === 'gameover') {
            claimBonusRestart();
          } else {
            startRound();
          }
        }}
        onPause={() => {
          if (phase === 'playing') {
            setAutoCall((v) => !v);
          }
        }}
        dpadLabels={{
          up: 'Más rápido',
          down: 'Más lento',
          left: phase === 'playing' ? 'Cartón anterior' : 'Bajar apuesta',
          right: phase === 'playing' ? 'Siguiente cartón' : 'Subir apuesta',
        }}
        onDirectionPress={handleDpadPress}
        actions={gamepadActions}
      />
    </div>
  );
};
