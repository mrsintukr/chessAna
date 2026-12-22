import type { Color, EngineLine, EngineScore } from '../core/chessTypes';

/**
 * Parse a UCI `info ...` line from Stockfish.
 * Converts score to ALWAYS be from White's perspective using sideToMove.
 */
export function parseUciInfoLine(line: string, sideToMove: Color): EngineLine | null {
  if (!line.startsWith('info ')) return null;
  if (!line.includes(' pv ')) return null;
  // Ignore lowerbound/upperbound interim lines if no exact score
  if (line.includes(' lowerbound ') || line.includes(' upperbound ')) return null;

  const depthMatch = /\bdepth (\d+)/.exec(line);
  if (!depthMatch) return null;
  const depth = Number(depthMatch[1]);

  const multipvMatch = /\bmultipv (\d+)/.exec(line);
  const multipv = multipvMatch ? Number(multipvMatch[1]) : 1;

  const npsMatch = /\bnps (\d+)/.exec(line);
  const nodesMatch = /\bnodes (\d+)/.exec(line);

  const scoreMatch = /\bscore (cp|mate) (-?\d+)/.exec(line);
  if (!scoreMatch) return null;

  const sign = sideToMove === 'w' ? 1 : -1;
  const raw = Number(scoreMatch[2]);
  let score: EngineScore;
  if (scoreMatch[1] === 'mate') {
    // "mate 0" means the side to move is already checkmated
    score = raw === 0 ? { mate: -sign, terminal: true } : { mate: raw * sign };
  } else {
    score = { cp: raw * sign };
  }

  const pvIdx = line.indexOf(' pv ');
  const pvRaw = line.slice(pvIdx + 4).trim();
  const pv = pvRaw.split(/\s+/).filter(Boolean);
  if (pv.length === 0) return null;

  return {
    multipv,
    depth,
    nps: npsMatch ? Number(npsMatch[1]) : undefined,
    nodes: nodesMatch ? Number(nodesMatch[1]) : undefined,
    score,
    pv,
  };
}

export function parseBestMove(line: string): string | null {
  if (!line.startsWith('bestmove ')) return null;
  const parts = line.trim().split(/\s+/);
  const mv = parts[1];
  if (!mv || mv === '(none)') return null;
  return mv;
}
