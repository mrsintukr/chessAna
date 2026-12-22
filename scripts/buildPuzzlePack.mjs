#!/usr/bin/env node
/**
 * Builds the built-in puzzle pack from the Lichess puzzle database (CC0),
 * via the Hugging Face datasets-server API (dataset: Lichess/chess-puzzles).
 *
 * Usage: node scripts/buildPuzzlePack.mjs [--count 400] [--out src/data/puzzles.json]
 *        [--pages 160] [--seed 1]
 *
 * Every selected puzzle is validated with chess.js: setup move legal, all
 * solution moves legal, and mate-themed puzzles must end in checkmate.
 */
import { writeFile, mkdir } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Chess } from 'chess.js';

const API = 'https://datasets-server.huggingface.co/rows';
const DATASET = 'Lichess/chess-puzzles';
const PAGE_SIZE = 100;
const DELAY_MS = 350;
const MIN_RATING = 600;
const MAX_RATING = 2600;
const BUCKET_SIZE = 100;
const MAX_SOLUTION_PLIES = 7;
const MIN_POPULARITY = 80;
const MIN_PLAYS = 500;

function parseArgs(argv) {
  const args = { count: 400, out: 'src/data/puzzles.json', pages: 160, seed: 1 };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined) throw new Error(`Missing value for ${a}`);
      return v;
    };
    if (a === '--count') args.count = Number(next());
    else if (a === '--out') args.out = next();
    else if (a === '--pages') args.pages = Number(next());
    else if (a === '--seed') args.seed = Number(next());
    else if (a === '--help' || a === '-h') {
      console.log('node scripts/buildPuzzlePack.mjs [--count N] [--out path] [--pages N] [--seed N]');
      process.exit(0);
    } else throw new Error(`Unknown argument: ${a}`);
  }
  for (const k of ['count', 'pages', 'seed']) {
    if (!Number.isFinite(args[k]) || args[k] <= 0) throw new Error(`Invalid --${k}`);
  }
  return args;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Deterministic PRNG so repeated runs pick the same offsets. */
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function fetchJson(url, attempt = 0) {
  let res;
  try {
    res = await fetch(url, { headers: { 'User-Agent': 'chessAna-puzzle-builder' } });
  } catch (err) {
    if (attempt < 4) {
      await sleep(1000 * 2 ** attempt);
      return fetchJson(url, attempt + 1);
    }
    throw err;
  }
  if (res.status === 429 || res.status >= 500) {
    if (attempt >= 8) throw new Error(`HTTP ${res.status} after retries: ${url}`);
    const retryAfter = Number(res.headers.get('retry-after'));
    const wait = Number.isFinite(retryAfter) && retryAfter > 0
      ? retryAfter * 1000
      : Math.min(60_000, 1500 * 2 ** attempt);
    console.warn(`  HTTP ${res.status}, retrying in ${Math.round(wait / 1000)}s`);
    await sleep(wait);
    return fetchJson(url, attempt + 1);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${url}`);
  return res.json();
}

const rowsUrl = (offset, length) =>
  `${API}?dataset=${encodeURIComponent(DATASET)}&config=default&split=train&offset=${offset}&length=${length}`;

// ---- Theme mapping -------------------------------------------------------
const DIRECT_THEMES = new Set([
  'mateIn1', 'mateIn2', 'mateIn3', 'hangingPiece', 'fork', 'pin', 'skewer',
  'discoveredAttack', 'deflection', 'sacrifice', 'promotion', 'smotheredMate',
  'backRankMate', 'attraction', 'trappedPiece', 'quietMove', 'defensiveMove',
]);
const MATE_THEMES = new Set(['mateIn1', 'mateIn2', 'mateIn3', 'backRankMate', 'smotheredMate']);

function mapThemes(lichessThemes) {
  const out = new Set();
  for (const t of lichessThemes ?? []) {
    if (DIRECT_THEMES.has(t)) out.add(t);
    else if (t === 'mateIn4' || t === 'mateIn5') out.add('mateIn3');
    else if (t === 'endgame' || t.endsWith('Endgame')) out.add('endgame');
  }
  return [...out];
}

// ---- Validation ----------------------------------------------------------
function playUci(chess, uci) {
  try {
    return chess.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci.slice(4) || undefined });
  } catch {
    return null;
  }
}

function toPuzzle(row) {
  const { PuzzleId, FEN, Moves, Rating, Popularity, NbPlays, Themes } = row;
  if (!PuzzleId || !FEN || !Moves || !Number.isFinite(Rating)) return null;
  if (Rating < MIN_RATING || Rating >= MAX_RATING) return null;
  if (Popularity !== undefined && Popularity < MIN_POPULARITY) return null;
  if (NbPlays !== undefined && NbPlays < MIN_PLAYS) return null;
  const all = Moves.trim().split(/\s+/);
  const [setupMove, ...moves] = all;
  if (!setupMove || moves.length === 0) return null;
  if (moves.length % 2 === 0 || moves.length > MAX_SOLUTION_PLIES) return null;
  if (!all.every((m) => /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(m))) return null;
  const themes = mapThemes(Themes);
  if (themes.length === 0) return null;

  let chess;
  try {
    chess = new Chess(FEN);
  } catch {
    return null;
  }
  if (!playUci(chess, setupMove)) return null;
  for (const m of moves) if (!playUci(chess, m)) return null;
  if (themes.some((t) => MATE_THEMES.has(t)) && !chess.isCheckmate()) return null;

  return { id: `li_${PuzzleId}`, fen: FEN, setupMove, moves, rating: Rating, themes };
}

// ---- Selection -----------------------------------------------------------
/**
 * Picks `count` puzzles spread evenly over rating buckets. Within a bucket the
 * candidate that adds the currently least-represented theme wins, so rare
 * motifs make it into the pack.
 */
function selectPuzzles(candidates, count) {
  const nBuckets = (MAX_RATING - MIN_RATING) / BUCKET_SIZE;
  const buckets = Array.from({ length: nBuckets }, () => []);
  for (const p of candidates) buckets[Math.floor((p.rating - MIN_RATING) / BUCKET_SIZE)].push(p);

  // Distribute quota; leftovers from thin buckets roll over to others.
  const quota = new Array(nBuckets).fill(0);
  let remaining = count;
  while (remaining > 0) {
    const open = quota.map((q, i) => i).filter((i) => quota[i] < buckets[i].length);
    if (open.length === 0) break;
    const share = Math.max(1, Math.floor(remaining / open.length));
    for (const i of open) {
      if (remaining === 0) break;
      const add = Math.min(share, buckets[i].length - quota[i], remaining);
      quota[i] += add;
      remaining -= add;
    }
  }

  const themeCount = new Map();
  const score = (p) => Math.min(...p.themes.map((t) => themeCount.get(t) ?? 0));
  const picked = [];
  // Round-robin across buckets so global theme counts stay balanced.
  const pools = buckets.map((b) => [...b]);
  const taken = new Array(nBuckets).fill(0);
  let progress = true;
  while (progress) {
    progress = false;
    for (let i = 0; i < nBuckets; i++) {
      if (taken[i] >= quota[i] || pools[i].length === 0) continue;
      let best = 0;
      for (let j = 1; j < pools[i].length; j++) if (score(pools[i][j]) < score(pools[i][best])) best = j;
      const [p] = pools[i].splice(best, 1);
      picked.push(p);
      taken[i]++;
      for (const t of p.themes) themeCount.set(t, (themeCount.get(t) ?? 0) + 1);
      progress = true;
    }
  }
  return picked.sort((a, b) => a.rating - b.rating || a.id.localeCompare(b.id));
}

// ---- Main ----------------------------------------------------------------
async function main() {
  const args = parseArgs(process.argv.slice(2));
  console.log(`Fetching dataset info for ${DATASET}...`);
  const first = await fetchJson(rowsUrl(0, 1));
  const total = first.num_rows_total;
  const columns = first.features.map((f) => f.name);
  console.log(`  ${total} rows; columns: ${columns.join(', ')}`);
  for (const c of ['PuzzleId', 'FEN', 'Moves', 'Rating', 'Themes']) {
    if (!columns.includes(c)) throw new Error(`Expected column "${c}" missing from dataset`);
  }

  // Spread-out offsets: one per stratum, jittered within the stratum.
  const rand = mulberry32(args.seed);
  const stride = Math.floor((total - PAGE_SIZE) / args.pages);
  const offsets = Array.from({ length: args.pages }, (_, i) => i * stride + Math.floor(rand() * Math.max(1, stride - PAGE_SIZE)));

  const byId = new Map();
  let rowsSeen = 0;
  for (let i = 0; i < offsets.length; i++) {
    const data = await fetchJson(rowsUrl(offsets[i], PAGE_SIZE));
    for (const { row } of data.rows ?? []) {
      rowsSeen++;
      const p = toPuzzle(row);
      if (p) byId.set(p.id, p);
    }
    if ((i + 1) % 10 === 0 || i === offsets.length - 1) {
      console.log(`  page ${i + 1}/${offsets.length}: ${rowsSeen} rows seen, ${byId.size} valid candidates`);
    }
    await sleep(DELAY_MS);
  }

  const selected = selectPuzzles([...byId.values()], args.count);
  if (selected.length < args.count) {
    console.warn(`Warning: only ${selected.length} puzzles selected (wanted ${args.count}); try more --pages.`);
  }

  const outPath = resolve(process.cwd(), args.out);
  await mkdir(dirname(outPath), { recursive: true });
  await writeFile(outPath, JSON.stringify(selected) + '\n', 'utf8');

  const themeCounts = {};
  for (const p of selected) for (const t of p.themes) themeCounts[t] = (themeCounts[t] ?? 0) + 1;
  const ratings = selected.map((p) => p.rating);
  console.log(`Wrote ${selected.length} puzzles to ${outPath}`);
  console.log(`  rating range: ${Math.min(...ratings)}-${Math.max(...ratings)}`);
  console.log('  themes:', themeCounts);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
