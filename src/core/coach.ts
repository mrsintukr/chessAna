import { Chess } from 'chess.js';
import type { Color, EngineScore, MoveClassification, PieceType } from './chessTypes';
import { formatScore } from './accuracy';

const PIECE_NAMES: Record<PieceType, string> = {
  p: 'pawn',
  n: 'knight',
  b: 'bishop',
  r: 'rook',
  q: 'queen',
  k: 'king',
};

function describeBestMove(bestSan: string, evalBefore: EngineScore, color: Color): string {
  const sign = color === 'w' ? 1 : -1;
  if (evalBefore.mate !== undefined && evalBefore.mate * sign > 0) {
    const m = Math.abs(evalBefore.mate);
    return `${bestSan} led to forced checkmate in ${m}`;
  }
  return `${bestSan} was the best move`;
}

export function generateCoachComment(params: {
  san: string;
  fenBefore: string;
  fenAfter: string;
  color: Color;
  classification: MoveClassification;
  bestMoveSan: string;
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  openingName?: string;
}): string {
  const { san, fenBefore, fenAfter, color, classification, bestMoveSan, evalBefore, evalAfter, openingName } = params;
  const chessAfter = new Chess(fenAfter);
  const sign = color === 'w' ? 1 : -1;
  const oppEvalAfter = formatScore(evalAfter);

  if (chessAfter.isCheckmate()) {
    return `${san} delivers checkmate! Game over.`;
  }

  if (classification === 'forced') {
    return `${san} is the only legal move available.`;
  }

  if (classification === 'book') {
    return openingName
      ? `${san} follows established theory in the ${openingName}.`
      : `${san} is a known book opening move.`;
  }

  if (classification === 'brilliant') {
    return `${san} is a brilliant sacrifice! Even though material is offered, the engine confirms it keeps a strong position (${oppEvalAfter}).`;
  }

  if (classification === 'great') {
    return `${san} is a great find — the only move that keeps your edge in a critical moment (${oppEvalAfter}).`;
  }

  if (classification === 'best') {
    return `${san} is the engine's top choice, keeping the position at ${oppEvalAfter}.`;
  }

  if (classification === 'excellent') {
    return `${san} is an excellent move, almost identical in strength to ${bestMoveSan}.`;
  }

  if (classification === 'good') {
    return `${san} is a solid move. ${bestMoveSan} kept slightly more pressure.`;
  }

  // Detect if the played move dropped material on the opponent's best reply or allows mate
  const allowsMate = evalAfter.mate !== undefined && evalAfter.mate * sign < 0;
  const missedMate = evalBefore.mate !== undefined && evalBefore.mate * sign > 0;

  // Detect simple hanging piece context
  let hangingNote = '';
  try {
    const before = new Chess(fenBefore);
    const played = before.move(san);
    if (played && chessAfter.isAttacked(played.to, chessAfter.turn()) && !chessAfter.isAttacked(played.to, color)) {
      if (played.piece !== 'p' && played.piece !== 'k') {
        hangingNote = ` It leaves your ${PIECE_NAMES[played.piece]} on ${played.to} undefended.`;
      }
    }
  } catch {
    // ignore parse failure
  }

  if (classification === 'miss') {
    if (missedMate) {
      return `You missed a forced mate! ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
    }
    return `A missed opportunity to seize a decisive advantage. ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
  }

  if (classification === 'blunder') {
    if (allowsMate) {
      const m = Math.abs(evalAfter.mate!);
      return `${san} is a blunder allowing forced checkmate in ${m}.${hangingNote} ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
    }
    return `${san} is a blunder that swings the evaluation to ${oppEvalAfter}.${hangingNote} ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
  }

  if (classification === 'mistake') {
    return `${san} is a mistake (${oppEvalAfter}).${hangingNote} ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
  }

  // inaccuracy
  return `${san} is slightly inaccurate (${oppEvalAfter}). ${describeBestMove(bestMoveSan, evalBefore, color)}.`;
}
