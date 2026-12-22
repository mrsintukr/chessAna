import type { EngineScore } from '../../core/chessTypes';
import { formatScore, scoreToWinPct } from '../../core/accuracy';
import './EvalBar.css';

interface EvalBarProps {
  score: EngineScore | null | undefined;
  flipped?: boolean;
}

export function EvalBar({ score, flipped = false }: EvalBarProps) {
  const safeScore: EngineScore = score ?? { cp: 0 };
  const whitePct = Math.max(2, Math.min(98, scoreToWinPct(safeScore, 'w')));
  const isWhiteWinning =
    (safeScore.mate !== undefined && safeScore.mate > 0) ||
    (safeScore.mate === undefined && (safeScore.cp ?? 0) >= 0);

  const label = formatScore(safeScore).replace(/^[+-]/, '');
  const fullWhite = safeScore.mate !== undefined && safeScore.mate > 0 ? 100 : safeScore.mate !== undefined && safeScore.mate < 0 ? 0 : whitePct;

  return (
    <div className="eval-bar" role="meter" aria-label="Engine evaluation" aria-valuenow={Math.round(fullWhite)} aria-valuemin={0} aria-valuemax={100}>
      <div
        className={`eval-bar-fill ${flipped ? 'from-top' : 'from-bottom'}`}
        style={{ ['--eval-pct' as string]: `${fullWhite}%` }}
      />
      <div className="eval-bar-midline" />
      {isWhiteWinning ? (
        <span className={`eval-bar-label on-white ${flipped ? 'is-top' : 'is-bottom'}`}>
          {label}
        </span>
      ) : (
        <span className={`eval-bar-label on-black ${flipped ? 'is-bottom' : 'is-top'}`}>
          {label}
        </span>
      )}
    </div>
  );
}
