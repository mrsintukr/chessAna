import { ChevronFirst, ChevronLast, ChevronLeft, ChevronRight, Pause, Play, RefreshCw, Share2 } from 'lucide-react';
import './TransportBar.css';

interface TransportBarProps {
  canBack: boolean;
  canForward: boolean;
  isPlaying?: boolean;
  onFirst: () => void;
  onPrev: () => void;
  onNext: () => void;
  onLast: () => void;
  onFlip: () => void;
  onTogglePlay?: () => void;
  onShare?: () => void;
}

export function TransportBar({
  canBack,
  canForward,
  isPlaying = false,
  onFirst,
  onPrev,
  onNext,
  onLast,
  onFlip,
  onTogglePlay,
  onShare,
}: TransportBarProps) {
  return (
    <div className="transport-bar">
      <button type="button" className="transport-btn" onClick={onFlip} title="Flip board (F)" aria-label="Flip board">
        <RefreshCw size={17} />
      </button>
      <div className="transport-group">
        <button type="button" className="transport-btn" disabled={!canBack} onClick={onFirst} title="Start (Home)" aria-label="First move">
          <ChevronFirst size={20} />
        </button>
        <button type="button" className="transport-btn" disabled={!canBack} onClick={onPrev} title="Previous (←)" aria-label="Previous move">
          <ChevronLeft size={21} />
        </button>
        {onTogglePlay && (
          <button
            type="button"
            className="transport-btn"
            disabled={!canForward && !isPlaying}
            onClick={onTogglePlay}
            title="Play / Pause (Space)"
            aria-label={isPlaying ? 'Pause' : 'Autoplay'}
          >
            {isPlaying ? <Pause size={17} /> : <Play size={17} />}
          </button>
        )}
        <button type="button" className="transport-btn" disabled={!canForward} onClick={onNext} title="Next (→)" aria-label="Next move">
          <ChevronRight size={21} />
        </button>
        <button type="button" className="transport-btn" disabled={!canForward} onClick={onLast} title="End (End)" aria-label="Last move">
          <ChevronLast size={20} />
        </button>
      </div>
      {onShare ? (
        <button type="button" className="transport-btn" onClick={onShare} title="Copy PGN / Share" aria-label="Copy PGN">
          <Share2 size={17} />
        </button>
      ) : (
        <div style={{ width: 36 }} />
      )}
    </div>
  );
}
