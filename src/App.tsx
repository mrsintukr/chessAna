import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { AppRoute, AppSettings, PieceCode, Puzzle, SavedGame } from './core/chessTypes';
import { getPieceAssets, type PieceAssetMap } from './assets/pieces';
import { chessAudio, SOUND_EVENTS, type SoundEvent } from './core/audio';
import { dbStorage, loadSettings, saveSettings } from './core/storage';
import { NavRail } from './components/NavRail/NavRail';
import { AnalyzerView } from './features/analyzer/AnalyzerView';
import { ImportModal } from './features/analyzer/ImportModal';
// Secondary views (and the bundled puzzle pack) load on first use
const PuzzlesView = lazy(() => import('./features/puzzles/PuzzlesView').then((m) => ({ default: m.PuzzlesView })));
const LibraryView = lazy(() => import('./features/library/LibraryView').then((m) => ({ default: m.LibraryView })));
const SettingsView = lazy(() => import('./features/settings/SettingsView').then((m) => ({ default: m.SettingsView })));

const ALLOWED_PIECE_TYPES = new Set(['image/svg+xml', 'image/png', 'image/webp']);
const MAX_PIECE_FILE_BYTES = 1024 * 1024;
const MAX_SOUND_FILE_BYTES = 2 * 1024 * 1024;

function filenameToPieceCode(name: string): PieceCode | null {
  const base = name.toLowerCase().replace(/\.(svg|png|webp)$/, '');
  const map: Record<string, PieceCode> = {
    wp: 'wP', wn: 'wN', wb: 'wB', wr: 'wR', wq: 'wQ', wk: 'wK',
    bp: 'bP', bn: 'bN', bb: 'bB', br: 'bR', bq: 'bQ', bk: 'bK',
  };
  return map[base] || null;
}

export function App() {
  const [route, setRoute] = useState<AppRoute>('review');
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [customPack, setCustomPack] = useState<Partial<PieceAssetMap> | null>(null);
  const [importOpen, setImportOpen] = useState(false);

  const [savedGames, setSavedGames] = useState<SavedGame[]>([]);
  const [activeGame, setActiveGame] = useState<SavedGame | null>(null);
  const [customFen, setCustomFen] = useState<string | null>(null);
  const [autoReviewNonce, setAutoReviewNonce] = useState(0);
  const [mistakePuzzles, setMistakePuzzles] = useState<Puzzle[]>([]);
  const [customSoundNames, setCustomSoundNames] = useState<string[]>([]);

  // Apply board theme & audio settings globally
  useEffect(() => {
    document.documentElement.setAttribute('data-board-theme', settings.boardTheme);
    chessAudio.enabled = settings.soundEnabled;
    chessAudio.volume = settings.soundVolume;
    saveSettings(settings);
  }, [settings]);

  // Hydrate IndexedDB cache on mount
  useEffect(() => {
    void Promise.all([
      dbStorage.getGames(),
      dbStorage.getMistakePuzzles(),
      dbStorage.getCustomPiecePack(),
      dbStorage.getCustomSounds(),
    ]).then(async ([games, mistakes, pack, sounds]) => {
      setSavedGames(games);
      setMistakePuzzles(mistakes);
      if (pack) setCustomPack(pack);
      if (sounds) {
        for (const [event, data] of Object.entries(sounds)) {
          if (SOUND_EVENTS.includes(event as SoundEvent)) await chessAudio.setCustomSound(event as SoundEvent, data);
        }
        setCustomSoundNames(Object.keys(sounds));
      }
    });
  }, []);

  const handleUploadSounds = async (files: FileList | File[]): Promise<{ loaded: number; skipped: string[] }> => {
    const stored: Record<string, ArrayBuffer> = { ...((await dbStorage.getCustomSounds()) || {}) };
    const skipped: string[] = [];
    let loaded = 0;
    for (const file of Array.from(files)) {
      const base = file.name.replace(/\.(mp3|wav|ogg|webm)$/i, '');
      const event = SOUND_EVENTS.find((e) => e.toLowerCase() === base.toLowerCase());
      if (!event) {
        skipped.push(`${file.name} (unknown name)`);
        continue;
      }
      if (!file.type.startsWith('audio/') || file.size > MAX_SOUND_FILE_BYTES) {
        skipped.push(`${file.name} (not an audio file under 2 MB)`);
        continue;
      }
      const data = await file.arrayBuffer();
      if (await chessAudio.setCustomSound(event, data)) {
        stored[event] = data;
        loaded += 1;
      } else {
        skipped.push(`${file.name} (could not be decoded)`);
      }
    }
    if (loaded > 0) {
      await dbStorage.saveCustomSounds(stored);
      setCustomSoundNames(Object.keys(stored));
    }
    return { loaded, skipped };
  };

  const handleClearSounds = () => {
    chessAudio.clearCustomSounds();
    setCustomSoundNames([]);
    void dbStorage.saveCustomSounds(null);
  };

  const assets = useMemo(() => getPieceAssets(settings.pieceSet, customPack), [settings.pieceSet, customPack]);

  const handleUpdateSettings = (patch: Partial<AppSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
  };

  const handleImportGame = (game: SavedGame, autoReview: boolean) => {
    setActiveGame(game);
    setCustomFen(null);
    setRoute(autoReview ? 'review' : 'analyze');
    if (autoReview) {
      setAutoReviewNonce((n) => n + 1);
    }
    if (game.source !== 'sample') {
      void dbStorage.saveGame(game);
      setSavedGames((prev) => [game, ...prev.filter((g) => g.id !== game.id)]);
    }
  };

  const handleLoadFen = (fen: string) => {
    setActiveGame(null);
    setCustomFen(fen);
    setRoute('analyze');
  };

  const handleDeleteGame = (id: string) => {
    void dbStorage.deleteGame(id);
    setSavedGames((prev) => prev.filter((g) => g.id !== id));
  };

  const handleMistakesSaved = (added: Puzzle[]) => {
    setMistakePuzzles((prev) => {
      const existing = new Set(prev.map((p) => p.id));
      return [...added.filter((p) => !existing.has(p.id)), ...prev];
    });
  };

  const handleUploadCustomPack = async (files: FileList | File[]): Promise<{ loaded: number; skipped: string[] }> => {
    const next: Partial<PieceAssetMap> = { ...(customPack || {}) };
    const reads: Array<Promise<void>> = [];
    const skipped: string[] = [];
    let loaded = 0;

    for (const file of Array.from(files)) {
      const code = filenameToPieceCode(file.name);
      if (!code) {
        skipped.push(`${file.name} (unknown name)`);
        continue;
      }
      if (!ALLOWED_PIECE_TYPES.has(file.type)) {
        skipped.push(`${file.name} (not SVG/PNG/WEBP)`);
        continue;
      }
      if (file.size > MAX_PIECE_FILE_BYTES) {
        skipped.push(`${file.name} (larger than 1 MB)`);
        continue;
      }
      reads.push(
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            next[code] = String(reader.result || '');
            loaded += 1;
            resolve();
          };
          reader.onerror = () => {
            skipped.push(`${file.name} (could not be read)`);
            resolve();
          };
          reader.readAsDataURL(file);
        }),
      );
    }
    await Promise.all(reads);
    if (loaded > 0) {
      setCustomPack(next);
      await dbStorage.saveCustomPiecePack(next);
      handleUpdateSettings({ pieceSet: 'custom' });
    }
    return { loaded, skipped };
  };

  const handleClearCustomPack = () => {
    setCustomPack(null);
    void dbStorage.saveCustomPiecePack(null);
    if (settings.pieceSet === 'custom') {
      handleUpdateSettings({ pieceSet: 'kaneo' });
    }
  };

  const isFullView = route === 'library' || route === 'settings';

  return (
    <div className={`app-shell ${isFullView ? 'is-fullview' : ''}`}>
      <NavRail route={route} onNavigate={setRoute} mistakeCount={mistakePuzzles.length} />

      <AnalyzerView
        mode={route === 'analyze' ? 'analyze' : 'review'}
        isVisible={route === 'review' || route === 'analyze'}
        settings={settings}
        assets={assets}
        activeGame={activeGame}
        customFen={customFen}
        autoStartReviewNonce={autoReviewNonce}
        onOpenImport={() => setImportOpen(true)}
        onMistakesSaved={handleMistakesSaved}
        onGameSaved={(updated) => {
          setSavedGames((prev) => [updated, ...prev.filter((g) => g.id !== updated.id)]);
        }}
      />

      <Suspense fallback={null}>
      {route === 'puzzles' && (
        <PuzzlesView
          settings={settings}
          assets={assets}
          mistakePuzzles={mistakePuzzles}
          onAnalyzeFen={handleLoadFen}
        />
      )}

      {route === 'library' && (
        <LibraryView
          games={savedGames}
          onOpenGame={handleImportGame}
          onDeleteGame={handleDeleteGame}
          onOpenImport={() => setImportOpen(true)}
        />
      )}

      {route === 'settings' && (
        <SettingsView
          settings={settings}
          customPack={customPack}
          onUpdateSettings={handleUpdateSettings}
          onUploadCustomPack={handleUploadCustomPack}
          customSoundNames={customSoundNames}
          onUploadSounds={handleUploadSounds}
          onClearSounds={handleClearSounds}
          onClearCustomPack={handleClearCustomPack}
        />
      )}

      </Suspense>

      {importOpen && (
        <ImportModal
          onClose={() => setImportOpen(false)}
          onImportGame={handleImportGame}
          onLoadFen={handleLoadFen}
        />
      )}
    </div>
  );
}
