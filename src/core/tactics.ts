import { Chess, type Square } from 'chess.js';
import type { Color, PieceType, PuzzleTheme } from './chessTypes';

/**
 * Lightweight, deterministic tactical motif detection on top of chess.js.
 * Used by the coach commentary and to tag personal "My Mistakes" puzzles.
 */

export const PIECE_VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

export type Motif = 'fork' | 'pin' | 'skewer' | 'discoveredAttack' | 'hangingPiece' | 'check';

export interface MoveMotifs {
  motifs: Motif[];
  /** Human-readable fragments, e.g. "forks the king and rook" */
  notes: string[];
}

function other(c: Color): Color {
  return c === 'w' ? 'b' : 'w';
}

function pieceAt(chess: Chess, sq: Square) {
  return chess.get(sq) || null;
}

function allSquares(chess: Chess) {
  const out: Array<{ square: Square; type: PieceType; color: Color }> = [];
  for (const row of chess.board()) for (const cell of row) if (cell) out.push(cell);
  return out;
}

function findKing(chess: Chess, color: Color): Square | null {
  for (const p of allSquares(chess)) if (p.type === 'k' && p.color === color) return p.square;
  return null;
}

/** Squares of enemy pieces attacked by the piece standing on `from`. */
function targetsOf(chess: Chess, from: Square): Array<{ square: Square; type: PieceType }> {
  const piece = pieceAt(chess, from);
  if (!piece) return [];
  const out: Array<{ square: Square; type: PieceType }> = [];
  for (const p of allSquares(chess)) {
    if (p.color === piece.color) continue;
    if (chess.attackers(p.square, piece.color).includes(from)) out.push({ square: p.square, type: p.type });
  }
  return out;
}

/**
 * Pieces of `color` (excluding the king) that can be won: attacked and undefended,
 * or attacked by a cheaper piece.
 */
export function hangingPieces(fen: string, color: Color): Array<{ square: Square; type: PieceType }> {
  let chess: Chess;
  try {
    chess = new Chess(fen);
  } catch {
    return [];
  }
  const out: Array<{ square: Square; type: PieceType }> = [];
  for (const p of allSquares(chess)) {
    if (p.color !== color || p.type === 'k') continue;
    const attackers = chess.attackers(p.square, other(color));
    if (attackers.length === 0) continue;
    const defenders = chess.attackers(p.square, color);
    const cheapest = Math.min(...attackers.map((s) => PIECE_VALUES[pieceAt(chess, s)!.type]));
    if (defenders.length === 0 || cheapest < PIECE_VALUES[p.type]) out.push({ square: p.square, type: p.type });
  }
  return out;
}

function valuableTarget(chess: Chess, attackerSq: Square, target: { square: Square; type: PieceType }): boolean {
  const attacker = pieceAt(chess, attackerSq)!;
  if (target.type === 'k') return true;
  if (PIECE_VALUES[target.type] > PIECE_VALUES[attacker.type]) return true;
  return chess.attackers(target.square, other(attacker.color)).length === 0;
}

function joinNames(types: PieceType[]): string {
  const names = types.map((t) => PIECE_NAMES[t]);
  if (names.length <= 1) return names.join('');
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/**
 * Detect motifs created by playing `uci` in `fen`.
 */
export function detectMoveMotifs(fen: string, uci: string): MoveMotifs {
  const result: MoveMotifs = { motifs: [], notes: [] };
  let before: Chess;
  try {
    before = new Chess(fen);
  } catch {
    return result;
  }
  const mover = before.turn();
  const opp = other(mover);
  const hangingBefore = hangingPieces(fen, opp).map((h) => h.square);

  const after = new Chess(fen);
  let moved;
  try {
    moved = after.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
  } catch {
    return result;
  }
  if (!moved) return result;
  const to = moved.to as Square;

  if (after.inCheck()) result.motifs.push('check');

  if (moved.captured && hangingBefore.includes(to)) {
    result.motifs.push('hangingPiece');
    result.notes.push(`wins the loose ${PIECE_NAMES[moved.captured]} on ${to}`);
  }

  // The moved piece must not simply be lost for a fork/pin to count
  const movedIsSafe =
    after.attackers(to, opp).length === 0 || after.attackers(to, mover).length > 0 || moved.piece === 'k';

  // Fork: moved piece attacks 2+ valuable targets
  if (movedIsSafe && moved.piece !== 'k') {
    const forked = targetsOf(after, to).filter((t) => valuableTarget(after, to, t));
    if (forked.length >= 2) {
      result.motifs.push('fork');
      result.notes.push(`forks the ${joinNames(forked.map((f) => f.type))}`);
    }
  }

  // Pin / skewer along lines from sliding pieces
  if (movedIsSafe && (moved.piece === 'b' || moved.piece === 'r' || moved.piece === 'q')) {
    for (const front of targetsOf(after, to)) {
      const probe = new Chess(after.fen());
      probe.remove(front.square);
      const newlyHit = targetsOf(probe, to).filter(
        (t) => t.square !== front.square && !targetsOf(after, to).some((x) => x.square === t.square),
      );
      for (const behind of newlyHit) {
        if (front.type !== 'k' && (behind.type === 'k' || PIECE_VALUES[behind.type] > PIECE_VALUES[front.type])) {
          if (!result.motifs.includes('pin')) {
            result.motifs.push('pin');
            result.notes.push(`pins the ${PIECE_NAMES[front.type]} to the ${PIECE_NAMES[behind.type]}`);
          }
        } else if (
          (front.type === 'k' || PIECE_VALUES[front.type] > PIECE_VALUES[behind.type]) &&
          PIECE_VALUES[behind.type] >= 3
        ) {
          if (!result.motifs.includes('skewer')) {
            result.motifs.push('skewer');
            result.notes.push(`skewers the ${PIECE_NAMES[front.type]} and ${PIECE_NAMES[behind.type]}`);
          }
        }
      }
    }
  }

  // Discovered attack: another of our pieces now hits the king or a more valuable piece
  for (const p of allSquares(after)) {
    if (p.color !== opp || (p.type !== 'k' && PIECE_VALUES[p.type] < 5)) continue;
    const nowAttackers = after.attackers(p.square, mover).filter((s) => s !== to);
    const beforeAttackers = before.attackers(p.square, mover);
    const discovered = nowAttackers.filter((s) => !beforeAttackers.includes(s));
    if (discovered.length > 0) {
      result.motifs.push('discoveredAttack');
      result.notes.push(
        p.type === 'k' ? 'unleashes a discovered check' : `uncovers an attack on the ${PIECE_NAMES[p.type]}`,
      );
      break;
    }
  }

  return result;
}

function isBackRankMate(chess: Chess): boolean {
  if (!chess.isCheckmate()) return false;
  const mated = chess.turn();
  const kingSq = findKing(chess, mated);
  if (!kingSq) return false;
  const backRank = mated === 'w' ? '1' : '8';
  if (kingSq[1] !== backRank) return false;
  return chess
    .attackers(kingSq, other(mated))
    .some((s) => s[1] === backRank && ['r', 'q'].includes(pieceAt(chess, s)!.type));
}

function isSmotheredMate(chess: Chess): boolean {
  if (!chess.isCheckmate()) return false;
  const mated = chess.turn();
  const kingSq = findKing(chess, mated);
  if (!kingSq) return false;
  const checkers = chess.attackers(kingSq, other(mated));
  if (checkers.length !== 1 || pieceAt(chess, checkers[0])!.type !== 'n') return false;
  const f = kingSq.charCodeAt(0);
  const r = Number(kingSq[1]);
  for (let df = -1; df <= 1; df++) {
    for (let dr = -1; dr <= 1; dr++) {
      if (!df && !dr) continue;
      const nf = f + df;
      const nr = r + dr;
      if (nf < 97 || nf > 104 || nr < 1 || nr > 8) continue;
      const p = pieceAt(chess, `${String.fromCharCode(nf)}${nr}` as Square);
      if (!p || p.color !== mated) return false;
    }
  }
  return true;
}

/**
 * Tag a puzzle line (UCI moves starting with the solver's move) with themes.
 */
export function detectPuzzleThemes(fen: string, line: string[]): PuzzleTheme[] {
  const themes = new Set<PuzzleTheme>();
  if (line.length === 0) return [];
  const chess = new Chess(fen);
  const first = detectMoveMotifs(fen, line[0]);
  for (const m of first.motifs) {
    if (m === 'fork' || m === 'pin' || m === 'skewer' || m === 'discoveredAttack' || m === 'hangingPiece') themes.add(m);
  }
  let userMoves = 0;
  for (let i = 0; i < line.length; i++) {
    const uci = line[i];
    let mv;
    try {
      mv = chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    } catch {
      break;
    }
    if (!mv) break;
    if (i % 2 === 0) {
      userMoves++;
      if (mv.promotion) themes.add('promotion');
    }
  }
  if (chess.isCheckmate()) {
    themes.add(userMoves <= 1 ? 'mateIn1' : userMoves === 2 ? 'mateIn2' : 'mateIn3');
    if (isBackRankMate(chess)) themes.add('backRankMate');
    if (isSmotheredMate(chess)) themes.add('smotheredMate');
  }
  const pieces = allSquares(chess).filter((p) => p.type !== 'k' && p.type !== 'p').length;
  if (pieces <= 6) themes.add('endgame');
  return Array.from(themes);
}

/** True when the mover gave up castling rights with a non-castling king or rook move. */
export function lostCastlingRights(fenBefore: string, fenAfter: string, color: Color): boolean {
  const rights = (fen: string) => fen.split(' ')[2] || '-';
  const has = (r: string) => (color === 'w' ? /[KQ]/.test(r) : /[kq]/.test(r));
  return has(rights(fenBefore)) && !has(rights(fenAfter));
}
