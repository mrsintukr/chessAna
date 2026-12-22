import { Chess } from 'chess.js';
import type {
  AnalyzedMove,
  ClassificationCounts,
  EngineScore,
  GameReview,
  MoveClassification,
  PhaseAccuracy,
  Puzzle,
} from '../core/chessTypes';
import {
  checkmatedScore,
  computeGameAccuracy,
  estimateGameRating,
  moveAccuracyFromLoss,
  scoreToWinPct,
} from '../core/accuracy';
import { classifyMove } from '../core/classifier';
import { generateCoachComment } from '../core/coach';
import { detectOpening, isKnownBookLine, loadEco } from '../core/eco';
import { hashString, parseGamePgn, uciLineToSan } from '../core/pgn';
import { detectPuzzleThemes } from '../core/tactics';
import { StockfishClient } from './stockfishWorker';

export interface ReviewProgress {
  currentPly: number;
  totalPlies: number;
  partialMoves: AnalyzedMove[];
}

export class ReviewCancelledError extends Error {
  constructor() {
    super('Review cancelled');
    this.name = 'ReviewCancelledError';
  }
}

function emptyCounts(): ClassificationCounts {
  return {
    brilliant: 0,
    great: 0,
    best: 0,
    excellent: 0,
    good: 0,
    book: 0,
    forced: 0,
    inaccuracy: 0,
    mistake: 0,
    miss: 0,
    blunder: 0,
  };
}

function computePhaseAccuracies(moves: AnalyzedMove[]): PhaseAccuracy {
  const opening = moves.filter((m) => m.moveNumber <= 10).map((m) => m.accuracy);
  const middle = moves.filter((m) => m.moveNumber > 10 && m.moveNumber <= 30).map((m) => m.accuracy);
  const endgame = moves.filter((m) => m.moveNumber > 30).map((m) => m.accuracy);
  return {
    opening: opening.length > 0 ? computeGameAccuracy(opening) : null,
    middlegame: middle.length > 0 ? computeGameAccuracy(middle) : null,
    endgame: endgame.length > 0 ? computeGameAccuracy(endgame) : null,
  };
}

interface PositionEval {
  bestMove: string;
  score: EngineScore;
  secondScore?: EngineScore;
  pv: string[];
}

const CRITICAL_WIN_SWING = 15;

/**
 * Build a solvable puzzle from a mistake: the solver must find the engine's best move.
 * Only forced mating lines are extended past one move, because other engine
 * continuations usually have equally good alternatives that a strict checker would reject.
 */
export function buildMistakePuzzle(params: {
  move: AnalyzedMove;
  pgnHash: string;
  gameRef: string;
}): Puzzle | null {
  const { move: m, pgnHash, gameRef } = params;
  if (!m.bestMoveUci || m.bestMoveUci === m.uci) return null;

  const sign = m.color === 'w' ? 1 : -1;
  const mateFor = m.evalBefore.mate !== undefined && m.evalBefore.mate * sign > 0 ? Math.abs(m.evalBefore.mate) : 0;

  let moves = [m.bestMoveUci];
  if (mateFor > 1 && mateFor <= 3 && m.bestLineUci.length >= mateFor * 2 - 1) {
    const line = m.bestLineUci.slice(0, mateFor * 2 - 1);
    const probe = new Chess(m.fenBefore);
    let ok = true;
    for (const uci of line) {
      try {
        probe.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
      } catch {
        ok = false;
        break;
      }
    }
    if (ok && probe.isCheckmate()) moves = line;
  }

  const themes = detectPuzzleThemes(m.fenBefore, moves);
  const bestSan = uciLineToSan(m.fenBefore, [m.bestMoveUci], 1)[0] || '';
  const quiet = !bestSan.includes('x') && !bestSan.includes('+') && !bestSan.includes('#');
  if (quiet && !themes.includes('quietMove')) themes.push('quietMove');

  // Rough difficulty estimate: forcing captures/checks are easier than quiet moves,
  // longer mates are harder.
  let rating = 900;
  if (mateFor === 1) rating = 700;
  rating += (moves.length - 1) * 150;
  if (quiet) rating += 350;
  if (m.winPctLoss < 25) rating += 150;

  return {
    id: `mist_${pgnHash}_${m.ply}`,
    fen: m.fenBefore,
    moves,
    rating: Math.round(rating / 50) * 50,
    themes,
    source: 'mistake',
    title: `Find the better move (${m.san} was a ${m.classification})`,
    gameRef,
  };
}

export async function runGameReview(params: {
  pgn: string;
  depth: number;
  signal?: AbortSignal;
  onProgress?: (progress: ReviewProgress) => void;
}): Promise<{ review: GameReview; mistakePuzzles: Puzzle[] }> {
  const { pgn, depth, signal, onProgress } = params;
  const parsed = parseGamePgn(pgn);
  const totalPlies = parsed.sans.length;
  const client = new StockfishClient();
  const onAbort = () => client.stop();
  signal?.addEventListener('abort', onAbort);

  const checkAbort = () => {
    if (signal?.aborted) throw new ReviewCancelledError();
  };

  try {
    await loadEco();
    await client.init();
    await client.newGame();

    const positionEvals: PositionEval[] = [];
    const partialMoves: AnalyzedMove[] = [];
    const whiteCounts = emptyCounts();
    const blackCounts = emptyCounts();
    let prevWasBlunderOrMiss = false;
    let lastOpening = parsed.headers.Opening || 'Starting Position';

    const runSearch = async (fen: string, searchDepth: number, multipv: number) => {
      const res = await client.analyze({ fen, depth: searchDepth, multipv });
      checkAbort();
      return res;
    };

    const evaluateFen = async (fen: string, plyIdx: number): Promise<PositionEval> => {
      const chess = new Chess(fen);
      if (chess.isCheckmate()) return { bestMove: '', score: checkmatedScore(chess.turn()), pv: [] };
      if (chess.isDraw()) return { bestMove: '', score: { cp: 0 }, pv: [] };

      const legal = chess.moves({ verbose: true });
      if (legal.length === 1) {
        const only = legal[0];
        const uci = `${only.from}${only.to}${only.promotion ?? ''}`;
        const quick = await runSearch(fen, Math.min(8, depth), 1);
        return { bestMove: uci, score: quick.lines[0]?.score ?? { cp: 0 }, pv: quick.lines[0]?.pv ?? [uci] };
      }

      // Shallower search for positions still in the opening book keeps reviews snappy
      const inBook = plyIdx > 0 && plyIdx <= 30 && isKnownBookLine(parsed.sans.slice(0, plyIdx));
      const useDepth = inBook ? Math.min(9, depth) : depth;
      const res = await runSearch(fen, useDepth, 2);
      const top = res.lines[0];
      return {
        bestMove: res.bestMove || top?.pv[0] || '',
        score: top?.score ?? { cp: 0 },
        secondScore: res.lines[1]?.score,
        pv: top?.pv ?? [],
      };
    };

    /** Re-search a critical position with 3 lines to sharpen Great/Brilliant/Miss decisions. */
    const refineCritical = async (fen: string, prev: PositionEval): Promise<PositionEval> => {
      const res = await runSearch(fen, depth + 2, 3);
      const top = res.lines[0];
      if (!top) return prev;
      return {
        bestMove: res.bestMove || top.pv[0] || prev.bestMove,
        score: top.score,
        secondScore: res.lines[1]?.score ?? prev.secondScore,
        pv: top.pv,
      };
    };

    checkAbort();
    positionEvals.push(await evaluateFen(parsed.fens[0], 0));

    for (let i = 0; i < totalPlies; i++) {
      checkAbort();

      const fenBefore = parsed.fens[i];
      const fenAfter = parsed.fens[i + 1];
      const san = parsed.sans[i];
      const uci = parsed.ucis[i];
      const color = i % 2 === 0 ? 'w' : 'b';
      const moveNumber = Math.floor(i / 2) + 1;

      const evalAfterObj = await evaluateFen(fenAfter, i + 1);
      positionEvals.push(evalAfterObj);

      let beforeObj = positionEvals[i];
      const chessBefore = new Chess(fenBefore);
      const chessAfter = new Chess(fenAfter);
      const isCheckmate = chessAfter.isCheckmate();
      const legalMoveCount = chessBefore.moves().length;
      const evalAfter: EngineScore = evalAfterObj.score;

      const sansSoFar = parsed.sans.slice(0, i + 1);
      const isBook = isKnownBookLine(sansSoFar);
      const opening = detectOpening(sansSoFar);
      if (opening) lastOpening = opening.name;

      // Critical swing: confirm with a deeper MultiPV 3 search before classifying
      if (!isBook && legalMoveCount > 1 && beforeObj.bestMove && uci !== beforeObj.bestMove) {
        const swing = scoreToWinPct(beforeObj.score, color) - scoreToWinPct(evalAfter, color);
        if (swing >= CRITICAL_WIN_SWING) {
          beforeObj = await refineCritical(fenBefore, beforeObj);
          positionEvals[i] = beforeObj;
        }
      }

      const bestMoveSan = beforeObj.bestMove
        ? uciLineToSan(fenBefore, [beforeObj.bestMove], 1)[0] || beforeObj.bestMove
        : san;

      const cls = classifyMove({
        fenBefore,
        fenAfter,
        color,
        moveUci: uci,
        bestMoveUci: beforeObj.bestMove,
        evalBefore: beforeObj.score,
        evalAfter,
        secondBestEval: beforeObj.secondScore,
        bestLineAfterUci: evalAfterObj.pv,
        isBook,
        legalMoveCount,
        isCheckmate,
        prevMoveWasBlunderOrMiss: prevWasBlunderOrMiss,
      });

      const accuracy =
        cls.classification === 'book' || cls.classification === 'forced' || cls.classification === 'best'
          ? 100
          : moveAccuracyFromLoss(cls.winPctLoss);

      const comment = generateCoachComment({
        san,
        uci,
        fenBefore,
        fenAfter,
        color,
        classification: cls.classification,
        bestMoveSan,
        bestMoveUci: beforeObj.bestMove,
        refutationUci: evalAfterObj.pv,
        evalBefore: beforeObj.score,
        evalAfter,
        openingName: opening?.name,
      });

      const analyzed: AnalyzedMove = {
        ply: i + 1,
        moveNumber,
        color,
        san,
        uci,
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        fenBefore,
        fenAfter,
        evalBefore: beforeObj.score,
        evalAfter,
        bestMoveUci: beforeObj.bestMove,
        bestMoveSan,
        bestLineUci: beforeObj.pv,
        refutationUci: evalAfterObj.pv,
        secondBestEval: beforeObj.secondScore,
        winPctBefore: cls.winPctBefore,
        winPctAfter: cls.winPctAfter,
        winPctLoss: cls.winPctLoss,
        accuracy,
        classification: cls.classification,
        comment,
        openingName: opening?.name,
      };

      partialMoves.push(analyzed);
      if (color === 'w') whiteCounts[cls.classification] += 1;
      else blackCounts[cls.classification] += 1;
      prevWasBlunderOrMiss = cls.classification === 'blunder' || cls.classification === 'miss';

      onProgress?.({ currentPly: i + 1, totalPlies, partialMoves: [...partialMoves] });
    }

    const whiteMoves = partialMoves.filter((m) => m.color === 'w');
    const blackMoves = partialMoves.filter((m) => m.color === 'b');
    const whiteAccuracy = computeGameAccuracy(
      whiteMoves.map((m) => m.accuracy),
      whiteMoves.map((m) => scoreToWinPct(m.evalBefore, 'w')),
    );
    const blackAccuracy = computeGameAccuracy(
      blackMoves.map((m) => m.accuracy),
      blackMoves.map((m) => scoreToWinPct(m.evalBefore, 'b')),
    );

    const wElo = Number(parsed.headers.WhiteElo);
    const bElo = Number(parsed.headers.BlackElo);

    const pgnHash = hashString(pgn.trim());
    const review: GameReview = {
      id: `rev_${pgnHash}_d${depth}`,
      pgnHash,
      depth,
      createdAt: Date.now(),
      headers: parsed.headers,
      openingName: parsed.headers.Opening || lastOpening,
      whiteAccuracy,
      blackAccuracy,
      whitePhase: computePhaseAccuracies(whiteMoves),
      blackPhase: computePhaseAccuracies(blackMoves),
      whiteEstRating: estimateGameRating(whiteAccuracy, Number.isFinite(bElo) ? bElo : undefined),
      blackEstRating: estimateGameRating(blackAccuracy, Number.isFinite(wElo) ? wElo : undefined),
      whiteCounts,
      blackCounts,
      moves: partialMoves,
    };

    const gameRef =
      parsed.headers.White && parsed.headers.Black ? `${parsed.headers.White} vs ${parsed.headers.Black}` : 'Analyzed Game';
    const mistakePuzzles: Puzzle[] = [];
    for (const m of partialMoves) {
      if (
        (m.classification === 'blunder' || m.classification === 'miss' || m.classification === 'mistake') &&
        m.winPctLoss >= 14
      ) {
        const p = buildMistakePuzzle({ move: m, pgnHash, gameRef });
        if (p) mistakePuzzles.push(p);
      }
    }

    return { review, mistakePuzzles };
  } finally {
    signal?.removeEventListener('abort', onAbort);
    client.dispose();
  }
}

export function classificationSummaryLabel(c: MoveClassification): string {
  return c.charAt(0).toUpperCase() + c.slice(1);
}
