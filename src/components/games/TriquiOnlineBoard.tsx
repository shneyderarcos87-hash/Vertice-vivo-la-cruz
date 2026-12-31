import React, { useCallback, useEffect, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Grid3X3, RotateCcw, Trophy } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { showAppPopup } from '../../lib/appNotice';
import { RetroGamepad } from './RetroGamepad';

type CellValue = 'X' | 'O' | null;

interface TriquiOnlineBoardProps {
  mode: 'online' | 'cpu';
  role: 'host' | 'guest';
  roomChannel: RealtimeChannel | null;
  player1Name: string;
  player2Name: string;
  muted: boolean;
  onMatchFinished?: (winner: 'p1' | 'p2' | 'draw', score1: number, score2: number) => void;
}

const WIN_LINES: number[][] = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

function checkWinner(board: CellValue[]): { winner: 'X' | 'O' | 'draw' | null; line: number[] } {
  for (const line of WIN_LINES) {
    const [a, b, c] = line;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { winner: board[a], line };
    }
  }
  if (board.every((cell) => cell !== null)) {
    return { winner: 'draw', line: [] };
  }
  return { winner: null, line: [] };
}

function pickBestCpuMove(board: CellValue[]): number {
  const empty = board.map((v, i) => (v === null ? i : -1)).filter((i) => i !== -1);
  if (empty.length === 0) return -1;

  // Win if possible ('O')
  for (const idx of empty) {
    const next = [...board];
    next[idx] = 'O';
    if (checkWinner(next).winner === 'O') return idx;
  }
  // Block player ('X')
  for (const idx of empty) {
    const next = [...board];
    next[idx] = 'X';
    if (checkWinner(next).winner === 'X') return idx;
  }
  if (board[4] === null) return 4;
  const corners = [0, 2, 6, 8].filter((i) => board[i] === null);
  if (corners.length > 0) return corners[Math.floor(Math.random() * corners.length)];
  return empty[Math.floor(Math.random() * empty.length)];
}

export const TriquiOnlineBoard: React.FC<TriquiOnlineBoardProps> = ({
  mode,
  role,
  roomChannel,
  player1Name,
  player2Name,
  muted,
  onMatchFinished,
}) => {
  const [cursorIdx, setCursorIdx] = useState<number>(4);
  const [isPaused, setIsPaused] = useState(false);
  const [board, setBoard] = useState<CellValue[]>(Array(9).fill(null));
  const [turn, setTurn] = useState<'X' | 'O'>('X');
  const [winState, setWinState] = useState<{ winner: 'X' | 'O' | 'draw' | null; line: number[] }>({
    winner: null,
    line: [],
  });
  const [scoreX, setScoreX] = useState(0);
  const [scoreO, setScoreO] = useState(0);
  const [draws, setDraws] = useState(0);

  const mySymbol: 'X' | 'O' = mode === 'online' && role === 'guest' ? 'O' : 'X';
  const isMyTurn = !winState.winner && (mode === 'cpu' ? turn === 'X' : turn === mySymbol);

  const applyMove = useCallback(
    (index: number, symbol: 'X' | 'O', prevBoard: CellValue[]) => {
      if (prevBoard[index] !== null) return;
      const next = [...prevBoard];
      next[index] = symbol;
      const result = checkWinner(next);

      setBoard(next);
      setWinState(result);

      if (result.winner === 'X') {
        const nextSx = scoreX + 1;
        setScoreX(nextSx);
        arcadeSfx.victory(muted);
        showAppPopup({
          tone: 'victory',
          badge: 'Triqui',
          title: `¡Ganó ${player1Name} (X)!`,
          body: `Marcador: ${nextSx} - ${scoreO}`,
        });
        onMatchFinished?.('p1', nextSx, scoreO);
      } else if (result.winner === 'O') {
        const nextSo = scoreO + 1;
        setScoreO(nextSo);
        arcadeSfx.victory(muted);
        showAppPopup({
          tone: mode === 'cpu' ? 'defeat' : 'victory',
          badge: 'Triqui',
          title: `¡Ganó ${player2Name} (O)!`,
          body: `Marcador: ${scoreX} - ${nextSo}`,
        });
        onMatchFinished?.('p2', scoreX, nextSo);
      } else if (result.winner === 'draw') {
        setDraws((d) => d + 1);
        arcadeSfx.captureOrHit(muted);
        showAppPopup({
          tone: 'info',
          badge: 'Triqui',
          title: '¡Empate!',
          body: 'Nadie completó línea. ¡Juega la revancha!',
        });
        onMatchFinished?.('draw', scoreX, scoreO);
      } else {
        setTurn(symbol === 'X' ? 'O' : 'X');
        arcadeSfx.moveClick(muted);
      }
      return next;
    },
    [muted, onMatchFinished, scoreO, scoreX]
  );

  const handleReset = useCallback(
    (broadcast = true) => {
      setBoard(Array(9).fill(null));
      setTurn('X');
      setWinState({ winner: null, line: [] });
      if (broadcast && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'triqui:reset',
          payload: { by: role },
        });
      }
    },
    [mode, role, roomChannel]
  );

  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;

    const onMove = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      const idx = Number(payload.index);
      const sym = (payload.symbol as 'X' | 'O') || (role === 'host' ? 'O' : 'X');
      if (Number.isInteger(idx) && idx >= 0 && idx < 9) {
        setBoard((cur) => {
          if (cur[idx] !== null) return cur;
          const next = [...cur];
          next[idx] = sym;
          const res = checkWinner(next);
          setWinState(res);
          if (res.winner === 'X') {
            setScoreX((s) => s + 1);
            arcadeSfx.victory(muted);
            showAppPopup({
              tone: role === 'host' ? 'victory' : 'defeat',
              badge: 'Triqui Online',
              title: `¡Ganó ${player1Name} (X)!`,
              body: 'Partida finalizada. Pulsa Revancha para jugar otra vez.',
            });
            onMatchFinished?.('p1', scoreX + 1, scoreO);
          } else if (res.winner === 'O') {
            setScoreO((s) => s + 1);
            arcadeSfx.victory(muted);
            showAppPopup({
              tone: role === 'guest' ? 'victory' : 'defeat',
              badge: 'Triqui Online',
              title: `¡Ganó ${player2Name} (O)!`,
              body: 'Partida finalizada. Pulsa Revancha para jugar otra vez.',
            });
            onMatchFinished?.('p2', scoreX, scoreO + 1);
          } else if (res.winner === 'draw') {
            setDraws((d) => d + 1);
            arcadeSfx.captureOrHit(muted);
            showAppPopup({
              tone: 'info',
              badge: 'Triqui Online',
              title: '¡Empate!',
              body: 'Tablero completo sin ganador.',
            });
            onMatchFinished?.('draw', scoreX, scoreO);
          } else {
            setTurn(sym === 'X' ? 'O' : 'X');
            arcadeSfx.moveClick(muted);
          }
          return next;
        });
      }
    };

    const onReset = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      handleReset(false);
    };

    roomChannel
      .on('broadcast', { event: 'triqui:move' }, onMove)
      .on('broadcast', { event: 'triqui:reset' }, onReset);
  }, [handleReset, mode, muted, onMatchFinished, role, roomChannel, scoreO, scoreX]);

  // CPU response
  useEffect(() => {
    if (mode !== 'cpu' || turn !== 'O' || winState.winner) return;
    const timer = setTimeout(() => {
      const cpuIdx = pickBestCpuMove(board);
      if (cpuIdx !== -1) {
        applyMove(cpuIdx, 'O', board);
      }
    }, 380);
    return () => clearTimeout(timer);
  }, [applyMove, board, mode, turn, winState.winner]);

  const handleCellClick = (index: number) => {
    if (!isMyTurn || board[index] !== null || winState.winner) return;
    const next = applyMove(index, mySymbol, board);
    if (next && mode === 'online' && roomChannel) {
      roomChannel.send({
        type: 'broadcast',
        event: 'triqui:move',
        payload: { by: role, index, symbol: mySymbol },
      });
    }
  };

  return (
    <div className="rounded-3xl bg-[#111820] text-white p-5 sm:p-6 border border-slate-800 space-y-5">
      {/* Header & Prominent Victory Counter */}
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
          <div className="flex items-center gap-2">
            <Grid3X3 className="w-4 h-4 text-[#16b84e]" />
            <span className="font-bold">Triqui 1v1 en Línea · Contador de Victorias</span>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2.5 text-center">
          <div className="rounded-2xl bg-emerald-950/75 border border-emerald-600/70 p-2.5">
            <p className="text-[10px] uppercase font-bold text-emerald-300 truncate">
              X · {player1Name}
            </p>
            <p className="font-display text-2xl sm:text-3xl font-black text-[#16b84e] tabular-nums leading-tight">
              {scoreX}
            </p>
            <p className="text-[10px] text-emerald-200/80">victorias</p>
          </div>
          <div className="rounded-2xl bg-slate-800/80 border border-slate-700 p-2.5">
            <p className="text-[10px] uppercase font-bold text-slate-300">Empates</p>
            <p className="font-display text-2xl sm:text-3xl font-black text-white tabular-nums leading-tight">
              {draws}
            </p>
            <p className="text-[10px] text-slate-400">tablas</p>
          </div>
          <div className="rounded-2xl bg-amber-950/70 border border-amber-500/70 p-2.5">
            <p className="text-[10px] uppercase font-bold text-amber-200 truncate">
              O · {player2Name}
            </p>
            <p className="font-display text-2xl sm:text-3xl font-black text-[#ffd62e] tabular-nums leading-tight">
              {scoreO}
            </p>
            <p className="text-[10px] text-amber-200/80">victorias</p>
          </div>
        </div>
      </div>

      {/* Turn Indicator */}
      <div className="text-center">
        {winState.winner ? (
          <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 text-[#ffd62e] font-display font-bold text-sm">
            <Trophy className="w-4 h-4" />
            <span>
              {winState.winner === 'draw'
                ? 'Empate perfecto en el tablero'
                : `¡Ganó ${winState.winner === 'X' ? player1Name : player2Name} (${winState.winner})!`}
            </span>
          </div>
        ) : (
          <p className="text-xs sm:text-sm font-semibold text-slate-200">
            {isMyTurn
              ? `Tu turno (${mySymbol}) · Toca una casilla`
              : `Turno de ${turn === 'X' ? player1Name : player2Name} (${turn})...`}
          </p>
        )}
      </div>

      {/* 3x3 Touch-Friendly Grid with Larger 3D Symbols */}
      <div className="max-w-[360px] mx-auto grid grid-cols-3 gap-3">
        {board.map((cell, idx) => {
          const isWinCell = winState.line.includes(idx);
          return (
            <button
              key={idx}
              type="button"
              disabled={Boolean(cell) || !isMyTurn || Boolean(winState.winner)}
              onClick={() => handleCellClick(idx)}
              aria-label={`Casilla ${idx + 1}${cell ? `: ${cell}` : ''}`}
              className={`h-24 sm:h-28 rounded-2xl border-2 flex items-center justify-center transition-all cursor-pointer disabled:cursor-default ${
                cursorIdx === idx ? 'ring-2 ring-[#ffd62e] ring-offset-2 ring-offset-slate-950' : ''
              } ${
                isWinCell
                  ? 'bg-gradient-to-b from-[#1ed15c] to-[#0f7a34] border-[#ffd62e] shadow-[0_6px_0_#0a5223,0_10px_20px_rgba(22,184,78,0.45)] scale-[1.04]'
                  : cell === 'X'
                    ? 'bg-gradient-to-b from-emerald-950/90 to-[#062415] border-emerald-600/80 shadow-[0_6px_0_#04180e,inset_0_2px_6px_rgba(255,255,255,0.08)]'
                    : cell === 'O'
                      ? 'bg-gradient-to-b from-amber-950/90 to-[#241604] border-amber-500/80 shadow-[0_6px_0_#140c02,inset_0_2px_6px_rgba(255,255,255,0.08)]'
                      : 'bg-gradient-to-b from-slate-800 to-slate-900 border-slate-700 shadow-[0_6px_0_#0b0f14,inset_0_1px_2px_rgba(255,255,255,0.12)] hover:border-[#16b84e] active:translate-y-1 active:shadow-[0_2px_0_#0b0f14]'
              }`}
            >
              {cell === 'X' && (
                <svg
                  viewBox="0 0 100 100"
                  className="w-16 h-16 sm:w-[74px] sm:h-[74px] drop-shadow-[0_6px_6px_rgba(0,0,0,0.55)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={`xTop-${idx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={isWinCell ? '#ffffff' : '#6ee7b7'} />
                      <stop offset="52%" stopColor={isWinCell ? '#dcfce7' : '#16b84e'} />
                      <stop offset="100%" stopColor={isWinCell ? '#86efac' : '#0b6d2d'} />
                    </linearGradient>
                  </defs>
                  {/* 3D Extrusion Depth Layer */}
                  <g transform="translate(0, 7)">
                    <path
                      d="M22 22 L78 78 M78 22 L22 78"
                      stroke="#053817"
                      strokeWidth="19"
                      strokeLinecap="round"
                    />
                  </g>
                  {/* Main Metallic Front Face */}
                  <path
                    d="M22 22 L78 78 M78 22 L22 78"
                    stroke={`url(#xTop-${idx})`}
                    strokeWidth="18"
                    strokeLinecap="round"
                  />
                  {/* Specular Top Highlight */}
                  <path
                    d="M22 19 L78 75 M78 19 L22 75"
                    stroke="rgba(255,255,255,0.48)"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              )}
              {cell === 'O' && (
                <svg
                  viewBox="0 0 100 100"
                  className="w-16 h-16 sm:w-[74px] sm:h-[74px] drop-shadow-[0_6px_6px_rgba(0,0,0,0.55)]"
                  aria-hidden="true"
                >
                  <defs>
                    <linearGradient id={`oTop-${idx}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor={isWinCell ? '#ffffff' : '#fef08a'} />
                      <stop offset="48%" stopColor={isWinCell ? '#fee2e2' : '#ffd62e'} />
                      <stop offset="100%" stopColor={isWinCell ? '#f87171' : '#c27803'} />
                    </linearGradient>
                  </defs>
                  {/* 3D Extrusion Depth Layer */}
                  <circle
                    cx="50"
                    cy="57"
                    r="29"
                    fill="none"
                    stroke="#6b3d02"
                    strokeWidth="17"
                  />
                  {/* Main Glossy Torus Face */}
                  <circle
                    cx="50"
                    cy="50"
                    r="29"
                    fill="none"
                    stroke={`url(#oTop-${idx})`}
                    strokeWidth="16"
                  />
                  {/* Inner Rim Gloss */}
                  <circle
                    cx="50"
                    cy="48"
                    r="29"
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="3.5"
                    strokeDasharray="60 140"
                    strokeLinecap="round"
                  />
                </svg>
              )}
            </button>
          );
        })}
      </div>

      {/* Reset / Rematch */}
      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => handleReset(true)}
          className="min-h-[42px] px-5 py-2 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-bold text-xs inline-flex items-center gap-2 cursor-pointer"
        >
          <RotateCcw className="w-4 h-4" />
          <span>{winState.winner ? 'jugar revancha' : 'reiniciar tablero'}</span>
        </button>
      </div>

      {/* Unified Retro Gamepad Controller */}
      <RetroGamepad
        paused={isPaused}
        centerLabel={isPaused ? 'EN PAUSA' : `CASILLA ${cursorIdx + 1}`}
        onStart={() => {
          if (isPaused) {
            setIsPaused(false);
          } else {
            handleReset(true);
          }
        }}
        onPause={() => setIsPaused((v) => !v)}
        dpadLabels={{ up: 'Arriba', down: 'Abajo', left: 'Izquierda', right: 'Derecha' }}
        onDirectionPress={(dir) => {
          setCursorIdx((cur) => {
            const r = Math.floor(cur / 3);
            const c = cur % 3;
            const nr = dir === 'up' ? (r + 2) % 3 : dir === 'down' ? (r + 1) % 3 : r;
            const nc = dir === 'left' ? (c + 2) % 3 : dir === 'right' ? (c + 1) % 3 : c;
            return nr * 3 + nc;
          });
        }}
        actions={[
          {
            id: 'mark',
            label: 'Marcar',
            icon: <Grid3X3 className="w-4 h-4" />,
            disabled: !isMyTurn || Boolean(winState.winner) || Boolean(board[cursorIdx]),
            onPress: () => handleCellClick(cursorIdx),
          },
          {
            id: 'center',
            label: 'Centro',
            disabled: !isMyTurn || Boolean(winState.winner) || Boolean(board[4]),
            onPress: () => {
              setCursorIdx(4);
              handleCellClick(4);
            },
          },
          {
            id: 'corner',
            label: 'Esquina',
            disabled: !isMyTurn || Boolean(winState.winner),
            onPress: () => {
              const free = [0, 2, 6, 8].find((i) => !board[i]);
              if (free !== undefined) {
                setCursorIdx(free);
                handleCellClick(free);
              }
            },
          },
          {
            id: 'free',
            label: 'Libre',
            disabled: !isMyTurn || Boolean(winState.winner),
            onPress: () => {
              const free = board.findIndex((c) => !c);
              if (free !== -1) {
                setCursorIdx(free);
                handleCellClick(free);
              }
            },
          },
          {
            id: 'reset',
            label: winState.winner ? 'Revancha' : 'Nueva',
            icon: <RotateCcw className="w-4 h-4" />,
            onPress: () => handleReset(true),
          },
        ]}
      />
    </div>
  );
};
