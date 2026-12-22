import { useEffect, useMemo, useState } from 'react';
import type { AppRoute, AppSettings, PieceCode, Puzzle, SavedGame } from './core/chessTypes';
import { getPieceAssets, type PieceAssetMap } from './assets/pieces';
import { chessAudio } from './core/audio';
import { dbStorage, loadSettings, saveSettings } from './core/storage';
import { NavRail } from './components/NavRail/NavRail';
import { AnalyzerView } from './features/analyzer/AnalyzerView';
import { ImportModal } from './features/analyzer/ImportModal';
import { PuzzlesView } from './features/puzzles/PuzzlesView';
import { LibraryView } from './features/library/LibraryView';
import { SettingsView } from './features/settings/SettingsView';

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
    ]).then(([games, mistakes, pack]) => {
      setSavedGames(games);
      setMistakePuzzles(mistakes);
      if (pack) setCustomPack(pack);
    });
  }, []);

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

  const handleUploadCustomPack = async (files: FileList) => {
    const next: Partial<PieceAssetMap> = { ...(customPack || {}) };
    const reads: Array<Promise<void>> = [];

    for (const file of Array.from(files)) {
      const code = filenameToPieceCode(file.name);
      if (!code) continue;
      reads.push(
        new Promise((resolve) => {
          const reader = new FileReader();
          reader.onload = () => {
            next[code] = String(reader.result || '');
            resolve();
          };
          reader.readAsDataURL(file);
        }),
      );
    }
    await Promise.all(reads);
    setCustomPack(next);
    await dbStorage.saveCustomPiecePack(next);
    handleUpdateSettings({ pieceSet: 'custom' });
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
          onUploadCustomPack={(files) => void handleUploadCustomPack(files)}
          onClearCustomPack={handleClearCustomPack}
        />
      )}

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
