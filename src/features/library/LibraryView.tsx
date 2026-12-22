import { useState } from 'react';
import { Download, FolderOpen, Sparkles, Trash2 } from 'lucide-react';
import type { SavedGame } from '../../core/chessTypes';
import { SAMPLE_GAMES } from '../../data/sampleGames';

function downloadPgn(filename: string, pgn: string) {
  const blob = new Blob([pgn], { type: 'application/x-chess-pgn' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function safeName(s: string) {
  return s.replace(/[^A-Za-z0-9_-]+/g, '_').slice(0, 60) || 'game';
}

interface LibraryViewProps {
  games: SavedGame[];
  onOpenGame: (game: SavedGame, autoReview: boolean) => void;
  onDeleteGame: (id: string) => void;
  onOpenImport: () => void;
}

export function LibraryView({ games, onOpenGame, onDeleteGame, onOpenImport }: LibraryViewProps) {
  const [query, setQuery] = useState('');
  const all = [...games, ...SAMPLE_GAMES.filter((s) => !games.some((g) => g.id === s.id))];
  const filtered = all.filter((g) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return `${g.headers.White || ''} ${g.headers.Black || ''} ${g.openingName || ''} ${g.headers.Event || ''}`
      .toLowerCase()
      .includes(q);
  });

  return (
    <main className="page-view">
      <div className="page-view-inner">
        <div className="page-header">
          <div>
            <h1>Game Library</h1>
            <p>Your imported Chess.com, Lichess, and PGN games cached locally for instant review.</p>
          </div>
          <div style={{ display: 'flex', gap: 8 }}>
            {games.length > 0 && (
              <button
                type="button"
                className="btn-secondary"
                onClick={() =>
                  downloadPgn(
                    'chessana-library.pgn',
                    filtered
                      .filter((g) => g.source !== 'sample')
                      .map((g) => g.pgn.trim())
                      .join('\n\n'),
                  )
                }
              >
                <Download size={16} /> Export PGN
              </button>
            )}
            <button type="button" className="btn-primary" onClick={onOpenImport}>
              <FolderOpen size={16} /> Import Game
            </button>
          </div>
        </div>

        <input
          type="text"
          className="field-input"
          placeholder="Search players, openings, or events…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          style={{ marginBottom: 16, maxWidth: 420 }}
        />

        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {filtered.map((g) => {
            const isSample = g.source === 'sample';
            return (
              <div
                key={g.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 12,
                  padding: '14px 16px',
                  background: 'var(--bg-panel)',
                  borderRadius: 'var(--radius-md)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 800, fontSize: 15 }}>
                    {g.headers.White || 'White'}{' '}
                    <span style={{ color: 'var(--text-muted)', fontWeight: 600 }}>vs</span>{' '}
                    {g.headers.Black || 'Black'}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {g.openingName || g.headers.Event || g.source.toUpperCase()} · {g.headers.Date || ''} ·{' '}
                    <strong>{g.headers.Result || '*'}</strong>
                    {g.whiteAccuracy !== undefined && g.blackAccuracy !== undefined && (
                      <span style={{ color: 'var(--green-hover)', marginLeft: 8, fontWeight: 700 }}>
                        {g.whiteAccuracy.toFixed(1)}% / {g.blackAccuracy.toFixed(1)}%
                      </span>
                    )}
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                  <button type="button" className="btn-secondary" onClick={() => onOpenGame(g, false)}>
                    Analyze
                  </button>
                  <button type="button" className="btn-primary" onClick={() => onOpenGame(g, true)}>
                    <Sparkles size={14} /> Review
                  </button>
                  <button
                    type="button"
                    className="btn-icon"
                    onClick={() =>
                      downloadPgn(`${safeName(`${g.headers.White || 'White'}_vs_${g.headers.Black || 'Black'}`)}.pgn`, g.pgn)
                    }
                    title="Download PGN"
                    aria-label="Download PGN"
                  >
                    <Download size={16} />
                  </button>
                  {!isSample && (
                    <button
                      type="button"
                      className="btn-icon"
                      onClick={() => onDeleteGame(g.id)}
                      title="Delete game"
                      aria-label="Delete game"
                    >
                      <Trash2 size={16} />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
