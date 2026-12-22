import type { Color, PieceCode, PieceType } from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';
import './PlayerBar.css';

interface PlayerBarProps {
  name: string;
  rating?: string;
  color: Color;
  capturedPieces: PieceType[];
  materialAdvantage: number; // positive if this player is ahead
  accuracy?: number;
  assets: PieceAssetMap;
}

export function PlayerBar({
  name,
  rating,
  color,
  capturedPieces,
  materialAdvantage,
  accuracy,
  assets,
}: PlayerBarProps) {
  const oppColor: Color = color === 'w' ? 'b' : 'w';
  const initials = (name || (color === 'w' ? 'W' : 'B')).trim().slice(0, 2).toUpperCase();

  return (
    <div className="player-bar">
      <div className="player-identity">
        <div className={`player-avatar ${color === 'w' ? 'is-white' : ''}`}>{initials}</div>
        <div className="player-meta">
          <div className="player-name-line">
            <span>{name || (color === 'w' ? 'White' : 'Black')}</span>
            {rating && rating !== '?' && <span className="player-rating">({rating})</span>}
          </div>
          <div className="player-captures">
            {capturedPieces.map((t, i) => {
              const code = `${oppColor}${t.toUpperCase()}` as PieceCode;
              return <img key={`${t}-${i}`} src={assets[code]} alt="" className="capture-glyph" />;
            })}
            {materialAdvantage > 0 && <span className="material-diff">+{materialAdvantage}</span>}
          </div>
        </div>
      </div>

      {accuracy !== undefined && (
        <div className={`player-accuracy-pill ${color === 'w' ? 'is-white' : 'is-black'}`}>
          {accuracy.toFixed(1)}
        </div>
      )}
    </div>
  );
}
