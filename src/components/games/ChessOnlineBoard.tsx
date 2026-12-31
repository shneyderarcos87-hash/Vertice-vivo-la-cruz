import React, { useCallback, useEffect, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { Pause, Play, RotateCcw, Timer, Trophy } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';
import { notifyWarning, showAppPopup } from '../../lib/appNotice';
import { RetroGamepad } from './RetroGamepad';
import {
  applyRawMove,
  ChessBoard,
  ChessCoord,
  ChessPiece,
  createInitialChessBoard,
  formatChessNotation,
  getLegalMovesForSquare,
  hasAnyLegalMove,
  isKingInCheck,
  pickChessBotMove,
  PIECE_UNICODE,
  PieceColor,
} from '../../lib/chessEngine';

interface ClockPreset {
  id: '5+0' | '10+0' | '15+10';
  label: string;
  baseMs: number;
  incMs: number;
}

const CLOCK_PRESETS: ClockPreset[] = [
  { id: '5+0', label: '5+0', baseMs: 5 * 60 * 1000, incMs: 0 },
  { id: '10+0', label: '10+0', baseMs: 10 * 60 * 1000, incMs: 0 },
  { id: '15+10', label: '15+10', baseMs: 15 * 60 * 1000, incMs: 10 * 1000 },
];

function formatClock(ms: number): string {
  const safe = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface ChessOnlineBoardProps {
  mode: 'online' | 'cpu';
  role: 'host' | 'guest';
  roomChannel: RealtimeChannel | null;
  player1Name: string;
  player2Name: string;
  muted: boolean;
  onMatchFinished?: (winner: 'p1' | 'p2' | 'draw') => void;
}

export const ChessOnlineBoard: React.FC<ChessOnlineBoardProps> = ({
  mode,
  role,
  roomChannel,
  player1Name,
  player2Name,
  muted,
  onMatchFinished,
}) => {
  const [board, setBoard] = useState<ChessBoard>(() => createInitialChessBoard());
  const [turn, setTurn] = useState<PieceColor>('w');
  const [selected, setSelected] = useState<ChessCoord | null>(null);
  const [isPaused, setIsPaused] = useState(false);
  const [legalMoves, setLegalMoves] = useState<ChessCoord[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [capturedByWhite, setCapturedByWhite] = useState<ChessPiece[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<ChessPiece[]>([]);
  const [statusText, setStatusText] = useState<string>('Turno de blancas');
  const [winnerState, setWinnerState] = useState<'w' | 'b' | 'draw' | null>(null);
  const [pieces3D, setPieces3D] = useState<boolean>(true);
  const [boardTilt, setBoardTilt] = useState<boolean>(false);
  const [cursor, setCursor] = useState<ChessCoord>({ r: 6, c: 4 });
  const [lastMove, setLastMove] = useState<{ from: ChessCoord; to: ChessCoord } | null>(null);

  // Regulation chess clock (active by default in online VS mode, optional in CPU mode)
  const [presetId, setPresetId] = useState<ClockPreset['id']>('10+0');
  const currentPreset = CLOCK_PRESETS.find((p) => p.id === presetId) || CLOCK_PRESETS[1];
  const [whiteMs, setWhiteMs] = useState<number>(currentPreset.baseMs);
  const [blackMs, setBlackMs] = useState<number>(currentPreset.baseMs);
  const [clockEnabled, setClockEnabled] = useState<boolean>(mode === 'online');
  const [clockPaused, setClockPaused] = useState<boolean>(false);

  const myColor: PieceColor = mode === 'online' && role === 'guest' ? 'b' : 'w';
  const flipped = mode === 'online' && role === 'guest';

  // Ensure clock turns on automatically when entering an online 2-player match
  useEffect(() => {
    if (mode === 'online') {
      setClockEnabled(true);
    }
  }, [mode]);

  const broadcastClockState = useCallback(
    (nextWhiteMs: number, nextBlackMs: number, nextPaused: boolean, nextPreset: ClockPreset['id'], nextEnabled: boolean) => {
      if (mode !== 'online' || !roomChannel) return;
      roomChannel.send({
        type: 'broadcast',
        event: 'chess:clock',
        payload: {
          whiteMs: nextWhiteMs,
          blackMs: nextBlackMs,
          clockPaused: nextPaused,
          presetId: nextPreset,
          clockEnabled: nextEnabled,
          by: role,
        },
      });
    },
    [mode, role, roomChannel]
  );

  // Regulation countdown tick (100ms precision)
  useEffect(() => {
    if (!clockEnabled || clockPaused || winnerState) return;
    if (mode === 'cpu' && history.length === 0) return;

    const interval = window.setInterval(() => {
      if (turn === 'w') {
        setWhiteMs((prev) => {
          const next = Math.max(0, prev - 100);
          if (next === 0 && !winnerState) {
            setWinnerState('b');
            setStatusText('Tiempo agotado · Ganan Negras');
            arcadeSfx.victory(muted);
            showAppPopup({
              tone: 'defeat',
              badge: 'Tiempo agotado',
              title: '¡Ganan las Negras!',
              body: 'Se agotó el reloj de las piezas blancas.',
            });
            onMatchFinished?.('p2');
          }
          return next;
        });
      } else {
        setBlackMs((prev) => {
          const next = Math.max(0, prev - 100);
          if (next === 0 && !winnerState) {
            setWinnerState('w');
            setStatusText('Tiempo agotado · Ganan Blancas');
            arcadeSfx.victory(muted);
            showAppPopup({
              tone: 'victory',
              badge: 'Tiempo agotado',
              title: '¡Ganan las Blancas!',
              body: 'Se agotó el reloj de las piezas negras.',
            });
            onMatchFinished?.('p1');
          }
          return next;
        });
      }
    }, 100);

    return () => window.clearInterval(interval);
  }, [clockEnabled, clockPaused, history.length, mode, muted, onMatchFinished, turn, winnerState]);

  const toggleClockPause = useCallback(() => {
    if (winnerState) return;
    if (!clockEnabled) {
      setClockEnabled(true);
      setClockPaused(false);
      broadcastClockState(whiteMs, blackMs, false, presetId, true);
      arcadeSfx.moveClick(muted);
      return;
    }
    setClockPaused((prev) => {
      const next = !prev;
      broadcastClockState(whiteMs, blackMs, next, presetId, true);
      arcadeSfx.moveClick(muted);
      return next;
    });
  }, [blackMs, broadcastClockState, clockEnabled, muted, presetId, whiteMs, winnerState]);

  const applyClockPreset = useCallback(
    (nextId: ClockPreset['id']) => {
      const found = CLOCK_PRESETS.find((p) => p.id === nextId) || CLOCK_PRESETS[1];
      setPresetId(nextId);
      setWhiteMs(found.baseMs);
      setBlackMs(found.baseMs);
      setClockEnabled(true);
      setClockPaused(false);
      broadcastClockState(found.baseMs, found.baseMs, false, nextId, true);
      arcadeSfx.moveClick(muted);
    },
    [broadcastClockState, muted]
  );

  const executeMove = useCallback(
    (from: ChessCoord, to: ChessCoord, broadcastIt: boolean) => {
      const movingPiece = board[from.r][from.c];
      if (!movingPiece) return;

      const { nextBoard, captured, promoted } = applyRawMove(board, from, to);
      const notation = formatChessNotation(movingPiece, from, to, captured, promoted);
      const nextTurn: PieceColor = turn === 'w' ? 'b' : 'w';

      if (captured) {
        arcadeSfx.captureOrHit(muted);
        if (movingPiece.color === 'w') {
          setCapturedByWhite((prev) => [...prev, captured]);
        } else {
          setCapturedByBlack((prev) => [...prev, captured]);
        }
      } else {
        arcadeSfx.moveClick(muted);
      }

      // Fischer increment after move
      if (clockEnabled && currentPreset.incMs > 0) {
        if (turn === 'w') setWhiteMs((prev) => prev + currentPreset.incMs);
        else setBlackMs((prev) => prev + currentPreset.incMs);
      }

      setBoard(nextBoard);
      setLastMove({ from, to });
      setTurn(nextTurn);
      setSelected(null);
      setLegalMoves([]);
      setHistory((prev) => [...prev, notation]);

      const opponentInCheck = isKingInCheck(nextBoard, nextTurn);
      const opponentHasMoves = hasAnyLegalMove(nextBoard, nextTurn);

      if (!opponentHasMoves) {
        if (opponentInCheck) {
          const winColor = turn;
          setWinnerState(winColor);
          setStatusText(
            `Jaque mate · Ganan ${winColor === 'w' ? 'Blancas' : 'Negras'}`
          );
          arcadeSfx.victory(muted);
          showAppPopup({
            tone: winColor === 'w' ? 'victory' : 'defeat',
            badge: '¡Jaque mate!',
            title: winColor === 'w' ? '¡GANAN BLANCAS!' : '¡GANAN NEGRAS!',
            body: `Jaque mate definitivo al rey ${nextTurn === 'w' ? 'blanco' : 'negro'}.`,
          });
          if (broadcastIt || mode === 'cpu') {
            onMatchFinished?.(winColor === 'w' ? 'p1' : 'p2');
          }
        } else {
          setWinnerState('draw');
          setStatusText('Tablas por ahogado');
          showAppPopup({
            tone: 'info',
            badge: 'Empate',
            title: '¡Tablas por ahogado!',
            body: 'Ningún jugador tiene movimientos legales sin quedar en jaque.',
          });
          if (broadcastIt || mode === 'cpu') {
            onMatchFinished?.('draw');
          }
        }
      } else if (opponentInCheck) {
        arcadeSfx.checkAlert(muted);
        setStatusText(`¡Jaque! · Turno de ${nextTurn === 'w' ? 'blancas' : 'negras'}`);
        notifyWarning('¡JAQUE!', `El rey ${nextTurn === 'w' ? 'blanco' : 'negro'} está en jaque.`);
      } else {
        setStatusText(`Turno de ${nextTurn === 'w' ? 'blancas' : 'negras'}`);
      }

      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'chess:move',
          payload: { from, to, by: role, whiteMs, blackMs },
        });
      }
    },
    [blackMs, board, clockEnabled, currentPreset.incMs, mode, muted, onMatchFinished, role, roomChannel, turn, whiteMs]
  );

  const resetGame = useCallback(
    (broadcastReset = true) => {
      setBoard(createInitialChessBoard());
      setTurn('w');
      setSelected(null);
      setLegalMoves([]);
      setLastMove(null);
      setHistory([]);
      setCapturedByWhite([]);
      setCapturedByBlack([]);
      setStatusText('Turno de blancas');
      setWinnerState(null);
      setWhiteMs(currentPreset.baseMs);
      setBlackMs(currentPreset.baseMs);
      setClockPaused(false);

      if (broadcastReset && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'chess:reset',
          payload: { by: role, presetId },
        });
      }
    },
    [currentPreset.baseMs, mode, presetId, role, roomChannel]
  );

  // WebSocket listener for remote opponent moves & clock sync
  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;

    const handleMove = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      const from = payload.from as ChessCoord | undefined;
      const to = payload.to as ChessCoord | undefined;
      if (typeof payload.whiteMs === 'number') setWhiteMs(payload.whiteMs);
      if (typeof payload.blackMs === 'number') setBlackMs(payload.blackMs);
      if (from && to) {
        executeMove(from, to, false);
      }
    };

    const handleReset = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      resetGame(false);
    };

    const handleClock = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      if (typeof payload.whiteMs === 'number') setWhiteMs(payload.whiteMs);
      if (typeof payload.blackMs === 'number') setBlackMs(payload.blackMs);
      if (typeof payload.clockPaused === 'boolean') setClockPaused(payload.clockPaused);
      if (typeof payload.clockEnabled === 'boolean') setClockEnabled(payload.clockEnabled);
      if (payload.presetId === '5+0' || payload.presetId === '10+0' || payload.presetId === '15+10') {
        setPresetId(payload.presetId);
      }
    };

    roomChannel
      .on('broadcast', { event: 'chess:move' }, handleMove)
      .on('broadcast', { event: 'chess:reset' }, handleReset)
      .on('broadcast', { event: 'chess:clock' }, handleClock);
  }, [executeMove, mode, resetGame, role, roomChannel]);

  // CPU bot turn
  useEffect(() => {
    if (mode !== 'cpu' || turn !== 'b' || winnerState || (clockEnabled && clockPaused)) return;
    const timer = setTimeout(() => {
      const botMove = pickChessBotMove(board, 'b');
      if (botMove) {
        executeMove(botMove.from, botMove.to, false);
      }
    }, 520);
    return () => clearTimeout(timer);
  }, [board, clockEnabled, clockPaused, executeMove, mode, turn, winnerState]);

  const handleSquareClick = (r: number, c: number) => {
    if (winnerState) return;
    if (turn !== myColor) return;

    const clickedPiece = board[r][c];
    if (selected && legalMoves.some((m) => m.r === r && m.c === c)) {
      executeMove(selected, { r, c }, mode === 'online');
      return;
    }

    if (clickedPiece && clickedPiece.color === myColor) {
      setSelected({ r, c });
      setLegalMoves(getLegalMovesForSquare(board, r, c));
    } else {
      setSelected(null);
      setLegalMoves([]);
    }
  };

  const rows = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];
  const cols = flipped ? [7, 6, 5, 4, 3, 2, 1, 0] : [0, 1, 2, 3, 4, 5, 6, 7];

  const renderChessSvg = (type: ChessPiece['type'], color: PieceColor, is3D: boolean) => {
    const isWhite = color === 'w';
    const gradId = `cp-${color}-${type}`;
    const strokeColor = isWhite ? '#1e293b' : '#cbd5e1';
    const strokeWidth = is3D ? '1.8' : '1.4';
    const paths: Record<ChessPiece['type'], React.ReactNode> = {
      p: (
        <>
          <circle cx="22.5" cy="11.5" r="4.5" />
          <path d="M16 20c0-3.2 2.9-5.5 6.5-5.5S29 16.8 29 20c0 2.3-1.4 3.9-2.8 4.8 2.2 2.4 3.9 6 4.8 10.7H14c.9-4.7 2.6-8.3 4.8-10.7C17.4 23.9 16 22.3 16 20Z" />
          <rect x="11" y="35.5" width="23" height="4" rx="2" />
        </>
      ),
      r: (
        <>
          <path d="M11 10h4v4h4v-4h7v4h4v-4h4v8l-4 3v12l4 3v3.5H11V36l4-3V21l-4-3v-8Z" />
          <rect x="10" y="36" width="25" height="3.8" rx="1.8" />
        </>
      ),
      n: (
        <>
          <path d="M14 35.5c1-6.5 3.5-10.5 6.5-14-3.5 1-6.5 2-8.5 1-.8-3.8 1.5-8 5-10.5l-1-4 4.5 2.5C25 9.5 30 12 31.5 17c1.4 4.5 1 11.5 2 18.5H14Z" />
          <circle cx="20.5" cy="14.5" r="1.4" fill={isWhite ? '#1e293b' : '#f8fafc'} stroke="none" />
          <rect x="10" y="35.5" width="25" height="4" rx="1.8" />
        </>
      ),
      b: (
        <>
          <circle cx="22.5" cy="7.5" r="2.5" />
          <path d="M22.5 10c-5 4-7.5 8.5-7.5 12.5 0 3.2 1.8 5.2 3.8 6.5-2.5 2-4.2 4.2-4.8 6.8h17c-.6-2.6-2.3-4.8-4.8-6.8 2-1.3 3.8-3.3 3.8-6.5 0-4-2.5-8.5-7.5-12.5Z" />
          <path d="M22.5 17.5v6M19.5 20.5h6" stroke={isWhite ? '#334155' : '#e2e8f0'} strokeWidth="2" strokeLinecap="round" fill="none" />
          <rect x="10" y="35.5" width="25" height="4" rx="1.8" />
        </>
      ),
      q: (
        <>
          <circle cx="9" cy="13.5" r="2.2" />
          <circle cx="16" cy="9.5" r="2.2" />
          <circle cx="22.5" cy="7.5" r="2.4" />
          <circle cx="29" cy="9.5" r="2.2" />
          <circle cx="36" cy="13.5" r="2.2" />
          <path d="M10 16l4 10 2.5-14 6 13 6-13L31 26l4-10-3 19.5H13L10 16Z" />
          <rect x="10" y="35.5" width="25" height="4" rx="1.8" />
        </>
      ),
      k: (
        <>
          <path d="M22.5 4.5v7.5M18.8 8h7.4" stroke={isWhite ? '#1e293b' : '#f8fafc'} strokeWidth="2.8" strokeLinecap="round" fill="none" />
          <path d="M14.5 34.5c-2.8-3-4.8-7.5-4.8-11 0-4.2 3-7 6.8-7 2.5 0 4.6 1.4 6 3.5 1.4-2.1 3.5-3.5 6-3.5 3.8 0 6.8 2.8 6.8 7 0 3.5-2 8-4.8 11H14.5Z" />
          <rect x="10" y="35" width="25" height="4.2" rx="1.8" />
        </>
      ),
    };

    return (
      <svg
        viewBox="0 0 45 45"
        className={`w-[86%] h-[86%] transition-transform ${
          is3D ? 'drop-shadow-[0_4px_3px_rgba(0,0,0,0.52)]' : 'drop-shadow-[0_1px_1px_rgba(0,0,0,0.35)]'
        }`}
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
            {isWhite ? (
              <>
                <stop offset="0%" stopColor="#ffffff" />
                <stop offset="55%" stopColor="#e2e8f0" />
                <stop offset="100%" stopColor="#94a3b8" />
              </>
            ) : (
              <>
                <stop offset="0%" stopColor="#475569" />
                <stop offset="50%" stopColor="#1e293b" />
                <stop offset="100%" stopColor="#020617" />
              </>
            )}
          </linearGradient>
        </defs>
        {is3D && (
          <g
            transform="translate(0, 2.2)"
            fill={isWhite ? '#64748b' : '#000000'}
            opacity="0.55"
          >
            {paths[type]}
          </g>
        )}
        <g
          fill={`url(#${gradId})`}
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
        >
          {paths[type]}
        </g>
      </svg>
    );
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
      {/* Board Column */}
      <div className="lg:col-span-2 space-y-3">
        <div className="rounded-2xl bg-[#111820] text-white px-4 py-3 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs sm:text-sm font-bold">
              <span>♔ {player1Name}</span>
              <span className="text-slate-400 mx-2">vs</span>
              <span>♚ {player2Name}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPieces3D((v) => !v)}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  pieces3D
                    ? 'bg-emerald-600/30 border-emerald-400 text-emerald-200'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                {pieces3D ? 'Relieve 3D ✓' : 'Silueta plana'}
              </button>
              <button
                type="button"
                onClick={() => setBoardTilt((v) => !v)}
                className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                  boardTilt
                    ? 'bg-amber-500/25 border-amber-400 text-amber-200'
                    : 'bg-slate-800 border-slate-600 text-slate-300'
                }`}
              >
                {boardTilt ? 'Vista 3D ✓' : 'Vista plana'}
              </button>
              <span className="text-xs font-bold text-[#ffd62e]">{statusText}</span>
            </div>
          </div>

          {/* Regulation Chess Clock Bar (with Pause/Resume push-button) */}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
            <div className="flex items-center gap-2">
              <div
                className={`px-3 py-1.5 rounded-xl font-mono text-sm font-black tabular-nums border flex items-center gap-1.5 transition-all ${
                  turn === 'w' && clockEnabled && !clockPaused && !winnerState
                    ? 'bg-white text-slate-950 border-[#ffd62e] shadow-[0_0_12px_rgba(255,214,46,0.45)]'
                    : whiteMs < 30000
                      ? 'bg-red-950 text-red-200 border-red-400 animate-pulse'
                      : 'bg-slate-800 text-slate-200 border-slate-700'
                }`}
              >
                <span className="text-[11px]">♔</span>
                <span>{formatClock(whiteMs)}</span>
              </div>

              <div
                className={`px-3 py-1.5 rounded-xl font-mono text-sm font-black tabular-nums border flex items-center gap-1.5 transition-all ${
                  turn === 'b' && clockEnabled && !clockPaused && !winnerState
                    ? 'bg-slate-950 text-[#ffd62e] border-[#ffd62e] shadow-[0_0_12px_rgba(255,214,46,0.45)]'
                    : blackMs < 30000
                      ? 'bg-red-950 text-red-200 border-red-400 animate-pulse'
                      : 'bg-slate-800 text-slate-200 border-slate-700'
                }`}
              >
                <span className="text-[11px]">♚</span>
                <span>{formatClock(blackMs)}</span>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {CLOCK_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyClockPreset(p.id)}
                  className={`min-h-[30px] px-2 rounded-lg text-[10px] font-black border cursor-pointer tabular-nums ${
                    presetId === p.id && clockEnabled
                      ? 'bg-sky-600 border-sky-300 text-white'
                      : 'bg-slate-800 border-slate-600 text-slate-300 hover:border-slate-400'
                  }`}
                >
                  {p.label}
                </button>
              ))}

              <button
                type="button"
                onClick={toggleClockPause}
                disabled={Boolean(winnerState)}
                className={`min-h-[32px] px-3 rounded-xl text-[11px] font-black inline-flex items-center gap-1.5 border cursor-pointer disabled:opacity-45 shadow-xs ${
                  !clockEnabled || clockPaused
                    ? 'bg-[#16b84e] hover:bg-[#13a043] border-emerald-200 text-white'
                    : 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950'
                }`}
              >
                {!clockEnabled || clockPaused ? (
                  <>
                    <Play className="w-3.5 h-3.5 fill-current" />
                    <span>Activar tiempo</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5 fill-current" />
                    <span>Detener tiempo</span>
                  </>
                )}
              </button>
              {mode === 'online' && (
                <span className="text-[10px] font-bold text-sky-300 inline-flex items-center gap-1">
                  <Timer className="w-3 h-3" />
                  {clockPaused ? 'En pausa' : 'Sincronizado'}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="relative [perspective:950px] py-2">
          <div
            className={`aspect-square max-w-[620px] mx-auto rounded-2xl overflow-visible border-[7px] border-slate-400/80 shadow-[0_24px_48px_rgba(0,0,0,0.68),0_6px_0_#334155,inset_0_2px_6px_rgba(255,255,255,0.45)] grid grid-cols-8 transition-transform duration-500 ease-out [transform-style:preserve-3d] ${
              boardTilt ? '[transform:rotateX(34deg)_scale(0.92)]' : ''
            }`}
          >
            {rows.map((r) =>
              cols.map((c) => {
                const isDark = (r + c) % 2 === 1;
                const piece = board[r][c];
                const isSelected = selected?.r === r && selected?.c === c;
                const isLegalTarget = legalMoves.some((m) => m.r === r && m.c === c);
                const isLastMoveSq =
                  (lastMove?.from.r === r && lastMove?.from.c === c) ||
                  (lastMove?.to.r === r && lastMove?.to.c === c);

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleSquareClick(r, c)}
                    aria-label={`Casilla ${r}-${c}`}
                    className={`relative aspect-square flex items-center justify-center select-none transition-all duration-300 cursor-pointer [transform-style:preserve-3d] ${
                      cursor.r === r && cursor.c === c ? 'ring-2 ring-inset ring-sky-400 z-10' : ''
                    } ${
                      isSelected
                        ? 'bg-gradient-to-br from-[#fde047] via-[#facc15] to-[#ca8a04] shadow-[inset_0_0_0_2px_rgba(0,0,0,0.3)]'
                        : isLastMoveSq
                          ? isDark
                            ? 'bg-gradient-to-br from-slate-500 to-slate-700'
                            : 'bg-gradient-to-br from-amber-100 to-amber-300'
                          : isDark
                            ? 'bg-gradient-to-br from-[#334155] via-[#1e293b] to-[#0f172a]'
                            : 'bg-gradient-to-br from-[#f1f5f9] via-[#cbd5e1] to-[#94a3b8]'
                    }`}
                  >
                    {piece && boardTilt && (
                      <span
                        aria-hidden="true"
                        className="absolute bottom-[16%] w-[60%] h-[20%] rounded-full bg-black/50 blur-[2px] pointer-events-none"
                      />
                    )}
                    {piece && (
                      <span
                        className={`w-full h-full flex items-center justify-center transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] origin-bottom [filter:contrast(1.12)_drop-shadow(0_3px_4px_rgba(0,0,0,0.55))] ${
                          boardTilt
                            ? isSelected
                              ? '[transform:rotateX(-34deg)_translateZ(24px)_translateY(-24%)_scale(1.24)] drop-shadow-[0_16px_12px_rgba(0,0,0,0.72)] z-30'
                              : '[transform:rotateX(-34deg)_translateZ(13px)_translateY(-13%)_scale(1.14)] drop-shadow-[0_10px_8px_rgba(0,0,0,0.62)] z-20'
                            : isSelected
                              ? 'scale-112 -translate-y-1.5'
                              : 'hover:scale-108'
                        }`}
                      >
                        {renderChessSvg(piece.type, piece.color, pieces3D || boardTilt)}
                      </span>
                    )}

                    {isLegalTarget && (
                      <span
                        aria-hidden="true"
                        className={`absolute rounded-full pointer-events-none ${
                          piece
                            ? 'inset-1 border-4 border-[#ffd62e] shadow-[0_0_8px_rgba(239, 51, 64,0.7)]'
                            : 'w-3.5 h-3.5 bg-[#ffd62e]/90 shadow-[0_1px_4px_rgba(0,0,0,0.45)]'
                        }`}
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>

          {winnerState && (
            <div className="absolute inset-0 max-w-[620px] mx-auto rounded-2xl bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-3 p-6 text-center text-white z-20">
              <Trophy className="w-14 h-14 text-[#ffd62e]" />
              <h3 className="font-display font-black text-2xl sm:text-3xl">
                {winnerState === 'draw'
                  ? '¡Tablas!'
                  : winnerState === 'w'
                    ? '¡Ganaron las Blancas!'
                    : '¡Ganaron las Negras!'}
              </h3>
              <p className="text-xs sm:text-sm text-emerald-200">{statusText}</p>
              <button
                type="button"
                onClick={() => resetGame(true)}
                className="min-h-[44px] px-6 rounded-xl bg-[#16b84e] hover:bg-[#13a043] text-white font-black text-sm cursor-pointer inline-flex items-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Nueva partida</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Side Panel: Captures, Turn & Move History */}
      <div className="rounded-3xl bg-white dark:bg-[#161f27] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-xs text-slate-500">Tu bando</p>
            <p className="font-display font-bold text-base">
              {myColor === 'w' ? '♔ Blancas (Plata 3D)' : '♚ Negras (Obsidiana 3D)'}
            </p>
          </div>
          <button
            type="button"
            onClick={() => resetGame(true)}
            className="min-h-[38px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>nueva partida</span>
          </button>
        </div>

        {winnerState && (
          <div className="p-3.5 rounded-2xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800 flex items-center gap-2.5 text-xs font-bold text-amber-900 dark:text-amber-200">
            <Trophy className="w-5 h-5 text-[#ffd62e] shrink-0" />
            <span>{statusText}</span>
          </div>
        )}

        <div className="space-y-2 text-xs">
          <div>
            <p className="text-slate-500 mb-1">Capturadas por blancas:</p>
            <p className="min-h-[24px] text-lg tracking-wide">
              {capturedByWhite.map((p, i) => (
                <span key={i}>{PIECE_UNICODE[p.color][p.type]}</span>
              ))}
            </p>
          </div>
          <div>
            <p className="text-slate-500 mb-1">Capturadas por negras:</p>
            <p className="min-h-[24px] text-lg tracking-wide">
              {capturedByBlack.map((p, i) => (
                <span key={i}>{PIECE_UNICODE[p.color][p.type]}</span>
              ))}
            </p>
          </div>
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
          <p className="text-xs font-bold text-slate-700 dark:text-slate-300 mb-2">
            Jugadas ({history.length})
          </p>
          {history.length === 0 ? (
            <p className="text-xs text-slate-400">Toca una pieza blanca para comenzar.</p>
          ) : (
            <div className="grid grid-cols-2 gap-1.5 max-h-48 overflow-y-auto font-mono text-xs tabular-nums">
              {history.map((m, idx) => (
                <div
                  key={`${m}-${idx}`}
                  className="px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300"
                >
                  {idx + 1}. {m}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Unified Retro Gamepad Controller */}
      <div className="lg:col-span-3">
        <RetroGamepad
          paused={isPaused}
          centerLabel={isPaused ? 'EN PAUSA' : `${String.fromCharCode(65 + cursor.c)}${8 - cursor.r}`}
          onStart={() => {
            if (isPaused) {
              setIsPaused(false);
            } else {
              resetGame(true);
            }
          }}
          onPause={() => setIsPaused((v) => !v)}
          dpadLabels={{ up: 'Arriba', down: 'Abajo', left: 'Izquierda', right: 'Derecha' }}
          onDirectionPress={(dir) => {
            setCursor((cur) => ({
              r: dir === 'up' ? (cur.r + 7) % 8 : dir === 'down' ? (cur.r + 1) % 8 : cur.r,
              c: dir === 'left' ? (cur.c + 7) % 8 : dir === 'right' ? (cur.c + 1) % 8 : cur.c,
            }));
          }}
          actions={[
            {
              id: 'select',
              label: selected ? 'Mover' : 'Elegir',
              colorClass: 'bg-[#16b84e] hover:bg-[#1ed45b] border-emerald-200 text-white',
              onPress: () => handleSquareClick(cursor.r, cursor.c),
            },
            {
              id: 'relief',
              label: pieces3D ? '3D On' : 'Plana',
              onPress: () => setPieces3D((v) => !v),
            },
            {
              id: 'tilt',
              label: boardTilt ? 'Vista 3D' : 'Cenital',
              onPress: () => setBoardTilt((v) => !v),
            },
            {
              id: 'clear',
              label: 'Limpiar',
              onPress: () => {
                setSelected(null);
                setLegalMoves([]);
              },
            },
            {
              id: 'reset',
              label: 'Nueva',
              icon: <RotateCcw className="w-4 h-4" />,
              colorClass: 'bg-[#ffd62e] hover:bg-amber-400 border-white text-slate-950',
              onPress: () => resetGame(true),
            },
          ]}
        />
      </div>
    </div>
  );
};
