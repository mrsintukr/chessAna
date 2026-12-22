import { useState } from 'react';
import { Upload, X } from 'lucide-react';
import { Chess } from 'chess.js';
import type { SavedGame } from '../../core/chessTypes';
import { hashString, parsePgnHeaders, splitMultiPgn } from '../../core/pgn';
import { SAMPLE_GAMES } from '../../data/sampleGames';
import { fetchChessComRecentGames, remoteToSavedGame, type RemoteGameItem } from '../../services/chessComApi';
import { fetchLichessRecentGames } from '../../services/lichessApi';
import './Analyzer.css';

type Tab = 'chesscom' | 'lichess' | 'pgn' | 'samples';

interface ImportModalProps {
  onClose: () => void;
  onImportGame: (game: SavedGame, autoReview: boolean) => void;
  onLoadFen: (fen: string) => void;
}

export function ImportModal({ onClose, onImportGame, onLoadFen }: ImportModalProps) {
  const [tab, setTab] = useState<Tab>('chesscom');
  const [username, setUsername] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [remoteGames, setRemoteGames] = useState<RemoteGameItem[]>([]);
  const [pgnText, setPgnText] = useState('');
  const [fenText, setFenText] = useState('');

  const handleFetch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setRemoteGames([]);
    try {
      const list =
        tab === 'chesscom'
          ? await fetchChessComRecentGames(username, 25)
          : await fetchLichessRecentGames(username, 25);
      setRemoteGames(list);
      if (list.length === 0) setError('No PGN games returned for that user.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch games.');
    } finally {
      setLoading(false);
    }
  };

  const handleImportPgn = (autoReview: boolean) => {
    setError('');
    const raw = pgnText.trim();
    if (!raw) {
      setError('Paste a PGN first.');
      return;
    }
    try {
      const first = splitMultiPgn(raw)[0];
      const test = new Chess();
      test.loadPgn(first, { strict: false });
      const headers = parsePgnHeaders(first);
      onImportGame(
        {
          id: `pgn_${hashString(first)}`,
          pgn: first,
          headers,
          openingName: headers.Opening,
          source: 'pgn',
          savedAt: Date.now(),
        },
        autoReview,
      );
      onClose();
    } catch {
      setError('Could not parse that PGN. Verify standard SAN move notation.');
    }
  };

  const handleLoadFen = () => {
    setError('');
    const trimmed = fenText.trim();
    if (!trimmed) {
      setError('Paste a valid FEN string.');
      return;
    }
    try {
      new Chess(trimmed);
      onLoadFen(trimmed);
      onClose();
    } catch {
      setError('Invalid FEN string.');
    }
  };

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setPgnText(String(reader.result || ''));
    };
    reader.readAsText(file);
  };

  return (
    <div
      className="modal-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-card" role="dialog" aria-modal="true" aria-label="Import game">
        <div className="modal-header">
          <h2>Load Game or Position</h2>
          <button type="button" className="btn-icon" onClick={onClose} aria-label="Close modal">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="import-tabs">
            {(
              [
                ['chesscom', 'Chess.com'],
                ['lichess', 'Lichess'],
                ['pgn', 'PGN / FEN'],
                ['samples', 'Classics'],
              ] as Array<[Tab, string]>
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`import-tab ${tab === id ? 'is-active' : ''}`}
                onClick={() => {
                  setTab(id);
                  setError('');
                  setRemoteGames([]);
                }}
              >
                {label}
              </button>
            ))}
          </div>

          {error && <div className="error-banner">{error}</div>}

          {(tab === 'chesscom' || tab === 'lichess') && (
            <>
              <form className="search-row" onSubmit={handleFetch}>
                <input
                  type="text"
                  className="field-input"
                  placeholder={tab === 'chesscom' ? 'Enter Chess.com username (e.g. Hikaru)' : 'Enter Lichess username (e.g. DrNykterstein)'}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  autoFocus
                />
                <button type="submit" className="btn-primary" disabled={loading}>
                  {loading ? 'Loading…' : 'Fetch'}
                </button>
              </form>

              <div className="remote-game-list">
                {remoteGames.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    className="remote-game-row"
                    onClick={() => {
                      onImportGame(remoteToSavedGame(g), true);
                      onClose();
                    }}
                  >
                    <div style={{ minWidth: 0 }}>
                      <div className="remote-game-players">
                        {g.white} ({g.whiteRating}) vs {g.black} ({g.blackRating})
                      </div>
                      <div className="remote-game-sub">
                        {g.timeClass.toUpperCase()} · {g.date}
                        {g.openingName ? ` · ${g.openingName}` : ''}
                      </div>
                    </div>
                    <span className="remote-game-res">{g.result}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {tab === 'pgn' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <label htmlFor="pgn-input" style={{ fontWeight: 700, fontSize: 13 }}>
                    Paste PGN
                  </label>
                  <label className="btn-ghost" style={{ cursor: 'pointer', fontSize: 12 }}>
                    <Upload size={14} /> Upload .pgn
                    <input type="file" accept=".pgn,.txt" className="sr-only" onChange={handleFileUpload} />
                  </label>
                </div>
                <textarea
                  id="pgn-input"
                  className="field-textarea"
                  placeholder="1. e4 e5 2. Nf3 Nc6 3. Bb5 a6 ..."
                  value={pgnText}
                  onChange={(e) => setPgnText(e.target.value)}
                />
                <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
                  <button type="button" className="btn-primary" onClick={() => handleImportPgn(true)}>
                    Import & Review
                  </button>
                  <button type="button" className="btn-secondary" onClick={() => handleImportPgn(false)}>
                    Open in Analysis
                  </button>
                </div>
              </div>

              <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 12 }}>
                <label htmlFor="fen-input" style={{ display: 'block', fontWeight: 700, fontSize: 13, marginBottom: 6 }}>
                  Or Load FEN Position
                </label>
                <div className="search-row" style={{ marginBottom: 0 }}>
                  <input
                    id="fen-input"
                    type="text"
                    className="field-input mono"
                    placeholder="rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1"
                    value={fenText}
                    onChange={(e) => setFenText(e.target.value)}
                  />
                  <button type="button" className="btn-secondary" onClick={handleLoadFen}>
                    Load FEN
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'samples' && (
            <div className="remote-game-list">
              {SAMPLE_GAMES.map((g) => (
                <button
                  key={g.id}
                  type="button"
                  className="remote-game-row"
                  onClick={() => {
                    onImportGame(g, true);
                    onClose();
                  }}
                >
                  <div>
                    <div className="remote-game-players">
                      {g.headers.White} vs {g.headers.Black}
                    </div>
                    <div className="remote-game-sub">
                      {g.headers.Event} · {g.headers.Date} · {g.openingName}
                    </div>
                  </div>
                  <span className="remote-game-res">{g.headers.Result}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
