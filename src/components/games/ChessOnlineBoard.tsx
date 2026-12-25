import React, { useCallback, useEffect, useState } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { RotateCcw, Trophy } from 'lucide-react';
import { arcadeSfx } from '../../lib/arcadeAudio';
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
  const [legalMoves, setLegalMoves] = useState<ChessCoord[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [capturedByWhite, setCapturedByWhite] = useState<ChessPiece[]>([]);
  const [capturedByBlack, setCapturedByBlack] = useState<ChessPiece[]>([]);
  const [statusText, setStatusText] = useState<string>('Turno de blancas');
  const [winnerState, setWinnerState] = useState<'w' | 'b' | 'draw' | null>(null);
  const [pieces3D, setPieces3D] = useState<boolean>(true);
  const [boardTilt, setBoardTilt] = useState<boolean>(false);
  const [cursor, setCursor] = useState<ChessCoord>({ r: 6, c: 4 });

  const myColor: PieceColor = mode === 'online' && role === 'guest' ? 'b' : 'w';
  const flipped = mode === 'online' && role === 'guest';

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

      setBoard(nextBoard);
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
          if (broadcastIt || mode === 'cpu') {
            onMatchFinished?.(winColor === 'w' ? 'p1' : 'p2');
          }
        } else {
          setWinnerState('draw');
          setStatusText('Tablas por ahogado');
          if (broadcastIt || mode === 'cpu') {
            onMatchFinished?.('draw');
          }
        }
      } else if (opponentInCheck) {
        setStatusText(`Jaque · Turno de ${nextTurn === 'w' ? 'blancas' : 'negras'}`);
      } else {
        setStatusText(`Turno de ${nextTurn === 'w' ? 'blancas' : 'negras'}`);
      }

      if (broadcastIt && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'chess:move',
          payload: { from, to, by: role },
        });
      }
    },
    [board, mode, muted, onMatchFinished, role, roomChannel, turn]
  );

  const resetGame = useCallback(
    (broadcastReset = true) => {
      setBoard(createInitialChessBoard());
      setTurn('w');
      setSelected(null);
      setLegalMoves([]);
      setHistory([]);
      setCapturedByWhite([]);
      setCapturedByBlack([]);
      setStatusText('Turno de blancas');
      setWinnerState(null);

      if (broadcastReset && mode === 'online' && roomChannel) {
        roomChannel.send({
          type: 'broadcast',
          event: 'chess:reset',
          payload: { by: role },
        });
      }
    },
    [mode, role, roomChannel]
  );

  // WebSocket listener for remote opponent moves
  useEffect(() => {
    if (mode !== 'online' || !roomChannel) return;

    const handleMove = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      const from = payload.from as ChessCoord | undefined;
      const to = payload.to as ChessCoord | undefined;
      if (from && to) {
        executeMove(from, to, false);
      }
    };

    const handleReset = ({ payload }: { payload: Record<string, unknown> }) => {
      if (payload.by === role) return;
      resetGame(false);
    };

    roomChannel
      .on('broadcast', { event: 'chess:move' }, handleMove)
      .on('broadcast', { event: 'chess:reset' }, handleReset);
  }, [executeMove, mode, resetGame, role, roomChannel]);

  // CPU bot turn
  useEffect(() => {
    if (mode !== 'cpu' || turn !== 'b' || winnerState) return;
    const timer = setTimeout(() => {
      const botMove = pickChessBotMove(board, 'b');
      if (botMove) {
        executeMove(botMove.from, botMove.to, false);
      }
    }, 550);
    return () => clearTimeout(timer);
  }, [board, executeMove, mode, turn, winnerState]);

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
        <div className="rounded-2xl bg-[#111820] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-2">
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

        <div className="[perspective:1100px] py-1">
          <div
            className={`aspect-square max-w-[580px] mx-auto rounded-2xl overflow-hidden border-[6px] border-[#3e2723] shadow-[0_18px_40px_rgba(0,0,0,0.45),0_4px_0_#1e1210] grid grid-cols-8 transition-transform duration-300 ${
              boardTilt ? '[transform:rotateX(16deg)_scale(0.96)]' : ''
            }`}
          >
            {rows.map((r) =>
              cols.map((c) => {
                const isDark = (r + c) % 2 === 1;
                const piece = board[r][c];
                const isSelected = selected?.r === r && selected?.c === c;
                const isLegalTarget = legalMoves.some((m) => m.r === r && m.c === c);

                return (
                  <button
                    key={`${r}-${c}`}
                    type="button"
                    onClick={() => handleSquareClick(r, c)}
                    aria-label={`Casilla ${r}-${c}`}
                    className={`relative aspect-square flex items-center justify-center select-none transition-colors cursor-pointer ${
                      cursor.r === r && cursor.c === c ? 'ring-2 ring-inset ring-sky-400 z-10' : ''
                    } ${
                      isSelected
                        ? 'bg-[#ffd62e] shadow-[inset_0_0_0_2px_rgba(0,0,0,0.25)]'
                        : isDark
                          ? 'bg-gradient-to-br from-[#146540] to-[#0b3f27]'
                          : 'bg-gradient-to-br from-[#f0fdf4] to-[#d1fae5]'
                    }`}
                  >
                    {piece && (
                      <span
                        className={`w-full h-full flex items-center justify-center transition-transform ${
                          isSelected ? 'scale-110 -translate-y-0.5' : 'hover:scale-105'
                        }`}
                      >
                        {renderChessSvg(piece.type, piece.color, pieces3D)}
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
          centerLabel={`${String.fromCharCode(65 + cursor.c)}${8 - cursor.r}`}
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
