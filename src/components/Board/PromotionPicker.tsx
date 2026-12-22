import type { Color, PieceCode } from '../../core/chessTypes';
import type { PieceAssetMap } from '../../assets/pieces';

interface PromotionPickerProps {
  square: string;
  color: Color;
  flipped: boolean;
  assets: PieceAssetMap;
  onSelect: (piece: 'q' | 'r' | 'b' | 'n') => void;
  onCancel: () => void;
}

const PROMO_PIECES: Array<'q' | 'r' | 'b' | 'n'> = ['q', 'r', 'b', 'n'];

export function PromotionPicker({ square, color, flipped, assets, onSelect, onCancel }: PromotionPickerProps) {
  const fileIdx = square.charCodeAt(0) - 97;
  const col = flipped ? 7 - fileIdx : fileIdx;
  const isTopEdge = color === 'w' ? !flipped : flipped;
  const ordered = isTopEdge ? PROMO_PIECES : [...PROMO_PIECES].reverse();

  return (
    <div
      className="promotion-overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div
        className="promotion-card"
        style={{
          left: `${col * 12.5}%`,
          top: isTopEdge ? 0 : undefined,
          bottom: isTopEdge ? undefined : 0,
        }}
      >
        {!isTopEdge && (
          <button type="button" className="promotion-close" onClick={onCancel} aria-label="Cancel promotion">
            ×
          </button>
        )}
        {ordered.map((p) => {
          const code = `${color}${p.toUpperCase()}` as PieceCode;
          return (
            <button
              key={p}
              type="button"
              className="promotion-option"
              onClick={() => onSelect(p)}
              aria-label={`Promote to ${p}`}
            >
              <img src={assets[code]} alt={code} draggable={false} />
            </button>
          );
        })}
        {isTopEdge && (
          <button type="button" className="promotion-close" onClick={onCancel} aria-label="Cancel promotion">
            ×
          </button>
        )}
      </div>
    </div>
  );
}
