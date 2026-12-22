import { afterEach, describe, expect, it, vi } from 'vitest';
import { Chess } from 'chess.js';
import type { AnalyzedMove } from '../chessTypes';
import { checkmatedScore, formatScore } from '../accuracy';
import { classifyMove, isPieceSacrifice } from '../classifier';
import { generateCoachComment } from '../coach';
import { parseGamePgn, parsePgnHeaders } from '../pgn';
import { updatePuzzleRating } from '../rating';
import { detectMoveMotifs, detectPuzzleThemes, hangingPieces } from '../tactics';
import { buildTreeFromPgn, createMoveTree, addMoveToTree, exportTreeToPgn, getMainLine } from '../variationTree';
import { parseUciInfoLine } from '../../engine/uciParser';
import { buildMistakePuzzle } from '../../engine/gameReviewer';
import { StockfishClient } from '../../engine/stockfishWorker';

const ITALIAN = 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4';

function fenAfter(fen: string, uci: string) {
  const c = new Chess(fen);
  c.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
  return c.fen();
}

describe('classifier edge cases', () => {
  const base = {
    isBook: false,
    legalMoveCount: 30,
    isCheckmate: false,
  };

  it('detects a real piece sacrifice but not an equal trade', () => {
    expect(isPieceSacrifice(ITALIAN, 'c4f7', [])).toBe(true); // Bxf7+ Kxf7 gives up a bishop for a pawn
    // Knight takes a defended knight: an equal trade, not a sacrifice
    const trade = 'r1bqkb1r/pppp1ppp/2n5/4p3/3nP3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 4';
    expect(isPieceSacrifice(trade, 'f3d4', [])).toBe(false);
  });

  it('marks a sound sacrifice as brilliant, but not when already completely winning', () => {
    const input = {
      ...base,
      fenBefore: ITALIAN,
      fenAfter: fenAfter(ITALIAN, 'c4f7'),
      color: 'w' as const,
      moveUci: 'c4f7',
      bestMoveUci: 'c4f7',
      evalBefore: { cp: 30 },
      evalAfter: { cp: 30 },
    };
    expect(classifyMove(input).classification).toBe('brilliant');
    expect(classifyMove({ ...input, evalBefore: { cp: 900 }, evalAfter: { cp: 900 } }).classification).toBe('best');
  });

  it('distinguishes Miss from Blunder', () => {
    const start = new Chess().fen();
    const miss = classifyMove({
      ...base,
      fenBefore: start,
      fenAfter: start,
      color: 'w',
      moveUci: 'a2a3',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: 400 },
      evalAfter: { cp: 50 },
      prevMoveWasBlunderOrMiss: true,
    });
    expect(miss.classification).toBe('miss');

    const blunder = classifyMove({
      ...base,
      fenBefore: start,
      fenAfter: start,
      color: 'w',
      moveUci: 'a2a3',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: 400 },
      evalAfter: { cp: -400 },
    });
    expect(blunder.classification).toBe('blunder');
  });

  it('never flags a checkmating move as a mistake', () => {
    const fen = '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1';
    const after = fenAfter(fen, 'd1d8');
    const res = classifyMove({
      ...base,
      fenBefore: fen,
      fenAfter: after,
      color: 'w',
      moveUci: 'd1d8',
      bestMoveUci: 'd1d7',
      evalBefore: { cp: 0 },
      evalAfter: checkmatedScore('b'),
      isCheckmate: true,
    });
    expect(res.classification).toBe('best');
    expect(res.winPctLoss).toBe(0);
  });

  it('allowing a forced mate is a blunder', () => {
    const start = new Chess().fen();
    const res = classifyMove({
      ...base,
      fenBefore: start,
      fenAfter: start,
      color: 'w',
      moveUci: 'f2f3',
      bestMoveUci: 'e2e4',
      evalBefore: { cp: -50 },
      evalAfter: { mate: -2 },
    });
    expect(res.classification).toBe('blunder');
  });
});

describe('scores', () => {
  it('parses "mate 0" as a terminal checkmate for the side not to move', () => {
    const line = parseUciInfoLine('info depth 0 score mate 0 pv a1a2', 'w');
    expect(line?.score).toEqual({ mate: -1, terminal: true });
    expect(formatScore(checkmatedScore('w'))).toBe('0-1');
    expect(formatScore(checkmatedScore('b'))).toBe('1-0');
  });
});

describe('tactics', () => {
  it('detects a knight fork of king and rook', () => {
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const res = detectMoveMotifs(fen, 'b5c7');
    expect(res.motifs).toContain('fork');
    expect(res.notes[0]).toMatch(/forks the (king|rook) and (king|rook)/);
  });

  it('detects a pin and hanging pieces', () => {
    expect(detectMoveMotifs('4k3/8/8/8/8/8/8/R3K3 w - - 0 1', 'a1e1').motifs).toEqual([]); // illegal move tolerated
    const pin2 = detectMoveMotifs('4k3/4n3/8/8/8/8/8/R5K1 w - - 0 1', 'a1e1');
    expect(pin2.motifs).toContain('pin');
    expect(hangingPieces('4k3/8/8/3n4/8/8/8/3RK3 b - - 0 1', 'b').map((h) => h.square)).toContain('d5');
  });

  it('tags mating puzzle lines', () => {
    expect(detectPuzzleThemes('6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', ['d1d8'])).toEqual(
      expect.arrayContaining(['mateIn1', 'backRankMate']),
    );
  });

  it('writes coach comments that mention the motif', () => {
    const fen = 'r3k3/8/8/1N6/8/8/8/4K3 w - - 0 1';
    const comment = generateCoachComment({
      san: 'Nc7+',
      uci: 'b5c7',
      fenBefore: fen,
      fenAfter: fenAfter(fen, 'b5c7'),
      color: 'w',
      classification: 'best',
      bestMoveSan: 'Nc7+',
      bestMoveUci: 'b5c7',
      evalBefore: { cp: 500 },
      evalAfter: { cp: 500 },
    });
    expect(comment).toContain('forks');
  });
});

describe('PGN and variation tree', () => {
  const pgn = `[Event "Test \\"quoted\\""]
[White "A"]
[Black "B"]

1. e4 {best by test} e5 $1 2. Nf3 (2. f4 exf4 (2... d5) 3. Nf3) 2... Nc6 ; rest of line comment
3. Bb5 a6 *`;

  it('unescapes quoted header values', () => {
    expect(parsePgnHeaders(pgn).Event).toBe('Test "quoted"');
  });

  it('imports comments, NAGs and nested variations', () => {
    const tree = buildTreeFromPgn(pgn)!;
    expect(tree).not.toBeNull();
    const main = getMainLine(tree).map((n) => n.san);
    expect(main).toEqual(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6']);
    const e4 = getMainLine(tree)[0];
    expect(e4.comment).toBe('best by test');
    const e5 = tree.nodes[e4.children[0]];
    expect(e5.children.map((id) => tree.nodes[id].san)).toEqual(['Nf3', 'f4']);
    const f4 = tree.nodes[e5.children[1]];
    expect(f4.children.map((id) => tree.nodes[id].san)).toEqual(['exf4', 'd5']);
  });

  it('round-trips through PGN export', () => {
    const tree = buildTreeFromPgn(pgn)!;
    const exported = exportTreeToPgn(tree, { White: 'A', Black: 'B' });
    const again = buildTreeFromPgn(exported)!;
    expect(exportTreeToPgn(again, { White: 'A', Black: 'B', Date: '2024.01.01' })).toBe(
      exportTreeToPgn(tree, { White: 'A', Black: 'B', Date: '2024.01.01' }),
    );
  });

  it('exports SetUp/FEN for custom start positions so reviews replay correctly', () => {
    const fen = '4k3/8/8/8/8/8/4P3/4K3 w - - 0 1';
    const tree = createMoveTree(fen);
    const added = addMoveToTree(tree, tree.rootId, 'e4')!;
    const exported = exportTreeToPgn(added.tree, {});
    expect(exported).toContain(`[FEN "${fen}"]`);
    const parsed = parseGamePgn(exported);
    expect(parsed.startFen).toBe(fen);
    expect(parsed.sans).toEqual(['e4']);
  });

  it('rejects malformed PGN', () => {
    expect(() => parseGamePgn('1. e4 e5 2. Qxz9')).toThrow();
    expect(buildTreeFromPgn('1. e4 e5 2. Ke2 Ke7')).not.toBeNull();
    expect(buildTreeFromPgn('1. e4 e4')).toBeNull();
  });
});

describe('rating bounds', () => {
  it('clamps rating and enforces a minimum change', () => {
    expect(updatePuzzleRating(3200, 600, true).next).toBe(3200);
    expect(updatePuzzleRating(400, 2500, false).next).toBe(400);
    expect(updatePuzzleRating(1500, 600, true).delta).toBeGreaterThanOrEqual(4);
    expect(updatePuzzleRating(1500, 2500, false).delta).toBeLessThanOrEqual(-4);
  });
});

describe('mistake puzzles', () => {
  const move = {
    ply: 7,
    moveNumber: 4,
    color: 'w',
    san: 'd3',
    uci: 'd2d3',
    fenBefore: ITALIAN,
    evalBefore: { cp: 40 },
    bestMoveUci: 'e1g1',
    bestLineUci: ['e1g1', 'e8g8', 'd2d3'],
    winPctLoss: 20,
    classification: 'mistake',
  } as unknown as AnalyzedMove;

  it('uses a single-move solution unless the line is a forced mate', () => {
    const p = buildMistakePuzzle({ move, pgnHash: 'abc', gameRef: 'A vs B' })!;
    expect(p.moves).toEqual(['e1g1']);
    expect(p.themes).toContain('quietMove');
    expect(p.id).toBe('mist_abc_7');
  });

  it('keeps the whole line for a verified forced mate', () => {
    // White mates in 2: 1. Ra7 Kg8 2. Rb8#
    const fen = '7k/8/8/8/8/8/R7/1R4K1 w - - 0 1';
    const p = buildMistakePuzzle({
      move: { ...move, fenBefore: fen, uci: 'g1f1', evalBefore: { mate: 2 }, bestMoveUci: 'a2a7', bestLineUci: ['a2a7', 'h8g8', 'b1b8'] },
      pgnHash: 'x',
      gameRef: 'A vs B',
    })!;
    expect(p.moves).toEqual(['a2a7', 'h8g8', 'b1b8']);
    expect(p.themes).toContain('mateIn2');
  });
});

describe('StockfishClient serialization', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('never attributes output of a stopped search to the next position', async () => {
    const posted: string[] = [];
    class FakeWorker {
      listeners: Array<(e: { data: string }) => void> = [];
      searching = false;
      addEventListener(type: string, fn: (e: { data: string }) => void) {
        if (type === 'message') this.listeners.push(fn);
      }
      emit(line: string) {
        setTimeout(() => this.listeners.forEach((l) => l({ data: line })), 0);
      }
      postMessage(cmd: string) {
        posted.push(cmd);
        if (cmd === 'uci') this.emit('uciok');
        else if (cmd === 'isready') this.emit('readyok');
        else if (cmd.startsWith('go')) {
          this.searching = true;
          // Emits one info line then waits for "stop" (like an infinite-ish search)
          this.emit('info depth 5 multipv 1 score cp 50 pv e2e4');
        } else if (cmd === 'stop' && this.searching) {
          this.searching = false;
          // Stale output arrives after the stop, as with the real engine
          this.emit('info depth 6 multipv 1 score cp 999 pv d2d4');
          this.emit('bestmove d2d4');
        }
      }
      terminate() {}
    }
    vi.stubGlobal('Worker', FakeWorker);

    const client = new StockfishClient();
    const first = client.analyze({ fen: new Chess().fen(), depth: 30 });
    await new Promise((r) => setTimeout(r, 5));
    const updates: number[] = [];
    const second = client.analyze({
      fen: 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1',
      depth: 30,
      onUpdate: (lines) => updates.push(lines[0].score.cp ?? 0),
    });

    const r1 = await first;
    expect(r1.aborted).toBe(true);
    // The new position is only sent after the old search reported bestmove
    const stopIdx = posted.indexOf('stop');
    const secondPosIdx = posted.lastIndexOf('position fen rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1');
    expect(secondPosIdx).toBeGreaterThan(stopIdx);

    await new Promise((r) => setTimeout(r, 5));
    // Only the second search's own info (cp 50 from Black's view => -50) was reported
    expect(updates).toEqual([-50]);
    client.stop();
    const r2 = await second;
    expect(r2.aborted).toBe(true);
    client.dispose();
  });
});
