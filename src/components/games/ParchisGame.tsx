import React, { useCallback, useEffect, useMemo, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Dices, MessageSquareHeart, RotateCcw, Send, Trophy, Users } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { recordAuditEvent } from '../../lib/auditLog';

interface ParchisGameProps {
  mode: 'online' | 'cpu';
  role: 'host' | 'guest';
  roomChannel: RealtimeChannel | null;
  player1Name: string;
  player2Name: string;
  muted?: boolean;
  fullscreen?: boolean;
  onMatchFinished?: (winner: 'p1' | 'p2' | 'draw', score: number) => void;
}

// Vibrant Parqués palette fused directly from user's attached 3D pawn & octagonal board images
const COLOR_PALETTE = [
  { id: 'magenta', label: 'Fucsia', hex: '#e91e8c', dark: '#8f0b53', light: '#fce7f3' },
  { id: 'azul', label: 'Azul', hex: '#0077d4', dark: '#00427a', light: '#dbeafe' },
  { id: 'naranja', label: 'Naranja', hex: '#ff6d00', dark: '#a83c00', light: '#ffedd5' },
  { id: 'amarillo', label: 'Amarillo', hex: '#e8e200', dark: '#8f8900', light: '#fef9c3' },
  { id: 'verde', label: 'Verde', hex: '#00b83a', dark: '#006b21', light: '#dcfce7' },
  { id: 'rojo', label: 'Rojo', hex: '#d91616', dark: '#7a0909', light: '#fee2e2' },
  { id: 'morado', label: 'Morado', hex: '#7c1fa2', dark: '#410c59', light: '#f3e8ff' },
  { id: 'turquesa', label: 'Turquesa', hex: '#0097a7', dark: '#005662', light: '#ccfbf1' },
  { id: 'negro', label: 'Negro', hex: '#26262b', dark: '#09090b', light: '#d4d4d8' },
] as const;

const POSITIVE_EMOTES = [
  '¡Buena jugada! 👏',
  '¡Qué suerte! 🎲',
  '¡Ánimo vecino! 💚',
  '¡Excelente partida! ⭐',
  '¡Así se juega! 🔥',
];

const BLOCKED_WORDS = [
  'tonto',
  'bobo',
  'idiota',
  'estupido',
  'estúpido',
  'hp',
  'gonorrea',
  'malparido',
  'puta',
  'puto',
  'mierda',
  'pendejo',
  'verga',
  'cabron',
  'cabrón',
];

function isPositiveMessage(text: string): boolean {
  const lower = text.toLowerCase();
  return !BLOCKED_WORDS.some((w) => lower.includes(w));
}

const PIECES_PER_PLAYER = 4;
const HOME_STEPS = 5;

interface PlayerState {
  idx: number;
  name: string;
  colorHex: string;
  colorDark: string;
  colorLight: string;
  colorName: string;
  isHuman: boolean;
  // pos: -1 = base, 0..trackLen-1 = outer track, trackLen..trackLen+HOME_STEPS-1 = home lane, trackLen+HOME_STEPS = META
  pieces: number[];
}

// Pip positions for realistic black 3D dice (percentage 0..100)
const DICE_PIPS: Record<number, Array<[number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

// Realistic glossy black die with crisp white pips (matches Image 1)
const BlackDieFace: React.FC<{ value: number; rolling: boolean; size?: 'sm' | 'md' }> = ({
  value,
  rolling,
  size = 'md',
}) => {
  const pips = DICE_PIPS[value] || DICE_PIPS[1];
  const dim = size === 'sm' ? 'w-11 h-11 rounded-xl' : 'w-14 h-14 rounded-2xl';
  const pipDim = size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5';
  return (
    <div
      className={`${dim} relative bg-gradient-to-br from-[#3a3a42] via-[#151519] to-[#050507] border-2 border-[#4b4b55] shadow-[0_6px_14px_rgba(0,0,0,0.85),inset_0_2px_3px_rgba(255,255,255,0.28),inset_0_-3px_5px_rgba(0,0,0,0.9)] ${
        rolling ? 'animate-spin' : ''
      }`}
    >
      <div className="absolute inset-0.5 rounded-[12px] bg-gradient-to-b from-white/12 to-transparent pointer-events-none" />
      {pips.map(([x, y], i) => (
        <span
          key={i}
          className={`${pipDim} absolute -translate-x-1/2 -translate-y-1/2 rounded-full bg-white shadow-[0_1px_2px_rgba(0,0,0,0.85),inset_0_-1px_1px_rgba(200,200,210,0.7)]`}
          style={{ left: `${x}%`, top: `${y}%` }}
        />
      ))}
    </div>
  );
};

// Realistic glossy 3D Parqués pawn SVG (matches Image 1 shape)
const PawnSvgToken: React.FC<{
  x: number;
  y: number;
  colorHex: string;
  colorDark: string;
  scale?: number;
  movable?: boolean;
  onClick?: () => void;
  title?: string;
}> = ({ x, y, colorHex, colorDark, scale = 1, movable = false, onClick, title }) => {
  const gradId = `pawn-${colorHex.replace('#', '')}`;
  return (
    <g
      transform={`translate(${x}, ${y}) scale(${scale})`}
      onClick={onClick}
      style={{ cursor: movable ? 'pointer' : 'default' }}
    >
      {title && <title>{title}</title>}
      {movable && (
        <circle cx={0} cy={-2} r={14} fill="none" stroke="#ffe14d" strokeWidth={3}>
          <animate attributeName="r" values="11;16;11" dur="0.78s" repeatCount="indefinite" />
          <animate attributeName="opacity" values="1;0.45;1" dur="0.78s" repeatCount="indefinite" />
        </circle>
      )}
      {/* Ground cast shadow */}
      <ellipse cx={1} cy={8.5} rx={7.8} ry={3.2} fill="rgba(0,0,0,0.52)" />
      {/* Wide circular base plinth */}
      <ellipse cx={0} cy={6.8} rx={7.2} ry={3} fill={colorDark} stroke="#0a0a0c" strokeWidth={0.7} />
      <rect x={-7.2} y={3.4} width={14.4} height={3.6} rx={1.8} fill={`url(#${gradId})`} stroke={colorDark} strokeWidth={0.5} />
      <ellipse cx={0} cy={3.4} rx={7.2} ry={2.6} fill={colorHex} stroke="rgba(255,255,255,0.45)" strokeWidth={0.6} />
      {/* Tapered classic Parqués stem */}
      <path
        d="M -4.2 3.2 L -1.8 -8.2 L 1.8 -8.2 L 4.2 3.2 Z"
        fill={`url(#${gradId})`}
        stroke={colorDark}
        strokeWidth={0.5}
      />
      {/* Stem specular highlight */}
      <path d="M -2.2 2 L -0.9 -7.4 L -0.1 -7.4 L -1.0 2 Z" fill="rgba(255,255,255,0.45)" />
      {/* Glossy round head */}
      <circle cx={0} cy={-9.5} r={4.4} fill={`url(#${gradId})`} stroke={colorDark} strokeWidth={0.6} />
      <ellipse cx={-1.5} cy={-11.2} rx={1.6} ry={1.1} fill="rgba(255,255,255,0.78)" transform="rotate(-24 -1.5 -11.2)" />
    </g>
  );
};

export const ParchisGame: React.FC<ParchisGameProps> = ({
  mode,
  role,
  roomChannel,
  player1Name,
  player2Name,
  muted = false,
  fullscreen = false,
  onMatchFinished,
}) => {
  const [playerCount, setPlayerCount] = useState<number>(mode === 'online' ? 4 : 6);
  const [selectedColorIdx, setSelectedColorIdx] = useState<number>(0);
  const [players, setPlayers] = useState<PlayerState[]>([]);
  const [turnIdx, setTurnIdx] = useState<number>(0);
  const [diceValues, setDiceValues] = useState<[number, number]>([6, 5]);
  const [dieSum, setDieSum] = useState<number | null>(null);
  const [lastWasPair, setLastWasPair] = useState(false);
  const [rolling, setRolling] = useState(false);
  const [awaitingMove, setAwaitingMove] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Tira los dados negros para arrancar');
  const [winner, setWinner] = useState<PlayerState | null>(null);
  const [chatMsgs, setChatMsgs] = useState<Array<{ id: string; sender: string; text: string }>>([
    { id: 'sys-1', sender: 'Mesa', text: '¡Bienvenidos al Parchís Vértice Vivo! Solo mensajes positivos.' },
  ]);
  const [chatInput, setChatInput] = useState('');
  const [chatNotice, setChatNotice] = useState<string | null>(null);

  const trackPerPlayer = 8;
  const trackLen = useMemo(() => Math.max(32, playerCount * trackPerPlayer), [playerCount]);
  const safeSquares = useMemo(() => {
    const s = new Set<number>();
    for (let i = 0; i < playerCount; i += 1) {
      s.add(i * trackPerPlayer);
      s.add((i * trackPerPlayer + 4) % trackLen);
    }
    return s;
  }, [playerCount, trackLen]);

  const initGame = useCallback(
    (count: number, humanColorIdx: number, broadcastIt = true) => {
      const palette = [
        COLOR_PALETTE[humanColorIdx],
        ...COLOR_PALETTE.filter((_, i) => i !== humanColorIdx),
      ];
      const nextPlayers: PlayerState[] = Array.from({ length: count }).map((_, i) => ({
        idx: i,
        name:
          i === 0
            ? player1Name
            : mode === 'online' && i === 1
              ? player2Name
              : `CPU ${i + 1}`,
        colorHex: palette[i].hex,
        colorDark: palette[i].dark,
        colorLight: palette[i].light,
        colorName: palette[i].label,
        isHuman: mode === 'online' ? i === 0 || i === 1 : i === 0,
        pieces: Array(PIECES_PER_PLAYER).fill(-1),
      }));
      setPlayers(nextPlayers);
      setTurnIdx(0);
      setDieSum(null);
      setLastWasPair(false);
      setAwaitingMove(false);
      setWinner(null);
      setStatusMsg(`Turno de ${nextPlayers[0].name} · Tira los dados`);
      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'parchis:reset',
          payload: { count, humanColorIdx, by: role },
        });
      }
    },
    [mode, player1Name, player2Name, role, roomChannel]
  );

  useEffect(() => {
    initGame(playerCount, selectedColorIdx, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toGlobalSquare = useCallback(
    (pIdx: number, relStep: number) => (pIdx * trackPerPlayer + relStep) % trackLen,
    [trackLen]
  );

  const canPieceMove = useCallback(
    (pieceStep: number, total: number, isPair: boolean) => {
      if (pieceStep === -1) return isPair || total >= 10 || total === 5 || total === 6;
      if (pieceStep >= trackLen + HOME_STEPS) return false;
      return pieceStep + total <= trackLen + HOME_STEPS;
    },
    [trackLen]
  );

  const applyMove = useCallback(
    (pIdx: number, pieceIdx: number, total: number, wasPair: boolean, broadcastIt = true) => {
      setPlayers((prev) => {
        const cloned = prev.map((p) => ({ ...p, pieces: [...p.pieces] }));
        const mover = cloned[pIdx];
        if (!mover) return prev;
        const curStep = mover.pieces[pieceIdx];
        const nextStep = curStep === -1 ? 0 : curStep + total;
        mover.pieces[pieceIdx] = nextStep;

        let capturedName: string | null = null;
        if (nextStep >= 0 && nextStep < trackLen) {
          const globalSq = toGlobalSquare(pIdx, nextStep);
          if (!safeSquares.has(globalSq)) {
            cloned.forEach((other, oIdx) => {
              if (oIdx === pIdx) return;
              other.pieces = other.pieces.map((op) => {
                if (op >= 0 && op < trackLen && toGlobalSquare(oIdx, op) === globalSq) {
                  capturedName = other.name;
                  return -1;
                }
                return op;
              });
            });
          }
        }

        const didWin = mover.pieces.every((s) => s >= trackLen + HOME_STEPS);
        if (didWin) {
          setWinner(mover);
          setStatusMsg(`¡${mover.name} ganó el Parchís!`);
          arcadeSfx.victory(muted);
          recordAuditEvent(`${mover.name} ganó en el juego Parchís (${cloned.length} jugadores)`, 'juego', mover.name);
          onMatchFinished?.(pIdx === 0 ? 'p1' : 'p2', 350);
        } else if (capturedName) {
          arcadeSfx.captureOrHit(muted);
          setStatusMsg(`¡${mover.name} comió ficha de ${capturedName}! Turno extra`);
        } else if (wasPair) {
          arcadeSfx.moveClick(muted);
          setStatusMsg(`¡Pares! ${mover.name} repite turno`);
        } else {
          arcadeSfx.moveClick(muted);
          const nextTurn = (pIdx + 1) % cloned.length;
          setTurnIdx(nextTurn);
          setStatusMsg(`Turno de ${cloned[nextTurn].name}`);
        }

        return cloned;
      });

      setAwaitingMove(false);
      setDieSum(null);
      setLastWasPair(false);

      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'parchis:move',
          payload: { pIdx, pieceIdx, die: total, wasPair, by: role },
        });
      }
    },
    [mode, muted, onMatchFinished, role, roomChannel, safeSquares, toGlobalSquare, trackLen]
  );

  const rollDice = useCallback(
    (forcedD1?: number, forcedD2?: number, broadcastIt = true) => {
      if (rolling || awaitingMove || winner) return;
      setRolling(true);
      arcadeSfx.diceRoll(muted);
      const d1 = forcedD1 ?? Math.floor(Math.random() * 6) + 1;
      const d2 = forcedD2 ?? Math.floor(Math.random() * 6) + 1;
      const total = d1 + d2;
      const isPair = d1 === d2;
      window.setTimeout(() => {
        setRolling(false);
        setDiceValues([d1, d2]);
        const curPlayer = players[turnIdx];
        if (!curPlayer) return;
        const movable = curPlayer.pieces.some((step) => canPieceMove(step, total, isPair));
        if (!movable) {
          const nextTurn = (turnIdx + 1) % players.length;
          setTurnIdx(nextTurn);
          setStatusMsg(`${curPlayer.name} sacó ${d1}+${d2} (${total}) sin jugada · Turno de ${players[nextTurn].name}`);
          setAwaitingMove(false);
          setDieSum(null);
          setLastWasPair(false);
        } else {
          setDieSum(total);
          setLastWasPair(isPair);
          setAwaitingMove(true);
          setStatusMsg(
            `${curPlayer.name} sacó ${d1}+${d2} = ${total}${isPair ? ' (¡PARES!)' : ''} · Toca una ficha brillante`
          );
        }

        if (broadcastIt && mode === 'online' && roomChannel) {
          roomChannel.send({
            type: 'broadcast',
            event: 'parchis:roll',
            payload: { d1, d2, by: role },
          });
        }
      }, 380);
    },
    [awaitingMove, canPieceMove, mode, muted, players, role, rolling, roomChannel, turnIdx, winner]
  );

  // Online sync listener
  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;
    roomChannel
      .on('broadcast', { event: 'parchis:roll' }, ({ payload }) => {
        if (!payload || payload.by === role) return;
        rollDice(Number(payload.d1) || 1, Number(payload.d2) || 1, false);
      })
      .on('broadcast', { event: 'parchis:move' }, ({ payload }) => {
        if (!payload || payload.by === role) return;
        applyMove(
          Number(payload.pIdx) || 0,
          Number(payload.pieceIdx) || 0,
          Number(payload.die) || 2,
          Boolean(payload.wasPair),
          false
        );
      })
      .on('broadcast', { event: 'parchis:chat' }, ({ payload }) => {
        if (!payload || !payload.text) return;
        setChatMsgs((prev) => [
          ...prev.slice(-24),
          { id: `${Date.now()}-${Math.random()}`, sender: String(payload.sender || 'Jugador'), text: String(payload.text) },
        ]);
      })
      .on('broadcast', { event: 'parchis:reset' }, ({ payload }) => {
        if (!payload || payload.by === role) return;
        initGame(Number(payload.count) || 4, Number(payload.humanColorIdx) || 0, false);
      });
  }, [applyMove, initGame, mode, role, rollDice, roomChannel]);

  const activePlayer = players[turnIdx];
  const isMyTurn =
    mode === 'cpu'
      ? activePlayer?.idx === 0
      : role === 'host'
        ? activePlayer?.idx === 0
        : activePlayer?.idx === 1;

  // Automated CPU turns
  useEffect(() => {
    if (winner || !activePlayer || activePlayer.isHuman) return;
    if (!awaitingMove && !rolling) {
      const t = window.setTimeout(() => rollDice(), 680);
      return () => window.clearTimeout(t);
    }
    if (awaitingMove && dieSum !== null) {
      const t = window.setTimeout(() => {
        const candidates = activePlayer.pieces
          .map((step, i) => ({ step, i }))
          .filter(({ step }) => canPieceMove(step, dieSum, lastWasPair));
        if (candidates.length > 0) {
          candidates.sort((a, b) => b.step - a.step);
          applyMove(turnIdx, candidates[0].i, dieSum, lastWasPair, false);
        }
      }, 620);
      return () => window.clearTimeout(t);
    }
  }, [activePlayer, applyMove, awaitingMove, canPieceMove, dieSum, lastWasPair, rollDice, rolling, turnIdx, winner]);

  // Dynamic octagonal/polygonal board geometry (viewBox 600x600 on deep black background)
  const CX = 300;
  const CY = 300;
  const sides = Math.max(4, playerCount);
  const R_FRAME = 282;
  const R_BASE_INNER = 256;
  const R_TRACK = 205;
  const R_HUB = 96;

  const polygonPoints = useCallback(
    (radius: number, offsetAngle = -Math.PI / 2 - Math.PI / sides) =>
      Array.from({ length: sides })
        .map((_, i) => {
          const a = offsetAngle + (i / sides) * Math.PI * 2;
          return `${CX + Math.cos(a) * radius},${CY + Math.sin(a) * radius}`;
        })
        .join(' '),
    [sides]
  );

  // Curved outer track coordinates mimicking Image 2 (Salida / Seguro rounded arches around the hub)
  const getTrackXY = useCallback(
    (globalSq: number) => {
      const armIdx = Math.floor(globalSq / trackPerPlayer);
      const local = globalSq % trackPerPlayer;
      const aStart = -Math.PI / 2 + (armIdx / sides) * Math.PI * 2;
      const aNext = -Math.PI / 2 + ((armIdx + 1) / sides) * Math.PI * 2;
      const t = local / trackPerPlayer;
      // Gently arch inward between player arms like the reference board
      const archDip = Math.sin(t * Math.PI) * 32;
      const r = R_TRACK - archDip;
      const ang = aStart + (aNext - aStart) * t;
      return { x: CX + Math.cos(ang) * r, y: CY + Math.sin(ang) * r, ang };
    },
    [sides]
  );

  const getHomeLaneXY = useCallback(
    (pIdx: number, stepInHome: number) => {
      const ang = -Math.PI / 2 + (pIdx / sides) * Math.PI * 2;
      const frac = (stepInHome + 1) / (HOME_STEPS + 1);
      const r = R_TRACK - (R_TRACK - R_HUB - 6) * frac;
      return { x: CX + Math.cos(ang) * r, y: CY + Math.sin(ang) * r, ang };
    },
    [sides]
  );

  const getBaseXY = useCallback(
    (pIdx: number, pieceIdx: number) => {
      const ang = -Math.PI / 2 + ((pIdx + 0.5) / sides) * Math.PI * 2;
      const bx = CX + Math.cos(ang) * (R_BASE_INNER - 24);
      const by = CY + Math.sin(ang) * (R_BASE_INNER - 24);
      const row = Math.floor(pieceIdx / 2);
      const col = pieceIdx % 2;
      const tx = -Math.sin(ang);
      const ty = Math.cos(ang);
      const rx = Math.cos(ang);
      const ry = Math.sin(ang);
      const spreadT = (col - 0.5) * 20;
      const spreadR = (row - 0.5) * 18;
      return { x: bx + tx * spreadT + rx * spreadR, y: by + ty * spreadT + ry * spreadR };
    },
    [sides]
  );

  const sendChat = (textRaw: string) => {
    const clean = textRaw.trim();
    if (!clean) return;
    if (!isPositiveMessage(clean)) {
      setChatNotice('Solo se permiten mensajes positivos y respetuosos en la mesa.');
      window.setTimeout(() => setChatNotice(null), 2600);
      return;
    }
    const sender = mode === 'online' && role === 'guest' ? player2Name : player1Name;
    const item = { id: `${Date.now()}`, sender, text: clean };
    setChatMsgs((prev) => [...prev.slice(-24), item]);
    setChatInput('');
    if (mode === 'online' && roomChannel) {
      roomChannel.send({ type: 'broadcast', event: 'parchis:chat', payload: { sender, text: clean } });
    }
  };

  return (
    <div
      className={
        fullscreen
          ? 'w-full h-full flex flex-col justify-between bg-[#050507] p-2 gap-2 text-white overflow-auto'
          : 'rounded-3xl bg-[#050507] border border-neutral-800 p-2.5 sm:p-4 space-y-3 text-white shadow-2xl'
      }
    >
      {/* Top Config Bar — Sleek Black Frame */}
      <div className="rounded-2xl bg-[#111116] border border-neutral-800 p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2 text-white text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <Users className="w-4 h-4 text-[#e91e8c]" />
          <label className="font-bold">Puestos:</label>
          <select
            value={playerCount}
            onChange={(e) => {
              const n = Number(e.target.value);
              setPlayerCount(n);
              initGame(n, selectedColorIdx, true);
            }}
            className="min-h-[32px] px-2.5 rounded-lg bg-[#09090c] border border-neutral-700 text-xs font-bold text-white"
          >
            {[2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <option key={n} value={n}>
                {n} jugadores ({n <= 4 ? 'clásico' : `${n} lados`})
              </option>
            ))}
          </select>

          <label className="font-bold ml-1">Tu ficha:</label>
          <div className="flex flex-wrap gap-1">
            {COLOR_PALETTE.map((c, idx) => (
              <button
                key={c.id}
                type="button"
                title={c.label}
                onClick={() => {
                  setSelectedColorIdx(idx);
                  initGame(playerCount, idx, true);
                }}
                className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                  selectedColorIdx === idx ? 'border-white scale-115 shadow-lg' : 'border-neutral-700 opacity-75 hover:opacity-100'
                }`}
                style={{ backgroundColor: c.hex }}
              />
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={() => initGame(playerCount, selectedColorIdx, true)}
          className="min-h-[32px] px-3 rounded-xl bg-gradient-to-r from-[#e91e8c] to-[#0077d4] hover:brightness-110 font-bold inline-flex items-center gap-1 cursor-pointer shadow"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          <span>Nueva mesa</span>
        </button>
      </div>

      {/* Main Board (Pure Black Background!) + Side Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
        <div className="lg:col-span-2 rounded-3xl bg-[#050507] border-2 border-neutral-800 p-1.5 sm:p-3 shadow-[0_12px_40px_rgba(0,0,0,0.9)] relative">
          <svg viewBox="0 0 600 600" className="w-full max-w-[590px] mx-auto block select-none">
            <defs>
              {/* Glossy hub gradient inspired by Image 2 */}
              <radialGradient id="parchisHubGrad" cx="35%" cy="30%" r="75%">
                <stop offset="0%" stopColor="#ec4899" />
                <stop offset="50%" stopColor="#7c1fa2" />
                <stop offset="100%" stopColor="#1e3a8a" />
              </radialGradient>
              {/* Glossy 3D gradients for each pawn color */}
              {COLOR_PALETTE.map((c) => (
                <linearGradient key={c.id} id={`pawn-${c.hex.replace('#', '')}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#ffffff" stopOpacity={0.35} />
                  <stop offset="28%" stopColor={c.hex} />
                  <stop offset="100%" stopColor={c.dark} />
                </linearGradient>
              ))}
            </defs>

            {/* Outer Black Board Bevel (Image 2 style) */}
            <polygon
              points={polygonPoints(R_FRAME)}
              fill="#0b0b0f"
              stroke="#1f1f26"
              strokeWidth="12"
              strokeLinejoin="round"
            />
            <polygon
              points={polygonPoints(R_FRAME - 12)}
              fill="#111117"
              stroke="#000000"
              strokeWidth="4"
              strokeLinejoin="round"
            />

            {/* Colored Player Home Wedges */}
            {players.map((pl) => {
              const a0 = -Math.PI / 2 + (pl.idx / sides) * Math.PI * 2;
              const a1 = -Math.PI / 2 + ((pl.idx + 1) / sides) * Math.PI * 2;
              const p1x = CX + Math.cos(a0) * R_BASE_INNER;
              const p1y = CY + Math.sin(a0) * R_BASE_INNER;
              const p2x = CX + Math.cos(a1) * R_BASE_INNER;
              const p2y = CY + Math.sin(a1) * R_BASE_INNER;
              return (
                <polygon
                  key={`wedge-${pl.idx}`}
                  points={`${CX},${CY} ${p1x},${p1y} ${p2x},${p2y}`}
                  fill={pl.colorHex}
                  opacity={0.92}
                  stroke="#050507"
                  strokeWidth="3"
                />
              );
            })}

            {/* Crisp White Track Path backing (exact contrast of Image 2 on black frame) */}
            <path
              d={
                Array.from({ length: trackLen })
                  .map((_, sq) => {
                    const { x, y } = getTrackXY(sq);
                    return `${sq === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                  })
                  .join(' ') + ' Z'
              }
              fill="none"
              stroke="#ffffff"
              strokeWidth={trackLen > 56 ? 26 : 32}
              strokeLinejoin="round"
              strokeLinecap="round"
            />

            {/* White Curved Cells + Salida & Seguro labels */}
            {Array.from({ length: trackLen }).map((_, sq) => {
              const { x, y, ang } = getTrackXY(sq);
              const isSalida = sq % trackPerPlayer === 0;
              const isSeguro = !isSalida && safeSquares.has(sq);
              const ownerIdx = Math.floor(sq / trackPerPlayer);
              const ownerColor = players[ownerIdx]?.colorHex || '#111117';
              const deg = (ang * 180) / Math.PI + 90;
              return (
                <g key={`sq-${sq}`}>
                  <circle
                    cx={x}
                    cy={y}
                    r={trackLen > 56 ? 10.5 : 13}
                    fill={isSalida ? ownerColor : isSeguro ? '#18181f' : '#ffffff'}
                    stroke="#0b0b0f"
                    strokeWidth="1.5"
                  />
                  {isSalida && (
                    <text
                      x={x}
                      y={y + 2.5}
                      textAnchor="middle"
                      fontSize="5.2"
                      fontWeight="900"
                      fill="#ffffff"
                      transform={`rotate(${deg} ${x} ${y})`}
                    >
                      Salida
                    </text>
                  )}
                  {isSeguro && (
                    <text
                      x={x}
                      y={y + 2.5}
                      textAnchor="middle"
                      fontSize="5"
                      fontWeight="900"
                      fill="#ffe14d"
                      transform={`rotate(${deg} ${x} ${y})`}
                    >
                      Seguro
                    </text>
                  )}
                </g>
              );
            })}

            {/* Bold Colored Home Lanes leading straight into the center hub */}
            {players.map((pl) =>
              Array.from({ length: HOME_STEPS }).map((_, step) => {
                const { x, y, ang } = getHomeLaneXY(pl.idx, step);
                const deg = (ang * 180) / Math.PI + 90;
                return (
                  <g key={`h-${pl.idx}-${step}`} transform={`rotate(${deg} ${x} ${y})`}>
                    <rect
                      x={x - 13}
                      y={y - 9}
                      width={26}
                      height={18}
                      rx={4}
                      fill={pl.colorHex}
                      stroke="#ffffff"
                      strokeWidth="1.8"
                    />
                  </g>
                );
              })
            )}

            {/* Central Magenta-Purple-Blue Hub ("Vértice Vivo") */}
            <circle cx={CX} cy={CY} r={R_HUB} fill="url(#parchisHubGrad)" stroke="#050507" strokeWidth="6" />
            <circle cx={CX} cy={CY} r={R_HUB - 10} fill="none" stroke="rgba(255,255,255,0.28)" strokeWidth="2" strokeDasharray="6 6" />
            <text x={CX} y={CY - 8} textAnchor="middle" fill="#ffffff" fontSize="22" fontWeight="900" letterSpacing="1">
              VV
            </text>
            <text x={CX} y={CY + 14} textAnchor="middle" fill="#fde047" fontSize="11" fontWeight="900" letterSpacing="0.8">
              VÉRTICE VIVO
            </text>
            <text x={CX} y={CY + 30} textAnchor="middle" fill="#e2e8f0" fontSize="8.5" fontWeight="700">
              PARCHÍS {sides} PUESTOS
            </text>

            {/* Glossy 3D Pawn Tokens (Image 1) */}
            {players.map((pl) =>
              pl.pieces.map((step, pIdx) => {
                let coords = { x: CX, y: CY };
                if (step === -1) coords = getBaseXY(pl.idx, pIdx);
                else if (step < trackLen) coords = getTrackXY(toGlobalSquare(pl.idx, step));
                else if (step < trackLen + HOME_STEPS) coords = getHomeLaneXY(pl.idx, step - trackLen);
                else {
                  const ang = (pl.idx / players.length) * Math.PI * 2;
                  coords = { x: CX + Math.cos(ang) * 44, y: CY + Math.sin(ang) * 44 };
                }

                const movable =
                  isMyTurn && awaitingMove && dieSum !== null && pl.idx === turnIdx && canPieceMove(step, dieSum, lastWasPair);

                return (
                  <PawnSvgToken
                    key={`p-${pl.idx}-${pIdx}`}
                    x={coords.x}
                    y={coords.y}
                    colorHex={pl.colorHex}
                    colorDark={pl.colorDark}
                    scale={trackLen > 56 ? 0.92 : 1.06}
                    movable={movable}
                    title={`${pl.name} · Ficha ${pIdx + 1}`}
                    onClick={() => {
                      if (movable && dieSum !== null) applyMove(pl.idx, pIdx, dieSum, lastWasPair, true);
                    }}
                  />
                );
              })
            )}
          </svg>

          {winner && (
            <div className="absolute inset-0 rounded-3xl bg-black/85 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-4 text-center text-white">
              <Trophy className="w-14 h-14 text-[#ffd62e]" />
              <h3 className="font-display font-black text-2xl sm:text-3xl text-[#ffd62e]">
                ¡Ganó {winner.name}!
              </h3>
              <button
                type="button"
                onClick={() => initGame(playerCount, selectedColorIdx, true)}
                className="min-h-[44px] px-6 rounded-xl bg-gradient-to-r from-[#e91e8c] to-[#0077d4] text-white font-black text-sm cursor-pointer shadow-lg"
              >
                Jugar otra vez
              </button>
            </div>
          )}
        </div>

        {/* Right Side: Black 3D Dice + Players + Positive Chat (Dark Obsidian Theme) */}
        <div className="space-y-3">
          <div className="rounded-2xl bg-[#111116] border border-neutral-800 p-4 text-center space-y-3">
            <p className="text-xs font-extrabold text-[#fde047]">{statusMsg}</p>

            {/* Twin Glossy Black Dice (Image 1) */}
            <div className="flex items-center justify-center gap-3 py-1">
              <BlackDieFace value={diceValues[0]} rolling={rolling} />
              <BlackDieFace value={diceValues[1]} rolling={rolling} />
            </div>

            <p className="text-[11px] font-bold text-neutral-300 tabular-nums">
              Suma: <span className="text-white font-black">{diceValues[0] + diceValues[1]}</span>
              {diceValues[0] === diceValues[1] && !rolling && (
                <span className="ml-2 px-2 py-0.5 rounded-full bg-[#e91e8c] text-white text-[10px] font-black">
                  PARES
                </span>
              )}
            </p>

            <button
              type="button"
              disabled={!isMyTurn || rolling || awaitingMove || Boolean(winner)}
              onClick={() => rollDice()}
              className="w-full min-h-[48px] px-5 rounded-2xl bg-gradient-to-r from-[#e91e8c] via-[#9333ea] to-[#0077d4] border border-white/30 text-white font-display font-black text-sm inline-flex items-center justify-center gap-2 shadow-lg cursor-pointer disabled:opacity-40"
            >
              <Dices className="w-5 h-5" />
              <span>{awaitingMove ? 'Toca una ficha brillante' : 'Tirar dados negros'}</span>
            </button>

            <div className="grid grid-cols-2 gap-1.5 text-left text-[11px]">
              {players.map((pl) => (
                <div
                  key={pl.idx}
                  className={`rounded-xl px-2.5 py-1.5 border flex items-center gap-2 ${
                    pl.idx === turnIdx
                      ? 'border-[#fde047] bg-[#1f1c12] font-extrabold text-white'
                      : 'border-neutral-800 bg-[#0b0b0e] text-neutral-300'
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/50 shrink-0 shadow-xs"
                    style={{ backgroundColor: pl.colorHex }}
                  />
                  <span className="truncate flex-1">{pl.name}</span>
                  <span className="tabular-nums text-[10px] text-[#fde047]">
                    {pl.pieces.filter((s) => s >= trackLen + HOME_STEPS).length}/{PIECES_PER_PLAYER}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Positive-only Moderated Chat */}
          <div className="rounded-2xl bg-[#111116] border border-neutral-800 p-3 space-y-2">
            <p className="text-xs font-extrabold flex items-center gap-1.5 text-[#fde047]">
              <MessageSquareHeart className="w-4 h-4 text-[#e91e8c]" />
              <span>Chat positivo de la mesa</span>
            </p>
            <div className="max-h-28 overflow-y-auto space-y-1 text-[11px] text-neutral-200">
              {chatMsgs.map((m) => (
                <p key={m.id} className="leading-snug">
                  <b className="text-[#e91e8c]">{m.sender}:</b> {m.text}
                </p>
              ))}
            </div>
            <div className="flex flex-wrap gap-1">
              {POSITIVE_EMOTES.map((em) => (
                <button
                  key={em}
                  type="button"
                  onClick={() => sendChat(em)}
                  className="px-2 py-0.5 rounded-lg bg-[#1c1c24] hover:bg-[#2a2a36] border border-neutral-700 text-[10px] font-bold text-neutral-200 cursor-pointer"
                >
                  {em}
                </button>
              ))}
            </div>
            {chatNotice && <p className="text-[10px] font-bold text-amber-400">{chatNotice}</p>}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendChat(chatInput);
              }}
              className="flex gap-1.5"
            >
              <input
                type="text"
                maxLength={120}
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Mensaje positivo..."
                className="flex-1 min-h-[34px] px-2.5 rounded-xl border border-neutral-700 bg-[#09090c] text-white text-xs placeholder:text-neutral-500"
              />
              <button
                type="submit"
                className="min-h-[34px] px-3 rounded-xl bg-[#e91e8c] hover:bg-[#d1197d] text-white text-xs font-bold cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
};
