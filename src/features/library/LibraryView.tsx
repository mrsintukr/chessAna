import { useState } from 'react';
import { FolderOpen, Sparkles, Trash2 } from 'lucide-react';
import type { SavedGame } from '../../core/chessTypes';
import { SAMPLE_GAMES } from '../../data/sampleGames';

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
          <button type="button" className="btn-primary" onClick={onOpenImport}>
            <FolderOpen size={16} /> Import Game
          </button>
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
