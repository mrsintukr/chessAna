import { Chess } from 'chess.js';
import type { Color, GameHeaders, PieceType } from './chessTypes';

export function hashString(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16);
}

export function parsePgnHeaders(pgn: string): GameHeaders {
  const headers: GameHeaders = {};
  const regex = /\[([A-Za-z0-9_]+)\s+"((?:[^"\\]|\\.)*)"\]/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(pgn)) !== null) {
    headers[match[1]] = match[2].replace(/\\(["\\])/g, '$1');
  }
  return headers;
}

export function splitMultiPgn(raw: string): string[] {
  const normalized = raw.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const parts = normalized.split(/\n(?=\[Event\s+")/g).map((s) => s.trim()).filter(Boolean);
  return parts.length > 0 ? parts : [normalized];
}

export interface ParsedGame {
  headers: GameHeaders;
  sans: string[];
  ucis: string[];
  fens: string[]; // index 0 = starting FEN, length = sans.length + 1
  startFen: string;
}

export function parseGamePgn(pgn: string): ParsedGame {
  const headers = parsePgnHeaders(pgn);
  const loader = new Chess();
  loader.loadPgn(pgn, { strict: false });
  const history = loader.history({ verbose: true });

  const startFen = headers.FEN || new Chess().fen();
  const replay = new Chess(startFen);
  const fens: string[] = [replay.fen()];
  const sans: string[] = [];
  const ucis: string[] = [];

  for (const m of history) {
    const moved = replay.move(m.san);
    if (!moved) break;
    sans.push(moved.san);
    ucis.push(`${moved.from}${moved.to}${moved.promotion ?? ''}`);
    fens.push(replay.fen());
  }

  return { headers, sans, ucis, fens, startFen };
}

export function uciLineToSan(fen: string, ucis: string[], maxMoves = 8): string[] {
  const chess = new Chess(fen);
  const out: string[] = [];
  for (const uci of ucis.slice(0, maxMoves)) {
    if (!uci || uci.length < 4) break;
    try {
      const m = chess.move({
        from: uci.slice(0, 2),
        to: uci.slice(2, 4),
        promotion: uci.slice(4) || undefined,
      });
      if (!m) break;
      out.push(m.san);
    } catch {
      break;
    }
  }
  return out;
}

export interface MaterialSummary {
  whiteCaptured: PieceType[]; // Black pieces captured by White
  blackCaptured: PieceType[]; // White pieces captured by Black
  whiteAdvantage: number;     // positive = White up, negative = Black up
}

const START_COUNTS: Record<PieceType, number> = { p: 8, n: 2, b: 2, r: 2, q: 1, k: 1 };
const VALUES: Record<PieceType, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const ORDER: PieceType[] = ['p', 'n', 'b', 'r', 'q'];

export function computeMaterialSummary(fen: string): MaterialSummary {
  const chess = new Chess(fen);
  const present: Record<Color, Record<PieceType, number>> = {
    w: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
    b: { p: 0, n: 0, b: 0, r: 0, q: 0, k: 0 },
  };
  for (const row of chess.board()) {
    for (const sq of row) {
      if (sq) present[sq.color][sq.type]++;
    }
  }

  const whiteCaptured: PieceType[] = [];
  const blackCaptured: PieceType[] = [];
  let whiteScore = 0;
  let blackScore = 0;

  for (const t of ORDER) {
    const missingB = Math.max(0, START_COUNTS[t] - present.b[t]);
    const missingW = Math.max(0, START_COUNTS[t] - present.w[t]);
    for (let i = 0; i < missingB; i++) whiteCaptured.push(t);
    for (let i = 0; i < missingW; i++) blackCaptured.push(t);
    whiteScore += present.w[t] * VALUES[t];
    blackScore += present.b[t] * VALUES[t];
  }

  return {
    whiteCaptured,
    blackCaptured,
    whiteAdvantage: whiteScore - blackScore,
  };
}
