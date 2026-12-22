import type { GameReview, MoveClassification } from '../../core/chessTypes';
import { ClassificationBadge, CLASSIFICATION_META, CLASSIFICATION_ORDER } from '../../assets/badges/ClassificationBadge';
import { EvalGraph } from '../../components/EvalGraph/EvalGraph';
import './Analyzer.css';

interface ReviewReportCardProps {
  review: GameReview;
  currentPly: number;
  onSelectPly: (ply: number) => void;
  onJumpClassification: (cls: MoveClassification) => void;
  onStartRetryMistakes: () => void;
}

export function ReviewReportCard({
  review,
  currentPly,
  onSelectPly,
  onJumpClassification,
  onStartRetryMistakes,
}: ReviewReportCardProps) {
  const mistakeCount =
    review.whiteCounts.blunder +
    review.whiteCounts.mistake +
    review.whiteCounts.miss +
    review.blackCounts.blunder +
    review.blackCounts.mistake +
    review.blackCounts.miss;

  return (
    <div className="report-wrap">
      <div className="report-players-row">
        <div className="report-player">
          <span className="report-player-name">{review.headers.White || 'White'}</span>
          <div className="report-acc-box is-white">{review.whiteAccuracy.toFixed(1)}</div>
          {review.whiteEstRating && <span className="report-est-rating">~{review.whiteEstRating}</span>}
        </div>
        <div className="report-acc-label">Accuracy</div>
        <div className="report-player">
          <span className="report-player-name">{review.headers.Black || 'Black'}</span>
          <div className="report-acc-box is-black">{review.blackAccuracy.toFixed(1)}</div>
          {review.blackEstRating && <span className="report-est-rating">~{review.blackEstRating}</span>}
        </div>
      </div>

      <EvalGraph moves={review.moves} currentPly={currentPly} height={92} onSelectPly={onSelectPly} />

      <div className="cls-table">
        {CLASSIFICATION_ORDER.map((cls) => {
          const w = review.whiteCounts[cls];
          const b = review.blackCounts[cls];
          const meta = CLASSIFICATION_META[cls];
          const disabled = w === 0 && b === 0;
          return (
            <button
              key={cls}
              type="button"
              className="cls-row"
              disabled={disabled}
              onClick={() => onJumpClassification(cls)}
              title={disabled ? undefined : `Jump to ${meta.label} move`}
            >
              <span className="cls-count" style={{ color: w > 0 ? meta.color : 'var(--text-muted)' }}>
                {w}
              </span>
              <span className="cls-label-cell">
                <ClassificationBadge classification={cls} size={18} />
                <span>{meta.label}</span>
              </span>
              <span className="cls-count" style={{ color: b > 0 ? meta.color : 'var(--text-muted)' }}>
                {b}
              </span>
            </button>
          );
        })}
      </div>

      <div className="phase-grid">
        <span className="phase-label">Opening</span>
        <span className="phase-val">{review.whitePhase.opening !== null ? `${review.whitePhase.opening.toFixed(1)}%` : '—'}</span>
        <span className="phase-val">{review.blackPhase.opening !== null ? `${review.blackPhase.opening.toFixed(1)}%` : '—'}</span>
        <span className="phase-label">Middle</span>
        <span className="phase-val">{review.whitePhase.middlegame !== null ? `${review.whitePhase.middlegame.toFixed(1)}%` : '—'}</span>
        <span className="phase-val">{review.blackPhase.middlegame !== null ? `${review.blackPhase.middlegame.toFixed(1)}%` : '—'}</span>
        <span className="phase-label">Endgame</span>
        <span className="phase-val">{review.whitePhase.endgame !== null ? `${review.whitePhase.endgame.toFixed(1)}%` : '—'}</span>
        <span className="phase-val">{review.blackPhase.endgame !== null ? `${review.blackPhase.endgame.toFixed(1)}%` : '—'}</span>
      </div>

      {mistakeCount > 0 && (
        <button type="button" className="btn-primary btn-lg" onClick={onStartRetryMistakes}>
          Retry Mistakes ({mistakeCount})
        </button>
      )}
    </div>
  );
}
