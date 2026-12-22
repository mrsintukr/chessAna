import type { AppSettings, GameReview, Puzzle, SavedGame } from './chessTypes';
import type { PieceAssetMap } from '../assets/pieces';

const SETTINGS_KEY = 'chessana:settings:v1';
const PUZZLE_STATS_KEY = 'chessana:puzzleStats:v1';

export const DEFAULT_SETTINGS: AppSettings = {
  boardTheme: 'green',
  pieceSet: 'kaneo',
  showCoordinates: true,
  showLegalMoves: true,
  soundEnabled: true,
  soundVolume: 0.72,
  animationSpeed: 'normal',
  reviewDepth: 12,
  engineLines: 3,
  showEngineArrows: true,
  showThreatArrow: false,
  autoScrollMoveList: true,
};

export interface PuzzleStats {
  rating: number;
  streak: number;
  bestStreak: number;
  solvedCount: number;
  attemptedCount: number;
  rushBest3: number;
  rushBest5: number;
  survivalBest: number;
}

export const DEFAULT_PUZZLE_STATS: PuzzleStats = {
  rating: 1200,
  streak: 0,
  bestStreak: 0,
  solvedCount: 0,
  attemptedCount: 0,
  rushBest3: 0,
  rushBest5: 0,
  survivalBest: 0,
};

export function loadSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const merged: AppSettings = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    // Snap old/unknown depths to the nearest supported preset
    const depths = [10, 12, 16, 20];
    merged.reviewDepth = depths.reduce((a, b) =>
      Math.abs(b - merged.reviewDepth) < Math.abs(a - merged.reviewDepth) ? b : a,
    );
    return merged;
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(settings: AppSettings) {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore quota errors
  }
}

export function loadPuzzleStats(): PuzzleStats {
  try {
    const raw = localStorage.getItem(PUZZLE_STATS_KEY);
    if (!raw) return DEFAULT_PUZZLE_STATS;
    return { ...DEFAULT_PUZZLE_STATS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PUZZLE_STATS;
  }
}

export function savePuzzleStats(stats: PuzzleStats) {
  try {
    localStorage.setItem(PUZZLE_STATS_KEY, JSON.stringify(stats));
  } catch {
    // ignore
  }
}

// Lightweight IndexedDB wrapper for games, reviews, mistake puzzles, and custom piece packs
const DB_NAME = 'chessana-db';
const DB_VERSION = 2;

let dbPromise: Promise<IDBDatabase> | null = null;

/** Open (once) and reuse a single IndexedDB connection. */
function openDb(): Promise<IDBDatabase> {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains('games')) db.createObjectStore('games', { keyPath: 'id' });
      const reviews = db.objectStoreNames.contains('reviews')
        ? req.transaction!.objectStore('reviews')
        : db.createObjectStore('reviews', { keyPath: 'id' });
      if (!reviews.indexNames.contains('pgnHash')) reviews.createIndex('pgnHash', 'pgnHash', { unique: false });
      if (!db.objectStoreNames.contains('mistakes')) db.createObjectStore('mistakes', { keyPath: 'id' });
      if (!db.objectStoreNames.contains('kv')) db.createObjectStore('kv');
    };
    req.onsuccess = () => {
      const db = req.result;
      // Let a newer tab upgrade the schema
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };
    req.onerror = () => {
      dbPromise = null;
      reject(req.error);
    };
  });
  return dbPromise;
}

async function idbGetAllByIndex<T>(store: string, index: string, key: IDBValidKey): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).index(index).getAll(key);
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbPut<T>(store: string, value: T, key?: IDBValidKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    if (key !== undefined) tx.objectStore(store).put(value, key);
    else tx.objectStore(store).put(value);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet<T>(store: string, key: IDBValidKey): Promise<T | undefined> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).get(key);
    req.onsuccess = () => resolve(req.result as T | undefined);
    req.onerror = () => reject(req.error);
  });
}

async function idbGetAll<T>(store: string): Promise<T[]> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readonly');
    const req = tx.objectStore(store).getAll();
    req.onsuccess = () => resolve((req.result as T[]) || []);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(store: string, key: IDBValidKey): Promise<void> {
  const db = await openDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export const dbStorage = {
  async saveGame(game: SavedGame) {
    try {
      await idbPut('games', game);
    } catch {
      // ignore unavailable IDB
    }
  },
  async getGames(): Promise<SavedGame[]> {
    try {
      const list = await idbGetAll<SavedGame>('games');
      return list.sort((a, b) => b.savedAt - a.savedAt);
    } catch {
      return [];
    }
  },
  async deleteGame(id: string) {
    try {
      await idbDelete('games', id);
    } catch {
      // ignore
    }
  },
  async saveReview(review: GameReview) {
    try {
      await idbPut('reviews', review);
    } catch {
      // ignore
    }
  },
  async getReviewByHash(pgnHash: string, depth: number): Promise<GameReview | undefined> {
    try {
      const matches = await idbGetAllByIndex<GameReview>('reviews', 'pgnHash', pgnHash);
      return matches.filter((r) => r.depth >= depth).sort((a, b) => b.createdAt - a.createdAt)[0];
    } catch {
      return undefined;
    }
  },
  async saveMistakePuzzles(puzzles: Puzzle[]) {
    try {
      for (const p of puzzles) {
        await idbPut('mistakes', p);
      }
    } catch {
      // ignore
    }
  },
  async getMistakePuzzles(): Promise<Puzzle[]> {
    try {
      return await idbGetAll<Puzzle>('mistakes');
    } catch {
      return [];
    }
  },
  async saveCustomSounds(sounds: Record<string, ArrayBuffer> | null) {
    try {
      if (!sounds) await idbDelete('kv', 'customSounds');
      else await idbPut('kv', sounds, 'customSounds');
    } catch {
      // ignore
    }
  },
  async getCustomSounds(): Promise<Record<string, ArrayBuffer> | null> {
    try {
      return (await idbGet<Record<string, ArrayBuffer>>('kv', 'customSounds')) || null;
    } catch {
      return null;
    }
  },
  async saveCustomPiecePack(pack: Partial<PieceAssetMap> | null) {
    try {
      if (!pack) await idbDelete('kv', 'customPiecePack');
      else await idbPut('kv', pack, 'customPiecePack');
    } catch {
      // ignore
    }
  },
  async getCustomPiecePack(): Promise<Partial<PieceAssetMap> | null> {
    try {
      return (await idbGet<Partial<PieceAssetMap>>('kv', 'customPiecePack')) || null;
    } catch {
      return null;
    }
  },
};
