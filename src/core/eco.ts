// Opening book backed by the Lichess chess-openings dataset (CC0), see scripts/buildEco.mjs.
// Matching is position-based, so transpositions are recognised.
//
// src/data/eco.json keys are the FNV-1a 32-bit hash (lowercase hex, 8 chars) of the first four
// FEN fields (placement, side to move, castling, en-passant) joined by single spaces.
// `named` maps key -> [eco, name] for positions ending a named line; `book` is a concatenation
// of 8-char keys for intermediate positions on those lines.
import { Chess } from 'chess.js';


export interface EcoEntry {
  eco: string;
  name: string;
  moves: string;
}

export interface OpeningInfo {
  eco: string;
  name: string;
}

interface EcoJson {
  maxPly: number;
  named: Record<string, [string, string]>;
  book: string;
}

// The ~290 KB opening table is loaded on demand so it stays out of the initial bundle.
// Until loadEco() resolves, lookups simply report "not book" / no opening name.
const NAMED = new Map<string, OpeningInfo>();
const BOOK = new Set<string>();
let MAX_PLY = 0;
let loadPromise: Promise<void> | null = null;

export function loadEco(): Promise<void> {
  if (!loadPromise) {
    loadPromise = import('../data/eco.json').then((mod) => {
      const data = (mod.default ?? mod) as unknown as EcoJson;
      for (const [key, [eco, name]] of Object.entries(data.named)) NAMED.set(key, { eco, name });
      for (let i = 0; i + 8 <= data.book.length; i += 8) BOOK.add(data.book.slice(i, i + 8));
      MAX_PLY = data.maxPly;
    });
  }
  return loadPromise;
}

export function isEcoLoaded(): boolean {
  return MAX_PLY > 0;
}

function fnv1a(str: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

function keyFromFen(fen: string): string {
  return fnv1a(fen.trim().split(/\s+/).slice(0, 4).join(' '));
}

/** Position keys after each ply of `sans` from the start position; stops at the first illegal SAN. */
function replayKeys(sans: string[], limit: number): string[] {
  const chess = new Chess();
  const keys: string[] = [];
  const n = Math.min(sans.length, limit);
  for (let i = 0; i < n; i++) {
    try {
      chess.move(sans[i]);
    } catch {
      break;
    }
    keys.push(keyFromFen(chess.fen()));
  }
  return keys;
}

const isBookKey = (key: string) => NAMED.has(key) || BOOK.has(key);

export function isKnownBookLine(sans: string[]): boolean {
  if (sans.length === 0 || sans.length > MAX_PLY) return false;
  const keys = replayKeys(sans, sans.length);
  if (keys.length !== sans.length) return false;
  return isBookKey(keys[keys.length - 1]);
}

export function detectOpening(sans: string[]): OpeningInfo | null {
  // Positions deeper than the longest book line can still be a transposition into a named
  // position, but the name only changes within book depth; cap replay for speed.
  const keys = replayKeys(sans, Math.max(MAX_PLY, 0) * 2);
  for (let i = keys.length - 1; i >= 0; i--) {
    const hit = NAMED.get(keys[i]);
    if (hit) return { eco: hit.eco, name: hit.name };
  }
  return null;
}

export function detectOpeningFromFen(fen: string): OpeningInfo | null {
  const hit = NAMED.get(keyFromFen(fen));
  return hit ? { eco: hit.eco, name: hit.name } : null;
}
