export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'r' | 'n' | 'b' | 'q' | 'k';

export interface ChessPiece {
  color: PieceColor;
  type: PieceType;
}

export type ChessBoard = (ChessPiece | null)[][];

export interface ChessCoord {
  r: number;
  c: number;
}

export interface ChessMove {
  from: ChessCoord;
  to: ChessCoord;
  notation: string;
  captured?: ChessPiece | null;
  promoted?: boolean;
}

export const PIECE_UNICODE: Record<PieceColor, Record<PieceType, string>> = {
  w: { k: '♔', q: '♕', r: '♖', b: '♗', n: '♘', p: '♙' },
  b: { k: '♚', q: '♛', r: '♜', b: '♝', n: '♞', p: '♟' },
};

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 100,
};

const FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'];

export function createInitialChessBoard(): ChessBoard {
  const backRow: PieceType[] = ['r', 'n', 'b', 'q', 'k', 'b', 'n', 'r'];
  const board: ChessBoard = Array.from({ length: 8 }, () => Array(8).fill(null));

  for (let c = 0; c < 8; c += 1) {
    board[0][c] = { color: 'b', type: backRow[c] };
    board[1][c] = { color: 'b', type: 'p' };
    board[6][c] = { color: 'w', type: 'p' };
    board[7][c] = { color: 'w', type: backRow[c] };
  }
  return board;
}

function cloneBoard(board: ChessBoard): ChessBoard {
  return board.map((row) => row.map((cell) => (cell ? { ...cell } : null)));
}

function inBounds(r: number, c: number): boolean {
  return r >= 0 && r < 8 && c >= 0 && c < 8;
}

function getPseudoMoves(board: ChessBoard, r: number, c: number): ChessCoord[] {
  const piece = board[r][c];
  if (!piece) return [];
  const moves: ChessCoord[] = [];
  const enemy: PieceColor = piece.color === 'w' ? 'b' : 'w';

  if (piece.type === 'p') {
    const dir = piece.color === 'w' ? -1 : 1;
    const startRow = piece.color === 'w' ? 6 : 1;
    if (inBounds(r + dir, c) && !board[r + dir][c]) {
      moves.push({ r: r + dir, c });
      if (r === startRow && !board[r + dir * 2][c]) {
        moves.push({ r: r + dir * 2, c });
      }
    }
    for (const dc of [-1, 1]) {
      const nr = r + dir;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.color === enemy) {
        moves.push({ r: nr, c: nc });
      }
    }
    return moves;
  }

  if (piece.type === 'n') {
    const jumps = [
      [-2, -1],
      [-2, 1],
      [-1, -2],
      [-1, 2],
      [1, -2],
      [1, 2],
      [2, -1],
      [2, 1],
    ];
    for (const [dr, dc] of jumps) {
      const nr = r + dr;
      const nc = c + dc;
      if (inBounds(nr, nc) && board[nr][nc]?.color !== piece.color) {
        moves.push({ r: nr, c: nc });
      }
    }
    return moves;
  }

  if (piece.type === 'k') {
    for (let dr = -1; dr <= 1; dr += 1) {
      for (let dc = -1; dc <= 1; dc += 1) {
        if (dr === 0 && dc === 0) continue;
        const nr = r + dr;
        const nc = c + dc;
        if (inBounds(nr, nc) && board[nr][nc]?.color !== piece.color) {
          moves.push({ r: nr, c: nc });
        }
      }
    }
    return moves;
  }

  const dirs: number[][] = [];
  if (piece.type === 'r' || piece.type === 'q') {
    dirs.push([-1, 0], [1, 0], [0, -1], [0, 1]);
  }
  if (piece.type === 'b' || piece.type === 'q') {
    dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
  }

  for (const [dr, dc] of dirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (inBounds(nr, nc)) {
      const target = board[nr][nc];
      if (!target) {
        moves.push({ r: nr, c: nc });
      } else {
        if (target.color === enemy) moves.push({ r: nr, c: nc });
        break;
      }
      nr += dr;
      nc += dc;
    }
  }

  return moves;
}

export function isKingInCheck(board: ChessBoard, color: PieceColor): boolean {
  let kingPos: ChessCoord | null = null;
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const cell = board[r][c];
      if (cell && cell.color === color && cell.type === 'k') {
        kingPos = { r, c };
        break;
      }
    }
    if (kingPos) break;
  }
  if (!kingPos) return true;

  const enemy: PieceColor = color === 'w' ? 'b' : 'w';
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const cell = board[r][c];
      if (cell && cell.color === enemy) {
        const attacks = getPseudoMoves(board, r, c);
        if (attacks.some((m) => m.r === kingPos!.r && m.c === kingPos!.c)) {
          return true;
        }
      }
    }
  }
  return false;
}

export function applyRawMove(
  board: ChessBoard,
  from: ChessCoord,
  to: ChessCoord
): { nextBoard: ChessBoard; captured: ChessPiece | null; promoted: boolean } {
  const nextBoard = cloneBoard(board);
  const moving = nextBoard[from.r][from.c];
  const captured = nextBoard[to.r][to.c];
  let promoted = false;

  if (moving) {
    const isPromotion =
      moving.type === 'p' && ((moving.color === 'w' && to.r === 0) || (moving.color === 'b' && to.r === 7));
    if (isPromotion) {
      promoted = true;
      nextBoard[to.r][to.c] = { color: moving.color, type: 'q' };
    } else {
      nextBoard[to.r][to.c] = { ...moving };
    }
    nextBoard[from.r][from.c] = null;
  }

  return { nextBoard, captured, promoted };
}

export function getLegalMovesForSquare(board: ChessBoard, r: number, c: number): ChessCoord[] {
  const piece = board[r][c];
  if (!piece) return [];
  const pseudo = getPseudoMoves(board, r, c);
  return pseudo.filter((to) => {
    const { nextBoard } = applyRawMove(board, { r, c }, to);
    return !isKingInCheck(nextBoard, piece.color);
  });
}

export function hasAnyLegalMove(board: ChessBoard, color: PieceColor): boolean {
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const piece = board[r][c];
      if (piece && piece.color === color && getLegalMovesForSquare(board, r, c).length > 0) {
        return true;
      }
    }
  }
  return false;
}

export function formatChessNotation(
  piece: ChessPiece,
  from: ChessCoord,
  to: ChessCoord,
  captured: ChessPiece | null,
  promoted: boolean
): string {
  const sqFrom = `${FILES[from.c]}${8 - from.r}`;
  const sqTo = `${FILES[to.c]}${8 - to.r}`;
  const prefix = piece.type === 'p' ? '' : piece.type.toUpperCase();
  return `${prefix}${sqFrom}${captured ? 'x' : '-'}${sqTo}${promoted ? '=Q' : ''}`;
}

export function pickChessBotMove(
  board: ChessBoard,
  botColor: PieceColor
): { from: ChessCoord; to: ChessCoord } | null {
  const candidates: Array<{ from: ChessCoord; to: ChessCoord; score: number }> = [];
  const enemy: PieceColor = botColor === 'w' ? 'b' : 'w';

  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      const p = board[r][c];
      if (!p || p.color !== botColor) continue;
      const legal = getLegalMovesForSquare(board, r, c);
      for (const to of legal) {
        const target = board[to.r][to.c];
        let score = Math.random() * 0.4;
        if (target) score += PIECE_VALUES[target.type] * 10;
        const centerDist = Math.abs(3.5 - to.r) + Math.abs(3.5 - to.c);
        score += (7 - centerDist) * 0.3;
        const { nextBoard } = applyRawMove(board, { r, c }, to);
        if (isKingInCheck(nextBoard, enemy)) score += 3;
        candidates.push({ from: { r, c }, to, score });
      }
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => b.score - a.score);
  return { from: candidates[0].from, to: candidates[0].to };
}
