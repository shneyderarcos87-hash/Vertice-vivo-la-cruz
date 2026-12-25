import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Grid3X3,
  LayoutGrid,
  Pause,
  Play,
  RotateCcw,
  Shuffle,
  Sparkles,
  Trophy,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { DpadDirection, GamepadActionButton, RetroGamepad } from './RetroGamepad';

interface BingoGameProps {
  onMatchFinish: (result: 'win' | 'loss' | 'draw', score: number) => void;
  fullscreen?: boolean;
  muted?: boolean;
}

type BingoLetter = 'B' | 'I' | 'N' | 'G' | 'O';
type SpeedKey = 'slow' | 'normal' | 'fast';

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

const SPEED_MS: Record<SpeedKey, number> = {
  slow: 4200,
  normal: 2900,
  fast: 1800,
};

const SPEED_LABELS: Record<SpeedKey, string> = {
  slow: 'Lento',
  normal: 'Normal',
  fast: 'Rápido',
};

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
  const [autoCall, setAutoCall] = useState(true);
  const [speed, setSpeed] = useState<SpeedKey>('normal');
  const [voiceEnabled, setVoiceEnabled] = useState(true);
  const [showMasterBoard, setShowMasterBoard] = useState(false);
  const [showCardPicker, setShowCardPicker] = useState(false);
  const [statusBanner, setStatusBanner] = useState('Elige de 1 a 6 cartones y empieza el sorteo');
  const [claimedLine, setClaimedLine] = useState<Record<number, boolean>>({});
  const [claimedCorners, setClaimedCorners] = useState<Record<number, boolean>>({});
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
        utter.rate = speed === 'fast' ? 1.15 : speed === 'slow' ? 0.88 : 1.0;
        utter.pitch = 1.05;
        utter.volume = 1.0;
        window.speechSynthesis.speak(utter);
      } catch {
        // ignore speech errors
      }
    },
    [muted, voiceEnabled, speed]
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
  const currentBall = drawn.length > 0 ? drawn[drawn.length - 1] : null;
  const totalBet = selectedCardIds.length * betPerCard;

  const evaluations = useMemo(
    () => selectedCards.map((c) => evaluateCard(c, drawnSet)),
    [selectedCards, drawnSet]
  );

  const hasMissingOne = evaluations.some((ev) => ev.missingOne && !ev.full);
  const hasFullBingo = evaluations.some((ev) => ev.full);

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
    spinTimeoutRef.current = window.setTimeout(() => {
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
        setStatusBanner(`¡BINGO! ¡Cartón lleno! +${newBonus} fichas`);
        speakSpanish('¡Bingo! ¡Cartón lleno! ¡Felicitaciones!');
        setPhase('won');
        onMatchFinish('win', Math.max(200, newBonus + totalBet * 5));
        return;
      }

      if (lineJustHit) {
        setStatusBanner(`¡Línea completada! +${newBonus} fichas`);
        speakSpanish('¡Línea!');
      } else if (cornerJustHit) {
        setStatusBanner(`¡Cuatro esquinas! +${newBonus} fichas`);
        speakSpanish('¡Cuatro esquinas!');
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
    }, SPEED_MS[speed]);
    return () => {
      if (drawTimerRef.current) {
        window.clearInterval(drawTimerRef.current);
        drawTimerRef.current = null;
      }
    };
  }, [phase, autoCall, speed, drawNextBall]);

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
      speakSpanish('¡Bingo confirmado! ¡Ganaste el premio mayor!', true);
      setStatusBanner(`¡BINGO! +${bonus} fichas extra`);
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
    const safe = Math.max(1, Math.min(6, count));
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
    setStatusBanner(`Cartones aleatorios listos (${picked.map((id) => `#${String(id).padStart(3, '0')}`).join(', ')})`);
  };

  const toggleCardId = (id: number) => {
    setSelectedCardIds((prev) => {
      if (prev.includes(id)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== id);
      }
      if (prev.length >= 6) return [...prev.slice(1), id].sort((a, b) => a - b);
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
      setSpeed((s) => (s === 'slow' ? 'normal' : s === 'normal' ? 'fast' : 'fast'));
    } else if (dir === 'down') {
      setSpeed((s) => (s === 'fast' ? 'normal' : s === 'normal' ? 'slow' : 'slow'));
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
          ? 'w-full h-full flex flex-col justify-between bg-gradient-to-b from-[#0b2316] via-[#0a181f] to-[#06090f] p-2 pb-[154px] text-white gap-2 overflow-y-auto'
          : 'rounded-3xl bg-gradient-to-b from-[#0b2316] via-[#0a181f] to-[#06090f] border border-[#ffd62e]/35 p-3.5 sm:p-5 text-white space-y-3.5 shadow-xl'
      }
    >
      {/* Top Chips & Controls Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="px-3 py-1.5 rounded-2xl bg-[#ffd62e] text-slate-950 font-display font-black text-sm flex items-center gap-1.5 shadow-md tabular-nums">
            <Sparkles className="w-4 h-4" />
            <span>{chips} fichas</span>
          </div>
          <div className="px-2.5 py-1.5 rounded-2xl bg-black/45 border border-white/15 text-[11px] font-bold text-emerald-300 tabular-nums">
            Balotas: {drawn.length} / 75
          </div>
          {lastPayout > 0 && (
            <div className="px-2.5 py-1.5 rounded-2xl bg-[#16b84e]/25 border border-[#16b84e] text-[11px] font-black text-emerald-200 animate-pulse tabular-nums">
              +{lastPayout} fichas
            </div>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          {(['slow', 'normal', 'fast'] as SpeedKey[]).map((sk) => (
            <button
              key={sk}
              type="button"
              onClick={() => setSpeed(sk)}
              className={`min-h-[30px] px-2.5 rounded-xl text-[10px] font-black cursor-pointer border transition-colors ${
                speed === sk
                  ? 'bg-[#ffd62e] border-[#ffd62e] text-slate-950'
                  : 'bg-black/40 border-white/15 text-slate-300 hover:border-white/40'
              }`}
            >
              {SPEED_LABELS[sk]}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setShowMasterBoard((v) => !v)}
            className="min-h-[30px] px-2.5 rounded-xl bg-black/45 hover:bg-black/70 border border-white/20 text-[10px] font-black text-sky-300 inline-flex items-center gap-1 cursor-pointer"
          >
            <Grid3X3 className="w-3.5 h-3.5" />
            <span>Tablero 75</span>
          </button>
        </div>
      </div>

      {/* Tombola / Balotera Drum + Current Ball + Recent Strip */}
      <div className="rounded-2xl bg-black/45 border border-[#ffd62e]/30 p-3 flex flex-col sm:flex-row items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          {/* Spinning Balotera Visual */}
          <div className="relative w-16 h-16 sm:w-20 sm:h-20 rounded-full bg-gradient-to-br from-slate-800 via-slate-900 to-black border-4 border-[#ffd62e]/80 flex items-center justify-center shadow-[0_0_24px_rgba(255,214,46,0.28)] shrink-0 overflow-hidden">
            {isSpinning && (
              <div className="absolute inset-1 rounded-full border-2 border-dashed border-[#ffd62e] animate-spin" />
            )}
            {currentBall && curMeta ? (
              <div
                className={`w-12 h-12 sm:w-16 sm:h-16 rounded-full bg-gradient-to-b ${curMeta.bg} border-2 ${curMeta.ring} flex flex-col items-center justify-center shadow-inner ${
                  isSpinning ? 'scale-75 opacity-60' : 'scale-100'
                } transition-transform duration-150`}
              >
                <span className="text-[10px] sm:text-xs font-display font-black leading-none text-white/95">
                  {curLetter}
                </span>
                <span className="text-xl sm:text-2xl font-display font-black leading-none text-white tabular-nums drop-shadow">
                  {currentBall}
                </span>
              </div>
            ) : (
              <span className="font-display font-black text-xs text-[#ffd62e] text-center leading-tight">
                BINGO
                <br />
                75
              </span>
            )}
          </div>

          <div className="space-y-1">
            <p className="font-display font-black text-sm sm:text-base text-[#ffd62e] leading-snug">
              {statusBanner}
            </p>
            <div className="flex items-center gap-1.5 flex-wrap">
              {recentBalls.length === 0 ? (
                <span className="text-[11px] text-slate-400">
                  Voz en español lista · Sin números repetidos
                </span>
              ) : (
                recentBalls.map((n, idx) => {
                  const l = getBallLetter(n);
                  return (
                    <span
                      key={`${n}-${idx}`}
                      className={`px-2 py-0.5 rounded-full text-[11px] font-black tabular-nums border ${
                        idx === 0
                          ? 'bg-[#ffd62e] text-slate-950 border-white scale-105'
                          : 'bg-slate-800/90 text-slate-100 border-white/20'
                      }`}
                    >
                      {l}-{n}
                    </span>
                  );
                })
              )}
            </div>
          </div>
        </div>

        {/* Action Button */}
        <div className="flex items-center gap-2 shrink-0">
          {phase === 'lobby' && (
            <button
              type="button"
              onClick={startRound}
              className="min-h-[42px] px-5 rounded-xl bg-[#16b84e] hover:bg-[#1ed45b] text-white font-display font-black text-sm cursor-pointer shadow-md"
            >
              Iniciar · -{totalBet} fichas
            </button>
          )}
          {phase === 'playing' && (
            <button
              type="button"
              onClick={drawNextBall}
              disabled={isSpinning}
              className="min-h-[40px] px-4 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-display font-black text-xs cursor-pointer disabled:opacity-50"
            >
              Sacar bola
            </button>
          )}
          {(phase === 'won' || phase === 'gameover') && (
            <button
              type="button"
              onClick={phase === 'gameover' ? claimBonusRestart : startRound}
              className="min-h-[42px] px-5 rounded-xl bg-[#ffd62e] hover:bg-amber-400 text-slate-950 font-display font-black text-xs inline-flex items-center gap-1.5 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{phase === 'gameover' ? 'Bono 100 fichas' : 'Nueva ronda'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Lobby Configurator (1 to 6 cards, bet 1-5 chips/card, pick from 100 cards) */}
      {phase === 'lobby' && (
        <div className="rounded-2xl bg-black/35 border border-white/15 p-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1.5 flex-wrap">
            <span className="text-[11px] font-black text-slate-300 mr-1">Cartones (1–6):</span>
            {[1, 2, 3, 4, 5, 6].map((cnt) => (
              <button
                key={cnt}
                type="button"
                onClick={() => setCardCount(cnt)}
                className={`w-8 h-8 rounded-lg font-black text-xs cursor-pointer border ${
                  selectedCardIds.length === cnt
                    ? 'bg-[#ffd62e] text-slate-950 border-white'
                    : 'bg-slate-900 text-slate-200 border-white/20 hover:border-white/50'
                }`}
              >
                {cnt}
              </button>
            ))}
            <button
              type="button"
              onClick={randomizeCards}
              className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/20 text-[10px] font-bold text-emerald-300 inline-flex items-center gap-1 cursor-pointer"
            >
              <Shuffle className="w-3 h-3" />
              <span>Azar</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCardPicker(true)}
              className="min-h-[32px] px-2.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-[#ffd62e]/40 text-[10px] font-bold text-[#ffd62e] inline-flex items-center gap-1 cursor-pointer"
            >
              <LayoutGrid className="w-3 h-3" />
              <span>Elegir de los 100</span>
            </button>
          </div>

          <div className="flex items-center gap-1.5">
            <span className="text-[11px] font-black text-slate-300">Apuesta/cartón:</span>
            {[1, 2, 3, 4, 5].map((b) => (
              <button
                key={b}
                type="button"
                onClick={() => setBetPerCard(b)}
                className={`w-8 h-8 rounded-lg font-black text-xs cursor-pointer border tabular-nums ${
                  betPerCard === b
                    ? 'bg-[#16b84e] text-white border-emerald-200'
                    : 'bg-slate-900 text-slate-300 border-white/20'
                }`}
              >
                {b}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Collapsible 5x15 Master Caller Board */}
      {showMasterBoard && (
        <div className="rounded-2xl bg-slate-950/90 border border-sky-400/40 p-2.5 space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-black text-sky-300">
            <span>Tablero oficial de sorteo (75 números únicos)</span>
            <button
              type="button"
              onClick={() => setShowMasterBoard(false)}
              className="text-slate-400 hover:text-white cursor-pointer"
              aria-label="Cerrar tablero"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {LETTERS.map((letter) => {
            const [start, end] = LETTER_META[letter].range;
            return (
              <div key={letter} className="grid grid-cols-[24px_repeat(15,minmax(0,1fr))] gap-0.5 items-center">
                <span className={`font-display font-black text-xs ${LETTER_META[letter].text}`}>{letter}</span>
                {Array.from({ length: end - start + 1 }, (_, i) => start + i).map((num) => {
                  const called = drawnSet.has(num);
                  const latest = currentBall === num;
                  return (
                    <span
                      key={num}
                      className={`h-6 rounded text-[10px] font-black flex items-center justify-center tabular-nums ${
                        latest
                          ? 'bg-[#ffd62e] text-slate-950 ring-1 ring-white'
                          : called
                            ? 'bg-[#16b84e] text-white'
                            : 'bg-slate-900 text-slate-500'
                      }`}
                    >
                      {num}
                    </span>
                  );
                })}
              </div>
            );
          })}
        </div>
      )}

      {/* Missing-1 Alert */}
      {phase === 'playing' && hasMissingOne && (
        <div className="px-3 py-1.5 rounded-xl bg-amber-500/25 border border-[#ffd62e] text-[#ffd62e] text-center text-xs font-black animate-pulse">
          ¡ATENCIÓN! ¡TE FALTA SOLO 1 NÚMERO EN UNO DE TUS CARTONES!
        </div>
      )}

      {/* Playable Auto-Marked Bingo Cards Grid (1–6 cards) */}
      <div
        className={`grid gap-2.5 ${
          selectedCards.length === 1
            ? 'grid-cols-1 max-w-xs mx-auto'
            : selectedCards.length === 2
              ? 'grid-cols-1 sm:grid-cols-2'
              : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
        }`}
      >
        {selectedCards.map((card, idx) => {
          const ev = evaluations[idx];
          const isFocused = idx === focusedCardIdx;
          return (
            <div
              key={card.id}
              className={`rounded-2xl bg-slate-950/85 border-2 p-2.5 transition-all ${
                ev.full
                  ? 'border-[#ffd62e] ring-2 ring-[#ffd62e]/70 shadow-[0_0_24px_rgba(255,214,46,0.4)]'
                  : ev.line || ev.corners
                    ? 'border-[#16b84e] ring-2 ring-[#16b84e]/40'
                    : isFocused
                      ? 'border-sky-400/80'
                      : 'border-white/20'
              }`}
            >
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-display font-black text-[#ffd62e]">
                  Cartón {card.label}
                </span>
                <div className="flex items-center gap-1">
                  {ev.full && (
                    <span className="px-1.5 py-0.5 rounded bg-[#ffd62e] text-slate-950 text-[9px] font-black">
                      ¡BINGO!
                    </span>
                  )}
                  {!ev.full && ev.line && (
                    <span className="px-1.5 py-0.5 rounded bg-[#16b84e] text-white text-[9px] font-black">
                      LÍNEA
                    </span>
                  )}
                  {!ev.full && ev.corners && (
                    <span className="px-1.5 py-0.5 rounded bg-sky-500 text-white text-[9px] font-black">
                      4 ESQ
                    </span>
                  )}
                  {!ev.full && ev.missingOne && (
                    <span className="px-1.5 py-0.5 rounded bg-amber-500 text-slate-950 text-[9px] font-black">
                      FALTA 1
                    </span>
                  )}
                </div>
              </div>

              {/* B I N G O Header */}
              <div className="grid grid-cols-5 gap-1 mb-1">
                {LETTERS.map((l) => (
                  <div
                    key={l}
                    className={`h-6 rounded-md bg-gradient-to-b ${LETTER_META[l].bg} text-white font-display font-black text-xs flex items-center justify-center`}
                  >
                    {l}
                  </div>
                ))}
              </div>

              {/* 5x5 Number Grid with automatic marking */}
              <div className="grid grid-cols-5 gap-1">
                {card.grid.map((row, r) =>
                  row.map((num, c) => {
                    const isFree = num === null;
                    const marked = isFree || drawnSet.has(num);
                    const isLatest = num !== null && num === currentBall;
                    return (
                      <div
                        key={`${r}-${c}`}
                        className={`h-9 sm:h-10 rounded-lg font-display font-black text-sm sm:text-base flex items-center justify-center tabular-nums transition-all border ${
                          isFree
                            ? 'bg-[#ffd62e] text-slate-950 border-white text-[10px]'
                            : isLatest
                              ? 'bg-[#ffd62e] text-slate-950 border-white scale-105 animate-pulse shadow-[0_0_12px_#ffd62e]'
                              : marked
                                ? 'bg-[#16b84e] text-white border-emerald-200 shadow-inner'
                                : 'bg-slate-900/90 text-slate-100 border-white/10'
                        }`}
                      >
                        {isFree ? '★ LIBRE' : num}
                      </div>
                    );
                  })
                )}
              </div>
            </div>
          );
        })}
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
                  Seleccionados: {selectedCardIds.length} / 6 ({selectedCardIds.map((id) => `#${String(id).padStart(3, '0')}`).join(', ')})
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
        centerLabel={`${chips} FICHAS · ${selectedCards.length} CART.`}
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
