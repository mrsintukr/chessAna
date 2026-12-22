import { beforeAll, describe, expect, it } from 'vitest';
import { Chess } from 'chess.js';
import { computeGameAccuracy, formatScore, moveAccuracyFromLoss, scoreToWinPct } from '../accuracy';
import { classifyMove } from '../classifier';
import { detectOpening, detectOpeningFromFen, isKnownBookLine, loadEco } from '../eco';

beforeAll(async () => {
  await loadEco();
});
import { parseGamePgn, splitMultiPgn } from '../pgn';
import { updatePuzzleRating } from '../rating';
import { addMoveToTree, buildTreeFromSans, deleteBranch, exportTreeToPgn, promoteVariation } from '../variationTree';
import { parseUciInfoLine } from '../../engine/uciParser';
import { SAMPLE_GAMES } from '../../data/sampleGames';
import { BUILTIN_PUZZLES } from '../../data/puzzles';

describe('accuracy math', () => {
  it('maps 0 cp to 50% Win% and positive cp symmetrically', () => {
    expect(scoreToWinPct({ cp: 0 }, 'w')).toBeCloseTo(50, 2);
    expect(scoreToWinPct({ cp: 100 }, 'w')).toBeCloseTo(59.1, 1);
    expect(scoreToWinPct({ cp: 100 }, 'b')).toBeCloseTo(40.9, 1);
  });

  it('gives 100% accuracy for 0 Win% loss and decreases monotonically', () => {
    expect(moveAccuracyFromLoss(0)).toBe(100);
    expect(moveAccuracyFromLoss(5)).toBeGreaterThan(moveAccuracyFromLoss(15));
    expect(moveAccuracyFromLoss(15)).toBeGreaterThan(moveAccuracyFromLoss(35));
    expect(moveAccuracyFromLoss(100)).toBeGreaterThanOrEqual(0);
  });

  it('formats cp and mate scores cleanly', () => {
    expect(formatScore({ cp: 142 })).toBe('+1.4');
    expect(formatScore({ cp: -275 })).toBe('-2.8');
    expect(formatScore({ mate: 3 })).toBe('M3');
    expect(formatScore({ mate: -2 })).toBe('-M2');
  });

  it('aggregates game accuracy cleanly with harmonic blend', () => {
    expect(computeGameAccuracy([100, 100, 100])).toBe(100);
    const mixed = computeGameAccuracy([100, 100, 100, 25], [50, 52, 55, 25]);
    expect(mixed).toBeLessThan(85);
    expect(mixed).toBeGreaterThan(50);
  });
});

describe('move classifier', () => {
  const startFen = new Chess().fen();

  it('marks book theory moves as book', () => {
    const res = classifyMove({
      fenBefore: startFen,
      fenAfter: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      color: 'w',
      moveUci: 'e2e4',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: 30 },
      evalAfter: { cp: 30 },
      isBook: true,
      legalMoveCount: 20,
      isCheckmate: false,
    });
    expect(res.classification).toBe('book');
  });

  it('marks large evaluation swings as blunder', () => {
    const res = classifyMove({
      fenBefore: startFen,
      fenAfter: startFen,
      color: 'w',
      moveUci: 'f2f3',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: 40 },
      evalAfter: { cp: -450 },
      isBook: false,
      legalMoveCount: 20,
      isCheckmate: false,
    });
    expect(res.classification).toBe('blunder');
  });

  it('marks only-good move with wide gap over second best as great', () => {
    const res = classifyMove({
      fenBefore: startFen,
      fenAfter: startFen,
      color: 'w',
      moveUci: 'e2e4',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: 150 },
      evalAfter: { cp: 150 },
      secondBestEval: { cp: -180 },
      isBook: false,
      legalMoveCount: 20,
      isCheckmate: false,
    });
    expect(res.classification).toBe('great');
  });
});

describe('variationTree & PGN', () => {
  it('supports branching, promoting, deleting, and exporting PGN', () => {
    const { tree, mainLineIds } = buildTreeFromSans(['e4', 'e5', 'Nf3']);
    const afterE4 = mainLineIds[0];
    const branch = addMoveToTree(tree, afterE4, 'c5');
    expect(branch).not.toBeNull();
    expect(branch!.tree.nodes[afterE4].children.length).toBe(2);

    const pgn = exportTreeToPgn(branch!.tree, { White: 'Alice', Black: 'Bob' });
    expect(pgn).toContain('1. e4 e5');
    expect(pgn).toContain('(1... c5)');

    const promoted = promoteVariation(branch!.tree, branch!.nodeId);
    expect(promoted.nodes[afterE4].children[0]).toBe(branch!.nodeId);

    const deleted = deleteBranch(promoted, branch!.nodeId);
    expect(deleted.tree.nodes[afterE4].children.length).toBe(1);
  });

  it('parses all classic sample games cleanly', () => {
    for (const g of SAMPLE_GAMES) {
      const parsed = parseGamePgn(g.pgn);
      expect(parsed.sans.length).toBeGreaterThan(10);
      expect(parsed.fens.length).toBe(parsed.sans.length + 1);
    }
    expect(splitMultiPgn(SAMPLE_GAMES[0].pgn).length).toBe(1);
  });

  it('detects openings and book lines', () => {
    expect(isKnownBookLine(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5'])).toBe(true);
    expect(detectOpening(['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'])?.name).toContain('Najdorf');
  });

  it('recognises transpositions and rejects nonsense lines', () => {
    const viaKnight = detectOpening(['Nf3', 'd5', 'd4']);
    const viaPawn = detectOpening(['d4', 'd5', 'Nf3']);
    expect(viaKnight).not.toBeNull();
    expect(viaKnight).toEqual(viaPawn);
    expect(viaKnight?.eco).toBe('D02');
    expect(isKnownBookLine(['Nf3', 'd5', 'd4'])).toBe(true);
    expect(detectOpeningFromFen('rnbqkbnr/ppp1pppp/8/3p4/3P4/5N2/PPP1PPPP/RNBQKB1R b KQkq - 1 2')).toEqual(viaPawn);
    expect(isKnownBookLine(['a4'])).toBe(true);
    expect(isKnownBookLine(['a4', 'h5', 'Ra3'])).toBe(false);
    expect(isKnownBookLine(['e4', 'e5', 'Xx9'])).toBe(false);
  });
});

describe('UCI parser & rating', () => {
  it('normalizes Black-to-move scores to White perspective', () => {
    const line = parseUciInfoLine('info depth 14 multipv 1 nps 450000 score cp 120 pv e7e5 g1f3', 'b');
    expect(line?.score.cp).toBe(-120);
    expect(line?.depth).toBe(14);
    expect(line?.pv).toEqual(['e7e5', 'g1f3']);
  });

  it('updates puzzle rating symmetrically', () => {
    const win = updatePuzzleRating(1200, 1200, true);
    const loss = updatePuzzleRating(1200, 1200, false);
    expect(win.delta).toBeGreaterThan(0);
    expect(loss.delta).toBeLessThan(0);
  });
});

describe('built-in puzzle pack integrity', () => {
  it('has 100% legal FENs, setup moves, and solution sequences', () => {
    for (const p of BUILTIN_PUZZLES) {
      const chess = new Chess(p.fen);
      if (p.setupMove) {
        const s = chess.move({
          from: p.setupMove.slice(0, 2),
          to: p.setupMove.slice(2, 4),
          promotion: p.setupMove.slice(4) || undefined,
        });
        expect(s, `Invalid setup move in ${p.id}`).not.toBeNull();
      }
      for (const mv of p.moves) {
        const played = chess.move({
          from: mv.slice(0, 2),
          to: mv.slice(2, 4),
          promotion: mv.slice(4) || undefined,
        });
        expect(played, `Invalid solution move ${mv} in ${p.id}`).not.toBeNull();
      }
    }
  });

  const playUci = (chess: Chess, uci: string) => {
    try {
      return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
    } catch {
      return null;
    }
  };
  const MATE_THEMES = new Set(['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate']);

  it('has odd-length solutions ending on the user move', () => {
    for (const p of BUILTIN_PUZZLES) {
      expect(p.moves.length % 2, `Even solution length in ${p.id}`).toBe(1);
    }
  });

  it('ends in checkmate for every mate-themed puzzle', () => {
    for (const p of BUILTIN_PUZZLES) {
      if (!p.themes.some((t) => MATE_THEMES.has(t))) continue;
      const chess = new Chess(p.fen);
      if (p.setupMove) expect(playUci(chess, p.setupMove), `Invalid setup move in ${p.id}`).not.toBeNull();
      for (const mv of p.moves) expect(playUci(chess, mv), `Invalid move ${mv} in ${p.id}`).not.toBeNull();
      expect(chess.isCheckmate(), `No checkmate at end of ${p.id}`).toBe(true);
    }
  });

  it('has at least 300 puzzles spanning beginner to expert ratings', () => {
    expect(BUILTIN_PUZZLES.length).toBeGreaterThanOrEqual(300);
    expect(new Set(BUILTIN_PUZZLES.map((p) => p.id)).size).toBe(BUILTIN_PUZZLES.length);
    expect(BUILTIN_PUZZLES.some((p) => p.rating < 900)).toBe(true);
    expect(BUILTIN_PUZZLES.some((p) => p.rating > 2000)).toBe(true);
  });
});
