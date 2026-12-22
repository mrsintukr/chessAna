import type { EngineLine } from '../../core/chessTypes';
import { formatScore } from '../../core/accuracy';
import { uciLineToSan } from '../../core/pgn';
import './Analyzer.css';

interface EngineLinesProps {
  fen: string;
  lines: EngineLine[];
  running: boolean;
  enabled: boolean;
  error?: string;
  onToggle: () => void;
  onPlayUci: (uci: string) => void;
}

export function EngineLines({ fen, lines, running, enabled, error, onToggle, onPlayUci }: EngineLinesProps) {
  const top = lines[0];
  const depth = top?.depth ?? 0;
  const npsLabel = top?.nps ? `${(top.nps / 1000).toFixed(0)}k n/s` : '';

  return (
    <div className="engine-panel">
      <div className="engine-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            aria-label="Toggle live Stockfish engine"
            className="toggle-switch"
            style={{ transform: 'scale(0.82)', transformOrigin: 'left center' }}
            onClick={onToggle}
          />
          <span>Stockfish 19</span>
        </div>
        <span className="engine-depth-tag">
          {!enabled
            ? 'Paused'
            : error
            ? 'Unavailable'
            : running
            ? `depth ${depth}${npsLabel ? ` · ${npsLabel}` : ''}`
            : depth > 0
            ? `depth ${depth}`
            : 'Starting…'}
        </span>
      </div>

      {error ? (
        <div style={{ fontSize: 12, color: '#ff9c90', padding: '4px 0', lineHeight: 1.4 }}>
          {error}
        </div>
      ) : lines.length === 0 ? (
        <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '4px 0' }}>
          {enabled ? 'Calculating best lines…' : 'Turn on Stockfish 19 above to evaluate this position.'}
        </div>
      ) : (
        lines.map((line) => {
          const scoreStr = formatScore(line.score);
          const isWhite =
            (line.score.mate !== undefined && line.score.mate > 0) ||
            (line.score.mate === undefined && (line.score.cp ?? 0) >= 0);
          const sans = uciLineToSan(fen, line.pv, 7);
          const firstUci = line.pv[0];

          return (
            <button
              key={line.multipv}
              type="button"
              className="engine-line-row"
              onClick={() => firstUci && onPlayUci(firstUci)}
              title="Click to play this move"
            >
              <span className={`engine-score-chip ${isWhite ? 'is-white' : 'is-black'}`}>
                {scoreStr}
              </span>
              <span className="engine-pv-text">{sans.join(' ')}</span>
            </button>
          );
        })
      )}
    </div>
  );
}
