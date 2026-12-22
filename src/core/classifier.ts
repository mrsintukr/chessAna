import { Chess, type Square } from 'chess.js';
import type { Color, EngineScore, MoveClassification, PieceType } from './chessTypes';
import { scoreToWinPct } from './accuracy';
import { PIECE_VALUES as TACTIC_VALUES } from './tactics';

const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export function materialCount(fen: string, color: Color): number {
  const chess = new Chess(fen);
  let total = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq && sq.color === color) {
        total += PIECE_VALUES[sq.type];
      }
    }
  }
  return total;
}

export function isPieceSacrifice(fenBefore: string, moveUci: string, bestLineAfterUci: string[]): boolean {
  const chess = new Chess(fenBefore);
  const from = moveUci.slice(0, 2);
  const to = moveUci.slice(2, 4);
  const promo = moveUci.slice(4) || undefined;
  const mover = chess.turn();
  const opp: Color = mover === 'w' ? 'b' : 'w';

  const beforeDiff = materialCount(fenBefore, mover) - materialCount(fenBefore, opp);
  let moved;
  try {
    moved = chess.move({ from, to, promotion: promo });
  } catch {
    return false;
  }
  if (!moved || moved.piece === 'p' || moved.piece === 'k') return false;

  // 1. The moved piece is left en prise: what the opponent wins by taking it
  //    (minus what we captured and what we win back by recapturing) is at least 2 pawns.
  const toSq = moved.to as Square;
  const attackers = chess.attackers(toSq, opp);
  if (attackers.length > 0) {
    const movedVal = TACTIC_VALUES[moved.piece];
    const capturedVal = moved.captured ? TACTIC_VALUES[moved.captured] : 0;
    const defended = chess.attackers(toSq, mover).length > 0;
    const cheapest = Math.min(...attackers.map((s) => TACTIC_VALUES[chess.get(s)!.type]));
    let loss = 0;
    if (!defended) loss = movedVal - capturedVal;
    else if (cheapest < movedVal) loss = movedVal - capturedVal - cheapest;
    if (loss >= 2) return true;
  }

  // 2. Opponent's best reply wins at least a minor piece elsewhere and we stay down material
  const oppReply = bestLineAfterUci[0];
  if (oppReply && oppReply.length >= 4) {
    try {
      const captured = chess.move({ from: oppReply.slice(0, 2), to: oppReply.slice(2, 4), promotion: oppReply.slice(4) || undefined });
      if (captured && captured.captured && PIECE_VALUES[captured.captured] >= 3) {
        const afterReplyDiff = materialCount(chess.fen(), mover) - materialCount(chess.fen(), opp);
        if (afterReplyDiff <= beforeDiff - 2) return true;
      }
    } catch {
      // ignore invalid reply preview
    }
  }
  return false;
}

export interface ClassifyMoveInput {
  fenBefore: string;
  fenAfter: string;
  color: Color;
  moveUci: string;
  bestMoveUci: string;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  secondBestEval?: EngineScore;
  bestLineAfterUci?: string[];
  isBook: boolean;
  legalMoveCount: number;
  isCheckmate: boolean;
  prevMoveWasBlunderOrMiss?: boolean;
}

export interface ClassifyMoveResult {
  classification: MoveClassification;
  winPctBefore: number;
  winPctAfter: number;
  winPctLoss: number;
}

/**
 * 11-tier Chess.com-inspired expected-points classification rules.
 */
export function classifyMove(input: ClassifyMoveInput): ClassifyMoveResult {
  const {
    fenBefore,
    color,
    moveUci,
    bestMoveUci,
    evalBefore,
    evalAfter,
    secondBestEval,
    bestLineAfterUci = [],
    isBook,
    legalMoveCount,
    isCheckmate,
    prevMoveWasBlunderOrMiss = false,
  } = input;

  const winPctBefore = scoreToWinPct(evalBefore, color);
  const winPctAfter = isCheckmate ? 100 : scoreToWinPct(evalAfter, color);
  const isEngineBest = moveUci === bestMoveUci || isCheckmate;
  const winPctLoss = isEngineBest ? 0 : Math.max(0, winPctBefore - winPctAfter);

  // 1. Forced single legal move
  if (legalMoveCount === 1) {
    return { classification: 'forced', winPctBefore, winPctAfter, winPctLoss: 0 };
  }

  // 2. Book theory move
  if (isBook) {
    return { classification: 'book', winPctBefore, winPctAfter, winPctLoss: 0 };
  }

  // Check if player blundered into a forced mate when none existed
  const sign = color === 'w' ? 1 : -1;
  const mateBeforeAgainstMover = evalBefore.mate !== undefined && evalBefore.mate * sign < 0;
  const mateAfterAgainstMover = evalAfter.mate !== undefined && evalAfter.mate * sign < 0;
  const mateBeforeForMover = evalBefore.mate !== undefined && evalBefore.mate * sign > 0;

  // 3. Brilliant (!!): sound sacrifice, best or near-best, position not already crushed, stays playable
  if (
    !mateAfterAgainstMover &&
    winPctLoss <= 2.2 &&
    winPctBefore < 92 &&
    winPctAfter >= 45 &&
    isPieceSacrifice(fenBefore, moveUci, bestLineAfterUci)
  ) {
    return { classification: 'brilliant', winPctBefore, winPctAfter, winPctLoss };
  }

  // 4. Great (!): uniquely strong best move with significant gap over 2nd best
  if (isEngineBest && secondBestEval && winPctBefore < 95 && winPctBefore > 12) {
    const secondWinPct = scoreToWinPct(secondBestEval, color);
    const gap = winPctBefore - secondWinPct;
    if (gap >= 11 || (evalBefore.mate !== undefined && evalBefore.mate * sign > 0 && !(secondBestEval.mate !== undefined && secondBestEval.mate * sign > 0))) {
      return { classification: 'great', winPctBefore, winPctAfter, winPctLoss: 0 };
    }
  }

  // 5. Best move
  if (isEngineBest || winPctLoss <= 0.5) {
    return { classification: 'best', winPctBefore, winPctAfter, winPctLoss: Math.min(winPctLoss, 0.5) };
  }

  // 6. Miss (×): opponent blundered or forced mate existed, player failed to punish without dropping to clearly lost
  if (
    (prevMoveWasBlunderOrMiss || mateBeforeForMover || winPctBefore >= 75) &&
    winPctLoss >= 14 &&
    winPctAfter >= 38 &&
    !mateAfterAgainstMover
  ) {
    return { classification: 'miss', winPctBefore, winPctAfter, winPctLoss };
  }

  // 7. Blunder (??)
  if ((!mateBeforeAgainstMover && mateAfterAgainstMover) || winPctLoss > 20) {
    return { classification: 'blunder', winPctBefore, winPctAfter, winPctLoss };
  }

  // 8. Mistake (?)
  if (winPctLoss > 10) {
    return { classification: 'mistake', winPctBefore, winPctAfter, winPctLoss };
  }

  // 9. Inaccuracy (?!)
  if (winPctLoss > 5) {
    return { classification: 'inaccuracy', winPctBefore, winPctAfter, winPctLoss };
  }

  // 10. Good (•)
  if (winPctLoss > 2) {
    return { classification: 'good', winPctBefore, winPctAfter, winPctLoss };
  }

  // 11. Excellent (✓)
  return { classification: 'excellent', winPctBefore, winPctAfter, winPctLoss };
}
