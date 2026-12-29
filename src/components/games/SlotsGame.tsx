import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Info,
  Pause,
  Play,
  PlusCircle,
  RotateCcw,
  Settings,
  Star,
  Table2,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';

interface SlotsGameProps {
  playerId?: string | null;
  playerName?: string;
  muted?: boolean;
  fullscreen?: boolean;
  onOpenTokens?: () => void;
  onMatchFinish?: (result: 'win' | 'loss', score: number) => void;
}

interface SlotSymbol {
  id: string;
  label: string;
  weight: number;
  m3: number;
  m4: number;
  m5: number;
  accent: string;
  badge?: string;
  emoji: string;
}

// 14 glossy cartoon casino symbols inspired by the user's slot spritesheet (no watermarks)
const SYMBOLS: SlotSymbol[] = [
  { id: 'seven', label: '7 Dorado', weight: 4, m3: 15, m4: 45, m5: 150, accent: '#38bdf8', badge: '7', emoji: '7️⃣' },
  { id: 'diamond', label: 'Diamante', weight: 6, m3: 10, m4: 30, m5: 90, accent: '#60a5fa', emoji: '💎' },
  { id: 'trophy', label: 'Copa Oro', weight: 7, m3: 8, m4: 22, m5: 65, accent: '#facc15', emoji: '🏆' },
  { id: 'coin', label: 'Moneda', weight: 9, m3: 6, m4: 18, m5: 50, accent: '#fbbf24', emoji: '🪙' },
  { id: 'horseshoe', label: 'Herradura', weight: 10, m3: 5, m4: 14, m5: 38, accent: '#f59e0b', emoji: '🧲' },
  { id: 'clover', label: 'Trébol', weight: 11, m3: 4, m4: 12, m5: 32, accent: '#4ade80', emoji: '🍀' },
  { id: 'dollar', label: 'Dólar $', weight: 11, m3: 4, m4: 11, m5: 28, accent: '#22c55e', badge: '$', emoji: '💲' },
  { id: 'heart', label: 'Corazón', weight: 12, m3: 3, m4: 9, m5: 24, accent: '#fb7185', emoji: '💖' },
  { id: 'ace', label: 'As (A)', weight: 13, m3: 3, m4: 8, m5: 20, accent: '#ef4444', badge: 'A', emoji: '🅰️' },
  { id: 'strawberry', label: 'Fresa', weight: 14, m3: 2.5, m4: 6, m5: 16, accent: '#f43f5e', emoji: '🍓' },
  { id: 'watermelon', label: 'Sandía', weight: 15, m3: 2, m4: 5, m5: 12, accent: '#22c55e', emoji: '🍉' },
  { id: 'cherry', label: 'Cerezas', weight: 16, m3: 1.5, m4: 4, m5: 10, accent: '#ef4444', emoji: '🍒' },
  { id: 'lemon', label: 'Limón', weight: 16, m3: 1.5, m4: 4, m5: 10, accent: '#fde047', emoji: '🍋' },
];

const TOTAL_WEIGHT = SYMBOLS.reduce((acc, s) => acc + s.weight, 0);
const INITIAL_DEMO_COINS = 500;
const BET_STEPS = [10, 20, 50, 100, 200] as const;

// 6 classic paylines over a 4x4 grid (row index 0..3 per reel 0..3)
const PAYLINES: Array<{ name: string; color: string; rows: [number, number, number, number] }> = [
  { name: 'Fila 1', color: '#38bdf8', rows: [0, 0, 0, 0] },
  { name: 'Fila 2', color: '#fde047', rows: [1, 1, 1, 1] },
  { name: 'Fila 3', color: '#4ade80', rows: [2, 2, 2, 2] },
  { name: 'Fila 4', color: '#c084fc', rows: [3, 3, 3, 3] },
  { name: 'Diagonal ↘', color: '#f472b6', rows: [0, 1, 2, 3] },
  { name: 'Diagonal ↗', color: '#fb923c', rows: [3, 2, 1, 0] },
];

function pickSym(): SlotSymbol {
  let r = Math.random() * TOTAL_WEIGHT;
  for (const s of SYMBOLS) {
    r -= s.weight;
    if (r <= 0) return s;
  }
  return SYMBOLS[SYMBOLS.length - 1];
}

function makeGrid(): SlotSymbol[][] {
  return Array.from({ length: 4 }, () => [pickSym(), pickSym(), pickSym(), pickSym()]);
}

function storageKey(playerId?: string | null) {
  return `vv_slots_coins_v1_${playerId || 'guest'}`;
}

function loadCoins(playerId?: string | null): number {
  try {
    const raw = localStorage.getItem(storageKey(playerId));
    if (raw === null) return INITIAL_DEMO_COINS;
    const n = Number(raw);
    return Number.isFinite(n) && n >= 0 ? Math.floor(n) : INITIAL_DEMO_COINS;
  } catch {
    return INITIAL_DEMO_COINS;
  }
}

function saveCoins(playerId: string | null | undefined, coins: number) {
  try {
    localStorage.setItem(storageKey(playerId), String(Math.max(0, Math.floor(coins))));
  } catch {
    // ignore storage errors
  }
}

// Custom glossy vector artwork matching the cartoon casino aesthetic cleanly (no watermarks)
const SlotGlyph: React.FC<{ sym: SlotSymbol }> = ({ sym }) => {
  if (sym.id === 'seven') {
    return (
      <div className="relative flex items-center justify-center">
        <span
          aria-hidden="true"
          className="absolute inset-0 rounded-full bg-amber-300/45 blur-md animate-pulse scale-110"
        />
        <svg viewBox="0 0 64 64" className="relative w-11 h-11 sm:w-12 sm:h-12 drop-shadow-[0_0_14px_rgba(253,224,71,0.95)]">
          <defs>
            <linearGradient id="vv7g" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#fef08a" />
              <stop offset="48%" stopColor="#f59e0b" />
              <stop offset="100%" stopColor="#b91c1c" />
            </linearGradient>
          </defs>
          <path
            d="M14 14h36v10L32 54H19l17-29H14V14z"
            fill="url(#vv7g)"
            stroke="#ffffff"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <path d="M18 17h28v3H18z" fill="#ffffff" opacity="0.92" />
        </svg>
      </div>
    );
  }
  if (sym.id === 'diamond') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_4px_8px_rgba(56,189,248,0.6)]">
        <defs>
          <linearGradient id="vvdi" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="45%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </linearGradient>
        </defs>
        <polygon points="16,16 48,16 58,28 32,56 6,28" fill="url(#vvdi)" stroke="#fff" strokeWidth="2.5" strokeLinejoin="round" />
        <polygon points="16,16 32,28 24,16" fill="#bae6fd" opacity="0.9" />
        <polygon points="32,28 48,16 58,28" fill="#0284c7" opacity="0.55" />
        <polygon points="6,28 32,28 32,56" fill="#7dd3fc" opacity="0.45" />
      </svg>
    );
  }
  if (sym.id === 'coin') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_4px_8px_rgba(250,204,21,0.55)]">
        <defs>
          <radialGradient id="vvcn" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#b45309" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="32" r="24" fill="url(#vvcn)" stroke="#fef9c3" strokeWidth="3.5" />
        <circle cx="32" cy="32" r="17" fill="none" stroke="#92400e" strokeWidth="2" opacity="0.5" />
        <polygon points="32,19 36,28 45,29 38,35 40,44 32,39 24,44 26,35 19,29 28,28" fill="#fef08a" stroke="#b45309" strokeWidth="1.5" />
      </svg>
    );
  }
  if (sym.id === 'dollar') {
    return (
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-lime-300 via-emerald-500 to-emerald-800 border-2 border-lime-200 flex items-center justify-center shadow-[0_4px_12px_rgba(34,197,94,0.6)]">
        <span className="font-display text-3xl sm:text-4xl font-black text-white drop-shadow-[0_2px_2px_rgba(0,0,0,0.6)]">$</span>
      </div>
    );
  }
  if (sym.id === 'ace') {
    return (
      <div className="w-12 h-12 sm:w-14 sm:h-14 rounded-2xl bg-gradient-to-b from-rose-300 via-red-500 to-red-800 border-2 border-amber-200 flex items-center justify-center shadow-[0_4px_12px_rgba(239,68,68,0.55)]">
        <span className="font-display text-3xl sm:text-4xl font-black text-amber-100 drop-shadow-[0_2px_2px_rgba(0,0,0,0.65)]">A</span>
      </div>
    );
  }
  if (sym.id === 'horseshoe') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_4px_8px_rgba(245,158,11,0.55)]">
        <path
          d="M16 14v18a16 16 0 0 0 32 0V14h-9v18a7 7 0 0 1-14 0V14z"
          fill="#facc15"
          stroke="#92400e"
          strokeWidth="2.8"
          strokeLinejoin="round"
        />
        <circle cx="20" cy="20" r="2" fill="#92400e" />
        <circle cx="44" cy="20" r="2" fill="#92400e" />
        <circle cx="19" cy="30" r="2" fill="#92400e" />
        <circle cx="45" cy="30" r="2" fill="#92400e" />
      </svg>
    );
  }
  if (sym.id === 'trophy') {
    return (
      <svg viewBox="0 0 64 64" className="w-12 h-12 sm:w-14 sm:h-14 drop-shadow-[0_4px_10px_rgba(250,204,21,0.55)]">
        <path d="M18 14h28v14c0 9-6 16-14 16s-14-7-14-16V14z" fill="#facc15" stroke="#b45309" strokeWidth="2.5" />
        <path d="M18 18h-6c0 9 3 12 7 12M46 18h6c0 9-3 12-7 12" fill="none" stroke="#fde047" strokeWidth="4" strokeLinecap="round" />
        <rect x="28" y="43" width="8" height="8" fill="#d97706" />
        <rect x="20" y="50" width="24" height="6" rx="3" fill="#b45309" stroke="#fef08a" strokeWidth="1.5" />
        <path d="M24 18h6v14c-4-2-6-6-6-14z" fill="#fef9c3" opacity="0.65" />
      </svg>
    );
  }
  return (
    <span className="text-4xl sm:text-5xl leading-none select-none drop-shadow-[0_4px_8px_rgba(0,0,0,0.65)]">
      {sym.emoji}
    </span>
  );
};

interface WinLineResult {
  lineIdx: number;
  count: number;
  sym: SlotSymbol;
  payout: number;
}

function evaluateGrid(grid: SlotSymbol[][], totalBet: number): { totalWin: number; wins: WinLineResult[] } {
  const perLineBet = totalBet / PAYLINES.length;
  const wins: WinLineResult[] = [];
  let totalWin = 0;

  PAYLINES.forEach((line, lineIdx) => {
    const first = grid[0][line.rows[0]];
    let count = 1;
    for (let r = 1; r < 4; r += 1) {
      if (grid[r][line.rows[r]].id === first.id) {
        count += 1;
      } else {
        break;
      }
    }
    if (count >= 3) {
      const mult = count >= 4 ? first.m4 : first.m3;
      const payout = Math.round(perLineBet * mult);
      if (payout > 0) {
        totalWin += payout;
        wins.push({ lineIdx, count, sym: first, payout });
      }
    }
  });

  // Bonus mini-win: any 3+ diamonds or 7s anywhere (scatter)
  const flat = grid.flat();
  const sevenCount = flat.filter((s) => s.id === 'seven').length;
  if (sevenCount >= 3 && !wins.some((w) => w.sym.id === 'seven')) {
    const bonus = Math.round(totalBet * (sevenCount >= 4 ? 10 : 3));
    totalWin += bonus;
    wins.push({ lineIdx: 0, count: sevenCount, sym: SYMBOLS[0], payout: bonus });
  }

  return { totalWin, wins };
}

export const SlotsGame: React.FC<SlotsGameProps> = ({
  playerId = null,
  playerName = 'Jugador',
  muted = false,
  fullscreen = false,
  onOpenTokens,
  onMatchFinish,
}) => {
  const [coins, setCoins] = useState<number>(() => loadCoins(playerId));
  const [bet, setBet] = useState<number>(20);
  const [grid, setGrid] = useState<SlotSymbol[][]>(() => makeGrid());
  const [reelSpinning, setReelSpinning] = useState<boolean[]>([false, false, false, false]);
  const [reelBounce, setReelBounce] = useState<boolean[]>([false, false, false, false]);
  const [spinning, setSpinning] = useState(false);
  const [autoSpin, setAutoSpin] = useState(false);
  const [lastWin, setLastWin] = useState<number>(0);
  const [winningLines, setWinningLines] = useState<WinLineResult[]>([]);
  const [statusMsg, setStatusMsg] = useState('¡500 fichas demo gratis! Pulsa SPIN para jugar.');
  const [panel, setPanel] = useState<'none' | 'paytable' | 'settings' | 'info'>('none');
  const [localMuted, setLocalMuted] = useState(false);
  const [spinSpeed, setSpinSpeed] = useState<number>(3); // 1 lento .. 5 turbo
  const [spins, setSpins] = useState(0);
  const [bestWin, setBestWin] = useState(0);

  const effectiveMuted = muted || localMuted;
  const audioRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const stopTimesRef = useRef<number[]>([]);
  const targetGridRef = useRef<SlotSymbol[][]>(grid);
  const betRef = useRef(bet);
  const coinsRef = useRef(coins);
  const autoRef = useRef(autoSpin);
  const spinningRef = useRef(false);

  useEffect(() => {
    betRef.current = bet;
  }, [bet]);
  useEffect(() => {
    coinsRef.current = coins;
    saveCoins(playerId, coins);
  }, [coins, playerId]);
  useEffect(() => {
    autoRef.current = autoSpin;
  }, [autoSpin]);
  useEffect(() => {
    setCoins(loadCoins(playerId));
  }, [playerId]);

  const playSfx = useCallback(
    (freq: number, dur: number, type: OscillatorType = 'triangle', vol = 0.06, delay = 0) => {
      if (effectiveMuted) return;
      try {
        const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (!AC) return;
        if (!audioRef.current) audioRef.current = new AC();
        const ctx = audioRef.current;
        if (ctx.state === 'suspended') ctx.resume().catch(() => {});
        const t = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(vol, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
        osc.connect(g);
        g.connect(ctx.destination);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      } catch {
        // ignore audio errors
      }
    },
    [effectiveMuted]
  );

  const stopAll = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopAll();
  }, [stopAll]);

  const finishSpin = useCallback(
    (finalGrid: SlotSymbol[][], spentCoins: number, wager: number) => {
      spinningRef.current = false;
      setSpinning(false);
      setReelSpinning([false, false, false, false]);
      setGrid(finalGrid);

      const { totalWin, wins } = evaluateGrid(finalGrid, wager);
      const nextBalance = spentCoins + totalWin;
      setCoins(nextBalance);
      setLastWin(totalWin);
      setWinningLines(wins);
      if (totalWin > bestWin) setBestWin(totalWin);

      if (totalWin > 0) {
        const big = totalWin >= wager * 5;
        setStatusMsg(
          big
            ? `¡GRAN PREMIO! +${totalWin.toLocaleString('es-CO')} fichas (${wins.length} línea${wins.length > 1 ? 's' : ''})`
            : `¡Ganaste +${totalWin.toLocaleString('es-CO')} fichas!`
        );
        arcadeSfx.victory(effectiveMuted);
        const notes = big ? [523, 659, 784, 1046, 1318, 1568] : [523, 659, 784, 1046];
        notes.forEach((f, i) => playSfx(f, 0.22, big ? 'sawtooth' : 'triangle', big ? 0.05 : 0.06, i * 0.075));
        onMatchFinish?.('win', nextBalance);
      } else {
        setStatusMsg('Sin combinación ganadora · ¡Gira de nuevo!');
        onMatchFinish?.('loss', nextBalance);
      }

      if (autoRef.current && nextBalance >= betRef.current) {
        window.setTimeout(() => {
          if (autoRef.current && !spinningRef.current) {
            triggerSpin();
          }
        }, bigPause(totalWin, wager));
      } else if (autoRef.current && nextBalance < betRef.current) {
        setAutoSpin(false);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [bestWin, onMatchFinish, playSfx]
  );

  const bigPause = (win: number, wager: number) => (win >= wager * 5 ? 1600 : win > 0 ? 1100 : 650);

  const triggerSpin = useCallback(() => {
    if (spinningRef.current) return;
    const wager = betRef.current;
    const curCoins = coinsRef.current;
    if (curCoins < wager) {
      setAutoSpin(false);
      setStatusMsg('Fichas insuficientes. Compra tokens o recarga las 500 demo.');
      playSfx(160, 0.25, 'sawtooth', 0.06, 0);
      return;
    }

    stopAll();
    const spent = curCoins - wager;
    setCoins(spent);
    spinningRef.current = true;
    setSpinning(true);
    setWinningLines([]);
    setLastWin(0);
    setSpins((s) => s + 1);
    setReelSpinning([true, true, true, true]);
    setReelBounce([false, false, false, false]);
    setStatusMsg('Girando rodillos...');
    playSfx(240, 0.08, 'square', 0.045, 0);
    playSfx(360, 0.09, 'triangle', 0.045, 0.05);

    const target = makeGrid();
    targetGridRef.current = target;
    const base = performance.now();
    // Speed slider: 1 (muy lento) .. 5 (turbo)
    const speedFactor = 1.65 - (spinSpeed - 1) * 0.28;
    const stepMs = Math.round(250 * speedFactor);
    const firstMs = Math.round(720 * speedFactor);
    const swapInterval = Math.max(36, Math.round(62 * speedFactor));
    const stops = [0, 1, 2, 3].map((i) => base + firstMs + i * stepMs);
    stopTimesRef.current = stops;
    const stopped = [false, false, false, false];
    let lastSwap = 0;

    const tick = (now: number) => {
      let anyRunning = false;
      const shouldSwap = now - lastSwap >= swapInterval;
      if (shouldSwap) {
        lastSwap = now;
        arcadeSfx.reelTick(effectiveMuted);
      }

      const updated: SlotSymbol[][] = [];
      let newlyStopped = false;

      for (let r = 0; r < 4; r += 1) {
        if (!stopped[r] && now >= stops[r]) {
          stopped[r] = true;
          newlyStopped = true;
          arcadeSfx.reelStop(effectiveMuted);
          updated.push(target[r]);
        } else if (stopped[r]) {
          updated.push(target[r]);
        } else {
          anyRunning = true;
          updated.push(shouldSwap ? [pickSym(), pickSym(), pickSym(), pickSym()] : target[r]);
        }
      }

      if (shouldSwap || newlyStopped) {
        setGrid(updated);
      }
      if (newlyStopped) {
        setReelSpinning(stopped.map((s) => !s));
        setReelBounce([...stopped]);
        window.setTimeout(() => {
          setReelBounce([false, false, false, false]);
        }, 160);
      }

      if (anyRunning) {
        rafRef.current = requestAnimationFrame(tick);
      } else {
        rafRef.current = null;
        finishSpin(target, spent, wager);
      }
    };

    rafRef.current = requestAnimationFrame(tick);
  }, [effectiveMuted, spinSpeed, finishSpin, playSfx, stopAll]);

  const handleInstantStop = () => {
    if (!spinningRef.current) return;
    stopAll();
    const spent = coinsRef.current;
    finishSpin(targetGridRef.current, spent, betRef.current);
  };

  useEffect(() => {
    const onKey = (ev: KeyboardEvent) => {
      const tag = (ev.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (ev.code === 'Space') {
        ev.preventDefault();
        if (spinningRef.current) handleInstantStop();
        else triggerSpin();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerSpin]);

  const winningCells = useMemo(() => {
    const set = new Set<string>();
    winningLines.forEach((w) => {
      const line = PAYLINES[w.lineIdx];
      for (let r = 0; r < Math.min(4, w.count); r += 1) {
        set.add(`${r}-${line.rows[r]}`);
      }
    });
    return set;
  }, [winningLines]);

  const handleRecharge = () => {
    setCoins(INITIAL_DEMO_COINS);
    setLastWin(0);
    setWinningLines([]);
    setStatusMsg('Recargaste 500 fichas gratis de demostración.');
    playSfx(523, 0.14, 'triangle', 0.06, 0);
  };

  return (
    <div
      className={`relative rounded-3xl border-[3px] border-[#facc15] shadow-[0_18px_50px_rgba(0,0,0,0.65)] text-white ${
        fullscreen ? 'w-full max-w-5xl mx-auto max-h-full overflow-y-auto' : 'w-full overflow-hidden'
      }`}
      style={{
        background: 'linear-gradient(180deg, #0ea5e9 0%, #1d4ed8 14%, #0b1c5c 52%, #06103a 88%, #0284c7 100%)',
      }}
    >
      {/* Top glossy blue & gold HUD bar matching Image 1 */}
      <div className="relative px-2.5 sm:px-4 pt-3 pb-2.5 bg-gradient-to-b from-[#38bdf8] via-[#0284c7] to-[#0369a1] border-b-[3px] border-[#facc15]/90 shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* Left: Balance / Coins & TOTAL BET */}
          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 rounded-full bg-gradient-to-b from-[#1e3a8a] to-[#0f172a] border-2 border-[#facc15] px-2.5 py-1 shadow-inner">
              <span className="w-6 h-6 rounded-full bg-gradient-to-br from-[#fef08a] to-[#f59e0b] text-slate-950 font-black text-xs flex items-center justify-center shadow">$</span>
              <span className="font-display font-black text-sm sm:text-base text-[#fef08a] tabular-nums">
                {coins.toLocaleString('es-CO')}
              </span>
            </div>

            <div className="rounded-xl bg-gradient-to-b from-[#4ade80] to-[#15803d] border-2 border-[#fef08a] px-2.5 py-0.5 text-center shadow">
              <p className="text-[8px] font-black uppercase leading-none text-white/95">Total Bet</p>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => {
                    const idx = BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]);
                    setBet(BET_STEPS[Math.max(0, idx - 1)]);
                  }}
                  className="text-xs font-black px-1 text-[#fef08a] cursor-pointer disabled:opacity-40"
                >
                  −
                </button>
                <span className="font-display text-xs sm:text-sm font-black text-white tabular-nums min-w-[26px]">
                  {bet}
                </span>
                <button
                  type="button"
                  disabled={spinning}
                  onClick={() => {
                    const idx = BET_STEPS.indexOf(bet as (typeof BET_STEPS)[number]);
                    setBet(BET_STEPS[Math.min(BET_STEPS.length - 1, idx + 1)]);
                  }}
                  className="text-xs font-black px-1 text-[#fef08a] cursor-pointer disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
          </div>

          {/* Center: Golden 5-Star WIN Crest */}
          <div className="relative mx-auto sm:mx-0 flex flex-col items-center -mb-5 z-20">
            <div className="flex items-center -mb-1.5 gap-0.5 drop-shadow">
              <Star className="w-3.5 h-3.5 fill-[#fde047] text-[#b45309]" />
              <Star className="w-4 h-4 fill-[#fde047] text-[#b45309] -mt-1.5" />
              <Star className="w-5 h-5 fill-[#fef08a] text-[#b45309] -mt-3" />
              <Star className="w-4 h-4 fill-[#fde047] text-[#b45309] -mt-1.5" />
              <Star className="w-3.5 h-3.5 fill-[#fde047] text-[#b45309]" />
            </div>
            <div className="px-5 sm:px-7 py-1 rounded-2xl bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#b45309] border-2 border-white shadow-[0_6px_18px_rgba(250,204,21,0.55)] text-center">
              <p className="font-display text-base sm:text-lg font-black leading-none text-[#7f1d1d] tracking-wide">
                WIN
              </p>
              <p className="font-mono text-xs sm:text-sm font-black text-white drop-shadow tabular-nums leading-tight">
                {lastWin.toLocaleString('es-CO')}
              </p>
            </div>
          </div>

          {/* Right: Buy Coins + Mute + Player tag */}
          <div className="flex items-center gap-1.5">
            {onOpenTokens && (
              <button
                type="button"
                onClick={onOpenTokens}
                className="min-h-[34px] px-3 py-1 rounded-full bg-gradient-to-b from-[#4ade80] to-[#15803d] hover:brightness-110 border-2 border-white text-white text-[11px] font-black inline-flex items-center gap-1 shadow-md cursor-pointer"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Comprar fichas</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setLocalMuted((v) => !v)}
              aria-label="Silenciar sonidos"
              className="w-8 h-8 rounded-full bg-[#312e81]/90 border-2 border-[#c4b5fd] flex items-center justify-center cursor-pointer"
            >
              {effectiveMuted ? <VolumeX className="w-4 h-4 text-rose-300" /> : <Volume2 className="w-4 h-4 text-white" />}
            </button>
          </div>
        </div>
      </div>

      {/* Main 5×4 Royal-Blue Golden Slot Matrix */}
      <div className="relative px-2 sm:px-5 pt-7 pb-3">
        {/* Subtle starburst light beams */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-35"
          style={{
            background:
              'radial-gradient(ellipse at 50% 45%, rgba(56,189,248,0.55) 0%, rgba(29,78,216,0.2) 48%, rgba(2,6,23,0) 78%)',
          }}
        />

        <div className="relative mx-auto max-w-3xl rounded-2xl p-1.5 sm:p-2 bg-gradient-to-b from-[#fef08a] via-[#f59e0b] to-[#b45309] shadow-[0_12px_36px_rgba(0,0,0,0.65),0_0_24px_rgba(250,204,21,0.35)]">
          <div className="relative grid grid-cols-4 gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-b from-[#06124d] via-[#071866] to-[#03092b] p-1.5 sm:p-2.5 overflow-hidden">
            {/* Payline SVG overlay when winning */}
            {winningLines.length > 0 && !spinning && (
              <svg
                viewBox="0 0 400 400"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 w-full h-full z-20"
              >
                {winningLines.map((w, i) => {
                  const line = PAYLINES[w.lineIdx];
                  const pts = line.rows
                    .map((rowIdx, r) => `${r * 100 + 50},${rowIdx * 100 + 50}`)
                    .join(' ');
                  return (
                    <polyline
                      key={i}
                      points={pts}
                      fill="none"
                      stroke={line.color}
                      strokeWidth="6"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      opacity="0.88"
                    />
                  );
                })}
              </svg>
            )}

            {grid.map((col, rIdx) => {
              const isColSpinning = reelSpinning[rIdx];
              const isBouncing = reelBounce[rIdx];
              return (
                <div
                  key={rIdx}
                  className={`flex flex-col gap-1 sm:gap-1.5 rounded-lg bg-gradient-to-b from-[#0b2380]/70 via-[#040f42]/80 to-[#0b2380]/70 border border-[#60a5fa]/35 p-1 transition-transform duration-150 ${
                    isBouncing ? 'scale-y-105' : ''
                  }`}
                >
                  {col.map((sym, rowIdx) => {
                    const isWinCell = !spinning && winningCells.has(`${rIdx}-${rowIdx}`);
                    const isSeven = sym.id === 'seven';
                    return (
                      <div
                        key={rowIdx}
                        className={`relative h-[56px] sm:h-[68px] rounded-lg flex items-center justify-center overflow-hidden transition-all duration-150 ${
                          isWinCell
                            ? 'bg-gradient-to-b from-[#fef08a]/40 via-[#f59e0b]/45 to-[#0c4a6e]/60 ring-2 ring-[#fde047] shadow-[inset_0_0_16px_rgba(253,224,71,0.75)] scale-[1.04] z-10'
                            : isSeven
                              ? 'bg-gradient-to-b from-amber-500/30 via-[#0a1d6b]/70 to-amber-600/20 ring-1 ring-amber-300/60'
                              : 'bg-gradient-to-b from-[#0e2d96]/45 via-[#061556]/60 to-[#0a1d6b]/45'
                        }`}
                      >
                        <div
                          className={`transition-all duration-100 ${
                            isColSpinning ? 'blur-[2px] translate-y-2 scale-90 opacity-85 animate-pulse' : 'scale-100 opacity-100'
                          }`}
                        >
                          <SlotGlyph sym={sym} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>

        {/* Status ribbon */}
        <div className="relative mt-2.5 text-center">
          <span
            className={`inline-block px-3.5 py-1 rounded-full text-[11px] sm:text-xs font-extrabold border ${
              lastWin > 0 && !spinning
                ? 'bg-gradient-to-r from-amber-400 via-yellow-200 to-amber-400 text-slate-950 border-white shadow-lg animate-bounce'
                : 'bg-black/45 text-sky-100 border-sky-400/40'
            }`}
          >
            {statusMsg}
          </span>
        </div>

        {/* Expandable Paytable / Settings / Info panel */}
        {panel !== 'none' && (
          <div className="relative mt-2.5 rounded-2xl bg-[#071133]/95 border-2 border-[#facc15]/70 p-3 text-xs space-y-2 vv-pop-in">
            <div className="flex items-center justify-between">
              <span className="font-display font-black text-[#fde047] uppercase">
                {panel === 'paytable'
                  ? 'Tabla de premios (4×4 · 6 líneas)'
                  : panel === 'settings'
                    ? 'Ajustes del Tragamonedas'
                    : 'Información y reglas'}
              </span>
              <button
                type="button"
                onClick={() => setPanel('none')}
                className="p-1 rounded-full hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {panel === 'paytable' && (
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 max-h-44 overflow-y-auto">
                {SYMBOLS.map((s) => (
                  <div key={s.id} className="rounded-xl bg-white/5 border border-white/15 p-2 flex items-center gap-2">
                    <span className="text-xl shrink-0">{s.emoji}</span>
                    <div className="min-w-0 leading-tight">
                      <p className="font-bold text-[10px] truncate text-sky-100">{s.label}</p>
                      <p className="text-[9px] text-[#fde047] font-mono tabular-nums">
                        3×{s.m3} · 4×{s.m4} · 5×{s.m5}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {panel === 'settings' && (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 min-w-[190px] flex-1">
                  <span className="font-bold text-sky-200 whitespace-nowrap">Velocidad:</span>
                  <input
                    type="range"
                    min={1}
                    max={5}
                    step={1}
                    value={spinSpeed}
                    onChange={(e) => setSpinSpeed(Number(e.target.value))}
                    className="flex-1 accent-[#fde047] cursor-pointer"
                  />
                  <span className="font-mono text-[#fde047] font-black text-[11px] w-14 text-right">
                    {['Muy lento', 'Lento', 'Normal', 'Rápido', 'Turbo'][spinSpeed - 1]}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRecharge}
                  disabled={spinning}
                  className="min-h-[34px] px-3.5 rounded-full bg-amber-500/25 border border-amber-400 text-[#fef08a] font-bold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Recargar 500 demo</span>
                </button>
              </div>
            )}

            {panel === 'info' && (
              <div className="space-y-1 text-[11px] text-sky-100/90">
                <p>Jugador: <b>{playerName}</b> · Giros realizados: <b>{spins}</b> · Récord: <b>{bestWin}</b> fichas.</p>
                <p>Matriz <b>4×4</b> con 6 líneas de pago activas (Filas 1–4, Diagonal ↘ y Diagonal ↗). Además, 3+ símbolos <b>7 Dorado</b> en cualquier posición pagan bono especial.</p>
                <p className="text-[#fde047]">Barra espaciadora gira o detiene al instante.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Always-visible glossy speed slider strip */}
      <div className="px-3 sm:px-5 py-1.5 bg-[#041038]/85 border-t border-sky-400/35 flex items-center justify-center gap-3 text-[11px]">
        <span className="font-black text-sky-200 uppercase tracking-wide shrink-0">Velocidad</span>
        <input
          type="range"
          min={1}
          max={5}
          step={1}
          value={spinSpeed}
          onChange={(e) => setSpinSpeed(Number(e.target.value))}
          aria-label="Velocidad de giro"
          className="w-40 sm:w-56 accent-[#facc15] cursor-pointer h-2"
        />
        <span className="px-2 py-0.5 rounded-full bg-[#facc15]/20 border border-[#facc15]/60 text-[#fde047] font-black tabular-nums min-w-[68px] text-center">
          {['Muy lento', 'Lento', 'Normal', 'Rápido', 'Turbo'][spinSpeed - 1]}
        </span>
      </div>

      {/* Bottom Glossy Rounded Casino Pill Bar matching Images 1 & 2 */}
      <div className="px-2 sm:px-4 py-3 bg-gradient-to-b from-[#0284c7] via-[#0369a1] to-[#0c4a6e] border-t-[3px] border-[#facc15]/85">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-2.5">
          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'settings' ? 'none' : 'settings'))}
            className="min-h-[42px] px-4 rounded-full bg-gradient-to-b from-[#c084fc] via-[#9333ea] to-[#581c87] border-[2.5px] border-[#f3e8ff] text-white text-[10px] sm:text-[11px] font-black uppercase inline-flex items-center gap-1.5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_4px_12px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 active:scale-95 transition-transform"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>Ajustes</span>
          </button>

          <button
            type="button"
            disabled={spinning}
            onClick={() => setBet(BET_STEPS[BET_STEPS.length - 1])}
            className="min-h-[42px] px-4 rounded-full bg-gradient-to-b from-[#7dd3fc] via-[#0284c7] to-[#0c4a6e] border-[2.5px] border-[#e0f2fe] text-white text-[10px] sm:text-[11px] font-black uppercase shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_4px_12px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 active:scale-95 transition-transform disabled:opacity-50"
          >
            Max Bet
          </button>

          <button
            type="button"
            onClick={() => {
              const next = !autoSpin;
              setAutoSpin(next);
              if (next && !spinningRef.current) triggerSpin();
            }}
            className={`min-h-[42px] px-4 rounded-full border-[2.5px] text-white text-[10px] sm:text-[11px] font-black uppercase inline-flex items-center gap-1.5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_4px_12px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 active:scale-95 transition-transform ${
              autoSpin
                ? 'bg-gradient-to-b from-[#fca5a5] via-[#dc2626] to-[#7f1d1d] border-[#fee2e2]'
                : 'bg-gradient-to-b from-[#f9a8d4] via-[#db2777] to-[#831843] border-[#fce7f3]'
            }`}
          >
            {autoSpin ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{autoSpin ? 'Parar' : 'Auto'}</span>
          </button>

          <button
            type="button"
            onClick={spinning ? handleInstantStop : triggerSpin}
            disabled={!spinning && coins < bet}
            className={`min-h-[60px] min-w-[60px] sm:min-h-[66px] sm:min-w-[66px] px-5 rounded-full border-[3.5px] border-[#fef08a] text-white font-display text-sm sm:text-base font-black uppercase tracking-wider shadow-[inset_0_4px_8px_rgba(255,255,255,0.55),0_6px_22px_rgba(0,0,0,0.55)] cursor-pointer active:scale-95 transition-transform disabled:opacity-50 ${
              spinning
                ? 'bg-gradient-to-b from-[#fda4af] via-[#dc2626] to-[#7f1d1d]'
                : 'bg-gradient-to-b from-[#bbf7d0] via-[#16a34a] to-[#14532d]'
            }`}
          >
            {spinning ? 'Stop' : 'Spin'}
          </button>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'paytable' ? 'none' : 'paytable'))}
            className="min-h-[42px] px-4 rounded-full bg-gradient-to-b from-[#fef08a] via-[#eab308] to-[#854d0e] border-[2.5px] border-[#fef9c3] text-slate-950 text-[10px] sm:text-[11px] font-black uppercase inline-flex items-center gap-1.5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.55),0_4px_12px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 active:scale-95 transition-transform"
          >
            <Table2 className="w-3.5 h-3.5" />
            <span>Tabla</span>
          </button>

          <button
            type="button"
            onClick={() => setPanel((p) => (p === 'info' ? 'none' : 'info'))}
            className="min-h-[42px] px-4 rounded-full bg-gradient-to-b from-[#fdba74] via-[#ea580c] to-[#7c2d12] border-[2.5px] border-[#ffedd5] text-white text-[10px] sm:text-[11px] font-black uppercase inline-flex items-center gap-1.5 shadow-[inset_0_2px_4px_rgba(255,255,255,0.45),0_4px_12px_rgba(0,0,0,0.45)] cursor-pointer hover:brightness-110 active:scale-95 transition-transform"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Info</span>
          </button>
        </div>

        {coins < BET_STEPS[0] && (
          <div className="mt-2 flex justify-center">
            <button
              type="button"
              onClick={handleRecharge}
              className="min-h-[34px] px-4 rounded-full bg-[#fef08a] text-slate-950 font-black text-xs inline-flex items-center gap-1.5 cursor-pointer shadow"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Recargar 500 fichas gratis</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
