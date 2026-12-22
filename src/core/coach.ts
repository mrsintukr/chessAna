import { Chess } from 'chess.js';
import type { Color, EngineScore, MoveClassification } from './chessTypes';
import { formatScore } from './accuracy';
import { uciLineToSan } from './pgn';
import { PIECE_NAMES, PIECE_VALUES, detectMoveMotifs, hangingPieces, lostCastlingRights } from './tactics';

function describeBestMove(bestSan: string, evalBefore: EngineScore, color: Color, bestNote: string): string {
  const sign = color === 'w' ? 1 : -1;
  if (evalBefore.mate !== undefined && evalBefore.mate * sign > 0) {
    return `${bestSan} led to forced checkmate in ${Math.abs(evalBefore.mate)}`;
  }
  return bestNote ? `${bestSan} was better: it ${bestNote}` : `${bestSan} was the best move`;
}

function firstNote(fen: string, uci: string | undefined): string {
  if (!uci) return '';
  return detectMoveMotifs(fen, uci).notes[0] || '';
}

export function generateCoachComment(params: {
  san: string;
  uci?: string;
  fenBefore: string;
  fenAfter: string;
  color: Color;
  classification: MoveClassification;
  bestMoveSan: string;
  bestMoveUci?: string;
  /** Engine's best line for the opponent after the played move */
  refutationUci?: string[];
  evalBefore: EngineScore;
  evalAfter: EngineScore;
  openingName?: string;
}): string {
  const {
    san,
    uci,
    fenBefore,
    fenAfter,
    color,
    classification,
    bestMoveSan,
    bestMoveUci,
    refutationUci = [],
    evalBefore,
    evalAfter,
    openingName,
  } = params;
  const chessAfter = new Chess(fenAfter);
  const sign = color === 'w' ? 1 : -1;
  const evalText = formatScore(evalAfter);

  if (chessAfter.isCheckmate()) return `${san} delivers checkmate! Game over.`;
  if (classification === 'forced') return `${san} is the only legal move available.`;
  if (classification === 'book') {
    return openingName
      ? `${san} follows established theory in the ${openingName}.`
      : `${san} is a known book opening move.`;
  }

  const playedNote = firstNote(fenBefore, uci);
  const bestNote = bestMoveUci && bestMoveUci !== uci ? firstNote(fenBefore, bestMoveUci) : '';

  if (classification === 'brilliant') {
    return `${san} is a brilliant sacrifice! Even though material is offered, the engine confirms it keeps a strong position (${evalText}).`;
  }
  if (classification === 'great') {
    return `${san} is a great find${playedNote ? ` — it ${playedNote}` : ''}. It is the only move that keeps your edge here (${evalText}).`;
  }
  if (classification === 'best') {
    return playedNote
      ? `${san} is the engine's top choice: it ${playedNote} (${evalText}).`
      : `${san} is the engine's top choice, keeping the position at ${evalText}.`;
  }
  if (classification === 'excellent') {
    return `${san} is an excellent move, almost identical in strength to ${bestMoveSan}.`;
  }

  const castlingNote =
    !san.startsWith('O-O') && lostCastlingRights(fenBefore, fenAfter, color) ? ' It also gives up the right to castle.' : '';

  if (classification === 'good') {
    return `${san} is a solid move. ${bestMoveSan} kept slightly more pressure.${castlingNote}`;
  }

  const allowsMate = evalAfter.mate !== undefined && evalAfter.mate * sign < 0;
  const missedMate = evalBefore.mate !== undefined && evalBefore.mate * sign > 0;

  // What goes wrong: a piece left loose, and the opponent's strongest reply
  let hangingNote = '';
  const loose = hangingPieces(fenAfter, color).filter((h) => h.type !== 'p');
  if (loose.length > 0) {
    const worst = loose.sort((a, b) => PIECE_VALUES[b.type] - PIECE_VALUES[a.type])[0];
    hangingNote = ` It leaves your ${PIECE_NAMES[worst.type]} on ${worst.square} unprotected.`;
  }
  let refutationNote = '';
  const reply = refutationUci[0];
  if (reply) {
    const replySan = uciLineToSan(fenAfter, [reply], 1)[0];
    const replyMotif = firstNote(fenAfter, reply);
    if (replySan && replyMotif) refutationNote = ` Your opponent can answer ${replySan}, which ${replyMotif}.`;
    else if (replySan && allowsMate) refutationNote = ` ${replySan} starts the mating attack.`;
  }
  const better = describeBestMove(bestMoveSan, evalBefore, color, bestNote);

  if (classification === 'miss') {
    if (missedMate) return `You missed a forced mate! ${better}.`;
    return `A missed opportunity to seize a decisive advantage. ${better}.`;
  }
  if (classification === 'blunder') {
    if (allowsMate) {
      return `${san} is a blunder allowing forced checkmate in ${Math.abs(evalAfter.mate!)}.${refutationNote || hangingNote} ${better}.`;
    }
    return `${san} is a blunder that swings the evaluation to ${evalText}.${refutationNote || hangingNote} ${better}.${castlingNote}`;
  }
  if (classification === 'mistake') {
    return `${san} is a mistake (${evalText}).${refutationNote || hangingNote} ${better}.${castlingNote}`;
  }
  return `${san} is slightly inaccurate (${evalText}). ${better}.${castlingNote}`;
}
