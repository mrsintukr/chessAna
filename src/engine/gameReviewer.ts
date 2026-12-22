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
import { computeGameAccuracy, estimateGameRating, moveAccuracyFromLoss, scoreToWinPct } from '../core/accuracy';
import { classifyMove } from '../core/classifier';
import { generateCoachComment } from '../core/coach';
import { detectOpening, isKnownBookLine } from '../core/eco';
import { hashString, parseGamePgn, uciLineToSan } from '../core/pgn';
import { StockfishClient } from './stockfishWorker';

export interface ReviewProgress {
  currentPly: number;
  totalPlies: number;
  partialMoves: AnalyzedMove[];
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

  try {
    await client.init();

    // Evaluate every FEN position once (0 .. totalPlies) with MultiPV 2 for Great/Brilliant detection
    const positionEvals: Array<{
      bestMove: string;
      score: EngineScore;
      secondScore?: EngineScore;
      pv: string[];
    }> = [];

    const partialMoves: AnalyzedMove[] = [];
    const whiteCounts = emptyCounts();
    const blackCounts = emptyCounts();
    let prevWasBlunderOrMiss = false;
    let lastOpening = parsed.headers.Opening || 'Starting Position';

    const evaluateFen = async (fen: string, plyIdx: number) => {
      const chess = new Chess(fen);
      if (chess.isCheckmate()) {
        const score: EngineScore = chess.turn() === 'w' ? { mate: 0 } : { mate: 0 };
        return { bestMove: '', score, pv: [] };
      }
      if (chess.isDraw()) {
        return { bestMove: '', score: { cp: 0 }, pv: [] };
      }
      const legalCount = chess.moves().length;
      if (legalCount === 1) {
        const only = chess.moves({ verbose: true })[0];
        const uci = `${only.from}${only.to}${only.promotion ?? ''}`;
        const quick = await client.analyze({ fen, depth: Math.min(8, depth), multipv: 1 });
        return {
          bestMove: uci,
          score: quick.lines[0]?.score ?? { cp: 0 },
          pv: quick.lines[0]?.pv ?? [uci],
        };
      }

      // Slightly shallower depth for book moves to make review super snappy
      const isLikelyBook = plyIdx <= 10 && isKnownBookLine(parsed.sans.slice(0, plyIdx));
      const useDepth = isLikelyBook ? Math.min(9, depth) : depth;
      const res = await client.analyze({ fen, depth: useDepth, multipv: 2 });
      const top = res.lines[0];
      const second = res.lines[1];
      return {
        bestMove: res.bestMove || top?.pv[0] || '',
        score: top?.score ?? { cp: 0 },
        secondScore: second?.score,
        pv: top?.pv ?? [],
      };
    };

    // Prime position 0
    positionEvals.push(await evaluateFen(parsed.fens[0], 0));

    for (let i = 0; i < totalPlies; i++) {
      if (signal?.aborted) throw new Error('Review cancelled');

      const fenBefore = parsed.fens[i];
      const fenAfter = parsed.fens[i + 1];
      const san = parsed.sans[i];
      const uci = parsed.ucis[i];
      const color = i % 2 === 0 ? 'w' : 'b';
      const moveNumber = Math.floor(i / 2) + 1;

      const evalAfterObj = await evaluateFen(fenAfter, i + 1);
      positionEvals.push(evalAfterObj);

      const beforeObj = positionEvals[i];
      const chessBefore = new Chess(fenBefore);
      const chessAfter = new Chess(fenAfter);
      const isCheckmate = chessAfter.isCheckmate();
      const legalMoveCount = chessBefore.moves().length;

      // For checkmate, set exact winning eval score from White POV
      const adjustedAfterScore: EngineScore = isCheckmate
        ? { mate: color === 'w' ? 0 : 0 }
        : evalAfterObj.score;

      const sansSoFar = parsed.sans.slice(0, i + 1);
      const isBook = isKnownBookLine(sansSoFar);
      const opening = detectOpening(sansSoFar);
      if (opening) lastOpening = opening.name;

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
        evalAfter: isCheckmate ? (color === 'w' ? { mate: 1 } : { mate: -1 }) : adjustedAfterScore,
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
        fenBefore,
        fenAfter,
        color,
        classification: cls.classification,
        bestMoveSan,
        evalBefore: beforeObj.score,
        evalAfter: isCheckmate ? (color === 'w' ? { mate: 1 } : { mate: -1 }) : adjustedAfterScore,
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
        evalAfter: isCheckmate ? (color === 'w' ? { mate: 1 } : { mate: -1 }) : adjustedAfterScore,
        bestMoveUci: beforeObj.bestMove,
        bestMoveSan,
        bestLineUci: beforeObj.pv,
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

      onProgress?.({
        currentPly: i + 1,
        totalPlies,
        partialMoves: [...partialMoves],
      });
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

    // Auto-extract personal Mistake/Blunder/Miss puzzles for training
    const mistakePuzzles: Puzzle[] = [];
    for (const m of partialMoves) {
      if (
        (m.classification === 'blunder' || m.classification === 'miss' || m.classification === 'mistake') &&
        m.winPctLoss >= 14 &&
        m.bestMoveUci &&
        m.bestMoveUci !== m.uci
      ) {
        const oppRef = parsed.headers.White && parsed.headers.Black ? `${parsed.headers.White} vs ${parsed.headers.Black}` : 'Analyzed Game';
        mistakePuzzles.push({
          id: `mist_${pgnHash}_${m.ply}`,
          fen: m.fenBefore,
          moves: m.bestLineUci.length > 0 ? m.bestLineUci.slice(0, 3) : [m.bestMoveUci],
          rating: Math.round((Number.isFinite(m.color === 'w' ? wElo : bElo) ? (m.color === 'w' ? wElo : bElo) : 1300) / 50) * 50,
          themes: [m.classification === 'blunder' ? 'hangingPiece' : 'fork'],
          source: 'mistake',
          title: `Find the better move (${m.san} was a ${m.classification})`,
          gameRef: oppRef,
        });
      }
    }

    return { review, mistakePuzzles };
  } finally {
    client.dispose();
  }
}

export function classificationSummaryLabel(c: MoveClassification): string {
  return c.charAt(0).toUpperCase() + c.slice(1);
}
